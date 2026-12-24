/*
 * The adopted cat visits. It comes in along the top of the spectrum, sits down where nothing is in its way, watches your
 * pointer, lets itself be stroked and leaves again. It lives behind the words and the buttons and never takes a click.
 */
import { ticker, calm } from './stage.js';
import { sound } from './audio.js';
import { Cat, CatView } from './cat.js';
import { damp, rng } from './math.js';

export function visit() {
  if (document.documentElement.classList.contains('clean')) return;
  const home = document.createElement('div'), dice = rng((Math.random() * 1e9) | 0), cat = new Cat(), hand = { x: 0, y: 0, still: 9, way: 0 };
  home.setAttribute('aria-hidden', 'true'); home.style.cssText = 'position:fixed;z-index:2;left:0;bottom:var(--strip, 12px);width:0;height:0;pointer-events:none;visibility:hidden'; document.body.append(home);
  const size = () => { cat.s = innerWidth < 721 ? .36 : .44; }, show = (v) => { home.style.visibility = v ? 'visible' : 'hidden'; seen = v; }; let seen = false, view = null, script = null, stroke = 0, asleep = false; size();
  addEventListener('pointermove', (e) => { const y = e.clientY - innerHeight + 12; hand.way += Math.hypot(e.clientX - hand.x, y - hand.y); hand.x = e.clientX; hand.y = y; hand.still = 0; }, { passive: true });

  /* the widest stretch along the bottom with no words and no buttons in it */
  function seat() {
    const w = innerWidth, top = innerHeight - 24 - 150 * cat.s, taken = [[w - 14, w]]; let at = 14, a = 0, b = 0;
    for (const e of document.querySelectorAll('.label p, .label .acts > *, .next, #ui :is(button, input, select, a, label, output, p, span, svg)')) { const r = e.getBoundingClientRect(); if (r.width && r.height && r.bottom > top) taken.push([r.left - 10, r.right + 10]); }
    for (const [l, r] of taken.sort((p, q) => p[0] - q[0])) { if (l - at > b - a) { a = at; b = l; } at = Math.max(at, r); }
    const room = b - a - 130 * cat.s; return room < 0 ? null : a + 65 * cat.s + room * dice.range(.3, .7);
  }

  function* wait(s) { let t = 0; while (t < s) t += yield; }
  function* walk(x) { const d = Math.sign(x - cat.x) || 1; cat.be('stand'); if (cat.facing !== d) { cat.facing = d; yield* wait(.3); } let v = 0; while ((x - cat.x) * d > 1) { const dt = yield; v += (Math.min(150, (x - cat.x) * d / cat.s * 3 + 24) - v) * (1 - Math.exp(-dt * 5)); cat.speed = v * cat.s; cat.x += d * v * cat.s * dt; } cat.speed = 0; }
  function* life() {
    yield* wait(1.5);
    for (;;) {
      const x = seat(), out = 200 * cat.s, w = innerWidth, near = (x ?? w * dice()) < w / 2; cat.x = near ? -out : w + out; cat.facing = near ? 1 : -1; cat.snap('stand'); show(true);
      if (x !== null) {
        yield* walk(x); cat.be('sit'); yield* wait(dice.range(4, 7));
        const d = dice(); if (d < .4) { cat.be('wash'); yield* wait(5); cat.be('sit'); yield* wait(3); } else { cat.be('loaf'); yield* wait(dice.range(6, 9)); if (d > .75) { cat.be('sleep'); yield* wait(10); } cat.be('stand'); yield* wait(.4); cat.be('stretch'); yield* wait(1.6); cat.be('stand'); yield* wait(.4); }
      }
      yield* walk(near ? innerWidth + out : -out); show(false); yield* wait(dice.range(50, 85));
    }
  }
  /* with less motion it is simply there, asleep */
  const nap = () => { const x = seat(); script = null; stroke = 0; asleep = true; show(x !== null); if (x === null) return; cat.x = x; cat.speed = cat.purr = 0; cat.look = null; cat.snap('sleep').update(1 / 60); view.draw(cat); };
  addEventListener('resize', () => { size(); asleep = false; }); addEventListener('calm', () => { asleep = false; script = null; if (!calm()) show(false); });

  const beat = ticker((dt, t) => {
    if (t < 2.5) return; try { view ??= new CatView(home); if (!view.ready()) return; } catch { beat.stop(); home.remove(); return; }
    const dark = document.body.dataset.ink === 'light' ? 1 : 0;
    if (calm()) { if (!asleep || view.night !== dark) { view.night = dark; if (asleep) view.draw(cat); else nap(); } return; }
    view.night = seen ? damp(view.night, dark, 4, dt) : dark;
    hand.still += dt; const over = seen && hand.still < .4 && cat.hit(hand.x, hand.y, 8); if (over) stroke = Math.min(1.8, stroke + hand.way * .014); hand.way = 0; stroke = Math.max(0, stroke - dt); cat.purr = damp(cat.purr, stroke > .3 ? 1 : 0, 6, dt);
    script ??= life(); if (stroke > .3) cat.speed = 0; else script.next(dt); if (!seen) return;
    cat.look = hand.still < 4 && Math.abs(hand.x - cat.x) < 460 ? hand : null; cat.wide = damp(cat.wide, cat.look && !over ? .7 : .12, 5, dt); cat.hum(sound); cat.update(dt); view.draw(cat);
  });
}
