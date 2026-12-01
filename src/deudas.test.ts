import { describe, expect, it } from 'vitest'
import { cuentaCon, desdeUltimoAMano, fraseSaldo, movimientosCon, type MovGasto } from './deudas'

// El ejemplo del diseño: préstamo del concierto y tres gastos a medias.
const g = (id: string, fecha: string, descripcion: string, pagado_por: string, monto: number, extra: Partial<MovGasto> = {}): MovGasto => ({
  id,
  fecha,
  descripcion,
  monto,
  pagado_por,
  partes: pagado_por === 'fabi' && extra.tipo === 'prestamo' ? [{ user_id: 'ari', monto }, { user_id: 'fabi', monto: 0 }] : [{ user_id: 'ari', monto: monto / 2 }, { user_id: 'fabi', monto: monto / 2 }],
  ...extra,
})
const gastos = [
  g('1', '2026-12-01', 'Préstamo', 'fabi', 20000, { tipo: 'prestamo', motivo: 'Entradas del concierto' }),
  g('2', '2026-12-06', 'Súper', 'ari', 18400),
  g('3', '2026-12-08', 'Cena', 'fabi', 12000),
  g('4', '2026-12-08', 'Uber', 'ari', 4600),
]

describe('deudas con Fabi', () => {
  const movs = movimientosCon(gastos, [], 'ari', 'fabi')
  it('cada movimiento con lo que queda después', () => {
    expect(movs.map((m) => [m.para, m.valor, m.queda])).toEqual([
      ['Entradas del concierto', -20000, -20000],
      ['Súper', 9200, -10800],
      ['Cena', -6000, -16800],
      ['Uber', 2300, -14500],
    ])
  })
  it('la cuenta a la vista: se descuenta y queda un número', () => {
    expect(cuentaCon(movs)).toEqual({ meDebe: 11500, leDebo: 26000, seDescuentan: 11500, neto: -14500 })
  })
  it('un pago baja la deuda', () => {
    const conPago = movimientosCon(gastos, [{ id: 'p', fecha: '2026-12-10', de: 'ari', a: 'fabi', monto: 14500 }], 'ari', 'fabi')
    expect(cuentaCon(conPago).neto).toBe(0)
    expect(fraseSaldo(cuentaCon(conPago).neto, 'Fabi')).toBe('Quedan a mano')
  })
  it('después de quedar a mano, lo viejo ya no se muestra', () => {
    const pagado = movimientosCon([...gastos, g('5', '2026-12-20', 'Pizza', 'ari', 6000)], [{ id: 'p', fecha: '2026-12-10', de: 'ari', a: 'fabi', monto: 14500 }], 'ari', 'fabi')
    expect(desdeUltimoAMano(pagado).map((m) => m.para)).toEqual(['Pizza'])
    expect(desdeUltimoAMano(movs)).toHaveLength(4)
  })
  it('la frase se da vuelta sola al cruzar cero', () => {
    expect(fraseSaldo(-14500, 'Fabi')).toBe('Usted le debe')
    expect(fraseSaldo(5500, 'Fabi')).toBe('Fabi le debe')
    expect(fraseSaldo(-14500, 'Ari', true)).toBe('Ari te debe')
  })
  it('lo de Fabi es lo mismo al revés', () => {
    expect(cuentaCon(movimientosCon(gastos, [], 'fabi', 'ari')).neto).toBe(14500)
  })
  it('una deuda rechazada no cuenta hasta revisarla', () => {
    const rechazada = [g('1', '2026-12-01', 'Préstamo', 'fabi', 20000, { tipo: 'prestamo', estado: 'rechazada' }), gastos[1]]
    const m = movimientosCon(rechazada, [], 'ari', 'fabi')
    expect(m[0].porRevisar).toBe(true)
    expect(cuentaCon(m).neto).toBe(9200)
  })
})
