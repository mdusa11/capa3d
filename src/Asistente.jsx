import { useEffect, useRef, useState } from 'react'
import './asistente.css'
import { api, DEMO } from './api'
import { useSesion } from './ctx'
import { reducirFoto } from './foto'
import { Icon } from './ui'

const LS = 'capa3d_chat'
const SUGERENCIAS = ['¿Quién me debe y cuánto?', '¿Qué tengo que entregar esta semana?', '¿Cuánto filamento me queda de cada color?', 'La primera capa no se pega a la cama, ¿qué reviso?']
// Con sesión recordada la charla queda en el dispositivo; si no, solo en la pestaña. Al salir se borra (App › ss.set).
const almacen = clave => (clave?.startsWith('dev.') ? localStorage : sessionStorage)
const leer = clave => { try { const v = JSON.parse(almacen(clave).getItem(LS)); return Array.isArray(v) ? v : [] } catch { return [] } }
// Solo guarda si la sesión sigue abierta con esa misma clave (una respuesta que llega tras cerrar sesión no se escribe).
const vigente = clave => { try { return (DEMO && clave === 'demo') || (clave?.startsWith('dev.') ? localStorage.getItem('capa3d_sesion') : sessionStorage.getItem('capa3d_clave')) === clave } catch { return false } }
const guardar = (clave, m) => { try { if (vigente(clave)) almacen(clave).setItem(LS, JSON.stringify(m.slice(-60))) } catch {} }

// Markdown mínimo: párrafos, listas, **negritas** y `código`.
function enLinea(t) {
  return t.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((p, i) =>
    p.startsWith('**') && p.endsWith('**') && p.length > 4 ? <b key={i}>{p.slice(2, -2)}</b>
      : p.startsWith('`') && p.endsWith('`') && p.length > 2 ? <code key={i}>{p.slice(1, -1)}</code> : p)
}
function Texto({ t }) {
  const bloques = [], lineas = t.split('\n')
  let lista = null
  const cerrar = () => { if (lista) { bloques.push(lista.orden ? <ol key={bloques.length}>{lista.items}</ol> : <ul key={bloques.length}>{lista.items}</ul>); lista = null } }
  for (const l of lineas) {
    const m = l.match(/^\s*(?:([-*•])|(\d+)[.)])\s+(.*)$/)
    if (m) {
      const orden = !!m[2]
      if (lista && lista.orden !== orden) cerrar()
      if (!lista) lista = { orden, items: [] }
      lista.items.push(<li key={lista.items.length}>{enLinea(m[3])}</li>)
      continue
    }
    cerrar()
    const s = l.replace(/^#{1,6}\s+/, '')
    if (s.trim()) bloques.push(s !== l ? <p key={bloques.length}><b>{enLinea(s)}</b></p> : <p key={bloques.length}>{enLinea(s)}</p>)
  }
  cerrar()
  return bloques
}

export default function Asistente() {
  const { clave } = useSesion()
  const [msgs, setMsgs0] = useState(() => leer(clave))
  const setMsgs = f => setMsgs0(m => { const n = typeof f === 'function' ? f(m) : f; guardar(clave, n); return n })
  const [texto, setTexto] = useState('')
  const [foto, setFoto] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const fin = useRef(null), area = useRef(null), archivo = useRef(null)

  useEffect(() => { fin.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }) }, [msgs, busy])

  const usarFoto = async file => {
    try { setFoto(await reducirFoto(file, 1024, 700000)); setError('') } catch (e) { setError(e.message) }
  }
  useEffect(() => {
    const f = e => {
      const img = [...(e.clipboardData?.items || [])].find(i => i.kind === 'file' && i.type.startsWith('image/'))?.getAsFile()
      if (img) { e.preventDefault(); usarFoto(img) }
    }
    document.addEventListener('paste', f)
    return () => document.removeEventListener('paste', f)
  }, [])

  const enviar = async (t = texto) => {
    const q = t.trim()
    if (!q || busy) return
    const nuevo = [...msgs, { rol: 'yo', texto: q, foto: !!foto }]
    setMsgs(nuevo); setTexto(''); setError(''); setBusy(true)
    const f = foto
    setFoto(null)
    try {
      const r = await api.asistente(clave, nuevo.map(({ rol, texto }) => ({ rol, texto })), f)
      setMsgs(m => [...m, { rol: 'ia', texto: r.texto + (r.corte ? '\n\n(La respuesta quedó cortada.)' : '') }])
    } catch (e) {
      setError(e.message)
      setMsgs(m => m.slice(0, -1)); setTexto(q); if (f) setFoto(f)
    }
    setBusy(false)
    area.current?.focus()
  }
  const tecla = e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia('(hover: hover)').matches) { e.preventDefault(); enviar() } }
  const nueva = () => { if (!msgs.length || confirm('¿Borrar esta conversación y empezar otra?')) { setMsgs([]); setError(''); setFoto(null) } }

  return (
    <div className="asis">
      <div className="enc">
        <div><h1>Asistente</h1><p className="sub">Pregúntale lo que sea: tus pedidos, cobros, filamento o dudas de impresión</p></div>
        {msgs.length > 0 && <button className="btn" onClick={nueva}><Icon n="mas" s={18} />Nueva conversación</button>}
      </div>

      <div className="asis-chat" aria-live="polite">
        {!msgs.length && (
          <div className="asis-vacio">
            <span className="asis-ico" aria-hidden="true"><Icon n="asistente" s={30} /></span>
            <p>Lee tus pedidos, clientes, pagos, cola y filamento para contestarte. Solo consulta, no cambia nada ni busca en internet.</p>
            <div className="asis-sug">{SUGERENCIAS.map(s => <button key={s} className="chip" onClick={() => enviar(s)}>{s}</button>)}</div>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`burbuja ${m.rol}`}>
            {m.rol === 'yo' ? <>{m.foto && <span className="asis-adj"><Icon n="camara" s={16} />Foto</span>}<p>{m.texto}</p></> : <Texto t={m.texto} />}
          </div>
        ))}
        {busy && <div className="burbuja ia pensando" aria-label="Pensando"><i /><i /><i /></div>}
        <div ref={fin} />
      </div>

      {error && <p className="asis-err" role="alert">{error}</p>}
      <form className="asis-caja" onSubmit={e => { e.preventDefault(); enviar() }}>
        {foto && (
          <div className="asis-prev">
            <img src={foto} alt="Foto adjunta" />
            <button type="button" className="icono" onClick={() => setFoto(null)} aria-label="Quitar foto"><Icon n="x" s={18} /></button>
          </div>
        )}
        <div className="asis-fila">
          <button type="button" className="icono" onClick={() => archivo.current?.click()} aria-label="Adjuntar foto" disabled={busy}><Icon n="camara" s={22} /></button>
          <input ref={archivo} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) usarFoto(f) }} />
          <textarea ref={area} rows={1} value={texto} onChange={e => setTexto(e.target.value)} onKeyDown={tecla} placeholder="Escribe tu pregunta…" aria-label="Pregunta" maxLength={4000} />
          <button className="btn primario asis-env" disabled={busy || !texto.trim()} aria-label="Enviar"><Icon n="enviar" s={20} /></button>
        </div>
      </form>
    </div>
  )
}
