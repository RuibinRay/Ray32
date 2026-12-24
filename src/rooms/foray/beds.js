/*
 * What the places sound like. Every sound is filtered noise or a sine wave made on the spot: wind for the canyon and the
 * dunes, crickets, a waterfall, a muffled sea, rain on a street, and high slow notes under the aurora.
 */
import { clamp, smooth } from '../../engine/math.js';

const hill = (s, a, b, c, d) => smooth(a, b, s) * (1 - smooth(c, d, s));
export class Beds {
  constructor(sound) {
    this.s = sound; const b = (o) => sound.bed(o);
    this.room = b({ type: 'lowpass', f: 170, q: .4 }); this.wind = b({ f: 300, q: .9, wet: .5 }); this.sand = b({ type: 'highpass', f: 4200, q: .4 }); this.air = b({ f: 700, q: .5, wet: .2 });
    this.fall = b({ type: 'lowpass', f: 900, q: .3, wet: .3 }); this.deep = b({ type: 'lowpass', f: 220, q: 1.2, wet: .4 }); this.rain = b({ type: 'highpass', f: 2300, q: .3 }); this.town = b({ type: 'lowpass', f: 110, q: .7, wet: .3 }); this.high = b({ f: 1300, q: 3.5, wet: .8 });
    this.next = 0; this.was = 0;
  }
  step(s, dt, v, t) {
    const S = this.s; if (!S.on) return;
    const gust = .6 + .4 * Math.sin(t * .37) * Math.sin(t * .23 + 1), go = clamp(v / 40), lvl = (b, k) => b.level(k);
    lvl(this.room, .16 * hill(s, -1, -.9, .2, .5) + .16 * hill(s, 7.75, 7.95, 9, 10)); lvl(this.wind, (.20 * hill(s, .4, .9, 1.4, 1.7) + .12 * hill(s, 6.4, 6.8, 7.7, 7.95)) * (.5 + gust) + .05 * go); this.wind.freq(260 + 160 * gust + go * 240);
    lvl(this.sand, .050 * hill(s, 1.35, 1.7, 2.3, 2.6) * gust); lvl(this.air, (.12 * hill(s, 1.4, 1.8, 2.4, 2.8) + .085 * hill(s, 2.6, 2.9, 3.4, 3.6)) * (.4 + gust)); lvl(this.fall, .16 * hill(s, 3.6, 4.25, 4.47, 4.5) + .02 * hill(s, 3.45, 3.6, 4.4, 4.5)); lvl(this.deep, .26 * hill(s, 4.47, 4.52, 5.47, 5.52));
    lvl(this.rain, .045 * hill(s, 5.5, 5.56, 6.35, 6.65)); lvl(this.town, .20 * hill(s, 5.45, 5.6, 6.3, 6.6)); lvl(this.high, .07 * hill(s, 6.6, 6.9, 7.7, 7.95) * gust);
    /* going through the glass and through the water */
    const cross = (g) => (this.was - g) * (s - g) < 0; if (Math.abs(s - this.was) < .3) { if (cross(.45)) S.tone({ f: 1760, to: 880, d: 1.8, g: .035, wet: 1 }); if (cross(3.42)) S.noise({ d: .9, a: .15, g: .10, type: 'bandpass', f: 3200, to: 900, q: .5, wet: .3 }); if (cross(4.5) || cross(5.5)) { S.noise({ d: 1.1, a: .01, g: .22, type: 'lowpass', f: 1900, to: 240, q: .6, wet: .4 }); } if (cross(7.88)) S.tone({ f: 660, to: 655, d: 1.4, g: .03, wet: 1 }); } this.was = s;
    this.next -= dt; if (this.next > 0) return; const R = Math.random, pan = R() * 1.4 - .7; this.next = .12 + R() * .3;
    if (s > 2.7 && s < 3.45) { const n = S.ctx.currentTime, f = 3900 + R() * 900; for (let i = 0; i < 3; i++) S.tone({ f, d: .03, g: .013, pan, when: n + i * .045 }); }
    else if (s > 3.6 && s < 4.4) { if (R() < .16) { const f = 1500 + R() * 1400, n = S.ctx.currentTime; for (let i = 0; i < 2 + R() * 3; i++) S.tone({ f: f * (1 + .1 * i), to: f * (.8 + R() * .5), d: .09, a: .02, g: .018, pan, wet: 1, when: n + i * .14 }); } }
    else if (s > 4.5 && s < 5.45) { if (R() < .6) { const f = 260 + R() * 420; S.tone({ f, to: f * 2.1, d: .07 + R() * .06, a: .01, g: .03, pan, wet: .5 }); } }
    else if (s > 5.55 && s < 6.35) { if (R() < .5) S.tone({ f: 900 + R() * 1500, to: 500, d: .025, g: .010, pan, wet: .4 }); }
    else if (s > 6.75 && s < 7.8) { if (R() < .22) { const N = [659, 784, 988, 1175, 1319, 1568]; S.tone({ f: N[Math.floor(R() * 6)], d: 3.2, a: .9, g: .012, pan, wet: 1 }); } }
    else if (s < .4) { if (R() < .10) S.noise({ d: .03, g: .015, f: 2600, q: 2, pan: .5 }); }
  }
}
