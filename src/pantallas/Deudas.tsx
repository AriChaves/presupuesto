import { useState } from 'react'
import { agregar, cambiar, listar } from '../datos'
import { Cargando, Icono, MensajeError, cargarGrupos, leerMonto, useCarga, useHacer, useSesion } from '../comun'
import { colones } from '../dinero'
import { cuentaCon, desdeUltimoAMano, movimientosCon } from '../deudas'
import { anotar, cargarEntorno, parejaDe } from '../anotar'
import type { Prestamo } from '../tipos'

type Linea = { para: string; valor: number }
type PorPersona = { nombre: string; neto: number; lineas: Linea[]; conApp: boolean }

const pendiente = (p: Prestamo) => Math.max(0, p.monto_total - p.cuota * p.cuotas_pagadas)

// Quién me debe y a quién debo: una cuenta por persona, con sus motivos.
export function Deudas() {
  const { yo, ir } = useSesion()
  const [error, setError] = useState<string | null>(null)
  const [nuevo, setNuevo] = useState(false)
  const carga = useCarga(async () => {
    const [d, prestamos] = await Promise.all([cargarGrupos(), listar<Prestamo>('prestamos')])
    return { d, prestamos }
  }, [])
  const hacer = useHacer(setError, carga.recargar)
  const x = carga.datos

  const personas: PorPersona[] = []
  if (x) {
    const grupo = x.d.grupos.find((g) => g.meta) ?? x.d.grupos[0]
    const otro = grupo ? parejaDe(grupo, yo.id) : null
    if (grupo && otro) {
      const movs = movimientosCon(x.d.gastos.filter((g) => g.grupo_id === grupo.id), x.d.pagos.filter((p) => p.grupo_id === grupo.id), yo.id, otro.id)
      // Solo lo de después de la última vez que quedaron a mano.
      const ahora = desdeUltimoAMano(movs)
      const prestamos = ahora.filter((m) => m.tipo === 'Préstamo' && !m.porRevisar)
      const medias = ahora.filter((m) => m.tipo !== 'Préstamo' && !m.porRevisar)
      const lineas: Linea[] = prestamos.map((m) => ({ para: m.para, valor: m.valor }))
      const sumMedias = medias.reduce((s, m) => s + m.valor, 0)
      if (Math.abs(sumMedias) >= 0.5) lineas.push({ para: 'Gastos a medias y pagos', valor: sumMedias })
      const neto = cuentaCon(movs).neto
      if (Math.abs(neto) >= 0.5 || lineas.length) personas.push({ nombre: otro.nombre, neto, lineas, conApp: true })
    }
    // Préstamos personales (gente sin la app), juntos por persona.
    const porNombre = new Map<string, Linea[]>()
    for (const p of x.prestamos.filter((p) => pendiente(p) > 0)) {
      const quien = p.persona ?? p.nombre
      const valor = p.direccion === 'me_deben' ? pendiente(p) : -pendiente(p)
      porNombre.set(quien, [...(porNombre.get(quien) ?? []), { para: p.motivo || p.nombre, valor }])
    }
    for (const [nombre, lineas] of porNombre) personas.push({ nombre, neto: lineas.reduce((s, l) => s + l.valor, 0), lineas, conApp: false })
  }
  const meDeben = personas.filter((p) => p.neto > 0)
  const debo = personas.filter((p) => p.neto < 0)

  return (
    <div className="contenido" style={{ gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <button className="atras" aria-label="Volver" onClick={() => ir({ p: 'ajustes' })}><Icono n="atras" /></button>
        <h1 className="ttl">Deudas</h1>
      </div>
      <MensajeError texto={error ?? carga.error} />
      {!x ? (
        <Cargando />
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
            <div className="suave-caja" style={{ background: 'var(--a-favor-fondo)', borderColor: 'var(--a-favor-fondo)', display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span className="peq" style={{ fontWeight: 600 }}>Me deben</span>
              <span className="monto mas-txt" style={{ fontSize: 24 }}>{colones(meDeben.reduce((s, p) => s + p.neto, 0))}</span>
              <span className="peq suave">{meDeben.length} {meDeben.length === 1 ? 'persona' : 'personas'}</span>
            </div>
            <div className="suave-caja" style={{ background: 'var(--debe-fondo)', borderColor: 'var(--debe-fondo)', display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span className="peq" style={{ fontWeight: 600 }}>Yo debo</span>
              <span className="monto menos-txt" style={{ fontSize: 24 }}>{colones(-debo.reduce((s, p) => s + p.neto, 0))}</span>
              <span className="peq suave">{debo.length} {debo.length === 1 ? 'persona' : 'personas'}</span>
            </div>
          </div>

          {nuevo ? (
            <NuevoPrestamo conocidos={personas.filter((p) => !p.conApp).map((p) => p.nombre)} alCerrar={() => (setNuevo(false), carga.recargar())} hacerPersonal={hacer} />
          ) : (
            <button className="btn verde btn-ancho" onClick={() => setNuevo(true)}>+ Nuevo préstamo</button>
          )}

          <h2 className="h">Por persona</h2>
          {personas.length === 0 && <span className="suave">No le debe a nadie y nadie le debe.</span>}
          {personas.map((p) => (
            <div key={p.nombre} className="suave-caja" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className="av" style={{ background: p.conApp ? 'var(--fabi)' : 'var(--s-transporte)', color: p.conApp ? 'var(--en-tinta)' : 'var(--tinta)' }}>{p.nombre[0]}</span>
                <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
                  <strong>{p.nombre}</strong>
                  <span className="peq suave">{Math.abs(p.neto) < 0.5 ? 'Quedan a mano' : p.neto > 0 ? 'Le debe a usted' : 'Usted le debe'}{p.conApp ? ' · a la otra persona le sale' : ''}</span>
                </div>
                <span className={`monto ${p.neto >= 0 ? 'mas-txt' : 'menos-txt'}`} style={{ fontSize: 15 }}>{p.neto >= 0 ? '+' : '−'}{colones(Math.abs(p.neto))}</span>
              </div>
              {p.lineas.map((l, i) => (
                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, paddingLeft: 46 }}>
                  <span style={{ color: 'var(--tinta2)' }}>{l.para}</span>
                  <span className={l.valor >= 0 ? 'mas-txt' : 'menos-txt'} style={{ fontWeight: 700 }}>{l.valor >= 0 ? '+' : '−'}{colones(Math.abs(l.valor))}</span>
                </div>
              ))}
              {p.conApp && <button className="btn texto" style={{ alignSelf: 'flex-start' }} onClick={() => ir({ p: 'juntos' })}>Ver cómo se fue descontando</button>}
              {!p.conApp && (
                <button
                  className="btn texto"
                  style={{ alignSelf: 'flex-start' }}
                  onClick={() => hacer(() => Promise.all(x.prestamos.filter((q) => (q.persona ?? q.nombre) === p.nombre && pendiente(q) > 0).map((q) => cambiar('prestamos', q.id, { cuotas_pagadas: q.cuotas_total }))))}
                >
                  {p.neto > 0 ? 'Ya me pagó todo' : 'Ya le pagué todo'}
                </button>
              )}
            </div>
          ))}
        </>
      )}
    </div>
  )
}

function NuevoPrestamo({ conocidos, alCerrar, hacerPersonal }: { conocidos: string[]; alCerrar: () => void; hacerPersonal: (fn: () => Promise<unknown>) => Promise<void> }) {
  const { yo } = useSesion()
  const entorno = useCarga(() => cargarEntorno(yo), [yo.id])
  const [yoPreste, setYoPreste] = useState(false)
  const [quien, setQuien] = useState<string | null>(null)
  const [otra, setOtra] = useState('')
  const [para, setPara] = useState('')
  const [monto, setMonto] = useState('')
  const [dia, setDia] = useState('')
  const [partes, setPartes] = useState(false)
  const [cuotas, setCuotas] = useState('2')
  const [error, setError] = useState<string | null>(null)
  const e = entorno.datos
  const pareja = e?.pareja ?? null
  const nombre = quien === '+' ? otra.trim() : quien
  const esPareja = !!pareja && nombre === pareja.nombre

  async function guardar() {
    const n = leerMonto(monto)
    if (!e || !nombre || n <= 0) return setError('Falta quién y el monto.')
    setError(null)
    try {
      if (esPareja && pareja) {
        // Con la pareja va al grupo: se descuenta sola y a la otra persona le sale para confirmarla.
        await anotar({ tipo: 'prestamo', meDeben: yoPreste, persona: pareja, monto: n, motivo: para.trim() }, e, `${yoPreste ? 'le presté' : 'me prestó'} ${n} ${para}`.trim())
      } else {
        const total = Math.max(1, partes ? Number(cuotas) || 1 : 1)
        await hacerPersonal(() =>
          agregar('prestamos', {
            nombre: para.trim() ? `${nombre} · ${para.trim()}` : nombre,
            persona: nombre,
            motivo: para.trim(),
            direccion: yoPreste ? 'me_deben' : 'debo',
            monto_total: n,
            cuota: Math.round((n / total) * 100) / 100,
            cuotas_total: total,
            cuotas_pagadas: 0,
            dia_pago: dia ? Number(dia) : null,
            cuenta_id: null,
          }),
        )
      }
      alCerrar()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  const chip = (n: string, etiqueta = n) => (
    <button key={n} type="button" className={`seg ${quien === n ? 'on' : ''}`} style={{ flex: '0 0 auto' }} onClick={() => setQuien(n)}>{etiqueta}</button>
  )

  return (
    <div className="suave-caja" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h2 className="h">Nuevo préstamo</h2>
      <div className="segs" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
        <button type="button" className={`seg ${yoPreste ? 'on' : ''}`} onClick={() => setYoPreste(true)}>Yo presté</button>
        <button type="button" className={`seg ${!yoPreste ? 'on' : ''}`} onClick={() => setYoPreste(false)}>Me prestaron</button>
      </div>
      <span className="peq" style={{ fontWeight: 700 }}>¿Quién?</span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {pareja && chip(pareja.nombre)}
        {conocidos.filter((c) => c !== pareja?.nombre).map((c) => chip(c))}
        {chip('+', '+ Otra persona')}
      </div>
      {quien === '+' && <input className="inp" value={otra} onChange={(ev) => setOtra(ev.target.value)} placeholder="Nombre" aria-label="Nombre de la persona" />}
      <label className="campo"><span>¿Para qué?</span><input className="inp" value={para} onChange={(ev) => setPara(ev.target.value)} placeholder="Entradas del concierto" /></label>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
        <label className="campo"><span>Monto</span><input className="inp num" inputMode="decimal" value={monto} onChange={(ev) => setMonto(ev.target.value)} placeholder="₡" /></label>
        <label className="campo"><span>Se paga el día</span><input className="inp num" inputMode="numeric" value={dia} onChange={(ev) => setDia(ev.target.value.replace(/\D/g, '').slice(0, 2))} placeholder="15" /></label>
      </div>
      {!esPareja && (
        <div className="segs" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
          <button type="button" className={`seg ${!partes ? 'on' : ''}`} onClick={() => setPartes(false)}>De una vez</button>
          <button type="button" className={`seg ${partes ? 'on' : ''}`} onClick={() => setPartes(true)}>En partes</button>
        </div>
      )}
      {partes && !esPareja && <label className="campo"><span>¿En cuántas partes?</span><input className="inp num" inputMode="numeric" value={cuotas} onChange={(ev) => setCuotas(ev.target.value.replace(/\D/g, ''))} /></label>}
      {nombre && (
        <div className="aviso" style={{ background: esPareja ? 'var(--azul-claro)' : 'var(--campo)', color: esPareja ? 'var(--usd-txt)' : 'var(--suave)' }}>
          {esPareja
            ? `${nombre} tiene la app: le va a salir "${yoPreste ? `Le debes a ${yo.nombre}` : `${yo.nombre} te debe`} ${leerMonto(monto) ? colones(leerMonto(monto)) : ''}${para ? ` · ${para}` : ''}" para confirmarlo.`
            : `${nombre} no tiene la app: esta deuda solo la ve usted.`}
        </div>
      )}
      <MensajeError texto={error ?? entorno.error} />
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn verde" style={{ flex: 1 }} onClick={guardar}>Guardar</button>
        <button className="btn borde" onClick={alCerrar}>Cancelar</button>
      </div>
    </div>
  )
}
