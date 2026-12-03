import { useState } from 'react'
import { cambiar, cargarArrastre, guardarArrastreFijo, leerArrastreFijo, leerTipoARi, listar, misGrupos, where } from '../datos'
import { Cargando, Check, MensajeError, PedirMonto, useCarga, useHacer, useSesion, type Pestana } from '../comun'
import {
  colones,
  colonesQueFaltan,
  contado,
  dinero,
  faltaDe,
  fechaQuincena,
  mesPresupuesto,
  moverMes,
  nombreMes,
  resumenMes,
  textoFecha,
  ultimoTipoDeCambio,
  type Moneda,
} from '../dinero'
import type { Renglon } from '../tipos'
import { Cambios, LineaGrupo, Semanas, ponerFijosSolos } from './Presupuesto'

const PESTANAS: { id: Pestana; texto: string }[] = [
  { id: 'fijo', texto: 'Fijos' },
  { id: 'transporte', texto: 'Pases' },
  { id: 'extra', texto: 'Extras' },
  { id: 'entrada', texto: 'Entradas' },
]

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']

// El mes como en el Excel: un resumen arriba y una pestaña por sección, con su check.
export function Mes({ mesInicial, pestanaInicial }: { mesInicial?: string; pestanaInicial?: Pestana }) {
  const { ir } = useSesion()
  const [mes, setMes] = useState(mesInicial ?? mesPresupuesto(new Date()))
  const [pestana, setPestana] = useState<Pestana>(pestanaInicial ?? 'fijo')
  const [error, setError] = useState<string | null>(null)
  const carga = useCarga(async () => {
    await ponerFijosSolos(mes)
    const [renglones, arrastre, grupos, cambios, tipoARi, fijo] = await Promise.all([
      listar<Renglon>('renglones', where('mes', '==', mes)),
      cargarArrastre(mes),
      misGrupos(),
      listar<Renglon>('renglones', where('tipo', '==', 'cambio')),
      leerTipoARi(),
      leerArrastreFijo(),
    ])
    const tipo = tipoARi?.compra || ultimoTipoDeCambio(cambios)
    return { fijo, renglones, arrastre, grupos: Object.fromEntries(grupos.map((g) => [g.id, g.nombre])), tipo, venta: tipoARi?.venta || tipo || 0 }
  }, [mes])
  const hacer = useHacer(setError, carga.recargar)
  const d = carga.datos

  const editar = (r?: Renglon, tipo: Renglon['tipo'] = pestana) => ir({ p: 'renglon', mes, tipo, id: r?.id })
  const marcar = (r: Renglon) => hacer(() => cambiar('renglones', r.id, { hecho: !r.hecho }))

  return (
    <div className="contenido">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <button className="redondo" aria-label="Mes anterior" onClick={() => setMes(moverMes(mes, -1))}>‹</button>
        <h1 className="titulo">{nombreMes(mes)}</h1>
        <button className="redondo" aria-label="Mes siguiente" onClick={() => setMes(moverMes(mes, 1))}>›</button>
      </div>

      <MensajeError texto={carga.error ?? error} />
      {!d ? (
        <Cargando />
      ) : (
        <>
          <Resumen renglones={d.renglones} arrastre={d.arrastre} venta={d.venta} />

          <div className="pestanas" role="tablist">
            {PESTANAS.map((p) => (
              <button key={p.id} role="tab" aria-selected={pestana === p.id} onClick={() => setPestana(p.id)}>
                {p.texto}
              </button>
            ))}
          </div>

          {pestana === 'fijo' && <PorFecha renglones={d.renglones.filter((r) => r.tipo === 'fijo')} mes={mes} editar={editar} marcar={marcar} vacio="Sin gastos fijos este mes." />}

          {pestana === 'transporte' && (
            <div className="card">
              <Semanas renglones={d.renglones.filter((r) => r.tipo === 'transporte' && !r.grupo_id)} hacer={hacer} mes={mes} hecho="Pagado" />
            </div>
          )}

          {pestana === 'extra' && (
            <div className="card" style={{ overflow: 'hidden' }}>
              {[...agruparPorGrupo(d.renglones.filter((r) => r.tipo === 'extra' && r.grupo_id)).entries()].map(([gid, lista]) => (
                <LineaGrupo key={gid} nombre={d.grupos[gid] ?? 'Grupo'} lista={lista} hecho="Pagado" hacer={hacer} mes={mes} />
              ))}
            </div>
          )}
          {pestana === 'extra' && (
            <PorFecha renglones={d.renglones.filter((r) => r.tipo === 'extra' && !r.grupo_id)} mes={mes} editar={editar} marcar={marcar} vacio="Sin gastos extras este mes." />
          )}

          {pestana === 'entrada' && (
            <div className="card" style={{ overflow: 'hidden' }}>
              {(['CRC', 'USD'] as Moneda[])
                .filter((m) => m === 'CRC' || d.arrastre.USD !== 0 || d.renglones.some((r) => r.moneda === 'USD'))
                .map((m) => (
                  <Sobro key={m} mes={mes} moneda={m} monto={d.arrastre[m]} aMano={typeof d.fijo[mes]?.[m] === 'number'} hacer={hacer} />
                ))}
              <Lista renglones={d.renglones.filter((r) => r.tipo === 'entrada')} editar={editar} marcar={marcar} vacio="Sin entradas este mes." />
              <Cambios
                renglones={d.renglones.filter((r) => r.tipo === 'cambio')}
                hacer={hacer}
                mes={mes}
                faltan={colonesQueFaltan(d.renglones, d.arrastre.CRC)}
                ultimoTipo={d.tipo}
                anotar={null}
              />
            </div>
          )}

          {pestana !== 'transporte' && (
            <button className="agregar-linea" onClick={() => editar(undefined)}>
              + Agregar {pestana === 'fijo' ? 'gasto fijo' : pestana === 'extra' ? 'gasto extra' : 'entrada'}
            </button>
          )}
          {pestana !== 'transporte' && <span className="suave peq" style={{ textAlign: 'center' }}>Toque un renglón para cambiarlo, abonar o borrarlo</span>}
        </>
      )}
    </div>
  )
}

// Lo que sobró del mes anterior: sale de la cuenta, pero si a usted le sobró otro monto lo cambia aquí.
function Sobro({ mes, moneda, monto, aMano, hacer }: { mes: string; moneda: Moneda; monto: number; aMano: boolean; hacer: (fn: () => Promise<unknown>) => Promise<void> }) {
  const [cambiando, setCambiando] = useState(false)
  const anterior = nombreMes(moverMes(mes, -1), false).toLowerCase()
  if (cambiando) {
    return (
      <div className="renglon" style={{ cursor: 'default', flexDirection: 'column', alignItems: 'stretch', gap: 6, padding: '10px 14px' }}>
        <span className="peq" style={{ fontWeight: 600 }}>¿Cuánto le sobró de {anterior}{moneda === 'USD' ? ' en dólares' : ''}?</span>
        <PedirMonto
          etiqueta={`Lo que sobró de ${anterior}`}
          inicial={monto}
          boton="Guardar"
          alCancelar={() => setCambiando(false)}
          alListo={(n) => (setCambiando(false), hacer(() => guardarArrastreFijo(mes, moneda, n)))}
        />
        <button className="btn texto" style={{ alignSelf: 'flex-start' }} onClick={() => (setCambiando(false), hacer(() => guardarArrastreFijo(mes, moneda, 0)))}>No me sobró nada</button>
      </div>
    )
  }
  return (
    <div className="renglon" style={{ cursor: 'default' }}>
      <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <span>Sobró de {anterior}{moneda === 'USD' ? ' ($)' : ''}</span>
        <span className="peq suave">{aMano ? 'Lo puso usted' : 'Cuenta automática'}</span>
      </span>
      <strong className="num">{dinero(monto, moneda)}</strong>
      <button className="btn texto" style={{ minHeight: 36 }} onClick={() => setCambiando(true)}>Cambiar</button>
      {aMano && <button className="btn texto" style={{ minHeight: 36 }} onClick={() => hacer(() => guardarArrastreFijo(mes, moneda, null))}>Auto</button>}
    </div>
  )
}

function agruparPorGrupo(rs: Renglon[]) {
  const m = new Map<string, Renglon[]>()
  for (const r of rs) m.set(r.grupo_id!, [...(m.get(r.grupo_id!) ?? []), r])
  return m
}

// Si gastó dólares que no tenía, se pagan con colones al tipo de cambio: los dólares quedan en 0
// y esos colones salen de lo que sobra en colones.
function Resumen({ renglones, arrastre, venta }: { renglones: Renglon[]; arrastre: Record<Moneda, number>; venta: number }) {
  const hayDolares = renglones.some((r) => r.moneda === 'USD') || arrastre.USD !== 0
  const usd = resumenMes(renglones, 'USD', arrastre.USD)
  const faltanUSD = venta > 0 && usd.sobrante < 0 ? -usd.sobrante : 0
  const enColones = Math.round(faltanUSD * venta)
  return (
    <div className="card">
      {(hayDolares ? (['CRC', 'USD'] as Moneda[]) : (['CRC'] as Moneda[])).map((m, i) => {
        const r = resumenMes(renglones, m, arrastre[m])
        const gasto = r.gasto - Math.min(r.cambio, 0) + (m === 'CRC' ? enColones : 0)
        const sobra = m === 'CRC' ? r.sobrante - enColones : faltanUSD ? 0 : r.sobrante
        return (
          <div key={m}>
            <div className="resumen-mes num" style={i ? { borderTop: '1px solid var(--linea2)' } : undefined}>
              <div><span>Entró{hayDolares ? (m === 'CRC' ? ' ₡' : ' $') : ''}</span><span>{dinero(r.entradas + Math.max(r.cambio, 0), m)}</span></div>
              <div><span>Gastado</span><span>{dinero(gasto, m)}</span></div>
              <div><span>Sobra</span><span style={{ color: sobra < 0 ? 'var(--debe)' : 'var(--verde)' }}>{dinero(sobra, m)}</span></div>
            </div>
            {m === 'USD' && faltanUSD > 0 && (
              <span className="peq suave" style={{ display: 'block', textAlign: 'center', padding: '0 12px 10px' }}>
                {dinero(faltanUSD, 'USD')} se pagan con colones: {colones(enColones)} (a ₡{venta}) ya restados arriba.
              </span>
            )}
          </div>
        )
      })}
    </div>
  )
}

function Fila({ r, editar, marcar }: { r: Renglon; editar: (r: Renglon) => void; marcar: (r: Renglon) => void }) {
  const abono = !r.hecho && (r.abonado ?? 0) > 0
  return (
    <div className="renglon" style={{ cursor: 'default' }}>
      <Check on={r.hecho} etiqueta={`${r.tipo === 'entrada' ? 'Recibido' : 'Pagado'}: ${r.nombre}`} alCambiar={() => marcar(r)} />
      <button onClick={() => editar(r)} style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 8, minHeight: 46, border: 'none', background: 'none', padding: 0, textAlign: 'left', cursor: 'pointer', font: 'inherit' }}>
        <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <span style={{ color: r.hecho ? 'var(--suave)' : undefined }}>{r.nombre}</span>
          {abono && <span className="peq num" style={{ color: 'var(--verde)' }}>abonó {dinero(contado(r), r.moneda)} · faltan {dinero(faltaDe(r), r.moneda)}</span>}
        </span>
        <strong className="num" style={{ fontWeight: 600, color: r.hecho ? 'var(--suave)' : undefined }}>{dinero(r.monto, r.moneda)}</strong>
      </button>
    </div>
  )
}

function Lista({ renglones, editar, marcar, vacio }: { renglones: Renglon[]; editar: (r: Renglon) => void; marcar: (r: Renglon) => void; vacio: string }) {
  if (renglones.length === 0) return <div className="vacio">{vacio}</div>
  return (
    <>
      {renglones.map((r) => (
        <Fila key={r.id} r={r} editar={editar} marcar={marcar} />
      ))}
    </>
  )
}

// Fijos y extras agrupados por el día en que se pagan (ya movido al viernes si cae en fin de semana).
function PorFecha({ renglones, mes, editar, marcar, vacio }: { renglones: Renglon[]; mes: string; editar: (r: Renglon) => void; marcar: (r: Renglon) => void; vacio: string }) {
  const grupos = new Map<string, { fecha: Date | null; lista: Renglon[] }>()
  for (const r of renglones) {
    const fecha = r.dia_vence ? fechaQuincena(mes, r.dia_vence) : null
    const k = fecha ? String(fecha.getTime()) : 'sin'
    grupos.set(k, { fecha, lista: [...(grupos.get(k)?.lista ?? []), r] })
  }
  const orden = [...grupos.values()].sort((a, b) => (a.fecha?.getTime() ?? Infinity) - (b.fecha?.getTime() ?? Infinity))
  if (orden.length === 0) return <div className="card vacio">{vacio}</div>
  return (
    <div className="card" style={{ overflow: 'hidden' }}>
      {orden.map(({ fecha, lista }, i) => {
        const falta = lista.filter((r) => !r.hecho)
        const porMoneda = (m: Moneda) => falta.filter((r) => (r.moneda ?? 'CRC') === m).reduce((s, r) => s + faltaDe(r), 0)
        const textoFalta = (['CRC', 'USD'] as Moneda[]).filter((m) => porMoneda(m) > 0).map((m) => dinero(porMoneda(m), m)).join(' + ')
        const color = i % 2 === 0 ? { background: 'var(--usd)', color: 'var(--usd-txt)' } : { background: 'var(--crc)', color: 'var(--crc-txt)' }
        return (
          <div key={i}>
            <div className="cabecera num" style={color}>
              <span>{fecha ? `Se paga el ${DIAS[fecha.getDay()]} ${textoFecha(fecha)}` : 'Sin fecha'}</span>
              <span>{falta.length === 0 ? 'todo pagado' : `faltan ${textoFalta}`}</span>
            </div>
            {lista.map((r) => (
              <Fila key={r.id} r={r} editar={editar} marcar={marcar} />
            ))}
          </div>
        )
      })}
    </div>
  )
}
