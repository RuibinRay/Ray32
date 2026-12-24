/*
 * Brings the town over in two parcels. The first holds the box, the shops and the light for the visitor's hour, the
 * second the trees, people, boats and the train. Everything is sorted into groups that can move by themselves.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { paint, WATER, TABLE, FALL } from './paint.js';

export const SHOPS = [
  { id: 'longhand', name: 'Longhand', line: 'Noodles pulled by hand, eight times, to order.', to: 'WebDeign7' },
  { id: 'rica', name: 'Rica Beef', line: 'Beef crisps from Japan.', to: 'WebDesign2' },
  { id: 'horae', name: 'Horæ', line: 'Four watches, each named after an hour of the day.', to: 'WebDesign8' },
  { id: 'puraluz', name: 'Pura Luz', line: 'Christmas lights from Costa Rica. Opening soon.', to: '' },
  { id: 'kalypt', name: 'Kalypt', line: 'One hoodie, eight palettes and a pixel chameleon.', to: 'WebDesign5' },
  { id: 'fragua', name: 'Fragua', line: 'Kitchen knives, folded into 256 layers.', to: 'WebDesign6' },
  { id: 'racimo', name: 'Racimo', line: 'Plantain chips, cut on four different days.', to: 'WebDesign3' },
  { id: 'holaola', name: 'Hola Ola', line: 'The beach, canned.', to: 'WebDesign1' },
  { id: 'holdfast', name: 'Holdfast', line: 'Shoes built on the grip of geckos, kelp and octopus.', to: 'WebDesign4' },
];
export const link = (s) => (s.to ? `https://ruibinray.github.io/${s.to}/` : '');
export const V = (a) => new THREE.Vector3(a[0], a[2], -a[1]);      // Blender counts up in z

const AT = '../assets/tray/', SIZE = { 'tray.json': 8, 'signs.webp': 118, 'cloth.webp': 6, 'light-day.webp': 230, 'light-night.webp': 268, 'light-neon.webp': 129, 'tray-1.glb': 2702, 'tray-2.glb': 872 };

async function bytes(url, tell) {
  const r = await fetch(AT + url); if (!r.ok) throw new Error(`${url} did not load`);
  const all = SIZE[url] * 1024, read = r.body?.getReader(); if (!read) return r.arrayBuffer(); const parts = []; let n = 0;
  for (;;) { const { done, value } = await read.read(); if (done) break; parts.push(value); n += value.length; tell(Math.min(1, n / all)); } tell(1); return new Blob(parts).arrayBuffer();
}

const rest = () => new Promise((r) => setTimeout(r, 16));
/** A light sheet goes over to the card in bands: sixteen megabytes in one piece would hold the page for a third of a second. */
export async function sheet(renderer, blob, S = 2048, n = 4) {
  const gl = renderer.getContext(), h = S / n, bands = await Promise.all(Array.from({ length: n }, (_, i) => createImageBitmap(blob, 0, i * h, S, h, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }))), tex = gl.createTexture();
  const on = () => { renderer.state.activeTexture(gl.TEXTURE0); renderer.state.bindTexture(gl.TEXTURE_2D, tex); for (const [k, v] of [[gl.UNPACK_FLIP_Y_WEBGL, false], [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false], [gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE], [gl.UNPACK_ALIGNMENT, 4]]) gl.pixelStorei(k, v); };
  on(); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, S, S); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  for (let i = 0; i < n; i++) { on(); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, i * h, S, h, gl.RGBA, gl.UNSIGNED_BYTE, bands[i]); bands[i].close(); await rest(); }
  return new THREE.ExternalTexture(tex);
}

/** Two promises, first and rest. onProgress(0..1) follows the first. */
export function fetchTown(night, onProgress) {
  const dark = ['light-night.webp', 'light-neon.webp'], sun = ['light-day.webp'], first = ['tray.json', 'signs.webp', 'cloth.webp', ...(night ? dark : sun), 'tray-1.glb'], rest = [...(night ? sun : dark), 'tray-2.glb'];
  const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder); const part = {}, sum = first.reduce((a, k) => a + SIZE[k], 0);
  const one = async (k) => {
    const b = await bytes(k, (v) => { if (!first.includes(k)) return; part[k] = v; let s = 0; for (const q in part) s += part[q] * SIZE[q]; onProgress(s / sum); });
    if (k.endsWith('.json')) return JSON.parse(new TextDecoder().decode(b)); if (k.endsWith('.glb')) return loader.parseAsync(b, '');
    if (k.startsWith('light')) return new Blob([b], { type: 'image/webp' });
    const t = new THREE.Texture(await createImageBitmap(new Blob([b], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter;
    if (k === 'cloth.webp') t.format = THREE.RedFormat; if (k === 'signs.webp') Object.assign(t, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8, colorSpace: THREE.SRGBColorSpace }); t.needsUpdate = true; return t;
  };
  const all = async (list) => Object.fromEntries(await Promise.all(list.map(async (k) => [k, await one(k)]))), a = all(first); return { first: a, rest: a.then(() => all(rest)) };
}

const WET = { depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }, probes = () => ({ pDay: { value: new THREE.Vector3() }, pNgt: { value: new THREE.Vector3() }, pNeon: { value: new THREE.Vector3() } });
const flat = (U, q, more) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: q.v, fragmentShader: q.f, uniforms: U, ...more });
/** Every kind of paint on a scrap of nothing: the card learns them while the town is still on its way. */
export function scraps(U, extra) {
  const g = new THREE.BufferGeometry(), s = new THREE.Scene(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); const own = () => ({ uRest: { value: new THREE.Matrix4() }, uPop: { value: 0 } });
  for (const m of [paint(U, own(), {}), paint(U, own(), { BIG: 1 }), paint(U, { ...own(), ...probes() }, { TRAIN: 1 }), flat(U, WATER, WET), flat(U, FALL, { side: THREE.DoubleSide }), flat(U, TABLE), ...extra]) { const q = new THREE.Mesh(g, m); q.frustumCulled = false; s.add(q); } return s;
}

export class Town {
  constructor(data, U) {
    this.data = data; this.U = U; this.root = new THREE.Group(); this.parts = {}; this.wet = []; const [cx, cy, cz] = data.cloth;
    U.uTop.value.set(data.tops.day, data.tops.moon, data.tops.lamps, data.tops.neon); U.uFoam.value.copy(V(data.marks.foam));
    this.boxes = Object.fromEntries(SHOPS.map((s) => { const [a, b] = data.box[s.id]; return [s.id, new THREE.Box3(new THREE.Vector3(a[0], a[2], -b[1]), new THREE.Vector3(b[0], b[2], -a[1]))]; }));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-cx, cz, -cy, cx, cz, -cy, cx, cz, cy, -cx, cz, cy]), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2)); g.setIndex([0, 2, 1, 0, 3, 2]);
    this.table = new THREE.Mesh(g, flat(U, TABLE)); this.table.frustumCulled = false;
  }
  /** A group for each thing that moves, standing where it turns. */
  part(g) {
    if (this.parts[g]) return this.parts[g]; const { marks: M, box: B } = this.data, q = (this.parts[g] = new THREE.Group()); q.name = g; q.userData = { mats: [] }; this.root.add(q);
    if (M['pivot:' + g]) q.position.copy(V(M['pivot:' + g])); else if (!/^(static|green|water|fall)$/.test(g)) q.position.set((B[g][0][0] + B[g][1][0]) / 2, 0, -(B[g][0][1] + B[g][1][1]) / 2); return q;
  }
  /** Sorts a parcel. pop is the clock of its own rising. */
  add(gltf, pop) {
    const list = [], { U } = this; gltf.scene.updateMatrixWorld(true); gltf.scene.traverse((o) => { if (o.isMesh) list.push(o); });
    for (const m of list) {
      const name = m.name || m.parent.name, i = name.lastIndexOf('_'), g = name.slice(0, i), big = name.slice(i + 1) === 'b', p = this.part(g), run = /^(loco|wag)/.test(g), rest = m.matrixWorld.clone();
      if (g === 'water') { m.material = flat(U, WATER, WET); this.wet.push(m); }
      else if (g === 'fall') { m.material = flat(U, FALL, { side: THREE.DoubleSide }); this.wet.push(m); }
      else { m.material = paint(U, { uRest: { value: rest }, uPop: pop, ...(run ? probes() : {}) }, { ...(big ? { BIG: 1 } : {}), ...(run ? { TRAIN: 1 } : {}) }); p.userData.mats.push(m.material); }
      m.frustumCulled = false; rest.decompose(m.position, m.quaternion, m.scale); m.position.sub(p.position); p.add(m);
    }
  }
}
