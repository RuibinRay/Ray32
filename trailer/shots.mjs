/*
 * What each clip of the trailer films. Everything is the real site, stepped frame by frame on its own clock.
 *   node trailer/shots.mjs wide            film what is missing      node trailer/shots.mjs tall x-ray spray   film these again
 *   node trailer/shots.mjs stale           which clips are older than the room they show
 * from: seconds into the room's clock. hand: see tools/film.mjs. auto: the room's own autopilot moves the pointer.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { CLIPS } from './timeline.mjs';
const ROOT = path.resolve(import.meta.dirname, '..');
/* the walk: one room every eighth, IN + STEP * i, with a push at each end */
const IN = 1.5, STEP = 0.8;
const FLIGHT = `__home.seek(${IN}+${STEP}*(t/.25-.5));if(f===240)dispatchEvent(new KeyboardEvent('keydown',{key:'x'}));if(f===345)dispatchEvent(new KeyboardEvent('keyup',{key:'x'}))`;
export const SHOTS = {
  prism: { page: 'index.html', from: 0, each: `if(!f)__home.hitAt(1.5);const u=Math.max(0,Math.min(1,(t-2.25)/1.75));__home.seek(${IN}*(u*u*(3-2*u)*.45+u*.55*u))` },
  'x-ray': { from: 1.2, hand: '0:.16,.30 .5:.47,.34 1.0:.56,.44 1.5:.45,.42 1.95:.49,.36 2.0:.49,.36d 3.5:.50,.38d 4:.50,.38d', tall: { /* the thumb comes from below, so that there is a whole ninja first */ hand: '0:.34,.97 .55:.45,.32 1.0:.62,.42 1.5:.42,.40 1.95:.5,.36 2.0:.5,.36d 3.5:.5,.38d 4:.5,.38d' } },
  /* the star is coloured in a little faster than life, then gets up */
  crayon: { from: 1.9, each: 'if(t<1.2&&f%2)__cap.step(1)', view: [1280, 624, 1.5], tall: { page: 'rooms/crayon.html?far', view: [540, 960, 2] } },
  /* pulled up, let go, and the cut comes while it still wobbles */
  raymarch: { from: 2.25, each: '__cap.step(1);if(t<1.25&&f%2)__cap.step(1)', view: [1280, 640, 1.5], tall: { view: null } }, /* a lower window, so that the puddle ends above the word */
  /* a leap after the dot through both columns, a turn, and the leap back */
  stray: { from: 2.69, each: 'if(t>=.68&&t<1.04)__cap.step(f%5<3?4:3)', tall: { from: 3.1, each: null } },
  /* stirred from the first picture on, while the letters are still falling in */
  rayleigh: { from: 1.0, hand: '0:.34,.60 .3:.24,.70d .75:.52,.62d 1.2:.72,.72d 1.65:.48,.60d 2.1:.30,.68d', tall: { hand: '0:.40,.56 .3:.24,.64d .75:.62,.58d 1.2:.80,.66d 1.65:.48,.56d 2.1:.26,.62d' } },
  portray: { from: 1.27, each: '__cap.step(1)' },
  /* an empty tray, a town, a night: twice as fast as the room does it */
  tray: { from: 1.1, each: '__cap.step(1)', view: [1280, 664, 1.5], tall: { view: [540, 690, 2] } },
  raygun: { from: 1.0, view: [1280, 640, 1.5], each: 'if(!f)__room.gun.x=330', tall: { view: [540, 580, 2], each: null, from: 1.2 } },
  respray: { from: 2.9, each: '__cap.step(1)' },
  defray: { from: 1.5, each: 'const n=Math.floor(t/.25),u=Math.min(1,(t-n*.25)/.2);__room.seek(Math.min(3,n+u*u*(3-2*u)))', tall: { /* upright, the last step is nearly empty: it stays on the finished app */ each: 'const n=Math.floor(t/.25),u=Math.min(1,(t-n*.25)/.2);__room.seek(Math.min(2,n+u*u*(3-2*u)))' } },
  'cathode-ray': { from: 3.5, tall: { view: [540, 650, 2] } },
  brayer: { from: 3.6 },
  'electric-ray': { from: 3 },
  sunray: { from: 3.6, each: '__cap.step(2)' },
  fray: { from: 1.75 },
  disarray: { from: 2.72, view: [1280, 566, 1.5], tall: { view: [540, 780, 2] } },
  float32array: { from: 0.5, view: [1280, 596, 1.5], tall: { view: [540, 760, 2] } },
  /* a sentence is typed, stays until it is read, and is built in 1.3 seconds; at 3.0 the room goes dark and the lamp is on */
  raytrace: { from: .35, each: `if(!f){const s=document.createElement('style');s.textContent='.rt-cast,.rt-spec{display:none!important}.on .rt-caret{opacity:1!important}.off .rt-caret{opacity:0!important}';document.head.append(s)}const q=document.documentElement.classList,w=t>=.5&&t<1.6;q.toggle('on',w&&!(Math.floor(t/.25+1e-6)&1));q.toggle('off',w&&!!(Math.floor(t/.25+1e-6)&1));return t<.5?2.34:t<1.65?.08:t<3?3.33:.8`, view: [1280, 566, 1.5], tall: { view: [540, 690, 2] } },
  /* from the desk through the glass to the door of number 32, half as fast again as the room does it */
  astray: { from: 1.4, each: '__cap.step(1,1/120)' },
  /* the whole filmed flight in four seconds. Without ?film it is the computed one */
  foray: { page: 'rooms/foray.html?film&v=2.05', from: 1.0 },
  /* upright the camera turns to each picture, and to the plaster while the pictures are gone. It changes sides on a beat, when it looks straight ahead */
  flight: { page: 'index.html', from: 0.2, until: '__home.row.ready', warm: true, each: FLIGHT, tall: { each: `__home.row.led=true;${FLIGHT};__home.row.turned=f>=240&&f<345?1:0` } },
};
const run = (args) => new Promise((ok) => { const p = spawn(process.execPath, args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'] }); let o = ''; p.stdout.on('data', (d) => (o += d)); p.on('close', (c) => { if (c) { o += ' NOT filmed: ' + args[1]; process.exitCode = 1; } ok(o.trim()); }); });
/* the newest file a room is made of */
const files = (p) => { const f = path.join(ROOT, p); if (!fs.existsSync(f)) return []; return fs.statSync(f).isDirectory() ? fs.readdirSync(f).flatMap((n) => files(path.join(p, n))) : [f]; };
export const newest = (id) => Math.max(0, ...['src/rooms/' + id + '.js', 'src/rooms/' + id, 'css/rooms/' + id + '.css', 'assets/' + id].flatMap(files).map((f) => fs.statSync(f).mtimeMs));
export const stale = (form) => CLIPS.filter((c) => !['silence', 'end', 'prism', 'flight'].includes(c.id)).filter((c) => { const j = path.join(ROOT, `trailer/out/${form}/${c.id}.json`); return !fs.existsSync(j) || fs.statSync(j).mtimeMs < newest(c.id); }).map((c) => c.id);
if (process.argv[1]?.endsWith('shots.mjs') && process.argv[2] === 'stale') { for (const f of ['wide', 'tall']) console.log(f + ':', stale(f).join(' ') || 'none'); } else if (process.argv[1]?.endsWith('shots.mjs')) {
  const [form = 'wide', ...only] = process.argv.slice(2), tall = form === 'tall', list = CLIPS.filter((c) => !['silence', 'end'].includes(c.id) && (only.length ? only.includes(c.id) : !fs.existsSync(path.join(ROOT, `trailer/out/${form}/${c.id}.json`))));
  const one = async (c) => {
    const q = SHOTS[c.id] || {}, s = { ...q, ...(tall ? q.tall : {}) }, page = s.page || `rooms/${c.id}.html`; if (!s.page && !fs.existsSync(path.join(ROOT, `src/rooms/${c.id}.js`))) return console.log(c.id + ': no such room yet');
    const [w, h, dpr] = s.view || (tall ? [540, 960, 2] : [1280, 720, 1.5]);
    const a = ['tools/film.mjs', c.id, '--path', page, '--w', w, '--h', h, '--dpr', dpr, '--fps', 60, '--secs', (c.dur + 0.1).toFixed(3), '--from', s.from ?? 1, '--frames', `trailer/out/${form}/${c.id}`];
    if (s.until) a.push('--until', s.until); if (s.each) a.push('--each', s.each); if (s.hand) a.push('--hand', s.hand); if (s.do) a.push('--do', s.do);
    console.log(await run(a.map(String)));
  };
  /* two at a time: the browsers share one lock with everything else that takes pictures here */
  const queue = [...list]; await Promise.all([0, 1].map(async () => { while (queue.length) await one(queue.shift()); }));
}
