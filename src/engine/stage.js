/*
 * One stage per room: a canvas that fills its host, a clock, a pointer and a governor that lowers the
 * drawing resolution when a machine cannot keep up. With ?cap in the address the clock only moves when
 * window.__cap.step(n) is called, which is how the previews and the trailer are filmed frame by frame.
 */
import { clamp } from './math.js';
import { busy, warm, nowRunning } from './gl.js';
import { guard } from './alive.js';

export const params = new URLSearchParams(location.search);
export const CAP = params.has('cap');
export const store = {
  get(k, d) { try { const v = localStorage.getItem('ray.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('ray.' + k, JSON.stringify(v)); } catch { /* private window */ } },
};
/** What the visitor is holding, for sentences such as "Tilt the phone". */
export const device = () => (Math.min(screen.width, screen.height) < 600 ? 'phone' : 'tablet');
export const calm = () => document.documentElement.classList.contains('calm');

/**
 * While a room is getting ready: its own preview, out of focus, and a light that runs along the spectrum.
 * Nothing shows if the room is quick. Call what it returns when the first picture is there. The room and the
 * stage may both be waiting for something: there is one cover, and it goes when the last of them is done.
 */
let cover = null;
export function warming(host = document.getElementById('stage')) {
  if (CAP || !host) return () => {};
  if (!cover) {
    const id = document.body.dataset.room, c = cover = { waiting: 0, el: null, late: 0 };
    c.late = setTimeout(() => {
      document.body.classList.add('warming'); if (!id) return;
      const im = new Image(); im.onload = () => { if (cover !== c) return; c.el = document.createElement('div'); c.el.className = 'haze'; c.el.style.backgroundImage = `url("${im.src}")`; host.prepend(c.el); }; im.src = `../assets/previews/${id}.jpg`;
    }, 160);
  }
  const mine = cover; let over = false; mine.waiting++;
  return () => {
    if (over) return; over = true; if (--mine.waiting) return;
    if (cover === mine) cover = null; clearTimeout(mine.late); document.body.classList.remove('warming');
    /* the finished picture fades in on top, so the blurred one stays whole under it until that is done */
    const d = mine.el; if (d) { const o = getComputedStyle(d).opacity; d.animate([{ opacity: o }, { opacity: o, offset: .55 }, { opacity: 0 }], { duration: 800, fill: 'forwards' }).onfinish = () => d.remove(); }
  };
}

const stages = new Set();
if (params.has('clean')) document.documentElement.classList.add('clean');
if (CAP) {
  document.documentElement.classList.add('cap');
  window.__cap = {
    /** Where the pointer (or the autopilot) is, for the films: [0..1, 0..1, pressed]. */
    pointer() { for (const s of stages) if (s.pointer) return [s.pointer.x / s.w, s.pointer.y / s.h, s.pointer.down ? 1 : 0]; return null; },
    step(n = 1, dt = 1 / 60) {
      for (let i = 0; i < n; i++) {
        for (const s of stages) s._tick(dt);
        for (const a of document.getAnimations()) {
          if (!a.__held) { a.pause(); a.__held = true; }
          const end = a.effect?.getComputedTiming().endTime ?? Infinity;
          const next = (Number(a.currentTime) || 0) + dt * 1000;
          if (next >= end) a.finish(); else a.currentTime = next;
        }
      }
    },
  };
}

export class Stage {
  /**
   * host: element to fill. dpr: highest device pixel ratio worth drawing. min: lowest resolution scale the
   * governor may use. budget: megapixels to aim for at most.
   */
  constructor({ host = document.getElementById('stage'), canvas = document.createElement('canvas'), dpr = 2, min = 0.45, adaptive = true, budget = 6, touch = 'none' } = {}) {
    this.host = host; this.canvas = canvas; this.dprMax = dpr; this.min = min; this.adaptive = adaptive && !CAP; this.budget = budget;
    if (!canvas.parentNode) host.appendChild(canvas);
    if (!CAP && document.body.dataset.room !== 'cathode-ray') guard(canvas);   // that room runs strangers' shaders and has its own answer
    canvas.style.touchAction = touch;
    if (!CAP) canvas.classList.add('unseen');       // an opaque canvas is black until something is drawn on it
    this.t = 0; this.dt = 1 / 60; this.frame = 0; this.scale = 1; this.timers = []; this.resizers = [];
    this.w = 1; this.h = 1; this.pr = 1; this._ms = 12; this._slow = 0; this._hold = 0; this._easy = 0; this._wait = 4;
    this.pointer = { x: 0, y: 0, px: 0, py: 0, dx: 0, dy: 0, vx: 0, vy: 0, u: .5, v: .5, nx: 0, ny: 0, down: false, pressed: false, released: false, user: false, idle: 1e9, type: 'mouse', inside: false, wheel: 0 };
    this.auto = null;         // (t, stage) => ({ x, y, down }) while nobody is touching the page
    this.autoAfter = 14;      // seconds without input before the autopilot comes back
    this._raw = { x: 0, y: 0, down: false, pressed: false, released: false, wheel: 0 };
    this._listen();
    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
    window.__stage = this;
    stages.add(this);
  }

  _listen() {
    const r = this._raw, p = this.pointer;
    const at = (e) => { const b = this.canvas.getBoundingClientRect(); r.x = e.clientX - b.left; r.y = e.clientY - b.top; };
    const seen = (e) => { p.idle = 0; p.type = e.pointerType || 'mouse'; if (!p.user) { p.user = true; p.x = p.px = r.x; p.y = p.py = r.y; } };
    window.addEventListener('pointermove', (e) => { if (this._id !== undefined && e.pointerId !== this._id) return; at(e); p.inside = true; seen(e); }, { passive: true });
    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      at(e); seen(e);
      if (e.pointerType !== 'mouse') { p.x = p.px = r.x; p.y = p.py = r.y; }
      this._id = e.pointerId; r.down = true; r.pressed = true;
      try { this.canvas.setPointerCapture(e.pointerId); } catch { /* synthetic event */ }
    });
    const up = (e) => { if (this._id !== undefined && e.pointerId !== this._id) return; if (r.down) r.released = true; r.down = false; this._id = undefined; if (e.pointerType !== 'mouse') p.inside = false; };
    window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    document.addEventListener('pointerleave', () => { p.inside = false; });
    this.canvas.addEventListener('wheel', (e) => { r.wheel += e.deltaY * (e.deltaMode ? 30 : 1); }, { passive: true });
    /* a finger on a button and a key on the keyboard are a person too. Only real presses count: an autopilot may press buttons itself */
    for (const k of ['click', 'input']) document.getElementById('ui')?.addEventListener(k, (e) => { if (e.isTrusted) this.wake(); }, true);
    window.addEventListener('keydown', (e) => { if (e.isTrusted && !e.metaKey && !e.ctrlKey && !e.altKey && !/^(Tab|Shift|Control|Alt|Meta|Escape|\[|\])$/.test(e.key)) this.wake(); });
    window.addEventListener('blur', () => { if (r.down) { r.down = false; r.released = true; this._id = undefined; } });
  }

  /** The autopilot steps back and leaves everything where it is. */
  wake() { const p = this.pointer, r = this._raw; if (p.auto && p.idle > 0) { r.x = p.x; r.y = p.y; } p.user = true; p.idle = 0; }

  resize() {
    const b = this.host.getBoundingClientRect();
    const w = Math.max(1, Math.round(b.width)), h = Math.max(1, Math.round(b.height));
    let pr = Math.min(window.devicePixelRatio || 1, this.dprMax) * this.scale;
    pr = Math.min(pr, Math.sqrt(this.budget * 1e6 / (w * h)));
    const cw = Math.max(1, Math.round(w * pr)), ch = Math.max(1, Math.round(h * pr));
    if (this.canvas.width === cw && this.canvas.height === ch && this.w === w && this.h === h && this._sized) return;
    this.w = w; this.h = h; this.pr = pr; this._sized = true;
    if (!this.external) { this.canvas.width = cw; this.canvas.height = ch; }
    for (const f of this.resizers) f(w, h, pr);
  }
  onResize(f) { this.resizers.push(f); f(this.w, this.h, this.pr); return this; }
  after(sec, fn) { this.timers.push({ at: this.t + sec, fn }); }

  _point(dt) {
    const p = this.pointer, r = this._raw;
    p.idle += dt; p.px = p.x; p.py = p.y;
    const pilot = this.auto && (!p.user || (p.idle > this.autoAfter && !r.down));
    p.auto = !!pilot;
    if (pilot) {
      const a = this.auto(this.t, this) || {};
      if (a.x !== undefined) { p.x = a.x; p.y = a.y; }
      const d = !!a.down; p.pressed = d && !p.down; p.released = !d && p.down; p.down = d;
    } else {
      p.x = r.x; p.y = r.y; p.pressed = r.pressed; p.released = r.released; p.down = r.down || r.pressed;
      if (p.idle > 8 && p.user && this.auto && p.idle > this.autoAfter) p.user = false;
    }
    r.pressed = false; r.released = false; p.wheel = r.wheel; r.wheel = 0;
    p.dx = p.x - p.px; p.dy = p.y - p.py;
    const k = 1 - Math.exp(-dt * 18);
    p.vx += (p.dx / dt - p.vx) * k; p.vy += (p.dy / dt - p.vy) * k;
    /* a drag can leave the window: x and y follow it, the relative ones stop just outside the edge */
    p.u = Math.max(-0.1, Math.min(1.1, p.x / this.w)); p.v = Math.max(-0.1, Math.min(1.1, p.y / this.h)); p.nx = p.u * 2 - 1; p.ny = 1 - p.v * 2;
  }

  _tick(dt) {
    this.dt = dt; this.t += dt; this.frame++;
    if (this.timers.length) { const due = this.timers.filter((x) => x.at <= this.t); if (due.length) { this.timers = this.timers.filter((x) => x.at > this.t); for (const d of due) d.fn(); } }
    this._point(dt);
    this._draw?.(dt, this.t, this);
    if (this.frame === 1) this._seen();
  }

  /* Slow for a while: fewer pixels. No trouble for some seconds: try more again. A try that fails makes the next one wait three times as long. */
  _govern(ms) {
    if (!this.adaptive || ms > 250) return;
    this._ms += (ms - this._ms) * 0.08;
    if (this._hold > 0) { this._hold--; return; }
    if (this._ms > 21) {
      this._easy = 0; if (++this._slow <= 24 || this.scale <= this.min) return;
      if (this._tried !== undefined && this.t - this._tried < 8) this._wait *= 3;
      this._tried = undefined; this._slow = 0; this._hold = 40; this.scale = Math.max(this.min, this.scale * (this._ms > 34 ? 0.72 : 0.86)); this._ms = 14; this.resize();
    } else {
      this._slow = 0; if (this.scale >= 1 || this._wait > 120) return;
      if ((this._easy += ms / 1000) > this._wait) { this._easy = 0; this._hold = 40; this._tried = this.t; this.scale = Math.min(1, this.scale * 1.17); this.resize(); }
    }
  }

  /** Start the clock. draw(dt, t, stage) runs once per frame. */
  run(draw) {
    this._draw = draw;
    if (CAP) { nowRunning(); this._tick(1 / 60); return this; }
    /* shaders still compiling: the page stays alive, a light runs along the spectrum, and the picture comes when it is whole */
    this._cover = warming(this.host);
    if (busy()) warm().then(() => { if (!this.dead) this._go(); }); else this._go();
    return this;
  }
  /** The first picture is drawn: the canvas may be seen, and it fades in if something else was standing there. */
  _seen() {
    const c = this.canvas; c.classList.remove('unseen');
    if (cover?.el && !calm()) c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380, easing: 'ease-out' });
    this._cover?.();
  }
  _go() {
    nowRunning(); let last = performance.now();
    const loop = (now) => {
      if (this.dead) return;
      this._raf = requestAnimationFrame(loop);
      const ms = now - last; last = now;
      if (this.paused) return;
      this._govern(ms);
      this._tick(clamp(ms / 1000, 1 / 240, 1 / 20));
    };
    this._raf = requestAnimationFrame(loop);
  }
  stop() { this.dead = true; cancelAnimationFrame(this._raf); stages.delete(this); }
}

/** Run something every frame without a canvas (DOM rooms). */
export function ticker(fn) {
  const s = { t: 0, _tick(dt) { this.t += dt; fn(dt, this.t); } };
  stages.add(s);
  if (!CAP) { let last = performance.now(); const loop = (now) => { if (s.dead) return; requestAnimationFrame(loop); const dt = clamp((now - last) / 1000, 1 / 240, 1 / 20); last = now; s._tick(dt); }; requestAnimationFrame(loop); }
  return { stop() { s.dead = true; stages.delete(s); }, get t() { return s.t; } };
}
