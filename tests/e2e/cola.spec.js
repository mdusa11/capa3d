import { test, expect, abrirApp, irA, dialogo, aviso, esperaEstable, sinProblemas, abrirPedido, kpi, cerrarModal } from './helpers.js'

const placa = (page, nombre) => page.locator('article.placa', { has: page.getByRole('heading', { name: nombre, exact: true }) })
const enCola = page => page.locator('.cola-lista article.placa')
const nombres = async page => enCola(page).locator('h3').allInnerTexts()

async function aCola(page) { await abrirApp(page); await irA(page, 'Cola') }

test.describe('cola de impresión', () => {
  test('nueva placa ligando una pieza de un set y un rollo', async ({ page }) => {
    await aCola(page)
    const antes = await kpi(page, 'En cola')
    await page.getByRole('button', { name: 'Nueva placa' }).first().click()
    const d = dialogo(page)
    await esperaEstable(page)
    await expect(d).toHaveAccessibleName('Nueva placa')
    await d.getByLabel('Nombre / archivo').fill('QA_placa_sillon')
    await d.getByLabel('Horas').fill('1')
    await d.getByLabel('Minutos').fill('30')
    await d.getByLabel('Gramos', { exact: true }).fill('40')
    await d.getByRole('button', { name: 'Agregar rollo' }).click()
    await expect(d.getByLabel('Rollo', { exact: true })).toBeVisible()
    await expect(d.getByLabel('Gramos de este rollo')).toHaveValue('40')
    // sets: se elige pieza por pieza
    const pz = d.locator('label.pick-pz', { hasText: 'Sillón' })
    await expect(pz).toBeVisible()
    await pz.locator('input[type=checkbox]').check()
    await sinProblemas(page, 'Formulario de placa lleno')
    await d.getByRole('button', { name: 'Guardar' }).click()
    await expect(aviso(page, /Placa guardada/)).toBeVisible()
    await expect(page.locator('.velo')).toHaveCount(0)
    const p = placa(page, 'QA_placa_sillon')
    await expect(p).toBeVisible()
    await expect(p.locator('.chip-ped')).toContainText(['Pedido 8 (personal)'])
    await expect(p.locator('.chip-ped')).toContainText(['Sillón'])
    await expect(p.locator('.chip-fil')).toContainText(['40 g'])
    await expect(p.locator('.p-meta')).toContainText('1 h 30 min')
    expect(await kpi(page, 'En cola')).toBe(antes + 1)
    // y la pieza queda ligada en el detalle del pedido
    await abrirPedido(page, 'Pedido 8 (personal)')
    await expect(dialogo(page).locator('.chip-placa', { hasText: 'QA_placa_sillon' })).toBeVisible()
  })

  test('la placa pide nombre y no guarda vacía', async ({ page }) => {
    await aCola(page)
    await page.getByRole('button', { name: 'Nueva placa' }).first().click()
    await dialogo(page).getByRole('button', { name: 'Guardar' }).click()
    await expect(dialogo(page)).toBeVisible()
    await expect(dialogo(page).getByLabel('Nombre / archivo')).toBeFocused()
  })

  test('«Imprimir ahora» pasa la placa a imprimiendo (pide confirmar si ya hay una)', async ({ page }) => {
    await aCola(page)
    await expect(page.locator('article.imp-ahora')).toHaveCount(1)
    await placa(page, 'A2_esferas_rojo_blanco').getByRole('button', { name: 'Imprimir ahora' }).click()
    expect(await page.evaluate(() => window.__avisos.at(-1))).toMatch(/Ya hay una placa imprimiendo/)
    await expect(page.locator('article.imp-ahora')).toHaveCount(2)
    await expect(page.locator('article.imp-ahora').filter({ hasText: 'A2_esferas_rojo_blanco' }).locator('.imp-pct b')).toBeVisible()
    await expect(enCola(page).filter({ hasText: 'A2_esferas_rojo_blanco' })).toHaveCount(0)
    await sinProblemas(page, 'Cola con dos placas imprimiendo')
  })

  test('si no confirmas, la placa sigue en cola', async ({ page }) => {
    await aCola(page)
    await page.evaluate(() => { window.__confirma = false })
    await placa(page, 'A2_esferas_rojo_blanco').getByRole('button', { name: 'Imprimir ahora' }).click()
    await expect(page.locator('article.imp-ahora')).toHaveCount(1)
    await expect(enCola(page).filter({ hasText: 'A2_esferas_rojo_blanco' })).toHaveCount(1)
  })

  test('«Terminó» avanza las piezas y descuenta el filamento', async ({ page }) => {
    await aCola(page)
    const hist0 = Number((await page.locator('.hist-cab h3 small').innerText()).replace(/\D/g, ''))
    await page.locator('article.imp-ahora').filter({ hasText: 'A1_renos_cafe' }).getByRole('button', { name: 'Terminó' }).click()
    await expect(aviso(page, /Placa terminada: avance y filamento descontados/)).toBeVisible()
    await expect(page.locator('article.imp-ahora')).toHaveCount(0)
    await expect(page.locator('.hist-cab h3 small')).toHaveText(`(${hist0 + 1})`)
    // las piezas avanzaron: Reno de Pedido 5 pasa de 0/1 a 1/1
    await abrirPedido(page, 'Pedido 5 - Sofi')
    const d = dialogo(page)
    await expect(d.getByLabel('Avance de Reno')).toContainText('1/1')
    await expect(d.locator('.chip-placa', { hasText: 'A1_renos_cafe' })).toContainText('Terminada')
    await cerrarModal(page)
    // el filamento bajó: Café tenía 640 g y la placa gastó 96 g
    await irA(page, 'Filamento')
    await expect(page.locator('article.rollo', { hasText: 'Café' }).first()).toContainText('544 g')
  })

  test('«Falló» manda la placa al historial sin descontar filamento ni piezas', async ({ page }) => {
    await aCola(page)
    await page.locator('article.imp-ahora').filter({ hasText: 'A1_renos_cafe' }).getByRole('button', { name: 'Falló' }).click()
    await expect(page.locator('article.imp-ahora')).toHaveCount(0)
    await page.locator('.hist-cab').click()
    const fila = page.locator('.hist-lista li', { hasText: 'A1_renos_cafe' })
    await expect(fila.locator('.badge')).toContainText('Falló')
    await irA(page, 'Filamento')
    await expect(page.locator('article.rollo', { hasText: 'Café' }).first()).toContainText('640 g')
  })

  test('reordenar con las flechas Subir y Bajar (visibles en móvil y tablet)', async ({ page }) => {
    await aCola(page)
    if (page.viewportSize().width >= 1000) { await expect(enCola(page).first().getByRole('button', { name: 'Subir' })).toBeHidden(); return } // en escritorio se reordena arrastrando
    const antes = await nombres(page)
    expect(antes.length).toBeGreaterThan(3)
    await expect(enCola(page).first().getByRole('button', { name: 'Subir' })).toBeDisabled()
    await expect(enCola(page).last().getByRole('button', { name: 'Bajar' })).toBeDisabled()
    await enCola(page).nth(0).getByRole('button', { name: 'Bajar' }).click()
    await expect.poll(() => nombres(page)).toEqual([antes[1], antes[0], ...antes.slice(2)])
    await enCola(page).nth(1).getByRole('button', { name: 'Subir' }).click()
    await expect.poll(() => nombres(page)).toEqual(antes)
  })

  test('reordenar arrastrando una placa sobre otra', async ({ page }) => {
    // Viewport alto: si Playwright tiene que hacer scroll durante el arrastre, el cursor queda sobre otra tarjeta y arrastra la equivocada.
    await page.setViewportSize({ width: page.viewportSize().width, height: 2600 })
    await aCola(page)
    const antes = await nombres(page)
    await enCola(page).nth(0).dragTo(enCola(page).nth(2))
    await expect.poll(() => nombres(page)).toEqual([antes[1], antes[2], antes[0], ...antes.slice(3)])
  })

  test('historial: se abre, lista las placas y «Volver a cola» revierte', async ({ page }) => {
    await aCola(page)
    const cab = page.locator('.hist-cab')
    await expect(cab).toHaveAttribute('aria-expanded', 'false')
    await cab.click()
    await expect(cab).toHaveAttribute('aria-expanded', 'true')
    const hist = page.locator('.hist-lista li')
    await expect(hist).toHaveCount(3)
    await sinProblemas(page, 'Historial abierto')
    const n0 = (await nombres(page)).length
    await hist.filter({ hasText: 'B3_rojo_primero' }).getByRole('button', { name: 'Volver a cola' }).click()
    await expect(hist).toHaveCount(2)
    expect((await nombres(page)).length).toBe(n0 + 1)
  })

  test('editar una placa terminada la deja bloqueada', async ({ page }) => {
    await aCola(page)
    await page.locator('.hist-cab').click()
    await page.locator('.hist-n', { hasText: 'B1_bolas_blancas' }).click()
    const d = dialogo(page)
    await expect(d).toHaveAccessibleName('Editar placa')
    await expect(d.getByText(/ya está terminada: el filamento ya se descontó/)).toBeVisible()
    await expect(d.locator('input[type=checkbox]').first()).toBeDisabled()
  })
})
