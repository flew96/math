// Корни уравнения при одном значении параметра.
//
// Ищем на сетке x: густой на [−30; 30] и всё реже до ±10⁹; у краёв области определения сетка сгущается. Корень находится тремя способами:
//  · смена знака между соседними узлами — делим отрезок пополам (и отбрасываем полюс: там |f| не мал);
//  · узел, где |f| меньше, чем у соседей, — уточняем минимум золотым сечением: так находятся касания
//    (корень чётной кратности) и пары близких корней, проскочившие между узлами;
//  · граница области определения (√0, arcsin 1, x ≥ 0) — слева от неё функции нет, смены знака не видно.
// Каждый корень проверяется в самой точке: выколотые точки (знаменатель ноль) не считаются.

const TOUCH = 1e-12;    // |f| меньше этого (относительно величины частей) — касание
const ROUND = 1e-13;    // ошибка округления: значение другого знака больше этого — уже смена знака
const SAME = 1e-7;      // корни ближе этого — один корень
const MANY = 60;        // столько корней — уже «бесконечно много» (периодическая функция)
const PHI = (Math.sqrt(5) - 1) / 2;

/** Сетка x: шаг 1/50 на [−30; 30] (целые и простые дроби попадают точно), дальше — геометрически до ±10⁹ */
export function xGrid(lo = -Infinity, hi = Infinity) {
  const dense = [];
  for (let k = -1500; k <= 1500; k++) dense.push(k / 50);
  const tail = [];
  for (let x = 30 * 1.03; x < 1e9; x *= 1.03) tail.push(x);
  tail.push(1e9);
  const all = [...tail.map((x) => -x).reverse(), ...dense, ...tail];
  if (lo === -Infinity && hi === Infinity) return Float64Array.from(all);
  // отрезок задан числами — густая сетка по нему самому, с его концами
  const n = 3000, out = [];
  for (let k = 0; k <= n; k++) out.push(lo + (hi - lo) * k / n);
  return Float64Array.from(out);
}
export const X = xGrid();

/** Деление пополам при смене знака; null — если это не корень, а разрыв (полюс, скачок) */
function bisect(f, errNow, lo, hi, flo) {
  let fhi = NaN;
  for (let k = 0; k < 200; k++) {
    const mid = (lo + hi) / 2;
    if (mid <= lo || mid >= hi) break;
    const fm = f(mid);
    if (Number.isNaN(fm)) return null;
    if (fm === 0) return mid;
    if ((fm > 0) === (flo > 0)) { lo = mid; flo = fm; } else { hi = mid; fhi = fm; }
  }
  const r = Number.isNaN(fhi) || Math.abs(flo) <= Math.abs(fhi) ? lo : hi;
  const v = f(r);
  // у корня |f| у соседних чисел double ничтожно мал; у полюса или скачка — нет
  return Math.abs(v) <= Math.max(1e-6, 1e3 * errNow()) ? r : null;
}

/** Минимум h на [lo; hi] золотым сечением → [x, h(x)]; NaN считаем +∞ */
function golden(h, lo, hi, x0, h0) {
  const H = (x) => { const v = h(x); return Number.isNaN(v) ? Infinity : v; };
  let bx = x0, bh = h0;
  let c = hi - PHI * (hi - lo), d = lo + PHI * (hi - lo), fc = H(c), fd = H(d);
  for (let k = 0; k < 90 && hi - lo > 1e-13 * (1 + Math.abs(lo)); k++) {
    if (fc < fd) { hi = d; d = c; fd = fc; c = hi - PHI * (hi - lo); fc = H(c); }
    else { lo = c; c = d; fc = fd; d = lo + PHI * (hi - lo); fd = H(d); }
    if (fc < bh) { bh = fc; bx = c; }
    if (fd < bh) { bh = fd; bx = d; }
  }
  return [bx, bh];
}

/**
 * Значения f в узлах сетки — и ещё в точках, сгущающихся к краям области определения: у края
 * (ln x при x → 0, выколотая точка x = 1) корень может оказаться между последним узлом и краем.
 */
function sample(f, base, tolNow, magNow) {
  const n = base.length, v = new Float64Array(n), tl = new Float64Array(n), mg = new Float64Array(n);
  // переполнение (2^x при x > 1024) — как вне области: бесконечность нулём или корнем не бывает
  const F = (x) => { const y = f(x); return Number.isFinite(y) ? y : NaN; };
  for (let i = 0; i < n; i++) { v[i] = F(base[i]); tl[i] = tolNow(); mg[i] = magNow(); }
  const add = [];
  for (let i = 0; i + 1 < n; i++) {
    if (Number.isNaN(v[i]) === Number.isNaN(v[i + 1])) continue;
    const d = Number.isNaN(v[i]) ? i + 1 : i;
    let pd = base[d], pu = base[d === i ? i + 1 : i];
    for (let k = 0; k < 64; k++) {
      const m = (pd + pu) / 2;
      if (m === pd || m === pu) break;
      if (Number.isNaN(F(m))) pu = m; else pd = m;
    }
    add.push(pd);
    for (let k = 1; k <= 48; k++) add.push(pd + (base[d] - pd) * 2 ** -k);
  }
  if (!add.length) return [base, v, tl, mg];
  add.sort((p, q) => p - q);
  const xs = [], vv = [], tt = [], mm = [];
  let j = 0;
  const push = (x, y, t, m) => { if (xs.length && xs[xs.length - 1] === x) return; xs.push(x); vv.push(y); tt.push(t); mm.push(m); };
  const fresh = (x) => { const y = F(x); push(x, y, tolNow(), magNow()); };
  for (let i = 0; i < n; i++) {
    while (j < add.length && add[j] < base[i]) fresh(add[j++]);
    push(base[i], v[i], tl[i], mg[i]);
  }
  while (j < add.length) fresh(add[j++]);
  return [xs, Float64Array.from(vv), Float64Array.from(tt), Float64Array.from(mm)];
}

/**
 * Нули функции f на сетке xs.
 * f(x) — значение или NaN вне области; tolNow() — допуск «это ноль» для последней вычисленной точки;
 * errNow() — допуск на ошибку округления там же: им отличаем корень при смене знака от полюса.
 * extra — дополнительные точки-кандидаты (границы области), check(x) — проверка корня в самой точке.
 * → { roots, inf: [[x1, x2]…] — отрезки, где f ≡ 0, near — насколько близко к нулю подходят «почти касания» }
 */
export function zerosOf(f, base, { tolNow = () => TOUCH, errNow = tolNow, magNow = () => 1, extra = [], check = null } = {}) {
  const [xs, v, , mg] = sample(f, base, tolNow, magNow);
  const n = xs.length;
  const cand = [], inf = [];
  let near = Infinity;
  // «тождественный ноль»: разность частей мала по сравнению с самими частями, а не просто мала
  // (у 2^x при x → −∞ обе части малы, но это не тождество)
  const zero = (i) => !Number.isNaN(v[i]) && Math.abs(v[i]) <= 1e-12 * mg[i] && Number.isFinite(mg[i]);

  // хвост, где функция стала нулём из-за исчезновения порядка (2^x при x < −1075), — не корни
  for (let i = 0; i < n && xs[i] < -30 && (v[i] === 0 || Number.isNaN(v[i])); i++) v[i] = NaN;
  for (let i = n - 1; i >= 0 && xs[i] > 30 && (v[i] === 0 || Number.isNaN(v[i])); i--) v[i] = NaN;

  // отрезки сплошных нулей: три узла подряд и больше; одиночный ноль — только точный
  const inRun = new Uint8Array(n);
  for (let i = 0; i < n;) {
    if (!zero(i)) { i++; continue; }
    let j = i;
    while (j + 1 < n && zero(j + 1)) j++;
    // у края области узлы сгущаются — сплошным нулём считаем только заметный отрезок
    if (j - i >= 2 && xs[j] - xs[i] > 1e-3 * (1 + Math.abs(xs[i]))) { inf.push([xs[i], xs[j]]); inRun.fill(1, i, j + 1); }
    i = j + 1;
  }

  for (let i = 0; i + 1 < n; i++) {
    const p = v[i], q = v[i + 1];
    if (Number.isNaN(p) || Number.isNaN(q) || p === 0 || q === 0 || inRun[i] || inRun[i + 1]) continue;
    if ((p > 0) !== (q > 0)) {
      const r = bisect(f, errNow, xs[i], xs[i + 1], p);
      if (r !== null) cand.push(r);
    }
  }

  for (let i = 0; i < n; i++) {
    if (v[i] !== 0 || inRun[i]) continue;
    cand.push(xs[i]);
    // рядом с точным нулём может прятаться ещё корень: (x − 0,99)(x − 1) в узлах 0,98 и 1
    for (const j of [i - 1, i + 1]) {
      if (j < 0 || j >= n || Number.isNaN(v[j]) || v[j] === 0) continue;
      const s = v[j] > 0 ? 1 : -1, lo = Math.min(xs[i], xs[j]), hi = Math.max(xs[i], xs[j]);
      const [xm, hm] = golden((x) => s * f(x), lo, hi, xs[j], s * v[j]);
      f(xm);
      if (hm < -ROUND * tolNow() / TOUCH) {
        const r = bisect(f, errNow, Math.min(xs[j], xm), Math.max(xs[j], xm), xs[j] < xm ? v[j] : f(xm));
        if (r !== null) cand.push(r);
      }
    }
  }

  // локальные минимумы |f|: касание, пара близких корней или «почти касание»
  for (let i = 1; i + 1 < n; i++) {
    const p = v[i - 1], q = v[i], r = v[i + 1];
    if (Number.isNaN(p) || Number.isNaN(q) || Number.isNaN(r) || q === 0 || inRun[i]) continue;
    const s = q > 0 ? 1 : -1;
    if (s * p <= 0 || s * r <= 0) continue; // рядом смена знака — уже нашли
    if (!(s * q <= s * p && s * q <= s * r) || (p === q && q === r)) continue;
    const h = (x) => s * f(x);
    const [xm, hm] = golden(h, xs[i - 1], xs[i + 1], xs[i], s * q);
    f(xm);
    const tol = tolNow();
    // минимум другого знака — два корня (если они ближе SAME, ниже склеятся в один); почти ноль — касание
    if (hm < -ROUND * tol / TOUCH) {
      const r1 = bisect(f, errNow, xs[i - 1], xm, p), r2 = bisect(f, errNow, xm, xs[i + 1], f(xm));
      if (r1 !== null) cand.push(r1);
      if (r2 !== null) cand.push(r2);
    } else if (hm <= tol) cand.push(xm);
    else near = Math.min(near, hm / (tol / TOUCH));
  }

  // пара корней в клетке рядом с другим корнем — три корня в одной клетке: (a − x)(a − x²) = 0 при
  // малых a. Знак на концах клетки один, но рядом смена знака — ищем минимум внутри клетки
  let changes = 0;
  for (let i = 0; i + 1 < n; i++) if (!Number.isNaN(v[i]) && !Number.isNaN(v[i + 1]) && v[i] * v[i + 1] < 0) changes++;
  const flips = (i) => i >= 0 && i + 1 < n && !Number.isNaN(v[i]) && !Number.isNaN(v[i + 1]) && v[i] * v[i + 1] < 0;
  for (let i = 0; i + 1 < n && changes <= MANY; i++) {
    const p = v[i], q = v[i + 1];
    if (Number.isNaN(p) || Number.isNaN(q) || p * q <= 0 || inRun[i] || inRun[i + 1]) continue;
    if (!flips(i - 1) && !flips(i + 1)) continue;
    const s = p > 0 ? 1 : -1, lo = xs[i], hi = xs[i + 1];
    const [xm, hm] = golden((x) => s * f(x), lo, hi, s * p < s * q ? lo : hi, Math.min(s * p, s * q));
    f(xm);
    if (hm < -ROUND * tolNow() / TOUCH) {
      const r1 = bisect(f, errNow, lo, xm, p), r2 = bisect(f, errNow, xm, hi, f(xm));
      if (r1 !== null) cand.push(r1);
      if (r2 !== null) cand.push(r2);
    } else if (hm <= tolNow() && xm > lo && xm < hi) cand.push(xm);
  }

  const atEdge = new Set();
  for (const x of extra) {
    const y = f(x);
    if (!Number.isNaN(y) && Math.abs(y) <= tolNow()) { cand.push(x); atEdge.add(x); }
  }

  cand.sort((p, q) => p - q);
  const roots = [];
  for (const x of cand) {
    if (inf.some(([p, q]) => x >= p - SAME && x <= q + SAME)) continue;
    if (check && !check(x)) continue;
    const last = roots[roots.length - 1];
    // ближе SAME — обычно тот же корень, найденный дважды; но если между ними функция отходит
    // от нуля больше, чем у касания, — это два корня (у излома |x − a| пара сходится как ε²).
    // У границы области (√ у края растёт круто) так не проверяем
    if (last !== undefined && Math.abs(x - last) <= SAME * (1 + Math.abs(x))
      && (atEdge.has(x) || atEdge.has(last) || !(Math.abs(f((x + last) / 2)) > tolNow()))) continue;
    roots.push(x);
  }
  return { roots, inf, near };
}

/**
 * Разность частей уравнения при данном a: g(x) = L − R там, где выполнены ограничения, иначе NaN.
 * t — допуск на границе области (0 — строго). После вызова g.scale — величина частей для допуска,
 * g.err — величина слагаемых: от неё ошибка округления, с ней проверяем, корень ли это.
 */
export function gAt(P, a, t = 0) {
  const g = (x) => {
    if (!P.ok(x, a, t)) { g.scale = 1; g.mag = 0; g.err = 1; return NaN; }
    const l = P.L(x, a, t), r = P.R(x, a, t);
    g.mag = Math.abs(l) + Math.abs(r);
    g.scale = 1 + g.mag;
    // у корня l − r почти ноль, но ошибка округления — от величины слагаемых, а не от l и r
    const m = P.M ? P.M(x, a, t) : NaN;
    g.err = Number.isFinite(m) && m > g.mag ? 1 + m : g.scale;
    return l - r;
  };
  g.scale = 1; g.mag = 0; g.err = 1;
  return g;
}

/** Нули выражений-границ и «краёв» области при данном a — точки, где что-то происходит */
function specialPoints(fns, a, xs) {
  const out = [];
  for (const b of fns) {
    const z = zerosOf((x) => b(x, a), xs, { magNow: () => 1e-3 });
    out.push(...z.roots);
    for (const [p, q] of z.inf) out.push(p, q);
  }
  return out;
}

/**
 * Все корни при данном a.
 * → { a, count (Infinity — бесконечно много), roots, inf, many, near }
 */
export function solveAt(P, a, xs = X, touch = TOUCH) {
  const g = gAt(P, a, 0), gt = gAt(P, a, 1e-9);
  const tolNow = () => touch * g.scale, errNow = () => TOUCH * g.err, magNow = () => g.mag;
  const extra = specialPoints(P.bounds, a, xs);
  const check = (x) => {
    const y = gt(x);
    return !Number.isNaN(y) && Math.abs(y) <= Math.max(1e-6, 1e3 * TOUCH * gt.err);
  };
  const z = zerosOf(g, xs, { tolNow, errNow, magNow, extra, check });
  const many = z.roots.length > MANY;
  return { a, count: z.inf.length || many ? Infinity : z.roots.length, roots: z.roots, inf: z.inf, many, near: z.near, extra };
}

/**
 * «Близость к событию» при данном a: насколько близко два корня друг к другу, корень к краю области
 * или минимум |f| к нулю. Когда это число обращается в ноль, число корней может меняться в одной точке,
 * не меняясь по сторонам от неё, — такие a ищем отдельно.
 */
export function closeness(P, s, xs = X) {
  let c = s.near;
  const r = s.roots;
  for (let i = 1; i < r.length; i++) c = Math.min(c, (r[i] - r[i - 1]) / (1 + Math.abs(r[i])));
  // корень уходит на бесконечность: (a − √3)x = 1
  for (const x of r) c = Math.min(c, 1 / (1 + Math.abs(x)));
  if (r.length) {
    const sp = [...s.extra, ...specialPoints(P.edges, s.a, xs)];
    // корень, который всё время стоит на границе (x = −2 у √(x+2)·…), событием не считается
    for (const p of sp) for (const x of r) { const d = Math.abs(x - p); if (d > 1e-12) c = Math.min(c, d / (1 + Math.abs(x))); }
  }
  return c;
}
