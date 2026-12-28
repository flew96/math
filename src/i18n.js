// Язык интерфейса. Русский текст пишется прямо в коде с меткой tx — он же служит ключом перевода:
//   tx`Точка ${a} лежит на прямой ${l}.`  →  ключ «Точка {0} лежит на прямой {1}.» в словаре en.js.
// Словарь подключает английская страница (en/…) — раньше остальных модулей, потому что многие строки
// (названия фигур и инструментов) вычисляются один раз при загрузке. Без словаря всё остаётся по-русски.

let dict = null;

export let lang = 'ru';
/** Десятичный знак: 2,5 и 2.5 */
export let DEC = ',';
/** Разделитель в координатах и промежутках: (1; 2) и (1, 2) — по-русски запятая занята дробью */
export let SEP = '; ';

/** Включить язык; зовёт словарь (en.js) при загрузке */
export function useLang(code, words) {
  lang = code; dict = words;
  DEC = '.'; SEP = ', ';
}

// Ключ перевода: подстановки заменены на {0}, {1}… Массив strings у каждой метки в коде свой и постоянный
const keys = new WeakMap();
function keyOf(strings) {
  if (!keys.has(strings)) keys.set(strings, strings.reduce((s, part, i) => `${s}{${i - 1}}${part}`));
  return keys.get(strings);
}

/**
 * tx`текст ${x}` — текст на языке страницы; tx(строка) — перевод готового русского слова.
 * Если одно русское слово переводится по-разному, в конце пишут пояснение для словаря: tx`Основание#перпендикуляра`.
 */
export function tx(strings, ...vals) {
  if (typeof strings === 'string') return dict?.[strings] ?? strings;
  const found = dict?.[keyOf(strings)];
  // строки может не быть в словаре только по недосмотру (за этим следит tests/i18n.test.mjs) — тогда по-русски
  if (found === undefined) return strings.map((part, i) => (i ? vals[i - 1] : '') + part.replace(/#[а-яё]+$/, '')).join('');
  return found.replace(/\{(\d+)\}/g, (_, i) => vals[i]);
}

/** Записанное раньше число — с десятичным знаком нынешнего языка (задачу могли сохранить на другом) */
export const localDec = (s) => String(s).replace(/(\d)[.,](?=\d)/g, `$1${DEC}`);
