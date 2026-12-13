import { useState } from 'react'
import { api } from './api'
import { useSesion } from './ctx'
import { fechaCorta } from './negocio'
import { Icon, Modal, Progreso, AnimatePresence } from './ui'
import { MANT_TIPOS, estadoMantenimiento, horasImpresora } from './extras2'

const cada = t => [t.cada_horas && `${t.cada_horas} h`, t.cada_dias && `${t.cada_dias} días`].filter(Boolean).join(' o ')

function Intervalo({ t, onCerrar }) {
  const { clave, op } = useSesion()
  const [f, setF] = useState({ cada_horas: t.cada_horas ?? '', cada_dias: t.cada_dias ?? '', activa: t.activa })
  const [busy, setBusy] = useState(false)
  const set = k => e => setF({ ...f, [k]: e.target.value })
  const guardar = async e => {
    e.preventDefault(); setBusy(true)
    const ok = await op(() => api.guardarMantTarea(clave, { tipo: t.tipo, cada_horas: f.cada_horas === '' ? null : +f.cada_horas, cada_dias: f.cada_dias === '' ? null : +f.cada_dias, activa: f.activa }), 'Intervalo guardado')
    setBusy(false); ok && onCerrar()
  }
  return (
    <Modal titulo={t.tipo} onClose={onCerrar} ancho={440}>
      <form className="form" onSubmit={guardar}>
        <p className="sub">Toca lo que llegue primero: las horas de impresión o los días desde la última vez. Deja vacío el que no uses.</p>
        <div className="dos">
          <label>Cada (horas de impresión)<input type="number" min="1" step="any" inputMode="decimal" value={f.cada_horas} onChange={set('cada_horas')} /></label>
          <label>Cada (días)<input type="number" min="1" inputMode="numeric" value={f.cada_dias} onChange={set('cada_dias')} /></label>
        </div>
        <label className="switch"><input type="checkbox" role="switch" checked={f.activa} onChange={e => setF({ ...f, activa: e.target.checked })} /><span className="sw" aria-hidden="true" /><b>Activa</b></label>
        <div className="form-pie"><span className="esp" /><button type="button" className="btn" onClick={onCerrar}>Cancelar</button><button className="btn primario" disabled={busy || (f.cada_horas === '' && f.cada_dias === '')}>{busy ? 'Guardando…' : 'Guardar'}</button></div>
      </form>
    </Modal>
  )
}

// Bitácora y próximas tareas de la A1. Las horas salen de horasImpresora() (hoy: iniciales + placas terminadas).
export default function Mantenimiento({ datos }) {
  const { clave, op } = useSesion()
  const horas = horasImpresora(datos), est = estadoMantenimiento(datos), hist = datos.mantenimiento || []
  const [ver, setVer] = useState(false), [ed, setEd] = useState(null), [otro, setOtro] = useState({ tipo: 'Limpieza de cama', nota: '' })
  const hecho = (tipo, nota = null) => op(() => api.guardarMant(clave, { tipo, nota, horas }), `Registrado: ${tipo.toLowerCase()}`)
  const lista = ver ? hist : hist.slice(0, 5)
  return (
    <section className="panel mant" aria-label="Mantenimiento de la impresora">
      <div className="t-fila"><h2 className="sec mant-t">Mantenimiento</h2><small className="mant-horas"><b>{horas.toLocaleString('es-MX', { maximumFractionDigits: 1 })} h</b> de impresión</small></div>
      <p className="sub">Horas = las iniciales de Ajustes ({Number(datos.ajustes.horas_iniciales || 0).toLocaleString('es-MX')} h) + las placas terminadas.</p>
      {est.length ? (
        <ul className="mant-lista">
          {est.map(x => (
            <li key={x.tarea.tipo} className={x.vencida ? 'venc' : x.pronto ? 'pronto' : ''}>
              <div className="mant-nom"><b>{x.tarea.tipo}</b><small>Cada {cada(x.tarea)}{x.ultima ? ` · última: ${fechaCorta(x.ultima.fecha)}` : ' · aún sin registro'}</small></div>
              <Progreso pct={x.pct} color={x.vencida ? 'var(--rojo)' : x.pronto ? 'var(--naranja)' : 'var(--verde)'} />
              <span className={`mant-txt${x.vencida ? ' deb' : ''}`}>{x.texto}</span>
              <span className="mant-acc">
                <button className="btn" onClick={() => hecho(x.tarea.tipo)} aria-label={`Hecho: ${x.tarea.tipo}`}><Icon n="check" s={16} />Hecho</button>
                <button className="icono" onClick={() => setEd(x.tarea)} aria-label={`Cambiar intervalo de ${x.tarea.tipo}`}><Icon n="editar" s={18} /></button>
              </span>
            </li>
          ))}
        </ul>
      ) : <p className="sub">No hay tareas activas.</p>}
      <form className="mant-otro" onSubmit={async e => { e.preventDefault(); if (await hecho(otro.tipo, otro.nota.trim() || null)) setOtro({ ...otro, nota: '' }) }}>
        <select value={otro.tipo} onChange={e => setOtro({ ...otro, tipo: e.target.value })} aria-label="Tipo de mantenimiento">{MANT_TIPOS.map(t => <option key={t}>{t}</option>)}</select>
        <input maxLength={500} placeholder="Nota (opcional)" value={otro.nota} onChange={e => setOtro({ ...otro, nota: e.target.value })} aria-label="Nota del mantenimiento" />
        <button className="btn">Registrar en la bitácora</button>
      </form>
      <h3 className="mant-h">Historial {hist.length > 0 && <small>({hist.length})</small>}</h3>
      {hist.length ? (
        <>
          <ul className="mant-hist">
            {lista.map(m => (
              <li key={m.id}>
                <span className="mant-nom"><b>{m.tipo}</b><small>{fechaCorta(m.fecha)} · {Number(m.horas).toLocaleString('es-MX', { maximumFractionDigits: 1 })} h{m.nota ? ` · ${m.nota}` : ''}</small></span>
                <button className="icono" aria-label={`Borrar ${m.tipo} del ${fechaCorta(m.fecha)}`} onClick={() => confirm(`¿Borrar «${m.tipo}» del ${fechaCorta(m.fecha)} de la bitácora?`) && op(() => api.borrarMant(clave, m.id), 'Registro borrado')}><Icon n="basura" s={18} /></button>
              </li>
            ))}
          </ul>
          {hist.length > 5 && <button className="btn" onClick={() => setVer(v => !v)}>{ver ? 'Ver menos' : `Ver todo (${hist.length})`}</button>}
        </>
      ) : <p className="sub">Aún no registras nada. Pulsa «Hecho» al terminar una tarea.</p>}
      <AnimatePresence>{ed && <Intervalo key={ed.tipo} t={ed} onCerrar={() => setEd(null)} />}</AnimatePresence>
    </section>
  )
}
