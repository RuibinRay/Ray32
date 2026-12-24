/*
 * Place 3, yellow. Rows of tall sunflowers with the sun behind them, so the petals glow. The nearest three hundred are
 * complete flowers; the thousands behind them are portraits of the same flower, taken once when the page opens.
 */
import { THREE } from '../../engine/three.js';
import { TAU, lerp, rng } from '../../engine/math.js';
import { G, u, V2, V3, V4, mat, mesh, copies, grid, Shape, drawn, target, rest } from './kit.js';
import { AIR, AIRL } from './dunes.js';
import { fieldY, brinkAt, woodD } from './land.js';
import { pathX } from './path.js';

const GOLD = Math.PI * (3 - Math.sqrt(5));
/* the seeds of the head: every one turns 137.5 degrees from the last */
const seeds = () => drawn(512, 512, (x, w) => {
  x.fillStyle = '#241004'; x.fillRect(0, 0, w, w); const c = w / 2;
  for (let i = 0; i < 1050; i++) { const f = i / 1050, r = Math.sqrt(f) * c * 0.985, a = i * GOLD, px = c + Math.cos(a) * r, py = c + Math.sin(a) * r, s = 3.6 + f * 4.6; const q = f < 0.16 ? [92, 108, 30] : f < 0.52 ? [58, 28, 10] : f < 0.8 ? [122, 58, 12] : [216, 132, 22];
    const g = x.createRadialGradient(px - s * 0.3, py - s * 0.35, 0, px, py, s); g.addColorStop(0, `rgb(${q.map((v) => Math.min(255, v * 1.7)).join()})`); g.addColorStop(0.55, `rgb(${q.join()})`); g.addColorStop(1, `rgba(${q.map((v) => v * 0.25 | 0).join()},.0)`); x.fillStyle = g; x.beginPath(); x.arc(px, py, s, 0, TAU); x.fill(); }
}, { srgb: false });

function flower() {
  const s = new Shape(), R = rng(7), stem = [[0, 0, 0], [0.015, 0.5, 0.01], [-0.01, 1, 0], [0.01, 1.5, -0.03], [0, 1.86, -0.03], [0, 2.04, 0.01], [0, 2.13, 0.09]];
  s.tube(stem, (t) => 0.021 - t * 0.008, 6, 0);
  /* leaves climb the stem in a spiral */
  for (let i = 0; i < 9; i++) {
    const y = 0.42 + i * 0.165, a = i * GOLD * 1.02 + 0.5, L = lerp(0.5, 0.26, i / 8) * (0.9 + R() * 0.2), W = L * 0.40, up = lerp(0.1, 0.5, i / 8), c = Math.cos(a), q = Math.sin(a), droop = 0.55 + R() * 0.35, tw = (R() - 0.5) * 0.7;
    s.skin((e, t) => { const w = t < 0.22 ? 0.012 : W * Math.pow(Math.sin(Math.PI * Math.pow((t - 0.2) / 0.8, 0.62)), 0.85) + 0.002, x = (e * 2 - 1) * w, o = t * L * 1.25, h = y + up * o - droop * o * o * 1.5 - Math.abs(e * 2 - 1) * w * 0.32 + x * tw * t + 0.012 * Math.sin(t * 17 + e * 5) * t; return [c * o - q * x, h, q * o + c * x]; }, 4, 7, 1);
  }
  /* head: looks along a, a little downwards */
  const C = [0, 2.15, 0.13], ax = V3(0, -0.20, 0.98).normalize(), ux = V3(1, 0, 0), vx = V3().crossVectors(ax, ux), P = (r, a, z) => { const c = Math.cos(a) * r, q = Math.sin(a) * r; return [C[0] + ux.x * c + vx.x * q + ax.x * z, C[1] + ux.y * c + vx.y * q + ax.y * z, C[2] + ux.z * c + vx.z * q + ax.z * z]; };
  s.skin((e, t) => P(t * 0.152, e * TAU, 0.034 * Math.cos(t * 1.45) - 0.012 * Math.exp(-t * t * 30)), 22, 5, 3, true);
  for (let layer = 0; layer < 2; layer++) for (let i = 0; i < 19; i++) {
    const a = (i + layer * 0.5) / 19 * TAU + (R() - 0.5) * 0.12, L = (layer ? 0.178 : 0.205) * (0.86 + R() * 0.26), W = 0.040 * (0.85 + R() * 0.3), bend = (R() - 0.45) * 0.10 + (layer ? 0.035 : -0.02), tw = (R() - 0.5) * 0.9, side = (R() - 0.5) * 0.05;
    s.skin((e, t) => { const w = W * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(t, 0.72) * 0.93 + 0.07)), 0.75), x = (e * 2 - 1) * w, r = 0.138 + t * L, z = -0.008 - layer * -0.008 + bend * t * t * 1.6 - (e * 2 - 1) ** 2 * 0.010 + x * tw * t; return P(Math.hypot(r, x), a + Math.atan2(x + side * t * t, r), z); }, 4, 5, 2 + 0.4 * R());
  }
  for (let i = 0; i < 15; i++) { const a = i / 15 * TAU + 0.1, W = 0.034; s.skin((e, t) => { const w = W * (1 - t * t), x = (e * 2 - 1) * w, r = 0.08 + t * 0.125; return P(Math.hypot(r, x), a + Math.atan2(x, r), -0.03 - 0.03 * Math.sin(t * 2.4) + t * 0.012); }, 1, 3, 4); }
  s.skin((e, t) => P(t * 0.14, e * TAU, -0.055 + t * t * 0.03), 12, 2, 4);
  return s.geo();
}

/* wind, and the hand */
const SWAY = `
vec3 sway(vec3 p, vec3 root, float seed){ float h = p.y / 2.2, k = h * h; float g = tnl(root.xz * .045 + vec2(uT * .11, uT * .05), 0.).x + .35 * sin(uT * 1.3 + seed * 6.3 + root.x * .4); vec4 st = stirAt(projectionMatrix * viewMatrix * vec4(root.x, root.y + 1.9, root.z, 1.)); return vec3(.085 * g * k + st.x * .85 * k, -.12 * dot(st.xy, st.xy) * k, .05 * g * k + st.y * .35 * k); }`;

/* the few flowers that stand among the leaves of the forest's edge: x, y, z of the head */
export const guests = [];

export async function buildFlowers(r) {
  const geo = flower(), tSeed = seeds(), R = rng(21), few = rng(12), group = new THREE.Group();
  await rest();
  /* every flower stands in a row that runs our way */
  const list = []; for (let row = -46; row <= 46; row++) for (let d = 211; d < 300; d += 0.56) { const x = (row + 0.5) * 1.42 + (R() - 0.5) * 0.34, dd = d + (R() - 0.5) * 0.4; if (R() < 0.05 || dd < brinkAt(x) + 17 + R() * 5 || dd > woodD(x) - 1.5) continue; const near = Math.abs(x) < 1.2, among = dd > 252.9 && Math.abs(x - pathX(-dd)) < 5.6; if (among && (few() > 0.16 || dd > 257.4 || Math.abs(x - pathX(-dd)) < 0.8)) continue; if (among) guests.push([x, fieldY(x, dd) + 2.15, -dd]); list.push([x + (near ? Math.sign(x) * 0.10 : 0), fieldY(x, dd), -dd, 0.86 + R() * 0.3, 0.42 + (R() - 0.5) * (R() < 0.12 ? 2.4 : 0.8), R()]); }
  list.sort((a, b) => b[2] - a[2]);
  const n = list.length, A = new Float32Array(n * 4), B = new Float32Array(n * 2); list.forEach((q, i) => { A.set(q.slice(0, 4), i * 4); B.set(q.slice(4), i * 2); });

  const SKIN = `${AIRL} uniform sampler2D uSeed; uniform float uShot;
    vec3 shade(vec3 p, vec3 n, vec2 uv, float tag, vec3 V, float h, float seed, vec3 lp){
      vec3 L = uSun; if (dot(n, V) < 0.) n = -n;
      /* ribs on petals and leaves: which way they run follows from how the drawing is stretched over the shape */
      vec3 g1 = dFdx(p), g2 = dFdy(p); vec2 d1 = dFdx(uv), d2 = dFdy(uv); vec3 T = normalize((g1 * d2.y - g2 * d1.y) * sign(d1.x * d2.y - d2.x * d1.y) + 1e-7); float fold = 0., lines = 0.;
      if (tag > 1.9 && tag < 2.5) { float s = uv.x * 2. - 1., w = fwidth(s), run = ss(0., .15, uv.y) * ss(1.02, .75, uv.y); fold = sin(s * 9.4) * ss(.55, .10, w * 3.); lines = tn(vec2(s * 7. + tag * 90., uv.y * .9)).x * ss(.40, .05, w * 4.); n = normalize(n + T * (fold * .34 + lines * .75) * run); }
      else if (tag > .5 && tag < 1.5) { float s = uv.x * 2. - 1., rib = fract(uv.y * 7. - abs(s) * 1.7) - .5; fold = rib * ss(.5, .1, fwidth(uv.y) * 7.); n = normalize(n + (T * sign(s) * .5 + normalize(cross(n, T)) * .8) * fold * .62); }
      float nl = dot(n, L), front = max(nl, 0.), through = max(-nl, 0.);
      float deep = ss(.15, 1.9, h); deep = mix(.20, 1., deep * sqrt(deep)); /* dark between the stems */
      vec3 sun = vec3(3.9, 2.35, .85), sky = mix(vec3(.34, .19, .040), vec3(.95, .60, .16), sat(n.y * .5 + .5)) * deep, c;
      if (tag < .5) { vec3 a = vec3(.20, .23, .05) * (.8 + .5 * tn(lp.xy * vec2(60., 6.)).x); c = a * (sky + sun * front * deep * .7) + vec3(.9, .8, .3) * pow(1. - abs(dot(n, V)), 3.) * .22 * deep; }
      else if (tag < 1.5) { float s = abs(uv.x * 2. - 1.), vein = 1. - ss(.0, .05, s), rib = abs(fract(uv.y * 7. - s * 1.7) - .5) * 2.; vein = max(vein, (1. - ss(.02, .16, rib)) * .7 * ss(.2, .35, uv.y)); vec3 a = vec3(.13, .19, .035) * (.75 + .5 * tn(uv * 9. + seed * 9.).x); c = a * (sky + sun * front * .55 * deep) + vec3(.42, .52, .045) * sun * through * .58 * deep * (1. - .60 * vein) * (1. + .5 * fold); c += a * vein * .55 * sky; c += vec3(1., .8, .4) * pow(1. - abs(dot(n, V)), 4.) * .30 * deep; }
      else if (tag < 2.5) { float s = uv.x * 2. - 1.; float line = tn(vec2(s * 2.6 + seed * 7., uv.y * .7 + tag)).x, id = (tag - 2.) * 2.5; vec3 a = mix(vec3(.84, .27, .008), vec3(1., mix(.60, .70, id), .03), ss(-.05, .50, uv.y)); a = mix(a, vec3(.50, .11, .004), .60 * ss(.52, .02, uv.y) * ss(-.12, .30, lines + .10 * fold)); a *= (1. + .28 * line + .30 * lines) * (.84 + .30 * id); c = a * sky * 1.05 + a * sun * front * .6; float th = through * (.55 + .45 * uv.y) * (1. - .30 * ss(.55, .0, abs(s)) * ss(.9, .2, uv.y)) * (1. - .16 * fold + .42 * lines) * (.80 + .34 * id) * mix(.62, 1., ss(.18, .70, uv.y)); c += mix(vec3(1., .40, .004), vec3(1., .62, .012), uv.y) * sun * th * .78; c *= mix(.45, 1., ss(-.05, .30, uv.y)); }
      else if (tag < 3.5) { vec2 q = vec2(cos(uv.x * 2. * PI), sin(uv.x * 2. * PI)) * uv.y * .5 + .5; vec3 a = texture(uSeed, q).rgb; a *= a; float e = texture(uSeed, q + vec2(.004, .006)).r - texture(uSeed, q - vec2(.004, .006)).r; c = a * (sky * 1.5 + .22) * (1. + e * 3.) + a * vec3(1.1, .55, .12) * ss(.55, 1., uv.y) * .8; }
      else { vec3 a = vec3(.15, .20, .04); c = a * (sky + sun * front * .5) + vec3(.40, .48, .05) * sun * through * .22; }
      return c; }`;
  const VS = `in vec3 position, normal; in vec2 uv; in float tag; in vec4 aP; in vec2 aQ; out vec3 vP, vN, vL; out vec2 vU; flat out vec2 vI; out float vH; uniform float uShot; ${SWAY}
    void main(){ vec3 p = position, n = normal; vL = p; float a = aQ.x, c = cos(a), s = sin(a); p.xz = mat2(c, -s, s, c) * p.xz; n.xz = mat2(c, -s, s, c) * n.xz; vec3 w = p * aP.w + aP.xyz; if (uShot < .5) w += sway(p, aP.xyz, aQ.y); vP = w; vN = n; vU = uv; vI = vec2(tag, aQ.y); vH = p.y; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`;
  const FS = `in vec3 vP, vN, vL; in vec2 vU; flat in vec2 vI; in float vH; ${SKIN}
    void main(){ vec3 V = uShot > .5 ? vec3(0., .1, 1.) : normalize(uEye - vP); vec3 c = shade(vP, normalize(vN), vU, vI.x, normalize(V), vH, vI.y, vL); if (uShot < .5) { c += vec3(1., .95, .85) * threadLight(vP, normalize(vN)) * .02; c = haze(c, vP, 2.1); } o = vec4(c, 1.); }`;
  const un = { ...AIR, uSeed: u(tSeed) };
  const NEAR = 380, wA = new Float32Array(NEAR * 4), wB = new Float32Array(NEAR * 2), near = copies(geo, 0, { aP: [wA, 4], aQ: [wB, 2] }); near.attributes.aP.setUsage(THREE.DynamicDrawUsage); near.attributes.aQ.setUsage(THREE.DynamicDrawUsage);
  await rest();
  const near0 = mesh(near, mat('sunflower', VS, FS, { uniforms: { ...un, uShot: u(0) }, side: THREE.DoubleSide }), 5); group.add(near0);

  await rest();
  /* portraits: four turns of the head, seen level and seen from above */
  const atlas = target(1024, 1024, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: true, samples: 4 }), cam = new THREE.OrthographicCamera(-0.62, 0.62, 2.48, 0, -9, 9), one = copies(geo, 1, { aP: [new Float32Array([0, 0, 0, 1]), 4], aQ: [new Float32Array([0, 0.3]), 2] }), shot = new THREE.Scene(), sm = mesh(one, mat('sunflower portrait', VS, FS, { uniforms: { ...un, uShot: u(1), uGold: u(1) }, side: THREE.DoubleSide })); shot.add(sm);
  const portraits = async () => {
    r.setRenderTarget(atlas); const done = r.compileAsync(shot, cam); r.setRenderTarget(null); await done;
    r.setRenderTarget(atlas); r.setClearColor(0, 0); r.clear(true, true, false); const vp = atlas.viewport.clone();
    for (let k = 0; k < 8; k++) { const el = k < 4 ? 0.06 : 0.46, h = 2.48, a = one.attributes.aQ; a.array[0] = [0.42, 0.05, 0.85, -0.35][k & 3]; a.array[1] = 0.13 + k * 0.11; a.needsUpdate = true; cam.top = h / 2; cam.bottom = -h / 2; cam.position.set(0, 1.24 + Math.sin(el) * 4, Math.cos(el) * 4); cam.lookAt(0, 1.24, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); atlas.viewport.set((k & 3) * 256, k < 4 ? 0 : 512, 256, 512); atlas.scissor.copy(atlas.viewport); atlas.scissorTest = true; r.setRenderTarget(atlas); r.render(shot, cam); }
    atlas.viewport.copy(vp); atlas.scissorTest = false; r.setRenderTarget(null);
  };
  const quad = grid(1, 1), far = copies(quad, n, { aP: [A, 4], aQ: [B, 2] });
  const cards = mat('sunflowers far', `in vec3 position; in vec4 aP; in vec2 aQ; out vec3 vP; out vec2 vU; out vec3 vI; ${SWAY}
    void main(){ vec3 to = aP.xyz - uEye; float d = length(to.xz), cut = 9.5 + aQ.y * 2.5; float keep = (d > cut || abs(aP.x) > 8.9) && dot(to, uFwd) > -2. ? 1. : 0.; vec2 side = normalize(vec2(-to.z, to.x)); float el = sat((uEye.y - aP.y - 1.2) / max(d, 1.)); float w = (position.x - .5) * 1.24, h = position.y * 2.48; vec3 p = vec3(side.x * w, h, side.y * w); vec3 q = aP.xyz + p * aP.w + sway(vec3(0., h, 0.), aP.xyz, aQ.y); q.xz -= normalize(to.xz) * (h - 1.2) * el * .55; vP = q; float k = floor(aQ.y * 4.); if (aQ.x > .75) k = 2.; if (aQ.x < .1) k = 1.; vU = vec2((k + position.x) * .25, position.y * .5); vI = vec3(aQ.y, ss(.12, .38, el), h); gl_Position = keep * projectionMatrix * viewMatrix * vec4(q, 1.); }`,
    `in vec3 vP; in vec2 vU; in vec3 vI; uniform sampler2D uAtlas; ${AIRL}
    void main(){ vec4 a = mix(texture(uAtlas, vU), texture(uAtlas, vU + vec2(0., .5)), vI.y); float w = a.a; if (w < .35) discard; vec3 c = a.rgb / w * (.72 + .56 * vI.x); c = haze(c, vP, mix(.9, 2.0, ss(8., 2.5, uEye.y - vP.y))); o = vec4(c, sat((w - .5) / max(fwidth(w), .02) + .5)); }`, { uniforms: { ...AIR, uAtlas: u(atlas.texture) }, side: THREE.DoubleSide, alphaToCoverage: true });
  await rest();
  group.add(mesh(far, cards, 6));

  await rest();
  /* the rest of the field, seen as a carpet of heads */
  const cg = grid(150, 90), cp = cg.attributes.position.array; for (let i = 0; i < cp.length; i += 3) { const s = cp[i] * 2 - 1, x = Math.sign(s) * Math.abs(s) ** 1.6 * 300, d = 212 + cp[i + 1] ** 1.5 * 230; cp[i] = x; cp[i + 1] = fieldY(x, d); cp[i + 2] = -d; }
  await rest();
  group.add(mesh(cg, mat('sunflower carpet', `in vec3 position; out vec3 vP; out float vK; void main(){ vec3 p = position; float d = distance(uEye.xz, p.xz); vK = ss(24., 60., d); p.y += mix(.25, 1.72, vK); vP = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    `in vec3 vP; in float vK; ${AIRL}
    void main(){ if (vK < .002) discard; float d = -vP.z, x = vP.x; if (d < 212. + .0032 * x * x + 3. * sin(x * .06 + .6) + tn(vec2(x * .5, 3.)).x * 5.) discard; float gr = (abs(x) - 24.) / 11.; if (d > 258. + .0011 * x * x + 3. * sin(x * .07 + 1.) + 1.5 * sin(x * .19 + .4) - 8. * exp(-gr * gr)) discard; vec2 q = vec2(x / 1.42, d / .56), id = floor(q), f = fract(q) - .5; vec2 h = h22(id); f += (h - .5) * vec2(.3, .5); float px = max(fwidth(q.y), fwidth(q.x) * .6), far = ss(.35, 1.6, px); vec3 w = vP - uEye; float el = sat(w.y / -length(w) * 2.6); float m = 1. - ss(.10, .30, length(f * vec2(1.42, .56 + .5 * (1. - el)))); m *= step(h.y, .94);
      float row = 1. - ss(.24, .42, abs(fract(q.x) - .5)); float big = .75 + .5 * tn(vec2(x, d) * .06).x + .3 * tn(vec2(x, d) * .25).y; vec3 dark = vec3(.030, .036, .006) + vec3(.10, .085, .012) * row, gold = vec3(1.35, .72, .035) * (.7 + .6 * h.x); vec3 near = mix(dark, gold, m), avg = mix(dark, vec3(1.35, .72, .035), mix(.30, .56, 1. - el) * (.55 + .45 * row)); vec3 c = mix(near, avg, far) * big; c *= mix(.30, 1., vK); /* close by the flowers stand on real ground, and from above one looks down between the rows ahead */ float see = (1. - row) * ss(.9, 2.5, w.y / -max(abs(w.x), .6)); o = vec4(haze(c, vP, .9), sat(vK * 4.5 + (ign(gl_FragCoord.xy) - .5) * .3) * (1. - see)); }`, { uniforms: AIR, alphaToCoverage: true }), 4));

  let last = 1e9;
  return { group, portraits, warm: shot, cam,
    /* the window of complete flowers moves along with the camera */
    step(z) { if (Math.abs(z - last) < 0.15) return; last = z; let k = 0; for (let i = 0; i < n && k < NEAR; i++) { const zz = A[i * 4 + 2]; if (zz > z + 0.6) continue; if (zz < z - 12.6) break; if (Math.abs(A[i * 4]) > 9.2) continue; wA.set(A.subarray(i * 4, i * 4 + 4), k * 4); wB.set(B.subarray(i * 2, i * 2 + 2), k * 2); k++; } near.instanceCount = k; near.attributes.aP.needsUpdate = near.attributes.aQ.needsUpdate = true; near0.visible = k > 0; } };
}
