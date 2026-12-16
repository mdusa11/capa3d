import { DEMO } from './api'
import { cobradoPorMes, hoyISO, mesDeFecha, mesLabel, mxn, netoPedido, num, telWhatsApp } from './calc'

export const FORMAS = ['Efectivo', 'Transferencia', 'Tarjeta', 'Otro']
export const CATS_GASTO = ['Filamento', 'Refacciones', 'Equipo', 'Empaque', 'Luz', 'Envíos', 'Herramientas', 'Publicidad', 'Otro']
export const PLAZOS = [1, 3, 6, 9, 12, 18, 24]
export const sumaMes = (k, n) => { const t = +k.slice(0, 4) * 12 + +k.slice(5, 7) - 1 + n; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}` }
// Mensualidades de un gasto: la primera en el mes del primer pago (o de la compra); la última absorbe el redondeo.
export const cuotasDe = g => {
  const n = Math.max(1, Math.round(num(g.meses, 1))), total = num(g.monto), c = Math.floor(total / n * 100) / 100, k0 = mesDeFecha(g.primer_pago || g.fecha)
  return Array.from({ length: n }, (_, i) => ({ k: sumaMes(k0, i), n: i + 1, de: n, monto: i === n - 1 ? Math.round((total - c * (n - 1)) * 100) / 100 : c }))
}
// Estado de una compra a meses al mes actual.
export const estadoMeses = (g, mes = hoyISO().slice(0, 7)) => {
  const cs = cuotasDe(g), pagadas = cs.filter(c => c.k <= mes), resta = cs.filter(c => c.k > mes)
  return { cuotas: cs, mensualidad: cs[0].monto, pagadas: pagadas.length, falta: resta.reduce((t, c) => t + c.monto, 0), termina: cs[cs.length - 1].k, activa: resta.length > 0 }
}
export const gastoDelMes = (g, mes) => cuotasDe(g).find(c => c.k === mes)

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

// Por mes: cobrado (por la fecha real de cada pago), gastos (las compras a meses, por mensualidad) y ganancia real = cobrado − gastos.
export function negocioMeses(datos) {
  const cob = cobradoPorMes(datos), gas = {}
  for (const g of datos.gastos || []) for (const c of cuotasDe(g)) gas[c.k] = (gas[c.k] || 0) + c.monto
  const ks = [...new Set([...Object.keys(cob), ...Object.keys(gas)])].filter(k => k <= hoyISO().slice(0, 7)).sort()
  const filas = ks.map(k => ({ k, label: mesLabel(k), cobrado: cob[k] || 0, gastos: gas[k] || 0, real: (cob[k] || 0) - (gas[k] || 0) }))
  const mes = hoyISO().slice(0, 7)
  return { filas, mesActual: filas.find(f => f.k === mes) || { k: mes, cobrado: 0, gastos: 0, real: 0 }, total: filas.reduce((t, f) => ({ cobrado: t.cobrado + f.cobrado, gastos: t.gastos + f.gastos, real: t.real + f.real }), { cobrado: 0, gastos: 0, real: 0 }) }
}

export const gastosPorCategoria = lista => {
  const m = {}
  for (const g of lista) m[g.categoria] = (m[g.categoria] || 0) + num(g.monto)
  return Object.entries(m).sort((a, b) => b[1] - a[1]).map(([nombre, valor]) => ({ nombre, valor }))
}
