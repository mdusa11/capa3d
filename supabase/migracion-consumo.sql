-- Consumo de tokens del Asistente por modelo.
create table if not exists capa3d.consumo (
  id bigserial primary key,
  creado timestamptz not null default now(),
  modelo text not null,
  elegido text not null,
  entrada integer not null default 0,
  salida integer not null default 0,
  cache_lectura integer not null default 0,
  cache_escritura integer not null default 0,
  llamadas integer not null default 1
);
create index if not exists consumo_creado on capa3d.consumo (creado);
alter table capa3d.consumo enable row level security;

create or replace function public.capa3d_registrar_consumo(p_clave text, p_usos jsonb)
returns jsonb language plpgsql security definer set search_path to 'capa3d', 'public', 'extensions' as $$
declare v text := capa3d.verificar(p_clave); u jsonb;
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  if jsonb_typeof(p_usos) <> 'array' or jsonb_array_length(p_usos) > 4 then return jsonb_build_object('error', 'formato'); end if;
  for u in select * from jsonb_array_elements(p_usos) loop
    insert into capa3d.consumo (modelo, elegido, entrada, salida, cache_lectura, cache_escritura, llamadas)
    values (left(u->>'modelo', 60), left(u->>'elegido', 60),
      least(greatest(coalesce((u->>'entrada')::int, 0), 0), 5000000),
      least(greatest(coalesce((u->>'salida')::int, 0), 0), 1000000),
      least(greatest(coalesce((u->>'cache_lectura')::int, 0), 0), 5000000),
      least(greatest(coalesce((u->>'cache_escritura')::int, 0), 0), 5000000),
      least(greatest(coalesce((u->>'llamadas')::int, 1), 1), 50));
  end loop;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.capa3d_consumo(p_clave text)
returns jsonb language plpgsql security definer set search_path to 'capa3d', 'public', 'extensions' as $$
declare v text := capa3d.verificar(p_clave);
  hoy date := (now() at time zone 'America/Mexico_City')::date;
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  return jsonb_build_object('filas', coalesce((
    select jsonb_agg(x) from (
      select modelo, periodo, count(*) preguntas, sum(entrada) entrada, sum(salida) salida,
        sum(cache_lectura) cache_lectura, sum(cache_escritura) cache_escritura
      from capa3d.consumo c
      cross join lateral (values ('total'),
        (case when (c.creado at time zone 'America/Mexico_City')::date = hoy then 'hoy' end),
        (case when date_trunc('month', c.creado at time zone 'America/Mexico_City') = date_trunc('month', hoy::timestamp) then 'mes' end)) p(periodo)
      where periodo is not null
      group by modelo, periodo
    ) x), '[]'::jsonb));
end $$;

revoke all on function public.capa3d_registrar_consumo(text, jsonb) from public, anon, authenticated;
revoke all on function public.capa3d_consumo(text) from public, anon, authenticated;
grant execute on function public.capa3d_registrar_consumo(text, jsonb) to anon;
grant execute on function public.capa3d_consumo(text) to anon;
