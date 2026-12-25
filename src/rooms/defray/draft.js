/*
 * The pencil and the grey boxes. Every part of the running app hands over its live box; this file draws that box
 * anywhere between a pencil sketch (p = 0), a wireframe (p = 1, q = 0) and nothing at all (q = 1, the real thing shows).
 */
import { noise, clamp, lerp, rng, smooth } from '../../engine/math.js';

const HAND = '"Nanum Pen Script", cursive';
const LEAD = '46,48,54', RED = '#f0245a';
const NS = 'http://www.w3.org/2000/svg';

/** Points along one shape of a drawing, four apart at most. By sums, because the browser's own ruler (getPointAtLength) begins at the start again for every point: a third of a second for eleven drawings, more than one on a phone. */
const along = (e) => {
  const at = (k) => parseFloat(e.getAttribute(k)) || 0, pts = [], put = (a, b) => pts.push(a, b);
  if (e.tagName === 'circle') { const r = at('r'), n = Math.max(7, Math.ceil(r * 1.5708)); for (let i = 0; i <= n; i++) put(at('cx') + Math.cos(i / n * 6.28318) * r, at('cy') + Math.sin(i / n * 6.28318) * r); return pts; }
  const t = e.getAttribute('d').match(/[a-z]|-?\d*\.?\d+/gi), len = Math.hypot; let i = 0, k = '', x = 0, y = 0, X = 0, Y = 0; const num = () => +t[i++];
  const line = (a, b) => { const n = Math.max(1, Math.ceil(len(a - x, b - y) / 4)); for (let j = 1; j <= n; j++) put(lerp(x, a, j / n), lerp(y, b, j / n)); x = a; y = b; };
  const curve = (a, b, c, d, u, v) => { const n = Math.max(4, Math.ceil((len(a - x, b - y) + len(c - a, d - b) + len(u - c, v - d) + len(u - x, v - y)) / 8)); for (let j = 1; j <= n; j++) { const q = j / n, p = 1 - q; put(p * p * p * x + 3 * p * p * q * a + 3 * p * q * q * c + q * q * q * u, p * p * p * y + 3 * p * p * q * b + 3 * p * q * q * d + q * q * q * v); } x = u; y = v; };
  while (i < t.length) {
    if (/[a-z]/i.test(t[i])) k = t[i++];
    if (k === 'M') { put(x = X = num(), y = Y = num()); k = 'L'; } else if (k === 'L') line(num(), num()); else if (k === 'H') line(num(), y); else if (k === 'V') line(x, num()); else if (k === 'C') curve(num(), num(), num(), num(), num(), num());
    else if (k === 'Q') { const a = num(), b = num(), u = num(), v = num(); curve(lerp(x, a, 2 / 3), lerp(y, b, 2 / 3), lerp(u, a, 2 / 3), lerp(v, b, 2 / 3), u, v); }
    else if (k === 'A') { const r = num(), wide = (i += 2, num()), turn = num(), u = num(), v = num(), dx = (x - u) / 2, dy = (y - v) / 2, f = Math.sqrt(Math.max(0, r * r / (dx * dx + dy * dy) - 1)) * (wide === turn ? -1 : 1), cx = f * dy + (x + u) / 2, cy = -f * dx + (y + v) / 2, a = Math.atan2(y - cy, x - cx); let b = Math.atan2(v - cy, u - cx); if (turn && b < a) b += 6.28318; if (!turn && b > a) b -= 6.28318; const n = Math.max(4, Math.ceil(Math.abs(b - a) * r / 4)); for (let j = 1; j <= n; j++) put(cx + Math.cos(lerp(a, b, j / n)) * r, cy + Math.sin(lerp(a, b, j / n)) * r); x = u; y = v; }      // of a circle
    else if (k === 'Z') line(X, Y); else throw new Error('a drawing uses a letter the pencil does not know: ' + k);
  }
  return pts;
};

export class Draft {
  constructor(canvas) {
    this.canvas = canvas; this.c = canvas.getContext('2d'); this.art = new Map(); this.sprites = new Map(); this.tilt = 0; this.boil = 0;
    const g = document.createElement('canvas'); g.width = g.height = 256;
    const x = g.getContext('2d'), d = x.createImageData(256, 256), r = rng(11);
    for (let i = 0; i < 65536; i++) { const px = i & 255, py = i >> 8, n = noise(px * 0.31, py * 0.31, 3) * 0.5 + r() * 0.62; d.data[i * 4 + 3] = clamp(n * 200, 0, 140); }
    x.putImageData(d, 0, 0); this.grain = this.c.createPattern(g, 'repeat');
  }
  size(w, h, pr, ox, oy) { if (pr !== this.pr) this.sprites.clear(); this.w = w; this.h = h; this.pr = pr; this.ox = ox; this.oy = oy; this.canvas.width = Math.round(w * pr); this.canvas.height = Math.round(h * pr); }

  /** The marked shapes of a drawing, sampled into points once: which are filled, which are dark, how thick the open ones are. */
  shapes(key, inner) {
    if (this.art.has(key)) return this.art.get(key);
    const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 100 100'); s.setAttribute('width', 100); s.setAttribute('height', 100); s.style.cssText = 'position:absolute;left:-999px;top:0';
    s.innerHTML = inner; document.body.append(s);
    const list = [...s.querySelectorAll('[ln]')].map((e) => {
      const m = e.getCTM(), raw = along(e), pts = [], css = getComputedStyle(e), rgb = (css.fill.match(/[\d.]+/g) || []).map(Number);
      let x0 = 1e3, y0 = 1e3, x1 = -1e3, y1 = -1e3; for (let i = 0; i < raw.length; i += 2) { const x = raw[i] * m.a + raw[i + 1] * m.c + m.e, y = raw[i] * m.b + raw[i + 1] * m.d + m.f; pts.push(x, y); x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      const filled = css.fill !== 'none', sw = parseFloat(css.strokeWidth) || 0; return { pts, filled, dark: filled && rgb[0] * 0.3 + rgb[1] * 0.59 + rgb[2] * 0.11 < 80, wide: !filled && sw > 5 ? sw : 0, box: [x0, y0, x1 - x0, y1 - y0] };
    });
    s.remove(); this.art.set(key, list); return list;
  }
  /** One drawing in pencil. Shapes are laid down back to front and each one rubs out what is behind it, as a hidden line would be. */
  sprite(o, w) {
    const b = w <= 34 ? 26 : w <= 52 ? 48 : w <= 60 ? 56 : 66, id = o.key + '|' + b + '|' + this.boil; let got = this.sprites.get(id); if (got) return got;
    const pad = 5, cv = document.createElement('canvas'), keep = this.c, z = o.zoom || 1, u = (b / 100) * z; cv.width = cv.height = Math.ceil((b + pad * 2) * this.pr); const c = this.c = cv.getContext('2d');
    c.setTransform(this.pr, 0, 0, this.pr, pad * this.pr, pad * this.pr); c.lineJoin = c.lineCap = 'round'; c.save(); c.beginPath(); c.arc(b / 2, b / 2, b / 2, 0, 7); c.clip();
    if (o.c) { this._hatch(0, 0, b, b, Math.max(2.5, b * 0.062), o.c, 5, Math.max(1.1, b * 0.036)); }
    c.scale(b / 100, b / 100); c.translate(50 - 50 * z, 47 - 47 * z); c.scale(z, z);
    this.shapes(o.key, o.art).forEach((s, j) => {
      const p = new Path2D(), q = j * 5.1 + this.boil * 9.7, a = b < 30 ? 1 : 1.35; for (let i = 0; i < s.pts.length; i += 2) { const x = s.pts[i], y = s.pts[i + 1], X = x + noise(x * 0.07 + q, y * 0.07, q) * a, Y = y + noise(x * 0.07 + 40, y * 0.07 + q, q) * a; i ? p.lineTo(X, Y) : p.moveTo(X, Y); } if (s.filled) p.closePath();
      c.save(); c.globalCompositeOperation = 'destination-out'; if (s.filled) c.fill(p); if (s.wide) { c.lineWidth = s.wide; c.stroke(p); } c.restore();
      if (s.dark) { if (Math.max(s.box[2], s.box[3]) < 14) { c.fillStyle = `rgba(${LEAD},.92)`; c.fill(p); } else { c.save(); c.clip(p); this._hatch(...s.box, 2.6 / u, `rgba(${LEAD},.62)`, j + 3, 1.15 / u); c.restore(); } }
      if (s.wide * u > 5) { c.save(); c.lineWidth = s.wide; c.strokeStyle = `rgba(${LEAD},.9)`; c.stroke(p); c.globalCompositeOperation = 'destination-out'; c.lineWidth = s.wide - 2.6 / u; c.stroke(p); c.restore(); } else { c.lineWidth = (b < 30 ? 0.95 : 1.3) / u; c.strokeStyle = `rgba(${LEAD},.92)`; c.stroke(p); }
    });
    c.restore(); const ring = []; for (let i = 0; i <= 27; i++) { const a = -2 + i / 24 * 6.283; ring.push(b / 2 + Math.cos(a) * b / 2, b / 2 + Math.sin(a) * b / 2); } this.pencil(ring, 0.85, 1.35, Math.min(1.9, b * 0.04), 7 + o.key.length);
    this.c = keep; got = { cv, b, pad }; this.sprites.set(id, got); return got;
  }

  /* one wobbly line through points [x, y, x, y ...] */
  _trail(pts, amp, seed) {
    const c = this.c, b = this.boil * 13.7 + seed;
    c.beginPath();
    for (let i = 0; i < pts.length; i += 2) {
      const x = pts[i], y = pts[i + 1], X = x + (noise(x * 0.017 + b, y * 0.017, seed) + noise(x * 0.11, y * 0.11 + b, seed) * 0.32) * amp, Y = y + (noise(x * 0.017, y * 0.017 + b, seed + 50) + noise(x * 0.11 + b, y * 0.11, seed + 9) * 0.32) * amp;
      i ? c.lineTo(X, Y) : c.moveTo(X, Y);
    }
  }
  pencil(pts, a = 0.8, w = 1.35, amp = 2, seed = 1) {
    const c = this.c; c.lineCap = c.lineJoin = 'round';
    c.strokeStyle = `rgba(${LEAD},${a})`; c.lineWidth = w; this._trail(pts, amp, seed); c.stroke();
    c.strokeStyle = `rgba(${LEAD},${a * 0.42})`; c.lineWidth = w * 0.75; this._trail(pts, amp * 1.5, seed + 31); c.stroke();
  }
  /* sides drawn one by one, each a little too long, the way a hand does it; round shapes in one go */
  _outline(x, y, w, h, r, over = 4) {
    r = Math.min(r, w / 2, h / 2);
    if (r < 7) { const L = (x0, y0, x1, y1) => { const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 16)), o = []; for (let i = 0; i <= n; i++) o.push(lerp(x0, x1, i / n), lerp(y0, y1, i / n)); return o; }; return [L(x - over, y, x + w + over, y), L(x + w, y - over, x + w, y + h + over), L(x + w + over, y + h, x - over, y + h), L(x, y + h + over, x, y - over)]; }
    const o = [], arc = (cx, cy, a0) => { const n = Math.max(4, Math.ceil(r / 5)); for (let i = 0; i <= n; i++) { const a = a0 + (Math.PI / 2) * (i / n); o.push(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } };
    const run = (x0, y0, x1, y1) => { const d = Math.hypot(x1 - x0, y1 - y0), n = Math.floor(d / 16); for (let i = 1; i < n; i++) o.push(lerp(x0, x1, i / n), lerp(y0, y1, i / n)); };
    arc(x + w - r, y + r, -Math.PI / 2); run(x + w, y + r, x + w, y + h - r); arc(x + w - r, y + h - r, 0); run(x + w - r, y + h, x + r, y + h); arc(x + r, y + h - r, Math.PI / 2); run(x, y + h - r, x, y + r); arc(x + r, y + r, Math.PI); run(x + r, y, x + w - r, y);
    o.push(...o.slice(0, 8)); return [o];
  }
  _round(x, y, w, h, r) { const c = this.c; c.beginPath(); c.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); }
  _hatch(x, y, w, h, gap, col, seed, lw = 1.2) {
    const c = this.c; c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round';
    for (let s = -h + gap * 0.5, i = 0; s < w; s += gap, i++) { const j = noise(i * 1.7 + seed, this.boil * 3.1) * gap * 0.5; this._trail([x + s + j, y + h, x + s + h * 0.5 + j, y + h * 0.5, x + s + h + j, y], 1.4, seed + i); c.stroke(); }
  }
  _hand(str, x, y, w, h, size, a, seed, align = 'l') {
    const c = this.c, f = size * 1.5; c.font = `${f}px ${HAND}`; c.fillStyle = `rgba(${LEAD},${a})`; c.textBaseline = 'alphabetic';
    const m = c.measureText(str).width, k = clamp(w / m, 0.72, 1.12), W = m * k;
    c.save(); c.translate(align === 'r' ? x + w - W : align === 'c' ? x + (w - W) / 2 : x, y + h * 0.5 + size * 0.34); c.rotate(noise(seed * 3.3, 1) * 0.022); c.scale(k, 1); const dy = noise(seed, 4) * 1.5; c.fillText(str, 0, dy); c.strokeStyle = c.fillStyle; c.lineWidth = size > 24 ? 0.9 : 0.55; c.strokeText(str, 0, dy); c.restore();
  }

  begin(t, still) { const c = this.c; this.boil = still ? 0 : Math.floor(t * 6) % 3; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.canvas.width, this.canvas.height); c.setTransform(this.pr, 0, 0, this.pr, this.ox * this.pr, this.oy * this.pr); }

  /** items: { kind, x, y, w, h, a, p, q, o, seed }. W, H: the screen. */
  sketch(items, W, H, R) {
    const c = this.c; c.save();
    for (const i of items) {
      const v = i.a * (1 - smooth(0.25, 0.85, i.p)); if (v < 0.01) continue;
      const { x, y, w, h, o, seed } = i, amp = 2.1 * (1 - i.p);
      if (i.clip) { c.save(); c.beginPath(); c.rect(...i.clip); c.clip(); }
      if (i.kind === 'surf') {
        c.save(); c.globalCompositeOperation = 'destination-out'; c.globalAlpha = Math.min(1, v * 1.6); this._round(x, y, w, h, o.r); c.fill(); c.restore();
        for (const l of this._outline(x, y, w, Math.min(h, H - y + 60), o.r)) this.pencil(l, 0.85 * v, 1.6, amp, seed);
      } else if (i.kind === 'text') this._wipe(i, () => this._hand(i.t, x, y, w, h, o.size, (o.soft ? 0.8 : 1) * i.a, seed, o.align), false);
      else if (i.kind === 'line') this.pencil([x, y, x + w * 0.33, y, x + w * 0.66, y, x + w, y], 0.34 * v, 1, amp, seed);
      else if (i.kind === 'pic') {
        const f = this.sprite(o, w), g = w / f.b, m = (f.b + f.pad * 2) * g; c.save(); c.beginPath(); c.arc(x + w / 2, y + h / 2, w / 2 + 1, 0, 7); c.globalCompositeOperation = 'destination-out'; c.globalAlpha = Math.min(1, v * 2); c.fill(); c.restore();
        c.globalAlpha = v; c.drawImage(f.cv, x - f.pad * g, y - f.pad * g, m, m); c.globalAlpha = 1;
      } else if (o.pen) { for (const l of o.pen) this.pencil(l.map((n, j) => (j % 2 ? y + n * h / o.vb[1] : x + n * w / o.vb[0])), 0.88 * v, 1.5, Math.min(1.1, amp), seed);
      } else if (i.kind === 'poly') { c.save(); this._poly(i.pts); c.clip(); this._hatch(x, y, w, h, 7, o.c, seed, 2.2); c.restore(); this.pencil(i.pts, 0.8 * v, 1.3, amp, seed); }
      else {
        if (o.solid) { c.save(); this._round(x, y, w, h, o.r); c.save(); c.globalCompositeOperation = 'destination-out'; c.globalAlpha = v; c.fill(); c.restore(); if (o.hatch) { c.clip(); this._hatch(x, y, w, h, o.hatch, `rgba(${LEAD},${0.34 * v})`, seed, 1.3); } c.restore(); }
        for (const l of this._outline(x, y, w, h, o.r || 0)) this.pencil(l, 0.82 * v, 1.4, amp, seed);
      }
      if (i.clip) c.restore();
    }
    c.restore();
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'destination-out'; c.fillStyle = this.grain; c.fillRect(0, 0, this.canvas.width, this.canvas.height); c.restore();
  }
  _poly(p) { const c = this.c; c.beginPath(); for (let i = 0; i < p.length; i += 2) i ? c.lineTo(p[i], p[i + 1]) : c.moveTo(p[i], p[i + 1]); c.closePath(); }
  /* text goes from handwriting to a bar to real type, left to right */
  _wipe(i, draw, after) { const c = this.c, e = smooth(0, 1, i.p) * (i.w + 24) - 8; c.save(); c.beginPath(); if (after) c.rect(i.x - 20, i.y - 20, e + 20, i.h + 40); else c.rect(i.x + e, i.y - 20, i.w + 60, i.h + 40); c.clip(); draw(); c.restore(); }

  wire(items, W, H) {
    const c = this.c; c.save(); c.lineCap = 'butt';
    for (const i of items) {
      const up = smooth(0.2, 0.9, i.p), dn = 1 - smooth(0.15, 0.75, i.q), v = i.a * up * dn; if (v < 0.01) continue;
      const { x, y, w, h, o } = i, r = (o.r || 0) * smooth(0, 0.8, i.q);
      if (i.clip) { c.save(); c.beginPath(); c.rect(...i.clip); c.clip(); }
      c.globalAlpha = v; c.lineWidth = 1; c.strokeStyle = '#98a39d';
      if (i.kind === 'surf') { c.fillStyle = '#eef1ef'; c.beginPath(); c.roundRect(x + 0.5, y + 0.5, w - 1, h + 40, r); c.fill(); c.stroke(); }
      else if (i.kind === 'text') {
        const bh = Math.max(5, o.size * 0.6), by = y + h / 2 - bh / 2, a = smooth(0, 1, i.p) * w, b = smooth(0.1, 0.95, i.q) * w;
        c.globalAlpha = i.a; if (a - b > 0.5) { c.fillStyle = o.soft ? '#d3dad6' : '#aeb9b3'; c.fillRect(x + b, by, a - b, bh); }
      } else if (i.kind === 'line') { c.beginPath(); c.moveTo(x, y + 0.5); c.lineTo(x + w * up, y + 0.5); c.strokeStyle = '#d5dcd8'; c.stroke(); }
      else if (i.kind === 'pic') {
        const cx = x + w / 2, cy = y + h / 2, R = w / 2 - 0.5, d = R * 0.707 * up; c.beginPath(); c.arc(cx, cy, R, 0, 7); c.fillStyle = o.face ? '#dde3e0' : '#fff'; c.fill(); c.stroke();
        c.beginPath(); c.moveTo(cx - d, cy - d); c.lineTo(cx + d, cy + d); c.moveTo(cx + d, cy - d); c.lineTo(cx - d, cy + d); c.stroke();
      } else if (i.kind === 'poly') { this._poly(i.pts); c.fillStyle = '#d3dad6'; c.fill(); c.stroke(); }
      else { c.fillStyle = o.solid ? '#c6cfca' : '#fff'; c.beginPath(); c.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, o.keep ? Math.min(o.r, w / 2) : r); if (o.solid || o.fill) c.fill(); c.stroke(); }
      if (i.clip) c.restore();
    }
    c.restore();
  }

  /* the phone itself, pencil below the first wave and a thin line between the two */
  _half(f, W, H, below) { const c = this.c, y = (x) => f - this.tilt * x, e = below ? H + 900 : -900; c.beginPath(); c.moveTo(-600, y(-600)); c.lineTo(W + 600, y(W + 600)); c.lineTo(W + 600, e); c.lineTo(-600, e); c.closePath(); c.clip(); }
  phone(W, H, B, R, f1, f2) {
    const c = this.c; c.save(); this._half(f1, W, H, true); this.pencil(this._outline(-B, -B, W + 2 * B, H + 2 * B, R + B)[0], 0.9, 2, 3, 71); this.pencil(this._outline(0, 0, W, H, R)[0], 0.66, 1.2, 2.4, 72); this.pencil(this._outline(W / 2 - 55, 12, 110, 30, 15)[0], 0.75, 1.3, 1.6, 73); c.restore();
    return () => { c.save(); this._half(f1, W, H, false); this._half(f2, W, H, true); c.strokeStyle = '#98a39d'; c.lineWidth = 1; this._round(-B, -B, W + 2 * B, H + 2 * B, R + B); c.stroke(); this._round(0, 0, W, H, R); c.stroke(); this._round(W / 2 - 55, 12, 110, 30, 15); c.fillStyle = '#d3dad6'; c.fill(); c.restore(); };
  }

  /* margin notes: [text lines, x, y, arrow points] */
  note(lines, x, y, arrow, a, seed, align = 'l') {
    if (a < 0.02) return; const c = this.c;
    lines.forEach((l, i) => { c.font = `27px ${HAND}`; const w = c.measureText(l).width; this._hand(l, align === 'r' ? x - w : x, y + i * 25, w, 24, 18, 0.86 * a, seed + i, 'l'); });
    if (!arrow) return;
    const [x0, y0, x1, y1, x2, y2] = arrow, pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12, u = 1 - t; pts.push(u * u * x0 + 2 * u * t * x1 + t * t * x2, u * u * y0 + 2 * u * t * y1 + t * t * y2); }
    this.pencil(pts, 0.8 * a, 1.5, 1.6, seed); const g = Math.atan2(y2 - y1, x2 - x1); for (const d of [2.6, -2.6]) this.pencil([x2, y2, x2 + Math.cos(g + d) * 11, y2 + Math.sin(g + d) * 11], 0.8 * a, 1.5, 0.8, seed + d);
  }

  /* a measured distance, with end ticks and the number read from the live layout */
  dim(x0, y0, x1, y1, a, { label, side = 0, small = false } = {}) {
    if (a < 0.02) return; const c = this.c, vert = Math.abs(x1 - x0) < Math.abs(y1 - y0), L = vert ? Math.abs(y1 - y0) : Math.abs(x1 - x0), k = smooth(0, 1, a);
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2; c.save(); c.globalAlpha = Math.min(1, a * 1.4); c.strokeStyle = RED; c.fillStyle = RED; c.lineWidth = 1; c.beginPath();
    if (vert) { c.moveTo(x0, lerp(my, y0, k)); c.lineTo(x0, lerp(my, y1, k)); c.moveTo(x0 - 4, y0); c.lineTo(x0 + 4, y0); c.moveTo(x0 - 4, y1); c.lineTo(x0 + 4, y1); } else { c.moveTo(lerp(mx, x0, k), y0); c.lineTo(lerp(mx, x1, k), y0); c.moveTo(x0, y0 - 4); c.lineTo(x0, y0 + 4); c.moveTo(x1, y0 - 4); c.lineTo(x1, y0 + 4); }
    c.stroke(); c.font = `600 ${small ? 11 : 13}px Gabarito, sans-serif`; c.textBaseline = 'middle'; const s = label ?? String(Math.round(L));
    if (vert) { c.textAlign = side < 0 ? 'right' : 'left'; c.fillText(s, x0 + (side < 0 ? -9 : 9), my + 0.5); } else { c.textAlign = 'center'; c.fillText(s, mx, y0 + (side < 0 ? -10 : 11)); }
    c.restore();
  }
  tag(x, y, w, h, a) {
    if (a < 0.02) return; const c = this.c; c.save(); c.globalAlpha = a; c.strokeStyle = RED; c.lineWidth = 1.5; c.strokeRect(x, y, w, h); c.fillStyle = 'rgba(240,36,90,.08)'; c.fillRect(x, y, w, h);
    const s = `${Math.round(w)} x ${Math.round(h)}`; c.font = '600 12px Gabarito, sans-serif'; const tw = c.measureText(s).width + 12, ty = y + h + 5; c.fillStyle = RED; c.beginPath(); c.roundRect(x + w / 2 - tw / 2, ty, tw, 19, 4); c.fill(); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, x + w / 2, ty + 10); c.restore();
  }
}
