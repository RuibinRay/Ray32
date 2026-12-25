/*
 * The gallery: one room drawn 32 times. The light map was baked once in Blender with three lamps in three colour
 * channels (this room, the one before, the one after), so any room can be any colour: own * r + before * g + after * b.
 * Units are metres, y up, the walk goes along -z.
 */
import { play } from '../engine/alive.js';
import { THREE } from '../engine/three.js';
import { unpack } from '../engine/older.js';
import { ROOMS, N } from '../data.js';
import { TINY } from './tiny.js';
import { roomColor, clamp, lerp, smooth, damp } from '../engine/math.js';

const TONE = `
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
/* the light in your hand: a small white lamp where the pointer is */
uniform vec4 uTorch;
vec3 torch(vec3 p, vec3 n){ vec3 d = uTorch.xyz - p; float r2 = dot(d, d); return vec3(1., .97, .92) * uTorch.w * max(dot(n, d) / sqrt(r2), 0.) / (.55 + r2 * 1.5); }
/* colours stay pure up to full brightness; only what is brighter than that leans to white, the way film does */
vec3 show(vec3 c, vec2 px){ float m = max(c.r, max(c.g, c.b)), t = m < .75 ? m : 1. - .25 * exp(-(m - .75) / .25); vec3 s = c * (t / max(m, 1e-5)); s = mix(s, vec3(1.), smoothstep(1., 3.6, m) * .85); s = mix(s * 12.92, 1.055 * pow(max(s, 0.), vec3(1. / 2.4)) - .055, step(.0031308, s)); return s + (hash(px) - .5) / 170.; }`;

export class Enfilade {
  constructor(renderer) {
    this.r = renderer; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(50, 1, 0.05, 400); this.ready = false; this.t = 0; this.videos = [];
    this.refl = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    this.u = { uRefl: { value: this.refl.texture }, uRes: { value: new THREE.Vector2(1, 1) }, uMirror: { value: 0 }, uLM: { value: null }, uScale: { value: 1 }, uT: { value: 0 }, uWhite: { value: 0 }, uEye: { value: new THREE.Vector3() }, uTorch: { value: new THREE.Vector4(0, 1.6, 0, 0) }, uGain: { value: 1.3 } };
  }

  async load(base = '') {
    const [m, tex] = await Promise.all([fetch(base + 'assets/home/room.json').then((r) => r.json()), new THREE.TextureLoader().loadAsync(base + 'assets/home/room.webp')]);
    tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = 8; tex.generateMipmaps = true; this.m = m; this.u.uLM.value = tex; this.u.uScale.value = m.scale;
    const n = N, col = (i) => (i < 0 ? [1, .05, .03] : i >= n ? [1.25, 1.25, 1.25] : roomColor(i)), k = (i) => (i < 0 || i >= n ? 1 : (i % 2 ? 0.80 : 1.04) * (1.02 - 0.30 * (0.2126 * col(i)[0] + 0.7152 * col(i)[1] + 0.0722 * col(i)[2])) + .10);
    this.color = (i) => col(i).map((v) => v * k(i));
    const own = new Float32Array(n * 3), prev = new Float32Array(n * 3), next = new Float32Array(n * 3), z = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { own.set(this.color(i), i * 3); prev.set(this.color(i - 1), i * 3); next.set(this.color(i + 1), i * 3); z[i * 2] = -i * m.pitch; z[i * 2 + 1] = -this.side(i); }
    const inst = (g) => { const b = new THREE.InstancedBufferGeometry(); for (const k in g.attributes) b.setAttribute(k, g.attributes[k]); if (g.index) b.setIndex(g.index); b.instanceCount = n; for (const [k, a, s] of [['aOwn', own, 3], ['aPrev', prev, 3], ['aNext', next, 3], ['aZ', z, 2]]) b.setAttribute(k, new THREE.InstancedBufferAttribute(a, s)); return b; };
    const base3 = new THREE.BufferGeometry(); base3.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m.pos), 3)); base3.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(m.uv), 2));
    const VS = `in vec3 position; in vec2 uv; in vec3 aOwn, aPrev, aNext; in vec2 aZ; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; out vec2 vUv; out vec3 vO, vP, vN, vW;
      void main(){ vUv = uv; vO = aOwn; vP = aPrev; vN = aNext; vec4 w = modelMatrix * vec4(position.x * aZ.y, position.y, position.z + aZ.x, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
    const raw = (vs, fs, more = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'precision highp float;\n' + vs, fragmentShader: 'precision highp float; out vec4 o;\n' + TONE + fs, uniforms: { ...this.u, ...(more.uniforms || {}) }, ...Object.fromEntries(Object.entries(more).filter(([k]) => k !== 'uniforms')) });
    this.raw = raw;
    const room = new THREE.Mesh(inst(base3), raw(VS, `in vec2 vUv; in vec3 vO, vP, vN, vW; uniform sampler2D uLM, uRefl; uniform vec2 uRes; uniform float uScale, uMirror, uGain, uWhite; uniform vec3 uEye;
      void main(){
        vec3 L = texture(uLM, vUv).rgb; L = L * L * uScale;
        vec3 c = (vO * L.r + vP * L.g + vN * L.b) * uGain;
        vec3 fn = cross(dFdx(vW), dFdy(vW)); fn /= max(length(fn), 1e-12); fn *= sign(dot(fn, uEye - vW)); if (uMirror < .5) c += torch(vW, fn) * (.35 + L.r);
        bool ground = abs(vW.y) < .004;
        if (ground) {
          if (uMirror > .5) discard;
          vec3 v = vW - uEye; float d = length(v), cosi = abs(v.y) / d, F = .045 + .62 * pow(1. - cosi, 3.2);
          vec2 s = gl_FragCoord.xy / uRes; float lod = 2.1 + clamp(d * .05, 0., 1.4); vec2 e = exp2(lod) / uRes * .8; float a = hash(gl_FragCoord.xy) * 6.283; vec2 r1 = vec2(cos(a), sin(a)) * e, r2 = vec2(-r1.y, r1.x);
          vec3 R = (textureLod(uRefl, s + r1, lod).rgb + textureLod(uRefl, s - r1, lod).rgb + textureLod(uRefl, s + r2, lod).rgb + textureLod(uRefl, s - r2, lod).rgb) * .25;
          c = c * (1. - F * .8) + R * F;
          /* the white ray passes above: it leaves a line of light on the floor */
          float x = vW.x; c += vec3(1.) * (exp(-x * x * 900.) * .30 + exp(-x * x * 26.) * .055);
        }
        c = mix(c, vec3(1.6), uWhite);
        o = vec4(uMirror > .5 ? c : show(c, gl_FragCoord.xy), 1.);
      }`, { side: THREE.DoubleSide }));
    room.frustumCulled = false; room.renderOrder = 0; this.shell = room.geometry; this.VS = VS;
    /* the lamp in the ceiling */
    const g = 0.42, lw = m.W - 2 * g - 1.2, ld = m.D - 2 * g - 1.0, y = m.H - 0.26 - 0.004; const lp = new THREE.BufferGeometry();
    lp.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-lw / 2, y, -(m.D - ld) / 2, lw / 2, y, -(m.D - ld) / 2, lw / 2, y, -(m.D + ld) / 2, -lw / 2, y, -(m.D - ld) / 2, lw / 2, y, -(m.D + ld) / 2, -lw / 2, y, -(m.D + ld) / 2]), 3)); lp.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(12), 2));
    const lamp = new THREE.Mesh(inst(lp), raw(VS, `in vec3 vO; uniform float uMirror, uWhite; void main(){ vec3 c = mix(vO * 2.6 + .35, vec3(2.4), uWhite); o = vec4(uMirror > .5 ? c : show(c, gl_FragCoord.xy), 1.); }`, { side: THREE.DoubleSide })); lamp.frustumCulled = false; lamp.renderOrder = 1;
    /* the slab above the hanging ceiling, seen through the slot around it */
    const sl = new THREE.BufferGeometry(), a0 = m.W / 2, y1 = m.H - .002; sl.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-a0, y1, 0, a0, y1, 0, a0, y1, -m.D, -a0, y1, 0, a0, y1, -m.D, -a0, y1, -m.D]), 3)); sl.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(12), 2));
    const slab = new THREE.Mesh(inst(sl), raw(VS, `in vec3 vO; uniform float uMirror, uWhite, uGain; void main(){ vec3 c = mix(vO * .40 * uGain, vec3(1.6), uWhite); o = vec4(uMirror > .5 ? c : show(c, gl_FragCoord.xy), 1.); }`, { side: THREE.DoubleSide })); slab.frustumCulled = false; slab.renderOrder = 1;
    /* daylight behind the last room */
    const end = new THREE.Mesh(new THREE.PlaneGeometry(m.W * 2, m.H * 2), raw('in vec3 position; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; void main(){ gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.); }', 'uniform float uMirror; void main(){ vec3 c = vec3(2.6); o = vec4(uMirror > .5 ? c : show(c, gl_FragCoord.xy), 1.); }', { side: THREE.DoubleSide })); end.position.set(0, m.H / 2, -n * m.pitch - 0.4); end.renderOrder = 1; this.end = end;
    this.world = new THREE.Group(); this.world.add(room, slab, lamp, end); this.scene.add(this.world);

    /* the white ray */
    const ray = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), raw(`in vec3 position; in vec2 uv; uniform mat4 viewMatrix, projectionMatrix; uniform vec3 uEye; out vec2 vU;
      void main(){ float z = mix(uEye.z - .35, uEye.z - 260., uv.y * uv.y); vec3 p = vec3(0., .86, z); vec3 side = normalize(cross(vec3(0., 0., -1.), p - uEye)); float w = .06 + .0011 * (uEye.z - z); p += side * position.x * 2. * w; vU = vec2(position.x * 2., (uEye.z - z)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      `in vec2 vU; uniform float uWhite; void main(){ float x = abs(vU.x), a = smoothstep(.22, .10, x) + exp(-x * x * 9.) * .35; a *= smoothstep(1., .72, x) * smoothstep(.4, 1.6, vU.y) * (1. - uWhite); o = vec4(vec3(1.) * a, a); }`, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthWrite: false, side: THREE.DoubleSide }));
    ray.geometry = new THREE.PlaneGeometry(1, 1, 1, 60); ray.frustumCulled = false; ray.renderOrder = 5; this.ray = ray; this.scene.add(ray);

    this.screens(base); this.base = base; this.plaster = {}; fetch(base + 'assets/home/sculpt/index.json').then((r) => r.json()).then((j) => { this.sculpt = j; for (let k = 0; k < 3; k++) this._cast(k); }).catch(() => {}); this.ready = true;
  }

  /* the sculptures: shape, light and normals in one small file each, fetched a few rooms ahead */
  async _cast(i) {
    if (this.plaster[i] || !this.sculpt) return; this.plaster[i] = { state: 1 }; const id = ROOMS[i].id, q = this.sculpt.at[id]; if (!q) return;
    const { buffer: buf } = await unpack(await fetch(`${this.base}assets/home/sculpt/${id}.bin`), 'gzip'), n = q.n;
    const p0 = new Uint16Array(buf, 0, n * 3), d = new Uint16Array(buf, n * 6, q.t), c0 = new Uint8Array(buf, n * 6 + q.t * 2, n * 3), n0 = new Int8Array(buf, n * 9 + q.t * 2, n * 3);
    const pos = new Uint16Array(n * 4), col = new Uint8Array(n * 4), nor = new Int8Array(n * 4), idx = new Uint16Array(q.t);
    for (let k = 0; k < 3; k++) for (let j = 0, a = 0, b = 0, c = 0; j < n; j++) { pos[j * 4 + k] = a = (a + p0[k * n + j]) & 65535; col[j * 4 + k] = b = (b + c0[k * n + j]) & 255; nor[j * 4 + k] = c = ((c + n0[k * n + j]) << 24) >> 24; }
    for (let j = 0, top = 0; j < q.t; j++) { idx[j] = top + 1 - d[j]; if (idx[j] > top) top = idx[j]; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(col, 4, true)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const V = (a) => ({ value: new THREE.Vector3(...a) }), mesh = new THREE.Mesh(g, this.raw(`in vec4 position, color, normal; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; uniform vec3 uLo, uHi; uniform vec2 uAt; out vec3 vL, vN, vW;
      void main(){ vec3 b = mix(uLo, uHi, position.xyz); if (b.z < .02) b.z = -.001; vec4 w = modelMatrix * vec4(b.x * uAt.y, b.z, -b.y + uAt.x, 1.); vW = w.xyz; vL = color.rgb; vN = vec3(normal.x * uAt.y, normal.z, -normal.y); gl_Position = projectionMatrix * viewMatrix * w; }`,
      `in vec3 vL, vN, vW; uniform vec3 uO, uP, uX, uEye; uniform float uSc, uGain, uMirror, uWhite, uIn; void main(){ if (uMirror > .5 && vW.y > 0.) discard; vec3 L = vL * vL * uSc, n = normalize(vN); vec3 c = (uO * L.r + uP * L.g + uX * L.b) * uGain * 1.10; if (uMirror < .5) c += torch(vW, n) * 1.7;
        c = mix(c, vec3(1.6), uWhite); o = vec4(uMirror > .5 ? c : show(c, gl_FragCoord.xy), 1.) * uIn; }`,
      { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, uniforms: { uLo: V(q.lo), uHi: V(q.hi), uAt: { value: new THREE.Vector2(-i * this.m.pitch, -this.side(i)) }, uO: V(this.color(i)), uP: V(this.color(i - 1)), uX: V(this.color(i + 1)), uSc: { value: this.sculpt.scale }, uIn: { value: 0 } } }));
    mesh.frustumCulled = false; mesh.renderOrder = 3; this.world.add(mesh); this.plaster[i] = { state: 2, mesh };
  }

  /* what is playing on the walls */
  side(i) { return i % 2 ? 1 : -1; }
  screens(base) {
    const m = this.m; this.sw = 2.5; this.sh = this.sw * 0.625; const M = 0.55; this.screen = [];
    const geo = new THREE.PlaneGeometry(this.sw + 2 * M, this.sh + 2 * M);
    const blank = new THREE.DataTexture(new Uint8Array([20, 20, 22, 255]), 1, 1); blank.needsUpdate = true; this.blank = blank;
    /* until its own picture has come, every wall shows a tiny one, out of focus: all 32 are in one texture that is part of the script */
    const tiny = { value: blank }, img = new Image(); img.src = TINY; img.decode().then(() => { const t = new THREE.Texture(img); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; tiny.value = t; }, () => {});
    for (let i = 0; i < N; i++) {
      const mat = this.raw(`in vec3 position; uniform mat4 modelMatrix, viewMatrix, projectionMatrix; out vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.); }`,
        `in vec2 vP; uniform sampler2D uTex; uniform vec2 uHalf; uniform float uOn, uMirror, uWhite, uHot; uniform vec3 uCol; uniform sampler2D uTiny; uniform vec2 uCell;
         vec3 lin(vec3 c){ return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
         vec3 at(vec2 p){ return texture(uTiny, (uCell + clamp(p, vec2(.5), vec2(31.5, 19.5)) / vec2(32., 20.)) / vec2(8., 4.)).rgb; }
         vec3 soft(vec2 uv){ vec2 p = uv * vec2(32., 20.) - .5, i = floor(p), f = p - i, e = 1. - f, a = e * e * e / 6., b = 2. / 3. - .5 * f * f * (2. - f), d = f * f * f / 6., g = a + b, h = i - .5 + b / g, k = i + 1.5 + d / (1. - g);
           return mix(mix(at(k), at(vec2(h.x, k.y)), g.x), mix(at(vec2(k.x, h.y)), at(h), g.x), g.y); }
         void main(){ vec2 q = abs(vP) - uHalf; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.);
           if (d < 0.) { vec2 uv = vP / uHalf * .5 + .5; vec3 c = texture(uTex, uv).rgb, l = lin(c); if (uOn < .996) l = mix(lin(soft(uv)), l, uOn); l *= 1. + .10 * uHot; l = mix(l, vec3(1.6), uWhite);
             c = mix(l * 12.92, 1.055 * pow(max(l, 0.), vec3(1. / 2.4)) - .055, step(.0031308, l)); o = vec4(uMirror > .5 ? l : c, 1.); }
           else { vec2 p2 = abs(vP + vec2(0., .07)) - uHalf; float s = length(max(p2, 0.)); float a = .50 * exp(-s * 6.5) + .18 * exp(-s * 22.); o = vec4(uCol * .12, a * (1. - uWhite) * (1. - uMirror)); } }`,
        { transparent: true, depthWrite: false, uniforms: { uTex: { value: blank }, uHalf: { value: new THREE.Vector2(this.sw / 2, this.sh / 2) }, uOn: { value: 0 }, uTiny: tiny, uCell: { value: new THREE.Vector2(i % 8, 3 - Math.floor(i / 8)) }, uHot: { value: 0 }, uCol: { value: new THREE.Vector3(...this.color(i)) } } });
      const s = new THREE.Mesh(geo, mat); const panel = (m.W - m.DW) / 2; s.position.set(this.side(i) * (m.DW / 2 + panel / 2 - 0.02), 1.78, -i * m.pitch - m.D + 0.045); s.renderOrder = 2; this.world.add(s); this.screen.push({ mesh: s, i, base, state: 0 });
    }
  }
  _poster(s) {
    if (s.state) return; s.state = 1; const img = new Image(), done = () => { const t = new THREE.Texture(img); t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true; s.poster = t; s.state = 2; };
    img.src = `${s.base}assets/previews/${ROOMS[s.i].id}.jpg`; img.decode().then(done, () => { s.state = 3; });          // unpacked in the background, not in the frame that shows it first
  }
  /**
   * What the first steps need, done while people still look at the prism: shaders side by side, then one picture after the
   * other, then one drawing that nobody sees. Without it a first visit stumbles for a third of a second at the threshold.
   */
  async ahead(target, others) {
    const r = this.r, turn = () => new Promise((ok) => requestAnimationFrame(ok)), cook = () => Promise.all([[this.scene, this.cam], [this.bones, this.cam], ...others].map(([s, c]) => r.compileAsync(s, c)));
    for (let k = 0; k < 5; k++) { this._cast(k); this._poster(this.screen[k]); } this._film(false); await cook(); if (this.walked) return; await turn(); r.initTexture(this.u.uLM.value);
    for (const s of this.screen.slice(0, 5)) { for (let i = 0; i < 400 && s.state === 1; i++) await turn(); if (this.walked) return; await turn(); if (s.poster) r.initTexture(s.poster); }
    this._film(false); await cook(); await turn(); if (this.walked) return; this.update(1 / 60, -1, null, true); this.render(target); this.walked = false; r.setRenderTarget(null);
  }
  _play(i) {
    /* three players are enough: the room you are in and its neighbours */
    let v = this.videos.find((q) => q.i === i); if (v) return v;
    if (this.videos.length < 3) { const e = document.createElement('video'); Object.assign(e, { muted: true, loop: true, playsInline: true, crossOrigin: 'anonymous', preload: 'auto' }); const t = new THREE.VideoTexture(e); t.colorSpace = THREE.NoColorSpace; v = { e, t, i: -1 }; this.videos.push(v); }
    else v = this.videos.filter((q) => Math.abs(q.i - this.near) > 1).sort((a, b) => Math.abs(b.i - this.near) - Math.abs(a.i - this.near))[0];
    if (!v) return null; v.i = i; v.since = v.t.version; v.e.src = `${this.screen[i].base}assets/previews/${ROOMS[i].id}.mp4`; play(v.e); return v;
  }

  /** low: the height the picture is composed for. Below it there is only more floor, for a phone whose address bar has slid away. */
  resize(w, h, pr, low = h) { this.w = w; this.h = h; this.low = low; const W = Math.round(w * pr), H = Math.round(h * pr); this.u.uRes.value.set(W, H); this.refl.setSize(Math.max(2, W >> 1), Math.max(2, H >> 1)); this.portrait = h > w; this.under = 0.589; /* upright, a picture ends at this share of the window's height */ }

  /**
   * t: 0 is standing in room 0, 31 in the last one, 32 in the light behind it. look: pointer, -1 to 1.
   * The page scrolls on a little after that. The camera must not: behind the light there is nothing, and nothing is black.
   */
  update(dt, t, look, still = false) {
    const raw = t; t = clamp(t, 0, N); const m = this.m, i = clamp(Math.floor(t), 0, N - 1), f = clamp(t - i, 0, 2), near = clamp(Math.round(t), 0, N - 1); this.near = near;
    const e = f < 1 ? lerp(f, smooth(0, 1, f), 0.72) : f, z = -(i + e) * m.pitch - 0.18, aspect = this.w / this.low;
    this.lx = damp(this.lx ?? 0, look?.x ?? 0, 3.2, dt); this.ly = damp(this.ly ?? 0, look?.y ?? 0, 3.2, dt);
    /* lean towards the picture when standing still, back to the axis on the way. Upright, the X-ray turns to the plaster on the other side: the picture is gone then */
    this.turned = damp(this.turned ?? 0, this.portrait && this.through ? 1 : 0, 4.5, dt); const way = 1 - 2 * this.turned, s0 = way * this.side(i), s1 = way * this.side(Math.min(i + 1, N - 1)), stand = (a) => 1 - smooth(0.04, 0.42, a), lean = s0 * stand(f) + s1 * (1 - smooth(0.04, 0.42, 1 - Math.min(f, 1)));
    /* a doorway is 1.2 m to each side: a camera that steps further than that walks through the wall beside it, so upright it steps a little and turns more */
    this.arrive = this.led ? 1 : damp(this.arrive ?? 0, raw > -0.001 ? 1 : 0, raw > -0.001 ? 1.7 : 30, dt); const Q = this.lens ?? (this.portrait ? [0.98, 0.255] : [0.34, 0.035]), amt = Q[0] * this.arrive, yaw = Q[1] * this.arrive, last = clamp(N - t); const L = lean * Math.min(1, last);
    this.cam.fov = this.portrait ? 62 : aspect < 1.35 ? 58 : 50; this.cam.aspect = aspect; if (this.low < this.h) this.cam.setViewOffset(this.w, this.low, 0, 0, this.w, this.h); else this.cam.clearViewOffset();
    const lk = this.arrive; this.cam.position.set(L * amt + this.lx * 0.22 * lk, 1.6 + this.ly * 0.10 * lk, z); this.cam.rotation.set(this.ly * 0.02 * lk - Math.abs(L) * this.turned * 0.21, -L * yaw - this.lx * 0.045 * lk, 0, 'YXZ'); this.cam.updateMatrixWorld();
    this.u.uEye.value.copy(this.cam.position); this.u.uT.value += dt; this.u.uWhite.value = smooth(N - 0.55, N + 0.35, raw);
    /* the torch hangs in the air between you and the far wall */
    const T = this.u.uTorch.value, reach = 2.75, h = Math.tan(this.cam.fov * Math.PI / 360) * reach, on = look && look.on && !still ? 1 : 0; this.tx = damp(this.tx ?? 0, look?.x ?? 0, 9, dt); this.ty = damp(this.ty ?? 0, look?.y ?? 0, 9, dt);
    { const v = new THREE.Vector3(this.tx * h * aspect, this.ty * h, -reach).applyMatrix4(this.cam.matrixWorld); T.set(v.x, v.y, v.z, T.w); } T.w = this.tw = damp(this.tw ?? 0, on * 0.9, 4, dt);
    for (let k = near - 1; k <= near + 4; k++) if (k >= 0 && k < N) this._cast(k);
    for (const k in this.plaster) { const p = this.plaster[k]; if (!p.mesh) continue; const d = k - t; p.mesh.visible = d > -1.1 && d < 7; const f = p.mesh.material.uniforms.uIn; f.value = damp(f.value, 1, 6, dt); }
    for (const s of this.screen) { const d = s.i - t; s.mesh.visible = d > -1.3 && d < 7; if (d > -2 && d < 5) this._poster(s); const on = s.state === 2 ? 1 : 0; const u = s.mesh.material.uniforms; u.uOn.value = damp(u.uOn.value, on, 5, dt); let tex = s.poster || this.blank;
      if (!still && Math.abs(s.i - near) <= 1 && s.state === 2) { const v = this._play(s.i); if (v && v.i === s.i && v.e.readyState >= 2 && (v.e.requestVideoFrameCallback ? v.t.version > v.since : v.e.currentTime > 0)) tex = v.t; /* not before the film has really shown something: a phone that saves power has no picture of it, and that would be a black one */ } u.uTex.value = tex; u.uHot.value = damp(u.uHot.value, this.hot === s.i ? 1 : 0, 8, dt); }
  }
  /** What the X-ray shows, in words. */
  facts(i) { const s = this.sculpt?.at?.[ROOMS[i].id]; return `${(this.m.pos.length / 9).toLocaleString('en')} triangles and one picture of light make this room and all the others.${s ? ` The plaster has ${(s.t / 3).toLocaleString('en')} more.` : ''}`; }
  /** Screen rectangle of a room's picture, in css pixels, for clicks and page transitions. */
  rect(i) { const s = this.screen?.[i]; if (!s) return null; const v = new THREE.Vector3(), p = []; for (const [x, y] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { v.set(x * this.sw / 2, y * this.sh / 2, 0).applyMatrix4(s.mesh.matrixWorld).project(this.cam); p.push([(v.x * .5 + .5) * this.w, (.5 - v.y * .5) * this.h]); } const X = p.map((q) => q[0]), Y = p.map((q) => q[1]); return { x: Math.min(...X), y: Math.min(...Y), w: Math.max(...X) - Math.min(...X), h: Math.max(...Y) - Math.min(...Y) }; }

  render(target = null) {
    const r = this.r; this.walked = true;
    /* the mirror image in the floor */
    this.u.uMirror.value = 1; this.ray.visible = false; this.world.scale.y = -1; this.world.updateMatrixWorld(true); this.u.uRefl.value = null; r.setRenderTarget(this.refl); r.setClearColor(0x000000, 1); r.clear(); r.render(this.scene, this.cam);
    this.world.scale.y = 1; this.world.updateMatrixWorld(true); this.u.uMirror.value = 0; this.ray.visible = true; this.u.uRefl.value = this.refl.texture; r.setRenderTarget(target); r.clear(); r.render(this.scene, this.cam);
    if (this.fx > 0.004) this._film();
  }

  /* hold X: the same rooms as one X-ray film. Every triangle of every room, and nothing hides anything. */
  _film(draw = true) {
    if (!this.bones) {
      const line = (vs, fs, uniforms = {}) => this.raw(vs, 'uniform float uFx; uniform vec3 uEye; uniform vec2 uRes; float low(){ return smoothstep(.02, .34, gl_FragCoord.y / uRes.y) * .86 + .14; } ' + fs, { wireframe: true, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide, uniforms });
      this.u.uFx = { value: 0 }; this.line = line; this.bones = new THREE.Scene();
      const veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.raw('in vec3 position; void main(){ gl_Position = vec4(position.xy, 0., 1.); }', 'uniform float uFx; void main(){ o = vec4(vec3(.016, .021, .033) * uFx, uFx); }', { transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
      const shell = new THREE.Mesh(this.shell, line(this.VS, 'in vec3 vO, vW; void main(){ float d = length(vW - uEye); o = vec4(mix(vec3(.50, .70, 1.), vO, .45) * (.62 * exp(-d * .055) + .04) * uFx * low(), 1.); }'));
      veil.renderOrder = 0; shell.renderOrder = 1; veil.frustumCulled = shell.frustumCulled = false; this.bones.add(veil, shell);
    }
    this.u.uFx.value = this.fx ?? 0;
    for (const k in this.plaster) {
      const p = this.plaster[k]; if (!p.mesh) continue;
      if (!p.wire) { const u = p.mesh.material.uniforms; p.wire = new THREE.Mesh(p.mesh.geometry, this.line(p.mesh.material.vertexShader.replace('precision highp float;\n', ''), 'in vec3 vW; uniform vec3 uO; void main(){ float d = length(vW - uEye); o = vec4(mix(vec3(.60, .80, 1.), uO, .35) * .115 * exp(-d * .05) * uFx * (low() * .6 + .4), 1.); }', { uLo: u.uLo, uHi: u.uHi, uAt: u.uAt, uO: u.uO })); p.wire.frustumCulled = false; p.wire.renderOrder = 2; this.bones.add(p.wire); }
      p.wire.visible = p.mesh.visible;
    }
    if (draw) this.r.render(this.bones, this.cam);
  }
}
