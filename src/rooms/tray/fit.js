/*
 * Keeps the box where it belongs on the page. For the way the camera looks now it finds how near it can come and how
 * far the picture must shift so that no corner of the box touches the words, the arrow or the edge of the window.
 */
import { clamp, lerp, smooth } from '../../engine/math.js';

const P = []; for (const x of [-6.42, 6.42]) for (const z of [-4.62, 4.62]) P.push([x, -.93, z], [x, .2, z]); for (let i = 1; i < 6; i++) P.push([lerp(-6.42, 6.42, i / 6), -.93, 4.62], [lerp(-6.42, 6.42, i / 6), -.93, -4.62]); for (let i = 1; i < 4; i++) P.push([6.42, -.93, lerp(-4.62, 4.62, i / 4)], [-6.42, -.93, lerp(-4.62, 4.62, i / 4)]);
for (let a = 30; a <= 150; a += 15) P.push([Math.cos(a / 57.296) * 6.6, .21 + Math.sin(a / 57.296) * 5.5, 0]);
const out = { d: 30, x: 0, y: 0 };

/** fov in radians, target as [x, y, z], words: only on a phone held sideways, where the title, the way on and the switch end (tray.js). Returns distance and the shift in parts of the window. */
export function fit(yaw, pitch, fov, target, w, h, words) {
  const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch), k = h / 2 / Math.tan(fov / 2), tall = w <= 720 && !words, half = w <= 540 && h <= 480 /* a phone that shows only half of the page */, top = words ? 38 : half ? 122 : tall ? 138 : 88, low = h - (words ? 20 : half ? 90 : tall ? 236 : 92);
  const left = (y) => (words ? lerp(.015 * w, words.lx, smooth(words.ly - 24, words.ly, y)) : tall ? -.24 * w : lerp(.03 * w, Math.min(352, w * .3), smooth(h - 300, h - 235, y))), right = (y) => (words ? Math.min(lerp(words.dx, .985 * w, smooth(words.dy, words.dy + 24, y)), lerp(.985 * w, words.nx, smooth(words.ny - 24, words.ny, y))) : tall ? 1.24 * w : lerp(.972 * w, w - 215, smooth(h - 150, h - 105, y)));
  const test = (d) => {
    let y0 = 1e9, y1 = -1e9; for (const q of P) { const a = q[0] - target[0], b = q[1] - target[1], c = q[2] - target[2], z = d - (a * sy * cp + b * sp + c * cy * cp); q.X = w / 2 + (a * cy - c * sy) / z * k; q.Y = h / 2 - (b * cp - (a * sy + c * cy) * sp) / z * k; y0 = Math.min(y0, q.Y); y1 = Math.max(y1, q.Y); }
    if (y1 - y0 > low - top) return false; const dy = clamp((top + low) / 2 - (y0 + y1) / 2, top - y0, low - y1); let a = -1e9, b = 1e9; for (const q of P) { a = Math.max(a, left(q.Y + dy) - q.X); b = Math.min(b, right(q.Y + dy) - q.X); }
    if (a > b) return false; out.x = clamp(w * (tall ? 0 : .02), a, b) / w; out.y = dy / h; return true;
  };
  let a = 12, b = 110; for (let i = 0; i < 11; i++) { const m = (a + b) / 2; if (test(m)) b = m; else a = m; } test(b); out.d = b; return out;
}
