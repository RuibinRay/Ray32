/*
 * The stationery: sheets that are printed, typed on, stamped and drawn on. Each is a canvas that only holds the ink; the paper
 * itself, its shadow and its fire belong to desk.js. Every letter keeps its own small fault, as the type bars of a real machine do.
 */
const TYPE = "'Courier Prime', 'Courier New', monospace", PRINT = "'Schibsted Grotesk', Arial, sans-serif";
export const INK = '#23211d', FACT = '#27477d', GUESS = '#b02a1c', FORM = '#5a5344';
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/**
 * Break text into lines of `cols` letters; the last line leaves `room` letters free at its end. It takes as few lines as it can, and
 * of all the ways to do that the calmest one: sentences keep to their own lines, a number stays with its unit, no word is left alone.
 */
export function wrap(text, cols, room = 0) {
  const W = text.split(' '), N = W.length, end = (i) => /[.?]$/.test(W[i]), long = [0]; for (let i = 0; i < N; i++) long.push(long[i] + W[i].length + 1);
  const len = (a, b) => long[b] - long[a] - 1, best = [[0, 0, 0]];                                 // per word: lines used, cost, where its line began
  const cost = (a, b) => { const l = len(a, b); if (b === N) return Math.max(0, 0.34 - l / cols) * 3; const gap = (cols - l) / cols; return (end(b - 1) ? 0.12 : 1) * gap * gap + Math.max(0, 0.4 - l / cols) * 3 + (/^\d+(\.\d+)?$/.test(W[b - 1]) || (/^\d/.test(W[b]) && /^[A-Z]|OS$/.test(W[b - 1])) ? 0.8 : 0) + (b - a > 1 && end(b - 2) ? 0.3 : 0); };
  for (let b = 1; b <= N; b++) { let top = null; for (let a = b - 1; a >= 0; a--) { const fits = len(a, b) + (b === N ? room : 0) <= cols; if (!fits && a < b - 1) break; const n = best[a][0] + 1, c = best[a][1] + cost(a, b); if (!top || n < top[0] || (n === top[0] && c < top[1])) top = [n, c, a]; } best.push(top); }
  const lines = []; for (let b = N; b > 0; b = best[b][2]) lines.unshift(W.slice(best[b][2], b).join(' ')); return lines;
}

export class Sheet {
  /** w, h in CSS pixels, q canvas pixels per CSS pixel, fs size of the typed letters. */
  constructor({ w, h, q, fs, field = 5.9, title = '', page = '', pad = 0.06, top = 0 }) {
    this.canvas = document.createElement('canvas'); this.canvas.width = Math.round(w * q); this.canvas.height = Math.round(h * q); this.g = this.canvas.getContext('2d'); this.g.scale(q, q);
    Object.assign(this, { w, h, q, fs, cw: fs * 0.6, lh: fs * 1.34, pad: w * pad, field: fs * field, queue: [], done: [], words: [], dirty: null, title, page, y: 0 }); this.cols = Math.floor((w - 2 * this.pad - this.field) / this.cw); if (title) this.head(top); else this.y = this.pad + top;
  }
  mark(x, y, w, h) { const d = this.dirty; if (!d) this.dirty = [x, y, x + w, y + h]; else { d[0] = Math.min(d[0], x); d[1] = Math.min(d[1], y); d[2] = Math.max(d[2], x + w); d[3] = Math.max(d[3], y + h); } }
  all() { this.dirty = [0, 0, this.w, this.h]; }
  head(top) {
    const g = this.g, s = Math.max(17, this.fs * 1.36), y = this.pad * 0.92 + top + s; g.fillStyle = INK; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.font = `700 ${s}px ${PRINT}`; if ('letterSpacing' in g) g.letterSpacing = '-0.015em'; g.fillText(this.title, this.pad, y);
    if ('letterSpacing' in g) g.letterSpacing = '0px'; g.font = `500 ${this.fs * 0.82}px ${PRINT}`; g.textAlign = 'right'; g.fillStyle = FORM; g.fillText(this.page, this.w - this.pad, y); g.textAlign = 'left'; g.fillStyle = INK; g.fillRect(this.pad, y + s * 0.52, this.w - 2 * this.pad, 1.6); this.y = y + s * 0.52 + 1.6; this.all();
  }
  height(text, kind = 'fact') { return wrap(text, this.cols, kind ? 7 : 0).length * this.lh + this.fs * 0.62; }
  get left() { return this.h - this.pad * 0.8 - this.y; }
  /** Queue one entry: the printed name of the field, the typed sentence, and its stamp. */
  add(field, text, kind, { typed = false } = {}) {
    const g = this.g, gap = this.fs * 0.31, base = this.y + gap + this.lh * 0.76, lines = wrap(text, this.cols, kind ? 7 : 0), chars = []; let k = 0;
    if (this.done.length + this.queue.length) { g.fillStyle = 'rgba(70,58,36,.24)'; g.fillRect(this.pad, this.y, this.w - 2 * this.pad, 0.8); this.mark(0, this.y - 1, this.w, 3); }
    const fx = this.pad, x0 = this.pad + this.field; if (typed) for (const ch of field) chars.push({ ch, x: fx + chars.length * this.cw, y: base, dim: 1 }); else { g.font = `600 ${this.fs * 0.83}px ${PRINT}`; g.fillStyle = FORM; g.fillText(field, fx, base); this.mark(0, base - this.fs * 1.2, this.w, this.fs * 1.8); }
    lines.forEach((l, i) => { let word = null; [...l].forEach((ch, j) => { const c = { ch, x: x0 + j * this.cw, y: base + i * this.lh, seed: k++ }; if (ch !== ' ') { if (!word) { word = { t: '', x: c.x, y: c.y - this.fs * 0.95, w: 0, h: this.lh, on: 0 }; this.words.push(word); } word.t += ch; word.w = c.x + this.cw - word.x; c.word = word; } else word = null; chars.push(c); }); });
    const e = { field, text, kind, chars, at: 0, top: this.y, stampY: base + (lines.length - 1) * this.lh }; this.queue.push(e); this.y = base + (lines.length - 1) * this.lh + this.lh * 0.24 + gap; return e;
  }
  get busy() { return this.queue.length > 0; }
  /** Type up to n letters. Calls strike(char) for each, and stamp(entry) when a line is finished. */
  type(n, strike, stamp) {
    while (n > 0 && this.queue.length) { const e = this.queue[0]; if (e.at < e.chars.length) { const c = e.chars[e.at++]; this.letter(c); if (c.word) c.word.on = 1; strike?.(c.ch); n--; } else { this.queue.shift(); this.done.push(e); if (e.kind) { this.tag(e); stamp?.(e); } n -= 3; } }
  }
  letter({ ch, x, y, seed = 0, dim }) {
    if (ch === ' ') return; const g = this.g, f = this.fs, k = ch.charCodeAt(0), s = f / 15;
    if (ch === '#') { g.globalAlpha = 1; g.fillStyle = '#12110f'; g.fillRect(x - 1, y - f * 0.70 + (hash(seed) - 0.5) * 0.9, this.cw + 1.6, f * 0.92); this.mark(x - 3, y - f, this.cw + 6, f * 1.5); return; }
    const dx = (hash(k) - 0.5) * 0.7 * s + (hash(seed * 3.3 + k) - 0.5) * 0.35 * s, dy = (hash(k + 50) - 0.5) * 1.2 * s + (hash(seed * 7.1 + k) - 0.5) * 0.4 * s, hit = 0.74 + 0.26 * hash(seed * 1.7 + k * 0.13);
    g.font = `400 ${f}px ${TYPE}`; g.fillStyle = INK; g.globalAlpha = hit; g.fillText(ch, x + dx, y + dy); if (hash(k + 9) > 0.62) { g.globalAlpha = 0.32 * hit; g.fillText(ch, x + dx + 0.45 * s, y + dy); } g.globalAlpha = 1; this.mark(x - 3, y - f * 1.1, this.cw + 6, f * 1.7); if (dim) { /* times are typed like the rest */ }
  }
  /** A small rubber stamp at the right edge: fact in blue, guess in red. */
  tag({ kind, stampY, at }) {
    const g = this.g, s = this.fs * 0.70, word = kind === 'fact' ? 'FACT' : 'GUESS', col = kind === 'fact' ? FACT : GUESS, r = hash(stampY * 0.37 + at); g.save(); g.font = `800 ${s}px ${PRINT}`; const w = g.measureText(word).width + s * 0.95, h = s * 1.56, x = this.w - this.pad - w / 2 + (r - 0.5) * 2.5, y = stampY - this.fs * 0.30 + (hash(r * 90) - 0.5) * 2;
    g.translate(x, y); g.rotate((r - 0.5) * 0.13); g.globalAlpha = 0.80 + 0.18 * hash(r * 33); g.strokeStyle = g.fillStyle = col; g.lineWidth = Math.max(1, s * 0.12); g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, s * 0.22); g.stroke(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(word, 0, s * 0.07); g.restore(); this.mark(x - w, y - h, w * 2, h * 2);
  }
  /** The word under a point of this sheet, if it has been typed. */
  wordAt(x, y) { for (const w of this.words) if (w.on && x >= w.x - 2 && x <= w.x + w.w + 2 && y >= w.y && y <= w.y + w.h) return w; return null; }
  /** Red pencil under a word that was looked at for long; each further stroke is a little lower and longer. */
  underline(w, n) {
    const g = this.g, y = w.y + this.fs * (1.16 + 0.10 * n), x0 = w.x - 1 - n, x1 = w.x + w.w + 1 + n * 2, m = 6; g.save(); g.strokeStyle = '#c22a18'; g.lineCap = 'round'; g.lineWidth = Math.max(1, this.fs * 0.085); g.globalAlpha = 0.78; g.beginPath(); for (let i = 0; i <= m; i++) { const x = x0 + (x1 - x0) * i / m, yy = y + (hash(w.x + i * 3.1 + n * 7) - 0.5) * this.fs * 0.10 - i * 0.12; if (i) g.lineTo(x, yy); else g.moveTo(x, yy); } g.stroke(); g.restore(); this.mark(x0 - 3, y - 4, x1 - x0 + 6, 9);
  }
  /** Press a rubber stamp onto the sheet: art from stamp(), its middle, and how crooked it lands. */
  press({ canvas, w, h }, cx, cy, rot) { const g = this.g; g.save(); g.translate(cx, cy); g.rotate(rot); g.globalAlpha = 0.86; g.drawImage(canvas, -w / 2, -h / 2, w, h); g.restore(); this.mark(cx - w * 0.6, cy - h * 0.9, w * 1.2, h * 1.8); }
}

/** A big rubber stamp, worn unevenly: two frames, two lines. */
export function stamp(a, b, w, q) {
  const c = document.createElement('canvas'), H = w * 0.36, h = H + 6, W = w + 6; c.width = Math.ceil(W * q); c.height = Math.ceil(h * q); const k = c.getContext('2d'); k.scale(q, q); k.translate(W / 2, h / 2); k.strokeStyle = k.fillStyle = '#b8220f'; k.textAlign = 'center'; k.textBaseline = 'alphabetic';
  let s = w * 0.2; const set = (z) => { k.font = `900 ${z}px ${PRINT}`; if ('letterSpacing' in k) k.letterSpacing = '-0.02em'; }; set(s); s *= w * 0.865 / k.measureText(a).width; set(s); k.lineWidth = w * 0.017; k.beginPath(); k.roundRect(-w / 2 + 2, -H / 2 + 2, w - 4, H - 4, w * 0.03); k.stroke(); k.lineWidth = w * 0.0055; k.beginPath(); k.roundRect(-w / 2 + w * 0.029, -H / 2 + w * 0.029, w * 0.942, H - w * 0.058, w * 0.016); k.stroke();
  k.fillText(a, 0, -H / 2 + w * 0.075 + s * 0.70); if ('letterSpacing' in k) k.letterSpacing = '0px'; let f = w * 0.06; k.font = `700 ${f}px ${PRINT}`; f *= Math.min(1.08, w * 0.86 / k.measureText(b).width); k.font = `700 ${f}px ${PRINT}`; k.fillText(b, 0, H / 2 - w * 0.062);
  k.setTransform(1, 0, 0, 1, 0, 0); k.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 2600; i++) { const r = (0.25 + 0.95 * hash(i * 4.1) ** 4) * q, x = hash(i * 1.31) * c.width, y = hash(i * 2.77 + 5) * c.height; k.globalAlpha = 0.25 + 0.55 * hash(i * 0.7); k.beginPath(); k.ellipse(x, y, r * (1 + 2.2 * hash(i * 6.3)), r, hash(i * 3.9) * 3.1, 0, 7); k.fill(); }
  for (let i = 0; i < 5; i++) { const x = hash(i * 9.1) * c.width, y = hash(i * 5.3 + 2) * c.height, r = c.height * (0.25 + 0.3 * hash(i * 3.3)), v = k.createRadialGradient(x, y, 0, x, y, r); v.addColorStop(0, 'rgba(0,0,0,.34)'); v.addColorStop(1, 'rgba(0,0,0,0)'); k.globalAlpha = 1; k.fillStyle = v; k.fillRect(0, 0, c.width, c.height); }
  return { canvas: c, w: W, h };
}

/** Pencil strokes in fives, one for every touch, ten centimetres or ten seconds. */
export class Tally {
  /** The strokes start `indent` to the right of the name, or stand under it in up to `rows` rows when there is no indent. */
  constructor(sheet, x, y, w, name, { indent = 0, rows = 1 } = {}) {
    const g = sheet.g, fs = sheet.fs, u = fs * 0.42, x0 = x + (indent || fs * 0.25); g.font = `600 ${fs * 0.83}px ${PRINT}`; g.fillStyle = FORM; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(name, x, y); sheet.mark(x, y - fs * 1.3, w, fs * 2);
    Object.assign(this, { s: sheet, x0, y: indent ? y : y + fs * 1.6, n: 0, u, per: Math.max(1, Math.floor((x + w - x0 + u) / (u * 6.1))) * 5 }); this.max = this.per * rows;
  }
  add() {
    if (this.n >= this.max) return false; const { s, u } = this, i = this.n % 5, x = this.x0 + Math.floor(this.n % this.per / 5) * u * 6.1, y = this.y + s.fs * (0.12 + 1.5 * Math.floor(this.n / this.per)), r = (k) => (hash(this.n * 3.7 + k) - 0.5), g = s.g; this.n++; g.save(); g.strokeStyle = '#3d3a36'; g.globalAlpha = 0.72; g.lineCap = 'round'; g.lineWidth = Math.max(1.1, s.fs * 0.095); g.beginPath();
    if (i < 4) { g.moveTo(x + i * u + r(1) * 1.4 + u * 0.2, y - s.fs * 0.98 + r(2) * 1.6); g.lineTo(x + i * u + r(3) * 1.6, y + r(4) * 1.8); } else { g.moveTo(x - u * 0.55, y - s.fs * 0.20 + r(1) * 2); g.lineTo(x + u * 3.8, y - s.fs * 0.80 + r(2) * 2); } g.stroke(); g.restore(); s.mark(x - u, y - s.fs * 1.3, u * 6, s.fs * 1.7); return true;
  }
}

/** The plan at the top of the second sheet: the window from above, and every way the pointer took, in ink. */
export class Plan {
  constructor(sheet, x, y, w, view) { this.s = sheet; Object.assign(this, { x, y, w, h: w * view[1] / view[0], view, last: null, n: 0, run: 0, k: w / view[0] }); }
  at(px, py) { return [this.x + px * this.k, this.y + py * this.k]; }
  /** Print the empty plan; rooms: [[x, y, w, h, turn], ...] in window pixels are drawn as walls. */
  print(rooms, note = '') {
    const g = this.s.g, { x, y, w, h } = this, blue = 'rgba(63,104,148,', c = Math.max(w, h) / 18; g.clearRect(x - 2, y - 2, w + 4, h + 4); g.save(); g.fillStyle = blue + '.07)'; g.fillRect(x, y, w, h); g.lineWidth = 0.7; g.strokeStyle = blue + '.26)'; g.beginPath(); for (let i = 1; i * c < w; i++) { g.moveTo(x + i * c, y); g.lineTo(x + i * c, y + h); } for (let j = 1; j * c < h; j++) { g.moveTo(x, y + j * c); g.lineTo(x + w, y + j * c); } g.stroke();
    g.beginPath(); g.rect(x, y, w, h); g.clip(); for (const [rx, ry, rw, rh, a = 0] of rooms) { const [cx, cy] = this.at(rx + rw / 2, ry + rh / 2), W = rw * this.k, H = rh * this.k; g.save(); g.translate(cx, cy); g.rotate(a); g.fillStyle = blue + '.10)'; g.fillRect(-W / 2, -H / 2, W, H); g.lineWidth = 1; g.strokeStyle = blue + '.72)'; g.strokeRect(-W / 2, -H / 2, W, H); g.restore(); } g.restore();
    if (note) { const f = this.s.fs, L = note.split('\n'); g.font = `400 ${f}px ${TYPE}`; g.textAlign = 'center'; g.fillStyle = INK; const nw = Math.max(...L.map((l) => l.length)) * f * 0.6 + f * 1.8, nh = L.length * f * 1.35 + f * 1.1; g.clearRect(x + (w - nw) / 2, y + (h - nh) / 2, nw, nh); g.lineWidth = 1; g.strokeStyle = blue + '.72)'; g.strokeRect(x + (w - nw) / 2, y + (h - nh) / 2, nw, nh); L.forEach((l, i) => g.fillText(l, x + w / 2, y + h / 2 + (i - (L.length - 1) / 2) * f * 1.35 + f * 0.3)); g.textAlign = 'left'; }
    g.strokeStyle = blue + '.85)'; g.lineWidth = 1.1; g.strokeRect(x, y, w, h); this.s.mark(x - 2, y - 2, w + 4, h + 4);
  }
  /** Ink from the last position to this one: slow is heavy, fast is thin. */
  move(px, py, t) {
    const [x, y] = this.at(px, py), l = this.last, g = this.s.g; if (!l) { this.last = { x, y, t, vx: 0, vy: 0 }; this.dot(x, y, 2.1); return; } const d = Math.hypot(x - l.x, y - l.y); if (d < 0.35) return;
    const v = d / Math.max(0.004, t - l.t), w = 0.7 + 1.5 * Math.exp(-v / 55), mx = (l.x + x) / 2, my = (l.y + y) / 2; g.save(); g.beginPath(); g.rect(this.x, this.y, this.w, this.h); g.clip(); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#1a2547'; g.globalAlpha = 0.92; g.lineWidth = w; g.beginPath(); g.moveTo(l.mx ?? l.x, l.my ?? l.y); g.quadraticCurveTo(l.x, l.y, mx, my); g.stroke(); this.run += d;
    if (this.run > 74 && d > 0.8) { this.run = 0; const a = Math.atan2(y - l.y, x - l.x); g.lineWidth = 1.1; g.beginPath(); for (const q of [2.6, -2.6]) { g.moveTo(mx, my); g.lineTo(mx + Math.cos(a + q) * 5.5, my + Math.sin(a + q) * 5.5); } g.stroke(); } g.restore();
    const x0 = Math.min(l.mx ?? l.x, l.x, mx), y0 = Math.min(l.my ?? l.y, l.y, my), x1 = Math.max(l.mx ?? l.x, l.x, mx), y1 = Math.max(l.my ?? l.y, l.y, my); this.s.mark(x0 - 8, y0 - 8, x1 - x0 + 16, y1 - y0 + 16); this.last = { x, y, t, mx, my };
  }
  lift() { this.last = null; }
  dot(x, y, r) { const g = this.s.g; g.fillStyle = '#1a2547'; g.globalAlpha = 0.95; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.globalAlpha = 1; this.s.mark(x - r - 2, y - r - 2, r * 2 + 4, r * 2 + 4); }
  /** A stop: a ring that grows with the time spent, and its number. */
  stop(px, py, s) {
    const [x, y] = this.at(px, py), r = Math.min(13, 4.2 + s * 1.15), g = this.s.g, n = ++this.n; g.save(); g.strokeStyle = GUESS; g.fillStyle = 'rgba(176,42,28,.13)'; g.lineWidth = 1.3; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke(); const right = x < this.x + this.w - 24, f = this.s.fs * 0.86; g.font = `700 ${f}px ${TYPE}`; g.fillStyle = GUESS; g.textAlign = right ? 'left' : 'right'; g.textBaseline = 'middle'; const ny = Math.max(this.y + f * 0.7, Math.min(this.y + this.h - f * 0.7, y - r * 0.5)); g.fillText(String(n), x + (right ? r + 2.5 : -r - 2.5), ny); g.restore(); this.s.mark(x - r - 20, y - r - 14, r * 2 + 40, r * 2 + 28); return n;
  }
}

/** An index card with a photograph that was never taken, held by a paper clip that stands out above the card. */
export function photo(w, h, q, up) {
  const c = document.createElement('canvas'); c.width = Math.round(w * q); c.height = Math.round((h + up) * q); const g = c.getContext('2d'), k = w / 200; g.scale(q, q); g.translate(0, up);
  g.fillStyle = '#f2ecdc'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(120,96,50,.05)'; for (let i = 0; i < 260; i++) g.fillRect(hash(i) * w, hash(i + 400) * h, 1 + 5 * hash(i + 800), 0.6);
  const f = 12.6 * k; g.font = `400 ${f}px ${TYPE}`; g.textAlign = 'left'; const say = (t, x, y) => [...t].forEach((ch, i) => { g.fillStyle = INK; g.globalAlpha = 0.76 + 0.24 * hash(i * 3.1 + y); g.fillText(ch, x + i * f * 0.6 + (hash(i + y) - 0.5) * 0.5 * k, y + (hash(i * 2 + y) - 0.5) * 1.0 * k); g.globalAlpha = 1; });
  g.fillStyle = 'rgba(64,104,148,.42)'; for (const y of [h - 37 * k, h - 17 * k]) g.fillRect(14 * k, y + 4.5 * k, w - 28 * k, 0.8); say('No photograph.', 16 * k, h - 37 * k); say('Cameras have to ask.', 16 * k, h - 17 * k);
  /* the print, a little crooked */
  const pw = 146 * k, ph = 168 * k, b = 8 * k; g.save(); g.translate(w * 0.5, 12 * k + ph / 2); g.rotate(0.022); g.shadowColor = 'rgba(40,28,8,.42)'; g.shadowBlur = 7 * k * q; g.shadowOffsetX = 1.6 * k * q; g.shadowOffsetY = 2.6 * k * q; g.fillStyle = '#fbf9f3'; g.fillRect(-pw / 2, -ph / 2, pw, ph); g.shadowColor = 'transparent';
  const iw = pw - 2 * b, ih = ph - 2 * b; g.beginPath(); g.rect(-iw / 2, -ih / 2, iw, ih); g.clip(); const wall = g.createRadialGradient(-iw * 0.12, -ih * 0.2, 4, 0, 0, iw * 0.95); wall.addColorStop(0, '#bdbab2'); wall.addColorStop(1, '#6f6c66'); g.fillStyle = wall; g.fillRect(-iw / 2, -ih / 2, iw, ih);
  const oval = (x, y, rx, ry, col) => { g.fillStyle = col; g.beginPath(); g.ellipse(x * iw, y * ih, rx * iw, ry * ih, 0, 0, 7); g.fill(); }; oval(0, 0.60, 0.46, 0.33, '#3a3936'); oval(0, 0.27, 0.105, 0.15, '#6b6862'); oval(0, -0.05, 0.205, 0.265, '#837f78'); oval(0.01, -0.17, 0.225, 0.185, '#34322f'); oval(0, -0.03, 0.185, 0.215, '#8b877f');
  g.fillStyle = '#0f0e0d'; g.fillRect(-iw * 0.34, -ih * 0.235, iw * 0.68, ih * 0.345); const sheen = g.createLinearGradient(-iw / 2, -ih / 2, iw / 2, ih / 2); sheen.addColorStop(0.18, 'rgba(255,255,255,.17)'); sheen.addColorStop(0.42, 'rgba(255,255,255,.02)'); sheen.addColorStop(1, 'rgba(0,0,0,.10)'); g.fillStyle = sheen; g.fillRect(-iw / 2, -ih / 2, iw, ih); g.restore();
  /* a wire clip: three passes make the round wire, and the loop behind the card shows only above its edge */
  const cx = w * 0.27, wire = () => { g.beginPath(); g.moveTo(cx - 8 * k, 46 * k); g.lineTo(cx - 8 * k, -9 * k); g.arc(cx, -9 * k, 8 * k, Math.PI, 0); g.lineTo(cx + 8 * k, 40 * k); g.arc(cx + 1 * k, 40 * k, 7 * k, 0, Math.PI); g.lineTo(cx - 6 * k, 3 * k); g.arc(cx - 0.8 * k, 3 * k, 5.2 * k, Math.PI, 0); g.lineTo(cx + 4.4 * k, 32 * k); }; g.lineCap = g.lineJoin = 'round';
  g.save(); g.beginPath(); g.rect(0, 0, w, h); g.clip(); g.translate(2.2 * k, 3.2 * k); g.strokeStyle = 'rgba(30,22,8,.36)'; g.lineWidth = 3 * k; wire(); g.stroke(); g.restore();
  for (const [col, lw, d] of [['#3f4348', 3.1, 0], ['#989ea6', 2.2, -0.2], ['#f2f5f8', 0.8, -0.62]]) { g.save(); g.translate(d * k, d * k); g.strokeStyle = col; g.lineWidth = lw * k; wire(); g.stroke(); g.restore(); }
  return { canvas: c, q, dirty: null, w, h };
}
