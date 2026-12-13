import { useState } from 'react'
import { costoProducto, gananciaProducto, margen, mxn, num, fotoDe } from './calc'
import { reducirFoto } from './foto'
import { PiezasEditor, aApi, aForm } from './Piezas'
import { Icon, Modal, AnimatePresence, motion, Vacio, Foto } from './ui'

const vacio = { nombre: '', foto: '', foto_data: '', precio: '', gramos: '', horas: '', otros: '' }
const toForm = p => Object.fromEntries(Object.entries({ ...vacio, ...p }).map(([k, v]) => [k, v ?? '']))

function FotoCampo({ f, setF }) {
  const [msg, setMsg] = useState('')
  const [lee, setLee] = useState(false)
  const src = f.foto_data || f.foto || null
  const elegir = async e => {
    const file = e.target.files?.[0]; e.target.value = ''
    if (!file) return
    setLee(true); setMsg('')
    try { const d = await reducirFoto(file); setF(x => ({ ...x, foto_data: d, foto: '' })) }
    catch (err) { setMsg(err.message) }
    setLee(false)
  }
  return (
    <div className="foto-campo">
      <Foto src={src} cls="foto-prev" />
      <div className="foto-acc">
        <span className="foto-t">Foto del producto</span>
        <div className="foto-bot">
          <label className="btn"><Icon n="camara" s={18} />Tomar foto<input type="file" accept="image/*" capture="environment" onChange={elegir} hidden /></label>
          <label className="btn"><Icon n="subir" s={18} />Subir foto<input type="file" accept="image/*" onChange={elegir} hidden /></label>
          {src && <button type="button" className="btn peligro" onClick={() => setF(x => ({ ...x, foto_data: '', foto: '' }))}><Icon n="basura" s={18} />Quitar</button>}
        </div>
        <small>{lee ? 'Reduciendo…' : msg || 'Se guarda reducida (máx. 480 px).'}</small>
      </div>
    </div>
  )
}

function Form({ prod, ajustes, onGuardar, onBorrar, onCerrar }) {
  const [f, setF] = useState(() => { const { piezas, ...r } = prod || {}; return toForm(r) })
  const [piezas, setPiezas] = useState(() => aForm(prod?.piezas))
  const [busy, setBusy] = useState(false)
  const set = k => e => setF({ ...f, [k]: e.target.value })
  const costo = costoProducto(f, ajustes), gan = f.precio === '' ? null : num(f.precio) - costo
  const guardar = async e => {
    e.preventDefault(); setBusy(true)
    const n = k => (f[k] === '' ? null : +f[k])
    await onGuardar({ ...(prod?.id ? { id: prod.id } : {}), nombre: f.nombre.trim(), foto: f.foto.trim() || null, foto_data: f.foto_data || null, precio: n('precio'), gramos: n('gramos'), horas: n('horas'), otros: n('otros'), piezas: aApi(piezas).map(z => ({ ...z, hechas: undefined })) })
    setBusy(false)
  }
  return (
    <Modal titulo={prod?.id ? 'Editar producto' : 'Nuevo producto'} onClose={onCerrar} ancho={520}>
      <form onSubmit={guardar} className="form">
        <label>Nombre<input required maxLength={120} value={f.nombre} onChange={set('nombre')} autoFocus /></label>
        <FotoCampo f={f} setF={setF} />
        <div className="dos">
          <label>Precio de venta (MXN)<input type="number" min="0" step="any" inputMode="decimal" value={f.precio} onChange={set('precio')} /></label>
          <label>Otros costos (MXN)<input type="number" min="0" step="any" inputMode="decimal" value={f.otros} onChange={set('otros')} placeholder="Pintura, imanes, empaque" /></label>
          <label>Filamento (gramos)<input type="number" min="0" step="any" inputMode="decimal" value={f.gramos} onChange={set('gramos')} /></label>
          <label>Impresión (horas)<input type="number" min="0" step="any" inputMode="decimal" value={f.horas} onChange={set('horas')} /></label>
        </div>
        <fieldset className="renglones">
          <legend>Piezas que lleva (opcional)</legend>
          <p className="sub pz-ayuda">Para sets que se cobran como uno pero se imprimen por partes. Cada fila: nombre, cantidad por unidad y color. Al agregarlo a un pedido se copian al renglón, multiplicadas por la cantidad.</p>
          <PiezasEditor lista={piezas} onChange={setPiezas} mover rotulo="Cantidad por unidad" />
        </fieldset>
        <div className="calculo">
          <span>Costo <b>{mxn(costo)}</b></span>
          <span>Ganancia <b className={gan != null && gan < 0 ? 'deb' : ''}>{gan == null ? '—' : mxn(gan)}</b></span>
          <span>Margen <b>{gan == null || !+f.precio ? '—' : `${Math.round((gan / f.precio) * 100)}%`}</b></span>
        </div>
        <div className="form-pie">
          {prod?.id && <button type="button" className="btn peligro" onClick={() => onBorrar(prod)}><Icon n="basura" s={18} />Borrar</button>}
          <span className="esp" />
          <button type="button" className="btn" onClick={onCerrar}>Cancelar</button>
          <button className="btn primario" disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </form>
    </Modal>
  )
}

export default function Productos({ datos, onGuardar, onBorrar }) {
  const [ed, setEd] = useState(null)
  const { productos, ajustes } = datos
  const sinCostos = !num(ajustes.costo_kg) && !num(ajustes.costo_hora)
  const cerrar = () => setEd(null)
  return (
    <div>
      <div className="enc">
        <div><h1>Productos</h1><p className="sub">Catálogo con costo y ganancia calculados</p></div>
        <button className="btn primario" onClick={() => setEd({})}><Icon n="mas" s={18} />Nuevo producto</button>
      </div>
      {sinCostos && productos.length > 0 && <p className="aviso">Falta el costo del filamento y de la hora de máquina en Ajustes: sin eso el costo solo cuenta «otros costos».</p>}
      {productos.length ? (
        <div className="prod-grid">
          {productos.map(p => {
            const g = gananciaProducto(p, ajustes), m = margen(p, ajustes)
            return (
              <motion.button layout key={p.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} whileHover={{ y: -3 }} className="prod" onClick={() => setEd(p)}>
                <div className="prod-foto"><Foto src={fotoDe(p)} cls="prod-img" /></div>
                <h3>{p.nombre}</h3>
                {p.piezas?.length > 0 && <span className="chip-color">Set · {p.piezas.reduce((s, z) => s + z.cantidad, 0)} piezas</span>}
                <dl>
                  <div><dt>Precio</dt><dd>{p.precio == null ? '—' : mxn(p.precio)}</dd></div>
                  <div><dt>Costo</dt><dd>{mxn(costoProducto(p, ajustes))}</dd></div>
                  <div><dt>Ganancia</dt><dd className={g != null && g < 0 ? 'deb' : 'ok'}>{g == null ? '—' : mxn(g)}</dd></div>
                </dl>
                {m != null && <span className={`margen ${m < 30 ? 'bajo' : ''}`}>{Math.round(m)}% margen</span>}
                <small>{p.gramos != null ? `${p.gramos} g` : 'sin gramos'} · {p.horas != null ? `${p.horas} h` : 'sin horas'}</small>
              </motion.button>
            )
          })}
        </div>
      ) : <Vacio titulo="Catálogo vacío" texto="Agrega tus productos con gramos y horas para saber cuánto ganas en cada uno." accion={<button className="btn primario" onClick={() => setEd({})}><Icon n="mas" s={18} />Agregar producto</button>} />}
      <AnimatePresence>
        {ed && <Form key={ed.id || 'nuevo'} prod={ed} ajustes={ajustes} onCerrar={cerrar} onGuardar={async p => { if (await onGuardar(p)) cerrar() }} onBorrar={async p => { if (confirm(`¿Borrar «${p.nombre}»? Los pedidos que lo usan se conservan.`)) { await onBorrar(p.id); cerrar() } }} />}
      </AnimatePresence>
    </div>
  )
}
