import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './estilos.css'
import { aplicarModo, modoGuardado, ponerColorBarra } from './temas'

aplicarModo(modoGuardado())
window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', ponerColorBarra)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
