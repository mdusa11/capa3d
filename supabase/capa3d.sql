-- Capa 3D: schema privado + RPC con clave. Idempotente. Ejecutar como postgres.
-- Después de correrlo, fijar la clave real (ver al final).

create schema if not exists capa3d;

create table if not exists capa3d.ajustes (
  id int primary key default 1 check (id = 1),
  clave_hash text,
  costo_kg numeric not null default 0 check (costo_kg >= 0),
  costo_hora numeric not null default 0 check (costo_hora >= 0),
  meta_ganancia numeric not null default 0 check (meta_ganancia >= 0)
);
insert into capa3d.ajustes (id) values (1) on conflict (id) do nothing;

create table if not exists capa3d.intentos (
  id bigserial primary key,
  creado timestamptz not null default now()
);

create table if not exists capa3d.productos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(nombre) between 1 and 120),
  foto text check (char_length(foto) <= 1000),
  precio numeric check (precio >= 0),
  gramos numeric check (gramos >= 0),
  horas numeric check (horas >= 0),
  otros numeric check (otros >= 0),
  creado timestamptz not null default now()
);

create table if not exists capa3d.pedidos (
  id uuid primary key default gen_random_uuid(),
  cliente text not null check (char_length(cliente) between 1 and 120),
  telefono text check (char_length(telefono) <= 40),
  entrega date,
  estado text not null default 'Pendiente'
    check (estado in ('Pendiente','Imprimiendo','Listo','Entregado','Cancelado')),
  anticipo numeric not null default 0 check (anticipo >= 0),
  pagado numeric not null default 0 check (pagado >= 0),
  notas text check (char_length(notas) <= 4000),
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now()
);

create table if not exists capa3d.pedido_items (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references capa3d.pedidos (id) on delete cascade,
  producto_id uuid references capa3d.productos (id) on delete set null,
  producto text not null check (char_length(producto) between 1 and 120),
  cantidad int not null default 1 check (cantidad > 0),
  personalizacion text check (char_length(personalizacion) <= 1000),
  precio_unitario numeric check (precio_unitario >= 0),
  hechas int not null default 0 check (hechas >= 0),
  orden int not null default 0,
  check (hechas <= cantidad)
);
create index if not exists pedido_items_pedido_idx on capa3d.pedido_items (pedido_id);

-- Nada del schema es accesible por la API.
alter table capa3d.ajustes enable row level security;
alter table capa3d.intentos enable row level security;
alter table capa3d.productos enable row level security;
alter table capa3d.pedidos enable row level security;
alter table capa3d.pedido_items enable row level security;
revoke all on schema capa3d from public, anon, authenticated;
revoke all on all tables in schema capa3d from public, anon, authenticated;
revoke all on all sequences in schema capa3d from public, anon, authenticated;
alter default privileges in schema capa3d revoke all on tables from public, anon, authenticated;
alter default privileges in schema capa3d revoke all on sequences from public, anon, authenticated;

-- Valida la clave. Devuelve 'ok' | 'clave' | 'bloqueado'.
-- Los fallos se guardan y NO se hace raise (revertiría el insert): 10 fallos en 15 min bloquean.
create or replace function capa3d.verificar(p_clave text)
returns text language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare h text;
begin
  delete from capa3d.intentos where creado < now() - interval '1 day';
  if (select count(*) from capa3d.intentos where creado > now() - interval '15 minutes') >= 10 then
    return 'bloqueado';
  end if;
  select clave_hash into h from capa3d.ajustes where id = 1;
  if h is null or p_clave is null or crypt(p_clave, h) <> h then
    insert into capa3d.intentos default values;
    return 'clave';
  end if;
  delete from capa3d.intentos where true;
  return 'ok';
end $$;
revoke all on function capa3d.verificar(text) from public, anon, authenticated;

create or replace function public.capa3d_login(p_clave text)
returns boolean language plpgsql security definer
set search_path = capa3d, public, extensions as $$
begin
  return capa3d.verificar(p_clave) = 'ok';
end $$;

create or replace function public.capa3d_datos(p_clave text)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave);
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  return jsonb_build_object(
    'ajustes', (select jsonb_build_object('costo_kg', a.costo_kg, 'costo_hora', a.costo_hora,
                  'meta_ganancia', a.meta_ganancia) from capa3d.ajustes a where a.id = 1),
    'productos', coalesce((select jsonb_agg(to_jsonb(p) order by p.nombre) from capa3d.productos p), '[]'::jsonb),
    'pedidos', coalesce((
      select jsonb_agg(
        to_jsonb(x) || jsonb_build_object('items', coalesce((
          select jsonb_agg((to_jsonb(i) - 'pedido_id') order by i.orden, i.id)
          from capa3d.pedido_items i where i.pedido_id = x.id), '[]'::jsonb))
        order by x.entrega nulls last, x.creado)
      from capa3d.pedidos x), '[]'::jsonb)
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
  insert into capa3d.productos (id, nombre, foto, precio, gramos, horas, otros)
  values (v_id, trim(p_producto->>'nombre'), nullif(trim(p_producto->>'foto'), ''),
          nullif(p_producto->>'precio', '')::numeric, nullif(p_producto->>'gramos', '')::numeric,
          nullif(p_producto->>'horas', '')::numeric, nullif(p_producto->>'otros', '')::numeric)
  on conflict (id) do update set nombre = excluded.nombre, foto = excluded.foto, precio = excluded.precio,
    gramos = excluded.gramos, horas = excluded.horas, otros = excluded.otros;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.capa3d_borrar_producto(p_clave text, p_id uuid)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave);
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  delete from capa3d.productos where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.capa3d_guardar_pedido(p_clave text, p_pedido jsonb)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave); v_id uuid;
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

  delete from capa3d.pedido_items where pedido_id = v_id;
  insert into capa3d.pedido_items (id, pedido_id, producto_id, producto, cantidad, personalizacion, precio_unitario, hechas, orden)
  select coalesce(nullif(e.value->>'id', '')::uuid, gen_random_uuid()), v_id,
         (select p.id from capa3d.productos p where p.id = nullif(e.value->>'producto_id', '')::uuid),
         trim(e.value->>'producto'), c.cant, nullif(trim(e.value->>'personalizacion'), ''),
         nullif(e.value->>'precio_unitario', '')::numeric,
         least(greatest(coalesce(nullif(e.value->>'hechas', '')::int, 0), 0), c.cant), e.n::int
  from jsonb_array_elements(coalesce(p_pedido->'items', '[]'::jsonb)) with ordinality as e(value, n),
       lateral (select greatest(coalesce(nullif(e.value->>'cantidad', '')::int, 1), 1) as cant) c
  where coalesce(trim(e.value->>'producto'), '') <> '';
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.capa3d_borrar_pedido(p_clave text, p_id uuid)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave);
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  delete from capa3d.pedidos where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.capa3d_estado_pedido(p_clave text, p_id uuid, p_estado text)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave);
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  if p_estado not in ('Pendiente','Imprimiendo','Listo','Entregado','Cancelado') then
    return jsonb_build_object('error', 'estado');
  end if;
  update capa3d.pedidos set estado = p_estado, actualizado = now() where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.capa3d_avance_item(p_clave text, p_item_id uuid, p_hechas int)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave);
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  update capa3d.pedido_items set hechas = least(greatest(coalesce(p_hechas, 0), 0), cantidad) where id = p_item_id;
  update capa3d.pedidos set actualizado = now() where id = (select pedido_id from capa3d.pedido_items where id = p_item_id);
  return jsonb_build_object('ok', true);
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
    meta_ganancia = coalesce(nullif(p_ajustes->>'meta_ganancia', '')::numeric, meta_ganancia)
  where id = 1;
  return jsonb_build_object('ok', true);
end $$;

-- Fija o cambia la clave. Sin grant a nadie: solo se corre desde el SQL editor / psql.
create or replace function public.capa3d_set_clave(p_nueva text)
returns void language plpgsql security definer
set search_path = capa3d, public, extensions as $$
begin
  if p_nueva is null or char_length(p_nueva) < 8 then raise exception 'La clave debe tener al menos 8 caracteres'; end if;
  update capa3d.ajustes set clave_hash = crypt(p_nueva, gen_salt('bf', 10)) where id = 1;
  delete from capa3d.intentos where true;
end $$;

-- Permisos: fuera de PUBLIC/authenticated, solo anon ejecuta las funciones de la app.
revoke all on function public.capa3d_login(text) from public, anon, authenticated;
revoke all on function public.capa3d_datos(text) from public, anon, authenticated;
revoke all on function public.capa3d_guardar_producto(text, jsonb) from public, anon, authenticated;
revoke all on function public.capa3d_borrar_producto(text, uuid) from public, anon, authenticated;
revoke all on function public.capa3d_guardar_pedido(text, jsonb) from public, anon, authenticated;
revoke all on function public.capa3d_borrar_pedido(text, uuid) from public, anon, authenticated;
revoke all on function public.capa3d_estado_pedido(text, uuid, text) from public, anon, authenticated;
revoke all on function public.capa3d_avance_item(text, uuid, int) from public, anon, authenticated;
revoke all on function public.capa3d_guardar_ajustes(text, jsonb) from public, anon, authenticated;
revoke all on function public.capa3d_set_clave(text) from public, anon, authenticated;

grant execute on function public.capa3d_login(text) to anon;
grant execute on function public.capa3d_datos(text) to anon;
grant execute on function public.capa3d_guardar_producto(text, jsonb) to anon;
grant execute on function public.capa3d_borrar_producto(text, uuid) to anon;
grant execute on function public.capa3d_guardar_pedido(text, jsonb) to anon;
grant execute on function public.capa3d_borrar_pedido(text, uuid) to anon;
grant execute on function public.capa3d_estado_pedido(text, uuid, text) to anon;
grant execute on function public.capa3d_avance_item(text, uuid, int) to anon;
grant execute on function public.capa3d_guardar_ajustes(text, jsonb) to anon;

-- Clave inicial (correr aparte, con la clave real; no queda en el archivo):
--   select public.capa3d_set_clave('LA_CLAVE_REAL');
-- o con psql:  \set CLAVE 'la_clave'  y luego  select public.capa3d_set_clave(:'CLAVE');
