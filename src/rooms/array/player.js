/*
 * One clock for the ears and the eyes. With sound on, steps are booked a little ahead on the audio clock and the lights wait for
 * the very same moments. With sound off, the room's own clock walks through the same steps, and nothing is heard.
 */
import { ROWS, STEPS, key, stepTime, swung } from './song.js';
import { voices } from './voices.js';

export function player(song, sound, onStep) {
  let running = false, n = 0, at = 0, t = 0, rig = null, timer = 0, audible = false, last = -1, lastAt = 0, moving = false, seen = -1; const booked = [];
  const now = () => (audible ? sound.ctx.currentTime - (sound.ctx.outputLatency || sound.ctx.baseLatency || 0) : t);
  const chordOf = (step) => song.chords[Math.floor(step / STEPS) % song.chords.length];
  /* seconds until this row plays again, at most a bar: long notes last until the next one */
  const until = (r, i) => { const row = song.beat[r]; for (let k = 1; k <= STEPS; k++) if (row[(i + k) % STEPS]) return k * stepTime(song.tempo); return STEPS * stepTime(song.tempo); };
  const ring = (r, v, when, step) => rig.hit(r, v, when, step % STEPS, { k: key(song.key), chord: chordOf(step), tempo: song.tempo }, until(r, step % STEPS));
  const boot = () => { if (!rig && sound.ctx) { rig = voices(sound.ctx, { out: sound.master, reverb: sound.reverb, noise: sound.noiseBuf }); rig.kit(song.kit, song.tempo); } return rig; };
  const on = (r) => (song.mute[r] ? 0 : song.beat[r][n % STEPS]);
  function book() {
    const { tempo, swing } = song;
    const soon = sound.ctx.currentTime + (document.hidden ? 2.2 : 0.13);
    if (at < sound.ctx.currentTime - 0.3) at = sound.ctx.currentTime + 0.05;                      // the tab slept: start fresh instead of rushing
    while (at < soon) {
      const when = at + swung(n, tempo, swing);
      for (let r = 0; r < ROWS.length; r++)
        if (on(r)) ring(r, on(r), when, n);
      booked.push({ n, t: when });
      n++; at += stepTime(tempo);
    }
  }
  /* a timer, because the sound has to go on when the tab is in the background and no frames are drawn */
  sound.plays = true;
  const pump = () => { if (!running || !audible) return; book(); timer = setTimeout(pump, document.hidden ? 700 : 25); };
  function clockOver() {
    const left = last < 0 ? 0.05 : Math.max(0.02, at - (audible ? sound.ctx.currentTime : t)), want = !!(sound.on && moving && running && boot()); if (want === audible) return;
    clearTimeout(timer); if (audible) { while (booked.length && booked.at(-1).t > sound.ctx.currentTime + 0.005) n = booked.pop().n; booked.length = 0; }
    audible = want; at = (audible ? sound.ctx.currentTime : t) + Math.min(left, stepTime(song.tempo)); if (audible) pump();
  }
  /* an audio clock can need a moment to wake up; only when it really moves does it lead, until then the lights run without it */
  sound.onChange(() => { moving = false; seen = -1; clockOver(); });
  return {
    get running() { return running; }, get audible() { return audible; }, get rig() { return boot(); }, get chord() { return chordOf(Math.max(0, last)); }, get step() { return last; },
    /** How far we are into the current step, 0 to 1. */
    get into() { return last < 0 ? 0 : Math.min(1, (now() - lastAt) / stepTime(song.tempo)); },
    start(from = 0) { running = true; n = from; last = -1; booked.length = 0; clearTimeout(timer); audible = !!(sound.on && moving && boot()); at = audible ? sound.ctx.currentTime + 0.06 : t + (sound.on ? 0.3 : 0); if (audible) pump(); },
    stop() { running = false; clearTimeout(timer); booked.length = 0; last = -1; audible = false; },
    /** Play one note right away, to hear what a pad does while the machine stands still. */
    taste(r, v, step) { if (sound.on && boot()) ring(r, v, sound.ctx.currentTime + 0.005, (last < 0 ? 0 : last - (last % STEPS)) + step); },
    tuned() { rig?.kit(song.kit, song.tempo); },
    tick(dt) {
      t += dt; if (sound.on && !moving) { const c = sound.ctx.currentTime; if (seen >= 0 && c > seen) moving = true; seen = c; } if (!running) return; if (moving && !audible) clockOver();
      if (audible) { const c = now(); while (booked.length && booked[0].t <= c) { const b = booked.shift(); last = b.n; lastAt = b.t; onStep(b.n, c - b.t); } return; }
      for (let when; (when = at + swung(n, song.tempo, song.swing)) <= t; ) { last = n; lastAt = when; onStep(n, t - when); n++; at += stepTime(song.tempo); }
    },
  };
}
