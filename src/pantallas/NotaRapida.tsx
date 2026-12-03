import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Cargando, MensajeError, useCarga, useSesion } from '../comun'
import { colones } from '../dinero'
import { interpretar, type Borrador, type Persona, type Respuesta } from '../notas'
import { COLOR, anotar, cargarEntorno, contextoDe } from '../anotar'
import { mensaje } from '../firebase'

const ATAJOS = ['bus 425', 'uber 2500', 'a medias', 'pagó Fabi']
const SOBRE: Record<string, string> = { transporte: 'Transporte', extras: 'Extras', fijos: 'Fijos' }

// La nota rápida: escribe una línea, ve "Así lo anoto" y solo se guarda al tocar Anotar.
// `juntos`: lo que se escribe en Juntos es de los dos, así que un gasto simple va a medias.
export function NotaRapida({ inicial = '', juntos = false, alCerrar }: { inicial?: string; juntos?: boolean; alCerrar: () => void }) {
  const { yo } = useSesion()
  const carga = useCarga(() => cargarEntorno(yo), [yo.id])
  const [texto, setTexto] = useState(inicial)
  const [borrador, setBorrador] = useState<Borrador | null>(null)
  const [listo, setListo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const entrada = useRef<HTMLInputElement>(null)
  const e = carga.datos

  const leer = (t: string, r?: Respuesta) => {
    if (!e) return
    let b = interpretar(t, contextoDe(e), r)
    if (juntos && b.tipo === 'gasto' && e.pareja) b = { tipo: 'medias', concepto: b.concepto, monto: b.monto, pagoYo: true, persona: e.pareja, cadaUno: Math.round((b.monto / 2) * 100) / 100 }
    setBorrador(b)
  }

  // Si la abrieron con un texto ya escrito (atajo o "Cambiar"), se lee de una vez.
  useEffect(() => {
    if (e && inicial.trim()) leer(inicial)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [e])

  function enviar(ev: FormEvent) {
    ev.preventDefault()
    setListo(null)
    leer(texto)
  }

  async function guardar() {
    if (!e || !borrador) return
    setGuardando(true)
    setError(null)
    try {
      const n = await anotar(borrador, e, texto.trim())
      setListo(`Listo: ${n.donde} · ${n.detalle}`)
      setBorrador(null)
      setTexto('')
      carga.recargar()
    } catch (err) {
      setError(mensaje(err))
    }
    setGuardando(false)
  }

  return (
    <div className="capa" role="dialog" aria-modal="true" aria-label="Nota rápida" onClick={(ev) => ev.target === ev.currentTarget && alCerrar()}>
      <div className="hoja">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h2 className="ttl" style={{ fontSize: 24 }}>{juntos ? 'Anotar de los dos' : 'Anotar'}</h2>
          <button className="btn texto" onClick={alCerrar}>Cerrar</button>
        </div>
        <MensajeError texto={carga.error ?? error} />
        {!e ? (
          <Cargando />
        ) : (
          <>
            {listo && <span className="burbuja-ok">{listo}</span>}
            {borrador && (
              <Tarjeta
                b={borrador}
                pareja={e.pareja?.nombre ?? 'su pareja'}
                guardando={guardando}
                alAnotar={guardar}
                alCambiar={() => (setBorrador(null), entrada.current?.focus())}
                alResponder={(r) => leer(texto, r)}
                alDividir={e.pareja ? (modo) => setBorrador(dividirCon(borrador, modo, e.pareja!)) : undefined}
              />
            )}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {ATAJOS.map((a) => (
                <button key={a} type="button" className="atajo" onClick={() => setTexto((t) => (t.trim() ? `${t.trim()} ${a}` : a))}>
                  {a}
                </button>
              ))}
            </div>
            <form onSubmit={enviar} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input
                ref={entrada}
                className="inp"
                style={{ borderRadius: 25, background: 'var(--campo)', border: 'none', fontWeight: 600 }}
                value={texto}
                onChange={(ev) => (setTexto(ev.target.value), setBorrador(null))}
                placeholder={juntos ? 'Gasto de los dos: cena 12000' : 'Anote rápido: bus 425'}
                aria-label="Nota rápida"
                autoFocus
              />
              <button className="boton-redondo" style={{ width: 50, height: 50, borderRadius: 25 }} aria-label="Ver cómo lo anoto">↑</button>
            </form>
          </>
        )}
      </div>
    </div>
  )
}

function Linea({ texto, valor }: { texto: string; valor: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '9px 0', borderBottom: '1px solid var(--pista)' }}>
      <span style={{ flex: 1, fontSize: 15, fontWeight: 600 }}>{texto}</span>
      <span className="monto" style={{ fontSize: 15 }}>{valor}</span>
    </div>
  )
}

type Modo = 'medias' | 'debo' | 'medebe'

// Cambia cómo se reparte un gasto con la pareja: a medias, o la plata completa para uno.
function dividirCon(b: Borrador, modo: Modo, pareja: Persona): Borrador {
  if (b.tipo !== 'medias' && b.tipo !== 'prestamo') return b
  const concepto = b.tipo === 'medias' ? b.concepto : b.motivo
  if (modo === 'medias') {
    const pagoYo = b.tipo === 'medias' ? b.pagoYo : b.meDeben
    return { tipo: 'medias', concepto: concepto || 'Gasto', monto: b.monto, pagoYo, persona: pareja, cadaUno: Math.round((b.monto / 2) * 100) / 100 }
  }
  return { tipo: 'prestamo', meDeben: modo === 'medebe', persona: pareja, monto: b.monto, motivo: concepto === 'Gasto' ? '' : concepto }
}

function Tarjeta(props: { b: Borrador; pareja: string; guardando: boolean; alAnotar: () => void; alCambiar: () => void; alResponder: (r: Respuesta) => void; alDividir?: (m: Modo) => void }) {
  const { b, pareja, guardando, alAnotar, alCambiar, alResponder, alDividir } = props
  const conPareja = !!alDividir && ((b.tipo === 'medias') || (b.tipo === 'prestamo' && b.persona.nombre === pareja))
  const modo: Modo | null = b.tipo === 'medias' ? 'medias' : b.tipo === 'prestamo' ? (b.meDeben ? 'medebe' : 'debo') : null
  const se = b.tipo !== 'nada' && b.tipo !== 'pregunta'
  const color =
    b.tipo === 'gasto' ? COLOR[b.sobre] : b.tipo === 'medias' || b.tipo === 'ahorro' || b.tipo === 'evento' ? COLOR.juntos : b.tipo === 'prestamo' ? COLOR.deuda : b.tipo === 'pago_fijo' ? COLOR.fijos : COLOR.libre
  let titulo = ''
  let monto: number | null = null
  let lineas: ReactNode = null
  switch (b.tipo) {
    case 'gasto':
      titulo = b.concepto
      monto = b.monto
      lineas = <Linea texto="Sale del sobre" valor={SOBRE[b.sobre]} />
      break
    case 'medias':
      titulo = b.concepto
      monto = b.monto
      lineas = (
        <>
          <Linea texto={`A medias con ${b.persona.nombre}`} valor={`c/u ${colones(b.cadaUno)}`} />
          <Linea texto="Pagó" valor={b.pagoYo ? 'Usted' : b.persona.nombre} />
          <Linea texto={b.pagoYo ? `${b.persona.nombre} le debe` : `Usted le debe a ${b.persona.nombre}`} valor={colones(b.cadaUno)} />
        </>
      )
      break
    case 'prestamo':
      titulo = b.motivo || (b.meDeben ? `${b.persona.nombre} le debe` : `Le debe a ${b.persona.nombre}`)
      monto = b.monto
      lineas = (
        <>
          <Linea texto="Para qué" valor={b.motivo || '—'} />
          <Linea texto={b.meDeben ? `${b.persona.nombre} le debe` : `Usted le debe a ${b.persona.nombre}`} valor={colones(b.monto)} />
          {b.persona.id === null && <span className="peq suave" style={{ paddingTop: 6 }}>{b.persona.nombre} no tiene la app: esta deuda solo la ve usted.</span>}
        </>
      )
      break
    case 'pago_fijo':
      titulo = b.fijo ? `Pagué ${b.fijo}` : `No encontré "${b.buscado}"`
      lineas = b.fijo ? <Linea texto="Le pongo el check en" valor="Fijos" /> : <span className="peq">Revise el nombre en Mes → Fijos.</span>
      break
    case 'ahorro':
      titulo = b.meta ? (b.monto < 0 ? `Saco de ${b.meta}` : `Ahorro: ${b.meta}`) : 'Ahorro de la casa'
      monto = Math.abs(b.monto)
      lineas = <Linea texto={b.monto < 0 ? 'Vuelve a' : 'Va a'} valor={b.meta ? (b.monto < 0 ? 'Libre' : 'Mis metas') : 'Casa juntos'} />
      break
    case 'evento':
      titulo = b.concepto
      lineas = (
        <>
          <Linea texto="Día" valor={b.dia} />
          {b.conPareja && <Linea texto="Con" valor={pareja} />}
        </>
      )
      break
    case 'pregunta':
      titulo = `${b.persona.nombre} · ${colones(b.monto)}`
      lineas = (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span style={{ fontWeight: 600 }}>¿Qué fue?</span>
          <div className="segs" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
            <button className="seg" onClick={() => alResponder('me_presto')}>Me prestó</button>
            <button className="seg" onClick={() => alResponder('le_preste')}>Le presté</button>
            <button className="seg" onClick={() => alResponder('medias')}>A medias</button>
          </div>
        </div>
      )
      break
    case 'nada':
      titulo = 'No entendí la nota'
      lineas = <span style={{ fontSize: 14 }}>{b.razon}</span>
  }
  const puede = se && !(b.tipo === 'pago_fijo' && !b.fijo)
  return (
    <div className="sobre" style={{ background: color, boxShadow: '0 8px 22px rgba(40,30,20,.12)', cursor: 'default' }}>
      <div className="solapa" style={{ background: 'var(--pista)' }} />
      <div className="cuerpo" style={{ gap: 6, paddingBottom: 14 }}>
        <span className="peq" style={{ fontWeight: 600, color: 'var(--tinta2)' }}>Así lo anoto</span>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
          <span className="monto" style={{ fontSize: 24, minWidth: 0, overflowWrap: 'anywhere' }}>{titulo}</span>
          {monto !== null && <span className="monto" style={{ fontSize: 24 }}>{colones(monto)}</span>}
        </div>
        {lineas}
        {conPareja && (
          <div className="segs" role="group" aria-label="Cómo se reparte" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', marginTop: 4 }}>
            <button className={`seg ${modo === 'medias' ? 'on' : ''}`} aria-pressed={modo === 'medias'} onClick={() => alDividir!('medias')}>A medias</button>
            <button className={`seg ${modo === 'debo' ? 'on' : ''}`} aria-pressed={modo === 'debo'} onClick={() => alDividir!('debo')}>Le debo todo</button>
            <button className={`seg ${modo === 'medebe' ? 'on' : ''}`} aria-pressed={modo === 'medebe'} onClick={() => alDividir!('medebe')}>Me debe todo</button>
          </div>
        )}
        <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
          {puede && <button className="btn verde" style={{ flex: 1 }} disabled={guardando} onClick={alAnotar}>Anotar</button>}
          <button className="btn borde" onClick={alCambiar}>Cambiar</button>
        </div>
      </div>
    </div>
  )
}
