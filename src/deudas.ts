// Una sola cuenta por persona: gastos a medias, préstamos y pagos suman en el mismo saldo.
// Neto = lo que la otra persona me debe − lo que yo le debo (positivo: me debe; negativo: le debo).

export type MovGasto = {
  id: string
  fecha: string
  descripcion: string
  monto: number
  pagado_por: string
  partes: { user_id: string; monto: number }[]
  tipo?: 'gasto' | 'prestamo'
  motivo?: string
  estado?: 'pendiente' | 'ok' | 'rechazada'
}
export type MovPago = { id: string; fecha: string; de: string; a: string; monto: number }

export type Movimiento = { id: string; para: string; tipo: 'A medias' | 'Préstamo' | 'Pago'; fecha: string; valor: number; queda: number; porRevisar: boolean }

const r2 = (n: number) => Math.round(n * 100) / 100

// Cada movimiento con su efecto sobre el saldo entre "yo" y "otro", en orden, con lo que queda después.
export function movimientosCon(gastos: MovGasto[], pagos: MovPago[], yo: string, otro: string): Movimiento[] {
  const items: Omit<Movimiento, 'queda'>[] = []
  for (const g of gastos) {
    const parte = (id: string) => g.partes.find((p) => p.user_id === id)?.monto ?? 0
    let valor = 0
    if (g.pagado_por === yo) valor = parte(otro)
    else if (g.pagado_por === otro) valor = -parte(yo)
    if (!valor) continue
    const prestamo = g.tipo === 'prestamo'
    items.push({ id: g.id, para: prestamo ? g.motivo || g.descripcion : g.descripcion, tipo: prestamo ? 'Préstamo' : 'A medias', fecha: g.fecha, valor: r2(valor), porRevisar: g.estado === 'rechazada' })
  }
  for (const p of pagos) {
    if (p.de === yo && p.a === otro) items.push({ id: p.id, para: 'Pago', tipo: 'Pago', fecha: p.fecha, valor: r2(p.monto), porRevisar: false })
    else if (p.de === otro && p.a === yo) items.push({ id: p.id, para: 'Pago', tipo: 'Pago', fecha: p.fecha, valor: r2(-p.monto), porRevisar: false })
  }
  items.sort((a, b) => a.fecha.localeCompare(b.fecha))
  let queda = 0
  return items.map((m) => {
    // Lo que la otra persona dijo que "no es así" no cuenta hasta que lo revisen juntos.
    if (!m.porRevisar) queda = r2(queda + m.valor)
    return { ...m, queda }
  })
}

export type Cuenta = { meDebe: number; leDebo: number; seDescuentan: number; neto: number }

// "Usted le debe ₡20.000 / Fabi le debe ₡5.500 / se descuentan ₡5.500 / Queda: usted le debe ₡14.500".
// Los pagos bajan lo que se debe del lado que corresponde.
export function cuentaCon(movs: Movimiento[]): Cuenta {
  let meDebe = 0
  let leDebo = 0
  for (const m of movs) {
    if (m.porRevisar) continue
    if (m.tipo === 'Pago') {
      if (m.valor > 0) leDebo -= m.valor
      else meDebe += m.valor
    } else if (m.valor > 0) meDebe += m.valor
    else leDebo -= m.valor
  }
  // Si un pago fue más de lo que se debía, el exceso pasa al otro lado.
  if (leDebo < 0) (meDebe -= leDebo), (leDebo = 0)
  if (meDebe < 0) (leDebo -= meDebe), (meDebe = 0)
  meDebe = r2(meDebe)
  leDebo = r2(leDebo)
  return { meDebe, leDebo, seDescuentan: Math.min(meDebe, leDebo), neto: r2(meDebe - leDebo) }
}

// Lo de ahora: lo que pasó después de la última vez que quedaron a mano (lo viejo ya está saldado).
export function desdeUltimoAMano(movs: Movimiento[]): Movimiento[] {
  let corte = -1
  movs.forEach((m, i) => {
    if (Math.abs(m.queda) < 0.5) corte = i
  })
  return movs.slice(corte + 1)
}

// La frase del saldo, que se da vuelta sola al cruzar cero.
export function fraseSaldo(neto: number, otro: string, desdeOtro = false): string {
  if (Math.abs(neto) < 0.5) return 'Quedan a mano'
  if (desdeOtro) return neto > 0 ? `Le debes a ${otro}` : `${otro} te debe`
  return neto > 0 ? `${otro} le debe` : `Usted le debe`
}
