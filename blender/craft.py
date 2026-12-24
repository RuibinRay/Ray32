"""craft.py: the bench TRAY, ASTRAY and RAYTRACE are built on. Blender 5.3, headless.

    import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import craft as c

Z is up in here; write_glb() turns everything to glTF's Y up on the way out.
"""
import json
import math
import os
import struct
import sys
import time

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(HERE, 'out')
os.makedirs(OUT, exist_ok=True)
T0 = time.time()


def log(*a):
    print('RAY', f'[{time.time() - T0:6.1f}s]', *a, flush=True)


def argv():
    """--key value and --flag after the double dash."""
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    d, i = {}, 0
    while i < len(a):
        k = a[i].lstrip('-')
        if i + 1 < len(a) and not a[i + 1].startswith('--'):
            d[k] = a[i + 1]; i += 2
        else:
            d[k] = True; i += 1
    return d


def lin1(v):
    return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4


def lin(h, a=1.0):
    """'#rrggbb' to linear RGBA."""
    if not isinstance(h, str):
        return tuple(h[:3]) + (a,)
    h = h.lstrip('#')
    return tuple(lin1(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (a,)


# ------------------------------------------------------------------ scene and render

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.unit_settings.system = 'METRIC'
    s.world = bpy.data.worlds.new('world')
    return s


def cycles(samples=96, size=(1600, 1000), denoise=True, bounces=8, noise=0.02, clamp=4.0, tile=1024, film=False):
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    p = bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type = 'OPTIX'
    p.refresh_devices() if hasattr(p, 'refresh_devices') else p.get_devices()
    used = []
    for d in p.devices:
        d.use = d.type == 'OPTIX'
        if d.use:
            used.append(d.name)
    c = s.cycles
    c.device = 'GPU' if used else 'CPU'
    c.samples = samples
    c.use_adaptive_sampling = noise > 0
    c.adaptive_threshold = noise or 0.01
    c.use_denoising = denoise
    if denoise:
        c.denoiser = 'OPTIX' if used else 'OPENIMAGEDENOISE'
        c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
    c.max_bounces = bounces
    c.diffuse_bounces = min(bounces, 5)
    c.glossy_bounces = min(bounces, 5)
    c.transmission_bounces = bounces
    c.transparent_max_bounces = 12
    c.sample_clamp_indirect = clamp
    c.use_auto_tile = True
    c.tile_size = tile
    c.caustics_reflective = False
    c.caustics_refractive = False
    c.blur_glossy = 0.5
    s.render.use_persistent_data = True
    s.render.film_transparent = film
    s.render.resolution_x, s.render.resolution_y = size
    s.render.resolution_percentage = 100
    log('cycles on', used or 'CPU')
    return s


def look(exposure=0.0, contrast='AgX - Medium High Contrast', view='AgX'):
    v = bpy.context.scene.view_settings
    v.view_transform = view
    try:
        v.look = contrast
    except TypeError:
        log('look refused:', contrast)
    v.exposure = exposure


def render(path, fmt='PNG', quality=95):
    s = bpy.context.scene
    im = s.render.image_settings
    try:
        im.media_type = 'IMAGE'
    except (AttributeError, TypeError):
        pass
    im.file_format = fmt
    im.color_mode = 'RGB' if not s.render.film_transparent else 'RGBA'
    if fmt == 'JPEG':
        im.quality = quality
    if fmt == 'PNG':
        im.color_depth = '8'
        im.compression = 20
    s.render.filepath = path
    t = time.time()
    bpy.ops.render.render(write_still=True)
    log('rendered', os.path.basename(path), f'{time.time() - t:.1f}s')


def world(color=(1, 1, 1), strength=1.0):
    w = bpy.context.scene.world
    n = w.node_tree.nodes
    bg = next((x for x in n if x.type == 'BACKGROUND'), None)
    bg.inputs['Color'].default_value = (*color[:3], 1)
    bg.inputs['Strength'].default_value = strength
    return bg


def area(name, at, target, size, power, color=(1, 1, 1), size_y=None, spread=None, cam=False):
    d = bpy.data.lights.new(name, 'AREA')
    d.energy, d.color, d.size = power, color[:3], size
    if size_y:
        d.shape, d.size_y = 'RECTANGLE', size_y
    if spread:
        d.spread = spread
    o = bpy.data.objects.new(name, d)
    o.location = at
    aim(o, target)
    o.visible_camera = cam
    link(o)
    return o


def aim(o, target, up='Y'):
    o.rotation_euler = (Vector(target) - Vector(o.location)).to_track_quat('-Z', up).to_euler()


def link(o, col=None):
    (col or bpy.context.scene.collection).objects.link(o)
    return o


def camera(lens=80, sensor=36, clip=(0.01, 200)):
    d = bpy.data.cameras.new('cam')
    d.lens, d.sensor_width = lens, sensor
    d.clip_start, d.clip_end = clip
    o = bpy.data.objects.new('cam', d)
    link(o)
    bpy.context.scene.camera = o
    return o


def place_cam(cam, pos, target, vfov=None, roll=0.0):
    """Put the camera at pos looking at target. vfov in degrees sets the lens for the current render size."""
    cam.location = pos
    d = Vector(target) - Vector(pos)
    q = d.to_track_quat('-Z', 'Y')
    cam.rotation_mode = 'QUATERNION'
    cam.rotation_quaternion = q
    if vfov:
        cam.data.sensor_fit = 'VERTICAL'
        cam.data.angle = math.radians(vfov)
    bpy.context.view_layer.update()


# ------------------------------------------------------------------ materials

class N:
    """A tiny node writer: n = N(mat); noise = n('ShaderNodeTexNoise', Scale=8); n.link(noise, 'Fac', bsdf, 'Roughness')"""

    def __init__(self, tree):
        self.t = tree
        self.x = -1400

    def __call__(self, kind, **v):
        n = self.t.nodes.new(kind)
        self.x += 40
        n.location = (self.x, -len(self.t.nodes) * 40)
        for k, val in v.items():
            k2 = k.replace('_', ' ')
            if hasattr(n, k) and k not in ('Scale', 'Color'):
                setattr(n, k, val)
            else:
                s = n.inputs.get(k2) or n.inputs.get(k)
                if s is None:
                    raise KeyError(f'{kind} has no {k2}: {[i.name for i in n.inputs]}')
                s.default_value = val
        return n

    def link(self, a, ao, b, bi):
        self.t.links.new(a.outputs[ao], b.inputs[bi])

    def ramp(self, src, out, stops, interp='LINEAR'):
        r = self.t.nodes.new('ShaderNodeValToRGB')
        r.color_ramp.interpolation = interp
        e = r.color_ramp.elements
        while len(e) > len(stops):
            e.remove(e[-1])
        while len(e) < len(stops):
            e.new(1)
        for el, (p, col) in zip(e, stops):
            el.position = p
            el.color = col if len(col) == 4 else (*col, 1)
        self.t.links.new(src.outputs[out], r.inputs[0])
        return r


def bsdf(m):
    return next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')


def mat(name, color='#cccccc', rough=0.5, metal=0.0, coat=0.0, trans=0.0, ior=1.5, emit=0.0, emit_color=None, spec=0.5, sheen=0.0, aniso=0.0):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    if m.node_tree is None:
        m.use_nodes = True
    b = bsdf(m)
    b.inputs['Base Color'].default_value = lin(color)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Transmission Weight'].default_value = trans
    b.inputs['IOR'].default_value = ior
    b.inputs['Specular IOR Level'].default_value = spec
    b.inputs['Sheen Weight'].default_value = sheen
    b.inputs['Anisotropic'].default_value = aniso
    if emit:
        b.inputs['Emission Color'].default_value = lin(emit_color or color)
        b.inputs['Emission Strength'].default_value = emit
    return m


# ------------------------------------------------------------------ meshes

def new_obj(name, verts, faces, m=None, smooth=False, col=None, at=(0, 0, 0)):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    me.validate()
    o = bpy.data.objects.new(name, me)
    o.location = at
    link(o, col)
    if m:
        me.materials.append(m)
    if smooth:
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    return o


def lathe(name, prof, seg=96, m=None, at=(0, 0, 0), closed=False, sharp=None):
    """Revolve [(r, z), ...] round Z. r = 0 makes a pole. Quads throughout, so its edges draw well as a wireframe."""
    v, f, rows = [], [], []
    for r, z in prof:
        if r <= 1e-9:
            rows.append([len(v)]); v.append((0, 0, z))
        else:
            rows.append(list(range(len(v), len(v) + seg)))
            v += [(r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg), z) for i in range(seg)]
    pairs = list(zip(rows, rows[1:])) + ([(rows[-1], rows[0])] if closed else [])
    for a, b in pairs:
        for i in range(seg):
            j = (i + 1) % seg
            if len(a) == 1 and len(b) == 1:
                continue
            if len(a) == 1:
                f.append((a[0], b[j], b[i]))
            elif len(b) == 1:
                f.append((a[i], a[j], b[0]))
            else:
                f.append((a[i], a[j], b[j], b[i]))
    o = new_obj(name, v, f, m, True, at=at)
    o.data.set_sharp_from_angle(angle=math.radians(sharp if sharp else 34))
    return o


def round_disc(r, z0, z1, bev, n=5):
    """Lathe profile of a disc with rounded edges, from the bottom centre round to the top centre."""
    p = [(0, z0), (r - bev, z0)]
    for i in range(1, n + 1):
        a = -math.pi / 2 + (math.pi / 2) * i / n
        p.append((r - bev + bev * math.cos(a), z0 + bev + bev * math.sin(a)))
    for i in range(0, n + 1):
        a = (math.pi / 2) * i / n
        p.append((r - bev + bev * math.cos(a), z1 - bev + bev * math.sin(a)))
    p.append((0, z1))
    out = [p[0]]
    for q in p[1:]:
        if abs(q[0] - out[-1][0]) + abs(q[1] - out[-1][1]) > 1e-7:
            out.append(q)
    return out


def smooth_by_angle(o, deg=35):
    o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    o.data.set_sharp_from_angle(angle=math.radians(deg))
    return o


# ------------------------------------------------------------------ glTF, written by hand so nothing is dropped

def _acc(j, blob, arr, kind, comp, target=None, norm=False, minmax=False):
    while len(blob) % 4:
        blob.append(0)
    off = len(blob)
    raw = arr.tobytes()
    blob.extend(raw)
    bv = {'buffer': 0, 'byteOffset': off, 'byteLength': len(raw)}
    if target:
        bv['target'] = target
    j['bufferViews'].append(bv)
    a = {'bufferView': len(j['bufferViews']) - 1, 'componentType': comp, 'count': int(arr.shape[0]) if arr.ndim > 1 else int(arr.size), 'type': kind}
    if norm:
        a['normalized'] = True
    if minmax:
        a['min'] = [float(x) for x in arr.min(axis=0)]
        a['max'] = [float(x) for x in arr.max(axis=0)]
    j['accessors'].append(a)
    return len(j['accessors']) - 1


def write_glb(path, nodes, extras=None):
    """nodes: [{name, pos (n,3) Z up, nor (n,3), idx, attrs {NAME: (array, kind)}, at (x,y,z), extras}]
    attrs: float32 arrays become FLOAT accessors, uint8 arrays become normalised bytes."""
    j = {'asset': {'version': '2.0', 'generator': 'ray32 craft.py'}, 'scene': 0, 'scenes': [{'nodes': []}], 'nodes': [], 'meshes': [], 'accessors': [], 'bufferViews': [], 'buffers': [], 'materials': [{'name': 'm'}]}
    if extras:
        j['asset']['extras'] = extras
    blob = bytearray()
    kinds = {1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4'}

    def yup(a):
        a = np.asarray(a, np.float32)
        return np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1).astype(np.float32)
    for n in nodes:
        at = {'POSITION': _acc(j, blob, yup(n['pos']), 'VEC3', 5126, 34962, minmax=True)}
        if n.get('nor') is not None:
            at['NORMAL'] = _acc(j, blob, yup(n['nor']), 'VEC3', 5126, 34962)
        for k, arr in (n.get('attrs') or {}).items():
            arr = np.ascontiguousarray(arr)
            if arr.dtype == np.uint8:
                if arr.shape[1] == 3:
                    arr = np.concatenate([arr, np.full((len(arr), 1), 255, np.uint8)], 1)
                at[k] = _acc(j, blob, arr, 'VEC4', 5121, 34962, norm=True)
            else:
                arr = arr.astype(np.float32)
                at[k] = _acc(j, blob, arr, kinds[arr.shape[1]], 5126, 34962)
        idx = np.asarray(n['idx'], np.uint32).ravel()
        prim = {'attributes': at, 'material': 0, 'mode': n.get('mode', 4)}
        prim['indices'] = _acc(j, blob, idx, 'SCALAR', 5125, 34963)
        j['meshes'].append({'name': n['name'], 'primitives': [prim]})
        o = {'name': n['name'], 'mesh': len(j['meshes']) - 1}
        if n.get('at') is not None:
            x, y, z = n['at']
            o['translation'] = [float(x), float(z), float(-y)]
        if n.get('extras'):
            o['extras'] = n['extras']
        j['nodes'].append(o)
        j['scenes'][0]['nodes'].append(len(j['nodes']) - 1)
    while len(blob) % 4:
        blob.append(0)
    j['buffers'].append({'byteLength': len(blob)})
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + 8 + len(blob)))
        f.write(struct.pack('<I4s', len(js), b'JSON')); f.write(js)
        f.write(struct.pack('<I4s', len(blob), b'BIN\0')); f.write(blob)
    log('wrote', os.path.basename(path), f'{os.path.getsize(path) / 1e6:.2f} MB', len(nodes), 'nodes')


def mesh_arrays(o, uv=None, uv2=None, colors=()):
    """Triangulated, split-vertex arrays of an evaluated object in world space: pos, nor, idx, extras by corner."""
    dg = bpy.context.evaluated_depsgraph_get()
    e = o.evaluated_get(dg)
    me = e.to_mesh()
    me.calc_loop_triangles()
    nl, nt = len(me.loops), len(me.loop_triangles)
    tri = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', tri)
    vi = np.empty(nl, np.int32); me.loops.foreach_get('vertex_index', vi)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    no = np.empty(nl * 3, np.float32); me.corner_normals.foreach_get('vector', no); no = no.reshape(-1, 3)
    M = np.array(o.matrix_world, np.float32)
    P = (co @ M[:3, :3].T + M[:3, 3])[vi]
    R = np.linalg.inv(M[:3, :3]).T
    Nn = no @ R.T
    Nn /= np.maximum(np.linalg.norm(Nn, axis=1, keepdims=True), 1e-9)
    cols = [P.astype(np.float32), Nn.astype(np.float32)]
    names = []
    for key, layer in (('TEXCOORD_0', uv), ('TEXCOORD_1', uv2)):
        if layer:
            a = np.empty(nl * 2, np.float32); me.uv_layers[layer].uv.foreach_get('vector', a)
            a = a.reshape(-1, 2).copy(); a[:, 1] = 1 - a[:, 1]
            cols.append(a); names.append((key, 2, False))
    for key, layer in colors:
        at = me.color_attributes[layer]
        a = np.empty(len(at.data) * 4, np.float32); at.data.foreach_get('color', a); a = a.reshape(-1, 4)
        if at.domain == 'POINT':
            a = a[vi]
        cols.append(a); names.append((key, 4, True))
    e.to_mesh_clear()
    return cols, tri, names


def weld(cols, tri, dec=(5, 3, 5, 5, 3, 3, 3)):
    """Merge identical corners back into shared vertices."""
    q = np.concatenate([np.round(c * (10.0 ** d)).astype(np.int64) for c, d in zip(cols, dec)], 1)
    _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1)
    order = np.argsort(first); rank = np.empty_like(order); rank[order] = np.arange(len(order))
    return [c[first[order]] for c in cols], rank[inv][tri]
