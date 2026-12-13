import { useEffect, useMemo, useState } from 'react'
import { SUPABASE_URL, SUPABASE_KEY } from '../config'

const DEMO = new URLSearchParams(location.search).has('demo')
const mxn = n => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 }).format(n)
const tel = t => { const d = String(t || '').replace(/\D/g, ''); return d.length === 10 ? `52${d}` : d }
const quitaAcentos = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const ls = {
  get: () => { try { return JSON.parse(localStorage.getItem('capa3d_catalogo_carrito') || '[]') } catch { return [] } },
  set: v => { try { localStorage.setItem('capa3d_catalogo_carrito', JSON.stringify(v)) } catch { /* sin almacenamiento */ } },
}

async function cargar() {
  if (DEMO) return (await import('./catalogo-demo.js')).datosDemo
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/capa3d_catalogo`, {
    method: 'POST', headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' }, body: '{}',
  })
  if (!r.ok) throw new Error('http')
  return r.json()
}

// Registra la solicitud en el panel de Manuel (sin precios; el servidor valida todo y solo contesta {ok}). Falla en silencio: el pedido va por WhatsApp de todos modos.
async function registrar(datos) {
  if (DEMO) { (window.__solicitudes ||= []).push(datos); return true }
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/capa3d_solicitud`, {
      method: 'POST', keepalive: true, headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_datos: datos }),
    })
    return r.ok && (await r.json())?.ok === true
  } catch { return false }
}

const Marca = ({ s = 32 }) => (
  <svg width={s} height={s} viewBox="0 0 40 40" aria-hidden="true">
    <rect x="9" y="6" width="22" height="9" rx="4.5" fill="#DC5620" /><rect x="6" y="16.5" width="28" height="9" rx="4.5" fill="#1F6B5B" /><rect x="3" y="27" width="34" height="9" rx="4.5" fill="#17181B" />
  </svg>
)
const Ico = ({ d, s = 20 }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
const D = { x: 'M6 6l12 12M18 6L6 18', buscar: 'M11 18a7 7 0 100-14 7 7 0 000 14zM21 21l-5-5', bolsa: 'M5 8h14l-1 12H6zM9 8a3 3 0 016 0', mas: 'M12 5v14M5 12h14', izq: 'M15 5l-7 7 7 7', der: 'M9 5l7 7-7 7', menos: 'M5 12h14', caja: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5', wa: 'M4 20l1.3-4.2A8 8 0 1112 20a8 8 0 01-3.8-1zM9 9c0 3 3 6 6 6l1-2-2-1-1 1c-1-.5-2-1.5-2.5-2.5l1-1-1-2z' }

const precioTxt = p => (p.precio != null ? `Desde ${mxn(p.precio)}` : 'Pregunta precio')
const Foto = ({ p, cls }) => (p.foto ? <img className={cls} src={p.foto} alt={p.nombre} loading="lazy" /> : <span className={`${cls} sin`} aria-hidden="true"><Ico d={D.caja} s={40} /></span>)

function Hoja({ titulo, onCerrar, children, ancho }) {
  useEffect(() => {
    const f = e => e.key === 'Escape' && onCerrar()
    addEventListener('keydown', f); document.body.style.overflow = 'hidden'
    return () => { removeEventListener('keydown', f); document.body.style.overflow = '' }
  }, [onCerrar])
  return (
    <div className="velo" onMouseDown={e => e.target === e.currentTarget && onCerrar()}>
      <div className="hoja" role="dialog" aria-modal="true" aria-label={titulo} style={ancho ? { maxWidth: ancho } : null}>
        <button className="cerrar" onClick={onCerrar} aria-label="Cerrar"><Ico d={D.x} /></button>
        {children}
      </div>
    </div>
  )
}

function Ampliada({ p, wa, onCerrar, onAgregar }) {
  const [c, setC] = useState(1), [nota, setNota] = useState('')
  const msj = `Hola, me interesa: ${p.nombre}${nota.trim() ? ` (${nota.trim()})` : ''}${c > 1 ? `, cantidad ${c}` : ''}.`
  return (
    <Hoja titulo={p.nombre} onCerrar={onCerrar} ancho={760}>
      <div className="amp">
        <Foto p={p} cls="amp-foto" />
        <div className="amp-info">
          {p.categoria && <span className="chip-cat">{p.categoria}</span>}
          <h2>{p.nombre}</h2>
          <p className="precio">{precioTxt(p)}</p>
          {p.descripcion && <p className="desc">{p.descripcion}</p>}
          {p.piezas?.length > 0 && <div className="incluye"><b>Incluye</b><ul>{p.piezas.map(z => <li key={z}>{z}</li>)}</ul></div>}
          {wa && (
            <>
              <label className="campo">¿A nombre de quién o con qué detalle? (opcional)
                <input value={nota} maxLength={200} onChange={e => setNota(e.target.value)} placeholder="Nombres, colores…" />
              </label>
              <div className="amp-fila">
                <div className="paso" aria-label="Cantidad">
                  <button onClick={() => setC(x => Math.max(1, x - 1))} aria-label="Menos"><Ico d={D.menos} s={18} /></button>
                  <span>{c}</span>
                  <button onClick={() => setC(x => Math.min(99, x + 1))} aria-label="Más"><Ico d={D.mas} s={18} /></button>
                </div>
                <button className="btn" onClick={() => { onAgregar(p, c, nota.trim()); onCerrar() }}><Ico d={D.bolsa} s={18} />Agregar al pedido</button>
              </div>
              <a className="btn primario ancho" href={`https://wa.me/${tel(wa)}?text=${encodeURIComponent(msj)}`} target="_blank" rel="noopener"><Ico d={D.wa} s={18} />Pedir por WhatsApp</a>
            </>
          )}
        </div>
      </div>
    </Hoja>
  )
}

// Trabajos entregados: cuadrícula de fotos y visor con flechas (teclado y botones).
function Galeria({ fotos }) {
  const [i, setI] = useState(null)
  const ir = d => setI(x => (x + d + fotos.length) % fotos.length)
  useEffect(() => {
    if (i == null) return
    const f = e => { if (e.key === 'ArrowLeft') ir(-1); if (e.key === 'ArrowRight') ir(1) }
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [i === null]) // eslint-disable-line react-hooks/exhaustive-deps
  const f = i != null ? fotos[i] : null
  return (
    <section className="galeria" aria-labelledby="gal-t">
      <h2 id="gal-t">Trabajos entregados</h2>
      <p className="gal-sub">Así quedaron algunos pedidos de nuestros clientes.</p>
      <ul className="gal-grid">
        {fotos.map((x, k) => <li key={x.id}><button onClick={() => setI(k)} aria-label={`Ver foto${x.descripcion ? `: ${x.descripcion}` : ` ${k + 1}`}`}><img src={x.foto} alt={x.descripcion || 'Trabajo entregado'} loading="lazy" /></button></li>)}
      </ul>
      {f && (
        <Hoja titulo="Trabajos entregados" onCerrar={() => setI(null)} ancho={720}>
          <figure className="lightbox">
            <img src={f.foto} alt={f.descripcion || 'Trabajo entregado'} />
            <figcaption>{f.descripcion || ' '}<small>{i + 1} de {fotos.length}</small></figcaption>
            {fotos.length > 1 && <><button className="lb-fl izq" onClick={() => ir(-1)} aria-label="Anterior"><Ico d={D.izq} /></button><button className="lb-fl der" onClick={() => ir(1)} aria-label="Siguiente"><Ico d={D.der} /></button></>}
          </figure>
        </Hoja>
      )}
    </section>
  )
}

const mensajeCarrito = items => ['Hola, quisiera pedir:', ...items.map(i => `• ${i.cantidad} × ${i.nombre}${i.nota ? ` (${i.nota})` : ''}`), '', '¿Me confirmas disponibilidad y tiempo de entrega? Gracias.'].join('\n')

function Carrito({ items, wa, onCambio, onQuitar, onVaciar, onCerrar }) {
  const msj = mensajeCarrito(items), total = items.reduce((s, i) => s + i.cantidad, 0)
  const [c, setC] = useState({ nombre: '', telefono: '', acepta: false }), [estado, setEstado] = useState('')
  const telOk = /^[0-9 ()+-]{7,20}$/.test(c.telefono.trim()), contacto = !!c.nombre.trim() || telOk
  const valido = c.acepta && contacto && (!c.telefono.trim() || telOk)
  const enviar = async () => {
    if (!c.acepta) return
    if (!valido) { setEstado('falta'); return }
    setEstado('enviando')
    setEstado((await registrar({ acepta: true, nombre: c.nombre.trim() || null, telefono: c.telefono.trim() || null, renglones: items.map(i => ({ producto_id: i.id, cantidad: i.cantidad, personalizacion: i.nota || null })) })) ? 'ok' : 'error')
  }
  return (
    <Hoja titulo="Mi pedido" onCerrar={onCerrar} ancho={560}>
      <div className="carrito">
        <h2>Mi pedido <small>({total} {total === 1 ? 'pieza' : 'piezas'})</small></h2>
        {items.length === 0 ? <p className="desc">Aún no agregas nada. Toca un producto y elige «Agregar al pedido».</p> : (
          <>
            <ul className="car-lista">
              {items.map(i => (
                <li key={i.id}>
                  <div className="car-t"><b>{i.nombre}</b>
                    <input value={i.nota} maxLength={200} placeholder="Nombres, colores…" aria-label={`Detalles de ${i.nombre}`} onChange={e => onCambio(i.id, { nota: e.target.value })} />
                  </div>
                  <div className="paso" aria-label={`Cantidad de ${i.nombre}`}>
                    <button onClick={() => onCambio(i.id, { cantidad: Math.max(1, i.cantidad - 1) })} aria-label="Menos"><Ico d={D.menos} s={18} /></button>
                    <span>{i.cantidad}</span>
                    <button onClick={() => onCambio(i.id, { cantidad: Math.min(99, i.cantidad + 1) })} aria-label="Más"><Ico d={D.mas} s={18} /></button>
                  </div>
                  <button className="icono" onClick={() => onQuitar(i.id)} aria-label={`Quitar ${i.nombre}`}><Ico d={D.x} s={18} /></button>
                </li>
              ))}
            </ul>
            <div className="msj"><small>Así se manda por WhatsApp</small><pre aria-label="Vista previa del mensaje">{msj}</pre></div>
            <fieldset className="contacto">
              <legend>Para que te contactemos (opcional)</legend>
              <div className="contacto-campos">
                <label className="campo">Tu nombre<input value={c.nombre} maxLength={80} autoComplete="name" onChange={e => { setC({ ...c, nombre: e.target.value }); setEstado('') }} /></label>
                <label className="campo">Tu teléfono<input type="tel" inputMode="tel" value={c.telefono} maxLength={20} autoComplete="tel" onChange={e => { setC({ ...c, telefono: e.target.value }); setEstado('') }} /></label>
              </div>
              <label className="acepto"><input type="checkbox" checked={c.acepta} onChange={e => { setC({ ...c, acepta: e.target.checked }); setEstado('') }} />Acepto que me contacten para confirmar mi pedido</label>
              {c.acepta && !valido && <small className="nota-contacto" role="status">Escribe tu nombre o un teléfono válido para que podamos contactarte.</small>}
            </fieldset>
            <a className="btn primario ancho" href={`https://wa.me/${tel(wa)}?text=${encodeURIComponent(msj)}`} target="_blank" rel="noopener" onClick={enviar}><Ico d={D.wa} s={18} />Enviar pedido por WhatsApp</a>
            {estado === 'ok' && <p className="aviso-pago ok" role="status">Listo: también dejamos tu solicitud con nosotros.</p>}
            {estado === 'error' && <p className="aviso-pago" role="status">No pudimos dejar tu solicitud, pero tu mensaje sí sale por WhatsApp.</p>}
            <button className="btn ancho" onClick={onVaciar}>Vaciar</button>
            <p className="aviso-pago">No se paga aquí: te confirmamos precio y entrega por WhatsApp.</p>
          </>
        )}
      </div>
    </Hoja>
  )
}

export default function Catalogo() {
  const [d, setD] = useState(null), [error, setError] = useState(false)
  const [q, setQ] = useState(''), [cat, setCat] = useState('')
  const [sel, setSel] = useState(null), [abrirCarrito, setAbrirCarrito] = useState(false)
  const [carrito, setCarrito] = useState(ls.get)
  const intentar = () => { setError(false); setD(null); cargar().then(setD).catch(() => setError(true)) }
  useEffect(intentar, [])
  useEffect(() => { if (d?.titulo) document.title = `${d.titulo} · Capa 3D` }, [d])
  useEffect(() => ls.set(carrito), [carrito])

  const productos = d?.productos || []
  const categorias = useMemo(() => [...new Set(productos.map(p => p.categoria).filter(Boolean))], [productos])
  const lista = useMemo(() => {
    const t = quitaAcentos(q.trim())
    return productos.filter(p => (!cat || p.categoria === cat) && (!t || quitaAcentos(`${p.nombre} ${p.descripcion || ''} ${p.categoria || ''}`).includes(t)))
  }, [productos, q, cat])
  const wa = d?.whatsapp || ''
  const agregar = (p, cantidad, nota) => setCarrito(c => {
    const ex = c.find(i => i.id === p.id && i.nota === nota)
    return ex ? c.map(i => (i === ex ? { ...i, cantidad: Math.min(99, i.cantidad + cantidad) } : i)) : [...c, { id: p.id, nombre: p.nombre, cantidad, nota }]
  })
  const enCarrito = carrito.filter(i => productos.some(p => p.id === i.id))
  const nCarrito = enCarrito.reduce((s, i) => s + i.cantidad, 0)

  if (error) return <Estado titulo="No pudimos cargar el catálogo" texto="Revisa tu internet e inténtalo de nuevo." accion={<button className="btn primario" onClick={intentar}>Reintentar</button>} />
  if (!d) return <div className="cargando" aria-label="Cargando"><span /><span /><span /></div>
  if (!d.activo) return <Estado titulo="Catálogo no disponible por ahora" texto="Estamos actualizando nuestros productos. Vuelve a intentarlo más tarde." />

  return (
    <div className="pagina">
      <header className="cab">
        <div className="franja" aria-hidden="true"><i /><i /><i /></div>
        <div className="cab-in">
          <div className="marca"><Marca /><span>capa <em>3D</em></span></div>
          <h1>{d.titulo}</h1>
          {d.intro && <p className="intro">{d.intro}</p>}
          {d.instagram && <a className="ig" href={`https://instagram.com/${d.instagram}`} target="_blank" rel="noopener">@{d.instagram}</a>}
        </div>
      </header>
      <main className="cuerpo">
        <div className="filtros">
          <label className="buscar"><Ico d={D.buscar} s={18} /><input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar llaveros, letreros, Navidad…" aria-label="Buscar" /></label>
          {categorias.length > 0 && (
            <div className="cats" role="tablist" aria-label="Categorías">
              <button role="tab" aria-selected={!cat} className={!cat ? 'on' : ''} onClick={() => setCat('')}>Todo</button>
              {categorias.map(c => <button key={c} role="tab" aria-selected={cat === c} className={cat === c ? 'on' : ''} onClick={() => setCat(c)}>{c}</button>)}
            </div>
          )}
        </div>
        {!productos.length ? <Estado chico titulo="Pronto subiremos productos" texto="Estamos preparando el catálogo." />
          : !lista.length ? <p className="vacio-b">No encontramos nada con esa búsqueda. Prueba con otra palabra o <button className="link" onClick={() => { setQ(''); setCat('') }}>quita los filtros</button>.</p>
          : (
            <div className="grid">
              {lista.map(p => (
                <button key={p.id} className="tarjeta" onClick={() => setSel(p)}>
                  <Foto p={p} cls="t-foto" />
                  <span className="t-cuerpo">
                    {p.categoria && <small className="t-cat">{p.categoria}</small>}
                    <b className="t-nombre">{p.nombre}</b>
                    <span className="t-precio">{precioTxt(p)}</span>
                    {p.descripcion && <span className="t-desc">{p.descripcion}</span>}
                  </span>
                </button>
              ))}
            </div>
          )}
        {d.galeria?.length > 0 && <Galeria fotos={d.galeria} />}
        {!wa && d.instagram && <p className="contacto-ig">¿Te gustó algo? Escríbenos por Instagram: <a href={`https://instagram.com/${d.instagram}`} target="_blank" rel="noopener">@{d.instagram}</a></p>}
        <footer className="pie">{wa ? 'Pedidos y dudas por WhatsApp. Cada pieza se imprime y se personaliza al momento.' : ''}</footer>
      </main>
      {wa && nCarrito > 0 && !abrirCarrito && !sel && (
        <button className="barra-car" onClick={() => setAbrirCarrito(true)}><Ico d={D.bolsa} s={20} />Mi pedido <b>{nCarrito}</b><span>Ver y enviar</span></button>
      )}
      {sel && <Ampliada p={sel} wa={wa} onCerrar={() => setSel(null)} onAgregar={agregar} />}
      {abrirCarrito && wa && <Carrito items={enCarrito} wa={wa} onCerrar={() => setAbrirCarrito(false)} onVaciar={() => { setCarrito([]); setAbrirCarrito(false) }}
        onCambio={(id, cambio) => setCarrito(c => c.map(i => (i.id === id ? { ...i, ...cambio } : i)))} onQuitar={id => setCarrito(c => c.filter(i => i.id !== id))} />}
    </div>
  )
}

function Estado({ titulo, texto, accion, chico }) {
  return (
    <div className={`estado${chico ? ' chico' : ''}`}>
      <Marca s={chico ? 48 : 64} />
      <h1>{titulo}</h1>
      <p>{texto}</p>
      {accion}
    </div>
  )
}
