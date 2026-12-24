# The perfume bottle for RESPRAY's 1994 design: fluted glass, a rose liquid, a cut crystal stopper.
#   node tools/blend.mjs tools/respray-bottle.py -- <out.png> [samples] [scale]
import bpy, bmesh, math, sys
from mathutils import Vector
args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = args[0] if args else 'bottle.png'; SAMPLES = int(args[1]) if len(args) > 1 else 220; SCALE = int(args[2]) if len(args) > 2 else 100
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene

def rgb(h, k=1.0):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]; return [((v / 12.92) if v <= .04045 else ((v + .055) / 1.055) ** 2.4) * k for v in c] + [1]
def mat(name, **kw):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    for k, v in kw.items(): b.inputs[k.replace('_', ' ')].default_value = v
    return m, m.node_tree, b
def lathe(name, prof, seg, flutes=0, depth=0.0, m=None, fade=(0, 9), flat=False):
    """spin a profile of (radius, height); flutes press half-round ribs into the outside"""
    bm = bmesh.new(); rows = []
    for r, z in prof:
        row = []
        for i in range(seg):
            a = i / seg * math.tau; k = 1.0
            if flutes and r > .05:
                f = min(1, max(0, (z - fade[0]) / .12)) * min(1, max(0, (fade[1] - z) / .16)); k = 1 - depth * f * (1 - abs(math.sin(a * flutes / 2))) ** 1.0
            row.append(bm.verts.new((math.cos(a) * r * k, math.sin(a) * r * k, z)))
        rows.append(row)
    for a, b in zip(rows, rows[1:]):
        for i in range(seg): bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
    if prof[0][0] > 1e-4: bm.faces.new(list(reversed(rows[0])))
    if prof[-1][0] > 1e-4: bm.faces.new(rows[-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); S.collection.objects.link(o)
    for p in me.polygons: p.use_smooth = not flat
    if m: me.materials.append(m)
    return o
def curve(pts, n=10):
    """a soft profile through the points"""
    out = []
    for i in range(len(pts) - 1):
        p0 = Vector(pts[max(0, i - 1)]); p1 = Vector(pts[i]); p2 = Vector(pts[i + 1]); p3 = Vector(pts[min(len(pts) - 1, i + 2)])
        for k in range(n):
            t = k / n; out.append(tuple(.5 * ((2 * p1) + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3)))
    return out + [tuple(pts[-1])]

glass, _, _ = mat('glass', Base_Color=(1, .985, .975, 1), Roughness=0.0, IOR=1.47, Transmission_Weight=1.0)
crystal, _, _ = mat('crystal', Base_Color=(1, .97, .96, 1), Roughness=0.0, IOR=1.62, Transmission_Weight=1.0)
juice, jt, _ = mat('juice', Base_Color=(1, .93, .9, 1), Roughness=0.0, IOR=1.36, Transmission_Weight=1.0)
v = jt.nodes.new('ShaderNodeVolumeAbsorption'); v.inputs['Color'].default_value = rgb('#ff7a72'); v.inputs['Density'].default_value = 1.9
jt.links.new(v.outputs[0], jt.nodes['Material Output'].inputs['Volume'])
gold, _, _ = mat('gold', Base_Color=rgb('#e8b98c'), Metallic=1.0, Roughness=.16)
floor, _, _ = mat('floor', Base_Color=rgb('#2b0a22'), Roughness=.3, Specular_IOR_Level=.5)
wall, _, _ = mat('wall', Base_Color=rgb('#431538'), Roughness=.9)

X = 1.38
grp = bpy.data.objects.new('bottle', None); S.collection.objects.link(grp); grp.location = (X, 0, 0); grp.rotation_euler = (0, 0, .13)
body = lathe('body', [(.0001, .02)] + [(.60, 0), (.655, .012), (.69, .05), (.70, .10)] + [(.70, z / 40 * 1.62 + .14) for z in range(0, 41)] + curve([(.70, 1.80), (.675, 1.90), (.58, 1.985), (.40, 2.035), (.255, 2.07), (.235, 2.14), (.235, 2.2)], 8) + [(.0001, 2.2)], 440, 22, .085, glass, (.06, 1.9))
core = lathe('core', [(.0001, .20), (.46, .20), (.50, .215), (.525, .26), (.53, .32), (.53, 1.46), (.0001, 1.46)], 128, m=juice)
air = lathe('air', [(.0001, 1.462)] + [(.53, 1.462), (.53, 1.72)] + curve([(.53, 1.74), (.50, 1.83), (.38, 1.92), (.20, 1.965), (.13, 2.0), (.13, 2.19)], 6) + [(.0001, 2.19)], 128, m=glass); [p.flip() for p in air.data.polygons]
collar = lathe('collar', [(.245, 2.15), (.292, 2.15), (.302, 2.16), (.302, 2.235), (.292, 2.245), (.27, 2.25), (.27, 2.262), (.292, 2.27), (.302, 2.28), (.302, 2.318), (.292, 2.328), (.12, 2.328)], 160, m=gold)
stop = lathe('stopper', [(.0001, 2.33), (.17, 2.33), (.21, 2.36), (.36, 2.50), (.43, 2.66), (.41, 2.80), (.30, 2.93), (.19, 2.975), (.0001, 2.975)], 14, m=crystal, flat=True)
for o in (body, core, air, collar, stop): o.parent = grp

bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, 0)); bpy.context.object.data.materials.append(floor)
bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 5.2, 0), rotation=(math.pi / 2, 0, 0)); bpy.context.object.data.materials.append(wall)
def area(loc, at, sx, sy, power, col, spread=math.pi):
    l = bpy.data.lights.new('a', 'AREA'); l.shape = 'RECTANGLE'; l.size = sx; l.size_y = sy; l.energy = power; l.color = rgb(col)[:3]; l.spread = spread
    o = bpy.data.objects.new('a', l); S.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o
area((X - 2.6, -1.2, 2.2), (X, 0, 1.2), .5, 3.4, 120, '#ffe9dd')
area((X + 2.3, .7, 1.9), (X, 0, 1.2), .28, 3.2, 95, '#ffc9d8')
area((X + .1, 2.6, 1.5), (X, 0, 1.25), 1.5, 2.6, 74, '#ffb59a')
area((X, -.4, 5.2), (X, 0, 0), 1.6, 1.0, 85, '#fff1ea')
area((X - .6, 3.2, 3.4), (X - .35, 5.2, 1.75), 1.5, 1.5, 66, '#ff9db0', 2.2)
w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = rgb('#1c0713'); w.node_tree.nodes['Background'].inputs[1].default_value = .6

cam = bpy.data.cameras.new('c'); cam.lens = 55.5; cam.sensor_width = 36; co = bpy.data.objects.new('c', cam); S.collection.objects.link(co); S.camera = co
co.location = (0, -9.7, 1.95); co.rotation_euler = (Vector((0, 0, 1.3)) - co.location).to_track_quat('-Z', 'Y').to_euler(); cam.dof.use_dof = True; cam.dof.focus_distance = 9.75; cam.dof.aperture_fstop = 1.1
R = S.render; R.engine = 'CYCLES'; R.resolution_x = 1620; R.resolution_y = 1080; R.resolution_percentage = SCALE; R.filepath = OUT; R.image_settings.file_format = 'PNG'
C = S.cycles; C.samples = SAMPLES; C.use_adaptive_sampling = True; C.adaptive_threshold = .02; C.use_denoising = True; C.max_bounces = 18; C.transmission_bounces = 15; C.glossy_bounces = 8; C.transparent_max_bounces = 16; C.caustics_refractive = True; C.caustics_reflective = False; C.blur_glossy = .3; C.sample_clamp_indirect = 6
try:
    P = bpy.context.preferences.addons['cycles'].preferences
    for t in ('OPTIX', 'CUDA'):
        try: P.compute_device_type = t; P.get_devices(); [setattr(d, 'use', d.type == t) for d in P.devices]; C.device = 'GPU'; break
        except Exception: pass
except Exception as e: print('cpu', e)
S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.view_settings.exposure = .15
bpy.ops.render.render(write_still=True); print('done', OUT)
