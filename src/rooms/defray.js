/*
 * DEFRAY: app design.
 * A bill splitting app that works, running live on a phone, and one slider that takes the same running screen from
 * pencil to grey boxes to finished to pulled apart. Nothing is swapped: every part of the app hands its live box to
 * draft.js, which draws that box anywhere between sketch and finished while the app underneath keeps working.
 * The money is in defray/sums.js, the drawings in defray/art.js.
 */
import { ticker, steady, calm, CAP, params } from '../engine/stage.js';
import { room, start, el, typeset } from '../engine/frame.js';
import { toClipboard } from '../engine/clipboard.js';
import { clamp, lerp, inv, smooth, mod, noise, Spring, ease } from '../engine/math.js';
import { PEOPLE, FOOD } from './defray/art.js';
import { split, bill, settle, money } from './defray/sums.js';
import { Draft } from './defray/draft.js';

const STOPS = ['Sketch', 'Wireframe', 'Design', 'Code'];
const BEZEL = 11, CORNER = 46, FACE = 56, MINI = 26;
const buzz = (ms) => { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms); };      // a phone only hums after the first real tap
const TILT = 0.22, BAND = 0.32;                       // the slope and the width of the wave that redraws the screen
const COLS = ['bill', 'rows', 'sheet', 'controls', 'faces', 'editor'];
const set = (n, p, v) => { const k = '_' + p; if (n[k] !== v) { n[k] = v; n.style[p] = v; } };
const svgOf = (art, z = 1) => { const s = 100 / z; return `<svg viewBox="${50 - s / 2} ${47 - 47 / z} ${s} ${s}" aria-hidden="true">${art}</svg>`; };
const ICON = {
  plus: '<svg viewBox="0 0 20 20"><path d="M10 3V17M3 10H17"/></svg>',
  back: '<svg viewBox="0 0 28 20"><path d="M9 2H25V18H9L2 10ZM13 6.500L20 13.500M20 6.500L13 13.500"/></svg>',
  status: '<svg viewBox="0 0 62 14"><path d="M1 9.500h3V13H1zM6 7h3v6H6zM11 4.500h3V13h-3zM16 2h3v11h-3z"/><path d="M27 12.800l2.600-3.100a3.900 3.900 0 0 0-5.200 0zM22.200 7.300l1.300 1.600a5.500 5.500 0 0 1 7 0l1.300-1.600a7.600 7.600 0 0 0-9.600 0zM19.900 4.500l1.300 1.600a9.200 9.200 0 0 1 11.600 0l1.300-1.600a11.300 11.300 0 0 0-14.200 0z"/><path d="M41.500 1.500h15A2.500 2.500 0 0 1 59 4v6a2.500 2.500 0 0 1-2.500 2.500h-15A2.500 2.500 0 0 1 39 10V4a2.500 2.500 0 0 1 2.500-2.500zm0 1.300A1.200 1.200 0 0 0 40.300 4v6a1.200 1.200 0 0 0 1.200 1.200h15a1.200 1.200 0 0 0 1.200-1.200V4a1.200 1.200 0 0 0-1.200-1.200zM41.500 4h12v6h-12zM60 5.200c1.200.3 1.200 3.300 0 3.600z"/></svg>',
};

/* ---------------------------------------------------------------- numbers that roll, one spring per digit */
class Roll {
  constructor(node, text) { this.n = node; node.classList.add('roll'); this.d = []; this.set(text, true); }
  set(text, now) {
    if (text === this.text) return; const shape = text.replace(/\d/g, '0');
    if (shape !== this.shape) {
      this.shape = shape; const old = this.d.reverse(); this.d = []; this.n.replaceChildren();
      const nd = shape.replace(/[^0]/g, '').length;
      for (const ch of text) {
        if (/\d/.test(ch)) { const k = nd - 1 - this.d.length, o = old[k], c = el('span', { className: 'c' }, el('i'), el('i')); this.n.append(c); this.d.push({ c, a: c.firstChild, b: c.lastChild, s: Object.assign(new Spring(o ? o.s.x : 0, { stiffness: 210 - k * 18, damping: 0.86 }), { v: o ? o.s.v : 0 }), k: '' }); }
        else this.n.append(el('span', {}, ch));
      }
    }
    const digits = text.replace(/\D/g, ''); this.d.forEach((d, i) => { const g = +digits[i]; if (now) { d.s.set(g); } else d.s.to = Math.round(d.s.x + mod(g - d.s.x + 5, 10) - 5 + 1e-6); d.live = true; });
    this.text = text; this.n.dataset.t = text;
  }
  step(dt) {
    for (const d of this.d) {
      if (!d.live) continue; d.s.step(dt); if (d.s.still) { d.s.set(Math.round(d.s.x)); d.live = false; }
      const f = Math.floor(d.s.x), r = d.s.x - f, k = mod(f, 10); if (d.k !== k) { d.k = k; d.a.textContent = k; d.b.textContent = (k + 1) % 10; }
      d.a.style.transform = `translateY(${-r * 100}%)`; d.b.style.transform = `translateY(${(1 - r) * 100}%)`; d.b.style.visibility = r ? 'visible' : 'hidden';
    }
  }
}

start(async () => {
  window.__ready = false;
  const { ui, sound } = room(), root = document.documentElement, clean = params.has('clean'), host = document.getElementById('stage');
  await typeset(['600 17px Gabarito', '800 30px Gabarito', '27px "Nanum Pen Script"']);

  /* ------------------------------------------------------------ the bill */
  const fresh = () => [
    { name: 'Two Margheritas', cents: 2900, art: 'pizza', who: { 0: 1 } }, { name: 'Cacio e pepe', cents: 1750, art: 'pasta', who: {} },
    { name: 'Grilled octopus', cents: 2100, art: 'octopus', who: {} }, { name: 'Green salad', cents: 980, art: 'salad', who: { 2: 1, 4: 1 } },
    { name: 'House red', cents: 3200, art: 'wine', who: {} }, { name: 'Tiramisu', cents: 950, art: 'tiramisu', who: { 3: 1 } }];
  const names = PEOPLE.map((p) => p.name), NP = PEOPLE.length;
  let dishes = fresh(), tip = 18, payers = [{ p: 0, w: 1 }], sum, flows = [], held = -1, over = -1, editing = -1;
  const list = (who) => Object.keys(who).map(Number);
  const andList = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);

  /* ------------------------------------------------------------ the page */
  const view = el('div', { className: 'view' }), rig = el('div', { className: 'phone', role: 'group', 'aria-label': 'A phone with an app for splitting a bill' });
  const cast = el('i', { className: 'cast' }), paper = el('i', { className: 'paper' }), blank = el('i', { className: 'blank' }), shell = el('i', { className: 'shell' }), island = el('i', { className: 'island' });
  const slabs = Array.from({ length: 10 }, (_, i) => { const s = el('i', { className: 'slab' }); s.style.transform = `translateZ(${-1.6 * (i + 1)}px)`; s.style.setProperty('--l', 1 - Math.abs(i - 4) / 9); return s; });
  const canvas = el('canvas', { className: 'draft', 'aria-hidden': 'true' }), draft = new Draft(canvas); draft.tilt = TILT;
  const plane = Object.fromEntries(COLS.map((n) => [n, el('div', { className: 'plane ' + n }, el('i', { className: 'rim' }))]));
  const say = el('p', { className: 'sr', 'aria-live': 'polite' }), tell = (t) => { say.textContent = t; };
  host.append(el('i', { className: 'light' }), view, say); view.append(rig);
  rig.append(cast, ...slabs, shell, paper, blank, ...COLS.map((n) => plane[n]), island, canvas);

  /* what the pencil has to know about: [node, kind, options] */
  const items = []; let seq = 0;
  const track = (p, node, kind, o = {}) => { const it = { node, kind, o, seed: ++seq * 1.37, z: COLS.indexOf(p) * 1e5 + seq, q: -1, plane: p }; items.push(it); items.sort((a, b) => a.z - b.z); node._it = it; if (kind === 'text' && node.dataset.t === undefined) node.dataset.t = node.textContent; return node; };
  const drop = (node) => { for (const n of [node, ...node.querySelectorAll('*')]) if (n._it) { items.splice(items.indexOf(n._it), 1); n._it = null; } };
  const type = (node, t) => { if (node.dataset.t !== t) { node.dataset.t = t; node.textContent = t; } return node; };

  /* bill */
  const h2 = track('bill', el('h2', {}, 'Casa Lupe'), 'text', { size: 32 }), when = track('bill', el('p', { className: 'when' }, 'Friday, table 9'), 'text', { size: 15, soft: true });
  const addBtn = el('button', { type: 'button', className: 'add', 'aria-label': 'Add a dish', onclick: () => { dishes.push({ name: 'Something else', cents: 0, art: 'plain', who: {} }); build(); edit(dishes.length - 1); } }, track('bill', el('i', { className: 'bg' }), 'box', { r: 22, fill: true }), track('bill', el('i', { className: 'ic', html: ICON.plus }), 'box', { r: 2, solid: true, vb: [20, 20], pen: [[10, 3, 10.4, 17], [3, 10.4, 17, 10]] }));
  const clock = track('bill', el('span', { className: 'clock' }, '21:40'), 'text', { size: 14 }), stat = track('bill', el('i', { className: 'stat', html: ICON.status }), 'box', { r: 3, vb: [62, 14], pen: [[2, 13, 2, 9], [7, 13, 7, 7], [12, 13, 12, 4], [17, 13, 17, 1], [21, 5, 27, 2, 33, 5], [23.5, 9, 27, 7, 30.5, 9], [40, 2, 59, 2, 59, 12, 40, 12, 40, 2], [43, 5, 43, 9], [47, 5, 47, 9], [51, 5, 51, 9]] });
  const billBg = el('i', { className: 'bg base' });
  plane.bill.prepend(billBg); plane.bill.append(clock, stat, h2, when, addBtn);
  const scroll = el('ul', { className: 'scroll', 'aria-label': 'The bill' }), veil = el('i', { className: 'veil' }); plane.rows.append(scroll, veil);

  /* sheet: one sheet with three stops */
  const sheetBody = el('div', { className: 'body' }), sheetBg = track('sheet', el('i', { className: 'bg' }), 'surf', { r: 30 }), grab = track('sheet', el('i', { className: 'grab' }), 'box', { r: 3, solid: true, keep: true, pen: [[0, 2.5, 36, 2.5]], vb: [36, 5] });
  sheetBody.append(sheetBg, grab); plane.sheet.append(sheetBody);
  const ctl = el('div', { className: 'body' }); ctl.dataset.g = 'sheet'; plane.controls.append(ctl);
  const T = (cls, text, o) => track('controls', el('span', { className: cls }, text), 'text', o);
  const tipBox = el('div', { className: 'tipbox' }), payBox = el('div', { className: 'paybox' }), resBox = el('div', { className: 'resbox' });
  const inTip = { a: () => +tipBox._opacity }, inPay = { a: () => +payBox._opacity }, inRes = { a: () => +resBox._opacity };
  const tipAmt = track('controls', el('span', { className: 'amt' }), 'text', { size: 20, align: 'r', ...inTip }), tipRoll = new Roll(tipAmt, '$0.00');
  const tipEl = el('div', { className: 'tip', role: 'slider', tabIndex: 0, 'aria-label': 'Tip', 'aria-valuemin': 0, 'aria-valuemax': 30 }); tipEl.dataset.g = 'tip';
  const tipTrack = track('controls', el('i', { className: 'tr' }), 'box', { r: 28, ...inTip }), tipFill = el('i', { className: 'fl' }), thumbBg = track('controls', el('i', { className: 'bg' }), 'box', { r: 24, solid: true, ...inTip }), thumbT = track('controls', el('b', {}, '18%'), 'text', { size: 18, align: 'c', ...inTip }), thumb = el('span', { className: 'th' }, thumbBg, thumbT);
  const ticks = [0, 5, 10, 15, 20, 25, 30].map((v) => { const s = track('controls', el('span', { className: 'tk' }, String(v)), 'text', { size: 13, soft: true, align: 'c', ...inTip }); s._v = v; return s; });
  tipEl.append(tipTrack, tipFill, ...ticks, thumb); tipBox.append(T('h', 'Tip', { size: 20, ...inTip }), tipAmt, tipEl);
  const barHost = el('div', { className: 'bar', role: 'group', 'aria-label': 'Who paid' }), help = T('help', 'Tap or drag faces in if more than one paid', { size: 14, soft: true, a: () => (TERSE ? 0 : inPay.a()) }); payBox.append(T('h', 'Who paid?', { size: 20, ...inPay }), barHost, help);
  const resT = T('rt', '', { size: 27, ...inRes }), resS = T('rs', '', { size: 15, soft: true, ...inRes }), NS = 'http://www.w3.org/2000/svg', flowSvg = document.createElementNS(NS, 'svg'); flowSvg.setAttribute('class', 'flows'); resBox.append(resT, resS, flowSvg);
  const goBg = track('controls', el('i', { className: 'bg' }), 'box', { r: 28, solid: true, hatch: 8 }), goT = T('gt', 'Settle up', { size: 19 }), goN = track('controls', el('span', { className: 'gn' }), 'text', { size: 19, align: 'r', a: () => 1 - smooth(0.2, 0.7, prog(1)) }), goRoll = new Roll(goN, '$0.00');
  const go = el('button', { type: 'button', className: 'go' }, goBg, goT, goN); go.dataset.g = 'sheet';
  ctl.append(tipBox, payBox, resBox, go);

  /* faces: five people who stay on screen the whole time and move between jobs */
  const faceArt = (p, z, cls, tag = 'button') => { const f = el(tag, { className: cls, html: svgOf(PEOPLE[p].art, z) }); if (tag === 'button') f.type = 'button'; f.style.setProperty('--c', PEOPLE[p].c); return f; };
  const faces = PEOPLE.map((P, p) => {
    const e = track('faces', faceArt(p, 1.2, 'face'), 'pic', { key: 'f' + p, art: P.art, c: P.c, zoom: 1.2, face: true }); e.dataset.g = 'face'; e.dataset.p = p;
    const nm = track('faces', el('input', { className: 'nm', type: 'text', value: names[p], maxLength: 9, 'aria-label': `Name of person ${p + 1}`, readOnly: true, tabIndex: -1, spellcheck: false, autocomplete: 'off' }), 'text', { size: 13, align: 'c', a: () => +nm._opacity || 0 }); nm.dataset.t = names[p];
    const am = track('faces', el('span', { className: 'am' }), 'text', { size: 15, align: 'c', a: () => +am._opacity || 0 }), roll = new Roll(am, '$0.00');
    let before = ''; nm.addEventListener('focus', () => { before = names[p]; }); nm.addEventListener('input', () => { names[p] = nm.value.trim() || P.name; nm.dataset.t = names[p]; update(); }); nm.addEventListener('blur', () => { nm.value = nm.dataset.t = names[p]; update(); });
    nm.addEventListener('keydown', (e) => { if (e.key !== 'Enter' && e.key !== 'Escape') return; if (e.key === 'Escape') { names[p] = nm.value = before; e.stopPropagation(); } nm.blur(); });
    e.addEventListener('click', () => tapFace(p)); plane.faces.append(e, nm, am);
    return { p, e, nm, am, roll, x: 0, y: 0, lift: new Spring(0, { stiffness: 320, damping: 0.72 }), sc: new Spring(1, { stiffness: 340, damping: 0.62 }), eyes: e.querySelector('.eyes'), ex: 0, ey: 0, blink: 1 + p * 0.9, joy: 0 };
  });
  const twins = [], finger = el('i', { className: 'finger' }); plane.faces.append(finger);

  /* ------------------------------------------------------------ geometry */
  let M = false, W = 390, H = 844, k = 1, cx = 0, cy = 0, TOP = 50, BOT = 34, ROW = 68, LT = 134, MX = 0, MY = 0, KEY = 50, sh = new Spring(224, { stiffness: 260, damping: 0.86 }), stop = 0, stops = [224, 500, 780];
  const prog = (i) => (i ? clamp((sh.x - stops[1]) / (stops[2] - stops[1])) : clamp((sh.x - stops[0]) / (stops[1] - stops[0])));
  let TIPY = 196, BARY = 306, SNUG = false, TERSE = false, CZ = 0.43, DY = 0.15, STEP = 205;                  // on a short phone the settle page and the dish page pack themselves closer
  let moved = false;                                                         // the window has another size: laid out again right before the next picture, or the drawing would be gone for a moment
  let was = '', LH = 20, LOW = false, UP = false;                            // LOW: a phone on its side. UP: a tablet held upright
  const layout = () => {
    const w = host.clientWidth, h = host.clientHeight, now = w + 'x' + h + '@' + window.devicePixelRatio; if (now === was) return; was = now; const side = !clean && w > 540 && w > h && h < 560 /* a phone on its side, a small one, too */; M = w <= 720 && !side; LOW = !M && !clean && h < 560; UP = !M && !clean && h > w; LH = clean || w < 1120 || h < 640 ? 17 : 20; host.classList.toggle('tight', LH < 20);
    if (M) { const half = h < 480 && !clean, top = clean ? 0 : half ? 54 : 124, room = h - top - (clean ? 0 : half ? 66 : 74); H = Math.max(420, room); k = clamp(room / H, half ? 0.42 : 0.8, 1); W = Math.ceil(w / k); cx = w / 2; cy = top + H * k / 2; TOP = 2; BOT = 14; ROW = 62; MX = MY = 0; }      // on a short phone the whole app shrinks a little, so its last button stays free
    else { W = 390; H = 844; TOP = 50; BOT = 34; ROW = 68; MX = clean || LOW ? 60 : UP || w >= 1120 ? 168 : 156; MY = 24; const a = clean ? 6 : LOW ? 8 : UP ? 58 : 24, b = clean ? 6 : LOW ? 20 : UP ? 252 : 124; k = Math.min((h - a - b) / (H + 2 * MY), 1.1, side && w <= 720 ? (w - 426) / (W + 2 * MX) : 9); cx = LOW ? w / 2 - (w <= 720 ? 69 : 15) : w / 2; cy = a + (h - a - b) / 2; }
    LT = TOP + 84; const pad = M ? 10 : 0, h2 = H - TOP - (M ? 8 : 14); const brief = H < 575; KEY = brief ? clamp(40 + (H - 420) * 0.13, 40, 52) : clamp((H - 440) / 5.4, 40, 52);
    stops = [190 + BOT, Math.min(470 + BOT + pad, h2 - 40), h2]; if (!G) sh.set(stops[stop]);
    const go1 = stops[1] - BOT - 56; SNUG = go1 < 374; TERSE = go1 < 328; TIPY = SNUG ? 184 : 196; BARY = SNUG ? 269 : 306; payBar.o.h = SNUG ? 46 : 60; partBar.o.h = brief ? Math.round(clamp(36 + (H - 420) * 0.09, 36, 50)) : 50;      // go1: where the big button starts on the settle page
    for (const [c, on] of [['snug', SNUG], ['terse', TERSE], ['brief', brief]]) rig.classList.toggle(c, on);
    const tall = clamp((H - 420) / 46); CZ = lerp(0.388, 0.43, tall); DY = lerp(0.08, 0.15, tall); STEP = M ? clamp(205 - (646 - H) * 0.4, 110, 205) : 205;      // and how far the layers lift
    for (const [a, v] of Object.entries({ W, H, ROW, LT, TOP, BOT, KEY, PEEK: stops[0], FULL: h2, PART: partBar.o.h })) rig.style.setProperty('--' + a.toLowerCase(), v + 'px');
    rig.style.setProperty('--r', (M ? 0 : CORNER) + 'px'); rig.classList.toggle('flat', M); set(paper, 'inset', `${-MY - BEZEL * !M}px ${-MX}px`);
    const m = M ? 0 : 26; draft.size((W + 2 * MX), (H + 2 * (MY + m)), k * Math.min(window.devicePixelRatio || 1, 2), MX, MY + m); Object.assign(canvas.style, { left: -MX + 'px', top: -MY - m + 'px', width: W + 2 * MX + 'px', height: H + 2 * (MY + m) + 'px' });
    needFlows = true; update(true);
  };

  /* the pose, and the way back from the window to a layer of the phone, whatever its angle */
  const VIEW = 3600; let mat = new DOMMatrix(), pcx = 0, pcy = 0; const Z = COLS.map(() => 0), focus = new Spring(1, { stiffness: 60, damping: 1 }), lookX = new Spring(0, { stiffness: 40, damping: 1 }), lookY = new Spring(0, { stiffness: 40, damping: 1 });
  const toLocal = (sx, sy, z = 0) => {
    const o = mat.transformPoint(new DOMPoint(0, 0, z)), X = sx - pcx, Y = sy - pcy, a = mat.m11 * VIEW + X * mat.m13, b = mat.m21 * VIEW + X * mat.m23, c = mat.m12 * VIEW + Y * mat.m13, d = mat.m22 * VIEW + Y * mat.m23, e = X * (VIEW - o.z) - (o.x - pcx) * VIEW, f = Y * (VIEW - o.z) - (o.y - pcy) * VIEW, D = a * d - b * c;
    return [(e * d - b * f) / D, (a * f - e * c) / D];
  };
  const toView = (x, y, z) => { const o = mat.transformPoint(new DOMPoint(x, y, z)), s = VIEW / (VIEW - o.z); return [pcx + (o.x - pcx) * s, pcy + (o.y - pcy) * s]; };

  /* ------------------------------------------------------------ the rows */
  let rows = [], total = null;
  const eachText = (d, who) => { const ps = list(who), part = split(d.cents, ps.length ? ps.map((p) => who[p]) : Array(NP).fill(1), dishes.indexOf(d)), lo = Math.min(...part), hi = Math.max(...part); return ps.length === 1 ? 'just ' + names[ps[0]] : lo === hi ? money(lo) + ' each' : hi - lo === 1 ? 'about ' + money(hi) + ' each' : 'their own share'; };
  const build = () => {
    rows.forEach((r) => drop(r.li)); rows = []; scroll.replaceChildren();
    dishes.forEach((d, i) => {
      const t = (cls, o, tag = 'span') => track('rows', el(tag, { className: cls }), 'text', o), li = el('li', { className: 'dish' });
      const open = el('button', { type: 'button', className: 'open', onclick: () => tapDish(rows.indexOf(r)) }), pl = track('rows', el('span', { className: 'plate', html: svgOf(FOOD[d.art]) }), 'pic', { key: d.art, art: FOOD[d.art] });
      const r = { d, li, open, glow: el('i', { className: 'glow' }), hot: new Spring(0, { stiffness: 260, damping: 0.8 }), plate: pl, name: t('name', { size: 17 }, 'b'), price: t('price', { size: 17, align: 'r' }), each: t('each', { size: 14, soft: true, align: 'r' }), all: t('all', { size: 14, soft: true, a: () => (list(d.who).length || r.ghost >= 0 ? 0 : 1) }), who: el('span', { className: 'who' }), slot: track('rows', el('i', { className: 'slot' }), 'box', { r: 13, a: () => (r.ghost >= 0 ? 1 : 0) }), minis: new Map(), ghost: -1 };
      r.all.textContent = r.all.dataset.t = 'Everyone'; r.who.append(r.slot); li.append(r.glow, open, pl, r.name, r.price, r.each, r.all, r.who); if (i) li.append(track('rows', el('i', { className: 'hr' }), 'line')); scroll.append(li); rows.push(r); syncRow(r, true);
    });
    const line = (a, cls) => { const l = track('rows', el('span', { className: 'l ' + cls }), 'text', { size: 15, soft: true }), r = track('rows', el('span', { className: 'r ' + cls }), 'text', { size: 15, soft: true, align: 'r' }); type(l, a); foot.append(l, r); return [l, r]; }, foot = el('li', { className: 'foot' }, track('rows', el('i', { className: 'hr' }), 'line')); if (total) drop(total.foot); total = { foot, food: line('Food', 'one'), tip: line('Tip', 'two') };
    scroll.append(foot, el('li', { className: 'pad' })); update(true);
  };
  const syncRow = (r, now) => {
    const { d } = r, ps = list(d.who); type(r.name, d.name); type(r.price, money(d.cents));
    ps.forEach((p, i) => {
      let m = r.minis.get(p);
      if (!m) { const e = track('rows', faceArt(p, 1.42, 'mini'), 'pic', { key: 'f' + p, art: PEOPLE[p].art, c: PEOPLE[p].c, zoom: 1.42, face: true, a: () => (m.wait ? 0 : m.s.x) }); e.dataset.g = 'mini'; m = { p, e, x: new Spring(i * 19, { stiffness: 300, damping: 0.8 }), s: new Spring(now ? 1 : 0.4, { stiffness: 380, damping: 0.6 }), wait: false }; m.s.to = 1; e.addEventListener('click', () => { if (held >= 0) tapDish(rows.indexOf(r)); else edit(rows.indexOf(r)); }); r.minis.set(p, m); r.who.append(e); }
      m.gone = false; m.s.to = 1; m.x.to = i * 19; m.e.dataset.p = p; m.e.setAttribute('aria-label', `${names[p]} shares ${d.name}`);
    });
    for (const [p, m] of r.minis) if (!(p in d.who)) { m.gone = true; m.s.to = 0; }
    preview(r);
  };
  const preview = (r) => { const w = { ...r.d.who }; if (r.ghost >= 0) w[r.ghost] = 1; type(r.each, eachText(r.d, w)); r.open.setAttribute('aria-label', `${r.d.name}, ${money(r.d.cents)}, shared by ${list(w).length ? andList(list(w).map((p) => names[p])) : 'everyone'}`); };
  const rowY = (i) => LT - scroll.scrollTop + i * ROW, rowAt = (x, y) => { const i = Math.floor((y - LT + scroll.scrollTop) / ROW); return x > -20 && x < W + 20 && y > LT - 10 && y < (Z[1] > 60 ? H : H - sh.x + 6) && i >= 0 && i < dishes.length ? i : -1; };
  const miniAt = (i, m) => [84 + m.x.to + MINI / 2, rowY(i) + ROW / 2 + 1 + MINI / 2];

  /* ------------------------------------------------------------ a bar cut into shares, used for who paid and for portions */
  class Bar {
    constructor(host, pl, o) { this.host = host; this.pl = pl; this.o = o; this.segs = new Map(); this.div = []; this.live = -1; }
    sync() {
      const L = this.o.get(), S = L.reduce((a, b) => a + b.w, 0) || 1, part = split(this.o.total(), L.map((s) => s.w)); let at = 0; this.host.classList.toggle('none', !L.length);
      L.forEach((s, i) => {
        let g = this.segs.get(s.p); const f = s.w / S, a = { a: () => this.o.a() * clamp(g.w.x * 12) };
        if (!g) { const P = PEOPLE[s.p], e = el('div', { className: 'seg' }), bg = track(this.pl, el('i', { className: 'bg' }), 'box', { r: 14, solid: true, hatch: 7, ...a }), fc = track(this.pl, faceArt(s.p, 1.2, 'fc', 'span'), 'pic', { key: 'f' + s.p, art: P.art, c: P.c, zoom: 1.2, face: true, ...a }), tx = track(this.pl, el('span', { className: 'tx' }), 'text', { size: 16, ...a }); e.style.setProperty('--c', P.c); e.style.color = P.on; e.append(bg, fc, tx); this.host.append(e); g = { e, fc, tx, x: new Spring(this.segs.size ? 1 : 0, { stiffness: 280, damping: 0.84 }), w: new Spring(this.segs.size ? 0 : f, { stiffness: 280, damping: 0.84 }) }; this.segs.set(s.p, g); }
        g.gone = false; g.f = f; g.x.to = at; g.w.to = f; if (this.live >= 0) { g.x.set(at); g.w.set(f); } at += f; type(g.tx, money(part[i])); g.e.setAttribute('aria-label', `${names[s.p]}: ${money(part[i])}`);
      });
      for (const [p, g] of this.segs) if (!L.some((s) => s.p === p)) { g.gone = true; g.w.to = 0; }
      while (this.div.length < L.length - 1) { const i = this.div.length, d = el('div', { className: 'cut', role: 'slider', tabIndex: 0, 'aria-label': 'Move the line between two shares' }, el('i')); d.dataset.g = 'cut'; d.dataset.i = i; d._bar = this; d.addEventListener('keydown', (e) => { const s = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (s) { e.preventDefault(); this.cut(i, this.edge(i) + s * this.o.step() / Math.max(1, this.o.total())); } }); this.host.append(d); this.div.push(d); }
      this.div.forEach((d, i) => { d.hidden = i >= L.length - 1; if (!d.hidden) d.setAttribute('aria-valuenow', Math.round(this.edge(i) * 100)); });
    }
    edge(i) { const L = this.o.get(), S = L.reduce((a, b) => a + b.w, 0); let e = 0; for (let j = 0; j <= i; j++) e += L[j].w; return e / S; }
    cut(i, f) {
      const L = this.o.get().map((s) => ({ ...s })), S = L.reduce((a, b) => a + b.w, 0); L.forEach((s) => { s.w /= S; }); const a = i ? this.edge(i - 1) : 0, b = a + L[i].w + L[i + 1].w, T = Math.max(1, this.o.total()), st = this.o.step(), even = a + (b - a) / 2;
      let v = Math.round((f - a) * T / st) * st / T; if (Math.abs(f - even) < 0.022) v = even - a; v = clamp(v, 0.07, b - a - 0.07); if (Math.abs(v - L[i].w) > 1e-6) { sound.tone({ f: 900 + v * 500, d: 0.03, g: 0.05 }); buzz(4); } L[i].w = v; L[i + 1].w = b - a - v; this.o.set(L); update();
    }
    step(dt) {
      const w = this.host._w || (this.host._w = this.host.clientWidth), h = this.o.h;
      for (const [p, g] of this.segs) {
        g.x.step(dt); g.w.step(dt); if (g.gone && g.w.x < 0.004) { drop(g.e); g.e.remove(); this.segs.delete(p); continue; }
        const X = g.x.x * w, ww = Math.max(0, g.w.x * w - 3), fs = Math.min(h - 18, ww - 10); set(g.e, 'transform', `translateX(${X.toFixed(2)}px)`); set(g.e, 'width', ww.toFixed(2) + 'px');
        set(g.fc, 'width', Math.max(0, fs).toFixed(1) + 'px'); const wide = ww > h + 68; set(g.fc, 'left', (wide ? 9 : Math.max(5, (ww - fs) / 2)).toFixed(1) + 'px'); set(g.tx, 'opacity', wide ? '1' : '0'); set(g.tx, 'left', h + 2 + 'px');
      }
      this.div.forEach((d, i) => { if (!d.hidden) { let e = 0; const L = this.o.get(); for (let j = 0; j <= i; j++) e = (this.segs.get(L[j].p)?.x.x ?? 0) + (this.segs.get(L[j].p)?.w.x ?? 0); set(d, 'transform', `translateX(${(e * w - 1.5).toFixed(2)}px)`); } });
    }
  }
  const payBar = new Bar(barHost, 'controls', { h: 60, get: () => payers, set: (L) => { payers = L; }, total: () => sum.total, step: () => 100, a: inPay.a });

  /* ------------------------------------------------------------ the dish sheet */
  const edBody = el('div', { className: 'body', role: 'dialog', 'aria-label': 'One dish', tabIndex: -1 }), ed = new Spring(0, { stiffness: 280, damping: 0.88 }), inEd = { a: () => clamp(ed.x * 3) }; edBody.dataset.g = 'editor'; plane.editor.append(edBody);
  const E = (node, kind, o) => track('editor', node, kind, { ...inEd, ...o });
  const edBg = E(el('i', { className: 'bg' }), 'surf', { r: 30 }), edPlate = E(el('span', { className: 'plate' }), 'pic', { key: 'plain', art: FOOD.plain }), edName = E(el('input', { type: 'text', className: 'dn', maxLength: 22, 'aria-label': 'Dish', spellcheck: false, autocomplete: 'off' }), 'text', { size: 22 }), edPrice = E(el('span', { className: 'dp' }), 'text', { size: 50, align: 'c' }), priceRoll = new Roll(edPrice, '$0.00');
  const edWho = el('div', { className: 'pick' }), edBar = el('div', { className: 'bar' }), edKeys = el('div', { className: 'keys' }); let retype = true;
  const picks = PEOPLE.map((P, p) => { const f = E(faceArt(p, 1.2, 'pf'), 'pic', { key: 'f' + p, art: P.art, c: P.c, zoom: 1.2, face: true }); f.addEventListener('click', () => { share(editing, p, !(p in dishes[editing].who)); }); edWho.append(f); return f; });
  const press = (key) => { const d = dishes[editing]; if (!d) return; let c = retype && key !== 'x' ? 0 : d.cents; retype = false; c = key === 'x' ? Math.floor(c / 10) : key === '00' ? c * 100 : c * 10 + +key; if (c > 999999) return; d.cents = c; sound.tone({ f: key === 'x' ? 420 : 640 + (+key || 0) * 22, d: 0.04, g: 0.07 }); update(); };
  for (const key of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', 'x']) { const t = E(el('span', key === 'x' ? { html: ICON.back } : {}, key === 'x' ? '' : key), 'text', { size: 23, align: 'c' }); if (key === 'x') t.dataset.t = '<'; edKeys.append(el('button', { type: 'button', 'aria-label': key === 'x' ? 'Delete' : key, onclick: () => press(key) }, E(el('i', { className: 'bg' }), 'box', { r: 14 }), t)); }
  const edDone = el('button', { type: 'button', className: 'done', onclick: () => edit(-1) }, E(el('i', { className: 'bg' }), 'box', { r: 28, solid: true, hatch: 8 }), E(el('span', {}, 'Done'), 'text', { size: 19, align: 'c' })), edDel = el('button', { type: 'button', className: 'del', onclick: () => { const i = editing; edit(-1); dishes.splice(i, 1); build(); } }, E(el('span', {}, 'Remove'), 'text', { size: 15, soft: true }));
  edBody.append(edBg, E(el('i', { className: 'grab' }), 'box', { r: 3, solid: true, keep: true, pen: [[0, 2.5, 36, 2.5]], vb: [36, 5] }), edPlate, edName, edDel, edPrice, edWho, edBar, edKeys, edDone);
  const partBar = new Bar(edBar, 'editor', { h: 50, get: () => (dishes[editing] ? list(dishes[editing].who).map((p) => ({ p, w: dishes[editing].who[p] })) : []), set: (L) => { L.forEach((s) => { dishes[editing].who[s.p] = s.w * L.length; }); }, total: () => dishes[editing]?.cents || 0, step: () => Math.max(1, (dishes[editing]?.cents || 0) / 20), a: inEd.a });
  edName.addEventListener('input', () => { const d = dishes[editing]; if (d) { d.name = edName.value.trim() || 'Something else'; edName.dataset.t = d.name; syncRow(rows[editing]); } });
  const behind = (on) => { plane.editor.inert = !on; if (on) set(plane.editor, 'visibility', 'visible'); for (const n of ['bill', 'rows', 'controls', 'faces']) plane[n].inert = on; };
  const edit = (i) => {
    if (i >= 0) { const d = dishes[i]; editing = i; retype = true; held = -1; edName.value = edName.dataset.t = d.name; edPlate.innerHTML = svgOf(FOOD[d.art]); edPlate._it.o.key = d.art; edPlate._it.o.art = FOOD[d.art]; for (const [, g] of partBar.segs) { drop(g.e); g.e.remove(); } partBar.segs.clear(); ed.to = 1; behind(true); edBody.focus({ preventScroll: true }); sound.tone({ f: 300, to: 420, d: 0.09, g: 0.08 }); }
    else { ed.to = 0; behind(false); sound.tone({ f: 420, to: 300, d: 0.09, g: 0.06 }); rows[editing]?.open.focus({ preventScroll: true, focusVisible: false }); }
    update(); if (i >= 0) priceRoll.set(money(dishes[i].cents), true);
  };
  plane.editor.inert = true;

  /* ------------------------------------------------------------ everything that follows from the numbers */
  let needFlows = true;
  const update = (now = false) => {
    sum = bill({ dishes, n: NP, tip, payers: Object.fromEntries(payers.map((s) => [s.p, s.w])) });
    rows.forEach((r) => syncRow(r, now)); payBar.sync(); if (editing >= 0) { partBar.sync(); priceRoll.set(money(dishes[editing]?.cents || 0), now); picks.forEach((f, p) => { const on = p in (dishes[editing]?.who || {}); f.setAttribute('aria-pressed', on); f.setAttribute('aria-label', names[p]); }); }
    faces.forEach((f, p) => { f.roll.set(money(sum.owes[p]), now); f.e.setAttribute('aria-label', `${names[p]}, ${money(sum.owes[p])}`); f.e.setAttribute('aria-pressed', stop === 1 ? payers.some((s) => s.p === p) : held === p); });
    tipRoll.set(money(sum.tipCents), now); goRoll.set(money(sum.total), now); type(thumbT, tip + '%'); type(total.food[1], money(sum.sub)); type(total.tip[0], `Tip, ${tip}%`); type(total.tip[1], money(sum.tipCents)); tipEl.setAttribute('aria-valuenow', tip); tipEl.setAttribute('aria-valuetext', `${tip} percent, ${money(sum.tipCents)}`);
    const F = settle(sum.net).sort((a, b) => a.to - b.to || b.cents - a.cents), key = F.map((f) => `${f.from}>${f.to}`).join(); if (key !== flows.key) needFlows = true; F.key = key;
    if (needFlows) wire(F); else flows.forEach((f, i) => { if (f.cents !== F[i].cents) { f.cents = F[i].cents; f.done.to = 0; } }); caption();
  };
  const caption = () => {
    const n = flows.length, left = flows.filter((f) => f.done.to < 0.5).length, word = ['No', 'One', 'Two', 'Three', 'Four', 'Five'];
    type(resT, !n || !left ? 'All square' : left === n ? `${word[n]} payment${n > 1 ? 's' : ''} settle${n > 1 ? '' : 's'} it` : `${word[left]} more to go`); type(resS, !n ? 'Nobody owes anybody anything' : !left ? 'Everyone paid what they had' : 'The fewest there can be. Slide a face to pay'); flows.forEach((f) => type(f.am, f.done.to > 0.5 ? 'paid' : money(f.cents)));
  };
  /* the payments, drawn as streams that run from one face into another */
  const wire = (F) => {
    needFlows = false; flows.forEach((f) => { drop(f.am); f.am.remove(); f.path.remove(); f.dots.remove(); if (f.poly._it) drop(f.poly); }); twins.forEach((t) => { drop(t.e); t.e.remove(); }); twins.length = 0; resBox.querySelectorAll('.ph').forEach((n) => n.remove());
    const top = SNUG ? 90 : 104, bot = stops[2] - BOT - 56 - (SNUG ? 14 : 26), n = F.length, idle = PEOPLE.map((_, p) => p).filter((p) => !F.some((f) => f.from === p || f.to === p)), H1 = (idle.length ? bot - 78 : bot) - top, gap = Math.min(136, H1 / Math.max(1, n)), y0 = top + (H1 - gap * n) / 2, big = Math.max(1, ...F.map((f) => f.cents)), z = Math.min(1, gap / 60), seen = new Set();
    faces.forEach((f) => { f.role = null; });
    F.forEach((f, i) => { f.y0 = y0 + gap * (i + 0.5); f.th = (32 + 24 * (f.cents / big)) * z; });
    for (const to of new Set(F.map((f) => f.to))) { const mine = F.filter((f) => f.to === to), y = mine.reduce((a, f) => a + f.y0, 0) / mine.length, S = mine.reduce((a, f) => a + f.th, 0), q = Math.min(1, 50 / S); let at = y - S * q / 2; for (const f of mine) { f.th1 = f.th * q; f.y1 = at + f.th1 / 2; at += f.th1; } faces[to].role = { x: W - 48, y, s: 1.16, mute: y + 58 > stops[2] - BOT - 56 }; }      // no name where it would land on the button
    flows = F.map((f, i) => {
      const P = PEOPLE[f.from], path = document.createElementNS(NS, 'path'), dots = document.createElementNS(NS, 'path'), am = track('controls', el('button', { type: 'button', className: 'pay', 'aria-label': `${names[f.from]} pays ${names[f.to]} ${money(f.cents)}`, onclick: () => payFlow(i) }), 'text', { size: 18, a: () => inRes.a() * smooth(0.45, 0.9, f.grow) }); am.style.color = P.on; am.dataset.t = ''; path.setAttribute('fill', P.c); path.dataset.g = 'pay'; path.dataset.i = i; am.dataset.g = 'pay'; am.dataset.i = i; dots.setAttribute('class', 'dots'); dots.setAttribute('stroke', P.on); flowSvg.append(path, dots); resBox.append(am);
      const poly = document.createElement('i'); poly.dataset.t = ''; track('sheet', poly, 'poly', { c: P.c, a: inRes.a }); Object.assign(f, { path, dots, am, poly, done: new Spring(0, { stiffness: 170, damping: 0.95 }), grow: 0, pull: 0 });
      const slot = { x: 48, y: f.y0, s: z, mute: gap < 84 }; if (!seen.has(f.from)) { seen.add(f.from); faces[f.from].role = slot; f.face = faces[f.from]; } else { const e = track('faces', faceArt(f.from, 1.2, 'face'), 'pic', { key: 'f' + f.from, art: P.art, c: P.c, zoom: 1.2, face: true, a: () => smooth(0, 0.2, prog(1)) }); e.tabIndex = -1; plane.faces.insertBefore(e, plane.faces.children[1]); const t = { e, p: f.from, role: slot }; twins.push(t); f.face = t; }
      f.face.flow = i; return f;
    }); flows.key = F.key;
    idle.forEach((p, i) => { faces[p].role = { x: W / 2 + (i - (idle.length - 1) / 2) * 66, y: bot - (SNUG ? 36 : 24), s: 0.86, idle: true }; });
    for (const f of flows) for (const u of [f.face, faces[f.to]]) u.e.dataset.i = flows.indexOf(f);
  };
  const ribbon = (f, a, b) => { const x0 = 48, x1 = W - 48, N = 22, up = [], dn = [], mid = []; if (b - a < 0.004) return null; for (let i = 0; i <= N; i++) { const u = lerp(a, b, i / N), e = smooth(0.27, 0.96, u), x = lerp(x0, x1, u), y = lerp(f.y0, f.y1, e), t = lerp(f.th, f.th1, smooth(0.25, 1, u)) / 2; up.push(x, y - t); dn.unshift(x, y + t); if (u > 0.34) mid.push(x, y); } const D = []; for (let i = 0; i < dn.length; i += 2) D.push(dn[dn.length - 2 - i], dn[dn.length - 1 - i]); return { pts: [...up, ...dn.reduce((o, v, i) => (i % 2 ? o : [...o, dn[i], dn[i + 1]]), [])], mid }; };
  const toPath = (p, z) => { let s = ''; for (let i = 0; i < p.length; i += 2) s += (i ? 'L' : 'M') + p[i].toFixed(1) + ' ' + p[i + 1].toFixed(1); return z ? s + 'Z' : s; };

  /* ------------------------------------------------------------ what people can do */
  const share = (i, p, on) => { const d = dishes[i]; if (!d) return; if (on) { if (!(p in d.who)) d.who[p] = 1; } else delete d.who[p]; sound.tone({ f: 330 * 2 ** ([0, 2, 4, 7, 9][p] / 12) * (on ? 1 : 0.5), to: 330 * 2 ** ([0, 2, 4, 7, 9][p] / 12) * (on ? 1.02 : 0.42), d: 0.16, g: 0.13, wet: 0.2, type: 'triangle' }); if (on) buzz(8); update(); tell(`${d.name}: ${list(d.who).length ? andList(list(d.who).map((q) => names[q])) : 'everyone'}`); };
  const pays = (p, on) => { if (on === payers.some((s) => s.p === p)) return; if (on) payers = [...payers.map((s) => ({ ...s, w: s.w / payers.reduce((a, b) => a + b.w, 0) * payers.length })), { p, w: 1 }]; else if (payers.length > 1) payers = payers.filter((s) => s.p !== p); else { faces[p].sc.v = -5; return; } sound.tone({ f: on ? 520 : 380, to: on ? 700 : 300, d: 0.1, g: 0.1 }); buzz(8); update(); tell(`${andList(payers.map((s) => names[s.p]))} paid`); };
  const tapFace = (p) => { if (stop === 1) pays(p, !payers.some((s) => s.p === p)); else if (stop === 0) { held = held === p ? -1 : p; faces[p].sc.v = 4; faces.forEach((f) => { f.nm.readOnly = f.p !== held; f.nm.tabIndex = f.p === held ? 0 : -1; }); sound.tone({ f: 500, to: 620, d: 0.06, g: 0.08 }); update(); if (held >= 0) tell(`${names[p]} picked. Choose dishes to share.`); } else if (faces[p].flow !== undefined && faces[p].role?.x < W / 2) payFlow(faces[p].flow); };
  const tapDish = (i) => { if (held >= 0) share(i, held, !(held in dishes[i].who)); else edit(i); };
  const payFlow = (i, on) => { const f = flows[i]; if (!f) return; f.done.to = on ?? (f.done.to > 0.5 ? 0 : 1); if (f.done.to) { faces[f.to].joy = 1.6; faces[f.to].sc.v = 5; sound.tone({ f: 660, to: 990, d: 0.16, g: 0.12, wet: 0.3 }); sound.tone({ f: 990, d: 0.3, g: 0.08, wet: 0.4 }); buzz(12); if (flows.every((q) => q.done.to > 0.5)) faces.forEach((q, j) => { q.joy = 3; q.sc.v = 3 + j; }); } caption(); };
  const goTo = (i) => { stop = i; sh.to = stops[i]; if (i) held = -1; scroll.inert = addBtn.inert = i > 0; tipBox.inert = payBox.inert = i !== 1; resBox.inert = i !== 2; type(goT, ['Settle up', 'Who owes whom', 'Copy the list'][i]); update(); };
  go.addEventListener('click', async () => {
    if (stop < 2) { goTo(stop + 1); sound.tone({ f: 260, to: 390, d: 0.12, g: 0.1 }); return; }
    const text = flows.length ? flows.map((f) => `${names[f.from]} pays ${names[f.to]} ${money(f.cents)}`).join('\n') : 'All square'; type(goT, await toClipboard(text) ? 'Copied' : 'Could not copy'); wait = 1.6;
  }); let wait = 0;
  tipEl.addEventListener('keydown', (e) => { const s = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]; if (s) { e.preventDefault(); tip = clamp(tip + s, 0, 30); tipX.to = tip; update(); } });
  const tipX = new Spring(tip, { stiffness: 420, damping: 0.72 });
  document.addEventListener('keydown', (e) => {
    if (editing >= 0 && ed.to && !e.target.closest('input') && !e.ctrlKey && !e.metaKey) { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('x'); else if (e.key === 'Enter' && e.target === edBody) edit(-1); }
    if (e.key !== 'Escape') return; if (editing >= 0 && ed.to) edit(-1); else if (stop) goTo(stop - 1); else if (held >= 0) { held = -1; update(); } else return; e.stopPropagation(); });

  /* a face in the air: follows the finger, keeps its speed when let go, can be caught again on the way */
  const air = [];
  const lift = (p, x, y, ox, oy, touch) => { const e = track('faces', faceArt(p, 1.2, 'face token', 'span'), 'pic', { key: 'f' + p, art: PEOPLE[p].art, c: PEOPLE[p].c, zoom: 1.2, face: true }); plane.faces.insertBefore(e, finger); e.dataset.g = 'token'; e.classList.add('oh'); const t = { p, e, x: new Spring(x + ox, { stiffness: 230, damping: 0.78 }), y: new Spring(y + oy, { stiffness: 230, damping: 0.78 }), s: new Spring(1, { stiffness: 360, damping: 0.6 }), r: new Spring(0, { stiffness: 160, damping: 0.5 }), ox, oy, up: touch ? -44 : 0, mode: 'drag', age: 0 }; e._tok = t; t.s.to = 1.14; air.push(t); faces[p].sc.v = -4; sound.tone({ f: 420, to: 640, d: 0.07, g: 0.1 }); return t; };
  const setOver = (i, p) => { if (i === over && (i < 0 || rows[i].ghost === p)) return; if (rows[over]) { rows[over].ghost = -1; rows[over].hot.to = 0; preview(rows[over]); } over = i; if (rows[i]) { const has = p in rows[i].d.who; rows[i].ghost = has ? -1 : p; rows[i].hot.to = 1; rows[i].li.style.setProperty('--c', PEOPLE[p].c); preview(rows[i]); sound.tone({ f: 740, d: 0.025, g: 0.045 }); } };
  const inBar = (x, y) => stop === 1 && y > H - sh.x + BARY - 38 && y < H - sh.x + BARY + 50;

  /* ------------------------------------------------------------ gestures. The autopilot calls the same three functions a finger does */
  let G = null, swallow = false, user = false;
  const RW = COLS.indexOf('rows'), CT = COLS.indexOf('controls'), FC = COLS.indexOf('faces');
  /* where the pointer is, seen on each layer that matters. While the layers are apart these are three different places */
  const place = (g) => {
    if (g.pilot) return; [g.x, g.y] = toLocal(g.cx, g.cy, Z[g.on && g.tok ? FC : g.l]); if (!g.tok) return; [g.rx, g.ry] = toLocal(g.cx, g.cy, Z[RW]); [g.bx, g.by] = toLocal(g.cx, g.cy, Z[CT]);
  };
  /* a spot on the layer of dishes as it looks from the layer of faces */
  const above = ([x, y]) => (Z[FC] - Z[RW] < 3 ? [x, y] : toLocal(...toView(x, y, Z[RW]), Z[FC]));
  const begin = (g) => {
    if (g.kind === 'face' && stop < 2) { const f = faces[g.p]; held = -1; g.tok = lift(g.p, g.sx, g.sy, f.x - g.sx, f.y - g.sy, g.touch); return true; }
    if (g.kind === 'face' || g.kind === 'pay') { g.kind = 'pay'; g.f = flows[g.i]; return !!g.f && Math.abs(g.x - g.sx) >= Math.abs(g.y - g.sy) * 0.5; }
    if (g.kind === 'token') { g.tok = g.node._tok; g.p = g.tok.p; Object.assign(g.tok, { mode: 'drag', ox: g.tok.x.x - g.x, oy: g.tok.y.x - g.y, up: 0 }); g.tok.land?.(true); g.tok.s.to = 1.14; return true; }
    if (g.kind === 'mini') { const i = rows.findIndex((r) => r.who.contains(g.node)), m = rows[i]?.minis.get(g.p); if (!m) return false; const [x, y] = miniAt(i, m), [X, Y] = g.pilot ? [g.sx, g.sy] : toLocal(g.cx, g.cy, Z[FC]); g.tok = lift(g.p, X, Y, x - g.sx, y - g.sy, g.touch); g.tok.s.x = MINI / FACE; delete dishes[i].who[g.p]; m.s.set(0); update(); return true; }
    if (g.kind === 'sheet') { g.h = sh.x; g.v = 0; return true; }
    if (g.kind === 'editor') { g.h = ed.x; return true; }
    return g.kind === 'tip' || g.kind === 'cut';
  };
  const drag = (g) => {
    if (g.tok) { setOver(stop ? -1 : rowAt(g.rx ?? g.x, (g.ry ?? g.y) + g.tok.up * 0.6), g.p); barHost.classList.toggle('hot', inBar(g.bx ?? g.x, g.by ?? g.y)); }
    else if (g.kind === 'sheet') { let h = g.h + g.sy - g.y; const hi = stops[2], lo = stops[0]; if (h > hi) h = hi + (h - hi) * 90 / (90 + (h - hi)); if (h < lo) h = lo - (lo - h) * 60 / (60 + (lo - h)); sh.x = sh.to = h; sh.v = 0; }
    else if (g.kind === 'editor') { const d = (g.y - g.sy) / edBody.offsetHeight; ed.x = ed.to = d > 0 ? g.h - d : g.h - d * 0.12; ed.v = 0; }
    else if (g.kind === 'tip') { const w = W - 40, v = clamp((g.x - 20 - 32) / (w - 64)) * 30; tipX.x = tipX.to = v; const n = Math.round(v); if (n !== tip) { tip = n; sound.tone({ f: 700 + n * 18, d: 0.022, g: 0.05 }); buzz(3); update(); } }
    else if (g.kind === 'cut') { const b = g.node._bar; b.live = +g.node.dataset.i; b.cut(b.live, (g.x - 20) / b.host.clientWidth); }
    else if (g.kind === 'pay') g.f.pull = clamp((g.x - g.sx) / (W - 96), 0, 1);
  };
  const end = (g, lost) => {
    if (g.tok) {
      const t = g.tok, i = over; t.x.v = clamp(g.vx, -2600, 2600); t.y.v = clamp(g.vy, -2600, 2600); t.age = 0; barHost.classList.remove('hot'); setOver(-1, g.p); t.e.classList.remove('oh');
      if (!lost && i >= 0) { const had = g.p in dishes[i].who; if (had) { rows[i].minis.get(g.p).s.v = 9; t.mode = 'home'; } else { share(i, g.p, true); const m = rows[i].minis.get(g.p); m.wait = true; m.e.style.visibility = 'hidden'; t.mode = 'land'; t.to = () => above(miniAt(i, m)); t.s.to = MINI / FACE; t.land = (stay) => { m.wait = false; m.e.style.visibility = ''; m.s.set(1); if (stay) { delete dishes[i].who[g.p]; m.s.set(0); update(); } else m.s.v = 3; t.land = null; }; } }
      else if (!lost && inBar(g.bx ?? g.x, g.by ?? g.y)) { pays(g.p, true); t.mode = 'home'; t.s.to = 0.7; } else { t.mode = 'home'; }
    } else if (g.kind === 'sheet') { sh.v = -g.vy; const aim = sh.x - (g.vy / 1000) * 190, best = stops.reduce((b, s, i) => (Math.abs(s - aim) < Math.abs(stops[b] - aim) ? i : b), 0); goTo(lost ? stop : best); }
    else if (g.kind === 'editor') { ed.v = -g.vy / edBody.offsetHeight; if (ed.x - (g.vy / 1000) * 0.3 < 0.62) edit(-1); else ed.to = 1; }
    else if (g.kind === 'tip') { tipX.to = tip; }
    else if (g.kind === 'cut') { g.node._bar.live = -1; }
    else if (g.kind === 'pay') { const yes = g.f.pull + g.vx / 2600 > 0.45; g.f.done.x = Math.max(g.f.done.x, g.f.pull); g.f.back = g.f.pull; g.f.pull = 0; payFlow(g.i, yes ? 1 : 0); }
  };
  const layer = (n) => COLS.indexOf(n.closest('.plane').classList[1]);
  view.addEventListener('pointerdown', (e) => {
    swallow = false; if (e.button > 0 || G) return; takeOver(); const n = e.target.closest('[data-g]'); if (!n) return; const l = layer(n), [x, y] = toLocal(e.clientX, e.clientY, Z[l]);
    G = { kind: n.dataset.g, node: n, p: +n.dataset.p, i: +n.dataset.i, id: e.pointerId, touch: e.pointerType !== 'mouse', l, cx: e.clientX, cy: e.clientY, x, y, sx: x, sy: y, lx: x, ly: y, vx: 0, vy: 0 };
    if (G.kind === 'face') faces[G.p] && (faces[G.p].sc.to = 0.93); if (G.kind === 'tip' || G.kind === 'cut' || G.kind === 'token') { begin(G); G.on = true; view.setPointerCapture(e.pointerId); place(G); drag(G); }
  });
  addEventListener('pointermove', (e) => {
    eye.x = e.clientX; eye.y = e.clientY; eye.on = e.pointerType === 'mouse'; if (!G || G.pilot || e.pointerId !== G.id) return; G.cx = e.clientX; G.cy = e.clientY; place(G);
    if (!G.on && Math.hypot(G.x - G.sx, G.y - G.sy) > (G.touch ? 9 : 5)) { if (G.node.closest('input') && document.activeElement === G.node) return; if (begin(G)) { G.on = true; place(G); G.lx = G.x; G.ly = G.y; try { view.setPointerCapture(e.pointerId); } catch { /* gone */ } } else { G = null; return; } }
    if (G.on) drag(G);
  }, { passive: true });
  const up = (lost) => (e) => { if (!G || G.pilot || e.pointerId !== G.id) return; const g = G; G = null; faces.forEach((f) => { f.sc.to = 1; }); if (g.on) { swallow = g.kind !== 'tip'; end(g, lost); } };
  addEventListener('pointerup', up(false)); addEventListener('pointercancel', up(true)); view.addEventListener('click', (e) => { if (swallow) { e.stopPropagation(); e.preventDefault(); swallow = false; return; } const at = e.target.closest('.plane')?.classList[1]; if (editing >= 0 && ed.to && at !== 'editor') { e.stopPropagation(); edit(-1); } else if (stop && !['controls', 'faces', 'sheet', 'editor'].includes(at) && inside(e)) goTo(0); }, true);
  const inside = (e) => { const [x, y] = toLocal(e.clientX, e.clientY); return x > 0 && x < W && y > 0 && y < H; };
  const eye = { x: -1, y: -1, on: false }; let hot = -1; view.addEventListener('pointermove', (e) => { const p = e.target.closest('.plane'); hot = p && e.pointerType === 'mouse' ? COLS.indexOf(p.classList[1]) : -1; }, { passive: true }); view.addEventListener('pointerleave', () => { hot = -1; });

  /* ------------------------------------------------------------ the slider */
  let s = calm() ? 2 : 0, aim = null, seek = s;
  const range = el('input', { type: 'range', min: 0, max: 3, step: 0.001, value: s, 'aria-label': 'From sketch to code' }), names4 = STOPS.map((t, i) => el('button', { type: 'button', onclick: () => { takeOver(); aim = i; sound.tone({ f: 420 + i * 90, d: 0.05, g: 0.07 }); } }, t));
  const wob = Array.from({ length: 15 }, (_, i) => `${i ? 'L' : 'M'}${(4 + i * 5).toFixed(1)} ${(18 + noise(i * 0.9, 2) * 6).toFixed(1)}`).join('');
  const knob = el('i', { className: 'knob' }); ui.className = 'fidelity';
  ui.append(el('div', { className: 'rail', html: `<svg viewBox="0 0 400 36" preserveAspectRatio="none" aria-hidden="true"><path class="p" d="${wob}"/><path class="p b" d="M8 21L30 18.500L54 21.500L76 18"/><path class="w" d="M84 18H196M84 11V25M98 15V21M112 15V21M126 15V21M140 11V25M154 15V21M168 15V21M182 15V21M196 11V25"/><path class="d" d="M210 18H312"/><path class="x" d="M326 9H372M334 18H396M334 27H384"/></svg>` }, knob, range), el('div', { className: 'names' }, ...names4));
  range.addEventListener('input', () => { takeOver(); aim = null; seek = +range.value; }); range.addEventListener('change', () => { const v = +range.value, n = Math.round(v); if (Math.abs(v - n) < 0.12) aim = n; });
  range.addEventListener('keydown', (e) => { const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, Home: -9, End: 9 }[e.key]; if (!d) return; e.preventDefault(); takeOver(); aim = clamp(Math.round(seek) + d, 0, 3); });

  /* ------------------------------------------------------------ the code beside each layer, printed from the live page */
  const codes = el('div', { className: 'codes' }), wires = document.createElementNS(NS, 'svg'); wires.setAttribute('class', 'wires'); host.append(wires, codes);
  const X = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;'), tag = (n, at = [], cls = n.classList[0]) => `<b>&lt;${n.tagName.toLowerCase()}</b>${cls ? ` class=<u>"${cls}"</u>` : ''}${at.map((a) => (n.getAttribute(a) !== null ? ` ${a}=<u>"${X(n.getAttribute(a))}"</u>` : '')).join('')}<b>&gt;</b>`, shut = (n) => `<b>&lt;/${n.tagName.toLowerCase()}&gt;</b>`, T1 = (n) => `${tag(n)}${X(n.dataset.t ?? n.textContent)}${shut(n)}`; let last = 0, dish = 0, dishAt = -9;
  const cards = [
    { on: 'faces', say: 'Faces', src: () => { const f = faces[(over >= 0 ? G?.p : last) ?? 0]; return [tag(f.e, ['aria-label']), `  <b>&lt;svg</b> viewBox=<u>"0 0 100 100"</u><b>&gt;</b>…<b>&lt;/svg&gt;</b>`, shut(f.e)]; } },
    { on: 'controls', say: 'Controls', src: () => (stop === 1 ? [tag(tipEl, ['role', 'aria-valuenow']), `  ${T1(thumbT)}`, shut(tipEl)] : [tag(go), `  ${T1(goT)}`, ...(stop ? [] : [`  ${tag(goN)}${goRoll.text}${shut(goN)}`]), shut(go)]) },
    { on: 'sheet', say: 'Sheet', src: () => [`<b>&lt;section</b> class=<u>"sheet"</u>`, `  style=<u>"height: ${Math.round(sh.x)}px"</u><b>&gt;</b>`] },
    { on: 'rows', say: 'Dishes', src: () => { const i = over >= 0 ? over : rows.findIndex((q) => q.li.matches(':hover')); if (i >= 0) dish = i; const r = rows[dish] || rows[0]; if (!r) return []; const m = list(r.d.who).slice(0, 3); return [tag(r.li), `  ${T1(r.name)}`, `  ${T1(r.price)}`, ...m.map((p) => `  ${tag(r.minis.get(p).e, [])}${X(names[p])}${shut(r.minis.get(p).e)}`), shut(r.li)]; } },
    { on: 'bill', say: 'Page', src: () => [T1(h2), T1(when)] },
  ].map((c) => { const box = el('div', { className: 'code' }), line = document.createElementNS(NS, 'path'); wires.append(line); codes.append(box); return { ...c, box, line, text: '' }; });

  /* ------------------------------------------------------------ somebody else splits a dinner until you do */
  const hand = { x: 300, y: 700, down: 0, show: 0 };
  function* glide(x, y, d) { const x0 = hand.x, y0 = hand.y; for (let t = 0; t < d;) { t += yield; const e = ease.inOut(clamp(t / d)); hand.x = lerp(x0, x, e); hand.y = lerp(y0, y, e) - Math.sin(e * Math.PI) * 14; if (G?.pilot) { G.x = hand.x; G.y = hand.y; drag(G); } } }
  function* hold(d) { for (let t = 0; t < d;) t += yield; }
  const grabIt = (kind, o = {}) => { hand.down = 1; G = { kind, pilot: true, on: true, x: hand.x, y: hand.y, sx: hand.x, sy: hand.y, lx: hand.x, ly: hand.y, vx: 0, vy: 0, z: 0, ...o }; if (!begin(G)) G = null; }, letGo = () => { hand.down = 0; const g = G; G = null; if (g) end(g); };
  function* give(p, i, d = 0.62) { last = p; const f = faces[p]; yield* glide(f.x, f.y + 6, 0.34); yield* hold(0.05); grabIt('face', { p, touch: true }); yield* hold(0.05); yield* glide(136 + p * 9, rowY(i) + ROW * 0.5 + 27, d); yield* hold(0.12); letGo(); }
  function* demo() {
    dishes.forEach((d, i) => { d.who = fresh()[i].who; }); payers = [{ p: 0, w: 1 }]; tip = 18; tipX.set(18); update(); yield* hold(0.25);
    yield* give(1, 0); yield* hold(0.12); yield* give(3, 1); yield* hold(0.1); yield* give(2, 2, 0.8); yield* hold(0.05); yield* give(4, 4, 0.7); yield* give(1, 4, 0.7); hand.show = 0; yield* hold(3.1);
    hand.show = 1; yield* glide(W / 2, H - sh.x + 14, 0.5); grabIt('sheet'); yield* glide(W / 2, H - stops[1] + 6, 0.62); letGo(); yield* hold(0.7);
    const tx = (v) => 52 + (W - 104) * v / 30; yield* glide(tx(tip), H - sh.x + TIPY, 0.5); grabIt('tip'); yield* glide(tx(22), hand.y, 0.55); yield* hold(0.15); yield* glide(tx(20), hand.y, 0.4); letGo(); yield* hold(0.4);
    last = 2; yield* glide(faces[2].x, faces[2].y, 0.45); grabIt('face', { p: 2 }); yield* glide(W * 0.62, H - sh.x + BARY, 0.6); letGo(); yield* hold(0.7);
    yield* glide(20 + (W - 40) * 0.5, H - sh.x + BARY, 0.35); if (payBar.div[0]) { grabIt('cut', { node: payBar.div[0] }); yield* glide(20 + (W - 40) * 0.68, hand.y, 0.6); letGo(); } yield* hold(0.5);
    yield* glide(W * 0.4, H - sh.x + 150, 0.4); grabIt('sheet'); yield* glide(W * 0.42, H - stops[2] + 160, 0.6); letGo(); yield* hold(1.5);
    if (flows[0]) { const f = flows[0]; yield* glide(48, H - sh.x + f.y0, 0.5); grabIt('pay', { i: 0 }); yield* glide(W - 80, H - sh.x + lerp(f.y0, f.y1, 0.9), 0.8); letGo(); } hand.show = 0; yield* hold(2.4);
    hand.show = 1; yield* glide(W / 2, H - sh.x + 16, 0.4); grabIt('sheet'); yield* glide(W / 2, H - 150, 0.5); letGo(); goTo(0); hand.show = 0; yield* hold(2.6);
  }
  const KEYS = [[0, 0], [1.15, 0], [2.35, 1], [3.1, 1], [4.9, 2], [5.5, 2], [6.8, 3], [9.4, 3], [10.7, 2], [27.2, 2], [29.6, 0], [31, 0]];
  let show = null, showT = 0; const takeOver = () => { if (user) return; user = true; if (G?.pilot) { const g = G; G = null; end(g, true); } hand.show = 0; hand.down = 0; if (show) { show = null; aim = Math.round(seek); if (sh.to !== stops[stop]) goTo(stop); } };
  const pilotStart = () => { show = demo(); showT = 0; show.next(); hand.show = 1; };

  /* ------------------------------------------------------------ one frame */
  const [CUT, BOTH, how] = 'maskImage' in document.body.style ? ['maskImage', 'maskComposite', 'intersect'] : ['webkitMaskImage', 'webkitMaskComposite', 'source-in'];   // the second is what phones know that stay on Chrome 119
  const waveMask = (n, x, y, w, h, a, b, inv) => { const L = H + TILT * W, L1 = h + TILT * w, c = y + TILT * x, f = (d) => ((d * L - c) / L1 * 100).toFixed(1) + '%', [p, q] = inv ? ['#0000', '#000'] : ['#000', '#0000']; return `linear-gradient(${180 - Math.atan(TILT) * 57.2958}deg, ${p} ${f(a)}, ${q} ${f(b)})`; };
  const surface = (n, x, y, w, h, on, off) => {       // show a surface only where the first wave has passed and the second has not
    const g = []; if (on !== null) { if (on <= 0) { set(n, 'visibility', 'hidden'); return; } if (on < 1) g.push(waveMask(n, x, y, w, h, on * (1 + BAND) - BAND * 0.7, on * (1 + BAND) - BAND * 0.3)); } if (off !== null) { if (off >= 1) { set(n, 'visibility', 'hidden'); return; } if (off > 0) g.push(waveMask(n, x, y, w, h, off * (1 + BAND) - BAND * 0.7, off * (1 + BAND) - BAND * 0.3, true)); }
    set(n, 'visibility', 'visible'); set(n, CUT, g.length ? g.join(',') : 'none'); if (g.length > 1) set(n, BOTH, how);
  };
  let prevS = -1, sway = 0, drew = false, cleared = true;
  const frame = (dt, t) => { if (moved) { moved = false; layout(); }
    /* the slider */
    if (show) { showT += dt; let i = 0; while (i < KEYS.length - 2 && showT > KEYS[i + 1][0]) i++; const [a, b] = [KEYS[i], KEYS[i + 1]]; seek = lerp(a[1], b[1], ease.inOut(clamp((showT - a[0]) / (b[0] - a[0])))); if (show.next(dt).done) pilotStart(); } else if (aim !== null) { const d = aim - seek; seek += clamp(d * 5.5, -1.05, 1.05) * dt; if (Math.abs(d) < 0.004) { seek = aim; aim = null; } }
    s = show || aim !== null || calm() ? seek : lerp(s, seek, 1 - Math.exp(-dt * 22)); if (Math.abs(s - seek) < 0.0006) s = seek; if (document.activeElement !== range || aim !== null) range.value = s; set(knob, 'left', `calc(${(s / 3 * 100).toFixed(2)}% + ${(18 - s / 3 * 36).toFixed(1)}px)`); names4.forEach((b, i) => { const on = Math.round(s) === i ? 'true' : 'false'; if (b._on !== on) { b._on = on; b.setAttribute('aria-current', on); } });
    const s01 = clamp(s), s12 = clamp(s - 1), e = smooth(0, 1, clamp(s - 2));

    /* the pose */
    const lx = eye.on ? (eye.x - cx) / Math.max(300, W * k * 1.6) : 0, ly = eye.on ? (eye.y - cy) / (H * k * 0.8) : 0, on = eye.on && !show && Math.abs(eye.x - cx) < W * k / 2 + 30 && Math.abs(eye.y - cy) < H * k / 2 + 30;
    focus.to = M || s < 1.985 || on || (G && !G.pilot) || ed.to || calm() ? 1 : 0; focus.step(dt); lookX.to = clamp(lx, -1.4, 1.4); lookY.to = clamp(ly, -1, 1); lookX.step(dt); lookY.step(dt); if (!calm()) sway += dt; const free = 1 - clamp(focus.x), still = focus.x > 0.996 && e < 0.001;
    const vw = host.clientWidth, span = 527 * k, fit = UP ? Math.min(1, (codeX(vw) - 56) / span) : 1, cz = M ? CZ : 0.6 * fit, m = new DOMMatrix().translateSelf(Math.round(cx - W * k / 2) + W * k / 2 + e * (M ? 0 : UP ? codeX(vw) - 36 - span * fit / 2 - cx : -vw * (clean ? 0.2 : LOW ? (vw <= 720 ? 0 : 0.06) : 0.1)), Math.round(cy - H * k / 2) + H * k / 2 + e * H * k * (M ? DY : 0.2), 0);
    if (still) m.scaleSelf(k, k, k); else { const z = k * lerp(1, cz, e), rest = free * (1 - e); m.scaleSelf(z, z, z); m.rotateAxisAngleSelf(1, 0, 0, rest * (5 - lookY.x * 5 + Math.sin(sway * 0.7) * 1.1) + e * (55 - lookY.x * 5)); m.rotateAxisAngleSelf(0, 1, 0, rest * (-15 + lookX.x * 13 + Math.sin(sway * 0.5) * 2.4)); m.rotateAxisAngleSelf(0, 0, 1, rest * 0.6 + e * (-41 + lookX.x * 7 + Math.sin(sway * 0.4) * 1.6)); }
    m.translateSelf(-W / 2, -H / 2, 0); mat = m; pcx = cx; pcy = cy; set(view, 'perspective', still ? 'none' : VIEW + 'px'); set(view, 'perspectiveOrigin', `${pcx}px ${pcy}px`); set(rig, 'transform', still ? `matrix(${k},0,0,${k},${m.m41.toFixed(2)},${m.m42.toFixed(2)})` : m.toString());
    COLS.forEach((n, i) => { Z[i] = (still ? 0 : 0.6 + i * 0.6) + e * (i === 5 ? 1150 : 90 + i * STEP); });      // never quite level, or a press on the tilted phone can land on the layer below
    for (const b of slabs) set(b, 'visibility', !M && s >= 1.97 && !still ? 'visible' : 'hidden'); set(rig, 'transformStyle', still ? 'flat' : 'preserve-3d'); set(island, 'transform', still ? 'none' : `translateZ(${(5 * (1 - e)).toFixed(1)}px)`);
    set(cast, 'opacity', (M ? 0 : smooth(0.55, 1, s12) * (0.5 - e * 0.1)).toFixed(3)); set(cast, 'transform', `translate3d(${(26 + free * 26).toFixed(1)}px, ${(34 + e * 30).toFixed(1)}px, -60px) scale(${(1 + e * 0.06).toFixed(3)})`);

    /* springs and numbers */
    if (G?.on && !G.pilot && !still) { place(G); drag(G); }
    if (G) { G.vx = lerp(G.vx, (G.x - G.lx) / dt, 0.35); G.vy = lerp(G.vy, (G.y - G.ly) / dt, 0.35); G.lx = G.x; G.ly = G.y; }
    if (!(G?.on && G.kind === 'sheet')) sh.step(dt); if (!(G?.on && G.kind === 'editor')) ed.step(dt); if (!(G?.on && G.kind === 'tip')) tipX.step(dt); if (wait > 0 && (wait -= dt) <= 0) type(goT, ['Settle up', 'Who owes whom', 'Copy the list'][stop]);
    const a = prog(0), b = prog(1), top = H - sh.x; faces.forEach((f) => f.roll.step(dt)); tipRoll.step(dt); goRoll.step(dt); priceRoll.step(dt); payBar.step(dt); if (editing >= 0) partBar.step(dt); if (editing >= 0 && !ed.to && ed.x < 0.004) editing = -1;
    const zed = (n) => (!still ? `translateZ(${Z[COLS.indexOf(n)].toFixed(1)}px)` : ''), back = Math.max(smooth(0, 1, a * 0.6 + b * 0.4), smooth(0, 1, ed.x)) * (1 - e), push = back > 0.001 ? ` translateY(${(back * 9).toFixed(2)}px) scale(${(1 - back * 0.055).toFixed(4)})` : '';
    for (const n of COLS) set(plane[n], 'transform', (zed(n) + (n === 'bill' || n === 'rows' ? push : '')) || 'none'); set(plane.editor, 'visibility', ed.x > 0.002 ? 'visible' : 'hidden'); if (M) for (const n of ['bill', 'rows']) set(plane[n], 'borderRadius', `${(back * 16 + e * 22).toFixed(1)}px`);
    set(veil, 'opacity', (back * 0.46).toFixed(3)); set(rig, '--none', ''); const rim = e > 0.01 ? e.toFixed(2) : '0'; if (rig._rim !== rim) { rig._rim = rim; rig.style.setProperty('--rim', rim); rig.classList.toggle('apart', e > 0.35); }
    set(sheetBody, 'transform', `translateY(${top.toFixed(2)}px)`); set(ctl, 'transform', `translateY(${top.toFixed(2)}px)`); set(edBody, 'transform', `translateY(${((1 - ed.x) * 100).toFixed(2)}%)`);
    set(tipBox, 'opacity', (smooth(0.3, 0.95, a) * (1 - smooth(0.02, 0.4, b))).toFixed(3)); set(payBox, 'opacity', (smooth(0.45, 1, a) * (1 - smooth(0.02, 0.4, b))).toFixed(3)); set(resBox, 'opacity', smooth(0.45, 0.95, b).toFixed(3));
    set(tipBox, 'transform', `translateY(${((1 - a) * 46 - b * 30).toFixed(1)}px)`); set(payBox, 'transform', `translateY(${((1 - a) * 80 - b * 20).toFixed(1)}px)`); for (const [n, o] of [[tipBox, a], [payBox, a], [resBox, b]]) set(n, 'visibility', +n._opacity > 0.01 ? 'visible' : 'hidden');
    set(go, 'transform', `translateY(${(sh.x - BOT - 56).toFixed(2)}px)`); set(goN, 'opacity', (1 - smooth(0.2, 0.7, b)).toFixed(3)); if (goT._of !== goT.dataset.t) { goT._of = goT.dataset.t; goT._w = goT.offsetWidth; } set(goT, 'transform', `translateX(${(((W - 40 - goT._w) / 2 - 26) * smooth(0.25, 0.9, b)).toFixed(1)}px)`);
    { const w = W - 40, c = 32 + (w - 64) * tipX.x / 30, sq = clamp(Math.abs(G?.kind === 'tip' ? G.vx : tipX.v * 9) / 4200, 0, 0.2); set(thumb, 'transform', `translateX(${(c - 32).toFixed(2)}px) scale(${(1 + sq).toFixed(3)}, ${(1 - sq * 0.55).toFixed(3)})`); set(tipFill, 'width', (c + 28).toFixed(1) + 'px'); for (const q of ticks) { const X0 = 32 + (w - 64) * q._v / 30; set(q, 'left', X0 + 'px'); set(q, 'opacity', smooth(41, 54, Math.abs(X0 - c)).toFixed(2)); } }

    /* streams */
    if (b > 0.01 || flows.some((f) => f.shown)) flows.forEach((f, i) => { f.shown = b > 0.01; f.done.step(dt); if (f.back) f.back = f.back > 0.004 ? f.back * Math.exp(-dt * 9) : 0; f.grow = smooth(0.42 + i * 0.05, 0.86 + i * 0.04, b); const q = clamp(Math.max(f.done.x, f.pull)), r = ribbon(f, q * 0.985, Math.max(q * 0.985, f.grow)); set(f.path, 'opacity', q > 0.97 ? '0' : '1'); if (r) { f.path.setAttribute('d', toPath(r.pts, true)); f.dots.setAttribute('d', toPath(r.mid)); set(f.dots, 'strokeDashoffset', (-(sway * 26) % 21).toFixed(1)); f.poly._it.pts = r.pts.map((v, j) => (j % 2 ? v + top : v)); } else { f.path.setAttribute('d', ''); f.dots.setAttribute('d', ''); f.poly._it.pts = null; } set(f.am, 'transform', `translate(88px, ${(f.y0 - 20).toFixed(1)}px)`); set(f.am, 'opacity', smooth(0.45, 0.9, f.grow).toFixed(2)); set(f.am, 'color', f.done.x > 0.4 ? '#b6f5c8' : PEOPLE[f.from].on); });

    /* faces */
    const wx = G?.tok ? G.tok.x.x : G ? G.x : null, wy = G?.tok ? G.tok.y.x : G ? G.y : 0; let hx = null, hy = 0; if (wx === null && eye.on && !show) [hx, hy] = toLocal(eye.x, eye.y, Z[4]);
    const seat = (f, i, n) => { const dx = 20 + (W - 40) * (i + 0.5) / n, dy = top + 24 + FACE / 2, r = f.role, u = r ? smooth(0.06 + i * 0.05, 0.72 + i * 0.05, b) : 0; let x = lerp(dx, r?.x ?? dx, u), y = lerp(dy, top + (r?.y ?? 0), u) - Math.sin(u * Math.PI) * 18; const q = flows[f.flow]; if (q && q.face === f && b > 0.5) { const v = Math.max(q.pull, q.back || 0); x += v * (W - 96 - 30); y += smooth(0.27, 0.96, v * 0.9) * (q.y1 - q.y0); } return [x, y, lerp(1, r?.s ?? 1, u)]; };
    faces.forEach((f, i) => {
      const [x, y, z] = seat(f, i, NP); f.lift.to = held === i ? 1 : 0; f.lift.step(dt); f.sc.step(dt); f.x = x; f.y = y - f.lift.x * 7; const S = z * f.sc.x * (1 + f.lift.x * 0.07); set(f.e, 'transform', `translate(${(f.x - FACE / 2).toFixed(2)}px, ${(f.y - FACE / 2).toFixed(2)}px) scale(${S.toFixed(3)})`); f.e.classList.toggle('held', held === i); f.e.classList.toggle('paid', stop === 1 && payers.some((q) => q.p === i));
      const la = 1 - smooth(0, 0.25, b); const far = flows[f.flow]?.face === f ? Math.max(flows[f.flow].pull, flows[f.flow].back || 0) : 0; set(f.nm, 'opacity', ((1 - smooth(0, 0.2, far)) * (f.role?.mute ? 1 - smooth(0, 0.3, b) : 1)).toFixed(2)); set(f.am, 'opacity', la.toFixed(2)); set(f.am, 'visibility', la > 0.01 ? 'visible' : 'hidden'); set(f.nm, 'transform', `translate(${(x - 36).toFixed(2)}px, ${(y + 6 + 28 * z).toFixed(2)}px)`); set(f.am, 'transform', `translate(${(x - 36).toFixed(2)}px, ${(y + 53).toFixed(2)}px)`);
      const tx = wx ?? hx, dx = tx === null ? (calm() ? 0 : noise(t * 0.35 + i * 9, 3) * 60) : tx - f.x, dy = tx === null ? (calm() ? 0 : noise(t * 0.3, i * 7) * 30) : (wx === null ? hy : wy) - f.y, L = Math.hypot(dx, dy) + 30, kk = 1 - Math.exp(-dt * 12); f.ex += (dx / L * 2.3 - f.ex) * kk; f.ey += (dy / L * 1.9 - f.ey) * kk; f.blink -= dt; if (f.blink < -0.12) f.blink = 2.2 + (noise(t * 3, i * 5) + 1) * 2.4; f.joy = Math.max(0, f.joy - dt); const bl = f.blink < 0 ? 0.12 : f.joy ? 0.45 : 1; f.eyes.setAttribute('transform', `translate(${f.ex.toFixed(2)} ${(f.ey + 48 * (1 - bl)).toFixed(2)}) scale(1 ${bl})`);
    });
    twins.forEach((f) => { const i = f.p, [x, y, z] = seat(f, i, NP); set(f.e, 'transform', `translate(${(x - FACE / 2).toFixed(2)}px, ${(y - FACE / 2).toFixed(2)}px) scale(${z.toFixed(3)})`); });
    for (const m of air.slice()) {
      m.age += dt; if (m.mode === 'drag' && G?.tok === m) { m.x.x = m.x.to = G.x + m.ox; const lift1 = m.up * smooth(0, 0.14, m.age); m.y.x = m.y.to = G.y + m.oy + lift1; m.x.v = G.vx; m.y.v = G.vy; m.r.to = clamp(G.vx * 0.012, -16, 16); } else { const [tx, ty] = m.mode === 'land' ? m.to() : [faces[m.p].x, faces[m.p].y]; m.x.to = tx; m.y.to = ty; if (m.mode === 'home') m.s.to = m.age > 0.05 ? 1 : 1.1; m.x.step(dt); m.y.step(dt); m.r.to = 0; const far = Math.hypot(m.x.x - tx, m.y.x - ty); if ((far < 1.5 && m.age > 0.1) || m.age > 0.8) { m.land?.(); if (m.mode === 'home') faces[m.p].sc.v = 2.5; drop(m.e); m.e.remove(); air.splice(air.indexOf(m), 1); continue; } }
      m.s.step(dt); m.r.step(dt); set(m.e, 'transform', `translate(${(m.x.x - FACE / 2).toFixed(2)}px, ${(m.y.x - FACE / 2).toFixed(2)}px) rotate(${m.r.x.toFixed(2)}deg) scale(${m.s.x.toFixed(3)})`);
    }
    rows.forEach((r) => { r.hot.step(dt); set(r.glow, 'opacity', clamp(r.hot.x).toFixed(3)); set(r.plate, 'transform', `scale(${(1 + r.hot.x * 0.09).toFixed(3)}) rotate(${(r.hot.x * -5).toFixed(2)}deg)`); const n = list(r.d.who).length; set(r.slot, 'opacity', r.ghost >= 0 && r.d.who[r.ghost] === undefined ? '1' : '0'); set(r.slot, 'transform', `translateX(${n * 19}px)`); set(r.all, 'opacity', n || r.ghost >= 0 ? '0' : '1'); for (const [p, m] of r.minis) { m.x.step(dt); m.s.step(dt); if (m.gone && m.s.x < 0.08) { drop(m.e); m.e.remove(); r.minis.delete(p); continue; } set(m.e, 'transform', `translateX(${m.x.x.toFixed(2)}px) scale(${Math.max(0, m.s.x).toFixed(3)})`); } });
    hand.a = lerp(hand.a || 0, hand.show * (1 - e * 0.7), 1 - Math.exp(-dt * 9)); hand.d = lerp(hand.d || 0, hand.down, 1 - Math.exp(-dt * 24)); set(finger, 'opacity', hand.a.toFixed(2)); set(finger, 'transform', `translate(${(hand.x - 23).toFixed(1)}px, ${(hand.y - 23).toFixed(1)}px) scale(${(1.12 - hand.d * 0.26).toFixed(3)})`);

    /* surfaces under the wave */
    if (s !== prevS || s < 2) {
      const px = M ? 0 : BEZEL; surface(paper, -MX, -MY - px, W + 2 * MX, H + 2 * (MY + px), null, s01); surface(blank, 0, 0, W, H, s01, s12 >= 1 ? 1 : null); surface(shell, -px, -px, W + 2 * px, H + 2 * px, s12, null); surface(island, W / 2 - 55, 12, 110, 30, s12, null);
      surface(billBg, 0, 0, W, H, s12, null); surface(sheetBg, 0, top, W, stops[2] + 80, s12, null); surface(edBg, 0, H - edBody.offsetHeight * ed.x, W, edBody.offsetHeight, s12, null); set(veil, 'display', s12 < 1 ? 'none' : ''); for (const n of [tipFill, ...rows.map((r) => r.glow)]) set(n, 'visibility', s12 < 0.5 ? 'hidden' : '');
      set(flowSvg, 'opacity', smooth(0.45, 0.9, s12).toFixed(2)); set(finger, '--x', '');
    }
    if (s < 2) { sketchFrame(t, s01, s12); drew = true; cleared = false; } else if (drew) { drew = false; for (const it of items) reveal(it, 1); draft.begin(0, true); cleared = true; } else for (const it of items) if (it.q !== 1) reveal(it, 1); set(canvas, 'visibility', cleared ? 'hidden' : 'visible'); prevS = s;
    codeFrame(e, t);
  };
  const reveal = (it, q) => { if (it.q === q) return; it.q = q; const n = it.node, k2 = it.kind; if (k2 === 'text') n.style.clipPath = q >= 1 ? '' : q <= 0 ? 'inset(0 100% 0 0)' : `inset(-40% ${(100 - smooth(0.1, 0.95, q) * 104).toFixed(1)}% -40% -6%)`; else if (k2 === 'pic') { const a = smooth(0.25, 0.7, q); n.style.setProperty('--show', a); if (it.o.face || n.classList.contains('plate')) n.style.filter = q >= 1 ? '' : `opacity(${a.toFixed(3)})`; } else if (k2 !== 'surf' && k2 !== 'poly') n.style.filter = q >= 1 ? '' : `opacity(${smooth(0.2, 0.75, q).toFixed(3)})`; };
  const ruler = document.createElement('canvas').getContext('2d'), widths = new Map(), wide = (t, size) => { const id = t + size; let w = widths.get(id); if (w === undefined) { ruler.font = `600 ${size}px Gabarito, sans-serif`; if (widths.size > 400) widths.clear(); widths.set(id, w = ruler.measureText(t).width); } return w; };
  const sketchFrame = (t, wire, design) => {
    const o = rig.getBoundingClientRect(), D = H + TILT * W, out = [], shown = []; const lt = LT - 2;      // measure every part first and touch them after, or each touch costs a new layout
    for (const it of items) {
      const al = it.o.a ? it.o.a() : 1; let x, y, w, h;
      if (it.kind === 'poly') { if (!it.pts) continue; x = 48; w = W - 96; h = 70; y = it.pts[1]; } else { const r = it.node.getBoundingClientRect(); w = r.width / k; h = r.height / k; if (w < 0.5) continue; x = (r.left - o.left) / k; y = (r.top - o.top) / k; if (it.kind === 'pic') { const c0 = Math.min(w, h); x += (w - c0) / 2; y += (h - c0) / 2; w = h = c0; } }
      if (it.o.align === 'c' && it.kind === 'text') { const tw = wide(it.node.dataset.t, it.o.size); x += (w - tw) / 2; w = tw; }
      const midX = x + w / 2, midY = y + Math.min(h, 90) / 2;
      // how far down the slanted wave this part lies
      const d = clamp((midY + TILT * midX) / D);
      const grey = clamp((wire * (1 + BAND) - d) / BAND),
        done = clamp((design * (1 + BAND) - d) / BAND);
      shown.push(it, done);
      if (done >= 1 || al < 0.01 || y > H + 4 || y + h < -4) continue;
      Object.assign(it, { x, y, w, h, a: al, p: grey, t: it.kind === 'text' ? it.node.dataset.t : '', clip: it.plane === 'rows' ? [0, lt, W, H] : null }); it.q2 = done; out.push(it);
    }
    for (let i = 0; i < shown.length; i += 2) reveal(shown[i], shown[i + 1]);
    const L = out.map((it) => ({ kind: it.kind, x: it.x, y: it.y, w: it.w, h: it.h, a: it.a, p: it.p, q: it.q2, o: it.o, seed: it.seed, t: it.t, clip: it.clip, pts: it.pts })), c = draft.c; draft.begin(t, calm());
    c.save(); if (M) { c.beginPath(); c.rect(0, 0, W, H); c.clip(); }
    c.save(); c.beginPath(); c.roundRect(0, 0, W, H, M ? 0 : CORNER); c.clip(); draft.sketch(L, W, H); c.restore(); if (wire < 1 && !M && !clean && !LOW) notes(wire);
    const F = (v) => (v > 0 ? (v * (1 + BAND) - BAND * 0.5) * D : -1e4), box = M ? null : draft.phone(W, H, BEZEL, CORNER, F(wire), F(design)); c.save(); c.beginPath(); c.roundRect(0, 0, W, H, M ? 0 : CORNER); c.clip(); draft.wire(L, W, H); c.restore(); box?.(); dims(L, wire, design); c.restore();
  };
  const notes = (s01) => { const at = (y) => 1 - smooth(0.2, 0.75, clamp((s01 * (1 + BAND) - y / H) / BAND)); draft.note(['drag a face', 'onto a dish'], W + 36, 330, [W + 76, 392, W + 70, 470, W - 26, 452], at(360), 3); draft.note(['pull up', 'to settle'], W + 40, H - 322, [W + 66, H - 262, W + 60, H - 214, W - 120, H - 214], at(H - 290), 8); draft.note(['the people,', 'always here'], -30, H - 292, [-86, H - 232, -80, H - 168, -4, H - 158], at(H - 260), 14, 'r'); draft.note(['tap for', 'portions'], -34, 216, [-78, 276, -70, 316, 14, 306], at(250), 21, 'r'); };
  const dims = (L, s01, s12) => {
    const g = (y) => { const d = y / H, p = clamp((s01 * (1 + BAND) - d) / BAND), q = clamp((s12 * (1 + BAND) - d) / BAND); return smooth(0.55, 1, p) * (1 - smooth(0, 0.45, q)); }, r0 = rowY(0), top = H - sh.x, ex = M ? W - 8 : W + 30, exl = -30;
    if (!M) { for (let i = 0; i < Math.min(rows.length, 5); i++) if (rowY(i) >= LT - 1 && rowY(i + 1) < top + 20) draft.dim(ex, rowY(i), ex, rowY(i + 1), g(rowY(i) + 30)); draft.dim(ex, top, ex, H, g(top + 60)); draft.dim(exl, LT, exl, Math.min(top, rowY(rows.length)), g(300), { side: -1 }); draft.dim(exl, top + 24, exl, top + 24 + FACE, g(top + 50), { side: -1 }); }
    const y = r0 + ROW / 2; draft.dim(0, y, 20, y, g(y), { small: true }); draft.dim(68, y + ROW, 84, y + ROW, g(y + ROW), { small: true }); draft.dim(W - 20, y + ROW * 2, W, y + ROW * 2, g(y + ROW * 2), { small: true });
    if (eye.on && s01 > 0.6 && s12 < 0.4 && !show && !G) { const [x, yy] = toLocal(eye.x, eye.y); let hit = null; for (const it of L) if (it.kind !== 'surf' && it.kind !== 'line' && it.a > 0.5 && it.p > 0.9 && it.q < 0.1 && x > it.x && x < it.x + it.w && yy > it.y && yy < it.y + it.h) hit = it; if (hit) draft.tag(hit.x, hit.y, hit.w, hit.h, 1); }
  };
  const codeX = (w) => (M ? 18 : LOW ? w - (w <= 720 ? 278 : 348) : Math.min(w - (LH < 20 ? 362 : 412), Math.max(cx + 230, w * 0.655)));      // where the code stands
  const codeFrame = (e, t) => {
    const v = smooth(0.35, 1, e); set(codes, 'visibility', v > 0.01 ? 'visible' : 'hidden'); set(wires, 'visibility', v > 0.01 ? 'visible' : 'hidden'); if (v < 0.01) return; const w = host.clientWidth, h = host.clientHeight, X0 = codeX(w), solo = M || LOW, tiny = LOW && w <= 720, flat = h < 700 /* a laptop: every line counts, or the last ones run into the next link */, y0 = clean ? 40 : flat ? 64 : 88, y1 = clean ? h - 30 : h - (UP ? 252 : flat ? 104 : 118); let hgt = 0; const lines = cards.map((c) => c.src()); lines.forEach((l) => { hgt += l.length * LH + 24; });
    const gap = Math.max(flat ? 0 : 8, (y1 - y0 - hgt) / (cards.length - 1)), long = (l) => Math.max(...l.map((q) => q.replace(/<[^>]+>/g, '').replace(/&\w+;/g, '-').length)), fits = cards.map((_, i) => i).filter((i) => !tiny || (150 + lines[i].length * LH < h - 70 && long(lines[i]) * 7.25 < w - X0 - 6)), dish = cards.findIndex((c) => c.on === 'rows'), one = t - dishAt < 3.2 && fits.includes(dish) ? dish : fits.length ? fits[Math.floor(t / 2.6) % fits.length] : -1; if (over >= 0) dishAt = t; let y = y0;   // on phones one card at a time: the dish in hand, or each in turn
    cards.forEach((c, i) => {
      const L = lines[i], txt = L.map((l) => `<span>${l}</span>`).join(''), hh = L.length * LH + 24, vi = smooth(i * 0.1, 0.55 + i * 0.1, v), n = Math.ceil(vi * L.length); if (c.text !== txt) { c.text = txt; c.box.innerHTML = txt; } [...c.box.children].forEach((q, j) => set(q, 'opacity', j < n ? '1' : '0'));
      const z = Z[COLS.indexOf(c.on)], P = [[W, 0], [W, H], [0, 0], [0, H]].map(([x, yy]) => toView(x, yy, z)).sort((p, q) => q[0] - p[0])[0], Y = M ? (h < 480 && !clean ? h - 68 - hh : h - 74 - 128) : tiny ? 140 : LOW ? 58 : y; set(c.box, 'transform', `translate(${X0.toFixed(1)}px, ${Y.toFixed(1)}px)`); c.dim = lerp(c.dim ?? 1, hot < 0 || COLS[hot] === c.on ? 1 : 0.35, 0.18); const show1 = solo ? (i === one ? vi : 0) : vi * c.dim; set(c.box, 'opacity', show1.toFixed(2));
      const my = Y + 10 + LH / 2, lx = M ? X0 + 30 : X0 - 12, g = smooth(0.1, 0.9, vi); c.line.setAttribute('d', solo ? '' : `M${P[0].toFixed(1)} ${P[1].toFixed(1)}L${lerp(P[0], (P[0] + lx) / 2, g).toFixed(1)} ${P[1].toFixed(1)}L${lerp(P[0], lx - 14, g).toFixed(1)} ${lerp(P[1], my, g).toFixed(1)}L${lerp(P[0], lx, g).toFixed(1)} ${lerp(P[1], my, g).toFixed(1)}`); set(c.line, 'opacity', show1.toFixed(2)); y += hh + gap;
    });
  };

  build(); goTo(0); new ResizeObserver(() => { moved = true; }).observe(host); layout(); ui.classList.add('ready');
  /* Four looks with everything a page can show: over the first time Chrome can stand still for a second. So each is there once, next to invisible, while the room is still behind its first view */
  if (!CAP) { const all = [host, ui], t0 = performance.now(); for (const n of all) n.classList.add('early'); for (const v of [2.7, 1.5, 0.5, 0]) { if (v && performance.now() - t0 > 1100) continue; seek = s = v; frame(1 / 60, 0); await steady(v ? 600 : 300); } for (const n of all) n.classList.remove('early'); }
  if (!calm()) pilotStart(); addEventListener('calm', () => { if (calm() && show) { takeOver(); aim = 2; } });
  window.__room = { get s() { return s; }, sum: () => sum, flows: () => flows, edit, goTo, tapFace, seek: (v) => { takeOver(); aim = null; seek = s = v; }, state: () => ({ dishes, payers, tip }) };
  root.classList.add('defray-on'); ticker(frame); window.__ready = true;
});
