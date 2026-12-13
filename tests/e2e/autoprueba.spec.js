import { test, expect, abrirApp, abrirPedido, dialogo, esperaEstable, revisaMaquetacion } from './helpers.js'

// Pruebas de las pruebas: el chequeo genérico debe cazar los dos bugs reales que originaron esta suite.
test.describe('el chequeo de maquetación detecta los bugs conocidos', () => {
  test('barra de estados aplastada a 6 px dentro del detalle', async ({ page }) => {
    await abrirApp(page)
    await abrirPedido(page, 'Pedido 4 - Colegio')
    expect(await revisaMaquetacion(page, { donde: 'base' })).toEqual([])
    await page.addStyleTag({ content: '.est-sel { height: 6px !important; min-height: 0 !important; overflow-y: hidden !important; }' })
    const p = await revisaMaquetacion(page, { donde: 'aplastada' })
    expect(p.join('\n')).toMatch(/altura-colapsada|contenido-recortado-vertical/)
  })

  test('combo de cliente despegado de su campo', async ({ page }) => {
    await abrirApp(page)
    await page.getByRole('button', { name: 'Nuevo pedido' }).first().click()
    await esperaEstable(page)
    await dialogo(page).getByRole('combobox', { name: 'Cliente' }).click()
    await expect(page.locator('.combo-panel')).toBeVisible()
    expect(await revisaMaquetacion(page, { donde: 'base' })).toEqual([])
    await page.addStyleTag({ content: '.combo-panel { margin-top: 160px !important; }' })
    const p = await revisaMaquetacion(page, { donde: 'despegado' })
    expect(p.join('\n')).toMatch(/combo-despegado/)
  })

  test('texto del mismo color que el fondo y desborde horizontal de la página', async ({ page }) => {
    await abrirApp(page)
    await page.waitForTimeout(500) // la vista entra con un fundido de 0.25 s: mientras dura, el chequeo ignora el texto (opacidad < 0.6) y el test era intermitente
    await page.addStyleTag({ content: 'h1 { color: var(--fondo) !important; } .contenido { min-width: 2000px; }' })
    const p = (await revisaMaquetacion(page, { donde: 'roto' })).join('\n')
    expect(p).toMatch(/contraste-ilegible/)
    expect(p).toMatch(/scroll-horizontal-pagina/)
  })

  test('botón táctil pequeño en móvil', async ({ page }) => {
    test.skip((page.viewportSize()?.width || 0) >= 700, 'solo aplica en móvil')
    await abrirApp(page)
    await page.addStyleTag({ content: '.cabecera .icono { width: 24px !important; height: 24px !important; min-height: 0 !important; }' })
    expect((await revisaMaquetacion(page, { donde: 'tactil' })).join('\n')).toMatch(/area-tactil-pequena/)
  })
})
