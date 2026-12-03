import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { agregar as agregarDoc, borrar, cambiar, cargarArrastre, leerDesdeMes, leerTipoARi, listar, marcarPuesto, misGrupos, where, yaPuesto } from '../datos'
import { AvisoCambio } from './Cambiar'
import { PlantillasSeccion } from './Cuentas'
import { BotonBorrar, Cargando, Check, Icono, MensajeError, PedirMonto, SelectMoneda, SelectQuincena, leerMonto, useCarga, useHacer, useSesion } from '../comun'
import { MONEDAS, SIMBOLO, colonesQueFaltan, contado, convertir, cuentaColones, faltaDe, dinero, fechaQuincena, textoFecha, dolaresParaCambiar, mesDe, mesPresupuesto, moverMes, nombreMes, resumenMes, sumarPorMoneda, textoMonedas, ultimoTipoDeCambio, type Moneda, type PorMoneda } from '../dinero'
import type { Cuenta, Plantilla, Renglon, Sobre, TipoRenglon } from '../tipos'
import { diasDeSemana, diasIniciales, totalesSemana, type EstadoDia } from '../pases'

const SECCIONES: { tipo: TipoRenglon; titulo: string; hecho: string }[] = [
  { tipo: 'entrada', titulo: 'Entradas', hecho: 'Recibido' },
  { tipo: 'fijo', titulo: 'Gastos fijos', hecho: 'Pagado' },
  { tipo: 'extra', titulo: 'Gastos extras', hecho: 'Pagado' },
  { tipo: 'transporte', titulo: 'Pases · transporte', hecho: 'Pagado' },
]

export function Presupuesto() {
  const { ir } = useSesion()
  const [mes, setMes] = useState(() => mesPresupuesto(new Date()))
  const [error, setError] = useState<string | null>(null)
  const [verPlantilla, setVerPlantilla] = useState(false)
  // Dólares que el aviso de "Cambiar a colones" pone en el formulario del cambio.
  const [anotar, setAnotar] = useState<{ dolares: number; vez: number } | null>(null)
  const carga = useCarga(async () => {
    await ponerFijosSolos(mes)
    const [renglones, cuentas, sobres, plantillas, arrastre, grupos, cambios, tipoARi] = await Promise.all([
      listar<Renglon>('renglones', where('mes', '==', mes)),
      listar<Cuenta>('cuentas'),
      listar<Sobre>('sobres'),
      listar<Plantilla>('plantillas'),
      cargarArrastre(mes),
      misGrupos(),
      listar<Renglon>('renglones', where('tipo', '==', 'cambio')),
      leerTipoARi(),
    ])
    return { renglones, cuentas, sobres, plantillas, arrastre, grupos: Object.fromEntries(grupos.map((g) => [g.id, g.nombre])), ultimoTipo: ultimoTipoDeCambio(cambios), tipoARi }
  }, [mes])
  const hacer = useHacer(setError, carga.recargar)

  const d = carga.datos
  // Como en el Excel: un renglón cuenta hasta que se marca (recibido o pagado). Cada moneda por aparte.
  const resumen = (m: Moneda) => resumenMes(d?.renglones ?? [], m, d?.arrastre[m] ?? 0)
  const hayDolares = Boolean(d && (d.renglones.some((r) => r.moneda === 'USD') || d.arrastre.USD !== 0))

  // Plantillas cuyo tipo (entradas o gastos fijos) todavía no tiene nada en este mes.
  const faltanPlantillas = d ? d.plantillas.filter((p) => p.tipo !== 'transporte' && !d.renglones.some((r) => r.tipo === p.tipo)) : []
  const tiposQueFaltan = [...new Set(faltanPlantillas.map((p) => (p.tipo === 'fijo' ? 'gastos fijos' : 'entradas')))].join(' y ')

  async function llenarDesdePlantillas() {
    if (!d) return
    const filas = faltanPlantillas.map((p, i) => ({
      mes,
      tipo: p.tipo,
      nombre: p.nombre,
      monto: p.monto,
      moneda: p.moneda ?? 'CRC',
      dia_vence: p.dia_vence,
      cuenta_id: p.cuenta_id,
      orden: i,
    }))
    await hacer(() => Promise.all(filas.map((f) => agregarDoc('renglones', { ...f, hecho: false, gasto_id: null }))))
  }

  return (
    <div className="contenido">
      <div className="cabeza">
        <div className="crece">
          <h1>Mi presupuesto</h1>
          <span className="sub" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <Icono n="candado" t={13} /> Privado · solo usted lo ve
          </span>
        </div>
      </div>

      <div className="mes-nav">
        <button aria-label="Mes anterior" onClick={() => setMes(moverMes(mes, -1))}>‹</button>
        <strong>{nombreMes(mes)}</strong>
        <button aria-label="Mes siguiente" onClick={() => setMes(moverMes(mes, 1))}>›</button>
      </div>

      <MensajeError texto={error ?? carga.error} />
      {!d ? (
        <Cargando />
      ) : (
        <>
          {(hayDolares ? MONEDAS : (['CRC'] as Moneda[])).map((m) => {
            const r = resumen(m)
            return (
              <div className="card num" key={m}>
                {hayDolares && <div className="lbl" style={{ padding: '12px 16px 0' }}>{m === 'CRC' ? 'En colones' : 'En dólares'}</div>}
                <div className="resumen3">
                  <div><span>Entradas</span><span>{dinero(r.entradas + Math.max(r.cambio, 0), m)}</span></div>
                  <div><span>Gasto</span><span>{dinero(r.gasto, m)}</span></div>
                  <div><span>Sobrante</span><span className={r.sobrante < 0 ? 'debe' : 'le-deben'}>{dinero(r.sobrante, m)}</span></div>
                </div>
                {r.cambio < 0 && (
                  <div className="suave peq" style={{ padding: '0 16px 12px', textAlign: 'center' }}>
                    Pasó a {m === 'USD' ? 'colones' : 'dólares'}: {dinero(r.cambio, m)}
                  </div>
                )}
              </div>
            )
          })}

          {(() => {
            // Con el tipo de ARi guardado en Cuentas; si no hay, el del último cambio.
            const tipo = d.tipoARi?.compra || d.ultimoTipo
            return (
              <AvisoCambio
                cuenta={cuentaColones(d.renglones, d.arrastre.CRC)}
                tipo={tipo}
                mes={mes}
                alAnotar={() => {
                  setAnotar({ dolares: tipo ? dolaresParaCambiar(colonesQueFaltan(d.renglones, d.arrastre.CRC), tipo) : 0, vez: Date.now() })
                  document.getElementById('anotar-cambio')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
                }}
              />
            )
          })()}

          {(faltanPlantillas.length > 0 || (d.renglones.length === 0 && d.plantillas.length === 0)) && (
            <div className="card pad">
              <span>{d.renglones.length === 0 ? 'Este mes está vacío.' : `Este mes todavía no tiene sus ${tiposQueFaltan}.`}</span>
              {faltanPlantillas.length > 0 ? (
                <button className="btn verde" onClick={llenarDesdePlantillas}>
                  Agregar mis {tiposQueFaltan} de cada mes
                </button>
              ) : (
                <span className="suave peq">
                  Tip: en <button className="btn texto" onClick={() => ir({ p: 'cuentas' })}>Cuentas y plantillas</button> guarde sus salarios y gastos fijos
                  para llenar cada mes con un toque.
                </span>
              )}
            </div>
          )}

          {SECCIONES.map((s) => (
            <Seccion
              key={s.tipo}
              tipo={s.tipo}
              titulo={s.titulo}
              hecho={s.hecho}
              renglones={d.renglones.filter((r) => r.tipo === s.tipo)}
              grupos={d.grupos}
              hacer={hacer}
              mes={mes}
              arrastre={s.tipo === 'entrada' ? d.arrastre : { CRC: 0, USD: 0 }}
              cambiado={s.tipo === 'entrada' ? sumarPorMoneda(d.renglones.filter((r) => r.tipo === 'cambio' && r.monto > 0)) : { CRC: 0, USD: 0 }}
              pie={
                s.tipo === 'entrada' && (
                  <Cambios
                    renglones={d.renglones.filter((r) => r.tipo === 'cambio')}
                    hacer={hacer}
                    mes={mes}
                    faltan={colonesQueFaltan(d.renglones, d.arrastre.CRC)}
                    ultimoTipo={d.tipoARi?.compra || d.ultimoTipo}
                    anotar={anotar}
                  />
                )
              }
            />
          ))}

          <div className="seccion">
            <button className="btn borde btn-ancho" onClick={() => setVerPlantilla(!verPlantilla)} aria-expanded={verPlantilla}>
              {verPlantilla ? 'Ocultar' : 'Editar'} mis gastos fijos y transporte de cada mes
            </button>
          </div>
          {verPlantilla && (
            <>
              <PlantillasSeccion tipo="fijo" titulo="Gastos fijos de cada mes" plantillas={d.plantillas} cuentas={d.cuentas} hacer={hacer} />
              <TransporteDeCadaSemana plantilla={d.plantillas.find((p) => p.tipo === 'transporte')} hacer={hacer} />
            </>
          )}

          <div className="seccion">
            <div className="seccion-titulo">
              <span className="lbl">Sobres por cuenta</span>
            </div>
            <div className="card">
              {d.cuentas.map((c) => {
                const sobres = d.sobres.filter((s) => s.cuenta_id === c.id)
                const total = sumarPorMoneda([...sobres, { monto: c.efectivo_suelto ?? 0, moneda: c.moneda }])
                return (
                  <div className="fila" key={c.id}>
                    <div className="av cuadro">{c.nombre.slice(0, 2).toUpperCase()}</div>
                    <div className="crece">
                      <span>{c.nombre}</span>
                      <span className="suave peq">
                        {sobres.length ? sobres.map((s) => `${s.nombre} ${dinero(s.monto, s.moneda)}`).join(' · ') : 'Sin sobres'}
                        {c.efectivo_suelto ? ` · suelto ${dinero(c.efectivo_suelto, c.moneda)}` : ''}
                      </span>
                    </div>
                    <strong className="num">{textoMonedas(total)}</strong>
                  </div>
                )
              })}
              {(() => {
                const ids = new Set(d.cuentas.map((c) => c.id))
                const sueltos = d.sobres.filter((s) => !s.cuenta_id || !ids.has(s.cuenta_id))
                if (sueltos.length === 0) return d.cuentas.length === 0 ? <div className="vacio">Todavía no tiene cuentas.</div> : null
                return (
                  <div className="fila">
                    <div className="av cuadro">?</div>
                    <div className="crece">
                      <span>Sin cuenta asignada</span>
                      <span className="suave peq">{sueltos.map((s) => `${s.nombre} ${dinero(s.monto, s.moneda)}`).join(' · ')}</span>
                    </div>
                    <strong className="num">{textoMonedas(sumarPorMoneda(sueltos))}</strong>
                  </div>
                )
              })()}
              <button className="agregar" onClick={() => ir({ p: 'cuentas' })}>
                Editar cuentas, sobres y plantillas
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

export type Hacer = (fn: () => Promise<unknown>) => Promise<void>

function Seccion(props: {
  tipo: TipoRenglon
  titulo: string
  hecho: string
  renglones: Renglon[]
  hacer: Hacer
  mes: string
  arrastre: PorMoneda
  grupos: Record<string, string>
  cambiado: PorMoneda
  pie?: ReactNode
}) {
  const { tipo, titulo, hecho, renglones, hacer, mes, arrastre, grupos, cambiado, pie } = props
  // Lo que viene de un grupo se ve en una sola línea por grupo.
  const sueltos = renglones.filter((r) => !r.grupo_id)
  const porGrupo = new Map<string, Renglon[]>()
  for (const r of renglones) if (r.grupo_id) porGrupo.set(r.grupo_id, [...(porGrupo.get(r.grupo_id) ?? []), r])
  const [nombre, setNombre] = useState('')
  const [monto, setMonto] = useState('')
  const [dia, setDia] = useState('')
  const [moneda, setMoneda] = useState<Moneda>('CRC')
  // Renglón al que se le está poniendo un abono.
  const [abonando, setAbonando] = useState<string | null>(null)
  const conArrastre = (t: PorMoneda) => ({ CRC: t.CRC + arrastre.CRC + cambiado.CRC, USD: t.USD + arrastre.USD + cambiado.USD })
  const total = conArrastre(sumarPorMoneda(renglones))
  const recibido = conArrastre(sumarPorMoneda(renglones.map((r) => ({ monto: contado(r), moneda: r.moneda }))))
  const igual = total.CRC === recibido.CRC && total.USD === recibido.USD

  async function agregar(e: FormEvent) {
    e.preventDefault()
    if (!nombre.trim()) return
    await hacer(() =>
      agregarDoc('renglones', {
        mes,
        tipo,
        nombre: nombre.trim(),
        monto: leerMonto(monto),
        moneda,
        dia_vence: dia ? Number(dia) : null,
        orden: renglones.length,
        hecho: false,
        cuenta_id: null,
        gasto_id: null,
      }),
    )
    setNombre('')
    setMonto('')
    setDia('')
  }

  return (
    <div className="seccion">
      <div className="seccion-titulo">
        <span className="lbl">{titulo}</span>
        <span className="suave peq num">{igual ? textoMonedas(total) : `${textoMonedas(recibido)} de ${textoMonedas(total)}`}</span>
      </div>
      {tipo === 'fijo' && <PorQuincena renglones={renglones} mes={mes} />}
      <div className="card">
        {MONEDAS.filter((m) => arrastre[m] !== 0).map((m) => (
          <div className="fila" key={m}>
            <div className="chk on" aria-hidden="true" style={{ cursor: 'default' }}>
              <span style={{ color: 'var(--en-tinta)', display: 'flex' }}>
                <Icono n="check" t={15} grosor={3} />
              </span>
            </div>
            <div className="crece">
              <span>{arrastre[m] > 0 ? 'Sobrante' : 'Faltante'} de {nombreMes(moverMes(mes, -1), false).toLowerCase()}{m === 'USD' ? ' en dólares' : ''}</span>
              <span className="chip">Automático · viene del mes anterior</span>
            </div>
            <strong className={`num ${arrastre[m] < 0 ? 'debe' : ''}`} style={{ paddingRight: 8 }}>{dinero(arrastre[m], m)}</strong>
          </div>
        ))}
        {[...porGrupo.entries()].map(([gid, lista]) => (
          <LineaGrupo key={gid} nombre={grupos[gid] ?? 'Grupo'} lista={lista} hecho={hecho} hacer={hacer} mes={mes} />
        ))}
        {tipo === 'transporte' ? (
          <Semanas renglones={sueltos} hacer={hacer} mes={mes} hecho={hecho} />
        ) : (
          <>
          {sueltos.map((r) => (
            <div className="fila" key={r.id} style={{ alignItems: 'flex-start' }}>
              <span style={{ paddingTop: 2 }}>
                <Check
                  on={r.hecho}
                  etiqueta={`${hecho}: ${r.nombre}`}
                  alCambiar={() => hacer(() => cambiar('renglones', r.id, { hecho: !r.hecho }))}
                />
              </span>
              <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 30 }}>
                  <span style={{ flex: 1, minWidth: 0, fontWeight: 500, overflowWrap: 'anywhere' }}>{r.nombre}</span>
                  {r.hecho && <span className="chip">{hecho}</span>}
                  {!r.hecho && tipo !== 'entrada' && (
                    <button className="btn texto" style={{ minHeight: 30, padding: '0 4px', fontSize: 13 }} onClick={() => setAbonando(abonando === r.id ? null : r.id)}>
                      Abonar
                    </button>
                  )}
                  <button className="btn peligro" style={{ minHeight: 30, padding: '0 4px' }} aria-label={`Borrar ${r.nombre}`} onClick={() => hacer(() => borrar('renglones', r.id))}>
                    <Icono n="basura" t={18} />
                  </button>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {tipo === 'fijo' ? (
                    <span style={{ flex: '1 1 auto', minWidth: 0 }}>
                      <SelectQuincena dia={r.dia_vence} etiqueta={r.nombre} mes={mes} alCambiar={(dia) => hacer(() => cambiar('renglones', r.id, { dia_vence: dia }))} />
                    </span>
                  ) : (
                    <span className="suave peq" style={{ flex: 1 }}>
                      {r.dia_vence ? `Vence el día ${r.dia_vence}` : ''}
                      {r.gasto_id ? 'Viene de un grupo' : ''}
                    </span>
                  )}
              <button
                className="btn chico borde"
                style={{ width: 36, padding: 0, flexShrink: 0 }}
                aria-label={`Moneda de ${r.nombre}: ${r.moneda === 'USD' ? 'dólares' : 'colones'}. Tocar para cambiar`}
                onClick={() => hacer(() => cambiar('renglones', r.id, { moneda: r.moneda === 'USD' ? 'CRC' : 'USD' }))}
              >
                {SIMBOLO[r.moneda ?? 'CRC']}
              </button>
              <input
                className="inp chico num"
                style={{ width: 112, flexShrink: 0, textAlign: 'right' }}
                key={r.monto}
                defaultValue={r.monto ? r.monto.toLocaleString('en-US') : ''}
                inputMode="decimal"
                aria-label={`Monto de ${r.nombre}`}
                onBlur={(e) => {
                  const n = leerMonto(e.target.value)
                  if (n !== r.monto) hacer(() => cambiar('renglones', r.id, { monto: n }))
                }}
              />
                </div>
                {(r.abonado ?? 0) > 0 && !r.hecho && (
                  <span className="peq num" style={{ color: 'var(--azul)' }}>
                    Abonado {dinero(contado(r), r.moneda)} · faltan <strong>{dinero(faltaDe(r), r.moneda)}</strong>{' '}
                    <button className="btn texto" style={{ minHeight: 28, padding: '0 4px', fontSize: 12 }} onClick={() => hacer(() => cambiar('renglones', r.id, { abonado: 0 }))}>
                      Quitar
                    </button>
                  </span>
                )}
                {abonando === r.id && (
                  <PedirMonto
                    etiqueta={`Cuánto abonó a ${r.nombre}`}
                    boton="Abonar"
                    alCancelar={() => setAbonando(null)}
                    alListo={(n) => {
                      setAbonando(null)
                      const abonado = Math.round(((r.abonado ?? 0) + n) * 100) / 100
                      // Si con este abono ya está completo, queda pagado.
                      hacer(() => cambiar('renglones', r.id, abonado >= r.monto ? { abonado, hecho: true } : { abonado }))
                    }}
                  />
                )}
              </div>
            </div>
          ))}
          <form className="form-fila" onSubmit={agregar} style={renglones.length ? undefined : { borderTop: 'none' }}>
            <input className="inp chico" placeholder="Nuevo…" value={nombre} onChange={(e) => setNombre(e.target.value)} aria-label="Nombre" />
            <SelectMoneda valor={moneda} alCambiar={setMoneda} />
            <input className="inp chico num" placeholder={SIMBOLO[moneda]} value={monto} onChange={(e) => setMonto(e.target.value)} inputMode="decimal" style={{ flex: '0 1 110px' }} aria-label="Monto" />
            {tipo === 'fijo' && (
              <input className="inp chico" placeholder="Día" value={dia} onChange={(e) => setDia(e.target.value.replace(/\D/g, '').slice(0, 2))} inputMode="numeric" style={{ flex: '0 1 64px' }} aria-label="Día que vence" />
            )}
            <button className="btn chico">Agregar</button>
          </form>
          </>
        )}
        {pie}
      </div>
    </div>
  )
}

// Pasar plata de dólares a colones (o al revés), dentro de Entradas: se pone el monto y al lado
// el tipo de cambio de ARi; lo que llega es una entrada en la otra moneda y sale de la primera.
export function Cambios(props: { renglones: Renglon[]; hacer: Hacer; mes: string; faltan: number; ultimoTipo: number | null; anotar: { dolares: number; vez: number } | null }) {
  const { renglones, hacer, mes, faltan, ultimoTipo, anotar } = props
  const [de, setDe] = useState<Moneda>('USD')
  const [sale, setSale] = useState('')
  const [tipoTexto, setTipoTexto] = useState(ultimoTipo ? String(ultimoTipo) : '')
  const tipo = leerMonto(tipoTexto)
  const a: Moneda = de === 'USD' ? 'CRC' : 'USD'
  const montoSale = leerMonto(sale)
  const recibe = convertir(montoSale, de, tipo)
  const sugerido = dolaresParaCambiar(faltan, tipo)
  // Al tocar "Ya lo cambié" en el aviso de arriba, el formulario queda con esos dólares.
  useEffect(() => {
    if (!anotar) return
    setDe('USD')
    if (anotar.dolares > 0) setSale(String(anotar.dolares))
  }, [anotar])
  const pares = new Map<string, Renglon[]>()
  for (const r of renglones) pares.set(r.cambio_id ?? r.id, [...(pares.get(r.cambio_id ?? r.id) ?? []), r])

  async function guardar(e: FormEvent) {
    e.preventDefault()
    if (montoSale <= 0 || recibe <= 0) return
    const cambio_id = crypto.randomUUID()
    const base = { mes, tipo: 'cambio', hecho: true, dia_vence: null, cuenta_id: null, gasto_id: null, orden: 0, cambio_id, creadoEn: Date.now() }
    await hacer(() =>
      Promise.all([
        agregarDoc('renglones', { ...base, nombre: `Cambio a ${a === 'CRC' ? 'colones' : 'dólares'}`, monto: -montoSale, moneda: de }),
        agregarDoc('renglones', { ...base, nombre: `Cambio de ${de === 'USD' ? 'dólares' : 'colones'}`, monto: recibe, moneda: a }),
      ]),
    )
    setSale('')
  }

  return (
    <>
      {[...pares.entries()].map(([id, par]) => {
        const salio = par.find((r) => r.monto < 0)
        const entro = par.find((r) => r.monto > 0)
        const usd = par.find((r) => r.moneda === 'USD')
        const crc = par.find((r) => (r.moneda ?? 'CRC') === 'CRC')
        const t = usd && crc && usd.monto !== 0 ? Math.abs(crc.monto / usd.monto) : 0
        return (
          <div className="fila" key={id}>
            <div className="chk on" aria-hidden="true" style={{ cursor: 'default' }}>
              <span style={{ color: 'var(--en-tinta)', display: 'flex' }}>
                <Icono n="check" t={15} grosor={3} />
              </span>
            </div>
            <div className="crece">
              <span>Cambio de {salio ? dinero(-salio.monto, salio.moneda) : '?'}</span>
              {t > 0 && <span className="suave peq num">a ₡{t.toLocaleString('en-US', { maximumFractionDigits: 2 })} por dólar</span>}
            </div>
            <strong className="num">{entro ? dinero(entro.monto, entro.moneda) : '?'}</strong>
            <BotonBorrar etiqueta="este cambio" alBorrar={() => hacer(() => Promise.all(par.map((r) => borrar('renglones', r.id))))} />
          </div>
        )
      })}
      <form
        id="anotar-cambio"
        onSubmit={guardar}
        style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: '12px 16px', borderTop: '1px solid var(--linea2)', background: faltan > 0 ? 'var(--verde-claro)' : undefined, borderRadius: '0 0 16px 16px' }}
      >
        <span style={{ fontWeight: 500 }}>Pasar dólares a colones</span>
        {faltan > 0 ? (
          <span className="peq">
            Para sus gastos en colones de {nombreMes(mes, false).toLowerCase()} le faltan <strong className="num">{dinero(faltan)}</strong>
            {sugerido > 0 && (
              <>
                {' '}· cambie unos{' '}
                <button type="button" className="btn texto num" style={{ padding: 0, minHeight: 0, fontWeight: 700 }} onClick={() => (setDe('USD'), setSale(String(sugerido)))}>
                  {dinero(sugerido, 'USD')}
                </button>
              </>
            )}
          </span>
        ) : (
          <span className="suave peq">Sus gastos en colones de {nombreMes(mes, false).toLowerCase()} ya están cubiertos.</span>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <SelectMoneda valor={de} alCambiar={setDe} />
          <input
            className="inp chico num"
            style={{ flex: '1 1 90px' }}
            inputMode="decimal"
            placeholder={SIMBOLO[de]}
            value={sale}
            onChange={(e) => setSale(e.target.value)}
            aria-label={`Cuánto cambió en ${de === 'USD' ? 'dólares' : 'colones'}`}
          />
          <span className="suave peq">a ₡</span>
          <input
            className="inp chico num"
            style={{ flex: '0 1 90px' }}
            inputMode="decimal"
            placeholder="515"
            value={tipoTexto}
            onChange={(e) => setTipoTexto(e.target.value)}
            aria-label="Tipo de cambio de ARi, colones por dólar"
          />
          <span className="suave peq">por dólar</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ flex: 1, fontSize: 16 }}>
            {recibe > 0 ? (
              <>
                Le llegan <strong className="num">{dinero(recibe, a)}</strong>
              </>
            ) : (
              <span className="suave peq">{ultimoTipo ? `El último tipo que usó fue ₡${ultimoTipo}.` : 'Ponga el tipo que le da ARi.'}</span>
            )}
          </span>
          <button className="btn chico verde" disabled={recibe <= 0}>
            Agregar cambio
          </button>
        </div>
      </form>
    </>
  )
}

// Su parte de los gastos de un grupo: una línea con el total, y el detalle al tocar "Ver".
export function LineaGrupo({ nombre, lista, hecho, hacer, mes }: { nombre: string; lista: Renglon[]; hecho: string; hacer: Hacer; mes: string }) {
  const [abierto, setAbierto] = useState(false)
  const todos = lista.every((r) => r.hecho)
  const dias = [...new Set(lista.filter((r) => !r.hecho && r.dia_vence).map((r) => r.dia_vence))]
  const pendientes = lista.filter((r) => !r.hecho).length
  return (
    <>
      <div className="fila" style={{ background: 'var(--azul-claro)' }}>
        <Check
          on={todos}
          etiqueta={`${hecho}: todo lo de ${nombre}`}
          alCambiar={() => hacer(() => Promise.all(lista.map((r) => cambiar('renglones', r.id, { hecho: !todos }))))}
        />
        <div className="crece">
          <span>
            {nombre} · {lista.length} {lista.length === 1 ? 'gasto' : 'gastos'}
          </span>
          <span className="suave peq">
            Su parte de lo compartido
            {pendientes > 0 && pendientes < lista.length ? ` · ${pendientes} sin pagar` : ''}
            {dias.length ? ` · se paga el ${dias.map((dia) => textoFecha(fechaQuincena(mes, dia!))).join(' y el ')}` : ''}
          </span>
        </div>
        <strong className="num">{textoMonedas(sumarPorMoneda(lista))}</strong>
        <button className="btn texto" onClick={() => setAbierto(!abierto)} aria-expanded={abierto}>
          {abierto ? 'Ocultar' : 'Ver'}
        </button>
      </div>
      {abierto &&
        lista.map((r) => (
          <div className="fila" key={r.id} style={{ paddingLeft: 32, minHeight: 44 }}>
            <Check on={r.hecho} etiqueta={`${hecho}: ${r.nombre}`} alCambiar={() => hacer(() => cambiar('renglones', r.id, { hecho: !r.hecho }))} />
            <span className="crece peq">{r.nombre}</span>
            <span className="num peq">{dinero(r.monto, r.moneda)}</span>
          </div>
        ))}
    </>
  )
}

// Cuánto falta pagar en cada quincena (lo que hay que sacar el 15 y el 30).
function PorQuincena({ renglones, mes }: { renglones: Renglon[]; mes: string }) {
  const pendientes = renglones.filter((r) => !r.hecho).map((r) => ({ ...r, monto: faltaDe(r) }))
  const de = (f: (r: Renglon) => boolean) => sumarPorMoneda(pendientes.filter(f))
  const q15 = de((r) => r.dia_vence !== null && r.dia_vence !== undefined && r.dia_vence <= 15)
  const q30 = de((r) => r.dia_vence !== null && r.dia_vence !== undefined && r.dia_vence > 15)
  const sin = de((r) => !r.dia_vence)
  const hay = (t: PorMoneda) => t.CRC !== 0 || t.USD !== 0
  if (!hay(q15) && !hay(q30) && !hay(sin)) return null
  return (
    <div className="num peq" style={{ display: 'flex', gap: 12, flexWrap: 'wrap', color: 'var(--azul)' }}>
      <span>Falta pagar:</span>
      {hay(q30) && <span>el {textoFecha(fechaQuincena(mes, 30))} · <strong>{textoMonedas(q30)}</strong></span>}
      {hay(q15) && <span>el {textoFecha(fechaQuincena(mes, 15))} · <strong>{textoMonedas(q15)}</strong></span>}
      {hay(sin) && <span className="suave">sin quincena · {textoMonedas(sin)}</span>}
    </div>
  )
}

// Transporte como en el Excel: una fila por semana con bus y Uber; el total se calcula solo.
export function Semanas({ renglones, hacer, mes, hecho }: { renglones: Renglon[]; hacer: Hacer; mes: string; hecho: string }) {
  const filas = renglones.map((r) => {
    const bus = r.bus ?? 0
    const uber = r.uber ?? r.monto - bus
    return { r, bus, uber }
  })
  const suma = (k: 'bus' | 'uber') => filas.reduce((s, f) => s + f[k], 0)
  const columnas = '26px 22px minmax(0, 1fr) minmax(0, 1fr) 68px 36px'
  const [ocupado, setOcupado] = useState(false)
  const [abierta, setAbierta] = useState<Renglon | null>(null)
  const numeros = renglones.map((r) => Number(r.nombre.match(/\d+/)?.[0]))
  const faltan = [1, 2, 3, 4, 5].filter((n) => !numeros.includes(n))

  function guardar(r: Renglon, bus: number, uber: number) {
    if (bus === (r.bus ?? 0) && uber === (r.uber ?? r.monto - (r.bus ?? 0))) return
    hacer(() => cambiar('renglones', r.id, { bus, uber, monto: bus + uber }))
  }

  // Mientras se agregan, el botón no hace nada: tocarlo varias veces no agrega semanas de más.
  async function agregarSemanas(ns: number[]) {
    if (ocupado || ns.length === 0) return
    setOcupado(true)
    await hacer(() => Promise.all(ns.map(nuevaSemana)))
    setOcupado(false)
  }

  function nuevaSemana(n: number) {
    return agregarDoc('renglones', { mes, tipo: 'transporte', nombre: `Semana ${n}`, bus: 0, uber: 0, monto: 0, moneda: 'CRC', hecho: false, dia_vence: null, cuenta_id: null, gasto_id: null, orden: n })
  }

  const celda = (r: Renglon, valor: number, campo: 'bus' | 'uber', otro: number) => (
    <input
      key={`${r.id}-${campo}-${valor}`}
      className="inp chico num"
      style={{ width: '100%', textAlign: 'right', padding: '0 6px' }}
      inputMode="decimal"
      defaultValue={valor ? valor.toLocaleString('en-US') : ''}
      placeholder="₡0"
      aria-label={`${campo === 'bus' ? 'Bus' : 'Uber'} de ${r.nombre}`}
      onBlur={(e) => {
        const n = leerMonto(e.target.value)
        guardar(r, campo === 'bus' ? n : otro, campo === 'uber' ? n : otro)
      }}
    />
  )

  return (
    <>
      {filas.length > 0 && (
        <div className="suave peq" style={{ display: 'grid', gridTemplateColumns: columnas, gap: 6, padding: '10px 16px 0', alignItems: 'center' }}>
          <span />
          <span>Sem.</span>
          <span style={{ textAlign: 'right' }}>Bus</span>
          <span style={{ textAlign: 'right' }}>Uber</span>
          <span style={{ textAlign: 'right' }}>Total</span>
          <span />
        </div>
      )}
      {filas.map(({ r, bus, uber }) => (
        <div key={r.id} style={{ display: 'grid', gridTemplateColumns: columnas, gap: 6, padding: '8px 16px', alignItems: 'center', borderBottom: '1px solid var(--linea2)' }}>
          <Check on={r.hecho} etiqueta={`${hecho}: ${r.nombre}`} alCambiar={() => hacer(() => cambiar('renglones', r.id, { hecho: !r.hecho }))} />
          <button style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: 0, minHeight: 44, color: 'var(--verde)' }} aria-label={`Días de ${r.nombre}`} onClick={() => setAbierta(r)}>
            <strong style={{ fontSize: 15, textDecoration: 'underline' }}>{r.nombre.match(/\d+/)?.[0] ?? r.nombre}</strong>
            {r.dias && <span style={{ fontSize: 10 }}>{Object.values(r.dias).filter((e) => e !== 'no').length}d</span>}
          </button>
          {celda(r, bus, 'bus', uber)}
          {celda(r, uber, 'uber', bus)}
          <strong className="num" style={{ textAlign: 'right', fontSize: 14 }}>{dinero(bus + uber)}</strong>
          <button className="btn peligro" style={{ padding: 0, minHeight: 44, minWidth: 36 }} aria-label={`Borrar ${r.nombre}`} onClick={() => hacer(() => borrar('renglones', r.id))}>
            <Icono n="basura" t={18} />
          </button>
        </div>
      ))}
      {filas.length > 0 && (
        <div className="num" style={{ display: 'grid', gridTemplateColumns: columnas, gap: 6, padding: '10px 16px', alignItems: 'center', fontSize: 14 }}>
          <span />
          <strong>Total</strong>
          <strong style={{ textAlign: 'right' }}>{dinero(suma('bus'))}</strong>
          <strong style={{ textAlign: 'right' }}>{dinero(suma('uber'))}</strong>
          <strong style={{ textAlign: 'right' }}>{dinero(suma('bus') + suma('uber'))}</strong>
          <span />
        </div>
      )}
      {filas.length > 0 && <span className="peq suave" style={{ display: 'block', padding: '0 16px 8px' }}>Toque el número de la semana para marcar día por día.</span>}
      {abierta && <VentanaDias r={abierta} mes={mes} hacer={hacer} alCerrar={() => setAbierta(null)} />}
      {/* Un mes tiene a lo sumo 5 semanas: solo se ofrecen las que faltan. */}
      {faltan.length > 0 && (
        <div className="form-fila" style={filas.length ? undefined : { borderTop: 'none' }}>
          {filas.length === 0 ? (
            <button className="btn chico verde" disabled={ocupado} onClick={() => agregarSemanas(faltan)}>
              Agregar las 5 semanas
            </button>
          ) : (
            <button className="btn chico" disabled={ocupado} onClick={() => agregarSemanas([faltan[0]])}>
              + Semana {faltan[0]}
            </button>
          )}
        </div>
      )}
    </>
  )
}

// Ventanita de una semana de transporte: lo de un día (bus y uber) y cada día marcado como
// "voy" (guardado), "fui" (gastado) o "no fui" (no cuenta: esa plata queda libre).
const DIAS_CORTOS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
function VentanaDias({ r, mes, hacer, alCerrar }: { r: Renglon; mes: string; hacer: Hacer; alCerrar: () => void }) {
  const n = r.orden || Number(r.nombre.match(/\d+/)?.[0]) || 1
  const inicio = r.dias ?? diasIniciales(mes, n)
  const cuentanAntes = Object.values(inicio).filter((e) => e !== 'no').length || 4
  const [bus, setBus] = useState(String(r.porDia?.bus ?? Math.round((r.bus ?? 0) / cuentanAntes)))
  const [uber, setUber] = useState(String(r.porDia?.uber ?? Math.round((r.uber ?? r.monto - (r.bus ?? 0)) / cuentanAntes)))
  // Días del mes de esta semana; si antes se marcó la semana entera, los días que cuentan quedan como "fui".
  const [dias, setDias] = useState<Record<string, EstadoDia>>(() =>
    Object.fromEntries(diasDeSemana(mes, n).map((d) => [d, inicio[d] === 'voy' && r.hecho && !r.dias ? 'fui' : inicio[d] ?? 'no'])),
  )
  const porDia = { bus: leerMonto(bus), uber: leerMonto(uber) }
  const t = totalesSemana(porDia, dias)
  const libre = r.monto - t.monto
  const fecha = (d: string) => {
    const f = new Date(`${d}T12:00`)
    return `${DIAS_CORTOS[f.getDay()]} ${f.getDate()}`
  }
  const opcion = (d: string, e: EstadoDia, texto: string) => (
    <button key={e} className={`seg${dias[d] === e ? ' on' : ''}`} style={{ minHeight: 40, padding: '0 8px' }} onClick={() => setDias({ ...dias, [d]: e })}>
      {texto}
    </button>
  )
  async function guardar() {
    await hacer(() => cambiar('renglones', r.id, { porDia, dias, ...t }))
    alCerrar()
  }
  return (
    <div className="capa" role="dialog" aria-modal="true" aria-label={`Días de ${r.nombre}`} onClick={(ev) => ev.target === ev.currentTarget && alCerrar()}>
      <div className="hoja">
        <h2 style={{ margin: 0 }}>{r.nombre}</h2>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <label className="campo"><span>Bus por día</span><input className="inp num" inputMode="decimal" value={bus} onChange={(e) => setBus(e.target.value)} /></label>
          <label className="campo"><span>Uber por día</span><input className="inp num" inputMode="decimal" value={uber} onChange={(e) => setUber(e.target.value)} /></label>
        </div>
        {Object.keys(dias).map((d) => (
          <div key={d} style={{ display: 'grid', gridTemplateColumns: '56px 1fr', gap: 8, alignItems: 'center' }}>
            <strong>{fecha(d)}</strong>
            <div className="segs" style={{ flexWrap: 'nowrap' }}>
              {opcion(d, 'voy', 'Voy')}
              {opcion(d, 'fui', 'Fui ✓')}
              {opcion(d, 'no', 'No fui')}
            </div>
          </div>
        ))}
        <div className="peq" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span>Gastado (fui): <strong className="num">{dinero(t.abonado)}</strong></span>
          <span>Guardado (voy): <strong className="num">{dinero(t.monto - t.abonado)}</strong></span>
          {libre > 0 && <span style={{ color: 'var(--verde)' }}>Le quedan libres <strong className="num">{dinero(libre)}</strong> de los días que no fue.</span>}
          {libre < 0 && <span className="suave">Aparta <strong className="num">{dinero(-libre)}</strong> más que antes.</span>}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn" style={{ flex: 1 }} onClick={alCerrar}>Cancelar</button>
          <button className="btn verde" style={{ flex: 2 }} onClick={guardar}>Guardar</button>
        </div>
      </div>
    </div>
  )
}

// Desde el mes en que empezó (noviembre), cada mes trae sus gastos fijos de la plantilla sin tocar nada.
// Solo una vez por mes: si después borra alguno, no vuelve a aparecer.
const poniendo = new Map<string, Promise<void>>()
export function ponerFijosSolos(mes: string): Promise<void> {
  // Si ya se está poniendo este mes (la pantalla cargó dos veces), espera esa misma vez.
  if (!poniendo.has(mes)) poniendo.set(mes, ponerFijos(mes).finally(() => poniendo.delete(mes)))
  return poniendo.get(mes)!
}

async function ponerFijos(mes: string) {
  const desde = (await leerDesdeMes()) ?? mesDe(new Date())
  if (mes < desde) return
  const [fijosListos, transporteListo] = await Promise.all([yaPuesto(mes, 'fijosPuestos'), yaPuesto(mes, 'transportePuesto')])
  if (fijosListos && transporteListo) return
  const [renglones, plantillas] = await Promise.all([listar<Renglon>('renglones', where('mes', '==', mes)), listar<Plantilla>('plantillas')])
  const base = { mes, hecho: false, gasto_id: null, cuenta_id: null }

  const fijos = plantillas.filter((p) => p.tipo === 'fijo')
  if (!fijosListos && fijos.length) {
    if (!renglones.some((r) => r.tipo === 'fijo')) {
      await Promise.all(
        fijos.map((p, i) =>
          agregarDoc('renglones', { ...base, tipo: 'fijo', nombre: p.nombre, monto: p.monto, moneda: p.moneda ?? 'CRC', dia_vence: p.dia_vence, cuenta_id: p.cuenta_id, orden: i }),
        ),
      )
    }
    await marcarPuesto(mes, 'fijosPuestos')
  }

  // Transporte: las 5 semanas con el bus y el uber de la plantilla.
  const semana = plantillas.find((p) => p.tipo === 'transporte')
  if (!transporteListo && semana) {
    if (!renglones.some((r) => r.tipo === 'transporte')) {
      const bus = semana.bus ?? 0
      const uber = semana.uber ?? 0
      await Promise.all(
        [1, 2, 3, 4, 5].map((n) =>
          agregarDoc('renglones', { ...base, tipo: 'transporte', nombre: `Semana ${n}`, bus, uber, monto: Math.round((bus + uber) * 100) / 100, moneda: 'CRC', dia_vence: null, orden: n }),
        ),
      )
    }
    await marcarPuesto(mes, 'transportePuesto')
  }
}

// Lo que se gasta normalmente cada semana en bus y uber; con esto se arman las semanas de cada mes.
export function TransporteDeCadaSemana({ plantilla, hacer }: { plantilla?: Plantilla; hacer: Hacer }) {
  const guardar = (campo: 'bus' | 'uber', valor: number) => {
    const bus = campo === 'bus' ? valor : plantilla?.bus ?? 0
    const uber = campo === 'uber' ? valor : plantilla?.uber ?? 0
    if (plantilla && bus === (plantilla.bus ?? 0) && uber === (plantilla.uber ?? 0)) return
    const datos = { bus, uber, monto: Math.round((bus + uber) * 100) / 100 }
    hacer(() =>
      plantilla
        ? cambiar('plantillas', plantilla.id, datos)
        : agregarDoc('plantillas', { ...datos, tipo: 'transporte', nombre: 'Transporte de cada semana', moneda: 'CRC', dia_vence: null, cuenta_id: null, orden: 99 }),
    )
  }
  const campo = (etiqueta: string, k: 'bus' | 'uber') => (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: '1 1 110px' }}>
      <span className="suave peq">{etiqueta}</span>
      <input
        key={`${k}-${plantilla?.[k] ?? 0}`}
        className="inp chico num"
        inputMode="decimal"
        placeholder="₡0"
        defaultValue={plantilla?.[k] ? plantilla[k]!.toLocaleString('en-US') : ''}
        onBlur={(e) => guardar(k, leerMonto(e.target.value))}
      />
    </label>
  )
  return (
    <div className="seccion">
      <span className="lbl">Transporte de cada semana</span>
      <div className="card pad">
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          {campo('Bus por semana', 'bus')}
          {campo('Uber por semana', 'uber')}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: '1 1 90px' }}>
            <span className="suave peq">Total por semana</span>
            <strong className="num" style={{ minHeight: 40, display: 'flex', alignItems: 'center' }}>{dinero((plantilla?.bus ?? 0) + (plantilla?.uber ?? 0))}</strong>
          </div>
        </div>
        <span className="suave peq">Cada mes nuevo trae las 5 semanas con estos montos; después cambia la semana que sea distinta.</span>
      </div>
    </div>
  )
}
