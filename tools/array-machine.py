# The machine of ARRAY, path traced: every pad up, every pad down, and the light of one single lit pad.
# Geometry comes from src/rooms/array/plan.json, the same file the page takes its hit areas from. y runs down the plate, z towards the eye.
#   node tools/blend.mjs tools/array-machine.py -- <folder> [desk|phone|both] [pixels per pad] [samples] [passes: udg]
import bpy, bmesh, math, sys, os, json
from mathutils import Vector
args = sys.argv[sys.argv.index('--') + 1:]; OUT = args[0]; WHICH = args[1] if len(args) > 1 else 'both'; PPU = float(args[2]) if len(args) > 2 else 96; SAMPLES = int(args[3]) if len(args) > 3 else 96; PASS = args[4] if len(args) > 4 else 'udg'
PLAN = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'rooms', 'array', 'plan.json'))); TILT = math.radians(PLAN['tilt'])
UP, DOWN, THICK = .30, .12, 1.0

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; R = S.render; R.engine = 'CYCLES'; C = S.cycles; C.samples = SAMPLES; C.use_adaptive_sampling = True; C.adaptive_threshold = .015; C.use_denoising = True; C.max_bounces = 7; C.sample_clamp_indirect = 4
    P = bpy.context.preferences.addons['cycles'].preferences
    for t in ('OPTIX', 'CUDA'):
        try: P.compute_device_type = t; P.get_devices(); [setattr(d, 'use', d.type == t) for d in P.devices]; C.device = 'GPU'; break
        except Exception: pass
    return S
def mat(name, c, rough=.5, metal=0.0, coat=0.0, sss=0.0, grain=0.0, hollow=0.0, spec=.5):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Coat Weight'].default_value = coat; b.inputs['Specular IOR Level'].default_value = spec
    if sss: b.inputs['Subsurface Weight'].default_value = sss; b.inputs['Subsurface Radius'].default_value = (1, 1, 1); b.inputs['Subsurface Scale'].default_value = .12
    if grain:
        tc = t.nodes.new('ShaderNodeTexCoord'); n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 46; n.inputs['Detail'].default_value = 2; bp = t.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = grain; bp.inputs['Distance'].default_value = .01
        t.links.new(tc.outputs['Object'], n.inputs['Vector']); t.links.new(n.outputs[0], bp.inputs['Height']); t.links.new(bp.outputs[0], b.inputs['Normal'])
        if hollow:   # a finger-shaped hollow, drawn with the light only: the mesh stays flat, so there is no crease
            sq = t.nodes.new('ShaderNodeVectorMath'); sq.operation = 'MULTIPLY'; sq.inputs[1].default_value = (1, 1, 0); dt = t.nodes.new('ShaderNodeVectorMath'); dt.operation = 'DOT_PRODUCT'; h2 = t.nodes.new('ShaderNodeBump'); h2.inputs['Strength'].default_value = 1; h2.inputs['Distance'].default_value = hollow
            t.links.new(tc.outputs['Object'], sq.inputs[0]); t.links.new(sq.outputs[0], dt.inputs[0]); t.links.new(sq.outputs[0], dt.inputs[1]); t.links.new(dt.outputs['Value'], h2.inputs['Height']); t.links.new(h2.outputs[0], bp.inputs['Normal'])
    return m
def link(o, parent=None): bpy.context.scene.collection.objects.link(o); return o
def rounded(x, y, w, h, r, n=8):
    pts = []
    for cx, cy, a0 in ((x + w - r, y + r, -90), (x + w - r, y + h - r, 0), (x + r, y + h - r, 90), (x + r, y + r, 180)):
        for k in range(n + 1): a = math.radians(a0 + 90 * k / n); pts.append((cx + math.cos(a) * r, -(cy + math.sin(a) * r)))
    return pts
def circle(x, y, r, n=40): return [(x + math.cos(k / n * math.tau) * r, -(y + math.sin(k / n * math.tau) * r)) for k in range(n)]
def plate(name, loops, z0, z1, bevel, m):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'; cu.extrude = (z1 - z0) / 2 - bevel; cu.bevel_depth = bevel; cu.bevel_resolution = 3; cu.offset = -bevel
    for l in loops:
        s = cu.splines.new('POLY'); s.points.add(len(l) - 1); s.use_cyclic_u = True
        for p, q in zip(s.points, l): p.co = (*q, 0, 1)
    cu.materials.append(m); o = bpy.data.objects.new(name, cu); o.location.z = (z0 + z1) / 2; return link(o)
def cap(name, w, h, r, height, edge, dish, m, n=18):
    """a soft key: rounded outline, rolled edge, slightly hollow top; its origin sits on the rim of the top"""
    bm = bmesh.new(); base = rounded(-w / 2, -h / 2, w, h, r, 10); k = len(base); rings = []
    prof = [(-height, 0)] + [(-edge + edge * math.sin(a), edge * (1 - math.cos(a))) for a in [math.pi / 2 * i / 7 for i in range(8)]]
    for z, inset in prof:
        rr = max(.012, r - inset); rings.append([bm.verts.new((px, py, z)) for px, py in rounded(-w / 2 + inset, -h / 2 + inset, w - 2 * inset, h - 2 * inset, rr, 10)])
    for f in (.93, .8, .6, .35, .12): rings.append([bm.verts.new((v.co.x * f, v.co.y * f, -dish * (1 - f ** 2) ** 1.0)) for v in rings[8]])
    for a, b in zip(rings, rings[1:]):
        for i in range(k): bm.faces.new((a[i], a[(i + 1) % k], b[(i + 1) % k], b[i]))
    bm.faces.new(rings[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(m)
    for p in me.polygons: p.use_smooth = True
    return me
def lathe(name, prof, m, seg=128, knurl=0, depth=0.0, lo=9, hi=-9):
    bm = bmesh.new(); rows = []
    for r, z in prof: rows.append([bm.verts.new((math.cos(a) * r * k, math.sin(a) * r * k, z)) for a, k in ((i / seg * math.tau, (1 - depth * (.5 + .5 * math.cos(i / seg * math.tau * knurl)) if knurl and lo <= z <= hi else 1)) for i in range(seg))])
    for a, b in zip(rows, rows[1:]):
        for i in range(seg): bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
    bm.faces.new(rows[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); me.materials.append(m)
    for p in me.polygons: p.use_smooth = True
    return me
def put(me, x, y, z): o = bpy.data.objects.new(me.name, me); o.location = (x, -y, z); return link(o)
def camera(S, x, y, w, h, ppu):
    """an orthographic eye, tilted towards the front edge: a plate point (x, y, z) lands on (x, y cos - z sin)"""
    c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.clip_end = 200; o = link(bpy.data.objects.new('c', c)); S.camera = o; o.rotation_euler = (TILT, 0, 0)
    sx, sy = x + w / 2, y + h / 2; o.location = Vector((sx, 0, 0)) + Vector((0, math.cos(TILT), math.sin(TILT))) * -sy + Vector((0, -math.sin(TILT), math.cos(TILT))) * 60
    S.render.resolution_x = round(w * ppu); S.render.resolution_y = round(h * ppu); c.ortho_scale = max(w, h); c.sensor_fit = 'HORIZONTAL' if w >= h else 'VERTICAL'
def shoot(S, name, **k): S.render.filepath = os.path.join(OUT, name); bpy.ops.render.render(write_still=True); print('RAY', name, S.render.resolution_x, S.render.resolution_y)

def build(L, whole=True):
    M = {'body': mat('body', (.72, .725, .74), .46, grain=.10), 'case': mat('case', (.60, .605, .62), .5, grain=.08), 'pad': mat('pad', (.82, .825, .835), .5, sss=.35, grain=.05, hollow=.16), 'key': mat('key', (.66, .665, .68), .42, grain=.05, hollow=.045), 'play': mat('play', (.92, .10, .016), .4, grain=.05, hollow=.045), 'knob': mat('knob', (.050, .052, .057), .34, grain=.05), 'well': mat('well', (.05, .05, .054), .8), 'glass': mat('glass', (.004, .0045, .005), .22, spec=.12), 'lens': mat('lens', (.45, .45, .46), .3)}
    p = L['pads']; pads = []; keys = []; holes = []
    for r in range(p['ny']):
        for c in range(p['nx']): holes.append(rounded(p['x'] + c * p['px'] + (p['px'] - p['sx']) / 2 - .035, p['y'] + r * p['py'] + (p['py'] - p['sy']) / 2 - .035, p['sx'] + .07, p['sy'] + .07, .16))
    me = cap('pad', p['sx'], p['sy'], .13, .6, .10, 0, M['pad'])
    for r in range(p['ny']):
        for c in range(p['nx']): pads.append(put(me, p['x'] + (c + .5) * p['px'], p['y'] + (r + .5) * p['py'], UP))
    if whole:
        for k in L['keys']:
            holes.append(rounded(k['x'] - .035, k['y'] - .035, k['w'] + .07, k['h'] + .07, .2)); o = put(cap(k['id'], k['w'], k['h'], .17, .5, .07, 0, M['play' if k['id'] == 'play' else 'key']), k['x'] + k['w'] / 2, k['y'] + k['h'] / 2, .24); keys.append(o)
        d = L['display']; holes.append(rounded(*d, .2)); g = plate('glass', [rounded(d[0] - .1, d[1] - .1, d[2] + .2, d[3] + .2, .2)], -.2, -.05, .001, M['glass'])
        if L['grille']:
            x, y, nx, ny, s, r = L['grille']; holes += [circle(x + i * s, y + j * s, r, 20) for i in range(nx) for j in range(ny)]
        for r in range(p['ny']):
            y = p['y'] + (r + .5) * p['py']; m = L['mutes']; holes.append(circle(m['x'], y, m['r'] + .025)); put(lathe('mute', [(m['r'], -.2), (m['r'], .03), (m['r'] - .012, .055), (m['r'] - .04, .07), (.03, .062)], M['pad'], 48), m['x'], y, 0)
        for c in range(p['nx']): x = p['x'] + (c + .5) * p['px']; holes.append(circle(x, L['leds']['y'], L['leds']['r'] + .012, 24)); put(lathe('led', [(L['leds']['r'], -.1), (L['leds']['r'], -.012), (L['leds']['r'] * .7, .004), (.01, .008)], M['lens'], 32), x, L['leds']['y'], 0)
        K = L['kr']; kn = lathe('knob', [(K, -.1), (K, .30), (K * .985, .345), (K * .95, .375), (K * .90, .385), (K * .86, .378), (K * .55, .362), (.02, .355)], M['knob'], 288, 48, .03, .0, .31)
        for k in L['knobs']: put(kn, k['x'], k['y'], 0); plate('ring', [circle(k['x'], k['y'], K * 1.09, 64)], -.004, .006, .002, M['well'])
        plate('top', [rounded(0, 0, L['w'], L['h'], L['r'], 16)] + holes, -.34, 0, .032, M['body'])
        plate('case', [rounded(.05, .05, L['w'] - .1, L['h'] - .1, L['r'] - .04, 16)], -THICK, -.375, .05, M['case'])
        plate('floor', [rounded(.1, .1, L['w'] - .2, L['h'] - .2, L['r'] - .1)], -.45, -.33, .001, M['well'])
    else:
        x0, y0 = p['x'] - .6, p['y'] - .6; w, h = p['nx'] * p['px'] + 1.2, p['ny'] * p['py'] + 1.2
        plate('top', [rounded(x0, y0, w, h, .1)] + holes, -.34, 0, .032, M['body']); plate('floor', [rounded(x0, y0, w, h, .1)], -.45, -.33, .001, M['well'])
    return pads, keys, M

def light(S, L):
    cx, cy = L['w'] / 2, -L['h'] / 2
    def area(x, y, z, sx, sy, e, c=(1, 1, 1)):
        l = bpy.data.lights.new('a', 'AREA'); l.shape = 'RECTANGLE'; l.size = sx; l.size_y = sy; l.energy = e; l.color = c; o = link(bpy.data.objects.new('a', l)); o.location = (cx + x, cy + y, z); o.rotation_euler = (Vector((cx, cy, 0)) - o.location).to_track_quat('-Z', 'Y').to_euler()
    area(-13, 13, 25, 15, 11, 6400, (1, .985, .965)); area(17, 6, 15, 5, 16, 700, (.93, .96, 1)); area(0, -22, 14, 26, 5, 420)
    w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.93, .955, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .34
    f = bpy.data.meshes.new('t'); f.from_pydata([(-60, -60, 0), (90, -60, 0), (90, 60, 0), (-60, 60, 0)], [], [(0, 1, 2, 3)]); o = link(bpy.data.objects.new('t', f)); o.location.z = -THICK - .07; o.is_shadow_catcher = True
    S.view_settings.view_transform = 'Standard'; S.view_settings.look = 'None'; S.view_settings.exposure = 0

cosT, sinT = math.cos(TILT), math.sin(TILT)
for kind in (['desk', 'phone'] if WHICH == 'both' else [WHICH]):
    L = PLAN[kind]
    if 'u' in PASS or 'd' in PASS:
        S = reset(); pads, keys, M = build(L); light(S, L); S.render.film_transparent = True; S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'; x, y, w, h = L['frame']; camera(S, x, y, w, h, PPU)
        if 'u' in PASS: shoot(S, kind + '-up.png')
        for o in pads: o.location.z = DOWN
        for o in keys: o.location.z = .10
        if 'd' in PASS: shoot(S, kind + '-down.png')
    if 'g' in PASS:
        n = PLAN['glow'] + 2; G = json.loads(json.dumps(L)); G['pads'].update({'x': 0, 'y': 0, 'nx': n, 'ny': n}); S = reset(); S.cycles.samples = SAMPLES * 3; pads, keys, M = build(G, False)
        w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = 0
        lit = pads[n * n // 2]; me = lit.data.copy(); lit.data = me; m = bpy.data.materials.new('lit'); m.use_nodes = True; t = m.node_tree; N = t.nodes; b = N['Principled BSDF']; b.inputs['Base Color'].default_value = (.5, .5, .5, 1); b.inputs['Roughness'].default_value = .5; b.inputs['Specular IOR Level'].default_value = 0
        # light comes through silicone: strongest over the lamp, weaker towards the rim, and out of the sides
        tc = N.new('ShaderNodeTexCoord'); ln = N.new('ShaderNodeVectorMath'); ln.operation = 'MULTIPLY'; ln.inputs[1].default_value = (1 / G['pads']['sx'], 1 / G['pads']['sy'], 0); le = N.new('ShaderNodeVectorMath'); le.operation = 'LENGTH'; rp = N.new('ShaderNodeValToRGB'); e = rp.color_ramp.elements; rp.color_ramp.interpolation = 'EASE'; e[0].position = .08; e[0].color = (1, 1, 1, 1); e[1].position = .62; e[1].color = (.40, .40, .40, 1)
        t.links.new(tc.outputs['Object'], ln.inputs[0]); t.links.new(ln.outputs[0], le.inputs[0]); t.links.new(le.outputs['Value'], rp.inputs[0]); t.links.new(rp.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = 1; me.materials.clear(); me.materials.append(m)
        k = PLAN['glow']; px, py = G['pads']['px'], G['pads']['py']; camera(S, px, py * cosT, k * px, k * py * cosT, PPU); S.view_settings.view_transform = 'Standard'; S.render.film_transparent = False; S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'BW'; S.render.image_settings.color_depth = '8'
        for tag, z in (('up', UP), ('down', DOWN)): lit.location.z = z; shoot(S, kind + '-glow-' + tag + '.png')
