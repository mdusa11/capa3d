// Service worker del panel: cachea solo el shell estático (misma origen). Las llamadas a Supabase son de otro origen
// y este SW no las toca. El catálogo público y el seguimiento (catalogo.html, seguimiento.html y sus archivos) tampoco pasan por la caché.
const VERSION = 'capa3d-v8'
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'logo.svg']
const EXCLUIDO = /\/(catalogo[^/]*|catalogo-og\.jpg|seguimiento[^/]*|sw\.js)$/

self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())) })
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url)
  if (r.method !== 'GET' || u.origin !== self.location.origin || EXCLUIDO.test(u.pathname)) return
  if (r.mode === 'navigate') {
    // Panel: red primero, caché si no hay conexión.
    e.respondWith(fetch(r).then(res => { const cp = res.clone(); caches.open(VERSION).then(c => c.put('index.html', cp)); return res }).catch(() => caches.match('index.html')))
    return
  }
  // Archivos con hash (assets/*) y el resto del shell: caché primero, y se llena sola.
  e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(VERSION).then(c => c.put(r, cp)) } return res })))
})
