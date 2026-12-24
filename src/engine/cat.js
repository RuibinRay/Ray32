/*
 * The cat. A skeleton in three dimensions, posed by numbers and drawn as one soft black shape.
 * It is 36 rounded cones. The page asks two things of them: draw yourself, and which part of this line of text are you standing on.
 * Units: 100 is the height of the shoulders. x forward, y up, z towards you. The feet stand on y = 0.
 */
import { clamp, lerp, damp, smooth, fract, mod, noise, rng, TAU } from './math.js';
import { context } from './gl.js';

const PI = Math.PI;
/* a pose, in numbers */
const KEYS = ['hipX', 'hipY', 'shX', 'shY', 'arch', 'headX', 'headY', 'pitch', 'turn', 'roll', 'nfX', 'nfY', 'ffX', 'ffY', 'nhX', 'nhY', 'fhX', 'fhY', 'flat', 'tuck', 'fat', 't1x', 't1y', 't2x', 't2y', 't3x', 't3y', 'tz', 'eye', 'ears', 'chin'];
const I = Object.fromEntries(KEYS.map((k, i) => [k, i])), NP = KEYS.length;
/* how quickly each part gets there: the head first, the tail last */
const STIFF = new Float32Array(NP).fill(70); for (const k of ['headX', 'headY', 'pitch', 'turn', 'roll', 'eye', 'ears']) STIFF[I[k]] = 110; for (const k of ['nfX', 'nfY', 'ffX', 'ffY', 'nhX', 'nhY', 'fhX', 'fhY']) STIFF[I[k]] = 190; for (const k of ['t1x', 't1y', 't2x', 't2y', 't3x', 't3y', 'tz']) STIFF[I[k]] = 26;
const base = { hipX: -54, hipY: 78, shX: 44, shY: 75, arch: 1, headX: 88, headY: 108, pitch: -.12, turn: .55, roll: 0, nfX: 50, nfY: 0, ffX: 34, ffY: 0, nhX: -46, nhY: 0, fhX: -68, fhY: 0, flat: 0, tuck: 0, fat: 0, t1x: -30, t1y: -4, t2x: -62, t2y: -26, t3x: -92, t3y: 6, tz: 0, eye: .9, ears: 0, chin: 0 };
const make = (o) => { const p = { ...base, ...o }; return Float32Array.from(KEYS, (k) => p[k]); };
export const POSES = {
  stand: make({}),
  walk: make({ headX: 94, headY: 99, pitch: -.18, arch: -1 }),
  proud: make({ headX: 90, headY: 110, t1x: -14, t1y: 34, t2x: -16, t2y: 84, t3x: -40, t3y: 96 }),
  sit: make({ hipX: -26, hipY: 31, shX: 16, shY: 78, arch: 7, headX: 33, headY: 124, pitch: -.1, turn: .8, nfX: 30, ffX: 23, nhX: 10, fhX: 4, flat: 1, t1x: -20, t1y: -25, t2x: -7, t2y: -31, t3x: 70, t3y: -27, tz: 30 }),
  loaf: make({ hipX: -34, hipY: 30, shX: 27, shY: 33, arch: 11, headX: 55, headY: 64, pitch: -.08, turn: .85, nfX: 40, ffX: 34, nhX: -16, fhX: -20, flat: 1, tuck: 1, fat: 1, t1x: -25, t1y: -17, t2x: -14, t2y: -27, t3x: 52, t3y: -25, tz: 30, eye: .55 }),
  sleep: make({ hipX: -30, hipY: 27, shX: 20, shY: 27, arch: 14, headX: 45, headY: 22, pitch: -.42, turn: 1.0, roll: .25, nfX: 46, ffX: 40, nhX: -10, fhX: -16, flat: 1, tuck: 1, fat: 1.35, t1x: -40, t1y: -16, t2x: -10, t2y: -24, t3x: 66, t3y: -20, tz: 34, eye: 0, ears: .25 }),
  stretch: make({ hipX: -50, hipY: 90, shX: 34, shY: 42, arch: -11, headX: 74, headY: 60, pitch: .18, turn: .5, nfX: 94, ffX: 78, nhX: -44, fhX: -62, t1x: -14, t1y: 26, t2x: -8, t2y: 62, t3x: -38, t3y: 76, eye: .25, ears: .5 }),
  crouch: make({ hipX: -48, hipY: 57, shX: 36, shY: 44, arch: 4, headX: 80, headY: 52, pitch: .02, turn: .35, nfX: 52, ffX: 33, nhX: -26, fhX: -46, t1x: -32, t1y: -20, t2x: -66, t2y: -40, t3x: -100, t3y: -36, eye: 1, ears: .15 }),
  leap: make({ hipX: -58, hipY: 74, shX: 50, shY: 84, arch: -4, headX: 100, headY: 104, pitch: .1, turn: .3, nfX: 114, nfY: 78, ffX: 100, ffY: 58, nhX: -108, nhY: 22, fhX: -122, fhY: 48, t1x: -32, t1y: 8, t2x: -70, t2y: 14, t3x: -112, t3y: 2, eye: 1, ears: .3 }),
  held: make({ hipX: -7, hipY: 64, shX: 3, shY: 118, arch: 0, headX: 24, headY: 143, pitch: -.02, turn: .9, nfX: 31, nfY: 84, ffX: 20, ffY: 79, nhX: 14, nhY: 6, fhX: 4, fhY: 10, t1x: -14, t1y: -14, t2x: -26, t2y: -44, t3x: -4, t3y: -58, eye: 1, ears: .4 }),
  land: make({ hipX: -46, hipY: 82, shX: 40, shY: 50, arch: 8, headX: 78, headY: 66, pitch: -.2, turn: .4, nfX: 62, ffX: 44, nhX: -24, fhX: -44, t1x: -26, t1y: 14, t2x: -54, t2y: 30, t3x: -80, t3y: 60, eye: 1 }),
};
POSES.wash = Float32Array.from(POSES.sit); POSES.bat = Float32Array.from(POSES.sit);

export const NC = 36, EYES = 2;

export class Cat {
  constructor({ scale = 1, facing = 1 } = {}) {
    this.x = 0; this.y = 0; this.lift = 0; this.s = scale; this.facing = facing; this.yaw = facing > 0 ? 0 : -PI; this.yawV = 0;
    this.speed = 0; this.phase = 0; this.t = 0; this.mode = 'stand'; this.modeT = 0; this.p = Float32Array.from(POSES.stand); this.v = new Float32Array(NP); this.goal = new Float32Array(NP);
    this.A = new Float32Array(NC * 4); this.B = new Float32Array(NC * 4); this.K = new Float32Array(NC); this.E = new Float32Array(EYES * 4); this.eyeLook = [0, 0]; this.n = 0;
    this.look = null; this.wide = 0; this.purr = 0; this.blink = 0; this._nextBlink = 2; this.wiggle = 0; this.paw = null; this.dice = rng(9); this._vx = 0; this.swing = 0; this.head = { x: 0, y: 0, r: 17 };
  }
  /** Change what it is doing. */
  be(mode) { if (this.mode !== mode) { this.mode = mode; this.modeT = 0; } return this; }
  /** Jump straight into a pose, for a still. */
  snap(mode) { this.be(mode); this.p.set(POSES[mode] || POSES.stand); this.v.fill(0); this.yaw = this.facing > 0 ? 0 : -PI; this.yawV = 0; return this; }

  update(dt) {
    const t = (this.t += dt), P = this.p, V = this.v, G = this.goal; this.modeT += dt;
    const vel = Math.abs(this.speed) / this.s, go = smooth(3, 34, vel), run = smooth(210, 380, vel);
    G.set(POSES[this.mode] || POSES.stand); if (this.mode === 'stand' || this.mode === 'proud') { if (go > 0 && this.mode === 'stand') { const w = POSES.walk; for (let i = 0; i < NP; i++) G[i] = lerp(G[i], w[i], go); } }

    /* where it looks: a point on the page, seen from its head */
    let gaze = -clamp(G[I.turn], .3, PI - .3), gp = 0; const right = this.facing > 0;
    if (!right) gaze = -PI - gaze;
    if (this.look && G[I.eye] > .3) { const dx = (this.look.x - this.x) / this.s - this.head.x, dy = -(this.look.y - this.y + this.lift) / this.s - this.head.y, D = Math.hypot(dx, 85); gaze = -clamp(Math.acos(clamp(dx / D, -1, 1)), .28, PI - .28); gp = clamp(Math.atan2(dy, Math.abs(dx) + 85), -.55, .6); const mid = right ? 0 : -PI; gaze = clamp(gaze, mid - 1.75, mid + 1.75); }
    G[I.turn] = gaze - (right ? 0 : -PI); G[I.pitch] += gp;
    { const L = this.look, e = this.eyeLook; let ex = 0, ey = 0; if (L) { const dx = L.x - this.x - this.head.x * this.s, dy = this.y - this.lift - this.head.y * this.s - L.y, d = Math.hypot(dx, dy) + 60; ex = dx / d; ey = dy / d; } const r = L ? 12 : 4; e[0] = damp(e[0], ex, r, dt); e[1] = damp(e[1], ey, r, dt); }

    /* small habits */
    if (this.mode === 'wash') { const c = this.modeT % 3.4, lick = c < 2.1; const s = Math.sin(this.modeT * 13), u = smooth(2.1, 2.4, c) * (1 - smooth(3.1, 3.4, c)), w = Math.sin((c - 2.1) * 9); G[I.nfX] = lerp(49 + s * 1.5, 40 + w * 8, u); G[I.nfY] = lerp(98 + s * 5, 132 + w * 9, u); G[I.headX] = lerp(36, 38, u); G[I.headY] = lerp(114 - s * 2.5, 112, u); G[I.pitch] = lerp(-.55 + s * .10, -.75, u); G[I.turn] = right ? -.5 : .5; G[I.eye] = .12; G[I.ears] = u * .5; if (!lick) G[I.roll] = .3 * u; }
    if (this.paw) { G[I.nfX] = this.paw.x; G[I.nfY] = this.paw.y; }
    if (this.mode === 'held') { const w = this.swing; G[I.hipX] -= w * 26; for (const k of ['nhX', 'fhX']) G[I[k]] -= w * 58; for (const k of ['nfX', 'ffX']) G[I[k]] -= w * 22; G[I.nhY] += Math.sin(t * 5) * 3; G[I.fhY] += Math.sin(t * 5 + 1.9) * 3; G[I.t3x] -= w * 60; }
    if (this.mode === 'crouch') { const w = Math.sin(t * 17) * this.wiggle; G[I.hipX] += w * 2.6; G[I.hipY] += Math.abs(w) * 3 + this.wiggle * 6; G[I.t3y] += Math.sin(t * 9) * 12; }
    const br = Math.sin(t * (this.mode === 'sleep' ? 1.5 : 2.4)) * (this.mode === 'sleep' ? 1.5 : .6);
    if (this.purr > .01) { G[I.eye] *= 1 - this.purr * .8; G[I.headY] += this.purr * 3; G[I.pitch] += this.purr * .16; }

    /* every number on its own spring */
    const steps = Math.max(1, Math.ceil(dt / .011)), h = dt / steps;
    for (let i = 0; i < NP; i++) { const k = STIFF[i], c = 1.75 * Math.sqrt(k); let x = P[i], v = V[i]; for (let n = 0; n < steps; n++) { v += (k * (G[i] - x) - c * v) * h; x += v * h; } P[i] = x; V[i] = v; }
    const yawTo = right ? 0 : -PI; for (let n = 0; n < steps; n++) { this.yawV += (62 * (yawTo - this.yaw) - 14.2 * this.yawV) * h; this.yaw += this.yawV * h; }
    this._vx = damp(this._vx, this.speed / this.s * (right ? 1 : -1), 6, dt);
    if ((this._nextBlink -= dt) < 0) { this.blink = 1; this._nextBlink = this.dice.range(1.6, 5.5); } this.blink = Math.max(0, this.blink - dt * 7);
    this.build(go, run, br, dt * vel);
    return this;
  }

  build(go, run, br, moved) {
    const P = this.p, t = this.t, stride = lerp(lerp(66, 108, smooth(20, 150, moved * 60)), 300, run); if (moved) this.phase = fract(this.phase + moved / lerp(lerp(70, 108, go), 300, run));
    const ph = this.phase, c1 = Math.cos(TAU * ph), s1 = Math.sin(TAU * ph), s2 = Math.sin(TAU * 2 * ph), w = go * (1 - run), g = go * run;
    /* gallop: the back bends and opens like a bow */
    const arch = P[I.arch] + g * (6 - 17 * c1), hipX = P[I.hipX] - g * (4 + 13 * c1), hipY = P[I.hipY] + w * 1.6 * s2 + g * (2 + 9 * Math.sin(TAU * (ph + .12))), shX = P[I.shX] + g * (4 + 12 * c1), shY = P[I.shY] + w * 1.5 * Math.sin(TAU * 2 * ph + 1.7) + g * (2 - 8 * Math.sin(TAU * (ph + .05))), hop = g * 7 * (1 + Math.cos(TAU * 2 * (ph - .08))) * .5;
    const fat = P[I.fat], tuck = clamp(P[I.tuck]), A = this.A, B = this.B, K = this.K; this.n = 0;
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const put = (x, y, z, r, X, Y, Z, R, k) => { const i = this.n * 4; A[i] = x * cy + z * sy; A[i + 1] = y + hop; A[i + 2] = r; A[i + 3] = -x * sy + z * cy; B[i] = X * cy + Z * sy; B[i + 1] = Y + hop; B[i + 2] = R; B[i + 3] = -X * sy + Z * cy; K[this.n++] = k; };

    /* the trunk */
    const mx = lerp(hipX, shX, .36), my = lerp(hipY, shY, .36) + arch * .9 + br, rx = lerp(hipX, shX, .76), ry = lerp(hipY, shY, .76) + arch * .7 + br * 1.2 - 1, up = Math.atan2(shY - hipY, shX - hipX);
    const r0 = 20.5 + fat * 6, r1 = 20 + fat * 9 + br * .5, r2 = 23.5 + fat * 6.5 + br, r3 = 18.5 + fat * 5;
    put(hipX, hipY, 0, r0, mx, my, 0, r1, 0); put(mx, my, 0, r1, rx, ry, 0, r2, 9); const chX = shX + 9 * Math.cos(up - .3), chY = shY - 4 + 9 * Math.sin(up - .3); put(rx, ry, 0, r2, chX, chY, 0, r3, 9);

    /* head and neck: the head keeps level while the body works */
    const hx = P[I.headX] + g * 8 * c1, hy = P[I.headY] + g * (-6 + 3 * s1) + w * .5 * s2, py = P[I.pitch], hw = this.yaw + P[I.turn], ch = Math.cos(hw), sh = Math.sin(hw), cp = Math.cos(py), sp = Math.sin(py), cr = Math.cos(P[I.roll]), sr = Math.sin(P[I.roll]);
    const wx = hx * cy, wz = -hx * sy; const H = (f, u, s) => { const U = u * cr - s * sr, S = u * sr + s * cr, F = f * cp - U * sp, Y = f * sp + U * cp; return [wx + F * ch + S * sh, hy + Y, wz - F * sh + S * ch]; };
    const puth = (a, r, b, R, k) => { const i = this.n * 4; A[i] = a[0]; A[i + 1] = a[1] + hop; A[i + 2] = r; A[i + 3] = a[2]; B[i] = b[0]; B[i + 1] = b[1] + hop; B[i + 2] = R; B[i + 3] = b[2]; K[this.n++] = k; };
    const nb = H(-7, -5, 0), nX = lerp(chX, shX, .2), nY = chY + 6; puth([nX * cy, nY, -nX * sy], 17 + fat * 3, nb, 13.5, 12);
    puth(H(-4, 1, 0), 16.5, H(4, 0, 0), 16, 8); puth(H(5, -6.5, 7), 8.6, H(5, -6.5, -7), 8.6, 6); puth(H(9, -5, 0), 9.4, H(16.5, -6.5, 0), 6.4, 6);
    const er = P[I.ears], tw = noise(t * .7, 4) > .45 ? Math.sin(t * 30) * 1.4 : 0; for (const s of [1, -1]) { const tip = H(-5 - er * 13, 29.5 - er * 12, s * (13.2 + er * 6 + (s > 0 ? tw : 0))); puth(H(1.5, 11.5 - er * 2, s * 4.6), 5.2, tip, 1.3, 4); puth(H(-7, 7.5 - er * 2, s * 12.4), 5.6, tip, 1.3, 5); }
    const c0 = H(0, 0, 0); this.head.x = c0[0]; this.head.y = c0[1] + hop; this.head.z = c0[2];
    for (let e = 0; e < 2; e++) { const s = e ? -1 : 1, q = H(13.8, 3.4, s * 7.4), nz = -(.86 * cp) * sh + s * .5 * ch, i = e * 4; this.E[i] = q[0]; this.E[i + 1] = q[1] + hop; this.E[i + 2] = clamp(P[I.eye] * (1 - Math.sin(clamp(this.blink) * PI)), 0, 1); this.E[i + 3] = clamp(nz * 1.35, 0, 1); }
    this.tiltHead = P[I.roll] * (sh < 0 ? -1 : 1); this.nose = H(21.6, -3.6, 0); this.nose[1] += hop; this.faceZ = -sh;

    /* legs: feet first, then the knees are worked out from them */
    const leg = (front, near, off) => {
      const z = near * (front ? 9.5 : 10.5), p0 = fract(ph + (run > .5 ? off[1] : off[0])), duty = lerp(.64, .30, run), reach = lerp(66, 96, run) * lerp(.72, 1, go), high = lerp(front ? 13 : 9, front ? 34 : 26, run); let fx, fy, fold;
      if (p0 < duty) { const u = p0 / duty; fx = reach * (.5 - u); fy = 0; fold = smooth(.72, 1, u) * .75; } else { const u = (p0 - duty) / (1 - duty), e = u * u * (3 - 2 * u); fx = reach * (e - .5); fy = high * Math.sin(PI * Math.min(1, u * 1.06)) ** 1.1; if (u > .94) fy = Math.max(0, fy); fold = lerp(.75, -.25, smooth(.15, .95, u)); }
      const px = P[front ? (near > 0 ? I.nfX : I.ffX) : (near > 0 ? I.nhX : I.fhX)], pyy = P[front ? (near > 0 ? I.nfY : I.ffY) : (near > 0 ? I.nhY : I.fhY)];
      const ox = front ? 48 : -50, X = lerp(px, ox + fx + (front ? 2 : 0), go), Y = Math.max(0, lerp(pyy, fy - hop, go)), F = fold * go, thin = 1 - tuck;
      if (front) {
        const swing = fx / 48 * go, jx = shX + 2 + swing * 7, jy = shY - 5 + (1 - Math.abs(swing)) * 3 * w - g * 2; const bladeY = jy + 15 + w * (p0 < duty ? 5.5 * Math.sin(PI * p0 / duty) : -3); if (tuck < .9) put(jx, jy, z * .62, 13, jx - 9, bladeY, z * .30, 8.4, 14); else put(shX, shY - 4, z * .5, 12, shX, shY, z * .5, 12, 9);
        const a = -.35 + F * 1.7 + (Y > 40 ? -1.3 : 0), wX = X - 6 * Math.cos(a) * .9 - 2, wY = Y + 6 + 11 * Math.cos(a * .8), [ex, ey] = bend(jx, jy, wX, wY, 24, 33, -1); put(jx, jy, z, 13.5, ex, ey, z, 8.6, 9); put(ex, ey, z, 8.2, wX, wY, z, 5.7 * lerp(1, .8, tuck), 4); put(wX, wY, z, 5.7, X + 3 * thin, Y + 5.4, z, 6.4, 3);
      } else {
        const jx = hipX - 1, jy = hipY - 2, fl = P[I.flat] * (1 - go), tr = smooth(7, 30, Y) * (X < hipX ? 1 : .2), a = lerp(lerp(-.30 - fx / 90 * go + F * .95, 1.15, tr), -1.42, fl), hX = X - 6 + 22 * Math.sin(a), hY = Math.max(6, Y + 6 + 22 * Math.cos(a)), kn = bend(jx, jy, hX, hY, 35, 33, 1), kr = 11.6 + P[I.flat] * 3 + fat * 3, kx = kn[0], ky = Math.max(kn[1], kr + .5); put(jx, Math.max(jy, 20 + fat * 4), z * .8, 19 + fat * 4, kx, ky, z, kr, 11); put(kx, ky, z, 10.8, hX, hY, z, 5.6, 5); put(hX, hY, z, 5.4, X - 5, Y + 5.6, z, 5.6, 3); put(X - 5, Y + 5.6, z, 5.7, X + lerp(6, -15, tr), Y + lerp(5.2, 1.5, tr), z, 5.9, 2);
      }
    };
    leg(false, -1, [.5, .13]); leg(true, -1, [.75, .56]); leg(false, 1, [0, 0]); leg(true, 1, [.25, .44]);

    /* the tail: one curve that lags behind, never quite still */
    const lag = clamp(this._vx * .05, -14, 14), sw = 1 - tuck * .92, tx = hipX - 15 * Math.cos(up) - fat * 4, ty = hipY + 7 - 13 * Math.sin(up) * .6, q = [P[I.t1x], P[I.t1y] + Math.sin(t * 1.3) * 2 * sw, P[I.t2x] - lag * .6, P[I.t2y] + (Math.sin(t * 1.3 - .8) * 6) * sw + run * go * 24, P[I.t3x] - lag, P[I.t3y] + (Math.sin(t * 1.3 - 1.7) * 13 + noise(t * .8, 9) * 10) * sw + run * go * 26 * Math.sin(TAU * ph + 1), P[I.tz]];
    let ax = tx, ay = ty, az = 0; const N = 9; for (let i = 1; i <= N; i++) { const u = i / N, v = 1 - u, b1 = 3 * v * v * u, b2 = 3 * v * u * u, b3 = u * u * u, X = tx + b1 * q[0] + b2 * q[2] + b3 * q[4], Y = Math.max(6.6 - hop, ty + b1 * q[1] + b2 * q[3] + b3 * q[5]), Z = q[6] * Math.sin(Math.min(1, u * 1.5) * PI * .5) + Math.sin(t * 1.1 - u * 2) * 5 * sw * u; put(ax, ay, az, 6.8 - (i - 1) * .24, X, Y, Z, 6.8 - i * .24, i === 1 ? 9 : 0); ax = X; ay = Y; az = Z; }
  }

  /** Which stretches of a horizontal band does it cover? y is up from the ground, everything in cat units. Fills out with [from, to] pairs and returns how many. */
  spans(y0, y1, pad, out, from = 0) {
    let n = 0; const A = this.A, B = this.B; y0 -= pad * .55; y1 += pad * .55;
    for (let i = from; i < this.n; i++) { const j = i * 4, r = Math.max(A[j + 2], B[j + 2]); if (Math.min(A[j + 1], B[j + 1]) - r > y1 || Math.max(A[j + 1], B[j + 1]) + r < y0) continue;
      let lo = 1e9, hi = -1e9; const L = Math.hypot(B[j] - A[j], B[j + 1] - A[j + 1]), m = Math.max(1, Math.ceil(L / 7)); for (let k = 0; k <= m; k++) { const u = k / m, y = lerp(A[j + 1], B[j + 1], u), R = lerp(A[j + 2], B[j + 2], u), d = y < y0 ? y0 - y : y > y1 ? y - y1 : 0; if (d >= R) continue; const c = Math.sqrt(R * R - d * d), x = lerp(A[j], B[j], u); if (x - c < lo) lo = x - c; if (x + c > hi) hi = x + c; }
      if (hi > lo) { out[n * 2] = lo - pad; out[n * 2 + 1] = hi + pad; n++; } }
    /* merge what touches */
    for (let i = 1; i < n; i++) { const a = out[i * 2], b = out[i * 2 + 1]; let k = i - 1; while (k >= 0 && out[k * 2] > a) { out[k * 2 + 2] = out[k * 2]; out[k * 2 + 3] = out[k * 2 + 1]; k--; } out[k * 2 + 2] = a; out[k * 2 + 3] = b; }
    let m = 0; for (let i = 0; i < n; i++) { if (m && out[i * 2] <= out[m * 2 - 1]) out[m * 2 - 1] = Math.max(out[m * 2 - 1], out[i * 2 + 1]); else { out[m * 2] = out[i * 2]; out[m * 2 + 1] = out[i * 2 + 1]; m++; } }
    return m;
  }
  /** The sound of it: soft ticks, twenty-four a second, that swell and sink with the breath. */
  hum(sound) { if (this.purr < .3 || !sound.on) return; const c = sound.ctx.currentTime; if (!(this._hum >= c)) this._hum = c + .02; while (this._hum < c + .12) { const b = Math.sin(this._hum * 2.4); sound.tone({ f: 46 + b * 5, type: 'sawtooth', a: .008, d: .026, g: .16 * this.purr * (.65 + .35 * Math.abs(b)), lp: 260, when: this._hum }); this._hum += .041; } }
  /** Is a page point on the cat? */
  hit(px, py, pad = 0) { const x = (px - this.x) / this.s, y = (this.y - this.lift - py) / this.s; for (let i = 0; i < this.n; i++) { const j = i * 4, ax = this.A[j], ay = this.A[j + 1], bx = this.B[j] - ax, by = this.B[j + 1] - ay, u = clamp(((x - ax) * bx + (y - ay) * by) / (bx * bx + by * by + 1e-4)); if (Math.hypot(x - ax - bx * u, y - ay - by * u) < lerp(this.A[j + 2], this.B[j + 2], u) + pad) return true; } return false; }
}

const _k = [0, 0];
/* two bones between two points: where is the joint? */
function bend(ax, ay, bx, by, l1, l2, side) { const dx = bx - ax, dy = by - ay, d = Math.max(1e-3, Math.hypot(dx, dy)), m = (l1 + l2) * .995; if (d > m) { const k = d / m; l1 *= k; l2 *= k; } const a = clamp((l1 * l1 - l2 * l2 + d * d) / (2 * d), -l1, l1), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)); _k[0] = ax + dx / d * a - dy / d * h * side; _k[1] = ay + dy / d * a + dx / d * h * side; return _k; }

/* ---------------------------------------------------------------- drawing */
export const CAT_GLSL = `
uniform vec4 uA[${NC}], uB[${NC}], uE[2]; uniform float uK[${NC}]; uniform vec3 uFace; /* nose x, y, and how far the face is turned to you */
float ch(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float cn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(ch(i), ch(i+vec2(1,0)), f.x), mix(ch(i+vec2(0,1)), ch(i+vec2(1,1)), f.x), f.y); }
/* distance to the whole animal; n is the way its surface faces, z how near it is */
float bare_;
float cat(vec2 p, out vec3 n, out float z){ float D = 1e3, W = 1e-5; bare_ = 1e3; n = vec3(0.); z = 0.;
  for (int i = 0; i < ${NC}; i++) { vec4 a = uA[i], b = uB[i]; vec2 ba = b.xy - a.xy, pa = p - a.xy; float t = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-3), 0., 1.), r = mix(a.z, b.z, t); vec2 q = pa - ba * t; float l = length(q), d = l - r, k = uK[i]; bare_ = min(bare_, d);
    float h = k > 0. ? max(k - abs(D - d), 0.) / k : 0.; D = min(D, d) - h * h * k * .25;
    if (d < 7.) { float up = sqrt(max(r * r - l * l, 0.)), zz = mix(a.w, b.w, t) + up, w = exp(clamp(zz, -40., 60.) * .42 - max(d, 0.) * .9); n += w * vec3(q / max(r, l), up / r); z += w * zz; W += w; } }
  bare_ -= D; n = normalize(n / W + vec3(0., 0., 1e-3)); z /= W; float g = -.7 - p.y, h = max(3.4 - abs(D - g), 0.) / 3.4; return max(D, g) + h * h * .85; }`;
const VS = `#version 300 es
precision highp float; uniform vec4 uBox; out vec2 p; void main(){ vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1); p = mix(uBox.xy, uBox.zw, k); gl_Position = vec4(k * 2. - 1., 0., 1.); }`;
const FS = `#version 300 es
precision highp float; precision highp int; out vec4 o; in vec2 p; uniform float uPx, uWide, uTilt, uShade, uNight; uniform vec2 uLook; uniform vec4 uIris; ${CAT_GLSL}
void main(){ vec3 n; float z; float d = cat(p, n, z); d += (cn(p * 1.35) - .5) * .26 + (cn(p * 2.9) - .5) * .34 * smoothstep(1., .45, uPx); float a = smoothstep(uPx * .75, -uPx * .75, d);
  vec3 c = vec3(.0085, .0078, .0102); float hair = cn(vec2(dot(p, vec2(.9, .35)), dot(p, vec2(-.35, .9)) * 4.2) * .55); vec3 L = normalize(vec3(-.35, .80, .55)); float lit = max(dot(n, L), 0.), rim = pow(1. - n.z, 2.6) * smoothstep(-.3, .9, n.y) * smoothstep(1.9, .5, bare_) * mix(.34, 1., smoothstep(-5.5, -1.5, d)); c += vec3(.026, .0245, .031) * lit * lit * lit * (.55 + .9 * hair) + vec3(.088, .083, .100) * rim * (.45 + .9 * hair) * uShade; c *= mix(.30, 1., smoothstep(-26., 6., z)); c = mix(c, c * 2.4 + vec3(.05, .055, .075) * rim * 2., uNight);
  float ink = a;
  /* the nose and the mouth */
  if (uFace.z > .02 || true) { vec2 q = p - uFace.xy; float nz = smoothstep(uPx, -uPx, length(q * vec2(1., 1.25)) - 1.9); c = mix(c, vec3(.16, .10, .105), nz * a); }
  /* eyes */
  for (int i = 0; i < 2; i++) { vec4 e = uE[i]; if (e.w < .16) continue; vec2 q = p - e.xy; if (e.z < .16) { vec2 r = vec2(q.x / mix(.42, 1., e.w), q.y); c = mix(c, vec3(.085, .080, .092), smoothstep(.75 + uPx, .1, abs(r.y + .9 - r.x * r.x * .09)) * smoothstep(5., 4., abs(r.x)) * a); continue; } float s = i == 0 ? 1. : -1.; float cs = cos(uTilt), sn = sin(uTilt); q = vec2(cs * q.x + sn * q.y, -sn * q.x + cs * q.y); q.x /= mix(.42, 1., e.w); vec2 w = q / vec2(4.7, 4.4 * max(e.z, .06)); float al = pow(abs(w.x), 1.7) + w.y * w.y; float in_ = smoothstep(1. + uPx * .5, 1. - uPx * .5, al); if (in_ <= 0.) { c *= 1. - .6 * exp(-max(al - 1., 0.) * 2.); continue; } vec2 g = q - uLook * 1.25; float iris = length(g) / 4.6; vec3 y = mix(vec3(1.0, .66, .10), vec3(.62, .40, .03), smoothstep(.35, 1., iris)); y = mix(y, vec3(.80, .86, .18), smoothstep(.75, .25, iris) * .55); y = mix(y, uIris.rgb, uIris.a); float pw = mix(1.0, 3.1, uWide); float pu = smoothstep(uPx, -uPx, length(g / vec2(pw, 3.7)) * pw - pw); y = mix(y, vec3(.012), pu); y += vec3(.95) * smoothstep(uPx * .8, -uPx * .8, length(q - vec2(-1.3, 1.5)) - .85) * (1. - uIris.a * .4); y *= mix(mix(.55, 1., uIris.a * .8), 1., smoothstep(1.2, -.6, w.y)); c = mix(c, y, in_); }
  /* whiskers */
  float wh = 0.; if (d < 26.) { vec2 b = uFace.xy + vec2(0., -4.5); for (int k = 0; k < 2; k++) { float sd = k == 0 ? 1. : -1.; float show = mix(sd * uLook.x > -2. ? .7 : .3, 1., uFace.z); for (int i = 0; i < 3; i++) { vec2 q = (p - b) * vec2(sd, 1.); float an = -.22 + float(i) * .20; vec2 dir = vec2(cos(an), sin(an)); float x = dot(q, dir), y = dot(q, vec2(-dir.y, dir.x)) + x * x * .010; float th = mix(.42, .12, clamp(x / 25., 0., 1.)) ; wh = max(wh, smoothstep(th + uPx * .62, th - uPx * .38, abs(y)) * min(1., th / uPx * 1.6) * smoothstep(1.5, 4., x) * smoothstep(26., 22., x) * show); } } wh *= clamp(uShade, 0., 1.); }
  c = mix(c, vec3(.30, .29, .31), wh * .6 * a); float wo = wh * mix(.85, .5, uNight) * (1. - a); vec3 out_ = c * a + mix(vec3(.010), vec3(.42), uNight) * wo; float A = a + wo;
  out_ = mix(out_ * 12.92, 1.055 * pow(max(out_, 0.), vec3(1. / 2.4)) - .055 * A, step(.0031308, out_)); o = vec4(max(out_, 0.), A); }`;

/**
 * A small see-through canvas with the cat in it. It draws at the size you ask for. Its shaders compile on the side, so that
 * no room has to stop for a cat: ready() is true as soon as it can be drawn, and until then draw() does nothing.
 */
export class CatView {
  constructor(host, { box = [-190, -10, 176, 200] } = {}) {
    const c = (this.canvas = document.createElement('canvas')); c.setAttribute('aria-hidden', 'true'); c.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;will-change:transform'; host.append(c);
    const gl = (this.gl = context(c, { alpha: true, premultipliedAlpha: true, powerPreference: 'default' })), p = (this.prog = gl.createProgram()); this.parts = [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]].map(([type, src]) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); return s; }); gl.linkProgram(p); this.side = gl.getExtension('KHR_parallel_shader_compile');
    this.box = box; this.shade = 1; this.night = 0; this.iris = [0, 0, 0, 0]; this.w = 0; this.at = null; this._box = new Float32Array(4); this._face = new Float32Array(3);
  }
  ready() {
    if (this.at) return true; const { gl, prog: p, side } = this; if (gl.isContextLost() || (side && !gl.getProgramParameter(p, side.COMPLETION_STATUS_KHR))) return false;
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('The cat did not compile. ' + this.parts.map((s) => gl.getShaderInfoLog(s)).join(' '));
    this.at = Object.fromEntries(['uBox', 'uA', 'uB', 'uK', 'uE', 'uFace', 'uPx', 'uWide', 'uTilt', 'uLook', 'uShade', 'uNight', 'uIris'].map((k) => [k, gl.getUniformLocation(p, k)])); gl.useProgram(p); gl.bindVertexArray(gl.createVertexArray()); return true;
  }
  draw(cat) {
    if (!this.ready()) return;
    const { gl, box, canvas: c, at, _box: b, _face: f } = this, s = cat.s, W = box[2] - box[0], H = box[3] - box[1], pr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(W * s * pr), h = Math.round(H * s * pr);
    if (this.w !== w || this.h !== h) { this.w = c.width = w; this.h = c.height = h; c.style.width = w / pr + 'px'; c.style.height = h / pr + 'px'; gl.viewport(0, 0, w, h); }
    const x = Math.round((cat.x + box[0] * s) * pr) / pr, y = Math.round((cat.y - cat.lift - box[3] * s) * pr) / pr; c.style.transform = `translate3d(${x}px,${y}px,0)`;
    /* where its feet stay put, whatever the rounding */
    const ox = (cat.x - x) / s, oy = (y + H * s - (cat.y - cat.lift)) / s; b[0] = -ox; b[1] = -oy; b[2] = W - ox; b[3] = H - oy; f[0] = cat.nose[0]; f[1] = cat.nose[1]; f[2] = clamp(cat.faceZ);
    gl.uniform4fv(at.uBox, b); gl.uniform4fv(at.uA, cat.A); gl.uniform4fv(at.uB, cat.B); gl.uniform1fv(at.uK, cat.K); gl.uniform4fv(at.uE, cat.E); gl.uniform3fv(at.uFace, f); gl.uniform2fv(at.uLook, cat.eyeLook); gl.uniform4fv(at.uIris, this.iris); gl.uniform1f(at.uPx, 1 / (s * pr)); gl.uniform1f(at.uWide, cat.wide); gl.uniform1f(at.uTilt, cat.tiltHead); gl.uniform1f(at.uShade, this.shade); gl.uniform1f(at.uNight, this.night);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
