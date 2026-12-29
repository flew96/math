// Формулы с неизвестными x, y и параметром a: разбор текста, запись «как в тетради» и быстрая функция для счёта.
//
// Понимает то, что пишут в задачах ЕГЭ: 2x, (x-1)(x+2), x², |x - a|, √(x+3), sqrt x, log_2(x), log_(a)(x),
// log(2, x), ln, lg, sin²x, sin 2x, tg, ctg, arcsin…, e, π, min, max. Русские «а» и «х» тоже понимаются.
// Область определения считается точно так, как в школе: корень — из неотрицательного, логарифм — из
// положительного, знаменатель не ноль. Для этого функция принимает третий аргумент t — допуск на границе.

import { tx, DEC, SEP } from '../i18n.js';

const FUNCS = {
  sqrt: 1, abs: 1, sin: 1, cos: 1, tg: 1, tan: 1, ctg: 1, cot: 1, arcsin: 1, arccos: 1, arctg: 1, arctan: 1,
  arcctg: 1, arccot: 1, ln: 1, lg: 1, log: 0, exp: 1, sgn: 1, sign: 1, min: 2, max: 2, cbrt: 1,
};
const ALIAS = { tan: 'tg', cot: 'ctg', arctan: 'arctg', arccot: 'arcctg', sign: 'sgn' };
// как функции называются на языке страницы: tg или tan
const FN_TEXT = { tg: tx`tg`, ctg: tx`ctg`, arctg: tx`arctg`, arcctg: tx`arcctg`, lg: tx`lg` };
const fnText = (f) => FN_TEXT[f] || f;
const NAMES = [...Object.keys(FUNCS), 'pi'].sort((p, q) => q.length - p.length);
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹', SUBS = '₀₁₂₃₄₅₆₇₈₉'; // x², log₂ x
const LOOKALIKE = { а: 'a', х: 'x', у: 'y', е: 'e' }; // русские буквы, неотличимые от нужных латинских
const SIGN = { '<': '<', '>': '>', '<=': '≤', '>=': '≥', '!=': '≠', '=': '=' };
const CMP = { '<': '<', '>': '>', '<=': '<=', '>=': '>=', '≤': '<=', '≥': '>=', '!=': '!=', '≠': '!=', '=': '=' };

export class ExprError extends Error {
  constructor(msg, at) { super(msg); this.at = at; }
}

// ─────────────────────────────── лексемы ───────────────────────────────

function tokenize(src) {
  const out = [];
  const s = src.replace(/[ахуе]/gi, (c) => LOOKALIKE[c.toLowerCase()]).replace(/[−–—]/g, '-').replace(/[·×∙⋅]/g, '*').replace(/÷/g, '/');
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    const at = i;
    // число: 2, 0.5, 0,5 (запятая — только между цифрами без пробела), .5
    let m = /^(\d+(?:[.,]\d+)?|\.\d+)/.exec(s.slice(i));
    if (m) {
      // «max(1,2)»: запятая между цифрами внутри функции двух аргументов — разделитель, а не дробь
      let raw = m[1];
      if (raw.includes(',') && insideTwoArg(out)) raw = raw.slice(0, raw.indexOf(','));
      out.push({ t: 'num', v: Number(raw.replace(',', '.')), at });
      i += raw.length;
      continue;
    }
    const small = SUP.includes(c) ? SUP : SUBS.includes(c) ? SUBS : null;
    if (small) {
      let digits = '';
      while (i < s.length && small.includes(s[i])) digits += small.indexOf(s[i++]);
      out.push({ t: small === SUP ? '^' : '_', at }, { t: 'num', v: Number(digits), at });
      continue;
    }
    if (c === 'π') { out.push({ t: 'const', v: 'pi', at }); i++; continue; }
    if (c === '√' || c === '∛') { out.push({ t: 'func', v: c === '√' ? 'sqrt' : 'cbrt', at }); i++; continue; }
    if (/[a-z]/i.test(c)) {
      const rest = s.slice(i).toLowerCase();
      const name = NAMES.find((n) => rest.startsWith(n));
      if (name) {
        const f = ALIAS[name] || name;
        out.push(name === 'pi' ? { t: 'const', v: 'pi', at } : { t: 'func', v: f, at });
        i += name.length;
        continue;
      }
      const ch = c.toLowerCase();
      if (ch === 'x' || ch === 'y' || ch === 'a') out.push({ t: 'var', v: ch, at });
      else if (ch === 'e') out.push({ t: 'const', v: 'e', at });
      else throw new ExprError(tx`Непонятная буква «${c}»: неизвестные — x и y, параметр — a`, at);
      i++;
      continue;
    }
    m = /^(<=|>=|!=|[<>≤≥≠=])/.exec(s.slice(i));
    if (m) { out.push({ t: 'cmp', v: CMP[m[1]], at }); i += m[1].length; continue; }
    if ('+-*/:^()|,;_{}[]'.includes(c)) {
      const t = c === ':' ? '/' : c === '[' ? '(' : c === ']' ? ')' : c;
      out.push({ t, at });
      i++;
      continue;
    }
    throw new ExprError(tx`Непонятный знак «${c}»`, at);
  }
  out.push({ t: 'end', at: s.length });
  return out;
}

/** Последняя незакрытая скобка открыта после min, max или log? */
function insideTwoArg(toks) {
  let depth = 0;
  for (let k = toks.length - 1; k >= 0; k--) {
    if (toks[k].t === ')') depth++;
    else if (toks[k].t === '(') {
      if (depth === 0) return toks[k - 1]?.t === 'func' && ['min', 'max', 'log'].includes(toks[k - 1].v);
      depth--;
    }
  }
  return false;
}

// ─────────────────────────────── разбор ───────────────────────────────
// Узлы: {k:'num', v} {k:'var', v:'x'|'a'} {k:'const', v:'pi'|'e'} {k:'neg', a} {k:'+'|'-'|'*'|'/'|'^', a, b}
// {k:'fn', f, args:[…]}  {k:'abs', a}

const constant = (n) => !uses(n, 'x') && !uses(n, 'y') && !uses(n, 'a');

class Parser {
  /** opens — номера черт «|», которые открывают вложенный модуль, хотя могли бы закрыть внешний (см. parse) */
  constructor(toks, opens) {
    this.toks = toks; this.i = 0;
    this.absDepth = 0; // сколько модулей открыто внутри текущей скобки
    this.opens = opens; this.unsure = []; // черты, которые можно понять двояко
    this.odd = 0; // сколько модулей выглядят странно: |−3|, |2|
  }
  get peek() { return this.toks[this.i]; }
  next() { return this.toks[this.i++]; }
  expect(t, msg) {
    if (this.peek.t !== t) throw new ExprError(msg, this.peek.at);
    return this.next();
  }

  expr() {
    let left = this.term();
    while (this.peek.t === '+' || this.peek.t === '-') {
      const op = this.next().t;
      left = { k: op, a: left, b: this.term() };
    }
    return left;
  }

  /** Может ли здесь начаться множитель — для умножения без знака: 2x, x(x+1), (x-1)(x+2), 3√x */
  startsFactor() {
    const t = this.peek.t;
    if (t === 'num' || t === 'var' || t === 'const' || t === 'func' || t === '(' || t === '{') return true;
    // «|» после множителя внутри модуля обычно закрывает его, снаружи — открывает новый: |x||x-1|
    if (t !== '|') return false;
    if (this.absDepth === 0) return true;
    if (!this.unsure.includes(this.i)) this.unsure.push(this.i);
    return this.opens.has(this.i);
  }
  /** Внутри скобок черта не может закрыть модуль, открытый снаружи: |(2|x| - 1)| */
  nested(parseInside) {
    const outer = this.absDepth;
    this.absDepth = 0;
    const r = parseInside();
    this.absDepth = outer;
    return r;
  }

  term() {
    let left = this.unary();
    for (;;) {
      if (this.peek.t === '*' || this.peek.t === '/') {
        const op = this.next().t;
        left = { k: op, a: left, b: this.unary() };
      } else if (this.startsFactor()) {
        left = { k: '*', a: left, b: this.power() };
      } else return left;
    }
  }

  unary() {
    if (this.peek.t === '-') { this.next(); return { k: 'neg', a: this.unary() }; }
    if (this.peek.t === '+') { this.next(); return this.unary(); }
    return this.power();
  }

  power() {
    const base = this.primary();
    if (this.peek.t === '^') { this.next(); return { k: '^', a: base, b: this.unary() }; }
    return base;
  }

  primary() {
    const tok = this.peek;
    switch (tok.t) {
      case 'num': this.next(); return { k: 'num', v: tok.v };
      case 'var': this.next(); return { k: 'var', v: tok.v };
      case 'const': this.next(); return { k: 'const', v: tok.v };
      case '(': case '{': {
        this.next();
        const e = this.nested(() => this.expr());
        this.expect(tok.t === '(' ? ')' : '}', tx`Не хватает закрывающей скобки`);
        return e;
      }
      case '|': {
        this.next();
        this.absDepth++;
        const signed = this.peek.t === '-' || this.peek.t === '+';
        const e = this.expr();
        this.absDepth--;
        if (signed || constant(e)) this.odd++;
        this.expect('|', tx`Не хватает закрывающей черты модуля «|»`);
        return { k: 'abs', a: e };
      }
      case 'func': return this.call();
      case 'end': throw new ExprError(tx`Формула оборвалась — чего-то не хватает в конце`, tok.at);
      default: throw new ExprError(tx`Неожиданный знак «${tok.t === 'cmp' ? SIGN[tok.v] : tok.t}»`, tok.at);
    }
  }

  /**
   * Аргумент функции без скобок: sin x, sin 2x, cos πx, ln 2ax, sin 2(x+1), sin -x. Множители, записанные слитно,
   * относятся к аргументу до знака действия, до следующей функции и — если неизвестное уже было — до скобки:
   * sin 2x cos x = sin(2x)·cos x, sin x(x+1) = sin(x)·(x+1).
   */
  bareArg() {
    if (this.peek.t === '-') { this.next(); return { k: 'neg', a: this.bareArg() }; }
    let left = this.power();
    for (;;) {
      const t = this.peek.t, inner = t === 'num' || t === 'var' || t === 'const';
      if (!inner && !(constant(left) && (t === '(' || t === '{' || t === '|') && this.startsFactor())) return left;
      left = { k: '*', a: left, b: this.power() };
    }
  }

  /** sin x, sin(x), sin²x, sin^2(x), √x, log_2(x), log_(a+1) x, log(2, x), max(x, a) */
  call() {
    const tok = this.next();
    let f = tok.v, base = null, pow = null;
    if (f === 'log' && this.peek.t === '_') {
      this.next();
      base = this.peek.t === 'num' ? { k: 'num', v: this.next().v } : this.primary();
    } else if (f === 'log' && this.peek.t === 'num') base = { k: 'num', v: this.next().v }; // log2(x): без основания логарифма не бывает
    if (this.peek.t === '^' && f !== 'sqrt') { this.next(); pow = this.primary(); }
    let args;
    if (this.peek.t === '(') {
      this.next();
      args = this.nested(() => {
        const list = [this.expr()];
        while (this.peek.t === ',' || this.peek.t === ';') { this.next(); list.push(this.expr()); }
        return list;
      });
      this.expect(')', tx`Не хватает закрывающей скобки после аргументов функции`);
    } else {
      const root = f === 'sqrt' || f === 'cbrt'; // черту корня текстом не показать: √2x — это √2 · x
      if (!['|', ...(root ? [] : ['-'])].includes(this.peek.t) && !this.startsFactor()) throw new ExprError(tx`После ${fnText(f)} нужен аргумент`, this.peek.at);
      args = [root ? this.power() : this.bareArg()];
    }
    let node;
    if (f === 'log') {
      if (base) {
        if (args.length !== 1) throw new ExprError(tx`log_b(x) — один аргумент после основания`, tok.at);
        node = { k: 'fn', f: 'log', args: [base, args[0]] };
      } else if (args.length === 2) node = { k: 'fn', f: 'log', args };
      else throw new ExprError(tx`У логарифма нужно основание: log_2(x) или log(2, x); натуральный — ln x, десятичный — lg x`, tok.at);
    } else {
      const want = FUNCS[f];
      if (args.length !== want) throw new ExprError(want === 1 ? tx`У ${fnText(f)} один аргумент` : tx`У ${fnText(f)} два аргумента`, tok.at);
      node = { k: 'fn', f, args };
    }
    return pow ? { k: '^', a: node, b: pow } : node;
  }
}

/**
 * Разбор текста функцией read(parser). Черта «|» после множителя внутри модуля двусмысленна: в |x||x-1| она закрывает
 * модуль, а в |x² - 2|x| - 3| — открывает вложенный. Сначала считаем её закрывающей; если так не разбирается или
 * выходит бессмыслица вроде |−3|, пробуем открывать.
 */
function parse(src, read) {
  const toks = tokenize(src);
  let best = null, failed = null;
  const queue = [new Set()];
  for (let n = 0; n < queue.length && n < 300; n++) {
    const opens = queue[n], p = new Parser(toks, opens);
    try {
      const value = read(p);
      if (!best || p.odd < best.odd) best = { value, odd: p.odd };
      if (!p.odd) break;
    } catch (e) {
      if (!(e instanceof ExprError)) throw e;
      failed ??= e;
    }
    const last = Math.max(-1, ...opens);
    for (const i of p.unsure) if (i > last) queue.push(new Set([...opens, i]));
  }
  if (!best) throw failed;
  return best.value;
}

/** Выражение без знаков сравнения */
export function parseExpr(src) {
  return parse(src, (p) => {
    const e = p.expr();
    if (p.peek.t !== 'end') throw new ExprError(p.peek.t === 'cmp' ? tx`Здесь не нужен знак сравнения` : tx`Лишнее в конце: «${src.slice(p.peek.at)}»`, p.peek.at);
    return e;
  });
}

/** Число, записанное формулой без x и a: «2√2», «1/4», «-π/3» → значение */
export function evalConst(src) {
  const e = parseExpr(src);
  if (uses(e, 'x') || uses(e, 'y') || uses(e, 'a')) throw new ExprError(tx`Здесь нужно число, без x, y и a`, 0);
  const v = build(js(e))(0, 0, 0);
  if (!Number.isFinite(v)) throw new ExprError(tx`Это выражение не имеет значения`, 0);
  return v;
}

/** Уравнение «левая = правая» или просто выражение (тогда «= 0») → { left, right } */
export function parseEquation(src) {
  if (!src.trim()) throw new ExprError(tx`Впишите уравнение, например |x² − 4x| = a`, 0);
  return parse(src, (p) => {
    const left = p.expr();
    let right = { k: 'num', v: 0 };
    if (p.peek.t === 'cmp') {
      const op = p.next();
      if (op.v !== '=') throw new ExprError(tx`Пока решаются уравнения — нужен знак «=»; ограничения на x впишите в поле ниже`, op.at);
      right = p.expr();
    }
    if (p.peek.t === 'cmp') throw new ExprError(tx`Второй знак «=» лишний`, p.peek.at);
    if (p.peek.t !== 'end') throw new ExprError(tx`Лишнее в конце: «${src.slice(p.peek.at)}»`, p.peek.at);
    return { left, right };
  });
}

/** Разрезать список условий по «;», «,» (но не в 0,5 и не внутри скобок) и по словам «и», and */
function splitList(src) {
  const parts = [];
  let depth = 0, cur = '';
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '(' || c === '[' || c === '{') depth++;
    if (c === ')' || c === ']' || c === '}') depth--;
    const decimal = c === ',' && /\d/.test(src[i - 1] || '') && /\d/.test(src[i + 1] || '');
    const word = /[^a-zа-яё]/i.test(src[i - 1] || ' ') && /^(и|and)(?![a-zа-яё])/i.exec(src.slice(i));
    if (depth === 0 && ((c === ',' && !decimal) || c === ';' || word)) { parts.push(cur); cur = ''; if (word) i += word[0].length - 1; continue; }
    cur += c;
  }
  parts.push(cur);
  return parts.map((s) => s.trim()).filter(Boolean);
}

/**
 * Поле уравнения: строки (или части через «;» и «,») — уравнения и неравенства системы.
 * → [{ kind: 'eq', eq: { left, right } } | { kind: 'cons', cons: [{ a, op, b }…] }] в порядке записи
 */
export function parseLines(src) {
  const out = [];
  for (const line of src.split('\n')) {
    for (const part of splitList(line)) {
      const { first, chain } = parse(part, (p) => {
        const e = p.expr(), rest = [];
        while (p.peek.t === 'cmp') { const op = p.next(); rest.push({ op: op.v, at: op.at, e: p.expr() }); }
        if (p.peek.t !== 'end') throw new ExprError(tx`Лишнее в конце: «${part.slice(p.peek.at)}»`, p.peek.at);
        return { first: e, chain: rest };
      });
      if (!chain.length) { out.push({ kind: 'eq', eq: { left: first, right: { k: 'num', v: 0 } } }); continue; }
      const eqs = chain.filter((c) => c.op === '=').length;
      if (eqs === 1 && chain.length === 1) { out.push({ kind: 'eq', eq: { left: first, right: chain[0].e } }); continue; }
      if (eqs) throw new ExprError(eqs > 1 ? tx`Второй знак «=» лишний: каждое уравнение — с новой строки` : tx`В «${part}» смешаны «=» и неравенство`, chain[0].at);
      const cons = [];
      let left = first;
      for (const c of chain) { cons.push({ a: left, op: c.op, b: c.e }); left = c.e; }
      out.push({ kind: 'cons', cons });
    }
  }
  return out;
}

/**
 * Ограничения на x: «x ≥ 0», «0 ≤ x ≤ 3», «x ≠ 1», через запятую или «;» несколько.
 * → список { a, op, b } (op: < <= > >= !=); двойное неравенство даёт два условия.
 */
export function parseConstraints(src) {
  const parts = splitList(src);
  const out = [];
  for (const part of parts) {
    out.push(...parse(part, (p) => {
      const found = [];
      let left = p.expr();
      if (p.peek.t !== 'cmp') throw new ExprError(tx`В ограничении «${part}» нужен знак сравнения: ≥, ≤, >, <, ≠`, 0);
      while (p.peek.t === 'cmp') {
        const op = p.next().v;
        if (op === '=') throw new ExprError(tx`В ограничениях знак «=» не нужен: впишите его в само уравнение`, 0);
        const right = p.expr();
        found.push({ a: left, op, b: right });
        left = right;
      }
      if (p.peek.t !== 'end') throw new ExprError(tx`Лишнее в ограничении «${part}»`, 0);
      return found;
    }));
  }
  return out;
}

// ─────────────────────────────── вычисление ───────────────────────────────
// Функция (x, a, t) → число или NaN вне области определения. t — допуск на границе области:
// при t = 0 условия строгие; при t > 0 замкнутые условия (корень, arcsin, x ≥ 0) ослабляются на t,
// а открытые (знаменатель, логарифм, x > 0) — ужесточаются на t. Так точка ровно на границе
// (√0) считается, а «выколотая» точка (знаменатель почти ноль) — нет.

const H = {
  sqrt: (u, t) => (u >= -t ? Math.sqrt(Math.max(u, 0)) : NaN),
  div: (u, v, t) => (Math.abs(v) > t && v !== 0 ? u / v : NaN),
  ln: (u, t) => (u > t ? Math.log(u) : NaN),
  log: (b, u, t) => (b > t && Math.abs(b - 1) > t && u > t ? Math.log(u) / Math.log(b) : NaN),
  tg: (u, t) => { const c = Math.cos(u); return Math.abs(c) > Math.max(t, 1e-15) ? Math.sin(u) / c : NaN; },
  ctg: (u, t) => { const s = Math.sin(u); return Math.abs(s) > Math.max(t, 1e-15) ? Math.cos(u) / s : NaN; },
  asin: (u, t) => (Math.abs(u) <= 1 + t ? Math.asin(Math.max(-1, Math.min(1, u))) : NaN),
  acos: (u, t) => (Math.abs(u) <= 1 + t ? Math.acos(Math.max(-1, Math.min(1, u))) : NaN),
  /** Степень: целый показатель — для любого основания; дробный — для основания ≥ 0 (как в школе) */
  pow: (u, v, t) => {
    if (Number.isInteger(v)) return v < 0 && Math.abs(u) <= t ? NaN : u === 0 && v < 0 ? NaN : Math.pow(u, v);
    if (u >= -t) { const b = Math.max(u, 0); return b === 0 && v <= 0 ? NaN : Math.pow(b, v); }
    return NaN;
  },
  sq: (u) => u * u,
};

function js(n) {
  switch (n.k) {
    case 'num': return `(${n.v})`;
    case 'var': return n.v;
    case 'const': return n.v === 'pi' ? 'Math.PI' : 'Math.E';
    case 'neg': return `(-${js(n.a)})`;
    case '+': case '-': case '*': return `(${js(n.a)}${n.k}${js(n.b)})`;
    case '/': return `H.div(${js(n.a)},${js(n.b)},t)`;
    case '^': {
      if (n.b.k === 'num' && n.b.v === 2) return `H.sq(${js(n.a)})`;
      return `H.pow(${js(n.a)},${js(n.b)},t)`;
    }
    case 'abs': return `Math.abs(${js(n.a)})`;
    case 'fn': {
      const [p, q] = n.args.map(js);
      switch (n.f) {
        case 'sqrt': return `H.sqrt(${p},t)`;
        case 'cbrt': return `Math.cbrt(${p})`;
        case 'abs': return `Math.abs(${p})`;
        case 'sin': case 'cos': case 'exp': return `Math.${n.f}(${p})`;
        case 'tg': return `H.tg(${p},t)`;
        case 'ctg': return `H.ctg(${p},t)`;
        case 'arcsin': return `H.asin(${p},t)`;
        case 'arccos': return `H.acos(${p},t)`;
        case 'arctg': return `Math.atan(${p})`;
        case 'arcctg': return `(Math.PI/2-Math.atan(${p}))`;
        case 'ln': return `H.ln(${p},t)`;
        case 'lg': return `H.log(10,${p},t)`;
        case 'log': return `H.log(${p},${q},t)`;
        case 'sgn': return `Math.sign(${p})`;
        case 'min': return `Math.min(${p},${q})`;
        case 'max': return `Math.max(${p},${q})`;
      }
    }
  }
  throw new Error(tx`неизвестный узел ` + n.k);
}

const build = (body) => new Function('H', `return (x,a,t,y)=>${body};`)(H);

/**
 * Величина слагаемых, из которых складывается значение: |u| + |v| у суммы и разности, |u|·|v| у
 * произведения… У корня значение почти ноль, а ошибка округления пропорциональна именно этой
 * величине: x⁴ − a²x² при x ≈ 700 — разность чисел ~10¹¹, и у корня она «шумит» на 10⁻⁵.
 */
function mjs(n) {
  switch (n.k) {
    case 'num': return `(${Math.abs(n.v)})`;
    case 'var': return `Math.abs(${n.v})`;
    case 'neg': case 'abs': return mjs(n.a);
    case '+': case '-': return `(${mjs(n.a)}+${mjs(n.b)})`;
    case '*': return `(${mjs(n.a)}*${mjs(n.b)})`;
    case '/': return `Math.abs(H.div(${mjs(n.a)},${js(n.b)},t))`;
    case '^':
      if (n.b.k === 'num' && Number.isInteger(n.b.v) && n.b.v >= 0) return `Math.pow(${mjs(n.a)},${n.b.v})`;
      break;
    case 'fn':
      if (n.f === 'abs') return mjs(n.args[0]);
      if (n.f === 'cbrt') return `Math.cbrt(${mjs(n.args[0])})`;
      break;
  }
  return `Math.abs(${js(n)})`;
}

/** Выражение → функция (x, a, t, y) */
export const compileExpr = (n) => build(js(n));

/** Условие ограничения как выражение: истинно ⇔ значение > 0 (или ≥ 0 для нестрогих) */
function condJs(c) {
  // служебное: выражение определено (y = √x подставили в уравнение без y — x ≥ 0 всё равно нужно)
  if (c.op === 'def') return `(!Number.isNaN(${js(c.a)}))`;
  const d = `(${js(c.a)}-${js(c.b)})`;
  switch (c.op) {
    case '>=': return `(${d}>=-t)`;
    case '<=': return `(${d}<=t)`;
    case '>': return `(${d}>t)`;
    case '<': return `(${d}<-t)`;
    case '!=': return `(Math.abs(${d})>t&&${d}!==0)`;
  }
}

/**
 * Границы области определения, на которых корень возможен: подкоренные выражения, аргументы arcsin
 * и arccos (u−1 и u+1), основания дробных степеней, нестрогие ограничения. Нули этих выражений —
 * кандидаты в корни, которые не найти сменой знака: слева от границы функции просто нет.
 */
function boundaries(eq, cons) {
  const out = [];
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (n.k === 'fn' && n.f === 'sqrt') out.push(n.args[0]);
    if (n.k === 'fn' && (n.f === 'arcsin' || n.f === 'arccos')) {
      out.push({ k: '-', a: n.args[0], b: { k: 'num', v: 1 } }, { k: '+', a: n.args[0], b: { k: 'num', v: 1 } });
    }
    if (n.k === '^' && !(n.b.k === 'num' && Number.isInteger(n.b.v))) out.push(n.a);
    for (const key of ['a', 'b']) walk(n[key]);
    n.args?.forEach(walk);
  };
  walk(eq.left); walk(eq.right);
  for (const c of cons) {
    walk(c.a); if (c.b) walk(c.b);
    if (c.op !== '!=' && c.op !== 'def') out.push({ k: '-', a: c.a, b: c.b });
  }
  return out;
}

/** «Особые» выражения, нули которых — края области: знаменатели, аргументы логарифмов, tg, ctg */
function edges(eq, cons) {
  const out = [];
  const walk = (n) => {
    if (!n || typeof n !== 'object') return;
    if (n.k === '/') out.push(n.b);
    if (n.k === 'fn' && (n.f === 'ln' || n.f === 'lg')) out.push(n.args[0]);
    if (n.k === 'fn' && n.f === 'log') out.push(n.args[1]);
    for (const key of ['a', 'b']) walk(n[key]);
    n.args?.forEach(walk);
  };
  walk(eq.left); walk(eq.right);
  cons.forEach((c) => { walk(c.a); if (c.b) walk(c.b); if (c.op === '!=' || c.op === '<' || c.op === '>') out.push({ k: '-', a: c.a, b: c.b }); });
  return out;
}

export const uses = (n, v) => !!n && typeof n === 'object' && ((n.k === 'var' && n.v === v) || uses(n.a, v) || uses(n.b, v) || (n.args || []).some((m) => uses(m, v)));
const TRIG = new Set(['sin', 'cos', 'tg', 'ctg']);
const periodic = (n) => !!n && typeof n === 'object' && ((n.k === 'fn' && TRIG.has(n.f) && uses(n.args[0], 'x')) || periodic(n.a) || periodic(n.b) || (n.args || []).some(periodic));

const gcdInt = (p, q) => { while (q) [p, q] = [q, p % q]; return p; };
/** v ≈ p/q с q ≤ 1000 → [p, q], иначе null */
function ratio(v) {
  for (let q = 1; q <= 1000; q++) {
    const p = Math.round(v * q);
    if (p !== 0 && Math.abs(v * q - p) <= 1e-9 * Math.abs(p)) return [p, q];
  }
  return null;
}

/**
 * Период по a, если a входит только в sin, cos, tg, ctg от c·a + (выражение без a) с числом c:
 * x² = sin 20a, sin x = cos a, x² + y² = 1 и y = sin a. Тогда число корней повторяется с периодом —
 * НОК периодов 2π/c (π/c у tg и ctg). → { T, unit: 'π' | '1', p, q } (T = p/q·unit) или null.
 */
export function aPeriod(nodes) {
  const consts = (n) => !uses(n, 'a') && !uses(n, 'x') && !uses(n, 'y');
  const val = (n) => compileExpr(n)(0, 0, 0, 0);
  // n = c·a + (без a) → c; иначе null
  const coef = (n) => {
    if (!uses(n, 'a')) return 0;
    if (n.k === 'var') return 1;
    if (n.k === 'neg') { const c = coef(n.a); return c === null ? null : -c; }
    if (n.k === '+' || n.k === '-') {
      const p = coef(n.a), q = coef(n.b);
      return p === null || q === null ? null : n.k === '+' ? p + q : p - q;
    }
    if (n.k === '*') {
      if (consts(n.a)) { const c = coef(n.b); return c === null ? null : val(n.a) * c; }
      if (consts(n.b)) { const c = coef(n.a); return c === null ? null : val(n.b) * c; }
      return null;
    }
    if (n.k === '/' && consts(n.b)) { const c = coef(n.a); return c === null ? null : c / val(n.b); }
    return null;
  };
  const periods = [];
  let ok = true;
  const walk = (n) => {
    if (!ok || !n || typeof n !== 'object' || !uses(n, 'a')) return;
    if (n.k === 'var') { ok = false; return; } // a вне тригонометрии
    if (n.k === 'fn' && TRIG.has(n.f)) {
      const c = coef(n.args[0]);
      if (c === null || !Number.isFinite(c)) { ok = false; return; }
      if (c !== 0) periods.push((n.f === 'tg' || n.f === 'ctg' ? Math.PI : 2 * Math.PI) / Math.abs(c));
      return;
    }
    walk(n.a); walk(n.b); n.args?.forEach(walk);
  };
  nodes.forEach(walk);
  if (!ok || !periods.length) return null;
  // все периоды — рациональные кратные одного и того же: π (sin 20a) или 1 (sin πa)
  for (const [unit, u] of [['π', Math.PI], ['1', 1]]) {
    const rs = periods.map((T) => ratio(T / u));
    if (rs.some((r) => !r)) continue;
    let p = rs[0][0], q = rs[0][1];
    for (const [pp, qq] of rs.slice(1)) { p = p / gcdInt(p, pp) * pp; q = gcdInt(q, qq); }
    const T = p / q * u;
    // период намного больше самого короткого — на один период не хватит сетки
    if (T > 24 * Math.min(...periods) * (1 + 1e-9)) return null;
    return { T, unit, p, q };
  }
  return null;
}

/**
 * Готовая к счёту задача: { L, R, M, ok, bounds, edges, usesA, usesX, periodic, eq, cons }.
 * L, R — левая и правая части (x, a, t); M — величина слагаемых обеих частей (для допуска); ok — выполнены ли ограничения на x;
 * bounds и edges — функции (x, a) выражений-границ.
 */
export function compileProblem(eqSrc, consSrc = '') {
  return compileAst(parseEquation(eqSrc), consSrc.trim() ? parseConstraints(consSrc) : []);
}

const consUse = (cons, v) => cons.some((c) => uses(c.a, v) || uses(c.b, v));

/** То же из готовых узлов. allowY — для линий системы на плоскости (x; y): тогда у функций есть 4-й аргумент y */
export function compileAst(eq, cons, { allowY = false } = {}) {
  if (!allowY && (uses(eq.left, 'y') || uses(eq.right, 'y') || consUse(cons, 'y'))) {
    throw new ExprError(tx`Здесь есть y, а уравнение одно: для системы впишите второе уравнение с новой строки`, 0);
  }
  const okBody = cons.length ? cons.map(condJs).join('&&') : 'true';
  const plain = (n) => build(js(n));
  const bnd = boundaries(eq, cons).map((n) => { const f = plain(n); return (x, a, y) => f(x, a, 1e-9, y); });
  const edg = edges(eq, cons).map((n) => { const f = plain(n); return (x, a, y) => f(x, a, 1e-9, y); });
  return {
    eq, cons,
    L: plain(eq.left), R: plain(eq.right),
    M: build(`(${mjs(eq.left)}+${mjs(eq.right)})`),
    ok: build(okBody),
    bounds: bnd, edges: edg,
    usesA: uses(eq.left, 'a') || uses(eq.right, 'a') || consUse(cons, 'a'),
    usesX: uses(eq.left, 'x') || uses(eq.right, 'x'),
    periodic: periodic(eq.left) || periodic(eq.right),
    period: aPeriod([eq.left, eq.right, ...cons.flatMap((c) => [c.a, c.b])]),
  };
}

// ─────────────────────────────── запись «как в тетради» ───────────────────────────────

const escHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const numText = (v) => (Number.isInteger(v) ? String(v) : String(+v.toPrecision(12)).replace('.', DEC)).replace('-', '−');

/** Узел → HTML: курсивные буквы, степени сверху, корень с чертой, модуль палочками */
export function toHtml(n, parent = 0) {
  const wrap = (s, p) => (p < parent ? `(${s})` : s);
  switch (n.k) {
    case 'num': return numText(n.v);
    case 'var': return `<i>${n.v}</i>`;
    case 'const': return n.v === 'pi' ? 'π' : '<i>e</i>';
    case 'neg': return wrap(`−${toHtml(n.a, 2.5)}`, 2);
    case '+': return wrap(`${toHtml(n.a, 1)} + ${toHtml(n.b, 1)}`, 1);
    case '-': return wrap(`${toHtml(n.a, 1)} − ${toHtml(n.b, 1.5)}`, 1);
    case '*': {
      // (1/2)x, (sin x)(x + 1): без скобок множитель читался бы как часть знаменателя или аргумента
      const a = bracket(n.a, n.a.k === '/' || (bareFn(n.a) && !startsFn(n.b))), b = toHtml(n.b, 3);
      // число·число и множитель, начинающийся с цифры, — с точкой; иначе — без знака: 2x, x(x+1)
      const dot = /^[\d−(]?\d/.test(b.replace(/<[^>]+>/g, '')) || /^−/.test(b);
      return wrap(`${a}${dot ? '·' : ''}${b}`, 3);
    }
    case '/': return wrap(`${bracket(n.a, bareFn(n.a))}/${toHtml(n.b, 3.5)}`, 3);
    case '^': return wrap(`${toHtml(n.a, 6)}<sup>${toHtml(n.b, 0)}</sup>`, 5);
    case 'abs': return `|${toHtml(n.a, 0)}|`;
    case 'fn': {
      const [p, q] = n.args;
      if (n.f === 'sqrt') return `√<span class="rad">${toHtml(p, 0)}</span>`;
      if (n.f === 'cbrt') return `∛<span class="rad">${toHtml(p, 0)}</span>`;
      if (n.f === 'abs') return `|${toHtml(p, 0)}|`;
      if (n.f === 'log') return wrap(`log<sub>${toHtml(p, 6)}</sub>${arg(q)}`, 4);
      if (n.f === 'min' || n.f === 'max') return `${n.f}(${toHtml(p, 0)}${SEP}${toHtml(q, 0)})`;
      return wrap(`${fnText(n.f)}${arg(p)}`, 4);
    }
  }
  return '';
}
/** Запись кончается функцией без скобок: sin x, 2 ln x */
const bareFn = (n) => (n.k === 'fn' ? /^(var|num|const)$/.test(n.args.at(-1).k) && !/^(sqrt|cbrt|abs|min|max)$/.test(n.f) : n.k === '*' && bareFn(n.b));
const startsFn = (n) => (n.k === 'fn' ? !/^(sqrt|cbrt|abs)$/.test(n.f) : n.k === '*' && startsFn(n.a));
const bracket = (n, need) => (need ? `(${toHtml(n, 0)})` : toHtml(n, 3));
const arg = (n) => (n.k === 'var' || n.k === 'num' || n.k === 'const' ? ` ${toHtml(n, 0)}` : `(${toHtml(n, 0)})`);

export const equationHtml = (eq) => `${toHtml(eq.left)} = ${toHtml(eq.right)}`;
const OP_HTML = { '<': '&lt;', '<=': '≤', '>': '&gt;', '>=': '≥', '!=': '≠' };
/** Ограничения; двойное неравенство (у соседних условий общая середина) — одной цепочкой: 0 ≤ x ≤ 3 */
export function constraintHtml(cons) {
  const parts = [];
  for (let i = 0; i < cons.length; i++) {
    let text = `${toHtml(cons[i].a)} ${OP_HTML[cons[i].op]} ${toHtml(cons[i].b)}`;
    while (i + 1 < cons.length && cons[i + 1].a === cons[i].b) { i++; text += ` ${OP_HTML[cons[i].op]} ${toHtml(cons[i].b)}`; }
    parts.push(text);
  }
  return parts.join(', ');
}
export { escHtml };
