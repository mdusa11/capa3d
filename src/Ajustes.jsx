import { useEffect, useState } from 'react'
import { Icon } from './ui'
import { promedioKg, mxn2, umbralG, UMBRAL, margenObjAj, redondeoAj, anticipoAj } from './calc'
import { DEMO } from './api'
import { GaleriaAdmin } from './Galeria'
import { MetasAjustes } from './Metas'

export default function Ajustes({ datos, tema, onTema, onGuardar, onSalir, onAviso, recordado, onCerrarTodas, children }) {
  const a = datos.ajustes
  const [f, setF] = useState({ costo_kg: a.costo_kg ?? 0, costo_hora: a.costo_hora ?? 0, meta_ganancia: a.meta_ganancia ?? 0, margen_placas: a.margen_placas ?? 40, alerta_g: umbralG(a), horas_iniciales: a.horas_iniciales ?? 0, margen_obj: margenObjAj(a), redondeo: redondeoAj(a), anticipo_pct: anticipoAj(a), catalogo_activo: !!a.catalogo_activo, whatsapp_negocio: a.whatsapp_negocio || '', catalogo_titulo: a.catalogo_titulo || 'Catálogo Capa 3D', catalogo_intro: a.catalogo_intro || '', instagram: a.instagram || '' })
  const [busy, setBusy] = useState(false)
  const set = k => e => setF({ ...f, [k]: e.target.value })
  const enlace = new URL(`catalogo.html${DEMO ? '?demo' : ''}`, location.href).href
  const copiar = async t => { try { await navigator.clipboard.writeText(t); onAviso?.('Enlace copiado') } catch { onAviso?.('No se pudo copiar') } }
  const compartir = async () => { if (navigator.share) { try { await navigator.share({ title: f.catalogo_titulo, text: 'Mira lo que hacemos en Capa 3D', url: enlace }) } catch { /* cancelado */ } } else copiar(enlace) }
  const prom = promedioKg(datos.rollos || [])
  const campo = (k, t, ayuda) => <label>{t}<input type="number" min="0" step="any" inputMode="decimal" value={f[k]} onChange={set(k)} /><small>{ayuda}</small></label>
  return (
    <div>
      <div className="enc"><div><h1>Ajustes</h1><p className="sub">Con esto se calcula el costo de cada producto</p></div></div>
      <form className="panel form" onSubmit={async e => { e.preventDefault(); setBusy(true); await onGuardar({ costo_kg: +f.costo_kg || 0, costo_hora: +f.costo_hora || 0, meta_ganancia: +f.meta_ganancia || 0, margen_placas: Math.max(0, Math.round(+f.margen_placas || 0)), alerta_g: Math.max(0, Math.round(+f.alerta_g || 0)), horas_iniciales: Math.max(0, +f.horas_iniciales || 0), catalogo_activo: !!f.catalogo_activo, whatsapp_negocio: f.whatsapp_negocio.trim(), catalogo_titulo: f.catalogo_titulo.trim() || 'Catálogo Capa 3D', catalogo_intro: f.catalogo_intro.trim(), instagram: f.instagram.trim().replace(/^@/, ''), margen_obj: Math.min(95, Math.max(0, Math.round(+f.margen_obj || 0))), redondeo: +f.redondeo, anticipo_pct: Math.min(100, Math.max(0, Math.round(+f.anticipo_pct || 0))) }); setBusy(false) }}>
        {campo('costo_kg', 'Costo del filamento por kg (MXN)', 'Costo por gramo = kg ÷ 1,000')}
        <div className="prom">
          <button type="button" className="btn" disabled={prom == null} onClick={() => setF({ ...f, costo_kg: prom })}>Usar promedio de mis rollos</button>
          <small>{prom == null ? 'Captura el costo de tus rollos en Filamento para calcularlo.' : `${mxn2(prom)} por kg, promedio ponderado de tus rollos activos. Pulsa Guardar para aplicarlo.`}</small>
        </div>
        {campo('costo_hora', 'Costo por hora de máquina (MXN)', 'Luz y desgaste de la impresora')}
        {campo('meta_ganancia', 'Meta de ganancia mensual (MXN)', 'Se compara contra la ganancia del mes en Finanzas')}
        {campo('margen_placas', 'Margen entre placas (minutos)', 'Tiempo para quitar la placa, limpiar la cama y cargar la siguiente; se suma en los horarios de la cola')}
        {campo('alerta_g', 'Avisar cuando queden menos de (g)', `Rollos con menos de este peso se marcan «Se está acabando» (por defecto ${UMBRAL} g)`)}
        {campo('horas_iniciales', 'Horas de impresión iniciales', 'El total de horas de impresión que ves hoy en la impresora. A eso se suman las placas que termines; se usa en Cola › Mantenimiento')}
        <h3 className="aj-sec">Cotizador</h3>
        {campo('margen_obj', 'Margen objetivo (%)', 'Ganancia sobre el precio: con 60 %, el sugerido es el costo ÷ 0.40')}
        <label>Redondeo del precio sugerido
          <select value={f.redondeo} onChange={set('redondeo')}><option value="0">Al peso</option><option value="5">Hacia arriba a $5</option><option value="10">Hacia arriba a $10</option></select>
        </label>
        {campo('anticipo_pct', 'Anticipo sugerido (%)', 'Se muestra en el total de cada cotización')}
        <h3 className="aj-sec">Catálogo público</h3>
        <label className="switch"><input type="checkbox" role="switch" checked={f.catalogo_activo} onChange={e => setF({ ...f, catalogo_activo: e.target.checked })} /><span className="sw" aria-hidden="true" /><b>Catálogo activo</b></label>
        <small className="sub">Una página sin clave con los productos que marques como «En catálogo». Mientras esté apagado, el enlace dice «Catálogo no disponible».</small>
        <label>WhatsApp del negocio<input type="tel" inputMode="tel" maxLength={20} value={f.whatsapp_negocio} onChange={set('whatsapp_negocio')} placeholder="33 1234 5678" /><small>Con lada. Sin número no se muestran los botones de pedir.</small></label>
        <label>Título<input maxLength={80} value={f.catalogo_titulo} onChange={set('catalogo_titulo')} /></label>
        <label>Texto de bienvenida<textarea rows="2" maxLength={400} value={f.catalogo_intro} onChange={set('catalogo_intro')} placeholder="Impresión 3D personalizada. Elige, ponle tu nombre y te lo hacemos." /></label>
        <label>Instagram (opcional)<input maxLength={30} value={f.instagram} onChange={set('instagram')} placeholder="usuario" /></label>
        <div className="enlace-cat">
          <small>Enlace para compartir</small>
          <input readOnly value={enlace} onFocus={e => e.target.select()} aria-label="Enlace del catálogo" />
          <div className="enlace-bot">
            <button type="button" className="btn" onClick={() => copiar(enlace)}>Copiar enlace</button>
            <a className="btn" href={enlace} target="_blank" rel="noopener">Ver catálogo</a>
            <button type="button" className="btn" onClick={compartir}>Compartir</button>
          </div>
          <small>Guarda los ajustes para que los cambios se vean en el catálogo.</small>
        </div>
        <div className="form-pie"><span className="esp" /><button className="btn primario" disabled={busy}>{busy ? 'Guardando…' : 'Guardar ajustes'}</button></div>
      </form>
      <MetasAjustes datos={datos} />
      <GaleriaAdmin />
      {children}
      <div className="panel fila-aj">
        <div><h3>Apariencia</h3><p className="sub">Claro, oscuro o el del dispositivo</p></div>
        <div className="seg">
          {[['auto', 'Auto'], ['light', 'Claro'], ['dark', 'Oscuro']].map(([k, t]) => <button key={k} className={tema === k ? 'on' : ''} onClick={() => onTema(k)}>{t}</button>)}
        </div>
      </div>
      <Instalar />
      <div className="panel fila-aj">
        <div><h3>Sesión</h3><p className="sub">{DEMO ? 'Modo demo: los datos viven solo en memoria.' : recordado ? 'Este dispositivo está recordado: no te pide la clave al abrir. Tu clave no se guarda aquí.' : 'La clave se guarda solo mientras esta pestaña esté abierta. Para no escribirla cada vez, sal y entra con «Recordar en este dispositivo».'}</p></div>
        <div className="ses-bot">
          <button className="btn" onClick={onSalir}><Icon n="salir" s={18} />Cerrar sesión</button>
          {!DEMO && <button className="btn" onClick={onCerrarTodas}>Cerrar en todos los dispositivos</button>}
        </div>
      </div>
    </div>
  )
}

// Instalar como app: Android/Chrome usa el aviso del navegador; en iPhone se explica «Agregar a inicio».
function Instalar() {
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const [ev, setEv] = useState(() => window.__instalar || null)
  useEffect(() => { const f = () => setEv(window.__instalar || null); addEventListener('capa3d-instalable', f); return () => removeEventListener('capa3d-instalable', f) }, [])
  const instalar = async () => { ev.prompt(); await ev.userChoice.catch(() => {}); window.__instalar = null; setEv(null) }
  return (
    <div className="panel fila-aj">
      <div>
        <h3>App en el celular</h3>
        <p className="sub">{standalone ? 'Ya la estás usando como app.'
          : ev ? 'Instálala para abrirla desde tu pantalla de inicio, a pantalla completa.'
          : ios ? 'En Safari toca Compartir (el cuadro con flecha) › «Agregar a inicio». Ábrela desde el ícono y entra una vez con «Recordar».'
          : 'En Chrome abre el menú ⋮ › «Instalar app» o «Agregar a la pantalla principal». Ábrela desde el ícono y entra una vez con «Recordar».'}</p>
      </div>
      {ev && !standalone && <button className="btn primario" onClick={instalar}><Icon n="mas" s={18} />Instalar</button>}
    </div>
  )
}
