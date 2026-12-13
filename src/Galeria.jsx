import { useCallback, useEffect, useState } from 'react'
import './negocio.css'
import { api } from './api'
import { useSesion } from './ctx'
import { reducirFoto } from './foto'
import { Icon } from './ui'

export const MAX_PUBLICAS = 24, MAX_PEDIDO = 4

function useFotos() {
  const { clave, aviso } = useSesion()
  const [fotos, setFotos] = useState(null)
  const cargar = useCallback(async () => { try { setFotos(await api.galeria(clave)) } catch (e) { aviso(e.message); setFotos([]) } }, [clave, aviso])
  useEffect(() => { cargar() }, [cargar])
  return { fotos, cargar, clave, aviso }
}

// Reduce (máx. 480 px, webp) y sube hasta `cupo` fotos; se detiene en el primer error.
async function subir(files, extra, { clave, aviso }, cupo) {
  let n = 0
  for (const f of [...files].slice(0, cupo)) {
    try { await api.guardarGaleria(clave, { foto_data: await reducirFoto(f), publico: true, ...extra }); n++ } catch (e) { aviso(e.message); break }
  }
  return n
}

function Subir({ cupo, texto, onFiles, busy }) {
  return (
    <label className={`btn${busy || cupo <= 0 ? ' off' : ''}`}><Icon n="camara" s={18} />{busy ? 'Subiendo…' : texto}
      <input type="file" accept="image/*" multiple hidden disabled={busy || cupo <= 0} onChange={e => { const f = e.target.files; e.target.value = ''; f?.length && onFiles(f) }} />
    </label>
  )
}

// En el detalle de un pedido entregado: 1 a 4 fotos del trabajo.
export function GaleriaPedido({ ped }) {
  const g = useFotos(), [busy, setBusy] = useState(false)
  const mias = (g.fotos || []).filter(f => f.pedido_id === ped.id), cupo = MAX_PEDIDO - mias.length
  const agregar = async files => { setBusy(true); const n = await subir(files, { pedido_id: ped.id }, g, cupo); await g.cargar(); n && g.aviso(n === 1 ? 'Foto agregada a la galería' : `${n} fotos agregadas a la galería`); setBusy(false) }
  const borrar = async f => { if (!confirm('¿Quitar esta foto de la galería?')) return; try { await api.borrarGaleria(g.clave, f.id); await g.cargar() } catch (e) { g.aviso(e.message) } }
  return (
    <section className="gal-ped" aria-label="Fotos del trabajo">
      <div className="t-fila"><h3>Fotos del trabajo</h3><small>{mias.length}/{MAX_PEDIDO} · salen en «Trabajos entregados» del catálogo</small></div>
      {mias.length > 0 && <ul className="gal-mini">{mias.map(f => <li key={f.id}><img src={f.foto_data} alt={f.descripcion || 'Trabajo entregado'} /><button className="gal-x" aria-label="Quitar foto" onClick={() => borrar(f)}><Icon n="x" s={14} /></button></li>)}</ul>}
      <Subir cupo={cupo} busy={busy} texto={mias.length ? 'Agregar más fotos' : 'Subir fotos del trabajo'} onFiles={agregar} />
      {cupo <= 0 && <small>Ya tiene las 4 fotos permitidas.</small>}
    </section>
  )
}

// En Ajustes: todas las fotos, con descripción, visibilidad y borrado.
export function GaleriaAdmin() {
  const g = useFotos(), [busy, setBusy] = useState(false)
  const fotos = g.fotos || [], pub = fotos.filter(f => f.publico).length
  const guardar = async (f, cambio) => { try { await api.guardarGaleria(g.clave, { id: f.id, ...cambio }); await g.cargar() } catch (e) { g.aviso(e.message); g.cargar() } }
  const agregar = async files => { setBusy(true); const n = await subir(files, {}, g, MAX_PUBLICAS - pub); await g.cargar(); n && g.aviso(`${n} ${n === 1 ? 'foto agregada' : 'fotos agregadas'}`); setBusy(false) }
  return (
    <section className="panel" aria-label="Galería de trabajos">
      <div className="t-fila"><h3>Galería de trabajos</h3><small className={pub >= MAX_PUBLICAS ? 'deb' : ''}>{pub}/{MAX_PUBLICAS} públicas</small></div>
      <p className="sub gal-ayuda">Fotos de trabajos entregados para la sección «Trabajos entregados» del catálogo. Se reducen a 480 px para que la página cargue rápido. También las puedes subir desde un pedido entregado.</p>
      {g.fotos == null ? <p className="sub">Cargando…</p> : fotos.length > 0 && (
        <ul className="gal-grid">
          {fotos.map(f => (
            <li key={f.id} className={f.publico ? '' : 'oculta'}>
              <img src={f.foto_data} alt={f.descripcion || 'Trabajo entregado'} />
              <input defaultValue={f.descripcion || ''} maxLength={200} placeholder="Descripción (opcional)" aria-label="Descripción de la foto" onBlur={e => e.target.value.trim() !== (f.descripcion || '') && guardar(f, { descripcion: e.target.value.trim() })} />
              <div className="gal-acc">
                <label className="switch"><input type="checkbox" role="switch" checked={f.publico} onChange={e => guardar(f, { publico: e.target.checked })} /><span className="sw" aria-hidden="true" /><b>{f.publico ? 'Pública' : 'Oculta'}</b></label>
                <button className="icono" aria-label="Borrar foto" onClick={async () => { if (confirm('¿Borrar esta foto de la galería?')) { try { await api.borrarGaleria(g.clave, f.id); g.cargar() } catch (e) { g.aviso(e.message) } } }}><Icon n="basura" s={18} /></button>
              </div>
              {f.pedido_id && <small className="gal-ped-t">De un pedido entregado</small>}
            </li>
          ))}
        </ul>
      )}
      <Subir cupo={MAX_PUBLICAS - pub} busy={busy} texto="Agregar fotos" onFiles={agregar} />
      {pub >= MAX_PUBLICAS && <small>Llegaste al máximo: oculta o borra una para subir otra.</small>}
    </section>
  )
}
