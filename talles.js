'use strict';
/* Talles: UNA sola lista para toda la app (Gestión, Pedidos y catálogo web). */
const TALLES = {
  letras: ['S', 'M', 'L', 'XL', 'XXL', 'XXXL'],
  numeros: ['32', '34', '36', '38', '40', '42', '44', '46', '48', '50', '52', '54', '56', '58', '60'],
  unico: ['U']
};
const TIPO_TXT = { letras: 'Letras (S–XXXL)', numeros: 'Números (32–60)', unico: 'Talle único' };
const LETRAS_ORDEN = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', 'XXXXL'];
/** Para ordenar: primero letras (XS…XXXL), después números por su valor (no como texto), al final el único. */
function ordenTalle(t) {
  const s = String(t == null ? '' : t).trim().toUpperCase();
  const i = LETRAS_ORDEN.indexOf(s); if (i >= 0) return i;
  if (/^\d+(\.\d+)?$/.test(s)) return 100 + Number(s);
  return s === 'U' ? 9999 : 5000;
}
const compararTalles = (a, b) => ordenTalle(a) - ordenTalle(b);
