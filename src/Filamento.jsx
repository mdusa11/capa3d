import { useState } from 'react'
import { MATERIALES, SLOTS, costoGramo, fmtG, hoyISO, gramosTotales, mxn, mxn2, nombreRollo, num, pctRollo, pesado, pocoRollo, umbralG, valorRollo } from './calc'
import { Icon, Modal, Vacio, motion, AnimatePresence } from './ui'
import { api } from './api'
import { useSesion } from './ctx'

export function Carrete({ r, bajo, s = 84 }) {
  const pct = pctRollo(r), C = 2 * Math.PI * 46
  return (
    <svg className="carrete" width={s} height={s} viewBox="0 0 100 100" role="img" aria-label={pct == null ? 'Sin pesar' : `${Math.round(pct)}% restante`}>
      <circle cx="50" cy="50" r="46" fill="none" stroke="var(--borde)" strokeWidth="6" />
      {pct != null && <circle cx="50" cy="50" r="46" fill="none" stroke={bajo ? 'var(--rojo)' : 'var(--verde)'} strokeWidth="6" strokeLinecap="round"
        strokeDasharray={`${(C * pct) / 100} ${C}`} transform="rotate(-90 50 50)" />}
      <circle cx="50" cy="50" r="35" fill={r.hex} stroke="rgba(0,0,0,.18)" strokeWidth="1.5" />
      <circle cx="50" cy="50" r="15" fill="var(--sup)" stroke="var(--borde)" />
      <text x="50" y="54.5" textAnchor="middle" fontSize={pct != null && pct >= 99.5 ? 11 : 13} fontWeight="700" fill="var(--tinta)" fontFamily="Space Grotesk, sans-serif">{pct == null ? '—' : `${Math.round(pct)}%`}</text>
    </svg>
  )
}

const Gramos = ({ r }) => (pesado(r)
  ? <b>{fmtG(r.restante_g)} <small>de {fmtG(r.peso_g)}</small></b>
  : <b className="sin-pesar">Sin pesar</b>)

function Tarjeta({ r, aj, onEditar, onAjuste, onNuevo }) {
  const bajo = pocoRollo(r, aj), cg = costoGramo(r)
  return (
    <motion.article layout="position" className={`rollo${r.activo ? '' : ' acabado'}${bajo ? ' bajo' : ''}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <Carrete r={r} bajo={bajo} />
      <div className="rollo-info">
        <div className="p-cab">
          <div className="rollo-t">
            <h3>{r.color}</h3>
            <small>{r.material}{r.marca ? ` · ${r.marca}` : ''}</small>
          </div>
          <button className="icono" onClick={() => onEditar(r)} aria-label={`Editar rollo ${nombreRollo(r)}`}><Icon n="editar" /></button>
        </div>
        <Gramos r={r} />
        <div className="rollo-chips">
          {r.activo ? <span className={`chip-slot${r.slot ? '' : ' fuera'}`}>{r.slot ? `AMS ${r.slot}` : 'Fuera del AMS'}</span> : <span className="chip-slot fuera">Acabado</span>}
          {bajo && <span className="chip-bajo">Se está acabando</span>}
          <span className="chip-cg">{cg == null ? 'Sin costo' : `${mxn2(cg)}/g`}</span>
        </div>
      </div>
      {r.activo && (
        <div className="rollo-bot">
          <button className="btn" onClick={() => onAjuste(r, 'pesar')}>Pesé el rollo</button>
          <button className="btn" onClick={() => onAjuste(r, 'usar')} disabled={!pesado(r)}>Usé X g</button>
          <button className="btn" onClick={() => onNuevo(r)}><Icon n="copiar" s={16} />Rollo nuevo</button>
        </div>
      )}
    </motion.article>
  )
}

function Ams({ rollos, aj, onEditar }) {
  return (
    <section className="panel">
      <h3>AMS</h3>
      <div className="ams">
        {SLOTS.map(s => {
          const r = rollos.find(x => x.activo && x.slot === s)
          return r ? (
            <button key={s} className={`slot${pocoRollo(r, aj) ? ' bajo' : ''}`} onClick={() => onEditar(r)}>
              <span className="slot-n">{s}</span>
              <i className="muestra" style={{ background: r.hex }} />
              <b>{r.color}</b>
              <small>{r.material}</small>
              <small className="slot-g">{pesado(r) ? fmtG(r.restante_g) : 'Sin pesar'}</small>
            </button>
          ) : (
            <div key={s} className="slot vacio-slot"><span className="slot-n">{s}</span><i className="muestra" /><b>Vacío</b><small>Elige el slot en un rollo</small></div>
          )
        })}
      </div>
    </section>
  )
}

function Ajuste({ r, modo, onGuardar, onCerrar }) {
  const [g, setG] = useState(modo === 'pesar' && pesado(r) ? String(r.restante_g) : '')
  const [busy, setBusy] = useState(false)
  const usar = modo === 'usar'
  const nuevo = usar ? Math.max(num(r.restante_g) - num(g), 0) : num(g)
  return (
    <Modal titulo={usar ? 'Usé filamento' : 'Pesé el rollo'} onClose={onCerrar} ancho={420}>
      <form className="form" onSubmit={async e => { e.preventDefault(); if (g === '') return; setBusy(true); await onGuardar(r.id, modo, num(g)); setBusy(false) }}>
        <p className="sub"><b>{nombreRollo(r)}</b> · {pesado(r) ? `quedan ${fmtG(r.restante_g)}` : 'sin pesar'}</p>
        <label>{usar ? 'Gramos usados' : 'Gramos que quedan (con el rollo en la báscula, sin carrete)'}
          <input type="number" min="0" step="any" inputMode="decimal" autoFocus required value={g} onChange={e => setG(e.target.value)} placeholder={usar ? '45' : '640'} />
        </label>
        {g !== '' && <p className="calculo">Quedarán<b>{fmtG(nuevo)}</b></p>}
        <div className="form-pie"><span className="esp" /><button type="button" className="btn" onClick={onCerrar}>Cancelar</button><button className="btn primario" disabled={busy || g === ''}>{busy ? 'Guardando…' : 'Guardar'}</button></div>
      </form>
    </Modal>
  )
}

function FormRollo({ r, onGuardar, onBorrar, onCerrar }) {
  const [f, setF] = useState({
    material: r?.material || 'PLA', color: r?.color || '', hex: r?.hex || '#9a9a9a', marca: r?.marca || '', peso_g: r?.peso_g ?? 1000,
    restante_g: r ? r.restante_g ?? '' : 1000, costo: r?.costo ?? '', slot: r?.slot || '', notas: r?.notas || '', activo: r ? r.activo : true,
  })
  const [busy, setBusy] = useState(false)
  const set = k => e => setF({ ...f, [k]: e.target.value })
  const cg = f.costo !== '' && num(f.peso_g) > 0 ? num(f.costo) / num(f.peso_g) : null
  return (
    <Modal titulo={r?.id ? 'Editar rollo' : 'Nuevo rollo'} onClose={onCerrar} ancho={600}>
      <form className="form" onSubmit={async e => {
        e.preventDefault(); setBusy(true)
        await onGuardar({
          ...(r?.id ? { id: r.id } : {}), material: f.material.trim(), color: f.color.trim(), hex: f.hex, marca: f.marca.trim() || null,
          peso_g: num(f.peso_g, 1000), restante_g: f.restante_g === '' ? null : num(f.restante_g), costo: f.costo === '' ? null : num(f.costo),
          slot: f.activo ? f.slot || null : null, notas: f.notas.trim() || null, activo: f.activo,
        })
        setBusy(false)
      }}>
        <div className="dos">
          <label>Material<input required maxLength={40} list="materiales" value={f.material} onChange={set('material')} /><datalist id="materiales">{MATERIALES.map(m => <option key={m} value={m} />)}</datalist></label>
          <label>Marca (opcional)<input maxLength={60} value={f.marca} onChange={set('marca')} placeholder="eSun, Bambu Lab…" /></label>
        </div>
        <div className="color-campo">
          <label>Color<input required maxLength={60} value={f.color} onChange={set('color')} placeholder="Rojo navidad" autoFocus={!r?.id} /></label>
          <label className="muestra-sel">Muestra<input type="color" value={f.hex} onChange={set('hex')} aria-label="Muestra de color" /></label>
        </div>
        <div className="tres">
          <label>Peso del rollo (g)<input type="number" min="1" max="20000" step="any" inputMode="decimal" value={f.peso_g} onChange={set('peso_g')} /></label>
          <label>Quedan (g)<input type="number" min="0" step="any" inputMode="decimal" value={f.restante_g} onChange={set('restante_g')} placeholder="Sin pesar" /></label>
          <label>Costo (MXN)<input type="number" min="0" step="any" inputMode="decimal" value={f.costo} onChange={set('costo')} placeholder="Sin costo" /></label>
        </div>
        {cg != null && <p className="calculo">Costo por gramo<b>{mxn2(cg)}</b></p>}
        <label>Slot del AMS
          <select value={f.slot} onChange={set('slot')} disabled={!f.activo}>
            <option value="">Fuera del AMS</option>
            {SLOTS.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
          <small>Si el slot ya tiene otro rollo, ese pasa a «Fuera del AMS».</small>
        </label>
        <label>Notas<textarea rows="2" maxLength={1000} value={f.notas} onChange={set('notas')} /></label>
        <label className="chk"><input type="checkbox" checked={!f.activo} onChange={e => setF({ ...f, activo: !e.target.checked })} />Rollo acabado (ya no se cuenta ni se ofrece en las placas)</label>
        <div className="form-pie">
          {r?.id && <button type="button" className="btn peligro" onClick={() => onBorrar(r)}><Icon n="basura" s={18} />Borrar</button>}
          <span className="esp" />
          <button type="button" className="btn" onClick={onCerrar}>Cancelar</button>
          <button className="btn primario" disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </form>
    </Modal>
  )
}

export default function Filamento({ datos, onGuardar, onBorrar, onAjustar, onNuevo }) {
  const [mat, setMat] = useState('')
  const [acab, setAcab] = useState(false)
  const [ed, setEd] = useState(null)
  const [aj, setAj] = useState(null)
  const [gasto, setGasto] = useState(null)
  const { clave, op } = useSesion()
  const ofrecerGasto = r => r.costo > 0 && setGasto({ concepto: `Rollo ${nombreRollo(r)}`, categoria: 'Filamento', monto: num(r.costo), fecha: hoyISO() })
  const rollos = datos.rollos || [], ajustes = datos.ajustes
  const activos = rollos.filter(r => r.activo), acabados = rollos.filter(r => !r.activo)
  const bajos = activos.filter(r => pocoRollo(r, ajustes))
  const materiales = [...new Set(activos.map(r => r.material))].sort()
  const visibles = (mat ? activos.filter(r => r.material === mat) : activos)
  const grupos = [...new Set(visibles.map(r => r.material))].sort().map(m => [m, visibles.filter(r => r.material === m)])
  const valor = activos.reduce((s, r) => s + valorRollo(r), 0)
  const sinPesar = activos.filter(r => !pesado(r)).length
  const tarjeta = r => <Tarjeta key={r.id} r={r} aj={ajustes} onEditar={setEd} onAjuste={(x, modo) => setAj({ r: x, modo })} onNuevo={async x => { if (await onNuevo(x.id)) ofrecerGasto(x) }} />
  return (
    <div>
      <div className="enc">
        <div><h1>Filamento</h1><p className="sub">Tus rollos, lo que queda y lo que cuesta. Se descuenta solo al terminar una placa.</p></div>
        <button className="btn primario" onClick={() => setEd({})}><Icon n="mas" s={18} />Nuevo rollo</button>
      </div>
      {!rollos.length ? (
        <Vacio titulo="Sin rollos todavía" texto="Agrega tus rollos con su color, peso y costo para saber cuánto filamento te queda." accion={<button className="btn primario" onClick={() => setEd({})}><Icon n="mas" s={18} />Nuevo rollo</button>} />
      ) : (
        <>
          <div className="kpis cola-kpis">
            <div className="kpi k-verde"><small>Filamento total</small><b>{fmtG(gramosTotales(rollos))}</b>{sinPesar > 0 && <small>{sinPesar} sin pesar</small>}</div>
            <div className="kpi k-tinta"><small>Rollos activos</small><b>{activos.length}</b></div>
            <div className="kpi k-gris"><small>Valor del inventario</small><b>{mxn(valor)}</b></div>
            <div className={`kpi ${bajos.length ? 'k-rojo' : 'k-gris'}`}><small>Se están acabando</small><b>{bajos.length}</b><small>menos de {fmtG(umbralG(ajustes))}</small></div>
          </div>
          {bajos.length > 0 && <p className="aviso warn" role="status">Se está acabando: {bajos.map(r => `${nombreRollo(r)} (${fmtG(r.restante_g)})`).join(', ')}.</p>}
          <Ams rollos={rollos} aj={ajustes} onEditar={setEd} />
          <div className="filtros">
            <div className="seg">
              <button className={!mat ? 'on' : ''} onClick={() => setMat('')}>Todos</button>
              {materiales.map(m => <button key={m} className={mat === m ? 'on' : ''} onClick={() => setMat(m)}>{m}</button>)}
            </div>
            {acabados.length > 0 && <label className="chk"><input type="checkbox" checked={acab} onChange={e => setAcab(e.target.checked)} />Ver acabados ({acabados.length})</label>}
          </div>
          {grupos.map(([m, l]) => (
            <section key={m}>
              {(!mat && grupos.length > 1) && <h2 className="sec">{m} <small>({l.length})</small></h2>}
              <div className="rollos"><AnimatePresence initial={false}>{l.map(tarjeta)}</AnimatePresence></div>
            </section>
          ))}
          {!grupos.length && <p className="aviso">No hay rollos activos de ese material.</p>}
          {acab && acabados.length > 0 && <section><h2 className="sec">Acabados</h2><div className="rollos">{acabados.map(tarjeta)}</div></section>}
        </>
      )}
      <AnimatePresence>
        {ed && <FormRollo key={ed.id || 'nuevo'} r={ed.id ? ed : null} onCerrar={() => setEd(null)}
          onGuardar={async r => { if (await onGuardar(r)) { setEd(null); !ed.id && ofrecerGasto(r) } }}
          onBorrar={async r => { if (confirm(`¿Borrar el rollo «${nombreRollo(r)}»? Se quita también de las placas que lo usan.`)) { await onBorrar(r.id); setEd(null) } }} />}
        {gasto && (
          <Modal key="gasto" titulo="¿Registrar como gasto?" onClose={() => setGasto(null)} ancho={440}>
            <p><b>{gasto.concepto}</b> costó {mxn(gasto.monto)}. ¿Lo anoto en Gastos como Filamento para que cuente en tu ganancia real?</p>
            <div className="pregunta">
              <button className="btn primario" onClick={async () => { const g = gasto; setGasto(null); await op(() => api.guardarGasto(clave, g), 'Gasto registrado') }}>Sí, registrar</button>
              <button className="btn" onClick={() => setGasto(null)}>No</button>
            </div>
          </Modal>
        )}
        {aj && <Ajuste key="aj" r={aj.r} modo={aj.modo} onCerrar={() => setAj(null)} onGuardar={async (id, modo, g) => { if (await onAjustar(id, modo, g)) setAj(null) }} />}
      </AnimatePresence>
    </div>
  )
}
