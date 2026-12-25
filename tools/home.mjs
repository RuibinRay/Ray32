/* Writes index.html from src/data.js: the list of rooms is in the page itself, so it works before any script runs. */
import fs from 'node:fs';
import path from 'node:path';
import { marked } from './mark.mjs';
import { FONTS, SPEC, CALM, SLIT, SITE, share, switches, spectrumNav } from './pages.mjs';
import { ROOMS, N } from '../src/data.js';
import { wordSVG, layout } from '../src/glyphs.js';
import { roomHex } from '../src/engine/math.js';
import { after } from './home-after.mjs';
import { SCREENS } from '../src/home/way.js';
import sharp from 'sharp';
const ROOT = path.resolve(import.meta.dirname, '..');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const at = ROOMS.map((r) => { const l = layout(r.word), k = r.word.indexOf('RAY'); return { x: l.items[k].x, w: l.width }; });
const lead = Math.max(...at.map((a) => a.x)), rayw = layout('RAY').width;
const down = `linear-gradient(180deg, ${roomHex(0)} 0, ${ROOMS.map((r) => `${roomHex(r.i)} calc(15% + ${(r.i / (N - 1) * 78).toFixed(1)}%)`).join(', ')}, ${roomHex(N - 1)} 100%)`;
/*
 * The word before the light comes in, as plain shapes inside the page: the same letters in the same place and the same greys as the first
 * picture that src/home/prism.js draws. It is there with the first paint, on a slow line two seconds before the script, and the drawn one
 * comes up over it without anything moving.
 */
const ray = layout('RAY'), [R, A, Y] = ray.items, edge = (c, d) => `<path stroke="${c}" d="${d}"/>`, LEFT = 'M0 100L54 0', RIGHT = 'M108 100L54 0', FOOT = 'M0 100H108';
const dawn = `<svg id="dawn" viewBox="0 0 ${ray.width.toFixed(2)} 100" style="--r:${(ray.width / 100).toFixed(4)}" aria-hidden="true"><clipPath id="dawn-a"><path d="M0 100H108L54 0Z"/></clipPath>${[R, Y].map((g) => `<path fill="#4f4f4f" transform="translate(${g.x.toFixed(2)})" d="${g.d}"/>`).join('')}<g transform="translate(${A.x.toFixed(2)})" fill="none"><path fill="#24262a" d="M0 100H108L54 0Z"/><g clip-path="url(#dawn-a)" stroke-width="10">${edge('#313336', FOOT)}${edge('#434549', RIGHT)}${edge('#575a5f', LEFT)}</g><g class="rim" clip-path="url(#dawn-a)">${edge('#8f9296', FOOT)}${edge('#a0a4a9', RIGHT)}${edge('#bcc1c7', LEFT)}</g></g></svg>`;
/*
 * Where will you land? Whoever comes back from a room (index.html#pray), or loads the page again in the middle of the walk, must not see the
 * start first. This runs before anything is painted: the walk gets its full length, and the window the colour of the place it will show.
 */
const back = `<script>(function(r,ids,hex,g,k){try{if(performance.getEntriesByType('navigation')[0].type!=='navigate')g=sessionStorage.getItem('ray.stood')}catch(e){}k=location.hash.slice(1);if(!g&&k==='all')r.classList.add('list');if(!g)g=k==='all'?'#ffffff dark':(k=ids.split(' ').indexOf(k))<0?'':'#'+hex.substr(k*6,6)+' dark';if('noModule' in document.createElement('script'))r.classList.add('js');if(g){g=g.split(' ');r.classList.add('back');r.dataset.ink=g[1];r.style.setProperty('--stood',g[0]);document.querySelector('meta[name=theme-color]').content=g[0]}})(document.documentElement,'${ROOMS.map((r) => r.id).join(' ')}','${ROOMS.map((r) => roomHex(r.i).slice(1)).join('')}')</script>`;
/* "All rooms": the browser goes to the list only once the script has run. This does it as soon as the list has been read */
const list = `<script>if(document.documentElement.classList.contains('list'))scrollTo(0,document.getElementById('all').getBoundingClientRect().top+scrollY)</script>`;
const extra = after();
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
<title>RAY[32] · Thirty-two things AI can do with a website</title>
<meta name="description" content="Slime, a town in a box, a snow globe without end, a ninja, a black hole, an app, a cat. Thirty-two rooms, each a word with Ray in it.">
<meta name="theme-color" content="#000000">
<meta name="color-scheme" content="only light">
${share('RAY[32]', 'Thirty-two things AI can do with a website. Every one of them has Ray in it.', 'assets/og.jpg', '')}
<link rel="icon" href="assets/icon.svg" type="image/svg+xml">
${CALM}
${back}
${FONTS}
<link rel="stylesheet" href="css/site.css">
<link rel="stylesheet" href="css/home.css">
<script type="module" src="js/home.js" onerror="document.documentElement.classList.remove('js')"></script>
${SLIT}
</head>
<body class="home" data-ink="light">
<a class="skip" href="#all">Skip to the list of rooms</a>
<header class="top">
<a class="logo" href="index.html" aria-label="RAY[32]">${wordSVG('RAY[32]')}</a>
<nav class="tools" aria-label="Site"><a href="#all">All rooms</a>
${switches}</nav>
</header>
<main style="--lead:${lead.toFixed(1)};--rayw:${rayw.toFixed(1)};--violet:${roomHex(N - 1)}">
<section id="walk" aria-label="The walk" style="--way:${(SCREENS + 1).toFixed(2)}">
<div id="pin">
${dawn}
<div id="stage"></div>
<h1 class="sr">RAY[32]</h1>
<div id="intro"><p>Thirty-two things AI can do with a website.<br>Every one of them has Ray in it.</p>
<a class="go" href="#x-ray">Walk in <svg viewBox="0 0 13 17" aria-hidden="true"><path d="M6.500 0V15M1 9.500L6.500 15L12 9.500"/></svg></a></div>
<div id="caption"><div id="roll"></div><div class="foot"><div class="say"><p id="line"></p><div class="all" aria-hidden="true">${ROOMS.map((r) => `<p>${r.line}</p>`).join('')}</div></div><a class="btn" id="enter" href="rooms/x-ray.html">Go in</a></div></div>
</div>
</section>
<section id="all" style="--lead:${lead.toFixed(1)};--rayw:${rayw.toFixed(1)};--down:${down}">
<div class="beam" aria-hidden="true"></div>
<h2>All thirty-two, in one line</h2>
<ol>
${ROOMS.map((r, i) => `<li style="--in:${(lead - at[i].x).toFixed(1)}"><a href="${r.href}">${wordSVG(r.word)}<span>${esc(r.line)}</span></a></li>`).join('\n')}
</ol>
</section>
${list}
${extra}
</main>
<div id="peek" aria-hidden="true"><video muted loop playsinline></video></div>
${spectrumNav(-1, 'rooms/')}
</body>
</html>
`;
/*
 * What hangs on the walls while the real picture is still on its way: all of them in one, 32 x 20 points each and out of focus. It is
 * part of the script, so on the slowest line there is something in every frame from the first moment on, and never a dark box.
 */
const cell = async (r) => sharp(path.join(ROOT, 'assets/previews', r.id + '.jpg')).resize(32, 20, { fit: 'fill' }).toBuffer(), all = await Promise.all(ROOMS.map(cell));
const tiny = await sharp({ create: { width: 256, height: 80, channels: 3, background: '#000' } }).composite(all.map((input, i) => ({ input, left: (i % 8) * 32, top: Math.floor(i / 8) * 20 }))).webp({ quality: 62, effort: 6, smartSubsample: true }).toBuffer();
const file = path.join(ROOT, 'src/home/tiny.js'), code = `/* Written by tools/home.mjs: the 32 pictures of the walk, 32 x 20 points each, eight in a row. */\nexport const TINY = 'data:image/webp;base64,${tiny.toString('base64')}';\n`; if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== code) fs.writeFileSync(file, code);

fs.writeFileSync(path.join(ROOT, 'index.html'), marked(html, path.join(ROOT, 'index.html')));

/* the page for a wrong address: the light misses the A. Served from any depth, so its links start at the site's own root. */
const base = SITE ? new URL(SITE).pathname : '', w = layout('RAY'), a = w.items[1], ax = a.x + a.w / 2;
fs.writeFileSync(path.join(ROOT, '404.html'), `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Gone astray · RAY[32]</title>
<meta name="robots" content="noindex">
<link rel="icon" href="${base}assets/icon.svg" type="image/svg+xml">
${FONTS}
<link rel="stylesheet" href="${base}css/site.css">
<style>
body { min-height: 100svh; background: #000; color: #fff; --ink: #fff; --bg: #000; display: grid; align-content: center; gap: clamp(28px, 5vh, 56px); padding: 8vmin; overflow: hidden; }
.miss { width: min(74vw, 900px); overflow: visible; }
.miss .l { fill: #4b4c50; } .miss .a { fill: #101114; stroke: #8d9099; stroke-width: 1; }
.miss .b { stroke: #fff; stroke-width: 1.500; stroke-dasharray: 700; stroke-dashoffset: 700; animation: fly 1.400s .200s cubic-bezier(.2,.7,.2,1) forwards; }
.calm .miss .b { animation: none; stroke-dashoffset: 0; }
@keyframes fly { to { stroke-dashoffset: 0; } }
h1 { font-size: clamp(30px, 4.600vw, 58px); font-weight: 700; letter-spacing: -.025em; line-height: 1.08; text-wrap: balance; }
p { margin-top: 14px; font-size: 19px; color: #c6c9d1; max-width: 44ch; } nav { display: flex; flex-wrap: wrap; gap: 12px; }
</style>
${CALM}
${SLIT}
</head>
<body>
<svg class="miss" viewBox="0 0 ${w.width.toFixed(1)} 100" role="img" aria-label="A beam of light passes over the letters RAY and misses the A">${w.items.map((l, i) => `<path class="${i === 1 ? 'a' : 'l'}" transform="translate(${l.x.toFixed(2)})" d="${l.d}"/>`).join('')}<path class="b" d="M${(ax - 330).toFixed(0)} 62L${(ax + 330).toFixed(0)} -86" fill="none"/></svg>
<div><h1>This page has gone astray.</h1><p>The light missed it, or it was never here. There is a room for this, if you want one.</p></div>
<nav><a class="btn" href="${base}index.html">Back to the prism</a><a class="btn quiet" href="${base}rooms/astray.html">Go to ASTRAY</a></nav>
</body>
</html>
`);
console.log('index.html written');
