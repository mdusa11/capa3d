import { useMemo, useState } from 'react'
import './negocio.css'
import { cobradoPorMes, costoPedido, hoyISO, mesDe, mesDeFecha, mesLabel, netoPedido, num, resumen, totalPedido } from './calc'
import { cuotasDe, gastosPorCategoria } from './negocio'
import { Icon, Modal } from './ui'

const fechaTxt = f => (f ? (f.length === 10 ? f : new Date(f).toLocaleDateString('sv-SE')) : '')
const r2 = n => Math.round(n * 100) / 100
const limpio = n => (n || '').replace(/^Pedido\s+\d+\s*[-–—]\s*/i, '')

// Arma las cuatro hojas del periodo (aaaa-mm o aaaa) con los mismos números que Finanzas.
export function hojas(datos, valor) {
  const en = f => mesDeFecha(f).startsWith(valor), cli = id => (datos.clientes || []).find(c => c.id === id)?.nombre || ''
  const peds = datos.pedidos.filter(p => mesDe(p).startsWith(valor)).sort((a, b) => mesDe(a).localeCompare(mesDe(b)) || (a.entrega || '').localeCompare(b.entrega || ''))
  const pagos = (datos.pagos || []).filter(g => en(g.fecha)).sort((a, b) => a.fecha.localeCompare(b.fecha))
  const gastos = (datos.gastos || []).filter(g => en(g.fecha)).sort((a, b) => a.fecha.localeCompare(b.fecha))
  const act = peds.filter(p => p.estado !== 'Cancelado')
  const nombre = id => { const p = datos.pedidos.find(x => x.id === id); return p ? p.cliente : '' }

  const filasPed = peds.map(p => {
    const tot = totalPedido(p), neto = netoPedido(p), costo = costoPedido(p, datos.productos, datos.ajustes)
    return [p.cliente, cli(p.cliente_id), p.telefono || '', p.estado, fechaTxt(p.creado), p.entrega || '', p.items.map(i => `${i.cantidad} ${i.producto}`).join(' · '), tot, num(p.condonado), neto, num(p.pagado), p.estado === 'Cancelado' ? 0 : Math.max(neto - num(p.pagado), 0), r2(costo), r2(neto - costo)]
  })
  const sum = (filas, i) => filas.reduce((s, f) => s + num(f[i]), 0)
  const pedidos = [['Pedido', 'Cliente', 'Teléfono', 'Estado', 'Creado', 'Entrega', 'Productos', 'Total', 'Condonado', 'Neto', 'Pagado', 'Saldo', 'Costo estimado', 'Ganancia por pieza'], ...filasPed,
    ['Total', '', '', '', '', '', '', sum(filasPed, 7), sum(filasPed, 8), sum(filasPed, 9), sum(filasPed, 10), sum(filasPed, 11), sum(filasPed, 12), sum(filasPed, 13)]]

  const filasPag = pagos.map(g => [fechaTxt(g.fecha), limpio(nombre(g.pedido_id)), g.forma, num(g.monto), g.nota || ''])
  const pagosH = [['Fecha', 'Pedido', 'Forma', 'Monto', 'Nota'], ...filasPag, ['Total', '', '', sum(filasPag, 3), '']]
  const filasGas = gastos.map(g => [g.fecha, g.concepto, g.categoria, num(g.monto), num(g.meses, 1), (g.primer_pago || g.fecha).slice(0, 7), g.forma || '', g.nota || ''])
  const gastosH = [['Fecha', 'Concepto', 'Categoría', 'Monto total', 'Meses', 'Primer pago', 'Tarjeta o forma', 'Nota'], ...filasGas, ['Total', '', '', sum(filasGas, 3), '', '', '', '']]

  const r = resumen({ ...datos, pedidos: peds }), cob = cobradoPorMes(datos), gas = {}
  for (const g of datos.gastos || []) for (const c of cuotasDe(g)) gas[c.k] = (gas[c.k] || 0) + c.monto
  const claves = valor.length === 4 ? Array.from({ length: 12 }, (_, i) => `${valor}-${String(i + 1).padStart(2, '0')}`) : [valor]
  const porMes = claves.map(k => { const m = r.meses.find(x => x.k === k); const c = cob[k] || 0, g = gas[k] || 0; return [mesLabel(k), r2(m?.ingresos || 0), r2(m?.costos || 0), r2(m?.ganancia || 0), r2(c), r2(g), r2(c - g)] })
  const tot = i => porMes.reduce((s, f) => s + f[i], 0)
  const porCobrar = act.reduce((s, p) => s + Math.max(netoPedido(p) - num(p.pagado), 0), 0)
  const resumenH = [
    ['Capa 3D · Resumen', valor.length === 4 ? valor : mesLabel(valor)], [],
    ['Mes', 'Ingresos', 'Costos estimados', 'Ganancia por pieza', 'Cobrado', 'Gastos', 'Ganancia real'],
    ...porMes, ['Total', tot(1), tot(2), tot(3), tot(4), tot(5), tot(6)], [],
    [`Pedidos no cancelados: ${act.length}`], ['Por cobrar (de esos pedidos, hoy)', porCobrar], [],
    ['Gastos por categoría', 'Monto'], ...gastosPorCategoria(gastos).map(x => [x.nombre, x.valor]), [],
    ['Ingresos = total de los pedidos menos lo condonado; se ubican en el mes de entrega. Cobrado = pagos por su fecha real (sin pedidos cancelados ni pasar del neto). Ganancia real = cobrado − gastos (las compras a meses cuentan por mensualidad).'],
  ]
  return { Pedidos: pedidos, Pagos: pagosH, Gastos: gastosH, Resumen: resumenH, conteo: { pedidos: peds.length, pagos: pagos.length, gastos: gastos.length } }
}

const MONEDA = '"$"#,##0.00'
const hoja = (XLSX, filas, monedas, anchos) => {
  const ws = XLSX.utils.aoa_to_sheet(filas)
  for (let R = 1; R < filas.length; R++) for (const C of monedas) { const c = ws[XLSX.utils.encode_cell({ r: R, c: C })]; if (c && typeof c.v === 'number') c.z = MONEDA }
  ws['!cols'] = anchos.map(wch => ({ wch }))
  return ws
}

export async function descargar(datos, valor) {
  const XLSX = await import('xlsx')
  const h = hojas(datos, valor), wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, hoja(XLSX, h.Pedidos, [7, 8, 9, 10, 11, 12, 13], [26, 22, 14, 12, 12, 12, 44, 12, 12, 12, 12, 12, 14, 16]), 'Pedidos')
  XLSX.utils.book_append_sheet(wb, hoja(XLSX, h.Pagos, [3], [12, 28, 14, 14, 30]), 'Pagos')
  XLSX.utils.book_append_sheet(wb, hoja(XLSX, h.Gastos, [3], [12, 32, 14, 14, 30]), 'Gastos')
  XLSX.utils.book_append_sheet(wb, hoja(XLSX, h.Resumen, [1, 2, 3, 4, 5, 6], [34, 18, 18, 18, 18, 18, 18]), 'Resumen')
  XLSX.writeFile(wb, `capa3d-${valor}.xlsx`)
}

export default function Exportar({ datos, onCerrar }) {
  const hoy = hoyISO()
  const meses = useMemo(() => [...new Set([hoy.slice(0, 7), ...datos.pedidos.map(mesDe), ...(datos.pagos || []).map(g => mesDeFecha(g.fecha)), ...(datos.gastos || []).map(g => mesDeFecha(g.fecha))])].sort().reverse(), [datos, hoy])
  const años = [...new Set(meses.map(m => m.slice(0, 4)))]
  const [modo, setModo] = useState('mes'), [mes, setMes] = useState(meses[0]), [año, setAño] = useState(años[0]), [busy, setBusy] = useState(false), [res, setRes] = useState('')
  const valor = modo === 'mes' ? mes : año, previa = useMemo(() => hojas(datos, valor).conteo, [datos, valor])
  const ir = async () => { setBusy(true); setRes(''); try { await descargar(datos, valor); setRes('Listo: revisa tus descargas.') } catch { setRes('No se pudo generar el archivo.') } setBusy(false) }
  return (
    <Modal titulo="Exportar a Excel" onClose={onCerrar} ancho={460}>
      <p className="sub">Un archivo .xlsx con cuatro hojas: Pedidos, Pagos, Gastos y Resumen. Se arma en tu navegador.</p>
      <div className="seg" role="tablist" aria-label="Periodo">
        {[['mes', 'Por mes'], ['año', 'Por año']].map(([k, t]) => <button key={k} role="tab" aria-selected={modo === k} className={modo === k ? 'on' : ''} onClick={() => setModo(k)}>{t}</button>)}
      </div>
      <label className="exp-sel">{modo === 'mes' ? 'Mes' : 'Año'}
        {modo === 'mes'
          ? <select value={mes} onChange={e => setMes(e.target.value)}>{meses.map(m => <option key={m} value={m}>{new Date(+m.slice(0, 4), +m.slice(5, 7) - 1, 1).toLocaleDateString('es-MX', { month: 'long', year: 'numeric' })}</option>)}</select>
          : <select value={año} onChange={e => setAño(e.target.value)}>{años.map(a => <option key={a}>{a}</option>)}</select>}
      </label>
      <p className="exp-previa"><b>{previa.pedidos}</b> pedidos · <b>{previa.pagos}</b> pagos · <b>{previa.gastos}</b> gastos</p>
      <button className="btn primario" onClick={ir} disabled={busy}><Icon n="bajar" s={18} />{busy ? 'Generando…' : `Descargar capa3d-${valor}.xlsx`}</button>
      {res && <p className="sub" role="status">{res}</p>}
    </Modal>
  )
}
