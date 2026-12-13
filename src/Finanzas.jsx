import { useMemo } from 'react'
import { resumen, mxn } from './calc'
import { Icon, Vacio, motion } from './ui'

const corto = n => (Math.abs(n) >= 1000 ? `${Math.round(n / 100) / 10}k` : String(Math.round(n)))

function Meses({ meses }) {
  const W = 640, H = 240, pad = { l: 40, r: 8, t: 12, b: 28 }
  const max = Math.max(1, ...meses.flatMap(m => [m.ingresos, m.costos, m.ganancia]))
  const bw = (W - pad.l - pad.r) / meses.length
  const y = v => pad.t + (H - pad.t - pad.b) * (1 - Math.max(v, 0) / max)
  const ticks = [0, 0.5, 1].map(t => max * t)
  const series = [['ingresos', 'var(--naranja)'], ['costos', 'var(--gris)'], ['ganancia', 'var(--verde)']]
  const w = Math.min(22, (bw - 10) / 3)
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="graf" role="img" aria-label="Ingresos, costos y ganancia por mes">
      {ticks.map(t => <g key={t}><line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className="rejilla" /><text x={pad.l - 6} y={y(t) + 4} textAnchor="end" className="eje">{corto(t)}</text></g>)}
      {meses.map((m, i) => (
        <g key={m.k} transform={`translate(${pad.l + i * bw + bw / 2 - (w * 3 + 4) / 2},0)`}>
          {series.map(([k, c], j) => (
            <motion.rect key={k} x={j * (w + 2)} width={w} rx="4" fill={c} initial={{ y: y(0), height: 0 }} animate={{ y: y(m[k]), height: Math.max(y(0) - y(m[k]), 0) }} transition={{ delay: i * 0.06 + j * 0.04, type: 'spring', stiffness: 110, damping: 18 }}><title>{`${k}: ${mxn(m[k])}`}</title></motion.rect>
          ))}
          <text x={(w * 3 + 4) / 2} y={H - 8} textAnchor="middle" className="eje">{m.label}</text>
        </g>
      ))}
    </svg>
  )
}

function Barras({ filas, val, fmt, color }) {
  const max = Math.max(1, ...filas.map(val))
  return (
    <ul className="barras">
      {filas.map((r, i) => (
        <li key={r.nombre}>
          <span className="b-n">{r.nombre}</span>
          <span className="b-pista"><motion.i style={{ background: color }} initial={{ width: 0 }} animate={{ width: `${Math.max((val(r) / max) * 100, 2)}%` }} transition={{ delay: i * 0.05, type: 'spring', stiffness: 100, damping: 18 }} /></span>
          <b>{fmt(val(r))}</b>
        </li>
      ))}
    </ul>
  )
}

export default function Finanzas({ datos, onNuevo }) {
  const r = useMemo(() => resumen(datos), [datos])
  const meta = datos.ajustes.meta_ganancia
  if (!datos.pedidos.length) return <Vacio titulo="Sin datos todavía" texto="Con pedidos y precios capturados verás ingresos, costos y ganancia aquí." accion={<button className="btn primario" onClick={onNuevo}><Icon n="mas" s={18} />Nuevo pedido</button>} />
  const pct = meta ? Math.min((r.gananciaMes / meta) * 100, 100) : 0
  const kpis = [
    ['Ingresos', mxn(r.ingresos), 'naranja'], ['Costos', mxn(r.costos), 'gris'], ['Ganancia', mxn(r.ganancia), 'verde'],
    ['Cobrado', mxn(r.cobrado), 'verde'], ['Por cobrar', mxn(r.porCobrar), r.porCobrar ? 'rojo' : 'verde'], ['Piezas pendientes', r.pendientes, 'tinta'],
  ]
  return (
    <div>
      <div className="enc"><div><h1>Finanzas</h1><p className="sub">Sin contar pedidos cancelados</p></div></div>
      <div className="kpis">
        {kpis.map(([t, v, c], i) => (
          <motion.div key={t} className={`kpi k-${c}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
            <small>{t}</small><b>{v}</b>
          </motion.div>
        ))}
      </div>
      {meta > 0 && (
        <div className="panel meta">
          <div className="t-fila"><h3>Meta del mes</h3><span>{mxn(r.gananciaMes)} de {mxn(meta)}</span></div>
          <div className="prog grande"><motion.div className="prog-r" style={{ background: 'var(--verde)' }} initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ type: 'spring', stiffness: 90, damping: 18 }} /></div>
        </div>
      )}
      <div className="panel">
        <div className="t-fila"><h3>Por mes</h3>
          <span className="leyenda"><i style={{ background: 'var(--naranja)' }} />Ingresos<i style={{ background: 'var(--gris)' }} />Costos<i style={{ background: 'var(--verde)' }} />Ganancia</span></div>
        <Meses meses={r.meses} />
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
