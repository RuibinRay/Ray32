/* Writes rooms/*.html from src/data.js and src/notes.js, so every page reads without JavaScript. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (f) => import(pathToFileURL(path.join(ROOT, f)).href + '?v=' + Date.now());
const { ROOMS, N } = await load('src/data.js');
const { wordSVG } = await load('src/glyphs.js');
const { roomHex } = await load('src/engine/math.js');
const note = (id) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'src/notes', id + '.json'), 'utf8')); } catch (e) { if (e.code !== 'ENOENT') console.log('! notes/' + id + '.json: ' + e.message); return {}; } };
/* tools/site.json holds the public address once there is one; pictures for link previews must be absolute */
export const SITE = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/site.json'), 'utf8')).url.replace(/\/?$/, '/').replace(/^\/$/, '');
export const share = (title, text, picture, url, up = '') => `<meta property="og:type" content="website"><meta property="og:title" content="${title}"><meta property="og:description" content="${text}">
<meta property="og:image" content="${SITE ? SITE + picture : up + picture}"><meta name="twitter:card" content="summary_large_image">${SITE ? `<meta property="og:url" content="${SITE}${url}"><link rel="canonical" href="${SITE}${url}">` : ''}`;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const FONTS = `<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Schibsted+Grotesk:ital,wght@0,400..900;1,400..900&family=Spline+Sans+Mono:wght@400..600&display=swap">`;
export const SPEC = `linear-gradient(90deg, ${ROOMS.map((r) => roomHex(r.i)).join(', ')})`;
export const CALM = `<script>try{if(localStorage.getItem('ray.calm')==='true')document.documentElement.classList.add('calm')}catch(e){}</script>`;
export const ARROW = '<svg viewBox="0 0 15 11"><path d="M0 5.500H13.500M9 1L13.500 5.500L9 10"/></svg>';
export const spectrumNav = (current, base) => `<nav class="spectrum" aria-label="All ${N} rooms" style="--spec:${SPEC}">
${ROOMS.map((r) => `<a href="${base}${r.id}.html" data-room-i="${r.i}"${r.i === current ? ' aria-current="page"' : ''}><span class="tag">${wordSVG(r.word)}</span></a>`).join('\n')}
</nav>`;
export const switches = `<button type="button" data-sound aria-pressed="false"><span>Sound off</span></button>
<button type="button" class="wide" data-motion aria-pressed="false"><span>Reduce motion</span></button>`;

const stats = (id) => {
  const f = path.join(ROOT, 'src/rooms', id + '.js');
  if (!fs.existsSync(f)) return null;
  const dir = path.join(ROOT, 'src/rooms', id), all = [f, ...(fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => n.endsWith('.js')).map((n) => path.join(dir, n)) : [])];
  return { lines: all.reduce((n, q) => n + fs.readFileSync(q, 'utf8').split('\n').filter((l) => l.trim()).length, 0) };
};

function page(r) {
  const next = ROOMS[(r.i + 1) % N], n = note(r.id), st = stats(r.id);
  const css = fs.existsSync(path.join(ROOT, 'css/rooms', r.id + '.css')) ? `<link rel="stylesheet" href="../css/rooms/${r.id}.css">\n` : '';
  const by = r.by === 'ray' ? `Ray asked for ${esc(r.ask)}.` : 'Claude added this room.';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${r.word} · RAY[32]</title>
<meta name="description" content="${esc(r.line)} Room ${r.index} of RAY[32], thirty-two things AI can do with a website.">
<meta name="theme-color" content="${r.bg}">
${share(r.word, esc(r.line), `assets/previews/${r.id}.jpg`, `rooms/${r.id}.html`, '../')}
<link rel="icon" href="../assets/icon.svg" type="image/svg+xml">
${FONTS}
<link rel="stylesheet" href="../css/site.css">
${css}${CALM}
<script type="module" src="../js/rooms/${r.id}.js"></script>
</head>
<body class="room" data-room="${r.id}" data-ink="${r.ink}"${r.scroll ? ' data-scroll' : ''} style="--bg:${r.bg};--room:${roomHex(r.i)}">
<a class="skip" href="#label">Skip to the label</a>
<header class="top">
<a class="logo" href="../index.html" aria-label="RAY, all ${N} rooms">${wordSVG('RAY[' + r.index + ']', { title: 'RAY ' + r.i })}</a>
<nav class="tools" aria-label="Site"><a href="../index.html#all">All rooms</a>
${switches}</nav>
</header>
<main>
<div id="stage"></div>
<div id="ui"></div>
<section class="label" id="label">
<h1>${wordSVG(r.word)}</h1>
<p class="line">${esc(r.line)}</p>
<p class="hint" id="hint">${esc(r.hint)}</p>
<div class="acts"><button type="button" class="btn" popovertarget="how">How it works</button></div>
</section>
<div class="how" id="how" popover>
<button type="button" class="shut" popovertarget="how" popovertargetaction="hide" aria-label="Close"><svg viewBox="0 0 14 14"><path d="M1 1L13 13M13 1L1 13"/></svg></button>
<h2>How it works</h2>
<p>${esc(n.how || '')}</p>
${n.code ? `<pre><code>${esc(n.code)}</code></pre>\n<p class="says">${esc(n.says || '')}</p>` : ''}
<p class="by">${by}${n.made ? ' ' + esc(n.made) : ''}${st ? ` ${st.lines.toLocaleString('en')} lines of code.` : ''}</p>
<p class="still"><button type="button" class="chip" data-motion aria-pressed="false"><span>Reduce motion</span></button></p>
</div>
</main>
<a class="next" href="${next.id}.html"><span>Next <i>${ARROW}</i></span>${wordSVG(next.word)}</a>
${spectrumNav(r.i, '')}
</body>
</html>
`;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  fs.mkdirSync(path.join(ROOT, 'rooms'), { recursive: true });
  let n = 0;
  for (const r of ROOMS) { const f = path.join(ROOT, 'rooms', r.id + '.html'), html = page(r); if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== html) { fs.writeFileSync(f, html); n++; } }
  console.log(`${n} of ${ROOMS.length} room pages changed`);
}
