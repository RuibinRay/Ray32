/*
 * Can the words on a moving picture be read? What is showing on a page (collect, runs in the page), and how far each word
 * stands out from the picture behind it (contrast, on a screenshot taken while HIDE makes the letters see-through).
 */
import sharp from 'sharp';

/** the windows the tools look through */
const NAMED = { desk: { width: 1440, height: 900, deviceScaleFactor: 1 }, laptop: { width: 1536, height: 826, deviceScaleFactor: 1.25 }, small: { width: 320, height: 568, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, phone: { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, short: { width: 390, height: 664, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, android: { width: 360, height: 640, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, wide: { width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  half: { width: 390, height: 364, deviceScaleFactor: 2, isMobile: true, hasTouch: true },   /* a phone whose keyboard, or a second app, has taken half of the window */
  fold: { width: 673, height: 780, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, low: { width: 640, height: 280, deviceScaleFactor: 2, isMobile: true, hasTouch: true },   /* a folding phone opened up; an Android phone on its side, under the bars of its browser */
  tablet: { width: 820, height: 1180, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, mini: { width: 744, height: 1133, deviceScaleFactor: 2, isMobile: true, hasTouch: true }, flat: { width: 1180, height: 820, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  windows: { width: 1366, height: 768, deviceScaleFactor: 1 }, hd: { width: 1280, height: 640, deviceScaleFactor: 1 }, big: { width: 2560, height: 1300, deviceScaleFactor: 1 }, ultra: { width: 3440, height: 1300, deviceScaleFactor: 1 } };
/** one of these names, or any window: 673x780 for fingers, 900x700m with a mouse */
export const SIZES = new Proxy(NAMED, { get: (all, k) => { const m = typeof k === 'string' && /^(\d+)x(\d+)(m?)$/.exec(k); return !m ? all[k] : m[3] ? { width: +m[1], height: +m[2], deviceScaleFactor: 1 } : { width: +m[1], height: +m[2], deviceScaleFactor: 2, isMobile: true, hasTouch: true }; } });

export const lum = (r, g, b) => { const f = (c) => ((c /= 255) <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4); return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
export const ratio = (a, b) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05);

/* runs in the page: every word and every control that is showing, with its colour and place */
export function collect() {
  const seen = (e) => { let o = 1; for (let n = e; n && n.nodeType === 1; n = n.parentElement) { const s = getComputedStyle(n); if (s.display === 'none' || s.visibility === 'hidden') return 0; o *= +s.opacity; } return o; };
  const group = (e) => ['.top', '.label', '#ui', '.next', '.spectrum', '#how', '#caption', '#intro', '#all', '#made', '#film', 'footer'].find((q) => e.closest(q)) || 'page', W = innerWidth, H = innerHeight, words = [], controls = [];
  /* what is left of a box once everything that scrolls or cuts off around it had its say */
  const cut = (e, b) => { let l = b.left, t = b.top, r = b.right, u = b.bottom; for (let n = e; n && n !== document.body; n = n.parentElement) { const s = getComputedStyle(n); if (n === e || s.overflowX === 'visible' && s.overflowY === 'visible') continue; const q = n.getBoundingClientRect(); l = Math.max(l, q.left); r = Math.min(r, q.right); t = Math.max(t, q.top); u = Math.min(u, q.bottom); } return { x: l, y: t, width: r - l, height: u - t, bottom: u, right: r, top: t, left: l }; };
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) { const t = walk.currentNode, e = t.parentElement; if (!t.data.trim() || !e || e.closest('script,style,noscript,.sr,.skip,.tag,title,desc,[aria-hidden=true]')) continue; const o = seen(e); if (o < .05) continue; const r = document.createRange(); r.selectNodeContents(t); const s = getComputedStyle(e);
    for (const b of [...r.getClientRects()].map((b) => cut(e, b))) if (b.width > 2 && b.height > 2 && b.bottom > 0 && b.top < H && b.right > 0 && b.left < W) words.push({ g: group(e), t: t.data.trim().slice(0, 40), x: b.x, y: b.y, w: b.width, h: b.height, c: e.closest('svg') ? s.fill : s.color, o, px: parseFloat(s.fontSize), b: +s.fontWeight }); }
  for (const e of document.querySelectorAll('svg.word')) { if (e.closest('.tag,.sr')) continue; const o = seen(e); if (o < .05) continue; const b = e.getBoundingClientRect(), c = cut(e, b); if (c.width > 2 && c.height > 2 && b.bottom > 0 && b.top < H) words.push({ g: group(e), t: 'word ' + (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 20), x: b.x, y: b.y, w: b.width, h: b.height, c: getComputedStyle(e).color, o, px: b.height * 1.3, b: 900 }); }
  /* the area that answers to a finger: an invisible ::after may make it larger than what is seen */
  const touch = (e, b) => { const a = getComputedStyle(e, '::after'), n = (v) => parseFloat(v) || 0; return a.position === 'absolute' && a.content !== 'none' ? { tw: Math.max(b.width, b.width - n(a.left) - n(a.right)), th: Math.max(b.height, b.height - n(a.top) - n(a.bottom)) } : { tw: b.width, th: b.height }; };
  for (const e of document.querySelectorAll('button,a[href],input,select,textarea,[role=button],[role=slider],[tabindex="0"]')) { if (e.closest('.spectrum,.skip') || e.closest('[aria-hidden=true]')) continue; const o = seen(e); if (o < .05) continue; const b = e.getBoundingClientRect(); if (b.width < 1 || b.bottom < 0 || b.top > H) continue;
    const name = (e.getAttribute('aria-label') || e.labels?.[0]?.textContent || e.title || e.textContent || e.placeholder || e.querySelector('[aria-label]')?.getAttribute('aria-label') || (e.getAttribute('aria-labelledby') && document.getElementById(e.getAttribute('aria-labelledby'))?.textContent) || '').trim(); controls.push({ g: group(e), k: e.tagName.toLowerCase(), t: name.slice(0, 30), x: b.x, y: b.y, w: b.width, h: b.height, left: cut(e, b), ...touch(e, b), inline: e.tagName === 'A' && getComputedStyle(e).display === 'inline' }); }
  return { words, controls, W, H, over: document.scrollingElement.scrollWidth - W };
}
export const HIDE = '*,*::before,*::after{-webkit-text-fill-color:transparent!important;text-shadow:none!important;caret-color:transparent!important}svg.word,svg.word *{fill:transparent!important}';

/** the parts of a page that belong to the site and not to the exhibit */
export const FRAME = new Set(['.top', '.label', '.next', '#ui', '#caption', '#intro']);
/** words of the exhibit that run on under the title, a link or a button. a: what collect() found */
export function below(a) {
  const under = a.words.filter((w) => w.g === 'page' && !w.t.startsWith('word ')), over = [...a.words.filter((w) => FRAME.has(w.g)), ...a.controls.filter((c) => FRAME.has(c.g) && c.w * c.h < a.W * a.H * .3).map((c) => ({ g: c.g, t: c.t, x: c.left.x, y: c.left.y, w: c.left.width, h: c.left.height }))], out = new Set();
  for (const u of under) for (const o of over) { const dx = Math.min(u.x + u.w, o.x + o.w) - Math.max(u.x, o.x), dy = Math.min(u.y + u.h, o.y + o.h) - Math.max(u.y, o.y); if (dx > 3 && dy > 3) out.add(`words of the exhibit under ${o.g} "${o.t.slice(0, 26)}"`); }
  return out;
}
/** every word with its contrast to what is behind it: the eighth of its area where it stands out least. shot: png or jpeg with the letters hidden, k: device pixels per css pixel */
export async function contrast(shot, words, k) {
  const { data, info } = await sharp(shot).removeAlpha().raw().toBuffer({ resolveWithObject: true }), out = [];
  for (const w of words) {
    const m = /rgba?\(([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+%?))?/.exec(w.c); if (!m || w.w < 3) continue; const al = (m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : +m[4]) * w.o, c = [+m[1], +m[2], +m[3]], L = [];
    const x0 = Math.max(0, Math.round(w.x * k)), x1 = Math.min(info.width - 1, Math.round((w.x + w.w) * k)), y0 = Math.max(0, Math.round((w.y + w.h * .15) * k)), y1 = Math.min(info.height - 1, Math.round((w.y + w.h * .85) * k)), sx = Math.max(1, Math.floor((x1 - x0) / 40)), sy = Math.max(1, Math.floor((y1 - y0) / 8));
    for (let y = y0; y <= y1; y += sy) for (let x = x0; x <= x1; x += sx) { const i = (y * info.width + x) * 3, b = [data[i], data[i + 1], data[i + 2]]; L.push(ratio(lum(...c.map((v, j) => v * al + b[j] * (1 - al))), lum(...b))); }
    if (!L.length) continue; L.sort((p, q) => p - q); out.push({ ...w, v: L[Math.floor(L.length * .12)], mid: L[Math.floor(L.length * .5)], need: w.px >= 24 || (w.px >= 18.6 && w.b >= 700) ? 3 : 4.5 });
  }
  return out;
}
