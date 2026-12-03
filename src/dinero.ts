import { partirSemana, type EstadoDia, type PorDia } from './pases'
// Cálculos de plata: formato, división de gastos, saldos y próximos pagos.

export type Division = 'mitad' | 'partes' | 'solo'
export type Parte = { user_id: string; monto: number }
export type GastoConPartes = { pagado_por: string; monto: number; partes: Parte[] }
export type Pago = { de: string; a: string; monto: number }
export type Transferencia = { de: string; a: string; monto: number }

const redondear = (n: number) => Math.round(n * 100) / 100

export function colones(n: number): string {
  const signo = n < 0 ? '−' : ''
  return `${signo}₡${Math.round(Math.abs(n)).toLocaleString('en-US').replace(/,/g, '.')}`
}

export type Moneda = 'CRC' | 'USD'
export const MONEDAS: Moneda[] = ['CRC', 'USD']
export const SIMBOLO: Record<Moneda, string> = { CRC: '₡', USD: '$' }

// Colones sin decimales; dólares con centavos.
export function dinero(n: number, moneda: Moneda = 'CRC'): string {
  if (moneda === 'CRC') return colones(n)
  const signo = n < 0 ? '−' : ''
  return `${signo}$${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export type PorMoneda = Record<Moneda, number>

export function sumarPorMoneda(items: { monto: number; moneda?: Moneda }[]): PorMoneda {
  const t: PorMoneda = { CRC: 0, USD: 0 }
  for (const it of items) t[it.moneda ?? 'CRC'] = redondear(t[it.moneda ?? 'CRC'] + (Number(it.monto) || 0))
  return t
}

// "₡8,901 · $120.00": los colones siempre; los dólares solo si hay.
export function textoMonedas(t: PorMoneda): string {
  return t.USD !== 0 ? (t.CRC !== 0 ? `${dinero(t.CRC)} · ${dinero(t.USD, 'USD')}` : dinero(t.USD, 'USD')) : dinero(t.CRC)
}

export function mesDe(fecha: Date): string {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}`
}

export function moverMes(mes: string, delta: number): string {
  const [a, m] = mes.split('-').map(Number)
  return mesDe(new Date(a, m - 1 + delta, 1))
}

// El presupuesto que está corriendo: el del próximo pago. Hasta el 15 es el de este mes;
// después del 15 ya es el del mes siguiente, porque su quincena del 30 se paga a fin de este mes.
export function mesPresupuesto(hoy: Date): string {
  return hoy.getDate() > 15 ? moverMes(mesDe(hoy), 1) : mesDe(hoy)
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

export function nombreMes(mes: string, conAnio = true): string {
  const [a, m] = mes.split('-').map(Number)
  const n = MESES[m - 1]
  const cap = n[0].toUpperCase() + n.slice(1)
  return conAnio ? `${cap} ${a}` : cap
}

export function mesCorto(mes: string): string {
  return MESES[Number(mes.split('-')[1]) - 1].slice(0, 3)
}

// Reparte un gasto entre los miembros. "solo" = todo es de quien pagó.
export function dividir(
  monto: number,
  division: Division,
  miembros: string[],
  pagadoPor: string,
  manual: Record<string, number> = {},
): Parte[] {
  if (division === 'solo') return [{ user_id: pagadoPor, monto: redondear(monto) }]
  if (division === 'partes') {
    return miembros
      .map((id) => ({ user_id: id, monto: redondear(manual[id] ?? 0) }))
      .filter((p) => p.monto !== 0)
  }
  const n = miembros.length
  if (n === 0) return []
  const base = Math.floor((monto * 100) / n) / 100
  const sobra = redondear(monto - base * n)
  return miembros.map((id, i) => ({ user_id: id, monto: redondear(i === 0 ? base + sobra : base) }))
}

// Saldo neto por persona: positivo = le deben, negativo = debe.
export function saldosNetos(gastos: GastoConPartes[], pagos: Pago[]): Record<string, number> {
  const neto: Record<string, number> = {}
  const sumar = (id: string, n: number) => {
    neto[id] = redondear((neto[id] ?? 0) + n)
  }
  for (const g of gastos) {
    sumar(g.pagado_por, Number(g.monto))
    for (const p of g.partes) sumar(p.user_id, -Number(p.monto))
  }
  for (const p of pagos) {
    sumar(p.de, Number(p.monto))
    sumar(p.a, -Number(p.monto))
  }
  return neto
}

// Convierte saldos netos en la menor lista razonable de "X le debe a Y".
export function liquidar(neto: Record<string, number>): Transferencia[] {
  const deben = Object.entries(neto).filter(([, n]) => n < -0.5).map(([id, n]) => ({ id, n: -n }))
  const reciben = Object.entries(neto).filter(([, n]) => n > 0.5).map(([id, n]) => ({ id, n }))
  deben.sort((a, b) => b.n - a.n)
  reciben.sort((a, b) => b.n - a.n)
  const out: Transferencia[] = []
  let i = 0
  let j = 0
  while (i < deben.length && j < reciben.length) {
    const monto = Math.min(deben[i].n, reciben[j].n)
    out.push({ de: deben[i].id, a: reciben[j].id, monto: redondear(monto) })
    deben[i].n -= monto
    reciben[j].n -= monto
    if (deben[i].n < 0.5) i++
    if (reciben[j].n < 0.5) j++
  }
  return out
}

// `fecha` manda cuando viene (quincenas, meses siguientes); si no, `dia` es un día del mes de hoy.
// ids: los renglones del presupuesto que se marcan como pagados al pagarlo (no hay en préstamos).
export type Vencimiento = { nombre: string; monto: number; dia: number; detalle?: string; moneda?: Moneda; fecha?: Date; ids?: string[] }
export type ProximoPago = Vencimiento & { fecha: Date; dias: number; estado: string }

// Ordena lo pendiente del mes por fecha y le pone "Vencido", "Hoy", "Mañana" o "En N días".
export function proximosPagos(items: Vencimiento[], hoy: Date): ProximoPago[] {
  const h = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())
  const ultimo = new Date(h.getFullYear(), h.getMonth() + 1, 0).getDate()
  return items
    .map((it) => {
      const fecha = it.fecha ? new Date(it.fecha.getFullYear(), it.fecha.getMonth(), it.fecha.getDate()) : new Date(h.getFullYear(), h.getMonth(), Math.min(it.dia, ultimo))
      const dias = Math.round((fecha.getTime() - h.getTime()) / 86400000)
      const estado =
        dias < 0 ? `Vencido · hace ${-dias} ${-dias === 1 ? 'día' : 'días'}` : dias === 0 ? 'Hoy' : dias === 1 ? 'Mañana' : `En ${dias} días`
      return { ...it, fecha, dias, estado }
    })
    .sort((a, b) => a.dias - b.dias)
}

export type RenglonMes = { mes: string; tipo: string; monto: number; hecho: boolean; moneda?: Moneda; abonado?: number; dia_vence?: number | null }

// Cuánto de un renglón cuenta ya: todo si está marcado; si es un gasto con abonos, lo abonado.
export function contado(r: RenglonMes): number {
  if (r.hecho) return r.monto
  if (r.tipo === 'entrada' || r.tipo === 'cambio') return 0
  return Math.min(r.abonado ?? 0, r.monto)
}

// Lo que falta pagar de un gasto (el monto menos lo abonado).
export function faltaDe(r: RenglonMes): number {
  return r.hecho ? 0 : redondear(r.monto - contado(r))
}

// Resumen de un mes en una moneda. Un cambio de moneda trae su signo: − sale, + entra.
export function resumenMes(renglones: RenglonMes[], moneda: Moneda, arrastre = 0) {
  const deMoneda = renglones.filter((r) => (r.moneda ?? 'CRC') === moneda)
  const suma = (f: (r: RenglonMes) => boolean) => redondear(deMoneda.filter(f).reduce((s, r) => s + contado(r), 0))
  const entradas = redondear(suma((r) => r.tipo === 'entrada') + arrastre)
  const cambio = suma((r) => r.tipo === 'cambio')
  const gasto = suma((r) => r.tipo !== 'entrada' && r.tipo !== 'cambio')
  return { entradas, cambio, gasto, sobrante: redondear(entradas + cambio - gasto) }
}

// Lo que viene sobrando de los meses anteriores: desde `desde` hasta antes de `mes`.
// Cada mes pasa al siguiente lo que entró menos lo que se gastó (solo lo marcado), por moneda.
// Solo pasa lo que sobra: si un mes queda en negativo, el siguiente empieza en cero.
// fijados: lo que la persona escribió a mano que le sobró al empezar un mes (manda sobre la cuenta,
// y los meses siguientes siguen contando desde ese número).
// Lo libre del mes en colones: lo que entró menos lo planeado en Fijos, Transporte y Extras.
export function libreDelMes(rs: RenglonMes[], arrastreCRC = 0): number {
  const r = resumenMes(rs, 'CRC', arrastreCRC)
  const plan = (tipo: string) => rs.filter((x) => x.tipo === tipo && (x.moneda ?? 'CRC') === 'CRC').reduce((s, x) => s + x.monto, 0)
  return r.entradas + Math.max(0, r.cambio) - plan('fijo') - plan('transporte') - plan('extra')
}

// La cuenta de la quincena en que está hoy. El mes del presupuesto se paga con dos quincenas:
// la del 30 (fin del mes anterior) y la del 15. A la del 30 le toca lo que se paga antes del 15
// (fijos y extras del 30 o sin fecha, y el transporte de los días antes del 15); lo del 15 sale
// de la segunda. Ya en la segunda quincena se cuenta todo el mes.
// Lo que ya marcó es "gastado"; lo que falta pagar queda "guardado". Si gasta en dólares y no
// tiene dólares, se pasan a colones con el tipo de cambio.
export type Quincena = {
  numero: 1 | 2
  fecha: Date
  entro: number
  gastado: number
  guardado: number
  dolares: { faltan: number; colones: number }
  pareja: number
  sobra: number
  proxima: { fecha: Date; monto: number } | null
}

export type RenglonQuincena = RenglonMes & { orden?: number; porDia?: PorDia; dias?: Record<string, EstadoDia> }

export function cuentaQuincena(rs: RenglonQuincena[], arrastre: PorMoneda, mes: string, hoy: Date, debePareja = 0, tipo = 0): Quincena {
  const crc = resumenMes(rs, 'CRC', arrastre.CRC)
  const entro = redondear(crc.entradas + Math.max(0, crc.cambio))
  const pago15 = fechaQuincena(mes, 15)
  const dia = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())
  const segunda = dia >= pago15
  // Lo que pasó a dólares sale de los colones.
  let gastado = Math.max(0, -crc.cambio)
  let guardado = 0
  let proxima = 0
  for (const r of rs) {
    if ((r.moneda ?? 'CRC') !== 'CRC' || !['fijo', 'extra', 'transporte'].includes(r.tipo)) continue
    const ya = contado(r)
    if (r.tipo === 'transporte' && !segunda) {
      const p = partirSemana({ orden: r.orden ?? 1, monto: r.monto, hecho: r.hecho, abonado: r.abonado, porDia: r.porDia, dias: r.dias }, mes, pago15)
      gastado += p.gastadoAntes + p.gastadoDespues
      guardado += Math.max(0, p.antes - p.gastadoAntes)
      proxima += Math.max(0, p.despues - p.gastadoDespues)
      continue
    }
    const despues = !segunda && r.tipo !== 'transporte' && !!r.dia_vence && fechaQuincena(mes, r.dia_vence) >= pago15
    gastado += ya
    if (despues) proxima += Math.max(0, r.monto - ya)
    else guardado += Math.max(0, r.monto - ya)
  }
  // Dólares: lo que hay que pagar en dólares menos los dólares que tiene.
  const usd = resumenMes(rs, 'USD', arrastre.USD)
  const planUSD = rs.filter((r) => r.moneda === 'USD' && ['fijo', 'extra', 'transporte'].includes(r.tipo)).reduce((s, r) => s + r.monto, 0)
  const faltan = redondear(Math.max(0, planUSD - (usd.entradas + Math.max(0, usd.cambio))))
  const dolares = { faltan, colones: redondear(faltan * tipo) }
  const pareja = redondear(Math.max(0, debePareja))
  gastado = redondear(gastado)
  guardado = redondear(guardado)
  return {
    numero: segunda ? 2 : 1,
    fecha: segunda ? pago15 : fechaQuincena(mes, 30),
    entro,
    gastado,
    guardado,
    dolares,
    pareja,
    sobra: redondear(entro - gastado - guardado - dolares.colones - pareja),
    proxima: segunda ? null : { fecha: pago15, monto: redondear(proxima) },
  }
}

export function sobranteArrastrado(renglones: RenglonMes[], desde: string | null, mes: string, moneda: Moneda = 'CRC', fijados: Record<string, number> = {}): number {
  if (fijados[mes] !== undefined) return fijados[mes]
  if (!desde || mes <= desde) return 0
  // Mes por mes: lo que sobra pasa al siguiente; si queda en negativo, no se pasa nada.
  let pasa = 0
  for (let m = desde; m < mes; m = moverMes(m, 1)) {
    if (fijados[m] !== undefined) pasa = fijados[m]
    const neto = renglones
      .filter((r) => r.mes === m && (r.moneda ?? 'CRC') === moneda)
      .reduce((s, r) => s + (r.tipo === 'entrada' || r.tipo === 'cambio' ? contado(r) : -contado(r)), 0)
    pasa = Math.max(0, redondear(pasa + neto))
  }
  return pasa
}

// Cuántos colones faltan para cubrir lo planeado en colones del mes (marcado o no),
// con lo que ya hay: entradas recibidas, lo que viene del mes anterior y lo cambiado.
export type CuentaColones = { gastos: number; hay: number; faltan: number }

// Gastos en colones del mes (pagados o no), lo que ya hay en colones y lo que falta.
export function cuentaColones(renglones: RenglonMes[], arrastreCRC = 0): CuentaColones {
  const crc = renglones.filter((r) => (r.moneda ?? 'CRC') === 'CRC')
  const gastos = redondear(crc.filter((r) => r.tipo !== 'entrada' && r.tipo !== 'cambio').reduce((s, r) => s + r.monto, 0))
  const hay = redondear(
    crc.filter((r) => r.tipo === 'entrada' && r.hecho).reduce((s, r) => s + r.monto, 0) +
      crc.filter((r) => r.tipo === 'cambio').reduce((s, r) => s + r.monto, 0) +
      arrastreCRC,
  )
  return { gastos, hay, faltan: Math.max(0, redondear(gastos - hay)) }
}

export function colonesQueFaltan(renglones: RenglonMes[], arrastreCRC = 0): number {
  return cuentaColones(renglones, arrastreCRC).faltan
}

export type CambioGuardado = RenglonMes & { cambio_id?: string; creadoEn?: number }

// Colones por dólar del cambio más reciente (para sugerir cuánto cambiar la próxima vez).
export function ultimoTipoDeCambio(cambios: CambioGuardado[]): number | null {
  const pares = new Map<string, CambioGuardado[]>()
  for (const c of cambios) if (c.cambio_id) pares.set(c.cambio_id, [...(pares.get(c.cambio_id) ?? []), c])
  let mejor: { clave: string; tipo: number } | null = null
  for (const par of pares.values()) {
    const usd = par.find((c) => c.moneda === 'USD')
    const crc = par.find((c) => (c.moneda ?? 'CRC') === 'CRC')
    if (!usd || !crc || usd.monto === 0) continue
    const clave = `${par[0].mes}-${String(par[0].creadoEn ?? 0).padStart(15, '0')}`
    if (!mejor || clave > mejor.clave) mejor = { clave, tipo: Math.abs(crc.monto / usd.monto) }
  }
  return mejor ? redondear(mejor.tipo) : null
}

// Dólares a cambiar para recibir esos colones, redondeado hacia arriba al centavo.
export function dolaresParaCambiar(colones: number, tipo: number): number {
  if (colones <= 0 || tipo <= 0) return 0
  return Math.ceil((colones / tipo) * 100) / 100
}

// Lo que llega al cambiar: dólares × tipo, o colones ÷ tipo (el tipo siempre es colones por dólar).
export function convertir(monto: number, de: Moneda, tipo: number): number {
  if (monto <= 0 || tipo <= 0) return 0
  return redondear(de === 'USD' ? monto * tipo : monto / tipo)
}

// Las quincenas de un mes: la "30" se paga con lo del 30 del mes anterior y la "15" el 15 del mes.
// Ej.: noviembre → 30 oct y 15 nov. En un mes corto, el 30 cae el último día.
// La del 30 es el último día del mes anterior (30 o 31; en febrero, 28 o 29).
// Si cae sábado o domingo, se paga el viernes antes.
export function fechaQuincena(mes: string, dia: number): Date {
  const [a, m] = mes.split('-').map(Number)
  const f = dia <= 15 ? new Date(a, m - 1, dia) : new Date(a, m - 1, 0)
  return viernesSiEsFinDeSemana(f)
}

export function viernesSiEsFinDeSemana(f: Date): Date {
  const d = f.getDay()
  if (d === 6) return new Date(f.getFullYear(), f.getMonth(), f.getDate() - 1)
  if (d === 0) return new Date(f.getFullYear(), f.getMonth(), f.getDate() - 2)
  return f
}

// "30 oct", "15 nov".
export function textoFecha(f: Date): string {
  return `${f.getDate()} ${MESES[f.getMonth()].slice(0, 3)}`
}

// Sobres que cuentan como ahorro: los que dicen "ahorro" en el nombre.
export const esAhorro = (nombre: string) => /ahorro/i.test(nombre)

// Total de los ahorros en una sola moneda con el tipo de ARi del momento:
// en colones, los dólares a lo que ARi compra; en dólares, los colones a lo que ARi vende.
export function totalAhorros(sobres: { nombre: string; monto: number; moneda?: Moneda }[], compra: number, venta: number) {
  const t = sumarPorMoneda(sobres.filter((s) => esAhorro(s.nombre)))
  return {
    ...t,
    enColones: compra > 0 ? redondear(t.CRC + t.USD * compra) : null,
    enDolares: venta > 0 ? redondear(t.USD + t.CRC / venta) : null,
  }
}
