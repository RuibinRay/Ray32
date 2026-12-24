/*
 * Brings the house over: two meshes, four sheets of light and the room as the globe sees it. Every corner is put back
 * into metres once, because one mesh is drawn at three sizes in the same picture.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const AT = '../assets/astray/';
const get = async (f) => { const r = await fetch(AT + f); if (!r.ok) throw new Error(`${f} did not load`); return r; };
const rest = () => new Promise((r) => setTimeout(r, 12));

/** A sheet of light goes over to the card in bands: sixteen megabytes in one piece would hold the page for a third of a second. */
async function sheet(renderer, blob, W, H, n, { mips = 2, repeat = false } = {}) {
  const gl = renderer.getContext(), h = H / n, bands = await Promise.all(Array.from({ length: n }, (_, i) => createImageBitmap(blob, 0, i * h, W, h, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }))), tex = gl.createTexture(), top = mips < 0 ? Math.floor(Math.log2(Math.max(W, H))) : mips;
  const on = () => { renderer.state.activeTexture(gl.TEXTURE0); renderer.state.bindTexture(gl.TEXTURE_2D, tex); for (const [k, v] of [[gl.UNPACK_FLIP_Y_WEBGL, false], [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false], [gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE], [gl.UNPACK_ALIGNMENT, 4]]) gl.pixelStorei(k, v); };
  on(); gl.texStorage2D(gl.TEXTURE_2D, top + 1, gl.RGBA8, W, H); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, top ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAX_LEVEL, top]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  for (let i = 0; i < n; i++) { on(); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, i * h, W, h, gl.RGBA, gl.UNSIGNED_BYTE, bands[i]); bands[i].close(); await rest(); }
  if (top) { on(); gl.generateMipmap(gl.TEXTURE_2D); await rest(); }
  return new THREE.ExternalTexture(tex);
}

/** Water bends the corners of a mesh, and between them a face stays flat: a long wall would cut through the door in it. So no edge is longer
    than `max` metres. Whether an edge is cut depends on its two ends alone, so neighbours always agree and nothing opens between them. */
function fine(q, max) {
  const all = Object.entries(q.attributes).map(([name, a]) => { const it = a.isInterleavedBufferAttribute, from = it ? a.data.array : a.array, step = it ? a.data.stride : a.itemSize, off = it ? a.offset : 0, k = a.itemSize; return { name, k, type: from.constructor, norm: a.normalized, at: (i, j) => from[i * step + off + j], more: [] }; });
  const n0 = q.attributes.position.count, pos = all.find((a) => a.name === 'position'), read = (a, i, j) => (i < n0 ? a.at(i, j) : a.more[(i - n0) * a.k + j]), m2 = max * max, half = new Map(); let n = n0;
  const long = (i, j) => { let s = 0; for (let k = 0; k < 3; k++) s += (read(pos, i, k) - read(pos, j, k)) ** 2; return s > m2; };
  const mid = (i, j) => { const key = Math.min(i, j) * 16777216 + Math.max(i, j); let m = half.get(key); if (m === undefined) { m = n++; half.set(key, m); for (const a of all) for (let k = 0; k < a.k; k++) { const v = (read(a, i, k) + read(a, j, k)) / 2; a.more.push(a.type === Float32Array ? Math.fround(v) : Math.round(v)); } } return m; };
  const old = q.index ? q.index.array : Uint32Array.from({ length: n0 }, (_, i) => i), out = [], todo = []; for (let i = 0; i < old.length; i += 3) todo.push([old[i], old[i + 1], old[i + 2]]);
  while (todo.length) { const [a, b, c] = todo.pop(), x = long(a, b), y = long(b, c), z = long(c, a), s = x + y + z; if (!s) { out.push(a, b, c); continue; }
    if (s === 3) { const p = mid(a, b), r = mid(b, c), t = mid(c, a); todo.push([a, p, t], [p, b, r], [t, r, c], [p, r, t]); continue; }
    const [u, v, w] = s === 1 ? (x ? [a, b, c] : y ? [b, c, a] : [c, a, b]) : !x ? [b, c, a] : !y ? [c, a, b] : [a, b, c], p = mid(u, v); /* one long edge: u-v. two: u-v and v-w */
    if (s === 1) todo.push([u, p, w], [p, v, w]); else { const r = mid(v, w); todo.push([p, v, r], [u, p, r], [u, r, w]); } }
  if (n === n0) return q; const g = new THREE.BufferGeometry();
  for (const a of all) { const d = new a.type(n * a.k); for (let i = 0; i < n0; i++) for (let k = 0; k < a.k; k++) d[i * a.k + k] = a.at(i, k); d.set(a.more, n0 * a.k); g.setAttribute(a.name, new THREE.BufferAttribute(d, a.k, a.norm)); }
  g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(out) : new Uint16Array(out), 1)); return g;
}

/** name -> geometry in metres */
async function shapes(file) {
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder); const g = await loader.parseAsync(await (await get(file)).arrayBuffer(), ''), out = {}, v = new THREE.Vector3(); g.scene.updateMatrixWorld(true);
  g.scene.traverse((o) => { if (!o.isMesh) return; const q = o.geometry, a = q.attributes.position, p = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); p[i * 3] = v.x; p[i * 3 + 1] = v.y; p[i * 3 + 2] = v.z; } q.setAttribute('position', new THREE.BufferAttribute(p, 3)); out[o.name || o.parent.name] = q; });
  return out;
}

export function fetchHouse(renderer) {
  const pic = (f, ...a) => get(f).then((r) => r.blob()).then((b) => sheet(renderer, b, ...a));
  return Promise.all([get('astray.json').then((r) => r.json()), shapes('room.glb'), shapes('yard.glb'), pic('room.webp', 2048, 2048, 4), pic('yard.webp', 1536, 1536, 3), pic('ground.webp', 1536, 1536, 3, { mips: 5 }), pic('floor.webp', 1024, 1756, 2, { mips: 3 }), pic('around.webp', 1024, 1024, 1, { mips: -1, repeat: true })])
    .then(([data, room, yard, tRoom, tYard, tGround, tFloor, tAround]) => { for (const k in yard) yard[k] = fine(yard[k], .5); return ({ data, room, yard, tRoom, tYard, tGround, tFloor, tAround }); });
}
