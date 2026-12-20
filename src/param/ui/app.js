// Параметры: вписываешь уравнение с x и a (или систему с x, y и a) — видишь решения при текущем a,
// двигаешь a, смотришь, где их число меняется, и получаешь ответ на вопрос задачи в виде ответа ЕГЭ.
import { evalConst, equationHtml, constraintHtml } from '../expr.js';
import { compileAny, solveAny } from '../system.js';
import { countText, countWord, answer, ordered, rangeText, tile, snapIn } from '../sweep.js';
import { nice, approx } from '../nice.js';
import { Plot, countVar, countAt } from './plot.js';
import { sweepInBackground, planeInBackground } from './bg.js';
import { EXAMPLES } from './examples.js';
import { ISSUES } from '../../ui/feedback.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const STORE = 'params.v1';
const SUB = '₀₁₂₃₄₅₆₇₈₉';
const sub = (k) => String(k).split('').map((d) => SUB[d]).join('');

const st = {
  eq: EXAMPLES[0].eq, cons: EXAMPLES[0].cons, a: 2, aText: '2', amin: -10, amax: 10,
  mode: 'y', q: { ...EXAMPLES[0].q }, task: EXAMPLES[0].text,
};
let P = null, now = null, segments = null, sweeping = false;
let period = null; // { T, text } — задача периодична по a, segments — один период
let partial = false; // разбору не хватило вычислений (sweep: budget) — ответ может быть неточным
let showCase = false; // только что выбрали пример: когда разбор готов, поставить a, при котором выполнено условие
const sys = () => !!P?.system;

// ───────────────────────────── состояние: ссылка и память ─────────────────────────────

function fromHash() {
  if (!location.hash.startsWith('#e=')) return null;
  const h = new URLSearchParams(location.hash.slice(1));
  const s = { eq: h.get('e') || '', cons: h.get('c') || '', task: '' };
  const a = Number(h.get('a'));
  if (h.has('a') && Number.isFinite(a)) { s.a = a; s.aText = h.get('at') || approx(a, 4); }
  if (h.get('q')) { const [op, n] = h.get('q').split(':'); s.q = { op, n: Number(n) || 0 }; }
  return s;
}
function load() { try { return JSON.parse(localStorage.getItem(STORE)); } catch { return null; } }
function save() {
  try { localStorage.setItem(STORE, JSON.stringify(st)); } catch { /* хранилище недоступно */ }
}
const link = () => {
  const h = new URLSearchParams({ e: st.eq, c: st.cons, a: String(st.a), at: st.aText, q: `${st.q.op}:${st.q.n ?? ''}` });
  const local = /^https?:\/\/(localhost|127\.|\[::1\])/.test(location.origin);
  return `${local ? 'https://flew96.github.io/math/params/' : location.origin + location.pathname}#${h}`;
};
Object.assign(st, load() || {}, fromHash() || {});
if (location.hash) history.replaceState(null, '', location.pathname);

// ───────────────────────────── чертёж ─────────────────────────────

const plot = new Plot($('#plot'), {
  onA: (a) => setA(roundA(a), null, true),
  onView: () => requestPlane(),
});
plot.mode = st.mode;

// точки плоскости (x; a) или линии системы — в фоне; запросы не чаще раза в 60 мс, окно и a берём на момент запроса
let planeTimer = 0;
function requestPlane() {
  if (!P || (plot.mode !== 'xa' && plot.mode !== 'xy') || planeTimer) return;
  // линии, которые рисуются графиком функции, в фоне считать не нужно
  if (plot.mode === 'xy' && !P.forms.some((f) => f.kind === 'implicit')) return;
  if (plot.mode === 'xa' && P.planeForm?.kind !== 'implicit') return;
  planeTimer = setTimeout(async () => {
    planeTimer = 0;
    const problem = P, mode = plot.mode;
    const msg = mode === 'xy'
      ? { kind: 'curves', eq: st.eq, cons: st.cons, a: st.a, box: plot.box('xy') }
      : { kind: 'plane', eq: st.eq, cons: st.cons, box: plot.box('xa') };
    try {
      const r = await planeInBackground(msg);
      if (r && problem === P && mode === plot.mode) { if (mode === 'xy') plot.setCurves(r); else plot.setDots(r); }
    } catch { /* ошибка уже показана при разборе */ }
  }, 60);
}

/** a со слайдера или с чертежа — округляем до разумного шага окна */
function roundA(a) {
  const step = 10 ** Math.floor(Math.log10((st.amax - st.amin) / 400));
  return Math.round(a / step) * step;
}

// ───────────────────────────── уравнение ─────────────────────────────

/** Строки поля уравнения как в тетради; система — с фигурной скобкой */
function linesHtml(lines) {
  const parts = lines.map((l) => (l.kind === 'eq' ? equationHtml(l.eq) : constraintHtml(l.cons)));
  if (parts.length === 1) return parts[0];
  return `<span class="sys"><span class="brace" aria-hidden="true">{</span><span class="lines">${parts.map((p) => `<span>${p}</span>`).join('')}</span></span>`;
}

/** Разобрать поля и показать запись (или ошибку) под ними — быстро, без счёта. → задача или null */
function showParsed() {
  const eqIn = $('#eq'), consIn = $('#cons'), eqShow = $('#eq-show'), consShow = $('#cons-show');
  let err = null, inCons = false, Q = null;
  try { compileAny(st.eq, ''); } catch (e) { err = e; }
  if (!err) { try { Q = compileAny(st.eq, st.cons); } catch (e) { err = e; inCons = true; } }
  eqIn.toggleAttribute('aria-invalid', !!err && !inCons);
  consIn.toggleAttribute('aria-invalid', !!err && inCons);
  eqShow.className = 'mathshow'; consShow.className = 'mathshow';
  if (err) {
    const where = inCons ? consShow : eqShow;
    where.className = 'mathshow err';
    where.textContent = err.message;
    where.hidden = false;
    if (!inCons) consShow.hidden = true;
    return null;
  }
  const s = !!Q.system;
  eqShow.innerHTML = linesHtml(Q.lines);
  consShow.innerHTML = Q.fieldCons.length ? constraintHtml(Q.fieldCons) : '';
  consShow.hidden = !Q.fieldCons.length;
  if (!Q.usesA) eqShow.innerHTML += `<small>${s ? 'В системе' : 'В уравнении'} нет параметра a — число ${s ? 'решений' : 'корней'} от a не зависит</small>`;
  if (Q.periodic && !Q.cons.length) eqShow.innerHTML += '<small>Тригонометрия на всей прямой обычно даёт бесконечно много корней — задайте отрезок в ограничениях</small>';
  return Q;
}

let computed = null; // какие поля посчитаны последними — чтобы не пересчитывать то же самое
function compile() {
  computed = st.eq + '\u0000' + st.cons;
  document.body.classList.remove('typing');
  P = showParsed();
  if (!P) {
    segments = null; now = null;
    plot.setProblem(null); plot.draw();
    renderAll();
    return;
  }
  plot.setProblem(P);
  plot.mode = sys() ? 'xy' : st.mode === 'xy' ? 'y' : st.mode;
  renderNouns();
  segments = null;
  now = solveAny(P, st.a);
  plot.setA(st.a, now);
  plot.fitAll();
  plot.draw();
  requestPlane();
  renderAll();
  runSweep();
}

async function runSweep() {
  if (!P) return;
  sweeping = true;
  const problem = P;
  renderProgress(0);
  let r;
  try {
    r = await sweepInBackground({ kind: 'sweep', eq: st.eq, cons: st.cons }, renderProgress);
  } catch (e) {
    sweeping = false;
    $('#progress').textContent = '';
    $('#breakdown').innerHTML = `<li class="err">Не получилось посчитать: ${esc(e.message)}</li>`;
    return;
  }
  if (!r || problem !== P) return; // пришло новое уравнение
  sweeping = false;
  renderProgress(1);
  segments = r.segments;
  period = r.period || null;
  partial = !!r.partial;
  plot.setSegments(segments, period);
  if (showCase) {
    showCase = false;
    const rows = ordered(segments, period).filter((row) => PRED[st.q.op](Number(st.q.n) || 0)(row.count));
    const row = rows.find((x) => !x.single && Number.isFinite(x.lo) && Number.isFinite(x.hi)) || rows[0];
    if (row) setA(row.pick, row.single ? row.atText : null);
    plot.fitAll(); plot.draw(); requestPlane();
  }
  // теперь известны особые a — окно плоскости (x; a) можно подогнать под них
  if (!plot.touched.xa) { plot.fit('xa'); plot.draw(); requestPlane(); }
  renderAll();
}

function renderProgress(p) {
  $('#progress').textContent = sweeping ? `считаю… ${Math.round(p * 100)}%` : '';
}

// ───────────────────────────── параметр ─────────────────────────────

/** Новое a. text — как его показать (точное «2√2» из разбора); fromPlot — не трогать окно */
function setA(a, text = null, fromPlot = false) {
  if (!Number.isFinite(a)) return;
  st.a = a;
  st.aText = text ?? approx(a, 4);
  if (a < st.amin || a > st.amax) {
    const w = Math.max(st.amax - st.amin, 2);
    if (a < st.amin) st.amin = Math.floor(a - w * 0.1); else st.amax = Math.ceil(a + w * 0.1);
    syncRange();
  }
  if (document.activeElement !== $('#a-val')) $('#a-val').value = st.aText;
  $('#a-range').value = a;
  if (P) {
    now = solveAny(P, a);
    plot.setA(a, now);
    if (plot.mode === 'xy') requestPlane();
  }
  renderNow(); renderBreakdown(); renderStrip();
  if (!fromPlot) save();
  else { clearTimeout(setA.t); setA.t = setTimeout(save, 300); }
}

function syncRange() {
  const r = $('#a-range');
  r.min = st.amin; r.max = st.amax;
  r.step = 10 ** Math.floor(Math.log10((st.amax - st.amin) / 400));
  $('#a-min').value = approx(st.amin, 4); $('#a-max').value = approx(st.amax, 4);
}

// ───────────────────────────── правая панель ─────────────────────────────

function chip(n, many) {
  return `<span class="count" style="--k: var(${countVar(n)})">${esc(countText(n, many, sys()))}</span>`;
}

/** Слова на странице: уравнение и корни или система и решения */
function renderNouns() {
  const s = sys();
  document.querySelectorAll('.noun-gen').forEach((el) => { el.textContent = s ? 'решений' : 'корней'; });
  $('#q-what').textContent = s ? 'система' : 'уравнение';
  $('#q-none').textContent = s ? 'не имеет решений' : 'не имеет корней';
  $('#q-inf').textContent = s ? 'бесконечно много решений' : 'бесконечно много корней';
  $('#eq-title').textContent = s ? 'Система' : 'Уравнение';
  $('#cons-label').innerHTML = s ? 'Условия <small>— если есть: y ≥ 0, x &gt; 1</small>' : 'Где ищем корни <small>— если не на всей прямой</small>';
}

/** Число как в тетради: точно, если узнали, иначе 4 знака */
const numHtml = (v) => { const nv = nice(v, 1e-10); return { text: nv.exact ? nv.text : approx(v, 4), exact: nv.exact }; };

function renderNow() {
  const box = $('#now');
  $('#now-title').innerHTML = `При <i>a</i> = ${esc(st.aText)}`;
  $('#badge').innerHTML = P && now ? `<i>a</i> = ${esc(st.aText)} · ${esc(countText(now.count, now.many, sys()))}` : '';
  $('#badge').hidden = !(P && now);
  if (!P || !now) { box.innerHTML = '<p class="empty">Впишите уравнение — здесь появятся корни.</p>'; return; }
  let html = chip(now.count, now.many);
  if (sys()) {
    if (now.inf.length) html += '<p class="note">Линии совпадают на целом участке — решений бесконечно много.</p>';
    else if (now.many) html += '<p class="note">Решений больше шестидесяти — их бесконечно много.</p>';
    else if (now.pts.length) {
      html += '<ol class="roots pairs">' + now.pts.map(([x, y], i) => {
        const p = numHtml(x), q = numHtml(y);
        return `<li><span>${i + 1}</span> ${p.exact && q.exact ? '' : '≈ '}(<b>${esc(p.text)}</b>; <b>${esc(q.text)}</b>)</li>`;
      }).join('') + '</ol>';
    }
    box.innerHTML = html;
    return;
  }
  if (now.inf.length) {
    html += `<p class="note">Уравнение верно при всех <i>x</i> из ${now.inf.map(([p, q]) => `[${esc(approxEnd(p))}; ${esc(approxEnd(q))}]`).join(', ')}.</p>`;
  }
  if (now.many) html += '<p class="note">Корней больше шестидесяти: функция периодическая, их бесконечно много. Чтобы считать корни на отрезке, впишите его в ограничения.</p>';
  else if (now.roots.length) {
    html += '<ol class="roots">' + now.roots.map((r, i) => {
      const nv = nice(r, 1e-10);
      return `<li><span><i>x</i>${sub(i + 1)}</span> ${nv.exact ? `= <b>${esc(nv.text)}</b>` : `≈ <b>${esc(approx(r, 4))}</b>`}</li>`;
    }).join('') + '</ol>';
  }
  box.innerHTML = html;
}
const approxEnd = (v) => { const nv = nice(v, 1e-6); return nv.exact ? nv.text : approx(v, 3); };

function renderBreakdown() {
  const ol = $('#breakdown');
  if (!P) { ol.innerHTML = ''; return; }
  if (!segments) { ol.innerHTML = '<li class="wait">Перебираю значения a…</li>'; return; }
  const rows = ordered(segments, period);
  const cur = countAt(segments, st.a, period);
  ol.innerHTML = rows.map((r, i) => {
    const on = inside(r, st.a) && cur === r.count;
    return `<li><button data-row="${i}" class="${on ? 'on' : ''}" style="--k: var(${countVar(r.count)})" title="Поставить a из этого промежутка">`
      + `<span class="range">${esc(rangeText(r)).replace(/\ba\b/g, '<i>a</i>')}</span>${chip(r.count, r.many)}</button></li>`;
  }).join('');
  ol.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
    const r = rows[+b.dataset.row];
    setA(r.pick, r.single ? r.atText : null);
    if (plot.mode === 'xa') { const py = plot.sy(r.pick); if (py < 0 || py > plot.H) { plot.fit('xa'); plot.draw(); requestPlane(); } }
  }));
  renderAnswer();
}
const inside = (r, a0) => {
  // строка периодического разбора — один представитель; a переносим к нему на целое число периодов
  const a = period ? a0 - period.T * Math.round((a0 - r.pick) / period.T) : a0;
  return r.single ? Math.abs(r.lo - a) <= 1e-9 * (1 + Math.abs(a))
    : (a > r.lo || (r.loIn && a >= r.lo)) && (a < r.hi || (r.hiIn && a <= r.hi));
};

/** Полоса значений a: цвет — число корней; точки — особые значения; треугольник — текущее a */
function renderStrip() {
  const el = $('#strip');
  if (!segments) { el.innerHTML = ''; return; }
  const W = 320, lo = st.amin, hi = st.amax, X = (a) => 8 + (a - lo) / (hi - lo) * (W - 16);
  let svg = '';
  // период мал по сравнению с полосой (cos 1000a) — точек не рисуем, цвет — по числу корней в каждом пикселе
  const segs = tile(segments, period, lo, hi) || [];
  if (period && !segs.length) {
    for (let px = 8; px < W - 8; px++) {
      const n = countAt(segments, lo + (px - 8) / (W - 16) * (hi - lo), period);
      if (n !== null) svg += `<rect x="${px}" y="14" width="1" height="10" style="fill: var(${countVar(n)}); fill-opacity: ${n === 0 ? 0.3 : 0.8}"/>`;
    }
  }
  for (const s of segs) {
    if ('at' in s) continue;
    const p = Math.max(lo, s.lo), q = Math.min(hi, s.hi);
    if (q <= p) continue;
    svg += `<rect x="${X(p)}" y="14" width="${X(q) - X(p)}" height="10" rx="2" style="fill: var(${countVar(s.count)}); fill-opacity: ${s.count === 0 ? 0.3 : 0.8}"/>`;
  }
  let lastX = -Infinity, lastW = 0;
  for (const s of segs) {
    if (!('at' in s) || s.at < lo || s.at > hi) continue;
    const x = X(s.at);
    svg += `<circle cx="${x}" cy="19" r="4.5" style="fill: var(${countVar(s.count)}); stroke: var(--card); stroke-width: 2"/>`;
    // подписи по центру точки: следующая — если не налезает на предыдущую (−63π/20 шире, чем 1/4)
    const t = s.text ?? snapIn(s.at, period).text, w = Math.max(34, t.length * 6.5);
    if (x - lastX > (w + lastW) / 2 + 4) { svg += `<text x="${x}" y="40">${esc(t)}</text>`; lastX = x; lastW = w; }
  }
  const xa = X(Math.min(hi, Math.max(lo, st.a)));
  svg += `<path d="M${xa} 12 l-5 -8 h10 z" class="cur"/>`;
  el.innerHTML = `<svg viewBox="0 0 ${W} 46" role="img" aria-label="Число корней на промежутке значений a от ${approx(lo)} до ${approx(hi)}">${svg}</svg>`
    + `<div class="ends fine"><span>${esc(approx(lo))}</span><span><i>a</i></span><span>${esc(approx(hi))}</span></div>`;
  el.querySelector('svg').onclick = (e) => {
    const r = e.currentTarget.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W;
    setA(roundA(lo + (x - 8) / (W - 16) * (hi - lo)));
  };
}

const PRED = {
  eq: (n) => (c) => c === n, ge: (n) => (c) => c >= n, le: (n) => (c) => c <= n,
  none: () => (c) => c === 0, inf: () => (c) => c === Infinity,
};
function renderAnswer() {
  const { op, n } = st.q;
  $('#q-op').value = op;
  $('#q-n').value = n ?? 0;
  $('#q-n').hidden = op === 'none' || op === 'inf';
  $('#q-word').textContent = op === 'none' || op === 'inf' ? '' : countWord(Number(n) || 0, sys());
  const out = $('#q-answer');
  $('#q-partial').hidden = !(P && segments && partial);
  if (!P) { out.textContent = ''; return; }
  if (!segments) { out.innerHTML = '<span class="wait">считаю…</span>'; return; }
  out.innerHTML = `<b>${esc(answer(segments, PRED[op](Number(n) || 0), period).text)}</b>`;
}

function renderAll() { renderNow(); renderBreakdown(); renderStrip(); renderAnswer(); renderMode(); }

function renderMode() {
  $('.modes').hidden = sys();
  $('#mode-y').setAttribute('aria-selected', plot.mode === 'y');
  $('#mode-xa').setAttribute('aria-selected', plot.mode === 'xa');
  if (plot.mode === 'xy') {
    $('#legend').innerHTML = '<span class="sw" style="--k: var(--c0)"></span><span>первое уравнение</span><span class="sw" style="--k: var(--c3)"></span><span>второе</span><span class="sw dot"></span><span>решения — общие точки</span>';
    return;
  }
  $('#legend').innerHTML = plot.mode === 'y'
    ? '<span class="sw" style="--k: var(--c0)"></span><span>левая часть</span><span class="sw" style="--k: var(--c3)"></span><span>правая часть</span><span class="sw dot"></span><span>корни</span>'
    : '<span class="sw" style="--k: var(--ink)"></span><span>пары (<i>x</i>; <i>a</i>), где равенство верно</span><span class="sw" style="--k: var(--accent)"></span><span><i>a</i> = … — тяните или щёлкните</span>';
}

// ───────────────────────────── события ─────────────────────────────

const toast = (msg) => { const el = $('#toast'); el.textContent = msg; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 2600); };

// пока пишут — только запись под полем; считаем и рисуем, когда перестали печатать (или ушли из поля)
let typing = 0, previewing = 0;
function commit() {
  clearTimeout(typing); typing = 0;
  if (st.eq + '\u0000' + st.cons === computed) { document.body.classList.remove('typing'); return; }
  compile(); save();
}
for (const id of ['eq', 'cons']) {
  $(`#${id}`).addEventListener('input', (e) => {
    st[id] = e.target.value;
    if (id === 'eq') fitEq();
    st.task = '';
    $('#task').hidden = true;
    document.body.classList.add('typing');
    clearTimeout(previewing);
    previewing = setTimeout(showParsed, 120);
    clearTimeout(typing);
    typing = setTimeout(commit, 1000);
  });
  $(`#${id}`).addEventListener('blur', () => { if (typing) commit(); });
}

/** Поле уравнения растёт по числу строк */
function fitEq() {
  const el = $('#eq');
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight + 2}px`;
}
$('#add-eq').addEventListener('click', () => {
  const el = $('#eq');
  if (!/\n\s*$/.test(el.value)) el.value = el.value.replace(/\s*$/, '') + '\n';
  st.eq = el.value;
  fitEq();
  el.focus();
  el.setSelectionRange(el.value.length, el.value.length);
});

$('#a-val').addEventListener('change', (e) => {
  const text = e.target.value.trim();
  try { setA(evalConst(text), text.replace(/-/g, '−').replace('.', ',')); }
  catch (err) { toast(err.message); e.target.value = st.aText; }
});
$('#a-val').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
$('#a-range').addEventListener('input', (e) => setA(roundA(+e.target.value), null, true));
for (const [id, key] of [['#a-min', 'amin'], ['#a-max', 'amax']]) {
  $(id).addEventListener('change', (e) => {
    let v;
    try { v = evalConst(e.target.value); } catch (err) { toast(err.message); syncRange(); return; }
    const next = { ...st, [key]: v };
    if (next.amax - next.amin < 1e-6) { toast('Левый конец должен быть меньше правого'); syncRange(); return; }
    st[key] = v;
    syncRange(); setA(Math.min(st.amax, Math.max(st.amin, st.a))); save();
  });
}

// прокрутка a от левого конца к правому за 8 секунд
let playing = 0;
function stopPlay() { cancelAnimationFrame(playing); playing = 0; $('#play').classList.remove('on'); $('#play').setAttribute('aria-pressed', 'false'); save(); }
$('#play').addEventListener('click', () => {
  if (playing) return stopPlay();
  if (st.a >= st.amax - 1e-9) setA(st.amin);
  $('#play').classList.add('on'); $('#play').setAttribute('aria-pressed', 'true');
  let t0 = performance.now();
  const tick = (t) => {
    const a = st.a + (st.amax - st.amin) * (t - t0) / 8000;
    t0 = t;
    if (a >= st.amax) { setA(st.amax, null, true); return stopPlay(); }
    setA(roundA(a), null, true);
    playing = requestAnimationFrame(tick);
  };
  playing = requestAnimationFrame(tick);
});

$('#mode-y').addEventListener('click', () => { plot.setMode('y'); st.mode = 'y'; renderMode(); save(); });
$('#mode-xa').addEventListener('click', () => {
  if (plot.mode !== 'xa') { plot.setMode('xa'); st.mode = 'xa'; }
  renderMode(); save(); requestPlane();
});
$('#fit').addEventListener('click', () => { plot.fit(); plot.draw(); requestPlane(); });

$('#q-op').addEventListener('change', (e) => { st.q.op = e.target.value; renderAnswer(); save(); });
$('#q-n').addEventListener('input', (e) => { st.q.n = Math.max(0, Math.floor(Number(e.target.value) || 0)); renderAnswer(); save(); });
$('#q-copy').addEventListener('click', async () => {
  const text = $('#q-answer').textContent;
  if (!text) return;
  try { await navigator.clipboard.writeText(text); toast('Ответ скопирован'); } catch { window.prompt('Скопируйте ответ:', text); }
});

const ex = $('#examples');
ex.innerHTML = '<option value="">Примеры задач…</option>' + EXAMPLES.map((e, i) => `<option value="${i}">${esc(e.title)}</option>`).join('');
ex.addEventListener('change', () => {
  const e = EXAMPLES[+ex.value];
  ex.value = '';
  if (!e) return;
  stopPlay();
  Object.assign(st, { eq: e.eq, cons: e.cons, q: { ...e.q }, task: e.text });
  showCase = true;
  $('#eq').value = st.eq; $('#cons').value = st.cons;
  fitEq();
  renderTask();
  compile(); save();
});
function renderTask() {
  $('#task').hidden = !st.task;
  $('#task').textContent = st.task || '';
}

$('#export-png').addEventListener('click', async () => {
  const blob = await plot.png();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'параметр.png'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
$('#copy-link').addEventListener('click', async () => {
  const url = link();
  try { await navigator.clipboard.writeText(url); toast('Ссылка на задачу скопирована'); } catch { window.prompt('Скопируйте ссылку:', url); }
});
$('#feedback').addEventListener('click', () => {
  const body = `_Опишите, что делали, что ожидали и что получилось — или идею._\n\n---\nРаздел: параметры. Уравнение: \`${st.eq.replace(/\n/g, '; ')}\`${st.cons ? `, ограничения: \`${st.cons}\`` : ''}, a = ${st.aText}.\n[Открыть задачу](${link()})`;
  window.open(`${ISSUES}?${new URLSearchParams({ title: '[Параметры] ', body })}`, '_blank', 'noopener');
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && playing) stopPlay();
});

// ───────────────────────────── старт ─────────────────────────────

$('#eq').value = st.eq;
$('#cons').value = st.cons;
fitEq();
$('#a-val').value = st.aText;
syncRange();
$('#a-range').value = st.a;
renderTask();
compile();

// ссылку на задачу открыли, когда страница уже открыта: меняется только «#…»
window.addEventListener('hashchange', () => {
  const h = fromHash();
  if (!h) return;
  history.replaceState(null, '', location.pathname);
  stopPlay();
  Object.assign(st, h);
  $('#eq').value = st.eq; $('#cons').value = st.cons; $('#a-val').value = st.aText;
  st.amin = Math.min(st.amin, Math.floor(st.a)); st.amax = Math.max(st.amax, Math.ceil(st.a));
  syncRange(); $('#a-range').value = st.a;
  fitEq(); renderTask(); compile(); save();
});
