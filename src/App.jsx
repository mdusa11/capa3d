import { useCallback, useEffect, useRef, useState } from 'react'
import { api, DEMO } from './api'
import { conPrecios, estadoPago, hechasDePiezas, mxn, netoPedido } from './calc'
import { Icon, Marca, Modal, AnimatePresence, motion, MotionConfig } from './ui'
import { confeti, vibrar, Esqueleto } from './fx'
import Hoy from './Hoy'
import Login from './Login'
import Tablero from './Tablero'
import Entregas from './Entregas'
import Cola from './Cola'
import Productos from './Productos'
import Finanzas from './Finanzas'
import Filamento from './Filamento'
import Cotizador from './Cotizador'
import Ajustes from './Ajustes'
import Clientes from './Clientes'
import Asistente from './Asistente'
import { Sesion } from './ctx'
import { Detalle, Formulario } from './Pedido'
import Avisos from './Avisos'
import Etiquetas from './Etiquetas'
import { solicitudesNuevas } from './extras2'

const NAV = [['hoy', 'Hoy'], ['tablero', 'Tablero'], ['cola', 'Cola'], ['productos', 'Productos'], ['finanzas', 'Finanzas'], ['filamento', 'Filamento']]
const GAS = ['gastos', 'Gastos']
const ENT = ['entregas', 'Entregas']
const AJ = ['ajustes', 'Ajustes']
const COT = ['cotizar', 'Cotizar']
const CLI = ['clientes', 'Clientes']
const ASI = ['asistente', 'Asistente']
const VISTAS = new Set([...NAV, ENT, AJ, COT, CLI, GAS, ASI].map(([k]) => k))
// Sesión: con «Recordar» se guarda un pase del dispositivo (dev.…) en localStorage, nunca la clave; sin él, la clave vive solo en la pestaña.
const ss = {
  get: () => { try { return localStorage.getItem('capa3d_sesion') || sessionStorage.getItem('capa3d_clave') } catch { return null } },
  set: v => { try { localStorage.removeItem('capa3d_sesion'); sessionStorage.removeItem('capa3d_clave'); if (!v) { localStorage.removeItem('capa3d_chat'); sessionStorage.removeItem('capa3d_chat') } if (v) (v.startsWith('dev.') ? localStorage : sessionStorage).setItem(v.startsWith('dev.') ? 'capa3d_sesion' : 'capa3d_clave', v) } catch {} },
}
const nombreDispositivo = () => { const u = navigator.userAgent; return `${/iPhone|iPad/.test(u) ? 'iPhone/iPad' : /Android/.test(u) ? 'Android' : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : 'Navegador'}${matchMedia('(display-mode: standalone)').matches ? ' · app' : ''}` }
const ls = { get: () => { try { return localStorage.getItem('capa3d_tema') || 'auto' } catch { return 'auto' } }, set: v => { try { localStorage.setItem('capa3d_tema', v) } catch {} } }

export default function App() {
  const [clave, setClave] = useState(() => (DEMO ? 'demo' : ss.get()))
  const [datos, setDatos] = useState(null)
  const [error, setError] = useState('')
  // #vista abre esa vista (lo usan los avisos al tocarlos; en demo, cualquier hash).
  const [vista, setVista] = useState(() => { const h = location.hash.slice(1); return (DEMO || VISTAS.has(h)) && h ? h : 'hoy' })
  const [etiquetas, setEtiquetas] = useState(null)
  const [cotTab, setCotTab] = useState('nueva')
  useEffect(() => { if (vista !== 'cotizar') setCotTab('nueva') }, [vista])
  useEffect(() => {
    const f = e => { if (e.data?.tipo === 'vista' && VISTAS.has(e.data.vista)) { setDetalle(null); setVista(e.data.vista) } }
    navigator.serviceWorker?.addEventListener('message', f)
    return () => navigator.serviceWorker?.removeEventListener('message', f)
  }, [])
  const [detalle, setDetalle] = useState(null)
  const [foco, setFoco] = useState(null)
  const [pregunta, setPregunta] = useState(null)
  const [form, setForm] = useState(null)
  const [aviso, setAviso] = useState('')
  const [tema, setTema] = useState(ls.get)

  useEffect(() => {
    const r = document.documentElement
    tema === 'auto' ? delete r.dataset.tema : (r.dataset.tema = tema)
    ls.set(tema)
  }, [tema])
  useEffect(() => { if (aviso) { const t = setTimeout(() => setAviso(''), 3200); return () => clearTimeout(t) } }, [aviso])

  const salir = useCallback(() => { const k = ss.get(); if (k?.startsWith('dev.')) api.cerrarSesion(k).catch(() => {}); ss.set(null); setClave(null); setDatos(null) }, [])
  const completos = useRef(null)
  const cargar = useCallback(async c => {
    try {
      const d = conPrecios(await api.datos(c))
      const hoy = new Set(d.pedidos.flatMap(p => p.items).filter(i => i.piezas?.length && i.hechas >= i.cantidad).map(i => i.id))
      if (completos.current && [...hoy].some(id => !completos.current.has(id))) confeti()
      completos.current = hoy
      setDatos(d); setError('')
    } catch (e) { e.codigo === 'clave' ? salir() : setError(e.message) }
  }, [salir])
  useEffect(() => { if (clave) cargar(clave) }, [clave, cargar])

  const entrar = async (c, recordar) => {
    if (!(await api.login(c))) return false
    let k = c
    if (recordar) { try { k = (await api.crearSesion(c, nombreDispositivo())).token || c } catch { /* sin pase: queda solo en la pestaña */ } }
    ss.set(k); setClave(k); return true
  }
  const cerrarTodas = async () => {
    if (!confirm('¿Cerrar la sesión en todos los dispositivos? Tendrás que escribir la clave otra vez en cada uno.')) return
    try { await api.cerrarSesiones(clave) } catch (e) { if (e.codigo !== 'clave') { setAviso(e.message); return } }
    ss.set(null); setClave(null); setDatos(null)
  }
  const op = async (fn, ok) => {
    try { await fn(); await cargar(clave); ok && setAviso(ok); return true } catch (e) { e.codigo === 'clave' ? salir() : setAviso(e.message); return false }
  }
  const mover = (id, e) => {
    if (e === 'Listo' || e === 'Entregado') confeti()
    setDatos(d => ({ ...d, pedidos: d.pedidos.map(p => (p.id === id ? { ...p, estado: e } : p)) }))
    op(() => api.estadoPedido(clave, id, e))
  }
  const estado = (id, e) => {
    const p = datos.pedidos.find(x => x.id === id), ep = p && estadoPago(p)
    if (e === 'Entregado' && p.estado !== 'Entregado' && ep.deb > 0) setPregunta({ id, ped: p, deb: ep.deb, tot: ep.tot, neto: ep.neto })
    else mover(id, e)
  }
  const responder = async pago => {
    const q = pregunta; setPregunta(null)
    if (pago) { const ok = await op(() => api.registrarPago(clave, q.id, q.deb, 'Efectivo', null), 'Marcado como pagado'); ok && confeti() }
    mover(q.id, 'Entregado')
  }
  const pagar = async (id, monto) => {
    const p = datos.pedidos.find(x => x.id === id), antes = p ? netoPedido(p) - Number(p.pagado || 0) : 0
    const ok = await op(() => api.pago(clave, id, monto), 'Pago registrado')
    if (ok && p && antes > 0 && monto >= netoPedido(p)) confeti()
  }
  const condonar = (id, m) => op(() => api.condonar(clave, id, m), m ? 'Deuda condonada' : 'Condonación quitada')
  const abrir = (id, f = null) => { setFoco(f); setDetalle(id) }
  const avance = (itemId, h) => {
    vibrar()
    setDatos(d => ({ ...d, pedidos: d.pedidos.map(p => ({ ...p, items: p.items.map(i => (i.id === itemId ? { ...i, hechas: Math.max(0, Math.min(h, i.cantidad)) } : i)) })) }))
    op(() => api.avanceItem(clave, itemId, h))
  }

  const avancePieza = (id, h) => {
    vibrar()
    setDatos(d => ({ ...d, pedidos: d.pedidos.map(p => ({ ...p, items: p.items.map(i => {
      if (!i.piezas?.some(z => z.id === id)) return i
      const n = { ...i, piezas: i.piezas.map(z => (z.id === id ? { ...z, hechas: Math.max(0, Math.min(h, z.cantidad)) } : z)) }
      return { ...n, hechas: hechasDePiezas(n) }
    }) })) }))
    op(() => api.avancePieza(clave, id, h))
  }
  const errorOp = e => { e.codigo === 'clave' ? salir() : setAviso(e.message) }
  const guardarCot = async q => {
    try { const r = await api.guardarCotizacion(clave, q); await cargar(clave); setAviso('Cotización guardada'); return r.id } catch (e) { errorOp(e); return null }
  }
  const convertirCot = async (ped, cotId, solId) => {
    try {
      // Solicitud del catálogo: si el cliente aún no existe, se da de alta con su nombre y teléfono.
      if (solId && !ped.cliente_id && (ped.cliente !== 'Sin nombre' || ped.telefono)) ped = { ...ped, cliente_id: (await api.guardarCliente(clave, { nombre: ped.cliente === 'Sin nombre' ? ped.telefono : ped.cliente, telefono: ped.telefono })).id }
      await api.guardarPedido(clave, ped)
      if (cotId) await api.estadoCotizacion(clave, cotId, 'Aceptada')
      if (solId) await api.estadoSolicitud(clave, solId, 'Convertida')
      await cargar(clave); setAviso('Pedido creado desde la cotización'); setVista('tablero'); scrollTo({ top: 0 }); return true
    } catch (e) { errorOp(e); return false }
  }
  const duplicar = p => {
    setDetalle(null)
    setForm({ duplicado: true, cliente: p.cliente, cliente_id: p.cliente_id, telefono: p.telefono, estado: 'Pendiente', entrega: null, anticipo: 0, pagado: 0, notas: null,
      items: p.items.map(i => ({ producto_id: i.producto_id, producto: i.producto, cantidad: i.cantidad, personalizacion: i.personalizacion, precio_unitario: i.precio_unitario, hechas: 0,
        piezas: (i.piezas || []).map(z => ({ nombre: z.nombre, cantidad: z.cantidad, color: z.color, hechas: 0 })) })) })
  }
  const duplicarPlaca = p => op(() => api.guardarPlaca(clave, { nombre: p.nombre, colores: p.colores, minutos: p.minutos, gramos: p.gramos, notas: p.notas,
    items: p.items.map(({ item_id, pieza_id, cantidad }) => ({ item_id, pieza_id, cantidad })), filamentos: (p.filamentos || []).map(({ rollo_id, gramos }) => ({ rollo_id, gramos })) }), 'Placa duplicada: quedó al final de la cola')
  const crearProducto = async p => {
    try { const r = await api.guardarProducto(clave, p); await cargar(clave); setAviso('Producto agregado al catálogo'); return r.id } catch (e) { errorOp(e); return null }
  }
  const estadoPlaca = async (id, e) => { await op(() => api.estadoPlaca(clave, id, e), e === 'Terminada' ? 'Placa terminada: avance y filamento descontados' : null) }
  const ordenPlacas = ids => {
    setDatos(d => ({ ...d, placas: d.placas.map(p => (ids.includes(p.id) ? { ...p, orden: ids.indexOf(p.id) + 1 } : p)) }))
    op(() => api.ordenPlacas(clave, ids))
  }

  if (!clave) return <Login onEntrar={entrar} />
  const nSol = solicitudesNuevas(datos || {}).length
  const sesion = { clave, op, aviso: setAviso, recargar: () => cargar(clave) }
  const ped = datos && detalle ? datos.pedidos.find(p => p.id === detalle) : null

  return (
    <MotionConfig reducedMotion="user">
    <Sesion.Provider value={sesion}>
    <div className="app">
      <aside className="lateral">
        <div className="logo"><Marca s={30} /><span>capa <em>3D</em></span></div>
        <nav>{[NAV[0], ASI, COT, NAV[1], NAV[2], ENT, ...NAV.slice(3, 5), GAS, ...NAV.slice(5), CLI, AJ].map(([k, t]) => <button key={k} className={vista === k ? 'on' : ''} onClick={() => setVista(k)} aria-description={k === 'cotizar' && nSol > 0 ? `${nSol} solicitudes nuevas` : undefined}><Icon n={k} />{t}{k === 'cotizar' && nSol > 0 && <em className="cuenta" aria-hidden="true">{nSol}</em>}</button>)}</nav>
        <button className="tema" onClick={() => setTema(t => (document.documentElement.dataset.tema === 'dark' || (!document.documentElement.dataset.tema && matchMedia('(prefers-color-scheme: dark)').matches) ? 'light' : 'dark'))}><Icon n="luna" />Cambiar tema</button>
      </aside>
      <header className="cabecera"><div className="logo"><Marca s={26} /><span>capa <em>3D</em></span></div><div className="cab-der">{DEMO && <span className="demo">Demo</span>}<button className={`icono cab-aj${vista === 'asistente' ? ' on' : ''}`} onClick={() => setVista('asistente')} aria-label="Asistente" aria-current={vista === 'asistente' ? 'page' : undefined}><Icon n="asistente" s={22} /></button><button className={`icono cab-aj${vista === 'clientes' ? ' on' : ''}`} onClick={() => setVista('clientes')} aria-label="Clientes" aria-current={vista === 'clientes' ? 'page' : undefined}><Icon n="clientes" s={22} /></button><button className={`icono cab-aj${vista === 'cotizar' ? ' on' : ''}`} onClick={() => setVista('cotizar')} aria-label="Cotizar" aria-description={nSol > 0 ? `${nSol} solicitudes nuevas` : undefined} aria-current={vista === 'cotizar' ? 'page' : undefined}><Icon n="cotizar" s={22} />{nSol > 0 && <em className="cuenta cuenta-ico" aria-hidden="true">{nSol}</em>}</button><button className={`icono cab-aj${vista === 'ajustes' ? ' on' : ''}`} onClick={() => setVista('ajustes')} aria-label="Ajustes" aria-current={vista === 'ajustes' ? 'page' : undefined}><Icon n="ajustes" s={22} /></button></div></header>
      <main className="contenido">
        {error && <p className="aviso err" role="alert">{error} <button className="btn" onClick={() => cargar(clave)}>Reintentar</button></p>}
        {!datos ? <Esqueleto /> : (
          <motion.div key={vista} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
            {vista === 'hoy' && <Hoy datos={datos} onAbrir={abrir} onNuevo={() => setForm({})} onCotizar={() => setVista('cotizar')} onSolicitudes={() => { setCotTab('solicitudes'); setVista('cotizar') }} onVista={setVista} onAjustes={() => setVista('ajustes')} />}
            {vista === 'tablero' && <Tablero datos={datos} onCotizar={() => setVista('cotizar')} onAbrir={abrir} onEstado={estado} onNuevo={() => setForm({})} onEtiquetas={() => setEtiquetas(datos.pedidos.filter(p => p.estado === 'Listo'))} />}
            {vista === 'cola' && <Cola datos={datos} onEstado={estadoPlaca} onOrden={ordenPlacas} onAbrirPedido={abrir} onDuplicar={duplicarPlaca}
              onGuardar={p => op(() => api.guardarPlaca(clave, p), 'Placa guardada')} onBorrar={id => op(() => api.borrarPlaca(clave, id), 'Placa borrada')} />}
            {vista === 'cotizar' && <Cotizador datos={datos} inicial={cotTab} onEstadoSolicitud={(id, e) => op(() => api.estadoSolicitud(clave, id, e), e === 'Descartada' ? 'Solicitud descartada' : 'Solicitud de nuevo en nuevas')} onGuardar={guardarCot} onConvertir={convertirCot} onCrearProducto={crearProducto} onAjustes={() => setVista('ajustes')} onAviso={setAviso}
              onEstado={(id, e) => op(() => api.estadoCotizacion(clave, id, e), `Cotización ${e.toLowerCase()}`)} onBorrar={id => op(() => api.borrarCotizacion(clave, id), 'Cotización borrada')} />}
            {vista === 'entregas' && <Entregas datos={datos} onAbrir={abrir} onNuevo={() => setForm({})} />}
            {vista === 'productos' && <Productos datos={datos} onGuardar={p => op(() => api.guardarProducto(clave, p), 'Producto guardado')} onBorrar={id => op(() => api.borrarProducto(clave, id), 'Producto borrado')} />}
            {vista === 'finanzas' && <Finanzas key="fin" datos={datos} onNuevo={() => setForm({})} />}
            {vista === 'gastos' && <Finanzas key="gas" tabInicial="gastos" datos={datos} onNuevo={() => setForm({})} />}
            {vista === 'filamento' && <Filamento datos={datos} onGuardar={r => op(() => api.guardarRollo(clave, r), 'Rollo guardado')} onBorrar={id => op(() => api.borrarRollo(clave, id), 'Rollo borrado')}
              onAjustar={(id, modo, g) => op(() => api.ajustarRollo(clave, id, modo, g), modo === 'pesar' ? 'Peso actualizado' : 'Gramos descontados')} onNuevo={id => op(() => api.rolloNuevo(clave, id), 'Rollo nuevo agregado, lleno')} />}
            {vista === 'clientes' && <Clientes datos={datos} onAbrir={abrir} />}
            {vista === 'asistente' && <Asistente />}
            {vista === 'ajustes' && <Ajustes datos={datos} onAviso={setAviso} tema={tema} onTema={setTema} onSalir={salir} recordado={clave?.startsWith('dev.')} onCerrarTodas={cerrarTodas} onGuardar={a => op(() => api.guardarAjustes(clave, a), 'Ajustes guardados')}>
              <Avisos clave={clave} umbral={datos.ajustes.alerta_g ?? 150} onAviso={setAviso} />
            </Ajustes>}
          </motion.div>
        )}
      </main>
      <nav className="inferior">{NAV.map(([k, t]) => <button key={k} className={vista === k || (k === 'hoy' && vista === 'entregas') || (k === 'finanzas' && vista === 'gastos') ? 'on' : ''} onClick={() => setVista(k)}><Icon n={k} s={22} /><span>{t}</span></button>)}</nav>
      <AnimatePresence>
        {etiquetas && <Etiquetas key="etq" peds={etiquetas} onCerrar={() => setEtiquetas(null)} />}
        {ped && !form && !etiquetas && <Detalle key="det" ped={ped} datos={datos} foco={foco} onPago={pagar} onCondonar={condonar} onCerrar={() => setDetalle(null)} onEstado={estado} onAvance={avance} onAvancePieza={avancePieza} onEditar={p => setForm(p)} onDuplicar={duplicar} onEtiqueta={p => setEtiquetas([p])}
          onBorrar={async p => { if (confirm(`¿Borrar el pedido de «${p.cliente}»? No se puede deshacer.`)) { setDetalle(null); await op(() => api.borrarPedido(clave, p.id), 'Pedido borrado') } }} />}
        {form && <Formulario key="form" ped={form.id || form.duplicado ? form : null} datos={datos} onCerrar={() => setForm(null)}
          onGuardar={async p => { if (await op(() => api.guardarPedido(clave, p), 'Pedido guardado')) setForm(null) }} />}
      </AnimatePresence>
      <AnimatePresence>
        {pregunta && (
          <Modal key="preg" titulo="¿Ya te pagó?" onClose={() => setPregunta(null)} ancho={440}>
            <p><b>{pregunta.ped.cliente}</b> debe {mxn(pregunta.deb)} de {mxn(pregunta.tot)}. ¿Ya te pagó los {mxn(pregunta.deb)}?</p>
            <div className="pregunta">
              <button className="btn primario" onClick={() => responder(true)}>Sí, pagó todo</button>
              <button className="btn" onClick={() => responder(false)}>Todavía debe</button>
            </div>
            <button className="btn" onClick={() => setPregunta(null)}>Cancelar, no entregar aún</button>
          </Modal>
        )}
      </AnimatePresence>
      <AnimatePresence>{aviso && <motion.div className="toast" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="status">{aviso}</motion.div>}</AnimatePresence>
    </div>
    </Sesion.Provider>
    </MotionConfig>
  )
}
