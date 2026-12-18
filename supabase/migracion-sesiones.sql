-- v12: sesiones recordadas por dispositivo (para la app instalada en el celular).
-- El dispositivo guarda un pase aleatorio («dev.» + 43 caracteres), nunca la clave. Aquí solo se guarda su sha256.
-- El pase sirve en lugar de la clave en todas las RPC (capa3d.verificar lo acepta). Caduca tras 180 días sin uso.
create table if not exists capa3d.sesiones (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  nombre text check (char_length(nombre) <= 80),
  creado timestamptz not null default now(),
  ultimo_uso timestamptz not null default now()
);
alter table capa3d.sesiones enable row level security;

create or replace function capa3d.verificar(p_clave text)
returns text language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare h text; s uuid;
begin
  delete from capa3d.intentos where creado < now() - interval '1 day';
  if (select count(*) from capa3d.intentos where creado > now() - interval '15 minutes') >= 10 then
    return 'bloqueado';
  end if;
  if p_clave like 'dev.%' then
    select id into s from capa3d.sesiones
      where token_hash = encode(digest(p_clave, 'sha256'), 'hex') and ultimo_uso > now() - interval '180 days';
    if s is null then
      insert into capa3d.intentos default values;
      return 'clave';
    end if;
    update capa3d.sesiones set ultimo_uso = now() where id = s and ultimo_uso < now() - interval '1 hour';
    return 'ok';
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

-- Crea el pase de un dispositivo. Pide la clave real (no otro pase).
create or replace function public.capa3d_crear_sesion(p_clave text, p_nombre text)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare t text;
begin
  if p_clave is null or p_clave like 'dev.%' then return jsonb_build_object('error', 'clave'); end if;
  if capa3d.verificar(p_clave) <> 'ok' then return jsonb_build_object('error', 'clave'); end if;
  delete from capa3d.sesiones where ultimo_uso < now() - interval '180 days';
  if (select count(*) from capa3d.sesiones) >= 20 then
    delete from capa3d.sesiones where id = (select id from capa3d.sesiones order by ultimo_uso limit 1);
  end if;
  t := 'dev.' || translate(rtrim(encode(gen_random_bytes(32), 'base64'), '='), '+/', '-_');
  insert into capa3d.sesiones (token_hash, nombre) values (encode(digest(t, 'sha256'), 'hex'), left(nullif(trim(p_nombre), ''), 80));
  return jsonb_build_object('ok', true, 'token', t);
end $$;

-- Cierra la sesión de este dispositivo (borra su pase).
create or replace function public.capa3d_cerrar_sesion(p_token text)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
begin
  if p_token like 'dev.%' then
    delete from capa3d.sesiones where token_hash = encode(digest(p_token, 'sha256'), 'hex');
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Cierra la sesión en todos los dispositivos.
create or replace function public.capa3d_cerrar_sesiones(p_clave text)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave); n int;
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  delete from capa3d.sesiones where true;
  get diagnostics n = row_count;
  return jsonb_build_object('ok', true, 'cerradas', n);
end $$;

-- Al cambiar la clave se cierran todas las sesiones recordadas.
create or replace function public.capa3d_set_clave(p_nueva text)
returns void language plpgsql security definer
set search_path = capa3d, public, extensions as $$
begin
  if p_nueva is null or char_length(p_nueva) < 8 then raise exception 'La clave debe tener al menos 8 caracteres'; end if;
  if p_nueva like 'dev.%' then raise exception 'La clave no puede empezar con «dev.»'; end if;
  update capa3d.ajustes set clave_hash = crypt(p_nueva, gen_salt('bf', 10)) where id = 1;
  delete from capa3d.intentos where true;
  delete from capa3d.sesiones where true;
end $$;

revoke all on function public.capa3d_crear_sesion(text, text) from public, anon, authenticated;
revoke all on function public.capa3d_cerrar_sesion(text) from public, anon, authenticated;
revoke all on function public.capa3d_cerrar_sesiones(text) from public, anon, authenticated;
revoke all on function public.capa3d_set_clave(text) from public, anon, authenticated;
grant execute on function public.capa3d_crear_sesion(text, text) to anon;
grant execute on function public.capa3d_cerrar_sesion(text) to anon;
grant execute on function public.capa3d_cerrar_sesiones(text) to anon;
notify pgrst, 'reload schema';
