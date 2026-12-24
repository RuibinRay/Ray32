/*
 * The same flight a second time, filmed instead of computed: eight takes from a video model, one for each place, every one
 * flying straight ahead. Scrolling picks the frame. Before a place ends, the next one is already there, tiny, in the
 * vanishing point, and it grows until it is all there is. Nothing is loaded before somebody asks for it, and then only
 * the take on screen and its neighbours.
 *
 * A film has 24 pictures a second, a window shows 60 or more. How fast each spot of the picture flies past was measured
 * (flow.js), so between two pictures of the film the picture on screen simply flies on. That is why slow scrolling does
 * not show single pictures, and why it does not matter that finding a picture in a film takes a moment.
 */
import { context, Program, pass, texture, warm } from '../../engine/gl.js';
import { calm, CAP } from '../../engine/stage.js';
import { clamp, smooth, lerp } from '../../engine/math.js';
import { GOAL, DEEP, WIDE, STRIP } from './takes.js';
import { FLOW } from './flow.js';

const N = 8, FPS = 24;
/** Between which S the next place opens. The last one opens inside the window of the cabin, and then we are at the desk again. */
const gate = (i) => (i < 0 ? [-1, 0] : i === N - 1 ? [7.42, 7.95] : [i + .30, i + .70]);
const TINY = .018;
/* the first place has a rainbow in it: there the light is only turned down and every colour stays what it is */
const TINT = DEEP.map((c, k) => [...[1, 3, 5].map((i) => (parseInt(c.slice(i, i + 2), 16) / 255) ** 2), k ? 0 : 1]), NARROW = WIDE / STRIP;

const SHOW = `uniform sampler2D tA, tB, tFlowA, tFlowB; uniform float uLateA, uLateB, uNarrow; uniform vec2 uRes, uTurn, uFitA, uFitB, uPA, uPB; uniform vec4 uDeepA, uDeepB; uniform vec4 uBar; uniform float uKa, uKb, uLodB, uG, uPush, uWipe, uFade, uT;
float h12(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(h12(i), h12(i + vec2(1., 0.)), f.x), mix(h12(i + vec2(0., 1.)), h12(i + vec2(1., 1.)), f.x), f.y); }
/* a photograph cannot turn its head, but what is near the lens may slide a little further than what is far away */
vec2 bent(vec2 c, vec2 own){ vec2 d = c - own; return c - uTurn * (.010 + .055 * dot(d, d)); }
/* past its edge a picture goes on mirrored, and at once so blurred that only its light is left */
vec4 look(sampler2D t, vec2 u, float lod){ vec2 e = abs(u - .5) - .5; return textureLod(t, clamp(1. - abs(1. - abs(u)), .001, .999), lod + 6. * smoothstep(-.008, .02, max(e.x, e.y))); }
/* late: by how many pictures of the film we are ahead of the one we have. In that time everything has moved away from the point we fly to, each spot at its own rate.
   own: the point this take flies to. The picture is k times its size, and was made that size round the point uPA */
vec3 take(sampler2D t, sampler2D flow, float late, vec2 q, vec2 fit, float k, float lod, float push, vec2 own, float w, vec4 deep){
  vec2 c = bent((q - uPA) / k + uPA, own) - own; float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), b; vec3 s = vec3(0.); { vec2 u = (own + c) * fit + .5; float rate = texture(flow, vec2(.5 + (u.x - .5) * uNarrow, 1. - u.y)).r * .1; c /= 1. + rate * late; b = min(rate * uPush, .16) + push * min(dot(q - uPA, q - uPA) * 3., 1.); }
  for (int i = 0; i < 6; i++) { vec3 x = look(t, (own + c * (1. - b * (float(i) + j) / 6.)) * fit + .5, lod).rgb; s += x * x; } s /= 6.;
  float l = dot(s, vec3(.2126, .7152, .0722)); return mix(s, mix(deep.rgb * (.72 + .5 * l), s * min(1., .08 / max(l, 1e-4)), deep.a), w * smoothstep(.02, .22, l)); }
void main(){
  vec2 v = gl_FragCoord.xy / uRes, q = (v - .5) * vec2(uRes.x / uRes.y, 1.);
  /* the page's own words stand along the top, along the foot and in the lower left corner */
  float w = smoothstep(.72 - uBar.x, 1.02 - uBar.x, v.y); if (uBar.y > 0.) w = max(w, smoothstep(uBar.y + .15, uBar.y, v.y)); if (uBar.z > 0.) w = max(w, smoothstep(1.6, .95, v.x / uBar.z) * smoothstep(1.45, .95, v.y / uBar.w));
  vec3 c = take(tA, tFlowA, uLateA, q, uFitA, uKa, 0., .22 * uG * uG, uPA, w, uDeepA);
  if (uG > 0.) {
    /* 1 is the edge of the next picture. The opening stays inside it, with an edge as uneven as a cave's, until the picture is as large as the window */
    vec2 mid = q - uPA * (1. - uKb), e = abs(mid / uKb * uFitB * 2.), d = mid / max(length(mid), 1e-4); float w0 = smoothstep(.8, 1., uG), p = mix(2.4, 5., w0), soft = mix(.13, .08, w0), n = pow(pow(e.x, p) + pow(e.y, p), 1. / p);
    float at = mix(.74, 1.2, w0), rough = (vn(d * 2.6 + uG * 2.) * .7 + vn(d * 7. - uG * 3.) * .3 - .5) * .42 * (1. - smoothstep(.7, 1., uG)), m = smoothstep(at + soft, at - soft, n + rough);
    vec3 far = textureLod(tB, .5 + d * .22, 6.).rgb; far *= far;
    c = c * (1. - .35 * exp(-max(n - at, 0.) * .5) * (1. - uG)) + far * (exp(-max(n + rough - at, 0.) * 1.5) * .8 + exp(-max(n - at, 0.) * .22) * .22) * (1. - uG * uG) * smoothstep(0., .06, uG);
    c = mix(c, take(tB, tFlowB, uLateB, q, uFitB, uKb, uLodB, 0., uPB, w, uDeepB), m);
  }
  /* changing between computed and filmed: a ray crosses the window */
  float x = (q.x + q.y * .42) * uRes.y, edge = mix(-1., 1., uWipe) * (uRes.x * .5 + uRes.y * .23), s = edge - x, a = clamp(s + .5, 0., 1.) * uFade, ray = uWipe > 0. && uWipe < 1. ? exp(-abs(s) / (uRes.y * .0016)) + .30 * exp(-abs(s) / (uRes.y * .022)) : 0.;
  c = sqrt(c) + (h12(gl_FragCoord.xy + fract(uT) * 61.) - .5) / 255.; o = vec4(c * a + ray, max(a, min(ray, 1.))); }`;

/** A picture, unpacked beside the page and already the right way up for the graphics card. */
const still = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error('missing ' + url); return createImageBitmap(await r.blob(), { imageOrientation: 'flipY', colorSpaceConversion: 'none' }); };

export class Filmed {
  /** files: names of the eight takes. at: folder they are in. */
  constructor(host, files, at = '../assets/photo/') {
    this.files = files; this.dir = at; this.canvas = document.createElement('canvas'); this.canvas.className = 'filmed'; this.canvas.setAttribute('aria-hidden', 'true');
    Object.assign(this.canvas.style, { position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', visibility: 'hidden' }); host.append(this.canvas);
    const gl = this.gl = context(this.canvas, { alpha: true, premultipliedAlpha: true, powerPreference: 'default' }); this.show = new Program(gl, SHOW);
    this.none = texture(gl, null, { w: 1, h: 1, data: new Uint8Array([0, 0, 0, 255]) }); this.takes = []; this.flow = FLOW.map(({ map }) => { const d = new Uint8Array(16 * 9 * 4); map.forEach((v, i) => { d[i * 4] = Math.min(255, Math.round(v / 1000 * 255)); d[i * 4 + 3] = 255; }); return texture(gl, null, { w: 16, h: 9, data: d }); }); this.on = false; this.k = 0; this.bar = [0, 0, 0, 0]; this.vel = 0;
  }
  /** The whole window is film: whatever lies underneath need not be drawn. */
  get covers() { return this.on && this.k >= 1; }
  resize(w, h, pr) { pr = Math.min(pr, Math.sqrt(2.6e6 / (w * h))); this.canvas.width = Math.round(w * pr); this.canvas.height = Math.round(h * pr); const tall = h > w * 1.1; if (tall !== this.tall) { this.tall = tall; for (let i = 0; i < N; i++) this._drop(i); } }

  _drop(i) { const x = this.takes[i]; if (!x) return; x.gone = true; x.v.removeAttribute('src'); x.v.load(); if (x.tex) this.gl.deleteTexture(x.tex.tex); this.takes[i] = null; }
  /** A take starts as the photograph it was made from, and moves as soon as its film is there. */
  _take(i) {
    if (this.takes[i]) return this.takes[i];
    const { gl } = this, name = this.files[i], end = this.tall ? '-tall' : '', v = document.createElement('video'), x = this.takes[i] = { v, tex: null, film: false, at: -1, busy: 0 };
    const put = (src) => { if (x.gone) return; const flip = src === v; if (x.tex) x.tex.update(src, flip); else x.tex = texture(gl, src, { mip: true, flip }); x.tex.w = src.videoWidth || src.width; x.tex.h = src.videoHeight || src.height; };
    x.first = still(`${this.dir}${name.replace(/^fly-\d+-/, 'f-')}${end}.webp`).then((b) => { if (!x.film) put(b); b.close(); }).catch(() => {});
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = `${this.dir}${name}${end}.mp4`;
    const got = () => { if (x.gone || v.readyState < 2) return; put(v); x.film = true; x.at = v.currentTime; x.busy = 0; };
    v.addEventListener('seeked', got); v.addEventListener('loadeddata', got);
    /* some phones only load a film once it has been asked to play */
    setTimeout(() => { if (!x.gone && v.readyState < 2) v.play().then(() => v.pause()).catch(() => {}); }, 900);
    return x;
  }
  /** Which moment of take i belongs to this S. */
  _time(i, S) { if (S > gate(N - 1)[0] && i === 0) return 0; const a = Math.max(0, gate(i - 1)[0]), b = gate(i)[1]; return clamp((S - a) / (b - a), 0, 1); }
  _aim(i, S) {
    const x = this._take(i), { v } = x, now = performance.now(), { pace } = FLOW[i], last = x.last || 120, want = this._time(i, S) * last, p = clamp(want / last * pace.length - .5, 0, pace.length - 1.001), k = Math.floor(p);
    /* the rate changes a little in the course of a take */
    x.late = clamp(want - (x.film ? x.at * FPS - .5 : 0), -3, 3) * lerp(pace[k], pace[k + 1], p - k) / 100;
    if (!x.film || !v.duration || x.busy && now - x.busy < 700) return x; x.last = Math.floor(v.duration * FPS + .01) - 1;
    /* finding a picture takes about 30 milliseconds, so ask for the one that will be right by then. The virtual clock waits instead */
    const t = (Math.round(clamp(want + (CAP ? 0 : this.vel * .03 * last / 1.4), 0, last)) + .5) / FPS; if (Math.abs(t - x.at) > .4 / FPS) { x.busy = now; v.currentTime = t; } return x;
  }

  /** Everything this S needs is loaded and may be shown. */
  async open(S) { const i = Math.floor(clamp(S, 0, 7.999)); await Promise.all([this._take(i).first, warm()]); const x = this._take(i); for (let k = 0; k < 100 && !x.tex; k++) await new Promise((r) => setTimeout(r, 50)); return !!x.tex; }
  async set(on, S) { if (on && !(await this.open(S))) return false; this.on = on; return true; }

  /** For filming the films: comes back when the takes on screen show the picture they were asked for. */
  async settle() { for (const i of this.shown || []) { const x = this._take(i); for (let k = 0; k < 500 && (!x.film || x.busy || Math.abs(x.late) > .75); k++) { this._aim(i, this._S); await new Promise((q) => setTimeout(q, 4)); } } }
  /** Once per frame. look: where the pointer pulls, -1 to 1. */
  step(dt, S, look) {
    const { gl } = this, slow = calm(); this.k = clamp(this.k + (this.on ? 1 : -1) * dt / (slow ? .32 : .95), 0, 1); const seen = this.k > 0;
    this.canvas.style.visibility = seen ? '' : 'hidden'; if (!seen && !this.on) { this._S = S; return; }
    S = clamp(S, 0, 7.9999); const v = clamp((S - (this._S ?? S)) / Math.max(dt, .004), -1.6, 1.6); this._S = S; this.vel += (v - this.vel) * (1 - Math.exp(-dt * 9));
    let i = 0; while (i < N - 1 && S >= gate(i)[1]) i++; const [a, b] = gate(i), g = clamp((S - a) / (b - a), 0, 1), next = (i + 1) % N;
    /* the neighbours first, so that whoever turns round finds them too */
    this._take(next); if (S - i < .1 && i) this._take(i - 1); for (let k = 0; k < N; k++) { const d = Math.min(Math.abs(k - i), N - Math.abs(k - i)); if (d > 2) this._drop(k); }
    const A = this._aim(i, S), B = g > 0 ? this._aim(next, S) : null; this.shown = B ? [i, next] : [i]; if (!A.tex) return;
    const W = this.canvas.width, H = this.canvas.height, asp = W / H, fit = (t) => { const f = t.w / t.h, h = Math.max(1, asp / f) * 1.045; return [1 / (h * f), 1 / h]; }, kb = TINY ** (1 - g), open = B?.tex ? g : 0, fb = B?.tex ? fit(B.tex) : [1, 1], fa = fit(A.tex);
    /* a point of a picture, in window heights from the middle of the window */
    const goal = (n, f, t) => { const [x, y, x2 = x, y2 = y] = GOAL[n]; return [(lerp(x, x2, t) - .5) * (this.tall ? NARROW : 1) / f[0], (.5 - lerp(y, y2, t)) / f[1]]; };
    pass(gl, this.show, { tA: A.tex, tB: B?.tex || this.none, uRes: [W, H], uTurn: slow ? [0, 0] : [look.x, look.y], uDeepA: TINT[i], uDeepB: TINT[next], uFitA: fa, uFitB: fb, uPA: goal(i, fa, g), uPB: B?.tex ? goal(next, fb, 0) : [0, 0], uBar: this.bar, uKa: (kb / TINY) ** (.34 * (open > 0 ? 1 : 0)), uKb: kb, uLodB: B?.tex ? Math.max(0, Math.log2(B.tex.h * fb[1] / (H * kb))) : 0,
      uG: open, uPush: slow ? 0 : Math.abs(this.vel) * 86 / 60 * 1.5, tFlowA: this.flow[i], tFlowB: this.flow[next], uLateA: A.late, uLateB: B?.late || 0, uNarrow: this.tall ? 1 / NARROW : 1, uWipe: slow ? 1 : smooth(0, 1, this.k), uFade: slow ? this.k : 1, uT: performance.now() / 1000 % 100 });
  }
}
