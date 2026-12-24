"""Obrazki towarów do okien gry: każdy towar to mała scenka z charakterystycznym opakowaniem albo surowcem."""
import math

from kit import mat

KEY = "#e000e0"
GOODS = {}


def flat(c, rough=0.6, metal=0.0):
    return mat("flat", c, rough, metal)


def good(fn):
    GOODS[fn.__name__] = fn
    return fn


def ball(g, x, y, z, q, m, n=16, sy=1.0, sz=1.0):
    p = lambda t, f: (x + q * math.sin(t) * math.cos(f), y + q * sy * math.sin(t) * math.sin(f), z + q * sz * math.cos(t))
    for a in range(9):
        t0, t1 = math.pi * a / 9, math.pi * (a + 1) / 9
        for k in range(n):
            f0, f1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
            g.quad([p(t1, f0), p(t1, f1), p(t0, f1), p(t0, f0)], m)


def rock(g, x, y, z, q, m):
    """Nieregularna bryła o kilku ściankach."""
    r = g.r
    ring = lambda h, s: [(x + math.cos(a * 1.047 + 0.3) * q * s * r.uniform(0.8, 1.15), y + math.sin(a * 1.047 + 0.3) * q * s * r.uniform(0.8, 1.15), z + h * q * r.uniform(0.85, 1.1)) for a in range(6)]
    a, b, c = ring(0.02, 0.8), ring(0.6, 1.0), ring(1.15, 0.5)
    for lo, hi in ((a, b), (b, c)):
        for k in range(6):
            j = (k + 1) % 6
            g.quad([lo[k], lo[j], hi[j], hi[k]], m)
    top = (x, y, z + 1.2 * q)
    for k in range(6):
        g.quad([c[k], c[(k + 1) % 6], top, top], m)


def pile(g, colors, n, q, rad=0.5, high=0.45, make=rock):
    """Kopczyk: kamienie układane od brzegu do szczytu."""
    r = g.r
    for i in range(n):
        d = rad * math.sqrt(1 - i / n)
        a = i * 2.4
        z = high * (1 - d / rad) ** 0.9
        make(g, d * math.cos(a), d * math.sin(a), max(0, z - q * 0.2), q * r.uniform(0.75, 1.2), r.choice(colors))


def sheaf(g, stem, ear, thick, awn):
    """Snopek zboża przewiązany w połowie."""
    r = g.r
    for i in range(150):
        a, d = r.uniform(0, 6.283), math.sqrt(r.random())
        x, y = math.cos(a) * d, math.sin(a) * d
        z = r.uniform(0.98, 1.15) - d * 0.12
        waist = (x * 0.1, y * 0.1, 0.45)
        tip = (x * 0.32, y * 0.32, z)
        m = r.choice(stem)
        g.beam((x * 0.24, y * 0.24, 0), waist, 0.012, m)
        g.beam(waist, tip, 0.012, m)
        end = (x * 0.4, y * 0.4, z + awn)
        g.beam(tip, end, thick, r.choice(ear))
        if thick < 0.035:
            for s in (-1, 1):
                g.beam(end, (end[0] + s * 0.02 + x * 0.03, end[1] + y * 0.03, end[2] + 0.12), 0.004, r.choice(ear))
    g.cyl(0, 0, 0.41, 0.49, 0.125, flat("#a8763a", 0.9))


@good
def grain(g):
    sheaf(g, [flat(c, 0.9) for c in ("#d8ac45", "#e3bd5c", "#c99a38")], [flat(c, 0.8) for c in ("#e8b63c", "#d99f2c", "#f0c658")], 0.045, 0.17)
    r = g.r
    for _ in range(120):
        a, d = r.uniform(0, 6.283), r.uniform(0.25, 0.5)
        ball(g, d * math.cos(a), d * math.sin(a), 0.012, 0.017, flat("#d99f2c", 0.7), 6, 0.7, 0.7)


@good
def rye(g):
    sheaf(g, [flat(c, 0.9) for c in ("#a7a765", "#b9b57a", "#98985a")], [flat(c, 0.8) for c in ("#b0ab6a", "#9d9a58", "#c4bd80")], 0.03, 0.2)


@good
def potato(g):
    m = [flat(c, 0.85) for c in ("#b98d50", "#c79c60", "#a87c44", "#b58450")]
    r = g.r
    pile(g, m, 48, 0.1, 0.46, 0.38, lambda g, x, y, z, q, c: ball(g, x, y, z + q * 0.7, q, c, 12, r.uniform(0.65, 1), 0.75))


def crate(g, x0=-0.42, y0=-0.3, x1=0.42, y1=0.3, h=0.3):
    w = mat("wood", "#b98a56")
    for k in range(3):
        z = 0.03 + k * h / 3
        g.box(x0, y0, z, x1, y0 + 0.025, z + h / 3 - 0.02, w)
        g.box(x0, y1 - 0.025, z, x1, y1, z + h / 3 - 0.02, w)
        g.box(x0, y0, z, x0 + 0.025, y1, z + h / 3 - 0.02, w)
        g.box(x1 - 0.025, y0, z, x1, y1, z + h / 3 - 0.02, w)
    for x in (x0 - 0.004, x1 - 0.046):
        for y in (y0 - 0.004, y1 - 0.046):
            g.box(x, y, 0, x + 0.05, y + 0.05, h + 0.02, w)
    g.box(x0 + 0.02, y0 + 0.02, 0.02, x1 - 0.02, y1 - 0.02, h * 0.55, mat("wood", "#7c5836"))


def heads(g, x0, y0, x1, y1, z, spec):
    r = g.r
    for color, q, n in spec:
        for _ in range(n):
            ball(g, r.uniform(x0 + q, x1 - q), r.uniform(y0 + q, y1 - q), z + r.uniform(0, 0.09), q, flat(color, 0.55), 12)


@good
def veg(g):
    crate(g)
    heads(g, -0.4, -0.28, 0.0, 0.28, 0.27, [("#8fbf5a", 0.13, 3), ("#6fa544", 0.12, 2)])
    heads(g, 0.02, -0.28, 0.4, 0.02, 0.27, [("#cf3a2c", 0.07, 11)])
    for k in range(7):
        x = 0.06 + k * 0.05
        g.model("carrot", x, 0.22, 90 + g.r.uniform(-15, 15), 1.3, 0.3)
        g.cyl(x, 0.12, 0.28, 0.36 + g.r.uniform(0, 0.05), 0.03, flat("#e0762a"), r1=0.045, n=10)


@good
def rawmilk(g):
    g.model("milk-churn", -0.24, 0.1, 0, 1.25)
    g.model("milk-churn", 0.28, 0.12, 40, 1.25)
    g.model("milk-churn", 0.05, -0.36, 80, 1.0)


@good
def milk(g):
    white = flat("#f7f7f3", 0.4)
    for x, y, c in ((-0.2, 0.12, "#2f6fb8"), (0.14, 0.14, "#3f9a5a"), (-0.02, -0.18, "#2f6fb8")):
        q, z = 0.13, 0.62
        g.box(x - q, y - q, 0, x + q, y + q, z, white)
        g.box(x - q - 0.003, y - q - 0.003, 0.12, x + q + 0.003, y + q + 0.003, 0.34, flat(c, 0.4))
        g.box(x - 0.07, y - q - 0.006, 0.4, x + 0.07, y - q, 0.54, flat(c, 0.4))
        a = [(x - q, y - q, z), (x + q, y - q, z), (x + q, y, z + 0.16), (x - q, y, z + 0.16)]
        b = [(x + q, y + q, z), (x - q, y + q, z), (x - q, y, z + 0.16), (x + q, y, z + 0.16)]
        g.quad(a, flat(c, 0.4))
        g.quad(b, flat(c, 0.4))
        for s in (-1, 1):
            t = [(x + s * q, y + s * q, z), (x + s * q, y, z + 0.16), (x + s * q, y - s * q, z)]
            g.quad([t[2], t[0], t[1], t[1]], white)
        g.box(x - q, y - 0.012, z + 0.15, x + q, y + 0.012, z + 0.24, white)
        g.cyl(x + 0.05, y - 0.07, z + 0.06, z + 0.14, 0.035, flat("#d8463a", 0.4), n=14)


@good
def spuds(g):
    r = g.r
    for x, y, h in ((-0.22, 0.08, 0.66), (0.26, 0.02, 0.58)):
        m = flat("#c9a56c", 0.95)
        ring = [(0.19, 0), (0.235, 0.12), (0.24, 0.32), (0.21, h - 0.1), (0.2, h)]
        for (q0, z0), (q1, z1) in zip(ring, ring[1:]):
            g.cyl(x, y, z0, z1, q0, m, r1=q1, n=20)
        g.cyl(x, y, h - 0.03, h + 0.02, 0.215, flat("#b08a50", 0.95), n=20)
        for _ in range(16):
            a, d = r.uniform(0, 6.283), r.uniform(0, 0.14)
            ball(g, x + d * math.cos(a), y + d * math.sin(a), h + 0.05 - d * 0.2, r.uniform(0.05, 0.07), flat(r.choice(["#b98d50", "#c79c60", "#a87c44"]), 0.85), 10, 0.8, 0.8)
        g.box(x - 0.11, y - 0.25, 0.2, x + 0.11, y - 0.225, 0.4, flat("#f4efe2", 0.8))
        g.box(x - 0.08, y - 0.255, 0.27, x + 0.08, y - 0.245, 0.33, flat("#7c5836", 0.8))
    for x, y in ((0.0, -0.3), (0.12, -0.36), (-0.14, -0.34)):
        ball(g, x, y, 0.055, 0.075, flat("#b98d50", 0.85), 14, 0.75, 0.75)


@good
def greens(g):
    for x, y, c, q, n in ((-0.24, 0.02, "#d8402f", 0.06, 8), (0.24, 0.02, "#86b956", 0.1, 3)):
        g.box(x - 0.2, y - 0.26, 0, x + 0.2, y + 0.26, 0.05, flat("#2f3a34", 0.4))
        for a in ((x - 0.2, y - 0.26, x + 0.2, y - 0.24), (x - 0.2, y + 0.24, x + 0.2, y + 0.26), (x - 0.2, y - 0.26, x - 0.18, y + 0.26), (x + 0.18, y - 0.26, x + 0.2, y + 0.26)):
            g.box(a[0], a[1], 0, a[2], a[3], 0.12, flat("#2f3a34", 0.4))
        for i in range(n):
            u, v = (i % 2, i // 2) if n > 3 else (0.5, i)
            ball(g, x - 0.09 + u * 0.18, y - 0.18 + v * (0.12 if n > 3 else 0.18), 0.05 + q, q, flat(c, 0.5), 16)
        g.box(x - 0.203, y - 0.07, 0.03, x + 0.203, y + 0.05, 0.08 + q * 2, flat("#f6f3e8", 0.5))
        g.box(x - 0.206, y - 0.045, 0.06, x + 0.206, y + 0.025, 0.083 + q * 2, flat("#3f8f4a", 0.5))


@good
def bread(g):
    g.model("bread-loaf", -0.1, 0.12, 70, 2.6)
    g.model("bread-loaf", 0.16, -0.16, 110, 2.6)
    g.model("bread-loaf", 0.02, 0.0, 95, 2.4, 0.3)
    g.box(-0.46, -0.42, -0.02, 0.5, 0.38, 0.0, mat("wood", "#a97c4c"))


@good
def wood(g):
    bark, cut = [flat(c, 0.95) for c in ("#6b4a30", "#5c3f29", "#7a573a")], flat("#d9b27a", 0.8)
    for row, n in enumerate((4, 3, 2)):
        for i in range(n):
            y, z = (i - (n - 1) / 2) * 0.25, 0.125 + row * 0.215
            m = bark[(i + row) % 3]
            pts = [(y + 0.125 * math.cos(a * math.pi / 9), z + 0.125 * math.sin(a * math.pi / 9)) for a in range(18)]
            for (y0, z0), (y1, z1) in zip(pts, pts[1:] + pts[:1]):
                g.quad([(-0.62, y0, z0), (0.62, y0, z0), (0.62, y1, z1), (-0.62, y1, z1)], m)
            for q, c in ((0.118, cut), (0.075, flat("#c4955c", 0.8)), (0.068, cut), (0.03, flat("#c4955c", 0.8))):
                e = 0.62 + (0.13 - q) * 0.03
                p = [(e, y + q * math.cos(a * math.pi / 9), z + q * math.sin(a * math.pi / 9)) for a in range(18)]
                for k in range(18):
                    g.quad([(e, y, z), p[k], p[(k + 1) % 18], (e, y, z)], c)


@good
def furniture(g):
    g.model("lounge-armchair", 0, 0, 20, 1.0)


@good
def coal(g):
    pile(g, [flat(c, 0.35) for c in ("#24262a", "#2e3136", "#1b1c1f", "#383b41")], 75, 0.1, 0.5, 0.45)


@good
def ore(g):
    pile(g, [flat(c, 0.8) for c in ("#a8583a", "#8f4730", "#bd6d48", "#7a4a3a", "#9a8478")], 70, 0.105, 0.5, 0.45)


@good
def steel(g):
    """Kręgi blachy na klinach."""
    m, dark = flat("#b9c4cc", 0.22, 0.9), flat("#77838c", 0.3, 0.9)
    for y0, x, z in ((-0.42, -0.2, 0.3), (0.06, 0.12, 0.3)):
        n = 40
        for q0, q1, mt in ((0.3, 0.3, m), (0.12, 0.12, dark)):
            for k in range(n):
                a, b = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
                g.quad([(x + q0 * math.cos(a), y0, z + q0 * math.sin(a)), (x + q0 * math.cos(b), y0, z + q0 * math.sin(b)), (x + q0 * math.cos(b), y0 + 0.36, z + q0 * math.sin(b)), (x + q0 * math.cos(a), y0 + 0.36, z + q0 * math.sin(a))][:: 1 if q0 > 0.2 else -1], mt)
        for i in range(9):
            q0, q1 = 0.12 + i * 0.02, 0.139 + i * 0.02
            mt = m if i % 2 else dark
            for k in range(n):
                a, b = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
                g.quad([(x + q0 * math.cos(a), y0, z + q0 * math.sin(a)), (x + q0 * math.cos(b), y0, z + q0 * math.sin(b)), (x + q1 * math.cos(b), y0, z + q1 * math.sin(b)), (x + q1 * math.cos(a), y0, z + q1 * math.sin(a))], mt)


@good
def tools(g):
    g.model("tool-case", 0, 0.12, 0, 1.6, 0, "#b8332a")
    m, wood = flat("#c3cacf", 0.25, 0.9), flat("#c58a3a", 0.6)
    g.beam((-0.42, -0.32, 0.03), (0.05, -0.38, 0.03), 0.045, wood)
    g.box(0.03, -0.47, 0, 0.12, -0.28, 0.08, m)
    g.beam((0.2, -0.24, 0.02), (0.48, -0.46, 0.02), 0.035, m)
    g.cyl(0.5, -0.475, 0, 0.04, 0.05, m, n=6)
    g.cyl(0.18, -0.225, 0, 0.04, 0.045, m, n=6)


def drum(g, x, y, color, z=0.0):
    m = flat(color, 0.4, 0.2)
    g.cyl(x, y, z, z + 0.62, 0.21, m, n=32)
    for h in (0, 0.2, 0.4, 0.59):
        g.cyl(x, y, z + h, z + h + 0.03, 0.222, m, n=32)
    g.cyl(x, y, z + 0.6, z + 0.605, 0.19, flat("#22252a", 0.5), n=32)
    g.cyl(x + 0.1, y - 0.05, z + 0.6, z + 0.635, 0.03, flat("#c9ced2", 0.3, 0.8), n=12)


@good
def oil(g):
    drum(g, -0.24, 0.12, "#2f4a63")
    drum(g, 0.23, 0.14, "#22282e")
    drum(g, 0.02, -0.28, "#c8862a")


@good
def plastic(g):
    """Worek granulatu i kolorowe granulki."""
    r = g.r
    crate(g, -0.4, -0.26, 0.4, 0.26, 0.26)
    colors = [flat(c, 0.3) for c in ("#e0558f", "#4aa3d8", "#f2f2ee", "#f0b63a", "#5abf8a")]
    for _ in range(420):
        x, y = r.uniform(-0.35, 0.35), r.uniform(-0.21, 0.21)
        ball(g, x, y, 0.2 + 0.16 * (1 - (x / 0.42) ** 2) * (1 - (y / 0.3) ** 2) + r.uniform(0, 0.02), 0.032, r.choice(colors), 8, 1, 0.8)
    for _ in range(26):
        ball(g, r.uniform(-0.5, 0.5), r.uniform(-0.5, -0.3), 0.025, 0.03, r.choice(colors), 8, 1, 0.8)


@good
def tv(g):
    g.model("flat-screen-television", 0, 0, 0, 1.0)
    g.box(-0.49, -0.036, 0.2, 0.49, -0.03, 0.76, flat("#2f7fc0", 0.15))
    for k, c in enumerate(("#f0b63a", "#5abf8a", "#e0558f")):
        g.box(-0.4 + k * 0.28, -0.04, 0.3 + k * 0.06, -0.18 + k * 0.28, -0.034, 0.62, flat(c, 0.3))


@good
def car(g):
    g.model("compact-hatchback", 0, 0, 0, 1.0, 0, "#c22a2a")


@good
def parcel(g):
    """Paczka w barwach firmy."""
    g.box(-0.4, -0.3, 0, 0.4, 0.3, 0.5, flat("#bd9460", 0.9))
    g.box(-0.05, -0.302, 0, 0.05, 0.302, 0.503, flat("#e6dcc4", 0.6))
    g.box(-0.36, -0.305, 0.1, -0.1, -0.3, 0.34, flat(KEY))


@good
def toys(g):
    """Miś, klocki i piłka."""
    fur, light = flat("#b07a45", 0.95), flat("#e2c193", 0.95)
    x, y = -0.16, 0.08
    ball(g, x, y, 0.24, 0.22, fur, 18, 0.9, 1.05)
    ball(g, x, y - 0.13, 0.23, 0.13, light, 16, 0.7, 1.1)
    ball(g, x, y - 0.02, 0.56, 0.17, fur, 18)
    ball(g, x, y - 0.15, 0.52, 0.075, light, 14)
    ball(g, x, y - 0.22, 0.545, 0.024, flat("#2b2320", 0.3), 10)
    for s in (-1, 1):
        ball(g, x + s * 0.13, y, 0.69, 0.065, fur, 12, 0.6)
        ball(g, x + s * 0.13, y - 0.03, 0.69, 0.04, light, 10, 0.5)
        ball(g, x + s * 0.06, y - 0.16, 0.6, 0.02, flat("#2b2320", 0.2), 8)
        ball(g, x + s * 0.22, y - 0.07, 0.32, 0.08, fur, 12, 0.9, 1.4)
        ball(g, x + s * 0.13, y - 0.24, 0.08, 0.09, fur, 12, 1.2, 0.9)
    g.box(x - 0.07, y - 0.17, 0.4, x + 0.07, y - 0.13, 0.45, flat("#c8322b", 0.5))
    for bx, by, bz, c in ((0.12, -0.2, 0, "#2f7fc0"), (0.32, -0.16, 0, "#e8b23a"), (0.22, -0.19, 0.18, "#3f9a5a")):
        g.box(bx, by, bz, bx + 0.18, by + 0.18, bz + 0.175, flat(c, 0.45))
        g.box(bx + 0.04, by - 0.004, bz + 0.04, bx + 0.14, by, bz + 0.135, flat("#f7f5ee", 0.5))
    ball(g, 0.34, 0.22, 0.15, 0.15, flat("#d8463a", 0.3), 20)
    g.cyl(0.34, 0.22, 0.125, 0.175, 0.153, flat("#f7f5ee", 0.3), n=28)


@good
def bikes(g):
    g.model("city-bicycle", 0, 0, 0, 0.62)


@good
def soap(g):
    """Płyn, proszek i papier."""
    def jug(x, y, q, h, c, cap):
        g.box(x - q, y - q * 0.6, 0, x + q, y + q * 0.6, h * 0.7, flat(c, 0.3))
        g.cyl(x, y, h * 0.7, h * 0.88, q * 0.7, flat(c, 0.3), r1=q * 0.35, n=20)
        g.cyl(x, y, h * 0.88, h, q * 0.4, flat(cap, 0.4), n=16)
        g.box(x - q * 0.8, y - q * 0.6 - 0.006, h * 0.16, x + q * 0.8, y - q * 0.6, h * 0.54, flat("#fbfaf5", 0.5))
        g.box(x - q * 0.55, y - q * 0.6 - 0.01, h * 0.26, x + q * 0.55, y - q * 0.6 - 0.004, h * 0.4, flat(cap, 0.5))
    jug(-0.3, 0.02, 0.14, 0.62, "#3f8fcf", "#e8b23a")
    jug(0.0, -0.12, 0.1, 0.46, "#5fb56a", "#f4f2ec")
    jug(0.02, 0.2, 0.13, 0.7, "#e58ab0", "#8a3f9a")
    g.box(0.2, -0.05, 0, 0.52, 0.12, 0.5, flat("#f0ede4", 0.5))
    g.box(0.197, -0.054, 0.1, 0.523, -0.05, 0.36, flat("#d8463a", 0.5))
    ball(g, 0.36, -0.045, 0.23, 0.085, flat("#fbfaf5", 0.5), 18, 0.2)
    for x, y, z in ((0.22, -0.32, 0), (0.42, -0.3, 0), (0.32, -0.31, 0.15)):
        g.cyl(x, y, z, z + 0.15, 0.095, flat("#fbfaf5", 0.9), n=22)
        g.cyl(x, y, z + 0.149, z + 0.152, 0.035, flat("#a9926c", 0.9), n=14)


@good
def agd(g):
    from shop import washer
    g.model("fridge-freezer", -0.34, 0.12, 0, 0.62)
    n = len(g.v)
    washer(g, 0, 0)
    g.v[n:] = [(0.02 + x * 0.72, -0.2 + y * 0.72, z * 0.72) for x, y, z in g.v[n:]]
    g.model("microwave-oven", 0.28, 0.08, 0, 0.75, 0.63)
