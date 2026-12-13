import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import './combo.css'
import { api } from './api'
import { fotoDe, mxn } from './calc'
import { useSesion } from './ctx'
import { statsCliente } from './negocio'
import { Icon } from './ui'

const quita = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

// Selector con búsqueda sin acentos y panel propio (portal, sigue al campo y cabe sobre el teclado).
// modo «texto»: el input ES el campo (cliente). modo «seleccion»: botón que muestra la opción elegida y busca dentro del panel.
// opciones: { id, label, sub, chip, foto, precio, tel }. top: opción fija arriba (p. ej. «Otro»). crear: { etiqueta, guardar(nombre, tel) }.
export default function Combo({ modo = 'texto', etiqueta, valor, onTexto, opciones, elegido, onElegir, top, crear, placeholder, requerido, autoFocus, vacio = 'Sin resultados', pie, ariaLabel }) {
  const uid = useId(), idInput = `${uid}-in`, idLista = `${uid}-lb`
  const [abierto, setAbierto] = useState(false), [q, setQ] = useState(''), [activo, setActivo] = useState(0), [alta, setAlta] = useState(null), [pos, setPos] = useState(null), [busy, setBusy] = useState(false)
  const raiz = useRef(null), panel = useRef(null), inp = useRef(null)
  const texto = modo === 'texto' ? valor : q, t = quita(texto).trim()
  const filtradas = useMemo(() => opciones.filter(o => !t || quita(`${o.label} ${o.sub || ''}`).includes(t)), [opciones, t])
  const exacta = filtradas.some(o => quita(o.label) === t)
  const items = [...(top && !t ? [top] : []), ...filtradas, ...(crear && texto.trim() && !exacta ? [{ id: '__crear', label: `Crear ${crear.etiqueta} «${texto.trim()}»`, nuevo: true }] : [])]
  useEffect(() => { setActivo(0) }, [t, abierto])

  const colocar = () => {
    const r = (modo === 'texto' ? inp.current : raiz.current)?.getBoundingClientRect(); if (!r) return
    const vv = window.visualViewport, top0 = vv?.offsetTop || 0, alto = vv?.height || innerHeight
    const abajo = top0 + alto - r.bottom - 12, arriba = r.top - top0 - 12, sube = abajo < 220 && arriba > abajo
    const ancho = Math.min(Math.max(r.width, modo === 'seleccion' ? 300 : 0), innerWidth - 16), izq = Math.max(8, Math.min(r.left, innerWidth - 8 - ancho))
    setPos({ left: izq, width: ancho, ...(sube ? { bottom: innerHeight - r.top + 6, maxH: Math.min(360, arriba) } : { top: r.bottom + 6, maxH: Math.min(360, abajo) }) })
  }
  useLayoutEffect(() => {
    if (!abierto) return
    colocar()
    let raf, t0 = performance.now()
    const sigue = () => { colocar(); if (performance.now() - t0 < 700) raf = requestAnimationFrame(sigue) }
    raf = requestAnimationFrame(sigue)
    const f = () => colocar(), vv = window.visualViewport
    addEventListener('resize', f); addEventListener('scroll', f, true); vv?.addEventListener('resize', f); vv?.addEventListener('scroll', f)
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', f); removeEventListener('scroll', f, true); vv?.removeEventListener('resize', f); vv?.removeEventListener('scroll', f) }
  }, [abierto, alta, items.length]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!abierto) return
    const f = e => { if (!raiz.current?.contains(e.target) && !panel.current?.contains(e.target)) cerrar() }
    document.addEventListener('mousedown', f); document.addEventListener('touchstart', f)
    return () => { document.removeEventListener('mousedown', f); document.removeEventListener('touchstart', f) }
  }, [abierto])
  useEffect(() => { document.getElementById(`${uid}-o${activo}`)?.scrollIntoView({ block: 'nearest' }) }, [activo, uid, abierto])

  const cerrar = () => { setAbierto(false); setAlta(null); setQ('') }
  const abrir = () => { setAbierto(true) }
  const elegir = o => {
    if (o.nuevo) { setAlta({ nombre: texto.trim(), tel: '' }); return }
    onElegir(o); cerrar(); modo === 'texto' ? inp.current?.focus() : raiz.current?.querySelector('button')?.focus()
  }
  const guardarAlta = async e => {
    e.preventDefault(); e.stopPropagation()
    if (!alta.nombre.trim()) return
    setBusy(true)
    const o = await crear.guardar(alta.nombre.trim(), alta.tel.trim())
    setBusy(false)
    if (o) { onElegir(o); cerrar() }
  }
  const tecla = e => {
    if (e.key === 'Escape' && abierto) { e.stopPropagation(); e.preventDefault(); cerrar(); return }
    if (e.key === 'ArrowDown') { e.preventDefault(); if (!abierto) abrir(); else setActivo(a => Math.min(a + 1, items.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActivo(a => Math.max(a - 1, 0)) }
    else if (e.key === 'Enter' && abierto && items[activo]) { e.preventDefault(); elegir(items[activo]) }
    else if (e.key === 'Tab') cerrar()
  }
  const sel = elegido != null ? [top, ...opciones].find(o => o && o.id === elegido) : null
  const abrirAlta = () => setAlta({ nombre: texto.trim(), tel: '' })

  const cuerpo = abierto && pos && createPortal(
    <div ref={panel} className="combo-panel" style={{ left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: pos.maxH }} onKeyDown={e => e.key === 'Escape' && (e.stopPropagation(), cerrar())}>
      {modo === 'seleccion' && (
        <input ref={el => el && !alta && el.focus({ preventScroll: true })} className="combo-q" role="combobox" aria-expanded="true" aria-controls={idLista} aria-activedescendant={items[activo] ? `${uid}-o${activo}` : undefined} aria-label="Buscar" placeholder="Buscar…" value={q} onChange={e => setQ(e.target.value)} onKeyDown={tecla} autoComplete="off" />
      )}
      {crear && !alta && <button type="button" className="combo-nuevo" onClick={abrirAlta}><Icon n="mas" s={16} />Nuevo {crear.etiqueta}</button>}
      {alta ? (
        <form className="combo-alta" onSubmit={guardarAlta}>
          <b>Nuevo {crear.etiqueta}</b>
          <input autoFocus required maxLength={120} placeholder="Nombre" aria-label="Nombre" value={alta.nombre} onChange={e => setAlta({ ...alta, nombre: e.target.value })} />
          <input type="tel" inputMode="tel" maxLength={40} placeholder="Teléfono (opcional)" aria-label="Teléfono" value={alta.tel} onChange={e => setAlta({ ...alta, tel: e.target.value })} />
          <div className="combo-alta-bot"><button type="button" className="btn" onClick={() => setAlta(null)}>Cancelar</button><button className="btn primario" disabled={busy || !alta.nombre.trim()}>{busy ? 'Guardando…' : 'Guardar'}</button></div>
        </form>
      ) : (
        <ul id={idLista} role="listbox" aria-label={ariaLabel || etiqueta}>
          {items.map((o, i) => (
            <li key={o.id} id={`${uid}-o${i}`} role="option" aria-selected={i === activo} className={`${i === activo ? 'on' : ''}${o.nuevo ? ' nuevo' : ''}`} onMouseEnter={() => setActivo(i)} onMouseDown={e => e.preventDefault()} onClick={() => elegir(o)}>
              {o.nuevo ? <Icon n="mas" s={16} /> : (o.foto !== undefined || o.precio !== undefined) && <span className="combo-foto">{o.foto ? <img src={o.foto} alt="" /> : <Icon n="productos" s={18} />}</span>}
              <span className="combo-t"><b>{o.label}</b>{o.sub && <small>{o.sub}</small>}</span>
              {o.precio != null && <span className="combo-precio">{mxn(o.precio)}</span>}
              {o.chip && <span className="combo-chip">{o.chip}</span>}
            </li>
          ))}
          {!items.length && <li className="combo-vacio" role="presentation">{vacio}</li>}
        </ul>
      )}
    </div>, document.body)

  return (
    <div className="combo-campo" ref={raiz}>
      {etiqueta && <label htmlFor={idInput}>{etiqueta}</label>}
      {modo === 'texto'
        ? <input id={idInput} ref={inp} role="combobox" aria-autocomplete="list" aria-expanded={abierto} aria-controls={idLista} aria-activedescendant={abierto && items[activo] ? `${uid}-o${activo}` : undefined} required={requerido} autoFocus={autoFocus} maxLength={120} autoComplete="off" placeholder={placeholder} value={valor} onFocus={abrir} onClick={abrir} onChange={e => { onTexto(e.target.value); abrir() }} onKeyDown={tecla} />
        : <button id={idInput} type="button" className="combo-btn" aria-haspopup="listbox" aria-expanded={abierto} aria-label={ariaLabel || etiqueta} onClick={() => (abierto ? cerrar() : abrir())} onKeyDown={e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); abrir() } }}>
            {sel?.foto !== undefined && <span className="combo-foto">{sel.foto ? <img src={sel.foto} alt="" /> : <Icon n="productos" s={18} />}</span>}
            <span className="combo-sel">{sel?.label || placeholder}</span><Icon n="abajo" s={18} />
          </button>}
      {pie}
      {cuerpo}
    </div>
  )
}

// Cliente: escribe o elige; si no existe, «Crear cliente» sin salir del formulario.
export function ClienteCombo({ datos, texto, onCambio, etiqueta = 'Cliente', requerido, autoFocus, placeholder, clienteId }) {
  const { clave, recargar, aviso } = useSesion()
  const opciones = useMemo(() => (datos.clientes || []).map(c => { const d = statsCliente(c, datos).deuda; return { id: c.id, label: c.nombre, sub: c.telefono || 'Sin teléfono', tel: c.telefono || '', chip: d > 0 ? `Debe ${mxn(d)}` : null } }), [datos])
  const crear = { etiqueta: 'cliente', guardar: async (nombre, tel) => {
    try { const r = await api.guardarCliente(clave, { nombre, telefono: tel || null }); await recargar(); aviso('Cliente guardado'); return { id: r.id, label: nombre, tel } } catch (e) { aviso(e.message); return null }
  } }
  return (
    <Combo modo="texto" etiqueta={etiqueta} valor={texto} requerido={requerido} autoFocus={autoFocus} placeholder={placeholder} opciones={opciones} crear={crear} vacio="Aún no hay clientes"
      onTexto={v => { const m = opciones.find(o => quita(o.label) === quita(v).trim()); onCambio({ cliente: v, cliente_id: m?.id || null, tel: m?.tel || '' }) }}
      onElegir={o => onCambio({ cliente: o.label, cliente_id: o.id, tel: o.tel || '' })}
      pie={clienteId ? <small>Cliente guardado</small> : texto.trim() ? <small>Aún no es cliente guardado</small> : <small>Elige uno de tu lista o crea uno nuevo</small>} />
  )
}

// Producto del catálogo, con miniatura y precio.
export function ProductoCombo({ productos, valor, onElegir, etiqueta, otro = 'Otro / a la medida' }) {
  const opciones = useMemo(() => productos.map(p => ({ id: p.id, label: p.nombre, foto: fotoDe(p), precio: p.precio })), [productos])
  return <Combo modo="seleccion" etiqueta={etiqueta} ariaLabel="Producto del catálogo" elegido={valor || ''} opciones={opciones} top={{ id: '', label: otro, foto: null }} placeholder={otro} onElegir={o => onElegir(o.id)} vacio="No hay productos con ese nombre" />
}
