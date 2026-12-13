import { useMemo, useState } from 'react'
import { anticipoAj, calcCot, entregaEstimada, fechaLarga, fmtDur, fmtG, iso, margenObjAj, mxn, mxn2, num, nuevoRenglonCot, redondeoAj, telWhatsApp, textoWhatsApp, unidadCot, nombreRollo } from './calc'
import { aApi, desdePlantilla } from './Piezas'
import { ClienteCombo, ProductoCombo } from './Combo'
import { Icon, Vacio, motion, AnimatePresence } from './ui'
import Solicitudes from './Solicitudes'
import { clientePorTelefono, entregaSugerida, fmtDias, solicitudesNuevas } from './extras2'

const ESTADOS_COT = ['Enviada', 'Aceptada', 'Rechazada']
const CLASE_COT = { Enviada: 'st-ent', Aceptada: 'st-listo', Rechazada: 'st-canc' }
const cfgInicial = aj => ({ descuento: '', margen: String(margenObjAj(aj)), redondeo: String(redondeoAj(aj)), anticipo_pct: String(anticipoAj(aj)) })
const limpiar = r => ({ ...r, _k: undefined, piezas: (r.piezas || []).map(z => ({ ...z, _k: undefined })) })
const aRenglon = r => ({ ...nuevoRenglonCot(), ...r, _k: Math.random(), piezas: (r.piezas || []).map(z => ({ ...z, _k: Math.random() })) })

// Pedido a partir de una cotización: precios con el descuento aplicado y piezas copiadas (plantilla del producto o las capturadas).
export function pedidoDesdeCot({ cliente, cliente_id, telefono, renglones, cfg }, datos) {
  const c = calcCot(renglones, cfg, datos.ajustes, datos.rollos), e = entregaEstimada(datos, c.horas)
  return {
    cliente: cliente.trim() || 'Sin nombre', cliente_id: cliente_id || null, telefono: telefono.trim() || null, entrega: c.horas > 0 ? iso(new Date(e.fin)) : null, estado: 'Pendiente',
    anticipo: c.anticipo, pagado: 0, notas: 'Creado desde una cotización.',
    items: renglones.map((r, i) => {
      const prod = datos.productos.find(p => p.id === r.producto_id), n = c.lineas[i].c
      const plantilla = prod?.piezas?.length ? aApi(desdePlantilla(prod, n)) : (r.piezas || []).filter(z => z.nombre?.trim()).map(z => ({ nombre: z.nombre.trim(), cantidad: Math.max(1, num(z.cantidad, 1)) * n, color: z.color || null, hechas: 0 }))
      return {
        producto_id: prod?.id || null, producto: r.nombre.trim() || 'Pieza', cantidad: n, personalizacion: r.personalizacion?.trim() || null,
        precio_unitario: Math.round(c.lineas[i].precioU * (1 - c.dpct / 100) * 100) / 100, hechas: 0, piezas: plantilla,
      }
    }),
  }
}

// Renglón del cotizador a partir de un producto del catálogo (gramos, horas, extras, precio y piezas de la plantilla).
const desdeProducto = (r, p) => (p
  ? { ...r, producto_id: p.id, nombre: p.nombre, modo: 'unidad', gramos: p.gramos ?? '', horas: p.horas ?? '', extras: p.otros ?? '', precio_cat: p.precio ?? '', precio: '',
      piezas: (p.piezas || []).map(z => ({ _k: Math.random(), nombre: z.nombre, cantidad: z.cantidad, color: z.color || '', gramos: '', horas: '' })) }
  : { ...r, producto_id: null, precio_cat: '' })

function PiezasCot({ r, onChange }) {
  const set = (k, campo, v) => onChange(r.piezas.map(z => (z._k === k ? { ...z, [campo]: v } : z)))
  return (
    <div className="cot-piezas">
      {r.piezas.map(z => (
        <div key={z._k} className="cot-pz">
          <input className="pz-n" placeholder="Pieza" maxLength={80} value={z.nombre} onChange={e => set(z._k, 'nombre', e.target.value)} aria-label="Nombre de la pieza" />
          <input type="number" min="1" inputMode="numeric" value={z.cantidad} onChange={e => set(z._k, 'cantidad', e.target.value)} aria-label="Cantidad por unidad" title="Cantidad por unidad" />
          <input type="number" min="0" step="any" inputMode="decimal" placeholder="g" value={z.gramos ?? ''} onChange={e => set(z._k, 'gramos', e.target.value)} aria-label="Gramos por pieza" />
          <input type="number" min="0" step="any" inputMode="decimal" placeholder="h" value={z.horas ?? ''} onChange={e => set(z._k, 'horas', e.target.value)} aria-label="Horas por pieza" />
          <button type="button" className="icono" onClick={() => onChange(r.piezas.filter(x => x._k !== z._k))} aria-label="Quitar pieza"><Icon n="x" s={18} /></button>
        </div>
      ))}
      <div className="cot-pz-pie">
        <button type="button" className="btn" onClick={() => onChange([...r.piezas, { _k: Math.random(), nombre: '', cantidad: 1, color: '', gramos: '', horas: '' }])}><Icon n="mas" s={16} />{r.piezas.length ? 'Otra pieza' : 'Dividir en piezas'}</button>
        {r.piezas.length > 0 && <small>Cantidad por unidad · gramos (g) y horas (h) de cada pieza. Si los dejas vacíos se usan los totales del renglón.</small>}
      </div>
    </div>
  )
}

function Renglon({ r, l, productos, rollos, onCambio, onQuitar, onCrearProducto }) {
  const set = campo => e => onCambio({ ...r, [campo]: e.target.value })
  const placa = r.modo === 'placa'
  const elegir = id => {
    const p = productos.find(x => x.id === id)
    onCambio(desdeProducto(r, p))
  }
  const u = unidadCot(r), ganU = l.precioU - l.costoU
  return (
    <article className="cot-reng">
      <div className="cot-fila-1">
        <div className="cot-prod"><ProductoCombo etiqueta="Producto del catálogo" productos={productos} valor={r.producto_id} onElegir={elegir} otro="Pieza nueva / a la medida" /></div>
        <label className="cot-cant">Cantidad<input type="number" min="1" inputMode="numeric" value={r.cantidad} onChange={set('cantidad')} /></label>
        <button type="button" className="icono cot-x" onClick={onQuitar} aria-label="Quitar renglón"><Icon n="basura" s={18} /></button>
      </div>
      <label>Descripción<input maxLength={120} value={r.nombre} onChange={set('nombre')} placeholder="Esfera con nombre, llavero 8 cm…" /></label>
      <div className="seg" role="tablist" aria-label="Cómo capturas gramos y horas">
        <button type="button" role="tab" aria-selected={!placa} className={!placa ? 'on' : ''} onClick={() => onCambio({ ...r, modo: 'unidad' })}>Por unidad</button>
        <button type="button" role="tab" aria-selected={placa} className={placa ? 'on' : ''} onClick={() => onCambio({ ...r, modo: 'placa', piezas: [] })}>Total de la placa</button>
      </div>
      <div className="tres">
        <label>{placa ? 'Gramos de la placa' : 'Gramos c/u'}<input type="number" min="0" step="any" inputMode="decimal" value={r.gramos} onChange={set('gramos')} /></label>
        <label>{placa ? 'Horas de la placa' : 'Horas c/u'}<input type="number" min="0" step="any" inputMode="decimal" value={r.horas} onChange={set('horas')} /></label>
        <label>Extras c/u (MXN)<input type="number" min="0" step="any" inputMode="decimal" value={r.extras} onChange={set('extras')} /></label>
      </div>
      <small className="cot-ayuda">Extras: pintura, imanes, argollas, NFC, empaque.{placa ? ` Se reparte entre ${Math.max(1, num(r.cantidad, 1))}: ${fmtG(u.gramos)} y ${Math.round(u.horas * 60)} min por pieza.` : ''}</small>
      {!placa && <PiezasCot r={r} onChange={piezas => onCambio({ ...r, piezas })} />}
      <label>Filamento
        <select value={r.rollo_id || ''} onChange={set('rollo_id')}>
          <option value="">Costo por kg de Ajustes</option>
          {rollos.filter(x => x.activo && x.costo != null).map(x => <option key={x.id} value={x.id}>{nombreRollo(x)} · {mxn2(x.costo / x.peso_g)}/g</option>)}
        </select>
      </label>
      <div className="cot-precio">
        <label>Precio c/u ({l.origen})
          <input type="number" min="0" step="any" inputMode="decimal" value={r.precio} onChange={set('precio')} placeholder={String(l.origen === 'manual' ? '' : l.precioU)} />
        </label>
        <dl>
          <div><dt>Costo c/u</dt><dd>{mxn2(l.costoU)}</dd></div>
          <div><dt>Sugerido c/u</dt><dd>{l.sugeridoU ? mxn(l.sugeridoU) : '—'}</dd></div>
          <div><dt>Ganancia c/u</dt><dd className={ganU < 0 ? 'deb' : 'ok'}>{l.costoU || l.precioU ? mxn2(ganU) : '—'}</dd></div>
          <div><dt>Subtotal</dt><dd><b>{mxn(l.subtotal)}</b></dd></div>
        </dl>
      </div>
      {!r.producto_id && r.nombre.trim() && (u.gramos > 0 || u.horas > 0) && (
        <button type="button" className="btn cot-guardar-prod" onClick={async () => {
          const id = await onCrearProducto({ nombre: r.nombre.trim(), precio: l.precioU || null, gramos: u.gramos || null, horas: u.horas || null, otros: num(r.extras) || null, piezas: aApi(r.piezas).map(z => ({ nombre: z.nombre, cantidad: z.cantidad, color: z.color })) })
          if (id) onCambio({ ...r, producto_id: id, precio_cat: l.precioU, precio: '' })
        }}><Icon n="productos" s={16} />Guardar como producto</button>
      )}
    </article>
  )
}

function Guardadas({ datos, onAbrir, onEstado, onBorrar, onConvertir, onCopiar }) {
  const lista = datos.cotizaciones || []
  if (!lista.length) return <Vacio titulo="Sin cotizaciones guardadas" texto="Arma una cotización y pulsa «Guardar cotización» para llevar el seguimiento de las que mandaste." />
  return (
    <div className="cot-lista">
      <AnimatePresence initial={false}>
        {lista.map(q => (
          <motion.article layout="position" key={q.id} className={`cot-card ${CLASE_COT[q.estado]}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <div className="p-cab">
              <div><span className={`badge ${CLASE_COT[q.estado]}`}><i />{q.estado}</span><h3>{q.cliente}</h3></div>
              <b className="cot-total">{mxn(q.total)}</b>
            </div>
            <p className="sub cot-res">{(q.renglones || []).map(r => `${r.cantidad} ${r.nombre || 'Pieza'}`).join(' · ') || 'Sin renglones'}</p>
            <small>{fechaLarga(q.creado.slice(0, 10))}{q.telefono ? ` · ${q.telefono}` : ''}</small>
            <div className="seg" role="tablist" aria-label="Estado de la cotización">
              {ESTADOS_COT.map(e => <button key={e} role="tab" aria-selected={q.estado === e} className={q.estado === e ? 'on' : ''} onClick={() => q.estado !== e && onEstado(q.id, e)}>{e}</button>)}
            </div>
            <div className="cot-acc">
              <button className="btn" onClick={() => onAbrir(q)}><Icon n="editar" s={16} />Abrir</button>
              <button className="btn" onClick={() => onCopiar(q)}><Icon n="copiar2" s={16} />Copiar</button>
              {q.estado !== 'Aceptada' && <button className="btn primario" onClick={() => onConvertir(q)}><Icon n="check" s={16} />Convertir en pedido</button>}
              <button className="icono" onClick={() => onBorrar(q)} aria-label={`Borrar cotización de ${q.cliente}`}><Icon n="basura" s={18} /></button>
            </div>
          </motion.article>
        ))}
      </AnimatePresence>
    </div>
  )
}

export default function Cotizador({ datos, inicial = 'nueva', onGuardar, onEstado, onBorrar, onConvertir, onEstadoSolicitud, onCrearProducto, onAjustes, onAviso }) {
  const aj = datos.ajustes, rollos = datos.rollos || []
  const [tab, setTab] = useState(inicial)
  const [solId, setSolId] = useState(null)
  const nSol = solicitudesNuevas(datos).length
  const [cliente, setCliente] = useState('')
  const [telefono, setTelefono] = useState('')
  const [clienteId, setClienteId] = useState(null)
  const [renglones, setRenglones] = useState(() => [nuevoRenglonCot()])
  const [cfg, setCfg] = useState(() => cfgInicial(aj))
  const [editId, setEditId] = useState(null)
  const [busy, setBusy] = useState(false)
  const c = useMemo(() => calcCot(renglones, cfg, aj, rollos), [renglones, cfg, aj, rollos])
  const e = useMemo(() => entregaEstimada(datos, c.horas), [datos, c.horas])
  const sug = useMemo(() => entregaSugerida(datos, renglones.map(r => r.producto_id)), [datos, renglones])
  const texto = textoWhatsApp({ cliente: cliente.trim(), renglones, c, entrega: e.fin, horas: c.horas })
  const falta = !num(aj.costo_kg) || !num(aj.costo_hora)
  const hayRenglones = renglones.some(r => r.nombre.trim() || r.producto_id)
  const setC = k => ev => setCfg({ ...cfg, [k]: ev.target.value })
  const cambio = (k, r) => setRenglones(l => l.map(x => (x._k === k ? r : x)))

  const copiarTexto = async t => {
    try { await navigator.clipboard.writeText(t); onAviso('Texto copiado: pégalo en WhatsApp') }
    catch { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); onAviso('Texto copiado: pégalo en WhatsApp') } catch { onAviso('No se pudo copiar') } a.remove() }
  }
  const whatsapp = (t, tel) => window.open(`https://wa.me/${telWhatsApp(tel)}?text=${encodeURIComponent(t)}`, '_blank', 'noopener')
  const payload = () => ({
    ...(editId ? { id: editId } : {}), cliente: cliente.trim(), cliente_id: clienteId, telefono: telefono.trim() || null, total: Math.round(c.total * 100) / 100,
    config: { descuento: num(cfg.descuento), margen: num(cfg.margen), redondeo: num(cfg.redondeo), anticipo_pct: num(cfg.anticipo_pct) },
    renglones: renglones.filter(r => r.nombre.trim() || r.producto_id).map(limpiar).map((r, i) => ({ ...r, precio_unitario: c.lineas[i]?.precioU, costo_unitario: Math.round((c.lineas[i]?.costoU || 0) * 100) / 100 })),
  })
  const guardar = async () => { setBusy(true); const id = await onGuardar(payload()); if (id) setEditId(id); setBusy(false) }
  const limpiarTodo = () => { setSolId(null); setCliente(''); setClienteId(null); setTelefono(''); setRenglones([nuevoRenglonCot()]); setCfg(cfgInicial(aj)); setEditId(null) }
  // Carga el carrito del catálogo como cotización: el panel pone los precios del catálogo. El cliente se liga por teléfono si ya existe.
  const desdeSolicitud = s => {
    const cli = clientePorTelefono(datos.clientes, s.telefono)
    setCliente(cli?.nombre || s.nombre || ''); setClienteId(cli?.id || null); setTelefono(s.telefono || '')
    setRenglones(s.renglones.map(x => { const p = datos.productos.find(q => q.id === x.producto_id); return { ...desdeProducto({ ...nuevoRenglonCot(), nombre: x.nombre }, p), cantidad: x.cantidad, personalizacion: x.personalizacion || '' } }))
    setCfg(cfgInicial(aj)); setEditId(null); setSolId(s.id); setTab('nueva'); scrollTo({ top: 0 })
  }
  const abrir = q => {
    setCliente(q.cliente === 'Sin nombre' ? '' : q.cliente); setClienteId(q.cliente_id || null); setTelefono(q.telefono || ''); setRenglones(q.renglones.length ? q.renglones.map(aRenglon) : [nuevoRenglonCot()])
    setCfg({ ...cfgInicial(aj), ...Object.fromEntries(Object.entries(q.config || {}).map(([k, v]) => [k, String(v)])), descuento: q.config?.descuento ? String(q.config.descuento) : '' })
    setEditId(q.id); setTab('nueva'); scrollTo({ top: 0 })
  }
  const desdeGuardada = q => {
    const rs = q.renglones.map(aRenglon), cf = { ...cfgInicial(aj), ...Object.fromEntries(Object.entries(q.config || {}).map(([k, v]) => [k, String(v)])) }
    return { rs, cf, cl: calcCot(rs, cf, aj, rollos) }
  }
  const textoDe = q => { const { rs, cl } = desdeGuardada(q); return textoWhatsApp({ cliente: q.cliente === 'Sin nombre' ? '' : q.cliente, renglones: rs, c: cl, entrega: entregaEstimada(datos, cl.horas).fin, horas: cl.horas }) }
  const convertir = async q => {
    const d = q ? desdeGuardada(q) : null
    const ped = pedidoDesdeCot(q ? { cliente: q.cliente === 'Sin nombre' ? '' : q.cliente, cliente_id: q.cliente_id, telefono: q.telefono || '', renglones: d.rs, cfg: d.cf } : { cliente, cliente_id: clienteId, telefono, renglones: renglones.filter(r => r.nombre.trim() || r.producto_id), cfg }, datos)
    if (!ped.items.length) return
    let id = q?.id
    if (!q) { setBusy(true); id = await onGuardar(payload()); setBusy(false); if (!id) return }
    if (await onConvertir(ped, id, solId)) limpiarTodo()
  }

  return (
    <div>
      <div className="enc">
        <div><h1>Cotizador</h1><p className="sub">Saca el precio rápido y contesta por WhatsApp</p></div>
        <div className="seg" role="tablist" aria-label="Vista">
          <button role="tab" aria-selected={tab === 'nueva'} className={tab === 'nueva' ? 'on' : ''} onClick={() => setTab('nueva')}>{editId ? 'Editando' : 'Nueva'}</button>
          <button role="tab" aria-selected={tab === 'guardadas'} className={tab === 'guardadas' ? 'on' : ''} onClick={() => setTab('guardadas')}>Guardadas ({(datos.cotizaciones || []).length})</button>
          <button role="tab" aria-selected={tab === 'solicitudes'} className={tab === 'solicitudes' ? 'on' : ''} onClick={() => setTab('solicitudes')}>Solicitudes{nSol > 0 && <em className="cuenta">{nSol}</em>}</button>
        </div>
      </div>
      {tab === 'solicitudes' ? <Solicitudes datos={datos} onConvertir={desdeSolicitud} onEstado={onEstadoSolicitud} /> : tab === 'guardadas' ? (
        <Guardadas datos={datos} onAbrir={abrir} onEstado={onEstado} onConvertir={convertir} onCopiar={q => copiarTexto(textoDe(q))}
          onBorrar={q => { if (confirm(`¿Borrar la cotización de «${q.cliente}»?`)) onBorrar(q.id) }} />
      ) : (
        <div className="cot-grid">
          <div className="cot-izq">
            {falta && (
              <p className="aviso warn" role="alert">
                El costo está incompleto: {!num(aj.costo_kg) && !num(aj.costo_hora) ? 'falta el costo del filamento por kg y el de la hora de máquina' : !num(aj.costo_kg) ? 'falta el costo del filamento por kg' : 'falta el costo por hora de máquina'}, así que el precio sugerido sale bajo.{' '}
                <button className="btn" onClick={onAjustes}>Ir a Ajustes</button>
              </p>
            )}
            {solId && <p className="aviso" role="status">Armando el pedido de una solicitud del catálogo: revisa precios, cantidades y personalización, y pulsa «Convertir en pedido». <button className="link" onClick={limpiarTodo}>Cancelar</button></p>}
            <section className="panel form">
              <div className="dos">
                <ClienteCombo datos={datos} etiqueta="Cliente (opcional)" texto={cliente} clienteId={clienteId} placeholder="Para el saludo y el guardado" onCambio={c => { setCliente(c.cliente); setClienteId(c.cliente_id); if (c.tel && !telefono) setTelefono(c.tel) }} />
                <label>WhatsApp (opcional)<input type="tel" inputMode="tel" maxLength={40} value={telefono} onChange={ev => setTelefono(ev.target.value)} placeholder="33 1234 5678" /></label>
              </div>
            </section>
            {renglones.map((r, i) => <Renglon key={r._k} r={r} l={c.lineas[i]} productos={datos.productos} rollos={rollos} onCambio={x => cambio(r._k, x)} onCrearProducto={onCrearProducto}
              onQuitar={() => setRenglones(l => (l.length > 1 ? l.filter(x => x._k !== r._k) : [nuevoRenglonCot()]))} />)}
            <button className="btn cot-mas" onClick={() => setRenglones(l => [...l, nuevoRenglonCot()])}><Icon n="mas" s={18} />Agregar renglón</button>
          </div>
          <aside className="cot-der">
            <section className="panel cot-resumen">
              <h3>Resumen</h3>
              <dl className="cot-tot">
                <div><dt>Subtotal</dt><dd>{mxn(c.subtotal)}</dd></div>
                {c.dpct > 0 && <div><dt>Descuento {Math.round(c.dpct * 10) / 10}%</dt><dd>−{mxn(c.descuento)}</dd></div>}
                <div className="gran"><dt>Total</dt><dd>{mxn(c.total)}</dd></div>
                <div><dt>Anticipo ({Math.round(c.apct)}%)</dt><dd>{mxn(c.anticipo)}</dd></div>
              </dl>
              <div className="calculo">
                <span>Costo <b>{mxn(c.costo)}</b></span>
                <span>Ganancia <b className={c.ganancia < 0 ? 'deb' : 'ok'}>{mxn(c.ganancia)}</b></span>
                <span>Margen <b>{c.margenReal == null ? '—' : `${Math.round(c.margenReal)}%`}</b></span>
              </div>
              <div className="tres cot-cfg">
                <label>Margen %<input type="number" min="0" max="95" inputMode="numeric" value={cfg.margen} onChange={setC('margen')} /></label>
                <label>Descuento %<input type="number" min="0" max="100" step="any" inputMode="decimal" value={cfg.descuento} onChange={setC('descuento')} placeholder="0" /></label>
                <label>Anticipo %<input type="number" min="0" max="100" inputMode="numeric" value={cfg.anticipo_pct} onChange={setC('anticipo_pct')} /></label>
              </div>
              <label className="cot-red">Redondear el sugerido
                <select value={cfg.redondeo} onChange={setC('redondeo')}><option value="0">Al peso</option><option value="5">Hacia arriba a $5</option><option value="10">Hacia arriba a $10</option></select>
              </label>
              <div className="cot-tiempo">
                <span><small>Impresión total</small><b>{c.horas > 0 ? fmtDur(c.horas * 60) : '—'}</b></span>
                <span><small>Podría estar listo</small><b>{c.horas > 0 ? fechaLarga(iso(new Date(e.fin))) : '—'}</b></span>
              </div>
              <small>Cuenta lo que ya hay imprimiendo y en cola, con {aj.margen_placas ?? 40} min entre placas.</small>
              {sug && (
                <div className="cot-tiempo cot-sug">
                  <span><small>Según tus entregas reales</small><b>{fechaLarga(sug.fecha)}</b></span>
                  <span><small>Mediana {sug.propios ? 'de estos productos' : 'general'} + cola</small><b>{fmtDias(sug.mediana)} + {fmtDias(sug.cola)}</b></span>
                </div>
              )}
            </section>
            <section className="panel">
              <h3>Mensaje para el cliente</h3>
              <pre className="cot-texto" aria-label="Vista previa del mensaje">{texto}</pre>
              <p className="sub cot-sin">Sin costos ni margen: solo lo que ve el cliente.</p>
              <div className="cot-botones">
                <button className="btn primario" disabled={!hayRenglones} onClick={() => copiarTexto(texto)}><Icon n="copiar2" s={18} />Copiar para WhatsApp</button>
                <button className="btn" disabled={!hayRenglones} onClick={() => whatsapp(texto, telefono)}>Abrir WhatsApp</button>
                <button className="btn" disabled={!hayRenglones || busy} onClick={guardar}>{editId ? 'Actualizar cotización' : 'Guardar cotización'}</button>
                <button className="btn" disabled={!hayRenglones || busy} onClick={() => convertir(null)}><Icon n="check" s={18} />Convertir en pedido</button>
                <button className="btn peligro" onClick={limpiarTodo}>Empezar de nuevo</button>
              </div>
            </section>
          </aside>
        </div>
      )}
    </div>
  )
}
