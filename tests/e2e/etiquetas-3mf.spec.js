import { test, expect, abrirApp, irA, dialogo, esperaEstable, sinProblemas, abrirPedido } from './helpers.js'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const fx = n => path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', n)

test.describe('etiquetas', () => {
  test('desde el tablero: etiquetas de los pedidos listos con QR real', async ({ page }) => {
    await abrirApp(page)
    await irA(page, 'Tablero')
    await page.getByRole('button', { name: 'Etiquetas de pedidos listos' }).click()
    const d = dialogo(page)
    await esperaEstable(page)
    await expect(d).toHaveAccessibleName(/^Etiquetas · \d+ pedidos listos$/)
    const qr = d.locator('svg.et-qr').first()
    await expect(qr).toBeVisible()
    await expect(qr).toHaveAttribute('aria-label', /seguimiento\.html\?demo&t=demo-/)
    expect((await qr.locator('path').first().getAttribute('d')).length).toBeGreaterThan(200) // el QR dibuja módulos
    const caja = await qr.boundingBox()
    expect(caja.width).toBeGreaterThan(60); expect(Math.abs(caja.width - caja.height)).toBeLessThan(2)
    await expect(d.getByRole('button', { name: 'Imprimir' })).toBeEnabled()
    await sinProblemas(page, 'Etiquetas 100×60')
    await d.getByRole('tab', { name: /A4/ }).click()
    await expect(d.getByRole('tab', { name: /A4/ })).toHaveAttribute('aria-selected', 'true')
    await expect(d.locator('svg.et-qr').first()).toBeVisible()
    await sinProblemas(page, 'Etiquetas A4')
    await d.getByRole('button', { name: 'Imprimir' }).click()
    expect(await page.evaluate(() => window.__impreso)).toBe(1)
    await d.getByRole('button', { name: 'Cerrar', exact: true }).first().click()
    await expect(page.locator('.velo')).toHaveCount(0)
  })

  test('desde el detalle de un pedido', async ({ page }) => {
    await abrirApp(page)
    await abrirPedido(page, 'Pedido 2 - Marco')
    await dialogo(page).getByRole('button', { name: 'Etiqueta' }).click()
    const d = dialogo(page)
    await expect(d).toHaveAccessibleName('Etiqueta · Pedido 2 - Marco y Lety')
    await expect(d.locator('svg.et-qr')).toHaveCount(1)
    await expect(d.locator('.et-cliente')).toContainText('Marco y Lety')
  })
})

test.describe('importar .3mf', () => {
  async function abrirPlaca(page) {
    await abrirApp(page)
    await irA(page, 'Cola')
    await page.getByRole('button', { name: 'Nueva placa' }).first().click()
    await esperaEstable(page)
    return dialogo(page)
  }

  test('una placa laminada llena nombre, tiempo, gramos y rollos', async ({ page }) => {
    const d = await abrirPlaca(page)
    await d.locator('input[type=file][accept=".3mf"]').setInputFiles(fx('laminado.3mf'))
    await expect(d.getByLabel('Nombre / archivo')).toHaveValue('laminado')
    await expect(d.getByLabel('Horas')).toHaveValue('2')
    await expect(d.getByLabel('Minutos')).toHaveValue('15')
    await expect(d.getByLabel('Gramos', { exact: true })).toHaveValue('52.4')
    await expect(d.locator('.imp3mf .aviso')).toContainText('Importado: 2 h 15 min')
    // rojo -> PLA Rojo, blanco -> PLA Blanco, con sus gramos
    await expect(d.getByLabel('Rollo', { exact: true })).toHaveCount(2)
    await expect(d.getByLabel('Gramos de este rollo').first()).toHaveValue('31.4')
    await expect(d.getByLabel('Gramos de este rollo').nth(1)).toHaveValue('21')
    await expect(d.getByLabel('Rollo', { exact: true }).first().locator('option:checked')).toContainText('Rojo')
    await expect(d.getByLabel('Rollo', { exact: true }).nth(1).locator('option:checked')).toContainText('Blanco')
    await expect(d.getByLabel('Colores y slots del AMS')).toHaveValue(/rojo A2 \+ blanco A3/)
    await sinProblemas(page, 'Placa con .3mf importado')
  })

  test('un archivo con dos placas pide elegir cuál', async ({ page }) => {
    const d = await abrirPlaca(page)
    await d.locator('input[type=file][accept=".3mf"]').setInputFiles(fx('dos-placas.3mf'))
    const g = d.getByRole('group', { name: 'Elige la placa' })
    await expect(g).toContainText('2 placas')
    await sinProblemas(page, 'Elegir placa del .3mf')
    await g.getByRole('button', { name: /^Placa 2/ }).click()
    await expect(d.getByLabel('Nombre / archivo')).toHaveValue('dos-placas_placa2')
    await expect(d.getByLabel('Horas')).toHaveValue('1')
    await expect(d.getByLabel('Minutos')).toHaveValue('30')
    await expect(d.getByLabel('Gramos', { exact: true })).toHaveValue('35')
    await expect(g).toHaveCount(0)
  })

  test('un proyecto sin laminar muestra el error y no llena nada', async ({ page }) => {
    const d = await abrirPlaca(page)
    await d.locator('input[type=file][accept=".3mf"]').setInputFiles(fx('sin-laminar.3mf'))
    await expect(d.locator('.imp3mf [role=alert]')).toContainText('Lamina la placa en Bambu Studio')
    await expect(d.getByLabel('Nombre / archivo')).toHaveValue('')
  })

  test('un archivo que no es .3mf muestra el error', async ({ page }) => {
    const d = await abrirPlaca(page)
    await d.locator('input[type=file][accept=".3mf"]').setInputFiles({ name: 'roto.3mf', mimeType: 'application/octet-stream', buffer: Buffer.from('esto no es un zip') })
    await expect(d.locator('.imp3mf [role=alert]')).toContainText('No parece un archivo .3mf válido')
  })

  test('importar y guardar crea la placa en la cola', async ({ page }) => {
    const d = await abrirPlaca(page)
    await d.locator('input[type=file][accept=".3mf"]').setInputFiles(fx('laminado.3mf'))
    await expect(d.getByLabel('Nombre / archivo')).toHaveValue('laminado')
    await d.getByRole('button', { name: 'Guardar' }).click()
    await expect(page.locator('article.placa', { has: page.getByRole('heading', { name: 'laminado', exact: true }) })).toBeVisible()
  })
})
