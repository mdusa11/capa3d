import { useState } from 'react'
import { api } from './api'
import { useSesion } from './ctx'
import { hoyISO, iso, fechaLarga } from './calc'
import { Icon, Modal, Progreso, AnimatePresence } from './ui'
import { avanceMeta, nombreMeta } from './extras2'

const periodo = m => `${fechaLarga(m.inicio)} al ${fechaLarga(m.fin)}`

// Barras de las metas vigentes (tarjeta de Hoy).
export function MetasHoy({ datos, metas }) {
  return (
    <ul className="metas-barras">
      {metas.map(m => {
        const a = avanceMeta(m, datos)
        return (
          <li key={m.id}>
            <div className="metas-cab"><b>{m.nombre}</b><span><b>{a.hechas}</b> de {m.unidades}</span></div>
            <Progreso pct={a.pct} color={a.pct >= 100 ? 'var(--verde)' : null} />
            <small>{a.pct >= 100 ? '¡Meta cumplida!' : a.futura ? `Empieza ${fechaLarga(m.inicio)}` : `Faltan ${a.faltan} · termina ${fechaLarga(m.fin)}`}</small>
          </li>
        )
      })}
    </ul>
  )
}

function Formulario({ meta, datos, onCerrar }) {
  const { clave, op } = useSesion()
  const cats = [...new Set(datos.productos.map(p => p.categoria).filter(Boolean))]
  const f0 = meta || { nombre: '', producto_id: datos.productos[0]?.id || null, categoria: null, unidades: '', inicio: hoyISO(), fin: iso(new Date(Date.now() + 30 * 864e5)), activa: true }
  const [f, setF] = useState({ ...f0, modo: f0.categoria ? 'categoria' : 'producto', categoria: f0.categoria || cats[0] || '' })
  const [busy, setBusy] = useState(false)
  const set = k => e => setF({ ...f, [k]: e.target.value })
  const guardar = async e => {
    e.preventDefault(); setBusy(true)
    const ok = await op(() => api.guardarMeta(clave, { ...(meta?.id ? { id: meta.id } : {}), nombre: f.nombre.trim(), producto_id: f.modo === 'producto' ? f.producto_id : null, categoria: f.modo === 'categoria' ? f.categoria : null, unidades: Math.round(+f.unidades || 0), inicio: f.inicio, fin: f.fin, activa: f.activa }), 'Meta guardada')
    setBusy(false); ok && onCerrar()
  }
  return (
    <Modal titulo={meta?.id ? 'Editar meta' : 'Nueva meta'} onClose={onCerrar} ancho={520}>
      <form className="form" onSubmit={guardar}>
        <label>Nombre<input required maxLength={80} autoFocus value={f.nombre} onChange={set('nombre')} placeholder="Navidad 2026: esferas" /></label>
        <div className="seg" role="tablist" aria-label="La meta es de">
          <button type="button" role="tab" aria-selected={f.modo === 'producto'} className={f.modo === 'producto' ? 'on' : ''} onClick={() => setF({ ...f, modo: 'producto' })}>Un producto</button>
          <button type="button" role="tab" aria-selected={f.modo === 'categoria'} className={f.modo === 'categoria' ? 'on' : ''} onClick={() => setF({ ...f, modo: 'categoria' })} disabled={!cats.length}>Una categoría</button>
        </div>
        {f.modo === 'producto'
          ? <label>Producto<select value={f.producto_id || ''} onChange={set('producto_id')}>{datos.productos.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}</select></label>
          : <label>Categoría<select value={f.categoria} onChange={set('categoria')}>{cats.map(c => <option key={c}>{c}</option>)}</select></label>}
        <label>Unidades objetivo<input required type="number" min="1" max="100000" inputMode="numeric" value={f.unidades} onChange={set('unidades')} /></label>
        <div className="dos">
          <label>Desde<input required type="date" value={f.inicio} onChange={set('inicio')} /></label>
          <label>Hasta<input required type="date" value={f.fin} min={f.inicio} onChange={set('fin')} /></label>
        </div>
        <small className="sub">Cuenta las piezas de pedidos no cancelados creados dentro de esas fechas.</small>
        <label className="switch"><input type="checkbox" role="switch" checked={f.activa} onChange={e => setF({ ...f, activa: e.target.checked })} /><span className="sw" aria-hidden="true" /><b>Activa (se ve en Hoy)</b></label>
        <div className="form-pie"><span className="esp" /><button type="button" className="btn" onClick={onCerrar}>Cancelar</button><button className="btn primario" disabled={busy || !f.nombre.trim() || (f.modo === 'producto' ? !f.producto_id : !f.categoria)}>{busy ? 'Guardando…' : 'Guardar'}</button></div>
      </form>
    </Modal>
  )
}

// Gestión en Ajustes.
export function MetasAjustes({ datos }) {
  const { clave, op } = useSesion()
  const [ed, setEd] = useState(null)
  const metas = datos.metas || []
  return (
    <section className="panel" aria-label="Metas por producto o temporada">
      <div className="t-fila"><h3>Metas por producto o temporada</h3><button className="btn" onClick={() => setEd({})}><Icon n="mas" s={16} />Nueva meta</button></div>
      <p className="sub">Unidades que quieres vender de un producto o categoría en unas fechas. El avance sale de tus pedidos.</p>
      {metas.length ? (
        <ul className="metas-lista">
          {metas.map(m => {
            const a = avanceMeta(m, datos)
            return (
              <li key={m.id} className={m.activa ? '' : 'oculta'}>
                <span className="mant-nom"><b>{m.nombre}</b><small>{m.producto_id ? 'Producto' : 'Categoría'}: {nombreMeta(m, datos) || '—'} · {periodo(m)}{m.activa ? '' : ' · pausada'}{a.vencida ? ' · terminó' : ''}</small></span>
                <span className="metas-n"><b>{a.hechas}</b>/{m.unidades}</span>
                <button className="icono" onClick={() => setEd(m)} aria-label={`Editar ${m.nombre}`}><Icon n="editar" s={18} /></button>
                <button className="icono" onClick={() => confirm(`¿Borrar la meta «${m.nombre}»?`) && op(() => api.borrarMeta(clave, m.id), 'Meta borrada')} aria-label={`Borrar ${m.nombre}`}><Icon n="basura" s={18} /></button>
              </li>
            )
          })}
        </ul>
      ) : <p className="sub">Todavía no hay metas.</p>}
      <AnimatePresence>{ed && <Formulario key={ed.id || 'nueva'} meta={ed.id ? ed : null} datos={datos} onCerrar={() => setEd(null)} />}</AnimatePresence>
    </section>
  )
}
