import { test, expect, abrirApp, irA, sinProblemas, esMovil } from './helpers.js'

const VISTAS = [
  ['Hoy', 'Hoy'], ['Calendario', 'Hoy'], ['Tablero', 'Tablero'], ['Cola', 'Cola'], ['Productos', 'Productos'],
  ['Finanzas', 'Finanzas'], ['Filamento', 'Filamento'], ['Clientes', 'Clientes'], ['Cotizar', 'Cotizador'], ['Ajustes', 'Ajustes'],
]

test.describe('navegación y maquetación de cada vista', () => {
  test('el demo entra sin login y muestra la insignia Demo', async ({ page }) => {
    await abrirApp(page)
    await expect(page.locator('.demo')).toHaveText('Demo')
    await expect(page.getByRole('heading', { name: 'Hoy', level: 1 })).toBeVisible()
    await sinProblemas(page, 'Hoy (inicio)')
  })

  for (const [vista, titulo] of VISTAS) {
    test(`vista ${vista}`, async ({ page }) => {
      await abrirApp(page)
      await irA(page, vista)
      await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible()
      await sinProblemas(page, vista)
    })
  }

  test('Entregas (vista de escritorio) y Finanzas › Gastos', async ({ page }) => {
    await abrirApp(page)
    if (!esMovil(page) && (page.viewportSize().width > 900)) {
      await irA(page, 'Entregas')
      await expect(page.getByRole('heading', { level: 1, name: 'Entregas' })).toBeVisible()
      await sinProblemas(page, 'Entregas')
    }
    await irA(page, 'Finanzas')
    await page.getByRole('tab', { name: 'Gastos' }).click()
    await expect(page.getByRole('form', { name: 'Registrar gasto' })).toBeVisible()
    await sinProblemas(page, 'Finanzas › Gastos')
  })

  test('la navegación marca la vista activa', async ({ page }) => {
    await abrirApp(page)
    await irA(page, 'Cola')
    const nav = esMovil(page) || page.viewportSize().width <= 900 ? page.locator('nav.inferior') : page.locator('aside.lateral nav')
    await expect(nav.locator('button.on')).toHaveText(/Cola/)
  })
})
