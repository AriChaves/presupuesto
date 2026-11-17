import { dinero, dolaresParaCambiar, nombreMes, type CuentaColones } from '../dinero'

// Cuántos dólares pasar a colones este mes para cubrir lo que se paga en colones.
export function AvisoCambio({ cuenta, tipo, mes, alAnotar }: { cuenta: CuentaColones; tipo: number | null; mes: string; alAnotar: () => void }) {
  const dolares = tipo ? dolaresParaCambiar(cuenta.faltan, tipo) : 0
  const nombre = nombreMes(mes, false).toLowerCase()
  if (cuenta.faltan <= 0) {
    return (
      <div className="card pad" style={{ gap: 4 }}>
        <span className="lbl">Cambiar a colones</span>
        <span>Los gastos en colones de {nombre} ya están cubiertos.</span>
      </div>
    )
  }
  return (
    <div className="card pad" style={{ gap: 10, background: 'var(--usd)', borderColor: 'var(--usd)', color: 'var(--usd-txt)' }}>
      <span className="lbl" style={{ color: 'var(--usd-sub)' }}>Cambiar a colones · {nombre}</span>
      {dolares > 0 ? (
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
          <span className="num" style={{ fontSize: 30, fontWeight: 800, letterSpacing: '-0.02em' }}>{dinero(dolares, 'USD')}</span>
          <span className="num">para tener {dinero(cuenta.faltan)}</span>
        </div>
      ) : (
        <span>
          Le faltan <strong className="num">{dinero(cuenta.faltan)}</strong>. Ponga en Cuentas el tipo de cambio de ARi para saber cuántos dólares son.
        </span>
      )}
      <div className="num peq" style={{ display: 'grid', gridTemplateColumns: '1fr auto', rowGap: 4, color: 'var(--usd-sub)' }}>
        <span>Gastos en colones del mes</span>
        <span style={{ textAlign: 'right' }}>{dinero(cuenta.gastos)}</span>
        <span>Ya tiene en colones</span>
        <span style={{ textAlign: 'right' }}>− {dinero(cuenta.hay)}</span>
        {tipo ? (
          <>
            <span>ARi le compra el dólar a</span>
            <span style={{ textAlign: 'right' }}>₡{tipo.toLocaleString('en-US', { maximumFractionDigits: 2 })}</span>
          </>
        ) : null}
      </div>
      <button className="btn verde" onClick={alAnotar}>
        Ya lo cambié: anotarlo
      </button>
    </div>
  )
}
