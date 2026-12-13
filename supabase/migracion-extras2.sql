-- Capa 3D v10: solicitudes del catálogo, metas, tiempos de entrega reales y mantenimiento de la impresora.
-- Solo cosas nuevas dentro del schema capa3d y funciones public.capa3d_*. Idempotente. Ejecutar como postgres.
-- Reemplaza (create or replace, misma firma) capa3d_datos, capa3d_guardar_ajustes y capa3d.avisos_calcular.
-- Correr DESPUÉS de capa3d.sql / migracion-*.sql anteriores. Ya está integrado al final de capa3d.sql.
--
-- Solicitudes: capa3d_solicitud(datos) es PÚBLICA (sin clave, grant solo a anon). Solo con el catálogo activo, solo productos
-- públicos (el nombre sale de la base, no del cliente), máx. 20 renglones, 30 solicitudes por hora en total y 3 por teléfono.
-- Siempre responde {ok: true|false}: nunca devuelve datos. No guarda precios; el panel los calcula del catálogo al convertir.
-- Tiempos: pedidos.entregado_en lo fija un trigger al pasar a Entregado (por capa3d_estado_pedido o por guardar_pedido). Los ya
-- entregados reciben actualizado como aproximación (entregado_aprox = true).
-- Mantenimiento: las horas de impresión = horas_iniciales (Ajustes) + minutos de placas Terminadas; viven en capa3d.horas_impresora()
-- para sustituirlas el día que se conecte la impresora real.

-- 1) Solicitudes del catálogo
create table if not exists capa3d.solicitudes (
  id uuid primary key default gen_random_uuid(),
  nombre text check (char_length(nombre) <= 80),
  telefono text check (telefono ~ '^[0-9 ()+-]{7,20}$'),
  acepta boolean not null default false,
  renglones jsonb not null check (jsonb_typeof(renglones) = 'array' and jsonb_array_length(renglones) between 1 and 20),
  estado text not null default 'Nueva' check (estado in ('Nueva','Convertida','Descartada')),
  creado timestamptz not null default now(),
  actualizado timestamptz not null default now()
);
create index if not exists solicitudes_creado_idx on capa3d.solicitudes (creado desc);
alter table capa3d.solicitudes enable row level security;
revoke all on capa3d.solicitudes from public, anon, authenticated;

-- 2) Metas por producto o temporada (solo unidades; el avance lo calcula la app)
create table if not exists capa3d.metas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(nombre) between 1 and 80),
  producto_id uuid references capa3d.productos (id) on delete cascade,
  categoria text check (char_length(categoria) between 1 and 40),
  unidades int not null check (unidades between 1 and 100000),
  inicio date not null,
  fin date not null,
  activa boolean not null default true,
  creado timestamptz not null default now(),
  check (fin >= inicio),
  check (num_nonnulls(producto_id, categoria) = 1)
);
alter table capa3d.metas enable row level security;
revoke all on capa3d.metas from public, anon, authenticated;

-- 3) Tiempos de entrega reales
alter table capa3d.pedidos add column if not exists entregado_en timestamptz;
alter table capa3d.pedidos add column if not exists entregado_aprox boolean not null default false;
update capa3d.pedidos set entregado_en = actualizado, entregado_aprox = true where estado = 'Entregado' and entregado_en is null;

create or replace function capa3d.pedido_entregado()
returns trigger language plpgsql
set search_path = capa3d, public as $$
begin
  if new.estado = 'Entregado' then
    if tg_op = 'INSERT' then
      new.entregado_en := coalesce(new.entregado_en, now());
    elsif old.estado is distinct from 'Entregado' then
      new.entregado_en := now(); new.entregado_aprox := false;
    end if;
  else
    new.entregado_en := null; new.entregado_aprox := false;
  end if;
  return new;
end $$;
revoke all on function capa3d.pedido_entregado() from public, anon, authenticated;
drop trigger if exists pedido_entregado_tg on capa3d.pedidos;
create trigger pedido_entregado_tg before insert or update of estado on capa3d.pedidos
  for each row execute function capa3d.pedido_entregado();

-- 4) Mantenimiento de la impresora
alter table capa3d.ajustes add column if not exists horas_iniciales numeric not null default 0
  constraint ajustes_horas_iniciales_chk check (horas_iniciales between 0 and 100000);

create table if not exists capa3d.mantenimiento (
  id uuid primary key default gen_random_uuid(),
  fecha date not null default ((now() at time zone 'America/Mexico_City')::date),
  tipo text not null check (tipo in ('Limpieza de cama','Engrasar ejes','Cambio de boquilla','Limpieza de boquilla/hotend','Calibración','Revisión de banda','Cambio de PTFE','Otro')),
  nota text check (char_length(nota) <= 500),
  horas numeric not null default 0 check (horas between 0 and 100000),
  creado timestamptz not null default now()
);
create index if not exists mantenimiento_fecha_idx on capa3d.mantenimiento (fecha desc, creado desc);
alter table capa3d.mantenimiento enable row level security;
revoke all on capa3d.mantenimiento from public, anon, authenticated;

create table if not exists capa3d.mant_tareas (
  tipo text primary key check (tipo in ('Limpieza de cama','Engrasar ejes','Cambio de boquilla','Limpieza de boquilla/hotend','Calibración','Revisión de banda','Cambio de PTFE')),
  cada_horas numeric check (cada_horas > 0 and cada_horas <= 100000),
  cada_dias int check (cada_dias > 0 and cada_dias <= 3650),
  activa boolean not null default true,
  creado timestamptz not null default now(),
  check (cada_horas is not null or cada_dias is not null)
);
alter table capa3d.mant_tareas enable row level security;
revoke all on capa3d.mant_tareas from public, anon, authenticated;
-- Valores de partida para una Bambu A1 (editables en la app).
insert into capa3d.mant_tareas (tipo, cada_horas, cada_dias) values
  ('Limpieza de cama', 50, 14), ('Engrasar ejes', 200, 90), ('Limpieza de boquilla/hotend', 100, 30), ('Cambio de boquilla', 500, null),
  ('Calibración', null, 30), ('Revisión de banda', 250, 90), ('Cambio de PTFE', 1000, 365)
on conflict (tipo) do nothing;

-- Horas de impresión. Interna: aquí se cambiará la fuente cuando se conecte la impresora real.
create or replace function capa3d.horas_impresora()
returns numeric language sql stable security definer
set search_path = capa3d, public as $$
  select round(coalesce((select horas_iniciales from capa3d.ajustes where id = 1), 0)
         + coalesce((select sum(minutos) from capa3d.placas where estado = 'Terminada'), 0) / 60.0, 1)
$$;
revoke all on function capa3d.horas_impresora() from public, anon, authenticated;

-- Tareas activas con lo que les falta (horas y días; negativo = vencida). ref = última vez que se hizo ('base' si nunca).
create or replace function capa3d.mant_pendientes(p_ahora timestamptz)
returns table (tipo text, ref text, cada_horas numeric, cada_dias int, resta_h numeric, resta_d int)
language sql stable security definer
set search_path = capa3d, public as $$
  select t.tipo, coalesce(u.id::text, 'base'), t.cada_horas, t.cada_dias,
         case when t.cada_horas is not null then coalesce(u.horas, a.horas_iniciales) + t.cada_horas - capa3d.horas_impresora() end,
         case when t.cada_dias is not null then (coalesce(u.fecha, (t.creado at time zone 'America/Mexico_City')::date) + t.cada_dias - (p_ahora at time zone 'America/Mexico_City')::date)::int end
  from capa3d.mant_tareas t
  cross join (select horas_iniciales from capa3d.ajustes where id = 1) a
  left join lateral (select m.id, m.horas, m.fecha from capa3d.mantenimiento m where m.tipo = t.tipo order by m.fecha desc, m.creado desc limit 1) u on true
  where t.activa
$$;
revoke all on function capa3d.mant_pendientes(timestamptz) from public, anon, authenticated;

-- 5) Funciones existentes que cambian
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
                  'catalogo_intro', a.catalogo_intro, 'instagram', a.instagram, 'horas_iniciales', a.horas_iniciales) from capa3d.ajustes a where a.id = 1),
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
    'clientes', coalesce((select jsonb_agg(to_jsonb(c) order by lower(c.nombre)) from capa3d.clientes c), '[]'::jsonb),
    'solicitudes', coalesce((select jsonb_agg(to_jsonb(s) order by s.creado desc) from (select * from capa3d.solicitudes order by creado desc limit 200) s), '[]'::jsonb),
    'metas', coalesce((select jsonb_agg(to_jsonb(t) order by t.inicio desc, t.creado) from capa3d.metas t), '[]'::jsonb),
    'mantenimiento', coalesce((select jsonb_agg(to_jsonb(x) order by x.fecha desc, x.creado desc) from (select * from capa3d.mantenimiento order by fecha desc, creado desc limit 300) x), '[]'::jsonb),
    'mant_tareas', coalesce((select jsonb_agg(to_jsonb(t) order by t.creado, t.tipo) from capa3d.mant_tareas t), '[]'::jsonb)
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
    anticipo_pct = least(greatest(coalesce(nullif(p_ajustes->>'anticipo_pct', '')::int, anticipo_pct), 0), 100),
    catalogo_activo = coalesce(nullif(p_ajustes->>'catalogo_activo', '')::boolean, catalogo_activo),
    whatsapp_negocio = case when p_ajustes ? 'whatsapp_negocio' then nullif(trim(p_ajustes->>'whatsapp_negocio'), '') else whatsapp_negocio end,
    catalogo_titulo = case when p_ajustes ? 'catalogo_titulo' then coalesce(nullif(trim(p_ajustes->>'catalogo_titulo'), ''), catalogo_titulo) else catalogo_titulo end,
    catalogo_intro = case when p_ajustes ? 'catalogo_intro' then nullif(trim(p_ajustes->>'catalogo_intro'), '') else catalogo_intro end,
    horas_iniciales = least(greatest(coalesce(nullif(p_ajustes->>'horas_iniciales', '')::numeric, horas_iniciales), 0), 100000),
    instagram = case when p_ajustes ? 'instagram' then nullif(trim(both '@ ' from p_ajustes->>'instagram'), '') else instagram end
  where id = 1;
  return jsonb_build_object('ok', true);
end $$;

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
    union all
    select 'solicitud:' || s.id, 'solicitud', 'Nueva solicitud del catálogo',
           coalesce(s.nombre, s.telefono) || ' · ' || (select sum((r->>'cantidad')::int) from jsonb_array_elements(s.renglones) r) || ' piezas',
           'cotizar', 21600, 3
    from capa3d.solicitudes s
    where s.estado = 'Nueva' and s.creado > p_ahora - interval '2 days'
    union all
    select 'mant:' || m.tipo || ':' || m.ref, 'mantenimiento', 'Toca mantenimiento: ' || lower(m.tipo),
           case when m.resta_h <= 0 then 'Se pasó por ' || round(-m.resta_h)::int || ' h de impresión.'
                when m.resta_d < 0 then 'Se pasó por ' || -m.resta_d || ' días.' else 'Vence hoy.' end || ' Regístralo en Cola › Mantenimiento.',
           'cola', 86400, 5
    from capa3d.mant_pendientes(p_ahora) m
    where m.resta_h <= 0 or m.resta_d <= 0
  )
  select coalesce(jsonb_agg(jsonb_build_object('clave', c.clave, 'tipo', c.tipo, 'titulo', c.titulo, 'cuerpo', c.cuerpo, 'vista', c.vista, 'ttl', c.ttl)
           order by c.n, c.clave), '[]'::jsonb) into v
  from cand c
  where not exists (select 1 from capa3d.avisos_enviados e where e.clave = c.clave);
  return v;
end $$;

-- 6) Solicitud pública (sin clave)
create or replace function public.capa3d_solicitud(p_datos jsonb)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare
  v_nom text; v_tel text; v_ren jsonb := '[]'::jsonb; e jsonb; v_prod record; v_c int; v_pers text; v_dig text;
begin
  if not coalesce((select catalogo_activo from capa3d.ajustes where id = 1), false) then return jsonb_build_object('ok', false); end if;
  if jsonb_typeof(p_datos) is distinct from 'object' or p_datos->>'acepta' is distinct from 'true' then return jsonb_build_object('ok', false); end if;
  if jsonb_typeof(p_datos->'renglones') is distinct from 'array' or jsonb_array_length(p_datos->'renglones') not between 1 and 20 then return jsonb_build_object('ok', false); end if;
  if jsonb_typeof(p_datos->'nombre') not in ('string', 'null') and p_datos ? 'nombre' then return jsonb_build_object('ok', false); end if;
  if jsonb_typeof(p_datos->'telefono') not in ('string', 'null') and p_datos ? 'telefono' then return jsonb_build_object('ok', false); end if;
  v_nom := nullif(trim(coalesce(p_datos->>'nombre', '')), '');
  v_tel := nullif(trim(coalesce(p_datos->>'telefono', '')), '');
  if char_length(v_nom) > 80 or (v_tel is not null and v_tel !~ '^[0-9 ()+-]{7,20}$') then return jsonb_build_object('ok', false); end if;
  if v_nom is null and v_tel is null then return jsonb_build_object('ok', false); end if;
  for e in select value from jsonb_array_elements(p_datos->'renglones') loop
    if jsonb_typeof(e) is distinct from 'object' or coalesce(e->>'producto_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or coalesce(e->>'cantidad', '') !~ '^[0-9]{1,2}$' or jsonb_typeof(e->'personalizacion') not in ('string', 'null') and e ? 'personalizacion' then
      return jsonb_build_object('ok', false);
    end if;
    v_c := (e->>'cantidad')::int; v_pers := nullif(trim(coalesce(e->>'personalizacion', '')), '');
    if v_c not between 1 and 99 or char_length(v_pers) > 200 then return jsonb_build_object('ok', false); end if;
    select p.id, p.nombre into v_prod from capa3d.productos p where p.id = (e->>'producto_id')::uuid and p.publico;
    if not found then return jsonb_build_object('ok', false); end if;
    v_ren := v_ren || jsonb_build_array(jsonb_build_object('producto_id', v_prod.id, 'nombre', v_prod.nombre, 'cantidad', v_c, 'personalizacion', v_pers));
  end loop;
  perform pg_advisory_xact_lock(hashtext('capa3d_solicitud'));
  v_dig := regexp_replace(coalesce(v_tel, ''), '[^0-9]', '', 'g');
  if (select count(*) from capa3d.solicitudes where creado > now() - interval '1 hour') >= 30
     or (select count(*) from capa3d.solicitudes where estado = 'Nueva') >= 200
     or (v_dig <> '' and (select count(*) from capa3d.solicitudes where creado > now() - interval '1 hour'
                           and regexp_replace(coalesce(telefono, ''), '[^0-9]', '', 'g') = v_dig) >= 3) then
    return jsonb_build_object('ok', false);
  end if;
  delete from capa3d.solicitudes where estado <> 'Nueva' and creado < now() - interval '90 days';
  insert into capa3d.solicitudes (nombre, telefono, acepta, renglones) values (v_nom, v_tel, true, v_ren);
  return jsonb_build_object('ok', true);
end $$;

-- 7) Solicitudes, metas y mantenimiento (con clave)
create or replace function public.capa3d_estado_solicitud(p_clave text, p_id uuid, p_estado text)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave);
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  if p_estado not in ('Nueva','Convertida','Descartada') then return jsonb_build_object('error', 'estado'); end if;
  update capa3d.solicitudes set estado = p_estado, actualizado = now() where id = p_id;
  if not found then return jsonb_build_object('error', 'solicitud'); end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.capa3d_guardar_meta(p_clave text, p_meta jsonb)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave); v_id uuid; v_prod uuid; v_cat text;
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  if coalesce(trim(p_meta->>'nombre'), '') = '' then return jsonb_build_object('error', 'nombre'); end if;
  v_prod := (select p.id from capa3d.productos p where p.id = nullif(p_meta->>'producto_id', '')::uuid);
  v_cat := nullif(left(trim(coalesce(p_meta->>'categoria', '')), 40), '');
  if num_nonnulls(v_prod, v_cat) <> 1 and v_prod is not null then v_cat := null; end if;
  if num_nonnulls(v_prod, v_cat) <> 1 or coalesce(nullif(p_meta->>'unidades', '')::int, 0) < 1
     or nullif(p_meta->>'inicio', '')::date is null or nullif(p_meta->>'fin', '')::date is null
     or nullif(p_meta->>'fin', '')::date < nullif(p_meta->>'inicio', '')::date then
    return jsonb_build_object('error', 'meta');
  end if;
  v_id := coalesce(nullif(p_meta->>'id', '')::uuid, gen_random_uuid());
  insert into capa3d.metas (id, nombre, producto_id, categoria, unidades, inicio, fin, activa)
  values (v_id, left(trim(p_meta->>'nombre'), 80), v_prod, v_cat, least(nullif(p_meta->>'unidades', '')::int, 100000),
          (p_meta->>'inicio')::date, (p_meta->>'fin')::date, coalesce(nullif(p_meta->>'activa', '')::boolean, true))
  on conflict (id) do update set nombre = excluded.nombre, producto_id = excluded.producto_id, categoria = excluded.categoria,
    unidades = excluded.unidades, inicio = excluded.inicio, fin = excluded.fin, activa = excluded.activa;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.capa3d_borrar_meta(p_clave text, p_id uuid)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave);
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  delete from capa3d.metas where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- Registra (o corrige, con id) un mantenimiento hecho. horas = horas de impresión al momento; sin ese dato se calculan aquí.
create or replace function public.capa3d_guardar_mant(p_clave text, p_mant jsonb)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave); v_id uuid;
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  if p_mant->>'tipo' is null or p_mant->>'tipo' not in ('Limpieza de cama','Engrasar ejes','Cambio de boquilla','Limpieza de boquilla/hotend','Calibración','Revisión de banda','Cambio de PTFE','Otro') then
    return jsonb_build_object('error', 'tipo');
  end if;
  v_id := coalesce(nullif(p_mant->>'id', '')::uuid, gen_random_uuid());
  insert into capa3d.mantenimiento (id, fecha, tipo, nota, horas)
  values (v_id, coalesce(nullif(p_mant->>'fecha', '')::date, (now() at time zone 'America/Mexico_City')::date), p_mant->>'tipo',
          nullif(left(trim(coalesce(p_mant->>'nota', '')), 500), ''),
          least(greatest(coalesce(nullif(p_mant->>'horas', '')::numeric, capa3d.horas_impresora()), 0), 100000))
  on conflict (id) do update set fecha = excluded.fecha, tipo = excluded.tipo, nota = excluded.nota, horas = excluded.horas;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create or replace function public.capa3d_borrar_mant(p_clave text, p_id uuid)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave);
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  delete from capa3d.mantenimiento where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- Cambia cada cuántas horas/días toca una tarea (o la apaga).
create or replace function public.capa3d_guardar_mant_tarea(p_clave text, p_tarea jsonb)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave); v_h numeric := nullif(p_tarea->>'cada_horas', '')::numeric; v_d int := nullif(p_tarea->>'cada_dias', '')::int;
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  if p_tarea->>'tipo' is null or not exists (select 1 from capa3d.mant_tareas where tipo = p_tarea->>'tipo') then return jsonb_build_object('error', 'tipo'); end if;
  if (v_h is null and v_d is null) or coalesce(v_h, 1) <= 0 or coalesce(v_d, 1) <= 0 then return jsonb_build_object('error', 'intervalo'); end if;
  update capa3d.mant_tareas set cada_horas = least(v_h, 100000), cada_dias = least(v_d, 3650),
    activa = coalesce(nullif(p_tarea->>'activa', '')::boolean, activa)
  where tipo = p_tarea->>'tipo';
  return jsonb_build_object('ok', true);
end $$;

-- 8) Permisos: fuera de PUBLIC/authenticated, solo anon ejecuta las funciones de la app.
revoke all on function public.capa3d_solicitud(jsonb) from public, anon, authenticated;
revoke all on function public.capa3d_estado_solicitud(text, uuid, text) from public, anon, authenticated;
revoke all on function public.capa3d_guardar_meta(text, jsonb) from public, anon, authenticated;
revoke all on function public.capa3d_borrar_meta(text, uuid) from public, anon, authenticated;
revoke all on function public.capa3d_guardar_mant(text, jsonb) from public, anon, authenticated;
revoke all on function public.capa3d_borrar_mant(text, uuid) from public, anon, authenticated;
revoke all on function public.capa3d_guardar_mant_tarea(text, jsonb) from public, anon, authenticated;
grant execute on function public.capa3d_solicitud(jsonb) to anon;
grant execute on function public.capa3d_estado_solicitud(text, uuid, text) to anon;
grant execute on function public.capa3d_guardar_meta(text, jsonb) to anon;
grant execute on function public.capa3d_borrar_meta(text, uuid) to anon;
grant execute on function public.capa3d_guardar_mant(text, jsonb) to anon;
grant execute on function public.capa3d_borrar_mant(text, uuid) to anon;
grant execute on function public.capa3d_guardar_mant_tarea(text, jsonb) to anon;
