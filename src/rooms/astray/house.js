/*
 * One room, one yard, one globe, each drawn two or three times at sizes 44 apart. Nothing here knows how deep the
 * visitor is: set() gets a level and how far into it the camera is, and puts the same few things in the right places.
 */
import * as THREE from 'three';
import { clamp, smooth } from '../../engine/math.js';
import { paint } from './paint.js';
import { Ball, beyond, pane, Wall } from './glass.js';
import { V } from './fall.js';

const m10 = (n) => ((n % 10) + 10) % 10, v3 = (x) => ({ value: new THREE.Vector3(...(x || [0, 0, 0])) }), num = (x) => ({ value: x });
/** What is different on some levels. */
export const lampOn = (n) => (m10(n) === 7 ? 0 : 1), catIn = (n) => m10(n) === 3, chairMoved = (n) => m10(n) === 5;

const HAZE = [.0125, .0215, .045], WARM = [.030, .017, .008];
const own = () => ({ uBall: { value: new THREE.Vector4(0, 0, 0, 1) }, uBall2: { value: new THREE.Vector4(0, 0, 0, 1) }, uIor: num(1), uIor2: num(1), uScale: num(1), uAir: num(1), uWater: num(1), uVeil: num(0), uCam: v3(), cHaze: v3(HAZE), uOn: num(1), uOnP: num(1), uFire: num(1), uTwin: num(0), uNear: num(1) });
const KIND = { cracks: { INDOOR: 1, BOTH: 1 }, room_b: { INDOOR: 1, SHEET: 1 }, floor: { INDOOR: 1, SHEET: 1, FLOOR: 1 }, room_s: { INDOOR: 1 }, rug: { INDOOR: 1, TWIN: 1 }, yard_b: { SHEET: 1 }, ground: { SHEET: 1 }, yard_s: {} };
const kind = (n) => KIND[n] || (n === 'snowman' ? KIND.yard_s : KIND.room_s);

/** Every kind of paint on a scrap of nothing, so the card can learn them while the house is still on its way. */
/* three.js compiles a material once more for shapes with normals, so the stand-ins for painted things have some too */
export function scraps(U, extra) { const g = new THREE.BufferGeometry(), s = new THREE.Scene(), n0 = new THREE.BufferAttribute(new Float32Array(9), 3), solid = new THREE.BufferGeometry().setAttribute('position', n0).setAttribute('normal', n0); g.setAttribute('position', n0); const kinds = Object.values(KIND).map((d) => paint(U, { ...own(), tLight: num(null) }, d)); for (const m of [...kinds, ...extra]) { const q = new THREE.Mesh(kinds.includes(m) ? solid : g, m); q.frustumCulled = false; s.add(q); } return s; }

/** Dark sheets behind the boards, so that the snow outside does not shine through the cracks. */
function cracks({ bw, fw }) {
  const p = [], q = (a, b, c, d) => p.push(...a, ...b, ...c, ...a, ...c, ...d), X = 2.17, Z = 1.87, Y0 = -.022, Y1 = 3.2; q([-X, Y0, Z], [X, Y0, Z], [X, Y0, -Z], [-X, Y0, -Z]); for (const s of [-1, 1]) q([s * X, Y0, -Z], [s * X, Y0, Z], [s * X, 2.4, Z], [s * X, 2.4, -Z]);
  for (const [[x0, x1, y0, y1], z] of [[bw, -Z], [fw, Z]]) { const r = (a, b, c, d) => q([a, c, z], [b, c, z], [b, d, z], [a, d, z]); r(-X, x0 - .01, Y0, 2.4); r(x1 + .01, X, Y0, 2.4); r(x0 - .01, x1 + .01, Y0, y0 - .01); r(x0 - .01, x1 + .01, y1 + .01, Math.min(2.4, Y1)); }
  const n = p.length / 3, g = new THREE.BufferGeometry(), c = new Float32Array(n * 4); for (let i = 0; i < n; i++) c.set([.10, .08, .07, 0], i * 4); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(p.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.setAttribute('_c', new THREE.BufferAttribute(c, 4)); g.setAttribute('_l', new THREE.BufferAttribute(new Float32Array(n * 4), 4)); return g;
}

export class House {
  constructor(got, U, snow, tFrost) {
    got.room.cracks = cracks(got.data); const { data, room, yard } = got, light = { room_b: got.tRoom, floor: got.tFloor, yard_b: got.tYard, ground: got.tGround }; this.d = data; this.U = U; this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false;
    U.tAround.value = got.tAround; U.uAround.value.set(...data.around); U.uEye.value.copy(V(data.ball)); U.uStove.value.copy(V(data.stove)); U.uMoonD.value.copy(V(data.moonH)); this.axis = V(data.axis); this.gc = V(data.ball); U.uGiantD.value.copy(V(data.giant)).sub(this.axis).normalize(); this.rad = data.rg * data.k;
    const T = { room: v3(data.tops.room), yard: v3(data.tops.yard) }, add = (geo, name, o, order, group) => { const d = kind(name), m = new THREE.Mesh(geo, paint(U, { ...o, uTop: d.INDOOR ? T.room : T.yard, tLight: num(light[name] || null) }, d)); return this.put(m, order, group); };
    this.lv = [own(), own(), own()]; const [a, b, c] = this.lv, R = Object.keys(room), H = Object.keys(yard), g = () => []; this.g = { R0: g(), H0: g(), R1: g(), H1: g(), H2: g(), foot: g(), foot2: g(), cat0: g(), cat1: g(), A0: g(), A1: g(), B0: g(), B1: g(), F0: g(), F1: g(), P0: g(), P1: g(), Q1: g(), Q2: g() }; const G = this.g;
    const roomIn = (o, order, k) => { for (const n of R) add(room[n], n, o, order, n === 'foot' ? (k ? G.foot2 : G.foot) : n === 'cat' ? G['cat' + k] : n === 'chairA' ? G['A' + k] : n === 'chairB' ? G['B' + k] : G['R' + k]); }, yardIn = (o, order, k) => { for (const n of H) add(yard[n], n, o, order, G['H' + k]); };
    /* from the back of the picture to the front */
    this.far0 = this.put(beyond({ ...U, cHaze: a.cHaze }), 0); this.wall0 = this.put(new Wall({ ...U }, tFrost), 1); yardIn(a, 2, 0); roomIn(a, 2, 0); this.fl0 = this.put(snow.mesh(U, a), 3, G.F0);
    const bw = [data.bw[0], data.bw[1], data.bw[2], data.bw[3]], fw = data.fw, uF = { tFrost }; this.put(pane(U, { ...a, ...uF }, bw, -1.90, 1, [3, 2]), 4, G.P0);
    this.far1 = this.put(beyond({ ...U, cHaze: b.cHaze }, true), 5); this.wall1 = this.put(new Wall({ ...U }, tFrost), 6); this.b1 = new Ball({ ...U, cHaze: b.cHaze }); this.put(this.b1.back, 7);
    yardIn(b, 8, 1); roomIn(b, 8, 1); this.fl1 = this.put(snow.mesh(U, b), 9, G.F1); this.put(pane(U, { ...b, ...uF }, bw, -1.90, 1, [3, 2]), 10, G.P1);
    this.b2 = new Ball({ ...U, cHaze: c.cHaze }); this.put(this.b2.back, 11); yardIn(c, 12, 2); this.glow2 = this.put(pane(U, { ...c, ...uF }, fw, 1.90, -1, [2, 2]), 13, G.Q2); this.put(this.b2.front, 14);
    this.glow1 = this.put(pane(U, { ...b, ...uF }, fw, 1.90, -1, [2, 2]), 15, G.Q1); this.put(this.b1.front, 16); this.glow0 = this.put(pane(U, { ...a, ...uF }, fw, 1.90, -1, [2, 2]), 4);
    this.M0 = new THREE.Matrix4(); this.M1 = new THREE.Matrix4(); this.M2 = new THREE.Matrix4(); this.inv = new THREE.Matrix4(); this.Q = [0, 1, 2, 3].map(() => new THREE.Vector3()); this.r3 = [0, 1, 2].map(() => new THREE.Matrix3()); this.Rt = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationY(data.th)); this.n = 0;
  }
  put(m, order, group) { m.renderOrder = order; m.frustumCulled = false; m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false; this.scene.add(m); group?.push(m); return m; }
  show(group, on, M) { for (const m of this.g[group]) { m.visible = on; if (on && M) m.matrixWorld.copy(M); } }

  /** f: how far into level n. S: the similarity. W: how the globe on the desk is held, O: how the one around us is. */
  set(n, f, camera, S, W, O, spare = 1) {
    const { d, U, lv: [a, b, c], M0, M1, M2, inv, Q: [e0, e1, e2, t], r3: [cam, r, q], Rt } = this, k = d.k, view = camera.matrixWorldInverse, eye = camera.position, on = lampOn(n), onP = lampOn(n - 1), on1 = lampOn(n + 1);
    M1.multiplyMatrices(W, S); M2.multiplyMatrices(M1, S); e0.copy(eye); e1.copy(eye).applyMatrix4(inv.copy(M1).invert()); e2.copy(eye).applyMatrix4(inv.copy(M2).invert()); cam.setFromMatrix4(camera.matrixWorld);
    /* the two globes in front of the eye */
    const c1 = t.copy(this.gc).applyMatrix4(W), r1 = this.rad, away = c1.distanceTo(eye) / r1 - 1, inside = away <= 0, ior = 1 + .33 * smooth(0, .8, away), B1 = b.uBall.value; c1.applyMatrix4(view); B1.set(c1.x, c1.y, c1.z, r1); c.uBall.value.copy(B1); a.uBall.value.copy(B1);
    t.copy(this.gc).applyMatrix4(M1).applyMatrix4(view); c.uBall2.value.set(t.x, t.y, t.z, r1 * k); b.uIor.value = c.uIor.value = inside ? 1 : ior; b.uIor2.value = a.uIor.value = a.uIor2.value = 1; c.uIor2.value = 1.33;
    a.uScale.value = 1; b.uScale.value = k; c.uScale.value = k * k; a.uCam.value.copy(e0); b.uCam.value.copy(e1); c.uCam.value.copy(e2); a.uAir.value = inside ? 2 : 1; b.uAir.value = c.uAir.value = 1; a.uWater.value = k; b.uVeil.value = a.uVeil.value = 0; c.uVeil.value = inside ? Math.max(0, e1.z - 1.9) : 0;
    [[a, on, onP], [b, on1, on], [c, lampOn(n + 2), on1]].forEach(([o, me, over]) => { o.uOn.value = me; o.uOnP.value = over; o.cHaze.value.set(HAZE[0] + WARM[0] * over, HAZE[1] + WARM[1] * over, HAZE[2] + WARM[2] * over); });
    const near = smooth(.28, .55, f); a.uNear.value = 1; b.uNear.value = near; c.uNear.value = 0; a.uTwin.value = chairMoved(n) || catIn(n) ? 1 : 0; b.uTwin.value = chairMoved(n + 1) || catIn(n + 1) ? 1 : 0;
    /* what is worth drawing */
    const out = smooth(.80, .95, f), here = out < 1, deep = f > .26, deeper = f > .68, moved = (j) => chairMoved(j) || catIn(j);
    this.show('R0', here, M0); this.show('H0', here, M0); this.show('F0', here && f < .6 && spare > .5, M0); this.show('P0', here, M0); this.show('foot', here, W); this.show('cat0', here && catIn(n), M0); this.show('A0', here && !moved(n), M0); this.show('B0', here && moved(n), M0); this.glow0.visible = f < .16 || f > .5; this.glow0.matrixWorld.copy(M0); this.glow0.material.uniforms.uGlow.value = 0;
    this.show('H1', true, M1); this.show('R1', deep, M1); this.show('foot2', deep, M1); this.show('cat1', deep && catIn(n + 1), M1); this.show('A1', deep && !moved(n + 1), M1); this.show('B1', deep && moved(n + 1), M1); this.show('F1', f > .10, M1); this.show('P1', deep, M1); this.show('Q1', true, M1);
    this.glow1.material.uniforms.uGlow.value = 1 - smooth(.28, .42, f); this.show('H2', deeper, M2); this.show('Q2', deeper, M2); this.glow2.material.uniforms.uGlow.value = 1;
    /* what is seen through glass, and in it */
    const P = camera.projectionMatrix.elements, tan = camera.tan, look = (u, turn, from) => { u.uTurn.value.copy(turn); u.uTan.value.set(tan * camera.aspect, tan); u.uFrom.value.copy(from); u.uDeep?.value.set(-P[10], P[14], 0, 0); };
    r.setFromMatrix4(M1).transpose(); { const s = 1 / Math.cbrt(Math.abs(r.determinant())); r.multiplyScalar(s); } q.copy(r).multiply(cam);        // from the eye's axes to those of the next yard
    let u = this.far0.u; look(u, cam, t.copy(e0).sub(this.axis).divideScalar(d.rg)); u.uOut.value.setFromMatrix4(O).multiply(Rt); u.uMid.value.copy(this.gc); u.uRad.value = r1; u.uOn.value = onP; this.far0.visible = here;
    u = this.wall0.u; look(u, cam, t); u.uFade.value = 1; u.uOn.value = onP; this.wall0.visible = here;
    u = this.far1.u; look(u, q, t.copy(e1).sub(this.axis).divideScalar(d.rg)); u.uOut.value.setFromMatrix4(W).multiply(Rt); u.uMid.value.copy(this.gc); u.uRad.value = r1; u.uOn.value = on; u.uFade.value = out; this.far1.visible = out > 0;
    u = this.wall1.u; look(u, q, t); u.uFade.value = smooth(0, .12, -away); u.uOn.value = on; this.wall1.visible = inside;
    u = this.b1.u; u.uMid.value.copy(this.gc).applyMatrix4(W); look(u, cam, t.copy(eye).sub(u.uMid.value).divideScalar(r1)); u.uRad.value = u.uR.value = r1; u.uN.value = ior; u.uOn.value = on; u.uFade.value = smooth(0, .10, away); u.uStep.value = .02; u.uSoft.value = smooth(.28, .56, f); u.uGleam.value = smooth(.8, 2.1, away); this.b1.back.visible = this.b1.front.visible = away > 0;
    u = this.b2.u; u.uMid.value.copy(this.gc); look(u, q, t.copy(e1).sub(this.gc).divideScalar(r1)); u.uRad.value = r1; u.uR.value = r1 * k; u.uN.value = 1.33; u.uOn.value = on1; u.uFade.value = smooth(.68, .78, f); u.uStep.value = .05; this.b2.back.visible = this.b2.front.visible = deeper;
    this.inside = inside; this.away = away; return this.scene;
  }
}
export { V };
void clamp;
