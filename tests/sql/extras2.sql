\set ON_ERROR_STOP 1
select public.capa3d_set_clave('clave12345');
insert into capa3d.productos (id, nombre, precio, publico, categoria) values ('11111111-1111-1111-1111-111111111111','Reno',120,true,'Navidad'),('22222222-2222-2222-2222-222222222222','Secreto',50,false,'Navidad');
\echo --- solicitud sin catalogo activo (false)
select public.capa3d_solicitud('{"acepta":true,"nombre":"Ana","renglones":[{"producto_id":"11111111-1111-1111-1111-111111111111","cantidad":2}]}');
update capa3d.ajustes set catalogo_activo = true where id = 1;
\echo --- ok
select public.capa3d_solicitud('{"acepta":true,"nombre":"Ana","telefono":"33 1234 5678","renglones":[{"producto_id":"11111111-1111-1111-1111-111111111111","cantidad":2,"personalizacion":"Ana","nombre":"HACK","precio":1}]}');
\echo --- falsos: sin acepta, privado, uuid raro, cantidad 0, cantidad texto, 21 renglones, tel malo, sin contacto
select public.capa3d_solicitud('{"acepta":false,"nombre":"Ana","renglones":[{"producto_id":"11111111-1111-1111-1111-111111111111","cantidad":2}]}');
select public.capa3d_solicitud('{"acepta":true,"nombre":"Ana","renglones":[{"producto_id":"22222222-2222-2222-2222-222222222222","cantidad":2}]}');
select public.capa3d_solicitud('{"acepta":true,"nombre":"Ana","renglones":[{"producto_id":"nope","cantidad":2}]}');
select public.capa3d_solicitud('{"acepta":true,"nombre":"Ana","renglones":[{"producto_id":"11111111-1111-1111-1111-111111111111","cantidad":0}]}');
select public.capa3d_solicitud('{"acepta":true,"nombre":"Ana","renglones":[{"producto_id":"11111111-1111-1111-1111-111111111111","cantidad":"x"}]}');
select public.capa3d_solicitud(jsonb_build_object('acepta',true,'nombre','Ana','renglones',(select jsonb_agg(jsonb_build_object('producto_id','11111111-1111-1111-1111-111111111111','cantidad',1)) from generate_series(1,21))));
select public.capa3d_solicitud('{"acepta":true,"telefono":"abc","renglones":[{"producto_id":"11111111-1111-1111-1111-111111111111","cantidad":1}]}');
select public.capa3d_solicitud('{"acepta":true,"renglones":[{"producto_id":"11111111-1111-1111-1111-111111111111","cantidad":1}]}');
select public.capa3d_solicitud('[1]'); select public.capa3d_solicitud(null); select public.capa3d_solicitud('{"acepta":true,"nombre":5,"renglones":[]}');
select public.capa3d_solicitud('{"acepta":true,"nombre":"Ana","renglones":[{"producto_id":"11111111-1111-1111-1111-111111111111","cantidad":1,"personalizacion":{"a":1}}]}');
select public.capa3d_solicitud(jsonb_build_object('acepta',true,'nombre',repeat('x',81),'renglones','[{"producto_id":"11111111-1111-1111-1111-111111111111","cantidad":1}]'::jsonb));
\echo --- filas guardadas (1) y sin precio
select count(*), bool_or(renglones::text like '%precio%'), min(renglones->0->>'nombre'), min(renglones->0->>'cantidad') from capa3d.solicitudes;
\echo --- limite por telefono (3 por hora): 2da y 3ra ok, 4ta false
select public.capa3d_solicitud('{"acepta":true,"telefono":"(33) 1234-5678","renglones":[{"producto_id":"11111111-1111-1111-1111-111111111111","cantidad":1}]}');
select public.capa3d_solicitud('{"acepta":true,"telefono":"3312345678","renglones":[{"producto_id":"11111111-1111-1111-1111-111111111111","cantidad":1}]}');
select public.capa3d_solicitud('{"acepta":true,"telefono":"33 1234 5678","renglones":[{"producto_id":"11111111-1111-1111-1111-111111111111","cantidad":1}]}');
\echo --- tope global 30/h
do $$ declare i int; r jsonb; ok int := 0; begin for i in 1..40 loop r := public.capa3d_solicitud(jsonb_build_object('acepta',true,'nombre','N'||i,'renglones','[{"producto_id":"11111111-1111-1111-1111-111111111111","cantidad":1}]'::jsonb)); if r->>'ok' = 'true' then ok := ok + 1; end if; end loop; raise notice 'aceptadas en la tanda: % (total filas %)', ok, (select count(*) from capa3d.solicitudes); end $$;
\echo --- permisos
select has_function_privilege('anon','public.capa3d_solicitud(jsonb)','execute') anon_sol, has_function_privilege('authenticated','public.capa3d_solicitud(jsonb)','execute') auth_sol, has_function_privilege('public','public.capa3d_solicitud(jsonb)','execute') pub_sol,
 has_function_privilege('anon','capa3d.horas_impresora()','execute') h, has_table_privilege('anon','capa3d.solicitudes','select') t;
select p.proname, has_function_privilege('anon',p.oid,'execute') anon, has_function_privilege('authenticated',p.oid,'execute') auth from pg_proc p where proname in ('capa3d_estado_solicitud','capa3d_guardar_meta','capa3d_borrar_meta','capa3d_guardar_mant','capa3d_borrar_mant','capa3d_guardar_mant_tarea') order by 1;
\echo --- estado solicitud y datos
select public.capa3d_estado_solicitud('mala', gen_random_uuid(), 'Nueva');
select public.capa3d_estado_solicitud('clave12345', gen_random_uuid(), 'Nueva');
select public.capa3d_estado_solicitud('clave12345', (select id from capa3d.solicitudes limit 1), 'Descartada');
select jsonb_array_length(public.capa3d_datos('clave12345')->'solicitudes') n_sol, public.capa3d_datos('clave12345')->'ajustes'->'horas_iniciales' hi, jsonb_array_length(public.capa3d_datos('clave12345')->'mant_tareas') tareas;
\echo --- metas
select public.capa3d_guardar_meta('clave12345','{"nombre":"Navidad 2026: renos","producto_id":"11111111-1111-1111-1111-111111111111","unidades":50,"inicio":"2026-11-01","fin":"2026-12-24"}');
select public.capa3d_guardar_meta('clave12345','{"nombre":"Cat","categoria":"Navidad","unidades":100,"inicio":"2026-11-01","fin":"2026-12-24"}');
select public.capa3d_guardar_meta('clave12345','{"nombre":"x","unidades":100,"inicio":"2026-11-01","fin":"2026-12-24"}');
select public.capa3d_guardar_meta('clave12345','{"nombre":"x","categoria":"a","unidades":100,"inicio":"2026-12-01","fin":"2026-11-24"}');
select public.capa3d_guardar_meta('clave12345','{"nombre":"x","categoria":"a","unidades":0,"inicio":"2026-11-01","fin":"2026-11-24"}');
select jsonb_array_length(public.capa3d_datos('clave12345')->'metas');
delete from capa3d.productos where id = '22222222-2222-2222-2222-222222222222';
\echo --- tiempos: trigger
insert into capa3d.pedidos (id, cliente, estado, creado) values ('aaaaaaaa-0000-0000-0000-000000000001','P1','Imprimiendo', now() - interval '5 days');
select public.capa3d_estado_pedido('clave12345','aaaaaaaa-0000-0000-0000-000000000001','Entregado');
select estado, entregado_en is not null en, entregado_aprox from capa3d.pedidos where id='aaaaaaaa-0000-0000-0000-000000000001';
select public.capa3d_estado_pedido('clave12345','aaaaaaaa-0000-0000-0000-000000000001','Listo');
select estado, entregado_en is not null en from capa3d.pedidos where id='aaaaaaaa-0000-0000-0000-000000000001';
select public.capa3d_guardar_pedido('clave12345','{"id":"aaaaaaaa-0000-0000-0000-000000000001","cliente":"P1","estado":"Entregado","items":[]}');
select estado, entregado_en is not null en, entregado_aprox from capa3d.pedidos where id='aaaaaaaa-0000-0000-0000-000000000001';
update capa3d.pedidos set notas='x' where id='aaaaaaaa-0000-0000-0000-000000000001';
select entregado_en is not null from capa3d.pedidos where id='aaaaaaaa-0000-0000-0000-000000000001';
\echo --- mantenimiento
select public.capa3d_guardar_ajustes('clave12345','{"horas_iniciales":120.5}');
insert into capa3d.placas (nombre, minutos, estado) values ('t1', 600, 'Terminada'), ('t2', 600, 'En cola');
select capa3d.horas_impresora();
select tipo, ref, resta_h, resta_d from capa3d.mant_pendientes(now()) order by 1;
select public.capa3d_guardar_mant('clave12345','{"tipo":"Engrasar ejes","nota":"ok"}');
select tipo, horas, fecha from capa3d.mantenimiento;
select public.capa3d_guardar_mant('clave12345','{"tipo":"Raro"}');
select public.capa3d_guardar_mant_tarea('clave12345','{"tipo":"Calibración","cada_horas":null,"cada_dias":null}');
select public.capa3d_guardar_mant_tarea('clave12345','{"tipo":"Calibración","cada_dias":10}');
select public.capa3d_guardar_mant_tarea('clave12345','{"tipo":"Otro","cada_dias":10}');
\echo --- avisos 40 dias despues
select jsonb_path_query_array(capa3d.avisos_calcular(now() + interval '40 days'), '$[*].titulo');
select jsonb_path_query_array(capa3d.avisos_calcular(now()), '$[*].titulo');
select jsonb_path_query_array(capa3d.avisos_calcular(now()), '$[*] ? (@.tipo == "solicitud")');
