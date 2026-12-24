/* The list: hovering a word shows its room, moving like something held by the corner. */
import { ROOMS } from '../data.js';
import { ticker, calm } from '../engine/stage.js';
import { damp } from '../engine/math.js';

export function list() {
  const box = document.querySelector('#peek'), rows = [...document.querySelectorAll('#all li a')]; if (!box || !matchMedia('(hover: hover)').matches) return;
  const v = box.querySelector('video'); let on = -1, x = 0, y = 0, tx = 0, a = 0, px = 0;
  /* the card hangs under the row it belongs to, or stands on it near the bottom of the window: the row itself stays readable */
  const hang = () => { const r = rows[on].getBoundingClientRect(), h = box.offsetHeight; return r.bottom + 12 + h < innerHeight - 24 ? r.bottom + 12 : r.top - h - 12; };
  rows.forEach((el, i) => {
    el.addEventListener('pointerenter', () => { const first = on < 0 && !box.classList.contains('on'); on = i; if (first) y = hang(); v.poster = `assets/previews/${ROOMS[i].id}.jpg`; v.src = `assets/previews/${ROOMS[i].id}.mp4`; v.play().catch(() => {}); box.classList.add('on'); });
    el.addEventListener('pointerleave', () => { on = -1; box.classList.remove('on'); });
    el.addEventListener('focus', () => { on = i; });
  });
  addEventListener('pointermove', (e) => { tx = e.clientX; if (on < 0) x = tx; }, { passive: true });
  ticker((dt) => { if (on < 0) return; px = x; x = damp(x, tx, 9, dt); y = damp(y, hang(), 9, dt); a = damp(a, calm() ? 0 : Math.max(-9, Math.min(9, (x - px) * 0.7)), 8, dt); const w = box.offsetWidth, right = tx < innerWidth * 0.58; box.style.transform = `translate(${right ? x + 28 : x - w - 28}px, ${y}px) rotate(${a.toFixed(2)}deg)`; });
}
