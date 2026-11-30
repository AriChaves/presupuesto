import { useState } from 'react'
import { agregar, agregarAporte, borrarAporte, guardarMeta, leerTipoARi, listarAportes } from '../datos'
import { BotonBorrar, Cargando, MensajeError, leerMonto, useCarga, useHacer, useSesion } from '../comun'
import { SIMBOLO, convertir, dinero, mesPresupuesto, nombreMes, type Moneda } from '../dinero'
import type { Grupo } from '../tipos'

// El ahorro de los dos dentro del grupo: una meta, lo que pone cada quien y cuánto llevan.
// Todo en colones para comparar; lo que se ahorra en dólares se cuenta con la compra de ARi.
export function AhorroJuntos({ grupo, miembros, nombre }: { grupo: Grupo; miembros: string[]; nombre: (id: string) => string }) {
  const { yo } = useSesion()
  const [error, setError] = useState<string | null>(null)
  const [poniendo, setPoniendo] = useState(false)
  const [editandoMeta, setEditandoMeta] = useState(false)
  const carga = useCarga(async () => {
    const [aportes, tipoARi] = await Promise.all([listarAportes(grupo.id), leerTipoARi()])
    return { aportes, tipo: tipoARi?.compra ?? 0 }
  }, [grupo.id])
  const hacer = useHacer(setError, carga.recargar)
  const d = carga.datos
  const meta = grupo.meta

  if (!d) return <div className="card pad"><MensajeError texto={carga.error} /><Cargando /></div>

  const enColones = (monto: number, moneda: Moneda) => (moneda === 'USD' ? convertir(Math.abs(monto), 'USD', d.tipo) * Math.sign(monto) : monto)
  const dePersona = (id: string) => d.aportes.filter((a) => a.quien === id).reduce((s, a) => s + enColones(a.monto, a.moneda), 0)
  const total = d.aportes.reduce((s, a) => s + enColones(a.monto, a.moneda), 0)
  const metaCol = meta ? enColones(meta.monto, meta.moneda) : 0
  const avance = metaCol > 0 ? Math.min(100, (total / metaCol) * 100) : 0
  const colores = ['var(--crc)', 'var(--usd)']
  const textos = ['var(--crc-txt)', 'var(--usd-txt)']

  return (
    <div className="card pad" style={{ gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
        <strong style={{ fontSize: 16 }}>Ahorro juntos</strong>
        <button className="btn texto" onClick={() => setEditandoMeta(!editandoMeta)}>{meta ? 'Cambiar meta' : 'Poner meta'}</button>
      </div>
      <MensajeError texto={error} />

      {editandoMeta && <FormMeta meta={meta} alGuardar={(m) => (setEditandoMeta(false), hacer(() => guardarMeta(grupo.id, m)))} />}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span className="suave peq">{meta ? `${meta.nombre} · para ${nombreMes(meta.fecha)}` : 'Llevan juntos'}</span>
        <span className="num" style={{ fontSize: 30, fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--verde)' }}>{dinero(total)}</span>
        {meta && <span className="suave peq num">de {dinero(meta.monto, meta.moneda)} · faltan {dinero(Math.max(0, metaCol - total))}</span>}
        {meta && <div className="progreso" style={{ height: 10 }}><div style={{ width: `${avance}%` }} /></div>}
        {d.aportes.some((a) => a.moneda === 'USD') && !d.tipo && <span className="peq debe">Ponga el tipo de ARi en Ajustes para contar los dólares.</span>}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(miembros.length, 2)}, minmax(0, 1fr))`, gap: 8 }}>
        {miembros.map((m, i) => (
          <div key={m} style={{ background: colores[i % 2], color: textos[i % 2], borderRadius: 16, padding: 12, display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span className="peq">{m === yo.id ? 'Usted' : nombre(m)}</span>
            <strong className="num" style={{ fontSize: 18 }}>{dinero(dePersona(m))}</strong>
          </div>
        ))}
      </div>

      {poniendo ? (
        <FormAporte miembros={miembros} nombre={(m) => (m === yo.id ? 'Yo' : nombre(m))} yo={yo.id} alCancelar={() => setPoniendo(false)}
          alGuardar={(a, anotar) => {
            setPoniendo(false)
            hacer(async () => {
              await agregarAporte(grupo.id, a)
              // Lo que pone usted sale de su presupuesto: va a Gastos extras del mes, ya pagado.
              if (anotar && a.quien === yo.id && a.monto > 0) {
                await agregar('renglones', { mes: mesPresupuesto(new Date()), tipo: 'extra', nombre: `Ahorro juntos (${grupo.nombre})`, monto: a.monto, moneda: a.moneda, hecho: true, dia_vence: null, cuenta_id: null, gasto_id: null, orden: 999 })
              }
            })
          }}
        />
      ) : (
        <button className="btn verde btn-ancho" onClick={() => setPoniendo(true)}>+ Poner ahorro</button>
      )}

      {d.aportes.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <span className="lbl" style={{ paddingBottom: 4 }}>Últimos</span>
          {d.aportes.slice(0, 6).map((a) => (
            <div key={a.id} className="renglon" style={{ padding: 0, cursor: 'default' }}>
              <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
                <span>{a.quien === yo.id ? 'Usted' : nombre(a.quien)}{a.nota ? ` · ${a.nota}` : ''}</span>
                <span className="suave peq">{a.fecha}</span>
              </span>
              <strong className={`num ${a.monto < 0 ? 'debe' : 'le-deben'}`}>{a.monto < 0 ? '−' : '+'}{dinero(Math.abs(a.monto), a.moneda)}</strong>
              <BotonBorrar etiqueta="este aporte" alBorrar={() => hacer(() => borrarAporte(grupo.id, a.id))} />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function FormMeta({ meta, alGuardar }: { meta?: Grupo['meta']; alGuardar: (m: NonNullable<Grupo['meta']>) => void }) {
  const [nombre, setNombre] = useState(meta?.nombre ?? 'Irnos a vivir')
  const [monto, setMonto] = useState(meta?.monto ? String(meta.monto) : '')
  const [moneda, setMoneda] = useState<Moneda>(meta?.moneda ?? 'CRC')
  const [fecha, setFecha] = useState(meta?.fecha ?? '2027-07')
  return (
    <form
      style={{ display: 'flex', flexDirection: 'column', gap: 8, background: 'var(--linea2)', borderRadius: 14, padding: 12 }}
      onSubmit={(e) => {
        e.preventDefault()
        if (nombre.trim() && leerMonto(monto) > 0) alGuardar({ nombre: nombre.trim(), monto: leerMonto(monto), moneda, fecha })
      }}
    >
      <input className="inp" value={nombre} onChange={(e) => setNombre(e.target.value)} aria-label="Para qué ahorran" placeholder="Para qué ahorran" />
      <div style={{ display: 'flex', gap: 8 }}>
        <MonedaBotones valor={moneda} alCambiar={setMoneda} />
        <input className="inp num" style={{ flex: 1, minWidth: 0 }} inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} placeholder="¿Cuánto necesitan?" aria-label="Cuánto necesitan" />
      </div>
      <label className="campo"><span>¿Para cuándo?</span><input className="inp" type="month" value={fecha} onChange={(e) => setFecha(e.target.value)} /></label>
      <button className="btn verde">Guardar meta</button>
    </form>
  )
}

function MonedaBotones({ valor, alCambiar }: { valor: Moneda; alCambiar: (m: Moneda) => void }) {
  return (
    <div className="segs" style={{ flexWrap: 'nowrap', flex: '0 0 auto' }}>
      {(['CRC', 'USD'] as Moneda[]).map((m) => (
        <button key={m} type="button" className={`seg ${valor === m ? 'on' : ''}`} style={{ width: 48 }} aria-label={m === 'CRC' ? 'Colones' : 'Dólares'} aria-pressed={valor === m} onClick={() => alCambiar(m)}>
          {SIMBOLO[m]}
        </button>
      ))}
    </div>
  )
}

function FormAporte(props: { miembros: string[]; nombre: (id: string) => string; yo: string; alCancelar: () => void; alGuardar: (a: { quien: string; monto: number; moneda: Moneda; fecha: string; nota: string }, anotar: boolean) => void }) {
  const { miembros, nombre, yo, alCancelar, alGuardar } = props
  const [quien, setQuien] = useState(yo)
  const [monto, setMonto] = useState('')
  const [moneda, setMoneda] = useState<Moneda>('CRC')
  const [nota, setNota] = useState('')
  const [saca, setSaca] = useState(false)
  const [anotar, setAnotar] = useState(true)
  return (
    <form
      style={{ display: 'flex', flexDirection: 'column', gap: 8, background: 'var(--linea2)', borderRadius: 14, padding: 12 }}
      onSubmit={(e) => {
        e.preventDefault()
        const n = leerMonto(monto)
        if (n > 0) alGuardar({ quien, monto: saca ? -n : n, moneda, fecha: new Date().toLocaleDateString('en-CA'), nota: nota.trim() }, anotar && !saca)
      }}
    >
      <div className="segs" style={{ display: 'grid', gridTemplateColumns: `repeat(${miembros.length}, minmax(0, 1fr))` }}>
        {miembros.map((m) => (
          <button key={m} type="button" className={`seg ${quien === m ? 'on' : ''}`} onClick={() => setQuien(m)}>{nombre(m)}</button>
        ))}
      </div>
      <div className="segs" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
        <button type="button" className={`seg ${!saca ? 'on' : ''}`} onClick={() => setSaca(false)}>Pone</button>
        <button type="button" className={`seg ${saca ? 'on' : ''}`} onClick={() => setSaca(true)}>Saca</button>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <MonedaBotones valor={moneda} alCambiar={setMoneda} />
        <input className="inp num" style={{ flex: 1, minWidth: 0 }} inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} placeholder="Monto" aria-label="Monto" autoFocus />
      </div>
      <input className="inp" value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Nota (opcional): aguinaldo, quincena…" aria-label="Nota" />
      {quien === yo && !saca && (
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14 }}>
          <input type="checkbox" checked={anotar} onChange={(e) => setAnotar(e.target.checked)} style={{ width: 20, height: 20, accentColor: 'var(--verde)' }} />
          Restarlo de mi presupuesto del mes
        </label>
      )}
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn verde" style={{ flex: 1 }}>Guardar</button>
        <button type="button" className="btn borde" onClick={alCancelar}>Cancelar</button>
      </div>
    </form>
  )
}
