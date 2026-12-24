/** Lets the first RAYON cloth settle once and saves where every point came to rest (three 16-bit numbers each). node tools/rayon-bake.mjs */
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join(root, 'assets/rayon/rest.bin'), parts = 12, n = 164 * 92;
const steps = ['wait 5', 'step 1'];
for (let k = 0; k < parts; k++) { const a = Math.floor(n * k / parts), b = Math.floor(n * (k + 1) / parts); steps.push(`eval Array.from({ length: ${(b - a) * 3} }, (_, i) => Math.round(__room.pts[(${a} + (i - i % 3) / 3) * 4 + i % 3] * 8192)).join(' ')`); }
const said = execFileSync('node', ['tools/shot.mjs', 'rooms/rayon.html?bake', '--cap', '--do', steps.join('; ')], { cwd: root, maxBuffer: 1e8, encoding: 'utf8' });
const nums = [...said.matchAll(/^= "([-\d ]+)"$/gm)].flatMap((m) => m[1].split(' ').map(Number));
if (nums.length !== n * 3) throw new Error(`expected ${n * 3} numbers, got ${nums.length}\n${said.slice(0, 600)}`);
fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, Buffer.from(new Int16Array(nums).buffer)); console.log(out, fs.statSync(out).size, 'bytes');
