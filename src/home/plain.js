/*
 * The same walk without 3D graphics: for a browser that will not start WebGL 2, and for a chip that has given up twice in a row.
 * The light goes through the A as lines, the rooms are pictures on a coloured wall, and the one you stand in front of begins to move.
 */
import { ROOMS, N } from '../data.js';
import { layout } from '../glyphs.js';
import { TINY } from './tiny.js';
import { clamp, lerp, smooth, roomHex } from '../engine/math.js';
import { play, rest } from '../engine/alive.js';

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, at = {}, ...kids) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); e.append(...kids); return e; };
const div = (cls, ...kids) => { const e = document.createElement('div'); e.className = cls; e.append(...kids); return e; };
const RGB = ROOMS.map((_, i) => roomHex(i).match(/\w\w/g).map((h) => parseInt(h, 16)));

export class Plain {
  constructor(host) {
    this.ready = true; this.under = 0.589; this.near = -1; this.still = 0;
    /* the light comes in from the left, goes through the A a little above its middle and leaves it in 32 colours */
    const { items } = layout('RAY'), a = items[1].x, at = 0.57, inn = [a + 54 - 54 * at, at * 100], out = [a + 54 + 54 * at, at * 100 - 1.5], far = 2600, ray = (w) => `${(out[0] + Math.cos(w) * far).toFixed(1)} ${(out[1] + Math.sin(w) * far).toFixed(1)}`, turn = (i) => 0.21 + 0.56 * (i / N) ** 1.12;
    this.out = out; this.word = svg('g', {},
      ...items.map((l, i) => svg('path', { d: l.d, transform: `translate(${l.x.toFixed(2)})`, class: i === 1 ? 'glass' : 'grey' })),
      svg('path', { class: 'beam', pathLength: 1, d: `M${inn[0] - far} ${inn[1] + far * 0.42}L${inn[0]} ${inn[1]}` }),
      svg('g', { class: 'fan' }, svg('path', { d: `M${inn[0]} ${inn[1]}L${out[0]} ${out[1] - 1.1}V${out[1] + 2.4}Z`, fill: '#fff', 'fill-opacity': 0.55 }), ...ROOMS.map((_, i) => svg('path', { d: `M${out[0]} ${(out[1] - 1 + 3 * i / N).toFixed(2)}L${ray(turn(i))}L${ray(turn(i + 1.06))}Z`, fill: roomHex(i) }))));
    this.light = svg('svg', { class: 'light', 'aria-hidden': 'true' }, this.word);
    this.prints = [0, 1, 2].map(() => { const v = document.createElement('video'); v.muted = v.loop = v.playsInline = true; v.preload = 'none'; const box = div('print', v); return { box, v, i: -1 }; });
    this.wall = div('wall', ...this.prints.map((p) => p.box));
    for (const p of this.prints) p.box.style.backgroundImage = `url(${TINY})`;                                   // out of focus until the picture itself is there
    this.box = div('flat', this.wall, this.light); host.append(this.box); document.body.classList.add('plain');
  }
  load() { return Promise.resolve(); }
  facts(i) { return ROOMS[i].line; }
  /** at: where the word stands and how wide it is, in pixels (#dawn, the first picture; see css/home.css) */
  resize(w, full, h = full, at = null) {
    this.w = w; this.h = h; this.portrait = h > w; const { width } = layout('RAY'), k = at ? at.width / width : Math.min(w * (this.portrait ? 0.88 : 0.69) / width, h * 0.0046), x = at ? at.left : (w - width * k) / 2, y = at ? at.top : h * (this.portrait ? 0.48 : 0.485) - 50 * k;
    this.light.setAttribute('viewBox', `0 0 ${w} ${full}`); this.word.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${k.toFixed(4)})`); this.light.style.transformOrigin = `${(x + this.out[0] * k).toFixed(1)}px ${(y + this.out[1] * k).toFixed(1)}px`;
    /* the picture stands between the header and the word */
    const top = this.portrait ? 78 : h * 0.105, high = this.portrait ? h * this.under - top : h * 0.55, pw = Math.min(high * 1.6, w * (this.portrait ? 0.88 : 0.62)), ph = pw / 1.6; this.gap = pw + w * 0.055;
    for (const p of this.prints) Object.assign(p.box.style, { width: `${pw.toFixed(1)}px`, height: `${ph.toFixed(1)}px`, left: `${((w - pw) / 2).toFixed(1)}px`, top: `${(top + (high - ph) / 2).toFixed(1)}px` });
  }
  /** p: 0 in front of the light, 1 in the first room. walk: which room, with a fraction on the way to the next. */
  draw(p, walk, dt, calm) {
    const dark = 1 - smooth(0.34, 0.62, p), wall = smooth(0.46, 0.8, p), at = clamp(walk, 0, N - 1), i = Math.floor(at), f = at - i, near = Math.round(at), L = this.light.style, W = this.wall.style;
    L.opacity = dark; L.visibility = dark > 0 ? '' : 'hidden'; L.transform = `scale(${(1 + 5 * smooth(0.04, 0.7, p) ** 2).toFixed(4)})`; W.opacity = wall; W.visibility = wall > 0 ? '' : 'hidden';
    W.backgroundColor = `rgb(${RGB[i].map((c, k) => Math.round(lerp(c, RGB[Math.min(i + 1, N - 1)][k], f))).join(' ')})`;
    for (let k = near - 1; k <= near + 1; k++) {
      const q = this.prints[(k + 3) % 3], id = ROOMS[k]?.id; if (q.i !== k) { q.i = k; rest(q.v); q.v.removeAttribute('src'); q.v.load(); if (id) { q.v.poster = `assets/previews/${id}.jpg`; q.box.style.backgroundPosition = `${((k % 8 * 32 + .5) / 2.25).toFixed(2)}% ${((Math.floor(k / 8) * 20 + .5) / .61).toFixed(2)}%`; } } q.box.style.visibility = id ? '' : 'hidden';
      q.box.style.transform = `translateX(${((k - at + (1 - smooth(0.5, 1, p)) * 0.6) * this.gap).toFixed(1)}px)`;
    }
    /* only the one you stand in front of moves, and none of them with Reduce motion on */
    this.still = p > 0.98 && Math.abs(at - near) < 0.03 ? this.still + dt : 0; const q = this.prints[(near + 3) % 3];
    if (calm) { if (q.v.src) { rest(q.v); q.v.removeAttribute('src'); q.v.load(); } } else if (this.still > 0.25 && !q.v.src) { q.v.src = `assets/previews/${ROOMS[near].id}.mp4`; play(q.v); }
  }
}
