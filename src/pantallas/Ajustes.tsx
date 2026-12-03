import { useState } from 'react'
import { guardarTipoARi, leerDesdeMes, leerTipoARi, listar } from '../datos'
import { Cargando, Icono, MensajeError, cargarGrupos, leerMonto, useCarga, useHacer, useSesion } from '../comun'
import { colones, mesPresupuesto } from '../dinero'
import { cuentaCon, movimientosCon } from '../deudas'
import { parejaDe } from '../anotar'
import { activarAvisos, avisosActivados, enCelular } from '../avisos'
import { aplicarModo, modoGuardado, type ModoColor } from '../temas'
import type { Cuenta, Plantilla, Prestamo } from '../tipos'
import { PlantillasSeccion, SobranteSeccion } from './Cuentas'
import { TransporteDeCadaSemana } from './Presupuesto'

function Cabeza({ titulo }: { titulo: string }) {
  const { ir } = useSesion()
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <button className="atras" aria-label="Volver" onClick={() => ir({ p: 'inicio' })}>
        <Icono n="atras" />
      </button>
      <h1 className="titulo">{titulo}</h1>
    </div>
  )
}

// "Más": dónde está la plata, los sobres de cada mes, deudas, notas y ajustes.
export function Ajustes() {
  const { yo, ir, salir } = useSesion()
  const [avisos, setAvisos] = useState(avisosActivados)
  const [modo, setModo] = useState<ModoColor>(modoGuardado)
  const [error, setError] = useState<string | null>(null)
  const carga = useCarga(() => leerTipoARi(), [])
  const hacer = useHacer(setError, carga.recargar)
  // Préstamos (me deben / debo) y si la pareja ya entró con su cuenta.
  const resumen = useCarga(async () => {
    const [d, prestamos] = await Promise.all([cargarGrupos(), listar<Prestamo>('prestamos')])
    const grupo = d.grupos.find((g) => g.meta) ?? d.grupos[0] ?? null
    const otro = grupo ? parejaDe(grupo, yo.id) : null
    const neto = grupo && otro ? cuentaCon(movimientosCon(d.gastos.filter((g) => g.grupo_id === grupo.id), d.pagos.filter((p) => p.grupo_id === grupo.id), yo.id, otro.id)).neto : 0
    let meDeben = Math.max(0, neto)
    let debo = Math.max(0, -neto)
    for (const p of prestamos) {
      const falta = Math.max(0, p.monto_total - p.cuota * p.cuotas_pagadas)
      if (p.direccion === 'me_deben') meDeben += falta
      else debo += falta
    }
    return { meDeben, debo, otro, conectado: !!grupo && !!otro && grupo.miembros.includes(otro.id) }
  }, [yo.id])
  const r = resumen.datos

  const enlace = (texto: string, alTocar: () => void, derecha?: string) => (
    <button className="renglon" style={{ minHeight: 54, fontWeight: 600 }} onClick={alTocar}>
      <span style={{ flex: 1 }}>{texto}</span>
      {derecha && <span className="suave peq">{derecha}</span>}
      <span className="suave" aria-hidden="true">›</span>
    </button>
  )

  return (
    <div className="contenido" style={{ gap: 14 }}>
      <h1 className="ttl">Más</h1>
      <MensajeError texto={error ?? carga.error} />

      <h2 className="h">La plata</h2>
      <div className="suave-caja" style={{ padding: 0, overflow: 'hidden' }}>
        {enlace('Dónde está la plata', () => ir({ p: 'cuentas' }), 'cuentas y ahorros')}
        {enlace('Mis sobres de cada mes', () => ir({ p: 'plantillas' }))}
        {enlace('El mes completo', () => ir({ p: 'mes' }), 'como el Excel')}
        {enlace('Cambiar plata', () => ir({ p: 'cambiar', mes: mesPresupuesto(new Date()) }), 'dólares y colones')}
      </div>

      <h2 className="h">Préstamos</h2>
      <button onClick={() => ir({ p: 'deudas' })} style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10, border: 'none', background: 'none', padding: 0, cursor: 'pointer', font: 'inherit', textAlign: 'left' }}>
        <span className="suave-caja" style={{ background: 'var(--a-favor-fondo)', borderColor: 'var(--a-favor-fondo)', display: 'flex', flexDirection: 'column' }}>
          <span className="peq" style={{ fontWeight: 600 }}>Me deben</span>
          <span className="monto mas-txt" style={{ fontSize: 20 }}>{r ? colones(r.meDeben) : '…'}</span>
        </span>
        <span className="suave-caja" style={{ background: 'var(--debe-fondo)', borderColor: 'var(--debe-fondo)', display: 'flex', flexDirection: 'column' }}>
          <span className="peq" style={{ fontWeight: 600 }}>Debo</span>
          <span className="monto menos-txt" style={{ fontSize: 20 }}>{r ? colones(r.debo) : '…'}</span>
        </span>
      </button>

      <h2 className="h">Deudas y notas</h2>
      <div className="suave-caja" style={{ padding: 0, overflow: 'hidden' }}>
        {enlace('Deudas y préstamos', () => ir({ p: 'deudas' }), 'me deben / debo')}
        {enlace('Notas', () => ir({ p: 'notas' }), 'todo lo que anotó')}
        {enlace('Grupos', () => ir({ p: 'grupos' }))}
        {enlace('Próximos pagos', () => ir({ p: 'pagos' }))}
      </div>

      <h2 className="h">Ajustes</h2>
      <div className="suave-caja" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="renglon" style={{ minHeight: 52, cursor: 'default', flexDirection: 'column', alignItems: 'stretch', gap: 8, padding: '12px 16px' }}>
          <span style={{ fontWeight: 600 }}>Colores</span>
          <div className="segs" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
            {(['claro', 'oscuro', 'celular'] as ModoColor[]).map((m) => (
              <button key={m} className={`seg${modo === m ? ' on' : ''}`} onClick={() => (setModo(m), aplicarModo(m))}>
                {m === 'claro' ? 'Claro' : m === 'oscuro' ? 'Oscuro' : 'Según el celular'}
              </button>
            ))}
          </div>
        </div>
        <div className="renglon" style={{ minHeight: 52, cursor: 'default' }}>
          <span style={{ flex: 1, fontWeight: 600 }}>Me pagan</span>
          <strong>15 y fin de mes</strong>
        </div>
        {r?.otro && (
          <div className="renglon" style={{ minHeight: 52, cursor: 'default' }}>
            <span style={{ flex: 1, fontWeight: 600 }}>{r.otro.nombre}</span>
            <strong style={{ color: r.conectado ? 'var(--a-favor)' : 'var(--suave)' }}>{r.conectado ? 'Conectado' : 'Sin cuenta todavía'}</strong>
          </div>
        )}
        {enCelular() && (
          <label className="renglon" style={{ minHeight: 60 }}>
            <span style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontWeight: 600 }}>Avisos de pagos</span>
              <span className="suave peq">El día antes 7 p. m. y el mismo día 8 a. m.</span>
            </span>
            <input type="checkbox" checked={avisos} onChange={(e) => (setAvisos(e.target.checked), activarAvisos(e.target.checked))} style={{ width: 22, height: 22, accentColor: 'var(--tinta)' }} />
          </label>
        )}
      </div>

      <h2 className="h">Tipo de cambio de ARi</h2>
      {carga.datos === null && !carga.error ? <Cargando /> : <TipoARi inicial={carga.datos} guardar={(t) => hacer(() => guardarTipoARi(t))} />}

      <div className="pie" style={{ alignItems: 'center' }}>
        <button className="btn borde btn-ancho" style={{ color: 'var(--debe)' }} onClick={salir}>Salir</button>
        <span className="suave peq">{yo.email} · Versión {__VERSION__}</span>
      </div>
    </div>
  )
}

function TipoARi({ inicial, guardar }: { inicial: { compra: number; venta: number } | null; guardar: (t: { compra: number; venta: number }) => void }) {
  const [compra, setCompra] = useState(inicial?.compra ? String(inicial.compra) : '')
  const [venta, setVenta] = useState(inicial?.venta ? String(inicial.venta) : '')
  const listo = () => {
    const t = { compra: leerMonto(compra), venta: leerMonto(venta) }
    if (t.compra > 0 && t.venta > 0 && (t.compra !== inicial?.compra || t.venta !== inicial?.venta)) guardar(t)
  }
  const campo = (texto: string, valor: string, set: (v: string) => void) => (
    <label className="renglon" style={{ minHeight: 56, cursor: 'default' }}>
      <span style={{ flex: 1, fontWeight: 600 }}>{texto}</span>
      <span className="suave">₡</span>
      <input className="inp chico num" style={{ width: 100, textAlign: 'right', fontWeight: 700 }} inputMode="decimal" value={valor} onChange={(e) => set(e.target.value)} onBlur={listo} />
    </label>
  )
  return (
    <div className="card" style={{ overflow: 'hidden' }}>
      {campo('Le compra el dólar a', compra, setCompra)}
      {campo('Le vende el dólar a', venta, setVenta)}
      <span className="suave peq" style={{ padding: '0 14px 12px', display: 'block' }}>Para pasar dólares a colones se usa la compra.</span>
    </div>
  )
}

// Lo que aparece solo cada mes: gastos fijos, entradas y el transporte de cada semana.
export function Plantillas() {
  const [error, setError] = useState<string | null>(null)
  const carga = useCarga(async () => {
    const [plantillas, cuentas, desdeMes] = await Promise.all([listar<Plantilla>('plantillas'), listar<Cuenta>('cuentas'), leerDesdeMes()])
    return { plantillas, cuentas, desdeMes }
  }, [])
  const hacer = useHacer(setError, carga.recargar)
  const d = carga.datos
  return (
    <div className="contenido">
      <Cabeza titulo="Mis gastos de cada mes" />
      <span className="suave peq">Esto aparece solo en cada mes nuevo. Lo de un mes que ya empezó se cambia en la pestaña Mes.</span>
      <MensajeError texto={error ?? carga.error} />
      {!d ? (
        <Cargando />
      ) : (
        <>
          <PlantillasSeccion tipo="fijo" titulo="Gastos fijos" plantillas={d.plantillas} cuentas={d.cuentas} hacer={hacer} />
          <PlantillasSeccion tipo="entrada" titulo="Entradas" plantillas={d.plantillas} cuentas={d.cuentas} hacer={hacer} />
          <TransporteDeCadaSemana plantilla={d.plantillas.find((p) => p.tipo === 'transporte')} hacer={hacer} />
          <SobranteSeccion desdeMes={d.desdeMes} hacer={hacer} />
        </>
      )}
    </div>
  )
}
