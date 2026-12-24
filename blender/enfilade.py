"""
The gallery on the homepage: one room, repeated 32 times, each lit in its own colour.

  node tools/blend.mjs blender/enfilade.py -- still cove        a colour test of a light design (cove | laylight | wash)
  node tools/blend.mjs blender/enfilade.py -- bake  cove        the light map

The trick: light adds up. Bake the room once with its own lamp in pure red, the room before in pure green and the room
after in pure blue. The three channels then hold three separate light maps, and the page can paint any room in any
colour by adding them up again: own * r + previous * g + next * b. Bounced light included.

Units are metres. z is up here; the page uses y up, with the walk along -z.
"""
import bpy, sys, os, math
import numpy as np

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
MODE = ARGS[0] if ARGS else 'still'
LIGHT = ARGS[1] if len(ARGS) > 1 else 'cove'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'blender', 'out'); os.makedirs(OUT, exist_ok=True)

W, H, D, T = 8.0, 4.4, 6.0, 0.4          # width, height, depth, wall between rooms
DW, DH = 2.4, 3.2                         # doorway
PITCH = D + T
PLINTH = (0.84, 0.50, 1.86, D - 1.08)     # width, height, where it stands (x, y). Every second room is mirrored by the page
GAP, DROP = 0.42, 0.26                    # light cove: slot round the ceiling panel, how far the panel hangs


def say(*a): print('RAY', *a, flush=True)


def clean():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    p = bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type = 'OPTIX'; p.refresh_devices()
    for d in p.devices: d.use = d.type == 'OPTIX'
    s.cycles.device = 'GPU'
    s.cycles.max_bounces = 12; s.cycles.diffuse_bounces = 12
    s.world = bpy.data.worlds.new('w'); s.world.use_nodes = True
    s.world.node_tree.nodes['Background'].inputs[1].default_value = 0
    s.view_settings.view_transform = 'Standard'
    return s


def white(name='white', albedo=0.82):
    m = bpy.data.materials.new(name); m.use_nodes = True
    n = m.node_tree.nodes; n.clear()
    d = n.new('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value = (albedo, albedo, albedo, 1)
    o = n.new('ShaderNodeOutputMaterial'); m.node_tree.links.new(d.outputs[0], o.inputs[0])
    return m


def glow(name, rgb, k):
    m = bpy.data.materials.new(name); m.use_nodes = True
    n = m.node_tree.nodes; n.clear()
    e = n.new('ShaderNodeEmission'); e.inputs[0].default_value = (*rgb, 1); e.inputs[1].default_value = k
    o = n.new('ShaderNodeOutputMaterial'); m.node_tree.links.new(e.outputs[0], o.inputs[0])
    return m


# ---------------------------------------------------------------- geometry: a list of flat panels with a place in the atlas
# each panel: corner p, edge vectors u and v (metres), so a point is p + s*u + t*v
def panels():
    x0, x1, hd = -W / 2, W / 2, DW / 2
    ci = H - DROP                        # underside of the hanging ceiling
    P = []
    def add(name, p, u, v, group): P.append(dict(name=name, p=np.array(p, float), u=np.array(u, float), v=np.array(v, float), group=group))
    add('floor', (x0, 0, 0), (W, 0, 0), (0, D, 0), 'floor')
    add('left', (x0, 0, 0), (0, D, 0), (0, 0, H), 'left')
    add('right', (x1, D, 0), (0, -D, 0), (0, 0, H), 'right')
    for name, y, s in (('near', 0, -1), ('far', D, 1)):          # end walls, normals into the room
        if s > 0:
            add(name + 'L', (x0, y, 0), (W / 2 - hd, 0, 0), (0, 0, H), name)
            add(name + 'R', (hd, y, 0), (W / 2 - hd, 0, 0), (0, 0, H), name)
            add(name + 'T', (-hd, y, DH), (DW, 0, 0), (0, 0, H - DH), name)
        else:
            add(name + 'R', (x1, y, 0), (-(W / 2 - hd), 0, 0), (0, 0, H), name)
            add(name + 'L', (-hd, y, 0), (-(W / 2 - hd), 0, 0), (0, 0, H), name)
            add(name + 'T', (hd, y, DH), (-DW, 0, 0), (0, 0, H - DH), name)
    # the doorway at the far end belongs to this room
    add('jambL', (-hd, D, 0), (0, T, 0), (0, 0, DH), 'jambL')
    add('jambR', (hd, D + T, 0), (0, -T, 0), (0, 0, DH), 'jambR')
    add('lintel', (-hd, D + T, DH), (DW, 0, 0), (0, -T, 0), 'lintel')
    add('sill', (-hd, D, 0), (DW, 0, 0), (0, T, 0), 'sill')
    # ceiling: hanging panel (underside + rim) and the slab above it
    g = GAP
    add('panel', (x0 + g, D - g, ci), (W - 2 * g, 0, 0), (0, -(D - 2 * g), 0), 'panel')
    add('slab', (x0, D, H), (W, 0, 0), (0, -D, 0), 'slab')
    rim = 0.05
    add('rimN', (x0 + g, g, ci), (W - 2 * g, 0, 0), (0, 0, rim), 'rimN')
    add('rimF', (x1 - g, D - g, ci), (-(W - 2 * g), 0, 0), (0, 0, rim), 'rimF')
    add('rimL', (x0 + g, D - g, ci), (0, -(D - 2 * g), 0), (0, 0, rim), 'rimL')
    add('rimR', (x1 - g, g, ci), (0, D - 2 * g, 0), (0, 0, rim), 'rimR')
    return P


ATLAS = 2048
PXM = 128.0                               # pixels per metre
def atlas(P):
    """Give every group a rectangle. Hand-packed: the big ones in rows, the slivers at the bottom."""
    pad = 10 / ATLAS; k = PXM / ATLAS
    place = {}
    def put(g, x, y, w, h): place[g] = (x, y); return x + w * k + pad, y + h * k + pad
    x1 = pad + W * k + pad; x2 = x1 + D * k + pad                       # second and third column
    place['floor'] = (pad, pad); place['near'] = (pad, pad + D * k + pad); place['far'] = (pad, pad + D * k + pad + H * k + pad)
    place['left'] = (x1, pad); place['right'] = (x1, pad + H * k + pad)
    y2 = pad + 2 * (H * k + pad); place['panel'] = (x1, y2)
    place['jambL'] = (x2, pad); place['jambR'] = (x2 + T * k + pad, pad)
    y3 = y2 + (D - 2 * GAP) * k + pad
    place['lintel'] = (x1, y3); place['sill'] = (x1 + DW * k + pad, y3)
    y4 = y3 + T * k + pad
    for i, r in enumerate(('rimN', 'rimF', 'rimL', 'rimR')): place[r] = (x1, y4 + i * (0.05 * k + pad))
    place['slab'] = None                  # above the hanging ceiling: only seen through the slot, drawn by the page in one flat tone
    return place, k


def uv_of(pn, s, t, place, k):
    g = pn['group']; o = place[g]
    lu, lv = np.linalg.norm(pn['u']), np.linalg.norm(pn['v'])
    a, b = s * lu, t * lv
    if g in ('near', 'far'):              # the three pieces of an end wall share one island
        q = pn['p'] + s * pn['u'] + t * pn['v']
        a = (q[0] + W / 2) if g == 'far' else (W / 2 - q[0]); b = q[2]
    return o[0] + a * k, o[1] + b * k


def mesh_room(P, mat, place=None, k=None, seg=1.0):
    """One mesh; quads are split about every metre so vertex work downstream stays accurate."""
    verts, faces, uvs = [], [], []
    for pn in P:
        if place is not None and place.get(pn['group']) is None: continue
        nu = max(1, round(np.linalg.norm(pn['u']) / seg)); nv = max(1, round(np.linalg.norm(pn['v']) / seg))
        base = len(verts)
        for j in range(nv + 1):
            for i in range(nu + 1): verts.append(tuple(pn['p'] + i / nu * pn['u'] + j / nv * pn['v']))
        for j in range(nv):
            for i in range(nu):
                a = base + j * (nu + 1) + i; faces.append((a, a + 1, a + nu + 2, a + nu + 1))
                if place is not None: uvs += [uv_of(pn, s, t, place, k) for s, t in ((i / nu, j / nv), ((i + 1) / nu, j / nv), ((i + 1) / nu, (j + 1) / nv), (i / nu, (j + 1) / nv))]
    me = bpy.data.meshes.new('room'); me.from_pydata(verts, [], faces); me.materials.append(mat)
    if place is not None:
        l = me.uv_layers.new(name='lm')
        for i, uv in enumerate(uvs): l.data[i].uv = uv
    me.update()
    return me


def lamp(y, rgb, design, idx):
    """The hidden light of one room. Emission faces the slab, so the room only sees it bounced or grazing."""
    out = []
    def strip(p, u, v, k):
        me = bpy.data.meshes.new('lamp'); p, u, v = map(np.array, (p, u, v))
        me.from_pydata([tuple(p), tuple(p + u), tuple(p + u + v), tuple(p + v)], [], [(0, 1, 2, 3)])
        me.materials.append(glow(f'g{idx}', rgb, k)); o = bpy.data.objects.new('lamp', me); o.location = (0, y, 0); bpy.context.collection.objects.link(o); out.append(o)
    g, ci = GAP, H - DROP
    if design == 'cove':
        w = 0.30; z = ci + 0.06; k = 22
        strip((-W / 2 + g, g, z), (W - 2 * g, 0, 0), (0, w, 0), k); strip((-W / 2 + g, D - g - w, z), (W - 2 * g, 0, 0), (0, w, 0), k)
        strip((-W / 2 + g, g + w, z), (w, 0, 0), (0, D - 2 * g - 2 * w, 0), k); strip((W / 2 - g - w, g + w, z), (w, 0, 0), (0, D - 2 * g - 2 * w, 0), k)
    elif design == 'laylight':
        strip((-W / 2 + g + .6, D - g - .5, ci - 0.004), (W - 2 * g - 1.2, 0, 0), (0, -(D - 2 * g - 1.0), 0), 2.6)
    elif design == 'wash':                # bright side walls only, dark ends
        w = 0.34; z = ci + 0.06
        strip((-W / 2 + g, .2, z), (w, 0, 0), (0, D - .4, 0), 34); strip((W / 2 - g - w, .2, z), (w, 0, 0), (0, D - .4, 0), 34)
    return out


def spectrum(t):
    S = [(0, 27, .68, .2), (.12, 46, .75, .17), (.25, 74, .83, .16), (.34, 98, .89, .17), (.44, 130, .86, .2), (.53, 155, .8, .17), (.61, 192, .82, .12), (.7, 232, .76, .13), (.8, 262, .68, .16), (.9, 292, .67, .17), (1, 322, .72, .19)]
    i = 0
    while i < len(S) - 2 and t > S[i + 1][0]: i += 1
    a, b = S[i], S[i + 1]; k = (t - a[0]) / (b[0] - a[0]); h, L, C = (a[j] + (b[j] - a[j]) * k for j in (1, 2, 3))
    A, B = C * math.cos(math.radians(h)), C * math.sin(math.radians(h))
    l, m, s = (L + .3963377774 * A + .2158037573 * B) ** 3, (L - .1055613458 * A - .0638541728 * B) ** 3, (L - .0894841775 * A - 1.291485548 * B) ** 3
    return [max(0, min(1, v)) for v in (4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s)]


if MODE == 'still':
    s = clean(); P = panels(); mat = white(); me = mesh_room(P, mat)
    first = int(ARGS[2]) if len(ARGS) > 2 else 9
    for i in range(-1, 9):
        o = bpy.data.objects.new(f'r{i}', me); o.location = (0, i * PITCH, 0); s.collection.objects.link(o)
        c = spectrum(max(0, min(31, first + i)) / 31); lamp(i * PITCH, c, LIGHT, i)
    cam = bpy.data.cameras.new('c'); cam.sensor_fit = 'VERTICAL'; cam.angle = math.radians(50); co = bpy.data.objects.new('c', cam); s.collection.objects.link(co)
    co.location = (0.0, 0.35, 1.6); co.rotation_euler = (math.radians(90), 0, 0); s.camera = co
    s.render.resolution_x, s.render.resolution_y = 960, 600; s.cycles.samples = 96; s.cycles.use_denoising = True
    s.render.filepath = os.path.join(OUT, f'still-{LIGHT}.png'); bpy.ops.render.render(write_still=True); say('still', s.render.filepath)

if MODE == 'bake':
    s = clean(); P = panels(); mat = white(); place, k = atlas(P)
    me = mesh_room(P, mat, place, k); slab = mesh_room([p for p in P if p['group'] == 'slab'], mat)
    centre = bpy.data.objects.new('centre', me); s.collection.objects.link(centre)
    top = bpy.data.objects.new('slab', slab); s.collection.objects.link(top)
    full = mesh_room(P, mat)
    for i in (-3, -2, -1, 1, 2, 3):
        o = bpy.data.objects.new(f'r{i}', full); o.location = (0, i * PITCH, 0); s.collection.objects.link(o)
    pw, ph, px, py = PLINTH                # they cast shadows here and are drawn by the page as part of the sculpture
    bpy.ops.mesh.primitive_cube_add(size=1, location=(px, py, ph / 2), scale=(pw, pw, ph)); bpy.context.object.data.materials.append(mat)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=1, location=(px, py, ph + .56), scale=(.31, .31, .55)); bpy.context.object.data.materials.append(mat)
    lamp(0, (1, 0, 0), LIGHT, 0); lamp(-PITCH, (0, 1, 0), LIGHT, -1); lamp(PITCH, (0, 0, 1), LIGHT, 1)
    img = bpy.data.images.new('lm', ATLAS, ATLAS, float_buffer=True, alpha=False); img.colorspace_settings.name = 'Non-Color'
    n = mat.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; mat.node_tree.nodes.active = n
    s.cycles.samples = 700; s.cycles.use_denoising = False; s.cycles.use_adaptive_sampling = False
    s.render.bake.margin = 6; s.render.bake.margin_type = 'EXTEND'
    bpy.ops.object.select_all(action='DESELECT'); centre.select_set(True); bpy.context.view_layer.objects.active = centre
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'})
    a = np.array(img.pixels[:], dtype=np.float32).reshape(ATLAS, ATLAS, -1)[..., :3]
    a[::1].astype('<f4').tofile(os.path.join(OUT, 'room-lm.f32'))
    say('light map', a.shape, 'max', a.max(axis=(0, 1)).round(2), 'mean', a.mean(axis=(0, 1)).round(3))
    # the geometry the page draws, as plain numbers
    import json
    me.calc_loop_triangles(); uvl = me.uv_layers['lm'].data
    pos, uv, group = [], [], []
    for tri in me.loop_triangles:
        for li in tri.loops:
            v = me.vertices[me.loops[li].vertex_index].co; pos += [round(v.x, 4), round(v.z, 4), round(-v.y, 4)]; uv += [round(uvl[li].uv[0], 5), round(uvl[li].uv[1], 5)]
    json.dump(dict(pos=pos, uv=uv, W=W, H=H, D=D, T=T, DW=DW, DH=DH, pitch=PITCH), open(os.path.join(OUT, 'room.json'), 'w'))
    say('mesh', len(pos) // 9, 'triangles')
