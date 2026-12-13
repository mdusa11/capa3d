import { iso } from './calc'

const dia = n => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d) }
const uid = () => crypto.randomUUID()

// Fotos de demo: SVG simples (figura redonda con orejas y gorro), sin archivos.
const svg = (bg, cuerpo, gorro) => 'data:image/svg+xml;utf8,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="${bg}"/><ellipse cx="60" cy="78" rx="30" ry="30" fill="${cuerpo}"/><circle cx="60" cy="48" r="20" fill="${cuerpo}"/><path d="M40 40 L60 8 L80 40 Z" fill="${gorro}"/><circle cx="60" cy="9" r="5" fill="#fff"/><circle cx="52" cy="48" r="2.6" fill="#17181B"/><circle cx="68" cy="48" r="2.6" fill="#17181B"/></svg>`)
const FOTOS = { Reno: svg('#F1E4D0', '#8A5A3C', '#DC5620'), Santa: svg('#F6DEDA', '#F3D2B8', '#C0392B'), Muñeco: svg('#DCE9EF', '#FFFFFF', '#1F6B5B'), Oso: svg('#EBDDCB', '#B98B63', '#DC5620'), Jengibre: svg('#F3E2C7', '#C98A4B', '#7A4A24') }

export function crearDemo() {
  const P = (nombre, precio, gramos, horas, otros) => ({ id: uid(), nombre, foto: null, foto_data: FOTOS[Object.keys(FOTOS).find(k => nombre.startsWith(k))] || null, precio, gramos, horas, otros })
  const productos = [
    P('Reno', 120, 58, 3.4, 8), P('Santa', 140, 62, 4.1, 10), P('Muñeco de nieve', 110, 45, 2.9, 6),
    P('Oso', 130, 59, 4.2, 8), P('Jengibre', 100, 38, 2.5, 6), P('Esfera con nombre', 95, 10, 0.75, 5),
    P('Grinch con nombre (10 cm)', 150, 10.25, 0.68, 12), P('Stand para Nintendo Switch', 220, 58, 2.87, 0),
  ]
  const pr = n => productos.find(p => p.nombre.startsWith(n))
  const I = (n, cant, hechas, pers) => {
    const p = pr(n)
    return { id: uid(), producto_id: p?.id || null, producto: p?.nombre || n, cantidad: cant, personalizacion: pers || null, precio_unitario: p?.precio ?? null, hechas }
  }
  const ped = (cliente, entrega, estado, items, pagado = 0, anticipo = 0, notas = null, telefono = null) =>
    ({ id: uid(), cliente, telefono, entrega, estado, anticipo, pagado, notas, creado: new Date().toISOString(), items })
  const d = {
    ajustes: { costo_kg: 350, costo_hora: 12, meta_ganancia: 5000, margen_placas: 40 },
    productos,
    pedidos: [
      ped('Pedido 1', dia(-1), 'Imprimiendo', [I('Reno', 3, 3), I('Jengibre', 3, 3), I('Santa', 3, 2), I('Muñeco', 3, 3), I('Oso', 3, 1)], 600, 300, 'Demo: todas las piezas casi listas', '33 1234 5678'),
      ped('Pedido 2', dia(-3), 'Listo', [I('Reno', 5, 5), I('Muñeco', 5, 5)], 1150, 500),
      ped('Pedido 3', dia(-1), 'Entregado', [I('Reno', 3, 3), I('Oso', 4, 4), I('Esfera', 7, 7, 'Ana, Beto, Caro, Diego, Eli, Fer, Gabo')], 1500, 0),
      ped('Pedido 4', dia(0), 'Imprimiendo', [I('Esfera', 7, 4, 'Hugo, Iris, Juan, Kari, Leo, Mau, Nora'), I('Oso', 2, 0, 'Ana, Beto'), I('Santa', 2, 0, 'Caro, Diego'), I('Muñeco', 1, 0, 'Eli')], 0, 400),
      ped('Pedido 5', dia(1), 'Pendiente', [I('Santa', 1, 0), I('Reno', 1, 0)], 0, 0),
      ped('Pedido 6', dia(4), 'Imprimiendo', [I('Grinch', 4, 4, 'Fer, Gabo, Hugo, Iris')], 300, 300),
      ped('Pedido 7 (personal)', null, 'Listo', [I('Stand', 1, 1)], 0, 0),
      ped('Pedido 8 (personal)', dia(12), 'Pendiente', [I('Grinch en sillón', 1, 0), I('Árbol 18 cm', 1, 0), I('Letrero Whoville', 1, 0)], 0, 0),
      ped('Pedido 9', dia(-34), 'Entregado', [I('Reno', 4, 4), I('Jengibre', 4, 4)], 880, 0),
      ped('Pedido 10', dia(-60), 'Entregado', [I('Oso', 6, 6), I('Esfera', 6, 6)], 1350, 0),
      ped('Pedido 11', dia(6), 'Cancelado', [I('Santa', 2, 0)], 0, 0),
    ],
  }
  const it = (n, o) => d.pedidos[n - 1].items[o - 1].id
  const ahora = Date.now(), H = 36e5
  const PL = (nombre, colores, minutos, gramos, estado, orden, items, inicio = null, fin = null, notas = null) =>
    ({ id: uid(), nombre, colores, minutos, gramos, estado, orden, inicio: inicio && new Date(inicio).toISOString(), fin: fin && new Date(fin).toISOString(), notas, creado: new Date().toISOString(), items: items.map(([item_id, cantidad]) => ({ item_id, cantidad, aplicado: 0 })) })
  d.placas = [
    PL('A1_renos_cafe', 'café A1', 372, 96, 'Imprimiendo', 1, [[it(5, 2), 1], [it(1, 1), 1]], ahora - 2.5 * H),
    PL('A2_esferas_rojo_blanco', 'rojo A2 + blanco A3', 177, 41, 'En cola', 2, [[it(4, 1), 3]]),
    PL('A3_osos_blanco', 'blanco A3', 640, 180, 'En cola', 3, [[it(4, 2), 2], [it(3, 2), 1]], null, null, 'Con soporte'),
    PL('A4_santas_rojo', 'rojo A2', 311, 104, 'En cola', 4, [[it(4, 3), 2], [it(5, 1), 1]]),
    PL('A5_negro_detalles', 'negro A4', 98, 21, 'En cola', 5, [[it(4, 4), 1]]),
    PL('A6_piel_caras', 'piel (cambio de filamento)', 46, 13, 'En cola', 6, [[it(4, 3), 2]]),
    PL('B1_bolas_blancas', 'blanco A3 + rojo A2', 160, 38, 'Terminada', 7, [[it(3, 3), 3]], ahora - 30 * H, ahora - 27 * H),
    PL('B2_plaquitas', 'blanco A3 + rojo A2', 87, 34, 'Terminada', 8, [[it(2, 1), 5]], ahora - 22 * H, ahora - 20.5 * H),
    PL('B3_rojo_primero', 'rojo A2', 514, 145, 'Falló', 9, [[it(4, 3), 2]], ahora - 12 * H, ahora - 9 * H, 'Se despegó al 69%'),
  ]
  const clon = () => structuredClone(d)
  const demora = async v => (await new Promise(r => setTimeout(r, 60)), v)
  const itemPorId = id => d.pedidos.flatMap(p => p.items).find(i => i.id === id)
  const revertir = pl => pl.items.forEach(r => { const i = itemPorId(r.item_id); i && (i.hechas = Math.max(i.hechas - r.aplicado, 0)); r.aplicado = 0 })
  const ped_ = id => d.pedidos.find(p => p.id === id)
  return {
    login: async c => demora(!!c),
    datos: async () => demora(clon()),
    guardarProducto: async (_, p) => {
      const id = p.id || uid()
      const nuevo = { ...p, id }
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
      const nuevo = { ...p, id, creado: ped_(id)?.creado || new Date().toISOString(), items: p.items.map(i => ({ ...i, id: i.id || uid(), hechas: Math.min(i.hechas || 0, i.cantidad) })) }
      const i = d.pedidos.findIndex(x => x.id === id)
      i < 0 ? d.pedidos.push(nuevo) : (d.pedidos[i] = nuevo)
      return demora({ ok: true, id })
    },
    borrarPedido: async (_, id) => { d.pedidos = d.pedidos.filter(p => p.id !== id); return demora({ ok: true }) },
    guardarPlaca: async (_, p) => {
      const id = p.id || uid(), ant = d.placas.find(x => x.id === id)
      const items = ant?.estado === 'Terminada' ? ant.items : (p.items || []).filter(x => x.item_id).map(x => ({ item_id: x.item_id, cantidad: x.cantidad, aplicado: 0 }))
      const nuevo = { estado: 'En cola', inicio: null, fin: null, creado: new Date().toISOString(), orden: Math.max(0, ...d.placas.map(x => x.orden)) + 1, ...ant, ...p, id, items }
      ant ? d.placas.splice(d.placas.indexOf(ant), 1, nuevo) : d.placas.push(nuevo)
      return demora({ ok: true, id })
    },
    borrarPlaca: async (_, id) => { const x = d.placas.find(p => p.id === id); x && revertir(x); d.placas = d.placas.filter(p => p.id !== id); return demora({ ok: true }) },
    estadoPlaca: async (_, id, e) => {
      const x = d.placas.find(p => p.id === id)
      if (!x || x.estado === e) return demora({ ok: true })
      if (x.estado === 'Terminada') revertir(x)
      if (e === 'Terminada') for (const r of x.items) { const i = itemPorId(r.item_id); if (i) { r.aplicado = Math.max(Math.min(r.cantidad, i.cantidad - i.hechas), 0); i.hechas += r.aplicado } }
      const antes = x.estado
      x.estado = e
      x.inicio = e === 'En cola' ? null : e === 'Imprimiendo' ? new Date().toISOString() : x.inicio || new Date().toISOString()
      x.fin = e === 'En cola' || e === 'Imprimiendo' ? null : ['Terminada', 'Falló'].includes(antes) ? x.fin : new Date().toISOString()
      return demora({ ok: true })
    },
    ordenPlacas: async (_, ids) => { ids.forEach((id, n) => { const x = d.placas.find(p => p.id === id); x && (x.orden = n + 1) }); return demora({ ok: true }) },
    estadoPedido: async (_, id, e) => { ped_(id).estado = e; return demora({ ok: true }) },
    avanceItem: async (_, id, h) => {
      for (const p of d.pedidos) for (const i of p.items) if (i.id === id) i.hechas = Math.max(0, Math.min(h, i.cantidad))
      return demora({ ok: true })
    },
    guardarAjustes: async (_, a) => { d.ajustes = { ...d.ajustes, ...a }; return demora({ ok: true }) },
  }
}
