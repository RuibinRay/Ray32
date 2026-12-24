/*
 * Makes the preview films on the homepage walls loop softly: where the last picture is far from the first one, the last
 * half second dissolves into the beginning. Films that already close by themselves are left alone, and a film that has
 * been through here carries a note in its metadata, so it is never encoded twice.
 *   node tools/loop.mjs                 every film in assets/previews that needs it
 *   node tools/loop.mjs tray respray    only these          --dry   only say what would happen          --dir X   another folder
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
const argv = process.argv.slice(2), dry = argv.includes('--dry'), di = argv.indexOf('--dir'), dir = di > -1 ? path.resolve(argv[di + 1]) : path.resolve(import.meta.dirname, '../assets/previews'), only = argv.filter((a, i) => !a.startsWith('--') && argv[i - 1] !== '--dir');
const W = 96, H = 54, S = W * H, NOTE = 'loops softly';
const run = (cmd, args, bin) => new Promise((ok, no) => { const c = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] }), b = []; let e = ''; c.stdout.on('data', (d) => b.push(d)); c.stderr.on('data', (d) => (e += d)); c.on('close', (k) => (k ? no(new Error(e.trim().slice(0, 300))) : ok(bin ? Buffer.concat(b) : Buffer.concat(b).toString()))); });
const list = fs.readdirSync(dir).filter((f) => f.endsWith('.mp4') && !f.includes('.tmp') && (!only.length || only.includes(f.slice(0, -4)))), queue = [...list]; let done = 0;
async function one(f) {
  const src = path.join(dir, f), info = JSON.parse(await run('ffprobe', ['-v', 'error', '-show_entries', 'format_tags=comment:stream=r_frame_rate,nb_frames', '-select_streams', 'v', '-of', 'json', src]));
  if (info.format?.tags?.comment === NOTE) return;
  const b = await run('ffmpeg', ['-v', 'error', '-i', src, '-vf', `scale=${W}:${H}`, '-pix_fmt', 'gray', '-f', 'rawvideo', '-'], true), n = b.length / S;
  const dif = (i, j) => { let s = 0; for (let k = 0; k < S; k++) s += Math.abs(b[i * S + k] - b[j * S + k]); return s / S; };
  const steps = []; for (let i = 1; i < n; i++) steps.push(dif(i - 1, i)); steps.sort((x, y) => x - y); const seam = dif(n - 1, 0), usual = steps[Math.floor(steps.length * .8)];
  if (seam < Math.max(1, usual * 1.6)) return;
  const [p, q] = info.streams[0].r_frame_rate.split('/').map(Number), F = Math.round(p / q * (seam > 40 ? .6 : .45)); done++;
  console.log(`${f.padEnd(20)} the last picture is ${seam.toFixed(1)} away from the first, a usual step is ${usual.toFixed(1)}: ${F} pictures of dissolve`); if (dry) return;
  /* the tail lies over the head and goes away; what is left in between stays as it is */
  const g = `[0:v]split=3[a][b][c];[a]trim=start_frame=0:end_frame=${F},setpts=PTS-STARTPTS[head];[b]trim=start_frame=${n - F}:end_frame=${n},setpts=PTS-STARTPTS[tail];[c]trim=start_frame=${F}:end_frame=${n - F},setpts=PTS-STARTPTS[mid];[tail][head]blend=all_expr='A+(B-A)*(3*pow((N+1)/${F + 1},2)-2*pow((N+1)/${F + 1},3))'[x];[x][mid]concat=n=2:v=1:a=0,format=yuv420p[o]`;
  /* as sharp as the film was made: x264 writes its own settings into the file */
  const crf = +(/crf=([\d.]+)/.exec(fs.readFileSync(src, 'latin1')) || [])[1] || 25, before = fs.statSync(src).size;
  const tmp = src.replace('.mp4', '.tmp.mp4'); await run('ffmpeg', ['-v', 'error', '-y', '-i', src, '-filter_complex', g, '-map', '[o]', '-r', `${p}/${q}`, '-c:v', 'libx264', '-preset', 'slow', '-crf', String(Math.max(18, crf - 1)), '-metadata', 'comment=' + NOTE, '-movflags', '+faststart', '-an', tmp]); fs.renameSync(tmp, src); console.log(`${f.padEnd(20)} crf ${crf}, ${(before / 1e3) | 0} KB before, ${(fs.statSync(src).size / 1e3) | 0} KB now`);
}
await Promise.all([0, 1, 2].map(async () => { while (queue.length) { const f = queue.shift(); try { await one(f); } catch (e) { console.log(f + ': ' + e.message); } } }));
console.log(`${list.length} films looked at, ${done} ${dry ? 'need it' : 'changed'}`);
