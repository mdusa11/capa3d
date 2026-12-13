import { entregaEstimada, hoyISO, iso, num, telWhatsApp } from './calc'

// ===== Solicitudes del catálogo =====
export const solicitudesNuevas = d => (d.solicitudes || []).filter(s => s.estado === 'Nueva')
export const piezasSolicitud = s => (s.renglones || []).reduce((t, r) => t + num(r.cantidad), 0)
const ult10 = t => String(t || '').replace(/\D/g, '').slice(-10)
export const clientePorTelefono = (clientes, tel) => { const t = ult10(tel); return t.length >= 7 ? (clientes || []).find(c => ult10(c.telefono) === t) || null : null }
export const mensajeSolicitud = s => {
  const n = String(s.nombre || '').trim().split(/\s+/)[0]
  return [`Hola${n ? ` ${n}` : ''}, recibí tu solicitud del catálogo:`, ...(s.renglones || []).map(r => `• ${r.cantidad} × ${r.nombre}${r.personalizacion ? ` (${r.personalizacion})` : ''}`), '', 'Te confirmo precio y fecha de entrega en un momento. ¡Gracias!'].join('\n')
}
export const waSolicitud = s => `https://wa.me/${telWhatsApp(s.telefono)}?text=${encodeURIComponent(mensajeSolicitud(s))}`

// ===== Metas (solo unidades) =====
const fechaLocal = t => iso(new Date(t))
// Unidades vendidas en pedidos no cancelados creados dentro del rango, del producto o de la categoría de la meta.
export function avanceMeta(m, datos) {
  const prods = new Map(datos.productos.map(p => [p.id, p]))
  let hechas = 0
  for (const p of datos.pedidos) {
    if (p.estado === 'Cancelado' || !p.creado) continue
    const f = fechaLocal(p.creado)
    if (f < m.inicio || f > m.fin) continue
    for (const i of p.items) {
      const pr = prods.get(i.producto_id)
      if (m.producto_id ? i.producto_id === m.producto_id : pr?.categoria === m.categoria) hechas += i.cantidad
    }
  }
  const pct = Math.min(100, (hechas / m.unidades) * 100), hoy = hoyISO()
  return { hechas, pct, faltan: Math.max(m.unidades - hechas, 0), vencida: m.fin < hoy, futura: m.inicio > hoy }
}
export const nombreMeta = (m, datos) => (m.producto_id ? datos.productos.find(p => p.id === m.producto_id)?.nombre : m.categoria) || ''
export const metasVigentes = d => (d.metas || []).filter(m => m.activa && m.fin >= hoyISO())

// ===== Tiempos de entrega reales =====
export const MIN_MUESTRA = 3
const mediana = l => { const s = [...l].sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null }
const promedio = l => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null)
// Días desde creado hasta entregado (con decimales). null si no está entregado o falta algo.
export const diasEntrega = p => (p.estado === 'Entregado' && p.entregado_en && p.creado ? Math.max((new Date(p.entregado_en) - new Date(p.creado)) / 864e5, 0) : null)
const aTiempo = p => (p.entrega && p.entregado_en ? fechaLocal(p.entregado_en) <= p.entrega : null)
const resumenGrupo = ps => {
  const dias = ps.map(diasEntrega), t = ps.map(aTiempo).filter(x => x != null)
  return { n: ps.length, aprox: ps.filter(p => p.entregado_aprox).length, mediana: mediana(dias), promedio: promedio(dias), conFecha: t.length, aTiempo: t.length ? (t.filter(Boolean).length / t.length) * 100 : null }
}
export function statsTiempos(datos, { soloExactas = false } = {}) {
  const ps = datos.pedidos.filter(p => diasEntrega(p) != null && !(soloExactas && p.entregado_aprox))
  const prods = new Map(datos.productos.map(p => [p.id, p])), porProd = new Map(), porCat = new Map()
  const meter = (m, k, p) => { const g = m.get(k) || m.set(k, new Set()).get(k); g.add(p) }
  for (const p of ps) for (const i of p.items) {
    const pr = prods.get(i.producto_id)
    meter(porProd, pr?.nombre || i.producto, p); meter(porCat, pr?.categoria || 'Sin categoría', p)
  }
  const filas = m => [...m].map(([nombre, s]) => ({ nombre, ...resumenGrupo([...s]) })).sort((a, b) => b.n - a.n || a.nombre.localeCompare(b.nombre))
  return { total: resumenGrupo(ps), porProducto: filas(porProd), porCategoria: filas(porCat) }
}
export const fmtDias = d => (d == null ? '—' : `${Math.round(d * 10) / 10} d`.replace('.', ','))

// Fecha de entrega sugerida: mediana real (de pedidos con los mismos productos si hay muestra, si no la general) + la cola actual.
export function entregaSugerida(datos, ids = [], ahora = Date.now()) {
  const todos = datos.pedidos.filter(p => diasEntrega(p) != null)
  if (todos.length < MIN_MUESTRA) return null
  const set = new Set(ids.filter(Boolean)), propios = set.size ? todos.filter(p => p.items.some(i => set.has(i.producto_id))) : []
  const base = propios.length >= MIN_MUESTRA ? propios : todos
  const med = mediana(base.map(diasEntrega)), cola = Math.max(entregaEstimada(datos, 0, ahora).ini - ahora, 0) / 864e5
  const d = new Date(ahora); d.setDate(d.getDate() + Math.ceil(med + cola))
  return { fecha: iso(d), mediana: med, cola, n: base.length, propios: base === propios }
}

// ===== Mantenimiento de la impresora =====
export const MANT_TIPOS = ['Limpieza de cama', 'Engrasar ejes', 'Cambio de boquilla', 'Limpieza de boquilla/hotend', 'Calibración', 'Revisión de banda', 'Cambio de PTFE', 'Otro']
// Horas de impresión: horas iniciales (Ajustes) + minutos de placas Terminadas. Una sola función: aquí se cambiará la fuente cuando se conecte la impresora real.
export const horasImpresora = datos => Math.round((num(datos.ajustes?.horas_iniciales) + datos.placas.filter(p => p.estado === 'Terminada').reduce((s, p) => s + num(p.minutos), 0) / 60) * 10) / 10
const aFechaLocal = s => new Date(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10))
const diasEntre = (a, b) => Math.round((aFechaLocal(b) - aFechaLocal(a)) / 864e5)

// Cada tarea con lo usado desde la última vez (o desde que se creó la tarea) y lo que falta; ordenadas por urgencia.
export function estadoMantenimiento(datos) {
  const horas = horasImpresora(datos), hoy = hoyISO()
  const ult = t => (datos.mantenimiento || []).filter(m => m.tipo === t).sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.creado || '').localeCompare(a.creado || ''))[0]
  return (datos.mant_tareas || []).filter(t => t.activa).map(t => {
    const u = ult(t.tipo), refH = u ? num(u.horas) : num(datos.ajustes?.horas_iniciales), refF = u ? u.fecha : iso(new Date(t.creado))
    const usadoH = horas - refH, usadoD = diasEntre(refF, hoy)
    const fh = t.cada_horas ? usadoH / num(t.cada_horas) : -Infinity, fd = t.cada_dias ? usadoD / t.cada_dias : -Infinity
    const f = Math.max(fh, fd), porHoras = fh >= fd
    const resta = porHoras ? num(t.cada_horas) - usadoH : t.cada_dias - usadoD
    const u_ = porHoras ? 'h' : resta === 1 || resta === -1 ? 'día' : 'días'
    const n = Math.round(Math.abs(resta) * (porHoras ? 10 : 1)) / (porHoras ? 10 : 1)
    const texto = f >= 1 ? (resta === 0 ? 'Toca hoy' : `Vencida hace ${n} ${u_}`) : `Vence en ${n} ${u_}`
    return { tarea: t, ultima: u || null, pct: Math.min(Math.max(f, 0), 1) * 100, vencida: f >= 1, pronto: f >= 0.85 && f < 1, texto, f }
  }).sort((a, b) => b.f - a.f)
}
export const mantPendientes = datos => estadoMantenimiento(datos).filter(x => x.vencida)
