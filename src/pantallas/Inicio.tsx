import { useEffect, useState } from 'react'
import { cambiar, cargarArrastre, guardarTema, leerTipoARi, listar, where } from '../datos'
import { Cargando, Icono, MensajeError, cargarGrupos, inicial, nombreDe, useCarga, useHacer, useSesion } from '../comun'
import { colones, colonesQueFaltan, dinero, dolaresParaCambiar, mesPresupuesto, nombreMes, resumenMes, textoFecha, type Moneda, type ProximoPago } from '../dinero'
import type { Renglon } from '../tipos'
import { TEMAS, aplicarTema, temaGuardado } from '../temas'
import { cargarVencimientos } from './Pagos'
import { miSaldo } from './Grupos'

// Un aviso por día con lo vencido, lo de hoy y lo de mañana.
function avisar(pendientes: { nombre: string; dias: number; monto: number; moneda?: Moneda }[]) {
  try {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return
    if (localStorage.getItem('avisos-activados') !== '1') return
    const hoy = new Date().toDateString()
    if (localStorage.getItem('ultimo-aviso') === hoy) return
    const urgentes = pendientes.filter((p) => p.dias <= 1)
    if (urgentes.length === 0) return
    localStorage.setItem('ultimo-aviso', hoy)
    new Notification('Pagos pendientes', {
      body: urgentes.map((p) => `${p.nombre} ${dinero(p.monto, p.moneda)} · ${p.dias < 0 ? 'vencido' : p.dias === 0 ? 'hoy' : 'mañana'}`).join('\n'),
      icon: '/icon-192.png',
    })
  } catch {
    // Sin avisos en este navegador; la lista igual se ve en pantalla.
  }
}

// "Quincena del 30 oct" si cae el 15 o a fin de mes; si no, "Para el 22 oct".
function tituloFecha(f: Date) {
  const finDeMes = new Date(f.getFullYear(), f.getMonth() + 1, 0).getDate()
  const quincena = f.getDate() === 15 || f.getDate() === 30 || f.getDate() === finDeMes
  return `${quincena ? 'Quincena del' : 'Para el'} ${textoFecha(f)}`
}

const claveDe = (p: ProximoPago) => `${p.nombre}-${p.fecha.getTime()}-${p.ids?.join(',') ?? ''}`

export function Inicio() {
  const { yo, ir, salir } = useSesion()
  // El presupuesto que corre (el 28 oct ya es noviembre: se paga el 30).
  const mes = mesPresupuesto(new Date())
  const [error, setError] = useState<string | null>(null)
  const [verColores, setVerColores] = useState(false)
  const [tema, setTema] = useState(temaGuardado)
  // Lo que marcó como pagado aquí sigue a la vista (marcado) hasta que salga de Inicio, por si se equivocó.
  const [marcados, setMarcados] = useState<ProximoPago[]>([])
  const carga = useCarga(async () => {
    const [grupos, r, venc, arrastre, tipoARi] = await Promise.all([
      cargarGrupos(),
      listar<Renglon>('renglones', where('mes', '==', mes)),
      cargarVencimientos(),
      cargarArrastre(mes),
      leerTipoARi(),
    ])
    return { grupos, renglones: r, venc, arrastre, tipoARi }
  }, [mes])
  const hacer = useHacer(setError, carga.recargar)

  useEffect(() => {
    if (carga.datos) avisar(carga.datos.venc)
  }, [carga.datos])

  const d = carga.datos
  const crc = resumenMes(d?.renglones ?? [], 'CRC', d?.arrastre.CRC ?? 0)
  const usd = resumenMes(d?.renglones ?? [], 'USD', d?.arrastre.USD ?? 0)
  const hayDolares = Boolean(d && (d.renglones.some((r) => r.moneda === 'USD') || d.arrastre.USD !== 0))

  // La próxima fecha de pago, con todo lo que se paga ese día; lo que sigue va resumido.
  const pendientes = d?.venc ?? []
  // Si marcó todo lo de esa fecha, la lista se queda en esa fecha (con lo marcado) hasta que salga.
  const primera = Math.min(...[...pendientes, ...marcados].map((p) => p.fecha.getTime()))
  const deLaPrimera = [
    ...pendientes.filter((p) => p.fecha.getTime() === primera),
    ...marcados.filter((m) => m.fecha.getTime() === primera && !pendientes.some((p) => claveDe(p) === claveDe(m))),
  ]
  const despues = pendientes.filter((p) => p.fecha.getTime() !== primera)
  const fechasDespues = [...new Set(despues.map((p) => p.fecha.getTime()))]

  function marcar(p: ProximoPago, pagado: boolean) {
    setMarcados((m) => (pagado ? [...m, p] : m.filter((x) => claveDe(x) !== claveDe(p))))
    hacer(() => Promise.all((p.ids ?? []).map((id) => cambiar('renglones', id, { hecho: pagado }))))
  }

  function elegirTema(id: string) {
    setTema(id)
    aplicarTema(id)
    hacer(() => guardarTema(id))
  }

  return (
    <div className="contenido">
      <div className="cabeza">
        <h1 className="crece" style={{ fontSize: 22, fontWeight: 800 }}>Hola, {yo.nombre}</h1>
        <button className="btn texto" aria-label="Colores" aria-expanded={verColores} onClick={() => setVerColores((v) => !v)}>
          <Icono n="colores" t={22} />
        </button>
        <button className="btn texto" onClick={salir}>Salir</button>
      </div>

      {verColores && (
        <div className="card pad">
          <span className="lbl">Sus colores</span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
            {TEMAS.map((t) => (
              <button
                key={t.id}
                onClick={() => elegirTema(t.id)}
                aria-pressed={tema === t.id}
                style={{
                  minHeight: 52,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '8px 10px',
                  borderRadius: 14,
                  border: `2px solid ${tema === t.id ? 'var(--verde)' : 'var(--linea)'}`,
                  background: 'var(--blanco)',
                  cursor: 'pointer',
                  textAlign: 'left',
                  fontSize: 13,
                  fontWeight: tema === t.id ? 700 : 500,
                }}
              >
                <span style={{ display: 'flex', flexShrink: 0 }} aria-hidden="true">
                  <span style={{ width: 22, height: 22, borderRadius: 11, background: t.colores['--usd'], border: `2px solid ${t.colores['--verde']}` }} />
                  <span style={{ width: 22, height: 22, borderRadius: 11, background: t.colores['--crc'], marginLeft: -6, border: '2px solid #fff' }} />
                </span>
                {t.nombre}
              </button>
            ))}
          </div>
        </div>
      )}

      <button
        onClick={() => ir({ p: 'presupuesto' })}
        style={{ alignSelf: 'flex-start', minHeight: 44, padding: '0 18px', borderRadius: 22, border: 'none', background: 'var(--verde)', color: '#fff', fontWeight: 700, fontSize: 15, cursor: 'pointer' }}
      >
        {nombreMes(mes)}
      </button>

      <MensajeError texto={carga.error ?? error} />
      {!d ? (
        <Cargando />
      ) : (
        <>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {hayDolares && (
              <TarjetaMoneda moneda="USD" sobrante={usd.sobrante} detalle={null} ir={() => ir({ p: 'presupuesto' })} />
            )}
            <TarjetaMoneda
              moneda="CRC"
              sobrante={crc.sobrante}
              detalle={`Entró ${colones(crc.entradas + crc.cambio)} · Gastó ${colones(crc.gasto)}`}
              ir={() => ir({ p: 'presupuesto' })}
            />
            {(() => {
              // Cuántos dólares pasar a colones para cubrir los gastos en colones del mes.
              const faltan = colonesQueFaltan(d.renglones, d.arrastre.CRC)
              const tipo = d.tipoARi?.compra ?? 0
              if (faltan <= 0) return null
              return (
                <button
                  onClick={() => ir({ p: 'presupuesto' })}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 52, padding: '10px 16px', borderRadius: 16, border: '1px solid var(--linea)', background: 'var(--blanco)', textAlign: 'left', cursor: 'pointer' }}
                >
                  <span style={{ flex: 1 }}>
                    {tipo > 0 ? (
                      <>
                        Cambie <strong className="num">{dinero(dolaresParaCambiar(faltan, tipo), 'USD')}</strong> a colones
                      </>
                    ) : (
                      'Le faltan colones este mes'
                    )}
                    <span className="suave peq num" style={{ display: 'block' }}>
                      Le faltan {colones(faltan)}
                      {tipo > 0 ? ` · ARi a ₡${tipo}` : ''}
                    </span>
                  </span>
                  <span className="suave" aria-hidden="true">›</span>
                </button>
              )
            })()}
          </div>

          <div className="card" style={{ padding: '14px 16px 4px', display: 'flex', flexDirection: 'column' }}>
            {deLaPrimera.length === 0 ? (
              <span className="suave" style={{ padding: '4px 0 12px' }}>Nada pendiente este mes.</span>
            ) : (
              <>
                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, paddingBottom: 4 }}>
                  <strong style={{ fontSize: 17, fontWeight: 800 }}>{tituloFecha(deLaPrimera[0].fecha)}</strong>
                  <span className={`peq ${deLaPrimera[0].dias < 0 ? 'debe' : 'suave'}`}>{deLaPrimera[0].estado.toLowerCase()}</span>
                </div>
                {deLaPrimera.map((p) => {
                  const hecho = marcados.some((m) => claveDe(m) === claveDe(p))
                  return (
                    <div key={claveDe(p)} style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 50, borderBottom: '1px dashed var(--linea)' }}>
                      {p.ids?.length ? (
                        <button className={`chk ${hecho ? 'on' : ''}`} aria-label={`${p.nombre}: ${hecho ? 'pagado' : 'marcar como pagado'}`} aria-pressed={hecho} onClick={() => marcar(p, !hecho)}>
                          {hecho && <span style={{ color: '#fff' }}><Icono n="check" t={16} /></span>}
                        </button>
                      ) : (
                        <span className="chk" aria-hidden="true" style={{ cursor: 'default', opacity: 0.5 }} />
                      )}
                      <span style={{ flex: 1, fontSize: 15, textDecoration: hecho ? 'line-through' : undefined, color: hecho ? 'var(--suave)' : undefined }}>
                        {p.nombre}
                      </span>
                      <strong className={`num ${p.nombre.startsWith('Pagar lo de') ? 'debe' : ''}`} style={{ fontSize: 15, opacity: hecho ? 0.5 : 1 }}>
                        {dinero(p.monto, p.moneda)}
                      </strong>
                    </div>
                  )
                })}
              </>
            )}
            {fechasDespues.slice(0, 2).map((f) => {
              const lista = despues.filter((p) => p.fecha.getTime() === f)
              return (
                <div key={f} style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, padding: '12px 0 4px' }}>
                  <span style={{ fontWeight: 700, color: 'var(--suave)' }}>{tituloFecha(lista[0].fecha)}</span>
                  <span className="suave peq">
                    {lista.length} {lista.length === 1 ? 'pago' : 'pagos'}
                  </span>
                </div>
              )
            })}
            <button className="btn texto" style={{ alignSelf: 'flex-end' }} onClick={() => ir({ p: 'pagos' })}>
              Ver todo
            </button>
          </div>

          <div className="seccion">
            <span className="lbl">Mis grupos</span>
            <div className="card">
              {d.grupos.grupos.length === 0 && <div className="vacio">Todavía no tiene grupos.</div>}
              {d.grupos.grupos.map((g) => {
                const s = miSaldo(d.grupos, g.id, yo.id)
                return (
                  <button key={g.id} className="fila" style={{ width: '100%', background: 'none', border: 'none', borderBottom: '1px solid var(--linea2)', textAlign: 'left', cursor: 'pointer' }} onClick={() => ir({ p: 'grupo', id: g.id })}>
                    <div className="av">{inicial(g.nombre)}</div>
                    <div className="crece">
                      <span style={{ fontWeight: 500 }}>{g.nombre}</span>
                      <span className="suave peq">
                        {d.grupos.miembros.filter((m) => m.grupo_id === g.id).map((m) => nombreDe(d.grupos.perfiles, m.user_id, yo.id)).join(', ')}
                      </span>
                    </div>
                    {Math.abs(s) >= 1 && (
                      <span className={`num peq ${s < 0 ? 'debe' : 'le-deben'}`} style={{ fontWeight: 700 }}>
                        {s < 0 ? 'Debe ' : 'Le deben '}
                        {colones(Math.abs(s))}
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>

          <button className="btn btn-ancho" onClick={() => ir({ p: 'gasto', volver: { p: 'inicio' } })}>
            <Icono n="mas" t={18} /> Agregar gasto
          </button>
        </>
      )}
    </div>
  )
}

function TarjetaMoneda({ moneda, sobrante, detalle, ir }: { moneda: Moneda; sobrante: number; detalle: string | null; ir: () => void }) {
  const c = moneda === 'USD' ? 'usd' : 'crc'
  return (
    <button
      onClick={ir}
      style={{
        background: `var(--${c})`,
        color: `var(--${c}-txt)`,
        border: 'none',
        borderRadius: 24,
        padding: '18px 20px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        textAlign: 'left',
        cursor: 'pointer',
      }}
    >
      <span style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
        <span style={{ fontSize: 13, color: `var(--${c}-sub)` }}>
          {moneda === 'USD' ? 'Dólares' : 'Colones'} · {sobrante < 0 ? 'se pasó' : 'le sobra'}
        </span>
        <span className="num" style={{ fontSize: 32, fontWeight: 800, letterSpacing: '-0.02em' }}>
          {dinero(sobrante, moneda)}
        </span>
        {detalle && <span className="num" style={{ fontSize: 12, color: `var(--${c}-sub)` }}>{detalle}</span>}
      </span>
      <span
        aria-hidden="true"
        style={{ width: 48, height: 48, borderRadius: 24, background: 'rgba(255,255,255,.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, fontWeight: 800, flexShrink: 0 }}
      >
        {moneda === 'USD' ? '$' : '₡'}
      </span>
    </button>
  )
}
