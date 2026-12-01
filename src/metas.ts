// Metas de ahorro: las cuentas, sin Firebase, para poder probarlas.
// Una meta tiene monto, fecha opcional ('2027-06') y movimientos (+ poner, − sacar).
import { fechaQuincena, mesDe, moverMes } from './dinero'

export type EstadoMeta = 'Lista' | 'Va bien' | 'A tiempo' | 'Atrasada' | 'En pausa'

export type DatosMeta = {
  monto: number
  fecha: string | null
  // Sin fecha: lo que la persona eligió apartar por quincena.
  porQuincena?: number
  creadaEn: number
}
export type Mov = { monto: number; fecha: string }

export const lleva = (movs: Mov[]) => movs.reduce((s, m) => s + m.monto, 0)

// Meses entre dos meses 'YYYY-MM' (b − a).
export function mesesEntre(a: string, b: string): number {
  const [ya, ma] = a.split('-').map(Number)
  const [yb, mb] = b.split('-').map(Number)
  return (yb - ya) * 12 + (mb - ma)
}

// Quincenas que quedan desde hoy hasta la fecha de la meta: dos por mes, contando desde este mes
// hasta el mes anterior a la meta (la plata tiene que estar lista al empezar ese mes).
export function quincenasHasta(fecha: string, hoy: Date): number {
  return Math.max(1, mesesEntre(mesDe(hoy), fecha) * 2)
}

// Cuánto toca apartar cada quincena para llegar a tiempo.
export function porQuincena(m: DatosMeta, llevaYa: number, hoy: Date): number {
  const falta = Math.max(0, m.monto - llevaYa)
  if (falta === 0) return 0
  if (!m.fecha) return Math.min(falta, m.porQuincena ?? 0)
  return Math.ceil(falta / quincenasHasta(m.fecha, hoy))
}

// Va a tiempo si lo que lleva alcanza lo que tendría que llevar a esta altura (en línea recta
// desde que la creó hasta la fecha). En pausa si es de antes de este mes y este mes no puso nada.
export function estadoMeta(m: DatosMeta, movs: Mov[], hoy: Date): EstadoMeta {
  const ya = lleva(movs)
  if (ya >= m.monto) return 'Lista'
  const mes = mesDe(hoy)
  const creada = mesDe(new Date(m.creadaEn))
  const pusoEsteMes = movs.some((x) => x.monto > 0 && x.fecha.startsWith(mes))
  if (creada < mes && !pusoEsteMes) return 'En pausa'
  if (!m.fecha) return 'Va bien'
  const total = Math.max(1, mesesEntre(creada, m.fecha))
  const pasados = Math.min(total, Math.max(0, mesesEntre(creada, mes)))
  const esperado = (m.monto * pasados) / total
  return ya + 1 >= esperado ? 'A tiempo' : 'Atrasada'
}

// Para "¿Para cuándo?": 3 meses, 6 meses, 1 año desde este mes.
export const fechaEn = (meses: number, hoy: Date) => moverMes(mesDe(hoy), meses)

// Si lo que toca por quincena no cabe en lo libre, propone la fecha más cercana que sí cabe.
export function fechaQueAlcanza(falta: number, librePorQuincena: number, hoy: Date): { fecha: string; porQuincena: number } | null {
  if (librePorQuincena <= 0) return null
  const meses = Math.max(1, Math.ceil(falta / librePorQuincena / 2))
  const fecha = fechaEn(meses, hoy)
  return { fecha, porQuincena: Math.ceil(falta / (meses * 2)) }
}

// Repartir el salario: da a cada meta lo que pide, en orden, mientras haya libre. Nunca deja lo
// libre en negativo; la que no alcanza recibe lo que queda o 0 (y queda en pausa).
export function repartir(libre: number, pedidos: { id: string; pide: number }[]): Record<string, number> {
  let queda = Math.max(0, libre)
  const r: Record<string, number> = {}
  for (const p of pedidos) {
    const da = Math.max(0, Math.min(p.pide, queda))
    r[p.id] = da
    queda -= da
  }
  return r
}

// La quincena en que está hoy: la última fecha de pago que ya pasó (15 o fin de mes, viernes si
// cae fin de semana). Sirve para no apartar dos veces sola en la misma quincena.
export function quincenaDe(hoy: Date): string {
  const mes = mesDe(hoy)
  const fin = (m: string) => fechaQuincena(moverMes(m, 1), 30)
  const dia = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())
  const pagos = [fin(moverMes(mes, -1)), fechaQuincena(mes, 15), fin(mes)].filter((f) => f <= dia)
  const ultima = pagos[pagos.length - 1] ?? fin(moverMes(mes, -1))
  return ultima.toLocaleDateString('en-CA')
}
