# tray_make.py: read by tray.py. The tray itself, streets, water, trees, people, boats and the train; then light it, look at it, bake it.
import bpy

WORDS = json.load(open(os.path.join(c.OUT, 'words.json')))
OX, OY, LED = IX + .66, IY + .66, .5                          # outside of the walls, width of the railway shelf
TR = .64                                                       # corner radius of the track
SUN, MOON = (-.62, -.40, .67), (.47, -.42, .78)


def track(n=240):
    """The middle of the track, counter-clockwise, evenly spaced: x, y, direction."""
    hx, hy = IX + .25, IY + .25; seg = [(-hx + TR, -hy, hx - TR, -hy), ('a', hx - TR, -hy + TR, -PI / 2), (hx, -hy + TR, hx, hy - TR), ('a', hx - TR, hy - TR, 0), (hx - TR, hy, -hx + TR, hy), ('a', -hx + TR, hy - TR, PI / 2), (-hx, hy - TR, -hx, -hy + TR), ('a', -hx + TR, -hy + TR, PI)]
    ln = [TR * PI / 2 if q[0] == 'a' else math.hypot(q[2] - q[0], q[3] - q[1]) for q in seg]; L = sum(ln); out = []
    for i in range(n):
        d = L * i / n
        for q, l_ in zip(seg, ln):
            if d <= l_:
                break
            d -= l_
        if q[0] == 'a':
            a = q[3] + d / TR; out.append((q[1] + TR * math.cos(a), q[2] + TR * math.sin(a), a + PI / 2))
        else:
            u = d / l_; out.append((q[0] + (q[2] - q[0]) * u, q[1] + (q[3] - q[1]) * u, math.atan2(q[3] - q[1], q[2] - q[0])))
    return out, L


def tray():
    wd, dk = '#c58f56', '#a8733f'; H = TOP + .05 - FLOOR; wt = .16
    with t.use(big=True):
        for s in (-1, 1):                                     # walls; the ends lap over the sides
            t.box(0, s * (OY - wt / 2), FLOOR, 2 * OX - .02, wt, H, wd, .022, WOOD, dens=.72, bottom=True); t.box(s * (OX - wt / 2), 0, FLOOR, wt, 2 * OY - 2 * wt + .004, H, wd, .022, WOOD, dens=.72, bottom=True)
            t.box(0, s * (IY + LED / 2), TOP - .10, 2 * (IX + LED), LED, .10, dk, .008, WOOD, bottom=True, dens=.8); t.box(s * (IX + LED / 2), 0, TOP - .10, LED, 2 * IY, .10, dk, .008, WOOD, bottom=True, dens=.8)
        r = .5
        for sx in (-1, 1):
            for sy in (-1, 1):
                p = [(sx * IX, sy * IY), (sx * (IX - r), sy * IY)] + [(sx * (IX - r + r * math.sin(a)), sy * (IY - r + r * math.cos(a))) for a in np.linspace(0, PI / 2, 9)[1:-1]] + [(sx * IX, sy * (IY - r))]; t.prism(p, -.30, TOP - .001, dk, .008, WOOD)
        t.box(0, 0, FLOOR - .001, 2 * OX - .3, 2 * OY - .3, .05, dk, .01, WOOD, bottom=True, dens=.12)
    with t.use(big=False):
        for sx in (-1, 1):                                    # finger joints and brass corners
            for sy in (-1, 1):
                for k in range(4):
                    z = FLOOR + .13 + k * .245; t.box(sx * (OX - .078), sy * OY - sy * .001, z, .15, .010, .118, mix(wd, '#5a3a1e', .28), .002, WOOD, j=.06)
                for z0, z1 in ((FLOOR - .008, FLOOR + .20), (TOP - .155, TOP + .058)):
                    t.box(sx * (OX - .11), sy * (OY + .004), z0, .25, .016, z1 - z0, '#c99f4e', .005, METAL, bottom=True); t.box(sx * (OX + .004), sy * (OY - .11), z0, .016, .25, z1 - z0, '#c99f4e', .005, METAL, bottom=True)
                    if z1 > 0:
                        t.box(sx * (OX - .11), sy * (OY - .07), z1 - .006, .25, .17, .014, '#c99f4e', .005, METAL, bottom=True)
                    for q in (.045, .185):
                        t.ball(sx * (OX - q), sy * (OY + .012), (z0 + z1) / 2, .016, '#a37c36', 7, METAL, k=(1, .5, 1)); t.ball(sx * (OX + .012), sy * (OY - q), (z0 + z1) / 2, .016, '#a37c36', 7, METAL, k=(.5, 1, 1))
                t.cyl(sx * (OX - .5), sy * (OY - .5), FLOOR - .07, .16, .075, '#2b2725', 20, .012, CARD, bottom=True)
            with t.at(sx * OX, 0, FLOOR + .60, sx * PI / 2):   # hand holes in the short ends
                q = [(.46 + .115 * math.cos(a), .115 * math.sin(a)) for a in np.linspace(-PI / 2, PI / 2, 11)] + [(-.46 + .115 * math.cos(a), .115 * math.sin(a)) for a in np.linspace(PI / 2, 3 * PI / 2, 11)]
                tr = tessellate_polygon([[Vector((a, b, 0)) for a, b in q]]); qa = np.array(q); tr = [(a, b, c_) if np.cross(qa[b] - qa[a], qa[c_] - qa[a]) > 0 else (a, c_, b) for a, b, c_ in tr]; t.emit([(a, -.003, b) for a, b in q], np.tile([0, -1.0, 0], (len(q), 1)), tr, rgb('#1d120a'), CARD); t.tube([(a, -.006, b) for a, b in q + q[:1]], .022, '#c99f4e', 7, METAL, cap=False)
        W = WORDS['TRAY']; k = .50                            # stencilled on the front board
        with t.at(-W['width'] * k / 2 - 3.6, -OY - .0025, FLOOR + .27):
            for l_ in W['letters']:
                q = np.array(l_) * k; tr = tessellate_polygon([[Vector((a, b, 0)) for a, b in q]]); tr = [(a, b, c_) if np.cross(q[b] - q[a], q[c_] - q[a]) > 0 else (a, c_, b) for a, b, c_ in tr]; t.emit(np.column_stack([q[:, 0], np.zeros(len(q)), q[:, 1]]), np.tile([0, -1.0, 0], (len(q), 1)), tr, rgb('#33210f'), MATTE)
        with t.at(3.95, -OY - .002, FLOOR + .52):             # a card in a brass frame
            sign('label', 0, -.012, 0, 1.55, .487, board=None)
            for a, b, w_, h_ in ((0, .262, 1.68, .05), (0, -.262, 1.68, .05), (-.80, 0, .05, .55), (.80, 0, .05, .55)):
                t.box(a, -.012, b, w_, .03, h_, '#c99f4e', .007, METAL, mid=True, bottom=True)
            for a in (-.80, .80):
                t.ball(a, -.028, .262, .014, '#a37c36', 7, METAL, k=(1, .5, 1)); t.ball(a, -.028, -.262, .014, '#a37c36', 7, METAL, k=(1, .5, 1))


def railway():
    p, L = track(200); xy = [(a, b) for a, b, _ in p]; [ribbon([xy[(i + k) % 200] for i in range(51)], .155, TOP - .004, TOP + .022, '#a79f93', STONE, .010, False, True, .8) for k in (0, 50, 100, 150)]
    n = int(L / .165); q, _ = track(n)
    with t.use(big=False):
        for x, y, a in q:
            t.box(x, y, TOP + .016, .052, .245, .022, '#6b4a30', .005, WOOD, rz=a + R.uniform(-.03, .03), j=.10)
        for s in (-1, 1):
            ribbon([(x - math.sin(a) * s * .062, y + math.cos(a) * s * .062) for x, y, a in p], .0085, TOP + .036, TOP + .062, '#b8bcc0', METAL, .003, True, False)


def tunnel():
    """The hill climbs over the corner of the shelf and the train runs through it."""
    p, L = track(400); i0 = min(range(400), key=lambda i: math.hypot(p[i][0] + 3.65, p[i][1] - (IY + .25))); i1 = min(range(400), key=lambda i: math.hypot(p[i][0] + (IX + .25), p[i][1] - 2.55)); path = p[i0:i1 + 1]; m, n = len(path), 19
    def rings(rx, rz, rough):
        out = []
        for k, (x, y, a) in enumerate(path):
            u = k / (m - 1); f = 1 + rough * (.55 * math.sin(PI * u) ** .5); row = []
            for j in range(n):
                b = PI * j / (n - 1); o, z = -math.cos(b) * rx * f, math.sin(b) ** .85 * rz * f; e = 1 + rough * (.34 * nz(x * 1.4 + o, y * 1.4 + z * 2, 1.9, 40) + .16 * nz(x + o * 3, y + z * 3, 4.5, 44)) * (.35 + .65 * math.sin(PI * min(1, u * 5, (1 - u) * 5) / 2)); o *= e if o < 0 else min(e, 1.02); z *= e; row.append((max(x - math.sin(a) * o, -OX + .012), min(y + math.cos(a) * o, OY - .012), TOP - .02 + z))
            out.append(row)
        return np.array(out)
    for rx, rz, rough, flip in ((.42, .56, 1.0, False), (.19, .37, 0, True)):
        P = rings(rx, rz, rough); i, j = np.meshgrid(np.arange(m - 1), np.arange(n - 1), indexing='ij'); a = (i * n + j).ravel(); tri = np.concatenate([np.stack([a, a + n, a + n + 1], 1), np.stack([a, a + n + 1, a + 1], 1)]); Q = P.reshape(-1, 3); fn = np.cross(Q[tri[:, 1]] - Q[tri[:, 0]], Q[tri[:, 2]] - Q[tri[:, 0]]); up = fn[len(fn) // 4][2]
        mid = Q[tri].mean(1); ax = np.repeat(np.array([(x, y, TOP + .1) for x, y, _ in path])[:-1], n - 1, 0); ax = np.concatenate([ax, ax]); sg = np.sign(((mid - ax) * fn).sum(1).mean())
        if (sg < 0) != flip:
            tri = tri[:, ::-1]; fn = -fn
        Nn = np.zeros_like(Q)
        for q in range(3):
            np.add.at(Nn, tri[:, q], fn)
        Nn /= np.maximum(np.linalg.norm(Nn, axis=1, keepdims=True), 1e-9)
        C = np.array([mix(mix(GR[0], GR[1], min(max(.5 + nz(a_, b_, 2.2, 7), 0), 1)), ROCKC, sm(.72, .45, nn[2])) for (a_, b_, _), nn in zip(Q, Nn)]) if not flip else t.tone('#4a423c'); uvq = np.stack([np.repeat(np.linspace(0, 1, m), n) * m * L / 400, np.tile(np.linspace(0, PI * rx * 1.2, n), m)], 1)
        with t.use(big=True):
            t.emit(Q, Nn, tri, C, GRASS if not flip else STONE, charts=[(m * L / 400, PI * rx * 1.2, np.arange(len(Q)), uvq, 1.0 if not flip else .4)])
    for x, y, a in (path[0], path[-1]):                       # portals of cut stone
        e = 1 if (x, y, a) == path[0] else -1
        with t.at(x, y, TOP - .02, a + (PI / 2 if e > 0 else -PI / 2)), t.use(big=False):
            out = [(-.36, 0), (-.18, 0)] + [(.18 * math.cos(q), .17 + .19 * math.sin(q)) for q in np.linspace(PI, 0, 11)] + [(.18, 0), (.36, 0), (.36, .40), (.22, .52), (-.22, .52), (-.36, .40)]
            with t.at(0, .03, 0, 0, PI / 2):
                t.prism(out, 0, .09, '#a39b8e', .010, STONE)
            for k in range(9):
                q = PI * (k + .5) / 9
                with t.at(.205 * math.cos(q), -.064, .17 + .215 * math.sin(q), 0, 0, PI / 2 - q):
                    t.box(0, 0, 0, .062, .03, .075, '#c9c1b2', .006, STONE, mid=True, bottom=True, j=.07)
            t.box(0, -.02, .50, .80, .16, .05, '#c9c1b2', .010, STONE, bottom=True)


def roads():
    asph, kerb = '#8e8983', '#d9cfbd'; bump = lambda x, x0, x1, h: h * sm(x0, (x0 + x1) / 2 - .08, x) * sm(x1, (x0 + x1) / 2 + .08, x)
    xs = np.linspace(-5.66, 5.66, 90); zt = np.array([.024 + bump(x, -3.75, -2.15, .17) for x in xs]); ribbon([(x, 1.02) for x in xs], .27, zt - .06, zt, asph, CARD, .008)
    for y0, y1 in ((1.29, 1.585), (.60, .75)):                # pavements
        for a, b in ((-5.66, -3.62), (-2.28, 5.66)):
            if y0 < 1 and a < 0:
                b = min(b, -.94) if a > -3 else b
            ribbon([(x, (y0 + y1) / 2) for x in np.linspace(a, b, 24)], (y1 - y0) / 2, -.04, .042, kerb, STONE, .010)
    ribbon([(x, .675) for x in np.linspace(2.42, 5.66, 14)], .075, -.04, .042, kerb, STONE, .010)
    ribbon([(x, -1.12) for x in np.linspace(-5.66, -3.45, 16)], .20, -.05, .024, asph, CARD, .008); ribbon([(x, -1.12) for x in np.linspace(-2.45, -.92, 12)], .20, -.05, .024, asph, CARD, .008); ribbon([(1.98 + .07 * sm(.4, -1.6, y), y) for y in np.linspace(.752, -1.52, 20)], .20, -.05, .024, asph, CARD, .008)
    with t.use(big=True):                                     # the square
        r = .22; q = [(sx * (1.36 - r) + r * math.cos(a), sy * (.80 - r) + r * math.sin(a)) for sx, sy, a0 in ((1, 1, 0), (-1, 1, PI / 2), (-1, -1, PI), (1, -1, 1.5 * PI)) for a in np.linspace(a0, a0 + PI / 2, 6)]
        with t.at(.42, -.06, 0):
            t.prism(q, -.05, .044, '#dccaa6', .010, STONE); t.prism([(a * .93, b * .89) for a, b in q], .040, .0475, '#cdb68c', .002, STONE); t.lathe([(0, .0525), (.66, .0525), (.665, .046)], 40, '#e6d8bb', STONE)
    with t.use(big=False):
        for i in range(27):
            x = -5.4 + i * .41
            if -3.8 < x < -2.1:
                continue
            t.box(x, 1.02, .0235, .17, .022, .003, '#f4efe4', .001, CARD)
        for x0, y0, rz in ((-.62, 1.02, 0), (1.5, 1.02, 0), (4.6, 1.02, 0)):
            for k in range(6):
                t.box(x0, y0 - .215 + k * .086, .0235, .20, .048, .0032, '#f4efe4', .001, CARD)
        for k in range(5):
            t.box(1.99 - .15 + k * .076, .62, .0235, .045, .16, .0032, '#f4efe4', .001, CARD)
    for k, (xa, xb, y) in enumerate(((-3.62, -2.28, 1.02),)):  # stone bridge
        for s in (-1, 1):
            up = [(x, .024 + bump(x, -3.75, -2.15, .17) + .085) for x in np.linspace(xa, xb, 13)]; q = [(xa, -.02), (-3.30, -.02)] + [(-2.95 + .33 * math.cos(a), -.06 + .20 * math.sin(a)) for a in np.linspace(PI, 0, 11)] + [(-2.60, -.02), (xb, -.02)] + up[::-1]
            with t.at(0, y + s * .275 + .03, 0, 0, PI / 2), t.use(big=True):
                t.prism(q, 0, .06, '#b9b0a0', .012, STONE)
            with t.use(big=False):
                t.tube([(a, y + s * .275, b + .008) for a, b in up], .026, '#d9d0be', 6, STONE)
                for e in (xa, xb):
                    t.box(e, y + s * .275, -.02, .11, .11, .21, '#cfc6b4', .012, STONE); t.ball(e, y + s * .275, .215, .042, '#d9d0be', 9, STONE)
    with t.use(big=False):                                     # wooden bridge
        for i in range(15):
            x = -3.50 + i * .078; z = .03 + .075 * math.sin(PI * i / 14); t.box(x + .0, -1.12, z, .070, .46, .024, '#b98c55', .004, WOOD, j=.09)
        for s in (-1, 1):
            f = lambda x: .054 + .075 * math.sin(PI * (x + 3.5) / 1.092); xs2 = np.linspace(-3.52, -2.39, 9); t.tube([(x, -1.12 + s * .215, f(x) + .13) for x in xs2], .012, '#8a5a34', 6, WOOD); t.tube([(x, -1.12 + s * .215, f(x) + .07) for x in xs2], .008, '#8a5a34', 5, WOOD)
            for x in xs2[::2]:
                t.box(x, -1.12 + s * .215, f(x) - .02, .026, .026, .165, '#8a5a34', .004, WOOD)
            for x in (-3.2, -2.7):
                t.tube([(x, -1.12 + s * .16, -.3), (x, -1.12 + s * .16, .07)], .022, '#6b4a30', 6, WOOD)


def manta(k=1.0):
    """A ray for the fountain."""
    n, m = 21, 11; P, Q = [], []
    for j in range(m):
        for i in range(n):
            u, v = -1 + 2 * i / (n - 1), j / (m - 1); a = abs(u); lead, trail = .34 * (1 - a) ** .75 + .02 - .10 * a, -.40 * (1 - a) ** 1.25 - .10 * a * (1 - a) * 2 - .09 * a; y = trail + (lead - trail) * v; th = .085 * (1 - a) ** .7 * math.sin(PI * min(max(v, .02), .98)) ** .6; z = .22 * a ** 1.7 - .04 * v * a; P.append((u, y, z + th)); Q.append((u, y, z - th * .7))
    i_, j_ = np.meshgrid(np.arange(m - 1), np.arange(n - 1), indexing='ij'); a = (i_ * n + j_).ravel(); tri = np.concatenate([np.stack([a, a + 1, a + n + 1], 1), np.stack([a, a + n + 1, a + n], 1)])
    with t.at(k=k), t.use(big=False):
        for S, tt in ((np.array(P), tri), (np.array(Q), tri[:, ::-1])):
            fn = np.cross(S[tt[:, 1]] - S[tt[:, 0]], S[tt[:, 2]] - S[tt[:, 0]]); Nn = np.zeros_like(S)
            for q in range(3):
                np.add.at(Nn, tt[:, q], fn)
            Nn /= np.maximum(np.linalg.norm(Nn, axis=1, keepdims=True), 1e-9); t.emit(S, Nn, tt, t.tone('#c08a3a'), METAL)
        t.tube([(0, -.36, .02), (.03, -.6, .0), (-.04, -.85, .05), (.05, -1.15, .10)], .022, '#c08a3a', 6, METAL, r1=.004)
        for s in (-1, 1):
            t.tube([(s * .07, .32, .02), (s * .10, .42, -.01), (s * .075, .49, -.03)], .026, '#c08a3a', 6, METAL, r1=.012); t.ball(s * .115, .30, .055, .018, '#2b2118', 7, GLOSS)


def fountain():
    with t.at(.42, -.06, .05), t.use(big=False):
        t.lathe([(.27, .10), (.285, .125), (.33, .13), (.35, .115), (.345, .03), (.375, .015), (.38, .0)], 32, '#d9d0be', STONE); t.lathe([(.27, .11), (.265, .04), (0, .04)], 24, '#3f8f93', GLOSS)
        t.lathe([(0, .084), (.268, .084)], 32, '#5fb5b8', GLOSS); t.lathe([(0, .30), (.03, .30), (.035, .24), (.05, .20), (.035, .16), (.06, .10), (.075, .05)], 14, '#cfc6b4', STONE)
        with t.at(0, .02, .36, -.5, .32, .16):
            manta(.30)
        for i in range(8):
            a = TAU * i / 8; t.tube([((.045 + .15 * v) * math.cos(a), (.045 + .15 * v) * math.sin(a), .25 + .10 * math.sin(v * 2.3) - .27 * v * v) for v in np.linspace(0, 1, 7)], .0055, '#dff3f2', 4, GLOSS)


def car(x, y, rz, col, van=False, z=.024):
    with t.at(x, y, z, rz), t.life():
        prof = [(-.17, .035), (.17, .035), (.18, .08), (.165, .105), (.09, .115), (.055, .165), (-.10, .17), (-.155, .12), (-.178, .11)] if not van else [(-.19, .035), (.18, .035), (.185, .09), (.165, .12), (.12, .13), (.09, .205), (-.18, .21), (-.19, .2)]
        with t.at(0, .075, 0, 0, PI / 2):
            t.prism(prof, 0, .15, col, .016, GLOSS)
        g = [(-.10, .118), (.066, .118), (.045, .157), (-.092, .160)] if not van else [(.02, .135), (.108, .135), (.085, .19), (.02, .19)]
        for s in (0, 1):
            with t.at(0, 0, 0, PI * s, k=(1 if not s else -1, 1, 1)):
                q = np.array(g); tr = [(0, 1, 2), (0, 2, 3)]; t.emit(np.column_stack([q[:, 0], np.full(4, -.0762), q[:, 1]]), np.tile([0, -1.0, 0], (4, 1)), tr, rgb('#2c3a42'), GLASS, em=.25)
        t.sheet([(.1645 if not van else .160, -.055, .108 if not van else .125), (.1645 if not van else .160, .055, .108 if not van else .125), (.070 if not van else .098, .055, .164 if not van else .205), (.070 if not van else .098, -.055, .164 if not van else .205)], '#2c3a42', GLASS, em=.1)
        for sx in (-.105, .105):
            for s in (-1, 1):
                with t.at(sx, s * .075, .036, 0, PI / 2):
                    t.cyl(0, 0, -.012, .036, .024, '#2a2725', 12, .005, CARD, bottom=True); t.cyl(0, 0, -.014, .015, .028, '#d9dcde', 8, .002, METAL, bottom=True)
        for s in (-1, 1):
            t.ball(.180, s * .052, .078, .011, '#fff0c8', 6, LIGHT, 1.0); t.ball(-.186 if van else -.178, s * .055, .09, .009, '#d8301f', 6, LIGHT, .8)


def bench(x, y, rz=0):
    with t.at(x, y, .044, rz), t.use(big=False):
        for i in range(3):
            t.box(0, -.03 + i * .03, .055, .24, .024, .010, '#a8733f', .002, WOOD)
        for i in range(2):
            t.box(0, .052, .085 + i * .03, .24, .008, .022, '#a8733f', .002, WOOD)
        for s in (-1, 1):
            t.box(s * .10, .01, 0, .012, .075, .055, '#23302c', .002, METAL); t.box(s * .10, .058, .05, .012, .010, .085, '#23302c', .002, METAL)


def field():
    with t.at(-5.18, -.14, ground(-5.18, -.14)):
        with t.use(big=True):
            t.box(0, 0, -.03, .80, 1.10, .05, '#8a6a42', .014, SAND)
        with t.use(big=False):
            for i in range(9):
                for k in range(13):
                    x, y = -.34 + i * .085 + R.uniform(-.01, .01), -.49 + k * .082 + R.uniform(-.012, .012); h = R.uniform(.12, .16); lx, ly = R.uniform(-.02, .03), R.uniform(-.02, .02); t.tube([(x, y, .015), (x + lx * .4, y + ly * .4, h * .6), (x + lx, y + ly, h)], .012, R.choice(['#e3bf5e', '#d9b04c', '#ecd07c']), 4, LEAF, r1=.019)
            t.box(.05, .02, 0, .02, .02, .34, '#8a5a34', .003, WOOD); t.box(.05, .02, .22, .24, .016, .016, '#8a5a34', .003, WOOD); t.box(.05, .01, .13, .10, .04, .12, '#d9402a', .01, CARD); t.ball(.05, .01, .30, .036, '#f0d48a', 8, CARD); t.lathe([(0, .06), (.03, .05), (.036, .015), (.07, .01)], 10, '#8a5a34', CARD, .05, .01, .31)


def station():
    with t.at(-4.05, -3.60, 0):
        with t.use(big=True):
            t.box(0, -.06, -.05, 1.75, .44, .05 + TOP + .055, '#cfc4ae', .012, STONE)
            t.box(0, -.255, TOP + .054, 1.74, .035, .004, '#f4d35e', .001, CARD)
        with t.at(0, 0, TOP + .057), t.use(big=False):
            for x in (-.5, .5):
                t.box(x, .06, 0, .035, .035, .42, '#23302c', .005, METAL)
            t.box(0, .10, 0, 1.0, .02, .40, '#7fa6a0', .005, WOOD)
            for i in range(9):
                t.box(-.46 + i * .115, .087, .02, .10, .006, .36, '#8db3ac', .003, WOOD, j=.04)
            with t.at(0, .02, .42, 0, .14):
                t.box(0, 0, 0, 1.18, .34, .03, '#b3432f', .008, WOOD, mid=True, bottom=True)
                for i in range(12):
                    t.box(-.54 + i * .098, 0, .018, .010, .34, .012, '#9a3524', .002, WOOD)
            bench(-.20, .02); sign('halt', .30, .075, .27, .44, .103, board='#23302c')
            for x in (-.74, .74):
                t.tube([(x, .0, 0), (x, 0, .34)], .010, '#23302c', 5, METAL); sign('halt', x, -.012, .29, .30, .07, board='#23302c', both=True, thick=.012)
            person(.62, -.04, 0, '#2b3440', -.2, hat='#b3201b'); person(-.42, -.10, 0, '#e0a030', .3); person(.12, -.12, 0, '#7a4b8f', -.5, k=.8)
            lampost(.42, -.10, .46, PI, z=-.012, power=.6)


def harbour():
    with t.use(big=True):                                     # the mole
        t.box(5.33, -3.02, -.42, .34, 1.30, .56, '#b0a797', .02, STONE); t.box(5.14, -3.52, -.42, .72, .64, .56, '#b0a797', .02, STONE)
    with t.use(big=False):
        for i in range(34):                                   # rough stones along it
            a = i / 34; x, y = (5.12 + R.uniform(-.04, .03), -2.42 - a * 1.7) if a < .45 else (4.76 + R.uniform(-.05, .02), -3.2 - (a - .45) * 1.2) if a < .95 else (4.76, -3.8); t.blob(x, y, -.06 + R.uniform(-.03, .05), R.uniform(.05, .10), R.choice(['#8b8a84', '#9a958b', '#77787a']), 1, .5, 1.6, STONE, facet=True)
        with t.at(5.14, -3.50, .14):                          # lighthouse
            t.lathe([(.23, .05), (.245, .035), (.25, 0)], 24, '#cfc6b4', STONE); t.lathe([(0, .05), (.23, .05)], 24, '#cfc6b4', STONE)
            n = 5
            for i in range(n):
                r0, r1 = .165 - .065 * i / n, .165 - .065 * (i + 1) / n; z0, z1 = .05 + i * .165, .05 + (i + 1) * .165; t.lathe([(r1, z1), (r0, z0)], 24, '#d0342a' if i % 2 == 0 else '#f6f2e9', GLOSS)
            t.lathe([(0, .90), (.145, .90), (.15, .885), (.12, .86), (.10, .85)], 24, '#2b3440', METAL); t.lathe([(.062, 1.03), (.062, .90)], 14, '#ffe9b0', LIGHT, em=1.0); t.lathe([(0, 1.16), (.015, 1.13), (.05, 1.085), (.088, 1.04), (.09, 1.025), (.05, 1.02)], 16, '#d0342a', GLOSS); t.ball(0, 0, 1.17, .014, '#c99f4e', 6, METAL)
            for i in range(10):
                a = TAU * i / 10; t.tube([(.135 * math.cos(a), .135 * math.sin(a), .90), (.135 * math.cos(a), .135 * math.sin(a), .965)], .0045, '#2b3440', 4, METAL)
            t.tube([(.135 * math.cos(a), .135 * math.sin(a), .965) for a in np.linspace(0, TAU, 21)], .006, '#2b3440', 5, METAL, cap=False); t.mark('beacon', 0, 0, .965); t.lamp('lamps', 0, 0, 1.30, .8, '#ffe2a8', .05)
            with t.at(rz=.5):
                door(0, .09, .19, '#2f5f8f', '#f6f2e9') if False else t.box(0, -.158, .05, .085, .03, .17, '#2f5f8f', .006, GLOSS)
            for z in (.42, .68):
                t.box(0, -.128 + .05 * (z - .4), z, .04, .02, .055, '#2c3a42', .004, GLASS, em=.8, rz=0)
        for i in range(17):                                   # jetty
            t.box(2.72, -2.36 - i * .074, .035, .30, .066, .022, '#b98c55', .004, WOOD, j=.09)
        for y in (-2.62, -3.02, -3.46):
            for s in (-1, 1):
                t.tube([(2.72 + s * .14, y, -.42), (2.72 + s * .14, y, .11)], .021, '#7d5a3a', 7, WOOD); t.cyl(2.72 + s * .14, y, .11, .024, .012, '#f4efe4', 7, .003, CARD)
        lampost(2.60, -3.46, .40, 0, z=.05, power=.5)
        for i in range(11):                                   # boardwalk to the kiosk
            t.box(2.36 + i * .098, -1.60 - .012 * i, .012, .088, .30, .020, '#c9a06a', .003, WOOD, rz=-.12, j=.08)
        for x, y, rz, c1, c2 in ((2.85, -1.98, .5, '#ff4f81', '#fff3dc'), (3.02, -2.22, -.3, '#19c2b8', '#ffd447')):   # towels and sun shades
            t.box(x, y, ground(x, y) + .004, .17, .34, .007, c1, .002, CARD, rz=rz)
            for k in range(3):
                with t.at(x, y, ground(x, y) + .011, rz):
                    t.box(0, -.10 + k * .10, 0, .17, .034, .002, c2, .0005, CARD)
        for x, y, c1, c2, k in ((2.62, -1.88, '#e4482b', '#f6f2e9', 1.0), (4.95, -1.95, '#ffd447', '#19c2b8', .95)):
            parasol(x, y, c1, c2, k)
        person(3.08, -2.16, None, '#f0c9a0', 1.2); person(4.35, -2.38, None, '#19c2b8', .3); person(4.72, -2.16, None, '#e4482b', -.4, hat='#f0d48a'); person(3.72, -2.40, None, '#ffd447', 2.0, k=.75)
        t.ball(4.05, -2.42, ground(4.05, -2.42) + .045, .045, '#f6f2e9', 12, GLOSS); t.ball(4.05, -2.42, ground(4.05, -2.42) + .045, .0455, '#e4482b', 12, GLOSS, k=(1.0, 1.0, .35))


def parasol(x, y, c1, c2, k=1.0):
    with t.at(x, y, ground(x, y), .3, .10, k=k), t.use(big=False):
        t.tube([(0, 0, -.02), (0, 0, .50)], .010, '#f4efe4', 6, WOOD); n = 10
        for i in range(n):
            a, b = TAU * i / n, TAU * (i + 1) / n; m0 = (a + b) / 2; col = (c1, c2)[i % 2]; P = [(0, 0, .52)] + [(.17 * math.cos(q), .17 * math.sin(q), .485) for q in (a, m0, b)] + [(.29 * math.cos(q), .29 * math.sin(q), .40 - (.012 if q == m0 else 0)) for q in (a, m0, b)]; tr = [(0, 1, 2), (0, 2, 3), (1, 4, 5), (1, 5, 2), (2, 5, 6), (2, 6, 3)]; P = np.array(P); Nn = P - (0, 0, .15); Nn /= np.linalg.norm(Nn, axis=1, keepdims=True); t.emit(P, Nn, tr, t.tone(col), CARD); t.emit(P, -Nn, [(a_, c_, b_) for a_, b_, c_ in tr], t.tone(mix(col, '#000000', .12)), CARD)
        t.ball(0, 0, .525, .014, '#f4efe4', 7, WOOD)


def hull(L, W, H, col, inner, stripe):
    rs, us = [], np.linspace(0, 1, 11)
    def sec(u, k=1.0, z0=0.0):
        w = W / 2 * (math.sin(PI * min(u * .62 + .19, 1) ** 1.0) ** 1.1 if u < .5 else (1 - ((u - .5) / .5) ** 2.4) ** .75 + .02) * k; sheer = .28 * H * (abs(u - .42) / .58) ** 2
        return [(-L / 2 + L * u, s * w * q, z0 + (H * z + sheer * z)) for s, q, z in ((-1, 1, 1), (-1, .94, .55), (-1, .6, .12), (0, 0, 0), (1, .6, .12), (1, .94, .55), (1, 1, 1))]
    with t.use(big=False):
        A = np.array([sec(u) for u in us]); m, n = A.shape[:2]
        for S, cc, fl in ((A, col, 1), (np.array([sec(u, .86, .018) for u in us]), inner, -1)):
            P = S.reshape(-1, 3); i, j = np.meshgrid(np.arange(m - 1), np.arange(n - 1), indexing='ij'); a = (i * n + j).ravel(); tri = np.concatenate([np.stack([a, a + n, a + n + 1], 1), np.stack([a, a + n + 1, a + 1], 1)])[:, ::fl]; fn = np.cross(P[tri[:, 1]] - P[tri[:, 0]], P[tri[:, 2]] - P[tri[:, 0]])
            if (fn[:, 2].sum() > 0) == (fl > 0):
                tri = tri[:, ::-1]; fn = -fn
            Nn = np.zeros_like(P)
            for q in range(3):
                np.add.at(Nn, tri[:, q], fn)
            Nn /= np.maximum(np.linalg.norm(Nn, axis=1, keepdims=True), 1e-9); t.emit(P, Nn, tri, t.tone(cc), GLOSS)
        for s in (0, 6):
            t.tube([tuple(A[i, s]) for i in range(m)], .012, stripe, 5, WOOD)
        t.tube([tuple(A[0, j]) for j in range(n)], .010, stripe, 5, WOOD)


def boats():
    for i, (x, y, rz) in enumerate(((3.55, -3.30, .35), (3.10, -2.86, -1.2), (4.36, -3.02, 2.6))):
        with t.at(x, y, WATER_Z - .035, rz), t.use(group='boat%d' % i, big=False):
            t.marks['pivot:boat%d' % i] = t.where(0, 0, .035)
            if i == 0:
                hull(.74, .26, .13, '#f6f2e9', '#c99a62', '#2140c4'); t.tube([(.05, 0, .02), (.05, 0, .98)], .011, '#a8733f', 6, WOOD); t.tube([(.05, 0, .19), (-.34, .03, .17)], .008, '#a8733f', 5, WOOD)
                for a, b, c_, col in (((.035, 0, .21), (-.33, .03, .19), (.045, 0, .94), '#fbf6ea'), ((.075, 0, .86), (.36, 0, .17), (.08, 0, .20), '#ff9a5a')):
                    n = 7; P, tr = [], []
                    for q in range(n + 1):
                        for w in range(q + 1):
                            u, v = q / n, (w / q if q else 0); p = np.array(c_) * (1 - u) + (np.array(a) * (1 - v) + np.array(b) * v) * u if i == 9 else np.array(a) * (1 - u) + (np.array(b) * (1 - v) + np.array(c_) * v) * u; p = p + (0, .07 * math.sin(PI * u) * math.sin(PI * v) ** .8, 0); P.append(p)
                    f = lambda q, w: q * (q + 1) // 2 + w
                    for q in range(n):
                        for w in range(q + 1):
                            tr.append((f(q, w), f(q + 1, w), f(q + 1, w + 1)))
                            if w < q:
                                tr.append((f(q, w), f(q + 1, w + 1), f(q, w + 1)))
                    P, tr = np.array(P), np.array(tr); fn = np.cross(P[tr[:, 1]] - P[tr[:, 0]], P[tr[:, 2]] - P[tr[:, 0]]); Nn = np.zeros_like(P)
                    for q in range(3):
                        np.add.at(Nn, tr[:, q], fn)
                    Nn /= np.maximum(np.linalg.norm(Nn, axis=1, keepdims=True), 1e-9); t.emit(P, Nn, tr, t.tone(col), CARD); t.emit(P, -Nn, tr[:, ::-1], t.tone(col), CARD)
                person(-.20, 0, .06, '#2140c4', k=.7)
            elif i == 1:
                hull(.46, .20, .10, '#d0342a', '#d9b37a', '#f6f2e9'); t.box(-.03, 0, .065, .05, .17, .012, '#a8733f', .003, WOOD); t.box(.11, 0, .065, .04, .15, .012, '#a8733f', .003, WOOD)
                for s in (-1, 1):
                    t.tube([(-.02, s * .06, .12), (.0, s * .27, .06)], .006, '#a8733f', 5, WOOD); t.box(.002, s * .28, .045, .03, .07, .008, '#a8733f', .002, WOOD, rx=-s * .3)
            else:
                hull(.66, .27, .15, '#1f6f74', '#c99a62', '#f6f2e9'); t.box(.07, 0, .06, .19, .16, .19, '#f6f2e9', .012, GLOSS); t.box(.07, 0, .25, .23, .20, .022, '#ff9a2e', .006, GLOSS); t.box(.167, 0, .15, .004, .12, .07, '#2c3a42', .001, GLASS, em=.9)
                for s in (-1, 1):
                    t.box(.07, s * .081, .15, .12, .004, .07, '#2c3a42', .001, GLASS, em=.9)
                t.tube([(.0, 0, .27), (.0, 0, .52)], .008, '#a8733f', 5, WOOD); t.tube([(.0, 0, .48), (-.25, 0, .30)], .006, '#a8733f', 5, WOOD); t.ball(0, 0, .53, .016, '#ffe2ae', 7, LIGHT, 1.0); crate(-.20, 0, .07, .13, .11, .06, fill=['#b9c4c9', '#8fa1a8', '#d9e0e2'])


WAG = [('holdfast', '#2f3a35'), ('horae', '#d9d2c3'), ('racimo', '#0f3d26'), ('holaola', '#19a5a0'), ('longhand', '#2140c4'), ('fragua', '#5a3a26'), ('kalypt', '#4a2590'), ('rica', '#b3201b'), ('puraluz', '#1a4a38')]


def wheels(xs, r=.036, gauge=.062):
    for x in xs:
        for s in (-1, 1):
            with t.at(x, s * gauge, r + .062, 0, PI / 2):
                t.cyl(0, 0, -.009, r, .018, '#2a2725', 14, .004, METAL, bottom=True); t.cyl(0, 0, -.012, r * .4, .024, '#c99f4e', 8, .002, METAL, bottom=True)
        t.tube([(x, -gauge, r + .062), (x, gauge, r + .062)], .007, '#4a423c', 5, METAL)


def train():
    """Built well away from the town, on z = the shelf; x is forwards."""
    with t.at(30, 0, 0), t.use(group='loco', big=False):
        t.marks['pivot:loco'] = t.where(); wheels((-.15, -.05)); wheels((.09, .17), .028); bl, br, rd = '#1d3e8a', '#d0a44c', '#c8372b'
        t.box(0, 0, .105, .52, .165, .028, rd, .006, GLOSS, bottom=True)
        with t.at(.065, 0, .195, 0, 0, PI / 2):
            t.lathe([(0, .16), (.045, .155), (.062, .135), (.064, -.15), (0, -.15)], 18, bl, GLOSS)
            for z in (-.10, .0, .10):
                t.lathe([(.0645, z + .008), (.067, z + .004), (.067, z - .004), (.0645, z - .008)], 18, br, METAL)
        t.box(-.165, 0, .133, .17, .175, .145, bl, .010, GLOSS); t.box(-.165, 0, .278, .215, .215, .02, rd, .008, GLOSS)
        for s in (-1, 1):
            t.box(-.165, s * .0885, .195, .09, .004, .058, '#2c3a42', .001, GLASS, em=.9)
        t.box(-.079, 0, .205, .004, .10, .05, '#2c3a42', .001, GLASS, em=.9); t.lathe([(.034, .115), (.040, .11), (.038, .085), (.020, .06), (.019, 0)], 14, '#23211f', METAL, .165, 0, .25); t.lathe([(0, .055), (.02, .045), (.026, .02), (.022, 0)], 12, br, METAL, .055, 0, .252); t.ball(.232, 0, .195, .024, '#fff0c8', 9, LIGHT, 1.0, k=(.5, 1, 1)); t.marks['funnel'] = (.165, 0, .37); t.marks['headlamp'] = (.24, 0, .195)
        for s in (-1, 1):
            t.tube([(-.15, s * .078, .10), (-.05, s * .078, .098), (.09, s * .078, .10)], .007, br, 5, METAL)
        loft([[(.262 + .045 * (z < .08) , y * (1.0 if z > .08 else 1.15), z) for y, z in ((-.07, .105), (.07, .105), (.075, .06), (-.075, .06))], [(.258, y * .9, z) for y, z in ((-.07, .105), (.07, .105), (.075, .06), (-.075, .06))]], rd, GLOSS)
    for i, (nm, col) in enumerate(WAG):
        with t.at(31.6 + i * 1.4, 0, 0), t.use(group='wag%d' % i, big=False):
            t.marks['pivot:wag%d' % i] = t.where(); wheels((-.13, .13)); t.box(0, 0, .105, .43, .185, .03, '#8a5a34', .006, WOOD, bottom=True)
            for s in (-1, 1):
                t.box(0, s * .088, .135, .42, .012, .036, col, .004, GLOSS); t.box(s * .206, 0, .135, .012, .165, .036, col, .004, GLOSS)
            t.tube([(.215, 0, .115), (.27, 0, .115)], .007, '#2a2725', 5, METAL)
            with t.at(0, 0, .137):
                if nm == 'holdfast':
                    with t.at(-.18, 0, .0):
                        shoe(.36)
                elif nm == 'horae':
                    with t.at(0, 0, -.004, .6):
                        watch(.36, '#8a5a3c', '#c98b6b')
                    with t.at(-.13, .0, -.004, .5):
                        watch(.27, '#2b2f38')
                elif nm == 'racimo':
                    for q, x in enumerate((-.13, 0, .13)):
                        with t.at(x, .015 * (q % 2), 0, .25 - .2 * q, -.10):
                            bag('bag%d' % q, .40)
                elif nm == 'holaola':
                    for q, x in enumerate((-.10, .10)):
                        with t.at(x, 0, 0, .5 * q):
                            can(.27, -PI / 2 - 1.03)
                elif nm == 'longhand':
                    bowl(.36, True, False)
                elif nm == 'fragua':
                    with t.at(-.03, .035, .03, 0, -.35):
                        knife(.27, 1.0)
                    with t.at(.02, -.035, .015, 0, -.35):
                        knife(.22, .9, '#2b211c')
                elif nm == 'kalypt':
                    hoodie(.0165)
                elif nm == 'rica':
                    with t.at(0, 0, .01):
                        steak(.36)
                else:
                    for q, (x, c1) in enumerate(((-.13, '#ff5140'), (0, '#ffc56e'), (.13, '#34e06c'))):
                        with t.at(x, 0, 0):
                            bulb(.24 + .05 * (q == 1), c1, .9)


def scenery():
    for x, y, w_, d_, h, col, roof, kw in ((1.88, 2.62, .70, .70, .92, '#e8b7a0', '#a8513a', dict(floors=2, rh=.34, axis='y', doorc='#3f6f5a')), (5.22, 2.5, .66, .86, 1.0, '#f0d9a0', '#7a5a78', dict(floors=2, rh=.32, axis='y', doorc='#a8432c')), (5.05, -.02, .76, .78, .62, '#a9c4c0', '#a8513a', dict(rh=.34, doorc='#d9a03a')), (-4.1, -.12, .76, .70, .56, '#f2ead8', '#8a5a3c', dict(rh=.36, doorc='#3f6f5a')), (1.62, -2.2, .56, .56, .50, '#d98a6a', '#4f6f7a', dict(rh=.30, axis='y', doorc='#f2ead8'))):
        house(x, y, w_, d_, h, col, roof, **kw)
    for x, y in ((-5.25, 1.36), (-2.42, 1.42), (-.60, 1.37), (1.42, 1.37), (2.60, 1.37), (4.78, 1.37)):
        lampost(x, y, .62, -PI / 2, z=.036)
    for x, y, rz in ((-3.7, -.82, -PI / 2), (-1.35, -.82, -PI / 2), (2.30, -.96, PI), (2.30, .42, PI), (-5.3, -1.42, PI / 2)):
        lampost(x, y, .56, rz, power=.9)
    P = [(-.80, -.76), (1.64, -.76), (1.64, .60), (-.80, .60)]          # poles and strings of bulbs over the square
    with t.use(big=False):
        for x, y in P:
            t.tube([(x, y, .03), (x, y, 1.12)], .013, '#23302c', 6, METAL); t.ball(x, y, 1.13, .020, '#c99f4e', 7, METAL); t.cyl(x, y, .03, .032, .05, '#23302c', 8, .006, METAL)
        cs = ('#ffc56e', '#ffe3b0', '#ff5140', '#ffc56e', '#34e06c', '#96d6ff'); top = 1.10
        for i, j, sg in ((0, 1, .16), (1, 2, .12), (2, 3, .16), (3, 0, .12), (0, 2, .24), (1, 3, .26)):
            string((*P[i], top), (*P[j], top), sg, .135, cs, .021)
        string((-.42, -1.62, 1.18), (*P[0], top), .06, .11, cs, .019); string((-.42, -1.62, 1.18), (*P[1], top), .16, .12, cs, .019)
        with t.at(.76, -1.62, .02):                           # the town's tree
            for i in range(6):
                r = .34 * (1 - i / 6 * .82); z0 = .10 + i * .165; t.lathe([(0, z0 + .30), (r * .42, z0 + .15), (r, z0), (r * .55, z0 + .02)], 15, '#2f6b45', LEAF, cols=['#4f8f5d', '#3f7f52', '#2f6b45', '#16382a'])
                for k in range(9 - i):
                    a = TAU * k / (9 - i) + i * .5; t.ball(r * .96 * math.cos(a), r * .96 * math.sin(a), z0 + .005, .021, cs[(k + i) % 6], 7, LIGHT, 1.0, j=0)
            t.cyl(0, 0, 0, .05, .12, '#6b4a30', 8, m=WOOD); t.ball(0, 0, 1.24, .038, '#ffe3b0', 10, LIGHT, 1.0); t.box(0, 0, -.01, .34, .34, .05, '#a02a1e', .01, WOOD)
        t.lamp('neon', .42, -.06, .86, 2.4, '#ffd9a0', .30); t.lamp('neon', .76, -2.02, .55, .7, '#ffc890', .14); t.lamp('neon', .36, -1.55, .55, .5, '#ffb890', .12)
    for x, y, rz in ((-.42, -.62, PI), (1.22, -.62, PI), (-.50, .50, 0), (1.30, .50, 0)):
        bench(x, y, rz)
    car(-1.05, .90, 0, '#d9402a'); car(3.45, .90, 0, '#f2c14e', True); car(2.3, 1.15, PI, '#4f86a8'); car(-4.7, 1.15, PI, '#7fae8a'); car(-1.7, -1.03, PI, '#e8e0d0', True); car(2.08, -.45, PI / 2, '#c0567a')
    for x, y, kw in ((-5.0, 1.42, {}), (-1.98, 1.44, {}), (-1.25, 1.46, {}), (-.24, 1.44, dict(hat='#2b2f38')), (.62, 1.46, {}), (1.12, 1.42, dict(hat='#a02a1e')), (2.9, 1.46, {}), (4.2, 1.44, {}), (5.35, 1.42, {}), (-.12, -.42, {}), (.05, -.38, dict(k=.75)), (.92, .30, {}), (1.12, .24, {}), (.98, -.44, dict(hat='#f0d48a')), (-.28, .22, {}), (.30, .52, {}), (1.50, -.12, {}), (-2.65, -.66, {}), (-3.35, -.64, {}), (-1.55, -1.30, {}), (1.05, -1.18, {}), (.32, -1.22, dict(k=.75)), (2.46, .66, {}), (4.4, .68, {}), (2.46, -1.28, {}), (5.4, .67, dict(k=.8))):
        person(x, y, .054 if abs(x - .42) < 1.3 and abs(y + .06) < .75 else None, rz=R.uniform(0, 6), **kw)
    fr = [(-5.35, 3.45, 1.15), (-4.85, 3.62, 1.3), (-4.25, 3.55, 1.1), (-3.75, 3.70, 1.25), (-5.45, 2.95, .95), (-3.42, 3.38, .9), (-4.55, 3.05, .8), (-5.1, 3.08, .75), (-3.95, 3.12, .8), (-2.30, 3.62, 1.1), (-1.95, 3.42, .9), (-2.38, 3.12, .7), (-5.55, 2.2, .8), (-5.62, 2.55, .9)]
    for x, y, s in fr:
        tree(x, y, s, 'fir', cols=R.choice([('#2f5d45', '#4b7d58'), ('#3a6a4a', '#5f8f62'), ('#285340', '#43745a')]))
    done = [(x, y) for x, y, _ in fr] + P + [(-5.25, 1.36), (-3.7, -.82), (-1.35, -.82), (2.30, -.96), (-5.3, -1.42)]; tries = 0; want = 34; clear = ((2.25, 4.35, -1.62, -.70), (-1.45, .45, -3.05, -2.55), (-5.4, -3.4, -3.2, -2.7), (2.2, 5.0, -2.6, -1.0))
    while want and tries < 4000:
        tries += 1; x, y = R.uniform(-5.45, 5.5), R.uniform(-3.65, 3.7)
        if paved(x, y) > .02 or river(x, y) < .50 or (x > 1.2 and y - shore(x) < 1.35) or math.hypot(x - .76, y + 1.62) < .5 or (-5.7 < x < -4.7 and -.85 < y < .55) or (-5.0 < x < -3.1 and y < -3.2) or (x < -2.0 and y > 2.7) or any(a < x < b and c_ < y < d for a, b, c_, d in clear) or any(math.hypot(x - a, y - b) < .42 for a, b in done):
            continue
        done.append((x, y)); want -= 1; tree(x, y, R.uniform(.72, 1.12))
    for _ in range(60):
        x, y = R.uniform(-5.5, 5.5), R.uniform(-3.7, 3.7)
        if paved(x, y) > .15 or river(x, y) < .42 or (x > 1.2 and y - shore(x) < 1.25) or (-5.0 < x < -3.1 and y < -3.2) or (-5.7 < x < -4.7 and -.85 < y < .55) or ground(x, y) > .5:
            continue
        tree(x, y, R.uniform(.5, .9), 'bush')
    for x, y, h, ln in ((5.35, -1.35, .95, .26), (3.05, -1.72, .72, .16), (5.42, -2.12, .70, .22), (2.42, -2.10, .60, .14), (4.98, -1.14, .66, -.14)):
        palm(x, y, h, ln)
    for x, y, k in ((-5.30, -1.72, 1.0), (-3.58, -1.60, .92), (-5.42, -2.30, .85), (-3.40, -2.55, .8), (-5.05, -2.92, .78)):
        banana(x, y, k)
    with t.use(big=False):                                     # rocks: the crag under Holdfast, the fall, the river banks
        for i in range(15):
            x = -5.45 + i * .145; t.blob(x, 1.62 + R.uniform(-.05, .04), .14 + .10 * R.random(), R.uniform(.13, .21), R.choice(['#6a6f6b', '#7b807a', '#5a605d']), 2, .34, 1.5, STONE, facet=True, k=(1, .8, 1.25))
        for i in range(12):
            x = -5.4 + i * .17; t.blob(x, 1.46 + R.uniform(-.04, .04), .04, R.uniform(.06, .11), R.choice(['#7b807a', '#8b8f88', '#6a6f6b']), 1, .5, 1.6, STONE, facet=True)
        for s in (-1, 1):
            for i in range(9):
                z = .05 + i * .095; t.blob(-2.93 + s * (.24 + .05 * R.random()) + .02 * i * s, 2.70 + i * .045, z, R.uniform(.12, .19), R.choice(['#7b807a', '#8b8f88', '#6a6f6b']), 2, .34, 1.5, STONE, facet=True)
        for i in range(7):
            t.blob(-2.93 + R.uniform(-.2, .2), 2.98 + i * .03, .10 + i * .115, .15, '#5a605d', 1, .4, 1.5, STONE, facet=True)
        for i in range(0, len(RV), 3):
            x, y = RV[i]; e = RV[min(i + 1, len(RV) - 1)] - RV[max(i - 1, 0)]; e = np.array([-e[1], e[0]]) / max(np.linalg.norm(e), 1e-6)
            for s in (-1, 1):
                if R.random() < .62 and x < 1.4 and not (.6 < y < 1.45) and not (-1.45 < y < -.8):
                    q = np.array([x, y]) + e * s * R.uniform(.27, .36); t.blob(q[0], q[1], ground(*q) + .01, R.uniform(.035, .085), R.choice(['#a39b8e', '#8b8a84', '#b9b0a0']), 1, .5, 1.6, STONE, facet=True)
    with t.use(group='fall', big=False):                       # the sheet of falling water
        n = 12; P = [(-2.93 + s * (.115 + .03 * math.sin(v * 7)), 3.03 - .20 * v ** .5 - .12 * v, .90 - .985 * v ** 1.15) for v in np.linspace(0, 1, n) for s in (-1, 0, 1)]; P = [(a, b - (.03 if i % 3 == 1 else 0), z) for i, (a, b, z) in enumerate(P)]; tr = []
        for i in range(n - 1):
            for k in range(2):
                a = i * 3 + k; tr += [(a, a + 3, a + 4), (a, a + 4, a + 1)]
        uv = [(k / 2, 1 - i / (n - 1)) for i in range(n) for k in range(3)]; t.emit(P, np.tile([0, -.94, .34], (len(P), 1)), tr, rgb('#cfeae6'), WATER, uv=uv)
    t.mark('foam', -2.93, 2.66, WATER_Z)
    with t.at(.0, 0, 0), t.use(big=False):                     # post box, signpost, planters
        t.lathe([(0, .19), (.03, .185), (.045, .165), (.045, .0)], 14, '#c8372b', GLOSS, 1.60, .66, .04); t.box(1.60, .616, .155, .05, .006, .010, '#1c1716', .001)
        t.tube([(2.32, .70, .03), (2.32, .70, .50)], .011, '#23302c', 6, METAL)
        for z, rz, col in ((.44, .3, '#2140c4'), (.385, -.5, '#19a5a0'), (.33, 2.4, '#b3201b')):
            with t.at(2.32, .70, z, rz):
                t.prism([(.0, -.02), (.16, -.02), (.19, .0), (.16, .02), (.0, .02)], -.003, .003, col, .001, GLOSS) if False else t.box(.09, 0, 0, .18, .010, .040, col, .003, GLOSS)


def world_():
    n0 = 0; rows = []
    for f in (tray, land, water, railway, tunnel, roads, fountain, scenery, field, station, harbour, boats, s_holdfast, s_horae, s_fragua, s_kalypt, s_longhand, s_rica, s_puraluz, s_racimo, s_holaola, train):
        t.stay = f in (tray, land, water, railway, tunnel, roads); f(); n1 = sum(len(i['pos']) for i in t.items); rows.append('%s %d' % (f.__name__, n1 - n0)); n0 = n1
    if 'count' in A:
        c.log('corners per part:', ', '.join(rows))


t0 = c.time.time(); world_(); tot = {b: sum(len(i['pos']) for i in t.items if i['big'] == b) for b in (True, False)}; c.log('pieces', len(t.items), 'corners', tot, f'{c.time.time() - t0:.1f}s')
exec(compile(open(os.path.join(c.HERE, 'tray_light.py'), encoding='utf8').read(), 'tray_light.py', 'exec'))
