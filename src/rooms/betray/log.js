/*
 * What the page writes down about the way you behave. Short lines, the most telling first, each kind only once or twice.
 * A fact is something the browser reported. A guess is something the page made of it.
 */
import { pace, secs } from './watch.js';
export const bare = (w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');

export class Log {
  constructor(watcher, { touch = false } = {}) { this.w = watcher; this.touch = touch; this.reset(0); }
  reset(t) { this.count = {}; this.queue = []; this.next = 0; this.quiet = 0; this.now = this.wrote = t; this.born = t; this.written = 0; }
  /** Something happened. The same kind of thing is written down `times` times at most. */
  note(id, text, kind = 'fact', { times = 1, rank = 2 } = {}) { const n = (this.count[id] = (this.count[id] || 0) + 1); if (n > times) return false; this.queue.push({ id, t: text, k: kind, rank, at: this.now }); return true; }
  /** Things that only show when all movements are taken together. */
  derive(t, view) {
    const w = this.w, c = this.count; if (w.first === null) { if (!c.none && t - this.born > 9) this.note('none', 'No movement yet. Noted.', 'fact', { rank: 1 }); return; }
    if (!c.first) { const [x, y] = w.path[0], u = x / view[0], v = y / view[1]; this.note('first', this.touch ? `First touch ${v < 0.4 ? 'high up' : v > 0.68 ? 'low down' : 'half way up'}, ${u < 0.36 ? 'on the left' : u > 0.64 ? 'on the right' : 'in the middle'}.` : u < 0.09 ? 'Came in from the left.' : u > 0.91 ? 'Came in from the right.' : v < 0.1 ? 'Came in from the top.' : v > 0.9 ? 'Came in from below.' : 'Your pointer was already here.', 'fact', { rank: 9 }); }
    if (w.shook && !c.shook) this.note('shook', 'Shook the pointer. Hello.', 'guess', { rank: 8 }); if (w.rounds >= 2.5 && !c.rounds) this.note('rounds', 'Went round in circles.', 'fact', { rank: 7 });
    if (w.metres >= 1 && !c.metre) this.note('metre', 'One metre of travel so far.', 'guess'); if (w.metres >= 5 && !c.five) this.note('five', 'Five metres, all on this page.', 'guess');
    if (!c.speed && w.top > 0.5 && t - w.first > 8 && t - w.topAt > 2.5) this.note('speed', `Top speed ${w.top.toFixed(1)} km/h. ${pace(w.top)}`, 'guess');
    if (!c.tremor) { const m = w.tremor(); if (m !== null) this.note('tremor', m < 0.05 ? 'A steady hand. Suspicious.' : `Your hand shakes, by ${m.toFixed(1)} mm.`, 'guess'); }
    if (!c.idle && t - w.lastMove > 12) this.note('idle', 'Nothing for 12 s. Reading, or gone.', 'guess');
  }
  /** One line at a time. What you just did (rank 4 and up) is written at once; what adds up slowly waits its turn. */
  look(t, view, busy) {
    this.now = t; this.derive(t, view); if (busy || t < this.next || !this.queue.length) return null; const q = this.queue; let best = q.findIndex((e) => e.rank >= 4); const deed = best >= 0; if (!deed) { if (t < this.quiet) return null; best = 0; q.forEach((e, i) => { if (e.rank > q[best].rank) best = i; }); }
    const e = q.splice(best, 1)[0]; e.at = this.wrote = Math.max(this.wrote, deed ? e.at : t); this.next = t + 2; this.quiet = t + 5; this.written++; return e;
  }
  /** The last lines, when the sheet is full or the page has seen enough. */
  closing(full) {
    const h = this.w.hand(), fav = this.w.favourites(2).map(([q]) => `"${q}"`), L = []; if (fav.length > 1 || (fav.length && !this.count.word)) L.push({ t: `Longest on ${fav.join(' and ')}.`, k: 'fact' });
    L.push({ t: `${h.side === 'right' ? 'Right' : 'Left'}-handed, ${h.sure} percent sure${h.known >= 4 ? (this.touch ? ', going by where you touch.' : ', going by how your strokes bend.') : ', as most people are.'}`, k: 'guess' });
    L.push({ t: full ? 'The page is full. That is the only reason this stops.' : 'That is enough for one file.', k: '' }); return L;
  }
}
export const wordLine = (word, s) => (/^#+$/.test(word) ? `Stared at the black bar, ${secs(s)}.` : `Stopped ${secs(s)} on "${bare(word)}".`);
/** How a phone is held, from its tilt in degrees (0 lies flat, 90 stands upright). Some phones tell every page. */
export const tiltLine = (b) => (b < 12 ? 'Phone lies flat on a table.' : b < 62 ? `Phone held at ${Math.round(b)} degrees. Sitting.` : b < 100 ? 'Phone upright. Standing, or lying down.' : 'Phone overhead. Lying down.');
