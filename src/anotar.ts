// Guarda una nota rápida donde va (sobre, grupo, deudas, ahorro) y deja anotado cómo deshacerla.
// La interpretación de la línea está en notas.ts; aquí solo se escribe, y solo cuando la
// persona tocó "Anotar".
import { agregar, agregarAporte, agregarEventoGrupo, agregarGasto, agregarNotaGrupo, borrar, borrarDelGrupo, cambiar, listar, misGrupos, where } from './datos'
import { colones, contado, dividir, mesDe, mesPresupuesto, moverMes } from './dinero'
import { fechaDeDia, type Contexto, type Borrador, type Persona } from './notas'
import type { Deshacer, Grupo, MetaMia, Nota, Perfil, Prestamo, Renglon } from './tipos'
import { moverMeta } from './metasDatos'

export type Entorno = { yo: Perfil; grupo: Grupo | null; pareja: Persona | null; mes: string; renglones: Renglon[]; prestamos: Prestamo[]; metas: MetaMia[] }

// Con quién se comparte: la otra persona del grupo (con cuenta o anotada sin cuenta).
export function parejaDe(g: Grupo | null, yo: string): Persona | null {
  if (!g) return null
  const id = g.miembros.find((m) => m !== yo)
  if (id) return { id, nombre: g.nombres?.[id] ?? 'Pareja' }
  const sinCuenta = Object.entries(g.personas ?? {}).find(([pid]) => !g.vinculos?.[pid])
  return sinCuenta ? { id: sinCuenta[0], nombre: sinCuenta[1].nombre } : null
}

export async function cargarEntorno(yo: Perfil): Promise<Entorno> {
  const mes = mesPresupuesto(new Date())
  const [grupos, renglones, prestamos, metas] = await Promise.all([misGrupos(), listar<Renglon>('renglones', where('mes', '==', mes)), listar<Prestamo>('prestamos'), listar<MetaMia>('metas')])
  const grupo = grupos.find((g) => g.meta) ?? grupos[0] ?? null
  return { yo, grupo, pareja: parejaDe(grupo, yo.id), mes, renglones, prestamos, metas }
}

export function contextoDe(e: Entorno): Contexto {
  const nombres = [...new Set(e.prestamos.map((p) => p.persona).filter((n): n is string => !!n))]
  return {
    pareja: e.pareja,
    personas: nombres.filter((n) => n !== e.pareja?.nombre).map((nombre) => ({ id: `persona:${nombre}`, nombre })),
    fijos: e.renglones.filter((r) => r.tipo === 'fijo').map((r) => r.nombre),
    metas: e.metas.map((m) => m.nombre),
  }
}

export const COLOR = { transporte: 'var(--s-transporte)', extras: 'var(--s-extras)', fijos: 'var(--s-fijos)', juntos: 'var(--s-casa)', deuda: 'var(--debe-fondo)', libre: 'var(--s-libre)' }

type Resultado = { donde: string; detalle: string; color: string; deshacer: Deshacer[]; resumenGrupo?: string }

const hoy = () => new Date().toLocaleDateString('en-CA')
const base = (mes: string) => ({ mes, cuenta_id: null, gasto_id: null, orden: 999, moneda: 'CRC', dia_vence: null })

export async function anotar(b: Borrador, e: Entorno, texto: string): Promise<Nota> {
  const r = await guardar(b, e)
  // Lo de los dos también sale en el chat de Juntos, para que la otra persona lo vea.
  if (r.resumenGrupo && e.grupo) {
    const n = await agregarNotaGrupo(e.grupo.id, { autor: e.yo.id, texto, resumen: r.resumenGrupo, creadoEn: Date.now() })
    r.deshacer.push({ grupo: e.grupo.id, col: 'notas', id: n.id })
  }
  const nota = { texto, donde: r.donde, detalle: r.detalle, color: r.color, deshacer: r.deshacer, creadoEn: Date.now() }
  const ref = await agregar('notas', nota)
  return { id: ref.id, ...nota }
}

async function guardar(b: Borrador, e: Entorno): Promise<Resultado> {
  const necesitaGrupo = () => {
    if (!e.grupo || !e.pareja) throw new Error('Para esto hace falta el grupo con su pareja (Juntos).')
    return { grupo: e.grupo, pareja: e.pareja }
  }
  switch (b.tipo) {
    case 'gasto': {
      if (b.sobre === 'transporte') {
        // Va a la semana de transporte que todavía tiene plata; si no hay semanas, a Extras.
        const semanas = e.renglones.filter((x) => x.tipo === 'transporte').sort((a, z) => (a.orden ?? 0) - (z.orden ?? 0))
        const semana = semanas.find((x) => !x.hecho && contado(x) < x.monto) ?? null
        if (semana) {
          const abonado = Math.round(((semana.abonado ?? 0) + b.monto) * 100) / 100
          await cambiar('renglones', semana.id, abonado >= semana.monto ? { abonado, hecho: true } : { abonado })
          const quedan = semanas.reduce((s, x) => s + (x.id === semana.id ? Math.max(0, x.monto - abonado) : x.hecho ? 0 : x.monto - contado(x)), 0)
          return { donde: 'Sobre Transporte', detalle: `quedan ${colones(quedan)}`, color: COLOR.transporte, deshacer: [{ col: 'renglones', id: semana.id, antes: { abonado: semana.abonado ?? 0, hecho: semana.hecho } }] }
        }
      }
      if (b.sobre === 'fijos') {
        const fijo = e.renglones.find((x) => x.tipo === 'fijo' && b.concepto.toLowerCase().includes(x.nombre.toLowerCase().split(/\s/)[0]))
        if (fijo) {
          const abonado = Math.round(((fijo.abonado ?? 0) + b.monto) * 100) / 100
          await cambiar('renglones', fijo.id, abonado >= fijo.monto ? { abonado, hecho: true } : { abonado })
          return { donde: `Fijos · ${fijo.nombre}`, detalle: abonado >= fijo.monto ? 'pagado' : `faltan ${colones(fijo.monto - abonado)}`, color: COLOR.fijos, deshacer: [{ col: 'renglones', id: fijo.id, antes: { abonado: fijo.abonado ?? 0, hecho: fijo.hecho } }] }
        }
      }
      const ref = await agregar('renglones', { ...base(e.mes), tipo: 'extra', nombre: b.concepto, monto: b.monto, hecho: true })
      return { donde: 'Sobre Extras', detalle: colones(b.monto), color: COLOR.extras, deshacer: [{ col: 'renglones', id: ref.id }] }
    }

    case 'pago_fijo': {
      const fijo = e.renglones.find((x) => x.tipo === 'fijo' && x.nombre === b.fijo)
      if (!fijo) throw new Error(`No encontré "${b.buscado}" en los gastos fijos de este mes.`)
      await cambiar('renglones', fijo.id, { hecho: true })
      return { donde: `Pagos · ${fijo.nombre} ✓`, detalle: 'sale del sobre Fijos', color: COLOR.fijos, deshacer: [{ col: 'renglones', id: fijo.id, antes: { hecho: fijo.hecho } }] }
    }

    case 'medias': {
      const { grupo, pareja } = necesitaGrupo()
      const pagador = b.pagoYo ? e.yo.id : pareja.id
      const partes = dividir(b.monto, 'mitad', [e.yo.id, pareja.id], pagador)
      const gid = await agregarGasto(grupo.id, { fecha: hoy(), descripcion: b.concepto, categoria: 'Extra', monto: b.monto, pagado_por: pagador, division: 'mitad', medio: '', partes, tipo: 'gasto' })
      // Su parte sale de su presupuesto. Si pagó la pareja, se le paga con la quincena del 30 del mes siguiente.
      const mesGasto = mesDe(new Date())
      const mia = await agregar('renglones', {
        ...base(b.pagoYo ? mesGasto : moverMes(mesGasto, 1)),
        tipo: 'extra',
        nombre: `${b.concepto} (${grupo.nombre})`,
        monto: b.cadaUno,
        hecho: b.pagoYo,
        dia_vence: b.pagoYo ? null : 30,
        gasto_id: gid,
        grupo_id: grupo.id,
      })
      const quien = b.pagoYo ? `${pareja.nombre} le debe ${colones(b.cadaUno)}` : `usted le debe ${colones(b.cadaUno)}`
      return { donde: 'Juntos', detalle: `c/u ${colones(b.cadaUno)} · ${quien}`, color: COLOR.juntos, deshacer: [{ grupo: grupo.id, col: 'gastos', id: gid }, { col: 'renglones', id: mia.id }], resumenGrupo: `${b.concepto} · c/u ${colones(b.cadaUno)}` }
    }

    case 'prestamo': {
      // Con la pareja: va al grupo, para que se descuente sola y la otra persona la vea y la confirme.
      if (e.grupo && e.pareja && b.persona.id === e.pareja.id) {
        const { grupo, pareja } = necesitaGrupo()
        const pagador = b.meDeben ? e.yo.id : pareja.id
        const debe = b.meDeben ? pareja.id : e.yo.id
        const gid = await agregarGasto(grupo.id, {
          fecha: hoy(),
          descripcion: b.motivo || 'Préstamo',
          categoria: 'Préstamo',
          monto: b.monto,
          pagado_por: pagador,
          division: 'partes',
          medio: '',
          partes: [{ user_id: debe, monto: b.monto }, { user_id: pagador, monto: 0 }],
          tipo: 'prestamo',
          motivo: b.motivo,
          estado: 'pendiente',
        })
        const frase = b.meDeben ? `${pareja.nombre} le debe ${colones(b.monto)}` : `usted le debe ${colones(b.monto)}`
        return { donde: `Deudas · ${pareja.nombre}`, detalle: frase, color: COLOR.deuda, deshacer: [{ grupo: grupo.id, col: 'gastos', id: gid }], resumenGrupo: `${b.meDeben ? 'Préstamo a' : 'Préstamo de'} ${pareja.nombre} · ${colones(b.monto)}${b.motivo ? ` · ${b.motivo}` : ''}` }
      }
      // Con alguien sin la app: solo lo ve quien lo anotó.
      const ref = await agregar('prestamos', {
        nombre: b.motivo ? `${b.persona.nombre} · ${b.motivo}` : b.persona.nombre,
        persona: b.persona.nombre,
        motivo: b.motivo,
        direccion: b.meDeben ? 'me_deben' : 'debo',
        monto_total: b.monto,
        cuota: b.monto,
        cuotas_total: 1,
        cuotas_pagadas: 0,
        dia_pago: null,
        cuenta_id: null,
      })
      return { donde: `Deudas · ${b.persona.nombre}`, detalle: b.meDeben ? `le debe ${colones(b.monto)}` : `usted le debe ${colones(b.monto)}`, color: COLOR.deuda, deshacer: [{ col: 'prestamos', id: ref.id }] }
    }

    case 'ahorro': {
      if (b.meta) {
        const meta = e.metas.find((m) => m.nombre === b.meta)
        if (!meta) throw new Error('No encuentro esa meta.')
        const r = await moverMeta(meta, b.monto, b.monto < 0 ? 'Nota rápida' : '')
        const d: Deshacer[] = [{ col: 'movsMeta', id: r.mov }, { col: 'renglones', id: r.renglon }]
        return { donde: `Meta · ${meta.nombre}`, detalle: `${b.monto < 0 ? '−' : '+'}${colones(Math.abs(b.monto))}`, color: COLOR.libre, deshacer: d }
      }
      const { grupo } = necesitaGrupo()
      const a = await agregarAporte(grupo.id, { quien: e.yo.id, monto: b.monto, moneda: 'CRC', fecha: hoy(), nota: 'Nota rápida' })
      const mia = await agregar('renglones', { ...base(e.mes), tipo: 'extra', nombre: `Ahorro juntos (${grupo.nombre})`, monto: b.monto, hecho: true })
      return { donde: 'Sobre de la casa', detalle: `+${colones(b.monto)}`, color: COLOR.juntos, deshacer: [{ grupo: grupo.id, col: 'ahorros', id: a.id }, { col: 'renglones', id: mia.id }], resumenGrupo: `Ahorro casa · +${colones(b.monto)}` }
    }

    case 'evento': {
      const f = fechaDeDia(b.dia, new Date())
      const fecha = f.toLocaleDateString('en-CA')
      const evento = { tipo: b.conPareja ? 'juntos' : 'mandado', nombre: b.concepto, fecha, hora: '', lista: [], presupuesto: 0, aMedias: b.conPareja, avisar: true, autor: e.yo.id } as const
      const dia = `${['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'][f.getDay()]} ${f.getDate()}`
      if (b.conPareja && e.grupo) {
        const ref = await agregarEventoGrupo(e.grupo.id, { ...evento, lista: [] })
        return { donde: `Calendario · ${dia}`, detalle: `con ${e.pareja?.nombre ?? 'su pareja'}`, color: COLOR.juntos, deshacer: [{ grupo: e.grupo.id, col: 'eventos', id: ref.id }], resumenGrupo: `${b.concepto} · ${dia}` }
      }
      const ref = await agregar('eventos', { ...evento, tipo: 'mandado', lista: [] })
      return { donde: `Calendario · ${dia}`, detalle: 'mandado', color: COLOR.transporte, deshacer: [{ col: 'eventos', id: ref.id }] }
    }

    default:
      throw new Error('Esta nota todavía no se puede anotar.')
  }
}

// Deshace todo lo que hizo la nota y la borra.
export async function deshacerNota(n: Nota) {
  for (const d of [...n.deshacer].reverse()) {
    if ('grupo' in d) await borrarDelGrupo(d.grupo, d.col, d.id)
    else if (d.antes) await cambiar(d.col, d.id, d.antes)
    else await borrar(d.col, d.id)
  }
  await borrar('notas', n.id)
}
