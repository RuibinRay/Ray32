/*
 * One stage per room: a canvas that fills its host, a clock, a pointer and a governor that lowers the
 * drawing resolution when a machine cannot keep up. With ?cap in the address the clock only moves when
 * window.__cap.step(n) is called, which is how the previews and the trailer are filmed frame by frame.
 */
import { clamp } from './math.js';
import { busy, warm, nowRunning, caughtUp, painted } from './gl.js';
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
 * No room starts empty. Its first view is inside the page from the first paint on, tiny and out of focus (src/first.json,
 * made by tools/cover.mjs, laid behind everything by css/site.css), and the real picture comes up over it. If that takes
 * longer than a moment, a light runs along the spectrum. Call what this returns when the first picture is there. The page,
 * the room and the stage may all be waiting for something: there is one cover, and it goes when the last of them is done.
 */
let cover = null, page = null;
export function warming() {
  if (CAP) return () => {};
  const c = (cover ??= { waiting: 0, late: setTimeout(() => document.body.classList.add('warming'), 160) }); let over = false; c.waiting++;
  return () => {
    if (over) return; over = true; if (--c.waiting) return;
    if (cover === c) cover = null; clearTimeout(c.late); document.body.classList.remove('warming'); document.body.classList.add('lit');
  };
}
/** The page waits from its first line on, until the room starts its clock or comes to its end without one. */
export const opening = () => { page = warming(); }, opened = () => page?.();

/*
 * How often does the device ask for a picture while there is nothing to draw? As a rule 60 times a second or more. An iPhone that saves power
 * says 30, however little there is to do. That is listened to while the room is still loading, until its first pictures are done.
 */
const idle = []; let drawing = CAP;
if (!CAP) { let last = 0; const hear = (t) => { if (last && t - last < 250) idle.push(t - last); last = t; if (!drawing && idle.length < 120) requestAnimationFrame(hear); }; requestAnimationFrame(hear); }
/** Milliseconds from one picture to the next when nothing holds them up. 0: too few were heard, or they came without a beat, because loading kept the page busy. */
const own = () => { const s = [...idle].sort((a, b) => a - b), n = s.length; return n < 8 || s[n >> 1] - s[n >> 3] > 8 ? 0 : Math.min(34, s[n >> 2]); };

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
    if (!CAP) guard(canvas, document.body.dataset.room === 'cathode-ray');
    canvas.style.touchAction = touch;
    if (!CAP) canvas.classList.add('unseen');       // an opaque canvas is black until something is drawn on it
    this.t = 0; this.dt = 1 / 60; this.frame = 0; this.scale = 1; this.timers = []; this.resizers = [];
    this.w = 1; this.h = 1; this.pr = 1; this._ms = 12; this._beat = 0; this._slow = 0; this._hold = 0; this._easy = 0; this._wait = 4;
    this.pointer = { x: 0, y: 0, px: 0, py: 0, dx: 0, dy: 0, vx: 0, vy: 0, u: .5, v: .5, nx: 0, ny: 0, down: false, pressed: false, released: false, user: false, idle: 1e9, type: 'mouse', inside: false, wheel: 0 };
    this.auto = null;         // (t, stage) => ({ x, y, down }) while nobody is touching the page
    this.autoAfter = 14;      // seconds without input before the autopilot comes back
    this._raw = { x: 0, y: 0, down: false, pressed: false, released: false, wheel: 0 };
    this._listen();
    /* a canvas is empty from the moment its size changes until something is drawn on it. Once the clock runs, that happens right before the next picture */
    new ResizeObserver(() => { if (this._raf) this._fit = true; else this.resize(); }).observe(host);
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
    if (this.frame === 1) this.settled(() => this._seen());
  }

  /*
   * A graphics card really gets to know a shader when it draws with it for the first time, and on a first visit it stands still over
   * that for up to a third of a second. That belongs behind the view that is out of focus, not into the moment the room comes up. So
   * the canvas is seen as soon as two pictures in a row were finished without a wait, after .9 s at the latest. A canvas nobody sees
   * is not slowed down by the browser: without asking, the page would send far more pictures than the card can draw, and the whole
   * queue would be in the way when the room comes up. So the next one goes out when the last one is done. Meanwhile the room's clock
   * hardly moves, and nobody misses the beginning.
   */
  settled(fn) { if (CAP) { fn(); return; } const now = performance.now(); (this._early ??= { fns: [], from: now, sent: now, done: caughtUp(), quick: 0 }).fns.push(fn); }
  /** true: draw the next picture. */
  _settle() {
    const e = this._early, now = performance.now(), late = now - e.from > 900; if (!e.done() && !late) return false;
    e.quick = now - e.sent < 50 ? e.quick + 1 : 0; if (e.quick < 2 && !late) return true;
    this._early = null; drawing = true; this._beat = own(); this._ms = Math.max(12, this._beat); for (const f of e.fns) f(); return true;
  }

  /*
   * Slow for a while: fewer pixels. No trouble for some seconds: try more again. A try that fails makes the next one wait three times as long.
   * But is it slow because of the room? If the device has not asked for more while the room was loading, there is nothing to win: fewer pixels
   * would only be fewer pixels. Somebody may also turn power saving on in the middle of a visit. So eight pictures are weighed first, from their
   * first line to the moment the card has done them. If that is much less than what lies between two pictures, or if two steps down made nothing
   * quicker, it is the device's own beat, and that is fine.
   */
  _govern(ms) {
    if (!this.adaptive || ms > 250) return;
    this._ms += (ms - this._ms) * 0.08;
    if (this._hold > 0) { this._hold--; return; }
    const most = Math.max(21, this._beat * 1.25);
    if (this._ms > most) {
      this._easy = 0; if (++this._slow <= 24 || this.scale <= this.min) return;
      const work = this._weigh(); if (work === undefined) return; const light = work < this._ms * .6, first = !this._was || this.t - this._was.t > 8;
      if ((this._again = !light && first && !this._again)) return;                                       // it may have been busy with something else just then: look twice before the first step
      if (first) this._was = { ms: this._ms, scale: this.scale, steps: 0, t: 0 }; const was = this._was;      // the steps of one try belong together
      if (light || (was.steps > 1 && this._ms > was.ms * .92)) { this._beat = this._ms; this._slow = 0; this._was = null; if (this.scale < was.scale) { this.scale = was.scale; this._hold = 40; this.resize(); } return; }
      was.steps++; was.t = this.t; if (this._tried !== undefined && this.t - this._tried < 8) this._wait *= 3;
      this._tried = undefined; this._slow = 0; this._hold = 40; this.scale = Math.max(this.min, this.scale * (this._ms > most * 1.6 ? 0.72 : 0.86)); this._ms = Math.max(14, this._beat); this.resize();
    } else {
      this._slow = 0; if (this._beat > 21 && this._ms < 21) this._beat = 0; if (this.scale >= 1 || this._wait > 120) return;
      if ((this._easy += ms / 1000) > this._wait) { this._easy = 0; this._hold = 40; this._tried = this.t; this.scale = Math.min(1, this.scale * 1.17); this.resize(); }
    }
  }

  /** How long does the room need for one picture? undefined until eight of them were weighed. A canvas without the card's own language cannot be asked: there only trying helps. */
  _weigh() { if (!painted()) return Infinity; const w = (this._work ??= []); if (w.length < 8) return undefined; this._work = null; return (this._took = w.sort((a, b) => a - b)[4]); }

  /** Start the clock. draw(dt, t, stage) runs once per frame. */
  run(draw) {
    this._draw = draw;
    if (CAP) { nowRunning(); this._tick(1 / 60); return this; }
    /* shaders still compiling: the page stays alive, a light runs along the spectrum, and the picture comes when it is whole */
    this._cover = warming(); opened();
    if (busy()) warm().then(() => { if (!this.dead) this._go(); }); else this._go();
    return this;
  }
  /** The first picture is drawn: the canvas may be seen, and it comes up over the one that is out of focus. A room that still hides its canvas does that itself. */
  _seen() {
    const c = this.canvas; c.classList.remove('unseen');
    if (!CAP && !calm() && c.style.opacity !== '0' && c.style.visibility !== 'hidden') c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380, easing: 'ease-out' });
    this._cover?.();
  }
  _go() {
    nowRunning(); let last = performance.now();
    const loop = (now) => {
      if (this.dead) return;
      this._raf = requestAnimationFrame(loop);
      const ms = now - last; last = now;
      if (this.paused) return;
      if (!this._early) this._govern(ms); else if (!this._settle()) return;
      if (this._fit) { this._fit = false; this.resize(); }
      const from = performance.now(); this._tick(this._early ? 1 / 240 : clamp(ms / 1000, 1 / 240, 1 / 20)); if (this._early) { this._early.sent = performance.now(); this._early.done = caughtUp(); }
      else if (this._work) { const w = this._work, done = caughtUp(), look = () => { if (done()) w.push(performance.now() - from); else setTimeout(look, 2); }; setTimeout(look); }
    };
    this._raf = requestAnimationFrame(loop);
  }
  stop() { this.dead = true; cancelAnimationFrame(this._raf); stages.delete(this); }
}

/**
 * Two pictures in a row came without a wait: the browser has built everything it needs for what is on the page now. For rooms
 * without a canvas, which show each of their looks once like this before anybody sees them. Never longer than `most` ms.
 */
export const steady = (most = 600) => new Promise((done) => {
  let from = 0, last = 0, gap = 0, quick = 0;                 // a slow phone that keeps its pace is steady as well: quick, or no slower than the picture before
  const look = (now) => { from ||= now; const d = last ? now - last : 1e4; quick = d < Math.max(40, Math.min(gap * 1.4, 90)) ? quick + 1 : 0; gap = last ? d : 0; last = now; if (quick > 1 || now - from > most) done(); else requestAnimationFrame(look); };
  requestAnimationFrame(look);
});

/** Run something every frame without a canvas (DOM rooms). */
export function ticker(fn) {
  const s = { t: 0, _tick(dt) { this.t += dt; fn(dt, this.t); } };
  stages.add(s);
  if (!CAP) { let last = performance.now(); const loop = (now) => { if (s.dead) return; requestAnimationFrame(loop); const dt = clamp((now - last) / 1000, 1 / 240, 1 / 20); last = now; s._tick(dt); }; requestAnimationFrame(loop); }
  return { stop() { s.dead = true; stages.delete(s); }, get t() { return s.t; } };
}
