/*
 * What the way you move gives away. Pure arithmetic on pointer positions and times (seconds): no page in here, so
 * tools/betray-test.mjs can feed it invented hands. It keeps everything in memory and forgets it with the page.
 */
export const MM = 25.4 / 96;                       // a CSS pixel is meant to be 1/96 inch; on a real screen that is only roughly true, so lengths are guesses
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Watcher {
  constructor({ mm = MM } = {}) { this.mm = mm; this.reset(0); }
  reset(t) {
    Object.assign(this, { t0: t, path: [], metres: 0, top: 0, first: null, last: null, lastMove: t, stops: [], still: null, shake: 0, shakeN: 0, lean: 0, leanN: 0, touches: [0, 0], away: 0, awaySum: 0, words: new Map(), stroke: [], win: [], topAt: t, shook: false, flips: [], way: 0, rounds: 0, turn: 0, head: null });
  }
  /** A new position. Returns nothing; read the fields. */
  move(x, y, t) {
    const l = this.last; if (this.first === null) this.first = t; this.lastMove = t;
    if (!l) { this.last = { x, y, t }; this.path.push([x, y, t]); this.still = { x, y, t }; return; }
    const dx = x - l.x, dy = y - l.y, d = Math.hypot(dx, dy), dt = Math.max(1e-3, t - l.t); if (d === 0) return;
    if (d < 900) this.metres += d * this.mm / 1000;
    /* speed over the last tenth of a second, so one late event does not make a record */
    const w = this.win; w.push([x, y, t, d]); while (w.length > 2 && t - w[0][2] > 0.1) w.shift(); if (w.length > 3) { const span = t - w[0][2]; let s = 0; for (let i = 1; i < w.length; i++) s += w[i][3]; if (span > 0.045) { const v = s / span, kmh = v * this.mm * 3.6e-3; if (kmh > this.top) { this.top = kmh; this.topAt = t; } this.speed = v; } }
    /* the shake: how far the middle of three nearby points lies off the line between the outer two, while moving slowly */
    if (w.length > 4) { const a = w[w.length - 5], b = w[w.length - 3], c = w[w.length - 1], v = Math.hypot(c[0] - a[0], c[1] - a[1]) / Math.max(1e-3, c[2] - a[2]); if (v > 15 && v < 260) { const e = Math.hypot(b[0] - (a[0] + c[0]) / 2, b[1] - (a[1] + c[1]) / 2); this.shake += e * e; this.shakeN++; } }
    /* back and forth, six times in a second and a bit: somebody shakes it. Round and round: somebody draws circles */
    const way = Math.sign(dx); if (way && Math.abs(dx) / dt > 500) { if (this.way && way !== this.way) { this.flips.push(t); while (t - this.flips[0] > 1.2) this.flips.shift(); if (this.flips.length >= 6) this.shook = true; } this.way = way; }
    if (d > 2) { const a = Math.atan2(dy, dx); if (this.head !== null) { let q = a - this.head; if (q > Math.PI) q -= 2 * Math.PI; else if (q < -Math.PI) q += 2 * Math.PI; this.turn = Math.abs(q) > 1.6 ? 0 : this.turn * Math.exp(-dt * 0.12) + q; this.rounds = Math.max(this.rounds, Math.abs(this.turn) / (2 * Math.PI)); } this.head = a; }
    /* the arm is a compass: strokes bend around the elbow, which is to the right for a right hand */
    const s = this.stroke; if (dt > 0.12) s.length = 0; s.push([x, y]); if (s.length > 5 && Math.hypot(x - s[0][0], y - s[0][1]) > 260) { this.bend(s); s.length = 0; }
    if (this.still && Math.hypot(x - this.still.x, y - this.still.y) > 14) { const len = t - this.still.t; if (len > 0.7) this.stops.push({ x: this.still.x, y: this.still.y, s: len }); this.still = { x, y, t }; }
    const p = this.path.at(-1); if (Math.hypot(x - p[0], y - p[1]) > 3 || t - p[2] > 0.25) this.path.push([x, y, t]); this.last = { x, y, t };
  }
  /** Which side of a stroke its circle has its centre on. */
  bend(s) {
    const a = s[0], b = s[s.length >> 1], c = s.at(-1), D = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1])); if (Math.abs(D) < 1e-3) return;
    const q = (p) => p[0] * p[0] + p[1] * p[1], cx = (q(a) * (b[1] - c[1]) + q(b) * (c[1] - a[1]) + q(c) * (a[1] - b[1])) / D, cy = (q(a) * (c[0] - b[0]) + q(b) * (a[0] - c[0]) + q(c) * (b[0] - a[0])) / D, r = Math.hypot(b[0] - cx, b[1] - cy);
    if (r > 6000 || r < 260 || cy < b[1]) return; this.lean += clamp((cx - b[0]) / r, -1, 1); this.leanN++;                       // only arcs around a point below the hand can come from an arm
  }
  touch(x, width) { this.touches[x > width / 2 ? 1 : 0]++; }
  /** The pointer rests on a word for a while. */
  read(word, dt) { if (word) this.words.set(word, (this.words.get(word) || 0) + dt); }
  leave(t) { this.gone = t; }
  back(t) { if (this.gone === undefined) return 0; const s = t - this.gone; this.gone = undefined; this.away++; this.awaySum += s; this.last = null; this.stroke.length = 0; this.win.length = 0; return s; }

  /** Nearly nine in ten people are right-handed; the bends of the strokes, or the side of the taps, only nudge that. */
  hand() {
    let odds = Math.log(0.89 / 0.11); if (this.leanN) odds += clamp(this.lean / Math.sqrt(this.leanN) * 0.9, -3.2, 1.4); const [l, r] = this.touches; if (l + r > 2) odds += clamp((r - l) / Math.sqrt(l + r) * 0.8, -3, 1.4);
    const p = 1 / (1 + Math.exp(-odds)); return { side: p >= 0.5 ? 'right' : 'left', sure: Math.min(97, Math.round(Math.max(p, 1 - p) * 100)), known: this.leanN + l + r };
  }
  /** Shake in millimetres, once there has been enough slow movement to say. */
  tremor() { return this.shakeN < 40 ? null : Math.sqrt(this.shake / this.shakeN) * this.mm * 1.22; }
  favourites(n = 3) { return [...this.words].filter(([, s]) => s > 0.6).sort((a, b) => b[1] - a[1]).slice(0, n); }
}

/** Something with the same speed, for people who do not think in kilometres per hour. */
export const pace = (kmh) => (kmh < 0.3 ? 'A tortoise does that.' : kmh < 1 ? 'A toddler would win.' : kmh < 3.5 ? 'A slow walk.' : kmh < 7 ? 'A brisk walk.' : kmh < 14 ? 'A jog.' : 'A sprint.');
export const secs = (s) => (s < 10 ? `${s.toFixed(1)} s` : s < 90 ? `${Math.round(s)} s` : `${Math.round(s / 60)} min`);
export const metres = (m) => (m < 1 ? `${Math.round(m * 100)} cm` : `${m.toFixed(1)} m`);
