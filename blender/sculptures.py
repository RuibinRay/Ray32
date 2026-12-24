"""
Thirty-two plaster sculptures, one for every room of the gallery. All of them are built here, from code.

  node tools/blend.mjs blender/sculptures.py -- sheet [ids]     every model on one picture, to judge the shapes
  node tools/blend.mjs blender/sculptures.py -- bake  [ids]     light them inside the gallery and write blender/out/sculpt/*.npz

z is up, the front looks towards -y, one unit is a metre. Every model ends up standing on z = 0.
"""
import bpy, bmesh, sys, os, math, random, time
import numpy as np
from mathutils import Vector, Matrix, Euler, noise

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['sheet']
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, 'out'); os.makedirs(os.path.join(OUT, 'sculpt'), exist_ok=True)
TAU = math.tau; rad = math.radians
def say(*a): print('RAY', *a, flush=True)


# ------------------------------------------------------------------------------------------------------------ a small kit
def link(me, name='o'):
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o
def of(bm):
    me = bpy.data.meshes.new('m'); bm.to_mesh(me); bm.free(); return link(me)
def put(o, loc=(0, 0, 0), rot=(0, 0, 0), sc=(1, 1, 1)):
    if isinstance(sc, (int, float)): sc = (sc,) * 3
    o.data.transform(Matrix.LocRotScale(Vector(loc), Euler([rad(a) for a in rot]), Vector(sc))); o.data.update(); return o
def drop(o): me = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(me)

def sph(r, loc=(0, 0, 0), sc=(1, 1, 1), rot=(0, 0, 0), n=4):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=n, radius=r); o = of(bm)
    o.data.transform(Matrix.Diagonal((*((sc,) * 3 if isinstance(sc, (int, float)) else sc), 1))); return put(o, loc, rot)
def cyl(r, h, loc=(0, 0, 0), rot=(0, 0, 0), r2=None, seg=48, bev=0.0):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h)
    if bev: bmesh.ops.bevel(bm, geom=[e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-5], offset=bev, segments=3, profile=.5, affect='EDGES')
    return put(of(bm), loc, rot)
def box(x, y, z, loc=(0, 0, 0), rot=(0, 0, 0), bev=0.0, seg=3):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bmesh.ops.scale(bm, vec=(x, y, z), verts=bm.verts)
    if bev: bmesh.ops.bevel(bm, geom=bm.edges[:], offset=bev, segments=seg, profile=.5, affect='EDGES')
    return put(of(bm), loc, rot)
def grid(fn, nu, nv, wu=False, wv=False):
    """A surface from fn(u, v), u and v in 0..1. wu / wv: that direction closes on itself."""
    V = [fn(i / nu, j / nv) for j in range(nv + (0 if wv else 1)) for i in range(nu + (0 if wu else 1))]
    mu, mv = nu + (0 if wu else 1), nv + (0 if wv else 1); F = []
    for j in range(nv):
        for i in range(nu): F.append((j * mu + i, j * mu + (i + 1) % mu, ((j + 1) % mv) * mu + (i + 1) % mu, ((j + 1) % mv) * mu + i))
    me = bpy.data.meshes.new('g'); me.from_pydata([tuple(p) for p in V], [], F); me.validate(); me.update(); return link(me)
def lathe(prof, loc=(0, 0, 0), rot=(0, 0, 0), sc=(1, 1, 1), seg=72):
    n = len(prof) - 1
    def f(u, v):
        r, z = prof[min(n, round(v * n))]; a = u * TAU; return (max(r, 1e-4) * math.cos(a), max(r, 1e-4) * math.sin(a), z)
    return put(grid(f, seg, n, wu=True), loc, rot, sc)
def tor(R, r, loc=(0, 0, 0), rot=(0, 0, 0), sc=(1, 1, 1), nu=72, nv=16):
    return put(grid(lambda u, v: ((R + r * math.cos(v * TAU)) * math.cos(u * TAU), (R + r * math.cos(v * TAU)) * math.sin(u * TAU), r * math.sin(v * TAU)), nu, nv, True, True), loc, rot, sc)
def curve(pts, n):
    """Catmull-Rom through the points, n samples."""
    P = [Vector(p) for p in pts]; P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]; m = len(P) - 3; out = []
    for k in range(n):
        t = k / (n - 1) * m; i = min(int(t), m - 1); t -= i; a, b, c, d = P[i:i + 4]
        out.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return out
def sweep(pts, r, seg=10, flat=None, up=None):
    """A tube along the points. r: number or f(0..1). flat=(w, t): a ribbon with that section instead."""
    n = len(pts); T = [(pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized() for i in range(n)]
    N = Vector(up) if up else (Vector((0, 0, 1)) if abs(T[0].z) < .9 else Vector((1, 0, 0))); V, F = [], []
    sec = [(math.cos(k / seg * TAU), math.sin(k / seg * TAU)) for k in range(seg)] if not flat else None
    for i, p in enumerate(pts):
        base = Vector(up) if up else N; N = (base - T[i] * base.dot(T[i])).normalized(); B = T[i].cross(N); s = r(i / (n - 1)) if callable(r) else r
        q = [(a * s, b * s) for a, b in sec] if sec else [(a * flat[1] / 2, b * flat[0] / 2 * s) for a, b in ((1, 1), (-1, 1), (-1, -1), (1, -1))]
        V += [tuple(p + N * a + B * b) for a, b in q]
    m = len(V) // n
    for i in range(n - 1):
        for k in range(m): F.append((i * m + k, i * m + (k + 1) % m, (i + 1) * m + (k + 1) % m, (i + 1) * m + k))
    F += [tuple(range(m))[::-1], tuple((n - 1) * m + k for k in range(m))]
    me = bpy.data.meshes.new('t'); me.from_pydata(V, [], F); me.update(); return link(me)
def rod(a, b, r, seg=12):
    a, b = Vector(a), Vector(b); return sweep([a, a.lerp(b, .33), a.lerp(b, .66), b], r, seg)
def cap(a, b, r, r2=None):
    """A limb: tapered, with round ends."""
    a, b = Vector(a), Vector(b); r2 = r if r2 is None else r2
    return join([sweep([a.lerp(b, t / 8) for t in range(9)], lambda t: r + (r2 - r) * t, 20), sph(r, a, n=3), sph(r2, b, n=3)])

def join(objs):
    bm = bmesh.new()
    for o in objs: bm.from_mesh(o.data)
    for o in list(objs): drop(o)
    return of(bm)
def mod(o, kind, **kw):
    m = o.modifiers.new('m', kind)
    for k, v in kw.items(): setattr(m, k, v)
    bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    o.modifiers.clear(); old = o.data; o.data = me; bpy.data.meshes.remove(old); return o
def solid(o, t, offset=0.0): return mod(o, 'SOLIDIFY', thickness=t, offset=offset)
def minus(a, b): a = mod(a, 'BOOLEAN', operation='DIFFERENCE', object=b, solver='EXACT'); drop(b); return a
def both(a, b): a = mod(a, 'BOOLEAN', operation='INTERSECT', object=b, solver='EXACT'); drop(b); return a
def fuse(objs, vox=.012, smooth=2):
    """Melt the parts into one skin, the way a cast has no seams."""
    o = join(objs) if isinstance(objs, (list, tuple)) else objs; o = mod(o, 'REMESH', mode='VOXEL', voxel_size=vox)
    return mod(o, 'SMOOTH', factor=.5, iterations=smooth) if smooth else o
def tris(o): o.data.calc_loop_triangles(); return len(o.data.loop_triangles)
def thin(o, n):
    t = tris(o); return mod(o, 'DECIMATE', ratio=n / t) if t > n else o
def floor_cut(o, z=0.0):
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, z), plane_no=(0, 0, 1), clear_inner=True); drop(o); return of(bm)
def fine(o, e):
    """Split long edges: the light is stored in the corners, so big flat faces need some."""
    bm = bmesh.new(); bm.from_mesh(o.data)
    for _ in range(5):
        L = [q for q in bm.edges if q.calc_length() > e]
        if not L: break
        bmesh.ops.subdivide_edges(bm, edges=L, cuts=1, use_grid_fill=True); bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    drop(o); return of(bm)
def fit(o, h, r=.5):
    P = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', P); P = P.reshape(-1, 3); lo, hi = P.min(0), P.max(0)
    c = (lo + hi) / 2; k = min(h / (hi[2] - lo[2]), r / max(1e-6, np.hypot(P[:, 0] - c[0], P[:, 1] - c[1]).max()))
    o.data.transform(Matrix.Scale(k, 4) @ Matrix.Translation((-c[0], -c[1], -lo[2]))); o.data.update(); return o


# ------------------------------------------------------------------------------------------------------------- the models
def m_xray():                                                                                     # a ninja, eyes only
    hood = minus(sph(1, (0, 0, 1.0), (.40, .44, .47), n=5), box(.66, .5, .185, (0, -.44, 1.03), bev=.085))
    face = sph(1, (0, .025, 1.0), (.372, .40, .44), n=5); eyes = []
    for s in (-1, 1):
        eyes += [sph(.075, (s * .145, -.335, 1.03), (1.35, .5, .62), (0, 0, s * 14)), sph(.03, (s * .14, -.383, 1.032), (1, .5, 1)), sweep(curve([(s * .04, -.40, 1.075), (s * .15, -.395, 1.115), (s * .26, -.33, 1.10)], 12), lambda t: .024 - .012 * t, 10)]
    band = grid(lambda u, v: (lambda a, k: ((.405 + k[0]) * math.cos(a), (.445 + k[0]) * math.sin(a), 1.225 + .035 * math.sin(a) + k[1]))(u * TAU, ((.0, -.05), (.03, -.05), (.03, .05), (.0, .05))[round(v * 4) % 4]), 72, 4, True, True)
    tails = [sweep(curve([(.12, .42, 1.25), (.34, .52, 1.30), (.55, .50, 1.18), (.80, .56, 1.22)], 24), lambda t: 1 + .7 * t, flat=(.10, .022), up=(0, 1, .1)), sweep(curve([(.12, .42, 1.22), (.34, .50, 1.10), (.52, .55, .98), (.74, .50, .94)], 24), lambda t: 1 + .7 * t, flat=(.10, .022), up=(0, 1, .1)), sph(.075, (.13, .45, 1.24))]
    body = [cyl(.19, .5, (0, .03, .55)), sph(1, (0, .04, .16), (.62, .34, .36)), tor(.235, .10, (0, .0, .50), (6, 0, 0), (1.1, 1.05, .8)), tor(.265, .09, (.01, .01, .40), (-8, 5, 0), (1.15, 1.05, .8)), tor(.33, .06, (0, .03, .30), (0, 0, 0), (1.15, .9, .8))]
    sword = [cyl(.036, .5, (-.40, .34, .95), (18, -26, 0)), cyl(.10, .025, (-.30, .27, .73), (18, -26, 0)), cyl(.042, .03, (-.505, .415, 1.18), (18, -26, 0))]
    return floor_cut(fuse([hood, face, band, *eyes, *tails, *body, *sword], .011, 2)), 1.3

def m_foray():                                                                                    # a paper plane, climbing
    V = [(0, -.78, 0), (-.50, .55, .06), (-.075, .55, .0), (0, .55, -.25), (.075, .55, .0), (.50, .55, .06), (0, -.62, -.035)]
    F = [(0, 1, 2), (0, 2, 3), (0, 3, 4), (0, 4, 5)]; me = bpy.data.meshes.new('p'); me.from_pydata(V, [], F); me.update(); o = link(me)
    o = fine(o, .09); o = solid(o, .014); o = put(o, (0, 0, 1.0), (-20, 46, -66))
    return join([o, rod((.0, .05, .0), (.02, .05, .88), .013), cyl(.13, .03, (0, .05, .015), bev=.008)]), 1.3

def m_rayon():                                                                                    # cloth, dropped on a ball by a cloth simulation
    s = bpy.context.scene; bpy.ops.mesh.primitive_grid_add(x_subdivisions=58, y_subdivisions=58, size=1.75, location=(0, 0, 1.36), rotation=(0, 0, rad(24))); g = bpy.context.object
    ball = sph(.33, (0, 0, .98), n=3); ground = box(1.02, 1.02, .2, (0, 0, -.1)); col = [ball, ground]
    for o in col: o.modifiers.new('c', 'COLLISION'); o.collision.thickness_outer = .012; o.collision.cloth_friction = 18
    c = g.modifiers.new('cloth', 'CLOTH'); k = c.settings; k.quality = 5; k.mass = .25; k.tension_stiffness = k.compression_stiffness = 18; k.shear_stiffness = 6; k.bending_stiffness = .35; k.air_damping = 2
    c.collision_settings.collision_quality = 2; c.collision_settings.distance_min = .012; c.collision_settings.use_self_collision = False; c.point_cache.frame_end = 60
    for f in range(1, 61): s.frame_set(f)
    me = bpy.data.meshes.new_from_object(g.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(g)
    for o in col: o.modifiers.clear(); drop(o)
    s.frame_set(1); o = link(me); o = mod(mod(o, 'SUBSURF', levels=1), 'SMOOTH', factor=.5, iterations=3); return solid(o, .012), 1.25

def m_fray():                                                                                     # a ball of yarn with two needles
    rnd = random.Random(4); bands = []
    for k in range(17):
        n = Vector((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized(); bands.append((n, rnd.uniform(.20, .34), rnd.uniform(-.35, .35), rnd.uniform(0, 1)))
    o = sph(1, n=6)
    for v in o.data.vertices:
        d = v.co.normalized(); h = .93
        for lvl, (n, w, off, ph) in enumerate(bands):
            a = math.asin(max(-1, min(1, d.dot(n)))) - off
            if abs(a) < w: q = abs(math.sin((a / .058 + ph) * math.pi)); h = .945 + .0032 * lvl + .038 * math.sqrt(max(0, q))
        v.co = d * h * .43
    o = put(o, (0, 0, .42)); tail = sweep(curve([(.30, -.24, .16), (.42, -.40, .03), (.25, -.52, .022), (-.05, -.44, .022), (-.30, -.54, .022), (-.52, -.40, .022), (-.44, -.24, .022)], 60), .019, 8)
    needles = []
    for a, b in (((-.52, .10, 1.10), (.30, -.05, .20)), ((.50, .16, 1.16), (-.26, .02, .18))): needles += [rod(a, b, .021), sph(.05, a, n=3)]
    return join([thin(o, 15000), tail, *needles]), 1.12

def m_raygun():                                                                                   # a tin-toy ray gun
    P = [(0, -.42), (.07, -.42), (.12, -.38), (.17, -.28), (.19, -.14), (.18, .0), (.14, .10), (.09, .15), (.09, .19), (.20, .20), (.20, .235), (.085, .245), (.08, .30), (.165, .31), (.165, .345), (.072, .355), (.066, .41), (.13, .42), (.13, .452), (.056, .462), (.045, .60), (.03, .64), (0, .64)]
    gun = [lathe(P, (0, 0, 1.0), (0, -90, 0)), sph(.075, (-.69, 0, 1.0)), sph(.05, (.45, 0, 1.0))]
    gun += [box(.14, .11, .46, (.24, 0, .70), (0, -20, 0), .045), box(.17, .13, .06, (.315, 0, .485), (0, -20, 0), .025), tor(.085, .016, (.09, 0, .80), (90, 0, 0)), box(.03, .03, .1, (.10, 0, .815), (0, 14, 0), .01)]
    fin = grid(lambda u, v: (.36 - .52 * u, 0, 1.13 + v * (.20 * math.sin(math.pi * u ** .6) + .01)), 24, 6); gun += [solid(fin, .03)]
    for s in (-1, 1): gun += [sph(.075, (.12, s * .165, 1.02), (1, .5, 1)), solid(put(grid(lambda u, v: (.34 - .34 * u, 0, v * (.13 * math.sin(math.pi * u ** .6) + .005)), 16, 4), (0, s * .15, .95), (s * 115, 0, 0)), .024)]
    o = fuse(gun, .009, 1); return join([put(o, (.06, 0, .02), (0, 9, 0)), rod((.04, 0, 0), (.04, 0, .86), .017), cyl(.17, .035, (.04, 0, .0175), bev=.008)]), 1.25

def m_pray():                                                                                     # a sky lantern, just lifting off
    prof = [(.25 + .19 * math.sin(min(1, t * 1.12) * math.pi * .58) if t < .72 else .44 * math.sqrt(max(0, 1 - ((t - .72) / .30) ** 2.3)), .34 + .95 * t) for t in [i / 40 for i in range(41)]]
    o = lathe(prof, seg=96)
    for v in o.data.vertices: a = math.atan2(v.co.y, v.co.x); k = 1 + .022 * abs(math.cos(a * 6)) ** .5 - .012; v.co.x *= k; v.co.y *= k
    o = solid(o, .016); parts = [o, tor(.255, .016, (0, 0, .34)), rod((-.25, 0, .34), (.25, 0, .34), .008), rod((0, -.25, .34), (0, .25, .34), .008)]
    parts.append(lathe([(0, .33), (.05, .33), (.055, .375), (.05, .40), (.066, .44), (.05, .52), (.018, .60), (0, .635)], seg=24))
    rnd = random.Random(2); parts += [lathe([(.0, 0), (.13, 0), (.14, .02), (.13, .05), (0, .05)])] + [rod((.10 * math.cos(a), .10 * math.sin(a), .04), (.245 * math.cos(a), .245 * math.sin(a), .34), .007) for a in (.6, 2.7, 4.8)]
    return join(parts), 1.32

def m_respray():                                                                                  # a tin of paint, tipped over
    tin = lathe([(0, -.42), (.30, -.42), (.315, -.40), (.31, -.38), (.31, .36), (.325, .38), (.31, .40), (.275, .40), (.285, .37), (.285, -.2), (0, -.2)], (.12, .16, .50), (62, 0, 22))
    ear = tor(.30, .012, (.17, .06, .60), (30, 0, 22), nu=60); flow = []
    rnd = random.Random(8); mouth = Vector((.0, -.20, .50))
    for t in range(16): q = t / 15; flow.append(sph(.14 - .02 * math.sin(q * 3), (.02 - .02 * q, -.04 - .30 * q, .50 - .44 * q ** 1.5), (1.45 - .3 * q, .55, .55 + .3 * q), n=3))
    for (x, y, r) in ((0, -.36, .20), (-.22, -.30, .14), (.20, -.32, .15), (-.06, -.46, .12), (.36, -.22, .09), (-.38, -.20, .08), (.10, -.52, .07), (-.27, -.45, .07)): flow.append(sph(r, (x, y, .012), (1.25, 1, .22), n=4))
    flow += [sph(.035, (.30, -.44, .02), (1, 1, .6), n=3), sph(.026, (-.44, -.36, .015), (1, 1, .6), n=3)]
    paint = fuse(flow, .012, 14); return floor_cut(join([thin(paint, 5000), fuse(tin, .010, 1), ear])), 1.0

def pine(x, y, z, h):
    return [cyl(h * .33 * (1 - .24 * k), h * .42, (x, y, z + h * (.30 + .23 * k)), r2=h * .02, seg=20) for k in range(3)] + [cyl(h * .05, h * .2, (x, y, z + h * .06), seg=10)]
def cottage(x, y, z, w, turn=0):
    d, h = w * .8, w * .62; roof = grid(lambda u, v: ((u - .5) * w * 1.22, (abs(v - .5) * 2 - 0) * d * .66 * (1 if v > .5 else -1), h + (1 - abs(v - .5) * 2) * w * .5 - w * .02), 2, 2)
    parts = [box(w, d, h, (0, 0, h / 2)), solid(roof, w * .09), box(w * .14, w * .14, w * .42, (w * .28, d * .16, h + w * .34)), box(w * .22, w * .06, h * .62, (0, -d / 2, h * .31)), box(w * .2, w * .06, w * .2, (-w * .31, -d / 2, h * .58)), box(w * .2, w * .06, w * .2, (w * .31, -d / 2, h * .58))]
    gable = bpy.data.meshes.new('g'); a = w * .5; b = d / 2; t = h + w * .44; gable.from_pydata([(-a, -b, h), (-a, b, h), (-a, 0, t), (a, -b, h), (a, b, h), (a, 0, t)], [], [(0, 2, 1), (3, 4, 5), (0, 1, 4, 3), (0, 3, 5, 2), (1, 2, 5, 4)]); parts.append(link(gable))
    return [put(o, (x, y, z), (0, 0, turn)) for o in parts]

def m_tray():                                                                                     # an open box with a town in it
    w, d, h, t = .92, .70, .34, .024
    walls = [box(w, t, h, (0, -d / 2, h / 2)), box(w, t, h, (0, d / 2, h / 2)), box(t, d, h, (-w / 2, 0, h / 2)), box(t, d, h, (w / 2, 0, h / 2)), box(w, d, t, (0, 0, t / 2))]
    def flap(sx, sy, loc, rot): return put(box(sx, sy, t * .8, (0, sy / 2, 0)), loc, rot)
    walls += [flap(w * .98, .30, (0, -d / 2, h), (0, 0, 180)), flap(w * .98, .34, (0, d / 2, h), (58, 0, 0)), flap(d * .98, .30, (-w / 2, 0, h), (-14, 0, 90)), flap(d * .98, .30, (w / 2, 0, h), (-26, 0, -90))]
    walls[5] = put(walls[5], (0, -d / 2 * 0, 0)); town = [sph(1, (.06, .08, .16), (.46, .34, .24)), *cottage(-.18, -.10, .33, .20, 14), *cottage(.16, .06, .39, .23, -20), *cottage(-.26, .20, .30, .17, 40)]
    tower = [cyl(.065, .52, (.02, .22, .58)), cyl(.10, .16, (.02, .22, .91), r2=.004), box(.05, .02, .07, (.02, .155, .72))]
    for x, y, z, s in ((.33, -.12, .30, .22), (-.36, .02, .26, .2), (.36, .18, .30, .26), (-.02, -.24, .28, .17), (.24, .26, .34, .2)): town += pine(x, y, z, s)
    return join([thin(floor_cut(fuse(town + tower, .0085, 1), .02), 13000), *walls]), 1.0

def m_sunray():                                                                                   # an armillary sundial
    c = (0, 0, .86); R = .42; ring = lambda R, w, t, rot: put(solid(grid(lambda u, v: (R * math.cos(u * TAU), R * math.sin(u * TAU), (v - .5) * w), 96, 1, True), t), c, rot)
    parts = [ring(R, .085, .018, (38, 0, 0)), ring(R * .965, .035, .018, (90, 0, 28)), ring(R * .965, .035, .018, (90, 0, -62)), ring(R * .92, .03, .016, (62, 24, 0)), ring(R * .92, .026, .016, (38, 0, 0)), sph(.10, c)]
    a = Vector((0, -math.sin(rad(38)), -math.cos(rad(38)))).normalized(); a = Vector((-.32, -.42, -.85)).normalized(); C = Vector(c)
    parts += [rod(C - a * .60, C + a * .60, .013), cyl(.05, .13, C - a * .63, (0, 0, 0), r2=.002, seg=20)]
    q = (-a).to_track_quat('Z', 'Y').to_euler(); drop(parts.pop()); head = cyl(.05, .13, (0, 0, 0), r2=.002, seg=20); head.data.transform(Matrix.Translation(C - a * .64) @ q.to_matrix().to_4x4()); parts.append(head)
    for s in (-1, 1): f = solid(grid(lambda u, v: ((v - .5) * .13, 0, u * .16), 4, 4), .012); f.data.transform(Matrix.Translation(C + a * .60) @ q.to_matrix().to_4x4() @ Matrix.Rotation(rad(45 + 45 * s), 4, 'Z')); parts.append(f)
    parts.append(lathe([(0, 0), (.24, 0), (.24, .05), (.20, .07), (.17, .10), (.09, .14), (.06, .20), (.085, .27), (.10, .32), (.06, .38), (.045, .42), (.07, .44), (0, .45)]))
    return join(parts), 1.35

def m_raytrace():                                                                                 # a desk lamp
    A, B, C = Vector((.16, .05, .06)), Vector((.40, .05, .62)), Vector((-.16, .02, 1.05)); parts = [lathe([(0, 0), (.25, 0), (.25, .03), (.22, .055), (.06, .07), (0, .07)], (.16, .05, 0))]
    for a, b in ((A, B), (B, C)):
        n = (b - a).cross(Vector((0, 1, 0))).normalized()
        for s in (-1, 1): parts.append(rod(a + n * .028 * s, b + n * .028 * s, .0125))
        m, e = a.lerp(b, .14), a.lerp(b, .42); off = n * .062; parts.append(sweep([m + off + (e - m) * (t / 90) + (n * math.cos(t * .84) + Vector((0, 1, 0)) * math.sin(t * .84)) * .021 for t in range(91)], .0055, 6)); parts.append(rod(e + off, a.lerp(b, .62) + n * .02, .006, 8))
    for p in (A, B, C): parts.append(cyl(.048, .07, p, (90, 0, 0), bev=.012))
    shade = solid(lathe([(.045, .20), (.10, .195), (.115, .16), (.125, .08), (.20, -.02), (.275, -.13), (.285, -.14)]), .014); parts += [put(shade, C + Vector((-.10, -.04, -.03)), (24, 38, 0)), put(sph(.085, (0, 0, -.05)), C + Vector((-.10, -.04, -.03)), (24, 38, 0)), put(cyl(.05, .1, (0, 0, .22), bev=.01), C + Vector((-.10, -.04, -.03)), (24, 38, 0))]
    return join(parts), 1.2

def m_rayfloret():                                                                                # a daisy as big as a door handle is high
    parts = []; c = Vector((0, -.10, 1.0))
    def petal(L, w, lift): return solid(grid(lambda u, v: ((v - .5) * 2 * w * (math.sin(math.pi * min(1, u * .86 + .10)) ** .55), .08 + u * L, lift * math.sin(u * 2.4) - .22 * w * math.cos((v - .5) * math.pi * 1.6) * (1 - u * .4) + .012 * math.cos((v - .5) * 18)), 16, 8), .010)
    for layer, (n, L, w, lift) in enumerate(((17, .40, .062, .05), (17, .36, .058, .11))):
        for k in range(n): p = petal(L * (1 + .06 * math.sin(k * 2.4)), w, lift + .02 * math.sin(k * 1.7)); parts.append(put(p, (0, 0, .016 * layer), (0, 0, 360 * (k + layer * .5) / n)))
    dome = sph(.150, (0, 0, .035), (1, 1, .52)); parts.append(dome)
    for k in range(150): r = .148 * math.sqrt((k + .5) / 150); a = k * 2.39996; parts.append(sph(.0135, (r * math.cos(a), r * math.sin(a), .035 + .078 * math.sqrt(max(0, 1 - (r / .152) ** 2))), n=1))
    head = join(parts); head.data.transform(Matrix.Translation(c) @ Euler((rad(68), rad(6), 0)).to_matrix().to_4x4())
    stem = sweep(curve([(.02, .10, 0), (.06, .10, .35), (.03, .06, .72), (0, -.06, 1.0)], 30), .024, 12); leaves = []
    for s, z, t in ((1, .26, 30), (-1, .44, 195)): leaves.append(put(solid(grid(lambda u, v: (.02 + u * .42, (v - .5) * .20 * math.sin(math.pi * min(1, u * .95 + .05)) ** .7, .16 * math.sin(u * 2.2) + .05 * abs(v - .5)), 16, 8), .012), (.05, .10, z), (0, 0, t)))
    return join([head, stem, *leaves]), 1.33

def m_crayon():                                                                                   # three crayons
    def one(h, loc, rot, seed):
        w = .125; p = [(0, 0), (w * .93, 0), (w, .012), (w, .07), (w * 1.05, .072), (w * 1.05, .11), (w * 1.02, .112), (w * 1.02, .135), (w * 1.05, .137), (w * 1.05, h - .16), (w * 1.02, h - .158), (w * 1.02, h - .135), (w * 1.05, h - .133), (w * 1.05, h - .10), (w, h - .098), (w, h), (w * .80, h + .012), (w * .36, h + .20), (w * .30, h + .215), (0, h + .222)]
        return put(lathe(p, seg=56), loc, rot)
    return join([one(.98, (-.10, .10, 0), (0, 0, 0), 1), one(.72, (.17, .02, 0), (0, 0, 0), 2), one(.62, (-.42, -.24, .132), (0, 90, 8), 3)]), 1.25

def m_raymarch():                                                                                 # slime, spilling over the edge
    parts = [sph(.36, (0, .02, .30), (1.08, 1, .92)), sph(.20, (-.24, -.10, .16), (1.2, 1.1, .9)), sph(.22, (.25, -.06, .16)), sph(.15, (.06, -.26, .12), (1.5, 1, .8)), sph(.11, (-.02, .0, .66)), sph(.10, (.09, .02, .60)), sph(.045, (-.02, -.0, .80), (.8, .8, 1.5)), sph(.05, (.24, -.14, .56)), sph(.032, (-.20, -.2, .52)), sph(1, (0, 0, .015), (.47, .45, .055))]
    parts += [sph(.055, (-.27, -.32, .06), (1, 1, .7)), sph(.06, (.36, -.28, .04), (1.2, 1, .5))]
    return floor_cut(fuse(parts, .013, 26)), .95

def m_cathode():                                                                                  # a terminal
    body = box(.86, .50, .70, (0, .02, .56), bev=.07, seg=5); body = minus(body, box(.66, .2, .50, (0, -.26, .58), bev=.07, seg=5)); glass = both(sph(1.0, (0, .72, .58), (.9, 1, .9), n=5), box(.68, .3, .52, (0, -.12, .58), bev=.06))
    back = lathe([(0, 0), (.30, 0), (.42, -.30), (0, -.30)], (0, .30 + .28, .57), (-90, 0, 0), (.95, .72, 1), seg=4); back = put(back, (0, 0, 0)); drop(back)
    tail = grid(lambda u, v: ((abs(math.cos(u * TAU)) ** .35 * math.copysign(1, math.cos(u * TAU))) * (.38 - .12 * v), .22 + .30 * v, .58 + (abs(math.sin(u * TAU)) ** .35 * math.copysign(1, math.sin(u * TAU))) * (.31 - .10 * v)), 48, 4, True); tail = join([tail, box(.50, .03, .40, (0, .515, .58), bev=.012)])
    parts = [body, glass, tail, box(.52, .40, .10, (0, .06, .17), bev=.03), box(.66, .52, .07, (0, .06, .09), bev=.03), cyl(.028, .03, (.33, -.24, .285), (90, 0, 0)), cyl(.028, .03, (.24, -.24, .285), (90, 0, 0))]
    kb = [box(.80, .28, .045, (0, -.42, .05), (7, 0, 0), .018)]
    for r in range(4):
        for k in range(12): kb.append(put(box(.050, .048, .026, (-.32 + k * .058, (1.5 - r) * .058, .036), bev=.008, seg=2), (0, -.42, .05), (7, 0, 0)))
    return join([thin(fuse(parts, .0095, 1), 9000), *kb]), 1.0

def m_raycast():                                                                                  # a cube you could get lost in
    rnd = random.Random(12); n = 9; S = .84; c = S / n; w = .022; parts = [box(S, S, S, (0, 0, S / 2))]
    def maze():
        seen = {(0, 0)}; st = [(0, 0)]; openings = set()
        while st:
            x, y = st[-1]; N = [(x + a, y + b) for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1)) if 0 <= x + a < n and 0 <= y + b < n and (x + a, y + b) not in seen]
            if not N: st.pop(); continue
            q = rnd.choice(N); openings.add(frozenset(((x, y), q))); seen.add(q); st.append(q)
        W = []
        for x in range(n):
            for y in range(n):
                if x < n - 1 and frozenset(((x, y), (x + 1, y))) not in openings: W.append(((x + 1) * c, y * c, (x + 1) * c, (y + 1) * c))
                if y < n - 1 and frozenset(((x, y), (x, y + 1))) not in openings: W.append((x * c, (y + 1) * c, (x + 1) * c, (y + 1) * c))
        return W + [(0, 0, S, 0), (0, S, S, S), (0, 0, 0, S * .89), (S, S * .11, S, S)]
    for M in (Matrix.Translation((-S / 2, -S / 2, 0)) @ Matrix.Rotation(rad(90), 4, 'X'), Matrix.Translation((S / 2, -S / 2, 0)) @ Matrix.Rotation(rad(90), 4, 'Z') @ Matrix.Rotation(rad(90), 4, 'X'), Matrix.Translation((-S / 2, S / 2, 0)) @ Matrix.Rotation(rad(-90), 4, 'Z') @ Matrix.Rotation(rad(90), 4, 'X'), Matrix.Translation((-S / 2, -S / 2, S))):
        for x0, y0, x1, y1 in maze(): o = box(abs(x1 - x0) + w, abs(y1 - y0) + w, .075, ((x0 + x1) / 2, (y0 + y1) / 2, .02)); o.data.transform(M); parts.append(o)
    return put(thin(fuse(parts, .0082, 0), 17000), (0, 0, 0), (0, 0, 20)), .96

def m_brayer():                                                                                   # an ink roller mid-pull
    y, z = -.12, .16; parts = [cyl(.15, .66, (0, y, z), (0, 90, 0), bev=.014), cyl(.035, .80, (0, y, z), (0, 90, 0))]
    yoke = [(-.385, y, z), (-.385, y + .07, z + .15), (-.35, y + .13, z + .27), (-.12, y + .17, z + .34), (0, y + .18, z + .36)]
    parts += [sweep(curve(yoke, 26), .019, 12), sweep(curve([(-a, b, c) for a, b, c in yoke], 26), .019, 12)]
    parts.append(put(lathe([(0, 0), (.036, 0), (.040, .05), (.040, .08), (.056, .10), (.068, .20), (.060, .34), (.052, .42), (.066, .50), (.062, .56), (.03, .585), (0, .59)]), (0, y + .17, z + .335), (-24, 0, 0)))
    ink = solid(grid(lambda u, v: ((u - .5) * .64, -.46 + v * .86, .012 + (.02 * math.sin(v * 9) + .06 * max(0, v - .75) ** 1.2 * 4) * (1 if v > .4 else .3)), 20, 30), .014)
    return join([*parts, ink]), 1.1

def m_defray():                                                                                   # the bill
    phone = minus(box(.56, .055, 1.12, (0, 0, .56), bev=.026, seg=4), box(.50, .03, 1.03, (0, -.028, .56), bev=.010)); ui = [box(.42, .014, .15, (0, -.018, .90), bev=.006), cyl(.036, .018, (-.16, -.02, .70), (90, 0, 0)), box(.27, .012, .035, (.05, -.018, .70), bev=.005), cyl(.036, .018, (-.16, -.02, .59), (90, 0, 0)), box(.22, .012, .035, (.025, -.018, .59), bev=.005), cyl(.036, .018, (-.16, -.02, .48), (90, 0, 0)), box(.30, .012, .035, (.065, -.018, .48), bev=.005), box(.42, .02, .095, (0, -.02, .24), bev=.009)]
    ph = [put(o, (0, .10, .0), (-14, 0, 0)) for o in (phone, *ui)]; rnd = random.Random(3); coins = []
    def coin(x, y, z, rot=(0, 0, 0)): coins.append(put(lathe([(0, .012), (.082, .012), (.086, .021), (.097, .021), (.10, .016), (.10, -.016), (.097, -.021), (0, -.021)], seg=36), (x, y, z), rot))
    for x, y, n in ((-.36, -.20, 9), (.36, -.16, 6), (-.12, -.36, 4), (.17, -.38, 2)):
        for k in range(n): coin(x + rnd.uniform(-.008, .008), y + rnd.uniform(-.008, .008), .021 + .042 * k)
    coin(.40, -.40, .055, (28, 20, 0)); coin(-.36, -.44, .021)
    return join(ph + coins), 1.2

def m_stingray():                                                                                 # wings up
    def f(side):
        def g(u, v):
            a = u * TAU; q = v; x = math.sin(a); y = math.cos(a); r = (.36 + .30 * abs(x) ** 1.6 * (1 if y < .35 else .85)); X = x * r * q * 1.25; Y = -y * r * q * (.98 if y > 0 else .86) + .02
            thick = (1 - q ** 2.2) * (.115 * math.exp(-(X / .22) ** 2) + .03); wave = .30 * (abs(X) / .8) ** 1.7 - .10 * math.sin(abs(X) * 5.5 + Y * 3.2) * abs(X) / .5
            return (X, Y, wave + thick * side * (1.25 if side > 0 else .55))
        return g
    top, bot = grid(f(1), 96, 26, True), grid(f(-1), 96, 26, True); tail = sweep(curve([(0, .26, .02), (.02, .55, -.02), (.10, .82, .06), (.05, 1.12, .22), (-.08, 1.36, .30)], 50), lambda t: .030 * (1 - t) + .004, 10); eyes = [sph(.034, (s * .085, -.20, .135), n=3) for s in (-1, 1)]
    barb = sweep(curve([(.02, .55, 0), (.05, .68, .055), (.06, .76, .075)], 12), lambda t: .012 * (1 - t) + .002, 8)
    o = join([top, bot, tail, barb, *eyes]); o = put(o, (0, -.02, .96), (-52, 10, 158)); return join([o, rod((0, .0, 0), (.0, -.06, .86), .016), cyl(.15, .032, (0, 0, .016), bev=.008)]), 1.2

def m_moray():                                                                                    # out of a hole in the reef
    pts = curve([(.20, .16, .05), (.30, .12, .30), (.10, .02, .52), (-.16, -.02, .66), (-.10, -.06, .92), (.06, -.18, 1.02), (.12, -.40, 1.0)], 90); R = lambda t: .092 + .030 * math.sin(math.pi * min(1, t * 1.2)) - .012 * t
    body = sweep(pts, R, 20); parts = [body, sph(.112, pts[-1] - Vector((.0, -.05, 0)), (.9, 1.35, 1.0))]; h = pts[-1]
    parts += [sph(1, h + Vector((.022, -.13, .040)), (.066, .165, .046), (16, 0, 6)), sph(1, h + Vector((.018, -.095, -.062)), (.056, .135, .032), (-20, 0, 6))] + [sph(.021, h + Vector((s * .068 + .008, -.075, .072)), n=3) for s in (-1, 1)]
    fin = []
    n = len(pts)
    for i in range(6, n - 10): t = (pts[i + 1] - pts[i - 1]).normalized(); side = Vector((0, 0, 1)) if abs(t.z) < .8 else Vector((0, 1, 0)); u = (Vector((0, .75, .65)) - t * t.dot(Vector((0, .75, .65)))).normalized(); fin.append((pts[i], pts[i] + u * (R(i / n) + .062 * math.sin(math.pi * (i - 6) / (n - 16)) ** .5 + .006 * math.sin(i * 1.3))))
    F = solid(grid(lambda a, b: fin[min(len(fin) - 1, round(a * (len(fin) - 1)))][round(b)], len(fin) - 1, 1), .020); rnd = random.Random(5); rock = []
    for k in range(34): a = rnd.uniform(0, TAU); r = rnd.uniform(.16, .42); q = sph(rnd.uniform(.07, .16), (r * math.cos(a), r * math.sin(a) * .9 + .06, rnd.uniform(0, .16) * (1.5 - r * 2)), (rnd.uniform(.8, 1.3), rnd.uniform(.8, 1.3), rnd.uniform(.6, 1)), n=3); rock.append(q)
    rock = fuse(rock + [tor(.19, .075, (.21, .15, .17), (8, 6, 0))], .015, 2)
    for v in rock.data.vertices: v.co += v.co.normalized() * .02 * noise.noise(v.co * 14)
    return floor_cut(join([thin(fuse([*parts, F], .0105, 3), 11000), thin(rock, 6000)])), 1.25

def m_rayleigh():                                                                                 # the crown a drop makes
    n = 15; rnd = random.Random(6); j = [rnd.uniform(.72, 1.18) for _ in range(n)]
    def f(u, v):
        a = u * TAU; k = u * n; i = int(k) % n; w = .5 - .5 * math.cos((k % 1) * TAU); tip = w ** 2.2 * j[i]; h = v ** 1.25 * (.34 + .26 * tip); r = .285 + .035 * math.sin(v * 3) + .16 * v ** 2.2 + .05 * tip * v * v; return (r * math.cos(a), r * math.sin(a), .03 + h)
    crown = solid(grid(f, 240, 22, True), .022); drops = []
    for i in range(n):
        a = (i + .5) / n * TAU; h = .03 + .34 + .26 * j[i]; r = .285 + .035 * math.sin(3) + .16 + .05 * j[i]; drops.append(sph(.030 * (.7 + .5 * j[i]), (r * math.cos(a), r * math.sin(a), h), n=3))
        if j[i] > .95: drops.append(sph(.021, (r * 1.10 * math.cos(a), r * 1.10 * math.sin(a), h + .10), n=3))
    pool = lathe([(0, .03 + .012)] + [(q, .034 + .016 * math.cos(q * 42) * math.exp(-q * 2)) for q in [i / 60 * .56 for i in range(1, 61)]] + [(.575, .0)]); jet = lathe([(.10, .03), (.06, .08), (.036, .16), (.026, .28), (.030, .36), (.050, .41), (.052, .45), (.035, .49), (0, .505)])
    big = lathe([(0, 0), (.05, .008), (.088, .04), (.10, .085), (.088, .13), (.055, .19), (.024, .25), (.006, .30), (0, .31)], (0, 0, .80))
    return join([thin(fuse([crown, *drops, pool, jet], .0095, 3), 16000), big]), 1.15

def m_float32():                                                                                  # a small mind
    rnd = random.Random(9); L = [(-.40, 4), (0, 5), (.40, 3)]; layers = [[Vector((x, .06 * math.sin(k * 2.1 + x * 5), .13 + (k + .5) * (1.02 / n))) for k in range(n)] for x, n in L]; parts = []
    for a, b in zip(layers, layers[1:]):
        for p in a:
            for q in b: parts.append(rod(p, q, .006 + .012 * rnd.random() ** 2, 8))
    for l in layers: parts += [sph(.074, p, n=3) for p in l]
    parts += [box(1.0, .22, .05, (0, 0, .025), bev=.012)] + [rod((x, 0, .04), l[0], .013) for (x, _), l in zip(L, layers)]
    return join(parts), 1.15

def m_astray():                                                                                   # a snow globe with a piece taken out
    c = (0, 0, .78); shell = solid(sph(.46, c, n=5), .022, -1); shell = minus(shell, box(.62, 1.0, 1.0, (-.12, -.42, .98), (0, 0, 14))); hill = both(sph(1, (0, .02, .28), (.62, .62, .36), n=5), sph(.45, c, n=5))
    town = [*cottage(.02, .02, .61, .22, -16), *cottage(-.20, .13, .57, .14, 20)]
    for x, y, z, s in ((.20, -.04, .575, .28), (-.13, -.13, .58, .20), (.22, .18, .57, .24), (.10, .24, .58, .30)): town += pine(x, y, z, s)
    base = lathe([(0, 0), (.44, 0), (.45, .02), (.45, .07), (.42, .10), (.40, .13), (.38, .24), (.385, .30), (.36, .37), (.33, .40), (.30, .42), (0, .42)])
    rnd = random.Random(7); flakes = [sph(rnd.uniform(.008, .014), (rnd.uniform(-.26, .26), rnd.uniform(-.2, .26), rnd.uniform(.86, 1.12)), n=1) for _ in range(26)]
    return join([thin(shell, 7000), thin(fuse([hill, *town], .0075, 1), 10000), base, *flakes]), 1.25

def m_electric():                                                                                 # a plasma ball, without the glass
    c = Vector((0, 0, .80)); rnd = random.Random(21); parts = [sph(.095, c), rod((0, 0, .30), c, .026), lathe([(0, 0), (.30, 0), (.31, .02), (.31, .06), (.25, .11), (.20, .20), (.19, .28), (.22, .335), (.23, .36), (.21, .375), (0, .375)])]
    for k in range(17):
        z = 1 - 2 * (k + .5) / 17; a = k * 2.39996; d = Vector((math.sqrt(1 - z * z) * math.cos(a), math.sqrt(1 - z * z) * math.sin(a), z))
        if d.z < -.72: continue
        s1, s2 = d.orthogonal().normalized(), d.cross(d.orthogonal()).normalized(); P = []; w = Vector((0, 0, 0))
        for i in range(15): q = i / 14; w += (s1 * rnd.gauss(0, 1) + s2 * rnd.gauss(0, 1)) * .022; P.append(c + d * (.08 + .40 * q) + w * math.sin(math.pi * q) ** .7)
        parts += [sweep(P, lambda t: .0125 - .004 * math.sin(math.pi * t), 7), put(cyl(.036, .008, seg=16), (0, 0, 0))]
        parts[-1].data.transform(Matrix.Translation(c + d * .485) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4())
        if rnd.random() < .7: m = P[7]; parts.append(sweep([m, m + d * .08 + s1 * .035, m + d * .13 + s1 * .10, m + d * .20 + s1 * .13], lambda t: .009 - .003 * t, 6))
    parts += [tor(.485, .006, c, (90, 0, 20)), tor(.485, .006, c, (0, 0, 0)), tor(.485, .006, c, (90, 0, 110))]
    return join(parts), 1.28

def m_array():                                                                                    # sixteen pads
    H = [0, 2, 0, 1, 1, 0, 3, 0, 0, 1, 0, 2, 3, 0, 1, 0]; parts = [box(.94, .84, .12, (0, 0, 0), bev=.03, seg=4)]
    for k in range(16): parts.append(box(.165, .165, .07 + .045 * H[k], (-.285 + (k % 4) * .19, -.24 + (k // 4) * .19, .085 + .0225 * H[k]), bev=.022, seg=3))
    for k in range(4): parts += [cyl(.045, .09, (-.285 + k * .19, .345, .10), bev=.012), box(.010, .04, .012, (-.285 + k * .19 + .012 * (k - 1), .36, .147), (0, 0, 20 * k))]
    o = join(parts); o = put(o, (0, .02, .60), (54, 0, 0)); return join([o, box(.70, .30, .05, (0, .08, .025), bev=.015), box(.62, .05, .56, (0, .20, .30), (-16, 0, 0), .015), box(.80, .06, .10, (0, -.17, .075), bev=.02)]), 1.02

def m_cosmic():                                                                                   # a hole in space
    c = (0, 0, .82); disc = lathe([(.36, .0), (.40, .012), (.46, .020), (.60, .016), (.72, .004), (.72, -.004), (.60, -.016), (.46, -.020), (.40, -.012), (.36, 0)], seg=120)
    for v in disc.data.vertices: r = math.hypot(v.co.x, v.co.y); a = math.atan2(v.co.y, v.co.x); v.co.z *= 1 + .55 * math.sin(r * 95 + a * 2)
    arch = grid(lambda u, v: (lambda a, b: ((.375 + .055 * math.cos(b)) * math.cos(a), .014 * math.sin(b), (.375 + .055 * math.cos(b)) * math.sin(a)))(u * TAU, v * TAU), 110, 12, True, True)
    parts = [sph(.29, c, n=5), put(disc, c, (13, 17, 0)), put(arch, c, (6, 17, 0)), rod((0, .02, 0), (0, .02, .60), .017), cyl(.18, .036, (0, .02, .018), bev=.008)]; return join(parts), 1.3

def m_disarray():                                                                                 # dropped, by a physics simulation
    s = bpy.context.scene; rnd = random.Random(31); bpy.ops.rigidbody.world_add(); w = s.rigidbody_world; w.collection = bpy.data.collections.new('rb'); w.point_cache.frame_end = 130; w.substeps_per_frame = 20; objs = []
    def body(o, kind, shape='CONVEX_HULL'):
        bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.rigidbody.object_add(type=kind); o.rigid_body.collision_shape = shape; o.rigid_body.friction = .8; o.rigid_body.restitution = .05; o.rigid_body.use_margin = True; o.rigid_body.collision_margin = .002
    for loc, size in (((0, 0, -.1), (1.02, 1.02, .2)), ((-.52, 0, 1.4), (.1, 1.2, 2.9)), ((.52, 0, 1.4), (.1, 1.2, 2.9)), ((0, -.50, 1.4), (1.2, .1, 2.9)), ((0, .50, 1.4), (1.2, .1, 2.9))): o = box(*size); o.location = loc; body(o, 'PASSIVE', 'BOX'); objs.append(o)
    live = []
    for k in range(34):
        z = .25 + k * .125; q = k % 6
        o = [lambda: box(.30, .15, .12, bev=.012), lambda: box(.19, .19, .19, bev=.012), lambda: cyl(.075, .30, seg=28, bev=.010), lambda: sph(.105, n=3), lambda: cyl(.14, .24, r2=.002, seg=28), lambda: box(.42, .075, .075, bev=.010)][q]()
        o.location = (rnd.uniform(-.24, .24), rnd.uniform(-.24, .24), z); o.rotation_euler = [rnd.uniform(0, TAU) for _ in range(3)]; body(o, 'ACTIVE'); live.append(o)
    for f in range(1, 131): s.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get(); M = [o.evaluated_get(dg).matrix_world.copy() for o in live]
    for o in live: bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
    bpy.ops.rigidbody.world_remove(); s.frame_set(1)
    for o, m in zip(live, M): o.data.transform(m); o.matrix_world = Matrix.Identity(4)
    for o in objs: drop(o)
    return floor_cut(join(live), .0), 1.05

def m_portray():                                                                                  # a face in a frame
    w, h = .92, 1.18; frame = []
    for sx, sz, lx, lz in ((w, .11, 0, h - .055), (w, .11, 0, .055), (.11, h, -w / 2 + .055, h / 2), (.11, h, w / 2 - .055, h / 2)): frame += [box(sx, .10, sz, (lx, 0, lz), bev=.022), box(sx - (.05 if sx > .2 else .05), .13, sz - (.05 if sz < .2 else .05), (lx, 0, lz), bev=.02)]
    c = (0, .0, .60); f = [box(w - .1, .04, h - .1, (0, .03, h / 2)), sph(1, (0, -.02, .64), (.205, .15, .275)), sph(1, (0, .02, .72), (.245, .15, .27)), cyl(.10, .24, (0, .0, .33)), sph(1, (0, .02, .17), (.36, .13, .15)), sph(.036, (0, -.175, .605), (.85, .9, .8)), cap((0, -.14, .72), (0, -.168, .62), .020, .026), sph(1, (0, -.135, .49), (.075, .04, .017)), sph(1, (0, -.128, .463), (.062, .04, .019)), sph(.05, (0, -.10, .40), (1.2, .8, .8))]
    for s in (-1, 1): f += [sph(1, (s * .085, -.118, .665), (.046, .03, .024)), cap((s * .035, -.145, .722), (s * .135, -.118, .728), .013, .009), sph(.05, (s * .21, .0, .635), (.45, .8, 1.15)), sph(.06, (s * .10, -.10, .565), (1, .6, .9))]
    rnd = random.Random(14)
    for k in range(26): a = math.pi * (k / 25); f.append(sph(.062, (.225 * math.cos(a) + rnd.uniform(-.015, .015), -.03 + rnd.uniform(-.04, .02), .74 + .215 * math.sin(a)), n=3))
    return put(thin(fuse(frame + f, .0088, 2), 15000), (0, .05, 0), (-7, 0, 0)), 1.25

def m_grayscale():                                                                                # a ball, printed in dots
    parts = [box(.98, .045, 1.16, (0, .03, .60), bev=.012)]; nx, nz = 13, 15; L = Vector((-.5, -.62, .60)).normalized()
    for i in range(nx):
        for k in range(nz):
            x, z = (i - (nx - 1) / 2) * .070, (k - (nz - 1) / 2) * .070; r2 = (x * x + z * z) / .40 ** 2
            if r2 < 1: n = Vector((x / .40, -math.sqrt(1 - r2), z / .40)); s = .010 + .029 * max(0, 1 - max(0, n.dot(L))) ** .8
            else: s = .0075 + .010 * max(0, min(1, (-z - .1) * 2))
            if s > .004: parts.append(sph(s, (x, .004, .60 + z), (1, .8, 1), n=2))
    parts.append(box(.70, .30, .045, (0, .05, .0225), bev=.012)); return join(parts), 1.2

def m_betray():                                                                                   # it has been watching
    hood = solid(grid(lambda u, v: ((abs(math.cos(math.pi * u)) ** .5 * math.copysign(1, -math.cos(math.pi * u))) * .185, -.46 + v * .86, .05 + .20 * abs(math.sin(math.pi * u)) ** .5), 28, 14), .018)
    cam = [box(.30, .66, .27, (0, .0, .07), bev=.045, seg=4), cyl(.115, .10, (0, -.35, .07), (90, 0, 0), bev=.012), hood]; o = fuse([box(.30, .66, .27, (0, .0, .07), bev=.045, seg=4), cyl(.118, .12, (0, -.35, .07), (90, 0, 0))], .010, 1); drop(cam[0]); drop(cam[1])
    lens = [tor(.10, .016, (0, -.415, .07), (90, 0, 0)), sph(.082, (0, -.395, .07), (1, .42, 1)), sph(.016, (.0, -.35, -.035)), cyl(.02, .02, (-.10, -.335, -.03), (90, 0, 0)), cyl(.02, .02, (.10, -.335, -.03), (90, 0, 0))]
    top = [put(q, (0, -.04, 1.05), (17, 0, -8)) for q in (o, hood, *lens)]
    arm = [sph(.075, (0, .04, .86)), rod((0, .04, .86), (0, .10, .60), .040), lathe([(0, 0), (.24, 0), (.24, .035), (.20, .055), (.085, .075), (.062, .12), (.055, .62), (.07, .64), (0, .65)], (0, .10, 0)), cyl(.04, .02, (0, -.10, .07)), sweep(curve([(.03, .30, 1.0), (.10, .46, .92), (.10, .38, .66), (.05, .16, .52)], 30), .014, 8)]
    return join(top + arm), 1.3

def m_stray():                                                                                    # the cat
    b = [sph(1, (0, .12, .28), (.235, .285, .27)), sph(1, (0, .02, .46), (.175, .20, .27)), sph(1, (0, -.05, .60), (.135, .145, .17)), sph(1, (0, -.095, .815), (.158, .148, .138)), sph(1, (0, -.205, .775), (.072, .055, .048))]
    for s in (-1, 1):
        b += [cap((s * .075, -.10, .50), (s * .072, -.165, .05), .058, .042), sph(1, (s * .072, -.20, .030), (.050, .074, .034)), sph(1, (s * .165, .08, .20), (.105, .19, .185)), sph(1, (s * .165, -.12, .034), (.052, .10, .036)), sph(1, (s * .036, -.232, .762), (.036, .032, .027))]
        ear = cyl(.070, .15, r2=.006, seg=24); ear.data.transform(Matrix.Diagonal((1, .55, 1, 1))); b.append(put(ear, (s * .096, -.085, .955), (-6, s * 15, s * -10)))
    b += [sph(.015, (0, -.262, .788), (1.2, .7, .8), n=3), sweep(curve([(.06, .34, .10), (.24, .36, .055), (.38, .16, .05), (.36, -.12, .05), (.20, -.28, .048), (.04, -.32, .055)], 60), lambda t: .046 - .010 * t, 16), sph(.036, (.04, -.32, .055))]
    o = fuse(b, .0095, 7); eyes = [sph(1, (s * .064, -.226, .838), (.027, .014, .021), (0, s * -14, s * 18), n=3) for s in (-1, 1)]; whisk = []
    return floor_cut(join([thin(o, 15000), *eyes])), 1.15

def m_spray():                                                                                    # a can, still dripping
    can = lathe([(0, 0), (.225, 0), (.24, .012), (.24, .035), (.225, .05), (.225, .82), (.24, .835), (.24, .865), (.222, .88), (.20, .925), (.13, .975), (.115, .98), (.115, 1.0), (.125, 1.01), (.118, 1.03), (.05, 1.035), (.048, 1.06), (0, 1.06)], (.10, .08, 0)); noz = [lathe([(0, 0), (.062, 0), (.066, .01), (.066, .085), (.055, .105), (0, .11)], (.10, .08, 1.05)), cyl(.014, .02, (.10, .012, 1.115), (90, 0, 0))]
    top = solid(lathe([(0, .26), (.17, .26), (.205, .245), (.215, .21), (.222, 0)]), .014); lid = put(top, (-.36, -.18, .225), (0, 88, 24)); drips = []
    rnd = random.Random(3)
    for a, z0, z1, r in ((-100, .80, .40, .026), (-84, .82, .20, .032), (-66, .80, .52, .022), (-116, .82, .56, .020), (-48, .80, .62, .018), (-134, .81, .66, .017)): x, y = .10 + .226 * math.cos(rad(a)), .08 + .226 * math.sin(rad(a)); drips += [cap((x, y, z0), (x, y, z1), r * .7, r)]
    drips.append(grid(lambda u, v: (lambda a: (.10 + (.226 + .024 * math.sin(math.pi * v)) * math.cos(a), .08 + (.226 + .024 * math.sin(math.pi * v)) * math.sin(a), .77 + .085 * v))(rad(-150 + 118 * u)), 40, 6)); pud = [sph(.10, (.06, -.20, .01), (1.6, 1, .2)), sph(.07, (.20, -.24, .008), (1.2, 1, .2))]
    return floor_cut(join([thin(fuse([can, *noz, *drips[:-1], solid(drips[-1], .02), *pud], .0095, 2), 13000), lid])), 1.25

def m_hooray():                                                                                   # bang
    d = Vector((-.50, -.10, .86)).normalized(); q = d.to_track_quat('Z', 'Y').to_matrix().to_4x4(); o0 = Vector((.28, .06, .06)); M = Matrix.Translation(o0) @ q
    cone = solid(lathe([(.02, 0), (.05, .02), (.10, .16), (.165, .34), (.215, .48), (.228, .50)]), .016); rings = [tor(.232, .015, (0, 0, .50)), tor(.115, .010, (0, 0, .19)), tor(.172, .010, (0, 0, .35))]; parts = [cone, *rings]; rnd = random.Random(17)
    for k in range(9):
        a = k / 9 * TAU + rnd.uniform(-.2, .2); L = rnd.uniform(.42, .74); sp = rnd.uniform(.22, .52); tw = rnd.uniform(2.2, 3.6); P = []
        for i in range(46): t = i / 45; r = .08 + sp * t ** 1.3; b = tw * TAU * t; P.append(Vector((r * math.cos(a) + .045 * t ** .3 * math.cos(b), r * math.sin(a) + .045 * t ** .3 * math.sin(b), .42 + L * t - .18 * t * t)))
        parts.append(sweep(P, 1, flat=(.034, .009), up=(math.cos(a + 1.57), math.sin(a + 1.57), .01)))
    for k in range(46):
        a = rnd.uniform(0, TAU); t = rnd.uniform(.15, 1) ** .7; r = .10 + .52 * t * rnd.uniform(.2, 1); z = .56 + .66 * t * rnd.uniform(.5, 1); o = [lambda: box(.05, .035, .008), lambda: sph(.018, n=2), lambda: cyl(.024, .008, seg=14)][k % 3](); parts.append(put(o, (r * math.cos(a), r * math.sin(a), z), [rnd.uniform(0, 360) for _ in range(3)]))
    o = join(parts); o.data.transform(M); return join([o, sph(.09, (.30, .06, .035), (1.6, 1.2, .5))]), 1.35


MODELS = dict(x_ray=m_xray, foray=m_foray, rayon=m_rayon, fray=m_fray, raygun=m_raygun, pray=m_pray, respray=m_respray, tray=m_tray, sunray=m_sunray, raytrace=m_raytrace, ray_floret=m_rayfloret, crayon=m_crayon, raymarch=m_raymarch, cathode_ray=m_cathode, raycast=m_raycast, brayer=m_brayer,
              defray=m_defray, stingray=m_stingray, moray=m_moray, rayleigh=m_rayleigh, float32array=m_float32, astray=m_astray, electric_ray=m_electric, array=m_array, cosmic_ray=m_cosmic, disarray=m_disarray, portray=m_portray, grayscale=m_grayscale, betray=m_betray, stray=m_stray, spray=m_spray, hooray=m_hooray)
IDS = [k.replace('_', '-') for k in MODELS]
_src = open(os.path.abspath(__file__), encoding='utf8').read(); KIT = _src[_src.index('# ---'):_src.index('def m_xray')]            # the shared helpers count as part of every model


def model(i, budget=15000):
    import inspect, hashlib
    f = os.path.join(OUT, 'sculpt', IDS[i] + '.mesh.npz'); tag = hashlib.md5((inspect.getsource(MODELS[IDS[i].replace('-', '_')]) + KIT + str(budget)).encode()).hexdigest()
    if os.path.exists(f):
        z = np.load(f)
        if str(z['tag']) == tag:
            me = bpy.data.meshes.new(IDS[i]); me.from_pydata(z['co'].tolist(), [], z['tri'].tolist()); me.update(); o = link(me, IDS[i]); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.set_sharp_from_angle(angle=rad(38)); return o
    t = time.time(); o, h = MODELS[IDS[i].replace('-', '_')](); o = fit(o, h); o = thin(o, budget); o = fine(o, .085)
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0004); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); drop(o); o = of(bm)
    o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); o.data.set_sharp_from_angle(angle=rad(38)); o.name = IDS[i]
    me = o.data; me.calc_loop_triangles(); co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); T = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', T); np.savez(f, co=co.reshape(-1, 3), tri=T.reshape(-1, 3), tag=np.array(tag))
    say(f'{i:2d} {IDS[i]:13s} {len(o.data.vertices):6d} vertices {tris(o):6d} triangles {time.time() - t:5.1f} s'); return o


def setup(samples):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'CYCLES'
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.refresh_devices()
    for d in p.devices: d.use = d.type == 'OPTIX'
    s.cycles.device = 'GPU'; s.cycles.samples = samples; s.cycles.max_bounces = 10; s.cycles.diffuse_bounces = 10; s.view_settings.view_transform = 'Standard'
    s.world = bpy.data.worlds.new('w'); s.world.use_nodes = True; s.world.node_tree.nodes['Background'].inputs[1].default_value = 0; return s


if __name__ == '__main__' and ARGS[0] == 'sheet':
    s = setup(48); s.cycles.use_denoising = True; pick = [IDS.index(a) for a in ARGS[1:]] or list(range(32)); cols = 8 if len(pick) > 9 else max(1, math.ceil(math.sqrt(len(pick)) * 1.3)); rows = math.ceil(len(pick) / cols)
    m = bpy.data.materials.new('w'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (.78, .78, .78, 1); b.inputs['Roughness'].default_value = 1; b.inputs['Specular IOR Level'].default_value = 0
    for n, i in enumerate(pick):
        try: o = model(i)
        except Exception as e:
            import traceback; say('FAILED', IDS[i], repr(e), traceback.format_exc().splitlines()[-3].strip()); continue
        o.data.materials.clear(); o.data.materials.append(m); o.rotation_euler = (0, 0, rad(-20)); X, Z = (n % cols) * 1.5, (rows - 1 - n // cols) * 1.75; o.location = (X, 0, Z)
        q = box(1.05, 1.05, .1, (X, 0, Z - .05)); q.data.materials.append(m)
    w = box(cols * 1.5 + 20, .1, rows * 1.75 + 20, ((cols - 1) * .75, 1.5, (rows - 1) * .875)); w.data.materials.append(m)
    s.world.node_tree.nodes['Background'].inputs[1].default_value = .10; s.world.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1)
    for k, soft, rot in ((2.5, 14, (52, 0, -38)), (.35, 60, (75, 0, 50))): L = bpy.data.lights.new('l', 'SUN'); L.energy = k; L.angle = rad(soft); lo = bpy.data.objects.new('l', L); lo.rotation_euler = [rad(a) for a in rot]; s.collection.objects.link(lo)
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = max(cols * 1.5, rows * 1.75 * 1.0); co = bpy.data.objects.new('c', cam); co.location = ((cols - 1) * .75, -12, (rows - 1) * .875 + .60 + 1.4); co.rotation_euler = (rad(83.5), 0, 0); s.collection.objects.link(co); s.camera = co
    s.render.resolution_x = 240 * cols if cols > 5 else 420 * cols; s.render.resolution_y = int(s.render.resolution_x * rows * 1.75 / (cols * 1.5)); cam.sensor_fit = 'HORIZONTAL'; cam.ortho_scale = cols * 1.5; s.render.filepath = os.path.join(OUT, 'sculptures.png'); bpy.ops.render.render(write_still=True); say('sheet done')

if __name__ == '__main__' and ARGS[0] == 'bake':
    # the room itself, from the other script, with the same three lamps
    src = open(os.path.join(HERE, 'enfilade.py'), encoding='utf8').read().split("if MODE == 'still':")[0]; E = {'__file__': os.path.join(HERE, 'enfilade.py'), '__name__': 'room'}; sys.argv = ['x', '--', 'none', 'laylight']; exec(compile(src, 'enfilade.py', 'exec'), E)
    s = setup(320); s.cycles.use_adaptive_sampling = False; P = E['panels'](); mat = E['white'](); full = E['mesh_room'](P, mat)
    for i in (-2, -1, 0, 1, 2): o = bpy.data.objects.new(f'r{i}', full); o.location = (0, i * E['PITCH'], 0); s.collection.objects.link(o)
    E['lamp'](0, (1, 0, 0), 'laylight', 0); E['lamp'](-E['PITCH'], (0, 1, 0), 'laylight', -1); E['lamp'](E['PITCH'], (0, 0, 1), 'laylight', 1)
    pw, ph, px, py = E['PLINTH']; pick = [IDS.index(a) for a in ARGS[1:]] or list(range(32))
    for i in pick:
        t = time.time(); o = model(i); o.data.transform(Matrix.Translation((px, py, ph)) @ Matrix.Rotation(rad(-20), 4, 'Z'))
        block = fine(box(pw, pw, ph - .008, (px, py, ph / 2 + .004), bev=.008, seg=1), .055); block.data.polygons.foreach_set('use_smooth', [False] * len(block.data.polygons)); n0 = len(o.data.polygons)
        bm = bmesh.new(); bm.from_mesh(o.data); bm.from_mesh(block.data); drop(o); drop(block); o = of(bm); o.data.materials.clear(); o.data.materials.append(mat)
        smooth = np.zeros(len(o.data.polygons), bool); smooth[:n0] = True; o.data.polygons.foreach_set('use_smooth', smooth); o.data.set_sharp_from_angle(angle=rad(38))
        a = o.data.color_attributes.new('L', 'FLOAT_COLOR', 'CORNER'); o.data.color_attributes.active_color = a; o.data.color_attributes.render_color_index = 0
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS')
        me = o.data; me.calc_loop_triangles(); nl = len(me.loops); C = np.empty(nl * 4, np.float32); me.color_attributes['L'].data.foreach_get('color', C); V = np.empty(nl, np.int32); me.loops.foreach_get('vertex_index', V); N = np.empty(nl * 3, np.float32); me.corner_normals.foreach_get('vector', N)
        co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); T = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', T)
        np.savez(os.path.join(OUT, 'sculpt', IDS[i] + '.npz'), co=co.reshape(-1, 3), loopv=V, col=C.reshape(-1, 4)[:, :3], nor=N.reshape(-1, 3), tri=T.reshape(-1, 3)); drop(o); say(f'   baked {IDS[i]} in {time.time() - t:.1f} s')

if __name__ == '__main__' and ARGS[0] == 'pack':
    # corners -> vertices, a light smoothing of what is left of the noise, then small whole numbers, differences, gzip
    import json, gzip
    dst = os.path.join(os.path.dirname(HERE), 'assets', 'home', 'sculpt'); os.makedirs(dst, exist_ok=True); man = {}; total = 0; SCALE = 2.2
    for i, name in enumerate(IDS):
        f = os.path.join(OUT, 'sculpt', name + '.npz')
        if not os.path.exists(f): continue
        z = np.load(f); q = np.round(z['nor'] * 5).astype(np.int64) + 8; key = z['loopv'].astype(np.int64) * 8000 + q[:, 0] * 400 + q[:, 1] * 20 + q[:, 2]
        u, inv = np.unique(key, return_inverse=True); n = len(u); cnt = np.bincount(inv, minlength=n)[:, None]
        col = np.stack([np.bincount(inv, z['col'][:, c], n) for c in range(3)], 1) / cnt; nor = np.stack([np.bincount(inv, z['nor'][:, c], n) for c in range(3)], 1); nor /= np.maximum(1e-6, np.linalg.norm(nor, axis=1))[:, None]
        pos = np.zeros((n, 3)); pos[inv] = z['co'][z['loopv']]; tri = inv[z['tri']]; tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
        e = np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
        dark = col.sum(1) < .012                                          # corners that ended up inside another part
        for _ in range(12):
            w = (~dark[e[:, 1]]).astype(float); W = np.bincount(e[:, 0], w, n); A = np.stack([np.bincount(e[:, 0], w * col[e[:, 1], c], n) for c in range(3)], 1); hit = dark & (W > 0); col[hit] = A[hit] / W[hit][:, None] * .82; dark = dark & ~hit
        for _ in range(3):
            d = np.abs(col[e[:, 0]] - col[e[:, 1]]).sum(1) / (col[e[:, 0]].sum(1) + .02); w = np.exp(-(d / .16) ** 2) * np.clip((nor[e[:, 0]] * nor[e[:, 1]]).sum(1), 0, 1); W = 1.2 + np.bincount(e[:, 0], w, n)
            col = (col * 1.2 + np.stack([np.bincount(e[:, 0], w * col[e[:, 1], c], n) for c in range(3)], 1)) / W[:, None]
        lo, hi = pos.min(0), pos.max(0); g = np.clip((pos - lo) / (hi - lo) * 1023, 0, 1023).astype(np.int64)
        def spread(v): v = (v | v << 16) & 0x30000ff; v = (v | v << 8) & 0x300f00f; v = (v | v << 4) & 0x30c30c3; return (v | v << 2) & 0x9249249
        m = spread(g[:, 0]) | spread(g[:, 1]) << 1 | spread(g[:, 2]) << 2; tri = tri[np.argsort(m[tri].min(1), kind='stable')]
        _, first = np.unique(tri.ravel(), return_index=True); order = tri.ravel()[np.sort(first)]; back = np.full(n, -1); back[order] = np.arange(len(order)); idx = back[tri].ravel(); n = len(order); assert n < 65536
        P = np.round((pos[order] - lo) / (hi - lo) * 65535).astype(np.uint16); C = np.round(np.sqrt(np.clip(col[order] / SCALE, 0, 1)) * 255).astype(np.uint8); N = np.round(nor[order] * 127).astype(np.int8)
        top = np.maximum.accumulate(np.concatenate([[0], idx[:-1]])); dlt = (top + 1 - idx).astype(np.uint16)
        dif = lambda a: np.diff(a, axis=0, prepend=a[:1] * 0).T.copy()
        raw = dif(P).astype('<u2').tobytes() + dlt.astype('<u2').tobytes() + dif(C).astype(np.uint8).tobytes() + dif(N).astype(np.int8).tobytes(); b = gzip.compress(raw, 9); open(os.path.join(dst, name + '.bin'), 'wb').write(b); total += len(b)
        # y up, the walk along -z
        man[name] = dict(n=int(n), t=int(len(idx)), lo=[round(float(v), 5) for v in lo], hi=[round(float(v), 5) for v in hi]); say(f'{name:13s} {n:6d} v {len(idx) // 3:6d} t {len(b) / 1024:6.0f} KB')
    json.dump(dict(scale=SCALE, at=man), open(os.path.join(dst, 'index.json'), 'w')); say('packed', len(man), f'{total / 1048576:.2f} MB')
