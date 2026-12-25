/*
 * TRAY: a town in a box. The model and its light come from Blender, the hour, the train, the smoke and the lens
 * are made here. Nine of the houses are shops, and each shop is a website.
 */
import * as THREE from 'three';
import { world, Orbit } from '../engine/three.js';
import { CAP, params, warming } from '../engine/stage.js';
import { room, start, el } from '../engine/frame.js';
import { clamp, damp, lerp, smooth, Spring, TAU } from '../engine/math.js';
import { grain } from './tray/paint.js';
import { undo } from './tray/agx.js';
import { Lens } from './tray/lens.js';
import { fit } from './tray/fit.js';
import { SHOPS, link, fetchTown, sheet, Town, scraps, V } from './tray/town.js';
import { simple, Track, Smoke, Sparks, clock, beam, Dial, DAY, NIGHT, hourOf } from './tray/life.js';

window.__ready = false;
const done = warming();
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const PAGE = [[0, '#eecb95'], [.34, '#e9a982'], [.60, '#7d5a78'], [.84, '#232650'], [1, '#141a38']].map(([a, c]) => [a, hex(c)]);
const page = (s, o) => { let i = 0; while (i < PAGE.length - 2 && s > PAGE[i + 1][0]) i++; const [a, x] = PAGE[i], [b, y] = PAGE[i + 1], k = clamp((s - a) / (b - a)); for (let j = 0; j < 3; j++) o[j] = lerp(x[j], y[j], k); return o; };
const ARROW = '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 12 12 4M5.5 4H12v6.5"/></svg>';
const HOME = new THREE.Vector3(0, .62, .1), YAW = -.26, FOV = 26, SPEED = .78, GAP = .582;

start(async () => {
  const { ui, stage: host, hint, sound, calm } = room(), coarse = matchMedia('(pointer:coarse)').matches, clean = params.has('clean') || CAP;
  const now = new Date(), clockAt = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds(), asked = params.get('hour'), late = clean ? false : asked ? asked === 'night' : now.getHours() < 7 || now.getHours() >= 18;
  const { stage, renderer, scene, camera } = world({ fov: FOV, near: 2, far: 120, tone: THREE.NoToneMapping, antialias: false, dpr: 2, budget: 3.4, min: .5 });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.autoClear = false; renderer.debug.checkShaderErrors = params.has('debug');
  const cv = stage.canvas; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'A miniature town in a wooden tray, seen from above: nine shops, a clock tower, a river, a harbour with a lighthouse and a train running round the rim.'); cv.style.opacity = 0;
  const gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info'), slow = /intel|uhd|iris|mali|adreno|swiftshader/i.test(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));

  /* ---------------------------------------------------------------- while it arrives */
  const bar = el('i'), pct = el('span', {}, '0%'), load = el('div', { className: 'ty-load', role: 'status' }, el('p', {}, 'Unpacking the town ', pct), el('div', { className: 'rails', ariaHidden: 'true' }, bar)); if (!clean) host.append(load);
  const u = (n) => ({ value: n === 2 ? new THREE.Vector2() : n === 3 ? new THREE.Vector3() : n === 4 ? new THREE.Vector4() : n === undefined ? null : n - 100 }), num = (v) => ({ value: v });
  const U = { uT: num(0), uFire: num(1), uClip: num(-9), uFade: num(1), uNight: num(0), uMixN: num(0), uLamps: num(0), uMirror: num(1) };
  for (const k of ['tDay', 'tNight', 'tNeon', 'tGrain', 'tSign', 'tCloth', 'tMirror']) U[k] = u(); for (const k of ['cDay', 'cMoon', 'cLamp', 'cFire', 'cNeon', 'uFar', 'uZen', 'uSunD', 'uMoonD', 'uSunC', 'uMoonC', 'uGlow', 'uFoam']) U[k] = u(3); U.uTop = u(4); U.uLens = u(4); U.uRes = u(2);
  U.uSunD.value.set(-.62, .67, .40).normalize(); U.uMoonD.value.set(.47, .78, .42).normalize();
  const parcels = fetchTown(late, (k) => { bar.style.transform = `scaleX(${k})`; pct.textContent = `${Math.round(k * 100)}%`; }), lens = new Lens(renderer, slow ? 2 : 4);
  const mirror = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); U.tMirror.value = mirror.texture; let tall = false, flat = false /* a phone held sideways */, base = 0;
  stage.onResize((w, h, pr) => { const W = Math.max(2, Math.round(w * pr)), H = Math.max(2, Math.round(h * pr)), k = slow ? 3 : 2; lens.size(W, H); mirror.setSize(Math.ceil(W / k), Math.ceil(H / k)); U.uRes.value.set(W, H); flat = !clean && w > 540 && h <= 480; tall = w <= 720 && !flat; base = 0; });
  /* the programs are compiled on the side while the town downloads, and pictures go over one at a time, so the page never stops */
  const ready = (s = scene) => { renderer.setRenderTarget(lens.main); const p = renderer.compileAsync(s, camera); renderer.setRenderTarget(null); return p; }, early = Promise.all([lens.warm(), ready(scraps(U, [simple(U, '#fff')])), grain(lens.full).then((t) => { U.tGrain.value = t; })]);
  const put = async (got) => { for (const [k, n] of [['tDay', 'light-day.webp'], ['tNight', 'light-night.webp'], ['tNeon', 'light-neon.webp'], ['tSign', 'signs.webp'], ['tCloth', 'cloth.webp']]) if (got[n]) { if (got[n] instanceof Blob) U[k].value = await sheet(renderer, got[n]); else { renderer.initTexture(got[n]); U[k].value = got[n]; } } };
  const first = await parcels.first; await early;

  /* ---------------------------------------------------------------- the model */
  const rise = [num(CAP ? 3 : 0), num(CAP ? 3 : 0)], T = new Town(first['tray.json'], U), { data } = T, M = data.marks, D = data.dims, track = new Track(D);
  await put(first); T.add(first['tray-1.glb'], rise[0]); scene.add(T.root, T.table);
  const shops = SHOPS.map((s) => ({ ...s, g: T.part(s.id), box: T.boxes[s.id], up: new Spring(0, { stiffness: 230, damping: .52 }), hot: 0, url: link(s) }));
  const smoke = new Smoke(U, M, track), sparks = new Sparks(U, M), hands = clock(U, M), dial = new Dial(U, D); scene.add(smoke.mesh, dial.group); T.part('horae').add(hands.group); hands.group.position.sub(T.part('horae').position); T.part('fragua').add(sparks.mesh); sparks.mesh.position.sub(T.part('fragua').position);
  const far1 = beam(U, .04, .46, 4.2, .34), far2 = beam(U, .04, .46, 4.2, .34), tower = new THREE.Group(); tower.position.copy(V(M.beacon)); far2.rotation.y = Math.PI; tower.add(far1, far2); scene.add(tower);
  const front = beam(U, .02, .17, 1.0, .55); front.rotation.set(.10, Math.PI / 2, 0, 'YXZ'); front.position.set(M.headlamp[0], M.headlamp[2], 0);
  let cars = [], boats = [];

  /* ---------------------------------------------------------------- the camera */
  const orbit = new Orbit(stage, camera, { target: HOME.toArray(), yaw: YAW, pitch: innerWidth <= 720 ? .74 : .50, dist: 30, minPitch: .12, maxPitch: 1.36, drift: 0, when: (p) => !onDial(p) }), goal = HOME.clone(); let zoom = 1, near = 1;
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -.1), rayc = new THREE.Raycaster(), nd = new THREE.Vector2(), hitV = new THREE.Vector3(), pv = new THREE.Vector3(), at3 = HOME.toArray();
  const cast = (x, y) => { nd.set((x / stage.w) * 2 - 1, 1 - (y / stage.h) * 2); rayc.setFromCamera(nd, camera); return rayc.ray; };
  const pick = (x, y) => { const r = cast(x, y); let best = null, bd = 1e9; for (const s of shops) if (r.intersectBox(s.box, hitV)) { const d = hitV.distanceTo(r.origin); if (d < bd) { bd = d; best = s; } } return best; };
  const near2 = {}, mid = new THREE.Vector3(), close = (x, y) => { let best = null, bd = 58; for (const s of shops) { spot(s.box.getCenter(mid), near2); const d = Math.hypot(near2.x - x, near2.y - y); if (d < bd) { bd = d; best = s; } } return best; };   // a finger is wide
  const spot = (v, o) => { pv.copy(v).project(camera); o.x = (pv.x * .5 + .5) * stage.w; o.y = (.5 - pv.y * .5) * stage.h; return o; };

  /* ---------------------------------------------------------------- the hour */
  let deg = late ? NIGHT : DAY, want = deg, hour = hourOf(deg), held = false, chosen = !!asked, vel = 0, was = deg, moved = 0;
  const setHour = (d) => { chosen = true; want = d; sound.tone({ f: d === DAY ? 660 : 440, d: .5, g: .12, type: 'sine', wet: .5 }); };
  const slider = el('input', { type: 'range', min: 0, max: 100, step: 1, className: 'ty-hour', ariaLabel: 'Time of day, from noon to midnight', oninput: (e) => { chosen = true; want = lerp(DAY, NIGHT, e.target.value / 100); } });
  const bDay = el('button', { type: 'button', className: 'chip', onclick: () => setHour(DAY) }, 'Day'), bNight = el('button', { type: 'button', className: 'chip', onclick: () => setHour(NIGHT) }, 'Night'), dock = el('div', { className: 'dock ty-dock', role: 'group', ariaLabel: 'Time of day' }, bDay, bNight); ui.append(slider, dock);
  const dp = { x: -999, y: 0, r: 30 }, onDial = (p) => Math.hypot(p.x - dp.x, p.y - dp.y) < Math.max(24, dp.r * 1.25);

  /* ---------------------------------------------------------------- the cards */
  const veil = el('div', { className: 'ty-veil' }), cardName = el('strong'), cardLine = el('span'), cardGo = el('span', { className: 'go' }), card = el('a', { className: 'ty-card', target: '_blank', rel: 'noopener' }, cardName, cardLine, cardGo); card.inert = true; host.append(veil, card);
  let sel = null, by = '', shown = null, pressedOn = null; const cp = { x: 0, y: 0 };
  ui.append(el('nav', { className: 'ty-list', ariaLabel: 'The nine shops' }, ...shops.map((s) => { const e = el(s.url ? 'a' : 'button', { onfocus: () => { if (e.matches(':focus-visible')) { sel = s; by = 'key'; } }, onblur: () => { if (by === 'key' && sel === s) { sel = null; by = ''; } } }, `${s.name}. ${s.line}`); if (s.url) { e.href = s.url; e.target = '_blank'; e.rel = 'noopener'; } return e; })));
  const dress = (s) => { cardName.textContent = s.name; cardLine.textContent = s.line; cardGo.hidden = !s.url; if (s.url) { card.href = s.url; cardGo.innerHTML = 'Open the site ' + ARROW; } else card.removeAttribute('href'); hang(); };
  /* a card hangs over the roof of its shop, but never on the switch or the menu: on a phone the switch stands above the town, on a computer below it */
  let roof = 215, floor = 40, half = 139; const hang = () => { const d = dock.getBoundingClientRect(), up = d.top < stage.h / 2; half = card.offsetWidth / 2 + 14; roof = flat ? 44 + card.offsetHeight : Math.max(215, (up ? d.bottom : 52) + 8 + card.offsetHeight); floor = up ? 40 : stage.h - d.top + 12; }; stage.onResize(() => { if (sel) hang(); });
  /* on a phone held sideways the town has all the height there is, between the title, the switch and the way on. Where these end is measured, twice a second */
  let words = null, reached = -1; const reach = (t) => { if (!flat) { words = null; return; } if (words && t < reached) return; reached = t + .5; const r = (q) => document.querySelector(q).getBoundingClientRect(), a = r('.label'), b = r('.next'), d = dock.getBoundingClientRect(); words = { lx: a.right + 10, ly: a.top - 8, nx: b.left - 10, ny: b.top - 8, dx: d.left - 10, dy: d.bottom + 8 }; };
  let pinch = 0; cv.addEventListener('touchmove', (e) => { if (e.touches.length !== 2) return; const [a, b] = e.touches, d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (pinch) zoom = clamp(zoom * pinch / d, .24, 1.3); pinch = d; }, { passive: true }); cv.addEventListener('touchend', () => { pinch = 0; });

  /* ---------------------------------------------------------------- light for the hour */
  const bg = [0, 0, 0], far = [1, 1, 1]; let css = '', ink = '';
  function light(t) {
    const s = hour, day = 1 - smooth(.10, .74, s), dusk = Math.exp(-(((s - .42) / .20) ** 2)), moon = smooth(.46, 1, s), c = `rgb(${page(s, bg).map((v) => Math.round(v * 255)).join(' ')})`;
    if (c !== css) { css = c; const x = undo(bg, far.map((v) => Math.max(v, 1e-3))); far[0] = x[0]; far[1] = x[1]; far[2] = x[2]; document.documentElement.style.setProperty('--bg', c); document.body.style.setProperty('--bg', c); const l = bg.map((v) => v ** 2.2), k = l[0] * .2126 + l[1] * .7152 + l[2] * .0722 < .19 ? 'light' : 'dark'; if (k !== ink) document.body.dataset.ink = ink = k; }
    U.uNight.value = s; U.uMixN.value = smooth(.35, .8, s); U.uLamps.value = smooth(.40, .80, s) * 1.08; U.uFire.value = calm() ? 1 : 1 + .16 * Math.sin(t * 9.1) * Math.sin(t * 5.3 + 1) + .10 * Math.sin(t * 17.3);
    U.cDay.value.set((.95 + .24 * dusk) * day, (.90 - .16 * dusk) * day, (.86 - .36 * dusk) * day); U.cMoon.value.set(.150, .215, .46).multiplyScalar(moon); U.cLamp.value.set(1, .57, .24).multiplyScalar(1.5); U.cFire.value.set(1, .37, .10).multiplyScalar(lerp(.8, 2.3, s)); U.cNeon.value.setScalar(2.0);
    U.uFar.value.set(far[0], far[1], far[2]); U.uZen.value.set(lerp(.80, .040, s), lerp(.94, .058, s), lerp(1.16, .15, s)).multiplyScalar(lerp(1, .9, dusk)); U.uSunC.value.set(1, .80, .52).multiplyScalar(day); U.uMoonC.value.set(.42, .58, 1).multiplyScalar(moon * .8); U.uGlow.value.set(.85, .43, .17);
    lens.bloom = lerp(.05, .15, s); dial.shade(smooth(.3, .9, s));
  }

  /* ---------------------------------------------------------------- the train and the light it runs through */
  const a2 = [0, 0], b2 = [0, 0], PR = data.probes, probe = (d, m) => { const x = (((d / track.L) % 1) + 1) % 1 * PR.length, i = Math.floor(x), f = x - i, p = PR[i % PR.length], q = PR[(i + 1) % PR.length], g = (k) => p[k] + (q[k] - p[k]) * f; m.pDay.value.set(g(0), g(1), g(2)); m.pNgt.value.set(g(3), g(4), g(5)); m.pNeon.value.set(g(6), g(7), g(8)); };
  const roll = (d) => cars.forEach((c, i) => { const p = d - i * GAP - (i ? .05 : 0); track.at(p - .15, a2); track.at(p + .15, b2); c.g.position.set((a2[0] + b2[0]) / 2, D.TOP, -(a2[1] + b2[1]) / 2); c.g.rotation.y = Math.atan2(b2[1] - a2[1], b2[0] - a2[0]); for (const m of c.mats) probe(p, m.uniforms); });

  /* ---------------------------------------------------------------- the second parcel */
  let whole = false; const second = async (got) => {
    await put(got); T.add(got['tray-2.glb'], rise[1]); cars = ['loco', ...Array.from({ length: 9 }, (_, i) => 'wag' + i)].map((n) => ({ g: T.part(n), mats: T.part(n).userData.mats })); boats = [0, 1, 2].map((i) => ({ g: T.part('boat' + i), y: T.part('boat' + i).position.y, i })); T.part('loco').add(front);
    for (const c of cars) c.g.visible = false; await ready(); whole = true;
  };
  if (CAP) await second(await parcels.rest); else parcels.rest.then(second).catch((e) => console.warn(e));

  /* ---------------------------------------------------------------- every frame */
  const bed = sound.bed({ type: 'lowpass', f: 420, q: .6 }); let up = 0, up2 = 0, beat = 0, went = 0, still = 0, hover = null, lit = false, focus = 0, t0 = -1, shows = 0; const swing = (t) => YAW + (tall ? .30 : .52) * Math.sin(t * (CAP ? .36 : .15) - (CAP ? .55 : 0)), one = {}, two = {}, three_ = {}, col = new THREE.Color(), tip = new THREE.Vector3();
  const reel = (t) => { if (CAP) return t < 3.55 ? DAY : t < 4.9 ? lerp(DAY, NIGHT, smooth(3.55, 4.9, t)) : NIGHT; return (Math.floor(t / 26) + (late ? 1 : 0)) % 2 ? NIGHT : DAY; };   // noon, then the light goes, and back again
  await ready();
  stage.run((dt, t) => {
    if (t0 < 0) t0 = t; const p = stage.pointer, auto = !p.user || p.idle > stage.autoAfter, quiet = calm() && !CAP; U.uT.value = t;
    if (CAP) up = clamp((t - 1.05) * 1.15, 0, 3); else if (quiet) up = 3; else if (whole || t - t0 > 1) up = Math.min(3, up + dt * 1.05); up2 = CAP ? Math.max(0, up - .3) : whole ? (quiet ? 3 : Math.min(3, up2 + (up > .5 ? dt * 1.05 : 0))) : 0; rise[0].value = up; rise[1].value = up2; if (up2 > 0 && cars.length) for (const c of cars) c.g.visible = true;

    /* the hour: dragged along its wire, picked with the switch, or left alone */
    if (p.pressed && !p.auto && onDial(p)) { held = chosen = true; moved = 0; }
    if (held) { moved += Math.abs(p.dx) + Math.abs(p.dy); if (moved > 5) { spot(dial.at(170), one); spot(dial.at(10), two); spot(dial.at(90), three_); want = clamp(Math.acos(clamp((p.x - three_.x) / (Math.abs(two.x - one.x) / 2 || 60) * Math.sign(two.x - one.x || 1), -1, 1)) * 360 / TAU, NIGHT, DAY); } if (!p.down) { held = false; if (moved <= 5) setHour(hour < .5 ? NIGHT : DAY); else want = hourOf(want) < .5 ? DAY : NIGHT; } }
    if (!chosen && auto && !quiet) want = reel(t - (CAP ? 0 : t0)); let aim = want; if (!U.tNight.value) aim = Math.max(aim, DAY - 20); if (!U.tDay.value) aim = Math.min(aim, NIGHT + 14);
    const step = damp(deg, aim, held ? 14 : CAP ? 30 : 2.1, dt) - deg; deg += held || CAP ? step : clamp(step, -46 * dt, 46 * dt); hour = hourOf(deg); const isN = hourOf(want) > .5; bDay.setAttribute('aria-pressed', !isN); bNight.setAttribute('aria-pressed', isN); if (document.activeElement !== slider) slider.value = Math.round(hourOf(want) * 100); slider.setAttribute('aria-valuetext', hour < .3 ? 'day' : hour > .7 ? 'night' : 'dusk'); light(t);

    /* the camera: yours, or a slow swing. fit() says how near it may come before the box touches the words */
    if (p.pressed && !held) { moved = 0; pressedOn = p.type === 'mouse' ? hover : pick(p.x, p.y) || close(p.x, p.y); } if (p.down && !held) moved += Math.abs(p.dx) + Math.abs(p.dy);
    if (p.wheel && !p.auto) { const z0 = zoom; zoom = clamp(zoom * Math.exp(p.wheel * .0011), .24, 1.25); if (zoom < z0) { if (cast(p.x, p.y).intersectPlane(plane, hitV)) goal.lerp(hitV.set(clamp(hitV.x, -5.4, 5.4), .5, clamp(hitV.z, -3.7, 3.7)), clamp((1 - zoom / z0) * 1.25)); } else goal.lerp(HOME, clamp((zoom / z0 - 1) * 2.2)); }
    if (zoom > .97) goal.lerp(HOME, 1 - Math.exp(-dt * 1.5));
    if (auto && !quiet && !held) { still += dt; const k = CAP ? 1 : 1 - Math.exp(-dt * .5 * Math.min(1, still / 3)); orbit.yaw += (swing(t - (CAP ? 0 : t0)) - orbit.yaw) * k; orbit.pitch += ((tall ? .74 : .50 + .05 * Math.sin((t - t0) * .11)) - orbit.pitch) * k; orbit.vy = orbit.vp = 0; if (still > 2) { zoom = damp(zoom, 1, .4, dt); goal.lerp(HOME, k); } } else still = 0;
    if (tall && auto && !quiet) goal.x = 2.3 * Math.sin((t - t0) * .21); if (by === 'key' && sel) { goal.set(sel.g.position.x * .8, .7, sel.g.position.z * .8); zoom = damp(zoom, .55, 3, dt); }
    for (const k of ['x', 'y', 'z']) orbit.target[k] = CAP ? goal[k] : damp(orbit.target[k], goal[k], 5, dt); reach(t); const f = fit(orbit.yaw, clamp(orbit.pitch, .12, 1.36), FOV / 57.2958, at3, stage.w, stage.h, words); base = base && !CAP ? damp(base, f.d, 6, dt) : f.d; near = CAP ? zoom : damp(near, zoom, 7, dt);
    const open = smooth(.5, .98, near); orbit.dist = orbit.to = base * near; orbit.minDist = orbit.maxDist = orbit.dist; orbit.pan[0] = -f.x * open; orbit.pan[1] = -f.y * open; orbit.update(Math.max(dt, 1e-3)); camera.updateMatrixWorld();
    const see = sel && near < .85 ? camera.position.distanceTo(sel.g.position) : camera.position.distanceTo(orbit.target); focus = focus && !CAP ? damp(focus, see, 5, dt) : see; U.uLens.value.set(focus, lerp(.052, .046, clamp(near)) * (tall ? .7 : 1), .016, lerp(.35, 2.4, clamp(near))); veil.style.opacity = tall ? 1 : (1 - smooth(.6, .93, near)).toFixed(3);

    /* shops: the one under your hand stands up a little. With nobody here they take turns */
    if (!p.auto && p.type === 'mouse' && p.inside && !p.down && !onDial(p)) hover = pick(p.x, p.y); else if (p.auto || !p.inside || held) hover = null; if (p.type === 'mouse' && by !== 'key' && !auto) { sel = hover; by = ''; }
    if (p.released && !held && moved < 7 && !p.auto) { if (p.type !== 'mouse') { sel = pressedOn; by = 'tap'; } else if (pressedOn?.url) open_(pressedOn.url); pressedOn = null; }
    if (by === 'tap' && p.down && moved > 30) { sel = null; by = ''; } if (auto && by !== 'key') { const x = t - t0 - (CAP ? 1.5 : 4), n = Math.floor(x / 5.2); sel = !quiet && x > 0 && up > 1.6 && x - n * 5.2 < 3.6 ? shops[n % 9] : null; by = 'show'; } else if (by === 'show') { sel = null; by = ''; }
    if (sel !== shown) { if (sel) { dress(sel); if (by !== 'show') sound.tone({ f: 300 + shops.indexOf(sel) * 34, d: .09, g: .12, type: 'triangle', lp: 1700 }); } card.dataset.on = !!sel && !clean; card.inert = !sel; shown = sel; }
    for (const s of shops) { s.up.to = sel === s ? .13 : 0; s.up.step(dt); s.g.position.y = Math.max(0, s.up.x); s.hot = damp(s.hot, sel === s ? 1 : 0, 10, dt); for (const m of s.g.userData.mats) m.uniforms.uHot.value = s.hot; }
    if (sel) { spot(tip.set(sel.g.position.x, sel.box.max.y + sel.up.x + .16, sel.g.position.z), cp); const y = Math.min(Math.max(cp.y, roof), stage.h - floor), x = clamp(cp.x, half + (words && y > words.ly ? words.lx - 14 : 0), (words ? words.dx + 14 : stage.w) - half); card.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; }
    cv.style.cursor = p.type !== 'mouse' ? '' : held ? 'grabbing' : onDial(p) ? 'grab' : p.down && moved > 7 ? 'grabbing' : hover ? (hover.url ? 'pointer' : 'default') : 'grab';

    /* life */
    const tt = quiet ? 0 : t; if (!quiet && up2 > 1.2) went += dt * SPEED; const way = 6.4 + went; roll(way); smoke.update(t, way + M.funnel[0], SPEED, quiet ? 0 : smooth(1.5, 2.4, up), whole); const hit = sparks.update(tt, lens.main.height / Math.tan(FOV / 114.59) / 2); if (hit && t > 2 && !quiet && near < .75) sound.tone({ f: 1870, d: .22, g: .05 * (1 - near), type: 'triangle', wet: .3 });
    hands.group.visible = sparks.mesh.visible = up > .95; hands.set(clockAt + t); for (const b of boats) { b.g.position.y = b.y + .014 * Math.sin(tt * 1.3 + b.i * 2.1); b.g.rotation.z = .045 * Math.sin(tt * 1.05 + b.i * 1.7); b.g.rotation.x = .035 * Math.sin(tt * .9 + b.i * 2.9); }
    tower.rotation.y = tt * .55; const dark = U.uLamps.value > .02; dial.lift = damp(dial.lift, held || (!p.auto && p.type === 'mouse' && onDial(p)) ? 1 : 0, 12, dt); vel = damp(vel, (deg - was) / Math.max(dt, 1e-3), 5, dt); was = deg; dial.set(deg, orbit.yaw * .9, clamp(vel * .004, -.35, .35) + .03 * Math.sin(tt * 1.1));
    spot(dial.disc.position, dp); dp.r = .56 / orbit.dist * stage.h / (2 * Math.tan(FOV / 114.59)); slider.style.transform = `translate(${dp.x.toFixed(1)}px,${dp.y.toFixed(1)}px)`; slider.style.setProperty('--r', `${dp.r.toFixed(1)}px`);
    const n = Math.floor(went * 3.1); if (n !== beat) { beat = n; if (near < 1.1) sound.noise({ d: .09, a: .02, g: .022 * clamp(1.5 - near), type: 'bandpass', f: n % 4 ? 520 : 760, q: 1.1 }); } bed.level(.012); const on = U.uLamps.value > .5; if (on !== lit) { lit = on; if (on && t > 1.5) [523, 659, 784, 1046].forEach((f, i) => sound.tone({ f, d: .9, a: .01 + i * .06, g: .06, type: 'sine', wet: .7 })); }

    /* the river first: the town upside down, then the picture itself */
    if (U.uMirror.value) {
      T.root.scale.y = -1; T.root.position.y = 2 * D.water; for (const w of T.wet) w.visible = false; U.uClip.value = D.water; T.table.visible = smoke.mesh.visible = dial.group.visible = tower.visible = front.visible = false;
      renderer.setRenderTarget(mirror); renderer.setClearColor(col.setRGB(lerp(far[0], U.uZen.value.x, .55), lerp(far[1], U.uZen.value.y, .55), lerp(far[2], U.uZen.value.z, .55)), 1); renderer.clear(); renderer.render(scene, camera);
      T.root.scale.y = 1; T.root.position.y = 0; for (const w of T.wet) w.visible = true; U.uClip.value = -9; T.table.visible = smoke.mesh.visible = dial.group.visible = true;
    }
    tower.visible = front.visible = dark; lens.draw(scene, camera, U.uFar.value);
    if (shows < 3 && ++shows === 2) { cv.style.transition = 'opacity .35s'; cv.style.opacity = 1; load.classList.add('gone'); done(); window.__ready = true; }
  });
  const open_ = (url) => window.open(url, '_blank', 'noopener');
  hint(coarse ? 'Drag to turn the box. Tap a shop.' : 'Drag to turn the box. Click a shop.');
  if (params.has('debug')) window.__ty = { state: () => ({ sel: sel?.id, by, moved, on: card.dataset.on, pressedOn: pressedOn?.id, zoom, near, p: { ...stage.pointer } }), pick, U, lens, orbit, dial, T, setHour, stage, renderer, look: (yaw, pitch, z, x = 0, y = .6, zz = 0) => { stage.pointer.user = true; stage.pointer.idle = 0; stage.pointer.auto = false; orbit.yaw = yaw; orbit.pitch = pitch; orbit.vy = orbit.vp = 0; zoom = near = z; goal.set(x, y, zz); orbit.target.copy(goal); } };
});
