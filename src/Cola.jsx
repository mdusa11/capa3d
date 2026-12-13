import { useEffect, useState } from 'react'
import { COLOR_PLACA, colorPlaca, avisosFilamento, tienePiezas, cadenaCola, fmtDur, fmtG, fmtHora, indiceItems, fotoDe, nombreRollo, num, pesado } from './calc'
import { Icon, Modal, Progreso, Vacio, Foto, motion, AnimatePresence } from './ui'
import Impresora from './Impresora'
import Mantenimiento from './Mantenimiento'
import { leer3mf, asignarRollos } from './tresmf'
import './tresmf.css'

function Importar3mf({ rollos, onAplicar }) {
  const [placas, setPlacas] = useState(null), [msg, setMsg] = useState(null), [busy, setBusy] = useState(false)
  const aplicar = p => {
    const a = asignarRollos(p.filamentos, rollos)
    const sin = a.filter(x => !x.rollo), otro = a.filter(x => x.otroTipo)
    onAplicar(p, a.filter(x => x.rollo))
    setPlacas(null)
    setMsg({ ok: true, t: `Importado: ${fmtDur(p.minutos)} (laminado ${Math.floor(p.segundos / 60)} min ${Math.round(p.segundos % 60)} s), ${fmtG(p.gramos)} y ${a.length} ${a.length === 1 ? 'filamento' : 'filamentos'}.${otro.length ? ` Sin rollo activo de ${[...new Set(otro.flatMap(x => x.filamentos.map(f => f.tipo)))].join(', ')}: revisa los rollos.` : ''}${sin.length ? ' Agrega tus rollos en Filamento para ligarlos.' : ''}` })
  }
  const abrir = async e => {
    const f = e.target.files?.[0]; e.target.value = ''
    if (!f) return
    setBusy(true); setMsg(null); setPlacas(null)
    try { const ps = await leer3mf(await f.arrayBuffer(), f.name); ps.length === 1 ? aplicar(ps[0]) : setPlacas(ps) } catch (err) { setMsg({ ok: false, t: err.message }) }
    setBusy(false)
  }
  return (
    <div className="imp3mf">
      <label className="btn"><Icon n="subir" s={18} />{busy ? 'Leyendo…' : 'Importar .3mf'}<input type="file" accept=".3mf" hidden onChange={abrir} disabled={busy} /></label>
      <small>Proyecto laminado de Bambu Studio: llena nombre, tiempo, gramos y rollos.</small>
      {placas && (
        <div className="imp3mf-placas" role="group" aria-label="Elige la placa">
          <b>Este archivo tiene {placas.length} placas. ¿Cuál vas a imprimir?</b>
          {placas.map(p => (
            <button type="button" key={p.indice} className="btn" onClick={() => aplicar(p)}>
              Placa {p.indice}<small>{fmtDur(p.minutos)} · {fmtG(p.gramos)}</small>
              <span className="imp3mf-col">{p.filamentos.map(x => <i key={x.id} style={{ background: x.color }} title={`${x.tipo} ${x.color}`} />)}</span>
            </button>
          ))}
        </div>
      )}
      {msg && <p className={`aviso${msg.ok ? '' : ' warn'}`} role={msg.ok ? 'status' : 'alert'}>{msg.t}</p>}
    </div>
  )
}

function Chips({ placa, idx, onAbrirPedido }) {
  const l = placa.items.map(x => ({ ...x, ...idx.get(x.item_id) })).filter(x => x.pedido)
  if (!l.length) return <p className="sub p-sin">Sin renglones ligados</p>
  return (
    <div className="p-chips">
      {l.map(x => {
        const z = x.pieza_id && x.item.piezas?.find(q => q.id === x.pieza_id)
        return (
          <button key={x.pieza_id || x.item_id} className="chip-ped" onClick={e => { e.stopPropagation(); onAbrirPedido(x.pedido.id) }} title={x.item.producto}>
            {x.pedido.cliente}<b>{z ? `${x.cantidad > 1 ? `${x.cantidad}× ` : ''}${z.nombre} · ${x.item.producto}` : `${x.cantidad}× ${x.item.producto}`}</b>
          </button>
        )
      })}
    </div>
  )
}

function Filamentos({ placa, rollos, avisos }) {
  const l = (placa.filamentos || []).map(f => ({ ...f, r: rollos.get(f.rollo_id) })).filter(f => f.r)
  if (!l.length && !avisos?.length) return null
  return (
    <div className="p-fil">
      {l.length > 0 && <div className="p-chips">{l.map(f => <span key={f.rollo_id} className="chip-fil"><i style={{ background: f.r.hex }} />{f.r.color}<b>{fmtG(f.gramos)}</b></span>)}</div>}
      {avisos?.map(a => <p key={a.rollo.id} className="falta" role="alert">Falta filamento: {nombreRollo(a.rollo)} necesita {fmtG(a.necesita)} y quedan {fmtG(a.queda)}.</p>)}
    </div>
  )
}

function Imprimiendo({ p, ahora, idx, rollos, avisos, onEstado, onEditar, onDuplicar, onAbrirPedido }) {
  const total = p.minutos * 6e4, ini = new Date(p.inicio).getTime(), fin = ini + total
  const pct = total ? Math.min(100, Math.max(0, ((ahora - ini) / total) * 100)) : 0
  const resta = (fin - ahora) / 6e4
  return (
    <motion.article layout className="placa imp-ahora st-imp" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <div className="p-cab">
        <div><span className="badge st-imp"><i />Imprimiendo</span><h3>{p.nombre}</h3></div>
        <button className="icono" onClick={() => onEditar(p)} aria-label="Editar placa"><Icon n="editar" /></button>
      </div>
      {p.colores && <p className="p-col">{p.colores}</p>}
      <div className="imp-fila">
        <Impresora pct={pct} color={colorPlaca(p, [...rollos.values()]) || '#DC5620'} activa ancho={220} />
        <div className="imp-info">
          <div className="imp-pct"><b>{Math.round(pct)}</b><small>% de avance</small></div>
          <Progreso pct={pct} color={colorPlaca(p, [...rollos.values()]) || undefined} />
          <div className="p-tiempos">
            <span><small>Empezó</small><b>{fmtHora(ini)}</b></span>
            <span><small>Termina</small><b>{fmtHora(fin)}</b></span>
            <span><small>{resta >= 0 ? 'Faltan' : 'Pasado'}</small><b className={resta < 0 ? 'deb' : ''}>{fmtDur(Math.abs(resta))}</b></span>
          </div>
        </div>
      </div>
      <Chips placa={p} idx={idx} onAbrirPedido={onAbrirPedido} />
      <Filamentos placa={p} rollos={rollos} avisos={avisos} />
      <div className="p-bot">
        <button className="btn" onClick={() => onDuplicar(p)}><Icon n="copiar2" s={18} />Duplicar</button>
        <button className="btn peligro" onClick={() => onEstado(p.id, 'Falló')}><Icon n="x" s={18} />Falló</button>
        <button className="btn primario" onClick={() => onEstado(p.id, 'Terminada')}><Icon n="check" s={18} />Terminó</button>
      </div>
    </motion.article>
  )
}

function Cola({ s, n, total, idx, rollos, avisos, arrastrando, sobre, setArr, setSobre, onSoltar, onMover, onAhora, onEditar, onDuplicar, onAbrirPedido }) {
  const { p, ini, fin } = s
  return (
    <motion.article layout="position" className={`placa en-cola${arrastrando === p.id ? ' arr' : ''}${sobre === p.id && arrastrando !== p.id ? ' sobre' : ''}`}
      draggable onDragStart={e => { setArr(p.id); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', p.id) }}
      onDragEnd={() => { setArr(null); setSobre(null) }}
      onDragOver={e => { e.preventDefault(); setSobre(p.id) }} onDrop={e => { e.preventDefault(); onSoltar(p.id) }}
      onClick={() => onEditar(p)} tabIndex={0} onKeyDown={e => e.key === 'Enter' && onEditar(p)}
      initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }}>
      <span className="p-n">{n + 1}</span>
      <div className="p-cuerpo">
        <div className="p-cab">
          <h3>{p.nombre}</h3>
          <div className="p-flechas" onClick={e => e.stopPropagation()}>
            <button className="icono" disabled={n === 0} onClick={() => onMover(p.id, -1)} aria-label="Subir"><Icon n="arriba" /></button>
            <button className="icono" disabled={n === total - 1} onClick={() => onMover(p.id, 1)} aria-label="Bajar"><Icon n="abajo" /></button>
          </div>
        </div>
        {p.colores && <p className="p-col">{p.colores}</p>}
        <div className="p-meta">
          <span>{fmtDur(p.minutos)}</span><span>{num(p.gramos)} g</span>
          <span className="p-horas">{fmtHora(ini)} → {fmtHora(fin)}</span>
        </div>
        <Chips placa={p} idx={idx} onAbrirPedido={onAbrirPedido} />
        <Filamentos placa={p} rollos={rollos} avisos={avisos} />
        <div className="p-bot" onClick={e => e.stopPropagation()}>
          <button className="btn" onClick={() => onAhora(p)}><Icon n="play" s={16} />Imprimir ahora</button>
          <button className="btn" onClick={() => onDuplicar(p)}><Icon n="copiar2" s={16} />Duplicar</button>
        </div>
      </div>
    </motion.article>
  )
}

function Historial({ lista, onEstado, onEditar, onDuplicar }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <section className="panel hist">
      <button className="hist-cab" onClick={() => setAbierto(a => !a)} aria-expanded={abierto}>
        <h3>Historial <small>({lista.length})</small></h3><Icon n={abierto ? 'arriba' : 'abajo'} />
      </button>
      {abierto && (
        <ul className="hist-lista">
          {lista.map(p => (
            <li key={p.id} className={`st-${COLOR_PLACA[p.estado]}`}>
              <button className="hist-n" onClick={() => onEditar(p)}>
                <span className={`badge st-${COLOR_PLACA[p.estado]}`}><i />{p.estado}</span>
                <b>{p.nombre}</b>
                <small>{p.fin ? fmtHora(p.fin) : ''} · {fmtDur(p.minutos)} · {num(p.gramos)} g</small>
              </button>
              <button className="btn" onClick={() => onEstado(p.id, 'En cola')}>Volver a cola</button>
              <button className="btn" onClick={() => onDuplicar(p)}><Icon n="copiar2" s={16} />Duplicar</button>
              {p.estado === 'Falló' && <small className="hist-nota">{p.notas || ''}</small>}
            </li>
          ))}
          {!lista.length && <li className="sub">Aún no hay placas terminadas.</li>}
        </ul>
      )}
    </section>
  )
}

function FormPlaca({ placa, datos, onGuardar, onBorrar, onCerrar }) {
  const bloqueada = placa?.estado === 'Terminada'
  const ini = {}, iniP = {}
  placa?.items?.forEach(i => (i.pieza_id ? (iniP[i.pieza_id] = String(i.cantidad)) : (ini[i.item_id] = String(i.cantidad))))
  const [f, setF] = useState({
    nombre: placa?.nombre || '', colores: placa?.colores || '', horas: placa ? Math.floor(placa.minutos / 60) : '', min: placa ? placa.minutos % 60 : '',
    gramos: placa?.gramos ?? '', notas: placa?.notas || '',
  })
  const [sel, setSel] = useState(ini)
  const [selP, setSelP] = useState(iniP)
  const rollos = (datos.rollos || []).filter(r => r.activo || placa?.filamentos?.some(x => x.rollo_id === r.id))
  const [fil, setFil] = useState(() => (placa?.filamentos || []).map(x => ({ rollo_id: x.rollo_id, gramos: String(x.gramos) })))
  const [manual, setManual] = useState(() => (placa?.filamentos?.length || 0) > 1 || (placa?.filamentos?.length === 1 && num(placa.filamentos[0].gramos) !== num(placa.gramos)))
  const [busy, setBusy] = useState(false)
  const set = k => e => setF({ ...f, [k]: e.target.value })
  const otras = {}, otrasP = {}
  for (const x of datos.placas) if (x.id !== placa?.id && (x.estado === 'En cola' || x.estado === 'Imprimiendo')) x.items.forEach(i => (i.pieza_id ? (otrasP[i.pieza_id] = (otrasP[i.pieza_id] || 0) + i.cantidad) : (otras[i.item_id] = (otras[i.item_id] || 0) + i.cantidad)))
  const pendiente = z => z.hechas < z.cantidad || z.id in selP
  const grupos = datos.pedidos
    .filter(p => p.estado !== 'Entregado' && p.estado !== 'Cancelado' || p.items.some(i => i.id in sel || i.piezas?.some(z => z.id in selP)))
    .map(p => ({ p, items: p.items.filter(i => (tienePiezas(i) ? i.piezas.some(pendiente) : i.hechas < i.cantidad || i.id in sel)) })).filter(g => g.items.length)
  const alternar = i => setSel(s => { const n = { ...s }; i.id in n ? delete n[i.id] : (n[i.id] = String(Math.max(1, i.cantidad - i.hechas - (otras[i.id] || 0)))); return n })
  const alternarP = z => setSelP(s => { const n = { ...s }; z.id in n ? delete n[z.id] : (n[z.id] = String(Math.max(1, z.cantidad - z.hechas - (otrasP[z.id] || 0)))); return n })
  const sigue = fil.length === 1 && !manual
  const gr = (x) => (sigue ? f.gramos : x.gramos)
  const usados = new Set(fil.map(x => x.rollo_id))
  const libre = rollos.find(r => r.activo && !usados.has(r.id))
  const sumaFil = fil.reduce((t, x) => t + num(gr(x)), 0)
  const agregarFil = () => libre && setFil(l => [...l, { rollo_id: libre.id, gramos: l.length ? '' : String(f.gramos ?? '') }])
  const setFilG = (i, v) => { setManual(true); setFil(l => l.map((x, j) => (j === i ? { ...x, gramos: v } : x))) }
  const guardar = async e => {
    e.preventDefault(); setBusy(true)
    await onGuardar({
      ...(placa?.id ? { id: placa.id } : {}), nombre: f.nombre.trim(), colores: f.colores.trim() || null,
      minutos: Math.round(num(f.horas) * 60 + num(f.min)), gramos: num(f.gramos), notas: f.notas.trim() || null,
      items: [
        ...Object.entries(sel).map(([item_id, c]) => ({ item_id, cantidad: Math.max(1, Math.round(num(c, 1))) })),
        ...datos.pedidos.flatMap(p => p.items).flatMap(i => (i.piezas || []).filter(z => z.id in selP).map(z => ({ item_id: i.id, pieza_id: z.id, cantidad: Math.max(1, Math.round(num(selP[z.id], 1))) }))),
      ],
      filamentos: fil.map(x => ({ rollo_id: x.rollo_id, gramos: num(gr(x)) })),
    })
    setBusy(false)
  }
  return (
    <Modal titulo={placa?.id ? 'Editar placa' : 'Nueva placa'} onClose={onCerrar} ancho={680}>
      <form onSubmit={guardar} className="form">
        {!bloqueada && <Importar3mf rollos={datos.rollos || []} onAplicar={(p, a) => {
          setF(v => ({ ...v, nombre: p.nombre.slice(0, 120), horas: Math.floor(p.minutos / 60), min: p.minutos % 60, gramos: Math.round(p.gramos * 100) / 100,
            colores: (a.length ? a.map(x => `${x.rollo.color.toLowerCase()}${x.rollo.slot ? ` ${x.rollo.slot}` : ''}`) : p.filamentos.map(x => `${x.tipo} ${x.color}`)).join(' + ').slice(0, 300) }))
          setFil(a.map(x => ({ rollo_id: x.rollo.id, gramos: String(x.g) })))
          setManual(a.length > 1)
        }} />}
        <label>Nombre / archivo<input required maxLength={120} value={f.nombre} onChange={set('nombre')} autoFocus placeholder="12_P45_rojo_resto" /></label>
        <label>Colores y slots del AMS<input maxLength={300} value={f.colores} onChange={set('colores')} placeholder="rojo A2 + blanco A3" /></label>
        <div className="tres">
          <label>Horas<input type="number" min="0" max="300" inputMode="numeric" value={f.horas} onChange={set('horas')} /></label>
          <label>Minutos<input type="number" min="0" max="59" inputMode="numeric" value={f.min} onChange={set('min')} /></label>
          <label>Gramos<input type="number" min="0" step="any" inputMode="decimal" value={f.gramos} onChange={set('gramos')} /></label>
        </div>
        <fieldset className="renglones">
          <legend>Filamento (de qué rollo sale)</legend>
          {bloqueada && <p className="aviso">Esta placa ya está terminada: el filamento ya se descontó. Regrésala a la cola para cambiarlo.</p>}
          {fil.map((x, i) => {
            const r = rollos.find(q => q.id === x.rollo_id), g = num(gr(x)), corto = r && pesado(r) && g > num(r.restante_g) && !bloqueada
            const aplicado = placa?.filamentos?.find(q => q.rollo_id === x.rollo_id)?.aplicado
            return (
              <div key={x.rollo_id} className="fil-fila">
                <i className="muestra" style={{ background: r?.hex }} />
                <select value={x.rollo_id} disabled={bloqueada} aria-label="Rollo" onChange={e => setFil(l => l.map((y, j) => (j === i ? { ...y, rollo_id: e.target.value } : y)))}>
                  {rollos.filter(q => q.id === x.rollo_id || !usados.has(q.id)).map(q => <option key={q.id} value={q.id}>{nombreRollo(q)}{q.slot ? ` · ${q.slot}` : ''} · {pesado(q) ? fmtG(q.restante_g) : 'sin pesar'}{q.activo ? '' : ' (acabado)'}</option>)}
                </select>
                <input className="n" type="number" min="0" step="any" inputMode="decimal" value={gr(x)} disabled={bloqueada} onChange={e => setFilG(i, e.target.value)} aria-label="Gramos de este rollo" placeholder="gramos" />
                <span className="fil-g">g</span>
                {!bloqueada && <button type="button" className="icono" onClick={() => setFil(l => l.filter((_, j) => j !== i))} aria-label="Quitar rollo"><Icon n="x" s={18} /></button>}
                {corto && <small className="falta fil-nota">Solo quedan {fmtG(r.restante_g)} en este rollo.</small>}
                {bloqueada && aplicado != null && <small className="fil-nota">Descontado: {fmtG(aplicado)}</small>}
              </div>
            )
          })}
          {!bloqueada && <div className="fil-pie">
            <button type="button" className="btn" disabled={!libre} onClick={agregarFil}><Icon n="mas" s={16} />{fil.length ? 'Otro rollo' : 'Agregar rollo'}</button>
            {fil.length > 0 && Math.abs(sumaFil - num(f.gramos)) > 0.05 && <small>Suman {fmtG(sumaFil)} de {fmtG(num(f.gramos))} de la placa</small>}
            {!rollos.some(r => r.activo) && <small>Agrega tus rollos en la pestaña Filamento.</small>}
          </div>}
        </fieldset>
        <fieldset className="renglones">
          <legend>Qué lleva (pedidos pendientes; los sets se eligen pieza por pieza)</legend>
          {bloqueada && <p className="aviso">Esta placa ya está terminada: sus piezas ya se sumaron al avance. Regrésala a la cola para cambiarlas.</p>}
          {grupos.map(({ p, items }) => (
            <div key={p.id} className="pick-ped">
              <h4>{p.cliente}</h4>
              {items.map(i => {
                if (tienePiezas(i)) return (
                  <div key={i.id} className="pick-set">
                    <span className="pick-set-t"><Foto src={fotoDe(datos.productos.find(x => x.id === i.producto_id))} cls="foto mini" /><b>{i.producto}</b><small>por piezas</small></span>
                    {i.piezas.filter(pendiente).map(z => {
                      const on = z.id in selP
                      return (
                        <label key={z.id} className={`pick pick-pz${on ? ' on' : ''}`}>
                          <input type="checkbox" checked={on} disabled={bloqueada} onChange={() => alternarP(z)} />
                          <span className="pick-t"><b>{z.nombre}</b><small>{z.color ? `${z.color} · ` : ''}Faltan {z.cantidad - z.hechas} de {z.cantidad}{otrasP[z.id] ? ` · ${otrasP[z.id]} en otras placas` : ''}</small></span>
                          {on && z.cantidad > 1 && <input className="n" type="number" min="1" max={z.cantidad} inputMode="numeric" value={selP[z.id]} disabled={bloqueada} onClick={e => e.stopPropagation()} onChange={e => setSelP(s => ({ ...s, [z.id]: e.target.value }))} aria-label={`Cantidad de ${z.nombre} en esta placa`} />}
                        </label>
                      )
                    })}
                  </div>
                )
                const on = i.id in sel, falta = i.cantidad - i.hechas
                return (
                  <label key={i.id} className={`pick${on ? ' on' : ''}`}>
                    <input type="checkbox" checked={on} disabled={bloqueada} onChange={() => alternar(i)} />
                    <Foto src={fotoDe(datos.productos.find(x => x.id === i.producto_id))} cls="foto mini" />
                    <span className="pick-t"><b>{i.producto}</b><small>Faltan {falta} de {i.cantidad}{otras[i.id] ? ` · ${otras[i.id]} en otras placas` : ''}{i.personalizacion ? ` · ${i.personalizacion}` : ''}</small></span>
                    {on && <input className="n" type="number" min="1" max={i.cantidad} inputMode="numeric" value={sel[i.id]} disabled={bloqueada} onClick={e => e.stopPropagation()} onChange={e => setSel(s => ({ ...s, [i.id]: e.target.value }))} aria-label="Cantidad en esta placa" />}
                  </label>
                )
              })}
            </div>
          ))}
          {!grupos.length && <p className="sub">No hay piezas pendientes.</p>}
        </fieldset>
        <label>Notas<textarea rows="2" maxLength={2000} value={f.notas} onChange={set('notas')} /></label>
        <div className="form-pie">
          {placa?.id && <button type="button" className="btn peligro" onClick={() => onBorrar(placa)}><Icon n="basura" s={18} />Borrar</button>}
          <span className="esp" />
          <button type="button" className="btn" onClick={onCerrar}>Cancelar</button>
          <button className="btn primario" disabled={busy}>{busy ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </form>
    </Modal>
  )
}

export default function ColaVista({ datos, onEstado, onGuardar, onBorrar, onOrden, onDuplicar, onAbrirPedido }) {
  const [ahora, setAhora] = useState(Date.now)
  const [ed, setEd] = useState(null)
  const [arr, setArr] = useState(null)
  const [sobre, setSobre] = useState(null)
  useEffect(() => { const t = setInterval(() => setAhora(Date.now()), 15000); return () => clearInterval(t) }, [])
  const margen = datos.ajustes.margen_placas ?? 40
  const idx = indiceItems(datos)
  const rollos = new Map((datos.rollos || []).map(r => [r.id, r]))
  const avisos = avisosFilamento(datos)
  const imp = datos.placas.filter(p => p.estado === 'Imprimiendo' && p.inicio).sort((a, b) => a.inicio.localeCompare(b.inicio))
  const cadena = cadenaCola(datos.placas, ahora, margen)
  const hist = datos.placas.filter(p => p.estado === 'Terminada' || p.estado === 'Falló').sort((a, b) => (b.fin || '').localeCompare(a.fin || ''))
  const minTot = cadena.reduce((s, c) => s + c.p.minutos, 0), gTot = cadena.reduce((s, c) => s + num(c.p.gramos), 0)
  const ids = cadena.map(c => c.p.id)

  const mover = (id, d) => {
    const i = ids.indexOf(id), j = i + d
    if (j < 0 || j >= ids.length) return
    const n = [...ids]; [n[i], n[j]] = [n[j], n[i]]; onOrden(n)
  }
  const soltar = hacia => {
    if (arr && arr !== hacia) { const n = ids.filter(x => x !== arr); n.splice(n.indexOf(hacia) + (ids.indexOf(arr) < ids.indexOf(hacia) ? 1 : 0), 0, arr); onOrden(n) }
    setArr(null); setSobre(null)
  }
  const ahoraYa = p => { if (!imp.length || confirm('Ya hay una placa imprimiendo. ¿Empezar esta también?')) onEstado(p.id, 'Imprimiendo') }
  const cerrar = () => setEd(null)

  return (
    <div>
      <div className="enc">
        <div><h1>Cola</h1><p className="sub">Placas por imprimir, con horario estimado (margen de {margen} min entre placas)</p></div>
        <button className="btn primario" onClick={() => setEd({})}><Icon n="mas" s={18} />Nueva placa</button>
      </div>
      <div className="kpis cola-kpis">
        <div className="kpi k-naranja"><small>En cola</small><b>{cadena.length} {cadena.length === 1 ? 'placa' : 'placas'}</b></div>
        <div className="kpi k-verde"><small>Horas de impresión</small><b>{(minTot / 60).toLocaleString('es-MX', { maximumFractionDigits: 1 })} h</b></div>
        <div className="kpi k-gris"><small>Filamento</small><b>{Math.round(gTot).toLocaleString('es-MX')} g</b></div>
        <div className="kpi k-tinta"><small>Todo listo hacia</small><b className="kpi-f">{cadena.length ? fmtHora(cadena[cadena.length - 1].fin) : imp.length ? fmtHora(new Date(imp[0].inicio).getTime() + imp[0].minutos * 6e4) : '—'}</b></div>
      </div>
      {avisos.size > 0 && <p className="aviso warn" role="alert">{avisos.size === 1 ? 'Una placa no alcanza' : `${avisos.size} placas no alcanzan`} con el filamento que queda. Revisa las marcadas en la cola o pesa tus rollos en Filamento.</p>}
      {imp.length > 0 ? imp.map(p => <Imprimiendo key={p.id} p={p} ahora={ahora} idx={idx} rollos={rollos} avisos={avisos.get(p.id)} onEstado={onEstado} onEditar={setEd} onDuplicar={onDuplicar} onAbrirPedido={onAbrirPedido} />)
        : <p className="aviso">No hay nada imprimiendo. {cadena.length ? 'Pulsa «Imprimir ahora» en la primera placa de la cola.' : ''}</p>}
      <h2 className="sec">Siguientes</h2>
      {cadena.length ? (
        <div className="cola-lista">
          <AnimatePresence initial={false}>
            {cadena.map((s, n) => <Cola key={s.p.id} s={s} n={n} total={cadena.length} idx={idx} rollos={rollos} avisos={avisos.get(s.p.id)} arrastrando={arr} sobre={sobre} setArr={setArr} setSobre={setSobre}
              onSoltar={soltar} onMover={mover} onAhora={ahoraYa} onEditar={setEd} onDuplicar={onDuplicar} onAbrirPedido={onAbrirPedido} />)}
          </AnimatePresence>
        </div>
      ) : <Vacio titulo="Cola vacía" texto="Agrega las placas que vas a laminar y a imprimir, con sus piezas y tiempos." accion={<button className="btn primario" onClick={() => setEd({})}><Icon n="mas" s={18} />Nueva placa</button>} />}
      <Mantenimiento datos={datos} />
      {hist.length > 0 && <Historial lista={hist} onEstado={onEstado} onEditar={setEd} onDuplicar={onDuplicar} />}
      <AnimatePresence>
        {ed && <FormPlaca key={ed.id || 'nueva'} placa={ed.id ? ed : null} datos={datos} onCerrar={cerrar}
          onGuardar={async p => { if (await onGuardar(p)) cerrar() }}
          onBorrar={async p => { if (confirm(`¿Borrar la placa «${p.nombre}»?${p.estado === 'Terminada' ? ' Se resta lo que sumó a los pedidos.' : ''}`)) { await onBorrar(p.id); cerrar() } }} />}
      </AnimatePresence>
    </div>
  )
}
