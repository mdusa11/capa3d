import { DEMO } from './api'
import { cobradoPorMes, hoyISO, mesDeFecha, mesLabel, mxn, netoPedido, num, telWhatsApp } from './calc'

export const FORMAS = ['Efectivo', 'Transferencia', 'Tarjeta', 'Otro']
export const CATS_GASTO = ['Filamento', 'Refacciones', 'Luz', 'Envíos', 'Herramientas', 'Publicidad', 'Otro']

export const waLink = (tel, texto) => `https://wa.me/${telWhatsApp(tel)}?text=${encodeURIComponent(texto)}`
export const primerNombre = n => String(n || '').trim().split(/\s+/)[0] || ''
export const fechaCorta = f => {
  const d = new Date(f.length === 10 ? f.replace(/-/g, '/') : f), otro = d.getFullYear() !== new Date().getFullYear()
  return d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short', ...(otro ? { year: 'numeric' } : {}) }).replace(/\./g, '')
}

// Pedidos de un cliente: ligados por cliente_id (el texto del pedido no se toca).
export const pedidosDe = (cli, datos) => datos.pedidos.filter(p => p.cliente_id === cli.id).sort((a, b) => (b.creado || '').localeCompare(a.creado || ''))
export function statsCliente(cli, datos) {
  const ps = pedidosDe(cli, datos), act = ps.filter(p => p.estado !== 'Cancelado')
  return {
    ps, n: ps.length,
    comprado: act.reduce((s, p) => s + netoPedido(p), 0),
    deuda: act.reduce((s, p) => s + Math.max(netoPedido(p) - num(p.pagado), 0), 0),
    ultimo: ps[0]?.creado || null,
  }
}

export const mensajesCliente = (cli, deuda) => {
  const n = primerNombre(cli.nombre), hola = n ? `Hola ${n}, ` : 'Hola, '
  return [
    ['listo', 'Pedido listo', `${hola}tu pedido ya está listo. ¿Cuándo te queda bien pasar por él?`],
    ...(deuda > 0 ? [['saldo', `Recordar saldo ${mxn(deuda)}`, `${hola}te recuerdo el saldo de ${mxn(deuda)} de tu pedido. ¡Gracias!`]] : []),
    ['gracias', 'Dar las gracias', `¡Gracias por tu compra${n ? `, ${n}` : ''}! Cualquier cosa, aquí estamos.`],
  ]
}

export const linkSeguimiento = ped => new URL(`seguimiento.html?${DEMO ? 'demo&' : ''}t=${ped.token_seguimiento}`, location.href).href
export const mensajeSeguimiento = (ped, cli) => `Hola${primerNombre(cli?.nombre || ped.cliente.replace(/^Pedido\s+\d+\s*[-–—]\s*/i, '')) ? ` ${primerNombre(cli?.nombre || ped.cliente.replace(/^Pedido\s+\d+\s*[-–—]\s*/i, ''))}` : ''}, aquí puedes ver cómo va tu pedido: ${linkSeguimiento(ped)}`

// Por mes: cobrado (por la fecha real de cada pago), gastos y ganancia real = cobrado − gastos.
export function negocioMeses(datos) {
  const cob = cobradoPorMes(datos), gas = {}
  for (const g of datos.gastos || []) { const k = mesDeFecha(g.fecha); gas[k] = (gas[k] || 0) + num(g.monto) }
  const ks = [...new Set([...Object.keys(cob), ...Object.keys(gas)])].sort()
  const filas = ks.map(k => ({ k, label: mesLabel(k), cobrado: cob[k] || 0, gastos: gas[k] || 0, real: (cob[k] || 0) - (gas[k] || 0) }))
  const mes = hoyISO().slice(0, 7)
  return { filas, mesActual: filas.find(f => f.k === mes) || { k: mes, cobrado: 0, gastos: 0, real: 0 }, total: filas.reduce((t, f) => ({ cobrado: t.cobrado + f.cobrado, gastos: t.gastos + f.gastos, real: t.real + f.real }), { cobrado: 0, gastos: 0, real: 0 }) }
}

export const gastosPorCategoria = lista => {
  const m = {}
  for (const g of lista) m[g.categoria] = (m[g.categoria] || 0) + num(g.monto)
  return Object.entries(m).sort((a, b) => b[1] - a[1]).map(([nombre, valor]) => ({ nombre, valor }))
}
