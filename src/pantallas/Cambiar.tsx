import { useEffect, useState } from 'react'
import { agregar, cargarArrastre, leerTipoARi, listar, where } from '../datos'
import { Cargando, Icono, MensajeError, leerMonto, useCarga, useSesion } from '../comun'
import { SIMBOLO, colonesQueFaltan, convertir, dinero, dolaresParaCambiar, nombreMes, type CuentaColones, type Moneda } from '../dinero'
import type { Renglon } from '../tipos'

// Un cambio son dos renglones del mismo cambio_id: lo que sale en una moneda y lo que entra en la otra.
export function anotarCambio(mes: string, dolares: number, colones: number) {
  return anotarCambioDe(mes, 'USD', dolares, colones)
}

function anotarCambioDe(mes: string, de: Moneda, sale: number, entra: number) {
  const a: Moneda = de === 'USD' ? 'CRC' : 'USD'
  const base = { mes, tipo: 'cambio', hecho: true, dia_vence: null, cuenta_id: null, gasto_id: null, orden: 0, cambio_id: crypto.randomUUID(), creadoEn: Date.now() }
  return Promise.all([
    agregar('renglones', { ...base, nombre: `Cambio a ${a === 'CRC' ? 'colones' : 'dólares'}`, monto: -sale, moneda: de }),
    agregar('renglones', { ...base, nombre: `Cambio de ${de === 'USD' ? 'dólares' : 'colones'}`, monto: entra, moneda: a }),
  ])
}

// Tipo de referencia del día (dólar y euro en colones). ARi no tiene conexión pública, así que esto
// es solo para tener una idea; el que cuenta es el que pone de ARi. Se guarda una vez por día.
type Referencia = { usd: number; eur: number; dia: string }
async function referenciaDeHoy(): Promise<Referencia | null> {
  const dia = new Date().toLocaleDateString('en-CA')
  try {
    const guardada = JSON.parse(localStorage.getItem('referencia') ?? 'null') as Referencia | null
    if (guardada?.dia === dia) return guardada
  } catch {
    // Sin almacenamiento: se pide de nuevo.
  }
  try {
    const r = await fetch('https://open.er-api.com/v6/latest/USD')
    const j = (await r.json()) as { rates?: Record<string, number> }
    const crc = j.rates?.CRC
    const eur = j.rates?.EUR
    if (!crc || !eur) return null
    const ref = { usd: Math.round(crc * 100) / 100, eur: Math.round((crc / eur) * 100) / 100, dia }
    try {
      localStorage.setItem('referencia', JSON.stringify(ref))
    } catch {
      // No importa: la próxima vez se vuelve a pedir.
    }
    return ref
  } catch {
    return null
  }
}

export function PantallaCambiar({ mes }: { mes: string }) {
  const { ir } = useSesion()
  const carga = useCarga(async () => {
    const [renglones, arrastre, tipoARi] = await Promise.all([listar<Renglon>('renglones', where('mes', '==', mes)), cargarArrastre(mes), leerTipoARi()])
    return { faltan: colonesQueFaltan(renglones, arrastre.CRC), tipoARi }
  }, [mes])
  const [ref, setRef] = useState<Referencia | null>(null)
  useEffect(() => {
    referenciaDeHoy().then(setRef)
  }, [])
  const d = carga.datos
  return (
    <div className="contenido">
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <button className="atras" aria-label="Cerrar" onClick={() => ir({ p: 'inicio' })}>
          <Icono n="cerrar" />
        </button>
        <h1 className="titulo">Cambiar plata</h1>
      </div>
      <MensajeError texto={carga.error} />
      {!d ? <Cargando /> : <FormularioCambio mes={mes} faltan={d.faltan} tipoARi={d.tipoARi} referencia={ref} alListo={() => ir({ p: 'inicio' })} />}
    </div>
  )
}

function FormularioCambio(props: { mes: string; faltan: number; tipoARi: { compra: number; venta: number } | null; referencia: Referencia | null; alListo: () => void }) {
  const { mes, faltan, tipoARi, referencia, alListo } = props
  const [de, setDe] = useState<Moneda>('USD')
  const tipoDe = (m: Moneda) => (m === 'USD' ? tipoARi?.compra : tipoARi?.venta) ?? 0
  const sugeridos = tipoDe('USD') ? dolaresParaCambiar(faltan, tipoDe('USD')) : 0
  const [sale, setSale] = useState(sugeridos > 0 ? String(sugeridos) : '')
  const [tipo, setTipo] = useState(tipoDe('USD') ? String(tipoDe('USD')) : '')
  const [recibo, setRecibo] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const a: Moneda = de === 'USD' ? 'CRC' : 'USD'
  const calculado = convertir(leerMonto(sale), de, leerMonto(tipo))
  // Lo que llegó: lo calculado, o lo que escriba si ARi le dio un poquito distinto.
  const llega = recibo ? leerMonto(recibo) : calculado

  async function guardar() {
    if (leerMonto(sale) <= 0 || llega <= 0) return setError('Ponga cuánto dio y el tipo de ARi.')
    setGuardando(true)
    try {
      await anotarCambioDe(mes, de, leerMonto(sale), llega)
      alListo()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setGuardando(false)
    }
  }

  const chip = (m: Moneda) => (
    <button
      key={m}
      type="button"
      aria-pressed={de === m}
      onClick={() => {
        setDe(m)
        setRecibo('')
        if (tipoDe(m)) setTipo(String(tipoDe(m)))
      }}
      style={{ height: 34, padding: '0 12px', borderRadius: 17, border: de === m ? 'none' : '1px solid var(--linea)', background: de === m ? 'var(--tinta)' : 'var(--blanco)', color: de === m ? 'var(--en-tinta)' : 'var(--tinta)', fontSize: 13, fontWeight: 700, cursor: 'pointer' }}
    >
      {m === 'USD' ? '$ dólares' : '₡ colones'}
    </button>
  )

  return (
    <>
      {faltan > 0 && (
        <div className="aviso" style={{ background: 'var(--verde-claro)', color: 'var(--verde)' }}>
          Para {nombreMes(mes, false).toLowerCase()} le faltan <strong className="num">{dinero(faltan)}</strong>
          {sugeridos > 0 && <>: unos <strong className="num">{dinero(sugeridos, 'USD')}</strong></>}.
        </div>
      )}

      <div className="card pad" style={{ gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <span className="suave peq">Doy</span>
          <div style={{ display: 'flex', gap: 4 }}>{(['USD', 'CRC'] as Moneda[]).map(chip)}</div>
        </div>
        <input className="inp-monto num" style={{ textAlign: 'left', fontSize: 34 }} inputMode="decimal" placeholder={`${SIMBOLO[de]}0`} value={sale} onChange={(e) => (setSale(e.target.value), setRecibo(''))} aria-label="Cuánto da" />
      </div>

      <div aria-hidden="true" style={{ alignSelf: 'center', width: 40, height: 40, borderRadius: 20, background: 'var(--verde-claro)', color: 'var(--verde)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, margin: '-12px 0' }}>↓</div>

      <div className="card pad" style={{ gap: 6, background: `var(--${a === 'CRC' ? 'crc' : 'usd'})`, borderColor: 'transparent', color: `var(--${a === 'CRC' ? 'crc' : 'usd'}-txt)` }}>
        <span className="peq">Recibo en {a === 'CRC' ? 'colones' : 'dólares'}</span>
        <input
          className="inp-monto num"
          style={{ textAlign: 'left', fontSize: 34, color: 'inherit' }}
          inputMode="decimal"
          placeholder={calculado ? dinero(calculado, a) : `${SIMBOLO[a]}0`}
          value={recibo}
          onChange={(e) => setRecibo(e.target.value)}
          aria-label="Cuánto recibió"
        />
        <span className="peq">Si ARi le dio otro monto, escríbalo aquí.</span>
      </div>

      <div className="card" style={{ overflow: 'hidden' }}>
        <label className="renglon" style={{ minHeight: 60, cursor: 'default' }}>
          <span style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontWeight: 700 }}>Tipo de ARi</span>
            <span className="suave peq">{de === 'USD' ? 'Le compra el dólar a' : 'Le vende el dólar a'}</span>
          </span>
          <span className="suave">₡</span>
          <input className="inp chico num" style={{ width: 100, textAlign: 'right', fontWeight: 800, border: '2px solid var(--verde)' }} inputMode="decimal" value={tipo} onChange={(e) => (setTipo(e.target.value), setRecibo(''))} aria-label="Tipo de cambio de ARi" />
        </label>
        <div className="renglon" style={{ minHeight: 60, cursor: 'default' }}>
          <span style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
            <span>Referencia de hoy</span>
            <span className="suave peq">Se actualiza sola cada día</span>
          </span>
          <span className="peq num" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', fontWeight: 700, color: 'var(--suave)' }}>
            {referencia ? (
              <>
                <span>$1 = ₡{referencia.usd.toLocaleString('en-US')}</span>
                <span>€1 = ₡{referencia.eur.toLocaleString('en-US')}</span>
              </>
            ) : (
              <span>Sin conexión</span>
            )}
          </span>
        </div>
      </div>

      <MensajeError texto={error} />
      <button className="btn verde btn-ancho" disabled={guardando || llega <= 0} onClick={guardar}>
        Anotar el cambio{llega > 0 ? ` · ${dinero(llega, a)}` : ''}
      </button>
    </>
  )
}

// Formulario corto de Inicio: cuántos dólares cambió y a cuánto; muestra lo que le llegó.
export function FormCambio({ mes, sugeridos, tipoInicial, alListo }: { mes: string; sugeridos: number; tipoInicial: number | null; alListo: (fn: () => Promise<unknown>) => void }) {
  const [sale, setSale] = useState(sugeridos > 0 ? String(sugeridos) : '')
  const [tipo, setTipo] = useState(tipoInicial ? String(tipoInicial) : '')
  const dolares = leerMonto(sale)
  const llegan = convertir(dolares, 'USD', leerMonto(tipo))
  return (
    <form
      style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 10 }}
      onSubmit={(e) => {
        e.preventDefault()
        if (llegan > 0) alListo(() => anotarCambio(mes, dolares, llegan))
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span className="suave peq">Di $</span>
        <input className="inp chico num" style={{ flex: '1 1 90px' }} inputMode="decimal" value={sale} onChange={(e) => setSale(e.target.value)} aria-label="Dólares que cambió" />
        <span className="suave peq">a ₡</span>
        <input className="inp chico num" style={{ flex: '1 1 80px' }} inputMode="decimal" value={tipo} onChange={(e) => setTipo(e.target.value)} placeholder="tipo ARi" aria-label="Tipo de cambio de ARi" />
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ flex: 1 }}>{llegan > 0 ? <>Le llegan <strong className="num">{dinero(llegan)}</strong></> : <span className="suave peq">Ponga los dólares y el tipo de ARi.</span>}</span>
        <button className="btn chico verde" disabled={llegan <= 0}>Anotar</button>
      </div>
    </form>
  )
}

// Cuántos dólares pasar a colones este mes para cubrir lo que se paga en colones.
export function AvisoCambio({ cuenta, tipo, mes, alAnotar }: { cuenta: CuentaColones; tipo: number | null; mes: string; alAnotar: () => void }) {
  const dolares = tipo ? dolaresParaCambiar(cuenta.faltan, tipo) : 0
  const nombre = nombreMes(mes, false).toLowerCase()
  if (cuenta.faltan <= 0) {
    return (
      <div className="card pad" style={{ gap: 4 }}>
        <span className="lbl">Cambiar a colones</span>
        <span>Los gastos en colones de {nombre} ya están cubiertos.</span>
      </div>
    )
  }
  return (
    <div className="card pad" style={{ gap: 10, background: 'var(--usd)', borderColor: 'var(--usd)', color: 'var(--usd-txt)' }}>
      <span className="lbl" style={{ color: 'var(--usd-sub)' }}>Cambiar a colones · {nombre}</span>
      {dolares > 0 ? (
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
          <span className="num" style={{ fontSize: 30, fontWeight: 800, letterSpacing: '-0.02em' }}>{dinero(dolares, 'USD')}</span>
          <span className="num">para tener {dinero(cuenta.faltan)}</span>
        </div>
      ) : (
        <span>
          Le faltan <strong className="num">{dinero(cuenta.faltan)}</strong>. Ponga en Cuentas el tipo de cambio de ARi para saber cuántos dólares son.
        </span>
      )}
      <div className="num peq" style={{ display: 'grid', gridTemplateColumns: '1fr auto', rowGap: 4, color: 'var(--usd-sub)' }}>
        <span>Gastos en colones del mes</span>
        <span style={{ textAlign: 'right' }}>{dinero(cuenta.gastos)}</span>
        <span>Ya tiene en colones</span>
        <span style={{ textAlign: 'right' }}>− {dinero(cuenta.hay)}</span>
        {tipo ? (
          <>
            <span>ARi le compra el dólar a</span>
            <span style={{ textAlign: 'right' }}>₡{tipo.toLocaleString('en-US', { maximumFractionDigits: 2 })}</span>
          </>
        ) : null}
      </div>
      <button className="btn verde" onClick={alAnotar}>
        Ya lo cambié: anotarlo
      </button>
    </div>
  )
}
