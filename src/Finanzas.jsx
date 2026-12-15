import { useMemo, useRef, useState } from 'react'
import { resumen, mxn, hoyISO, iso, lunesDe, fechaLarga } from './calc'
import { Icon, Vacio, motion } from './ui'
import { Anillo, Numero } from './fx'
import { Barras } from './barras'
import Gastos from './Gastos'
import Exportar from './Exportar'
import { negocioMeses } from './negocio'
import Tiempos from './Tiempos'

const corto = n => (Math.abs(n) >= 1000 ? `${Math.round(n / 100) / 10}k` : String(Math.round(n)))


// Tooltip simple: posición relativa al contenedor, se abre al tocar o pasar el cursor.
function useTip() {
  const ref = useRef(null), [tip, setTip] = useState(null)
  const abrir = (e, texto) => { const c = ref.current.getBoundingClientRect(), r = e.currentTarget.getBoundingClientRect(); setTip({ x: r.left + r.width / 2 - c.left, y: r.top - c.top, texto }) }
  const el = tip && <div className="tip" style={{ left: tip.x, top: tip.y }} role="status">{tip.texto}</div>
  return { ref, abrir, cerrar: () => setTip(null), el }
}

function suave(p, base) {
  if (p.length < 2) return ''
  const cl = v => Math.min(v, base)
  let d = `M${p[0][0]},${p[0][1]}`
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c
    d += ` C${b[0] + (c[0] - a[0]) / 6},${cl(b[1] + (c[1] - a[1]) / 6)} ${c[0] - (e[0] - b[0]) / 6},${cl(c[1] - (e[1] - b[1]) / 6)} ${c[0]},${c[1]}`
  }
  return d
}

function AreaSemanas({ semanas }) {
  const W = 640, H = 220, pad = { l: 40, r: 12, t: 14, b: 28 }, { ref, abrir, cerrar, el } = useTip()
  const max = Math.max(1, ...semanas.map(s => s.valor)), n = semanas.length
  const x = i => pad.l + ((W - pad.l - pad.r) * i) / Math.max(n - 1, 1), y = v => pad.t + (H - pad.t - pad.b) * (1 - v / max)
  const pts = semanas.map((s, i) => [x(i), y(s.valor)]), linea = suave(pts, y(0))
  const area = `${linea} L${x(n - 1)},${y(0)} L${x(0)},${y(0)} Z`
  return (
    <div className="tip-wrap" ref={ref} onPointerLeave={cerrar}>
      <svg viewBox={`0 0 ${W} ${H}`} className="graf" role="img" aria-label="Ingresos por semana, últimas 12 semanas">
        <defs><linearGradient id="areaSem" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--naranja)" stopOpacity=".38" /><stop offset="1" stopColor="var(--naranja)" stopOpacity="0" /></linearGradient></defs>
        {[0, 0.5, 1].map(t => <g key={t}><line x1={pad.l} x2={W - pad.r} y1={y(max * t)} y2={y(max * t)} className="rejilla" /><text x={pad.l - 6} y={y(max * t) + 4} textAnchor="end" className="eje">{corto(max * t)}</text></g>)}
        <motion.path d={area} fill="url(#areaSem)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8 }} />
        <motion.path d={linea} fill="none" stroke="var(--naranja)" strokeWidth="2.5" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1, ease: 'easeOut' }} />
        {semanas.map((s, i) => (
          <g key={s.k}>
            {i % 2 === (n - 1) % 2 && <text x={x(i)} y={H - 8} textAnchor="middle" className="eje">{s.label}</text>}
            <circle cx={x(i)} cy={y(s.valor)} r="3.5" fill="var(--sup)" stroke="var(--naranja)" strokeWidth="2" />
            <rect x={x(i) - (W - pad.l - pad.r) / (n - 1) / 2} y="0" width={(W - pad.l - pad.r) / (n - 1)} height={H} fill="transparent" tabIndex={0} role="button" aria-label={`Semana del ${s.label}: ${mxn(s.valor)}`}
              onPointerEnter={e => abrir(e, `Semana del ${s.label}: ${mxn(s.valor)}`)} onClick={e => abrir(e, `Semana del ${s.label}: ${mxn(s.valor)}`)} onFocus={e => abrir(e, `Semana del ${s.label}: ${mxn(s.valor)}`)} />
          </g>
        ))}
      </svg>
      {el}
    </div>
  )
}

const PALETA = ['var(--naranja)', 'var(--verde)', '#3F5A8C', '#E0A82E', '#9A5BA5', '#B3261E', 'var(--gris)']
function Dona({ datos }) {
  const [modo, setModo] = useState('producto'), [sel, setSel] = useState(null)
  const base = modo === 'producto' ? datos.porProducto : datos.porCategoria
  const top = base.slice(0, 6), resto = base.slice(6).reduce((s, x) => s + x.valor, 0)
  const filas = resto > 0 ? [...top, { nombre: 'Otros', valor: resto }] : top
  const total = filas.reduce((s, x) => s + x.valor, 0), R = 62, C = 2 * Math.PI * R
  let acc = 0
  const arcos = filas.map((f, i) => { const frac = total ? f.valor / total : 0, ini = acc; acc += frac; return { ...f, frac, ini, color: PALETA[i % PALETA.length] } })
  const s = sel != null ? arcos[sel] : null
  return (
    <div className="dona-wrap">
      <div className="seg dona-seg" role="tablist" aria-label="Agrupar por">
        {[['producto', 'Producto'], ['categoria', 'Categoría']].map(([k, t]) => <button key={k} role="tab" aria-selected={modo === k} className={modo === k ? 'on' : ''} onClick={() => { setModo(k); setSel(null) }}>{t}</button>)}
      </div>
      {total > 0 ? (
        <div className="dona">
          <svg viewBox="0 0 180 180" className="dona-svg" role="img" aria-label="Ingresos repartidos">
            <circle cx="90" cy="90" r={R} fill="none" stroke="var(--sup2)" strokeWidth="26" />
            {arcos.map((a, i) => (
              <motion.circle key={a.nombre + modo} cx="90" cy="90" r={R} fill="none" stroke={a.color} strokeWidth={sel === i ? 32 : 26} transform={`rotate(${a.ini * 360 - 90} 90 90)`}
                strokeDasharray={`${Math.max(a.frac * C - 2, 0.1)} ${C}`} initial={{ strokeDashoffset: a.frac * C }} animate={{ strokeDashoffset: 0 }} transition={{ duration: 0.8, delay: i * 0.08 }}
                tabIndex={0} role="button" aria-label={`${a.nombre}: ${mxn(a.valor)}`} style={{ cursor: 'pointer', outline: 'none' }}
                onPointerEnter={() => setSel(i)} onClick={() => setSel(i)} onFocus={() => setSel(i)} />
            ))}
            <text x="90" y="84" textAnchor="middle" className="dona-t1">{s ? s.nombre.slice(0, 14) : 'Ingresos'}</text>
            <text x="90" y="104" textAnchor="middle" className="dona-t2">{s ? `${Math.round(s.frac * 100)}%` : mxn(total)}</text>
          </svg>
          <ul className="dona-leyenda" onPointerLeave={() => setSel(null)}>
            {arcos.map((a, i) => (
              <li key={a.nombre} className={sel === i ? 'on' : ''}><button onClick={() => setSel(i)} onPointerEnter={() => setSel(i)}><i style={{ background: a.color }} /><span>{a.nombre}</span><b>{mxn(a.valor)}</b></button></li>
            ))}
          </ul>
        </div>
      ) : <p className="sub">Captura precios para ver el reparto.</p>}
    </div>
  )
}

function MapaCalor({ porDia }) {
  const [modo, setModo] = useState('ingresos'), { ref, abrir, cerrar, el } = useTip()
  const SEM = 18, hoy = hoyISO(), ini = new Date(lunesDe(hoy).replace(/-/g, '/'))
  ini.setDate(ini.getDate() - (SEM - 1) * 7)
  const celdas = [], vals = []
  for (let s = 0; s < SEM; s++) for (let d = 0; d < 7; d++) {
    const f = new Date(ini); f.setDate(f.getDate() + s * 7 + d); const k = iso(f), v = porDia[k]
    const val = v ? (modo === 'ingresos' ? v.ingresos : v.n) : 0
    celdas.push({ s, d, k, v, val, futuro: k > hoy }); if (val) vals.push(val)
  }
  const max = Math.max(1, ...vals)
  const nivel = v => (v ? Math.min(4, Math.ceil((v / max) * 4)) : 0)
  const meses = []
  celdas.filter(c => c.d === 0).forEach(c => { const m = c.k.slice(0, 7); if (!meses.length || meses[meses.length - 1].m !== m) meses.push({ m, s: c.s, l: new Date(c.k.replace(/-/g, '/')).toLocaleDateString('es-MX', { month: 'short' }).replace('.', '') }) })
  return (
    <div className="mapa-wrap">
      <div className="seg dona-seg" role="tablist" aria-label="Mostrar">
        {[['ingresos', 'Ingresos'], ['entregas', 'Entregas']].map(([k, t]) => <button key={k} role="tab" aria-selected={modo === k} className={modo === k ? 'on' : ''} onClick={() => setModo(k)}>{t}</button>)}
      </div>
      <div className="mapa-scroll tip-wrap" ref={ref} onPointerLeave={cerrar}>
        <div className="mapa" style={{ '--sem': SEM }}>
          <div className="mapa-meses">{meses.map(m => <span key={m.m} style={{ gridColumn: m.s + 1 }}>{m.l}</span>)}</div>
          <div className="mapa-dias" aria-hidden="true"><span>L</span><span>M</span><span>X</span><span>J</span><span>V</span><span>S</span><span>D</span></div>
          <div className="mapa-g">
            {celdas.map(c => {
              const txt = `${fechaLarga(c.k)}: ${c.v ? `${c.v.n} ${c.v.n === 1 ? 'entrega' : 'entregas'} · ${mxn(c.v.ingresos)}` : 'sin entregas'}`
              return <button key={c.k} className={`mc n${nivel(c.val)}${c.futuro ? ' fut' : ''}${c.k === hoy ? ' hoy' : ''}`} style={{ gridColumn: c.s + 1, gridRow: c.d + 1 }} aria-label={txt}
                onPointerEnter={e => abrir(e, txt)} onClick={e => abrir(e, txt)} onFocus={e => abrir(e, txt)} />
            })}
          </div>
        </div>
        {el}
      </div>
      <div className="mapa-ley"><small>Menos</small>{[0, 1, 2, 3, 4].map(n => <i key={n} className={`mc n${n}`} />)}<small>Más</small></div>
    </div>
  )
}

const SERIES_MES = [['ingresos', 'var(--naranja)'], ['costos', 'var(--gris)'], ['ganancia', 'var(--verde)']]
function Meses({ meses, series = SERIES_MES, etiqueta = 'Ingresos, costos y ganancia por mes' }) {
  const { ref, abrir, cerrar, el } = useTip()
  const W = 640, H = 240, pad = { l: 40, r: 8, t: 12, b: 28 }
  const max = Math.max(1, ...meses.flatMap(m => series.map(([k]) => m[k])))
  const bw = (W - pad.l - pad.r) / meses.length
  const y = v => pad.t + (H - pad.t - pad.b) * (1 - Math.max(v, 0) / max)
  const ticks = [0, 0.5, 1].map(t => max * t)
  const w = Math.min(22, (bw - 10) / series.length)
  return (
    <div className="tip-wrap" ref={ref} onPointerLeave={cerrar}>
    <svg viewBox={`0 0 ${W} ${H}`} className="graf" role="img" aria-label={etiqueta}>
      {ticks.map(t => <g key={t}><line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="rejilla" /><text x={pad.l - 6} y={y(t) + 4} textAnchor="end" className="eje">{corto(t)}</text></g>)}
      {meses.map((m, i) => (
        <g key={m.k} transform={`translate(${pad.l + i * bw + bw / 2 - (w * series.length + 4) / 2},0)`}>
          {series.map(([k, c], j) => (
            <motion.rect key={k} x={j * (w + 2)} width={w} rx="4" fill={c} tabIndex={0} aria-label={`${m.label} ${k}: ${mxn(m[k])}`} style={{ cursor: 'pointer', outline: 'none' }} onPointerEnter={e => abrir(e, `${m.label} · ${k}: ${mxn(m[k])}`)} onClick={e => abrir(e, `${m.label} · ${k}: ${mxn(m[k])}`)} onFocus={e => abrir(e, `${m.label} · ${k}: ${mxn(m[k])}`)} initial={{ y: y(0), height: 0 }} animate={{ y: y(m[k]), height: Math.max(y(0) - y(m[k]), 0) }} transition={{ delay: i * 0.06 + j * 0.04, type: 'spring', stiffness: 110, damping: 18 }}><title>{`${k}: ${mxn(m[k])}`}</title></motion.rect>
          ))}
          <text x={(w * series.length + 4) / 2} y={H - 8} textAnchor="middle" className="eje">{m.label}</text>
        </g>
      ))}
    </svg>
    {el}
    </div>
  )
}

export default function Finanzas({ datos, onNuevo, tabInicial = 'resumen' }) {
  const [tab, setTab] = useState(tabInicial), [exp, setExp] = useState(false)
  return (
    <div>
      <div className="enc">
        <div><h1>Finanzas</h1><p className="sub">{tab === 'resumen' ? 'Sin contar pedidos cancelados' : tab === 'tiempos' ? 'Cuántos días tardas en entregar de verdad' : 'Lo que gastas, de contado y a meses'}</p></div>
        <div className="enc-acc">
          <div className="seg" role="tablist" aria-label="Sección">
            {[['resumen', 'Resumen'], ['gastos', 'Gastos'], ['tiempos', 'Tiempos']].map(([k, t]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{t}</button>)}
          </div>
          <button className="btn" onClick={() => setExp(true)}><Icon n="bajar" s={18} />Exportar</button>
        </div>
      </div>
      {tab === 'gastos' ? <Gastos datos={datos} /> : tab === 'tiempos' ? <Tiempos datos={datos} /> : <Resumen datos={datos} onNuevo={onNuevo} />}
      {exp && <Exportar datos={datos} onCerrar={() => setExp(false)} />}
    </div>
  )
}

function Resumen({ datos, onNuevo }) {
  const r = useMemo(() => resumen(datos), [datos])
  const neg = useMemo(() => negocioMeses(datos), [datos])
  const meta = datos.ajustes.meta_ganancia
  if (!datos.pedidos.length) return <Vacio titulo="Sin datos todavía" texto="Con pedidos y precios capturados verás ingresos, costos y ganancia aquí." accion={<button className="btn primario" onClick={onNuevo}><Icon n="mas" s={18} />Nuevo pedido</button>} />
  const pct = meta ? Math.min((r.gananciaMes / meta) * 100, 100) : 0
  const kpis = [
    ['Ingresos', r.ingresos, 'naranja', mxn], ['Costos', r.costos, 'gris', mxn], ['Ganancia por pieza', r.ganancia, 'verde', mxn],
    ['Cobrado', r.cobrado, 'verde', mxn], ['Por cobrar', r.porCobrar, r.porCobrar ? 'rojo' : 'verde', mxn], ['Piezas pendientes', r.pendientes, 'tinta', v => Math.round(v)],
  ]
  return (
    <div>
      <div className="kpis">
        {kpis.map(([t, v, c, fm], i) => (
          <motion.div key={t} className={`kpi k-${c}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
            <small>{t}</small><b><Numero valor={v} fmt={fm} /></b>
          </motion.div>
        ))}
      </div>
      {meta > 0 && (
        <div className="panel meta meta-fin">
          <Anillo pct={pct} size={92} trazo={10} color="var(--verde)"><b><Numero valor={pct} fmt={v => Math.round(v)} /><small>%</small></b></Anillo>
          <div><h3>Meta del mes</h3><p className="sub"><b className="ok">{mxn(r.gananciaMes)}</b> de {mxn(meta)} de ganancia</p></div>
        </div>
      )}
      <div className="panel">
        <div className="t-fila"><h3>Ganancia real del negocio</h3><small>cobrado − gastos, por la fecha de cada pago</small></div>
        <dl className="real-num">
          <div><dt>Cobrado este mes</dt><dd>{mxn(neg.mesActual.cobrado)}</dd></div>
          <div><dt>Gastos este mes</dt><dd className={neg.mesActual.gastos ? 'deb' : ''}>{mxn(neg.mesActual.gastos)}</dd></div>
          <div><dt>Ganancia real del mes</dt><dd className={neg.mesActual.real >= 0 ? 'ok' : 'deb'}>{mxn(neg.mesActual.real)}</dd></div>
          <div><dt>Acumulado</dt><dd className={neg.total.real >= 0 ? 'ok' : 'deb'}>{mxn(neg.total.real)}</dd></div>
        </dl>
        {neg.filas.length > 0 && <>
          <span className="leyenda"><i style={{ background: 'var(--naranja)' }} />Cobrado<i style={{ background: 'var(--gris)' }} />Gastos<i style={{ background: 'var(--verde)' }} />Ganancia real</span>
          <Meses meses={neg.filas} series={[['cobrado', 'var(--naranja)'], ['gastos', 'var(--gris)'], ['real', 'var(--verde)']]} etiqueta="Cobrado, gastos y ganancia real por mes" />
        </>}
      </div>
      <div className="panel"><div className="t-fila"><h3>Ingresos por semana</h3><small>últimas 12 semanas</small></div><AreaSemanas semanas={r.semanas} /></div>
      <div className="panel">
        <div className="t-fila"><h3>Por mes</h3>
          <span className="leyenda"><i style={{ background: 'var(--naranja)' }} />Ingresos<i style={{ background: 'var(--gris)' }} />Costos<i style={{ background: 'var(--verde)' }} />Ganancia</span></div>
        <Meses meses={r.meses} />
      </div>
      <div className="dos-col-2">
        <div className="panel"><h3>Reparto de ingresos</h3><Dona datos={r} /></div>
        <div className="panel"><div className="t-fila"><h3>Calendario de entregas</h3><small>18 semanas</small></div><MapaCalor porDia={r.porDia} /></div>
      </div>
      <div className="dos-col">
        <div className="panel"><h3>Por producto (ingresos)</h3>
          {r.masVendidos.some(x => x.ingresos) ? <Barras filas={[...r.masVendidos].sort((a, b) => b.ingresos - a.ingresos)} val={x => x.ingresos} fmt={mxn} color="var(--naranja)" /> : <p className="sub">Captura precios para ver esta gráfica.</p>}
        </div>
        <div className="panel"><h3>Más vendidos</h3><Barras filas={r.masVendidos} val={x => x.unidades} fmt={n => `${n} pzas`} color="var(--texto2)" /></div>
        <div className="panel"><h3>Más rentables</h3>
          {r.masRentables.length ? <Barras filas={r.masRentables} val={x => Math.max(x.ganancia, 0)} fmt={n => mxn(n)} color="var(--verde)" /> : <p className="sub">Aparecen cuando los pedidos y productos tienen precio.</p>}
        </div>
      </div>
    </div>
  )
}
