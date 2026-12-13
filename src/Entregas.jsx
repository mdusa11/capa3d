import { useMemo, useState } from 'react'
import { COLOR, porEntrega, fechaLarga, hoyISO, iso, avance, diasPara } from './calc'
import { Icon, Estado, Alerta, Progreso, Vacio, motion, useAncho } from './ui'

function Fila({ p, onAbrir }) {
  const av = avance(p)
  return (
    <motion.button layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={`fila st-${COLOR[p.estado]}`} onClick={() => onAbrir(p.id)}>
      <span className="fila-n"><b>{p.cliente}</b><small>{p.items.map(i => `${i.cantidad} ${i.producto}`).join(' · ')}</small></span>
      <span className="fila-d"><Alerta ped={p} /><Estado e={p.estado} /></span>
      <span className="fila-p"><Progreso pct={av.pct} /><small>{av.hechas}/{av.total}</small></span>
    </motion.button>
  )
}

function Lista({ pedidos, onAbrir }) {
  const grupos = useMemo(() => {
    const m = new Map()
    for (const p of [...pedidos].sort(porEntrega)) {
      const k = p.entrega || ''
      m.set(k, [...(m.get(k) || []), p])
    }
    return [...m]
  }, [pedidos])
  return grupos.map(([f, ps]) => {
    const d = diasPara(f)
    return (
      <section key={f || 'sin'} className="grupo">
        <h3>{f ? fechaLarga(f) : 'Sin fecha de entrega'}{d != null && d >= 0 && d <= 1 && <em>{d === 0 ? 'Hoy' : 'Mañana'}</em>}{d != null && d < 0 && <em className="rojo">Pasó</em>}</h3>
        {ps.map(p => <Fila key={p.id} p={p} onAbrir={onAbrir} />)}
      </section>
    )
  })
}

function Calendario({ pedidos, onAbrir }) {
  const ancho = useAncho(699)
  const hoy = new Date()
  const [mes, setMes] = useState(new Date(hoy.getFullYear(), hoy.getMonth(), 1))
  const [dia, setDia] = useState(hoyISO())
  const ini = (mes.getDay() + 6) % 7
  const n = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate()
  const celdas = [...Array(ini).fill(null), ...Array.from({ length: n }, (_, i) => iso(new Date(mes.getFullYear(), mes.getMonth(), i + 1)))]
  const por = f => pedidos.filter(p => p.entrega === f)
  const sel = por(dia)
  return (
    <div className="cal">
      <div className="cal-nav">
        <button className="icono" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() - 1, 1))} aria-label="Mes anterior"><Icon n="izq" /></button>
        <h3>{mes.toLocaleDateString('es-MX', { month: 'long', year: 'numeric' })}</h3>
        <button className="icono" onClick={() => setMes(new Date(mes.getFullYear(), mes.getMonth() + 1, 1))} aria-label="Mes siguiente"><Icon n="der" /></button>
      </div>
      <div className="cal-grid">
        {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => <span key={i} className="cal-dow">{d}</span>)}
        {celdas.map((f, i) => {
          if (!f) return <span key={i} />
          const ps = por(f)
          return (
            <button key={f} className={`cal-dia${f === hoyISO() ? ' hoy' : ''}${f === dia ? ' sel' : ''}`} onClick={() => setDia(f)}>
              <b>{+f.slice(8)}</b>
              {ancho
                ? <span className="puntos">{ps.slice(0, 4).map(p => <i key={p.id} className={`st-${COLOR[p.estado]}`} />)}</span>
                : ps.slice(0, 2).map(p => <span key={p.id} className={`cal-chip st-${COLOR[p.estado]}`} onClick={e => { e.stopPropagation(); onAbrir(p.id) }}>{p.cliente}</span>)}
              {!ancho && ps.length > 2 && <small>+{ps.length - 2}</small>}
            </button>
          )
        })}
      </div>
      <h3 className="cal-sel">{fechaLarga(dia)}</h3>
      {sel.length ? sel.map(p => <Fila key={p.id} p={p} onAbrir={onAbrir} />) : <p className="sub">Sin entregas este día.</p>}
    </div>
  )
}

export default function Entregas({ datos, onAbrir, onNuevo, sinTitulo }) {
  const [modo, setModo] = useState('lista')
  const [todos, setTodos] = useState(false)
  const base = datos.pedidos.filter(p => p.estado !== 'Cancelado')
  const lista = todos ? base : base.filter(p => p.estado !== 'Entregado')
  return (
    <div>
      <div className="enc">
        {sinTitulo ? <span /> : <div><h1>Entregas</h1><p className="sub">Por fecha de entrega</p></div>}
        <div className="enc-acc">
          {modo === 'lista' && <label className="chk"><input type="checkbox" checked={todos} onChange={e => setTodos(e.target.checked)} />Incluir entregados</label>}
          <div className="seg" role="tablist">
            {['lista', 'calendario'].map(m => <button key={m} role="tab" aria-selected={modo === m} className={modo === m ? 'on' : ''} onClick={() => setModo(m)}>{m === 'lista' ? 'Lista' : 'Calendario'}</button>)}
          </div>
        </div>
      </div>
      {modo === 'calendario' ? <Calendario pedidos={base} onAbrir={onAbrir} />
        : lista.length ? <Lista pedidos={lista} onAbrir={onAbrir} />
        : <Vacio titulo="Sin entregas pendientes" texto="Cuando captures pedidos con fecha, aparecerán aquí ordenados." accion={<button className="btn primario" onClick={onNuevo}><Icon n="mas" s={18} />Nuevo pedido</button>} />}
    </div>
  )
}
