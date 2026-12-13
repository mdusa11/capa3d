// Datos inventados para ?demo (no salen del bundle normal). Cualquier token «demo-…» devuelve un pedido de ejemplo.
const base = { encontrado: true, nombre: 'Tu pedido', whatsapp: '5233 5555 0101'.replace(/\s/g, '') }
const dia = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }
export const datosDemo = token => {
  const t = String(token || '')
  if (!t.startsWith('demo')) return { encontrado: false }
  if (t === 'demo-2') return { ...base, estado: 'Listo', entrega: dia(-3), hechas: 10, piezas: 10, total: 1150, pagado: 1150, saldo: 0, items: [{ producto: 'Reno', cantidad: 5, personalizacion: null }, { producto: 'Muñeco de nieve', cantidad: 5, personalizacion: null }] }
  if (t === 'demo-3') return { ...base, estado: 'Entregado', entrega: dia(-1), hechas: 14, piezas: 14, total: 1500, pagado: 1500, saldo: 0, items: [{ producto: 'Reno', cantidad: 3, personalizacion: null }, { producto: 'Oso', cantidad: 4, personalizacion: null }, { producto: 'Esfera con nombre', cantidad: 7, personalizacion: 'Ana, Beto, Caro, Diego, Eli, Fer, Gabo' }] }
  if (t === 'demo-5') return { ...base, estado: 'Pendiente', entrega: dia(1), hechas: 0, piezas: 2, total: 260, pagado: 0, saldo: 260, items: [{ producto: 'Santa', cantidad: 1, personalizacion: null }, { producto: 'Reno', cantidad: 1, personalizacion: null }] }
  if (t === 'demo-11') return { ...base, estado: 'Cancelado', entrega: null, hechas: 0, piezas: 2, total: 280, pagado: 0, saldo: 0, items: [{ producto: 'Santa', cantidad: 2, personalizacion: null }] }
  return { ...base, estado: 'Imprimiendo', entrega: dia(2), hechas: 12, piezas: 15, total: 1800, pagado: 600, saldo: 1200, items: [{ producto: 'Reno', cantidad: 3, personalizacion: null }, { producto: 'Jengibre', cantidad: 3, personalizacion: null }, { producto: 'Santa', cantidad: 3, personalizacion: 'Con gorro verde' }, { producto: 'Muñeco de nieve', cantidad: 3, personalizacion: null }, { producto: 'Oso', cantidad: 3, personalizacion: null }] }
}
