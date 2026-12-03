import { useState } from 'react'
import { agregar, borrar, cambiar, listar, where } from '../datos'
import { BotonBorrar, Cargando, Icono, MensajeError, leerMonto, useCarga, useSesion, type Pestana } from '../comun'
import { SIMBOLO, contado, dinero, faltaDe, fechaQuincena, textoFecha, type Moneda } from '../dinero'
import type { Plantilla, Renglon, TipoRenglon } from '../tipos'

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
const NOMBRE_TIPO: Partial<Record<TipoRenglon, string>> = { fijo: 'Gasto fijo', extra: 'Gasto extra', entrada: 'Entrada', transporte: 'Transporte' }

// Tocar un renglón del mes (o agregar uno nuevo): nombre, monto, cuándo se paga, si se repite, abonos.
export function EditarRenglon({ mes, tipo, id }: { mes: string; tipo: TipoRenglon; id?: string }) {
  const { ir } = useSesion()
  const volver = () => ir({ p: 'mes', mes, pestana: tipo as Pestana })
  const carga = useCarga(async () => {
    const [renglones, plantillas] = await Promise.all([listar<Renglon>('renglones', where('mes', '==', mes)), listar<Plantilla>('plantillas')])
    return { r: renglones.find((x) => x.id === id) ?? null, plantillas }
  }, [mes, id])
  const d = carga.datos
  if (!d) {
    return (
      <div className="contenido">
        <Cabeza titulo={id ? '' : `Nuevo: ${(NOMBRE_TIPO[tipo] ?? '').toLowerCase()}`} volver={volver} />
        <MensajeError texto={carga.error} />
        <Cargando />
      </div>
    )
  }
  return <Formulario key={id ?? 'nuevo'} mes={mes} tipo={tipo} r={d.r} plantillas={d.plantillas} volver={volver} />
}

function Cabeza({ titulo, volver, etiqueta }: { titulo: string; volver: () => void; etiqueta?: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <button className="atras" aria-label="Volver" onClick={volver}>
        <Icono n="atras" />
      </button>
      <h1 className="titulo" style={{ flex: 1, minWidth: 0 }}>{titulo}</h1>
      {etiqueta && <span className="chip" style={{ alignSelf: 'center', fontSize: 12, padding: '4px 10px' }}>{etiqueta}</span>}
    </div>
  )
}

function Formulario({ mes, tipo, r, plantillas, volver }: { mes: string; tipo: TipoRenglon; r: Renglon | null; plantillas: Plantilla[]; volver: () => void }) {
  const esGasto = tipo !== 'entrada'
  const conFecha = tipo === 'fijo' || tipo === 'entrada' || tipo === 'extra'
  const repetible = tipo === 'fijo' || tipo === 'entrada'
  const plantilla = r ? plantillas.find((p) => p.tipo === tipo && p.nombre === r.nombre) : undefined

  const [nombre, setNombre] = useState(r?.nombre ?? '')
  const [moneda, setMoneda] = useState<Moneda>(r?.moneda ?? 'CRC')
  const [monto, setMonto] = useState(r?.monto ? r.monto.toLocaleString('en-US') : '')
  const [dia, setDia] = useState<number | null>(r ? r.dia_vence : tipo === 'fijo' ? 30 : null)
  const [repetir, setRepetir] = useState(r ? Boolean(plantilla) : repetible)
  const [abono, setAbono] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  const fecha = dia ? fechaQuincena(mes, dia) : null
  const movido = fecha && dia && fecha.getDate() !== (dia <= 15 ? dia : new Date(fecha.getFullYear(), fecha.getMonth() + 1, 0).getDate())

  async function hacer(fn: () => Promise<unknown>, salir = true) {
    setError(null)
    setGuardando(true)
    try {
      await fn()
      if (salir) volver()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
    setGuardando(false)
  }

  async function guardarTodo(extra: Partial<Renglon> = {}) {
    const n = leerMonto(monto)
    if (!nombre.trim()) return setError('Escriba el nombre.')
    const datos = { nombre: nombre.trim(), monto: n, moneda, dia_vence: conFecha ? dia : r?.dia_vence ?? null, ...extra }
    await hacer(async () => {
      if (r) await cambiar('renglones', r.id, datos)
      else await agregar('renglones', { mes, tipo, hecho: false, cuenta_id: null, gasto_id: null, orden: 999, ...datos })
      // "Todos los meses": la plantilla con el mismo nombre se crea, se actualiza o se quita.
      if (repetible) {
        const p = plantilla ?? plantillas.find((x) => x.tipo === tipo && x.nombre === datos.nombre)
        const deP = { nombre: datos.nombre, monto: n, moneda, dia_vence: datos.dia_vence }
        if (repetir && p) await cambiar('plantillas', p.id, deP)
        else if (repetir) await agregar('plantillas', { tipo, cuenta_id: null, orden: plantillas.length, ...deP })
        else if (p) await borrar('plantillas', p.id)
      }
    })
  }

  const opcion = (activo: boolean, texto: string, alTocar: () => void) => (
    <button type="button" className={`seg ${activo ? 'on' : ''}`} aria-pressed={activo} onClick={alTocar}>
      {texto}
    </button>
  )

  return (
    <div className="contenido">
      <Cabeza titulo={r ? r.nombre : `Nuevo: ${(NOMBRE_TIPO[tipo] ?? '').toLowerCase()}`} volver={volver} etiqueta={r ? NOMBRE_TIPO[tipo] : undefined} />

      <label className="campo">
        <span>Nombre</span>
        <input className="inp" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder={tipo === 'entrada' ? 'Ej.: Salario' : 'Ej.: Luz'} />
      </label>

      <div className="campo">
        <span>Monto</span>
        <div style={{ display: 'flex', gap: 8 }}>
          <div className="segs" style={{ flex: '0 0 auto', flexWrap: 'nowrap' }}>
            {(['CRC', 'USD'] as Moneda[]).map((m) => (
              <button key={m} type="button" className={`seg ${moneda === m ? 'on' : ''}`} style={{ width: 52 }} aria-label={m === 'CRC' ? 'Colones' : 'Dólares'} aria-pressed={moneda === m} onClick={() => setMoneda(m)}>
                {SIMBOLO[m]}
              </button>
            ))}
          </div>
          <input className="inp num" style={{ flex: 1, minWidth: 0, textAlign: 'right', fontSize: 18, fontWeight: 700 }} inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} aria-label="Monto" placeholder="0" />
        </div>
      </div>

      {conFecha && (
        <div className="campo">
          <span>{tipo === 'entrada' ? 'Llega' : 'Se paga'}</span>
          <div className="segs" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
            {opcion(dia !== null && dia > 15, 'Fin de mes', () => setDia(30))}
            {opcion(dia !== null && dia <= 15, 'El 15', () => setDia(15))}
            {opcion(dia === null, 'Sin fecha', () => setDia(null))}
          </div>
          {fecha && (
            <span className="suave peq">
              {movido ? 'Cae en fin de semana: ' : ''}
              {tipo === 'entrada' ? 'llega' : 'se paga'} el {DIAS[fecha.getDay()]} {textoFecha(fecha)}
              {esGasto ? '. Le avisamos el día antes.' : '.'}
            </span>
          )}
        </div>
      )}

      {repetible && (
        <label className="card pad" style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <span style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontWeight: 600 }}>Todos los meses</span>
            <span className="suave peq">Aparece solo cada mes</span>
          </span>
          <input type="checkbox" checked={repetir} onChange={(e) => setRepetir(e.target.checked)} style={{ width: 22, height: 22, accentColor: 'var(--verde)' }} />
        </label>
      )}

      {r && esGasto && !r.hecho && (
        <div className="card pad" style={{ gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <strong>Abonos</strong>
            <span className="suave peq num">{dinero(contado(r), r.moneda)} de {dinero(r.monto, r.moneda)}</span>
          </div>
          <div className="progreso"><div style={{ width: `${r.monto ? Math.min(100, (contado(r) / r.monto) * 100) : 0}%` }} /></div>
          {(r.abonado ?? 0) > 0 && <span className="peq num" style={{ color: 'var(--verde)' }}>Faltan {dinero(faltaDe(r), r.moneda)}</span>}
          <div style={{ display: 'flex', gap: 8 }}>
            <input className="inp num" style={{ flex: 1, minWidth: 0 }} inputMode="decimal" placeholder={`${SIMBOLO[r.moneda ?? 'CRC']} cuánto aparta`} value={abono} onChange={(e) => setAbono(e.target.value)} aria-label="Monto del abono" />
            <button
              type="button"
              className="btn"
              style={{ background: 'var(--verde-claro)', color: 'var(--verde)' }}
              disabled={leerMonto(abono) <= 0 || guardando}
              onClick={() => {
                const total = Math.round(((r.abonado ?? 0) + leerMonto(abono)) * 100) / 100
                hacer(() => cambiar('renglones', r.id, total >= r.monto ? { abonado: total, hecho: true } : { abonado: total }))
              }}
            >
              Abonar
            </button>
          </div>
          {(r.abonado ?? 0) > 0 && (
            <button type="button" className="btn texto" style={{ alignSelf: 'flex-start' }} onClick={() => hacer(() => cambiar('renglones', r.id, { abonado: 0 }), false)}>
              Quitar abonos
            </button>
          )}
        </div>
      )}

      <MensajeError texto={error} />

      <div className="pie">
        {r ? (
          <>
            <button className="btn verde" disabled={guardando} onClick={() => guardarTodo({ hecho: !r.hecho })}>
              {r.hecho ? (esGasto ? 'Marcar como no pagado' : 'Marcar como no recibido') : esGasto ? 'Marcar como pagado' : 'Ya me llegó'}
            </button>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, alignItems: 'center' }}>
              <button className="btn borde" disabled={guardando} onClick={() => guardarTodo()}>Guardar</button>
              <span style={{ display: 'flex', justifyContent: 'center' }}>
                <BotonBorrar etiqueta={r.nombre} texto="Borrar" alBorrar={() => hacer(() => borrar('renglones', r.id))} />
              </span>
            </div>
          </>
        ) : (
          <button className="btn verde" disabled={guardando} onClick={() => guardarTodo()}>Agregar</button>
        )}
      </div>
    </div>
  )
}
