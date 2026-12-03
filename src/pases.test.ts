import { describe, expect, it } from 'vitest'
import { diasDeSemana, diasIniciales, partirSemana, totalesSemana } from './pases'

describe('pases por día', () => {
  it('cada semana tiene sus días hábiles dentro del mes', () => {
    expect(diasDeSemana('2026-12', 1)).toEqual(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'])
    expect(diasDeSemana('2026-12', 3)).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18'])
    expect(diasDeSemana('2026-12', 5)).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'])
    expect(Object.values(diasIniciales('2026-12', 3))).toEqual(['voy', 'voy', 'voy', 'voy', 'no'])
  })

  it('el día que no fue no cuenta y lo que fue queda gastado', () => {
    const t = totalesSemana({ bus: 580, uber: 2500 }, { '2026-12-01': 'no', '2026-12-02': 'fui', '2026-12-03': 'voy', '2026-12-04': 'voy' })
    expect(t).toEqual({ bus: 1740, uber: 7500, monto: 9240, abonado: 3080, hecho: false })
  })

  it('parte la semana del 15 por días', () => {
    const p = partirSemana({ orden: 3, monto: 12000, hecho: false, dias: { '2026-12-14': 'fui', '2026-12-15': 'voy', '2026-12-16': 'voy', '2026-12-17': 'no', '2026-12-18': 'no' } }, '2026-12', new Date(2026, 11, 15))
    expect(p).toEqual({ antes: 4000, despues: 8000, gastadoAntes: 4000, gastadoDespues: 0 })
  })
})
