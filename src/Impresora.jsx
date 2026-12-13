import { useId } from 'react'

// Impresora 3D de brazo en C (estilo A1, sin marca): sube el cabezal y crece la pieza capa por capa con el % real.
const CAPAS = 18
export default function Impresora({ pct = 0, color = '#DC5620', activa = true, ancho = 260 }) {
  const id = useId().replace(/:/g, ''), p = Math.min(Math.max(pct, 0), 100), n = Math.round((p / 100) * CAPAS), ty = (1 - p / 100) * 61.2
  const ancho_capa = i => 34 - Math.abs(i - 6) * 1.5 - (i > 12 ? (i - 12) * 2 : 0)
  return (
    <svg className={`impresora${activa ? ' activa' : ''}`} width={ancho} viewBox="0 0 260 210" role="img" aria-label={`Impresora imprimiendo, ${Math.round(pct)}% de avance`}>
      <defs>
        <linearGradient id={`c${id}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor={color} /><stop offset="1" stopColor={color} stopOpacity=".78" /></linearGradient>
        <radialGradient id={`g${id}`} cx=".5" cy=".5" r=".5"><stop offset="0" stopColor={color} stopOpacity=".55" /><stop offset="1" stopColor={color} stopOpacity="0" /></radialGradient>
      </defs>
      <ellipse cx="130" cy="196" rx="112" ry="8" fill="var(--imp-sombra)" />
      {/* carrete y filamento */}
      <g transform="translate(176 22)">
        <circle r="19" fill="var(--imp-cuerpo)" /><circle r="14" fill={color} /><circle r="14" fill="none" stroke="rgba(0,0,0,.18)" strokeWidth="1" strokeDasharray="2 4" /><circle r="5" fill="var(--imp-hueco)" />
      </g>
      {/* poste en C */}
      <rect x="30" y="26" width="26" height="160" rx="9" fill="var(--imp-cuerpo)" />
      <rect x="38" y="40" width="4" height="126" rx="2" fill="var(--imp-riel)" />
      {/* base y cama */}
      <rect x="22" y="160" width="216" height="30" rx="11" fill="var(--imp-cuerpo)" />
      <rect x="64" y="153" width="150" height="9" rx="4.5" fill="var(--imp-cama)" />
      <rect x="140" y="170" width="26" height="6" rx="3" fill={color} opacity=".9" />
      {/* pieza que crece */}
      <g className="pieza">
        {Array.from({ length: CAPAS }, (_, i) => i < n && (
          <rect key={i} className={i === n - 1 && activa ? 'ultima' : undefined} x={139 - ancho_capa(i) / 2} y={152 - (i + 1) * 3.4} width={ancho_capa(i)} height="3.6" rx="1.6" fill={`url(#c${id})`} stroke="rgba(0,0,0,.14)" strokeWidth=".5" />
        ))}
      </g>
      {/* brazo X que sube con las capas */}
      <g style={{ transform: `translateY(${ty}px)`, transition: 'transform .8s cubic-bezier(.2,.8,.2,1)' }}>
        <rect x="40" y="60" width="150" height="14" rx="7" fill="var(--imp-cuerpo)" />
        <rect x="56" y="65" width="126" height="4" rx="2" fill="var(--imp-riel)" />
        <g className="cabezal">
          <rect x="0" y="52" width="26" height="30" rx="7" fill="var(--imp-cabezal)" />
          <rect x="4" y="58" width="18" height="6" rx="3" fill={color} />
          <path d="M10 82h6l-3 9z" fill="var(--imp-riel)" />
          {activa && <circle className="brillo" cx="13" cy="92" r="11" fill={`url(#g${id})`} />}
        </g>
      </g>
      <path d={`M176 41 C150 46 128 ${40 + ty * 0.6} 112 ${62 + ty}`} fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" opacity=".65" style={{ transition: 'd .8s' }} />
    </svg>
  )
}
