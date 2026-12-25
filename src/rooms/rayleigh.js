/*
 * RAYLEIGH: this page is full of water.
 * The water is up to 26,000 particles. A grid keeps its volume (FLIP: Zhu and Bridson 2005), the letters are rigid
 * bodies that push it aside and float on it. The picture treats the window as the front glass of a real tank: every
 * pixel looks through it, bends at the water, and lands on a sheet of graph paper on the far wall.
 * All lengths are CSS pixels, y points up, the floor is y = 0.
 */
import { Stage, calm, CAP, device } from '../engine/stage.js';
import { room, start, el } from '../engine/frame.js';
import { context, Program, pass, texture, target, GLSL } from '../engine/gl.js';
import { clamp, lerp, rng, smooth, hexLinear, TAU, upright } from '../engine/math.js';
import { GLYPHS } from '../glyphs.js';

/* sim:start ------------------------------------------------------- the letters */
const GS = 128, GU = 140;                       // distance grid of a letter: texels across, glyph units across
const REST = 3.2075;                            // particles in a full cell

/** A glyph outline as points, y up, centred on its box. */
function trace(d, w) {
  const tok = d.match(/[MLHVAZ]|-?\d*\.?\d+/g), out = []; let x = 0, y = 0, i = 0, c = '';
  const to = (a, b) => { x = a; y = b; out.push([a - w / 2, 50 - b]); };
  while (i < tok.length) {
    if (/[A-Z]/.test(tok[i])) c = tok[i++];
    if (c === 'Z') continue;
    if (c === 'M' || c === 'L') { const a = +tok[i++]; to(a, +tok[i++]); } else if (c === 'H') to(+tok[i++], y); else if (c === 'V') to(x, +tok[i++]);
    else if (c === 'A') {
      let rx = +tok[i++], ry = +tok[i++]; i++; const la = +tok[i++], sw = +tok[i++], nx = +tok[i++], ny = +tok[i++], x0 = x, y0 = y;
      const dx = (x0 - nx) / 2, dy = (y0 - ny) / 2, L = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry); if (L > 1) { rx *= Math.sqrt(L); ry *= Math.sqrt(L); }
      const q = Math.max(0, (rx * rx * ry * ry - rx * rx * dy * dy - ry * ry * dx * dx) / (rx * rx * dy * dy + ry * ry * dx * dx)), k = (la === sw ? -1 : 1) * Math.sqrt(q);
      const cx = k * rx * dy / ry, cy = -k * ry * dx / rx, a0 = Math.atan2((dy - cy) / ry, (dx - cx) / rx); let da = Math.atan2((-dy - cy) / ry, (-dx - cx) / rx) - a0;
      if (!sw && da > 0) da -= TAU; if (sw && da < 0) da += TAU;
      const n = Math.max(4, Math.ceil(Math.abs(da) * 9)); for (let s = 1; s <= n; s++) { const a = a0 + da * s / n; to(cx + (x0 + nx) / 2 + Math.cos(a) * rx, cy + (y0 + ny) / 2 + Math.sin(a) * ry); }
      x = nx; y = ny;
    }
  }
  return out;
}

/** What a letter is made of: distance grid, outline, area, centre. One per character. */
const SHAPES = {};
function shape(ch) {
  if (SHAPES[ch]) return SHAPES[ch];
  const g = GLYPHS[ch], poly = trace(g.d, g.w).filter((p, i, a) => { const q = a[(i + a.length - 1) % a.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-3; }), n = poly.length, sdf = new Float32Array(GS * GS);
  const at = (x, y) => {
    let d = 1e9, inside = false;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const [ax, ay] = poly[j], [bx, by] = poly[i], ex = bx - ax, ey = by - ay, t = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey));
      d = Math.min(d, Math.hypot(x - ax - ex * t, y - ay - ey * t));
      if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
    }
    return inside ? -d : d;
  };
  for (let j = 0; j < GS; j++) for (let i = 0; i < GS; i++) sdf[j * GS + i] = at(((i + 0.5) / GS - 0.5) * GU, ((j + 0.5) / GS - 0.5) * GU);
  /* points along the outline, every five units */
  const edge = [];
  for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.round(L / 5)); for (let k = 0; k < m; k++) edge.push([lerp(a[0], b[0], k / m), lerp(a[1], b[1], k / m)]); }
  const dots = [], st = 2, inner = []; let cx = 0, cy = 0;
  for (let y = -59; y < 60; y += st) for (let x = -59; x < 60; x += st) if (at(x, y) < 0) { dots.push([x, y]); cx += x; cy += y; }
  cx /= dots.length; cy /= dots.length;
  for (let y = -50; y < 56; y += 9) for (let x = -52; x < 56; x += 9) if (at(x, y) < -2) inner.push([x, y]);
  return (SHAPES[ch] = { ch, w: g.w, poly, edge, inner, dots, sdf, area: dots.length * st * st, cx, cy, at });
}

class Letter {
  constructor(ch, scale, { keel = 9, lean = 0, density = 0.5 } = {}) {
    const S = (this.S = shape(ch)); this.ch = ch; this.k = scale;
    /* the part under water when it floats upright: the weight hangs just below the middle of that, so it rights itself */
    const n = Math.round(S.dots.length * density); let ox = 0, oy = 0; for (let i = 0; i < n; i++) { ox += S.dots[i][0]; oy += S.dots[i][1]; }
    this.ox = ox / n + lean; this.oy = oy / n - keel; this.float = -(S.dots[n - 1][1] - this.oy) * scale;   // height of the centre of mass over the waterline
    let rr = 0; for (const [x, y] of S.dots) rr += (x - this.ox) ** 2 + (y - this.oy) ** 2;
    this.area = S.area * scale * scale; this.rho = density; this.m = this.area * density; this.f0 = this.f1 = 0; this.I = this.m * rr / S.dots.length * scale * scale;
    this.x = 0; this.y = 0; this.a = 0; this.vx = 0; this.vy = 0; this.w = 0; this.c = 1; this.s = 0; this.sub = 0;
    this.edge = Float32Array.from(S.edge.flatMap(([x, y]) => [(x - this.ox) * scale, (y - this.oy) * scale]));
    this.inner = Float32Array.from(S.inner.flatMap(([x, y]) => [(x - this.ox) * scale, (y - this.oy) * scale]));
    this.rad = 0; for (let i = 0; i < this.edge.length; i += 2) this.rad = Math.max(this.rad, Math.hypot(this.edge[i], this.edge[i + 1]));
    this.q = GS / GU / scale; this.gx = 0; this.gy = 0; this.held = false;
  }
  turn() { this.c = Math.cos(this.a); this.s = Math.sin(this.a); }
  /** distance to the letter in pixels, negative inside; with grad it also leaves the outward direction in gx, gy */
  dist(X, Y, grad = false) {
    const dx = X - this.x, dy = Y - this.y, G = this.S.sdf, k = this.q, lx = dx * this.c + dy * this.s, ly = -dx * this.s + dy * this.c;
    const tx = lx * k + (this.ox / GU + 0.5) * GS - 0.5, ty = ly * k + (this.oy / GU + 0.5) * GS - 0.5;
    const ux = tx < 0 ? 0 : tx > GS - 1.001 ? GS - 1.001 : tx, uy = ty < 0 ? 0 : ty > GS - 1.001 ? GS - 1.001 : ty;
    const i = ux | 0, j = uy | 0, fx = ux - i, fy = uy - j, c = j * GS + i, a = G[c], b = G[c + 1], d = G[c + GS], e = G[c + GS + 1];
    let v = (a + (b - a) * fx) * (1 - fy) + (d + (e - d) * fx) * fy;
    if (grad) { const gx = (b - a) * (1 - fy) + (e - d) * fy, gy = (d - a) * (1 - fx) + (e - b) * fx, L = Math.sqrt(gx * gx + gy * gy) + 1e-6; this.gx = (gx * this.c - gy * this.s) / L; this.gy = (gx * this.s + gy * this.c) / L; }
    v *= this.k; if (ux !== tx || uy !== ty) v += Math.hypot(tx - ux, ty - uy) / k;
    return v;
  }
  /** middle of the glyph box in the world */
  get bx() { return this.x + (-this.ox * this.c + this.oy * this.s) * this.k; }
  get by() { return this.y + (-this.ox * this.s - this.oy * this.c) * this.k; }
}

/* ---------------------------------------------------------------- the water */
class Water {
  constructor(W, H, cell, max) {
    const cols = Math.max(24, Math.round(W / cell)), h = W / cols;
    this.W = W; this.H = H; this.h = h; this.nx = cols + 2; this.ny = Math.ceil((H * 1.25) / h) + 2; this.top = (this.ny - 3) * h;
    const n = this.nx * this.ny, f = () => new Float32Array(n), q = () => new Float32Array(max);
    this.u = f(); this.v = f(); this.u0 = f(); this.v0 = f(); this.wu = f(); this.wv = f(); this.bu = f(); this.bv = f();
    this.p = f(); this.rho = f(); this.dens = f(); this.fill = f(); this.rhs = f(); this.dia = f(); this.bulk = f(); this.tmp = f();
    this.solid = f(); this.sf = [f(), f()]; this.near = f(); this.mass = f(); this.room = f(); this.mom = f();
    this.wet = new Uint8Array(n); this.own = new Uint8Array(n); this.list = new Int32Array(n); this.runs = new Int32Array(n); this.face = new Int32Array(n * 2); this.part = new Float32Array(n * 2); this.dark = new Int32Array(n);
    this.max = max; this.n = 0; this.x = q(); this.y = q(); this.vx = q(); this.vy = q(); this.foam = q(); this.spare = [q(), q(), q(), q(), q()];
    this.r = 0.3 * h; this.gap = 2 * this.r; this.hs = 1 / (2.2 * this.r); this.hx = Math.ceil(W * this.hs) + 3; this.hy = Math.ceil((this.top + 4 * h) * this.hs) + 3;
    this.first = new Int32Array(this.hx * this.hy + 4); this.cell = new Int32Array(max);
    this.bu0 = f(); this.bv0 = f(); for (let j = 0; j < this.ny; j++) for (let i = 0, c = j * this.nx; i < this.nx; i++, c++) { this.bu0[c] = i <= 1 || i >= this.nx - 1 || j === 0 ? 0 : 1; this.bv0[c] = j <= 1 || i === 0 || i === this.nx - 1 ? 0 : 1; }
    this.hole = { x: W * 0.66, r: 26, open: false }; this.lost = 0; this.dt0 = 0; this.energy = 0; this.hit = 0; this.rand = rng(3);
  }
  get level() { return this.n * this.h * this.h / REST / this.W; }
  add(x, y, vx = 0, vy = 0) { if (this.n >= this.max) return false; const i = this.n++; this.x[i] = x; this.y[i] = y; this.vx[i] = vx; this.vy[i] = vy; this.foam[i] = 0; return true; }
  fillTo(level, letters = []) {
    const dx = this.gap, dy = dx * 0.866, r = this.r; let row = 0;
    for (let y = r; y < level; y += dy, row++) for (let x = r + (row & 1) * r; x < this.W - r * 0.6; x += dx) if (!letters.some((b) => b.dist(x, y) < r)) this.add(x + (this.rand() - 0.5) * 0.2, y);
  }

  /** the same water at the same moment, made of fewer and bigger drops, for a processor that cannot keep up */
  coarser(k, letters) {
    const w = new Water(this.W, this.H, this.h * k, this.max), { nx, ny, h, r } = w, [N, U, V, F] = [0, 0, 0, 0].map(() => new Float32Array(nx * ny)), solid = letters.filter((b) => !b.out); let row = 0;
    Object.assign(w.hole, this.hole); w.energy = this.energy; w.lost = this.lost;
    const cell = (x, y) => clamp((y / h | 0) + 1, 1, ny - 2) * nx + clamp((x / h | 0) + 1, 1, nx - 2), put = (x, y, vx, vy, f) => { if (w.add(x, y, vx, vy)) w.foam[w.n - 1] = f; };
    for (let i = 0; i < this.n; i++) {
      const x = this.x[i], y = this.y[i], c = cell(x, y); N[c]++; U[c] += this.vx[i]; V[c] += this.vy[i]; F[c] += this.foam[i];
      if (this.wetness(x, y) < 0.5 && this.rand() * k * k < 1) put(x, y, this.vx[i], this.vy[i], this.foam[i]);            // drops in the air
    }
    for (let y = r; y < this.top; y += w.gap * 0.866, row++) for (let x = r + (row & 1) * r; x < this.W - r * 0.6; x += w.gap) {
      if (this.wetness(x, y) < 0.5 || solid.some((b) => b.dist(x, y) < r)) continue;
      const c = cell(x, y), m = 1 / Math.max(1, N[c]); put(x + (this.rand() - 0.5) * 0.2, y, U[c] * m, V[c] * m, F[c] * m);
    }
    return w;
  }

  /** put the particles in order of place, so neighbours are neighbours in memory too, then keep them one gap apart */
  spread() {
    const { n, first, cell, hx, hy, hs, gap } = this, g2 = gap * gap, cells = hx * hy, { x, y, vx, vy, foam } = this, [X, Y, VX, VY, F] = this.spare;
    first.fill(0);
    for (let i = 0; i < n; i++) { let a = (x[i] * hs | 0) + 1, b = (y[i] * hs | 0) + 1; if (a < 1) a = 1; else if (a > hx - 2) a = hx - 2; if (b < 1) b = 1; else if (b > hy - 2) b = hy - 2; first[(cell[i] = b * hx + a)]++; }
    let s = 0; for (let c = 0; c < cells; c++) { s += first[c]; first[c] = s; } first[cells] = first[cells + 1] = first[cells + 2] = s;
    for (let i = n - 1; i >= 0; i--) { const k = --first[cell[i]]; X[k] = x[i]; Y[k] = y[i]; VX[k] = vx[i]; VY[k] = vy[i]; F[k] = foam[i]; }
    this.x = X; this.y = Y; this.vx = VX; this.vy = VY; this.foam = F; this.spare = [x, y, vx, vy, foam];
    for (let c = hx, end = cells - hx; c < end; c++) {
      const from = first[c], to = first[c + 1]; if (from === to) continue;
      const e1 = first[c + 2], s2 = first[c + hx - 1], e2 = first[c + hx + 2];
      for (let i = from; i < to; i++) {
        let px = X[i], py = Y[i];
        for (let j = i + 1; j < e1; j++) { const dx = X[j] - px, dy = Y[j] - py, d2 = dx * dx + dy * dy; if (d2 < g2 && d2 > 0) { const d = Math.sqrt(d2), m = 0.5 * (gap - d) / d, mx = dx * m, my = dy * m; px -= mx; py -= my; X[j] += mx; Y[j] += my; } }
        for (let j = s2; j < e2; j++) { const dx = X[j] - px, dy = Y[j] - py, d2 = dx * dx + dy * dy; if (d2 < g2 && d2 > 0) { const d = Math.sqrt(d2), m = 0.5 * (gap - d) / d, mx = dx * m, my = dy * m; px -= mx; py -= my; X[j] += mx; Y[j] += my; } }
        X[i] = px; Y[i] = py;
      }
    }
  }

  /** which cells and faces the letters take up, and how much of each */
  block(letters) {
    const { nx, ny, h, bu, bv, solid, sf: [su, sv], own, face, part, near, dark, hole } = this, inv = 1 / h; let m = 0, nd = 0;
    bu.set(this.bu0); bv.set(this.bv0); solid.fill(0); su.fill(0); sv.fill(0); own.fill(0);
    if (hole.open) for (let i = 1; i < nx - 1; i++) bv[nx + i] = clamp((hole.r - Math.abs((i - 0.5) * h - hole.x)) * inv + 0.5);
    for (let k = 0; k < letters.length; k++) {
      const b = letters[k], R = b.rad + h * 1.6; b.f0 = b.f1 = m; if (b.out) continue;
      const i0 = Math.max(1, Math.floor((b.x - R) * inv) + 1), i1 = Math.min(nx - 2, Math.ceil((b.x + R) * inv) + 1), j0 = Math.max(1, Math.floor((b.y - R) * inv) + 1), j1 = Math.min(ny - 2, Math.ceil((b.y + R) * inv) + 1);
      for (let j = j0 - 1; j <= j1; j++) for (let i = i0 - 1; i <= i1; i++) near[j * nx + i] = b.dist((i - 0.5) * h, (j - 0.5) * h) * inv;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const c = j * nx + i, d = near[c]; if (d > 1.5) continue;
        if (!own[c]) { own[c] = k + 1; dark[nd++] = c; } else if (d < letters[own[c] - 1].dist((i - 0.5) * h, (j - 0.5) * h) * inv) own[c] = k + 1;
        if (d < 1) solid[c] = Math.min(1, solid[c] + (d <= -1 ? 1 : 0.5 - d + d * Math.abs(d) * 0.5));
        let q = Math.min(1 - su[c], 0.5 - (d + near[c - 1]) * 0.5); if (q > 0 && bu[c] > 0) { su[c] += q; face[m] = c; part[m++] = q; }
        q = Math.min(1 - sv[c], 0.5 - (d + near[c - nx]) * 0.5); if (q > 0 && bv[c] > 0) { sv[c] += q; face[m] = -c - 1; part[m++] = q; }
      }
      b.f1 = m;
    }
    this.nd = nd;
  }

  step(dt, gx, gy, letters, iters = 34) {
    const { nx, ny, h, u, v, u0, v0, wu, wv, bu, bv, p, rho, dens, rhs, dia, wet, list, runs, own, face, part, solid, sf: [su, sv], mass, room, mom, W, top, r, hole } = this, inv = 1 / h, lo = r * 0.4, hi = W - lo;
    for (let i = 0; i < this.n; i++) if (this.y[i] < -h * 0.4) { if (!hole.open) { this.y[i] = lo; this.vy[i] = 0; continue; } const l = --this.n; this.x[i] = this.x[l]; this.y[i] = this.y[l]; this.vx[i] = this.vx[l]; this.vy[i] = this.vy[l]; this.foam[i] = this.foam[l]; this.lost++; i--; }
    this.spread(); this.block(letters);
    /* 1. stay out of the walls and the letters, and fall */
    const n = this.n, { x, y, vx, vy, foam } = this; let hit = 0;
    for (let i = 0; i < n; i++) {
      vx[i] += gx * dt; vy[i] += gy * dt;
      if (x[i] < lo) { x[i] = lo; if (vx[i] < 0) vx[i] = 0; } else if (x[i] > hi) { x[i] = hi; if (vx[i] > 0) vx[i] = 0; }
      if (y[i] > top) { y[i] = top; if (vy[i] > 0) vy[i] = 0; }
      if (y[i] < lo && !(hole.open && Math.abs(x[i] - hole.x) < hole.r)) { y[i] = lo; if (vy[i] < 0) vy[i] = 0; }
      const k = own[((y[i] * inv | 0) + 1) * nx + (x[i] * inv | 0) + 1]; if (k === 0) continue;
      const b = letters[k - 1], d = b.dist(x[i], y[i], true); if (d >= r) continue;
      const px = b.gx, py = b.gy; x[i] += px * (r - d); y[i] += py * (r - d);
      const rx = b.vx - b.w * (y[i] - b.y) - vx[i], ry = b.vy + b.w * (x[i] - b.x) - vy[i], q = rx * px + ry * py;
      if (q > 0) { vx[i] += px * q; vy[i] += py * q; if (q > 260) { foam[i] = Math.min(1, foam[i] + q * 0.0011); hit += q; } }
      if (x[i] < lo) x[i] = lo; else if (x[i] > hi) x[i] = hi; if (y[i] < lo) y[i] = lo; else if (y[i] > top) y[i] = top;
    }
    this.hit = Math.max(this.hit * 0.9, hit);
    /* 2. particles tell the grid how the water moves */
    u.fill(0); v.fill(0); wu.fill(0); wv.fill(0); rho.fill(0);
    for (let i = 0; i < n; i++) {
      const X = x[i] * inv + 1, Y = y[i] * inv + 1, Xc = X < 1.5 ? 1 : X > nx - 1.5 ? nx - 2 : X - 0.5, Yc = Y < 1.5 ? 1 : Y - 0.5, a = X | 0, b = Y | 0, ac = Xc | 0, bc = Yc | 0, fx = X - a, fy = Y - b, gx1 = Xc - ac, gy1 = Yc - bc, ex = 1 - fx, ey = 1 - fy, hx1 = 1 - gx1, hy1 = 1 - gy1, U = vx[i], V = vy[i];
      let c = bc * nx + a, w = ex * hy1; u[c] += w * U; wu[c] += w; w = fx * hy1; u[c + 1] += w * U; wu[c + 1] += w; c += nx; w = ex * gy1; u[c] += w * U; wu[c] += w; w = fx * gy1; u[c + 1] += w * U; wu[c + 1] += w;
      c = b * nx + ac; w = hx1 * ey; v[c] += w * V; wv[c] += w; w = gx1 * ey; v[c + 1] += w * V; wv[c + 1] += w; c += nx; w = hx1 * fy; v[c] += w * V; wv[c] += w; w = gx1 * fy; v[c + 1] += w * V; wv[c + 1] += w;
      c = bc * nx + ac; rho[c] += hx1 * hy1; rho[c + 1] += gx1 * hy1; rho[c + nx] += hx1 * gy1; rho[c + nx + 1] += gx1 * gy1;
    }
    for (let c = 0, e = nx * ny; c < e; c++) { if (wu[c] > 0) u[c] /= wu[c]; if (wv[c] > 0) v[c] /= wv[c]; }
    /* 3. a letter is a rigid patch of lighter water: it shares its momentum with the faces it covers */
    const nf = letters.length ? letters[letters.length - 1].f1 : 0;
    const mix = (on, F, wf, sF, bF) => {
      for (let i = 0; i < nf; i++) { const c = on(face[i]); if (c < 0) continue; const w = Math.min(wf[c] / REST, 1 - sF[c]); mass[c] = room[c] = w; mom[c] = w * F[c]; }
      for (let k = 0; k < letters.length; k++) { const b = letters[k]; for (let i = b.f0; i < b.f1; i++) { const c = on(face[i]); if (c < 0) continue; const q = part[i], V = F === u ? b.vx - b.w * (((c / nx | 0) - 0.5) * h - b.y) : b.vy + b.w * ((c % nx - 0.5) * h - b.x); mass[c] += q * b.rho; room[c] += q; mom[c] += q * b.rho * V; } }
      for (let i = 0; i < nf; i++) { const c = on(face[i]); if (c < 0) continue; F[c] = mom[c] / mass[c]; bF[c] = room[c] / mass[c]; }
    };
    mix((c) => c, u, wu, su, bu); mix((c) => -c - 1, v, wv, sv, bv);
    for (let c = 0, e = nx * ny; c < e; c++) { u0[c] = u[c]; v0[c] = v[c]; }
    /* cells that are full, and how badly each one wants to grow */
    const scale = this.dt0 ? dt / this.dt0 : 1; this.dt0 = dt; let m = 0, nr = 0;
    for (let j = ny - 2; j >= 1; j--) { let run = -1; for (let i = 1, c = j * nx + 1; i < nx - 1; i++, c++) {
      const q = rho[c] / REST + solid[c]; dens[c] = q;
      if (q >= 0.5) { wet[c] = 1; list[m++] = c; p[c] *= scale; if (run < 0) run = c; } else { wet[c] = 0; p[c] = 0; if (run >= 0) { runs[nr++] = run; runs[nr++] = c; run = -1; } }
    } if (run >= 0) { runs[nr++] = run; runs[nr++] = j * nx + nx - 1; } }
    this.m = m; const slack = h * 7;
    for (let k = 0; k < m; k++) {
      const c = list[k], L = bu[c], R = bu[c + 1], B = bv[c], T = bv[c + nx], q = dens[c];
      let dv = (R > 0 ? u[c + 1] : 0) - (L > 0 ? u[c] : 0) + (T > 0 ? v[c + nx] : 0) - (B > 0 ? v[c] : 0); if (q > 1.05) dv -= Math.min(q - 1.05, 0.7) * slack;
      let g = 0;
      g += wet[c - 1] ? L : L / clamp((q - 0.5) / (q - dens[c - 1]), 0.22, 1); g += wet[c + 1] ? R : R / clamp((q - 0.5) / (q - dens[c + 1]), 0.22, 1);
      g += wet[c - nx] ? B : B / clamp((q - 0.5) / (q - dens[c - nx]), 0.22, 1); g += wet[c + nx] ? T : T / clamp((q - 0.5) / (q - dens[c + nx]), 0.22, 1);
      rhs[c] = -dv; dia[c] = g > 1e-4 ? 1.86 / g : 0;                                    // 1.86: over-relaxation
    }
    /* 4. the pressure that keeps every cell's volume: Gauss-Seidel, starting from the last answer */
    for (let it = 0; it < iters; it++) {
      if (it & 1) for (let k = nr - 2; k >= 0; k -= 2) { let q = p[runs[k + 1]]; for (let c = runs[k + 1] - 1, e = runs[k]; c >= e; c--) p[c] = q = -0.86 * p[c] + (rhs[c] + bu[c] * p[c - 1] + bu[c + 1] * q + bv[c] * p[c - nx] + bv[c + nx] * p[c + nx]) * dia[c]; }
      else for (let k = 0; k < nr; k += 2) { let left = p[runs[k] - 1];
        for (let c = runs[k], e = runs[k + 1]; c < e; c++) {
          const around = bu[c] * left + bu[c + 1] * p[c + 1]
            + bv[c] * p[c - nx] + bv[c + nx] * p[c + nx];
          p[c] = left = -0.86 * p[c]
            + (around + rhs[c]) * dia[c];
        }
      }
    }
    for (let k = 0; k < m; k++) {
      const c = list[k], P = p[c], q = dens[c];
      if (bu[c]) u[c] -= bu[c] * (wet[c - 1] ? P - p[c - 1] : P / clamp((q - 0.5) / (q - dens[c - 1]), 0.22, 1));
      if (bv[c]) v[c] -= bv[c] * (wet[c - nx] ? P - p[c - nx] : P / clamp((q - 0.5) / (q - dens[c - nx]), 0.22, 1));
      if (!wet[c + 1] && bu[c + 1]) u[c + 1] += bu[c + 1] * P / clamp((q - 0.5) / (q - dens[c + 1]), 0.22, 1);
      if (!wet[c + nx] && bv[c + nx]) v[c + nx] += bv[c + nx] * P / clamp((q - 0.5) / (q - dens[c + nx]), 0.22, 1);
    }
    for (let j = 0; j < ny; j++) { const c = j * nx; u[c + 1] = 0; u[c + nx - 1] = 0; }
    for (let i = 0; i < nx; i++) if (bv[nx + i] < 1) v[nx + i] *= bv[nx + i];
    /* what the water did to each letter, summed up as one push and one twist */
    for (let k = 0; k < letters.length; k++) {
      const b = letters[k]; if (b.out) continue; let jx = 0, jy = 0, jw = 0, mx = 0, my = 0;
      for (let i = b.f0; i < b.f1; i++) { const c = face[i], q = part[i]; if (c >= 0) { const Y = ((c / nx | 0) - 0.5) * h - b.y, d = (u[c] - b.vx + b.w * Y) * q; jx += d; jw -= Y * d; mx += q; } else { const e = -c - 1, X = (e % nx - 0.5) * h - b.x, d = (v[e] - b.vy - b.w * X) * q; jy += d; jw += X * d; my += q; } }
      if (mx > 0) b.vx += jx / Math.max(mx, b.area * inv * inv * 0.8); if (my > 0) b.vy += jy / Math.max(my, b.area * inv * inv * 0.8); b.w += jw * b.rho * h * h / b.I;
      for (let i = b.f0; i < b.f1; i++) { const c = face[i], q = part[i]; if (c >= 0) u[c] += (b.vx - b.w * (((c / nx | 0) - 0.5) * h - b.y) - u[c]) * q; else { const e = -c - 1; v[e] += (b.vy + b.w * ((e % nx - 0.5) * h - b.x) - v[e]) * q; } }
    }
    /* 5. the grid tells the particles, and carries them along */
    let en = 0; const fade = Math.exp(-dt * 1.1);
    for (let i = 0; i < n; i++) {
      const X = x[i] * inv + 1, Y = y[i] * inv + 1, Xc = X < 1.5 ? 1 : X > nx - 1.5 ? nx - 2 : X - 0.5, Yc = Y < 1.5 ? 1 : Y - 0.5, a = X | 0, b = Y | 0, ac = Xc | 0, bc = Yc | 0, fx = X - a, fy = Y - b, gx1 = Xc - ac, gy1 = Yc - bc, ex = 1 - fx, ey = 1 - fy, hx1 = 1 - gx1, hy1 = 1 - gy1;
      let c = bc * nx + a, w0 = ex * hy1, w1 = fx * hy1, w2 = ex * gy1, w3 = fx * gy1;
      const U = w0 * u[c] + w1 * u[c + 1] + w2 * u[c + nx] + w3 * u[c + nx + 1], dU = U - (w0 * u0[c] + w1 * u0[c + 1] + w2 * u0[c + nx] + w3 * u0[c + nx + 1]);
      c = b * nx + ac; w0 = hx1 * ey; w1 = gx1 * ey; w2 = hx1 * fy; w3 = gx1 * fy;
      const V = w0 * v[c] + w1 * v[c + 1] + w2 * v[c + nx] + w3 * v[c + nx + 1], dV = V - (w0 * v0[c] + w1 * v0[c + 1] + w2 * v0[c + nx] + w3 * v0[c + nx + 1]);
      const s2 = U * U + V * V, keep = 0.93 + 0.055 * Math.min(1, s2 * 2.5e-5);        // calm water smooths itself, fast water keeps its curls
      const nu = keep * (vx[i] + dU) + (1 - keep) * U, nv = keep * (vy[i] + dV) + (1 - keep) * V, jolt = Math.abs(nu - vx[i]) + Math.abs(nv - vy[i]);
      const free = dens[bc * nx + ac] < 0.5; vx[i] = nu; vy[i] = nv; en += s2; x[i] += (free ? nu : U) * dt; y[i] += (free ? nv : V) * dt;
      if (jolt > 150 && dens[bc * nx + ac] < 1.3) foam[i] = Math.min(1, foam[i] + (jolt - 150) * 0.0016);
      foam[i] *= fade;
    }
    this.energy = n ? en / n : 0;
    /* 6. how full each cell is, guessed inside the letters from what surrounds them: that is what floats them */
    const { fill, dark } = this;
    for (let c = nx, e = nx * (ny - 1); c < e; c++) if (solid[c] < 0.1) fill[c] = Math.min(1, dens[c]);
    for (let i = 0; i < nx; i++) fill[i] = fill[nx + i]; for (let j = 0; j < ny; j++) { const c = j * nx; fill[c] = fill[c + 1]; fill[c + nx - 1] = fill[c + nx - 2]; }
    for (let it = 0; it < 6; it++) for (let k = 0; k < this.nd; k++) { const c = dark[it & 1 ? this.nd - 1 - k : k]; if (solid[c] >= 0.1) fill[c] = (fill[c - 1] * 1.5 + fill[c + 1] * 1.5 + fill[c - nx] + fill[c + nx]) * 0.2; }
  }
  /** 0 in air, 1 in water, at any point */
  wetness(X, Y) {
    const { nx, ny, fill } = this, a = clamp(X / this.h + 0.5, 0, nx - 1.001), b = clamp(Y / this.h + 0.5, 0, ny - 1.001), i = a | 0, j = b | 0, fx = a - i, fy = b - j, c = j * nx + i;
    return (fill[c] * (1 - fx) + fill[c + 1] * fx) * (1 - fy) + (fill[c + nx] * (1 - fx) + fill[c + nx + 1] * fx) * fy;
  }
  flow(X, Y, out) { const { nx, ny } = this, i = clamp((X / this.h | 0) + 1, 1, nx - 2), j = clamp((Y / this.h | 0) + 1, 1, ny - 2), c = j * nx + i; out[0] = (this.u[c] + this.u[c + 1]) * 0.5; out[1] = (this.v[c] + this.v[c + nx]) * 0.5; return out; }
  /** height of the surface over a point on the floor */
  surface(X) { const { nx, ny, h, fill } = this, i = clamp((X / h | 0) + 1, 1, nx - 2); let j = 1; while (j < ny - 2 && (fill[j * nx + i] >= 0.5 || fill[(j + 1) * nx + i] >= 0.5)) j++; if (j === 1) return fill[nx + i] * h; const p = fill[(j - 1) * nx + i], q = fill[j * nx + i]; return (j - 1.5 + clamp((p - 0.5) / (p - q + 1e-6))) * h; }
  /** a wide blur of the density: thick water and thin splashes are drawn differently */
  blurBulk(rad = 5) {
    const { nx, ny, fill, tmp, bulk } = this, k = 1 / (2 * rad + 1);
    for (let j = 0; j < ny; j++) { const o = j * nx; let s = 0; for (let i = -rad; i <= rad; i++) s += fill[o + clamp(i, 0, nx - 1)]; for (let i = 0; i < nx; i++) { tmp[o + i] = s * k; s += fill[o + Math.min(nx - 1, i + rad + 1)] - fill[o + Math.max(0, i - rad)]; } }
    for (let i = 0; i < nx; i++) { let s = 0; for (let j = -rad; j <= rad; j++) s += tmp[Math.min(ny - 1, Math.max(0, j)) * nx + i]; for (let j = 0; j < ny; j++) { bulk[j * nx + i] = s * k; s += tmp[Math.min(ny - 1, j + rad + 1) * nx + i] - tmp[Math.max(0, j - rad) * nx + i]; } }
    return bulk;
  }
}

/* ---------------------------------------------------------------- letters move, float and bump */
class Crowd {
  constructor(letters, water) { this.all = letters; this.water = water; this.con = []; this.knock = 0; }
  /** gravity and the finger, before the water has its say */
  push(dt, gx, gy, hand) {
    for (const b of this.all) {
      if (b.out) continue; b.vx += gx * dt; b.vy += gy * dt;
      if (hand && hand.b === b) {                                      // a stiff spring to the finger
        const X = b.c * hand.lx - b.s * hand.ly, Y = b.s * hand.lx + b.c * hand.ly, vx = b.vx - b.w * Y, vy = b.vy + b.w * X, K = 420, C = 34;
        const ax = clamp(K * (hand.x - b.x - X) - C * vx, -24000, 24000), ay = clamp(K * (hand.y - b.y - Y) - C * vy, -24000, 24000), mm = b.m / (1 + b.m * (X * X + Y * Y) / b.I * 0.5);
        b.vx += ax * dt * mm / b.m; b.vy += ay * dt * mm / b.m; b.w += (X * ay - Y * ax) * mm / b.I * dt; b.w *= Math.exp(-dt * 4); b.vx -= gx * dt * 0.9; b.vy -= gy * dt * 0.9;
      }
      const sp = Math.hypot(b.vx, b.vy); if (sp > 2600) { b.vx *= 2600 / sp; b.vy *= 2600 / sp; } b.w = clamp(b.w * Math.exp(-dt * 0.35), -14, 14);
    }
  }
  /** contacts, then move */
  step(dt) {
    const { all, water: wt, con } = this; let m = 0;
    /* contacts */
    const add = (a, b, x, y, nx, ny, d) => { const k = (con[m] ||= {}); m++; k.a = a; k.b = b; k.nx = nx; k.ny = ny; k.d = d; k.ax = x - a.x; k.ay = y - a.y; k.bx = b ? x - b.x : 0; k.by = b ? y - b.y : 0; k.jn = 0; k.jt = 0; };
    const W = wt.W;
    for (const b of all) {
      if (b.out || !(b.x < b.rad + 4 || b.x > W - b.rad - 4 || b.y < b.rad + 4)) continue;
      for (let i = 0; i < b.edge.length; i += 2) { const X = b.x + b.c * b.edge[i] - b.s * b.edge[i + 1], Y = b.y + b.s * b.edge[i] + b.c * b.edge[i + 1]; if (Y < 0) add(b, null, X, Y, 0, 1, -Y); if (X < 0) add(b, null, X, Y, 1, 0, -X); else if (X > W) add(b, null, X, Y, -1, 0, X - W); }
    }
    for (let i = 0; i < all.length; i++) for (let j = 0; j < all.length; j++) {
      const a = all[i], b = all[j]; if (i === j || a.out || b.out || Math.hypot(a.x - b.x, a.y - b.y) > a.rad + b.rad) continue;
      for (let e = 0; e < a.edge.length; e += 2) { const X = a.x + a.c * a.edge[e] - a.s * a.edge[e + 1], Y = a.y + a.s * a.edge[e] + a.c * a.edge[e + 1], dx = X - b.x, dy = Y - b.y; if (dx * dx + dy * dy > b.rad * b.rad) continue; const d = b.dist(X, Y); if (d < 0) { b.dist(X, Y, true); add(a, b, X, Y, b.gx, b.gy, -d); } }
    }
    const lim = m; let knock = 0;
    for (let k = 0; k < lim; k++) { const c = con[k], { a, b } = c, ra = c.ax * c.ny - c.ay * c.nx, rb = b ? c.bx * c.ny - c.by * c.nx : 0, ta = c.ax * c.nx + c.ay * c.ny, tb = b ? c.bx * c.nx + c.by * c.ny : 0;
      const im = 1 / a.m + (b ? 1 / b.m : 0); c.kn = 1 / (im + ra * ra / a.I + (b ? rb * rb / b.I : 0)); c.kt = 1 / (im + ta * ta / a.I + (b ? tb * tb / b.I : 0));
      const vn = (a.vx - a.w * c.ay - (b ? b.vx - b.w * c.by : 0)) * c.nx + (a.vy + a.w * c.ax - (b ? b.vy + b.w * c.bx : 0)) * c.ny; if (-vn > knock) knock = -vn;
      c.bias = Math.min(260, Math.max(0, c.d - 0.6) * 0.16 / dt) + (vn < -90 ? -vn * 0.22 : 0); }
    for (let it = 0; it < 10; it++) for (let k = 0; k < lim; k++) {
      const c = con[k], { a, b, nx, ny } = c; let dx = a.vx - a.w * c.ay, dy = a.vy + a.w * c.ax; if (b) { dx -= b.vx - b.w * c.by; dy -= b.vy + b.w * c.bx; }
      const old = c.jn; c.jn = Math.max(0, old + (c.bias - dx * nx - dy * ny) * c.kn); const j = c.jn - old, mu = 0.35 * c.jn, ot = c.jt; c.jt = clamp(ot - (-dx * ny + dy * nx) * c.kt, -mu, mu); const t = c.jt - ot, jx = nx * j - ny * t, jy = ny * j + nx * t;
      a.vx += jx / a.m; a.vy += jy / a.m; a.w += (c.ax * jy - c.ay * jx) / a.I; if (b) { b.vx -= jx / b.m; b.vy -= jy / b.m; b.w -= (c.bx * jy - c.by * jx) / b.I; }
    }
    if (knock > this.knock) this.knock = knock;
    for (const b of all) { if (b.out) continue; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.w * dt; if (lim && b.sub < 0.2) { const k = Math.exp(-dt * 0.8); b.w *= k; b.vx *= k; } b.turn(); }
  }
}
/* sim:end */

/* ---------------------------------------------------------------- the picture */
const N8 = 8;                                   // most letters in the tank
/* Everything that looks at the water shares this: where it is, and how far the nearest letter is. */
/* every read says which level it wants: without that the Windows compiler unrolls each loop it finds a read in, and a first visitor waited nine seconds for this picture */
const SEE = `
uniform sampler2D tS, tL; uniform vec2 win; uniform float R, M;
vec4 spl(vec2 p){ return textureLod(tS, (p + M) / (win + 2. * M), 0.); }
/* signed distance to the water: every point asks its neighbours where, on average, the drops are */
float phi(vec2 p){ vec4 s = spl(p); return s.z > 2e-3 ? (length(s.xy / s.z) - .25) * R : .75 * R; }
/* which way is out: the amount of water falls off smoothly towards an edge, so its slope is a clean, rounded normal */
vec2 round_(vec2 p, float w, float e){ return -vec2(spl(p + vec2(e, 0)).z - spl(p - vec2(e, 0)).z, spl(p + vec2(0, e)).z - spl(p - vec2(0, e)).z) * R / (2. * e * max(w, .2)); }
float block(vec2 p){ return textureLod(tL, p / win, 0.).x; }`;

const SPLAT_V = `
layout(location=0) in vec4 a; uniform vec2 win; uniform float R, M, px; out float foam;
void main(){ foam = a.z; vec2 q = (a.xy + M) / (win + 2. * M); gl_Position = vec4(q * 2. - 1., 0., 1.); gl_PointSize = 2. * R * px; }`;
const SPLAT_F = `in float foam;
void main(){ vec2 d = gl_PointCoord * 2. - 1.; d.y = -d.y; float r = dot(d, d); if (r > 1.) discard; float w = 1. - r; w *= w * w; o = vec4(d * w, w, w * foam); }`;

const LET_V = `
uniform vec2 win; uniform vec4 box[${N8}]; uniform vec4 org[${N8}]; out vec2 q; flat out int id; flat out float k;
void main(){ id = gl_InstanceID; vec4 b = box[id], g = org[id]; k = g.z; vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; float e = 70. * k + 44.; c *= e;
  q = c / k; vec2 w = b.xy + vec2(b.z * c.x - b.w * c.y, b.w * c.x + b.z * c.y); gl_Position = vec4(w / win * 2. - 1., 0., 1.); }`;
const LET_F = `in vec2 q; flat in int id; flat in float k; uniform sampler2D tG; uniform float rows;
void main(){ vec2 c = clamp(q, -69., 69.); vec2 uv = c / 140. + .5; float d = texture(tG, vec2((uv.x + float(id)) / 8., uv.y)).x + length(q - c); d *= k; if (d > 58.) discard; gl_FragDepth = clamp((d + 60.) / 130., 0., 1.); o = vec4(d, float(id) + 1., q / 100. + .5); }`;

/* Light through a rippled surface, exactly: a sheet of rays, each thin square as bright as it has been squeezed. */
const WEB_V = `
uniform float t, depth; uniform int n; out float lum;
void main(){
  int c = gl_VertexID % 6, i = gl_VertexID / 6; vec2 g = vec2(i % n, i / n) + vec2(c == 1 || c == 2 || c == 4, c == 2 || c == 4 || c == 5);
  vec2 p = g / float(n) * 1.3 - .15, d = vec2(0); float xx = 0., yy = 0., xy = 0.;
  for (int k = 0; k < 13; k++) { float f = float(k); vec2 w = vec2(ivec2(vec2(cos(f * 2.4 + .4), sin(f * 2.4 + .4)) * (2.6 + f * .62) + .5 * sign(cos(vec2(f * 2.4 + .4, f * 2.4 - 1.17))))) * 6.2831853;
    float l = length(w), a = .0125 / (1. + f * .16) / l, s = dot(w, p) + t * sqrt(l) * .34 + f * f * 1.7; d += a * w * cos(s); s = -a * sin(s); xx += s * w.x * w.x; yy += s * w.y * w.y; xy += s * w.x * w.y; }
  float J = (1. + depth * xx) * (1. + depth * yy) - depth * depth * xy * xy; lum = 1. / max(abs(J), .045);
  gl_Position = vec4((p + d * depth) * 2. - 1., 0., 1.); }`;
const WEB_F = `in float lum; void main(){ o = vec4(lum * .5, 0., 0., 1.); }`;

/* The same thing for the big waves: rays of sun bent where they enter, stopped by whatever floats. */
const RAYS_F = `
uniform sampler2D tH, tL; uniform vec2 win; uniform float dx, h, cols, t, amp;
vec2 top(float x){ float c = clamp(x / h + .5, 1., cols), i = floor(c), f = c - i; int n = int(i);
  float a = texelFetch(tH, ivec2(max(n - 1, 1), 0), 0).x, b = texelFetch(tH, ivec2(n, 0), 0).x, d = texelFetch(tH, ivec2(min(n + 1, int(cols)), 0), 0).x, e = texelFetch(tH, ivec2(min(n + 2, int(cols)), 0), 0).x;
  float g = 1. - f; vec2 r = vec2((g*g*g*a + (3.*f*f*f - 6.*f*f + 4.)*b + (3.*g*g*g - 6.*g*g + 4.)*d + f*f*f*e) / 6., (-g*g*a + (3.*f*f - 4.*f)*b + (-3.*g*g + 4.*g)*d + f*f*e) * .5 / h);
  float s1 = x * .105 + t * 1.5, s2 = x * .067 - t * 1.1 + 2., s3 = x * .17 + t * 2.3 + sin(x * .013 + t * .4) * 2.;
  r.y += amp * (.12 * cos(s1) + .11 * cos(s2) + .08 * cos(s3)); return r; }
void main(){
  float x = (gl_FragCoord.x - .5) * dx - 40.; vec2 s = top(clamp(x, 0., win.x)); vec2 n = normalize(vec2(-s.y, 1.)), r = refract(normalize(vec2(.1, -1.)), n, .75); float k = r.x / -r.y, stop = -10., open = 1., q;
  vec2 u = vec2(x, s.x + 1.), p = vec2(x, s.x), d = normalize(vec2(k, -1.)); float far = 1.;
  for (int i = 0; i < 12; i++) { q = texture(tL, u / win).x; open = min(open, .5 + q / (far * .30 + 5.)); if (open <= 0. || u.y > win.y) break; float w = max(q, 5.); u += vec2(-.1, 1.) * w; far += w; }
  for (int i = 0; i < 28; i++) { if (p.y < 0.) break; q = texture(tL, p / win).x; if (q < 1.) { stop = p.y; break; } p += d * max(q, 2.); }
  o = vec4(s.x, k, stop, clamp(open, 0., 1.)); }`;
const SHAFT_V = `
uniform sampler2D tR; uniform vec2 win; uniform float dx, thin; flat out float stop; out float glow; out float y;
void main(){
  int c = gl_VertexID % 6, seg = gl_VertexID / 6; bool right = c == 1 || c == 2 || c == 4, low = c == 2 || c == 4 || c == 5; vec4 a = texelFetch(tR, ivec2(gl_InstanceID, 0), 0), b = texelFetch(tR, ivec2(gl_InstanceID + 1, 0), 0); float x = float(gl_InstanceID) * dx - 40.;
  y = mix(max(a.x, b.x) + 8., -3., float(seg + (low ? 1 : 0)) / 9.); float xa = x + a.y * (a.x - y), xb = x + dx + b.y * (b.x - y), w = max(abs(xb - xa), thin);
  stop = min(a.z, b.z) < 0. ? min(a.z, b.z) : max(a.z, b.z); glow = dx / w * mix(.12, 1., .5 * (a.w + b.w)); gl_Position = vec4(vec2((xa + xb) * .5 + (right ? .5 : -.5) * w, y) / win * 2. - 1., 0., 1.); }`;
const SHAFT_F = `flat in float stop; in float glow; in float y; void main(){ if (y < stop) discard; o = vec4(glow * .5, 0., 0., 1.); }`;
const SOFT_F = `uniform sampler2D tC; uniform vec2 px; void main(){ vec2 u = gl_FragCoord.xy * px; float k = mix(2.6, .9, u.y / max(px.x * 0. + .6, .01)), s = texture(tC, u).x * .2; for (int i = 1; i < 5; i++) { float w = exp(-float(i * i) * .16) * .2, d = float(i) * k * px.x; s += w * (texture(tC, u + vec2(d, 0)).x + texture(tC, u - vec2(d, 0)).x); } o = vec4(s / .996, 0., 0., 1.); }`;

const LOOK = `${GLSL.hash}${GLSL.noise}${GLSL.tone}${SEE}
uniform sampler2D tC, tK, tB, tH; uniform vec2 eye, cells; uniform float pr, E, D, T, h, low, cols, amp; uniform vec3 hole; uniform float swirl, plug; uniform vec2 words; uniform vec3 paint[${N8}];
const float N = 1.333; const vec3 SIG = vec3(.0053, .00078, .00030), SKY = vec3(.90, .97, 1.);
float Z0, Z1;
float cov(float d){ return clamp(.5 - d * pr * .8, 0., 1.); }
float web(vec2 p, float b){ return textureLod(tK, p / 560. + vec2(T * .003, 0.), b).x * 2.; }
float beam(vec2 p){ return textureLod(tC, p / win, 0.).x * 2.; }
float top(float x){ return textureLod(tH, vec2((x / h + 1.) / (cols + 2.), .5), 0.).x; }
/* graph paper: a thin line every 24, a stronger one every 120 */
vec3 paper(vec2 q, vec2 aa){
  vec2 a = abs(fract(q / 24. + .5) - .5) * 24., b = abs(fract(q / 120. + .5) - .5) * 120.;
  vec2 l = clamp((.55 + aa * .5 - a) / aa, 0., 1.) * .30 * min(vec2(1.), 1.6 / aa), g = clamp((1.0 + aa * .5 - b) / aa, 0., 1.) * .62;
  float k = max(max(l.x, l.y), max(g.x, g.y)); return mix(vec3(.90, .925, .935), vec3(.20, .50, .66), k); }
/* what the ray meets when there is no letter: the far wall, the floor, a side */
vec3 walls(vec2 p, vec2 s, float za, float wet, out float z, out vec2 q){
  z = D; int f = 0; if (s.y < 0. && -p.y / s.y < z) { z = -p.y / s.y; f = 1; }
  if (s.x < 0. && -p.x / s.x < z) { z = -p.x / s.x; f = 2; } if (s.x > 0. && (win.x - p.x) / s.x < z) { z = (win.x - p.x) / s.x; f = 3; }
  z = max(z, za); q = p + s * z; vec2 uv; vec2 aa = vec2(1.25 / pr); vec3 n = vec3(0., 0., -1.);
  if (f == 0) uv = vec2(q.x - win.x * .5, q.y); else if (f == 1) { uv = vec2(q.x - win.x * .5, z - D); aa.y *= 3.; n = vec3(0, 1, 0); }
  else { uv = vec2((D - z) * (f == 2 ? -1. : 1.) + (f == 2 ? -win.x : win.x) * .5, q.y); aa.x *= 3.; n = vec3(f == 2 ? 1. : -1., 0, 0); }
  vec3 c = paper(uv, aa); if (wet > .5) c = mix(c, c * c * 1.06, .55);
  float ao = 1.; float dw = f == 0 ? min(q.x, win.x - q.x) : D - z, df = f == 1 ? D - z : q.y; ao -= .20 * exp(-max(dw, 0.) / 46.) + .22 * exp(-max(df, 0.) / 46.);
  if (f == 1 && plug < 2.) { vec2 e = vec2(q.x - hole.x, z - D * .5); float r = length(e), a = 1.5 / pr;                     // the drain and its plug
    c = mix(c, vec3(.62, .66, .69) + .38 * smoothstep(-1., 1., e.y / r), smoothstep(hole.y + 8. + a, hole.y + 8. - a, r)); c = mix(c, mix(vec3(.02, .05, .07), vec3(.045, .05, .055) + .10 * smoothstep(10., -16., e.x + e.y), step(plug, .5)), smoothstep(hole.y + a, hole.y - a, r));
    if (plug < .5) c = mix(c, vec3(.92, .95, .96), smoothstep(5. + a, 5. - a, abs(length(e - vec2(3., 0.)) - 8.) * 2.4)); }
  if (wet > .5) {
    float deep = max(top(q.x) - q.y, 0.), I = mix(beam(q + vec2(0., f == 1 ? 3. : 0.)), 1., f > 1 ? .8 : 0.), K = f == 1 ? web(vec2(q.x, z * 1.25), .4) : f == 0 ? web(vec2(uv.x, q.y - z), 1.5 - 1.5 * smoothstep(0., 240., deep)) : web(vec2(z * .8, q.y), 2.);
    float sun = mix(1., I, .82) * mix(1., K, (.35 + .5 * smoothstep(0., 150., deep)) * (f > 1 ? .5 : 1.)); sun = sun < 1.6 ? sun : 1.6 + (sun - 1.6) * .55;
    c *= (vec3(.50, .62, .66) + vec3(.70, .68, .62) * sun * (f == 1 ? 1.15 : .9)) * ao;
  } else {
    vec2 o1 = q - vec2(.30, -.62) * D * .42, o2 = q - vec2(.30, -.62) * D * .66; float sh = f == 0 ? smoothstep(-20., 26., block(o1)) * .5 + smoothstep(-30., 36., block(o2)) * .5 : 1.;
    float day = .90 + .13 * smoothstep(0., win.y, q.y) - .05 * smoothstep(0., win.x, q.x); c *= day * mix(vec3(.66, .74, .82), vec3(1.03, 1.02, 1.), sh) * (f == 0 ? 1. : f == 1 ? 1.02 : .90) * ao; float up = q.y - top(q.x); if (up > 0. && up < 330.) c += max(web(vec2(uv.x * .8, q.y * 1.5 + z), 1.6) - .75, 0.) * .085 * exp(-up / 95.) * smoothstep(0., 12., up); }
  return c; }

vec3 pigment(vec2 p){ int i = int(texelFetch(tL, ivec2(clamp(p / win, 0., .9999) * vec2(textureSize(tL, 0))), 0).y + .5); return paint[clamp(i - 1, 0, ${N8 - 1})]; }
vec2 away(vec2 p){ const float e = 2.5; return normalize(vec2(block(p + vec2(e, 0)) - block(p - vec2(e, 0)), block(p + vec2(0, e)) - block(p - vec2(0, e))) + 1e-5); }
vec3 lit(vec3 c, vec3 n, vec2 q, float z, float wet, float shine){
  const vec3 L = normalize(vec3(-.36, .80, -.48)); float a = .5 + .5 * n.y, dl = max(dot(n, L), 0.);
  vec3 r = c * (mix(vec3(.40, .45, .50), vec3(.62, .66, .70), a) + vec3(.72, .69, .64) * dl * 1.05) + shine * vec3(.9);
  if (wet > .5) { float I = beam(q + n.xy * 9. + vec2(0., 5.)), K = n.y > .4 ? web(vec2(q.x, z * 1.25), .8) : web(vec2(q.x, q.y - z), .8); r *= .74 + .26 * mix(1., I * K, .5 + .5 * a) + (n.y > .4 ? .5 * I * K : .12 * K); }
  return r; }
/* front of a letter */
vec3 face(vec2 q, float d, float wet){
  vec3 c = pigment(q); float b = smoothstep(-5.5, -.5, d); vec2 g = b > 0. ? away(q) : vec2(0); vec3 n = normalize(vec3(g * b * 1.15, -1.)); vec4 l = textureLod(tL, q / win, 0.);
  return lit(c, n, q, Z0, wet, .05 * smoothstep(.2, 1., l.w) + .34 * pow(max(dot(n, normalize(vec3(-.42, .72, -.72))), 0.), 26.) * b); }
/* a ray from depth za: letters first, then the box. p is where it would cross the glass, s how far it leans per unit of depth. */
vec3 look(vec2 p, vec2 s, float za, float wet, out float z){
  vec2 q0 = p + s * Z0, q; float a = 0., len = length(s); vec3 front = vec3(0), c; bool side = false; vec2 n;
  if (za <= Z0) { float d0 = block(q0); a = cov(d0); if (a > 0.) front = face(q0, d0, wet); if (a >= 1.) { z = Z0; return front; } }
  z = max(za, Z0); q = p + s * z; float d = block(q);
  if (za > Z0 && d < 0.) side = true; else for (int i = 0; i < 9; i++) { z += max(d, .7) / max(len, .004); if (z > Z1) break; q = p + s * z; d = block(q); if (d < .35) { side = true; break; } }
  if (side && z <= Z1) { n = away(q); c = lit(pigment(q - n * 2.), vec3(n, 0.), q, z, wet, .04 * max(n.y, 0.)) * (n.y < -.3 ? .92 : 1.); } else { vec2 w; c = walls(p, s, za, wet, z, w); }
  if (a > 0.) { c = mix(c, front, a); z = mix(z, Z0, a); }
  return c; }
/* the same through water: colours drain away with distance, the light in between shows its beams */
vec3 sea(vec2 p, vec2 s, float za){
  float z; vec3 c = look(p, s, za, 1., z); float len = sqrt(1. + dot(s, s)), d = max(z - za, 0.) * len; vec2 a = p + s * mix(za, z, .3), b = p + s * mix(za, z, .75); vec3 tr = exp(-SIG * (d + 26.));
  float I = beam(a) * .5 + beam(b) * .5; return c * tr + vec3(.05, .66, .78) * (1. - tr) * (.66 + .62 * I); }

`, SEA = `
/* the hole in the water above an open drain */
vec4 funnel(vec2 p, vec2 s){
  if (swirl < .01) return vec4(0); float z = D * .5; vec2 q = p + s * z; float t0 = top(hole.x), y = clamp(q.y / max(t0, 1.), 0., 1.), ax = hole.x + (sin(q.y * .017 - T * 4.2) * 15. + sin(q.y * .008 + T * 2.1) * 20.) * min(q.y / 70., 1.) * swirl;
  float dep = max(t0 - q.y, 0.), r = (6.5 + hole.y * 62. / (dep + 23.) + 2.2 * sin(q.y * .07 + T * 11.) * min(q.y / 60., 1.)) * swirl, x = (q.x - ax) / r; if (abs(x) > 1.1 || q.y > t0 + 4. || q.y < 0.) return vec4(0);
  float nz = sqrt(max(0., 1. - x * x)), ang = asin(clamp(x, -1., 1.)), st = sin(ang * 2. + dep * .055 + T * 16.) * .5 + .5, st2 = sin(ang * 3. - dep * .09 - T * 21.) * .5 + .5;
  vec3 c = mix(vec3(.50, .84, .92), vec3(1.05), pow(abs(x), 3.) * .7 + .55 * pow(st, 5.) * nz + .22 * st2 * nz + .5 * pow(max(0., 1. - abs(x + .45) * 3.), 2.));
  c = mix(c, vec3(.10, .42, .52), .55 * smoothstep(.62, .9, x) * (1. - smoothstep(.9, 1.05, x)) + .25 * smoothstep(.6, 0., abs(x - .3))); return vec4(c, smoothstep(1.06, .94, abs(x)) * swirl * .92); }

/* a crowd of tiny bubbles: more and bigger ones where the water is whiter */
float fizz(vec2 p, float s, float w){ if (w <= 0.) return 0.; vec2 u = p / s, i = floor(u), f = fract(u); float a = 0.; for (int k = 0; k < 9; k++) { vec2 g = vec2(k % 3, k / 3) - 1., h = hash22(i + g); float r = clamp((w - h.x * .8) * .8, 0., .46), d = length(f - g - h.yx); a = max(a, smoothstep(r, r - .22, d) * (.45 + .55 * smoothstep(r * .35, r * .9, d)) * step(.05, r)); } return a; }
/* looking through the glass into water */
vec3 under(vec2 p, vec2 m, float f, vec2 g, float bulk, float foam, float in_, float s0){
  float e = (1. - in_) * (1. - in_); vec2 s = (m - g * e * .42 + vec2(sin(p.y * .021 + T * 1.3) + sin(p.y * .05 - T * 1.9 + p.x * .01), cos(p.x * .019 - T * 1.1)) * .0035 * amp) / N; vec3 c = sea(p, s, 0.);
  vec4 v = funnel(p, s); if (v.a > 0.) v.a *= 1. - cov(block(p + s * Z0)); c = mix(c, v.rgb, v.a);
  /* thin water is a lens: a drop, a jet, a sheet thrown up */
  float thin = 1. - smoothstep(.30, .60, bulk);
  if (thin > 0.) { if (thin > .5) { vec2 g2 = round_(p, s0, 6.); g = mix(g, g2, .6); } vec3 n = normalize(vec3(g * .72, -1.)); float k = -n.z, z; vec3 b = look(p, m - n.xy * .50, 0., 0., z);
    float up = dot(n, normalize(vec3(-.4, .78, -.48))); float rim = 1. - k; vec3 l = b * mix(vec3(.80, .97, 1.), vec3(.42, .78, .84), smoothstep(.10, .62, rim) * (.65 + .35 * n.y)) + pow(max(up, 0.), 34.) * 1.3 + smoothstep(.16, .5, rim) * max(-n.x * .6 - n.y * .8, 0.) * vec3(.42, .55, .58); c = mix(c, l, thin); }
  /* white water */
  float w = foam; if (w > .04) { float b = vnoise(p * .13 + vec2(0., -T * .9)), f1 = fizz(p, 7.5, w * 1.3 - .12 + (b - .5) * .8), f2 = fizz(mat2(.8, .6, -.6, .8) * p + 31.7, 4., w * 1.5 - .2 + (b - .5) * .8); float a = max(smoothstep(.30, .95, w + (b - .5) * .6) * .74, max(f1, f2 * .8) * .74); c = mix(c, vec3(.90, .985, 1.) * (.86 + .16 * f1), a * mix(.80, 1., 1. - in_)); }
  /* the line where the water climbs the glass */
  float ln = exp(-pow((f + 1.2) * .85, 2.)) * smoothstep(.75, .3, in_), dk = smoothstep(0., .3, in_) * smoothstep(.95, .4, in_); float flat_ = smoothstep(.2, .8, g.y) * .75 + .25; c *= 1. - dk * .34 * flat_ * (1. - thin) * vec3(1., .62, .5); c = mix(c, vec3(1.03, 1.05, 1.05), ln * mix(.86, .42, thin) * flat_);
  return c; }
`, AIR = `
/* looking through the glass into air: the water's top may still be in the way further back */
float gap(vec2 p, vec2 m, float z){ vec2 q = p + m * z; return q.y - top(q.x); }
vec3 over(vec2 p, vec2 m){
  float zs = -1.; vec2 q;
  if (m.y < 0. && p.y + m.y * D < top(p.x + m.x * D) + 40.) { float b = 0., a = 0.; if (gap(p, m, 0.) < 0.) zs = 0.; else { for (int i = 1; i <= 8; i++) { b = D * float(i) / 8.; if (gap(p, m, b) < 0.) { zs = b; break; } a = b; } if (zs > 0.) { for (int j = 0; j < 5; j++) { float c = (a + b) * .5; if (gap(p, m, c) < 0.) b = c; else a = c; } zs = b; } } }
  float z; vec3 c = look(p, m, 0., 0., z); if (zs < 0. || z < zs) return c;                      // no water behind this place, or a letter stands in front of it
  q = p + m * zs; vec2 g = normalize(vec2(top(q.x - 5.) - top(q.x + 5.), 10.)); float w1 = q.x * .06 + zs * .11 + T * 2.1, w2 = q.x * -.045 + zs * .19 - T * 1.7, w3 = q.x * .017 + zs * .33 + T * 2.6; vec3 n = normalize(vec3(g + vec2(.035 * cos(w1) - .03 * cos(w2), 0.), (.05 * cos(w1) + .055 * cos(w2) + .05 * cos(w3)) * amp)); if (n.y < 0.) n = -n;
  vec3 v = normalize(vec3(m, 1.)); if (dot(v, n) > -.02) n = normalize(n - v * (dot(v, n) + .03)); float ci = clamp(-dot(v, n), 0., 1.), F = .02 + .98 * pow(1. - ci, 5.);
  vec3 r = reflect(v, n), t = refract(v, n, 1. / N); vec3 cr, ct; float zz;
  vec2 rs = r.xy / max(r.z, .12); cr = look(q - rs * zs, rs, zs, 0., zz); vec2 ts = t.xy / max(t.z, .12); ct = sea(q - ts * zs, ts, zs);
  float sun = pow(max(dot(r, normalize(vec3(-.25, .52, .80))), 0.), 90.) * 1.3; vec3 k = mix(ct, cr * vec3(.97, 1., 1.02), clamp(F * 1.1, 0., .92)) + sun; vec4 w = spl(q - vec2(0., 6.)); return mix(k, vec3(.95, .99, 1.), smoothstep(.25, .8, w.w / max(w.z, .5)) * (.35 + .5 * vnoise(vec2(q.x * .3, zs * .3)))); }
`;
/* the picture is two pictures: into the water, and over it. As one shader it kept a first visitor waiting for nine seconds, as two it is there in three. The one over the water is laid on top and is see-through where the edge of the water is. */
const VIEW = (wet) => `${LOOK}${wet ? SEA : AIR}
void main(){
  Z0 = D * .20; Z1 = D * .74; vec2 p = gl_FragCoord.xy / pr - vec2(0., low); vec2 m = (p - eye) / E; vec3 c;
  if (p.y < 0.) p.y = 0.;
  vec4 s = spl(p); float f = s.z > 2e-3 ? (length(s.xy / s.z) - .25) * R : .75 * R, a = clamp(.5 - f * pr * .8, 0., 1.);
${wet ? `  if (a <= 0.) discard; float in_ = clamp(s.z / 5. * 2.2 - 1.05, 0., 1.); vec2 g = in_ < 1. ? round_(p, s.z, 2.5) : vec2(0.); float gm = length(g); g = gm > 1.6 ? g * 1.6 / gm : g; c = under(p, m, f, g, textureLod(tB, (p / h + 1.) / cells, 0.).x, s.w / max(s.z, 1e-3), in_, s.z);` : `  if (a >= 1.) discard; c = over(p, m);`}
  /* whatever drifts behind the words in the corner stays light enough to read them */
  vec2 b = smoothstep(vec2(60., 40.), vec2(-10., -10.), max(p - words, 0.)); float l = dot(c, vec3(.2126, .7152, .0722)); c += b.x * b.y * max(.40 - l, 0.) * vec3(1.15, 1.02, .95);
  o = vec4(srgb(clamp(c, 0., 1.)), ${wet ? '1.' : '1. - a'}); }`;

const BUB_V = `layout(location=0) in vec4 a; uniform vec2 win, eye; uniform float E, D, pr, low; out float z; void main(){ z = a.z; float k = a.z * D / (E * 1.333); vec2 p = (a.xy + eye * k) / (1. + k) + vec2(0., low); gl_Position = vec4(p / (win + vec2(0., low)) * 2. - 1., 0., 1.); gl_PointSize = (a.w * 2. + 1.5) * pr; }`;
const BUB_F = `in float z; void main(){ vec2 d = gl_PointCoord * 2. - 1.; float r = length(d); if (r > 1.) discard; float e = smoothstep(1., .86, r), ring = smoothstep(.5, .92, r), hi = smoothstep(.34, .08, length(d + vec2(.34, .40))); vec3 c = mix(vec3(.60, .93, .97), vec3(1.), max(ring * (d.y < .2 ? 1. : .5), hi)); float a = e * max(.16 + .62 * ring, hi) * mix(1., .55, z); o = vec4(c * a, a); }`;

start(() => {
  const { ui, sound, hint } = room();
  const stage = new Stage({ dpr: 2, budget: 2.7, min: 0.5 }), P = stage.pointer, gl = context(stage.canvas);
  stage.canvas.setAttribute('role', 'img'); stage.canvas.setAttribute('aria-label', 'A glass tank of water that fills the window, with the letters of the word RAYLEIGH floating in it');
  const bare = document.documentElement.classList.contains('clean'), G = 2400, LOW = 12, MAX = 26000, rand = rng(11), rnd = (a, b) => a + (b - a) * rand();

  /* ---- the tank */
  let W = 1, H = 1, E = 1, D = 1, small = false, water, letters = [], crowd, level = 0, acc = 0, hand = null, open = false, swirl = 0, tilt = 0, lean = 0, pour = null, filling = false, stirred = 0, grain = 1;
  const VERMILION = hexLinear('#ff5a2b'), WHITE = [0.90, 0.925, 0.935];
  function tank() {
    W = stage.w; H = stage.h - LOW; small = upright(W, stage.h); level = H * (small ? 0.50 : 0.47); hand = null; open = false; filling = false; swirl = 0; acc = 0;
    const cell = Math.max(6.4, Math.sqrt(W * level * REST / 16500)) * grain; water = new Water(W, H, cell, MAX); water.hole.x = W * (small ? 0.437 : bare ? 0.24 : 0.685); /* filmed without the frame, a caption stands where the drain is */ water.hole.r = small ? 19 : 30;
    const word = small ? 'RAY' : 'RAYLEIGH', gap = small ? 9 : 13, sum = [...word].reduce((s, c) => s + GLYPHS[c].w, 0), k = small ? (W * 0.83 - gap * 2) / sum : Math.min((W * 0.80 - gap * 7) / sum, H * 0.0021);
    let x = (W - sum * k - gap * (word.length - 1)) / 2; letters = [...word].map((c, i) => { const b = new Letter(c, k); b.paint = i < 3 ? VERMILION : WHITE; b.home = x + GLYPHS[c].w * k / 2 + b.ox * k; b.x = b.home; b.y = level + b.float; b.turn(); x += GLYPHS[c].w * k + gap; return b; });
    crowd = new Crowd(letters, water); bubbles.length = 0;
    if (calm()) water.fillTo(level, letters);
    else {
      water.fillTo(level); const order = [1, 4, 0, 6, 2, 7, 3, 5].filter((i) => i < letters.length);
      order.forEach((i, n) => { const b = letters[i]; b.out = true; b.y = H * 3; stage.after(0.30 + n * (small ? 0.30 : 0.17), () => { b.out = false; b.x = b.home; b.y = H + b.rad * 0.5; b.vy = -260; b.vx = rnd(-30, 30); b.w = rnd(-1.5, 1.5); b.a = rnd(-0.35, 0.35); b.turn(); }); });
    }
    atlas(); drawn = false;
  }

  /* ---- what the finger, the buttons and the autopilot do */
  const flow = [0, 0]; const bubbles = [];
  const fizz = (x, y, n, sp = 26, big = 1) => { for (let i = 0; i < n && bubbles.length < 420; i++) bubbles.push({ x: x + rnd(-sp, sp), y: y + rnd(-sp, sp), z: rnd(0.05, 0.9), r: rnd(0.9, 1) * (rand() < 0.16 ? rnd(4, 8) : rnd(1.4, 3.6)) * big, p: rnd(0, 9), v: 0 }); };
  function push(cx, cy, rad, vx, vy, k, burst = 0) {
    const { x, y, vx: a, vy: b, foam, n } = water, r2 = rad * rad;
    for (let i = 0; i < n; i++) { const dx = x[i] - cx, dy = y[i] - cy, d2 = dx * dx + dy * dy; if (d2 > r2) continue; const f = (1 - d2 / r2) ** 2, q = f * k; a[i] += (vx - a[i]) * q; b[i] += (vy - b[i]) * q; if (burst) { const d = Math.sqrt(d2) + 4; a[i] += dx / d * burst * f; b[i] += dy / d * burst * f + burst * 0.25 * f; foam[i] = Math.min(1, foam[i] + f * 0.5); } }
  }
  function jet(x, width, dt, speed = 620) {
    const { h, r } = water, n = width * speed * dt * REST / (h * h); jet.left = (jet.left || 0) + n;
    while (jet.left > 1) { jet.left--; if (!water.add(clamp(x + (rand() + rand() - 1) * width * 0.5, r, W - r), H + 14 + rnd(0, speed * dt), rnd(-14, 14), -speed)) { jet.left = 0; return false; } }
    return water.level < H * 0.80;
  }
  const at = () => [P.x, H - P.y];
  function act(dt) {
    const [x, y] = at(), wet = water.wetness(x, y);
    if (P.pressed) {
      let best = null, bd = P.type === 'touch' ? 26 : 14; for (const b of letters) { if (b.out) continue; const d = b.dist(x, y); if (d < bd) { bd = d; best = b; } }
      if (best) { const dx = x - best.x, dy = y - best.y; hand = { b: best, lx: dx * best.c + dy * best.s, ly: -dx * best.s + dy * best.c, x, y }; }
      else if (wet > 0.4) { push(x, y, small ? 74 : 110, 0, 0, 0, 720); fizz(x, y, 26, 30); plop(0.5 + rand() * 0.4, x); }
      else pour = { x };
    }
    if (!P.down) { hand = null; pour = null; }
    if (hand) { hand.x = clamp(x, 6, W - 6); hand.y = clamp(y, 4, H - 4); }
    else if (pour) { pour.x += (x - pour.x) * Math.min(1, dt * 14); }
    else if (P.inside || P.auto || P.down) { const vx = clamp(P.vx, -1700, 1700), vy = clamp(-P.vy, -1700, 1700), sp = Math.hypot(vx, vy); if (sp > 26) { push(x, y, small ? 58 : 84, vx, vy, Math.min(1, dt * (P.down ? 26 : 15))); stirred = Math.max(stirred, Math.min(1, sp / 900) * Math.min(1, wet)); if (wet > 0.5 && sp > 700 && rand() < dt * 40) fizz(x, y, 1, 18); } }
    if (P.type === 'mouse' && !P.auto && stage.frame % 4 === 0) { const over = letters.some((b) => !b.out && b.dist(x, y) < 14); stage.canvas.style.cursor = hand ? 'grabbing' : over ? 'grab' : 'default'; }
  }
  function tick(dt) {
    lean += ((phoneTilt ?? tilt) - lean) * Math.min(1, dt * 7); const a = lean * 0.30, gx = Math.sin(a) * G, gy = -Math.cos(a) * G;
    if (pour) { if (!jet(pour.x, small ? 20 : 30, dt, 760)) pour = null; }
    if (button) jet(W * (small ? 0.5 : 0.5 + 0.10 * Math.sin(stage.t * 0.9)), small ? 24 : 38, dt, 760);
    if (filling && !jet(W * (0.5 + 0.22 * Math.sin(stage.t * 1.3)), small ? 60 : 150, dt, 700) | water.level > level) filling = false;
    if (hand && !letters.includes(hand.b)) hand = null;
    for (const b of letters) if (!b.out && (!hand || hand.b !== b)) b.vx += clamp(b.home - b.x, -260, 260) * 1.5 * dt * Math.min(1, water.level / 120);       // left alone, the word finds its order again
    for (const b of letters) if (!b.out && b.x - b.rad < (small ? 200 : 430) && b.y - b.rad < 230 && !small) b.vx += 260 * dt * clamp((430 + b.rad - b.x) / 200) * clamp((230 + b.rad - b.y) / 120);   // and stay clear of the words
    water.hole.open = open; crowd.push(dt, gx, gy, hand); water.step(dt, gx, gy, letters, iters); crowd.step(dt);
    for (const b of letters) if (!b.out) {                                         // letters trail air behind them when they go under
      const w = water.wetness(b.bx, b.by), sp = Math.hypot(b.vx, b.vy); if (w > 0.35 && (b.was ?? w) < 0.35 && b.vy < -260) { fizz(b.bx, b.by - 30, Math.min(26, sp / 34), b.rad * 0.6); plop(Math.min(1, sp / 1100), b.x); } b.was = w; if (!isFinite(b.x + b.y + b.a)) { b.x = b.home; b.y = H; b.vx = b.vy = b.w = b.a = 0; b.turn(); }
    }
  }

  /* ---- drawing */
  const PR = { splat: new Program(gl, SPLAT_F, SPLAT_V), let: new Program(gl, LET_F, LET_V), web: new Program(gl, WEB_F, WEB_V), rays: new Program(gl, RAYS_F), shaft: new Program(gl, SHAFT_F, SHAFT_V), soft: new Program(gl, SOFT_F), view: new Program(gl, VIEW(true)), air: new Program(gl, VIEW(false)), bub: new Program(gl, BUB_F, BUB_V) };
  const none = gl.createVertexArray(), cloud = gl.createVertexArray(), cbuf = gl.createBuffer(), fz = gl.createVertexArray(), fbuf = gl.createBuffer(), data = new Float32Array((MAX + 9000) * 4), fd = new Float32Array(420 * 4);
  for (const [v, b, d] of [[cloud, cbuf, data], [fz, fbuf, fd]]) { gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d.byteLength, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); } gl.bindVertexArray(null);
  const tK = target(gl, 512, 512, { format: 'r16f', wrap: gl.REPEAT, mip: true });
  const field = (w, h) => { const t = texture(gl, null, { w, h, format: 'r16f' }); return { ...t, put(d) { gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RED, gl.FLOAT, d); }, free() { gl.deleteTexture(t.tex); } }; };
  let tS, tL, tC, tC0, tR, step = 2, tB, tH, tG, depth, drawn = false, heights, calmH, iters = 30; const M = 26;
  function atlas() {
    const d = new Float32Array(GS * N8 * GS).fill(60); letters.forEach((b, i) => { for (let j = 0; j < GS; j++) d.set(b.S.sdf.subarray(j * GS, j * GS + GS), j * GS * N8 + i * GS); });
    tG?.free(); tG = field(GS * N8, GS); tG.put(d); bed();
  }
  function bed() {
    tB?.free(); tH?.free(); tB = field(water.nx, water.ny); tH = field(water.nx, 1); heights = new Float32Array(water.nx); calmH = new Float32Array(water.nx).fill(level);
  }
  function targets() {
    const q = clamp(stage.scale, 0.5, 1), s = (small ? 1.15 : 0.80) * Math.max(0.68, q); tS?.free(); tL?.free(); if (depth) gl.deleteRenderbuffer(depth);
    tS = target(gl, Math.ceil((W + 2 * M) * s), Math.ceil((H + 2 * M) * s)); tS.px = tS.w / (W + 2 * M);
    tL = target(gl, Math.ceil(W * Math.max(0.6, 0.85 * q)), Math.ceil(H * Math.max(0.6, 0.85 * q))); depth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, tL.w, tL.h); gl.bindFramebuffer(gl.FRAMEBUFFER, tL.fb); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    tC?.free(); tC0?.free(); tR?.free(); const c = small ? 0.8 : 0.55; tC0 = target(gl, Math.ceil(W * c), Math.ceil(H * c), { format: 'r16f' }); tC = target(gl, tC0.w, tC0.h, { format: 'r16f' }); step = small ? 1.3 : 2; tR = target(gl, Math.ceil((W + 80) / step) + 2, 1, { format: 'rgba32f', filter: gl.NEAREST });
  }
  const into = (t) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null); gl.viewport(0, 0, t ? t.w : gl.drawingBufferWidth, t ? t.h : gl.drawingBufferHeight); };
  const add = (on) => { if (on) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); } else gl.disable(gl.BLEND); };
  let ex = 0, ey = 0, amp = 1;

  function cloudData(R) {
    const { x, y, foam, n } = water; let o = 0; const put = (a, b, c) => { data[o++] = a; data[o++] = b; data[o++] = c; data[o++] = 0; }, end = data.length - 16;
    for (let i = 0; i < n; i++) { const a = x[i], b = y[i], c = foam[i]; put(a, b, c); if (o > end) break; if (a < R) put(-a, b, c); else if (a > W - R) put(2 * W - a, b, c); if (b < R) { put(a, -b, c); if (a < R) put(-a, -b, c); else if (a > W - R) put(2 * W - a, -b, c); } }
    /* the letters stand behind a thin sheet of water: fill it up to the line between their two sides */
    const g = water.gap, dy = g * 0.866;
    for (const b of letters) {
      if (b.out) continue; const x0 = b.x - b.rad, x1 = b.x + b.rad, ya = line(x0 - 6), yb = line(x1 + 6); if (b.y - b.rad > Math.max(ya, yb)) continue;
      for (let c = Math.ceil(x0 / g); c * g < x1; c++) { const X = c * g, top = lerp(ya, yb, (X - x0) / (x1 - x0)) - water.r; if (X < 0 || X > W) continue;
        for (let k = 0, Y = top; Y > Math.max(-2, b.y - b.rad); k++, Y -= dy) { if (Y > b.y + b.rad) continue; const px = X + (k & 1 ? g * 0.5 : 0); if (b.dist(px, Y) < g * 0.8) { put(px, Y, 0); if (Y < R) put(px, -Y, 0); if (o > end) return o / 4; } } }
    }
    return o / 4;
  }
  const line = (X) => { const c = clamp(X / water.h + 0.5, 1, water.nx - 2.001), i = c | 0; return lerp(calmH[i], calmH[i + 1], c - i); };

  function draw(t, dt) {
    const w = water, R = w.gap * 2.35, win = [W, H], slow = calm() ? 0.35 : 1, hk = 1 - Math.exp(-dt * 48);
    const px = P.user || P.auto ? P.nx : 0, py = P.user || P.auto ? P.ny : 0, ek = 1 - Math.exp(-dt * 2.2); ex += (px * 0.055 * W * slow - ex) * ek; ey += (py * 0.05 * H * slow - ey) * ek;
    const eye = [W * 0.5 + ex, H * 0.735 + ey];
    /* heights of the surface for the light, a little calmer than the water itself */
    for (let i = 1; i < w.nx - 1; i++) heights[i] = w.surface((i - 0.5) * w.h); heights[0] = heights[1]; heights[w.nx - 1] = heights[w.nx - 2];
    for (let k = 0; k < 2; k++) { let a = heights[0]; for (let i = 1; i < w.nx - 1; i++) { const b = heights[i]; heights[i] = (a + 2 * b + heights[i + 1]) * 0.25; a = b; } }
    for (let i = 0; i < w.nx; i++) calmH[i] += (heights[i] - calmH[i]) * hk; tH.put(calmH); tB.put(w.blurBulk(small ? 4 : 5));
    /* 1. the web of light that small ripples throw */
    into(tK); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); add(true); gl.bindVertexArray(none); const nw = stage.scale < 0.8 || small ? 130 : 190; PR.web.use().set({ t: t * 1.0 * (0.4 + 0.6 * slow), depth: 1.25, n: nw }); gl.drawArrays(gl.TRIANGLES, 0, nw * nw * 6); gl.bindTexture(gl.TEXTURE_2D, tK.tex); gl.generateMipmap(gl.TEXTURE_2D);
    /* 2. every drop adds its share to a map of the water */
    const n = cloudData(R); into(tS); gl.clear(gl.COLOR_BUFFER_BIT); gl.bindVertexArray(cloud); gl.bindBuffer(gl.ARRAY_BUFFER, cbuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, n * 4); PR.splat.use().set({ win, R, M, px: tS.px }); gl.drawArrays(gl.POINTS, 0, n);
    /* 3. the letters, as distances */
    add(false); into(tL); gl.enable(gl.DEPTH_TEST); gl.clearColor(60, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.bindVertexArray(none);
    const box = new Float32Array(N8 * 4), org = new Float32Array(N8 * 4), paint = new Float32Array(N8 * 3); letters.forEach((b, i) => { box.set(b.out ? [-9e3, -9e3, 1, 0] : [b.bx, b.by, b.c, b.s], i * 4); org.set([0, 0, b.k, 0], i * 4); paint.set(b.paint, i * 3); });
    PR.let.use().set({ win, box, org, tG, rows: 1 }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, letters.length); gl.disable(gl.DEPTH_TEST);
    /* 4. sunbeams through the big waves */
    amp += ((0.6 + 0.6 * Math.min(1, Math.sqrt(w.energy) / 120)) * (0.5 + 0.5 * slow) - amp) * (1 - Math.exp(-dt * 3.1)); pass(gl, PR.rays, { tH, tL, win, dx: step, h: w.h, cols: w.nx - 2, t, amp }, tR);
    into(tC0); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); add(true); gl.bindVertexArray(none); PR.shaft.use().set({ tR, win, dx: step, thin: 1.7 * W / tC0.w }); gl.drawArraysInstanced(gl.TRIANGLES, 0, 54, tR.w - 1); add(false); pass(gl, PR.soft, { tC: tC0, px: [1 / tC0.w, 1 / tC0.h] }, tC);
    /* 5. look through the glass */
    const seen = { tS, tL, tC, tK, tB, tH, win, eye, cells: [w.nx, w.ny], pr: stage.pr, E, D, T: t, h: w.h, low: LOW, cols: w.nx - 2, amp, R, M, hole: [w.hole.x, w.hole.r, open ? 1 : 0], swirl, plug: open ? 1 : 0, paint, words: bare ? [-999, -999] : small ? [250, 160] : [390, 218] };
    pass(gl, PR.view, seen); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); pass(gl, PR.air, seen); gl.disable(gl.BLEND);
    /* 6. bubbles */
    if (bubbles.length) { let k = 0; for (const b of bubbles) { fd[k++] = b.x; fd[k++] = b.y; fd[k++] = b.z; fd[k++] = b.r; } gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(fz); gl.bindBuffer(gl.ARRAY_BUFFER, fbuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, fd, 0, k); PR.bub.use().set({ win, eye, E, D, pr: stage.pr, low: LOW }); gl.drawArrays(gl.POINTS, 0, k / 4); add(false); }
    gl.bindVertexArray(null);
  }
  function rise(dt) {
    const { x, y, foam, n } = water; for (let i = 0; i < 26 && n; i++) { const k = rand() * n | 0; if (foam[k] > 0.42 && line(x[k]) - y[k] > 16) fizz(x[k], y[k], 1, 5); }
    for (let i = bubbles.length - 1; i >= 0; i--) { const b = bubbles[i]; water.flow(b.x, b.y, flow); b.v += ((60 + b.r * 16) - b.v) * Math.min(1, dt * 5); b.p += dt * (7 + b.r); b.x += (flow[0] * 0.85 + Math.sin(b.p) * b.r * 5) * dt; b.y += (flow[1] * 0.8 + b.v) * dt; if (b.y > line(b.x) - b.r || b.x < 2 || b.x > W - 2 || b.y < 0) bubbles.splice(i, 1); }
  }

  /* ---- controls */
  let button = false, phoneTilt = null; const plugs = el('button', { className: 'chip', type: 'button', onclick: () => pull(!open) }, 'Pull the plug');
  const pull = (v) => { open = v; if (!v) filling = water.level < level * 0.97; plugs.textContent = v ? 'Put the plug back' : 'Pull the plug'; hint(v ? 'Everything ends up on the floor.' : 'Stir it, tip it, pull the plug.'); thud(0.5, W * 0.68); };
  const pourB = el('button', { className: 'chip', type: 'button' }, 'Pour');
  const hold = (v) => { button = v; pourB.setAttribute('aria-pressed', v); }; pourB.setAttribute('aria-pressed', 'false');
  pourB.addEventListener('pointerdown', (e) => { hold(true); try { pourB.setPointerCapture(e.pointerId); } catch { /* fine */ } }); for (const e of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) pourB.addEventListener(e, () => hold(false));
  pourB.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); hold(true); } }); pourB.addEventListener('keyup', () => hold(false));
  const tip = el('input', { type: 'range', min: -100, max: 100, value: 0, 'aria-label': 'Tip the tank', className: 'tip' }); let tipping = false;
  tip.addEventListener('input', () => { tilt = tip.value / 100; }); tip.addEventListener('pointerdown', () => { tipping = true; }); for (const e of ['pointerup', 'pointercancel', 'change', 'blur']) tip.addEventListener(e, () => { tipping = false; });
  const dock = ui; ui.className = 'dock tank-dock'; ui.append(pourB, el('label', { className: 'level' }, el('span', {}, 'Tip'), tip), plugs);
  if (matchMedia('(pointer: coarse)').matches && 'DeviceOrientationEvent' in window) {
    const b = el('button', { className: 'chip', type: 'button' }, `Tilt the ${device()}`); b.setAttribute('aria-pressed', 'false');
    const feel = (e) => { const land = screen.orientation?.angle || 0, g = land === 90 ? e.beta : land === 270 ? -e.beta : e.gamma; if (g !== null && g !== undefined) phoneTilt = clamp(g / 42, -1.6, 1.6); };
    const on = () => { phoneTilt = 0; addEventListener('deviceorientation', feel); b.setAttribute('aria-pressed', 'true'); hint(`Now tip the ${device()}.`); };
    b.onclick = async () => { if (phoneTilt !== null) { removeEventListener('deviceorientation', feel); phoneTilt = null; b.setAttribute('aria-pressed', 'false'); return; } try { if (DeviceOrientationEvent.requestPermission && (await DeviceOrientationEvent.requestPermission()) !== 'granted') { hint(`The ${device()} said no to motion. The slider still works.`); return; } on(); } catch { hint(`This ${device()} will not share its tilt. The slider still works.`); } };
    dock.append(b); dock.classList.add('four');
    /* listens from the start: Android answers without being asked, an iPhone stays silent until the button is pressed. It takes over once you tip it */
    { let from = null; const wait = (e) => { const g = e.gamma; if (g === null || g === undefined) return; from ??= g; if (Math.abs(g - from) < 10) return; removeEventListener('deviceorientation', wait); if (phoneTilt === null) on(); }; addEventListener('deviceorientation', wait); b.addEventListener('click', () => removeEventListener('deviceorientation', wait)); }
  }

  /* ---- sound */
  let hiss = null, gurgle = null, last = -1;
  const plop = (v, x) => { if (!sound.on) return; const pan = clamp(x / W * 2 - 1, -1, 1) * 0.7; sound.noise({ d: 0.35 + v * 0.4, g: 0.10 + v * 0.22, f: 900 - v * 300, to: 260, q: 0.6, pan, wet: 0.2 }); sound.tone({ f: rnd(260, 420), to: rnd(620, 900), d: 0.13, g: 0.07 * v, pan, wet: 0.25 }); };
  const thud = (v, x) => { if (!sound.on || stage.t - last < 0.05) return; last = stage.t; sound.tone({ f: rnd(170, 230), to: 90, type: 'triangle', d: 0.16, g: 0.20 * v, pan: clamp(x / W * 2 - 1, -1, 1) * 0.6, wet: 0.12 }); };
  function noises(dt) {
    if (!sound.on) return; hiss ||= sound.bed({ type: 'lowpass', f: 500, q: 0.4 }); gurgle ||= sound.bed({ type: 'bandpass', f: 300, q: 5, wet: 0.15 });
    const e = Math.min(1, Math.sqrt(water.energy) / 260), j = pour || button || filling ? 0.10 : 0; hiss.level(0.012 + e * 0.13 + j); hiss.freq(340 + e * 1500 + j * 9000);
    gurgle.level(swirl * 0.16 * Math.min(1, water.level / 60)); gurgle.freq(230 + 120 * Math.sin(stage.t * 11) + 90 * Math.sin(stage.t * 17.3) + 200 * (1 - Math.min(1, water.level / level)));
    if (rand() < dt * (0.35 + e * 7)) sound.tone({ f: rnd(500, 1300), to: rnd(1000, 2100), d: rnd(0.03, 0.08), g: 0.012 + e * 0.03, pan: rnd(-0.8, 0.8), wet: 0.35 });
    if (crowd.knock > 130) thud(Math.min(1, crowd.knock / 900), W / 2);
  }

  /* ---- nobody there: the tank shows what it can do */
  stage.auto = (t) => {
    const q = calm() ? (t < 3 ? -1 : (t - 3) % 40 + 7) : t < 40 ? t : (t - 40) % 34 + 6, mid = small ? 1 : 3, b = letters[mid]; let x = P.x || W * 0.6, y = P.y || H * 0.3, down = false;
    if (q < 0) return { x: W * 0.5, y: H * 0.3 };
    const go = (a, z, x0, y0, x1, y1) => { const k = smooth(a, z, q); x = lerp(x0, x1, k); y = lerp(y0, y1, k); };
    if (q < 2.5) { x = W * 0.5; y = H * 0.2; }
    else if (q < 4.35) { if (q < 2.75) { x = b.x; y = H - b.y; } else { if (!stage.a0) stage.a0 = [b.x, H - b.y]; const [X, Y] = stage.a0; const k = smooth(2.75, 3.7, q); x = X + Math.sin((q - 2.75) * 5.2) * W * 0.05 * k; y = lerp(Y, H * 0.17, k); down = true; } }
    else if (q < 5.4) { stage.a0 = null; go(4.4, 5.3, W * 0.62, H * 0.2, W * 0.3, H * 0.16); }
    else if (q < 7.8) { x = W * (0.38 + 0.16 * smooth(5.4, 7.6, q)); y = H * 0.14; down = true; }
    else if (q < 12) { const a = (q - 7.8) * 2.4; x = W * (0.56 + 0.26 * Math.sin(a)); y = H * (0.68 + 0.10 * Math.cos(a * 1.7)); }
    else { x = W * (0.5 + 0.3 * Math.sin(q * 0.5)); y = H * 0.3; }
    if (!calm()) { if (q > 14 && q < 14.1 && !open) pull(true); if (q > 24 && q < 24.1 && open) pull(false); }
    return { x, y, down };
  };
  let wasAuto = true;

  stage.onResize(() => {
    if (!water || stage.w !== W || Math.abs(stage.h - LOW - H) > 130) tank(); else H = stage.h - LOW;
    E = 0.64 * (W + H); D = E * 0.17; targets();
  });
  let load = 0, late = 0; window.__tank = () => ({ load, late, iters, n: water.n, h: water.h, level: water.level, rms: Math.sqrt(water.energy) });
  const thin = () => {
    const k = clamp(Math.sqrt(load / 5.5), 1.15, 1.45), next = water.coarser(k, letters), was = Array.from({ length: next.nx }, (_, i) => line((i - 0.5) * next.h));
    water = crowd.water = next; bed(); calmH.set(was); load /= k * k; late = 0; grain = k;
  };
  const clock = CAP ? () => 0 : () => performance.now();
  stage.run((dt, t) => {
    if (wasAuto && !P.auto) { if (open) pull(false); } wasAuto = P.auto;
    act(dt); acc += dt;
    if (acc > 0.0118) { if (late > 45 && grain === 1) thin(); if (!(water.energy < 1e9)) tank(); const q = Math.min(acc, 1 / 30), n = q > 0.021 && load < 4.5 ? 2 : 1, missed = acc > 0.0205, c = clock(); for (let i = 0; i < n; i++) tick(q / n); acc = 0; const ms = (clock() - c) / n; load += (ms - load) * (late > 9 ? 0.12 : 0.05); late = clamp(late + (missed && ms > 8.5 ? Math.min(ms / 8.5, 3) : -0.5), 0, 60); iters = load > 9 ? 20 : load < 6 ? 30 : iters; stage.min = load > 7 ? 0.8 : 0.5; }
    if (!tipping && tilt) { tilt *= Math.exp(-dt * 3.2); if (Math.abs(tilt) < 0.004) tilt = 0; tip.value = tilt * 100; } tip.style.setProperty('--p', 50 + tilt * 50 + '%');
    swirl += ((open && water.level > 26 ? 1 : 0) - swirl) * Math.min(1, dt * (open ? 1.6 : 5)); stirred *= Math.exp(-dt * 2); rise(dt); noises(dt); crowd.knock = 0; draw(t, dt);
  });
});
