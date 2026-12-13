import { useEffect, useState } from 'react'
import { SUPABASE_URL, SUPABASE_KEY } from '../config'

const DEMO = new URLSearchParams(location.search).has('demo')
const TOKEN = new URLSearchParams(location.search).get('t') || ''
const mxn = n => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 }).format(n || 0)
const tel = t => { const d = String(t || '').replace(/\D/g, ''); return d.length === 10 ? `52${d}` : d }
const PASOS = [['Pendiente', 'Recibido'], ['Imprimiendo', 'Imprimiendo'], ['Listo', 'Listo'], ['Entregado', 'Entregado']]
const FRASE = {
  Pendiente: 'Ya tenemos tu pedido. En cuanto haya lugar en la impresora empezamos.',
  Imprimiendo: 'Tu pedido se está imprimiendo.',
  Listo: '¡Tu pedido está listo! Coordina con nosotros para recogerlo o recibirlo.',
  Entregado: 'Tu pedido ya fue entregado. ¡Gracias por tu compra!',
  Cancelado: 'Este pedido fue cancelado. Si crees que es un error, escríbenos.',
}

async function cargar() {
  if (DEMO) return (await import('./seguimiento-demo.js')).datosDemo(TOKEN)
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/capa3d_seguimiento`, {
    method: 'POST', headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_token: TOKEN }),
  })
  if (!r.ok) throw new Error('http')
  return r.json()
}

const Marca = ({ s = 32 }) => (
  <svg width={s} height={s} viewBox="0 0 40 40" aria-hidden="true">
    <rect x="9" y="6" width="22" height="9" rx="4.5" fill="#DC5620" /><rect x="6" y="16.5" width="28" height="9" rx="4.5" fill="#1F6B5B" /><rect x="3" y="27" width="34" height="9" rx="4.5" fill="#17181B" />
  </svg>
)
const Check = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>
const Wa = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20l1.3-4.2A8 8 0 1112 20a8 8 0 01-3.8-1zM9 9c0 3 3 6 6 6l1-2-2-1-1 1c-1-.5-2-1.5-2.5-2.5l1-1-1-2z" /></svg>

function Anillo({ pct }) {
  const R = 52, C = 2 * Math.PI * R
  return (
    <svg className="anillo" viewBox="0 0 120 120" role="img" aria-label={`${Math.round(pct)}% de avance`}>
      <circle cx="60" cy="60" r={R} fill="none" stroke="#EEF0F2" strokeWidth="12" />
      <circle cx="60" cy="60" r={R} fill="none" stroke={pct >= 100 ? '#1F6B5B' : '#DC5620'} strokeWidth="12" strokeLinecap="round" strokeDasharray={`${(Math.min(pct, 100) / 100) * C} ${C}`} transform="rotate(-90 60 60)" />
      <text x="60" y="68" textAnchor="middle" className="anillo-t">{Math.round(pct)}%</text>
    </svg>
  )
}

function Estado({ titulo, texto, accion }) {
  return <div className="estado"><Marca s={64} /><h1>{titulo}</h1><p>{texto}</p>{accion}</div>
}

export default function Seguimiento() {
  const [d, setD] = useState(null), [error, setError] = useState(false)
  const intentar = () => { setError(false); setD(null); cargar().then(setD).catch(() => setError(true)) }
  useEffect(intentar, [])
  if (error) return <Estado titulo="No pudimos cargar tu pedido" texto="Revisa tu internet e inténtalo de nuevo." accion={<button className="btn primario" onClick={intentar}>Reintentar</button>} />
  if (!d) return <div className="cargando" aria-label="Cargando"><span /><span /><span /></div>
  if (!d.encontrado) return <Estado titulo="No encontramos este pedido" texto="Revisa que el link esté completo o pídenos uno nuevo por WhatsApp." />

  const cancelado = d.estado === 'Cancelado', paso = PASOS.findIndex(p => p[0] === d.estado), pct = d.piezas ? (d.hechas / d.piezas) * 100 : 0
  const entrega = d.entrega ? new Date(d.entrega.replace(/-/g, '/')).toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }) : null
  const msj = `Hola, te escribo por mi pedido: ${location.origin}${location.pathname}?t=${TOKEN}`
  return (
    <div className="pagina">
      <header className="cab">
        <div className="franja" aria-hidden="true"><i /><i /><i /></div>
        <div className="cab-in"><div className="marca"><Marca /><span>capa <em>3D</em></span></div></div>
      </header>
      <main className="cuerpo">
        <h1>{d.nombre}</h1>
        <p className={`frase${cancelado ? ' canc' : ''}`}>{FRASE[d.estado] || ''}</p>
        {cancelado ? null : (
          <ol className="linea" aria-label="Estado del pedido">
            {PASOS.map(([k, t], i) => (
              <li key={k} className={i < paso ? 'hecho' : i === paso ? 'actual' : ''} aria-current={i === paso ? 'step' : undefined}>
                <span className="punto">{i < paso || (i === paso && paso === 3) ? <Check /> : i + 1}</span>
                <b>{t}</b>
              </li>
            ))}
          </ol>
        )}
        <section className="tarjetas">
          {!cancelado && (
            <div className="caja avance">
              <Anillo pct={pct} />
              <div><small>Avance</small><b>{d.hechas} de {d.piezas} {d.piezas === 1 ? 'pieza' : 'piezas'}</b>
                <small className="entrega">{d.estado === 'Entregado' ? 'Entregado' : 'Entrega estimada'}</small><b>{entrega ? entrega.charAt(0).toUpperCase() + entrega.slice(1) : 'Por confirmar'}</b></div>
            </div>
          )}
          <div className="caja">
            <h2>Tu pedido incluye</h2>
            <ul className="prods">{d.items.map((i, k) => <li key={k}><b>{i.cantidad} × {i.producto}</b>{i.personalizacion && <small>{i.personalizacion}</small>}</li>)}</ul>
          </div>
          {!cancelado && (
            <div className="caja">
              <h2>Pago</h2>
              <dl className="pago">
                <div><dt>Total</dt><dd>{mxn(d.total)}</dd></div>
                <div><dt>Pagado</dt><dd>{mxn(d.pagado)}</dd></div>
                <div className={d.saldo > 0 ? 'saldo' : 'saldo ok'}><dt>Saldo</dt><dd>{d.saldo > 0 ? mxn(d.saldo) : 'Liquidado'}</dd></div>
              </dl>
            </div>
          )}
        </section>
        {d.whatsapp && <a className="btn primario ancho" href={`https://wa.me/${tel(d.whatsapp)}?text=${encodeURIComponent(msj)}`} target="_blank" rel="noopener"><Wa />Escribirnos por WhatsApp</a>}
        <footer className="pie">Capa 3D · Impresión 3D personalizada</footer>
      </main>
    </div>
  )
}
