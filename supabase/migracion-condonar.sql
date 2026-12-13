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
