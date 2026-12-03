import { useState, type FormEvent } from 'react'
import { agregar as agregarDoc, borrar, cambiar, listar, misGrupos, where } from '../datos'
import { BotonBorrar, Cargando, Icono, MensajeError, leerMonto, useCarga, useHacer, useSesion } from '../comun'
import { colones, dinero, faltaDe, fechaQuincena, mesDe, moverMes, proximosPagos, sumarPorMoneda, textoFecha, textoMonedas, type ProximoPago, type Vencimiento } from '../dinero'
import type { Cuenta, Prestamo, Renglon } from '../tipos'
import { enCelular } from '../avisos'

// Gastos fijos sin pagar este mes + cuotas de préstamos que debo.
// `hasta`: hasta qué fecha (por defecto, fin de este mes). Los avisos del celular miran más adelante.
export async function cargarVencimientos(hasta?: Date): Promise<ProximoPago[]> {
  const hoy = new Date()
  const mes = mesDe(hoy)
  // El mes que viene también: su quincena del 30 cae a fin de este mes.
  const [renglones, siguiente, prestamos, grupos] = await Promise.all([
    listar<Renglon>('renglones', where('mes', '==', mes)),
    listar<Renglon>('renglones', where('mes', '==', moverMes(mes, 1))),
    listar<Prestamo>('prestamos'),
    misGrupos(),
  ])
  // Gastos fijos y lo que se le debe a un grupo: por quincena (30 del mes anterior o 15 del mes). Lo demás: ese día de su mes.
  const fechaDe = (x: Renglon) =>
    x.tipo === 'fijo' || x.tipo === 'extra' || x.grupo_id ? fechaQuincena(x.mes, x.dia_vence!) : new Date(Number(x.mes.slice(0, 4)), Number(x.mes.slice(5)) - 1, x.dia_vence!)
  const limite = hasta ?? new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0)
  const pendientes = [...renglones, ...siguiente].filter((x) => !x.hecho && x.dia_vence && fechaDe(x) <= limite)
  // Lo de un grupo se paga junto: una sola línea por grupo, día y moneda.
  const juntos = new Map<string, Vencimiento>()
  for (const x of pendientes.filter((x) => x.grupo_id)) {
    const clave = `${x.grupo_id}-${x.mes}-${x.dia_vence}-${x.moneda ?? 'CRC'}`
    const nombre = `Pagar lo de ${grupos.find((g) => g.id === x.grupo_id)?.nombre ?? 'grupo'}`
    const antes = juntos.get(clave)
    juntos.set(clave, { nombre, monto: (antes?.monto ?? 0) + faltaDe(x), moneda: x.moneda, dia: x.dia_vence!, fecha: fechaDe(x), ids: [...(antes?.ids ?? []), x.id] })
  }
  const items: Vencimiento[] = [
    ...pendientes.filter((x) => !x.grupo_id).map((x) => ({ nombre: x.nombre, monto: faltaDe(x), moneda: x.moneda, dia: x.dia_vence!, fecha: fechaDe(x), ids: [x.id] })),
    ...juntos.values(),
    ...prestamos
      .filter((x) => x.direccion === 'debo' && x.dia_pago && x.cuotas_pagadas < x.cuotas_total)
      .map((x) => ({ nombre: `Cuota ${x.nombre}`, monto: x.cuota, dia: x.dia_pago!, detalle: 'Préstamo' })),
  ]
  return proximosPagos(items, new Date())
}

export function ListaPagos({ pagos, max }: { pagos: ProximoPago[]; max?: number }) {
  const lista = max ? pagos.slice(0, max) : pagos
  if (lista.length === 0) return <div className="vacio">Nada pendiente este mes.</div>
  return (
    <>
      {lista.map((p, i) => (
        <div className="fila" key={i}>
          <div style={{ width: 40, display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0 }}>
            <strong className={`num ${p.dias < 0 ? 'debe' : ''}`} style={{ fontSize: 18 }}>{p.fecha.getDate()}</strong>
            <span className="suave" style={{ fontSize: 11 }}>{textoFecha(p.fecha).split(' ')[1]}</span>
          </div>
          <div className="crece">
            <span>{p.nombre}</span>
            <span className={`peq ${p.dias < 0 ? 'debe' : 'suave'}`}>{p.estado}</span>
          </div>
          <span className="num" style={{ fontWeight: 500 }}>{dinero(p.monto, p.moneda)}</span>
        </div>
      ))}
    </>
  )
}

const AVISO_KEY = 'avisos-activados'

const DIAS_CORTOS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']

// Los pagos por fecha: un bloque por día con lo que se paga y el total.
function Calendario({ pagos }: { pagos: ProximoPago[] }) {
  const porFecha = new Map<number, ProximoPago[]>()
  for (const p of pagos) porFecha.set(p.fecha.getTime(), [...(porFecha.get(p.fecha.getTime()) ?? []), p])
  if (porFecha.size === 0) return <div className="card vacio">Nada pendiente.</div>
  return (
    <div className="card" style={{ overflow: 'hidden' }}>
      {[...porFecha.values()].map((ps) => {
        const f = ps[0].fecha
        const fin = new Date(f.getFullYear(), f.getMonth() + 1, 0).getDate()
        const titulo = f.getDate() >= 13 && f.getDate() <= 15 ? 'Quincena del 15' : f.getDate() >= fin - 2 ? 'Fin de mes' : `Día ${f.getDate()}`
        const total = sumarPorMoneda(ps)
        return (
          <div key={f.getTime()} className="renglon" style={{ minHeight: 64, alignItems: 'flex-start', padding: '10px 14px', cursor: 'default' }}>
            <span style={{ width: 48, display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0 }}>
              <strong className={`num ${ps[0].dias < 0 ? 'debe' : ''}`} style={{ fontSize: 20 }}>{f.getDate()}</strong>
              <span className="suave" style={{ fontSize: 11 }}>{DIAS_CORTOS[f.getDay()]} {textoFecha(f).split(' ')[1]}</span>
            </span>
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
              <strong>{titulo}</strong>
              <span className={`peq ${ps[0].dias < 0 ? 'debe' : 'suave'}`}>{ps[0].estado}</span>
              <span className="suave peq">{ps.map((p) => `${p.nombre} ${dinero(p.monto, p.moneda)}`).join(' · ')}</span>
            </span>
            <strong className="num">{textoMonedas(total)}</strong>
          </div>
        )
      })}
    </div>
  )
}

export function Pagos() {
  const { ir } = useSesion()
  const [error, setError] = useState<string | null>(null)
  const [dir, setDir] = useState<'debo' | 'me_deben'>('debo')
  const carga = useCarga(async () => {
    const hoy = new Date()
    const [vencimientos, prestamos, cuentas] = await Promise.all([cargarVencimientos(new Date(hoy.getFullYear(), hoy.getMonth() + 2, 0)), listar<Prestamo>('prestamos'), listar<Cuenta>('cuentas')])
    return { vencimientos, prestamos, cuentas }
  }, [])
  const [avisos, setAvisos] = useState(() => typeof Notification !== 'undefined' && Notification.permission === 'granted' && localStorage.getItem(AVISO_KEY) === '1')

  async function activarAvisos() {
    if (typeof Notification === 'undefined') return setError('Este navegador no permite avisos. En iPhone, primero agregue la app a la pantalla de inicio.')
    const r = await Notification.requestPermission()
    if (r === 'granted') {
      localStorage.setItem(AVISO_KEY, '1')
      setAvisos(true)
    } else setError('El celular no dio permiso para los avisos.')
  }

  const hacer = useHacer(setError, carga.recargar)

  const d = carga.datos
  return (
    <div className="contenido">
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <button className="atras" aria-label="Volver" onClick={() => ir({ p: 'inicio' })}>
          <Icono n="atras" />
        </button>
        <h1 className="titulo">Próximos pagos</h1>
      </div>
      <MensajeError texto={error ?? carga.error} />
      {!d ? (
        <Cargando />
      ) : (
        <>
          <Calendario pagos={d.vencimientos} />
          <div className="aviso" style={{ background: 'var(--verde-claro)', color: 'var(--verde)' }}>
            Si el 15 o el fin de mes cae sábado o domingo, se paga el <strong>viernes antes</strong>.
            {enCelular() ? ' Le avisamos el día antes a las 7 p. m. y el mismo día a las 8 a. m.' : ''}
          </div>

          <div className="seccion">
            <span className="lbl">Préstamos</span>
            <div className="segs">
              <button className={`seg ${dir === 'debo' ? 'on' : ''}`} onClick={() => setDir('debo')}>Yo debo</button>
              <button className={`seg ${dir === 'me_deben' ? 'on' : ''}`} onClick={() => setDir('me_deben')}>Me deben</button>
            </div>
            {d.prestamos
              .filter((p) => p.direccion === dir)
              .map((p) => (
                <TarjetaPrestamo key={p.id} p={p} cuentas={d.cuentas} hacer={hacer} />
              ))}
            <NuevoPrestamo dir={dir} hacer={hacer} />
          </div>

          {!enCelular() && (
          <div className="seccion">
            <span className="lbl">Recordatorios</span>
            <div className="card pad">
              {avisos ? (
                <span>Avisos activados: al abrir la app le avisamos lo vencido, lo de hoy y lo de mañana.</span>
              ) : (
                <>
                  <span>Reciba un aviso con lo que vence hoy y mañana.</span>
                  <button className="btn verde" onClick={activarAvisos}>Activar avisos</button>
                </>
              )}
              <span className="suave peq">En el navegador el aviso sale al abrir la app. En la app del celular llega aunque esté cerrada.</span>
            </div>
          </div>
          )}
        </>
      )}
    </div>
  )
}

type Hacer = (fn: () => Promise<unknown>) => Promise<void>

function TarjetaPrestamo({ p, cuentas, hacer }: { p: Prestamo; cuentas: Cuenta[]; hacer: Hacer }) {
  const cuenta = cuentas.find((c) => c.id === p.cuenta_id)
  const pagado = Number(p.cuota) * p.cuotas_pagadas
  const falta = Math.max(0, Number(p.monto_total) - pagado)
  const avance = p.cuotas_total ? Math.min(100, (p.cuotas_pagadas / p.cuotas_total) * 100) : 0
  return (
    <div className="card pad">
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
        <div className="crece" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <strong style={{ fontWeight: 500, fontSize: 16 }}>{p.nombre}</strong>
          <span className="suave peq">
            {cuenta ? `Se paga de: ${cuenta.nombre}` : 'Sin cuenta'}
            {p.dia_pago ? ` · día ${p.dia_pago}` : ''}
          </span>
        </div>
        <strong className="num">{colones(Number(p.cuota))}<span className="suave peq" style={{ fontWeight: 400 }}>/mes</span></strong>
      </div>
      <div className="progreso"><div style={{ width: `${avance}%` }} /></div>
      <div className="num suave peq" style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span>Cuota {p.cuotas_pagadas} de {p.cuotas_total}</span>
        <span>Falta {colones(falta)}</span>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button
          className="btn chico"
          disabled={p.cuotas_pagadas >= p.cuotas_total}
          onClick={() => hacer(() => cambiar('prestamos', p.id, { cuotas_pagadas: p.cuotas_pagadas + 1 }))}
        >
          {p.direccion === 'debo' ? 'Pagué esta cuota' : 'Me pagó esta cuota'}
        </button>
        <select
          className="inp chico"
          style={{ flex: '0 1 150px' }}
          value={p.cuenta_id ?? ''}
          aria-label="Cuenta"
          onChange={(e) => hacer(() => cambiar('prestamos', p.id, { cuenta_id: e.target.value || null }))}
        >
          <option value="">Sin cuenta</option>
          {cuentas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
        <BotonBorrar etiqueta={p.nombre} texto="Borrar" pregunta={`¿Borrar "${p.nombre}"?`} alBorrar={() => hacer(() => borrar('prestamos', p.id))} />
      </div>
    </div>
  )
}

function NuevoPrestamo({ dir, hacer }: { dir: 'debo' | 'me_deben'; hacer: Hacer }) {
  const [abierto, setAbierto] = useState(false)
  const [f, setF] = useState({ nombre: '', total: '', cuota: '', cuotas: '', dia: '' })
  const cambiar = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })

  async function guardar(e: FormEvent) {
    e.preventDefault()
    if (!f.nombre.trim()) return
    await hacer(() =>
      agregarDoc('prestamos', {
        nombre: f.nombre.trim(),
        direccion: dir,
        monto_total: leerMonto(f.total),
        cuota: leerMonto(f.cuota),
        cuotas_total: Math.max(1, Number(f.cuotas) || 1),
        dia_pago: f.dia ? Number(f.dia) : null,
        cuotas_pagadas: 0,
        cuenta_id: null,
      }),
    )
    setF({ nombre: '', total: '', cuota: '', cuotas: '', dia: '' })
    setAbierto(false)
  }

  if (!abierto) {
    return (
      <div className="card">
        <button className="agregar" style={{ borderTop: 'none', borderRadius: 16 }} onClick={() => setAbierto(true)}>
          + Agregar préstamo
        </button>
      </div>
    )
  }
  return (
    <form className="card pad" onSubmit={guardar}>
      <label className="campo"><span>{dir === 'debo' ? '¿Con quién?' : '¿Quién le debe?'}</span><input className="inp" value={f.nombre} onChange={cambiar('nombre')} placeholder={dir === 'debo' ? 'Ej.: Préstamo BN' : 'Ej.: Jes'} /></label>
      <label className="campo"><span>Monto total</span><input className="inp num" inputMode="decimal" value={f.total} onChange={cambiar('total')} /></label>
      <div style={{ display: 'flex', gap: 8 }}>
        <label className="campo" style={{ flex: 1 }}><span>Cuota</span><input className="inp num" inputMode="decimal" value={f.cuota} onChange={cambiar('cuota')} /></label>
        <label className="campo" style={{ flex: 1 }}><span>N.º cuotas</span><input className="inp num" inputMode="numeric" value={f.cuotas} onChange={cambiar('cuotas')} /></label>
        <label className="campo" style={{ flex: 1 }}><span>Día de pago</span><input className="inp num" inputMode="numeric" value={f.dia} onChange={cambiar('dia')} /></label>
      </div>
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="btn verde" style={{ flex: 1 }}>Guardar</button>
        <button type="button" className="btn borde" onClick={() => setAbierto(false)}>Cancelar</button>
      </div>
    </form>
  )
}
