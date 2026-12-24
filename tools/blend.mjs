/*
 * Run a Blender script without a window, one at a time: this machine has one graphics card and little memory.
 *   node tools/blend.mjs blender/tray.py -- --any --args
 * Prints lines that start with "RAY" plus errors. Exits with Blender's own exit code.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
const EXE = 'C:/Program Files/Blender Foundation/Blender 5.3/blender.exe';
const [script, ...rest] = process.argv.slice(2);
const LOCK = path.join(os.tmpdir(), 'ray32-blender.lock');
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
for (let told = false; ;) {
  try { fs.writeFileSync(LOCK, String(process.pid), { flag: 'wx' }); break; }
  catch { const pid = Number(fs.existsSync(LOCK) && fs.readFileSync(LOCK, 'utf8')); if (pid && !alive(pid)) { fs.rmSync(LOCK, { force: true }); continue; } if (!told) { console.log('waiting for another Blender job'); told = true; } await new Promise((r) => setTimeout(r, 500)); }
}
process.on('exit', () => fs.rmSync(LOCK, { force: true }));
const t0 = Date.now();
const p = spawn(EXE, ['-b', '--factory-startup', '--python-exit-code', '1', '-P', script, ...rest], { stdio: ['ignore', 'pipe', 'pipe'] });
let tail = [];
const show = (chunk) => { for (const l of chunk.toString().split(/\r?\n/)) { if (!l.trim()) continue; tail.push(l); if (tail.length > 40) tail.shift(); if (/^RAY|Error|Traceback|Exception|^\s+File |out of memory/i.test(l)) console.log(l); } };
p.stdout.on('data', show); p.stderr.on('data', show);
p.on('close', (code) => { if (code) console.log('--- last lines\n' + tail.join('\n')); console.log(`blender finished with ${code} after ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exit(code); });
