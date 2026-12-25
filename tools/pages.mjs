/* Writes rooms/*.html from src/data.js and src/notes.js, so every page reads without JavaScript. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { marked } from './mark.mjs';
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
/*
 * The letters come from Google. A page that waits for them is empty, so it does not wait long: a stylesheet that is not there after
 * nine tenths of a second steps aside, the page appears in the letters of the system, and the right ones follow when they arrive.
 * A room that draws with its letters waits for them with typeset() in src/engine/frame.js.
 */
const OF = {
  betray: 'family=Courier+Prime:wght@400;700&display=swap',
  defray: 'family=Gabarito:wght@400..900&family=Nanum+Pen+Script&display=swap',
  pray: 'family=Caveat+Brush&display=swap',
  respray: 'family=Bagel+Fat+One&family=Besley:ital,wght@0,500..900;1,500..900&family=Bodoni+Moda:ital,opsz,wght@0,6..96,400..600;1,6..96,400..600&family=Arimo:wght@400;700&family=Familjen+Grotesk:wght@500;700&family=Inter+Tight:wght@500;700&family=Jost:wght@400;500;600&family=League+Gothic&family=Old+Standard+TT:ital,wght@0,400;0,700;1,400&family=Overpass:wght@400;600;800&family=Sancreek&family=Tenor+Sans&family=Tinos:wght@400;700&family=Ultra&display=block',
  stray: 'family=Newsreader:opsz,wght@6..72,400..600&display=swap',
};
const sheet = (q) => `<link rel="stylesheet" data-font href="https://fonts.googleapis.com/css2?${q}">`;
export const fonts = (id) => `<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<script>setTimeout(function(){document.querySelectorAll('link[data-font]').forEach(function(l){if(l.sheet)return;var n=l.cloneNode();n.media='print';n.onload=function(){n.media='all'};n.onerror=function(){n.remove()};l.replaceWith(n)})},900)</script>
${sheet('family=Schibsted+Grotesk:ital,wght@0,400..900;1,400..900&family=Spline+Sans+Mono:wght@400..600&display=swap')}${OF[id] ? '\n' + sheet(OF[id]) : ''}`;
export const FONTS = fonts();
/* the first view of a room, tiny, inside the page: tools/cover.mjs makes it, css/site.css shows it until the room is there */
const VIEWS = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'src/first.json'), 'utf8')); } catch { return {}; } })();
const view = (id) => (VIEWS[id]?.[0] && VIEWS[id][1] ? ';' + ['wide', 'tall', 'wide-late', 'tall-late'].slice(0, VIEWS[id].length).map((k, i) => `--${k}:url(data:image/webp;base64,${VIEWS[id][i]})`).join(';') : '');
export const SPEC = `linear-gradient(90deg, ${ROOMS.map((r) => roomHex(r.i)).join(', ')})`;
/* before anything is drawn: does this visitor want less motion, and is it night where they are? */
export const CALM = `<script>(function(c,h){if(h<7||h>17)c.add('late');try{if(localStorage.getItem('ray.calm')==='true')c.add('calm')}catch(e){}})(document.documentElement.classList,new Date().getHours())</script>`;
/*
 * The slit of light between two pages (@view-transition in css/site.css). Chrome asks a new page whether it wants one before it has applied
 * its styles, takes silence for a no and cuts: of twenty ways between two pages two had it. Asking for a width at the end of the head makes it
 * apply them first; in the body the first picture can be quicker than the question. The page remembers the slit, because the room waits for it
 * (start in src/engine/frame.js).
 */
export const SLIT = "<script>document.documentElement.offsetWidth;addEventListener('pagereveal',function(e){window.slit=e.viewTransition})</script>";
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
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
<title>${r.word} · RAY[32]</title>
<meta name="description" content="${esc(r.line)} Room ${r.index} of RAY[32], thirty-two things AI can do with a website.">
<meta name="theme-color" content="${r.bg}">
<meta name="color-scheme" content="only light">
${share(r.word, esc(r.line), `assets/previews/${r.id}.jpg`, `rooms/${r.id}.html`, '../')}
<link rel="icon" href="../assets/icon.svg" type="image/svg+xml">
${CALM}
${fonts(r.id)}
<link rel="stylesheet" href="../css/site.css">
${css}<script type="module" src="../js/rooms/${r.id}.js"></script>
${SLIT}
</head>
<body class="room" data-room="${r.id}" data-ink="${r.ink}"${r.scroll ? ' data-scroll' : ''} style="--bg:${r.bg};--room:${roomHex(r.i)}${view(r.id)}">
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
  for (const r of ROOMS) { const f = path.join(ROOT, 'rooms', r.id + '.html'), html = marked(page(r), f); if (!fs.existsSync(f) || fs.readFileSync(f, 'utf8') !== html) { fs.writeFileSync(f, html); n++; } }
  console.log(`${n} of ${ROOMS.length} room pages changed`);
}
