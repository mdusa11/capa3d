import { test, expect, abrirApp, irA, sinProblemas } from './helpers.js'

test.describe('asistente', () => {
  test('sugerencia, respuesta con lista y conversación guardada', async ({ page }) => {
    await abrirApp(page); await irA(page, 'Asistente')
    await expect(page.locator('main.contenido h1')).toHaveText('Asistente')
    await sinProblemas(page, 'Asistente vacío')
    await page.getByRole('button', { name: '¿Quién me debe y cuánto?' }).click()
    await expect(page.locator('.burbuja.yo')).toHaveText('¿Quién me debe y cuánto?')
    await expect(page.locator('.burbuja.ia li').first()).toBeVisible()
    await expect(page.locator('.burbuja.ia b').first()).toContainText('pedidos')
    await page.getByLabel('Pregunta').fill('¿Qué filamento uso para algo flexible?')
    await page.getByRole('button', { name: 'Enviar' }).click()
    await expect(page.locator('.burbuja.ia:not(.pensando)')).toHaveCount(2)
    await sinProblemas(page, 'Asistente con conversación')
    await page.reload(); await page.locator('main.contenido h1').first().waitFor()
    await irA(page, 'Asistente')
    await expect(page.locator('.burbuja')).toHaveCount(4)
    page.once('dialog', d => d.accept())
    await page.getByRole('button', { name: 'Nueva conversación' }).click()
    await expect(page.locator('.burbuja')).toHaveCount(0)
    await expect(page.getByRole('button', { name: '¿Quién me debe y cuánto?' })).toBeVisible()
  })

  test('al cerrar sesión se borra la conversación', async ({ page }) => {
    await abrirApp(page); await irA(page, 'Asistente')
    await page.getByRole('button', { name: '¿Quién me debe y cuánto?' }).click()
    await expect(page.locator('.burbuja.ia:not(.pensando)')).toHaveCount(1)
    await irA(page, 'Ajustes'); await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click(); await page.locator('main.login').waitFor()
    expect(await page.evaluate(() => [localStorage.getItem('capa3d_chat'), sessionStorage.getItem('capa3d_chat')])).toEqual([null, null])
  })

  test('si falla, avisa y deja la pregunta para reintentar', async ({ page }) => {
    await abrirApp(page); await irA(page, 'Asistente')
    await expect(page.getByRole('button', { name: 'Enviar' })).toBeDisabled()
    await page.getByLabel('Pregunta').fill('provoca un error')
    await page.getByRole('button', { name: 'Enviar' }).click()
    await expect(page.getByRole('alert')).toContainText('no pudo responder')
    await expect(page.getByLabel('Pregunta')).toHaveValue('provoca un error')
    await expect(page.locator('.burbuja')).toHaveCount(0)
  })
})
