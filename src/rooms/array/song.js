/*
 * The song as plain numbers: no sound and no page in here, so tools/array-test.mjs can check it.
 * A beat is a list of eight rows with sixteen numbers each. Drums: 1 a hit, 2 an accent, 3 two quick hits.
 * The other rows count along the scale from the chord of the bar: 1 is its root, 3 its third, 5 its fifth, 8 the root an octave up.
 */
export const ROWS = ['kick', 'snare', 'hats', 'clap', 'bass', 'chord', 'bell', 'voice'], STEPS = 16, DRUMS = 4, MAX = [3, 3, 3, 3, 9, 9, 9, 9];
export const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10] };
export const NOTES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
export const KEYS = Object.keys(SCALES).flatMap((s) => NOTES.map((n) => `${n} ${s}`));
export const RANGE = { tempo: [60, 180], swing: [50, 70], kit: [1, 5], chord: [1, 7] };

/** Semitones above the key note for a step of the scale, counted from a chord of that scale. */
export function semis(scale, chord, degree) { const i = chord - 1 + degree - 1, S = SCALES[scale]; return S[i % 7] + 12 * Math.floor(i / 7); }
export function key(name) { const [n, s] = name.split(' '); return { root: NOTES.indexOf(n), scale: s }; }
/** The four notes of a chord as MIDI numbers, each folded into the octave above `low`, so one chord moves to the next in small steps. */
export function voicing(k, chord, degree, low = 57) {
  const out = []; for (const d of [1, 3, 5, 7]) { let m = k.root + semis(k.scale, chord, degree - 1 + d); m = low + ((m - low) % 12 + 12) % 12; out.push(m + (degree >= 8 ? 12 : 0)); }
  return out.sort((a, b) => a - b);
}
/** One note as a MIDI number, with its root placed in the octave from `low`. */
export function pitch(k, chord, degree, low) { const base = k.root + semis(k.scale, chord, 1), at = low + ((base - low) % 12 + 12) % 12; return at + semis(k.scale, chord, degree) - semis(k.scale, chord, 1); }
/** What a musician would call it: Fm7, Dbmaj7, G7. */
export function chordName(k, chord) { const at = semis(k.scale, chord, 1), [t, f, s] = [3, 5, 7].map((d) => semis(k.scale, chord, d) - at); return NOTES[(k.root + at) % 12] + (t === 4 ? (s === 11 ? 'maj7' : '7') : f === 6 ? 'm7b5' : 'm7'); }
/** Seconds from the start of a pair of steps to its second step is `swing` percent of the pair. */
export const stepTime = (tempo) => 15 / tempo;
export const swung = (n, tempo, swing) => (n % 2 ? (swing / 50 - 1) * stepTime(tempo) : 0);

const beat = (s) => s.trim().split('\n').map((l) => l.replace(/\s/g, '').split('').map(Number));
export const BEATS = [
  { name: 'Front room', tempo: 120, swing: 55, kit: 1, key: 'F minor', chords: [1, 6, 3, 7], beat: beat(`
    1000 1000 1000 1000
    0000 0001 0000 0010
    1020 1021 1020 1120
    0000 1000 0000 1000
    1001 0010 0050 7080
    0001 0010 0001 0010
    0000 5008 0090 0500
    0000 0000 0050 0030`) },
  { name: 'Night bus', tempo: 132, swing: 61, kit: 2, key: 'G minor', chords: [1, 4, 6, 5], beat: beat(`
    1000 0000 0010 0000
    0000 2001 0100 2000
    1020 1120 1021 1320
    0000 0000 0000 1000
    1001 0050 0010 0807
    0010 0001 0000 0010
    0008 0050 0000 3000
    0000 0500 8000 0050`) },
  { name: 'Slow train', tempo: 82, swing: 62, kit: 3, key: 'Eb major', chords: [2, 5, 1, 6], beat: beat(`
    1000 0001 0010 0000
    0000 2000 0100 2000
    1010 1011 1010 1020
    0000 0000 0000 1000
    1000 0005 0010 0300
    1000 0000 0001 0000
    0000 0050 8009 0070
    0000 0000 0000 0050`) },
  { name: 'Ferry', tempo: 116, swing: 52, kit: 4, key: 'D dorian', chords: [1, 1, 4, 4], beat: beat(`
    1000 1000 1000 1000
    0000 0000 0000 0000
    0010 0011 0010 0110
    0000 1000 0000 1003
    0011 0010 0011 0050
    0001 0010 0000 0000
    0000 0000 0050 0800
    0000 0000 1000 0000`) },
  { name: 'Arcade', tempo: 126, swing: 50, kit: 5, key: 'C major', chords: [6, 4, 1, 5], beat: beat(`
    1000 1000 1000 1010
    0000 2000 0000 2003
    1121 1121 1121 1121
    0000 1000 0000 1000
    1080 1080 1080 1085
    1001 0010 0010 0100
    1035 0805 3058 0530
    0000 0050 0000 3000`) },
];

/* ---- a beat in a link: runs of zeros become one letter, so most beats stay under a hundred characters */
const pack = (s) => s.replace(/0+/g, (z) => { let o = ''; for (let n = z.length; n > 0; n -= 26) o += String.fromCharCode(96 + Math.min(26, n)); return o; });
const unpack = (s) => s.replace(/[a-z]/g, (c) => '0'.repeat(c.charCodeAt(0) - 96));
export function toLink(s) {
  const k = key(s.key); return `beat=${pack(s.beat.flat().join(''))}&t=${s.tempo}&s=${s.swing}&k=${s.kit}&c=${s.chords.join('')}&n=${k.root}${Object.keys(SCALES).indexOf(k.scale)}` + (s.mute?.some(Boolean) ? `&m=${s.mute.map((m) => +!!m).join('')}` : '');
}
export function fromLink(hash) {
  const q = new URLSearchParams(String(hash).replace(/^#/, '')), b = q.get('beat'); if (!b || !/^[0-9a-z]{1,200}$/.test(b)) return null;
  const d = unpack(b); if (d.length !== ROWS.length * STEPS) return null;
  const num = (v, [lo, hi], or) => { const n = Math.round(Number(v)); return v !== null && Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : or; }, n = /^(\d{1,2})([012])$/.exec(q.get('n') || ''), c = (q.get('c') || '').replace(/[^1-7]/g, '').slice(0, 4), m = q.get('m') || '';
  return {
    name: 'Yours', beat: ROWS.map((_, r) => Array.from({ length: STEPS }, (_, i) => Math.min(MAX[r], +d[r * STEPS + i]))),
    tempo: num(q.get('t'), RANGE.tempo, 120), swing: num(q.get('s'), RANGE.swing, 50), kit: num(q.get('k'), RANGE.kit, 1), chords: c.length === 4 ? c.split('').map(Number) : [1, 6, 3, 7],
    key: n && +n[1] < 12 ? `${NOTES[+n[1]]} ${Object.keys(SCALES)[+n[2]]}` : 'F minor', mute: ROWS.map((_, r) => m[r] === '1'),
  };
}
