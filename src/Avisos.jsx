import { useEffect, useState } from 'react'
import { api, DEMO } from './api'
import { VAPID_PUBLIC } from './config'
import { Icon } from './ui'
import './avisos.css'

const soporta = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
const esIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const instalada = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
const configurada = /^B[\w-]{60,}$/.test(VAPID_PUBLIC)
const llave = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)), c => c.charCodeAt(0))
const igual = (a, b) => !!a && a.byteLength === b.byteLength && new Uint8Array(a).every((x, i) => x === b[i])
const registro = async () => ('serviceWorker' in navigator ? navigator.serviceWorker.getRegistration() : null)
let demoActivo = false

const TEXTO = {
  activo: ['Activados en este dispositivo', 'ok'],
  inactivo: ['No activados en este dispositivo', ''],
  bloqueado: ['Bloqueados: permite las notificaciones de esta página en los ajustes del navegador', 'warn'],
  instalar: ['Primero instala la app en la pantalla de inicio', 'warn'],
  nosoporta: ['Este navegador no recibe avisos', 'warn'],
}

export default function Avisos({ clave, umbral, onAviso }) {
  const [estado, setEstado] = useState('cargando')
  const [busy, setBusy] = useState(false)
  const leer = async () => {
    if (DEMO) return setEstado(demoActivo ? 'activo' : 'inactivo')
    if (!soporta()) return setEstado(esIOS() && !instalada() ? 'instalar' : 'nosoporta')
    if (Notification.permission === 'denied') return setEstado('bloqueado')
    const sub = await (await registro())?.pushManager.getSubscription()
    setEstado(sub && Notification.permission === 'granted' ? 'activo' : 'inactivo')
    // Re-registra en la base por si se borró (y la mantiene entre las 20 más recientes).
    if (sub && clave) api.suscribirPush(clave, { ...sub.toJSON(), user_agent: navigator.userAgent }).catch(() => {})
  }
  useEffect(() => { leer() }, [])

  const activar = async () => {
    if (!DEMO && !configurada) return onAviso('Falta la clave pública VAPID en src/config.js')
    setBusy(true)
    try {
      if ((await Notification.requestPermission()) !== 'granted') { setEstado(Notification.permission === 'denied' ? 'bloqueado' : 'inactivo'); return onAviso('Sin permiso no se pueden mandar avisos') }
      if (DEMO) { demoActivo = true; setEstado('activo'); return onAviso('Avisos activados (demo: no se manda nada)') }
      const reg = await registro()
      if (!reg) return onAviso('Abre la app publicada para activar los avisos')
      const k = llave(VAPID_PUBLIC)
      let sub = await reg.pushManager.getSubscription()
      if (sub && !igual(sub.options?.applicationServerKey, k)) { await sub.unsubscribe(); sub = null }
      sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: k })
      await api.suscribirPush(clave, { ...sub.toJSON(), user_agent: navigator.userAgent })
      setEstado('activo'); onAviso('Avisos activados en este dispositivo')
    } catch (e) { onAviso(e.message || 'No se pudieron activar los avisos') } finally { setBusy(false) }
  }
  const desactivar = async () => {
    setBusy(true)
    try {
      if (DEMO) demoActivo = false
      else {
        const sub = await (await registro())?.pushManager.getSubscription()
        if (sub) { await api.quitarPush(clave, sub.endpoint).catch(() => {}); await sub.unsubscribe() }
      }
      setEstado('inactivo'); onAviso('Avisos desactivados en este dispositivo')
    } finally { setBusy(false) }
  }
  const probar = async () => {
    if (!('Notification' in window)) return onAviso('Este navegador no muestra notificaciones')
    if (Notification.permission !== 'granted' && (await Notification.requestPermission()) !== 'granted') return onAviso('Sin permiso no se puede mostrar el aviso')
    const op = { body: 'Así se verán tus avisos de placas, entregas y filamento.', icon: 'icon-192.png', badge: 'icon-192.png', tag: 'prueba', data: { vista: 'ajustes' } }
    const reg = await registro()
    try { reg ? await reg.showNotification('Prueba de Capa 3D', op) : new Notification('Prueba de Capa 3D', op); onAviso('Aviso de prueba enviado') } catch { onAviso('No se pudo mostrar el aviso') }
  }

  const [t, cls] = TEXTO[estado] || ['Revisando…', '']
  return (
    <div className="panel avisos">
      <div className="av-cab">
        <span className="av-ico"><Icon n="campana" s={22} /></span>
        <div><h3>Avisos</h3><p className={`av-estado ${cls}`} role="status">{t}</p></div>
      </div>
      <p className="sub">Te llegan al celular aunque la app esté cerrada: cuando una placa va a terminar (~10 min antes) y cuando termina, el día antes de cada entrega (a las 9 am) y cuando un rollo baja de {umbral} g. Se revisa cada 10 minutos, así que pueden llegar con unos minutos de diferencia.</p>
      {(esIOS() || !instalada()) && <p className="aviso av-ios"><b>En iPhone</b> (iOS 16.4 o más nuevo) primero instala la app: en Safari toca Compartir › «Agregar a inicio», ábrela desde el ícono y activa los avisos desde ahí.</p>}
      <div className="av-bot">
        {estado === 'activo'
          ? <button className="btn" disabled={busy} onClick={desactivar}>Desactivar en este dispositivo</button>
          : <button className="btn primario" disabled={busy || estado === 'cargando' || estado === 'nosoporta' || estado === 'instalar'} onClick={activar}><Icon n="campana" s={18} />{busy ? 'Activando…' : 'Activar avisos en este dispositivo'}</button>}
        <button className="btn" onClick={probar}>Probar aviso</button>
      </div>
    </div>
  )
}
