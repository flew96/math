// Английские страницы en/… из русских: npm run pages. Правим только русские страницы, потом запускаем этот скрипт.
// Русский кусок страницы → английский; длинные куски важнее коротких. Если что-то осталось без перевода
// или перевод больше не нужен, скрипт останавливается с ошибкой. То же проверяет tests/i18n.test.mjs.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

/** Русская страница → адрес русской версии с английской */
export const PAGES = { 'index.html': '../', 'stereo/index.html': '../../stereo/', 'params/index.html': '../../params/' };

const WORDS = {
  // общее
  'Все разделы': 'All sections',
  'Тетрадь — все разделы': 'Notebook: all sections',
  'Тетрадь': 'Notebook',
  'Разделы': 'Sections',
  'Стереометрия <span>№14': 'Solid geometry <span>#14',
  'Параметры <span>№18': 'Parameters <span>#18',
  'Ссылка': 'Link',
  'Сообщить о баге или предложить улучшение': 'Report a bug or suggest an improvement',
  'Баг / идея': 'Bug / idea',
  'Вид чертежа': 'View of the drawing',

  // главная
  'Тетрадь — помощник к ЕГЭ по профильной математике': 'Notebook: solid geometry and equations with a parameter',
  'Интерактивные чертежи и графики к задачам второй части ЕГЭ по профильной математике: стереометрия (№14) и задачи с параметром (№18).': 'Interactive drawings and graphs for solid geometry problems and equations with a parameter, with exact answers. Made for problems 14 and 18 of the Russian Unified State Exam (EGE) in advanced math.',
  'Помощник к ЕГЭ по профильной математике. Задачи второй части, которые решают «картинкой», здесь можно покрутить, подвигать и проверить.': 'Some math problems are best solved with a picture. Here you can turn that picture around, move it and check your answer. Made for the Russian Unified State Exam (EGE) in advanced math, and useful for any geometry or algebra course.',
  'Задание 14': 'Problem 14',
  'Стереометрия': 'Solid geometry',
  'Конструктор «Грани»: сечения методом следов, перпендикуляры, вписанные и описанные сферы, расстояния и углы. Ответы точные — дробями и корнями, с решением методом координат.': 'The “Facets” builder: sections by the method of traces, perpendiculars, inscribed and circumscribed spheres, distances and angles. Answers are exact, with fractions and roots, and come with a solution by coordinates.',
  'Задание 18': 'Problem 18',
  'Параметры': 'Parameters',
  'Впишите уравнение с параметром <i>a</i> — программа покажет, при каких <i>a</i> сколько корней, нарисует графики и плоскость (<i>x</i>; <i>a</i>) и выпишет ответ, как его пишут на ЕГЭ.': 'Enter an equation with a parameter <i>a</i>: the program shows how many roots it has for each <i>a</i>, draws the graphs and the (<i>x</i>, <i>a</i>) plane, and writes out the answer the way you would on an exam.',
  'Работает прямо в браузере, ничего ставить не нужно.': 'Runs right in the browser, nothing to install.',
  'Исходный код': 'Source code',

  // стереометрия: шапка и меню
  'Грани — стереометрия · Тетрадь': 'Facets: solid geometry · Notebook',
  'Скопировать ссылку на эту задачу': 'Copy a link to this problem',
  'Файл': 'File',
  'Сохранить задачу': 'Save problem',
  'Открыть задачу…': 'Open problem…',
  'Для документа или сообщения': 'For a document or a message',
  'Чертёж картинкой (PNG)': 'Drawing as an image (PNG)',
  'Для печати и редактирования': 'For printing and editing',
  'Чертёж в векторе (SVG)': 'Drawing as vectors (SVG)',

  // стереометрия: чертёж и панели
  'чертёж': 'drawing',
  'Чертёж фигуры. Стрелки поворачивают его, плюс и минус меняют масштаб, ноль возвращает исходный вид': 'Drawing of the solid. Arrow keys rotate it, plus and minus zoom, zero restores the original view',
  'Тяните — вращение, колесо — масштаб': 'Drag to rotate, scroll to zoom',
  'Ведите пальцем — вращение, двумя пальцами — масштаб': 'Drag to rotate, pinch to zoom',
  'Фигура': 'Solid',
  'Фигура и размеры': 'Solid and dimensions',
  'Результаты': 'Results',
  'Очистить': 'Clear',
  'Отменить (Ctrl+Z)': 'Undo (Ctrl+Z)',
  'Отменить': 'Undo',
  'Повторить (Ctrl+Shift+Z)': 'Redo (Ctrl+Shift+Z)',
  'Повторить': 'Redo',
  'Построения': 'Constructions',
  'Что показывать на чертеже': 'What to show in the drawing',
  'Вид': 'View',
  'Насколько плотно закрашены грани': 'How opaque the faces are',
  'Грани <input': 'Faces <input',
  'Невидимые линии': 'Hidden lines',
  'Подписи': 'Labels',
  'Развёртка поверхности': 'Net of the surface',
  'Развёртка': 'Net',
  'Отдалить (−)': 'Zoom out (−)',
  'Отдалить': 'Zoom out',
  'Приблизить (+)': 'Zoom in (+)',
  'Приблизить': 'Zoom in',
  'Исходный вид (0)': 'Original view (0)',
  'Исходный вид': 'Original view',
  'Закрыть': 'Close',

  // стереометрия: сообщение об ошибке
  'Баг или идея': 'Bug or idea',
  'Что это': 'What is it',
  'Баг — что-то работает не так': 'Bug: something works incorrectly',
  'Улучшение — идея, чего не хватает': 'Improvement: an idea of what is missing',
  'Коротко': 'In short',
  'Например: не решается задача с HA и HC': 'For example: a problem with HA and HC is not solved',
  'Подробнее': 'Details',
  'Что делали, что ожидали и что получилось — или как должно работать': 'What you did, what you expected and what happened, or how it should work',
  'Приложить ссылку на текущую задачу (фигура, построения и условия)': 'Attach a link to the current problem (solid, constructions and conditions)',
  'Откроется страница GitHub с уже заполненным сообщением — останется нажать «Create». Нужен аккаунт GitHub; сообщение будет видно всем.': 'A GitHub page will open with the message already filled in: just press “Create”. You need a GitHub account; the message will be public.',
  'Открыть на GitHub': 'Open on GitHub',

  // параметры: шапка и уравнение
  'Параметры — число корней в зависимости от a · Тетрадь': 'Parameters: number of roots depending on a · Notebook',
  'Задачи с параметром (№18 ЕГЭ): впишите уравнение с x и a или систему с x, y и a — программа покажет, при каких a сколько решений, и нарисует графики.': 'Problems with a parameter: enter an equation in x and a, or a system in x, y and a, to see how many solutions it has for each a, with graphs.',
  'Скопировать ссылку на это уравнение': 'Copy a link to this equation',
  'Сохранить чертёж картинкой': 'Save the drawing as an image',
  'Уравнение</h2>': 'Equation</h2>',
  'Добавить уравнение — получится система с неизвестными x и y': 'Add an equation to make a system with unknowns x and y',
  '+ уравнение': '+ equation',
  'Уравнение с неизвестным x и параметром a; для системы — каждое уравнение с новой строки': 'Equation with unknown x and parameter a; for a system, put each equation on its own line',
  'Где ищем корни <small>— если не на всей прямой</small>': 'Where to look for roots <small>(if not everywhere)</small>',
  'например 0': 'for example 0',
  'Как записывать': 'How to write it',
  'Неизвестное — <code>x</code>, параметр — <code>a</code>. Знак умножения можно не писать:': 'The unknown is <code>x</code>, the parameter is <code>a</code>. You can leave out the multiplication sign:',
  'Степень — <code>x^2</code> или <code>x²</code>, модуль — <code>|x - a|</code>, корень — <code>sqrt(x+1)</code> или <code>√x</code>.': 'Power: <code>x^2</code> or <code>x²</code>; absolute value: <code>|x - a|</code>; root: <code>sqrt(x+1)</code> or <code>√x</code>.',
  'Логарифмы — <code>log_2(x)</code>, <code>log_(a)(x)</code>, <code>ln x</code>, <code>lg x</code>; ещё <code>sin</code>, <code>cos</code>, <code>tg</code>, <code>ctg</code>, <code>arcsin</code>,': 'Logarithms: <code>log_2(x)</code>, <code>log_(a)(x)</code>, <code>ln x</code>, <code>lg x</code> (base 10); also <code>sin</code>, <code>cos</code>, <code>tan</code>, <code>cot</code>, <code>arcsin</code>,',
  'Где ищем корни: <code>x >= 0</code>, <code>0 <= x <= 2π</code>, <code>x != 1</code> — через запятую несколько.': 'Where to look for roots: <code>x >= 0</code>, <code>0 <= x <= 2π</code>, <code>x != 1</code>; separate several with commas.',
  'Система — каждое уравнение с новой строки, неизвестные <code>x</code> и <code>y</code>: <code>y = 1 - |x - a|</code> и <code>|y| + x^2 - 2x = 0</code>. Неравенства системы (<code>y >= 0</code>) — тоже строкой или в поле условий.': 'For a system, put each equation on its own line and use the unknowns <code>x</code> and <code>y</code>: <code>y = 1 - |x - a|</code> and <code>|y| + x^2 - 2x = 0</code>. Inequalities (<code>y >= 0</code>) also go on their own line or in the conditions field.',

  // параметры: ползунок и чертёж
  'Параметр <i': 'Parameter <i',
  'Значение a — число или выражение, например 2√2': 'Value of a: a number or an expression, such as 2√2',
  'Можно вписать точно: 1/4, 2√2, -π/3': 'You can enter it exactly: 1/4, 2√2, -π/3',
  'Прокрутить a от левого конца к правому': 'Run a from the left end to the right end',
  'Прокрутить a': 'Run a',
  'Значение a': 'Value of a',
  'от <input': 'from <input',
  'до <input': 'to <input',
  'Левый конец ползунка': 'Left end of the slider',
  'Правый конец ползунка': 'Right end of the slider',
  'Графики частей': 'Graphs of both sides',
  'Плоскость (x; a)': '(x, a) plane',
  'Плоскость (<i>x</i>; <i>a</i>)': '(<i>x</i>, <i>a</i>) plane',
  'Чертёж: графики частей уравнения, множество решений на плоскости (x; a) или линии системы на плоскости (x; y). Стрелки сдвигают, плюс и минус меняют масштаб, ноль — вписать': 'Drawing: graphs of both sides of the equation, the solution set in the (x, a) plane, or the curves of the system in the (x, y) plane. Arrow keys pan, plus and minus zoom, zero fits the view',
  'Тяните — сдвиг, колесо — масштаб, двойной щелчок — вписать': 'Drag to pan, scroll to zoom, double-click to fit',
  'Ведите пальцем — сдвиг, двумя пальцами — масштаб': 'Drag to pan, pinch to zoom',
  'Показать главное: корни и особые значения (или двойной щелчок по чертежу)': 'Show what matters: roots and special values (or double-click the drawing)',
  'Вписать</button>': 'Fit</button>',

  // параметры: результаты
  'При <i>a</i> = …': 'At <i>a</i> = …',
  'Число <span class="noun-gen">корней</span> в зависимости от <i>a</i>': 'Number of <span class="noun-gen">roots</span> depending on <i>a</i>',
  'Ответ на вопрос задачи': 'Answer to the problem',
  'Все <i>a</i>, при которых <span id="q-what">уравнение</span> имеет': 'All <i>a</i> for which <span id="q-what">the equation</span> has',
  'Сколько корней': 'How many roots',
  'ровно': 'exactly',
  'не менее': 'at least',
  'не более': 'at most',
  'не имеет корней': 'no roots',
  'бесконечно много корней': 'infinitely many roots',
  'Число корней': 'Number of roots',
  'корня': 'roots',
  'Скопировать ответ': 'Copy the answer',
  'Не хватило вычислений: часть особых значений <i>a</i> найдена лишь приближённо, и ответ может быть неточным. Проверьте его решением.': 'The calculation limit was reached: some special values of <i>a</i> were found only approximately, so the answer may be inexact. Check it by solving the problem.',
  'Считается численно: корни ищутся на сетке от −10⁹ до 10⁹ с уточнением, значения <i>a</i> перебираются от −1000 до 1000, а если <i>a</i> стоит только под sin, cos, tg, ctg — на одном периоде, и ответ пишется с <i>k</i> ∈ ℤ. Систему программа решает подстановкой: выражает <i>y</i> (или <i>x</i>) из одного уравнения и подставляет в другое. Особые значения <i>a</i> программа узнаёт как точные числа (1/4, 2√2, π/2) по их десятичной записи — в решении их нужно получить и обосновать самому.': 'The calculation is numerical: roots are searched for on a grid from −10⁹ to 10⁹ and then refined, and values of <i>a</i> are tried from −1000 to 1000; if <i>a</i> appears only inside sin, cos, tan or cot, one period is enough and the answer is written with <i>k</i> ∈ ℤ. Systems are solved by substitution: <i>y</i> (or <i>x</i>) is expressed from one equation and substituted into the other. Special values of <i>a</i> are recognized as exact numbers (1/4, 2√2, π/2) from their decimals; in your own solution you have to derive and justify them.',
};

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const anyWord = new RegExp(`(?<![а-яёА-ЯЁ])(?:${Object.keys(WORDS).sort((a, b) => b.length - a.length).map(escapeRe).join('|')})(?![а-яёА-ЯЁ])`, 'g');

/** Все английские страницы: { путь: текст } */
export function buildPages() {
  const out = {}, used = new Set();
  for (const [path, home] of Object.entries(PAGES)) {
    let html = readFileSync(join(root, path), 'utf8').replace(/\r\n/g, '\n');
    html = html
      .replace('<html lang="ru">', '<html lang="en">')
      // старые ссылки на задачи (#s=…) вели только на русскую главную
      .replace(/ {2}<script>\n[\s\S]*?<\/script>\n/, '')
      .replace(/<a class="lang"[^>]*>EN<\/a>/, `<a class="lang" href="${home}" hreflang="ru" lang="ru" title="@@" aria-label="@@">RU</a>`)
      .replace(/(href|src)="((?:\.\.\/)*)src\//g, '$1="../$2src/')
      .replace('golos-text-cyrillic', 'golos-text-latin')
      .replace(/( *)<script type="module" src="((?:\.\.\/)+)src\/[^"]*app\.js"><\/script>/, '$1<script type="module" src="$2src/en.js"></script>\n$&')
      .replace(anyWord, (m) => { used.add(m); return WORDS[m]; });
    const left = html.match(/[^<>"\n]*[а-яё№«»][^<>"\n]*/gi);
    if (left) throw new Error(`${path}: нет перевода для «${left.join('», «')}» — добавьте его в scripts/pages.mjs`);
    out[`en/${path}`] = html.replaceAll('@@', 'Русская версия');
  }
  const extra = Object.keys(WORDS).filter((k) => !used.has(k));
  if (extra.length) throw new Error(`Переводы в scripts/pages.mjs больше не нужны: «${extra.join('», «')}»`);
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  for (const [path, html] of Object.entries(buildPages())) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), html);
    console.log(path);
  }
}
