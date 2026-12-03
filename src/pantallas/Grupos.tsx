import { useEffect, useState, type FormEvent } from 'react'
import * as datos from '../datos'
import { mensaje } from '../firebase'
import { Atras, BotonBorrar, Cargando, Icono, MensajeError, PedirMonto, cargarGrupos, useHacer, inicial, nombreDe, useCarga, useSesion, type DatosGrupos } from '../comun'
import { colones, liquidar, mesCorto, mesDe, moverMes, nombreMes, saldosNetos, type Transferencia } from '../dinero'
import type { Grupo } from '../tipos'
import { AhorroJuntos } from './AhorroJuntos'

// Lo que yo debo (negativo) o me deben (positivo) en un grupo.
export function miSaldo(d: DatosGrupos, grupoId: string, yo: string): number {
  const neto = saldosNetos(
    d.gastos.filter((g) => g.grupo_id === grupoId),
    d.pagos.filter((p) => p.grupo_id === grupoId),
  )
  return neto[yo] ?? 0
}

export function transferenciasDe(d: DatosGrupos, grupoId: string): Transferencia[] {
  return liquidar(
    saldosNetos(
      d.gastos.filter((g) => g.grupo_id === grupoId),
      d.pagos.filter((p) => p.grupo_id === grupoId),
    ),
  )
}

export function Grupos() {
  const { yo, ir } = useSesion()
  const carga = useCarga(cargarGrupos, [])
  const [nombre, setNombre] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function crear(e: FormEvent) {
    e.preventDefault()
    if (!nombre.trim()) return
    try {
      const nuevo = await datos.crearGrupo(nombre.trim(), yo)
      setNombre('')
      ir({ p: 'grupo', id: nuevo })
    } catch (e) {
      setError(mensaje(e))
    }
  }

  const d = carga.datos
  return (
    <div className="contenido">
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <h1 className="titulo">Grupos</h1>
        <span className="suave peq">Gastos compartidos. Cada grupo lo ven solo sus miembros.</span>
      </div>
      <MensajeError texto={error ?? carga.error} />
      {!d ? (
        <Cargando />
      ) : (
        <>
          {d.grupos.length === 0 && <div className="card vacio">Todavía no tiene grupos. Cree uno, por ejemplo "Pareja".</div>}
          {d.grupos.map((g) => {
            const otros = d.miembros.filter((m) => m.grupo_id === g.id && m.user_id !== yo.id).map((m) => nombreDe(d.perfiles, m.user_id, yo.id))
            const mias = transferenciasDe(d, g.id).filter((t) => t.de === yo.id || t.a === yo.id)
            return (
              <button key={g.id} className="card pad" style={{ textAlign: 'left', cursor: 'pointer', width: '100%' }} onClick={() => ir({ p: 'grupo', id: g.id })}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span className="av" style={{ width: 44, height: 44, fontSize: 18, background: 'var(--crc)', color: 'var(--crc-txt)' }}>{inicial(g.nombre)}</span>
                  <span style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                    <strong style={{ fontSize: 16 }}>{g.nombre}</strong>
                    <span className="suave peq">{otros.length ? `Usted y ${otros.join(', ')}` : 'Solo usted · invite a alguien'}</span>
                  </span>
                  {mias.length === 0 && <span className="peq le-deben" style={{ fontWeight: 700 }}>Al día</span>}
                  <span className="suave" aria-hidden="true">›</span>
                </span>
                {mias.map((t) => {
                  const debo = t.de === yo.id
                  const otro = nombreDe(d.perfiles, debo ? t.a : t.de, yo.id)
                  return (
                    <span key={`${t.de}-${t.a}`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderRadius: 14, padding: '10px 12px', background: debo ? 'var(--debe-fondo)' : 'var(--verde-claro)' }}>
                      <span style={{ fontSize: 14, color: debo ? 'var(--debe)' : 'var(--verde)' }}>{debo ? `Le debe a ${otro}` : `${otro} le debe`}</span>
                      <strong className="num" style={{ fontSize: 16, color: debo ? 'var(--debe)' : 'var(--verde)' }}>{colones(t.monto)}</strong>
                    </span>
                  )
                })}
              </button>
            )
          })}
          <form onSubmit={crear} style={{ display: 'flex', gap: 8 }}>
            <input className="inp" style={{ flex: 1, minWidth: 0 }} placeholder="Nombre del grupo nuevo" value={nombre} onChange={(e) => setNombre(e.target.value)} aria-label="Nombre del grupo nuevo" />
            <button className="btn verde">Crear</button>
          </form>
        </>
      )}
    </div>
  )
}

export function GrupoDetalle({ id }: { id: string }) {
  const { yo, ir } = useSesion()
  const carga = useCarga(cargarGrupos, [id])
  const [error, setError] = useState<string | null>(null)
  const [correo, setCorreo] = useState('')
  const [aviso, setAviso] = useState<string | null>(null)
  const hacer = useHacer(setError, carga.recargar)
  const [pagando, setPagando] = useState<string | null>(null)
  // Cada mes se cuadra por aparte, como en el Excel (mayo, junio, … cada uno con su "Listo").
  const [mes, setMes] = useState(mesDe(new Date()))

  // Si el otro anota algo, se ve aquí al instante.
  useEffect(() => {
    return datos.escucharGrupo(id, carga.recargar)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const d = carga.datos
  const grupo = d?.grupos.find((g) => g.id === id)
  if (d && !grupo) {
    return (
      <div className="contenido">
        <Atras a={{ p: 'grupos' }} />
        <div className="vacio">Este grupo ya no existe o usted no es miembro.</div>
      </div>
    )
  }

  async function invitar(e: FormEvent) {
    e.preventDefault()
    const email = correo.trim().toLowerCase()
    if (!email) return
    setError(null)
    if (grupo?.invitados.includes(email)) return setError('Ese correo ya estaba invitado.')
    try {
      await datos.invitar(id, email)
    } catch (err) {
      return setError(mensaje(err))
    }
    carga.recargar()
    setCorreo('')
    setAviso(`Listo. Cuando ${email} cree su cuenta o entre a la app, va a aparecer en este grupo.`)
  }

  async function registrarPago(t: Transferencia, monto: number) {
    setPagando(null)
    // El pago cuenta en el mes que está viendo (si es otro mes, queda con fecha del último día de ese mes).
    const hoy = new Date()
    const [a, m] = mes.split('-').map(Number)
    const fecha = mes === mesDe(hoy) ? hoy.toLocaleDateString('en-CA') : `${mes}-${String(new Date(a, m, 0).getDate()).padStart(2, '0')}`
    await hacer(() => datos.agregarPago(id, { de: t.de, a: t.a, monto, fecha, nota: '' }))
  }

  async function salir() {
    try {
      await datos.salirDeGrupo(id)
      ir({ p: 'grupos' })
    } catch (e) {
      setError(mensaje(e))
    }
  }

  if (!d || !grupo) {
    return (
      <div className="contenido">
        <Atras a={{ p: 'grupos' }} />
        <MensajeError texto={carga.error} />
        <Cargando />
      </div>
    )
  }

  const miembros = d.miembros.filter((m) => m.grupo_id === id).map((m) => m.user_id)
  const todosGastos = d.gastos.filter((g) => g.grupo_id === id)
  const todosPagos = d.pagos.filter((p) => p.grupo_id === id)
  const gastos = todosGastos.filter((g) => g.fecha.startsWith(mes))
  const pagos = todosPagos.filter((p) => p.fecha.startsWith(mes))
  const transf = liquidar(saldosNetos(gastos, pagos))
  // Meses con movimiento, para ver de un vistazo cuáles están listos y cuáles pendientes.
  const meses = [...new Set([...todosGastos, ...todosPagos].map((x) => x.fecha.slice(0, 7)))].sort()
  const pendiente = (m: string) =>
    liquidar(saldosNetos(todosGastos.filter((g) => g.fecha.startsWith(m)), todosPagos.filter((p) => p.fecha.startsWith(m)))).length > 0
  const nombre = (uid: string) => nombreDe(d.perfiles, uid, yo.id)

  return (
    <div className="contenido">
      <div className="cabeza">
        <Atras a={{ p: 'grupos' }} />
        <div className="crece">
          <h1 className="titulo">{grupo.nombre}</h1>
          <span className="sub">{miembros.map(nombre).join(', ')} · todos ven esto</span>
        </div>
      </div>
      <MensajeError texto={error ?? carga.error} />

      <AhorroJuntos grupo={grupo} miembros={miembros} nombre={nombre} />

      <div className="mes-nav">
        <button aria-label="Mes anterior" onClick={() => setMes(moverMes(mes, -1))}>‹</button>
        <strong>{nombreMes(mes)}</strong>
        <button aria-label="Mes siguiente" onClick={() => setMes(moverMes(mes, 1))}>›</button>
      </div>

      {meses.length > 0 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {meses.map((m) => {
            const listo = !pendiente(m)
            const actual = m === mes
            return (
              <button
                key={m}
                onClick={() => setMes(m)}
                aria-current={actual ? 'true' : undefined}
                style={{
                  minHeight: 44,
                  minWidth: 64,
                  borderRadius: 12,
                  border: `1px solid ${actual ? 'var(--tinta)' : listo ? 'var(--verde-claro)' : 'var(--debe-fondo)'}`,
                  background: actual ? 'var(--tinta)' : listo ? 'var(--verde-claro)' : 'var(--debe-fondo)',
                  color: actual ? 'var(--en-tinta)' : listo ? 'var(--verde)' : 'var(--debe)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '4px 10px',
                  cursor: 'pointer',
                  font: 'inherit',
                }}
              >
                <span style={{ fontSize: 13, fontWeight: 500 }}>{nombreMes(m, false).slice(0, 3)}</span>
                <span style={{ fontSize: 11 }}>{listo ? 'Listo' : 'Pendiente'}</span>
              </button>
            )
          })}
        </div>
      )}

      <div className="card pad">
        <span className="lbl">Saldo de {nombreMes(mes, false).toLowerCase()}</span>
        {transf.length === 0 && <span className="suave">{gastos.length ? 'Están al día este mes.' : 'No hay gastos este mes.'}</span>}
        {transf.map((t) => {
          const texto =
            t.de === yo.id ? (
              <>Le debés a {nombre(t.a)} <strong className="num debe">{colones(t.monto)}</strong></>
            ) : t.a === yo.id ? (
              <>{nombre(t.de)} te debe <strong className="num le-deben">{colones(t.monto)}</strong></>
            ) : (
              <>{nombre(t.de)} le debe a {nombre(t.a)} <strong className="num">{colones(t.monto)}</strong></>
            )
          return (
            <div key={`${t.de}-${t.a}`} style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ flex: 1, fontSize: 16 }}>{texto}</span>
              {pagando === `${t.de}-${t.a}` ? (
                <PedirMonto etiqueta="¿Cuánto se pagó?" inicial={t.monto} boton="Guardar" alCancelar={() => setPagando(null)} alListo={(n) => registrarPago(t, n)} />
              ) : (
                <button className="btn chico borde" onClick={() => setPagando(`${t.de}-${t.a}`)}>
                  {t.a === yo.id ? 'Ya me pagó' : 'Registrar pago'}
                </button>
              )}
            </div>
          )
        })}
      </div>

      <button className="btn verde btn-ancho" onClick={() => ir({ p: 'gasto', grupoId: id, volver: { p: 'grupo', id } })}>
        <Icono n="mas" t={18} /> Agregar gasto compartido
      </button>

      {gastos.length > 0 && (
        <div className="seccion">
          <div className="seccion-titulo">
            <span className="lbl">Gastos de {nombreMes(mes, false).toLowerCase()}</span>
            <span className="suave peq num">{colones(gastos.reduce((s, g) => s + g.monto, 0))}</span>
          </div>
          <div className="card">
            {gastos.map((g) => {
              const mia = g.partes.find((p) => p.user_id === yo.id)?.monto ?? 0
              return (
                <div className="fila" key={g.id}>
                  <div className={`av ${g.pagado_por === yo.id ? 'verde' : ''}`}>{inicial(nombre(g.pagado_por))}</div>
                  <div className="crece">
                    <span>{g.descripcion}</span>
                    <span className="suave peq">
                      {g.categoria} · {Number(g.fecha.slice(8))} {mesCorto(mes)} · pagó {nombre(g.pagado_por)} · {g.division === 'mitad' ? 'mitad y mitad' : g.division === 'partes' ? 'por partes' : 'solo de quien pagó'}
                    </span>
                  </div>
                  <div className="num" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2 }}>
                    <span style={{ fontWeight: 500 }}>{colones(g.monto)}</span>
                    {g.division !== 'solo' && <span className="peq suave">su parte {colones(mia)}</span>}
                  </div>
                  <BotonBorrar etiqueta={g.descripcion} pregunta="¿Borrar para todos?" alBorrar={() => hacer(() => datos.borrarGasto(id, g.id))} />
                </div>
              )
            })}
          </div>
        </div>
      )}

      {pagos.length > 0 && (
        <div className="seccion">
          <span className="lbl">Pagos de {nombreMes(mes, false).toLowerCase()}</span>
          <div className="card">
            {pagos.map((p) => (
              <div className="fila" key={p.id}>
                <div className="crece">
                  <span>{nombre(p.de)} → {nombre(p.a)}</span>
                  <span className="suave peq">{p.fecha}</span>
                </div>
                <span className="num">{colones(p.monto)}</span>
                <BotonBorrar etiqueta="este pago" alBorrar={() => hacer(() => datos.borrarPago(id, p.id))} />
              </div>
            ))}
          </div>
        </div>
      )}

      <Personas grupo={grupo} hacer={hacer} />

      <div className="seccion">
        <span className="lbl">Invitar</span>
        <form className="card" onSubmit={invitar}>
          <div className="form-fila" style={{ borderTop: 'none' }}>
            <input className="inp chico" type="email" placeholder="correo@ejemplo.com" value={correo} onChange={(e) => setCorreo(e.target.value)} aria-label="Correo de la persona a invitar" />
            <button className="btn chico">Invitar</button>
          </div>
          {grupo.invitados.length > 0 && <div className="suave peq" style={{ padding: '0 16px 12px' }}>Pendientes: {grupo.invitados.join(', ')}</div>}
        </form>
        {aviso && <div className="aviso">{aviso}</div>}
      </div>

      <BotonBorrar etiqueta="salir del grupo" texto="Salir de este grupo" pregunta="¿Salir? Ya no va a ver sus gastos." alBorrar={salir} />
    </div>
  )
}

// Gente del grupo sin cuenta todavía: se le pueden anotar gastos y después se une con su cuenta.
function Personas({ grupo, hacer }: { grupo: Grupo; hacer: (fn: () => Promise<unknown>) => Promise<void> }) {
  const [nombre, setNombre] = useState('')
  const personas = Object.entries(grupo.personas ?? {})
  const vinculados = new Set(Object.values(grupo.vinculos ?? {}))
  // Miembros con cuenta que todavía no están unidos a ninguna persona (posibles "es la misma").
  const libres = grupo.miembros.filter((uid) => uid !== grupo.creadoPor && !vinculados.has(uid))

  return (
    <div className="seccion">
      <span className="lbl">Personas sin cuenta</span>
      <div className="card">
        {personas.map(([pid, p]) => {
          const uid = grupo.vinculos?.[pid]
          return (
            <div className="fila" key={pid} style={{ flexWrap: 'wrap' }}>
              <div className="av">{inicial(p.nombre)}</div>
              <div className="crece">
                <span>{p.nombre}</span>
                <span className="suave peq">{uid ? `Ya entró con su cuenta (${grupo.nombres[uid] ?? 'unida'})` : 'Sin cuenta · los gastos quedan a su nombre'}</span>
              </div>
              {!uid && libres.length > 0 && (
                <select
                  className="inp chico"
                  style={{ flex: '0 1 170px' }}
                  value=""
                  aria-label={`Unir a ${p.nombre} con su cuenta`}
                  onChange={(e) => e.target.value && hacer(() => datos.vincularPersona(grupo.id, pid, e.target.value))}
                >
                  <option value="">Es la cuenta de…</option>
                  {libres.map((u) => (
                    <option key={u} value={u}>
                      {grupo.nombres[u] ?? 'Miembro'}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )
        })}
        <form
          className="form-fila"
          style={personas.length ? undefined : { borderTop: 'none' }}
          onSubmit={(e) => {
            e.preventDefault()
            if (!nombre.trim()) return
            hacer(() => datos.agregarPersona(grupo.id, nombre.trim()))
            setNombre('')
          }}
        >
          <input className="inp chico" placeholder="Nombre, ej.: Fabi" value={nombre} onChange={(e) => setNombre(e.target.value)} aria-label="Nombre de la persona sin cuenta" />
          <button className="btn chico">Agregar</button>
        </form>
      </div>
      {personas.length > 0 && <span className="suave peq">Cuando esa persona cree su cuenta e invite su correo, escoja "Es la cuenta de…" para unirla.</span>}
    </div>
  )
}
