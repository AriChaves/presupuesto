import { useState } from 'react'
import { agregar, agregarAporte, guardarMeta } from '../datos'
import { BotonBorrar, Cargando, Icono, MensajeError, PedirMonto, leerMonto, useCarga, useHacer, useSesion, type Vista } from '../comun'
import { colones, nombreMes } from '../dinero'
import { fechaEn, fechaQueAlcanza, porQuincena, quincenaDe, quincenasHasta, repartir, type EstadoMeta } from '../metas'
import { COLORES_META, borrarMeta, borrarMov, cambiarMeta, cargarMetas, colorDe, crearMeta, moverMeta, ponerEnCasa, type CasaVista, type MetaVista } from '../metasDatos'
import { cargarQuincena } from '../quincena'

// Metas de ahorro (diseno/metas.dc.html): las suyas son privadas; "Con Fabi" es la casa del grupo.

const mesCorto = (f: string) => {
  const t = nombreMes(f)
  return t.charAt(0).toUpperCase() + t.slice(1, 3) + ' ' + f.slice(0, 4)
}

function Encabezado({ titulo, volver, extra }: { titulo: string; volver: Vista; extra?: React.ReactNode }) {
  const { ir } = useSesion()
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <button className="atras" aria-label="Volver" onClick={() => ir(volver)}><Icono n="atras" /></button>
      <h1 className="ttl" style={{ flex: 1 }}>{titulo}</h1>
      {extra}
    </div>
  )
}

function Etiqueta({ estado }: { estado: EstadoMeta }) {
  const mal = estado === 'Atrasada' || estado === 'En pausa'
  return <span style={{ background: 'var(--chip)', color: mal ? 'var(--debe)' : 'var(--a-favor)', borderRadius: 999, padding: '3px 10px', fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap' }}>{estado}</span>
}

const ritmoDe = (v: MetaVista) => `${v.meta.fecha ? mesCorto(v.meta.fecha) : 'Sin fecha'} · ${v.porQuincena ? `${colones(v.porQuincena)} por quincena` : 'sin monto por quincena'}`

// ───────────── 1 · Mis metas ─────────────
export function MisMetas() {
  const { yo, ir } = useSesion()
  const carga = useCarga(() => cargarMetas(yo.id), [])
  const d = carga.datos
  if (!d) return <div className="contenido"><MensajeError texto={carga.error} />{!carga.error && <Cargando />}</div>
  const total = d.mias.reduce((s, v) => s + v.lleva, 0) + (d.casa?.total ?? 0)
  const cuantas = d.mias.length + (d.casa?.grupo.meta ? 1 : 0)

  return (
    <div className="contenido" style={{ gap: 14 }}>
      <Encabezado titulo="Metas" volver={{ p: 'inicio' }} extra={<button className="btn chico verde" onClick={() => ir({ p: 'nuevaMeta' })}>+ Nueva meta</button>} />

      <div className="caja" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <span className="peq suave" style={{ fontWeight: 600 }}>Ahorrado en todas</span>
        <span className="monto" style={{ fontSize: 30 }}>{colones(total)}</span>
        <span className="peq suave">{cuantas} {cuantas === 1 ? 'meta' : 'metas'}{d.casa?.grupo.meta ? ' · 1 con ' + d.casa.nombreOtro : ''}</span>
      </div>

      {d.casa && (
        <>
          <h2 className="h">Con {d.casa.nombreOtro}</h2>
          <CasaTarjeta casa={d.casa} alTocar={() => ir({ p: 'casa', id: d.casa!.grupo.id })} />
        </>
      )}

      <h2 className="h">Mías</h2>
      {d.mias.length === 0 && <span className="suave">Todavía no tiene metas suyas. Toque "+ Nueva meta".</span>}
      {d.mias.map((v) => {
        const c = colorDe(v.meta.color)
        return (
          <button key={v.meta.id} className="sobre" style={{ background: c.bg }} onClick={() => ir({ p: 'meta', id: v.meta.id })}>
            <div className="solapa" style={{ background: c.fl, height: 20 }} />
            <div className="cuerpo" style={{ gap: 6, padding: '2px 16px 14px' }}>
              <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 15, fontWeight: 700 }}>{v.meta.nombre}</span>
                <Etiqueta estado={v.estado} />
              </span>
              <span><span className="monto" style={{ fontSize: 21 }}>{colones(v.lleva)}</span> <span className="peq" style={{ color: 'var(--tinta2)' }}>/ {colones(v.meta.monto)}</span></span>
              <div className="barrita"><div style={{ width: `${Math.min(100, (v.lleva / v.meta.monto) * 100)}%` }} /></div>
              <span className="peq" style={{ color: 'var(--tinta2)' }}>{ritmoDe(v)}</span>
            </div>
          </button>
        )
      })}

      <button className="btn borde" onClick={() => ir({ p: 'repartir' })}>Repartir el salario</button>
      <span className="peq suave">Con nota rápida: "ahorro viaje 10000" o "saqué 5000 de emergencias".</span>
    </div>
  )
}

function CasaTarjeta({ casa, alTocar }: { casa: CasaVista; alTocar: () => void }) {
  const m = casa.grupo.meta
  const ancho = (v: number) => `${casa.meta ? Math.min(100, (Math.max(0, v) / casa.meta) * 100) : 0}%`
  return (
    <button className="sobre" style={{ background: 'var(--s-casa)' }} onClick={alTocar}>
      <div className="solapa" style={{ background: 'var(--s-casa-solapa)', height: 20 }} />
      <div className="cuerpo" style={{ gap: 6, padding: '2px 16px 14px' }}>
        <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 15, fontWeight: 700 }}>{m?.nombre || 'Para irnos juntos'}</span>
          {casa.meta > 0 && <span style={{ background: 'var(--chip)', borderRadius: 999, padding: '3px 10px', fontSize: 12, fontWeight: 700 }}>{Math.floor((casa.total / casa.meta) * 100)}%</span>}
        </span>
        <span><span className="monto" style={{ fontSize: 21 }}>{colones(casa.total)}</span> {m && <span className="peq" style={{ color: 'var(--tinta2)' }}>de {colones(casa.meta)}</span>}</span>
        <div style={{ height: 10, borderRadius: 5, background: 'var(--pista)', overflow: 'hidden', display: 'flex' }}>
          <div style={{ width: ancho(casa.deYo), background: 'var(--tinta)' }} />
          <div style={{ width: ancho(casa.deOtro), background: 'var(--fabi)' }} />
        </div>
        <span className="peq" style={{ color: 'var(--usd-txt)', fontWeight: 600 }}>
          Usted {colones(casa.deYo)} · {casa.nombreOtro} {colones(casa.deOtro)}{m ? ` · para ${nombreMes(m.fecha).toLowerCase()}` : ' · toque para poner la meta'}
        </span>
      </div>
    </button>
  )
}

// ───────────── 2 · Una meta por dentro ─────────────
export function UnaMeta({ id }: { id: string }) {
  const { yo, ir } = useSesion()
  const [error, setError] = useState<string | null>(null)
  const [modo, setModo] = useState<'nada' | 'poner' | 'sacar'>('nada')
  const [motivo, setMotivo] = useState('')
  const carga = useCarga(() => cargarMetas(yo.id), [id])
  const hacer = useHacer(setError, carga.recargar)
  const v = carga.datos?.mias.find((x) => x.meta.id === id)
  if (!carga.datos) return <div className="contenido"><MensajeError texto={carga.error} />{!carga.error && <Cargando />}</div>
  if (!v) return <div className="contenido"><Encabezado titulo="Meta" volver={{ p: 'metas' }} /><span className="suave">Esta meta ya no existe.</span></div>

  const c = colorDe(v.meta.color)
  const falta = Math.max(0, v.meta.monto - v.lleva)
  const pct = Math.floor((v.lleva / v.meta.monto) * 100)
  const q = v.meta.fecha ? quincenasHasta(v.meta.fecha, new Date()) : 0

  return (
    <div className="contenido" style={{ gap: 12 }}>
      <Encabezado titulo={v.meta.nombre} volver={{ p: 'metas' }} />
      <span className="peq suave" style={{ marginTop: -8 }}>{v.meta.fecha ? `Para ${nombreMes(v.meta.fecha).toLowerCase()}` : 'Sin fecha'}</span>
      <MensajeError texto={error ?? carga.error} />

      <div className="sobre" style={{ background: c.bg, cursor: 'default' }}>
        <div className="solapa" style={{ background: c.fl, height: 34 }} />
        <div className="cuerpo" style={{ padding: '2px 18px 18px', gap: 8 }}>
          <span style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
            <span className="monto" style={{ fontSize: 34, lineHeight: 1 }}>{colones(v.lleva)}</span>
            <span className="peq" style={{ color: 'var(--tinta2)' }}>de {colones(v.meta.monto)}</span>
            <span style={{ marginLeft: 'auto', fontWeight: 700 }}>{pct}%</span>
          </span>
          <div className="barrita" style={{ height: 10 }}><div style={{ height: 10, width: `${Math.min(100, pct)}%` }} /></div>
          <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="peq" style={{ fontWeight: 600 }}>{falta ? `Faltan ${colones(falta)}` : '¡Ya la completó!'}</span>
            <Etiqueta estado={v.estado} />
          </span>
        </div>
      </div>

      {falta > 0 && (
        <div className="suave-caja" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {v.meta.fecha ? (
            <span>Aparte <strong>{colones(v.porQuincena)} cada quincena</strong> ({q} {q === 1 ? 'quincena' : 'quincenas'}) y llega justo en {nombreMes(v.meta.fecha).toLowerCase()}.</span>
          ) : (
            <>
              <span>Sin fecha: ¿cuánto quiere apartar cada quincena?</span>
              <input
                key={v.meta.porQuincena ?? 0}
                className="inp chico num"
                inputMode="decimal"
                defaultValue={v.meta.porQuincena ? String(v.meta.porQuincena) : ''}
                placeholder="₡ por quincena"
                aria-label="Cuánto apartar cada quincena"
                onBlur={(e) => {
                  const n = leerMonto(e.target.value)
                  if (n !== (v.meta.porQuincena ?? 0)) hacer(() => cambiarMeta(v.meta.id, { porQuincena: n }))
                }}
              />
            </>
          )}
        </div>
      )}

      {modo === 'poner' && <PedirMonto etiqueta="Cuánto pone" boton="Poner" alCancelar={() => setModo('nada')} alListo={(n) => (setModo('nada'), hacer(() => moverMeta(v.meta, n, '')))} />}
      {modo === 'sacar' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <input className="inp" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="¿Para qué la saca?" aria-label="Para qué saca la plata" autoFocus />
          <PedirMonto
            etiqueta="Cuánto saca"
            boton="Sacar"
            alCancelar={() => setModo('nada')}
            alListo={(n) => {
              if (!motivo.trim()) return setError('Escriba para qué saca la plata.')
              setModo('nada')
              setMotivo('')
              hacer(() => moverMeta(v.meta, -Math.min(n, v.lleva), motivo.trim()))
            }}
          />
        </div>
      )}
      {modo === 'nada' && (
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn verde" style={{ flex: 1 }} onClick={() => setModo('poner')}>Poner plata</button>
          <button className="btn borde" style={{ flex: 1 }} disabled={v.lleva <= 0} onClick={() => setModo('sacar')}>Sacar</button>
        </div>
      )}

      <label className="suave-caja" style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer' }}>
        <span style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
          <span style={{ fontWeight: 700 }}>Apartar sola cada quincena</span>
          <span className="peq suave">{v.porQuincena ? `${colones(v.porQuincena)} del sobre Libre cuando entra el salario` : 'Primero diga cuánto por quincena'}</span>
        </span>
        <input
          type="checkbox"
          style={{ width: 24, height: 24 }}
          checked={v.meta.auto}
          onChange={(e) => hacer(() => cambiarMeta(v.meta.id, e.target.checked ? { auto: true, ultimaAuto: quincenaDe(new Date()) } : { auto: false }))}
        />
      </label>

      <h2 className="h">Movimientos</h2>
      <div className="suave-caja" style={{ padding: '2px 14px' }}>
        {v.movs.length === 0 && <span className="suave" style={{ display: 'block', padding: '10px 0' }}>Todavía no ha puesto plata.</span>}
        {[...v.movs].reverse().map((m) => (
          <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: '1px solid var(--linea2)' }}>
            <span style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
              <span style={{ fontWeight: 600 }}>{m.monto < 0 ? `Saqué: ${m.motivo}` : m.motivo || 'Puse plata'}</span>
              <span className="peq suave">{m.fecha}</span>
            </span>
            <strong className="num" style={{ color: m.monto < 0 ? 'var(--debe)' : 'var(--a-favor)' }}>{m.monto < 0 ? '−' : '+'}{colones(Math.abs(m.monto))}</strong>
            <BotonBorrar etiqueta="este movimiento" alBorrar={() => hacer(() => borrarMov(m))} />
          </div>
        ))}
      </div>

      <div style={{ alignSelf: 'flex-start' }}>
        <BotonBorrar etiqueta={`la meta ${v.meta.nombre}`} texto="Borrar meta" pregunta="¿Borrar la meta? Lo anotado en el mes se queda" alBorrar={() => hacer(async () => (await borrarMeta(v), ir({ p: 'metas' })))} />
      </div>
    </div>
  )
}

// Lo libre del mes ahora (lo mismo que dice "Libre, sin sobre" en Sobres).
// Lo que le sobra en esta quincena (lo mismo que dice arriba en Sobres, ya con lo que debe a la pareja).
async function cargarLibre(yo: string): Promise<number> {
  return (await cargarQuincena(yo)).sobra
}

// ───────────── 3 · Nueva meta ─────────────
const PLAZOS = [{ t: '3 meses', m: 3 }, { t: '6 meses', m: 6 }, { t: '1 año', m: 12 }, { t: 'Sin fecha', m: 0 }]

export function NuevaMeta() {
  const { yo, ir } = useSesion()
  const [error, setError] = useState<string | null>(null)
  const [nombre, setNombre] = useState('')
  const [color, setColor] = useState('rosado')
  const [monto, setMonto] = useState('')
  const [ya, setYa] = useState('')
  const [plazo, setPlazo] = useState(6)
  const [deQuien, setDeQuien] = useState<'mia' | 'juntos'>('mia')
  const carga = useCarga(async () => ({ libre: await cargarLibre(yo.id), metas: await cargarMetas(yo.id) }), [])
  const hacer = useHacer(setError, () => undefined)
  const d = carga.datos
  const hoy = new Date()

  const total = leerMonto(monto)
  const tengo = leerMonto(ya)
  const falta = Math.max(0, total - tengo)
  const fecha = plazo ? fechaEn(plazo, hoy) : null
  const pq = fecha ? porQuincena({ monto: total, fecha, creadaEn: Date.now() }, tengo, hoy) : 0
  const libre = Math.max(0, d?.libre ?? 0)
  const casa = d?.metas.casa ?? null
  const otra = fecha && pq > libre ? fechaQueAlcanza(falta, libre, hoy) : null

  function crear() {
    if (!nombre.trim() || total <= 0) return setError('Ponga el nombre y cuánto quiere juntar.')
    hacer(async () => {
      if (deQuien === 'juntos') {
        if (!casa) throw new Error('Para una meta con su pareja hace falta el grupo (Juntos).')
        await guardarMeta(casa.grupo.id, { nombre: nombre.trim(), monto: total, moneda: 'CRC', fecha: fecha ?? fechaEn(12, hoy) })
        if (tengo > 0) await agregarAporte(casa.grupo.id, { quien: yo.id, monto: tengo, moneda: 'CRC', fecha: hoy.toLocaleDateString('en-CA'), nota: 'Lo que ya tenía' })
        return ir({ p: 'casa', id: casa.grupo.id })
      }
      const ref = await crearMeta({ nombre: nombre.trim(), color, monto: total, fecha, auto: false, creadaEn: Date.now() })
      // Lo que ya tenía no sale de este mes: se anota en la meta sin tocar el presupuesto.
      if (tengo > 0) await agregar('movsMeta', { meta_id: ref.id, monto: tengo, motivo: 'Lo que ya tenía', fecha: hoy.toLocaleDateString('en-CA'), renglon_id: null })
      ir({ p: 'meta', id: ref.id })
    })
  }

  const chip = (on: boolean) => ({ minHeight: 44, borderRadius: 999, padding: '0 14px', fontWeight: 700, border: on ? '2px solid var(--tinta)' : '2px solid var(--linea2)', background: on ? 'var(--tinta)' : 'var(--blanco)', color: on ? 'var(--en-tinta)' : 'var(--tinta)', font: 'inherit', cursor: 'pointer' })

  return (
    <div className="contenido" style={{ gap: 14 }}>
      <Encabezado titulo="Nueva meta" volver={{ p: 'metas' }} />
      <MensajeError texto={error ?? carga.error} />

      <label className="campo"><span>¿Para qué ahorra?</span><input className="inp" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Celular nuevo" /></label>

      <div className="campo">
        <span>Color de la alcancía</span>
        <div style={{ display: 'flex', gap: 10 }}>
          {Object.entries(COLORES_META).map(([k, c]) => (
            <button key={k} aria-label={c.n} aria-pressed={color === k} onClick={() => setColor(k)} style={{ width: 44, height: 44, borderRadius: 999, background: c.fl, border: color === k ? '3px solid var(--tinta)' : '3px solid transparent', cursor: 'pointer' }} />
          ))}
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10 }}>
        <label className="campo" style={{ flex: 1 }}><span>¿Cuánto?</span><input className="inp num" inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} placeholder="₡180.000" /></label>
        <label className="campo" style={{ flex: 1 }}><span>Ya tengo</span><input className="inp num" inputMode="decimal" value={ya} onChange={(e) => setYa(e.target.value)} placeholder="₡0" /></label>
      </div>

      <div className="campo">
        <span>¿Para cuándo?</span>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {PLAZOS.map((p) => <button key={p.t} style={chip(plazo === p.m)} onClick={() => setPlazo(p.m)}>{p.t}</button>)}
        </div>
      </div>

      <div className="campo">
        <span>¿De quién es?</span>
        <div style={{ display: 'flex', gap: 8 }}>
          <button style={chip(deQuien === 'mia')} onClick={() => setDeQuien('mia')}>Mía</button>
          <button style={chip(deQuien === 'juntos')} onClick={() => setDeQuien('juntos')} disabled={!casa}>Con {casa?.nombreOtro ?? 'su pareja'}</button>
        </div>
        {deQuien === 'juntos' && casa?.grupo.meta && <span className="peq debe">Ya tienen la meta "{casa.grupo.meta.nombre}": esta la reemplaza (lo ahorrado se queda).</span>}
        {deQuien === 'mia' && <span className="peq suave">Solo usted la ve.</span>}
      </div>

      {total > 0 && fecha && falta > 0 && (
        <div className="suave-caja" style={{ display: 'flex', flexDirection: 'column', gap: 4, background: pq > libre ? 'var(--debe-fondo)' : 'var(--campo)', borderColor: 'transparent' }}>
          <span>Le toca apartar <strong>{colones(deQuien === 'juntos' ? Math.ceil(pq / 2) : pq)} cada quincena</strong>{deQuien === 'juntos' ? ' cada uno' : ''} para llegar en {nombreMes(fecha).toLowerCase()}.</span>
          {deQuien === 'mia' && (pq > libre ? (
            <span className="peq">Hoy le quedan {colones(libre)} libres: <strong className="debe">no alcanza</strong>.{otra ? ` Puede ponerle ${nombreMes(otra.fecha).toLowerCase()} (${colones(otra.porQuincena)}).` : ''}</span>
          ) : (
            <span className="peq suave">Hoy le quedan {colones(libre)} libres: sí alcanza.</span>
          ))}
        </div>
      )}

      <button className="btn verde" onClick={crear}>Crear meta</button>
    </div>
  )
}

// ───────────── 4 · Entró el salario: repartir ─────────────
export function Repartir() {
  const { yo, ir } = useSesion()
  const [error, setError] = useState<string | null>(null)
  const [montos, setMontos] = useState<Record<string, number> | null>(null)
  const carga = useCarga(async () => {
    const [libre, metas] = await Promise.all([cargarLibre(yo.id), cargarMetas(yo.id)])
    return { libre, metas }
  }, [])
  const hacer = useHacer(setError, () => undefined)
  const d = carga.datos
  if (!d) return <div className="contenido"><MensajeError texto={carga.error} />{!carga.error && <Cargando />}</div>

  const casa = d.metas.casa?.grupo.meta ? d.metas.casa : null
  const filas = [
    ...(casa ? [{ id: 'casa', n: casa.grupo.meta!.nombre || 'Casa juntos', sub: `Con ${casa.nombreOtro}`, pide: casa.porQuincena, bg: 'var(--s-casa)' }] : []),
    ...d.metas.mias.filter((v) => v.estado !== 'Lista').map((v) => ({ id: v.meta.id, n: v.meta.nombre, sub: v.meta.fecha ? 'Para ir a tiempo' : 'Lo que eligió', pide: v.porQuincena, bg: colorDe(v.meta.color).bg })),
  ]
  const libre = Math.max(0, d.libre)
  const m = montos ?? repartir(libre, filas)
  const aMetas = filas.reduce((s, f) => s + (m[f.id] ?? 0), 0)
  const queda = libre - aMetas
  const poner = (id: string, n: number) => {
    const otros = aMetas - (m[id] ?? 0)
    setMontos({ ...m, [id]: Math.max(0, Math.min(Math.round(n), libre - otros)) })
  }
  const pausa = filas.filter((f) => f.id !== 'casa' && !(m[f.id] > 0)).map((f) => f.n)
  const q = quincenaDe(new Date())

  function apartar() {
    hacer(async () => {
      for (const f of filas) {
        const n = m[f.id] ?? 0
        if (n <= 0) continue
        if (f.id === 'casa' && casa) await ponerEnCasa(casa.grupo, yo.id, n)
        else {
          const v = d!.metas.mias.find((x) => x.meta.id === f.id)!
          await moverMeta(v.meta, n, '')
          if (v.meta.auto) await cambiarMeta(v.meta.id, { ultimaAuto: q })
        }
      }
      ir({ p: 'metas' })
    })
  }

  return (
    <div className="contenido" style={{ gap: 12 }}>
      <Encabezado titulo="Repartir" volver={{ p: 'inicio' }} />
      <MensajeError texto={error ?? carga.error} />
      <div className="caja" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <span className="peq suave" style={{ fontWeight: 600 }}>Le sobra esta quincena</span>
        <span className="monto" style={{ fontSize: 28 }}>{colones(libre)}</span>
        <span className="peq suave">¿Cuánto aparta para sus metas?</span>
      </div>

      {filas.length === 0 && (
        <span className="suave">No tiene metas todavía. <button className="btn texto" style={{ textDecoration: 'underline' }} onClick={() => ir({ p: 'nuevaMeta' })}>Crear una</button></span>
      )}
      {filas.map((f) => (
        <div key={f.id} style={{ display: 'flex', alignItems: 'center', gap: 8, background: f.bg, borderRadius: 16, padding: '10px 12px' }}>
          <span style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            <span style={{ fontWeight: 700 }}>{f.n}</span>
            <span className="peq" style={{ color: 'var(--tinta2)' }}>{(m[f.id] ?? 0) > 0 ? f.sub : 'En pausa'}</span>
          </span>
          <button className="btn chico borde" aria-label={`Menos en ${f.n}`} style={{ minWidth: 44, background: 'var(--chip)' }} onClick={() => poner(f.id, (m[f.id] ?? 0) - 1000)}>−</button>
          <input
            key={`${f.id}-${m[f.id] ?? 0}`}
            className="inp chico num"
            style={{ width: 96, textAlign: 'right', background: 'var(--chip)' }}
            inputMode="decimal"
            defaultValue={String(m[f.id] ?? 0)}
            aria-label={`Cuánto a ${f.n}`}
            onBlur={(e) => poner(f.id, leerMonto(e.target.value))}
          />
          <button className="btn chico borde" aria-label={`Más en ${f.n}`} style={{ minWidth: 44, background: 'var(--chip)' }} disabled={queda <= 0} onClick={() => poner(f.id, (m[f.id] ?? 0) + 1000)}>+</button>
        </div>
      ))}

      <div className="suave-caja" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span style={{ display: 'flex', justifyContent: 'space-between' }}><span>Libre ahora</span><strong className="num">{colones(libre)}</strong></span>
        <span style={{ display: 'flex', justifyContent: 'space-between' }}><span>A metas</span><strong className="num">−{colones(aMetas)}</strong></span>
        <span style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--linea2)', paddingTop: 6 }}><span style={{ fontWeight: 700 }}>Queda libre</span><strong className="num">{colones(queda)}</strong></span>
      </div>
      {pausa.length > 0 && <span className="peq suave">{pausa.join(', ')} {pausa.length === 1 ? 'queda' : 'quedan'} en pausa hasta que sobre más.</span>}

      <button className="btn verde" disabled={aMetas <= 0} onClick={apartar}>Apartar {colones(aMetas)}</button>
    </div>
  )
}
