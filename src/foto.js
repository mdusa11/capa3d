const MAX = 480
const LIMITE = 190000

const cargar = file =>
  typeof createImageBitmap === 'function'
    ? createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => viaImg(file))
    : viaImg(file)

const viaImg = file =>
  new Promise((ok, mal) => {
    const url = URL.createObjectURL(file), img = new Image()
    img.onload = () => { URL.revokeObjectURL(url); ok(img) }
    img.onerror = () => { URL.revokeObjectURL(url); mal(new Error('No se pudo leer la imagen')) }
    img.src = url
  })

// Reduce a máx. 480 px por lado (o max) y devuelve un data URL WebP (~0.72) o JPEG de respaldo.
export async function reducirFoto(file, max = MAX, limite = LIMITE) {
  if (!file || !/^image\//.test(file.type)) throw new Error('Elige una imagen')
  const img = await cargar(file)
  const w0 = img.width, h0 = img.height
  if (!w0 || !h0) throw new Error('Imagen vacía')
  let esc = Math.min(1, max / Math.max(w0, h0))
  for (let intento = 0; intento < 4; intento++) {
    const c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(w0 * esc)); c.height = Math.max(1, Math.round(h0 * esc))
    const g = c.getContext('2d')
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height)
    g.drawImage(img, 0, 0, c.width, c.height)
    let q = 0.72
    for (let k = 0; k < 3; k++, q -= 0.15) {
      let d = c.toDataURL('image/webp', q)
      if (!d.startsWith('data:image/webp')) d = c.toDataURL('image/jpeg', q)
      if (d.length <= limite) { img.close?.(); return d }
    }
    esc *= 0.8
  }
  throw new Error('La foto es demasiado pesada')
}
