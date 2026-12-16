import './negocio.css'
import { useEffect, useState } from 'react'
import { nombreRecibo, reciboPNG } from './recibo'
import { api } from './api'
import { mxn } from './calc'
import { useSesion } from './ctx'
import { fechaCorta, linkSeguimiento, mensajeSeguimiento, waLink } from './negocio'
import { Icon, Modal } from './ui'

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
  const [recibo, setRecibo] = useState(false)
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
        <button className="btn" onClick={() => setRecibo(true)}><Icon n="galeria" s={18} />Recibo en imagen</button>
      </div>
      {recibo && <Recibo ped={ped} cli={cli} tel={tel} ajustes={datos.ajustes} onCerrar={() => setRecibo(false)} />}
    </section>
  )
}

// Recibo del pedido como imagen: compartir (WhatsApp en el celular), copiar para pegar en WhatsApp Web, o descargar.
function Recibo({ ped, cli, tel, ajustes, onCerrar }) {
  const { aviso } = useSesion()
  const [blob, setBlob] = useState(null), [url, setUrl] = useState(''), [err, setErr] = useState('')
  useEffect(() => {
    let u = '', vivo = true
    reciboPNG(ped, { cliente: cli?.nombre, ajustes }).then(b => { if (!vivo) return; u = URL.createObjectURL(b); setBlob(b); setUrl(u) }).catch(e => setErr(e.message))
    return () => { vivo = false; if (u) URL.revokeObjectURL(u) }
  }, [ped, cli, ajustes])
  const nombre = nombreRecibo(ped), archivo = blob && new File([blob], nombre, { type: 'image/png' })
  const puedeCompartir = !!archivo && !!navigator.canShare?.({ files: [archivo] })
  const puedeCopiar = typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write
  const compartir = async () => { try { await navigator.share({ files: [archivo], title: 'Recibo' }) } catch (e) { if (e.name !== 'AbortError') aviso('No se pudo compartir') } }
  const copiar = async () => { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); aviso('Recibo copiado: pégalo en el chat') } catch { aviso('No se pudo copiar; descárgalo') } }
  const bajar = () => { const a = document.createElement('a'); a.href = url; a.download = nombre; a.click() }
  return (
    <Modal titulo="Recibo" onClose={onCerrar} ancho={520}>
      <div className="recibo">
        {err ? <p className="aviso">{err}</p> : url ? <img src={url} alt={`Recibo de ${ped.cliente}`} className="recibo-img" /> : <p className="sub">Generando…</p>}
        <div className="recibo-bot">
          {puedeCompartir && <button className="btn primario" onClick={compartir}><Icon n="wa" s={18} />Compartir</button>}
          {puedeCopiar && <button className="btn" disabled={!blob} onClick={copiar}><Icon n="copiar" s={18} />Copiar imagen</button>}
          <button className="btn" disabled={!blob} onClick={bajar}><Icon n="bajar" s={18} />Descargar</button>
          {tel && <a className="btn" href={`https://wa.me/${waLink(tel, '').split('wa.me/')[1].split('?')[0]}`} target="_blank" rel="noopener"><Icon n="wa" s={18} />Abrir chat</a>}
        </div>
        <small className="sub">{puedeCompartir ? 'En el celular, «Compartir» lo manda directo a WhatsApp.' : 'Cópialo y pégalo en el chat de WhatsApp, o descárgalo.'}</small>
      </div>
    </Modal>
  )
}
