import { fechaLarga, hoyISO, mxn, num, totalPedido } from './calc'

const W = 1080, PAD = 72, NAR = '#DC5620', VER = '#1F6B5B', TINTA = '#16171A', GRIS = '#6B6E76', LINEA = '#E6E2DC', FONDO = '#FFFFFF', SUAVE = '#F7F4EF'
const F = (peso, px, fam = 'Inter') => `${peso} ${px}px ${fam}, system-ui, sans-serif`
const T = (peso, px) => F(peso, px, "'Space Grotesk'")

// Corta un texto en renglones que quepan en `ancho`.
function lineas(g, texto, ancho) {
  const out = []
  for (const parrafo of String(texto).split('\n')) {
    let l = ''
    for (const p of parrafo.split(/\s+/)) {
      const t = l ? `${l} ${p}` : p
      if (g.measureText(t).width <= ancho || !l) l = t
      else { out.push(l); l = p }
    }
    out.push(l)
  }
  return out
}

function logo(g, x, y, s) {
  const k = s / 40, r = (a, b, w, h, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x + a * k, y + b * k, w * k, h * k, 4.5 * k); g.fill() }
  r(9, 6, 22, 9, NAR); r(6, 16.5, 28, 9, VER); r(3, 27, 34, 9, TINTA)
}

// Recibo del pedido como PNG (Blob): renglones con precio c/u y subtotal, total, pagado y lo que resta.
export async function reciboPNG(ped, { cliente, ajustes } = {}) {
  await document.fonts?.ready
  const c = document.createElement('canvas'), g = c.getContext('2d')
  const items = ped.items || [], total = totalPedido(ped), cond = num(ped.condonado), neto = Math.max(total - cond, 0)
  const pagado = Math.min(num(ped.pagado), neto), resta = Math.max(neto - pagado, 0)
  const colP = W - PAD - 250, colS = W - PAD, anchoNom = colP - PAD - 150

  // Primero mide, luego dibuja con la altura exacta.
  const pasos = []
  let y = 0
  const add = (h, fn) => { const y0 = y; pasos.push(() => fn(y0)); y += h }

  add(150, y0 => {
    logo(g, PAD, y0 + 52, 64)
    g.fillStyle = TINTA; g.font = T(700, 46); g.fillText('capa', PAD + 80, y0 + 102)
    const w = g.measureText('capa ').width
    g.fillStyle = VER; g.font = `italic ${T(700, 46)}`; g.fillText('3D', PAD + 80 + w, y0 + 102)
    g.textAlign = 'right'; g.fillStyle = NAR; g.font = T(700, 40); g.fillText('RECIBO', W - PAD, y0 + 88)
    g.fillStyle = GRIS; g.font = F(500, 26); g.fillText(fechaLarga(hoyISO()), W - PAD, y0 + 124); g.textAlign = 'left'
  })
  add(24, () => {})
  g.font = T(700, 40)
  const tit = lineas(g, ped.cliente, W - 2 * PAD)
  add(tit.length * 50 + 8, y0 => { g.fillStyle = TINTA; g.font = T(700, 40); tit.forEach((l, i) => g.fillText(l, PAD, y0 + 40 + i * 50)) })
  const meta = [cliente && !ped.cliente.toLowerCase().includes(cliente.toLowerCase()) ? `Cliente: ${cliente}` : null, ped.entrega ? `Entrega: ${fechaLarga(ped.entrega)}` : null].filter(Boolean)
  if (meta.length) add(meta.length * 38 + 6, y0 => { g.fillStyle = GRIS; g.font = F(500, 28); meta.forEach((l, i) => g.fillText(l, PAD, y0 + 32 + i * 38)) })
  add(40, () => {})

  add(64, y0 => {
    g.fillStyle = SUAVE; g.beginPath(); g.roundRect(PAD - 20, y0, W - 2 * PAD + 40, 56, 14); g.fill()
    g.fillStyle = GRIS; g.font = F(700, 22)
    g.fillText('CANT.', PAD, y0 + 36); g.fillText('PRODUCTO', PAD + 120, y0 + 36)
    g.textAlign = 'right'; g.fillText('PRECIO C/U', colP, y0 + 36); g.fillText('SUBTOTAL', colS, y0 + 36); g.textAlign = 'left'
  })
  for (const it of items) {
    g.font = F(600, 30); const nom = lineas(g, it.producto, anchoNom)
    g.font = F(400, 24)
    const extra = [it.personalizacion, (it.piezas || []).length ? `Piezas: ${it.piezas.map(z => `${z.cantidad} ${z.nombre}${z.color ? ` (${z.color})` : ''}`).join(', ')}` : null].filter(Boolean)
    const ext = extra.flatMap(t => lineas(g, t, anchoNom))
    const h = 28 + nom.length * 40 + ext.length * 32 + 22
    add(h, y0 => {
      const pu = it.precio_unitario == null || it.precio_unitario === '' ? null : num(it.precio_unitario)
      g.fillStyle = TINTA; g.font = T(700, 32); g.fillText(`${it.cantidad}×`, PAD, y0 + 58)
      g.font = F(600, 30); nom.forEach((l, i) => g.fillText(l, PAD + 120, y0 + 58 + i * 40))
      g.fillStyle = GRIS; g.font = F(400, 24); ext.forEach((l, i) => g.fillText(l, PAD + 120, y0 + 58 + nom.length * 40 - 6 + i * 32))
      g.textAlign = 'right'; g.fillStyle = TINTA; g.font = F(500, 30)
      g.fillText(pu == null ? '—' : mxn(pu), colP, y0 + 58)
      g.font = F(700, 30); g.fillText(pu == null ? '—' : mxn(pu * it.cantidad), colS, y0 + 58); g.textAlign = 'left'
      g.strokeStyle = LINEA; g.lineWidth = 2; g.beginPath(); g.moveTo(PAD, y0 + h - 1); g.lineTo(W - PAD, y0 + h - 1); g.stroke()
    })
  }
  add(30, () => {})
  const fila = (txt, val, { color = TINTA, grande = false } = {}) => add(grande ? 76 : 50, y0 => {
    g.textAlign = 'right'; g.fillStyle = grande ? TINTA : GRIS; g.font = grande ? T(700, 36) : F(500, 28)
    g.fillText(txt, colP, y0 + (grande ? 54 : 36))
    g.fillStyle = color; g.font = grande ? T(700, 48) : F(700, 30); g.fillText(val, colS, y0 + (grande ? 54 : 36)); g.textAlign = 'left'
  })
  if (cond > 0) { fila('Subtotal', mxn(total)); fila('Descuento', `−${mxn(cond)}`, { color: VER }) }
  fila('Total', mxn(neto), { grande: true })
  if (pagado > 0) fila('Pagado', mxn(pagado), { color: VER })
  add(14, () => {})
  add(92, y0 => {
    const ok = resta <= 0
    g.fillStyle = ok ? '#E3F1EC' : '#FCEDE6'; g.beginPath(); g.roundRect(PAD - 20, y0, W - 2 * PAD + 40, 80, 18); g.fill()
    g.fillStyle = ok ? VER : NAR; g.font = T(700, 34)
    g.fillText(ok ? 'Pagado completo ✓' : 'Resta por pagar', PAD + 8, y0 + 52)
    if (!ok) { g.textAlign = 'right'; g.font = T(700, 42); g.fillText(mxn(resta), colS, y0 + 54); g.textAlign = 'left' }
  })
  const pie = [ajustes?.instagram ? `@${ajustes.instagram}` : null, ajustes?.whatsapp_negocio ? `WhatsApp ${ajustes.whatsapp_negocio}` : null].filter(Boolean).join('  ·  ')
  add(pie ? 150 : 110, y0 => {
    g.textAlign = 'center'; g.fillStyle = TINTA; g.font = T(700, 34); g.fillText('¡Gracias por tu compra!', W / 2, y0 + 78)
    if (pie) { g.fillStyle = GRIS; g.font = F(500, 26); g.fillText(pie, W / 2, y0 + 120) }
    g.textAlign = 'left'
  })
  add(40, () => {})

  c.width = W; c.height = Math.ceil(y)
  g.fillStyle = FONDO; g.fillRect(0, 0, W, c.height)
  g.fillStyle = NAR; g.fillRect(0, 0, W, 12)
  g.textBaseline = 'alphabetic'
  pasos.forEach(p => p())
  return new Promise((ok, mal) => c.toBlob(b => (b ? ok(b) : mal(new Error('No se pudo crear la imagen'))), 'image/png'))
}

export const nombreRecibo = ped => `recibo-${ped.cliente.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'pedido'}.png`
