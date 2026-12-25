/* One giant word. R, A and Y never move; the letters in front of them and behind them roll like a counter. */
import { ROOMS } from '../data.js';
import { layout } from '../glyphs.js';

const NS = 'http://www.w3.org/2000/svg';
export class Words {
  constructor(host) {
    this.host = host; this.now = -1; this.rows = [];
    const ray = layout('RAY'); this.ray = ray;
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('aria-hidden', 'true'); svg.classList.add('roll'); host.append(svg); this.svg = svg;
    const clip = document.createElementNS(NS, 'clipPath'); clip.id = 'roll-clip'; this.panes = [0, 1].map(() => { const rc = document.createElementNS(NS, 'rect'); clip.append(rc); return rc; }); const defs = document.createElementNS(NS, 'defs'); defs.append(clip); svg.append(defs);
    const win = document.createElementNS(NS, 'g'); win.setAttribute('clip-path', 'url(#roll-clip)'); svg.append(win); this.win = win;
    this.left = 0; this.right = 0;
    ROOMS.forEach((r) => {
      const l = layout(r.word), k = r.word.indexOf('RAY'), x0 = l.items[k].x, x1 = l.items[k + 2].x + l.items[k + 2].w, g = document.createElementNS(NS, 'g'); g.classList.add('row');
      l.items.forEach((it, i) => { if ((i >= k && i < k + 3) || !it.d) return; const p = document.createElementNS(NS, 'path'), before = i < k; p.setAttribute('d', it.d); const h = document.createElementNS(NS, 'g'); h.setAttribute('transform', `translate(${(it.x - x0).toFixed(2)})`); p.style.setProperty('--d', `${(before ? k - 1 - i : i - k - 3) * 26}ms`); h.append(p); g.append(h); });
      win.append(g); this.rows.push({ g, left: x0, right: l.width - x1 }); this.left = Math.max(this.left, x0); this.right = Math.max(this.right, l.width - x1);
    });
    const fixed = document.createElementNS(NS, 'g'); fixed.classList.add('fixed'); for (const it of ray.items) { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', it.d); p.setAttribute('transform', `translate(${it.x.toFixed(2)})`); fixed.append(p); } svg.append(fixed);
  }
  /**
   * Fit the longest word into the row. An upright window gets the word in up to three lines instead: RAY large in the middle, what
   * comes before it above, what comes after it below. `room` is how high the three may be together, so that they stay off the picture.
   */
  resize(w, portrait, room = Infinity) {
    const pad = Math.max(16, Math.min(32, w * 0.022)); this.portrait = portrait;
    if (!portrait) {
      const total = this.left + this.ray.width + this.right, k = (w - pad * 2) / total; this.k = k; this.svg.setAttribute('viewBox', `${-this.left} 0 ${total} 100`); this.svg.style.width = total * k + 'px'; this.svg.style.height = 100 * k + 'px';
      this.open(-this.left - 20, total + 40, [0, 100]); this.rows.forEach((r) => { r.g.style.setProperty('--go', '115px'); for (const h of r.g.children) if (h.dataset.t) h.setAttribute('transform', h.dataset.t); });
    } else {
      const W = w - pad * 2, k = Math.min((W * 0.62) / this.ray.width, room / 224); this.k = k; const u = W / k; this.svg.setAttribute('viewBox', `0 -62 ${u} 224`); this.svg.style.width = W + 'px'; this.svg.style.height = 224 * k + 'px';
      /* the small lines have a window each: a letter rolls out of its own line and is gone before it reaches RAY */
      this.open(-10, u + 20, [-62, 54], [108, 54]);
      this.rows.forEach((r) => { const s = Math.min(0.5, u / Math.max(r.left, r.right, 1)); r.s = s; r.g.style.setProperty('--go', (57 / s).toFixed(1) + 'px'); [...r.g.children].forEach((h) => { const m = /translate\(([-\d.]+)\)/.exec(h.dataset.t || (h.dataset.t = h.getAttribute('transform'))); const x = +m[1]; h.setAttribute('transform', x < 0 ? `translate(${((x + r.left) * s).toFixed(1)} ${(-10 - 100 * s).toFixed(1)}) scale(${s.toFixed(3)})` : `translate(${((x - this.ray.width) * s).toFixed(1)} 110) scale(${s.toFixed(3)})`); }); });
    }
  }
  /** Letters show only in here: one window for the long row, two for the lines above and below RAY. */
  open(x, w, ...lines) { this.panes.forEach((p, n) => { const [y, h] = lines[n] ?? [0, 0]; p.setAttribute('x', x); p.setAttribute('y', y); p.setAttribute('width', w); p.setAttribute('height', h); }); }
  /** Forwards everything rolls up, backwards down. A word that is still on its way out turns round where it is. */
  show(i) {
    if (i === this.now) return; const up = i > this.now ? 1 : -1, next = this.rows[i].g, last = this.rows[this.now]?.g; this.now = i;
    const css = getComputedStyle(next.querySelector('path')); if (css.visibility === 'hidden') { next.classList.remove('out'); next.style.setProperty('--at', up); void css.transform; /* it has to stand there before it can start */ }
    next.classList.remove('out'); next.classList.add('on'); if (last) { last.style.setProperty('--at', -up); last.classList.remove('on'); last.classList.add('out'); }
  }
}
