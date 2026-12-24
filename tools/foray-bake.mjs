/** Works out the slow light of FORAY once and saves it. node tools/foray-bake.mjs canyon dunes ... */
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import * as esbuild from 'esbuild';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), dir = path.join(root, 'assets/foray'); fs.mkdirSync(dir, { recursive: true });
const tmp = path.join(dir, 'bake.tmp.js'); await esbuild.build({ entryPoints: [path.join(root, 'src/rooms/foray/bake.js')], bundle: true, format: 'esm', target: 'es2022', outfile: tmp, logLevel: 'error' }); process.on('exit', () => fs.rmSync(tmp, { force: true }));
for (const name of process.argv.slice(2)) {
  const said = execFileSync('node', ['tools/shot.mjs', 'rooms/foray.html?off', '--cap', '--do', `eval import('/assets/foray/bake.tmp.js').then((m) => m.bake('${name}'))`], { cwd: root, maxBuffer: 1e9, encoding: 'utf8' });
  const line = said.split('\n').find((l) => l.startsWith('= {')); if (!line) { console.log(said.slice(0, 3000)); throw new Error('nothing came back for ' + name); }
  const rest = said.split('\n').filter((l) => l !== line && l.trim()).join('\n').slice(0, 2000); if (rest) console.log(rest);
  const { data, note } = JSON.parse(line.slice(2)), file = path.join(dir, name + '.bin'); fs.writeFileSync(file, Buffer.from(data, 'base64')); console.log(file, fs.statSync(file).size, 'bytes', JSON.stringify(note ?? ''));
}
