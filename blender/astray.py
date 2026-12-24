"""ASTRAY: a house in a snow globe on a desk in a house in a snow globe.

There is one room (R) and, in the globe on its desk, a yard with the outside of the same house (H). One similarity puts
the second into the first: 44 times smaller, turned by 25 degrees, moved onto the desk. The rest is repetition.

  node tools/blend.mjs blender/astray.py -- --still wide,near,yard,window [--size 960x600]
  node tools/blend.mjs blender/astray.py -- --bake --samples 256
  node tools/blend.mjs blender/astray.py -- --export
"""
import json
import math
import os
import sys

import numpy as np
from mathutils import Matrix, Vector, noise

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import craft as c  # noqa: E402
import tray_kit as kit  # noqa: E402
from tray_kit import CARD, GLASS, GLOSS, LEAF, LIGHT, MATTE, METAL, SIGN, STONE, TAU, WOOD, Town, rgb  # noqa: E402

SNOW, ICE, EMBER = kit.SAND, kit.WATER, kit.FIRE
A = c.argv()
rad = math.radians

# ------------------------------------------------------------------ the one similarity
K, TH = 1 / 44, rad(-25)
DESK, GX, GY, BASEH = .75, .16, 1.34, .088                    # desk top, where the globe stands, height of its foot
RG, HC, PL, YA = 6.5, 2.6, .25, -1.15                         # in the yard: glass radius, its middle above the snow, floor above the snow, axis of the globe
ZG = DESK + BASEH                                             # the snow at the axis
ROT = np.array(Matrix.Rotation(TH, 3, 'Z'))
O1 = np.array([GX, GY, ZG + PL * K]) + K * ROT @ np.array([0, -YA, 0])
S4 = np.eye(4); S4[:3, :3] = K * ROT; S4[:3, 3] = O1
FIX = np.linalg.solve(np.eye(3) - K * ROT, O1)                # the point that every house and every globe is wound around
GC = np.array([GX, GY, ZG + HC * K])                          # middle of the glass

R, H = Town(7), Town(11)
fbm = lambda x, y, z=0.0, o=4: noise.fractal(Vector((x, y, z)), .55, 2.0, o)
smooth = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(max(0.0, min(1.0, (v - a) / (b - a))))

# the holes in the walls: the back window looks out over the desk, the front one is the way in
BW = (-.62, .92, .80, 1.95)
FW = (-.95, .25, .85, 2.00)
DOOR = (.76, 1.68, 0.0, 2.02)
XI, YI, XO, YO, EAVE = 2.10, 1.80, 2.28, 1.98, 2.30           # inside and outside of the walls
SL = math.tan(rad(40)); RIDGE = EAVE + XO * SL


# ================================================================== the room
def room(t):
    pine, wall, trim = '#5b3f2c', '#8299a0', '#d8d3c5'
    with t.use(big=True):
        n = 15; w = 2 * XI / n
        with t.use(group='floor'):
            for i in range(n):
                t.box(-XI + w * (i + .5), 0, -.03, w - .005, 2 * YI, .03, pine, b=.004, m=WOOD, j=.10, skip=((0, 1), (0, -1), (1, 1), (1, -1)), dens=1.0)
        def boards(x0, x1, k, z0, z1, d=1.0):
            q = (x1 - x0) / k
            for i in range(k):
                t.box(x0 + q * (i + .5), YI + .015, z0, q - .004, .03, z1 - z0, wall, b=.006, j=.035, skip=((1, 1), (2, 1)), dens=d)
        boards(-XI, BW[0], 10, 0, EAVE, .8); boards(BW[0], BW[1], 10, 0, BW[2], .9); boards(BW[0], BW[1], 10, BW[3], EAVE, .8); boards(BW[1], XI, 8, 0, EAVE, .8)
        for s in (-1, 1):                                     # side walls
            for i in range(12):
                t.box(s * (XI + .015), -YI + .3 * (i + .5), 0, .03, .296, EAVE, wall, b=.006, j=.035, skip=((0, s), (2, 1)), dens=.45)
        t.box(0, YI - .03, EAVE, 2 * XI, .10, .12, '#4a3526', b=.01, m=WOOD, skip=((1, 1),), dens=.7)      # tie beam
        for i in range(8):                                    # the gable
            z = EAVE + .12 + .22 * i; hw = max((RIDGE - .16 - z) / SL, .05); t.box(0, YI + .02, z, 2 * hw, .03, .216, wall, b=.005, j=.03, skip=((1, 1),), dens=.4)
        for s in (-1, 1):                                     # the ceiling under the roof
            L = XI / math.cos(rad(40))
            for i in range(6):
                q = (i + .5) / 6; t.box(s * XI * (1 - q), 0, EAVE + XI * SL * q - .02, L / 6 - .006, 2 * YI, .03, '#6b4a33', b=.004, m=WOOD, ry=s * rad(40), bottom=True, mid=True, skip=((2, 1), (0, 1), (0, -1), (1, 1), (1, -1)), dens=.35)
        for y in (-1.1, -.2, .7):
            t.box(0, y, EAVE + .02, 2 * XI, .12, .16, '#3f2c20', b=.012, m=WOOD, bottom=True, dens=.4)
        t.box(-(XI + .62 + .09) / 2, YI - .012, 0, XI - .62 - .09, .024, .13, trim, b=.006, skip=((1, 1),), dens=.7)   # skirting
        t.box((XI + .92 + .09) / 2, YI - .012, 0, XI - .92 - .09, .024, .13, trim, b=.006, skip=((1, 1),), dens=.7)
        # back window: casing, lining, sill, sash
        x0, x1, z0, z1 = BW; xm, wd, hg = (x0 + x1) / 2, x1 - x0, z1 - z0
        for s, x in ((-1, x0), (1, x1)):
            t.box(x + s * .045, YI - .011, z0 - .02, .09, .022, hg + .11, trim, b=.006, skip=((1, 1),), dens=1.4)
            t.box(x + s * -.011, (YI + 1.98) / 2, z0, .022, 1.98 - YI, hg, trim, b=.003, dens=1.0)
        t.box(xm, YI - .014, z1, wd + .24, .028, .105, trim, b=.008, bottom=True, skip=((1, 1),), dens=1.4)
        t.box(xm, YI - .02, z1 + .105, wd + .30, .05, .028, trim, b=.008, bottom=True, skip=((1, 1),), dens=1.0)
        t.box(xm, (YI + 1.98) / 2, z1 - .022, wd - .044, 1.98 - YI, .022, trim, b=.003, bottom=True, dens=1.0)
        t.box(xm, 1.845, z0 - .028, wd + .22, .37, .03, trim, b=.010, bottom=True, dens=2.2)               # sill
    with t.use(big=False):
        ys = 1.895
        for s, x in ((-1, x0), (1, x1)):
            t.box(x - s * .045, ys, z0 + .002, .046, .042, hg - .022, trim, b=.006)
        for z in (z0 + .002, z1 - .070):
            t.box(xm, ys, z, wd - .13, .042, .050, trim, b=.006, bottom=True)
        for k in (1, 2):
            t.box(x0 + .045 + (wd - .09) * k / 3, ys, z0 + .05, .024, .034, hg - .12, trim, b=.005)
        t.box(xm, ys, (z0 + z1) / 2 - .012, wd - .13, .034, .024, trim, b=.005, bottom=True)
        t.cyl(x1 - .30, ys - .03, z0 + .03, .006, .03, '#b08a4a', 8, m=METAL); t.box(x1 - .30, ys - .035, z0 + .055, .018, .012, .07, '#b08a4a', b=.004, m=METAL)
        # curtains on a brass rod
        t.tube([(x0 - .42, YI - .075, z1 + .16), (x1 + .42, YI - .075, z1 + .16)], .010, '#a87f3f', 8, METAL)
        for x in (x0 - .43, x1 + .43):
            t.ball(x, YI - .075, z1 + .16, .021, '#a87f3f', 10, METAL)
        for s, xa, xb in ((-1, x0 - .36, x0 + .02), (1, x1 - .02, x1 + .36)):
            def fold(u, v, s=s):
                a = 1 - .35 * v; return .024 * a * math.sin(u * TAU * 5.5 + .5 * math.sin(v * 3 + s)) + .012 * math.sin(u * TAU * 2.3 + 1.7 * s + v) - .035 * math.sin(math.pi * v) * (u if s < 0 else 1 - u)
            pinch = .06 * s
            t.sheet([(xa + max(-pinch, 0), YI - .075, z0 - .10), (xb + min(-pinch, 0), YI - .075, z0 - .10), (xb, YI - .075, z1 + .165), (xa, YI - .075, z1 + .165)], '#c9c0ab', CARD, 66, 10, both=True, bend=fold)
            for i in range(7):
                q = xa + (xb - xa) * (i + .5) / 7; t.lathe([(.017, .006), (.021, .003), (.021, -.003), (.017, -.006)], 10, '#a87f3f', METAL, q, YI - .075, z1 + .16)


def desk(t):
    oak = '#96643b'
    with t.use(big=True):
        n = 3; d = .66 / n
        for i in range(n):
            t.box(.10, 1.12 + d * (i + .5), DESK - .034, 1.58, d - .0012, .034, oak, b=.004 if i else .007, m=WOOD, j=.05, bottom=True, dens=2.9)
        t.box(.10, 1.155, DESK - .034 - .115, 1.46, .022, .115, oak, b=.004, m=WOOD, j=.03, dens=1.2)
        for x in (-.655, .855):
            t.box(x, 1.45, DESK - .034 - .115, .022, .58, .115, oak, b=.004, m=WOOD, dens=.8)
    with t.use(big=False):
        for x in (-.40, .10, .60):
            t.box(x, 1.140, DESK - .034 - .104, .455, .014, .092, oak, b=.005, m=WOOD, j=.06)
            t.ball(x, 1.122, DESK - .034 - .058, .013, '#b48a45', 10, METAL)
        for x in (-.645, .845):
            for y in (1.165, 1.735):
                t.lathe([(.0, DESK - .034), (.030, DESK - .034), (.028, .55), (.017, .02), (.015, 0)], 10, oak, WOOD, x, y)


def lamp(t):
    """Brass foot and stem, a pleated paper shade that glows."""
    x, y = -.44, 1.36
    with t.at(x, y, DESK):
        t.lathe([(0, .030), (.018, .030), (.022, .026), (.050, .019), (.066, .013), (.070, .008), (.070, 0)], 40, '#b58b48', METAL)
        t.lathe([(0, .225), (.0075, .225), (.0075, .160), (.013, .155), (.013, .148), (.0075, .143), (.0075, .075), (.012, .070), (.016, .056), (.012, .042), (.008, .036), (.010, .028)], 18, '#b58b48', METAL)
        n, z0, z1 = 72, .205, .372; P, Nn, T, U = [], [], [], []
        for k, (z, r) in enumerate(((z1, .078), (z0 + (z1 - z0) * .5, .1035), (z0, .129))):
            for i in range(n + 1):
                a = TAU * i / n; q = r * (1 + (.018 if i % 2 else -.018)); P.append((q * math.cos(a), q * math.sin(a), z)); Nn.append((math.cos(a), math.sin(a), .3)); U.append((i / n, k / 2))
        for k in range(2):
            for i in range(n):
                a, b = k * (n + 1) + i, (k + 1) * (n + 1) + i; T += [(a, b, b + 1), (a, b + 1, a + 1)]
        P, Nn, T = np.array(P), np.array(Nn), np.array(T); C = np.tile(rgb('#f3dcae'), (len(P), 1))
        with t.use(group='shade'):
            t.emit(P, Nn, T, C, LIGHT, uv=U, em=1.0); t.emit(P * (.985, .985, 1), -Nn, T[:, ::-1], C, LIGHT, uv=U, em=1.0)
            for z, r in ((z1, .080), (z0, .131)):
                t.tube([(r * math.cos(a), r * math.sin(a), z) for a in np.linspace(0, TAU, 49)], .0022, '#c9a566', 6, LIGHT, em=.35, cap=False)
        t.ball(0, 0, .262, .026, '#fff1d4', 12, LIGHT, em=1.0)
        for a in (0, TAU / 3, 2 * TAU / 3):
            t.tube([(0, 0, .222), (.127 * math.cos(a), .127 * math.sin(a), z0)], .0014, '#8d6a35', 5, METAL)
        t.tube([(.060, .012, .006), (.12, .09, .003), (.05, .26, .003), (.02, .33, .0), (.02, .345, -.2)], .0028, '#2b2622', 6)          # its cord
        t.lights.append(dict(kind='lamp', at=t.where(0, 0, .262)))


def things(t):
    """What somebody left on the desk."""
    ink = '#2b3140'
    with t.at(-.115, 1.215, DESK, rz=rad(9)):                 # an open notebook, a letter begun
        t.box(0, 0, 0, .306, .212, .004, '#2d4256', b=.002)
        for s in (-1, 1):
            t.sheet([(s * .076 - .073, -.101, .0045), (s * .076 + .073, -.101, .0045), (s * .076 + .073, .101, .0045), (s * .076 - .073, .101, .0045)], '#ece5d3', CARD, 10, 1, bend=lambda u, v, s=s: .0075 * math.sin(math.pi * (u if s < 0 else 1 - u) ** .6) * .9 + .001)
        rr = np.random.default_rng(3)
        for i in range(9):                                    # lines of writing
            y = .080 - i * .0165; x = -.140; end = -.140 + (.128 if i not in (3, 8) else .05)
            while x < end - .008:
                w = min(rr.uniform(.007, .021), end - x); u = (x + w / 2 + .149) / .146; z = .0062 + .0075 * math.sin(math.pi * min(max(u, 0), 1) ** .6) * .9
                t.box(x + w / 2, y + rr.uniform(-.0006, .0006), z, w, .0021, .0004, ink, b=.0001, j=.02); x += w + .0045
        q = [(.030, -.012), (.075, .026), (.120, -.012)]      # and a small drawing of a house
        zz = lambda x: .0066 + .0075 * math.sin(math.pi * min(max(1 - (x - .003) / .146, 0), 1) ** .6) * .9
        for a, b in ((q[0], q[1]), (q[1], q[2]), ((.038, -.012), (.038, -.050)), ((.112, -.012), (.112, -.050)), ((.038, -.050), (.112, -.050)), ((.062, -.022), (.062, -.038)), ((.062, -.038), (.078, -.038)), ((.078, -.038), (.078, -.022)), ((.078, -.022), (.062, -.022))):
            t.tube([(a[0], a[1], zz(a[0])), (b[0], b[1], zz(b[0]))], .0008, ink, 4)
        t.tube([(.075 + .062 * math.cos(a), -.020 + .062 * math.sin(a), zz(.075 + .062 * math.cos(a))) for a in np.linspace(0, TAU, 33)], .0008, ink, 4)
    with t.at(.075, 1.150, DESK + .0052, rz=rad(-24)):        # pencil
        with t.at(0, 0, 0, ry=rad(90)):
            t.cyl(0, 0, -.070, .0038, .125, '#c4432e', 6, b=.0004); t.lathe([(.0005, .070), (.0012, .0672), (.0038, .055)], 6, '#e2bd8c'); t.cyl(0, 0, -.082, .0040, .012, '#c9b27a', 8, b=.0004, m=METAL); t.cyl(0, 0, -.090, .0038, .008, '#c98a86', 8, b=.001)
    with t.at(.53, 1.225, DESK):                              # a mug gone cold
        g = '#35577d'
        t.lathe([(.034, .010), (.0355, .088), (.0368, .0905), (.0385, .0895), (.0395, .086), (.0395, .012), (.036, .003), (.031, 0)], 32, g, GLOSS); t.lathe([(0, .070), (.0352, .070)], 24, '#3a2415', GLOSS)
        t.tube([(.0385 + .022 * math.sin(a) * 1.05, 0, .046 + .026 * math.cos(a)) for a in np.linspace(.1, math.pi - .1, 12)], .0052, g, 8, GLOSS)
    cols = ['#7c2f2a', '#2f4a5e', '#c2a15a', '#46603f']
    z = DESK
    for i, (w, d, h, a) in enumerate(((.235, .165, .034, 4), (.215, .150, .026, -7), (.190, .135, .022, 12))):          # books by the wall
        with t.at(.665, 1.545, z, rz=rad(a)):
            t.box(0, 0, .0022, w - .008, d - .010, h - .0044, '#e6dcc4', b=.001, m=CARD); t.box(0, 0, 0, w, d, .0025, cols[i], b=.001); t.box(0, 0, h - .0025, w, d, .0025, cols[i], b=.001); t.box(0, -d / 2 + .0015, 0, w, .003, h, cols[i], b=.0012)
            t.box(-.06, -d / 2 - .0003, .006, .010, .0008, h - .012, '#d8b56a', b=.0002, m=METAL)
        z += h
    t.lathe([(0, .006), (.028, .006), (.033, .010), (.035, .012), (.035, .009), (.028, .001), (0, 0)], 24, '#d8d3c5', GLOSS, .665, 1.545, z); t.ball(.672, 1.540, z + .022, .019, '#b5522d', 12, GLOSS, k=(1, 1, .92)); t.tube([(.672, 1.540, z + .038), (.676, 1.541, z + .049)], .0012, '#4a3a22', 5)


def furniture(t):
    r = t.R
    # bookcase in the left corner
    x0, x1, dep = -2.04, -1.24, .27; wd = '#4b3324'
    with t.use(big=True):
        for x in (x0, x1):
            t.box(x, YI - dep / 2, 0, .026, dep, 1.98, wd, b=.004, m=WOOD, skip=((1, 1),), dens=.7)
        for z in (.06, .46, .84, 1.20, 1.54, 1.955):
            t.box((x0 + x1) / 2, YI - dep / 2, z, x1 - x0 - .026, dep - .01, .024, wd, b=.004, m=WOOD, bottom=True, skip=((1, 1), (0, 1), (0, -1)), dens=.7)
    cols = ['#7c2f2a', '#8d5a34', '#2f4a5e', '#c2a15a', '#46603f', '#d6cbb2', '#5c4a63', '#28343d', '#a3482f', '#6d7f7c']
    for z, h in ((.084, .36), (.484, .34), (.864, .32), (1.224, .30)):
        x = x0 + .022
        while x < x1 - .05:
            if r.random() < .10:
                x += r.uniform(.05, .13); continue
            w = r.uniform(.018, .046); hh = h * r.uniform(.60, .93); d = r.uniform(.14, .20); col = cols[r.randrange(len(cols))]
            t.box(x + w / 2, YI - dep + .02 + d / 2, z, w - .001, d, hh, col, b=.004, j=.08, skip=((1, 1),))
            if r.random() < .45:
                t.box(x + w / 2, YI - dep + .0192, z + hh * .74, w - .003, .0014, .012, '#d8b56a', b=.0003, m=METAL, skip=((1, 1),))
            x += w
    t.lathe([(.05, .115), (.062, .11), (.085, .07), (.080, .02), (.055, 0)], 20, '#a9553a', MATTE, x0 + .22, YI - .15, 1.564)          # a pot
    for i in range(26):
        a = r.random() * TAU; l = r.uniform(.07, .17); u = r.uniform(.4, 1.0); q = [(math.cos(a) * l * s * .7, math.sin(a) * l * s * .7, .10 + l * u * math.sin(s * 2.2)) for s in np.linspace(0, 1, 5)]; t.tube([(p[0] + x0 + .22, p[1] + YI - .15, p[2] + 1.564) for p in q], .006, '#4c6b46', 4, LEAF, r1=.001)
    # a picture between the bookcase and the curtain: a house in the snow
    with t.at(-1.105, YI, 1.60):
        t.box(0, -.008, -.13, .20, .012, .26, '#9fb3c8', b=.001)
        for a, b, w, h in ((0, .128, .224, .020), (0, -.148, .224, .020)):
            t.box(a, -.012, b, w, .024, h, '#a87f3f', b=.004, m=METAL, bottom=True)
        for s in (-1, 1):
            t.box(s * .102, -.012, -.13, .020, .024, .26, '#a87f3f', b=.004, m=METAL)
        t.box(0, -.0150, -.128, .182, .002, .085, '#eef2f6', b=.0005); t.box(.012, -.0165, -.062, .066, .002, .048, '#8e2f22', b=.0005)
        t.sheet([(-.032, -.0178, -.016), (.056, -.0178, -.016), (.012, -.0178, .028), (.012, -.0178, .028)], '#eef2f6', CARD); t.box(.012, -.0180, -.046, .016, .001, .016, '#ffd27a', b=.0002, m=LIGHT, em=.10)
    # a small stove in the right corner, its pipe goes up through the roof to the chimney
    with t.at(1.60, 1.36, 0):
        ir = '#2a2c2e'
        for a in (45, 135, 225, 315):
            t.cyl(.15 * math.cos(rad(a)), .15 * math.sin(rad(a)), 0, .018, .14, ir, 8, b=.004, m=METAL)
        t.lathe([(0, .74), (.055, .74), (.06, .735), (.215, .715), (.225, .70), (.225, .685), (.205, .675), (.205, .20), (.225, .19), (.225, .165), (.20, .14), (0, .13)], 36, ir, METAL)
        t.lathe([(.062, 2.9), (.062, 1.30), (.068, 1.29), (.068, 1.25), (.062, 1.24), (.062, .72)], 20, ir, METAL)
        t.box(0, -.210, .30, .20, .022, .20, ir, b=.008, m=METAL); t.ball(.072, -.230, .40, .012, '#b58b48', 8, METAL)
        for i in range(4):
            t.box(-.045 + .030 * i, -.2225, .345, .010, .002, .085, '#ff8a3c', b=.001, m=EMBER, em=1.0)
    with t.at(1.18, 1.52, 0):                                 # logs in a basket
        t.lathe([(.150, .20), (.158, .205), (.165, .195), (.150, .02), (.140, 0)], 26, '#8d6a42', WOOD)
        for i in range(9):
            a = i * 2.4; q = .085 * math.sqrt(i / 9 + .1)
            with t.at(q * math.cos(a), q * math.sin(a), .04, rz=a, ry=rad(r.uniform(-14, 14))):
                t.cyl(0, 0, 0, r.uniform(.028, .038), r.uniform(.25, .33), '#7a5a40', 8, b=.003, m=WOOD)
    # a rug
    ring = ['#8c3b2e', '#8c3b2e', '#c9b793', '#8c3b2e', '#2f4858', '#2f4858', '#c9b793', '#8c3b2e', '#8c3b2e', '#c9b793', '#8c3b2e']; prof, cs = [], []
    for i, q in enumerate(ring):
        r0 = i / len(ring); r1 = (i + 1) / len(ring); prof += [(r0 + .004, .010), ((r0 + r1) / 2, .018), (r1 - .004, .010)]; cs += [q] * 3
    prof += [(1.0, 0)]; cs += [ring[-1]]
    with t.use(group='rug'), t.at(.05, -.25, 0, k=(1.18, .80, 1)):
        t.lathe(prof, 64, None, CARD, cols=cs)


def chair(t, name, x, y, a):
    """Seat, four legs, a round back with spindles. Drawn facing the desk."""
    col = '#3a2a22'
    with t.use(group=name), t.at(x, y, 0, rz=a):
        t.lathe([(0, .455), (.17, .452), (.205, .458), (.212, .450), (.205, .430), (.17, .425), (0, .425)], 28, col, WOOD)
        for sx in (-1, 1):
            for sy in (-1, 1):
                t.tube([(sx * .13, sy * .13, .43), (sx * .155, sy * .155, .24), (sx * .185, sy * .185, 0)], .013, col, 8, WOOD, r1=.010)
            t.tube([(sx * .163, -.163, .18), (sx * .163, .163, .18)], .008, col, 6, WOOD)
        t.tube([(-.163, 0, .18), (.163, 0, .18)], .008, col, 6, WOOD)
        hoop = [(.185 * math.cos(p), -.155 - .085 * math.sin(p) ** .5, .45 + .44 * math.sin(p) ** .75) for p in np.linspace(.02, math.pi - .02, 25)]
        t.tube(hoop, .011, col, 8, WOOD)
        for i in range(-3, 4):
            u = i * .045; p = math.acos(max(-1, min(1, u * 1.12 / .185))); t.tube([(u, -.150, .45), (u * 1.12, -.155 - .085 * math.sin(p) ** .5, .45 + .44 * math.sin(p) ** .75)], .006, col, 6, WOOD)


def cat(t):
    k = '#17161a'
    with t.use(group='cat'), t.at(.60, 1.735, BW[2] + .002, rz=rad(-14)):
        t.lathe([(0, .235), (.030, .230), (.050, .200), (.066, .150), (.082, .090), (.086, .045), (.074, .008), (0, 0)], 20, k, LEAF)
        t.ball(0, -.045, .060, .070, k, 14, LEAF, k=(1.05, .9, .85)); t.ball(0, .030, .262, .049, k, 16, LEAF, k=(1.08, 1.0, .92)); t.ball(0, .072, .250, .020, k, 8, LEAF)
        for s in (-1, 1):
            with t.at(s * .030, .026, .288, ry=rad(s * 14)):
                t.lathe([(0, .042), (.017, .004), (.019, -.008)], 6, k, LEAF)
            t.tube([(s * .030, .055, .12), (s * .031, .078, .05), (s * .031, .085, .008)], .015, k, 8, LEAF, r1=.013)
        t.tube([(.045, -.070, .030), (.085, -.120, .012), (.100, -.155, -.03), (.100, -.165, -.10), (.085, -.165, -.165), (.060, -.160, -.185)], .015, k, 8, LEAF, r1=.009)


def foot(t):
    """The foot of the globe: turned walnut, two brass rings, ASTRAY let into the brass."""
    r0 = math.sqrt(RG ** 2 - HC ** 2) * K                      # the glass where it meets the snow
    with t.use(group='foot'), t.at(GX, GY, DESK):
        br, wn = '#c39a55', '#3b2419'
        t.lathe([(r0 - .002, BASEH + .004), (r0 + .0008, BASEH + .0052), (r0 + .0046, BASEH + .0040), (r0 + .0058, BASEH + .0005), (r0 + .0046, BASEH - .0035), (r0 + .0016, BASEH - .0052)], 96, br, METAL)
        t.lathe([(r0 + .0016, BASEH - .0052), (r0 + .0030, BASEH - .0100), (r0 + .0095, BASEH - .0165), (r0 + .0125, BASEH - .0205)], 96, wn, WOOD)
        zt, zb, rb = BASEH - .0205, .0225, r0 + .0135            # the band with the name
        t.lathe([(r0 + .0125, zt), (rb + .0024, zt - .0005), (rb + .0030, zt - .0020), (rb + .0024, zt - .0036), (rb, zt - .0044), (rb, zb + .0044), (rb + .0024, zb + .0036), (rb + .0030, zb + .0020), (rb + .0024, zb + .0005), (r0 + .0125, zb)], 128, br, METAL)
        t.lathe([(r0 + .0125, zb), (r0 + .0200, zb - .0055), (r0 + .0250, zb - .0125), (r0 + .0250, .0018), (r0 + .0235, 0)], 96, wn, WOOD)
        W = json.load(open(os.path.join(c.OUT, 'words.json')))['ASTRAY']; cap = .0225; w = W['width'] * cap; zc = (zt + zb) / 2; yaw = rad(-13)          # turned a little to where one comes from
        for L in W['letters']:
            q = np.array(L, float); q = np.array([q[:, 0] * cap - w / 2, q[:, 1] * cap - cap / 2 + zc]).T
            pts = []                                          # finer along x, so it can follow the curve
            for a, b in zip(q, np.roll(q, -1, 0)):
                n = max(1, int(abs(b[0] - a[0]) / .0028)); pts += [a + (b - a) * i / n for i in range(n)]
            pts = np.array(pts); from_ = kit.tessellate_polygon([[Vector((*p, 0)) for p in pts]]); T = []
            for tri in from_:
                a, b, d = (pts[i] for i in tri); T.append(tri if (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]) > 0 else tri[::-1])
            ang = pts[:, 0] / rb + yaw; rr = rb + .0008; P = np.stack([rr * np.sin(ang), -rr * np.cos(ang), pts[:, 1]], 1); Nn = np.stack([np.sin(ang), -np.cos(ang), np.zeros(len(ang))], 1)
            t.emit(P, Nn, np.array(T), rgb('#1b120c'), MATTE)


# ================================================================== the yard
WALK = [(3.7, -4.7), (2.7, -4.0), (1.7, -4.5), (1.3, -5.7), (.2, -5.9), (-.7, -5.0), (-1.9, -5.0), (-2.5, -3.9), (-1.7, -3.0), (-.75, -2.62)]
GO = [(-.50, -2.60), (.35, -3.05), (1.22, -2.75)]


def spline(p, step):
    p = [np.array(q, float) for q in p]; p = [2 * p[0] - p[1]] + p + [2 * p[-1] - p[-2]]; out = []
    for i in range(1, len(p) - 2):
        for u in np.linspace(0, 1, 60, endpoint=False):
            out.append(.5 * ((2 * p[i]) + (p[i + 1] - p[i - 1]) * u + (2 * p[i - 1] - 5 * p[i] + 4 * p[i + 1] - p[i + 2]) * u * u + (3 * p[i] - p[i - 1] - 3 * p[i + 1] + p[i + 2]) * u ** 3))
    out = np.array(out); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(out, axis=0), axis=1))]); r = []
    for d in np.arange(0, s[-1], step):
        k = min(int(np.searchsorted(s, d)), len(out) - 2); h = out[k + 1] - out[k]; r.append((*out[k], math.atan2(h[1], h[0])))
    return r


PRINTS = []
for path_ in (WALK, GO):
    for i, (x, y, a) in enumerate(spline(path_, .54)):
        s = .12 if i % 2 else -.12; PRINTS.append((x - math.sin(a) * s, y + math.cos(a) * s, a + (-.14 if s > 0 else .14)))
PRINTS += [(-.52, -2.38, rad(92)), (-.24, -2.36, rad(84)), (-.80, -2.42, rad(100))]          # someone stood here and looked in


def ground(X, Y, prints=True):
    """Height of the snow, arrays in and out."""
    X, Y = np.asarray(X, float), np.asarray(Y, float); sh = X.shape; x, y = X.ravel(), Y.ravel()
    n1 = np.array([fbm(a * .30 + 3, b * .30, .7, 3) for a, b in zip(x, y)]); n2 = np.array([fbm(a * 1.3, b * 1.3, 4.1, 3) for a, b in zip(x, y)])
    r = np.hypot(x, y - YA); s = np.clip((r - 3.9) / 2.1, 0, 1); s = s * s * (3 - 2 * s)
    z = -PL + .11 * n1 + .022 * n2 + s * (.42 + .30 * n1)
    dx, dy = np.maximum(np.abs(x) - XO, 0), np.maximum(np.abs(y) - YO, 0); d = np.hypot(dx, dy); z += .17 * np.exp(-d / .42) * (1 + .8 * n1) * np.where((y < -1.7) & (np.abs(x - 1.22) < .75), .15, 1)
    z = np.where((np.abs(x) < XO - .05) & (np.abs(y) < YO - .05), -PL - .2, z)
    if prints:
        for px, py, a in PRINTS:
            u = (x - px) * math.cos(a) + (y - py) * math.sin(a); v = -(x - px) * math.sin(a) + (y - py) * math.cos(a); q = np.sqrt((u / .165) ** 2 + (v / (.066 + .012 * np.clip(u / .16, -1, 1))) ** 2)
            z -= .075 * (1 - np.clip((q - .62) / .42, 0, 1) ** 2 * (3 - 2 * np.clip((q - .62) / .42, 0, 1))) - .014 * np.exp(-((q - 1.22) / .18) ** 2)
    return z.reshape(sh)


def disc_mesh(nr, na):
    """The yard as rings around the axis of the globe."""
    rm = math.sqrt(RG ** 2 - HC ** 2) + .02; r = np.concatenate([[0], rm * np.linspace(0, 1, nr + 1)[1:] ** .85]); P = [(0, YA)]; T = []
    for i in range(1, nr + 1):
        P += [(r[i] * math.cos(TAU * k / na), YA + r[i] * math.sin(TAU * k / na)) for k in range(na)]
    for k in range(na):
        T.append((0, 1 + k, 1 + (k + 1) % na))
    for i in range(1, nr):
        a, b = 1 + (i - 1) * na, 1 + i * na
        for k in range(na):
            k1 = (k + 1) % na; T += [(a + k, b + k, b + k1), (a + k, b + k1, a + k1)]
    P = np.array(P); return P, np.array(T)


def house(t):
    red, trim, dark = '#8a2f23', '#e6e0d2', '#4a3a30'
    def rows(face, holes):
        """Weatherboards from the snow to the ridge, cut around the holes."""
        s = -1 if face == 'front' else 1; pit = .158
        for i in range(28):
            z = -.10 + i * pit; hw = XO if z + pit <= EAVE + .04 else (RIDGE - z - .02) / SL     # their ends run up into the roof
            if hw < .10:
                break
            free = [(-hw, hw)]
            for x0, x1, z0, z1 in holes:
                if z + pit > z0 + .01 and z < z1 - .01:
                    free = [q for a, b in free for q in ((a, min(b, x0)), (max(a, x1), b)) if q[1] - q[0] > .03]
            for a, b in free:
                t.box((a + b) / 2, s * (YO - .018), z, b - a, .036, pit + .016, red, b=.006, m=WOOD, rx=s * rad(-4) * -1, skip=((1, -s),), j=.05, dens=D)
    D = .42 / K                                               # light patches are counted in the size they have on the desk
    with t.use(big=True):
        rows('front', [(FW[0] - .02, FW[1] + .02, FW[2] - .02, FW[3] + .02), (DOOR[0] - .02, DOOR[1] + .02, -.2, DOOR[3] + .02)]); rows('back', [(BW[0] - .02, BW[1] + .02, BW[2] - .02, BW[3] + .02)])
        for s in (-1, 1):
            for i in range(15):
                t.box(s * (XO - .018), 0, -.10 + i * .158, .036, 2 * YO - .04, .174, red, b=.006, m=WOOD, ry=s * rad(-4), skip=((0, -s),), j=.05, dens=D * .8)
            for y in (-1, 1):
                t.box(s * (XO - .055), y * (YO + .008), -.12, .15, .034, EAVE + .16, trim, b=.008, dens=D); t.box(s * (XO + .008), y * (YO - .055), -.12, .034, .15, EAVE + .1, trim, b=.008, dens=D)
            L = (XO + .38) / math.cos(rad(40)); xm = s * (XO + .38) / 2
            t.box(xm, 0, RIDGE - abs(xm) * SL + .045, L + .02, 2 * YO + .72, .07, dark, b=.012, m=WOOD, ry=s * rad(40), bottom=True, mid=True, dens=D * .7)
            for y in (-1, 1):                                 # barge boards
                t.box(xm, y * (YO + .355), RIDGE - abs(xm) * SL + .015, L + .03, .034, .17, trim, b=.008, ry=s * rad(40), bottom=True, mid=True, dens=D)
            t.box(s * (XO + .30), 0, EAVE - .33 * SL + .00, .034, 2 * YO + .66, .13, trim, b=.008, bottom=True, mid=True, dens=D)
        t.box(0, 0, -.55, 2 * XO - .06, 2 * YO - .06, .52, '#6d6a66', b=.02, m=STONE, dens=D * .5, skip=((2, 1),))
        for (x0, x1, z0, z1), s in ((FW, -1), (BW, 1)):          # window casings
            xm, wd, y = (x0 + x1) / 2, x1 - x0, s * (YO + .016); t.box(xm, s * (YO - .018), .682, wd + .08, .036, z0 - .682, red, b=.006, m=WOOD, skip=((1, -s),), dens=D)     # the row under the sill
            for e, x in ((-1, x0), (1, x1)):
                t.box(x + e * .05, y, z0 - .02, .10, .040, z1 - z0 + .04, trim, b=.008, skip=((1, -s),), dens=D * 1.6)
                if s < 0:                                     # lining of the way in, from the outside to the inside of the wall
                    t.box(x + e * .012, s * (YO + YI - .02) / 2, z0, .024, YO - YI + .06, z1 - z0, trim, b=.003, dens=D)
            t.box(xm, y - s * -.006, z1 + .01, wd + .26, .052, .12, trim, b=.010, bottom=True, skip=((1, -s),), dens=D * 1.4)
            t.box(xm, y - s * -.03, z0 - .055, wd + .26, .13, .045, trim, b=.010, bottom=True, dens=D * 1.6)
            if s < 0:
                t.box(xm, s * (YO + YI - .02) / 2, z1, wd, YO - YI + .06, .024, trim, b=.003, bottom=True, dens=D); t.box(xm, s * (YO + YI - .02) / 2, z0 - .024, wd, YO - YI + .06, .024, trim, b=.003, dens=D)
        for e, x in ((-1, DOOR[0]), (1, DOOR[1])):
            t.box(x + e * .05, -(YO + .016), -.05, .10, .040, DOOR[3] + .05, trim, b=.008, skip=((1, 1),), dens=D * 1.2)
        t.box((DOOR[0] + DOOR[1]) / 2, -(YO + .022), DOOR[3], DOOR[1] - DOOR[0] + .26, .052, .12, trim, b=.010, bottom=True, skip=((1, 1),), dens=D)
        t.box((DOOR[0] + DOOR[1]) / 2, -(YO - .05), 0, DOOR[1] - DOOR[0], .05, DOOR[3], '#23474a', b=.006, skip=((1, 1),), dens=D * 1.2)
        for e, x in ((-1, DOOR[0]), (1, DOOR[1])):            # jambs and head
            t.box(x + e * .006, -(YO - .03), -.05, .036, .11, DOOR[3] + .06, trim, b=.004, dens=D)
        t.box((DOOR[0] + DOOR[1]) / 2, -(YO - .03), DOOR[3] - .004, DOOR[1] - DOOR[0] + .05, .11, .03, trim, b=.004, bottom=True, dens=D)
        t.box((DOOR[0] + DOOR[1]) / 2, -(YO - .10), -.05, DOOR[1] - DOOR[0] + .30, .03, DOOR[3] + .22, '#1b1512', b=.004, dens=D * .2)
    with t.use(big=False):
        x0, x1, z0, z1 = FW; xm, wd, y = (x0 + x1) / 2, x1 - x0, -1.90
        for e, x in ((-1, x0), (1, x1)):
            t.box(x - e * .027, y, z0, .054, .046, z1 - z0, trim, b=.007)
        for z in (z0, z1 - .054):
            t.box(xm, y, z, wd - .10, .046, .054, trim, b=.007, bottom=True)
        t.box(xm, y, 1.600, wd - .10, .040, .036, trim, b=.007, bottom=True); t.box(xm, y, z0 + .05, .036, .040, z1 - z0 - .10, trim, b=.007)
        # the door: panels, knob, number, two steps
        dx = (DOOR[0] + DOOR[1]) / 2
        for ex in (-1, 1):
            for z, h in ((.14, .62), (.92, .92)):
                t.box(dx + ex * .20, -(YO - .024), z, .30, .018, h, '#2a5558', b=.010, skip=((1, 1),))
        t.ball(dx - .37, -(YO + .035), .98, .034, '#c39a55', 12, METAL)
        for i in range(46):                                   # a wreath
            a_ = TAU * i / 46 + t.R.uniform(-.05, .05); q_ = .170 + t.R.uniform(-.026, .026); cx, cz = dx + q_ * math.cos(a_), 1.50 + q_ * math.sin(a_); b_ = a_ + t.R.uniform(-1.1, 1.1) + math.pi / 2; l_ = t.R.uniform(.05, .085)
            t.tube([(cx, -(YO + .018 + t.R.uniform(0, .022)), cz), (cx + l_ * math.cos(b_), -(YO + .040 + t.R.uniform(0, .02)), cz + l_ * math.sin(b_))], .017, ['#1d4032', '#2b5743', '#17352a'][i % 3], 5, LEAF, r1=.004)
        for a_ in (.4, 1.5, 2.6, 3.5, 5.6):
            t.ball(dx + .17 * math.cos(a_), -(YO + .060), 1.50 + .17 * math.sin(a_), .015, '#c23a2a', 8, GLOSS)
        for s_ in (-1, 1):
            t.tube([(dx, -(YO + .062), 1.335), (dx + s_ * .055, -(YO + .070), 1.365), (dx + s_ * .062, -(YO + .066), 1.325), (dx, -(YO + .062), 1.333)], .008, '#c23a2a', 5, CARD); t.tube([(dx, -(YO + .062), 1.333), (dx + s_ * .038, -(YO + .058), 1.235)], .008, '#c23a2a', 5, CARD)
        for ox, pts in ((1.80, [(0, 1), (.5, 1.12), (.95, .95), (.92, .68), (.42, .56), (.95, .44), (1, .16), (.5, -.02), (0, .1)]), (1.80 + .088, [(.02, .92), (.45, 1.12), (.95, .92), (.9, .64), (0, 0), (1, 0)])):
            t.tube([(ox + .062 * u_, -(YO + .030), 1.70 + .115 * v_) for u_, v_ in pts], .0085, '#c39a55', 6, METAL)
        t.box(dx, -(YO + .30), -.20, 1.15, .52, .13, '#77736d', b=.02, m=STONE); t.box(dx, -(YO + .20), -.08, 1.0, .32, .10, '#7d7973', b=.02, m=STONE)
        # chimney over the stove
        for i in range(11):
            t.box(1.60, 1.36, 2.62 + i * .185, .56 + (.03 if i % 2 else 0) + (.07 if i > 8 else 0), .56 + (0 if i % 2 else .03) + (.07 if i > 8 else 0), .178, ['#7d4636', '#87503d', '#73402f'][i % 3], b=.014, m=STONE, j=.08, bottom=i == 9)
        t.cyl(1.60, 1.36, 4.64, .12, .18, '#3a3230', 12, m=STONE)
        r = t.R                                               # firewood against the left wall
        for k in range(6):
            for i in range(12 - (k % 2)):
                q = r.uniform(.055, .078)
                with t.at(-XO - .30 + r.uniform(-.03, .03), -1.25 + i * .165 + (k % 2) * .08, -.12 + k * .142, ry=rad(90)):
                    t.lathe([(0, .25), (q, .25), (q, -.25)], 7, ['#6b4c36', '#7a5a40', '#5c4030'][r.randrange(3)], WOOD, cols=['#c79a68', '#b98a5a', '#6b4c36'])
    # snow that lies on things
    white = '#f1f4f8'
    pad(t, 0, 0, None, roof=True)
    for x, y, z, w, d, h in ((xm, -(YO + .055), z0 - .012, wd + .20, .13, .075), ((BW[0] + BW[1]) / 2, YO + .055, BW[2] - .012, BW[1] - BW[0] + .20, .13, .075), (dx, -(YO + .04), DOOR[3] + .118, 1.12, .10, .06), (xm, -(YO + .04), z1 + .128, wd + .20, .09, .05), (1.60, 1.36, 4.655, .68, .68, .13), (-XO - .30, -.38, .735, .60, 2.05, .17), (dx + .30, -(YO + .42), -.075, .5, .22, .05), (dx - .39, -(YO + .43), -.075, .32, .20, .045), (dx - .40, -(YO + .20), .018, .17, .26, .05), (dx + .41, -(YO + .20), .018, .15, .26, .04)):
        pad(t, x, y, z, w, d, h)
    for s in (-1, 1):                                         # icicles
        y = -2.2
        while y < 2.25:
            l = t.R.uniform(.05, .34) * (1 if t.R.random() < .75 else .4); q = .010 + l * .045; t.lathe([(0, 0), (q * .55, .004), (q * .8, .3 * l), (q, l * .96), (q, l)][::-1], 6, '#dfeaf6', ICE, s * (XO + .37), y, EAVE - .38 * SL - .10 - l + .06, j=.01); y += t.R.uniform(.05, .22)


def pad(t, x, y, z, w=1, d=1, h=.1, roof=False):
    """A cushion of snow. On the roof it follows the slopes and hangs a little over the edge."""
    if roof:
        ex, ey = XO + .44, YO + .43; g = lambda n, f: np.concatenate([1 - (1 - np.linspace(0, 1, n)) ** f * 1.0])
        edge = np.linspace(0, 1, 9) ** 1.7 * .34; u = np.concatenate([edge, np.linspace(.42, ex - .001, 9)]); X = np.concatenate([-ex + u, (ex - u)[::-1][1:]]); v = np.concatenate([edge, np.linspace(.50, ey, 8)]); Y = np.concatenate([-ey + v, (ey - v)[::-1][1:]])
        X, Y = np.meshgrid(X, Y); q = lambda a: np.sqrt(np.clip(1 - (1 - np.clip(a / .30, 0, 1)) ** 2, 0, 1)); n = np.array([fbm(a * .8 + 9, b * .8, 2, 3) for a, b in zip(X.ravel(), Y.ravel())]).reshape(X.shape)
        base = RIDGE - np.sqrt(X ** 2 + .16 ** 2) * SL + .15; e = q(ex - np.abs(X)) * q(ey - np.abs(Y)); Z = base - .10 + (.30 + .16 * n) * e
        Z -= .05 * (1 - q(ex - np.abs(X)))                    # it curls down at the eaves
    else:
        nx, ny = max(6, int(w / .09)), max(6, int(d / .045)); f = lambda n: .5 - .5 * np.cos(np.linspace(0, math.pi, n + 1)); X, Y = np.meshgrid(x + (f(nx) - .5) * w, y + (f(ny) - .5) * d); rr = min(w, d) * .32
        q = lambda a: np.sqrt(np.clip(1 - (1 - np.clip(a / rr, 0, 1)) ** 2, 0, 1)); n = np.array([fbm(a * 2.1, b * 2.1, 6.0 + z, 3) for a, b in zip(X.ravel(), Y.ravel())]).reshape(X.shape); Z = z + h * (1 + .35 * n) * q(w / 2 - np.abs(X - x)) * q(d / 2 - np.abs(Y - y))
    P = np.stack([X.ravel(), Y.ravel(), Z.ravel()], 1); a, b = X.shape; i, j = np.meshgrid(np.arange(a - 1), np.arange(b - 1), indexing='ij'); A_ = (i * b + j).ravel(); B_ = A_ + b; T = np.concatenate([np.stack([A_, A_ + 1, B_ + 1], 1), np.stack([A_, B_ + 1, B_], 1)])
    Nn = np.zeros_like(P); fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    for k in range(3):
        np.add.at(Nn, T[:, k], fn)
    Nn /= np.maximum(np.linalg.norm(Nn, axis=1, keepdims=True), 1e-12)
    if roof:
        u_ = X.ravel() / math.cos(rad(40)); u_ -= u_.min(); v_ = Y.ravel() - Y.min(); ch = [(u_.max(), v_.max(), np.arange(len(P)), np.column_stack([u_, v_]), .42 / K)]
        with t.use(big=True):
            t.emit(P, Nn, T, rgb('#f1f4f8'), SNOW, charts=ch)
        return
    t.emit(P, Nn, T, rgb('#f1f4f8'), SNOW)


def tree(t, x, y, h, seed, lean=0.0):
    """A spruce: whorls of boughs, each a toothed blade with a ridge, hanging lower the older it is and loaded with snow."""
    r = np.random.default_rng(seed); z0 = float(ground(np.array([x]), np.array([y]), False)[0]); n = int(9 + h * 2.7); ga, gb, sn = rgb('#0f2520'), rgb('#27503f'), rgb('#eef3f8'); NS = 9; S = np.linspace(0, 1, NS); odd = np.arange(NS) % 2 == 1; P, C, T = [], [], []
    for i in range(n):
        q = i / (n - 1); z = h * (.15 + .82 * q ** .95); L0 = h * .225 * (1 - q) ** .88 + h * .020; m = max(5, int(13.5 - 7 * q)); ph = r.random() * TAU
        for j in range(m):
            a = ph + TAU * (j + r.uniform(-.22, .22)) / m; L = L0 * r.uniform(.78, 1.12); load = float(np.clip(r.normal(.62, .26), 0, 1)); dr = (.86 - .42 * q) * r.uniform(.88, 1.12) + .10 * load; ca, sa = math.cos(a), math.sin(a)
            rr = .010 * h + L * (S - .10 * S ** 3); zz = z + L * (-dr * S ** 1.15 + .20 * S ** 3) + r.uniform(-.010, .010) * h; w = L * .37 * np.sin(math.pi * np.clip(S * .92 + .06, 0, 1) ** .66) ** .8 * np.where(odd, 1.0, .52); w[-1] = L * .014; hang = .55 * w
            for e, side in enumerate((1, 0, -1)):
                rad_ = rr + np.where(odd, .075 * L, 0) * abs(side); P.append(np.column_stack([rad_ * ca - side * w * sa, rad_ * sa + side * w * ca, zz - abs(side) * hang + (0 if side else .03 * L * load * np.sin(math.pi * S))]))
                k = np.clip(load * (1.40 if side == 0 else .80) + r.uniform(-.34, .22, NS) - (.6 if side == 0 else .3) * (1 - np.clip(S * 3.0, 0, 1)) + (.12 if side == 0 else -.10), 0, 1)[:, None]; g = ga * (1 - S[:, None]) + gb * S[:, None] * r.uniform(.8, 1.2); C.append(np.clip(g, 0, 1) * (1 - k) + sn * k)
            o = 3 * NS * (len(P) // 3 - 1)
            for k in range(NS - 1):
                for e in (0, NS):
                    A_, B_ = o + e + k, o + e + NS + k; T += [(A_, B_ + 1, B_), (A_, A_ + 1, B_ + 1)]
    P, C, T = np.concatenate(P), np.concatenate(C), np.array(T); fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); T[fn[:, 2] < 0] = T[fn[:, 2] < 0][:, ::-1]; fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); Nn = np.zeros_like(P)
    for k in range(3):
        np.add.at(Nn, T[:, k], fn)
    Nn /= np.maximum(np.linalg.norm(Nn, axis=1, keepdims=True), 1e-12)
    with t.at(x, y, z0 - .08, rz=r.random() * TAU, rx=lean):
        t.cyl(0, 0, 0, .026 * h, h * .92, '#3a2a20', 7, m=WOOD, r1=.005 * h); t.lathe([(0, h * .90), (.040 * h, h * .60), (.085 * h, h * .26), (.075 * h, h * .13), (0, h * .14)], 9, '#0c1d19', LEAF); t.emit(P, Nn, T, C, LEAF)
        t.lathe([(0, h * 1.0), (.006 * h, h * .965), (.010 * h, h * .93)], 5, '#dfe7ee', LEAF)


TREES = [(-3.7, .9, 4.9, 1), (-4.35, -1.1, 3.6, 2), (-3.0, 2.5, 5.4, 3), (-1.15, 3.55, 4.6, 4), (.75, 3.75, 3.7, 5), (2.35, 3.2, 5.2, 6), (3.75, 1.9, 4.5, 7), (4.35, -.2, 5.0, 8), (4.45, -2.2, 3.3, 9), (-4.55, -3.1, 2.7, 10), (3.35, -.9, 2.4, 11), (-3.35, -.55, 2.1, 12)]


def yard(t):
    for q in TREES:
        tree(t, *q)
    r = t.R; g = lambda x, y: float(ground(np.array([x]), np.array([y]), False)[0])
    for a0, a1 in ((-160, -118), (-52, -8)):                  # a fence along the glass, open where one comes in
        ps = []
        for a in np.arange(a0, a1 + 1, 8.4):
            x, y = 5.05 * math.cos(rad(a)), YA + 5.05 * math.sin(rad(a)); z = g(x, y); ps.append((x, y, z)); tilt = r.uniform(-5, 5)
            with t.at(x, y, z - .15, rz=rad(a + 90), ry=rad(tilt)):
                t.box(0, 0, 0, .10, .10, .92 + r.uniform(-.04, .05), '#5e4a3a', b=.012, m=WOOD, j=.08); t.lathe([(0, .07), (.045, .055), (.07, .01), (.065, 0)], 10, '#f1f4f8', SNOW, 0, 0, .90)
        for p, q in zip(ps, ps[1:]):
            for h in (.32, .62):
                t.tube([(p[0], p[1], p[2] + h), ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2 + h - .015), (q[0], q[1], q[2] + h)], .030, '#5e4a3a', 6, WOOD)
    x, y = 2.55, -3.35                                        # letter box
    with t.at(x, y, g(x, y) - .1, rz=rad(-24)):
        t.box(0, 0, 0, .09, .09, 1.05, '#5e4a3a', b=.01, m=WOOD); t.box(0, 0, 1.02, .24, .40, .15, '#35577d', b=.012, m=GLOSS, bottom=True)
        with t.at(0, -.20, 1.17, rx=rad(-90)):
            t.lathe([(0, .40), (.115, .40), (.12, .39), (.12, .01), (.115, 0), (0, 0)][::1], 20, '#35577d', GLOSS, a0=-math.pi, a1=0)
        t.box(.128, .02, 1.12, .012, .026, .20, '#c4432e', b=.003); t.box(.128, .055, 1.27, .012, .09, .05, '#c4432e', b=.003); pad(t, 0, 0, 1.262, .22, .42, .07)
    x, y = -2.05, -3.05                                       # a sled
    with t.at(x, y, g(x, y) + .02, rz=rad(38), rx=rad(6)):
        for s in (-1, 1):
            t.tube([(s * .19, -.50, .02), (s * .19, .30, .02), (s * .19, .48, .06), (s * .185, .58, .17), (s * .175, .56, .27)], .016, '#6a3f26', 6, WOOD)
            for yy in (-.36, -.02, .28):
                t.box(s * .18, yy, .03, .028, .035, .12, '#6a3f26', b=.005, m=WOOD)
        for i in range(5):
            t.box(-.16 + i * .08, -.04, .15, .070, .92, .018, '#b34a2f', b=.005, m=WOOD, bottom=True)
        t.tube([(-.17, .56, .27), (.17, .56, .27)], .014, '#6a3f26', 6, WOOD); pad(t, 0, -.12, .162, .36, .62, .075)


def snowman(t):
    x, y = SM; z = float(ground(np.array([x]), np.array([y]), False)[0])
    with t.use(group='snowman'), t.at(x, y, z - .10, rz=rad(26)):
        w = '#f1f4f8'
        t.blob(0, 0, .42, .47, w, 3, .035, 1.6, SNOW, k=(1, 1, .92)); t.blob(0, 0, 1.02, .335, w, 3, .035, 1.8, SNOW, k=(1, 1, .92)); t.blob(0, 0, 1.47, .235, w, 3, .03, 2.0, SNOW)
        for a, b in ((-.085, 1.53), (.085, 1.53)):
            t.ball(a, -.212, b, .026, '#1a1a1c', 8)
        for i in range(5):
            u = (i - 2) * .045; t.ball(u, -.222 + abs(u) * .12, 1.385 + abs(u) * .42, .014, '#1a1a1c', 6)
        with t.at(0, -.215, 1.475, rx=rad(98)):
            t.lathe([(0, .25), (.012, .22), (.034, .02), (.034, 0)], 10, '#d9752b', MATTE)
        for z_ in (1.16, 1.02, .88):
            t.ball(0, -.335 + abs(z_ - 1.02) * .22, z_, .026, '#1a1a1c', 8)
        for s in (-1, 1):
            t.tube([(s * .28, 0, 1.10), (s * .55, -.06, 1.24), (s * .78, -.05, 1.42)], .018, '#4a3527', 5, WOOD, r1=.010); t.tube([(s * .66, -.055, 1.33), (s * .80, -.12, 1.33)], .011, '#4a3527', 5, WOOD, r1=.006)
        t.lathe([(.20, .045), (.235, .03), (.24, 0), (.225, -.035), (.19, -.045)], 24, '#35577d', CARD, 0, 0, 1.285); t.box(.12, -.225, .98, .095, .035, .32, '#35577d', b=.012, m=CARD, rz=rad(18))
        t.lathe([(0, .30), (.135, .30), (.145, .285), (.150, .05), (.150, .03), (.235, .025), (.240, .012), (.235, 0)], 28, '#23211f', CARD, 0, .01, 1.645); t.lathe([(.153, .085), (.156, .08), (.157, .05), (.153, .045)], 24, '#8a2f23', CARD, 0, .01, 1.645)


SM = (-2.75, -4.35)
CHAIR = dict(chairA=(.80, .70, rad(-24)), chairB=(1.02, .16, rad(142)))

room(R); desk(R); lamp(R); things(R); furniture(R); foot(R); cat(R)
for name, at_ in CHAIR.items():
    chair(R, name, *at_)
house(H); yard(H); snowman(H)
if 'count' in A:
    for nm, t in (('room', R), ('yard', H)):
        g = {}
        for i in t.items:
            k = (i['group'], i['big']); a = g.setdefault(k, [0, 0]); a[0] += len(i['pos']); a[1] += len(i['tri'])
        for k, v in sorted(g.items()):
            c.log(nm, k, v)
c.log('fixed point', [round(float(v), 4) for v in FIX], 'house', [round(float(v), 4) for v in O1], 'glass', [round(float(v), 4) for v in GC], round(RG * K, 4))

exec(compile(open(os.path.join(HERE, 'astray_light.py'), encoding='utf8').read(), 'astray_light.py', 'exec'))
