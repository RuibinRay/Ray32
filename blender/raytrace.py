"""RAYTRACE: a desk lamp called Albedo. The light is in the foot, the head is only a mirror.

  node tools/blend.mjs blender/raytrace.py -- --still 6 --size 1200x750 --samples 48      one picture at stage 6
  node tools/blend.mjs blender/raytrace.py -- --film land --from 0 --to 40                frames into blender/out/raytrace/land
  node tools/blend.mjs blender/raytrace.py -- --data                                      camera path, wires, labels, weights

X runs to the front (where the light lands), Y goes away from the reader, Z is up. Metres.
"""
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import craft as c
import numpy as np
from craft import lin, log
from mathutils import Matrix, Vector

A = c.argv()
rad = math.radians

# ------------------------------------------------------------------ the lamp, in numbers
L = dict(
    tilt=20.0,                                   # degrees the mirror leans; the light leaves at twice that
    foot_r=0.085, foot_h=0.002,
    base_r=0.094, base_h=0.027, base_bev=0.0042,
    well_r=0.0335, well_in=0.0285, well_d=0.0075,
    lens_r=0.0280, lens_h=0.0065,
    stem_x=-0.078, stem_r=0.0050, ball_z=0.462, ball_r=0.0125,
    ring_r=0.0150, ring_t=0.0024,
    shade_r=0.114, shade_t=0.0054, shade_bev=0.0025, mirror_r=0.1078, mirror_in=0.0010,
)
Z0 = L['foot_h']; ZT = Z0 + L['base_h']                         # bottom and top of the base
TILT = rad(L['tilt'])
BALL = Vector((L['stem_x'], 0, L['ball_z']))
ALONG = Vector((math.cos(TILT), 0, math.sin(TILT)))             # up the slope of the disc
NUP = Vector((-math.sin(TILT), 0, math.cos(TILT)))              # out of its painted side
ARM = -L['stem_x'] / math.cos(TILT)                             # ball to middle of the disc
HEAD = BALL + ALONG * ARM                                       # middle of the disc, straight above the lens
MIR = HEAD - NUP * (L['shade_t'] / 2 - L['mirror_in'])          # a point on the mirror
LED = Vector((0, 0, ZT - 0.004))                                # where the light seems to start
BEAM = 0.142                                                    # tangent of the beam's half angle

# the light as the table sees it: the lamp's mirror image
def mirror_point(p, m=MIR, n=NUP):
    return p - 2 * (p - m).dot(n) * n
VIRT = mirror_point(LED)
OUT = (Vector((MIR.x, 0, MIR.z)) - VIRT); OUT = OUT - NUP * 0   # direction refined below
hit_t = (MIR - LED).dot(NUP) / Vector((0, 0, 1)).dot(NUP)
SPOT = LED + Vector((0, 0, 1)) * hit_t                          # where the middle ray meets the mirror
DIR = (SPOT - VIRT).normalized()
LAND = SPOT + DIR * (-SPOT.z / DIR.z)                           # and where it lands


# ------------------------------------------------------------------ camera: one move, shared with the page
# stage, azimuth, eye height, distance along the table, target x y z      azimuth 0 looks from the reader's side (-Y), positive goes to the front
KEYS = {
    'land': [
        (0.0, -40, 0.66, 1.50, (0.045, 0, 0.225)),
        (1.0, -36, 0.64, 1.46, (0.045, 0, 0.225)),
        (2.0, -8, 0.56, 1.44, (0.045, 0, 0.232)),
        (3.0, 24, 0.42, 1.42, (0.000, 0, 0.236)),
        (3.4, 31, 0.41, 2.06, (0.000, 0, 0.332)),
        (4.0, 40, 0.39, 2.18, (0.000, 0, 0.350)),
        (4.80, 50, 0.37, 2.18, (0.000, 0, 0.350)),
        (5.0, 52, 0.30, 1.54, (0.020, 0, 0.234)),
        (6.0, 21, 0.56, 1.60, (0.135, 0, 0.200)),
        (7.0, 21, 0.56, 1.60, (0.135, 0, 0.200)),
    ],
    'port': [
        (0.0, -40, 0.66, 1.70, (0.000, 0, 0.190)),
        (1.0, -36, 0.64, 1.70, (0.000, 0, 0.190)),
        (2.0, -4, 0.56, 1.66, (0.010, 0, 0.190)),
        (3.0, 30, 0.44, 1.62, (0.000, 0, 0.195)),
        (3.4, 37, 0.43, 2.08, (0.000, 0, 0.318)),
        (4.0, 44, 0.41, 2.18, (0.000, 0, 0.334)),
        (4.80, 52, 0.38, 2.18, (0.000, 0, 0.334)),
        (5.0, 54, 0.34, 1.60, (0.015, 0, 0.212)),
        (5.42, 40, 1.05, 2.36, (0.272, 0, 0.160)),    # far enough away before the lamp comes on: the light must not leave the picture
        (6.0, 36, 1.08, 2.24, (0.262, 0, 0.150)),
        (7.0, 36, 1.08, 2.24, (0.262, 0, 0.150)),
    ],
}
FOV = 27.0


def path(kind, p):
    """Monotone cubic through the keys, so the camera never swings back on itself."""
    k = KEYS[kind]
    x = [r[0] for r in k]
    cols = list(zip(*[(r[1], r[2], r[3], *r[4]) for r in k]))
    p = max(x[0], min(x[-1], p))
    i = max(0, min(len(x) - 2, next((j for j in range(len(x) - 1) if p <= x[j + 1]), len(x) - 2)))
    out = []
    for y in cols:
        d = [(y[j + 1] - y[j]) / (x[j + 1] - x[j]) for j in range(len(x) - 1)]
        m = [0.0] * len(x)
        for j in range(1, len(x) - 1):
            if d[j - 1] * d[j] > 0:
                w1 = 2 * (x[j + 1] - x[j]) + (x[j] - x[j - 1]); w2 = (x[j + 1] - x[j]) + 2 * (x[j] - x[j - 1])
                m[j] = (w1 + w2) / (w1 / d[j - 1] + w2 / d[j])
        h = x[i + 1] - x[i]; t = (p - x[i]) / h
        out.append((2 * t**3 - 3 * t**2 + 1) * y[i] + (t**3 - 2 * t**2 + t) * h * m[i] + (-2 * t**3 + 3 * t**2) * y[i + 1] + (t**3 - t**2) * h * m[i + 1])
    az, eye, dist, tx, ty, tz = out
    a = rad(az)
    return Vector((tx + dist * math.sin(a), ty - dist * math.cos(a), eye)), Vector((tx, ty, tz))


# ------------------------------------------------------------------ what happens when
def smooth(a, b, v):
    t = max(0.0, min(1.0, (v - a) / (b - a)))
    return t * t * (3 - 2 * t)


def inout(t):
    t = max(0.0, min(1.0, t))
    return 4 * t**3 if t < .5 else 1 - (-2 * t + 2)**3 / 2


# name, how far it travels when the lamp comes apart (z), when it leaves (0..1), when its material arrives (0..1)
PARTS = [
    ('shade', 0.262, 0.00, 0.00),
    ('mirror', 0.200, 0.05, 0.11),
    ('ring', 0.142, 0.12, 0.22),
    ('ball', 0.113, 0.14, 0.26),
    ('stem', 0.096, 0.20, 0.36),
    ('lens', 0.214, 0.26, 0.50),
    ('light', 0.164, 0.30, 0.58),
    ('battery', 0.112, 0.34, 0.68),
    ('base', 0.048, 0.40, 0.80),
    ('foot', 0.000, 0.40, 0.92),
]


def explode(p, i):
    lag = PARTS[i][2] * 0.45
    if p <= 4.0:
        return inout((p - 3.06 - lag) / 0.62) if p > 3 else 0.0
    back = (0.40 - PARTS[i][2]) * 0.30
    return 1.0 - inout((p - 4.60 - back) / 0.24)


def arrive(p, i):
    return max(0.0, min(1.0, (p - 4.06 - PARTS[i][3] * 0.42) / 0.12))


def dark(p):
    return smooth(5.22, 5.54, p)


def lamp_on(p):
    return smooth(5.36, 5.52, p)


# ------------------------------------------------------------------ geometry
def tiltM():
    """Lathe space (Z up) to the leaning head, with its middle at HEAD."""
    return Matrix.Translation(HEAD) @ Matrix(((ALONG.x, 0, NUP.x), (0, 1, 0), (ALONG.z, 0, NUP.z))).to_4x4()


def head_with_hole(name, prof_in, prof_out, hole, seg=128):
    """A flat ring or disc with a round hole off centre, bridged with quads: hole edge to rim."""
    hx, hr = hole
    v, f = [], []
    rows = []
    for (kind, r, z) in prof_in:
        rows.append(len(v))
        for i in range(seg):
            a = 2 * math.pi * i / seg
            v.append((hx + r * math.cos(a), r * math.sin(a), z))
    for (kind, r, z) in prof_out:
        rows.append(len(v))
        for i in range(seg):
            a = 2 * math.pi * i / seg
            v.append((r * math.cos(a), r * math.sin(a), z))
    n = len(rows)
    for k in range(n):
        a, b = rows[k], rows[(k + 1) % n]
        for i in range(seg):
            j = (i + 1) % seg
            f.append((a + i, a + j, b + j, b + i))
    o = c.new_obj(name, v, f, None, True)
    o.data.set_sharp_from_angle(angle=rad(34))
    return o


SHAPES = {}


def build():
    s = L
    o = {}
    seg = 128
    hx = -ARM
    T, B, R = s['shade_t'], s['shade_bev'], s['shade_r']
    top, bot = T / 2, -T / 2
    # the painted pan: flat top, rounded rim, a lip that holds the mirror
    rim = []
    for i in range(0, 7):
        a = math.pi / 2 - (math.pi / 2) * i / 6
        rim.append(('o', R - B + B * math.cos(a), top - B + B * math.sin(a)))
    for i in range(0, 7):
        a = -(math.pi / 2) * i / 6
        rim.append(('o', R - B + B * math.cos(a), bot + B + B * math.sin(a)))
    mr = s['mirror_r'] - 0.0001
    rim += [('o', mr + 0.0006, bot), ('o', mr, bot + 0.0006), ('o', mr, bot + 0.0030)]
    hr = s['ball_r'] - 0.0006
    SHAPES['shade'] = dict(hole=[hx], inner=[[hr, bot + 0.0030], [hr, top - 0.0004], [hr + 0.0004, top]], outer=[[r, z] for _, r, z in rim])
    o['shade'] = head_with_hole('shade', [('i', hr, bot + 0.0030), ('i', hr, top - 0.0004), ('i', hr + 0.0004, top)],
                                rim, (hx, hr), seg)
    zm = bot + s['mirror_in']
    SHAPES['mirror'] = dict(hole=[hx], inner=[[hr, zm], [hr, zm + 0.0011]], outer=[[s['mirror_r'], zm + 0.0011], [s['mirror_r'], zm]])
    o['mirror'] = head_with_hole('mirror', [('i', hr, zm), ('i', hr, zm + 0.0011)],
                                 [('o', s['mirror_r'], zm + 0.0011), ('o', s['mirror_r'], zm)], (hx, hr), seg)
    # the ring the ball turns in: a small torus on both sides of the disc
    rr, rt, prof = s['ring_r'], s['ring_t'], []
    for i in range(16):
        a = 2 * math.pi * i / 16
        prof.append((rr + rt * math.cos(a), (T / 2 + 0.0008) * math.sin(a)))
    SHAPES['ring'] = dict(prof=list(prof), closed=1, tiltx=hx)
    o['ring'] = c.lathe('ring', prof, 72, closed=True, sharp=60)
    o['ring'].data.transform(Matrix.Translation((hx, 0, 0)))
    me = o['mirror'].data
    at = me.attributes.new('etch', 'FLOAT_VECTOR', 'POINT')
    for i, v in enumerate(me.vertices):
        at.data[i].vector = (v.co.x / s['mirror_r'] * .5 + .5, v.co.y / s['mirror_r'] * .5 + .5, 0)
    M = tiltM()
    for k in ('shade', 'mirror', 'ring'):
        o[k].data.transform(M)
    n = 28
    prof = [(s['ball_r'] * math.sin(math.pi * i / n), -s['ball_r'] * math.cos(math.pi * i / n)) for i in range(n + 1)]
    SHAPES['ball'] = dict(prof=list(prof), at=list(BALL))
    o['ball'] = c.lathe('ball', prof, 56, at=BALL, sharp=80)
    # stem with a small collar where it meets the base
    r, cr = s['stem_r'], s['stem_r'] + 0.0028
    zt = BALL.z - s['ball_r'] * 0.94
    prof = [(0, ZT - 0.012), (r, ZT - 0.012), (r, ZT), (cr, ZT), (cr, ZT + 0.0022), (cr - 0.0008, ZT + 0.0030), (r, ZT + 0.0030)]
    prof += [(r, ZT + 0.0030 + (zt - ZT - 0.0030) * i / 12) for i in range(1, 13)] + [(0, zt)]
    SHAPES['stem'] = dict(prof=list(prof), at=[BALL.x, 0, 0])
    o['stem'] = c.lathe('stem', prof, 40, at=(BALL.x, 0, 0), sharp=30)
    # base: rounded disc with a cone let into the top and a pocket under it for the works
    R, b = s['base_r'], s['base_bev']
    prof = [(0.0, Z0 + 0.004), (0.078, Z0 + 0.004), (0.078, Z0), (R - b, Z0)]
    for i in range(1, 7):
        a = -math.pi / 2 + (math.pi / 2) * i / 6
        prof.append((R - b + b * math.cos(a), Z0 + b + b * math.sin(a)))
    for i in range(0, 7):
        a = (math.pi / 2) * i / 6
        prof.append((R - b + b * math.cos(a), ZT - b + b * math.sin(a)))
    w, wi, d = s['well_r'], s['well_in'], s['well_d']
    prof += [(0.060, ZT), (w + 0.0008, ZT), (w, ZT - 0.0006), (wi + 0.0006, ZT - d), (wi, ZT - d - 0.0006), (wi, Z0 + 0.0102), (0, Z0 + 0.0102)]
    SHAPES['base'] = dict(prof=list(prof))
    o['base'] = c.lathe('base', prof, seg, sharp=28)
    # charging port, cut as a dark slot at the back
    # lens: flat below, domed above
    r, h, zl = s['lens_r'], s['lens_h'], ZT - d + 0.0004
    k = (r * r + h * h) / (2 * h)
    dome = [(k * math.sin(a), h - k + k * math.cos(a)) for a in [math.asin(r / k) * (1 - i / 14) for i in range(15)]]
    prof = [(0, zl - 0.0022), (r - 0.0004, zl - 0.0022), (r, zl - 0.0018), (r, zl)] + [(max(x, 0), zl + z) for x, z in dome[1:]]
    prof[-1] = (0, prof[-1][1])
    SHAPES['lens'] = dict(prof=list(prof))
    o['lens'] = c.lathe('lens', prof, 96, sharp=40)
    # the light: a small board with one emitter, on a finned puck
    z = Z0 + 0.0105
    fins = [(0, z), (0.024, z)]
    for i in range(3):
        fins += [(0.024, z + 0.0008 + i * 0.0014), (0.019, z + 0.0008 + i * 0.0014), (0.019, z + 0.0014 + i * 0.0014), (0.024, z + 0.0014 + i * 0.0014)]
    fins += [(0.024, z + 0.0050), (0.0222, z + 0.0050), (0.0222, z + 0.0058), (0.0075, z + 0.0058), (0.0070, z + 0.0070), (0, z + 0.0072)]
    SHAPES['light'] = dict(prof=list(fins))
    o['light'] = c.lathe('light', fins, 72, sharp=30)
    # battery: four cells lying in a ring round the light
    vs, fs = [], []
    n = 24
    for q in range(4):
        a0 = math.pi / 4 + q * math.pi / 2
        u, w2 = Vector((math.cos(a0), math.sin(a0), 0)), Vector((-math.sin(a0), math.cos(a0), 0))
        cen = u * 0.0490 + Vector((0, 0, Z0 + 0.0135))
        prof = [(0, -0.0325), (0.0070, -0.0325), (0.0088, -0.0318), (0.0091, -0.030), (0.0091, 0.0275), (0.0084, 0.0282), (0.0091, 0.0292), (0.0089, 0.0318), (0.0070, 0.0325), (0.0040, 0.0325), (0.0040, 0.0340), (0, 0.0340)]
        base = len(vs)
        SHAPES['battery'] = dict(cells=list(prof), ring=0.0490, z=Z0 + 0.0135)
        for rr, hh in prof:
            for i in range(n):
                a = 2 * math.pi * i / n
                p = cen + w2 * hh + (u * math.cos(a) + Vector((0, 0, 1)) * math.sin(a)) * rr
                vs.append(p)
        for r0 in range(len(prof) - 1):
            for i in range(n):
                j = (i + 1) % n
                fs.append((base + r0 * n + i, base + r0 * n + j, base + (r0 + 1) * n + j, base + (r0 + 1) * n + i))
    bat = c.new_obj('battery', vs, fs, None, True)
    bm = c.bmesh.new(); bm.from_mesh(bat.data); c.bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6); c.bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(bat.data); bm.free()
    bat.data.set_sharp_from_angle(angle=rad(30))
    o['battery'] = bat
    fr = s['foot_r']
    SHAPES['foot'] = dict(prof=[(0.066, 0), (fr - 0.0004, 0), (fr, 0.0004), (fr, Z0 - 0.0002), (0.066, Z0 - 0.0002)], closed=1)
    o['foot'] = c.lathe('foot', [(0.066, 0), (fr - 0.0004, 0), (fr, 0.0004), (fr, Z0 - 0.0002), (0.066, Z0 - 0.0002)], seg, closed=True, sharp=30)
    for k, ob in o.items():
        bm = c.bmesh.new(); bm.from_mesh(ob.data); c.bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(ob.data); bm.free()
    return o


# ------------------------------------------------------------------ materials: clay first, the real thing wiped in over it
CLAY = '#bdb6ab'
FIN = {}


def two_state(name, part, make):
    """One material that is clay below a moving line and finished above it. FIN[part] is the line, 0 to 1."""
    m = bpy.data.materials.new(name)
    if m.node_tree is None:
        m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    n = c.N(t)
    out = t.nodes.new('ShaderNodeOutputMaterial')
    clay = n('ShaderNodeBsdfPrincipled', Roughness=0.92)
    clay.inputs['Base Color'].default_value = lin(CLAY)
    clay.inputs['Specular IOR Level'].default_value = 0.25
    # a breath of unevenness, so the clay does not look like software
    nz = n('ShaderNodeTexNoise', Scale=900.0, Detail=3.0); tc = n('ShaderNodeTexCoord'); t.links.new(tc.outputs['Object'], nz.inputs['Vector'])
    bump = n('ShaderNodeBump', Strength=0.10, Distance=0.0006); n.link(nz, 0, bump, 'Height'); n.link(bump, 0, clay, 'Normal')
    fin = make(n, t, tc)
    line = n('ShaderNodeValue'); FIN.setdefault(part, []).append(line)
    sep = n('ShaderNodeSeparateXYZ'); t.links.new(tc.outputs['Generated'], sep.inputs[0])
    mr = n('ShaderNodeMapRange'); mr.clamp = True
    sub = n('ShaderNodeMath', operation='SUBTRACT'); t.links.new(line.outputs[0], sub.inputs[0]); t.links.new(sep.outputs[0], sub.inputs[1])
    mul = n('ShaderNodeMath', operation='MULTIPLY'); t.links.new(sub.outputs[0], mul.inputs[0]); mul.inputs[1].default_value = 60
    cl = n('ShaderNodeClamp'); t.links.new(mul.outputs[0], cl.inputs[0])
    mix = n('ShaderNodeMixShader'); t.links.new(cl.outputs[0], mix.inputs[0]); t.links.new(clay.outputs[0], mix.inputs[1]); t.links.new(fin, mix.inputs[2])
    t.links.new(mix.outputs[0], out.inputs[0])
    return m


def principled(n, t, color='#888888', rough=0.5, metal=0.0, **v):
    b = n('ShaderNodeBsdfPrincipled', Roughness=rough, Metallic=metal)
    b.inputs['Base Color'].default_value = lin(color)
    for k, x in v.items():
        b.inputs[k.replace('_', ' ')].default_value = x
    return b


def materials(o, col):
    def paint(color, rough=0.42):
        def make(n, t, tc):
            b = principled(n, t, color, rough, 0.0, Coat_Weight=0.0, Specular_IOR_Level=0.5)
            nz = n('ShaderNodeTexNoise', Scale=2600.0, Detail=2.0); t.links.new(tc.outputs['Object'], nz.inputs['Vector'])
            bp = n('ShaderNodeBump', Strength=0.16, Distance=0.0003); n.link(nz, 0, bp, 'Height'); n.link(bp, 0, b, 'Normal')
            return b.outputs[0]
        return make

    def metal(color, rough, brushed=False):
        def make(n, t, tc):
            b = principled(n, t, color, rough, 1.0)
            if brushed:
                mp = n('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (900, 900, 14); t.links.new(tc.outputs['Object'], mp.inputs[0])
                nz = n('ShaderNodeTexNoise', Scale=1.0, Detail=3.0); t.links.new(mp.outputs[0], nz.inputs['Vector'])
                r = n.ramp(nz, 0, [(0.3, (rough * 0.7,) * 3), (0.7, (rough * 1.35,) * 3)]); t.links.new(r.outputs[0], b.inputs['Roughness'])
            return b.outputs[0]
        return make

    def glass(n, t, tc):
        b = principled(n, t, '#ffffff', 0.02, 0.0, Transmission_Weight=1.0, IOR=1.47)
        return b.outputs[0]

    def mirror(n, t, tc):
        """Silvered glass. RAY is etched into the back: matt where the letters are."""
        img = gobo_image('etch')
        b = principled(n, t, '#f4f5f4', 0.012, 1.0)
        etched = principled(n, t, '#1c1b1a', 0.85, 0.0)
        tx = n('ShaderNodeTexImage'); tx.image = img; tx.extension = 'CLIP'
        at = n('ShaderNodeAttribute'); at.attribute_name = 'etch'
        t.links.new(at.outputs['Vector'], tx.inputs[0])
        ms = n('ShaderNodeMixShader'); t.links.new(tx.outputs['Color'], ms.inputs[0]); t.links.new(b.outputs[0], ms.inputs[1]); t.links.new(etched.outputs[0], ms.inputs[2])
        return ms.outputs[0]

    def cork(n, t, tc):
        b = principled(n, t, '#a97c50', 0.9)
        vo = n('ShaderNodeTexVoronoi', Scale=700.0); t.links.new(tc.outputs['Object'], vo.inputs['Vector'])
        r = n.ramp(vo, 1, [(0.0, lin('#7d5631')[:3]), (0.5, lin('#b98a5a')[:3]), (1.0, lin('#caa06f')[:3])]); t.links.new(r.outputs[0], b.inputs['Base Color'])
        return b.outputs[0]

    def light(n, t, tc):
        """Copper puck, white board, one yellow phosphor square that glows when the lamp is on."""
        cu = principled(n, t, '#c9764a', 0.28, 1.0)
        geo = n('ShaderNodeSeparateXYZ'); t.links.new(tc.outputs['Object'], geo.inputs[0])
        white = principled(n, t, '#e9e7e0', 0.5)
        em = n('ShaderNodeEmission'); em.inputs[0].default_value = (1.0, 0.72, 0.36, 1); em.name = 'glow'; em.inputs[1].default_value = 0
        ph = principled(n, t, '#f0b429', 0.6)
        add = n('ShaderNodeAddShader'); t.links.new(ph.outputs[0], add.inputs[0]); t.links.new(em.outputs[0], add.inputs[1])
        a = n('ShaderNodeMath', operation='GREATER_THAN'); t.links.new(geo.outputs[2], a.inputs[0]); a.inputs[1].default_value = Z0 + 0.0105 + 0.0054
        b2 = n('ShaderNodeMath', operation='GREATER_THAN'); t.links.new(geo.outputs[2], b2.inputs[0]); b2.inputs[1].default_value = Z0 + 0.0105 + 0.0062
        m1 = n('ShaderNodeMixShader'); t.links.new(a.outputs[0], m1.inputs[0]); t.links.new(cu.outputs[0], m1.inputs[1]); t.links.new(white.outputs[0], m1.inputs[2])
        m2 = n('ShaderNodeMixShader'); t.links.new(b2.outputs[0], m2.inputs[0]); t.links.new(m1.outputs[0], m2.inputs[1]); t.links.new(add.outputs[0], m2.inputs[2])
        return m2.outputs[0]

    def base(n, t, tc):
        """Painted all over, matt black inside the well so the lens never glares."""
        b = principled(n, t, col['base'], col.get('base_rough', 0.42), 0.0)
        nz = n('ShaderNodeTexNoise', Scale=2600.0, Detail=2.0); t.links.new(tc.outputs['Object'], nz.inputs['Vector'])
        bp = n('ShaderNodeBump', Strength=0.16, Distance=0.0003); n.link(nz, 0, bp, 'Height'); n.link(bp, 0, b, 'Normal')
        k = principled(n, t, '#0b0a09', 0.75, 0.0, Specular_IOR_Level=0.2)
        geo = n('ShaderNodeSeparateXYZ'); t.links.new(tc.outputs['Object'], geo.inputs[0])
        cb = n('ShaderNodeCombineXYZ'); t.links.new(geo.outputs[0], cb.inputs[0]); t.links.new(geo.outputs[1], cb.inputs[1])
        ln = n('ShaderNodeVectorMath', operation='LENGTH'); t.links.new(cb.outputs[0], ln.inputs[0])
        lt = n('ShaderNodeMath', operation='LESS_THAN'); t.links.new(ln.outputs['Value'], lt.inputs[0]); lt.inputs[1].default_value = L['well_r'] + 0.0003
        m1 = n('ShaderNodeMixShader'); t.links.new(lt.outputs[0], m1.inputs[0]); t.links.new(b.outputs[0], m1.inputs[1]); t.links.new(k.outputs[0], m1.inputs[2])
        return m1.outputs[0]

    def cells(n, t, tc):
        b = principled(n, t, '#2f6f63', 0.32, 0.0)
        return b.outputs[0]

    mk = dict(shade=paint(col['shade'], col.get('shade_rough', 0.42)), mirror=mirror, ring=metal('#c79a4b', 0.22), ball=metal('#d9dad8', 0.10),
              stem=metal(col.get('stem', '#d4d5d2'), 0.36), lens=glass, light=light, battery=cells, base=base, foot=cork)
    for k, ob in o.items():
        ob.data.materials.clear()
        ob.data.materials.append(two_state('m_' + k, k, mk[k]))


# ------------------------------------------------------------------ RAY, cut into the light
WORD = [('R', 0, 'M0 0H51A30 30 0 0 1 64 57L79.900 85.400L72 100H47L36 78V100H0Z'), ('A', 79, 'M54 0L108 100H0Z'), ('Y', 141, 'M0 0H38L50 25L62 0H100L69 60V100H54Z')]
WORD_W = 241.0


def glyph_poly(d):
    """Outline to points, y down."""
    import re
    tok = re.findall(r'[MLHVAZ]|-?\d*\.?\d+', d)
    i, x, y, cmd, pts = 0, 0.0, 0.0, '', []
    while i < len(tok):
        if tok[i].isalpha():
            cmd = tok[i]; i += 1
        if cmd == 'Z':
            continue
        if cmd in 'ML':
            x, y = float(tok[i]), float(tok[i + 1]); i += 2; pts.append((x, y))
        elif cmd == 'H':
            x = float(tok[i]); i += 1; pts.append((x, y))
        elif cmd == 'V':
            y = float(tok[i]); i += 1; pts.append((x, y))
        elif cmd == 'A':
            r = float(tok[i]); la, sw = int(tok[i + 3]), int(tok[i + 4]); nx, ny = float(tok[i + 5]), float(tok[i + 6]); i += 7
            dx, dy = (x - nx) / 2, (y - ny) / 2; q = math.hypot(dx, dy); r = max(r, q)
            k = (-1 if la == sw else 1) * math.sqrt(max(0, r * r - q * q)) / q
            cx, cy = (x + nx) / 2 + k * dy, (y + ny) / 2 - k * dx
            a0 = math.atan2(y - cy, x - cx); a1 = math.atan2(ny - cy, nx - cx); da = a1 - a0
            if sw and da < 0: da += 2 * math.pi
            if not sw and da > 0: da -= 2 * math.pi
            for s in range(1, 25):
                pts.append((cx + r * math.cos(a0 + da * s / 24), cy + r * math.sin(a0 + da * s / 24)))
            x, y = nx, ny
    return np.array(pts)


def inside(poly, X, Y):
    r = np.zeros(X.shape, bool)
    n = len(poly)
    for i in range(n):
        x1, y1 = poly[i]; x2, y2 = poly[(i + 1) % n]
        if y1 == y2:
            continue
        cnd = ((y1 > Y) != (y2 > Y)) & (X < (x2 - x1) * (Y - y1) / (y2 - y1) + x1)
        r ^= cnd
    return r


# the word lies on the table: middle, width along x, height along y (stretched so it reads from the reader's chair)
WORD_AT = dict(x=LAND.x + 0.012, y=-0.002, w=0.252, h=0.150)


def word_mask(X, Y):
    """1 where the letters are, in table coordinates."""
    u = (X - WORD_AT['x']) / WORD_AT['w'] * WORD_W + WORD_W / 2
    v = 50 - (Y - WORD_AT['y']) / WORD_AT['h'] * 100
    m = np.zeros(X.shape, bool)
    for ch, x0, d in WORD:
        m |= inside(glyph_poly(d), u - x0, v)
    return m


def blur(a, r):
    """Three box blurs each way: near enough a gaussian."""
    for _ in range(3):
        for ax in (0, 1):
            p = np.pad(a, [(r + 1, r) if k == ax else (0, 0) for k in (0, 1)], mode='edge')
            cs = np.cumsum(p, axis=ax)
            a = (np.take(cs, range(2 * r + 1, cs.shape[ax]), ax) - np.take(cs, range(0, cs.shape[ax] - 2 * r - 1), ax)) / (2 * r + 1)
    return a


_img = {}


def gobo_image(kind, n=1024):
    """'beam': what the mirrored light shows, by direction (x/z, y/z in the light's own frame).
    'etch': the letters on the mirror itself, in mirror coordinates (-R..R, -R..R)."""
    if kind in _img:
        return _img[kind]
    if kind == 'beam':
        q = VQ
        g = (np.arange(n) + .5) / n * 2 - 1
        U, V = np.meshgrid(g * GOB, g * GOB)
        R3 = np.array(q.to_matrix())
        d = np.stack([U, V, -np.ones_like(U)], -1) @ R3.T
        t = -VIRT.z / d[..., 2]
        X, Y = VIRT.x + d[..., 0] * t, VIRT.y + d[..., 1] * t
        w = blur(word_mask(X, Y).astype(np.float64), 3)
        rr = np.sqrt(U * U + V * V) / BEAM
        edge = 1 - np.clip((rr - 0.94) / 0.085, 0, 1); edge = edge * edge * (3 - 2 * edge)
        prof = edge * (1.0 - 0.34 * np.clip(rr, 0, 1) ** 2.2)
        a = prof * (1 - 0.965 * w)
    else:
        R = L['mirror_r']
        g = (np.arange(n) + .5) / n * 2 - 1
        S, T = np.meshgrid(g * R, g * R)
        c0 = np.array(HEAD) - np.array(NUP) * (L['shade_t'] / 2 - L['mirror_in'])
        P = c0 + S[..., None] * np.array(ALONG) + T[..., None] * np.array((0, 1, 0))
        d = P - np.array(VIRT)
        t = -VIRT.z / d[..., 2]
        a = blur(word_mask(VIRT.x + d[..., 0] * t, VIRT.y + d[..., 1] * t).astype(np.float64), 1)
    im = bpy.data.images.new('gobo_' + kind, n, n, alpha=False, float_buffer=True, is_data=True)
    px = np.ones((n, n, 4), np.float32); px[..., :3] = a[..., None]
    im.pixels.foreach_set(px.ravel()); im.update(); im.pack()
    _img[kind] = im
    return im


VQ = DIR.to_track_quat('-Z', 'Y')
GOB = BEAM * 1.16


# ------------------------------------------------------------------ set and light
PAGE = '#ecebe6'


def neutral_inv(rgb):
    """Scene light that the Khronos PBR Neutral view turns into this display colour."""
    pk = max(rgb)
    if pk > 0.76:
        np_ = 0.24 ** 2 / (1 - pk) + 0.52
        k = np_ / pk
        rgb = [v * k for v in rgb]                    # good enough for a near grey
    mn = min(rgb)
    off = 0.04 if mn >= 0.04 else math.sqrt(mn / 6.25) - mn
    return tuple(v + off for v in rgb)


FAR_DAY = neutral_inv(lin(PAGE)[:3])
FAR_DARK = neutral_inv(lin('#120e0b')[:3])


def studio(o):
    s = bpy.context.scene
    # the floor carries on for ever; far away it is exactly the page's colour
    fl = c.new_obj('floor', [(-30, -30, 0), (30, -30, 0), (30, 30, 0), (-30, 30, 0)], [(0, 1, 2, 3)])
    m = bpy.data.materials.new('floor'); fl.data.materials.append(m)
    ft = m.node_tree; ft.nodes.clear(); fn = c.N(ft)
    fo = ft.nodes.new('ShaderNodeOutputMaterial')
    fd = principled(fn, ft, A.get('floor', '#dcdbd6'), 0.55, 0.0, Specular_IOR_Level=0.30)
    fe = fn('ShaderNodeEmission'); fe.name = 'far'
    fc = fn('ShaderNodeTexCoord'); fv = fn('ShaderNodeVectorMath', operation='DISTANCE'); ft.links.new(fc.outputs['Object'], fv.inputs[0]); fv.inputs[1].default_value = (0.12, 0, 0)
    fr = fn.ramp(fv, 'Value', [(0.0, (0, 0, 0)), (1.0, (1, 1, 1))], 'EASE')
    fm = fn('ShaderNodeMapRange'); ft.links.new(fv.outputs['Value'], fm.inputs[0]); fm.inputs[1].default_value = 0.55; fm.inputs[2].default_value = 1.9
    ft.links.new(fm.outputs[0], fr.inputs[0])
    fx = fn('ShaderNodeMixShader'); ft.links.new(fr.outputs[0], fx.inputs[0]); ft.links.new(fd.outputs[0], fx.inputs[1]); ft.links.new(fe.outputs[0], fx.inputs[2]); ft.links.new(fx.outputs[0], fo.inputs[0])
    w = s.world
    t = w.node_tree
    t.nodes.clear()
    n = c.N(t)
    out = t.nodes.new('ShaderNodeOutputWorld')
    lp = n('ShaderNodeLightPath')
    tc = n('ShaderNodeTexCoord')
    sep = n('ShaderNodeSeparateXYZ'); t.links.new(tc.outputs['Generated'], sep.inputs[0])
    # what polished things see: a pale room, darker at the horizon, brighter above
    r = n.ramp(sep, 2, [(0.0, (0.40, 0.39, 0.375)), (0.44, (0.36, 0.355, 0.345)), (0.52, (0.30, 0.297, 0.29)), (0.62, (0.50, 0.495, 0.48)), (1.0, (0.95, 0.945, 0.93))])
    mr = n('ShaderNodeMapRange'); t.links.new(sep.outputs[2], mr.inputs[0]); mr.inputs[1].default_value = -1; mr.inputs[2].default_value = 1
    t.links.new(mr.outputs[0], r.inputs[0])
    amb = n('ShaderNodeRGB'); amb.outputs[0].default_value = (0.96, 0.975, 1.0, 1)
    mx = n('ShaderNodeMix', data_type='RGBA'); t.links.new(lp.outputs['Is Glossy Ray'], mx.inputs[0]); t.links.new(amb.outputs[0], mx.inputs[6]); t.links.new(r.outputs[0], mx.inputs[7])
    bg = n('ShaderNodeBackground'); t.links.new(mx.outputs[2], bg.inputs[0])
    far = n('ShaderNodeBackground'); far.name = 'far'
    sw = n('ShaderNodeMixShader'); t.links.new(lp.outputs['Is Camera Ray'], sw.inputs[0]); t.links.new(bg.outputs[0], sw.inputs[1]); t.links.new(far.outputs[0], sw.inputs[2])
    t.links.new(sw.outputs[0], out.inputs[0])
    lights = dict(
        key=c.area('key', KEYAT, (0.03, -0.05, 0.10), KEYS_, 1, KEYC, size_y=KEYS_),
        fill=c.area('fill', (1.4, -1.6, 0.8), (0, 0, 0.25), 1.2, 1, (0.92, 0.96, 1.0), size_y=0.9),
        rim=c.area('rim', (0.9, 1.25, 1.0), (0, 0, 0.28), 0.25, 1, (1.0, 1.0, 1.0), size_y=1.4),
    )
    PS = float(A.get('papers', 4.2)); lights['paper'] = c.area('paper', (0.1, -0.1, 2.4), (0.1, 0, 0), PS, 1, KEYC, size_y=PS)
    only = bpy.data.collections.new('only floor'); only.objects.link(fl)
    lights['paper'].light_linking.receiver_collection = only
    lampcol = bpy.data.collections.new('only lamp')
    for ob in o.values():
        lampcol.objects.link(ob)
    lights['edge'] = c.area('edge', (-0.75, 1.05, 0.95), (0.0, 0, 0.26), 0.16, 1, (0.80, 0.90, 1.0), size_y=1.1)
    lights['edge2'] = c.area('edge2', (0.55, -1.25, 1.25), (0.0, 0, 0.20), 0.8, 1, (1.0, 0.86, 0.70), size_y=0.8)
    lights['edge'].light_linking.receiver_collection = lampcol
    lights['edge2'].light_linking.receiver_collection = lampcol
    # a dark card on the reader's side that only polished things can see, so chrome has something to draw with
    card = c.new_obj('card', [(-1.5, 0.10, 0.001), (0.25, 0.10, 0.001), (0.25, 1.9, 0.001), (-1.5, 1.9, 0.001)], [(0, 1, 2, 3)])
    cm = bpy.data.materials.new('card'); card.data.materials.append(cm); ct = cm.node_tree; ct.nodes.clear(); cn = c.N(ct)
    co = ct.nodes.new('ShaderNodeOutputMaterial'); ce = cn('ShaderNodeEmission'); ce.inputs[1].default_value = 1
    cc = cn('ShaderNodeTexCoord'); cs = cn('ShaderNodeSeparateXYZ'); ct.links.new(cc.outputs['Generated'], cs.inputs[0])
    cr = cn.ramp(cs, 1, [(0.0, (0.80, 0.795, 0.775)), (0.42, (0.25, 0.255, 0.265)), (0.75, (0.40, 0.40, 0.405)), (1.0, (0.80, 0.795, 0.775))], 'EASE')
    ct.links.new(cr.outputs[0], ce.inputs[0]); ce.name = 'cardlight'
    cg = cn('ShaderNodeNewGeometry'); cb0 = cn('ShaderNodeBsdfTransparent'); cx = cn('ShaderNodeMixShader')      # the floor under it must not see it
    ct.links.new(cg.outputs['Backfacing'], cx.inputs[0]); ct.links.new(ce.outputs[0], cx.inputs[1]); ct.links.new(cb0.outputs[0], cx.inputs[2]); ct.links.new(cx.outputs[0], co.inputs[0])
    card.visible_camera = card.visible_diffuse = card.visible_shadow = card.visible_transmission = False
    # the lamp's own light: one spot from the lens up to the mirror, one from the lens's mirror image down to the table
    up = bpy.data.lights.new('up', 'SPOT'); up.spot_size = 2 * math.atan(BEAM) * 1.05; up.spot_blend = 0.18; up.shadow_soft_size = 0.004; up.color = WARM
    uo = bpy.data.objects.new('up', up); uo.location = LED + Vector((0, 0, 0.0065)); uo.rotation_euler = (math.pi, 0, 0); c.link(uo)
    dn = bpy.data.lights.new('down', 'SPOT'); dn.spot_size = 2 * math.atan(GOB) * 1.02; dn.spot_blend = 0.0; dn.shadow_soft_size = 0.0025; dn.color = WARM
    do = bpy.data.objects.new('down', dn); do.location = VIRT; do.rotation_mode = 'QUATERNION'; do.rotation_quaternion = VQ; c.link(do)
    dn.use_nodes = True
    lt = dn.node_tree; ln = c.N(lt)
    em = next(x for x in lt.nodes if x.type == 'EMISSION')
    ltc = ln('ShaderNodeTexCoord'); ls = ln('ShaderNodeSeparateXYZ'); lt.links.new(ltc.outputs['Normal'], ls.inputs[0])
    dx = ln('ShaderNodeMath', operation='DIVIDE'); lt.links.new(ls.outputs[0], dx.inputs[0]); lt.links.new(ls.outputs[2], dx.inputs[1])
    dy = ln('ShaderNodeMath', operation='DIVIDE'); lt.links.new(ls.outputs[1], dy.inputs[0]); lt.links.new(ls.outputs[2], dy.inputs[1])
    # the light looks down -Z, so x/z and y/z come out negated
    ux = ln('ShaderNodeMath', operation='MULTIPLY_ADD'); lt.links.new(dx.outputs[0], ux.inputs[0]); ux.inputs[1].default_value = GX * 0.5 / GOB; ux.inputs[2].default_value = 0.5
    uy = ln('ShaderNodeMath', operation='MULTIPLY_ADD'); lt.links.new(dy.outputs[0], uy.inputs[0]); uy.inputs[1].default_value = GX * 0.5 / GOB; uy.inputs[2].default_value = 0.5
    cb = ln('ShaderNodeCombineXYZ'); lt.links.new(ux.outputs[0], cb.inputs[0]); lt.links.new(uy.outputs[0], cb.inputs[1])
    tx = ln('ShaderNodeTexImage'); tx.image = gobo_image('beam'); tx.extension = 'CLIP'; lt.links.new(cb.outputs[0], tx.inputs[0])
    lt.links.new(tx.outputs['Color'], em.inputs['Strength'])
    # the head must not block its own reflection
    col = bpy.data.collections.new('blockers')
    for k in ('shade', 'mirror', 'ring', 'ball'):
        col.objects.link(o[k])
    do.light_linking.blocker_collection = col
    for co in col.collection_objects:
        co.light_linking.link_state = 'EXCLUDE'
    # a little haze, only where the beam runs: under the mirror
    hz = haze()
    return dict(floor=fl, bg=bg, amb=amb, far=(far, fe), up=up, down=dn, haze=hz, **lights)


GX = -1.0
KEYAT = tuple(float(v.replace('m', '-')) for v in A.get('keyat', 'm0.85,m0.25,1.75').split(','))
KEYS_ = float(A.get('keysize', 0.28))
KEYC = (1.0, 0.985, 0.965)
WARM = (1.0, 0.61, 0.275)


def haze():
    """A box of thin air with its lid cut along the mirror."""
    x0, x1, y = -0.30, 0.95, 0.34
    def lid(x):
        return MIR.z + (x - MIR.x) * math.tan(TILT) - 0.0012
    v = [(x0, -y, 0.0006), (x1, -y, 0.0006), (x1, y, 0.0006), (x0, y, 0.0006), (x0, -y, lid(x0)), (x1, -y, lid(x1)), (x1, y, lid(x1)), (x0, y, lid(x0))]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    ob = c.new_obj('haze', v, f)
    m = bpy.data.materials.new('haze')
    t = m.node_tree; t.nodes.clear()
    n = c.N(t)
    out = t.nodes.new('ShaderNodeOutputMaterial')
    vs = n('ShaderNodeVolumeScatter', Density=0.0, Anisotropy=0.35)
    vs.inputs['Color'].default_value = (1.0, 0.86, 0.80, 1)
    t.links.new(vs.outputs[0], out.inputs['Volume'])
    ob.data.materials.append(m)
    ob['node'] = vs.name
    ob.visible_shadow = False
    return ob


COLORS = dict(shade='#d9402a', base='#d9402a', stem='#c9cac8')


def pose(o, st, p, clay=False):
    for i, (k, dz, *_r) in enumerate(PARTS):
        o[k].location.z = (BALL.z if k == 'ball' else 0) + dz * explode(p, i)
        for nd in FIN[k]:
            nd.outputs[0].default_value = -0.05 if clay else arrive(p, i) * 1.1 - 0.05
    d, on = dark(p), lamp_on(p)
    day = 1 - d
    def two(e1, c1, e2, c2):                          # day light fading out, night light fading in: one lamp, right sum and colour
        e = e1 * day + e2 * d
        return e, tuple((e1 * day * a + e2 * d * b) / max(e, 1e-9) for a, b in zip(c1, c2))
    ae, ac = two(float(A.get('amb', 0.45)), (0.96, 0.975, 1.0), float(A.get('ambd', 0.020)), (1.0, 0.90, 0.80))
    ke, kc = two(float(A.get('key', 33)), KEYC, 0.35, (1.0, 0.88, 0.76))
    re_, rc = two(5.0, (1, 1, 1), 1.5, (1.0, 0.90, 0.80))
    st['amb'].outputs[0].default_value = ac + (1,); st['key'].data.color = kc; st['rim'].data.color = rc
    st['bg'].inputs[1].default_value = ae
    st['key'].data.energy = ke
    st['fill'].data.energy = 1.5 * day + 0.10 * d
    st['paper'].data.energy = float(A.get('paper', 21)) * day
    bpy.data.materials['card'].node_tree.nodes['cardlight'].inputs[1].default_value = day
    bpy.data.objects['card'].hide_render = d > 0.96
    st['rim'].data.energy = re_
    st['edge'].data.energy = float(A.get('edge', 5.0)) * d
    st['edge2'].data.energy = float(A.get('edge2', 1.6)) * d
    for nd in st['far']:
        nd.inputs[0].default_value = tuple(a * day + b * d for a, b in zip(FAR_DAY, FAR_DARK)) + (1,)
        nd.inputs[1].default_value = 1
    st['up'].energy = 16.0 * on
    st['down'].energy = float(A.get('pool', 92)) * on
    vs = st['haze'].data.materials[0].node_tree.nodes[st['haze']['node']]
    vs.inputs['Density'].default_value = float(A.get('haze', 0.19)) * on
    st['haze'].hide_render = on <= 0.001
    for m in bpy.data.materials:
        if m.name == 'm_light':
            m.node_tree.nodes['glow'].inputs[1].default_value = 160 * on


# ------------------------------------------------------------------ the film and what the page needs to know
FILM = [(2.05, 3.0, 22), (3.0, 4.0, 36), (4.0, 5.0, 48), (5.0, 6.0, 40)]


def film_stages():
    ps = [FILM[0][0]]
    for a, b, n in FILM:
        ps += [a + (b - a) * (i + 1) / n for i in range(n)]
    return ps


def weights(o):
    rho = dict(shade=2700, mirror=2500, ring=8500, ball=7850, stem=7850 * 0.36, lens=2230, light=8960, foot=240)
    w = {}
    for k, d in rho.items():
        bm = c.bmesh.new(); bm.from_mesh(o[k].data); c.bmesh.ops.triangulate(bm, faces=bm.faces)
        w[k] = abs(bm.calc_volume(signed=True)) * d * 1000; bm.free()
    bm = c.bmesh.new(); bm.from_mesh(o['base'].data); v = abs(bm.calc_volume(signed=True)); bm.free()
    pocket = math.pi * (0.0735 ** 2 - L['well_in'] ** 2) * 0.0195
    w['base'] = (v - pocket) * 2700 * 1000
    w['battery'] = 4 * 47.0
    return w


def data(o):
    w = weights(o)
    log('grams', {k: round(v, 1) for k, v in w.items()}, 'total', round(sum(w.values())))
    r = lambda v: [r(x) for x in v] if isinstance(v, (list, tuple)) or type(v).__name__ in ('Vector',) else (round(float(v), 6) if not isinstance(v, int) else v)
    d = dict(dims={k: v for k, v in L.items()}, head=r(list(HEAD)), ball=r(list(BALL)), led=r(list(LED)), virt=r(list(VIRT)), spot=r(list(SPOT)), land=r(list(LAND)), mir=r(list(MIR)),
             beam=BEAM, word=dict(x=r(WORD_AT['x']), y=WORD_AT['y'], w=WORD_AT['w'], h=WORD_AT['h']), fov=FOV,
             keys={k: [[a[0], a[1], a[2], a[3], *a[4]] for a in v] for k, v in KEYS.items()},
             parts=[dict(id=a, dz=b, out=q, arrive=e, grams=round(w[a], 1)) for a, b, q, e in PARTS],
             shapes={k: {x: r(y) for x, y in v.items()} for k, v in SHAPES.items()}, film=[round(x, 5) for x in film_stages()],
             check=[[round(x, 5) for x in (*path('land', p)[0], *path('land', p)[1])] for p in (1.37, 3.6, 5.8)])
    json.dump(d, open(os.path.join(c.OUT, 'raytrace-data.json'), 'w'))
    log('data written')


if __name__ == '__main__':
    kind = A.get('kind', 'land')
    size = tuple(int(x) for x in A.get('size', '1200x750').split('x'))
    c.reset()
    lamp = build()
    col = dict(COLORS)
    for k in ('shade', 'base', 'stem'):
        if A.get(k):
            col[k] = A[k]
    materials(lamp, col)
    st = studio(lamp)
    s = c.cycles(int(A.get('samples', 48)), size, bounces=8, clamp=6.0, noise=float(A.get('noise', 0.02)))
    s.view_settings.view_transform = A.get('view', 'Khronos PBR Neutral')
    s.view_settings.exposure = float(A.get('exp', 0))
    s.world.cycles.sampling_method = 'NONE'          # the room looks different to polished things: next-event sampling would mix the two
    s.cycles.denoiser = 'OPENIMAGEDENOISE'
    s.cycles.denoising_prefilter = 'ACCURATE'
    s.cycles.denoising_quality = 'HIGH'
    s.cycles.denoising_use_gpu = True
    s.cycles.adaptive_min_samples = 24
    cam = c.camera()
    if 'crop' in A:
        x0, y0, x1, y1 = [float(v) for v in A['crop'].split(',')]
        s.render.use_border = s.render.use_crop_to_border = True
        s.render.border_min_x, s.render.border_max_x, s.render.border_min_y, s.render.border_max_y = x0, x1, 1 - y1, 1 - y0
    log('mirror', [round(x, 4) for x in SPOT], 'virtual light', [round(x, 4) for x in VIRT], 'lands', [round(x, 4) for x in LAND])
    if 'still' in A:
        for p in [float(x) for x in str(A['still']).split(',')]:
            pos, tgt = path(kind, p)
            c.place_cam(cam, pos, tgt, FOV)
            pose(lamp, st, p, clay='clay' in A)
            c.render(os.path.join(c.OUT, f"rt-{kind}-{p:.2f}{A.get('tag', '')}.jpg"), 'JPEG', 92)
    if 'data' in A:
        data(lamp)
    if 'film' in A:
        d = os.path.join(c.OUT, 'raytrace', kind + A.get('tag', ''))
        os.makedirs(d, exist_ok=True)
        ps = film_stages()
        a, b = int(A.get('from', 0)), int(A.get('to', len(ps)))
        import time as tm
        t0 = tm.time()
        for i in range(a, min(b, len(ps)), int(A.get('step', 1))):
            f = os.path.join(d, f'{i:03d}.png')
            if os.path.exists(f) and 'force' not in A:
                continue
            pos, tgt = path(kind, ps[i]); c.place_cam(cam, pos, tgt, FOV); pose(lamp, st, ps[i])
            s.render.filepath = f
            s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGB'; s.render.image_settings.compression = 15
            bpy.ops.render.render(write_still=True)
            if i % 20 == 0:
                log('frame', i, 'of', len(ps), f'{(tm.time() - t0) / (i - a + 1):.1f} s each')
    if 'stills' in A:
        d = os.path.join(c.OUT, 'raytrace', kind + '-hi')
        os.makedirs(d, exist_ok=True)
        for p in [float(x) for x in A['stills'].split(',')]:
            pos, tgt = path(kind, p); c.place_cam(cam, pos, tgt, FOV); pose(lamp, st, p)
            c.render(os.path.join(d, f'{p:g}.png'))
