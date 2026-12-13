'use strict';
/* ══════════════════════════════════════════════════════════════
   DISTRITO YF · IMPRESORA DE ESTE EQUIPO (USO-08: una sola configuración)
   La comparten Pedidos y Gestión. Se guarda en el equipo (cada compu tiene su impresora):
   - Envíos: térmica 10×15 o hoja A4.
   - Rollo chico (etiqueta de prenda y etiqueta del live): ancho × alto en mm, o hoja A4 para recortar.
   Etiqueta de prenda: código de 4 cifras grande, código de barras (lee el escáner USB), talle y precio.
   El código de barras lleva "D" adelante (D0001; antes "P0001", que se sigue leyendo): así el escáner distingue una prenda de un pedido, y la D no choca con los códigos de la otra tienda.
   ══════════════════════════════════════════════════════════════ */
const IMP_KEY = 'emma_impresora';
const IMP_MEDIDAS = [[50, 30], [40, 30], [50, 25], [40, 20], [60, 40]];
function impresora() {
  let c = null;
  try { c = JSON.parse(localStorage.getItem(IMP_KEY) || 'null'); } catch (e) { c = null; }
  if (!c) {
    // Primera vez: se arma con lo que había en los 3 lugares viejos
    let chico = [50, 30], a4 = false, envios = 'a4';
    try {
      const r = localStorage.getItem('emma_rollo_chico');
      if (r === 'a4') a4 = true; else if (r === '40x30') chico = [40, 30];
      const l = JSON.parse(localStorage.getItem('emma_etq_live') || 'null');
      if (!r && l && l.medida === '40x30') chico = [40, 30];
    } catch (e) {}
    try { if (typeof DB !== 'undefined' && DB.config && DB.config.formatoImpresion === 'termica') envios = 'termica'; } catch (e) {}
    c = { envios, chicoW: chico[0], chicoH: chico[1], chicoA4: a4 };
  }
  c.chicoW = Math.min(110, Math.max(20, +c.chicoW || 50));
  c.chicoH = Math.min(80, Math.max(12, +c.chicoH || 30));
  c.envios = c.envios === 'termica' ? 'termica' : 'a4';
  c.chicoA4 = !!c.chicoA4;
  c.a4X = Math.max(-15, Math.min(15, +c.a4X || 0));   // corrimiento de la hoja A4 (mm): + = derecha
  c.a4Y = Math.max(-15, Math.min(15, +c.a4Y || 0));   // + = abajo
  return c;
}
function impresoraGuardar(patch) {
  const c = Object.assign(impresora(), patch || {});
  try { localStorage.setItem(IMP_KEY, JSON.stringify(c)); } catch (e) {}
  return impresora();
}
const impEnviosTermica = () => impresora().envios === 'termica';
/* Hoja A4 (13/12): 4 columnas × 9 filas = 36 etiquetas, ocupando todo el ancho y el largo (márgenes 5 mm, 2 mm entre etiquetas para recortar). */
const A4_COLS = 4, A4_FILAS = 9, A4_MARGEN = 6, A4_MARGEN_X = 9, A4_GAP = 2;   // 13/12: más margen a los costados (la impresora cortaba la columna izquierda)
const A4_W = +((210 - 2 * A4_MARGEN_X - (A4_COLS - 1) * A4_GAP) / A4_COLS).toFixed(2);    // 46 mm
const A4_H = +((297 - 2 * A4_MARGEN - (A4_FILAS - 1) * A4_GAP) / A4_FILAS - 0.15).toFixed(2);   // ~30 mm
const impChicoTxt = () => { const c = impresora(); return c.chicoA4 ? `Hoja A4 para recortar (${A4_COLS * A4_FILAS} por hoja)` : `Rollo ${c.chicoW} × ${c.chicoH} mm`; };

/* ── Code 128-B en SVG (sin internet) ── */
const IMP_C128 = ['212222','222122','222221','121223','121322','131222','122213','122312','132212','221213','221312','231212','112232','122132','122231','113222','123122','123221','223211','221132','221231','213212','223112','312131','311222','321122','321221','312212','322112','322211','212123','212321','232121','111323','131123','131321','112313','132113','132311','211313','231113','231311','112133','112331','132131','113123','113321','133121','313121','211331','231131','213113','213311','213131','311123','311321','331121','312113','312311','332111','314111','221411','431111','111224','111422','121124','121421','141122','141221','112214','112412','122114','122411','142112','142211','241211','221114','413111','241112','134111','111242','121142','121241','114212','124112','124211','411212','421112','421211','212141','214121','412121','111143','111341','131141','114113','114311','411113','411311','113141','114131','311141','411131','211412','211214','211232','2331112'];
function code128SVG(text) {
  const vals = [104];
  for (const ch of String(text)) { const v = ch.charCodeAt(0) - 32; vals.push(v >= 0 && v < 96 ? v : 0); }
  let sum = 104;
  for (let i = 1; i < vals.length; i++) sum += vals[i] * i;
  vals.push(sum % 103, 106);
  const pat = vals.map(v => IMP_C128[v]).join(''), q = 10;
  let x = q, rects = '';
  for (let i = 0; i < pat.length; i++) { const w = +pat[i]; if (i % 2 === 0) rects += `<rect x="${x}" y="0" width="${w}" height="40"/>`; x += w; }
  return `<svg viewBox="0 0 ${x + q} 40" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges" data-c128="${String(text).replace(/"/g, '')}"><rect width="100%" height="100%" fill="#fff"/><g fill="#000">${rects}</g></svg>`;
}

/* ── QR en SVG (usa qrcode-generator, que cargan Pedidos y Gestión) ── */
function qrSVG(text) {
  if (typeof qrcode !== 'function') return '';
  const qr = qrcode(0, 'M'); qr.addData(String(text)); qr.make();
  const n = qr.getModuleCount(); let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  return `<svg viewBox="0 0 ${n} ${n}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges" data-qr="${String(text).replace(/"/g, '')}"><rect width="${n}" height="${n}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}
/** Lo que codifican el QR y el código de barras de una prenda: "D" + 4 cifras. */
const codEtiqueta = c => 'D' + String(c || '');

/* ── Etiqueta chica de prenda (13/12) ──
   Arriba: DISTRITO YF + talle grande. Medio: nombre (1 renglón) + precio grande.
   Abajo: QR con D0007 (cámara del celular o lector que lea QR) y D0007 en texto grande. */
(() => {
  const st = document.createElement('style');
  st.textContent = `
.pch{box-sizing:border-box;font-family:Arial,Helvetica,sans-serif;color:#000;background:#fff;display:flex;flex-direction:column;padding:1mm 1.4mm;overflow:hidden;page-break-after:always;break-after:page;line-height:1}
.pch:last-child{page-break-after:auto;break-after:auto}
.pch .r1,/* r2 */.pch .r2{display:flex;align-items:center;justify-content:space-between;gap:1mm;flex-shrink:0}
.pch .mk{font-weight:900;letter-spacing:.35mm;white-space:nowrap}
.pch .ta{font-weight:900;border:.45mm solid #000;border-radius:1mm;padding:.2mm 1mm;flex-shrink:0;white-space:nowrap}
.pch .nm{flex:1;min-width:0;font-weight:900;white-space:nowrap;overflow:hidden}
.pch .nm.n2{white-space:normal;line-height:1.05}
.pch .pr{font-weight:900;flex-shrink:0;white-space:nowrap}
.pch .r3{flex:1;min-height:0;display:flex;align-items:stretch;gap:0;margin-top:.6mm}
.pch .qr{flex-shrink:0;box-sizing:border-box;background:#fff}
.pch .qr svg{width:100%;height:100%;display:block}
.pch .bcw{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;align-items:center;box-sizing:border-box}
.pch .bc{flex:1;min-height:0}
.pch .bc svg{width:100%;height:100%;display:block}
.pch .cd{font-weight:900;letter-spacing:.3mm;text-align:center;margin-top:.4mm}
`;
  document.head.appendChild(st);
})();
/** Ancho en mm de un texto en Arial (bold si b) a "pt" puntos, con letter-spacing ls (mm por letra). */
const _impCtx = (() => { try { return document.createElement('canvas').getContext('2d'); } catch (e) { return null; } })();
function anchoMM(txt, pt, b, ls) {
  const t = String(txt || ''); if (!t) return 0;
  let px;
  if (_impCtx) { _impCtx.font = `${b ? 900 : 400} ${pt}pt Arial, Helvetica, sans-serif`; px = _impCtx.measureText(t).width; }
  else px = t.length * pt * 1.333 * 0.62;
  return px * 25.4 / 96 + t.length * (ls || 0);
}
/** El tamaño (pt) más grande, entre min y max, con el que txt entra en mm. */
function ptQueEntra(txt, mm, max, min, b, ls) {
  let p = max;
  while (p > min && anchoMM(txt, p, b, ls) > mm) p -= 0.25;
  return Math.max(min, p);
}
/** p: { codigo, talle, precio, nombre, variante } → HTML de una etiqueta, del tamaño del rollo de este equipo.
    Todos los textos se achican solos para que entren enteros (nombre, variante + talle, precio, código). */
function etqPrendaChicaHTML(p, c) {
  c = c || impresora();
  const w = c.chicoA4 ? A4_W : c.chicoW, h = c.chicoA4 ? A4_H : c.chicoH;
  const k = Math.min(w / 50, h / 30);
  const padX = c.chicoA4 ? 2.2 : 1.4;   // en A4 el contenido se aleja más del corte
  const ancho = w - 2 * padX - 0.4;
  const t = String(p.talle || 'U'), u = t === 'U', vr = String(p.variante || '').trim().toUpperCase();
  const tag = vr ? vr + (u ? '' : ' ' + t) : (u ? 'ÚNICO' : t);
  const cod = p.codigo ? codEtiqueta(p.codigo) : '';
  const nom = String(p.nombre || '').trim().toUpperCase();
  const precio = +p.precio ? fmt(p.precio) : '';
  // Fila 1: DISTRITO YF + caja del talle (texto + 2 mm de padding + borde)
  const mk = 'DISTRITO YF', mkLs = 0.35 * k, caja = 3.8;
  let tagPt = ptQueEntra(tag, ancho * 0.7 - caja, 15 * k, 5, true);
  let mkPt = ptQueEntra(mk, ancho - 1 - (anchoMM(tag, tagPt, true) + caja), 7 * k, 4, true, mkLs);
  // Fila 2: nombre + precio
  const prPt = ptQueEntra(precio, ancho * 0.45, 13 * k, 7, true);
  const libre = ancho - 1 - anchoMM(precio, prPt, true);
  let nomPt = ptQueEntra(nom, libre, 8 * k, 5, true), dos = false;
  if (nom && anchoMM(nom, nomPt, true) > libre && nom.includes(' ')) {   // no entra ni chiquito: en dos renglones
    const pal = nom.split(' '); let mejor = null;
    for (let x = 1; x < pal.length; x++) { const a = pal.slice(0, x).join(' '), b = pal.slice(x).join(' '); const lar = Math.max(anchoMM(a, 1, true), anchoMM(b, 1, true)); if (!mejor || lar < mejor.lar) mejor = { lar, a, b }; }
    nomPt = Math.max(4, Math.min(7 * k, libre / mejor.lar)); dos = true;
  }
  const filas = (tagPt + 0.8) * 0.3528 + 1 + (dos ? 2.1 : 1.1) * nomPt * 0.3528 + 0.6;   // mm que ocupan las dos filas de arriba
  const r3h = h - 2 - filas;
  const qrLado = Math.max(7, Math.min(20 * k, r3h - 1));
  const qrPad = 1;
  const codPt = ptQueEntra(cod, ancho - (qrLado + 2 * qrPad) - 2, 15 * k, 6, true, 0.3);
  return `<div class="pch" style="width:${w}mm;height:${h}mm;padding:1.2mm ${padX}mm">
    <div class="r1"><span class="mk" style="font-size:${mkPt.toFixed(2)}pt">${mk}</span><span class="ta" style="font-size:${tagPt.toFixed(2)}pt">${esc(tag)}</span></div>
    <div class="r2" style="margin-top:.5mm"><span class="nm${dos ? ' n2' : ''}" style="font-size:${nomPt.toFixed(2)}pt">${esc(nom)}</span><span class="pr" style="font-size:${prPt.toFixed(2)}pt">${precio}</span></div>
    <div class="r3">
      <div class="qr" style="width:${(qrLado + 2 * qrPad).toFixed(1)}mm;padding:${qrPad}mm">${cod ? qrSVG(cod) : ''}</div>
      <div class="bcw" style="padding:0 1mm"><div class="cd" style="font-size:${codPt.toFixed(2)}pt">${esc(cod)}</div></div>
    </div>
  </div>`;
}
/** Imprime etiquetas chicas (HTML ya armado) con el tamaño de este equipo. */
function imprimirChicas(html, clase) {
  const c = impresora(), sel = '#print-area .' + (clase || 'pch');
  $('#print-page').textContent = c.chicoA4
    ? `@page{size:A4;margin:${A4_MARGEN + c.a4Y}mm ${A4_MARGEN_X - c.a4X}mm ${A4_MARGEN - c.a4Y}mm ${A4_MARGEN_X + c.a4X}mm} @media print{#print-area{display:grid!important;grid-template-columns:repeat(${A4_COLS},${A4_W}mm);grid-auto-rows:${A4_H}mm;gap:${A4_GAP}mm}} ${sel}{width:${A4_W}mm;height:${A4_H}mm;outline:.2mm dashed #999;overflow:hidden;page-break-after:auto;break-after:auto;page-break-inside:avoid}`
    : `@page{size:${c.chicoW}mm ${c.chicoH}mm;margin:0} ${sel}{width:${c.chicoW}mm;height:${c.chicoH}mm}`;
  $('#print-area').innerHTML = html;
  setTimeout(() => window.print(), 60);
}

/* ── Tarjeta de Config (la misma en Pedidos y Gestión) ── */
function cfgImpresoraHTML() {
  const c = impresora(), med = `${c.chicoW}x${c.chicoH}`;
  return `<div class="card-t">🖨️ Impresora de este equipo</div>
    <p class="small muted mb">Una sola configuración para todas las etiquetas. Se guarda en este equipo: hacelo en la compu donde está la térmica. Vale para Pedidos y Gestión.</p>
    <div class="small" style="font-weight:700;margin:6px 0 4px">Envíos (etiquetas de pedido, cadetería y agencia)</div>
    <div class="row"><button class="b sm seg${c.envios === 'termica' ? ' on' : ''}" data-act="impEnv" data-v="termica">Térmica 10 × 15</button><button class="b sm seg${c.envios === 'a4' ? ' on' : ''}" data-act="impEnv" data-v="a4">Hoja A4</button></div>
    <div class="small" style="font-weight:700;margin:12px 0 4px">Rollo chico (prendas y etiqueta del live)</div>
    <div class="row">${IMP_MEDIDAS.map(([w, h]) => `<button class="b sm seg${!c.chicoA4 && med === w + 'x' + h ? ' on' : ''}" data-act="impChico" data-w="${w}" data-h="${h}">${w} × ${h}</button>`).join('')}<button class="b sm seg${c.chicoA4 ? ' on' : ''}" data-act="impChicoA4">Hoja A4</button></div>
    <div class="row mt"><span class="small muted">Otra medida (mm):</span><input id="imp-w" class="in-xs" type="number" inputmode="numeric" min="20" max="110" value="${c.chicoW}" style="width:64px"><span>×</span><input id="imp-h" class="in-xs" type="number" inputmode="numeric" min="12" max="80" value="${c.chicoH}" style="width:64px"><button class="b sm" data-act="impChicoOtra">Usar</button></div>
    ${c.chicoA4 ? `<div class="small" style="font-weight:700;margin:12px 0 4px">Ajuste de la hoja A4 (si sale corrida)</div>
    <div class="row"><span class="small muted">Mover a la derecha (mm, negativo = izquierda):</span><input id="imp-x" class="in-xs" type="number" step="0.5" value="${c.a4X}" style="width:64px"></div>
    <div class="row mt"><span class="small muted">Mover hacia abajo (mm, negativo = arriba):</span><input id="imp-y" class="in-xs" type="number" step="0.5" value="${c.a4Y}" style="width:64px"></div>
    <div class="row mt"><button class="b sm" data-act="impA4Ajuste">Guardar ajuste</button><button class="b sm" data-act="impA4Prueba">🖨️ Hoja A4 de prueba</button></div>` : ''}
    <div class="row mt"><button class="b" data-act="impProbar">🖨️ Imprimir una de prueba (prenda)</button></div>
    <p class="small muted mt">Ahora: ${esc(impChicoTxt())}. Para que salga sola, sin la ventana de imprimir: abrí Chrome con <span class="mono">--kiosk-printing</span> y dejá la térmica como impresora predeterminada. En la ventana de imprimir: márgenes "Ninguno" y escala 100 %.</p>`;
}
function pintarCfgImpresora() { const el = document.getElementById('cf-impresora'); if (el) el.innerHTML = cfgImpresoraHTML(); }
function impresoraACT() {
  return {
    impEnv: d => { impresoraGuardar({ envios: d.v }); pintarCfgImpresora(); toast(d.v === 'termica' ? '✓ Envíos en térmica 10 × 15' : '✓ Envíos en hoja A4'); },
    impChico: d => { impresoraGuardar({ chicoW: +d.w, chicoH: +d.h, chicoA4: false }); pintarCfgImpresora(); toast('✓ Rollo chico ' + d.w + ' × ' + d.h + ' mm'); },
    impChicoA4: () => { impresoraGuardar({ chicoA4: true }); pintarCfgImpresora(); toast('✓ Etiquetas chicas en hoja A4'); },
    impChicoOtra: () => {
      const w = parseInt(($('#imp-w') || {}).value, 10), h = parseInt(($('#imp-h') || {}).value, 10);
      if (!(w >= 20 && w <= 110 && h >= 12 && h <= 80)) return toast('Medida entre 20 y 110 de ancho y 12 y 80 de alto');
      impresoraGuardar({ chicoW: w, chicoH: h, chicoA4: false }); pintarCfgImpresora(); toast(`✓ Rollo chico ${w} × ${h} mm`);
    },
    impA4Ajuste: () => { const x = parseFloat(($('#imp-x') || {}).value) || 0, y = parseFloat(($('#imp-y') || {}).value) || 0; impresoraGuardar({ a4X: x, a4Y: y }); pintarCfgImpresora(); toast(`✓ Hoja A4: ${x} mm a la derecha, ${y} mm abajo`); },
    impA4Prueba: () => imprimirChicas(Array(A4_COLS * A4_FILAS).fill(etqPrendaChicaHTML({ codigo: '0001', talle: 'M', precio: 990, nombre: 'Remera de prueba', variante: '' })).join('')),
    impProbar: () => imprimirChicas(etqPrendaChicaHTML({ codigo: '0001', talle: 'M', precio: 990, nombre: 'Remera oversize', variante: '' }))
  };
}
