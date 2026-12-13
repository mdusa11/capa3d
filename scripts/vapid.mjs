// Imprime un par VAPID nuevo. No lo guarda en ningún lado.
//   node scripts/vapid.mjs
// VAPID_PUBLIC  → secret de GitHub y src/config.js (VAPID_PUBLIC)
// VAPID_PRIVATE → solo secret de GitHub; nunca en el repo.
import webpush from 'web-push'

const { publicKey, privateKey } = webpush.generateVAPIDKeys()
console.log(`VAPID_PUBLIC=${publicKey}\nVAPID_PRIVATE=${privateKey}\nVAPID_SUBJECT=mailto:tu-correo@ejemplo.com`)
