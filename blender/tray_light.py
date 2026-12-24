# tray_light.py: read by tray.py. Turns the pieces into meshes, then lights, photographs or bakes them.
import bpy

SIZE = tuple(int(v) for v in str(A.get('size', '1200x750')).split('x')); NIGHT = 'night' in A
TABLE = '#eecb95'


def mesh(name, a, m_index=None):
    me = bpy.data.meshes.new(name); me.from_pydata(a['pos'].astype(np.float32), [], a['tri'].astype(np.int32)); n = len(a['pos'])
    if len(me.polygons) != len(a['tri']):
        c.log('mesh lost faces', name, len(me.polygons), len(a['tri']))
    ca = me.color_attributes.new('col', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.column_stack([linear(a['col']), np.ones(n)]).astype(np.float32).ravel())
    e = me.attributes.new('em', 'FLOAT', 'POINT'); e.data.foreach_set('value', a['em'].astype(np.float32)); vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi)
    uv = me.uv_layers.new(name='sign'); uv.data.foreach_set('uv', a['uv'][vi].astype(np.float32).ravel())
    if 'luv' in a:
        l_ = me.uv_layers.new(name='light'); l_.data.foreach_set('uv', a['luv'][vi].astype(np.float32).ravel()); me.uv_layers.active = l_
    mi = a['mat'] + np.where(a['mat'] == WOOD, 0, 0); mi = np.where(a['mat'] == WOOD, 16 + a['ax'], a['mat']); me.polygons.foreach_set('material_index', mi[a['tri'][:, 0]].astype(np.int32)); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.normals_split_custom_set_from_vertices(a['nor'].astype(np.float32)); me.update()
    o = bpy.data.objects.new(name, me); c.link(o); return o


def paints(night=0.0, bake=False, glow=1.0):
    """One material for every kind of surface; the colour itself sits in the corners of the mesh."""
    out = []; img = bpy.data.images.load(os.path.join(c.OUT, 'tray-signs.png'), check_existing=True)
    spec = {MATTE: (.62, 0, 7, .10), WOOD: (.55, 0, 0, 0), CARD: (.82, 0, 26, .10), STONE: (.86, 0, 13, .20), METAL: (.32, 0 if bake else .9, 5, .06), GLASS: (.08, 0, 0, 0), LIGHT: (.3, 0, 0, 0), SIGN: (.5, 0, 0, 0), WATER: (.05, 0, 0, 0), LEAF: (.9, 0, 30, .34), GLOSS: (.26, 0, 5, .05), SAND: (.95, 0, 44, .22), FIRE: (.8, 0, 0, 0), NEON: (.3, 0, 0, 0), GRASS: (.95, 0, 34, .34), GLOW: (.4, 0, 0, 0)}
    for k in range(19):
        kind = WOOD if k > 15 else k; rough, metal, scale, amt = spec[kind]; m = bpy.data.materials.new('m%02d' % k)
        if m.node_tree is None:
            m.use_nodes = True
        n = c.N(m.node_tree); b = c.bsdf(m); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; at = n('ShaderNodeAttribute'); at.attribute_name = 'col'; src = (at, 'Color')
        if kind == SIGN:
            ti = n('ShaderNodeTexImage'); ti.image = img; uv = n('ShaderNodeUVMap'); uv.uv_map = 'sign'; n.link(uv, 'UV', ti, 'Vector'); src = (ti, 'Color')
        geo = n('ShaderNodeNewGeometry')
        if kind == WOOD:
            mp = n('ShaderNodeMapping'); sc = [46, 46, 46]; sc[max(k - 16, 0)] = 2.6; mp.inputs['Scale'].default_value = sc; n.link(geo, 'Position', mp, 'Vector'); ns = n('ShaderNodeTexNoise', Scale=1.0, Detail=4.0, Roughness=.62, Distortion=.6); n.link(mp, 'Vector', ns, 'Vector'); rp = n.ramp(ns, 'Fac', [(.28, (.62, .55, .48)), (.52, (1, 1, 1)), (.75, (1.12, 1.10, 1.05))]); scale = 1
        elif scale:
            ns = n('ShaderNodeTexNoise', Scale=float(scale), Detail=5.0, Roughness=.65); n.link(geo, 'Position', ns, 'Vector'); rp = n.ramp(ns, 'Fac', [(.25, (1 - amt * 1.6,) * 3), (.5, (1, 1, 1)), (.78, (1 + amt,) * 3)])
        if kind == WOOD or scale:
            mx = n('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); mx.inputs[0].default_value = 1.0; m.node_tree.links.new(src[0].outputs[src[1]], mx.inputs[6]); m.node_tree.links.new(rp.outputs['Color'], mx.inputs[7]); src = (mx, 2)
            if not bake:
                bp = n('ShaderNodeBump', Strength=.25 if kind != LEAF else .8, Distance=.012); n.link(ns, 'Fac', bp, 'Height'); n.link(bp, 'Normal', b, 'Normal')
        m.node_tree.links.new(src[0].outputs[src[1]], b.inputs['Base Color'])
        if kind == GLOSS and not bake:
            b.inputs['Coat Weight'].default_value = .5
        em = n('ShaderNodeAttribute'); em.attribute_name = 'em'; mu = n('ShaderNodeMath', operation='MULTIPLY'); m.node_tree.links.new(em.outputs['Fac'], mu.inputs[0]); mu.inputs[1].default_value = 0
        col = src[0].outputs[src[1]]
        if kind == GLASS:
            mu.inputs[1].default_value = 3.0 * night; b.inputs['Emission Color'].default_value = c.lin('#ffc070')
        elif kind in (LIGHT, NEON):
            mu.inputs[1].default_value = (.5 + 5 * night) * glow if kind == LIGHT else 1.2 + 6 * night * glow; m.node_tree.links.new(col, b.inputs['Emission Color'])
        elif kind == SIGN:
            mu.inputs[1].default_value = 2.2 * night; m.node_tree.links.new(col, b.inputs['Emission Color'])
        elif kind == FIRE:
            mu.inputs[0].default_value = 1; m.node_tree.links.remove(mu.inputs[0].links[0]); mu.inputs[0].default_value = 1; mu.inputs[1].default_value = 4.0 + 5 * night; m.node_tree.links.new(col, b.inputs['Emission Color'])
        elif kind == GLOSS:
            mu.inputs[1].default_value = .4 + 3.2 * night; m.node_tree.links.new(col, b.inputs['Emission Color'])
        else:
            mu.inputs[1].default_value = 0
        m.node_tree.links.new(mu.outputs[0], b.inputs['Emission Strength'])
        if kind == WATER:
            b.inputs['Transmission Weight'].default_value = .85; b.inputs['IOR'].default_value = 1.33
        out.append(m)
    return out


def sunlight(d, power, color, angle):
    l_ = bpy.data.lights.new('sun', 'SUN'); l_.energy = power; l_.color = c.lin(color)[:3]; l_.angle = math.radians(angle); o = bpy.data.objects.new('sun', l_); o.location = Vector(d) * 30; c.aim(o, (0, 0, 0)); c.link(o); return o


def bulbs(kinds=None, k=1.0):
    out = []
    for q in t.lights:
        if kinds and q['kind'] not in kinds:
            continue
        l_ = bpy.data.lights.new('bulb', 'POINT'); l_.energy = q['power'] * 5.0 * k; l_.color = c.lin(q['color'])[:3]; l_.shadow_soft_size = q['r']; o = bpy.data.objects.new('bulb', l_); o.location = q['at']; o.visible_camera = False; c.link(o); out.append(o)
    return out


def place_train(a, s0=.055, gap=.0148):
    """For the photographs only: put the train on its track."""
    p, L = track(2000); names = a['names']; idx = {n_: i for i, n_ in enumerate(names)}
    for i, nm in enumerate(['loco'] + ['wag%d' % k for k in range(9)]):
        if nm not in idx:
            continue
        x, y, h = p[int((s0 - i * gap) % 1 * 2000)]; m = a['grp'] == idx[nm]; o = np.array(t.marks['pivot:' + nm]); q = a['pos'][m] - o; ca, sa = math.cos(h), math.sin(h); a['pos'][m] = np.column_stack([q[:, 0] * ca - q[:, 1] * sa + x, q[:, 0] * sa + q[:, 1] * ca + y, q[:, 2] + TOP - .0]); nn = a['nor'][m]; a['nor'][m] = np.column_stack([nn[:, 0] * ca - nn[:, 1] * sa, nn[:, 0] * sa + nn[:, 1] * ca, nn[:, 2]])


def view(cam, name):
    V = dict(front=(-17, 32, 31, 26, (0, -.1, .55)), left=(-62, 30, 31, 26, (0, 0, .5)), right=(52, 30, 31, 26, (0, 0, .5)), back=(165, 34, 31, 26, (0, 0, .5)), top=(0, 88, 34, 26, (0, 0, 0)), low=(-24, 14, 30, 22, (0, 0, .8)), square=(-14, 26, 12, 26, (.3, -.2, .5)), hill=(-30, 24, 11, 26, (-4.0, 2.3, .8)), harbour=(26, 26, 11, 26, (3.9, -2.5, .3)), station=(-20, 28, 9, 26, (-4.1, -3.4, .2)), corner=(-38, 24, 10, 26, (-5.6, -4.0, 0)))
    if name in V:
        yaw, pitch, dist, fov, tg = V[name]
    else:
        nm, _, extra = name.partition('@'); tg = t.marks[nm]; yaw, pitch, dist, fov = float(extra or -16), 20, 8.4, 24
    a, b = math.radians(yaw), math.radians(pitch); pos = (tg[0] + dist * math.sin(a) * math.cos(b), tg[1] - dist * math.cos(a) * math.cos(b), tg[2] + dist * math.sin(b)); c.place_cam(cam, pos, tg, fov); cam.data.dof.use_dof = 'sharp' not in A; cam.data.dof.focus_distance = dist; cam.data.dof.aperture_fstop = .055 * (dist / 31) ** .5 * float(A.get('fstop', 1))


def stills(names):
    c.reset(); s = c.cycles(int(A.get('samples', 64)), SIZE, True, 6, .03); c.look(float(A.get('ev', .0)), 'AgX - Medium High Contrast'); mats = paints(1.0 if NIGHT else 0.0)
    for big in (True, False):
        a = t.arrays(big)
        if not big:
            place_train(a)
        else:
            a['pos'] = a['pos'].copy()
        o = mesh('big' if big else 'small', a)
        for m in mats:
            o.data.materials.append(m)
    tb = c.new_obj('table', [(-90, -90, FLOOR - .072), (90, -90, FLOOR - .072), (90, 90, FLOOR - .072), (-90, 90, FLOOR - .072)], [(0, 1, 2, 3)], c.mat('table', TABLE if not NIGHT else '#26304f', .8))
    if NIGHT:
        c.world(c.lin('#3a4f8a')[:3], .10); sunlight(MOON, .32, '#9db8ff', 3); bulbs()
    else:
        c.world(c.lin('#cfe0f6')[:3], .95); sunlight(SUN, 3.6, '#ffe6c4', 3.5)
    cam = c.camera(50, 36, (.5, 400))
    for nm in names:
        view(cam, nm); c.render(os.path.join(c.OUT, 'tray-%s%s.jpg' % (nm.replace('@', '_'), '-night' if NIGHT else '')), 'JPEG', 92)


BK = os.path.join(c.OUT, 'tray-bake'); os.makedirs(BK, exist_ok=True); RES = int(A.get('res', 2048))
DRY = ('water', 'fall')                                       # surfaces of water take light but throw no shadow


def parts():
    """The town as three meshes: big pieces with a light sheet, small ones, and the water."""
    big, sm_ = t.arrays(True), t.arrays(False); at, k, flip = pack(big['charts'], RES, 2); uv = np.zeros((len(big['pos']), 2)); used = 0
    for (w, h, ix, q, d), o, fl in zip(big['charts'], at, flip):
        p = np.asarray(q, float) * d * k; p = p[:, ::-1] if fl else p; uv[ix] = (o + 2.5 + p) / RES; used += w * h * d * d
    big['luv'] = uv; c.log('light sheet', RES, f'{k:.0f} px per unit, {used * k * k / RES ** 2:.0%} full,', len(big['charts']), 'patches')
    dry = np.isin(sm_['grp'], [sm_['names'].index(n_) for n_ in DRY])

    def cut(a, keep):
        mp = -np.ones(len(keep), int); mp[keep] = np.arange(keep.sum()); tr = a['tri'][keep[a['tri'][:, 0]]]; return dict({q: a[q][keep] for q in ('foot', 'pos', 'nor', 'col', 'mat', 'ax', 'uv', 'em', 'grp')}, tri=mp[tr], names=a['names'])
    return big, cut(sm_, ~dry), cut(sm_, dry)


def probes(n=96):
    """Little cards held over the track: the train reads its light from them."""
    p, _ = track(n); P, N_, T = [], [], []
    for x, y, a in p:
        i = len(P); P += [(x - .012, y - .012, TOP + .24), (x + .012, y - .012, TOP + .24), (x, y + .014, TOP + .24)]; N_ += [(0, 0, 1)] * 3; T.append((i, i + 1, i + 2))
    k = len(P); return dict(pos=np.array(P, float), nor=np.array(N_, float), col=np.full((k, 3), .7), mat=np.full(k, MATTE), ax=np.zeros(k, int), uv=np.zeros((k, 2)), em=np.zeros(k), tri=np.array(T))


def bake():
    c.reset(); s = c.cycles(int(A.get('samples', 512)), (64, 64), False, 5, 0, clamp=6.0); s.cycles.use_adaptive_sampling = False; mats = paints(0, True); big, small, wet = parts(); obs = {}
    for nm, a in (('big', big), ('small', small), ('wet', wet), ('probe', probes())):
        o = obs[nm] = mesh(nm, a)
        for m in mats:
            o.data.materials.append(m)
        if nm != 'big':
            q = o.data.color_attributes.new('bake', 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = q
        if nm in ('wet', 'probe'):
            o.visible_shadow = o.visible_diffuse = o.visible_glossy = o.visible_transmission = False
    tb = obs['table'] = c.new_obj('table', [(-14, -11, FLOOR - .072), (14, -11, FLOOR - .072), (14, 11, FLOOR - .072), (-14, 11, FLOOR - .072)], [(0, 1, 2, 3)], c.mat('tableb', TABLE, .9)); u = tb.data.uv_layers.new(name='light'); u.data.foreach_set('uv', np.array([0, 0, 1, 0, 1, 1, 0, 1], np.float32))
    c.new_obj('beyond', [(-90, -90, FLOOR - .08), (90, -90, FLOOR - .08), (90, 90, FLOOR - .08), (-90, 90, FLOOR - .08)], [(0, 1, 2, 3)], c.mat('tableb')); c.new_obj('siding', [(28, -2, -.001), (46, -2, -.001), (46, 2, -.001), (28, 2, -.001)], [(0, 1, 2, 3)], c.mat('siding', '#b98a58', .9))
    img = bpy.data.images.new('sheet', RES, RES, alpha=False, float_buffer=True, is_data=True); im2 = bpy.data.images.new('cloth', 560, 440, alpha=False, float_buffer=True, is_data=True)
    for m, i in [(m, img) for m in mats] + [(bpy.data.materials['tableb'], im2)]:
        n_ = m.node_tree.nodes.new('ShaderNodeTexImage'); n_.image = i; m.node_tree.nodes.active = n_
    out = {}

    def shoot(tag, only=None):
        for nm, o in obs.items():
            if only and nm != only:
                continue
            t1 = c.time.time(); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; pic = nm in ('big', 'table')
            bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='IMAGE_TEXTURES' if pic else 'VERTEX_COLORS', use_clear=True, margin=3, margin_type='EXTEND', uv_layer='light' if pic else '')
            if pic:
                i = img if nm == 'big' else im2; b = np.empty(i.size[0] * i.size[1] * 4, np.float32); i.pixels.foreach_get(b); b = b.reshape(i.size[1], i.size[0], 4)[..., :3]
            else:
                q = o.data.color_attributes['bake']; b = np.empty(len(q.data) * 4, np.float32); q.data.foreach_get('color', b); b = b.reshape(-1, 4)[:, :3]
            np.save(os.path.join(BK, f'{nm}-{tag}.npy'), b.astype(np.float16)); c.log(tag, nm, f'{c.time.time() - t1:.1f}s', 'mean %.3f top %.2f' % (b.mean(), np.percentile(b, 99.5)))

    def glow(**k):                                            # which surfaces shine in this round
        for i, m in enumerate(mats):
            kind = WOOD if i > 15 else i; b = c.bsdf(m); e = b.inputs['Emission Strength']; mu = e.links[0].from_node; mu.inputs[1].default_value = k.get({GLASS: 'glass', LIGHT: 'light', NEON: 'neon', GLOSS: 'gloss', FIRE: 'fire', SIGN: 'sign'}.get(kind, ''), 0)
    c.log('kinds among the big pieces', sorted(set(big['mat'].tolist())), 'glow', float(big['em'].max())); want = str(A.get('pass', 'day,moon,lamps,fire,neon,ao')).split(','); dark = lambda: c.world((0, 0, 0), 0); gone = lambda ls: [bpy.data.objects.remove(l_, do_unlink=True) for l_ in ls]
    glow()
    if 'day' in want:
        c.world(c.lin('#cfe0f6')[:3], .95); l_ = [sunlight(SUN, 3.6, '#ffe6c4', 3.2)]; shoot('day'); gone(l_)
    if 'moon' in want:
        c.world((1, 1, 1), .30); l_ = [sunlight(MOON, 2.2, '#ffffff', 3.0)]; shoot('moon'); gone(l_)
    if 'ao' in want:                                          # the train takes its light from the track, so it only needs its own corners
        c.world((1, 1, 1), 1.0); shoot('ao', 'small')
    dark()
    if 'lamps' in want:
        l_ = bulbs(('lamps',)); [setattr(q.data, 'color', (1, 1, 1)) for q in l_]; glow(glass=2.2); shoot('lamps'); gone(l_)
    if 'fire' in want:
        l_ = bulbs(('fire',)); [setattr(q.data, 'color', (1, 1, 1)) for q in l_]; glow(fire=3.0); shoot('fire'); gone(l_)
    if 'neon' in want:
        l_ = bulbs(('neon',)); glow(neon=5.0, light=6.0, gloss=1.6); shoot('neon'); gone(l_)


def grey(b):
    return (b * (.2126, .7152, .0722)).sum(-1)


def pack8(v, top):                                           # stored as a root, so the dark end keeps its steps
    return np.clip(np.sqrt(np.clip(v, 0, None) / top) * 255 + .5, 0, 255).astype(np.uint8)


TOPS = dict(day=2.3, moon=1.2, lamps=3.0, fire=3.0, neon=2.5)


def export():
    big, small, wet = parts(); L = {(nm, tag): np.load(os.path.join(BK, f'{nm}-{tag}.npy')).astype(np.float32) for nm in ('big', 'small', 'wet', 'probe', 'table') for tag in ('day', 'moon', 'lamps', 'fire', 'neon')}
    for nm, chans in (('light-day', None), ('light-night', ('moon', 'lamps', 'fire')), ('light-neon', None)):
        tag = nm[6:]; a = pack8(L['big', tag], TOPS[tag]) if chans is None else np.stack([pack8(grey(L['big', q]), TOPS[q]) for q in chans], -1); a[::-1].tofile(os.path.join(BK, nm + '.rgb'))
    tab = {q: grey(L['table', q]) for q in ('day', 'moon', 'lamps', 'fire', 'neon')}; ref = lambda a: float(np.median(np.concatenate([a[:6].ravel(), a[-6:].ravel(), a[:, :6].ravel(), a[:, -6:].ravel()]))); far = {q: ref(tab[q]) for q in ('day', 'moon')}
    cl = np.stack([np.clip(tab['day'] / far['day'], 0, 1.0), np.clip(tab['moon'] / far['moon'], 0, 1.0), np.clip(np.sqrt((tab['lamps'] + tab['neon'] + tab['fire']) / 1.2), 0, 1)], -1); (cl * 255 + .5).astype(np.uint8)[::-1].tofile(os.path.join(BK, 'cloth.rgb'))
    ao = grey(np.load(os.path.join(BK, 'small-ao.npy')).astype(np.float32)) if os.path.exists(os.path.join(BK, 'small-ao.npy')) else grey(L['small', 'moon']); code = lambda a: np.where(a['mat'] == WOOD, 16 + a['ax'], a['mat']); nodes, info = [], {}; c8 = lambda v: np.clip(v * 255 + .5, 0, 255).astype(np.uint8)
    for nm, a in (('b', big), ('s', small), ('w', wet)):
        key = {'b': 'big', 's': 'small', 'w': 'wet'}[nm]
        for gi, g in enumerate(a['names']):
            keep = a['grp'] == gi
            if not keep.any():
                continue
            mp = -np.ones(len(keep), int); mp[keep] = np.arange(keep.sum()); tr = mp[a['tri'][keep[a['tri'][:, 0]]]]; o = np.array(t.marks.get('pivot:' + g, (0, 0, 0)), float); f = a['foot'][keep]; at = {'_C': np.column_stack([c8(a['col'][keep]), code(a)[keep].astype(np.uint8)]), '_P': c8(np.column_stack([(f[:, 0] + 7) / 14, (f[:, 1] + 5) / 10, (f[:, 2] + .1) / 1.3, f[:, 3]]))}
            if nm == 'b':
                at['TEXCOORD_0'] = np.column_stack([a['luv'][keep][:, 0], 1 - a['luv'][keep][:, 1]]).astype(np.float32)
            else:
                at['TEXCOORD_0'] = np.column_stack([a['uv'][keep][:, 0], 1 - a['uv'][keep][:, 1]]).astype(np.float32); run = g == 'loco' or g.startswith('wag'); at['_A'] = np.column_stack([np.repeat(pack8(ao[keep], 1.0)[:, None], 3, 1) if run else pack8(L[key, 'day'][keep], TOPS['day']), c8(np.clip(a['em'][keep], 0, 1))]); at['_B'] = np.column_stack([pack8(grey(L[key, q][keep]), TOPS[q]) for q in ('moon', 'lamps', 'fire')] + [np.zeros(keep.sum(), np.uint8)]); at['_N'] = np.column_stack([pack8(L[key, 'neon'][keep], TOPS['neon']), np.zeros(keep.sum(), np.uint8)])
            p = a['pos'][keep]; nodes.append(dict(name=f'{g}_{nm}', pos=p - o, nor=a['nor'][keep], idx=tr, attrs=at, at=tuple(o)))
            if g not in info:
                info[g] = [p.min(0), p.max(0)]
            else:
                info[g] = [np.minimum(info[g][0], p.min(0)), np.maximum(info[g][1], p.max(0))]
    r = lambda v: [round(float(q), 4) for q in v]; pr = {q: np.asarray(L['probe', q]).reshape(-1, 3, 3).mean(1) for q in ('day', 'moon', 'lamps', 'fire', 'neon')}
    js = dict(tops=TOPS, box={g: [r(a), r(b)] for g, (a, b) in info.items()}, marks={k: r(v) for k, v in t.marks.items()}, probes=[r([*pr['day'][i], grey(pr['moon'][i]), grey(pr['lamps'][i]), grey(pr['fire'][i]), *pr['neon'][i]]) for i in range(96)], dims=dict(IX=IX, IY=IY, TOP=TOP, FLOOR=FLOOR, OX=OX, OY=OY, TR=TR, water=WATER_Z), cloth=[14, 11, FLOOR - .072])
    json.dump(js, open(os.path.join(BK, 'tray.json'), 'w'), separators=(',', ':')); c.write_glb(os.path.join(BK, 'tray-raw.glb'), nodes); c.log('nodes', len(nodes), 'raw', os.path.getsize(os.path.join(BK, 'tray-raw.glb')) // 1024, 'KB')


if 'still' in A:
    stills(str(A['still']).split(','))
if 'bake' in A:
    bake()
if 'export' in A or 'bake' in A:
    export()
