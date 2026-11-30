// Cuadrícula del mes para el calendario: semanas de lunes a domingo, con huecos antes del 1.

export function cuadricula(mes: string): (number | null)[] {
  const [a, m] = mes.split('-').map(Number)
  const dias = new Date(a, m, 0).getDate()
  // getDay: 0 domingo … 6 sábado. Con lunes primero, el lunes queda en 0.
  const antes = (new Date(a, m - 1, 1).getDay() + 6) % 7
  const celdas: (number | null)[] = [...Array(antes).fill(null), ...Array.from({ length: dias }, (_, i) => i + 1)]
  while (celdas.length % 7) celdas.push(null)
  return celdas
}

export const fechaTexto = (mes: string, dia: number) => `${mes}-${String(dia).padStart(2, '0')}`
