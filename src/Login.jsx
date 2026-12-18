import { useState } from 'react'
import { motion } from 'framer-motion'
import { Marca } from './ui'

export default function Login({ onEntrar }) {
  const [c, setC] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [recordar, setRecordar] = useState(true)
  const enviar = async e => {
    e.preventDefault(); setBusy(true); setErr('')
    try { if (!(await onEntrar(c, recordar))) setErr('Clave incorrecta') } catch (x) { setErr(x.message) }
    setBusy(false)
  }
  return (
    <main className="login">
      <motion.form onSubmit={enviar} className="login-caja" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
        <Marca s={56} />
        <h1>capa <span>studio 3D</span></h1>
        <p className="sub">Pedidos y finanzas del taller</p>
        <input type="password" autoFocus autoComplete="current-password" placeholder="Clave" value={c} onChange={e => setC(e.target.value)} aria-label="Clave" aria-invalid={!!err} />
        <label className="recordar"><input type="checkbox" checked={recordar} onChange={e => setRecordar(e.target.checked)} />Recordar en este dispositivo</label>
        {err && <p className="error" role="alert">{err}</p>}
        <button className="btn primario" disabled={busy || !c}>{busy ? 'Entrando…' : 'Entrar'}</button>
      </motion.form>
    </main>
  )
}
