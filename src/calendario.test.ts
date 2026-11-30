import { describe, expect, it } from 'vitest'
import { cuadricula, fechaTexto } from './calendario'

describe('calendario', () => {
  it('diciembre 2026 empieza martes: un hueco antes del 1', () => {
    const c = cuadricula('2026-12')
    expect(c.slice(0, 3)).toEqual([null, 1, 2])
    expect(c.filter((d) => d !== null)).toHaveLength(31)
    expect(c.length % 7).toBe(0)
  })
  it('febrero 2027 empieza lunes', () => {
    expect(cuadricula('2027-02')[0]).toBe(1)
  })
  it('fecha del día', () => {
    expect(fechaTexto('2026-12', 6)).toBe('2026-12-06')
  })
})
