/*
 * The lettering. Every letter is one solid block, like a piece of cut glass: no counters, only thin slits.
 * The A is a prism. One list of outlines feeds the page (SVG), the shaders (distance fields) and the 3D (extrusions).
 * Units: cap height 100, y down. Every outline is a single closed path unless noted.
 */
export const GLYPHS = {
  R: { w: 80, d: 'M0 0H51A30 30 0 0 1 64 57L79.900 85.400L72 100H47L36 78V100H0Z' },
  A: { w: 108, d: 'M54 0L108 100H0Z' },
  Y: { w: 100, d: 'M0 0H38L50 25L62 0H100L69 60V100H54Z' },
  B: { w: 80, d: 'M0 0H50A25.5 25.5 0 0 1 65 46A28 28 0 0 1 52 100H0Z' },
  C: { w: 96, d: 'M50 0A50 50 0 1 0 96 69.6L50 53.5V46.500L96 30.4A50 50 0 0 0 50 0Z' },
  D: { w: 90, d: 'M0 0H40A50 50 0 0 1 40 100H0Z' },
  E: { w: 74, d: 'M0 0H74V30H37V36.500H68V63.500H37V70H74V100H0Z' },
  F: { w: 72, d: 'M0 0H72V30H37V38H66V66H37V100H0Z' },
  G: { w: 98, d: 'M50 0A50 50 0 1 0 50 100H98V50H50V43.500H96A50 50 0 0 0 50 0Z' },
  H: { w: 92, d: 'M0 0H42.500V38H49.500V0H92V100H49.500V62H42.500V100H0Z' },
  I: { w: 36, d: 'M0 0H36V100H0Z' },
  J: { w: 70, d: 'M34 0H70V62A35 38 0 0 1 0 62H34Z' },
  K: { w: 92, d: 'M0 0H36V38L54 0H92L68 48L92 100H54L36 60V100H0Z' },
  L: { w: 70, d: 'M0 0H36V68H70V100H0Z' },
  M: { w: 116, d: 'M0 0H38L58 40L78 0H116V100H80V52L58 92L36 52V100H0Z' },
  N: { w: 94, d: 'M0 0H38L58 46V0H94V100H56L36 54V100H0Z' },
  O: { w: 100, d: 'M50 0A50 50 0 1 1 50 100A50 50 0 1 1 50 0Z' },
  P: { w: 80, d: 'M0 0H48A32 32 0 0 1 48 64H36V100H0Z' },
  S: { w: 80, d: 'M34 0H80V30H40V36.500H52A31.800 31.800 0 0 1 52 100H0V70H40V63.500H32A31.800 31.800 0 0 1 34 0Z' },
  T: { w: 86, d: 'M0 0H86V34H61V100H25V34H0Z' },
  U: { w: 92, d: 'M0 0H42.500V56H49.500V0H92V54A46 46 0 0 1 0 54Z' },
  V: { w: 104, d: 'M0 0H40L52 40L64 0H104L70 100H34Z' },
  W: { w: 140, d: 'M0 0H38L46 44L56 0H84L94 44L102 0H140L114 100H78L70 62L62 100H26Z' },
  X: { w: 100, d: 'M0 0H38L50 25L62 0H100L74 50L100 100H62L50 75L38 100H0L26 50Z' },
  Z: { w: 82, d: 'M0 0H82V32L46 68H82V100H0V68L36 32H0Z' },
  2: { w: 78, d: 'M0 0H46A32 32 0 0 1 78 32V36L48 66V70H78V100H0V68L36 37V31H0Z' },
  3: { w: 78, d: 'M0 0H48A25.500 25.500 0 0 1 64 46A28 28 0 0 1 50 100H0V70H38V63.500H12V36.500H38V30H0Z' },
  0: { w: 80, d: 'M40 0A40 50 0 1 1 40 100A40 50 0 1 1 40 0Z' },
  1: { w: 50, d: 'M14 0H50V100H14V36H0V12Z' },
  4: { w: 86, d: 'M28 0H72V50H86V80H72V100H36V80H0V50Z' },
  5: { w: 78, d: 'M0 0H74V30H36V36.500H46A31.800 31.800 0 0 1 46 100H0V70H38V63.500H0Z' },
  6: { w: 80, d: 'M36 0H76L58 30A36 36 0 1 1 6 50Z' },
  7: { w: 80, d: 'M0 0H80V30L52 100H14L38 36V34H0Z' },
  8: { w: 78, d: 'M39 0A27 27 0 0 1 60 44A31 31 0 1 1 18 44A27 27 0 0 1 39 0Z' },
  9: { w: 80, d: 'M44 100H4L22 70A36 36 0 1 1 74 50Z' },
  '-': { w: 40, d: 'M0 38H40V62H0Z' },
  ' ': { w: 40, d: '' },
  '[': { w: 34, d: 'M0 0H34V16H18V84H34V100H0Z' },
  ']': { w: 34, d: 'M0 0H34V100H0V84H16V16H0Z' },
};

/* spaces between letters, tightened where two shapes leave a hole */
const GAP = 7;
const KERN = {
  RA: -8, AY: -53, YA: -34, TA: -26, AT: -26, FA: -20, PA: -26, AR: -4, OA: -10, AS: -4, SA: -4, LA: 0, CA: -6, RT: -6, 'LE': 0,
  AC: -8, DA: -8, RC: -4, 'Y ': 0, 'AU': 0, GA: -4, 'LI': 0, 'YO': -10, 'YT': -4, 'YL': 0, 'YM': 0, 'YG': -10, 'YC': -10, 'YF': 0, 'RO': -4, 'MA': -8, 'AM': -6,
  'HA': -4, 'EA': -2, 'UA': -4, 'AI': 0, 'IA': 0, 'XR': 0, 'NA': -6, 'AN': -6, 'AL': 0, 'AP': 0, 'AD': 0, 'AB': 0, 'AG': -8, 'AO': -10, 'AE': 0, 'AF': 0, 'BA': -8, 'VA': -34, 'AV': -34, 'WA': -20, 'AW': -20,
};

/** Lay out a word. Returns { width, items: [{ ch, x, d, w }] } in the same units. */
export function layout(word, gap = GAP) {
  let x = 0;
  const items = [];
  const s = word.toUpperCase();
  for (let i = 0; i < s.length; i++) {
    const g = GLYPHS[s[i]] || GLYPHS[' '];
    if (i) x += gap + (KERN[s[i - 1] + s[i]] || 0);
    items.push({ ch: s[i], x, d: g.d, w: g.w });
    x += g.w;
  }
  return { width: x, items };
}

/** Where RAY sits inside a word: [start index, x of R, x after Y]. */
export function findRay(word, gap = GAP) {
  const i = word.toUpperCase().indexOf('RAY');
  if (i < 0) return null;
  const { items } = layout(word, gap);
  return { index: i, x0: items[i].x, x1: items[i + 2].x + items[i + 2].w };
}

/** Inline SVG for a word. RAY keeps its own class so it can be coloured or lit on its own. */
export function wordSVG(word, { cls = '', title = word } = {}) {
  const { width, items } = layout(word);
  const r = word.toUpperCase().indexOf('RAY');
  const parts = items.filter((g) => g.d).map((g) => {
    const i = items.indexOf(g);
    const inRay = r >= 0 && i >= r && i < r + 3;
    return `<path${inRay ? ' class="ray"' : ''} transform="translate(${+g.x.toFixed(2)})" d="${g.d}"/>`;
  }).join('');
  return `<svg class="word ${cls}" viewBox="0 0 ${+width.toFixed(1)} 100" role="img" aria-label="${title}">${parts}</svg>`;
}

/** Path2D per letter, for canvas work. */
export function wordPaths(word) {
  const l = layout(word);
  return { width: l.width, items: l.items.map((g) => ({ ...g, path: new Path2D(g.d) })) };
}
