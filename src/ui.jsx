import { useEffect, useState } from 'react'
import { motion, AnimatePresence, MotionConfig } from 'framer-motion'
import { COLOR, alerta } from './calc'

const P = {
  hoy: 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6',
  tablero: 'M4 4h5v16H4zM10 4h4v10h-4zM15 4h5v13h-5z',
  entregas: 'M5 5h14v15H5zM5 10h14M9 3v4M15 3v4',
  productos: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5',
  finanzas: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  cola: 'M12 3l9 5-9 5-9-5zM3 12.5l9 5 9-5M3 17l9 5 9-5',
  ajustes: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19 12l2-1.5-2-3.4-2.4.8a7 7 0 00-1.8-1L14.4 4h-4l-.4 2.9a7 7 0 00-1.8 1L5.9 7.1l-2 3.4L5.9 12l-.1 1 .1 1-2 1.5 2 3.4 2.4-.8a7 7 0 001.8 1l.4 2.9h4l.4-2.9a7 7 0 001.8-1l2.4.8 2-3.4L19 14',
  filamento: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 14.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM12 3v3M12 18v3',
  copiar: 'M9 9h11v11H9zM5 15V5h10',
  campana: 'M6 16v-5a6 6 0 0112 0v5l2 2H4zM10 21h4',
  etiqueta: 'M3 12V4h8l10 10-8 8zM7.5 7.5h.01',
  cotizar: 'M6 3h12v18H6zM9 7h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01',
  copiar2: 'M8 8h12v12H8zM4 16V4h12',
  mas: 'M12 5v14M5 12h14',
  x: 'M6 6l12 12M18 6L6 18',
  izq: 'M15 5l-7 7 7 7',
  der: 'M9 5l7 7-7 7',
  sol: 'M12 16a4 4 0 100-8 4 4 0 000 8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5',
  luna: 'M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z',
  basura: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
  editar: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  menos: 'M5 12h14',
  tel: 'M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A15 15 0 013 6a2 2 0 012-2z',
  arriba: 'M6 15l6-6 6 6',
  abajo: 'M6 9l6 6 6-6',
  play: 'M8 5v14l11-7z',
  check: 'M5 12l5 5 9-10',
  camara: 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 100-7 3.5 3.5 0 000 7z',
  subir: 'M12 16V5M7 10l5-5 5 5M5 19h14',
  salir: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9',
  clientes: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2.5 20a6.5 6.5 0 0113 0M16 4.5a3.5 3.5 0 010 6.6M18 14a6 6 0 013.5 5.5',
  gastos: 'M4 6h16v12H4zM4 10h16M8 15h3',
  wa: 'M4 20l1.3-4.2A8 8 0 1112 20a8 8 0 01-3.8-1zM9 9c0 3 3 6 6 6l1-2-2-1-1 1c-1-.5-2-1.5-2.5-2.5l1-1-1-2z',
  enlace: 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1',
  bajar: 'M12 4v11M7 10l5 5 5-5M5 19h14',
  galeria: 'M4 5h16v14H4zM4 15l5-5 4 4 3-3 4 4M9 9.5h.01',
  asistente: 'M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6zM19 14l.8 2.2L22 17l-2.2.8L19 20l-.8-2.2L16 17l2.2-.8zM5 15l.6 1.4L7 17l-1.4.6L5 19l-.6-1.4L3 17l1.4-.6z',
  enviar: 'M5 12h13M13 6l6 6-6 6',
  rayo: 'M13 2L4 14h7l-1 8 9-12h-7z',
  diamante: 'M6 4h12l4 5-10 11L2 9zM2 9h20M9.5 4L12 20l2.5-16',
  corona: 'M4 18h16M4.5 15L3 7l5 3.5L12 4l4 6.5L21 7l-1.5 8z',
  detener: 'M8 8h8v8H8z',
  refrescar: 'M20 11a8 8 0 10-2.3 5.7M20 4v7h-7',
  clip: 'M20 11.5l-8.2 8.2a5 5 0 01-7.1-7.1l8.5-8.5a3.3 3.3 0 014.7 4.7l-8.5 8.5a1.7 1.7 0 01-2.4-2.4l7.8-7.8',
  doc: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6',
}
export const Icon = ({ n, s = 20 }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[n]} /></svg>
)

export function Foto({ src, cls = 'foto' }) {
  const [mal, setMal] = useState(false)
  useEffect(() => setMal(false), [src])
  return src && !mal
    ? <img className={cls} src={src} alt="" loading="lazy" onError={() => setMal(true)} />
    : <span className={`${cls} sin`} aria-hidden="true"><Icon n="productos" s={22} /></span>
}

export const Marca = ({ s = 28 }) => (
  <svg width={s} height={s} viewBox="0 0 40 40" aria-hidden="true">
    <rect x="9" y="6" width="22" height="9" rx="4.5" fill="var(--naranja)" />
    <rect x="6" y="16.5" width="28" height="9" rx="4.5" fill="var(--verde)" />
    <rect x="3" y="27" width="34" height="9" rx="4.5" fill="var(--tinta)" />
  </svg>
)

export const Estado = ({ e }) => <span className={`badge st-${COLOR[e]}`}><i />{e}</span>

export const Alerta = ({ ped }) => {
  const a = alerta(ped)
  return a ? <span className={`alerta al-${a.tipo}`}>{a.texto}</span> : null
}

export const Progreso = ({ pct, color }) => (
  <div className="prog" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
    <motion.div className="prog-r" style={color ? { background: color } : null} initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} />
  </div>
)

// Con modales encimados (el detalle sale animando mientras entra el formulario) el scroll se libera solo al cerrar el último.
let bloqueos = 0
export function Modal({ onClose, titulo, children, ancho }) {
  useEffect(() => {
    const f = e => e.key === 'Escape' && onClose()
    addEventListener('keydown', f)
    bloqueos++; document.body.style.overflow = 'hidden'
    return () => { removeEventListener('keydown', f); if (--bloqueos <= 0) { bloqueos = 0; document.body.style.overflow = '' } }
  }, [onClose])
  return (
    <motion.div className="velo" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <motion.div className="hoja" style={ancho ? { maxWidth: ancho } : null} role="dialog" aria-modal="true" aria-label={titulo}
        initial={{ y: 40, opacity: 0, scale: 0.98 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ y: 40, opacity: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 30 }}>
        <header className="hoja-cab">
          <h2>{titulo}</h2>
          <button className="icono" onClick={onClose} aria-label="Cerrar"><Icon n="x" /></button>
        </header>
        <div className="hoja-cuerpo">{children}</div>
      </motion.div>
    </motion.div>
  )
}
export { AnimatePresence, motion, MotionConfig }

export const Vacio = ({ titulo, texto, accion }) => (
  <div className="vacio">
    <svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true">
      <rect x="22" y="14" width="52" height="18" rx="9" fill="var(--naranja)" />
      <rect x="14" y="39" width="68" height="18" rx="9" fill="var(--verde)" />
      <rect x="6" y="64" width="84" height="18" rx="9" fill="var(--tinta)" />
    </svg>
    <h3>{titulo}</h3>
    <p>{texto}</p>
    {accion}
  </div>
)

export function useAncho(px) {
  const q = `(max-width: ${px}px)`
  const [m, setM] = useState(() => matchMedia(q).matches)
  useEffect(() => {
    const mm = matchMedia(q), f = () => setM(mm.matches)
    mm.addEventListener('change', f)
    return () => mm.removeEventListener('change', f)
  }, [q])
  return m
}
