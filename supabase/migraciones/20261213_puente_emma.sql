-- Puente Emma → Distrito (13/12/2026)
-- La app de la otra tienda (live) llama estas funciones con la clave del puente.
-- La clave NUNCA va en este archivo: en privado.puente solo queda su hash (bcrypt).
-- Las funciones mueven stock con un movimiento motivo 'emma' (ref 'emma:<pedido>'),
-- usando emma.aplicar_stock = '1' para que el trigger aplicar_movimiento lo aplique
-- (igual que privado.vencer_reservas). No se cambia ningún trigger.

create table if not exists privado.puente (
  id int primary key default 1 check (id = 1),
  hash text not null,
  creado timestamptz not null default now()
);

create table if not exists privado.emma_apartado (
  pedido_id text not null,
  live_fecha date,
  stock_id text not null,
  codigo text not null,
  qty int not null default 0,
  actualizado timestamptz not null default now(),
  primary key (pedido_id, stock_id)
);

create table if not exists privado.emma_pagos (
  pedido_id text primary key,
  live_fecha date,
  medio text,
  items jsonb not null default '[]'::jsonb,
  total int not null default 0,
  actualizado timestamptz not null default now(),
  anulado boolean not null default false
);

revoke all on privado.puente, privado.emma_apartado, privado.emma_pagos from public, anon, authenticated;

-- ── Ayudas internas ─────────────────────────────────────────
create or replace function privado.puente_ok(p_clave text) returns boolean
language sql stable security definer set search_path = privado, extensions as $$
  select coalesce(length(p_clave), 0) >= 16
     and exists (select 1 from privado.puente where hash = extensions.crypt(p_clave, hash));
$$;

-- "D0007", "d0007", "P0007", "0007" → "0007"
create or replace function privado.puente_cod(p text) returns text
language sql immutable as $$
  select regexp_replace(upper(trim(coalesce(p, ''))), '^[DP]([0-9])', '\1');
$$;

create or replace function privado.puente_fila(p_stock_id text) returns jsonb
language sql stable security definer set search_path = public, privado as $$
  select jsonb_build_object(
    'codigo', 'D' || s.codigo,
    'nombre', coalesce(nullif(m.datos->>'nombre', ''), regexp_replace(coalesce(s.datos->>'descripcion', ''), ' (T\.|·).*$', '')),
    'talle', coalesce(s.datos->>'talle', ''),
    'variante', nullif(m.datos->>'variante', ''),
    'precio', coalesce(nullif(m.datos->>'precioVenta', '')::numeric, nullif(s.datos->>'precioVenta', '')::numeric, 0)::int,
    'stock', greatest(0, privado.stock_num(s.datos)))
  from public.stock s
  left join public.modelos m on m.id = s.datos->>'modeloId' and not m.borrado
  where s.id = p_stock_id;
$$;

create or replace function privado.puente_activa(p_stock_id text) returns boolean
language sql stable security definer set search_path = public, privado as $$
  select coalesce(s.datos->>'activo', 'true') <> 'false'
     and coalesce(m.datos->>'activo', 'true') <> 'false'
  from public.stock s
  left join public.modelos m on m.id = s.datos->>'modeloId' and not m.borrado
  where s.id = p_stock_id and not s.borrado;
$$;

revoke all on function privado.puente_ok(text), privado.puente_cod(text), privado.puente_fila(text), privado.puente_activa(text) from public, anon, authenticated;

-- ── 1. Catálogo ─────────────────────────────────────────────
create or replace function public.puente_catalogo(clave text) returns jsonb
language plpgsql stable security definer set search_path = public, privado as $$
begin
  if not privado.puente_ok(clave) then return jsonb_build_object('ok', false, 'error', 'clave inválida'); end if;
  return jsonb_build_object('ok', true, 'prendas', coalesce((
    select jsonb_agg(privado.puente_fila(s.id) order by s.codigo)
    from public.stock s
    where not s.borrado and s.codigo ~ '^[0-9]{4}$' and privado.puente_activa(s.id)), '[]'::jsonb));
end $$;

-- ── 2. Una prenda ───────────────────────────────────────────
create or replace function public.puente_prenda(clave text, codigo text) returns jsonb
language plpgsql stable security definer set search_path = public, privado as $$
declare sid text;
begin
  if not privado.puente_ok(clave) then return jsonb_build_object('ok', false, 'error', 'clave inválida'); end if;
  select s.id into sid from public.stock s where not s.borrado and s.codigo = privado.puente_cod(puente_prenda.codigo) limit 1;
  if sid is null then return jsonb_build_object('ok', false, 'error', 'no existe'); end if;
  if not privado.puente_activa(sid) then return jsonb_build_object('ok', false, 'error', 'archivada'); end if;
  return jsonb_build_object('ok', true) || privado.puente_fila(sid);
end $$;

-- ── 3. Sync: deja apartado para el pedido exactamente lo que dice items ──
create or replace function public.puente_sync(clave text, pedido_id text, live_fecha date, items jsonb) returns jsonb
language plpgsql security definer set search_path = public, privado as $$
declare
  r record; cur int; libre int; mover int; queda int;
  res jsonb := '[]'::jsonb; malos jsonb := '[]'::jsonb;
begin
  if not privado.puente_ok(clave) then return jsonb_build_object('ok', false, 'error', 'clave inválida'); end if;
  if coalesce(trim(puente_sync.pedido_id), '') = '' then return jsonb_build_object('ok', false, 'error', 'falta el pedido'); end if;
  if puente_sync.items is not null and jsonb_typeof(puente_sync.items) <> 'array' then return jsonb_build_object('ok', false, 'error', 'items tiene que ser una lista'); end if;

  -- un pedido a la vez (dos syncs del mismo pedido no se pisan)
  perform pg_advisory_xact_lock(hashtext('emma-puente:' || puente_sync.pedido_id));
  perform set_config('emma.aplicar_stock', '1', true);

  -- códigos que no existen o están archivados
  select coalesce(jsonb_agg(jsonb_build_object('codigo', 'D' || privado.puente_cod(i->>'codigo'), 'pedidas', greatest(0, coalesce((i->>'qty')::int, 1)),
           'apartadas', 0, 'sin_stock', true, 'error', case when s.id is null then 'no existe' else 'archivada' end)), '[]'::jsonb)
    into malos
  from jsonb_array_elements(coalesce(puente_sync.items, '[]'::jsonb)) i
  left join public.stock s on not s.borrado and s.codigo = privado.puente_cod(i->>'codigo')
  where s.id is null or not privado.puente_activa(s.id);

  for r in
    with pedido as (
      select s.id stock_id, s.codigo cod, sum(greatest(0, coalesce((i->>'qty')::int, 1)))::int quiere
      from jsonb_array_elements(coalesce(puente_sync.items, '[]'::jsonb)) i
      join public.stock s on not s.borrado and s.codigo = privado.puente_cod(i->>'codigo')
      where privado.puente_activa(s.id)
      group by s.id, s.codigo
    ), todo as (
      select p.stock_id, p.cod, p.quiere from pedido p
      union all
      select a.stock_id, a.codigo, 0 from privado.emma_apartado a
      where a.pedido_id = puente_sync.pedido_id and not exists (select 1 from pedido p where p.stock_id = a.stock_id)
    )
    select t.stock_id, t.cod, t.quiere from todo t order by t.stock_id   -- siempre el mismo orden: sin bloqueos cruzados
  loop
    select privado.stock_num(s.datos) into libre from public.stock s where s.id = r.stock_id for update;
    cur := null;
    select a.qty into cur from privado.emma_apartado a where a.pedido_id = puente_sync.pedido_id and a.stock_id = r.stock_id;
    cur := coalesce(cur, 0);
    if r.quiere > cur then mover := least(r.quiere - cur, greatest(0, coalesce(libre, 0)));
    else mover := r.quiere - cur; end if;   -- negativo = devolver
    if mover <> 0 then
      insert into public.movimientos (id, stock_id, cantidad, motivo, ref)
      values ('em' || replace(gen_random_uuid()::text, '-', ''), r.stock_id, -mover, 'emma', 'emma:' || puente_sync.pedido_id);
    end if;
    queda := cur + mover;
    if queda > 0 then
      insert into privado.emma_apartado as a (pedido_id, live_fecha, stock_id, codigo, qty, actualizado)
      values (puente_sync.pedido_id, puente_sync.live_fecha, r.stock_id, r.cod, queda, now())
      on conflict on constraint emma_apartado_pkey do update
        set qty = excluded.qty, live_fecha = coalesce(excluded.live_fecha, a.live_fecha), actualizado = now();
    else
      delete from privado.emma_apartado a where a.pedido_id = puente_sync.pedido_id and a.stock_id = r.stock_id;
    end if;
    if r.quiere > 0 then
      res := res || jsonb_build_object('codigo', 'D' || r.cod, 'pedidas', r.quiere, 'apartadas', queda, 'sin_stock', queda < r.quiere);
    end if;
  end loop;

  perform set_config('emma.aplicar_stock', '', true);
  return jsonb_build_object('ok', true, 'items', res || malos);
exception when others then
  return jsonb_build_object('ok', false, 'error', 'no se pudo apartar: ' || left(sqlerrm, 120));
end $$;

-- ── 4. Pago ─────────────────────────────────────────────────
create or replace function public.puente_pago(clave text, pedido_id text, live_fecha date, medio text, items jsonb) returns jsonb
language plpgsql security definer set search_path = public, privado as $$
declare lista jsonb; tot int;
begin
  if not privado.puente_ok(clave) then return jsonb_build_object('ok', false, 'error', 'clave inválida'); end if;
  if coalesce(trim(puente_pago.pedido_id), '') = '' then return jsonb_build_object('ok', false, 'error', 'falta el pedido'); end if;
  if puente_pago.items is null or jsonb_typeof(puente_pago.items) <> 'array' or jsonb_array_length(puente_pago.items) = 0 then
    update privado.emma_pagos p set anulado = true, actualizado = now() where p.pedido_id = puente_pago.pedido_id;
    return jsonb_build_object('ok', true, 'anulado', true);
  end if;
  if coalesce(puente_pago.medio, '') not in ('transferencia', 'mercadopago', 'efectivo', 'mixto') then
    return jsonb_build_object('ok', false, 'error', 'medio inválido');
  end if;
  select jsonb_agg(jsonb_build_object('codigo', 'D' || privado.puente_cod(i->>'codigo'),
                                      'qty', greatest(1, coalesce((i->>'qty')::int, 1)),
                                      'precio', greatest(0, coalesce((i->>'precio')::numeric, 0))::int)),
         sum(greatest(1, coalesce((i->>'qty')::int, 1)) * greatest(0, coalesce((i->>'precio')::numeric, 0)))::int
    into lista, tot
  from jsonb_array_elements(puente_pago.items) i;
  insert into privado.emma_pagos as p (pedido_id, live_fecha, medio, items, total, actualizado, anulado)
  values (puente_pago.pedido_id, puente_pago.live_fecha, puente_pago.medio, lista, tot, now(), false)
  on conflict on constraint emma_pagos_pkey do update
    set live_fecha = coalesce(excluded.live_fecha, p.live_fecha), medio = excluded.medio, items = excluded.items,
        total = excluded.total, actualizado = now(), anulado = false;
  return jsonb_build_object('ok', true, 'total', tot);
exception when others then
  return jsonb_build_object('ok', false, 'error', 'no se pudo guardar el pago: ' || left(sqlerrm, 120));
end $$;

-- ── Resumen para Distrito (solo miembros) ───────────────────
create or replace function public.emma_resumen() returns jsonb
language plpgsql stable security definer set search_path = public, privado as $$
begin
  if not privado.es_miembro() then raise exception 'sin permiso'; end if;
  return coalesce((
    select jsonb_agg(x order by x->>'live_fecha' desc) from (
      select jsonb_build_object(
        'live_fecha', f.live_fecha,
        'apartadas', coalesce((select sum(qty) from privado.emma_apartado a where a.live_fecha is not distinct from f.live_fecha), 0),
        'pedidos', (select count(distinct pedido_id) from privado.emma_apartado a where a.live_fecha is not distinct from f.live_fecha),
        'pedidos_pagos', (select count(*) from privado.emma_pagos p where not p.anulado and p.live_fecha is not distinct from f.live_fecha),
        'cobradas', coalesce((select sum((it->>'qty')::int) from privado.emma_pagos p, jsonb_array_elements(p.items) it
                              where not p.anulado and p.live_fecha is not distinct from f.live_fecha), 0),
        'cobrado', coalesce((select sum(total) from privado.emma_pagos p where not p.anulado and p.live_fecha is not distinct from f.live_fecha), 0),
        'por_medio', coalesce((select jsonb_object_agg(medio, t) from (select medio, sum(total) t from privado.emma_pagos p
                              where not p.anulado and p.live_fecha is not distinct from f.live_fecha group by medio) m), '{}'::jsonb),
        'prendas', coalesce((select jsonb_agg(jsonb_build_object('codigo', 'D' || a.codigo, 'qty', a.qty,
                              'nombre', privado.puente_fila(a.stock_id)->>'nombre', 'talle', privado.puente_fila(a.stock_id)->>'talle',
                              'pagado', exists (select 1 from privado.emma_pagos p where p.pedido_id = a.pedido_id and not p.anulado)) order by a.codigo)
                             from privado.emma_apartado a where a.live_fecha is not distinct from f.live_fecha), '[]'::jsonb)
      ) x
      from (select live_fecha from privado.emma_apartado union select live_fecha from privado.emma_pagos where not anulado) f
    ) z), '[]'::jsonb);
end $$;

revoke all on function public.puente_catalogo(text), public.puente_prenda(text, text),
  public.puente_sync(text, text, date, jsonb), public.puente_pago(text, text, date, text, jsonb), public.emma_resumen() from public;
grant execute on function public.puente_catalogo(text), public.puente_prenda(text, text),
  public.puente_sync(text, text, date, jsonb), public.puente_pago(text, text, date, text, jsonb) to anon, authenticated;
grant execute on function public.emma_resumen() to authenticated;


-- Después de aplicar (13/12):
revoke execute on function public.emma_resumen() from anon;
alter function privado.puente_cod(text) set search_path = pg_catalog;
-- La clave se carga aparte (nunca acá):
-- insert into privado.puente (id, hash) values (1, extensions.crypt('<CLAVE>', extensions.gen_salt('bf', 8))) on conflict (id) do update set hash = excluded.hash, creado = now();
