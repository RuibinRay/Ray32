/*
 * FORAY: seven places in one take. The page is very long and empty; how far it is scrolled is how far the camera has flown.
 * This file steers: scroll, keys, autopilot, which places are switched on, and what the lens does at the gates between them.
 * S counts places: 0 the desk, 1 canyon, 2 dunes, 3 sunflowers, 4 cloud forest, 5 reef, 6 city, 7 aurora, 8 the desk again.
 *
 * The flight exists twice. The room opens with the one filmed by a video model (foray/filmed.js). The other one is computed
 * here and now, every leaf of it (all other files in foray/). It is only built when somebody wants to see it.
 * ?live starts with the computed one. On the virtual clock it is always that one, unless the address says ?film.
 */
import Lenis from 'lenis';
import { THREE } from '../engine/three.js';
import { Stage, CAP, calm, params, warming } from '../engine/stage.js';
import { room, start, el } from '../engine/frame.js';
import { clamp, damp, lerp, smooth, spectrum, cssColor } from '../engine/math.js';
import { G, noiseFlat, noiseCube, rest, pace, Stir, V3, mat, mesh, grid, uInv, unpack, SKYV } from './foray/kit.js';
import { Film } from './foray/film.js';
import { grade } from './foray/looks.js';
import { pose, END, WATER, HOME, sAt } from './foray/path.js';
import { buildCabin, buildHouse, FRONT } from './foray/cabin.js';
import { buildCanyon } from './foray/canyon.js';
import { buildDunes, AIR, SUN } from './foray/dunes.js';
import { buildFlowers } from './foray/flowers.js';
import { buildForest, GREEN } from './foray/forest.js';
import { buildWater, SEA } from './foray/water.js';
import { buildCity } from './foray/city.js';
import { buildAurora, cloudPass, NORTHL, NORTH } from './foray/aurora.js';
import { buildMotes } from './foray/motes.js';
import { buildShafts, rock } from './foray/shafts.js';
import { landY } from './foray/land.js';
import { Hand } from './foray/hand.js';
import { forestY } from './foray/forest.js';
import { Beds } from './foray/beds.js';
import { Filmed } from './foray/filmed.js';
import { FLIGHT } from '../photos.js';

const NAMES = ['Desk', 'Canyon', 'Dunes', 'Sunflowers', 'Cloud forest', 'Reef', 'City', 'Aurora'];
const PER = 1.6;                                         // screens of scrolling from one place to the next
const GLIDE = 1 / 8.5, FILMED = 1 / 4.6;                 // places per second when nobody touches anything
/* on the virtual clock the flight runs by itself. The film for the front page waits a second at the desk, then does three
   places in six seconds: through the glass, the canyon, its mouth over the dunes, down into the sunflowers */
const CLEAN = params.has('clean'), FILM = { at: Number(params.get('at') ?? 0), v: Number(params.get('v') ?? (CLEAN ? .526 : GLIDE)), t(x) { if (!CLEAN) return x; x = Math.max(0, x - 1); return x - .3 * (1 - Math.exp(-x / .3)); } };
window.__ready = false;

start(async () => {
  const { ui, sound } = room(), curtain = warming();      // until the first picture a light runs along the spectrum; the desk out of focus is in the stylesheet
  const stage = new Stage({ dpr: 2, budget: 3.2, min: 0.4, touch: 'pan-y' }), P = stage.pointer; stage.external = true; stage.canvas.style.visibility = 'hidden';
  /* on a slow or metered line the computed flight comes first: it weighs a third of a megabyte, the films thirty */
  const line = navigator.connection, thrifty = line?.saveData || /2g|3g/.test(line?.effectiveType || ''), bar = (w, h) => (CLEAN ? [0, 0, 0, 0] : [(w > 940 ? 74 : 122) / h, (w > 720 ? 94 : w < 360 ? 254 : 206) / h, w > 720 ? 290 / w : 0, 256 / h]);
  const reel = FLIGHT.length === 8 && (!CAP || params.has('film')) && !params.has('off') ? new Filmed(stage.host, FLIGHT) : null; if (reel) stage.onResize((w, h, pr) => { reel.resize(w, h, pr); reel.bar = bar(w, h); });
  const first = reel && !thrifty && !params.has('live') ? reel.set(true, FILM.at) : Promise.resolve(false);
  const r = new THREE.WebGLRenderer({ canvas: stage.canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false });
  r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.autoClear = false; r.info.autoReset = false; r.debug.checkShaderErrors = params.has('errors'); r.capabilities.getMaxAnisotropy();   // asked now, because later it would wait for every shader
  stage.canvas.setAttribute('role', 'img'); stage.canvas.setAttribute('aria-label', 'A flight through seven places, following a thin white ray of light');
  if (params.has('off')) return;                         // tools/foray-bake.mjs borrows the page
  const gpu = (() => { const g = r.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'); return String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)); })();
  const lite = params.has('lite') || /Intel|Mali|Adreno|PowerVR|Apple GPU|SwiftShader|Basic Render/i.test(gpu) && !params.has('full');
  const T0 = performance.now(), marks = []; const mark = (n) => marks.push([n, Math.round(performance.now() - T0)]);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(54, 1.6, 0.03, 4000), film = new Film(r, { lite, samples: lite ? 2 : 4 }); scene.matrixWorldAutoUpdate = true;
  let packs = [], asked = false; const stir = new Stir(), finger = new Hand();
  /* on a plain screen a fast graphics card draws twice the pixels and folds them together, which keeps thin leaves and windows calm */
  const fit = (w, h, pr) => { film.look.bar.value.fromArray(bar(w, h)); cam.aspect = w / h; if (!asked) return; r.setPixelRatio(pr); r.setSize(w, h, false); const k = lite || stage.scale < 1 ? 1 : clamp(1.6 / pr, 1, 1.42); film.resize(Math.round(w * pr * k), Math.round(h * pr * k));
    /* a tall screen sees a narrow piece of the sky: there the sun stands closer to our way */
    SUN.set(lerp(.165, .40, smooth(.55, 1.15, w / h)), .145, -.905).normalize(); }; stage.onResize(fit);
  stage.adaptive = lite;                                  // while places are being built every machine stumbles: judge its speed afterwards

  /* the ray: one straight line, always the same width on the screen, from beside the camera to the vanishing point */
  const ray = mesh(grid(1, 90), mat('ray', `in vec3 position; out float vX, vT; void main(){ float t = uUnit * (.12 * exp(position.y * 10.6)); vec3 p = uRayA + uRayB * t; vec4 a = projectionMatrix * viewMatrix * vec4(p, 1.), b = projectionMatrix * viewMatrix * vec4(p + uRayB * t * .02, 1.); vec2 d = normalize((b.xy / b.w - a.xy / a.w) * uRes + 1e-6); float w = 2.4 * max(uRes.y / 900., .8); vX = (position.x * 2. - 1.) * w; vT = t / uUnit; a.xy += vec2(-d.y, d.x) * vX / uRes * 2. * a.w; gl_Position = a; }`,
    `in float vX, vT; void main(){ float k = max(uRes.y / 900., .8), a = smoothstep(1.35 * k, .25 * k, abs(vX)); float run = max(.5 + .5 * sin(log(max(vT, .01)) * 5. - uT * 3.), 0.); run = pow(run, 6.); o = vec4(vec3(1., .985, .96) * a * (2.2 + 3.2 * run) * uRayI, 0.); }`, { blend: 'add', side: THREE.DoubleSide }), 60); scene.add(ray);

  /* ---------------------------------------------------------------- places. Each is built when its turn comes; the flight waits for it if it must */
  const W = {};
  const PLAN = [
    [0, 'cabin', async () => { W.cabin = buildCabin(await packs[0]); return [W.cabin.group]; }],
    [0, 'canyon', async () => { W.canyon = await buildCanyon(r, await packs[1]); W.canyon.shape.forEach((t, i) => { rock[i].value = t; }); return [W.canyon.group]; }],
    [0, 'motes', async () => { W.motes = buildMotes(lite ? .5 : 1); W.shafts = buildShafts(); return [W.motes.group, W.shafts.mesh]; }],
    [.28, 'dunes', async () => { W.dunes = await buildDunes(await packs[2]); return [W.dunes.group, W.dunes.sky]; }],
    [2.15, 'flowers', async () => { W.flowers = await buildFlowers(r, lite); return [W.flowers.group]; }],
    [2.15, 'forest', async () => { await noiseCube(); W.forest = await buildForest(lite); return [W.forest.group, W.forest.edge, W.forest.sky]; }],
    [4.25, 'water', async () => { W.water = await buildWater(lite); return [W.water.group, W.water.lid, W.water.sky]; }],
    [5.2, 'city', async () => { W.city = await buildCity(lite); return [W.city.group, W.city.sky]; }],
    [6.2, 'north', async () => { W.north = await buildAurora(r, lite); W.clouds = cloudPass(film, lite); W.house = await buildHouse(HOME_AT, NORTHL, NORTH); return [W.north.group, W.north.sky, W.house]; }],
  ];
  const HOME_AT = V3(0, HOME.y, HOME.z), hide = (l) => l.forEach((o) => { o.visible = false; });
  let limit = 0, go = false, ready = 0; const far = () => (reel?.covers ? END : limit);
  /** Shaders go to the driver one at a time while somebody is looking at the picture, because every one can hold it up a
   *  little. Before the first picture, and when the visitor is waiting for the next place, they go all at once. */
  const baked = new Set(), queue = [], ovens = []; let busy = 0; const hurry = () => CAP || !go && !reel?.on || pace.ms > 20;
  const pump = () => { while (queue.length && (!busy || hurry())) { const [x, done] = queue.shift(), t = performance.now(); busy++; r.setRenderTarget(film.main); const p = r.compileAsync(x, cam, scene); r.setRenderTarget(null); p.then(() => { busy--; ovens.push([x.material.name, Math.round(t - T0), Math.round(performance.now() - t)]); done(); pump(); }); } };
  const bake = (x) => { if (baked.has(x.material)) return null; baked.add(x.material); return new Promise((done) => { queue.push([x, done]); pump(); }); };
  /** Builds a place and starts its shaders. What comes back waits for them and then draws every new thing once through a
   *  single pixel, so that its shapes and pictures go to the graphics card now and not in flight. */
  const build = async ([, name, make]) => {
    const l = await make(), all = []; mark(name); for (const o of l) o.traverse((x) => { if (x.isMesh) all.push(x); }); for (const o of l) o.raw = true; hide(l); scene.add(...l); const cooked = Promise.all(all.map(bake));
    return async () => {
      await cooked; if (name === 'flowers') await W.flowers.portraits(); if (name === 'north') await W.clouds.cook(r, film.air); mark(name + ' compiled');
      for (const x of all) { await rest(); const v = x.visible; x.visible = true; film.main.viewport.set(0, 0, 1, 1); r.setRenderTarget(film.main); r.render(x, cam); film.main.viewport.set(0, 0, film.W, film.H); r.setRenderTarget(null); x.visible = v; }
      for (const o of l) o.raw = false; mark(name + ' seen'); }; };

  /* the line of the water on the lens: above it one place is drawn, below it the other */
  const lens = mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), mat('lens', SKYV, 'in vec3 vDir; void main(){ if (lensLine(normalize(vDir)) > 0.) discard; o = vec4(0.); }', { uniforms: { uInv }, depthTest: false, depthWrite: false, colorWrite: false, stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilRef: 1, stencilZPass: THREE.ReplaceStencilOp }), -1000); scene.add(lens);
  /* the thin edge where the water touches the lens */
  const edge = mesh(lens.geometry, mat('water edge', SKYV, `in vec3 vDir; uniform float uNight; void main(){ float k = lensLine(normalize(vDir)), px = k / max(fwidth(k), 1e-6) / max(uRes.y / 900., .7); if (px > 5. || px < -26.) discard; float in1 = ss(-26., -3., px) * ss(5., 1., px); vec3 deep = mix(vec3(.004, .050, .070), vec3(.006, .007, .050), uNight), hi = mix(vec3(.55, .95, .95), vec3(.30, .36, 1.10), uNight); float l = exp(-pow((px - .5) / 1.6, 2.)); o = vec4(deep * in1 * .75 + hi * l * .75, in1 * .75); }`, { uniforms: { uInv, ...SEA }, blend: 'over', depthTest: false }), 70); scene.add(edge);
  const only = (list, on, ref) => { for (const g of list) g?.traverse((q) => { if (q.material) { q.material.stencilWrite = on; q.material.stencilFunc = THREE.EqualStencilFunc; q.material.stencilRef = ref; } }); };

  /* ---------------------------------------------------------------- camera */
  const at = pose(0), right = V3(), up = V3(), q = new THREE.Quaternion(), e3 = new THREE.Euler(0, 0, 0, 'YXZ'), back = V3(), m4 = new THREE.Matrix4(), Z = V3(0, 0, 1), look = { x: 0, y: 0 }, sun = V3(), ra = V3(), rb = V3();
  let S = FILM.at, inside = false, s = 0, clock = 0;
  const place = () => {
    pose(S, at); const f = at.f, tall = stage.h > stage.w; let unit = at.unit;
    /* once we are through the window the small room is swapped for the big one we started in. They are the same room. */
    inside = S > 7.5 && at.p.z < HOME.z + FRONT - .12; s = inside ? S - END : S; if (inside) { at.p.set(at.p.x * 38, (at.p.y - HOME.y) * 38, (at.p.z - HOME.z) * 38); unit *= 38; }
    right.set(-f.z, 0, f.x).normalize(); up.crossVectors(right, f);
    G.uFwd.value.copy(f); G.uUnit.value = unit; G.uRayA.value.copy(at.p).addScaledVector(right, (tall ? .07 : .15) * unit).addScaledVector(up, -.25 * unit); G.uRayB.value.copy(f);
    m4.makeBasis(right, up, back.copy(f).negate()); cam.quaternion.setFromRotationMatrix(m4); cam.position.copy(at.p); cam.quaternion.multiply(q.setFromAxisAngle(Z, at.roll)).multiply(q.setFromEuler(e3.set(look.y * .045, -look.x * .075, 0)));
    cam.fov = at.fov * (tall ? 1.28 : 1); cam.near = unit * (.05 + .2 * smooth(5.8, 6.2, S) * (1 - smooth(7.4, 7.6, S))); cam.far = 4500; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    G.uEye.value.copy(cam.position); G.uS.value = s; G.uPx.value = 2 * Math.tan(cam.fov * Math.PI / 360) / film.H; uInv.value.copy(cam.matrixWorld).multiply(cam.projectionMatrixInverse); G.uVP.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    ra.copy(G.uRayA.value).addScaledVector(f, .35 * unit).project(cam); rb.copy(G.uRayA.value).addScaledVector(f, 400 * unit).project(cam); film.look.line.value.set(ra.x * .5 + .5, ra.y * .5 + .5, rb.x * .5 + .5, rb.y * .5 + .5);
  };
  const seeSun = (d, k) => { sun.copy(cam.position).addScaledVector(d, 1000).project(cam); const ok = sun.z < 1; film.sun.set(ok ? sun.x * .5 + .5 : .5, ok ? sun.y * .5 + .5 : .5, k); };

  /* ---------------------------------------------------------------- which places are on */
  const air = []; let split = null, glassed = null;
  const show = (dt, t) => {
    const { cabin, canyon, dunes, flowers, forest, water, city, north, house, clouds, motes } = W, on = (o, v) => { if (o) o.visible = v && !o.raw; }, y = cam.position.y - WATER;
    /* the first gate: through the glass we already see the canyon */
    const atDesk = s < .46 && cam.position.z > .02, outside = S > 7.25 && !inside; if (cabin) { on(cabin.group, atDesk || outside); if (cabin.big !== atDesk) { cabin.big = atDesk; cabin.put(atDesk, HOME_AT); } on(cabin.door, atDesk); }
    if (glassed !== atDesk || dunes && !dunes.cut) { glassed = atDesk; if (dunes) dunes.cut = true; only([cabin?.room, cabin?.flanks], atDesk, 0); only([canyon?.group, dunes?.group, dunes?.sky], atDesk, 1); }
    on(canyon?.group, s < 1.75); on(dunes?.group, s > .3 && s < 3.5); on(dunes?.sky, s < 3.57); GREEN.uIn.value = smooth(3.42, 3.56, s); AIR.uGold.value = smooth(2.3, 2.9, s);
    on(flowers?.group, s > 2.2 && s < 3.6); if (flowers?.group.visible) flowers.step(cam.position.z);
    on(forest?.edge, s > 2.2 && s < 4.8); on(forest?.group, s > 3.4 && s < 4.8); on(forest?.sky, s > 3 && s < 4.8);
    /* the two water gates: near the surface both sides are drawn, each only on its side of the line */
    const near = s > 4.3 && s < 5.75 && Math.abs(y) < 3.4, wet = s > 4.3 && s < 5.75 && (near || y < 0), way = near ? (s < 5 ? 1 : 2) : 0; G.uLens.value.set(near ? 1 : 0, WATER, 2.2, 0); lens.visible = edge.visible = near;
    if (way !== split) { split = way; only([forest?.group, forest?.edge, forest?.sky, city?.group, city?.sky], way > 0, 0); only([water?.lid, water?.sky], way > 0, 1); only([water?.group], way === 2, 1); }
    /* the pool is clear: long before we dive the sea lies there below it */
    on(water?.group, wet || s > 4.02 && s < 4.5); on(water?.lid, wet && y < 0); on(water?.sky, wet); on(forest?.skin, y > 0); on(city?.street, y > 0); film.look.under.value = wet ? .55 * smooth(.3, -1.2, y) : 0; film.look.wet.value = smooth(5.49, 5.51, s) * (1 - smooth(5.52, 5.74, s)); if (s >= 4.3 && !near && y < 0) { on(forest?.group, false); on(forest?.edge, false); on(forest?.sky, false); } SEA.uNight.value = smooth(5.15, 5.46, s);
    on(city?.group, s > 5.3 && s < 7.0 && (near || y > 0)); const rise = !!north && S > 6.36 && !inside; if (north) NORTH.uRise.value = smooth(6.38, 6.64, S); on(city?.sky, city?.group.visible && !rise); if (city?.group.visible) city.step(t, s);
    on(north?.group, S > 6.46 && !inside); on(north?.sky, rise); on(house, outside); if (north && S > 6.4 && !inside) north.paint();
    air.length = 0; if (clouds && S > 6.28 && S < 7.03) air.push(clouds);
    on(motes?.group, true); motes?.step(s, dt, calm() ? .3 : 1); if (W.shafts) { W.shafts.on.set(smooth(3.50, 3.64, s) * (1 - smooth(4.24, 4.40, s)), s > 4.4 && s < 5.6 ? smooth(-1.4, -3.4, y) : 0, smooth(.52, .72, s) * (1 - smooth(1.46, 1.62, s)), smooth(.52, .60, s) * (1 - smooth(1.5, 1.6, s))); W.shafts.night.value = SEA.uNight.value; W.shafts.mesh.visible = s > .5 && s < 1.65 || s > 3.48 && s < 5.6; }
    if (s > 1.2 && s < 3.6) seeSun(SUN, 1.4); else film.sun.set(.5, .5, 1.2);
    grade(S, film.look);
  };

  /* ---------------------------------------------------------------- scrolling */
  const run = el('div', { ariaHidden: 'true', className: 'run' }, el('div', { style: { height: `${END * PER * 100}svh` } }), el('div', { style: { height: '100lvh' } })), range = () => run.firstChild.offsetHeight || 1;
  ui.parentNode.append(run); if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  let lenis = null, want = S, seek = null, held = null, quiet = CAP ? 99 : 0, touching = false, sv = 0, flying = false, speed = 0, dir = 1, fresh = true, reading = false;
  if (!CAP) {
    lenis = new Lenis({ lerp: .075, wheelMultiplier: .9, touchMultiplier: 1.1 }); lenis.scrollTo(want / END * range(), { immediate: true, force: true });
    const touched = (e) => { quiet = 0; fresh = false; speed = 0; flying = false; if (e.deltaY) dir = Math.sign(e.deltaY); };
    addEventListener('wheel', touched, { passive: true }); addEventListener('touchmove', touched, { passive: true }); addEventListener('touchstart', () => { touching = true; speed = 0; }, { passive: true }); for (const k of ['touchend', 'touchcancel']) addEventListener(k, (e) => { touching = false; touched(e); }, { passive: true });
    lenis.on('scroll', () => { if (lenis.velocity) dir = Math.sign(lenis.velocity); if (!flying && !speed && lenis.isScrolling === 'native') { quiet = 0; fresh = false; } });
    document.getElementById('how')?.addEventListener('toggle', (e) => { reading = e.newState === 'open'; });
  }
  /** Reduced motion: no flight, one picture fades and the next one comes up. */
  const swap = (to) => { flying = to; const c = reel?.covers ? reel.canvas : stage.canvas, out = c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: 'forwards' }); out.onfinish = () => { if (flying !== to) { out.cancel(); return; } if (to > far()) { setTimeout(out.onfinish, 120); return; } flying = false; lenis.scrollTo(to / END * range(), { immediate: true, force: true }); S = want = to; sv = 0; out.cancel(); c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: 'ease-out' }); }; };
  /** Fly to a place, slowly enough to see the gates. */
  const fly = (to, time) => { fresh = false; quiet = 0; speed = 0; to = clamp(to, 0, END); if (!lenis) { seek = to; return; } if (calm()) { if (flying !== to) swap(to); return; } flying = to; lenis.scrollTo(to / END * range(), { duration: time ?? clamp(1.8 + Math.abs(to - S) * 1.5, 2.2, 9), easing: (x) => x * x * x * (x * (x * 6 - 15) + 10), onComplete: () => { flying = false; } }); };
  addEventListener('calm', () => { if (!lenis || !calm() || flying === false) return; const to = flying; lenis.scrollTo(lenis.scroll, { immediate: true, force: true }); swap(to); });
  const step = (d) => { const from = flying !== false ? flying : S; fly(d > 0 ? Math.floor(from + 1.06) : Math.ceil(from - 1.06), 3.4); };
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input,textarea,select,pre')) return; const press = e.target.closest?.('button,a');
    if (['ArrowDown', 'ArrowRight', 'PageDown'].includes(e.key) || e.key === ' ' && !press && !e.shiftKey) step(1); else if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key) || e.key === ' ' && !press) step(-1); else if (e.key === 'Home') fly(0); else if (e.key === 'End') fly(END); else return; e.preventDefault();
  });
  const steer = (dt) => {
    if (held !== null) { S = want = held; return; }
    if (CAP) { S = seek ?? Math.min(far(), FILM.at + FILM.v * FILM.t(calm() ? 0 : clock)); if (seek === null && S >= END) S -= END; return; }
    quiet += dt;
    const gliding = !calm() && !reading && !touching && flying === false && (fresh ? quiet > .9 : quiet > 12); speed = gliding ? damp(speed, reel?.on ? FILMED : GLIDE, 1.1, dt) : damp(speed, 0, 7, dt); if (!gliding && speed < .002) speed = 0;
    if (speed) lenis.scrollTo(Math.min(far(), want + speed * dt) / END * range(), { immediate: true, force: true });
    lenis.raf(performance.now()); want = clamp(lenis.scroll / range() * END, 0, END);
    /* nobody scrolls any more. Near a good view the flight rests; between two places it carries on the way it was going */
    if (!gliding && !calm() && flying === false && !touching && quiet > .6 && quiet < 4 && Math.abs(lenis.velocity) < 1 && Math.abs(want - Math.round(want)) > .14) { const n = clamp(dir > 0 ? Math.ceil(want) : Math.floor(want), 0, END), k = quiet; fly(n, 1.5 + Math.abs(n - want) * 4.2); quiet = k; }
    pace.ms = turning ? 24 : reel?.covers ? 5 : want > limit - .25 && limit < END ? 34 : 9;      // somebody is waiting for the next place: build faster
    if (speed) { S = want; sv = speed; } else { const w = 17, x = w * dt, e = 1 / (1 + x + .48 * x * x + .235 * x * x * x), d = S - want, m = (sv + w * d) * dt; sv = (sv - w * m) * e; S = want + (d + m) * e; if (Math.abs(S - want) + Math.abs(sv) < 1e-5) { S = want; sv = 0; } }       // a spring without a bounce: the camera has weight
    if (S > far()) { S = far(); sv = 0; }
    /* whoever only watches sees the two flights in turn. The computed one is built while the filmed one passes the last places */
    if (reel?.on && fresh && !chosen && !lite && S > 4.6) computed().catch(() => {});
    if (S > END - .0012 && !touching) { if (fresh && !chosen && (!reel?.on || go && limit > 1)) change(); S = want = 0; flying = false; lenis.scrollTo(0, { immediate: true, force: true }); }          // the same desk: start again
  };
  addEventListener('resize', () => lenis?.scrollTo(want / END * range(), { immediate: true, force: true }));

  /* ---------------------------------------------------------------- the way: eight ticks and where we are */
  const dot = el('span', { className: 'here' }, el('b', {}, NAMES[0])), hues = ['#fff', ...[0, .13, .27, .47, .69, .86, 1].map((v) => cssColor(spectrum(v)))];
  const ticks = NAMES.map((n, i) => el('button', { type: 'button', ariaLabel: n, onclick: () => fly(i === 0 && S > 4 ? END : i), style: { color: hues[i] } }, el('i'), el('em', {}, n))), way = el('nav', { className: 'way', ariaLabel: 'Places on the way' }, ...ticks, dot); ui.append(way);
  let named = -1; const tell = () => { const x = S > END - .5 ? S - END : S, i = clamp(Math.round(x), 0, 7); dot.style.transform = `translateX(${(clamp(x, 0, 7) + .5) * way.clientWidth / 8}px)`; if (i !== named) { ticks[named]?.removeAttribute('aria-current'); ticks[i].setAttribute('aria-current', 'true'); dot.firstChild.textContent = NAMES[i]; named = i; } }; tell();      // in its place before the first picture

  const beds = new Beds(sound);

  /* ---------------------------------------------------------------- the same flight twice: filmed, and computed here and now */
  let chosen = false, turning = false, building = null;
  const swapper = reel && !CAP ? el('button', { type: 'button', className: 'btn quiet', onclick: () => { chosen = true; change(); } }) : null; if (swapper) document.querySelector('.label .acts').append(swapper);
  const say = () => { if (swapper) swapper.textContent = turning && reel.on ? `Building ${Math.min(PLAN.length, ready + 1)} of ${PLAN.length}` : reel.on ? 'See it in 3D' : 'See the film'; };
  say();
  /** Builds the computed flight, once. */
  const computed = () => (building ||= (async () => {
    asked = true; stage.adaptive = lite; fit(stage.w, stage.h, stage.pr); packs = ['cabin', 'canyon', 'dunes'].map((n) => unpack(`../assets/foray/${n}.bin`)); await noiseFlat(); mark('noise');
    const tools = [film.cook(), stir.pass.cook(r, stir.b), bake(ray), bake(lens), bake(edge)], open = async (list) => { let turn = Promise.resolve(); for (const p of list) { await rest(); const done = await build(p); turn = turn.then(done).then(() => { ready++; limit = CAP ? END : PLAN[PLAN.indexOf(p) + 1]?.[0] - .02 || END; }); } await turn; };
    /* the desk and the canyon first, then everything else while the desk is already on screen: shaders cook side by side, places open one after the other */
    if (CAP) { await Promise.all(tools); await open(PLAN); go = true; } else { await Promise.all([...tools, ...(await Promise.all(PLAN.slice(0, 3).map(build))).map((f) => f())]); ready = 3; limit = PLAN[3][0] - .02; go = true; await open(PLAN.slice(3)); }
    mark('all'); stage.adaptive = !CAP;
  })());
  const change = async () => { if (!reel || turning) return; turning = true; say();
    try {
      if (!reel.on) await reel.set(true, S);
      else { let lost = null; computed().catch((e) => { lost = e; }); while (!lost && (!go || limit < Math.min(END, S + .3))) { say(); await new Promise((q) => setTimeout(q, 90)); } if (lost) throw lost; await reel.set(false, S); }
    } catch (e) { console.warn(e); swapper?.remove(); } finally { turning = false; say(); } };
  let seen = 0, drawn = 0;
  stage.run((dt, t) => {
    if (!go && !reel?.on) return; clock += dt; const slow = calm() ? .25 : 1; G.uT.value += dt * slow; r.info.reset();
    const hand = P.user && !P.auto, lx = hand ? P.nx : calm() ? 0 : Math.sin(clock * .31) * .22, ly = hand ? P.ny : calm() ? 0 : Math.sin(clock * .23 + 1) * .14; look.x = damp(look.x, clamp(lx, -1, 1) * slow, hand ? 3.2 : 1.2, dt); look.y = damp(look.y, clamp(ly, -1, 1) * slow, hand ? 3.2 : 1.2, dt);
    steer(dt); reel?.step(dt, S, look); place();
    if (go && !reel?.covers) { if (!drawn++) stage.canvas.style.visibility = ''; stir.step(r, dt, P.u, 1 - P.v, hand, stage.w / stage.h); finger.step(dt * slow, hand, P.nx, P.ny, cam, s); G.uTurn.value = look.x * -.11; show(dt, t); film.render(scene, cam, air); } tell(); beds.step(s, dt, lenis ? Math.abs(lenis.velocity) : 0, t);
    if (!seen++) { mark('first frame'); const c = reel?.on ? reel.canvas : stage.canvas; if (!CAP) { requestAnimationFrame(curtain); if (!calm()) c.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: 'ease-out' }); window.__ready = true; } setTimeout(() => document.body.classList.add('aloft'), CAP ? 0 : 900); }
  });

  const probe = (a = 1.45, b = 3.4) => { const rows = []; for (let v = a; v < b; v += .05) { const h = pose(v); rows.push([v.toFixed(2), +(h.p.y - (v > 3.5 ? forestY : landY)(h.p.x, -h.p.z)).toFixed(2)]); } return JSON.stringify(rows); };
  window.__foray = { seek: (v) => { seek = v; }, hold: (v) => { held = v; }, get S() { return S; }, get want() { return want; }, get limit() { return limit; }, get reel() { return reel; }, film24: () => change(), fly, marks, ovens, probe, film, r, scene, cam, W, gpu, lite, lenis, sound, stir };

  if (await first) { if (!CAP) stage.adaptive = true; reel.k = 1; } else await computed(); say();
  if (CAP) window.__cap.settle = async () => { if (reel?.on) { await reel.settle(); reel.step(0, S, look); } };
  window.__ready = true;
});
