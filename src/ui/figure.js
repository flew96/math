// Левая панель: фигура и её размеры, ползунки, обозначения вершин, объём и площадь
import { Num, fmtNum, fmtVal, fmtApprox, valToNumber, isPlain, parseNum, parseDim, unitStr } from '../math/num.js';
import { KINDS, BASES, SCALARS, DEFAULT_PARAMS, buildSolid, defaultSpec, describeSpec, specUnit, parseNames, relabel, harmonize, settle } from '../geom/solids.js';
import { UNIT, swapHeight } from '../geom/fit.js';
import { $, app, ui, refresh, commit, resetUi } from './store.js';
import { fitBtn, fitForm, depMark, condsHtml } from './conditions.js';
import { toast } from './notify.js';
import { esc, helpHtml, morph } from './util.js';
import { icon, solidIcon } from './icons.js';
import { tx } from '../i18n.js';

/** Подсказка «Как …»: раскрытые пользователем остаются раскрытыми */
const help = (key, summary, body) => helpHtml(key, summary, body, ui.helpOpen.has(key));

// ─────────────────────────────── левая панель ───────────────────────────────

/** Числовое значение размера для положения ползунка (сам размер остаётся точным); для «3a/2» — множитель 1,5 */
function approxOf(raw) { try { return parseDim(raw).v.toNumber(); } catch { return NaN; } }

/**
 * Переключение «высота ↔ боковое ребро»: новое поле заполняем значением, которое было у текущей фигуры, —
 * пирамида на чертеже не меняется. Условия задачи и знак «?» переходят на новое поле.
 */
function switchHeight(mode) {
  const height = (S) => S.params.h;
  const edge = (S) => { const l = S.spec.hmode === 'edge' ? S.params.l : S.info[0][1]; return l instanceof Num ? l : null; }; // null — вложенный корень
  const [now, was] = mode === 'edge' ? [edge, height] : [height, edge];
  const text = (S, f) => { const v = f(S); return v && fmtNum(v, S.unit || ''); };
  const { spec, conds } = app.state, ok = !app.specError;
  // буква, найденная из условия, в поле остаётся буквой, а в самом условии — уже число
  const value = ok && text(buildSolid(spec), now);
  const next = swapHeight(spec, conds, mode, ok && text(app.solid, was));
  if (value) next.spec.p = { ...spec.p, [mode === 'edge' ? 'l' : 'h']: value };
  Object.assign(app.state, next);
}

/** Ползунок шагает по «хорошим» дробям, поэтому значения остаются точными */

function sliderHtml(key, mode, raw, label, unit) {
  const v = approxOf(raw);
  const [min, max, step] = mode === 'any' ? [-10, 10, 0.25] : key === 'k' ? [0.05, 2, 0.05] : [0.25, 12, 0.25];
  const hi = Number.isFinite(v) ? Math.max(max, Math.ceil(v)) : max, lo = Number.isFinite(v) ? Math.min(min, Math.floor(v)) : min;
  return `<input type="range" data-slide="${key}" min="${mode === 'any' ? lo : min}" max="${hi}" step="${step}" value="${Number.isFinite(v) ? v : min}" aria-label="${esc(label)}: ${unit ? tx`ползунок множителя при ${unit}` : tx`ползунок`}"${unit ? ` title="${tx`Множитель при ${unit}`}"` : ''}>`;
}

/** Список фигур: у каждой свой рисунок, тела вращения — под чертой. Где список системный, останется один текст */
function kindOptions(cur) {
  const kinds = Object.entries(KINDS), firstRound = kinds.findIndex(([, x]) => x.round);
  return kinds.map(([v, x], i) => `${i === firstRound ? '<hr>' : ''}<option value="${v}"${v === cur ? ' selected' : ''}>${solidIcon(v)}${esc(x.title)}</option>`).join('');
}

export function renderFigure() {
  const s = app.state.spec, k = KINDS[s.kind];
  const opt = (v, t, cur) => `<option value="${v}"${v === cur ? ' selected' : ''}>${esc(t)}</option>`;
  const unit = specUnit(s);
  // подписи полей — с именами вершин, которые выбрал пользователь
  const rl = (t) => (k.round ? t : relabel(t, app.solid.defaultNames, app.solid.names));
  let html = `<label class="field"><span>${tx`Фигура`}</span><select data-spec="kind">${kindOptions(s.kind)}</select></label>`;
  if (k.bases) html += `<label class="field"><span>${tx`Основание`}</span><select data-spec="base">${k.bases.map((b) => opt(b, BASES[b].title, s.base)).join('')}</select></label>`;
  if (k.tilt) html += `<label class="field"><span>${tx`Боковые рёбра`}</span><select data-spec="tilt">${opt('right', tx`перпендикулярны основанию (прямая)`, s.tilt || 'right')}${opt('oblique', tx`наклонные (наклонная призма)`, s.tilt)}</select></label>`;
  if (k.hmode) html += `<label class="field"><span>${tx`Высоту задаём`}</span><select data-spec="hmode">${opt('h', tx`высотой`, s.hmode || 'h')}${opt('edge', tx`боковым ребром`, s.hmode)}</select></label>`;
  if (k.apex) {
    const n = app.solid.baseSize;
    const centerName = s.base === 'rtri' ? tx`в середину гипотенузы` : ['tri3', 'trap', 'poly'].includes(s.base) ? tx`в центроид вершин основания` : tx`в центр основания`;
    const who = s.kind === 'frustum' ? tx`Вершина полной пирамиды проецируется` : rl(tx`Вершина S проецируется`);
    html += `<label class="field"><span>${who}</span><select data-spec="apex">${opt('center', centerName, s.apex)}${app.solid.names.slice(0, n).map((c, i) => opt(String(i), tx`в вершину ${c}`, s.apex)).join('')}${opt('custom', tx`в произвольную точку (x; y)`, s.apex)}</select></label>`;
  }
  const unknown = new Set((app.state.conds || []).map((c) => c.unknown));
  html += '<div class="params">' + k.params(s).map(([key, label, mode]) => {
    const raw = s.p[key] ?? DEFAULT_PARAMS[key];
    if (!unknown.has(key) && mode !== 'pts' && (s.free || []).includes(key)) {
      return `<label class="field free"><span>${esc(rl(label))}</span><input data-param="${key}" value="?" spellcheck="false" autocomplete="off" title="${tx`Размер не задан. Введите число, чтобы задать его`}"><small>${tx`не задано · сейчас ${esc(raw)}`}</small></label>`;
    }
    if (unknown.has(key)) {
      return `<label class="field solved"><span>${esc(rl(label))}</span><input data-param="${key}" value="${esc(raw)}" readonly title="${tx`Находится из условия задачи — чтобы задать вручную, удалите условие`}"><small>${tx`ищем из условия`}</small></label>`;
    }
    return mode === 'pts'
      ? `<label class="field wide"><span>${esc(rl(label))}</span><textarea data-param="${key}" rows="3" spellcheck="false">${esc(raw)}</textarea></label>`
      : `<label class="field"><span>${esc(rl(label))}</span><input data-param="${key}" value="${esc(raw)}" spellcheck="false" autocomplete="off">${sliderHtml(key, mode, raw, label, SCALARS.includes(key) ? null : unit)}</label>`;
  }).join('') + '</div>';
  html += help('sizes', tx`Как вводить размеры`, `<p class="fine">${tx`Неизвестный размер — знак <code>?</code>: его найдёт условие задачи (${icon('pencil', 'inline')}), а если условия нет, ответы, которые от него зависят, будут помечены.`}</p>`
    + `<p class="fine">${tx`Размеры можно вводить точно: <code>3/2</code>, <code>2√3</code>, <code>sqrt(2)</code> — или буквой: <code>a</code>, <code>2a</code>, <code>a/2</code>, <code>a√3</code>. С буквой все размеры должны быть пропорциональны ей, а ответы получатся в виде <code>a√3/2</code>, <code>a²√3/4</code>.`}</p>`);
  if (unit) html += `<p class="fine">${tx`Ползунки меняют множитель при ${esc(unit)}.`}</p>`;
  if (unit && unknown.has(UNIT) && s.unitVal) html += `<p class="fine solvedline">${tx`Из условия: <b>${esc(unit)} = ${esc(s.unitVal)}</b> — ответы ниже посчитаны при этом значении.`}</p>`;
  if (!k.round) {
    html += `<label class="field"><span>${tx`Обозначения вершин`}</span><input data-names value="${esc(namesLine())}" spellcheck="false" autocomplete="off" aria-describedby="names-help"></label>`
      + help('names', tx`Как обозначать вершины`, `<p class="fine" id="names-help">${tx`По порядку, например <code>ABCD</code> вместо <code>ABCS</code>; с индексами — через пробел: <code>A B C A1 B1 C1</code>. Пустое поле — обозначения по умолчанию.`}</p>`);
  }
  morph($('#figure'), html);
}

/** Обозначения вершин одной строкой: «ABCS», а если есть индексы — через пробел */
const namesLine = () => { const n = app.solid.names; return n.join(n.every((x) => x.length === 1) ? '' : ' '); };

// Строка «Пирамида · квадрат · высота 6» раскрывает поля с размерами. Выбор помним: кто меняет размеры часто,
// у того поля останутся открытыми.
const PANEL = 'facets.v1.figure-open';
let figureOpen = false;
try { figureOpen = localStorage.getItem(PANEL) === '1'; } catch { /* хранилище недоступно */ }

function renderSummary() {
  const s = app.state.spec, { title, parts } = describeSpec(s);
  const names = !KINDS[s.kind].round;
  // число не отрывается от своей подписи, а точка-разделитель остаётся в конце строки
  const text = parts.map((t) => (names ? relabel(t, app.solid.defaultNames, app.solid.names) : t).replace(/ (?=\S+$)/, '\u00a0')).join('\u00a0· ');
  const open = figureOpen || !!app.specError; // при ошибке в размерах поля должны быть перед глазами
  $('#figure-toggle').innerHTML = `${solidIcon(s.kind)}<span class="sum"><b>${esc(title)}</b><small>${esc(text)}</small></span>${icon('right')}`;
  $('#figure-toggle').setAttribute('aria-expanded', open);
  $('#figure').hidden = !open;
}
$('#figure-toggle').addEventListener('click', () => {
  figureOpen = $('#figure').hidden;
  try { localStorage.setItem(PANEL, figureOpen ? '1' : '0'); } catch { /* хранилище недоступно */ }
  renderSummary();
});

function valHtml(v, deg) {
  const u = unitStr(app.solid.unit, deg);
  return `<b>${esc(fmtVal(v, u))}</b>${isPlain(v) ? '' : ` <span class="approx">≈ ${fmtApprox(valToNumber(v))}${u ? '·' + esc(u) : ''}</span>`}`;
}

export function renderFigureInfo() {
  renderSummary();
  // при ошибке условия остаются на виду: искомый размер в поле не исправить, только удалив или изменив условие
  morph($('#figure-info'), app.specError
    ? `<p class="err">${esc(app.specError)}</p>${condsHtml()}`
    : `<dl><dt>${tx`Объём`}</dt><dd>${valHtml(app.solid.volume, 3)}${fitBtn('figure', 'volume', { val: app.solid.volume, deg: 3 })}${depMark('figure|volume')}</dd><dt>${tx`Площадь поверхности`}</dt><dd>${valHtml(app.solid.surface, 2)}${fitBtn('figure', 'surface', { val: app.solid.surface, deg: 2 })}${depMark('figure|surface')}</dd>${(app.solid.info || []).map(([k, v, deg], i) => `<dt>${esc(k)}</dt><dd>${valHtml(v, deg)}${deg ? fitBtn('figure', 'info:' + i, { val: v, deg }) : ''}${depMark('figure|info:' + i)}</dd>`).join('')}</dl>`
      + fitForm('figure')
      + condsHtml()
      + (app.solid.unit ? `<p class="fine">${tx`Размеры заданы буквой: считаем, что ${esc(app.solid.unit)} > 0 — произвольная положительная длина. Ответы точны при любом таком ${esc(app.solid.unit)}.`}</p>` : '')
      + (app.solid.baseCoords && (app.state.spec.apex === 'custom' || app.state.spec.tilt === 'oblique' || app.state.spec.base === 'poly')
        ? `<p class="fine coords">${tx`Координаты основания: ${esc(app.solid.baseCoords)}`}</p>` : ''));
}

// ──────────────────────────────── события ────────────────────────────────

// Ползунок: фигура перестраивается на лету, в историю отмены попадает одно движение целиком
$('#figure').addEventListener('input', (e) => {
  const key = e.target.dataset.slide;
  if (!key) return;
  if (!app.sliding) { commit(); app.sliding = true; }
  const value = fmtNum(parseNum(e.target.value), SCALARS.includes(key) ? '' : specUnit(app.state.spec) || '');
  app.state.spec = { ...app.state.spec, p: { ...app.state.spec.p, [key]: value } };
  $(`#figure [data-param="${key}"]`).value = value;
  refresh();
});

// Движение закончено: пора решить условия и проверить незаданные размеры. Если ползунок вернули туда, откуда взяли,
// события change не будет, поэтому ждём и отпускания, и ухода с поля.
function endSlide() {
  if (!app.sliding) return;
  app.sliding = false;
  if (app.state.conds.length || app.state.spec.free?.length) refresh(true);
}
for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, endSlide);
$('#figure').addEventListener('focusout', (e) => { if (e.target.dataset.slide) endSlide(); });

$('#figure').addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.slide) return endSlide();
  if (t.dataset.param && t.dataset.param !== 'pts') {
    const sl = $(`#figure [data-slide="${t.dataset.param}"]`), v = approxOf(t.value);
    if (sl && Number.isFinite(v)) { sl.max = Math.max(+sl.max, Math.ceil(v)); sl.min = Math.min(+sl.min, Math.floor(v)); sl.value = v; }
  }
  if ('names' in t.dataset) {
    let names;
    try {
      if (app.specError) throw new Error(tx`сначала исправьте размеры фигуры`);
      names = parseNames(t.value);
      if (names) {
        const n = app.solid.defaultNames.length;
        if (names.length !== n) throw new Error(tx`нужно ${n} имён — по одному на каждую вершину, а введено ${names.length}`);
        const dup = names.find((x, i) => names.indexOf(x) !== i);
        if (dup) throw new Error(tx`имя ${dup} повторяется`);
        const taken = app.state.items.find((it) => it.kind === 'point' && names.includes(it.name));
        if (taken) throw new Error(tx`имя ${taken.name} уже носит построенная точка — переименуйте её или выберите другое`);
      }
    } catch (err) {
      toast(tx`Обозначения вершин: ${err.message}`);
      t.value = namesLine();
      return;
    }
    commit();
    app.state.spec = { ...app.state.spec, names: names || undefined };
    refresh(true);
    return;
  }
  if (t.dataset.spec) {
    commit();
    const key = t.dataset.spec, broken = app.specError;
    if (key === 'kind') app.state.spec = { ...defaultSpec(t.value), p: app.state.spec.p };
    else if (key === 'hmode') switchHeight(t.value);
    else app.state.spec = { ...app.state.spec, [key]: t.value };
    if (key === 'kind' || key === 'base') { app.state.items = []; app.state.conds = []; resetUi(); }
    if (key === 'base') { app.state.spec.apex = 'center'; delete app.state.spec.names; delete app.state.spec.free; }
    // ошибку, которую пользователь ввёл сам, оставляем ему; но сам выбор из списка ошибкой кончаться не должен
    app.state.spec = (broken && key !== 'kind' && key !== 'base' ? harmonize : settle)(app.state.spec);
    ui.tool = null; ui.picked = [];
    refresh(true);
  } else if (t.dataset.param) {
    commit();
    const key = t.dataset.param, v = t.value.trim();
    const free = new Set(app.state.spec.free || []);
    if (v === '?' && key !== 'pts') {
      free.add(key);
      app.state.spec = { ...app.state.spec, free: [...free] };
      return refresh(true);
    }
    free.delete(key);
    app.state.spec = { ...app.state.spec, free: free.size ? [...free] : undefined, p: { ...app.state.spec.p, [key]: v } };
    // если у основания стало другое число вершин, старые построения к новой фигуре не относятся
    // (сравниваем только с настоящей прежней фигурой, а не с заменой на время ошибки)
    const before = app.solid;
    refresh(true);
    if (key === 'pts' && !app.specError && !before.standIn && app.solid.verts.length !== before.verts.length) {
      app.state.items = []; app.state.conds = []; delete app.state.spec.names;
      if (+app.state.spec.apex >= app.solid.baseSize) app.state.spec.apex = 'center';
      resetUi(); refresh(true);
    }
  }
});

// раскрытые подсказки помним между перерисовками (toggle не всплывает — слушаем на перехвате)
for (const box of [$('#figure'), $('#figure-info')]) {
  box.addEventListener('toggle', (e) => {
    const key = e.target.dataset?.help;
    if (key) e.target.open ? ui.helpOpen.add(key) : ui.helpOpen.delete(key);
  }, true);
}
