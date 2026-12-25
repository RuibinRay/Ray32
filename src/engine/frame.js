/*
 * What every room shares: the logo, the sound and motion switches, the label, the spectrum along the bottom
 * and the small habits (Escape goes home, [ and ] change room, rooms you have seen stay lit).
 */
import { ROOMS, byId, N } from '../data.js';
import { store, CAP, opening, opened } from './stage.js';
import { sound } from './audio.js';
import { play } from './alive.js';
import './older.js';

const $ = (s, r = document) => r.querySelector(s);
document.addEventListener('touchstart', () => {}, { passive: true });      // an iPhone shows what is pressed (:active) only on a page that listens for fingers

export function setCalm(v) { document.documentElement.classList.toggle('calm', v); store.set('calm', v); window.dispatchEvent(new CustomEvent('calm', { detail: v })); }

export function switches() {
  const S = [...document.querySelectorAll('[data-sound]')], M = [...document.querySelectorAll('[data-motion]')];
  if (S.length) {
    const show = () => { const on = sound.on || (sound.want && !sound.ctx); for (const s of S) { s.setAttribute('aria-pressed', on); s.querySelector('span').textContent = on ? 'Sound on' : 'Sound off'; } };
    for (const s of S) s.addEventListener('click', () => sound.set(!sound.on)); sound.onChange(show); show();
    if (sound.want) { const go = () => { sound.set(true); removeEventListener('pointerdown', go); removeEventListener('keydown', go); }; addEventListener('pointerdown', go); addEventListener('keydown', go); }
  }
  const show = () => { const c = document.documentElement.classList.contains('calm'); for (const m of M) { m.setAttribute('aria-pressed', c); m.querySelector('span').textContent = c ? 'Full motion' : 'Reduce motion'; } };
  for (const m of M) m.addEventListener('click', () => setCalm(!document.documentElement.classList.contains('calm'))); addEventListener('calm', show); show();
}

export function markSeen(i) { const seen = new Set(store.get('seen', [])); if (i !== undefined) { seen.add(i); store.set('seen', [...seen]); } for (const a of document.querySelectorAll('[data-room-i]')) a.classList.toggle('seen', seen.has(+a.dataset.roomI)); return seen; }

/* "How it works" is a popover. Older browsers (iOS 16 and before) have none: there the same buttons open and shut it by hand */
const POP = 'popover' in HTMLElement.prototype;
/** Is somebody reading "How it works"? */
export const reading = () => { const p = $('#how'); return !!p && (POP ? p.matches(':popover-open') : p.classList.contains('open')); };
function byHand() {
  const p = $('#how'), set = (v) => { p.classList.toggle('open', v); if (v) p.querySelector('.shut').focus({ preventScroll: true }); };
  for (const b of document.querySelectorAll('[popovertarget=how]')) b.addEventListener('click', (e) => { e.stopPropagation(); set(!b.classList.contains('shut') && !reading()); });
  addEventListener('pointerdown', (e) => { if (reading() && !e.target.closest('#how,[popovertarget=how]')) set(false); }, true);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && reading()) { e.stopImmediatePropagation(); set(false); } }, true);
}

/** Wire up a room page. Returns the room's data and the place to put its controls. */
export function room() {
  const me = byId(document.body.dataset.room);
  switches(); markSeen(me.i); if (!POP) byHand();
  const go = (d) => { location.href = ROOMS[(me.i + d + N) % N].id + '.html'; };
  addEventListener('keydown', (e) => {
    if (e.target.closest('input,textarea,select,[contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === ']') go(1); else if (e.key === '[') go(-1);
    else if (e.key === 'Escape' && !reading()) location.href = '../index.html#' + me.id;
  });
  if (store.get('cat', false) && me.id !== 'stray' && !CAP) import('./cat-guest.js').then((m) => m.visit()).catch(() => {});
  const ui = $('#ui');
  /* a finger does not click */
  const finger = matchMedia('(pointer: coarse)').matches, hint = (t) => { const h = $('#hint'), s = finger ? t.replace(/\bClick\b/g, 'Tap') : t; if (h && h.textContent !== s) h.textContent = s; }; if (finger && $('#hint')) hint($('#hint').textContent);
  /* a row of buttons that slides: whatever is pressed at its edge comes to the middle, or it would stay half hidden */
  ui?.addEventListener('click', (e) => { const b = e.target.closest?.('button'), q = b?.getBoundingClientRect(); for (let n = b?.parentElement; n && ui.contains(n); n = n.parentElement) { if (n.scrollWidth < n.clientWidth + 5 || getComputedStyle(n).overflowX !== 'auto') continue; const r = n.getBoundingClientRect(); n.scrollBy({ left: q.left + q.width / 2 - r.left - r.width / 2, behavior: document.documentElement.classList.contains('calm') ? 'auto' : 'smooth' }); break; } });
  return { me, ui, stage: $('#stage'), hint, sound, calm: () => document.documentElement.classList.contains('calm') };
}

/** Does the homepage do without 3D graphics in this tab? */
export const flat = () => { try { return !!sessionStorage.getItem('ray.flat'); } catch { return false; } };
/** A room that cannot run here shows its film instead, and says why. The homepage has a walk without 3D graphics and starts again on that. */
export function sorry(e) {
  console.error(e); const id = document.body.dataset.room, host = $('#stage'); if (!host || $('.sorry')) return;
  if (!id && !flat()) { try { sessionStorage.setItem('ray.flat', '1'); location.reload(); return; } catch { /* nothing can be remembered here: then the words below have to do */ } }
  document.body.classList.add('filmed'); if (window.__stage) window.__stage.paused = true; if (!id) $('#walk').style.height = '100vh';
  if (id) { const v = document.createElement('video'); v.className = 'instead'; v.loop = true; v.poster = `../assets/previews/${id}.jpg`; v.src = `../assets/previews/${id}.mp4`; host.append(v); play(v); }
  const d = document.createElement('p'); d.className = 'sorry';
  const what = String(e?.message), here = id ? 'so here is its film' : 'so the rooms are in the list below';
  d.textContent = /gone/.test(what) ? `The graphics card gave up, ${here}. Reload the page to try again.` : /WebGL/i.test(what) ? `This ${id ? 'room' : 'page'} draws with WebGL 2, and this browser will not start it, ${here}.${matchMedia('(pointer: coarse)').matches ? '' : ' In Chrome and Edge, look in the settings whether graphics acceleration is on.'}` : `This ${id ? 'room' : 'page'} could not start, ${here}. Reload the page to try again.`;
  host.append(d);
}
addEventListener('gone', () => sorry(new Error('gone: the graphics were taken away twice')));
/** How much further in than elsewhere the words stand, left and right: clear of an iPhone's camera when it is held sideways. 0 on everything else. */
export const notch = () => { const t = $('.top'); return t ? Math.max(0, Math.round(parseFloat(getComputedStyle(t).paddingLeft) - Math.min(32, Math.max(16, innerWidth * .022)))) || 0 : 0; };
/*
 * From page to page a slit of light opens (css/site.css). Where the browser moves it with the page's own hands, a room that begins its work in
 * that moment leaves it half open, with a bar of the page before on either side. So the room begins when it is open. Whether there is one, the
 * browser says with its first picture (SLIT in tools/pages.mjs).
 */
const through = async () => {
  if (CAP || document.hidden || !('onpagereveal' in window)) return;
  const most = (ms) => new Promise((r) => setTimeout(r, ms)); await Promise.race([new Promise((r) => requestAnimationFrame(r)), most(200)]);
  if (window.slit) await Promise.race([window.slit.finished.catch(() => {}), most(900)]);
};
export const start = (fn) => { opening(); return through().then(fn).catch(sorry).finally(opened); };

/**
 * The letters a room draws with: first the stylesheets they come from, then the files. Never longer than `most` seconds,
 * because a room in other letters is better than no room. Only a film waits until they are there.
 */
export async function typeset(list, most = 2.5) {
  const till = performance.now() + (CAP ? 60 : most) * 1000, nap = (ms) => new Promise((r) => setTimeout(r, ms)), left = () => till - performance.now();
  while (left() > 0 && [...document.querySelectorAll('link[data-font]')].some((l) => !l.sheet || l.media === 'print')) await nap(30);
  await Promise.race([Promise.all(list.map((f) => document.fonts.load(...[f].flat()).catch(() => 0))), nap(Math.max(0, left()))]);
}

/** Tiny element builder. */
export function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (k.startsWith('on')) e.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'html') e.innerHTML = v;
    else if (k in e && k !== 'list' && k !== 'form') e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false));
  return e;
}
