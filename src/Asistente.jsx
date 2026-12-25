import { useEffect, useRef, useState } from 'react'
import './asistente.css'
import { api, DEMO } from './api'
import { useSesion } from './ctx'
import { reducirFoto } from './foto'
import { Icon } from './ui'

const LS = 'capa3d_chat'
const LS_MOD = 'capa3d_modelo'
const MODELOS = [
  ['rapido', 'Rápido', 'Haiku 5.5 · respuestas al instante y casi gratis'],
  ['normal', 'Normal', 'Sonnet 5.6 · el equilibrio para el día a día'],
  ['experto', 'Experto', 'Opus 5.6 · el más listo, para lo difícil (cuesta el doble)'],
]
const leerModelo = () => { try { const v = localStorage.getItem(LS_MOD); return MODELOS.some(m => m[0] === v) ? v : 'normal' } catch { return 'normal' } }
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

const MAX_ADJ = 4, MAX_PDF = 4 * 1024 * 1024, MAX_TXT = 300 * 1024
const esTexto = f => f.type.startsWith('text/') || /\.(txt|csv|tsv|md|json|log)$/i.test(f.name || '')
const tipoDe = f => (f.type.startsWith('image/') ? 'imagen' : f.type === 'application/pdf' || /\.pdf$/i.test(f.name || '') ? 'pdf' : esTexto(f) ? 'texto' : null)
const leerPdf = file => new Promise((ok, mal) => {
  if (file.size > MAX_PDF) return mal(new Error('El PDF pesa más de 4 MB'))
  const r = new FileReader()
  r.onload = () => ok(String(r.result).replace(/^data:[^,]*,/, 'data:application/pdf;base64,'))
  r.onerror = () => mal(new Error('No se pudo leer el PDF'))
  r.readAsDataURL(file)
})

export default function Asistente() {
  const { clave } = useSesion()
  const [msgs, setMsgs0] = useState(() => leer(clave))
  const setMsgs = f => setMsgs0(m => { const n = typeof f === 'function' ? f(m) : f; guardar(clave, n); return n })
  const [texto, setTexto] = useState('')
  const [adj, setAdj] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [arrastre, setArrastre] = useState(false)
  const [modelo, setModelo0] = useState(leerModelo)
  const setModelo = m => { setModelo0(m); try { localStorage.setItem(LS_MOD, m) } catch {} }
  const fin = useRef(null), area = useRef(null), archivo = useRef(null)

  useEffect(() => { fin.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }) }, [msgs, busy])

  const nAdj = useRef(0)
  const agregar = async files => {
    setError('')
    for (const f of [...files]) {
      const tipo = tipoDe(f)
      if (!tipo) { setError(`«${f.name || 'Ese archivo'}» no se puede leer. Manda fotos, PDF o archivos de texto (.txt, .csv).`); continue }
      if (nAdj.current >= MAX_ADJ) { setError(`Máximo ${MAX_ADJ} archivos por mensaje`); break }
      nAdj.current++
      try {
        let nuevo
        if (tipo === 'pdf') nuevo = { tipo, nombre: f.name || 'documento.pdf', data: await leerPdf(f) }
        else if (tipo === 'texto') {
          if (f.size > MAX_TXT) throw new Error(`«${f.name}» pesa más de 300 KB`)
          nuevo = { tipo, nombre: f.name || 'texto.txt', data: await f.text() }
        } else nuevo = { tipo, data: await reducirFoto(f, 1280, 900000), mini: await reducirFoto(f, 160, 14000) }
        setAdj(a => [...a, nuevo])
      } catch (e) { nAdj.current--; setError(e.message) }
    }
  }
  // ⌘V / Ctrl V: capturas, imágenes copiadas de una página y archivos del Finder se adjuntan; el texto se pega normal.
  useEffect(() => {
    const f = e => {
      const cd = e.clipboardData
      const fs = [...(cd?.files || [])]
      if (!fs.length) return
      const txt = (cd.getData('text/plain') || '').trim()
      const soloNombres = !txt || txt.split(/\r?\n/).every(l => fs.some(x => x.name && l.trim().endsWith(x.name)))
      if (!soloNombres) return
      e.preventDefault(); agregar(fs)
    }
    document.addEventListener('paste', f)
    return () => document.removeEventListener('paste', f)
  }, [])

  const enviar = async (t = texto) => {
    const q = t.trim() || (adj.length ? (adj.some(a => a.tipo !== 'imagen') ? 'Revisa lo que te adjunto.' : '¿Qué ves en esta foto?') : '')
    if (!q || busy) return
    const a = adj
    const nuevo = [...msgs, { rol: 'yo', texto: q, adj: a.map(x => (x.tipo !== 'imagen' ? { tipo: x.tipo, nombre: x.nombre } : { tipo: 'imagen', mini: x.mini })) }]
    setMsgs(nuevo); setTexto(''); setError(''); setBusy(true); setAdj([]); nAdj.current = 0
    try {
      const r = await api.asistente(clave, nuevo.map(({ rol, texto, adj }) => ({ rol, texto, adj: adj?.length || 0 })), a.map(({ tipo, data, nombre }) => ({ tipo, data, nombre })), modelo)
      setMsgs(m => [...m, { rol: 'ia', texto: r.texto + (r.corte ? '\n\n(La respuesta quedó cortada.)' : '') }])
    } catch (e) {
      setError(e.message)
      setMsgs(m => m.slice(0, -1)); setTexto(t.trim()); setAdj(a); nAdj.current = a.length
    }
    setBusy(false)
    area.current?.focus()
  }
  const tecla = e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia('(hover: hover)').matches) { e.preventDefault(); enviar() } }
  const nueva = () => { if (!msgs.length || confirm('¿Borrar esta conversación y empezar otra?')) { setMsgs([]); setError(''); setAdj([]); nAdj.current = 0 } }
  const soltar = e => { e.preventDefault(); setArrastre(false); if (!busy && e.dataTransfer?.files?.length) agregar(e.dataTransfer.files) }

  return (
    <div className={`asis${arrastre ? ' arrastre' : ''}`} onDragOver={e => { if (e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); setArrastre(true) } }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setArrastre(false) }} onDrop={soltar}>
      <div className="enc">
        <div><h1>Asistente</h1><p className="sub">Pregúntale lo que sea: tus pedidos, cobros, filamento o dudas de impresión</p></div>
        {msgs.length > 0 && <button className="btn" onClick={nueva}><Icon n="mas" s={18} />Nueva conversación</button>}
      </div>
      <div className="asis-modelo">
        <div className="seg" role="radiogroup" aria-label="Modelo">
          {MODELOS.map(([k, t]) => <button key={k} role="radio" aria-checked={modelo === k} className={modelo === k ? 'on' : ''} disabled={busy} onClick={() => setModelo(k)}>{t}</button>)}
        </div>
        <span className="sub">{MODELOS.find(m => m[0] === modelo)[2]}</span>
      </div>

      <div className="asis-chat" aria-live="polite">
        {!msgs.length && (
          <div className="asis-vacio">
            <span className="asis-ico" aria-hidden="true"><Icon n="asistente" s={30} /></span>
            <p>Lee tus pedidos, clientes, pagos, cola y filamento para contestarte. También le puedes mandar fotos, PDF o archivos de texto con el clip o pegarlos con ⌘V / Ctrl V. Solo consulta, no cambia nada ni busca en internet.</p>
            <div className="asis-sug">{SUGERENCIAS.map(s => <button key={s} className="chip" onClick={() => enviar(s)}>{s}</button>)}</div>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`burbuja ${m.rol}`}>
            {m.rol === 'yo' ? <>
              {(m.adj?.length > 0 || m.foto) && (
                <div className="asis-adjs">
                  {m.foto && !m.adj && <span className="asis-adj"><Icon n="camara" s={16} />Foto</span>}
                  {m.adj?.map((x, j) => x.tipo !== 'imagen'
                    ? <span key={j} className="asis-adj"><Icon n="doc" s={16} />{x.nombre}</span>
                    : x.mini ? <img key={j} className="asis-mini" src={x.mini} alt={`Foto ${j + 1}`} /> : <span key={j} className="asis-adj"><Icon n="camara" s={16} />Foto</span>)}
                </div>
              )}
              <p>{m.texto}</p>
            </> : <Texto t={m.texto} />}
          </div>
        ))}
        {busy && <div className="burbuja ia pensando" aria-label="Pensando"><i /><i /><i /></div>}
        <div ref={fin} />
      </div>

      {error && <p className="asis-err" role="alert">{error}</p>}
      <form className="asis-caja" onSubmit={e => { e.preventDefault(); enviar() }}>
        {adj.length > 0 && (
          <div className="asis-prevs">
            {adj.map((x, i) => (
              <div key={i} className={`asis-prev${x.tipo !== 'imagen' ? ' pdf' : ''}`}>
                {x.tipo !== 'imagen' ? <span><Icon n="doc" s={22} /><small>{x.nombre}</small></span> : <img src={x.mini} alt={`Foto ${i + 1}`} />}
                <button type="button" className="icono" onClick={() => { nAdj.current--; setAdj(a => a.filter((_, j) => j !== i)) }} aria-label={`Quitar ${x.tipo !== 'imagen' ? x.nombre : `foto ${i + 1}`}`}><Icon n="x" s={18} /></button>
              </div>
            ))}
          </div>
        )}
        <div className="asis-fila">
          <button type="button" className="icono" onClick={() => archivo.current?.click()} aria-label="Adjuntar fotos, PDF o texto" disabled={busy || adj.length >= MAX_ADJ}><Icon n="clip" s={22} /></button>
          <input ref={archivo} type="file" accept="image/*,application/pdf,text/*,.txt,.csv,.tsv,.md,.json" multiple hidden onChange={e => { const f = [...(e.target.files || [])]; e.target.value = ''; if (f.length) agregar(f) }} />
          <textarea ref={area} rows={1} value={texto} onChange={e => setTexto(e.target.value)} onKeyDown={tecla} placeholder={adj.length ? 'Pregunta sobre lo que adjuntaste…' : 'Escribe tu pregunta…'} aria-label="Pregunta" maxLength={4000} />
          <button className="btn primario asis-env" disabled={busy || (!texto.trim() && !adj.length)} aria-label="Enviar"><Icon n="enviar" s={20} /></button>
        </div>
      </form>
      {arrastre && <div className="asis-soltar" aria-hidden="true"><Icon n="clip" s={30} />Suelta aquí tus fotos, PDF o archivos de texto</div>}
    </div>
  )
}
