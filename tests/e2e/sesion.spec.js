import { test, expect, abrirApp, irA, sinProblemas } from './helpers.js'

const salir = async page => { await irA(page, 'Ajustes'); await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click(); await page.locator('main.login').waitFor() }
const store = page => page.evaluate(() => ({ ls: localStorage.getItem('capa3d_sesion'), ss: sessionStorage.getItem('capa3d_clave') }))

test.describe('sesión recordada y app instalable', () => {
  test('Ajustes explica cómo instalarla', async ({ page }) => {
    await abrirApp(page); await irA(page, 'Ajustes')
    const p = page.locator('.panel', { hasText: 'App en el celular' })
    await expect(p).toBeVisible()
    await expect(p.locator('.sub')).toContainText(/Agregar a|Instalar app/)
    await sinProblemas(page, 'Ajustes › App en el celular')
  })

  test('con «Recordar» guarda un pase del dispositivo, no la clave', async ({ page }) => {
    await abrirApp(page); await salir(page)
    const chk = page.getByLabel('Recordar en este dispositivo')
    await expect(chk).toBeChecked()
    await sinProblemas(page, 'Login')
    await page.getByLabel('Clave', { exact: true }).fill('mi-clave-secreta'); await page.getByRole('button', { name: 'Entrar' }).click()
    await page.locator('main.contenido h1').first().waitFor()
    expect(await store(page)).toEqual({ ls: 'dev.demo', ss: null })
    await irA(page, 'Ajustes')
    await salir(page)
    expect(await store(page)).toEqual({ ls: null, ss: null })
  })

  test('sin «Recordar» la clave vive solo en la pestaña', async ({ page }) => {
    await abrirApp(page); await salir(page)
    await page.getByLabel('Recordar en este dispositivo').uncheck()
    await page.getByLabel('Clave', { exact: true }).fill('otra'); await page.getByRole('button', { name: 'Entrar' }).click()
    await page.locator('main.contenido h1').first().waitFor()
    expect(await store(page)).toEqual({ ls: null, ss: 'otra' })
  })
})
