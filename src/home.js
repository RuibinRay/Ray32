/*
 * The homepage: a prism, a walk through 32 rooms, and the list.
 * Scroll is measured in screens. 0 is the prism, IN is the threshold of room 0, then one STEP per room.
 */
import Lenis from 'lenis';
import { THREE } from './engine/three.js';
import { Stage, CAP, calm, store, ticker, params } from './engine/stage.js';
import { switches, markSeen, start, sorry, flat as without } from './engine/frame.js';
import { IN, STEP, SCREENS } from './home/way.js';
import { able } from './engine/gl.js';
import { sound } from './engine/audio.js';
import { goIn } from './engine/reel.js';
import { ROOMS, N } from './data.js';
import { clamp, lerp, smooth, damp, roomColor, roomHex } from './engine/math.js';
import { Prism } from './home/prism.js';
import { Enfilade } from './home/enfilade.js';
import { Plain } from './home/plain.js';
import { Words } from './home/words.js';
import { list } from './home/list.js';

const $ = (s) => document.querySelector(s);
window.__ready = false;

start(async () => {
  switches(); markSeen();
  const walk = $('#walk'), host = $('#stage'); walk.style.height = `${(SCREENS + 1) * 100}vh`;
  /* a phone's address bar comes and goes: the picture is as tall as the window ever gets, but it is composed for the part that is always there */
  const probe = host.parentNode.appendChild(document.createElement('i')); probe.className = 'low'; const low = (h) => Math.min(h, probe.offsetHeight || h);
  const stage = new Stage({ host, dpr: 2, budget: 4.2, min: 0.5, touch: 'pan-y' }); stage.external = true;
  /* some browsers have no 3D graphics, or have them switched off. There the same walk goes past flat pictures */
  let r = null; if (!without()) try { r = new THREE.WebGLRenderer({ canvas: stage.canvas, antialias: true, powerPreference: 'high-performance' }); able(r.getContext()); r.autoClear = false; r.debug.checkShaderErrors = params.has('errors'); r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; } catch (e) { r = null; console.warn(e); }
  const prism = r && new Prism(r), row = r ? new Enfilade(r) : new Plain(host), view = r ? stage.canvas : row.box, words = new Words($('#roll'));
  stage.canvas.setAttribute('aria-hidden', 'true');

  /* flat colour, between the two pictures. The rainbow hardens into 32 stripes; the last one rises to the middle, its
     mirror image follows from below, the sides close in, and the stripes have become 32 doorways, one inside the other. */
  const fold = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, transparent: true,
    uniforms: { uAsp: { value: 1 }, uLow: { value: new THREE.Vector2(0, 1) }, uFan: { value: new THREE.Vector4() }, uQ: { value: 0 }, uA: { value: 0 }, uTan: { value: 1 }, uCol: { value: ROOMS.map((_, i) => new THREE.Vector3(...roomColor(i))) }, uD: { value: new THREE.Vector4(5.98, 6.4, 1.2, 1.6) } },
    vertexShader: 'in vec3 position; out vec2 v; void main(){ v = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `precision highp float; in vec2 v; out vec4 o; uniform float uAsp, uQ, uA, uTan; uniform vec2 uLow; uniform vec4 uFan, uD; uniform vec3 uCol[32];
      float ss(float a, float b, float x){ x = clamp((x - a) / (b - a), 0., 1.); return x * x * (3. - 2. * x); }
      vec3 at(float k){ k = clamp(k, 0., 31.); int i = int(k); return mix(uCol[i], uCol[min(i + 1, 31)], fract(k)); }
      void main(){
        vec2 p = vec2(v.x * uAsp, (v.y - uLow.x) * uLow.y), e = vec2(uFan.x * uAsp, (uFan.y - uLow.x) * uLow.y);
        float fan = (atan(p.y - e.y, p.x - e.x) - uFan.z) / (uFan.w - uFan.z) * 31.;            // stripe number where the real fan is
        float turn = ss(.10, .62, uQ), mid = (uFan.z + uFan.w) * .5, th = mid * (1. - turn), c = cos(th), n = sin(th);
        vec2 r = vec2(c * p.x + n * p.y, -n * p.x + c * p.y);                                   // along and across the stripes
        float far = -n * (0. - e.x) + c * (0. - e.y), span = max(.35, length(e)) * (uFan.z - uFan.w); // the fan's width where the screen's middle is
        float v0 = mix(-.5 * span * .98, 0., ss(.16, .80, uQ)), side = ss(.34, .92, uQ), up = mix(1. / span, uTan / uD.w, ss(.3, .95, uQ));
        float g = max(abs(r.y - v0) * up, abs(r.x) * side * side * uTan / uD.z);                // 0 at the last doorway, grows outwards
        float line = 31. * (1. - g), deep = (1. / max(g, 1e-4) - uD.x) / uD.y + 1., k = mix(line, deep, ss(.45, 1., uQ));
        k = mix(fan, k, ss(.0, .22, uQ)); 
        float w = clamp(fwidth(k), 1e-4, 1.), hard = floor(k) + smoothstep(1. - w, 1., fract(k)); k = mix(k, hard - .0, ss(.02, .26, uQ));
        vec3 col = at(k); col *= mix(1., mod(floor(clamp(hard, 0., 31.)), 2.) > .5 ? .84 : 1.04, ss(.5, .9, uQ));
        col = mix(col * 12.92, 1.055 * pow(max(col, 0.), vec3(1. / 2.4)) - .055, step(.0031308, col));
        o = vec4(col, uA * mix(smoothstep(-1.2, .4, fan) * smoothstep(32.2, 30.6, fan), 1., ss(.0, .16, uQ)));
      }` });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), fold); quad.frustumCulled = false; const foldScene = new THREE.Scene(); foldScene.add(quad); const flat = new THREE.Camera();
  /* the gallery fades in over it */
  const mixRT = new THREE.WebGLRenderTarget(4, 4, { samples: 4 }), show = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, transparent: true, uniforms: { t: { value: mixRT.texture }, a: { value: 0 } }, vertexShader: 'in vec3 position; out vec2 v; void main(){ v = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'precision highp float; in vec2 v; out vec4 o; uniform sampler2D t; uniform float a; void main(){ o = vec4(texture(t, v).rgb, a); }' });
  const showQuad = new THREE.Mesh(quad.geometry, show); showQuad.frustumCulled = false; const showScene = new THREE.Scene(); showScene.add(showQuad);

  /* the first picture (#dawn) stands where the style sheet put it, and the drawn one comes up over it */
  const place = () => { const a = $('#dawn')?.getBoundingClientRect(); if (!a?.width) return null; const b = host.getBoundingClientRect(); return { left: a.left - b.left, top: a.top - b.top, width: a.width }; };
  stage.onResize((w, h, pr) => { const q = low(h); if (!r) { row.resize(w, h, q, place()); return; } r.setPixelRatio(pr); r.setSize(w, h, false); prism.resize(w, h, pr, q, place()?.left); row.resize(w, h, pr, q); mixRT.setSize(Math.round(w * pr), Math.round(h * pr)); fold.uniforms.uAsp.value = w / q; fold.uniforms.uLow.value.set(1 - q / h, h / q); });
  row.load('').then(() => { window.__ready = true; if (!CAP && r) row.ahead(mixRT, [[foldScene, flat], [showScene, flat]]).catch((e) => console.warn(e)); }).catch((e) => { window.__ready = true; sorry(e); });

  /* ---- scrolling: weight, then it settles on a room */
  let y = CAP ? 0 : scrollY, lenis = null, seek = null;
  const vh = () => host.getBoundingClientRect().height || innerHeight, S = () => (seek !== null ? seek : y / vh());
  const stops = [0, ...ROOMS.map((_, i) => IN + i * STEP)], end = SCREENS + 1;
  if (!CAP) {
    lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.9, touchMultiplier: 1.1 }); window.__lenis = lenis;
    lenis.on('scroll', () => { y = lenis.scroll; });
    addEventListener('wheel', () => { lastInput = 0; wheel = true; }, { passive: true }); addEventListener('touchmove', () => { lastInput = 0; wheel = false; }, { passive: true }); addEventListener('touchstart', () => (touching = true), { passive: true }); addEventListener('touchend', () => { touching = false; lastInput = 0; }, { passive: true });
  }
  /* a turned phone or a dragged window: the way is counted in windows, and you stay in the room you are in */
  let high = vh(), here = 0; const keep = () => { const h = vh(), was = high; if (Math.abs(h - was) < 1) return; high = h; if (!lenis) return; const s = Math.min(here, SCREENS + 1); lenis.resize(); const px = s * h + (here - s) * was; if (Math.abs(px - lenis.scroll) < h * 0.12) return; /* a few steps: rather that than stopping a page that glides */ settling = false; lenis.scrollTo(px, { immediate: true, force: true }); y = lenis.scroll; };
  /* what the picture does not cover, and a phone's own bars, take the colour of the hall */
  const theme = $('meta[name=theme-color]'), pin = host.parentNode, cinema = $('#film'); let ground = '#000000'; const tint = (c) => { if (c === ground) return; ground = c; document.body.style.background = pin.style.background = c; theme?.setAttribute('content', c); };
  let lastInput = 9, wheel = false, touching = false, settling = false, lit = scrollY > innerHeight * 0.4 || location.hash ? 99 : 0, struck = false, HIT = 1.05;
  const to = (s, dur = 1.15) => { if (!lenis) { seek = s; return; } settling = true; lenis.scrollTo(s * vh(), { duration: calm() ? 0.01 : dur, easing: (t) => 1 - (1 - t) ** 3.2, onComplete: () => (settling = false) }); };
  const nearest = (s) => stops.reduce((a, b) => (Math.abs(b - s) < Math.abs(a - s) ? b : a));
  /* it settles the way you pushed: a nudge goes on to the next room, only the smallest touch springs back to where it stood */
  let stood = nearest(y / vh()), dir = 1; const aim = (s) => (Math.abs(s - stood) < .05 ? stood : dir > 0 ? stops.find((q) => q > s - .06) ?? stops[N] : stops.findLast((q) => q < s + .06) ?? 0);
  const stepBy = (d) => { const s = S(); if (s > stops[N] + STEP * .6) return false; let i = stops.findIndex((q) => q > s - 0.12); if (i < 0) i = stops.length - 1; if (Math.abs(stops[i] - s) > 0.14 && d < 0) i--; else if (Math.abs(stops[i] - s) <= 0.14) i += d; i = clamp(i, 0, stops.length); to(i === stops.length ? end : stops[i], 1.25); return true; };
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input,textarea,button,a') && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return; const s = S(); if (s > SCREENS) return;
    if (['ArrowDown', 'ArrowRight', 'PageDown', ' '].includes(e.key)) { if (stepBy(1)) e.preventDefault(); } else if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key)) { if (stepBy(-1)) e.preventDefault(); } else if (e.key === 'Enter' && now >= 0) go(now);
  });

  /* ---- going in */
  const P = stage.pointer, line = $('#line'), enter = $('#enter'), intro = $('#intro'), caption = $('#caption'), foot = $('#caption .foot'); let now = -1, dark = null, downAt = null;
  /* upright, the word stands between the picture above it and the sentence below it */
  const fit = () => words.resize(stage.w, row.portrait, row.portrait ? caption.offsetTop + caption.offsetHeight - foot.offsetHeight - parseFloat(getComputedStyle(foot).marginTop) - low(stage.h) * row.under - 10 : undefined);
  stage.onResize(fit); document.fonts?.ready.then(fit);
  const go = (i) => { sound.tone({ f: 420, to: 880, d: 0.2, g: 0.08 }); location.href = ROOMS[i].href; };
  host.addEventListener('pointerdown', (e) => { downAt = [e.clientX, e.clientY]; });
  host.addEventListener('click', (e) => { if (e.target.closest('a,button') || !downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 8) return; const s = S(); if (s < IN * 0.5) to(IN, 2.2); else if (now >= 0 && Math.abs(s - stops[now + 1]) < 0.3) go(now); });
  document.querySelectorAll('.spectrum a').forEach((a) => a.addEventListener('click', (e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); const i = +a.dataset.roomI, d = Math.abs(S() - stops[i + 1]); to(stops[i + 1], clamp(0.8 + d * 0.16, 1, 3.4)); }));
  const hash = () => { const id = location.hash.slice(1); const i = ROOMS.findIndex((q) => q.id === id); if (i >= 0) { if (lenis) lenis.scrollTo(stops[i + 1] * vh(), { immediate: true, force: true }); else seek = stops[i + 1]; y = stops[i + 1] * vh(); } };
  addEventListener('hashchange', hash);
  /* after a reload, or on the way back, the browser puts you where you stood. That counts for more than a room's name in the address, which may be ten halls old */
  const came = performance.getEntriesByType('navigation')[0]?.type; requestAnimationFrame(() => { if (!came || came === 'navigate' || scrollY < 2) hash(); });
  /* the colour of the place you leave, for the first paint the next time (the script in the head of the page, tools/home.mjs) */
  addEventListener('pagehide', () => { try { sessionStorage.setItem('ray.stood', here < IN * .55 ? '' : `${ground} ${document.body.dataset.ink}`); } catch { /* private window */ } });

  /* hold X and look through everything */
  let through = false; const film = (v) => { if (v === through) return; through = v; document.documentElement.classList.toggle('xray', v); if (now >= 0) line.textContent = v ? row.facts(now) : ROOMS[now].line; dark = null; if (v) sound.tone({ f: 110, to: 220, d: 0.35, g: 0.06, wet: .5 }); };
  addEventListener('keydown', (e) => { if ((e.key === 'x' || e.key === 'X') && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) film(true); }); addEventListener('keyup', (e) => { if (e.key === 'x' || e.key === 'X') film(false); }); addEventListener('blur', () => film(false));
  for (const b of document.querySelectorAll('[data-xray]')) { b.addEventListener('pointerdown', (e) => { b.setPointerCapture?.(e.pointerId); film(true); }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(k, () => film(false)); b.addEventListener('contextmenu', (e) => e.preventDefault()); }

  const lower = ['#all', '#film', '#made', 'footer'].map($).filter((e) => e && !e.hidden), top = $('.top'); let under = null;
  const marks = [...document.querySelectorAll('.spectrum a')]; const look = { x: 0, y: 0 };
  stage.run((dt, t) => {
    keep(); lenis?.raf(performance.now()); lastInput += dt;
    const s = (here = S());
    /* below the walk the header takes the colour of what is under it, and steps aside while you scroll down */
    if (s > end - 1.02) { const on = lower.findLast((e) => e.getBoundingClientRect().top <= 34), v = lenis ? lenis.velocity : 0; if (on !== under) { under = on; top.classList.toggle('solid', !!on); if (on) { document.body.dataset.ink = on.id === 'all' && !through ? 'dark' : 'light'; top.style.setProperty('--under', on.id === 'all' && !through ? '#fff' : '#000'); dark = null; } } if (Math.abs(v) > 0.4 || !on) top.classList.toggle('away', !!on && v > 0); } else if (under) { under = null; dark = null; top.classList.remove('away', 'solid'); }
    if (s > end + 0.02) { tint(cinema.getBoundingClientRect().top > vh() * 0.5 ? '#ffffff' : '#000000'); return; }  // the list has covered the picture
    if (lenis) {
      /* a wheel says at once where it is going; a finger lets go, and then the page has to run out first. Speed in pixels per sixtieth of a second, so that fast screens feel the same */
      const goal = wheel ? lenis.targetScroll / vh() : s, v = wheel ? (goal - s) * vh() : lenis.velocity / (dt * 60), near = nearest(s); if (!settling && Math.abs(v) > 0.8) dir = Math.sign(v); if (!touching && !settling && Math.abs(near - s) < 0.004 && Math.abs(near - goal) < 0.004) stood = near;
      if (!settling && !touching && lastInput > 0.16 && lastInput < 3 && (wheel || Math.abs(v) < 1.2) && goal < stops[N] + 0.3) { const n = aim(goal); if (Math.abs(n - s) > 0.004) to(n, clamp(0.7 + Math.abs(n - s) * 0.95, 0.8, 2.2)); }
    }
    if (settling && lastInput < 0.05) settling = false;

    const p = clamp(s / IN), zoom = smooth(0.02, 0.58, p), q = clamp((p - 0.44) / 0.46), into = smooth(0.86, 1.0, p), walkT = (s - IN) / STEP;
    look.x = P.user || P.inside ? P.nx : Math.sin(t * 0.3) * 0.25; look.y = P.user || P.inside ? P.ny : 0; if (P.type !== 'mouse') look.x = look.y = 0; look.on = P.type === 'mouse' && P.inside && !P.auto;
    if (r) { r.setRenderTarget(null); r.setClearColor(0x000000, 1); } else row.draw(p, walkT, dt, calm());
    if (r && p < 0.999) {
      /* first light: the beam crosses the dark, meets the A at HIT seconds and comes out as 32 colours */
      if (lit < HIT + 3) { lit += dt; const a = clamp(lit / HIT), b = Math.max(0, lit - HIT); prism.first = calm() || s > 0.05 && lit > HIT ? Infinity : prism.reach - (prism.reach - (prism.enter ?? prism.reach - 190)) * (1 - a) ** 1.15 + (b > 0 ? 34 * Math.min(1, b / 0.10) + 620 * Math.max(0, b - 0.10) ** 1.5 : 0); if (lit >= HIT + 3) prism.first = Infinity; if (!struck && b > 0) { struck = true; sound.tone({ f: 587, d: 1.6, g: 0.05, wet: 0.9 }); } }
      prism.uDim.value = 1; prism.update(dt, t, P.user && !P.auto ? P : null, zoom); prism.render(null);
      const f = prism.fan(); fold.uniforms.uFan.value.set(f.x, f.y, f.red, f.violet); fold.uniforms.uQ.value = q; fold.uniforms.uA.value = smooth(0.40, 0.52, p); fold.uniforms.uTan.value = Math.tan(row.cam.fov * Math.PI / 360);
      if (p > 0.40) r.render(foldScene, flat);
    }
    row.through = through; row.fx = damp(row.fx ?? 0, through ? 1 : 0, through ? 9 : 7, dt);
    if (r && row.ready && (p > 0.80)) {
      row.hot = -1; if (now >= 0 && !P.auto && P.type === 'mouse') { const b = row.rect(now); if (b && P.x > b.x && P.x < b.x + b.w && P.y > b.y && P.y < b.y + b.h) row.hot = now; }
      row.update(dt, p < 0.999 ? -1 : walkT, look, calm());
      if (into < 0.999) { row.render(mixRT); show.uniforms.a.value = into; r.setRenderTarget(null); r.render(showScene, flat); } else row.render(null);
      stage.canvas.style.cursor = 'pointer';
    } else host.style.cursor = !r && p > .8 ? 'pointer' : stage.canvas.style.cursor = '';

    /* words and colours of the frame around it */
    const i = p < 0.9 ? -1 : clamp(Math.round(walkT), 0, N - 1);
    if (i !== now) { if (i >= 0) { words.show(i); line.textContent = through ? row.facts(i) : ROOMS[i].line; enter.href = ROOMS[i].href; enter.setAttribute('aria-label', 'Go into ' + ROOMS[i].word); sound.tone({ f: 260 * 2 ** (i / 12), d: 0.12, g: 0.035, wet: .4 }); } caption.classList.toggle('on', i >= 0); marks.forEach((a, k) => (k === i ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'))); now = i; }
    const away = smooth(N - 0.62, N - 0.2, walkT); caption.style.opacity = away > 0 ? 1 - away : ''; caption.style.pointerEvents = away > .5 ? 'none' : '';
    tint(p < 0.55 || through ? '#000000' : walkT > N - 0.5 ? '#ffffff' : roomHex(clamp(Math.round(walkT), 0, N - 1)));
    intro.style.opacity = 1 - smooth(0.02, 0.2, p); intro.style.visibility = p > 0.2 ? 'hidden' : ''; const k = p < (!r ? 0.55 : prism.portrait ? 0.47 : 0.43) /* from here on the colours stand behind the menu */ || through; if (k !== dark && !under) { dark = k; document.body.dataset.ink = k ? 'light' : 'dark'; }
  });
  /* ---- nobody there? Then the page walks by itself: through the prism, from room to room, and from the last one back to the light.
     Any touch, key, wheel or movement of the mouse takes over; some seconds later it goes on from wherever you are */
  if (lenis && !params.has('stay')) {
    let quiet = 0, need = HIT + 1.9, walking = false; const mine = () => { quiet = 0; need = 7; walking = false; };
    for (const k of ['wheel', 'touchstart', 'touchmove', 'pointerdown', 'pointermove', 'keydown']) addEventListener(k, (e) => { if (e.isTrusted) mine(); }, { passive: true, capture: true });
    ticker((dt) => {
      const s = S(); if (calm() || through || touching || s > stops[N] + .3 || document.activeElement?.matches?.(':focus-visible')) { quiet = 0; return; }
      if (settling) return; if ((quiet += dt) < need) return;
      const i = stops.findIndex((q) => q > s + .12); quiet = 0; need = 2.3; walking = true; lastInput = 9;
      if (i >= 0) { to(stops[i], i === 1 ? 3.6 : 1.5); return; }
      /* after the last room it gets dark for a moment, and the light comes in again. Running back past 32 colours would flicker */
      need = HIT + 3; view.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 600, easing: 'ease-in', fill: 'forwards' }).onfinish = (e) => { if (walking) { lenis.scrollTo(0, { immediate: true, force: true }); lit = 0; struck = false; } requestAnimationFrame(() => { view.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500 }); e.target.cancel(); }); };
    });
  }
  list();
  /* the film: the upright cut for an upright window, sound and all, once somebody asks for it. Turn the phone before that and it is the other one; once it runs, the frame keeps its shape */
  const film0 = $('#film'), v = $('#trailer'), shape = () => { if (!v || film0.classList.contains('on')) return; const up = innerHeight > innerWidth, still = `assets/trailer${up ? '-tall' : ''}.jpg`; film0.classList.toggle('tall', up); if (v.getAttribute('poster') !== still) v.poster = still; };
  shape(); addEventListener('resize', shape);
  film0?.querySelector('.play').addEventListener('click', () => { const up = film0.classList.contains('tall'); v.src = up ? v.dataset.tall : v.dataset.wide; v.controls = true; goIn(v, v.parentNode, up, ROOMS[0].href); film0.classList.add('on'); v.play().catch(() => {}); });
  $('[data-top]')?.addEventListener('click', (e) => { e.preventDefault(); if (lenis) lenis.scrollTo(0, { duration: calm() ? 0.01 : 3.2, easing: (t) => 1 - (1 - t) ** 4 }); });
  window.__home = { seek: (v) => { seek = v; }, hitAt: (s) => { HIT = s; lit = 0; struck = true; }, pic: (id) => row.rect(ROOMS.findIndex((r) => r.id === id)), stops, IN, STEP, SCREENS, row, prism, words };
});
