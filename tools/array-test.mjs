/* Checks the arithmetic behind ARRAY: scales, chords, swing and links.   node tools/array-test.mjs */
import { ROWS, STEPS, MAX, SCALES, KEYS, BEATS, RANGE, key, semis, voicing, pitch, swung, stepTime, toLink, fromLink } from '../src/rooms/array/song.js';
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; if (bad < 12) console.log('  wrong:', m); } };
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1)), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
for (const b of BEATS) { ok(b.beat.length === ROWS.length && b.beat.every((r, i) => r.length === STEPS && r.every((v) => v >= 0 && v <= MAX[i])), b.name + ' has a wrong shape'); ok(KEYS.includes(b.key) && b.chords.length === 4, b.name + ' key'); }
for (const name of KEYS) { const k = key(name), S = SCALES[k.scale]; for (let c = 1; c <= 7; c++) {
  for (let d = 1; d <= 9; d++) { const m = pitch(k, c, d, 28); ok(S.includes((m - k.root + 120) % 12), `${name} chord ${c} step ${d} leaves the scale`); if (d > 1) ok(m > pitch(k, c, d - 1, 28), 'steps must rise'); }
  ok(pitch(k, c, 8, 28) - pitch(k, c, 1, 28) === 12, 'step 8 is the octave'); ok(pitch(k, c, 1, 28) >= 28 && pitch(k, c, 1, 28) < 40, 'bass root stays in its octave');
  const v = voicing(k, c, 1); ok(v.length === 4 && new Set(v).size === 4 && v[3] - v[0] < 12 && v[0] >= 57, `${name} chord ${c} voicing ${v}`); ok(v.every((m) => S.includes((m - k.root + 120) % 12)), 'chord notes in the scale');
} }
ok(semis('minor', 1, 3) === 3 && semis('major', 1, 3) === 4 && semis('major', 5, 7) === 17, 'known intervals');
for (const t of [60, 82, 120, 180]) for (const s of [50, 55, 62, 70]) { ok(Math.abs((stepTime(t) + swung(1, t, s)) / (2 * stepTime(t)) - s / 100) < 1e-9, 'swing share'); ok(swung(2, t, s) === 0, 'even steps stay on the grid'); }
let longest = 0; for (let i = 0; i < 20000; i++) {
  const fill = Math.random(), s = { beat: ROWS.map((_, r) => Array.from({ length: STEPS }, () => (Math.random() < fill ? rnd(1, MAX[r]) : 0))), tempo: rnd(...RANGE.tempo), swing: rnd(...RANGE.swing), kit: rnd(...RANGE.kit), chords: [0, 0, 0, 0].map(() => rnd(1, 7)), key: KEYS[rnd(0, KEYS.length - 1)], mute: ROWS.map(() => Math.random() < 0.2) };
  const l = toLink(s), b = fromLink('#' + l); longest = Math.max(longest, l.length); ok(b && ['beat', 'tempo', 'swing', 'kit', 'chords', 'key', 'mute'].every((p) => same(b[p], s[p])), 'link lost something: ' + l);
}
for (const junk of ['', '#', '#beat=', '#beat=zzzz', '#beat=<script>', '#x=1', '#beat=' + 'z'.repeat(5000), '#beat=%E0%A4%A']) ok(fromLink(junk) === null, 'junk accepted: ' + junk.slice(0, 20));
const odd = fromLink('#beat=' + '9'.repeat(128) + '&t=99999&s=-4&k=NaN&c=99&n=77'); ok(odd && odd.tempo === 180 && odd.swing === 50 && odd.kit === 1 && odd.beat[0][0] === 3 && odd.key === 'F minor', 'odd values are pulled into range');
console.log(bad ? `FAIL: ${bad} of ${n}` : `PASS: ${n} checks, 20,000 random beats survive the trip through a link (longest ${longest} characters, first preset ${toLink(BEATS[0]).length})`); process.exit(bad ? 1 : 0);
