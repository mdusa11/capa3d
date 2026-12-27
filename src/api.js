import { createClient } from '@supabase/supabase-js'
import { SUPABASE_URL, SUPABASE_KEY } from './config'
import { crearDemo } from './demo'

export const DEMO = new URLSearchParams(location.search).has('demo')
const sb = DEMO ? null : createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } })

const MSG = {
  clave: 'Clave incorrecta',
  bloqueado: 'Demasiados intentos. Espera 15 minutos.',
  nombre: 'Falta el nombre',
  cliente: 'Falta el cliente',
  placa: 'La placa ya no existe',
  material: 'Falta el material',
  color: 'Falta el color',
  rollo: 'El rollo ya no existe',
  sinpeso: 'Primero pesa el rollo',
  gramos: 'Revisa los gramos',
  slot: 'Slot no válido',
  pedido: 'El pedido ya no existe',
  pieza: 'La pieza ya no existe',
  cotizacion: 'La cotización ya no existe',
  renglones: 'Faltan los renglones de la cotización',
  piezas: 'Ese renglón se avanza por piezas',
  monto: 'Revisa el monto',
  forma: 'Forma de pago no válida',
  pago: 'El pago ya no existe',
  concepto: 'Falta el concepto',
  categoria: 'Categoría no válida',
  foto: 'La foto no sirve o es muy pesada',
  galeria_llena: 'Ya hay 24 fotos públicas. Oculta o borra alguna.',
  galeria_pedido: 'Un pedido admite hasta 4 fotos',
  suscripcion: 'El navegador no dio una suscripción válida',
  solicitud: 'La solicitud ya no existe',
  meta: 'Revisa la meta: producto o categoría, unidades y fechas',
  tipo: 'Tipo de mantenimiento no válido',
  intervalo: 'Pon cada cuántas horas o días toca',
}

async function rpc(fn, args) {
  const { data, error } = await sb.rpc(fn, args)
  if (error) throw new Error('No se pudo conectar. Revisa tu internet e inténtalo de nuevo.')
  if (data?.error) {
    const e = new Error(MSG[data.error] || 'Error al guardar')
    e.codigo = data.error
    throw e
  }
  return data
}

const ERR_IA = {
  clave: 'Tu sesión ya no es válida. Vuelve a entrar.',
  bloqueado: MSG.bloqueado,
  sin_llave: 'Falta conectar la llave de Claude en el servidor.',
  llave: 'La llave de Claude no es válida o se acabó el crédito.',
  limite: 'Muchas preguntas seguidas. Espera un minuto.',
  adjunto: 'Algún archivo es muy pesado o no es foto ni PDF.',
  pesado: 'Los archivos pesan demasiado juntos. Manda menos a la vez.',
}
async function asistente(c, mensajes, adjuntos, modelo, esfuerzo, signal) {
  let r
  try {
    r = await fetch(`${SUPABASE_URL}/functions/v1/capa3d-asistente`, {
      method: 'POST', headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' }, signal,
      body: JSON.stringify({ clave: c, mensajes, adjuntos: adjuntos?.length ? adjuntos : undefined, modelo, esfuerzo }),
    })
  } catch (e) { if (e?.name === 'AbortError') throw e; throw new Error('No se pudo conectar. Revisa tu internet e inténtalo de nuevo.') }
  const d = await r.json().catch(() => ({}))
  if (!r.ok || d.error) { const e = new Error(ERR_IA[d.error] || 'El asistente no pudo responder. Inténtalo otra vez.'); e.codigo = d.error; throw e }
  return d
}

const demo = DEMO ? crearDemo() : null

export const api = DEMO
  ? demo
  : {
      asistente,
      consumo: c => rpc('capa3d_consumo', { p_clave: c }),
      login: async clave => {
        const { data, error } = await sb.rpc('capa3d_login', { p_clave: clave })
        if (error) throw new Error('No se pudo conectar. Revisa tu internet e inténtalo de nuevo.')
        return data === true
      },
      crearSesion: (c, nombre) => rpc('capa3d_crear_sesion', { p_clave: c, p_nombre: nombre }),
      cerrarSesion: t => rpc('capa3d_cerrar_sesion', { p_token: t }),
      cerrarSesiones: c => rpc('capa3d_cerrar_sesiones', { p_clave: c }),
      datos: c => rpc('capa3d_datos', { p_clave: c }),
      guardarProducto: (c, p) => rpc('capa3d_guardar_producto', { p_clave: c, p_producto: p }),
      borrarProducto: (c, id) => rpc('capa3d_borrar_producto', { p_clave: c, p_id: id }),
      guardarPedido: (c, p) => rpc('capa3d_guardar_pedido', { p_clave: c, p_pedido: p }),
      borrarPedido: (c, id) => rpc('capa3d_borrar_pedido', { p_clave: c, p_id: id }),
      estadoPedido: (c, id, e) => rpc('capa3d_estado_pedido', { p_clave: c, p_id: id, p_estado: e }),
      avanceItem: (c, id, h) => rpc('capa3d_avance_item', { p_clave: c, p_item_id: id, p_hechas: h }),
      guardarCotizacion: (c, q) => rpc('capa3d_guardar_cotizacion', { p_clave: c, p_cot: q }),
      estadoCotizacion: (c, id, e) => rpc('capa3d_estado_cotizacion', { p_clave: c, p_id: id, p_estado: e }),
      borrarCotizacion: (c, id) => rpc('capa3d_borrar_cotizacion', { p_clave: c, p_id: id }),
      avancePieza: (c, id, h) => rpc('capa3d_avance_pieza', { p_clave: c, p_pieza_id: id, p_hechas: h }),
      guardarPlaca: (c, p) => rpc('capa3d_guardar_placa', { p_clave: c, p_placa: p }),
      borrarPlaca: (c, id) => rpc('capa3d_borrar_placa', { p_clave: c, p_id: id }),
      estadoPlaca: (c, id, e) => rpc('capa3d_estado_placa', { p_clave: c, p_id: id, p_estado: e }),
      ordenPlacas: (c, ids) => rpc('capa3d_orden_placas', { p_clave: c, p_ids: ids }),
      guardarRollo: (c, r) => rpc('capa3d_guardar_rollo', { p_clave: c, p_rollo: r }),
      borrarRollo: (c, id) => rpc('capa3d_borrar_rollo', { p_clave: c, p_id: id }),
      ajustarRollo: (c, id, modo, g) => rpc('capa3d_ajustar_rollo', { p_clave: c, p_id: id, p_modo: modo, p_gramos: g }),
      rolloNuevo: (c, id) => rpc('capa3d_rollo_nuevo', { p_clave: c, p_id: id }),
      condonar: (c, id, m) => rpc('capa3d_condonar', { p_clave: c, p_id: id, p_monto: m }),
      suscribirPush: (c, sub) => rpc('capa3d_push_suscribir', { p_clave: c, p_sub: sub }),
      quitarPush: (c, endpoint) => rpc('capa3d_push_quitar', { p_clave: c, p_endpoint: endpoint }),
      pago: (c, id, pagado) => rpc('capa3d_pago', { p_clave: c, p_id: id, p_pagado: pagado }),
      registrarPago: (c, id, monto, forma, nota) => rpc('capa3d_registrar_pago', { p_clave: c, p_pedido: id, p_monto: monto, p_forma: forma, p_nota: nota || null }),
      borrarPago: (c, id) => rpc('capa3d_borrar_pago', { p_clave: c, p_id: id }),
      guardarGasto: (c, g) => rpc('capa3d_guardar_gasto', { p_clave: c, p_gasto: g }),
      borrarGasto: (c, id) => rpc('capa3d_borrar_gasto', { p_clave: c, p_id: id }),
      guardarCliente: (c, x) => rpc('capa3d_guardar_cliente', { p_clave: c, p_cliente: x }),
      borrarCliente: (c, id) => rpc('capa3d_borrar_cliente', { p_clave: c, p_id: id }),
      galeria: async c => (await rpc('capa3d_galeria', { p_clave: c })).fotos,
      guardarGaleria: (c, f) => rpc('capa3d_guardar_galeria', { p_clave: c, p_foto: f }),
      borrarGaleria: (c, id) => rpc('capa3d_borrar_galeria', { p_clave: c, p_id: id }),
      guardarAjustes: (c, a) => rpc('capa3d_guardar_ajustes', { p_clave: c, p_ajustes: a }),
      estadoSolicitud: (c, id, e) => rpc('capa3d_estado_solicitud', { p_clave: c, p_id: id, p_estado: e }),
      guardarMeta: (c, m) => rpc('capa3d_guardar_meta', { p_clave: c, p_meta: m }),
      borrarMeta: (c, id) => rpc('capa3d_borrar_meta', { p_clave: c, p_id: id }),
      guardarMant: (c, m) => rpc('capa3d_guardar_mant', { p_clave: c, p_mant: m }),
      borrarMant: (c, id) => rpc('capa3d_borrar_mant', { p_clave: c, p_id: id }),
      guardarMantTarea: (c, t) => rpc('capa3d_guardar_mant_tarea', { p_clave: c, p_tarea: t }),
    }
