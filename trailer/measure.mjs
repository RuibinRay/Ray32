/*
 * What a finished film really is, measured on the file itself: size, speed, length, loudness, the loudest moment,
 * silences, stretches where nothing moves, and the cuts against the plan.
 *   node trailer/measure.mjs wide          trailer/out/wide.mp4 against timeline.mjs
 *   node trailer/measure.mjs minute        trailer/out/minute-full.mp4 against minute.mjs
 *   node trailer/measure.mjs some/clip.mp4 any other film, without the plan. Add --as minute to compare a copy with that plan
 */
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import * as first from './timeline.mjs';
import * as minute from './minute.mjs';
const what = process.argv[2] || 'wide', as = process.argv.includes('--as') ? process.argv[process.argv.indexOf('--as') + 1] : what, plan = ['wide', 'tall', 'minute'].includes(as), file = ['wide', 'tall', 'minute'].includes(what) ? path.join(import.meta.dirname, 'out', what === 'minute' ? 'minute-full.mp4' : what + '.mp4') : what;
const { DUR, DROP, FPS } = as === 'minute' ? minute : first, CLIPS = as === 'minute' ? [...minute.CUTS, { id: 'end', at: DROP }] : first.CLIPS, QUIET = as === 'minute' ? minute.WIPE + minute.PATH.length * minute.KEY + .16 : first.QUIET;
const run = (...a) => new Promise((ok) => { const p = spawn('ffmpeg', ['-hide_banner', '-nostats', '-i', file, ...a, '-f', 'null', '-'], { stdio: ['ignore', 'ignore', 'pipe'] }); let e = ''; p.stderr.on('data', (d) => (e += d)); p.on('close', () => ok(e)); });
const num = (re, s) => [...s.matchAll(re)].map((m) => +m[1]);

const st = JSON.parse(spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name,width,height,r_frame_rate,avg_frame_rate,nb_frames,sample_rate,color_space:format=duration,size,bit_rate', '-of', 'json', file], { encoding: 'utf8' }).stdout);
const v = st.streams.find((s) => s.width), au = st.streams.find((s) => s.sample_rate), size = +st.format.size, dur = +st.format.duration;
console.log(`${path.basename(file)}  ${v.width}x${v.height}  ${v.codec_name} ${v.color_space || ''}  ${v.r_frame_rate}${v.r_frame_rate === v.avg_frame_rate ? ' constant' : ' UNEVEN ' + v.avg_frame_rate}  ${v.nb_frames} pictures  ${dur.toFixed(3)} s  ${(size / 1e6).toFixed(1)} MB  ${(size * 8 / dur / 1e6).toFixed(1)} Mbit/s${au ? `  ${au.codec_name} ${au.sample_rate}` : '  no sound'}`);
if (plan) { const bad = []; if (Math.abs(+v.nb_frames - DUR * FPS) > 2) bad.push(`${v.nb_frames} pictures, planned ${DUR * FPS}`); if (v.r_frame_rate !== FPS + '/1') bad.push('frame rate'); console.log(bad.length ? 'AGAINST THE PLAN: ' + bad.join(', ') : 'size, speed and length as planned'); }

const [loud, quiet, frozen, cuts] = await Promise.all([
  au ? run('-map', '0:a', '-af', 'ebur128=peak=true') : '', au ? run('-map', '0:a', '-af', 'silencedetect=n=-55dB:d=0.2') : '',
  run('-map', '0:v', '-vf', 'scale=320:-2,freezedetect=n=-62dB:d=0.45'), run('-map', '0:v', '-vf', "scale=320:-2,select='gt(scene,0.10)',showinfo"),
]);
if (au) {
  const end = loud.slice(loud.lastIndexOf('Summary')), I = num(/I:\s+(-?[\d.]+) LUFS/g, end)[0], TP = num(/Peak:\s+(-?[\d.]+) dBFS/g, end)[0], LRA = num(/LRA:\s+(-?[\d.]+) LU/g, end)[0];
  const M = [...loud.matchAll(/t:\s*([\d.]+)\s+TARGET.*?M:\s*(-?[\d.]+|nan)/g)].map((m) => [+m[1], +m[2]]).filter((m) => m[1] > -100), top = M.reduce((a, b) => (b[1] > a[1] ? b : a), [0, -99]);
  console.log(`loudness ${I} LUFS ${Math.abs(I + 14) <= 1 ? 'ok' : 'OUT OF RANGE'}, true peak ${TP} dBTP ${TP <= -1 ? 'ok' : 'TOO HIGH'}, range ${LRA} LU, loudest 0.4 s ends at ${top[0].toFixed(1)} s with ${top[1]} LUFS`);
  const a = num(/silence_start: (-?[\d.]+)/g, quiet), b = num(/silence_end: ([\d.]+)/g, quiet); console.log('silent: ' + (a.map((x, i) => `${Math.max(0, x).toFixed(2)} to ${(b[i] ?? dur).toFixed(2)}`).join(', ') || 'never') + (plan ? `   (planned ${QUIET.toFixed(2)} to ${DROP})` : ''));
}
{ const a = num(/freeze_start: ([\d.]+)/g, frozen), b = num(/freeze_end: ([\d.]+)/g, frozen); console.log('nothing moves: ' + (a.map((x, i) => `${x.toFixed(2)} to ${(b[i] ?? dur).toFixed(2)}`).join(', ') || 'never')); }
const seen = num(/pts_time:([\d.]+)/g, cuts);
if (plan) {
  const want = CLIPS.slice(1), miss = want.filter((c) => !seen.some((t) => Math.abs(t - c.at) < 1.5 / FPS)), extra = seen.filter((t) => !CLIPS.some((c) => Math.abs(t - c.at) < 1.5 / FPS) && !(t > DROP && t < CLIPS.find((c) => c.id === 'end').at + 2));
  console.log(`cuts: ${want.length - miss.length} of ${want.length} found within one picture of the plan${miss.length ? '; soft or late: ' + miss.map((c) => `${c.id} ${c.at}`).join(', ') : ''}${extra.length ? '; jumps outside the plan: ' + extra.map((t) => t.toFixed(2)).join(', ') : ''}`);
} else console.log('jumps in the picture: ' + (seen.map((t) => t.toFixed(2)).join(', ') || 'none'));
if (!fs.existsSync(file)) process.exitCode = 1;
