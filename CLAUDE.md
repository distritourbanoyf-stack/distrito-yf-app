# CLAUDE.md · Distrito YF App

App de **Distrito YF** (ropa de hombre, Uruguay, venta online: catálogo web + redes + pedido por código por WhatsApp): **Distrito YF Pedidos** (`index.html`) y **Distrito YF Gestión** (`gestion.html`).
Es una copia del molde de la app de otra tienda, con **cuentas, base y datos propios**. Los dos negocios son totalmente independientes: nunca mezclar datos, cuentas, claves ni números.

## Con quién trabajás
- Yoan (socio, con su primo Fernando) maneja todo y **no es técnico**. Respuestas cortas, en español rioplatense: qué hiciste y qué tiene que hacer él, paso a paso y muy simple. Términos en inglés, con su explicación en español entre paréntesis.
- Todo lo técnico que se pueda hacer con los accesos dados lo hace Claude. Yoan solo hace lo obligatorio (contraseñas, aprobar cosas en su cuenta).
- El plan y los datos están en el Project de claude.ai "Marca Ropa De Hombre": `receta-etapa-A.md`, `traspaso-marca-hombre (2).md`, `claude/distrito-datos-tecnicos.md`.
- Antes de borrar algo que no está en el plan, o de cualquier cambio que toque plata, preguntale a Yoan.

## Etapas
- **Etapa A (ahora):** Gestión: prendas, compras, stock con código de 4 cifras (0001…), etiquetas con código de barras. Base vacía.
- **Etapa B:** agente de WhatsApp con instrucciones propias (no se copia el de la otra tienda), plantillas propias, pedidos sin live, catálogo web público y "pedir por código" hacia WhatsApp.
- El módulo de live queda en el código pero no es la base del negocio. La cadetería (GrisalExpress) es de la otra tienda: no aplica (barrios vacíos, sin URL en Config).

## Reglas que no se rompen
1. **El repo es público.** Nunca claves, contraseñas, números de cuenta, RUT, teléfonos personales ni datos de clientes. En `negocio.js` las cuentas de cobro van solo por nombre (Prex, Mercado Pago, Efectivo); teléfono y RUT se cargan en ⚙️ Config (quedan en la base).
2. **Base:** Supabase `distrito-yf` (`bhtwuunoxkwesnjombuw`, São Paulo). Es la ÚNICA base de esta app. Nunca usar ni nombrar la base de la otra tienda. Las migraciones aplicadas: `base_esquema`, `base_stock`, `permisos_tablas_app`, `catalogo_fotos_y_lectura_publica` , `catalogo_contador_y_secciones`, `catalogo_eventos_qr_tarjeta`, `catalogo_variante`, `reservas_2h` y `puente_emma` (proyectos nuevos de Supabase no dan permisos de tabla por defecto: toda tabla nueva necesita su `grant`) (copias en `supabase/migraciones/`; el esquema completo está en el Project como `base-esquema.txt`).
3. Todo cambio se prueba antes de publicar y queda en GitHub para poder volver atrás.

## Cómo se publica la app
Estática, servida por **GitHub Pages desde `main`** (`https://distritourbanoyf-stack.github.io/distrito-yf-app/`). Publicar = commit a `main` + push.
En cada publicación:
1. Cambiar el texto de `version.js` (`EMMA_VERSION`: fecha y qué cambió). Se ve en Config de Pedidos y Gestión.
2. Subir el número de `CACHE` en `sw.js` (`dyf-app-vNN`). Si se agrega un archivo, sumarlo a `ARCHIVOS` en `sw.js` y a los `<script>` de la página.
3. Probar antes (ver "Cómo probar").
4. Volver atrás: `git revert` del commit, subir `CACHE` y push.

## Cómo está armado el código
- `index.html` y `gestion.html` se editan **directo**.
- Orden de carga en Pedidos: `vendor/supabase` → `version.js` → `talles.js` → `negocio.js` → `impresora.js` → `nube.js` → script de `index.html` → `despacho.js` → `pagos.js` → `vendor/qrcode` → `escaner.js` → `etiquetas.js` → `live.js` → `promos.js` → `pedidos4.js` → `mabel.js` → `mabeltab.js` → `stock.js` → `ventas.js`. Gestión: `vendor/supabase` → `qrcode` → `version.js` → `talles.js` → `negocio.js` → `impresora.js` → `promos.js` → `nube.js` → script de `gestion.html`.
- Los `.js` **extienden** lo anterior: `const _x = f; f = function () { _x(); … }` y `Object.assign(ACT, {…})`. Antes de arreglar algo, buscá la última definición.
- Botones: `data-act` → `ACT`, `data-chg` → `CHG`, `data-inp` → `INP`.
- Nombres internos heredados (`emma_…` en `put()`/localStorage, `EMMA_VERSION`, tabla `clientas`, columna `clienta_id`, ajustes `emma.stock_mov`) quedan así: no se ven. Los textos visibles dicen "cliente" (es ropa de hombre).
- Datos: todo vive en Supabase. `nube.js` carga las tablas al entrar, detecta qué filas cambiaron cuando la app llama a `put('emma_…')` y las sube; si no hay internet, encola. Una fila que falta en memoria se sube como `borrado: true`: **nunca reemplazar `DB.lives`, `DB.clientes`, etc. por una copia vieja**.
- Si la base rechaza una fila, `nube.js` la aparta ("⚠️ N cambios sin guardar · tocá") y sigue con el resto.

## Ventas directas (la venta principal)
- `ventas.js`: la pestaña "🛒 Ventas" (internamente `data-t="live"`) abre en un registro fijo por mes: un live con `tipo: 'ventas'` y `mes: 'AAAA-MM'` ("Ventas · noviembre 2026"). Reusa todo el flujo de pedidos (código, pago, despacho). La fecha de pago se renueva sola (mañana). En Ventas se ocultan los envíos masivos de plantillas del live.
- Los lives son ocasionales: "🎥 Hacer un live" crea uno; "🛒 Volver a ventas" vuelve. Al abrir la app, si no hay un live de hoy, arranca en Ventas del mes.
- Pestañas: Ventas, Despacho, 💬 WhatsApp (antes Mabel; los textos dicen "el agente"), Clientes, Guardados, 🤝 En mano (antes Mostrador), Config.
- **Canales y reservas (4/12):** arriba de Ventas, 🌐 Web · 🎥 Live · 🤝 En mano. En Web: "✅ Ventas" (solo pagos: 📦 Por despachar / 🚚 Despachadas) y "⏳ Reservas" (sin pagar). Todo pedido web nace con `p.reservaHasta` = +2 h (`ponerReserva`); las prendas quedan apartadas (el stock baja al cargarlas, como siempre). La tarjeta de reserva tiene hora, cuenta regresiva, ✅ Pagó (cuenta) → `marcarPago`, 💬 Avisar, ❌ Liberar (`reservaLiberada`). **La app NO vence reservas**: lo hace la base cada 5 min (cron `vencer-reservas` → `privado.vencer_reservas()`: estado abandonado + `reservaVencida` + movimiento `liberado` por prenda), así el stock no vuelve dos veces. Reservas vencidas/liberadas no cuentan como ❌ del cliente. En Gestión → Ventas: botones Ventas web / Lives; en Web, vendido = solo pagos y las reservas van aparte (no suman); Balance mensual con columna Web y Lives (esta solo si hubo lives).
- Colores: negro/blanco/gris (`--ac:#f2f2f2`); botones primarios con texto oscuro.

## Fotos y catálogo web
- Fotos: bucket público `fotos` de Supabase (solo fotos de prendas). Se suben desde Gestión → Stock → ficha del modelo → 📷 (la app las achica a 1400 px JPG). En el modelo se guardan las rutas en `m.fotos` (la primera es la portada); se ordenan arrastrando. Drive NO se usa para mostrar fotos.
- Estados: sin fotos → ✅ listo (fotos + nombre + precio) → 🌐 publicado (`m.publicado`). Botones Publicar / Despublicar. Aviso en la lista de los que tienen stock y no tienen fotos.
- Antes de que llegue la mercadería: en Historial, cada línea de una importación pedida tiene 📷 → crea el modelo (`m.porLlegar` = id de la compra, `l.mid` en la línea) para cargarle fotos, nombre y precio. La recepción usa ese modelo en la primera fila; al confirmar, los modelos listos se publican solos.
- Catálogo (`catalogo/index.html`): lee `catalogo_publico()` (rpc pública con la clave publishable): SOLO modelos publicados, activos, con fotos, con precio y con stock; devuelve num, nombre, categoría, precio, fotos, talles con disponible y `reservados` { talle: unidades } (pedidos sin pagar con reserva vigente). Un talle sin stock libre y con reserva se ve con circulito naranja, no se puede elegir, y arriba sale el aviso "en reserva, volvé a mirar más tarde". Con `?demo=1` muestra datos de ejemplo. Falta: número de WhatsApp (`WHATSAPP` en el archivo).
- Toda tabla o función nueva expuesta a `anon` hay que revisarla: hoy `anon` solo puede insertar (tipo, modelo_id) en `catalogo_eventos` (tipos agregar_bolsa, pedir_whatsapp y qr_tarjeta; este último lo usa `ig/index.html`, el QR de la tarjeta que redirige a Instagram) y llamar `catalogo_publico()` y `catalogo_mas_pedidos()`.

## Compras traídas de afuera
- `config.importacionPendiente` (sin cifrar): al abrir Gestión con el código se convierte en compra "pedida" cifrada y se borra. `config.preciosPendientes` = { compraId, blue, uyu, costoImp, lineas: { lid: { precioImp, precioReal } } } carga precios a una compra ya convertida.
- Cada línea puede traer `sugerido` (nombre para el cliente), `cat` y `tt` (tipo de talle): la recepción los propone y se pueden editar. El nombre interno (`descripcion`) queda como alias del modelo; el cliente no lo ve.
- Catálogo: código de modelo con D adelante (D12) + talle.
- **Costo por prenda (1/12):** costo = precio real ÷ blue × dólar × (1 + % de gastos). Mientras la compra está pedida o "Recibida en parte", % = gasto de importación ÷ valor de lo pedido: lo no cargado NO se le suma a lo cargado. Cerrada (o recibida antes del 1/12, sin `abierta`): % = (gasto + lo pagado por lo que no llegó y no se reintegró) ÷ valor de lo que llegó. El costo no se guarda: `mapaCostos()` lo calcula de las compras, así que cerrar o editar el gasto corrige también las ventas hechas. Mínimo y sugerido: costo ÷ 0,4, o sea 60 % de ganancia (`precioSugerido`, redondeado hacia arriba a $10).
- **Recibir en tandas:** al confirmar la primera recepción, si falta algo la compra queda `abierta` ("Recibida en parte", `compraAbierta`). "📦 Recibir otra tanda" carga en `mo.tanda`; `confirmarTanda` entra al stock y saca etiquetas solo de eso y lo suma a `mo.talles`. Cuando no falta nada se cierra sola; "🔒 No llega más" (`cerrarCompra`) pide el gasto final y guarda `cerrada` = { fecha, faltantes }. `tandas` = [{ fecha, unidades }]. Mientras hay una abierta, Ventas avisa "⚠️ Costos provisorios".

## Stock
- **El número de stock lo maneja la base.** Cada fila de `movimientos` suma o resta en su fila de `stock` (trigger `aplicar_movimiento`). La app no puede escribir `datos.stock`; una fila nueva arranca en 0. Todo cambio de stock va con su movimiento (`mov()` en Gestión, `moverStock()` en Pedidos).
- Nunca menos de 0. Si se vende algo sin stock, la base agrega un movimiento `sin_stock` que la deja en 0.
- **Código de prenda:** 4 cifras, uno por talle, sube solo (0001, 0002…). Código de barras Code 128 con "D" adelante (`D0001`, también impreso así en la etiqueta) desde el 13/12 para no chocar con los códigos de la otra tienda (que usa `P0001` y letras de 3 cifras); las etiquetas viejas `P0001` se siguen leyendo. En la base el código sigue de 4 cifras.
- **Variante** (`m.variante`, ej. NEGRO; `normVar`, `varTxt`): opcional, en mayúsculas. Cada modelo + variante es un modelo propio (su número, sus talles, sus códigos y su stock). Se carga en: importación (línea, `l.variante`), Recibir y otra tanda (cada color `mo.variante`, "+ Agregar variante"), compra local y Agregar artículo ("+ Agregar variante" deja nombre y precios para el próximo color), y la ficha de Stock (campo + "+ Agregar variante", que crea el modelo con `base` = el artículo y toma su costo en `mapaCostos`). `buscarModelo(txt, variante)` / `buscarConVariante`. Descripción de cada talle (lo que ve Pedidos): "Remera oversize · NEGRO M"; sin variante "Remera oversize T.M". El catálogo muestra "Nombre · VARIANTE" (rpc `catalogo_publico`).
- **Etiqueta de prenda** (`etqPrendaChicaHTML` en impresora.js, 13/12): arriba DISTRITO YF + variante/talle grande; medio nombre (1 renglón) + precio grande; todos los textos se achican solos para entrar enteros (`ptQueEntra`/`anchoMM` miden con canvas; el nombre pasa a 2 renglones si no entra); abajo solo QR (`qrSVG`) con `D0007` y D0007 en texto grande (13/12: Yoan pidió sacar el código de barras; `code128SVG` queda en el código). Hoja A4: 4 × 9 = 36 por hoja, 46 × 30 mm, márgenes 9 mm a los costados y 6 mm arriba/abajo (la impresora cortaba la columna izquierda con 5), padding interno 2,2 mm, 2 mm entre etiquetas; Config → Impresora (con Hoja A4 elegida) tiene "Ajuste de la hoja A4": `a4X`/`a4Y` en mm corren los márgenes de @page (+X derecha, +Y abajo), guardado por equipo, y "Hoja A4 de prueba" (36 etiquetas) (`A4_COLS`, `A4_FILAS` en impresora.js). Gestión → Stock → "🏷️ Reimprimir etiquetas" abre todo el stock agrupado por modelo, todo en 0: ☑ por modelo pone una por unidad en stock; cantidades editables por talle; "Imprimir seleccionadas (N)"; vista previa.
- Copia diaria dentro de la base: cron `copia-diaria` (06:17 UTC) → `privado.hacer_copia()`. Pendiente: copia también fuera de la base (Google Drive).

## Puente con el live de la otra tienda (13/12)
- La app de la otra tienda vende prendas de Distrito en su live llamando a funciones de ESTA base con la clave del puente (en `privado.puente` solo está el hash; la clave nunca va al repo). Migración `supabase/migraciones/20261213_puente_emma.sql`.
- `puente_catalogo(clave)`, `puente_prenda(clave, codigo)` (acepta D0007/P0007/0007), `puente_sync(clave, pedido_id, live_fecha, items)` (declarativa e idempotente: deja apartado exactamente lo de items, mueve solo la diferencia con movimiento motivo `emma`, ref `emma:<pedido>`; items vacío = devuelve todo), `puente_pago(clave, pedido_id, live_fecha, medio, items)` (pisa; vacío = anula). Devuelven `{ok:false, error}` en vez de fallar.
- Tablas `privado.emma_apartado` y `privado.emma_pagos` (sin acceso desde la app). Gestión → Ventas → "👔 Live de Emma" lee `emma_resumen()` (solo miembros): apartadas, cobradas, cobrado por medio, 10 % para la otra tienda, 90 % a pasar.
- No se tocó el trigger: las funciones usan `emma.aplicar_stock = '1'` como `vencer_reservas`.
- Códigos nuevos de prenda: `nuevoCodigoPrenda()` ignora el bloque 9800-9999 (pruebas viejas que hicieron saltar la numeración) y sigue desde el mayor código menor a 9800.

## Datos del negocio
- `negocio.js`: nombre, nombre en etiquetas, tarifa, recargo de Mercado Pago (10%), nombres de cuentas de cobro, horarios. Lo que se guarda en ⚙️ Config gana (`config.negocio` = { nombre, marca, tel, rut, ciudad }, `config.tarifaEnvio`, `config.mpRecargo`, `config.cuentasPago`).
- Etiqueta de agencia 10×15: logo de Distrito YF (`ETQ_IMG.logo`, negro). Íconos de la app: monograma YF blanco sobre negro.
- Categorías en `gestion.html` (`CATEGORIAS`). **Talles: una sola lista en `talles.js`** (`TALLES`: letras S–XXXL, números 32–60, único; `TIPO_TXT`; `ordenTalle`/`compararTalles` ordenan letras y después números por valor). La cargan Gestión, Pedidos y el catálogo (`../talles.js`). Fila "Del talle… al… cantidad… Aplicar" (`rangoHTML`) arriba de cada grilla de talles: formularios (`rangoForm`) y cada color en Recibir/otra tanda (`rcRango`).
- Pruebas en la base real: la base es de prueba hasta que se cargue mercadería real. Borrar solo por id lo de prueba; nunca tocar `config.gestionAcceso` (es el código de acceso de Gestión).

## Cómo probar sin tocar la base
Servir la carpeta con un servidor local y, con Playwright, reemplazar `vendor/supabase-2.45.4.js` por un Supabase falso que devuelva datos de ejemplo y anote los `upsert`. Así se prueba que abren todas las pestañas sin errores. Además: `node --check` de cada `.js` y del script de cada `.html`.
