/*
 * How fast does everything fly past us? A film has 24 pictures a second, a page shows 60 and more, and whoever scrolls slowly
 * sees single pictures. All eight takes are steady flights towards one point, so each spot of the picture moves away from
 * that point at about the same rate all the time. This measures that rate on a grid of 16 x 9 (and how it changes in the
 * course of the take), and writes src/rooms/foray/flow.js: with it the page can carry on between two pictures.
 *   node higgsfield/flow.mjs            all takes
 *   node higgsfield/flow.mjs fly-2-red  one take, only look
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GOAL } from '../src/rooms/foray/takes.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), W = 472, H = 268, GX = 16, GY = 9, PARTS = 12;
const TAKES = ['fly-1-desk', 'fly-2-red', 'fly-3-orange', 'fly-4-yellow', 'fly-5-green', 'fly-6-blue', 'fly-7-indigo', 'fly-8-violet'];

const pictures = (id) => new Promise((ok, no) => {
  const c = spawn('ffmpeg', ['-v', 'error', '-i', path.join(ROOT, 'higgsfield/renders', id + '.mp4'), '-vf', `scale=${W}:${H}:flags=area,format=gray`, '-f', 'rawvideo', '-'], { stdio: ['ignore', 'pipe', 'inherit'] }), b = [];
  c.stdout.on('data', (d) => b.push(d)); c.on('error', no); c.on('close', () => { const all = Buffer.concat(b), n = Math.floor(all.length / (W * H)); ok(Array.from({ length: n }, (_, i) => all.subarray(i * W * H, (i + 1) * W * H))); });
});
const at = (f, x, y) => { x = Math.min(W - 1.001, Math.max(0, x)); y = Math.min(H - 1.001, Math.max(0, y)); const i = x | 0, j = y | 0, a = x - i, b = y - j, o = j * W + i; return (f[o] * (1 - a) + f[o + 1] * a) * (1 - b) + (f[o + W] * (1 - a) + f[o + W + 1] * a) * b; };

/** The growth from picture A to picture B around one spot, and how sure that is. */
function growth(A, B, gx, gy, px, py) {
  const cx = (gx + .5) / GX * W, cy = (gy + .5) / GY * H, pts = []; for (let y = -16; y <= 16; y += 3) for (let x = -16; x <= 16; x += 3) { const X = cx + x, Y = cy + y; if (X > 1 && Y > 1 && X < W - 2 && Y < H - 2) pts.push([X, Y, at(B, X, Y)]); }
  const err = (e) => { let s = 0; for (const [X, Y, v] of pts) s += Math.abs(v - at(A, px + (X - px) / (1 + e), py + (Y - py) / (1 + e))); return s / pts.length; };
  let best = 0, low = Infinity, sum = 0, n = 0; const E = []; for (let e = -.012; e <= .1001; e += .004) { const v = err(e); E.push([e, v]); sum += v; n++; if (v < low) { low = v; best = E.length - 1; } }
  let e = E[best][0]; if (best && best < E.length - 1) { const a = E[best - 1][1], b = E[best][1], c = E[best + 1][1], d = a - 2 * b + c; if (d > 1e-6) e += .004 * (a - c) / (2 * d); }
  return [e, Math.max(0, (sum / n - low) / (low + 1.5))];
}

async function measure(id, k) {
  const f = await pictures(id), [vx, vy, vx2 = vx, vy2 = vy] = GOAL[k], M = f.length - 1, cells = Array.from({ length: GX * GY }, () => []);
  for (let n = 1; n < M; n += 2) { const t = n / M, px = (vx + (vx2 - vx) * t) * W, py = (vy + (vy2 - vy) * t) * H; for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) cells[y * GX + x].push([n, ...growth(f[n], f[n + 1], x, y, px, py)]); }
  /* rate at a spot = map(spot) x pace(time) */
  let pace = new Array(PARTS).fill(1), map; const part = (n) => Math.min(PARTS - 1, Math.floor(n / M * PARTS));
  for (let round = 0; round < 4; round++) {
    map = cells.map((c) => { const v = c.map(([n, e, w]) => [e / Math.max(.05, pace[part(n)]), w * w * pace[part(n)] ** 2]).filter((q) => q[1] > .02).sort((a, b) => a[0] - b[0]), all = v.reduce((a, q) => a + q[1], 0); let s = 0; for (const q of v) if ((s += q[1]) >= all / 2) return [Math.max(0, q[0]), all]; return [0, 0]; });
    pace = pace.map((_, p) => { let a = 1e-9, b = 1e-9; cells.forEach((c, i) => { for (const [n, e, w] of c) if (part(n) === p) { a += w * map[i][1] * e * map[i][0]; b += w * map[i][1] * map[i][0] ** 2; } }); return Math.max(0, a / b); });
    const m = pace.reduce((a, b) => a + b) / PARTS || 1; pace = pace.map((v) => v / m);
  }
  /* neighbours help where nothing could be measured, a flat sky for example */
  const soft = map.map((_, i) => { const x = i % GX, y = i / GX | 0; let a = 0, b = 1e-6; for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const X = x + u, Y = y + v; if (X < 0 || Y < 0 || X >= GX || Y >= GY) continue; const [e, w] = map[Y * GX + X], g = Math.exp(-(u * u + v * v) * 1.3) * (w + .02); a += e * g; b += g; } return a / b; });
  /* how much of the change from one picture to the next does that explain? */
  let still = 0, moved = 0, off = 0, count = 0; const rate = (X, Y) => { const u = Math.min(GX - 1.001, Math.max(0, X / W * GX - .5)), v = Math.min(GY - 1.001, Math.max(0, Y / H * GY - .5)), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * GX + i; return (soft[o] * (1 - a) + soft[o + 1] * a) * (1 - b) + (soft[o + GX] * (1 - a) + soft[o + GX + 1] * a) * b; };
  for (let n = 2; n < M; n += 9) { const t = n / M, px = (vx + (vx2 - vx) * t) * W, py = (vy + (vy2 - vy) * t) * H; for (let Y = 6; Y < H - 6; Y += 3) for (let X = 6; X < W - 6; X += 3) { const e = rate(X, Y) * pace[part(n)], b = f[n + 1][Y * W + X], d = Math.hypot(X - px, Y - py) * e; still += Math.abs(b - f[n][Y * W + X]); moved += Math.abs(b - at(f[n], px + (X - px) / (1 + e), py + (Y - py) / (1 + e))); off += d; count++; } }
  return { id, map: soft.map((v) => Math.round(v * 1e4)), pace: pace.map((v) => Math.round(v * 100)), left: moved / still, step: off / count * 4 };
}

const only = process.argv[2], list = TAKES.filter((t) => !only || t === only), res = [];
if (process.env.FLOW_ONE) { process.stdout.write(JSON.stringify(await measure(process.env.FLOW_ONE, TAKES.indexOf(process.env.FLOW_ONE)))); process.exit(0); }
const queue = list.slice(); await Promise.all(Array.from({ length: 4 }, async () => { let id; while ((id = queue.shift())) res.push(await new Promise((ok, no) => { const c = spawn(process.execPath, [fileURLToPath(import.meta.url)], { env: { ...process.env, FLOW_ONE: id }, stdio: ['ignore', 'pipe', 'inherit'] }); let s = ''; c.stdout.on('data', (d) => { s += d; }); c.on('close', () => { try { ok(JSON.parse(s)); } catch (e) { no(e); } }); })); }));
res.sort((a, b) => TAKES.indexOf(a.id) - TAKES.indexOf(b.id));
for (const r of res) console.log(`  ${r.id.padEnd(14)} moves ${r.step.toFixed(1)} px a picture on average, up to ${(Math.max(...r.map) / 100).toFixed(1)} %; pace ${r.pace.join(' ')}; left over ${(r.left * 100).toFixed(0)} %`);
if (only) { for (let y = 0; y < GY; y++) console.log('   ' + res[0].map.slice(y * GX, (y + 1) * GX).map((v) => String(v).padStart(4)).join('')); }
else { fs.writeFileSync(path.join(ROOT, 'src/rooms/foray/flow.js'), `/* Written by higgsfield/flow.mjs: how fast each spot of the eight takes moves away from the point they fly to. map: 16 x 9 spots from the upper left, ten thousandths a picture. pace: the same in the course of the take, hundredths. */\nexport const FLOW = ${JSON.stringify(res.map((r) => ({ map: r.map, pace: r.pace })))};\n`); console.log('\n  src/rooms/foray/flow.js written\n'); }
