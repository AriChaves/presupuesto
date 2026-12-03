import { useState, type FormEvent } from 'react'
import { createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword, updateProfile } from 'firebase/auth'
import { auth, mensaje } from '../firebase'
import { Icono, MensajeError } from '../comun'

export function Entrar() {
  const [modo, setModo] = useState<'entrar' | 'crear'>('entrar')
  const [nombre, setNombre] = useState('')
  const [email, setEmail] = useState('')
  const [clave, setClave] = useState('')
  const [verClave, setVerClave] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)

  // Firebase manda un correo con un enlace para poner una contraseña nueva.
  async function olvide() {
    setError(null)
    setAviso(null)
    if (!email.trim()) return setError('Escriba su correo arriba y vuelva a tocar "Olvidé mi contraseña".')
    try {
      await sendPasswordResetEmail(auth, email.trim())
      setAviso(`Le mandamos un correo a ${email.trim()} con un enlace para poner una contraseña nueva. Revise también la carpeta de spam.`)
    } catch (e) {
      setError(mensaje(e))
    }
  }

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setEnviando(true)
    try {
      if (modo === 'entrar') {
        await signInWithEmailAndPassword(auth, email.trim(), clave)
      } else {
        sessionStorage.setItem('nombre-nuevo', nombre.trim())
        const r = await createUserWithEmailAndPassword(auth, email.trim(), clave)
        await updateProfile(r.user, { displayName: nombre.trim() })
      }
    } catch (e) {
      setError(mensaje(e))
      setEnviando(false)
    }
  }

  return (
    <div className="app">
      <form className="contenido" onSubmit={enviar} style={{ justifyContent: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, paddingBottom: 8 }}>
          <div aria-hidden="true" style={{ width: 72, height: 72, borderRadius: 22, background: 'var(--verde)', color: 'var(--en-tinta)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 34, fontWeight: 800 }}>₡</div>
          <h1 className="titulo" style={{ fontSize: 26 }}>Presupuesto</h1>
          <span className="suave" style={{ fontSize: 14, textAlign: 'center' }}>{modo === 'entrar' ? 'Su plata por quincena, en colones y dólares' : 'Crear cuenta nueva'}</span>
        </div>
        {modo === 'crear' && (
          <label className="campo">
            <span>Nombre</span>
            <input className="inp" value={nombre} onChange={(e) => setNombre(e.target.value)} required autoComplete="given-name" />
          </label>
        )}
        <label className="campo">
          <span>Correo</span>
          <input className="inp" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </label>
        <label className="campo">
          <span>Contraseña</span>
          <div style={{ position: 'relative' }}>
            <input
              className="inp"
              type={verClave ? 'text' : 'password'}
              value={clave}
              onChange={(e) => setClave(e.target.value)}
              required
              minLength={6}
              autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'}
              style={{ paddingRight: 52 }}
            />
            <button
              type="button"
              onClick={() => setVerClave(!verClave)}
              aria-label={verClave ? 'Ocultar contraseña' : 'Ver contraseña'}
              aria-pressed={verClave}
              style={{ position: 'absolute', right: 2, top: 2, bottom: 2, width: 48, border: 'none', background: 'none', color: 'var(--suave)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              <Icono n={verClave ? 'ojo-tachado' : 'ojo'} />
            </button>
          </div>
        </label>
        <MensajeError texto={error} />
        {aviso && <div className="aviso">{aviso}</div>}
        <button className="btn verde" disabled={enviando}>
          {modo === 'entrar' ? 'Entrar' : 'Crear cuenta'}
        </button>
        {modo === 'entrar' && (
          <button type="button" className="btn texto" onClick={olvide}>
            Olvidé mi contraseña
          </button>
        )}
        <div className="suave" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 4, fontSize: 14 }}>
          {modo === 'entrar' ? '¿Primera vez?' : '¿Ya tiene cuenta?'}
          <button type="button" className="btn texto" style={{ fontWeight: 700 }} onClick={() => (setModo(modo === 'entrar' ? 'crear' : 'entrar'), setError(null), setAviso(null))}>
            {modo === 'entrar' ? 'Crear cuenta' : 'Entrar'}
          </button>
        </div>
      </form>
    </div>
  )
}

