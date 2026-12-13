export const ESTADOS = ['Pendiente', 'Imprimiendo', 'Listo', 'Entregado', 'Cancelado']
export const FLUJO = ESTADOS.slice(0, 4)
export const COLOR = { Pendiente: 'pend', Imprimiendo: 'imp', Listo: 'listo', Entregado: 'ent', Cancelado: 'canc' }

const fmt = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 })
export const mxn = n => fmt.format(n || 0)
export const num = (v, d = 0) => (v === '' || v == null || isNaN(+v) ? d : +v)

export const costoProducto = (p, aj) =>
  num(p.gramos) * num(aj.costo_kg) / 1000 + num(p.horas) * num(aj.costo_hora) + num(p.otros)

export const gananciaProducto = (p, aj) => (p.precio == null ? null : num(p.precio) - costoProducto(p, aj))
export const margen = (p, aj) => (p.precio ? (gananciaProducto(p, aj) / p.precio) * 100 : null)

export const totalPedido = ped => ped.items.reduce((s, i) => s + i.cantidad * num(i.precio_unitario), 0)
export const costoPedido = (ped, prods, aj) =>
  ped.items.reduce((s, i) => {
    const p = prods.find(x => x.id === i.producto_id)
    return s + (p ? i.cantidad * costoProducto(p, aj) : 0)
  }, 0)
// Piezas: un renglón con piezas avanza por ellas; hechas del renglón = sets completos (mismo cálculo que el servidor).
export const tienePiezas = i => (i.piezas?.length || 0) > 0
export const hechasDePiezas = i => Math.max(0, Math.min(i.cantidad, ...i.piezas.map(z => Math.floor((z.hechas * i.cantidad) / z.cantidad))))
export const avanceItem = i => (tienePiezas(i)
  ? { hechas: i.piezas.reduce((s, z) => s + z.hechas, 0), total: i.piezas.reduce((s, z) => s + z.cantidad, 0) }
  : { hechas: i.hechas, total: i.cantidad })
export const avance = ped => {
  const t = ped.items.map(avanceItem)
  const total = t.reduce((s, x) => s + x.total, 0), hechas = t.reduce((s, x) => s + x.hechas, 0)
  return { total, hechas, pct: total ? (hechas / total) * 100 : 0 }
}

export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const hoyISO = () => iso(new Date())
const aFecha = s => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10))
export const diasPara = s => (s ? Math.round((aFecha(s) - aFecha(hoyISO())) / 864e5) : null)
export const fechaLarga = s => (s ? aFecha(s).toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' }) : 'Sin fecha')

export const alerta = ped => {
  if (!ped.entrega || ped.estado === 'Entregado' || ped.estado === 'Cancelado') return null
  const d = diasPara(ped.entrega)
  if (d < 0) return { tipo: 'atrasado', texto: d === -1 ? 'Atrasado 1 día' : `Atrasado ${-d} días` }
  if (d === 0) return { tipo: 'hoy', texto: 'Entrega hoy' }
  if (d === 1) return { tipo: 'manana', texto: 'Entrega mañana' }
  return null
}

export const porEntrega = (a, b) => (a.entrega || '9999').localeCompare(b.entrega || '9999') || (a.creado || '').localeCompare(b.creado || '')

export const mesDe = ped => (ped.entrega || ped.creado || hoyISO()).slice(0, 7)
export const mesLabel = k => new Date(+k.slice(0, 4), +k.slice(5, 7) - 1, 1).toLocaleDateString('es-MX', { month: 'short', year: '2-digit' }).replace('.', '')

export function resumen(datos) {
  const { pedidos, productos, ajustes } = datos
  const act = pedidos.filter(p => p.estado !== 'Cancelado')
  let ingresos = 0, costos = 0, cobrado = 0, pendientes = 0
  const meses = {}, prods = {}
  for (const p of act) {
    const t = totalPedido(p), c = costoPedido(p, productos, ajustes)
    ingresos += t; costos += c; cobrado += Math.min(num(p.pagado), t || num(p.pagado))
    if (p.estado !== 'Entregado') pendientes += p.items.reduce((s, i) => s + i.cantidad - i.hechas, 0)
    const m = (meses[mesDe(p)] ||= { ingresos: 0, costos: 0 })
    m.ingresos += t; m.costos += c
    for (const i of p.items) {
      const k = i.producto_id || i.producto
      const pr = productos.find(x => x.id === i.producto_id)
      const r = (prods[k] ||= { nombre: pr?.nombre || i.producto, unidades: 0, ingresos: 0, costos: 0 })
      r.unidades += i.cantidad
      r.ingresos += i.cantidad * num(i.precio_unitario)
      r.costos += pr ? i.cantidad * costoProducto(pr, ajustes) : 0
    }
  }
  const porCobrar = act.reduce((s, p) => s + Math.max(totalPedido(p) - num(p.pagado), 0), 0)
  const listaProds = Object.values(prods).map(r => ({ ...r, ganancia: r.ingresos - r.costos }))
  const claves = Object.keys(meses).sort()
  return {
    ingresos, costos, ganancia: ingresos - costos, porCobrar, pendientes,
    meses: claves.map(k => ({ k, label: mesLabel(k), ...meses[k], ganancia: meses[k].ingresos - meses[k].costos })),
    masVendidos: [...listaProds].sort((a, b) => b.unidades - a.unidades).slice(0, 6),
    masRentables: [...listaProds].filter(r => r.ingresos > 0).sort((a, b) => b.ganancia - a.ganancia).slice(0, 6),
    gananciaMes: (meses[hoyISO().slice(0, 7)]?.ingresos || 0) - (meses[hoyISO().slice(0, 7)]?.costos || 0),
  }
}

// Fotos y placas
export const fotoDe = p => p?.foto_data || p?.foto || null

export const indiceItems = datos => {
  const m = new Map()
  for (const p of datos.pedidos) for (const i of p.items) m.set(i.id, { pedido: p, item: i })
  return m
}
export const placasDeItem = (placas, itemId, piezaId = null) =>
  (placas || []).flatMap(p => p.items.filter(i => i.item_id === itemId && (i.pieza_id || null) === piezaId).map(x => ({ placa: p, cantidad: x.cantidad })))

export const fmtDur = min => {
  const m = Math.max(0, Math.round(min)), h = Math.floor(m / 60)
  return h ? `${h} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')} min` : ''}` : `${m % 60} min`
}
export const fmtHora = t => {
  const d = new Date(t), hoy = new Date(), m = new Date(hoy.getTime() + 864e5)
  const hh = d.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s/g, ' ').replace(/\./g, '').toLowerCase()
  if (d.toDateString() === hoy.toDateString()) return `hoy ${hh}`
  if (d.toDateString() === m.toDateString()) return `mañana ${hh}`
  return `${d.toLocaleDateString('es-MX', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '')} ${hh}`
}

export const ESTADOS_PLACA = ['En cola', 'Imprimiendo', 'Terminada', 'Falló']
export const COLOR_PLACA = { 'En cola': 'pend', Imprimiendo: 'imp', Terminada: 'listo', 'Falló': 'canc' }

// Cadena de horarios: cada placa en cola empieza al terminar la anterior + margen.
export function cadenaCola(placas, ahora, margenMin) {
  const imp = placas.filter(p => p.estado === 'Imprimiendo' && p.inicio)
  let t = ahora
  if (imp.length) t = Math.max(ahora, ...imp.map(p => new Date(p.inicio).getTime() + p.minutos * 6e4 + margenMin * 6e4))
  return placas.filter(p => p.estado === 'En cola').sort((a, b) => a.orden - b.orden).map(p => {
    const ini = t, fin = t + p.minutos * 6e4
    t = fin + margenMin * 6e4
    return { p, ini, fin }
  })
}

export const conPrecios = d => {
  const precio = new Map(d.productos.filter(p => p.precio != null).map(p => [p.id, p.precio]))
  return { ...d, pedidos: d.pedidos.map(p => ({ ...p, items: p.items.map(i => (i.precio_unitario == null && precio.has(i.producto_id) ? { ...i, precio_unitario: precio.get(i.producto_id) } : i)) })) }
}

// Filamento
export const MATERIALES = ['PLA', 'PLA Silk', 'PLA Translucent', 'PETG', 'TPU', 'ABS', 'ASA']
export const SLOTS = ['A1', 'A2', 'A3', 'A4']
export const UMBRAL = 150
export const umbralG = aj => num(aj?.alerta_g, UMBRAL)
export const pesado = r => r.restante_g != null
export const pctRollo = r => (pesado(r) ? Math.max(0, Math.min(100, (num(r.restante_g) / num(r.peso_g, 1000)) * 100)) : null)
export const pocoRollo = (r, aj) => r.activo && pesado(r) && num(r.restante_g) < umbralG(aj)
export const costoGramo = r => (r.costo != null && num(r.peso_g) > 0 ? num(r.costo) / num(r.peso_g) : null)
export const valorRollo = r => (r.activo && pesado(r) && r.costo != null ? num(r.costo) * (num(r.restante_g) / num(r.peso_g, 1000)) : 0)
export const gramosTotales = rollos => rollos.filter(r => r.activo && pesado(r)).reduce((s, r) => s + num(r.restante_g), 0)
// Promedio ponderado por peso del rollo, en MXN por kg. null si ningún rollo activo tiene costo.
export const promedioKg = rollos => {
  const l = rollos.filter(r => r.activo && r.costo != null && num(r.peso_g) > 0)
  const peso = l.reduce((s, r) => s + num(r.peso_g), 0)
  return peso ? Math.round((l.reduce((s, r) => s + num(r.costo), 0) / peso) * 1000 * 100) / 100 : null
}
export const nombreRollo = r => `${r.material} ${r.color}`
export const mxn2 = n => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n || 0)
export const fmtG = n => `${Math.round(num(n) * 10) / 10}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + ' g'

// Avisos de la cola: recorre las placas imprimiendo y luego las de la cola en orden,
// restando lo que consumen a lo que queda de cada rollo. Si una placa no alcanza, avisa.
export function avisosFilamento(datos) {
  const rollos = new Map((datos.rollos || []).map(r => [r.id, r]))
  const queda = new Map([...rollos].filter(([, r]) => pesado(r)).map(([id, r]) => [id, num(r.restante_g)]))
  const av = new Map()
  const orden = [
    ...datos.placas.filter(p => p.estado === 'Imprimiendo').sort((a, b) => (a.inicio || '').localeCompare(b.inicio || '')),
    ...datos.placas.filter(p => p.estado === 'En cola').sort((a, b) => a.orden - b.orden),
  ]
  for (const p of orden) {
    for (const f of p.filamentos || []) {
      if (!queda.has(f.rollo_id)) continue
      const q = queda.get(f.rollo_id), g = num(f.gramos)
      if (g > q) (av.get(p.id) || av.set(p.id, []).get(p.id)).push({ rollo: rollos.get(f.rollo_id), necesita: g, queda: q })
      queda.set(f.rollo_id, Math.max(q - g, 0))
    }
  }
  return av
}

// Estado de pago de un pedido: Pagado / Debe $X / Sin precio.
export const estadoPago = ped => {
  const tot = totalPedido(ped), deb = Math.max(tot - num(ped.pagado), 0)
  if (!tot) return { tipo: 'sin', texto: 'Sin precio', deb: 0, tot }
  return deb > 0 ? { tipo: 'debe', texto: `Debe ${mxn(deb)}`, deb, tot } : { tipo: 'pagado', texto: 'Pagado', deb: 0, tot }
}
