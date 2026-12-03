// Nota rápida: lee una línea escrita como se habla ("súper 18400 a medias") y arma un borrador.
// Son reglas, sin internet: el borrador se muestra en la tarjeta "Así lo anoto" y no se guarda
// nada hasta que la persona toca Anotar.

export type Persona = { id: string; nombre: string }
export type Contexto = {
  // La pareja del grupo (Fabi): los gastos "a medias" son con esta persona.
  pareja: Persona | null
  // Otras personas que ya conoce (Mamá, Josué…), para préstamos.
  personas: Persona[]
  // Nombres de los gastos fijos del mes, para "pagué el cel".
  fijos: string[]
  // Nombres de sus metas de ahorro, para "ahorro viaje 10000" o "saqué 5000 de emergencias".
  metas?: string[]
}
export type Sobre = 'fijos' | 'transporte' | 'extras'

export type Borrador =
  | { tipo: 'gasto'; concepto: string; monto: number; sobre: Sobre }
  | { tipo: 'medias'; concepto: string; monto: number; pagoYo: boolean; persona: Persona; cadaUno: number }
  | { tipo: 'prestamo'; meDeben: boolean; persona: Persona | { id: null; nombre: string }; monto: number; motivo: string }
  | { tipo: 'pago_fijo'; buscado: string; fijo: string | null }
  // meta: el nombre de una meta suya; null es la casa con la pareja. Monto negativo: sacó plata.
  | { tipo: 'ahorro'; monto: number; meta: string | null }
  | { tipo: 'evento'; concepto: string; dia: string; conPareja: boolean }
  | { tipo: 'pregunta'; persona: Persona; monto: number; linea: string }
  | { tipo: 'nada'; razon: string }

// Respuestas a la pregunta de una línea ambigua ("fabi 5000").
export type Respuesta = 'me_presto' | 'le_preste' | 'medias'

const DIAS = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo', 'hoy', 'manana']
const TRANSPORTE = ['bus', 'buseta', 'uber', 'didi', 'taxi', 'tren', 'pasaje', 'pasajes', 'gasolina', 'parqueo', 'peaje']
const RELLENO = ['a', 'al', 'el', 'la', 'de', 'del', 'para', 'por', 'en', 'con', 'y', 'mi', 'me', 'le', 'lo', 'los', 'las']

// Sin tildes y en minúscula, para comparar.
export const normal = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()

const mayuscula = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s)

// Acepta 18400, 18.400 y 18,400 (puntos o comas de miles). Devuelve el primer monto de la línea.
export function leerMontoNota(linea: string): { monto: number; texto: string } | null {
  const m = linea.match(/\d{1,3}(?:[.,]\d{3})+(?![\d])|\d+(?:[.,]\d{1,2})?/)
  if (!m) return null
  const t = m[0]
  const monto = /^\d{1,3}(?:[.,]\d{3})+$/.test(t) ? Number(t.replace(/[.,]/g, '')) : Number(t.replace(',', '.'))
  return monto > 0 ? { monto, texto: t } : null
}

const palabras = (s: string) => normal(s).split(/\s+/).filter(Boolean)

function buscarPersona(texto: string, ctx: Contexto): Persona | null {
  const ws = palabras(texto)
  for (const p of [ctx.pareja, ...ctx.personas]) {
    if (!p) continue
    const n = palabras(p.nombre)[0]
    if (n && ws.includes(n)) return p
  }
  return null
}

// Quita del texto el monto, las palabras clave y las personas; lo que queda es "para qué".
function resto(texto: string, quitar: string[]): string {
  const fuera = new Set(quitar.map(normal))
  const ws = texto
    .split(/\s+/)
    .filter(Boolean)
    .filter((w) => !fuera.has(normal(w)) && !RELLENO.includes(normal(w)) && !/^\d/.test(w))
  return ws.join(' ')
}

export function interpretar(linea: string, ctx: Contexto, respuesta?: Respuesta): Borrador {
  const texto = linea.trim()
  const n = normal(texto)
  if (!n) return { tipo: 'nada', razon: 'Escriba algo, por ejemplo "bus 425".' }
  const m = leerMontoNota(texto)
  const ws = palabras(texto)
  const persona = buscarPersona(texto, ctx)
  const nombres = [ctx.pareja, ...ctx.personas].filter(Boolean).map((p) => palabras(p!.nombre)[0])

  // "pagué el cel"
  const pague = n.match(/^pague\s+(?:el\s+|la\s+|lo\s+de\s+)?(.+)$/)
  if (pague && !m) {
    const buscado = pague[1].trim()
    const fijo = ctx.fijos.find((f) => normal(f).includes(buscado)) ?? ctx.fijos.find((f) => buscado.includes(palabras(f)[0] ?? '\u0000')) ?? null
    return { tipo: 'pago_fijo', buscado, fijo }
  }

  // "ahorro casa 60000", "ahorro viaje 10000"
  if (ws[0] === 'ahorro' || ws[0] === 'ahorre') {
    if (!m) return { tipo: 'nada', razon: 'Falta el monto: "ahorro casa 60000".' }
    return { tipo: 'ahorro', monto: m.monto, meta: buscarMeta(ws.slice(1), ctx) }
  }

  // "saqué 5000 de emergencias"
  if (ws[0] === 'saque') {
    if (!m) return { tipo: 'nada', razon: 'Falta el monto: "saqué 5000 de emergencias".' }
    const meta = buscarMeta(ws.slice(1), ctx)
    if (!meta) return { tipo: 'nada', razon: 'No encuentro esa meta. Escriba el nombre como está en Mis metas.' }
    return { tipo: 'ahorro', monto: -m.monto, meta }
  }

  // "le debo 2624 a fabi", "fabi me debe 5000": la plata completa, no a medias.
  const debo = /\b(le\s+)?debo\b/.test(n)
  const meDebe = /\bme\s+debe\b/.test(n)
  if ((debo || meDebe) && m) {
    const quien = persona ?? ctx.pareja ?? nombreSuelto(texto, ['le', 'debo', 'me', 'debe', 'a'])
    if (!quien) return { tipo: 'nada', razon: 'No sé a quién. Ej.: "le debo 5000 a mamá".' }
    const motivo = resto(texto, ['le', 'debo', 'me', 'debe', 'colones', quien.nombre, ...nombres])
    return { tipo: 'prestamo', meDeben: meDebe, persona: quien, monto: m.monto, motivo: mayuscula(motivo) }
  }

  // Préstamos: "fabi me prestó 20000 concierto", "le presté 10000 a mamá técnico".
  const mePresto = /\bme\s+presto\b/.test(n) || respuesta === 'me_presto'
  const lePreste = /\b(le\s+)?preste\b/.test(n) || respuesta === 'le_preste'
  if ((mePresto || lePreste) && m) {
    const quien = persona ?? nombreSuelto(texto, ['me', 'presto', 'preste', 'le', 'a', 'para'])
    if (!quien) return { tipo: 'nada', razon: 'No sé a quién. Ej.: "le presté 10000 a mamá técnico".' }
    const motivo = resto(texto, ['me', 'prestó', 'presto', 'presté', 'preste', 'le', quien.nombre, ...nombres])
    return { tipo: 'prestamo', meDeben: !mePresto, persona: quien, monto: m.monto, motivo: mayuscula(motivo) }
  }

  // Calendario: "sábado súper con fabi" (sin monto).
  if (!m && DIAS.includes(ws[0])) {
    const conPareja = !!ctx.pareja && ws.includes(palabras(ctx.pareja.nombre)[0])
    const concepto = resto(texto.split(/\s+/).slice(1).join(' '), [...nombres, 'con'])
    return { tipo: 'evento', concepto: mayuscula(concepto) || 'Algo', dia: ws[0], conPareja }
  }

  if (!m) return { tipo: 'nada', razon: 'Falta el monto. Ej.: "almuerzo 3500".' }

  // A medias: "súper 18400 a medias", "fabi pagó cena 12000 a medias".
  const medias = /\ba\s+medias\b|\bmitad\b|\bmitades\b/.test(n) || respuesta === 'medias'
  if (medias) {
    const con = persona ?? ctx.pareja
    if (!con) return { tipo: 'nada', razon: 'Para "a medias" hace falta un grupo con su pareja.' }
    const nom = palabras(con.nombre)[0]
    const pagoOtro = new RegExp(`\\b${nom}\\s+pago\\b|\\bpago\\s+${nom}\\b`).test(n)
    const concepto = resto(texto, ['a', 'medias', 'mitad', 'pagó', 'pago', 'pague', 'pagué', ...nombres])
    return { tipo: 'medias', concepto: mayuscula(concepto) || 'Gasto', monto: m.monto, pagoYo: !pagoOtro, persona: con, cadaUno: Math.round((m.monto / 2) * 100) / 100 }
  }

  // "fabi 5000": no se sabe si prestó, le prestaron o es a medias.
  if (persona && resto(texto, [...nombres]).length === 0) {
    return { tipo: 'pregunta', persona, monto: m.monto, linea: texto }
  }

  // Gasto simple: el sobre se adivina por la palabra; si no, Extras.
  const concepto = resto(texto, [])
  const sobre: Sobre = ws.some((w) => TRANSPORTE.includes(w)) ? 'transporte' : ctx.fijos.some((f) => ws.includes(palabras(f)[0] ?? '\u0000')) ? 'fijos' : 'extras'
  return { tipo: 'gasto', concepto: mayuscula(concepto) || 'Gasto', monto: m.monto, sobre }
}

// El próximo día con ese nombre ("sabado" → el próximo sábado; "hoy", "manana"). Hoy cuenta si es ese día.
// La meta cuyo nombre tiene alguna de las palabras escritas ("viaje" → "Viaje de fin de año").
function buscarMeta(ws: string[], ctx: Contexto): string | null {
  const utiles = ws.filter((w) => w.length > 2 && !RELLENO.includes(w) && !/\d/.test(w))
  return (ctx.metas ?? []).find((nombre) => utiles.some((w) => palabras(nombre).some((p) => p.startsWith(w) || w.startsWith(p)))) ?? null
}

export function fechaDeDia(dia: string, hoy: Date): Date {
  const h = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())
  if (dia === 'hoy') return h
  if (dia === 'manana') return new Date(h.getFullYear(), h.getMonth(), h.getDate() + 1)
  const nums: Record<string, number> = { domingo: 0, lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6 }
  const objetivo = nums[dia] ?? h.getDay()
  return new Date(h.getFullYear(), h.getMonth(), h.getDate() + ((objetivo - h.getDay() + 7) % 7))
}

// Persona que no está en la lista: la palabra después de "a" ("le presté 10000 a mamá").
function nombreSuelto(texto: string, claves: string[]): { id: null; nombre: string } | null {
  const ws = texto.split(/\s+/).filter(Boolean)
  const i = ws.findIndex((w, k) => normal(w) === 'a' && k + 1 < ws.length && !/^\d/.test(ws[k + 1]))
  if (i >= 0) return { id: null, nombre: mayuscula(ws[i + 1]) }
  const primera = ws.find((w) => !claves.includes(normal(w)) && !/^\d/.test(w))
  return primera && normal(texto).startsWith(normal(primera)) ? { id: null, nombre: mayuscula(primera) } : null
}
