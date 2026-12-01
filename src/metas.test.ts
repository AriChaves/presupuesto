import { describe, expect, it } from 'vitest'
import { estadoMeta, fechaQueAlcanza, porQuincena, quincenaDe, quincenasHasta, repartir } from './metas'

const hoy = new Date(2026, 11, 1) // 1 dic 2026
const creada = new Date(2026, 9, 1).getTime() // oct 2026

describe('metas', () => {
  it('cuenta dos quincenas por mes hasta la fecha', () => {
    expect(quincenasHasta('2027-06', hoy)).toBe(12)
    expect(quincenasHasta('2027-12', hoy)).toBe(24)
    expect(quincenasHasta('2026-12', hoy)).toBe(1)
  })

  it('reparte lo que falta entre las quincenas', () => {
    expect(porQuincena({ monto: 180000, fecha: '2027-06', creadaEn: creada }, 0, hoy)).toBe(15000)
    expect(porQuincena({ monto: 250000, fecha: '2027-12', creadaEn: creada }, 40000, hoy)).toBe(8750)
    expect(porQuincena({ monto: 300000, fecha: null, porQuincena: 4334, creadaEn: creada }, 85000, hoy)).toBe(4334)
    expect(porQuincena({ monto: 1000, fecha: '2027-06', creadaEn: creada }, 1000, hoy)).toBe(0)
  })

  it('dice si va a tiempo, atrasada, en pausa o lista', () => {
    const m = { monto: 140000, fecha: '2027-12', creadaEn: creada } // 14 meses: 10.000 al mes
    expect(estadoMeta(m, [{ monto: 30000, fecha: '2026-12-01' }], hoy)).toBe('A tiempo')
    expect(estadoMeta(m, [{ monto: 5000, fecha: '2026-12-01' }], hoy)).toBe('Atrasada')
    expect(estadoMeta(m, [{ monto: 50000, fecha: '2026-11-15' }], hoy)).toBe('En pausa')
    expect(estadoMeta(m, [{ monto: 140000, fecha: '2026-11-15' }], hoy)).toBe('Lista')
    expect(estadoMeta({ monto: 1000, fecha: null, creadaEn: hoy.getTime() }, [], hoy)).toBe('Va bien')
  })

  it('propone otra fecha cuando lo libre no alcanza', () => {
    expect(fechaQueAlcanza(180000, 13084, hoy)).toEqual({ fecha: '2027-07', porQuincena: 12858 })
    expect(fechaQueAlcanza(180000, 0, hoy)).toBeNull()
  })

  it('reparte el salario sin dejar lo libre en negativo', () => {
    const r = repartir(13084, [{ id: 'viaje', pide: 8750 }, { id: 'emergencias', pide: 4334 }, { id: 'celular', pide: 15000 }])
    expect(r).toEqual({ viaje: 8750, emergencias: 4334, celular: 0 })
    expect(repartir(-500, [{ id: 'a', pide: 100 }])).toEqual({ a: 0 })
  })

  it('sabe en qué quincena está, con el pago en viernes si cae fin de semana', () => {
    expect(quincenaDe(new Date(2026, 11, 14))).toBe('2026-11-30')
    expect(quincenaDe(new Date(2026, 11, 15))).toBe('2026-12-15')
    // 31 dic 2026 es jueves.
    expect(quincenaDe(new Date(2026, 11, 31))).toBe('2026-12-31')
    // 15 ago 2026 es sábado: se paga el viernes 14.
    expect(quincenaDe(new Date(2026, 7, 14))).toBe('2026-08-14')
  })
})
