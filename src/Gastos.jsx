import { useMemo, useState } from 'react'
import './negocio.css'
import { api } from './api'
import { hoyISO, mesLabel, mxn, num } from './calc'
import { useSesion } from './ctx'
import { Barras } from './barras'
import { CATS_GASTO, PLAZOS, cuotasDe, sumaMes, estadoMeses, fechaCorta, gastosPorCategoria } from './negocio'
import { Icon, Vacio } from './ui'

const vacio = () => ({ concepto: '', monto: '', categoria: 'Filamento', fecha: hoyISO(), nota: '', meses: '1', forma: '', primer: '' })
const mesLargo = k => new Date(+k.slice(0, 4), +k.slice(5, 7) - 1, 1).toLocaleDateString('es-MX', { month: 'long', year: 'numeric' })
const OPC_PRIMER = 7
const mesKpi = k => { const t = mesLargo(k); return t[0].toUpperCase() + t.slice(1) }

// Gastos del negocio: de contado o a meses. En un mes, cada compra a meses cuenta solo su mensualidad.
export default function Gastos({ datos }) {
  const { clave, op } = useSesion()
  const gastos = datos.gastos || []
  const hoyK = hoyISO().slice(0, 7)
  const [f, setF] = useState(vacio), [editId, setEditId] = useState(null), [busy, setBusy] = useState(false), [mes, setMes] = useState(hoyK), [verTerm, setVerTerm] = useState(false)
  const meses = useMemo(() => [...new Set([hoyK, ...gastos.flatMap(g => cuotasDe(g).map(c => c.k))])].sort().reverse(), [gastos, hoyK])
  const formas = useMemo(() => [...new Set(gastos.map(g => g.forma).filter(Boolean))], [gastos])
  const lista = useMemo(() => {
    const xs = mes === 'todo' ? gastos.map(g => ({ g, monto: num(g.monto), cuota: null })) : gastos.flatMap(g => { const c = cuotasDe(g).find(c => c.k === mes); return c ? [{ g, monto: c.monto, cuota: c.de > 1 ? c : null }] : [] })
    return xs.sort((a, b) => b.g.fecha.localeCompare(a.g.fecha) || (b.g.creado || '').localeCompare(a.g.creado || ''))
  }, [gastos, mes])
  const total = lista.reduce((s, x) => s + x.monto, 0), cats = gastosPorCategoria(lista.map(x => ({ categoria: x.g.categoria, monto: x.monto })))
  const aMeses = gastos.filter(g => num(g.meses, 1) > 1).map(g => ({ g, e: estadoMeses(g, hoyK) })).sort((a, b) => a.e.termina.localeCompare(b.e.termina))
  const activas = aMeses.filter(x => x.e.activa)
  const esteMes = gastos.reduce((s, g) => s + (cuotasDe(g).find(c => c.k === hoyK)?.monto || 0), 0)
  const sigK = sumaMes(hoyK, 1)
  const proximo = gastos.reduce((s, g) => s + (cuotasDe(g).find(c => c.k === sigK)?.monto || 0), 0)
  const porPagar = activas.reduce((s, x) => s + x.e.falta, 0)
  const set = k => e => setF({ ...f, [k]: e.target.value })
  const nMeses = Math.max(1, num(f.meses, 1)), kCompra = (f.fecha || hoyISO()).slice(0, 7)
  const primeros = [...new Set([...Array.from({ length: OPC_PRIMER }, (_, i) => sumaMes(kCompra, i)), ...(f.primer ? [f.primer] : [])])].sort()
  const pp = f.primer && f.primer > kCompra ? `${f.primer}-01` : null
  const prev = num(f.monto) > 0 && (nMeses > 1 || pp) ? cuotasDe({ monto: num(f.monto), meses: nMeses, fecha: f.fecha || hoyISO(), primer_pago: pp }) : null
  const guardar = async e => {
    e.preventDefault(); setBusy(true)
    const ok = await op(() => api.guardarGasto(clave, { ...(editId ? { id: editId } : {}), fecha: f.fecha || hoyISO(), concepto: f.concepto.trim(), categoria: f.categoria, monto: num(f.monto), nota: f.nota.trim() || null, meses: nMeses, forma: f.forma.trim() || null, primer_pago: pp }), editId ? 'Gasto actualizado' : 'Gasto registrado')
    setBusy(false)
    if (ok) { setF({ ...vacio(), categoria: f.categoria }); setEditId(null) }
  }
  const editar = g => { setEditId(g.id); setF({ concepto: g.concepto, monto: String(g.monto), categoria: g.categoria, fecha: g.fecha, nota: g.nota || '', meses: String(num(g.meses, 1)), forma: g.forma || '', primer: g.primer_pago ? g.primer_pago.slice(0, 7) : '' }); scrollTo({ top: 0, behavior: 'smooth' }) }
  const borrar = g => confirm(`¿Borrar el gasto «${g.concepto}»?`) && op(() => api.borrarGasto(clave, g.id), 'Gasto borrado')
  return (
    <div>
      <form className="panel gasto-form form" onSubmit={guardar} aria-label="Registrar gasto">
        <div className="t-fila"><h3>{editId ? 'Editar gasto' : 'Registrar gasto'}</h3>{editId && <button type="button" className="link" onClick={() => { setEditId(null); setF(vacio()) }}>Cancelar edición</button>}</div>
        <div className="gasto-campos">
          <label className="g-con">Concepto<input required maxLength={120} value={f.concepto} onChange={set('concepto')} placeholder="Rollo PLA, boquilla, envío…" /></label>
          <label>{nMeses > 1 ? 'Monto total (MXN)' : 'Monto (MXN)'}<input required type="number" min="0.01" step="any" inputMode="decimal" value={f.monto} onChange={set('monto')} /></label>
          <label>Categoría<select value={f.categoria} onChange={set('categoria')}>{CATS_GASTO.map(c => <option key={c}>{c}</option>)}</select></label>
          <label>Fecha de compra<input type="date" value={f.fecha} onChange={set('fecha')} /></label>
          <label>Pago<select value={f.meses} onChange={set('meses')}>{[...new Set([...PLAZOS, nMeses])].sort((a, b) => a - b).map(n => <option key={n} value={n}>{n === 1 ? 'De contado' : `${n} meses`}</option>)}</select></label>
        </div>
        <div className="gasto-campos2">
          <label>Primer pago<select value={f.primer && f.primer > kCompra ? f.primer : ''} onChange={set('primer')}>{primeros.map((k, i) => <option key={k} value={i === 0 ? '' : k}>{i === 0 ? `Mes de la compra (${mesLabel(k)})` : mesLargo(k)}</option>)}</select></label>
          <label>Tarjeta o forma de pago (opcional)<input maxLength={40} list="gasto-formas" value={f.forma} onChange={set('forma')} placeholder="Nu, BBVA, efectivo…" /><datalist id="gasto-formas">{formas.map(x => <option key={x} value={x} />)}</datalist></label>
          <label>Nota (opcional)<input maxLength={300} value={f.nota} onChange={set('nota')} /></label>
        </div>
        {prev && <p className="gasto-prev"><Icon n="entregas" s={16} /><span>{prev.length > 1 ? <>{prev.length} mensualidades de <b>{mxn(prev[0].monto)}</b>, de {mesLargo(prev[0].k)} a {mesLargo(prev[prev.length - 1].k)}.</> : <>Se paga en {mesLargo(prev[0].k)}: no cuenta en los meses anteriores.</>}</span></p>}
        <button className="btn primario g-bot" disabled={busy || !f.concepto.trim() || num(f.monto) <= 0}><Icon n="mas" s={18} />{editId ? 'Guardar' : 'Agregar'}</button>
      </form>
      {!gastos.length ? <Vacio titulo="Sin gastos todavía" texto="Anota filamento, refacciones, luz o envíos, de contado o a meses, para ver tu ganancia real: lo cobrado menos lo que gastas." /> : (
        <>
          <div className="kpis gasto-kpis">
            <div className="kpi"><small>Pagas este mes</small><b>{mxn(esteMes)}</b><span className="sub">{mesKpi(hoyK)}</span></div>
            <div className="kpi"><small>Próximo mes</small><b>{mxn(proximo)}</b><span className="sub">{mesKpi(sigK)}</span></div>
            <div className="kpi"><small>Por pagar a meses</small><b>{mxn(porPagar)}</b><span className="sub">{activas.length} {activas.length === 1 ? 'compra activa' : 'compras activas'}</span></div>
          </div>
          {aMeses.length > 0 && (
            <div className="panel" aria-label="Compras a meses">
              <div className="t-fila"><h3>Compras a meses</h3>{aMeses.length > activas.length && <label className="chk"><input type="checkbox" checked={verTerm} onChange={e => setVerTerm(e.target.checked)} />Ver terminadas ({aMeses.length - activas.length})</label>}</div>
              {(verTerm ? aMeses : activas).length ? (
                <ul className="msi-lista">
                  {(verTerm ? aMeses : activas).map(({ g, e }) => (
                    <li key={g.id} className={e.activa ? '' : 'term'}>
                      <div className="msi-t"><b>{g.concepto}</b><small>{g.forma ? `${g.forma} · ` : ''}{mxn(e.mensualidad)}/mes · total {mxn(g.monto)}{e.pagadas === 0 ? ` · empieza ${mesLabel(e.cuotas[0].k)}` : ''}</small></div>
                      <div className="msi-bar" role="progressbar" aria-label={`Mensualidades pagadas de ${g.concepto}`} aria-valuemin={0} aria-valuemax={e.cuotas.length} aria-valuenow={e.pagadas}><i style={{ width: `${(e.pagadas / e.cuotas.length) * 100}%` }} /></div>
                      <div className="msi-n"><span>{e.pagadas ? `${e.pagadas} de ${e.cuotas.length}` : `0 de ${e.cuotas.length}`}</span><small>{e.activa ? `faltan ${mxn(e.falta)} · termina ${mesLabel(e.termina)}` : 'Liquidada'}</small></div>
                      <div className="msi-acc">
                        <button className="icono" aria-label={`Editar ${g.concepto}`} onClick={() => editar(g)}><Icon n="editar" s={16} /></button>
                        <button className="icono" aria-label={`Borrar ${g.concepto}`} onClick={() => borrar(g)}><Icon n="basura" s={16} /></button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : <p className="sub">No tienes compras a meses activas.</p>}
            </div>
          )}
          <div className="enc gasto-enc">
            <label className="mes-sel">Periodo<select value={mes} onChange={e => setMes(e.target.value)}><option value="todo">Todo (montos completos)</option>{meses.map(m => <option key={m} value={m}>{mesLabel(m)}{m === hoyK ? ' (este mes)' : m > hoyK ? ' (por pagar)' : ''}</option>)}</select></label>
            <p className="gasto-total"><small>{mes === 'todo' ? 'Gastado' : mes > hoyK ? 'Por pagar' : 'Pagado en el mes'}</small><b>{mxn(total)}</b></p>
          </div>
          <div className="dos-col-2">
            <div className="panel"><h3>Gastos por categoría</h3>{cats.length ? <Barras filas={cats} val={x => x.valor} fmt={mxn} color="var(--naranja)" /> : <p className="sub">Sin gastos en este periodo.</p>}</div>
            <div className="panel"><h3>Movimientos <small>({lista.length})</small></h3>
              {lista.length ? (
                <ul className="gasto-lista">
                  {lista.map(({ g, monto, cuota }) => (
                    <li key={g.id}>
                      <span className="g-t"><b>{g.concepto}</b><small>{fechaCorta(g.fecha)}{num(g.meses, 1) > 1 ? ` · ${cuota ? `mensualidad ${cuota.n} de ${cuota.de}` : `${g.meses} meses`}` : ''}{g.forma ? ` · ${g.forma}` : ''}{g.nota ? ` · ${g.nota}` : ''}</small></span>
                      <span className="chip-forma">{g.categoria}</span>
                      <b className="g-m">{mxn(monto)}</b>
                      <span className="g-acc">
                        <button className="icono" aria-label={`Editar ${g.concepto}`} onClick={() => editar(g)}><Icon n="editar" s={16} /></button>
                        <button className="icono" aria-label={`Borrar ${g.concepto}`} onClick={() => borrar(g)}><Icon n="basura" s={16} /></button>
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
