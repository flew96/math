// Чертёж на холсте в трёх видах:
//  · «графики» — y = левая часть и y = правая часть при текущем a; корни — абсциссы точек пересечения;
//  · «плоскость (x; a)» — все пары (x; a), при которых уравнение верно; прямая a = const пересекает
//    это множество ровно в корнях. Это и есть графический метод решения задач с параметром;
//  · «плоскость (x; y)» — для системы: линии обоих уравнений при текущем a, решения — их общие точки.
// Тянуть — сдвиг, колесо или два пальца — масштаб (с Shift — только по вертикали), двойной щелчок — «вписать».
// На плоскости (x; a) прямую a = … можно тянуть, а щелчок ставит a в точку щелчка.

import { curveDots } from '../system.js';
import { wrapA, tile, snapIn } from '../sweep.js';
import { DEC } from '../../i18n.js';

const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const COUNT_VARS = ['--muted', '--c1', '--c3', '--c2', '--c0', '--c4', '--c5'];
/** Цвет числа корней — одинаковый на чертеже, полосе и в списке */
export const countVar = (n) => (n === Infinity ? '--ink' : COUNT_VARS[Math.min(n, COUNT_VARS.length - 1)]);
const SUB = '₀₁₂₃₄₅₆₇₈₉';
const sub = (k) => String(k).split('').map((d) => SUB[d]).join('');

function tickStep(k) {
  const raw = 64 / k, p = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 2, 5, 10]) if (m * p >= raw) return m * p;
  return 10 * p;
}
function tickText(v, step) {
  const d = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
  const s = (Math.abs(v) < step / 1e6 ? 0 : v).toFixed(d);
  return s.replace('-', '−').replace('.', DEC);
}

/** Число корней при данном a по разбору; period — у периодической задачи разбор на один период */
export function countAt(segments, a, period = null) {
  if (!segments) return null;
  a = wrapA(segments, period, a);
  for (const s of segments) if ('at' in s && Math.abs(s.at - a) <= 1e-9 * (1 + Math.abs(a))) return s.count;
  for (const s of segments) if (!('at' in s) && a > s.lo && a < s.hi) return s.count;
  return null;
}

export class Plot {
  constructor(canvas, { onA = () => {}, onView = () => {} } = {}) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.onA = onA;
    this.onView = onView;
    this.mode = 'y';
    this.views = { y: { cx: 0, cy: 0, kx: 40, ky: 40 }, xa: { cx: 0, cy: 0, kx: 40, ky: 40 }, xy: { cx: 0, cy: 0, kx: 40, ky: 40 } };
    this.P = null; this.a = 0; this.now = null; this.segments = null; this.period = null; this.dots = null; this.curves = null;
    this.touched = { y: false, xa: false, xy: false }; // окно сдвигали руками — не «вписываем» его сами
    this.W = 0; this.H = 0;
    this.quiet = true; // пока строимся, не зовём onView: вызывающий ещё не получил объект
    this.readColors();
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { this.readColors(); this.draw(); });
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
    this.bind();
    this.resize();
    this.quiet = false;
  }

  readColors() {
    const names = ['--paper', '--ink', '--ink-2', '--muted', '--line', '--line-2', '--grid', '--accent', '--c0', '--c1', '--c2', '--c3', '--c4', '--c5', '--raised', '--card'];
    this.col = Object.fromEntries(names.map((n) => [n, css(n)]));
    this.mathFont = css('--math') || 'serif';
    this.uiFont = css('--ui') || 'sans-serif';
  }

  resize() {
    const r = this.c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    if (!r.width || !r.height) return;
    const first = !this.W;
    this.W = r.width; this.H = r.height;
    this.c.width = Math.round(r.width * dpr); this.c.height = Math.round(r.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (first && this.P) this.fitAll();
    this.draw();
    if (!this.quiet) this.onView();
  }

  get v() { return this.views[this.mode]; }
  sx(x) { return this.W / 2 + (x - this.v.cx) * this.v.kx; }
  sy(y) { return this.H / 2 - (y - this.v.cy) * this.v.ky; }
  wx(px) { return this.v.cx + (px - this.W / 2) / this.v.kx; }
  wy(py) { return this.v.cy - (py - this.H / 2) / this.v.ky; }

  /** Видимое окно плоскости (x; a) или (x; y) — для запроса точек */
  box(mode = 'xa') {
    const v = this.views[mode], W = this.W || 600, H = this.H || 400;
    const x0 = v.cx - W / 2 / v.kx, x1 = v.cx + W / 2 / v.kx, y0 = v.cy - H / 2 / v.ky, y1 = v.cy + H / 2 / v.ky;
    const cols = Math.ceil(W / 2), rows = Math.ceil(H / 2);
    return mode === 'xa' ? { x0, x1, a0: y0, a1: y1, cols, rows } : { x0, x1, y0, y1, cols, rows };
  }

  setProblem(P) { this.P = P; this.dots = null; this.curves = null; this.segments = null; this.period = null; this.touched = { y: false, xa: false, xy: false }; }
  setCurves(c) { this.curves = c; if (this.mode === 'xy') this.draw(); }
  setA(a, now) { this.a = a; this.now = now; this.draw(); }
  setSegments(s, period = null) { this.segments = s; this.period = period; this.draw(); }
  setDots(d) { this.dots = d; if (this.mode === 'xa') this.draw(); }
  setMode(m) { this.mode = m; this.draw(); this.onView(); }

  // ───────────────────────────── «вписать» ─────────────────────────────

  fitAll() { if (this.P?.system) this.fit('xy'); else { this.fit('y'); this.fit('xa'); } }

  /** Система: решения и замкнутые линии (окружность, «глаз») целиком; бесконечные — у начала координат */
  fitXY() {
    const v = this.views.xy, W = this.W, H = this.H;
    const xs = [0], ys = [0], all = [[], []];
    for (const [x, y] of this.now?.pts || []) if (Math.abs(x) < 1e4 && Math.abs(y) < 1e4) { xs.push(x); ys.push(y); }
    const R = 12;
    for (const d of curveDots(this.P, this.a, { x0: -R, x1: R, y0: -R, y1: R, cols: 48, rows: 48 })) {
      let open = false;
      for (let i = 0; i < d.length; i += 2) if (Math.max(Math.abs(d[i]), Math.abs(d[i + 1])) > R - 1) open = true;
      for (let i = 0; i < d.length; i += 2) {
        if (!open) { xs.push(d[i]); ys.push(d[i + 1]); }
        else if (Math.max(Math.abs(d[i]), Math.abs(d[i + 1])) <= 4) { all[0].push(d[i]); all[1].push(d[i + 1]); }
      }
    }
    if (xs.length < 3) { xs.push(...all[0], -4, 4); ys.push(...all[1], -4, 4); }
    let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const m = Math.max(1, 0.15 * Math.max(x1 - x0, y1 - y0));
    x0 -= m; x1 += m; y0 -= m; y1 += m;
    v.kx = v.ky = Math.min(W / (x1 - x0), H / (y1 - y0));
    v.cx = (x0 + x1) / 2; v.cy = (y0 + y1) / 2;
  }

  fit(mode = this.mode) {
    if (!this.P || !this.W) return;
    if (mode === 'xy') { if (this.P.system) this.fitXY(); return; }
    if (this.P.system) return;
    const v = this.views[mode], W = this.W, H = this.H;
    const roots = (this.now?.roots || []).filter((r) => Math.abs(r) < 1e4);
    let x0 = Math.min(-1, ...roots), x1 = Math.max(1, ...roots);
    // корни ищут на отрезке — его и показываем
    if (this.P.cons.length) {
      const ok = [];
      for (let k = 0; k <= 400; k++) { const x = -50 + k / 4; if (this.P.ok(x, this.a, 0)) ok.push(x); }
      if (ok.length && ok.length < 401) { x0 = Math.min(ok[0], ...roots); x1 = Math.max(ok[ok.length - 1], ...roots); }
    }
    const span = x1 - x0;
    x0 -= Math.max(2, span * 0.3); x1 += Math.max(2, span * 0.3);
    if (x1 - x0 < 10) { const m = (x0 + x1) / 2; x0 = m - 5; x1 = m + 5; }
    let y0, y1;
    if (mode === 'y') {
      const ys = [];
      for (let k = 0; k <= 240; k++) {
        const x = x0 + (x1 - x0) * k / 240;
        if (this.P.cons.length && !this.P.ok(x, this.a, 0)) continue;
        for (const f of [this.P.L, this.P.R]) { const y = f(x, this.a, 0); if (Number.isFinite(y)) ys.push(y); }
      }
      for (const r of roots) { const y = this.P.R(r, this.a, 0); if (Number.isFinite(y)) ys.push(y, y); }
      ys.sort((p, q) => p - q);
      if (ys.length) { y0 = ys[Math.floor(ys.length * 0.08)]; y1 = ys[Math.ceil(ys.length * 0.92) - 1]; } else { y0 = -5; y1 = 5; }
      y0 = Math.min(y0, 0); y1 = Math.max(y1, 0);
    } else {
      const crit = (this.segments || []).filter((s) => 'at' in s && Math.abs(s.at) <= 60).map((s) => s.at);
      y0 = Math.min(this.a - 1, ...crit); y1 = Math.max(this.a + 1, ...crit);
    }
    const ys = y1 - y0 || 10;
    y0 -= ys * 0.2; y1 += ys * 0.2;
    if (y1 - y0 < 4) { const m = (y0 + y1) / 2; y0 = m - 2; y1 = m + 2; }
    v.kx = W / (x1 - x0); v.ky = H / (y1 - y0);
    // одинаковый масштаб по осям, если он не слишком сжимает картинку: так видно касание и углы
    const r = v.kx / v.ky;
    if (r > 0.4 && r < 2.5) v.kx = v.ky = Math.min(v.kx, v.ky);
    v.cx = (x0 + x1) / 2; v.cy = (y0 + y1) / 2;
  }

  // ───────────────────────────── рисование ─────────────────────────────

  draw() {
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => { this.raf = 0; this.paint(); });
  }

  paint() {
    const { ctx, W, H, col } = this;
    if (!W) return;
    ctx.fillStyle = col['--paper'];
    ctx.fillRect(0, 0, W, H);
    this.grid();
    if (!this.P) return;
    if (this.mode === 'xy') this.paintXY();
    else if (this.P.system) return;
    else if (this.mode === 'y') this.paintY(); else this.paintXA();
  }

  grid() {
    const { ctx, W, H, col, v } = this;
    const sxs = tickStep(v.kx), sys = tickStep(v.ky);
    const lines = (step, color) => {
      ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.beginPath();
      for (let x = Math.ceil(this.wx(0) / step) * step; x <= this.wx(W); x += step) { const p = Math.round(this.sx(x)) + 0.5; ctx.moveTo(p, 0); ctx.lineTo(p, H); }
      for (let y = Math.ceil(this.wy(H) / step) * step; y <= this.wy(0); y += step) { const p = Math.round(this.sy(y)) + 0.5; ctx.moveTo(0, p); ctx.lineTo(W, p); }
      ctx.stroke();
    };
    // клетка: мелкая — пятая часть деления, если не слишком густо
    if (sxs * v.kx / 5 >= 9 && sxs === sys) lines(sxs / 5, col['--grid']);
    ctx.strokeStyle = col['--line']; ctx.lineWidth = 1; ctx.beginPath();
    for (let x = Math.ceil(this.wx(0) / sxs) * sxs; x <= this.wx(W); x += sxs) { const p = Math.round(this.sx(x)) + 0.5; ctx.moveTo(p, 0); ctx.lineTo(p, H); }
    for (let y = Math.ceil(this.wy(H) / sys) * sys; y <= this.wy(0); y += sys) { const p = Math.round(this.sy(y)) + 0.5; ctx.moveTo(0, p); ctx.lineTo(W, p); }
    ctx.stroke();

    // оси и подписи делений
    const ox = Math.min(Math.max(this.sx(0), 0), W), oy = Math.min(Math.max(this.sy(0), 0), H);
    ctx.strokeStyle = col['--ink-2']; ctx.lineWidth = 1.2; ctx.beginPath();
    ctx.moveTo(0, Math.round(oy) + 0.5); ctx.lineTo(W, Math.round(oy) + 0.5);
    ctx.moveTo(Math.round(ox) + 0.5, 0); ctx.lineTo(Math.round(ox) + 0.5, H);
    ctx.stroke();
    ctx.fillStyle = col['--muted']; ctx.font = `11px ${this.uiFont}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    const ly = oy > H - 20 ? oy - 16 : oy + 4;
    for (let x = Math.ceil(this.wx(0) / sxs) * sxs; x <= this.wx(W); x += sxs) {
      if (Math.abs(x) < sxs / 2) continue;
      ctx.fillText(tickText(x, sxs), this.sx(x), ly);
    }
    ctx.textAlign = ox > W - 40 ? 'right' : 'left'; ctx.textBaseline = 'middle';
    const lx = ox > W - 40 ? ox - 5 : ox + 5;
    for (let y = Math.ceil(this.wy(H) / sys) * sys; y <= this.wy(0); y += sys) {
      if (Math.abs(y) < sys / 2) continue;
      ctx.fillText(tickText(y, sys), lx, this.sy(y));
    }
    ctx.fillStyle = col['--ink-2']; ctx.font = `italic 16px ${this.mathFont}`;
    ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
    ctx.fillText('x', W - 8, oy - 4);
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(this.mode === 'xa' ? 'a' : 'y', ox + 8, 6);
  }

  /**
   * График y = f(x) по пикселям (vertical — x = f(y), по строкам); разрыв — где функции нет
   * или где она уходит в бесконечность
   */
  curve(f, color, width = 2.2, vertical = false) {
    const { ctx } = this;
    const N = vertical ? this.H : this.W, M = vertical ? this.W : this.H;
    const w = vertical ? (p) => this.wy(p) : (p) => this.wx(p);        // экран вдоль → мир
    const s = vertical ? (v) => this.sx(v) : (v) => this.sy(v);        // значение → экран поперёк
    const sa = vertical ? (v) => this.sy(v) : (v) => this.sx(v);       // мир вдоль → экран
    const to = (fn, p, q) => (vertical ? ctx[fn](q, p) : ctx[fn](p, q));
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath();
    let prev = null; // [p, q, x]
    const clamp = (q) => Math.max(-M, Math.min(2 * M, q));
    const edge = (xIn, xOut) => { // край области между точками: ищем делением
      for (let k = 0; k < 30; k++) { const m = (xIn + xOut) / 2; if (Number.isFinite(f(m))) xIn = m; else xOut = m; }
      return xIn;
    };
    for (let p = -1; p <= N + 1; p += 1) {
      const x = w(p), y = f(x);
      if (!Number.isFinite(y)) {
        if (prev) { const xe = edge(prev[2], x), ye = f(xe); if (Number.isFinite(ye)) to('lineTo', sa(xe), clamp(s(ye))); }
        prev = null; continue;
      }
      const q = s(y);
      if (!prev) {
        const xl = w(p - 1);
        if (p > -1 && !Number.isFinite(f(xl))) { const xe = edge(x, xl), ye = f(xe); to('moveTo', sa(xe), clamp(s(ye))); to('lineTo', p, clamp(q)); }
        else to('moveTo', p, clamp(q));
      } else if (Math.abs(q - prev[1]) > M) {
        // скачок больше высоты окна: если середина не между — это разрыв (полюс), линию не тянем
        const qm = s(f((x + prev[2]) / 2));
        if (!(qm >= Math.min(q, prev[1]) && qm <= Math.max(q, prev[1]))) to('moveTo', p, clamp(q)); else to('lineTo', p, clamp(q));
      } else to('lineTo', p, clamp(q));
      prev = [p, q, x];
    }
    ctx.stroke();
  }

  /** Линия уравнения с x и y: ветви-графики, а если так не выражается — точки, посчитанные в фоне */
  form(fm, a, color, dots) {
    if (fm.kind === 'implicit') {
      if (!dots) return;
      const { ctx, W, H } = this;
      ctx.fillStyle = color;
      for (let i = 0; i < dots.length; i += 2) {
        const px = this.sx(dots[i]), py = this.sy(dots[i + 1]);
        if (px >= -2 && px <= W + 2 && py >= -2 && py <= H + 2) ctx.fillRect(px - 1.1, py - 1.1, 2.2, 2.2);
      }
      return;
    }
    for (const fn of fm.fns) this.curve((t) => fn(t, a), color, 2.2, fm.kind === 'x');
  }

  /** Затенить то, что не проходит по ограничениям на x */
  shadeOutside(test) {
    const { ctx, W, H, col } = this;
    if (!this.P.cons.length) return;
    ctx.fillStyle = col['--raised']; ctx.globalAlpha = 0.72;
    if (this.mode === 'y') {
      let start = null;
      for (let px = 0; px <= W; px += 2) {
        const out = !test(this.wx(px), this.a);
        if (out && start === null) start = px;
        if ((!out || px + 2 > W) && start !== null) { ctx.fillRect(start, 0, px - start + (out ? 2 : 0), H); start = null; }
      }
    } else {
      for (let py = 0; py < H; py += 4) {
        const a = this.wy(py + 2);
        for (let px = 0; px < W; px += 4) if (!test(this.wx(px + 2), a)) ctx.fillRect(px, py, 4, 4);
      }
    }
    ctx.globalAlpha = 1;
  }

  dot(px, py, r, fill, stroke = this.col['--paper']) {
    const { ctx } = this;
    ctx.beginPath(); ctx.arc(px, py, r, 0, 2 * Math.PI);
    ctx.fillStyle = fill; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = stroke; ctx.stroke();
  }

  paintY() {
    const { ctx, P, a, col, H } = this;
    this.curve((x) => P.L(x, a, 0), col['--c0']);
    this.curve((x) => P.R(x, a, 0), col['--c3']);
    this.shadeOutside((x) => P.ok(x, a, 0));
    const now = this.now;
    if (!now) return;
    for (const [p, q] of now.inf) {
      ctx.strokeStyle = col['--accent']; ctx.lineWidth = 5; ctx.globalAlpha = 0.5; ctx.beginPath();
      for (let k = 0; k <= 60; k++) { const x = p + (q - p) * k / 60, px = this.sx(x), py = this.sy(P.R(x, a, 0)); if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
      ctx.stroke(); ctx.globalAlpha = 1;
    }
    const roots = now.roots.length <= 40 ? now.roots : [];
    const oy = Math.min(Math.max(this.sy(0), 0), H);
    roots.forEach((r, i) => {
      const px = this.sx(r), y = P.R(r, a, 0);
      if (!Number.isFinite(y)) return;
      const py = this.sy(y);
      ctx.setLineDash([3, 4]); ctx.strokeStyle = col['--accent']; ctx.lineWidth = 1.2; ctx.globalAlpha = 0.7;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, oy); ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1;
      this.dot(px, oy, 3, col['--accent']);
      this.dot(px, py, 5, col['--accent']);
      if (roots.length <= 12) this.label(`x${sub(i + 1)}`, px + 8, py - 10, col['--accent']);
    });
  }

  label(text, px, py, color) {
    const { ctx, col } = this;
    ctx.font = `italic 600 15px ${this.mathFont}`;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = col['--paper']; ctx.lineJoin = 'round';
    ctx.strokeText(text, px, py);
    ctx.fillStyle = color; ctx.fillText(text, px, py);
  }

  paintXY() {
    const { P, col } = this;
    this.shadeOutside((x, y) => P.ok(x, this.a, 0, y));
    // линии-графики рисуются сразу при новом a; точки из фона (линия, которую графиком не выразить) могут
    // на миг отстать — это только для редких уравнений
    P.forms.forEach((fm, k) => this.form(fm, this.a, col[k ? '--c3' : '--c0'], this.curves?.dots[k]));
    const pts = this.now?.pts || [];
    if (pts.length > 40) return;
    pts.forEach(([x, y], i) => {
      const px = this.sx(x), py = this.sy(y);
      this.dot(px, py, 5, col['--accent']);
      if (pts.length <= 12) this.label(String(i + 1), px + 8, py - 10, col['--accent']);
    });
  }

  paintXA() {
    const { ctx, P, W, H, col } = this;
    this.shadeOutside((x, a) => P.ok(x, a, 0));

    // критические значения: пунктир через всё окно
    // у периодической задачи — точки одного периода, повторённые на окно (если их не слишком много)
    const a0 = Math.min(this.wy(H), this.wy(0)), a1 = Math.max(this.wy(H), this.wy(0));
    const crit = this.segments ? (tile(this.segments, this.period, a0, a1, 2000) || []).filter((s) => 'at' in s) : [];
    ctx.font = `12px ${this.uiFont}`;
    for (const s of crit) {
      const py = this.sy(s.at);
      if (py < -2 || py > H + 2) continue;
      ctx.strokeStyle = col[countVar(s.count)]; ctx.lineWidth = 1; ctx.setLineDash([5, 5]); ctx.globalAlpha = 0.8;
      ctx.beginPath(); ctx.moveTo(0, Math.round(py) + 0.5); ctx.lineTo(W - 14, Math.round(py) + 0.5); ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1;
    }

    // само множество: линии a = f(x) или x = f(a), а если так не выразить — точки из фона
    if (P.planeForm && P.planeForm.kind !== 'implicit') this.form(P.planeForm, 0, col['--ink']);
    else if (this.dots) {
      const d = this.dots.dots;
      ctx.fillStyle = col['--ink'];
      for (let i = 0; i < d.length; i += 2) {
        const px = this.sx(d[i]), py = this.sy(d[i + 1]);
        if (px >= -2 && px <= W + 2 && py >= -2 && py <= H + 2) ctx.fillRect(px - 1.1, py - 1.1, 2.2, 2.2);
      }
    }

    // полоса справа: число корней при каждом a
    if (this.segments) {
      for (let py = 0; py < H; py += 2) {
        const n = countAt(this.segments, this.wy(py + 1), this.period);
        if (n === null) continue;
        ctx.fillStyle = col[countVar(n)]; ctx.globalAlpha = n === 0 ? 0.35 : 0.75;
        ctx.fillRect(W - 10, py, 10, 2);
      }
      ctx.globalAlpha = 1;
      for (const s of crit) {
        const py = this.sy(s.at);
        if (py >= 0 && py <= H) { ctx.fillStyle = col[countVar(s.count)]; ctx.fillRect(W - 16, Math.round(py) - 1.5, 16, 3); }
      }
    }

    // подписи критических значений — слева, без наложений
    let lastY = -Infinity;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    for (const s of [...crit].sort((p, q) => q.at - p.at)) {
      const py = this.sy(s.at);
      if (py < 8 || py > H - 8 || py - lastY < 16) continue;
      lastY = py;
      const text = `a = ${s.text ?? snapIn(s.at, this.period).text}`;
      ctx.font = `13px ${this.mathFont}`;
      ctx.lineWidth = 4; ctx.strokeStyle = col['--paper']; ctx.strokeText(text, 8, py - 9);
      ctx.fillStyle = col['--ink-2']; ctx.fillText(text, 8, py - 9);
    }

    // текущее a
    const pa = this.sy(this.a);
    if (pa >= -10 && pa <= H + 10) {
      ctx.strokeStyle = col['--accent']; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, pa); ctx.lineTo(W - 10, pa); ctx.stroke();
      for (const r of this.now?.roots.length <= 200 ? this.now.roots : []) this.dot(this.sx(r), pa, 5, col['--accent']);
      for (const [p, q] of this.now?.inf || []) {
        ctx.strokeStyle = col['--accent']; ctx.lineWidth = 6; ctx.globalAlpha = 0.5;
        ctx.beginPath(); ctx.moveTo(this.sx(p), pa); ctx.lineTo(this.sx(q), pa); ctx.stroke(); ctx.globalAlpha = 1;
      }
    }
  }

  // ───────────────────────────── мышь, пальцы, клавиши ─────────────────────────────

  nearA(py) { return this.mode === 'xa' && Math.abs(py - this.sy(this.a)) <= 10; }

  zoomAt(px, py, fx, fy = fx) {
    const v = this.v, wx = this.wx(px), wy = this.wy(py);
    v.kx = Math.min(1e7, Math.max(1e-4, v.kx * fx)); v.ky = Math.min(1e7, Math.max(1e-4, v.ky * fy));
    v.cx = wx - (px - this.W / 2) / v.kx; v.cy = wy + (py - this.H / 2) / v.ky;
    this.touched[this.mode] = true;
    this.draw(); this.onView();
  }

  bind() {
    const c = this.c, pts = new Map();
    let drag = null;
    const pos = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      const [px, py] = pos(e);
      pts.set(e.pointerId, [px, py]);
      if (pts.size === 2) { drag = { pinch: this.pinchState(pts) }; return; }
      drag = { px, py, cx: this.v.cx, cy: this.v.cy, moved: false, a: this.nearA(py) };
    });
    c.addEventListener('pointermove', (e) => {
      const [px, py] = pos(e);
      if (!drag) { c.style.cursor = this.nearA(py) ? 'ns-resize' : this.mode === 'xa' ? 'crosshair' : 'grab'; return; }
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, [px, py]);
      if (drag.pinch) {
        const now = this.pinchState(pts), was = drag.pinch;
        const f = now.d / (was.d || 1);
        this.v.cx -= (now.mx - was.mx) / this.v.kx; this.v.cy += (now.my - was.my) / this.v.ky;
        this.zoomAt(now.mx, now.my, f);
        drag.pinch = now;
        return;
      }
      if (Math.hypot(px - drag.px, py - drag.py) > 3) drag.moved = true;
      if (drag.a) { this.onA(this.wy(py)); return; }
      if (!drag.moved) return;
      c.style.cursor = 'grabbing';
      this.v.cx = drag.cx - (px - drag.px) / this.v.kx; this.v.cy = drag.cy + (py - drag.py) / this.v.ky;
      this.touched[this.mode] = true;
      this.draw(); this.onView();
    });
    const up = (e) => {
      const [, py] = pos(e);
      if (drag && !drag.pinch && !drag.moved && !drag.a && this.mode === 'xa' && e.type === 'pointerup') this.onA(this.wy(py));
      pts.delete(e.pointerId);
      drag = pts.size === 1 ? { ...(() => { const [[px2, py2]] = pts.values(); return { px: px2, py: py2, cx: this.v.cx, cy: this.v.cy, moved: true }; })() } : null;
      c.style.cursor = '';
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      // с Shift колесо присылает прокрутку вбок
      const [px, py] = pos(e), f = Math.exp(-(e.deltaY || e.deltaX) * (e.deltaMode ? 0.05 : 0.0015));
      if (e.shiftKey) this.zoomAt(px, py, 1, f); else this.zoomAt(px, py, f);
    }, { passive: false });
    c.addEventListener('dblclick', () => { this.fit(); this.draw(); this.onView(); });
    c.addEventListener('keydown', (e) => {
      const step = 40, v = this.v;
      const k = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (k) { v.cx += k[0] / v.kx; v.cy -= k[1] / v.ky; this.touched[this.mode] = true; this.draw(); this.onView(); }
      else if (e.key === '+' || e.key === '=') this.zoomAt(this.W / 2, this.H / 2, 1.25);
      else if (e.key === '-' || e.key === '−') this.zoomAt(this.W / 2, this.H / 2, 0.8);
      else if (e.key === '0') { this.fit(); this.draw(); this.onView(); }
      else return;
      e.preventDefault();
    });
  }

  pinchState(pts) {
    const [[x1, y1], [x2, y2]] = [...pts.values()];
    return { d: Math.hypot(x2 - x1, y2 - y1), mx: (x1 + x2) / 2, my: (y1 + y2) / 2 };
  }

  /** PNG чертежа */
  png() { return new Promise((ok) => this.c.toBlob(ok, 'image/png')); }
}
