-- Capa 3D v2: fotos de producto + cola de impresión por placas.
-- Solo cosas nuevas dentro del schema capa3d y funciones public.capa3d_*. Idempotente. Ejecutar como postgres.
-- Reemplaza (create or replace) capa3d_datos, capa3d_guardar_producto, capa3d_guardar_pedido y capa3d_guardar_ajustes.
-- guardar_pedido ahora hace upsert de renglones: el delete+insert de antes borraría placa_items por el cascade.

-- 1) Columnas nuevas
alter table capa3d.productos add column if not exists foto_data text
  constraint productos_foto_data_chk check (char_length(foto_data) <= 200000 and foto_data ~ '^data:image/(webp|jpeg|png|svg\+xml)[;,]');
alter table capa3d.ajustes add column if not exists margen_placas int not null default 40
  constraint ajustes_margen_placas_chk check (margen_placas between 0 and 600);

-- 2) Tablas nuevas
create table if not exists capa3d.placas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(nombre) between 1 and 120),
  colores text check (char_length(colores) <= 300),
  minutos int not null default 0 check (minutos >= 0 and minutos <= 20000),
  gramos numeric not null default 0 check (gramos >= 0),
  estado text not null default 'En cola' check (estado in ('En cola','Imprimiendo','Terminada','Falló')),
  orden int not null default 0,
  inicio timestamptz,
  fin timestamptz,
  notas text check (char_length(notas) <= 2000),
  creado timestamptz not null default now()
);
create index if not exists placas_estado_orden_idx on capa3d.placas (estado, orden);

create table if not exists capa3d.placa_items (
  placa_id uuid not null references capa3d.placas (id) on delete cascade,
  item_id uuid not null references capa3d.pedido_items (id) on delete cascade,
  cantidad int not null default 1 check (cantidad > 0),
  aplicado int not null default 0 check (aplicado >= 0),
  primary key (placa_id, item_id)
);
create index if not exists placa_items_item_idx on capa3d.placa_items (item_id);

alter table capa3d.placas enable row level security;
alter table capa3d.placa_items enable row level security;
revoke all on capa3d.placas from public, anon, authenticated;
revoke all on capa3d.placa_items from public, anon, authenticated;

-- 3) Funciones existentes que cambian
create or replace function public.capa3d_datos(p_clave text)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave);
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  return jsonb_build_object(
    'ajustes', (select jsonb_build_object('costo_kg', a.costo_kg, 'costo_hora', a.costo_hora,
                  'meta_ganancia', a.meta_ganancia, 'margen_placas', a.margen_placas) from capa3d.ajustes a where a.id = 1),
    'productos', coalesce((select jsonb_agg(to_jsonb(p) order by p.nombre) from capa3d.productos p), '[]'::jsonb),
    'pedidos', coalesce((
      select jsonb_agg(
        to_jsonb(x) || jsonb_build_object('items', coalesce((
          select jsonb_agg((to_jsonb(i) - 'pedido_id') order by i.orden, i.id)
          from capa3d.pedido_items i where i.pedido_id = x.id), '[]'::jsonb))
        order by x.entrega nulls last, x.creado)
      from capa3d.pedidos x), '[]'::jsonb),
    'placas', coalesce((
      select jsonb_agg(
        to_jsonb(x) || jsonb_build_object('items', coalesce((
          select jsonb_agg(jsonb_build_object('item_id', pi.item_id, 'cantidad', pi.cantidad, 'aplicado', pi.aplicado) order by pi.item_id)
          from capa3d.placa_items pi where pi.placa_id = x.id), '[]'::jsonb))
        order by x.orden, x.creado)
      from capa3d.placas x), '[]'::jsonb)
  );
end $$;

create or replace function public.capa3d_guardar_producto(p_clave text, p_producto jsonb)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave); v_id uuid;
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  if coalesce(trim(p_producto->>'nombre'), '') = '' then return jsonb_build_object('error', 'nombre'); end if;
  v_id := coalesce(nullif(p_producto->>'id', '')::uuid, gen_random_uuid());
  insert into capa3d.productos (id, nombre, foto, foto_data, precio, gramos, horas, otros)
  values (v_id, trim(p_producto->>'nombre'), nullif(trim(p_producto->>'foto'), ''), nullif(p_producto->>'foto_data', ''),
          nullif(p_producto->>'precio', '')::numeric, nullif(p_producto->>'gramos', '')::numeric,
          nullif(p_producto->>'horas', '')::numeric, nullif(p_producto->>'otros', '')::numeric)
  on conflict (id) do update set nombre = excluded.nombre, foto = excluded.foto, foto_data = excluded.foto_data,
    precio = excluded.precio, gramos = excluded.gramos, horas = excluded.horas, otros = excluded.otros;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.capa3d_guardar_pedido(p_clave text, p_pedido jsonb)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave); v_id uuid; v_ids uuid[];
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  if coalesce(trim(p_pedido->>'cliente'), '') = '' then return jsonb_build_object('error', 'cliente'); end if;
  v_id := coalesce(nullif(p_pedido->>'id', '')::uuid, gen_random_uuid());
  insert into capa3d.pedidos (id, cliente, telefono, entrega, estado, anticipo, pagado, notas)
  values (v_id, trim(p_pedido->>'cliente'), nullif(trim(p_pedido->>'telefono'), ''),
          nullif(p_pedido->>'entrega', '')::date, coalesce(nullif(p_pedido->>'estado', ''), 'Pendiente'),
          coalesce(nullif(p_pedido->>'anticipo', '')::numeric, 0), coalesce(nullif(p_pedido->>'pagado', '')::numeric, 0),
          nullif(trim(p_pedido->>'notas'), ''))
  on conflict (id) do update set cliente = excluded.cliente, telefono = excluded.telefono,
    entrega = excluded.entrega, estado = excluded.estado, anticipo = excluded.anticipo,
    pagado = excluded.pagado, notas = excluded.notas, actualizado = now();

  -- Renglones: se conservan los que ya existen (con sus placa_items) y solo se borran los que ya no vienen.
  select coalesce(array_agg(nullif(e->>'id', '')::uuid) filter (where nullif(e->>'id', '') is not null), '{}')
    into v_ids from jsonb_array_elements(coalesce(p_pedido->'items', '[]'::jsonb)) e
    where coalesce(trim(e->>'producto'), '') <> '';
  delete from capa3d.pedido_items where pedido_id = v_id and id <> all(v_ids);
  insert into capa3d.pedido_items (id, pedido_id, producto_id, producto, cantidad, personalizacion, precio_unitario, hechas, orden)
  select coalesce(nullif(e.value->>'id', '')::uuid, gen_random_uuid()), v_id,
         (select p.id from capa3d.productos p where p.id = nullif(e.value->>'producto_id', '')::uuid),
         trim(e.value->>'producto'), c.cant, nullif(trim(e.value->>'personalizacion'), ''),
         nullif(e.value->>'precio_unitario', '')::numeric,
         least(greatest(coalesce(nullif(e.value->>'hechas', '')::int, 0), 0), c.cant), e.n::int
  from jsonb_array_elements(coalesce(p_pedido->'items', '[]'::jsonb)) with ordinality as e(value, n),
       lateral (select greatest(coalesce(nullif(e.value->>'cantidad', '')::int, 1), 1) as cant) c
  where coalesce(trim(e.value->>'producto'), '') <> ''
  on conflict (id) do update set producto_id = excluded.producto_id, producto = excluded.producto,
    cantidad = excluded.cantidad, personalizacion = excluded.personalizacion,
    precio_unitario = excluded.precio_unitario, hechas = excluded.hechas, orden = excluded.orden
  where capa3d.pedido_items.pedido_id = v_id;
  -- Si bajó la cantidad de un renglón, el reparto de las placas no puede pasarse.
  update capa3d.placa_items pi set cantidad = least(pi.cantidad, i.cantidad), aplicado = least(pi.aplicado, i.cantidad)
    from capa3d.pedido_items i where i.id = pi.item_id and i.pedido_id = v_id and (pi.cantidad > i.cantidad or pi.aplicado > i.cantidad);
  return jsonb_build_object('ok', true, 'id', v_id);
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
    margen_placas = least(greatest(coalesce(nullif(p_ajustes->>'margen_placas', '')::int, margen_placas), 0), 600)
  where id = 1;
  return jsonb_build_object('ok', true);
end $$;

-- 4) Cola de placas
-- Resta de hechas lo que una placa Terminada había sumado. Interna: sin acceso de la API.
create or replace function capa3d.revertir_placa(p_id uuid)
returns void language plpgsql security definer
set search_path = capa3d, public, extensions as $$
begin
  update capa3d.pedido_items i set hechas = greatest(i.hechas - pi.aplicado, 0)
    from capa3d.placa_items pi where pi.placa_id = p_id and pi.item_id = i.id and pi.aplicado > 0;
  update capa3d.pedidos set actualizado = now()
    where id in (select i.pedido_id from capa3d.placa_items pi join capa3d.pedido_items i on i.id = pi.item_id
                 where pi.placa_id = p_id and pi.aplicado > 0);
  update capa3d.placa_items set aplicado = 0 where placa_id = p_id and aplicado > 0;
end $$;
revoke all on function capa3d.revertir_placa(uuid) from public, anon, authenticated;

create or replace function public.capa3d_guardar_placa(p_clave text, p_placa jsonb)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave); v_id uuid; v_est text;
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  if coalesce(trim(p_placa->>'nombre'), '') = '' then return jsonb_build_object('error', 'nombre'); end if;
  v_id := coalesce(nullif(p_placa->>'id', '')::uuid, gen_random_uuid());
  select estado into v_est from capa3d.placas where id = v_id for update;
  insert into capa3d.placas (id, nombre, colores, minutos, gramos, notas, orden)
  values (v_id, trim(p_placa->>'nombre'), nullif(trim(p_placa->>'colores'), ''),
          greatest(coalesce(nullif(p_placa->>'minutos', '')::int, 0), 0),
          greatest(coalesce(nullif(p_placa->>'gramos', '')::numeric, 0), 0),
          nullif(trim(p_placa->>'notas'), ''),
          coalesce((select max(orden) + 1 from capa3d.placas), 1))
  on conflict (id) do update set nombre = excluded.nombre, colores = excluded.colores, minutos = excluded.minutos,
    gramos = excluded.gramos, notas = excluded.notas;
  -- Una placa Terminada ya repartió su avance: sus renglones no se tocan desde aquí.
  if v_est is distinct from 'Terminada' then
    delete from capa3d.placa_items where placa_id = v_id;
    insert into capa3d.placa_items (placa_id, item_id, cantidad)
    select distinct on (i.id) v_id, i.id,
           least(greatest(coalesce(nullif(e.value->>'cantidad', '')::int, 1), 1), i.cantidad)
    from jsonb_array_elements(coalesce(p_placa->'items', '[]'::jsonb)) as e(value)
    join capa3d.pedido_items i on i.id = nullif(e.value->>'item_id', '')::uuid
    order by i.id;
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.capa3d_borrar_placa(p_clave text, p_id uuid)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave);
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  perform 1 from capa3d.placas where id = p_id for update;
  perform capa3d.revertir_placa(p_id);
  delete from capa3d.placas where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- Cambia el estado. Al entrar a Terminada suma a hechas (tope cantidad); al salir de Terminada lo resta. Todo en una transacción.
create or replace function public.capa3d_estado_placa(p_clave text, p_id uuid, p_estado text)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave); v_est text;
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  if p_estado not in ('En cola','Imprimiendo','Terminada','Falló') then return jsonb_build_object('error', 'estado'); end if;
  select estado into v_est from capa3d.placas where id = p_id for update;
  if not found then return jsonb_build_object('error', 'placa'); end if;
  if v_est = p_estado then return jsonb_build_object('ok', true); end if;
  if v_est = 'Terminada' then perform capa3d.revertir_placa(p_id); end if;
  if p_estado = 'Terminada' then
    update capa3d.placa_items pi set aplicado = greatest(least(pi.cantidad, i.cantidad - i.hechas), 0)
      from capa3d.pedido_items i where pi.placa_id = p_id and i.id = pi.item_id;
    update capa3d.pedido_items i set hechas = i.hechas + pi.aplicado
      from capa3d.placa_items pi where pi.placa_id = p_id and pi.item_id = i.id and pi.aplicado > 0;
    update capa3d.pedidos set actualizado = now()
      where id in (select i.pedido_id from capa3d.placa_items pi join capa3d.pedido_items i on i.id = pi.item_id
                   where pi.placa_id = p_id and pi.aplicado > 0);
  end if;
  update capa3d.placas set estado = p_estado,
    inicio = case p_estado when 'En cola' then null when 'Imprimiendo' then now() else coalesce(inicio, now()) end,
    fin = case when p_estado in ('En cola','Imprimiendo') then null
               when estado in ('Terminada','Falló') then coalesce(fin, now()) else now() end
  where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.capa3d_orden_placas(p_clave text, p_ids uuid[])
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave);
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  update capa3d.placas p set orden = t.n::int
    from unnest(coalesce(p_ids, '{}'::uuid[])) with ordinality as t(id, n)
    where p.id = t.id;
  return jsonb_build_object('ok', true);
end $$;

-- 5) Permisos: fuera de PUBLIC/authenticated, solo anon ejecuta las de la app.
revoke all on function public.capa3d_datos(text) from public, anon, authenticated;
revoke all on function public.capa3d_guardar_producto(text, jsonb) from public, anon, authenticated;
revoke all on function public.capa3d_guardar_pedido(text, jsonb) from public, anon, authenticated;
revoke all on function public.capa3d_guardar_ajustes(text, jsonb) from public, anon, authenticated;
revoke all on function public.capa3d_guardar_placa(text, jsonb) from public, anon, authenticated;
revoke all on function public.capa3d_borrar_placa(text, uuid) from public, anon, authenticated;
revoke all on function public.capa3d_estado_placa(text, uuid, text) from public, anon, authenticated;
revoke all on function public.capa3d_orden_placas(text, uuid[]) from public, anon, authenticated;

grant execute on function public.capa3d_datos(text) to anon;
grant execute on function public.capa3d_guardar_producto(text, jsonb) to anon;
grant execute on function public.capa3d_guardar_pedido(text, jsonb) to anon;
grant execute on function public.capa3d_guardar_ajustes(text, jsonb) to anon;
grant execute on function public.capa3d_guardar_placa(text, jsonb) to anon;
grant execute on function public.capa3d_borrar_placa(text, uuid) to anon;
grant execute on function public.capa3d_estado_placa(text, uuid, text) to anon;
grant execute on function public.capa3d_orden_placas(text, uuid[]) to anon;
