import { useState, type FormEvent } from 'react'
import { agregarPago, borrar, borrarGasto, borrarPago, cambiarGasto, leerTipoARi, listar, listarAportes, listarNotasGrupo, where } from '../datos'
import { BotonBorrar, Cargando, MensajeError, PedirMonto, cargarGrupos, useCarga, useHacer, useSesion } from '../comun'
import type { Renglon } from '../tipos'
import { colones, mesDe } from '../dinero'
import { cuentaCon, desdeUltimoAMano, fraseSaldo, movimientosCon } from '../deudas'
import { parejaDe } from '../anotar'

// Borra gastos o pagos del grupo, y lo que esos gastos habían puesto en su presupuesto.
async function borrarMovimientos(gid: string, ids: string[]) {
  const quitar = new Set(ids)
  const suyos = await listar<Renglon>('renglones', where('grupo_id', '==', gid))
  await Promise.all([
    ...ids.map((id) => borrarGasto(gid, id).catch(() => undefined)),
    ...ids.map((id) => borrarPago(gid, id).catch(() => undefined)),
    ...suyos.filter((r) => r.gasto_id && quitar.has(r.gasto_id)).map((r) => borrar('renglones', r.id)),
  ])
}

// Lo de los dos: el saldo con la pareja (se descuenta solo), los sobres compartidos y las notas como chat.
export function Juntos() {
  const { yo, ir, abrirNota } = useSesion()
  const [error, setError] = useState<string | null>(null)
  const [abonando, setAbonando] = useState(false)
  const [texto, setTexto] = useState('')
  const carga = useCarga(async () => {
    const d = await cargarGrupos()
    const grupo = d.grupos.find((g) => g.meta) ?? d.grupos[0] ?? null
    if (!grupo) return { d, grupo: null, notas: [], aportes: [], tipo: 0 }
    const [notas, aportes, tipoARi] = await Promise.all([listarNotasGrupo(grupo.id), listarAportes(grupo.id), leerTipoARi()])
    return { d, grupo, notas, aportes, tipo: tipoARi?.compra ?? 0 }
  }, [])
  const hacer = useHacer(setError, carga.recargar)
  const x = carga.datos

  if (!x) return <div className="contenido"><MensajeError texto={carga.error} />{!carga.error && <Cargando />}</div>
  if (!x.grupo) {
    return (
      <div className="contenido">
        <h1 className="ttl">Juntos</h1>
        <MensajeError texto={carga.error} />
        <div className="suave-caja">Para anotar gastos de los dos, cree un grupo con su pareja.</div>
        <button className="btn verde" onClick={() => ir({ p: 'grupos' })}>Crear grupo</button>
      </div>
    )
  }

  const grupo = x.grupo
  const otro = parejaDe(grupo, yo.id)
  const gastos = x.d.gastos.filter((g) => g.grupo_id === grupo.id)
  const pagos = x.d.pagos.filter((p) => p.grupo_id === grupo.id)
  const movs = otro ? movimientosCon(gastos, pagos, yo.id, otro.id) : []
  // La cuenta y la lista empiezan después de la última vez que quedaron a mano.
  const recientes = desdeUltimoAMano(movs)
  const cuenta = cuentaCon(recientes)
  const nombre = otro?.nombre ?? 'su pareja'
  const casa = x.aportes.reduce((s, a) => s + (a.moneda === 'USD' ? a.monto * x.tipo : a.monto), 0)
  const mes = mesDe(new Date())
  const gastadoMes = gastos.filter((g) => g.fecha.startsWith(mes) && g.tipo !== 'prestamo').reduce((s, g) => s + g.monto, 0)
  // Lo que anotó la otra persona y todavía no se ha confirmado desde este lado.
  const porConfirmar = gastos.filter((g) => g.tipo === 'prestamo' && g.estado === 'pendiente' && g.creadoPor && g.creadoPor !== yo.id)

  const pagar = (monto: number) => {
    if (!otro) return
    const de = cuenta.neto < 0 ? yo.id : otro.id
    const a = cuenta.neto < 0 ? otro.id : yo.id
    hacer(() => agregarPago(grupo.id, { de, a, monto, fecha: new Date().toLocaleDateString('en-CA'), nota: '' }))
  }

  function enviar(e: FormEvent) {
    e.preventDefault()
    abrirNota(texto, true)
    setTexto('')
  }

  return (
    <div className="contenido" style={{ gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <h1 className="ttl" style={{ fontSize: 26 }}>{yo.nombre} + {nombre}</h1>
        <div style={{ display: 'flex' }} aria-hidden="true">
          <span className="av" style={{ background: 'var(--tinta)', color: 'var(--en-tinta)' }}>{yo.nombre[0]}</span>
          <span className="av" style={{ background: 'var(--fabi)', color: 'var(--en-tinta)', marginLeft: -8, border: '2px solid var(--fondo)' }}>{nombre[0]}</span>
        </div>
      </div>
      <MensajeError texto={error ?? carga.error} />

      {porConfirmar.map((g) => {
        const meDebe = g.pagado_por === yo.id
        return (
          <div key={g.id} style={{ background: 'var(--tinta)', color: 'var(--en-tinta)', borderRadius: 18, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span className="peq" style={{ color: 'var(--en-tinta-suave)', fontWeight: 600 }}>{nombre} anotó</span>
            <span style={{ fontWeight: 600 }}>{meDebe ? `${nombre} te debe` : `Le debes a ${nombre}`} {colones(g.monto)}{g.motivo ? ` · ${g.motivo}` : ''}</span>
            <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
              <button className="btn chico" style={{ background: 'var(--chip)', color: 'var(--tinta)' }} onClick={() => hacer(() => cambiarGasto(grupo.id, g.id, { estado: 'ok' }))}>Está bien</button>
              <button className="btn chico" style={{ background: 'transparent', border: '1.5px solid var(--en-tinta-suave)', color: 'var(--en-tinta)' }} onClick={() => hacer(() => cambiarGasto(grupo.id, g.id, { estado: 'rechazada' }))}>No es así</button>
            </div>
          </div>
        )
      })}

      <div className="suave-caja" style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '14px 16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ fontWeight: 600 }}>Usted le debe a {nombre}</span><span className="monto menos-txt">{colones(cuenta.leDebo)}</span></div>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}><span style={{ fontWeight: 600 }}>{nombre} le debe a usted</span><span className="monto mas-txt">{colones(cuenta.meDebe)}</span></div>
        {cuenta.seDescuentan > 0 && (
          <div className="peq suave" style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
            <span style={{ flex: 1, borderTop: '2px dashed var(--linea)' }} />se descuentan {colones(cuenta.seDescuentan)}<span style={{ flex: 1, borderTop: '2px dashed var(--linea)' }} />
          </div>
        )}
        <div style={{ background: cuenta.neto < 0 ? 'var(--debe-fondo)' : 'var(--a-favor-fondo)', borderRadius: 16, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span className="peq" style={{ fontWeight: 600 }}>Queda</span>
          <span className="monto" style={{ fontSize: 24, lineHeight: 1.1, color: cuenta.neto < 0 ? 'var(--debe)' : 'var(--a-favor)' }}>
            {fraseSaldo(cuenta.neto, nombre)}{Math.abs(cuenta.neto) >= 0.5 ? ` ${colones(Math.abs(cuenta.neto))}` : ''}
          </span>
        </div>
        {Math.abs(cuenta.neto) >= 0.5 && otro && (
          abonando ? (
            <PedirMonto etiqueta="Cuánto se pagó" boton="Anotar pago" alCancelar={() => setAbonando(false)} alListo={(n) => (setAbonando(false), pagar(n))} />
          ) : (
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn verde" style={{ flex: 1 }} onClick={() => pagar(Math.abs(cuenta.neto))}>
                {cuenta.neto < 0 ? `Pagar ${colones(-cuenta.neto)}` : `Ya me pagó ${colones(cuenta.neto)}`}
              </button>
              <button className="btn borde" onClick={() => setAbonando(true)}>Abonar</button>
            </div>
          )
        )}
      </div>

      <div style={{ display: 'flex', gap: 8 }}>
        <button className="sobre" style={{ background: 'var(--s-casa)', flex: 1 }} onClick={() => ir({ p: 'casa', id: grupo.id })}>
          <div className="solapa" style={{ background: 'var(--s-casa-solapa)', height: 16 }} />
          <div className="cuerpo" style={{ paddingBottom: 8 }}>
            <span className="peq" style={{ color: 'var(--usd-txt)', fontWeight: 700 }}>Casa</span>
            <span className="monto" style={{ fontSize: 16 }}>{colones(casa)}</span>
          </div>
        </button>
        <button className="sobre" style={{ background: 'var(--s-transporte)', flex: 1 }} onClick={() => ir({ p: 'grupo', id: grupo.id })}>
          <div className="solapa" style={{ background: 'var(--s-transporte-solapa)', height: 16 }} />
          <div className="cuerpo" style={{ paddingBottom: 8 }}>
            <span className="peq" style={{ color: 'var(--a-favor)', fontWeight: 700 }}>Gastado juntos</span>
            <span className="monto" style={{ fontSize: 16 }}>{colones(gastadoMes)}</span>
          </div>
        </button>
      </div>

      {recientes.length > 0 && (
        <>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
            <h2 className="h">Cómo se fue descontando</h2>
            <BotonBorrar
              etiqueta="todos estos movimientos"
              texto="Borrar todo"
              pregunta={`¿Borrar ${recientes.length}? No se puede deshacer`}
              alBorrar={() => hacer(() => borrarMovimientos(grupo.id, recientes.map((m) => m.id)))}
            />
          </div>
          <div className="suave-caja" style={{ padding: '2px 14px' }}>
            {recientes.map((m) => (
              <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 0', borderBottom: '1px solid var(--linea2)', opacity: m.porRevisar ? 0.5 : 1 }}>
                <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, gap: 2 }}>
                  <span style={{ fontWeight: 600 }}>{m.para}</span>
                  <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}><span className="etiqueta">{m.porRevisar ? 'Por revisar' : m.tipo}</span><span className="peq suave">{m.fecha}</span></span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2 }}>
                  <span className={`monto ${m.valor > 0 ? 'mas-txt' : 'menos-txt'}`} style={{ fontSize: 15 }}>{m.valor > 0 ? '+' : '−'}{colones(Math.abs(m.valor))}</span>
                  <span className="peq suave">{Math.abs(m.queda) < 0.5 ? 'quedan a mano' : m.queda < 0 ? `queda: usted debe ${colones(-m.queda)}` : `queda: ${nombre} debe ${colones(m.queda)}`}</span>
                </div>
                <BotonBorrar etiqueta={m.para} alBorrar={() => hacer(() => borrarMovimientos(grupo.id, [m.id]))} />
              </div>
            ))}
          </div>
        </>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
        {x.notas.slice(-12).map((n) => (
          <div key={n.id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span className={n.autor === yo.id ? 'burbuja-yo' : 'burbuja-otro'}>{n.texto}</span>
            <span className="burbuja-ok" style={{ alignSelf: n.autor === yo.id ? 'flex-end' : 'flex-start' }}>{n.resumen}</span>
          </div>
        ))}
      </div>

      <div className="nota-fija">
        <form onSubmit={enviar}>
          <input value={texto} onChange={(e) => setTexto(e.target.value)} aria-label="Nota rápida para los dos" placeholder="Gasto de los dos: cena 12000" />
          <button className="boton-redondo" aria-label="Anotar">↑</button>
        </form>
      </div>
    </div>
  )
}
