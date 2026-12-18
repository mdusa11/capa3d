import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'

createRoot(document.getElementById('root')).render(<App />)

// PWA: solo el shell estático; el SW ignora Supabase y el catálogo público.
// Android/Chrome: se guarda el aviso de instalación para el botón «Instalar» de Ajustes.
addEventListener('beforeinstallprompt', e => { e.preventDefault(); window.__instalar = e; dispatchEvent(new Event('capa3d-instalable')) })
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}))
}
