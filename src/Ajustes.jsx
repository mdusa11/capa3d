import { useState } from 'react'
import { Icon } from './ui'
import { promedioKg, mxn2, umbralG, UMBRAL, margenObjAj, redondeoAj, anticipoAj } from './calc'
import { DEMO } from './api'

export default function Ajustes({ datos, tema, onTema, onGuardar, onSalir }) {
  const a = datos.ajustes
  const [f, setF] = useState({ costo_kg: a.costo_kg ?? 0, costo_hora: a.costo_hora ?? 0, meta_ganancia: a.meta_ganancia ?? 0, margen_placas: a.margen_placas ?? 40, alerta_g: umbralG(a), margen_obj: margenObjAj(a), redondeo: redondeoAj(a), anticipo_pct: anticipoAj(a) })
  const [busy, setBusy] = useState(false)
  const set = k => e => setF({ ...f, [k]: e.target.value })
  const prom = promedioKg(datos.rollos || [])
  const campo = (k, t, ayuda) => <label>{t}<input type="number" min="0" step="any" inputMode="decimal" value={f[k]} onChange={set(k)} /><small>{ayuda}</small></label>
  return (
    <div>
      <div className="enc"><div><h1>Ajustes</h1><p className="sub">Con esto se calcula el costo de cada producto</p></div></div>
      <form className="panel form" onSubmit={async e => { e.preventDefault(); setBusy(true); await onGuardar({ costo_kg: +f.costo_kg || 0, costo_hora: +f.costo_hora || 0, meta_ganancia: +f.meta_ganancia || 0, margen_placas: Math.max(0, Math.round(+f.margen_placas || 0)), alerta_g: Math.max(0, Math.round(+f.alerta_g || 0)), margen_obj: Math.min(95, Math.max(0, Math.round(+f.margen_obj || 0))), redondeo: +f.redondeo, anticipo_pct: Math.min(100, Math.max(0, Math.round(+f.anticipo_pct || 0))) }); setBusy(false) }}>
        {campo('costo_kg', 'Costo del filamento por kg (MXN)', 'Costo por gramo = kg ÷ 1,000')}
        <div className="prom">
          <button type="button" className="btn" disabled={prom == null} onClick={() => setF({ ...f, costo_kg: prom })}>Usar promedio de mis rollos</button>
          <small>{prom == null ? 'Captura el costo de tus rollos en Filamento para calcularlo.' : `${mxn2(prom)} por kg, promedio ponderado de tus rollos activos. Pulsa Guardar para aplicarlo.`}</small>
        </div>
        {campo('costo_hora', 'Costo por hora de máquina (MXN)', 'Luz y desgaste de la impresora')}
        {campo('meta_ganancia', 'Meta de ganancia mensual (MXN)', 'Se compara contra la ganancia del mes en Finanzas')}
        {campo('margen_placas', 'Margen entre placas (minutos)', 'Tiempo para quitar la placa, limpiar la cama y cargar la siguiente; se suma en los horarios de la cola')}
        {campo('alerta_g', 'Avisar cuando queden menos de (g)', `Rollos con menos de este peso se marcan «Se está acabando» (por defecto ${UMBRAL} g)`)}
        <h3 className="aj-sec">Cotizador</h3>
        {campo('margen_obj', 'Margen objetivo (%)', 'Ganancia sobre el precio: con 60 %, el sugerido es el costo ÷ 0.40')}
        <label>Redondeo del precio sugerido
          <select value={f.redondeo} onChange={set('redondeo')}><option value="0">Al peso</option><option value="5">Hacia arriba a $5</option><option value="10">Hacia arriba a $10</option></select>
        </label>
        {campo('anticipo_pct', 'Anticipo sugerido (%)', 'Se muestra en el total de cada cotización')}
        <div className="form-pie"><span className="esp" /><button className="btn primario" disabled={busy}>{busy ? 'Guardando…' : 'Guardar ajustes'}</button></div>
      </form>
      <div className="panel fila-aj">
        <div><h3>Apariencia</h3><p className="sub">Claro, oscuro o el del dispositivo</p></div>
        <div className="seg">
          {[['auto', 'Auto'], ['light', 'Claro'], ['dark', 'Oscuro']].map(([k, t]) => <button key={k} className={tema === k ? 'on' : ''} onClick={() => onTema(k)}>{t}</button>)}
        </div>
      </div>
      <div className="panel fila-aj">
        <div><h3>Sesión</h3><p className="sub">{DEMO ? 'Modo demo: los datos viven solo en memoria.' : 'La clave se guarda solo mientras esta pestaña esté abierta.'}</p></div>
        <button className="btn" onClick={onSalir}><Icon n="salir" s={18} />Cerrar sesión</button>
      </div>
    </div>
  )
}
