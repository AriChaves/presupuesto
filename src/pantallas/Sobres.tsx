import { useEffect, useState, type FormEvent } from 'react'
import { cargarArrastre, listar, where } from '../datos'
import { Cargando, MensajeError, useCarga, useSesion } from '../comun'
import { colones, contado, dinero, libreDelMes, mesPresupuesto, moverMes, nombreMes, resumenMes, textoFecha } from '../dinero'
import type { Evento, Renglon } from '../tipos'
import { apartarSolas, cargarMetas, colorDe, type CasaVista, type MetaVista } from '../metasDatos'
import { programarAvisos } from '../avisos'
import { COLOR_EVENTO, cargarCalendario } from './Calendario'
import { ponerFijosSolos } from './Presupuesto'

// "Mis metas" debajo de los sobres: la casa con la pareja primero y después las suyas.
function FilaMetas({ casa, mias, alTocar }: { casa: CasaVista | null; mias: MetaVista[]; alTocar: () => void }) {
  const items = [
    ...(casa?.grupo.meta ? [{ k: 'casa', n: casa.grupo.meta.nombre || 'Para irnos juntos', lleva: casa.total, de: casa.meta, bg: 'var(--s-casa)' }] : []),
    ...mias.map((v) => ({ k: v.meta.id, n: v.meta.nombre, lleva: v.lleva, de: v.meta.monto, bg: colorDe(v.meta.color).bg })),
  ]
  return (
    <button className="suave-caja" style={{ display: 'flex', flexDirection: 'column', gap: 8, textAlign: 'left', font: 'inherit', color: 'inherit', cursor: 'pointer', width: '100%' }} onClick={alTocar}>
      <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', width: '100%' }}>
        <span style={{ fontSize: 15, fontWeight: 700 }}>Mis metas</span>
        <span className="peq suave" style={{ fontWeight: 600 }}>{items.length ? `${colones(items.reduce((s, x) => s + x.lleva, 0))} en ${items.length} ›` : 'Crear una ›'}</span>
      </span>
      {items.length > 0 && (
        <span style={{ display: 'flex', gap: 8, overflowX: 'auto', width: '100%' }}>
          {items.slice(0, 4).map((x) => (
            <span key={x.k} style={{ flex: '1 0 96px', background: x.bg, borderRadius: 12, padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
              <span style={{ fontSize: 12, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.n}</span>
              <span className="monto" style={{ fontSize: 15 }}>{colones(x.lleva)}</span>
              <span className="barrita" style={{ display: 'block' }}><span style={{ display: 'block', height: 6, background: 'var(--tinta)', width: `${x.de ? Math.min(100, (x.lleva / x.de) * 100) : 0}%` }} /></span>
            </span>
          ))}
        </span>
      )}
    </button>
  )
}

const MESES_CORTOS = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC']

// Inicio: la plata del mes en sobres (Fijos, Transporte, Extras y Casa juntos), lo que quedó libre
// y lo que viene en los próximos días. Abajo, la nota rápida.
export function Sobres() {
  const { yo, ir, abrirNota } = useSesion()
  const mes = mesPresupuesto(new Date())
  const [texto, setTexto] = useState('')
  const carga = useCarga(async () => {
    await ponerFijosSolos(mes)
    // Las metas con "Apartar sola" ponen su parte cuando entra el salario.
    await apartarSolas().catch(() => undefined)
    const [renglones, arrastre, cal, metas] = await Promise.all([
      listar<Renglon>('renglones', where('mes', '==', mes)),
      cargarArrastre(mes),
      cargarCalendario(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0)),
      cargarMetas(yo.id),
    ])
    const grupo = metas.casa?.grupo ?? null
    const casa = metas.casa?.total ?? 0
    // Próximos días: pagos y eventos juntos, en orden.
    const venc = [...cal.pagos.map((p) => ({ ...p, tipo: p.nombre.startsWith('Pagar lo de') ? 'juntos' : 'pago' })), ...aPagos(cal.eventos).map((p) => ({ ...p }))]
      .filter((p) => p.dias >= 0 || p.tipo === 'pago')
      .sort((a, b) => a.fecha.getTime() - b.fecha.getTime())
    return { renglones, arrastre, venc, grupo, casa, metas }
  }, [mes])

  // Los avisos del celular se vuelven a programar cada vez que abre la app, con lo que falta pagar.
  useEffect(() => {
    const hoy = new Date()
    Promise.all([ponerFijosSolos(mes), ponerFijosSolos(moverMes(mes, 1))])
      .then(() => cargarCalendario(new Date(hoy.getFullYear(), hoy.getMonth() + 2, 0)))
      .then(({ pagos, eventos }) => programarAvisos([...pagos, ...aPagos(eventos.filter((e) => e.avisar))]))
      .catch(() => {
        // Sin avisos esta vez; los próximos días igual se ven en pantalla.
      })
  }, [mes])

  const d = carga.datos

  function enviar(e: FormEvent) {
    e.preventDefault()
    abrirNota(texto)
    setTexto('')
  }

  return (
    <div className="contenido" style={{ gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <h1 className="ttl">{nombreMes(mes, false)}</h1>
        {d && <span className="peq suave" style={{ fontSize: 13, fontWeight: 600, paddingBottom: 5 }}>Entró {colones(entro(d.renglones, d.arrastre.CRC))}</span>}
      </div>
      <MensajeError texto={carga.error} />
      {!d ? (
        <Cargando />
      ) : (
        <>
          {(() => {
            const libre = libreDelMes(d.renglones, d.arrastre.CRC)
            return (
              <div className="caja" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <span className="peq suave" style={{ fontSize: 13, fontWeight: 600 }}>{libre < 0 ? 'Le falta para los sobres' : 'Libre, sin sobre'}</span>
                  <span className="monto" style={{ fontSize: 30, color: libre < 0 ? 'var(--debe)' : undefined }}>{colones(Math.abs(libre))}</span>
                </div>
                <button className="btn verde" onClick={() => ir({ p: 'repartir' })}>Repartir</button>
              </div>
            )
          })()}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
            <SobreTarjeta nombre="Fijos" fondo="var(--s-fijos)" solapa="var(--s-fijos-solapa)" rs={d.renglones} tipo="fijo" alTocar={() => ir({ p: 'mes', mes, pestana: 'fijo' })} />
            <SobreTarjeta nombre="Transporte" fondo="var(--s-transporte)" solapa="var(--s-transporte-solapa)" rs={d.renglones} tipo="transporte" alTocar={() => ir({ p: 'mes', mes, pestana: 'transporte' })} />
            <SobreTarjeta nombre="Extras" fondo="var(--s-extras)" solapa="var(--s-extras-solapa)" rs={d.renglones} tipo="extra" alTocar={() => ir({ p: 'mes', mes, pestana: 'extra' })} />
            <button className="sobre" style={{ background: 'var(--s-casa)' }} onClick={() => (d.grupo ? ir({ p: 'casa', id: d.grupo.id }) : ir({ p: 'grupos' }))}>
              <div className="solapa" style={{ background: 'var(--s-casa-solapa)' }} />
              <div className="cuerpo">
                <span style={{ fontSize: 14, fontWeight: 700 }}>Casa juntos</span>
                <span className="monto" style={{ fontSize: 21 }}>{colones(d.casa)}</span>
                <div className="barrita"><div style={{ width: `${d.metas.casa?.meta ? Math.min(100, (d.casa / d.metas.casa.meta) * 100) : 0}%` }} /></div>
                <span className="peq" style={{ color: '#3D3830' }}>{d.grupo?.meta ? `de ${dinero(d.grupo.meta.monto, d.grupo.meta.moneda)}` : 'Ponga una meta'}</span>
              </div>
            </button>
          </div>

          <FilaMetas casa={d.metas.casa} mias={d.metas.mias} alTocar={() => ir({ p: 'metas' })} />

          {(() => {
            const usd = resumenMes(d.renglones, 'USD', d.arrastre.USD)
            if (!d.renglones.some((r) => r.moneda === 'USD') && !d.arrastre.USD) return null
            return <span className="peq suave" style={{ fontSize: 13 }}>En dólares: {usd.sobrante < 0 ? 'se pasó' : 'le sobran'} <strong>{dinero(Math.abs(usd.sobrante), 'USD')}</strong></span>
          })()}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <h2 className="h">Próximos días</h2>
            <button className="btn texto" style={{ textDecoration: 'underline', color: 'var(--tinta)' }} onClick={() => ir({ p: 'calendario' })}>Ver calendario</button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {d.venc.length === 0 && <span className="suave">Nada pendiente.</span>}
            {d.venc.slice(0, 3).map((v, i) => {
              const c = COLOR_EVENTO[v.tipo as keyof typeof COLOR_EVENTO] ?? COLOR_EVENTO.pago
              return (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ width: 44, height: 40, borderRadius: 12, background: c.fondo, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', fontSize: 15, fontWeight: 700, flexShrink: 0 }}>
                    {v.fecha.getDate()}
                    <span style={{ fontSize: 9 }}>{MESES_CORTOS[v.fecha.getMonth()]}</span>
                  </span>
                  <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0 }}>
                    <span style={{ fontSize: 15, fontWeight: 600 }}>{v.nombre}</span>
                    <span className="peq suave">{c.nombre} · {v.estado.toLowerCase()} ({textoFecha(v.fecha)})</span>
                  </div>
                  <span className="monto" style={{ fontSize: 15 }}>{v.monto ? dinero(v.monto, v.moneda) : ''}</span>
                </div>
              )
            })}
          </div>
        </>
      )}

      <div className="nota-fija">
        <form onSubmit={enviar}>
          <input value={texto} onChange={(e) => setTexto(e.target.value)} aria-label="Nota rápida" placeholder="Anote rápido: bus 425" />
          <button className="boton-redondo" aria-label="Anotar">↑</button>
        </form>
      </div>
    </div>
  )
}

// Los eventos del calendario con forma de pago pendiente (para avisos y "Próximos días").
function aPagos(eventos: Evento[]) {
  const h = new Date()
  const hoy = new Date(h.getFullYear(), h.getMonth(), h.getDate()).getTime()
  return eventos.map((e) => {
    const [a, m, dd] = e.fecha.split('-').map(Number)
    const fecha = new Date(a, m - 1, dd)
    const dias = Math.round((fecha.getTime() - hoy) / 86400000)
    const estado = dias < 0 ? 'Ya pasó' : dias === 0 ? 'Hoy' : dias === 1 ? 'Mañana' : `En ${dias} días`
    return { nombre: e.nombre, monto: e.presupuesto, dia: dd, fecha, moneda: 'CRC' as const, dias, estado, tipo: e.tipo as string }
  })
}

// Lo que entró en colones este mes: entradas recibidas, lo cambiado y lo que pasó del mes anterior.
function entro(rs: Renglon[], arrastre: number) {
  const r = resumenMes(rs, 'CRC', arrastre)
  return r.entradas + Math.max(0, r.cambio)
}


function SobreTarjeta({ nombre, fondo, solapa, rs, tipo, alTocar }: { nombre: string; fondo: string; solapa: string; rs: Renglon[]; tipo: Renglon['tipo']; alTocar: () => void }) {
  const lista = rs.filter((r) => r.tipo === tipo && (r.moneda ?? 'CRC') === 'CRC')
  const total = lista.reduce((s, r) => s + r.monto, 0)
  const quedan = lista.reduce((s, r) => s + (r.monto - contado(r)), 0)
  return (
    <button className="sobre" style={{ background: fondo }} onClick={alTocar}>
      <div className="solapa" style={{ background: solapa }} />
      <div className="cuerpo">
        <span style={{ fontSize: 14, fontWeight: 700 }}>{nombre}</span>
        <span className="monto" style={{ fontSize: 21 }}>{colones(quedan)}</span>
        <div className="barrita"><div style={{ width: `${total ? Math.min(100, (quedan / total) * 100) : 0}%` }} /></div>
        <span className="peq" style={{ color: '#3D3830' }}>quedan de {colones(total)}</span>
      </div>
    </button>
  )
}
