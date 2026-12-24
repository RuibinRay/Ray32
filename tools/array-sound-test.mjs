/*
 * Listens to ARRAY without speakers:  node tools/array-sound-test.mjs
 * In a browser every voice and every beat is rendered to a buffer, through the same bus as in the room, and measured: level, clipping,
 * balance from deep to bright, and whether the resonances of the voice move the way a mouth does when it says "ray".
 */
const inPage = typeof window !== 'undefined';
if (!inPage) {
  const { spawnSync } = await import('node:child_process'), { fileURLToPath } = await import('node:url'), path = await import('node:path'), root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const r = spawnSync(process.execPath, ['tools/shot.mjs', 'rooms/array.html', '--do', "wait 0.5; eval import('/tools/array-sound-test.mjs').then(m => m.measure())"], { cwd: root, encoding: 'utf8' }); const text = (r.stdout + r.stderr).replace(/\\n/g, '\n'); console.log(text.trim()); process.exit(/FAIL|rror/.test(text) || !/PASS/.test(text) ? 1 : 0);
}

const RATE = 44100, dB = (v) => +(20 * Math.log10(Math.max(1e-6, v))).toFixed(1);
/** The same bus as src/engine/audio.js: a gain, a compressor, a long soft reverb. */
function bus(ctx, squash = true) {
  const master = ctx.createGain(); master.gain.value = 0.8; if (squash) { const c = ctx.createDynamicsCompressor(); c.threshold.value = -14; c.ratio.value = 5; c.release.value = 0.18; master.connect(c).connect(ctx.destination); } else master.connect(ctx.destination);
  const len = ctx.sampleRate * 1.8, ir = ctx.createBuffer(2, len, ctx.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2; }
  const reverb = ctx.createConvolver(); reverb.buffer = ir; const wet = ctx.createGain(); wet.gain.value = 0.28; reverb.connect(wet).connect(master);
  const noise = ctx.createBuffer(1, RATE * 2, RATE), nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1; return { out: master, reverb, noise };
}
function fft(re, im) {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let s = 2; s <= n; s <<= 1) { const a = -2 * Math.PI / s; for (let i = 0; i < n; i += s) for (let k = 0; k < s / 2; k++) { const c = Math.cos(a * k), d = Math.sin(a * k), p = i + k, q = p + s / 2, x = re[q] * c - im[q] * d, y = re[q] * d + im[q] * c; re[q] = re[p] - x; im[q] = im[p] - y; re[p] += x; im[p] += y; } }
}
const spectrum = (d, from, n) => { const re = new Float64Array(n), im = new Float64Array(n); for (let i = 0; i < n; i++) re[i] = (d[from + i] || 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / n)); fft(re, im); return Float64Array.from({ length: n / 2 }, (_, i) => Math.hypot(re[i], im[i])); };
/** How loud a frequency seems to an ear (the A curve). */
const A = (f) => { const q = f * f, r = (12194 ** 2 * q * q) / ((q + 20.6 ** 2) * Math.sqrt((q + 107.7 ** 2) * (q + 737.9 ** 2)) * (q + 12194 ** 2)); return r * 1.2589; };
const BANDS = [[30, 110, 'sub'], [110, 300, 'low'], [300, 2000, 'mid'], [2000, 7000, 'high'], [7000, 16000, 'air']];
function look(buf, from = 0, to = buf.length) {
  let peak = 0, sum = 0, over = 0; const L = buf.getChannelData(0), R = buf.numberOfChannels > 1 ? buf.getChannelData(1) : L;
  for (let i = from; i < to; i++) { const a = Math.max(Math.abs(L[i]), Math.abs(R[i])); if (a > peak) peak = a; if (a >= 0.999) over++; sum += (L[i] * L[i] + R[i] * R[i]) / 2; if (!Number.isFinite(a)) throw new Error('a sample that is not a number'); }
  const N = 8192, e = BANDS.map(() => 0); let w = 0, all = 0, ear = 0; for (let i = from; i + N < to; i += N) { const s = spectrum(L, i, N); for (let j = 1; j < N / 2; j++) { all += s[j] * s[j]; ear += (s[j] * A(j * RATE / N)) ** 2; } BANDS.forEach(([a, b], k) => { for (let j = Math.ceil(a * N / RATE); j < b * N / RATE; j++) e[k] += s[j] * s[j]; }); w++; } const tot = e.reduce((a, b) => a + b, 0) || 1;
  const rms = Math.sqrt(sum / (to - from)); return { peak: dB(peak), rms: dB(rms), ear: dB(rms * Math.sqrt(ear / (all || 1))), over, bands: BANDS.map((b, k) => `${b[2]} ${Math.round(100 * e[k] / tot)}`).join('  ') };
}

export async function render(b, { seconds, solo = -1, squash = true, bars = 0 }) {
  const { voices } = await import('../src/rooms/array/voices.js'), { STEPS, key, stepTime, swung } = await import('../src/rooms/array/song.js'), ctx = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE), rig = voices(ctx, bus(ctx, squash)); rig.kit(b.kit, b.tempo);
  const st = stepTime(b.tempo), until = (r, i) => { for (let k = 1; k <= STEPS; k++) if (b.beat[r][(i + k) % STEPS]) return k * st; return STEPS * st; };
  for (let n = 0; n < (bars || 99) * STEPS && n * st < seconds - 0.05; n++) for (let r = 0; r < 8; r++) { const i = n % STEPS, v = b.beat[r][i]; if (v && (solo < 0 || solo === r)) rig.hit(r, v, 0.05 + n * st + swung(n, b.tempo, b.swing), i, { k: key(b.key), chord: b.chords[Math.floor(n / STEPS) % 4], tempo: b.tempo }, until(r, i)); }
  return ctx.startRendering();
}
/** One "ray" on a low note, and where the second and third resonance of the mouth are at three moments. */
async function ray(kit) {
  const { voices } = await import('../src/rooms/array/voices.js'), { key } = await import('../src/rooms/array/song.js'), ctx = new OfflineAudioContext(1, RATE, RATE), b = bus(ctx, false), rig = voices(ctx, { ...b, reverb: null }); rig.kit(kit, 60); rig.hit(7, 1, 0.05, 0, { k: key('F minor'), chord: 1, tempo: 60 }, 0.6);
  const d = (await ctx.startRendering()).getChannelData(0), at = (t, a, z) => { const N = 2048, s = spectrum(d, Math.round(t * RATE), N), env = s.map((_, i) => { let m = 0; for (let k = -5; k <= 5; k++) m += (s[i + k] || 0) ** 2; return m; }); let best = 0; for (let i = Math.ceil(a * N / RATE); i < z * N / RATE; i++) if (env[i] > env[best]) best = i; return Math.round(best * RATE / N); };
  return [0.055, 0.17, 0.42].map((t) => [at(t, 200, 800), at(t, 900, 2350)]);
}
export async function measure() {
  const { BEATS, ROWS, BEATS: B } = await import('../src/rooms/array/song.js'), out = [], bad = []; const fail = (t) => bad.push('FAIL ' + t);
  for (const b of B) {
    const bar = 60 / b.tempo * 4, buf = await render(b, { seconds: bar * 2 + 0.1 }), m = look(buf); out.push(`${b.name.padEnd(11)} peak ${m.peak} dB  average ${m.rms} dB  to the ear ${m.ear} dB  over ${m.over}   ${m.bands}`); if (m.over || m.peak > -0.3) fail(b.name + ' clips'); if (m.rms < -24 || m.rms > -9) fail(b.name + ' is too quiet or too loud');
    const each = []; for (let r = 0; r < 8; r++) { if (!b.beat[r].some(Boolean)) { each.push(`${ROWS[r]} -`); continue; } const s = look(await render(b, { seconds: bar, solo: r, squash: false })); each.push(`${ROWS[r]} ${s.peak}/${s.ear}`); if (s.peak < -34) fail(`${b.name}: ${ROWS[r]} is hardly there`); } out.push('            ' + each.join('  '));
  }
  for (const k of [1, 5]) { const [r, e, i] = await ray(k); out.push(`ray, kit ${k}: r ${r.join('/')} Hz, e ${e.join('/')} Hz, ee ${i.join('/')} Hz`); if (!(r[1] < e[1] - 250 && e[1] <= i[1] + 60)) fail('the voice does not say ray in kit ' + k); }
  return (bad.length ? bad.join('\n') + '\n' : 'PASS\n') + out.join('\n');
}
