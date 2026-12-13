-- Capa 3D v4: sets con piezas (avance pieza por pieza).
-- Solo cosas nuevas dentro del schema capa3d y funciones public.capa3d_*. Idempotente. Ejecutar como postgres.
-- Reemplaza (create or replace) capa3d_datos, capa3d_guardar_producto, capa3d_guardar_pedido, capa3d_avance_item,
-- capa3d_guardar_placa, capa3d_estado_placa y capa3d.revertir_placa.
-- Correr DESPUÉS de capa3d.sql / migracion-cola-fotos.sql / migracion-filamento.sql.
--
-- Modelo: un renglón (pedido_items) puede tener piezas (item_piezas). Si las tiene, el avance sale de ellas y
-- pedido_items.hechas se mantiene sincronizado = sets completos (mínimo de floor(hechas_pieza * cantidad_renglon / cantidad_pieza)),
-- así que vale cantidad solo cuando TODAS las piezas están completas. Finanzas y la cola siguen leyendo hechas.

-- 1) Tablas nuevas
create table if not exists capa3d.item_piezas (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references capa3d.pedido_items (id) on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 80),
  cantidad int not null default 1 check (cantidad > 0 and cantidad <= 1000),
  hechas int not null default 0 check (hechas >= 0),
  orden int not null default 0,
  color text check (char_length(color) <= 40),
  check (hechas <= cantidad)
);
create index if not exists item_piezas_item_idx on capa3d.item_piezas (item_id);

create table if not exists capa3d.producto_piezas (
  id uuid primary key default gen_random_uuid(),
  producto_id uuid not null references capa3d.productos (id) on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 80),
  cantidad int not null default 1 check (cantidad > 0 and cantidad <= 1000),
  color text check (char_length(color) <= 40),
  orden int not null default 0
);
create index if not exists producto_piezas_prod_idx on capa3d.producto_piezas (producto_id);

alter table capa3d.item_piezas enable row level security;
alter table capa3d.producto_piezas enable row level security;
revoke all on capa3d.item_piezas from public, anon, authenticated;
revoke all on capa3d.producto_piezas from public, anon, authenticated;

-- 2) placa_items: liga opcional a una pieza (item_id se conserva: es el renglón de la pieza).
-- La llave primaria (placa_id, item_id) deja de servir: una placa puede llevar varias piezas del mismo renglón.
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'capa3d' and table_name = 'placa_items' and column_name = 'pieza_id') then
    alter table capa3d.placa_items drop constraint if exists placa_items_pkey;
    alter table capa3d.placa_items add column pieza_id uuid references capa3d.item_piezas (id) on delete cascade;
  end if;
end $$;
create unique index if not exists placa_items_item_uq on capa3d.placa_items (placa_id, item_id) where pieza_id is null;
create unique index if not exists placa_items_pieza_uq on capa3d.placa_items (placa_id, pieza_id) where pieza_id is not null;
create index if not exists placa_items_pieza_idx on capa3d.placa_items (pieza_id) where pieza_id is not null;

-- 3) Interna: recalcula pedido_items.hechas de los renglones que tienen piezas.
create or replace function capa3d.sincronizar_hechas(p_items uuid[])
returns void language plpgsql security definer
set search_path = capa3d, public, extensions as $$
begin
  update capa3d.pedido_items i set hechas = least(i.cantidad, greatest((
      select min(floor(z.hechas * i.cantidad::numeric / z.cantidad))::int from capa3d.item_piezas z where z.item_id = i.id), 0))
    where i.id = any(coalesce(p_items, '{}'::uuid[])) and exists (select 1 from capa3d.item_piezas z where z.item_id = i.id);
  update capa3d.pedidos set actualizado = now()
    where id in (select pedido_id from capa3d.pedido_items where id = any(coalesce(p_items, '{}'::uuid[])));
end $$;
revoke all on function capa3d.sincronizar_hechas(uuid[]) from public, anon, authenticated;

-- Resta de hechas lo que una placa Terminada había sumado (piezas y renglones sin piezas).
create or replace function capa3d.revertir_placa(p_id uuid)
returns void language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v_items uuid[];
begin
  select coalesce(array_agg(distinct pi.item_id), '{}') into v_items from capa3d.placa_items pi where pi.placa_id = p_id and pi.aplicado > 0;
  update capa3d.item_piezas z set hechas = greatest(z.hechas - pi.aplicado, 0)
    from capa3d.placa_items pi where pi.placa_id = p_id and pi.pieza_id = z.id and pi.aplicado > 0;
  update capa3d.pedido_items i set hechas = greatest(i.hechas - pi.aplicado, 0)
    from capa3d.placa_items pi where pi.placa_id = p_id and pi.pieza_id is null and pi.item_id = i.id and pi.aplicado > 0
      and not exists (select 1 from capa3d.item_piezas z where z.item_id = i.id);
  perform capa3d.sincronizar_hechas(v_items);
  update capa3d.pedidos set actualizado = now()
    where id in (select pedido_id from capa3d.pedido_items where id = any(v_items));
  update capa3d.placa_items set aplicado = 0 where placa_id = p_id and aplicado > 0;
end $$;
revoke all on function capa3d.revertir_placa(uuid) from public, anon, authenticated;

-- 4) Funciones existentes que cambian
create or replace function public.capa3d_datos(p_clave text)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave);
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  return jsonb_build_object(
    'ajustes', (select jsonb_build_object('costo_kg', a.costo_kg, 'costo_hora', a.costo_hora,
                  'meta_ganancia', a.meta_ganancia, 'margen_placas', a.margen_placas, 'alerta_g', a.alerta_g) from capa3d.ajustes a where a.id = 1),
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
    'rollos', coalesce((select jsonb_agg(to_jsonb(r) order by r.activo desc, r.material, r.color, r.creado) from capa3d.rollos r), '[]'::jsonb)
  );
end $$;

-- Plantilla de piezas del producto. Solo se toca si el cliente manda 'piezas' (una app vieja no las borra).
create or replace function public.capa3d_guardar_producto(p_clave text, p_producto jsonb)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave); v_id uuid; v_ids uuid[];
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
  if p_producto ? 'piezas' then
    select coalesce(array_agg(nullif(z->>'id', '')::uuid) filter (where nullif(z->>'id', '') is not null), '{}')
      into v_ids from jsonb_array_elements(coalesce(p_producto->'piezas', '[]'::jsonb)) z where trim(coalesce(z->>'nombre', '')) <> '';
    delete from capa3d.producto_piezas where producto_id = v_id and id <> all(v_ids);
    insert into capa3d.producto_piezas (id, producto_id, nombre, cantidad, color, orden)
    select coalesce(nullif(z.value->>'id', '')::uuid, gen_random_uuid()), v_id, trim(z.value->>'nombre'), c.cant,
           nullif(trim(z.value->>'color'), ''), z.n::int
    from jsonb_array_elements(coalesce(p_producto->'piezas', '[]'::jsonb)) with ordinality as z(value, n),
         lateral (select least(greatest(coalesce(nullif(z.value->>'cantidad', '')::int, 1), 1), 1000) as cant) c
    where trim(coalesce(z.value->>'nombre', '')) <> ''
    on conflict (id) do update set nombre = excluded.nombre, cantidad = excluded.cantidad, color = excluded.color, orden = excluded.orden
    where capa3d.producto_piezas.producto_id = v_id;
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- Renglones y sus piezas: upsert por id (se conservan las ligas con placas); solo se borra lo que ya no viene.
create or replace function public.capa3d_guardar_pedido(p_clave text, p_pedido jsonb)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare
  v text := capa3d.verificar(p_clave); v_id uuid; v_ids uuid[]; v_item uuid; v_cant int; v_pz uuid[]; v_sync uuid[] := '{}'; e record;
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

  -- Renglones: se conservan los que ya existen (con sus placa_items y piezas) y solo se borran los que ya no vienen.
  select coalesce(array_agg(nullif(x->>'id', '')::uuid) filter (where nullif(x->>'id', '') is not null), '{}')
    into v_ids from jsonb_array_elements(coalesce(p_pedido->'items', '[]'::jsonb)) x
    where coalesce(trim(x->>'producto'), '') <> '';
  delete from capa3d.pedido_items where pedido_id = v_id and id <> all(v_ids);
  for e in
    select t.value, t.n from jsonb_array_elements(coalesce(p_pedido->'items', '[]'::jsonb)) with ordinality as t(value, n)
    where coalesce(trim(t.value->>'producto'), '') <> ''
  loop
    v_cant := greatest(coalesce(nullif(e.value->>'cantidad', '')::int, 1), 1);
    v_item := coalesce(nullif(e.value->>'id', '')::uuid, gen_random_uuid());
    insert into capa3d.pedido_items (id, pedido_id, producto_id, producto, cantidad, personalizacion, precio_unitario, hechas, orden)
    values (v_item, v_id, (select p.id from capa3d.productos p where p.id = nullif(e.value->>'producto_id', '')::uuid),
            trim(e.value->>'producto'), v_cant, nullif(trim(e.value->>'personalizacion'), ''),
            nullif(e.value->>'precio_unitario', '')::numeric,
            least(greatest(coalesce(nullif(e.value->>'hechas', '')::int, 0), 0), v_cant), e.n::int)
    on conflict (id) do update set producto_id = excluded.producto_id, producto = excluded.producto,
      cantidad = excluded.cantidad, personalizacion = excluded.personalizacion,
      precio_unitario = excluded.precio_unitario, hechas = excluded.hechas, orden = excluded.orden
    where capa3d.pedido_items.pedido_id = v_id;
    -- Piezas del renglón (solo si el cliente manda 'piezas'; [] las quita todas y el renglón vuelve a avance manual).
    if e.value ? 'piezas' and exists (select 1 from capa3d.pedido_items where id = v_item and pedido_id = v_id) then
      select coalesce(array_agg(nullif(z->>'id', '')::uuid) filter (where nullif(z->>'id', '') is not null), '{}')
        into v_pz from jsonb_array_elements(coalesce(e.value->'piezas', '[]'::jsonb)) z where trim(coalesce(z->>'nombre', '')) <> '';
      delete from capa3d.item_piezas where item_id = v_item and id <> all(v_pz);
      insert into capa3d.item_piezas (id, item_id, nombre, cantidad, hechas, orden, color)
      select coalesce(nullif(z.value->>'id', '')::uuid, gen_random_uuid()), v_item, trim(z.value->>'nombre'), c.cant,
             least(greatest(coalesce(nullif(z.value->>'hechas', '')::int, 0), 0), c.cant), z.n::int, nullif(trim(z.value->>'color'), '')
      from jsonb_array_elements(coalesce(e.value->'piezas', '[]'::jsonb)) with ordinality as z(value, n),
           lateral (select least(greatest(coalesce(nullif(z.value->>'cantidad', '')::int, 1), 1), 1000) as cant) c
      where trim(coalesce(z.value->>'nombre', '')) <> ''
      on conflict (id) do update set nombre = excluded.nombre, cantidad = excluded.cantidad,
        hechas = least(excluded.hechas, excluded.cantidad), orden = excluded.orden, color = excluded.color
      where capa3d.item_piezas.item_id = v_item;
      -- Si bajó la cantidad de una pieza, lo repartido a placas no puede pasarse.
      update capa3d.placa_items pi set cantidad = least(pi.cantidad, z.cantidad), aplicado = least(pi.aplicado, z.cantidad)
        from capa3d.item_piezas z where z.id = pi.pieza_id and z.item_id = v_item and (pi.cantidad > z.cantidad or pi.aplicado > z.cantidad);
      v_sync := v_sync || v_item;
    end if;
  end loop;
  perform capa3d.sincronizar_hechas(v_sync);
  -- Si bajó la cantidad de un renglón sin piezas, el reparto de las placas no puede pasarse.
  update capa3d.placa_items pi set cantidad = least(pi.cantidad, i.cantidad), aplicado = least(pi.aplicado, i.cantidad)
    from capa3d.pedido_items i where i.id = pi.item_id and pi.pieza_id is null and i.pedido_id = v_id and (pi.cantidad > i.cantidad or pi.aplicado > i.cantidad);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- Avance manual de un renglón sin piezas (con piezas se avanza por pieza).
create or replace function public.capa3d_avance_item(p_clave text, p_item_id uuid, p_hechas int)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave);
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  if exists (select 1 from capa3d.item_piezas where item_id = p_item_id) then return jsonb_build_object('error', 'piezas'); end if;
  update capa3d.pedido_items set hechas = least(greatest(coalesce(p_hechas, 0), 0), cantidad) where id = p_item_id;
  update capa3d.pedidos set actualizado = now() where id = (select pedido_id from capa3d.pedido_items where id = p_item_id);
  return jsonb_build_object('ok', true);
end $$;

-- Avance de una pieza (tope: su cantidad). Recalcula el renglón.
create or replace function public.capa3d_avance_pieza(p_clave text, p_pieza_id uuid, p_hechas int)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave); v_item uuid;
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  update capa3d.item_piezas set hechas = least(greatest(coalesce(p_hechas, 0), 0), cantidad) where id = p_pieza_id
    returning item_id into v_item;
  if not found then return jsonb_build_object('error', 'pieza'); end if;
  perform capa3d.sincronizar_hechas(array[v_item]);
  return jsonb_build_object('ok', true);
end $$;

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
  -- Una placa Terminada ya repartió su avance y su filamento: sus renglones y rollos no se tocan desde aquí.
  if v_est is distinct from 'Terminada' then
    delete from capa3d.placa_items where placa_id = v_id;
    -- Renglones sin piezas (si el renglón ya tiene piezas, se liga por pieza y esta fila se ignora).
    insert into capa3d.placa_items (placa_id, item_id, cantidad)
    select distinct on (i.id) v_id, i.id,
           least(greatest(coalesce(nullif(e.value->>'cantidad', '')::int, 1), 1), i.cantidad)
    from jsonb_array_elements(coalesce(p_placa->'items', '[]'::jsonb)) as e(value)
    join capa3d.pedido_items i on i.id = nullif(e.value->>'item_id', '')::uuid
    where nullif(e.value->>'pieza_id', '') is null
      and not exists (select 1 from capa3d.item_piezas z where z.item_id = i.id)
    order by i.id;
    -- Piezas: item_id sale de la pieza, no del cliente.
    insert into capa3d.placa_items (placa_id, item_id, pieza_id, cantidad)
    select distinct on (z.id) v_id, z.item_id, z.id,
           least(greatest(coalesce(nullif(e.value->>'cantidad', '')::int, 1), 1), z.cantidad)
    from jsonb_array_elements(coalesce(p_placa->'items', '[]'::jsonb)) as e(value)
    join capa3d.item_piezas z on z.id = nullif(e.value->>'pieza_id', '')::uuid
    order by z.id;
    -- Solo si el cliente manda 'filamentos' (una app vieja no los borra).
    if p_placa ? 'filamentos' then
      delete from capa3d.placa_filamentos where placa_id = v_id;
      insert into capa3d.placa_filamentos (placa_id, rollo_id, gramos)
      select v_id, r.id, sum(greatest(coalesce(nullif(e.value->>'gramos', '')::numeric, 0), 0))
      from jsonb_array_elements(coalesce(p_placa->'filamentos', '[]'::jsonb)) as e(value)
      join capa3d.rollos r on r.id = nullif(e.value->>'rollo_id', '')::uuid
      group by r.id;
    end if;
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.capa3d_estado_placa(p_clave text, p_id uuid, p_estado text)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave); v_est text; v_items uuid[];
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  if p_estado not in ('En cola','Imprimiendo','Terminada','Falló') then return jsonb_build_object('error', 'estado'); end if;
  select estado into v_est from capa3d.placas where id = p_id for update;
  if not found then return jsonb_build_object('error', 'placa'); end if;
  if v_est = p_estado then return jsonb_build_object('ok', true); end if;
  if v_est = 'Terminada' then
    perform capa3d.revertir_placa(p_id);
    perform capa3d.revertir_filamento(p_id);
  end if;
  if p_estado = 'Terminada' then
    -- Piezas: suman a item_piezas.hechas (tope = cantidad de la pieza) y se recalcula el renglón.
    update capa3d.placa_items pi set aplicado = greatest(least(pi.cantidad, z.cantidad - z.hechas), 0)
      from capa3d.item_piezas z where pi.placa_id = p_id and pi.pieza_id = z.id;
    update capa3d.item_piezas z set hechas = z.hechas + pi.aplicado
      from capa3d.placa_items pi where pi.placa_id = p_id and pi.pieza_id = z.id and pi.aplicado > 0;
    -- Renglones sin piezas: como antes.
    update capa3d.placa_items pi set aplicado = greatest(least(pi.cantidad, i.cantidad - i.hechas), 0)
      from capa3d.pedido_items i where pi.placa_id = p_id and pi.pieza_id is null and i.id = pi.item_id
        and not exists (select 1 from capa3d.item_piezas z where z.item_id = i.id);
    update capa3d.pedido_items i set hechas = i.hechas + pi.aplicado
      from capa3d.placa_items pi where pi.placa_id = p_id and pi.pieza_id is null and pi.item_id = i.id and pi.aplicado > 0;
    select coalesce(array_agg(distinct item_id), '{}') into v_items from capa3d.placa_items where placa_id = p_id and pieza_id is not null and aplicado > 0;
    perform capa3d.sincronizar_hechas(v_items);
    update capa3d.pedidos set actualizado = now()
      where id in (select i.pedido_id from capa3d.placa_items pi join capa3d.pedido_items i on i.id = pi.item_id
                   where pi.placa_id = p_id and pi.aplicado > 0);
    perform capa3d.aplicar_filamento(p_id);
  end if;
  update capa3d.placas set estado = p_estado,
    inicio = case p_estado when 'En cola' then null when 'Imprimiendo' then now() else coalesce(inicio, now()) end,
    fin = case when p_estado in ('En cola','Imprimiendo') then null
               when estado in ('Terminada','Falló') then coalesce(fin, now()) else now() end
  where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- 5) Permisos: fuera de PUBLIC/authenticated, solo anon ejecuta las de la app.
revoke all on function public.capa3d_datos(text) from public, anon, authenticated;
revoke all on function public.capa3d_guardar_producto(text, jsonb) from public, anon, authenticated;
revoke all on function public.capa3d_guardar_pedido(text, jsonb) from public, anon, authenticated;
revoke all on function public.capa3d_avance_item(text, uuid, int) from public, anon, authenticated;
revoke all on function public.capa3d_avance_pieza(text, uuid, int) from public, anon, authenticated;
revoke all on function public.capa3d_guardar_placa(text, jsonb) from public, anon, authenticated;
revoke all on function public.capa3d_estado_placa(text, uuid, text) from public, anon, authenticated;

grant execute on function public.capa3d_datos(text) to anon;
grant execute on function public.capa3d_guardar_producto(text, jsonb) to anon;
grant execute on function public.capa3d_guardar_pedido(text, jsonb) to anon;
grant execute on function public.capa3d_avance_item(text, uuid, int) to anon;
grant execute on function public.capa3d_avance_pieza(text, uuid, int) to anon;
grant execute on function public.capa3d_guardar_placa(text, jsonb) to anon;
grant execute on function public.capa3d_estado_placa(text, uuid, text) to anon;
