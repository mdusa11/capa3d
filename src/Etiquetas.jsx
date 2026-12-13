import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { fechaLarga } from './calc'
import { Icon, Modal } from './ui'
import './etiquetas.css'

const MAX_RENGLONES = 5
const destino = ped => (ped.token_seguimiento
  ? { url: new URL(`seguimiento.html?t=${encodeURIComponent(ped.token_seguimiento)}`, location.href).href, pie: 'Sigue tu pedido' }
  : { url: new URL('catalogo.html', location.href).href, pie: 'Ve el catálogo' })

function Qr({ texto, qr }) {
  if (!qr) return <span className="et-qr" />
  const q = qr(0, 'M'); q.addData(texto); q.make()
  const n = q.getModuleCount(), m = 2
  let d = ''
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + m} ${y + m}h1v1h-1z`
  return <svg className="et-qr" viewBox={`0 0 ${n + 2 * m} ${n + 2 * m}`} shapeRendering="crispEdges" role="img" aria-label={texto}><rect width="100%" height="100%" fill="#fff" /><path d={d} fill="#000" /></svg>
}

function Etiqueta({ ped, qr }) {
  const { url, pie } = destino(ped)
  const items = ped.items.slice(0, MAX_RENGLONES), mas = ped.items.length - items.length
  return (
    <article className="etiqueta">
      <div className="et-izq">
        <header className="et-marca">
          <svg viewBox="0 0 40 40" aria-hidden="true"><rect x="9" y="6" width="22" height="9" rx="4.5" fill="#DC5620" /><rect x="6" y="16.5" width="28" height="9" rx="4.5" fill="#1F6B5B" /><rect x="3" y="27" width="34" height="9" rx="4.5" fill="#16171A" /></svg>
          <span>capa <em>3D</em></span>
        </header>
        <h3 className="et-cliente">{ped.cliente}</h3>
        <ul className="et-items">
          {items.map(i => <li key={i.id}><b>{i.cantidad}×</b> {i.producto}{i.personalizacion && <small> · {i.personalizacion}</small>}</li>)}
          {mas > 0 && <li className="et-mas">+{mas} más</li>}
          {!ped.items.length && <li className="et-mas">Sin renglones</li>}
        </ul>
        <p className="et-fecha">Entrega <b>{fechaLarga(ped.entrega)}</b></p>
      </div>
      <div className="et-der"><Qr texto={url} qr={qr} /><small>{pie}</small></div>
    </article>
  )
}

export default function Etiquetas({ peds, onCerrar }) {
  const [modo, setModo] = useState(peds.length > 1 ? 'a4' : 'etiqueta')
  const [qr, setQr] = useState(null)
  useEffect(() => { import('qrcode-generator').then(m => setQr(() => m.default)) }, [])
  const hojas = modo === 'a4' ? Array.from({ length: Math.ceil(peds.length / 8) }, (_, k) => peds.slice(k * 8, k * 8 + 8)) : peds.map(p => [p])
  return (
    <>
      <Modal titulo={peds.length === 1 ? `Etiqueta · ${peds[0].cliente}` : `Etiquetas · ${peds.length} pedidos listos`} onClose={onCerrar} ancho={780}>
        <div className="seg et-modo" role="tablist" aria-label="Tamaño">
          {[['etiqueta', 'Etiqueta 100×60 mm'], ['a4', 'Hoja A4 (8 por hoja)']].map(([k, t]) => <button key={k} role="tab" aria-selected={modo === k} className={modo === k ? 'on' : ''} onClick={() => setModo(k)}>{t}</button>)}
        </div>
        <p className="sub">{modo === 'a4' ? 'Imprime en hoja carta o A4 a escala 100 % y recorta por las guías.' : 'Para impresora de etiquetas: elige el papel de 100 × 60 mm y márgenes en cero.'}</p>
        <div className="et-prev">{peds.map(p => <Etiqueta key={p.id} ped={p} qr={qr} />)}</div>
        <div className="form-pie">
          <span className="esp" />
          <button className="btn" onClick={onCerrar}>Cerrar</button>
          <button className="btn primario" disabled={!qr} onClick={() => print()}><Icon n="etiqueta" s={18} />Imprimir</button>
        </div>
      </Modal>
      {createPortal(
        <div id="impresion" className={`imp-${modo}`}>
          <style>{modo === 'a4' ? '@page { size: A4; margin: 12mm 5mm; }' : '@page { size: 100mm 60mm; margin: 0; }'}</style>
          {hojas.map((h, k) => <div key={k} className="et-hoja">{h.map(p => <Etiqueta key={p.id} ped={p} qr={qr} />)}</div>)}
        </div>, document.body)}
    </>
  )
}
