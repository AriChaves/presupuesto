// Lo que le sobra en la quincena de hoy, contando lo que le debe a la pareja (dinero.ts tiene la cuenta).
import { parejaDe } from './anotar'
import { cargarArrastre, gastosYPagos, leerTipoARi, listar, misGrupos, where } from './datos'
import { cuentaCon, desdeUltimoAMano, movimientosCon } from './deudas'
import { cuentaQuincena, mesPresupuesto, type Quincena } from './dinero'
import type { Renglon } from './tipos'

export type DeudaPareja = { debo: number; nombre: string }

// Lo que usted le debe hoy a la pareja del grupo (lo mismo que dice Juntos). 0 si quedan a mano o si le deben a usted.
export async function deudaConPareja(yo: string): Promise<DeudaPareja | null> {
  const grupos = await misGrupos()
  const grupo = grupos.find((g) => g.meta) ?? grupos[0] ?? null
  const otro = parejaDe(grupo, yo)
  if (!grupo || !otro) return null
  const { gastos, pagos } = await gastosYPagos(grupo.id)
  const cuenta = cuentaCon(desdeUltimoAMano(movimientosCon(gastos, pagos, yo, otro.id)))
  return { debo: Math.max(0, -cuenta.neto), nombre: otro.nombre }
}

export async function cargarQuincena(yo: string): Promise<Quincena> {
  const mes = mesPresupuesto(new Date())
  const [rs, arrastre, deuda, tipo] = await Promise.all([listar<Renglon>('renglones', where('mes', '==', mes)), cargarArrastre(mes), deudaConPareja(yo).catch(() => null), leerTipoARi().catch(() => null)])
  return cuentaQuincena(rs, arrastre, mes, new Date(), deuda?.debo ?? 0, tipo?.venta || tipo?.compra || 0)
}
