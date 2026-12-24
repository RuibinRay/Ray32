"""
The monitor in CATHODE RAY: modelled here, lit once, then left to the page.
  node tools/blend.mjs tools/cathode-ray-model.py -- wide            assets/cathode-ray/wide-{base,skin,light}.webp
  node tools/blend.mjs tools/cathode-ray-model.py -- tall            the upright one for phones
  ... -- wide --draft                                                a small preview in the temp folder

Eight pictures are rendered: one with the lamps of the room, six with one field of the screen lit, one that says
which spot of the screen is mirrored where. The page adds them up with whatever is on the screen in that frame.
Page units: x right, y up, z towards you. Blender: x, -z, y.
"""
import bpy, sys, os, math, re, subprocess, tempfile, time
import numpy as np
from mathutils import Vector

A = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
KIND = 'tall' if 'tall' in A else 'wide'; DRAFT = '--draft' in A
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TMP = os.path.join(tempfile.gettempdir(), 'ray32-cathode'); os.makedirs(TMP, exist_ok=True)
OUT = os.path.join(tempfile.gettempdir(), 'ray32-shots') if DRAFT else os.path.join(ROOT, 'assets', 'cathode-ray'); os.makedirs(OUT, exist_ok=True)
WIDE = KIND == 'wide'
UX, UY = (4 / 3, 1.0) if WIDE else (.75, 1.0)
SIDE, TOP, CHIN = .33, .27, (.5 if WIDE else .62)
RECT = (-4.4, -2.8, 4.4, 1.6) if WIDE else (-1.7, -2.8, 1.7, 2.1)
PX = 110 if DRAFT else 300
SPP = 48 if DRAFT else 160
EYE = (0, .7, 5.6); DESK = -1.62; APEX = .04; BALL = 5.4
RANGE = {'base': .5, 'skin': 4.0, 'spill': .9, 'mirror': .6}
B = lambda x, y, z: Vector((x, -z, y))

bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene; COL = S.collection

# ------------------------------------------------------------------ materials
def mat(name, base=(.5, .5, .5), rough=.5, metal=0., spec=.5, coat=0., build=None):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree; b = next(x for x in n.nodes if x.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*base, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Specular IOR Level'].default_value = spec; b.inputs['Coat Weight'].default_value = coat
    if build: build(n, b)
    return m
def node(n, kind, **kw):
    x = n.nodes.new(kind)
    for k, v in kw.items():
        if k in x.inputs: x.inputs[k].default_value = v
        else: setattr(x, k, v)
    return x
def noise(n, scale, detail=5., rough=.55, vec=None, stretch=None):
    x = node(n, 'ShaderNodeTexNoise', Scale=scale, Detail=detail, Roughness=rough); c = n.nodes.new('ShaderNodeTexCoord'); src = c.outputs['Object']
    if stretch: m = n.nodes.new('ShaderNodeMapping'); m.inputs['Scale'].default_value = stretch; n.links.new(src, m.inputs[0]); src = m.outputs[0]
    n.links.new(src, x.inputs['Vector']); return x
def ramp(n, src, stops):
    r = n.nodes.new('ShaderNodeValToRGB'); e = r.color_ramp.elements
    while len(e) > 1: e.remove(e[-1])
    e[0].position, e[0].color = stops[0][0], (*stops[0][1], 1)
    for p, c in stops[1:]: k = e.new(p); k.color = (*c, 1)
    n.links.new(src, r.inputs[0]); return r
def bump(n, b, src, strength, dist=.01):
    x = node(n, 'ShaderNodeBump', Strength=strength, Distance=dist); n.links.new(src, x.inputs['Height']); n.links.new(x.outputs[0], b.inputs['Normal']); return x

def putty(n, b):
    v = noise(n, 1.1, 6); r = ramp(n, v.outputs[0], [(.30, (.56, .50, .37)), (.52, (.52, .47, .36)), (.75, (.47, .425, .33))]); n.links.new(r.outputs[0], b.inputs['Base Color'])
    g = noise(n, 95, 2, .5); bump(n, b, g.outputs[0], .20, .004); s = noise(n, 5, 4); r2 = ramp(n, s.outputs[0], [(.3, (.42, .42, .42)), (.7, (.58, .58, .58))]); n.links.new(r2.outputs[0], b.inputs['Roughness'])
def walnut(n, b):
    v = noise(n, 1.0, 7, .6, stretch=(.55, 7.5, 1)); w = noise(n, 1.0, 5, .7, stretch=(1.6, 62, 1)); mix = node(n, 'ShaderNodeMix', data_type='FLOAT'); mix.inputs[0].default_value = .38; n.links.new(v.outputs[0], mix.inputs[2]); n.links.new(w.outputs[0], mix.inputs[3])
    r = ramp(n, mix.outputs[0], [(.30, (.055, .024, .012)), (.47, (.150, .072, .034)), (.56, (.215, .112, .054)), (.72, (.120, .056, .027))]); n.links.new(r.outputs[0], b.inputs['Base Color'])
    r2 = ramp(n, w.outputs[0], [(.3, (.24, .24, .24)), (.7, (.36, .36, .36))]); n.links.new(r2.outputs[0], b.inputs['Roughness']); bump(n, b, w.outputs[0], .12, .004)
def plaster(n, b):
    v = noise(n, 2.2, 6); r = ramp(n, v.outputs[0], [(.3, (.27, .285, .265)), (.7, (.34, .355, .33))]); n.links.new(r.outputs[0], b.inputs['Base Color']); g = noise(n, 26, 4, .6); bump(n, b, g.outputs[0], .25, .01)
def glaze(n, b):
    c = n.nodes.new('ShaderNodeTexCoord'); s = n.nodes.new('ShaderNodeSeparateXYZ'); n.links.new(c.outputs['Object'], s.inputs[0]); k = node(n, 'ShaderNodeMapRange'); k.inputs['From Min'].default_value = 0; k.inputs['From Max'].default_value = .62; n.links.new(s.outputs['Z'], k.inputs[0])
    r = ramp(n, k.outputs[0], [(0, (.70, .66, .57)), (.262, (.62, .095, .035)), (.365, (.70, .66, .57))]); r.color_ramp.interpolation = 'CONSTANT'; n.links.new(r.outputs[0], b.inputs['Base Color'])
M = dict(
    case=mat('case', rough=.5, spec=.35, build=putty), inner=mat('inner', (.024, .023, .022), .24, spec=.55), dark=mat('dark', (.030, .029, .028), .42, spec=.4), gap=mat('gap', (.004, .004, .004), .8, spec=.1),
    plate=mat('plate', (.020, .0195, .019), .34, spec=.5), steel=mat('steel', (.62, .60, .56), .22, 1.), knob=mat('knob', (.026, .025, .025), .33), white=mat('white', (.72, .69, .60), .5, spec=.2), red=mat('red', (.66, .070, .022), .30), ivory=mat('ivory', (.42, .39, .31), .4),
    wood=mat('wood', build=walnut), wall=mat('wall', rough=.9, spec=.1, build=plaster), mug=mat('mug', rough=.16, build=glaze), coffee=mat('coffee', (.022, .009, .004), .04), glass=mat('glass', (0, 0, 0), .5, spec=0.), lens=mat('lens', (.02, .09, .03), .12))

# ------------------------------------------------------------------ shapes
def mesh(name, v, f, m, smooth=34, at=None):
    d = bpy.data.meshes.new(name); d.from_pydata(v, [], f); d.update(); d.validate()
    for x in (m if isinstance(m, list) else [m]): d.materials.append(M[x])
    if smooth: d.shade_smooth(); d.set_sharp_from_angle(angle=math.radians(smooth))
    o = bpy.data.objects.new(name, d); COL.objects.link(o)
    if at is not None: o.location = at
    return o
def rring(cx, cy, hw, hh, r, z, corner=16, side=8):
    r = min(r, hw - 1e-4, hh - 1e-4); p = []
    for k, (sx, sy) in enumerate([(1, 1), (-1, 1), (-1, -1), (1, -1)]):
        for i in range(corner + 1):
            a = math.pi / 2 * (k + i / corner); p.append((cx + sx * (hw - r) + r * math.cos(a), cy + sy * (hh - r) + r * math.sin(a), z))
        n = [(-1, 1), (-1, -1), (1, -1), (1, 1)][k]; q = p[-1]; a = math.pi / 2 * (k + 1); e = (cx + n[0] * (hw - r) + r * math.cos(a), cy + n[1] * (hh - r) + r * math.sin(a), z)
        for i in range(1, side): p.append(tuple(q[j] + (e[j] - q[j]) * i / side for j in range(3)))
    return p
def loft(name, rings, mats, faces=None, caps=(False, False), smooth=34):
    v = [B(*p) for r in rings for p in r]; n = len(rings[0]); f = []; idx = []
    for i in range(len(rings) - 1):
        for j in range(n): f.append((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j)); idx.append(faces[i] if faces else 0)
    if caps[0]: f.append(tuple(range(n - 1, -1, -1))); idx.append(faces[0] if faces else 0)
    if caps[1]: f.append(tuple(range((len(rings) - 1) * n, len(rings) * n))); idx.append(faces[-1] if faces else 0)
    o = mesh(name, v, f, mats, smooth); [setattr(p, 'material_index', k) for p, k in zip(o.data.polygons, idx)]; return o
def rbox(name, x, y, z0, z1, hw, hh, r, bev, m, back=False):
    R = []; n = 6
    if back: R += [rring(x, y, hw - bev * (1 - math.sin(a)), hh - bev * (1 - math.sin(a)), max(r - bev * (1 - math.sin(a)), .002), z0 + bev * (1 - math.cos(a))) for a in [math.pi / 2 * i / n for i in range(n + 1)]]
    else: R.append(rring(x, y, hw, hh, r, z0))
    R += [rring(x, y, hw - bev * (1 - math.cos(a)), hh - bev * (1 - math.cos(a)), max(r - bev * (1 - math.cos(a)), .002), z1 - bev * (1 - math.sin(a))) for a in [math.pi / 2 * i / n for i in range(n + 1)]]
    return loft(name, R, m, caps=(True, True))
def lathe(name, prof, m, at, seg=96, axis='y', wob=None, mats=None):
    v, f, idx = [], [], []
    for i, (r, h) in enumerate(prof):
        for j in range(seg):
            a = 2 * math.pi * j / seg; q = r * (1 + (wob(i, a) if wob else 0)); v.append(B(at[0] + q * math.cos(a), at[1] + h, at[2] + q * math.sin(a)) if axis == 'y' else B(at[0] + q * math.cos(a), at[1] + q * math.sin(a), at[2] + h))
    for i in range(len(prof) - 1):
        for j in range(seg): q = (i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j); f.append(q if axis == 'z' else q[::-1]); idx.append(mats[i] if mats else 0)
    o = mesh(name, v, f, m, 40); [setattr(p, 'material_index', k) for p, k in zip(o.data.polygons, idx)]; return o

# the front: one skin from the back edge, round the fillet, over the face and down into the tube
hw, cy, hh = UX + SIDE, (TOP - CHIN) / 2, 1 + (TOP + CHIN) / 2; ZF = .2; b = .085; r0 = .19
rings, face = [], []
def add(r, k=0): rings.append(r); face.append(k)
add(rring(0, cy, hw - .02, hh - .02, r0 - .02, -.70)); add(rring(0, cy, hw - .004, hh - .004, r0 - .004, -.69)); add(rring(0, cy, hw, hh, r0, -.67))
# a seam where the front half meets the back half
for zz, d in [(-.42, 0), (-.418, .010), (-.402, .010), (-.40, 0)]: add(rring(0, cy, hw - d, hh - d, r0 - d, zz))
for i in range(11): a = math.pi / 2 * i / 10; d = b * (1 - math.cos(a)); add(rring(0, cy, hw - d, hh - d, r0 - d, ZF - b * (1 - math.sin(a))))
G, gr = .172, .26
for g, z in [(.006, ZF), (.003, ZF - .003), (.0025, ZF - .016), (-.0025, ZF - .016), (-.003, ZF - .003), (-.006, ZF)]: add(rring(0, 0, UX + G + g, UY + G + g, gr + g, z))
s0 = .4 * .27; f = .022
for i in range(9): a = math.pi / 2 * i / 8; add(rring(0, 0, UX + s0 + f * (1 - math.sin(a)), UY + s0 + f * (1 - math.sin(a)), .12 + s0 + f * (1 - math.sin(a)), ZF - f * (1 - math.cos(a))), 0 if i < 7 else 1)
for z in np.linspace(ZF - .03, -.34, 12): s = (z + .2) * .27; add(rring(0, 0, UX + s, UY + s, max(.12 + s, .03), float(z)), 1)
front = loft('front', rings, ['case', 'inner'], face)
rbox('back', 0, .02, -3.2, -.6, hw - .14, 1.04, .2, .16, 'case', back=True)
for sx in (-1, 1): rbox('foot', sx * hw * .62, -1 - CHIN - .06, -.62, .02, .16, .07, .03, .02, 'dark')
rbox('base', 0, -1 - CHIN - .05, -2.4, -.55, hw * .6, .08, .04, .02, 'dark')

# the glass, six fields
fields = []
for k in range(6):
    i, j = k % 3, k // 3; n = 14; v, fc = [], []
    for q in range(n + 1):
        for p in range(n + 1): x = (-1 + 2 * (i + p / n) / 3) * UX; y = (-1 + (j + q / n)) * UY; v.append(B(x, y, APEX - (x * x + y * y) / (2 * BALL)))
    for q in range(n):
        for p in range(n): a = q * (n + 1) + p; fc.append((a, a + 1, a + n + 2, a + n + 1))
    m = bpy.data.materials.new(f'field{k}'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); e = t.nodes.new('ShaderNodeEmission'); o = t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(e.outputs[0], o.inputs[0]); e.inputs['Strength'].default_value = 0
    M[f'field{k}'] = m; fields.append((mesh(f'field{k}', v, fc, f'field{k}', 0), e, t))

if WIDE:
    X1 = UX + .06; X0 = X1 - 1.48; CY = -1 - CHIN * .55; W2 = .74; ZP = ZF + .008
    rbox('gap', X1 - W2, CY, ZF - .01, ZF + .0015, W2 + .008, .133, .05, .001, 'gap'); rbox('plate', X1 - W2, CY, ZF - .01, ZP, W2, .125, .045, .005, 'plate')
    # RAY[13], cast in metal
    def outline(d):
        pts, x, y = [], 0, 0; tok = re.findall(r'[MLHVAZ]|-?[\d.]+', d); i = 0; c = None
        def arc(x0, y0, rx, ry, big, sweep, x1, y1, n=40):
            if (x0, y0) == (x1, y1): return []
            px, py = (x0 - x1) / 2, (y0 - y1) / 2; k = px * px / rx ** 2 + py * py / ry ** 2
            if k > 1: rx *= math.sqrt(k); ry *= math.sqrt(k)
            q = max(0, (rx * ry) ** 2 - (rx * py) ** 2 - (ry * px) ** 2) / ((rx * py) ** 2 + (ry * px) ** 2); q = math.sqrt(q) * (-1 if big == sweep else 1); cx_, cy_ = q * rx * py / ry, -q * ry * px / rx
            a0 = math.atan2((py - cy_) / ry, (px - cx_) / rx); a1 = math.atan2((-py - cy_) / ry, (-px - cx_) / rx); da = a1 - a0
            if sweep and da < 0: da += 2 * math.pi
            if not sweep and da > 0: da -= 2 * math.pi
            mx, my = cx_ + (x0 + x1) / 2, cy_ + (y0 + y1) / 2; return [(mx + rx * math.cos(a0 + da * i / n), my + ry * math.sin(a0 + da * i / n)) for i in range(1, n + 1)]
        while i < len(tok):
            if tok[i].isalpha(): c = tok[i]; i += 1
            if c == 'Z': continue
            if c in 'ML': x, y = float(tok[i]), float(tok[i + 1]); i += 2; pts.append((x, y)); c = 'L'
            elif c == 'H': x = float(tok[i]); i += 1; pts.append((x, y))
            elif c == 'V': y = float(tok[i]); i += 1; pts.append((x, y))
            elif c == 'A': a = [float(q) for q in tok[i:i + 7]]; i += 7; pts += arc(x, y, a[0], a[1], int(a[3]), int(a[4]), a[5], a[6]); x, y = a[5], a[6]
        if math.dist(pts[0], pts[-1]) < 1e-6: pts.pop()
        return pts
    src = open(os.path.join(ROOT, 'src', 'glyphs.js'), encoding='utf8').read(); GL = {k: (float(w), d) for k, w, d in re.findall(r"^\s*'?([A-Z0-9\[\]])'?: \{ w: ([\d.]+), d: '([^']+)' \}", src, re.M)}
    pos = {'R': 0, 'A': 79, 'Y': 141}; pen = 247; k = .00092; x0, y0 = X0 + .05, CY + .5 * 100 * k
    for ch in 'RAY[13]':
        w, d = GL[ch]; gx = pos.get(ch, pen); pen = pen + w + 6 if ch not in pos else pen
        cu = bpy.data.curves.new('badge', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; cu.extrude = .006; cu.bevel_depth = .0022; cu.bevel_resolution = 3; cu.offset = -.0022
        for sub in d.replace('Z', 'Z|').split('|'):
            if len(sub) < 3: continue
            p = outline(sub); s = cu.splines.new('POLY'); s.points.add(len(p) - 1); s.use_cyclic_u = True
            for i, (x, y) in enumerate(p): s.points[i].co = (x * k, -y * k, 0, 1)
        o = bpy.data.objects.new('badge', cu); cu.materials.append(M['steel']); o.rotation_euler = (math.pi / 2, 0, 0); o.location = B(x0 + gx * k, y0, ZP + .007); COL.objects.link(o)
    font = bpy.data.fonts.load('C:/Windows/Fonts/bahnschrift.ttf')
    ky = CY + .022
    for x, s in [(.80, 'COLOUR'), (.58, 'V. HOLD'), (.345, 'DEGAUSS'), (.125, 'POWER')]:
        t = bpy.data.curves.new('label', 'FONT'); t.body = s; t.font = font; t.size = .040; t.align_x = 'CENTER'; t.align_y = 'CENTER'; t.space_character = 1.12; t.offset = .0006; t.materials.append(M['white']); o = bpy.data.objects.new('label', t); o.rotation_euler = (math.pi / 2, 0, 0); o.location = B(X1 - x, CY - .093, ZP + .0006); COL.objects.link(o)
    for x, turn in [(.80, .5), (.58, -.35)]:
        kx = X1 - x; ridge = lambda i, a: (.030 * (1 if math.cos(a * 34) > 0 else -1) * min(1, abs(math.cos(a * 34)) * 3) if 3 <= i <= 5 else 0)
        lathe('knob', [(.0, .0), (.080, .0), (.082, .010), (.0655, .014), (.064, .070), (.0625, .082), (.058, .088), (.049, .0885), (.048, .086), (.0, .086)], ['knob', 'steel'], (kx, ky, ZP), 34 * 8, 'z', ridge, [0, 0, 0, 0, 0, 0, 0, 1, 1])
        mk = rbox('mark', 0, .040, 0, .0905 + ZP, .0042, .014, .002, .001, 'white'); mk.location = B(kx, ky, 0); mk.rotation_euler = (0, turn, 0)
    rbox('degauss', X1 - .345, ky, ZF, ZP + .038, .062, .036, .012, .010, 'ivory'); rbox('power', X1 - .125, ky, ZF, ZP + .038, .062, .036, .012, .010, 'red')
    for x in (.345, .125): rbox('well', X1 - x, ky, ZF, ZP + .001, .069, .043, .015, .0005, 'gap')
    lathe('led', [(.0, .0), (.016, .0), (.016, .004), (.0115, .006), (.0108, .010), (.007, .013), (.0, .014)], ['steel', 'lens'], (X1 - .235, ky, ZP), 48, 'z', None, [0, 0, 0, 1, 1, 1])
    # somebody's coffee
    mx = UX + SIDE + .52
    lathe('mug', [(0, .012), (.17, .012), (.185, 0), (.20, .004), (.222, .03), (.226, .30), (.226, .60), (.222, .611), (.213, .612), (.207, .604), (.205, .30), (.20, .06), (.18, .035), (0, .032)], 'mug', (0, 0, 0), 128).location = B(mx, DESK, -.35)
    lathe('coffee', [(0, .47), (.198, .47), (.2055, .474)], 'coffee', (mx, DESK, -.35), 96)
    c = bpy.data.curves.new('handle', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = .027; c.bevel_resolution = 8; c.resolution_u = 24; s = c.splines.new('BEZIER'); s.bezier_points.add(3)
    for q, (x, y, tx, ty) in zip(s.bezier_points, [(.205, .50, .07, .012), (.355, .40, .0, -.09), (.335, .22, -.045, -.07), (.205, .13, -.06, -.02)]): q.co = (x, 0, y); q.handle_left = (x - tx, 0, y - ty); q.handle_right = (x + tx, 0, y + ty)
    o = bpy.data.objects.new('handle', c); c.materials.append(M['mug']); o.location = B(mx, DESK, -.35); o.rotation_euler = (0, 0, -.25); COL.objects.link(o)
    # its cable, along the wall
    c = bpy.data.curves.new('cable', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = .024; c.bevel_resolution = 5; s = c.splines.new('BEZIER'); s.bezier_points.add(3)
    for q, p in zip(s.bezier_points, [(.9, DESK + .5, -3.0), (1.7, DESK + .024, -2.6), (3.1, DESK + .024, -2.9), (5.2, DESK + .024, -2.2)]): q.co = B(*p); q.handle_left_type = q.handle_right_type = 'AUTO'
    o = bpy.data.objects.new('cable', c); c.materials.append(M['dark']); COL.objects.link(o)

desk = mesh('desk', [B(-16, DESK, 9), B(16, DESK, 9), B(16, DESK, -3.4), B(-16, DESK, -3.4)], [(0, 1, 2, 3)], 'wood', 0); wall = mesh('wall', [B(-16, -4, -3.4), B(16, -4, -3.4), B(16, 9, -3.4), B(-16, 9, -3.4)], [(0, 1, 2, 3)], 'wall', 0)

# ------------------------------------------------------------------ lamps
def aim(o, to): o.rotation_euler = (Vector(to) - o.location).to_track_quat('-Z', 'Y').to_euler()
def lamp(kind, at, power, color, **kw):
    l = bpy.data.lights.new(kind, kind); l.energy = power; l.color = color
    for k, v in kw.items(): setattr(l, k, v)
    o = bpy.data.objects.new(kind, l); o.location = B(*at); COL.objects.link(o); return o
COOL, WARM = (.36, .52, .74), (1., .50, .20)
win = lamp('AREA', (-5.2, 3.4, 4.2), 74, COOL, shape='RECTANGLE', size=3.6, size_y=2.8); aim(win, B(0, -.2, 0))
desk_lamp = lamp('POINT', (4.4, 1.5, 2.3), 58, WARM, shadow_soft_size=.38)
sd = Vector((-.55, .5, .67)).normalized(); mid = Vector((2.9, .35, -3.4)) if WIDE else Vector((1.2, 1.6, -3.4)); far = mid + sd * 4.2
street = lamp('SUN', tuple(far), .62, (.40, .56, .78), angle=math.radians(.7)); aim(street, B(*mid))
u = Vector((0, 1, 0)).cross(sd).normalized(); v = sd.cross(u); vs, fs = [], []
def card(a0, a1, b0, b1): n = len(vs); vs.extend(B(*(far + u * a + v * b)) for a, b in [(a0, b0), (a1, b0), (a1, b1), (a0, b1)]); fs.append((n, n + 1, n + 2, n + 3))
for i in range(-12, 13): card(-1.62, 1.62, i * .3 - .085, i * .3 + .085)
card(-.05, .05, -3, 3); card(-40, -1.6, -40, 40); card(1.6, 40, -40, 40); card(-1.7, 1.7, -40, -1.9); card(-1.7, 1.7, 1.75, 40)
slats = mesh('slats', vs, fs, 'gap', 0)
for k in ('visible_camera', 'visible_diffuse', 'visible_glossy', 'visible_transmission'): setattr(slats, k, False)
only_wall = bpy.data.collections.new('only wall'); only_wall.objects.link(wall); no_slats = bpy.data.collections.new('no slats')
for o in COL.objects:
    if o is not slats and o.type in ('MESH', 'CURVE', 'FONT'): no_slats.objects.link(o)
street.light_linking.receiver_collection = only_wall
for o in [win, desk_lamp] + [x[0] for x in fields]: o.light_linking.blocker_collection = no_slats
w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; bg = next(x for x in w.node_tree.nodes if x.type == 'BACKGROUND'); bg.inputs[0].default_value = (.42, .62, .88, 1); bg.inputs[1].default_value = .018

# ------------------------------------------------------------------ camera
cam = bpy.data.cameras.new('cam'); c = bpy.data.objects.new('cam', cam); COL.objects.link(c); S.camera = c; c.location = B(*EYE); c.rotation_euler = (math.pi / 2, 0, 0)
vw, vh = RECT[2] - RECT[0], RECT[3] - RECT[1]; big = max(vw, vh); cam.sensor_fit = 'HORIZONTAL' if vw >= vh else 'VERTICAL'; cam.sensor_width = cam.sensor_height = 36; cam.lens = 36 * EYE[2] / big; cam.shift_x = ((RECT[0] + RECT[2]) / 2 - EYE[0]) / big; cam.shift_y = ((RECT[1] + RECT[3]) / 2 - EYE[1]) / big; cam.clip_end = 60
R = S.render; R.engine = 'CYCLES'; R.resolution_x, R.resolution_y = round(vw * PX), round(vh * PX); R.resolution_percentage = 100; R.image_settings.file_format = 'OPEN_EXR'; R.image_settings.color_depth = '16'; R.use_persistent_data = True; R.film_transparent = False
C = S.cycles; C.samples = SPP; C.use_adaptive_sampling = True; C.adaptive_threshold = .006; C.use_denoising = True; C.denoiser = 'OPENIMAGEDENOISE'; C.max_bounces = 5; C.diffuse_bounces = 4; C.glossy_bounces = 3; C.transmission_bounces = 0; C.sample_clamp_indirect = 4; C.caustics_reflective = False; C.caustics_refractive = False; C.pixel_filter_type = 'BLACKMAN_HARRIS'; C.filter_width = 1.4
P = bpy.context.preferences.addons['cycles'].preferences; P.compute_device_type = 'OPTIX'; P.get_devices(); on = [d.name for d in P.devices if d.type == 'OPTIX']
for d in P.devices: d.use = d.type == 'OPTIX'
C.device = 'GPU' if on else 'CPU'; print('RAY', KIND, R.resolution_x, R.resolution_y, on, flush=True)

lamps = [(win.data, win.data.energy), (desk_lamp.data, desk_lamp.data.energy), (street.data, street.data.energy)]
def room(on):
    for l, e in lamps: l.energy = e if on else 0
    bg.inputs[1].default_value = .018 if on else 0
def shoot(name, spp):
    t = time.time(); C.samples = spp; R.filepath = os.path.join(TMP, f'{KIND}-{name}.exr'); bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(R.filepath, check_existing=False); a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(im.size[1], im.size[0], 4)[::-1, :, :3].copy(); bpy.data.images.remove(im)
    print(f'RAY {name} {time.time() - t:.1f} s, middle {np.percentile(a, 50):.4f}, high {np.percentile(a, 99):.4f}', flush=True); return a
room(True); base = shoot('base', SPP * 2); room(False)
# matt surfaces for the light the screen throws, bare shine for its mirror image
P_ = [(m, next((x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'), None)) for m in bpy.data.materials]; P_ = [(m, x) for m, x in P_ if x]
shine = {m.name: (x.inputs['Specular IOR Level'].default_value, x.inputs['Metallic'].default_value) for m, x in P_}
for m, x in P_: x.inputs['Specular IOR Level'].default_value = 0
M['steel'].node_tree.nodes; spill = []
for k, (o, e, t) in enumerate(fields):
    e.inputs['Strength'].default_value = 1; spill.append(shoot(f'field{k}', SPP // 2)); e.inputs['Strength'].default_value = 0
for m, x in P_:
    x.inputs['Specular IOR Level'].default_value = shine[m.name][0]
    if shine[m.name][1] < .5:
        for l in list(x.inputs['Base Color'].links): m.node_tree.links.remove(l)
        x.inputs['Base Color'].default_value = (0, 0, 0, 1)
for o, e, t in fields: # a screen whose colour is its own address
    g = t.nodes.new('ShaderNodeNewGeometry'); s = t.nodes.new('ShaderNodeSeparateXYZ'); q = t.nodes.new('ShaderNodeCombineXYZ'); t.links.new(g.outputs['Position'], s.inputs[0]); q.inputs[2].default_value = 1
    for i, (ax, half) in enumerate([('X', UX), ('Z', UY)]): r = t.nodes.new('ShaderNodeMapRange'); r.inputs[1].default_value = -half; r.inputs[2].default_value = half; t.links.new(s.outputs[ax], r.inputs[0]); t.links.new(r.outputs[0], q.inputs[i])
    t.links.new(q.outputs[0], e.inputs['Color']); e.inputs['Strength'].default_value = 1
mirror = shoot('mirror', SPP)
np.savez(os.path.join(TMP, f'{KIND}{"-draft" if DRAFT else ""}.npz'), base=base, spill=np.array(spill), mirror=mirror)

# ------------------------------------------------------------------ pack
def png(name, a):
    h, w = a.shape[:2]; im = bpy.data.images.new(name, w, h, alpha=False); q = np.ones((h, w, 4), np.float32); q[..., :3] = a if a.ndim == 3 else a[..., None]; im.pixels.foreach_set(q[::-1].ravel()); f = os.path.join(TMP, f'{KIND}-{name}.png'); im.filepath_raw = f; im.file_format = 'PNG'; im.save(); bpy.data.images.remove(im); return f
enc = lambda v, m: np.sqrt(np.clip(v / m, 0, 1))
total = np.sum(spill, 0); L = np.array([.3, .55, .15], np.float32)
if DRAFT:
    E = np.array([[.1, .5, .2], [.1, .4, .5], [.5, .2, .7], [.1, .6, .2], [.1, .3, .7], [.7, .2, .5]]); v = base + sum(s * e for s, e in zip(spill, E)) * 1.2; f = png('draft', np.clip(1 - np.exp(-v * 1.55), 0, 1) ** (1 / 2.2)); g = png('draft-room', np.clip(1 - np.exp(-base * 1.55), 0, 1) ** (1 / 2.2)); h = png('draft-mirror', enc(mirror, .6))
    for q in (f, g, h): subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', q, '-q:v', '2', os.path.join(OUT, 'cathode-ray-' + os.path.basename(q)[:-4] + '.jpg')], check=True)
else:
    lum = total @ L; skin = total / np.maximum(lum, 1e-5)[..., None]; half = lambda a: (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]) / 4
    m = half(mirror); tiles = [enc(half(s @ L), RANGE['spill']) for s in spill] + [np.where(m[..., 2] > 3e-4, m[..., 0] / np.maximum(m[..., 2], 1e-6), .5), np.where(m[..., 2] > 3e-4, m[..., 1] / np.maximum(m[..., 2], 1e-6), .5), enc(m[..., 2], RANGE['mirror'])]
    atlas = np.concatenate([np.concatenate(tiles[i * 3:i * 3 + 3], 1) for i in range(3)], 0)
    for name, a, q in [('base', enc(base, RANGE['base']), 84), ('skin', enc(skin, RANGE['skin']), 74), ('light', np.clip(atlas, 0, 1), 84)]:
        f = png(name, a); o = os.path.join(OUT, f'{KIND}-{name}.webp'); subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f, '-c:v', 'libwebp', '-quality', str(q), '-compression_level', '6', o], check=True); print(f'RAY {o} {os.path.getsize(o) / 1024:.0f} KB', flush=True)
