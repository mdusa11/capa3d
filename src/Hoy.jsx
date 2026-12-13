import { useEffect, useMemo, useState } from 'react'
import { avance, cadenaCola, colorPlaca, diasPara, fechaLarga, fmtDur, fmtG, fmtHora, hoyISO, mxn, nombreRollo, num, pctPlaca, pocoRollo, porEntrega, principalDe, resumen, umbralG } from './calc'
import { Alerta, Estado, Foto, Icon, Progreso, Vacio, motion } from './ui'
import { Anillo, Numero } from './fx'
import Impresora from './Impresora'
import { Carrete } from './Filamento'
import Entregas from './Entregas'
import { MetasHoy } from './Metas'
import { mantPendientes, metasVigentes, solicitudesNuevas } from './extras2'

const Panel = ({ titulo, extra, children, cls = '' }) => (
  <section className={`panel hoy-panel ${cls}`}><div className="t-fila hoy-cab"><h3>{titulo}</h3>{extra}</div>{children}</section>
)

function ImprimiendoAhora({ datos, ahora, onVista }) {
  const imp = datos.placas.filter(p => p.estado === 'Imprimiendo' && p.inicio).sort((a, b) => a.inicio.localeCompare(b.inicio))
  const rollos = datos.rollos || [], margen = datos.ajustes.margen_placas ?? 40
  const sig = cadenaCola(datos.placas, ahora, margen)[0]
  const p = imp[0]
  if (!p) return (
    <Panel titulo="Imprimiendo ahora" cls="hoy-imp">
      <div className="imp-fila">
        <Impresora pct={0} activa={false} color="#9A9CA3" ancho={220} />
        <div className="imp-info">
          <b className="imp-nombre">Nada imprimiendo</b>
          <p className="sub">{sig ? `Sigue ${sig.p.nombre}: ${fmtDur(sig.p.minutos)}.` : 'La cola está vacía.'}</p>
          <button className="btn primario" onClick={() => onVista('cola')}><Icon n="cola" s={18} />{sig ? 'Ir a la cola' : 'Agregar placa'}</button>
        </div>
      </div>
    </Panel>
  )
  const pct = pctPlaca(p, ahora), fin = new Date(p.inicio).getTime() + p.minutos * 6e4, resta = (fin - ahora) / 6e4
  const color = colorPlaca(p, rollos) || '#DC5620'
  return (
    <Panel titulo="Imprimiendo ahora" cls="hoy-imp" extra={<Estado e="Imprimiendo" />}>
      <div className="imp-fila">
        <Impresora pct={pct} color={color} activa ancho={240} />
        <div className="imp-info">
          <b className="imp-nombre">{p.nombre}</b>
          {p.colores && <p className="sub"><i className="punto-col" style={{ background: color }} />{p.colores}</p>}
          <div className="imp-pct"><b><Numero valor={pct} fmt={v => Math.round(v)} /></b><small>% de avance</small></div>
          <Progreso pct={pct} color={color} />
          <div className="p-tiempos">
            <span><small>Termina</small><b>{fmtHora(fin)}</b></span>
            <span><small>{resta >= 0 ? 'Faltan' : 'Pasado'}</small><b className={resta < 0 ? 'deb' : ''}>{fmtDur(Math.abs(resta))}</b></span>
          </div>
          {imp.length > 1 && <small className="sub">También imprimiendo: {imp.slice(1).map(x => x.nombre).join(', ')}</small>}
        </div>
      </div>
    </Panel>
  )
}

function EntregasHoy({ datos, onAbrir, onNuevo }) {
  const act = datos.pedidos.filter(p => p.entrega && p.estado !== 'Entregado' && p.estado !== 'Cancelado')
  const grupo = (k, f) => act.filter(p => f(diasPara(p.entrega))).sort(porEntrega)
  const gs = [['Atrasadas', grupo('a', d => d < 0), 'rojo'], ['Hoy', grupo('h', d => d === 0), ''], ['Mañana', grupo('m', d => d === 1), '']].filter(g => g[1].length)
  return (
    <Panel titulo="Entregas de hoy y mañana" extra={<small>{fechaLarga(hoyISO())}</small>}>
      {gs.length ? gs.map(([t, l, c]) => (
        <div key={t} className="hoy-grupo">
          <h4 className={c}>{t} <em>{l.length}</em></h4>
          {l.map(p => <FilaEnt key={p.id} p={p} datos={datos} onAbrir={onAbrir} />)}
        </div>
      )) : <p className="sub hoy-vacio">Nada que entregar hoy ni mañana. {datos.pedidos.length ? '' : <button className="link" onClick={onNuevo}>Crea el primer pedido</button>}</p>}
    </Panel>
  )
}

function FilaEnt({ p, datos, onAbrir }) {
  const av = avance(p), pr = principalDe(p, datos.productos)
  return (
    <motion.button layout className={`hoy-ent st-${p.estado === 'Listo' ? 'listo' : p.estado === 'Imprimiendo' ? 'imp' : 'pend'}`} onClick={() => onAbrir(p.id)} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
      <Foto src={pr?.foto} cls="foto it-foto" />
      <span className="hoy-ent-t"><b>{p.cliente}</b><small>{p.items.map(i => `${i.cantidad} ${i.producto}`).join(' · ')}</small></span>
      <span className="hoy-ent-d"><Alerta ped={p} /><Estado e={p.estado} /></span>
      <Anillo pct={av.pct} size={40} trazo={5} />
    </motion.button>
  )
}

export default function Hoy({ datos, onAbrir, onNuevo, onCotizar, onSolicitudes, onVista, onAjustes }) {
  const [sub, setSub] = useState('resumen')
  const [ahora, setAhora] = useState(Date.now)
  useEffect(() => { const t = setInterval(() => setAhora(Date.now()), 15000); return () => clearInterval(t) }, [])
  const r = useMemo(() => resumen(datos), [datos])
  const aj = datos.ajustes, meta = num(aj.meta_ganancia), pctMeta = meta ? Math.min((r.gananciaMes / meta) * 100, 100) : 0
  const cola = cadenaCola(datos.placas, ahora, aj.margen_placas ?? 40).slice(0, 3), rollos = datos.rollos || []
  const bajos = rollos.filter(x => pocoRollo(x, aj))
  const sols = solicitudesNuevas(datos), metas = metasVigentes(datos), mant = mantPendientes(datos)
  const saludo = new Date(ahora).getHours() < 12 ? 'Buenos días' : new Date(ahora).getHours() < 19 ? 'Buenas tardes' : 'Buenas noches'
  return (
    <div>
      <div className="enc">
        <div><h1>Hoy</h1><p className="sub">{saludo} · {fechaLarga(hoyISO())}</p></div>
        <div className="enc-acc">
          <button className="btn" onClick={onCotizar} aria-description={sols.length > 0 ? `${sols.length} solicitudes nuevas` : undefined}><Icon n="cotizar" s={18} />Cotizar{sols.length > 0 && <em className="cuenta" aria-hidden="true">{sols.length}</em>}</button>
          <button className="btn primario" onClick={onNuevo}><Icon n="mas" s={18} />Nuevo pedido</button>
        </div>
      </div>
      <div className="seg hoy-seg" role="tablist" aria-label="Vista de Hoy">
        <button role="tab" aria-selected={sub === 'resumen'} className={sub === 'resumen' ? 'on' : ''} onClick={() => setSub('resumen')}>Resumen</button>
        <button role="tab" aria-selected={sub === 'entregas'} className={sub === 'entregas' ? 'on' : ''} onClick={() => setSub('entregas')}>Calendario de entregas</button>
      </div>
      {sub === 'entregas' ? <Entregas datos={datos} onAbrir={onAbrir} onNuevo={onNuevo} sinTitulo /> : (
        <div className="hoy-grid">
          <div className="hoy-col">
            <ImprimiendoAhora datos={datos} ahora={ahora} onVista={onVista} />
            <EntregasHoy datos={datos} onAbrir={onAbrir} onNuevo={onNuevo} />
            <Panel titulo="Próximas placas" extra={<button className="link" onClick={() => onVista('cola')}>Ver cola</button>}>
              {cola.length ? (
                <ul className="hoy-cola">
                  {cola.map((s, i) => (
                    <li key={s.p.id}><span className="p-n">{i + 1}</span>
                      <span className="hoy-ent-t"><b>{s.p.nombre}</b><small>{fmtDur(s.p.minutos)} · {Math.round(num(s.p.gramos))} g · {fmtHora(s.ini)} → {fmtHora(s.fin)}</small></span>
                      <span className="hoy-pts">{(s.p.filamentos || []).map(f => { const x = rollos.find(q => q.id === f.rollo_id); return x && <i key={f.rollo_id} className="punto-col" style={{ background: x.hex }} title={nombreRollo(x)} /> })}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="sub hoy-vacio">No hay placas en cola.</p>}
            </Panel>
          </div>
          <div className="hoy-col">
            {sols.length > 0 && (
              <Panel titulo="Solicitudes del catálogo" cls="hoy-sol" extra={<em className="cuenta">{sols.length}</em>}>
                <ul className="hoy-rollos">
                  {sols.slice(0, 3).map(s => <li key={s.id}><span className="hoy-ent-t"><b>{s.nombre || s.telefono}</b><small>{s.renglones.map(r => `${r.cantidad} ${r.nombre}`).join(' · ')}</small></span></li>)}
                </ul>
                <button className="btn primario" onClick={onSolicitudes}>{sols.length === 1 ? 'Ver solicitud' : `Ver las ${sols.length} solicitudes`}</button>
              </Panel>
            )}
            {mant.length > 0 && (
              <Panel titulo="Mantenimiento" cls="hoy-mant" extra={<button className="link" onClick={() => onVista('cola')}>Ver tareas</button>}>
                <ul className="hoy-rollos">
                  {mant.slice(0, 3).map(x => <li key={x.tarea.tipo}><span className="hoy-ent-t"><b>{x.tarea.tipo}</b><small className="deb">{x.texto}</small></span></li>)}
                </ul>
                {mant.length > 3 && <small className="sub">y {mant.length - 3} más</small>}
              </Panel>
            )}
            <Panel titulo="Meta del mes" cls="hoy-meta">
              {meta > 0 ? (
                <div className="meta-anillo">
                  <Anillo pct={pctMeta} size={168} trazo={14} color="var(--verde)"><span className="meta-c"><b><Numero valor={pctMeta} fmt={v => Math.round(v)} />%</b><small>{mxn(r.gananciaMes)} de {mxn(meta)}</small></span></Anillo>
                  <p className="sub">{pctMeta >= 100 ? '¡Meta cumplida!' : `Faltan ${mxn(Math.max(meta - r.gananciaMes, 0))} de ganancia`}</p>
                </div>
              ) : <p className="sub hoy-vacio">Pon tu meta mensual en <button className="link" onClick={onAjustes}>Ajustes</button> para verla aquí.</p>}
            </Panel>
            {metas.length > 0 && <Panel titulo="Metas de temporada" cls="hoy-metas"><MetasHoy datos={datos} metas={metas} /></Panel>}
            <Panel titulo="Cobranza">
              <div className="cobra">
                <div className={`cobra-n ${r.porCobrar ? 'deb' : 'ok'}`}><small>Te deben</small><b><Numero valor={r.porCobrar} fmt={mxn} /></b></div>
                <div className="cobra-n ok"><small>Cobrado este mes</small><b><Numero valor={r.cobradoMes} fmt={mxn} /></b></div>
              </div>
            </Panel>
            <Panel titulo="Filamento que se acaba" extra={<button className="link" onClick={() => onVista('filamento')}>Ver rollos</button>}>
              {bajos.length ? (
                <ul className="hoy-rollos">
                  {bajos.map(x => (
                    <li key={x.id}><Carrete r={x} bajo s={52} /><span className="hoy-ent-t"><b>{nombreRollo(x)}</b><small className="deb">Quedan {fmtG(x.restante_g)} (menos de {fmtG(umbralG(aj))})</small></span></li>
                  ))}
                </ul>
              ) : <p className="sub hoy-vacio">{rollos.length ? 'Todos los rollos tienen filamento de sobra.' : 'Agrega tus rollos en Filamento.'}</p>}
            </Panel>
          </div>
        </div>
      )}
    </div>
  )
}
