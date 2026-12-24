/*
 * The slow work, done once on this machine and kept in assets/foray: the light in the canyon, the shadows of the dunes.
 * Run with: node tools/foray-bake.mjs canyon dunes ...
 */
import { THREE } from '../../engine/three.js';
import { Pass, target, u, V2, V3, mat, G, noises } from './kit.js';
import { COMMON, SEVEN, LEN, BOT, TOP } from './canyon.js';
import { net, landY, ACROSS } from './land.js';
import * as C from './cabin.js';

/* ---------------------------------------------------------------- packing */
const b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s); };
async function deflate(bytes) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); }
export async function numbers(name, w, data, more = {}) {
  const size = data.BYTES_PER_ELEMENT, k = data.length, raw = new Uint8Array(k * size);
  for (let i = 0; i < k; i++) { const x = i % w, l = x ? data[i - 1] : 0, a = i >= w ? data[i - w] : 0, c = x && i >= w ? data[i - w - 1] : 0, d = (data[i] - l - a + c) & (size === 2 ? 65535 : 255); raw[i] = d & 255; if (size === 2) raw[i + k] = d >> 8; }
  return { meta: { name, type: 'application/x-deflate', w, h: k / w, size, ...more }, bytes: await deflate(raw) };
}
export async function picture(name, w, h, rgb, q = 0.9, more = {}) {
  const c = new OffscreenCanvas(w, h), x = c.getContext('2d'), im = x.createImageData(w, h); for (let i = 0; i < w * h; i++) { for (let k = 0; k < 3; k++) im.data[i * 4 + k] = Math.max(0, Math.min(255, Math.round(rgb[i * 3 + k] * 255))); im.data[i * 4 + 3] = 255; }
  x.putImageData(im, 0, 0); const blob = await c.convertToBlob({ type: 'image/webp', quality: q }); return { meta: { name, type: 'image/webp', w, h, ...more }, bytes: new Uint8Array(await blob.arrayBuffer()) };
}
function pack(parts) {
  const head = new TextEncoder().encode(JSON.stringify(parts.map((p) => ({ ...p.meta, bytes: p.bytes.length })))), n = parts.reduce((s, p) => s + p.bytes.length, 4 + head.length), out = new Uint8Array(n); new DataView(out.buffer).setUint32(0, head.length, true); out.set(head, 4); let at = 4 + head.length; for (const p of parts) { out.set(p.bytes, at); at += p.bytes.length; } return b64(out);
}
const read = (r, t) => { const o = new Float32Array(t.width * t.height * 4); r.readRenderTargetPixels(t, 0, 0, t.width, t.height, o); return o; };
const F32 = { type: THREE.FloatType };

/* ---------------------------------------------------------------- the canyon */
const WALLS = `
float mid(float y, float d){ float k = ss(2.6, 9., y); return k * (2.6 * gn(vec2(d * .085 + 4.2, y * .06)) + .7 * gn(vec2(d * .21, y * .13 + 3.))); }
float halfGap(float s, float y, float d){
  vec2 q = vec2(d * .125 + s * 31.7, y * .098 + s * 11.3); q.x += y * .030 * (s > .5 ? 1. : -1.);
  vec2 w = vec2(gn(q * 1.05 + 3.1), gn(q * 1.05 + 9.7)); q += w * .62; vec2 w2 = vec2(gn(q * 2.2 + 1.3), gn(q * 2.2 + 5.2)); q += w2 * .17;
  float a = gn(q * vec2(1.75, 1.35) + 1.7), b = gn(q * vec2(4.1, 2.5) + 7.), c = gn(q * vec2(9., 4.5));
  float r = .56 + 3.5 * (sqrt(a * a + .0030) - .03) + .62 * sqrt(b * b + .0030) + .05 * c;
  r *= mix(1., .34, ss(3.2, 10.5, y)); r += .10 * ss(3., 0., y);
  r += 1.05 * exp(-pow((d - 29.) / 1.9, 2.)) * ss(5., 11., y);
  r += pow(ss(33., 50., d), 2.2) * (4.2 + 1.8 * gn(vec2(y * .25, s * 5.)));
  r += pow(max(y - 10.6 - gn(vec2(d * .3, s * 9.)) * .9, 0.), 1.6) * 1.4;
  float tri = max(3.3 - y, 0.) * .54, k = ss(1.5, 12., d); return mix(tri, r, k * k * (3. - 2. * k)); }
float wallX(float s, float y, float d){ return mid(y, d) * ss(3., 13., d) + (s > .5 ? 1. : -1.) * halfGap(s, y, d); }`;
const HX = 6.5; // walls stay within +-HX metres
async function canyon(r) {
  const W = 640, H = 160, uSeven = u(SEVEN), geo = [0, 1].map(() => target(W, H, F32));
  const pGeo = new Pass('shape', `uniform float uSide; ${COMMON}${WALLS} void main(){ float d = (gl_FragCoord.x - .5) / ${(W - 1).toFixed(1)} * LEN, y = mix(BOT, TOP, (gl_FragCoord.y - .5) / ${(H - 1).toFixed(1)}); o = vec4(wallX(uSide, y, d), 0., 0., 1.); }`, { uSide: u(0), uSeven });
  const raw = geo.map((g, i) => { pGeo.u.uSide.value = i; pGeo.to(r, g); const f = read(r, g), v = new Uint16Array(W * H); for (let k = 0; k < v.length; k++) v[k] = Math.round(Math.min(1, Math.max(0, f[k * 4] / (2 * HX) + 0.5)) * 65535); return v; });
  const { shapeOf } = await import('./canyon.js'), maps = await shapeOf(r, raw.map((data) => ({ data, w: W, h: H, half: HX })), 1), uG = { uGL: u(maps[0].texture), uGR: u(maps[1].texture) };
  const EW = 768, EH = 208, SW = 1536, SH = 384, FW = 768, FH = 48, ft = (w, h) => target(w, h, F32);
  const SUN = V3(0.34, 1, 0.30).normalize(), LOW = V3(0.40, 0.17, 0.905).normalize(), sun = [ft(SW, SH), ft(SW, SH), ft(SW, FH * 2)];
  const SURF = `uniform sampler2D uGL, uGR; uniform float uSide, uSeed; ${COMMON}
    void surf(vec2 v, out vec3 p, out vec3 n){
      if (uSide > 1.5) { float d = v.x * LEN, x = (v.y - .5) * 9.; p = vec3(x, .03, d); n = vec3(0., 1., 0.); return; }
      float d = v.x * LEN, y = mix(BOT, TOP, v.y); vec4 g = uSide < .5 ? textureLod(uGL, v, 0.) : textureLod(uGR, v, 0.); p = vec3(g.x, y, d); n = normalize(uSide < .5 ? vec3(1., -g.y, -g.z) : vec3(-1., g.y, g.z)); p += n * .02; }
    vec2 gap(vec3 q){ vec2 w = uvw(q.y, q.z); return vec2(q.x - textureLod(uGL, w, 0.).x, textureLod(uGR, w, 0.).x - q.x); }`;
  const pSun = new Pass('sun', `uniform vec3 uSunD, uLow; ${SURF}
    float lit(vec3 p, vec3 s){ float vis = 1., t = .05; for (int i = 0; i < 160; i++) { vec3 q = p + s * t; if (q.y > TOP - .1 || q.z > LEN - .5) break; if (q.y < 0.) return 0.; vec2 g = gap(q); float m = min(g.x, g.y); vis = min(vis, sat(m * 16. / t + .5)); if (vis <= 0.) break; t += clamp(m * .35, .02, .4); } return vis * vis; }
    void main(){ vec3 p, n; surf(v, p, n); float a = max(dot(n, uSunD), 0.), b = max(dot(n, uLow), 0.); if (a > 0.) a *= lit(p, uSunD) * (1. - ss(31., 38., p.z)) * ss(9., 14., p.z); if (b > 0.) b *= lit(p, uLow); o = vec4(a, b, 0., 1.); }`, { ...uG, uSide: u(0), uSeed: u(0), uSunD: u(SUN), uLow: u(LOW), uSeven });
  sun.forEach((g, i) => { pSun.u.uSide.value = i; pSun.to(r, g); });
  const trio = () => [ft(EW, EH), ft(EW, EH), ft(FW, FH)]; let A = trio(), B = trio(); const D = trio();
  const N = 24;
  const pGI = new Pass('light', `uniform vec3 uSunD, uLow; uniform sampler2D uEL, uER, uEF, uSL, uSR, uSF; uniform float uMode, uFirst; ${SURF}
    vec3 E(sampler2D e, sampler2D s, vec2 w){ vec2 q = textureLod(s, w, 0.).xy; return (uFirst > .5 ? vec3(0.) : textureLod(e, w, 0.).rgb) + vec3(1., .86, .66) * 9. * q.x + vec3(1., .60, .28) * 5. * q.y; }
    vec3 see(vec3 p, vec3 dir){ float t = .04; for (int j = 0; j < 90; j++) { vec3 q = p + dir * t;
        if (q.y > TOP - .15) return vec3(1.0, .90, .80) * (1.6 + 2.6 * pow(sat(dot(dir, uSunD)), 6.)) * (1. - .75 * ss(34., 44., q.z)) + vec3(1., .5, .2) * .8 * ss(34., 44., q.z);
        if (q.z < .05) return vec3(.0); if (q.z > LEN - .1) return vec3(1.25, .60, .24) * 1.3;
        if (q.y < .02) return ALF * .85 * E(uEF, uSF, vec2(q.z / LEN, q.x / 9. + .5));
        vec2 w = uvw(q.y, q.z), g = gap(q); if (g.x < 0.) return vec3(.74, .245, .115) * E(uEL, uSL, w) + .3 * sheetAvg(q.y, q.z); if (g.y < 0.) return vec3(.74, .245, .115) * E(uER, uSR, w) + .3 * sheetAvg(q.y, q.z);
        t += max(min(g.x, g.y) * .5, .035) + t * .012; } return vec3(0.); }
    void main(){ vec3 p, n; surf(v, p, n); vec3 a = normalize(cross(n, abs(n.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.))), b = cross(n, a); vec3 s = vec3(0.), dir = vec3(0.); float j = h12(gl_FragCoord.xy + uSide * 71. + uSeed * 13.7), j2 = h12(gl_FragCoord.yx + uSeed * 7.3), tot = 0.;
      for (int i = 0; i < 32; i++) { float k = (float(i) + j2) / 32., f = 6.2831853 * fract(float(i) * .61803399 + j), rr = sqrt(k); vec3 w = a * cos(f) * rr + b * sin(f) * rr + n * sqrt(1. - k); vec3 c = min(see(p, w), 12.); s += c; float l = dot(c, vec3(.5, .4, .1)); dir += w * l; tot += l; }
      o = (uMode > .5 ? vec4(dir / 32., tot / 32.) : vec4(s / 32., 1.)) / ${N.toFixed(1)}; }`, { ...uG, uSide: u(0), uSeed: u(0), uSunD: u(SUN), uLow: u(LOW), uMode: u(0), uFirst: u(1), uEL: u(null), uER: u(null), uEF: u(null), uSL: u(sun[0].texture), uSR: u(sun[1].texture), uSF: u(sun[2].texture), uSeven }, { blend: 'add' });
  const q = pGI.u, set = (P) => { q.uEL.value = P[0].texture; q.uER.value = P[1].texture; q.uEF.value = P[2].texture; };
  const run = (T) => { for (let i = 0; i < 3; i++) { r.setRenderTarget(T[i]); r.setClearColor(0, 0); r.clear(true, false, false); q.uSide.value = i; for (let s = 0; s < N; s++) { q.uSeed.value = s + 1; pGI.to(r, T[i]); } } };
  for (let k = 0; k < 4; k++) { q.uFirst.value = k ? 0 : 1; set(A); run(B); [A, B] = [B, A]; } q.uMode.value = 1; q.uFirst.value = 0; set(A); run(D);
  /* pictures: light as square roots, L wall, R wall and floor under each other */
  const M = 9, rgb = (list, f) => { const w = list[0].width, h = list.reduce((s, t) => s + t.height, 0), o = new Float32Array(w * h * 3); let at = 0; for (const t of list) { const d = read(r, t); for (let i = 0; i < w * t.height; i++) f(d, i * 4, o, at + i * 3); at += w * t.height * 3; } return [w, h, o]; };
  const e = rgb(A, (d, i, o, j) => { for (let k = 0; k < 3; k++) o[j + k] = Math.sqrt(Math.max(0, d[i + k]) / M); }), g = rgb(D, (d, i, o, j) => { const t = d[i + 3] + 1e-5; for (let k = 0; k < 3; k++) o[j + k] = d[i + k] / t * 0.5 + 0.5; }), s = rgb(sun, (d, i, o, j) => { o[j] = Math.sqrt(d[i]); o[j + 1] = Math.sqrt(d[i + 1]); o[j + 2] = 0; });
  let top = 0; for (const v of e[2]) top = Math.max(top, v);
  return { data: pack([await numbers('left', W, raw[0], { half: HX }), await numbers('right', W, raw[1], { half: HX }), await picture('light', ...e, 0.92, { M }), await picture('from', ...g, 0.9), await picture('sun', ...s, 0.86)]), note: { top } };
}

/* ---------------------------------------------------------------- the dunes: how much sun and how much sky each corner sees */
async function dunes() {
  const p = await net(), n = p.length / 3, out = new Uint8Array(n * 2), L = Math.hypot(0.40, 0.145, 0.905), sx = 0.40 / L, sy = 0.145 / L, sd = 0.905 / L;
  for (let i = 0; i < n; i++) {
    const x = p[i * 3], y = p[i * 3 + 1] + 0.12, d = -p[i * 3 + 2]; let vis = 1, t = 0.6;
    for (let k = 0; k < 90; k++) { const qx = x + sx * t, qy = y + sy * t, g = qy - landY(qx, d + sd * t); vis = Math.min(vis, Math.max(0, Math.min(1, g / (t * 0.028) + 0.5))); if (vis <= 0 || qy > 34) break; t += Math.max(g * 0.7, 0.3) + t * 0.02; }
    let oc = 0; for (let k = 0; k < 10; k++) { const a = k * 0.6283 + 0.3, c = Math.cos(a), s = Math.sin(a); oc += Math.max(0, Math.min(1, (landY(x + c * 9, d + s * 9) - y) / 9)) + 0.6 * Math.max(0, Math.min(1, (landY(x + c * 24, d + s * 24) - y) / 24)); }
    out[i * 2] = Math.round(vis * 255); out[i * 2 + 1] = Math.round((1 - Math.min(1, oc / 10 * 1.05)) * 255);
  }
  /* sun and sky apart, so that neighbours look alike */
  const a = new Uint8Array(n * 2); for (let i = 0; i < n; i++) { a[i] = out[i * 2]; a[n + i] = out[i * 2 + 1]; }
  return { data: pack([await numbers('shade', ACROSS, a)]), note: { n } };
}


/* ---------------------------------------------------------------- the cabin: a small path tracer. From every dot of every surface light is followed backwards */
async function cabin(r) {
  const { W, H } = C, L = C.patches(), pos = new Float32Array(W * H * 4), nor = new Float32Array(W * H * 4), F = (p, s, t) => p.f(Math.max(0, Math.min(1, s)), Math.max(0, Math.min(1, t)));
  for (const p of L) for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) {
    const s = 0.004 + 0.992 * i / (p.w - 1), t = 0.004 + 0.992 * j / (p.h - 1), e = 0.003, q = F(p, s, t), a = F(p, s + e, t), b = F(p, s - e, t), c = F(p, s, t + e), d = F(p, s, t - e), x = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], y = [c[0] - d[0], c[1] - d[1], c[2] - d[2]], n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], l = Math.hypot(...n) || 1, k = ((p.y + j) * W + p.x + i) * 4;
    for (let m = 0; m < 3; m++) { nor[k + m] = n[m] / l; pos[k + m] = q[m] + n[m] / l * 0.0008; } pos[k + 3] = 1; }
  const tex = (d) => { const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; }, f = (v) => Number(v).toFixed(5), v3 = (a) => `vec3(${a.map(f).join(',')})`;
  const NB = C.BOXES.length, bc = C.BOXES.map(([c, , ry]) => new THREE.Vector4(...c, ry)), bs = C.BOXES.map(([, z, , rx]) => new THREE.Vector4(z[0] / 2, z[1] / 2, z[2] / 2, rx)), P = C.PANE, acc = target(W, H, F32);
  const pass = new Pass('paths', `uniform sampler2D uPos, uNor; uniform vec4 uC[${NB}], uZ[${NB}]; uniform float uSeed;
    const vec3 LAMP = ${v3(C.LAMP)}, KEYD = normalize(vec3(.115, .070, 1.)); const float FLOOR = ${f(C.FLOOR)}, APEX = ${f(C.APEX)}, SL = ${f(C.SLOPE)}, BACK = ${f(C.BACK)}, FRONT = ${f(C.FRONT)};
    uint st; float rnd(){ st = st * 747796405u + 2891336453u; uint w = ((st >> ((st >> 28u) + 4u)) ^ st) * 277803737u; return float((w >> 22u) ^ w) / 4294967296.; }
    vec3 ball(){ float z = rnd() * 2. - 1., a = rnd() * 6.2831853, q = sqrt(max(0., 1. - z * z)); return vec3(q * cos(a), q * sin(a), z); }
    bool open(vec2 q){ q.y -= ${f(P.y)}; if (abs(q.x) > ${f(P.hw)} || abs(q.y) > ${f(P.hh)}) return false; return abs(abs(q.x) - ${f(P.bx)}) > ${f(P.t)} && abs(abs(q.y) - ${f(P.by)}) > ${f(P.t)}; }
    /* nearest thing along a ray. A: how much it gives back, Le: whether it shines */
    bool far(vec3 ro, vec3 rd, inout float T, out vec3 N, out float A, out float Le){
      float T0 = T; N = vec3(0., 1., 0.); A = .16; Le = 0.; float t;
      if (rd.y < 0.) { t = (FLOOR - ro.y) / rd.y; if (t > 0. && t < T) { T = t; N = vec3(0., 1., 0.); A = .16; } }
      for (int k = 0; k < 2; k++) { float s = k == 0 ? -1. : 1.; vec3 m = normalize(vec3(-s, -SL, 0.)); float dn = dot(rd, m); if (dn < 0.) { t = dot(vec3(s * APEX * SL, 0., 0.) - ro, m) / dn; if (t > 0. && t < T) { T = t; N = m; A = .15; } } }
      if (rd.z < 0.) { t = (BACK - ro.z) / rd.z; if (t > 0. && t < T) { T = t; N = vec3(0., 0., 1.); A = .15; } } else { t = (FRONT - ro.z) / rd.z; if (t > 0. && t < T) { T = t; N = vec3(0., 0., -1.); A = open((ro + rd * t).xy) ? 0. : .15; } }
      for (int i = 0; i < ${NB}; i++) { vec4 c = uC[i], z = uZ[i]; float a = cos(c.w), b = sin(c.w), p = cos(z.w), q = sin(z.w); vec3 o1 = ro - c.xyz, d1 = rd; o1 = vec3(a * o1.x - b * o1.z, o1.y, b * o1.x + a * o1.z); d1 = vec3(a * d1.x - b * d1.z, d1.y, b * d1.x + a * d1.z); o1 = vec3(o1.x, p * o1.y + q * o1.z, -q * o1.y + p * o1.z); d1 = vec3(d1.x, p * d1.y + q * d1.z, -q * d1.y + p * d1.z);
        vec3 iv = 1. / (d1 + vec3(1e-7)), t1 = (-z.xyz - o1) * iv, t2 = (z.xyz - o1) * iv, lo = min(t1, t2), hi = max(t1, t2); float tn1 = max(lo.x, max(lo.y, lo.z)), tf = min(hi.x, min(hi.y, hi.z)); if (tn1 < tf && tn1 > 0. && tn1 < T) { T = tn1; vec3 m = -sign(d1) * step(lo.yzx, lo.xyz) * step(lo.zxy, lo.xyz); m = vec3(m.x, p * m.y - q * m.z, q * m.y + p * m.z); N = vec3(a * m.x + b * m.z, m.y, -b * m.x + a * m.z); A = i < 4 ? .18 : i < 6 ? .15 : .3; } }
      /* cup, lamp foot, shade */
      for (int k = 0; k < 2; k++) { vec4 c = k == 0 ? vec4(${C.CUP.map(f).join(',')}) : vec4(${C.FOOT.map(f).join(',')}); vec2 q = ro.xz - c.xy; float a = dot(rd.xz, rd.xz), b = dot(q, rd.xz), e = dot(q, q) - c.z * c.z, h = b * b - a * e; if (h > 0. && a > 1e-9) { t = (-b - sqrt(h)) / a; float y = ro.y + rd.y * t; if (t > 0. && t < T && y > 0. && y < c.w) { T = t; N = vec3((q + rd.xz * t) / c.z, 0.).xzy; A = .45; } } if (rd.y < 0.) { t = (c.w - ro.y) / rd.y; if (t > 0. && t < T && length(q + rd.xz * t) < c.z) { T = t; N = vec3(0., 1., 0.); A = .3; } } }
      { const float y0 = ${f(C.SHADE[0])}, y1 = ${f(C.SHADE[1])}, r0 = ${f(C.SHADE[2])}, r1 = ${f(C.SHADE[3])}, k = (r1 - r0) / (y1 - y0); vec2 q = ro.xz - LAMP.xz; float g0 = r0 + k * (ro.y - y0), a = dot(rd.xz, rd.xz) - k * k * rd.y * rd.y, b = dot(q, rd.xz) - k * rd.y * g0, e = dot(q, q) - g0 * g0, h = b * b - a * e; if (h > 0.) { h = sqrt(h); for (int j = 0; j < 2; j++) { t = (-b + (j == 0 ? -h : h)) / a; float y = ro.y + rd.y * t; if (t > 1e-4 && t < T && y > y0 && y < y1) { T = t; vec2 z = q + rd.xz * t; vec3 m = normalize(vec3(z.x, -k * length(z), z.y)); bool in1 = dot(m, rd) > 0.; N = in1 ? -m : m; A = .6; Le = in1 ? 1.5 : .55; } } } }
      return T < T0; }
    bool free1(vec3 p, vec3 d, float l){ float T = l * .999 - .0005, A, Le; vec3 N; return !far(p, d, T, N, A, Le); }
    /* half of the light goes through the glass, half does not */
    bool glass(vec3 p, vec3 d){ const float gw = ${f(C.GLASS.w)}, gd = ${f(C.GLASS.d)}; float a = 0., b = 9.; vec4 P1[4]; P1[0] = vec4(0., 0., 1., 0.); P1[1] = vec4(0., 0., -1., gd); P1[2] = vec4(1., SL, 0., gw); P1[3] = vec4(-1., SL, 0., gw); for (int i = 0; i < 4; i++) { float n = dot(P1[i].xyz, d), h = P1[i].w - dot(P1[i].xyz, p); if (abs(n) < 1e-6) { if (h < 0.) return false; } else if (n < 0.) a = max(a, h / n); else b = min(b, h / n); } return a < b; }
    vec3 direct(vec3 p, vec3 n){ vec3 e = vec3(0.), l; float d, c;
      l = LAMP + .026 * ball() - p; d = length(l); l /= d; c = dot(n, l); if (c > 0. && free1(p, l, d) && !(glass(p, l) && rnd() < .5)) e.r += .085 * c / (d * d);
      vec2 g2 = sqrt(-2. * log(max(rnd(), 1e-6))) * vec2(cos(rnd() * 6.2831853), 0.); float ga = rnd() * 6.2831853; l = normalize(KEYD + .0052 * g2.x * vec3(cos(ga), sin(ga), 0.)); c = dot(n, l); if (c > 0.) { d = (FRONT - p.z) / l.z; if (open((p + l * d).xy) && free1(p, l, d) && !(glass(p, l) && rnd() < .5)) e.g += c; }
      vec2 q = (vec2(rnd(), rnd()) * 2. - 1.) * vec2(${f(P.hw)}, ${f(P.hh)}); q.y += ${f(P.y)}; if (open(q)) { l = vec3(q, FRONT) - p; d = length(l); l /= d; c = dot(n, l); if (c > 0. && l.z > 0. && free1(p, l, d)) e.g += (.55 + .9 * max(l.y, 0.)) * ${f(4 * P.hw * P.hh)} * c * l.z / (d * d); }
      l = vec3(0., .034, -.035) + .026 * ball() - p; d = length(l); l /= d; c = dot(n, l); if (c > 0. && free1(p, l, d)) e.b += .0042 * c / (d * d + .0004);
      { vec4 cc = uC[5], z = uZ[5]; vec3 y = vec3((rnd() * 2. - 1.) * z.x, (rnd() * 2. - 1.) * z.y, z.z + .0006), m = vec3(0., 0., 1.); float a = cos(cc.w), b = sin(cc.w), u1 = cos(z.w), w1 = sin(z.w); y = vec3(y.x, u1 * y.y - w1 * y.z, w1 * y.y + u1 * y.z); y = vec3(a * y.x + b * y.z, y.y, -b * y.x + a * y.z) + cc.xyz; m = vec3(0., -w1, u1); m = vec3(b * m.z, m.y, a * m.z); l = y - p; d = length(l); l /= d; c = dot(n, l); float cq = -dot(l, m); if (c > 0. && cq > 0. && free1(p, l, d)) e.b += .35 * z.x * z.y * 4. * c * cq / (d * d + 1e-4); }
      return e; }
    void main(){ ivec2 px = ivec2(gl_FragCoord.xy); vec4 p0 = texelFetch(uPos, px, 0); if (p0.w < .5) { o = vec4(0.); return; } vec3 n0 = texelFetch(uNor, px, 0).xyz; st = uint(px.x) * 1973u + uint(px.y) * 9277u + uint(uSeed) * 26699u + 1u; vec3 s = vec3(0.);
      for (int k = 0; k < 4; k++) { vec3 p = p0.xyz, n = n0; float th = 1.; for (int b = 0; b < 4; b++) { s += th * direct(p, n); float a = rnd() * 6.2831853, q = rnd(), rr = sqrt(q); vec3 t1 = normalize(cross(n, abs(n.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.))), t2 = cross(n, t1), d = t1 * cos(a) * rr + t2 * sin(a) * rr + n * sqrt(1. - q); float T = 99., A, Le; vec3 N; if (!far(p, d, T, N, A, Le)) break; s.r += th * Le * 3.14159; th *= A; if (th < .001) break; p += d * T + N * .0008; n = N; } }
      o = vec4(s / 4., 1.); }`, { uPos: u(tex(pos)), uNor: u(tex(nor)), uC: u(bc), uZ: u(bs), uSeed: u(0) }, { blend: 'add' });
  const N = 420; r.setRenderTarget(acc); r.setClearColor(0, 0); r.clear(true, false, false); for (let i = 0; i < N; i++) { pass.u.uSeed.value = i + 1; pass.to(r, acc); if (i % 12 === 0) { r.getContext().finish(); await new Promise((q) => setTimeout(q)); } }
  const d = read(r, acc), top = [0, 0, 0], v = new Float32Array(W * H * 3), on = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) if (d[i * 4 + 3] > 0) { on[i] = 1; for (let k = 0; k < 3; k++) { v[i * 3 + k] = d[i * 4 + k] / N; top[k] = Math.max(top[k], v[i * 3 + k]); } }
  const M = [2.6, 1.5, 1.2]; for (let i = 0; i < v.length; i++) v[i] = Math.sqrt(Math.min(1, v[i] / M[i % 3]));
  for (let z = 0; z < 3; z++) { const was = on.slice(); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (was[i]) continue; let c = 0, s = [0, 0, 0]; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const X = x + a, Y = y + b; if (X < 0 || Y < 0 || X >= W || Y >= H || !was[Y * W + X]) continue; c++; for (let k = 0; k < 3; k++) s[k] += v[(Y * W + X) * 3 + k]; } if (c) { on[i] = 1; for (let k = 0; k < 3; k++) v[i * 3 + k] = s[k] / c; } } }
  return { data: pack([await picture('light', W, H, v, 0.93, { M })]), note: { top } };
}

const JOBS = { canyon, dunes, cabin };
export async function bake(name) {
  const c = document.createElement('canvas'), r = new THREE.WebGLRenderer({ canvas: c }); r.outputColorSpace = THREE.LinearSRGBColorSpace; r.autoClear = false; r.getContext().getExtension('EXT_float_blend'); await noises();
  const out = await JOBS[name](r); r.dispose(); return out;
}
