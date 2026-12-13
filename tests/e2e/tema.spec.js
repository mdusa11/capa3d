import { test, expect, abrirApp, irA, dialogo, esperaEstable, sinProblemas, abrirPedido } from './helpers.js'

// El tema forzado en localStorage (capa3d_tema) debe mandar sobre el del sistema, en ambos sentidos.
const OPUESTO = { light: 'dark', dark: 'light' }

test.describe('tema forzado distinto al del sistema', () => {
  test('el tema guardado manda sobre el del sistema y los fondos coinciden', async ({ page, colorScheme }) => {
    const forzado = OPUESTO[colorScheme]
    await abrirApp(page, { tema: forzado })
    await expect(page.locator('html')).toHaveAttribute('data-tema', forzado)
    const lum = async sel => page.locator(sel).evaluate(e => { const [r, g, b] = getComputedStyle(e).backgroundColor.match(/[\d.]+/g).map(Number); return 0.2126 * r + 0.7152 * g + 0.0722 * b })
    const fondo = await lum('body')
    if (forzado === 'dark') expect(fondo).toBeLessThan(90); else expect(fondo).toBeGreaterThan(160)
    // el texto principal contrasta con ese fondo (regresión: «Tema claro manual con sistema oscuro» dejaba texto del tema del sistema)
    const texto = await page.locator('h1').first().evaluate(e => { const [r, g, b] = getComputedStyle(e).color.match(/[\d.]+/g).map(Number); return 0.2126 * r + 0.7152 * g + 0.0722 * b })
    expect(Math.abs(texto - fondo)).toBeGreaterThan(110)
  })

  for (const vista of ['Hoy', 'Tablero', 'Cola', 'Productos', 'Finanzas', 'Filamento', 'Clientes', 'Cotizar', 'Ajustes']) {
    test(`vista ${vista} legible con tema forzado`, async ({ page, colorScheme }) => {
      await abrirApp(page, { tema: OPUESTO[colorScheme] })
      await irA(page, vista)
      await sinProblemas(page, `${vista} (tema ${OPUESTO[colorScheme]} sobre sistema ${colorScheme})`)
    })
  }

  test('modales legibles con tema forzado', async ({ page, colorScheme }) => {
    await abrirApp(page, { tema: OPUESTO[colorScheme] })
    await abrirPedido(page, 'Pedido 4 - Colegio')
    await sinProblemas(page, 'Detalle con tema forzado')
    await dialogo(page).getByRole('button', { name: 'Editar' }).click()
    await esperaEstable(page)
    await page.getByRole('combobox', { name: 'Cliente' }).click()
    await sinProblemas(page, 'Formulario + combo con tema forzado')
  })

  test('el selector de apariencia cambia y recuerda el tema', async ({ page }) => {
    await abrirApp(page)
    await irA(page, 'Ajustes')
    await page.getByRole('button', { name: 'Oscuro', exact: true }).click()
    await expect(page.locator('html')).toHaveAttribute('data-tema', 'dark')
    expect(await page.evaluate(() => localStorage.getItem('capa3d_tema'))).toBe('dark')
    await page.getByRole('button', { name: 'Claro', exact: true }).click()
    await expect(page.locator('html')).toHaveAttribute('data-tema', 'light')
    await page.reload()
    await page.locator('main.contenido h1').first().waitFor()
    await expect(page.locator('html')).toHaveAttribute('data-tema', 'light')
  })

  test('catálogo y seguimiento públicos siguen el esquema del sistema', async ({ page }) => {
    await page.goto('/catalogo.html?demo')
    await page.getByRole('heading', { level: 1 }).waitFor()
    await sinProblemas(page, 'Catálogo (sistema)')
    await page.goto('/seguimiento.html?demo&t=demo-1')
    await page.getByRole('heading', { level: 1 }).waitFor()
    await sinProblemas(page, 'Seguimiento (sistema)')
  })
})
