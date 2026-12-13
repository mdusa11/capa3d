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

-- Filamento: columna nueva en ajustes: umbral de «se está acabando»
alter table capa3d.ajustes add column if not exists alerta_g int not null default 150
  constraint ajustes_alerta_g_chk check (alerta_g between 0 and 5000);

-- Filamento: tablas
-- restante_g null = «Sin pesar»; costo null = «Sin costo». slot null = fuera del AMS.
create table if not exists capa3d.rollos (
  id uuid primary key default gen_random_uuid(),
  material text not null check (char_length(material) between 1 and 40),
  color text not null check (char_length(color) between 1 and 60),
  hex text not null default '#9a9a9a' check (hex ~ '^#[0-9a-f]{6}$'),
  marca text check (char_length(marca) <= 60),
  peso_g numeric not null default 1000 check (peso_g > 0 and peso_g <= 20000),
  restante_g numeric check (restante_g >= 0),
  costo numeric check (costo >= 0),
  slot text check (slot in ('A1','A2','A3','A4')),
  notas text check (char_length(notas) <= 1000),
  activo boolean not null default true,
  creado timestamptz not null default now(),
  check (activo or slot is null)
);
create unique index if not exists rollos_slot_uq on capa3d.rollos (slot) where slot is not null;

create table if not exists capa3d.placa_filamentos (
  placa_id uuid not null references capa3d.placas (id) on delete cascade,
  rollo_id uuid not null references capa3d.rollos (id) on delete cascade,
  gramos numeric not null default 0 check (gramos >= 0),
  aplicado numeric not null default 0 check (aplicado >= 0),
  primary key (placa_id, rollo_id)
);
create index if not exists placa_filamentos_rollo_idx on capa3d.placa_filamentos (rollo_id);

alter table capa3d.rollos enable row level security;
alter table capa3d.placa_filamentos enable row level security;
revoke all on capa3d.rollos from public, anon, authenticated;
revoke all on capa3d.placa_filamentos from public, anon, authenticated;

-- Piezas: tablas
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

-- Piezas: placa_items: liga opcional a una pieza (item_id se conserva: es el renglón de la pieza).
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

-- Cotizador: defaults en ajustes
alter table capa3d.ajustes add column if not exists margen_obj int not null default 60
  constraint ajustes_margen_obj_chk check (margen_obj between 0 and 95);
alter table capa3d.ajustes add column if not exists redondeo int not null default 5
  constraint ajustes_redondeo_chk check (redondeo in (0, 5, 10));
alter table capa3d.ajustes add column if not exists anticipo_pct int not null default 50
  constraint ajustes_anticipo_pct_chk check (anticipo_pct between 0 and 100);

-- Cotizador: tabla. renglones/config son jsonb que arma la app (precios, gramos, horas, piezas); el total se guarda aparte para listar.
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

-- Catálogo público: columnas
alter table capa3d.productos add column if not exists publico boolean not null default false;
alter table capa3d.productos add column if not exists descripcion_publica text
  constraint productos_desc_publica_chk check (char_length(descripcion_publica) <= 500);
alter table capa3d.productos add column if not exists mostrar_precio boolean not null default true;
alter table capa3d.productos add column if not exists categoria text
  constraint productos_categoria_chk check (char_length(categoria) <= 40);
alter table capa3d.productos add column if not exists orden_catalogo int not null default 0;

alter table capa3d.ajustes add column if not exists catalogo_activo boolean not null default false;
alter table capa3d.ajustes add column if not exists whatsapp_negocio text
  constraint ajustes_whatsapp_chk check (whatsapp_negocio ~ '^\+?[0-9 ()-]{7,20}$');
alter table capa3d.ajustes add column if not exists catalogo_titulo text not null default 'Catálogo Capa 3D'
  constraint ajustes_cat_titulo_chk check (char_length(catalogo_titulo) between 1 and 80);
alter table capa3d.ajustes add column if not exists catalogo_intro text
  constraint ajustes_cat_intro_chk check (char_length(catalogo_intro) <= 400);
alter table capa3d.ajustes add column if not exists instagram text
  constraint ajustes_instagram_chk check (instagram ~ '^[A-Za-z0-9._]{1,30}$');
create index if not exists productos_publico_idx on capa3d.productos (orden_catalogo, nombre) where publico;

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
    'cotizaciones', coalesce((select jsonb_agg(to_jsonb(c) order by c.creado desc) from capa3d.cotizaciones c), '[]'::jsonb)
  );
end $$;

create or replace function public.capa3d_guardar_producto(p_clave text, p_producto jsonb)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave); v_id uuid; v_ids uuid[];
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  if coalesce(trim(p_producto->>'nombre'), '') = '' then return jsonb_build_object('error', 'nombre'); end if;
  v_id := coalesce(nullif(p_producto->>'id', '')::uuid, gen_random_uuid());
  -- Campos del catálogo público: solo se tocan si el cliente los manda (una app vieja no los pisa).
  insert into capa3d.productos (id, nombre, foto, foto_data, precio, gramos, horas, otros,
                                publico, descripcion_publica, mostrar_precio, categoria, orden_catalogo)
  values (v_id, trim(p_producto->>'nombre'), nullif(trim(p_producto->>'foto'), ''), nullif(p_producto->>'foto_data', ''),
          nullif(p_producto->>'precio', '')::numeric, nullif(p_producto->>'gramos', '')::numeric,
          nullif(p_producto->>'horas', '')::numeric, nullif(p_producto->>'otros', '')::numeric,
          coalesce(nullif(p_producto->>'publico', '')::boolean, false), nullif(trim(p_producto->>'descripcion_publica'), ''),
          coalesce(nullif(p_producto->>'mostrar_precio', '')::boolean, true), nullif(trim(p_producto->>'categoria'), ''),
          coalesce(nullif(p_producto->>'orden_catalogo', '')::int, 0))
  on conflict (id) do update set nombre = excluded.nombre, foto = excluded.foto, foto_data = excluded.foto_data,
    precio = excluded.precio, gramos = excluded.gramos, horas = excluded.horas, otros = excluded.otros,
    publico = case when p_producto ? 'publico' then excluded.publico else capa3d.productos.publico end,
    descripcion_publica = case when p_producto ? 'descripcion_publica' then excluded.descripcion_publica else capa3d.productos.descripcion_publica end,
    mostrar_precio = case when p_producto ? 'mostrar_precio' then excluded.mostrar_precio else capa3d.productos.mostrar_precio end,
    categoria = case when p_producto ? 'categoria' then excluded.categoria else capa3d.productos.categoria end,
    orden_catalogo = case when p_producto ? 'orden_catalogo' then excluded.orden_catalogo else capa3d.productos.orden_catalogo end;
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
    anticipo_pct = least(greatest(coalesce(nullif(p_ajustes->>'anticipo_pct', '')::int, anticipo_pct), 0), 100),
    catalogo_activo = coalesce(nullif(p_ajustes->>'catalogo_activo', '')::boolean, catalogo_activo),
    whatsapp_negocio = case when p_ajustes ? 'whatsapp_negocio' then nullif(trim(p_ajustes->>'whatsapp_negocio'), '') else whatsapp_negocio end,
    catalogo_titulo = case when p_ajustes ? 'catalogo_titulo' then coalesce(nullif(trim(p_ajustes->>'catalogo_titulo'), ''), catalogo_titulo) else catalogo_titulo end,
    catalogo_intro = case when p_ajustes ? 'catalogo_intro' then nullif(trim(p_ajustes->>'catalogo_intro'), '') else catalogo_intro end,
    instagram = case when p_ajustes ? 'instagram' then nullif(trim(both '@ ' from p_ajustes->>'instagram'), '') else instagram end
  where id = 1;
  return jsonb_build_object('ok', true);
end $$;

-- Cola de placas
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

-- Resta de hechas lo que una placa Terminada había sumado. Interna: sin acceso de la API.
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

create or replace function public.capa3d_borrar_placa(p_clave text, p_id uuid)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave);
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  perform 1 from capa3d.placas where id = p_id for update;
  perform capa3d.revertir_placa(p_id);
  perform capa3d.revertir_filamento(p_id);
  delete from capa3d.placas where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- Cambia el estado. Al entrar a Terminada suma a hechas (tope cantidad); al salir de Terminada lo resta. Todo en una transacción.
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

-- Filamento: funciones internas (sin acceso de la API)
-- Devuelve a los rollos lo que una placa Terminada había descontado.
create or replace function capa3d.revertir_filamento(p_id uuid)
returns void language plpgsql security definer
set search_path = capa3d, public, extensions as $$
begin
  perform 1 from capa3d.rollos where id in (select rollo_id from capa3d.placa_filamentos where placa_id = p_id and aplicado > 0) for update;
  update capa3d.rollos r set restante_g = r.restante_g + f.aplicado
    from capa3d.placa_filamentos f where f.placa_id = p_id and f.rollo_id = r.id and f.aplicado > 0 and r.restante_g is not null;
  update capa3d.placa_filamentos set aplicado = 0 where placa_id = p_id and aplicado > 0;
end $$;
revoke all on function capa3d.revertir_filamento(uuid) from public, anon, authenticated;

-- Descuenta los gramos de la placa a sus rollos (tope: lo que le queda al rollo; rollos sin pesar no se tocan).
create or replace function capa3d.aplicar_filamento(p_id uuid)
returns void language plpgsql security definer
set search_path = capa3d, public, extensions as $$
begin
  perform 1 from capa3d.rollos where id in (select rollo_id from capa3d.placa_filamentos where placa_id = p_id) for update;
  update capa3d.placa_filamentos f set aplicado = least(f.gramos, r.restante_g)
    from capa3d.rollos r where f.placa_id = p_id and r.id = f.rollo_id and r.restante_g is not null;
  update capa3d.rollos r set restante_g = r.restante_g - f.aplicado
    from capa3d.placa_filamentos f where f.placa_id = p_id and f.rollo_id = r.id and f.aplicado > 0;
end $$;
revoke all on function capa3d.aplicar_filamento(uuid) from public, anon, authenticated;

-- Rollos
create or replace function public.capa3d_guardar_rollo(p_clave text, p_rollo jsonb)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare
  v text := capa3d.verificar(p_clave); v_id uuid; v_slot text; v_activo boolean; v_hex text;
  v_peso numeric; v_rest numeric; v_costo numeric;
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  if coalesce(trim(p_rollo->>'material'), '') = '' then return jsonb_build_object('error', 'material'); end if;
  if coalesce(trim(p_rollo->>'color'), '') = '' then return jsonb_build_object('error', 'color'); end if;
  v_peso := coalesce(nullif(p_rollo->>'peso_g', '')::numeric, 1000);
  v_rest := nullif(p_rollo->>'restante_g', '')::numeric;
  v_costo := nullif(p_rollo->>'costo', '')::numeric;
  if v_peso <= 0 or v_peso > 20000 or v_rest < 0 or v_costo < 0 then return jsonb_build_object('error', 'gramos'); end if;
  v_slot := nullif(upper(trim(p_rollo->>'slot')), '');
  if v_slot = 'FUERA' then v_slot := null; end if;
  if v_slot is not null and v_slot not in ('A1','A2','A3','A4') then return jsonb_build_object('error', 'slot'); end if;
  v_activo := coalesce(nullif(p_rollo->>'activo', '')::boolean, true);
  if not v_activo then v_slot := null; end if;
  v_hex := lower(coalesce(p_rollo->>'hex', ''));
  if v_hex !~ '^#[0-9a-f]{6}$' then v_hex := '#9a9a9a'; end if;
  v_id := coalesce(nullif(p_rollo->>'id', '')::uuid, gen_random_uuid());
  -- Un solo rollo por slot: el que estaba ahí sale del AMS.
  if v_slot is not null then
    update capa3d.rollos set slot = null where slot = v_slot and id <> v_id;
  end if;
  insert into capa3d.rollos (id, material, color, hex, marca, peso_g, restante_g, costo, slot, notas, activo)
  values (v_id, trim(p_rollo->>'material'), trim(p_rollo->>'color'), v_hex, nullif(trim(p_rollo->>'marca'), ''),
          v_peso, v_rest, v_costo, v_slot, nullif(trim(p_rollo->>'notas'), ''), v_activo)
  on conflict (id) do update set material = excluded.material, color = excluded.color, hex = excluded.hex,
    marca = excluded.marca, peso_g = excluded.peso_g, restante_g = excluded.restante_g, costo = excluded.costo,
    slot = excluded.slot, notas = excluded.notas, activo = excluded.activo;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.capa3d_borrar_rollo(p_clave text, p_id uuid)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave);
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  delete from capa3d.rollos where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- 'pesar': pone los gramos restantes. 'usar': resta gramos (no baja de 0; el rollo debe estar pesado).
create or replace function public.capa3d_ajustar_rollo(p_clave text, p_id uuid, p_modo text, p_gramos numeric)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave); v_rest numeric;
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  if p_modo not in ('pesar', 'usar') then return jsonb_build_object('error', 'modo'); end if;
  if p_gramos is null or p_gramos < 0 then return jsonb_build_object('error', 'gramos'); end if;
  select restante_g into v_rest from capa3d.rollos where id = p_id for update;
  if not found then return jsonb_build_object('error', 'rollo'); end if;
  if p_modo = 'usar' and v_rest is null then return jsonb_build_object('error', 'sinpeso'); end if;
  update capa3d.rollos set restante_g = case p_modo when 'pesar' then p_gramos else greatest(restante_g - p_gramos, 0) end
    where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- Duplica un rollo como lleno (sin slot, activo).
create or replace function public.capa3d_rollo_nuevo(p_clave text, p_id uuid)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave); v_nuevo uuid := gen_random_uuid();
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  insert into capa3d.rollos (id, material, color, hex, marca, peso_g, restante_g, costo, slot, notas, activo)
  select v_nuevo, material, color, hex, marca, peso_g, peso_g, costo, null, notas, true from capa3d.rollos where id = p_id;
  if not found then return jsonb_build_object('error', 'rollo'); end if;
  return jsonb_build_object('ok', true, 'id', v_nuevo);
end $$;

-- Marca el pago de un pedido (el monto total pagado; el abono se suma en la app).
create or replace function public.capa3d_pago(p_clave text, p_id uuid, p_pagado numeric)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave);
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  if p_pagado is null or p_pagado < 0 then return jsonb_build_object('error', 'gramos'); end if;
  update capa3d.pedidos set pagado = p_pagado, actualizado = now() where id = p_id;
  if not found then return jsonb_build_object('error', 'pedido'); end if;
  return jsonb_build_object('ok', true);
end $$;

-- Cotizaciones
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

-- Catálogo público: sin clave, grant solo a anon. Stable: no escribe nada.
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
      from capa3d.productos p where p.publico), '[]'::jsonb));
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
revoke all on function public.capa3d_avance_pieza(text, uuid, int) from public, anon, authenticated;
revoke all on function public.capa3d_guardar_cotizacion(text, jsonb) from public, anon, authenticated;
revoke all on function public.capa3d_estado_cotizacion(text, uuid, text) from public, anon, authenticated;
revoke all on function public.capa3d_catalogo() from public, anon, authenticated;
revoke all on function public.capa3d_borrar_cotizacion(text, uuid) from public, anon, authenticated;
revoke all on function public.capa3d_guardar_ajustes(text, jsonb) from public, anon, authenticated;
revoke all on function public.capa3d_guardar_placa(text, jsonb) from public, anon, authenticated;
revoke all on function public.capa3d_borrar_placa(text, uuid) from public, anon, authenticated;
revoke all on function public.capa3d_estado_placa(text, uuid, text) from public, anon, authenticated;
revoke all on function public.capa3d_orden_placas(text, uuid[]) from public, anon, authenticated;
revoke all on function public.capa3d_guardar_rollo(text, jsonb) from public, anon, authenticated;
revoke all on function public.capa3d_borrar_rollo(text, uuid) from public, anon, authenticated;
revoke all on function public.capa3d_ajustar_rollo(text, uuid, text, numeric) from public, anon, authenticated;
revoke all on function public.capa3d_rollo_nuevo(text, uuid) from public, anon, authenticated;
revoke all on function public.capa3d_pago(text, uuid, numeric) from public, anon, authenticated;
revoke all on function public.capa3d_set_clave(text) from public, anon, authenticated;

grant execute on function public.capa3d_login(text) to anon;
grant execute on function public.capa3d_datos(text) to anon;
grant execute on function public.capa3d_guardar_producto(text, jsonb) to anon;
grant execute on function public.capa3d_borrar_producto(text, uuid) to anon;
grant execute on function public.capa3d_guardar_pedido(text, jsonb) to anon;
grant execute on function public.capa3d_borrar_pedido(text, uuid) to anon;
grant execute on function public.capa3d_estado_pedido(text, uuid, text) to anon;
grant execute on function public.capa3d_avance_item(text, uuid, int) to anon;
grant execute on function public.capa3d_avance_pieza(text, uuid, int) to anon;
grant execute on function public.capa3d_guardar_cotizacion(text, jsonb) to anon;
grant execute on function public.capa3d_estado_cotizacion(text, uuid, text) to anon;
grant execute on function public.capa3d_catalogo() to anon;
grant execute on function public.capa3d_borrar_cotizacion(text, uuid) to anon;
grant execute on function public.capa3d_guardar_ajustes(text, jsonb) to anon;
grant execute on function public.capa3d_guardar_placa(text, jsonb) to anon;
grant execute on function public.capa3d_borrar_placa(text, uuid) to anon;
grant execute on function public.capa3d_estado_placa(text, uuid, text) to anon;
grant execute on function public.capa3d_orden_placas(text, uuid[]) to anon;
grant execute on function public.capa3d_guardar_rollo(text, jsonb) to anon;
grant execute on function public.capa3d_borrar_rollo(text, uuid) to anon;
grant execute on function public.capa3d_ajustar_rollo(text, uuid, text, numeric) to anon;
grant execute on function public.capa3d_rollo_nuevo(text, uuid) to anon;
grant execute on function public.capa3d_pago(text, uuid, numeric) to anon;

alter table capa3d.pedidos add column if not exists condonado numeric not null default 0 check (condonado >= 0);

create or replace function public.capa3d_condonar(p_clave text, p_id uuid, p_monto numeric)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave);
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  if p_monto is null or p_monto < 0 then return jsonb_build_object('error', 'monto'); end if;
  update capa3d.pedidos set condonado = p_monto, actualizado = now() where id = p_id;
  if not found then return jsonb_build_object('error', 'pedido'); end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.capa3d_condonar(text, uuid, numeric) from public, anon, authenticated;
grant execute on function public.capa3d_condonar(text, uuid, numeric) to anon;

-- Avisos en el celular (= migracion-avisos.sql)
-- La base solo guarda suscripciones y calcula qué avisos tocan; el envío lo hace
-- .github/workflows/avisos.yml (scripts/avisos.mjs) cada 10 min. Sin cron ni extensiones nuevas.

create table if not exists capa3d.push_subs (
  endpoint text primary key check (char_length(endpoint) between 20 and 1000 and endpoint ~ '^https://'),
  p256dh text not null check (char_length(p256dh) between 20 and 200),
  auth text not null check (char_length(auth) between 8 and 100),
  user_agent text check (char_length(user_agent) <= 400),
  creado timestamptz not null default now()
);

-- Un renglón por aviso ya mandado (la clave codifica qué y cuándo), para no repetirlo.
create table if not exists capa3d.avisos_enviados (
  clave text primary key check (char_length(clave) <= 200),
  enviado timestamptz not null default now()
);

alter table capa3d.push_subs enable row level security;
alter table capa3d.avisos_enviados enable row level security;
revoke all on capa3d.push_subs from public, anon, authenticated;
revoke all on capa3d.avisos_enviados from public, anon, authenticated;

-- Calcula los avisos que tocan en p_ahora y aún no se mandan. Interna (sin acceso de la API) para poder probarla con otra hora.
create or replace function capa3d.avisos_calcular(p_ahora timestamptz)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare
  v_local timestamp := p_ahora at time zone 'America/Mexico_City';
  v_umbral int := coalesce((select alerta_g from capa3d.ajustes where id = 1), 150);
  v_sig text := (select nombre from capa3d.placas where estado = 'En cola' order by orden, creado limit 1);
  v jsonb;
begin
  -- Un rollo que ya no está bajo (lo pesaste o se desactivó) vuelve a poder avisar.
  delete from capa3d.avisos_enviados e
  where e.clave like 'rollo:%'
    and not exists (select 1 from capa3d.rollos r where 'rollo:' || r.id = e.clave
                    and r.activo and r.restante_g is not null and r.restante_g < v_umbral);

  with imp as (
    select p.id, p.nombre, p.inicio, p.inicio + make_interval(mins => p.minutos) as fin,
           floor(extract(epoch from p.inicio))::bigint as ep
    from capa3d.placas p
    where p.estado = 'Imprimiendo' and p.inicio is not null and p.minutos > 0
  ), cand as (
    select 'placa10:' || id || ':' || ep as clave, 'placa' as tipo,
           'Tu placa ' || nombre || ' termina en ~' || greatest(ceil(extract(epoch from fin - p_ahora) / 60), 1)::int || ' min' as titulo,
           coalesce('Sigue en la cola: ' || v_sig || '.', 'Ve preparando la cama.') as cuerpo,
           'cola' as vista, 900 as ttl, 1 as n
    from imp where p_ahora >= fin - interval '12 minutes' and p_ahora < fin
    union all
    select 'placafin:' || id || ':' || ep, 'placa', 'Terminó ' || nombre,
           'Quítala de la cama y márcala como terminada en la Cola.', 'cola', 3600, 2
    from imp where p_ahora >= fin and p_ahora < fin + interval '6 hours'
    union all
    select 'entrega:' || x.id || ':' || x.entrega, 'entrega', 'Mañana entregas ' || x.cliente,
           coalesce(left((select string_agg(i.cantidad || '× ' || i.producto, ', ' order by i.orden, i.id)
                          from capa3d.pedido_items i where i.pedido_id = x.id), 180), 'Sin renglones') || ' · ' || x.estado,
           'entregas', 21600, 3
    from capa3d.pedidos x
    where extract(hour from v_local) >= 9 and x.entrega = v_local::date + 1
      and x.estado not in ('Entregado', 'Cancelado')
    union all
    select 'rollo:' || r.id, 'rollo', 'Se está acabando el ' || r.material || ' ' || r.color,
           'Quedan ' || round(r.restante_g)::int || ' g' || coalesce(' (en ' || r.slot || ')', '') || '.', 'filamento', 86400, 4
    from capa3d.rollos r
    where r.activo and r.restante_g is not null and r.restante_g < v_umbral
  )
  select coalesce(jsonb_agg(jsonb_build_object('clave', c.clave, 'tipo', c.tipo, 'titulo', c.titulo, 'cuerpo', c.cuerpo, 'vista', c.vista, 'ttl', c.ttl)
           order by c.n, c.clave), '[]'::jsonb) into v
  from cand c
  where not exists (select 1 from capa3d.avisos_enviados e where e.clave = c.clave);
  return v;
end $$;
revoke all on function capa3d.avisos_calcular(timestamptz) from public, anon, authenticated;

create or replace function public.capa3d_push_suscribir(p_clave text, p_sub jsonb)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave); v_ep text := p_sub->>'endpoint';
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  if v_ep is null or v_ep !~ '^https://' or char_length(v_ep) > 1000
     or coalesce(p_sub->'keys'->>'p256dh', '') = '' or coalesce(p_sub->'keys'->>'auth', '') = '' then
    return jsonb_build_object('error', 'suscripcion');
  end if;
  insert into capa3d.push_subs (endpoint, p256dh, auth, user_agent)
  values (v_ep, p_sub->'keys'->>'p256dh', p_sub->'keys'->>'auth', left(p_sub->>'user_agent', 400))
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent, creado = now();
  -- Tope de 20 dispositivos: se van los más viejos.
  delete from capa3d.push_subs where endpoint in (select endpoint from capa3d.push_subs order by creado desc offset 20);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.capa3d_push_quitar(p_clave text, p_endpoint text)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave);
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  delete from capa3d.push_subs where endpoint = p_endpoint;
  return jsonb_build_object('ok', true);
end $$;

-- Para el workflow: avisos que tocan ahora + a quién mandarlos.
create or replace function public.capa3d_avisos_pendientes(p_clave text)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave);
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  return jsonb_build_object(
    'avisos', capa3d.avisos_calcular(now()),
    'subs', coalesce((select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'keys', jsonb_build_object('p256dh', s.p256dh, 'auth', s.auth)) order by s.creado)
                      from capa3d.push_subs s), '[]'::jsonb));
end $$;

create or replace function public.capa3d_marcar_aviso(p_clave text, p_claves text[])
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave);
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  insert into capa3d.avisos_enviados (clave)
  select distinct left(c, 200) from unnest(coalesce(p_claves, '{}'::text[])) c where c is not null and c <> ''
  on conflict (clave) do nothing;
  delete from capa3d.avisos_enviados where enviado < now() - interval '30 days' and clave not like 'rollo:%';
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.capa3d_push_suscribir(text, jsonb) from public, anon, authenticated;
revoke all on function public.capa3d_push_quitar(text, text) from public, anon, authenticated;
revoke all on function public.capa3d_avisos_pendientes(text) from public, anon, authenticated;
revoke all on function public.capa3d_marcar_aviso(text, text[]) from public, anon, authenticated;
grant execute on function public.capa3d_push_suscribir(text, jsonb) to anon;
grant execute on function public.capa3d_push_quitar(text, text) to anon;
grant execute on function public.capa3d_avisos_pendientes(text) to anon;
grant execute on function public.capa3d_marcar_aviso(text, text[]) to anon;

-- Clave inicial (correr aparte, con la clave real; no queda en el archivo):
--   select public.capa3d_set_clave('LA_CLAVE_REAL');
-- o con psql:  \set CLAVE 'la_clave'  y luego  select public.capa3d_set_clave(:'CLAVE');
