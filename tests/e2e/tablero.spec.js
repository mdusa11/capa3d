import { test, expect, abrirApp, irA, dialogo, abrirPedido, sinProblemas, cerrarModal } from './helpers.js'

const ancho = page => page.viewportSize().width
const columna = (page, e) => page.locator('.col', { has: page.locator('.col-cab', { hasText: e }) })

test.describe('tablero', () => {
  test('cambia el estado de un pedido (botones en móvil/tablet, arrastre en escritorio)', async ({ page }) => {
    await abrirApp(page)
    await irA(page, 'Tablero')
    if (ancho(page) >= 1000) {
      const tarjeta = columna(page, 'Pendiente').locator('.tarjeta', { hasText: 'Pedido 5 - Sofi' })
      await expect(tarjeta).toBeVisible()
      await tarjeta.dragTo(columna(page, 'Imprimiendo'))
      await expect(columna(page, 'Imprimiendo').locator('.tarjeta', { hasText: 'Pedido 5 - Sofi' })).toBeVisible()
      await expect(columna(page, 'Pendiente').locator('.tarjeta', { hasText: 'Pedido 5 - Sofi' })).toHaveCount(0)
      // y de regreso a Listo, con el contador de la columna actualizado
      const antes = Number(await columna(page, 'Listo').locator('.col-cab b').innerText())
      await columna(page, 'Imprimiendo').locator('.tarjeta', { hasText: 'Pedido 5 - Sofi' }).dragTo(columna(page, 'Listo'))
      await expect(columna(page, 'Listo').locator('.col-cab b')).toHaveText(String(antes + 1))
    } else if (ancho(page) >= 700) {
      const t = columna(page, 'Pendiente').locator('.tarjeta', { hasText: 'Pedido 5 - Sofi' })
      await t.getByRole('button', { name: 'Pasar a Imprimiendo' }).click()
      await expect(columna(page, 'Imprimiendo').locator('.tarjeta', { hasText: 'Pedido 5 - Sofi' })).toBeVisible()
      await columna(page, 'Imprimiendo').locator('.tarjeta', { hasText: 'Pedido 5 - Sofi' }).getByRole('button', { name: 'Regresar a Pendiente' }).click()
      await expect(columna(page, 'Pendiente').locator('.tarjeta', { hasText: 'Pedido 5 - Sofi' })).toBeVisible()
    } else {
      const tab = n => page.locator('.tabs-est').getByRole('tab', { name: new RegExp(`^${n}`) })
      await tab('Pendiente').click()
      const tarjeta = page.locator('.tarjeta', { hasText: 'Pedido 5 - Sofi' })
      await expect(tarjeta).toBeVisible()
      const antes = Number(await tab('Imprimiendo').locator('b').innerText())
      await tarjeta.getByRole('button', { name: 'Pasar a Imprimiendo' }).click()
      await expect(page.locator('.tarjeta', { hasText: 'Pedido 5 - Sofi' })).toHaveCount(0)
      await expect(tab('Imprimiendo').locator('b')).toHaveText(String(antes + 1))
      await tab('Imprimiendo').click()
      const t2 = page.locator('.tarjeta', { hasText: 'Pedido 5 - Sofi' })
      await expect(t2).toBeVisible()
      await t2.getByRole('button', { name: 'Regresar a Pendiente' }).click()
      await tab('Pendiente').click()
      await expect(page.locator('.tarjeta', { hasText: 'Pedido 5 - Sofi' })).toBeVisible()
    }
  })

  test('cada pestaña/columna del tablero se ve bien', async ({ page }) => {
    await abrirApp(page)
    await irA(page, 'Tablero')
    if (ancho(page) < 700) {
      for (const e of ['Pendiente', 'Imprimiendo', 'Listo', 'Entregado', 'Cancelado']) {
        await page.locator('.tabs-est').getByRole('tab', { name: new RegExp(`^${e}`) }).click()
        await sinProblemas(page, `Tablero › ${e}`)
      }
    } else {
      if (ancho(page) >= 1000) await page.getByLabel('Ver cancelados').check()
      await sinProblemas(page, 'Tablero con cancelados')
    }
  })

  test('avance por renglón en el detalle (más y menos)', async ({ page }) => {
    await abrirApp(page)
    await abrirPedido(page, 'Pedido 4 - Colegio')
    const d = dialogo(page)
    const paso = d.getByLabel('Avance de Oso')
    await expect(paso).toContainText('0/2')
    const resumen = d.locator('.t-prog small')
    const antes = (await resumen.innerText()).match(/(\d+)\/(\d+)/)
    await paso.getByRole('button', { name: 'Más' }).click()
    await expect(paso).toContainText('1/2')
    await paso.getByRole('button', { name: 'Más' }).click()
    await expect(paso).toContainText('2/2')
    await expect(paso.getByRole('button', { name: 'Más' })).toBeDisabled()
    await expect(resumen).toHaveText(`${Number(antes[1]) + 2}/${antes[2]} piezas`)
    await paso.getByRole('button', { name: 'Menos' }).click()
    await expect(paso).toContainText('1/2')
    await expect(resumen).toHaveText(`${Number(antes[1]) + 1}/${antes[2]} piezas`)
    // el avance se refleja en la tarjeta del tablero
    await cerrarModal(page)
    await expect(page.locator('.tarjeta', { hasText: 'Pedido 4 - Colegio' }).first()).toContainText(`${Number(antes[1]) + 1}/${antes[2]} piezas`)
  })

  test('set con piezas: se marca pieza por pieza', async ({ page }) => {
    await abrirApp(page)
    await abrirPedido(page, 'Pedido 8 (personal)')
    const d = dialogo(page)
    const cuenta = d.getByLabel('Avance de Set Grinch mesa del 24')
    await expect(cuenta).toContainText('4/7')
    await expect(d.getByRole('checkbox', { name: 'Grinch: hecha' })).toBeVisible()
    await d.getByRole('checkbox', { name: 'Sillón: pendiente' }).click()
    await expect(d.getByRole('checkbox', { name: 'Sillón: hecha' })).toHaveAttribute('aria-checked', 'true')
    await expect(cuenta).toContainText('5/7')
    await expect(d.locator('.t-prog small')).toHaveText('5/7 piezas')
    await d.getByRole('checkbox', { name: 'Sillón: hecha' }).click()
    await expect(cuenta).toContainText('4/7')
    // no hay botones +/- de renglón en un set: se avanza por piezas
    await expect(d.getByLabel('Avance de Set Grinch mesa del 24').getByRole('button')).toHaveCount(0)
    await sinProblemas(page, 'Detalle de set con piezas')
  })

  test('el detalle muestra la barra de estados con altura normal (regresión: se aplastaba a 6 px)', async ({ page }) => {
    await abrirApp(page)
    await abrirPedido(page, 'Pedido 8 (personal)')
    const caja = await dialogo(page).locator('.est-sel').boundingBox()
    expect(caja.height).toBeGreaterThanOrEqual(36)
    for (const b of await dialogo(page).locator('.est-sel button').all()) expect((await b.boundingBox()).height).toBeGreaterThanOrEqual(34)
    await dialogo(page).getByRole('tab', { name: 'Imprimiendo' }).click()
    await expect(dialogo(page).getByRole('tab', { name: 'Imprimiendo' })).toHaveAttribute('aria-selected', 'true')
  })
})
