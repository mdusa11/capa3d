import { defineConfig } from '@playwright/test'

// Salidas fuera del repo (se pueden cambiar con E2E_OUT).
const OUT = process.env.E2E_OUT || '/private/tmp/claude-501/-Users-manuelsanchez-StudioProjects-ketomx/afc394c5-8f98-45b8-b136-56c10a7fca12/scratchpad/capa3d/e2e'
const PUERTO = 4173
const base = { channel: 'chrome', baseURL: `http://localhost:${PUERTO}`, serviceWorkers: 'block', locale: 'es-MX', timezoneId: 'America/Mexico_City' }
const tam = { movil: { width: 390, height: 844 }, tablet: { width: 820, height: 1180 }, escritorio: { width: 1440, height: 900 } }
const proyectos = []
for (const [n, viewport] of Object.entries(tam))
  for (const esquema of ['light', 'dark'])
    proyectos.push({ name: `${n}-${esquema === 'light' ? 'claro' : 'oscuro'}`, use: { ...base, viewport, colorScheme: esquema, hasTouch: n === 'movil', isMobile: false } })

export default defineConfig({
  testDir: './tests/e2e',
  outputDir: `${OUT}/resultados`,
  reporter: [['list'], ['html', { outputFolder: `${OUT}/reporte`, open: 'never' }]],
  fullyParallel: true,
  workers: process.env.E2E_WORKERS ? +process.env.E2E_WORKERS : 4,
  retries: 0,
  timeout: 45000,
  expect: { timeout: 10000 },
  use: { screenshot: 'only-on-failure', trace: 'off' },
  projects: proyectos,
  webServer: { command: `npm run build && npx vite preview --port ${PUERTO} --strictPort`, url: `http://localhost:${PUERTO}/`, reuseExistingServer: !process.env.CI, timeout: 120000 },
})
