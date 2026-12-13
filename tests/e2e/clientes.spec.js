import { test, expect, abrirApp, irA, dialogo, aviso, esperaEstable, sinProblemas } from './helpers.js'

async function aClientes(page) { await abrirApp(page); await irA(page, 'Clientes') }
const fila = (page, n) => page.locator('.cli-lista li', { hasText: n })

test.describe('clientes', () => {
  test('lista, búsqueda por nombre y por teléfono, y orden', async ({ page }) => {
    await aClientes(page)
    const buscar = page.getByLabel('Buscar cliente')
    const todos = await page.locator('.cli-lista li button').count()
    expect(todos).toBeGreaterThanOrEqual(8)
    await buscar.fill('valeria')
    await expect(fila(page, 'Valeria')).toBeVisible()
    await expect(fila(page, 'Nora')).toHaveCount(0)
    await buscar.fill('0166')
    await expect(fila(page, 'Nora')).toBeVisible()
    await buscar.fill('zzzz')
    await expect(page.locator('.cli-lista li button')).toHaveCount(0)
    await buscar.fill('')
    for (const t of await page.getByRole('tablist', { name: 'Ordenar' }).getByRole('tab').all()) await t.click()
    await sinProblemas(page, 'Lista de clientes')
  })

  test('ficha: números, botones de WhatsApp con URL correcta (sin abrirlos) e historial', async ({ page }) => {
    await aClientes(page)
    await fila(page, 'Valeria').locator('button').click()
    const d = dialogo(page)
    await esperaEstable(page)
    await expect(d).toHaveAccessibleName('Valeria')
    await expect(d.locator('.cli-num')).toContainText('Te debe')
    await expect(d.locator('.cli-num div', { hasText: /^Te debe/ }).locator('dd')).toHaveText('$1,500') // pedidos 1 (1,200) y 6 (300)
    const wa = d.getByRole('region', { name: 'Mensajes de WhatsApp' }).locator('a.btn')
    expect(await wa.count()).toBeGreaterThanOrEqual(2)
    for (const a of await wa.all()) {
      const href = await a.getAttribute('href')
      expect(href).toMatch(/^https:\/\/wa\.me\/5233555501(11)\?text=.+/) // 10 dígitos -> antepone 52
      expect(await a.getAttribute('target')).toBe('_blank')
      expect(await a.getAttribute('rel')).toContain('noopener')
      expect(decodeURIComponent(href.split('?text=')[1])).toContain('Valeria')
    }
    // el mensaje de cobro menciona la deuda
    const textos = await Promise.all((await wa.all()).map(async a => decodeURIComponent((await a.getAttribute('href')).split('?text=')[1])))
    expect(textos.some(t => t.includes('1,500'))).toBe(true)
    const hist = d.getByRole('region', { name: 'Historial de pedidos' })
    await expect(hist.locator('li button').first()).toBeVisible()
    await sinProblemas(page, 'Ficha de cliente')
    // un pedido del historial abre el detalle del pedido
    await hist.locator('li button').first().click()
    await expect(dialogo(page)).not.toHaveAccessibleName('Valeria')
  })

  test('cliente sin teléfono no muestra botones de WhatsApp', async ({ page }) => {
    await aClientes(page)
    await fila(page, 'Pastelería Canela').locator('button').click()
    const d = dialogo(page)
    await expect(d.getByText('Agrega su teléfono para mandarle mensajes armados')).toBeVisible()
    await expect(d.locator('.wa-bots a')).toHaveCount(0)
  })

  test('nuevo cliente, editar y borrar', async ({ page }) => {
    await aClientes(page)
    await page.getByRole('button', { name: 'Nuevo cliente' }).first().click()
    const d = dialogo(page)
    await expect(d).toHaveAccessibleName('Nuevo cliente')
    await d.getByLabel('Nombre').fill('Cliente Ficha QA')
    await d.getByLabel(/Teléfono/).fill('33 4444 5555')
    await d.getByRole('button', { name: 'Guardar' }).click()
    await expect(aviso(page, /Cliente guardado/)).toBeVisible()
    await fila(page, 'Cliente Ficha QA').locator('button').click()
    const f = dialogo(page)
    await expect(f.getByRole('button', { name: 'Guardar' })).toBeDisabled() // sin cambios
    await f.getByLabel('Notas').fill('Nota QA')
    await expect(f.getByRole('button', { name: 'Guardar' })).toBeEnabled()
    await f.getByRole('button', { name: 'Guardar' }).click()
    await expect(aviso(page, /Cliente guardado/)).toBeVisible()
    const href = await f.locator('.wa-bots a').first().getAttribute('href')
    expect(href).toMatch(/^https:\/\/wa\.me\/523344445555\?text=/)
    await f.getByRole('button', { name: 'Borrar' }).click()
    await expect(fila(page, 'Cliente Ficha QA')).toHaveCount(0)
  })
})
