// Число корней в зависимости от параметра: разбиение прямой a на промежутки и отдельные точки.
//
// 1. Считаем корни на сетке a: шаг 1/40 на [−10; 10] (целые и простые дроби — точно), дальше реже до ±1000.
// 2. Где число корней у соседних узлов разное — делим пополам до 10⁻¹¹ и находим критическое a.
// 3. Число корней может меняться в одной точке, не меняясь по сторонам (корни x = a и x = 1 совпадают
//    при a = 1). Такие a ищем по «близости к событию» (roots.closeness): где она почти ноль.
// 4. Критическое a узнаём как точное число (nice.js) и пересчитываем корни ровно в нём.
// 5. Если a входит только в sin, cos, tg, ctg от c·a + … (P.period), число корней периодично: разбираем
//    один период и пишем ответ с k ∈ ℤ. Тогда segments — один период [c; c + T), начиная с точки c.

import { tx, lang, SEP } from '../i18n.js';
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

const gcd = (p, q) => { p = Math.abs(p); q = Math.abs(q); while (q) [p, q] = [q, p % q]; return p; };
/** n/d·unit по-школьному: 3π/20, −π, 2, 1/2 */
function fracText(n, d, unit) {
  const g = gcd(n, d) || 1;
  n /= g; d /= g;
  const m = Math.abs(n), sign = n < 0 ? '−' : '';
  const top = unit === 'π' ? `${m === 1 ? '' : m}π` : `${m}`;
  return `${sign}${top}${d === 1 ? '' : `/${d}`}`;
}
/** Период задачи { T, unit, p, q } (T = p/q·unit), уменьшенный в m раз, — с точной записью */
const periodOf = (P0, m = 1) => ({ T: P0.T / m, unit: P0.unit, p: P0.p, q: P0.q * m, text: fracText(P0.p, P0.q * m, P0.unit) });

/**
 * Узнать число как простую долю периода (n/s·T, s ≤ 24): при cos 1000a точки — кратные π/1000,
 * их знаменатели больше, чем узнаёт nice. Иначе — как обычно (snap). Допуск строгий: долей много,
 * и с допуском 10⁻⁵ arctg(17/12) = 0,9561334 сошёл бы за 7π/23 = 0,9561369.
 */
export function snapIn(v, period) {
  if (period && period.p) {
    const r = v / period.T;
    for (let s = 1; s <= 24; s++) {
      const n = Math.round(r * s);
      if (Math.abs(v - n / s * period.T) <= 1e-9 * (1 + Math.abs(v))) {
        return n === 0 ? { text: '0', exact: true, value: 0 } : { text: fracText(period.p * n, period.q * s, period.unit), exact: true, value: n / s * period.T };
      }
    }
  }
  return snap(v);
}

/** Сетка на период T с запасом по краям: событие в самом начале периода видно с обеих сторон */
function periodGrid(T) {
  const out = [];
  for (let k = -40; k <= 840; k++) out.push(k === 800 ? T : k * T / 800);
  return out;
}

/**
 * → { segments, period, range, calls, partial }
 * segments — по порядку: { lo, hi, count } (промежуток) и { at, text, exact, count, roots } (точка).
 * period — { T, text } для периодической задачи (тогда segments — один период), иначе null.
 * onProgress(доля 0…1) — для полоски «считаю».
 */
export function sweep(P, { onProgress = () => {}, xs = X, budget = 6000 } = {}) {
  let calls = 0, partial = false;
  const at = (a) => { calls++; return solveAny(P, a, xs); };

  if (!P.usesA) {
    const s = at(0);
    return { segments: [{ lo: -Infinity, hi: Infinity, count: s.count, many: s.many }], period: null, range: [-Infinity, Infinity], calls, partial };
  }

  const T = P.period ? P.period.T : 0;
  const as = T ? periodGrid(T) : aGrid(), S = [];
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
    let { count, roots, pts } = s;
    if (!nv.exact && Number.isFinite(count)) {
      // a найдено лишь до 10⁻¹¹, и сливающиеся в нём корни ещё разнесены на √(10⁻¹¹) ≈ 3·10⁻⁶ (x² = a³ − 3
      // при a = ∛3): в самой точке это один корень
      const near = (u, v) => Math.abs(u - v) <= 1e-5 * (1 + Math.abs(u));
      if (pts) {
        pts = pts.filter((p, i) => !pts.slice(0, i).some((q) => near(p[0], q[0]) && near(p[1], q[1])));
        count = pts.length;
      } else {
        roots = roots.filter((r, i) => i === 0 || !near(r, roots[i - 1]));
        count = roots.length;
      }
    }
    return { at: a, text: nv.text, exact: nv.exact, count, roots, pts, inf: s.inf, many: s.many };
  }

  if (T) return periodic();
  function periodic() {
    // точки периода [0; T): найденные за его краями переносим внутрь и узнаём как доли периода
    const per = periodOf(P.period);
    const tol = 1e-9 * (1 + T), pts = [];
    for (const c of crit) {
      let v = c.at - T * Math.floor(c.at / T);
      if (v <= tol || T - v <= tol) v = 0;
      let p = c;
      if (Math.abs(v - c.at) > tol) {
        // перенесли — узнаём заново и считаем корни в самой точке
        const nv = snapIn(v, per);
        p = point(nv.exact ? nv.value : v, nv);
      } else if (!c.exact) {
        const nv = snapIn(v, per);
        if (nv.exact) p = point(nv.value, nv);
      }
      if (!pts.some((q) => Math.abs(q.at - p.at) <= tol)) pts.push(p);
    }
    pts.sort((p, q) => p.at - q.at);
    const whole = () => {
      const s = at(GENERIC * T);
      return { segments: [{ lo: -Infinity, hi: Infinity, count: s.count, many: s.many }], period: null, range: [-Infinity, Infinity], calls, partial };
    };
    if (!pts.length) return whole();
    let segs = [];
    pts.forEach((p, i) => {
      const lo = p.at, hi = i + 1 < pts.length ? pts[i + 1].at : pts[0].at + T;
      const s = at(lo + GENERIC * (hi - lo));
      segs.push(p, { lo, hi, count: s.count, many: s.many });
    });
    segs = mergeSegments(segs);
    // первая точка — тоже не событие, если по обе стороны (через конец периода) то же число корней
    while ('at' in segs[0] && segs[0].count === segs[1].count && segs[0].count === segs[segs.length - 1].count) {
      if (segs.length <= 2) return whole();
      const first = segs[1], last = segs[segs.length - 1];
      segs = [...segs.slice(2, -1), { ...last, hi: first.hi + T, many: !!(last.many || first.many) }];
    }
    onProgress(1);
    return { segments: segs, period: per, range: [segs[0].at, segs[0].at + T], calls, partial };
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
  return { segments: segs, period: null, range: [as[0], as[as.length - 1]], calls, partial };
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

const WORDS = { root: [tx`корень`, tx`корня`, tx`корней`], sol: [tx`решение`, tx`решения`, tx`решений`] };

/** Слово при числе: 1 корень, 2 корня, 5 корней; для системы — решение, решения, решений */
export function countWord(n, sys = false) {
  const [one, few, lots] = WORDS[sys ? 'sol' : 'root'];
  if (lang !== 'ru') return n === 1 ? one : lots;
  const m10 = n % 10, m100 = n % 100;
  return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : lots;
}

/** Число корней словами: «нет корней», «1 корень», «2 корня», «5 корней», «бесконечно много» */
export function countText(n, many = false, sys = false) {
  if (n === Infinity) return many ? tx`бесконечно много (периодическое)` : tx`бесконечно много`;
  if (n === 0) return sys ? tx`решений нет` : tx`корней нет`;
  return `${n} ${countWord(n, sys)}`;
}

// ─────────────────────────── периодический ответ ───────────────────────────

/** Слагаемое с k для периода: π/10 → «πk/10», 2π → «2πk», 1 → «k», 1/2 → «k/2» */
export function kTerm(Ttext) {
  const m = /^([^/]*)(\/\d+)?$/.exec(Ttext);
  if (!m || /[.,]/.test(m[1])) return `${Ttext}·k`;
  return `${m[1] === '1' ? '' : m[1]}k${m[2] || ''}`;
}
/** «π/20 + πk/10»; при нуле — просто «πk/10» */
const plusK = (v, kt, period) => { const t = snapIn(v, period).text; return t === '0' ? kt : `${t} + ${kt}`; };
const near = (p, q) => Math.abs(p - q) <= 1e-7 * (1 + Math.abs(p));

/** a, перенесённое в период разбора [c; c + T) */
export function wrapA(segments, period, a) {
  if (!period || !segments.length || !('at' in segments[0])) return a;
  const c = segments[0].at, T = period.T;
  const v = c + (a - c) - T * Math.floor((a - c) / T);
  return near(v, c + T) ? c : v;
}

/**
 * Разбор одного периода, повторённый на [lo; hi] — для полосы и чертежа. У перенесённых точек text: null.
 * null — если повторов слишком много (период мал по сравнению с окном).
 */
export function tile(segments, period, lo, hi, max = 4000) {
  if (!period) return segments;
  const T = period.T, c = segments[0].at;
  const j0 = Math.floor((lo - c) / T) - 1, j1 = Math.ceil((hi - c) / T);
  if ((j1 - j0 + 1) * segments.length > max) return null;
  const out = [];
  for (let j = j0; j <= j1; j++) {
    for (const s of segments) {
      out.push('at' in s ? { ...s, at: s.at + j * T, text: j ? null : s.text } : { ...s, lo: s.lo + j * T, hi: s.hi + j * T });
    }
  }
  return out;
}

/**
 * Сдвиг на целое число периодов: точка — в [0; T), промежуток — концами поближе к нулю
 * ([−π/2 + πk; 0,9561 + πk), а не [π/2 + πk; 4,0977 + πk)); при равенстве — с началом ≥ 0
 */
function rep(p, T) {
  let j;
  if (p.single) j = Math.floor(p.lo / T + 1e-9);
  else {
    const size = (i) => Math.max(Math.abs(p.lo - i * T), Math.abs(p.hi - i * T));
    const j0 = Math.round((p.lo + p.hi) / 2 / T);
    j = [j0 - 1, j0, j0 + 1].reduce((b, i) => {
      const d = size(i) - size(b);
      return d < -1e-9 * T || (Math.abs(d) <= 1e-9 * T && p.lo - i * T >= 0 && p.lo - b * T < 0) ? i : b;
    });
  }
  return j ? { ...p, lo: p.lo - j * T, hi: p.hi - j * T } : p;
}

/** Куски ответа на одном периоде; кусок через конец периода склеен с куском в начале следующего */
function periodicAnswer(segments, pred, period, complement = true) {
  const T = period.T, c = segments[0].at;
  if (segments.every((s) => pred(s.count))) return { text: tx`a — любое число`, pieces: [{ lo: -Infinity, hi: Infinity, loIn: false, hiIn: false, single: false }] };
  // все, кроме отдельных точек: «a ≠ π/2 + πk» вместо промежутков длиной в период
  if (complement) {
    const not = periodicAnswer(segments, (n) => !pred(n), period, false);
    if (not.pieces.length && not.pieces.every((p) => p.single)) {
      return { text: `${not.parts.map((t) => `a ≠ ${t.slice(1, -1)}`).join(', ')}, k ∈ ℤ`, pieces: null, except: not.pieces, period: not.period };
    }
  }
  let pieces = [];
  let cur = null;
  for (const s of segments) {
    if (!pred(s.count)) { if (cur) pieces.push(cur); cur = null; continue; }
    if ('at' in s) {
      if (cur) { cur.hi = s.at; cur.hiIn = true; cur.single = false; } else cur = { lo: s.at, hi: s.at, loIn: true, hiIn: true, single: true };
    } else if (cur) { cur.hi = s.hi; cur.hiIn = false; cur.single = false; } else cur = { lo: s.lo, hi: s.hi, loIn: false, hiIn: false, single: false };
  }
  if (cur) pieces.push(cur);
  if (!pieces.length) return { text: tx`таких a нет`, pieces };
  const first = pieces[0], last = pieces[pieces.length - 1];
  if (pieces.length > 1 && first.lo === c && first.loIn && near(last.hi, c + T) && !last.hiIn) {
    last.hi = first.hi + T; last.hiIn = first.hiIn; last.single = false;
    pieces.shift();
  }
  // наименьший период самого ответа: при x² = sin 20a один корень при a = 0 и a = π/20 — это πk/20
  let Tr = T, per = period;
  for (let m = pieces.length; m >= 2; m--) {
    if (pieces.length % m) continue;
    const r = pieces.length / m, step = T / m;
    const same = pieces.every((p, i) => {
      if (i < r) return true;
      const q = pieces[i - r];
      return p.single === q.single && p.loIn === q.loIn && p.hiIn === q.hiIn && near(p.lo, q.lo + step) && near(p.hi, q.hi + step);
    });
    if (same) { pieces = pieces.slice(0, r); Tr = step; per = period.p ? periodOf(period, m) : { T: step, text: snap(step).text }; break; }
  }
  pieces = pieces.map((p) => rep(p, Tr)).sort((p, q) => p.lo - q.lo);
  const kt = kTerm(per.text);
  const parts = pieces.map((p) => (p.single ? `{${plusK(p.lo, kt, per)}}`
    : `${p.loIn ? '[' : '('}${plusK(p.lo, kt, per)}${SEP}${plusK(p.hi, kt, per)}${p.hiIn ? ']' : ')'}`));
  const text = parts.length === 1 && pieces[0].single ? `a = ${parts[0].slice(1, -1)}, k ∈ ℤ` : `a ∈ ${parts.join(' ∪ ')}, k ∈ ℤ`;
  return { text, pieces, parts, period: Tr };
}

/**
 * Значения a, при которых число корней подходит под условие, в виде ответа ЕГЭ:
 * «a ∈ (−∞; −2] ∪ {0} ∪ (3; 5)»; для периодической задачи — «a ∈ (πk/10; π/20 + πk/10), k ∈ ℤ».
 * → { text, pieces } ; pieces — [{ lo, hi, loIn, hiIn } | { at }]
 */
export function answer(segments, pred, period = null) {
  if (period) return periodicAnswer(segments, pred, period);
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
    return `${p.loIn ? '[' : '('}${textOf(p.lo)}${SEP}${textOf(p.hi)}${p.hiIn ? ']' : ')'}`;
  });
  let text;
  if (!parts.length) text = tx`таких a нет`;
  else if (pieces[0].lo === -Infinity && pieces[0].hi === Infinity) text = tx`a — любое число`;
  else text = `a ∈ ${parts.join(' ∪ ')}`;
  return { text, pieces };
}

/** Ответ по каждому встречающемуся числу корней: [{ count, many, text }] по возрастанию числа корней */
export function byCount(segments, period = null) {
  const counts = [...new Set(segments.map((s) => s.count))].sort((p, q) => p - q);
  return counts.map((count) => ({
    count,
    many: segments.some((s) => s.count === count && s.many),
    text: answer(segments, (n) => n === count, period).text,
  }));
}

/**
 * Разбор по порядку: соседние промежутки и точки с одинаковым числом корней склеены.
 * → [{ count, many, lo, hi, loIn, hiIn, single, loText, hiText, atText, pick }] ; pick — какое a показать
 * по щелчку, atText — запись этого a у точки. Для периодической задачи — один период, концы «… + πk/10».
 */
export function ordered(segments, period = null) {
  let rows = [];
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
  if (period && rows.length > 1 && rows[0].count === rows[rows.length - 1].count) {
    // через конец периода: (…; c + T) и [c; …) — один промежуток
    const f = rows.shift(), l = rows[rows.length - 1];
    l.hi = f.hi + period.T; l.hiIn = f.hiIn; l.single = false; l.many ||= f.many;
  }
  if (period) {
    // как в ответе: (−π/2 + 2πk; π/2 + 2πk), а не (3π/2 + 2πk; 5π/2 + 2πk)
    const kt = kTerm(period.text);
    rows = rows.map((r) => rep(r, period.T)).sort((p, q) => p.lo - q.lo);
    for (const r of rows) {
      r.atText = snapIn(r.lo, period).text;
      r.loText = plusK(r.lo, kt, period);
      r.hiText = plusK(r.hi, kt, period);
      r.pick = r.single ? r.lo : (r.lo + r.hi) / 2;
    }
    return rows;
  }
  for (const r of rows) {
    r.loText = textOf(r.lo);
    r.hiText = textOf(r.hi);
    r.atText = r.loText;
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
  if (!lo && !hi) return tx`любое a`;
  if (!lo) return `a${hi}`;
  if (!hi) return `a ${r.loIn ? '≥' : '>'} ${r.loText}`;
  return `${lo}a${hi}`;
}
