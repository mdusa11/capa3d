-- Avisos en el celular (Web Push). Idempotente. Ejecutar como postgres.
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
