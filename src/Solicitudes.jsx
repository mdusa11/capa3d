import { useState } from 'react'
import { fechaLarga, iso } from './calc'
import { Icon, Vacio, motion, AnimatePresence } from './ui'
import { piezasSolicitud, waSolicitud } from './extras2'

const hace = t => {
  const m = Math.max(Math.round((Date.now() - new Date(t)) / 6e4), 0)
  return m < 1 ? 'ahora' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.floor(m / 60)} h` : fechaLarga(iso(new Date(t)))
}
const CLASE = { Nueva: 'st-ent', Convertida: 'st-listo', Descartada: 'st-canc' }

// Pedidos que llegaron desde el carrito del catálogo, sin precios: el panel los calcula al convertir.
export default function Solicitudes({ datos, onConvertir, onEstado }) {
  const [atendidas, setAtendidas] = useState(false)
  const todas = datos.solicitudes || [], nuevas = todas.filter(s => s.estado === 'Nueva'), otras = todas.filter(s => s.estado !== 'Nueva')
  const lista = atendidas ? otras : nuevas
  return (
    <div>
      <div className="seg sol-seg" role="tablist" aria-label="Solicitudes">
        <button role="tab" aria-selected={!atendidas} className={!atendidas ? 'on' : ''} onClick={() => setAtendidas(false)}>Nuevas ({nuevas.length})</button>
        <button role="tab" aria-selected={atendidas} className={atendidas ? 'on' : ''} onClick={() => setAtendidas(true)}>Atendidas ({otras.length})</button>
      </div>
      {!lista.length ? (
        <Vacio titulo={atendidas ? 'Nada atendido todavía' : 'Sin solicitudes nuevas'} texto={atendidas ? 'Aquí quedan las que conviertes en pedido o descartas.' : 'Cuando alguien arme su carrito en el catálogo y marque «Acepto que me contacten», aparece aquí.'} />
      ) : (
        <div className="cot-lista">
          <AnimatePresence initial={false}>
            {lista.map(s => (
              <motion.article layout="position" key={s.id} className={`cot-card sol-card ${CLASE[s.estado]}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                <div className="p-cab">
                  <div><span className={`badge ${CLASE[s.estado]}`}><i />{s.estado === 'Nueva' ? 'Por confirmar' : s.estado}</span><h3>{s.nombre || 'Sin nombre'}</h3></div>
                  <b className="cot-total">{piezasSolicitud(s)} {piezasSolicitud(s) === 1 ? 'pieza' : 'piezas'}</b>
                </div>
                <ul className="sol-reng">
                  {s.renglones.map((r, k) => <li key={k}><b>{r.cantidad} × {r.nombre}</b>{r.personalizacion && <small>{r.personalizacion}</small>}</li>)}
                </ul>
                <small>{hace(s.creado)}{s.telefono ? ` · ${s.telefono}` : ' · sin teléfono'}</small>
                <div className="cot-acc">
                  {s.estado === 'Nueva' ? <>
                    <button className="btn primario" onClick={() => onConvertir(s)}><Icon n="check" s={16} />Convertir en pedido</button>
                    {s.telefono ? <a className="btn" href={waSolicitud(s)} target="_blank" rel="noopener"><Icon n="wa" s={16} />Abrir WhatsApp</a> : <button className="btn" disabled><Icon n="wa" s={16} />Sin teléfono</button>}
                    <button className="btn" onClick={() => onEstado(s.id, 'Descartada')}><Icon n="x" s={16} />Descartar</button>
                  </> : <button className="btn" onClick={() => onEstado(s.id, 'Nueva')}>Volver a nuevas</button>}
                </div>
              </motion.article>
            ))}
          </AnimatePresence>
        </div>
      )}
    </div>
  )
}
