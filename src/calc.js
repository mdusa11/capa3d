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
export const netoPedido = ped => Math.max(totalPedido(ped) - num(ped.condonado), 0)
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

export const lunesDe = s => { const d = aFecha(s), w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return iso(d) }
function semanasRecientes(m, n) {
  const out = [], d = aFecha(lunesDe(hoyISO()))
  for (let i = n - 1; i >= 0; i--) { const x = new Date(d); x.setDate(x.getDate() - i * 7); const k = iso(x); out.push({ k, valor: m[k] || 0, label: x.toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }).replace('.', '') }) }
  return out
}

// Mes (aaaa-mm, hora local) de un pago o gasto.
export const mesDeFecha = f => (f.length === 10 ? f : iso(new Date(f))).slice(0, 7)
// Pagos que cuentan como ingreso: por pedido, en orden de fecha, sin pasar del neto (respeta condonado). Sin pagos → usa pagado.
export function pagosReales(datos) {
  const por = new Map()
  for (const g of datos.pagos || []) (por.get(g.pedido_id) || por.set(g.pedido_id, []).get(g.pedido_id)).push(g)
  return datos.pedidos.filter(p => p.estado !== 'Cancelado').flatMap(p => {
    const t = netoPedido(p)
    let resto = t || Infinity
    const l = (por.get(p.id) || (num(p.pagado) > 0 ? [{ id: p.id, pedido_id: p.id, monto: p.pagado, fecha: p.actualizado || p.creado || new Date().toISOString(), forma: 'Otro' }] : [])).slice().sort((a, b) => a.fecha.localeCompare(b.fecha))
    return l.map(g => { const m = Math.min(num(g.monto), resto); resto -= m; return { ...g, monto: m } })
  })
}
export const cobradoPorMes = datos => pagosReales(datos).reduce((m, g) => { const k = mesDeFecha(g.fecha); m[k] = (m[k] || 0) + g.monto; return m }, {})

export function resumen(datos) {
  const { pedidos, productos, ajustes } = datos
  const act = pedidos.filter(p => p.estado !== 'Cancelado')
  let ingresos = 0, costos = 0, cobrado = 0, pendientes = 0
  const meses = {}, prods = {}, cats = {}, dias = {}, sem = {}, mesAct = hoyISO().slice(0, 7)
  for (const p of act) {
    const tb = totalPedido(p), t = netoPedido(p), f = tb ? t / tb : 1, c = costoPedido(p, productos, ajustes)
    ingresos += t; costos += c; cobrado += Math.min(num(p.pagado), t || num(p.pagado))
    if (p.estado !== 'Entregado') pendientes += p.items.reduce((s, i) => s + i.cantidad - i.hechas, 0)
    const m = (meses[mesDe(p)] ||= { ingresos: 0, costos: 0 })
    m.ingresos += t; m.costos += c
    const fd = (p.entrega || p.creado || hoyISO()).slice(0, 10), sk = lunesDe(fd)
    sem[sk] = (sem[sk] || 0) + t
    if (p.entrega) { const d = (dias[p.entrega] ||= { ingresos: 0, n: 0 }); d.ingresos += t; d.n += 1 }
    for (const i of p.items) {
      const k = i.producto_id || i.producto
      const pr = productos.find(x => x.id === i.producto_id)
      const r = (prods[k] ||= { nombre: pr?.nombre || i.producto, unidades: 0, ingresos: 0, costos: 0 })
      r.unidades += i.cantidad
      r.ingresos += i.cantidad * num(i.precio_unitario) * f
      r.costos += pr ? i.cantidad * costoProducto(pr, ajustes) : 0
      const ck = pr?.categoria || 'Sin categoría'
      cats[ck] = (cats[ck] || 0) + i.cantidad * num(i.precio_unitario) * f
    }
  }
  const cobradoMes = cobradoPorMes(datos)[mesAct] || 0
  const porCobrar = act.reduce((s, p) => s + Math.max(netoPedido(p) - num(p.pagado), 0), 0)
  const listaProds = Object.values(prods).map(r => ({ ...r, ganancia: r.ingresos - r.costos }))
  const claves = Object.keys(meses).sort()
  return {
    ingresos, costos, ganancia: ingresos - costos, cobrado, porCobrar, pendientes,
    meses: claves.map(k => ({ k, label: mesLabel(k), ...meses[k], ganancia: meses[k].ingresos - meses[k].costos })),
    masVendidos: [...listaProds].sort((a, b) => b.unidades - a.unidades).slice(0, 6),
    masRentables: [...listaProds].filter(r => r.ingresos > 0).sort((a, b) => b.ganancia - a.ganancia).slice(0, 6),
    cobradoMes,
    semanas: semanasRecientes(sem, 12),
    porProducto: [...listaProds].filter(r => r.ingresos > 0).sort((a, b) => b.ingresos - a.ingresos).map(r => ({ nombre: r.nombre, valor: r.ingresos })),
    porCategoria: Object.entries(cats).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([nombre, valor]) => ({ nombre, valor })),
    porDia: dias,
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
  const tot = totalPedido(ped), cond = num(ped.condonado), neto = Math.max(tot - cond, 0), deb = Math.max(neto - num(ped.pagado), 0)
  if (!tot) return { tipo: 'sin', texto: 'Sin precio', deb: 0, tot, cond, neto }
  return deb > 0 ? { tipo: 'debe', texto: `Debe ${mxn(deb)}`, deb, tot, cond, neto } : { tipo: 'pagado', texto: cond ? 'Saldado' : 'Pagado', deb: 0, tot, cond, neto }
}

// Entregados: primero los que deben, luego sin precio, al final los pagados.
const RANGO_PAGO = { debe: 0, sin: 1, pagado: 2 }
export const porCobro = (a, b) => RANGO_PAGO[estadoPago(a).tipo] - RANGO_PAGO[estadoPago(b).tipo] || porEntrega(a, b)

// Cotizador
export const margenObjAj = aj => num(aj?.margen_obj, 60)
export const redondeoAj = aj => (aj?.redondeo == null ? 5 : num(aj.redondeo))
export const anticipoAj = aj => (aj?.anticipo_pct == null ? 50 : num(aj.anticipo_pct))
// Redondea hacia arriba al múltiplo (5 o 10) para no perder margen; 0 = al peso.
export const redondear = (n, r) => (r > 0 ? Math.ceil(n / r - 1e-9) * r : Math.round(n))
export const nuevoRenglonCot = () => ({ _k: Math.random(), producto_id: null, nombre: '', cantidad: 1, modo: 'unidad', gramos: '', horas: '', extras: '', rollo_id: '', piezas: [], precio: '', precio_cat: '', personalizacion: '' })

// Gramos y horas de UNA unidad. «placa»: total de la placa ÷ cantidad. Con piezas capturadas: suma por pieza.
export function unidadCot(r) {
  const c = Math.max(1, num(r.cantidad, 1))
  if (r.modo === 'placa') return { gramos: num(r.gramos) / c, horas: num(r.horas) / c }
  const pz = (r.piezas || []).filter(z => z.gramos !== '' && z.gramos != null || z.horas !== '' && z.horas != null)
  if (pz.length) return { gramos: pz.reduce((s, z) => s + num(z.gramos) * num(z.cantidad, 1), 0), horas: pz.reduce((s, z) => s + num(z.horas) * num(z.cantidad, 1), 0) }
  return { gramos: num(r.gramos), horas: num(r.horas) }
}

export function calcCot(renglones, cfg, aj, rollos) {
  const margen = Math.min(Math.max(num(cfg.margen, margenObjAj(aj)), 0), 95), red = num(cfg.redondeo, redondeoAj(aj))
  const lineas = renglones.map(r => {
    const c = Math.max(1, Math.round(num(r.cantidad, 1))), u = unidadCot(r)
    const rollo = r.rollo_id && (rollos || []).find(x => x.id === r.rollo_id)
    const cg = (rollo ? costoGramo(rollo) : null) ?? num(aj.costo_kg) / 1000
    const costoU = u.gramos * cg + u.horas * num(aj.costo_hora) + num(r.extras)
    const sugeridoU = costoU > 0 ? redondear(costoU / (1 - margen / 100), red) : 0
    const manual = r.precio !== '' && r.precio != null, cat = r.precio_cat !== '' && r.precio_cat != null
    const precioU = manual ? num(r.precio) : cat ? num(r.precio_cat) : sugeridoU
    return { c, u, costoU, sugeridoU, precioU, origen: manual ? 'manual' : cat ? 'catálogo' : 'sugerido', subtotal: c * precioU, costo: c * costoU, horas: c * u.horas, gramos: c * u.gramos }
  })
  const subtotal = lineas.reduce((s, l) => s + l.subtotal, 0), dpct = Math.min(Math.max(num(cfg.descuento), 0), 100)
  const descuento = subtotal * (dpct / 100), total = subtotal - descuento, costo = lineas.reduce((s, l) => s + l.costo, 0)
  const horas = lineas.reduce((s, l) => s + l.horas, 0)
  const apct = Math.min(Math.max(num(cfg.anticipo_pct, anticipoAj(aj)), 0), 100)
  return { lineas, subtotal, dpct, descuento, total, costo, ganancia: total - costo, margenReal: total > 0 ? ((total - costo) / total) * 100 : null, horas, apct, anticipo: Math.round((total * apct) / 100), margen, red }
}

// Cuándo podría estar listo: lo que ya hay imprimiendo/en cola + estas horas, con el margen entre placas.
export function entregaEstimada(datos, horas, ahora = Date.now()) {
  const margen = datos.ajustes?.margen_placas ?? 40, cadena = cadenaCola(datos.placas, ahora, margen)
  let ini = ahora
  if (cadena.length) ini = cadena[cadena.length - 1].fin + margen * 6e4
  else { const imp = datos.placas.filter(p => p.estado === 'Imprimiendo' && p.inicio); if (imp.length) ini = Math.max(ahora, ...imp.map(p => new Date(p.inicio).getTime() + p.minutos * 6e4 + margen * 6e4)) }
  return { ini, fin: ini + horas * 36e5 }
}

export const textoWhatsApp = ({ cliente, renglones, c, entrega, horas }) => {
  const l = [`Hola${cliente ? ` ${cliente}` : ''}, te paso la cotización:`, '']
  c.lineas.forEach((x, i) => { const r = renglones[i]; l.push(`• ${x.c} × ${r.nombre || 'Pieza'}${r.personalizacion ? ` (${r.personalizacion})` : ''} — ${mxn(x.precioU)} c/u = ${mxn(x.subtotal)}`) })
  l.push('')
  if (c.dpct > 0) l.push(`Subtotal: ${mxn(c.subtotal)}`, `Descuento ${Math.round(c.dpct * 10) / 10}%: −${mxn(c.descuento)}`)
  l.push(`*Total: ${mxn(c.total)}*`)
  if (c.apct > 0) l.push(`Anticipo (${Math.round(c.apct)}%): ${mxn(c.anticipo)}`)
  if (horas > 0) l.push(`Entrega estimada: ${fechaLarga(iso(new Date(entrega)))} (≈ ${fmtDur(horas * 60)} de impresión)`)
  l.push('', '¡Gracias!')
  return l.join('\n')
}
export const telWhatsApp = t => { const d = String(t || '').replace(/\D/g, ''); return d.length === 10 ? `52${d}` : d }

// Hoy y tablero
export const principalDe = (ped, productos) => {
  const l = ped.items.map(i => ({ i, p: productos.find(x => x.id === i.producto_id), v: i.cantidad * num(i.precio_unitario) })).sort((a, b) => b.v - a.v || b.i.cantidad - a.i.cantidad)
  const con = l.find(x => fotoDe(x.p)) || l[0]
  return con ? { item: con.i, producto: con.p, foto: fotoDe(con.p), extra: l.length - 1 } : null
}
export const pctPlaca = (p, ahora = Date.now()) => {
  const total = num(p.minutos) * 6e4, ini = p.inicio ? new Date(p.inicio).getTime() : ahora
  return total ? Math.min(100, Math.max(0, ((ahora - ini) / total) * 100)) : 0
}
// Color del filamento de la placa: el rollo con más gramos asignados.
export const colorPlaca = (p, rollos) => {
  const f = [...(p.filamentos || [])].sort((a, b) => num(b.gramos) - num(a.gramos))[0]
  return (f && (rollos || []).find(r => r.id === f.rollo_id)?.hex) || null
}
