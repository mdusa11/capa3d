import { motion } from './ui'

export function Barras({ filas, val, fmt, color }) {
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
