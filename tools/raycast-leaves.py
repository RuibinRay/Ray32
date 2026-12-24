"""
Two tiles for RAYCAST, grown leaf by leaf and stone by stone.
  node tools/blend.mjs tools/raycast-leaves.py -- hedge     assets/raycast/leaf-{color,shape}.webp    2 m x 2 m of clipped box
  node tools/blend.mjs tools/raycast-leaves.py -- gravel    assets/raycast/stone-{color,shape}.webp   1.2 m x 1.2 m of path
color is the surface with its own small shadows, shape holds the slope in red and green and the height in blue.
"""
import bpy, sys, os, math, subprocess, tempfile, time
import numpy as np
A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['hedge']; HEDGE = 'hedge' in A; DRAFT = '--draft' in A
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); TMP = os.path.join(tempfile.gettempdir(), 'ray32-raycast'); os.makedirs(TMP, exist_ok=True)
OUT = os.path.join(tempfile.gettempdir(), 'ray32-shots') if DRAFT else os.path.join(ROOT, 'assets', 'raycast'); os.makedirs(OUT, exist_ok=True)
T = 2.0 if HEDGE else 1.2; RES = 512 if DRAFT else 1536 if HEDGE else 1024
rng = np.random.default_rng(32)
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; COL = S.collection

def soup(name, V, F, C):
    """many small shapes in one mesh: V (n, v, 3), F (f, 4) shared, C (n, 3) colour each, plus where on the shape we are"""
    n, v = V.shape[:2]; f = F.shape[0]; k = F.shape[1]; me = bpy.data.meshes.new(name); me.vertices.add(n * v); me.loops.add(n * f * k); me.polygons.add(n * f)
    me.vertices.foreach_set('co', V.reshape(-1).astype(np.float32)); me.loops.foreach_set('vertex_index', (F[None] + (np.arange(n) * v)[:, None, None]).reshape(-1).astype(np.int32)); me.polygons.foreach_set('loop_start', (np.arange(n * f) * k).astype(np.int32))
    me.update(); me.shade_smooth(); a = me.attributes.new('tint', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.concatenate([np.repeat(C[:, None], v, 1).reshape(-1, C.shape[1]), np.ones((n * v, 1))], 1).astype(np.float32).ravel()); o = bpy.data.objects.new(name, me); COL.objects.link(o); return o, me
def frames(n, tilt, up=0.):
    """random turn, then a lean away from the camera axis"""
    a = rng.uniform(0, 2 * np.pi, n); th = np.abs(rng.normal(0, tilt, n)).clip(0, 1.45); ph = rng.uniform(0, 2 * np.pi, n); N = np.stack([np.sin(th) * np.cos(ph), np.sin(th) * np.sin(ph) + up, np.cos(th)], 1); N /= np.linalg.norm(N, axis=1, keepdims=True)
    r = np.stack([np.cos(a), np.sin(a), np.zeros(n)], 1); X = r - N * (r * N).sum(1, keepdims=True); X /= np.linalg.norm(X, axis=1, keepdims=True); return X, np.cross(N, X), N
def tiled(P, m):
    """copies over the seams, so the tile repeats"""
    out = [np.arange(len(P))]; sh = [np.zeros((len(P), 3))]
    for dx in (-T, 0, T):
        for dy in (-T, 0, T):
            if dx or dy:
                q = P + [dx, dy, 0]; i = np.where((np.abs(q[:, 0]) < T / 2 + m) & (np.abs(q[:, 1]) < T / 2 + m))[0]; out.append(i); sh.append(np.tile([dx, dy, 0.], (len(i), 1)))
    return np.concatenate(out), np.concatenate(sh)
def waves(x, y, seed, amp=1., octs=(1, 2, 3, 5, 8)):
    g = np.random.default_rng(seed); s = 0
    for k in octs:
        for _ in range(3): i, j = g.integers(-k, k + 1, 2); s = s + np.sin(2 * np.pi * (i * x + j * y) / T + g.uniform(0, 6.28)) / k * .5
    return s * amp

if HEDGE:
    n = 5200 if DRAFT else 30000; P = np.stack([rng.uniform(-T / 2, T / 2, n), rng.uniform(-T / 2, T / 2, n), -.15 * rng.uniform(0, 1, n) ** 1.5], 1); P[:, 2] += waves(P[:, 0], P[:, 1], 5, .016)
    L = rng.uniform(.020, .034, n) * (1.6 if DRAFT else 1); X, Y, N = frames(n, .62, .28); fresh = np.clip((P[:, 2] + .06) / .08, 0, 1) * rng.uniform(0, 1, n) ** 1.6
    # a leaf: two halves folded along the middle, the tip bent down
    us = np.linspace(0, 1, 7); prof = np.array([.03, .30, .46, .50, .42, .24, .02]); vv, uu = [], []
    for u, w in zip(us, prof):
        for s in (-1, -.5, 0, .5, 1): vv.append((u - .15, s * w * .60, abs(s) * w * .22 - .30 * max(0, u - .45) ** 2)); uu.append((u, s))
    vv = np.array(vv); F = np.array([[i * 5 + j, (i + 1) * 5 + j, (i + 1) * 5 + j + 1, i * 5 + j + 1] for i in range(6) for j in range(4)])
    idx, sh = tiled(P, .05); curl = rng.uniform(.4, 1.7, n); V = P[idx][:, None] + sh[:, None] + L[idx][:, None, None] * (vv[None, :, :1] * X[idx][:, None] + vv[None, :, 1:2] * Y[idx][:, None] + vv[None, :, 2:] * curl[idx][:, None, None] * N[idx][:, None])
    old = np.array([.020, .052, .012]); mid = np.array([.050, .115, .022]); new = np.array([.150, .235, .040]); t = rng.uniform(0, 1, (n, 1)); C = old + (mid - old) * t; C = C + (new - C) * fresh[:, None] * .75; C *= rng.uniform(.8, 1.2, (n, 1)); dry = rng.uniform(0, 1, n) < .006; C[dry] = [.17, .085, .025]
    o, me = soup('leaves', V, F, C[idx]); uv = me.attributes.new('place', 'FLOAT_VECTOR', 'POINT'); uv.data.foreach_set('vector', np.tile(np.concatenate([np.array(uu), np.zeros((35, 1))], 1), (len(idx), 1)).astype(np.float32).ravel())
    # twigs behind
    m = 900; Q = np.stack([rng.uniform(-T / 2, T / 2, m), rng.uniform(-T / 2, T / 2, m), rng.uniform(-.17, -.05, m)], 1); X, Y, N = frames(m, 1.2, .8); i2, s2 = tiled(Q, .12); ln = rng.uniform(.05, .16, m); box = np.array([(u, c * .0016, s * .0016) for u in (-.5, .5) for c, s in ((1, 0), (0, 1), (-1, 0), (0, -1))]); BF = np.array([[i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i] for i in range(4)])
    V = Q[i2][:, None] + s2[:, None] + box[None, :, :1] * ln[i2][:, None, None] * N[i2][:, None] + box[None, :, 1:2] * X[i2][:, None] + box[None, :, 2:] * Y[i2][:, None]; o2, me2 = soup('twigs', V, BF, np.tile([.075, .045, .022], (len(i2), 1))); a = me2.attributes.new('place', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', np.tile([.5, .5, 0.], (len(i2) * 8, 1)).astype(np.float32).ravel())
    objs = [o, o2]; back, LOW, HIGH = -.19, -.17, .035; ground = (.006, .010, .003)
else:
    import bmesh
    b = bmesh.new(); bmesh.ops.create_icosphere(b, subdivisions=2, radius=1); ico = np.array([v.co[:] for v in b.verts]); IF = np.array([[v.index for v in f.verts] for f in b.faces]); b.free()
    # big stones first, small ones wherever there is still room
    cell = {}; pts = []; size = []
    want = 2600 if DRAFT else 15000
    for tries in range(want * 9):
        k = tries / (want * 9); r = (.0125 - .0085 * k ** .5) * rng.uniform(.8, 1.15) * (1.8 if DRAFT else 1); x, y = rng.uniform(-T / 2, T / 2, 2); g = .025 * (1.8 if DRAFT else 1); cx, cy, G = int((x + T / 2) / g), int((y + T / 2) / g), int(round(T / g)); ok = True
        for i in range(-1, 2):
            for j in range(-1, 2):
                for q in cell.get(((cx + i) % G, (cy + j) % G), ()):
                    dx = abs(pts[q][0] - x); dy = abs(pts[q][1] - y); dx = min(dx, T - dx); dy = min(dy, T - dy)
                    if dx * dx + dy * dy < ((size[q] + r) * .80) ** 2: ok = False; break
                if not ok: break
            if not ok: break
        if ok: cell.setdefault((cx % G, cy % G), []).append(len(pts)); pts.append((x, y)); size.append(r)
        if len(pts) >= want: break
    n = len(pts); size = np.array(size); print('RAY stones', n, flush=True); P = np.concatenate([np.array(pts), (size * rng.uniform(.05, .5, n))[:, None]], 1); X, Y, N = frames(n, .5); idx, sh = tiled(P, .03)
    sq = np.stack([rng.uniform(.95, 1.35, n), rng.uniform(.75, 1.05, n), rng.uniform(.5, .85, n)], 1); lump = 1 + .16 * np.sin(ico @ rng.normal(0, 2.2, (3, n)) + rng.uniform(0, 6, n)).T
    V = P[idx][:, None] + sh[:, None] + (size[:, None] * lump)[idx][:, :, None] * (ico[None, :, :1] * (sq[idx, 0:1, None] * X[idx][:, None]) + ico[None, :, 1:2] * (sq[idx, 1:2, None] * Y[idx][:, None]) + ico[None, :, 2:] * (sq[idx, 2:3, None] * N[idx][:, None]))
    pal = np.array([[.46, .39, .29], [.55, .49, .39], [.36, .30, .23], [.62, .57, .48], [.42, .32, .21], [.27, .25, .23], [.50, .41, .27], [.68, .64, .57]]); C = pal[rng.choice(8, n, p=[.2, .2, .15, .12, .12, .07, .1, .04])] * rng.uniform(.82, 1.15, (n, 1))
    o, me = soup('stones', V, IF, C[idx]); a = me.attributes.new('place', 'FLOAT_VECTOR', 'POINT'); a.data.foreach_set('vector', np.tile([.5, .5, 0.], (len(idx) * len(ico), 1)).astype(np.float32).ravel()); objs = [o]; back, LOW, HIGH = 0., -.002, .016; ground = (.25, .20, .14)

pl = bpy.data.meshes.new('back'); g = 60; xs = np.linspace(-T, T, g); pl.from_pydata([(x, y, back + (0 if HEDGE else .0015 * waves(x, y, 9, 1, (3, 5, 8, 13)))) for y in xs for x in xs], [], [(j * g + i, j * g + i + 1, (j + 1) * g + i + 1, (j + 1) * g + i) for j in range(g - 1) for i in range(g - 1)]); pl.shade_smooth(); po = bpy.data.objects.new('back', pl); COL.objects.link(po)

# ------------------------------------------------------------------ what each picture shows, as plain emission
def look(kind, flat=None):
    m = bpy.data.materials.new(kind); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); L = t.links.new; N = lambda k, **kw: [x := t.nodes.new(k), [setattr(x, a, b) for a, b in kw.items()]][0]
    out = N('ShaderNodeOutputMaterial'); e = N('ShaderNodeEmission'); L(e.outputs[0], out.inputs[0])
    if kind == 'color':
        ao = N('ShaderNodeAmbientOcclusion', samples=16); ao.inputs['Distance'].default_value = .055 if HEDGE else .012; mul = N('ShaderNodeVectorMath', operation='SCALE'); pw = N('ShaderNodeMath', operation='POWER'); pw.inputs[1].default_value = 1.15 if HEDGE else .8; L(ao.outputs['AO'], pw.inputs[0]); L(pw.outputs[0], mul.inputs['Scale'])
        if flat: mul.inputs[0].default_value = flat
        else:
            c = N('ShaderNodeAttribute', attribute_name='tint'); pc = N('ShaderNodeAttribute', attribute_name='place'); s = N('ShaderNodeSeparateXYZ'); L(pc.outputs['Vector'], s.inputs[0])
            if HEDGE: # a paler rib along the middle, paler undersides
                ab = N('ShaderNodeMath', operation='ABSOLUTE'); L(s.outputs[1], ab.inputs[0]); r = N('ShaderNodeMapRange'); r.inputs[1].default_value = .02; r.inputs[2].default_value = .16; r.inputs[3].default_value = 1.75; r.inputs[4].default_value = 1.; L(ab.outputs[0], r.inputs[0]); v = N('ShaderNodeVectorMath', operation='SCALE'); L(c.outputs['Color'], v.inputs[0]); L(r.outputs[0], v.inputs['Scale'])
                gm = N('ShaderNodeNewGeometry'); mx = N('ShaderNodeMix', data_type='VECTOR'); v2 = N('ShaderNodeVectorMath', operation='MULTIPLY'); v2.inputs[1].default_value = (1.7, 1.45, 1.9); L(v.outputs[0], v2.inputs[0]); L(gm.outputs['Backfacing'], mx.inputs[0]); L(v.outputs[0], mx.inputs[4]); L(v2.outputs[0], mx.inputs[5]); L(mx.outputs[1], mul.inputs[0])
            else:
                nz = N('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 420; nz.inputs['Detail'].default_value = 4; r = N('ShaderNodeMapRange'); r.inputs[1].default_value = .3; r.inputs[2].default_value = .7; r.inputs[3].default_value = .78; r.inputs[4].default_value = 1.2; L(nz.outputs[0], r.inputs[0]); v = N('ShaderNodeVectorMath', operation='SCALE'); L(c.outputs['Color'], v.inputs[0]); L(r.outputs[0], v.inputs['Scale']); L(v.outputs[0], mul.inputs[0])
        L(mul.outputs[0], e.inputs['Color'])
    else:
        gm = N('ShaderNodeNewGeometry'); s = N('ShaderNodeSeparateXYZ'); L(gm.outputs['Normal'], s.inputs[0]); p = N('ShaderNodeSeparateXYZ'); L(gm.outputs['Position'], p.inputs[0]); q = N('ShaderNodeCombineXYZ')
        for i in (0, 1): r = N('ShaderNodeMapRange'); r.inputs[1].default_value = -1; r.inputs[2].default_value = 1; L(s.outputs[i], r.inputs[0]); L(r.outputs[0], q.inputs[i])
        r = N('ShaderNodeMapRange'); r.inputs[1].default_value = LOW; r.inputs[2].default_value = HIGH; L(p.outputs[2], r.inputs[0]); L(r.outputs[0], q.inputs[2]); L(q.outputs[0], e.inputs['Color'])
    return m

cam = bpy.data.cameras.new('cam'); c = bpy.data.objects.new('cam', cam); COL.objects.link(c); S.camera = c; c.location = (0, 0, 3); cam.type = 'ORTHO'; cam.ortho_scale = T; w = bpy.data.worlds.new('w'); S.world = w
R = S.render; R.engine = 'CYCLES'; R.resolution_x = R.resolution_y = RES; R.image_settings.file_format = 'OPEN_EXR'; R.image_settings.color_depth = '16'; C_ = S.cycles; C_.samples = 24 if DRAFT else 96; C_.use_denoising = False; C_.use_adaptive_sampling = False; C_.max_bounces = 0; C_.pixel_filter_type = 'BLACKMAN_HARRIS'
P_ = bpy.context.preferences.addons['cycles'].preferences; P_.compute_device_type = 'OPTIX'; P_.get_devices()
for d in P_.devices: d.use = d.type == 'OPTIX'
C_.device = 'GPU'; got = {}
for kind in ('color', 'shape'):
    t0 = time.time(); m = look(kind); mb = look(kind, ground if kind == 'color' else None)
    for o in objs: o.data.materials.clear(); o.data.materials.append(m)
    po.data.materials.clear(); po.data.materials.append(mb); R.filepath = os.path.join(TMP, f'{A[0]}-{kind}.exr'); bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(R.filepath, check_existing=False); a = np.empty(RES * RES * 4, np.float32); im.pixels.foreach_get(a); got[kind] = a.reshape(RES, RES, 4)[::-1, :, :3].copy(); print(f'RAY {kind} {time.time() - t0:.1f} s', got[kind].mean((0, 1)).round(4), np.percentile(got[kind], 99).round(3), flush=True)
def png(name, a): h, w = a.shape[:2]; im = bpy.data.images.new(name, w, h, alpha=False); q = np.ones((h, w, 4), np.float32); q[..., :3] = a; im.pixels.foreach_set(q[::-1].ravel()); f = os.path.join(TMP, name + '.png'); im.filepath_raw = f; im.file_format = 'PNG'; im.save(); return f
PEAK = .32 if HEDGE else 1.; name = 'leaf' if HEDGE else 'stone'
for kind, a, q in [('color', np.sqrt(np.clip(got['color'] / PEAK, 0, 1)), 76), ('shape', np.clip(got['shape'], 0, 1), 78)]:
    f = png(f'{name}-{kind}', a); o = os.path.join(OUT, f'{"raycast-" if DRAFT else ""}{name}-{kind}.' + ('jpg' if DRAFT else 'webp')); subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f] + (['-q:v', '2'] if DRAFT else ['-c:v', 'libwebp', '-quality', str(q), '-compression_level', '6']) + [o], check=True); print(f'RAY {o} {os.path.getsize(o) / 1024:.0f} KB', flush=True)
