/* Prints the flight line of FORAY, to check heights and slopes: node tools/foray-path.mjs */
import * as esbuild from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
globalThis.location = { search: '' }; globalThis.document = { documentElement: { classList: { contains: () => false, add() {} } } }; globalThis.window = globalThis; globalThis.localStorage = { getItem: () => null };
const out = await esbuild.build({ entryPoints: [path.join(ROOT, 'src/rooms/foray/path.js')], bundle: true, format: 'esm', write: false, absWorkingDir: ROOT });
const m = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].contents).toString('base64'));
const step = Number(process.argv[2] || 0.1);
for (let S = 0; S <= 8.0001; S += step) { const p = m.pose(S), q = m.pose(Math.min(8, S + 0.001)); console.log(`S ${S.toFixed(2)}  z ${p.p.z.toFixed(1).padStart(8)}  y ${p.p.y.toFixed(2).padStart(7)}  x ${p.p.x.toFixed(2).padStart(6)}  pitch ${(Math.asin(p.f.y) * 57.3).toFixed(1).padStart(6)}  yaw ${(Math.atan2(p.f.x, -p.f.z) * 57.3).toFixed(1).padStart(5)}  roll ${(p.roll * 57.3).toFixed(1).padStart(5)}  fov ${p.fov.toFixed(0)}  v ${((p.p.z - q.p.z) * 1000).toFixed(1).padStart(7)}  unit ${p.unit.toFixed(3)}`); }
