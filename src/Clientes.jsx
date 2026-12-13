import { useMemo, useState } from 'react'
import './negocio.css'
import { api } from './api'
import { mxn, netoPedido } from './calc'
import { useSesion } from './ctx'
import { fechaCorta, mensajesCliente, statsCliente, waLink } from './negocio'
import { AnimatePresence, Estado, Icon, Modal, Vacio } from './ui'

const quita = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const ORDENES = [['recientes', 'Recientes'], ['compran', 'Más compran'], ['deben', 'Deben']]

function Ficha({ cli, datos, onCerrar, onAbrir }) {
  const { clave, op } = useSesion()
  const st = statsCliente(cli, datos)
  const [f, setF] = useState({ nombre: cli.nombre, telefono: cli.telefono || '', notas: cli.notas || '' }), [busy, setBusy] = useState(false)
  const sucio = f.nombre.trim() !== cli.nombre || f.telefono.trim() !== (cli.telefono || '') || f.notas.trim() !== (cli.notas || '')
  const set = k => e => setF({ ...f, [k]: e.target.value })
  const guardar = async e => { e.preventDefault(); setBusy(true); await op(() => api.guardarCliente(clave, { id: cli.id, nombre: f.nombre.trim(), telefono: f.telefono.trim() || null, notas: f.notas.trim() || null }), 'Cliente guardado'); setBusy(false) }
  const borrar = async () => { if (confirm(`¿Borrar a «${cli.nombre}» de tus clientes? Sus pedidos se conservan.`)) { onCerrar(); await op(() => api.borrarCliente(clave, cli.id), 'Cliente borrado') } }
  const msgs = mensajesCliente(cli, st.deuda), tel = (cli.telefono || '').trim()
  return (
    <Modal titulo={cli.nombre} onClose={onCerrar} ancho={620}>
      <dl className="pago-num cli-num">
        <div><dt>Ha comprado</dt><dd>{mxn(st.comprado)}</dd></div>
        <div><dt>Pedidos</dt><dd>{st.n}</dd></div>
        <div><dt>Te debe</dt><dd className={st.deuda ? 'deb' : 'ok'}>{mxn(st.deuda)}</dd></div>
        <div><dt>Último pedido</dt><dd className="cli-ult">{st.ultimo ? fechaCorta(st.ultimo) : '—'}</dd></div>
      </dl>
      <section className="wa-sec" aria-label="Mensajes de WhatsApp">
        <h3>WhatsApp</h3>
        {tel ? <div className="wa-bots">{msgs.map(([k, t, m]) => <a key={k} className="btn" href={waLink(tel, m)} target="_blank" rel="noopener"><Icon n="wa" s={18} />{t}</a>)}</div>
          : <small>Agrega su teléfono para mandarle mensajes armados. Si son 10 dígitos se antepone 52.</small>}
      </section>
      <form className="form" onSubmit={guardar}>
        <div className="dos">
          <label>Nombre<input required maxLength={120} value={f.nombre} onChange={set('nombre')} /></label>
          <label>Teléfono / WhatsApp<input type="tel" inputMode="tel" maxLength={40} value={f.telefono} onChange={set('telefono')} placeholder="33 1234 5678" /></label>
        </div>
        <label>Notas<textarea rows="2" maxLength={2000} value={f.notas} onChange={set('notas')} placeholder="Gustos, colores favoritos, cómo prefiere que le avises…" /></label>
        <div className="form-pie">
          <button type="button" className="btn peligro" onClick={borrar}><Icon n="basura" s={18} />Borrar</button>
          <span className="esp" />
          <button className="btn primario" disabled={busy || !sucio || !f.nombre.trim()}>{busy ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </form>
      <section aria-label="Historial de pedidos">
        <h3 className="cli-h">Historial <small>({st.n})</small></h3>
        {st.ps.length ? (
          <ul className="cli-hist">
            {st.ps.map(p => (
              <li key={p.id}><button onClick={() => onAbrir(p.id)}>
                <span className="ch-t"><b>{p.items.map(i => `${i.cantidad} ${i.producto}`).join(' · ') || p.cliente}</b><small>{fechaCorta(p.creado)}</small></span>
                <Estado e={p.estado} /><b className="ch-m">{mxn(netoPedido(p))}</b>
              </button></li>
            ))}
          </ul>
        ) : <p className="sub">Todavía no tiene pedidos ligados. Al crear un pedido, elige su nombre en «Cliente».</p>}
      </section>
    </Modal>
  )
}

function Nuevo({ onCerrar }) {
  const { clave, op } = useSesion()
  const [f, setF] = useState({ nombre: '', telefono: '' }), [busy, setBusy] = useState(false)
  return (
    <Modal titulo="Nuevo cliente" onClose={onCerrar} ancho={440}>
      <form className="form" onSubmit={async e => { e.preventDefault(); setBusy(true); const ok = await op(() => api.guardarCliente(clave, { nombre: f.nombre.trim(), telefono: f.telefono.trim() || null }), 'Cliente guardado'); setBusy(false); ok && onCerrar() }}>
        <label>Nombre<input required autoFocus maxLength={120} value={f.nombre} onChange={e => setF({ ...f, nombre: e.target.value })} /></label>
        <label>Teléfono / WhatsApp (opcional)<input type="tel" inputMode="tel" maxLength={40} value={f.telefono} onChange={e => setF({ ...f, telefono: e.target.value })} placeholder="33 1234 5678" /></label>
        <div className="form-pie"><span className="esp" /><button type="button" className="btn" onClick={onCerrar}>Cancelar</button><button className="btn primario" disabled={busy}>Guardar</button></div>
      </form>
    </Modal>
  )
}

export default function Clientes({ datos, onAbrir }) {
  const [q, setQ] = useState(''), [orden, setOrden] = useState('recientes'), [sel, setSel] = useState(null), [nuevo, setNuevo] = useState(false)
  const clientes = datos.clientes || []
  const filas = useMemo(() => {
    const t = quita(q.trim())
    const l = clientes.filter(c => !t || quita(`${c.nombre} ${c.telefono || ''}`).includes(t)).map(c => ({ c, s: statsCliente(c, datos) }))
    const por = { recientes: (a, b) => (b.s.ultimo || b.c.creado || '').localeCompare(a.s.ultimo || a.c.creado || ''), compran: (a, b) => b.s.comprado - a.s.comprado, deben: (a, b) => b.s.deuda - a.s.deuda || b.s.comprado - a.s.comprado }
    return l.sort(por[orden])
  }, [clientes, datos, q, orden])
  const todos = clientes.map(c => statsCliente(c, datos)), cli = sel && clientes.find(c => c.id === sel)
  return (
    <div>
      <div className="enc">
        <div><h1>Clientes</h1><p className="sub">Quién te compra, cuánto y qué te deben</p></div>
        <button className="btn primario" onClick={() => setNuevo(true)}><Icon n="mas" s={18} />Nuevo cliente</button>
      </div>
      {!clientes.length ? <Vacio titulo="Sin clientes todavía" texto="Al crear un pedido puedes guardar a la persona como cliente, o agrégala aquí." accion={<button className="btn primario" onClick={() => setNuevo(true)}><Icon n="mas" s={18} />Nuevo cliente</button>} /> : (
        <>
          <div className="kpis cola-kpis">
            <div className="kpi k-tinta"><small>Clientes</small><b>{clientes.length}</b></div>
            <div className="kpi k-naranja"><small>Han comprado</small><b>{mxn(todos.reduce((s, x) => s + x.comprado, 0))}</b></div>
            <div className={`kpi ${todos.some(x => x.deuda) ? 'k-rojo' : 'k-verde'}`}><small>Te deben</small><b>{mxn(todos.reduce((s, x) => s + x.deuda, 0))}</b></div>
            <div className="kpi k-gris"><small>Con deuda</small><b>{todos.filter(x => x.deuda > 0).length}</b></div>
          </div>
          <div className="cli-filtros">
            <label className="cli-buscar"><Icon n="clientes" s={18} /><input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar por nombre o teléfono" aria-label="Buscar cliente" /></label>
            <div className="seg" role="tablist" aria-label="Ordenar">{ORDENES.map(([k, t]) => <button key={k} role="tab" aria-selected={orden === k} className={orden === k ? 'on' : ''} onClick={() => setOrden(k)}>{t}</button>)}</div>
          </div>
          {filas.length ? (
            <ul className="cli-lista">
              {filas.map(({ c, s }) => (
                <li key={c.id}><button onClick={() => setSel(c.id)}>
                  <span className="cli-av" aria-hidden="true">{c.nombre.trim()[0]?.toUpperCase()}</span>
                  <span className="cli-t"><b>{c.nombre}</b><small>{c.telefono || 'Sin teléfono'} · {s.n} {s.n === 1 ? 'pedido' : 'pedidos'}</small></span>
                  <span className="cli-d"><small>Comprado</small><b>{mxn(s.comprado)}</b></span>
                  <span className="cli-d"><small>Deuda</small><b className={s.deuda ? 'deb' : 'ok'}>{mxn(s.deuda)}</b></span>
                  <span className="cli-d cli-u"><small>Último pedido</small><b>{s.ultimo ? fechaCorta(s.ultimo) : '—'}</b></span>
                </button></li>
              ))}
            </ul>
          ) : <p className="aviso">Nadie coincide con esa búsqueda.</p>}
        </>
      )}
      <AnimatePresence>
        {cli && <Ficha key={cli.id} cli={cli} datos={datos} onCerrar={() => setSel(null)} onAbrir={onAbrir} />}
        {nuevo && <Nuevo key="nuevo" onCerrar={() => setNuevo(false)} />}
      </AnimatePresence>
    </div>
  )
}
