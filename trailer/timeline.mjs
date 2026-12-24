/*
 * The trailer, in seconds. Picture and music both read this file, so they cannot drift apart.
 * 120 beats a minute: a beat is 0.5 s, a bar is 2 s, and at 60 frames a second an eighth is exactly 15 frames.
 * The three letters RAY never move. What is in front of them, behind them and around them changes on the beat.
 */
export const BPM = 120, BEAT = 60 / BPM, BAR = BEAT * 4, FPS = 60;
const list = [
  /* id, beats, from: where in the room's own clock the clip starts, kind of sound on the cut */
  ['prism', 8], ['x-ray', 8],
  ['rayleigh', 4], ['crayon', 4], ['raymarch', 4], ['tray', 4], ['stray', 4], ['raytrace', 8],
  /* the long take: the drums stop for it */
  ['foray', 8], ['astray', 4], ['float32array', 4],
  ['respray', 2], ['defray', 2], ['cathode-ray', 2], ['raygun', 2],
  ['spray', 1], ['brayer', 1], ['portray', 1], ['electric-ray', 1], ['sunray', 1], ['cosmic-ray', 1],
  ['fray', .5], ['stingray', .5], ['moray', .5], ['disarray', .5],
  ['silence', 2], ['flight', 16], ['end', 10],
];
let b = 0; export const CLIPS = list.map(([id, beats], n) => { const c = { id, n, beat: b, beats, at: b * BEAT, dur: beats * BEAT, end: (b + beats) * BEAT }; b += beats; return c; });
export const DUR = b * BEAT, clip = (id) => CLIPS.find((c) => c.id === id);
export const QUIET = clip('silence').at, DROP = clip('flight').at, END = clip('end').at;
/* what is said: the hook, one line per room, the end */
export const HOOK = [{ at: 0, end: 3.6, wide: ['What can AI do with a website?'], tall: ['What can AI', 'do with a', 'website?'] }, { at: 1.5, end: 3.6, wide: ['Thirty-two answers.'], tall: ['Thirty-two', 'answers.'] }];
export const LINES = { 'x-ray': 'See who is under the mask', rayleigh: 'Water you can stir', crayon: 'Drawings that get up', raymarch: 'Slime', tray: 'A town in a box', foray: 'Seven places, one take', raytrace: 'From sentence to product', stray: 'Words that dodge a cat', astray: 'Inside a snow globe', float32array: 'Watch a neural network think', respray: 'Web design', defray: 'App design', 'cathode-ray': 'Code', raygun: 'Games' };
/* seconds into the end: the button is pressed, and a light runs through the 32 words, one step each */
export const LIGHT = 3.15, STEP = .04;
export const LAST = ['Thirty-two rooms to play in.', 'Ray had the idea.', 'AI wrote the code.'];
if (globalThis.process?.argv?.[1]?.endsWith('timeline.mjs')) { for (const c of CLIPS) console.log(c.at.toFixed(2).padStart(6), c.dur.toFixed(2).padStart(6), c.id); console.log('total', DUR, 's =', DUR / BAR, 'bars'); }
