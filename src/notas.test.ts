import { describe, expect, it } from 'vitest'
import { fechaDeDia, interpretar, leerMontoNota, type Contexto } from './notas'

const fabi = { id: 'fabi', nombre: 'Fabi' }
const mama = { id: 'p-mama', nombre: 'Mamá' }
const ctx: Contexto = { pareja: fabi, personas: [mama], fijos: ['Cel · Kolbi', 'Luz', 'GYM'] }

describe('días de la nota', () => {
  const lunes30 = new Date(2026, 10, 30)
  it('sábado es el próximo sábado', () => {
    expect(fechaDeDia('sabado', lunes30)).toEqual(new Date(2026, 11, 5))
  })
  it('hoy y mañana', () => {
    expect(fechaDeDia('hoy', lunes30)).toEqual(new Date(2026, 10, 30))
    expect(fechaDeDia('manana', lunes30)).toEqual(new Date(2026, 11, 1))
  })
  it('si hoy es ese día, es hoy', () => {
    expect(fechaDeDia('lunes', lunes30)).toEqual(new Date(2026, 10, 30))
  })
})

describe('montos', () => {
  it('acepta 18400, 18.400 y 18,400', () => {
    expect(leerMontoNota('súper 18400')?.monto).toBe(18400)
    expect(leerMontoNota('súper 18.400')?.monto).toBe(18400)
    expect(leerMontoNota('súper 18,400')?.monto).toBe(18400)
  })
  it('sin número no hay monto', () => {
    expect(leerMontoNota('pagué el cel')).toBeNull()
  })
})

describe('nota rápida', () => {
  it('bus y uber van al sobre Transporte', () => {
    expect(interpretar('bus 425', ctx)).toEqual({ tipo: 'gasto', concepto: 'Bus', monto: 425, sobre: 'transporte' })
    expect(interpretar('uber 2500', ctx)).toMatchObject({ tipo: 'gasto', monto: 2500, sobre: 'transporte' })
  })
  it('lo demás va a Extras', () => {
    expect(interpretar('almuerzo 3500', ctx)).toEqual({ tipo: 'gasto', concepto: 'Almuerzo', monto: 3500, sobre: 'extras' })
  })
  it('a medias: pagó Ari y Fabi le debe la mitad', () => {
    expect(interpretar('súper 18400 a medias', ctx)).toEqual({ tipo: 'medias', concepto: 'Súper', monto: 18400, pagoYo: true, persona: fabi, cadaUno: 9200 })
  })
  it('a medias: pagó Fabi y Ari le debe la mitad', () => {
    expect(interpretar('fabi pagó cena 12000 a medias', ctx)).toEqual({ tipo: 'medias', concepto: 'Cena', monto: 12000, pagoYo: false, persona: fabi, cadaUno: 6000 })
  })
  it('Fabi le prestó: Ari le debe, con el motivo', () => {
    expect(interpretar('fabi me prestó 20000 concierto', ctx)).toEqual({ tipo: 'prestamo', meDeben: false, persona: fabi, monto: 20000, motivo: 'Concierto' })
  })
  it('Ari le prestó a Mamá: Mamá le debe', () => {
    expect(interpretar('le presté 10000 a mamá técnico', ctx)).toEqual({ tipo: 'prestamo', meDeben: true, persona: mama, monto: 10000, motivo: 'Técnico' })
  })
  it('alguien que no está en la lista', () => {
    expect(interpretar('le presté 5000 a josué', ctx)).toMatchObject({ tipo: 'prestamo', meDeben: true, persona: { id: null, nombre: 'Josué' } })
  })
  it('pagué el cel busca el gasto fijo', () => {
    expect(interpretar('pagué el cel', ctx)).toEqual({ tipo: 'pago_fijo', buscado: 'cel', fijo: 'Cel · Kolbi' })
    expect(interpretar('pagué la luz', ctx)).toMatchObject({ fijo: 'Luz' })
  })
  it('ahorro casa va al ahorro del grupo', () => {
    expect(interpretar('ahorro casa 60000', ctx)).toEqual({ tipo: 'ahorro', monto: 60000, meta: null })
  })

  it('"le debo" y "me debe" son la plata completa con la pareja, no a medias', () => {
    expect(interpretar('Le debo 2624.48 colones', ctx)).toEqual({ tipo: 'prestamo', meDeben: false, persona: fabi, monto: 2624.48, motivo: '' })
    expect(interpretar('fabi me debe 5000 de la cena', ctx)).toEqual({ tipo: 'prestamo', meDeben: true, persona: fabi, monto: 5000, motivo: 'Cena' })
    expect(interpretar('le debo 3000 a mamá', ctx)).toMatchObject({ tipo: 'prestamo', meDeben: false, persona: mama, monto: 3000 })
  })

  it('ahorro y saqué van a la meta por su nombre', () => {
    const c2 = { ...ctx, metas: ['Viaje de fin de año', 'Fondo de emergencia'] }
    expect(interpretar('ahorro viaje 10000', c2)).toEqual({ tipo: 'ahorro', monto: 10000, meta: 'Viaje de fin de año' })
    expect(interpretar('saqué 5000 de emergencias', c2)).toEqual({ tipo: 'ahorro', monto: -5000, meta: 'Fondo de emergencia' })
    expect(interpretar('saqué 5000 de la playa', c2).tipo).toBe('nada')
  })
  it('sábado súper con fabi es un evento con Fabi', () => {
    expect(interpretar('sábado súper con fabi', ctx)).toEqual({ tipo: 'evento', concepto: 'Súper', dia: 'sabado', conPareja: true })
  })
  it('fabi 5000 pregunta en vez de adivinar', () => {
    expect(interpretar('fabi 5000', ctx)).toMatchObject({ tipo: 'pregunta', persona: fabi, monto: 5000 })
  })
  it('con la respuesta ya sabe qué es', () => {
    expect(interpretar('fabi 5000', ctx, 'me_presto')).toMatchObject({ tipo: 'prestamo', meDeben: false, monto: 5000 })
    expect(interpretar('fabi 5000', ctx, 'le_preste')).toMatchObject({ tipo: 'prestamo', meDeben: true })
    expect(interpretar('fabi 5000', ctx, 'medias')).toMatchObject({ tipo: 'medias', cadaUno: 2500, pagoYo: true })
  })
  it('sin monto dice qué falta', () => {
    expect(interpretar('almuerzo', ctx).tipo).toBe('nada')
  })
})
