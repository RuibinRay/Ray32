/**
 * RAY[32]: the four photographed ninjas, measured. Where the eyes are, where the lids run, and which part of the picture
 * the room gets to see, so that all four heads are equally large.
 *
 * The lids were traced by hand on an eightfold enlargement of exactly these four portraits (job = the portrait they
 * belong to). After a re-roll the numbers are wrong: optimize.mjs notices and then leaves the eyes out, and the ninja
 * simply looks straight ahead until somebody has traced the new one.
 *
 *   window   what is shown, in pixels of the 2688 x 1520 portrait: middle x, top y, height. Above the picture there is wall
 *   head     box that holds head and shoulders, to lay the X-ray on the outline
 *   eyes     at = corner of the enlargement; top, low = edges of the lids in it, from left to right, 8 to a pixel;
 *            iris = middle x, middle y, radius (for the cat: of the pupil, the iris fills the whole eye)
 */
const eye = (at, iris, top, low) => ({ at, iris, top, low });
export const CAST = {
  one: { job: '789e6010-64e1-462e-9378-00374dbf2528', window: [1354, -114, 1634], head: [.2, .02, .8, .98], eyes: [
    eye([1090, 625], [853, 340, 231], [[395, 406], [440, 388], [480, 372], [560, 335], [620, 312], [700, 296], [800, 287], [870, 285], [950, 291], [1040, 312], [1090, 342], [1150, 384], [1200, 420], [1240, 447], [1290, 487], [1335, 532]], [[395, 406], [450, 440], [520, 490], [600, 530], [680, 553], [760, 565], [850, 568], [950, 561], [1030, 548], [1100, 538], [1180, 531], [1250, 537], [1335, 532]]),
    eye([1405, 625], [860, 318, 230], [[400, 505], [445, 478], [500, 437], [560, 383], [620, 342], [680, 313], [760, 295], [850, 287], [950, 290], [1040, 307], [1090, 327], [1150, 355], [1220, 388], [1280, 408], [1325, 418]], [[400, 505], [480, 512], [560, 517], [640, 527], [700, 541], [800, 548], [880, 549], [960, 543], [1040, 518], [1120, 488], [1200, 458], [1280, 428], [1325, 418]])] },
  two: { job: '033bab71-92ac-4e9f-9293-79c4f90a3dde', window: [1335, 322, 1013], head: [.3, .24, .7, .98], eyes: [
    eye([1125, 725], [801, 425, 161], [[548, 476], [600, 447], [640, 408], [700, 370], [760, 354], [820, 351], [900, 361], [960, 384], [1000, 410], [1040, 440], [1080, 452], [1110, 457]], [[548, 476], [600, 483], [640, 486], [700, 487], [800, 483], [900, 469], [960, 461], [1000, 458], [1040, 457], [1110, 457]]),
    eye([1345, 720], [805, 425, 160], [[535, 470], [580, 436], [640, 400], [700, 374], [760, 360], [820, 358], [900, 375], [960, 400], [1000, 427], [1040, 457], [1085, 479]], [[535, 470], [580, 470], [640, 476], [700, 485], [800, 494], [860, 495], [960, 488], [1040, 482], [1085, 479]])] },
  three: { job: 'f9a3493d-3cc9-4d9a-9073-25d705bd05dc', window: [1336, 331, 1126], head: [.3, .24, .7, .98], eyes: [
    eye([1120, 730], [765, 400, 185], [[480, 448], [540, 416], [590, 385], [640, 357], [700, 337], [760, 328], [820, 328], [880, 341], [940, 370], [990, 405], [1040, 438], [1085, 458]], [[480, 448], [540, 459], [590, 469], [640, 476], [700, 481], [800, 482], [900, 476], [950, 471], [1000, 466], [1040, 462], [1085, 458]]),
    eye([1355, 728], [812, 403, 178], [[495, 477], [540, 455], [590, 420], [640, 386], [700, 357], [760, 341], [820, 336], [880, 346], [940, 370], [990, 398], [1040, 423], [1095, 443]], [[495, 477], [540, 475], [590, 476], [640, 482], [700, 491], [800, 496], [900, 495], [990, 478], [1040, 461], [1095, 443]])] },
  four: { job: 'cd870648-005e-4b88-9706-9ab2f768bc48', window: [1346, 317, 1126], head: [.3, .24, .7, .98], eyes: [
    eye([1125, 745], [590, 330, 110], [[140, 235], [165, 185], [200, 165], [250, 155], [330, 153], [410, 163], [500, 181], [600, 208], [700, 236], [800, 269], [900, 314], [980, 364], [1040, 408], [1085, 432], [1100, 458]], [[140, 235], [165, 300], [200, 360], [250, 412], [300, 450], [400, 507], [500, 543], [600, 561], [700, 567], [800, 562], [900, 543], [980, 523], [1040, 521], [1085, 498], [1100, 458]]),
    eye([1405, 745], [700, 305, 110], [[225, 455], [240, 412], [290, 378], [350, 338], [430, 288], [520, 238], [620, 203], [720, 173], [820, 148], [920, 136], [1000, 134], [1080, 143], [1125, 165], [1150, 230]], [[225, 455], [240, 492], [290, 520], [350, 520], [430, 540], [520, 554], [620, 557], [720, 550], [820, 529], [920, 492], [1000, 446], [1080, 378], [1125, 315], [1150, 230]])] },
};

/** A smooth line through points that never overshoots them (Fritsch and Carlson). */
function line(p) {
  const n = p.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0])); m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) { const a = p[i][0] - p[i - 1][0], b = p[i + 1][0] - p[i][0]; m[i] = d[i - 1] * d[i] <= 0 ? 0 : 3 * (a + b) / ((2 * b + a) / d[i - 1] + (b + 2 * a) / d[i]); }
  return (x) => { let i = 0; while (i < n - 2 && x > p[i + 1][0]) i++; const h = p[i + 1][0] - p[i][0], t = Math.min(1, Math.max(0, (x - p[i][0]) / h)), u = t * t, w = u * t; return (2 * w - 3 * u + 1) * p[i][1] + (w - 2 * u + t) * h * m[i] + (3 * u - 2 * w) * p[i + 1][1] + (w - u) * h * m[i + 1]; };
}

/**
 * The eyes in fractions of the finished wide picture (x to the right, y down), as the room wants them:
 * x = [left corner, right corner], iris = [x, y, radius in picture heights], top and low = the lids at STEPS even steps.
 */
export const STEPS = 25;
export function eyes(id) {
  const { window: [mx, y0, h], eyes: E } = CAST[id], w = h * 16 / 9, X = (at, v) => ((at[0] + v / 8) - (mx - w / 2)) / w, Y = (at, v) => (at[1] + v / 8 - y0) / h, r = (v) => +v.toFixed(5);
  return E.map(({ at, iris, top, low }) => { const a = top[0][0], b = top[top.length - 1][0], T = line(top), L = line(low), s = Array.from({ length: STEPS }, (_, i) => a + (b - a) * i / (STEPS - 1)); return { x: [r(X(at, a)), r(X(at, b))], iris: [r(X(at, iris[0])), r(Y(at, iris[1])), r(iris[2] / 8 / h)], top: s.map((v) => r(Y(at, T(v)))), low: s.map((v) => r(Y(at, L(v)))) }; });
}
