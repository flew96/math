// Тяжёлый счёт в фоне: разбор по всем a (sweep) и точки кривой «корень при данном a» на плоскости (x; a).
// Функции через postMessage не передать — уравнение компилируем здесь же из текста.
import { compileProblem } from '../expr.js';
import { sweep } from '../sweep.js';
import { planeDots } from '../plane.js';

const cache = { key: null, P: null };
function problem(eq, cons) {
  const key = eq + '\u0000' + cons;
  if (cache.key !== key) { cache.key = key; cache.P = compileProblem(eq, cons); }
  return cache.P;
}

self.onmessage = (e) => {
  const { id, kind, eq, cons } = e.data;
  try {
    const P = problem(eq, cons);
    if (kind === 'sweep') {
      const r = sweep(P, { onProgress: (p) => self.postMessage({ id, kind: 'progress', p }) });
      self.postMessage({ id, kind, result: r });
    } else if (kind === 'plane') {
      const dots = planeDots(P, e.data.box);
      self.postMessage({ id, kind, result: { dots, box: e.data.box } }, [dots.buffer]);
    }
  } catch (err) {
    self.postMessage({ id, kind, error: err.message });
  }
};
