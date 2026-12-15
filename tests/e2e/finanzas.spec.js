import { test, expect, abrirApp, irA, dialogo, aviso, abrirPedido, cerrarModal, sinProblemas, kpi, pesos } from './helpers.js'
import fs from 'node:fs'
import XLSX from 'xlsx'

async function aFinanzas(page) { await abrirApp(page); await irA(page, 'Finanzas'); await page.locator('.kpi').first().waitFor() }

// Los KPI cuentan de 0 al valor (animación): espera a que se estabilicen.
async function kpis(page) {
  const leer = async () => ({ ingresos: await kpi(page, 'Ingresos'), cobrado: await kpi(page, 'Cobrado'), porCobrar: await kpi(page, 'Por cobrar'), costos: await kpi(page, 'Costos'), ganancia: await kpi(page, 'Ganancia por pieza') })
  let a = await leer()
  for (let i = 0; i < 20; i++) { await page.waitForTimeout(150); const b = await leer(); if (JSON.stringify(a) === JSON.stringify(b) && b.ingresos > 0) return b; a = b }
  return a
}

test.describe('finanzas', () => {
  test('KPIs coherentes: Ingresos − Por cobrar = Cobrado y Ganancia = Ingresos − Costos', async ({ page }) => {
    await aFinanzas(page)
    const k = await kpis(page)
    expect(k.ingresos).toBeGreaterThan(0)
    expect(Math.abs(k.ingresos - k.porCobrar - k.cobrado)).toBeLessThanOrEqual(1)
    expect(Math.abs(k.ingresos - k.costos - k.ganancia)).toBeLessThanOrEqual(1)
    await sinProblemas(page, 'Finanzas › Resumen')
  })

  test('KPIs se mueven bien con un abono y al condonar', async ({ page }) => {
    await aFinanzas(page)
    const a = await kpis(page)
    await irA(page, 'Tablero')
    await abrirPedido(page, 'Pedido 4 - Colegio')
    const p = dialogo(page).getByRole('region', { name: 'Pago' })
    await p.getByLabel('Monto del abono').fill('300')
    await p.getByRole('button', { name: 'Registrar abono' }).click()
    await expect(aviso(page, /Pago registrado/)).toBeVisible()
    await cerrarModal(page)
    await irA(page, 'Finanzas')
    const b = await kpis(page)
    expect(b.cobrado - a.cobrado).toBe(300)
    expect(a.porCobrar - b.porCobrar).toBe(300)
    expect(b.ingresos).toBe(a.ingresos)
    // condonar: baja ingresos y por cobrar por igual; cobrado no cambia
    await irA(page, 'Tablero')
    await abrirPedido(page, 'Pedido 1 - Valeria')
    await dialogo(page).getByRole('button', { name: /^Condonar/ }).click()
    await expect(aviso(page, /Deuda condonada/)).toBeVisible()
    await cerrarModal(page)
    await irA(page, 'Finanzas')
    const c = await kpis(page)
    expect(b.ingresos - c.ingresos).toBe(1200)
    expect(b.porCobrar - c.porCobrar).toBe(1200)
    expect(c.cobrado).toBe(b.cobrado)
    expect(Math.abs(c.ingresos - c.porCobrar - c.cobrado)).toBeLessThanOrEqual(1)
  })

  test('gráficas: la dona cambia de agrupación y el calendario de calor se ve', async ({ page }) => {
    await aFinanzas(page)
    await page.getByRole('tab', { name: 'Categoría' }).click()
    await expect(page.locator('.dona-leyenda li').first()).toBeVisible()
    await page.getByRole('tab', { name: 'Producto' }).click()
    await expect(page.locator('.dona-leyenda li').first()).toBeVisible()
    await expect(page.locator('.panel', { hasText: 'Más vendidos' })).toBeVisible()
    await sinProblemas(page, 'Finanzas con gráficas')
  })

  test('Gastos: registrar, editar y borrar un gasto', async ({ page }) => {
    await aFinanzas(page)
    await page.getByRole('tab', { name: 'Gastos' }).click()
    const f = page.getByRole('form', { name: 'Registrar gasto' })
    await f.getByLabel('Concepto').fill('Gasto QA')
    await f.getByLabel('Monto (MXN)').fill('123.5')
    await f.getByLabel('Categoría').selectOption('Luz')
    await f.getByRole('button', { name: 'Agregar' }).click()
    await expect(aviso(page, /Gasto/)).toBeVisible()
    const mov = page.locator('.panel', { hasText: 'Movimientos' })
    await expect(mov).toContainText('Gasto QA')
    await expect(mov).toContainText('$124')
    await mov.getByRole('button', { name: 'Editar Gasto QA' }).click()
    await f.getByLabel('Monto (MXN)').fill('200')
    await f.getByRole('button', { name: 'Guardar' }).click()
    await expect(mov).toContainText('$200')
    await mov.getByRole('button', { name: 'Borrar Gasto QA' }).click()
    await expect(mov).not.toContainText('Gasto QA')
  })

  test('Gastos a meses: mensualidad, avance y cuenta solo la cuota del mes', async ({ page }) => {
    await aFinanzas(page)
    await page.getByRole('tab', { name: 'Gastos' }).click()
    const f = page.getByRole('form', { name: 'Registrar gasto' })
    const antes = pesos(await page.locator('.gasto-kpis .kpi', { hasText: 'Pagas este mes' }).locator('b').innerText())
    await f.getByLabel('Concepto').fill('Compresor QA')
    await f.getByRole('combobox', { name: 'Pago', exact: true }).selectOption('6')
    await f.getByLabel('Monto total (MXN)').fill('600')
    await f.getByLabel('Categoría').selectOption('Equipo')
    await f.getByLabel('Tarjeta o forma de pago (opcional)').fill('Nu QA')
    await expect(f).toContainText('6 mensualidades de $100')
    await f.getByRole('button', { name: 'Agregar' }).click()
    await expect(aviso(page, /Gasto/)).toBeVisible()
    const msi = page.getByLabel('Compras a meses')
    const fila = msi.locator('li', { hasText: 'Compresor QA' })
    await expect(fila).toContainText('Nu QA')
    await expect(fila).toContainText('1 de 6')
    await expect(fila).toContainText('faltan $500')
    expect(pesos(await page.locator('.gasto-kpis .kpi', { hasText: 'Pagas este mes' }).locator('b').innerText())).toBe(antes + 100)
    const mov = page.locator('.panel', { hasText: 'Movimientos' })
    await expect(mov.locator('li', { hasText: 'Compresor QA' })).toContainText('mensualidad 1 de 6')
    await expect(mov.locator('li', { hasText: 'Compresor QA' })).toContainText('$100')
    await page.getByLabel('Periodo').selectOption('todo')
    await expect(mov.locator('li', { hasText: 'Compresor QA' })).toContainText('$600')
    await sinProblemas(page, 'Gastos a meses')
  })

  test('Gastos tiene su entrada en el menú lateral', async ({ page }) => {
    test.skip((page.viewportSize()?.width || 0) <= 900, 'solo escritorio; en celular está en Finanzas')
    await abrirApp(page)
    await irA(page, 'Gastos')
    await expect(page.getByRole('form', { name: 'Registrar gasto' })).toBeVisible()
    await expect(page.getByRole('tab', { name: 'Gastos' })).toHaveAttribute('aria-selected', 'true')
  })

  test('Exportar Excel descarga un .xlsx válido con sus hojas', async ({ page }, info) => {
    await aFinanzas(page)
    await page.getByRole('button', { name: 'Exportar' }).click()
    const d = dialogo(page)
    await expect(d).toHaveAccessibleName('Exportar a Excel')
    await sinProblemas(page, 'Modal exportar')
    const [dl] = await Promise.all([page.waitForEvent('download'), d.getByRole('button', { name: /^Descargar capa3d-.*\.xlsx$/ }).click()])
    expect(dl.suggestedFilename()).toMatch(/^capa3d-.+\.xlsx$/)
    const ruta = info.outputPath('export.xlsx')
    await dl.saveAs(ruta)
    const buf = fs.readFileSync(ruta)
    expect(buf.subarray(0, 2).toString()).toBe('PK')
    const wb = XLSX.read(buf)
    expect(wb.SheetNames).toEqual(expect.arrayContaining(['Pedidos', 'Pagos', 'Gastos', 'Resumen']))
    expect(XLSX.utils.sheet_to_json(wb.Sheets.Pedidos).length).toBeGreaterThan(0)
  })

  test('Exportar por año también descarga', async ({ page }) => {
    await aFinanzas(page)
    await page.getByRole('button', { name: 'Exportar' }).click()
    const d = dialogo(page)
    await d.getByRole('tab', { name: 'Por año' }).click()
    const [dl] = await Promise.all([page.waitForEvent('download'), d.getByRole('button', { name: /^Descargar capa3d-\d{4}\.xlsx$/ }).click()])
    expect(dl.suggestedFilename()).toMatch(/^capa3d-\d{4}\.xlsx$/)
  })
})
