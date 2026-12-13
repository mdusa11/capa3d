-- Capa 3D v6: catálogo público (página sin clave para compartir).
-- Solo cosas nuevas dentro del schema capa3d y funciones public.capa3d_*. Idempotente. Ejecutar como postgres.
-- Reemplaza (create or replace) capa3d_datos, capa3d_guardar_producto y capa3d_guardar_ajustes.
-- Correr DESPUÉS de capa3d.sql / migracion-cola-fotos.sql / migracion-filamento.sql / migracion-piezas.sql / migracion-cotizador.sql.
--
-- capa3d_catalogo() es la ÚNICA función pública sin clave. Devuelve solo lo que Manuel marcó como público
-- (nombre, descripción pública, categoría, foto, precio si «mostrar_precio», nombres de piezas) y los datos de contacto del
-- catálogo. Nunca costos, gramos, horas, extras, pedidos ni clientes. Con catalogo_activo = false devuelve {"activo": false}.

-- 1) Columnas nuevas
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

-- 2) Funciones existentes que cambian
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

-- 3) Catálogo público: sin clave, grant solo a anon. Stable: no escribe nada.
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

-- 4) Permisos: fuera de PUBLIC/authenticated, solo anon ejecuta las de la app.
revoke all on function public.capa3d_datos(text) from public, anon, authenticated;
revoke all on function public.capa3d_guardar_producto(text, jsonb) from public, anon, authenticated;
revoke all on function public.capa3d_guardar_ajustes(text, jsonb) from public, anon, authenticated;
revoke all on function public.capa3d_catalogo() from public, anon, authenticated;

grant execute on function public.capa3d_datos(text) to anon;
grant execute on function public.capa3d_guardar_producto(text, jsonb) to anon;
grant execute on function public.capa3d_guardar_ajustes(text, jsonb) to anon;
grant execute on function public.capa3d_catalogo() to anon;
