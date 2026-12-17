import { test, expect, sinProblemas } from './helpers.js'

const wa = '5233555501' + '01'

test.describe('catalogo.html: landing', () => {
  test('secciones, navegación y preguntas', async ({ page }) => {
    await page.goto('/catalogo.html?demo'); await page.getByRole('heading', { level: 1 }).waitFor()
    for (const h of ['Catálogo', 'Cómo pedir', 'Trabajos entregados', '¿Tienes otra idea?', 'Preguntas frecuentes']) await expect(page.getByRole('heading', { level: 2, name: h })).toBeVisible()
    await expect(page.locator('.collage img')).toHaveCount(4)
    await page.getByRole('link', { name: 'Ver catálogo' }).click()
    await expect(page).toHaveURL(/#catalogo$/)
    await page.getByText('¿Cómo pago?').click()
    await expect(page.getByText('No se paga en esta página')).toBeVisible()
    expect(await page.getByRole('link', { name: 'Platícanos tu idea' }).getAttribute('href')).toContain(`https://wa.me/${wa}?text=`)
    await sinProblemas(page, 'Landing')
  })

  test('sin WhatsApp: el pedido se manda como solicitud con teléfono', async ({ page }) => {
    await page.goto('/catalogo.html?demo&sinwa'); await page.getByRole('heading', { level: 1 }).waitFor()
    await expect(page.locator('a[href*="wa.me"]')).toHaveCount(0)
    await page.locator('button.tarjeta', { hasText: 'Santa Claus' }).click()
    const amp = page.getByRole('dialog', { name: 'Santa Claus' })
    await expect(amp.getByRole('link', { name: /WhatsApp/ })).toHaveCount(0)
    await amp.getByRole('button', { name: 'Agregar al pedido' }).click()
    await page.locator('.barra-car').click()
    const d = page.getByRole('dialog', { name: 'Mi pedido' })
    await d.getByLabel('Tu nombre').fill('Ana')
    await d.getByRole('button', { name: 'Enviar solicitud' }).click()
    await expect(d.getByText(/Escribe un teléfono válido/)).toBeVisible()
    expect(await page.evaluate(() => window.__solicitudes)).toBeUndefined()
    await d.getByLabel('Tu teléfono').fill('33 5555 0188')
    await d.getByLabel(/Acepto que me contacten/).check()
    await sinProblemas(page, 'Carrito sin WhatsApp')
    await d.getByRole('button', { name: 'Enviar solicitud' }).click()
    await expect(d.getByText('Listo, recibimos tu solicitud')).toBeVisible()
    expect(await page.evaluate(() => window.__solicitudes)).toEqual([{ acepta: true, nombre: 'Ana', telefono: '33 5555 0188', renglones: [{ producto_id: 'd2', cantidad: 1, personalizacion: null }] }])
  })
})

test.describe('catalogo.html?demo', () => {
  test.beforeEach(async ({ page }) => { await page.goto('/catalogo.html?demo'); await page.getByRole('heading', { level: 1 }).waitFor() })

  test('carga con título, productos y se ve bien', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Regalos y detalles impresos en 3D, con tu nombre.')
    await expect(page.locator('button.tarjeta')).toHaveCount(8)
    await sinProblemas(page, 'Catálogo')
  })

  test('filtros por categoría y búsqueda sin acentos', async ({ page }) => {
    const tarjetas = page.locator('button.tarjeta')
    await page.getByRole('tab', { name: 'Llaveros' }).click()
    await expect(tarjetas).toHaveCount(2)
    await expect(page.getByRole('tab', { name: 'Llaveros' })).toHaveAttribute('aria-selected', 'true')
    await page.getByRole('tab', { name: 'Todo' }).click()
    await page.getByLabel('Buscar').fill('munecO')
    await expect(tarjetas).toHaveCount(1)
    await expect(tarjetas.first()).toContainText('Muñeco de nieve')
    await page.getByLabel('Buscar').fill('zzzz')
    await expect(page.getByText('No encontramos nada con esa búsqueda')).toBeVisible()
    await page.getByRole('button', { name: 'quita los filtros' }).click()
    await expect(tarjetas).toHaveCount(8)
    await sinProblemas(page, 'Catálogo filtrado')
  })

  test('precio: «Desde» y «Pregunta precio»', async ({ page }) => {
    await expect(page.locator('button.tarjeta', { hasText: 'Santa Claus' })).toContainText('Desde $140')
    await expect(page.locator('button.tarjeta', { hasText: 'Llavero NFC' })).toContainText('Pregunta precio')
  })

  test('producto ampliado: cantidad, nota y WhatsApp directo con URL correcta', async ({ page }) => {
    await page.locator('button.tarjeta', { hasText: 'Santa Claus' }).click()
    const d = page.getByRole('dialog', { name: 'Santa Claus' })
    await expect(d).toBeVisible()
    await sinProblemas(page, 'Producto ampliado')
    await d.getByLabel('Más').click(); await d.getByLabel('Más').click()
    await d.getByPlaceholder('Nombres, colores…').fill('Con gorro azul')
    const a = d.getByRole('link', { name: /Pedir por WhatsApp/ })
    const href = await a.getAttribute('href')
    expect(href.startsWith(`https://wa.me/${wa}?text=`)).toBe(true)
    expect(decodeURIComponent(href.split('?text=')[1])).toBe('Hola, me interesa: Santa Claus (Con gorro azul), cantidad 3.')
    await d.getByLabel('Menos').click()
    await expect(d.locator('.paso span')).toHaveText('2')
  })

  test('carrito: agregar, cambiar cantidad, mensaje, quitar y vaciar', async ({ page }) => {
    const abrir = async n => { await page.locator('button.tarjeta', { hasText: n }).click(); await page.getByRole('dialog', { name: n }).getByRole('button', { name: 'Agregar al pedido' }).click() }
    await abrir('Santa Claus')
    await expect(page.locator('.velo')).toHaveCount(0)
    await abrir('Llavero con nombre')
    await abrir('Santa Claus') // suma al mismo renglón
    const barra = page.locator('.barra-car')
    await expect(barra).toContainText('3')
    await sinProblemas(page, 'Catálogo con barra de carrito')
    await barra.click()
    const d = page.getByRole('dialog', { name: 'Mi pedido' })
    await expect(d.locator('.car-lista li')).toHaveCount(2)
    await expect(d.locator('h2')).toContainText('3 piezas')
    await d.getByLabel('Detalles de Llavero con nombre').fill('Ana')
    await d.getByLabel('Cantidad de Llavero con nombre').getByLabel('Más').click()
    const msj = await d.getByLabel('Vista previa del mensaje').innerText()
    expect(msj).toBe('Hola, quisiera pedir:\n• 2 × Santa Claus\n• 2 × Llavero con nombre (Ana)\n\n¿Me confirmas disponibilidad y tiempo de entrega? Gracias.')
    const href = await d.getByRole('link', { name: /Enviar pedido por WhatsApp/ }).getAttribute('href')
    expect(href).toBe(`https://wa.me/${wa}?text=${encodeURIComponent(msj)}`)
    await sinProblemas(page, 'Carrito abierto')
    await d.getByLabel('Quitar Santa Claus').click()
    await expect(d.locator('.car-lista li')).toHaveCount(1)
    await d.getByRole('button', { name: 'Vaciar' }).click()
    await expect(page.locator('.velo')).toHaveCount(0)
    await expect(page.locator('.barra-car')).toHaveCount(0)
  })

  test('el carrito se conserva al recargar', async ({ page }) => {
    await page.locator('button.tarjeta', { hasText: 'Reno' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Agregar al pedido' }).click()
    await page.reload()
    await page.getByRole('heading', { level: 1 }).waitFor()
    await expect(page.locator('.barra-car')).toContainText('1')
  })

  test('modales: Esc, click fuera y botón cerrar', async ({ page }) => {
    const t = page.locator('button.tarjeta').first()
    await t.click(); await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Escape'); await expect(page.locator('.velo')).toHaveCount(0)
    await t.click(); await page.locator('.velo').click({ position: { x: 4, y: 4 } }); await expect(page.locator('.velo')).toHaveCount(0)
    await t.click(); await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click(); await expect(page.locator('.velo')).toHaveCount(0)
  })

  test('galería de trabajos: visor con flechas y teclado', async ({ page }) => {
    const fotos = page.locator('.gal-grid li button')
    const n = await fotos.count()
    expect(n).toBeGreaterThan(1)
    await fotos.first().click()
    const d = page.getByRole('dialog', { name: 'Trabajos entregados' })
    await expect(d.locator('figcaption small')).toHaveText(`1 de ${n}`)
    await d.getByLabel('Siguiente').click()
    await expect(d.locator('figcaption small')).toHaveText(`2 de ${n}`)
    await page.keyboard.press('ArrowLeft')
    await expect(d.locator('figcaption small')).toHaveText(`1 de ${n}`)
    await sinProblemas(page, 'Visor de galería')
  })
})

test.describe('seguimiento.html?demo', () => {
  const ir = async (page, t) => { await page.goto(`/seguimiento.html?demo&t=${t}`); await page.getByRole('heading', { level: 1 }).waitFor() }

  test('pedido en proceso: línea de estados, avance, items y pago', async ({ page }) => {
    await ir(page, 'demo-1')
    await expect(page.getByRole('list', { name: 'Estado del pedido' }).locator('li[aria-current=step]')).toHaveCount(1)
    await expect(page.locator('.avance')).toContainText('12 de 15 piezas')
    await expect(page.locator('.prods li')).toHaveCount(5)
    await expect(page.locator('dl.pago')).toContainText('$1,800')
    await expect(page.locator('dl.pago .saldo dd')).toHaveText('$1,200')
    await sinProblemas(page, 'Seguimiento en proceso')
  })

  test('pedido liquidado muestra «Liquidado»', async ({ page }) => {
    await ir(page, 'demo-2')
    await expect(page.locator('dl.pago .saldo.ok dd')).toHaveText('Liquidado')
    await sinProblemas(page, 'Seguimiento liquidado')
  })

  test('pedido cancelado no muestra línea ni pago', async ({ page }) => {
    await ir(page, 'demo-11')
    await expect(page.getByRole('list', { name: 'Estado del pedido' })).toHaveCount(0)
    await expect(page.locator('dl.pago')).toHaveCount(0)
    await sinProblemas(page, 'Seguimiento cancelado')
  })

  test('el botón de WhatsApp lleva el link del seguimiento', async ({ page }) => {
    await ir(page, 'demo-5')
    const href = await page.getByRole('link', { name: /Escribirnos por WhatsApp/ }).getAttribute('href')
    expect(href.startsWith(`https://wa.me/${wa}?text=`)).toBe(true)
    expect(decodeURIComponent(href)).toContain('seguimiento.html?t=demo-5')
  })

  test('un token desconocido dice que no se encontró', async ({ page }) => {
    await page.goto('/seguimiento.html?demo&t=xyz')
    await expect(page.getByRole('heading', { name: 'No encontramos este pedido' })).toBeVisible()
    await sinProblemas(page, 'Seguimiento no encontrado')
  })
})
