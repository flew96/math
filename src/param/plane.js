// Множество {(x; a) : уравнение верно} — «график» уравнения на плоскости (x; a) для графического метода.
// Горизонтальная прямая a = const пересекает его ровно в корнях уравнения при этом a.
import { solveAt } from './roots.js';

/** Та же задача, где x и a поменялись ролями: корни по a при данном x */
const swapped = (P) => ({
  ...P,
  L: (u, v, t) => P.L(v, u, t), R: (u, v, t) => P.R(v, u, t), ok: (u, v, t) => P.ok(v, u, t),
  M: P.M && ((u, v, t) => P.M(v, u, t)),
  bounds: P.bounds.map((b) => (u, v) => b(v, u)), edges: P.edges.map((b) => (u, v) => b(v, u)),
});

const uniform = (lo, hi, n) => { const g = new Float64Array(n + 1); for (let k = 0; k <= n; k++) g[k] = lo + (hi - lo) * k / n; return g; };

/**
 * Точки множества {(x; a) : уравнение верно} в окне: корни по x для строк и корни по a для столбцов.
 * Вместе они дают сплошную кривую и там, где она идёт почти горизонтально, и почти вертикально.
 */
export function planeDots(P, { x0, x1, a0, a1, cols, rows }) {
  const out = [];
  const xs = uniform(x0, x1, Math.max(200, cols * 2)), as = uniform(a0, a1, Math.max(200, rows * 2));
  for (let j = 0; j <= rows; j++) {
    const a = a0 + (a1 - a0) * j / rows, s = solveAt(P, a, xs);
    for (const x of s.roots) out.push(x, a);
    for (const [p, q] of s.inf) for (let k = 0; k <= 40; k++) out.push(p + (q - p) * k / 40, a);
  }
  const Q = swapped(P);
  for (let i = 0; i <= cols; i++) {
    const x = x0 + (x1 - x0) * i / cols, s = solveAt(Q, x, as);
    for (const a of s.roots) out.push(x, a);
    for (const [p, q] of s.inf) for (let k = 0; k <= 40; k++) out.push(x, p + (q - p) * k / 40);
  }
  return Float32Array.from(out);
}

