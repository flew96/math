// Подбор размеров по условиям задачи: когда решения нет, пользователь получает понятную причину
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSolid, defaultSpec } from '../src/geom/solids.js';
import { UNIT, solveConds, buildSpec, alignSought, swapHeight } from '../src/geom/fit.js';
import { TASKS } from './fixtures/tasks.js';

const cube = (a = '2') => ({ ...defaultSpec('cube'), p: { ...defaultSpec('cube').p, a } });
const volume = (text, unknown = 'a') => ({ id: 'c1', key: 'figure|volume', deg: 3, text, unknown, target: { src: 'figure', key: 'volume' } });
// угол между скрещивающимися диагоналями граней AB₁ и BC₁ — всегда 60°, от ребра не зависит
const ANGLE_ITEMS = [{ id: 'i1', kind: 'angleLL', color: 0, refs: ['v0', 'v5', 'v1', 'v6'] }];
const angle = (text) => ({ id: 'c1', key: 'i1|0', deg: 'angle', text, unknown: 'a', target: { src: 'item', id: 'i1', idx: 0, word: 'Угол' } });

test('подбор: точное решение находится', () => {
  const r = solveConds(cube(), [], [volume('27')]);
  assert.equal(r.error, undefined);
  assert.equal(r.spec.p.a, '3');
});

test('подбор: отрицательное и нулевое значение', () => {
  for (const v of ['-5', '0']) assert.match(solveConds(cube(), [], [volume(v)]).error, /положительн/);
});

test('подбор: корень есть, но не записывается дробью или корнем из дроби', () => {
  // a³ = 2 → a = ∛2
  const r = solveConds(cube(), [], [volume('2')]);
  assert.match(r.error, /a ≈ 1,2599.*не записывается/);
});

test('подбор: условие не выполняется ни при каком значении', () => {
  assert.equal(solveConds(cube(), ANGLE_ITEMS, [angle('60')]).error, undefined, '60° выполняется всегда');
  assert.match(solveConds(cube(), ANGLE_ITEMS, [angle('45')]).error, /Не нашлось значения/);
});

test('подбор: несовместные условия с двумя неизвестными', () => {
  const ex = TASKS.find((e) => e.title.startsWith('Пирамида SABCD'));
  const { spec, items, conds } = structuredClone(ex.state);
  conds[0].text = '1000000';
  assert.match(solveConds(spec, items, conds).error, /Не удалось найти размеры/);
});

test('подбор: неверно поставленные условия', () => {
  const two = [volume('27'), { ...volume('27'), id: 'c2', key: 'figure|surface', deg: 2, target: { src: 'figure', key: 'surface' } }];
  assert.match(solveConds(cube(), [], two).error, /один и тот же размер/);
  assert.match(solveConds(cube(), [], [volume('27', 'h')]).error, /больше не задаётся/);
});

// ── смена данных размеров, когда другие размеры ищутся из условий ──

const pyramid = (p, more = {}) => ({ ...defaultSpec('pyramid'), ...more, p: { ...defaultSpec('pyramid').p, ...p } });

test('искомый размер следует за буквой данных: сторона стала числом — высота тоже', () => {
  // высота 4a√30 найдена из условия, а сторону сменили на 24: исправить высоту в поле нельзя, оно только для чтения
  const spec = pyramid({ a: '24', h: '4a√30' }), conds = [volume('100', 'h')];
  assert.throws(() => buildSolid(spec), /нельзя смешивать/);
  const next = alignSought(spec, conds);
  assert.equal(next.p.h, '4√30');
  assert.equal(buildSolid(next).unit, null);
  // и обратно: данные стали буквенными
  assert.equal(alignSought(pyramid({ a: '2a', h: '3' }), conds).p.h, '3a');
  // незаданный размер («?») — так же
  assert.equal(alignSought(pyramid({ a: '24', h: '2a' }, { free: ['h'] }), []).p.h, '2');
  // размер, который ввёл сам пользователь, не трогаем; нечего менять — тот же объект
  assert.equal(alignSought(spec, []), spec);
  assert.equal(alignSought(next, conds), next);
});

test('буква-масштаб найдена из условия, а размеры стали числами: фигура не растягивается, причина названа', () => {
  const conds = [volume('32', UNIT)], spec = { ...pyramid({ a: '2', h: '3' }), unitVal: '2' };
  assert.equal(buildSpec(spec, conds), spec);
  assert.match(solveConds(spec, [], conds).error, /букву-масштаб/);
});

test('«высотой ↔ боковым ребром»: условие и знак «?» переходят на новое поле', () => {
  const edge = (text, unknown) => ({ id: 'c1', key: 'figure|info:0', deg: 1, text, unknown, target: { src: 'figure', key: 'info:0' } });
  // ищем высоту по объёму → ищем ребро
  assert.equal(swapHeight(pyramid({}), [volume('12', 'h')], 'edge', '3').conds[0].unknown, 'l');
  assert.deepEqual(swapHeight(pyramid({}, { free: ['h'] }), [], 'edge', '3').spec.free, ['l']);
  // «ребро = 5, ищем высоту» → ребро теперь дано числом, условие больше не нужно
  assert.deepEqual(swapHeight(pyramid({}), [edge('5', 'h')], 'edge', '3').conds, []);
  // «ребро = 5, ищем сторону» при высоте 3 → «высота = 3, ищем сторону»: строка под фигурой теперь про высоту
  const { spec, conds } = swapHeight(pyramid({ a: '4√2', h: '3', l: '5' }), [edge('5', 'a')], 'edge', '3');
  assert.deepEqual([conds[0].text, conds[0].unknown], ['3', 'a']);
  assert.equal(solveConds(spec, [], conds).spec.p.a, '4√2');
});

test('подбор без Web Worker (старый браузер, Node) идёт на месте и даёт тот же ответ', async () => {
  const { solveInBackground } = await import('../src/ui/solver.js');
  assert.equal(typeof globalThis.Worker, 'undefined');
  const r = await solveInBackground(cube(), [], [volume('27')]);
  assert.equal(r.spec.p.a, '3');
});
