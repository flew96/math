// Всё, что программа пишет словами, — на русском или на английском: node dump.mjs [en]. Нужен для i18n.test.mjs:
// язык включается один раз при загрузке, поэтому каждый — в своём процессе.
if (process.argv[2] === 'en') await import('../../src/en.js');
const { TASKS } = await import('./tasks.js');
const { KINDS, BASES, defaultSpec, buildSolid, describeSpec, relabel, parseNames } = await import('../../src/geom/solids.js');
const { TOOLS, evaluate } = await import('../../src/geom/construct.js');
const { evaluateRound, roundTools, roundToolGroups } = await import('../../src/geom/round.js');
const { explain } = await import('../../src/geom/explain.js');
const { buildTrace } = await import('../../src/geom/trace.js');
const { buildSpec, solveConds, condsStatus, parseTarget } = await import('../../src/geom/fit.js');
const { fmtApprox, fmtVal } = await import('../../src/math/num.js');
const { compileAny } = await import('../../src/param/system.js');
const { sweep, answer, byCount, ordered, rangeText, countText } = await import('../../src/param/sweep.js');
const { equationHtml, constraintHtml, parseConstraints, evalConst } = await import('../../src/param/expr.js');
const { approx } = await import('../../src/param/nice.js');

const out = {};
const attempt = (f) => { try { return f(); } catch (e) { return `! ${e.message}`; } };

/** Все тексты карточек: заголовки, строки, примечания, решение, шаги */
function cards(S, items) {
  const ctx = (S.round ? evaluateRound : evaluate)(S, items);
  return items.map((it) => {
    const r = ctx.results.get(it.id);
    const steps = it.kind === 'section' && r.section && !r.section.onFace ? attempt(() => buildTrace(S, r.section, ctx.used)?.map((s) => s.text)) : null;
    return { kind: it.kind, title: r.title, error: r.error, badge: r.badge, rows: r.rows.map((x) => [x.k, x.v]), notes: r.notes, solution: explain(it, ctx), steps };
  });
}

// проверочные задачи; условия записаны по-русски — в английской версии они должны работать так же
out.tasks = TASKS.map(({ state: { spec, items, conds = [] } }) => {
  const solved = conds.length ? solveConds(spec, items, conds) : { spec };
  const S = buildSolid(buildSpec(solved.spec, conds));
  return { p: solved.spec.p, status: condsStatus(solved.spec, items, conds), volume: fmtVal(S.volume, S.unit ? `${S.unit}³` : ''), cards: cards(S, items) };
});

// каждая фигура с каждым основанием, каждый инструмент на разных наборах вершин
out.solids = [];
for (const kind of Object.keys(KINDS)) {
  const variants = KINDS[kind].bases ? Object.keys(BASES).map((base) => ({ base })) : [{}];
  if (KINDS[kind].tilt) variants.push({ base: 'sq', tilt: 'oblique' });
  if (KINDS[kind].hmode) variants.push({ base: 'sq', hmode: 'edge' }, { base: 'rect', hmode: 'edge' });
  for (const v of variants) {
    const d = defaultSpec(kind), spec = { ...d, ...v };
    const S = attempt(() => buildSolid(spec));
    if (typeof S === 'string') { out.solids.push({ kind, ...v, error: S }); continue; }
    const tools = S.round ? roundTools(S.shape) : TOOLS;
    const n = S.verts.length, items = [];
    if (!S.round || n < 3) {
      for (const [k, t] of Object.entries(tools)) {
        if (t.free || t.face || k === 'ratio') continue;
        for (const step of [1, 2, 3]) items.push({ id: `${k}${step}`, kind: k, color: 0, refs: t.slots.map((_, i) => `v${(i * step + (step === 3 ? i >> 1 : 0)) % n}`) });
      }
    }
    if (S.round) {
      const at = [{ t: 'circ', base: 0, ang: 0 }, { t: 'circ', base: 0, ang: 90 }, S.shape === 'ball' ? { t: 'circ', base: 0, ang: 180 } : { t: 'gen', ang: 180, m: '1', n: '2' }];
      const pts = at.map((def, i) => ({ id: `p${i}`, kind: 'point', name: 'KLM'[i], color: 0, def }));
      pts.push({ ...pts[0], id: 'p3', name: 'N', def: { t: 'circ', base: 1, ang: 90 } }, { ...pts[0], id: 'p4', name: 'P', def: { t: 'circ', base: 0, ang: 50 } });
      items.push(...pts, ...Object.entries(tools).filter(([k, t]) => !t.free && k !== 'ratio').map(([k, t]) => ({ id: k, kind: k, color: 0, refs: t.slots.map((_, i) => `p${i % 3}`) })));
    }
    const { title, parts } = describeSpec(spec);
    out.solids.push({ kind, ...v, title, parts, labels: KINDS[kind].params(spec).map((p) => p[1]), info: S.info.map((r) => r[0]), cards: cards(S, items) });
  }
}
out.tools = [TOOLS, roundTools('cylinder'), roundTools('ball')].map((set) => Object.values(set).map((t) => [t.title, t.hint, ...(t.slots || [])]));
out.groups = ['cylinder', 'cone', 'ball'].map((s) => roundToolGroups(s).map((g) => g[0]));
// имена вершин подставляются в подписи, а слова подписи остаются целыми
out.relabel = Object.values(BASES).flatMap((b) => b.params.map((p) => relabel(p[1], ['A', 'B', 'C', 'D', 'S'], ['K', 'L', 'M', 'N', 'T'])));

// сообщения об ошибках ввода
const cube = defaultSpec('cube');
const givens = [['5', 2], ['', 1], ['-1', 1], ['x', 1], ['sqrt(', 1], ['1/0', 1], ['tg = 2', 'angle'], ['tan = 2', 'angle'], ['50', 'angle'], ['cos = 2', 'angle'], ['3а', 1], ['2,5', 1], ['2.5', 1]];
out.input = [
  ...givens.map(([t, deg]) => attempt(() => parseTarget(t, deg).show ?? 'ok')),
  ...['a+1', 'a*b', '√a', '0', '√(1+√2)', 'ж'].map((a) => attempt(() => buildSolid({ ...cube, p: { ...cube.p, a } }).unit ?? 'ok')),
  attempt(() => parseNames('A 12').join()),
  solveConds(cube, [], [{ id: 'c', key: 'figure|volume', deg: 3, text: '2', unknown: 'a', target: { src: 'figure', key: 'volume' } }]).error,
  fmtApprox(1.25, 4),
];

// задачи с параметром: ответы, разбор и сообщения
const EQS = [['|x^2 - 4x| = a', ''], ['sqrt(x) = x + a', '0.5 <= x <= 3'], ['sin(x) = a', '0 <= x <= 2π'], ['tg(x) = sin(a)', '0 <= x <= 1'], ['y = 1 - |x - a|\n|y| + x^2 - 2x = 0', '']];
out.params = EQS.map(([eq, cons]) => {
  const P = compileAny(eq, cons), { segments, period } = sweep(P);
  return {
    answers: [0, 1, 2, Infinity].map((n) => answer(segments, (c) => c === n, period).text).concat(answer(segments, () => true, period).text),
    counts: byCount(segments, period).map((r) => [countText(r.count, r.many, !!P.system), r.text]),
    rows: ordered(segments, period).map(rangeText),
    html: P.lines.map((l) => (l.kind === 'eq' ? equationHtml(l.eq) : constraintHtml(l.cons))).concat(cons ? constraintHtml(parseConstraints(cons)) : []),
  };
});
out.counts = [0, 1, 2, 5, 11, 21, Infinity].flatMap((n) => [countText(n), countText(n, false, true), countText(n, true)]);
const BAD = ['', 'x', 'x = = 1', '(x = 1', '|x = 1', 'x + = 1', 'log(x) = 1', 'log(1,2,3) = a', 'sin = a', 'x = a = 1', 'ы = 1', 'x # 1', 'y = x', 'x = 1\nx = 2', 'x = 1\ny = 2\ny = a', 'x > 1\nx < a', 'sin(y)+y = x\nsin(x)+x = y+cos(y)', 'max(x) = 1', 'max(x, a) = 1', 'tg = 1'];
out.bad = BAD.map((eq) => attempt(() => compileAny(eq) && 'ok'));
out.badCons = ['x = 1', 'x', '1 < x 2', 'x > 1 и x < 3', 'x > 1 and x < 3', 'x > 0,5, x < 2'].map((c) => attempt(() => constraintHtml(parseConstraints(c))));
out.consts = ['1/4', 'x', '1/0', 'lg 100', 'arccot(1)'].map((c) => attempt(() => approx(evalConst(c), 4)));

process.stdout.write(JSON.stringify(out));
