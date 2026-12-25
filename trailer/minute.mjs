/*
 * "This is a web page.", the long 16:9 cut: 64 seconds, 32 bars, all 32 rooms, one pointer. Why it is built like this: trailer/TREATMENT-minute.md
 *   node trailer/minute.mjs film [draft|full] [ids]   the rooms, picture and sound -> trailer/out/minute/<quality>/<id>/ and <id>.wav
 *   node trailer/minute.mjs wall                      the 32 preview films as one picture -> trailer/out/minute/wall/
 *   node trailer/minute.mjs look [draft|full] 0,3,18  single pictures -> trailer/out/minute/look/<t>.jpg
 *   node trailer/minute.mjs draw [draft|full] [a-b]   the film, or the seconds from a to b -> trailer/out/minute-<quality>.mp4 (music: node trailer/minute-score.mjs)
 *   node trailer/minute.mjs again [draft|full] [a-b,c-d]   only these seconds again and what is missing, then the whole film from all its bars
 *   node trailer/minute.mjs sound [draft|full]        only the music again, under the film that is there
 *   node trailer/minute.mjs send                      the full film again as 1920 x 1080 in under 30 MB -> trailer/out/RAY32-this-is-a-web-page-16x9-64s.mp4
 */
export const FPS = 60, DUR = 64, BEAT = .5, BAR = 2, HUSH = 48, DROP = 52, ALL = 52.5, CREDIT = 55, FORM = 58, LAND = 60, OPEN = 61, PRESS = 61.5;
/* at: second of the cut. it: the word before "it" */
const list = [
  ['x-ray', 0], ['foray', 4], ['raymarch', 9], ['rayleigh', 12, 'Stir'], ['rayon', 14, 'Pull'], ['crayon', 17, 'Draw'], ['stray', 20, 'Tease'], ['raytrace', 22, 'Build'], ['electric-ray', 24, 'Touch'], ['astray', 26, 'Shake'], ['array', 30, 'Play'],
  ['sunray', 34, 'Dim'], ['respray', 35, 'Repaint'], ['brayer', 36, 'Roll'], ['float32array', 37, 'Quiz'], ['defray', 38, 'Split'], ['tray', 39, 'Spin'], ['spray', 40, 'Tag'], ['raygun', 41, 'Zap'],
  ['fray', 42, 'Undo'], ['disarray', 42.5, 'Align'], ['hooray', 43, 'Pop'], ['portray', 43.5, 'Carve'], ['stingray', 44, 'Lead'], ['grayscale', 44.5, 'Inspect'],
  ['cosmic-ray', 45, 'Tilt'], ['moray', 45.5, 'Move'], ['raycast', 46, 'Walk'], ['ray-floret', 46.5, 'Raise'], ['betray', 47, 'Burn'], ['cathode-ray', 47.5, 'Code'], ['pray', HUSH],
];
export const CUTS = list.map(([id, at, it], n) => ({ id, at, it, n, end: list[n + 1]?.[1] ?? DROP + 3 }));
/* what is said. l and r stand around the word "it", which does not move; line is a sentence without it, an empty one takes the words away */
export const SAY = [{ at: 0, line: 'This is a web page.' }, { at: 4, line: 'So is this.' }, { at: 9, line: 'And this.' }, { at: 10, l: 'Toss', r: '.' }, ...CUTS.filter((c) => c.it).map((c) => ({ at: c.at, l: c.it, r: '.' })), { at: 27.5, l: 'Enter', r: '.' }, { at: HUSH, line: '' }, { at: 49, l: 'Let', r: ' go.' }, { at: 51.4, line: '' }, { at: ALL, line: 'All 32 are one website.' }, { at: CREDIT, line: 'Ray had the idea.' }, { at: CREDIT + 1.5, line: 'AI wrote the code.' }].sort((a, b) => a.at - b.at);
/* the last part of the address goes letter by letter */
export const PATH = '/rooms/pray', WIPE = 50.5, KEY = .07;

/* ---- the pointer: seconds after the cut, x and y as parts of the picture, 1 while pressed. One path through the whole film */
const star = (t0, len, cx, cy, r, from = 0) => Array.from({ length: 12 }, (_, i) => { const a = -Math.PI / 2 + (i + from) * Math.PI / 5, q = (i + from) % 2 ? r * .43 : r; return [t0 + len * i / 11, cx + Math.cos(a) * q * .5625, cy + Math.sin(a) * q, 1]; });
export const MACHINE = [540, 0, 1000]; const PAD = (row, step) => [(741 + 45.2 * step - MACHINE[0]) / 1000, (144.5 + 41.3 * row - MACHINE[1]) / 562.5];
/* one stroke through some places, pressed */
const write = (t0, len, at) => at.map(([x, y], i) => [t0 + len * i / (at.length - 1), x, y, 1]);
/* the beat the pointer sets in ARRAY: [seconds after the cut, row, step] */
export const TAPS = [[0, 0, 0], [.25, 2, 2], [.5, 0, 4], [.75, 2, 6], [1, 0, 8], [1.25, 2, 10], [1.5, 0, 12], [1.75, 2, 14], [2, 4, 0], [2.375, 4, 3], [2.5, 3, 4], [2.75, 4, 6], [3, 5, 8], [3.375, 4, 11], [3.5, 3, 12], [3.75, 6, 14]];
const tap = ([t, row, step]) => { const [x, y] = PAD(row, step); return [[t - .03, x, y], [t, x, y, 1], [t + .05, x, y]]; };
export const HAND = {
  'x-ray': [[0, .11, .42], [.45, .17, .32], [1.0, .44, .34], [1.5, .60, .44], [1.95, .50, .50], [2.2, .525, .40, 1], [3.2, .54, .42, 1], [3.6, .60, .40, 1], [3.75, .66, .36]],
  foray: [[0, .77, .30], [.34, .952, .10], [.4, .952, .10, 1], [4.6, .952, .88, 1], [4.68, .952, .88], [4.86, .94, .87]],
  raymarch: [[0, .92, .84], [.44, .60, .50], [.5, .59, .49, 1], [.64, .55, .53, 1], [.7, .55, .53], [.95, .545, .56], [1.0, .545, .57, 1], [1.95, .68, .20, 1], [2.0, .685, .195], [2.5, .75, .30]],
  rayleigh: [[0, .75, .46], [.15, .70, .50, 1], [.5, .46, .66, 1], [.85, .26, .56, 1], [1.2, .42, .46, 1], [1.55, .64, .62, 1], [1.85, .52, .52]],
  rayon: [[0, .44, .44], [.3, .37, .37], [.4, .36, .365, 1], [1.7, .925, .32, 1], [1.75, .935, .317], [2.3, .84, .42], [2.8, .60, .36]],
  crayon: [[0, .51, .28], ...star(.12, 1.0, .50, .47, .21), [1.17, .53, .27], [1.75, .66, .32], [2.9, .66, .44]],
  stray: [[0, .66, .46], [.35, .74, .58], [.7, .72, .60], [.95, .24, .74], [1.4, .26, .70], [1.75, .30, .60]],
  raytrace: [[0, .34, .60], [.5, .45, .63], [1.2, .56, .58], [1.75, .60, .54]],
  'electric-ray': [[0, .60, .46], [.25, .57, .34], [.35, .565, .33, 1], [.9, .44, .30, 1], [1.4, .40, .46, 1], [1.8, .44, .60, 1], [1.9, .45, .62]],
  astray: [[0, .46, .66], [.2, .50, .68, 1], [.45, .58, .62, 1], [.7, .42, .66, 1], [.95, .58, .62, 1], [1.2, .47, .66, 1], [1.3, .47, .66], [2.2, .52, .56], [3.4, .46, .42]],
  array: [[-.12, ...PAD(0, 0)], ...TAPS.flatMap(tap), [3.97, .577, .215]],
  sunray: [[0, .577, .215], [.08, .577, .215, 1], [.3, .60, .29, 1], [.48, .668, .52, 1], [.58, .69, .62, 1], [.86, .72, .74, 1], [.93, .725, .73]],
  respray: [[0, .76, .68], [.12, .70, .55, 1], [.4, .30, .34, 1], [.65, .66, .46, 1], [.95, .34, .62, 1]],
  brayer: [[0, .38, .66], [.12, .42, .70, 1], [.76, .66, .30, 1], [.79, .66, .305], [.97, .572, .55]],
  float32array: [[0, .56, .58], [.08, .469, .647, 1], [.2, .531, .643, 1], [.42, .496, .761, 1], [.47, .496, .756], [.95, .64, .60]],
  defray: [[0, .68, .58], [.17, .80, .50], [.2, .80, .50, 1], [.62, .62, .40, 1], [.66, .615, .395], [.95, .64, .44]],
  tray: [[0, .65, .45], [.1, .62, .46, 1], [.9, .37, .50, 1], [.97, .36, .50]],
  spray: [[0, .345, .44], [.06, .29, .26], ...write(.07, .27, [[.29, .25], [.35, .20], [.42, .24], [.425, .34], [.36, .43], [.43, .50], [.44, .61], [.37, .70], [.285, .65]]), [.36, .30, .625], ...write(.46, .27, [[.55, .28], [.61, .20], [.68, .25], [.68, .36], [.62, .50], [.55, .68], [.63, .675], [.705, .67]]), [.77, .715, .655], [.97, .72, .61]],
  raygun: [[0, .72, .60], [.13, .70, .36], [.14, .70, .36, 1], [.2, .70, .36], [.49, .36, .31], [.5, .36, .31, 1], [.56, .365, .305], [.95, .77, .20]], fray: [[0, .81, .19, 1], [.2, .765, .26, 1], [.35, .655, .32, 1], [.46, .55, .40, 1]], disarray: [[0, .50, .42, 1], [.34, .619, .40, 1], [.45, .621, .40, 1]],
  hooray: [[0, .565, .37], [.13, .50, .34], [.16, .50, .34, 1], [.24, .50, .34], [.43, .57, .40]], portray: [[0, .60, .42, 1], [.45, .40, .50, 1]], stingray: [[0, .39, .50], [.45, .62, .50]], grayscale: [[0, .64, .51], [.45, .46, .40]],
  'cosmic-ray': [[0, .46, .38, 1], [.44, .32, .79, 1]], moray: [[0, .32, .765], [.45, .69, .47]], raycast: [[0, .69, .45], [.45, .60, .46]], 'ray-floret': [[0, .58, .45], [.45, .37, .36]], betray: [[0, .35, .36, 1], [.45, .465, .50, 1]],
  'cathode-ray': [[0, .48, .46], [.1, .47, .46, 1], [.42, .55, .46, 1]],
  pray: [[0, .55, .47], [.45, .515, .555], [.95, .50, .565], [1.0, .50, .565, 1], [1.1, .50, .565], [1.7, .56, .60], [3.2, .64, .56], [3.95, .655, .50]],
};
/* seconds after the drop: over the wall, then down to the address */
const AFTER = [[.7, .66, .42], [1.35, .74, .40], [2.1, .42, .44], [2.9, .27, .54], [3.7, .50, .52], [4.5, .73, .42], [5.3, .52, .52], [6.2, .36, .62], [7.4, .50, .74], [8.6, .80, .87], [9.35, .859, .816], [9.5, .857, .813, 1], [9.62, .857, .813], [11.9, .863, .822]];
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const keys = [...CUTS.flatMap((c) => (HAND[c.id] || []).map(([t, x, y, d = 0]) => [c.at + t, x, y, d])), ...AFTER.map(([t, x, y, d = 0]) => [DROP + t, x, y, d])]; keys.forEach((k, i) => { if (i && k[0] <= keys[i - 1][0]) throw new Error('the pointer goes back in time at ' + k[0]); });
/* a smooth way through all of them; two equal places in a row are a rest */
const slope = keys.map((k, i) => { const a = keys[i - 1], b = keys[i + 1]; if (!a || !b) return [0, 0]; return [1, 2].map((q) => { const h0 = k[0] - a[0], h1 = b[0] - k[0], u = (k[q] - a[q]) / h0, v = (b[q] - k[q]) / h1; return u * v <= 0 && (u === 0 || v === 0) ? 0 : (u * h1 + v * h0) / (h0 + h1); }); });
export function pointer(t) {
  let i = keys.findLastIndex((k) => k[0] <= t + 1e-6); if (i < 0) i = 0; const a = keys[i], b = keys[i + 1]; if (!b) return [a[1], a[2], a[3]];
  const h = b[0] - a[0], u = clamp((t - a[0]) / h), u2 = u * u, u3 = u2 * u, at = (q) => (2 * u3 - 3 * u2 + 1) * a[q] + (u3 - 2 * u2 + u) * h * slope[i][q - 1] + (3 * u2 - 2 * u3) * b[q] + (u3 - u2) * h * slope[i + 1][q - 1]; return [at(1), at(2), a[3]];
}
/* how far down the page FORAY is: the pointer holds the scroll bar */
export const BARS = { x: .952, y0: .10, y1: .88, s0: .12, s1: 7.06 }, scrolled = (t) => t < .4 ? 0 : clamp((pointer(4 + Math.min(t, 4.6))[1] - BARS.y0) / (BARS.y1 - BARS.y0)); /* let go at 4.6: from there on it stays where it is */

/* ---- the takes. from: seconds into the room's clock. before: runs every tenth of a second until then. each: runs before every picture, and a number it returns is the speed of the room.
   late: the room is on its own until the cut. auto: also after it. lead: where the pointer waits before the cut. w, h: size of the page's window, when its floor should lie above the sentence or its middle beside it.
   see: only this part of the page is in the picture, [x, y, width]. quiet: its sound comes from another take */
const once = (code) => `if(!window.__g){window.__g=1;${code}}`, ease = 'const e=(u)=>{u=Math.max(0,Math.min(1,u));return u*u*(3-2*u)};', pads = (...on) => { const b = Array.from({ length: 8 }, () => Array(16).fill(0)); for (const [r, i, v = 1] of on) b[r][i] = v; return JSON.stringify(b); };
const first = [...[0, 4, 8, 12].map((i) => [0, i]), ...[2, 6, 10, 14].map((i) => [2, i])], both = [...first, [4, 0, 1], [4, 3, 8], [4, 6, 5], [4, 11, 3], [3, 4], [3, 12], [5, 8, 1], [6, 14, 7]], beat = (b) => `__room.load({name:'Yours',tempo:120,swing:50,kit:__room.song.kit,key:'B minor',chords:[1,6,3,7],beat:${b}})`;
const TAKES = {
  'x-ray': { from: 2.2, before: 'if(!window.__g&&window.__xray){window.__g=1;__xray.go(3)}' },
  foray: { from: .2, page: 'rooms/foray.html', each: (n, fps) => `__foray.seek([${Array.from({ length: n }, (_, f) => (BARS.s0 + (BARS.s1 - BARS.s0) * scrolled(f / fps)).toFixed(4)).join()}][f])` },
  raymarch: { from: 2.5 }, rayleigh: { from: 2.6 }, rayon: { from: 1.2 }, stray: { from: 1.5, h: 644 },
  /* two toys, so that the third drawing wakes up soon, and less waiting for it */
  crayon: { from: 1.2, late: 1, before: `if(t>1)${once('__room.toys.pop()')}`, each: 'return t<1.17?1:t<1.51?3.4:t<2.2?2:1' },
  /* the whole lamp, taken apart, fits between the address and the sentence */
  raytrace: { from: .35, w: 1600, h: 649, see: [0, 0, 1600], each: `if(!f){const s=document.createElement('style');s.textContent='.rt-cast,.rt-spec{display:none!important}';document.head.append(s)}return t<.42?2.8:t<.6?.1:t<1.5?5.05:.8` },
  'electric-ray': { from: 1.5 }, astray: { from: 1.0 },
  /* an empty machine in the key of the film, its first step on the cut. What it sounds like is filmed apart, because a pad pressed at the very moment of its step is heard one round later */
  array: { from: 1.455, w: 1600, h: 563, see: MACHINE, quiet: 1, before: `if(t>.4&&!window.__c){window.__c=1;__room.act('clear');${beat(pads())}}if(t>1.35)${once('__room.P.start(0)')}`, each: `if(!f){document.querySelector('.code').style.visibility='hidden'}` }, 'array-sound': { id: 'array', from: 1.46, auto: 1, before: `if(t>1.35)${once(`__room.act('clear');${beat(pads(...first))};__room.P.start(0)`)}`, each: `if(t>=1.8&&!window.__b){window.__b=1;${beat(pads(...both))}}` },
  sunray: { from: 1.5, before: '__room.set(15)', each: `${ease}__room.set(15+5.2*e((t-.08)/.8))` }, respray: { from: 1.5, h: 654 }, brayer: { from: 1.5 }, /* it thinks twice as fast, so that its answer can be read */
  float32array: { from: .5, h: 560, each: 'return t<.16?1:2.2' }, /* the finished app, then the room's own button for its code: the phone comes apart, and the picture goes along so that the code has room */
  defray: { from: 1.5, w: 2090, h: 765, see: [0, 0, 1360], before: `if(t>.3)${once('__room.seek(2)')}`, each: `${ease}const s=document.getElementById('stage').style;if(!f)s.pointerEvents='none';if(t>=.2&&!window.__h){window.__h=1;[...document.querySelectorAll('button')].find((b)=>b.textContent==='Code').click()}s.transform='translateX('+(-364*e(__room.s-2)).toFixed(1)+'px)';return t<.2?1:2.3` }, tray: { from: 3.4 },
  /* the wall is buffed first, then somebody signs it */
  spray: { from: 3, before: `const press=(s)=>[...document.querySelectorAll('button')].find((b)=>b.textContent===s)?.click();if(t>.9)${once("press('Buff it')")}if(t>2.8&&!window.__h){window.__h=1;press('Fat')}`, each: 'return 1.3' },
  raygun: { from: 1.3, before: `if(t>.5)${once('__room.begin()')}`, each: `if(!f){const at=[[.36,.31],[.70,.36]];__room.foes.slice(0,2).forEach((s,i)=>Object.assign(s,{x:at[i][0]*1280,y:at[i][1]*720,tx:at[i][0]*1280,ty:at[i][1]*720,vx:0,vy:0,next:9}))}` }, fray: { from: 1.3, auto: 1, each: (n, fps) => `__cap.step(1,${1.3 / fps});return 1.3` }, disarray: { from: 2.66, auto: 1, each: 'return 1.6' }, hooray: { from: 1.5, h: 640 }, portray: { from: 1.3 }, /* it lives on the left and has just set off after the pointer */
  stingray: { from: .8, lead: '.44,.48', each: 'return 3.4' }, /* a larger lens, and no change of the print in the middle */
  grayscale: { from: 1.2, before: `if(t>.3)${once("__stage.canvas.dispatchEvent(new WheelEvent('wheel',{deltaY:-560}))")}` },
  'cosmic-ray': { from: 3 }, moray: { from: 1, each: 'return 2' }, raycast: { from: 2, each: 'return 2.4' }, 'ray-floret': { from: 2, each: 'return 2' },
  /* the pointer is the match */
  betray: { from: 1.3, before: `if(t>1)${once('__room.light(.35*1280,.36*720)')}`, each: `const n=window.__n||0,at=[.12,.26,.40];if(t>=at[n]){window.__n=n+1;const p=window.__cap.pointer?.()||[.4,.4];__room.light(p[0]*1280,p[1]*720)}return 4` }, 'cathode-ray': { from: 2 }, pray: { from: 1.5, each: `if(t>=1)__room.set({s:1+(t-1)*1.25,text:'Be anything.'})` },
};
/* a page that hangs lower in the picture, so that the address does not cover its top: part of the height */
export const DOWN = { float32array: .1, raytrace: .112, stray: .1, respray: .09, hooray: .105 };
export const TAIL = .1, Q = { draft: { w: 1280, h: 720, dpr: .5, fps: 30 }, full: { w: 1280, h: 720, dpr: 2, fps: 60 } };

if (globalThis.process?.argv?.[1]?.endsWith('minute.mjs')) {
  const [{ default: fs }, { default: os }, { default: path }, { spawn, spawnSync }] = await Promise.all([import('node:fs'), import('node:os'), import('node:path'), import('node:child_process')]);
  const ROOT = path.resolve(import.meta.dirname, '..'), OUT = path.join(ROOT, 'trailer/out/minute'); fs.mkdirSync(OUT, { recursive: true });
  const [what, quality = 'draft', ...rest] = process.argv.slice(2), S = Q[quality];
  if (what === 'film') {
    const one = (id) => new Promise((ok) => { const s = TAKES[id], room = s.id || id, h = s.h || S.h, w = s.w || S.w, see = s.see || [0, 0, S.w], k = S.w / see[2], dpr = S.dpr * k, c = CUTS.find((k) => k.id === room), secs = c.end - c.at + TAIL, n = Math.round(secs * S.fps), dir = path.join(OUT, quality, id), track = dir + '.track.json'; fs.mkdirSync(path.dirname(dir), { recursive: true });
      fs.writeFileSync(track, JSON.stringify(Array.from({ length: n }, (_, f) => { const [x, y, d] = pointer(Math.min(c.at + f / S.fps, c.end + TAIL)); return [(see[0] + x * S.w / k) / w, (see[1] + (y - (DOWN[id] || 0)) * S.h / k) / h, d].map((v) => +v.toFixed(5)); })));
      const a = ['tools/film.mjs', room, '--path', s.page || `rooms/${room}.html`, '--w', w, '--h', h, '--dpr', dpr, '--fps', S.fps, '--secs', secs.toFixed(4), '--from', s.from, '--frames', dir]; if (!s.quiet) a.push('--sound', dir + '.wav'); if (!s.auto) a.push('--track', track); if (s.lead) a.push('--lead', s.lead); if (s.late) a.push('--late'); if (S.dpr > 1) a.push('--mp', Math.ceil(w * h * dpr * dpr / 1e5) / 10); if (s.see) a.push('--clip', [see[0], see[1], see[2], Math.min(h - see[1], see[2] * S.h / S.w)].join()); if (s.before) a.push('--before', s.before); if (s.each) a.push('--each', typeof s.each === 'function' ? s.each(n, S.fps) : s.each); if (s.do) a.push('--do', s.do);
      spawn(process.execPath, a.map(String), { cwd: ROOT, stdio: 'inherit' }).on('close', (k) => { if (k) { process.exitCode = 1; console.log(id, 'NOT filmed'); } ok(); }); });
    const queue = rest.length ? rest : Object.keys(TAKES); await Promise.all([0, 1].map(async () => { while (queue.length) await one(queue.shift()); }));
  } else if (what === 'sound') {
    const film = path.join(ROOT, `trailer/out/minute-${quality}.mp4`), next = film.replace('.mp4', '.new.mp4'), r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', film, '-i', path.join(OUT, 'score.wav'), '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '320k', '-t', String(DUR), '-movflags', '+faststart', next], { encoding: 'utf8' }); if (r.status) throw new Error(r.stderr); fs.renameSync(next, film); console.log(path.basename(film), 'has its new music');
  } else if (what === 'send') {
    /* two passes: the first one finds out where the pictures need the bits */
    const from = path.join(ROOT, 'trailer/out/minute-full.mp4'), to = path.join(ROOT, 'trailer/out/RAY32-this-is-a-web-page-16x9-64s.mp4'), log = path.join(OUT, 'pass'), sound = 192, room = Math.floor((29e6 * 8 / DUR) / 1000 - sound - 12), v = ['-vf', 'scale=1920:1080:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-b:v', room + 'k', '-maxrate', '16M', '-bufsize', '24M', '-g', '120', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-passlogfile', log];
    for (const a of [['-i', from, '-an', ...v, '-pass', '1', '-f', 'null', '-'], ['-i', from, ...v, '-pass', '2', '-c:a', 'aac', '-b:a', sound + 'k', '-movflags', '+faststart', to]]) { const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...a], { encoding: 'utf8' }); if (r.status) throw new Error(r.stderr); } for (const f of fs.readdirSync(OUT)) if (f.startsWith('pass')) fs.rmSync(path.join(OUT, f)); console.log(`${path.basename(to)} ${(fs.statSync(to).size / 1e6).toFixed(1)} MB at ${room} kbit/s`);
  } else if (what === 'wall') {
    /* 32 films under each other: the renderer takes them apart into one layer each */
    const { ROOMS } = await import('../src/data.js'), files = ROOMS.map((r) => path.join(ROOT, 'assets/previews', r.id + '.mp4')), dir = path.join(OUT, 'wall'), n = Math.ceil((DUR - DROP + .3) * 30); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...files.flatMap((p) => ['-stream_loop', '-1', '-i', p]), '-filter_complex', files.map((_, i) => `[${i}:v]crop=iw:iw*9/16,scale=640:360:flags=lanczos:out_range=full,format=yuvj420p,setsar=1[v${i}]`).join(';') + ';' + files.map((_, i) => `[v${i}]`).join('') + 'vstack=inputs=32[o]', '-map', '[o]', '-r', '30', '-frames:v', String(n), '-q:v', '3', path.join(dir, '%05d.jpg')], { encoding: 'utf8' }); console.log('wall', fs.readdirSync(dir).length, r.stderr.slice(0, 300));
  } else {
    const { default: puppeteer } = await import('puppeteer-core');
    const browser = await puppeteer.launch({ timeout: 120000, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, protocolTimeout: 280000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--no-first-run', '--disable-extensions', '--force_high_performance_gpu', '--disable-renderer-backgrounding', '--disable-background-timer-throttling'] });
    const open = async () => { const p = await browser.newPage(); p.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 300))); p.on('console', (m) => { if (m.type() === 'error') console.log('console', m.text().slice(0, 200)); }); await p.setViewport({ width: 640, height: 360 }); await p.goto(`http://localhost:4187/trailer/minute.html?q=${quality}`, { waitUntil: 'load' }); await p.waitForFunction('window.film?.DUR'); await p.evaluate(() => film.READY); return p; };
    try {
      if (what === 'look') { const dir = path.join(OUT, 'look'); fs.mkdirSync(dir, { recursive: true }); const times = rest[0].split(',').map(Number), pages = await Promise.all([0, 1, 2].slice(0, Math.min(3, times.length)).map(open)); await Promise.all(pages.map(async (p, k) => { for (let i = k; i < times.length; i += pages.length) fs.writeFileSync(path.join(dir, times[i].toFixed(3) + '.jpg'), Buffer.from(await p.evaluate((t) => film.shot(t), times[i]), 'base64')); })); }
      else {
        /* the film is drawn bar by bar, straight into the graphics card's encoder; some pages share the bars. A bar that is finished stays, so a stopped drawing goes on where it was. The bars are one stream, encoded once more by x264 with the sound */
        const again = what === 'again', ranges = rest[0] ? rest[0].split(',').map((r) => r.split('-').map(Number)) : [], whole = again || !rest[0], [a, b] = whole ? [0, DUR] : ranges[0], dir = path.join(OUT, 'bars', whole ? quality : 'cut'), step = BAR * FPS, n1 = Math.round(b * FPS), bars = [], t0 = Date.now(); fs.mkdirSync(dir, { recursive: true });
        for (let f = Math.round(a * FPS); f < n1; f += step) bars.push({ from: f, to: Math.min(n1, f + step), file: path.join(dir, String(f).padStart(5, '0') + '.h264') });
        const todo = bars.filter((k) => !again || !fs.existsSync(k.file) || ranges.some(([x, y]) => x * FPS < k.to && y * FPS > k.from)), left = [...todo];
        await Promise.all(Array.from({ length: Math.min(todo.length, os.freemem() > 4e9 ? 3 : 2) }, async () => { const p = await open(); let fd = 0; await p.exposeFunction('__send', (s) => { fs.writeSync(fd, Buffer.from(s, 'base64')); }); while (left.length) { const k = left.shift(); fd = fs.openSync(k.file + '.part', 'w'); await p.evaluate((x, y, r) => film.encode(x, y, r, window.__send), k.from, k.to, quality === 'full' ? 220e6 : 40e6); fs.closeSync(fd); fs.renameSync(k.file + '.part', k.file); } await p.close(); }));
        const drawn = Date.now() - t0, out = path.join(ROOT, `trailer/out/minute-${quality}${whole ? '' : '-' + rest[0]}.mp4`), wav = path.join(OUT, 'score.wav'), sound = fs.existsSync(wav);
        const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-r', String(FPS), '-f', 'h264', '-i', 'concat:' + bars.map((k) => path.basename(k.file)).join('|'), ...(sound ? ['-ss', String(a), '-i', wav] : []), '-map', '0:v', ...(sound ? ['-map', '1:a', '-c:a', 'aac', '-b:a', '320k'] : []), '-c:v', 'libx264', '-preset', quality === 'full' ? 'medium' : 'veryfast', '-crf', quality === 'full' ? '16' : '23', '-g', '60', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-t', String(b - a), '-movflags', '+faststart', out], { cwd: dir, encoding: 'utf8' }); if (!whole) fs.rmSync(dir, { recursive: true, force: true }); console.log(r.stderr || 'done', `${todo.length} of ${bars.length} bars drawn in ${(drawn / 1000).toFixed(0)} s, encoded in ${((Date.now() - t0 - drawn) / 1000).toFixed(0)} s, ${(fs.statSync(out).size / 1048576).toFixed(1)} MB`);
      }
    } finally { await browser.close(); }
  }
}
