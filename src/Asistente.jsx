import { useEffect, useRef, useState } from 'react'
import './asistente.css'
import { api, DEMO } from './api'
import { useSesion } from './ctx'
import { reducirFoto } from './foto'
import { Icon } from './ui'

const LS = 'capa3d_chat'
const LS_MOD = 'capa3d_modelo'
const LS_ESF = 'capa3d_esfuerzo'
const MODELOS = [
  { k: 'rapido', t: 'Rápido', i: 'rayo', m: 'Haiku 5.5', d: 'Responde al instante y casi gratis', p: '$' },
  { k: 'normal', t: 'Normal', i: 'diamante', m: 'Sonnet 5.6', d: 'El equilibrio para el día a día', p: '$$' },
  { k: 'experto', t: 'Experto', i: 'corona', m: 'Opus 5.6', d: 'El más listo, para lo difícil', p: '$$$' },
]
const ESFUERZOS = [
  { k: 'bajo', t: 'Bajo', d: 'Contesta directo, sin pensarlo mucho' },
  { k: 'medio', t: 'Medio', d: 'Piensa lo necesario (recomendado)' },
  { k: 'alto', t: 'Alto', d: 'Revisa con más cuidado; tarda un poco más' },
  { k: 'maximo', t: 'Máximo', d: 'Lo piensa a fondo; más lento y gasta más' },
]
const leerLS = (k, lista, def) => { try { const v = localStorage.getItem(k); return lista.some(x => x.k === v) ? v : def } catch { return def } }
const guardarLS = (k, v) => { try { localStorage.setItem(k, v) } catch {} }

// Dólares por millón de tokens: entrada, salida, lectura de caché, escritura de caché (5 min).
const PRECIOS = {
  'claude-haiku-5-5': ['Haiku 5.5', 0.10, 0.50, 0.01, 0.125, 'rapido'],
  'claude-sonnet-5-6': ['Sonnet 5.6', 2, 10, 0.10, 2.5, 'normal'],
  'claude-opus-5-6': ['Opus 5.6', 4, 20, 0.20, 5, 'experto'],
}
const nombreModelo = id => PRECIOS[id]?.[0] || id
const tokens = u => u.entrada + u.salida + u.cache_lectura + u.cache_escritura
const costo = u => { const p = PRECIOS[u.modelo]; return p ? (u.entrada * p[1] + u.salida * p[2] + u.cache_lectura * p[3] + u.cache_escritura * p[4]) / 1e6 : null }
const num = n => Math.round(n).toLocaleString('es-MX')
const usd = n => (n == null ? '—' : `$${n < 0.01 ? n.toFixed(4) : n < 1 ? n.toFixed(3) : n.toFixed(2)}`)
const resumenUso = uso => uso.map(u => `${nombreModelo(u.modelo)} · ${num(tokens(u))} tokens · ${usd(costo(u))}`).join(' + ')

const corto = n => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : `${Math.round(n)}`)
const PERIODOS = [['hoy', 'Hoy'], ['mes', 'Mes'], ['total', 'Total']]
const sumar = lista => lista.reduce((s, f) => ({ preguntas: s.preguntas + f.preguntas, tokens: s.tokens + tokens(f), costo: s.costo + (costo(f) || 0) }), { preguntas: 0, tokens: 0, costo: 0 })

// Cierra un menú flotante al tocar fuera (salvo en su botón) o con Escape.
function usarCierre(ref, cerrar, boton) {
  useEffect(() => {
    const fuera = e => { if (!ref.current?.contains(e.target) && !e.target.closest?.(boton)) cerrar() }
    const esc = e => { if (e.key === 'Escape') cerrar() }
    document.addEventListener('pointerdown', fuera); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('pointerdown', fuera); document.removeEventListener('keydown', esc) }
  }, [])
}

function Gasto({ filas, error, ultimo, cerrar }) {
  const caja = useRef(null)
  const [periodo, setPeriodo] = useState('mes')
  usarCierre(caja, cerrar, '.asis-pie')
  const lista = (filas || []).filter(f => f.periodo === periodo).sort((a, b) => (costo(b) || 0) - (costo(a) || 0))
  const tot = sumar(lista)
  const max = Math.max(...lista.map(f => costo(f) || 0), 1e-9)
  return (
    <section className="asis-gasto" ref={caja} aria-label="Consumo">
      <div className="asis-gasto-enc">
        <p className="asis-ajustes-t">Consumo</p>
        <div className="seg" role="tablist" aria-label="Periodo">
          {PERIODOS.map(([k, t]) => <button key={k} type="button" role="tab" aria-selected={periodo === k} className={periodo === k ? 'on' : ''} onClick={() => setPeriodo(k)}>{t}</button>)}
        </div>
      </div>
      {error ? <p className="asis-err" role="alert">{error}</p> : !filas ? <p className="sub">Cargando…</p> : <>
        <div className="asis-gasto-tot"><b>{usd(tot.costo)}</b><span>{num(tot.preguntas)} pregunta{tot.preguntas === 1 ? '' : 's'} · {corto(tot.tokens)} tokens</span></div>
        {!lista.length ? <p className="sub">Sin preguntas en este periodo.</p> : (
          <ul className="asis-gasto-lista">
            {lista.map(f => {
              const c = PRECIOS[f.modelo]?.[5] || ''
              return (
                <li key={f.modelo} className={c}>
                  <span className="asis-gasto-mod"><i />{nombreModelo(f.modelo)}<small>{num(f.preguntas)} · {corto(tokens(f))}</small></span>
                  <b>{usd(costo(f))}</b>
                  <span className="asis-barra" aria-hidden="true"><i style={{ width: `${Math.max(3, ((costo(f) || 0) / max) * 100)}%` }} /></span>
                </li>
              )
            })}
          </ul>
        )}
      </>}
      {ultimo && <p className="asis-gasto-ult"><span>Última respuesta</span>{resumenUso(ultimo)}</p>}
      <p className="sub asis-gasto-nota">Costo aproximado con la tarifa de cada modelo. El cobro real está en platform.claude.com.</p>
    </section>
  )
}

const SUGERENCIAS = [
  { q: '¿Quién me debe y cuánto?', t: 'Cobros', i: 'finanzas' },
  { q: '¿Qué tengo que entregar esta semana?', t: 'Entregas', i: 'entregas' },
  { q: '¿Cuánto filamento me queda de cada color?', t: 'Filamento', i: 'filamento' },
  { q: 'La primera capa no se pega a la cama, ¿qué reviso?', t: 'Impresión', i: 'cola' },
  { q: 'Escríbeme un mensaje amable para recordarle un pago a un cliente', t: 'Mensajes', i: 'wa' },
  { q: 'Dame 5 ideas de productos para vender en San Valentín', t: 'Ideas', i: 'asistente' },
]
const FASES = ['Pensando…', 'Ordenando ideas…', 'Armando la respuesta…', 'Ya casi…']
const saludo = () => { const h = new Date().getHours(); return h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches' }

// Con sesión recordada la charla queda en el dispositivo; si no, solo en la pestaña. Al salir se borra (App › ss.set).
const almacen = clave => (clave?.startsWith('dev.') ? localStorage : sessionStorage)
const leer = clave => { try { const v = JSON.parse(almacen(clave).getItem(LS)); return Array.isArray(v) ? v : [] } catch { return [] } }
// Solo guarda si la sesión sigue abierta con esa misma clave (una respuesta que llega tras cerrar sesión no se escribe).
const vigente = clave => { try { return (DEMO && clave === 'demo') || (clave?.startsWith('dev.') ? localStorage.getItem('capa3d_sesion') : sessionStorage.getItem('capa3d_clave')) === clave } catch { return false } }
const guardar = (clave, m) => { try { if (vigente(clave)) almacen(clave).setItem(LS, JSON.stringify(m.slice(-60))) } catch {} }

// Markdown mínimo: párrafos, títulos, listas, tablas, **negritas** y `código`.
function enLinea(t) {
  return t.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((p, i) =>
    p.startsWith('**') && p.endsWith('**') && p.length > 4 ? <b key={i}>{p.slice(2, -2)}</b>
      : p.startsWith('`') && p.endsWith('`') && p.length > 2 ? <code key={i}>{p.slice(1, -1)}</code> : p)
}
const celdas = l => l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim())
function Texto({ t }) {
  const bloques = [], lineas = t.split('\n')
  let lista = null
  const cerrar = () => { if (lista) { bloques.push(lista.orden ? <ol key={bloques.length}>{lista.items}</ol> : <ul key={bloques.length}>{lista.items}</ul>); lista = null } }
  for (let i = 0; i < lineas.length; i++) {
    const l = lineas[i]
    if (/^\s*\|.*\|\s*$/.test(l) && /^\s*\|?[\s:|-]+\|?\s*$/.test(lineas[i + 1] || '') && lineas[i + 1].includes('-')) {
      cerrar()
      const cab = celdas(l), filas = []
      i += 2
      while (i < lineas.length && /^\s*\|.*\|\s*$/.test(lineas[i])) filas.push(celdas(lineas[i++]))
      i--
      bloques.push(
        <div className="asis-tabla" key={bloques.length}><table>
          <thead><tr>{cab.map((c, j) => <th key={j}>{enLinea(c)}</th>)}</tr></thead>
          <tbody>{filas.map((f, j) => <tr key={j}>{f.map((c, k) => <td key={k}>{enLinea(c)}</td>)}</tr>)}</tbody>
        </table></div>,
      )
      continue
    }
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
    if (s.trim()) bloques.push(s !== l ? <h3 key={bloques.length}>{enLinea(s)}</h3> : <p key={bloques.length}>{enLinea(s)}</p>)
  }
  cerrar()
  return bloques
}

const reducido = () => matchMedia('(prefers-reduced-motion: reduce)').matches
// Muestra la respuesta nueva como si se fuera escribiendo; un toque la completa.
function Escribe({ t, alTerminar }) {
  const [n, setN] = useState(() => (reducido() ? t.length : 0))
  useEffect(() => {
    if (n >= t.length) { alTerminar(); return }
    const dur = Math.min(1800, Math.max(450, t.length * 7))
    const t0 = performance.now() - (n / t.length) * dur
    let id
    const paso = ahora => {
      const k = Math.min(t.length, Math.ceil(((ahora - t0) / dur) * t.length))
      setN(k)
      if (k < t.length) id = requestAnimationFrame(paso)
    }
    id = requestAnimationFrame(paso)
    return () => cancelAnimationFrame(id)
  }, [n >= t.length])
  return <div onClick={() => setN(t.length)}><Texto t={t.slice(0, n)} />{n < t.length && <span className="asis-cursor" aria-hidden="true" />}</div>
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

function Ajustes({ modelo, setModelo, esfuerzo, setEsfuerzo, cerrar }) {
  const caja = useRef(null)
  usarCierre(caja, cerrar, '.asis-elegir')
  return (
    <div className="asis-ajustes" ref={caja}>
      <p className="asis-ajustes-t">Modelo</p>
      <div className="asis-modelos" role="radiogroup" aria-label="Modelo">
        {MODELOS.map(m => (
          <button key={m.k} type="button" role="radio" aria-checked={modelo === m.k} aria-label={m.t} className={`asis-modelo-op ${m.k}${modelo === m.k ? ' on' : ''}`} onClick={() => setModelo(m.k)}>
            <span className="asis-modelo-ico"><Icon n={m.i} s={18} /></span>
            <span className="asis-modelo-tx"><b>{m.t}</b><small>{m.m} · {m.d}</small></span>
            <span className="asis-precio" title="Costo relativo">{m.p}</span>
          </button>
        ))}
      </div>
      <p className="asis-ajustes-t">Esfuerzo</p>
      <div className="seg asis-esf" role="radiogroup" aria-label="Esfuerzo">
        {ESFUERZOS.map(e => <button key={e.k} type="button" role="radio" aria-checked={esfuerzo === e.k} className={esfuerzo === e.k ? 'on' : ''} onClick={() => setEsfuerzo(e.k)}>{e.t}</button>)}
      </div>
      <p className="sub asis-esf-d">{ESFUERZOS.find(e => e.k === esfuerzo).d}</p>
    </div>
  )
}

export default function Asistente() {
  const { clave } = useSesion()
  const [msgs, setMsgs0] = useState(() => leer(clave))
  const setMsgs = f => setMsgs0(m => { const n = typeof f === 'function' ? f(m) : f; guardar(clave, n); return n })
  const [texto, setTexto] = useState('')
  const [adj, setAdj] = useState([])
  const [busy, setBusy] = useState(false)
  const [fase, setFase] = useState(0)
  const [error, setError] = useState('')
  const [arrastre, setArrastre] = useState(false)
  const [modelo, setModelo0] = useState(() => leerLS(LS_MOD, MODELOS, 'rapido'))
  const [esfuerzo, setEsfuerzo0] = useState(() => leerLS(LS_ESF, ESFUERZOS, 'medio'))
  const [verAjustes, setVerAjustes] = useState(false)
  const [verGasto, setVerGasto] = useState(false)
  const [filas, setFilas] = useState(null)
  const [errGasto, setErrGasto] = useState('')
  const [aviso, setAviso] = useState('')
  const [copiado, setCopiado] = useState(-1)
  const [abajo, setAbajo] = useState(true)
  const [escribiendo, setEscribiendo] = useState(-1)
  const fin = useRef(null), area = useRef(null), archivo = useRef(null), corte = useRef(null), avisoT = useRef(0)
  const m0 = MODELOS.find(m => m.k === modelo), e0 = ESFUERZOS.find(e => e.k === esfuerzo)

  const avisar = t => { setAviso(t); clearTimeout(avisoT.current); avisoT.current = setTimeout(() => setAviso(''), 2600) }
  const setModelo = k => { setModelo0(k); guardarLS(LS_MOD, k); const m = MODELOS.find(x => x.k === k); avisar(`Ahora contesta ${m.m}: ${m.d.toLowerCase()}`) }
  const setEsfuerzo = k => { setEsfuerzo0(k); guardarLS(LS_ESF, k) }

  const nIa = msgs.filter(m => m.rol === 'ia').length
  useEffect(() => {
    let vivo = true
    const falla = () => vivo && setErrGasto('No se pudo leer el consumo.')
    api.consumo(clave).then(r => { if (!vivo) return; if (r?.error) falla(); else { setFilas(r.filas || []); setErrGasto('') } }, falla)
    return () => { vivo = false }
  }, [clave, nIa])
  const mes = filas && sumar(filas.filter(f => f.periodo === 'mes'))
  const ultimo = [...msgs].reverse().find(m => m.rol === 'ia')?.uso

  // El chat crece en la página; la caja es sticky al final, así que bajar al máximo deja el último mensaje justo encima.
  const irAbajo = suave => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: suave && !reducido() ? 'smooth' : 'auto' })
  const abajoR = useRef(true), chat = useRef(null)
  useEffect(() => { if (msgs.length || busy) irAbajo(true) }, [msgs.length, busy])
  // Mientras se escribe la respuesta, la sigue si estabas abajo.
  useEffect(() => {
    const o = new ResizeObserver(() => { if (abajoR.current && msgs.length) irAbajo(false) })
    if (chat.current) o.observe(chat.current)
    return () => o.disconnect()
  }, [msgs.length])
  useEffect(() => {
    const o = new IntersectionObserver(([e]) => { abajoR.current = e.isIntersecting; setAbajo(e.isIntersecting) }, { rootMargin: '0px 0px -120px 0px' })
    if (fin.current) o.observe(fin.current)
    return () => o.disconnect()
  }, [])
  useEffect(() => {
    if (!busy) return
    setFase(0)
    const id = setInterval(() => setFase(f => Math.min(f + 1, FASES.length - 1)), 2400)
    return () => clearInterval(id)
  }, [busy])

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

  // Manda la conversación (que termina en una pregunta mía) y agrega la respuesta.
  const pedir = async (conv, a, alFallar) => {
    setError(''); setBusy(true); setVerAjustes(false); setVerGasto(false)
    const ctl = new AbortController(); corte.current = ctl
    try {
      const r = await api.asistente(clave, conv.map(({ rol, texto, adj }) => ({ rol, texto, adj: adj?.length || 0 })), a.map(({ tipo, data, nombre }) => ({ tipo, data, nombre })), modelo, esfuerzo, ctl.signal)
      if (ctl.signal.aborted) throw Object.assign(new Error(''), { name: 'AbortError' })
      setMsgs(m => { setEscribiendo(m.length); return [...m, { rol: 'ia', texto: r.texto + (r.corte ? '\n\n(La respuesta quedó cortada.)' : ''), uso: Array.isArray(r.uso) && r.uso.length ? r.uso : undefined, esf: esfuerzo }] })
    } catch (e) {
      if (e?.name !== 'AbortError') setError(e.message)
      alFallar()
    }
    corte.current = null
    setBusy(false)
    area.current?.focus()
  }
  const enviar = (t = texto) => {
    const q = t.trim() || (adj.length ? (adj.some(a => a.tipo !== 'imagen') ? 'Revisa lo que te adjunto.' : '¿Qué ves en esta foto?') : '')
    if (!q || busy) return
    const a = adj
    const nuevo = [...msgs, { rol: 'yo', texto: q, adj: a.map(x => (x.tipo !== 'imagen' ? { tipo: x.tipo, nombre: x.nombre } : { tipo: 'imagen', mini: x.mini })) }]
    setMsgs(nuevo); setTexto(''); setAdj([]); nAdj.current = 0
    pedir(nuevo, a, () => { setMsgs(m => m.slice(0, -1)); setTexto(t.trim()); setAdj(a); nAdj.current = a.length })
  }
  const otraVez = () => {
    if (busy) return
    const previo = msgs[msgs.length - 1]
    const conv = msgs.slice(0, -1)
    setMsgs(conv)
    pedir(conv, [], () => setMsgs(m => [...m, previo]))
  }
  const detener = () => corte.current?.abort()
  const copiar = async (i, t) => { try { await navigator.clipboard.writeText(t); setCopiado(i); setTimeout(() => setCopiado(c => (c === i ? -1 : c)), 1600) } catch {} }
  const tecla = e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia('(hover: hover)').matches) { e.preventDefault(); enviar() } }
  const nueva = () => { if (!msgs.length || confirm('¿Borrar esta conversación y empezar otra?')) { setMsgs([]); setError(''); setAdj([]); nAdj.current = 0; setEscribiendo(-1) } }
  const soltar = e => { e.preventDefault(); setArrastre(false); if (!busy && e.dataTransfer?.files?.length) agregar(e.dataTransfer.files) }
  const ultimaConAdj = msgs[msgs.length - 2]?.adj?.length > 0

  return (
    <div className={`asis${arrastre ? ' arrastre' : ''}`} onDragOver={e => { if (e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); setArrastre(true) } }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setArrastre(false) }} onDrop={soltar}>
      <div className="asis-enc">
        <div className="asis-id">
          <span className={`asis-orbe ${modelo}${busy ? ' activo' : ''}`} aria-hidden="true"><Icon n="asistente" s={22} /></span>
          <div>
            <h1>Asistente</h1>
            <p className="asis-estado"><i className={busy ? 'ocupado' : ''} />{busy ? FASES[fase] : `${m0.m} · esfuerzo ${e0.t.toLowerCase()}`}</p>
          </div>
        </div>
        <div className="asis-acc">
          {msgs.length > 0 && <button className="btn" onClick={nueva} aria-label="Nueva conversación"><Icon n="mas" s={18} /><span className="asis-nueva-tx">Nueva</span></button>}
        </div>
      </div>

      <div className="asis-chat" ref={chat} aria-live="polite">
        {!msgs.length && (
          <div className="asis-vacio">
            <span className={`asis-orbe grande ${modelo}`} aria-hidden="true"><Icon n="asistente" s={34} /></span>
            <h2>{saludo()}, ¿en qué te ayudo?</h2>
            <p>Conozco tus pedidos, clientes, cobros, cola y filamento. También puedo ver fotos, PDF y archivos de texto.</p>
            <div className="asis-capas" aria-hidden="true"><span>Lee tu panel</span><span>Fotos y PDF</span><span>Solo consulta</span></div>
            <div className="asis-sug">
              {SUGERENCIAS.map((s, i) => (
                <button key={s.q} className="asis-sug-b" style={{ '--i': i }} onClick={() => enviar(s.q)} aria-label={s.q}>
                  <span className="asis-sug-ico"><Icon n={s.i} s={18} /></span>
                  <span><small>{s.t}</small>{s.q}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`asis-msg ${m.rol}`}>
            {m.rol === 'ia' && <span className="asis-av" aria-hidden="true"><Icon n="asistente" s={15} /></span>}
            <div className="asis-cuerpo">
              <div className={`burbuja ${m.rol}`}>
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
                </> : i === escribiendo ? <Escribe t={m.texto} alTerminar={() => setEscribiendo(-1)} /> : <Texto t={m.texto} />}
              </div>
              {m.rol === 'ia' && i !== escribiendo && (
                <div className="asis-acciones">
                  <button type="button" onClick={() => copiar(i, m.texto)} aria-label="Copiar respuesta"><Icon n={copiado === i ? 'check' : 'copiar'} s={15} />{copiado === i ? 'Copiado' : 'Copiar'}</button>
                  {i === msgs.length - 1 && !busy && !ultimaConAdj && <button type="button" onClick={otraVez}><Icon n="refrescar" s={15} />Otra respuesta</button>}
                </div>
              )}
            </div>
          </div>
        ))}
        {busy && (
          <div className="asis-msg ia">
            <span className="asis-av activo" aria-hidden="true"><Icon n="asistente" s={15} /></span>
            <div className="burbuja ia pensando" aria-label="Pensando"><span className="asis-ondas"><i /><i /><i /></span><span className="asis-fase">{FASES[fase]}</span></div>
          </div>
        )}
        <div ref={fin} className="asis-fin" />
      </div>

      {error && <div className="asis-err" role="alert"><span>{error}</span>{texto.trim() && !busy && <button className="btn" onClick={() => enviar()}><Icon n="refrescar" s={16} />Reintentar</button>}</div>}
      <form className={`asis-caja ${modelo}`} onSubmit={e => { e.preventDefault(); busy ? detener() : enviar() }}>
        {!abajo && msgs.length > 2 && !verGasto && !verAjustes && <button type="button" className="asis-bajar" onClick={() => irAbajo(true)} aria-label="Ir al final" title="Ir al final"><Icon n="abajo" s={22} /></button>}
        {aviso && <div className="asis-aviso" role="status">{aviso}</div>}
        {verGasto && <Gasto filas={filas} error={errGasto} ultimo={ultimo} cerrar={() => setVerGasto(false)} />}
        {verAjustes && <Ajustes modelo={modelo} setModelo={setModelo} esfuerzo={esfuerzo} setEsfuerzo={setEsfuerzo} cerrar={() => setVerAjustes(false)} />}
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
        <textarea ref={area} rows={1} value={texto} onChange={e => setTexto(e.target.value)} onKeyDown={tecla} placeholder={adj.length ? 'Pregunta sobre lo que adjuntaste…' : 'Pregúntame lo que sea…'} aria-label="Pregunta" maxLength={4000} />
        <div className="asis-fila">
          <button type="button" className="icono" onClick={() => archivo.current?.click()} aria-label="Adjuntar fotos, PDF o texto" title="Adjuntar fotos, PDF o texto" disabled={busy || adj.length >= MAX_ADJ}><Icon n="clip" s={21} /></button>
          <input ref={archivo} type="file" accept="image/*,application/pdf,text/*,.txt,.csv,.tsv,.md,.json" multiple hidden onChange={e => { const f = [...(e.target.files || [])]; e.target.value = ''; if (f.length) agregar(f) }} />
          <button type="button" className={`asis-elegir ${modelo}${verAjustes ? ' on' : ''}`} onClick={() => { setVerGasto(false); setVerAjustes(v => !v) }} aria-label="Modelo y esfuerzo" aria-expanded={verAjustes}>
            <Icon n={m0.i} s={16} /><span>{m0.t}</span><small>· {e0.t}</small>
          </button>
          <span className="asis-espacio" />
          {texto.length > 3500 && <span className="asis-cuenta">{texto.length}/4000</span>}
          {busy
            ? <button className="btn asis-env detener" aria-label="Detener" title="Detener"><Icon n="detener" s={18} /></button>
            : <button className="btn primario asis-env" disabled={!texto.trim() && !adj.length} aria-label="Enviar"><Icon n="enviar" s={20} /></button>}
        </div>
        <button type="button" className={`asis-pie${verGasto ? ' on' : ''}`} onClick={() => { setVerAjustes(false); setVerGasto(v => !v) }} aria-label="Consumo" aria-expanded={verGasto}>
          <span className="asis-pie-mes"><Icon n="finanzas" s={14} />Este mes <b>{mes ? usd(mes.costo) : '—'}</b>{mes && <small>· {corto(mes.tokens)} tokens</small>}</span>
          {ultimo && <span className="asis-pie-ult"><span className="asis-pie-lb">Última </span>{corto(ultimo.reduce((s, u) => s + tokens(u), 0))} · {usd(ultimo.reduce((s, u) => s + (costo(u) || 0), 0))}</span>}
          <Icon n="arriba" s={14} />
        </button>
      </form>
      {arrastre && <div className="asis-soltar" aria-hidden="true"><Icon n="clip" s={30} />Suelta aquí tus fotos, PDF o archivos de texto</div>}
    </div>
  )
}
