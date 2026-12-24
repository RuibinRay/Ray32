/*
 * Puts the machine together from four path-traced pictures: every pad up, every pad down, and the light of one lit pad (up and down).
 * All pads are alike and the eye is far away, so the light of one pad, moved by whole cells, is the light of any pad.
 */
import { context, Program, pass, texture } from '../../engine/gl.js';

const FRAG = `
uniform sampler2D uUp, uDown, uGlowUp, uGlowDown; uniform vec2 uView, uAt, uCells, uMuteAt, uLedAt; uniform float uPr, uP, uSeam, uCos;
uniform vec4 uFrame, uGrid, uGlass; uniform vec2 uPad[128]; uniform vec3 uHue[8], uBg; uniform float uFoot, uSweep[16], uMute[8], uLed[16];
uniform vec4 uKey[10], uKeyOn[10]; uniform int uKeys;
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float box(vec2 p, vec2 h, float r){ vec2 d = abs(p) - h + r; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r; }
vec3 toLin(vec3 c){ return pow(max(c, 0.), vec3(2.2)); }
/* light on something that is already bright: take away the other colours first, then add, so orange stays orange */
vec3 lit(vec3 c, vec3 hue, float k, float add){ vec3 h = min(hue / .74, vec3(1)); return c * mix(vec3(1), pow(h, vec3(1.15)), 1. - exp(-k * 7.)) + hue * k * add; }
void main(){
  vec2 px = vec2(gl_FragCoord.x, uView.y * uPr - gl_FragCoord.y) / uPr, u = (px - uAt) / uP, s = px / uView;
  vec3 bg = uBg * (1.045 - .10 * smoothstep(-.2, 1.3, dot(s, vec2(.42, .72))));
  vec2 f = (u - uFrame.xy) / uFrame.zw, g = (u - uGrid.xy) / uGrid.zw; vec4 a = texture(uUp, f), b = texture(uDown, f); ivec2 n = ivec2(uCells), cell = ivec2(floor(vec2(g.x, g.y + uSeam)));
  vec2 e2 = smoothstep(vec2(0), vec2(.045), f) * smoothstep(vec2(1), vec2(.955), f); float inside = e2.x * e2.y, d = 0.; bool on = cell.x >= 0 && cell.x < n.x && cell.y >= 0 && cell.y < n.y;
  if (on) d = uPad[cell.y * n.x + cell.x].x;
  vec3 halo = vec3(0); float hk = 0.;
  for (int k = 0; k < uKeys; k++) { vec4 r = uKey[k]; vec2 q = u - r.xy; float e = box(q, r.zw, .16); if (e < .10) d = uKeyOn[k].a; float l = max(uKeyOn[k].r, max(uKeyOn[k].g, uKeyOn[k].b)); if (l > .004 && e < 1.2) { float w = e < 0. ? .62 + .38 * smoothstep(0., -.34, e) : .30 * exp(-e * 6.5); halo += uKeyOn[k].rgb * w; hk += l * w; } }
  vec4 c = mix(a, b, clamp(d, -.35, 1.15)) * inside; c.rgb *= mix(1., .72, smoothstep(.02, -.04, box(u - uGlass.xy, uGlass.zw, .18)));
  c *= smoothstep(0., .07, c.a);   // the faintest veil of shadow on the lit side would end in a line
  c *= mix(1., .22, smoothstep(uFoot - 4., uFoot + 26., px.y));   // the label under the machine must not stand in its shadow
  vec3 col = toLin(bg * (1. - c.a) + c.rgb), L = vec3(0); float K = 0.;
  float blur = on ? 0. : 4.6;
  if (g.x > -2. && g.x < uCells.x + 2. && g.y > -2. && g.y < uCells.y + 2.) {
    for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
      ivec2 i = cell + ivec2(x, y); if (i.x < 0 || i.x >= n.x || i.y < 0 || i.y >= n.y) continue; vec2 p = uPad[i.y * n.x + i.x]; if (p.y < .004) continue;
      vec2 t = (g - vec2(i) + 2.) / 5.; float k = pow(mix(textureLod(uGlowUp, t, blur).r, textureLod(uGlowDown, t, blur).r, clamp(p.x, 0., 1.)), 2.0) * p.y * (on ? 1. : .55); L += k * uHue[i.y]; K += k;
    }
    if (K > .0005) col = lit(col, L / K, K, .46);
    if (on && uSweep[cell.x] > .003) { vec2 t = (g - vec2(cell) + 2.) / 5.; col += vec3(1., .985, .95) * pow(textureLod(uGlowUp, t, 0.).r, 2.) * uSweep[cell.x] * .17; }
  }
  if (hk > .003) col = lit(col, halo / hk, hk, .95);
  /* small lamps: the round buttons at the left and one lamp over every column */
  float r = clamp(floor(g.y + uSeam * .5), 0., 7.); vec2 m = u - vec2(uMuteAt.x, uGrid.y + (r + .5) * uGrid.w - .024); float ml = length(vec2(m.x, m.y / .96));
  if (uMute[int(r)] > .01 && ml < .8) { float v = uMute[int(r)], w = smoothstep(uMuteAt.y + .012, uMuteAt.y - .03, ml) * (.55 + .45 * smoothstep(uMuteAt.y, 0., ml)) + .20 * exp(-max(ml - uMuteAt.y, 0.) * 9.) * step(uMuteAt.y, ml); col = lit(col, uHue[int(r)], w * v, .60); }
  float ci = clamp(floor(g.x), 0., uCells.x - 1.); vec2 q = u - vec2(uGrid.x + (ci + .5) * uGrid.z, uLedAt.x * uCos); float ll = length(vec2(q.x, q.y / uCos)), lv = uLed[int(ci)];
  if (lv > .01 && ll < .9) { float w = smoothstep(uLedAt.y + .02, uLedAt.y - .02, ll) * 1.3 + .34 * exp(-max(ll - uLedAt.y, 0.) * 10.); col = lit(col, vec3(1., .20, .035), w * lv, .95); }
  o = vec4(pow(max(col, 0.), vec3(1. / 2.2)) + (hash(gl_FragCoord.xy) - .5) / 255., 1.);
}`;

export function machine(canvas) {
  const gl = context(canvas), prog = new Program(gl, FRAG), sets = {};
  const pads = new Float32Array(256), sweep = new Float32Array(16), mute = new Float32Array(8), led = new Float32Array(16), keys = new Float32Array(40), keyOn = new Float32Array(40);
  return {
    gl, pads, sweep, mute, led, keyOn,
    /** The four pictures, unpacked away from the main thread and handed over one per turn, so nothing stands still meanwhile. */
    async load(kind) {
      const get = async (n) => createImageBitmap(await (await fetch(`../assets/array/${kind}-${n}.webp`)).blob(), { premultiplyAlpha: 'premultiply', colorSpaceConversion: 'none' }), names = { uUp: 'up', uDown: 'down', uGlowUp: 'glow-up', uGlowDown: 'glow-down' }, set = {};
      await Promise.all(Object.entries(names).map(async ([u, n]) => { const b = await get(n); await new Promise((r) => setTimeout(r)); set[u] = texture(gl, b, { mip: true }); b.close(); })); sets[kind] = set;
    },
    has: (kind) => !!sets[kind],
    /** m: the plan of this machine; at: where its top left corner is on the page, P: pixels per pad, both in CSS pixels. */
    draw(kind, m, tilt, { at, P, w, h, pr, hues, bg, foot }) {
      const c = Math.cos(tilt), s = Math.sin(tilt), p = m.pads, seam = 0.09 / (p.py * c) * 0.5; m.keys.forEach((k, i) => keys.set([k.x + k.w / 2, (k.y + k.h / 2) * c - 0.24 * s, k.w / 2, k.h * c / 2 + 0.05], i * 4)); const d = m.display;
      pass(gl, prog, { ...sets[kind], uView: [w, h], uAt: at, uCells: [p.nx, p.ny], uMuteAt: [m.mutes.x, m.mutes.r], uLedAt: [m.leds.y, m.leds.r], uFoot: foot, uPr: pr, uP: P, uSeam: seam, uCos: c, uFrame: m.frame, uGrid: [p.x, p.y * c, p.px, p.py * c], uGlass: [d[0] + d[2] / 2, (d[1] + d[3] / 2) * c, d[2] / 2, d[3] * c / 2], uPad: pads, uHue: hues, uBg: bg, uSweep: sweep, uMute: mute, uLed: led, uKey: keys, uKeyOn: keyOn, uKeys: m.keys.length });
    },
  };
}
