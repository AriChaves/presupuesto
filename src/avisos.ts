import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { dinero, textoFecha, type ProximoPago } from './dinero'

// Avisos de pagos en el celular, aunque la app esté cerrada: uno el día antes (7 p. m.)
// y otro el mismo día (8 a. m.). Cada vez que se abre Inicio se vuelven a programar con lo
// que todavía falta pagar, así lo que ya marcó no avisa.
const CLAVE = 'avisos-activados'

export const enCelular = () => Capacitor.isNativePlatform()

export function avisosActivados(): boolean {
  try {
    return localStorage.getItem(CLAVE) !== '0'
  } catch {
    return true
  }
}

export function activarAvisos(si: boolean) {
  try {
    localStorage.setItem(CLAVE, si ? '1' : '0')
  } catch {
    // Sin almacenamiento: quedan activados.
  }
}

const lista = (ps: ProximoPago[]) => ps.map((p) => (p.monto ? `${p.nombre} ${dinero(p.monto, p.moneda)}` : p.nombre)).join(', ')

export async function programarAvisos(pagos: ProximoPago[]) {
  if (!enCelular()) return avisarEnNavegador(pagos)
  const pendientes = await LocalNotifications.getPending()
  if (pendientes.notifications.length) await LocalNotifications.cancel({ notifications: pendientes.notifications.map((n) => ({ id: n.id })) })
  if (!avisosActivados()) return

  // Un aviso por fecha con todo lo que se paga ese día.
  const porFecha = new Map<string, ProximoPago[]>()
  for (const p of pagos) {
    const k = p.fecha.toDateString()
    porFecha.set(k, [...(porFecha.get(k) ?? []), p])
  }
  const ahora = Date.now()
  const avisos = [...porFecha.values()].flatMap((ps) => {
    const f = ps[0].fecha
    const id = f.getFullYear() * 10000 + (f.getMonth() + 1) * 100 + f.getDate()
    const antes = new Date(f.getFullYear(), f.getMonth(), f.getDate() - 1, 19, 0)
    const dia = new Date(f.getFullYear(), f.getMonth(), f.getDate(), 8, 0)
    return [
      { id: id * 10 + 1, at: antes, title: `Mañana ${textoFecha(f)} se paga`, body: lista(ps) },
      { id: id * 10 + 2, at: dia, title: 'Hoy se paga', body: lista(ps) },
    ].filter((a) => a.at.getTime() > ahora)
  })
  if (avisos.length === 0) return
  await LocalNotifications.schedule({
    notifications: avisos.map((a) => ({ id: a.id, title: a.title, body: a.body, schedule: { at: a.at, allowWhileIdle: true }, isExactNotification: false })),
  })
}

// En el navegador no hay avisos programados: sale uno al abrir la app si hay algo hoy o mañana.
function avisarEnNavegador(pagos: ProximoPago[]) {
  try {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted' || !avisosActivados()) return
    const hoy = new Date().toDateString()
    if (localStorage.getItem('ultimo-aviso') === hoy) return
    const urgentes = pagos.filter((p) => p.dias <= 1)
    if (urgentes.length === 0) return
    localStorage.setItem('ultimo-aviso', hoy)
    new Notification('Pagos pendientes', { body: lista(urgentes), icon: '/icon-192.png' })
  } catch {
    // Sin avisos en este navegador; la lista igual se ve en pantalla.
  }
}
