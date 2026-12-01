// Metas de ahorro en Firebase: las suyas (usuarios/{uid}/metas, privadas) y la de la casa con la
// pareja (Grupo.meta + aportes del grupo, que ya existían). Poner plata deja un renglón en el mes
// para que se descuente de lo libre; sacar plata la devuelve como entrada.
import { agregar, agregarAporte, borrar, cambiar, cargarArrastre, leerTipoARi, listar, listarAportes, misGrupos, where } from './datos'
import { libreDelMes, mesPresupuesto } from './dinero'
import { estadoMeta, lleva, porQuincena, quincenaDe, type EstadoMeta } from './metas'
import type { Grupo, MetaMia, MovMeta, Renglon } from './tipos'

// Colores de las alcancías: fondo y solapa.
export const COLORES_META: Record<string, { n: string; bg: string; fl: string }> = {
  durazno: { n: 'Durazno', bg: '#FFE3BF', fl: '#FFD59E' },
  menta: { n: 'Menta', bg: '#CDEBDD', fl: '#B3DFCB' },
  rosado: { n: 'Rosado', bg: '#FFD6DD', fl: '#F9BFCA' },
  lila: { n: 'Lila', bg: '#D9E0FF', fl: '#C3CDFF' },
  arena: { n: 'Arena', bg: '#F1EEE9', fl: '#E6DFD4' },
}
export const colorDe = (c: string) => COLORES_META[c] ?? COLORES_META.durazno

export type MetaVista = { meta: MetaMia; movs: MovMeta[]; lleva: number; estado: EstadoMeta; porQuincena: number }
export type CasaVista = { grupo: Grupo; total: number; deYo: number; deOtro: number; nombreOtro: string; meta: number; porQuincena: number }

const hoyTexto = () => new Date().toLocaleDateString('en-CA')
const base = (mes: string) => ({ mes, cuenta_id: null, gasto_id: null, orden: 999, moneda: 'CRC', dia_vence: null })

export async function cargarMetas(yo: string): Promise<{ mias: MetaVista[]; casa: CasaVista | null }> {
  const hoy = new Date()
  const [metas, movs, grupos, tipoARi] = await Promise.all([listar<MetaMia>('metas'), listar<MovMeta>('movsMeta'), misGrupos(), leerTipoARi()])
  const mias = metas
    .sort((a, b) => a.creadaEn - b.creadaEn)
    .map((meta) => {
      const suyos = movs.filter((m) => m.meta_id === meta.id).sort((a, b) => a.fecha.localeCompare(b.fecha))
      const ya = lleva(suyos)
      return { meta, movs: suyos, lleva: ya, estado: estadoMeta(meta, suyos, hoy), porQuincena: porQuincena(meta, ya, hoy) }
    })
  const grupo = grupos.find((g) => g.meta) ?? grupos[0] ?? null
  let casa: CasaVista | null = null
  if (grupo) {
    const tipo = tipoARi?.compra ?? 0
    const col = (monto: number, moneda: string) => (moneda === 'USD' ? monto * tipo : monto)
    const aportes = await listarAportes(grupo.id)
    const total = aportes.reduce((s, a) => s + col(a.monto, a.moneda), 0)
    const deYo = aportes.filter((a) => a.quien === yo).reduce((s, a) => s + col(a.monto, a.moneda), 0)
    const otro = grupo.miembros.find((m) => m !== yo) ?? Object.keys(grupo.personas ?? {})[0]
    const nombreOtro = (otro && (grupo.nombres?.[otro] ?? grupo.personas?.[otro]?.nombre)) || 'su pareja'
    const meta = grupo.meta ? col(grupo.meta.monto, grupo.meta.moneda) : 0
    // Lo que le toca a usted por quincena: la mitad de lo que falta entre los dos.
    const pq = grupo.meta ? Math.ceil(porQuincena({ monto: meta, fecha: grupo.meta.fecha, creadaEn: 0 }, total, hoy) / 2) : 0
    casa = { grupo, total, deYo, deOtro: total - deYo, nombreOtro, meta, porQuincena: pq }
  }
  return { mias, casa }
}

// Pone (+) o saca (−) plata de una meta suya.
export async function moverMeta(meta: MetaMia, monto: number, motivo: string): Promise<{ mov: string; renglon: string }> {
  const mes = mesPresupuesto(new Date())
  const r = monto > 0
    ? await agregar('renglones', { ...base(mes), tipo: 'extra', nombre: `Ahorro: ${meta.nombre}`, monto, hecho: true })
    : await agregar('renglones', { ...base(mes), tipo: 'entrada', nombre: `Saqué de ${meta.nombre}${motivo ? ` (${motivo})` : ''}`, monto: -monto, hecho: true })
  const ref = await agregar('movsMeta', { meta_id: meta.id, monto, motivo, fecha: hoyTexto(), renglon_id: r.id })
  return { mov: ref.id, renglon: r.id }
}

export async function borrarMov(m: MovMeta) {
  if (m.renglon_id) await borrar('renglones', m.renglon_id).catch(() => undefined)
  await borrar('movsMeta', m.id)
}

// Aporte a la casa con la pareja (igual que "ahorro casa 60000").
export async function ponerEnCasa(grupo: Grupo, yo: string, monto: number) {
  const mes = mesPresupuesto(new Date())
  await agregarAporte(grupo.id, { quien: yo, monto, moneda: 'CRC', fecha: hoyTexto(), nota: 'Repartir el salario' })
  await agregar('renglones', { ...base(mes), tipo: 'extra', nombre: `Ahorro juntos (${grupo.nombre})`, monto, hecho: true })
}

export const crearMeta = (m: Omit<MetaMia, 'id'>) => agregar('metas', m)
export const cambiarMeta = (id: string, datos: Partial<MetaMia>) => cambiar('metas', id, datos)

// Borra la meta y sus movimientos, pero deja en el mes lo que ya se anotó (esa plata sí se movió).
export async function borrarMeta(v: MetaVista) {
  await Promise.all(v.movs.map((m) => borrar('movsMeta', m.id)))
  await borrar('metas', v.meta.id)
}

// "Apartar sola cada quincena": la primera vez que abre la app en una quincena nueva, pone en cada
// meta lo que le toca, mientras haya libre. Cada meta se marca con la quincena para no repetir.
export async function apartarSolas(): Promise<number> {
  const hoy = new Date()
  const q = quincenaDe(hoy)
  const metas = (await listar<MetaMia>('metas')).filter((m) => m.auto && m.ultimaAuto !== q)
  if (!metas.length) return 0
  const mes = mesPresupuesto(hoy)
  const [rs, arrastre, movs] = await Promise.all([listar<Renglon>('renglones', where('mes', '==', mes)), cargarArrastre(mes), listar<MovMeta>('movsMeta')])
  let libre = libreDelMes(rs, arrastre.CRC)
  let puestas = 0
  for (const m of metas.sort((a, b) => a.creadaEn - b.creadaEn)) {
    const pq = porQuincena(m, lleva(movs.filter((x) => x.meta_id === m.id)), hoy)
    if (pq > 0 && pq <= libre) {
      await moverMeta(m, pq, 'Apartó sola')
      libre -= pq
      puestas++
    }
    await cambiarMeta(m.id, { ultimaAuto: q })
  }
  return puestas
}
