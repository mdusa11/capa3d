// Importar placas laminadas de Bambu Studio (.3mf): lee Metadata/slice_info.config dentro del zip.
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const des = s => s.replace(/&(amp|lt|gt|quot|apos);/g, (_, k) => ENT[k])
const attrs = s => Object.fromEntries([...s.matchAll(/([\w-]+)\s*=\s*"([^"]*)"/g)].map(m => [m[1], des(m[2])]))

export const SIN_LAMINAR = 'Lamina la placa en Bambu Studio y vuelve a exportar (Exportar archivo de proyecto laminado)'

export function leerSliceInfo(xml) {
  return [...xml.matchAll(/<plate>([\s\S]*?)<\/plate>/g)].map(([, b], k) => {
    const md = Object.fromEntries([...b.matchAll(/<metadata\s([^>]*?)\/?>/g)].map(m => attrs(m[1])).filter(a => a.key).map(a => [a.key, a.value]))
    const filamentos = [...b.matchAll(/<filament\s([^>]*?)\/?>/g)].map(m => attrs(m[1]))
      .map(a => ({ id: +a.id, tipo: a.type || '', color: (a.color || '').slice(0, 7).toLowerCase(), g: +a.used_g || 0 }))
      .filter(f => f.g > 0)
    return { indice: +md.index || k + 1, segundos: +md.prediction || 0, gramos: +md.weight || filamentos.reduce((s, f) => s + f.g, 0), filamentos }
  })
}

export async function leer3mf(buf, archivo) {
  const { unzipSync } = await import('fflate')
  let z
  try { z = unzipSync(new Uint8Array(buf), { filter: f => f.name === 'Metadata/slice_info.config' }) } catch { throw new Error('No parece un archivo .3mf válido') }
  const si = z['Metadata/slice_info.config']
  const placas = si ? leerSliceInfo(new TextDecoder().decode(si)).filter(p => p.segundos > 0 || p.gramos > 0) : []
  if (!placas.length) throw new Error(SIN_LAMINAR)
  const base = archivo.replace(/(\.gcode)?\.3mf$/i, '')
  return placas.map(p => ({ ...p, nombre: placas.length > 1 ? `${base}_placa${p.indice}` : base, minutos: p.segundos ? Math.max(1, Math.round(p.segundos / 60)) : 0 }))
}

const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) || 0)
// Distancia «redmean»: barata y más cercana a la percepción que la euclidiana simple.
export function distancia(a, b) {
  const [r1, g1, b1] = rgb(a), [r2, g2, b2] = rgb(b), r = (r1 + r2) / 2
  return Math.sqrt((2 + r / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - r) / 256) * (b1 - b2) ** 2)
}
const tipoDe = s => String(s || '').toUpperCase().replace(/[^A-Z]+/g, ' ').trim().split(' ')[0]

// Por filamento: rollo activo del mismo tipo con el color más cercano (empate: el que está en el AMS).
export function asignarRollos(filamentos, rollos) {
  const act = rollos.filter(r => r.activo)
  const out = new Map()
  for (const f of filamentos) {
    const mismo = act.filter(r => tipoDe(r.material) === tipoDe(f.tipo))
    const pool = mismo.length ? mismo : act
    const r = pool.map(r => ({ r, d: distancia(f.color, r.hex) + (r.slot ? 0 : 0.5) })).sort((a, b) => a.d - b.d)[0]?.r
    const k = r?.id || `sin:${f.id}`
    const prev = out.get(k)
    out.set(k, { rollo: r || null, g: (prev?.g || 0) + f.g, filamentos: [...(prev?.filamentos || []), f], otroTipo: !!r && !mismo.length })
  }
  return [...out.values()].map(x => ({ ...x, g: Math.round(x.g * 100) / 100 }))
}
