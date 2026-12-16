import { useEffect, useState } from 'react'
import { costoProducto, gananciaProducto, margen, mxn, num, fotoDe } from './calc'
import { reducirFoto } from './foto'
import { PiezasEditor, aApi, aForm } from './Piezas'
import { Icon, Modal, AnimatePresence, motion, Vacio, Foto } from './ui'

const vacio = { nombre: '', foto: '', foto_data: '', precio: '', gramos: '', horas: '', otros: '', publico: false, descripcion_publica: '', mostrar_precio: true, categoria: '', orden_catalogo: '' }
const CATEGORIAS = ['Navidad', 'Llaveros', 'Letreros', 'Hogar', 'Personalizados']
const toForm = p => Object.fromEntries(Object.entries({ ...vacio, ...p }).map(([k, v]) => [k, v ?? '']))

function FotoCampo({ f, setF }) {
  const [msg, setMsg] = useState('')
  const [lee, setLee] = useState(false)
  const src = f.foto_data || f.foto || null
  const usar = async file => {
    setLee(true); setMsg('')
    try { const d = await reducirFoto(file); setF(x => ({ ...x, foto_data: d, foto: '' })); setMsg('Foto lista. Guarda el producto para conservarla.') }
    catch (err) { setMsg(err.message) }
    setLee(false)
  }
  const elegir = e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) usar(file) }
  // Ctrl/⌘ V con una captura en el portapapeles, estando el formulario abierto.
  useEffect(() => {
    const f = e => {
      const img = [...(e.clipboardData?.items || [])].find(i => i.kind === 'file' && i.type.startsWith('image/'))?.getAsFile()
      if (!img) return
      const enTexto = e.target.closest?.('input, textarea') && e.clipboardData.types.includes('text/plain')
      if (enTexto) return
      e.preventDefault(); usar(img)
    }
    document.addEventListener('paste', f)
    return () => document.removeEventListener('paste', f)
  })
  const pegar = async () => {
    try {
      for (const it of await navigator.clipboard.read()) {
        const t = it.types.find(x => x.startsWith('image/'))
        if (t) { const b = await it.getType(t); return usar(new File([b], 'captura', { type: t })) }
      }
      setMsg('No hay ninguna imagen copiada')
    } catch { setMsg('No se pudo leer el portapapeles: usa Ctrl V o ⌘ V') }
  }
  const soltar = e => { e.preventDefault(); const file = [...(e.dataTransfer?.files || [])].find(x => x.type.startsWith('image/')); if (file) usar(file) }
  return (
    <div className="foto-campo" onDragOver={e => e.preventDefault()} onDrop={soltar}>
      <Foto src={src} cls="foto-prev" />
      <div className="foto-acc">
        <span className="foto-t">Foto del producto</span>
        <div className="foto-bot">
          <label className="btn"><Icon n="camara" s={18} />Tomar foto<input type="file" accept="image/*" capture="environment" onChange={elegir} hidden /></label>
          <label className="btn"><Icon n="subir" s={18} />Subir foto<input type="file" accept="image/*" onChange={elegir} hidden /></label>
          {navigator.clipboard?.read && <button type="button" className="btn" onClick={pegar}><Icon n="copiar" s={18} />Pegar</button>}
          {src && <button type="button" className="btn peligro" onClick={() => setF(x => ({ ...x, foto_data: '', foto: '' }))}><Icon n="basura" s={18} />Quitar</button>}
        </div>
        <small aria-live="polite">{lee ? 'Reduciendo…' : msg || `También puedes pegar una captura (${/Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘ V' : 'Ctrl V'}) o arrastrarla aquí. Se guarda reducida (máx. 480 px).`}</small>
      </div>
    </div>
  )
}

function Form({ prod, ajustes, categorias, onGuardar, onBorrar, onCerrar }) {
  const [f, setF] = useState(() => { const { piezas, ...r } = prod || {}; return toForm(r) })
  const [piezas, setPiezas] = useState(() => aForm(prod?.piezas))
  const [busy, setBusy] = useState(false)
  const set = k => e => setF({ ...f, [k]: e.target.value })
  const costo = costoProducto(f, ajustes), gan = f.precio === '' ? null : num(f.precio) - costo
  const guardar = async e => {
    e.preventDefault(); setBusy(true)
    const n = k => (f[k] === '' ? null : +f[k])
    await onGuardar({ ...(prod?.id ? { id: prod.id } : {}), nombre: f.nombre.trim(), foto: f.foto.trim() || null, foto_data: f.foto_data || null, precio: n('precio'), gramos: n('gramos'), horas: n('horas'), otros: n('otros'), publico: !!f.publico, descripcion_publica: f.descripcion_publica.trim() || null, mostrar_precio: !!f.mostrar_precio, categoria: f.categoria.trim() || null, orden_catalogo: Math.round(+f.orden_catalogo || 0), piezas: aApi(piezas).map(z => ({ ...z, hechas: undefined })) })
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
        <fieldset className="renglones cat-pub">
          <legend>Catálogo público</legend>
          <label className="switch"><input type="checkbox" role="switch" checked={!!f.publico} onChange={e => setF({ ...f, publico: e.target.checked })} /><span className="sw" aria-hidden="true" /><b>Mostrar en catálogo</b></label>
          {f.publico && (
            <>
              <div className="dos">
                <label>Categoría<input list="categorias-cat" maxLength={40} value={f.categoria} onChange={set('categoria')} placeholder="Navidad, Llaveros…" /><datalist id="categorias-cat">{categorias.map(c => <option key={c} value={c} />)}</datalist></label>
                <label>Orden en el catálogo<input type="number" inputMode="numeric" value={f.orden_catalogo} onChange={set('orden_catalogo')} placeholder="0" /><small>Menor número sale primero</small></label>
              </div>
              <label>Descripción pública<textarea rows="3" maxLength={500} value={f.descripcion_publica} onChange={set('descripcion_publica')} placeholder="Lo que verá el cliente: tamaño, colores, qué se puede personalizar" /><small>{f.descripcion_publica.length}/500</small></label>
              <label className="chk"><input type="checkbox" checked={!!f.mostrar_precio} onChange={e => setF({ ...f, mostrar_precio: e.target.checked })} />Mostrar el precio (si no, dice «Pregunta precio»)</label>
              {!(f.foto_data || f.foto) && <p className="aviso">Agrega una foto: sin ella el catálogo muestra un cuadro vacío.</p>}
              <small>Solo se publican nombre, descripción, categoría, foto, precio y piezas. Costos, gramos y horas nunca salen.</small>
            </>
          )}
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
  const [fil, setFil] = useState('todos')
  const { productos: todos, ajustes } = datos
  const publicados = todos.filter(p => p.publico).length
  const productos = fil === 'pub' ? todos.filter(p => p.publico) : fil === 'priv' ? todos.filter(p => !p.publico) : todos
  const categorias = [...new Set([...CATEGORIAS, ...todos.map(p => p.categoria).filter(Boolean)])]
  const sinCostos = !num(ajustes.costo_kg) && !num(ajustes.costo_hora)
  const cerrar = () => setEd(null)
  return (
    <div>
      <div className="enc">
        <div><h1>Productos</h1><p className="sub">Catálogo con costo y ganancia calculados</p></div>
        <button className="btn primario" onClick={() => setEd({})}><Icon n="mas" s={18} />Nuevo producto</button>
      </div>
      {todos.length > 0 && (
        <div className="filtros-prod">
          <div className="seg" role="tablist" aria-label="Filtrar por catálogo público">
            <button role="tab" aria-selected={fil === 'todos'} className={fil === 'todos' ? 'on' : ''} onClick={() => setFil('todos')}>Todos ({todos.length})</button>
            <button role="tab" aria-selected={fil === 'pub'} className={fil === 'pub' ? 'on' : ''} onClick={() => setFil('pub')}>En catálogo ({publicados})</button>
            <button role="tab" aria-selected={fil === 'priv'} className={fil === 'priv' ? 'on' : ''} onClick={() => setFil('priv')}>Sin publicar ({todos.length - publicados})</button>
          </div>
        </div>
      )}
      {sinCostos && productos.length > 0 && <p className="aviso">Falta el costo del filamento y de la hora de máquina en Ajustes: sin eso el costo solo cuenta «otros costos».</p>}
      {productos.length ? (
        <div className="prod-grid">
          {productos.map(p => {
            const g = gananciaProducto(p, ajustes), m = margen(p, ajustes)
            return (
              <motion.button layout key={p.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} whileHover={{ y: -3 }} className="prod" onClick={() => setEd(p)}>
                <div className="prod-foto"><Foto src={fotoDe(p)} cls="prod-img" /></div>
                <h3>{p.nombre}</h3>
                {p.publico && <span className="chip-pub">En catálogo</span>}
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
      ) : todos.length ? <p className="aviso">No hay productos en este filtro.</p> : <Vacio titulo="Catálogo vacío" texto="Agrega tus productos con gramos y horas para saber cuánto ganas en cada uno." accion={<button className="btn primario" onClick={() => setEd({})}><Icon n="mas" s={18} />Agregar producto</button>} />}
      <AnimatePresence>
        {ed && <Form key={ed.id || 'nuevo'} prod={ed} ajustes={ajustes} categorias={categorias} onCerrar={cerrar} onGuardar={async p => { if (await onGuardar(p)) cerrar() }} onBorrar={async p => { if (confirm(`¿Borrar «${p.nombre}»? Los pedidos que lo usan se conservan.`)) { await onBorrar(p.id); cerrar() } }} />}
      </AnimatePresence>
    </div>
  )
}
