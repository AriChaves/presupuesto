import { useState } from 'react'
import { agregar, agregarEventoGrupo, borrar, borrarDelGrupo, cambiar, cambiarEventoGrupo, listar, listarEventosGrupo, misGrupos, where } from '../datos'
import { BotonBorrar, Cargando, MensajeError, leerMonto, useCarga, useHacer, useSesion } from '../comun'
import { colones, dinero, faltaDe, fechaQuincena, mesDe, mesPresupuesto, moverMes, nombreMes, type ProximoPago } from '../dinero'
import { cuadricula, fechaTexto } from '../calendario'
import type { Evento, Renglon, TipoEvento } from '../tipos'
import { cargarVencimientos } from './Pagos'

export const COLOR_EVENTO: Record<TipoEvento, { punto: string; fondo: string; solapa: string; nombre: string }> = {
  pago: { punto: '#E39A3B', fondo: 'var(--s-fijos)', solapa: 'var(--s-fijos-solapa)', nombre: 'Pago' },
  mandado: { punto: '#2E9B67', fondo: 'var(--s-transporte)', solapa: 'var(--s-transporte-solapa)', nombre: 'Mandado' },
  juntos: { punto: '#5562D9', fondo: 'var(--s-casa)', solapa: 'var(--s-casa-solapa)', nombre: 'Con Fabi' },
}
const SEMANA = ['L', 'K', 'M', 'J', 'V', 'S', 'D']
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']

// Todos los eventos (los suyos y los de los dos) y los pagos pendientes, para el calendario y los avisos.
export async function cargarCalendario(hasta: Date) {
  const mes = mesPresupuesto(new Date())
  const [propios, grupos, todos, renglones] = await Promise.all([
    listar<Evento>('eventos'),
    misGrupos(),
    cargarVencimientos(hasta),
    listar<Renglon>('renglones', where('mes', 'in', [mes, moverMes(mes, 1)])),
  ])
  const grupo = grupos.find((g) => g.meta) ?? grupos[0] ?? null
  const deGrupo = grupo ? await listarEventosGrupo(grupo.id) : []
  // Pagos del presupuesto que todavía no están pagados: se pueden poner en el calendario.
  const porPagar = renglones.filter((r) => (r.tipo === 'fijo' || r.tipo === 'extra') && !r.hecho && !r.grupo_id).sort((a, b) => a.mes.localeCompare(b.mes) || a.nombre.localeCompare(b.nombre))
  // Si un pago ya está en el calendario como evento, no sale dos veces.
  const ligados = new Set(propios.map((e) => e.renglon_id).filter(Boolean))
  const pagos = todos.filter((p) => !(p.ids ?? []).some((id) => ligados.has(id)))
  return { eventos: [...propios, ...deGrupo], pagos, grupo, porPagar }
}

// Calendario: el mes en cuadrícula (lunes primero) con puntos de color; al tocar un día se ve qué hay.
export function Calendario() {
  const { yo, abrirNota } = useSesion()
  const hoy = new Date()
  const [mes, setMes] = useState(mesDe(hoy))
  const [dia, setDia] = useState(hoy.getDate())
  const [agregando, setAgregando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const carga = useCarga(() => {
    const [a, m] = mes.split('-').map(Number)
    return cargarCalendario(new Date(a, m, 0))
  }, [mes])
  const hacer = useHacer(setError, carga.recargar)
  const d = carga.datos

  const delDia = (n: number) => {
    const f = fechaTexto(mes, n)
    return { eventos: d?.eventos.filter((e) => e.fecha === f) ?? [], pagos: d?.pagos.filter((p) => p.fecha.toLocaleDateString('en-CA') === f) ?? [] }
  }
  // Días de salario: el 15 y el fin de mes (si caen en fin de semana, el viernes antes).
  const salario = [fechaQuincena(mes, 15), fechaQuincena(moverMes(mes, 1), 30)].filter((f) => mesDe(f) === mes).map((f) => f.getDate())
  const esHoy = (n: number) => mes === mesDe(hoy) && n === hoy.getDate()
  const sel = delDia(dia)
  const fSel = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5)) - 1, dia)

  const cambiarLista = (e: Evento, lista: Evento['lista']) => hacer(() => (e.grupo_id ? cambiarEventoGrupo(e.grupo_id, e.id, { lista }) : cambiar('eventos', e.id, { lista })))
  const quitar = (e: Evento) => hacer(() => (e.grupo_id ? borrarDelGrupo(e.grupo_id, 'eventos', e.id) : borrar('eventos', e.id)))

  return (
    <div className="contenido" style={{ gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button className="redondo" style={{ width: 36, height: 36 }} aria-label="Mes anterior" onClick={() => (setMes(moverMes(mes, -1)), setDia(1))}>‹</button>
          <h1 className="ttl">{nombreMes(mes, false)}</h1>
          <button className="redondo" style={{ width: 36, height: 36 }} aria-label="Mes siguiente" onClick={() => (setMes(moverMes(mes, 1)), setDia(1))}>›</button>
        </div>
        <button className="btn verde chico" style={{ minHeight: 40 }} onClick={() => setAgregando(true)}>+ Agregar</button>
      </div>
      <MensajeError texto={error ?? carga.error} />

      {agregando && d && (
        <AgregarEvento
          fechaInicial={fechaTexto(mes, dia)}
          hayGrupo={!!d.grupo}
          porPagar={d.porPagar}
          alCancelar={() => setAgregando(false)}
          alGuardar={(e) => {
            setAgregando(false)
            hacer(() => (e.tipo === 'juntos' && d.grupo ? agregarEventoGrupo(d.grupo.id, { ...e, autor: yo.id }) : agregar('eventos', { ...e, autor: yo.id })))
          }}
        />
      )}

      {!d ? (
        <Cargando />
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4, textAlign: 'center' }}>
            {SEMANA.map((s) => <span key={s} className="peq suave" style={{ fontWeight: 700 }}>{s}</span>)}
            {cuadricula(mes).map((n, i) => {
              if (n === null) return <span key={i} />
              const x = delDia(n)
              const puntos = [...new Set([...x.eventos.map((e) => COLOR_EVENTO[e.tipo].punto), ...(x.pagos.length ? [COLOR_EVENTO.pago.punto] : [])])]
              const elegido = n === dia
              return (
                <button
                  key={i}
                  onClick={() => setDia(n)}
                  aria-label={`${n}${puntos.length ? ', con cosas' : ''}`}
                  aria-pressed={elegido}
                  style={{
                    height: 44,
                    borderRadius: 12,
                    border: 'none',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 3,
                    fontSize: 13,
                    fontWeight: 700,
                    background: esHoy(n) ? 'var(--tinta)' : 'var(--campo)',
                    color: esHoy(n) ? 'var(--en-tinta)' : 'var(--tinta)',
                    outline: elegido ? '2px solid var(--fabi)' : salario.includes(n) ? '2px solid var(--tinta)' : 'none',
                    outlineOffset: -2,
                  }}
                >
                  {n}
                  <span style={{ display: 'flex', gap: 2, height: 6 }}>
                    {puntos.map((c) => <span key={c} style={{ width: 6, height: 6, borderRadius: 3, background: c }} />)}
                  </span>
                </button>
              )
            })}
          </div>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 12, fontWeight: 600, color: 'var(--tinta2)' }}>
            <span style={{ color: 'var(--naranja)' }}>● Pago</span><span style={{ color: 'var(--a-favor)' }}>● Mandado</span><span style={{ color: 'var(--usd-sub)' }}>● Con Fabi</span><span>▢ Salario</span>
          </div>

          <h2 className="h">{DIAS[fSel.getDay()]} {dia}</h2>
          {sel.eventos.length === 0 && sel.pagos.length === 0 && <span className="suave">Nada este día.</span>}
          {sel.pagos.map((p, i) => <FilaPago key={i} p={p} />)}
          {sel.eventos.map((e) => {
            const c = COLOR_EVENTO[e.tipo]
            return (
              <div key={e.id} className="sobre" style={{ background: c.fondo, cursor: 'default' }}>
                <div className="solapa" style={{ background: c.solapa, height: 20 }} />
                <div className="cuerpo" style={{ gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <strong>{e.nombre}{e.hora ? ` · ${e.hora}` : ''}</strong>
                    <span className="etiqueta" style={{ background: 'var(--chip)' }}>{e.tipo === 'juntos' ? 'Los dos' : c.nombre}</span>
                  </div>
                  {(e.presupuesto > 0 || e.aMedias) && <span className="peq">{e.presupuesto > 0 ? `Presupuesto ${colones(e.presupuesto)}` : ''}{e.aMedias ? `${e.presupuesto > 0 ? ' · ' : ''}a medias` : ''}</span>}
                  {e.lista.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {e.lista.map((l, k) => (
                        <label key={k} style={{ fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6, background: 'var(--chip)', padding: '5px 9px', borderRadius: 9, cursor: 'pointer' }}>
                          <input type="checkbox" checked={l.hecho} onChange={() => cambiarLista(e, e.lista.map((y, j) => (j === k ? { ...y, hecho: !y.hecho } : y)))} style={{ accentColor: 'var(--tinta)' }} />
                          {l.n}
                        </label>
                      ))}
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    {e.renglon_id ? (
                      d.porPagar.some((r) => r.id === e.renglon_id) ? (
                        <button className="btn verde chico" style={{ flex: 1 }} onClick={() => hacer(() => cambiar('renglones', e.renglon_id!, { hecho: true }))}>
                          Ya lo pagué
                        </button>
                      ) : (
                        <span className="peq" style={{ flex: 1, fontWeight: 700 }}>Pagado ✓ (ya está en su presupuesto)</span>
                      )
                    ) : (e.lista.length > 0 || e.presupuesto > 0) && (
                      <button className="btn verde chico" style={{ flex: 1 }} onClick={() => abrirNota(`${e.nombre.toLowerCase()} ${e.presupuesto || ''}${e.aMedias ? ' a medias' : ''}`.replace(/\s+/g, ' ').trim(), e.tipo === 'juntos')}>
                        Ya compramos → anotar gasto
                      </button>
                    )}
                    <BotonBorrar etiqueta={e.nombre} alBorrar={() => quitar(e)} />
                  </div>
                </div>
              </div>
            )
          })}
        </>
      )}
    </div>
  )
}

function FilaPago({ p }: { p: ProximoPago }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'var(--s-fijos)', borderRadius: 14, padding: '10px 14px' }}>
      <span style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <strong>{p.nombre}</strong>
        <span className="peq suave">Pago · {p.estado.toLowerCase()}</span>
      </span>
      <span className="monto">{dinero(p.monto, p.moneda)}</span>
    </div>
  )
}

type Nuevo = Omit<Evento, 'id' | 'autor' | 'grupo_id'>

function AgregarEvento({ fechaInicial, hayGrupo, porPagar, alCancelar, alGuardar }: { fechaInicial: string; hayGrupo: boolean; porPagar: Renglon[]; alCancelar: () => void; alGuardar: (e: Nuevo) => void }) {
  const [tipo, setTipo] = useState<TipoEvento>(hayGrupo ? 'juntos' : 'mandado')
  const [nombre, setNombre] = useState('')
  const [fecha, setFecha] = useState(fechaInicial)
  const [hora, setHora] = useState('')
  const [lista, setLista] = useState<string[]>([])
  const [cosa, setCosa] = useState('')
  const [presupuesto, setPresupuesto] = useState('')
  const [aMedias, setAMedias] = useState(hayGrupo)
  const [avisar, setAvisar] = useState(true)
  const [ligado, setLigado] = useState<Renglon | null>(null)
  const tipos: TipoEvento[] = hayGrupo ? ['pago', 'mandado', 'juntos'] : ['pago', 'mandado']

  return (
    <div className="suave-caja" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h2 className="h">Agregar al calendario</h2>
      <span className="peq" style={{ fontWeight: 700 }}>¿Qué es?</span>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${tipos.length}, minmax(0, 1fr))`, gap: 6 }}>
        {tipos.map((t) => (
          <button key={t} type="button" onClick={() => (setTipo(t), setAMedias(t === 'juntos'))} aria-pressed={tipo === t}
            style={{ height: 46, borderRadius: 14, border: `2px solid ${tipo === t ? 'var(--tinta)' : COLOR_EVENTO[t].fondo}`, background: COLOR_EVENTO[t].fondo, fontWeight: 700, cursor: 'pointer' }}>
            {COLOR_EVENTO[t].nombre}
          </button>
        ))}
      </div>
      {tipo === 'pago' && porPagar.length > 0 && (
        <label className="campo">
          <span>¿Es un pago que ya tiene en el presupuesto?</span>
          <select
            className="inp"
            value={ligado?.id ?? ''}
            onChange={(e) => {
              const r = porPagar.find((x) => x.id === e.target.value) ?? null
              setLigado(r)
              if (r) (setNombre(r.nombre), setPresupuesto(String(faltaDe(r))), setAMedias(false))
            }}>
            <option value="">No, es uno nuevo</option>
            {porPagar.map((r) => (
              <option key={r.id} value={r.id}>{r.nombre} · {dinero(faltaDe(r), r.moneda)}{r.mes !== mesPresupuesto(new Date()) ? ` (${nombreMes(r.mes, false)})` : ''}</option>
            ))}
          </select>
          {ligado && <span className="peq suave">Ya está en su presupuesto: no se vuelve a cobrar. Cuando lo pague, toque "Ya lo pagué".</span>}
        </label>
      )}
      <label className="campo"><span>Nombre</span><input className="inp" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Súper juntos" /></label>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
        <label className="campo"><span>Día</span><input className="inp" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} /></label>
        <label className="campo"><span>Hora</span><input className="inp" type="time" value={hora} onChange={(e) => setHora(e.target.value)} /></label>
      </div>
      <span className="peq" style={{ fontWeight: 700 }}>Lista de compras</span>
      <div className="suave-caja" style={{ padding: '4px 14px' }}>
        {lista.map((l, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: '1px solid var(--linea2)' }}>
            <span style={{ flex: 1, fontWeight: 600 }}>{l}</span>
            <button className="btn texto" style={{ minHeight: 30 }} onClick={() => setLista(lista.filter((_, j) => j !== i))}>Quitar</button>
          </div>
        ))}
        <form style={{ display: 'flex', gap: 8, padding: '6px 0' }} onSubmit={(e) => (e.preventDefault(), cosa.trim() && (setLista([...lista, cosa.trim()]), setCosa('')))}>
          <input className="inp chico" value={cosa} onChange={(e) => setCosa(e.target.value)} placeholder="+ agregar cosa" aria-label="Cosa de la lista" />
          <button className="btn chico borde">Agregar</button>
        </form>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
        <label className="campo"><span>Presupuesto</span><input className="inp num" inputMode="decimal" value={presupuesto} readOnly={!!ligado} onChange={(e) => setPresupuesto(e.target.value)} placeholder="₡" /></label>
        <div className="campo">
          <span>Se paga</span>
          <div className="segs" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
            <button type="button" className={`seg ${!aMedias ? 'on' : ''}`} onClick={() => setAMedias(false)}>Mío</button>
            <button type="button" className={`seg ${aMedias ? 'on' : ''}`} disabled={!hayGrupo} onClick={() => setAMedias(true)}>A medias</button>
          </div>
        </div>
      </div>
      <label className="suave-caja" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ flex: 1, fontWeight: 600 }}>{tipo === 'juntos' ? 'Avisarnos a los dos' : 'Avisarme'}</span>
        <input type="checkbox" checked={avisar} onChange={(e) => setAvisar(e.target.checked)} style={{ width: 22, height: 22, accentColor: 'var(--tinta)' }} />
      </label>
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn verde" style={{ flex: 1 }} disabled={!nombre.trim() || !fecha}
          onClick={() => alGuardar({ tipo, nombre: nombre.trim(), fecha, hora, lista: lista.map((n) => ({ n, hecho: false })), presupuesto: leerMonto(presupuesto), aMedias, avisar, renglon_id: tipo === 'pago' && ligado ? ligado.id : null })}>
          Guardar
        </button>
        <button className="btn borde" onClick={alCancelar}>Cancelar</button>
      </div>
    </div>
  )
}
