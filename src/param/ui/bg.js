// Счёт в фоне (worker.js): две «полосы» — разбор по a и точки плоскости (x; a) или линии системы, чтобы
// долгий разбор не задерживал перерисовку чертежа при сдвиге. Если модульный Worker недоступен — считаем на странице.
import { compileAny, curveDots } from '../system.js';
import { sweep } from '../sweep.js';
import { planeDots } from '../plane.js';
import { lang } from '../../i18n.js';

function direct(msg) {
  const P = compileAny(msg.eq, msg.cons);
  if (msg.kind === 'sweep') return sweep(P);
  if (msg.kind === 'curves') return { dots: curveDots(P, msg.a, msg.box, true), box: msg.box, a: msg.a };
  return { dots: planeDots(P, msg.box), box: msg.box };
}

/**
 * restart: новый запрос прерывает идущий (разбор нового уравнения);
 * иначе идущий доводится до конца, а из ожидающих остаётся только последний (сдвиг плоскости).
 * request(msg, onProgress) → Promise: результат, null — если запрос устарел; при ошибке — reject.
 */
function lane(restart) {
  let worker = null, broken = false, seq = 0, current = null, queued = null;

  function start() {
    try { worker = new Worker(new URL(lang === 'ru' ? './worker.js' : './worker.en.js', import.meta.url), { type: 'module' }); } catch { broken = true; return; }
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
