// Счёт в фоне (worker.js): две «полосы» — разбор по a и точки плоскости (x; a), чтобы долгий разбор
// не задерживал перерисовку плоскости при сдвиге. Если модульный Worker недоступен — считаем на странице.
import { compileProblem } from '../expr.js';
import { sweep } from '../sweep.js';
import { planeDots } from '../plane.js';

function direct(msg) {
  const P = compileProblem(msg.eq, msg.cons);
  return msg.kind === 'sweep' ? sweep(P) : { dots: planeDots(P, msg.box), box: msg.box };
}

/**
 * restart: новый запрос прерывает идущий (разбор нового уравнения);
 * иначе идущий доводится до конца, а из ожидающих остаётся только последний (сдвиг плоскости).
 * request(msg, onProgress) → Promise: результат, null — если запрос устарел; при ошибке — reject.
 */
function lane(restart) {
  let worker = null, broken = false, seq = 0, current = null, queued = null;

  function start() {
    try { worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); } catch { broken = true; return; }
    worker.onmessage = (e) => {
      const d = e.data;
      if (!current || d.id !== current.id) return;
      if (d.kind === 'progress') { current.onProgress?.(d.p); return; }
      const job = current;
      current = null;
      if (d.error) job.fail(new Error(d.error)); else job.ok(d.result);
      if (queued) { const q = queued; queued = null; send(q); }
    };
    worker.onerror = (e) => {
      e.preventDefault?.();
      broken = true; worker?.terminate(); worker = null;
      for (const job of [current, queued]) if (job) run(job);
      current = queued = null;
    };
  }
  function run(job) { setTimeout(() => { try { job.ok(direct(job.msg)); } catch (err) { job.fail(err); } }); }
  function send(job) {
    if (broken) return run(job);
    if (!worker) start();
    if (broken) return run(job);
    current = job;
    worker.postMessage({ ...job.msg, id: job.id });
  }

  return (msg, onProgress) => new Promise((ok, fail) => {
    const job = { id: ++seq, msg, ok, fail, onProgress };
    if (!current) return send(job);
    if (restart) {
      current.ok(null);
      worker?.terminate(); worker = null; current = null;
      return send(job);
    }
    queued?.ok(null);
    queued = job;
  });
}

export const sweepInBackground = lane(true);
export const planeInBackground = lane(false);
