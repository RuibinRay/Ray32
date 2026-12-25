/*
 * X-RAY: a ninja, and who is under the mask.
 * Every head is drawn up to three times a frame: with the hood, without it, and as bone on film. A small fluid carries
 * two more pictures, "how open is it here" and "how deep do we look here", and the last pass uses those to choose
 * between the three heads, pixel by pixel. Because the fluid moves, the edge of the hole behaves like smoke.
 */
import { calm, warming, CAP } from '../engine/stage.js';
import { room, start, el } from '../engine/frame.js';
import { THREE, world } from '../engine/three.js';
import { GLSL } from '../engine/gl.js';
import { clamp, damp, smooth, lerp, rng, noise } from '../engine/math.js';
import { Quad, Smoke } from './x-ray/smoke.js';
import { PEOPLE, EYE, load, painted, film, eyeball, shared } from './x-ray/cast.js';
import { NINJAS } from '../photos.js';

const BG = '#ea4022', DIST = 11;

start(async () => {
  window.__ready = false; const cover = warming();
  const { ui, sound, hint } = room();
  const { stage, renderer, scene, camera } = world({ fov: 20, near: 4, far: 20, shadows: true, antialias: false, tone: THREE.NoToneMapping, budget: 3.4, min: 0.4 });
  stage.canvas.setAttribute('role', 'img'); stage.canvas.setAttribute('aria-label', 'A ninja in a black hood. Where the pointer is, the hood turns to smoke and shows the person underneath.');
  const P = stage.pointer, rnd = rng(7); renderer.debug.checkShaderErrors = false; if (!CAP) stage.canvas.style.opacity = 0;
  renderer.setClearColor(0x000000, 0); renderer.shadowMap.type = THREE.VSMShadowMap;

  /* ---- light: one big window on the left, a cool strip behind on the right, and the red room all around */
  {
    const env = new THREE.Scene(), box = (w, h, x, y, z, c, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m); };
    const wall = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(BG).multiplyScalar(0.30), side: THREE.BackSide })); env.add(wall);
    box(5, 6, -6.5, 5, 7, '#fff2e6', 7.5); box(1.6, 8, 8, 2.5, -2.5, '#ffe9df', 9); box(1.2, 7, -8, 1, -4, '#ffd9cc', 4); box(12, 12, 0, -9, 0, '#1c0a07', 1);
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(env, 0.02).texture; scene.environmentIntensity = 0.80;
  }
  const key = new THREE.SpotLight('#fff0e2', 520, 0, 0.34, 0.9, 2); key.position.set(-5.2, 5.4, 8.4); key.target.position.set(0, -0.25, 0); key.castShadow = true; key.shadow.mapSize.set(1536, 1536); key.shadow.camera.near = 6; key.shadow.camera.far = 16; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.022; key.shadow.radius = 4; key.shadow.blurSamples = 12; scene.add(key, key.target);
  const rim = new THREE.DirectionalLight('#ffd6c9', 3.2); rim.position.set(6, 2.4, -4.5); const rim2 = new THREE.DirectionalLight('#ff8a70', 1.5); rim2.position.set(-6, 0.5, -4); const fill = new THREE.DirectionalLight('#ffe9e2', 0.45); fill.position.set(5, 1.5, 7); scene.add(rim, rim2, fill);

  /* ---- the cast */
  const bust = new THREE.Group(), head = new THREE.Group(), body = new THREE.Group(); bust.add(head, body); scene.add(bust);
  const cast = new Array(PEOPLE.length).fill(null);

  function assemble(p, geo) {
    const lid = { value: new THREE.Vector4(p.lid, 0.40, 0, 0) }, parts = [], flap = [];
    const add = (name, mat, where, layers, g = geo[name]) => { if (!g) return null; const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = !layers.includes('x') || layers.length > 1; m.visible = false; parts.push({ m, layers, where }); where.add(m); return m; };
    const cotton = painted('cloth', { a: '#0b0a0c', specularIntensity: 0.4, sheen: 0.34, sheenColor: new THREE.Color('#4c4548'), sheenRoughness: 0.6, bump: 1 });
    const skin = p.cat ? painted('fur', { a: p.skin, b: p.blush, sheen: 0.7, sheenColor: new THREE.Color('#ffb070'), sheenRoughness: 0.5, bump: 0.8, sss: 0.5 }) : painted(p.stubble ? 'stubble' : 'skin', { a: p.skin, b: p.blush, k: p.freckle, sss: 1, bump: 1, specularIntensity: 0.75, sheen: 0.25, sheenColor: new THREE.Color('#ffc9b0'), sheenRoughness: 0.35 });
    const lidMat = p.cat ? painted('fur', { a: p.skin, b: p.blush, c: '#2a1208', sss: 0.5, lid, bump: 0.5 }) : painted('skin', { a: p.skin, b: p.blush, k: p.freckle, c: p.id === 'one' ? '#5a2412' : '#1c0f0a', sss: 1, lid });
    add('hood', cotton, head, 'a'); add('knot', cotton, head, 'a'); add('jacket', cotton, body, 'ab'); add('skin', skin, head, 'ab');
    const brow = add('brow', painted('tash', { a: p.brow, b: p.brow, roughness: 0.7 }), head, 'ab');
    add('lips', painted('plain', { a: p.lips, roughness: p.lipRough, sss: 0.6, clearcoat: p.id === 'two' ? 0.7 : 0.15, clearcoatRoughness: 0.25 }), head, 'b');
    add('hair', painted(p.id === 'two' ? 'grey' : 'hair', { a: p.hair, b: p.hair2, sheen: 0.5, sheenColor: new THREE.Color(p.hair2), sheenRoughness: 0.35, bump: 1.4 }), head, 'b');
    add('ties', painted('foam', { a: '#ffd23a', roughness: 0.9 }), head, 'b'); add('curl', painted('foam', { a: '#ff7fb2', roughness: 0.95, sheen: 0.4, sheenColor: new THREE.Color('#ffd0e4') }), head, 'b');
    add('tash', painted('tash', { a: p.hair, b: p.hair2, roughness: 0.42, bump: 1.2 }), head, 'b'); add('plaster', painted('foam', { a: '#ffd84a', roughness: 0.7, bump: 0.3 }), head, 'b');
    add('rings', new THREE.MeshPhysicalMaterial({ color: '#ffc45a', metalness: 1, roughness: 0.18 }), head, 'b'); add('nose', painted('plain', { a: '#d5786e', roughness: 0.38, sss: 0.6 }), head, 'b'); add('whisk', new THREE.MeshPhysicalMaterial({ color: '#fff8ee', roughness: 0.4 }), head, 'b');
    if (geo.pins) add('pins', new THREE.MeshPhysicalMaterial({ color: '#d9d9de', metalness: 1, roughness: 0.25 }), head, 'b');
    /* eyes */
    const eyes = []; const ball = eyeball(p); ball.userData.u.uLid = lid;
    for (const s of [-1, 1]) {
      const g = new THREE.SphereGeometry(EYE.r, 56, 40), m = add('eye', ball.clone(), head, 'ab', g); m.position.set(s * EYE.x, EYE.y, EYE.z); m.material.onBeforeCompile = ball.onBeforeCompile; m.material.customProgramCacheKey = ball.customProgramCacheKey; m.castShadow = false; eyes.push(m);
      const lg = new THREE.SphereGeometry(EYE.r + 0.012, 72, 56), n = lg.attributes.position.count; const ao = new Uint8Array(n * 4).fill(205); lg.setAttribute('ao', new THREE.BufferAttribute(ao, 4, true)); lg.translate(s * EYE.x, EYE.y, EYE.z); const l = add('lid', lidMat, head, 'ab', lg); l.castShadow = false;
    }
    /* bone, and what is on their mind */
    const veil = film(0.020, 0.085, 2.2), bone = film(0.045, 0.62, 1.8), metal = film(0.75, 0.5), dense = film(0.42, 1.1, 1.3), solid = film(0.85, 1.2, 1.2);
    add('skull', bone, head, 'x'); add('spine', bone, body, 'x'); add('skin', veil, head, 'x'); add('jacket', veil, body, 'x'); add('pins', metal, head, 'x'); add('rings', metal, head, 'x');
    const mind = new THREE.Group(); head.add(mind); add('slice', dense, mind, 'x'); add('crust', solid, mind, 'x'); add('bits', solid, mind, 'x');
    return { p, parts, eyes, lid, brow, mind, ball };
  }
  /* the paint is some twenty shaders: they are compiled side by side while the page goes on, and only then does anybody step in */
  const want = (i) => (cast[i] ||= load(PEOPLE[i].id).then(async (g) => { const one = assemble(PEOPLE[i], g), was = renderer.getRenderTarget(); renderer.setRenderTarget(tA); renderer.shadowMap.enabled = true; const paint = renderer.compileAsync(scene, camera); renderer.shadowMap.enabled = false; const only = new THREE.Group(); for (const q of one.parts) if (q.layers === 'x') only.add(new THREE.Mesh(q.m.geometry, q.m.material)); const bones = renderer.compileAsync(only, camera, scene); renderer.shadowMap.enabled = true; renderer.setRenderTarget(was); await Promise.all([paint, bones]); return (cast[i] = one); }));

  /* ---- the ends of the knot, two strips of cloth in the wind */
  const tails = [0, 1].map((k) => {
    const n = 17, L = (k ? 1.30 : 1.05) / (n - 1), x = [], g = new THREE.BufferGeometry(), pos = new Float32Array(n * 2 * 3), nor = new Float32Array(n * 2 * 3), ao = new Uint8Array(n * 2 * 4).fill(225), ix = [];
    for (let i = 0; i < n; i++) { x.push({ p: new THREE.Vector3(0.62 + i * L, 0.22 - i * 0.02, -0.62), q: new THREE.Vector3(0.62 + i * L, 0.22 - i * 0.02, -0.62) }); if (i) { const a = i * 2; ix.push(a - 2, a - 1, a, a - 1, a + 1, a); } }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('ao', new THREE.BufferAttribute(ao, 4, true)); g.setIndex(ix);
    const m = new THREE.Mesh(g, painted('cloth', { a: '#0b0a0c', specularIntensity: 0.4, side: THREE.DoubleSide, sheen: 0.34, sheenColor: new THREE.Color('#4c4548'), sheenRoughness: 0.6 })); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.visible = false; scene.add(m); return { n, L, x, g, m, k };
  });
  const anchor = new THREE.Vector3(), tmp = new THREE.Vector3(), tan = new THREE.Vector3(), wide = new THREE.Vector3(), nn = new THREE.Vector3();
  function wind(dt, t) {
    const gust = calm() ? 0.25 : 1; anchor.set(0.66, 0.22, -0.66); head.localToWorld(anchor);
    for (const s of tails) {
      const { x, n, L, k } = s, h = Math.min(dt, 1 / 40);
      for (let i = 1; i < n; i++) { const a = x[i], f = i / n; tmp.copy(a.p).sub(a.q).multiplyScalar(0.965); a.q.copy(a.p); const w = 5.2 + 2.6 * noise(t * 0.7 + k * 4, 2.2); a.p.add(tmp); a.p.x += (w * gust + 3.4 * noise(t * 1.9 + k * 9 - f * 2.2, 5)) * h * h; a.p.y += (-3.6 + gust * 9.5 * noise(t * 1.5 + k * 5 - f * 2.9, 9.1) + (k ? 1.6 : 0.2)) * h * h; a.p.z += (-0.6 + gust * 8 * noise(t * 1.35 + k * 3 - f * 2.4, 1.3)) * h * h; }
      x[0].p.copy(anchor); x[0].q.copy(anchor); for (let it = 0; it < 8; it++) for (let i = 1; i < n; i++) { const a = x[i - 1].p, b = x[i].p; tmp.copy(b).sub(a); const d = tmp.length() || 1e-6, e = (d - L) / d; if (i === 1) b.addScaledVector(tmp, -e); else { a.addScaledVector(tmp, e * 0.5); b.addScaledVector(tmp, -e * 0.5); } }
      const P0 = s.g.attributes.position.array, N0 = s.g.attributes.normal.array;
      for (let i = 0; i < n; i++) { tan.copy(x[Math.min(n - 1, i + 1)].p).sub(x[Math.max(0, i - 1)].p).normalize(); const tw = 0.5 * Math.sin(i * 0.34 + k * 2 + t * 0.8) + 0.25; wide.set(0, Math.cos(tw), Math.sin(tw)); nn.copy(tan).cross(wide).normalize(); wide.copy(nn).cross(tan).normalize(); const w = (0.055 + 0.075 * smooth(0, 0.35, i / n)) * (i === n - 1 ? 0.75 : 1); for (const q of [0, 1]) { const o = (i * 2 + q) * 3, sg = q ? 1 : -1; P0[o] = x[i].p.x + wide.x * w * sg; P0[o + 1] = x[i].p.y + wide.y * w * sg; P0[o + 2] = x[i].p.z + wide.z * w * sg; N0[o] = nn.x; N0[o + 1] = nn.y; N0[o + 2] = nn.z; } }
      s.g.attributes.position.needsUpdate = true; s.g.attributes.normal.needsUpdate = true;
    }
  }

  /* ---- pictures and the last pass */
  const quad = new Quad(renderer), smoke = new Smoke(quad), layer = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: false }), tA = layer(), tB = layer(), tC = layer();
  const c = new THREE.Color(BG).convertLinearToSRGB();
  const pass = (snap, U) => quad.mat(`uniform sampler2D tA, tB, tC, tD; uniform float T, uFade, uPeek, uTop; uniform vec3 uBg; uniform vec4 uKeep[4];\n${snap ? SNAP : ''}#define saturate(a) clamp(a, 0., 1.)\n${THREE.ShaderChunk.tonemapping_pars_fragment.replace('uniform float toneMappingExposure;', 'const float toneMappingExposure = 1.;')}\n${GLSL.hash}${GLSL.noise}
    vec3 enc(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
    vec3 look(vec3 c){ c = AgXToneMapping(c * 1.16); float l = dot(c, vec3(.2126, .7152, .0722)); c = max(mix(vec3(l), c, 1.32), 0.); return enc(c); }
    vec3 over(vec4 a, vec3 b){ return mix(b, look(a.rgb / max(a.a, 1e-3)), clamp(a.a, 0., 1.)); }
    void main(){
      vec2 p = vec2((v.x - .5) * asp, v.y - .5); vec4 d = texture(tD, v); vec2 e = 1.5 / vec2(textureSize(tD, 0));
      /* how far it is to the nearest words, in soft edges: 0 behind them, 1 where the picture is whole again */
      float off = 9.; for (int i = 0; i < 4; i++) { vec4 z = uKeep[i]; if (z.z > 0.) off = min(off, length(max(abs(v - z.xy) - z.zw, 0.) * vec2(asp, 1.)) / (i < 2 ? .10 : .025)); }
      float f1 = .5, f2 = .5; if (d.r + d.g + d.b + d.a > .002 || uFade > 0. || off < 1.7) { f1 = fbm(p * 12. + vec2(0., -T * .32)); f2 = fbm(p * 31. + vec2(T * .12, -T * .55)); } float nz = (f1 - .5) * .85 + (f2 - .5) * .42;
      float op = smoothstep(.43, .57, d.r + nz * smoothstep(0., .22, d.r) * smoothstep(1.25, .7, d.r)), dp = smoothstep(.45, .55, d.g + nz * .8 * smoothstep(0., .22, d.g) * smoothstep(1.25, .7, d.g));
      if (uPeek > .5) op = 1.; if (uPeek > 1.5) dp = 1.;
      vec2 g = vec2(texture(tD, v + vec2(e.x, 0.)).r - texture(tD, v - vec2(e.x, 0.)).r, texture(tD, v + vec2(0., e.y)).r - texture(tD, v - vec2(0., e.y)).r);
      vec3 bg = uBg * (1.02 - .028 * dot(p, p)); vec3 col = ${snap ? 'photo(tA, v, true)' : 'over(texture(tA, v), bg)'};
      if (op > 0.) { vec2 q = v - g * .010; ${snap ? 'vec3 f = photo(tB, q, true);' : `vec4 face = texture(tB, q); if (!(max(face.r, max(face.g, face.b)) > 2e-4)) { vec2 h = 1.5 / vec2(textureSize(tB, 0)); vec4 n1 = texture(tB, q + vec2(h.x, 0.)), n2 = texture(tB, q - vec2(h.x, 0.)), n3 = texture(tB, q + vec2(0., h.y)), n4 = texture(tB, q - vec2(0., h.y)); vec4 a = max(n1, n2), b = max(n3, n4); face = max(max(a, b), 0.); } vec3 f = over(face, bg);`} float soot = smoothstep(.62, .30, d.r + nz * .5) * step(uPeek, .5); f *= 1. - .55 * soot; col = mix(col, f, op); }
      if (dp > 0.) { ${snap ? 'vec3 X = photo(tC, v, false); float x = X.g;' : 'float x = texture(tC, v).r; x = 1. - exp(-x * 1.75); vec3 X = mix(vec3(.020, .034, .062), vec3(.88, .955, 1.), x);'} X += vec3(.30, .52, .66) * dp * (1. - dp) * 1.6; X *= 1. - .10 * vnoise(p * 300.) * (1. - x); col = mix(col, X, dp); }
      /* smoke gets thin before it reaches the links along the upper edge */
      float ink = 1. - exp(-d.a * (.25 + 2.1 * f1 * f1 + 1.1 * f2 * f2) * 1.7); if (uTop > 0.) ink *= 1. - .94 * smoothstep(1. - uTop * 2.2, 1. - uTop * 1.05, v.y); col = mix(col, vec3(.070, .050, .052), ink * .94 * (1. - .9 * dp) * step(uPeek, .5));
      /* black letters on black cloth cannot be read: where words stand, the robe turns to smoke */
      if (off < 1.7) col = mix(col, bg, 1. - smoothstep(.16, 1., off + (f1 - .5) * 1.3));
      /* the bomb: light comes from the upper left and gets lost on the way through */
      if (d.b > .0008) { vec2 w = p * 5.5 + vec2(f1, f2) * .7 - vec2(0., T * .22); float n1 = fbm(w), n2 = fbm(w + vec2(-.16, .16)), D = d.b * (.25 + 1.55 * n1), s = 0.; for (int i = 1; i < 6; i++) s += texture(tD, v + vec2(-.6 / asp, .75) * float(i) * .020).b;
        float sh = exp(-s * .20) * .75 + .25, bump = clamp(.5 + (n1 - n2) * 3.4, 0., 1.); vec3 lit = mix(vec3(.60, .49, .50), vec3(1., .985, .965), clamp(sh * .55 + bump * .62, 0., 1.)); col = mix(col, lit, (1. - exp(-D * 3.1)) * smoothstep(.0, .03, d.b)); }
      col = mix(col, bg, smoothstep(uFade + .10, uFade - .04, v.y + (f1 - .5) * .20) * step(.001, uFade));
      o = vec4(col + (hash12(gl_FragCoord.xy) - .5) / 220., 1.); }`,
    U, 'precision highp float; precision highp sampler2D; in vec2 v; out vec4 o; uniform float asp;\n');
  /*
   * A photograph does not turn its head, but what is nearer to the lens can slide a little further than the rest.
   * And its eyes can move: the edges of all eight pairs of lids were traced by hand and lie in a small picture (tLid: red
   * the upper edge, green the lower one, blue how freely the eyeball moves there, alpha how far the lid comes down). Between the lids the photograph is
   * pushed towards the pointer, squeezed a little on the side it goes to, as the iris of a round eye is. To blink, the
   * skin between the upper lid and the brow is stretched down over the eye. What a round corner leaves open goes dark.
   */
  const SNAP = `uniform sampler2D tLid; uniform vec4 uEye[2]; uniform vec3 uLook; uniform float uLids; float dusk;
    vec2 alive(vec2 u){ dusk = 1.; for (int i = 0; i < 2; i++) { vec4 b = uEye[i]; float s = (u.x - b.x) / (b.y - b.x), row = (float(i) + .5) * .5; if (s <= 0. || s >= 1. || u.y <= b.z || u.y >= b.w) continue;
      vec4 e = texture(tLid, vec2(s, row)); if (u.y < e.g) continue; float edge = mix(e.r, e.g + (e.r - e.g) * .06, uLids * e.a);
      if (u.y > edge) { u.y = e.r + (u.y - edge) / (b.w - edge) * (b.w - e.r); continue; }
      float t = (u.y - e.g) / max(max(edge, e.r) - e.g, 1e-5), calm = smoothstep(0., .1, t) * smoothstep(1., .93, t), dx = uLook.x * uLook.z * e.b * calm, q = clamp(s - dx, 0., 1.); vec4 f = texture(tLid, vec2(q, row)); float up = clamp(t - uLook.y * e.b * 4. * t * (1. - t), 0., 1.);
      u = vec2(mix(b.x, b.y, q), mix(f.g, f.r, up)); dusk = mix(1., .14, max(uLids, 0.) * smoothstep(1., .86, e.a)); } return u; }
    uniform vec4 uFit; uniform vec2 uTurn; vec3 photo(sampler2D s, vec2 u, bool eyes){ vec2 c = (u - .5) * vec2(asp, 1.) - uFit.zw, e = (c - vec2(0., .03) * uFit.y) / (vec2(.32, .44) * uFit.y); c -= uTurn * pow(max(0., 1. - dot(e, e)), 1.5); c = c / uFit.xy + .5; c = eyes ? alive(c) : c; return texture(s, clamp(c, .002, .998)).rgb * (eyes ? dusk : 1.); }\n`;
  const last = pass(false, { tA: { value: tA.texture }, tB: { value: tB.texture }, tC: { value: tC.texture }, tD: { value: null }, T: { value: 0 }, uFade: { value: 0 }, uPeek: { value: 0 }, uTop: { value: 0 }, uKeep: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) }, uBg: { value: new THREE.Vector3(c.r, c.g, c.b) }, uFit: { value: new THREE.Vector4(1, 1, 0, 0) }, uTurn: { value: new THREE.Vector2() }, tLid: { value: null }, uEye: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uLook: { value: new THREE.Vector3() }, uLids: { value: 0 } });
  const has = (i) => NINJAS.find((n) => n.id === PEOPLE[i].id), snaps = [], snap = NINJAS.length ? pass(true, {}) : null; if (snap) snap.uniforms = last.uniforms;
  let photo = !!snap;
  /* phones held upright get narrow photographs: the middle 1250 of the 2560 columns. A window that shows more of the ninja takes the wide ones, also when a phone is turned in between */
  let narrow = true; const SLIM = 1250 / 1440;
  function lids(n, slim) {
    const col = (x) => (slim ? (x - .5) * 2560 / 1250 + .5 : x);
    const none = { tex: new THREE.DataTexture(new Float32Array(8), 1, 2, THREE.RGBAFormat, THREE.FloatType), box: [new THREE.Vector4(), new THREE.Vector4()], reach: 0 }; none.tex.needsUpdate = true; if (!n.eyes) return none;
    const W = 96, d = new Uint16Array(W * 2 * 4), half = THREE.DataUtils.toHalfFloat; let reach = 1;
    const box = n.eyes.map((e, i) => {
      const N = e.top.length - 1, get = (a, s) => { const q = s * N, k = Math.min(N - 1, Math.floor(q)); return lerp(a[k], a[k + 1], q - k); }, w = e.x[1] - e.x[0], c = (e.iris[0] - e.x[0]) / w, r = e.iris[2] * 9 / 16 / w, a = r * .55;
      /* free in the middle of the iris, fixed in the corners. The white may not fold over itself: that is how far the eye can go */
      reach = Math.min(reach, (c - a) * .42, (1 - c - a) * .42, r * .62);
      /* how open the eye is along its width, and the same with no slope steeper than skin can follow */
      const wide = Array.from({ length: W }, (_, x) => Math.max(1e-6, get(e.low, (x + .5) / W) - get(e.top, (x + .5) / W))), steep = Math.max(...wide) / (W * .26), soft = wide.slice(); let l = 0; for (let x = 0; x < W; x++) l = soft[x] = Math.min(soft[x], l + steep); l = 0; for (let x = W - 1; x >= 0; x--) l = soft[x] = Math.min(soft[x], l + steep);
      for (let x = 0; x < W; x++) { const s = (x + .5) / W, f = s < c ? smooth(0, c - a, s) : smooth(1, c + a, s), o = (i * W + x) * 4; d[o] = half(1 - get(e.top, s)); d[o + 1] = half(1 - get(e.low, s)); d[o + 2] = half(f); d[o + 3] = half(soft[x] / wide[x]); }
      const top = 1 - Math.min(...e.top), low = 1 - Math.max(...e.low); return new THREE.Vector4(col(e.x[0]), col(e.x[1]), low - .002, top + (top - low) * 1.9);
    });
    const tex = new THREE.DataTexture(d, W, 2, THREE.RGBAFormat, THREE.HalfFloatType); tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true; return { tex, box, reach };
  }
  const after = (i) => { do i = (i + 1) % PEOPLE.length; while (photo && !has(i)); return i; };
  /* three photographs of 44 megabytes together: they go to the graphics card one per frame, and only the ninja on screen and the next one stay there */
  const frame = () => new Promise((q) => requestAnimationFrame(q));
  const develop = async (i) => {
    const slim = narrow, files = await Promise.all(['mask', 'face', 'bone'].map(async (l) => { const r = await fetch(`../assets/photo/x-${PEOPLE[i].id}-${l}${slim ? '-tall' : ''}.webp`); if (!r.ok) throw new Error('missing photograph'); return createImageBitmap(await r.blob(), { imageOrientation: 'flipY', colorSpaceConversion: 'none' }); })), t = [];
    for (const b of files) { if (stage.frame > 2) await frame(); const x = new THREE.Texture(b); x.flipY = false; x.generateMipmaps = false; x.minFilter = THREE.LinearFilter; x.needsUpdate = true; renderer.initTexture(x); b.close(); t.push(x); }
    const old = snaps[i]; snaps[i] = { ready: true, slim, wide: slim ? SLIM : 16 / 9, t, lids: lids(has(i), slim), bg: new THREE.Vector3(...[1, 3, 5].map((o) => parseInt(has(i).edge.slice(o, o + 2), 16) / 255)) }; if (old?.ready) drop(old); if (slim && !narrow) renew(); return snaps[i];
  };
  /* what did not arrive is asked for again the next time */
  const take = (i) => (snaps[i] ||= develop(i).catch((e) => { snaps[i] = null; throw e; }));
  const drop = (x) => { x.t.forEach((t) => t.dispose()); x.lids.tex.dispose(); };
  const renew = () => snaps.forEach((x, i) => { if (!x?.slim || x.again) return; x.again = true; develop(i).catch(() => { x.again = false; }); });
  const tidy = () => snaps.forEach((x, i) => { if (!x?.ready || i === who || photo && i === after(who)) return; drop(x); snaps[i] = null; });
  const get = (i) => (photo ? take(i) : want(i)), soon = (i) => { Promise.resolve(get(i)).catch(() => {}); }, here2 = (i) => (photo ? snaps[i]?.ready : cast[i]?.parts);

  let viewH = 3.7, cx = 0, cy = 0, portrait = false, side = 0;
  /* upright, the ninja melts into the ground just above the label, however many lines that has, and gets a little smaller where the label needs more room: the hood stays where it is, the chin moves up */
  const label = document.querySelector('.label'), foot = () => { const b = label?.getBoundingClientRect(); return !portrait ? 0 : b?.height ? clamp(1 - b.top / stage.h + (photo ? 0.045 : 0.025), 0.285, 0.5) : 0.285; };
  /* sideways the ninja stands a little to the right of the middle, in window heights: far enough that the words do not reach its face */
  const away = () => { const asp = stage.w / stage.h, b = label?.getBoundingClientRect(), need = b?.width ? ((b.right + 0.2 * stage.h) / stage.w - 0.5) * asp : 0; return Math.max(0.083 * clamp((asp - 1) * 1.6), Math.min(need, asp / 2 - 0.38)); };
  const aim = (f) => {
    const asp = stage.w / stage.h, k = portrait ? 1 + (f - 0.285) * 1.5 : 1, base = Math.max(3.62, 2.62 / asp); viewH = base * k; cx = portrait ? 0 : -side * viewH; cy = portrait ? 1.3 - (1.3 + base * 0.085) * k + (label?.offsetWidth ? Math.max(0, 52 - 0.08 * stage.h) / stage.h * viewH : 0) : -0.20 + (label?.offsetWidth ? Math.max(0, 52 - 0.08 * stage.h) / stage.h * viewH : 0) /* on a low window the hood would reach into the menu: a little lower */; last.uniforms.uFade.value = f;
    camera.fov = 2 * Math.atan(viewH / 2 / DIST) * 180 / Math.PI; camera.position.set(cx, cy, DIST); camera.rotation.set(0, 0, 0); camera.updateProjectionMatrix();
    const q = 3.62 / viewH; last.uniforms.uFit.value.set(q, q, -cx / viewH, (-0.20 - cy) / viewH); if (narrow && asp / 2 + Math.abs(cx / viewH) > q * SLIM / 2 * 1.04) { narrow = false; renew(); }
  };
  /* the places of the words: label, next room, menu, name. Upright, the ninja ends above the first two anyway */
  const WORDS = ['.label', '.next', '.top nav', '.top > a'].map((s) => document.querySelector(s)), keep = () => WORDS.forEach((e, i) => { const b = portrait && i < 2 ? null : e?.getBoundingClientRect(), z = last.uniforms.uKeep.value[i], w = stage.w, h = stage.h; if (!b?.width) z.set(0, 0, 0, 0); else z.set((b.left + b.right) / 2 / w, 1 - (b.top + b.bottom) / 2 / h, (b.width / 2 + 4) / w, (b.height / 2 + 2) / h); });
  stage.onResize((w, h, pr) => {
    const W = Math.max(2, Math.round(w * pr)), H = Math.max(2, Math.round(h * pr)), asp = w / h; for (const t of [tA, tB, tC]) t.setSize(W, H); smoke.resize(asp); last.uniforms.asp.value = asp;
    portrait = h > w * 0.86 || w <= 540; side = away(); aim(foot()); keep(); last.uniforms.uTop.value = (document.querySelector('.top')?.getBoundingClientRect().bottom || 0) / h;
  });
  const toPx = (x, y) => [((x - cx) / (viewH * stage.w / stage.h) + 0.5) * stage.w, (0.5 - (y - cy) / viewH) * stage.h];

  const zero = photo ? after(PEOPLE.length - 1) : 0; await Promise.all([get(zero), quad.warm(snap ? [last, snap] : [last], null), quad.warm(Object.values(smoke.m), smoke.d[0])]); soon(after(zero));

  /* ---- what happens */
  let who = zero, hold = 0, moved = 0, still = 0, deep = 0, wake = 0, bomb = null, pop = 1, yaw = 0, pitch = 0, gx = 0, gy = 0, lookX = 0, lookY = 0, force = null, blink = 0, nextBlink = 1.6, shown = 0, ox = 0, oy = 0, first = true, said = '', turning = false;
  const say = (t) => { if (t !== said) { said = t; hint(t); } };
  const REST = 'Move to look under the mask. Press and hold to see further in. Click for the next ninja.';
  function toss(x, y) { if (bomb || turning) return; bomb = { t: 0, x, y, done: false }; soon(after(who)); sound.noise({ d: 1.1, f: 900, to: 120, q: 0.4, g: 0.6, type: 'lowpass', wet: 0.4 }); sound.tone({ f: 130, to: 38, d: 0.35, g: 0.5 }); sound.noise({ d: 0.05, f: 4200, g: 0.35 }); }
  const btn = el('button', { type: 'button', className: 'btn', onclick: () => { const [x, y] = toPx(0, 0); toss(x, y); } }, 'Next ninja'); ui.classList.add('dock', 'ninja-dock'); ui.append(btn);
  if (snap) { const swap = el('button', { type: 'button', className: 'btn', onclick: async () => { if (turning) return; turning = true;
    try { while (bomb) await frame(); const to = !photo, i = to && !has(who) ? PEOPLE.findIndex((_, k) => has(k)) : who; await (to ? take(i) : want(i)); who = i; photo = to; swap.textContent = to ? 'See them in 3D' : 'See the photographs'; soon(after(who)); tidy(); } finally { turning = false; } } }, 'See them in 3D'); ui.append(swap); }
  addEventListener('keydown', (e) => { if (e.target.closest('button,a,input') && e.key !== 'ArrowRight') return; if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); const [x, y] = toPx(0, 0); toss(x, y); } });
  const bed = sound.bed({ type: 'bandpass', f: 700, q: 0.7 }), hum = sound.bed({ type: 'bandpass', f: 118, q: 9 });

  /* nobody there: look under the mask, look further in, throw the bomb, start again */
  const PATH = [[0, -1.5, 0.75], [0.55, -0.42, 0.16], [1.15, 0.10, -0.46], [1.75, 0.42, 0.02], [2.3, 0.02, 0.16], [4.05, 0.05, 0.12], [4.5, 0.75, -0.55], [4.85, 0.95, -0.75], [5.25, 1.5, 0.75]], LOOP = 5.3;
  stage.auto = (t) => {
    const s = t % LOOP; let i = 0; while (i < PATH.length - 2 && PATH[i + 1][0] <= s) i++; const a = PATH[i], b = PATH[i + 1], k = smooth(0, 1, (s - a[0]) / (b[0] - a[0])), flip = Math.floor(t / LOOP) % 2 ? -1 : 1;
    const wob = calm() ? 0 : 0.04; const [x, y] = toPx(lerp(a[1], b[1], k) * flip + Math.sin(t * 3.1) * wob, lerp(a[2], b[2], k) + Math.cos(t * 2.3) * wob); return { x, y, down: (s > 2.3 && s < 4.05) || (s > 4.78 && s < 4.88) };
  };

  /* the uncovered heads are only drawn where the mask is open */
  const area = { x0: 1, y0: 1, x1: 0, y1: 0 };
  function clip(target, brush, dt) {
    const asp = stage.w / stage.h, r = brush ? Math.max(brush.open, 0.02) * 1.35 : 0, k = 1 - Math.exp(-dt * 1.1);
    if (brush) { const b = [brush.x - r / asp, brush.y - r, brush.x + r / asp, brush.y + r]; if (area.x1 <= area.x0) [area.x0, area.y0, area.x1, area.y1] = b; area.x0 = Math.min(b[0], area.x0 + (b[0] - area.x0) * k); area.y0 = Math.min(b[1], area.y0 + (b[1] - area.y0) * k); area.x1 = Math.max(b[2], area.x1 + (b[2] - area.x1) * k); area.y1 = Math.max(b[3], area.y1 + (b[3] - area.y1) * k); }
    const X = Math.floor(clamp(area.x0) * target.width), Y = Math.floor(clamp(area.y0) * target.height); target.scissorTest = last.uniforms.uPeek.value === 0; target.scissor.set(X, Y, Math.max(1, Math.ceil(clamp(area.x1) * target.width) - X), Math.max(1, Math.ceil(clamp(area.y1) * target.height) - Y));
  }
  /* a slow machine gets a smaller shadow and fewer samples along the edges */
  let light = false;
  function lighten() { light = true; key.shadow.mapSize.set(640, 640); key.shadow.radius = 2.2; key.shadow.blurSamples = 7; key.shadow.map?.dispose(); key.shadow.mapPass?.dispose?.(); key.shadow.map = null; key.shadow.mapPass = null; for (const t of [tA, tB, tC]) { t.samples = 2; t.dispose(); } smoke.D = 288; smoke.H = 112; smoke.jac = 9; shared.uLite.value = 1; smoke.asp = 0; smoke.resize(stage.w / stage.h); }
  const show = (layerName) => { cast.forEach((k, i) => { if (!k?.parts) return; for (const q of k.parts) q.m.visible = i === who && q.layers.includes(layerName); }); for (const s of tails) s.m.visible = layerName === 'a'; };
  window.__xray = { go: (i) => Promise.resolve(get(i)).then(() => { who = i; tidy(); }), who: () => who, held: () => snaps.map((x) => (x ? 1 : 0)), peek: (k) => { last.uniforms.uPeek.value = k; }, lids: (k) => { force = k; } };

  stage.run((dt, t) => {
    if (stage.frame % 12 === 0) keep();
    if (portrait) { const now = last.uniforms.uFade.value, want = foot(); if (Math.abs(want - now) > 0.0005) aim(now + (want - now) * Math.min(1, dt * 5)); } else { const want = away(); if (Math.abs(want - side) > 0.0005) { side += (want - side) * Math.min(1, dt * 5); aim(0); } }
    if (!light && stage.scale < 0.88) lighten();
    const slow = calm(), touch = P.type === 'touch' && !P.auto; shared.uTime.value = t;
    /* a hold looks deeper, a click throws the bomb */
    if (P.pressed) { hold = 0; moved = 0; still = 0; }
    if (P.down) { hold += dt; const v = Math.hypot(P.dx, P.dy); moved += v; still = v / dt < 60 ? still + dt : Math.max(0, still - dt * 2); }
    const looking = P.down && (touch ? still > 0.38 || deep > 0.5 : hold > 0.15); deep = damp(deep, looking ? 1 : 0, looking ? 7 : 5, dt);
    if (P.released && hold < 0.26 && moved < 14) toss(P.x, P.y);

    const u = P.x / stage.w, v = 1 - (P.y - (touch ? 64 : 0)) / stage.h, asp = stage.w / stage.h, here = P.auto || (touch ? P.down : P.inside), R = 0.56 / viewH;
    const push = [], sp = clamp(Math.hypot(P.dx, P.dy) / stage.h / dt, 0, 6);
    if (here && !first) push.push({ x: u, y: v, vx: P.dx / stage.h / dt * 5, vy: -P.dy / stage.h / dt * 5, r: R * 0.62 });
    let puff = null, decay = [slow ? 3 : 1.55, 3.4, 0.62, 1.8];
    if (bomb) {
      const [hx, hy] = toPx(0, -0.1), b = bomb; b.t += dt; const bx = hx / stage.w, by = 1 - hy / stage.h, k = 1 / viewH;
      if (b.t < 0.20) { puff = { x: lerp(b.x / stage.w, bx, clamp(b.t * 7)), y: lerp(1 - b.y / stage.h, by, clamp(b.t * 7)), r: k * 0.75, amount: 15 }; push.push({ x: puff.x, y: puff.y, r: k * 0.7, burst: 34 }); }
      else if (!b.done) { puff = { x: bx, y: by, r: k * 1.05, amount: 5 }; const next = here2(after(who)); if (b.t > 0.42 && next || b.t > 9) { b.done = true; b.at = b.t; if (next) { who = after(who); pop = 0; blink = 0; soon(after(who)); shown = 0; tidy(); } } }
      for (let i = 0; i < 3; i++) { const a = i * 2.1 + b.t * 2.3; if (b.t < 0.9) push.push({ x: bx + Math.cos(a) * k * 0.7 / asp, y: by + Math.sin(a) * k * 0.7, vx: -Math.sin(a) * 5, vy: Math.cos(a) * 5, r: k * 0.4 }); }
      wake = 0; if (b.done) { decay = [9, 12, 0.9 + (b.t - b.at) * 1.6, 2.4]; if (b.t - b.at > 1.0) bomb = null; }
    } else { wake += dt; decay[2] = 1.6; }
    const grow = 1 + deep * 0.92, brush = here && !bomb && wake > 0.05 && !first ? { x: u, y: v, px: P.auto || touch ? u : P.px / stage.w, py: P.auto || touch ? v : 1 - P.py / stage.h, open: R * grow * smooth(0.0, 0.35, wake), deep: R * grow * 0.96 * smooth(0.05, 0.9, deep) } : null; if (touch && P.pressed) { brush && (brush.px = u, brush.py = v); }
    first = false;
    const D = smoke.step(dt, t, { push, brush, puff, decay });
    bed.level(clamp(sp * 0.05, 0, 0.10) * (brush ? 1 : 0)); bed.freq(500 + sp * 500); hum.level(deep * 0.22);

    /* the head turns to you, the eyes get there first */
    const [hx, hy] = toPx(0, 0), tx = here ? clamp((P.x - hx) / (stage.h * 0.75), -1.2, 1.2) : 0, ty = here ? clamp((hy - P.y) / (stage.h * 0.6), -1.1, 1.1) : 0;
    yaw = damp(yaw, tx * 0.36, 3.6, dt); pitch = damp(pitch, -ty * 0.20, 3.6, dt); gx = damp(gx, clamp(tx * 1.05 - yaw * 0.9, -0.42, 0.42), 15, dt); gy = damp(gy, clamp(-ty * 0.55 - pitch * 0.8, -0.26, 0.26), 15, dt);
    pop += (1 - pop) * (1 - Math.exp(-dt * 7)); const over = Math.sin(pop * Math.PI) * 0.05, br = slow ? 0 : Math.sin(t * 1.25); head.rotation.set(pitch + br * 0.006 - (1 - pop) * 0.25, yaw + (1 - pop) * 1.1 + (slow ? 0 : 0.03 * noise(t * 0.5, 3)), (slow ? 0 : 0.02 * noise(t * 0.4, 8)) - yaw * 0.10); body.rotation.set(0, yaw * 0.28 + (1 - pop) * 0.5, 0);
    bust.scale.setScalar(0.9 + 0.1 * pop + over); bust.position.y = br * 0.010 - (1 - pop) * 0.12; bust.updateMatrixWorld(true);
    const me = cast[who], face = brush && Math.hypot(P.x - hx, (P.y - hy)) < stage.h * 0.34 / viewH * 3.7 ? 1 : 0; shown = damp(shown, face && !looking ? 1 : 0, 2.6, dt);
    nextBlink -= dt; if (nextBlink < 0) { blink = 1; nextBlink = 1.4 + rnd() * 3.4; } blink = Math.max(0, blink - dt * 6.5); const bl = Math.sin(clamp(blink) * Math.PI); const wide2 = bomb && !bomb.done ? 0.16 : 0;
    if (me?.parts) { me.lid.value.set(lerp(me.p.lid + shown * 0.07 + wide2 - gy * 0.35, -0.30, bl), lerp(0.40 - shown * 0.05, 0.30, bl), 0, 0); if (me.brow) me.brow.position.y = shown * 0.035 + wide2 * 0.3 - bl * 0.008; shared.uSmile.value = shown * me.p.smile; for (const q of me.eyes) { q.rotation.set(gy, gx, 0); const U = me.ball.userData.u; U.uRot.value.setFromMatrix4(q.matrix.makeRotationFromEuler(q.rotation)); U.uPupil.value = 0.40 + 0.05 * Math.sin(t * 0.9) - shown * 0.04; } me.mind.rotation.set(0, Math.sin(t * 1.6) * 0.5, Math.sin(t * 1.1) * 0.08); me.mind.position.y = Math.sin(t * 2.1) * 0.02; }
    wind(dt, t); say(deep > 0.6 && me?.parts && !photo ? `On this one's mind: ${me.p.mind}.` : REST);

    const L = last.uniforms; L.tD.value = D; L.T.value = t;
    if (photo) { const s = snaps[who], free = here ? 0 : 1; /* nobody there: the eyes wander, and rest, and wander on */
      const jump = Math.floor(t / 1.7), wx = slow ? 0 : clamp(noise(jump * 3.7, 4.1) * 2.4, -1, 1) * free, wy = slow ? 0 : noise(jump * 2.3, 8.7) * .8 * free;
      lookX = damp(lookX, clamp(tx * 1.5 + wx, -1, 1), 17, dt); lookY = damp(lookY, clamp(ty * 1.2 + wy, -1, 1), 17, dt); L.tLid.value = s.lids.tex; L.uEye.value[0].copy(s.lids.box[0]); L.uEye.value[1].copy(s.lids.box[1]); L.uLook.value.set(lookX, lookY * .16, s.lids.reach); L.uLids.value = force ?? clamp(bl * 1.08 + Math.max(0, -lookY) * .16 - shown * .05 - wide2 * .8, -.14, 1);
      L.tA.value = s.t[0]; L.tB.value = s.t[1]; L.tC.value = s.t[2]; L.uBg.value.copy(s.bg); L.uFit.value.x = L.uFit.value.y * s.wide; L.uTurn.value.set(head.rotation.y * 0.075, -head.rotation.x * 0.075); quad.draw(snap, null); } else {
    /* three pictures of one head, then the choice */
    L.tA.value = tA.texture; L.tB.value = tB.texture; L.tC.value = tC.texture; L.uBg.value.set(c.r, c.g, c.b); shared.uBare.value = 0; show('a'); renderer.setRenderTarget(tA); renderer.clear(); renderer.render(scene, camera);
    if (brush || wake < 4 || stage.frame < 4) { shared.uBare.value = 1; show('b'); clip(tB, brush, dt); renderer.setRenderTarget(tB); renderer.clear(); renderer.render(scene, camera); }
    if (deep > 0.01 || stage.frame < 4) { show('x'); renderer.shadowMap.enabled = false; clip(tC, null, dt); renderer.setRenderTarget(tC); renderer.clear(); renderer.render(scene, camera); renderer.shadowMap.enabled = true; }
    quad.draw(last, null); }
    if (stage.frame === 2) { cover(); stage.canvas.style.opacity = ''; if (!CAP && !slow) stage.canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380, easing: 'ease-out' }); }
  });
  window.__ready = true;
});
