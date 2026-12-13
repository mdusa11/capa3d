-- Capa 3D v3: inventario de filamento (rollos) + filamento por placa.
-- Solo cosas nuevas dentro del schema capa3d y funciones public.capa3d_*. Idempotente. Ejecutar como postgres.
-- Reemplaza (create or replace) capa3d_datos, capa3d_guardar_ajustes, capa3d_guardar_placa, capa3d_borrar_placa y capa3d_estado_placa.
-- Correr DESPUÉS de capa3d.sql / migracion-cola-fotos.sql.

-- 1) Columna nueva en ajustes: umbral de «se está acabando»
alter table capa3d.ajustes add column if not exists alerta_g int not null default 150
  constraint ajustes_alerta_g_chk check (alerta_g between 0 and 5000);

-- 2) Tablas nuevas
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

-- 3) Funciones internas (sin acceso de la API)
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
        to_jsonb(x) || jsonb_build_object(
          'items', coalesce((
            select jsonb_agg(jsonb_build_object('item_id', pi.item_id, 'cantidad', pi.cantidad, 'aplicado', pi.aplicado) order by pi.item_id)
            from capa3d.placa_items pi where pi.placa_id = x.id), '[]'::jsonb),
          'filamentos', coalesce((
            select jsonb_agg(jsonb_build_object('rollo_id', f.rollo_id, 'gramos', f.gramos, 'aplicado', f.aplicado) order by f.rollo_id)
            from capa3d.placa_filamentos f where f.placa_id = x.id), '[]'::jsonb))
        order by x.orden, x.creado)
      from capa3d.placas x), '[]'::jsonb),
    'rollos', coalesce((select jsonb_agg(to_jsonb(r) order by r.activo desc, r.material, r.color, r.creado) from capa3d.rollos r), '[]'::jsonb)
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
    alerta_g = least(greatest(coalesce(nullif(p_ajustes->>'alerta_g', '')::int, alerta_g), 0), 5000)
  where id = 1;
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
    insert into capa3d.placa_items (placa_id, item_id, cantidad)
    select distinct on (i.id) v_id, i.id,
           least(greatest(coalesce(nullif(e.value->>'cantidad', '')::int, 1), 1), i.cantidad)
    from jsonb_array_elements(coalesce(p_placa->'items', '[]'::jsonb)) as e(value)
    join capa3d.pedido_items i on i.id = nullif(e.value->>'item_id', '')::uuid
    order by i.id;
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

-- Cambia el estado. Al entrar a Terminada suma a hechas y descuenta filamento; al salir de Terminada lo devuelve. Todo en una transacción.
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
  if v_est = 'Terminada' then
    perform capa3d.revertir_placa(p_id);
    perform capa3d.revertir_filamento(p_id);
  end if;
  if p_estado = 'Terminada' then
    update capa3d.placa_items pi set aplicado = greatest(least(pi.cantidad, i.cantidad - i.hechas), 0)
      from capa3d.pedido_items i where pi.placa_id = p_id and i.id = pi.item_id;
    update capa3d.pedido_items i set hechas = i.hechas + pi.aplicado
      from capa3d.placa_items pi where pi.placa_id = p_id and pi.item_id = i.id and pi.aplicado > 0;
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

-- 5) Rollos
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

-- 6) Pago de pedido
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

-- 7) Permisos: fuera de PUBLIC/authenticated, solo anon ejecuta las de la app.
revoke all on function public.capa3d_datos(text) from public, anon, authenticated;
revoke all on function public.capa3d_guardar_ajustes(text, jsonb) from public, anon, authenticated;
revoke all on function public.capa3d_guardar_placa(text, jsonb) from public, anon, authenticated;
revoke all on function public.capa3d_borrar_placa(text, uuid) from public, anon, authenticated;
revoke all on function public.capa3d_estado_placa(text, uuid, text) from public, anon, authenticated;
revoke all on function public.capa3d_guardar_rollo(text, jsonb) from public, anon, authenticated;
revoke all on function public.capa3d_borrar_rollo(text, uuid) from public, anon, authenticated;
revoke all on function public.capa3d_ajustar_rollo(text, uuid, text, numeric) from public, anon, authenticated;
revoke all on function public.capa3d_rollo_nuevo(text, uuid) from public, anon, authenticated;
revoke all on function public.capa3d_pago(text, uuid, numeric) from public, anon, authenticated;

grant execute on function public.capa3d_datos(text) to anon;
grant execute on function public.capa3d_guardar_ajustes(text, jsonb) to anon;
grant execute on function public.capa3d_guardar_placa(text, jsonb) to anon;
grant execute on function public.capa3d_borrar_placa(text, uuid) to anon;
grant execute on function public.capa3d_estado_placa(text, uuid, text) to anon;
grant execute on function public.capa3d_guardar_rollo(text, jsonb) to anon;
grant execute on function public.capa3d_borrar_rollo(text, uuid) to anon;
grant execute on function public.capa3d_ajustar_rollo(text, uuid, text, numeric) to anon;
grant execute on function public.capa3d_rollo_nuevo(text, uuid) to anon;
grant execute on function public.capa3d_pago(text, uuid, numeric) to anon;
