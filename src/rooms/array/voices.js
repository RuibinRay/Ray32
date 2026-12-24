/*
 * Eight instruments made of oscillators and noise, nothing sampled. hit() books one note at an exact moment of the audio clock.
 * Five kits change their character: 1 deep house, 2 garage, 3 lo-fi, 4 dub, 5 arcade.
 */
import { pitch, voicing, stepTime } from './song.js';
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const KIT = [null,
  { kick: [170, 47, 0.30, 1.0, 9000], snare: [205, 0.13, 0.42, 9500], hat: [7600, 0.040, 0.23, 0.52], clap: [1180, 0.15, 0.5, 0.30], bass: 'round', chord: 'stab', bell: 'glass', duck: 0.38, delay: 0.32, sing: 48 },
  { kick: [190, 54, 0.20, 1.0, 9000], snare: [232, 0.12, 0.62, 12000], hat: [8600, 0.034, 0.17, 0.56], clap: [1450, 0.12, 0.42, 0.22], bass: 'square', chord: 'organ', bell: 'glass', duck: 0.68, delay: 0.28, sing: 50 },
  { kick: [135, 50, 0.24, 0.95, 2300], snare: [178, 0.17, 0.52, 5200], hat: [6200, 0.050, 0.20, 0.55], clap: [980, 0.12, 0.5, 0.30], bass: 'sub', chord: 'keys', bell: 'thumb', duck: 0.62, delay: 0.24, sing: 48 },
  { kick: [150, 44, 0.34, 1.0, 5200], snare: [190, 0.13, 0.4, 8000], hat: [7200, 0.036, 0.26, 0.52], clap: [1050, 0.18, 0.42, 0.60], bass: 'sub', chord: 'dub', bell: 'glass', duck: 0.42, delay: 0.62, sing: 45 },
  { kick: [210, 52, 0.22, 1.0, 11000], snare: [220, 0.15, 0.6, 11000], hat: [9000, 0.030, 0.14, 0.36], clap: [1300, 0.13, 0.45, 0.24], bass: 'chip', chord: 'saw', bell: 'chip', duck: 0.46, delay: 0.24, sing: 50 }];
const HAT_FEEL = [1.7, 0.9, 1.45, 1.0];

export function voices(ctx, { out, reverb, noise }) {
  const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
  const filter = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (to) b.connect(to); return b; };
  const pan = (v, to) => { const p = ctx.createStereoPanner(); p.pan.value = v; p.connect(to); return p; };
  /* drums run a little hot into a soft clipper; the music ducks under every kick */
  const end = gain(0.62, out), soft = ctx.createWaveShaper(); soft.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 1.7) / Math.tanh(1.7)); soft.oversample = '2x'; soft.connect(end);
  const drums = gain(0.84, soft), duck = gain(1, end), music = gain(1.5, duck), low = gain(0.62, duck);
  /* an echo that hops from left to right, three steps apart */
  const dL = ctx.createDelay(1.5), dR = ctx.createDelay(1.5), fb = gain(0.42), tone = filter('lowpass', 3000, 0.4), thin = filter('highpass', 320, 0.4), echo = gain(1); echo.connect(thin); thin.connect(dL); dL.connect(pan(-0.6, duck)); dL.connect(dR); dR.connect(pan(0.6, duck)); dR.connect(tone); tone.connect(fb); fb.connect(dL);
  const room = gain(1); if (reverb) room.connect(reverb);
  const metal = (() => { const n = Math.floor(ctx.sampleRate * 0.6), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0), F = [205.3, 304.4, 369.6, 522.7, 540, 800]; for (let i = 0; i < n; i++) { let s = 0; for (const f of F) s += (i * f / ctx.sampleRate) % 1 < 0.5 ? 1 : -1; d[i] = s / 9 + (Math.random() * 2 - 1) * 0.35; } return b; })();
  const osc = (type, f, t, stop, det = 0) => { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (det) o.detune.value = det; o.start(t); o.stop(stop); return o; };
  const hiss = (buf, t, stop) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(t, Math.random() * buf.duration * 0.9); s.stop(stop); return s; };
  const shape = (g, t, a, peak, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); return g; };
  let open = null, K = KIT[1];

  const play = {
    kick(t, v) {
      const [f0, f1, d, g, lp] = K.kick, b = filter('lowpass', lp, 0.3, drums), a = shape(gain(0, b), t, 0.0015, g * v, d + 0.06), o = osc('sine', f0, t, t + d + 0.12); o.frequency.exponentialRampToValueAtTime(f1, t + 0.05); o.frequency.exponentialRampToValueAtTime(f1 * 0.9, t + d); o.connect(a);
      const c = shape(gain(0, b), t, 0.0008, 0.32 * v, 0.014), n = osc('triangle', 1500, t, t + 0.03); n.frequency.exponentialRampToValueAtTime(260, t + 0.014); n.connect(c);
      const k = duck.gain; k.cancelScheduledValues(t); k.setTargetAtTime(1 - (1 - K.duck) * Math.min(1, v), t, 0.006); k.setTargetAtTime(1, t + 0.07, 0.075);
    },
    snare(t, v) {
      const [f, d, nz, lp] = K.snare, a = shape(gain(0, drums), t, 0.001, 0.44 * v, 0.1), o = osc('triangle', f * 1.35, t, t + 0.16); o.frequency.exponentialRampToValueAtTime(f, t + 0.03); o.connect(a); osc('sine', f * 1.78, t, t + 0.14).connect(shape(gain(0, drums), t, 0.001, 0.2 * v, 0.06));
      const w = shape(gain(0, drums), t, 0.001, nz * v, d), h = filter('highpass', 1500, 0.5, w); hiss(noise, t, t + d + 0.05).connect(filter('lowpass', lp, 0.5, h)); w.connect(gain(0.12, room));
    },
    hats(t, v, value, step) {
      const [f, d, od, g] = K.hat, isOpen = value === 2, len = isOpen ? od : d, p = pan(0.16, drums), a = shape(gain(0, p), t, 0.001, g * v * (isOpen ? 0.95 : HAT_FEEL[step % 4]), len); hiss(metal, t, t + len + 0.03).connect(filter('highpass', f, 0.8, a));
      if (open && open.till > t) { open.g.gain.cancelScheduledValues(t); open.g.gain.setTargetAtTime(0.0001, t, 0.008); } open = isOpen ? { g: a, till: t + len } : null;
    },
    clap(t, v) {
      const [f, d, g, rev] = K.clap, a = gain(0, pan(-0.12, drums)), b = filter('bandpass', f, 1.0, a), s = hiss(noise, t, t + d + 0.12); s.connect(filter('highpass', 620, 0.6, b)); a.gain.setValueAtTime(0.0001, t);
      for (const [at, k] of [[0, 0.75], [0.0105, 0.85], [0.022, 1.15]]) { a.gain.linearRampToValueAtTime(g * v * 2.3 * k, t + at + 0.001); a.gain.exponentialRampToValueAtTime(g * v * 0.3, t + at + 0.009); }
      a.gain.linearRampToValueAtTime(g * v * 1.7, t + 0.0325); a.gain.exponentialRampToValueAtTime(0.0001, t + 0.034 + d); a.connect(gain(rev, room));
    },
    bass(t, v, value, step, s, len) {
      const m = pitch(s.k, s.chord, value, 28), f = hz(m), d = Math.max(0.11, Math.min(len, 0.55)), stop = t + d + 0.12, a = gain(0, low); a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(1, t + 0.006); a.gain.setTargetAtTime(0.72, t + 0.02, 0.09); a.gain.setTargetAtTime(0.0001, t + d, 0.02);
      const add = (type, k, g, det) => osc(type, f * k, t, stop, det).connect(gain(g, b)); let b;
      if (K.bass === 'round') { b = filter('lowpass', 1500, 3, a); b.frequency.setValueAtTime(1500, t); b.frequency.exponentialRampToValueAtTime(340, t + 0.18); add('sine', 1, 0.36); add('sawtooth', 1, 0.24, 5); add('sawtooth', 2, 0.26, -6); }
      else if (K.bass === 'square') { b = filter('lowpass', 1700, 2, a); b.frequency.setValueAtTime(1700, t); b.frequency.exponentialRampToValueAtTime(420, t + 0.12); add('square', 1, 0.22); add('sine', 1, 0.32); add('square', 2, 0.18, 4); }
      else if (K.bass === 'sub') { b = filter('lowpass', 900, 0.7, a); add('sine', 1, 0.42); add('triangle', 2, 0.34); add('triangle', 3, 0.16); add('sawtooth', 2, 0.07, 6); }
      else { b = filter('lowpass', 3000, 1.2, a); b.frequency.setValueAtTime(3000, t); b.frequency.exponentialRampToValueAtTime(800, t + 0.14); add('square', 1, 0.22); add('square', 2, 0.16, 6); add('sine', 1, 0.26); }
    },
    chord(t, v, value, step, s, len) {
      const notes = voicing(s.k, s.chord, value, K.chord === 'keys' ? 55 : 57), wet = gain(1, music), rev = gain(K.chord === 'dub' ? 0.55 : 0.24, room), del = gain(K.delay, echo);
      if (K.chord === 'keys') {
        const lp = filter('lowpass', 2100, 0.5, wet), d = Math.min(2.6, Math.max(0.5, len * 1.15)); lp.connect(rev); lp.connect(del);
        notes.forEach((m, i) => { const f = hz(m), at = t + i * 0.009, stop = at + d + 0.1, o = osc('sine', f, at, stop, (i % 2 ? 4 : -4) + 5 * Math.sin(t * 1.7)), mod = osc('sine', f, at, stop), mg = gain(0); mg.gain.setValueAtTime(f * 1.5, at); mg.gain.exponentialRampToValueAtTime(f * 0.12, at + 0.7); mod.connect(mg); mg.connect(o.frequency); const a = shape(gain(0, pan(-0.3 + i * 0.2, lp)), at, 0.004, 0.15, d); o.connect(a); osc('sine', f * 7.02, at, at + 0.12).connect(shape(gain(0, lp), at, 0.001, 0.018, 0.09)); }); return;
      }
      if (K.chord === 'organ') { const lp = filter('lowpass', 2600, 0.7, wet), d = 0.15; lp.connect(rev); lp.connect(del); notes.forEach((m, i) => { const p = pan(-0.35 + i * 0.23, lp); [[1, 0.12], [2, 0.075], [3, 0.04], [4, 0.03]].forEach(([k, g]) => osc('sine', hz(m) * k, t, t + d + 0.1).connect(shape(gain(0, p), t, 0.003, g, d))); }); return; }
      const dub = K.chord === 'dub', saw = K.chord === 'saw', d = dub ? 0.2 : saw ? 0.26 : 0.24, lp = filter(dub ? 'bandpass' : 'lowpass', 900, dub ? 1.4 : 1.6, wet); lp.connect(rev); lp.connect(del);
      const [hi, lo] = dub ? [1500, 520] : saw ? [5200, 1300] : [3100, 620]; lp.frequency.setValueAtTime(hi, t); lp.frequency.exponentialRampToValueAtTime(lo, t + d);
      notes.forEach((m, i) => { for (const det of saw ? [-13, 0, 12] : [-8, 8]) osc('sawtooth', hz(m), t, t + d + 0.12, det + i).connect(shape(gain(0, pan(Math.sign(det) * 0.45, lp)), t, 0.003, (dub ? 0.24 : saw ? 0.052 : 0.095), d + 0.05)); });
    },
    bell(t, v, value, step, s) {
      const f = hz(pitch(s.k, s.chord, value, 72)), wet = gain(1, pan(step % 4 < 2 ? 0.34 : -0.28, music)); wet.connect(gain(K.delay * 1.15, echo)); wet.connect(gain(0.36, room));
      if (K.bell === 'chip') { osc('square', f / 2, t, t + 0.2).connect(shape(gain(0, filter('lowpass', 5200, 0.5, wet)), t, 0.002, 0.085, 0.13)); return; }
      const thumb = K.bell === 'thumb', d = thumb ? 0.55 : 1.25, o = osc('sine', thumb ? f / 2 : f, t, t + d + 0.1), a = shape(gain(0, wet), t, 0.002, thumb ? 0.24 : 0.15, d); o.connect(a);
      const mod = osc('sine', f * (thumb ? 2.7 : 3.01), t, t + d), mg = gain(0); mg.gain.setValueAtTime(f * (thumb ? 0.55 : 1.7), t); mg.gain.exponentialRampToValueAtTime(1, t + (thumb ? 0.06 : 0.5)); mod.connect(mg); mg.connect(o.frequency);
    },
    /* a throat (saw waves) and a mouth (four resonances that move): r, then e, then ee. It says "ray" on the note you give it. */
    voice(t, v, value, step, s, len) {
      const f = hz(pitch(s.k, s.chord, value, K.sing)), d = Math.min(0.62, Math.max(0.3, len * 0.95)), a = gain(0, music), stop = t + d + 0.1, src = gain(1), E = [0, 0.075, 0.45, 0.92];
      a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(0.26, t + 0.03); a.gain.linearRampToValueAtTime(0.60, t + 0.1); a.gain.setTargetAtTime(0.0001, t + d * 0.72, d * 0.09); a.connect(gain(0.42, room)); a.connect(gain(K.delay * 0.8, echo));
      const vib = osc('sine', 5.4, t, stop), vg = gain(0); vg.gain.setValueAtTime(0, t + 0.12); vg.gain.linearRampToValueAtTime(11, t + d * 0.8); vib.connect(vg);
      for (const [det, g] of [[-7, 0.5], [6, 0.5]]) { const o = osc('sawtooth', f * 0.93, t, stop, det); o.frequency.exponentialRampToValueAtTime(f, t + 0.07); vg.connect(o.detune); o.connect(gain(g, src)); }
      hiss(noise, t, stop).connect(filter('highpass', 2500, 0.5, gain(0.05, src)));
      [[[330, 560, 480, 330], 6, 1.5], [[1080, 1820, 2050, 2280], 13, 1.15], [[1540, 2500, 2650, 2900], 15, 0.75], [[3300, 3500, 3600, 3700], 14, 0.3]].forEach(([path, q, g]) => { const b = filter('bandpass', path[0], q, gain(g, a)); path.forEach((p, i) => (i ? b.frequency.exponentialRampToValueAtTime(p, t + E[i] * (i > 1 ? d : 1)) : b.frequency.setValueAtTime(p, t))); src.connect(b); });
    },
  }, NAMES = Object.keys(play);

  return {
    end,
    /** value as written in the array; song: { k, chord, tempo }; len: seconds until this row plays again. */
    hit(row, value, t, step, song, len) {
      const at = Math.max(t, ctx.currentTime + 0.002), f = play[NAMES[row]]; if (row > 3) { f(at, 1, value, step, song, len); return; }
      const v = value === 2 ? 1.18 : row === 0 ? 0.96 : value === 1 && row === 1 ? 0.42 : 0.88; if (value === 3) { f(at, v * 0.72, 1, step); f(at + stepTime(song.tempo) / 2, v, 1, step); } else f(at, v, value, step);
    },
    kit(n, tempo) { K = KIT[n] || KIT[1]; const d = Math.min(1.4, stepTime(tempo) * 3); for (const x of [dL, dR]) x.delayTime.setTargetAtTime(d, ctx.currentTime, 0.02); },
  };
}
