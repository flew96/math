// Узнать «хорошее» число по десятичной записи: 2.8284271… → 2√2, 0.25 → 1/4, 1.5707963… → π/2.
// Программа считает численно, а в ответе ЕГЭ значения параметра точные — такие и показываем, если узнали.
// Если не узнали — число с четырьмя знаками и пометкой «≈».

import { DEC } from '../i18n.js';

const MINUS = '−';
const SQUAREFREE = [2, 3, 5, 6, 7, 10, 11, 13, 14, 15, 17, 19, 21, 22, 23, 26, 29, 30, 31, 33, 34, 35, 37, 38, 39, 41, 42, 43, 46, 47];

const gcd = (p, q) => { p = Math.abs(p); q = Math.abs(q); while (q) [p, q] = [q, p % q]; return p; };
const close = (v, w, eps) => Math.abs(v - w) <= eps * (1 + Math.abs(v));
const sgn = (p) => (p < 0 ? MINUS : '');

/** p/q в несократимом виде; знак впереди */
function frac(p, q) {
  const g = gcd(p, q) || 1;
  p /= g; q /= g;
  if (q < 0) { p = -p; q = -q; }
  return q === 1 ? `${sgn(p)}${Math.abs(p)}` : `${sgn(p)}${Math.abs(p)}/${q}`;
}

/** Коэффициент перед символом: 1·√2 → √2, −1·π → −π */
const coef = (s, sym) => `${sgn(s)}${Math.abs(s) === 1 ? '' : Math.abs(s)}${sym}`;

function surd(p, s, n, q) {
  const g = gcd(gcd(p, s), q) || 1;
  p /= g; s /= g; q /= g;
  if (q < 0) { p = -p; s = -s; q = -q; }
  const root = `√${n}`;
  if (p === 0) {
    const top = coef(s, root);
    return q === 1 ? top : `${top}/${q}`;
  }
  const num = `${sgn(p)}${Math.abs(p)} ${s < 0 ? MINUS : '+'} ${Math.abs(s) === 1 ? '' : Math.abs(s)}${root}`;
  return q === 1 ? num : `(${num})/${q}`;
}

/**
 * → { text, exact } : text — запись числа; exact — узнали ли его точно.
 * eps — относительная точность совпадения.
 */
export function nice(v, eps = 1e-9) {
  if (!Number.isFinite(v)) return { text: v > 0 ? '+∞' : MINUS + '∞', exact: true, value: v };
  if (Math.abs(v) < eps) return { text: '0', exact: true, value: 0 };
  // целые и дроби
  for (let q = 1; q <= 100; q++) {
    const p = Math.round(v * q);
    if (close(v, p / q, eps)) return { text: frac(p, q), exact: true, value: p / q };
  }
  // (p + s√n)/q
  for (let q = 1; q <= 12; q++) {
    for (let s = 1; s <= 12; s++) {
      for (const n of SQUAREFREE) {
        for (const sign of [1, -1]) {
          const r = sign * s * Math.sqrt(n);
          const p = Math.round(v * q - r);
          if (Math.abs(p) > 200) continue;
          const w = (p + r) / q;
          if (close(v, w, eps)) return { text: surd(p, sign * s, n, q), exact: true, value: w };
        }
      }
    }
  }
  // кратные π: в периодических задачах знаменатели бывают и больше 12 (sin 20a → 3π/20)
  for (let q = 1; q <= 60; q++) {
    const p = Math.round(v * q / Math.PI);
    if (p !== 0 && Math.abs(p) <= 8 * q + 40 && close(v, p * Math.PI / q, eps)) {
      const g = gcd(p, q), pp = p / g, qq = q / g;
      return { text: qq === 1 ? coef(pp, 'π') : `${coef(pp, 'π')}/${qq}`, exact: true, value: p * Math.PI / q };
    }
  }
  // e, 1/e, e², 1/e² с рациональным множителем
  const E = [[Math.E, 'e', ''], [1 / Math.E, '', 'e'], [Math.E ** 2, 'e²', ''], [Math.E ** -2, '', 'e²']];
  for (const [w0, up, down] of E) {
    for (let q = 1; q <= 8; q++) {
      const p = Math.round(v * q / w0);
      if (p === 0 || Math.abs(p) > 16 || !close(v, p * w0 / q, eps)) continue;
      const g = gcd(p, q), pp = p / g, qq = q / g;
      let text;
      if (up) text = qq === 1 ? coef(pp, up) : `${coef(pp, up)}/${qq}`;
      else text = `${sgn(pp)}${Math.abs(pp)}/${qq === 1 ? '' : qq}${down}`;
      return { text, exact: true, value: p * w0 / q };
    }
  }
  return { text: approx(v), exact: false, value: v };
}

/** Десятичная запись с десятичным знаком языка (запятая или точка) и знаком минус: −1,2346 */
export function approx(v, digits = 4) {
  if (!Number.isFinite(v)) return v > 0 ? '+∞' : MINUS + '∞';
  const s = (Math.round(v * 10 ** digits) / 10 ** digits).toString();
  return s.replace('-', MINUS).replace('.', DEC);
}

/**
 * Критическое значение параметра, найденное делением пополам: обычно до 10⁻¹¹, но там, где корни
 * расходятся медленно, — лишь до 10⁻⁶. Сначала ищем точное число строго, потом — среди простых
 * (целые, дроби со знаменателем до 12, s√n/q с небольшими s, n, q, pπ/q) с допуском 2·10⁻⁶.
 */
export function snap(v) {
  const strict = nice(v, 1e-8);
  if (strict.exact) return strict;
  const eps = 2e-6;
  for (let q = 1; q <= 12; q++) {
    const p = Math.round(v * q);
    if (close(v, p / q, eps)) return { text: frac(p, q), exact: true, value: p / q };
  }
  for (let q = 1; q <= 4; q++) {
    for (let s = 1; s <= 4; s++) {
      for (const n of [2, 3, 5, 6, 7]) {
        for (const sign of [1, -1]) {
          const r = sign * s * Math.sqrt(n), p = Math.round(v * q - r), w = (p + r) / q;
          if (Math.abs(p) <= 20 && close(v, w, eps)) return { text: surd(p, sign * s, n, q), exact: true, value: w };
        }
      }
    }
  }
  // кратные π (касание при a = π/2 в sin x = sin a)
  for (let q = 1; q <= 12; q++) {
    const p = Math.round(v * q / Math.PI), w = p * Math.PI / q;
    if (p !== 0 && Math.abs(p) <= 48 && close(v, w, eps)) return nice(w);
  }
  return strict;
}
