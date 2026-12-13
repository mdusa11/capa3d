-- Capa 3D v5: Cotizador (cotizaciones guardadas + defaults de precio en Ajustes).
-- Solo cosas nuevas dentro del schema capa3d y funciones public.capa3d_*. Idempotente. Ejecutar como postgres.
-- Reemplaza (create or replace) capa3d_datos y capa3d_guardar_ajustes.
-- Correr DESPUÉS de capa3d.sql / migracion-cola-fotos.sql / migracion-filamento.sql / migracion-piezas.sql.

-- 1) Defaults del cotizador en ajustes
alter table capa3d.ajustes add column if not exists margen_obj int not null default 60
  constraint ajustes_margen_obj_chk check (margen_obj between 0 and 95);
alter table capa3d.ajustes add column if not exists redondeo int not null default 5
  constraint ajustes_redondeo_chk check (redondeo in (0, 5, 10));
alter table capa3d.ajustes add column if not exists anticipo_pct int not null default 50
  constraint ajustes_anticipo_pct_chk check (anticipo_pct between 0 and 100);

-- 2) Tabla nueva. renglones/config son jsonb que arma la app (precios, gramos, horas, piezas); el total se guarda aparte para listar.
create table if not exists capa3d.cotizaciones (
  id uuid primary key default gen_random_uuid(),
  cliente text not null default 'Sin nombre' check (char_length(cliente) between 1 and 120),
  telefono text check (char_length(telefono) <= 40),
  renglones jsonb not null default '[]'::jsonb check (jsonb_typeof(renglones) = 'array' and pg_column_size(renglones) <= 200000),
  config jsonb not null default '{}'::jsonb check (jsonb_typeof(config) = 'object' and pg_column_size(config) <= 20000),
  total numeric not null default 0 check (total >= 0),
  estado text not null default 'Enviada' check (estado in ('Enviada','Aceptada','Rechazada')),
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now()
);
create index if not exists cotizaciones_creado_idx on capa3d.cotizaciones (creado desc);
alter table capa3d.cotizaciones enable row level security;
revoke all on capa3d.cotizaciones from public, anon, authenticated;

-- 3) Funciones existentes que cambian
create or replace function public.capa3d_datos(p_clave text)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave);
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  return jsonb_build_object(
    'ajustes', (select jsonb_build_object('costo_kg', a.costo_kg, 'costo_hora', a.costo_hora,
                  'meta_ganancia', a.meta_ganancia, 'margen_placas', a.margen_placas, 'alerta_g', a.alerta_g,
                  'margen_obj', a.margen_obj, 'redondeo', a.redondeo, 'anticipo_pct', a.anticipo_pct) from capa3d.ajustes a where a.id = 1),
    'productos', coalesce((
      select jsonb_agg(to_jsonb(p) || jsonb_build_object('piezas', coalesce((
          select jsonb_agg(jsonb_build_object('id', z.id, 'nombre', z.nombre, 'cantidad', z.cantidad, 'color', z.color) order by z.orden, z.id)
          from capa3d.producto_piezas z where z.producto_id = p.id), '[]'::jsonb))
        order by p.nombre)
      from capa3d.productos p), '[]'::jsonb),
    'pedidos', coalesce((
      select jsonb_agg(
        to_jsonb(x) || jsonb_build_object('items', coalesce((
          select jsonb_agg((to_jsonb(i) - 'pedido_id') || jsonb_build_object('piezas', coalesce((
              select jsonb_agg(jsonb_build_object('id', z.id, 'nombre', z.nombre, 'cantidad', z.cantidad, 'hechas', z.hechas, 'color', z.color) order by z.orden, z.id)
              from capa3d.item_piezas z where z.item_id = i.id), '[]'::jsonb))
            order by i.orden, i.id)
          from capa3d.pedido_items i where i.pedido_id = x.id), '[]'::jsonb))
        order by x.entrega nulls last, x.creado)
      from capa3d.pedidos x), '[]'::jsonb),
    'placas', coalesce((
      select jsonb_agg(
        to_jsonb(x) || jsonb_build_object(
          'items', coalesce((
            select jsonb_agg(jsonb_build_object('item_id', pi.item_id, 'pieza_id', pi.pieza_id, 'cantidad', pi.cantidad, 'aplicado', pi.aplicado) order by pi.item_id, pi.pieza_id)
            from capa3d.placa_items pi where pi.placa_id = x.id), '[]'::jsonb),
          'filamentos', coalesce((
            select jsonb_agg(jsonb_build_object('rollo_id', f.rollo_id, 'gramos', f.gramos, 'aplicado', f.aplicado) order by f.rollo_id)
            from capa3d.placa_filamentos f where f.placa_id = x.id), '[]'::jsonb))
        order by x.orden, x.creado)
      from capa3d.placas x), '[]'::jsonb),
    'rollos', coalesce((select jsonb_agg(to_jsonb(r) order by r.activo desc, r.material, r.color, r.creado) from capa3d.rollos r), '[]'::jsonb),
    'cotizaciones', coalesce((select jsonb_agg(to_jsonb(c) order by c.creado desc) from capa3d.cotizaciones c), '[]'::jsonb)
  );
end $$;

create or replace function public.capa3d_guardar_ajustes(p_clave text, p_ajustes jsonb)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave);
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  update capa3d.ajustes set
    costo_kg = coalesce(nullif(p_ajustes->>'costo_kg', '')::numeric, costo_kg),
    costo_hora = coalesce(nullif(p_ajustes->>'costo_hora', '')::numeric, costo_hora),
    meta_ganancia = coalesce(nullif(p_ajustes->>'meta_ganancia', '')::numeric, meta_ganancia),
    margen_placas = least(greatest(coalesce(nullif(p_ajustes->>'margen_placas', '')::int, margen_placas), 0), 600),
    alerta_g = least(greatest(coalesce(nullif(p_ajustes->>'alerta_g', '')::int, alerta_g), 0), 5000),
    margen_obj = least(greatest(coalesce(nullif(p_ajustes->>'margen_obj', '')::int, margen_obj), 0), 95),
    redondeo = case when nullif(p_ajustes->>'redondeo', '')::int in (0, 5, 10) then nullif(p_ajustes->>'redondeo', '')::int else redondeo end,
    anticipo_pct = least(greatest(coalesce(nullif(p_ajustes->>'anticipo_pct', '')::int, anticipo_pct), 0), 100)
  where id = 1;
  return jsonb_build_object('ok', true);
end $$;

-- 4) Cotizaciones
create or replace function public.capa3d_guardar_cotizacion(p_clave text, p_cot jsonb)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave); v_id uuid;
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  if jsonb_typeof(p_cot->'renglones') is distinct from 'array' then return jsonb_build_object('error', 'renglones'); end if;
  v_id := coalesce(nullif(p_cot->>'id', '')::uuid, gen_random_uuid());
  insert into capa3d.cotizaciones (id, cliente, telefono, renglones, config, total, estado)
  values (v_id, coalesce(nullif(trim(p_cot->>'cliente'), ''), 'Sin nombre'), nullif(trim(p_cot->>'telefono'), ''),
          p_cot->'renglones', coalesce(case when jsonb_typeof(p_cot->'config') = 'object' then p_cot->'config' end, '{}'::jsonb),
          greatest(coalesce(nullif(p_cot->>'total', '')::numeric, 0), 0),
          case when p_cot->>'estado' in ('Enviada','Aceptada','Rechazada') then p_cot->>'estado' else 'Enviada' end)
  on conflict (id) do update set cliente = excluded.cliente, telefono = excluded.telefono, renglones = excluded.renglones,
    config = excluded.config, total = excluded.total,
    estado = case when p_cot ? 'estado' then excluded.estado else capa3d.cotizaciones.estado end, actualizado = now();
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.capa3d_estado_cotizacion(p_clave text, p_id uuid, p_estado text)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave);
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  if p_estado not in ('Enviada','Aceptada','Rechazada') then return jsonb_build_object('error', 'estado'); end if;
  update capa3d.cotizaciones set estado = p_estado, actualizado = now() where id = p_id;
  if not found then return jsonb_build_object('error', 'cotizacion'); end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.capa3d_borrar_cotizacion(p_clave text, p_id uuid)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave);
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  delete from capa3d.cotizaciones where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- 5) Permisos: fuera de PUBLIC/authenticated, solo anon ejecuta las de la app.
revoke all on function public.capa3d_datos(text) from public, anon, authenticated;
revoke all on function public.capa3d_guardar_ajustes(text, jsonb) from public, anon, authenticated;
revoke all on function public.capa3d_guardar_cotizacion(text, jsonb) from public, anon, authenticated;
revoke all on function public.capa3d_estado_cotizacion(text, uuid, text) from public, anon, authenticated;
revoke all on function public.capa3d_borrar_cotizacion(text, uuid) from public, anon, authenticated;

grant execute on function public.capa3d_datos(text) to anon;
grant execute on function public.capa3d_guardar_ajustes(text, jsonb) to anon;
grant execute on function public.capa3d_guardar_cotizacion(text, jsonb) to anon;
grant execute on function public.capa3d_estado_cotizacion(text, uuid, text) to anon;
grant execute on function public.capa3d_borrar_cotizacion(text, uuid) to anon;
