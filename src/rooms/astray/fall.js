/*
 * Where the camera is. One similarity (44 times smaller, turned by 25 degrees, moved on to the desk) puts the next
 * house into the globe of this one. The path is written down for one level as a spiral around the one point that this
 * similarity leaves where it is, so the end of a level is the beginning of the next.
 */
import * as THREE from 'three';

export const V = (a) => new THREE.Vector3(a[0], a[2], -a[1]);       // Blender counts up in z
const mod1 = (x) => x - Math.floor(x);

/** A smooth closed curve through values at given times (0..1): cubic pieces with matching bends, ends joined. */
export class Ring {
  constructor(at, val) {
    const n = at.length, h = at.map((a, i) => (i + 1 < n ? at[i + 1] : at[0] + 1) - a), d = val[0].length; this.at = at; this.val = val; this.h = h; this.m = [];
    for (let k = 0; k < d; k++) {
      const A = at.map(() => new Float64Array(n + 1)); for (let i = 0; i < n; i++) { const p = (i + n - 1) % n, q = (i + 1) % n; A[i][p] += h[p]; A[i][i] += 2 * (h[p] + h[i]); A[i][q] += h[i]; A[i][n] = 6 * ((val[q][k] - val[i][k]) / h[i] - (val[i][k] - val[p][k]) / h[p]); }
      for (let i = 0; i < n; i++) { let b = i; for (let j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[b][i])) b = j; [A[i], A[b]] = [A[b], A[i]]; for (let j = 0; j < n; j++) if (j !== i) { const f = A[j][i] / A[i][i]; if (f) for (let c = i; c <= n; c++) A[j][c] -= f * A[i][c]; } }
      this.m.push(A.map((r, i) => r[n] / r[i]));
    }
  }
  get(f, out) {
    const { at, val, h, m } = this, n = at.length; f = mod1(f - at[0]) + at[0]; let i = n - 1; while (i > 0 && at[i] > f) i--; const q = (i + 1) % n, b = (f - at[i]) / h[i], a = 1 - b, s = h[i] * h[i] / 6;
    for (let k = 0; k < out.length; k++) out[k] = a * val[i][k] + b * val[q][k] + ((a * a * a - a) * m[k][i] + (b * b * b - b) * m[k][q]) * s; return out;
  }
}

export class Fall {
  constructor(d) {
    this.k = d.k; this.th = d.th; this.F = V(d.fix); this.S = new THREE.Matrix4().makeRotationY(d.th).scale(new THREE.Vector3(d.k, d.k, d.k)).setPosition(V(d.o)); this.S2 = this.S.clone().multiply(this.S); this.Y = new THREE.Vector3(0, 1, 0);
    // [when, in which house's measure (0: this room, 1: the yard on its desk), camera, what it looks at], all as Blender has them
    const f = d.fix, W = [
      [0.00, 0, [-.07, -1.90, 1.255], [.16, 1.34, .93]],
      [0.13, 0, [-.12, -.95, 1.24], [.15, 1.34, .92]],
      [0.27, 0, [-.10, -.05, 1.14], [.15, 1.34, .91]],
      [0.40, 0, [-.01, .62, 1.02], [.155, 1.34, .90]],
      [0.52, 1, [1.6, -14.0, 4.1], [0, -.6, 1.9]],
      [0.63, 1, [2.0, -7.9, 2.9], [.1, -.3, 1.75]],
      [0.74, 1, [1.7, -5.7, 2.15], [.0, .2, 1.60]],
      [0.85, 1, [.75, -4.05, 1.62], [-.02, .7, 1.35]],
      [0.94, 1, [.06, -2.75, 1.33], [.08, 1.1, 1.08]],
    ], at = W.map((w) => w[0]), back = (w, p) => { const v = V(p); if (w[1]) v.applyMatrix4(this.S); return this.unwind(v, w[0]).toArray(); };
    this.eye = new Ring(at, W.map((w) => back(w, w[2]))); this.aim = new Ring(at, W.map((w) => back(w, w[3]))); this._a = [0, 0, 0]; this._b = [0, 0, 0]; void f;
  }
  unwind(v, f) { return v.sub(this.F).multiplyScalar(this.k ** -f).applyAxisAngle(this.Y, -this.th * f); }
  wind(a, f, out) { return out.set(a[0], a[1], a[2]).applyAxisAngle(this.Y, this.th * f).multiplyScalar(this.k ** f).add(this.F); }
  /** Camera and target for the part of a level that has been travelled, in metres of this level's room. */
  look(f, eye, aim) { this.wind(this.eye.get(f, this._a), f, eye); this.wind(this.aim.get(f, this._b), f, aim); }
}
