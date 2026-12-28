// Английская версия: у каждой строки есть перевод, страницы en/ собраны из нынешних русских, ответы те же, что по-русски
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { buildPages } from '../scripts/pages.mjs';

const root = new URL('..', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8').replace(/\r\n/g, '\n');

/** Шаблон, который начинается с src[i] (после открывающей кавычки `), → { parts, end } */
function template(src, i) {
  const parts = [''];
  for (; src[i] !== '`'; i++) {
    if (src[i] === '\\') parts[parts.length - 1] += src[i++] + src[i];
    else if (src[i] === '$' && src[i + 1] === '{') { i = substitution(src, i + 2); parts.push(''); } else parts[parts.length - 1] += src[i];
  }
  return { parts, end: i };
}
/** Конец подстановки ${…}: внутри бывают строки, скобки и другие шаблоны */
function substitution(src, i) {
  for (let depth = 0; ; i++) {
    const c = src[i];
    if (c === undefined) throw new Error('шаблон не закрыт');
    if (c === '`') i = template(src, i + 1).end;
    else if (c === '\'' || c === '"') { for (i++; src[i] !== c; i++) if (src[i] === '\\') i++; }
    else if (c === '{') depth++;
    else if (c === '}' && depth-- === 0) return i;
  }
}
/** Ключи всех меток tx`…` в тексте модуля */
function keysOf(src) {
  return [...src.matchAll(/\btx`/g)].map((m) => {
    const { parts } = template(src, m.index + m[0].length);
    return parts.map((p) => new Function(`return \`${p}\``)()).reduce((s, p, i) => `${s}{${i - 1}}${p}`);
  });
}

const sources = readdirSync(new URL('src', root), { recursive: true }).map((f) => `src/${String(f).replaceAll('\\', '/')}`)
  .filter((f) => f.endsWith('.js') && f !== 'src/en.js' && f !== 'src/i18n.js');
// словарь включает английский при загрузке — здесь нужен только его текст
const { words } = await import('../src/en.js');

test('перевод: разбор меток', () => {
  assert.deepEqual(keysOf('tx`Точка ${a.b({ c: "}" })} и ${x ? tx`вот ${y}` : ``}.`'), ['Точка {0} и {1}.', 'вот {0}']);
});

test('перевод: у каждой строки в коде он есть, лишних нет', () => {
  const used = new Set(sources.flatMap((f) => keysOf(read(f))));
  assert.ok(used.size > 600, `меток найдено подозрительно мало: ${used.size}`);
  assert.deepEqual([...used].filter((k) => !(k in words)), [], 'добавьте перевод в src/en.js');
  assert.deepEqual(Object.keys(words).filter((k) => !used.has(k)), [], 'этих строк в коде больше нет — удалите их из src/en.js');
});

test('перевод: без кириллицы, с теми же подстановками', () => {
  const marks = (s) => [...new Set(s.match(/\{\d+\}/g))].sort();
  for (const [ru, en] of Object.entries(words)) {
    assert.doesNotMatch(en, /[а-яё«»№]/i, ru);
    assert.deepEqual(marks(en), marks(ru), ru);
  }
});

test('страницы en/ собраны из нынешних русских (npm run pages)', () => {
  for (const [path, html] of Object.entries(buildPages())) assert.ok(read(path) === html, `${path} устарела — запустите npm run pages`);
});

test('по-английски те же ответы, что по-русски', async () => {
  const run = promisify(execFile), dump = fileURLToPath(new URL('fixtures/dump.mjs', import.meta.url));
  const [ru, en] = (await Promise.all([[], ['en']].map((args) => run(process.execPath, [dump, ...args], { maxBuffer: 2 ** 26 })))).map((r) => {
    assert.equal(r.stderr, '');
    return JSON.parse(r.stdout);
  });
  // русская запись чисел и функций → английская
  const NAMES = { tg: 'tan', ctg: 'cot', arctg: 'arctan', arcctg: 'arccot', lg: 'log₁₀' };
  const local = (s) => s.replace(/(\d),(?=\d)/g, '$1.').replace(/(?<!&[lg]t); /g, ', ').replace(/\b(arcc?tg|c?tg|lg)\b/g, (m) => NAMES[m]);
  const numbers = (s) => (local(s).match(/\d+(\.\d+)?/g) || []).sort().join(' ');
  let count = 0;
  const same = (a, b, path) => {
    if (a && typeof a === 'object') {
      assert.deepEqual(Object.keys(b ?? {}), Object.keys(a), path);
      for (const k of Object.keys(a)) same(a[k], b[k], `${path}.${k}`);
    } else if (typeof a !== 'string') assert.equal(b, a, path);
    else {
      count++;
      // в кавычках — то, что ввёл человек
      assert.doesNotMatch(b.replace(/“[^”]*”/g, ''), /[а-яё«»№]|undefined|NaN/i, path);
      if (/[а-яё]/i.test(a)) assert.equal(numbers(b), numbers(a), `${path}: ${a} → ${b}`);
      else assert.equal(b, local(a), path);
    }
  };
  // введённое человеком остаётся как есть
  for (const d of [ru, en]) { for (const t of d.tasks) delete t.p.pts; d.input = d.input.filter((s) => !/^(tg|2,5)/.test(s)); }
  same(ru, en, 'ответы');
  assert.ok(count > 5000, `строк подозрительно мало: ${count}`);
  for (const t of en.tasks) assert.ok(t.status.every(Boolean), 'условие, записанное по-русски, не выполнено в английской версии');
});
