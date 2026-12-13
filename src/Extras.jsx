import './negocio.css'
import { api } from './api'
import { mxn } from './calc'
import { useSesion } from './ctx'
import { fechaCorta, linkSeguimiento, mensajeSeguimiento, waLink } from './negocio'
import { Icon } from './ui'

// Historial de pagos del pedido: fecha real, forma y nota. Borrar un pago recalcula «pagado» en el servidor.
export function ListaPagos({ ped, pagos }) {
  const { clave, op } = useSesion()
  const lista = (pagos || []).filter(g => g.pedido_id === ped.id).sort((a, b) => b.fecha.localeCompare(a.fecha))
  if (!lista.length) return <p className="sub pagos-vacio">Todavía no hay pagos registrados.</p>
  return (
    <ul className="pagos-lista" aria-label="Historial de pagos">
      {lista.map(g => (
        <li key={g.id}>
          <span className="pg-f"><b>{fechaCorta(g.fecha)}</b><small>{g.nota || ' '}</small></span>
          <span className="chip-forma">{g.forma}</span>
          <b className="pg-m">{mxn(g.monto)}</b>
          <button className="icono" aria-label={`Borrar pago de ${mxn(g.monto)}`} onClick={() => confirm(`¿Borrar el pago de ${mxn(g.monto)} del ${fechaCorta(g.fecha)}?`) && op(() => api.borrarPago(clave, g.id), 'Pago borrado')}><Icon n="basura" s={16} /></button>
        </li>
      ))}
    </ul>
  )
}

// Link público de seguimiento: copiar o mandarlo por WhatsApp.
export function Seguimiento({ ped, datos }) {
  const { aviso } = useSesion()
  const cli = (datos.clientes || []).find(c => c.id === ped.cliente_id), tel = ped.telefono || cli?.telefono || ''
  const link = linkSeguimiento(ped)
  const copiar = async () => {
    try { await navigator.clipboard.writeText(link); aviso('Link de seguimiento copiado') }
    catch { const a = document.createElement('textarea'); a.value = link; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); aviso('Link de seguimiento copiado') } catch { aviso('No se pudo copiar') } a.remove() }
  }
  return (
    <section className="seguim" aria-label="Seguimiento para el cliente">
      <div><h3>Seguimiento para el cliente</h3><small>Un link con el estado, el avance y el saldo de este pedido. No muestra costos.</small></div>
      <div className="seguim-bot">
        <button className="btn" onClick={copiar}><Icon n="enlace" s={18} />Copiar link</button>
        <a className="btn" href={waLink(tel, mensajeSeguimiento(ped, cli))} target="_blank" rel="noopener"><Icon n="wa" s={18} />Mandar por WhatsApp</a>
      </div>
    </section>
  )
}
