-- Reservas de 2 horas (4/12).
-- Un pedido web sin pagar es una RESERVA: aparta las prendas (el stock ya baja al cargarlas) hasta datos.reservaHasta.
-- 1) catalogo_publico() devuelve además 'reservados' { talle: unidades } para mostrar "en reserva" (no se puede elegir).
-- 2) privado.vencer_reservas(): cada 5 min, las reservas vencidas sin pago pasan a 'abandonado' (reservaVencida = true)
--    y las prendas vuelven al stock con un movimiento 'liberado' por prenda.

create or replace function public.catalogo_publico()
 returns jsonb
 language sql
 stable security definer
 set search_path to 'public', 'privado'
as $function$
  with m as (
    select id, datos from public.modelos
    where not borrado
      and coalesce((datos->>'publicado')::boolean, false)
      and coalesce((datos->>'activo')::boolean, true)
      and jsonb_typeof(datos->'fotos') = 'array' and jsonb_array_length(datos->'fotos') > 0
      and coalesce((datos->>'precioVenta')::numeric, 0) > 0
  ), t as (
    select s.id as sid, s.datos->>'modeloId' as mid, s.datos->>'talle' as talle, greatest(0, privado.stock_num(s.datos)) as q
    from public.stock s
    where not s.borrado and coalesce((s.datos->>'activo')::boolean, true)
  ), r as (
    select t.mid, t.talle, sum(greatest(1, coalesce((pr->>'qty')::int, 1)))::int as n
    from public.pedidos p
    cross join lateral jsonb_array_elements(coalesce(p.datos->'prendas', '[]'::jsonb)) pr
    join t on t.sid = pr->>'stockId'
    where not p.borrado and p.estado = 'pendiente'
      and coalesce(p.datos->'pago', 'null'::jsonb) = 'null'::jsonb
      and coalesce(p.datos->'cambio', 'null'::jsonb) = 'null'::jsonb
      and (coalesce(p.datos->>'reservaHasta', '') = '' or (p.datos->>'reservaHasta')::timestamptz > now())
    group by 1, 2
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id,
      'num', (m.datos->>'num')::int,
      'nombre', (m.datos->>'nombre') || coalesce(' · ' || nullif(trim(m.datos->>'variante'), ''), ''),
      'categoria', m.datos->>'categoria',
      'precio', (m.datos->>'precioVenta')::numeric,
      'fotos', m.datos->'fotos',
      'publicado_en', m.datos->>'publicadoEn',
      'talles', (select jsonb_object_agg(t.talle, t.q) from t where t.mid = m.id),
      'reservados', coalesce((select jsonb_object_agg(r.talle, r.n) from r where r.mid = m.id), '{}'::jsonb)
    ) order by (m.datos->>'num')::int desc), '[]'::jsonb)
  from m
  where exists (select 1 from t where t.mid = m.id and t.q > 0)
     or exists (select 1 from r where r.mid = m.id and r.n > 0);
$function$;

create or replace function privado.vencer_reservas()
 returns integer
 language plpgsql
 security definer
 set search_path to 'public', 'privado'
as $function$
declare
  p record; pr jsonb; i int; n int := 0;
  hoy text := to_char((now() at time zone 'America/Montevideo')::date, 'YYYY-MM-DD');
begin
  perform set_config('emma.aplicar_stock', '1', true);
  for p in
    select * from public.pedidos
    where not borrado and estado = 'pendiente'
      and coalesce(datos->>'reservaHasta', '') <> ''
      and (datos->>'reservaHasta')::timestamptz < now()
      and coalesce(datos->'pago', 'null'::jsonb) = 'null'::jsonb
      and coalesce(datos->'cambio', 'null'::jsonb) = 'null'::jsonb
      and coalesce((datos->>'saldoAplicado')::numeric, 0) = 0
    for update
  loop
    i := 0;
    for pr in select * from jsonb_array_elements(coalesce(p.datos->'prendas', '[]'::jsonb)) loop
      i := i + 1;
      if coalesce(pr->>'stockId', '') <> '' then
        insert into public.movimientos (id, stock_id, fecha, cantidad, motivo, ref)
        values (p.id || '-venc' || i, pr->>'stockId', now(), greatest(1, coalesce((pr->>'qty')::int, 1)), 'liberado', p.id)
        on conflict (id) do nothing;
      end if;
    end loop;
    update public.pedidos
       set estado = 'abandonado',
           datos = jsonb_set(jsonb_set(datos, '{estado}', '"abandonado"'), '{fechas}',
                     coalesce(datos->'fechas', '{}'::jsonb) || jsonb_build_object('abandonado', hoy))
                   || '{"reservaVencida": true}'::jsonb,
           actualizado = now()
     where id = p.id;
    n := n + 1;
  end loop;
  return n;
end $function$;

revoke all on function privado.vencer_reservas() from public, anon, authenticated;

select cron.schedule('vencer-reservas', '*/5 * * * *', 'select privado.vencer_reservas()');
