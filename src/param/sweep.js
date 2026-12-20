// Число корней в зависимости от параметра: разбиение прямой a на промежутки и отдельные точки.
//
// 1. Считаем корни на сетке a: шаг 1/40 на [−10; 10] (целые и простые дроби — точно), дальше реже до ±1000.
// 2. Где число корней у соседних узлов разное — делим пополам до 10⁻¹¹ и находим критическое a.
// 3. Число корней может меняться в одной точке, не меняясь по сторонам (корни x = a и x = 1 совпадают
//    при a = 1). Такие a ищем по «близости к событию» (roots.closeness): где она почти ноль.
// 4. Критическое a узнаём как точное число (nice.js) и пересчитываем корни ровно в нём.

import { X } from './roots.js';
import { solveAny, closeAny } from './system.js';
import { snap } from './nice.js';

const PHI = (Math.sqrt(5) - 1) / 2;
const GENERIC = 0.4142135623; // доля для пробной точки внутри промежутка: не середина, чтобы не попасть в «круглое» a

export function aGrid() {
  const dense = [];
  for (let k = -400; k <= 400; k++) dense.push(k / 40);
  const tail = [];
  for (let a = 10 * 1.05; a < 1000; a *= 1.05) tail.push(a);
  tail.push(1000);
  return [...tail.map((a) => -a).reverse(), ...dense, ...tail];
}

/**
 * → { segments, range, calls, partial }
 * segments — по порядку: { lo, hi, count } (промежуток) и { at, text, exact, count, roots } (точка).
 * onProgress(доля 0…1) — для полоски «считаю».
 */
export function sweep(P, { onProgress = () => {}, xs = X, budget = 6000 } = {}) {
  let calls = 0, partial = false;
  const at = (a) => { calls++; return solveAny(P, a, xs); };

  if (!P.usesA) {
    const s = at(0);
    return { segments: [{ lo: -Infinity, hi: Infinity, count: s.count, many: s.many }], range: [-Infinity, Infinity], calls, partial };
  }

  const as = aGrid(), S = [];
  for (let k = 0; k < as.length; k++) {
    S.push(at(as[k]));
    if (k % 50 === 0) onProgress(0.6 * k / as.length);
  }

  // 2. переходы между соседними узлами
  const raw = [];
  const resolve = (lo, clo, hi, chi, depth) => {
    if (calls > budget) { partial = true; raw.push((lo + hi) / 2); return; }
    if (hi - lo <= 1e-11 * (1 + Math.abs(lo)) || depth > 80) { raw.push((lo + hi) / 2); return; }
    const mid = (lo + hi) / 2, cm = at(mid).count;
    if (cm === clo) resolve(mid, cm, hi, chi, depth + 1);
    else if (cm === chi) resolve(lo, clo, mid, cm, depth + 1);
    else { resolve(lo, clo, mid, cm, depth + 1); resolve(mid, cm, hi, chi, depth + 1); }
  };
  for (let k = 0; k + 1 < as.length; k++) {
    if (S[k].count !== S[k + 1].count) resolve(as[k], S[k].count, as[k + 1], S[k + 1].count, 0);
  }
  onProgress(0.75);

  // 3. события без смены числа корней по сторонам
  const C = S.map((s) => (Number.isFinite(s.count) ? closeAny(P, s, xs) : Infinity));
  for (let k = 1; k + 1 < as.length && calls <= budget; k++) {
    if (S[k - 1].count !== S[k].count || S[k].count !== S[k + 1].count) continue;
    const c = C[k];
    if (!(c < 0.1 && c <= C[k - 1] && c <= C[k + 1] && c < 0.999 * Math.max(C[k - 1], C[k + 1]))) continue;
    if (c === 0) { raw.push(as[k]); continue; }
    let lo = as[k - 1], hi = as[k + 1], bx = as[k], bc = c;
    const f = (a) => { const s = at(a); return Number.isFinite(s.count) ? closeAny(P, s, xs) : 0; };
    let p = hi - PHI * (hi - lo), q = lo + PHI * (hi - lo), fp = f(p), fq = f(q);
    for (let it = 0; it < 45 && hi - lo > 1e-12 * (1 + Math.abs(lo)); it++) {
      if (fp < fq) { hi = q; q = p; fq = fp; p = hi - PHI * (hi - lo); fp = f(p); }
      else { lo = p; p = q; fp = fq; q = lo + PHI * (hi - lo); fq = f(q); }
      if (fp < bc) { bc = fp; bx = p; }
      if (fq < bc) { bc = fq; bx = q; }
    }
    if (bc < 1e-6) raw.push(bx);
  }
  onProgress(0.9);

  // 4. критические точки: узнаём, пересчитываем, склеиваем близкие
  raw.sort((p, q) => p - q);
  const crit = [];
  // вплотную к критическому a корни сливаются в пределах точности счёта, и рядом появляются ложные
  // «переходы»: склеиваем всё, что ближе 10⁻⁵, и берём узнанное точное число, если оно есть
  const groups = [];
  for (const a of raw) {
    const g = groups[groups.length - 1];
    if (g && a - g[g.length - 1] <= 1e-5 * (1 + Math.abs(a))) g.push(a); else groups.push([a]);
  }
  for (const g of groups) {
    const known = g.map(snap).find((nv) => nv.exact);
    const a0 = g[g.length >> 1];
    // две соседние группы могли узнаться одним и тем же числом — это одна точка
    if (known && crit.length && crit[crit.length - 1].at === known.value) continue;
    crit.push(point(known ? known.value : a0, known || snap(a0)));
  }
  function point(a, nv) {
    // точное число считаем с обычным допуском; приближённое (найденное делением) — с грубым:
    // касание в нём выполнено лишь до 10⁻¹¹
    calls++;
    const s = solveAny(P, a, xs, nv.exact ? undefined : 1e-8);
    return { at: a, text: nv.text, exact: nv.exact, count: s.count, roots: s.roots, pts: s.pts, inf: s.inf, many: s.many };
  }

  // промежутки между ними: число корней в пробной точке
  const probe = (lo, hi) => {
    if (lo === -Infinity && hi === Infinity) return GENERIC;
    if (lo === -Infinity) return hi - 1 - GENERIC * (1 + Math.abs(hi));
    if (hi === Infinity) return lo + 1 + GENERIC * (1 + Math.abs(lo));
    return lo + GENERIC * (hi - lo);
  };
  const cuts = [-Infinity, ...crit.map((c) => c.at), Infinity];
  let segs = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const s = at(probe(cuts[i], cuts[i + 1]));
    segs.push({ lo: cuts[i], hi: cuts[i + 1], count: s.count, many: s.many });
    if (i < crit.length) segs.push(crit[i]);
  }
  // точка, где число корней то же, что слева и справа, — не событие
  segs = mergeSegments(segs);
  onProgress(1);
  return { segments: segs, range: [as[0], as[as.length - 1]], calls, partial };
}

function mergeSegments(segs) {
  const out = [];
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    if ('at' in s && out.length && segs[i + 1] && out[out.length - 1].count === s.count && segs[i + 1].count === s.count) {
      out[out.length - 1].hi = segs[i + 1].hi;
      i++;
      continue;
    }
    out.push({ ...s });
  }
  return out;
}

const WORDS = { root: ['корень', 'корня', 'корней'], sol: ['решение', 'решения', 'решений'] };

/** Слово при числе: 1 корень, 2 корня, 5 корней; для системы — решение, решения, решений */
export function countWord(n, sys = false) {
  const [one, few, lots] = WORDS[sys ? 'sol' : 'root'];
  const m10 = n % 10, m100 = n % 100;
  return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : lots;
}

/** Число корней по-русски: «нет корней», «1 корень», «2 корня», «5 корней», «бесконечно много» */
export function countText(n, many = false, sys = false) {
  if (n === Infinity) return many ? 'бесконечно много (периодическое)' : 'бесконечно много';
  if (n === 0) return sys ? 'решений нет' : 'корней нет';
  return `${n} ${countWord(n, sys)}`;
}

/**
 * Значения a, при которых число корней подходит под условие, в виде ответа ЕГЭ:
 * «a ∈ (−∞; −2] ∪ {0} ∪ (3; 5)». → { text, pieces } ; pieces — [{ lo, hi, loIn, hiIn } | { at }]
 */
export function answer(segments, pred) {
  const pieces = [];
  let cur = null;
  const close = () => { if (cur) pieces.push(cur); cur = null; };
  for (const s of segments) {
    if (!pred(s.count)) { close(); continue; }
    if ('at' in s) {
      if (cur) { cur.hi = s.at; cur.hiText = s.text; cur.hiIn = true; cur.single = false; }
      else cur = { lo: s.at, loText: s.text, loIn: true, hi: s.at, hiText: s.text, hiIn: true, single: true };
    } else {
      if (cur) { cur.hi = s.hi; cur.hiIn = false; cur.single = false; }
      else cur = { lo: s.lo, loIn: false, hi: s.hi, hiIn: false, single: false };
      cur.hiText = null;
      // правый конец промежутка — следующая точка (её текст подставим при выводе)
    }
  }
  close();
  // тексты концов промежутков берём из соседних точек
  const textOf = (v) => {
    if (v === -Infinity) return '−∞';
    if (v === Infinity) return '+∞';
    const p = segments.find((s) => 'at' in s && s.at === v);
    return p ? p.text : String(v);
  };
  const parts = pieces.map((p) => {
    if (p.single) return `{${textOf(p.lo)}}`;
    return `${p.loIn ? '[' : '('}${textOf(p.lo)}; ${textOf(p.hi)}${p.hiIn ? ']' : ')'}`;
  });
  let text;
  if (!parts.length) text = 'таких a нет';
  else if (parts.length === 1 && parts[0] === '(−∞; +∞)') text = 'a — любое число';
  else text = `a ∈ ${parts.join(' ∪ ')}`;
  return { text, pieces };
}

/** Ответ по каждому встречающемуся числу корней: [{ count, many, text }] по возрастанию числа корней */
export function byCount(segments) {
  const counts = [...new Set(segments.map((s) => s.count))].sort((p, q) => p - q);
  return counts.map((count) => ({
    count,
    many: segments.some((s) => s.count === count && s.many),
    text: answer(segments, (n) => n === count).text,
  }));
}

/**
 * Разбор по порядку: соседние промежутки и точки с одинаковым числом корней склеены.
 * → [{ count, many, lo, hi, loIn, hiIn, single, loText, hiText, pick }] ; pick — какое a показать по щелчку
 */
export function ordered(segments) {
  const rows = [];
  const textOf = (v) => segments.find((s) => 'at' in s && s.at === v)?.text;
  for (const s of segments) {
    const last = rows[rows.length - 1];
    if (last && last.count === s.count) {
      if ('at' in s) { last.hi = s.at; last.hiIn = true; } else { last.hi = s.hi; last.hiIn = false; }
      last.single = false;
      last.many ||= !!s.many;
      continue;
    }
    rows.push('at' in s
      ? { count: s.count, many: !!s.many, lo: s.at, hi: s.at, loIn: true, hiIn: true, single: true }
      : { count: s.count, many: !!s.many, lo: s.lo, hi: s.hi, loIn: false, hiIn: false, single: false });
  }
  for (const r of rows) {
    r.loText = textOf(r.lo);
    r.hiText = textOf(r.hi);
    r.pick = r.single ? r.lo
      : r.lo === -Infinity && r.hi === Infinity ? 0
      : r.lo === -Infinity ? r.hi - 1
      : r.hi === Infinity ? r.lo + 1
      : (r.lo + r.hi) / 2;
  }
  return rows;
}

/** Строка разбора как неравенство: «a < −1», «−1 < a ≤ 0», «a = 1/4», «a — любое» */
export function rangeText(r) {
  if (r.single) return `a = ${r.loText}`;
  const lo = r.lo === -Infinity ? null : `${r.loText} ${r.loIn ? '≤' : '<'} `;
  const hi = r.hi === Infinity ? null : ` ${r.hiIn ? '≤' : '<'} ${r.hiText}`;
  if (!lo && !hi) return 'любое a';
  if (!lo) return `a${hi}`;
  if (!hi) return `a ${r.loIn ? '≥' : '>'} ${r.loText}`;
  return `${lo}a${hi}`;
}
