/*
 * The lower half of the homepage: the film, the credits and the closing picture.
 * Every number in the credits is counted from the files on disk when the page is written.
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { ROOMS, N } from '../src/data.js';
import { GLYPHS, layout } from '../src/glyphs.js';
import { roomHex } from '../src/engine/math.js';
import { switches } from './pages.mjs';
const ROOT = path.resolve(import.meta.dirname, '..');
const has = (f) => fs.existsSync(path.join(ROOT, f));
const walk = (d) => !has(d) ? [] : fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (/^(out|renders|node_modules|__pycache__)$/.test(e.name) ? [] : walk(`${d}/${e.name}`)) : [`${d}/${e.name}`]));
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
/* the first picture of the film in 32 x 18 points, as part of the page: it lies in the frame, out of focus, until the picture itself has come */
const soft = async (f, w, h) => (has(f) ? `url(data:image/webp;base64,${(await sharp(path.join(ROOT, f)).resize(w, h, { fit: 'fill' }).webp({ quality: 62, effort: 6, smartSubsample: true }).toBuffer()).toString('base64')})` : 'none');
const WIDE = await soft('assets/trailer.jpg', 32, 18), TALL = await soft('assets/trailer-tall.jpg', 18, 32);
export function count() {
  const files = [...walk('src'), ...walk('css'), ...walk('tools'), ...walk('blender'), ...walk('higgsfield'), ...walk('trailer')].filter((f) => /\.(js|mjs|css|py|glsl)$/.test(f));
  const lines = files.reduce((n, f) => n + read(f).split('\n').filter((l) => l.trim()).length, 0);
  const uses = (re) => ROOMS.filter((r) => { const fs2 = [`src/rooms/${r.id}.js`, ...walk(`src/rooms/${r.id}`)].filter(has); return fs2.some((f) => /\.js$/.test(f) && re.test(read(f))); }).length;
  return { files: files.length, lines, three: uses(/engine\/three\.js/), blender: walk('blender').filter((f) => f.endsWith('.py')).length };
}
const en = (n) => n.toLocaleString('en');
const links = (list) => list.map((r) => `<a href="${r.href}">${r.word}</a>`).join(' ');

/* a white line goes into the A and leaves as 32 ways into the rooms */
function closing() {
  const w = layout('RAY'), k = 3.1, X = 360, Y = 96, A = w.items[1].x * k + X, H = 100 * k;
  const left = (t) => [A + 54 * k * (1 - t), Y + H * t], right = (t) => [A + 54 * k * (1 + t), Y + H * t];
  const a = left(.60), b0 = right(.43), b1 = right(.62), out = (t) => [1720, -10 + t * 500];
  const f = (p) => p.map((v) => v.toFixed(1)).join(' ');
  const fan = ROOMS.map((r, i) => { const t0 = i / N, t1 = (i + 1) / N, m = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; return `<a href="${r.href}" aria-label="${r.word}"><path fill="${roomHex(i)}" d="M${f(m(b0, b1, t0))}L${f(out(t0))}L${f(out(t1 + .002))}L${f(m(b0, b1, t1 + .02))}Z"/></a>`; }).join('');
  const inside = `<path fill="url(#in)" d="M${f(a)}L${f(b0)}L${f(b1)}Z"/>`;
  const L = (i, cls) => `<path class="${cls}" transform="translate(${(w.items[i].x * k + X).toFixed(1)} ${Y}) scale(${k})" d="${w.items[i].d}"/>`;
  return `<svg class="end" viewBox="0 0 1600 500" preserveAspectRatio="xMidYMid slice" role="group" aria-label="RAY, and the ${N} rooms as a spectrum">
<defs><linearGradient id="in" x1="0" x2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity=".25"/></linearGradient></defs>
<g class="fan">${fan}</g>${L(0, 'solid')}${L(2, 'solid')}<path class="beam" d="M-20 ${(a[1] + 62).toFixed(1)}L${f(a)}"/>${L(1, 'glass')}${inside}</svg>`;
}

export function after() {
  const c = count(), mine = ROOMS.filter((r) => r.by === 'ray'), yours = ROOMS.filter((r) => r.by !== 'ray'), film = has('assets/trailer.mp4');
  const row = (role, who) => `<div><dt>${role}</dt><dd>${who}</dd></div>`;
  /* the frame has the shape of its film before it is laid out for the first time: otherwise it grows when the script comes, and whoever loads the page again here is pushed away */
  return `<section id="film" aria-label="The film"${film ? '' : ' hidden'}>
<script>if(innerHeight>innerWidth)document.currentScript.parentNode.className='tall'</script>
<div class="throw" aria-hidden="true"></div>
<figure style="--wide:${WIDE};--tall:${TALL}"><video id="trailer" preload="none" playsinline poster="assets/trailer.jpg" data-wide="assets/trailer.mp4" data-tall="assets/trailer-tall.mp4"></video>
<button type="button" class="play"><svg viewBox="0 0 24 28" aria-hidden="true"><path d="M2 1L23 14L2 27Z"/></svg><span>Play the film</span></button></figure>
</section>
<section id="made">
<h2>Made by</h2>
<dl>
${row('The idea, and ten of the rooms', `Ray<small>${links(mine)}</small>`)}
${row('The other twenty-two rooms', `Claude<small>${links(yours)}</small>`)}
${row('Concept, design, code, models, light, sound and words', 'Claude Opus 5.6, an AI made by Anthropic')}
${row('Lines of code', `${en(c.lines)}<small>in ${c.files} files, counted when this page was written</small>`)}
${row('Of those, written by a person', 'None')}
${row('Models and baked light', `Blender 5.3<small>worked by ${c.blender} scripts, never opened by hand</small>`)}
${row('3D drawing', `three.js<small>in ${c.three} rooms; the rest talk to the browser directly</small>`)}
${row('Scrolling with some weight to it', 'Lenis')}
${row('Lettering', `${Object.keys(GLYPHS).length} letters and signs, cut for this site`)}
${row('Text', 'Schibsted Grotesk and Spline Sans Mono')}
${row('Sound', 'Worked out in your browser, no recordings')}${film ? '\n' + row('The tune in the film', 'RAY, in Morse code') : ''}
</dl>
<div class="through"><button type="button" class="btn" data-xray>Hold to see through it</button><p>Or hold the X key anywhere on this page, the walk included.</p></div>
</section>
<footer>
${closing()}
<div class="row"><a href="#top" data-top>Back to the prism</a><nav aria-label="Settings">${switches.replace('class="wide" ', '')}</nav></div>
</footer>`;
}
