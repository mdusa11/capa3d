// Genera los .3mf sintéticos de las pruebas (zip con Metadata/slice_info.config como el de Bambu Studio).
// Uso: node tests/fixtures/crear-3mf.mjs
import { zipSync, strToU8 } from 'fflate'
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const aqui = dirname(fileURLToPath(import.meta.url))
const placa = (i, seg, g, fils) => `<plate><metadata key="index" value="${i}"/><metadata key="prediction" value="${seg}"/><metadata key="weight" value="${g}"/>${fils.map(([id, tipo, color, usado]) => `<filament id="${id}" tpu_used_g="0" type="${tipo}" color="${color}" used_m="1" used_g="${usado}"/>`).join('')}</plate>`
const zip = xml => zipSync({ '[Content_Types].xml': strToU8('<Types/>'), ...(xml ? { 'Metadata/slice_info.config': strToU8(`<?xml version="1.0"?><config>${xml}</config>`) } : {}) })

// Una placa laminada: 2 h 15 min, 52.4 g, rojo (PLA) y blanco (PLA).
writeFileSync(join(aqui, 'laminado.3mf'), zip(placa(1, 8100, 52.4, [[1, 'PLA', '#C12E1F', 31.4], [2, 'PLA', '#FFFFFF', 21]])))
// Dos placas: hay que elegir cuál se imprime.
writeFileSync(join(aqui, 'dos-placas.3mf'), zip(placa(1, 3600, 20, [[1, 'PLA', '#C12E1F', 20]]) + placa(2, 5400, 35, [[1, 'PLA', '#1A1A1A', 35]])))
// Sin laminar: no trae slice_info.
writeFileSync(join(aqui, 'sin-laminar.3mf'), zip(null))
