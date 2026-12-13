import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'

export const reduce = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches } catch { return false } }
export const vibrar = (ms = 14) => { try { if (!reduce()) navigator.vibrate?.(ms) } catch { /* sin vibración */ } }

// Confeti ligero en un canvas propio (sin libs): ~70 partículas, 1.6 s, se limpia solo.
export function confeti(origen) {
  if (reduce() || typeof document === 'undefined') return
  const cv = document.createElement('canvas'), dpr = Math.min(devicePixelRatio || 1, 2)
  const W = innerWidth, H = innerHeight
  cv.width = W * dpr; cv.height = H * dpr
  Object.assign(cv.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: 200 })
  document.body.appendChild(cv)
  const g = cv.getContext('2d'); g.scale(dpr, dpr)
  const col = ['#DC5620', '#1F6B5B', '#F2A07F', '#82C5B5', '#F5C542', '#3F5A8C'], o = origen || { x: W / 2, y: H * 0.35 }
  const ps = Array.from({ length: 70 }, () => {
    const a = Math.random() * Math.PI * 2, v = 4 + Math.random() * 7
    return { x: o.x, y: o.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 5, w: 5 + Math.random() * 6, h: 3 + Math.random() * 4, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: col[(Math.random() * col.length) | 0] }
  })
  const t0 = performance.now()
  const paso = t => {
    const k = (t - t0) / 1600
    g.clearRect(0, 0, W, H)
    for (const p of ps) {
      p.vy += 0.28; p.vx *= 0.992; p.x += p.vx; p.y += p.vy; p.r += p.vr
      g.save(); g.globalAlpha = Math.max(0, 1 - k * k); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); g.restore()
    }
    k < 1 ? requestAnimationFrame(paso) : cv.remove()
  }
  requestAnimationFrame(paso)
}

// Número que cuenta hacia arriba (respeta reduced-motion).
export function Numero({ valor, fmt = v => Math.round(v).toLocaleString('es-MX'), dur = 900 }) {
  const [v, setV] = useState(() => (reduce() ? valor : 0)), ant = useRef(reduce() ? valor : 0)
  useEffect(() => {
    if (reduce()) { setV(valor); return }
    const de = ant.current, t0 = performance.now(); let raf
    const paso = t => { const k = Math.min((t - t0) / dur, 1), e = 1 - Math.pow(1 - k, 3); setV(de + (valor - de) * e); k < 1 ? (raf = requestAnimationFrame(paso)) : (ant.current = valor) }
    raf = requestAnimationFrame(paso)
    return () => { cancelAnimationFrame(raf); ant.current = valor }
  }, [valor, dur])
  return <>{fmt(v)}</>
}

// Anillo de avance tipo Apple Watch.
export function Anillo({ pct = 0, size = 48, trazo = 6, color = 'var(--verde)', children, etiqueta }) {
  const r = (size - trazo) / 2, c = size / 2, p = Math.min(Math.max(pct, 0), 100) / 100
  return (
    <span className="anillo" style={{ width: size, height: size }} role="img" aria-label={etiqueta || `${Math.round(pct)}%`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={c} cy={c} r={r} fill="none" stroke="var(--borde)" strokeWidth={trazo} />
        <motion.circle cx={c} cy={c} r={r} fill="none" stroke={color} strokeWidth={trazo} strokeLinecap="round" transform={`rotate(-90 ${c} ${c})`}
          initial={{ pathLength: 0 }} animate={{ pathLength: p || 0.001 }} transition={{ duration: 0.9, ease: [0.2, 0.8, 0.2, 1] }} style={{ filter: 'drop-shadow(0 0 3px color-mix(in srgb, ' + color + ' 50%, transparent))' }} />
      </svg>
      <span className="anillo-c">{children ?? <b>{Math.round(pct)}<small>%</small></b>}</span>
    </span>
  )
}

export const Esqueleto = ({ n = 3, alto = 110 }) => (
  <div className="esq" aria-busy="true" aria-label="Cargando">
    <div className="esq-b" style={{ width: '38%', height: 30 }} /><div className="esq-b" style={{ width: '60%', height: 14, marginTop: 8 }} />
    <div className="esq-kpis">{Array.from({ length: 4 }, (_, i) => <div key={i} className="esq-b" style={{ height: 74 }} />)}</div>
    {Array.from({ length: n }, (_, i) => <div key={i} className="esq-b" style={{ height: alto, marginTop: 12 }} />)}
  </div>
)
