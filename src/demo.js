import { iso } from './calc'

const dia = n => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d) }
const uid = () => crypto.randomUUID()

export function crearDemo() {
  const P = (nombre, precio, gramos, horas, otros) => ({ id: uid(), nombre, foto: null, precio, gramos, horas, otros })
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
    ajustes: { costo_kg: 350, costo_hora: 12, meta_ganancia: 5000 },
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
  const clon = () => structuredClone(d)
  const demora = async v => (await new Promise(r => setTimeout(r, 60)), v)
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
    estadoPedido: async (_, id, e) => { ped_(id).estado = e; return demora({ ok: true }) },
    avanceItem: async (_, id, h) => {
      for (const p of d.pedidos) for (const i of p.items) if (i.id === id) i.hechas = Math.max(0, Math.min(h, i.cantidad))
      return demora({ ok: true })
    },
    guardarAjustes: async (_, a) => { d.ajustes = { ...d.ajustes, ...a }; return demora({ ok: true }) },
  }
}
