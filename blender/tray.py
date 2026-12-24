"""TRAY: a wooden tray with a town in it. Every shop is one of Ray's websites.

    node tools/blend.mjs blender/tray.py -- --still front,close --size 1200x750         look at it
    node tools/blend.mjs blender/tray.py -- --bake                                       light it and write the files
"""
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from mathutils import Vector, noise

import craft as c
from tray_kit import *

A = c.argv()
t = Town(32)
R = t.R
SIGNS = json.load(open(os.path.join(c.OUT, 'tray-signs.json')))
IX, IY, RIM, TOP, FLOOR = 5.7, 3.9, .66, .16, -.86
WATER_Z = -.075
WARM = '#ffc27a'


def sm(a, b, v):
    k = min(max((v - a) / (b - a), 0), 1); return k * k * (3 - 2 * k)


def nz(x, y, f=1.0, s=0.0):
    return noise.noise(Vector((x * f, y * f, s)))


# ============================================================== the lie of the land
RIVER = [(-3.0, 2.5), (-2.98, 1.7), (-2.95, 1.0), (-3.2, .1), (-3.02, -.95), (-2.35, -1.95), (-1.35, -2.86), (-.1, -3.22), (1.2, -3.2), (2.4, -3.1)]


def curve(p, n=12):
    q = [p[0]] + list(p) + [p[-1]]; out = []
    for i in range(1, len(q) - 2):
        for k in range(n):
            u = k / n; a, b, c_, d = (np.array(q[i + j], float) for j in (-1, 0, 1, 2))
            out.append(tuple(.5 * (2 * b + (c_ - a) * u + (2 * a - 5 * b + 4 * c_ - d) * u * u + (3 * b - a - 3 * c_ + d) * u ** 3)))
    return out + [tuple(p[-1])]


RV = np.array(curve(RIVER, 10))


def river(x, y):
    d = RV - (x, y); return math.sqrt(float((d * d).sum(1).min()))


def shore(x):                                                # y of the waterline of the harbour
    return -2.52 + .10 * math.sin(x * 1.7 + .6) - 1.35 * sm(2.75, 1.5, x)


def ground(x, y):
    d = math.hypot((x + 4.45) / 1.5, (y - 3.65) / 1.1); hill = 1.15 * sm(1.6, .3, d); crag = .95 * sm(.95, .30, math.hypot((x + 2.92) / 1.0, (y - 3.62) / .95)); hill = max(hill, crag) + .25 * min(hill, crag)
    h = hill * (1 + .16 * nz(x, y, 1.6, 3)) + nz(x, y, 4.0, 8) * .03 * sm(0, .3, hill)
    h += .022 * nz(x, y, 1.1, 5) * (1 - paved(x, y))
    for bx, by, bw, bd, bz in PLOTS:                          # a level place for every house
        k = sm(.16 if bz > .1 else .30, .02, max(abs(x - bx) - bw / 2, abs(y - by) - bd / 2)); h = h + (bz - h) * k
    rv = river(x, y); w = .25 + .05 * nz(x, y, .9, 2); h = h * sm(w - .02, w + .34, rv) + (-.30) * (1 - sm(w - .16, w + .10, rv))
    if x > 1.2 and y < -.9:                                  # beach and harbour
        s = y - shore(x); k = sm(1.2, 1.8, x); sea = -.42 * sm(.10, -.7, s) - .075 * sm(1.0, .0, s)
        h = h * (1 - k) + (sea + .02 * nz(x, y, 2.3, 11) * sm(1.4, .2, s) + max(h, 0) * sm(.2, 1.0, s)) * k if s < 1.3 else h
    e = min(IX - abs(x), IY - abs(y)); return h if e > .25 or h < .13 else .13 + (h - .13) * max(sm(-.02, .22, e), .0)


STREETS = [([(-5.62, 1.02), (-3.5, 1.02), (5.62, 1.02)], .27), ([(-5.62, -1.12), (-3.6, -1.12), (-1.0, -1.12)], .2), ([(1.98, 1.0), (1.98, -.2), (2.05, -1.55)], .2)]


def paved(x, y):
    v = 0
    for p, w in STREETS:
        for a, b in zip(p, p[1:]):
            a, b = np.array(a), np.array(b); u = np.clip(((x, y) - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1); v = max(v, sm(w + .3, w + .04, np.linalg.norm((x, y) - (a + (b - a) * u))))
    v = max(v, sm(.3, .0, max(abs(x - .42) - 1.36, abs(y + .06) - .88)))
    for bx, by, bw, bd, _ in PLOTS:
        v = max(v, sm(.25, .0, max(abs(x - bx) - bw / 2, abs(y - by) - bd / 2)))
    return v


PLOTS = [(-4.45, 2.2, 2.1, 1.12, .45), (-1.62, 2.24, 1.92, 1.36, .02), (.42, 2.36, 1.9, 1.42, .02), (3.55, 2.32, 2.46, 1.5, .02), (-1.92, -.20, 1.66, 1.2, .02), (3.38, -.10, 1.92, 1.36, .02), (-.52, -1.98, 1.72, 1.2, .02), (-4.42, -2.22, 1.78, 1.06, .02), (4.02, -1.72, 1.36, 1.1, .045),
         (1.88, 2.62, .84, .84, .02), (5.22, 2.5, .8, 1.0, .02), (5.05, -.02, .9, .92, .02), (-4.1, -.12, .9, .84, .02), (1.62, -2.2, .7, .7, .02)]
GR = ['#7d9f4f', '#93ad57', '#6b9048']; SANDC = '#eed7a4'; ROCKC = '#6a6f6b'; EARTH = '#a98a5c'


def land():
    n, m = 150, 103; X, Y = np.linspace(-IX, IX, n), np.linspace(-IY, IY, m); H = np.array([[ground(x, y) for x in X] for y in Y])
    P = np.stack([np.tile(X, m), np.repeat(Y, n), H.ravel()], 1); gx, gy = np.gradient(H, X, axis=1), np.gradient(H, Y, axis=0); Nn = np.stack([-gx.ravel(), -gy.ravel(), np.ones(n * m)], 1); Nn /= np.linalg.norm(Nn, axis=1, keepdims=True)
    C, M = [], []
    for (x, y, z), nn in zip(P, Nn):
        k = .5 + nz(x, y, 1.3, 21) * .9 + nz(x, y, 6, 4) * .35; g = mix(mix(GR[2], GR[0], min(max(k * 1.4, 0), 1)), GR[1], min(max(k * 1.6 - .8, 0), 1)); mt = GRASS
        st = sm(.86, .66, nn[2]); g = mix(g, ROCKC, st)
        rv = river(x, y); g = mix(g, EARTH, sm(.46, .34, rv) * .8); g = mix(g, '#5d7f78', sm(-.03, -.2, z))
        if x > 1.25 and y < -.9:
            s = y - shore(x); sd = sm(1.32, 1.05, s + nz(x, y, 1.8, 6) * .22) * sm(1.3, 1.8, x)
            if sd > .5:
                mt = SAND
            g = mix(g, SANDC, sd); g = mix(g, '#c9a870', sd * sm(.14, .0, s) * sm(-.2, -.02, s)); g = mix(g, '#3f8f93', sd * sm(-.1, -.55, s))
        C.append(g); M.append(mt)
    i, j = np.meshgrid(np.arange(m - 1), np.arange(n - 1), indexing='ij'); a = (i * n + j).ravel(); tri = np.concatenate([np.stack([a, a + 1, a + n + 1], 1), np.stack([a, a + n + 1, a + n], 1)])
    with t.use(big=True):
        t.emit(P, Nn, tri, np.array(C), GRASS, charts=[(2 * IX, 2 * IY, np.arange(len(P)), P[:, :2] + (IX, IY), 1.0)])
        t.items[-1]['mat'] = np.array(M)


def water():
    n, m = 150, 104; X, Y = np.linspace(-3.7, IX, n), np.linspace(-IY, 2.05, m); H = np.array([[ground(x, y) for x in X] for y in Y]); keep = H < WATER_Z + .05
    idx = -np.ones((m, n), int); grow = keep.copy(); grow[1:] |= keep[:-1]; grow[:-1] |= keep[1:]; grow[:, 1:] |= keep[:, :-1]; grow[:, :-1] |= keep[:, 1:]; idx[grow] = np.arange(grow.sum()); yy, xx = np.nonzero(grow)
    dep = np.clip(WATER_Z - H[grow], 0, .5); C = np.array([mix('#8fd0c4', '#0f5a6b', sm(0, .30, d)) if x > 1.6 else mix('#7fc2b4', '#1f6f74', sm(0, .24, d)) for d, x in zip(dep, X[xx])]); foam = np.array([sm(.05, .0, d) for d in dep])[:, None]; C = C * (1 - foam * .75) + foam * .75 * rgb('#f3f8f1')
    tri = []
    for i in range(m - 1):
        for j in range(n - 1):
            q = idx[i, j], idx[i, j + 1], idx[i + 1, j + 1], idx[i + 1, j]
            if min(q) >= 0:
                tri += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]
    P = np.stack([X[xx], Y[yy], np.full(len(xx), WATER_Z)], 1)
    with t.use(group='water', big=False):
        t.emit(P, np.tile([0, 0, 1.0], (len(P), 1)), tri, C, WATER, em=np.clip(dep * 2, 0, 1))


def ribbon(pts, w, z0, z1, col, m=CARD, b=.012, closed=False, big=True, dens=1.0):
    """A strip laid along a path: a street, a rail bed, the deck of a bridge. z can be a list."""
    p = np.array(pts, float); n = len(p); nx = np.roll(p, -1, 0) if closed else np.vstack([p[1:], p[-1:] * 2 - p[-2:-1]]); pv = np.roll(p, 1, 0) if closed else np.vstack([p[:1] * 2 - p[1:2], p[:-1]])
    d = nx - pv; d /= np.linalg.norm(d, axis=1, keepdims=True); o = np.stack([d[:, 1], -d[:, 0]], 1); top = np.broadcast_to(np.asarray(z1, float), n); lo = np.broadcast_to(np.asarray(z0, float), n)
    prof = [(w, 0), (w, 1), (w - b, 2), (-w + b, 2), (-w, 1), (-w, 0)]; P, Nn = [], []
    for k, (u, lv) in enumerate(prof):
        zz = lo if lv == 0 else (top - b if lv == 1 else top); P.append(np.column_stack([p + o * u, zz])); Nn.append(np.column_stack([o * (1 if k < 2 else -1 if k > 3 else 0), np.full(n, 1.0 if k in (2, 3) else 0.0)]))
    P, Nn = np.concatenate(P), np.concatenate(Nn); ln = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); cnt = n if closed else n - 1; tri = []
    for k in range(5):
        for i in range(cnt):
            j = (i + 1) % n; a, b_, c_, d_ = k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i; tri += [(a, b_, c_), (a, c_, d_)]
    vv = np.repeat([0, .1, .1, .1 + 2 * w, .1 + 2 * w, .2 + 2 * w], n); uu = np.tile(ln, 6); L = ln[-1]
    with t.use(big=big):
        t.emit(P, Nn, tri, t.tone(col, .015), m, charts=[(L, .2 + 2 * w, np.arange(len(P)), np.stack([uu, vv], 1), dens)])
    # the light sheet cannot wrap round, so a closed strip gets one more pair of rows
    if closed:
        it = t.items[-1]; it['tri'] = np.array([q for q in it['tri'] if abs(int(q[0]) % n - int(q[1]) % n) < 2 and abs(int(q[0]) % n - int(q[2]) % n) < 2])


def sign(name, x, y, z, w, h, rz=0, rx=0, em=0.0, board='#2a2420', thick=.035, both=False, nx=4):
    """A printed sign on its board. x, y, z is the middle, the face looks to -Y."""
    u = SIGNS[name]
    with t.at(x, y, z, rz, rx):
        if board:
            t.box(0, thick / 2 + .001, 0, w + .03, thick, h + .03, board, .008, mid=True, bottom=True, m=WOOD)
        t.sheet([(-w / 2, -.002, -h / 2), (w / 2, -.002, -h / 2), (w / 2, -.002, h / 2), (-w / 2, -.002, h / 2)], '#ffffff', SIGN, nx, 2, u, em=em, j=0)
        if both:
            t.sheet([(w / 2, thick + .003, -h / 2), (-w / 2, thick + .003, -h / 2), (-w / 2, thick + .003, h / 2), (w / 2, thick + .003, h / 2)], '#ffffff', SIGN, nx, 2, u, em=em, j=0)


def decal(poly, name, y=0, em=0.0, m=SIGN, col='#ffffff', turn=False):
    """A flat cut-out in the XZ plane, printed with a piece of the sign sheet."""
    q = np.array(poly, float); mn, sz = q.min(0), np.ptp(q, 0); u = SIGNS[name]; k = (q - mn) / sz; k = k[:, ::-1] if turn else k
    tr = tessellate_polygon([[Vector((a, b, 0)) for a, b in q]]); tr = [(a, b, c_) if np.cross(q[b] - q[a], q[c_] - q[a]) > 0 else (a, c_, b) for a, b, c_ in tr]
    P = np.column_stack([q[:, 0], np.full(len(q), y), q[:, 1]]); uv = np.column_stack([u[0] + (u[2] - u[0]) * k[:, 0], u[1] + (u[3] - u[1]) * k[:, 1]])
    t.emit(P, np.tile([0, -1.0, 0], (len(q), 1)), tr, rgb(col), m, uv=uv, em=em)


def window(x, z, w, h, frame='#f4efe4', nx=2, nz_=2, lit=None, sill=True, depth=.03, glass='#2c3a42', arch=False):
    """Stuck on a wall that faces -Y at y = 0; x is the middle, z the lower edge."""
    e = R.choice([.35, .6, .8, 1.0, 0, .9]) if lit is None else lit; f = .022
    t.sheet([(x - w / 2, -.004, z), (x + w / 2, -.004, z), (x + w / 2, -.004, z + h), (x - w / 2, -.004, z + h)], glass, GLASS, 1, 1, em=e, j=.05)
    with t.use(big=False):
        bk = ((1, 1),); t.box(x, -depth / 2, z - f, w + 2 * f, depth, f, frame, .004, bottom=True, skip=bk); t.box(x, -depth / 2, z + h, w + 2 * f, depth, f, frame, .004, bottom=True, skip=bk)
        for s in (-1, 1):
            t.box(x + s * (w / 2 + f / 2), -depth / 2, z, f, depth, h, frame, .004, skip=((1, 1), (2, 1)))
        for i in range(1, nx):
            t.box(x - w / 2 + w * i / nx, -.008, z, .012, .014, h, frame, .002, skip=((1, 1), (2, 1)))
        for i in range(1, nz_):
            t.box(x, -.008, z + h * i / nz_ - .006, w, .014, .012, frame, .002, skip=((1, 1), (0, 1), (0, -1)), bottom=True)
        if sill:
            t.box(x, -depth * .9, z - f - .016, w + .09, depth * 1.8, .02, frame, .005, bottom=True, skip=bk)


def door(x, w, h, col, frame='#f4efe4', knob='#d9b25e', lit=.6):
    with t.use(big=False):
        t.box(x, -.012, 0, w, .024, h, col, .005, m=GLOSS); t.box(x, -.016, h, w + .05, .032, .03, frame, .005)
        for s in (-1, 1):
            t.box(x + s * (w / 2 + .013), -.016, 0, .026, .032, h, frame, .005)
        t.box(x, -.027, h * .5, w * .66, .006, h * .38, '#2c3a42', .002, m=GLASS, em=lit); t.box(x, -.027, h * .1, w * .66, .006, h * .28, mix(col, '#ffffff', .12), .002, m=GLOSS)
        t.ball(x + w * .38, -.036, h * .45, .012, knob, 6, METAL)


def shell(w, d, h, col, wall=.07, open_=None, inner='#e9dfcb', floor='#8b6b48', cap=True, m=MATTE, b=.014):
    """Four walls and a roof slab round the origin (the front at y = -d/2), with one real opening in the front."""
    with t.use(big=True):
        t.box(0, d / 2 - wall / 2, 0, w, wall, h, col, b, m); t.box(-w / 2 + wall / 2, 0, 0, wall, d - 2 * wall, h, col, b, m); t.box(w / 2 - wall / 2, 0, 0, wall, d - 2 * wall, h, col, b, m)
        if open_:
            x0, x1, z0, z1 = open_; y = -d / 2 + wall / 2
            t.box((-w / 2 + x0) / 2, y, 0, x0 + w / 2, wall, h, col, b, m); t.box((x1 + w / 2) / 2, y, 0, w / 2 - x1, wall, h, col, b, m); t.box((x0 + x1) / 2, y, z1, x1 - x0, wall, h - z1, col, b, m, bottom=True)
            if z0 > .02:
                t.box((x0 + x1) / 2, y, 0, x1 - x0, wall, z0, col, b, m)
            t.box(0, -.02, 0, w - 2 * wall, d - 2 * wall, .02, floor, .003, WOOD, dens=.6); t.box(0, d / 2 - wall - .012, .02, w - 2 * wall, .02, h - .04, inner, .003, CARD, dens=.7)
        else:
            t.box(0, -d / 2 + wall / 2, 0, w, wall, h, col, b, m)
        if cap:
            t.box(0, 0, h - .03, w - .02, d - .02, .03, col, .006, m)


def lampost(x, y, h=.6, rz=0, col='#23302c', two=False, power=1.0, z=None):
    z = ground(x, y) if z is None else z
    with t.at(x, y, z + .012, rz), t.use(big=False):
        t.lathe([(0, h), (.011, h), (.012, .10), (.026, .07), (.03, .02), (.034, 0)], 8, col, GLOSS)
        for s in ((-1, 1) if two else (1,)):
            t.tube([(0, 0, h - .02), (s * .03, 0, h + .035), (s * .085, 0, h + .045), (s * .12, 0, h + .02)], .007, col, 5, GLOSS); t.lathe([(.008, .012), (.034, -.004), (.038, -.018)], 8, col, GLOSS, s * .12, 0, h + .012); t.ball(s * .12, 0, h - .016, .025, '#ffe2ae', 8, LIGHT, 1.0); t.lamp('lamps', s * .12, 0, h - .06, .55 * power, WARM, .03)


PEOPLE = ['#d9402a', '#2f5f8f', '#e0a030', '#3f7f5f', '#7a4b8f', '#e8e0d0', '#c0567a', '#2b3440', '#e27a3a', '#5fa3a8']


def person(x, y, z=None, col=None, rz=0, hat=None, k=1.0, skin=None):
    z = ground(x, y) + .012 if z is None else z; col = col or R.choice(PEOPLE); k *= R.uniform(.9, 1.06)
    with t.at(x, y, z, rz, k=k), t.life():
        t.lathe([(0, .165), (.020, .163), (.034, .145), (.036, .11), (.030, .07), (.040, .02), (.038, 0)], 9, col, WOOD, cols=[col] * 4 + [mix(col, '#20242a', .55)] * 3); t.ball(0, 0, .197, .033, skin or R.choice(['#f0c9a0', '#d9a477', '#a8734c', '#6f4a32', '#f3d4b4']), 9, WOOD)
        if hat:
            t.lathe([(0, .245), (.024, .24), (.027, .215), (.045, .212)], 9, hat, CARD)
        else:
            t.lathe([(0, .234), (.022, .228), (.033, .205), (.030, .192)], 9, R.choice(['#2b211c', '#5a3a22', '#1c1c20', '#b98a4a', '#8a8a8a']), WOOD)


LEAVES = [('#6d9645', '#9ab95a'), ('#7ba04c', '#b4c266'), ('#557f42', '#83a850'), ('#8ba34a', '#c9c26a')]


def tree(x, y, s=1.0, kind='round', z=None, cols=None, group=None):
    z = ground(x, y) if z is None else z
    with t.at(x, y, z, R.uniform(0, 6), k=s * R.uniform(.9, 1.1)), (t.use(big=False, group=group) if group else t.life()):
        if kind == 'round':
            a, b = cols or R.choice(LEAVES); t.tube([(0, 0, -.03), (.008, 0, .14), (0, .006, .3)], .026, '#7a5a3c', 6, WOOD, r1=.014)
            for i in range(R.choice([2, 3, 3])):
                t.blob(R.uniform(-.07, .07), R.uniform(-.07, .07), .33 + i * .085, .185 - i * .028, a, 3 if i == 0 and s > .8 else 2, .22, 3.0, k=(1, 1, .88), col2=b)
        elif kind == 'fir':
            a, b = cols or ('#2f5d45', '#4b7d58'); t.cyl(0, 0, -.03, .022, .12, '#6b4a30', 6, m=WOOD); n = 4
            for i in range(n):
                r = .19 * (1 - i / n * .74); z0 = .07 + i * .115; p = [(0, z0 + .2), (r * .45, z0 + .10), (r, z0), (r * .55, z0 + .012)]; t.lathe(p, 11, a, LEAF, cols=[b, b, a, mix(a, '#0c1a14', .5)])
        elif kind == 'bush':
            a, b = cols or R.choice(LEAVES); t.blob(0, 0, .055, .11, a, 2, .25, 3.0, k=(1.15, 1, .8), col2=b)


def palm(x, y, h=.8, lean=.18, z=None, n=9, leaf=('#4f8a3c', '#8bb54a'), rz=None):
    z = ground(x, y) if z is None else z
    with t.at(x, y, z, R.uniform(0, 6) if rz is None else rz), t.life():
        p = [(lean * (i / 7) ** 2, 0, h * i / 7) for i in range(8)]; t.tube([(0, 0, -.04)] + p, .034, '#a07a4e', 7, WOOD, r1=.020); hx = p[-1]
        for i in range(n):
            a = TAU * i / n + R.uniform(-.2, .2); frond(hx[0], hx[1], hx[2], a, R.uniform(.38, .48), .055, R.uniform(.10, .24), leaf[i % 2])
        for i in range(3):
            t.ball(hx[0] + .03 * math.cos(i * 2.1), .03 * math.sin(i * 2.1), hx[2] - .035, .024, '#7a4a28', 7, WOOD)


def frond(x, y, z, a, L, w, rise, col, drop=None, n=7, fold=.35):
    """One leaf of card: a strip creased down the middle that rises and then hangs."""
    drop = rise * 2.4 if drop is None else drop; P, tri, C = [], [], []; ca, sa = math.cos(a), math.sin(a)
    for i in range(n + 1):
        u = i / n; r = L * (u - .18 * u * u); h = z + rise * math.sin(u * 2.2) * 1.1 - drop * u ** 2.6 * .8; ww = w * math.sin(math.pi * min(u * .93 + .09, 1)) ** .7
        for s in (-1, 0, 1):
            P.append((x + ca * r - sa * s * ww, y + sa * r + ca * s * ww, h - abs(s) * ww * fold)); C.append(mix(col, '#e6e08a', .0 if s else .28))
        if i:
            q = i * 3
            for s in (0, 1):
                a0, b0, c0, d0 = q - 3 + s, q - 2 + s, q + 1 + s, q + s; tri += [(a0, d0, c0), (a0, c0, b0)]
    P = np.array(P); tri = np.array(tri); fn = np.cross(P[tri[:, 1]] - P[tri[:, 0]], P[tri[:, 2]] - P[tri[:, 0]])
    if fn[:, 2].sum() < 0:
        tri = tri[:, ::-1]; fn = -fn
    Nn = np.zeros_like(P)
    for q in range(3):
        np.add.at(Nn, tri[:, q], fn)
    Nn /= np.maximum(np.linalg.norm(Nn, axis=1, keepdims=True), 1e-9); C = np.array(C) * R.uniform(.92, 1.06)
    t.emit(P, Nn, tri, np.clip(C, 0, 1), CARD); t.emit(P, -Nn, tri[:, ::-1], np.clip(C * .86, 0, 1), CARD)


def string(a, b, sag=.2, every=.12, cols=('#ffd9a0',), r=.02, wire='#1c2a24', em=1.0):
    a, b = np.array(a, float), np.array(b, float); L = np.linalg.norm(b - a); n = max(6, int(L / .1)); f = lambda u: a + (b - a) * u - np.array([0, 0, sag * 4 * u * (1 - u)])
    t.tube([f(i / n) for i in range(n + 1)], .0055, wire, 4, GLOSS, cap=False); k = max(1, int(L / every))
    for i in range(k):
        p = f((i + .5) / k); q = cols[i % len(cols)]; t.lathe([(0, .004), (.009, .002), (.010, -.016)], 5, '#1c2a24', GLOSS, *p); t.ball(p[0], p[1], p[2] - .034, r, q, 6, LIGHT, em, (1, 1, 1.25), j=0)


for part in ("tray_shops.py", "tray_make.py"):
    exec(compile(open(os.path.join(c.HERE, part), encoding="utf8").read(), part, "exec"))
