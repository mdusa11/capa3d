import { useEffect, useRef, useState } from 'react'
import { ESTADOS, COLOR, COLOR_PLACA, avance, estadoPago, totalPedido, costoPedido, num, mxn, fechaLarga, fotoDe, placasDeItem } from './calc'
import { Icon, Modal, Estado, Alerta, Progreso, Foto } from './ui'

function Pagado({ ped, onPago }) {
  const [ed, setEd] = useState(false), [v, setV] = useState('')
  const guardar = () => { setEd(false); v !== '' && num(v) !== num(ped.pagado) && onPago(ped.id, Math.max(num(v), 0)) }
  return ed
    ? <input className="pago-ed" type="number" min="0" step="any" inputMode="decimal" autoFocus value={v} onChange={e => setV(e.target.value)} onBlur={guardar}
        onKeyDown={e => { if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') { setV(''); setEd(false) } }} aria-label="Total pagado" />
    : <button className="pago-monto" onClick={() => { setV(String(num(ped.pagado))); setEd(true) }} title="Toca para editar">{mxn(ped.pagado)}<Icon n="editar" s={14} /></button>
}

function Pago({ ped, onPago, foco }) {
  const ep = estadoPago(ped), [abono, setAbono] = useState('')
  const ref = useRef(null)
  useEffect(() => { foco === 'pago' && ref.current?.scrollIntoView({ block: 'center' }) }, [foco])
  const sumar = e => { e.preventDefault(); const a = num(abono); if (a > 0) { onPago(ped.id, num(ped.pagado) + a); setAbono('') } }
  return (
    <section className="pago" ref={ref} aria-label="Pago">
      <div className="pago-cab">
        <span className={`chip-pago pg-${ep.tipo}`}>{ep.texto}</span>
        {ep.tipo === 'debe' && <button className="btn primario" onClick={() => onPago(ped.id, ep.tot)}><Icon n="check" s={18} />Ya pagó todo</button>}
      </div>
      <dl className="pago-num">
        <div><dt>Total</dt><dd>{mxn(ep.tot)}</dd></div>
        <div><dt>Anticipo</dt><dd>{mxn(ped.anticipo)}</dd></div>
        <div><dt>Pagado</dt><dd><Pagado key={ped.pagado} ped={ped} onPago={onPago} /></dd></div>
        <div><dt>Por cobrar</dt><dd className={ep.deb ? 'deb' : 'ok'}>{mxn(ep.deb)}</dd></div>
      </dl>
      {ep.tipo !== 'sin' && (
        <form className="abono" onSubmit={sumar}>
          <input type="number" min="0" step="any" inputMode="decimal" placeholder="Abono (MXN)" value={abono} onChange={e => setAbono(e.target.value)} aria-label="Monto del abono" />
          <button className="btn" disabled={num(abono) <= 0}>Registrar abono</button>
        </form>
      )}
    </section>
  )
}

export function Detalle({ ped, datos, foco, onCerrar, onEstado, onAvance, onEditar, onBorrar, onPago }) {
  const av = avance(ped), tot = totalPedido(ped), cost = costoPedido(ped, datos.productos, datos.ajustes)
  return (
    <Modal titulo={ped.cliente} onClose={onCerrar} ancho={620}>
      <div className="det-cab">
        <Estado e={ped.estado} /><Alerta ped={ped} />
        <span className="sub">Entrega: {fechaLarga(ped.entrega)}</span>
        {ped.telefono && <a className="tel" href={`tel:${ped.telefono}`}><Icon n="tel" s={15} />{ped.telefono}</a>}
      </div>
      <div className="seg est-sel" role="tablist" aria-label="Estado">
        {ESTADOS.map(e => <button key={e} role="tab" aria-selected={ped.estado === e} className={`st-${COLOR[e]}${ped.estado === e ? ' on' : ''}`} onClick={() => ped.estado !== e && onEstado(ped.id, e)}>{e}</button>)}
      </div>
      <div className="t-prog"><Progreso pct={av.pct} /><small>{av.hechas}/{av.total} piezas</small></div>
      <ul className="items">
        {ped.items.map(i => (
          <li key={i.id}>
            <Foto src={fotoDe(datos.productos.find(p => p.id === i.producto_id))} cls="foto it-foto" />
            <div className="it-t">
              <b>{i.cantidad} × {i.producto}</b>
              {i.personalizacion && <small>{i.personalizacion}</small>}
            </div>
            <span className="it-p">{i.precio_unitario == null ? '—' : mxn(i.cantidad * i.precio_unitario)}</span>
            <div className="paso" aria-label={`Avance de ${i.producto}`}>
              <button onClick={() => onAvance(i.id, i.hechas - 1)} disabled={i.hechas <= 0} aria-label="Menos"><Icon n="menos" s={16} /></button>
              <span><b>{i.hechas}</b>/{i.cantidad}</span>
              <button onClick={() => onAvance(i.id, i.hechas + 1)} disabled={i.hechas >= i.cantidad} aria-label="Más"><Icon n="mas" s={16} /></button>
            </div>
            <Progreso pct={(i.hechas / i.cantidad) * 100} color={i.hechas >= i.cantidad ? 'var(--verde)' : null} />
            {placasDeItem(datos.placas, i.id).length > 0 && (
              <div className="it-placas">
                {placasDeItem(datos.placas, i.id).map(({ placa, cantidad }) => (
                  <span key={placa.id} className={`chip-placa st-${COLOR_PLACA[placa.estado]}`} title={placa.estado}><Icon n="cola" s={13} />{placa.nombre} ×{cantidad}<em>{placa.estado}</em></span>
                ))}
              </div>
            )}
          </li>
        ))}
        {!ped.items.length && <li className="sub">Sin renglones.</li>}
      </ul>
      <Pago ped={ped} onPago={onPago} foco={foco} />
      {cost > 0 && <p className="calculo"><span>Costo est. <b>{mxn(cost)}</b></span><span>Ganancia est. <b>{mxn(tot - cost)}</b></span></p>}
      {ped.notas && <p className="notas">{ped.notas}</p>}
      <div className="form-pie">
        <button className="btn peligro" onClick={() => onBorrar(ped)}><Icon n="basura" s={18} />Borrar</button>
        <span className="esp" />
        <button className="btn primario" onClick={() => onEditar(ped)}><Icon n="editar" s={18} />Editar</button>
      </div>
    </Modal>
  )
}

const nuevoItem = () => ({ _k: Math.random(), producto: '', producto_id: null, cantidad: 1, personalizacion: '', precio_unitario: '', hechas: 0 })
const toForm = p => ({
  cliente: p?.cliente || '', telefono: p?.telefono || '', entrega: p?.entrega || '', estado: p?.estado || 'Pendiente',
  anticipo: p?.anticipo ?? '', pagado: p?.pagado ?? '', notas: p?.notas || '',
  items: p?.items?.length ? p.items.map(i => ({ ...i, _k: i.id, personalizacion: i.personalizacion || '', precio_unitario: i.precio_unitario ?? '' })) : [nuevoItem()],
})

export function Formulario({ ped, datos, onGuardar, onCerrar }) {
  const [f, setF] = useState(() => toForm(ped))
  const [busy, setBusy] = useState(false)
  const set = k => e => setF({ ...f, [k]: e.target.value })
  const setItem = (k, campo, v) => setF({ ...f, items: f.items.map(i => (i._k === k ? { ...i, [campo]: v } : i)) })
  const elegir = (k, id) => {
    const p = datos.productos.find(x => x.id === id)
    setF({ ...f, items: f.items.map(i => (i._k === k ? { ...i, producto_id: p ? p.id : null, producto: p ? p.nombre : i.producto, precio_unitario: p && p.precio != null ? p.precio : i.precio_unitario } : i)) })
  }
  const total = f.items.reduce((s, i) => s + num(i.cantidad) * num(i.precio_unitario), 0)
  const guardar = async e => {
    e.preventDefault(); setBusy(true)
    await onGuardar({
      ...(ped?.id ? { id: ped.id } : {}), cliente: f.cliente.trim(), telefono: f.telefono.trim() || null, entrega: f.entrega || null, estado: f.estado,
      anticipo: num(f.anticipo), pagado: num(f.pagado), notas: f.notas.trim() || null,
      items: f.items.filter(i => i.producto.trim()).map(i => ({
        ...(i.id ? { id: i.id } : {}), producto_id: i.producto_id, producto: i.producto.trim(), cantidad: Math.max(1, Math.round(num(i.cantidad, 1))),
        personalizacion: i.personalizacion.trim() || null, precio_unitario: i.precio_unitario === '' ? null : +i.precio_unitario, hechas: Math.min(i.hechas || 0, Math.max(1, Math.round(num(i.cantidad, 1)))),
      })),
    })
    setBusy(false)
  }
  return (
    <Modal titulo={ped?.id ? 'Editar pedido' : 'Nuevo pedido'} onClose={onCerrar} ancho={720}>
      <form onSubmit={guardar} className="form">
        <div className="dos">
          <label>Cliente<input required maxLength={120} value={f.cliente} onChange={set('cliente')} autoFocus /></label>
          <label>Teléfono (opcional)<input type="tel" maxLength={40} value={f.telefono} onChange={set('telefono')} /></label>
          <label>Fecha de entrega<input type="date" value={f.entrega} onChange={set('entrega')} /></label>
          <label>Estado<select value={f.estado} onChange={set('estado')}>{ESTADOS.map(e => <option key={e}>{e}</option>)}</select></label>
          <label>Anticipo (MXN)<input type="number" min="0" step="any" inputMode="decimal" value={f.anticipo} onChange={set('anticipo')} /></label>
          <label>Pagado (MXN)<input type="number" min="0" step="any" inputMode="decimal" value={f.pagado} onChange={set('pagado')} /><small>Total que ya te pagó hasta hoy</small></label>
        </div>
        <fieldset className="renglones">
          <legend>Renglones</legend>
          {f.items.map(i => (
            <div key={i._k} className="renglon-w">
            <Foto src={fotoDe(datos.productos.find(p => p.id === i.producto_id))} cls="foto reng-foto" />
            <div className="renglon">
              <select value={i.producto_id || ''} onChange={e => elegir(i._k, e.target.value)} aria-label="Producto del catálogo">
                <option value="">Otro / a la medida</option>
                {datos.productos.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              </select>
              <input placeholder="Producto" value={i.producto} onChange={e => setItem(i._k, 'producto', e.target.value)} aria-label="Producto" />
              <input className="n" type="number" min="1" inputMode="numeric" value={i.cantidad} onChange={e => setItem(i._k, 'cantidad', e.target.value)} aria-label="Cantidad" />
              <input className="pr" type="number" min="0" step="any" inputMode="decimal" placeholder="Precio c/u" value={i.precio_unitario} onChange={e => setItem(i._k, 'precio_unitario', e.target.value)} aria-label="Precio unitario" />
              <input className="pers" placeholder="Personalización (nombres…)" value={i.personalizacion} onChange={e => setItem(i._k, 'personalizacion', e.target.value)} aria-label="Personalización" />
              <button type="button" className="icono" onClick={() => setF({ ...f, items: f.items.filter(x => x._k !== i._k) })} aria-label="Quitar renglón"><Icon n="basura" s={18} /></button>
            </div>
            </div>
          ))}
          <button type="button" className="btn" onClick={() => setF({ ...f, items: [...f.items, nuevoItem()] })}><Icon n="mas" s={18} />Agregar renglón</button>
        </fieldset>
        <label>Notas<textarea rows="3" maxLength={4000} value={f.notas} onChange={set('notas')} /></label>
        <div className="form-pie">
          <b className="total">Total {mxn(total)}</b>
          <span className="esp" />
          <button type="button" className="btn" onClick={onCerrar}>Cancelar</button>
          <button className="btn primario" disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </form>
    </Modal>
  )
}
