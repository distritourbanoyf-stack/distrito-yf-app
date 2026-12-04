'use strict';
/* ══════════════════════════════════════════════════════════════
   DISTRITO YF · VENTAS DIRECTAS (22/11)
   La venta principal es por WhatsApp / catálogo, no por live.
   - La pestaña "🛒 Ventas" (la de siempre, data-t="live") abre en un registro fijo por mes:
     un "live" con tipo 'ventas' (ej. "Ventas · noviembre 2026") donde entran los pedidos de todo el mes.
     Así se reusa todo lo que ya funciona: pedido con código, mensaje de pago, pagos, despacho, guardados.
   - Los lives de verdad se hacen cada tanto con "🎥 Hacer un live"; al terminar, "🛒 Volver a ventas".
   - La fecha de pago del registro de ventas se renueva sola: siempre "mañana".
   ══════════════════════════════════════════════════════════════ */
const MESES_V = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const esVentas = l => !!(l && l.tipo === 'ventas');

/** Registro de ventas del mes actual (lo crea si no existe y crear = true). */
function ventasDelMes(crear) {
  const ym = hoyISO().slice(0, 7);
  let l = DB.lives.find(x => esVentas(x) && x.mes === ym);
  if (!l && crear) {
    const primera = !DB.lives.some(esVentas);
    const iso = sumarDias(hoyISO(), 1);
    l = { id: uid('l'), tipo: 'ventas', mes: ym, nombre: 'Ventas · ' + MESES_V[+ym.slice(5) - 1] + ' ' + ym.slice(0, 4),
      fecha: hoyISO(), fechaPago: fechaPagoTexto(iso), fechaPagoISO: iso, descuento: 0, pedidoCounter: 0, pedidos: [] };
    // La primera vez: el live vacío que la app creaba sola al abrir no sirve, se archiva
    if (primera) for (let i = DB.lives.length - 1; i >= 0; i--) {
      const x = DB.lives[i];
      if (!esVentas(x) && !(x.pedidos || []).length && !(x.pedidoCounter > 0) && /^Live \d/.test(x.nombre || '')) DB.lives.splice(i, 1);
    }
    DB.lives.push(l);
    saveLives();
  }
  return l;
}
/** La fecha de pago de Ventas es siempre "mañana" (en un live se elige a mano). */
function ventasFechaAlDia(l) {
  if (!esVentas(l)) return;
  const iso = sumarDias(hoyISO(), 1);
  if (l.fechaPagoISO !== iso) ponerFechaPago(l, iso);
}
/** Al abrir: si no hay un live de hoy en curso, la app arranca en Ventas del mes. */
function ventasAlAbrir() {
  const v = ventasDelMes(true);
  const act = liveById(cfg('liveActualId'));
  if (!act || (esVentas(act) && act.id !== v.id) || (!esVentas(act) && act.fecha !== hoyISO())) {
    saveConfig({ liveActualId: v.id });
    if (typeof guardarLiveVer === 'function') guardarLiveVer(null);
  }
  ventasFechaAlDia(v);
}
const _iniciarAppV = iniciarApp;
iniciarApp = function () {
  try { ventasAlAbrir(); } catch (e) { console.error('Ventas al abrir', e); }
  _iniciarAppV();
};

// Crear un live (cada tanto) o volver a Ventas
ACT.volverVentas = () => {
  const v = ventasDelMes(true);
  saveConfig({ liveActualId: v.id });
  if (typeof guardarLiveVer === 'function') guardarLiveVer(null);
  UI.cargaId = null; UI.abiertos.clear();
  ventasFechaAlDia(v);
  toast('🛒 Volviste a ventas directas');
  render();
};

// Encabezado de la pestaña según sea Ventas o un live
const _renderLiveV = renderLive;
renderLive = function () {
  const l = liveActual();
  if (esVentas(l)) ventasFechaAlDia(l);
  _renderLiveV();
  pintarCabeceraVentas(l);
};
function pintarCabeceraVentas(l) {
  const btn = document.querySelector('#p-live [data-act="nuevoLive"]');
  if (btn) btn.textContent = '🎥 Hacer un live';
  const desc = document.getElementById('live-desc');
  const lbDesc = desc && desc.previousElementSibling;
  if (lbDesc) lbDesc.textContent = esVentas(l) ? '🎉 Descuento general del mes (%)' : '🎉 Descuento general del live (%)';
  let volver = document.getElementById('btn-volver-ventas');
  if (!esVentas(l)) {
    if (!volver && btn) {
      volver = document.createElement('button');
      volver.id = 'btn-volver-ventas'; volver.className = 'b ok'; volver.dataset.act = 'volverVentas';
      volver.textContent = '🛒 Volver a ventas';
      btn.insertAdjacentElement('afterend', volver);
    }
  } else if (volver) volver.remove();
  const tit = document.getElementById('ped-tit'); if (tit) tit.textContent = esVentas(l) ? 'Pedidos del mes' : 'Pedidos del live';
  // Envíos masivos de plantillas (totales, recordatorios R1/R2): son del live; en Ventas cada pedido se manda solo
  for (const id of ['live-tot-bar', 'live-rec-bar']) { const x = document.getElementById(id); if (x) x.hidden = esVentas(l); }
  // En Ventas la fecha de pago es automática (mañana): se muestra como dato, no se edita
  const fpLb = document.getElementById('live-fpago'); const fpLabel = fpLb && fpLb.previousElementSibling;
  if (fpLabel) fpLabel.hidden = esVentas(l);
  const fpBox = document.getElementById('live-fp-box');
  let fpInfo = document.getElementById('ventas-fp-info');
  if (esVentas(l)) {
    if (fpBox) fpBox.hidden = true;
    if (!fpInfo && fpBox) { fpInfo = document.createElement('div'); fpInfo.id = 'ventas-fp-info'; fpInfo.className = 'small muted'; fpBox.insertAdjacentElement('afterend', fpInfo); }
    if (fpInfo) fpInfo.innerHTML = '📅 Pagan hasta <b>' + esc(l.fechaPago || 'mañana') + '</b> · se renueva sola cada día';
  } else {
    if (fpBox) fpBox.hidden = false;
    if (fpInfo) fpInfo.remove();
  }
}

/* ══════════════════════════════════════════════════════════════
   4/12 · WEB SEPARADA DEL LIVE + RESERVAS DE 2 HORAS
   - Arriba de Ventas: canales 🌐 Web · 🎥 Live · 🤝 En mano (cada uno con sus pedidos y números).
   - En Web: "✅ Ventas" (solo pagos: Por despachar / Despachadas) y "⏳ Reservas" (sin pagar).
   - Todo pedido web nace como reserva por 2 h (p.reservaHasta). Las prendas quedan apartadas
     (en el catálogo se ven "en reserva"). Si no paga, la base la vence sola cada 5 min
     (privado.vencer_reservas): pasa a abandonado con reservaVencida y la ropa vuelve al stock.
     La app NO la vence por su cuenta (así no se devuelve el stock dos veces).
   ══════════════════════════════════════════════════════════════ */
const RESERVA_MS = 2 * 3600 * 1000;
const esReserva = p => !!p && !p.cambio && p.estado === 'pendiente' && !pagado(p);
const enWeb = p => esVentas(liveById(p.liveId));
function ponerReserva(p) {
  p.creadoEn = p.creadoEn || ahoraISO();
  p.reservaHasta = new Date(Date.now() + RESERVA_MS).toISOString();
  delete p.reservaVencida; delete p.reservaLiberada;
}
const horaUY = iso => new Date(iso).toLocaleTimeString('es-UY', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'America/Montevideo' });
function faltaTxt(iso) {
  const ms = Date.parse(iso) - Date.now();
  if (!(ms > 0)) return 'venció · se libera sola en unos minutos';
  const min = Math.ceil(ms / 60000), h = Math.floor(min / 60), m = min % 60;
  return 'faltan ' + (h ? h + ' h ' : '') + (m || !h ? m + ' min' : '');
}

const _crearPedidoV = crearPedido;
crearPedido = function (live, c) {
  const p = _crearPedidoV(live, c);
  if (esVentas(live)) { ponerReserva(p); guardar(); }
  return p;
};
// Si un pedido web vuelve a "sin pagar" (pago anulado, reactivado), arranca una reserva nueva de 2 h
const _setEstadoV = setEstado;
setEstado = function (p, nuevo, f) {
  const viejo = p.estado;
  _setEstadoV(p, nuevo, f);
  if (nuevo === 'pendiente' && viejo !== 'pendiente' && enWeb(p) && !pagado(p)) ponerReserva(p);
};

// ─── Lista de pedidos de Web ─────────────────────────────────
UI.webTab = UI.webTab || 'ventas';
UI.webSub = UI.webSub || 'desp';
function grupoWeb(p) {
  if (esReserva(p)) return 'reservas';
  if (!esActivo(p.estado)) return 'anuladas';
  return p.estado === 'enviado' ? 'despachadas' : 'desp';
}
const WEB_TABS = [['ventas', '✅ Ventas'], ['reservas', '⏳ Reservas'], ['anuladas', '✖ Vencidas']];
const WEB_SUB = [['desp', '📦 Por despachar'], ['despachadas', '🚚 Despachadas']];

const _renderPedidosV = renderPedidos;
renderPedidos = function () {
  const live = liveActual();
  if (!esVentas(live)) return _renderPedidosV();
  const m = stats(), q = norm(UI.filtroLive);
  const n = { ventas: 0, reservas: 0, anuladas: 0, desp: 0, despachadas: 0 };
  live.pedidos.forEach(p => { const g = grupoWeb(p); n[g]++; if (g === 'desp' || g === 'despachadas') n.ventas++; });
  const ptab = (k, t, on, act) => `<button class="ptab${on ? ' on' : ''}${n[k] ? '' : ' vac'}" data-act="${act}" data-k="${k}">${t}<span class="n">${n[k]}</span></button>`;
  $('#ped-tabs').innerHTML = WEB_TABS.filter(([k]) => k !== 'anuladas' || n.anuladas || UI.webTab === k).map(([k, t]) => ptab(k, t, UI.webTab === k, 'webTab')).join('')
    + (UI.webTab === 'ventas' && !q ? '<div class="ptabs mt" style="width:100%">' + WEB_SUB.map(([k, t]) => ptab(k, t, UI.webSub === k, 'webSub')).join('') + '</div>' : '');
  let ps = [...live.pedidos];
  if (q) ps = ps.filter(p => { const c = cliById(p.clienteId) || {}; return norm(c.nombre + ' ' + (c.ref || '')).includes(q) || (c.alias || []).some(a => norm(a).includes(q)) || String(p.num) === q.replace('#', '') || String(p.codigo).includes(q); });
  else if (UI.webTab === 'ventas') ps = ps.filter(p => grupoWeb(p) === UI.webSub);
  else ps = ps.filter(p => grupoWeb(p) === UI.webTab);
  ps.sort(UI.webTab === 'reservas' && !q ? (a, b) => String(a.reservaHasta || '').localeCompare(String(b.reservaHasta || '')) || a.num - b.num : (a, b) => b.num - a.num);
  $('#bdg-ped').textContent = n.ventas + ' ventas' + (n.reservas ? ' · ' + n.reservas + ' reservas' : '');
  const vacio = UI.webTab === 'reservas' ? 'No hay reservas esperando pago' : UI.webTab === 'anuladas' ? 'No hay reservas vencidas'
    : UI.webSub === 'desp' ? 'No hay ventas pagas para despachar' : 'Todavía no hay ventas despachadas este mes';
  $('#lista-pedidos').innerHTML = (q ? '<div class="small muted mb">🔎 Buscando en ventas, reservas y vencidas</div>' : '')
    + (UI.webTab === 'reservas' && !q ? '<div class="small muted mb">Sin pagar no es venta: las prendas quedan apartadas 2 h. Si no paga, se liberan solas y vuelven al catálogo.</div>' : '')
    + (ps.length ? ps.map(p => cardPedido(p, live, m)).join('') : `<div class="empty">${q ? 'Sin resultados' : vacio}</div>`);
};
Object.assign(ACT, {
  webTab: d => { UI.webTab = d.k; render(); },
  webSub: d => { UI.webSub = d.k; render(); }
});

// ─── Tarjeta de reserva: hora, cuenta regresiva, cobrar / avisar / liberar ───
function barraReserva(p) {
  const id = esc(p.id), t = calc(p);
  const ctas = cuentasPago().filter(c => medioDe(c) !== 'efectivo');
  const cuando = p.reservaHasta
    ? `⏳ Reservado hasta <b>${horaUY(p.reservaHasta)}</b> · <span data-hasta="${esc(p.reservaHasta)}">${faltaTxt(p.reservaHasta)}</span>`
    : '⚠️ Reserva sin hora (pedido de antes)';
  return `<div class="resv${p.reservaHasta && Date.parse(p.reservaHasta) <= Date.now() ? ' venc' : ''}">
    <div class="small">${cuando} · ${fmt(t.total)}</div>
    <div class="row mt">${ctas.map(c => `<button class="b sm ok" data-act="resPago" data-id="${id}" data-c="${esc(c)}">✅ Pagó ${esc(c)}</button>`).join('')}
      <button class="b sm wa" data-act="resAviso" data-id="${id}">💬 Avisar</button>
      ${p.reservaHasta ? '' : `<button class="b sm" data-act="resPoner" data-id="${id}">⏱ Darle 2 h</button>`}
      <button class="b sm gh" data-act="resLiberar" data-id="${id}">❌ Liberar</button></div>
  </div>`;
}
const _cardPedidoV = cardPedido;
cardPedido = function (p, live, m) {
  const h = _cardPedidoV(p, live, m);
  if (!esVentas(live)) return h;
  if (esReserva(p)) return h.replace(/^(<div class="pc[^>]*>)/, x => x + barraReserva(p));
  if (p.reservaVencida || p.reservaLiberada) return h.replace(/^(<div class="pc[^>]*>)/, x => x + `<div class="resv venc small">${p.reservaVencida ? '⌛ La reserva venció sin pago' : '❌ Reserva liberada a mano'}: las prendas volvieron al catálogo.</div>`);
  return h;
};
Object.assign(ACT, {
  resPago: d => {
    const p = pedById(d.id); if (!p || !esReserva(p)) return;
    if (!confirm(`¿El pedido #${p.num} pagó ${fmt(calc(p).total)} por ${d.c}?\n\nPasa a Ventas → Por despachar.`)) return;
    marcarPago(p, d.c, 'reserva'); savePagos(); guardar();
    toast(`✅ #${p.num} pagó · pasó a Por despachar`); render();
  },
  resAviso: d => {
    const p = pedById(d.id), c = p && cliById(p.clienteId); if (!p || !c) return;
    const nom = String(c.nombre || '').split(' ')[0];
    const txt = p.reservaHasta && Date.parse(p.reservaHasta) > Date.now()
      ? `Hola${nom ? ' ' + nom : ''}! Te recordamos que tu reserva en Distrito YF vence a las ${horaUY(p.reservaHasta)} (${faltaTxt(p.reservaHasta)}). Si no recibimos el pago, las prendas se liberan en el catálogo. Cualquier cosa avisanos 🙌`
      : `Hola${nom ? ' ' + nom : ''}! Tu pedido en Distrito YF todavía no tiene el pago. Si lo querés, mandanos el comprobante y te confirmamos que las prendas sigan disponibles 🙌`;
    if (abrirWA(c.tel, txt)) { (p.avisos = p.avisos || []).push({ tipo: 'reserva', fecha: ahoraISO() }); guardar(); }
  },
  resPoner: d => { const p = pedById(d.id); if (!p || !esReserva(p)) return; ponerReserva(p); guardar(); toast('⏱ Reservado 2 h desde ahora'); render(); },
  resLiberar: d => {
    const p = pedById(d.id); if (!p || !esReserva(p)) return;
    if (!confirm(`¿Liberar la reserva #${p.num}? Las prendas vuelven al stock y al catálogo.`)) return;
    p.reservaLiberada = true; setEstado(p, 'abandonado'); guardar();
    toast(`#${p.num} liberado · prendas de vuelta al catálogo`); render();
  }
});
// La cuenta regresiva se actualiza sola (sin volver a dibujar todo)
setInterval(() => document.querySelectorAll('[data-hasta]').forEach(el => { el.textContent = faltaTxt(el.dataset.hasta); }), 30000);

// ─── Canales: 🌐 Web · 🎥 Live · 🤝 En mano ───────────────────
(function estilosWeb() {
  const st = document.createElement('style');
  st.textContent = `.canales{display:flex;gap:6px;margin-bottom:10px}.canales .b{flex:1}.canales .b.on{background:var(--ac);color:#0e0e10;border-color:var(--ac)}
.resv{background:var(--pe2);color:var(--pe);border-bottom:1px solid #f59e0b55;padding:8px 10px;border-radius:10px 10px 0 0}
.resv.venc{background:var(--s2);color:var(--mu);border-bottom:1px solid var(--bd)}.resv .row{gap:6px;flex-wrap:wrap}`;
  document.head.appendChild(st);
})();
function ultimoLive() { return [...DB.lives].filter(l => !esVentas(l) && !l.archivado).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))[0]; }
Object.assign(ACT, {
  canalWeb: () => ACT.volverVentas(),
  canalLive: () => {
    const l = ultimoLive();
    if (!l) { if (confirm('No hay ningún live todavía. ¿Crear uno ahora?')) nuevoLive(); return; }
    saveConfig({ liveActualId: l.id });
    if (typeof guardarLiveVer === 'function') guardarLiveVer(null);
    UI.cargaId = null; UI.abiertos.clear(); render();
  }
});
const _pintarCabV = pintarCabeceraVentas;
pintarCabeceraVentas = function (l) {
  _pintarCabV(l);
  const web = esVentas(l);
  const card = document.querySelector('#p-live > .card');
  let bar = document.getElementById('canales');
  if (!bar && card) { bar = document.createElement('div'); bar.id = 'canales'; bar.className = 'canales'; card.insertBefore(bar, card.firstChild); }
  if (bar) bar.innerHTML = `<button class="b${web ? ' on' : ''}" data-act="canalWeb">🌐 Web</button><button class="b${web ? '' : ' on'}" data-act="canalLive">🎥 Live</button><button class="b" data-act="tab" data-t="mostrador">🤝 En mano</button>`;
  // El selector muestra solo los registros del canal elegido (meses de Web, o lives)
  const sel = document.getElementById('live-sel');
  if (sel) [...sel.options].forEach(o => { const x = liveById(o.value); if (x && esVentas(x) !== web) o.remove(); });
  const nuevo = document.querySelector('#p-live [data-act="nuevoLive"]'); if (nuevo) nuevo.hidden = web;
  const volver = document.getElementById('btn-volver-ventas'); if (volver) volver.hidden = true;
  const tit = document.getElementById('ped-tit');
  if (tit) tit.textContent = web ? '🌐 Ventas web · ' + MESES_V[+String(l.mes || hoyISO()).slice(5, 7) - 1] : '🎥 Pedidos del live';
  const fpInfo = document.getElementById('ventas-fp-info');
  if (fpInfo) fpInfo.innerHTML = '⏳ Cada pedido queda <b>reservado 2 h</b> para pagar. Sin pago, se libera solo y la ropa vuelve al catálogo.';
};
