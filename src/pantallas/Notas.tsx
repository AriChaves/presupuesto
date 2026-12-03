import { useState } from 'react'
import { listar } from '../datos'
import { Cargando, Icono, MensajeError, useCarga, useHacer, useSesion } from '../comun'
import { deshacerNota } from '../anotar'
import type { Nota } from '../tipos'

// Todas las notas, cada una con "→ dónde se guardó". Al tocar una se puede cambiar o deshacer.
export function Notas() {
  const { ir, abrirNota } = useSesion()
  const [error, setError] = useState<string | null>(null)
  const [abierta, setAbierta] = useState<string | null>(null)
  const carga = useCarga(async () => (await listar<Nota>('notas')).sort((a, b) => a.creadoEn - b.creadoEn), [])
  const hacer = useHacer(setError, carga.recargar)
  const notas = carga.datos

  return (
    <div className="contenido" style={{ gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <button className="atras" aria-label="Volver" onClick={() => ir({ p: 'ajustes' })}><Icono n="atras" /></button>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <h1 className="ttl" style={{ fontSize: 24 }}>Notas</h1>
          <span className="peq suave">Escriba como hable. Toque una nota para cambiarla.</span>
        </div>
      </div>
      <MensajeError texto={error ?? carga.error} />
      {!notas ? (
        <Cargando />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {notas.length === 0 && <span className="suave">Todavía no hay notas. Escriba una abajo, por ejemplo "bus 425".</span>}
          {notas.map((n) => (
            <div key={n.id} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <button className="burbuja-yo" style={{ border: 'none', cursor: 'pointer', textAlign: 'left', font: 'inherit', fontWeight: 600 }} aria-expanded={abierta === n.id} onClick={() => setAbierta(abierta === n.id ? null : n.id)}>
                {n.texto}
              </button>
              <span className="burbuja-ok" style={{ background: n.color, color: 'var(--tinta)', display: 'flex', gap: 8 }}>
                <strong>→ {n.donde}</strong>
                <span style={{ color: 'var(--tinta2)' }}>{n.detalle}</span>
              </span>
              {abierta === n.id && (
                <div style={{ display: 'flex', gap: 8, alignSelf: 'flex-end' }}>
                  <button className="btn chico borde" onClick={() => hacer(async () => (await deshacerNota(n), abrirNota(n.texto)))}>Cambiar</button>
                  <button className="btn chico" style={{ background: 'var(--debe)' }} onClick={() => hacer(() => deshacerNota(n))}>Deshacer</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      <button className="btn verde btn-ancho" onClick={() => abrirNota()}>+ Nota rápida</button>
    </div>
  )
}
