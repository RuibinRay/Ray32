"""tray_kit.py: the box of card, wood and wire TRAY is glued together from.

Every piece goes into one Town as plain arrays. A piece is "big" (it gets its own patch in the light atlas) or small
(its light is stored in its corners). Z is up, the reader stands at -Y. One unit is about 8 cm of real tray.
"""
import math
import random
from contextlib import contextmanager

import numpy as np
from mathutils import Matrix, Vector, noise
from mathutils.geometry import tessellate_polygon

MATTE, WOOD, CARD, STONE, METAL, GLASS, LIGHT, SIGN, WATER, LEAF, GLOSS, SAND, FIRE, NEON, GRASS, GLOW = range(16)
TAU = math.tau


def rgb(h):
    if not isinstance(h, str):
        return np.array(h[:3], float)
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def mix(a, b, t):
    return rgb(a) * (1 - t) + rgb(b) * t


def linear(c):
    c = np.asarray(c, float)
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


# ---------------------------------------------------------------- the chamfered box, worked out once
def _template():
    sg, face, verts = [], [], {}
    for a in range(3):
        u, v = (a + 1) % 3, (a + 2) % 3
        for s in (-1, 1):
            for su in (-1, 1):
                for sv in (-1, 1):
                    k = [0, 0, 0]; k[a], k[u], k[v] = s, su, sv
                    verts[(a, *k)] = len(sg); sg.append(k); face.append(a)
    sg, face = np.array(sg, float), np.array(face)
    main, strip, corner = {}, [], []
    for a in range(3):
        u, v = (a + 1) % 3, (a + 2) % 3
        for s in (-1, 1):
            q = []
            for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                k = [0, 0, 0]; k[a], k[u], k[v] = s, su, sv; q.append(verts[(a, *k)])
            main[(a, s)] = q if s > 0 else q[::-1]
    for a in range(3):
        b, c = (a + 1) % 3, (a + 2) % 3
        for sa in (-1, 1):
            for sb in (-1, 1):
                q = []
                for ax, sc in ((a, -1), (a, 1), (b, 1), (b, -1)):
                    k = [0, 0, 0]; k[a], k[b], k[c] = sa, sb, sc; q.append(verts[(ax, *k)])
                strip.append((a, sa, b, sb, q))
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                corner.append(((sx, sy, sz), [verts[(a, sx, sy, sz)] for a in range(3)]))
    nor = np.zeros((24, 3)); nor[np.arange(24), face] = sg[np.arange(24), face]

    def turn(q):                                             # make it face outwards
        p = sg - .2 * sg * (np.eye(3)[face] == 0)
        n = np.cross(p[q[1]] - p[q[0]], p[q[2]] - p[q[0]])
        return q if n @ nor[q].sum(0) > 0 else q[::-1]
    strip = [(a, sa, b, sb, turn(q)) for a, sa, b, sb, q in strip]
    corner = [(k, turn(q)) for k, q in corner]
    return sg, face, nor, main, strip, corner


SG, FACE, NOR, MAIN, STRIP, CORNER = _template()
OTHER = (np.eye(3)[FACE] == 0).astype(float)
_cache = {}


def _boxmesh(skip, big):
    key = (skip, big)
    if key in _cache:
        return _cache[key]
    tri, src, uvsrc, charts = [], list(range(24)), list(range(24)), []
    for (a, s), q in MAIN.items():
        if (a, s) in skip:
            continue
        tri += [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]; charts.append((a, s, sorted(q)))

    def add(q, home):
        if not big:
            return q
        r = []
        for i in q:
            if FACE[i] == home:
                r.append(i)
            else:                                            # same place and normal, but lit like its neighbour
                t = next(j for j in range(24) if FACE[j] == home and (SG[j] == SG[i]).all())
                src.append(i); uvsrc.append(t); r.append(len(src) - 1)
        return r
    for a, sa, b, sb, q in STRIP:
        if (a, sa) in skip and (b, sb) in skip:
            continue
        r = add(q, b if (a, sa) in skip else a); tri += [[r[0], r[1], r[2]], [r[0], r[2], r[3]]]
    for k, q in CORNER:
        ok = [a for a in range(3) if (a, k[a]) not in skip]
        if ok:
            tri.append(add(q, ok[-1]))
    tri = np.array(tri)
    used = np.unique(tri); back = -np.ones(len(src), int); back[used] = np.arange(len(used))
    out = (np.array(src)[used], np.array(uvsrc)[used], back[tri], [(a, s, [back[i] for i in q]) for a, s, q in charts], back)
    _cache[key] = out
    return out


class Town:
    def __init__(s, seed=32):
        s.items, s.M, s.group, s.big = [], [np.eye(4)], 'static', False
        s.R = random.Random(seed)
        s.lights, s.marks, s.stay = [], {}, False

    # ------------------------------------------------ where things go
    @contextmanager
    def at(s, x=0, y=0, z=0, rz=0, rx=0, ry=0, k=1.0):
        m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Rotation(ry, 4, 'Y')
        m = np.array(m) @ np.diag([k, k, k, 1] if not isinstance(k, tuple) else [*k, 1])
        s.M.append(s.M[-1] @ m)
        try:
            yield s
        finally:
            s.M.pop()

    def life(s):
        return s.use(group='green' if s.group == 'static' else None, big=False)          # trees, people, cars: they come a moment later

    @contextmanager
    def use(s, group=None, big=None):
        o = (s.group, s.big)
        s.group = group or s.group
        s.big = s.big if big is None else big
        try:
            yield s
        finally:
            s.group, s.big = o

    def where(s, x=0, y=0, z=0):
        return tuple((s.M[-1] @ np.array([x, y, z, 1.0]))[:3])

    def lamp(s, kind, x, y, z, power, color='#ffc27a', r=.03, spot=None, to=None):
        """A light for the bake: kind is lamps, fire or neon."""
        s.lights.append(dict(kind=kind, at=s.where(x, y, z), power=power, color=color, r=r, spot=spot, to=s.where(*to) if to else None, group=s.group))

    def mark(s, name, x=0, y=0, z=0):
        s.marks[name] = s.where(x, y, z)

    def tone(s, col, j=.03):
        c = rgb(col)
        return np.clip(c * (1 + s.R.uniform(-j, j)) + s.R.uniform(-j, j) * .25, 0, 1)

    def emit(s, pos, nor, tri, col, m=MATTE, uv=None, charts=None, em=None, keep=False):
        M = s.M[-1]; pos = np.asarray(pos, float); nor = np.asarray(nor, float); tri = np.asarray(tri, int).reshape(-1, 3)
        P = pos @ M[:3, :3].T + M[:3, 3]
        L = np.linalg.inv(M[:3, :3]).T; Nn = nor @ L.T; Nn /= np.maximum(np.linalg.norm(Nn, axis=1, keepdims=True), 1e-9)
        if np.linalg.det(M[:3, :3]) < 0:
            tri = tri[:, ::-1]
        n = len(P); C = np.asarray(col, float)
        if C.ndim == 1:
            C = np.tile(C, (n, 1))
        big = bool(charts) and s.big; ax = 0
        if m == WOOD:                                        # the grain runs along the piece
            g = M[:3, int(np.argmax(np.ptp(pos, 0)))]; ax = int(np.argmax(np.abs(g)))
        if big:                                              # patches are measured in world units
            k = np.cbrt(abs(np.linalg.det(M[:3, :3]))); charts = [(w * k, h * k, i, np.asarray(q, float) * k, d) for w, h, i, q, d in charts]
        f = s.M[1][:3, 3] if len(s.M) > 1 else np.zeros(3); f = f if abs(f[0]) + abs(f[1]) > 1e-6 else np.array([*P[:, :2].mean(0), P[:, 2].min()])      # where the thing stands: it grows from there
        s.items.append(dict(group=s.group, big=big, foot=np.tile(np.append(f, 0.0 if s.stay else 1.0), (n, 1)), pos=P, nor=Nn, tri=tri, col=C, mat=np.full(n, m), ax=np.full(n, ax), uv=np.zeros((n, 2)) if uv is None else np.asarray(uv, float), charts=charts if big else None, em=np.zeros(n) if em is None else np.broadcast_to(np.asarray(em, float), n).copy()))

    # ------------------------------------------------ pieces
    def box(s, x, y, z, sx, sy, sz, col, b=.012, m=MATTE, rz=0, rx=0, ry=0, bottom=False, skip=(), em=0, j=.03, dens=1.0, mid=False):
        """x and y are the middle, z is the underside (or the middle too, with mid)."""
        h = np.array([sx, sy, sz]) / 2; b = min(b, .42 * min(sx, sy, sz))
        sk = tuple(sorted(set(skip) | (set() if bottom else {(2, -1)})))
        src, uvs, tri, ch, _ = _boxmesh(sk, s.big)
        P0 = SG * h - SG * OTHER * b; P = P0[src]; Nn = NOR[src]
        if rz or rx or ry or not mid:
            pass
        charts = None
        if s.big:
            charts = []
            for a, sg, q in ch:
                u, v = (a + 1) % 3, (a + 2) % 3
                idx = [i for i in range(len(src)) if FACE[uvs[i]] == a and SG[uvs[i]][a] == sg]
                w = P0[uvs[idx]]; charts.append((2 * h[u], 2 * h[v], np.array(idx), np.stack([w[:, u] + h[u], w[:, v] + h[v]], 1), dens))
        with s.at(x, y, z if mid else z + (h[2] if not (rx or ry) else h[2]), rz, rx, ry):
            s.emit(P, Nn, tri, s.tone(col, j), m, charts=charts, em=em)

    def lathe(s, prof, seg, col, m=MATTE, x=0, y=0, z=0, em=0, cols=None, a0=0.0, a1=TAU, flat=False, j=.03, vscale=None, dens=1.0):
        """Turn a profile of (radius, height) from the top down to the foot. Long pieces keep their own direction."""
        p = np.array(prof, float); d = np.diff(p, axis=0); ln = np.maximum(np.linalg.norm(d, axis=1), 1e-9)
        sn = np.stack([-d[:, 1], d[:, 0]], 1) / ln[:, None]          # outwards when going down
        n = np.zeros_like(p); w = ln ** 2
        n[:-1] += sn * w[:, None]; n[1:] += sn * w[:, None]; n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
        k = len(p); t = np.linspace(a0, a1, seg + 1); c, q = np.cos(t), np.sin(t)
        P = np.stack([np.outer(p[:, 0], c), np.outer(p[:, 0], q), np.repeat(p[:, 1:2], seg + 1, 1)], 2).reshape(-1, 3)
        Nn = np.stack([np.outer(n[:, 0], c), np.outer(n[:, 0], q), np.repeat(n[:, 1:2], seg + 1, 1)], 2).reshape(-1, 3)
        i, jx = np.meshgrid(np.arange(k - 1), np.arange(seg), indexing='ij'); A = (i * (seg + 1) + jx).ravel(); B = A + seg + 1
        tri = np.concatenate([np.stack([A, B, B + 1], 1), np.stack([A, B + 1, A + 1], 1)])
        area = np.linalg.norm(np.cross(P[tri[:, 1]] - P[tri[:, 0]], P[tri[:, 2]] - P[tri[:, 0]]), axis=1); tri = tri[area > 1e-9]
        cum = np.concatenate([[0], np.cumsum(ln)]); R = float(np.average((p[:-1, 0] + p[1:, 0]) / 2, weights=ln)); W = R * (a1 - a0)
        U = np.tile(np.linspace(0, 1, seg + 1), k); V = np.repeat(cum / cum[-1], seg + 1)
        C = s.tone(col, j) if cols is None else np.repeat(np.array([s.tone(q2, j * .5) for q2 in cols]), seg + 1, 0)
        with s.at(x, y, z):
            s.emit(P, Nn, tri, C, m, uv=np.stack([U, V], 1), charts=[(W, cum[-1], np.arange(len(P)), np.stack([U * W, V * cum[-1]], 1), dens)], em=em)

    def cyl(s, x, y, z, r, h, col, seg=16, b=.01, m=MATTE, r1=None, em=0, bottom=False, j=.03):
        r1 = r if r1 is None else r1; b = min(b, .4 * min(r1 if r1 > .001 else r, h))
        p = [(0, h), (max(r1 - b, 0), h), (r1, h - b), (r, b if bottom else 0)] + ([(r - b, 0), (0, 0)] if bottom else [])
        s.lathe(p, seg, col, m, x, y, z, em=em, j=j)

    def ball(s, x, y, z, r, col, seg=10, m=MATTE, em=0, k=(1, 1, 1), j=.03):
        n = max(3, seg // 2)
        with s.at(x, y, z, k=tuple(k)):
            s.lathe([(r * math.sin(math.pi * i / n), r * math.cos(math.pi * i / n)) for i in range(n + 1)], seg, col, m, em=em, j=j)

    def prism(s, poly, z0, z1, col, b=.01, m=MATTE, em=0, top=None, sides=True, dens=1.0, j=.03):
        """Raise a flat outline (counter-clockwise) from z0 to z1, its upper edge a little rounded."""
        q = np.array(poly, float); n = len(q); nx = np.roll(q, -1, 0); e = nx - q; L = np.linalg.norm(e, axis=1); e /= L[:, None]
        if np.sum(q[:, 0] * nx[:, 1] - nx[:, 0] * q[:, 1]) < 0:
            return s.prism(poly[::-1], z0, z1, col, b, m, em, top, sides, dens, j)
        out = np.stack([e[:, 1], -e[:, 0]], 1); pr = np.roll(out, 1, 0); mt = out + pr; mt /= np.maximum((mt * mt).sum(1, keepdims=True), .35) / 2
        ins = q - mt * b; col = s.tone(col, j); P, Nn, tri, charts, C = [], [], [], [], []
        P += [(*p, z1) for p in ins]; Nn += [(0, 0, 1)] * n; C += [col if top is None else rgb(top)] * n
        tri += [t if np.cross(ins[t[1]] - ins[t[0]], ins[t[2]] - ins[t[0]]) > 0 else (t[0], t[2], t[1]) for t in tessellate_polygon([[Vector((*p, 0)) for p in ins]])]
        mn = q.min(0); sz = np.ptp(q, 0); charts.append((sz[0], sz[1], list(range(n)), [tuple(p - mn) for p in ins], dens))
        si, su, run = [], [], 0.0
        for i in range(n):
            k = (i + 1) % n; o = (*out[i], 0); a = len(P)
            P += [(*q[i], z0), (*q[k], z0), (*q[k], z1 - b), (*q[i], z1 - b), (*ins[k], z1), (*ins[i], z1)]
            Nn += [o, o, o, o, (0, 0, 1), (0, 0, 1)]; C += [col] * 6
            if sides:
                tri += [(a, a + 1, a + 2), (a, a + 2, a + 3)]
            tri += [(a + 3, a + 2, a + 4), (a + 3, a + 4, a + 5)]
            h = z1 - b - z0; si += list(range(a, a + 6)); su += [(run, 0), (run + L[i], 0), (run + L[i], h), (run, h), (run + L[i], h), (run, h)]; run += L[i]
        charts.append((run, max(z1 - b - z0, .004), si, su, dens))
        s.emit(P, Nn, tri, np.array(C), m, charts=charts, em=em)

    def tube(s, pts, r, col, seg=6, m=MATTE, em=0, cap=True, r1=None, j=.03):
        p = np.array(pts, float); n = len(p); t = np.gradient(p, axis=0); t /= np.maximum(np.linalg.norm(t, axis=1, keepdims=True), 1e-9)
        up = np.array([0, 0, 1.0]) if abs(t[0][2]) < .9 else np.array([1.0, 0, 0]); u = np.cross(up, t[0]); u /= np.linalg.norm(u); P, Nn, C = [], [], s.tone(col, j)
        a = np.linspace(0, TAU, seg, endpoint=False)
        for i in range(n):
            u = u - t[i] * (u @ t[i]); u /= max(np.linalg.norm(u), 1e-9); v = np.cross(t[i], u); d = np.outer(np.cos(a), u) + np.outer(np.sin(a), v)
            rr = r if r1 is None else r + (r1 - r) * i / (n - 1); P.append(p[i] + d * rr); Nn.append(d)
        P, Nn = np.concatenate(P), np.concatenate(Nn); tri = []
        for i in range(n - 1):
            for k in range(seg):
                A, B = i * seg + k, i * seg + (k + 1) % seg; tri += [(A, B, B + seg), (A, B + seg, A + seg)]
        if cap:
            for e, sg in ((0, -1), (n - 1, 1)):
                c0 = len(P); P = np.concatenate([P, P[e * seg:e * seg + seg]]); Nn = np.concatenate([Nn, np.tile(t[e] * sg, (seg, 1))])
                for k in range(1, seg - 1):
                    tri.append((c0, c0 + k, c0 + k + 1) if sg > 0 else (c0, c0 + k + 1, c0 + k))
        s.emit(P, Nn, tri, C, m, em=em)

    def sheet(s, pts, col, m=CARD, nx=1, ny=1, uv=(0, 0, 1, 1), both=False, em=0, bend=None, dens=None, j=.03):
        """A flat piece from four corners: left front, right front, right back, left back (seen from its face)."""
        a, b, c, d = (np.array(p, float) for p in pts); u, v = np.meshgrid(np.linspace(0, 1, nx + 1), np.linspace(0, 1, ny + 1)); u, v = u.ravel()[:, None], v.ravel()[:, None]
        P = (a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + c * u) * v
        n0 = np.cross(b - a, d - a); n0 /= np.linalg.norm(n0)
        if bend is not None:
            P = P + np.outer(np.array([bend(float(q), float(w)) for q, w in zip(u, v)]), n0)
        i, k = np.meshgrid(np.arange(ny), np.arange(nx), indexing='ij'); A = (i * (nx + 1) + k).ravel(); B = A + nx + 1
        tri = np.concatenate([np.stack([A, A + 1, B + 1], 1), np.stack([A, B + 1, B], 1)]); Nn = np.zeros_like(P)
        fn = np.cross(P[tri[:, 1]] - P[tri[:, 0]], P[tri[:, 2]] - P[tri[:, 0]])
        for q in range(3):
            np.add.at(Nn, tri[:, q], fn)
        Nn /= np.maximum(np.linalg.norm(Nn, axis=1, keepdims=True), 1e-12)
        T = np.concatenate([uv[0] + (uv[2] - uv[0]) * u, uv[1] + (uv[3] - uv[1]) * v], 1); C = s.tone(col, j) if isinstance(col, str) or np.ndim(col) == 1 else col
        W, H = np.linalg.norm(b - a), np.linalg.norm(d - a); ch = [(W, H, np.arange(len(P)), np.concatenate([u * W, v * H], 1), dens)] if dens else None
        s.emit(P, Nn, tri, C, m, uv=T, charts=ch, em=em)
        if both:
            s.emit(P, -Nn, tri[:, ::-1], C, m, uv=T, em=em)

    def blob(s, x, y, z, r, col, sub=2, rough=.18, f=2.2, m=LEAF, k=(1, 1, 1), facet=False, col2=None, seed=None, cut=None):
        """A lump: sponge for trees, or a stone when it is faceted."""
        V, T = ico(sub); sd = s.R.random() * 90 if seed is None else seed; d = np.array([noise.noise(Vector(v * f) + Vector((sd, sd * 1.7, -sd))) for v in V]); P = V * (1 + rough * d[:, None] * 1.7)
        if cut is not None:
            P[:, 2] = np.maximum(P[:, 2], cut)
        P = P * r * np.array(k); base = s.tone(col); C = np.tile(base, (len(P), 1))
        if col2 is not None:
            w = np.clip(.5 + d * 1.1 + V[:, 2] * .35, 0, 1)[:, None]; C = base * (1 - w) + s.tone(col2) * w
        if facet:
            P2 = P[T].reshape(-1, 3); fn = np.cross(P2[1::3] - P2[0::3], P2[2::3] - P2[0::3]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
            Ct = C[T].mean(1); Ct = Ct * np.random.default_rng(int(sd * 100)).uniform(.9, 1.1, (len(Ct), 1)); P, Nn, C, T = P2, np.repeat(fn, 3, 0), np.repeat(np.clip(Ct, 0, 1), 3, 0), np.arange(len(P2)).reshape(-1, 3)
        else:
            Nn = np.zeros_like(P); fn = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
            for q in range(3):
                np.add.at(Nn, T[:, q], fn)
            Nn /= np.maximum(np.linalg.norm(Nn, axis=1, keepdims=True), 1e-12)
        with s.at(x, y, z):
            s.emit(P, Nn, T, C, m)

    def voxels(s, grid, size, x=0, y=0, z=0, m=GLOSS, em=None, front=False):
        """grid: {(i, j, k): colour}. Only faces that can be seen are kept."""
        P, Nn, T, C, E = [], [], [], [], []
        dirs = [((1, 0, 0), [(1, 0, 0), (1, 1, 0), (1, 1, 1), (1, 0, 1)]), ((-1, 0, 0), [(0, 1, 0), (0, 0, 0), (0, 0, 1), (0, 1, 1)]), ((0, 1, 0), [(1, 1, 0), (0, 1, 0), (0, 1, 1), (1, 1, 1)]),
                ((0, -1, 0), [(0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1)]), ((0, 0, 1), [(0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1)]), ((0, 0, -1), [(0, 1, 0), (1, 1, 0), (1, 0, 0), (0, 0, 0)])]
        g = .035
        for (i, j, k), c in grid.items():
            col = rgb(c) * s.R.uniform(.95, 1.05); e = em(i, j, k, c) if em else 0
            for d, q in dirs:
                nb = (i + d[0], j + d[1], k + d[2])
                if nb in grid or (d[2] == -1 and k == 0) or (front and d[1] != -1):
                    continue
                a = len(P); mid = np.array([i + .5, j + .5, k + .5])
                for v in q:                                  # each cube a hair smaller than its cell, so the joints show
                    w = np.array([i + v[0], j + v[1], k + v[2]], float); o = w - mid; o = o * (1 - g * (np.array(d) == 0)); P.append((mid + o) * size); Nn.append(d); C.append(col); E.append(e)
                T += [(a, a + 1, a + 2), (a, a + 2, a + 3)]
        nf = len(P)                                          # what one sees in the joints: a dark skin just below the cubes
        for d, q in dirs:
            ax = int(np.argmax(np.abs(d))); ua, va = [a for a in range(3) if a != ax]; lay = {}
            for c in grid:
                nb = (c[0] + d[0], c[1] + d[1], c[2] + d[2])
                if nb in grid or (d[2] == -1 and c[2] == 0) or (front and d[1] != -1):
                    continue
                lay.setdefault(c[ax], set()).add((c[ua], c[va]))
            for w_, cells in lay.items():
                while cells:
                    a0, b0 = min(cells); a1 = a0
                    while (a1 + 1, b0) in cells:
                        a1 += 1
                    b1 = b0
                    while all((a, b1 + 1) in cells for a in range(a0, a1 + 1)):
                        b1 += 1
                    cells -= {(a, b) for a in range(a0, a1 + 1) for b in range(b0, b1 + 1)}
                    a = len(P); base = np.mean([rgb(grid[tuple({ax: w_, ua: aa, va: bb}[k] for k in range(3))]) for aa, bb in ((a0, b0), (a1, b1))], 0) * .34
                    for v in q:
                        p = [0, 0, 0]; p[ax] = w_ + v[ax] - d[ax] * .05; p[ua] = a0 if v[ua] == 0 else a1 + 1; p[va] = b0 if v[va] == 0 else b1 + 1; P.append(np.array(p, float) * size); Nn.append(d); C.append(base); E.append(0)
                    T += [(a, a + 1, a + 2), (a, a + 2, a + 3)]
        with s.at(x, y, z):
            s.emit(P, Nn, T, np.clip(np.array(C), 0, 1), m, em=np.array(E))

    # ------------------------------------------------ hand over
    def arrays(s, big):
        it = [i for i in s.items if i['big'] == big]; off = np.cumsum([0] + [len(i['pos']) for i in it]); names = sorted({i['group'] for i in s.items})
        cat = lambda k: np.concatenate([i[k] for i in it])
        return dict(foot=cat('foot'), pos=cat('pos'), nor=cat('nor'), col=cat('col'), mat=cat('mat'), ax=cat('ax'), uv=cat('uv'), em=cat('em'), tri=np.concatenate([i['tri'] + o for i, o in zip(it, off)]),
                    grp=np.concatenate([np.full(len(i['pos']), names.index(i['group'])) for i in it]), names=names, charts=[(w, h, np.asarray(ix) + o, q, d) for i, o in zip(it, off) if i['charts'] for w, h, ix, q, d in i['charts']])


_ico = {}


def ico(n):
    if n in _ico:
        return _ico[n]
    t = (1 + 5 ** .5) / 2; V = [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t), (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]
    T = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
    V = [np.array(v) / np.linalg.norm(v) for v in V]
    for _ in range(n - 1):
        mid, T2 = {}, []

        def half(a, b):
            k = (min(a, b), max(a, b))
            if k not in mid:
                v = V[a] + V[b]; V.append(v / np.linalg.norm(v)); mid[k] = len(V) - 1
            return mid[k]
        for a, b, c in T:
            d, e, f = half(a, b), half(b, c), half(c, a); T2 += [(a, d, f), (b, e, d), (c, f, e), (d, e, f)]
        T = T2
    _ico[n] = (np.array(V), np.array(T)); return _ico[n]


def pack(charts, size, pad=2):
    """Lay the patches out on a square sheet, tallest first, as large as they will go. Returns uv origins and scale."""
    wh = np.array([(c[0] * c[4], c[1] * c[4]) for c in charts]); flip = wh[:, 1] > wh[:, 0]
    w = np.where(flip, wh[:, 1], wh[:, 0]); h = np.where(flip, wh[:, 0], wh[:, 1]); order = np.argsort(-h, kind='stable')

    def attempt(k):
        W, H = np.ceil(w * k).astype(int) + 1 + pad * 2, np.ceil(h * k).astype(int) + 1 + pad * 2
        if W.max() > size:
            return None
        sky, at = [(0, 0, size)], np.zeros((len(w), 2), int)              # x, y, width
        for i in order:
            best = None
            for a in range(len(sky)):
                x = sky[a][0]
                if x + W[i] > size:
                    break
                y, r, b = 0, W[i], a
                while r > 0:
                    y = max(y, sky[b][1]); r -= sky[b][2]; b += 1
                if y + H[i] <= size and (best is None or y + H[i] < best[0]):
                    best = (y + H[i], x, y)
            if best is None:
                return None
            _, x, y = best; at[i] = (x, y); new, e = [], x + W[i]
            for sx, sy, sw in sky:
                if sx + sw <= x or sx >= e:
                    new.append((sx, sy, sw)); continue
                if sx < x:
                    new.append((sx, sy, x - sx))
                if sx + sw > e:
                    new.append((e, sy, sx + sw - e))
            new.append((x, y + H[i], W[i])); new.sort(); sky = [new[0]]
            for q in new[1:]:
                if q[1] == sky[-1][1]:
                    sky[-1] = (sky[-1][0], q[1], sky[-1][2] + q[2])
                else:
                    sky.append(q)
        return at
    lo, hi, res = 4.0, 400.0, None
    for _ in range(14):
        k = (lo + hi) / 2; a = attempt(k)
        if a is None:
            hi = k
        else:
            lo, res = k, (a, k)
    return res[0], res[1], flip
