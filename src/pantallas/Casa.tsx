import { useState } from 'react'
import { guardarPlan, leerTipoARi, listarAportes, misGrupos } from '../datos'
import { Cargando, Icono, MensajeError, leerMonto, useCarga, useHacer, useSesion } from '../comun'
import { colones, mesDe, moverMes, nombreMes } from '../dinero'
import { AhorroJuntos } from './AhorroJuntos'

const PLAN_INICIAL = ['Alquiler', 'Luz y agua', 'Internet', 'Súper']
const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']

// Sobre de la casa: cuánto llevan los dos, en qué mes llegan a la meta al ritmo de ahora,
// lo que ha ahorrado cada mes y cuánto van a gastar al mes cuando vivan juntos.
export function Casa({ id }: { id: string }) {
  const { yo, ir } = useSesion()
  const [error, setError] = useState<string | null>(null)
  const [nuevo, setNuevo] = useState('')
  const carga = useCarga(async () => {
    const grupo = (await misGrupos()).find((g) => g.id === id) ?? null
    const [aportes, tipoARi] = await Promise.all([grupo ? listarAportes(id) : Promise.resolve([]), leerTipoARi()])
    return { grupo, aportes, tipo: tipoARi?.compra ?? 0 }
  }, [id])
  const hacer = useHacer(setError, carga.recargar)
  const d = carga.datos

  if (!d) return <div className="contenido"><MensajeError texto={carga.error} />{!carga.error && <Cargando />}</div>
  if (!d.grupo) return <div className="contenido"><span className="suave">Este grupo ya no existe.</span></div>
  const grupo = d.grupo

  const col = (monto: number, moneda: string) => (moneda === 'USD' ? monto * d.tipo : monto)
  const miembros = [...grupo.miembros, ...Object.keys(grupo.personas ?? {}).filter((p) => !grupo.vinculos?.[p])]
  const nombre = (m: string) => (m === yo.id ? 'Usted' : grupo.nombres?.[m] ?? grupo.personas?.[m]?.nombre ?? 'Pareja')
  const total = d.aportes.reduce((s, a) => s + col(a.monto, a.moneda), 0)
  const dePersona = (m: string) => d.aportes.filter((a) => a.quien === m).reduce((s, a) => s + col(a.monto, a.moneda), 0)
  const meta = grupo.meta ? col(grupo.meta.monto, grupo.meta.moneda) : 0
  const faltan = Math.max(0, meta - total)

  // Ritmo: lo que ponen en promedio por mes, contando los meses en que pusieron algo.
  const porMes = new Map<string, number>()
  for (const a of d.aportes) porMes.set(a.fecha.slice(0, 7), (porMes.get(a.fecha.slice(0, 7)) ?? 0) + col(a.monto, a.moneda))
  const ritmo = porMes.size ? [...porMes.values()].reduce((s, v) => s + v, 0) / porMes.size : 0
  const llegan = meta && ritmo > 0 && faltan > 0 ? moverMes(mesDe(new Date()), Math.ceil(faltan / ritmo)) : null

  // Lo que puso usted los últimos 7 meses.
  const hoy = mesDe(new Date())
  const hist = Array.from({ length: 7 }, (_, i) => moverMes(hoy, i - 6)).map((m) => ({
    m,
    v: d.aportes.filter((a) => a.quien === yo.id && a.fecha.startsWith(m)).reduce((s, a) => s + col(a.monto, a.moneda), 0),
  }))
  const tope = Math.max(1, ...hist.map((h) => h.v))

  const plan = grupo.plan ?? Object.fromEntries(PLAN_INICIAL.map((n) => [n, 0]))
  const totalPlan = Object.values(plan).reduce((s, v) => s + v, 0)
  const cambiarPlan = (nuevoPlan: Record<string, number>) => hacer(() => guardarPlan(grupo.id, nuevoPlan))
  const colores = ['var(--tinta)', 'var(--fabi)']

  return (
    <div className="contenido" style={{ gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <button className="atras" aria-label="Volver" onClick={() => ir({ p: 'juntos' })}><Icono n="atras" /></button>
        <h1 className="ttl">Nuestra casa</h1>
      </div>
      <MensajeError texto={error ?? carga.error} />

      <div className="sobre" style={{ background: 'var(--s-casa)', cursor: 'default' }}>
        <div className="solapa" style={{ background: 'var(--s-casa-solapa)', height: 40 }} />
        <div className="cuerpo" style={{ padding: '2px 18px 18px', gap: 8 }}>
          <span className="monto" style={{ fontSize: 38, lineHeight: 1 }}>{colones(total)}</span>
          <span className="peq" style={{ color: 'var(--usd-txt)', fontWeight: 600 }}>{meta ? `Meta ${colones(meta)} · faltan ${colones(faltan)}` : 'Todavía no tiene meta: póngala abajo.'}</span>
          <div style={{ height: 12, borderRadius: 6, background: 'var(--pista)', overflow: 'hidden', display: 'flex' }}>
            {miembros.map((m, i) => <div key={m} style={{ width: `${meta ? Math.min(100, (Math.max(0, dePersona(m)) / meta) * 100) : 0}%`, background: colores[i % 2] }} />)}
          </div>
          <div style={{ display: 'flex', gap: 14, fontSize: 13, fontWeight: 600, flexWrap: 'wrap' }}>
            {miembros.map((m, i) => <span key={m} style={{ color: i % 2 ? 'var(--usd-sub)' : undefined }}>● {nombre(m)} {colones(dePersona(m))}</span>)}
          </div>
          {llegan && <span className="peq" style={{ fontWeight: 600, color: 'var(--usd-txt)' }}>Con {colones(ritmo)} al mes llegan en {nombreMes(llegan).toLowerCase()}</span>}
          {meta > 0 && faltan === 0 && <span className="peq" style={{ fontWeight: 700, color: 'var(--a-favor)' }}>¡Llegaron a la meta!</span>}
        </div>
      </div>

      <h2 className="h">Lo que usted ha ahorrado</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 8, alignItems: 'end', height: 100 }}>
        {hist.map((h, i) => (
          <div key={h.m} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, justifyContent: 'flex-end', height: 100 }}>
            <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--tinta2)' }}>{h.v ? `${Math.round(h.v / 1000)}k` : '0'}</span>
            <div style={{ width: '100%', height: Math.max(4, Math.round((h.v / tope) * 60)), background: i === 6 ? 'var(--fabi)' : 'var(--tinta)', borderRadius: 6 }} />
            <span className="peq suave">{MESES[Number(h.m.slice(5)) - 1]}</span>
          </div>
        ))}
      </div>

      <h2 className="h">Cuando vivamos juntos (por mes)</h2>
      <div className="suave-caja" style={{ padding: '2px 14px' }}>
        {Object.entries(plan).map(([n, v]) => (
          <div key={n} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: '1px solid var(--linea2)' }}>
            <span style={{ flex: 1, fontWeight: 600 }}>{n}</span>
            <input
              key={`${n}-${v}`}
              className="inp chico num"
              style={{ width: 120, textAlign: 'right', border: v ? undefined : '1.5px dashed var(--suave)' }}
              inputMode="decimal"
              defaultValue={v ? v.toLocaleString('en-US') : ''}
              placeholder="+ monto"
              aria-label={`Cuánto al mes en ${n}`}
              onBlur={(e) => {
                const n2 = leerMonto(e.target.value)
                if (n2 !== v) cambiarPlan({ ...plan, [n]: n2 })
              }}
            />
          </div>
        ))}
        <form style={{ display: 'flex', gap: 8, padding: '8px 0' }} onSubmit={(e) => (e.preventDefault(), nuevo.trim() && (cambiarPlan({ ...plan, [nuevo.trim()]: 0 }), setNuevo('')))}>
          <input className="inp chico" value={nuevo} onChange={(e) => setNuevo(e.target.value)} placeholder="Otra cosa (ej. Gas)" aria-label="Otro gasto de la casa" />
          <button className="btn chico borde">Agregar</button>
        </form>
      </div>
      {totalPlan > 0 && (
        <div className="suave-caja" style={{ display: 'flex', flexDirection: 'column', gap: 4, background: 'var(--campo)', borderColor: 'var(--campo)' }}>
          <span className="peq" style={{ fontWeight: 600 }}>Vivir juntos les costaría al mes</span>
          <span className="monto" style={{ fontSize: 22 }}>{colones(totalPlan)}</span>
          <span className="peq suave">A medias: {colones(totalPlan / 2)} cada uno</span>
        </div>
      )}

      <AhorroJuntos grupo={grupo} miembros={miembros} nombre={(m) => (m === yo.id ? 'Usted' : nombre(m))} />
    </div>
  )
}
