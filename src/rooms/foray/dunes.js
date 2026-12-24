/*
 * Place 2, orange. Dunes with a low sun. The net that draws them is woven so that one thread runs exactly along the crest of
 * every ridge, which keeps the edges sharp as a knife. Where the sun reaches was worked out once and is stored per corner.
 */
import { THREE } from '../../engine/three.js';
import { u, V3, mat, mesh, grid, sky, rest } from './kit.js';
import { half } from './noise.js';
import { HAND } from './hand.js';
import { net, crestX, crestH, STRIPS, CELLS, ACROSS, ROWS, D0 } from './land.js';

/* the sun of the canyon mouth, the dunes and the sunflowers */
export const SUN = V3(0.40, 0.145, -0.905).normalize();
/* colours of the open air. They glide from orange to gold on the way to the flowers. */
export const AIR = { uSun: u(SUN), uGold: u(0) };
export const AIRL = `
uniform vec3 uSun; uniform float uGold;
vec3 air(vec3 d){
  float s = max(dot(d, uSun), 0.), y = max(d.y, 0.), h = exp(-y * 5.2);
  vec3 top = mix(vec3(.215, .058, .012), vec3(.46, .27, .046), uGold), low = mix(vec3(.80, .265, .055), vec3(1.02, .61, .105), uGold), c = mix(top, low, h);
  c += mix(vec3(1.0, .40, .090), vec3(1.05, .64, .13), uGold) * (pow(s, 5.) * .55 + pow(s, 26.) * .80) * (.45 + .55 * h);
  return c + vec3(1., .70, .34) * pow(s, 420.) * 2.2; }
/* haze between the eye and a point: thick near the ground */
vec3 haze(vec3 c, vec3 p, float k){ vec3 w = p - uEye; float d = length(w); vec3 dir = w / d; float a = .115, y0 = max(uEye.y - 1., 0.), dy = w.y; float q = exp(-a * y0) * (abs(dy) > .01 ? (1. - exp(-a * dy)) / (a * dy) : 1.); float f = 1. - exp(-d * .0118 * k * q); vec3 A = air(normalize(vec3(dir.x, max(dir.y, .0) + .012, dir.z))); return mix(c, A, sat(f)); }`;

export async function buildDunes(pack) {
  const p = await net(rest), n = new Float32Array(p.length), at = (j, i) => (j * ACROSS + i) * 3, ix = new Uint32Array(STRIPS * CELLS * ROWS * 6), W = CELLS + 1; let k = 0;
  for (let j = 0; j <= ROWS; j++) for (let s = 0; s < STRIPS; s++) for (let i = 0; i <= CELLS; i++) {
    if (!s && !i) await rest();
    const o = at(j, s * W + i), a = at(j, s * W + Math.min(CELLS, i + 1)), b = at(j, s * W + Math.max(0, i - 1)), c = at(Math.min(ROWS, j + 1), s * W + i), e = at(Math.max(0, j - 1), s * W + i);
    const ux = p[a] - p[b], uy = p[a + 1] - p[b + 1], uz = p[a + 2] - p[b + 2], vx = p[c] - p[e], vy = p[c + 1] - p[e + 1], vz = p[c + 2] - p[e + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1; n[o] = x / l; n[o + 1] = y / l; n[o + 2] = z / l;
    if (j < ROWS && i < CELLS) { const q = j * ACROSS + s * W + i, t = q + ACROSS; ix[k++] = q; ix[k++] = q + 1; ix[k++] = t; ix[k++] = q + 1; ix[k++] = t + 1; ix[k++] = t; }
  }
  await rest();
  /* even posts lie in smooth sand: both sides share one slope */
  for (let j = 0; j <= ROWS; j++) for (let s = 1; s < STRIPS; s += 2) { const a = at(j, s * W + CELLS), b = s + 1 < STRIPS ? at(j, (s + 1) * W) : a; for (let i = 0; i < 3; i++) n[a + i] = n[b + i] = (n[a + i] + n[b + i]) / 2; }
  const N0 = p.length / 3, two = new Uint8Array(N0 * 2); for (let i = 0; i < N0; i++) { two[i * 2] = pack.shade.data[i]; two[i * 2 + 1] = pack.shade.data[N0 + i]; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('shade', new THREE.BufferAttribute(two, 2, true)); g.setIndex(new THREE.BufferAttribute(ix, 1));

  const sand = mat('dunes', `in vec3 position, normal; in vec2 shade; out vec3 vP, vN; out vec2 vS; void main(){ vP = position; vP.y -= .22 * ss(49., 44., -vP.z); /* starts beneath the canyon floor and comes up where that ends */ vN = normal; vS = shade; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`,
    `in vec3 vP, vN; in vec2 vS; ${AIRL}${HAND}
    void main(){
      vec3 n = normalize(vN), w = vP - uEye; float dist = length(w); vec3 V = -w / dist; float d = -vP.z; vec2 q = vec2(vP.x, d);
      /* wind ripples: two sizes, each fades out before it could shimmer */
      vec2 st = stirAt(vec4(gl_FragCoord.xy / uRes * 2. - 1., 0., 1.)).xy; q += st * .35;
      float wob = tn(q * .55).x * 1.5 + tn(q * .16).y * 3., steep = 1. - ss(.35, .55, length(n.xz));
      float p1 = q.x * 5.2 + q.y * 14.5 + wob * 2.2, p2 = q.x * .9 + q.y * 2.1 + wob * 1.2; float f1 = 1. - ss(.5, 2.4, fwidth(p1)), f2 = 1. - ss(.5, 2.4, fwidth(p2));
      vec4 gr = tn(q * 26.), g2 = tn(q * 60.);
      float soil = ss(207., 219., d - .0032 * q.x * q.x - 3. * sin(q.x * .06 + .6) + gr.x * 3. + tn(q * .3).y * 5.); 
      float nf = 1. / (1. + dist * .09); f1 *= 1. - .92 * soil; vec3 fu = vec3(0.); if (uTouch > 0.) { fu = furrow(vP.xz); f1 *= 1. - .9 * fu.z; f2 *= 1. - .6 * fu.z; } vec3 bump = vec3(.34, 0., -.94) * (cos(p1 + .6 * sin(p1)) * .17 * f1 + cos(p2) * .055 * f2) * steep; bump += vec3(gr.x, 0., gr.y) * .13 * nf;
      vec4 clod = vec4(0.); if (soil > .01) { clod = tn(q * vec2(3.3, 2.6)) + .75 * tn(q * 8.3 + 5.); bump += vec3(clod.x, 0., clod.y) * .55 * soil * (.35 + .65 * nf); }
      bump -= vec3(fu.x, 0., fu.y) * .60; vec3 nn = normalize(n + bump);
      float nl = max(dot(nn, uSun), 0.), lit = vS.x * ss(-.02, .10, dot(n, uSun));
      vec3 sunC = mix(vec3(3.9, 1.72, .60), vec3(3.8, 2.3, .80), uGold);
      vec3 alb = vec3(.80, .40, .165) * (1. + .10 * tn(q * .05).a + .13 * g2.x * nf + .05 * sin(p1) * f1);
      alb = mix(alb, vec3(.15, .092, .034) * (1. + .35 * gr.y * nf + .55 * clod.x), soil);
      /* petals that have fallen between the rows */
      if (soil > .5 && dist < 30.) { vec2 g = q * 4.6, id = floor(g), h = h22(id); if (h.x > .86) { vec2 z = rot(h.y * 6.28) * (fract(g) - .5 - (h22(id + 7.) - .5) * .36); float m = (1. - ss(.75, 1., length(z / vec2(.31, .115 * (1. - .5 * z.x))))) * ss(30., 14., dist); alb = mix(alb, vec3(.95, .50, .030) * (.7 + .5 * h.y), m); nn = normalize(mix(nn, vec3(h.y - .5, 1.6, z.y * 3.), m)); } }
      vec3 L = sunC * nl * 1.9 * lit;
      L += mix(vec3(.60, .175, .052), vec3(.62, .30, .06), uGold) * (.55 + .45 * nn.y) * vS.y; L += vec3(.95, .30, .075) * vS.y * sat(.35 - .65 * nn.x) * .34;
      /* low sun falls along the lanes between the rows */
      if (soil > .01) { float lane = (fract(q.x / 1.42 + .5) - .5) * 1.42 + .10 * tn(vec2(q.y * .4, floor(q.x / 1.42 + .5))).x, spot = ss(-.25, .45, tn(q * vec2(1.6, .55)).x + .45 * tn(q * vec2(4., 1.7)).y); L += vec3(5.2, 2.9, .72) * soil * exp(-lane * lane * 9.) * (.25 + .75 * spot); }
      /* sand grains throw light forward, towards somebody who looks at the sun */
      float fw = pow(max(dot(-V, uSun), 0.), 7.), gz = 1. - sat(dot(nn, V)); vec3 c = alb * L; c += sunC * lit * fw * pow(gz, 3.) * .55;
      if (dist < 14.) { float id = h12(floor(q * 170.)); c += sunC * step(.9965, id) * nf * lit * pow(sat(.5 + .5 * sin(uT * 2. + id * 4000. + dot(V, vec3(50.)))), 12.) * 1.6; }
      /* sand running over the ground in thin snakes */
      vec2 wind = vec2(q.x + uT * 2.6, q.y * 2.4 + tn(q * .12).x * 3.); float sn = ss(.16, .62, tn(wind * vec2(.42, 1.)).x + .55 * tn(wind * vec2(1.1, 2.6) + 4.).y) * ss(.1, .5, tn(q * .045 + uT * .03).y + .3); vec3 A = air(normalize(vec3(w.x, .02, w.z)));
      c = mix(c, A * .85 + sunC * .05, sn * .34 * steep * (1. - ss(60., 130., dist)));
      c += vec3(1., .9, .8) * threadLight(vP, nn) * alb * .05;
      o = vec4(haze(c, vP, 1. + 1.5 * soil), 1.); }`, { uniforms: AIR, side: THREE.DoubleSide });
  const group = new THREE.Group(); group.add(mesh(g, sand, 0));

  await rest();
  /* sand smoking off the crests: a veil that starts on the edge and is torn away by the wind */
  const N = 512, tab = new Uint16Array(N * 4); for (let i = 0; i < N; i++) { const d = D0 + (200 - D0) * i / (N - 1); const j = (q) => half(q); tab[i * 4] = j(crestX(2, d)); tab[i * 4 + 1] = j(crestH(2, d)); tab[i * 4 + 2] = j(crestX(1, d)); tab[i * 4 + 3] = j(crestH(1, d)); }
  const tab3 = new Uint16Array(N * 4); for (let i = 0; i < N; i++) { const d = D0 + (200 - D0) * i / (N - 1); tab3[i * 4] = half(crestX(3, d)); tab3[i * 4 + 1] = half(crestH(3, d)); }
  const tx = (a) => { const t = new THREE.DataTexture(a, N, 1, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }, T1 = tx(tab), T3 = tx(tab3);
  const VV = `in vec3 position; out vec3 vP; out vec2 vU; out float vK; uniform sampler2D uTab; uniform vec4 uWhich; uniform vec3 uK;
    void main(){ float from = max(-uEye.z - 1.5, ${(D0 + 12).toFixed(1)}), d = min(from + 3. * (exp(position.x * 3.9) - 1.), 197.), t = position.y; vec4 q = textureLod(uTab, vec2((d - ${D0.toFixed(1)}) / ${(200 - D0).toFixed(1)}, .5), 0.); vec2 c = uWhich.x > .5 ? q.zw : q.xy; float a = t * uK.x; vU = vec2(d, a);
      vec2 st = stirAt(projectionMatrix * viewMatrix * vec4(c.x, c.y, -d, 1.)).xy;
      vP = vec3(c.x - a, c.y - .08 + uK.y * (sin(t * 1.6) + .35 * sin(d * .5 + uT * 1.4) * t), -d + a * .25) + vec3(st.x * t * 2., st.y * t * 2., 0.); vK = ss(50., 74., d) * (1. - ss(188., 197., d)); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
  const VF = `in vec3 vP; in vec2 vU; in float vK; uniform vec3 uK; ${AIRL}
    void main(){ float a = vU.y, d = vU.x; float run = a - uT * 6.5; float n = tn(vec2(run * .34, d * .85 + a * .10)).x + .6 * tn(vec2(run * .9, d * 2.4 + 5.)).y + .35 * tn(vec2(run * 1.9, d * 6. + 8.)).x; float gust = .35 + .9 * ss(-.25, .45, tn(vec2(d * .055 - uT * .10, 3.)).y + .4 * tn(vec2(d * .21, uT * .22)).x);
      float body = exp(-a * 3.4 / uK.x) * ss(-.42, .62, n + .35 - a * .035); float al = body * gust * vK * uK.z; vec3 w = vP - uEye; float dist = length(w); al *= ss(.4, 5., dist); vec3 dir = w / dist; vec3 c = air(normalize(vec3(dir.x, .03, dir.z))) * 1.25 + vec3(1., .55, .22) * (.16 + 1.5 * pow(max(dot(dir, uSun), 0.), 9.)); al = sat(al); o = vec4(c * al, al); }`;
  [[T1, 0, 9, 1.5, .85], [T1, 1, 22, 4.2, .7], [T3, 0, 22, 4, .7]].forEach(([t, w, len, tall, a], i) => group.add(mesh(grid(260, 14), mat('sand smoke', VV, VF, { uniforms: { ...AIR, uTab: u(t), uWhich: u(new THREE.Vector4(w)), uK: u(V3(len, tall, a)) }, blend: 'over', side: THREE.DoubleSide }), 20 + i)));

  const back = sky('open sky', `${AIRL}
    void main(){ vec3 d = normalize(vDir); vec3 c = air(d); float sd = dot(d, uSun);
      { vec3 a = mat3(viewMatrix) * d, b = mat3(viewMatrix) * uSun; if (a.z < -.05 && b.z < -.05) { float q = length(a.xy / a.z - b.xy / b.z) * pow(-b.z, 1.5), was = max(sd, 0.); sd = 1. - q * q * .5; c += vec3(1., .70, .34) * 2.2 * (pow(max(sd, 0.), 420.) - pow(was, 420.)); } }      // a wide lens would pull the sun into an egg
      c += vec3(1., .78, .46) * (smoothstep(mix(.99940, .99958, uGold), mix(.99972, .99990, uGold), sd) * 8. + pow(max(sd, 0.), 1400.) * 1.6 * uGold);
      /* far ridges, one behind the other */
      float a = atan(d.x, -d.z), e = d.y; vec3 hz = air(normalize(vec3(d.x, .02, d.z)));
      for (int i = 0; i < 4; i++) { float f = float(i); float h = .012 + .010 * (3. - f) + (.024 - f * .004) * (tnl(vec2(a * (3.1 + f * 1.7) + f * 7.7, f * 3.1 + 1.), 0.).x + .35 * abs(tnl(vec2(a * (9. + f * 4.), f * 5.), 0.).y)) - uEye.y * .0006; float m = ss(-.0012, .0012, h - e); vec3 r = mix(vec3(.30, .095, .026), hz, .44 + .14 * f); r = mix(r, hz, ss(.0, -.03, e - h * .2)); c = mix(c, r, m * .8); }
      /* thin high cloud, dragged by the wind */
      vec2 q = d.xz / (d.y + .16); float cl = tn(q * vec2(1.1, 3.4) + vec2(uT * .02, 0.)).a + .45 * tn(q * vec2(3., 9.) + 3.).x; c += (c * .9 + vec3(.05, .02, .005)) * ss(.02, .55, cl) * .42 * ss(.03, .22, d.y);
      o = vec4(c, 1.); }`, AIR);
  return { group, sky: back };
}
