import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './estilos.css'
import { aplicarTema, temaGuardado } from './temas'

// Los colores de esta persona antes de dibujar nada.
aplicarTema(temaGuardado())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
