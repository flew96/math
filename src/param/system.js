// Системы двух уравнений с неизвестными x, y и параметром a.
//
// Решаем как в школе: одно уравнение «разрешаем» относительно одной неизвестной и подставляем в другое.
//  · y = 1 − |x − a|, x + y = a                      — y выражается одной формулой;
//  · x² + y² = 4, (x − a)² + (y − 1)² = 9, (y − x)(y − x²) = 0 — квадратное по y: y = (−B ± √D) / 2A;
//  · |y| + x² − 2x = 0, |x| + |y| = a                 — y только под модулем: |y| = u ≥ 0, y = ±u.
// Если удобнее выразить x — меняем x и y ролями. Каждая «ветвь» даёт уравнение с одной неизвестной,
// его решает roots.js со всеми касаниями, границами и выколотыми точками. Решения системы — точки
// (x; y) всех ветвей без повторов (ветви y = +√D и y = −√D сходятся там, где D = 0).

import { tx } from '../i18n.js';
import { parseLines, parseConstraints, compileAst, compileExpr, uses, aPeriod, ExprError } from './expr.js';
import { solveAt, closeness, X } from './roots.js';
import { planeDots } from './plane.js';

const MANY = 60;
const num = (v) => ({ k: 'num', v });
const neg = (a) => ({ k: 'neg', a });
const isConst = (n) => !uses(n, 'x') && !uses(n, 'y') && !uses(n, 'a') && !uses(n, 'u');
const valueOf = (n) => compileExpr(n)(0, 0, 0, 0);

/** Заменить переменную v выражением e */
function subst(n, v, e) {
  if (!n || typeof n !== 'object') return n;
  if (n.k === 'var') return n.v === v ? e : n;
  const out = { ...n };
  if (n.a) out.a = subst(n.a, v, e);
  if (n.b) out.b = subst(n.b, v, e);
  if (n.args) out.args = n.args.map((m) => subst(m, v, e));
  return out;
}
const swapXY = (n) => subst(subst(subst(n, 'x', { k: 'var', v: '\u0000' }), 'y', { k: 'var', v: 'x' }), '\u0000', { k: 'var', v: 'y' });

// ─────────────────────────── многочлен по одной переменной ───────────────────────────
// Коэффициенты — узлы формул (null — ноль). Степень не выше 4 по ходу и не выше 2 в итоге.

function padd(p, q, sign = 1) {
  const out = [];
  for (let i = 0; i < Math.max(p.length, q.length); i++) {
    const a = p[i] || null, b = q[i] ? (sign < 0 ? neg(q[i]) : q[i]) : null;
    out.push(a && b ? { k: '+', a, b } : a || b);
  }
  return out;
}
function pmul(p, q) {
  if (p.length + q.length - 2 > 4) return null;
  const out = Array(p.length + q.length - 1).fill(null);
  for (let i = 0; i < p.length; i++) {
    for (let j = 0; j < q.length; j++) {
      if (!p[i] || !q[j]) continue;
      const t = { k: '*', a: p[i], b: q[j] };
      out[i + j] = out[i + j] ? { k: '+', a: out[i + j], b: t } : t;
    }
  }
  return out;
}
function poly(n, v) {
  if (!uses(n, v)) return [n];
  switch (n.k) {
    case 'var': return [null, num(1)];
    case 'neg': { const p = poly(n.a, v); return p && p.map((c) => c && neg(c)); }
    case '+': case '-': {
      const p = poly(n.a, v), q = poly(n.b, v);
      return p && q && padd(p, q, n.k === '-' ? -1 : 1);
    }
    case '*': { const p = poly(n.a, v), q = poly(n.b, v); return p && q && pmul(p, q); }
    case '/': {
      if (uses(n.b, v)) return null;
      const p = poly(n.a, v);
      return p && p.map((c) => c && { k: '/', a: c, b: n.b });
    }
    case '^': {
      if (n.b.k !== 'num' || !Number.isInteger(n.b.v) || n.b.v < 0 || n.b.v > 4) return null;
      const p = poly(n.a, v);
      if (!p) return null;
      let r = [num(1)];
      for (let k = 0; k < n.b.v && r; k++) r = pmul(r, p);
      return r;
    }
    default: return null;
  }
}

/** Корни многочлена по переменной: [выражение…]; null — если степень не 1–2 или старший коэффициент не число */
function solvePoly(p) {
  const c = p.map((n) => (n && isConst(n) && Math.abs(valueOf(n)) < 1e-12 ? null : n));
  let deg = c.length - 1;
  while (deg > 0 && !c[deg]) deg--;
  if (deg < 1 || deg > 2 || !isConst(c[deg])) return null;
  const C = c[0] || num(0);
  if (deg === 1) return [neg({ k: '/', a: C, b: c[1] })];
  const A = c[2], B = c[1] || num(0);
  const D = { k: '-', a: { k: '*', a: B, b: B }, b: { k: '*', a: num(4), b: { k: '*', a: A, b: C } } };
  const root = (s) => ({ k: '/', a: { k: s, a: neg(B), b: { k: 'fn', f: 'sqrt', args: [D] } }, b: { k: '*', a: num(2), b: A } });
  return [root('-'), root('+')];
}

/** Все вхождения v — ровно |v|? Тогда заменить их на u */
function absOnly(n, v) {
  let ok = true;
  const walk = (m) => {
    if (!m || typeof m !== 'object' || !ok) return m;
    const isAbs = (m.k === 'abs' && m.a.k === 'var' && m.a.v === v) || (m.k === 'fn' && m.f === 'abs' && m.args[0].k === 'var' && m.args[0].v === v);
    if (isAbs) return { k: 'var', v: 'u' };
    if (m.k === 'var' && m.v === v) { ok = false; return m; }
    const out = { ...m };
    if (m.a) out.a = walk(m.a);
    if (m.b) out.b = walk(m.b);
    if (m.args) out.args = m.args.map(walk);
    return out;
  };
  const r = walk(n);
  return ok ? r : null;
}

/**
 * Ветви y = φ(x, a) уравнения F = 0 (F — «левая минус правая»): [{ phi, cond: [условия] }] или null.
 */
function branchesOf(F) {
  if (!uses(F, 'y')) return null;
  const p = poly(F, 'y'), direct = p && solvePoly(p);
  if (direct) return direct.map((phi) => ({ phi, cond: [] }));
  const G = absOnly(F, 'y'), q = G && poly(G, 'u'), us = q && solvePoly(q);
  if (!us) return null;
  return us.flatMap((u) => {
    const cond = [{ a: u, op: '>=', b: num(0) }];
    return [{ phi: u, cond }, { phi: neg(u), cond }];
  });
}

// ─────────────────────────── сборка задачи ───────────────────────────

/**
 * Поле уравнения (строки) и поле условий → задача. Одно уравнение — как раньше (compileAst);
 * два уравнения с x и y — система: { system: true, branches, curves, ok, … }.
 */
export function compileAny(eqSrc, consSrc = '') {
  const lines = parseLines(eqSrc);
  const eqs = lines.filter((l) => l.kind === 'eq').map((l) => l.eq);
  const lineCons = lines.filter((l) => l.kind === 'cons').flatMap((l) => l.cons);
  const fieldCons = consSrc.trim() ? parseConstraints(consSrc) : [];
  const cons = [...lineCons, ...fieldCons];
  if (!eqs.length) throw new ExprError(tx`Впишите уравнение, например |x² − 4x| = a`, 0);
  const hasY = eqs.some((e) => uses(e.left, 'y') || uses(e.right, 'y')) || cons.some((c) => uses(c.a, 'y') || uses(c.b, 'y'));
  let P;
  if (eqs.length === 1) P = compileAst(eqs[0], cons);
  else if (eqs.length > 2) throw new ExprError(tx`Пока решаются системы из двух уравнений (неравенства можно добавлять сколько угодно)`, 0);
  else if (!hasY) throw new ExprError(tx`В системе нужны две неизвестные — x и y. Если неизвестная одна, второе условие впишите неравенством`, 0);
  else P = compileSystem(eqs, cons);
  P.lines = lines;
  P.fieldCons = fieldCons;
  // плоскость (x; a) одного уравнения — те же линии, где роль y играет a
  if (!P.system) P.planeForm = curveForm({ left: subst(eqs[0].left, 'a', { k: 'var', v: 'y' }), right: subst(eqs[0].right, 'a', { k: 'var', v: 'y' }) });
  return P;
}

/**
 * Как рисовать линию уравнения с x и y: { kind: 'y', fns } — графики y = f(x, a);
 * { kind: 'x', fns } — x = f(y, a); { kind: 'implicit' } — ни так, ни так: рисуем по точкам (planeDots).
 * Так линия рисуется сплошной и сразу при новом a, без счёта в фоне.
 */
export function curveForm(eq) {
  const F = { k: '-', a: eq.left, b: eq.right };
  const make = (br) => br.map((b) => {
    const phi = compileExpr(b.phi), conds = b.cond.map((c) => compileExpr({ k: '-', a: c.a, b: c.b }));
    return (t, a) => {
      for (const c of conds) if (!(c(t, a, 0) >= -1e-12)) return NaN;
      return phi(t, a, 0);
    };
  });
  let br = branchesOf(F);
  if (br) return { kind: 'y', fns: make(br) };
  br = branchesOf(swapXY(F));
  if (br) return { kind: 'x', fns: make(br) };
  return { kind: 'implicit', fns: [] };
}

export function compileSystem(eqs, cons) {
  const F = eqs.map((e) => ({ k: '-', a: e.left, b: e.right }));
  // какое уравнение и относительно какой неизвестной разрешать: меньше ветвей — лучше, y — раньше x
  let best = null;
  for (const v of ['y', 'x']) {
    for (const i of [0, 1]) {
      const br = branchesOf(v === 'y' ? F[i] : swapXY(F[i]));
      if (br && (!best || br.length < best.br.length)) best = { v, i, br };
    }
  }
  if (!best) {
    throw new ExprError(tx`Не получается выразить y или x ни из одного уравнения. Нужно, чтобы одно из них было не выше второй степени по y (или по x) с числом при старшей степени: y = …, x + y = a, x² + y² = …, |y| = …`, 0);
  }
  const swap = best.v === 'x';
  const S = swap ? swapXY : (n) => n;
  const other = eqs[1 - best.i];
  const G = { left: S(other.left), right: S(other.right) };
  const C = cons.map((c) => ({ a: S(c.a), op: c.op, b: S(c.b) }));
  const branches = best.br.map((b) => {
    const sub = (n) => subst(n, 'y', b.phi);
    const extra = uses(G.left, 'y') || uses(G.right, 'y') ? [] : [{ a: b.phi, op: 'def' }];
    const P = compileAst({ left: sub(G.left), right: sub(G.right) }, [...C.map((c) => ({ a: sub(c.a), op: c.op, b: sub(c.b) })), ...b.cond, ...extra]);
    return { P, phi: compileExpr(b.phi) };
  });
  const curves = eqs.map((e) => compileAst(e, [], { allowY: true }));
  const all = compileAst({ left: num(0), right: num(0) }, cons, { allowY: true });
  const usesA = eqs.some((e) => uses(e.left, 'a') || uses(e.right, 'a')) || cons.some((c) => uses(c.a, 'a') || uses(c.b, 'a'));
  return {
    system: true, eqs, cons, swap, branches, curves, forms: eqs.map(curveForm),
    ok: all.ok,
    usesA, usesX: true,
    periodic: branches.some((b) => b.P.periodic),
    period: aPeriod([...eqs.flatMap((e) => [e.left, e.right]), ...cons.flatMap((c) => [c.a, c.b])]),
    solvedFor: { eq: best.i, v: best.v, count: best.br.length },
  };
}

// ─────────────────────────── решения при данном a ───────────────────────────

const SAME_X = 1e-7, SAME_Y = 1e-6;

/**
 * Решения системы при данном a.
 * → { a, count, pts: [[x, y]…], inf, many, near, subs } ; subs — ответы ветвей (для «близости к событию»)
 */
export function solveSystemAt(S, a, xs = X, touch) {
  const subs = [], raw = [];
  let near = Infinity, inf = false, many = false;
  S.branches.forEach((b, k) => {
    const s = solveAt(b.P, a, xs, touch);
    subs.push(s);
    near = Math.min(near, s.near);
    if (s.inf.length) inf = true;
    if (s.many) many = true;
    for (const t of s.roots) {
      const u = b.phi(t, a, 1e-9);
      if (Number.isFinite(u)) raw.push(S.swap ? [u, t, k] : [t, u, k]);
    }
  });
  raw.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const pts = [];
  for (const p of raw) {
    const dup = pts.some((q) => q[2] !== p[2] && Math.abs(p[0] - q[0]) <= SAME_X * (1 + Math.abs(p[0])) && Math.abs(p[1] - q[1]) <= SAME_Y * (1 + Math.abs(p[1])));
    if (!dup) pts.push(p);
  }
  pts.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  many ||= pts.length > MANY;
  return { a, count: inf || many ? Infinity : pts.length, pts, roots: [], inf: inf ? [[NaN, NaN]] : [], many, near, subs };
}

/** «Близость к событию» для системы: ближайшая из ветвей и сближение решений разных ветвей */
export function systemCloseness(S, s, xs = X) {
  let c = s.near;
  S.branches.forEach((b, k) => {
    if (Number.isFinite(s.subs[k].count)) c = Math.min(c, closeness(b.P, s.subs[k], xs));
  });
  const p = s.pts;
  for (let i = 0; i < p.length; i++) {
    for (let j = i + 1; j < p.length; j++) {
      if (p[i][2] === p[j][2]) continue;
      const d = Math.hypot(p[i][0] - p[j][0], p[i][1] - p[j][1]) / (1 + Math.abs(p[i][0]) + Math.abs(p[i][1]));
      if (d > 1e-9) c = Math.min(c, d);
    }
  }
  return c;
}

/** Одна функция для уравнения и для системы */
export const solveAny = (P, a, xs = X, touch) => (P.system ? solveSystemAt(P, a, xs, touch) : solveAt(P, a, xs, touch));
export const closeAny = (P, s, xs = X) => (P.system ? systemCloseness(P, s, xs) : closeness(P, s, xs));

// ─────────────────────────── линии на плоскости (x; y) ───────────────────────────

/** Уравнение с x и y при данном a как «уравнение с x и параметром y» — для planeDots */
function asPlane(C, a) {
  return {
    ...C,
    L: (x, y, t) => C.L(x, a, t, y), R: (x, y, t) => C.R(x, a, t, y), ok: () => true,
    M: C.M && ((x, y, t) => C.M(x, a, t, y)),
    bounds: C.bounds.map((b) => (x, y) => b(x, a, y)), edges: C.edges.map((b) => (x, y) => b(x, a, y)),
  };
}

/**
 * Точки линий системы в окне { x0, x1, y0, y1, cols, rows } при данном a → [Float32Array (x, y, x, y…) по уравнениям].
 * only — только линии, которые не нарисовать графиком функции (для фона); иначе — все (для «вписать»).
 */
export function curveDots(S, a, box, only = false) {
  const b = { x0: box.x0, x1: box.x1, a0: box.y0, a1: box.y1, cols: box.cols, rows: box.rows };
  return S.curves.map((C, i) => (only && S.forms[i].kind !== 'implicit' ? new Float32Array(0) : planeDots(asPlane(C, a), b)));
}
