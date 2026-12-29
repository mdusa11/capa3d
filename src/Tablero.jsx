import { useState } from 'react'
import { FLUJO, ESTADOS, COLOR, avance, estadoPago, fechaLarga, porEntrega, porCobro, principalDe } from './calc'
import { Icon, Estado, Alerta, Vacio, Foto, motion, AnimatePresence, useAncho } from './ui'
import { Anillo } from './fx'

function Tarjeta({ p, productos, clientes, onAbrir, onEstado }) {
  const cli = clientes?.find(c => c.id === p.cliente_id)?.nombre
  const av = avance(p), ep = estadoPago(p), pr = principalDe(p, productos)
  const i = ESTADOS.indexOf(p.estado)
  const prev = i > 0 && i <= 3 ? ESTADOS[i - 1] : null
  const sig = i < 3 ? ESTADOS[i + 1] : null
  const resumen = p.items.map(x => `${x.cantidad} ${x.producto}`).join(' · ')
  return (
    <motion.article layout layoutId={`ped-${p.id}`} transition={{ type: 'spring', stiffness: 420, damping: 36 }} className={`tarjeta tarjeta-foto st-${COLOR[p.estado]}`} draggable
      initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }} whileHover={{ y: -2 }}
      onDragStart={e => { e.dataTransfer.setData('text/plain', p.id); e.dataTransfer.effectAllowed = 'move' }}
      onClick={() => onAbrir(p.id)} tabIndex={0} onKeyDown={e => e.key === 'Enter' && onAbrir(p.id)}>
      <div className="t-top">
        <div className={`t-img${pr?.foto ? '' : ' sin-foto'}`} aria-hidden="true">
          <Foto src={pr?.foto} cls="t-img-i" />
          {pr?.extra > 0 && <span className="t-mas">+{pr.extra}</span>}
        </div>
        <div className="t-info">
          <div className="t-fila"><h3>{p.cliente}</h3><Alerta ped={p} /></div>
          {cli && <p className="t-cli"><Icon n="clientes" s={14} />{cli}</p>}
          <p className="t-res">{resumen || 'Sin renglones'}</p>
          <span className="t-fecha">{fechaLarga(p.entrega)}</span>
        </div>
      </div>
      <div className="t-fila t-meta">
        {ep.tipo === 'debe'
          ? <button className="chip-pago pg-debe tocable" onClick={e => { e.stopPropagation(); onAbrir(p.id, 'pago') }} aria-label={`${ep.texto}: abrir pago`}>{ep.texto}</button>
          : ep.tipo === 'pagado' ? <span className="chip-pago pg-pagado">Pagado</span> : <span />}
        <span className="t-anillo"><small>{av.hechas}/{av.total} piezas</small><Anillo pct={av.pct} size={46} trazo={5} color={av.pct >= 100 ? 'var(--verde)' : 'var(--naranja)'} /></span>
      </div>
      {(prev || sig) && (
        <div className="t-botones" onClick={e => e.stopPropagation()}>
          {prev ? <button onClick={() => onEstado(p.id, prev)} aria-label={`Regresar a ${prev}`}><Icon n="izq" s={16} />{prev}</button> : <span />}
          {sig && <button className="sig" onClick={() => onEstado(p.id, sig)} aria-label={`Pasar a ${sig}`}>{sig}<Icon n="der" s={16} /></button>}
        </div>
      )}
    </motion.article>
  )
}

export default function Tablero({ datos, onAbrir, onEstado, onNuevo, onCotizar, onEtiquetas }) {
  const movil = useAncho(699)
  const [sel, setSel] = useState('Imprimiendo')
  const [canc, setCanc] = useState(false)
  const [sobre, setSobre] = useState(null)
  const cols = canc || movil ? ESTADOS : FLUJO
  const activos = datos.pedidos.filter(p => p.estado !== 'Cancelado' && p.estado !== 'Entregado').length

  if (!datos.pedidos.length)
    return <Vacio titulo="Aún no hay pedidos" texto="Crea el primero para verlo en el tablero con su avance y fecha de entrega." accion={<button className="btn primario" onClick={onNuevo}><Icon n="mas" s={18} />Nuevo pedido</button>} />

  return (
    <div>
      <div className="enc">
        <div>
          <h1>Tablero</h1>
          <p className="sub">{activos} {activos === 1 ? 'pedido activo' : 'pedidos activos'}</p>
        </div>
        <div className="enc-acc">
          {!movil && <label className="chk"><input type="checkbox" checked={canc} onChange={e => setCanc(e.target.checked)} />Ver cancelados</label>}
          {onEtiquetas && datos.pedidos.some(p => p.estado === 'Listo') && <button className="btn" onClick={onEtiquetas}><Icon n="etiqueta" s={18} />Etiquetas de pedidos listos</button>}
          <button className="btn" onClick={onCotizar}><Icon n="cotizar" s={18} />Cotizar</button>
          <button className="btn primario" onClick={onNuevo}><Icon n="mas" s={18} />Nuevo pedido</button>
        </div>
      </div>
      {movil && (
        <div className="tabs-est" role="tablist">
          {ESTADOS.map(e => (
            <button key={e} role="tab" aria-selected={sel === e} className={`st-${COLOR[e]}${sel === e ? ' on' : ''}`} onClick={() => setSel(e)}>
              {e}<b>{datos.pedidos.filter(p => p.estado === e).length}</b>
            </button>
          ))}
        </div>
      )}
      <div className="tablero" style={{ '--cols': cols.length }}>
        {cols.filter(e => !movil || e === sel).map(e => {
          const lista = datos.pedidos.filter(p => p.estado === e).sort(e === 'Entregado' ? porCobro : porEntrega)
          return (
            <section key={e} className={`col st-${COLOR[e]}${sobre === e ? ' sobre' : ''}`}
              onDragOver={ev => { ev.preventDefault(); setSobre(e) }} onDragLeave={() => setSobre(s => (s === e ? null : s))}
              onDrop={ev => { ev.preventDefault(); setSobre(null); const id = ev.dataTransfer.getData('text/plain'); const p = datos.pedidos.find(x => x.id === id); p && p.estado !== e && onEstado(id, e) }}>
              {!movil && <header className="col-cab"><Estado e={e} /><b>{lista.length}</b></header>}
              <div className="col-lista">
                <AnimatePresence initial={false}>
                  {lista.map(p => <Tarjeta key={p.id} p={p} productos={datos.productos} clientes={datos.clientes} onAbrir={onAbrir} onEstado={onEstado} />)}
                </AnimatePresence>
                {!lista.length && <p className="col-vacia">{movil ? 'Sin pedidos en este estado' : 'Suelta un pedido aquí'}</p>}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}
