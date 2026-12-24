/*
 * The same timeline as a file that a checker can read.   node trailer/timeline-json.mjs [tall]  ->  trailer/out/timeline-<form>.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { BPM, BEAT, DUR, FPS, CLIPS, HOOK, LINES, LAST, QUIET, DROP, END } from './timeline.mjs';
import { ROOMS } from '../src/data.js';
const tall = process.argv[2] === 'tall', form = tall ? 'tall' : 'wide', word = Object.fromEntries(ROOMS.map((r) => [r.id, r.word]));
const px = tall ? { hook: 124, line: 62, end: 64, go: 50 } : { hook: 92, line: 46, end: 58, go: 44 };
const why = { prism: 'the light enters the first room', 'x-ray': 'RAY stays where it is, the word around it turns', raytrace: 'the drums stop for the long take', foray: 'the beat comes back', float32array: 'the cuts get twice as fast', raygun: 'and twice as fast again', 'cosmic-ray': 'and again', disarray: 'everything stops', silence: 'the drop', flight: 'out of the last room into the white' };
const texts = [
  ...HOOK.map((h, i) => ({ id: 'hook' + i, text: h[form].join(' '), from: h.at + (h.at ? .3 : 0), to: h.end - .1, role: i ? null : 'hook', px: px.hook })),
  ...CLIPS.filter((c) => LINES[c.id]).map((c) => ({ id: c.id, text: LINES[c.id], from: c.at + .2, to: c.end, px: px.line })),
  ...LAST.map((s, i) => ({ id: 'last' + i, text: s, from: END + 2.3 + i * .07, to: DUR, px: px.end })),
  { id: 'go', text: 'Go in', from: END + 3.4, to: DUR, px: px.go },
];
const json = {
  meta: { w: tall ? 1080 : 1920, h: tall ? 1920 : 1080, fps: FPS, dur: DUR, clock: 'music', register: 'kinetic', loop: false, bpm: BPM, meter: '4/4', bars: DUR / (BEAT * 4), t0: 0, grid: 'designed', vo: null },
  objects: [{ id: 'RAY', role: 'constant', what: 'three letters that never move while everything around them does' }, { id: 'spectrum', role: 'bridge', what: '32 colours along the lower edge, with a marker on the room' }],
  scenes: CLIPS.map((c) => ({ id: c.id, start: c.at, end: c.end, beats: { in: c.at }, cueRef: { in: `beat ${c.beat + 1}` }, reads: [], transitionOut: { type: 'cut on the beat', dur: 0, why: why[c.id] || 'the next word on the next beat', bridge: 'RAY' } })),
  cuts: CLIPS.slice(1).map((c) => c.at), hero: { t: DROP, what: 'the walk through all 32 rooms, one on every eighth' }, silences: [{ from: QUIET, to: DROP }], sfx: [], texts, terms: ['website', 'AI'], words: CLIPS.filter((c) => word[c.id]).map((c) => word[c.id]),
};
const out = path.join(import.meta.dirname, 'out', `timeline-${form}.json`); fs.writeFileSync(out, JSON.stringify(json, null, 1)); console.log(out);
