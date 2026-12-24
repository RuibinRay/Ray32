# astray_light.py: read by astray.py. The pieces become meshes, are photographed to prove them, then lit and baked.
import bpy

linear = kit.linear

SIZE = tuple(int(v) for v in str(A.get('size', '960x600')).split('x')); BK = os.path.join(c.OUT, 'astray-bake'); os.makedirs(BK, exist_ok=True)
MOON_H = np.array([.15, .80, .58]); MOON_H /= np.linalg.norm(MOON_H); MOON_R = ROT @ MOON_H      # to the moon, seen from the yard and from the desk it stands on
LAMP = np.array(R.lights[0]['at']); INV = np.linalg.inv(S4); GIANT = (INV @ np.array([*LAMP, 1]))[:3]
FX, FY = (-XI, XI), (-YI, YI); GR = 6.36                      # what the two flat sheets cover: the floor, the snow
RES = dict(room=int(A.get('res', 2048)), yard=int(A.get('resy', 1536)), floor=int(A.get('resf', 1024)), ground=int(A.get('resg', 1536)))


def rise(P, T):
    n = np.zeros_like(P); f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    for k in range(3):
        np.add.at(n, T[:, k], f)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def land(t, nr, na):
    """The snow from the axis to the glass. The same picture lies on it whether it is fine (for the bake) or coarse."""
    a = np.linspace(0, TAU, na, endpoint=False); ca, sa = np.cos(a), np.sin(a); zc = HC - PL; r = np.full(na, 6.0)
    for _ in range(8):
        r = np.sqrt(np.maximum((RG * .9985) ** 2 - (zc - ground(r * ca, YA + r * sa, False)) ** 2, 1))
    f = np.linspace(0, 1, nr + 1)[1:] ** .88; X = np.concatenate([[0], np.outer(f, r * ca).ravel()]); Y = np.concatenate([[YA], (YA + np.outer(f, r * sa)).ravel()])
    i, k = np.meshgrid(np.arange(1, nr), np.arange(na), indexing='ij'); p, q, k1 = 1 + (i - 1) * na, 1 + i * na, (k + 1) % na
    T = np.concatenate([np.stack([np.zeros(na, int), 1 + np.arange(na), 1 + (np.arange(na) + 1) % na], 1), np.stack([p + k, q + k, q + k1], -1).reshape(-1, 3), np.stack([p + k, q + k1, p + k1], -1).reshape(-1, 3)])
    P = np.column_stack([X, Y, ground(X, Y)]); st, t.stay = t.stay, True
    with t.use(group='ground', big=False):
        t.emit(P, rise(P, T), T, rgb('#f3f6fa'), SNOW)
    t.stay = st


def gather(items):
    off = np.cumsum([0] + [len(i['pos']) for i in items]); cat_ = lambda k: np.concatenate([i[k] for i in items])
    return dict({k: cat_(k) for k in ('pos', 'nor', 'col', 'mat', 'ax', 'uv', 'em')}, tri=np.concatenate([i['tri'] + o for i, o in zip(items, off)]), charts=[(w, h, np.asarray(ix) + o, q, d) for i, o in zip(items, off) if i['charts'] for w, h, ix, q, d in i['charts']])


def parts(fine=False):
    """name -> arrays. Pieces with a light sheet carry luv, the others keep their light in their corners."""
    H.items = [i for i in H.items if i['group'] != 'ground']; land(H, *((400, 900) if fine else (44, 132))); out = {}
    for nm, t in (('room', R), ('yard', H)):
        big = gather([i for i in t.items if i['big'] and i['group'] != 'floor']); at, k, flip = kit.pack(big['charts'], RES[nm], 2); uv = np.zeros((len(big['pos']), 2)); used = 0
        for (w, h, ix, q, d), o, fl in zip(big['charts'], at, flip):
            p = np.asarray(q, float) * d * k; p = p[:, ::-1] if fl else p; uv[ix] = (o + 2.5 + p) / RES[nm]; used += w * h * d * d
        big['luv'] = uv; out[nm + '_b'] = big; c.log('sheet', nm, RES[nm], f'{k:.1f} px per unit, {used * k * k / RES[nm] ** 2:.0%} full,', len(big['charts']), 'patches')
        for g in sorted({i['group'] for i in t.items}):
            it = [i for i in t.items if i['group'] == g and (not i['big'] or g == 'floor')]
            if it:
                out[nm + '_s' if g == 'static' else g] = gather(it)
    p = out['floor']['pos']; out['floor']['luv'] = np.column_stack([(p[:, 0] - FX[0]) / (FX[1] - FX[0]), (p[:, 1] - FY[0]) / (FY[1] - FY[0])])
    p = out['ground']['pos']; out['ground']['luv'] = np.column_stack([(p[:, 0] + GR) / (2 * GR), (p[:, 1] - YA + GR) / (2 * GR)])
    return out


def mesh(name, a):
    me = bpy.data.meshes.new(name); me.from_pydata(a['pos'].astype(np.float32), [], a['tri'].astype(np.int32)); n = len(a['pos'])
    ca = me.color_attributes.new('col', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', np.column_stack([linear(a['col']), np.ones(n)]).astype(np.float32).ravel())
    e = me.attributes.new('em', 'FLOAT', 'POINT'); e.data.foreach_set('value', a['em'].astype(np.float32)); vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi)
    if 'luv' in a:
        l_ = me.uv_layers.new(name='light'); l_.data.foreach_set('uv', a['luv'][vi].astype(np.float32).ravel()); me.uv_layers.active = l_
    mi = np.where(a['mat'] == WOOD, 16 + a['ax'], a['mat']); me.polygons.foreach_set('material_index', mi[a['tri'][:, 0]].astype(np.int32)); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.normals_split_custom_set_from_vertices(a['nor'].astype(np.float32)); me.update()
    o = bpy.data.objects.new(name, me); c.link(o); return o


def paints(bake=False):
    out = []; spec = {MATTE: (.55, 0, 60, .06), CARD: (.85, 0, 240, .10), STONE: (.86, 0, 26, .22), METAL: (.26, 0 if bake else 1, 0, 0), LEAF: (.9, 0, 40, .16), GLOSS: (.14, 0, 0, 0), SNOW: (.85, 0, 18, .04), ICE: (.08, 0, 0, 0)}
    for k in range(19):
        kind = WOOD if k > 15 else k; rough, metal, scale, amt = spec.get(kind, (.5, 0, 0, 0)); m = bpy.data.materials.new('a%02d' % k)
        if m.node_tree is None:
            m.use_nodes = True
        n = c.N(m.node_tree); b = c.bsdf(m); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; at = n('ShaderNodeAttribute'); at.attribute_name = 'col'; src = at.outputs['Color']; geo = n('ShaderNodeTexCoord')
        if kind == WOOD:
            mp = n('ShaderNodeMapping'); sc = [150, 150, 150]; sc[max(k - 16, 0)] = 7; mp.inputs['Scale'].default_value = sc; n.link(geo, 'Object', mp, 'Vector'); ns = n('ShaderNodeTexNoise', Scale=1.0, Detail=4.0, Roughness=.62, Distortion=.6); n.link(mp, 'Vector', ns, 'Vector'); rp = n.ramp(ns, 'Fac', [(.28, (.62, .55, .48)), (.52, (1, 1, 1)), (.75, (1.12, 1.10, 1.05))])
        elif scale:
            ns = n('ShaderNodeTexNoise', Scale=float(scale), Detail=5.0, Roughness=.65); n.link(geo, 'Object', ns, 'Vector'); rp = n.ramp(ns, 'Fac', [(.25, (1 - amt * 1.6,) * 3), (.5, (1, 1, 1)), (.78, (1 + amt,) * 3)])
        if kind == WOOD or scale:
            mx = n('ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); mx.inputs[0].default_value = 1.0; m.node_tree.links.new(src, mx.inputs[6]); m.node_tree.links.new(rp.outputs['Color'], mx.inputs[7]); src = mx.outputs[2]
        m.node_tree.links.new(src, b.inputs['Base Color'])
        if kind in (LIGHT, EMBER):
            em = n('ShaderNodeAttribute'); em.attribute_name = 'em'; mu = n('ShaderNodeMath', operation='MULTIPLY'); m.node_tree.links.new(em.outputs['Fac'], mu.inputs[0]); mu.inputs[1].default_value = 0; m.node_tree.links.new(mu.outputs[0], b.inputs['Emission Strength']); m.node_tree.links.new(src, b.inputs['Emission Color']); m['glow'] = mu.name
        if kind == ICE and not bake:
            b.inputs['Transmission Weight'].default_value = .8; b.inputs['IOR'].default_value = 1.31
        out.append(m)
    return out


def shine(mats, light=0.0, ember=0.0, white=False):
    for k, v in ((LIGHT, light), (EMBER, ember)):
        m = mats[k]; m.node_tree.nodes[m['glow']].inputs[1].default_value = v
        if white:
            b = c.bsdf(m); [m.node_tree.links.remove(q) for q in list(b.inputs['Emission Color'].links)]; b.inputs['Emission Color'].default_value = (1, 1, 1, 1)


def sun(d, power, color, angle=2.6):
    l_ = bpy.data.lights.new('sun', 'SUN'); l_.energy = power; l_.color = c.lin(color)[:3]; l_.angle = rad(angle); o = bpy.data.objects.new('sun', l_); o.location = Vector([float(v) for v in d]) * 30; c.aim(o, (0, 0, 0)); c.link(o); return o


def bulb(p, power, color, r):
    l_ = bpy.data.lights.new('bulb', 'POINT'); l_.energy = power; l_.color = c.lin(color)[:3]; l_.shadow_soft_size = r; o = bpy.data.objects.new('bulb', l_); o.location = [float(v) for v in p]; o.visible_camera = False; c.link(o); return o


EXTRA = ('cat', 'chairB')                                     # only there on some floors of the tower
BULB, PAPER = float(A.get('bulb', 4.0)), float(A.get('paper', 14.0))


def scene(ps, mats):
    obs = {}
    for nm, a in ps.items():
        o = obs[nm] = mesh(nm, a); [o.data.materials.append(m) for m in mats]; o.hide_render = nm in EXTRA
    return obs


VIEWS = dict(wide=((-.07, -1.86, 1.27), None, 38), near=((.02, .35, 1.06), None, 30), globe=((.09, .72, .985), None, 30), desk=((.0, -.1, 1.5), (.12, 1.4, .82), 34), left=((1.4, -1.2, 1.5), (-1.2, 1.4, 1.0), 48), right=((-1.5, -1.2, 1.5), (1.3, 1.4, .9), 48), book=((-.1, .75, 1.05), (-.05, 1.25, .76), 30), base=((.10, .85, .86), (.15, 1.34, .80), 20),
             yard=((2.3, -6.6, 2.6), (0, 0, 1.6), 46), front=((.2, -6.4, 1.9), (-.1, 0, 1.75), 46), window=((-.07, -3.3, 1.35), (.10, 1.3, .95), 46), top=((0, -9, 13), (0, 0, .5), 50), back=((-1.5, 6.0, 5.0), (0, 0, 1.4), 50), side=((7.5, -4.5, 3.6), (0, 0, 1.4), 50), snowman=((-1.3, -6.3, 1.3), (-2.6, -4.2, .9), 34))


def stills(names):
    c.reset(); c.cycles(int(A.get('samples', 80)), SIZE, True, 8, .03); c.look(float(A.get('ev', 1.2)), 'AgX - Medium High Contrast'); mats = paints(); shine(mats, PAPER * float(A.get('lamp', 1)), 3.0); ps = parts(); obs = scene(ps, mats)
    if 'clear' in A:
        obs['yard_s'].visible_shadow = False                  # as the bake has it for the room
    if 'variants' in A:
        obs['cat'].hide_render = obs['chairB'].hide_render = False; obs['chairA'].hide_render = True
    M = Matrix(S4.tolist())
    for nm, o in obs.items():                                 # the same house again, on the desk
        if not o.hide_render:
            q = bpy.data.objects.new(nm + '1', o.data); q.matrix_world = M; c.link(q)
    g = bpy.data.meshes.new('ball'); g.from_pydata(*(lambda v, f: ((v * RG * K + GC).tolist(), [], f.tolist()))(*kit.ico(6))); g.polygons.foreach_set('use_smooth', np.ones(len(g.polygons), bool)); o = bpy.data.objects.new('ball', g); gm = c.mat('water', '#ffffff', 0.0, trans=1.0, ior=float(A.get('ior', 1.33))); g.materials.append(gm); o.visible_shadow = False; c.link(o); o.hide_render = 'noglass' in A
    c.world(c.lin('#24407a')[:3], float(A.get('sky', .35))); sun(MOON_R, float(A.get('moon', .55)), '#a9c1ff'); bulb(LAMP, BULB * float(A.get('lamp', 1)), '#ffb164', .022); bulb((M @ Vector([float(v) for v in LAMP])), BULB * K * K, '#ffb164', .022 * K)
    bulb(GIANT, 9160 * float(A.get('giant', .5)), '#ffb164', 4.5); cam = c.camera(50, 36, (.002, 400))
    for nm in names:
        pos, tg, fov = VIEWS[nm]; c.place_cam(cam, pos, tuple(float(v) for v in FIX) if tg is None else tg, fov); c.render(os.path.join(c.OUT, 'astray-%s%s.jpg' % (nm, A.get('tag', ''))), 'JPEG', 92)


# ------------------------------------------------------------------ the bake: three lights, each in white
SHEETS = dict(room_b='room', yard_b='yard', floor='floor', ground='ground')
FLOORH = round(RES['floor'] * (FY[1] - FY[0]) / (FX[1] - FX[0]))


def bake():
    c.reset(); s = c.cycles(min(int(A.get('samples', 768)), 224 if A.get('pass') == 'giant' else 4096), (64, 64), False, 7, 0, clamp=5.0); s.cycles.use_adaptive_sampling = False; mats = paints(True); shine(mats, 0, 0, True); obs = scene(parts(True), mats); img = {}
    for nm in SHEETS.values():
        w = RES[nm]; img[nm] = bpy.data.images.new(nm, w, FLOORH if nm == 'floor' else w, alpha=False, float_buffer=True, is_data=True)
    nodes_ = []
    for m in mats:
        n_ = m.node_tree.nodes.new('ShaderNodeTexImage'); m.node_tree.nodes.active = n_; nodes_.append(n_)
    for nm, o in obs.items():
        if nm not in SHEETS:
            q = o.data.color_attributes.new('bake', 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = q

    def shoot(tag, names):
        for nm in names:
            o = obs[nm]; t1 = c.time.time(); bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; pic = SHEETS.get(nm)
            for n_ in nodes_:
                n_.image = img[pic] if pic else None
            bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='IMAGE_TEXTURES' if pic else 'VERTEX_COLORS', use_clear=True, margin=4, margin_type='EXTEND', uv_layer='light' if pic else '')
            if pic:
                i = img[pic]; b = np.empty(i.size[0] * i.size[1] * 4, np.float32); i.pixels.foreach_get(b); b = b.reshape(i.size[1], i.size[0], 4)[..., :3]
            else:
                q = o.data.color_attributes['bake']; b = np.empty(len(q.data) * 4, np.float32); q.data.foreach_get('color', b); b = b.reshape(-1, 4)[:, :3]
            np.save(os.path.join(BK, f'{nm}-{tag}.npy'), (b * (.2126, .7152, .0722)).sum(-1).astype(np.float16)); c.log(tag, nm, f'{c.time.time() - t1:.1f}s', 'mean %.3f top %.2f' % (b.mean(), np.percentile(b, 99.5)))
    RO = [k for k in obs if k in ('room_b', 'room_s', 'floor', 'rug', 'foot', 'shade', 'picture', 'chairA')]; HO = ['yard_b', 'yard_s', 'ground', 'snowman']; want = str(A.get('pass', 'lamp,moon,giant')).split(','); gone = lambda *ls: [bpy.data.objects.remove(l_, do_unlink=True) for l_ in ls]

    def swap(on):                                             # the levels where somebody has moved the chair and the cat is in
        obs['cat'].hide_render = obs['chairB'].hide_render = not on; obs['chairA'].hide_render = on

    def both(tag, names):
        names = [k for k in names if not A.get('only') or k in str(A['only']).split(',')]; shoot(tag, names)
        if 'floor' in names:
            swap(True); [shoot(tag + '-b', [k]) for k in ('floor', 'rug', 'chairB', 'cat')]; swap(False)
    if 'lamp' in want:
        c.world((0, 0, 0), 0); shine(mats, PAPER); l_ = bulb(LAMP, BULB, '#ffffff', .022); both('lamp', RO + HO); gone(l_); shine(mats)
    if 'moon' in want:
        c.world((1, 1, 1), .13); obs['yard_s'].visible_shadow = False; l_ = sun(MOON_R, 1.0, '#ffffff'); both('moon', RO); gone(l_); obs['yard_s'].visible_shadow = True
        l_ = sun(MOON_H, 1.0, '#ffffff'); both('moon', HO); gone(l_)
    if 'giant' in want:
        c.world((0, 0, 0), 0); l_ = bulb(GIANT, 9160, '#ffffff', 4.5); both('giant', RO + HO); gone(l_)


def around():
    """What the glass and the brass see: the room, all the way round, from the middle of the globe."""
    c.reset(); s = c.cycles(int(A.get('samples', 256)), (1024, 512), True, 8, .01); s.view_settings.view_transform = 'Raw'; s.view_settings.look = 'None'; mats = paints(); shine(mats, 0, 0, True); obs = scene(parts(), mats); obs['foot'].hide_render = True; cam = c.camera(50, 36, (.03, 400)); cam.data.type = 'PANO'
    try:
        cam.data.panorama_type = 'EQUIRECTANGULAR'
    except AttributeError:
        cam.data.cycles.panorama_type = 'EQUIRECTANGULAR'
    cam.location = GC; cam.rotation_euler = (rad(90), 0, 0); s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '16'
    for tag in ('lamp', 'moon'):
        if tag == 'lamp':
            c.world((0, 0, 0), 0); shine(mats, PAPER); l_ = [bulb(LAMP, BULB, '#ffffff', .022)]
        else:
            c.world((1, 1, 1), .13); shine(mats); l_ = [sun(MOON_R, 1.0, '#ffffff')]
        f = os.path.join(BK, f'around-{tag}.exr'); s.render.filepath = f; bpy.ops.render.render(write_still=True); [bpy.data.objects.remove(q, do_unlink=True) for q in l_]
        i = bpy.data.images.load(f); b = np.empty(i.size[0] * i.size[1] * 4, np.float32); i.pixels.foreach_get(b); b = b.reshape(i.size[1], i.size[0], 4)[..., :3]; np.save(os.path.join(BK, f'around-{tag}.npy'), b.astype(np.float16)); c.log('around', tag, 'mean %.3f top %.2f' % (b.mean(), np.percentile(b, 99.8)))


def pack8(v, top):                                            # stored as a third root, so the dark end keeps its steps
    return np.clip(np.cbrt(np.clip(v, 0, None) / top) * 255 + .5, 0, 255).astype(np.uint8)


def calm(a, r=3, s=.045):
    """Takes the grain out of a baked sheet and leaves its edges: neighbours count as much as they are alike."""
    if a.ndim != 2:
        return a
    v = np.cbrt(np.clip(a, 0, None)).astype(np.float32); n = np.stack([np.roll(v, (i, k), (0, 1)) for i in (-1, 0, 1) for k in (-1, 0, 1)]); m = np.median(n, 0); hot = np.abs(v - m) > .12 * m + .01; v = np.where(hot, m, v); k9 = (v + np.roll(v, 1, 0) + np.roll(v, -1, 0) + np.roll(v, 1, 1) + np.roll(v, -1, 1)) / 5
    su, w = np.zeros_like(v), np.zeros_like(v); sg = s * k9 + .004
    for i in range(-r, r + 1):
        for k in range(-r, r + 1):
            q, g = np.roll(v, (i, k), (0, 1)), np.roll(k9, (i, k), (0, 1)); z = np.exp(-(i * i + k * k) / (r * r * .9) - ((g - k9) / sg) ** 2); su += q * z; w += z
    return (su / w) ** 3


def export():
    ps = parts(); keep = {}

    def L(nm, tag):
        if (nm, tag) not in keep:
            keep[nm, tag] = calm(np.load(os.path.join(BK, f'{nm}-{tag}.npy')).astype(np.float32)) if nm != 'around' else np.load(os.path.join(BK, f'{nm}-{tag}.npy')).astype(np.float32)
        return keep[nm, tag]
    T3 = ('lamp', 'moon', 'giant'); c8 = lambda v: np.clip(v * 255 + .5, 0, 255).astype(np.uint8); tops = {}
    for side, names in (('room', ('room_b', 'floor', 'room_s', 'rug', 'foot', 'chairA')), ('yard', ('yard_b', 'ground', 'yard_s', 'snowman'))):
        tops[side] = [round(float(max(np.percentile(L(nm, q), 99.7) for nm in names)) * 1.08, 4) for q in T3]
    c.log('tops', tops); side = lambda nm: 'yard' if nm in ('yard_b', 'yard_s', 'ground', 'snowman') else 'room'
    for nm, sh in SHEETS.items():
        for tag in ('', '-b') if nm == 'floor' else ('',):
            a = np.stack([pack8(L(nm, q + tag), tops[side(nm)][i]) for i, q in enumerate(T3)], -1); a[::-1].tofile(os.path.join(BK, sh + tag + '.rgb')); c.log(sh + tag, a.shape)
    pt = [round(float(np.percentile(L('around', q), 99.6)) * 1.1, 4) for q in ('lamp', 'moon')]
    for i, q in enumerate(('lamp', 'moon')):
        pack8(L('around', q), pt[i])[::-1].tofile(os.path.join(BK, f'around-{q}.rgb'))
    nodes = {'room': [], 'yard': []}; count = {}
    for nm, a in ps.items():
        code = np.where(a['mat'] == WOOD, 16 + a['ax'], a['mat']); at = {'_C': np.column_stack([c8(a['col']), code.astype(np.uint8)])}; sd = side(nm); count[nm] = len(a['tri'])
        if 'luv' in a:
            at['TEXCOORD_0'] = np.column_stack([a['luv'][:, 0], 1 - a['luv'][:, 1]]).astype(np.float32)
        else:
            tg = '-b' if nm in EXTRA else ''; at['_L'] = np.column_stack([pack8(L(nm, q + tg), tops[sd][i]) for i, q in enumerate(T3)] + [c8(np.clip(a['em'], 0, 1))])
            if nm == 'rug':
                at['_M'] = np.column_stack([pack8(L(nm, q + '-b'), tops[sd][i]) for i, q in enumerate(T3)] + [c8(np.clip(a['em'], 0, 1))])
            if nm == 'shade':
                at['TEXCOORD_0'] = a['uv'].astype(np.float32)
        nodes[sd].append(dict(name=nm, pos=a['pos'], nor=a['nor'], idx=a['tri'], attrs=at))
    r = lambda v: [round(float(q), 6) for q in np.ravel(v)]
    json.dump(dict(k=K, th=TH, o=r(O1), fix=r(FIX), ball=r(GC), rg=RG, axis=[0, YA, HC - PL], lamp=r(LAMP), giant=r(GIANT), moonR=r(MOON_R), moonH=r(MOON_H), bw=BW, fw=FW, desk=DESK, baseh=BASEH, tops=tops, around=pt, gr=GR, stove=[1.60, 1.15, .40]), open(os.path.join(BK, 'astray.json'), 'w'), separators=(',', ':'))
    for sd, n_ in nodes.items():
        c.write_glb(os.path.join(BK, sd + '-raw.glb'), n_); c.log(sd, 'raw', os.path.getsize(os.path.join(BK, sd + '-raw.glb')) // 1024, 'KB')
    c.log('triangles', count, sum(count.values()))


if 'count' in A:
    ps = parts(); c.log({k: (len(v['pos']), len(v['tri'])) for k, v in ps.items()}); c.log('triangles', sum(len(v['tri']) for v in ps.values()))
if 'still' in A:
    stills(str(A['still']).split(','))
if 'bake' in A:
    bake()
if 'around' in A:
    around()
if 'export' in A:
    export()
