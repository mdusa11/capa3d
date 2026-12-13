import { num } from './calc'
import { Icon } from './ui'

export const COLORES = ['blanco', 'negro', 'rojo', 'verde', 'café', 'piel', 'azul', 'dorado', 'gris']
export const piezaNueva = () => ({ _k: Math.random(), nombre: '', cantidad: 1, color: '', hechas: 0 })
export const aForm = l => (l || []).map(z => ({ ...z, _k: z.id || Math.random(), color: z.color || '' }))
export const aApi = l => (l || []).filter(z => z.nombre.trim()).map(({ _k, _por, ...z }) => ({ ...z, nombre: z.nombre.trim(), cantidad: Math.max(1, Math.round(num(z.cantidad, 1))), color: z.color?.trim() || null }))
// Copia la plantilla del producto al renglón, multiplicada por su cantidad (_por permite reescalar si cambia la cantidad).
export const desdePlantilla = (prod, cant) => (prod?.piezas || []).map(z => ({ _k: Math.random(), nombre: z.nombre, color: z.color || '', cantidad: z.cantidad * Math.max(1, num(cant, 1)), _por: z.cantidad, hechas: 0 }))

export function PiezasEditor({ lista, onChange, mover = false, rotulo = 'Cantidad' }) {
  const set = (k, campo, v) => onChange(lista.map(z => (z._k === k ? { ...z, [campo]: v, ...(campo === 'cantidad' ? { _por: undefined } : {}) } : z)))
  const sube = (n, d) => { const l = [...lista]; [l[n], l[n + d]] = [l[n + d], l[n]]; onChange(l) }
  return (
    <div className="piezas-ed">
      <datalist id="colores-pieza">{COLORES.map(c => <option key={c} value={c} />)}</datalist>
      {lista.map((z, n) => (
        <div key={z._k} className="pieza-fila">
          <input className="pz-n" placeholder="Pieza (Árbol, Sillón…)" maxLength={80} value={z.nombre} onChange={e => set(z._k, 'nombre', e.target.value)} aria-label="Nombre de la pieza" />
          <input className="pz-c" type="number" min="1" max="1000" inputMode="numeric" value={z.cantidad} onChange={e => set(z._k, 'cantidad', e.target.value)} aria-label={rotulo} title={rotulo} />
          <input className="pz-col" list="colores-pieza" maxLength={40} placeholder="Color" value={z.color} onChange={e => set(z._k, 'color', e.target.value)} aria-label="Color de la pieza" />
          <span className="pz-acc">
            {mover && <button type="button" className="icono" disabled={n === 0} onClick={() => sube(n, -1)} aria-label="Subir pieza"><Icon n="arriba" s={18} /></button>}
            {mover && <button type="button" className="icono" disabled={n === lista.length - 1} onClick={() => sube(n, 1)} aria-label="Bajar pieza"><Icon n="abajo" s={18} /></button>}
            <button type="button" className="icono" onClick={() => onChange(lista.filter(x => x._k !== z._k))} aria-label="Quitar pieza"><Icon n="x" s={18} /></button>
          </span>
        </div>
      ))}
      <button type="button" className="btn" onClick={() => onChange([...lista, piezaNueva()])}><Icon n="mas" s={16} />{lista.length ? 'Otra pieza' : 'Agregar pieza'}</button>
    </div>
  )
}
