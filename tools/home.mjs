/* Writes index.html from src/data.js: the list of rooms is in the page itself, so it works before any script runs. */
import fs from 'node:fs';
import path from 'node:path';
import { FONTS, SPEC, CALM, SITE, share, switches, spectrumNav } from './pages.mjs';
import { ROOMS, N } from '../src/data.js';
import { wordSVG, layout } from '../src/glyphs.js';
import { roomHex } from '../src/engine/math.js';
import { after } from './home-after.mjs';
const ROOT = path.resolve(import.meta.dirname, '..');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const at = ROOMS.map((r) => { const l = layout(r.word), k = r.word.indexOf('RAY'); return { x: l.items[k].x, w: l.width }; });
const lead = Math.max(...at.map((a) => a.x)), rayw = layout('RAY').width;
const down = `linear-gradient(180deg, ${roomHex(0)} 0, ${ROOMS.map((r) => `${roomHex(r.i)} calc(15% + ${(r.i / (N - 1) * 78).toFixed(1)}%)`).join(', ')}, ${roomHex(N - 1)} 100%)`;
const extra = after();
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>RAY[32] · Thirty-two things AI can do with a website</title>
<meta name="description" content="Slime, a town in a box, a snow globe without end, a ninja, a black hole, an app, a cat. Thirty-two rooms, each a word with Ray in it.">
<meta name="theme-color" content="#000000">
${share('RAY[32]', 'Thirty-two things AI can do with a website. Every one of them has Ray in it.', 'assets/og.jpg', '')}
<link rel="icon" href="assets/icon.svg" type="image/svg+xml">
${FONTS}
<link rel="stylesheet" href="css/site.css">
<link rel="stylesheet" href="css/home.css">
${CALM}
<script type="module" src="js/home.js"></script>
</head>
<body class="home" data-ink="light">
<a class="skip" href="#all">Skip to the list of rooms</a>
<header class="top">
<a class="logo" href="index.html" aria-label="RAY[32]">${wordSVG('RAY[32]')}</a>
<nav class="tools" aria-label="Site"><a href="#all">All rooms</a>
${switches}</nav>
</header>
<main style="--lead:${lead.toFixed(1)};--rayw:${rayw.toFixed(1)};--violet:${roomHex(N - 1)}">
<section id="walk" aria-label="The walk">
<div id="pin">
<div id="stage"></div>
<h1 class="sr">RAY[32]</h1>
<div id="intro"><p>Thirty-two things AI can do with a website.<br>Every one of them has Ray in it.</p>
<a class="go" href="#x-ray">Walk in <svg viewBox="0 0 13 17" aria-hidden="true"><path d="M6.500 0V15M1 9.500L6.500 15L12 9.500"/></svg></a></div>
<div id="caption"><div id="roll"></div><div class="foot"><p id="line"></p><a class="btn" id="enter" href="rooms/x-ray.html">Go in</a></div></div>
</div>
</section>
<section id="all" style="--lead:${lead.toFixed(1)};--rayw:${rayw.toFixed(1)};--down:${down}">
<div class="beam" aria-hidden="true"></div>
<h2>All thirty-two, in one line</h2>
<ol>
${ROOMS.map((r, i) => `<li style="--in:${(lead - at[i].x).toFixed(1)}"><a href="${r.href}">${wordSVG(r.word)}<span>${esc(r.line)}</span></a></li>`).join('\n')}
</ol>
</section>
${extra}
</main>
<div id="peek" aria-hidden="true"><video muted loop playsinline></video></div>
${spectrumNav(-1, 'rooms/')}
</body>
</html>
`;
fs.writeFileSync(path.join(ROOT, 'index.html'), html);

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
</head>
<body>
<svg class="miss" viewBox="0 0 ${w.width.toFixed(1)} 100" role="img" aria-label="A beam of light passes over the letters RAY and misses the A">${w.items.map((l, i) => `<path class="${i === 1 ? 'a' : 'l'}" transform="translate(${l.x.toFixed(2)})" d="${l.d}"/>`).join('')}<path class="b" d="M${(ax - 330).toFixed(0)} 62L${(ax + 330).toFixed(0)} -86" fill="none"/></svg>
<div><h1>This page has gone astray.</h1><p>The light missed it, or it was never here. There is a room for this, if you want one.</p></div>
<nav><a class="btn" href="${base}index.html">Back to the prism</a><a class="btn quiet" href="${base}rooms/astray.html">Go to ASTRAY</a></nav>
</body>
</html>
`);
console.log('index.html written');
