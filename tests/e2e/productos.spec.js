import { test, expect, abrirApp, irA, dialogo, aviso, esperaEstable, sinProblemas, pngPrueba } from './helpers.js'

async function aProductos(page) { await abrirApp(page); await irA(page, 'Productos') }
const nuevo = async page => { await page.getByRole('button', { name: 'Nuevo producto' }).first().click(); await dialogo(page).waitFor(); await esperaEstable(page) }
const interruptor = d => d.locator('label.switch', { hasText: 'Mostrar en catálogo' })
const tarjeta = (page, nombre) => page.locator('button.prod', { hasText: nombre })

test.describe('productos', () => {
  test('crear con foto subida, costo y ganancia calculados, plantilla de piezas y catálogo público', async ({ page }) => {
    await aProductos(page)
    const antes = await page.locator('button.prod').count()
    await nuevo(page)
    const d = dialogo(page)
    await expect(d).toHaveAccessibleName('Nuevo producto')
    await d.getByLabel('Nombre', { exact: true }).fill('Producto QA con foto')
    await d.getByLabel('Precio de venta (MXN)').fill('200')
    await d.getByLabel('Filamento (gramos)').fill('100')
    await d.getByLabel('Impresión (horas)').fill('2')
    await d.getByLabel('Otros costos (MXN)').fill('10')
    // costo = 100 g × 350/1000 + 2 h × 12 + 10 = 69; ganancia 131; margen 66 %
    await expect(d.locator('.calculo')).toContainText('$69')
    await expect(d.locator('.calculo')).toContainText('$131')
    await expect(d.locator('.calculo')).toContainText('66%')

    // foto subida desde un archivo generado
    await d.locator('input[type=file]:not([capture])').setInputFiles({ name: 'prueba.png', mimeType: 'image/png', buffer: pngPrueba() })
    await expect(d.locator('img.foto-prev')).toBeVisible()
    await expect(d.locator('img.foto-prev')).toHaveAttribute('src', /^data:image\//)

    // plantilla de piezas
    await d.getByRole('button', { name: 'Agregar pieza' }).click()
    await d.getByLabel('Nombre de la pieza').first().fill('Cabeza')
    await d.getByRole('button', { name: 'Otra pieza' }).click()
    await d.getByLabel('Nombre de la pieza').nth(1).fill('Cuerpo')
    await d.getByLabel('Cantidad por unidad').nth(1).fill('2')

    // catálogo público
    const sw = d.getByRole('switch', { name: 'Mostrar en catálogo' })
    await expect(sw).not.toBeChecked()
    // el input invisible debe quedar dentro de su etiqueta (si no, intercepta toques de otros controles)
    const [ci, cl] = [await sw.boundingBox(), await interruptor(d).boundingBox()]
    expect(ci.x).toBeGreaterThanOrEqual(cl.x - 1); expect(ci.y).toBeGreaterThanOrEqual(cl.y - 1)
    expect(ci.x + ci.width).toBeLessThanOrEqual(cl.x + cl.width + 1); expect(ci.y + ci.height).toBeLessThanOrEqual(cl.y + cl.height + 1)
    await interruptor(d).click()
    await expect(sw).toBeChecked()
    await d.getByLabel('Categoría').fill('Llaveros')
    await d.getByLabel('Descripción pública').fill('Producto de prueba')
    await expect(d.getByText('Agrega una foto')).toHaveCount(0)
    await sinProblemas(page, 'Formulario de producto lleno')
    await d.getByRole('button', { name: 'Guardar' }).click()
    await expect(aviso(page, /Producto guardado/)).toBeVisible()
    await expect(page.locator('button.prod')).toHaveCount(antes + 1)
    const t = tarjeta(page, 'Producto QA con foto')
    await expect(t).toContainText('En catálogo')
    await expect(t).toContainText('Set · 3 piezas')
    await expect(t).toContainText('66% margen')
    await expect(t.locator('img')).toHaveAttribute('src', /^data:image\//)
    await sinProblemas(page, 'Productos con el nuevo')
  })

  test('sin foto, el aviso del catálogo lo advierte', async ({ page }) => {
    await aProductos(page)
    await nuevo(page)
    const d = dialogo(page)
    await interruptor(d).click()
    await expect(d.getByText('Agrega una foto')).toBeVisible()
  })

  test('mostrar en catálogo en un producto existente y filtrar por publicados', async ({ page }) => {
    await aProductos(page)
    await page.getByRole('tab', { name: /^En catálogo/ }).click()
    const pub = await page.locator('button.prod').count()
    await page.getByRole('tab', { name: /^Sin publicar/ }).click()
    await expect(tarjeta(page, 'Jengibre')).toHaveCount(1)
    await tarjeta(page, 'Jengibre').click()
    await interruptor(dialogo(page)).click()
    await dialogo(page).getByRole('button', { name: 'Guardar' }).click()
    await expect(aviso(page, /Producto guardado/)).toBeVisible()
    await page.getByRole('tab', { name: /^En catálogo/ }).click()
    await expect(page.locator('button.prod')).toHaveCount(pub + 1)
    await expect(tarjeta(page, 'Jengibre')).toContainText('En catálogo')
  })

  test('el producto con piezas copia su plantilla al renglón del pedido', async ({ page }) => {
    await abrirApp(page)
    await irA(page, 'Tablero')
    await page.getByRole('button', { name: 'Nuevo pedido' }).first().click()
    const d = dialogo(page)
    await esperaEstable(page)
    // el combo de cliente se abre solo (autoFocus): Esc lo cierra sin cerrar el modal
    if (await page.locator('.combo-panel').count()) { await page.keyboard.press('Escape'); await expect(page.locator('.combo-panel')).toHaveCount(0); await expect(d).toBeVisible() }
    await d.getByRole('button', { name: 'Producto del catálogo' }).click()
    await page.locator('.combo-panel [role=option]', { hasText: 'Set Grinch' }).click()
    await expect(d.locator('.reng-piezas')).toContainText('Piezas de este renglón (7)')
    await expect(d.getByLabel('Nombre de la pieza')).toHaveCount(7)
    await d.locator('input.n[aria-label="Cantidad"]').fill('2')
    await expect(d.locator('.reng-piezas')).toContainText('Piezas de este renglón (14)')
  })

  test('borrar un producto pide confirmar', async ({ page }) => {
    await aProductos(page)
    await tarjeta(page, 'Jengibre').click()
    await dialogo(page).getByRole('button', { name: 'Borrar' }).click()
    expect(await page.evaluate(() => window.__avisos.at(-1))).toMatch(/Borrar «Jengibre»/)
    await expect(aviso(page, /Producto borrado/)).toBeVisible()
    await expect(tarjeta(page, 'Jengibre')).toHaveCount(0)
  })

  test('la foto que no es imagen se rechaza con mensaje', async ({ page }) => {
    await aProductos(page)
    await nuevo(page)
    const d = dialogo(page)
    await d.locator('input[type=file]:not([capture])').setInputFiles({ name: 'nota.txt', mimeType: 'text/plain', buffer: Buffer.from('hola') })
    await expect(d.locator('.foto-campo small')).not.toHaveText('Se guarda reducida (máx. 480 px).')
    await expect(d.locator('img.foto-prev')).toHaveCount(0)
  })
  test('pegar una captura con Ctrl/⌘ V pone la foto del producto', async ({ page }) => {
    await aProductos(page)
    await nuevo(page)
    const d = dialogo(page)
    await d.getByLabel('Nombre', { exact: true }).focus()
    const b64 = pngPrueba().toString('base64')
    await page.evaluate(b64 => {
      const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0)), dt = new DataTransfer()
      dt.items.add(new File([bin], 'captura.png', { type: 'image/png' }))
      document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
    }, b64)
    await expect(d.locator('img.foto-prev')).toHaveAttribute('src', /^data:image\//)
    await expect(d).toContainText('Foto lista')
  })
})
