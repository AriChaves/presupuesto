// Transporte por días: cada semana del mes tiene sus días (lunes a viernes dentro del mes) y en
// cada uno se marca si va, si ya fue (gastado) o si no fue (no cuenta). Lo que guarda por día
// (bus y uber) se multiplica por los días que cuentan.

export type EstadoDia = 'voy' | 'fui' | 'no'
export type PorDia = { bus: number; uber: number }
export type SemanaDias = { orden: number; monto: number; hecho: boolean; abonado?: number; porDia?: PorDia; dias?: Record<string, EstadoDia> }

const iso = (f: Date) => f.toLocaleDateString('en-CA')
const r2 = (n: number) => Math.round(n * 100) / 100

// Lunes a viernes de la semana n del mes (la semana 1 es la que tiene el día 1), solo los del mes.
export function diasDeSemana(mes: string, n: number): string[] {
  const [a, m] = mes.split('-').map(Number)
  const primero = new Date(a, m - 1, 1)
  const lunes = new Date(a, m - 1, 1 - ((primero.getDay() + 6) % 7) + (n - 1) * 7)
  const dias: string[] = []
  for (let i = 0; i < 5; i++) {
    const f = new Date(lunes.getFullYear(), lunes.getMonth(), lunes.getDate() + i)
    if (f.getMonth() === m - 1) dias.push(iso(f))
  }
  return dias
}

// Si todavía no marcó días: los primeros 4 días hábiles de la semana cuentan.
export function diasIniciales(mes: string, n: number, cuantos = 4): Record<string, EstadoDia> {
  return Object.fromEntries(diasDeSemana(mes, n).map((d, i) => [d, i < cuantos ? 'voy' : 'no']))
}

// Lo que queda guardado en el renglón de la semana a partir de los días.
export function totalesSemana(porDia: PorDia, dias: Record<string, EstadoDia>) {
  const cuentan = Object.values(dias).filter((e) => e !== 'no').length
  const fui = Object.values(dias).filter((e) => e === 'fui').length
  const dia = porDia.bus + porDia.uber
  return {
    bus: r2(porDia.bus * cuentan),
    uber: r2(porDia.uber * cuentan),
    monto: r2(dia * cuentan),
    abonado: r2(dia * fui),
    hecho: cuentan > 0 && fui === cuentan,
  }
}

// Cuánto de la semana cae antes de `corte` y cuánto después (por los días), y cuánto ya se gastó en cada parte.
export function partirSemana(s: SemanaDias, mes: string, corte: Date) {
  const dias = s.dias ?? diasIniciales(mes, s.orden)
  const cuentan = Object.entries(dias).filter(([, e]) => e !== 'no')
  const limite = iso(corte)
  if (cuentan.length === 0) return { antes: s.monto, despues: 0, gastadoAntes: gastado(s), gastadoDespues: 0 }
  const porDia = s.monto / cuentan.length
  const antesN = cuentan.filter(([d]) => d < limite)
  const antes = r2(porDia * antesN.length)
  // Lo gastado: por día si los marcó; si no, lo marcado de la semana se reparte igual que el monto.
  if (s.dias) {
    const g = (lista: [string, EstadoDia][]) => r2(porDia * lista.filter(([, e]) => e === 'fui').length)
    const gAntes = s.hecho ? antes : g(antesN)
    const gDespues = s.hecho ? r2(s.monto - antes) : g(cuentan.filter(([d]) => d >= limite))
    return { antes, despues: r2(s.monto - antes), gastadoAntes: gAntes, gastadoDespues: gDespues }
  }
  const total = gastado(s)
  const gAntes = Math.min(antes, total)
  return { antes, despues: r2(s.monto - antes), gastadoAntes: r2(gAntes), gastadoDespues: r2(total - gAntes) }
}

const gastado = (s: SemanaDias) => (s.hecho ? s.monto : Math.min(s.abonado ?? 0, s.monto))
