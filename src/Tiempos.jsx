import { useMemo, useState } from 'react'
import { Vacio } from './ui'
import { fmtDias, statsTiempos } from './extras2'

const pct = v => (v == null ? '—' : `${Math.round(v)} %`)

function Tabla({ titulo, filas }) {
  return (
    <div className="panel">
      <h3>{titulo}</h3>
      <div className="tiempos-tabla" role="table" aria-label={titulo}>
        <div className="tt-fila tt-cab" role="row"><span role="columnheader">Nombre</span><span role="columnheader">Entregas</span><span role="columnheader">Mediana</span><span role="columnheader">Promedio</span><span role="columnheader">A tiempo</span></div>
        {filas.map(f => (
          <div key={f.nombre} className="tt-fila" role="row">
            <span role="cell" className="tt-n">{f.nombre}</span><span role="cell">{f.n}{f.aprox ? ` (${f.aprox}≈)` : ''}</span>
            <span role="cell"><b>{fmtDias(f.mediana)}</b></span><span role="cell">{fmtDias(f.promedio)}</span><span role="cell">{pct(f.aTiempo)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// Cuánto tardas de verdad desde que se crea el pedido hasta que lo entregas.
export default function Tiempos({ datos }) {
  const [exactas, setExactas] = useState(false)
  const s = useMemo(() => statsTiempos(datos, { soloExactas: exactas }), [datos, exactas])
  const hayAprox = datos.pedidos.some(p => p.estado === 'Entregado' && p.entregado_aprox)
  const t = s.total
  if (!t.n && !hayAprox) return <Vacio titulo="Aún no hay entregas medidas" texto="Cada pedido que marques como Entregado guarda su fecha real y aquí verás cuántos días tardas." />
  return (
    <div>
      <div className="kpis kpis-t">
        <div className="kpi k-naranja"><small>Mediana</small><b>{fmtDias(t.mediana)}</b></div>
        <div className="kpi k-verde"><small>Promedio</small><b>{fmtDias(t.promedio)}</b></div>
        <div className="kpi k-tinta"><small>Entregados a tiempo</small><b>{pct(t.aTiempo)}</b></div>
        <div className="kpi k-gris"><small>Entregas medidas</small><b>{t.n}</b></div>
      </div>
      <p className="sub tiempos-nota">Días desde que se creó el pedido hasta que lo marcaste Entregado. «A tiempo» compara contra la fecha prometida ({t.conFecha} {t.conFecha === 1 ? 'pedido tiene' : 'pedidos tienen'} fecha).
        {hayAprox && <> Las marcadas con ≈ ya estaban entregadas antes de que existiera este registro y usan la última modificación del pedido, así que son aproximadas.</>}</p>
      {hayAprox && <label className="switch tiempos-sw"><input type="checkbox" role="switch" checked={exactas} onChange={e => setExactas(e.target.checked)} /><span className="sw" aria-hidden="true" /><b>Solo con fecha exacta</b></label>}
      {t.n ? <div className="dos-col"><Tabla titulo="Por producto" filas={s.porProducto} /><Tabla titulo="Por categoría" filas={s.porCategoria} /></div> : <Vacio titulo="Sin entregas con fecha exacta" texto="Apaga el filtro para incluir las aproximadas." />}
    </div>
  )
}
