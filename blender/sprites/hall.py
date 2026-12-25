"""Wystrój pasażu w centrum handlowym: fontanna, drzewa w donicach, ławki, kawiarnia i punkt informacji."""
import math

from kit import mat

ITEMS = {}


def item(w, d):
    def deco(fn):
        ITEMS[fn.__name__] = (w, d, fn)
        return fn
    return deco


def flat(c, rough=0.6, metal=0.0):
    return mat("flat", c, rough, metal)


def leaf(g, x, y, z, q, m, n=6):
    """Kępka liści: mała kula z kilku ścianek."""
    for a in range(3):
        t0, t1 = math.pi * a / 3, math.pi * (a + 1) / 3
        for k in range(n):
            p0, p1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
            p = lambda t, f: (x + q * math.sin(t) * math.cos(f), y + q * math.sin(t) * math.sin(f), z + q * math.cos(t))
            g.quad([p(t1, p0), p(t1, p1), p(t0, p1), p(t0, p0)], m)


GREENS = ("#4f7f35", "#5c9040", "#6ba14a", "#467431")


def bed(g, x0, y0, x1, y1, h, n, flowers=True):
    """Donica z drewnianym siedziskiem dookoła i niską zielenią."""
    r = g.r
    g.box(x0, y0, 0, x1, y1, h, flat("#e4e0d6", 0.4), flat("#4a3526", 0.95))
    for a in range(n):
        x, y = r.uniform(x0 + 0.15, x1 - 0.15), r.uniform(y0 + 0.15, y1 - 0.15)
        leaf(g, x, y, h + r.uniform(0.05, 0.22), r.uniform(0.06, 0.12), flat(r.choice(GREENS), 0.9))
        if flowers and a % 4 == 0:
            leaf(g, x, y, h + r.uniform(0.28, 0.4), 0.06, flat(r.choice(["#f2ecf4", "#e8b23a", "#d8463a", "#b05aa8"]), 0.7), 5)


def slats(g, x0, y0, x1, y1, z, n=4):
    """Siedzisko z listew wzdłuż osi x albo y."""
    w = mat("wood", "#b98a56")
    along = x1 - x0 > y1 - y0
    for k in range(n):
        if along:
            t = (y1 - y0) / n
            g.box(x0, y0 + k * t + 0.01, z, x1, y0 + (k + 1) * t - 0.01, z + 0.05, w)
        else:
            t = (x1 - x0) / n
            g.box(x0 + k * t + 0.01, y0, z, x0 + (k + 1) * t - 0.01, y1, z + 0.05, w)


@item(5, 5)
def mall_fountain(g):
    """Fontanna w okrągłej misie, z ławką dookoła."""
    stone, water, foam = flat("#e8e3d8", 0.35), mat("water", "#5fb0c4"), flat("#eaf7fa", 0.25)
    g.cyl(2.5, 2.5, 0, 0.42, 2.35, stone, n=48)
    g.cyl(2.5, 2.5, 0.42, 0.48, 2.42, mat("wood", "#b98a56"), n=48)
    g.cyl(2.5, 2.5, 0.42, 0.5, 1.95, stone, n=48)
    g.cyl(2.5, 2.5, 0.42, 0.52, 1.82, water, n=48)
    for r, z in ((0.95, 1.05), (0.55, 1.65)):
        g.cyl(2.5, 2.5, z - 0.1, z, r * 0.55, stone, r, 36)
        g.cyl(2.5, 2.5, z, z + 0.02, r * 0.92, water, n=36)
    g.cyl(2.5, 2.5, 0.4, 1.7, 0.13, stone, n=20)
    leaf(g, 2.5, 2.5, 1.86, 0.16, foam, 10)
    for k in range(24):  # strużki wody z misy do misy
        a = 2 * math.pi * k / 24
        for r0, z0, z1 in ((0.95, 1.05, 0.5), (0.55, 1.65, 1.07)):
            p = [(2.5 + math.cos(a) * (r0 + 0.16 * t), 2.5 + math.sin(a) * (r0 + 0.16 * t), z0 + (z1 - z0) * t * t) for t in (0, 0.4, 0.7, 1)]
            for i in range(3):
                g.beam(p[i], p[i + 1], 0.03, foam)
    for k in range(40):
        a, q = g.r.uniform(0, 6.283), g.r.uniform(1.05, 1.25)
        leaf(g, 2.5 + math.cos(a) * q, 2.5 + math.sin(a) * q, 0.53, 0.05, foam, 5)


@item(3, 3)
def mall_tree(g):
    """Drzewo w kwadratowej donicy z ławkami z czterech stron."""
    r, bark = g.r, flat("#7a6048", 0.95)
    bed(g, 0.55, 0.55, 2.45, 2.45, 0.48, 170)
    for x0, y0, x1, y1 in ((0.15, 0.1, 2.85, 0.52), (0.15, 2.48, 2.85, 2.9), (0.1, 0.55, 0.52, 2.45), (2.48, 0.55, 2.9, 2.45)):
        slats(g, x0, y0, x1, y1, 0.4)
        g.box(x0 + 0.08, y0 + 0.08, 0, x1 - 0.08, y1 - 0.08, 0.39, flat("#5b6468", 0.5))
    g.cyl(1.5, 1.5, 0.4, 2.3, 0.1, bark, 0.07, 12)
    for a in range(6):
        t = a * 1.047
        g.beam((1.5, 1.5, 1.9), (1.5 + math.cos(t) * 0.7, 1.5 + math.sin(t) * 0.7, 2.7), 0.06, bark)
    ms = [flat(c, 0.9) for c in GREENS]
    for _ in range(1000):
        t, u = r.uniform(0, 6.283), r.uniform(-0.7, 1)
        q = math.sqrt(1 - u * u) * r.uniform(0.7, 1.0)
        leaf(g, 1.5 + math.cos(t) * q * 1.2, 1.5 + math.sin(t) * q * 1.2, 3.15 + u * 0.95, r.uniform(0.06, 0.11), r.choice(ms), 7)


@item(4, 1)
def mall_bench(g):
    """Długa ławka z oparciem między dwiema donicami."""
    for x in (0.05, 3.25):
        bed(g, x, 0.15, x + 0.7, 0.85, 0.55, 50)
    slats(g, 0.85, 0.25, 3.15, 0.75, 0.42, 5)
    for k in range(3):
        g.box(0.85, 0.79, 0.52 + k * 0.13, 3.15, 0.83, 0.62 + k * 0.13, mat("wood", "#b98a56"))
    for x in (1.0, 2.0, 3.0):
        g.box(x - 0.04, 0.28, 0, x + 0.04, 0.72, 0.42, flat("#3a4046", 0.4, 0.5))
        g.box(x - 0.03, 0.76, 0, x + 0.03, 0.8, 0.9, flat("#3a4046", 0.4, 0.5))


def cup(g, x, y, z):
    g.cyl(x, y, z, z + 0.09, 0.03, flat("#f6f4ee", 0.3), 0.042, 12, flat("#5a3a24"))


def table(g, x, y, chairs=2, turn=0.0):
    g.cyl(x, y, 0, 0.03, 0.24, flat("#3a4046", 0.4, 0.5), n=20)
    g.cyl(x, y, 0, 0.72, 0.035, flat("#3a4046", 0.4, 0.5), n=10)
    g.cyl(x, y, 0.72, 0.76, 0.36, flat("#f1ede4", 0.3), n=28)
    cup(g, x - 0.12, y + 0.05, 0.76)
    cup(g, x + 0.13, y - 0.1, 0.76)
    for k in range(chairs):
        a = turn + 2 * math.pi * k / chairs
        cx, cy = x + math.cos(a) * 0.68, y + math.sin(a) * 0.68
        m = flat("#c9803a", 0.5)
        g.cyl(cx, cy, 0.42, 0.47, 0.21, m, n=18)
        for b in range(4):
            t = a + 0.785 + b * 1.571
            g.beam((cx + math.cos(t) * 0.16, cy + math.sin(t) * 0.16, 0), (cx + math.cos(t) * 0.13, cy + math.sin(t) * 0.13, 0.43), 0.025, flat("#3a4046", 0.4, 0.5))
        for b in range(-3, 4):
            t = a + b * 0.22
            g.beam((cx + math.cos(t) * 0.2, cy + math.sin(t) * 0.2, 0.45), (cx + math.cos(t) * 0.22, cy + math.sin(t) * 0.22, 0.86), 0.05, m)


@item(2, 2)
def mall_table(g):
    table(g, 1, 1, 2, 0.6)


@item(4, 3)
def mall_cafe(g):
    """Wyspa z kawą: lada z ciastkami dookoła i daszek w pasy."""
    wood, top, dark = mat("wood", "#8a5c38"), flat("#f1ede4", 0.25), flat("#2c3136", 0.4)
    for x0, y0, x1, y1 in ((0.3, 0.3, 3.7, 0.85), (0.3, 0.85, 0.85, 2.7), (3.15, 0.85, 3.7, 2.7)):
        g.box(x0, y0, 0, x1, y1, 1.0, wood)
        g.box(x0 - 0.05, y0 - 0.05, 1.0, x1 + 0.05, y1 + 0.05, 1.06, top)
        g.box(x0 - 0.01, y0 - 0.01, 0.02, x1 + 0.01, y1 + 0.01, 0.12, dark)
    # gablota z ciastkami i ekspres
    g.box(0.5, 0.36, 1.06, 2.0, 0.8, 1.1, dark)
    for k in range(9):
        c = ["#c98a4a", "#e8c07a", "#7a4526", "#e8a0b0"][k % 4]
        g.cyl(0.62 + k * 0.155, 0.5, 1.1, 1.18, 0.06, flat(c, 0.7), 0.05, 10)
        g.cyl(0.62 + k * 0.155, 0.68, 1.1, 1.17, 0.055, flat(["#e8a0b0", "#c98a4a", "#f2e2c0", "#7a4526"][k % 4], 0.7), 0.05, 10)
    for x in (0.5, 1.0, 1.5, 1.98):
        g.box(x, 0.36, 1.1, x + 0.02, 0.8, 1.38, flat("#c9d6da", 0.2))
    g.box(0.5, 0.36, 1.38, 2.0, 0.8, 1.4, flat("#dfe9ec", 0.15))
    g.box(2.4, 0.4, 1.06, 3.1, 0.78, 1.5, flat("#b8c0c4", 0.25, 0.8))
    g.box(2.45, 0.38, 1.4, 3.05, 0.4, 1.48, flat("#c0392b", 0.4))
    for x in (2.55, 2.75, 2.95):
        cup(g, x, 0.5, 1.5)
    # daszek
    for x in (0.4, 3.6):
        for y in (0.4, 2.6):
            g.beam((x, y, 1.0), (x, y, 2.55), 0.06, dark)
    n = 12
    for k in range(n):
        a, b = 0.1 + 3.8 * k / n, 0.1 + 3.8 * (k + 1) / n
        m = flat("#b5452f" if k % 2 else "#f4eee0", 0.7)
        g.box(a, 0.1, 2.55, b, 2.9, 2.62, m)
        g.box(a, 0.06, 2.3, b, 0.1, 2.62, m)
    for k in range(9):
        a, b = 0.1 + 2.8 * k / 9, 0.1 + 2.8 * (k + 1) / 9
        for x in (0.06, 3.9):
            g.box(x, a, 2.3, x + 0.04, b, 2.62, flat("#b5452f" if k % 2 else "#f4eee0", 0.7))
    g.box(1.1, 0.0, 2.62, 2.9, 0.08, 3.05, dark)
    g.box(1.2, -0.02, 2.7, 2.8, 0.0, 2.97, flat("#f4eee0", 0.5))


@item(2, 2)
def mall_info(g):
    """Punkt informacji: okrągła lada i słup z planem pasażu."""
    g.cyl(1, 1, 0, 1.0, 0.85, flat("#1f6f78", 0.4), n=36)
    g.cyl(1, 1, 1.0, 1.06, 0.92, flat("#f1ede4", 0.25), n=36)
    g.cyl(1, 1, 1.06, 2.5, 0.1, flat("#e8e3d8", 0.4), n=16)
    g.box(0.45, 0.86, 1.6, 1.55, 0.94, 2.5, flat("#2c3136", 0.4))
    g.box(0.5, 0.84, 1.65, 1.5, 0.86, 2.45, flat("#f4eee0", 0.5))
    for k, c in enumerate(("#c8452f", "#2c6da3", "#e0a32e", "#3d8a5f", "#7b4aa0")):
        g.box(0.56 + k * 0.18, 0.83, 1.75 + (k % 2) * 0.32, 0.7 + k * 0.18, 0.84, 2.0 + (k % 2) * 0.32, flat(c, 0.5))
    g.box(1.35, 0.4, 1.06, 1.62, 0.44, 1.32, flat("#23282c", 0.3))
