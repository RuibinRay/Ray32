/* RESPRAY: one page in eight designs. The page under the paint is always real; the paint is a picture of the next one. */
import { Stage, CAP, params } from '../engine/stage.js';
import { room, start, el, typeset, notch } from '../engine/frame.js';
import { context, loadImage, warm } from '../engine/gl.js';
import { clamp, lerp, ease, rng, Spring, upright } from '../engine/math.js';
import { DESIGNS, pageHTML } from './respray/page.js';
import { paintshop, NOZZLE, HOSE, GUN_RATIO } from './respray/paint.js';

const ENOUGH = 0.7, N = DESIGNS.length, ART = { desk: [1080, 720], phone: [360, 640] };
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const clean = params.has('clean'), rnd = rng(6);

start(async () => {
  window.__ready = false;
  const { stage: host, ui, hint, sound, calm } = room();
  const tins = DESIGNS.map((d) => rgb(d.c));

  /* ---- the panel: two copies of the same page, one showing, one waiting in its next clothes */
  const page = (on) => { const a = el('article', { className: 'page', html: pageHTML() }); a.setAttribute('aria-label', 'A landing page'); a.inert = !on; return a; };
  const panel = el('div', { className: 'panel' }), sheets = [page(true), page(false)]; panel.append(...sheets); host.append(panel);
  const canvas = el('canvas', { role: 'img' }); canvas.setAttribute('aria-label', 'A spray gun painting the next design over the page'); host.append(canvas);
  context(canvas, { alpha: true, premultipliedAlpha: true }); await new Promise((r) => setTimeout(r));   // waking the graphics chip takes a while, so it gets a turn of its own
  const [gun0, gun1, mask] = await Promise.all(['gun-0', 'gun-1', 'gun-m'].map((n) => loadImage(`../assets/respray/${n}.webp`)));
  const shop = paintshop(canvas, { gun0, gun1, mask });

  let size = '', cur = Math.max(0, DESIGNS.findIndex((d) => d.id === params.get('d'))), box = [0, 0, 1080, 720], S = 60;
  let nxt = (cur + 1) % N, loaded = false, ready = false;                  // loaded: its picture is on the graphics card. ready: its live page can take over
  const wear = (sheet, i) => { sheet.dataset.d = DESIGNS[i].id; sheet.dataset.size = size; };
  const stills = new Map(), still = (i) => { const k = `${DESIGNS[i].id}-${size}`; if (!stills.has(k)) stills.set(k, loadImage(`../assets/respray/${k}.webp`).then((im) => im.decode().then(() => im))); return stills.get(k); };
  const dressed = async (i) => { await typeset(DESIGNS[i].fonts); await Promise.all([...sheets[1].querySelectorAll('img')].map((m) => m.decode().catch(() => {}))); };

  /* ---- state of the job */
  const s = { fill: 0, paint: 1, wet: 0, t: 0, grain: 1, tin: tins[nxt], runs: [], mist: [0, 0, 60, 0], quiet: [0, 0, 1, 1], quiet2: [-900, -900, 1, 1], quiet3: [-900, -900, 1, 1], gun: { pos: [0, 0], size: [200, 300], rot: 0, trig: 0, level: 0.13, slosh: 0, alpha: 0, back: 1, hose: new Float32Array(8), shadowHose: new Float32Array(8) } };
  let phase = 'paint', clock = 0, cover = 0, let_go = false, cool = 0, done = 0;
  const GW = 30, GH = 24, grid = new Float32Array(GW * GH);

  /** Load a paint. If some of another colour is already on the panel, that stays under the new one. */
  async function load(i) {
    if (phase !== 'paint') { queue = i; return; }
    if (loaded && cover > 0.004 && i !== nxt) { shop.keep(s, Math.min(2, stage.pr)); s.runs.length = 0; grid.fill(0); cover = 0; }
    nxt = i; loaded = ready = false; s.tin = tins[i]; level.set(0.31); level.to = 0.115; show();
    const im = await still(i); if (nxt !== i) return; shop.picture(im); loaded = true;
    wear(sheets[1], i); await dressed(i); if (nxt === i) ready = true;
  }
  let queue = null;

  /** The paint is dry: the real page steps in where its picture was. */
  function reveal() {
    phase = 'reveal'; clock = 0; done++; cur = nxt;
    sheets.reverse(); sheets[0].inert = false; sheets[1].inert = true; panel.append(sheets[0]); shop.strip();
    note(); if (sound.on) { sound.tone({ f: 620, d: 0.5, g: 0.05, wet: 0.7 }); sound.tone({ f: 930, d: 0.7, g: 0.035, wet: 0.7 }); }
  }

  /* ---- spraying */
  function puff(x, y, amount) {
    const rx = S * 0.86, ry = S * 1.16; shop.puff(x, y, rx, ry, amount);
    const cw = box[2] / GW, ch = box[3] / GH, i0 = Math.max(0, Math.floor((x - box[0] - rx * 3) / cw)), i1 = Math.min(GW - 1, Math.ceil((x - box[0] + rx * 3) / cw)), j0 = Math.max(0, Math.floor((y - box[1] - ry * 3) / ch)), j1 = Math.min(GH - 1, Math.ceil((y - box[1] + ry * 3) / ch));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = (box[0] + (i + 0.5) * cw - x) / rx, dy = (box[1] + (j + 0.5) * ch - y) / ry; grid[j * GW + i] += amount * Math.exp(-0.5 * (dx * dx + dy * dy)); }
  }
  const thick = (x, y) => { const i = Math.floor((x - box[0]) / box[2] * GW), j = Math.floor((y - box[1]) / box[3] * GH); return i < 0 || j < 0 || i >= GW || j >= GH ? 0 : grid[j * GW + i]; };
  function spit(x, y, n) { for (let i = 0; i < n; i++) { const a = rnd() * 6.283, d = S * (0.4 + rnd() * 1.5), r = 0.9 + rnd() * rnd() * 3.2; shop.puff(x + Math.cos(a) * d, y + Math.sin(a) * d, r, r * (1 + rnd() * 0.5), 5); } }
  function run(x, y, far = 1) {
    if (s.runs.length >= 10 || x < box[0] + 6 || x > box[0] + box[2] - 6 || y > box[1] + box[3] - 20) return;
    const k = box[3] / 640; s.runs.push({ x, y, y1: y + 2, w: (2.6 + rnd() * 2.4) * Math.max(0.8, k), wet: 1, seed: rnd() * 6.28, v: (110 + rnd() * 130) * k * far, len: (50 + rnd() * 190) * k * far, age: 0 });
  }
  function spray(x0, y0, x1, y1, dt) {
    const d = Math.hypot(x1 - x0, y1 - y0), n = clamp(Math.ceil(d / (S * 0.24)), 1, 14), rate = (job ? 32 : 23) * dt / n;
    for (let i = 0; i < n; i++) { const k = (i + rnd()) / n; puff(lerp(x0, x1, k), lerp(y0, y1, k), rate * (0.75 + rnd() * 0.5)); }
    if (rnd() < dt * 7) spit(x1, y1, 1);
    if (cool <= 0 && thick(x1, y1) > 9) { run(x1 + (rnd() - 0.5) * S * 1.5, y1 + S * (0.2 + rnd() * 0.6)); cool = 0.12 + rnd() * 0.3; }
  }

  /* ---- hands: the visitor's, or the painter's when nobody is here */
  const P = { x: 0, y: 0, px: 0, py: 0, sx: 0, sy: 0, down: false, id: null, inside: false, link: null, held: 0, on: false, idle: 1e9, used: false, words: false, last: -1e9 };
  const at = (e) => { const b = host.getBoundingClientRect(); P.x = e.clientX - b.left; P.y = e.clientY - b.top; };
  const overLink = (e) => e.target.closest?.('.page a');
  const trigger = () => { if (P.on) return; P.on = true; P.px = P.x; P.py = P.y; host.classList.add('spraying'); if (loaded && phase === 'paint') spit(P.x, P.y, 5); sound.noise({ f: 3200, to: 5200, d: 0.05, g: 0.12, q: 2 }); };
  addEventListener('pointermove', (e) => {
    if (P.id !== null && e.pointerId !== P.id) return; if (e.pointerType === 'touch' && P.id === null) return;
    at(e); P.inside = P.id !== null || host.contains(e.target); if (P.inside) { P.idle = 0; P.used = true; job = null; rest = 25; asked = false; }
    if (P.id === null) { const a = overLink(e); if (a !== P.link) { P.link = a; host.classList.toggle('reading', !!a); } }
    else if (!P.words && !P.on && Math.hypot(P.x - P.sx, P.y - P.sy) > 5) trigger();
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { if (P.id === null) P.inside = false; });
  host.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || P.id !== null) return; at(e); P.sx = P.x; P.sy = P.y; P.id = e.pointerId; P.held = 0; P.inside = true; P.idle = 0; P.used = true; P.on = false; job = null; rest = 25; asked = false; P.slid = false;
    P.words = e.timeStamp - P.last < 420 && Math.hypot(P.x - P.lx, P.y - P.ly) < 8; P.last = e.timeStamp; P.lx = P.x; P.ly = P.y; P.link = overLink(e); P.down = !P.words;
    if (P.down) { getSelection()?.removeAllRanges(); if (!P.link) trigger(); }
    try { host.setPointerCapture(e.pointerId); } catch { /* synthetic event */ }
    if (e.pointerType === 'touch' || P.link) try { host.releasePointerCapture(e.pointerId); } catch { /* not held */ }
  });
  const up = (e) => { if (e.pointerId !== P.id) return; P.id = null; P.slid = P.on; P.down = P.on = false; let_go = false; host.classList.remove('spraying'); if (e.pointerType === 'touch') { P.inside = false; P.link = null; } };
  addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('blur', () => { if (P.id !== null) up({ pointerId: P.id }); });
  panel.addEventListener('mousedown', (e) => { if (!P.words) e.preventDefault(); });
  panel.addEventListener('click', (e) => { if (P.slid && e.detail) { e.preventDefault(); e.stopPropagation(); } }, true);
  panel.addEventListener('dragstart', (e) => e.preventDefault());
  host.addEventListener('contextmenu', (e) => { if (P.on) e.preventDefault(); });

  /** The painter: rows across the panel, a little past both edges, the way a real one works. */
  let job = null, rest = CAP ? 0.05 : 0.9, asked = false;                 // rest: seconds until the painter starts again
  const paint = (row, rows = 4.3, drips = []) => { job = { t: 0, row, rows, drips: [...drips], x: null }; };
  const where = (u, rows) => { const i = Math.floor(u), f = u - i, x = 0.5 - 0.6 * Math.cos(Math.PI * f), y = 0.13 + (0.92 / rows) * (i + ease.inOut(clamp((f - 0.7) / 0.3, 0, 1)) - 0) + 0.018 * Math.sin(u * 7.3); return [box[0] + box[2] * (i % 2 ? 1 - x : x), box[1] + box[3] * y]; };
  const DRIPS = [[0.38, 0.4], [1.62, 0.85], [2.3, 0.7], [1.31, 0.5]];

  /* ---- the paints */
  const lids = DESIGNS.map((d, i) => {
    const b = el('button', { type: 'button', className: 'lid', html: '<svg viewBox="0 0 44 44" aria-hidden="true"><circle class="rim" cx="22" cy="22" r="15.5"/><circle class="track" cx="22" cy="22" r="19.5"/><circle class="full" cx="22" cy="22" r="19.5" pathLength="1"/></svg>' });
    b.setAttribute('aria-label', `${d.name}, ${d.year}`); b.style.setProperty('--c', d.c);
    b.addEventListener('click', (e) => { P.used = true; P.idle = 0; job = null; if (phase === 'paint' && i === cur) { say(`${d.name} is already on the panel. Pick another paint.`, 'Already on.'); return; } clink(); rest = e.detail ? 3.2 : 0.1; asked = true; load(i); say(`${d.name} is in the gun. Hold and spray.`, `Next: ${d.name}.`); });
    b.addEventListener('pointerenter', () => note(i)); b.addEventListener('focus', () => note(i)); b.addEventListener('pointerleave', () => note()); b.addEventListener('blur', () => note());
    return b;
  });
  const name = el('p', { className: 'name' }), live = el('p', { className: 'sr' }); live.setAttribute('aria-live', 'polite');
  const row = el('div', { className: 'lids', role: 'group' }, lids); row.setAttribute('aria-label', 'Paints'); ui.className = 'paints'; ui.append(row, name, live);
  const say = (t, short = t) => { hint(size === 'phone' ? short : t); live.textContent = t; };
  const note = (i = cur) => { const d = DESIGNS[i], h = `<b>${d.name}</b> ${d.year}`; if (name.innerHTML !== h) name.innerHTML = h; };
  const show = () => lids.forEach((b, i) => { b.setAttribute('aria-pressed', i === nxt); b.classList.toggle('showing', i === cur); });
  const clink = () => { if (sound.on) for (let i = 0; i < 4; i++) sound.tone({ f: 2100 + rnd() * 1700, d: 0.05, g: 0.05, type: 'triangle', when: sound.ctx.currentTime + i * 0.055 + rnd() * 0.02, wet: 0.3 }); };
  const hiss = sound.bed({ type: 'bandpass', f: 5200, q: 0.55 });

  /* ---- where everything stands */
  const label = document.getElementById('label'); let corner = null;   // where the words in the bottom right corner begin
  function layout(w, h) {
    const edge = clamp(w * 0.022, 16, 32) + notch(), up = upright(w, h), kind = up || w / h < 0.82 ? 'phone' : 'desk', [aw, ah] = ART[kind]; let k, x, y;
    if (clean) { k = Math.min((w - Math.min(126, w * 0.12)) / aw, (h - 44) / ah); x = (w - aw * k) / 2; y = (h - ah * k) / 2; }
    else if (up) { const top = 110, foot = 78; k = Math.min((w - 18) / aw, (h - top - foot) / ah); x = (w - aw * k) / 2; y = top + Math.max(0, (h - top - foot - ah * k) / 2); }
    else if (h < 560) { const left = 262 + notch(), side = 60 + edge, top = 48, foot = 26; k = Math.min((w - left - side) / aw, (h - top - foot) / ah); x = w - side - aw * k; y = top + (h - top - foot - ah * k) / 2; }      // a phone on its side: the paints stand beside the sheet
    else {
      const top = 76, under = 74 + edge, left = 442 + edge, side = Math.min((w - left - edge) / aw, (h - top - under) / ah), over = Math.min((w - edge * 2) / aw, (h - top - under - 210) / ah);
      if (side >= over) { k = side; x = w - edge - aw * k; y = top + Math.max(0, h - top - under - ah * k) * 0.32; } else { k = over; x = (w - aw * k) / 2; y = top; }
    }
    box = [Math.round(x), Math.round(y), Math.round(aw * k), Math.round(ah * k)]; S = Math.sqrt(box[2] * box[3]) * 0.083;
    Object.assign(panel.style, { left: box[0] + 'px', top: box[1] + 'px', width: box[2] + 'px', height: box[3] + 'px' }); panel.style.setProperty('--zoom', box[2] / aw);
    ui.style.setProperty('--x', box[0] + 'px'); ui.style.setProperty('--y', box[1] + box[3] + 'px'); ui.style.setProperty('--w', box[2] + 'px'); ui.style.setProperty('--m', box[1] + box[3] / 2 + 'px'); ui.classList.toggle('tight', box[0] + 586 > w - edge + 8);      // eight lids and the longest name beside them
    s.gun.size = [0, 0]; s.gun.size[1] = clamp(box[3] * (kind === 'phone' ? 0.42 : 0.6), 210, 460); s.gun.size[0] = s.gun.size[1] * GUN_RATIO; s.grain = (window.devicePixelRatio || 1) > 1.5 ? 1.35 : 1;
    const clear = (e) => { const r = clean || !e ? null : e.getBoundingClientRect(); return r ? [r.left + r.width / 2, r.top + r.height / 2, r.width / 2, r.height / 2] : [-900, -900, 1, 1]; }; s.quiet = clear(label); s.quiet2 = clear(document.querySelector('.next')); s.quiet3 = clear(document.querySelector('.top .tools'));
    corner = clean || up || h < 560 ? null : [box[0] + box[2] - 190, box[1] + box[3] - 64];
    shop.place(box, kind, [tins[4 % N].map(() => 0.93), tins[2], tins[6], tins[7]].map((c, i) => (i ? c : tins[1])));
    if (kind !== size) { size = kind; for (const q of sheets) q.dataset.size = kind; wear(sheets[0], cur); grid.fill(0); cover = 0; s.runs.length = 0; shop.strip(); if (phase !== 'paint') { phase = 'paint'; s.fill = 0; s.paint = 1; } loaded = false; load(nxt); }
  }

  const level = new Spring(0.115, { stiffness: 26, damping: 0.7 }), slosh = new Spring(0, { stiffness: 120, damping: 0.25 }), sway = new Spring(0, { stiffness: 90, damping: 0.7 }), hx = new Spring(0, { stiffness: 60, damping: 0.55 }), hy = new Spring(0, { stiffness: 60, damping: 0.55 }), turn = new Spring(0, { stiffness: 70, damping: 0.95 });
  const rndShake = (on) => (on ? (rnd() - 0.5) * 0.7 : 0);
  const stage = new Stage({ host, canvas, dpr: 2, budget: 5 }); let gx = 0, gy = 0, vx = 0, first = true;
  await warm(); stage.onResize(layout); show(); note();
  await dressed(cur); for (const n of [panel, ui]) n.classList.add('ready'); await still(nxt); if (CAP) await Promise.all([still((nxt + 1) % N), ...DESIGNS[(nxt + 1) % N].fonts.map((f) => document.fonts.load(f))]);
  for (let i = 0; i < 40 && !ready; i++) await new Promise((r) => setTimeout(r, 25));

  stage.run((dt, t, st) => {
    s.t = t; P.idle += dt; cool -= dt;
    /* a press on a link becomes a spray if it lasts */
    if (P.down && !P.on && (P.held += dt) > 0.18) trigger();
    const mine = P.used && (P.id !== null || P.inside || P.idle < 1.5) && !job; let on = false, x = P.x, y = P.y, seen = mine && (P.inside || P.id !== null);

    if (!job && phase === 'paint' && loaded && !P.on && (asked || !calm()) && (rest -= dt) <= 0) { if (!asked) P.used = false; if (calm()) cover = 1; else paint(CAP ? 0.62 : asked ? 0.8 : 1.05, 4.3, DRIPS); asked = false; }
    if (job) {
      job.t += dt; const u = job.t / job.row; [x, y] = where(u, job.rows); on = phase === 'paint' && x > box[0] - box[2] * 0.015 && x < box[0] + box[2] * 1.015; seen = phase === 'paint' || clock < 0.4;
      while (phase === 'paint' && job.drips.length && u > job.drips[0][0]) { const [, far] = job.drips.shift(); run(x, y + S * 0.35, far); }
      if (job.x === null) { job.x = x; job.y = y; } P.px = job.x; P.py = job.y; job.x = x; job.y = y; if (phase === 'paint' && u > job.rows + 0.2) { job = null; cover = 1; }
    } else if (P.on) on = true;

    /* paint goes on only while there is something to paint with, and one press finishes one design at most */
    if (phase !== 'paint' && P.on) let_go = true; const live_ = on && loaded && phase === 'paint' && !(let_go && P.on);
    if (live_) { spray(P.px, P.py, x, y, dt); let sum = 0; for (let i = 0; i < grid.length; i++) sum += 1 - Math.exp(-grid[i]); cover = sum / grid.length; level.to = lerp(0.115, 0.3, clamp(cover / ENOUGH, 0, 1)); }
    P.px = x; P.py = y;
    if (phase === 'paint' && cover >= ENOUGH) { phase = 'fill'; clock = 0; for (const r of s.runs) r.len = Math.min(r.len, r.y1 - r.y + 24); if (sound.on) sound.noise({ f: 900, to: 6500, d: 0.7, a: 0.25, g: 0.1, q: 0.7, wet: 0.4 }); }
    clock += dt;
    if (phase === 'fill') { const T = CAP ? 0.5 : 0.75; s.fill = ease.inOut(clamp(clock / T, 0, 1)); s.wet += (1.5 - s.wet) * (1 - Math.exp(-dt * 5)); if (clock > T && ready) reveal(); }
    else s.wet *= Math.exp(-dt / 1.5);
    if (phase === 'reveal') { s.paint = clamp(1 - clock / 0.22, 0, 1); if (s.paint === 0) { shop.settle(s); s.runs.length = 0; s.fill = 0; s.paint = 1; grid.fill(0); cover = 0; phase = 'paint'; job = null; rest = P.used ? 25 : CAP ? (done > 1 ? 2.4 : 0.05) : 4.5; const n = queue ?? (cur + 1) % N; queue = null; load(n); show(); if (P.used) say(done === 1 ? `That is the live page now. Next in the gun: ${DESIGNS[n].name}.` : `Next in the gun: ${DESIGNS[n].name}. Hold and spray.`, `Next: ${DESIGNS[n].name}.`); } }

    for (let i = s.runs.length - 1; i >= 0; i--) {
      const r = s.runs[i]; r.age += dt; const left = 1 - (r.y1 - r.y) / r.len;
      if (left > 0.01 && phase !== 'reveal') { const v = r.v * (0.3 + 0.7 * left) * (0.55 + 0.45 * Math.sin(r.age * 5 + r.seed)) + 4, y0 = r.y1; r.y1 = Math.min(r.y1 + v * dt, box[1] + box[3] - r.w); shop.puff(r.x + 1.6 * Math.sin(y0 * 0.021 + r.seed), r.y1, r.w * 0.42, Math.max(r.w * 0.5, (r.y1 - y0) * 0.8), 2.2, 0.35); }
      if (left < 0.06 || phase !== 'paint' || r.age > 6) { r.wet -= dt / (phase === 'paint' ? 1.8 : 0.45); if (r.wet <= 0) s.runs.splice(i, 1); }
    }
    shop.dry(dt, 1.7);

    /* the gun */
    const g = s.gun; if (first || (seen && g.alpha < 0.02)) { gx = x + (job ? box[2] * 0.4 : 0); gy = y; first = false; } const k = job ? 1 - Math.exp(-dt * 16) : 1, ox = gx; gx += (x - gx) * k; gy += (y - gy) * k; vx += ((gx - ox) / dt - vx) * (1 - Math.exp(-dt * 12));
    const read = !!P.link && !P.on && !job; g.alpha += ((seen && !read ? 1 : 0) - g.alpha) * (1 - Math.exp(-dt * (read ? 22 : 11))); g.trig += ((on ? 1 : 0) - g.trig) * (1 - Math.exp(-dt * 26)); g.back += ((on ? 0 : 1) - g.back) * (1 - Math.exp(-dt * 9));
    const H = g.size[1]; sway.to = clamp(vx / 7000, -0.1, 0.1); sway.step(dt); g.rot = sway.x; g.pos = [gx + H * (0.1 + 0.1 * g.back) + rndShake(on), gy + H * (0.075 + 0.1 * g.back)]; level.step(dt); slosh.to = clamp(-vx / 9000, -0.12, 0.12); slosh.step(dt); g.level = level.x; g.slosh = slosh.x;
    const c = Math.cos(g.rot), n = Math.sin(g.rot), lx = (HOSE[0] - NOZZLE[0]) * g.size[0], ly = (HOSE[1] - NOZZLE[1]) * H, ax = g.pos[0] + lx * c - ly * n, ay = g.pos[1] + lx * n + ly * c; hx.to = ax; hy.to = ay; if (g.alpha < 0.03) { hx.set(ax); hy.set(ay); } hx.step(dt); hy.step(dt); hx.x = clamp(hx.x, ax - H * 0.42, ax + H * 0.42); hy.x = clamp(hy.x, ay - H * 0.3, ay + H * 0.5);
    /* the hose leaves through the floor, left of the words in that corner, or, with the gun far to the right, through the side above them */
    if (!corner) turn.set(0); else if (Math.abs(ax - corner[0] + 40) > 14) turn.to = ax > corner[0] - 40 ? 1 : 0; if (g.alpha < 0.03) turn.set(turn.to); const b = turn.step(dt), out = corner ? corner[1] : 0;
    const ex = lerp(Math.min(corner ? corner[0] - 70 : st.w + 40, ax + H * 0.75), st.w + 50, b), ey = lerp(Math.max(st.h + 60, ay + H * 0.4), Math.max(out, ay + H * 0.12), b), my = hy.x + H * 0.72, dx = 0.1 * c - n, dy = c + 0.1 * n;
    g.hose.set([ax, ay, ax + dx * H * 0.34, ay + dy * H * 0.34, hx.x + H * 0.12, lerp(my, Math.min(my, Math.max(out - 10, ay + H * 0.2)), b), ex, ey]);
    const lift = H * (0.07 + 0.05 * g.back); for (let i = 0; i < 8; i += 2) { g.shadowHose[i] = g.hose[i] + lift; g.shadowHose[i + 1] = g.hose[i + 1] + lift * 1.35; }
    s.mist[0] = x; s.mist[1] = y; s.mist[2] = S * 1.25; s.mist[3] = g.trig * (loaded ? 1 : 0.4) * (0.86 + 0.14 * Math.sin(t * 47)) * (on ? 1 : 0.6);
    hiss.level(on ? 0.13 + Math.min(0.05, Math.abs(vx) / 40000) : 0); hiss.freq(4600 + Math.min(1800, Math.abs(vx) * 0.9));
    const full = phase === 'paint' ? clamp(cover / ENOUGH, 0, 1) : 1; if (Math.abs(full - (lids.f ?? -1)) > 0.004 || lids.i !== nxt) { lids[lids.i ?? 0].style.setProperty('--f', 0); lids[nxt].style.setProperty('--f', full); lids.f = full; lids.i = nxt; }
    shop.draw(s, st.w, st.h, st.pr);
  });
  window.__room = { s, P, get cover() { return cover; }, get phase() { return phase; }, get cur() { return DESIGNS[cur].id; }, get nxt() { return DESIGNS[nxt].id; }, load };
  window.__ready = true;
});
