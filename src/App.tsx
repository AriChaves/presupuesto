import { useEffect, useState } from 'react'
import { onAuthStateChanged, signOut, type User } from 'firebase/auth'
import { auth, configurado } from './firebase'
import { aceptarInvitaciones, guardarPerfil, leerPerfil } from './datos'
import { Sesion, type Vista } from './comun'
import type { Perfil } from './tipos'
import { Entrar } from './pantallas/Entrar'
import { Sobres } from './pantallas/Sobres'
import { Calendario } from './pantallas/Calendario'
import { Casa } from './pantallas/Casa'
import { MisMetas, UnaMeta, NuevaMeta, Repartir } from './pantallas/Metas'
import { Juntos } from './pantallas/Juntos'
import { Deudas } from './pantallas/Deudas'
import { Notas } from './pantallas/Notas'
import { NotaRapida } from './pantallas/NotaRapida'
import { Mes } from './pantallas/Mes'
import { EditarRenglon } from './pantallas/EditarRenglon'
import { Ajustes, Plantillas } from './pantallas/Ajustes'
import { PantallaCambiar } from './pantallas/Cambiar'
import { Cuentas } from './pantallas/Cuentas'
import { Grupos, GrupoDetalle } from './pantallas/Grupos'
import { NuevoGasto } from './pantallas/NuevoGasto'
import { Pagos } from './pantallas/Pagos'

// Barra de abajo (diseno/DISENO.md): Sobres · Calendario · + · Juntos · Más.
const TABS: { p: Vista['p']; t: string }[] = [
  { p: 'inicio', t: 'Sobres' },
  { p: 'calendario', t: 'Calendario' },
  { p: 'juntos', t: 'Juntos' },
  { p: 'ajustes', t: 'Más' },
]

const TAB_DE: Partial<Record<Vista['p'], Vista['p']>> = {
  mes: 'inicio',
  renglon: 'inicio',
  cuentas: 'ajustes',
  plantillas: 'ajustes',
  cambiar: 'ajustes',
  deudas: 'ajustes',
  notas: 'ajustes',
  grupos: 'juntos',
  casa: 'juntos',
  pagos: 'ajustes',
  grupo: 'juntos',
  gasto: 'inicio',
  metas: 'inicio',
  meta: 'inicio',
  nuevaMeta: 'inicio',
  repartir: 'inicio',
}
// Pantallas que se ven solas, sin el menú de abajo.
const SIN_MENU: Vista['p'][] = ['renglon', 'gasto', 'cambiar', 'plantillas', 'cuentas', 'nuevaMeta', 'repartir']

export function App() {
  const [sesion, setSesion] = useState<User | null | undefined>(undefined)
  const [yo, setYo] = useState<Perfil | null>(null)
  const [vista, setVista] = useState<Vista>({ p: 'inicio' })
  // La nota rápida se abre encima de cualquier pantalla (barra de nota, botón + o Juntos).
  const [nota, setNota] = useState<{ texto: string; juntos: boolean; vez: number } | null>(null)

  useEffect(() => {
    if (!configurado) return
    return onAuthStateChanged(auth, setSesion)
  }, [])

  useEffect(() => {
    if (!sesion) {
      setYo(null)
      return
    }
    cargarPerfil(sesion).then((p) => {
      setYo(p)
    })
  }, [sesion])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [vista])

  if (!configurado) {
    return (
      <div className="app">
        <div className="contenido">
          <h1>Falta conectar Firebase</h1>
          <p className="suave">
            Copie <code>.env.example</code> como <code>.env.local</code>, ponga los datos de su proyecto de Firebase y vuelva a abrir la app.
          </p>
        </div>
      </div>
    )
  }
  if (sesion === undefined) return null
  if (!sesion) return <Entrar />
  if (!yo) return null

  const activo = TAB_DE[vista.p] ?? vista.p
  return (
    <Sesion.Provider value={{ yo, ir: setVista, salir: () => signOut(auth), abrirNota: (texto = '', juntos = false) => setNota({ texto, juntos, vez: Date.now() }) }}>
      <div className="app">
        {vista.p === 'inicio' && <Sobres key={nota ? 'n' : 's'} />}
        {vista.p === 'juntos' && <Juntos key={nota ? 'n' : 's'} />}
        {vista.p === 'deudas' && <Deudas />}
        {vista.p === 'calendario' && <Calendario />}
        {vista.p === 'casa' && <Casa id={vista.id} />}
        {vista.p === 'metas' && <MisMetas />}
        {vista.p === 'meta' && <UnaMeta id={vista.id} />}
        {vista.p === 'nuevaMeta' && <NuevaMeta />}
        {vista.p === 'repartir' && <Repartir />}
        {vista.p === 'notas' && <Notas key={nota ? 'n' : 's'} />}
        {vista.p === 'mes' && <Mes key={`${vista.mes}-${vista.pestana}`} mesInicial={vista.mes} pestanaInicial={vista.pestana} />}
        {vista.p === 'renglon' && <EditarRenglon mes={vista.mes} tipo={vista.tipo} id={vista.id} />}
        {vista.p === 'ajustes' && <Ajustes />}
        {vista.p === 'plantillas' && <Plantillas />}
        {vista.p === 'cambiar' && <PantallaCambiar mes={vista.mes} />}
        {vista.p === 'cuentas' && <Cuentas />}
        {vista.p === 'grupos' && <Grupos />}
        {vista.p === 'grupo' && <GrupoDetalle id={vista.id} />}
        {vista.p === 'gasto' && <NuevoGasto grupoId={vista.grupoId} volver={vista.volver} />}
        {vista.p === 'pagos' && <Pagos />}
        {!SIN_MENU.includes(vista.p) && (
          <div className="barra-abajo">
            <nav aria-label="Secciones">
              {TABS.slice(0, 2).map((x) => (
                <button key={x.p} className={`tab2 ${activo === x.p ? 'on' : ''}`} onClick={() => setVista({ p: x.p } as Vista)} aria-current={activo === x.p ? 'page' : undefined}>{x.t}</button>
              ))}
              <button className="mas-nota" aria-label="Nota rápida" onClick={() => setNota({ texto: '', juntos: false, vez: Date.now() })}>+</button>
              {TABS.slice(2).map((x) => (
                <button key={x.p} className={`tab2 ${activo === x.p ? 'on' : ''}`} onClick={() => setVista({ p: x.p } as Vista)} aria-current={activo === x.p ? 'page' : undefined}>{x.t}</button>
              ))}
            </nav>
          </div>
        )}
        {nota && <NotaRapida key={nota.vez} inicial={nota.texto} juntos={nota.juntos} alCerrar={() => setNota(null)} />}
      </div>
    </Sesion.Provider>
  )
}

// Lee (o crea) el perfil y se une a los grupos donde lo invitaron.
async function cargarPerfil(u: User): Promise<Perfil> {
  const email = u.email ?? ''
  let perfil = await leerPerfil(u.uid).catch(() => null)
  if (!perfil) {
    const nombre = sessionStorage.getItem('nombre-nuevo') || u.displayName || email.split('@')[0]
    perfil = { id: u.uid, nombre, email }
    await guardarPerfil(perfil).catch(() => undefined)
    sessionStorage.removeItem('nombre-nuevo')
  }
  await aceptarInvitaciones(perfil).catch(() => undefined)
  return perfil
}
