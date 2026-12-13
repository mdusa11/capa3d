import { iso, num, hechasDePiezas, tienePiezas } from './calc'

const dia = n => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d) }
const uid = () => crypto.randomUUID()

// Fotos de demo: SVG simples (figura redonda con orejas y gorro), sin archivos.
const svg = (bg, cuerpo, gorro) => 'data:image/svg+xml;utf8,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="${bg}"/><ellipse cx="60" cy="78" rx="30" ry="30" fill="${cuerpo}"/><circle cx="60" cy="48" r="20" fill="${cuerpo}"/><path d="M40 40 L60 8 L80 40 Z" fill="${gorro}"/><circle cx="60" cy="9" r="5" fill="#fff"/><circle cx="52" cy="48" r="2.6" fill="#17181B"/><circle cx="68" cy="48" r="2.6" fill="#17181B"/></svg>`)
const FOTOS = { Reno: svg('#F1E4D0', '#8A5A3C', '#DC5620'), Santa: svg('#F6DEDA', '#F3D2B8', '#C0392B'), Muñeco: svg('#DCE9EF', '#FFFFFF', '#1F6B5B'), Oso: svg('#EBDDCB', '#B98B63', '#DC5620'), Jengibre: svg('#F3E2C7', '#C98A4B', '#7A4A24') }

export function crearDemo() {
  const Z = (nombre, cantidad = 1, color = null) => ({ nombre, cantidad, color })
  const P = (nombre, precio, gramos, horas, otros, piezas = []) => ({ id: uid(), piezas: piezas.map(z => ({ id: uid(), ...z })), nombre, foto: null, foto_data: FOTOS[Object.keys(FOTOS).find(k => nombre.startsWith(k))] || null, precio, gramos, horas, otros })
  const productos = [
    P('Reno', 120, 58, 3.4, 8), P('Santa', 140, 62, 4.1, 10), P('Muñeco de nieve', 110, 45, 2.9, 6),
    P('Oso', 130, 59, 4.2, 8), P('Jengibre', 100, 38, 2.5, 6), P('Esfera con nombre', 95, 10, 0.75, 5),
    P('Grinch con nombre (10 cm)', 150, 10.25, 0.68, 12), P('Stand para Nintendo Switch', 220, 58, 2.87, 0),
    P('Set Grinch mesa del 24', 450, 340, 22, 30, [Z('Grinch', 1, 'verde'), Z('Árbol', 1, 'verde'), Z('Letreros/flechas', 1, 'rojo'), Z('Maceta', 1, 'negro'), Z('Postes y patas', 1, 'café'), Z('Sillón', 1, 'rojo'), Z('Base de nieve', 1, 'blanco')]),
  ]
  const pr = n => productos.find(p => p.nombre.startsWith(n))
  productos.forEach(p => Object.assign(p, { publico: false, descripcion_publica: '', mostrar_precio: true, categoria: '', orden_catalogo: 0 }))
  ;[['Reno', 'Navidad', 'Adorno navideño de 10 cm con tu nombre.'], ['Santa', 'Navidad', 'Santa con gorro rojo y barba blanca.'], ['Muñeco', 'Navidad', 'Con bufanda y gorro.'], ['Set Grinch', 'Navidad', 'Escena completa para la mesa del 24, por piezas.'], ['Esfera', 'Personalizados', 'Esfera con tu nombre.']].forEach(([n, categoria, descripcion_publica]) => Object.assign(pr(n), { publico: true, categoria, descripcion_publica }))
  const I = (n, cant, hechas, pers, hp) => {
    const p = pr(n)
    const piezas = hp ? p.piezas.map((z, k) => ({ id: uid(), nombre: z.nombre, color: z.color, cantidad: z.cantidad * cant, hechas: hp[k] ?? 0 })) : []
    return { id: uid(), piezas, producto_id: p?.id || null, producto: p?.nombre || n, cantidad: cant, personalizacion: pers || null, precio_unitario: p?.precio ?? null, hechas }
  }
  const ped = (cliente, entrega, estado, items, pagado = 0, anticipo = 0, notas = null, telefono = null) =>
    ({ id: uid(), cliente, telefono, entrega, estado, anticipo, pagado, notas, creado: new Date().toISOString(), items })
  const d = {
    ajustes: { costo_kg: 350, costo_hora: 12, meta_ganancia: 5000, margen_placas: 40, alerta_g: 150, margen_obj: 60, redondeo: 5, anticipo_pct: 50, catalogo_activo: true, whatsapp_negocio: '', catalogo_titulo: 'Catálogo Capa 3D', catalogo_intro: 'Impresión 3D personalizada. Elige, ponle tu nombre y te lo hacemos.', instagram: '' },
    productos,
    pedidos: [
      ped('Pedido 1', dia(-1), 'Imprimiendo', [I('Reno', 3, 3), I('Jengibre', 3, 3), I('Santa', 3, 2), I('Muñeco', 3, 3), I('Oso', 3, 1)], 600, 300, 'Demo: todas las piezas casi listas', '33 1234 5678'),
      ped('Pedido 2', dia(-3), 'Listo', [I('Reno', 5, 5), I('Muñeco', 5, 5)], 1150, 500),
      ped('Pedido 3', dia(-1), 'Entregado', [I('Reno', 3, 3), I('Oso', 4, 4), I('Esfera', 7, 7, 'Ana, Beto, Caro, Diego, Eli, Fer, Gabo')], 1500, 0),
      ped('Pedido 4', dia(0), 'Imprimiendo', [I('Esfera', 7, 4, 'Hugo, Iris, Juan, Kari, Leo, Mau, Nora'), I('Oso', 2, 0, 'Ana, Beto'), I('Santa', 2, 0, 'Caro, Diego'), I('Muñeco', 1, 0, 'Eli')], 0, 400),
      ped('Pedido 5', dia(1), 'Pendiente', [I('Santa', 1, 0), I('Reno', 1, 0)], 0, 0),
      ped('Pedido 6', dia(4), 'Imprimiendo', [I('Grinch', 4, 4, 'Fer, Gabo, Hugo, Iris')], 300, 300),
      ped('Pedido 7 (personal)', null, 'Listo', [I('Stand', 1, 1)], 0, 0),
      ped('Pedido 8 (personal)', dia(12), 'Pendiente', [I('Set Grinch', 1, 0, null, [1, 1, 1, 1, 0, 0, 0])], 0, 0),
      ped('Pedido 9', dia(-34), 'Entregado', [I('Reno', 4, 4), I('Jengibre', 4, 4)], 880, 0),
      ped('Pedido 10', dia(-60), 'Entregado', [I('Oso', 6, 6), I('Esfera', 6, 6)], 1350, 0),
      ped('Pedido 11', dia(6), 'Cancelado', [I('Santa', 2, 0)], 0, 0),
    ],
  }
  const it = (n, o) => d.pedidos[n - 1].items[o - 1].id
  const R = (material, color, hex, restante_g, costo, slot, extra = {}) => ({ id: uid(), material, color, hex, marca: null, peso_g: 1000, restante_g, costo, slot, notas: null, activo: true, ...extra })
  const rollos = [
    R('PLA', 'Café', '#6b4423', 640, 380, 'A1', { marca: 'eSun' }), R('PLA', 'Rojo', '#c0392b', 120, 380, 'A2', { marca: 'eSun' }),
    R('PLA', 'Blanco', '#f2f2f2', 430, 350, 'A3', { marca: 'Bambu Lab' }), R('PLA', 'Negro', '#1a1a1a', 880, 350, 'A4', { marca: 'Bambu Lab' }),
    R('PLA Silk', 'Dorado', '#d4a017', 1000, 520, null, { marca: 'eSun', notas: 'Para el letrero' }), R('PETG', 'Azul', '#2563eb', 310, 450, null, { marca: 'Overture' }),
    R('PLA Translucent', 'Natural', '#cfe8ef', null, null, null), R('PLA', 'Piel', '#e8b896', 0, 350, null, { activo: false }),
  ]
  d.rollos = rollos
  const ahora = Date.now(), H = 36e5
  const pctDemo = new URLSearchParams(location.search).has('pct') ? +new URLSearchParams(location.search).get('pct') : null // ?demo&pct=NN fija el avance de la placa en curso
  const PL = (nombre, colores, minutos, gramos, estado, orden, items, inicio = null, fin = null, notas = null, fil = []) =>
    ({ id: uid(), filamentos: fil.map(([r, g]) => ({ rollo_id: rollos[r].id, gramos: g, aplicado: ['Terminada'].includes(estado) ? g : 0 })), nombre, colores, minutos, gramos, estado, orden, inicio: inicio && new Date(inicio).toISOString(), fin: fin && new Date(fin).toISOString(), notas, creado: new Date().toISOString(), items: items.map(([item_id, cantidad, pieza_id = null]) => ({ item_id, pieza_id, cantidad, aplicado: 0 })) })
  d.placas = [
    PL('A1_renos_cafe', 'café A1', 372, 96, 'Imprimiendo', 1, [[it(5, 2), 1], [it(1, 1), 1]], ahora - (pctDemo != null ? (pctDemo / 100) * 372 * 6e4 : 2.5 * H), null, null, [[0, 96]]),
    PL('A2_esferas_rojo_blanco', 'rojo A2 + blanco A3', 177, 41, 'En cola', 2, [[it(4, 1), 3]], null, null, null, [[1, 25], [2, 16]]),
    PL('A3_osos_blanco', 'blanco A3', 640, 180, 'En cola', 3, [[it(4, 2), 2], [it(3, 2), 1]], null, null, 'Con soporte', [[2, 180]]),
    PL('A4_santas_rojo', 'rojo A2', 311, 104, 'En cola', 4, [[it(4, 3), 2], [it(5, 1), 1]], null, null, null, [[1, 104]]),
    PL('A5_negro_detalles', 'negro A4', 98, 21, 'En cola', 5, [[it(4, 4), 1]], null, null, null, [[3, 21]]),
    PL('A6_piel_caras', 'piel (cambio de filamento)', 46, 13, 'En cola', 6, [[it(4, 3), 2]]),
    PL('B1_bolas_blancas', 'blanco A3 + rojo A2', 160, 38, 'Terminada', 7, [[it(3, 3), 3]], ahora - 30 * H, ahora - 27 * H, null, [[2, 38]]),
    PL('B2_plaquitas', 'blanco A3 + rojo A2', 87, 34, 'Terminada', 8, [[it(2, 1), 5]], ahora - 22 * H, ahora - 20.5 * H),
    PL('B3_rojo_primero', 'rojo A2', 514, 145, 'Falló', 9, [[it(4, 3), 2]], ahora - 12 * H, ahora - 9 * H, 'Se despegó al 69%'),
  ]
  const set8 = d.pedidos[7].items[0], pz = n => set8.piezas.find(z => z.nombre === n).id
  d.placas.push(
    PL('20_BLANCO_P8_base_y_nieve', 'blanco A3', 98, 50, 'En cola', 10, [[set8.id, 1, pz('Base de nieve')]], null, null, null, [[2, 50]]),
    PL('09_CAFE_postes_P8', 'café A1', 120, 40, 'En cola', 11, [[set8.id, 1, pz('Postes y patas')]], null, null, null, [[0, 40]]),
  )
  const RC = (nombre, cantidad, extra = {}) => ({ producto_id: null, nombre, cantidad, modo: 'unidad', gramos: '', horas: '', extras: '', rollo_id: '', piezas: [], precio: '', precio_cat: '', personalizacion: '', ...extra })
  const COT = (cliente, telefono, estado, dias, renglones, config = {}) => ({ id: uid(), cliente, telefono, estado, renglones, config: { descuento: 0, margen: 60, redondeo: 5, anticipo_pct: 50, ...config }, total: renglones.reduce((s, r) => s + r.cantidad * (+r.precio || +r.precio_cat || 0), 0), creado: new Date(Date.now() - dias * 864e5).toISOString(), actualizado: new Date().toISOString() })
  d.cotizaciones = [
    COT('Laura (esferas y llavero)', '33 5555 0101', 'Enviada', 0, [RC('Esfera con nombre', 6, { producto_id: pr('Esfera').id, gramos: 10, horas: 0.75, extras: 5, precio_cat: 95 }), RC('Llavero 8 cm', 1, { gramos: 14, horas: 1.1, extras: 12, precio: 85 })]),
    COT('Mario (Navidad empresa)', '55 1234 9876', 'Aceptada', 4, [RC('Reno', 12, { producto_id: pr('Reno').id, gramos: 58, horas: 3.4, extras: 8, precio_cat: 120 })], { descuento: 10 }),
    COT('Sofi', null, 'Rechazada', 9, [RC('Set Grinch mesa del 24', 1, { producto_id: pr('Set Grinch').id, gramos: 340, horas: 22, extras: 30, precio_cat: 450 })]),
  ]
  const clon = () => structuredClone(d)
  const demora = async v => (await new Promise(r => setTimeout(r, 60)), v)
  const itemPorId = id => d.pedidos.flatMap(p => p.items).find(i => i.id === id)
  const piezaPorId = id => d.pedidos.flatMap(p => p.items).flatMap(i => i.piezas).find(z => z.id === id)
  const sinc = i => { if (i && tienePiezas(i)) i.hechas = hechasDePiezas(i) }
  const revertir = pl => (devolver(pl), pl.items.forEach(r => {
    if (r.pieza_id) { const z = piezaPorId(r.pieza_id); z && (z.hechas = Math.max(z.hechas - r.aplicado, 0)) }
    else { const i = itemPorId(r.item_id); i && !tienePiezas(i) && (i.hechas = Math.max(i.hechas - r.aplicado, 0)) }
    sinc(itemPorId(r.item_id)); r.aplicado = 0
  }))
  const rollo_ = id => d.rollos.find(r => r.id === id)
  const unir = l => {
    const m = new Map()
    for (const f of l || []) if (rollo_(f.rollo_id)) m.set(f.rollo_id, (m.get(f.rollo_id) || 0) + Math.max(num(f.gramos), 0))
    return [...m].map(([rollo_id, gramos]) => ({ rollo_id, gramos, aplicado: 0 }))
  }
  const devolver = pl => (pl.filamentos || []).forEach(f => { const r = rollo_(f.rollo_id); r && r.restante_g != null && (r.restante_g += f.aplicado); f.aplicado = 0 })
  const descontar = pl => (pl.filamentos || []).forEach(f => { const r = rollo_(f.rollo_id); if (r && r.restante_g != null) { f.aplicado = Math.min(f.gramos, r.restante_g); r.restante_g -= f.aplicado } })
  const ped_ = id => d.pedidos.find(p => p.id === id)
  return {
    login: async c => demora(!!c),
    datos: async () => demora(clon()),
    guardarProducto: async (_, p) => {
      const id = p.id || uid()
      const ant = d.productos.find(x => x.id === id)
      const nuevo = { ...p, id, piezas: p.piezas ? p.piezas.filter(z => z.nombre?.trim()).map(z => ({ id: z.id || uid(), nombre: z.nombre.trim(), cantidad: Math.max(1, num(z.cantidad, 1)), color: z.color || null })) : ant?.piezas || [] }
      const i = d.productos.findIndex(x => x.id === id)
      i < 0 ? d.productos.push(nuevo) : (d.productos[i] = nuevo)
      return demora({ ok: true, id })
    },
    borrarProducto: async (_, id) => {
      d.productos = d.productos.filter(p => p.id !== id)
      d.pedidos.forEach(p => p.items.forEach(i => i.producto_id === id && (i.producto_id = null)))
      return demora({ ok: true })
    },
    guardarPedido: async (_, p) => {
      const id = p.id || uid()
      const items = p.items.map(i => {
        const cantidad = Math.max(1, num(i.cantidad, 1)), ant = itemPorId(i.id)
        const piezas = i.piezas ? i.piezas.filter(z => z.nombre?.trim()).map(z => { const c = Math.max(1, num(z.cantidad, 1)); return { id: z.id || uid(), nombre: z.nombre.trim(), color: z.color || null, cantidad: c, hechas: Math.min(Math.max(num(z.hechas), 0), c) } }) : ant?.piezas || []
        const n = { ...i, id: i.id || uid(), cantidad, piezas, hechas: Math.min(i.hechas || 0, cantidad) }
        sinc(n); return n
      })
      const vivas = new Set(items.flatMap(i => i.piezas.map(z => z.id)))
      d.placas.forEach(pl => (pl.items = pl.items.filter(r => !r.pieza_id || vivas.has(r.pieza_id))))
      const nuevo = { ...p, id, creado: ped_(id)?.creado || new Date().toISOString(), items }
      const i = d.pedidos.findIndex(x => x.id === id)
      i < 0 ? d.pedidos.push(nuevo) : (d.pedidos[i] = nuevo)
      return demora({ ok: true, id })
    },
    borrarPedido: async (_, id) => { d.pedidos = d.pedidos.filter(p => p.id !== id); return demora({ ok: true }) },
    guardarPlaca: async (_, p) => {
      const id = p.id || uid(), ant = d.placas.find(x => x.id === id)
      const items = ant?.estado === 'Terminada' ? ant.items : (p.items || []).flatMap(x => { const z = x.pieza_id && piezaPorId(x.pieza_id); if (z) return [{ item_id: d.pedidos.flatMap(q => q.items).find(i => i.piezas.some(y => y.id === z.id)).id, pieza_id: z.id, cantidad: Math.min(x.cantidad, z.cantidad), aplicado: 0 }]; const i = x.item_id && itemPorId(x.item_id); return i && !tienePiezas(i) && !x.pieza_id ? [{ item_id: x.item_id, pieza_id: null, cantidad: x.cantidad, aplicado: 0 }] : [] })
      const fil = ant?.estado === 'Terminada' || !p.filamentos ? ant?.filamentos || [] : unir(p.filamentos)
      const nuevo = { estado: 'En cola', inicio: null, fin: null, creado: new Date().toISOString(), orden: Math.max(0, ...d.placas.map(x => x.orden)) + 1, ...ant, ...p, id, items, filamentos: fil }
      ant ? d.placas.splice(d.placas.indexOf(ant), 1, nuevo) : d.placas.push(nuevo)
      return demora({ ok: true, id })
    },
    borrarPlaca: async (_, id) => { const x = d.placas.find(p => p.id === id); x && revertir(x); d.placas = d.placas.filter(p => p.id !== id); return demora({ ok: true }) },
    estadoPlaca: async (_, id, e) => {
      const x = d.placas.find(p => p.id === id)
      if (!x || x.estado === e) return demora({ ok: true })
      if (x.estado === 'Terminada') revertir(x)
      if (e === 'Terminada') descontar(x)
      if (e === 'Terminada') for (const r of x.items) {
        if (r.pieza_id) { const z = piezaPorId(r.pieza_id); if (z) { r.aplicado = Math.max(Math.min(r.cantidad, z.cantidad - z.hechas), 0); z.hechas += r.aplicado } }
        else { const i = itemPorId(r.item_id); if (i && !tienePiezas(i)) { r.aplicado = Math.max(Math.min(r.cantidad, i.cantidad - i.hechas), 0); i.hechas += r.aplicado } }
        sinc(itemPorId(r.item_id))
      }
      const antes = x.estado
      x.estado = e
      x.inicio = e === 'En cola' ? null : e === 'Imprimiendo' ? new Date().toISOString() : x.inicio || new Date().toISOString()
      x.fin = e === 'En cola' || e === 'Imprimiendo' ? null : ['Terminada', 'Falló'].includes(antes) ? x.fin : new Date().toISOString()
      return demora({ ok: true })
    },
    ordenPlacas: async (_, ids) => { ids.forEach((id, n) => { const x = d.placas.find(p => p.id === id); x && (x.orden = n + 1) }); return demora({ ok: true }) },
    estadoPedido: async (_, id, e) => { ped_(id).estado = e; return demora({ ok: true }) },
    avancePieza: async (_, id, h) => {
      const z = piezaPorId(id)
      if (!z) return demora({ error: 'pieza' })
      z.hechas = Math.max(0, Math.min(h, z.cantidad)); sinc(d.pedidos.flatMap(p => p.items).find(i => i.piezas.includes(z)))
      return demora({ ok: true })
    },
    avanceItem: async (_, id, h) => {
      if (tienePiezas(itemPorId(id))) return demora({ error: 'piezas' })
      for (const p of d.pedidos) for (const i of p.items) if (i.id === id) i.hechas = Math.max(0, Math.min(h, i.cantidad))
      return demora({ ok: true })
    },
    guardarRollo: async (_, r) => {
      const id = r.id || uid(), activo = r.activo !== false
      const nuevo = { marca: null, notas: null, costo: null, restante_g: null, ...r, id, activo, slot: activo ? r.slot || null : null, peso_g: num(r.peso_g, 1000) }
      if (nuevo.slot) d.rollos.forEach(x => x.slot === nuevo.slot && x.id !== id && (x.slot = null))
      const i = d.rollos.findIndex(x => x.id === id)
      i < 0 ? d.rollos.push(nuevo) : (d.rollos[i] = nuevo)
      return demora({ ok: true, id })
    },
    borrarRollo: async (_, id) => { d.rollos = d.rollos.filter(r => r.id !== id); d.placas.forEach(p => (p.filamentos = (p.filamentos || []).filter(f => f.rollo_id !== id))); return demora({ ok: true }) },
    ajustarRollo: async (_, id, modo, g) => {
      const r = rollo_(id)
      if (modo === 'usar' && r.restante_g == null) return demora({ error: 'sinpeso' })
      r.restante_g = modo === 'pesar' ? Math.max(g, 0) : Math.max(r.restante_g - g, 0)
      return demora({ ok: true })
    },
    rolloNuevo: async (_, id) => { const r = rollo_(id), n = { ...r, id: uid(), restante_g: r.peso_g, slot: null, activo: true }; d.rollos.push(n); return demora({ ok: true, id: n.id }) },
    guardarCotizacion: async (_, q) => {
      const id = q.id || uid(), i = d.cotizaciones.findIndex(x => x.id === id)
      const n = { cliente: q.cliente?.trim() || 'Sin nombre', telefono: q.telefono || null, renglones: q.renglones, config: q.config || {}, total: Math.max(num(q.total), 0), estado: q.estado || (i >= 0 ? d.cotizaciones[i].estado : 'Enviada'), id, creado: i >= 0 ? d.cotizaciones[i].creado : new Date().toISOString(), actualizado: new Date().toISOString() }
      i < 0 ? d.cotizaciones.unshift(n) : (d.cotizaciones[i] = n)
      return demora({ ok: true, id })
    },
    estadoCotizacion: async (_, id, e) => { const x = d.cotizaciones.find(c => c.id === id); if (!x) return demora({ error: 'cotizacion' }); x.estado = e; return demora({ ok: true }) },
    borrarCotizacion: async (_, id) => { d.cotizaciones = d.cotizaciones.filter(c => c.id !== id); return demora({ ok: true }) },
    condonar: async (_, id, m) => { ped_(id).condonado = Math.max(m, 0); return demora({ ok: true }) },
    pago: async (_, id, pagado) => { ped_(id).pagado = Math.max(pagado, 0); return demora({ ok: true }) },
    guardarAjustes: async (_, a) => { d.ajustes = { ...d.ajustes, ...a }; return demora({ ok: true }) },
  }
}
