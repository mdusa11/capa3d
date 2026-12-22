// Ayudas comunes de la suite e2e (siempre contra ?demo, nunca contra la base real).
//
// Chequeo de maquetación (revisaMaquetacion) y criterios ajustados para evitar falsos positivos:
//  - Área táctil (solo móvil < 700 px): mínimo 40 px (tolerancia 39.5 por redondeo). Se exentan las celdas `.mc` del mapa de calor
//    de Finanzas (14 px, son densidad decorativa y no controles) y los enlaces en línea dentro de un párrafo.
//  - Contraste: se marca solo el texto casi invisible (razón < 1.6); fondos con degradado/imagen se omiten; `color-mix()` se
//    resuelve como `color(srgb 0-1 …)` y se convierte a 0-255. No es una auditoría WCAG (eso es de seguridad/accesibilidad).
//  - Recorte vertical/horizontal: se ignoran los elementos con `text-overflow: ellipsis`, `line-clamp` y los contenedores con scroll.
//  - Errores de consola: se ignoran solo los de favicon/manifest/recursos 404 que pide el navegador.
//  - window.confirm/alert/print/open y el portapapeles se sustituyen por espías: `window.__avisos`, `__abiertos`, `__copiado`, `__impreso`.
import { test as base, expect } from '@playwright/test'
import { deflateSync } from 'node:zlib'

// Errores de consola que no son bugs de la app (los solicita el navegador solo).
const RUIDO = [/favicon/i, /Failed to load resource.*(404|net::ERR)/i, /manifest/i]

export const test = base.extend({
  errores: [async ({ page }, use) => {
    const l = []
    page.on('pageerror', e => l.push(`pageerror: ${e.message}`))
    page.on('console', m => { if (m.type() === 'error' && !RUIDO.some(r => r.test(m.text()))) l.push(`console.error: ${m.text()}`) })
    await page.addInitScript(() => {
      window.__avisos = []
      window.__abiertos = []
      window.__copiado = null
      window.confirm = m => { window.__avisos.push(m); return window.__confirma !== false }
      window.alert = m => { window.__avisos.push(m) }
      window.print = () => { window.__impreso = (window.__impreso || 0) + 1 }
      window.open = u => { window.__abiertos.push(String(u)); return null }
      try { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.__copiado = t } }, configurable: true }) } catch {}
    })
    await use(l)
    expect(l, 'errores de consola / pageerror').toEqual([])
  }, { auto: true }],
})
export { expect }

// Entra a la app demo y espera a que cargue. Opcional: tema forzado en localStorage.
export async function abrirApp(page, { tema, ruta = '/?demo' } = {}) {
  if (tema) await page.addInitScript(t => { try { localStorage.setItem('capa3d_tema', t) } catch {} }, tema)
  await page.goto(ruta)
  await page.locator('main.contenido h1, main.login').first().waitFor()
}

export const esMovil = page => (page.viewportSize()?.width || 0) < 700

// Va a una vista por la navegación visible (móvil: barra inferior o iconos de cabecera; escritorio: lateral).
export async function irA(page, nombre) {
  const mov = (page.viewportSize()?.width || 0) <= 900
  if (nombre === 'Calendario') { await irA(page, 'Hoy'); await page.getByRole('tab', { name: 'Calendario de entregas' }).click(); await page.waitForTimeout(300); return }
  const arriba = ['Asistente', 'Clientes', 'Cotizar', 'Ajustes']
  let loc
  if (arriba.includes(nombre) && mov) loc = page.locator('.cabecera').getByRole('button', { name: nombre, exact: true })
  else loc = (mov ? page.locator('nav.inferior') : page.locator('aside.lateral nav')).getByRole('button', { name: nombre, exact: true })
  await loc.click({ timeout: 5000 })
  await page.waitForTimeout(350)
}

// Espera a que el modal/hoja deje de moverse (la animación de entrada) antes de medir.
export async function esperaEstable(page) {
  await page.evaluate(() => new Promise(res => {
    let ant = '', n = 0
    const t = () => {
      const r = [...document.querySelectorAll('.hoja, .combo-panel')].map(e => { const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map(Math.round).join() }).join('|')
      r === ant ? n++ : (n = 0, ant = r)
      n >= 6 ? res() : requestAnimationFrame(t)
    }
    requestAnimationFrame(t)
  }))
}

// Chequeo genérico de maquetación; devuelve la lista de problemas.
export async function revisaMaquetacion(page, { donde = '', raiz = 'body' } = {}) {
  await esperaEstable(page)
  const movil = (page.viewportSize()?.width || 0) < 700
  const r = await page.evaluate(({ movil, raiz }) => {
    const out = []
    const R = document.querySelector(raiz) || document.body
    const cortar = (s, n = 40) => (s || '').replace(/\s+/g, ' ').trim().slice(0, n)
    const nombre = e => {
      let s = e.tagName.toLowerCase()
      if (e.id) s += `#${e.id}`
      const c = typeof e.className === 'string' ? e.className.trim().split(/\s+/).filter(Boolean).slice(0, 3).join('.') : ''
      if (c) s += `.${c}`
      const t = cortar(e.getAttribute('aria-label') || e.textContent)
      return t ? `${s} «${t}»` : s
    }
    const cs = e => getComputedStyle(e)
    const visible = e => {
      for (let n = e; n && n !== document.documentElement; n = n.parentElement) {
        const s = cs(n)
        if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity === 0) return false
        if (n.hasAttribute('hidden') || n.getAttribute('aria-hidden') === 'true' && n.tagName !== 'svg') { if (n.hasAttribute('hidden')) return false }
      }
      const b = e.getBoundingClientRect()
      return b.width > 0 && b.height > 0
    }
    const tieneTexto = e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1)
    const scroller = e => /(auto|scroll)/.test(cs(e).overflowY)
    const scrollerX = e => /(auto|scroll)/.test(cs(e).overflowX)
    const enScrollX = e => { for (let n = e.parentElement; n && n !== document.body; n = n.parentElement) if (scrollerX(n)) return true; return false }
    const todos = [...R.querySelectorAll('*')].filter(e => !['SCRIPT', 'STYLE', 'PATH', 'CIRCLE', 'RECT', 'G', 'DEFS', 'LINE', 'TEXT', 'TSPAN', 'OPTION', 'DATALIST', 'CANVAS'].includes(e.tagName.toUpperCase()) && !(e instanceof SVGElement && e.tagName !== 'svg') && visible(e))

    // 1) Altura colapsada: caja con contenido que no cabe (la barra de estados a 6 px).
    for (const e of todos) {
      const s = cs(e), h = e.clientHeight
      if (!h || e.tagName === 'svg' || e.tagName === 'IMG' || e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' || e.tagName === 'SELECT') continue
      const clip = /(hidden|clip)/.test(s.overflowY)
      if (scroller(e)) continue
      const hijosFuera = [...e.children].filter(c => visible(c) && c.getBoundingClientRect().height > 0 && c.getBoundingClientRect().bottom - e.getBoundingClientRect().bottom > 6 && cs(c).position !== 'absolute' && cs(c).position !== 'fixed')
      const mucho = e.scrollHeight - h > Math.max(8, h * 0.5)
      if (h < 20 && mucho && (tieneTexto(e) || e.textContent.trim().length > 1) && !/progress|prog/.test(e.className + (e.getAttribute('role') || ''))) out.push(['altura-colapsada', nombre(e), `clientHeight=${h} scrollHeight=${e.scrollHeight}`])
      else if (clip && mucho && !s.webkitLineClamp && s.textOverflow !== 'ellipsis' && e.textContent.trim() && !/prog|carrete|anillo|muestra/.test(e.className)) out.push(['contenido-recortado-vertical', nombre(e), `clientHeight=${h} scrollHeight=${e.scrollHeight}`])
      else if (!clip && h < 14 && hijosFuera.length && tieneTexto(hijosFuera[0])) out.push(['hijos-fuera-de-caja', nombre(e), `alto=${h}`])
    }

    // 2) Texto recortado/desbordando horizontalmente.
    for (const e of todos) {
      const s = cs(e)
      if (!/(hidden|clip)/.test(s.overflowX) || scrollerX(e) || s.textOverflow === 'ellipsis' || e.tagName === 'svg' || e.tagName === 'INPUT') continue
      if (e.scrollWidth - e.clientWidth > 2 && e.textContent.trim() && !/prog|carrete|anillo|tablero|rollos/.test(e.className)) out.push(['texto-recortado-horizontal', nombre(e), `clientWidth=${e.clientWidth} scrollWidth=${e.scrollWidth}`])
    }
    for (const e of todos) {
      if (!tieneTexto(e) || e.children.length > 3) continue
      const p = e.parentElement, b = e.getBoundingClientRect(), pb = p.getBoundingClientRect(), ps = cs(p)
      if (ps.display === 'contents' || scrollerX(p) || cs(e).position === 'fixed' || cs(e).position === 'absolute') continue
      if (b.right > pb.right + 2 && /(hidden|clip)/.test(ps.overflowX) === false && cs(e).whiteSpace !== 'nowrap' ? false : b.right > pb.right + 2 && pb.width > 0 && !enScrollX(e) && ps.textOverflow !== 'ellipsis' && cs(e).textOverflow !== 'ellipsis' && b.left >= pb.left - 2) out.push(['texto-desborda-contenedor', nombre(e), `texto.right=${Math.round(b.right)} contenedor.right=${Math.round(pb.right)}`])
    }

    // 3) Viewport horizontal.
    const de = document.documentElement
    if (de.scrollWidth > innerWidth + 1) out.push(['scroll-horizontal-pagina', 'html', `scrollWidth=${de.scrollWidth} innerWidth=${innerWidth}`])
    for (const e of todos) {
      if (e.closest('.toast, .lateral') && false) continue
      const b = e.getBoundingClientRect(), s = cs(e)
      if (s.position === 'fixed' && e.closest('.velo')) continue
      if ((b.right > innerWidth + 2 || b.left < -2) && !enScrollX(e) && !e.closest('.velo, .tabs-est, .seg, .nav-scroll') && !(e instanceof SVGElement && e.tagName !== 'svg') && b.width < innerWidth * 3) out.push(['fuera-de-viewport-horizontal', nombre(e), `left=${Math.round(b.left)} right=${Math.round(b.right)} vw=${innerWidth}`])
    }

    // 4) Área táctil en móvil.
    if (movil) {
      for (const e of todos) {
        if (e.matches('.mc')) continue // celdas del mapa de calor: densidad decorativa, no controles
        if (!e.matches('button, a[href], [role=tab], [role=checkbox], select, input:not([type=hidden]):not([hidden]), summary, label.btn')) continue
        if (e.matches('input[type=checkbox], input[type=radio]') && (e.closest('label') || e.nextElementSibling)) { const l = e.closest('label'); if (l) { const b = l.getBoundingClientRect(); if (b.height >= 40) continue } }
        if (e.closest('a, p, li, td, small, dd') && e.matches('a.link, button.link, a:not(.btn)') && e.closest('p, small, dd')) continue
        const b = e.getBoundingClientRect()
        if (Math.min(b.width, b.height) < 39.5) out.push(['area-tactil-pequena', nombre(e), `${Math.round(b.width)}x${Math.round(b.height)}`])
      }
    }

    // 5) Popovers pegados a su campo.
    for (const p of R.ownerDocument.querySelectorAll('.combo-panel')) {
      if (!visible(p)) continue
      const campo = [...document.querySelectorAll('.combo-campo')].find(c => c.getAttribute('data-abierto') === '1') || [...document.querySelectorAll('.combo-campo')].find(c => c.querySelector('[aria-expanded=true]'))
      const pb = p.getBoundingClientRect()
      if (!campo) { out.push(['combo-sin-campo', nombre(p), '']); continue }
      const cb = campo.getBoundingClientRect(), ancla = (campo.querySelector('input, button.combo-btn') || campo).getBoundingClientRect()
      const gapV = pb.top >= ancla.bottom - 1 ? pb.top - ancla.bottom : ancla.top - pb.bottom
      const solapaH = Math.min(pb.right, cb.right) - Math.max(pb.left, cb.left)
      if (gapV > 14 || gapV < -4 || solapaH < Math.min(pb.width, cb.width) * 0.6) out.push(['combo-despegado', nombre(p), `gapV=${Math.round(gapV)} solapeH=${Math.round(solapaH)} panel=(${Math.round(pb.left)},${Math.round(pb.top)},${Math.round(pb.width)}x${Math.round(pb.height)}) campo=(${Math.round(ancla.left)},${Math.round(ancla.top)},${Math.round(ancla.width)}x${Math.round(ancla.height)})`])
      if (pb.left < -1 || pb.right > innerWidth + 1 || pb.top < -1 || pb.bottom > innerHeight + 1) out.push(['combo-fuera-de-pantalla', nombre(p), `l=${Math.round(pb.left)} r=${Math.round(pb.right)} t=${Math.round(pb.top)} b=${Math.round(pb.bottom)}`])
    }

    // 6) Contraste ilegible del texto.
    const rgba = c => { const m = c.match(/[\d.]+/g); if (!m) return null; const k = c.startsWith('color(') ? 255 : 1; return { r: +m[0] * k, g: +m[1] * k, b: +m[2] * k, a: m[3] == null ? 1 : +m[3] } } // color-mix() se resuelve como color(srgb 0-1 …)
    const lum = ({ r, g, b }) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b) }
    const fondo = e => {
      let acc = null
      for (let n = e; n; n = n.parentElement) {
        const s = cs(n)
        if (s.backgroundImage !== 'none') return null
        const c = rgba(s.backgroundColor)
        if (c && c.a > 0) { if (c.a >= 0.98 && !acc) return c; if (c.a >= 0.98) return { r: c.r * 1, g: c.g, b: c.b, a: 1 }; if (!acc) acc = c }
      }
      return rgba(cs(document.documentElement).backgroundColor)?.a > 0 ? rgba(cs(document.documentElement).backgroundColor) : { r: 255, g: 255, b: 255, a: 1 }
    }
    for (const e of todos) {
      if (!tieneTexto(e) || e.closest('[disabled], :disabled')) continue
      const fg = rgba(cs(e).color), bg = fondo(e)
      if (!fg || !bg || fg.a < 0.5) continue
      let op = 1; for (let n = e; n; n = n.parentElement) op *= +cs(n).opacity
      if (op < 0.6) continue
      const l1 = lum(fg), l2 = lum(bg), ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
      if (ratio < 1.6) out.push(['contraste-ilegible', nombre(e), `ratio=${ratio.toFixed(2)} color=${cs(e).color} fondo=rgb(${bg.r},${bg.g},${bg.b})`])
    }
    return out
  }, { movil, raiz })
  // quita duplicados
  const vistos = new Set()
  return r.filter(x => { const k = x.join('|'); if (vistos.has(k)) return false; vistos.add(k); return true }).map(x => `[${donde}] ${x[0]}: ${x[1]} (${x[2]})`)
}

// Aserta que no haya problemas de maquetación; acumula todos en un solo mensaje.
export async function sinProblemas(page, donde, opts = {}) {
  const p = await revisaMaquetacion(page, { donde, ...opts })
  expect(p, `Problemas de maquetación en ${donde}`).toEqual([])
}

export const dialogo = page => page.getByRole('dialog').last()
export const aviso = (page, re) => page.locator('.toast').filter({ hasText: re })
// Número en pesos mexicanos ("$1,234.50" o "$1,234") -> number
export const pesos = t => Number(String(t).replace(/[^0-9.\-]/g, ''))

export async function abrirPedido(page, texto) {
  while (await page.locator('.velo').count()) { await page.keyboard.press('Escape'); await page.waitForTimeout(250) }
  await irA(page, 'Tablero')
  if (esMovil(page)) {
    // en móvil el tablero muestra una columna; busca en la que lo contenga
    for (const e of ['Imprimiendo', 'Pendiente', 'Listo', 'Entregado']) {
      await page.locator('.tabs-est').getByRole('tab', { name: new RegExp(`^${e}`) }).click()
      if (await page.locator('.tarjeta', { hasText: texto }).count()) break
    }
  }
  await page.locator('.tarjeta', { hasText: texto }).first().click()
  await dialogo(page).waitFor()
  await esperaEstable(page)
}

export async function cerrarModal(page) {
  await dialogo(page).getByRole('button', { name: 'Cerrar' }).click()
  await page.locator('.velo').waitFor({ state: 'detached' })
}

// Lee el valor de un KPI por su rótulo.
export const kpi = async (page, rotulo) => pesos(await page.locator('.kpi', { has: page.locator('small', { hasText: new RegExp(`^${rotulo}$`) }) }).locator('b').first().innerText())

// PNG de prueba generado al vuelo (cuadro de color liso), sin archivos en el repo.
export function pngPrueba(w = 96, h = 96, [r, g, b] = [220, 86, 32]) {
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
  const crc = buf => { let c = 0xffffffff; for (const x of buf) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
  const trozo = (tipo, datos) => { const t = Buffer.from(tipo), l = Buffer.alloc(4), c = Buffer.alloc(4); l.writeUInt32BE(datos.length); c.writeUInt32BE(crc(Buffer.concat([t, datos]))); return Buffer.concat([l, t, datos, c]) }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2
  const fila = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: w }, () => [r, g, b]).flat())])
  const raw = Buffer.concat(Array.from({ length: h }, () => fila))
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), trozo('IHDR', ihdr), trozo('IDAT', deflateSync(raw)), trozo('IEND', Buffer.alloc(0))])
}

// Cuenta los .velo una vez terminadas las animaciones de entrada/salida (un modal que sale convive un instante con el que entra).
export async function contarVelos(page) {
  let ant = -1, n = 0
  for (let i = 0; i < 30 && n < 3; i++) { const c = await page.locator('.velo').count(); c === ant ? n++ : (n = 0, ant = c); await page.waitForTimeout(150) }
  return ant
}
