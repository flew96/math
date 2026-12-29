// Решатель задач с параметром: разбор формул, «хорошие» числа и число корней на задачах,
// ответы к которым получены вручную (графическим методом или через замену).
import test from 'node:test';
import assert from 'node:assert/strict';
import { compileProblem, parseEquation, parseConstraints, toHtml, ExprError, aPeriod } from '../src/param/expr.js';
import { solveAt } from '../src/param/roots.js';
import { sweep, byCount, answer, countText, ordered, rangeText, kTerm } from '../src/param/sweep.js';
import { nice, snap } from '../src/param/nice.js';
import { compileAny, solveAny } from '../src/param/system.js';

const value = (src, x, a = 0) => { const P = compileProblem(`${src} = 0`); return P.L(x, a, 0); };

test('запись формул: умножение без знака, модуль, степени, функции', () => {
  assert.equal(value('2x', 3), 6);
  assert.equal(value('(x-1)(x+2)', 2), 4);
  assert.equal(value('x(x+1)', 2), 6);
  assert.equal(value('ax', 3, 2), 6);
  assert.equal(value('-x^2', 3), -9);
  assert.equal(value('x²', 3), 9);
  assert.equal(value('2^-x', 1), 0.5);
  assert.equal(value('|x||x-4|', 1), 3);
  assert.equal(value('| |x| - 2 |', -1), 1);
  assert.equal(value('√x + sqrt(x) + sqrt x', 4), 6);
  assert.ok(Math.abs(value('log_2(8) + log_(a)(9) + log(10, 100)', 0, 3) - 7) < 1e-14);
  assert.ok(Math.abs(value('lg 1000 + ln e', 0) - 4) < 1e-14);
  assert.ok(Math.abs(value('sin²x + cos^2(x)', 0.7) - 1) < 1e-15);
  assert.equal(value('tg(π/4) + ctg(π/4)', 0).toFixed(12), '2.000000000000');
});

test('русские буквы и десятичная запятая', () => {
  assert.equal(value('2х + а', 1, 3), 5);
  assert.equal(value('0,5x', 4), 2);
  assert.equal(value('max(1,2)', 0), 2);
});

test('ошибки записи объясняются по-русски', () => {
  assert.throws(() => parseEquation('x + z = 1'), (e) => e instanceof ExprError && /буква/.test(e.message));
  assert.throws(() => compileProblem('x + y = 1'), /второе уравнение/);
  assert.throws(() => parseEquation('|x - 1 = 2'), /модуля/);
  assert.throws(() => parseEquation('(x + 1 = 2'), /скобки/);
  assert.throws(() => parseEquation('log(x) = 1'), /основание/);
  assert.throws(() => parseEquation('x < 1'), /уравнения/);
  assert.throws(() => parseEquation(''), /Впишите/);
});

test('ограничения на x: двойные неравенства, списки', () => {
  assert.equal(parseConstraints('0 ≤ x ≤ 3').length, 2);
  assert.equal(parseConstraints('x >= 0, x != 1; x < 2π').length, 3);
  assert.equal(parseConstraints('x > 0,5').length, 1);
  assert.equal(parseConstraints('x > 0 и x < 1').length, 2);
});

test('запись как в тетради', () => {
  const eq = parseEquation('|x^2 - 4x| = a');
  assert.equal(toHtml(eq.left), '|<i>x</i><sup>2</sup> − 4<i>x</i>|');
  assert.equal(toHtml(parseEquation('sqrt(x+3) = 1').left), '√<span class="rad"><i>x</i> + 3</span>');
});

test('«хорошие» числа', () => {
  assert.equal(nice(0.25).text, '1/4');
  assert.equal(nice(-2.25).text, '−9/4');
  assert.equal(nice(2 * Math.SQRT2).text, '2√2');
  assert.equal(nice((1 + Math.sqrt(5)) / 2).text, '(1 + √5)/2');
  assert.equal(nice(-Math.sqrt(3) / 3).text, '−√3/3');
  assert.equal(nice(Math.PI / 2).text, 'π/2');
  assert.equal(nice(1 / Math.E).text, '1/e');
  assert.equal(nice(Math.log(3)).exact, false);
  assert.equal(snap(-1.9999993).text, '−2');
});

test('число корней по-русски', () => {
  assert.equal(countText(0), 'корней нет');
  assert.equal(countText(1), '1 корень');
  assert.equal(countText(3), '3 корня');
  assert.equal(countText(5), '5 корней');
  assert.equal(countText(11), '11 корней');
  assert.equal(countText(22), '22 корня');
});

test('корни при одном a: касание, граница области, выколотая точка', () => {
  const near = (got, want) => got.length === want.length && got.every((x, i) => Math.abs(x - want[i]) < 1e-9);
  const roots = (e, c, a) => solveAt(compileProblem(e, c), a).roots;
  assert.ok(near(roots('x^2 - 4x + 4 = a', '', 0), [2]));               // касание
  assert.ok(near(roots('sqrt(x) = x + a', '', 0), [0, 1]));             // корень на границе √x
  assert.ok(near(roots('(x - a)/(x - 1) = 0', '', 1), []));             // выколотая точка
  assert.ok(near(roots('(x-1)^2/(x-1) = 0', '', 0), []));               // устранимый разрыв — не корень
  assert.ok(near(roots('1/(x - 1) = 0', '', 0), []));                    // полюс — не корень
  assert.ok(near(roots('(x - 0.99)(x - 1) = 0', '', 0), [0.99, 1]));    // корень рядом с узлом сетки
  assert.ok(near(roots('ln x = -200x', '', 0), [solveAt(compileProblem('ln x = -200x'), 0).roots[0]]));
  assert.equal(roots('ln x = -200x', '', 0).length, 1);                 // у края области ln
  assert.equal(solveAt(compileProblem('|x - 1| + |x + 1| = 2'), 0).count, Infinity);
  assert.equal(solveAt(compileProblem('2^x = 0'), 0).count, 0);         // 2^x → 0 — не тождество
});

/** Ответ по числам корней: { число корней: 'a ∈ …' } */
function table(eq, cons = '') {
  const r = sweep(compileProblem(eq, cons));
  return Object.fromEntries(byCount(r.segments).map((g) => [g.count, g.text]));
}

const PROBLEMS = [
  // |x² − 4x| = a: «галочка» параболы, перевёрнутая выше оси
  ['|x^2 - 4x| = a', '', { 0: 'a ∈ (−∞; 0)', 2: 'a ∈ {0} ∪ (4; +∞)', 3: 'a ∈ {4}', 4: 'a ∈ (0; 4)' }],
  // t = √x ≥ 0: a = t − t², максимум 1/4 при t = 1/2
  ['sqrt(x) = x + a', '', { 0: 'a ∈ (1/4; +∞)', 1: 'a ∈ (−∞; 0) ∪ {1/4}', 2: 'a ∈ [0; 1/4)' }],
  // дискриминант a² − 8
  ['x^2 - a x + 2 = 0', '', { 0: 'a ∈ (−2√2; 2√2)', 1: 'a ∈ {−2√2} ∪ {2√2}', 2: 'a ∈ (−∞; −2√2) ∪ (2√2; +∞)' }],
  // сумма расстояний до ±a; при |a| = 1 — весь отрезок [−1; 1]
  ['|x - a| + |x + a| = 2', '', { 0: 'a ∈ (−∞; −1) ∪ (1; +∞)', 2: 'a ∈ (−1; 1)', [Infinity]: 'a ∈ {−1} ∪ {1}' }],
  ['(x - a)/(x - 1) = 0', '', { 0: 'a ∈ {1}', 1: 'a ∈ (−∞; 1) ∪ (1; +∞)' }],
  ['(x - a)(x - 1) = 0', '', { 1: 'a ∈ {1}', 2: 'a ∈ (−∞; 1) ∪ (1; +∞)' }],
  // на отрезке [0; 3]: f(0) = 3, вершина f(2) = −1, f(3) = 0
  ['x^2 - 4x + 3 = a', '0 <= x <= 3', { 0: 'a ∈ (−∞; −1) ∪ (3; +∞)', 1: 'a ∈ {−1} ∪ (0; 3]', 2: 'a ∈ (−1; 0]' }],
  // x = −2 всегда; x = ±a, если ≥ −2 и не совпадают
  ['(x^2 - a^2) sqrt(x + 2) = 0', '', { 2: 'a ∈ (−∞; −2] ∪ {0} ∪ [2; +∞)', 3: 'a ∈ (−2; 0) ∪ (0; 2)' }],
  // касание ln x и прямой y = ax при a = 1/e
  ['ln x = a x', '', { 0: 'a ∈ (1/e; +∞)', 1: 'a ∈ (−∞; 0] ∪ {1/e}', 2: 'a ∈ (0; 1/e)' }],
  ['sin x = a', '0 ≤ x ≤ 2π', { 0: 'a ∈ (−∞; −1) ∪ (1; +∞)', 1: 'a ∈ {−1} ∪ {1}', 2: 'a ∈ (−1; 0) ∪ (0; 1)', 3: 'a ∈ {0}' }],
  // ЕГЭ: t = 2^x ∈ (0; 4], (t − a)(t − (3 − a)) = 0, и x = 2 из корня
  ['(4^x - 3*2^x + 3a - a^2) sqrt(2 - x) = 0', '', {
    1: 'a ∈ (−∞; −1] ∪ [4; +∞)', 2: 'a ∈ (−1; 0] ∪ {3/2} ∪ [3; 4)', 3: 'a ∈ (0; 3/2) ∪ (3/2; 3)',
  }],
  ['log_(a)(x) = 2', '', { 0: 'a ∈ (−∞; 0] ∪ {1}', 1: 'a ∈ (0; 1) ∪ (1; +∞)' }],
  ['sqrt(x + 2a - 1) + sqrt(x - a) = 1', '', { 0: 'a ∈ (−∞; 0) ∪ (2/3; +∞)', 1: 'a ∈ [0; 2/3]' }],
  ['x^2 + a^2 = 0', '', { 0: 'a ∈ (−∞; 0) ∪ (0; +∞)', 1: 'a ∈ {0}' }],
  ['(a - √3) x = 1', '', { 0: 'a ∈ {√3}', 1: 'a ∈ (−∞; √3) ∪ (√3; +∞)' }],
  ['x^4 - 2x^2 = a', '', { 0: 'a ∈ (−∞; −1)', 2: 'a ∈ {−1} ∪ (0; +∞)', 3: 'a ∈ {0}', 4: 'a ∈ (−1; 0)' }],
  ['tg x = a', '0 < x < π', { 0: 'a ∈ {0}', 1: 'a ∈ (−∞; 0) ∪ (0; +∞)' }],
];

for (const [eq, cons, want] of PROBLEMS) {
  test(`число корней: ${eq}${cons ? `, ${cons}` : ''}`, () => {
    assert.deepEqual(table(eq, cons), Object.fromEntries(Object.entries(want)));
  });
}

test('ответ ЕГЭ одной строкой', () => {
  const r = sweep(compileProblem('(4^x - 3*2^x + 3a - a^2) sqrt(2 - x) = 0'));
  assert.equal(answer(r.segments, (n) => n === 2).text, 'a ∈ (−1; 0] ∪ {3/2} ∪ [3; 4)');
  assert.equal(answer(r.segments, (n) => n >= 1).text, 'a — любое число');
  assert.equal(answer(r.segments, (n) => n === 0).text, 'таких a нет');
});

test('уравнение без параметра', () => {
  const r = sweep(compileProblem('x^2 = 4'));
  assert.deepEqual(r.segments.map((s) => s.count), [2]);
});

// ─────────────────────────── системы с x и y ───────────────────────────
// Ответы получены графически: прямые, «уголки» и окружности на плоскости (x; y).

test('система: решения при одном a — точки (x; y)', () => {
  const P = compileAny('y = 1 - |x - a|\n|y| + x^2 - 2x = 0');
  assert.ok(P.system);
  const s = solveAny(P, 1);
  assert.equal(s.count, 3);
  const want = [[0, 0], [1, 1], [2, 0]];
  s.pts.forEach(([x, y], i) => { assert.ok(Math.abs(x - want[i][0]) < 1e-9 && Math.abs(y - want[i][1]) < 1e-9); });
  // x выражается проще, чем y: x = a — вертикальная прямая
  const Q = compileAny('x = a; x^2 + y^2 = 4');
  assert.equal(Q.solvedFor.v, 'x');
  assert.deepEqual(solveAny(Q, 1).pts.map(([x, y]) => [x, +y.toFixed(9)]), [[1, -1.732050808], [1, 1.732050808]]);
});

const SYSTEMS = [
  // «крыша» и «глаз» |y| = 2x − x²
  ['y = 1 - |x - a|, |y| + x^2 - 2x = 0', '', 3, 'a ∈ {3/4} ∪ {1} ∪ {5/4}'],
  // окружность и «уголок»: касание, вершина на окружности, четыре точки
  ['x^2 + y^2 = 1\ny = |x| + a', '', 2, 'a ∈ {−√2} ∪ (−1; 1)'],
  ['x^2 + y^2 = 1\ny = |x| + a', '', 3, 'a ∈ {−1}'],
  // окружность и квадрат |x| + |y| = 1
  ['x^2 + y^2 = a^2\n|x| + |y| = 1', '', 4, 'a ∈ {−1} ∪ {−√2/2} ∪ {√2/2} ∪ {1}'],
  ['x^2 + y^2 = a^2\n|x| + |y| = 1', '', 8, 'a ∈ (−1; −√2/2) ∪ (√2/2; 1)'],
  // две параллельные прямые x + y = ±√14 и окружность радиуса √(2(1 + a))
  ['x^2 + y^2 = 2(1 + a)\n(x + y)^2 = 14', '', 2, 'a ∈ {5/2}'],
  // неравенство — строкой системы или в поле условий
  ['y = x + a\nx^2 + y^2 = 4\ny >= 0', '', 1, 'a ∈ [−2; 2) ∪ {2√2}'],
  ['y = x + a\nx^2 + y^2 = 4', 'y >= 0', 2, 'a ∈ [2; 2√2)'],
  // совокупность y = x или y = x²: при малых a три корня в одной клетке сетки
  ['(y - x)(y - x^2) = 0\ny = a', '', 3, 'a ∈ (0; 1) ∪ (1; +∞)'],
  ['(y - x)(y - x^2) = 0\ny = a', '', 1, 'a ∈ (−∞; 0]'],
  // параболы y = x² − 2x и y = 4 − x² и прямая через (4; 0): четыре касания и две точки пересечения парабол.
  // При больших |a| корни x ~ ±a, слагаемые ~a⁴, и у корня разность «шумит» сильнее 10⁻⁶ — это не полюс
  ['y^2 + 2(x - 2)y + (x^2 - 4)(2x - x^2) = 0\ny = a(x - 4)', '', 3, 'a ∈ {−8 − 4√3} ∪ {−8 + 4√3} ∪ {−3/5} ∪ {0} ∪ {6 − 4√2} ∪ {6 + 4√2}'],
  ['y^2 + 2(x - 2)y + (x^2 - 4)(2x - x^2) = 0\ny = a(x - 4)', '', 4, 'a ∈ (−∞; −8 − 4√3) ∪ (−8 + 4√3; −3/5) ∪ (−3/5; 0) ∪ (0; 6 − 4√2) ∪ (6 + 4√2; +∞)'],
];

for (const [eq, cons, n, want] of SYSTEMS) {
  test(`система: ${eq.replace(/\n/g, '; ')}${cons ? `, ${cons}` : ''} — ровно ${n}`, () => {
    const r = sweep(compileAny(eq, cons));
    assert.equal(answer(r.segments, (c) => c === n).text, want);
  });
}

test('система: понятные ошибки', () => {
  assert.throws(() => compileAny('x + y = 1\nx - y = a\nx = 2'), /двух уравнений/);
  assert.throws(() => compileAny('x = a\nx^2 = 1'), /две неизвестные/);
  assert.throws(() => compileAny('sin(x + y) = a\nx^3 + y^3 = 1'), /выразить/);
  assert.throws(() => compileAny('x + y = a'), /второе уравнение/);
  assert.equal(countText(2, false, true), '2 решения');
  assert.equal(countText(0, false, true), 'решений нет');
});

test('линии рисуются графиками функций, где уравнение так выражается', () => {
  const kinds = (e) => { const P = compileAny(e); return (P.system ? P.forms : [P.planeForm]).map((f) => `${f.kind}${f.fns.length}`); };
  assert.deepEqual(kinds('y = 1 - |x - a|\n|y| + x^2 - 2x = 0'), ['y1', 'y2']);  // «глаз» — y = ±(2x − x²)
  assert.deepEqual(kinds('x = a; x^2 + y^2 = 4'), ['x1', 'y2']);                 // вертикальная прямая — x = a
  assert.deepEqual(kinds('|x^2 - 4x| = a'), ['y1']);                              // плоскость (x; a): a = |x² − 4x|
  assert.deepEqual(kinds('(4^x - 3*2^x + 3a - a^2)*sqrt(2 - x) = 0'), ['implicit0']); // — по точкам
  const eye = compileAny('y = 1 - |x - a|\n|y| + x^2 - 2x = 0').forms[1].fns;
  assert.deepEqual(eye.map((f) => f(1, 0)), [1, -1]);
  assert.ok(Number.isNaN(eye[0](3, 0)));  // вне «глаза» линии нет
});

// критическое a иррационально и найдено делением лишь до 10⁻¹¹: сливающиеся корни в нём — один корень
test('приближённая критическая точка: касание считается одним корнем', () => {
  const r = sweep(compileAny('x^2 = a^3 - 3', ''));
  assert.deepEqual(byCount(r.segments).map((b) => b.text), ['a ∈ (−∞; 1,4422)', 'a ∈ {1,4422}', 'a ∈ (1,4422; +∞)']);
  const s = sweep(compileAny('x^2 + y^2 = 1\ny = a^3 - 2', ''));
  assert.equal(answer(s.segments, (n) => n === 1).text, 'a ∈ {1} ∪ {1,4422}');
});

test('разбору не хватило вычислений — sweep сообщает partial (интерфейс тогда предупреждает)', () => {
  const P = compileProblem('x^2 = sin(a^3)');
  assert.equal(sweep(P, { budget: 200 }).partial, true);
  assert.equal(sweep(compileProblem('x^2 = a')).partial, false);
});

// ─────────────── периодические по a: ответ с k ∈ ℤ ───────────────

test('период по a: только sin, cos, tg, ctg от c·a + …', () => {
  const T = (eq, cons = '') => compileAny(eq, cons).period?.T;
  assert.ok(Math.abs(T('x^2 = sin(20a)') - Math.PI / 10) < 1e-12);
  assert.ok(Math.abs(T('tg(a) x = 1') - Math.PI) < 1e-12);
  assert.ok(Math.abs(T('x = sin(a) + cos(2a/3)') - 6 * Math.PI) < 1e-12);
  assert.ok(Math.abs(T('x^2+y^2=1\ny = sin(a)') - 2 * Math.PI) < 1e-12);
  assert.equal(T('x = sin(pi a)'), 2);
  for (const eq of ['sin(a x) = 1', 'x^2 = sin(a) + a', 'x = sin(a) + sin(pi a)', 'x^2 = a']) assert.equal(T(eq), undefined, eq);
  assert.equal(aPeriod([parseEquation('x = sin(a)').left]), null); // в левой части a нет — периода нет
});

test('kTerm: период → слагаемое с k', () => {
  assert.equal(kTerm('π/10'), 'πk/10');
  assert.equal(kTerm('2π'), '2πk');
  assert.equal(kTerm('π'), 'πk');
  assert.equal(kTerm('1'), 'k');
  assert.equal(kTerm('2'), '2k');
  assert.equal(kTerm('1/2'), 'k/2');
  assert.equal(kTerm('2π/3'), '2πk/3');
});

// ответы выведены вручную: x² = sin 20a — два корня при sin 20a > 0, один при sin 20a = 0, ни одного при < 0
const PERIODIC = [
  ['x^2 = sin(20a)', '', {
    0: 'a ∈ (−π/20 + πk/10; πk/10), k ∈ ℤ', 1: 'a = πk/20, k ∈ ℤ', 2: 'a ∈ (πk/10; π/20 + πk/10), k ∈ ℤ',
  }],
  // sin x = sin a на [0; π]: при sin a ∈ [0; 1) два корня (x = a и π − a, при sin a = 0 — концы 0 и π), при sin a = 1 — один
  ['sin(x) = sin(a)', '0 <= x <= pi', {
    0: 'a ∈ (−π + 2πk; 2πk), k ∈ ℤ', 1: 'a = π/2 + 2πk, k ∈ ℤ', 2: 'a ∈ [2πk; π/2 + 2πk) ∪ (π/2 + 2πk; π + 2πk], k ∈ ℤ',
  }],
  // tg a · x = 1: корня нет при tg a = 0 и там, где tg не определён
  ['tg(a) x = 1', '', { 0: 'a = πk/2, k ∈ ℤ', 1: 'a ≠ πk/2, k ∈ ℤ' }],
  ['x^2 = cos(a)', '', { 0: 'a ∈ (π/2 + 2πk; 3π/2 + 2πk), k ∈ ℤ', 1: 'a = π/2 + πk, k ∈ ℤ', 2: 'a ∈ (−π/2 + 2πk; π/2 + 2πk), k ∈ ℤ' }],
  // окружность и горизонтальная прямая y = sin a: касание при sin a = ±1
  ['x^2 + y^2 = 1\ny = sin(a)', '', { 1: 'a = π/2 + πk, k ∈ ℤ', 2: 'a ≠ π/2 + πk, k ∈ ℤ' }],
  // период π/500: точки узнаются как доли периода, а не через nice (там знаменатели до 60)
  ['x^2 + 1 = cos(1000a)', '', { 0: 'a ≠ πk/500, k ∈ ℤ', 1: 'a = πk/500, k ∈ ℤ' }],
  // arctg(17/12) = 0,9561334 и arccos(43/45) = 0,299258 близки к 7π/23 и 2π/21 — не должны за них сойти;
  // при a = −π/2 + πk tg не определён — корней нет, конец входит
  ['x^2 = tg(a) - 17/12', '', {
    0: 'a ∈ [−π/2 + πk; 0,9561 + πk), k ∈ ℤ', 1: 'a = 0,9561 + πk, k ∈ ℤ', 2: 'a ∈ (0,9561 + πk; π/2 + πk), k ∈ ℤ',
  }],
  ['x^2 = cos(a) - 43/45', '', {
    0: 'a ∈ (0,2993 + 2πk; 5,9839 + 2πk), k ∈ ℤ', 1: 'a ∈ {0,2993 + 2πk} ∪ {5,9839 + 2πk}, k ∈ ℤ', 2: 'a ∈ (−0,2993 + 2πk; 0,2993 + 2πk), k ∈ ℤ',
  }],
];

for (const [eq, cons, want] of PERIODIC) {
  test(`периодическая: ${eq.replace(/\n/g, '; ')}${cons ? `, ${cons}` : ''}`, () => {
    const r = sweep(compileAny(eq, cons));
    assert.equal(r.partial, false);
    assert.deepEqual(Object.fromEntries(byCount(r.segments, r.period).map((b) => [b.count, b.text])), want);
  });
}

test('периодический разбор: один период, концы с k', () => {
  const r = sweep(compileAny('x^2 = cos(a)', ''));
  assert.deepEqual(ordered(r.segments, r.period).map(rangeText), [
    '−π/2 + 2πk < a < π/2 + 2πk', 'a = π/2 + 2πk', 'π/2 + 2πk < a < 3π/2 + 2πk', 'a = 3π/2 + 2πk',
  ]);
});

test('аргумент функции без скобок: слитные множители — внутрь, до следующей функции или скобки с x', () => {
  const near = (src, want, x = 0.7, a = 1.3) => assert.ok(Math.abs(value(src, x, a) - want) < 1e-12, src);
  near('sin 2x', Math.sin(1.4));
  near('cos πx', Math.cos(0.7 * Math.PI));
  near('ln 2x', Math.log(1.4));
  near('sin ax', Math.sin(0.91));
  near('sin²2x', Math.sin(1.4) ** 2);
  near('sin 2x cos x', Math.sin(1.4) * Math.cos(0.7));
  near('sin 2(x+1)', Math.sin(3.4));
  near('sin x(x+1)', Math.sin(0.7) * 1.7);
  near('sin x/2', Math.sin(0.7) / 2);
  near('sin -x', -Math.sin(0.7));
  near('log_2 3x + log₂ 3x', 2 * Math.log2(2.1));
  near('log2(x)', Math.log2(0.7));
  near('√2x', Math.SQRT2 * 0.7);
  assert.equal(toHtml(parseEquation('sin x/2').left), '(sin <i>x</i>)/2'); // видно, что не sin(x/2)
  assert.equal(toHtml(parseEquation('1/2x').left), '(1/2)<i>x</i>');
});

test('модуль в модуле без пробелов и скобок', () => {
  assert.equal(value('|x^2-2|x|-3|', 1), 4);
  assert.equal(value('|2|x|-1|', -3), 5);
  assert.equal(value('|(2|x|-1)|', -3), 5);
  assert.equal(value('|1-2|x||', 3), 5);
  assert.equal(value('||x+2a|-3a|', 1, 2), 1);
  assert.equal(value('|x-a|x|-2a|', 1, 1), 2);
  // а это по-прежнему произведения
  assert.equal(value('|x||x-1|', 3), 6);
  assert.equal(value('|x-1|x|x+2|', 3), 30);
  assert.equal(value('|x|+2|x-1|', 3), 7);
});

test('русские буквы — и заглавные; неожиданный знак назван своим именем', () => {
  assert.equal(value('2Х + А', 1, 3), 5);
  assert.throws(() => parseEquation('x = = 1'), /Неожиданный знак «=»/);
});
