-- Catálogo: si el modelo tiene variante (el color), el nombre que ve el cliente es "Nombre · VARIANTE".
-- Mismos permisos (create or replace conserva los grant: anon y authenticated pueden ejecutarla).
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
    select s.datos->>'modeloId' as mid, s.datos->>'talle' as talle, greatest(0, privado.stock_num(s.datos)) as q
    from public.stock s
    where not s.borrado and coalesce((s.datos->>'activo')::boolean, true)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id,
      'num', (m.datos->>'num')::int,
      'nombre', (m.datos->>'nombre') || coalesce(' · ' || nullif(trim(m.datos->>'variante'), ''), ''),
      'categoria', m.datos->>'categoria',
      'precio', (m.datos->>'precioVenta')::numeric,
      'fotos', m.datos->'fotos',
      'publicado_en', m.datos->>'publicadoEn',
      'talles', (select jsonb_object_agg(t.talle, t.q) from t where t.mid = m.id)
    ) order by (m.datos->>'num')::int desc), '[]'::jsonb)
  from m
  where exists (select 1 from t where t.mid = m.id and t.q > 0);
$function$;
