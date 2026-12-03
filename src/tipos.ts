import type { Division, Moneda, Parte } from './dinero'

export type Perfil = { id: string; nombre: string; email: string; tema?: string; forma?: 'quincena' | 'billetera' }
// personas: gente del grupo que todavía no tiene cuenta (se anotan gastos a su nombre).
// vinculos: cuando esa persona entra con su cuenta, su id de persona apunta a su usuario.
export type Grupo = {
  id: string
  nombre: string
  creadoPor: string
  miembros: string[]
  nombres: Record<string, string>
  invitados: string[]
  personas?: Record<string, { nombre: string }>
  vinculos?: Record<string, string>
  // Lo que ahorran juntos (ej. "Irnos a vivir", ₡4,000,000 para julio 2027).
  meta?: Meta
  // Cuánto creen que van a gastar al mes cuando vivan juntos (alquiler, luz y agua, internet, súper…).
  plan?: Record<string, number>
}
export type Meta = { nombre: string; monto: number; moneda: Moneda; fecha: string }
// Metas de ahorro de cada quien (usuarios/{uid}/metas): solo las ve su dueño.
// fecha: '2027-06' o null (sin fecha). auto: apartar sola cada quincena; ultimaAuto: la quincena
// en que ya se apartó sola ('2026-12-15').
export type MetaMia = { id: string; nombre: string; color: string; monto: number; fecha: string | null; porQuincena?: number; auto: boolean; ultimaAuto?: string; creadaEn: number }
// Plata que se puso (+) o se sacó (−) de una meta. renglon_id: lo que eso anotó en el mes.
export type MovMeta = { id: string; meta_id: string; monto: number; motivo: string; fecha: string; renglon_id: string | null }
// Lo que cada quien pone en el ahorro del grupo (monto negativo = lo sacaron).
export type Aporte = { id: string; quien: string; monto: number; moneda: Moneda; fecha: string; nota: string }
export type Miembro = { grupo_id: string; user_id: string }

export type Gasto = {
  id: string
  grupo_id: string
  fecha: string
  descripcion: string
  categoria: string
  monto: number
  pagado_por: string
  division: Division
  medio: string
  partes: Parte[]
  // Un préstamo entre los dos va como un movimiento del grupo, con su motivo. La otra persona
  // lo confirma ("Está bien") o lo marca para revisarlo ("No es así"); nunca se borra solo.
  tipo?: 'gasto' | 'prestamo'
  motivo?: string
  estado?: 'pendiente' | 'ok' | 'rechazada'
  creadoPor?: string
}

export type PagoGrupo = { id: string; grupo_id: string; de: string; a: string; monto: number; fecha: string; nota: string }

export type Cuenta = { id: string; nombre: string; tipo: string; efectivo_suelto: number; orden: number; moneda?: Moneda }
export type Sobre = { id: string; nombre: string; monto: number; cuenta_id: string | null; orden: number; moneda?: Moneda }

// 'cambio': pasar plata de una moneda a otra. Va en pareja (sale de una, entra en la otra) con el mismo cambio_id.
export type TipoRenglon = 'entrada' | 'fijo' | 'extra' | 'transporte' | 'cambio'
// 'transporte': lo de cada semana (bus y uber) con que se arman las semanas de cada mes.
export type Plantilla = {
  id: string
  tipo: 'entrada' | 'fijo' | 'transporte'
  nombre: string
  monto: number
  dia_vence: number | null
  cuenta_id: string | null
  orden: number
  moneda?: Moneda
  bus?: number
  uber?: number
}
export type Renglon = {
  id: string
  mes: string
  tipo: TipoRenglon
  nombre: string
  monto: number
  hecho: boolean
  dia_vence: number | null
  cuenta_id: string | null
  gasto_id: string | null
  orden: number
  moneda?: Moneda
  cambio_id?: string
  grupo_id?: string
  // Lo que ya se pagó o se apartó de un gasto sin terminarlo (ej. ₡15,000 de ₡35,000 de impuestos).
  abonado?: number
  // Cuándo se agregó o cambió (para "Últimos movimientos").
  cambiadoEn?: number
  // Transporte por semana: monto = bus + uber.
  bus?: number
  uber?: number
  // Transporte por días: lo de un día (bus y uber) y cada día de la semana: voy, fui (gastado) o no.
  porDia?: { bus: number; uber: number }
  dias?: Record<string, 'voy' | 'fui' | 'no'>
}

export type Prestamo = {
  id: string
  nombre: string
  direccion: 'debo' | 'me_deben'
  monto_total: number
  cuota: number
  cuotas_total: number
  cuotas_pagadas: number
  dia_pago: number | null
  cuenta_id: string | null
  // A quién y para qué (préstamos con gente sin la app: Mamá, Josué…).
  persona?: string
  motivo?: string
}

// Nota rápida guardada: lo que escribió, dónde se acomodó y cómo deshacerlo.
export type Deshacer = { col: 'renglones' | 'prestamos' | 'eventos' | 'movsMeta'; id: string; antes?: Record<string, unknown> } | { grupo: string; col: 'gastos' | 'ahorros' | 'notas' | 'eventos'; id: string }
export type Nota = { id: string; texto: string; donde: string; detalle: string; color: string; deshacer: Deshacer[]; creadoEn: number }
// Calendario. 'pago' y 'mandado' son de cada quien (usuarios/{uid}/eventos); 'juntos' es del grupo
// (grupos/{gid}/eventos) y lo ven los dos.
export type TipoEvento = 'pago' | 'mandado' | 'juntos'
export type Evento = {
  id: string
  tipo: TipoEvento
  nombre: string
  fecha: string // 2026-12-06
  hora: string // "10:00" o ""
  lista: { n: string; hecho: boolean }[]
  presupuesto: number
  aMedias: boolean
  avisar: boolean
  autor: string
  grupo_id?: string
  // Si es un pago que ya estaba en el presupuesto (fijo o extra): no se cobra dos veces.
  renglon_id?: string | null
}

// Nota de los dos, la ve todo el grupo (chat de Juntos).
export type NotaGrupo = { id: string; autor: string; texto: string; resumen: string; creadoEn: number }
