/*
 * One flight line through all seven places. S counts places: 0 is the desk, 1 the canyon ... 7 the aurora, 8 the desk again.
 * The world is one piece of space, metres, y up, the flight goes towards -z. The cabin at the start is built 38 times too big,
 * so the glass prism on its desk is exactly as large as the canyon that begins inside it. The cabin at the end is life size.
 * Nothing but numbers: the second thread reads this file as well, and it knows no three.js.
 */
import { clamp, lerp, smooth } from '../../engine/math.js';

export const K = 38;               // how much bigger the first cabin is
export const WATER = -8;           // height of the pool, the sea and the wet street
export const END = 8;

/* S, z, speed in metres per place. Between the pins a cubic keeps both the position and the speed continuous. */
const PINS = [
  [0, 57, 185], [0.2, 26, 125], [0.45, 0, 60], [0.6, -7.5, 42], [1, -23, 38], [1.5, -46, 62], [2, -108, 165], [2.5, -190, 150], [2.75, -220, 80],
  [3, -235, 44], [3.5, -255, 40], [4, -276, 46], [4.5, -299, 38], [5, -320, 44], [5.5, -341, 36], [6, -378, 105], [6.5, -482, 370], [7, -776, 760], [7.5, -1300, 900], [7.75, -1474, 230], [7.88, -1488.6, 44], [8, -1491.0, 185 / K],
];
export function zAt(S) {
  S = clamp(S, 0, END); let i = 0; while (i < PINS.length - 2 && S > PINS[i + 1][0]) i++;
  const [a, za, va] = PINS[i], [b, zb, vb] = PINS[i + 1], h = b - a, t = (S - a) / h, t2 = t * t, t3 = t2 * t;
  return za * (2 * t3 - 3 * t2 + 1) - va * h * (t3 - 2 * t2 + t) + zb * (-2 * t3 + 3 * t2) - vb * h * (t3 - t2);
}
/** Which S is the camera at when it reaches this z. */
export function sAt(z) { let a = 0, b = END; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (zAt(m) > z) a = m; else b = m; } return (a + b) / 2; }

/* a smooth curve through points (natural cubic spline) */
export function spline(pts) {
  const n = pts.length, x = pts.map((p) => p[0]), y = pts.map((p) => p[1]), u = new Float64Array(n), m = new Float64Array(n);
  for (let i = 1; i < n - 1; i++) { const s = (x[i] - x[i - 1]) / (x[i + 1] - x[i - 1]), p = s * m[i - 1] + 2; m[i] = (s - 1) / p; u[i] = (6 * ((y[i + 1] - y[i]) / (x[i + 1] - x[i]) - (y[i] - y[i - 1]) / (x[i] - x[i - 1])) / (x[i + 1] - x[i - 1]) - s * u[i - 1]) / p; }
  for (let i = n - 2; i >= 0; i--) m[i] = m[i] * m[i + 1] + u[i];
  return (v) => { let a = 0, b = n - 1; while (b - a > 1) { const k = (a + b) >> 1; if (x[k] > v) b = k; else a = k; } const h = x[b] - x[a], p = (x[b] - v) / h, q = (v - x[a]) / h; return p * y[a] + q * y[b] + ((p ** 3 - p) * m[a] + (q ** 3 - q) * m[b]) * h * h / 6; };
}
const GLIDE = 0.15;                // slope of the last straight line: valley, window, desk, glass
export const ENTRY = 1.52;         // height at which the ray goes into the glass
export const HOME = { z: PINS.at(-1)[1] - PINS[0][1] / K, y: 52 };             // the glass on the desk of the last cabin, front face, desk height
const line0 = (z) => ENTRY + GLIDE * z, line1 = (z) => HOME.y + ENTRY / K + GLIDE * (z - HOME.z);

const Y = spline([[-1500, line1(-1500)], [-1490, line1(-1490)], [-1482, line1(-1482)], [-1476, line1(-1476)], [-1462, 55.95], [-1444, 56.1], [-1400, 56.3], [-1340, 57.2], [-1280, 60.4], [-1220, 67], [-1150, 79], [-1060, 103], [-960, 130], [-880, 144.4], [-826, 146.8], [-776, 144.6], [-690, 139], [-585, 116], [-500, 62], [-455, 22], [-420, 2], [-396, -4.6], [-378, -6.25], [-362, -6.55], [-350, -6.75], [-341, -8], [-331, -11.0], [-320, -13.3], [-311, -13.2], [-303, -10.6], [-299, -8], [-291, -2.6], [-284, 1.6], [-276, 3.9], [-265, 4.0], [-255, 3.7], [-245, 3.5], [-235, 3.9], [-224, 7.2], [-212, 13.2], [-200, 16.6], [-190, 16.4], [-165, 12.6], [-140, 9.2], [-108, 7.2], [-80, 5.6], [-60, 3.2], [-46, 1.95], [-34, 1.7], [-22, 1.62], [-12, 1.42], [-6, 1.16], [0, line0(0)], [4, line0(4)], [10, line0(10)], [30, line0(30)], [60, line0(60)]].sort((a, b) => a[0] - b[0]));
const X = spline([[-1500, 0], [-1380, 0], [-1300, 0], [-1200, -5], [-1080, 3], [-960, 9], [-850, 2], [-776, 0], [-690, -3], [-560, 0], [-420, 0], [-378, 0], [-341, 0], [-320, 0.6], [-299, 0], [-284, 0], [-268, -0.6], [-250, 0], [-222, 0], [-196, 0], [-160, 2.6], [-118, -2.6], [-78, 1.6], [-52, 0], [-46, 0], [60, 0]].sort((a, b) => a[0] - b[0]));
export const pathY = (z) => (z < -1482 ? line1(z) : Y(z));
export const pathX = (z) => (z > -44 ? 0 : X(z) * smooth(-44, -60, z) * (1 - smooth(-1300, -1400, z)));

const FOV = spline([[0, 34], [0.25, 39], [0.5, 50], [1, 54], [1.5, 54], [2, 52], [2.5, 54], [3, 54], [3.5, 58], [4, 56], [4.5, 60], [5, 60], [5.5, 60], [6, 58], [6.5, 60], [7, 56], [7.3, 54], [7.55, 46], [7.8, 37], [8, 34]]);

const e = 0.05, spot = () => ({ x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }, normalize() { const l = Math.hypot(this.x, this.y, this.z) || 1; return this.set(this.x / l, this.y / l, this.z / l); } });
/** Camera at S: position, heading, field of view, and the size of things here (1 = human, 1/38 in the last cabin). */
export function pose(S, out = { p: spot(), f: spot(), roll: 0, fov: 50, unit: 1 }) {
  S = clamp(S, 0, END); const z = zAt(S), d = e;
  out.p.set(pathX(z), pathY(z), z);
  out.f.set(pathX(z - d) - pathX(z + d), pathY(z - d) - pathY(z + d), -2 * d).normalize();
  const w = 6, yawIn = (pathX(z - w) - 2 * pathX(z) + pathX(z + w)) / (w * w);
  out.roll = clamp(-yawIn * 9, -0.16, 0.16) * smooth(0.7, 1.6, S) * (1 - smooth(7.3, 7.7, S));
  out.fov = FOV(S);
  out.unit = Math.exp(lerp(0, -Math.log(K), smooth(7.56, 8, S)));
  return out;
}
