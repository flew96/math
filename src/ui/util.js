// Общие мелочи интерфейса: экранирование HTML и векторы в числах с плавающей точкой (только для рисования).
// Точные векторы — в math/vec.js; здесь те же операции над обычными числами, это не дубли.
import { toFloat } from '../math/vec.js';
import { icon } from './icons.js';

export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const gcd = (a, b) => (b ? gcd(b, a % b) : a); // для обычных чисел; в math/num.js — для BigInt

/** Подсказка, свёрнутая в одну строку; open — раскрыта ли она сейчас (раскрытые остаются раскрытыми при перерисовке) */
export function helpHtml(key, summary, body, open) {
  return `<details class="help" data-help="${key}"${open ? ' open' : ''}><summary>${icon('right')}${summary}</summary>${body}</details>`;
}

// Чем узнать «тот же» элемент после перерисовки: карточка построения, подсказка, поле с размером, кнопка
const KEYS = ['id', 'help', 'spec', 'param', 'slide', 'fitopen', 'act', 'conddel'];
function keyOf(el) {
  if (el.nodeType !== 1) return '';
  const d = (el.nodeName === 'LABEL' ? el.querySelector('[data-spec],[data-param]') ?? el : el).dataset ?? {};
  const k = KEYS.find((x) => x in d);
  return k ? `${k}:${d[k]}` : '';
}
const isField = (el) => /^(INPUT|TEXTAREA|SELECT)$/.test(el.nodeName);

/**
 * Обновить содержимое el до html, меняя только отличия: фокус, недописанный текст и нажатая в этот момент кнопка
 * остаются на месте. Поле, в котором сейчас печатают, трогаем, только если его значение изменила сама программа.
 */
export function morph(el, html) {
  const t = document.createElement('template');
  t.innerHTML = html;
  patchChildren(el, t.content);
}
function patchChildren(a, b) {
  let cur = a.firstChild;
  const drop = () => { const x = cur; cur = cur.nextSibling; x.remove(); };
  for (const n of [...b.childNodes]) {
    const key = keyOf(n), same = (o) => o.nodeName === n.nodeName && keyOf(o) === key;
    let o = cur;
    if (key) while (o && !same(o)) o = o.nextSibling; // пропущенное между ними удалено
    if (!o || !same(o)) { a.insertBefore(n, cur); continue; }
    while (cur !== o) drop();
    cur = o.nextSibling;
    if (o.nodeType === 1) patchElement(o, n);
    else if (o.data !== n.data) o.data = n.data;
  }
  while (cur) drop();
}
function patchElement(o, n) {
  const typing = o === document.activeElement && isField(o) && o.type !== 'range';
  const text = (el) => (el.nodeName === 'TEXTAREA' ? el.textContent : el.getAttribute('value'));
  const before = text(o), after = text(n), want = n.value; // до patchChildren: он переносит узлы из n
  for (const { name } of [...o.attributes]) if (!n.hasAttribute(name)) o.removeAttribute(name);
  for (const { name, value } of n.attributes) if (o.getAttribute(name) !== value) o.setAttribute(name, value);
  patchChildren(o, n);
  if (isField(o) && o.value !== want && (!typing || o.nodeName === 'SELECT' || before !== after)) o.value = want;
}

/** Плоскости граней в числах с плавающей точкой: единичная нормаль n и d = n·(вершина грани) в координатах verts */
export function floatPlanes(solid, verts) {
  return solid.planes.map((pl, i) => {
    const u = unit(toFloat(pl.n));
    return { n: u, d: dot(u, verts[solid.faces[i][0]]) };
  });
}
