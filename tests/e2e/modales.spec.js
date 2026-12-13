import { test, expect, abrirApp, irA, dialogo, esperaEstable, sinProblemas, abrirPedido, contarVelos } from './helpers.js'

const nuevoPedido = async page => { await irA(page, 'Tablero'); await page.getByRole('button', { name: 'Nuevo pedido' }).first().click() }

// Cada modal/hoja de la app con la forma de abrirlo.
const MODALES = [
  ['Detalle de pedido', p => abrirPedido(p, 'Pedido 4 - Colegio')],
  ['Nuevo pedido', nuevoPedido],
  ['Editar pedido', async p => { await abrirPedido(p, 'Pedido 4 - Colegio'); await dialogo(p).getByRole('button', { name: 'Editar' }).click(); await p.waitForTimeout(350) }],
  ['Nueva placa', async p => { await irA(p, 'Cola'); await p.getByRole('button', { name: 'Nueva placa' }).first().click() }],
  ['Nuevo rollo', async p => { await irA(p, 'Filamento'); await p.getByRole('button', { name: 'Nuevo rollo' }).first().click() }],
  ['Pesé el rollo', async p => { await irA(p, 'Filamento'); await p.locator('article.rollo', { hasText: 'Café' }).getByRole('button', { name: 'Pesé el rollo' }).click() }],
  ['Nuevo producto', async p => { await irA(p, 'Productos'); await p.getByRole('button', { name: 'Nuevo producto' }).first().click() }],
  ['Ficha de cliente', async p => { await irA(p, 'Clientes'); await p.locator('.cli-lista li button').first().click() }],
  ['Nuevo cliente', async p => { await irA(p, 'Clientes'); await p.getByRole('button', { name: 'Nuevo cliente' }).first().click() }],
  ['Exportar a Excel', async p => { await irA(p, 'Finanzas'); await p.getByRole('button', { name: 'Exportar' }).click() }],
  ['Etiquetas', async p => { await irA(p, 'Tablero'); await p.getByRole('button', { name: 'Etiquetas de pedidos listos' }).click() }],
  ['¿Ya te pagó?', async p => { await abrirPedido(p, 'Pedido 7 (personal)'); await dialogo(p).getByRole('tab', { name: 'Entregado' }).click(); await p.getByRole('dialog', { name: '¿Ya te pagó?' }).waitFor() }],
]

test.describe('modales y hojas', () => {
  for (const [nombre, abrir] of MODALES) {
    const vuelve = nombre === 'Editar pedido' ? 1 : 0 // al cerrar el formulario de edición se regresa al detalle del pedido
    test.describe(nombre, () => {
      test('se ve bien, y se cierra con X, con Esc y con click fuera', async ({ page }) => {
        await abrirApp(page)
        await abrir(page)
        await esperaEstable(page)
        await expect(dialogo(page)).toBeVisible()
        await sinProblemas(page, nombre)
        const abre = async () => { await abrirApp(page); await abrir(page); await esperaEstable(page) }
        // X
        const antes = await contarVelos(page)
        await dialogo(page).getByRole('button', { name: 'Cerrar' }).first().click()
        await expect(page.locator('.velo')).toHaveCount(antes - 1 + vuelve)
        // Esc. Si hay un combo abierto (el de cliente se abre solo al enfocar), el primer Esc cierra solo el combo.
        await abre()
        const velos = await contarVelos(page)
        for (let i = 0; i < 3 && (await page.locator('.velo').count()) === velos; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(350) }
        await expect(page.locator('.velo')).toHaveCount(velos - 1 + vuelve)
        // click en el velo, fuera de la hoja (solo cierra el modal de encima)
        await abre()
        await page.locator('.velo').last().click({ position: { x: 4, y: 4 } })
        await expect(page.locator('.velo')).toHaveCount(velos - 1 + vuelve)
        // la página de atrás vuelve a ser usable (no queda el scroll bloqueado) cuando ya no hay modales
        if (velos === 1 && !vuelve) expect(await page.evaluate(() => document.body.style.overflow)).toBe('')
      })

      test('la hoja cabe en la pantalla y su contenido hace scroll por dentro', async ({ page }) => {
        await abrirApp(page)
        await abrir(page)
        await esperaEstable(page)
        const d = dialogo(page)
        const hoja = await d.boundingBox(), vp = page.viewportSize()
        expect(hoja.y).toBeGreaterThanOrEqual(-1)
        expect(hoja.y + hoja.height).toBeLessThanOrEqual(vp.height + 1)
        expect(hoja.x).toBeGreaterThanOrEqual(-1)
        expect(hoja.x + hoja.width).toBeLessThanOrEqual(vp.width + 1)
        const cuerpo = d.locator('.hoja-cuerpo')
        if (await cuerpo.count() === 0) return // el catálogo público no usa esta clase (cubierto en publicas)
        const { sh, ch, oy } = await cuerpo.evaluate(e => ({ sh: e.scrollHeight, ch: e.clientHeight, oy: getComputedStyle(e).overflowY }))
        expect(oy).toBe('auto')
        if (sh > ch + 2) {
          await cuerpo.evaluate(e => { e.scrollTop = e.scrollHeight })
          expect(await cuerpo.evaluate(e => e.scrollTop)).toBeGreaterThan(0)
          // la cabecera con el título y la X sigue a la vista
          await expect(d.getByRole('button', { name: 'Cerrar' }).first()).toBeInViewport()
        }
        // el scroll de la página de atrás queda bloqueado mientras hay modal
        expect(await page.evaluate(() => document.body.style.overflow)).toBe('hidden')
      })
    })
  }

  test('footer pegado abajo en móvil: Guardar siempre a la vista aunque el formulario sea largo', async ({ page }) => {
    await abrirApp(page)
    await nuevoPedido(page)
    const d = dialogo(page)
    await esperaEstable(page)
    for (let i = 0; i < 6; i++) await d.getByRole('button', { name: 'Agregar renglón' }).click()
    const cuerpo = d.locator('.hoja-cuerpo')
    expect(await cuerpo.evaluate(e => e.scrollHeight > e.clientHeight)).toBe(true)
    await cuerpo.evaluate(e => { e.scrollTop = 0 })
    const guardar = d.getByRole('button', { name: 'Guardar' })
    if (page.viewportSize().width < 560) await expect(guardar).toBeInViewport({ ratio: 1 }) // pie sticky en pantallas angostas
    await guardar.scrollIntoViewIfNeeded()
    await expect(guardar).toBeInViewport({ ratio: 1 })
    const [h, g] = [await d.boundingBox(), await guardar.boundingBox()]
    expect(g.y + g.height).toBeLessThanOrEqual(h.y + h.height + 1)
    await sinProblemas(page, 'Nuevo pedido largo')
  })

  test('el detalle de un pedido largo conserva sus acciones (Borrar / Etiqueta / Editar) visibles en móvil', async ({ page }) => {
    await abrirApp(page)
    await abrirPedido(page, 'Pedido 4 - Colegio')
    const d = dialogo(page)
    const editar = d.getByRole('button', { name: 'Editar' })
    if (page.viewportSize().width < 560) await expect(editar).toBeInViewport({ ratio: 1 })
    await editar.scrollIntoViewIfNeeded()
    await expect(editar).toBeInViewport({ ratio: 1 })
  })

  test('dos modales apilados: Esc cierra solo el de arriba (Filamento › gasto)', async ({ page }) => {
    await abrirApp(page)
    await irA(page, 'Filamento')
    await page.locator('article.rollo', { hasText: 'Rojo' }).getByRole('button', { name: 'Rollo nuevo' }).click()
    await expect(page.getByRole('dialog', { name: '¿Registrar como gasto?' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('.velo')).toHaveCount(0)
  })
})
