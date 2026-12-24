# tray_shops.py: read by tray.py. The nine shops, what they sell, and the plain houses between them.
from contextlib import contextmanager as _cm

PI = math.pi


@_cm
def wall(side, w, d, z=0):
    """Work on one of the four outside walls: x runs along it, y = 0 is its face, -y is outwards."""
    x, y, rz = {'f': (0, -d / 2, 0), 'b': (0, d / 2, PI), 'r': (w / 2, 0, PI / 2), 'l': (-w / 2, 0, -PI / 2)}[side]
    with t.at(x, y, z, rz):
        yield


def loft(rings, col, m=MATTE, caps=True, j=.03, cols=None, em=0):
    n, k = len(rings[0]), len(rings); P = np.concatenate([np.asarray(r, float) for r in rings]); tri = []
    C = np.tile(t.tone(col, j), (len(P), 1)) if cols is None else np.repeat(np.array([t.tone(q, j) for q in cols]), n, 0)
    for i in range(k - 1):
        for q in range(n):
            a, b = i * n + q, i * n + (q + 1) % n; tri += [(a, b, b + n), (a, b + n, a + n)]
    if caps:
        for e in (0, k - 1):
            c0 = len(P); P = np.vstack([P, P[e * n:e * n + n].mean(0)]); C = np.vstack([C, C[e * n]])
            for q in range(n):
                a, b = e * n + q, e * n + (q + 1) % n; tri.append((c0, b, a) if e == 0 else (c0, a, b))
    tri = np.array(tri); vol = np.einsum('ij,ij->i', P[tri[:, 0]] - P.mean(0), np.cross(P[tri[:, 1]] - P.mean(0), P[tri[:, 2]] - P.mean(0))).sum()
    if vol < 0:
        tri = tri[:, ::-1]
    fn = np.cross(P[tri[:, 1]] - P[tri[:, 0]], P[tri[:, 2]] - P[tri[:, 0]]); Nn = np.zeros_like(P)
    for q in range(3):
        np.add.at(Nn, tri[:, q], fn)
    Nn /= np.maximum(np.linalg.norm(Nn, axis=1, keepdims=True), 1e-12)
    t.emit(P, Nn, tri, np.clip(C, 0, 1), m, em=em)


def printed(r, z0, z1, name, seg=40, a0=0.0, r1=None, bow=0.0, rows=1, em=0.0):
    """A sign wrapped round a tin."""
    u = SIGNS[name]; r1 = r if r1 is None else r1; P, Nn, uv, tri = [], [], [], []
    for i in range(rows + 1):
        f = i / rows; rr = r + (r1 - r) * f + bow * math.sin(PI * f)
        for k in range(seg + 1):
            a = a0 + TAU * k / seg; P.append((rr * math.cos(a), rr * math.sin(a), z0 + (z1 - z0) * f)); Nn.append((math.cos(a), math.sin(a), 0)); uv.append((u[0] + (u[2] - u[0]) * k / seg, u[1] + (u[3] - u[1]) * f))
    for i in range(rows):
        for k in range(seg):
            a = i * (seg + 1) + k; tri += [(a, a + 1, a + seg + 2), (a, a + seg + 2, a + seg + 1)]
    t.emit(P, Nn, tri, rgb('#ffffff'), SIGN, uv=uv, em=em)


def gable(w, d, z, h, col, wallc, over=.09, th=.045, rows=5, axis='x', ridge=None, m=WOOD, big=True):
    """A pitched roof on a box: two slabs, two gable ends, and courses of shingles."""
    if axis == 'y':
        with t.at(0, 0, 0, PI / 2):
            return gable(d, w, z, h, col, wallc, over, th, rows, 'x', ridge, m, big)
    a = math.atan2(h, d / 2); run = d / 2 + over; L = run / math.cos(a)
    with t.use(big=big):
        for s in (-1, 1):
            with t.at(0, s * run / 2, z + h - run / 2 * math.tan(a) + .004, 0, -s * a):
                t.box(0, 0, 0, w + 2 * over, L + .012, th, col, .008, m, mid=True, bottom=True)
        for s in (-1, 1):
            with t.at(s * (w / 2 - .06), 0, z, s * PI / 2, PI / 2):
                t.prism([(-d / 2, 0), (d / 2, 0), (0, h)], 0, .06, wallc, .004, MATTE)
    with t.use(big=False):
        for s in (-1, 1):
            for i in range(rows):
                q = (i + .5) / rows; y = s * run * (1 - q); zz = z + h - abs(y) * math.tan(a) + th / 2 / math.cos(a) + .008
                n = max(3, int((w + 2 * over) / .19)); ww = (w + 2 * over) / n
                for k in range(n):
                    with t.at(-w / 2 - over + ww * (k + .5), y, zz, R.uniform(-.012, .012), -s * a + s * .05):
                        t.box(0, 0, 0, ww * .965, L / rows * 1.16, .016, col, .003, m, mid=True, j=.06)
        t.tube([(-w / 2 - over, 0, z + h + th * .75), (w / 2 + over, 0, z + h + th * .75)], .026, ridge or mix(col, '#000000', .2), 7, m)


def awning(x, z, w, out, drop, cols, n=8, frill=.075, y=0):
    with t.use(big=False):
        for i in range(n):
            x0, x1 = x - w / 2 + w * i / n, x - w / 2 + w * (i + 1) / n; col = cols[i % len(cols)]
            t.sheet([(x0, y - out, z - drop), (x1, y - out, z - drop), (x1, y, z), (x0, y, z)], col, CARD, 1, 3, both=True, bend=lambda u, v: -.018 * math.sin(PI * v), j=.02)
            m0 = (x0 + x1) / 2; r = (x1 - x0) / 2; q = [(x0, frill * .45)] + [(m0 - r * math.cos(PI * k / 5), -frill * .55 * math.sin(PI * k / 5)) for k in range(6)] + [(x1, frill * .45)]
            tr = [(0, k, k + 1) for k in range(1, len(q) - 1)]; P = [(a, y - out - .001, z - drop - frill * .45 + b) for a, b in q]
            t.emit(P, np.tile([0, -1.0, 0], (len(P), 1)), tr, t.tone(col, .02), CARD); t.emit(P, np.tile([0, 1.0, 0], (len(P), 1)), [(a, c_, b) for a, b, c_ in tr], t.tone(mix(col, '#000000', .1), .02), CARD)
        for s in (-1, 1):
            t.tube([(x + s * (w / 2 - .02), y - .005, z - drop - .02), (x + s * (w / 2 - .02), y - out + .01, z - drop)], .007, '#3a3431', 5, METAL)


def plate(w, d, col='#cbb58f', h=.05, m=WOOD):
    """Each shop stands on its own board, so it can be lifted out."""
    with t.use(big=True):
        t.box(0, 0, 0, w, d, h, col, .012, m)


def crate(x, y, z, w=.17, d=.13, h=.09, col='#b98c55', fill=None, rz=0):
    with t.at(x, y, z, rz), t.use(big=False):
        t.box(0, 0, 0, w, d, .012, col, .002, WOOD)
        for s in (-1, 1):
            for k in range(2):
                t.box(0, s * (d / 2 - .006), .012 + k * h * .48, w, .012, h * .4, col, .003, WOOD, j=.07); t.box(s * (w / 2 - .006), 0, .012 + k * h * .48, .012, d - .024, h * .4, col, .003, WOOD, j=.07)
        if fill:
            for i in range(9):
                t.ball(R.uniform(-.38, .38) * w, R.uniform(-.34, .34) * d, h * .72 + R.uniform(-.01, .02), R.uniform(.022, .03), R.choice(fill), 7, GLOSS)


# ============================================================== what they sell
def shoe(k=1.0, upper='#171c1d', sole='#edefe8', lace='#c9f03c', grip='#c9f03c', lite=False):
    """A trail shoe. The heel is at x = 0, the toe at x = 1 and the sole at z = 0."""
    xs = [0, .03, .1, .2, .3, .4, .5, .6, .7, .8, .88, .95, .985]; w = [.055, .09, .12, .125, .115, .114, .128, .145, .15, .14, .118, .08, .03]; tp = [.29, .37, .405, .4, .375, .33, .28, .24, .21, .185, .165, .14, .115]

    def at(u, a, o=0.0):
        ww, h = np.interp(u, xs, w), np.interp(u, xs, tp); cs, sn = math.cos(a), math.sin(a); f = 1 - .34 * max(sn, 0) * h / .4
        return u, (ww + o) * math.copysign(abs(cs) ** .75, cs) * f, .08 + (h - .08) * (.5 + .5 * math.copysign(abs(sn) ** .8, sn)) + o * max(sn, 0)
    if lite:
        with t.at(k=k), t.use(big=False):
            us = [0, .08, .2, .4, .6, .8, .95, .985]; loft([[at(u, TAU * i / 8) for i in range(8)] for u in us], upper, CARD); ol = [(u, -np.interp(u, xs, w) * 1.17) for u in us[1:]] + [(u, np.interp(u, xs, w) * 1.17) for u in us[:0:-1]]; t.prism([(0, 0)] + ol, 0, .10, sole, .012, GLOSS)
            for i in range(3):
                u = .36 + .10 * i; t.tube([at(u, a, .012) for a in (.25 * PI, .5 * PI, .75 * PI)], .022, lace, 4, GLOSS, cap=False)
        return
    with t.at(k=k), t.use(big=False):
        loft([[at(u, TAU * i / 14) for i in range(14)] for u in xs], upper, CARD, cols=[mix(upper, '#5b6663', .0 if .12 < u < .8 else .35) for u in xs])
        ol = [(u, -ww * 1.17) for u, ww in zip(xs, w)] + [(1.01, 0)] + [(u, ww * 1.17) for u, ww in reversed(list(zip(xs, w)))]; t.prism(ol, .028, .105, sole, .012, GLOSS); t.prism([(a * .985 + .008, b * 1.03) for a, b in ol], 0, .034, grip, .006, GLOSS)
        with t.at(.165, 0, .397, 0, 0, .10, k=(1.45, .8, 1)):
            t.lathe([(0, .012), (.074, .012), (.088, .004), (.09, -.01)], 14, '#050707', CARD)
        for i in range(5):
            u = .345 + .064 * i; t.tube([at(u + .02 * math.cos(3 * a), a, .012) for a in np.linspace(.20 * PI, .80 * PI, 8)], .0125, lace, 5, GLOSS)
        for s in (-1, 1):
            t.tube([(.33 + .02 * math.cos(a), s * (.012 + .055 * (1 - math.cos(a)) / 2), .378 + .045 * math.sin(a)) for a in np.linspace(0, TAU, 11)], .010, lace, 5, GLOSS)
        t.tube([(.0 - .03 * math.sin(a), 0, .33 + .045 * math.cos(a)) for a in np.linspace(0, PI, 7)], .012, lace, 5, GLOSS)


def gecko(k=1.0, col='#c9f03c', dark='#6f9414'):
    """Lies in the xy plane, nose to +x, belly at z = 0."""
    sp = [(-.62, .17, .008), (-.5, .19, .018), (-.38, .12, .028), (-.27, .02, .04), (-.16, -.02, .062), (0, 0, .078), (.14, .015, .07), (.23, .01, .048), (.31, 0, .066), (.39, -.01, .056), (.455, -.015, .022)]; c_ = np.array(curve([(a, b) for a, b, _ in sp], 3)); r = np.interp(np.linspace(0, 1, len(c_)), np.linspace(0, 1, len(sp)), [q[2] for q in sp]); d = np.gradient(c_, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True)
    with t.at(k=k), t.use(big=False):
        loft([[(p[0] - e[1] * q * math.cos(a), p[1] + e[0] * q * math.cos(a), q * .55 + q * .62 * math.sin(a)) for a in np.linspace(0, TAU, 9)[:-1]] for p, e, q in zip(c_, d, r)], col, GLOSS)
        for x, s, fx in ((.16, 1, .10), (.17, -1, .16), (-.13, 1, -.12), (-.11, -1, -.05)):
            h = (x, s * .05, .03); kn = (x + fx * .35, s * .15, .035); f = (x + fx, s * .215, .014); t.tube([h, kn, f], .019, col, 5, GLOSS, r1=.013)
            for a in (-.9, -.35, .2, .75):
                b = math.atan2(s * .9, fx * 1.2) + a; e = (f[0] + .05 * math.cos(b), f[1] + .05 * math.sin(b), .010); t.tube([f, e], .007, col, 4, GLOSS); t.ball(*e, .0125, col, 6, GLOSS)
            t.ball(*f, .017, col, 6, GLOSS)
        for s in (-1, 1):
            t.ball(.345, s * .042 - .005, .062, .021, '#0b0f0e', 7, GLOSS)
        for i in range(8):
            t.ball(-.2 + i * .055, .02 * math.sin(i * 2.2), .083 - abs(i - 3.4) * .004, .013, dark, 6, GLOSS, k=(1, 1, .5))


def circle(r, n=40, x=0, z=0):
    return [(x + r * math.cos(TAU * i / n), z + r * math.sin(TAU * i / n)) for i in range(n)]


def dialface(r, em=0.0, ring='#c98b6b', hands=(10, 8), y=0, case=True):
    """A watch or clock face that looks to -Y."""
    u = SIGNS['dial']; P, T_ = [(0, 0)], []
    for q, k in enumerate((.5, .90, 1.0)):
        for i in range(36):
            a = TAU * i / 36; P.append((r * k * math.cos(a), r * k * math.sin(a))); o, n_ = 1 + q * 36 + i, 1 + q * 36 + (i + 1) % 36; T_ += [(0, o, n_)] if q == 0 else [(o - 36, o, n_), (o - 36, n_, n_ - 36)]
    P = np.array(P); k = (P + r) / (2 * r); t.emit(np.column_stack([P[:, 0], np.full(len(P), y - .004), P[:, 1]]), np.tile([0, -1.0, 0], (len(P), 1)), T_, rgb('#ffffff'), SIGN, uv=np.column_stack([u[0] + (u[2] - u[0]) * k[:, 0], u[1] + (u[3] - u[1]) * k[:, 1]]), em=em)
    if case:
        with t.at(0, y, 0, 0, PI / 2):
            t.lathe([(r * .97, -.012), (r * .985, .022), (r * 1.06, .026), (r * 1.13, .012), (r * 1.14, -.02), (r * 1.14, -.05)], 40, ring, METAL)
    if hands:
        for a, L, w in ((hands[0] / 12 * TAU + hands[1] / 60 * TAU / 12, .52, .075), (hands[1] / 60 * TAU, .8, .05)):
            with t.at(0, y - .014, 0, 0, 0, a):
                t.box(0, 0, r * L / 2 - r * .06, r * w, .006, r * L, '#f7f4ee', .001, GLOSS, mid=True, em=em)
        t.ball(0, y - .02, 0, r * .06, ring, 8, METAL)


def watch(k=1.0, strap='#8a5a3c', case='#d5d8da'):
    """Stands on z = 0, dial to the front."""
    with t.at(k=k), t.use(big=False):
        with t.at(0, 0, .5):
            dialface(.2, 0, case, (10, 9), -.035)
            with t.at(0, 0, 0, 0, PI / 2):
                t.lathe([(0, .02), (.2, .02), (.225, .0), (.225, -.03), (0, -.04)], 24, case, METAL)
            t.cyl(.245, -.005, -.02, .024, .04, case, 8, m=METAL)
        for s in (-1, 1):
            loft([[(x * (1 - .25 * u), .035 + .10 * math.sin(u * 2.6) + y, .5 + s * (.20 + .27 * u)) for x, y in ((-.1, -.012), (.1, -.012), (.1, .012), (-.1, .012))] for u in np.linspace(0, 1, 6)], strap, CARD)


def bag(name, k=1.0, puff=.05):
    u = SIGNS[name]; w, h = .36, .5; col = '#ffffff'
    with t.at(k=k), t.use(big=False):
        f = lambda a, b: puff * (math.sin(PI * a) * math.sin(PI * b)) ** .55 * 1.0
        t.sheet([(-w / 2, 0, 0), (w / 2, 0, 0), (w / 2, 0, h), (-w / 2, 0, h)], col, SIGN, 6, 7, u, bend=f, j=0); t.sheet([(w / 2, 0, 0), (-w / 2, 0, 0), (-w / 2, 0, h), (w / 2, 0, h)], col, SIGN, 6, 7, u, bend=f, j=0)


def plantains(k=1.0, tiers=5, green=('#5a9a2d', '#7db13c', '#4c8526'), rope=True):
    """A hanging bunch. The rope's end is the origin; the fruit hangs below."""
    with t.at(k=k), t.use(big=False):
        t.tube([(0, 0, 0), (.01, 0, -.2), (0, .01, -.42), (.015, 0, -1.02)], .022, '#7d6b3c', 6, WOOD, r1=.016)
        for i in range(tiers):
            z = -.2 - i * .155; n = 8 - (i == tiers - 1) * 2; r = .10 - .008 * i
            for q in range(n):
                a = TAU * q / n + i * .34; ca, sa = math.cos(a), math.sin(a); pts = [(ca * (r * .3 + .165 * math.sin(v * 1.9)), sa * (r * .3 + .165 * math.sin(v * 1.9)), z - .03 + .02 * math.sin(v * 3) + .16 * v ** 1.7) for v in np.linspace(0, 1, 5)]
                t.tube(pts, .033, R.choice(green), 5, GLOSS, r1=.012)
        t.lathe([(0, .06), (.035, .03), (.05, -.03), (.03, -.10), (0, -.15)], 8, '#6e2a3c', GLOSS, z=-1.07)


def knife(k=1.0, L=1.0, wood='#6b3f26', both=True):
    """Lies along x, edge down, seen from the front: the blade runs from 0 to L, the handle to the left."""
    bl = [(0, .0), (L * .62, -.012), (L * .86, .028), (L, .115), (L * .84, .155), (L * .5, .168), (0, .165)]
    with t.at(k=k), t.use(big=False):
        with t.at(0, .012, 0, 0, PI / 2):
            t.prism(bl, .0, .024, '#aeb4b8', .006, METAL)
        decal(bl, 'damascus', -.0135, m=SIGN)
        with t.at(0, 0, 0, PI, k=(-1, 1, 1)):
            pass
        if both:
            q = np.array(bl); u = SIGNS['damascus']; mn, sz = q.min(0), np.ptp(q, 0); k2 = (q - mn) / sz; tr = tessellate_polygon([[Vector((a, b, 0)) for a, b in bl]]); tr = [(a, c_, b) if np.cross(q[b] - q[a], q[c_] - q[a]) > 0 else (a, b, c_) for a, b, c_ in tr]
            t.emit([(a, .0135, b) for a, b in bl], np.tile([0, 1.0, 0], (len(bl), 1)), tr, rgb('#ffffff'), SIGN, uv=np.column_stack([u[0] + (u[2] - u[0]) * k2[:, 0], u[1] + (u[3] - u[1]) * k2[:, 1]]))
        t.box(-.02, 0, -.004, .045, .05, .172, '#c99a3e', .006, METAL)
        loft([[(x, .034 * math.cos(a) * f, .083 + dz + .062 * f * math.sin(a)) for a in np.linspace(0, TAU, 11)[:-1]] for x, f, dz in ((-.04, 1.0, 0), (-.16, 1.06, -.002), (-.3, .96, -.008), (-.42, 1.05, -.016), (-.47, .9, -.02))], wood, GLOSS)
        for x in (-.13, -.25, -.37):
            with t.at(x, 0, .08 - .004, 0, PI / 2):
                t.cyl(0, 0, -.037, .013, .074, '#c99a3e', 8, .003, METAL, bottom=True)


def bowl(k=1.0, sticks=True, lift=True, outer='#2140C4', high=1.18, lite=False):
    """A bowl of noodles; it stands on z = 0 and is 1 wide."""
    if lite:
        with t.at(k=k), t.use(big=False):
            t.lathe([(.44, .455), (.5, .465), (.44, .25), (.24, .06), (.23, 0)], 14, outer, GLOSS, cols=['#f6f2e9', '#f6f2e9', outer, outer, '#f6f2e9']); t.lathe([(0, .41), (.45, .41)], 14, '#e3b866', GLOSS)
            for a, c1 in ((.4, '#a8432c'), (1.3, '#8f3524'), (3.6, '#3f8f4f')):
                t.box(.22 * math.cos(a), .22 * math.sin(a), .41, .2, .13, .03, c1, .006, GLOSS, rz=a)
            for q in (-1, 1):
                t.tube([(-.1, q * .03, .46), (.95, q * .07 - .1, .60)], .022, '#7e1f18', 4, GLOSS)
        return
    with t.at(k=k), t.use(big=False):
        t.lathe([(.44, .455), (.47, .47), (.5, .465), (.492, .43), (.44, .25), (.33, .11), (.235, .06), (.23, 0)], 30, outer, GLOSS, cols=['#f6f2e9', '#f6f2e9', '#f6f2e9', outer, outer, outer, '#f6f2e9', '#f6f2e9'])
        t.lathe([(0, .365), (.40, .365), (.455, .45)], 24, '#c98a35', GLOSS)
        for i in range(24):                                  # combed into loose loops
            a = R.uniform(0, TAU); r = R.uniform(.06, .22); cx, cy = .13 * math.cos(a) * R.random(), .13 * math.sin(a) * R.random(); q = R.uniform(1.4, 4.2); z = .375 + R.uniform(0, .065) * (1 - r * 1.8)
            t.tube([(cx + r * 1.15 * math.cos(a + q * v), cy + r * math.sin(a + q * v), z + .022 * math.sin(v * 5 + a)) for v in np.linspace(0, 1, 9)], .0145, R.choice(['#f0d48a', '#f4dc9c', '#e9c874']), 5, GLOSS)
        for a, c1 in ((.4, '#a8432c'), (.95, '#8f3524'), (1.5, '#b45038')):
            with t.at(.27 * math.cos(a), .27 * math.sin(a), .40, a, .25):
                t.box(0, 0, 0, .17, .10, .02, c1, .006, GLOSS)
        for i in range(12):
            a = R.uniform(3.3, 4.9); r = R.uniform(.2, .35); t.box(r * math.cos(a), r * math.sin(a), .39, .035, .02, .012, R.choice(['#3f8f4f', '#5aa557']), .003, GLOSS, rz=a)
        for i in range(7):
            a = R.uniform(1.9, 3.0); r = R.uniform(.24, .37); t.ball(r * math.cos(a), r * math.sin(a), .371, R.uniform(.018, .03), '#ee4318', 8, GLOSS, k=(1, 1, .25))
        if sticks:
            top = high if lift else .56
            for s in (-1, 1):
                a, b = np.array((-.02, s * .03 - .02, top)), np.array((1.02, s * .085 - .22, top + (.38 if lift else .12))); t.tube([a - (b - a) * .10, b], .017, '#7e1f18', 6, GLOSS, r1=.027)
            if lift:
                for i in range(15):
                    y = -.075 + .11 * (i % 5) / 4; x = -.05 + .15 * (i // 5) / 2 + R.uniform(-.012, .012); w = R.uniform(0, 6)
                    for e in (-1, 1):
                        t.tube([(x, y, top + .055)] + [(x + e * .035 + .018 * math.sin(v * 5 + w) + e * .03 * v, y + .016 * math.cos(v * 4 + w), top + .03 - v * (top - .40)) for v in np.linspace(0.04, 1, 10)], .0135, R.choice(['#f0d48a', '#f4dc9c', '#e9c874']), 5, GLOSS)


def halfplane(poly, x0, sg):
    out = []
    for (a, b), (c_, d) in zip(poly, poly[1:] + poly[:1]):
        i, j = (a - x0) * sg >= 0, (c_ - x0) * sg >= 0
        if i:
            out.append((a, b))
        if i != j:
            u = (x0 - a) / (c_ - a); out.append((x0, b + (d - b) * u))
    return out


def steak(k=1.0, lite=False):
    """A T-bone: a rim of fat, two cuts and the bone, upright, face to -Y; about 1 wide."""
    ol = [(-.47, .32), (-.42, .13), (-.24, .02), (.04, .0), (.30, .05), (.46, .18), (.50, .36), (.42, .51), (.22, .60), (.0, .66), (-.22, .70), (-.41, .63), (-.49, .48)]; q = np.array(curve(ol + ol[:1], 4)[:-1]); m0 = q.mean(0); inner = [tuple(m0 + (p - m0) * (.865, .84)) for p in q]
    bone = [(-.18, .605), (-.035, .575), (-.02, .32), (-.012, .15), (.065, .15), (.07, .32), (.085, .55), (.25, .525), (.262, .59), (.08, .645), (-.17, .682)]
    with t.at(k=k, rx=PI / 2), t.use(big=False):
        t.prism([tuple(p) for p in (q[::3] if lite else q)], -.055, .055, '#f3e2c4', .02, GLOSS)
        if lite:
            t.prism(halfplane(inner[::3], -.02, -1), .05, .074, '#c23224', .012, GLOSS); t.prism(halfplane(inner[::3], .09, 1), .05, .074, '#ab2219', .012, GLOSS); return
        for sd in (0, 1):
            with t.at(rx=PI * sd, k=(1, -1 if sd else 1, 1)):
                for x0, sg, c_ in ((-.035, -1, '#c23224'), (.095, 1, '#ab2219')):
                    t.prism(halfplane(inner, x0, sg), .05, .074, c_, .012, GLOSS)
                t.prism(bone, .05, .086, '#faf3e3', .012, GLOSS)
                for i in range(22):                          # the marbling
                    a, b = R.uniform(-.38, .42), R.uniform(.10, .56)
                    if -.08 < a < .14 or np.hypot((a - .0) / .43, (b - .33) / .27) > .86 or (b > .48 and a < .27):
                        continue
                    e = R.uniform(-.9, .9); L = R.uniform(.025, .06); t.tube([(a + L * v, b + L * v * e + .012 * math.sin(v * 5 + i), .0755) for v in np.linspace(-1, 1, 4)], .0075, '#f0b9a0', 4, GLOSS)


def can(k=1.0, a0=2.35, em=0):
    """A tin of Hola Ola, 1 tall."""
    with t.at(k=k), t.use(big=False):
        printed(.29, .07, .9, 'can', 44, a0); t.lathe([(.205, .985), (.215, 1.0), (.228, .995), (.232, .975), (.255, .945), (.29, .9)], 44, '#d5d9db', METAL); t.lathe([(0, .965), (.19, .965), (.206, .985)], 30, '#c3c8cb', METAL)
        t.lathe([(.29, .07), (.268, .028), (.235, .0), (.21, .0)], 44, '#d5d9db', METAL)
        with t.at(.02, 0, .975):
            t.box(.045, 0, 0, .13, .075, .012, '#aab0b4', .005, METAL); t.cyl(0, 0, 0, .018, .02, '#8d9397', 8, m=METAL)


def bulb(k=1.0, col='#ffc56e', em=1.0, cap='#1a3f2f'):
    """The flame shaped bulb of Pura Luz; its socket stands on z = 0."""
    with t.at(k=k), t.use(big=False):
        t.lathe([(.0, 1.0), (.03, .95), (.12, .80), (.215, .60), (.235, .47), (.20, .34), (.13, .245)], 20, col, LIGHT, em=em, j=0); t.lathe([(.13, .25), (.155, .24), (.155, .19), (.14, .18), (.155, .165), (.155, .115), (.14, .105), (.155, .09), (.15, .02), (.12, .0)], 16, cap, GLOSS)


HOOD = ['.......DDDDD.......', '.....DDPPPPPDD.....', '....DPLPPPPPPPD....', '....DPPDDDDDPPD....', '...DPPDKKKKKDPPD...', '...DPPDKKKKKDPPD...', '...DPPDKKKKKDPPD...', '..DDPPPDDDDDPPPDD..', '.DPPDPPLPPPLPPDPPD.', '.DPPPPPLPPPLPPPPPD.', 'DPLPPPPLPPPLPPPPPPD', 'DPLPDPPPPPPPPPDPPPD', 'DPPPDPPPPPPPPPDPPPD', 'DPPPDPPDDDDDPPDPPPD', 'DPPPDPDPPPPPDPDPPPD', 'DPPPDDPPPPPPPDDPPPD', 'DSSSDPPPPPPPPPDSSSD', '.DDDDSSSSSSSSSDDDD.', '....DDDDDDDDDDD....']
HEXP = ['.......GGG......', '......GPPPG.....', '.....GPPPWKG....', '.GGGGPPPPPPPG...', 'GPLPLPPPPPPG....', 'GPPPPPPPPGG.....', 'GPGGPPGPPG......', 'GPG.GG.GG.......', 'GPPG............', '.GGG............']


def pixels(rows, size, pal, deep=3, em=None, x=0, y=0, z=0, back=None, front=False):
    """A drawing in pixels, some cubes deep, standing upright and facing -Y."""
    h, w = len(rows), max(map(len, rows)); g = {}
    for r, row in enumerate(rows):
        for i, ch in enumerate(row):
            if ch in pal:
                for j in range(deep):
                    g[(i, j, h - 1 - r)] = pal[ch] if j < deep - 1 or not back else pal.get(back.get(ch, ch), pal[ch])
    t.voxels(g, size, x - w * size / 2, y - deep * size / 2, z, em=em, front=front)


def hoodie(size, main='#FF2F8E', dark='#8f1459', light='#ffa3d2', y=0, z=0, x=0, deep=3, em=0.0, front=False):
    pixels(HOOD, size, dict(P=main, D=dark, L=light, S=mix(main, dark, .5), K='#12081f', W='#f7f3ff'), deep, (lambda i, j, k, c_: em) if em else None, x, y, z, front=front)


FONT5 = dict(K=['X..X', 'X.X.', 'XX..', 'X.X.', 'X..X'], A=['.XX.', 'X..X', 'XXXX', 'X..X', 'X..X'], L=['X...', 'X...', 'X...', 'X...', 'XXXX'], Y=['X..X', 'X..X', '.XX.', '.X..', '.X..'], P=['XXX.', 'X..X', 'XXX.', 'X...', 'X...'], T=['XXXX', '.XX.', '.XX.', '.XX.', '.XX.'])


# ============================================================== the shops
def s_holdfast():
    w, d = 1.95, .98
    with t.at(-4.45, 2.2, .45), t.use(group='holdfast'):
        t.mark('holdfast', 0, 0, .9); plate(2.1, 1.12, '#5c635f', .05, STONE); W1, H1, H2 = .84, .98, 1.72
        with t.at(-w / 2 + W1 / 2, 0, .05):                  # the shop itself: glass, black steel, shoes on shelves
            shell(W1, d, H1, '#2b3230', .05, (-.34, .13, .02, .74), '#8d968f', '#a9b0a6'); D = d
            with t.at(0, -D / 2, 0):
                with t.at(.27, 0, 0):
                    door(0, .2, .58, '#c9f03c', '#0e1110', '#0e1110', .8)
                sign('holdfast', -.02, -.035, .875, .80, .15, board='#0e1110')
                with t.use(big=False):
                    for z0 in (.27, .5):
                        t.box(-.105, .17, z0, .46, .17, .014, '#d8dcd2', .003)
                    for i, (x0, z0, c1, c2) in enumerate(((-.31, .284, '#171c1d', '#c9f03c'), (-.1, .284, '#e8772e', '#edefe8'), (-.31, .514, '#8d968f', '#e8772e'), (-.1, .514, '#c9f03c', '#171c1d'), (-.29, .02, '#edefe8', '#c9f03c'), (-.09, .02, '#2f4a57', '#e8772e'))):
                        with t.at(x0, .12, z0, .25):
                            shoe(.185, c1, '#edefe8', c2, c2, lite=True)
                    t.box(-.105, -.012, .73, .5, .03, .02, '#0e1110', .003); t.lamp('lamps', -.1, .2, .7, 1.1, '#fff0d2', .04)
            with t.use(big=False):
                for s in (-1, 1):
                    t.box(s * (W1 / 2 - .02), 0, H1, .04, d, .05, '#0e1110', .006)
                t.box(0, -d / 2 + .02, H1, W1, .04, .05, '#0e1110', .006); t.box(-.1, .12, H1, .3, .22, .11, '#7f8783', .008); t.lathe([(0, .02), (.07, .02), (.075, 0)], 12, '#3a413e', METAL, -.1, .12, H1 + .11)
                for i in range(5):
                    t.box(-.1, .03 + i * .045, H1 + .112, .26, .014, .012, '#3a413e', .002)
        x0 = -w / 2 + W1; WW = w - W1                        # the climbing wall
        with t.at(x0 + WW / 2, 0, .05):
            with t.use(big=True):
                t.box(0, .10, 0, WW, d - .2, H2 - .08, '#252c29', .02, STONE); t.box(0, .12, H2 - .08, WW + .05, d - .18, .07, '#0e1110', .012)
            with t.at(-.02, -.18, H2 + .165):
                sign('holdfast', 0, 0, 0, 1.12, .21, board='#0e1110', thick=.04)
                with t.use(big=False):
                    for x in (-.42, .42):
                        t.box(x, .035, -.18, .03, .03, .16, '#3a413e', .003, METAL); t.tube([(x, .045, .02), (x, .24, -.17)], .009, '#3a413e', 5, METAL)
            gx, gz = np.linspace(-WW / 2, WW / 2, 6), np.linspace(0, H2 - .06, 8); hh = [[-.42 - (.16 * R.random() + .10 * sm(.45, 1.0, j / 7) if 0 < i < 5 else .0) * (1 if j > 0 else .2) for i in range(6)] for j in range(8)]
            P, C = [], []
            for j in range(7):
                for i in range(5):
                    a, b, c_, e = [(gx[i + o], hh[j + q][i + o], gz[j + q]) for o, q in ((0, 0), (1, 0), (1, 1), (0, 1))]; col = mix('#39423e', '#59635d', R.random())
                    for tr in (((a, b, c_), (a, c_, e)) if (i + j) % 2 else ((a, b, e), (b, c_, e))):
                        P += tr; C += [np.clip(col * R.uniform(.88, 1.1), 0, 1)] * 3
            P = np.array(P); fn = np.cross(P[1::3] - P[0::3], P[2::3] - P[0::3]); fn /= np.linalg.norm(fn, axis=1, keepdims=True)
            ch = [(float(np.linalg.norm(P[k + 1] - P[k])), float(np.linalg.norm(np.cross(P[k + 1] - P[k], P[k + 2] - P[k])) / np.linalg.norm(P[k + 1] - P[k])), np.arange(k, k + 3), None, 1.0) for k in range(0, len(P), 3)]
            for n_, (L, H, ix, _, dn) in enumerate(ch):
                e = (P[ix[1]] - P[ix[0]]) / L; u = (P[ix[2]] - P[ix[0]]) @ e; lo = min(0, u); ch[n_] = (max(L, u) - lo, H, ix, np.array([(0 - lo, 0), (L - lo, 0), (u - lo, H)]), dn)
            with t.use(big=True):
                t.emit(P, np.repeat(fn, 3, 0), np.arange(len(P)).reshape(-1, 3), np.array(C), STONE, charts=ch)
                for s in (-1, 1):                            # close the sides
                    o = 0 if s < 0 else 5; q = [(-.42 + .0, 0)]
            f = lambda x, z: float(np.interp(z, gz, [np.interp(x, gx, r) for r in hh]))
            with t.use(big=False):
                for i in range(30):
                    x, z = R.uniform(-.47, .47), R.uniform(.12, H2 - .2)
                    if -.36 < x < .30 and .72 < z < 1.42 or (x < -.1 and z < .62):
                        continue
                    t.blob(x, f(x, z) - .012, z, R.uniform(.03, .052), R.choice(['#c9f03c', '#c9f03c', '#c9f03c', '#e8772e', '#edefe8']), 2, .2, 1.4, GLOSS, k=(1.15, .7, .9))
                with t.at(-.30, -.60, .78, 0, 0, -.62):      # the shoe that holds on by itself
                    with t.at(0, 0, 0, 0, PI / 2):
                        with t.at(0, 0, -.02, k=(1, 1, 1)):
                            shoe(.80)
                with t.at(.33, f(.33, .52) - .015, .50, 0, PI / 2, 0):
                    with t.at(rz=1.25):
                        gecko(.42)
                r0 = [(-.36, -.60, H2 - .02), (-.355, -.63, H2 - .3), (-.35, f(-.35, .52) - .07, .56)]; t.tube([(-.36, -.2, H2)] + r0, .007, '#e8772e', 5, GLOSS); climber(-.345, f(-.35, .42) - .055, .34, '#e8772e')
                t.tube([(-.35, f(-.35, .3) - .05, .33), (-.33, -.62, .14), (-.36, -.72, .07), (-.30, -.80, .02)], .006, '#e8772e', 5, GLOSS); t.box(.1, -.60, .0, .92, .2, .055, '#c9f03c', .015, CARD); t.box(.1, -.6, .056, .3, .205, .004, '#0e1110', .001, CARD)
        with wall('b', w, d, .05), t.use(big=False):
            with t.at(-w / 2 + WW / 2 + .02, .026, 1.12, 0, PI / 2, 0):
                with t.at(rz=2.2):
                    gecko(1.02)
            for i in range(4):
                window(-.66 + i * .44, .36, .22, .34, '#0e1110', 2, 2)
            door(.86, .19, .5, '#3a413e', '#0e1110')
        with wall('l', w, d, .05), t.use(big=False):
            window(-.2, .34, .24, .36, '#0e1110', 2, 2); window(.2, .34, .24, .36, '#0e1110', 2, 2)
        t.lamp('lamps', .35, -.95, 1.55, .9, '#fff2d8', .05)


def climber(x, y, z, col):
    with t.at(x, y, z), t.use(big=False):
        sk = '#d9a477'; t.tube([(0, 0, 0), (0, .005, .11)], .03, col, 7, WOOD); t.ball(0, -.005, .155, .03, sk, 8, WOOD); t.lathe([(0, .19), (.026, .183), (.034, .16), (.031, .15)], 8, '#edefe8', GLOSS, 0, -.002, -.004)
        for a, b, c_ in (((.02, 0, .10), (.065, .0, .15), (.05, .03, .215)), ((-.02, 0, .10), (-.065, .0, .11), (-.09, .03, .165))):
            t.tube([a, b, c_], .012, sk, 5, WOOD)
        for a, b, c_ in (((.015, 0, .0), (.075, -.025, .01), (.07, .03, -.07)), ((-.015, 0, .0), (-.055, -.03, -.03), (-.045, .03, -.11))):
            t.tube([a, b, c_], .015, '#22303a', 5, WOOD); t.ball(*c_, .018, '#c9f03c', 6, GLOSS)


def s_horae():
    w, d, H = 1.72, 1.24, .96; st, rose = '#d9d2c3', '#c98b6b'
    with t.at(.42, 2.36, .02), t.use(group='horae'):
        t.mark('horae', 0, 0, 1.5); plate(1.9, 1.42, '#b9ae9a', .05, STONE)
        with t.at(0, 0, .05):
            with t.use(big=True):
                t.box(0, 0, 0, w, d, .09, '#bdb3a0', .012, STONE); t.box(0, 0, .09, w - .06, d - .06, H - .09, st, .012, STONE); t.box(0, 0, H, w + .06, d + .06, .05, '#eae4d7', .014, STONE); t.box(0, 0, H + .05, w - .02, d - .02, .05, st, .01, STONE)
                t.box(0, 0, H + .10, 1.0, 1.0, .09, '#eae4d7', .014, STONE); t.box(0, 0, H + .19, .84, .84, 1.36, st, .014, STONE); t.box(0, 0, H + 1.55, .96, .96, .07, '#eae4d7', .016, STONE)
            z1 = H + 1.62
            with t.use(big=False):
                for sx in (-1, 1):
                    for sy in (-1, 1):
                        t.box(sx * .4, sy * .4, H + .19, .1, .1, 1.36, '#e8e1d3', .01, STONE); t.box(sx * .37, sy * .37, z1, .13, .13, .36, st, .012, STONE); t.lathe([(0, .16), (.012, .12), (.03, .09), (.02, .05), (.04, 0)], 8, rose, METAL, sx * .44, sy * .44, z1 - .0 + .0)
                for i in range(4):                           # the open belfry with one bell
                    with t.at(rz=i * PI / 2):
                        with t.at(0, -.42, z1, 0, PI / 2):
                            a = [(-.31, .0), (-.31, .36), (.31, .36), (.31, .0), (.2, .0)] + [(.2 * math.cos(q), .12 + .2 * math.sin(q)) for q in np.linspace(0, PI, 9)] + [(-.2, .0)]; t.prism(a, -.08, .0, st, .006, STONE)
                t.lathe([(0, .17), (.04, .165), (.075, .10), (.09, .03), (.12, .0), (.10, -.01)], 16, '#b98a3a', METAL, 0, 0, z1 + .10); t.tube([(-.36, 0, z1 + .28), (.36, 0, z1 + .28)], .014, '#4a3a2c', 5, WOOD)
            with t.use(big=True):
                t.box(0, 0, z1 + .36, .94, .94, .06, '#eae4d7', .014, STONE, bottom=True)
                t.lathe([(0, .60), (.04, .585), (.12, .52), (.24, .37), (.34, .18), (.385, .07), (.42, .04), (.42, .0)], 28, rose, METAL, 0, 0, z1 + .42)
            with t.use(big=False):
                for i in range(8):
                    a = TAU * (i + .5) / 8; t.tube([(r * math.cos(a), r * math.sin(a), z1 + .42 + z) for r, z in ((.05, .592), (.13, .525), (.25, .375), (.35, .185), (.40, .07))], .011, mix(rose, '#ffffff', .22), 5, METAL)
                t.lathe([(0, .30), (.008, .29), (.012, .17), (.04, .14), (.045, .11), (.025, .07), (.05, .0)], 12, '#d9a37e', METAL, 0, 0, z1 + 1.0)
                for i in range(4):
                    with t.at(rz=i * PI / 2):
                        with t.at(0, -.425, H + 1.06):
                            dialface(.305, 1.0, rose, None)
                        t.mark('clock%d' % i, 0, -.445, H + 1.06)
                        for x in (-.16, .16):                # slits below the clock
                            t.sheet([(x - .035, -.424, H + .36), (x + .035, -.424, H + .36), (x + .035, -.424, H + .60), (x - .035, -.424, H + .60)], '#2c3a42', GLASS, em=.7); t.box(x, -.43, H + .335, .11, .03, .02, '#eae4d7', .004, STONE)
            with wall('f', w - .06, d - .06):
                for x in (-.56, .56):
                    arch(x, .22, .32, .30, st, rose); 
                    with t.use(big=False):
                        t.box(x, -.035, .20, .42, .09, .03, '#eae4d7', .006, STONE)
                        with t.at(x, -.055, .232):
                            watch(.36, R.choice(['#8a5a3c', '#2b2f38']), '#d9dcde' if x < 0 else rose)
                arch(0, .09, .30, .40, st, rose, door_=True); sign('horae', 0, -.02, .785, .78, .182, board=None)
                with t.use(big=False):
                    for s in (-1, 1):
                        t.lathe([(0, .17), (.03, .15), (.045, .10), (.03, .05), (.02, .04)], 8, '#ffe2ae', LIGHT, s * .27, -.08, .50, em=1); t.box(s * .27, -.04, .54, .02, .08, .02, rose, .004, METAL); t.lamp('lamps', s * .27, -.17, .52, .6, WARM, .03)
                    olive(-.31, -.26, 0); olive(.31, -.26, 0)
            for sd in 'lr':
                with wall(sd, w - .06, d - .06):
                    for x in (-.33, .33):
                        arch(x, .22, .26, .30, st, rose)
            with wall('b', w - .06, d - .06):
                for x in (-.5, 0, .5):
                    arch(x, .22, .26, .30, st, rose)


def arch(x, z, w, h, wallc, trim, door_=False, em=.9):
    """An arched window (or door) laid on a wall."""
    r = w / 2; q = [(x - r, z), (x + r, z), (x + r, z + h)] + [(x + r * math.cos(a), z + h + r * math.sin(a)) for a in np.linspace(0, PI, 11)[1:-1]] + [(x - r, z + h)]; tr = tessellate_polygon([[Vector((a, b, 0)) for a, b in q]]); q = np.array(q)
    tr = [(a, b, c_) if np.cross(q[b] - q[a], q[c_] - q[a]) > 0 else (a, c_, b) for a, b, c_ in tr]; t.emit(np.column_stack([q[:, 0], np.full(len(q), -.004), q[:, 1]]), np.tile([0, -1.0, 0], (len(q), 1)), tr, rgb('#3a2a22' if door_ else '#33434b'), GLASS, em=em if not door_ else .8)
    with t.use(big=False):
        o = [(x - r - .012, z)] + [(x - r - .012, z + h)] + [(x + (r + .012) * math.cos(a), z + h + (r + .012) * math.sin(a)) for a in np.linspace(PI, 0, 13)[1:-1]] + [(x + r + .012, z + h), (x + r + .012, z)]; t.tube([(a, -.012, b) for a, b in o], .019, trim, 6, METAL); t.box(x, -.01, z, .012, .016, h + r * .96, trim, .002, METAL); t.box(x, -.01, z + h, w, .016, .012, trim, .002, METAL)


def olive(x, y, z):
    with t.at(x, y, z), t.use(big=False):
        t.lathe([(0, .10), (.05, .10), (.062, .11), (.066, .09), (.05, .02), (.046, 0)], 10, '#b9704a', CARD); t.tube([(0, 0, .09), (.012, 0, .16), (-.004, .004, .23)], .012, '#7a6a52', 5, WOOD); t.blob(0, 0, .275, .075, '#8f9f72', 2, .3, 2.6, col2='#b6c096')


def s_fragua():
    w, d, H = 1.74, 1.16, 1.0; soot, st = '#2a2623', '#8b857c'
    with t.at(-1.62, 2.24, .02), t.use(group='fragua'):
        t.mark('fragua', 0, 0, 1.0); plate(1.92, 1.36, '#6f675c', .05, STONE)
        with t.at(0, 0, .05):
            shell(w, d, H, soot, .08, (-.78, .34, .0, .70), '#5b4a3e', '#4a423b', m=WOOD)
            with t.use(big=False):
                for s in (-1, 1):                            # stones up the corners
                    for k in range(7):
                        t.box(s * (w / 2 - .045), -d / 2 + .02, k * .141, .15 + .04 * (k % 2), .11, .136, st, .014, STONE, j=.09)
                for k in range(5):
                    t.box(.39 + .0, -d / 2 + .02, k * .141, .10 + .03 * (k % 2), .11, .136, st, .014, STONE, j=.09)
                t.box(-.22, -d / 2 - .005, .70, 1.2, .1, .09, '#4b3526', .01, WOOD)
            with t.use(big=False):                           # the hearth
                for k in range(3):
                    for i in range(5):
                        t.box(-.60 + i * .135 + (k % 2) * .03, .16, k * .1, .128, .34, .094, '#8c4c36', .008, STONE, j=.10)
                t.box(-.30, .16, .30, .78, .40, .04, '#5a5048', .008, STONE)
                for i in range(26):
                    a, b = R.uniform(-.25, .25), R.uniform(-.12, .12); t.blob(-.32 + a, .14 + b, .355 + R.uniform(0, .035), R.uniform(.024, .042), R.choice(['#ff5a1f', '#ff8a3d', '#ffb347', '#3a1a12']), 1, .2, 2, FIRE, facet=True)
                hood = [(.30, 0), (.30, .03), (.12, .24), (.12, .34)]
                loft([[(-.30 + sx * a * 1.15, .18 + sy * a * .72, .66 + z) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for a, z in hood], '#3d3733', METAL, caps=False); loft([[(-.30 + sx * a * 1.1, .18 + sy * a * .66, .66 + z) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))][::-1] for a, z in hood], '#1c1816', METAL, caps=False)
            t.mark('fire', -.32, .12, .40); t.lamp('fire', -.32, .06, .47, 5.2, '#ff7a30', .09); t.lamp('fire', -.32, -.42, .34, 1.6, '#ff8a3d', .10); t.lamp('lamps', .58, -.78, .82, .5, WARM, .03)
            with t.use(big=False):
                with t.at(.10, .43, .52):
                    t.box(.0, .0, .06, .62, .02, .03, '#4b3526', .004, WOOD)
                    for i in range(5):
                        with t.at(-.24 + i * .12, -.02, .055, 0, 0, PI / 2):
                            knife(.30, .8 + .1 * (i % 2), R.choice(['#6b3f26', '#2b211c', '#8a5a34']), both=False)
                door(.63, .24, .56, '#5a3a26', '#8b857c', '#c99a3e', .5)
            with t.at(-.36, -d / 2 - .20, 0), t.use(big=False):   # anvil on a stump, a bar still hot
                t.cyl(0, 0, 0, .085, .15, '#7a5a3c', 11, .008, WOOD); t.box(0, 0, .15, .11, .075, .03, '#4c5052', .006, METAL); t.box(0, 0, .18, .06, .05, .035, '#4c5052', .006, METAL); t.box(-.01, 0, .213, .20, .075, .038, '#6b7073', .007, METAL); loft([[(x, .034 * f * math.cos(a), .235 + .018 * f * math.sin(a)) for a in np.linspace(0, TAU, 9)[:-1]] for x, f in ((.088, 1), (.13, .7), (.175, .12))], '#6b7073', METAL)
                t.box(-.06, .0, .251, .15, .022, .013, '#ff7a2a', .003, FIRE); t.tube([(-.13, .0, .257), (-.30, -.03, .24)], .007, '#3a3633', 5, METAL); t.mark('anvil', -.03, 0, .27)
            person(-.58, -d / 2 - .22, 0, '#5a3a26', .6, k=1.08); person(.12, -d / 2 - .34, 0, '#2f5f8f')
        with t.at(0, 0, .05):
            gable(w, d, H, .52, '#3f3a38', soot, .10, .05, 5, ridge='#2b2725')
            with t.at(.27, -.02, H + .52 + .245):
                sign('fragua', .0, .0, .0, 1.22, .282, board='#171412', thick=.045, both=True)
                with t.use(big=False):
                    for x in (-.45, .45):
                        t.box(x, .03, -.26, .035, .035, .15, '#1c1816', .004, METAL); t.tube([(x, .04, -.02), (x, .26, -.32)], .010, '#1c1816', 5, METAL)
            with t.at(-.50, -d / 2 - .10, H - .035, 0, -.12):   # the big one over the door
                knife(1.12, 1.0)
            with t.use(big=False):
                for x in (-.35, .32):
                    t.box(x, -d / 2 - .03, H - .11, .03, .14, .03, '#1c1816', .004, METAL)
            cx, cy = -.42, .22                               # chimney, brick by brick
            with t.use(big=True):
                t.box(cx, cy, H + .10, .27, .27, .92, '#7f4a38', .012, STONE)
            with t.use(big=False):
                for k in range(8):
                    for i in range(4):
                        with t.at(cx, cy, H + .34 + k * .085, i * PI / 2 + (k % 2) * PI):
                            t.box(-.066, -.137, 0, .124, .012, .075, R.choice(['#8f5340', '#9c5c46', '#7a4433', '#a86a50']), .004, STONE, j=.05); t.box(.068, -.137, 0, .122, .012, .075, R.choice(['#8f5340', '#9c5c46', '#7a4433']), .004, STONE, j=.05)
                t.box(cx, cy, H + 1.02, .33, .33, .05, '#5a5048', .01, STONE); t.cyl(cx, cy, H + 1.07, .075, .10, '#a8593c', 12, .008, CARD)
            t.mark('chimney', cx, cy, H + 1.18)
            with wall('b', w, d), t.use(big=False):
                for x in (-.45, .1, .6):
                    window(x, .42, .24, .28, '#4b3526', 2, 2)
            for sd in 'lr':
                with wall(sd, w, d), t.use(big=False):
                    window(.05, .42, .26, .30, '#4b3526', 2, 2)
            with t.use(big=False):                           # firewood
                for k in range(4):
                    for i in range(6 - k):
                        with t.at(w / 2 + .075, -.36 + i * .075 + k * .037, .037 + k * .064, 0, 0, PI / 2):
                            t.cyl(0, 0, -.08, .036, .16, '#a67c4f', 8, .004, WOOD, bottom=True, j=.08)


def s_kalypt():
    s = .1; Wn, Dn = 22, 12; g, E = {}, {}; base = ['#2a1458', '#33186a', '#2f1560', '#3a1c74']; deep = '#1a0c33'; lit = ['#ff2f8e', '#3de0ff', '#ffd447', '#ffa3d2', '#8f6bff']

    def top(i, j):
        return 19 if i >= 14 else 13 if i >= 3 else 10
    for i in range(Wn):
        for j in range(Dn):
            for k in range(top(i, j)):
                if 0 < i < Wn - 1 and 0 < j < Dn - 1 and 0 < k < top(i, j) - 1 and not (5 <= i <= 14 and j <= 4 and k <= 6):
                    if top(i - 1, j) > k and top(i + 1, j) > k:
                        continue
                if 5 <= i <= 12 and j <= 2 and k <= 5:
                    continue                                 # the way in
                g[(i, j, k)] = deep if k == 0 else (R.choice(base) if (i * 7 + k * 3 + j) % 5 else '#4a2590')
                if k == top(i, j) - 1:
                    g[(i, j, k)] = '#ff2f8e' if (i in (3, 14, 0, Wn - 1, 13, 2) or j in (0, Dn - 1)) else '#43207f'
    for i in range(5, 13):
        for k in range(6):
            g[(i, 3, k)] = '#7a1f7e' if (i + k) % 2 else '#5f1a86'; E[(i, 3, k)] = .55
        g[(i, 0, 6)] = g[(i, 1, 6)] = '#ff2f8e'
    for i0, k0, dk in [(15 + 3 * a, 8 + 3 * b, 1) for a in range(2) for b in range(3)] + [(18, 2, 1), (15, 2, 1)]:
        c1 = R.choice(lit)
        for a in range(2):
            for b in range(2):
                g[(i0 + a, 0, k0 + b)] = c1; E[(i0 + a, 0, k0 + b)] = 1 if (a + b) % 3 else .7
    for j0 in (2, 5, 8):
        for k0 in (3, 7, 11, 15):
            c1 = R.choice(lit)
            for a in range(2):
                for b in range(2):
                    g[(Wn - 1, j0 + a, k0 + b)] = c1; E[(Wn - 1, j0 + a, k0 + b)] = R.choice([1, .7])
                    if k0 < 8:
                        g[(0, j0 + a, k0 + b)] = c1; E[(0, j0 + a, k0 + b)] = .8
    for i0 in (2, 6, 10, 15, 18):
        for k0 in (3, 7) + ((11, 15) if i0 > 13 else ()):
            c1 = R.choice(lit)
            for a in range(2):
                for b in range(2):
                    g[(i0 + a, Dn - 1, k0 + b)] = c1; E[(i0 + a, Dn - 1, k0 + b)] = R.choice([1, .7])
    with t.at(3.55, 2.32, .02), t.use(group='kalypt'):
        t.mark('kalypt', 0, 0, 1.2); plate(2.46, 1.5, '#170a2b', .05, GLOSS)
        with t.at(0, 0, .05):
            t.voxels(g, s, -Wn * s / 2, -Dn * s / 2, 0, GLOSS, lambda i, j, k, c_: E.get((i, j, k), 0))
            px = .054; letters = 'KALYPT'; x0 = -.78 - .0       # the name, in cubes of light
            with t.at(-.27, -Dn * s / 2 - .03, 1.30):
                gg = {}; cx = 0
                for ch in letters:
                    rows = FONT5[ch]
                    for r, row in enumerate(rows):
                        for q, v in enumerate(row):
                            if v == 'X':
                                gg[(cx + q, 0, 4 - r)] = '#ff2f8e'
                    cx += 5
                t.voxels(gg, px, -(cx - 1) * px / 2, -px / 2, .06, NEON, lambda i, j, k, c_: 1.0)
                with t.use(big=False):
                    t.box(0, .035, .02, (cx + 1) * px, .03, 7 * px, '#0b0716', .006, GLOSS)
            t.lamp('neon', -.27, -Dn * s / 2 - .24, 1.46, 2.4, '#ff2f8e', .16); t.lamp('neon', -.27, -Dn * s / 2 - .30, .86, .9, '#ff2f8e', .16); t.lamp('neon', -.18, -Dn * s / 2 + .16, .42, 1.3, '#ff6fb4', .08)
            for i, (a, b, l_) in enumerate((('#ff2f8e', '#8f1459', '#ffa3d2'), ('#3de0ff', '#14607a', '#c8f6ff'), ('#ffd447', '#a3701a', '#fff0b0'))):
                hoodie(.0165, a, b, l_, -Dn * s / 2 + .15, .13, -.46 + i * .28 + .06, 1, front=True)
            with t.use(big=False):
                t.tube([(-.6, -Dn * s / 2 + .15, .455), (.3, -Dn * s / 2 + .15, .455)], .008, '#b9bcc4', 5, METAL)
            hoodie(.074, y=.05, z=1.30, x=-.30, deep=5); 
            with t.at(.78, -.30, 1.9):
                pixels(HEXP, .052, dict(G='#1f7a3a', P='#46d068', L='#b8f36a', W='#ffffff', K='#0b0716'), 3)
            sign('cover', .72, -Dn * s / 2 - .02, .60, .62, .14, board='#0b0716', em=.9)
            with t.use(big=False):
                for i in range(3):
                    t.box(.95, .38, 1.9 + i * .1, .1, .1, .1, ['#ff2f8e', '#4a2590', '#3de0ff'][i], .004, GLOSS, em=0 if i == 1 else .8)
            person(-.62, -.80, 0, '#ff2f8e', hat='#8f1459'); person(-.48, -.84, 0, '#33186a', hat='#170a2b', k=.95)


def s_longhand():
    w, d, H = 1.46, .98, .78; cb, cr = '#2140c4', '#f6f2e9'
    with t.at(-1.92, -.20, .02), t.use(group='longhand'):
        t.mark('longhand', 0, 0, 1.0); plate(1.66, 1.2, '#c9a56a', .05, WOOD)
        with t.at(0, 0, .05):
            shell(w, d, H, cr, .06, (-.62, .62, .28, .67), '#f0d48a', '#b98c55')
            with wall('f', w, d), t.use(big=False):
                t.box(0, -.07, .26, 1.34, .20, .035, '#8a5a34', .008, WOOD, bottom=True)
                for i in range(14):
                    t.box(-.65 + i * .1, -.012, .02, .088, .024, .235, cb, .004, WOOD, j=.05)
                for x in (-.66, .66):
                    t.box(x, -.02, .28, .06, .05, .42, '#5a3520', .006, WOOD)
                t.box(0, -.03, .665, 1.38, .06, .045, '#5a3520', .006, WOOD)
                for i in range(46):                          # the curtain is dough, pulled as long as the door
                    x = -.60 + 1.2 * i / 45
                    if abs(x - .12) < .11:
                        continue
                    L = .16 + .045 * math.sin(i * .9) + R.uniform(-.02, .03) + (.10 if abs(x) > .42 else 0); t.tube([(x + .005 * math.sin(v * 6 + i), -.035 - .012 * math.sin(v * 3 + i * .7), .665 - L * v) for v in np.linspace(0, 1, 6)], .0085, R.choice(['#f0d48a', '#f6e0a4', '#e8c878']), 5, GLOSS)
                for x in (-.45, -.18, .42):
                    with t.at(x, -.08, .296):
                        bowl(.13, True, False, R.choice([cb, '#ee4318', cb]), lite=True)
                for x in (-.5, -.25, .0, .25, .5):
                    t.cyl(x, -.27, .135, .05, .022, '#ee4318', 12, .006, CARD); t.cyl(x, -.27, 0, .012, .135, '#5a3520', 6, m=WOOD); t.cyl(x, -.27, 0, .038, .012, '#5a3520', 10, .003, WOOD)
                person(.12, .20, .03, '#ffffff', hat='#ffffff', k=1.3)
            t.lamp('lamps', 0, -.18, .66, 1.8, '#ffd08a', .05); t.lamp('lamps', 0, -d / 2 - .25, .60, .7, '#ff9a5a', .05)
            with wall('r', w, d), t.use(big=False):
                door(-.18, .22, .56, cb, '#5a3520', '#f0d48a', .7); sign('menu', .2, -.012, .48, .26, .26, board='#5a3520', thick=.02)
            with wall('l', w, d), t.use(big=False):
                window(-.18, .36, .24, .28, '#5a3520', 3, 2, 1.0); window(.2, .36, .24, .28, '#5a3520', 3, 2, .8)
            with wall('b', w, d), t.use(big=False):
                door(.45, .2, .54, cb, '#5a3520', '#f0d48a', .6); window(-.35, .36, .3, .28, '#5a3520', 3, 2, .8); window(.08, .36, .3, .28, '#5a3520', 3, 2, .6)
            ox, oy, z0, h = w / 2 + .17, d / 2 + .19, H, .30     # a hipped roof with lifted corners
            def rf(u, v):                                    # u, v from -1 to 1 over the eaves
                m0 = max(abs(u) * 1.0, abs(v)); e = max(0, (abs(u) - (1 - oy / ox)) / (oy / ox)); q = max(abs(v), e); return z0 + h * (1 - q) ** .82 * 1.0 + .085 * (abs(u) * abs(v)) ** 5 - .03 * q
            n, m = 29, 21; U, V = np.linspace(-1, 1, n), np.linspace(-1, 1, m); P = np.array([(u * ox, v * oy, rf(u, v)) for v in V for u in U]); i_, j_ = np.meshgrid(np.arange(m - 1), np.arange(n - 1), indexing='ij'); a_ = (i_ * n + j_).ravel()
            tri = np.concatenate([np.stack([a_, a_ + 1, a_ + n + 1], 1), np.stack([a_, a_ + n + 1, a_ + n], 1)]); fn = np.cross(P[tri[:, 1]] - P[tri[:, 0]], P[tri[:, 2]] - P[tri[:, 0]]); Nn = np.zeros_like(P)
            for q in range(3):
                np.add.at(Nn, tri[:, q], fn)
            Nn /= np.linalg.norm(Nn, axis=1, keepdims=True)
            with t.use(big=True):
                t.emit(P, Nn, tri, t.tone(cb), GLOSS, charts=[(2 * ox, 2 * oy, np.arange(len(P)), P[:, :2] + (ox, oy), 1.0)]); t.emit(P - (0, 0, .035), -Nn, tri[:, ::-1], t.tone('#5a3520'), WOOD, charts=[(2 * ox, 2 * oy, np.arange(len(P)), P[:, :2] + (ox, oy), .5)])
            with t.use(big=False):
                for s in (-1, 1):                            # ribs of tile
                    for i in range(17):
                        u = -.96 + 1.92 * i / 16; e = max(0, (abs(u) - (1 - oy / ox)) / (oy / ox)); vs = np.linspace(1, max(e, .0), 7); t.tube([(u * ox, s * v * oy, rf(u, v) + .010) for v in vs], .017, mix(cb, '#10206a', .25), 6, GLOSS)
                    for i in range(11):
                        v = -.92 + 1.84 * i / 10; us = np.linspace(1, 1 - (1 - abs(v)) * oy / ox, 5); t.tube([(s * u * ox, v * oy, rf(u, v) + .010) for u in us], .017, mix(cb, '#10206a', .25), 6, GLOSS)
                    for k in (-1, 1):
                        t.tube([(s * (1 - q * oy / ox) * ox, k * (1 - q) * oy, rf(1 - q * oy / ox, 1 - q) + .022) for q in np.linspace(0, .98, 8)], .026, '#f0d48a', 6, GLOSS)
                rim = [(u * ox, v * oy, rf(u, v) - .014) for u, v in [(-1 + 2 * i / 14, -1) for i in range(14)] + [(1, -1 + 2 * i / 10) for i in range(10)] + [(1 - 2 * i / 14, 1) for i in range(14)] + [(-1, 1 - 2 * i / 10) for i in range(11)]]; t.tube(rim, .022, '#f0d48a', 6, GLOSS, cap=False); hx = ox - oy; t.tube([(-hx, 0, z0 + h + .02), (hx, 0, z0 + h + .02)], .032, '#f0d48a', 7, GLOSS)
                for x in (-.70, .70, -.42, .42):
                    lantern(x, -oy + .05, z0 - .04 if abs(x) < .5 else z0 + .0)
            sign('longhand', 0, -oy - .045, z0 + .085, .86, .235, rx=-.10, board='#10206a', thick=.035)
            with t.at(0, .02, z0 + h + .0):
                with t.use(big=False):
                    t.box(0, 0, -.06, .46, .30, .08, '#5a3520', .01, WOOD)
                bowl(.68, high=1.0); t.mark('bowl', 0, 0, .40)


def lantern(x, y, z, k=1.0, col='#ee4318'):
    with t.at(x, y, z, k=k), t.use(big=False):
        t.tube([(0, 0, 0), (0, 0, -.05)], .005, '#2b211c', 4, WOOD); t.lathe([(.028, .0), (.03, -.012), (.055, -.03), (.066, -.06), (.055, -.09), (.03, -.108), (.028, -.12)], 12, col, LIGHT, 0, 0, -.05, em=.85); t.lathe([(0, .012), (.03, .01), (.03, -.004)], 10, '#f0d48a', GLOSS, 0, 0, -.045); t.tube([(0, 0, -.17), (0, 0, -.22)], .008, '#f0d48a', 5, CARD)


def s_rica():
    w, d, H = 1.72, 1.12, 1.02; bk, rd, cr = '#1c1716', '#b3201b', '#f6ebd6'
    with t.at(3.38, -.10, .02), t.use(group='rica'):
        t.mark('rica', 0, 0, 1.0); plate(1.92, 1.36, '#8d8378', .05, STONE)
        with t.at(0, 0, .05):
            shell(w, d, H, bk, .06, (-.74, .28, .24, .72), cr, '#6b5a4c', m=WOOD); y = -d / 2
            with t.use(big=False):
                for i in range(18):
                    t.box(-.81 + i * .0953, y - .008, 0, .088, .018, .235 if -.74 < -.81 + i * .0953 < .28 else .0001 + .235, mix(bk, '#4a3a30', .35), .003, WOOD, j=.12)
                for i in range(5):                           # cream tiles behind the counter
                    for k in range(6):
                        t.box(-.62 + i * .2, d / 2 - .085, .28 + k * .072, .19, .012, .066, cr, .004, GLOSS, j=.04)
                t.tube([(-.74, y + .16, .685), (.28, y + .16, .685)], .010, '#b9bcbf', 6, METAL); t.box(-.23, y + .02, .225, 1.02, .16, .03, '#d8c9ae', .006, STONE)
                for i, kind in enumerate(('ribs', 'ham', 'links', 'ham', 'ribs', 'links')):
                    hang(-.66 + i * .165, y + .16, .685, kind)
                for i in range(4):
                    with t.at(-.60 + i * .22, y + .0, .256, .0, -.5):
                        steak(.13, lite=True)
            t.lamp('lamps', -.23, y + .30, .66, 1.7, '#ffe0b8', .05); t.lamp('lamps', .55, y - .20, .60, .6, WARM, .04)
            with wall('f', w, d):
                door(.56, .27, .60, rd, bk, '#c99a3e', .8); awning(-.23, .86, 1.10, .27, .13, (rd, cr), 10); sign('rica', 0, -.03, H + .19, 1.30, .374, board='#4a0d0a', thick=.05, both=True)
                with t.use(big=False):                       # noren over the door
                    for i in range(4):
                        a = .56 - .16 + i * .081; u = SIGNS['noren']; du = (u[2] - u[0]) / 4; t.sheet([(a, -.062, .47), (a + .077, -.062, .47), (a + .077, -.05, .66), (a, -.05, .66)], '#ffffff', SIGN, 2, 3, (u[0] + du * i, u[1], u[0] + du * (i + 1), u[3]), both=True, bend=lambda p, q: .010 * math.sin(p * PI) * (1 - q), j=0)
                    t.tube([(.38, -.052, .662), (.74, -.052, .662)], .009, '#8a5a34', 6, WOOD); lantern(.80, -.10, .80, 1.05, '#b3201b')
            with t.use(big=True):
                for s in (-1, 1):
                    t.box(s * (w / 2 - .025), 0, H, .05, d, .07, '#2b2321', .008)
                t.box(0, d / 2 - .025, H, w - .1, .05, .07, '#2b2321', .008); t.box(0, -d / 2 + .025, H, w - .1, .05, .07, '#2b2321', .008)
            with t.at(.34, .14, H), t.use(big=False):         # the house cut, on the roof
                t.box(0, 0, 0, .5, .24, .05, '#4a3a30', .008, WOOD); t.box(-.16, 0, .05, .03, .05, .12, '#3a3633', .004, METAL); t.box(.16, 0, .05, .03, .05, .12, '#3a3633', .004, METAL)
                with t.at(0, 0, .09, -.10):
                    steak(.92)
            with t.at(-.52, .22, H), t.use(big=False):
                t.box(0, 0, 0, .26, .22, .12, '#7f8783', .008, METAL); t.cyl(0, 0, .12, .05, .22, '#8d9397', 10, .006, METAL); t.lathe([(0, .07), (.085, .03), (.085, .015), (.04, .01)], 10, '#8d9397', METAL, 0, 0, .34)
            t.mark('vent', -.52, .22, H + .44)
            with t.at(.62, y - .42, -.03, .12), t.use(big=False):  # charcoal
                t.box(0, 0, .13, .44, .20, .085, '#25211f', .01, METAL); t.box(0, 0, .19, .40, .16, .012, '#ff6a26', .002, FIRE)
                for i in range(22):
                    t.blob(R.uniform(-.185, .185), R.uniform(-.065, .065), .205, R.uniform(.014, .022), R.choice(['#ff5a1f', '#ff8a3d', '#4a2018', '#2a1612']), 1, .2, 2, FIRE, facet=True)
                for i in range(12):
                    t.tube([(-.19 + i * .0345, -.095, .222), (-.19 + i * .0345, .095, .222)], .004, '#8d9397', 4, METAL)
                for i in range(5):
                    x = -.15 + i * .075; t.tube([(x, -.17, .234), (x, .09, .234)], .005, '#d8b98a', 4, WOOD)
                    for q in range(4):
                        t.box(x, -.065 + q * .045, .222, .034, .034, .026, ['#7e2f20', '#8f3a26', '#3f8f4f', '#a34a2e'][(q + i) % 4], .007, GLOSS)
                for sx in (-1, 1):
                    for sy in (-1, 1):
                        t.tube([(sx * .19, sy * .08, .14), (sx * .215, sy * .10, .02)], .010, '#25211f', 5, METAL)
                t.mark('grill', 0, 0, .24); t.lamp('fire', 0, 0, .33, .75, '#ff7a30', .07)
            person(.28, y - .52, -.03, '#b3201b', .5, hat='#f6ebd6')
            with wall('b', w, d), t.use(big=False):
                door(-.5, .24, .58, '#4a3a30', cr, '#c99a3e', .5); window(.05, .42, .26, .28, cr, 2, 2); window(.5, .42, .26, .28, cr, 2, 2)
            for sd in 'lr':
                with wall(sd, w, d), t.use(big=False):
                    window(-.2, .42, .24, .28, cr, 2, 2); window(.24, .42, .24, .28, cr, 2, 2)


def hang(x, y, z, kind):
    with t.at(x, y, z), t.use(big=False):
        t.tube([(0, 0, 0), (.01, 0, -.03), (0, 0, -.055)], .005, '#b9bcbf', 4, METAL)
        if kind == 'ham':
            t.lathe([(0, 0), (.014, -.005), (.016, -.05), (.045, -.10), (.062, -.16), (.05, -.215), (0, -.235)], 10, '#a63a2a', GLOSS, 0, 0, -.05, cols=['#f3e2c4', '#f3e2c4', '#f0d4b0', '#b8452f', '#a02f22', '#a02f22', '#f3e2c4'])
        elif kind == 'ribs':
            t.box(0, 0, -.27, .115, .03, .215, '#a83224', .012, GLOSS)
            for i in range(5):
                t.box(0, -.018, -.255 + i * .042, .10, .012, .018, '#f3e2c4', .005, GLOSS)
        else:
            for s in (-1, 1):
                for i in range(4):
                    t.ball(s * .018 + .006 * math.sin(i * 2), 0, -.075 - i * .046, .020, '#8f2d22', 7, GLOSS, k=(.85, .85, 1.3))


def s_puraluz():
    w, d, H = 1.5, .98, .74; fir, gl = '#14392b', '#ffc56e'
    with t.at(-.52, -1.98, .02), t.use(group='puraluz'):
        t.mark('puraluz', 0, 0, .9); plate(1.72, 1.2, '#e9e4d6', .05, CARD)
        with t.at(0, 0, .05):
            shell(w, d, H, fir, .06, (-.66, .22, .20, .60), '#1a3f2f', '#8a6a48', m=WOOD); y = -d / 2
            with wall('f', w, d), t.use(big=False):
                for i in range(12):
                    t.box(-.69 + i * .1255, -.009, 0, .118, .02, .19, mix(fir, '#2a5a45', .35), .004, WOOD, j=.06)
                f = '#c99a3e'
                for x in (-.67, -.375, -.08, .225):
                    t.box(x, -.016, .19, .026, .04, .425, f, .005, METAL)
                t.box(-.22, -.016, .605, .92, .04, .026, f, .005, METAL); t.box(-.22, -.03, .175, .94, .07, .026, f, .006, METAL)
                for r in range(4):                           # strings in the window
                    string((-.66, .07 + r * .02, .58 - r * .085), (.21, .07 + r * .02, .58 - r * .085), .04, .062, ('#ffc56e', '#ff5140', '#34e06c', '#96d6ff', '#ffe3b0'), .0145)
                for i, x in enumerate((-.52, -.22, .06)):
                    with t.at(x, .10, .20):
                        bulb(.21, ['#ff5140', '#ffc56e', '#34e06c'][i], .95)
                door(.48, .25, .54, '#a02a1e', f, f, .9); wreath(.48, -.045, .40); sign('soon', .47, -.055, .625, .44, .106, board='#c99a3e', thick=.015)
            t.lamp('lamps', -.22, y + .22, .55, 1.6, '#ffd08a', .05); t.lamp('neon', -.1, y - .16, .42, .8, '#ffb870', .08)
            with t.at(0, 0, 0):
                gable(w, d, H, .40, '#5a2f24', fir, .10, .05, 4, ridge='#e9eef0')
            snowroof(w, d, H, .40, .10)
            with t.use(big=False):
                for x in (-.68, -.4, -.12, .16, .44, .72):
                    pass
                for s in (-1, 1):
                    string((-.85, s * (d / 2 + .10), H - .06), (.85, s * (d / 2 + .10), H - .06), .035, .085, ('#ffc56e', '#ff5140', '#34e06c', '#96d6ff'), .018)
            with t.at(.12, 0, H + .40):                       # the mark, plugged in
                with t.use(big=False):
                    t.lathe([(.14, .05), (.17, .04), (.17, -.04), (.14, -.05)], 16, '#0a1c15', GLOSS)
                with t.at(0, 0, .04):
                    bulb(.72, '#ffc56e', 1.0); t.mark('bulb', 0, 0, .38); t.lamp('neon', 0, 0, .96, 1.5, '#ffc56e', .13); t.lamp('neon', 0, -.42, .34, 1.2, '#ffc56e', .10)
            with t.use(big=False):
                cab = curve([(.24, .0, H + .42)[:2], (.5, -.1), (.76, -.2), (.86, -.34)], 6); zz = np.interp(np.linspace(0, 1, len(cab)), [0, .35, .72, 1], [H + .44, H + .33, H + .08, H - .1]); t.tube([(a, b, z) for (a, b), z in zip(cab, zz)] + [(.87, -.40, .34), (.87, -.46, .22)], .013, '#0a1c15', 6, GLOSS)
                with t.at(.79, -.47, .13, PI / 2):
                    t.box(0, .02, 0, .13, .03, .15, '#f6f0e2', .01, GLOSS); t.box(0, -.035, .035, .075, .09, .075, '#0a1c15', .012, GLOSS)
            sign('puraluz', -.14, y - .165, H + .115, 1.02, .277, rx=-.12, board='#0a1c15', em=.15, thick=.04)
            with wall('b', w, d), t.use(big=False):
                for x in (-.42, 0, .42):
                    window(x, .28, .24, .28, '#c99a3e', 2, 2, .9)
            for sd in 'lr':
                with wall(sd, w, d), t.use(big=False):
                    window(.0, .28, .30, .28, '#c99a3e', 2, 2, .9)


def wreath(x, y, z, r=.055):
    with t.at(x, y, z), t.use(big=False):
        for i in range(12):
            a = TAU * i / 12; t.blob(r * math.cos(a), 0, r * math.sin(a), .021, '#2f6b45', 1, .2, 2, k=(1, .7, 1), col2='#4f8f5d')
        for i in range(5):
            a = TAU * i / 5 + .3; t.ball(r * math.cos(a), -.016, r * math.sin(a), .008, '#ff5140', 6, GLOSS)


def snowroof(w, d, z, h, over):
    a = math.atan2(h, d / 2); run = d / 2 + over; L = run / math.cos(a); n, m = 26, 9
    for s in (-1, 1):
        P = []
        for i in range(m):
            for k in range(n):
                u, v = k / (n - 1), i / (m - 1); edge = min(u, 1 - u) * 6; q = v * (.80 + .16 * math.sin(u * 17 + s) + .08 * math.sin(u * 41)); y = s * run * q; hh = .062 * min(1, edge) ** .5 * (1 - max(0, (v - .82) / .18) ** 2) ** .5 if v < 1 else 0
                P.append((-w / 2 - over * .9 + (w + 1.8 * over) * u, y, z + h - abs(y) * math.tan(a) + .045 + max(hh, 0) * (1 + .25 * noise.noise(Vector((u * 9, v * 3, s))))))
        i_, k_ = np.meshgrid(np.arange(m - 1), np.arange(n - 1), indexing='ij'); q = (i_ * n + k_).ravel(); tri = np.concatenate([np.stack([q, q + 1, q + n + 1], 1), np.stack([q, q + n + 1, q + n], 1)]); P = np.array(P)
        if s > 0:
            pass
        fn = np.cross(P[tri[:, 1]] - P[tri[:, 0]], P[tri[:, 2]] - P[tri[:, 0]])
        if fn[:, 2].sum() < 0:
            tri = tri[:, ::-1]; fn = -fn
        Nn = np.zeros_like(P)
        for q in range(3):
            np.add.at(Nn, tri[:, q], fn)
        Nn /= np.linalg.norm(Nn, axis=1, keepdims=True); uvq = np.stack([np.tile(np.linspace(0, 1, n), m) * (w + 2 * over), np.repeat(np.linspace(0, 1, m), n) * L], 1)
        with t.use(big=True):
            t.emit(P, Nn, tri, rgb('#f4f5f2'), CARD, charts=[(w + 2 * over, L, np.arange(len(P)), uvq, .8)])


def s_racimo():
    gr, pa = '#0f3d26', '#f5eedc'
    with t.at(-4.42, -2.22, .02, .10), t.use(group='racimo'):
        t.mark('racimo', 0, 0, .75); plate(1.78, 1.06, '#c6a26a', .05, WOOD)
        with t.at(0, 0, .05):
            with t.use(big=True):
                t.box(0, .02, .26, 1.24, .56, .05, '#b07a44', .01, WOOD, bottom=True); t.box(0, -.25, .31, 1.24, .04, .19, gr, .008, WOOD); t.box(0, .29, .31, 1.24, .04, .19, gr, .008, WOOD); t.box(-.60, .02, .31, .04, .5, .19, gr, .008, WOOD); t.box(.60, .02, .31, .04, .5, .19, gr, .008, WOOD); t.box(0, -.0, .50, 1.30, .66, .035, '#d9b37a', .008, WOOD, bottom=True)
            with t.use(big=False):
                for i in range(12):
                    t.box(-.56 + i * .102, -.274, .325, .08, .012, .16, ['#5a9a2d', '#f7a712', '#cbbb2e', '#e4482b'][i % 4], .004, WOOD, j=.04)
                for s in (-1, 1):
                    for x in (-.34, .34):
                        wheel(x, s * .33 - (.0), .20, .20)
                for sx in (-1, 1):
                    for sy in (-1, 1):
                        t.box(sx * .60, sy * .27, .50, .035, .035, .56, '#8a5a34', .005, WOOD)
                t.tube([(-.60, -.10, .30), (-.95, -.10, .27), (-1.0, .0, .27), (-.95, .10, .27), (-.60, .10, .30)], .016, '#8a5a34', 6, WOOD); t.box(-.84, 0, 0, .03, .03, .26, '#8a5a34', .004, WOOD)
                awning(0, 1.22, 1.44, .40, .15, (gr, pa), 12, .08)
                with t.at(rz=PI):
                    awning(0, 1.22, 1.44, .40, .15, (gr, pa), 12, .08)
                t.tube([(-.73, 0, 1.225), (.73, 0, 1.225)], .02, '#8a5a34', 6, WOOD); t.tube([(-.6, -.27, 1.04), (.6, -.27, 1.04)], .012, '#8a5a34', 6, WOOD)
            sign('racimo', 0, -.44, 1.02, .92, .21, board='#0a3220', thick=.03)
            for x, k in ((-.46, .42), (-.16, .33), (.20, .36), (.50, .44)):
                with t.at(x, -.16 if abs(x) > .3 else .05, 1.10):
                    plantains(k)
            with t.use(big=False):
                for i in range(7):
                    with t.at(-.50 + i * .155, -.20 + .02 * (i % 2), .535, R.uniform(-.2, .2), -.18):
                        bag('bag%d' % (i % 4), .30)
                t.lathe([(.16, .05), (.17, .055), (.165, .03), (.12, .0)], 18, '#3a3633', METAL, .36, .10, .535); t.lathe([(0, .036), (.155, .036)], 16, '#e8b13a', GLOSS, .36, .10, .535)
                for i in range(16):
                    a, r = R.uniform(0, TAU), R.uniform(0, .13); t.cyl(.36 + r * math.cos(a), .10 + r * math.sin(a), .575 + R.uniform(0, .02), .024, .007, R.choice(['#f7c948', '#f7a712', '#ffdf7a']), 9, .002, GLOSS)
                for i in range(18):
                    a, r = R.uniform(0, TAU), R.uniform(0, .09); t.cyl(-.30 + r * math.cos(a), .12 + r * math.sin(a), .545 + R.uniform(0, .05) * (1 - r * 8), .022, .007, R.choice(['#f7c948', '#f7a712', '#cbbb2e']), 9, .002, GLOSS)
            crate(.78, -.30, 0, .22, .17, .11, fill=['#5a9a2d', '#7db13c', '#cbbb2e'], rz=.2); crate(.80, -.08, 0, .22, .17, .11, fill=['#f7a712', '#e9b92e'], rz=-.1); t.lamp('lamps', 0, -.10, 1.0, 1.0, '#ffd08a', .04)
            person(-.02, .16, .0 + .02, '#e4482b', hat='#f5eedc', k=2.4 / 1.0 * .42 + .0); person(-.36, -.56, -.03, '#f7a712', 2.6); person(.18, -.62, -.03, '#2f5f8f', 3.4)


def wheel(x, y, z, r, col='#8a5a34'):
    with t.at(x, y, z, 0, PI / 2), t.use(big=False):
        t.lathe([(r * .86, .018), (r, .018), (r, -.018), (r * .86, -.018), (r * .86, .018)], 20, col, WOOD); t.cyl(0, 0, -.03, .034, .06, '#c99a3e', 9, .004, METAL, bottom=True)
        for i in range(8):
            a = TAU * i / 8; t.tube([(.02 * math.cos(a), .02 * math.sin(a), 0), (r * .9 * math.cos(a), r * .9 * math.sin(a), 0)], .010, col, 5, WOOD)


def banana(x, y, k=1.0, z=None):
    z = ground(x, y) if z is None else z
    with t.at(x, y, z, R.uniform(0, 6), k=k), t.life():
        t.tube([(0, 0, -.03), (.01, 0, .3), (0, .01, .52)], .05, '#8fa04e', 8, WOOD, r1=.032)
        for i in range(8):
            a = TAU * i / 8 + R.uniform(-.25, .25); frond(0, 0, .50, a, R.uniform(.46, .62), .105, R.uniform(.26, .42), R.choice(['#4f9a3a', '#66ab40', '#3f8636']), drop=R.uniform(.34, .62), fold=.22)
        frond(0, 0, .5, 1, .3, .05, .55, '#9ccb58', drop=.1)


def s_holaola():
    with t.at(4.02, -1.72, .045, .0), t.use(group='holaola'):
        t.mark('holaola', 0, 0, .8); plate(1.36, 1.1, '#d8b98a', .045, WOOD)
        with t.use(big=False):
            for i in range(9):
                t.box(-.60 + i * .15, 0, .045, .14, 1.06, .012, '#d9bb8c', .003, WOOD, j=.07)
        with t.at(-.08, .10, .057):
            k = 1.36; R0 = .29 * k
            can(k, -PI / 2 - 1.03); 
            with t.use(big=False):                           # the hatch
                q = [(-.46, .36), (.46, .36), (.46, .74), (-.46, .74)]; a0 = -PI / 2; pts = [(R0 * 1.004 * math.cos(a0 + a), R0 * 1.004 * math.sin(a0 + a), z) for z in (.40, .80) for a in np.linspace(-.62, .62, 9)]; tr = []
                for i in range(8):
                    tr += [(i, i + 1, i + 10), (i, i + 10, i + 9)]
                nn = [(math.cos(a0 + a), math.sin(a0 + a), 0) for _ in (0, 1) for a in np.linspace(-.62, .62, 9)]; t.emit(pts, nn, tr, rgb('#3a2418'), GLASS, em=.95)
                for z in (.385, .815):
                    t.tube([(R0 * 1.02 * math.cos(a0 + a), R0 * 1.02 * math.sin(a0 + a), z) for a in np.linspace(-.66, .66, 11)], .017, '#f6e2b8', 6, GLOSS)
                for a in (-.66, .66):
                    t.tube([(R0 * 1.02 * math.cos(a0 + a), R0 * 1.02 * math.sin(a0 + a), z) for z in (.385, .815)], .017, '#f6e2b8', 6, GLOSS)
                arc = [(R0 * 1.02 * math.cos(a0 + a), R0 * 1.02 * math.sin(a0 + a)) for a in np.linspace(-.70, .70, 11)]; ar2 = [(p[0] * 1.32, p[1] * 1.36) for p in arc]; t.prism(arc + ar2[::-1], .365, .392, '#f6e2b8', .008, WOOD)
                for i, c1 in enumerate(('#ff9a2e', '#ff4f81', '#3de0ff', '#b8e356', '#ffd447')):
                    a = a0 - .46 + i * .23; tin(R0 * 1.21 * math.cos(a), R0 * 1.21 * math.sin(a), .392, .030, .085, c1)
                n = 11                                       # sun shade over the hatch
                for i in range(n):
                    a1, a2 = a0 - .80 + 1.6 * i / n, a0 - .80 + 1.6 * (i + 1) / n; f = lambda a, r, z: (r * math.cos(a), r * math.sin(a), z); t.sheet([f(a1, R0 + .30, .80), f(a2, R0 + .30, .80), f(a2, R0 + .004, .93), f(a1, R0 + .004, .93)], ['#ff4f81', '#fff3dc'][i % 2], CARD, 1, 2, both=True, j=.02)
            t.mark('can', 0, 0, 1.4); t.lamp('lamps', 0, -R0 - .10, .70, 1.0, '#ffd08a', .04)
            with t.at(.12, .05, 1.33), t.use(big=False):      # a straw
                t.tube([(0, 0, 0), (.05, 0, .22), (.075, 0, .29), (.19, 0, .33)], .026, '#ff4f81', 8, GLOSS)
        sign('ola', -.08, -.545, .20, .62, .22, rx=-.28, board='#0c4a50', thick=.022)
        with t.at(.50, -.30, .057), t.use(big=False):
            t.box(0, 0, 0, .22, .16, .15, '#19c2b8', .014, GLOSS); t.box(0, 0, .15, .23, .17, .03, '#fff3dc', .01, GLOSS)
            for i in range(3):
                tin(-.06 + i * .06, .0, .18, .024, .07, ['#ff9a2e', '#3de0ff', '#ff4f81'][i])
        for i, (x, y, c1, c2) in enumerate(((.42, .32, '#ff4f81', '#fff3dc'), (.56, .36, '#19c2b8', '#ffd447'))):
            surf(x, y, .05, .86, c1, c2, .10 * (i * 2 - 1))


def tin(x, y, z, r, h, col):
    with t.use(big=False):
        t.lathe([(0, h), (r * .72, h), (r * .8, h * .985), (r, h * .9), (r, h * .08), (r * .82, 0)], 12, col, GLOSS, x, y, z, cols=['#d5d9db', '#d5d9db', '#d5d9db', col, col, '#d5d9db'])


def surf(x, y, z, L, c1, c2, lean=0):
    q = [(.0, 0), (.05, .02), (.085, .16), (.098, .42), (.085, .70), (.045, .92), (0, 1.0)]; ol = [(a, b * L) for a, b in q] + [(-a, b * L) for a, b in reversed(q[1:-1])]
    with t.at(x, y, z, 0, PI / 2 - .10, lean), t.use(big=False):
        t.prism(ol, -.012, .012, c1, .006, GLOSS); t.prism([(a * .32, b * .96 + .02 * L) for a, b in ol], .0125, .0135, c2, .0004, GLOSS); t.tube([(0, .10 * L, -.012), (0, .06 * L, -.06)], .012, c2, 5, GLOSS)


def house(x, y, w, d, h, col, roof, rh=.36, rz=0, axis='x', frame='#f4efe4', doorc='#2f5f8f', floors=1, ch=True, z=None, shop=None):
    z = ground(x, y) if z is None else z
    with t.at(x, y, z, rz):
        plate(w + .14, d + .14, '#b9ae9a', .03, STONE)
        with t.at(0, 0, .03):
            with t.use(big=True):
                t.box(0, 0, 0, w, d, .07, mix(col, '#6b6258', .45), .01, STONE); t.box(0, 0, .07, w - .02, d - .02, h - .07, col, .012, CARD)
            gable(w, d, h, rh, roof, col, .08, .04, 4, axis)
            for sd in 'fblr':
                with wall(sd, w - .02, d - .02), t.use(big=False):
                    L = (w if sd in 'fb' else d) - .14; n = 3 if L > .72 else 2
                    for fl in range(floors):
                        for i in range(n):
                            xx = (i - (n - 1) / 2) * L / n
                            if sd == 'f' and fl == 0 and i == n // 2:
                                door(xx, .17, .40, doorc, frame, '#d9b25e', .7); continue
                            window(xx, .24 + fl * .44, .15, .20, frame, 2, 2); 
                            if fl == floors - 1 and sd == 'f':
                                for s in (-1, 1):
                                    t.box(xx + s * .115, -.012, .24 + fl * .44 - .01, .055, .014, .22, doorc, .003, WOOD)
                            if sd in 'fr' and R.random() < .6:
                                t.box(xx, -.045, .205 + fl * .44 - .012, .17, .05, .035, '#a8593c', .005, WOOD)
                                for q in range(5):
                                    t.blob(xx - .065 + q * .032, -.045, .235 + fl * .44 - .012, .018, R.choice(['#e4482b', '#ffd447', '#ff8fb3', '#6fa04a', '#f6f2e9']), 1, .2, 2)
                    if floors > 1 and sd in 'fb':
                        t.box(0, -.008, .52, L + .10, .016, .02, frame, .004, WOOD)
            if ch:
                cx, cy = (w * .24, d * .14) if axis == 'x' else (w * .14, d * .24)
                with t.use(big=False):
                    t.box(cx, cy, h + rh * .3, .12, .12, rh * .95, '#a8644a', .008, STONE); t.box(cx, cy, h + rh * 1.25, .15, .15, .03, '#d9d2c3', .006, STONE); t.cyl(cx, cy, h + rh * 1.25 + .03, .03, .05, '#a8593c', 8, .004, CARD)


def shops():
    for f in (s_holdfast, s_horae, s_fragua, s_kalypt, s_longhand, s_rica, s_puraluz, s_racimo, s_holaola):
        f()
