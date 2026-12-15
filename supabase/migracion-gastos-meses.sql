-- Gastos a meses: número de mensualidades y forma de pago; más categorías.
alter table capa3d.gastos add column if not exists meses int not null default 1;
alter table capa3d.gastos drop constraint if exists gastos_meses_chk;
alter table capa3d.gastos add constraint gastos_meses_chk check (meses between 1 and 48);
alter table capa3d.gastos add column if not exists forma text;
alter table capa3d.gastos drop constraint if exists gastos_forma_chk;
alter table capa3d.gastos add constraint gastos_forma_chk check (char_length(forma) <= 40);
alter table capa3d.gastos drop constraint if exists gastos_categoria_check;
alter table capa3d.gastos add constraint gastos_categoria_check check (categoria in ('Filamento','Refacciones','Equipo','Empaque','Luz','Envíos','Herramientas','Publicidad','Otro'));

create or replace function public.capa3d_guardar_gasto(p_clave text, p_gasto jsonb)
returns jsonb language plpgsql security definer
set search_path = capa3d, public, extensions as $$
declare v text := capa3d.verificar(p_clave); v_id uuid; v_monto numeric; v_meses int;
begin
  if v <> 'ok' then return jsonb_build_object('error', v); end if;
  if coalesce(trim(p_gasto->>'concepto'), '') = '' then return jsonb_build_object('error', 'concepto'); end if;
  v_monto := round(nullif(p_gasto->>'monto', '')::numeric, 2);
  if v_monto is null or v_monto <= 0 or v_monto > 10000000 then return jsonb_build_object('error', 'monto'); end if;
  if coalesce(nullif(p_gasto->>'categoria', ''), 'Otro') not in ('Filamento','Refacciones','Equipo','Empaque','Luz','Envíos','Herramientas','Publicidad','Otro') then
    return jsonb_build_object('error', 'categoria');
  end if;
  v_meses := coalesce(nullif(p_gasto->>'meses', '')::int, 1);
  if v_meses < 1 or v_meses > 48 then return jsonb_build_object('error', 'meses'); end if;
  v_id := coalesce(nullif(p_gasto->>'id', '')::uuid, gen_random_uuid());
  insert into capa3d.gastos (id, fecha, concepto, categoria, monto, nota, meses, forma)
  values (v_id, coalesce(nullif(p_gasto->>'fecha', '')::date, current_date), left(trim(p_gasto->>'concepto'), 120),
          coalesce(nullif(p_gasto->>'categoria', ''), 'Otro'), v_monto, nullif(left(trim(coalesce(p_gasto->>'nota', '')), 300), ''),
          v_meses, nullif(left(trim(coalesce(p_gasto->>'forma', '')), 40), ''))
  on conflict (id) do update set fecha = excluded.fecha, concepto = excluded.concepto, categoria = excluded.categoria,
    monto = excluded.monto, nota = excluded.nota, meses = excluded.meses, forma = excluded.forma;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;
revoke all on function public.capa3d_guardar_gasto(text, jsonb) from public, anon, authenticated;
grant execute on function public.capa3d_guardar_gasto(text, jsonb) to anon;
notify pgrst, 'reload schema';
