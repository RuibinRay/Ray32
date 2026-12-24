/*
 * What every room shares: the logo, the sound and motion switches, the label, the spectrum along the bottom
 * and the small habits (Escape goes home, [ and ] change room, rooms you have seen stay lit).
 */
import { ROOMS, byId, N } from '../data.js';
import { store, CAP } from './stage.js';
import { sound } from './audio.js';

const $ = (s, r = document) => r.querySelector(s);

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

/** Wire up a room page. Returns the room's data and the place to put its controls. */
export function room() {
  const me = byId(document.body.dataset.room);
  switches(); markSeen(me.i);
  const go = (d) => { location.href = ROOMS[(me.i + d + N) % N].id + '.html'; };
  addEventListener('keydown', (e) => {
    if (e.target.closest('input,textarea,select,[contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === ']') go(1); else if (e.key === '[') go(-1);
    else if (e.key === 'Escape' && !$('#how:popover-open')) location.href = '../index.html#' + me.id;
  });
  if (store.get('cat', false) && me.id !== 'stray' && !CAP) import('./cat-guest.js').then((m) => m.visit()).catch(() => {});
  const ui = $('#ui');
  /* a finger does not click */
  const finger = matchMedia('(pointer: coarse)').matches, hint = (t) => { const h = $('#hint'), s = finger ? t.replace(/\bClick\b/g, 'Tap') : t; if (h && h.textContent !== s) h.textContent = s; }; if (finger && $('#hint')) hint($('#hint').textContent);
  return { me, ui, stage: $('#stage'), hint, sound, calm: () => document.documentElement.classList.contains('calm') };
}

/** Show a plain message when a room cannot run. */
export function sorry(e) {
  console.error(e);
  const d = document.createElement('p'); d.className = 'sorry';
  d.textContent = /WebGL/i.test(String(e?.message)) ? 'This room draws with WebGL 2, and this browser will not start it. Try a current Chrome, Edge, Firefox or Safari.' : 'This room could not start. Reload the page, and if it happens again try another browser.';
  $('#stage')?.append(d);
}
export const start = (fn) => Promise.resolve().then(fn).catch(sorry);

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
