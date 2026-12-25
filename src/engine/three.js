/*
 * three.js on a Stage. Rooms that need a real scene graph start here:
 *   const { stage, renderer, scene, camera, orbit } = world({ fov: 35, shadows: true });
 *   stage.run((dt, t) => { orbit.update(dt); renderer.render(scene, camera); });
 */
import * as THREE from 'three';
import { Stage, params } from './stage.js';
import { able } from './gl.js';
import { clamp, damp } from './math.js';
export { THREE };

export function world({ fov = 35, near = 0.1, far = 200, shadows = false, exposure = 1, tone = THREE.AgXToneMapping, alpha = false, antialias = true, dpr = 2, budget = 5, min = 0.5, touch = 'none', ...rest } = {}) {
  const stage = new Stage({ dpr, budget, min, touch, ...rest }); stage.external = true;
  const renderer = new THREE.WebGLRenderer({ canvas: stage.canvas, antialias, alpha, powerPreference: 'high-performance' }); able(renderer.getContext());
  renderer.toneMapping = tone; renderer.toneMappingExposure = exposure; renderer.debug.checkShaderErrors = params.has('errors');      // looking for mistakes in a shader stops the page at its first use
  if (shadows) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; }
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(fov, 1, near, far);
  stage.onResize((w, h, pr) => { renderer.setPixelRatio(pr); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); });
  return { stage, renderer, scene, camera };
}

/** Drag to orbit, with inertia, limits and a slow drift while nobody is touching it. */
export class Orbit {
  constructor(stage, camera, { target = [0, 0, 0], yaw = 0.6, pitch = 0.4, dist = 8, minPitch = 0.05, maxPitch = 1.45, minYaw = -Infinity, maxYaw = Infinity, drift = 0.08, wheel = false, minDist = dist * 0.5, maxDist = dist * 1.6, when = () => true, pan = [0, 0] } = {}) {
    Object.assign(this, { stage, camera, yaw, pitch, dist, minPitch, maxPitch, minYaw, maxYaw, drift, wheel, minDist, maxDist, when, pan });
    this.target = new THREE.Vector3(...target); this.vy = 0; this.vp = 0; this.to = dist; this.grabbing = false;
  }
  update(dt) {
    const p = this.stage.pointer;
    if (p.pressed) this.grabbing = this.when(p);
    if (!p.down) this.grabbing = false;
    if (this.grabbing) { this.vy = -p.dx * 0.0055 / dt; this.vp = p.dy * 0.0045 / dt; this.yaw -= p.dx * 0.0055; this.pitch += p.dy * 0.0045; }
    else { this.yaw += this.vy * dt; this.pitch += this.vp * dt; const k = Math.exp(-3.2 * dt); this.vy *= k; this.vp *= k; if (!p.user || p.idle > 4) this.yaw += this.drift * dt; }
    if (this.wheel && p.wheel) this.to = clamp(this.to * Math.exp(p.wheel * 0.0009), this.minDist, this.maxDist);
    this.dist = damp(this.dist, this.to, 7, dt);
    this.pitch = clamp(this.pitch, this.minPitch, this.maxPitch); this.yaw = clamp(this.yaw, this.minYaw, this.maxYaw);
    this.apply();
  }
  apply() {
    const c = Math.cos(this.pitch), { target: t, camera, dist: d } = this;
    camera.position.set(t.x + Math.sin(this.yaw) * c * d, t.y + Math.sin(this.pitch) * d, t.z + Math.cos(this.yaw) * c * d);
    camera.lookAt(t);
    if (this.pan[0] || this.pan[1]) camera.setViewOffset(this.stage.w, this.stage.h, this.pan[0] * this.stage.w, this.pan[1] * this.stage.h, this.stage.w, this.stage.h); else camera.clearViewOffset?.();
  }
}

/** A ray from the camera through the pointer. */
const _r = new THREE.Raycaster(), _v = new THREE.Vector2();
export function pointerRay(stage, camera) { _v.set(stage.pointer.nx, stage.pointer.ny); _r.setFromCamera(_v, camera); return _r; }
export function onPlane(stage, camera, plane, out = new THREE.Vector3()) { return pointerRay(stage, camera).ray.intersectPlane(plane, out); }

/** Turn a glyph outline (y down, cap height 100) into a three.js Shape, centred on nothing: use layout() for x. */
export function glyphShape(d) {
  const sh = new THREE.Shape(); let x = 0, y = 0;
  const f = (s) => +s;
  const tok = d.match(/[MLHVAZ]|-?\d*\.?\d+/g); let i = 0, cmd = '';
  while (i < tok.length) {
    if (/[MLHVAZ]/.test(tok[i])) cmd = tok[i++];
    if (cmd === 'Z') { sh.closePath(); continue; }
    if (cmd === 'M' || cmd === 'L') { x = f(tok[i++]); y = f(tok[i++]); cmd === 'M' ? sh.moveTo(x, -y) : sh.lineTo(x, -y); if (cmd === 'M') cmd = 'L'; }
    else if (cmd === 'H') { x = f(tok[i++]); sh.lineTo(x, -y); }
    else if (cmd === 'V') { y = f(tok[i++]); sh.lineTo(x, -y); }
    else if (cmd === 'A') {
      let rx = f(tok[i++]), ry = f(tok[i++]); i++; const la = +tok[i++], sw = +tok[i++], nx = f(tok[i++]), ny = f(tok[i++]);
      const dx = (x - nx) / 2, dy = (y - ny) / 2, L = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry); if (L > 1) { rx *= Math.sqrt(L); ry *= Math.sqrt(L); }
      const q = Math.max(0, (rx * rx * ry * ry - rx * rx * dy * dy - ry * ry * dx * dx) / (rx * rx * dy * dy + ry * ry * dx * dx)), k = (la === sw ? -1 : 1) * Math.sqrt(q);
      const cxp = k * rx * dy / ry, cyp = -k * ry * dx / rx, cx = cxp + (x + nx) / 2, cy = cyp + (y + ny) / 2;
      const a0 = Math.atan2((dy - cyp) / ry, (dx - cxp) / rx); let a1 = Math.atan2((-dy - cyp) / ry, (-dx - cxp) / rx), da = a1 - a0;
      if (!sw && da > 0) da -= Math.PI * 2; if (sw && da < 0) da += Math.PI * 2;
      const n = Math.max(6, Math.ceil(Math.abs(da) * 14)); for (let s = 1; s <= n; s++) { const a = a0 + da * s / n; sh.lineTo(cx + Math.cos(a) * rx, -(cy + Math.sin(a) * ry)); }
      x = nx; y = ny;
    } else i++;
  }
  return sh;
}
