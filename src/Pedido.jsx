import { useEffect, useMemo, useRef, useState } from 'react'
import { ESTADOS, COLOR, COLOR_PLACA, avance, avanceItem, tienePiezas, estadoPago, totalPedido, costoPedido, num, mxn, fechaLarga, fotoDe, placasDeItem } from './calc'
import { Icon, Modal, Estado, Alerta, Progreso, Foto } from './ui'
import { PiezasEditor, aApi, aForm, desdePlantilla, piezaNueva } from './Piezas'
import { api } from './api'
import { useSesion } from './ctx'
import { confeti } from './fx'
import { FORMAS } from './negocio'
import { ListaPagos, Seguimiento } from './Extras'
import { GaleriaPedido } from './Galeria'
import { ClienteCombo, ProductoCombo } from './Combo'
import { entregaSugerida } from './extras2'

function Pagado({ ped, onPago }) {
  const [ed, setEd] = useState(false), [v, setV] = useState('')
  const guardar = () => { setEd(false); v !== '' && num(v) !== num(ped.pagado) && onPago(ped.id, Math.max(num(v), 0)) }
  return ed
    ? <input className="pago-ed" type="number" min="0" step="any" inputMode="decimal" autoFocus value={v} onChange={e => setV(e.target.value)} onBlur={guardar}
        onKeyDown={e => { if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') { setV(''); setEd(false) } }} aria-label="Total pagado" />
    : <button className="pago-monto" onClick={() => { setV(String(num(ped.pagado))); setEd(true) }} title="Toca para editar">{mxn(ped.pagado)}<Icon n="editar" s={14} /></button>
}

function Pago({ ped, pagos, onPago, onCondonar, foco }) {
  const { clave, op } = useSesion()
  const ep = estadoPago(ped), [abono, setAbono] = useState(''), [forma, setForma] = useState('Efectivo')
  const ref = useRef(null)
  useEffect(() => { foco === 'pago' && ref.current?.scrollIntoView({ block: 'center' }) }, [foco])
  const registrar = async monto => { const ok = await op(() => api.registrarPago(clave, ped.id, monto, forma, null), 'Pago registrado'); ok && ep.deb > 0 && monto >= ep.deb && confeti() }
  const sumar = e => { e.preventDefault(); const a = num(abono); if (a > 0) { registrar(a); setAbono('') } }
  return (
    <section className="pago" ref={ref} aria-label="Pago">
      <div className="pago-cab">
        <span className={`chip-pago pg-${ep.tipo}`}>{ep.texto}</span>
        {ep.tipo === 'debe' && <button className="btn primario" onClick={() => registrar(ep.deb)}><Icon n="check" s={18} />Ya pagó todo</button>}
        {ep.tipo === 'debe' && onCondonar && <button className="btn" onClick={() => confirm(`¿Condonar los ${mxn(ep.deb)} que faltan? No contarán como ingreso.`) && onCondonar(ped.id, ep.cond + ep.deb)}>Condonar {mxn(ep.deb)}</button>}
      </div>
      <dl className="pago-num">
        <div><dt>Total</dt><dd>{mxn(ep.tot)}</dd></div>
        <div><dt>Anticipo</dt><dd>{mxn(ped.anticipo)}</dd></div>
        <div><dt>Pagado</dt><dd><Pagado key={ped.pagado} ped={ped} onPago={onPago} /></dd></div>
        {ep.cond > 0 && <div><dt>Condonado</dt><dd>{mxn(ep.cond)} {onCondonar && <button className="link" onClick={() => onCondonar(ped.id, 0)}>Quitar</button>}</dd></div>}
        <div><dt>Por cobrar</dt><dd className={ep.deb ? 'deb' : 'ok'}>{mxn(ep.deb)}</dd></div>
      </dl>
      {ep.tipo !== 'sin' && (
        <form className="abono" onSubmit={sumar}>
          <input type="number" min="0" step="any" inputMode="decimal" placeholder="Abono (MXN)" value={abono} onChange={e => setAbono(e.target.value)} aria-label="Monto del abono" />
          <select value={forma} onChange={e => setForma(e.target.value)} aria-label="Forma de pago">{FORMAS.map(f => <option key={f}>{f}</option>)}</select>
          <button className="btn" disabled={num(abono) <= 0}>Registrar abono</button>
        </form>
      )}
      <ListaPagos ped={ped} pagos={pagos} />
    </section>
  )
}

function Piezas({ i, placas, onAvancePieza }) {
  return (
    <ul className="piezas" aria-label={`Piezas de ${i.producto}`}>
      {i.piezas.map(z => {
        const listo = z.hechas >= z.cantidad, ps = placasDeItem(placas, i.id, z.id)
        return (
          <li key={z.id} className={listo ? 'listo' : ''}>
            {z.cantidad === 1
              ? <button className={`check-pz${listo ? ' on' : ''}`} role="checkbox" aria-checked={listo} aria-label={`${z.nombre}: ${listo ? 'hecha' : 'pendiente'}`} onClick={() => onAvancePieza(z.id, listo ? 0 : 1)}>{listo && <Icon n="check" s={20} />}</button>
              : <span className="paso paso-pz">
                  <button onClick={() => onAvancePieza(z.id, z.hechas - 1)} disabled={z.hechas <= 0} aria-label={`Menos ${z.nombre}`}><Icon n="menos" s={16} /></button>
                  <span><b>{z.hechas}</b>/{z.cantidad}</span>
                  <button onClick={() => onAvancePieza(z.id, z.hechas + 1)} disabled={listo} aria-label={`Más ${z.nombre}`}><Icon n="mas" s={16} /></button>
                </span>}
            <span className="pz-t">
              <b>{z.nombre}</b>
              {z.color && <small className="chip-color">{z.color}</small>}
              {ps.map(({ placa }) => <small key={placa.id} className={`chip-placa st-${COLOR_PLACA[placa.estado]}`} title={placa.estado}><Icon n="cola" s={12} />{placa.nombre}</small>)}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

export function Detalle({ ped, datos, foco, onCerrar, onEstado, onAvance, onAvancePieza, onEditar, onBorrar, onPago, onCondonar, onEtiqueta, onDuplicar }) {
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
            {tienePiezas(i)
              ? <span className="set-cuenta" aria-label={`Avance de ${i.producto}`}><b>{avanceItem(i).hechas}</b>/{avanceItem(i).total} piezas</span>
              : <div className="paso" aria-label={`Avance de ${i.producto}`}>
                  <button onClick={() => onAvance(i.id, i.hechas - 1)} disabled={i.hechas <= 0} aria-label="Menos"><Icon n="menos" s={16} /></button>
                  <span><b>{i.hechas}</b>/{i.cantidad}</span>
                  <button onClick={() => onAvance(i.id, i.hechas + 1)} disabled={i.hechas >= i.cantidad} aria-label="Más"><Icon n="mas" s={16} /></button>
                </div>}
            <Progreso pct={avanceItem(i).total ? (avanceItem(i).hechas / avanceItem(i).total) * 100 : 0} color={avanceItem(i).hechas >= avanceItem(i).total ? 'var(--verde)' : null} />
            {tienePiezas(i) && <Piezas i={i} placas={datos.placas} onAvancePieza={onAvancePieza} />}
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
      <Pago ped={ped} pagos={datos.pagos} onPago={onPago} onCondonar={onCondonar} foco={foco} />
      {cost > 0 && <p className="calculo"><span>Costo est. <b>{mxn(cost)}</b></span><span>Ganancia est. <b>{mxn(tot - cost)}</b></span></p>}
      {ped.notas && <p className="notas">{ped.notas}</p>}
      <Seguimiento ped={ped} datos={datos} />
      {ped.estado === 'Entregado' && <GaleriaPedido ped={ped} />}
      <div className="form-pie">
        <button className="btn peligro" onClick={() => onBorrar(ped)}><Icon n="basura" s={18} />Borrar</button>
        <span className="esp" />
        {onDuplicar && <button className="btn" onClick={() => onDuplicar(ped)}><Icon n="copiar2" s={18} />Duplicar</button>}
        {onEtiqueta && <button className="btn" onClick={() => onEtiqueta(ped)}><Icon n="etiqueta" s={18} />Etiqueta</button>}
        <button className="btn primario" onClick={() => onEditar(ped)}><Icon n="editar" s={18} />Editar</button>
      </div>
    </Modal>
  )
}

const nuevoItem = () => ({ _k: Math.random(), producto: '', producto_id: null, cantidad: 1, personalizacion: '', precio_unitario: '', hechas: 0, piezas: [] })
const toForm = p => ({
  cliente: p?.cliente || '', cliente_id: p?.cliente_id || null, telefono: p?.telefono || '', entrega: p?.entrega || '', estado: p?.estado || 'Pendiente',
  anticipo: p?.anticipo ?? '', pagado: p?.pagado ?? '', notas: p?.notas || '',
  items: p?.items?.length ? p.items.map(i => ({ ...i, _k: i.id || Math.random(), personalizacion: i.personalizacion || '', precio_unitario: i.precio_unitario ?? '', piezas: aForm(i.piezas) })) : [nuevoItem()],
})

export const siguienteNumero = pedidos => 1 + Math.max(0, ...pedidos.map(p => +((p.cliente || '').match(/^\s*pedido\s*(\d+)/i)?.[1] || 0)))
const RE_NUM = /^\s*pedido\s*\d+\s*-?\s*/i
const conCliente = (nombre, nuevo, viejo) => {
  const esc = t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  if (viejo && new RegExp(`\\s*-?\\s*${esc(viejo)}\\s*$`, 'i').test(nombre)) nombre = nombre.replace(new RegExp(`\\s*-?\\s*${esc(viejo)}\\s*$`, 'i'), '')
  if (!nuevo || nombre.toLowerCase().includes(nuevo.toLowerCase())) return nombre
  return `${nombre.trim().replace(/\s*-$/, '')} - ${nuevo}`
}

export function Formulario({ ped, datos, onGuardar, onCerrar }) {
  const [f, setF] = useState(() => {
    const b = toForm(ped), clienteTxt = (datos.clientes || []).find(c => c.id === b.cliente_id)?.nombre || ''
    if (!ped?.id) { const pre = `Pedido ${siguienteNumero(datos.pedidos)} - `; b.cliente = b.cliente ? pre + b.cliente.replace(RE_NUM, '') : pre }
    return { ...b, clienteTxt }
  })
  const [busy, setBusy] = useState(false)
  const set = k => e => setF({ ...f, [k]: e.target.value })
  const setItem = (k, campo, v) => setF({ ...f, items: f.items.map(i => (i._k === k ? { ...i, [campo]: v, ...(campo === 'cantidad' ? { piezas: i.piezas.map(z => (z._por ? { ...z, cantidad: z._por * Math.max(1, num(v, 1)) } : z)) } : {}) } : i)) })
  const elegir = (k, id) => {
    const p = datos.productos.find(x => x.id === id)
    setF({ ...f, items: f.items.map(i => (i._k === k ? { ...i, producto_id: p ? p.id : null, producto: p ? p.nombre : i.producto, precio_unitario: p && p.precio != null ? p.precio : i.precio_unitario, piezas: p?.piezas?.length && !i.piezas.some(z => z.id) ? desdePlantilla(p, i.cantidad) : i.piezas } : i)) })
  }
  const total = f.items.reduce((s, i) => s + num(i.cantidad) * num(i.precio_unitario), 0)
  const sug = useMemo(() => entregaSugerida(datos, f.items.map(i => i.producto_id)), [datos, f.items])
  const guardar = async e => {
    e.preventDefault(); setBusy(true)
    await onGuardar({
      ...(ped?.id ? { id: ped.id } : {}), cliente: f.cliente.trim(), cliente_id: f.cliente_id, telefono: f.telefono.trim() || null, entrega: f.entrega || null, estado: f.estado,
      anticipo: num(f.anticipo), pagado: num(f.pagado), notas: f.notas.trim() || null,
      items: f.items.filter(i => i.producto.trim()).map(i => ({
        ...(i.id ? { id: i.id } : {}), producto_id: i.producto_id, producto: i.producto.trim(), cantidad: Math.max(1, Math.round(num(i.cantidad, 1))),
        personalizacion: i.personalizacion.trim() || null, precio_unitario: i.precio_unitario === '' ? null : +i.precio_unitario, hechas: Math.min(i.hechas || 0, Math.max(1, Math.round(num(i.cantidad, 1)))), piezas: aApi(i.piezas),
      })),
    })
    setBusy(false)
  }
  return (
    <Modal titulo={ped?.id ? 'Editar pedido' : ped?.duplicado ? 'Duplicar pedido' : 'Nuevo pedido'} onClose={onCerrar} ancho={720}>
      <form onSubmit={guardar} className="form">
        <div className="dos">
          <label>Nombre del pedido<input required maxLength={120} placeholder="Pedido 18 - Muñecos - Alex" value={f.cliente} onChange={set('cliente')} autoFocus={!ped?.id} /></label>
          <ClienteCombo datos={datos} texto={f.clienteTxt} clienteId={f.cliente_id} placeholder="Busca o crea un cliente" onCambio={c => setF(x => ({ ...x, clienteTxt: c.cliente, cliente_id: c.cliente_id, cliente: c.cliente_id ? conCliente(x.cliente, c.cliente, x.cliente_id && x.clienteTxt) : x.cliente, telefono: c.tel && !x.telefono ? c.tel : x.telefono }))} />
          <label>Teléfono (opcional)<input type="tel" maxLength={40} value={f.telefono} onChange={set('telefono')} /></label>
          <label>Fecha de entrega<input type="date" value={f.entrega} onChange={set('entrega')} />
            {sug && f.entrega !== sug.fecha && <small>Sugerida: {fechaLarga(sug.fecha)} (según tus entregas y la cola). <button type="button" className="link" onClick={() => setF(x => ({ ...x, entrega: sug.fecha }))}>Usar</button></small>}
          </label>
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
              <ProductoCombo productos={datos.productos} valor={i.producto_id} onElegir={id => elegir(i._k, id)} />
              <input placeholder="Producto" value={i.producto} onChange={e => setItem(i._k, 'producto', e.target.value)} aria-label="Producto" />
              <input className="n" type="number" min="1" inputMode="numeric" value={i.cantidad} onChange={e => setItem(i._k, 'cantidad', e.target.value)} aria-label="Cantidad" />
              <input className="pr" type="number" min="0" step="any" inputMode="decimal" placeholder="Precio c/u" value={i.precio_unitario} onChange={e => setItem(i._k, 'precio_unitario', e.target.value)} aria-label="Precio unitario" />
              <input className="pers" placeholder="Personalización (nombres…)" value={i.personalizacion} onChange={e => setItem(i._k, 'personalizacion', e.target.value)} aria-label="Personalización" />
              <button type="button" className="icono" onClick={() => setF({ ...f, items: f.items.filter(x => x._k !== i._k) })} aria-label="Quitar renglón"><Icon n="basura" s={18} /></button>
              {i.piezas.length > 0
                ? <div className="reng-piezas"><span className="foto-t">Piezas de este renglón ({i.piezas.reduce((s, z) => s + num(z.cantidad, 1), 0)})</span><PiezasEditor lista={i.piezas} onChange={l => setItem(i._k, 'piezas', l)} /></div>
                : <button type="button" className="btn dividir" onClick={() => setItem(i._k, 'piezas', [piezaNueva()])}><Icon n="mas" s={16} />Dividir en piezas</button>}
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
