// Colores de la app. Cada persona elige los suyos; se guardan en su cuenta y en el celular
// (para que la app abra de una vez con sus colores).

export type Tema = {
  id: string
  nombre: string
  // Variables de estilos.css que cambia este tema.
  colores: Record<string, string>
}

const base = {
  '--blanco': '#FFFFFF',
}

export const TEMAS: Tema[] = [
  {
    id: 'lila-rosa',
    nombre: 'Lila y rosa',
    colores: {
      ...base,
      '--fondo': '#FBFAFF', '--tinta': '#211D30', '--suave': '#5E5A70', '--linea': '#E3DFF0', '--linea2': '#F2F0F8',
      '--verde': '#5B3FA8', '--verde-claro': '#ECE5FF', '--azul': '#5B3FA8', '--azul-claro': '#ECE5FF',
      '--debe': '#A3204F', '--debe-fondo': '#FFE0EC',
      '--usd': '#DCCEFF', '--usd-txt': '#3A2680', '--usd-sub': '#56449A',
      '--crc': '#FFD3E4', '--crc-txt': '#851C49', '--crc-sub': '#963A61',
    },
  },
  {
    id: 'lila-limon',
    nombre: 'Lila y limón',
    colores: {
      ...base,
      '--fondo': '#FBFAFF', '--tinta': '#211D30', '--suave': '#5E5A70', '--linea': '#E3DFF0', '--linea2': '#F2F0F8',
      '--verde': '#5038A8', '--verde-claro': '#ECE5FF', '--azul': '#5038A8', '--azul-claro': '#ECE5FF',
      '--debe': '#7A4A06', '--debe-fondo': '#FBF7C8',
      '--usd': '#DCCEFF', '--usd-txt': '#3A2680', '--usd-sub': '#56449A',
      '--crc': '#F8F29A', '--crc-txt': '#544C06', '--crc-sub': '#6A621E',
    },
  },
  {
    id: 'menta-durazno',
    nombre: 'Menta y durazno',
    colores: {
      ...base,
      '--fondo': '#FFFBF5', '--tinta': '#1D2420', '--suave': '#5A625D', '--linea': '#E6E2DA', '--linea2': '#F3EFE8',
      '--verde': '#11704A', '--verde-claro': '#D9F5E6', '--azul': '#11704A', '--azul-claro': '#D9F5E6',
      '--debe': '#A23E14', '--debe-fondo': '#FFE3D3',
      '--usd': '#BDF2D6', '--usd-txt': '#0F5236', '--usd-sub': '#2A6B4E',
      '--crc': '#FFD2B8', '--crc-txt': '#7A3212', '--crc-sub': '#8E4A26',
    },
  },
  {
    id: 'celeste-rosa',
    nombre: 'Celeste y rosa',
    colores: {
      ...base,
      '--fondo': '#FFF8FB', '--tinta': '#261E24', '--suave': '#655A62', '--linea': '#F0DEE6', '--linea2': '#F8EEF2',
      '--verde': '#B02560', '--verde-claro': '#FFE0EC', '--azul': '#12457A', '--azul-claro': '#DDEEFF',
      '--debe': '#A3204F', '--debe-fondo': '#FFE0EC',
      '--usd': '#C6E4FF', '--usd-txt': '#12457A', '--usd-sub': '#2E5F92',
      '--crc': '#FFCADF', '--crc-txt': '#851C49', '--crc-sub': '#963A61',
    },
  },
  {
    id: 'aqua-coral',
    nombre: 'Aqua y coral',
    colores: {
      ...base,
      '--fondo': '#F6FDFC', '--tinta': '#1B2423', '--suave': '#57615F', '--linea': '#D9ECE9', '--linea2': '#EDF7F5',
      '--verde': '#0E6A63', '--verde-claro': '#D3F5F0', '--azul': '#0E6A63', '--azul-claro': '#D3F5F0',
      '--debe': '#A3301F', '--debe-fondo': '#FFDDD8',
      '--usd': '#B2F0E8', '--usd-txt': '#0D554F', '--usd-sub': '#286E68',
      '--crc': '#FFC4BC', '--crc-txt': '#88241A', '--crc-sub': '#9A4036',
    },
  },
  {
    id: 'verde',
    nombre: 'Verde (el de antes)',
    colores: {
      ...base,
      '--fondo': '#F5F6F2', '--tinta': '#17201B', '--suave': '#5B645E', '--linea': '#E3E6DF', '--linea2': '#EEF0EB',
      '--verde': '#1F6F4A', '--verde-claro': '#E2EFE7', '--azul': '#2B4A8F', '--azul-claro': '#E3E8F5',
      '--debe': '#A84A12', '--debe-fondo': '#FBEDE4',
      '--usd': '#E2EFE7', '--usd-txt': '#1F6F4A', '--usd-sub': '#3D6B53',
      '--crc': '#FBEDE4', '--crc-txt': '#A84A12', '--crc-sub': '#8A5232',
    },
  },
]

export const TEMA_INICIAL = 'lila-rosa'
const CLAVE = 'tema'

export const temaDe = (id: string | null | undefined) => TEMAS.find((t) => t.id === id) ?? TEMAS.find((t) => t.id === TEMA_INICIAL)!

export function temaGuardado(): string {
  try {
    return localStorage.getItem(CLAVE) ?? TEMA_INICIAL
  } catch {
    return TEMA_INICIAL
  }
}

export function aplicarTema(id: string) {
  const t = temaDe(id)
  const raiz = document.documentElement
  for (const [k, v] of Object.entries(t.colores)) raiz.style.setProperty(k, v)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.colores['--fondo'])
  try {
    localStorage.setItem(CLAVE, t.id)
  } catch {
    // Sin almacenamiento: igual se ve, solo que al abrir vuelve al de la cuenta.
  }
}

// Cómo se ve Inicio: por quincena (paso a paso) o como billetera (lo que tiene hoy).
export type Forma = 'quincena' | 'billetera'
// Cada persona tiene la suya: se guarda en su cuenta y, en el celular, con su id
// (si dos personas usan el mismo celular, cada una ve la que eligió).
const claveForma = (uid: string) => `forma-${uid}`

export function formaGuardada(uid: string): Forma | null {
  try {
    const f = localStorage.getItem(claveForma(uid))
    return f === 'billetera' || f === 'quincena' ? f : null
  } catch {
    return null
  }
}

export function recordarForma(uid: string, f: Forma) {
  try {
    localStorage.setItem(claveForma(uid), f)
  } catch {
    // Sin almacenamiento: se usa la de la cuenta.
  }
}

// Modo claro, oscuro o el del celular. Se guarda en el celular; estilos.css tiene los colores.
export type ModoColor = 'claro' | 'oscuro' | 'celular'

export function modoGuardado(): ModoColor {
  try {
    const m = localStorage.getItem('modo')
    return m === 'claro' || m === 'oscuro' ? m : 'celular'
  } catch {
    return 'celular'
  }
}

export function aplicarModo(m: ModoColor) {
  const raiz = document.documentElement
  if (m === 'celular') raiz.removeAttribute('data-modo')
  else raiz.setAttribute('data-modo', m)
  try {
    localStorage.setItem('modo', m)
  } catch {
    // Sin almacenamiento: dura mientras la app esté abierta.
  }
  ponerColorBarra()
}

// La barra de arriba del navegador con el color del fondo.
export function ponerColorBarra() {
  const fondo = getComputedStyle(document.documentElement).getPropertyValue('--fondo').trim()
  if (fondo) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', fondo)
}
