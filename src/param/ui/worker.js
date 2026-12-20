// Тяжёлый счёт в фоне: разбор по всем a (sweep), точки кривой «корень при данном a» на плоскости (x; a)
// и линии системы на плоскости (x; y). Функции через postMessage не передать — задачу компилируем здесь же из текста.
import { compileAny, curveDots } from '../system.js';
import { sweep } from '../sweep.js';
import { planeDots } from '../plane.js';

const cache = { key: null, P: null };
function problem(eq, cons) {
  const key = eq + '\u0000' + cons;
  if (cache.key !== key) { cache.key = key; cache.P = compileAny(eq, cons); }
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
    } else if (kind === 'curves') {
      const dots = curveDots(P, e.data.a, e.data.box, true);
      self.postMessage({ id, kind, result: { dots, box: e.data.box, a: e.data.a } }, dots.map((d) => d.buffer));
    }
  } catch (err) {
    self.postMessage({ id, kind, error: err.message });
  }
};
