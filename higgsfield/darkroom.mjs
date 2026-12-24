/**
 * RAY[32]: the darkroom. Three pictures of one ninja come in (person, mask, X-ray), made one from the other by an image
 * model that keeps everything in place, but only almost. Three pictures go out that lie exactly on top of one another,
 * in front of one and the same vermilion, with an empty strip of it along the upper edge.
 *
 *   lay(ref, img, box)      how img has to be moved and scaled to lie on ref, judged by what both show inside box
 *   move(img, m)            the picture, moved
 *   backdrop(img)           the wall behind the ninja becomes #ea4022, evenly, through every strand of hair
 *
 * Pictures are { w, h, d }, d = RGB bytes. optimize.mjs uses this; nothing here costs anything.
 */
import sharp from 'sharp';

export const WALL = [234, 64, 34];

export async function open(file) { const { data, info } = await sharp(file).removeAlpha().toColourspace('srgb').raw().toBuffer({ resolveWithObject: true }); return { w: info.width, h: info.height, d: data }; }
export const print = (p) => sharp(p.d, { raw: { width: p.w, height: p.h, channels: 3 } });

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** A small grey version, W wide, as floats. what: 'light' or 'edges' (the same thing under any colour of paint). */
async function small(p, W, what) {
  const H = Math.round(p.h * W / p.w), { data } = await print(p).resize(W, H, { kernel: 'lanczos3', fit: 'fill' }).greyscale().raw().toBuffer({ resolveWithObject: true }), g = Float32Array.from(data, (v) => v / 255);
  if (what !== 'edges') return { w: W, h: H, g };
  const e = new Float32Array(W * H); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; e[i] = Math.hypot(g[i + 1] - g[i - 1], g[i + W] - g[i - W]); } return { w: W, h: H, g: e };
}
const at = (p, x, y) => { x = clamp(x, 0, p.w - 1.001); y = clamp(y, 0, p.h - 1.001); const i = x | 0, j = y | 0, a = x - i, b = y - j, k = j * p.w + i; return (p.g[k] * (1 - a) + p.g[k + 1] * a) * (1 - b) + (p.g[k + p.w] * (1 - a) + p.g[k + p.w + 1] * a) * b; };

/** How alike two pictures are inside a box when the second one is moved: 1 is the same. m = { s, x, y }, x and y in widths of the picture. */
function alike(A, B, box, m) {
  const W = A.w, H = A.h, x0 = box[0] * W | 0, y0 = box[1] * H | 0, x1 = box[2] * W | 0, y1 = box[3] * H | 0, st = Math.max(1, Math.round(Math.sqrt((x1 - x0) * (y1 - y0) / 9000))); let n = 0, a = 0, b = 0, aa = 0, bb = 0, ab = 0;
  for (let y = y0; y < y1; y += st) for (let x = x0; x < x1; x += st) { const u = A.g[y * W + x], v = at(B, (x - W / 2) * m.s + W / 2 + m.x * W, (y - H / 2) * m.s + H / 2 + m.y * W); n++; a += u; b += v; aa += u * u; bb += v * v; ab += u * v; }
  return (ab - a * b / n) / Math.sqrt(Math.max(1e-9, (aa - a * a / n) * (bb - b * b / n)));
}

/** Searches coarse to fine. Returns { s, x, y, r }: where a point of ref is found in img, and how alike they are there. */
export async function lay(ref, img, box, { what = 'light', reach = .01, zoom = .02 } = {}) {
  let m = { s: 1, x: 0, y: 0 }, r = -1;
  for (const [W, step, zs, R, Z] of [[672, 1 / 672, .004, Math.ceil(reach * 672), Math.ceil(zoom / .004)], [1344, 1 / 1344, .0015, 2, 3], [2688, .5 / 2688, .0005, 3, 3]]) {
    const [A, B] = await Promise.all([small(ref, W, what), small(img, W, what)]), c = { ...m }; r = -1;
    for (let k = -Z; k <= Z; k++) for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const t = { s: c.s + k * zs, x: c.x + i * step, y: c.y + j * step }, v = alike(A, B, box, t); if (v > r) { r = v; m = t; } }
  }
  return { ...m, r };
}

/** Only the outline: white where somebody is, black where wall is. Of a photograph take what backdrop() found, of an X-ray everything that is not black. */
export function shape(p) {
  const n = p.w * p.h, o = Buffer.alloc(n * 3); for (let i = 0; i < n; i++) { const v = p.wall ? 255 * (1 - clamp(p.wall[i], 0, 1)) : clamp((Math.max(p.d[i * 3], p.d[i * 3 + 1], p.d[i * 3 + 2]) - 9) * 14, 0, 255); o[i * 3] = o[i * 3 + 1] = o[i * 3 + 2] = v; }
  return { w: p.w, h: p.h, d: o };
}

/** The picture as it lies on the reference: bicubic, every channel. */
export function move(p, m) {
  if (Math.abs(m.s - 1) < 1e-5 && Math.abs(m.x) + Math.abs(m.y) < 1e-6) return p;
  const { w, h, d } = p, o = Buffer.alloc(w * h * 3), k = (t, a) => { t = Math.abs(t); return t < 1 ? 1.5 * t * t * t - 2.5 * t * t + 1 : t < 2 ? -.5 * t * t * t + 2.5 * t * t - 4 * t + 2 : 0; }, X = new Int32Array(w * 4), KX = new Float32Array(w * 4);
  for (let x = 0; x < w; x++) { const u = (x - w / 2) * m.s + w / 2 + m.x * w, i = Math.floor(u); for (let q = 0; q < 4; q++) { X[x * 4 + q] = clamp(i - 1 + q, 0, w - 1) * 3; KX[x * 4 + q] = k(u - (i - 1 + q)); } }
  for (let y = 0; y < h; y++) {
    const v = (y - h / 2) * m.s + h / 2 + m.y * w, j = Math.floor(v), rows = [0, 1, 2, 3].map((q) => clamp(j - 1 + q, 0, h - 1) * w * 3), ky = [0, 1, 2, 3].map((q) => k(v - (j - 1 + q)));
    for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) { let s = 0; for (let q = 0; q < 4; q++) { const f = rows[q] + c, z = x * 4; s += ky[q] * (d[f + X[z]] * KX[z] + d[f + X[z + 1]] * KX[z + 1] + d[f + X[z + 2]] * KX[z + 2] + d[f + X[z + 3]] * KX[z + 3]); } o[(y * w + x) * 3 + c] = clamp(Math.round(s), 0, 255); }
  }
  return { w, h, d: o };
}

/**
 * How much of a pixel is wall: 1 where its colour points the same way as the wall's, 0 from about 12 degrees off.
 * Hair is thinner than a pixel, so most of it is partly wall, and exactly that part is painted.
 */
export async function backdrop(p, { wall = WALL, near = 2.5, far = 12, strip = .012 } = {}) {
  const { w, h, d } = p, n = w * h;
  /* the wall as it is, away from the ninja: the colour in small tiles, tiles with a ninja in them borrow from their neighbours */
  const S = 32, tw = Math.ceil(w / S), th = Math.ceil(h / S), mid = [0, 0, 0]; let c0 = 0; for (let y = 0; y < h * .6; y += 7) for (const x0 of [0, w - Math.round(w * .06)]) for (let x = x0; x < x0 + w * .06; x += 7) { const i = (y * w + x) * 3; for (let c = 0; c < 3; c++) mid[c] += d[i + c]; c0++; } for (let c = 0; c < 3; c++) mid[c] /= c0;
  const len = (a, b, c) => Math.hypot(a, b, c) || 1, turn = (r, g, b, q) => Math.acos(clamp((r * q[0] + g * q[1] + b * q[2]) / (len(r, g, b) * len(...q)), -1, 1)) * 57.2958;
  let T = new Float32Array(tw * th * 4); for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) { const s = [0, 0, 0]; let k = 0, all = 0; for (let y = ty * S; y < Math.min(h, ty * S + S); y += 3) for (let x = tx * S; x < Math.min(w, tx * S + S); x += 3) { const i = (y * w + x) * 3; all++; if (turn(d[i], d[i + 1], d[i + 2], mid) < near * 1.4 && len(d[i], d[i + 1], d[i + 2]) > len(...mid) * .85) { for (let c = 0; c < 3; c++) s[c] += d[i + c]; k++; } } const o = (ty * tw + tx) * 4, f = k / all > .5 ? 1 : 0; for (let c = 0; c < 3; c++) T[o + c] = f ? s[c] / k : 0; T[o + 3] = f; }
  for (let it = 0; it < 60; it++) { const N = Float32Array.from(T); for (let ty = 0; ty < th; ty++) for (let tx = 0; tx < tw; tx++) { const o = (ty * tw + tx) * 4; if (T[o + 3]) continue; const s = [0, 0, 0]; let k = 0; for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const X = tx + a, Y = ty + b; if (X < 0 || Y < 0 || X >= tw || Y >= th) continue; const q = (Y * tw + X) * 4; if (T[q + 3]) { for (let c = 0; c < 3; c++) s[c] += T[q + c]; k++; } } if (k) { for (let c = 0; c < 3; c++) N[o + c] = s[c] / k; N[o + 3] = 1; } } T = N; }
  const o = Buffer.alloc(n * 3), W = new Float32Array(n), pure = new Float32Array(n), L = [0, 0, 0];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 3, u = clamp((x + .5) / S - .5, 0, tw - 1.001), v = clamp((y + .5) / S - .5, 0, th - 1.001), a = u | 0, b = v | 0, fu = u - a, fv = v - b; for (let c = 0; c < 3; c++) L[c] = (T[(b * tw + a) * 4 + c] * (1 - fu) + T[(b * tw + a + 1) * 4 + c] * fu) * (1 - fv) + (T[((b + 1) * tw + a) * 4 + c] * (1 - fu) + T[((b + 1) * tw + a + 1) * 4 + c] * fu) * fv;
    const r = d[i], g = d[i + 1], bl = d[i + 2], off = turn(r, g, bl, L), lit = Math.min(1.15, len(r, g, bl) / len(...L)), m = (1 - smooth(near, far, off)) * smooth(.12, .5, lit); W[y * w + x] = m * Math.min(1, lit); pure[y * w + x] = m;
    /* along the upper edge everything ends in wall, so that the page can go on above the picture */
    const e = smooth(strip * h, 0, y + .5); for (let c = 0; c < 3; c++) { const q = d[i + c] + m * lit * (wall[c] - L[c]); o[i + c] = clamp(Math.round(q + (wall[c] - q) * e), 0, 255); }
  }
  /* crumbs: where a hair is as thin as the wall is loud, it breaks, and its far end hangs in the air. Everything that is more than four pixels away from the ninja is wall too */
  const some = new Uint8Array(n); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (pure[y * w + x] < .86) for (let b = Math.max(0, y - 2); b <= Math.min(h - 1, y + 2); b++) for (let a = Math.max(0, x - 2); a <= Math.min(w - 1, x + 2); a++) some[b * w + a] = 1;
  const who = new Int32Array(n), line = new Int32Array(n), size = [0]; for (let i = 0; i < n; i++) { if (!some[i] || who[i]) continue; const id = size.length; let a = 0, z = 1; line[0] = i; who[i] = id; while (a < z) { const q = line[a++], x = q % w, y = (q - x) / w; for (let b = Math.max(0, y - 1); b <= Math.min(h - 1, y + 1); b++) for (let c = Math.max(0, x - 1); c <= Math.min(w - 1, x + 1); c++) { const k = b * w + c; if (some[k] && !who[k]) { who[k] = id; line[z++] = k; } } } size.push(z); }
  const ninja = size.indexOf(Math.max(...size)), G = 4, soft = new Float32Array(n); let crumbs = size.length - 2; for (let i = 0; i < n; i++) if (who[i] && who[i] !== ninja) { const x = i % w, y = (i - x) / w; for (let b = Math.max(0, y - G); b <= Math.min(h - 1, y + G); b++) for (let c = Math.max(0, x - G); c <= Math.min(w - 1, x + G); c++) { const k = b * w + c; if (who[k] !== ninja) { const e = 1 - Math.max(0, Math.hypot(c - x, b - y) - 1) / G; if (e > soft[k]) soft[k] = e; } } }
  for (let i = 0; i < n; i++) if (soft[i] > 0) { const e = Math.min(1, soft[i] * 1.6); for (let c = 0; c < 3; c++) o[i * 3 + c] = Math.round(o[i * 3 + c] + (wall[c] - o[i * 3 + c]) * e); pure[i] += (1 - pure[i]) * e; W[i] += (1 - W[i]) * e; }
  /* where there is nothing but wall for some pixels around, it is painted flat: no grain, and no seam where the page's own wall begins */
  const R = 7, sum = new Float32Array(n); for (let y = 0; y < h; y++) { let a = 0; for (let x = -R; x < w; x++) { if (x + R < w) a += pure[y * w + x + R]; if (x - R - 1 >= 0) a -= pure[y * w + x - R - 1]; if (x >= 0) sum[y * w + x] = a / (Math.min(w - 1, x + R) - Math.max(0, x - R) + 1); } }
  const col = new Float32Array(h); for (let x = 0; x < w; x++) { let a = 0; for (let y = -R; y < h; y++) { if (y + R < h) a += sum[(y + R) * w + x]; if (y - R - 1 >= 0) a -= sum[(y - R - 1) * w + x]; if (y >= 0) col[y] = a / (Math.min(h - 1, y + R) - Math.max(0, y - R) + 1); } for (let y = 0; y < h; y++) { const k = smooth(.972, .997, col[y]); if (k > 0) { const i = (y * w + x) * 3; for (let c = 0; c < 3; c++) o[i + c] = Math.round(o[i + c] + (wall[c] - o[i + c]) * k); } } }
  return { w, h, d: o, wall: W, was: mid.map(Math.round), crumbs };
}
