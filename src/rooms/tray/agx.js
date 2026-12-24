/*
 * The film curve Blender develops its pictures with (AgX, medium high contrast), once for the shader and once here,
 * and its inverse: the page's own colour goes back through it, so the table under the box is exactly the page.
 */
export const AGX = `
vec3 agx(vec3 c){
  c = mat3(.6274, .0691, .0164, .3293, .9195, .0880, .0433, .0113, .8956) * max(c, 0.);
  c = mat3(.856627153315983, .137318972929847, .11189821299995, .0951212405381588, .761241990602591, .0767994186031903, .0482516061458583, .101439036467562, .811302368396859) * c;
  c = (log2(max(c, 1e-10)) + 12.47393) / 16.5; c = clamp((c - .4) * 1.2 + .4, 0., 1.);
  vec3 a = c * c, b = a * a; c = 15.5 * b * a - 40.14 * b * c + 31.96 * b - 6.868 * a * c + .4298 * a + .1191 * c - .00232;
  c = mat3(1.1271005818144368, -.1413297634984383, -.14132976349843826, -.11060664309660323, 1.157823702216272, -.11060664309660294, -.016493938717834573, -.016493938717834257, 1.2519364065950405) * c;
  c = pow(max(c, 0.), vec3(2.2));
  c = mat3(1.6605, -.1246, -.0182, -.5876, 1.1329, -.1006, -.0728, -.0083, 1.1187) * c; c = clamp(c, 0., 1.);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
}`;

const M = (m, v) => [0, 1, 2].map((i) => m[i] * v[0] + m[3 + i] * v[1] + m[6 + i] * v[2]);
const A = [.6274, .0691, .0164, .3293, .9195, .0880, .0433, .0113, .8956], B = [.856627153315983, .137318972929847, .11189821299995, .0951212405381588, .761241990602591, .0767994186031903, .0482516061458583, .101439036467562, .811302368396859];
const C = [1.1271005818144368, -.1413297634984383, -.14132976349843826, -.11060664309660323, 1.157823702216272, -.11060664309660294, -.016493938717834573, -.016493938717834257, 1.2519364065950405], D = [1.6605, -.1246, -.0182, -.5876, 1.1329, -.1006, -.0728, -.0083, 1.1187];
export function agx(c) {
  let v = M(B, M(A, c)).map((x) => { x = (Math.log2(Math.max(x, 1e-10)) + 12.47393) / 16.5; x = Math.min(1, Math.max(0, (x - .4) * 1.2 + .4)); const a = x * x, b = a * a; return 15.5 * b * a - 40.14 * b * x + 31.96 * b - 6.868 * a * x + .4298 * a + .1191 * x - .00232; });
  v = M(D, M(C, v).map((x) => Math.max(x, 0) ** 2.2)); return v.map((x) => { x = Math.min(1, Math.max(0, x)); return x < .0031308 ? x * 12.92 : 1.055 * x ** (1 / 2.4) - .055; });
}
/** The light that develops to this colour (three numbers, 0 to 1). `from` is a guess, the last answer when things move. */
export function undo(want, from) {
  const x = (from || want.map((v) => Math.max(.002, v ** 2.2))).map((v) => Math.log(v));
  for (let k = 0; k < 16; k++) {
    const f = agx(x.map(Math.exp)), r = f.map((v, i) => want[i] - v); if (Math.max(...r.map(Math.abs)) < 4e-4) break;
    const J = [0, 1, 2].map((j) => { const y = x.slice(); y[j] += .02; const g = agx(y.map(Math.exp)); return g.map((v, i) => (v - f[i]) / .02); });   // columns
    const [a, b, c] = J, det = a[0] * (b[1] * c[2] - c[1] * b[2]) - b[0] * (a[1] * c[2] - c[1] * a[2]) + c[0] * (a[1] * b[2] - b[1] * a[2]) || 1e-9;
    const s = [(r[0] * (b[1] * c[2] - c[1] * b[2]) - b[0] * (r[1] * c[2] - c[1] * r[2]) + c[0] * (r[1] * b[2] - b[1] * r[2])) / det, (a[0] * (r[1] * c[2] - c[1] * r[2]) - r[0] * (a[1] * c[2] - c[1] * a[2]) + c[0] * (a[1] * r[2] - r[1] * a[2])) / det, (a[0] * (b[1] * r[2] - r[1] * b[2]) - b[0] * (a[1] * r[2] - r[1] * a[2]) + r[0] * (a[1] * b[2] - b[1] * a[2])) / det];
    for (let i = 0; i < 3; i++) x[i] += Math.max(-.8, Math.min(.8, s[i]));
  }
  return x.map(Math.exp);
}
