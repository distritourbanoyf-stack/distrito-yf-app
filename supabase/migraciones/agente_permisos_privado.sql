-- 3/12/2026: el agente de WhatsApp (service_role) aparta stock con mover_stock(), que usa funciones de privado.
grant usage on schema privado to service_role;
grant execute on function privado.es_miembro(), privado.stock_num(jsonb), privado.stock_proteger(), privado.aplicar_movimiento(), privado.stock_codigo() to service_role;
