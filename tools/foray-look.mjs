/* Photographs FORAY at a list of places and lays them out on one sheet.
 *   node tools/foray-look.mjs <name> 1 1.5 2 2.5 ...   [--cols 4] [--cell 480] [--phone] [--igpu] [--ui] [--t 60]
 * --only city,motes   builds just these places (cabin canyon motes dunes flowers forest water city north), which is much quicker
 * --w 1440 --h 900    size of the window                                                                                            */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
const a = process.argv.slice(2), name = a.shift(), at = [], o = { cols: 4, cell: 480, t: 3 }; const flags = [];
for (let i = 0; i < a.length; i++) { if (['--phone', '--igpu'].includes(a[i])) { flags.push(a[i]); o[a[i].slice(2)] = 1; } else if (a[i] === '--ui') o.ui = 1; else if (a[i].startsWith('--')) o[a[i].slice(2)] = a[++i]; else at.push(a[i]); }
const dir = path.join(os.tmpdir(), 'ray32-shots'), steps = at.map((s) => `eval window.__foray?.seek(${s}); step ${o.t}; shot ${name}-${s}`).join('; ');
const r = spawnSync('node', ['tools/shot.mjs', `rooms/foray.html?errors${o.ui ? '' : '&clean'}${o.only ? '&only=' + o.only : ''}`, '--cap', ...flags, ...(o.w ? ['--w', o.w, '--h', o.h] : []), '--do', 'eval new Promise((r) => (function f() { window.__ready === true ? r(1) : setTimeout(f, 30) })()); eval JSON.stringify(window.__foray.marks); ' + (o.pre ? o.pre + '; ' : '') + steps], { encoding: 'utf8' });
console.log((r.stdout + r.stderr).split('\n').filter((l) => l.trim() && !/^= ?(1)?$|shot C:|taskkill|could not be terminated|no running instance|undefined|useProgram/.test(l)).join('\n'));
const files = at.map((s) => path.join(dir, `foray${o.phone ? '-phone' : ''}-${name}-${s}.jpg`));
const q = spawnSync('node', ['tools/sheet.mjs', path.join(dir, `foray-sheet-${name}.jpg`), String(o.cols), String(o.cell), ...files], { encoding: 'utf8' }); console.log((q.stdout + q.stderr).trim());
