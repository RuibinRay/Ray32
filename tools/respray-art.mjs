/* Draws the vector and halftone artwork of the eight RESPRAY pages into assets/respray/. The perfume bottle and the gun come from respray-bottle.py and respray-gun.py. */
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/* Black becomes see-through (a tRNS chunk). These pictures are masks, and older browsers cut a mask by transparency only, never by brightness */
const clear = (f) => { const b = fs.readFileSync(f), i = b.indexOf('IDAT') - 4, c = Buffer.from([0, 0, 0, 2, 0x74, 0x52, 0x4e, 0x53, 0, 0, 0, 0, 0, 0]); c.writeUInt32BE(zlib.crc32(c.subarray(4, 10)), 10); fs.writeFileSync(f, Buffer.concat([b.subarray(0, i), c, b.subarray(i)])); };

/* ---- the Swiss poster: rings of a loudspeaker, cut on a grid */
await (async () => {
const P = (cx, cy, r, a) => { const t = a * Math.PI / 180; return [(cx + Math.sin(t) * r).toFixed(1), (cy - Math.cos(t) * r).toFixed(1)]; };
const ring = (cx, cy, r0, r1, a0, a1) => { const L = a1 - a0 > 180 ? 1 : 0; return `M${P(cx, cy, r1, a0)}A${r1} ${r1} 0 ${L} 1 ${P(cx, cy, r1, a1)}L${P(cx, cy, r0, a1)}A${r0} ${r0} 0 ${L} 0 ${P(cx, cy, r0, a0)}Z`; };
const make = (w, h, cx, cy, k, rings) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><path fill="#fff" d="${rings.map(([a, b, c, d]) => ring(cx, cy, a * k, b * k, c, d)).join('')}"/></svg>`;
// each ring twice as wide as the one inside it, each arc a multiple of 22.5 degrees
const R = [[30, 42, 0, 180], [54, 78, 225, 382.5], [102, 150, 90, 225], [102, 150, 337.5, 405], [198, 294, -22.5, 67.5], [198, 294, 135, 202.5], [390, 582, 22.5, 45]];
fs.writeFileSync(ROOT + '/assets/respray/swiss.svg', make(1080, 720, 742, 396, 1, R));
fs.writeFileSync(ROOT + '/assets/respray/swiss-s.svg', make(360, 640, 330, 268, 0.55, R));
})();

/* ---- the picture book: hills, washing line and eight cut-paper things */
await (async () => {
const OUT = ROOT + '/assets/respray/';
let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646, j = (a) => (rnd() - 0.5) * 2 * a, f = (n) => n.toFixed(1);
/** scissors never cut a perfect curve: short straight snips with a little wander */
const cut = (fn, n, a = 1.6) => { let d = ''; for (let i = 0; i <= n; i++) { const [x, y] = fn(i / n); d += (i ? 'L' : 'M') + f(x + j(a)) + ' ' + f(y + j(a)); } return d; };
const hill = (x0, x1, y0, y1, peak, base, c, n = 26) => `<path fill="${c}" d="${cut((t) => { const x = x0 + (x1 - x0) * t; return [x, y0 + (y1 - y0) * t - Math.sin(Math.PI * t) * peak]; }, n)}L${x1} ${base}L${x0} ${base}Z"/>`;
const blob = (cx, cy, rx, ry, c, n = 18, a = 1.4) => `<path fill="${c}" d="${cut((t) => [cx + Math.cos(t * 6.283) * rx, cy + Math.sin(t * 6.283) * ry], n, a)}Z"/>`;
const poly = (c, ...p) => `<path fill="${c}" d="M${p.map((q) => q.join(' ')).join('L')}Z"/>`;
const NAVY = '#16324f', CREAM = '#fff8ea', SHADE = 'filter="url(#s)"';
const defs = `<defs><filter id="s" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="3" stdDeviation="1.6" flood-color="#0b2a44" flood-opacity=".26"/></filter></defs>`;
const cloud = (x, y, w, h, c = '#fff') => `<g ${SHADE}><path fill="${c}" d="${cut((t) => { const a = t * 6.283, k = 1 + 0.085 * Math.abs(Math.sin(a * 3.5)); return [x + w / 2 + Math.cos(a) * w / 2 * k, y + h / 2 + Math.sin(a) * h / 2 * k]; }, 64, 0.7)}Z"/></g>`;
const house = (x, y, w, h, cols, rows) => { let o = `<g ${SHADE}>` + poly('#e8492c', [x, y + 2], [x + w, y - 1], [x + w + 1, y + h], [x - 1, y + h]) + poly(NAVY, [x - 9, y + 4], [x + w * 0.24, y - 21], [x + w * 0.78, y - 23], [x + w + 9, y + 1]) + poly('#b9301a', [x + w * 0.66, y - 40], [x + w * 0.78, y - 41], [x + w * 0.785, y - 18], [x + w * 0.655, y - 17]) + '</g>';
  const gx = w / cols, gy = (h - 6) / rows; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const lit = (r * 5 + c * 3) % 4, wx = x + gx * (c + 0.5), wy = y + 10 + gy * (r + 0.42), a = gx * 0.29, b = gy * 0.33; o += poly(['#ffd45c', CREAM, '#ffd45c', '#8ed4f2'][lit], [f(wx - a + j(0.8)), f(wy - b + j(0.8))], [f(wx + a + j(0.8)), f(wy - b + j(0.8))], [f(wx + a + j(0.8)), f(wy + b + j(0.8))], [f(wx - a + j(0.8)), f(wy + b + j(0.8))]); }
  return o; };
const tree = (x, y, h, r, c) => `<g ${SHADE}>` + poly('#6b3f24', [x - 3, y], [x + 4, y], [x + 2, y - h], [x - 2, y - h]) + blob(x, y - h - r * 0.7, r, r * 1.18, c, 15, 1.6) + '</g>';
const pole = (x, y0, y1) => `<g ${SHADE}>` + poly('#8a5530', [x - 5, y1], [x + 5, y1], [x + 4, y0], [x - 4, y0]) + poly('#8a5530', [x - 25, y0 + 13], [x + 25, y0 + 10], [x + 25, y0 + 18], [x - 25, y0 + 21]) + '</g>';
const rope = (x0, x1, y, sag) => `<path fill="none" stroke="${NAVY}" stroke-width="2.4" d="M${x0} ${y}Q${(x0 + x1) / 2} ${y + sag * 2} ${x1} ${y}"/>`;
const bird = (x, y, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})">` + poly('#e8492c', [0, 0], [9, -13], [24, -16], [31, -9], [38, -7], [31, -4], [25, 5], [10, 7]) + poly('#b9301a', [6, -3], [20, -8], [15, 3]) + `<circle cx="27" cy="-10" r="1.7" fill="${CREAM}"/>` + poly(NAVY, [-14, 6], [2, -5], [7, 4]) + '</g>';
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`;

fs.writeFileSync(OUT + 'book.svg', svg(1080, 720, defs + blob(1010, 66, 78, 78, '#ffc933', 30, 1.2) + cloud(742, 44, 286, 176) + cloud(476, 204, 168, 46, '#c9ecfa')
  + `<g ${SHADE}>` + hill(-20, 760, 566, 640, 74, 740, '#64b573') + '</g>' + `<g ${SHADE}>` + hill(420, 1110, 640, 520, 58, 740, '#f3a83a') + '</g>'
  + pole(38, 286, 620) + pole(1042, 286, 640) + rope(38, 1042, 302, 26) + bird(996, 292, 0.95) + tree(742, 622, 44, 25, '#1d6a4d') + tree(782, 634, 30, 18, '#2f8a5c')
  + house(842, 541, 148, 112, 8, 4) + `<g ${SHADE}>` + hill(-20, 1110, 640, 668, 40, 740, '#1d6a4d', 34) + '</g>'));
fs.writeFileSync(OUT + 'book-s.svg', svg(360, 640, defs + blob(326, 30, 40, 40, '#ffc933', 24, 0.9) + `<g ${SHADE}>` + hill(-20, 400, 486, 520, 34, 660, '#64b573', 18) + '</g>'
  + rope(-6, 366, 212, 12) + rope(-6, 366, 344, 12) + bird(322, 208, 0.7) + tree(214, 556, 30, 17, '#2f8a5c') + house(246, 500, 92, 66, 8, 4) + `<g ${SHADE}>` + hill(-20, 400, 566, 574, 18, 660, '#1d6a4d', 18) + '</g>'));

/* eight things on the line, each in a 110 by 130 box, hung from the middle of its top edge */
const peg = poly('#e6b877', [51, 0], [59, 0], [58, 22], [52, 22]) + poly('#c48f4b', [51, 9], [59, 9], [59, 12], [51, 12]);
const T = [
  /* shoe */ `<path fill="none" stroke="${NAVY}" stroke-width="2.6" d="M55 14C50 30 40 34 34 46"/>` + poly('#ff6a2b', [16, 84], [18, 50], [33, 43], [43, 52], [56, 66], [84, 73], [99, 84], [99, 96], [16, 96]) + poly('#ffb43a', [18, 60], [30, 58], [44, 80], [40, 92], [17, 92]) + poly(NAVY, [11, 93], [103, 92], [100, 105], [86, 110], [70, 106], [54, 110], [38, 106], [24, 110], [13, 104]) + poly(CREAM, [45, 52], [55, 45], [58, 49], [48, 56]) + poly(CREAM, [52, 60], [63, 53], [66, 57], [56, 64]) + poly(CREAM, [61, 67], [72, 60], [75, 64], [66, 70]),
  /* watch */ poly('#7b4a2c', [40, 14], [70, 14], [67, 48], [43, 48]) + poly('#7b4a2c', [43, 90], [67, 90], [69, 126], [41, 126]) + poly('#5e3620', [53, 18], [57, 18], [57, 40], [53, 40]) + blob(55, 69, 34, 34, CREAM, 22, 0.8) + blob(55, 69, 27, 27, '#ffb7a0', 20, 0.7) + poly(NAVY, [53, 71], [54, 50], [57, 50], [58, 71]) + poly(NAVY, [54, 67], [72, 74], [71, 78], [53, 71]) + poly(NAVY, [88, 65], [95, 65], [95, 74], [88, 74]),
  /* plantains */ poly('#6b4a22', [50, 14], [61, 14], [64, 36], [47, 36]) + poly('#2f8a3f', [48, 30], [34, 38], [18, 62], [12, 92], [17, 103], [28, 96], [36, 70], [56, 36]) + poly('#2f8a3f', [62, 30], [78, 38], [93, 60], [99, 90], [94, 102], [83, 95], [74, 70], [54, 36]) + poly('#57b340', [50, 32], [37, 56], [32, 88], [37, 114], [47, 117], [52, 92], [58, 40]) + poly('#86cf3e', [58, 32], [72, 58], [76, 90], [71, 113], [61, 115], [55, 90], [52, 42]) + poly('#c9e85a', [58, 46], [64, 66], [66, 90], [62, 90], [58, 66]),
  /* hoodie */ poly('#5d43c9', [30, 46], [44, 36], [46, 24], [64, 24], [66, 36], [80, 46], [101, 88], [86, 97], [79, 80], [80, 122], [30, 122], [31, 80], [24, 97], [9, 88]) + poly('#33227d', [47, 28], [63, 28], [66, 42], [55, 54], [44, 42]) + poly('#7d66e6', [38, 92], [72, 92], [77, 112], [33, 112]) + poly('#ff5da2', [42, 62], [50, 62], [50, 70], [42, 70]) + poly('#ff5da2', [50, 70], [58, 70], [58, 78], [50, 78]) + poly('#ff5da2', [58, 62], [66, 62], [66, 70], [58, 70]) + poly(CREAM, [49, 50], [51, 50], [51, 60], [49, 60]) + poly(CREAM, [59, 50], [61, 50], [61, 58], [59, 58]),
  /* knife */ poly('#4a2a1a', [44, 14], [66, 14], [68, 48], [44, 48]) + `<circle cx="55" cy="23" r="2.6" fill="#e6b877"/><circle cx="55.500" cy="38" r="2.600" fill="#e6b877"/>` + poly('#e9f0f3', [40, 48], [74, 48], [75, 82], [68, 106], [53, 126], [43, 108]) + poly('#bccdd6', [40, 48], [51, 48], [51, 90], [53, 126], [43, 108]) + poly('#ffc933', [40, 46], [74, 46], [74, 52], [40, 52]),
  /* noodles */ poly('#e8492c', [66, 24], [70, 25], [58, 74], [54, 73]) + poly('#e8492c', [80, 28], [84, 30], [66, 76], [62, 74]) + poly('#ffd977', [15, 72], [24, 58], [36, 66], [46, 54], [57, 65], [68, 55], [79, 65], [89, 59], [97, 72], [97, 80], [15, 80]) + `<path fill="none" stroke="#e0a83a" stroke-width="2.400" d="M23 71q7-9 13 0t13 0t13 0t13 0t13 0"/>` + poly('#2549d8', [9, 74], [101, 74], [96, 96], [82, 112], [68, 118], [42, 118], [28, 112], [14, 96]) + poly(CREAM, [12, 84], [99, 84], [97, 91], [14, 91]),
  /* crisps */ poly('#a8201a', [23, 22], [30, 27], [37, 22], [44, 27], [51, 22], [58, 27], [65, 22], [72, 27], [79, 22], [88, 27], [85, 40], [91, 112], [86, 122], [24, 122], [19, 112], [25, 40]) + poly('#7f140f', [24, 34], [86, 34], [85, 41], [25, 41]) + poly('#f28c38', [37, 74], [44, 58], [57, 54], [72, 60], [78, 76], [72, 93], [58, 103], [43, 97]) + poly('#c9421c', [46, 70], [56, 64], [66, 71], [60, 79], [68, 86], [56, 92], [50, 82]),
  /* soda */ poly('#c5d2d8', [35, 22], [75, 22], [81, 34], [29, 34]) + poly('#ff8a1f', [29, 33], [81, 33], [82, 110], [75, 122], [35, 122], [28, 110]) + blob(62, 56, 13, 13, '#ffe08a', 14, 0.7) + poly('#ff4f8b', [28, 80], [40, 72], [54, 80], [68, 72], [82, 80], [82, 94], [68, 87], [54, 94], [40, 87], [28, 94]) + poly(CREAM, [28, 96], [40, 89], [54, 97], [68, 89], [82, 97], [82, 106], [68, 99], [54, 106], [40, 99], [28, 106]),
];
fs.writeFileSync(OUT + 'book-things.svg', svg(880, 130, T.map((t, i) => `<g transform="translate(${i * 110} 0)">${t}${peg}</g>`).join('')));
/* a printer's fist for the playbill */
fs.writeFileSync(OUT + 'fist.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 56"><g fill="none" stroke="#14110c" stroke-width="3.200" stroke-linejoin="round" stroke-linecap="round"><path fill="#14110c" d="M3 9h17v39H3z"/><path fill="#ffc61a" d="M20 13h9v31h-9z"/><path fill="#ffc61a" d="M29 15c10-3 17-6 27-8 6-1 9 3 6 7l-5 5h55c7 0 7 9 0 9H76c5 1 5 8 0 8 4 1 3 8-1 8 3 2 1 7-3 7H46c-7 0-11-4-17-7z"/><path d="M76 28H60M76 36H61M75 44H61"/></g></svg>`);
console.log(fs.statSync(OUT + 'book.svg').size, fs.statSync(OUT + 'book-things.svg').size);
})();

/* ---- the transit map, the pixel icons and the halftones of the zine */
await (async () => {
const DIR = ROOT + '/', OUT = DIR + 'assets/respray/';
const svg = (w, h, body, a = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"${a}>${body}</svg>`;
/* ---- 1972: lines may only run level, upright or at 45 degrees, and turn on one radius */
const track = (pts, r) => { let d = `M${pts[0]}`; for (let i = 1; i < pts.length - 1; i++) { const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]], u = [a[0] - b[0], a[1] - b[1]], v = [c[0] - b[0], c[1] - b[1]], lu = Math.hypot(...u), lv = Math.hypot(...v), k = Math.min(r, lu / 2, lv / 2); d += `L${(b[0] + u[0] / lu * k).toFixed(1)} ${(b[1] + u[1] / lu * k).toFixed(1)}Q${b[0]} ${b[1]} ${(b[0] + v[0] / lv * k).toFixed(1)} ${(b[1] + v[1] / lv * k).toFixed(1)}`; } return d + `L${pts.at(-1)}`; };
const line = (c, w, pts) => `<path d="${track(pts, 20)}" stroke="#fff" stroke-width="${w + 5}"/><path d="${track(pts, 20)}" stroke="${c}" stroke-width="${w}"/>`;
const dot = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#111"/>`;
const swap = (x, y, x2, y2, r) => `<path d="M${x} ${y}L${x2} ${y2}" stroke="#111" stroke-width="${r * 2 + 6}" stroke-linecap="round"/><path d="M${x} ${y}L${x2} ${y2}" stroke="#fff" stroke-width="${r * 2 - 2}" stroke-linecap="round"/>`;
fs.writeFileSync(OUT + 'metro.svg', svg(1080, 720, `<path fill="#ece5d3" d="M0 556h352l164 164H0z"/><path fill="#ece5d3" d="M1080 262v96l-44 44v90l44 44z"/><path fill="#e3e4e0" d="M478 474h78l22 22v52l-22 22h-78l-22-22v-52z"/><path fill="#e3e4e0" d="M664 288h42l13 13v24l-13 13h-42l-13-13v-24z"/><path fill="#111" d="M0 0h1080v168H0z"/><path fill="#fff" d="M0 14h1080v3H0z"/><g fill="none">`
  + line('#00933c', 15, [[1090, 470], [700, 470], [440, 730]]) + line('#ff6319', 15, [[620, 168], [620, 300], [830, 510], [830, 730]]) + line('#0b4dbb', 15, [[410, 168], [410, 500], [500, 590], [830 - 0, 590], [930, 490], [930, 168]]) + line('#ee2e2e', 15, [[-10, 420], [640, 420], [828, 232], [1090, 232]]) + '</g>'
  + dot(410, 268, 5.6) + dot(620, 252, 5.6) + dot(330, 420, 5.6) + dot(560, 420, 5.6) + dot(930, 330, 5.6) + dot(720, 590, 5.6) + swap(866, 232, 930, 232, 9) + swap(790, 470, 790, 470, 11)));
fs.writeFileSync(OUT + 'metro-s.svg', svg(360, 640, `<path fill="#ece5d3" d="M0 486h210l64 64v90H0z"/><path fill="#111" d="M0 0h360v160H0z"/><path fill="#fff" d="M0 9h360v2.500H0z"/><g fill="none">`
  + line('#0b4dbb', 11, [[26, 248], [26, 432], [58, 464], [370, 464]]) + line('#ee2e2e', 11, [[198, 248], [198, 418], [228, 448], [370, 448]]) + '</g>' + [268, 314, 360, 406].map((y) => dot(26, y, 4.6) + dot(198, y, 4.6)).join('') + '<path fill="#0b4dbb" d="M15 240h22v8H15z"/><path fill="#ee2e2e" d="M187 240h22v8h-22z"/>'));
/* ---- 1995: icons drawn on the pixel grid */
const px = (rows, pal) => { const by = {}; rows.forEach((r, y) => { for (let x = 0; x < r.length;) { let n = 1; while (r[x + n] === r[x]) n++; if (pal[r[x]]) (by[pal[r[x]]] ??= []).push(`M${x} ${y}h${n}v1h-${n}z`); x += n; } }); return Object.entries(by).map(([c, d]) => `<path fill="${c}" d="${d.join('')}"/>`).join(''); };
const BULB = ['.....yyyyyy.....', '...yywwyyyyyy...', '..ywwyyyyyyyyy..', '..ywyyyyyyyyyy..', '.ywwyyyyyyyyyyo.', '.ywyyyyyyyyyyyo.', '.yyyyykyykyyyyo.', '.yyyyyykkyyyyyo.', '..yyyyykkyyyyo..', '..yyyyykkyyyoo..', '...yyyykkyyoo...', '....yyykkyoo....', '.....gggggg.....', '.....kggggk.....', '.....gggggg.....', '......kkkk......'];
fs.writeFileSync(OUT + 'desk-bulb.svg', svg(16, 16, px(BULB, { y: '#ffff00', w: '#ffffff', o: '#c0a000', k: '#000', g: '#808080' }), ' shape-rendering="crispEdges"'));
const PC = ['..............................', '....gggggggggggggggggggggg....', '....gwwwwwwwwwwwwwwwwwwwsk....', '....gwccccccccccccccccccsk....', '....gwckkkkkkkkkkkkkkkkgsk....', '....gwcktttttttttttttttgsk....', '....gwcktwwttttttttttttgsk....', '....gwcktwtttttttttttttgsk....', '....gwcktttttttttttttttgsk....', '....gwcktttttttttttttttgsk....', '....gwcktttttttttttttttgsk....', '....gwcktttttttttttttttgsk....', '....gwcktttttttttttttttgsk....', '....gwcgggggggggggggggggsk....', '....gwccccccccccccccrrccsk....', '....gsssssssssssssssssssk.....', '.....kkkkkkkkkkkkkkkkkkk......', '..gggggggggggggggggggggggggg..', '..gwwwwwwwwwwwwwwwwwwwwwwwsk..', '..gwccccccccccckkkkkkkkkccsk..', '..gwcvvccccccccgggggggggccsk..', '..gwccccccccccccccccccccccsk..', '..gsssssssssssssssssssssssk...', '..kkkkkkkkkkkkkkkkkkkkkkkk....'];
const BIN = ['..........kkkkkkkkkk..........', '........kkwwggwwggwwkk........', '.......kwggwwggwwggwwgk.......', '.......kkwwggwwggwwggkk.......', '.......kwkkkkkkkkkkkkgk.......', '.......kwgwggwggwggwggk.......', '........kwgwggwggwgggk........', '........kwgbbwggwggwgk........', '........kwbbwbbggwgggk........', '........kwbwggbbwggwgk........', '........kwgwggwbbwgggk........', '........kwbbwgwgbbgwgk........', '.........kwbbggwbbggk.........', '.........kwgbbbbbwggk.........', '.........kwgwggwggwgk.........', '.........kwgwggwggwgk.........', '..........kwggwggwgk..........', '..........kkwwggwwkk..........', '............kkkkkk............'];
const DISK = ['..............................', '...kkkkkkkkkkkkkkkkkkkkkk.....', '...kbbwwwwwwwwwwwwwwwwbbbk....', '...kbbwwwwwwwwwwwwwwwwbkbk....', '...kbbwggggggggggggggwbbbk....', '...kbbwwwwwwwwwwwwwwwwbbbk....', '...kbbwggggggggggggggwbbbk....', '...kbbwwwwwwwwwwwwwwwwbbbk....', '...kbbwggggggggggwwwwwbbbk....', '...kbbwwwwwwwwwwwwwwwwbbbk....', '...kbbbbbbbbbbbbbbbbbbbbbk....', '...kbbbbbbbbbbbbbbbbbbbbbk....', '...kbbbbcccccccccccccbbbbk....', '...kbbbbcwwwwccccccccbbbbk....', '...kbbbbcwkkwccccccccbbbbk....', '...kbbbbcwkkwccccccccbbbbk....', '...kbbbbcwkkwccccccccbbbbk....', '...kkbbbcwwwwccccccccbbbbk....', '....kkkkkkkkkkkkkkkkkkkkkk....'];
const PAL = { g: '#808080', w: '#ffffff', c: '#c0c0c0', s: '#808080', k: '#000000', t: '#00a0a0', r: '#ff0000', v: '#00c000', b: '#0000a0' };
fs.writeFileSync(OUT + 'desk-icons.svg', svg(48, 196, `<g transform="translate(-1 0) scale(1.65)">${px(PC, PAL)}</g><g transform="translate(-1 76) scale(1.65)">${px(BIN, { ...PAL, b: '#0000ff' })}</g><g transform="translate(0 146) scale(1.65)">${px(DISK, PAL)}</g>`, ' shape-rendering="crispEdges"'));
const logo = (w) => svg(16, 16, `<path fill="#e4312b" d="M1 3.500l6-1v5H1z"/><path fill="#1ea34a" d="M8 2.300l7-1.300v6.500H8z"/><path fill="#1b5fd0" d="M1 8.500h6v5l-6-1z"/><path fill="#ffc400" d="M8 8.500h7V15l-7-1.300z"/>`); fs.writeFileSync(OUT + 'desk-logo.svg', logo());
/* ---- 2024: photographs broken into dots at 45 degrees, one bit deep */
const N = 384, H = 288;
for (const id of ['holdfast', 'horae', 'racimo', 'kalypt', 'fragua', 'longhand', 'rica-beef', 'hola-ola']) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', OUT + `w-${id}.webp`, '-vf', `scale=${N}:${H},format=gray,normalize=smoothing=0:strength=.85`, '-f', 'rawvideo', '-'], { maxBuffer: 1 << 26 }), g = r.stdout, out = Buffer.alloc(N * H), P = 8.2, q = Math.SQRT1_2;
  const lift = { fragua: 0.6, 'rica-beef': 0.46, kalypt: 0.5, holdfast: 0.44, horae: 0.8, longhand: 0.5, 'hola-ola': 0.8, racimo: 0.5 }[id];
  for (let y = 0; y < H; y++) for (let x = 0; x < N; x++) { const a = (x * q + y * q) / P * 6.2832, b = (x * q - y * q) / P * 6.2832, scr = 0.5 + 0.25 * (Math.cos(a) + Math.cos(b)), v = Math.pow(g[y * N + x] / 255, lift), k = Math.min(1, Math.max(0, (scr * 0.94 + 0.03 - v) * 5 + 0.5)); out[y * N + x] = k > 0.5 ? 255 : 0; }
  spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${N}x${H}`, '-i', '-', '-pix_fmt', 'monob', '-c:v', 'png', '-pred', 'none', '-compression_level', '100', OUT + `h-${id}.png`], { input: out }); clear(OUT + `h-${id}.png`);
}
console.log(''); (fs.readdirSync(OUT).map((f) => f + ' ' + (fs.statSync(OUT + f).size / 1024).toFixed(0)).join('  '));

fs.writeFileSync(OUT + 'desk-win.svg', "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 54 15\" width=\"65\" height=\"18\" shape-rendering=\"crispEdges\"><g transform=\"translate(0 0)\"><path fill=\"#000\" d=\"M0 0h17v15H0z\"/><path fill=\"#fff\" d=\"M0 0h16v14H0z\"/><path fill=\"#808080\" d=\"M1 1h15v13H1z\"/><path fill=\"#c0c0c0\" d=\"M1 1h14v12H1z\"/><path fill=\"#000\" d=\"M4 10h6v2H4z\"/></g><g transform=\"translate(17 0)\"><path fill=\"#000\" d=\"M0 0h17v15H0z\"/><path fill=\"#fff\" d=\"M0 0h16v14H0z\"/><path fill=\"#808080\" d=\"M1 1h15v13H1z\"/><path fill=\"#c0c0c0\" d=\"M1 1h14v12H1z\"/><path fill=\"#000\" d=\"M4 3h9v9H4zM5 5v6h7V5z\"/></g><g transform=\"translate(37 0)\"><path fill=\"#000\" d=\"M0 0h17v15H0z\"/><path fill=\"#fff\" d=\"M0 0h16v14H0z\"/><path fill=\"#808080\" d=\"M1 1h15v13H1z\"/><path fill=\"#c0c0c0\" d=\"M1 1h14v12H1z\"/><path fill=\"#000\" d=\"M4 3h2v1h1v1h2V4h1V3h2v1h-1v1h-1v1H9v2h1v1h1v1h1v1h-2v-1H9V9H7v1H6v1H4v-1h1V9h1V8h1V6H6V5H5V4H4z\"/></g></svg>");
})();

/* ---- the blueprint: grid, folds and how the letters are drawn */
await (async () => {
const g = (s, w, o) => `<path d="${s}" fill="none" stroke="#fff" stroke-width="${w}" stroke-opacity="${o}"/>`;
const grid = (W, H, a, b) => { let d = '', e = ''; for (let x = a; x < W; x += a) (x % b ? (d += `M${x} 0V${H}`) : (e += `M${x} 0V${H}`)); for (let y = a; y < H; y += a) (y % b ? (d += `M0 ${y}H${W}`) : (e += `M0 ${y}H${W}`)); return g(d, 0.7, 0.1) + g(e, 0.8, 0.2); };
const frame = (W, H, m) => { let t = ''; for (let i = 1; i < 8; i++) t += `M${W * i / 8} ${m - 7}V${m}M${W * i / 8} ${H - m}V${H - m + 7}`; for (let i = 1; i < 6; i++) t += `M${m - 7} ${H * i / 6}H${m}M${W - m} ${H * i / 6}H${W - m + 7}`; return g(`M${m} ${m}H${W - m}V${H - m}H${m}Z`, 1.7, 1) + g(`M${m - 7} ${m - 7}H${W - m + 7}V${H - m + 7}H${m - 7}Z`, 0.8, 0.7) + g(t, 0.8, 0.7); };
const creases = (W, H) => `<path fill="#fff" fill-opacity=".07" d="M${W / 3} 0h1.6v${H}h-1.6zM${W * 2 / 3} 0h1.6v${H}h-1.6zM0 ${H / 2}h${W}v1.6H0z"/>`;
/* how the three letters are built: four levels, two circles, an ellipse, the lean of the leg and the arm, and their widths */
const arrow = (x, y, dx, dy) => { const n = Math.hypot(dx, dy), u = dx / n, v = dy / n; return `M${x} ${y}l${(-u * 9 + v * 2.6).toFixed(1)} ${(-v * 9 - u * 2.6).toFixed(1)}M${x} ${y}l${(-u * 9 - v * 2.6).toFixed(1)} ${(-v * 9 + u * 2.6).toFixed(1)}`; };
const dim = (x0, y0, x1, y1) => `M${x0} ${y0}L${x1} ${y1}` + arrow(x1, y1, x1 - x0, y1 - y0) + arrow(x0, y0, x0 - x1, y0 - y1);
const LV = [98, 180, 348, 426], W3 = [[105, 288], [297, 446], [458, 631]];
const draft = `<g stroke-dasharray="14 4 2 4">${g(LV.map((y) => `M44 ${y}H694`).join(''), 0.9, 0.62)}${g('M194 74V268M352 226V368M92 175.500H296M286 298H424', 0.8, 0.55)}</g>` + g('M271.500 175.500a77.500 77.500 0 1 1-155 0a77.500 77.500 0 1 1 155 0M409 298a57 53 0 1 1-114 0a57 53 0 1 1 114 0M664 104L528 421M118 210L322 378', 0.9, 0.62)
  + g(W3.map(([a, b]) => `M${a} 90V58M${b} ${a < 200 ? 340 : 172}V58`).join('') + 'M694 180h-34M694 348h-34', 0.7, 0.4) + g(W3.map(([a, b]) => dim(a, 66, b, 66)).join('') + dim(60, 98, 60, 348) + dim(680, 180, 680, 348) + dim(680, 348, 680, 426), 0.9, 0.85) + g('M446 590L396 590L378 512', 0.9, 0.85) + '<circle cx="378" cy="512" r="3" fill="#fff"/>';
fs.writeFileSync(ROOT + '/assets/respray/plan.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 720" width="1080" height="720">${grid(1080, 720, 18, 90)}${creases(1080, 720)}${frame(1080, 720, 20)}</svg>`);

const wrap = (k, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 620" width="720" height="620">${body.replace(/stroke-width="([\d.]+)"/g, (m, w) => `stroke-width="${(w * k).toFixed(2)}"`)}</svg>`;
fs.writeFileSync(ROOT + '/assets/respray/plan-draft.svg', wrap(1, draft));
fs.writeFileSync(ROOT + '/assets/respray/plan-draft-s.svg', wrap(1.9, draft.replace(/<path d="M446 590[^>]*>/, '').replace(/<circle[^>]*>/, '')));
fs.writeFileSync(ROOT + '/assets/respray/plan-s.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 640" width="360" height="640">${grid(360, 640, 10, 50)}${creases(360, 640)}${frame(360, 640, 12)}</svg>`);
})();
