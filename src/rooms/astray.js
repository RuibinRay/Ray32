/*
 * ASTRAY. A house in a snow globe on a desk in a house in a snow globe.
 * There is one room, one yard and one globe. A single similarity (44 times smaller, turned by 25 degrees) puts the yard
 * into the globe, and with it the house, the room, the desk and the next globe. The camera follows a spiral around the
 * one point that this similarity leaves alone. When it has fallen through a window it is where it began, one level on.
 */
import { THREE, world } from '../engine/three.js';
import { CAP, params, warming, device } from '../engine/stage.js';
import { room, start, el } from '../engine/frame.js';
import { clamp, damp, lerp, smooth, Spring, TAU } from '../engine/math.js';
import { Lens } from './tray/lens.js';
import { Crystals } from './astray/crystal.js';
import { Fall, Ring } from './astray/fall.js';
import { Ball, beyond, Frost, pane, Wall } from './astray/glass.js';
import { House, scraps } from './astray/house.js';
import { fetchHouse } from './astray/load.js';
import { grain } from './astray/paint.js';
import { Snow } from './astray/snow.js';

const PX = 1900, LEVELS = 1200;                   // pixels of scrolling for one house, and how many the page is tall
const UNIT = [[1, 'm'], [1e-2, 'cm'], [1e-3, 'mm'], [1e-6, 'µm'], [1e-9, 'nm'], [1e-12, 'pm']];
const LIKE = { 1: 'the size of a table tennis ball', 2: 'a grain of sand', 3: 'a droplet of fog', 4: 'a small bacterium', 5: 'an antibody', 6: 'a single atom', '-1': 'as high as 25 floors', '-2': 'a mountain', '-3': 'tall enough to reach space', '-4': 'the radius of the Earth', '-5': 'most of the way to the Moon' };
const tall = (n) => { const h = 1.7 * 44 ** -n; if (h >= 1e4) return `${Number((h / 1000).toPrecision(2)).toLocaleString('en')} km`; if (h >= 1) return `${Number(h.toPrecision(2)).toLocaleString('en')} m`; const [k, u] = UNIT.find(([q]) => h >= q * .3) || UNIT.at(-1); return `${Number((h / k).toPrecision(2))} ${u}`; };

start(async () => {
  window.__ready = false; const { ui, stage: host, sound, calm, hint } = room(), ready = warming(host);
  const { stage: st, renderer, camera } = world({ fov: 38, antialias: false, tone: THREE.NoToneMapping, dpr: 1.75, budget: 3.2, min: .5, touch: 'pan-y' }), cv = st.canvas;
  cv.setAttribute('aria-label', 'A snow globe on a desk by a night window. Inside the globe stands the house you are in.'); cv.setAttribute('role', 'img'); renderer.debug.checkShaderErrors = params.has('debug'); renderer.autoClear = false; renderer.sortObjects = true;
  const lens = new Lens(renderer, 4), num = (x) => ({ value: x }), v3 = (...a) => ({ value: new THREE.Vector3(...a) });
  const U = { tGrain: num(null), tAround: num(null), uAround: { value: new THREE.Vector2(1, 1) }, uEye: v3(), uStove: v3(), uMoonD: v3(0, 1, 0), uGiantD: v3(0, 1, 0), cLamp: v3(1.0, .56, .235), cMoon: v3(.34, .52, 1.0), cGiant: v3(1.0, .60, .30), cEmber: v3(1.0, .30, .07), uT: num(0), uDense: num(.030), uLens: { value: new THREE.Vector4(1, 0, .01, 0) }, uPx: num(900), tFlake: num(null), uHave: num(0), uFrost: num(0) };
  let W = 1, H = 1; st.onResize((w, h, pr) => { W = w; H = h; lens.size(Math.max(1, Math.round(w * pr)), Math.max(1, Math.round(h * pr))); const a = w / h; camera.fov = lerp(57, 38, smooth(.5, 1.35, a)); camera.aspect = a; });

  /* everything the card has to learn, while the house is on its way */
  const crystals = new Crystals(renderer), frost = new Frost(renderer, { value: crystals.texture }), snow = new Snow(), tFrost = { value: frost.texture }; U.tFlake.value = crystals.texture;
  const none = () => ({ uBall: { value: new THREE.Vector4() }, uBall2: { value: new THREE.Vector4() }, uIor: num(1), uIor2: num(1), uScale: num(1), uAir: num(1), uWater: num(1), uVeil: num(0), uCam: v3(), cHaze: v3(), uOn: num(1), uOnP: num(1), tFrost });
  const learn = (async () => {
    const spare = none(), ball = new Ball({ ...U, ...spare }), s = scraps(U, [ball.back.material, ball.front.material, new Wall({ ...U, ...spare }, tFrost).material, beyond({ ...U, ...spare }).material, beyond({ ...U, ...spare }, true).material, pane(U, spare, [0, 1, 0, 1], 0, 1, [2, 2]).material, snow.mesh(U, spare).material]);
    renderer.setRenderTarget(lens.main); const p = renderer.compileAsync(s, camera); renderer.setRenderTarget(null); await Promise.all([p, lens.warm(), crystals.warm(), frost.warm(), grain(lens.full).then((t) => { U.tGrain.value = t; })]); return s;
  })();
  const [got] = await Promise.all([fetchHouse(renderer), learn]), house = new House(got, U, snow, tFrost), fall = new Fall(got.data);

  /* ---------------------------------------------------------------- where we are */
  const FILM = CAP && !params.has('u'), U0 = +(params.get('u') ?? (FILM ? .24 : .09)), S = { u: U0, goal: U0, v: 0, n: Math.floor(U0), idle: 0, user: false };
  const track = el('div', { className: 'as-track', ariaHidden: 'true' }); document.body.append(track); track.style.height = `${PX * LEVELS}px`; history.scrollRestoration = 'manual';
  const mid = PX * LEVELS / 2; let last = mid, skip = true; if (!CAP) scrollTo(0, mid);
  addEventListener('scroll', () => { const y = scrollY; if (skip) { skip = false; last = y; return; } const d = y - last; last = y; if (!d) return; S.goal += clamp(d, -2600, 2600) / PX; S.idle = 0; S.user = true; }, { passive: true });
  const centre = () => { if (Math.abs(scrollY - mid) > PX * 60 && S.idle > .6) { skip = true; scrollTo(0, mid); last = scrollY; } };
  const jump = (d) => { S.goal = Math.round((S.goal + d) * 4) / 4; S.idle = 0; S.user = true; };
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input,textarea,select,[contenteditable]') || e.metaKey || e.ctrlKey || e.altKey || (e.key === ' ' && e.target.closest?.('button,a'))) return; const d = { ArrowDown: .25, ArrowRight: .25, PageDown: 1, ' ': e.shiftKey ? -.25 : .25, ArrowUp: -.25, ArrowLeft: -.25, PageUp: -1 }[e.key];
    if (d) { e.preventDefault(); jump(d); } else if (e.key === 'Home') { e.preventDefault(); S.goal = clamp(0, S.goal - 3, S.goal + 3); S.idle = 0; S.user = true; } else if (e.key === 's' || e.key === 'S') shake();
  });

  /* ---------------------------------------------------------------- the globe in somebody's hands */
  const hand = () => ['x', 'y', 'z', 'rx', 'ry', 'rz'].reduce((o, k) => { o[k] = new Spring(0, { stiffness: 150, damping: k === 'y' ? .5 : .42 }); return o; }, {}), KEYS = ['x', 'y', 'z', 'rx', 'ry', 'rz'];
  let inner = hand(), outer = hand(); const put = (k, v) => { inner[k].to = v; }; const Mw = new THREE.Matrix4(), Mo = new THREE.Matrix4(), Mc = new THREE.Matrix4(), eul = new THREE.Euler(), quat = new THREE.Quaternion(), pos = new THREE.Vector3(), piv = new THREE.Vector3(house.gc.x, got.data.desk, house.gc.z), one = new THREE.Vector3(1, 1, 1), tmp = new THREE.Matrix4();
  const held = (h, k, out) => { eul.set(h.rx.x * k, h.ry.x * k, h.rz.x * k); quat.setFromEuler(eul); out.compose(pos.set(piv.x + h.x.x * k, piv.y + h.y.x * k, piv.z + h.z.x * k), quat, one); return out.multiply(tmp.makeTranslation(-piv.x, -piv.y, -piv.z)); };
  let rattle = 0, grab = false, was = [0, 0, 0], thud = 0; function shake() { rattle = 1; S.user = true; sound.on && slosh(1); }

  /* ---------------------------------------------------------------- what is on the page */
  const count = el('strong'), note = el('span'), say = el('p', { className: 'as-say' }, count, note), btn = el('button', { className: 'btn', type: 'button', onclick: () => { shake(); allow(); } }, 'Shake the globe');
  ui.append(el('div', { className: 'as-dock' }, say, btn)); let told = null, dim = -1; const shade = el('div', { className: 'as-shade', ariaHidden: 'true' }); if (!params.has('clean')) host.append(shade);        // dusk behind the words, deeper where the snow is bright
  const tell = (n) => { if (told === n) return; told = n; const a = Math.abs(n), h = a === 1 ? 'house' : 'houses'; count.textContent = n ? `${a} ${h} ${n > 0 ? 'in' : 'out'}` : 'Your own house'; note.textContent = n ? `You are ${tall(n)} tall${LIKE[n] ? `, ${LIKE[n]}` : ''}` : 'You are your own size'; };
  /* a shaken phone shakes it too. An iPhone only tells once it has been asked, and it wants a tap for that: the button is one */
  let asked = false; const allow = () => { if (asked || typeof DeviceMotionEvent === 'undefined' || !DeviceMotionEvent.requestPermission || !matchMedia('(pointer: coarse)').matches) return; asked = true; DeviceMotionEvent.requestPermission().then((v) => { if (v === 'granted') hint(`Now shake the ${device()} itself.`); }).catch(() => {}); };
  if (typeof DeviceMotionEvent !== 'undefined') { let p = null; addEventListener('devicemotion', (e) => { const a = e.accelerationIncludingGravity; if (!a || a.x === null) return; if (p) { const d = Math.hypot(a.x - p[0], a.y - p[1], a.z - p[2]); if (d > 9) { rattle = Math.max(rattle, Math.min(1, d / 26)); S.user = true; } } p = [a.x, a.y, a.z]; }); }

  /* ---------------------------------------------------------------- sound: wind outside, a stove inside, glass between */
  const wind = sound.bed({ type: 'bandpass', f: 320, q: .7 }), hush = sound.bed({ type: 'lowpass', f: 180, q: .4 }); let ticks = 0;
  const slosh = (g) => { sound.noise({ d: .7, a: .08, g: .10 * g, type: 'lowpass', f: 900, to: 260, q: .8 }); }, ting = (d) => { sound.tone({ f: d > 0 ? 1568 : 1319, type: 'sine', a: .004, d: 1.9, g: .05, wet: .7 }); sound.tone({ f: d > 0 ? 3710 : 3120, type: 'sine', a: .002, d: .9, g: .018, wet: .7 }); };

  /* ---------------------------------------------------------------- one frame */
  const EV = new Ring([0, .20, .40, .52, .66, .82, .94], [[1.18], [1.10], [1.0], [1.05], [1.25], [1.30], [1.22]]), ev = [0], eye = new THREE.Vector3(), aim = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), bg = { x: 0, y: 0, z: 0 }; let px = 0, py = 0, wasIn = null, drawn = false;
  const at = (f, m) => { fall.look(f, eye, aim); const k = fall.k ** f; side.subVectors(aim, eye).normalize(); const w = TAU / 6 * U.uT.value, sway = calm() ? 0 : 1; eye.addScaledVector(pos.crossVectors(side, up).normalize(), (px * .05 + Math.sin(w) * .006 * sway) * k); eye.y += (-py * .035 + Math.cos(w * 2) * .0035 * sway) * k; camera.position.copy(eye); camera.up.copy(up); camera.lookAt(aim); camera.updateMatrix(); if (m) { camera.matrix.premultiply(m); aim.applyMatrix4(m); } camera.matrixWorld.copy(camera.matrix); camera.matrixWorldInverse.copy(camera.matrixWorld).invert(); camera.position.setFromMatrixPosition(camera.matrixWorld); eye.copy(camera.position); return k; };
  camera.matrixAutoUpdate = false; camera.matrixWorldAutoUpdate = false;

  function step(dt, t) {
    const p = st.pointer, quiet = calm(); S.idle += dt; U.uT.value = t;
    if (FILM) { S.u = S.goal = U0 + (t - 1) / 6; } else {
      if (!params.has('still')) S.goal += dt * S.v; const free = !p.down && S.idle > (S.user ? 4 : 1.2) && !quiet ? 1 / 15 : 0; S.v = damp(S.v, free, .7, dt); S.u = damp(S.u, S.goal, 5.2, dt); if (S.idle > 1) centre();
    }
    const n = Math.floor(S.u), f = S.u - n; while (S.n < n) { [outer, inner] = [inner, outer]; for (const k of KEYS) inner[k].set(0); S.n++; } while (S.n > n) { [inner, outer] = [outer, inner]; for (const k of KEYS) outer[k].set(0); S.n--; }
    const mx = p.user && p.type === 'mouse' && p.inside ? p.nx : 0, my = p.user && p.type === 'mouse' && p.inside ? -p.ny : 0; px = damp(px, mx, 2.4, dt); py = damp(py, my, 2.4, dt);

    /* the hand: the globe follows the drag as far as an arm would let it */
    const reach = f < .62 ? 2 * camera.tan * Math.max(eye.distanceTo(house.gc), .5) / H : .00055; if (p.pressed && !p.auto) { grab = true; was = [p.x, p.y, 0]; S.idle = 0; S.user = true; } if (!p.down) grab = false;
    if (grab) { S.idle = 0; const dx = (p.x - was[0]) * reach, dy = (p.y - was[1]) * reach, lim = (v, m) => m * Math.tanh(v / m); put('x', lim(dx, .11)); put('y', .022 + Math.max(0, lim(-dy, .10))); put('z', lim(dy, .04)); put('rz', -lim(dx * 3.2, .34)); put('rx', lim(dy * 2.4, .22)); }
    else if (rattle > .02) { const w = t * 31; rattle *= Math.exp(-dt * 1.9); put('x', Math.sin(w) * .032 * rattle); put('y', .014 * rattle + Math.abs(Math.cos(w * .5)) * .016 * rattle); put('z', Math.cos(w * .83) * .012 * rattle); put('rz', Math.sin(w * .91 + 1) * .20 * rattle); put('rx', Math.cos(w * 1.07) * .10 * rattle); }
    else for (const k of KEYS) put(k, 0);
    const vx = inner.x.v || 0, vy = inner.y.v || 0, vz = inner.z.v || 0, sub = dt / 2; for (let i = 0; i < 2; i++) for (const k of KEYS) { inner[k].step(sub); outer[k].step(sub); }
    if (inner.y.x < 0) { if (inner.y.v < -.06 && t > thud) { thud = t + .3; sound.noise({ d: .10, a: .002, g: Math.min(.10, -inner.y.v * .35), type: 'lowpass', f: 210, q: 1.2 }); } inner.y.x = 0; inner.y.v = Math.abs(inner.y.v) * .25; }
    const ax = (inner.x.v - vx) / dt, ay = (inner.y.v - vy) / dt, az = (inner.z.v - vz) / dt, k44 = 1 / fall.k; if (Math.abs(ax) + Math.abs(ay) + Math.abs(az) > .02) snow.shake(ax * k44 * .16, ay * k44 * .10, az * k44 * .16, dt); if (grab && sound.on && Math.hypot(ax, ay) > 9 && t > ticks) { ticks = t + .35; slosh(.6); }
    snow.step(Math.min(dt, 1 / 30), t, quiet ? .55 : 1);

    /* the camera, tied to the globe once it is inside */
    const tied = smooth(.60, .72, f), near = tied > 0 ? held(inner, tied, Mc) : null, k = at(f, near); held(inner, 1, Mw); held(outer, 1, Mo); camera.tan = Math.tan(camera.fov * Math.PI / 360); camera.near = .035 * k; camera.far = 30; camera.updateProjectionMatrix(); U.uPx.value = lens.h / (2 * camera.tan);
    const flick = .86 + .09 * Math.sin(TAU * t / 3) + .07 * Math.sin(TAU * t / 2 + 1) + .05 * Math.sin(TAU * t * 2 / 3 + 2); for (const o of house.lv) o.uFire.value = flick;
    const scene = house.set(n, f, camera, fall.S, Mw, Mo); /* sharp: the globe, then the front of the house, then what stands on the next desk */
    const late = smooth(.80, .94, f), wide = eye.distanceTo(aim) * lerp(lerp(1, .92, smooth(.3, .5, f)), 1, late), [e1, a1] = [house.Q[1], side.copy(aim).applyMatrix4(house.inv.copy(house.M1).invert())], wall = Math.max(.2, e1.z - 1.97) * e1.distanceTo(a1) / Math.max(.05, e1.z - a1.z) * fall.k, F = lerp(wide, wall, smooth(.50, .60, f) * (1 - late)); U.uLens.value.set(F, .0115, .0115, F * .10);
    if (crystals.ready) { if (U.uFrost.value === 0) frost.draw(); U.uFrost.value = CAP ? 1 : Math.min(1, U.uFrost.value + dt / 3 + .001); U.uHave.value = CAP ? 1 : Math.min(1, U.uHave.value + dt / 1.2); } else if (drawn) crystals.step(CAP ? 400 : 10);
    EV.get(f, ev); lens.ev = ev[0]; lens.bloom = .11; lens.draw(scene, camera, bg);
    const want = Math.round(50 * lerp(.74, 1, smooth(.30, .56, f) * (1 - smooth(.93, 1, f)))) / 50; if (want !== dim) { dim = want; shade.style.opacity = dim; }
    const here = house.inside ? n + 1 : n; tell(here); if (wasIn !== null && wasIn !== here) ting(here - wasIn); wasIn = here;
    const outside = smooth(.40, .62, f) * (1 - smooth(.90, 1, f)), gust = .75 + .25 * Math.sin(t * .37) * Math.sin(t * .21 + 1); wind.level(.050 * outside * gust + .006); wind.freq(280 + 160 * gust * outside); hush.level(.030 * (1 - outside)); if (sound.on && outside < .3 && t > ticks && Math.random() < dt * 1.6) { sound.noise({ d: .02 + Math.random() * .03, a: .001, g: .012 + Math.random() * .02, type: 'highpass', f: 1800 + Math.random() * 2600, q: .8 }); }
    drawn = true;
  }
  if (CAP) while (!crystals.step(200)) await new Promise((r) => setTimeout(r, 0));
  if (params.has('debug')) window.__as = { S, U, lens, house, fall, snow, crystals, shake, go: (u) => { S.u = S.goal = u; S.idle = 0; S.user = true; }, inner, renderer };
  st.run(step); ready(); window.__ready = true;
});
