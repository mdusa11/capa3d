-- Capa 3D v8: negocio. Historial de pagos, gastos, clientes, seguimiento público y galería de trabajos.
-- Solo cosas nuevas dentro del schema capa3d y funciones public.capa3d_*. Idempotente. Ejecutar como postgres.
-- Reemplaza (create or replace, misma firma) capa3d_datos, capa3d_guardar_pedido, capa3d_pago, capa3d_guardar_cotizacion y capa3d_catalogo.
-- Correr DESPUÉS de capa3d.sql / migracion-*.sql anteriores. Ya está integrado al final de capa3d.sql.
--
-- Pagos: pedidos.pagado queda como suma de capa3d.pagos (la sincroniza el servidor). capa3d_pago(total) sigue igual para la app
-- vieja: ajusta los pagos (agrega la diferencia o recorta los más recientes). Migración: cada pedido con pagado > 0 y sin pagos
-- recibe un pago «Saldo previo» con fecha = actualizado.
-- Seguimiento: capa3d_seguimiento(token) es pública (sin clave, grant solo a anon). Devuelve únicamente ese pedido: estado,
-- avance, entrega, productos con cantidad y personalización, total, pagado y saldo. Nunca costos, cliente ni otros pedidos.
-- Galería: capa3d_catalogo() agrega hasta 24 fotos públicas (solo foto y descripción).

-- 1) Tablas nuevas
create table if not exists capa3d.clientes (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(nombre) between 1 and 120),
  telefono text check (char_length(telefono) <= 40),
  notas text check (char_length(notas) <= 2000),
  creado timestamptz not null default now()
);
create index if not exists clientes_nombre_idx on capa3d.clientes (lower(nombre));

alter table capa3d.pedidos add column if not exists cliente_id uuid references capa3d.clientes (id) on delete set null;
alter table capa3d.cotizaciones add column if not exists cliente_id uuid references capa3d.clientes (id) on delete set null;
-- Volátil: cada pedido existente recibe su propio uuid al agregar la columna.
alter table capa3d.pedidos add column if not exists token_seguimiento uuid not null default gen_random_uuid();
create unique index if not exists pedidos_token_uq on capa3d.pedidos (token_seguimiento);
create index if not exists pedidos_cliente_idx on capa3d.pedidos (cliente_id) where cliente_id is not null;

create table if not exists capa3d.pagos (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references capa3d.pedidos (id) on delete cascade,
  monto numeric not null check (monto > 0 and monto <= 10000000),
  fecha timestamptz not null default now(),
  forma text not null default 'Efectivo' check (forma in ('Efectivo','Transferencia','Tarjeta','Otro')),
  nota text check (char_length(nota) <= 300)
);
create index if not exists pagos_pedido_idx on capa3d.pagos (pedido_id);
create index if not exists pagos_fecha_idx on capa3d.pagos (fecha);

create table if not exists capa3d.gastos (
  id uuid primary key default gen_random_uuid(),
  fecha date not null default current_date,
  concepto text not null check (char_length(concepto) between 1 and 120),
  categoria text not null default 'Otro' check (categoria in ('Filamento','Refacciones','Luz','Envíos','Herramientas','Publicidad','Otro')),
  monto numeric not null check (monto > 0 and monto <= 10000000),
  nota text check (char_length(nota) <= 300),
  creado timestamptz not null default now()
);
create index if not exists gastos_fecha_idx on capa3d.gastos (fecha);

create table if not exists capa3d.galeria (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid references capa3d.pedidos (id) on delete set null,
  foto_data text not null check (char_length(foto_data) <= 200000 and foto_data ~ '^data:image/(webp|jpeg|png)[;,]'),
  descripcion text check (char_length(descripcion) <= 200),
  publico boolean not null default true,
  orden int not null default 0,
  creado timestamptz not null default now()
);
create index if not exists galeria_pedido_idx on capa3d.galeria (pedido_id) where pedido_id is not null;
create index if not exists galeria_publico_idx on capa3d.galeria (orden, creado desc) where publico;

alter table capa3d.clientes enable row level security;
alter table capa3d.pagos enable row level security;
alter table capa3d.gastos enable row level security;
alter table capa3d.galeria enable row level security;
revoke all on capa3d.clientes from public, anon, authenticated;
revoke all on capa3d.pagos from public, anon, authenticated;
revoke all on capa3d.gastos from public, anon, authenticated;
revoke all on capa3d.galeria from public, anon, authenticated;

-- 2) Datos: saldo previo y clientes sugeridos (solo donde falta; no renombra pedidos)
insert into capa3d.pagos (pedido_id, monto, fecha, forma, nota)
select p.id, p.pagado - coalesce(s.t, 0), p.actualizado, 'Otro', 'Saldo previo'
from capa3d.pedidos p
left join (select pedido_id, sum(monto) as t from capa3d.pagos group by pedido_id) s on s.pedido_id = p.id
where p.pagado > coalesce(s.t, 0);

with n as (
  select p.id, p.creado, nullif(trim(p.telefono), '') as telefono, trim(x.m[1]) as nombre
  from capa3d.pedidos p,
       lateral (select regexp_match(p.cliente, '^\s*Pedido\s+\d+\s*[-–—]\s*(.+?)\s*$', 'i') as m) x
  where p.cliente_id is null and x.m is not null
), nuevos as (
  select distinct on (lower(nombre)) nombre, telefono from n order by lower(nombre), (telefono is null), creado
)
insert into capa3d.clientes (nombre, telefono)
select nu.nombre, nu.telefono from nuevos nu
where not exists (select 1 from capa3d.clientes c where lower(c.nombre) = lower(nu.nombre));

update capa3d.pedidos p set cliente_id = c.id
from (select p2.id, trim((regexp_match(p2.cliente, '^\s*Pedido\s+\d+\s*[-–—]\s*(.+?)\s*$', 'i'))[1]) as nombre
      from capa3d.pedidos p2 where p2.cliente_id is null) n
join capa3d.clientes c on lower(c.nombre) = lower(n.nombre)
where p.id = n.id and p.cliente_id is null;

-- 3) Internas: mantienen pedidos.pagado = suma de pagos
create or replace function capa3d.sync_pagado(p_id uuid)
returns void language plpgsql security definer
set search_path = capa3d, public, extensions as $$
begin
  update capa3d.pedidos set pagado = coalesce((select sum(g.monto) from capa3d.pagos g where g.pedido_id = p_id), 0), actualizado = now()
    where id = p_id;
end $$;
revoke all on function capa3d.sync_pagado(uuid) from public, anon, authenticated;

-- Deja el total pagado en p_total: agrega la diferencia como pago nuevo o recorta los pagos más recientes.
create or replace function capa3d.fijar_pagado(p_id uuid, p_total numeric, p_forma text, p_nota text)
returns void language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v_dif numeric; r record;
begin
  v_dif := round(greatest(coalesce(p_total, 0), 0), 2) - coalesce((select sum(g.monto) from capa3d.pagos g where g.pedido_id = p_id), 0);
  if v_dif > 0 then
    insert into capa3d.pagos (pedido_id, monto, forma, nota) values (p_id, v_dif, coalesce(p_forma, 'Efectivo'), p_nota);
  elsif v_dif < 0 then
    v_dif := -v_dif;
    for r in select g.id, g.monto from capa3d.pagos g where g.pedido_id = p_id order by g.fecha desc, g.id desc loop
      exit when v_dif <= 0;
      if r.monto <= v_dif then
        delete from capa3d.pagos where id = r.id;
        v_dif := v_dif - r.monto;
      else
        update capa3d.pagos set monto = monto - v_dif where id = r.id;
        v_dif := 0;
      end if;
    end loop;
  end if;
  perform capa3d.sync_pagado(p_id);
end $$;
revoke all on function capa3d.fijar_pagado(uuid, numeric, text, text) from public, anon, authenticated;

-- 4) Funciones existentes que cambian (misma firma)
create or replace function public.capa3d_datos(p_clave text)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave);
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  return jsonb_build_object(
    'ajustes', (select jsonb_build_object('costo_kg', a.costo_kg, 'costo_hora', a.costo_hora,
                  'meta_ganancia', a.meta_ganancia, 'margen_placas', a.margen_placas, 'alerta_g', a.alerta_g,
                  'margen_obj', a.margen_obj, 'redondeo', a.redondeo, 'anticipo_pct', a.anticipo_pct,
                  'catalogo_activo', a.catalogo_activo, 'whatsapp_negocio', a.whatsapp_negocio, 'catalogo_titulo', a.catalogo_titulo,
                  'catalogo_intro', a.catalogo_intro, 'instagram', a.instagram) from capa3d.ajustes a where a.id = 1),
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
    'cotizaciones', coalesce((select jsonb_agg(to_jsonb(c) order by c.creado desc) from capa3d.cotizaciones c), '[]'::jsonb),
    'pagos', coalesce((select jsonb_agg(to_jsonb(g) order by g.fecha desc, g.id) from capa3d.pagos g), '[]'::jsonb),
    'gastos', coalesce((select jsonb_agg(to_jsonb(g) order by g.fecha desc, g.creado desc) from capa3d.gastos g), '[]'::jsonb),
    'clientes', coalesce((select jsonb_agg(to_jsonb(c) order by lower(c.nombre)) from capa3d.clientes c), '[]'::jsonb)
  );
end $$;

create or replace function public.capa3d_guardar_pedido(p_clave text, p_pedido jsonb)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare
  v text := capa3d.verificar(p_clave); v_nuevo boolean; v_id uuid; v_ids uuid[]; v_item uuid; v_cant int; v_pz uuid[]; v_sync uuid[] := '{}'; e record;
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  if coalesce(trim(p_pedido->>'cliente'), '') = '' then return jsonb_build_object('error', 'cliente'); end if;
  v_id := coalesce(nullif(p_pedido->>'id', '')::uuid, gen_random_uuid());
  v_nuevo := not exists (select 1 from capa3d.pedidos where id = v_id);
  -- pagado ya no se escribe aquí: es la suma de capa3d.pagos y se ajusta con fijar_pagado más abajo.
  insert into capa3d.pedidos (id, cliente, cliente_id, telefono, entrega, estado, anticipo, pagado, notas)
  values (v_id, trim(p_pedido->>'cliente'), (select c.id from capa3d.clientes c where c.id = nullif(p_pedido->>'cliente_id', '')::uuid),
          nullif(trim(p_pedido->>'telefono'), ''),
          nullif(p_pedido->>'entrega', '')::date, coalesce(nullif(p_pedido->>'estado', ''), 'Pendiente'),
          coalesce(nullif(p_pedido->>'anticipo', '')::numeric, 0), 0,
          nullif(trim(p_pedido->>'notas'), ''))
  on conflict (id) do update set cliente = excluded.cliente, telefono = excluded.telefono,
    cliente_id = case when p_pedido ? 'cliente_id' then excluded.cliente_id else capa3d.pedidos.cliente_id end,
    entrega = excluded.entrega, estado = excluded.estado, anticipo = excluded.anticipo,
    notas = excluded.notas, actualizado = now();
  if p_pedido ? 'pagado' then
    perform capa3d.fijar_pagado(v_id, greatest(coalesce(nullif(p_pedido->>'pagado', '')::numeric, 0), 0), 'Otro',
      case when v_nuevo then 'Al crear el pedido' else 'Ajuste del total pagado' end);
  end if;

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

create or replace function public.capa3d_pago(p_clave text, p_id uuid, p_pagado numeric)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave);
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  if p_pagado is null or p_pagado < 0 then return jsonb_build_object('error', 'gramos'); end if;
  if not exists (select 1 from capa3d.pedidos where id = p_id) then return jsonb_build_object('error', 'pedido'); end if;
  perform capa3d.fijar_pagado(p_id, p_pagado, 'Otro', 'Ajuste del total pagado');
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.capa3d_guardar_cotizacion(p_clave text, p_cot jsonb)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave); v_id uuid;
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  if jsonb_typeof(p_cot->'renglones') is distinct from 'array' then return jsonb_build_object('error', 'renglones'); end if;
  v_id := coalesce(nullif(p_cot->>'id', '')::uuid, gen_random_uuid());
  insert into capa3d.cotizaciones (id, cliente, cliente_id, telefono, renglones, config, total, estado)
  values (v_id, coalesce(nullif(trim(p_cot->>'cliente'), ''), 'Sin nombre'), (select c.id from capa3d.clientes c where c.id = nullif(p_cot->>'cliente_id', '')::uuid), nullif(trim(p_cot->>'telefono'), ''),
          p_cot->'renglones', coalesce(case when jsonb_typeof(p_cot->'config') = 'object' then p_cot->'config' end, '{}'::jsonb),
          greatest(coalesce(nullif(p_cot->>'total', '')::numeric, 0), 0),
          case when p_cot->>'estado' in ('Enviada','Aceptada','Rechazada') then p_cot->>'estado' else 'Enviada' end)
  on conflict (id) do update set cliente = excluded.cliente, telefono = excluded.telefono,
    cliente_id = case when p_cot ? 'cliente_id' then excluded.cliente_id else capa3d.cotizaciones.cliente_id end, renglones = excluded.renglones,
    config = excluded.config, total = excluded.total,
    estado = case when p_cot ? 'estado' then excluded.estado else capa3d.cotizaciones.estado end, actualizado = now();
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.capa3d_catalogo()
returns jsonb language plpgsql stable security definer
set search_path = capa3d, public, extensions as $$
declare a record;
begin
  select catalogo_activo, catalogo_titulo, catalogo_intro, whatsapp_negocio, instagram into a from capa3d.ajustes where id = 1;
  if not found or not a.catalogo_activo then return jsonb_build_object('activo', false); end if;
  return jsonb_build_object(
    'activo', true, 'titulo', a.catalogo_titulo, 'intro', a.catalogo_intro, 'whatsapp', a.whatsapp_negocio, 'instagram', a.instagram,
    'productos', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', p.id, 'nombre', p.nombre, 'descripcion', p.descripcion_publica, 'categoria', p.categoria, 'foto', p.foto_data,
          'precio', case when p.mostrar_precio then p.precio end,
          'piezas', coalesce((select jsonb_agg(z.nombre order by z.orden, z.id) from capa3d.producto_piezas z where z.producto_id = p.id), '[]'::jsonb))
        order by p.orden_catalogo, p.nombre)
      from capa3d.productos p where p.publico), '[]'::jsonb),
    'galeria', coalesce((
      select jsonb_agg(jsonb_build_object('id', g.id, 'foto', g.foto_data, 'descripcion', g.descripcion) order by g.orden, g.creado desc, g.id)
      from (select * from capa3d.galeria where publico order by orden, creado desc, id limit 24) g), '[]'::jsonb));
end $$;


-- 5) Pagos
create or replace function public.capa3d_registrar_pago(p_clave text, p_pedido uuid, p_monto numeric, p_forma text, p_nota text)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave); v_id uuid;
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  if p_monto is null or round(p_monto, 2) <= 0 or p_monto > 10000000 then return jsonb_build_object('error', 'monto'); end if;
  if coalesce(p_forma, 'Efectivo') not in ('Efectivo','Transferencia','Tarjeta','Otro') then return jsonb_build_object('error', 'forma'); end if;
  if not exists (select 1 from capa3d.pedidos where id = p_pedido) then return jsonb_build_object('error', 'pedido'); end if;
  insert into capa3d.pagos (pedido_id, monto, forma, nota)
  values (p_pedido, round(p_monto, 2), coalesce(p_forma, 'Efectivo'), nullif(left(trim(coalesce(p_nota, '')), 300), ''))
  returning id into v_id;
  perform capa3d.sync_pagado(p_pedido);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.capa3d_borrar_pago(p_clave text, p_id uuid)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave); v_ped uuid;
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  delete from capa3d.pagos where id = p_id returning pedido_id into v_ped;
  if not found then return jsonb_build_object('error', 'pago'); end if;
  perform capa3d.sync_pagado(v_ped);
  return jsonb_build_object('ok', true);
end $$;

-- 6) Gastos
create or replace function public.capa3d_guardar_gasto(p_clave text, p_gasto jsonb)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave); v_id uuid; v_monto numeric;
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  if coalesce(trim(p_gasto->>'concepto'), '') = '' then return jsonb_build_object('error', 'concepto'); end if;
  v_monto := round(nullif(p_gasto->>'monto', '')::numeric, 2);
  if v_monto is null or v_monto <= 0 or v_monto > 10000000 then return jsonb_build_object('error', 'monto'); end if;
  if coalesce(nullif(p_gasto->>'categoria', ''), 'Otro') not in ('Filamento','Refacciones','Luz','Envíos','Herramientas','Publicidad','Otro') then
    return jsonb_build_object('error', 'categoria');
  end if;
  v_id := coalesce(nullif(p_gasto->>'id', '')::uuid, gen_random_uuid());
  insert into capa3d.gastos (id, fecha, concepto, categoria, monto, nota)
  values (v_id, coalesce(nullif(p_gasto->>'fecha', '')::date, current_date), left(trim(p_gasto->>'concepto'), 120),
          coalesce(nullif(p_gasto->>'categoria', ''), 'Otro'), v_monto, nullif(left(trim(coalesce(p_gasto->>'nota', '')), 300), ''))
  on conflict (id) do update set fecha = excluded.fecha, concepto = excluded.concepto, categoria = excluded.categoria,
    monto = excluded.monto, nota = excluded.nota;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.capa3d_borrar_gasto(p_clave text, p_id uuid)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave);
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  delete from capa3d.gastos where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- 7) Clientes
create or replace function public.capa3d_guardar_cliente(p_clave text, p_cliente jsonb)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave); v_id uuid;
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  if coalesce(trim(p_cliente->>'nombre'), '') = '' then return jsonb_build_object('error', 'nombre'); end if;
  v_id := coalesce(nullif(p_cliente->>'id', '')::uuid, gen_random_uuid());
  insert into capa3d.clientes (id, nombre, telefono, notas)
  values (v_id, left(trim(p_cliente->>'nombre'), 120), nullif(left(trim(coalesce(p_cliente->>'telefono', '')), 40), ''),
          nullif(left(trim(coalesce(p_cliente->>'notas', '')), 2000), ''))
  on conflict (id) do update set nombre = excluded.nombre, telefono = excluded.telefono, notas = excluded.notas;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- Los pedidos y cotizaciones del cliente se conservan con su texto (cliente_id queda en null).
create or replace function public.capa3d_borrar_cliente(p_clave text, p_id uuid)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave);
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  delete from capa3d.clientes where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- 8) Galería de trabajos (lectura aparte, con clave: las fotos pesan y no viajan en capa3d_datos)
create or replace function public.capa3d_galeria(p_clave text)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave);
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  return jsonb_build_object('ok', true, 'fotos', coalesce((
    select jsonb_agg(to_jsonb(g) order by g.orden, g.creado desc, g.id) from capa3d.galeria g), '[]'::jsonb));
end $$;

-- Máx. 24 fotos públicas y 4 por pedido. Sin foto_data en una foto existente solo se cambian los demás campos.
create or replace function public.capa3d_guardar_galeria(p_clave text, p_foto jsonb)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave); v_id uuid; v_existe boolean; v_ped uuid; v_pub boolean; v_data text;
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  v_id := coalesce(nullif(p_foto->>'id', '')::uuid, gen_random_uuid());
  v_existe := exists (select 1 from capa3d.galeria where id = v_id);
  v_data := nullif(p_foto->>'foto_data', '');
  if v_data is not null and (char_length(v_data) > 200000 or v_data !~ '^data:image/(webp|jpeg|png)[;,]') then return jsonb_build_object('error', 'foto'); end if;
  if not v_existe and v_data is null then return jsonb_build_object('error', 'foto'); end if;
  if v_existe and not (p_foto ? 'pedido_id') then
    select pedido_id into v_ped from capa3d.galeria where id = v_id;
  else
    v_ped := nullif(p_foto->>'pedido_id', '')::uuid;
    if v_ped is not null and not exists (select 1 from capa3d.pedidos where id = v_ped) then return jsonb_build_object('error', 'pedido'); end if;
  end if;
  if v_existe and not (p_foto ? 'publico') then
    select publico into v_pub from capa3d.galeria where id = v_id;
  else
    v_pub := coalesce(nullif(p_foto->>'publico', '')::boolean, true);
  end if;
  if v_ped is not null and (select count(*) from capa3d.galeria where pedido_id = v_ped and id <> v_id) >= 4 then
    return jsonb_build_object('error', 'galeria_pedido');
  end if;
  if v_pub and (select count(*) from capa3d.galeria where publico and id <> v_id) >= 24 then
    return jsonb_build_object('error', 'galeria_llena');
  end if;
  if v_existe then
    update capa3d.galeria set pedido_id = v_ped, publico = v_pub, foto_data = coalesce(v_data, foto_data),
      descripcion = case when p_foto ? 'descripcion' then nullif(left(trim(coalesce(p_foto->>'descripcion', '')), 200), '') else descripcion end,
      orden = case when p_foto ? 'orden' then coalesce(nullif(p_foto->>'orden', '')::int, 0) else orden end
    where id = v_id;
  else
    insert into capa3d.galeria (id, pedido_id, foto_data, descripcion, publico, orden)
    values (v_id, v_ped, v_data, nullif(left(trim(coalesce(p_foto->>'descripcion', '')), 200), ''), v_pub,
            coalesce(nullif(p_foto->>'orden', '')::int, 0));
  end if;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.capa3d_borrar_galeria(p_clave text, p_id uuid)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave);
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  delete from capa3d.galeria where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- 9) Seguimiento para el cliente: SIN clave, grant solo a anon. Un token uuid por pedido; token malo o inexistente
-- = misma respuesta genérica. Devuelve solo lo de ESE pedido: nada de costos, cliente, teléfono, notas ni otros pedidos.
create or replace function public.capa3d_seguimiento(p_token text)
returns jsonb language plpgsql stable security definer
set search_path = capa3d, public, extensions as $$
declare v_tok uuid; x record; v_total numeric; v_hechas numeric; v_piezas numeric; v_neto numeric;
begin
  begin v_tok := p_token::uuid; exception when others then return jsonb_build_object('encontrado', false); end;
  select p.id, p.estado, p.entrega, p.pagado, p.condonado into x from capa3d.pedidos p where p.token_seguimiento = v_tok;
  if not found then return jsonb_build_object('encontrado', false); end if;
  select coalesce(sum(i.cantidad * coalesce(i.precio_unitario, pr.precio, 0)), 0),
         coalesce(sum(case when pz.n > 0 then pz.hechas else i.hechas end), 0),
         coalesce(sum(case when pz.n > 0 then pz.total else i.cantidad end), 0)
    into v_total, v_hechas, v_piezas
  from capa3d.pedido_items i
  left join capa3d.productos pr on pr.id = i.producto_id
  left join lateral (select count(*) as n, sum(z.hechas) as hechas, sum(z.cantidad) as total from capa3d.item_piezas z where z.item_id = i.id) pz on true
  where i.pedido_id = x.id;
  v_neto := greatest(v_total - x.condonado, 0);
  return jsonb_build_object(
    'encontrado', true, 'nombre', 'Tu pedido', 'estado', x.estado, 'entrega', x.entrega,
    'hechas', v_hechas, 'piezas', v_piezas,
    'total', v_neto, 'pagado', x.pagado, 'saldo', greatest(v_neto - x.pagado, 0),
    'whatsapp', (select a.whatsapp_negocio from capa3d.ajustes a where a.id = 1),
    'items', coalesce((select jsonb_agg(jsonb_build_object('producto', i.producto, 'cantidad', i.cantidad, 'personalizacion', i.personalizacion) order by i.orden, i.id)
                       from capa3d.pedido_items i where i.pedido_id = x.id), '[]'::jsonb));
end $$;

-- 10) Permisos: fuera de PUBLIC/authenticated, solo anon ejecuta las funciones de la app.
revoke all on function public.capa3d_registrar_pago(text, uuid, numeric, text, text) from public, anon, authenticated;
revoke all on function public.capa3d_borrar_pago(text, uuid) from public, anon, authenticated;
revoke all on function public.capa3d_guardar_gasto(text, jsonb) from public, anon, authenticated;
revoke all on function public.capa3d_borrar_gasto(text, uuid) from public, anon, authenticated;
revoke all on function public.capa3d_guardar_cliente(text, jsonb) from public, anon, authenticated;
revoke all on function public.capa3d_borrar_cliente(text, uuid) from public, anon, authenticated;
revoke all on function public.capa3d_galeria(text) from public, anon, authenticated;
revoke all on function public.capa3d_guardar_galeria(text, jsonb) from public, anon, authenticated;
revoke all on function public.capa3d_borrar_galeria(text, uuid) from public, anon, authenticated;
revoke all on function public.capa3d_seguimiento(text) from public, anon, authenticated;
grant execute on function public.capa3d_registrar_pago(text, uuid, numeric, text, text) to anon;
grant execute on function public.capa3d_borrar_pago(text, uuid) to anon;
grant execute on function public.capa3d_guardar_gasto(text, jsonb) to anon;
grant execute on function public.capa3d_borrar_gasto(text, uuid) to anon;
grant execute on function public.capa3d_guardar_cliente(text, jsonb) to anon;
grant execute on function public.capa3d_borrar_cliente(text, uuid) to anon;
grant execute on function public.capa3d_galeria(text) to anon;
grant execute on function public.capa3d_guardar_galeria(text, jsonb) to anon;
grant execute on function public.capa3d_borrar_galeria(text, uuid) to anon;
grant execute on function public.capa3d_seguimiento(text) to anon;
