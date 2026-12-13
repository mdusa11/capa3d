// Manda los avisos pendientes por Web Push. Lo corre .github/workflows/avisos.yml cada 10 min.
// Secrets: CAPA3D_CLAVE, VAPID_PUBLIC, VAPID_PRIVATE, VAPID_SUBJECT (mailto: o https:).
import webpush from 'web-push'
import { SUPABASE_URL, SUPABASE_KEY } from '../src/config.js'

const { CAPA3D_CLAVE, VAPID_PUBLIC, VAPID_PRIVATE, VAPID_SUBJECT } = process.env
const URL_ = process.env.CAPA3D_SUPABASE_URL || SUPABASE_URL
const KEY = process.env.CAPA3D_SUPABASE_KEY || SUPABASE_KEY

const faltan = Object.entries({ CAPA3D_CLAVE, VAPID_PUBLIC, VAPID_PRIVATE, VAPID_SUBJECT }).filter(([, v]) => !v).map(([k]) => k)
if (faltan.length) {
  // Sin secrets no se falla: así el cron no manda correos de error antes de configurarlo.
  console.log(`Avisos sin configurar (faltan ${faltan.join(', ')}). Nada que hacer.`)
  process.exit(0)
}

async function rpc(fn, args) {
  const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_clave: CAPA3D_CLAVE, ...args }),
    signal: AbortSignal.timeout(20000),
  })
  if (!r.ok) throw new Error(`${fn}: HTTP ${r.status} ${(await r.text()).slice(0, 200)}`)
  const d = await r.json()
  if (d?.error) throw new Error(`${fn}: ${d.error}`)
  return d
}

webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE)

const { avisos, subs } = await rpc('capa3d_avisos_pendientes', {})
console.log(`${avisos.length} avisos pendientes, ${subs.length} dispositivos`)
if (!avisos.length) process.exit(0)
// Sin dispositivos no se marcan: el primero que se suscriba recibe lo que siga vigente.
if (!subs.length) process.exit(0)

const muertas = new Set(), enviados = []
let fallas = 0
for (const a of avisos) {
  const carga = JSON.stringify({ titulo: a.titulo, cuerpo: a.cuerpo, vista: a.vista, tag: a.clave })
  let ok = 0
  for (const s of subs) {
    if (muertas.has(s.endpoint)) continue
    try {
      await webpush.sendNotification(s, carga, { TTL: a.ttl ?? 3600, urgency: a.tipo === 'placa' ? 'high' : 'normal', timeout: 15000 })
      ok++
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) muertas.add(s.endpoint)
      else { fallas++; console.error(`Falló ${a.clave} → ${new URL(s.endpoint).host}: ${e.statusCode || ''} ${e.body || e.message}`) }
    }
  }
  if (ok) enviados.push(a.clave)
  console.log(`${ok ? 'Enviado' : 'Sin entregar'}: ${a.titulo} (${ok}/${subs.length})`)
}

for (const ep of muertas) await rpc('capa3d_push_quitar', { p_endpoint: ep })
if (muertas.size) console.log(`${muertas.size} suscripciones vencidas borradas`)
if (enviados.length) await rpc('capa3d_marcar_aviso', { p_claves: enviados })
// Si nada llegó por fallas del servicio de push, el job queda en rojo para enterarse; se reintenta en 10 min.
if (fallas && !enviados.length) process.exit(1)
