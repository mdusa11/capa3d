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
  if (DEMO) { const { datosDemo } = await import('./catalogo-demo.js'); return new URLSearchParams(location.search).has('sinwa') ? { ...datosDemo, whatsapp: '' } : datosDemo }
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
const D = { x: 'M6 6l12 12M18 6L6 18', buscar: 'M11 18a7 7 0 100-14 7 7 0 000 14zM21 21l-5-5', bolsa: 'M5 8h14l-1 12H6zM9 8a3 3 0 016 0', mas: 'M12 5v14M5 12h14', izq: 'M15 5l-7 7 7 7', der: 'M9 5l7 7-7 7', menos: 'M5 12h14', caja: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5', flecha: 'M5 12h14M13 6l6 6-6 6', nombre: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', capas: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5', chat: 'M4 5h16v11H9l-5 4z', idea: 'M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0012 3z', ig: 'M4 4h16v16H4zM12 16a4 4 0 100-8 4 4 0 000 8zM17 7h.01', wa: 'M4 20l1.3-4.2A8 8 0 1112 20a8 8 0 01-3.8-1zM9 9c0 3 3 6 6 6l1-2-2-1-1 1c-1-.5-2-1.5-2.5-2.5l1-1-1-2z' }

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
          {(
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
              {wa && <a className="btn primario ancho" href={`https://wa.me/${tel(wa)}?text=${encodeURIComponent(msj)}`} target="_blank" rel="noopener"><Ico d={D.wa} s={18} />Pedir por WhatsApp</a>}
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
  const telOk = /^[0-9 ()+-]{7,20}$/.test(c.telefono.trim()), contacto = wa ? !!c.nombre.trim() || telOk : telOk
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
            {wa && <div className="msj"><small>Así se manda por WhatsApp</small><pre aria-label="Vista previa del mensaje">{msj}</pre></div>}
            <fieldset className="contacto">
              <legend>{wa ? 'Para que te contactemos (opcional)' : 'Para que te contactemos'}</legend>
              <div className="contacto-campos">
                <label className="campo">Tu nombre<input value={c.nombre} maxLength={80} autoComplete="name" onChange={e => { setC({ ...c, nombre: e.target.value }); setEstado('') }} /></label>
                <label className="campo">Tu teléfono<input type="tel" inputMode="tel" value={c.telefono} maxLength={20} autoComplete="tel" onChange={e => { setC({ ...c, telefono: e.target.value }); setEstado('') }} /></label>
              </div>
              <label className="acepto"><input type="checkbox" checked={c.acepta} onChange={e => { setC({ ...c, acepta: e.target.checked }); setEstado('') }} />Acepto que me contacten para confirmar mi pedido</label>
              {(c.acepta || estado === 'falta') && !valido && <small className="nota-contacto" role="status">{wa ? 'Escribe tu nombre o un teléfono válido para que podamos contactarte.' : 'Escribe un teléfono válido y marca la casilla para que podamos contactarte.'}</small>}
            </fieldset>
            {wa ? <a className="btn primario ancho" href={`https://wa.me/${tel(wa)}?text=${encodeURIComponent(msj)}`} target="_blank" rel="noopener" onClick={enviar}><Ico d={D.wa} s={18} />Enviar pedido por WhatsApp</a>
              : <button className="btn primario ancho" disabled={estado === 'enviando' || estado === 'ok'} onClick={() => (valido ? enviar() : setEstado('falta'))}><Ico d={D.flecha} s={18} />{estado === 'enviando' ? 'Enviando…' : 'Enviar solicitud'}</button>}
            {estado === 'ok' && <p className="aviso-pago ok" role="status">{wa ? 'Listo: también dejamos tu solicitud con nosotros.' : 'Listo, recibimos tu solicitud. Te escribimos pronto para confirmar.'}</p>}
            {estado === 'error' && <p className="aviso-pago" role="status">{wa ? 'No pudimos dejar tu solicitud, pero tu mensaje sí sale por WhatsApp.' : 'No pudimos enviar tu solicitud. Inténtalo de nuevo en un momento.'}</p>}
            <button className="btn ancho" onClick={onVaciar}>Vaciar</button>
            <p className="aviso-pago">No se paga aquí: te confirmamos precio y entrega {wa ? 'por WhatsApp' : 'por mensaje'}.</p>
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

  const ig = d.instagram ? `https://instagram.com/${d.instagram}` : ''
  const waIdea = wa ? `https://wa.me/${tel(wa)}?text=${encodeURIComponent('Hola, tengo una idea para una pieza en 3D:')}` : ''
  const fotos = productos.filter(p => p.foto).slice(0, 4)

  return (
    <div className="pagina">
      <nav className="nav" aria-label="Secciones">
        <div className="nav-in">
          <a className="marca" href="#inicio" aria-label="Capa 3D, inicio"><Marca s={28} /><span>capa <em>3D</em></span></a>
          <div className="nav-links"><a href="#catalogo">Catálogo</a><a href="#como">Cómo pedir</a>{d.galeria?.length > 0 && <a href="#trabajos">Trabajos</a>}<a href="#preguntas">Preguntas</a></div>
          <a className="btn primario chico" href="#catalogo">Pedir</a>
        </div>
      </nav>

      <header className="hero" id="inicio">
        <div className="hero-in">
          <div className="hero-txt">
            <span className="hero-chip"><i />Impresión 3D personalizada</span>
            <h1>Regalos y detalles impresos en 3D, <em>con tu nombre</em>.</h1>
            <p className="intro">{d.intro || 'Esferas, figuras y llaveros que imprimimos pieza por pieza. Elige en el catálogo, dinos nombres y colores, y te lo hacemos.'}</p>
            <div className="hero-cta">
              <a className="btn primario grande" href="#catalogo">Ver catálogo<Ico d={D.flecha} s={18} /></a>
              {wa ? <a className="btn grande" href={`https://wa.me/${tel(wa)}`} target="_blank" rel="noopener"><Ico d={D.wa} s={18} />WhatsApp</a>
                : ig ? <a className="btn grande" href={ig} target="_blank" rel="noopener"><Ico d={D.ig} s={18} />@{d.instagram}</a>
                : <a className="btn grande" href="#como">Cómo pedir</a>}
            </div>
            {productos.length > 0 && <p className="hero-dato"><b>{productos.length}</b> {productos.length === 1 ? 'diseño' : 'diseños'} en el catálogo{categorias.length > 1 ? ` · ${categorias.join(' · ')}` : ''}</p>}
          </div>
          {fotos.length >= 3 ? (
            <div className={`collage n${fotos.length}`} aria-hidden="true">
              {fotos.map((p, k) => <img key={p.id} src={p.foto} alt="" style={{ '--k': k }} />)}
            </div>
          ) : (
            <div className="capas-arte" aria-hidden="true"><i /><i /><i /></div>
          )}
        </div>
      </header>

      <section className="ventajas" aria-label="Por qué Capa 3D">
        <div><Ico d={D.nombre} s={22} /><b>Con tu nombre</b><span>Cada pieza se personaliza: nombres, año o la frase que quieras.</span></div>
        <div><Ico d={D.capas} s={22} /><b>Hecho por pedido</b><span>Imprimimos capa por capa solo lo que pides.</span></div>
        <div><Ico d={D.chat} s={22} /><b>Trato directo</b><span>Te confirmamos precio y entrega antes de imprimir.</span></div>
      </section>

      <main className="cuerpo" id="catalogo">
        <div className="sec-cab">
          <h2>Catálogo</h2>
          <p>Toca un diseño para verlo, agrégalo a tu pedido y mándalo cuando estés listo.</p>
        </div>
        <div className="filtros">
          <label className="buscar"><Ico d={D.buscar} s={18} /><input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar esferas, figuras, llaveros…" aria-label="Buscar" /></label>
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
      </main>

      <section className="como" id="como" aria-labelledby="como-t">
        <div className="sec-in">
          <h2 id="como-t">Cómo pedir</h2>
          <ol className="pasos">
            <li><span>1</span><b>Elige</b><p>Busca en el catálogo y agrega lo que te guste a tu pedido.</p></li>
            <li><span>2</span><b>Personaliza</b><p>Escribe los nombres, colores o detalles de cada pieza.</p></li>
            <li><span>3</span><b>Te confirmamos</b><p>{wa ? 'Mandas tu pedido por WhatsApp' : 'Nos dejas tu teléfono'} y te decimos precio final y fecha de entrega.</p></li>
          </ol>
        </div>
      </section>

      {d.galeria?.length > 0 && <div className="sec-in" id="trabajos"><Galeria fotos={d.galeria} /></div>}

      <section className="idea" aria-labelledby="idea-t">
        <div className="idea-in">
          <Ico d={D.idea} s={30} />
          <div>
            <h2 id="idea-t">¿Tienes otra idea?</h2>
            <p>También hacemos piezas a la medida: llaveros, figuras, letreros o el regalo que se te ocurra. {waIdea || ig ? 'Cuéntanos y lo vemos contigo.' : 'Agrega lo más parecido a tu pedido y en los detalles cuéntanos tu idea.'}</p>
          </div>
          {waIdea ? <a className="btn blanco" href={waIdea} target="_blank" rel="noopener"><Ico d={D.wa} s={18} />Platícanos tu idea</a>
            : ig ? <a className="btn blanco" href={ig} target="_blank" rel="noopener"><Ico d={D.ig} s={18} />Escríbenos</a> : null}
        </div>
      </section>

      <section className="faq sec-in" id="preguntas" aria-labelledby="faq-t">
        <h2 id="faq-t">Preguntas frecuentes</h2>
        <details><summary>¿Puedo poner cualquier nombre?</summary><p>Sí. Al agregar una pieza escribe el nombre o la frase en los detalles. Si son varias piezas con nombres distintos, ponlos todos y te confirmamos antes de imprimir.</p></details>
        <details><summary>¿Cuánto tarda mi pedido?</summary><p>Depende de cuántas piezas sean y de lo que tengamos en la impresora. Te damos la fecha de entrega al confirmar tu pedido.</p></details>
        <details><summary>¿Puedo elegir los colores?</summary><p>Sí. Dinos qué colores quieres y te confirmamos cuáles tenemos disponibles.</p></details>
        <details><summary>¿Cómo pago?</summary><p>No se paga en esta página. Primero te confirmamos el precio final y ahí acordamos el pago.</p></details>
      </section>

      <footer className="pie">
        <div className="franja" aria-hidden="true"><i /><i /><i /></div>
        <div className="pie-in">
          <div className="marca"><Marca s={26} /><span>capa <em>3D</em></span></div>
          <p>Cada pieza se imprime y se personaliza al momento.</p>
          <div className="pie-links">
            {wa && <a href={`https://wa.me/${tel(wa)}`} target="_blank" rel="noopener"><Ico d={D.wa} s={18} />WhatsApp</a>}
            {ig && <a href={ig} target="_blank" rel="noopener"><Ico d={D.ig} s={18} />@{d.instagram}</a>}
          </div>
        </div>
      </footer>

      {nCarrito > 0 && !abrirCarrito && !sel && (
        <button className="barra-car" onClick={() => setAbrirCarrito(true)}><Ico d={D.bolsa} s={20} />Mi pedido <b>{nCarrito}</b><span>Ver y enviar</span></button>
      )}
      {sel && <Ampliada p={sel} wa={wa} onCerrar={() => setSel(null)} onAgregar={agregar} />}
      {abrirCarrito && <Carrito items={enCarrito} wa={wa} onCerrar={() => setAbrirCarrito(false)} onVaciar={() => { setCarrito([]); setAbrirCarrito(false) }}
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
