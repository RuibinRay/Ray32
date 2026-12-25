/*
 * RAYTRACE: a lamp from one sentence to the shop window. One camera move runs under eight stages. The pencil and the
 * wire are drawn live, the clay, the parts and the light are a film from Blender, and the last picture is traced here.
 */
import { Stage, CAP, params, warming } from '../engine/stage.js';
import { room, start, el } from '../engine/frame.js';
import { saveFile } from '../engine/save.js';
import { context, Program, pass, texture } from '../engine/gl.js';
import { clamp, damp, lerp, smooth, inv, toSRGB, hexLinear } from '../engine/math.js';
import { D, FOV, PARTS, HEAD, TILT, View, path, explode, arrive, head, at3 } from './raytrace/lamp.js';
import { pencil, wire, TOP } from './raytrace/lines.js';
import { Tracer } from './raytrace/tracer.js';

window.__ready = false;
const STAGES = ['Sentence', 'Sketch', 'Wireframe', 'Clay', 'Parts', 'Finish', 'Light', 'Yours'], LAST = STAGES.length - 1;
const L = D.dims, Z0 = L.foot_h, ZT = Z0 + L.base_h;

/* ---- the page's paper and the dark, as light in the scene, and the same tone curve Blender used */
const undo = (hex) => { let c = hexLinear(hex); const pk = Math.max(...c); if (pk > .76) { const k = (.0576 / (1 - pk) + .52) / pk; c = c.map((v) => v * k); } const mn = Math.min(...c), o = mn >= .04 ? .04 : Math.sqrt(mn / 6.25) - mn; return c.map((v) => v + o); };
const FAR = [undo('#ecebe6'), undo('#120e0b')];
const tone = (c) => { const x = Math.min(...c), o = x < .08 ? x - 6.25 * x * x : .04; c = c.map((v) => v - o); const pk = Math.max(...c); if (pk >= .76) { const n = 1 - .0576 / (pk + .24 - .76), g = 1 - 1 / (.15 * (pk - n) + 1); c = c.map((v) => lerp((v * n) / pk, n, g)); } return c.map(toSRGB); };
const darkAt = (p) => smooth(5.22, 5.54, p), litAt = (p) => smooth(5.36, 5.52, p);

const FILM = `
uniform sampler2D tA, tB, tT; uniform vec4 box, lens; uniform vec3 flat_, glow; uniform vec2 fade, tsize; uniform float rise, mixB, split, seam, have; uniform vec2 res;
vec3 neutral(vec3 c){ float x = min(c.r, min(c.g, c.b)), o = x < .08 ? x - 6.25 * x * x : .04; c -= o; float p = max(c.r, max(c.g, c.b)); if (p < .76) return c; float n = 1. - .0576 / (p + .24 - .76); c *= n / p; return mix(c, vec3(n), 1. - 1. / (.15 * (p - n) + 1.)); }
vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
vec3 lin(vec3 c){ return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 live(vec2 u){                                          // the traced picture may be coarser than the screen
  return texture(tT, u).rgb;
}
void main(){
  vec2 px = gl_FragCoord.xy, uv = (px - box.xy) / box.zw, t = vec2(uv.x, 1. - uv.y); vec3 c = flat_;
  if (split < 1. && have > 0.) {
    vec3 a = texture(tA, clamp(t, .0012, .9988)).rgb; if (mixB > 0.) a = mix(a, texture(tB, clamp(t, .0012, .9988)).rgb, mixB);
    vec2 e = min(uv, 1. - uv); float k = smoothstep(-fade.x, .0011, e.x) * smoothstep(-.001, fade.y, e.y)   /* sideways its last column goes on and fades out there: the light on the table reaches almost to the edge */ * (1. - smoothstep(rise - .012, rise + .03, uv.y));
    c = mix(flat_, a, k);
  }
  float s = split * res.x;
  if (px.x < s) c = srgb(neutral(live(px / res)));
  if (seam > 0.) c = mix(c, vec3(1., .82, .55), seam * smoothstep(1.6, .4, abs(px.x - s)));
  vec2 g = (px - lens.xy) / lens.z; float r = dot(g, g); c = lin(c); c += glow * (exp(-r * 26.) * .5 + .045 / (1. + r * 30.) * smoothstep(1.6, .1, r)); c = srgb(c);
  o = vec4(c + (hash(px) - .5) / 255., 1.);
}`;

/* ---- the film: four files a format, each fills in the gaps of the one before */
class Film {
  constructor(kind) { this.kind = kind; this.blob = new Map(); this.bmp = new Map(); this.busy = new Set(); this.hi = {}; this.done = 0; }
  async load(onPart) {
    for (let i = 0; i < 4; i++) {
      const r = await fetch(`../assets/raytrace/${this.kind}-${i}.bin`); if (!r.ok) throw new Error('the film did not load');
      const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
      for (const [f, o, l] of head) this.blob.set(f, new Blob([new Uint8Array(b, 4 + n + o, l)], { type: 'image/webp' }));
      this.done = i + 1; if (!i) await this.want(0, 1, true); onPart(i);
    }
  }
  static index(p) { const f = D.film; let a = 0, b = f.length - 1; if (p <= f[0]) return 0; while (b - a > 1) { const m = (a + b) >> 1; if (f[m] <= p) a = m; else b = m; } return p - f[a] < f[b] - p ? a : b; }
  near(i) { if (this.blob.has(i)) return i; for (let d = 1; d < 9; d++) { if (this.blob.has(i - d)) return i - d; if (this.blob.has(i + d)) return i + d; } return -1; }
  /** Keep the frames round i ready, more of them in the direction things are moving. */
  want(i, dir, wait) {
    const jobs = [], ahead = 7, behind = 3; const keep = new Set();
    for (let d = 0; d <= ahead; d++) for (const s of d ? [1, -1] : [1]) { if (s < 0 && d > behind) continue; const j = this.near(clamp(i + d * s * (dir < 0 ? -1 : 1), 0, D.film.length - 1)); if (j < 0 || keep.has(j)) continue; keep.add(j); if (!this.bmp.has(j) && !this.busy.has(j) && this.busy.size < 6) jobs.push(this.decode(j)); }
    for (const [j, b] of this.bmp) if (!keep.has(j) && this.bmp.size > 14) { b.close(); this.bmp.delete(j); }
    return wait ? Promise.all(jobs) : null;
  }
  async decode(j) { this.busy.add(j); try { const b = await createImageBitmap(this.blob.get(j), { colorSpaceConversion: 'none' }); this.bmp.set(j, b); } finally { this.busy.delete(j); } }
  best(i) { let b = -1, d = 1e9; for (const j of this.bmp.keys()) { const e = Math.abs(j - i); if (e < d) { d = e; b = j; } } return b; }
  still(p) { if (this.hi[p] !== undefined) return; this.hi[p] = null; fetch(`../assets/raytrace/${this.kind}-hi-${p}.webp`).then((r) => (r.ok ? r.blob() : null)).then((b) => b && createImageBitmap(b, { colorSpaceConversion: 'none' })).then((b) => { if (b) this.hi[p] = b; }).catch(() => {}); }
}

/* ---- words */
const SAY = ['A desk lamp', 'with the light in its foot', 'and only a mirror for a head.'];
const BILL = {
  shade: ['Shade', 'Spun aluminium, powder coated', 'Aluminium', '#d9402a'], mirror: ['Mirror', 'Silvered glass, RAY etched behind', 'Glass', '#b9bfc4'], ring: ['Ring', 'Brass, turned', 'Brass', '#c79a4b'], ball: ['Ball', 'Polished steel', 'Steel', '#c9ccce'],
  stem: ['Stem', 'Steel tube, satin', 'Steel', '#a9acab'], lens: ['Lens', 'Borosilicate glass', 'Glass', '#dfe8ea'], light: ['Light', 'One 9 watt LED on copper', 'LED, copper', '#f0b429'], battery: ['Battery', 'Four lithium-ion cells, 50 Wh', 'Lithium-ion', '#2f6f63'],
  base: ['Base', 'Cast aluminium, powder coated', 'Aluminium', '#d9402a'], foot: ['Foot', 'Cork, so it never scratches', 'Cork', '#b98a5a'],
};
const LEFT = ['mirror', 'ball', 'stem', 'lens'];
const COLORS = [['Signal red', '#d9402a'], ['Chalk', '#e9e6de'], ['Ink', '#1d1f24'], ['Fir', '#1f4a3a'], ['Ochre', '#d9952b'], ['Harbour', '#2f5f8f'], ['Rose', '#d98a94']];
const METALS = [['Steel', '#d4d5d2', [.36, 1]], ['Brass', '#dfbd7e', [.26, 1]], ['Copper', '#dd9c7e', [.26, 1]], ['Black', '#1b1b1d', [.45, 0]], ['White', '#ecebe6', [.45, 0]]];
const FINISH = [['Matte', [.8, 0]], ['Satin', [.42, 0]], ['Gloss', [.14, 0]], ['Metal', [.34, 1]]];

start(async () => {
  const { ui, stage: host, hint, sound, calm } = room(), done = warming(host); let first = true;
  history.scrollRestoration = 'manual'; scrollTo(0, 0);
  const st = new Stage({ dpr: 2, budget: 5, adaptive: false, touch: 'pan-y' });
  st.canvas.setAttribute('aria-label', 'A red desk lamp with its light in the foot and a mirror for a head. It is sketched, modelled, taken apart, finished and switched on as you scroll.'); st.canvas.setAttribute('role', 'img');
  const gl = context(st.canvas), film = new Program(gl, FILM), dummy = texture(gl, null, { w: 1, h: 1, data: new Uint8Array([236, 235, 230, 255]) });
  const paper = el('canvas', { className: 'rt-paper', ariaHidden: 'true' }); host.append(paper); const ctx = paper.getContext('2d');
  const track = el('div', { className: 'rt-track', ariaHidden: 'true' }); document.body.append(track);

  /* ---------------------------------------------------------------- the words on the stage */
  const sentence = el('p', { className: 'rt-say', ariaLabel: SAY.join(' ') }), says = SAY.map((t) => { const s = el('span', { ariaHidden: 'true' }); for (const c of t) s.append(el('i', { textContent: c })); sentence.append(s); return { t, e: s, n: t.length, shown: -1 }; });
  const caret = el('b', { className: 'rt-caret' }); sentence.append(caret);
  const tags = PARTS.map((p, i) => { const [name, long, short, c] = BILL[p.id]; const e = el('div', { className: 'rt-tag ' + (LEFT.includes(p.id) ? 'l' : 'r') }, el('strong', {}, el('i', { style: `--c:${c}` }), name, el('span', { className: 'g' }, `${Math.round(p.grams)} g`)), el('span', { className: 'long' }, long), el('span', { className: 'short' }, short)); return { e, p, i, y: 0, on: -1 }; });
  const kilos = (PARTS.reduce((a, p) => a + p.grams, 0) / 1000).toFixed(1);
  const spec = el('div', { className: 'rt-spec' }, el('h2', {}, 'Albedo'), el('p', {}, 'Albedo is the share of light a surface sends back. This lamp is built around one that returns nearly all of it.'), el('ul', {}, ...['53 cm tall', `${kilos} kg`, '9 watts', '5 hours on a charge'].map((t) => el('li', {}, t))));
  const cast = el('p', { className: 'rt-cast' }, 'The light goes up, meets the mirror and comes down on the table. RAY is etched in the glass.');
  const mine = el('p', { className: 'rt-seam a' }, 'Traced on your graphics card'), theirs = el('p', { className: 'rt-seam b' }, 'Rendered in Blender');
  const words = el('div', { className: 'rt-words' }, sentence, ...tags.map((t) => t.e), spec, cast, mine, theirs); host.append(words);

  /* ---------------------------------------------------------------- the rail: stages you can click */
  const bar = el('i'), rail = el('nav', { className: 'rt-rail', ariaLabel: 'Stages' }, el('div', { className: 'line' }, bar), ...STAGES.map((s, i) => el('button', { type: 'button', onclick: () => go(i) }, el('span', {}, s))));
  ui.append(rail); const stops = [...rail.querySelectorAll('button')];

  /* ---------------------------------------------------------------- the last stage: controls */
  const look = { shade: 0, base: 0, stem: 0, shadeF: 1, baseF: 1, k: 2700, room: 0, tilt: TILT, roll: 0 };
  const coarse = matchMedia('(pointer:coarse)').matches, narrow = matchMedia('(max-width:720px), (max-height:520px), (min-width:1000px) and (max-width:1219px) and (min-aspect-ratio:19/20)'); narrow.addEventListener('change', () => options()); let tab = 'shade'; const count = el('span', { className: 'rt-count' }, '0 samples'), tabs = {}, opts = el('div', { className: 'rt-opts' });
  const save = el('button', { type: 'button', className: 'btn quiet', onclick: () => { wantSave = true; } }, el('span', {}, 'Save'), el('span', { className: 'more' }, 'picture'));
  const tabRow = el('div', { className: 'rt-tabs', role: 'group', ariaLabel: 'What to change' }, ...[['shade', 'Shade'], ['stem', 'Stem'], ['base', 'Base'], ['light', 'Light']].map(([k, n]) => (tabs[k] = el('button', { type: 'button', className: 'chip', onclick: () => { tab = k; options(); } }, n))));
  const dock = el('div', { className: 'rt-dock' }, el('div', { className: 'rt-row' }, tabRow, el('div', { className: 'rt-out' }, count, save)), opts); ui.append(dock);
  const slide = (name, min, max, step, get, set, says_) => { const i = el('input', { type: 'range', min, max, step, value: get(), ariaLabel: name }), show = () => { i.style.setProperty('--p', `${((i.value - min) / (max - min)) * 100}%`); if (says_) i.setAttribute('aria-valuetext', says_(+i.value)); }; i.addEventListener('input', () => { set(+i.value); show(); changed(); }); show(); i.sync = () => { i.value = get(); show(); }; return el('label', { className: 'rt-slide' }, el('span', {}, name), i); };
  let dusk = 0; const see = () => { if (dusk === 0 && look.room < .4) dusk = .42; };          // a colour picked in the dark would not be seen: once, the room comes up a little
  function options() {
    for (const k in tabs) tabs[k].setAttribute('aria-pressed', k === tab);
    opts.replaceChildren(); opts.dataset.tab = tab;
    const dots = (list, key) => el('div', { className: 'rt-dots', role: 'group', ariaLabel: 'Colour' }, ...list.map(([n, c], i) => el('button', { type: 'button', className: 'dot', style: `--c:${c}`, title: n, ariaLabel: n, ariaPressed: String(look[key] === i), onclick: (e) => { look[key] = i; see(); for (const d of e.currentTarget.parentNode.children) d.setAttribute('aria-pressed', d === e.currentTarget); sound.tone({ f: 420 + i * 40, d: .12, g: .1, type: 'triangle' }); changed(); } })));
    if (tab === 'stem') opts.append(dots(METALS, 'stem'));
    else if (tab === 'light') opts.append(slide('Warmth', 2000, 6000, 50, () => look.k, (v) => { look.k = v; }, (v) => `${v} kelvin`), slide('Lean', 6, 32, .5, () => (look.tilt * 180) / Math.PI, (v) => { look.tilt = (v * Math.PI) / 180; }, (v) => `${v} degrees`), slide('Room', 0, 1, .01, () => look.room, (v) => { look.room = v; dusk = -1; }, (v) => `${Math.round(v * 100)} percent`));
    else if (narrow.matches) opts.append(dots(COLORS, tab), el('button', { type: 'button', className: 'chip rt-step', ariaLabel: `Finish: ${FINISH[look[tab + 'F']][0]}`, onclick: (e) => { const k = (look[tab + 'F'] + 1) % 4; look[tab + 'F'] = k; see(); e.currentTarget.textContent = FINISH[k][0]; e.currentTarget.setAttribute('aria-label', `Finish: ${FINISH[k][0]}`); changed(); } }, FINISH[look[tab + 'F']][0]));
    else opts.append(dots(COLORS, tab), el('div', { className: 'rt-fin', role: 'group', ariaLabel: 'Finish' }, ...FINISH.map(([n], i) => el('button', { type: 'button', className: 'chip', ariaPressed: String(look[tab + 'F'] === i), onclick: (e) => { look[tab + 'F'] = i; see(); for (const d of e.currentTarget.parentNode.children) d.setAttribute('aria-pressed', d === e.currentTarget); changed(); } }, n))));
  }

  /* ---------------------------------------------------------------- where the picture sits */
  let kind = 'land', box = { x: 0, y: 0, w: 1, h: 1 }, W = 1, H = 1, PR = 1, K = 1, drawn = '', tagsW = 0, ends = [1e9, 1e9]; const films = {}, at = [{}, {}, {}];
  const SMALL = () => clamp(W * .0235, 13.5, 15);   // the words on a phone held sideways
  const placed = () => {
    kind = W / H < .95 ? 'port' : 'land';
    if (kind === 'land') { const h = Math.min(H, W / 1.24); box = { w: h * 1.6, h, x: (W - h * 1.6) / 2, y: (H - h) / 2 };
      if (H < 520 && !CAP) { const l = (e) => e?.getBoundingClientRect().left || 1e9; ends = [l(rail.querySelector('span')) - 12, l(document.querySelector('.next')) - 14]; const wide = (i) => (at[i].w || 340) * SMALL() / (at[i].size || 34); box.x -= clamp(box.x + Math.max(box.w * .545 + 20 + wide(1) - ends[1], box.w * .567 + 14 + wide(2) - ends[0]), 0, 60); }   /* a phone held sideways: the lamp steps aside until the words beside it end before the rail and before the next link */
    }
    else if (W <= 720 && !CAP) { /* a phone: the lamp in pieces is the tallest of all the pictures (from 4.5 % to 83 % of the height), and it has to stand between the rail and the name of the room */
      const a = 113, b = H - 206, h = Math.min(W / .6, (b - a) / .785), w = h * .6; box = { w, h, x: (W - w) / 2, y: (a + b) / 2 - h * .4375 };
    } else { const top = Math.min(92, H * .109), h = Math.min(W / .6, H * .9), w = h * .6; box = { w, h, x: (W - w) / 2, y: top + Math.max(0, (H - 200 - top - h) / 2) }; }
    K = clamp(box.h / 900, .62, 1.5);
  };
  st.onResize((w, h, pr) => { W = w; H = h; PR = pr; words.classList.toggle('low', h <= 720); words.classList.toggle('lower', h <= 620); paper.width = Math.round(w * pr); paper.height = Math.round(h * pr); placed(); track.style.height = `calc(${way()}px + 100vh)`; drawn = ''; tagsW = 0; measure(); getFilm(); });
  /** How far the page scrolls, whether a phone shows its address bar or not. */
  function way() { return LAST * Math.max(700, H * 1.02); }
  function getFilm() { if (films[kind]) return films[kind]; const f = (films[kind] = new Film(kind)); f.load(() => { drawn = ''; bar.parentNode.style.setProperty('--got', f.done / 4); }).then(() => { }).catch((e) => console.warn(e.message)); return f; }

  /* ---------------------------------------------------------------- scrolling: the page is long, the lamp is heavy */
  const rest = .15, calmStep = (s) => { const i = Math.min(LAST - 1, Math.floor(s)), t = clamp((s - i - rest) / (1 - 2 * rest)); return i + t * t * (3 - 2 * t); };
  const back = (p) => { const i = Math.min(LAST - 1, Math.floor(p)), g = clamp(p - i); let a = 0, b = 1; for (let k = 0; k < 18; k++) { const m = (a + b) / 2; if (m * m * (3 - 2 * m) < g) a = m; else b = m; } return g <= 0 ? i : g >= 1 ? i + 1 : i + rest + a * (1 - 2 * rest); };
  let user = params.has('p'), goal = +params.get('p') || 0, p = goal, vel = 0, shown = 0, moving = 0, last = -1;
  const scrollFor = (s) => (s / LAST) * way();
  const take = () => { if (user) return; user = true; goal = p; scrollTo(0, scrollFor(back(p))); };
  addEventListener('wheel', take, { passive: true, capture: true }); addEventListener('touchstart', take, { passive: true, capture: true });
  addEventListener('scroll', () => { if (user) goal = calmStep((scrollY / way()) * LAST); }, { passive: true });
  function go(i) { take(); i = clamp(i, 0, LAST); scrollTo(0, scrollFor(i)); goal = i; }
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input,textarea,select') || e.metaKey || e.ctrlKey || e.altKey) return;
    const d = { ArrowDown: 1, ArrowRight: 1, PageDown: 1, ArrowUp: -1, ArrowLeft: -1, PageUp: -1 }[e.key] ?? (e.key === ' ' && !e.target.closest?.('button,a') ? (e.shiftKey ? -1 : 1) : 0);
    if (d) { e.preventDefault(); take(); go(Math.round(goal) + d); } else if (e.key === 'Home') { e.preventDefault(); go(0); } else if (e.key === 'End') { e.preventDefault(); go(LAST); }
  });
  if (user) requestAnimationFrame(() => scrollTo(0, scrollFor(back(goal))));
  let before = 0; st.onResize((w, h) => { if (user && before) scrollTo(0, scrollFor(back(goal))); before = h; });   // a turned phone: the same place of the story
  // while nobody scrolls, the page tells the story by itself
  const REEL = CAP ? [[0, 0], [1.45, 0], [2.4, 1], [2.55, 1], [3.1, 2], [3.2, 2], [3.75, 3], [3.85, 3], [4.65, 4], [4.7, 4], [5.55, 5], [5.7, 5], [6.55, 6], [60, 6]]
    : [[0, 0], [3.4, 0], [5.4, 1], [7, 1], [8.6, 2], [9.4, 2], [10.8, 3], [11.6, 3], [13.2, 4], [16.2, 4], [18.6, 5], [21.6, 5], [23.8, 6], [27, 6], [29, 7], [1e9, 7]];
  const reel = (t) => { let i = 0; while (i < REEL.length - 2 && t > REEL[i + 1][0]) i++; const [a, x] = REEL[i], [b, y] = REEL[i + 1], k = inv(a, b, t); return x + (y - x) * (k * k * (3 - 2 * k)); };

  /* ---------------------------------------------------------------- the words, placed */
  function measure() {
    if (!sentence.isConnected) return;
    const phone = kind === 'port', half = W <= 540 && H < 480, size = half ? 20 : phone ? clamp(W * .066, 22, 46) : clamp(Math.min(W * .046, H * .078), 34, 84); sentence.style.fontSize = size + 'px';
    const lh = size * 1.16, w = says.map((s) => s.e.offsetWidth), wide = Math.max(...w), x0 = (W - wide) / 2, y0 = half ? 114 : H * (phone ? .36 : .40) - lh * 1.5;   // half a phone: right under the rail
    says.forEach((s, i) => { at[i] = { x: x0, y: y0 + i * lh, w: w[i], size, lh }; });
    tagsW = 1; if (kind === 'land' && H < 520) placed();   // where the lamp stands depends on how wide the words are
    above();
  }
  function at_(q) { return document.querySelector(q)?.getBoundingClientRect() || { left: 1e9, right: -1e9, top: 1e9, bottom: -1e9 }; }
  /** The words beside the lamp end above the name of the room, however low the window is: they move up, and if that is not enough the paragraph goes. */
  function above() {
    words.classList.remove('short'); spec.style.top = cast.style.top = ''; if (CAP || (kind === 'port' && W <= 720)) return;   // an upright phone has rules of its own
    const from = H < 520 ? 46 : 72, end = at_('.label').top - 14; if (spec.offsetHeight > end - from) words.classList.add('short');
    for (const e of [spec, cast]) { const h = e.offsetHeight; if (e.offsetTop + h > end) e.style.top = Math.max(from, end - h) + 'px'; }
  }
  document.fonts?.ready.then(() => { measure(); drawn = ''; });
  const view = new View(), cam = {}, tmp = [0, 0, 0];
  const NOTE = () => { // where each piece of the sentence goes once there is a drawing to point at
    const low = kind === 'land' && H < 520 && !CAP, s = kind === 'port' ? clamp(15 / at[0].size, .3, .8) : clamp((low ? SMALL() : 14 + 6 * K) / at[0].size, .25, .7), o = [];
    view.at(0, 0, D.led[2]); o[1] = { x: view.x + (kind === 'port' ? 6 : 168) * K, y: kind === 'port' ? Math.min(view.y + 96 * K, W <= 720 ? H - 230 : 1e9) : view.y + 40 * K, s, ax: view.x + 12 * K, ay: view.y + 4 * K, dx: -8, dy: 8 };
    const h = at3(HEAD, L.shade_r * .62, 0, .003); view.at(...h); o[2] = { x: view.x + (kind === 'port' ? -60 : 128) * K, y: view.y - (kind === 'port' ? 84 : -8) * K, s, ax: view.x, ay: view.y, dx: kind === 'port' ? 40 : -8, dy: 22, low: kind !== 'port' };
    if (kind === 'port') { o[0] = { x: 16, y: o[1].y, s, none: 1 }; o[1].x = 16 + (at[0].w + at[0].size * .27) * s; return o; }
    if (low) { o[1].x = Math.min(o[1].x, ends[1] - at[1].w * s); o[2].x = Math.min(o[2].x, ends[0] - at[2].w * s); }
    view.at(L.stem_x, 0, .27); o[0] = { x: view.x - at[0].w * s - 24 * K, y: view.y - 100 * K, s: s, ax: view.x - 8 * K, ay: view.y, dx: 0, dy: 0, none: 1 };
    return o;
  };
  let typed = -1;
  function speak(t) {
    // typing
    const all = SAY.join('').length, rate = CAP ? 48 : 26, want = p > .02 || user ? all : clamp(Math.floor((t - (CAP ? .1 : .5)) * rate), 0, all);
    if (want !== typed) { let n = want; for (const s of says) { const k = clamp(n, 0, s.n); if (k !== s.shown) { for (let i = 0; i < s.n; i++) s.e.children[i].classList.toggle('on', i < k); s.shown = k; } n -= s.n; } if (typed >= 0 && want > typed) sound.noise({ f: 2600 + Math.random() * 900, d: .03, g: .07, q: 2 }); typed = want; }
    let n = typed, li = 0; while (li < 2 && n > says[li].n) n -= says[li++].n; if (n === says[li].n && li < 2 && typed < all) { /* wait at the end of the line */ }
    const k = smooth(.04, .42, p), away = 1 - smooth(1.12, 1.45, p); words.style.setProperty('--say', away.toFixed(3)); sentence.hidden = away <= 0; if (away <= 0) return;
    const to = k > 0 ? NOTE() : null;
    says.forEach((s, i) => { const a = at[i], e = clamp((k - i * .06) / .88), q = e * e * (3 - 2 * e), b = to?.[i]; const x = b ? lerp(a.x, b.x, q) : a.x, y = b ? lerp(a.y, b.y, q) + Math.sin(q * Math.PI) * -18 : a.y, z = b ? lerp(1, b.s, q) : 1; s.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${z.toFixed(4)})`; });
    const c = says[li].e.children[Math.max(0, n - 1)], a = at[li]; caret.style.opacity = k > 0 ? 0 : typed < all ? 1 : (Math.floor(t * 1.7) % 2); caret.style.transform = `translate(${(a.x + (n > 0 ? c.offsetLeft + c.offsetWidth : 0) + a.size * .05).toFixed(1)}px,${(a.y + a.size * .13).toFixed(1)}px)`; caret.style.height = a.size * .92 + 'px'; caret.style.width = Math.max(2, a.size * .045) + 'px';
    if (k > .8 && away > 0) { const g = (k - .8) / .2 * away; ctx.save(); ctx.strokeStyle = '#2a2826'; ctx.globalAlpha = .7 * g; ctx.lineWidth = 1; to.forEach((b, i) => { if (b.none) return; const w = at[i].w * b.s, h = at[i].size * b.s; const x = i === 1 ? b.x + b.dx : b.x + b.dx, y = b.y + (i === 1 || b.low ? h * .62 : h * 1.3); ctx.beginPath(); if (i === 1 && kind === 'port') { ctx.moveTo(b.x + w * .3, b.y - 2); } else ctx.moveTo(x, y); ctx.lineTo(b.ax, b.ay); ctx.stroke(); }); ctx.restore(); }
  }

  const PIN = { shade: (z) => at3(HEAD, L.shade_r * .72, -.05, .003), mirror: () => at3(HEAD, -L.shade_r * .1, -L.mirror_r * .9, -.002), ring: () => [L.stem_x + .012, 0, L.ball_z + .003], ball: () => [L.stem_x - .011, 0, L.ball_z], stem: () => [L.stem_x - .004, 0, .26], lens: () => [.022, 0, ZT - .002], light: () => [.021, 0, Z0 + .014], battery: () => [-.052, -.03, Z0 + .0135], base: () => [L.base_r * .92, 0, Z0 + .014], foot: () => [-L.foot_r * .9, 0, .001] };
  const pins = PARTS.map((q) => PIN[q.id]());
  function label(pv) {
    const phone = kind === 'port' && W <= 720, up = kind === 'port' && !phone, low = !phone && H < 520, edge = phone ? 14 : 0, gap = phone ? 47 : low ? 25 : up ? 52 : 62 * Math.max(.86, K), mid = view.at(0, 0, .3).x, reach = phone ? 0 : low ? 104 : up ? Math.min(196 * K, mid - 166) : 196 * K;   // low: a phone held sideways; up: a tablet held upright
    const name = at_('.label'), next = at_('.next'), menu = at_('.top .tools'), logo = at_('.logo'), wide = low ? 118 : up ? 122 : 218, below = low ? 13 : 38, last = phone ? H - 214 : up ? H - 130 : H - 70;   // wide: the longest line of a name; below: how far a name reaches under its middle
    for (const side of ['l', 'r']) {
      const list = tags.filter((t) => t.e.classList.contains(side)), left = side === 'l', to = mid + (left ? (low ? -74 : -reach) - wide : reach + wide);
      const foot = phone ? last : left ? (to < name.right + 12 ? Math.min(last, name.top - below) : last) : to > next.left - 12 ? Math.min(last, next.top - below) : last, top = phone ? -1e9 : left ? (to < logo.right + 12 ? logo.bottom + 18 : 22) : to > menu.left - 12 ? menu.bottom + 18 : 22, step = phone ? gap : Math.min(gap, (foot - top) / Math.max(1, list.length - 1));   // between the logo or the menu and the words in the lower corners
      for (const t of list) { const q = pins[t.i]; view.at(q[0], q[1], q[2] + t.p.dz * explode(pv, t.i)); t.ax = view.x; t.ay = view.y; t.want = view.y; }
      list.sort((a, b) => a.want - b.want); let y = top - step; for (const t of list) { t.want = Math.max(t.want, y + step); y = t.want; }
      const lim = foot; let over = list.length ? list[list.length - 1].want - lim : 0; if (over > 0) for (let i = list.length - 1; i >= 0 && over > 0; i--) { list[i].want = Math.min(list[i].want, lim - (list.length - 1 - i) * step); }
    }
    for (const t of tags) {
      const s = clamp((p - 3.52 - t.i * .035) / .16) * (1 - clamp((p - 4.60 - (tags.length - t.i) * .006) / .06)), a = arrive(p, t.i);
      if (s !== t.on) { t.e.style.opacity = s; t.e.style.visibility = s > 0 ? 'visible' : 'hidden'; t.on = s; }
      t.e.style.setProperty('--f', a.toFixed(2)); if (s <= 0) continue;
      const l = t.e.classList.contains('l'), x = phone ? (l ? edge : W - edge) : mid + (l ? (low ? -74 : -reach) : reach); t.e.style.transform = `translate(${x.toFixed(1)}px,${t.want.toFixed(1)}px)`;
      // leader: along from the name, then to the part
      const x0 = phone ? (l ? edge + (t.w ||= t.e.firstChild.offsetWidth) + 5 : W - edge - (t.w ||= t.e.firstChild.offsetWidth) - 5) : x + (l ? 12 : -12), x1 = phone ? x0 + (l ? 5 : -5) : x + (l ? 40 : -40) * K, yy = t.want, len = clamp(s * 1.6), dx = t.ax - x1, dy = t.ay - yy;
      ctx.globalAlpha = Math.min(1, s * 1.4) * .75; ctx.strokeStyle = '#2a2826'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0, yy); ctx.lineTo(x1, yy); ctx.lineTo(x1 + dx * len, yy + dy * len); ctx.stroke();
      if (len === 1) { ctx.globalAlpha = s; ctx.fillStyle = '#2a2826'; ctx.beginPath(); ctx.arc(t.ax, t.ay, 2.6, 0, 7); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
  }

  /* ---------------------------------------------------------------- the traced picture */
  let tracer = null, tk = 1, spp = 1, most = 6, beat = 17, ms = 14, wipe = 0, wantSave = false, hold = 0; const eye = { az: 0, el: 0, d: 1, taz: 0, tel: 0, on: false }, tview = new View(), tcam = {}, film6 = {};
  function changed() {
    if (!tracer) return; const q = tracer.look;
    q.shade = COLORS[look.shade][1]; q.base = COLORS[look.base][1]; q.stem = METALS[look.stem][1]; q.stemF = METALS[look.stem][2]; q.shadeF = FINISH[look.shadeF][1]; q.baseF = FINISH[look.baseF][1]; q.k = look.k; q.day = look.room; q.tilt = look.tilt; q.roll = look.roll; tracer.reset();
  }
  const polar = (c) => { const x = c.px - c.tx, y = c.py - c.ty, z = c.pz - c.tz, r = Math.hypot(x, y); return { az: Math.atan2(x, -y), el: Math.atan2(z, r), d: Math.hypot(r, z) }; };
  function trace(dt) {
    if (!tracer) return;
    const e = smooth(6.05, 6.5, p); path(kind, 6, film6); const b = polar(film6);
    if (!eye.on) Object.assign(eye, { az: 0, el: 0, taz: 0, tel: 0, on: true });
    const was = eye.az + eye.el; eye.az = damp(eye.az, eye.taz, 9, dt); eye.el = damp(eye.el, eye.tel, 9, dt); if (Math.abs(eye.az - eye.taz) + Math.abs(eye.el - eye.tel) < 2e-4) { eye.az = eye.taz; eye.el = eye.tel; }
    const az = b.az + eye.az * e, elv = clamp(b.el + eye.el * e, .03, 1.45); tcam.tx = film6.tx; tcam.ty = film6.ty; tcam.tz = film6.tz; tcam.px = film6.tx + b.d * Math.cos(elv) * Math.sin(az); tcam.py = film6.ty - b.d * Math.cos(elv) * Math.cos(az); tcam.pz = film6.tz + b.d * Math.sin(elv);
    const away = smooth(6.5, 7, p), size = kind === 'port' ? 1 - .2 * away : 1 - .09 * away, drop = kind === 'port' ? (232 + (H - 210 - 232 - box.h * .62) * .5 - box.y - box.h * .02) * away : 14 * K * away, B = { x: box.x + box.w * (1 - size) / 2, y: box.y + drop, w: box.w * size, h: box.h * size }, key = `${az.toFixed(5)},${elv.toFixed(5)},${away.toFixed(4)},${W},${H}`; tview.set(tcam, B);
    if (key !== tracer.key) { tracer.key = key; tracer.reset(); }
    const w = Math.max(2, Math.round(W * PR * tk)), h = Math.max(2, Math.round(H * PR * tk)); tracer.size(w, h);
    if (tracer.n < 3000) tracer.step(tview, w / W, H * (h / H) / (w / W), spp);
    void was;
  }

  /* ---------------------------------------------------------------- hands on the lamp */
  let grab = null;
  const hitHead = (x, y) => { const v = tview, q = [(x - v.cx) / v.k, -(y - v.cy) / v.k], d = [0, 1, 2].map((i) => v.f[i] + v.r[i] * q[0] + v.u[i] * q[1]), h = head(look.tilt, look.roll), t = ((h.c[0] - v.pos[0]) * h.n[0] + (h.c[1] - v.pos[1]) * h.n[1] + (h.c[2] - v.pos[2]) * h.n[2]) / (d[0] * h.n[0] + d[1] * h.n[1] + d[2] * h.n[2]); if (!(t > 0)) return false; const m = [0, 1, 2].map((i) => v.pos[i] + d[i] * t - h.c[i]); if (Math.hypot(...m) < L.shade_r * 1.25) return true; v.at(...h.c); return Math.hypot(v.x - x, (v.y - y) * 1.6) < 60 * K; };

  /* ---------------------------------------------------------------- every frame */
  let filmTex = null, filmI = -1, hiTex = null, hiP = 0, hiMix = 0, bgWas = '', inkWas = '', lampWas = 0, seat = 0; const scratch = sound.bed({ f: 3200, q: .7 });
  const flat3 = [0, 0, 0]; let seen = -1, told = '';
  options(); measure();
  st.run((dt, t) => {
    if (dt < .12) ms += (dt * 1000 - ms) * .08; if (t > 1.5) beat = Math.max(4, Math.min(beat, ms));
    /* where are we */
    const was = p;
    if (!user) { if (!(calm() && !CAP)) p = goal = reel(t); vel = (p - was) / dt; }
    else { const w = calm() ? 14 : 6.4, a = w * w * (goal - p) - 2 * w * vel; vel += a * dt; const top = 1.15 + Math.abs(goal - p) * .85; vel = clamp(vel, -top, top); p += vel * dt; if (Math.abs(goal - p) < 6e-4 && Math.abs(vel) < 4e-3) { p = goal; vel = 0; } p = clamp(p, 0, LAST); }
    moving = damp(moving, Math.abs(vel), 10, dt);
    const f = getFilm();

    /* the film */
    const i = Film.index(p), dir = vel < 0 ? -1 : 1; if (f.done) f.want(i, dir);
    const b = f.done && p > 1.9 ? f.best(i) : -1;
    if (b >= 0 && (b !== filmI || filmTex?.kind !== kind)) { const m = f.bmp.get(b); if (filmTex && filmTex.kind === kind) filmTex.update(m); else { filmTex = texture(gl, m, {}); filmTex.kind = kind; } filmI = b; }
    // the camera of the lines and labels, and the light in the room, are those of the picture that is on the screen, even when the next one is late
    const pv = p > 2.05 && p < 6 && b >= 0 ? D.film[b] : p;

    /* light in the room, colour of the page */
    const goalWipe = p > 6 && tracer?.ready() ? smooth(6.12, 6.62, p) : 0; wipe = CAP ? goalWipe : wipe + clamp(goalWipe - wipe, -dt * 3, dt * 1.3); const live = wipe, d = live > .5 ? 1 - look.room : darkAt(pv), far = tone(FAR[0].map((a, i) => a * (1 - d) + FAR[1][i] * d)); flat3[0] = far[0]; flat3[1] = far[1]; flat3[2] = far[2];
    const css = `rgb(${far.map((q) => Math.round(q * 255)).join(' ')})`; if (css !== bgWas) { document.documentElement.style.setProperty('--bg', css); document.body.style.setProperty('--bg', css); bgWas = css; }
    const ink = far[0] < .46 ? 'light' : 'dark'; if (ink !== inkWas) { document.body.dataset.ink = ink; inkWas = ink; }

    path(kind, pv, cam); if (p < 2) { const e = 1 - smooth(1.15, 1.95, p), z = 1 + (kind === 'port' ? .44 : .1) * e; if (kind === 'port') { cam.tx += .135 * e; cam.px += .135 * e; cam.tz -= .01 * e; } cam.px = cam.tx + (cam.px - cam.tx) * z; cam.py = cam.ty + (cam.py - cam.ty) * z; cam.pz = cam.tz + (cam.pz - cam.tz) * z; } const v = view.set(cam, box);
    const near = Math.round(p); if (near >= 3 && near <= 6 && Math.abs(p - near) < .3 && f.done > 1 && !CAP) f.still(near);
    const atRest = near >= 3 && near <= 6 && Math.abs(p - near) < 4e-4 && f.hi[near]; if (atRest && hiP !== kind + near) { hiTex = texture(gl, f.hi[near], {}); hiP = kind + near; hiMix = 0; } hiMix = atRest && hiP === kind + near ? Math.min(1, hiMix + dt * 3.5) : 0;

    /* the lamp you can change: compile early, start just before it is needed */
    if (!tracer && ((p > 3.2 && moving < .02 && f.done === 4) || p > 5.6) && !CAP || (!tracer && CAP && p > 6.05)) { tracer = Tracer.begin(gl, FAR[0], FAR[1]); changed(); }
    const ready = tracer?.ready(); const q = st.pointer; if (params.has('debug')) { window.__look = look; window.__changed = changed; window.__rt = { p, tracer, ready, tk, spp, ms, filmI, b }; if (tracer && !tracer.t0) tracer.t0 = performance.now(); if (ready && !tracer.t1) { tracer.t1 = performance.now(); console.warn('tracer ready after', Math.round(tracer.t1 - tracer.t0), 'ms'); } }
    if (ready && p > 5.92) {
      if (dusk > 0) { look.room = damp(look.room, dusk, 4.5, dt); if (dusk - look.room < .004) { look.room = dusk; dusk = -1; } for (const s of opts.querySelectorAll('input')) s.sync?.(); changed(); }
      if (p > 6.6 && !q.auto) {
        if (q.pressed) grab = hitHead(q.x, q.y) && q.type === 'mouse' ? 'head' : 'orbit';
        if (q.down && grab === 'orbit') { eye.taz -= q.dx * .0062; if (q.type === 'mouse') eye.tel = clamp(eye.tel + q.dy * .0042, -.6, 1.1); }
        if (q.down && grab === 'head' && (q.dx || q.dy)) { look.tilt = clamp(look.tilt - q.dy * .0032, .08, .62); look.roll = clamp(look.roll + q.dx * .0026 * Math.cos(eye.az), -.42, .42); for (const s of opts.querySelectorAll('input')) s.sync?.(); changed(); }
        if (!q.down) grab = null;
        st.canvas.style.cursor = q.type === 'mouse' ? (grab === 'head' || (!grab && hitHead(q.x, q.y)) ? 'ns-resize' : grab ? 'grabbing' : 'grab') : '';
      } else st.canvas.style.cursor = '';
      // keep the machine comfortable: fewer pixels when it is slow, more rays when it is not
      if (hold > 0) hold--; else if (ms > Math.max(beat * 1.45, 21)) { if (spp > 1) most = --spp; else if (tk > .4) tk = Math.max(.4, tk * Math.max(.6, Math.sqrt(beat * 1.3 / ms))); hold = 30; ms = beat; } else if (ms < beat * 1.12 && spp < most && tracer.n > 24 && tracer.n < 1500) { spp++; hold = 40; }
      trace(dt);
    } else if (ready && tracer.n && p < 5.7) { tracer.reset(); eye.on = false; }

    /* the ground: film, wipe, trace */
    const cover = W > box.w + 1 ? .16 : 0, coverY = H > box.h + 1 ? .10 : 0, rise = p < 3 ? lerp(-.05, 1.08, smooth(2.12, 2.92, p)) : 2;
    const lz = p < 6 ? litAt(pv) : 1, lv = live > 0 && ready ? tview : v; lv.at(0, 0, ZT - .002); const gx = lv.x * PR, gy = (H - lv.y) * PR, glow = .85 * lz * (p > 6.5 ? 1 : 1);
    pass(gl, film, { tA: filmTex || dummy, tB: hiTex || dummy, tT: ready && tracer.pp ? tracer.tex : dummy, box: [box.x * PR, (H - box.y - box.h) * PR, box.w * PR, box.h * PR], flat_: flat3, glow: [glow, glow * .62, glow * .3], lens: [gx, gy, box.h * .16 * PR, 0], fade: [Math.max(.0011, cover), Math.max(.0011, coverY)], rise, mixB: hiMix * hiMix * (3 - 2 * hiMix), split: ready ? live : 0, seam: ready ? Math.sin(clamp(live) * Math.PI) ** .5 * .8 : 0, have: b >= 0 || filmI >= 0 ? (p > 2.02 ? 1 : 0) : 0, res: [st.canvas.width, st.canvas.height] });
    if (wantSave) { wantSave = false; st.canvas.toBlob((bl) => saveFile(bl, 'albedo.png')); }

    /* the paper: only when something on it changed */
    const key = p < 4.75 ? `${p.toFixed(4)},${b},${W},${H},${p < .5 ? typed + ',' + (Math.floor(t * 1.7) % 2) : ''},${tagsW}` : 'none';
    if (key !== drawn) {
      drawn = key; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, paper.width, paper.height); ctx.setTransform(PR, 0, 0, PR, 0, 0);
      if (p < 1.75) pencil(ctx, v, p, K, 1 - smooth(1.18, 1.72, p), kind === 'port' ? .082 : 0, kind === 'port' && box.h < 390);
      if (p > 1.1 && p < 3) wire(ctx, v, lerp(-.02, TOP + .02, smooth(2.12, 2.92, p)) - .03, lerp(-.01, TOP + .03, smooth(1.15, 1.9, p)), 1, K);
      if (p > 3.5) label(pv); else if (seen !== 0) for (const g of tags) if (g.on !== 0) { g.on = 0; g.e.style.opacity = 0; g.e.style.visibility = 'hidden'; }
    }
    if (p >= 4.75) for (const g of tags) if (g.on > 0) { g.on = 0; g.e.style.opacity = 0; g.e.style.visibility = 'hidden'; }
    if (p < 1.6) speak(t); else if (!sentence.hidden) sentence.hidden = true;

    /* words that come and go with the stages */
    const show = (e, o) => { const s = o.toFixed(3); if (e.__o !== s) { e.style.opacity = s; e.style.visibility = o > .01 ? 'visible' : 'hidden'; e.__o = s; } };
    show(spec, smooth(4.86, 5, p) * (1 - smooth(5.12, 5.26, p))); show(cast, smooth(5.72, 5.94, p) * (1 - smooth(6.06, 6.16, p)));
    const sm = Math.sin(clamp(live) * Math.PI) ** .6; show(mine, ready ? sm : 0); show(theirs, ready ? sm : 0); if (sm > .01) { const x = live * W; mine.style.transform = `translateX(${(x - W).toFixed(1)}px)`; theirs.style.transform = `translateX(${x.toFixed(1)}px)`; }
    const own = p > 6.6 && ready; if (dock.dataset.on !== String(own)) { dock.dataset.on = own; dock.inert = !own; rail.dataset.last = own; }
    const tip = own ? (coarse ? 'Drag to walk round it.' : 'Drag it round. Drag the head to aim.') : p > 6.4 && !ready ? (tracer?.bad ? 'This browser could not start the live lamp.' : 'Getting your graphics card ready.') : p > 6.9 ? '' : 'Scroll to build it.'; if (tip !== told) { told = tip; hint(tip); }
    if (own && t - shown > .12) { shown = t; count.textContent = `${Math.min(tracer.n, 3000).toLocaleString('en')} samples`; }
    const s = Math.round(p); if (s !== last) { last = s; stops.forEach((e, j) => { if (j === s) e.setAttribute('aria-current', 'step'); else e.removeAttribute('aria-current'); }); }
    const way1 = Math.max(.004, p / LAST).toFixed(4); bar.style.transform = `scaleY(${way1})`; rail.style.setProperty('--at', way1);      // never quite nothing: a line that is drawn for the first time in the middle of the way holds Chrome up

    /* sound */
    scratch.level(p > .16 && p < 1 && Math.abs(vel) > .05 ? .035 * clamp(Math.abs(vel)) : 0);
    const on = p < 6 ? (litAt(p) > .3 ? 1 : 0) : 1; if (on !== lampWas) { lampWas = on; if (t > 1) { sound.noise({ f: 1800, d: .04, g: .22, q: 1.4 }); sound.tone({ f: on ? 132 : 98, to: on ? 128 : 60, d: .5, g: .1, type: 'sine', wet: .3 }); } }
    const joined = PARTS.filter((x, j) => p > 4.6 && explode(p, j) < .02).length; if (joined > seat && p > 4.6 && t > 1) sound.tone({ f: 300 + joined * 34, d: .07, g: .12, type: 'triangle', lp: 1800 }); seat = joined;
    seen = p > 3.5 ? 1 : 0; if (first) { first = false; done(); }
    if (!window.__ready && f.done && (document.fonts?.status !== 'loading')) window.__ready = true;
  });
  if (CAP) window.__goto = (x) => { user = true; goal = p = x; vel = 0; drawn = ''; };
});
