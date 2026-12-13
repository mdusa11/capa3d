import { useMemo, useState } from 'react'
import './negocio.css'
import { api } from './api'
import { hoyISO, mesDeFecha, mesLabel, mxn, num } from './calc'
import { useSesion } from './ctx'
import { Barras } from './barras'
import { CATS_GASTO, fechaCorta, gastosPorCategoria } from './negocio'
import { Icon, Vacio } from './ui'

const vacio = () => ({ concepto: '', monto: '', categoria: 'Filamento', fecha: hoyISO(), nota: '' })

// Pestaña «Gastos» de Finanzas: alta rápida, lista por mes y gasto por categoría.
export default function Gastos({ datos }) {
  const { clave, op } = useSesion()
  const gastos = datos.gastos || []
  const [f, setF] = useState(vacio), [editId, setEditId] = useState(null), [busy, setBusy] = useState(false), [mes, setMes] = useState('todo')
  const meses = useMemo(() => [...new Set(gastos.map(g => mesDeFecha(g.fecha)))].sort().reverse(), [gastos])
  const lista = useMemo(() => gastos.filter(g => mes === 'todo' || mesDeFecha(g.fecha) === mes).sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.creado || '').localeCompare(a.creado || '')), [gastos, mes])
  const total = lista.reduce((s, g) => s + num(g.monto), 0), cats = gastosPorCategoria(lista)
  const set = k => e => setF({ ...f, [k]: e.target.value })
  const guardar = async e => {
    e.preventDefault(); setBusy(true)
    const ok = await op(() => api.guardarGasto(clave, { ...(editId ? { id: editId } : {}), fecha: f.fecha || hoyISO(), concepto: f.concepto.trim(), categoria: f.categoria, monto: num(f.monto), nota: f.nota.trim() || null }), editId ? 'Gasto actualizado' : 'Gasto registrado')
    setBusy(false)
    if (ok) { setF({ ...vacio(), categoria: f.categoria }); setEditId(null) }
  }
  const editar = g => { setEditId(g.id); setF({ concepto: g.concepto, monto: String(g.monto), categoria: g.categoria, fecha: g.fecha, nota: g.nota || '' }); scrollTo({ top: 0, behavior: 'smooth' }) }
  return (
    <div>
      <form className="panel gasto-form form" onSubmit={guardar} aria-label="Registrar gasto">
        <div className="t-fila"><h3>{editId ? 'Editar gasto' : 'Registrar gasto'}</h3>{editId && <button type="button" className="link" onClick={() => { setEditId(null); setF(vacio()) }}>Cancelar edición</button>}</div>
        <div className="gasto-campos">
          <label className="g-con">Concepto<input required maxLength={120} value={f.concepto} onChange={set('concepto')} placeholder="Rollo PLA, boquilla, envío…" /></label>
          <label>Monto (MXN)<input required type="number" min="0.01" step="any" inputMode="decimal" value={f.monto} onChange={set('monto')} /></label>
          <label>Categoría<select value={f.categoria} onChange={set('categoria')}>{CATS_GASTO.map(c => <option key={c}>{c}</option>)}</select></label>
          <label>Fecha<input type="date" value={f.fecha} onChange={set('fecha')} /></label>
          <button className="btn primario g-bot" disabled={busy || !f.concepto.trim() || num(f.monto) <= 0}><Icon n="mas" s={18} />{editId ? 'Guardar' : 'Agregar'}</button>
        </div>
        <label>Nota (opcional)<input maxLength={300} value={f.nota} onChange={set('nota')} /></label>
      </form>
      {!gastos.length ? <Vacio titulo="Sin gastos todavía" texto="Anota filamento, refacciones, luz o envíos para ver tu ganancia real: lo cobrado menos lo que gastas." /> : (
        <>
          <div className="enc gasto-enc">
            <label className="mes-sel">Periodo<select value={mes} onChange={e => setMes(e.target.value)}><option value="todo">Todos los meses</option>{meses.map(m => <option key={m} value={m}>{mesLabel(m)}</option>)}</select></label>
            <p className="gasto-total"><small>Gastado</small><b>{mxn(total)}</b></p>
          </div>
          <div className="dos-col-2">
            <div className="panel"><h3>Gastos por categoría</h3>{cats.length ? <Barras filas={cats} val={x => x.valor} fmt={mxn} color="var(--naranja)" /> : <p className="sub">Sin gastos en este periodo.</p>}</div>
            <div className="panel"><h3>Movimientos <small>({lista.length})</small></h3>
              {lista.length ? (
                <ul className="gasto-lista">
                  {lista.map(g => (
                    <li key={g.id}>
                      <span className="g-t"><b>{g.concepto}</b><small>{fechaCorta(g.fecha)}{g.nota ? ` · ${g.nota}` : ''}</small></span>
                      <span className="chip-forma">{g.categoria}</span>
                      <b className="g-m">{mxn(g.monto)}</b>
                      <span className="g-acc">
                        <button className="icono" aria-label={`Editar ${g.concepto}`} onClick={() => editar(g)}><Icon n="editar" s={16} /></button>
                        <button className="icono" aria-label={`Borrar ${g.concepto}`} onClick={() => confirm(`¿Borrar el gasto «${g.concepto}»?`) && op(() => api.borrarGasto(clave, g.id), 'Gasto borrado')}><Icon n="basura" s={16} /></button>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : <p className="sub">Sin gastos en este periodo.</p>}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
