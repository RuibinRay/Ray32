# The spray gun of RESPRAY: trigger out, trigger in, and a mask of the cup so the room can fill it with any paint.
#   node tools/blend.mjs tools/respray-gun.py -- <folder> [samples] [scale]
import bpy, bmesh, math, sys, os
from mathutils import Vector, Matrix, Euler
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = args[0] if args else '.'; SAMPLES = int(args[1]) if len(args) > 1 else 96; SCALE = int(args[2]) if len(args) > 2 else 100
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene
root = bpy.data.objects.new('gun', None); S.collection.objects.link(root)
def mat(name, c, metal=0.0, rough=.3, coat=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough; b.inputs['Coat Weight'].default_value = coat; return m
satin = mat('satin', (.80, .81, .83), 1, .27); chrome = mat('chrome', (.92, .92, .94), 1, .09); brass = mat('brass', (.92, .66, .33), 1, .2); black = mat('black', (.018, .019, .022), 0, .38, .3); rubber = mat('rubber', (.03, .032, .036), 0, .55); cupm = mat('cup', (.93, .93, .93), 0, .22, .6)
def add(me, m, smooth=True, bevel=0, parent=root):
    o = bpy.data.objects.new(me.name, me); S.collection.objects.link(o); me.materials.append(m); o.parent = parent
    for p in me.polygons: p.use_smooth = smooth
    if bevel: b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 4; b.limit_method = 'ANGLE'; b.angle_limit = .6; o.modifiers.new('n', 'WEIGHTED_NORMAL')
    return o
def lathe(prof, seg, m, axis='x', at=(0, 0, 0), knurl=0, depth=0.0, lo=-99, hi=99, bevel=0.0, smooth=True, tilt=0.0):
    bm = bmesh.new(); rows = []
    for t, r in prof:
        row = []
        for i in range(seg):
            a = i / seg * math.tau; k = 1 - depth * (.5 + .5 * math.cos(a * knurl)) if knurl and lo <= t <= hi else 1; c, s = math.cos(a) * r * k, math.sin(a) * r * k
            row.append(bm.verts.new((t, c, s) if axis == 'x' else (c, s, t)))
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for i in range(seg): bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
    bm.faces.new(rows[0]); bm.faces.new(rows[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('lathe'); bm.to_mesh(me); bm.free(); o = add(me, m, smooth, bevel); o.location = at; o.rotation_euler = (0, tilt, 0)
    if smooth and not bevel: o.modifiers.new('e', 'EDGE_SPLIT').split_angle = .55
    return o
def box(cx, cy, cz, sx, sy, sz, m, bevel=.2, taper=1.0, parent=root):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        k = taper if v.co.x < 0 else 1; v.co = Vector((cx + v.co.x * sx, cy + v.co.y * sy * k, cz + v.co.z * sz * k))
    me = bpy.data.meshes.new('box'); bm.to_mesh(me); bm.free(); return add(me, m, True, bevel, parent)
def sweep(pts, rx, ry, m, seg=40, steps=40, parent=root, power=2.0, caps=True):
    """an oval (or squarer) section carried along a smooth line in the xz plane; rx, ry may change along the way"""
    P = [Vector((p[0], 0, p[1])) for p in pts]; bm = bmesh.new(); rows = []; n = len(P) - 1
    def at(u):
        i = min(n - 1, int(u * n)); t = u * n - i; a, b, c, d = P[max(0, i - 1)], P[i], P[i + 1], P[min(n, i + 2)]; return .5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
    for k in range(steps + 1):
        u = k / steps; p = at(u); d = (at(min(1, u + .01)) - at(max(0, u - .01))).normalized(); nrm = Vector((d.z, 0, -d.x)); fx = rx(u) if callable(rx) else rx; fy = ry(u) if callable(ry) else ry; row = []
        for i in range(seg):
            a = i / seg * math.tau; c, s = math.cos(a), math.sin(a); e = 2 / power; row.append(bm.verts.new(p + nrm * (math.copysign(abs(c) ** e, c) * fx) + Vector((0, math.copysign(abs(s) ** e, s) * fy, 0))))
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for i in range(seg): bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
    if caps: bm.faces.new(rows[0]); bm.faces.new(rows[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new('sweep'); bm.to_mesh(me); bm.free(); return add(me, m, True, 0, parent)

lathe([(-5.15, .30), (-5.05, .52), (-4.88, .60), (-4.86, 1.16), (-4.62, 1.36), (-4.25, 1.42)], 96, chrome)
for s in (1, -1): o = box(-5.02, 0, s * 1.06, 1.35, .74, .62, chrome, .16, .72); o.rotation_euler = (0, s * -.12, 0)
lathe([(-4.27, 1.50), (-4.2, 1.60), (-3.38, 1.60), (-3.3, 1.50)], 168, black, knurl=28, depth=.055, lo=-4.21, hi=-3.37)
lathe([(-3.32, 1.28), (-2.95, 1.30), (-2.5, 1.12), (-1.9, 1.02), (-1.2, 1.0), (2.6, 1.0), (3.1, .93), (3.3, .8)], 96, satin)
sweep([(-2.2, .18), (-.8, .28), (1.2, .22), (2.7, -.05)], lambda u: .98 + .16 * math.sin(u * 3.14), .92, satin, power=3.2)
sweep([(1.75, .2), (2.35, -1.3), (2.75, -3.3), (3.35, -5.5), (4.05, -7.6)], lambda u: 1.12 - .16 * math.sin(u * 6.6) * (1 - u) + .05 * u, lambda u: .80 - .06 * math.sin(u * 3.1), satin, seg=56, steps=60, power=2.7)
lathe([(-.1, .92), (.12, 1.0), (.42, 1.0), (.5, .9)], 72, chrome, 'z', (4.16, 0, -8.0), tilt=-.3)
lathe([(-.55, .62), (-.5, .68), (.02, .68), (.1, .62)], 6, brass, 'z', (4.25, 0, -8.22), bevel=.05, tilt=-.3); lathe([(-.8, .40), (.9, .40)], 48, chrome, 'z', (4.42, 0, -8.8), tilt=-.3)
sweep([(4.5, -9.1), (4.85, -10.2), (5.7, -11.4), (7.2, -12.3), (9.2, -12.8), (12, -13)], .46, .46, rubber, seg=36, steps=60)
lathe([(3.25, .44), (3.45, .44), (3.5, .60), (3.62, .66), (4.75, .66), (4.9, .56)], 120, black, at=(0, 0, .42), knurl=20, depth=.09, lo=3.55, hi=4.8)
lathe([(3.0, .32), (3.2, .32), (3.24, .46), (3.32, .50), (4.0, .50), (4.1, .42)], 96, brass, at=(0, 0, -.72), knurl=18, depth=.08, lo=3.3, hi=4.02)
lathe([(.85, .74), (1.55, .74), (1.6, .80), (1.9, .80)], 64, satin, 'z', (-1.25, 0, 0)); lathe([(1.86, 1.02), (1.94, 1.1), (2.32, 1.1), (2.4, 1.02)], 6, chrome, 'z', (-1.25, 0, 0), bevel=.06)
cup = lathe([(2.36, .84), (2.55, 1.0), (2.95, 1.75), (3.25, 2.22), (3.6, 2.40), (7.55, 2.66), (7.6, 2.66)], 128, cupm, 'z', (-1.25, 0, 0))
lathe([(7.52, 2.70), (7.56, 2.86), (8.12, 2.86), (8.24, 2.74), (8.28, 2.3), (8.36, 1.2), (8.38, .6)], 192, black, 'z', (-1.25, 0, 0), knurl=32, depth=.022, lo=7.55, hi=8.13); lathe([(8.3, .34), (8.62, .34), (8.68, .26)], 40, black, 'z', (-1.25, 0, 0))
piv = bpy.data.objects.new('pivot', None); S.collection.objects.link(piv); piv.parent = root; piv.location = (.1, 0, .62)
trig = sweep([(0, 0), (-.75, -.9), (-.98, -2.0), (-.74, -3.2), (-.95, -4.3), (-1.45, -4.85)], lambda u: .20 + .05 * (1 - u), lambda u: .50 + .1 * u, chrome, parent=piv, power=3.4); 
for y in (-1, 1): o = lathe([(-.09, .30), (.09, .30)], 40, brass, at=(.1, 0, .62)); o.rotation_euler = (0, 0, math.pi / 2); o.location = (.1, y * .97, .62)

root.rotation_euler = Euler((math.radians(4), math.radians(9), math.radians(-31)), 'XYZ')
def area(loc, sx, sy, power, col=(1, 1, 1)):
    l = bpy.data.lights.new('a', 'AREA'); l.shape = 'RECTANGLE'; l.size = sx; l.size_y = sy; l.energy = power; l.color = col; o = bpy.data.objects.new('a', l); S.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector((0, 0, -1)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
area((-9, -14, 15), 12, 4, 2600); area((15, -7, 5), 3, 16, 1500, (1, .97, .94)); area((-15, -5, -3), 3, 12, 520, (.92, .95, 1)); area((2, 10, 14), 14, 3, 1300)
w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; n = w.node_tree.nodes; bg = n['Background']; tc = n.new('ShaderNodeTexCoord'); sep = n.new('ShaderNodeSeparateXYZ'); ramp = n.new('ShaderNodeValToRGB'); mp = n.new('ShaderNodeMapRange'); mp.inputs[1].default_value = -1
w.node_tree.links.new(tc.outputs['Generated'], sep.inputs[0]); w.node_tree.links.new(sep.outputs['Z'], mp.inputs[0]); w.node_tree.links.new(mp.outputs[0], ramp.inputs[0]); w.node_tree.links.new(ramp.outputs[0], bg.inputs[0])
e = ramp.color_ramp.elements; e[0].position = .36; e[0].color = (.05, .05, .055, 1); e[1].position = .62; e[1].color = (.62, .62, .63, 1); bg.inputs[1].default_value = .8
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 21.5; co = bpy.data.objects.new('c', cam); S.collection.objects.link(co); S.camera = co; co.location = (1.3, -40, -1.3); co.rotation_euler = (math.pi / 2, 0, 0)
R = S.render; R.engine = 'CYCLES'; R.resolution_x = 480; R.resolution_y = 720; R.resolution_percentage = SCALE; R.film_transparent = True; R.image_settings.file_format = 'PNG'; R.image_settings.color_mode = 'RGBA'
C = S.cycles; C.samples = SAMPLES; C.use_adaptive_sampling = True; C.adaptive_threshold = .02; C.use_denoising = True; C.max_bounces = 8
try:
    P = bpy.context.preferences.addons['cycles'].preferences
    for t in ('OPTIX', 'CUDA'):
        try: P.compute_device_type = t; P.get_devices(); [setattr(d, 'use', d.type == t) for d in P.devices]; C.device = 'GPU'; break
        except Exception: pass
except Exception as ex: print('RAY cpu', ex)
S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.view_settings.exposure = .25
def shoot(name): R.filepath = os.path.join(OUT, name); bpy.ops.render.render(write_still=True); print('RAY', name)
from bpy_extras.object_utils import world_to_camera_view
bpy.context.view_layer.update()
for tag, p in (('nozzle', (-5.2, 0, 0)), ('cup top', (-1.25, 0, 7.5)), ('cup foot', (-1.25, 0, 2.6))): v = world_to_camera_view(S, co, root.matrix_world @ Vector(p)); print('RAY', tag, round(v.x, 4), round(1 - v.y, 4))
shoot('gun-0.png'); piv.rotation_euler = (0, math.radians(-15), 0); shoot('gun-1.png')
flat = bpy.data.materials.new('w'); flat.use_nodes = True; t = flat.node_tree; em = t.nodes.new('ShaderNodeEmission'); em.inputs[0].default_value = (1, 1, 1, 1); t.links.new(em.outputs[0], t.nodes['Material Output'].inputs[0])
dark = bpy.data.materials.new('k'); dark.use_nodes = True; t = dark.node_tree; em = t.nodes.new('ShaderNodeEmission'); em.inputs[0].default_value = (0, 0, 0, 1); t.links.new(em.outputs[0], t.nodes['Material Output'].inputs[0])
for o in S.objects:
    if o.type == 'MESH': o.data.materials[0] = flat if o == cup else dark
S.view_settings.view_transform = 'Standard'; S.view_settings.look = 'None'; S.view_settings.exposure = 0; C.samples = 24; C.use_denoising = False; shoot('gun-m.png')
