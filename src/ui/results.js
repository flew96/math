// Правая панель: карточки построений с ответами, шаги метода следов, натуральная величина сечения
import { fmtVal, unitStr } from '../math/num.js';
import { toFloat } from '../math/vec.js';
import { withDependents } from '../geom/construct.js';
import { ANGLE_STEP } from '../geom/round.js';
import { buildTrace } from '../geom/trace.js';
import { explain } from '../geom/explain.js';
import { $, app, ui, view, refresh, toolsNow, commit } from './store.js';
import { COLORS } from './scene.js';
import { parseNames } from '../geom/solids.js';
import { fitBtn, fitForm, depMark } from './conditions.js';
import { toast } from './notify.js';
import { esc, dot as dotF, morph } from './util.js';
import { icon, legend, legendShape } from './icons.js';
import { tx } from '../i18n.js';

// Шаги построения методом следов считаем лениво и помним до следующего пересчёта
export const traces = new Map();
/** Шаги построения сечения методом следов (или null, если они неприменимы) */
export function traceOf(id) {
  if (traces.has(id)) return traces.get(id);
  const it = app.state.items.find((x) => x.id === id), sec = app.ctx.results.get(id)?.section;
  let tr = null;
  if (it && it.kind === 'section' && sec && !sec.onFace) { try { tr = buildTrace(app.solid, sec, app.ctx.used); } catch { tr = null; } }
  traces.set(id, tr);
  return tr;
}

// ─────────────────────────────── результаты ───────────────────────────────

function unfoldSvg(sec) {
  // натуральная величина: ортонормированный базис в плоскости сечения
  const P = sec.pts.map(toFloat), n = toFloat(sec.n);
  const nl = Math.hypot(...n), un = n.map((x) => x / nl);
  const d0 = P[1].map((x, i) => x - P[0][i]), l0 = Math.hypot(...d0), e1 = d0.map((x) => x / l0);
  const e2 = [un[1] * e1[2] - un[2] * e1[1], un[2] * e1[0] - un[0] * e1[2], un[0] * e1[1] - un[1] * e1[0]];
  let q = P.map((p) => { const w = p.map((x, i) => x - P[0][i]); return [dotF(w, e1), dotF(w, e2)]; });
  const xs = q.map((p) => p[0]), ys = q.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const W = 300, H = 210, pad = 44;
  const k = Math.min((W - 2 * pad) / (maxX - minX), (H - 2 * pad) / (maxY - minY));
  const ox = (W - (maxX - minX) * k) / 2, oy = (H - (maxY - minY) * k) / 2;
  q = q.map(([x, y]) => [ox + (x - minX) * k, H - oy - (y - minY) * k]);
  const cx = q.reduce((s, p) => s + p[0], 0) / q.length, cy = q.reduce((s, p) => s + p[1], 0) / q.length;
  const out = (p, dist) => { const dx = p[0] - cx, dy = p[1] - cy, l = Math.hypot(dx, dy) || 1; return [p[0] + (dx / l) * dist, p[1] + (dy / l) * dist]; };
  let s = `<polygon points="${q.map((p) => p.map((x) => x.toFixed(1)).join(',')).join(' ')}"/>`;
  q.forEach((p, i) => {
    const a = out(p, 13), nx = q[(i + 1) % q.length], m = out([(p[0] + nx[0]) / 2, (p[1] + nx[1]) / 2], 14);
    s += `<text class="v" x="${a[0].toFixed(1)}" y="${a[1].toFixed(1)}">${esc(sec.names[i])}</text>`;
    s += `<text class="s" x="${m[0].toFixed(1)}" y="${m[1].toFixed(1)}">${esc(fmtVal(sec.sides[i], unitStr(app.solid.unit, 1)))}</text>`;
  });
  return `<figure class="unfold"><svg viewBox="0 0 ${W} ${H}">${s}</svg><figcaption>${tx`Сечение в натуральную величину; подписаны длины сторон`}</figcaption></figure>`;
}

const CUT_LABEL = [tx`Отсечь часть фигуры`, tx`Отсечь другую часть`, tx`Вернуть целую фигуру`];

function sectionExtras(it, r) {
  let body = '<div class="actions">';
  const tr = traceOf(it.id), stepping = ui.steps?.id === it.id;
  if (tr) body += `<button data-act="steps"${stepping ? ' class="on"' : ''} aria-pressed="${stepping}">${icon('steps')}${stepping ? tx`Закрыть построение` : tx`Построить по шагам`}</button>`;
  body += `<button data-act="unfold"${ui.unfolded.has(it.id) ? ' class="on"' : ''} aria-pressed="${ui.unfolded.has(it.id)}">${icon('scan')}${ui.unfolded.has(it.id) ? tx`Свернуть` : tx`Натуральная величина`}</button><button data-act="look">${icon('rotate')}${tx`Смотреть перпендикулярно`}</button>`;
  if (!r.section.onFace && !app.solid.round) body += `<button data-act="cut"${it.cut ? ' class="on"' : ''}>${icon('scissors')}${CUT_LABEL[it.cut || 0]}</button>`;
  body += '</div>';
  if (stepping) {
    const k = ui.steps.k;
    body = `<div class="steps"><div class="stepbar"><button data-act="prev"${k === 0 ? ' disabled' : ''} class="ib" aria-label="${tx`Предыдущий шаг`}">${icon('left')}</button><span>${tx`Шаг ${k + 1} из ${tr.length}`}</span><button data-act="next"${k === tr.length - 1 ? ' disabled' : ''} class="ib" aria-label="${tx`Следующий шаг`}">${icon('right')}</button></div><p>${esc(tr[k].text)}</p></div>` + body;
  }
  if (ui.unfolded.has(it.id)) body += unfoldSvg(r.section);
  return body;
}

export function renderResults() {
  $('#results-panel').hidden = !app.state.items.length; // что делать без построений, подсказывает строка над чертежом
  // в размерах ошибка: на чертеже прежняя фигура, и ответы к ней были бы ответами к другой задаче
  const stale = !!app.specError;
  morph($('#results'), (stale ? `<p class="err">${tx`Ответов пока нет: в размерах фигуры ошибка.`}</p>` : '') + app.state.items.map((it) => {
    const res = app.ctx.results.get(it.id), r = stale ? { title: res.title, rows: [], notes: [] } : res;
    const isPoint = it.kind === 'point';
    let body = '';
    if (isPoint && it.def.t === 'ratio') {
      const a = app.ctx.points.get(it.def.a)?.name ?? '?', b = app.ctx.points.get(it.def.b)?.name ?? '?';
      body += `<div class="ratio">${esc(a + it.name)} : ${esc(it.name + b)} = <input data-ratio="m" value="${esc(it.def.m)}" aria-label="${tx`первая часть отношения`}"> : <input data-ratio="n" value="${esc(it.def.n)}" aria-label="${tx`вторая часть отношения`}"></div>`;
    }
    if (isPoint && it.def.t === 'gen') body += `<div class="ratio">${tx`от нижнего основания`} <input data-ratio="m" value="${esc(it.def.m)}" aria-label="${tx`первая часть отношения`}"> : <input data-ratio="n" value="${esc(it.def.n)}" aria-label="${tx`вторая часть отношения`}"></div>`;
    if (app.solid.round && (it.kind === 'axial' || (isPoint && it.def.t !== 'ratio'))) {
      const cur = String(it.def?.ang ?? '0');
      const angles = Array.from({ length: 360 / ANGLE_STEP }, (_, k) => String(k * ANGLE_STEP));
      body += `<label class="ratio">${tx`Угол поворота`} <select data-ang aria-label="${tx`Угол поворота`}">${angles.map((a) => `<option value="${a}"${a === cur ? ' selected' : ''}>${a}°</option>`).join('')}</select></label>`;
    }
    if (r.error) body += `<p class="err">${esc(r.error)}</p>`;
    if (r.absent || r.badge) body += `<p class="badge">${esc(r.badge || tx`не существует`)}</p>`;
    if (r.section) body += sectionExtras(it, r);
    const rows = isPoint && it.def.t === 'ratio' ? [] : r.rows;
    if (rows.length) body += '<dl>' + rows.map((x, i) => `<dt>${esc(x.k)}</dt><dd><b>${esc(x.v)}</b>${x.a ? ` <span class="approx">≈ ${x.a}</span>` : ''}${fitBtn(it.id, String(i), x)}${depMark(`${it.id}|${i}`)}</dd>`).join('') + '</dl>';
    body += fitForm(it.id);
    body += r.notes.map((n) => `<p class="note">${esc(n)}</p>`).join('');
    const sol = isPoint || stale ? null : explain(it, app.ctx);
    if (sol) body += `<details class="sol"${ui.solOpen.has(it.id) ? ' open' : ''}><summary>${icon('right')}${tx`Решение методом координат`}</summary><ol>${sol.map((l) => `<li>${esc(l)}</li>`).join('')}</ol></details>`;
    const title = isPoint
      ? `<h3>${tx`Точка`} <input class="rename" data-rename value="${esc(it.name)}" maxlength="4" aria-label="${tx`Имя точки`}" title="${tx`Имя можно изменить`}"></h3>`
      : `<h3>${esc(r.title || toolsNow()[it.kind]?.title || tx`Построение`)}</h3>`;
    return `<article class="card${it.hide ? ' dim' : ''}${isPoint ? ' small' : ''}" data-id="${it.id}" style="--c:${COLORS[it.color % COLORS.length]}">
      <header>${legend(isPoint ? 'point' : legendShape(it.kind))}${title}
      ${isPoint ? '' : `<button class="ib" data-act="hide" title="${it.hide ? tx`Показать на чертеже` : tx`Скрыть на чертеже`}" aria-label="${it.hide ? tx`Показать на чертеже` : tx`Скрыть на чертеже`}">${icon(it.hide ? 'eyeOff' : 'eye')}</button>`}
      <button class="ib" data-act="del" title="${tx`Удалить`}" aria-label="${tx`Удалить`}">${icon('x')}</button></header>${body}</article>`;
  }).join(''));
}

$('#results').addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const id = b.closest('[data-id]').dataset.id, it = app.state.items.find((x) => x.id === id);
  const act = b.dataset.act;
  if (act === 'del') {
    commit();
    const dead = withDependents(app.state.items, id);
    app.state.items = app.state.items.filter((x) => !dead.has(x.id));
    app.state.conds = app.state.conds.filter((c) => !(c.target.src === 'item' && dead.has(c.target.id)));
    ui.picked = [];
    refresh();
  } else if (act === 'hide') { it.hide = !it.hide; refresh(); }
  else if (act === 'unfold') { ui.unfolded.has(id) ? ui.unfolded.delete(id) : ui.unfolded.add(id); renderResults(); }
  else if (act === 'look') view.lookAlong(toFloat(app.ctx.results.get(id).section.n));
  else if (act === 'steps') { ui.steps = ui.steps?.id === id ? null : { id, k: 0 }; refresh(); }
  else if (act === 'prev' || act === 'next') {
    const n = traceOf(id).length;
    ui.steps.k = Math.max(0, Math.min(n - 1, ui.steps.k + (act === 'next' ? 1 : -1)));
    refresh();
    $(`[data-id="${id}"] [data-act="${ui.steps.k === n - 1 ? 'prev' : act}"]`)?.focus();
  } else if (act === 'cut') {
    const next = ((it.cut || 0) + 1) % 3;
    for (const x of app.state.items) delete x.cut;
    if (next) it.cut = next;
    refresh();
  }
});

$('#results').addEventListener('change', (e) => {
  const t = e.target, card = t.closest('[data-id]');
  if (!card) return;
  const it = app.state.items.find((x) => x.id === card.dataset.id);
  if (t.dataset.ratio) {
    commit();
    it.def = { ...it.def, [t.dataset.ratio]: t.value.trim() };
    refresh();
  } else if ('ang' in t.dataset) {
    commit();
    it.def = { ...it.def, ang: t.value };
    refresh();
  } else if ('rename' in t.dataset) {
    // «K1» и «K₁» — одно имя; несколько букв подряд спутались бы с отрезком
    let name = null;
    try { const all = parseNames(t.value); if (all?.length === 1) [name] = all; } catch { /* посторонние знаки */ }
    if (!name && t.value.trim()) toast(tx`Имя точки — одна буква, за ней может идти номер или штрих: M, K₁, P'`);
    if (!name || name === it.name) { t.value = it.name; return; }
    if (app.ctx.used.has(name)) { t.value = it.name; toast(tx`Имя «${name}» уже занято`); return; }
    commit();
    it.name = name;
    refresh();
  }
});

// <details> не всплывает, поэтому слушаем на фазе перехвата
$('#results').addEventListener('toggle', (e) => {
  const d = e.target, id = d.closest?.('[data-id]')?.dataset.id;
  if (!id || !d.classList.contains('sol')) return;
  d.open ? ui.solOpen.add(id) : ui.solOpen.delete(id);
}, true);

