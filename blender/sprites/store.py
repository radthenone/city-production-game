"""Hala magazynowa: regały, boksy i palety w trzech stopniach zapełnienia, karmidło i poidło dla zwierząt, wózek widłowy.

Każda funkcja dostaje siatkę `g` i zapełnienie `fill`: 1 = pełno, 0.5 = połowa, 0 = pusto. Przód patrzy na -Y.
Końcówka po podkreślniku mówi, co leży w środku; gra dobiera ją do zakładu (`skin` w view/art.ts).
"""
import math

from goods import rock
from kit import mat

KEY = "#e000e0"
STORE, PLAIN = {}, {}  # z zapełnieniem i bez niego: nazwa -> (szerokość, głębokość, funkcja)


def flat(c, rough=0.6, metal=0.0):
    return mat("flat", c, rough, metal)


def stock(w, d):
    def deco(fn):
        STORE[fn.__name__] = (w, d, fn)
        return fn
    return deco


def thing(w, d):
    def deco(fn):
        PLAIN[fn.__name__] = (w, d, fn)
        return fn
    return deco


def posts(g, levels, h=2.45, w=2.0):
    """Stelaż regału paletowego: niebieskie słupy, pomarańczowe belki i odbojnice."""
    blue, orange = flat("#2b5c92", 0.45, 0.3), flat("#dd7f26", 0.45, 0.2)
    for x in (0.05, w - 0.05):
        for y in (0.1, 0.9):
            g.beam((x, y, 0), (x, y, h), 0.07, blue)
            g.box(x - 0.08, y - 0.08, 0, x + 0.08, y + 0.08, 0.015, blue)
        for k in range(3):
            z = 0.25 + k * 0.7
            g.beam((x, 0.1, z), (x, 0.9, z + 0.35), 0.026, blue)
        g.box(x - 0.07, 0.0, 0, x + 0.07, 0.05, 0.4, flat("#e8b820", 0.5))
    for z in levels:
        for y in (0.1, 0.9):
            g.box(0.05, y - 0.03, z - 0.1, w - 0.05, y + 0.03, z, orange)


def base(g, x0, y0, x1, y1, z=0.0):
    """Paleta euro."""
    w = mat("wood", "#b08c5e")
    for k in range(3):
        y = y0 + (y1 - y0 - 0.12) * k / 2
        g.box(x0, y, z, x1, y + 0.12, z + 0.09, w)
    for k in range(5):
        x = x0 + (x1 - x0 - 0.13) * k / 4
        g.box(x, y0, z + 0.09, x + 0.13, y1, z + 0.12, w)
    return z + 0.12


def cartons(g, x0, y0, x1, y1, z, h, mark=True):
    """Równo ułożone kartony, na wierzchu czasem brakuje jednego; naklejka w kolorze firmy."""
    r = g.r
    nx, ny = max(1, round((x1 - x0) / 0.3)), max(1, round((y1 - y0) / 0.4))
    a, b = (x1 - x0) / nx, (y1 - y0) / ny
    rows = max(1, round(h / 0.26))
    c = h / rows
    tone = r.choice([("#b98f5e", "#b08654"), ("#c49b6b", "#bb9160"), ("#a87e4e", "#b0875a")])
    for q in range(rows):
        for i in range(nx):
            for j in range(ny):
                if q == rows - 1 and rows > 1 and r.random() < 0.16:
                    continue
                x, y = x0 + i * a + r.uniform(0, 0.012), y0 + j * b + r.uniform(0, 0.012)
                g.box(x, y, z + q * c, x + a - 0.014, y + b - 0.014, z + (q + 1) * c - 0.006, flat(r.choice(tone), 0.9))
                g.box(x + a * 0.42, y - 0.003, z + q * c, x + a * 0.56, y + b - 0.011, z + (q + 1) * c - 0.003, flat("#dccba6", 0.5))
                if mark and (i + j + q) % 2 == 0:
                    g.box(x + a * 0.1, y - 0.006, z + (q + 0.25) * c, x + a * 0.36, y, z + (q + 0.7) * c, flat(KEY, 0.7))


def wrapped(g, x0, y0, x1, y1, z, h):
    """Paleta owinięta folią w barwach firmy."""
    g.box(x0, y0, z, x1, y1, z + h, flat("#d9e2e6", 0.18, 0.1))
    g.box(x0 - 0.004, y0 - 0.004, z + h * 0.35, x1 + 0.004, y1 + 0.004, z + h * 0.62, flat(KEY, 0.35))
    g.box(x0 + 0.15, y0 - 0.01, z + h * 0.66, x0 + 0.36, y0, z + h * 0.92, flat("#f7f5ee", 0.7))


def drum(g, x, y, z, c, h=0.62, q=0.2):
    m = flat(c, 0.4, 0.25)
    g.cyl(x, y, z, z + h, q, m, n=16, top=flat("#3a4046", 0.4, 0.4))
    for k in (0.33, 0.66):
        g.cyl(x, y, z + h * k - 0.02, z + h * k + 0.02, q + 0.012, m, n=16)
    g.cyl(x + q * 0.5, y, z + h, z + h + 0.03, 0.03, flat("#d9dee0", 0.3, 0.6), n=8)


def sack(g, x, y, z, w, d, h, c):
    """Worek: trochę wybrzuszony prostopadłościan z zaszytym końcem."""
    m, e = flat(c, 0.95), 0.05
    lo = [(x + e, y + e), (x + w - e, y + e), (x + w - e, y + d - e), (x + e, y + d - e)]
    mid = [(x, y), (x + w, y), (x + w, y + d), (x, y + d)]
    for a, b, z0, z1 in ((lo, mid, z, z + h * 0.45), (mid, lo, z + h * 0.45, z + h)):
        for k in range(4):
            j = (k + 1) % 4
            g.quad([(*a[k], z0), (*a[j], z0), (*b[j], z1), (*b[k], z1)], m)
    g.quad([(*p, z + h) for p in lo], m)


def bay(g, fill, colors, n, q):
    """Boks z murków oporowych z kopcem urobku."""
    c, r = mat("concrete", "#b3afa5", 1.0, 1.0), g.r
    g.box(0.0, 0.86, 0, 2.0, 1.0, 1.25, c)
    for x in (0.0, 1.88):
        g.box(x, 0.0, 0, x + 0.12, 0.86, 1.25, c)
        g.box(x - 0.004, -0.004, 0.9, x + 0.124, 0.1, 1.254, flat("#e8b820", 0.6))
    g.box(0.5, 0.845, 0.72, 1.5, 0.86, 1.12, flat(KEY, 0.6))
    g.box(0.62, 0.835, 0.82, 1.38, 0.845, 1.02, flat("#f7f3ea", 0.6))
    m = [flat(k, 0.75) for k in colors]
    if not fill:
        for _ in range(26):
            rock(g, r.uniform(0.2, 1.8), r.uniform(0.15, 0.75), 0, q * r.uniform(0.25, 0.5), r.choice(m))
        return
    top = 0.95 * fill + 0.1
    for _ in range(int(n * (0.5 + fill / 2))):
        x, y = r.uniform(0.16, 1.84), r.uniform(0.06, 0.82)
        z = top * (0.25 + 0.75 * y / 0.82) * (1 - 0.35 * abs(x - 1) ** 2)
        rock(g, x, y, max(0, z * r.uniform(0.75, 1) - q), q * r.uniform(0.7, 1.25), r.choice(m))
    core = flat(colors[0], 0.9)
    g.quad([(0.12, 0.08, 0.02), (1.88, 0.08, 0.02), (1.88, 0.86, top * 0.72), (0.12, 0.86, top * 0.72)], core)


# --- regały --------------------------------------------------------------------------------
@stock(2, 1)
def rack(g, fill):
    """Regał paletowy na trzy poziomy."""
    r = g.r
    levels = (0.1, 0.92, 1.72)
    posts(g, levels[1:])
    spots = [(x, z) for z in levels for x in (0.12, 1.04)]
    full = {1: (0, 1, 2, 3, 4, 5), 0.5: (0, 2, 5), 0: ()}[fill]
    for k, (x, z) in enumerate(spots):
        if not full and k not in (0, 3):
            continue
        t = base(g, x, 0.12, x + 0.84, 0.88, z if z > 0.1 else 0)
        if k not in full:
            continue
        if k in (1, 4):
            wrapped(g, x + 0.03, 0.14, x + 0.81, 0.86, t, r.uniform(0.5, 0.58))
        else:
            cartons(g, x + 0.02, 0.14, x + 0.82, 0.86, t, 0.54)


@stock(2, 1)
def rack_wood(g, fill):
    """Regał wspornikowy z deskami."""
    r = g.r
    green = flat("#33684d", 0.45, 0.3)
    for x in (0.35, 1.65):
        g.box(x - 0.06, 0.78, 0, x + 0.06, 0.94, 2.2, green)
        g.box(x - 0.06, 0.06, 0, x + 0.06, 0.94, 0.1, green)
        for z in (0.75, 1.4):
            g.box(x - 0.05, 0.08, z, x + 0.05, 0.8, z + 0.08, green)
    rows = {1: (5, 5, 5), 0.5: (4, 0, 3), 0: (0, 0, 0)}[fill]
    for z, n in zip((0.1, 0.83, 1.48), rows):
        for q in range(n):
            for j in range(4):
                m = mat("wood", r.choice(["#cfa876", "#c39a66", "#d9b688", "#b98d58"]))
                a = r.uniform(0.02, 0.1)
                g.box(a, 0.1 + j * 0.165, z + q * 0.095, 2 - r.uniform(0.02, 0.1), 0.1 + j * 0.165 + 0.15, z + q * 0.095 + 0.08, m)
        if n:
            for x in (0.7, 1.3):
                g.box(x, 0.095, z, x + 0.04, 0.752, z + n * 0.095 - 0.01, flat(KEY, 0.5))


@stock(2, 1)
def rack_steel(g, fill):
    """Kręgi blachy na kozłach i pakiet arkuszy."""
    r, dark = g.r, flat("#3a4046", 0.5, 0.4)
    for y in (0.28, 0.72):
        g.box(0.03, y - 0.05, 0, 1.97, y + 0.05, 0.1, dark)
    n = {1: 2, 0.5: 1, 0: 0}[fill]
    for k in range(2):
        x = 0.52 + k * 0.96
        for s in (-0.4, 0.4):
            g.box(x + s - 0.05, 0.18, 0.1, x + s + 0.05, 0.82, 0.24, dark)
        if k >= n:
            continue
        for q, c in ((0.46, "#b7c3cb"), (0.4, "#93a2ac"), (0.34, "#b7c3cb"), (0.28, "#8796a1")):
            coil(g, x, 0.14 + (0.46 - q) * 0.12, 0.86 - (0.46 - q) * 0.12, 0.58, q, flat(c, 0.28, 0.85))
        coil(g, x, 0.13, 0.87, 0.58, 0.17, flat("#2c3136", 0.7))
        for y in (0.3, 0.66):
            coil(g, x, y, y + 0.05, 0.58, 0.467, flat(KEY, 0.45))


def coil(g, x, y0, y1, z, q, m, n=28):
    """Walec leżący wzdłuż Y."""
    p = lambda f, y: (x + q * math.cos(f), y, z + q * math.sin(f))
    for k in range(n):
        a, b = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
        g.quad([p(a, y0), p(b, y0), p(b, y1), p(a, y1)], m)
        for y in (y0, y1):
            g.quad([(x, y, z), (x, y, z), p(b, y), p(a, y)], m)


@stock(2, 1)
def rack_drum(g, fill):
    """Beczki na regale z wanną."""
    r = g.r
    posts(g, (1.0,), 1.9)
    g.box(0.08, 0.06, 0, 1.92, 0.94, 0.12, flat("#e8b820", 0.55))
    g.box(0.05, 0.12, 0.98, 1.95, 0.88, 1.0, flat("#8f9aa2", 0.4, 0.6))
    n = {1: 8, 0.5: 4, 0: 0}[fill]
    for k in range(n):
        i, z = (k if k < 4 or fill < 1 else k - 4), (0.12 if k < 4 else 1.0)
        if fill == 0.5 and k >= 2:
            i, z = k - 1, 1.0
        drum(g, 0.32 + i * 0.45, 0.5, z, KEY if (i + (z > 0.5)) % 3 == 1 else r.choice(["#2f6f8f", "#3f7f8c", "#41617a"]))


@stock(2, 1)
def rack_coal(g, fill):
    bay(g, fill, ["#24262b", "#2f3238", "#1c1d21", "#3a3d44"], 300, 0.085)


@stock(2, 1)
def rack_ore(g, fill):
    bay(g, fill, ["#8a4a30", "#a8583a", "#74412c", "#b56b48"], 280, 0.09)


@thing(2, 1)
def rack_milk(g):
    """Schładzalnik mleka: nierdzewny zbiornik na nogach."""
    s = flat("#dbe3e7", 0.16, 0.75)
    for x in (0.3, 1.7):
        for y in (0.25, 0.75):
            g.beam((x, y, 0), (x, y, 0.4), 0.06, flat("#7d868c", 0.4, 0.6))
    n, q = 24, 0.42
    p = lambda f, x, k=1: (x, 0.5 + q * k * math.cos(f), 0.8 + q * k * math.sin(f))
    for k in range(n):
        a, b = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
        g.quad([p(a, 0.16), p(a, 1.84), p(b, 1.84), p(b, 0.16)], s)
        for x, e in ((0.16, 0.04), (1.84, 1.96)):
            g.quad([p(a, x), p(b, x), p(b, e, 0.75), p(a, e, 0.75)], s)
            g.quad([p(a, e, 0.75), p(b, e, 0.75), (e, 0.5, 0.8), (e, 0.5, 0.8)], s)
        for x in (0.5, 1.5):
            g.quad([p(a, x - 0.04, 1.015), p(a, x + 0.04, 1.015), p(b, x + 0.04, 1.015), p(b, x - 0.04, 1.015)], flat(KEY, 0.35))
    g.cyl(1.0, 0.5, 1.18, 1.34, 0.17, s, n=18, top=flat("#aab4ba", 0.25, 0.7))
    g.box(0.72, 0.02, 0.62, 1.28, 0.1, 1.02, flat("#f1f3f3", 0.4))
    g.box(0.78, 0.015, 0.82, 1.02, 0.02, 0.96, flat("#2c8a5c", 0.3))
    g.beam((1.66, 0.1, 0.45), (1.66, 0.1, 0.12), 0.05, flat("#7d868c", 0.3, 0.7))


# --- palety --------------------------------------------------------------------------------
@stock(1, 1)
def pallet(g, fill):
    t = base(g, 0.08, 0.1, 0.92, 0.9)
    if fill == 1:
        cartons(g, 0.1, 0.12, 0.9, 0.88, t, 1.0)
    elif fill:
        cartons(g, 0.1, 0.12, 0.9, 0.88, t, 0.5)


@stock(1, 1)
def pallet_sack(g, fill):
    t, r = base(g, 0.08, 0.1, 0.92, 0.9), g.r
    for q in range(int(6 * fill)):
        for k in range(3):
            c = r.choice(["#e3d3ae", "#dac79c", "#eadcbb"])
            x, y, w, d = (0.09, 0.1 + k * 0.265, 0.82, 0.27) if q % 2 else (0.09 + k * 0.275, 0.1, 0.27, 0.8)
            sack(g, x, y, t + q * 0.14, w, d, 0.155, c)
        if q % 2:
            g.box(0.3, 0.095, t + q * 0.14 + 0.04, 0.7, 0.102, t + q * 0.14 + 0.12, flat(KEY, 0.7))


@stock(1, 1)
def pallet_drum(g, fill):
    t = base(g, 0.06, 0.08, 0.94, 0.92)
    for k in range(int(4 * fill)):
        drum(g, 0.29 + (k % 2) * 0.42, 0.71 - (k // 2) * 0.42, t, KEY if k == 2 else ["#2f6f8f", "#3f7f8c", "#2f6f8f", "#41617a"][k], 0.8)


@stock(1, 1)
def pallet_plank(g, fill):
    t, r = base(g, 0.05, 0.1, 0.95, 0.9), g.r
    n = int(9 * fill)
    for q in range(n):
        for j in range(5):
            m = mat("wood", r.choice(["#cfa876", "#c39a66", "#d9b688", "#b98d58"]))
            g.box(0.02 + r.uniform(0, 0.03), 0.12 + j * 0.155, t + q * 0.1, 0.98 - r.uniform(0, 0.03), 0.12 + j * 0.155 + 0.145, t + q * 0.1 + 0.082, m)
    if n:
        for x in (0.24, 0.72):
            g.box(x, 0.114, t, x + 0.04, 0.896, t + n * 0.1 - 0.012, flat(KEY, 0.5))


@stock(1, 1)
def pallet_plate(g, fill):
    t, r = base(g, 0.05, 0.08, 0.95, 0.92), g.r
    n = int(14 * fill)
    for q in range(n):
        j = r.uniform(-0.012, 0.012)
        g.box(0.07 + j, 0.1 + j, t + q * 0.05, 0.93 + j, 0.9 + j, t + q * 0.05 + 0.04, flat("#aebac2" if q % 2 else "#8b9aa4", 0.25, 0.85))
    if n:
        for x in (0.26, 0.7):
            g.box(x, 0.075, t, x + 0.045, 0.925, t + n * 0.05, flat(KEY, 0.45))


@stock(1, 1)
def pallet_bag(g, fill):
    """Worek typu big-bag z urobkiem."""
    t = base(g, 0.08, 0.1, 0.92, 0.9)
    if not fill:
        return
    h, m = 0.95 * (0.5 + fill / 2), flat("#e6e3d8", 0.95)
    g.box(0.12, 0.14, t, 0.88, 0.86, t + h, m, flat("#2f3238", 0.95))
    g.box(0.3, 0.13, t + h * 0.35, 0.7, 0.14, t + h * 0.7, flat(KEY, 0.7))
    for x in (0.16, 0.84):
        for y in (0.18, 0.82):
            g.beam((x, y, t + h), (x + (0.5 - x) * 0.4, y, t + h + 0.2), 0.035, flat("#3f6fa8", 0.8))
    for k in range(18):
        rock(g, g.r.uniform(0.22, 0.78), g.r.uniform(0.22, 0.78), t + h - 0.05, 0.07, flat(g.r.choice(["#2a2c31", "#393c43"]), 0.8))


# --- obora i pastwisko ----------------------------------------------------------------------
def hay(g, x0, y0, x1, y1, z, n, up=0.16):
    r = g.r
    for _ in range(n):
        x, y, a = r.uniform(x0, x1), r.uniform(y0, y1), r.uniform(0, 3.14)
        dx, dy, q = math.cos(a) * 0.11, math.sin(a) * 0.07, z + r.uniform(0, up)
        g.beam((x - dx, y - dy, q), (x + dx, y + dy, q + r.uniform(-0.05, 0.08)), 0.014, flat(r.choice(["#8f9a4a", "#a8a85a", "#c2b468", "#d2c078"]), 0.95))


@thing(3, 1)
def feeder(g):
    """Karmidło: długi żłób pod daszkiem z drabinką na siano."""
    wood, steel = mat("wood", "#9a7448"), flat("#b4bcc0", 0.3, 0.8)
    for y in (0.16, 0.8):
        g.box(0.08, y, 0.28, 2.92, y + 0.05, 0.62, wood)
    g.box(0.08, 0.18, 0.28, 2.92, 0.82, 0.34, wood)
    for x in (0.08, 1.46, 2.85):
        g.box(x, 0.14, 0, x + 0.08, 0.87, 0.6, wood)
    hay(g, 0.2, 0.26, 2.8, 0.76, 0.4, 420, 0.22)
    for x in (0.14, 2.86):
        g.beam((x, 0.5, 0), (x, 0.5, 1.5), 0.07, wood)
    g.beam((0.14, 0.5, 1.2), (2.86, 0.5, 1.2), 0.05, steel)
    for k in range(15):
        x = 0.3 + k * 0.17
        g.beam((x, 0.5, 0.72), (x, 0.3, 1.18), 0.018, steel)
        g.beam((x, 0.5, 0.72), (x, 0.7, 1.18), 0.018, steel)
    hay(g, 0.3, 0.38, 2.7, 0.62, 0.86, 200, 0.26)
    roof = flat(KEY, 0.5)
    for s in (-1, 1):
        g.quad([(-0.02, 0.5 + s * 0.52, 1.42), (3.02, 0.5 + s * 0.52, 1.42), (3.02, 0.5, 1.66), (-0.02, 0.5, 1.66)][::s], roof)


@thing(2, 1)
def yard_trough(g):
    """Poidło na pastwisku."""
    s = flat("#a9b3b8", 0.35, 0.7)
    for x0, y0, x1, y1 in ((0.1, 0.2, 1.9, 0.26), (0.1, 0.74, 1.9, 0.8), (0.1, 0.2, 0.16, 0.8), (1.84, 0.2, 1.9, 0.8)):
        g.box(x0, y0, 0.08, x1, y1, 0.55, s)
    g.box(0.12, 0.22, 0.08, 1.88, 0.78, 0.46, flat("#5f93ad", 0.08, 0.1))
    for x in (0.25, 1.7):
        g.box(x, 0.24, 0, x + 0.08, 0.76, 0.08, flat("#4a5257", 0.6))
    g.beam((1.82, 0.9, 0), (1.82, 0.9, 0.95), 0.05, flat("#3f6fa8", 0.5))
    g.beam((1.82, 0.9, 0.92), (1.6, 0.6, 0.92), 0.04, flat("#3f6fa8", 0.5))


# --- wózek widłowy ---------------------------------------------------------------------------
def forklift(g, load):
    """Wózek jadący w -Y, w prawdziwej skali; z paletą na widłach albo pusty."""
    yel, dark, tyre = flat("#e8a820", 0.4), flat("#2c3136", 0.6), flat("#1c1e20", 0.9)
    g.box(-0.42, -0.3, 0.24, 0.42, 0.75, 0.66, yel)
    g.box(-0.42, 0.5, 0.3, 0.42, 0.95, 0.98, dark)
    g.box(-0.36, 0.94, 0.5, 0.36, 0.955, 0.8, flat(KEY, 0.5))
    g.box(-0.2, 0.1, 0.66, 0.2, 0.5, 0.8, dark)
    g.box(-0.2, 0.44, 0.8, 0.2, 0.52, 1.2, dark)
    for x in (-0.38, 0.38):
        g.beam((x, -0.24, 0.66), (x, -0.05, 1.98), 0.05, dark)
        g.beam((x, 0.72, 0.98), (x, 0.62, 1.98), 0.05, dark)
        g.beam((x * 0.8, -0.42, 0.08), (x * 0.8, -0.42, 2.0), 0.08, dark)
    for k in range(5):
        g.box(-0.4, -0.05 + k * 0.15, 1.97, 0.4, 0.03 + k * 0.15, 2.02, yel)
    for z in (0.5, 1.95):
        g.beam((-0.32, -0.42, z), (0.32, -0.42, z), 0.06, dark)
    up = 0.18 if load else 0.05
    for x in (-0.26, 0.18):
        g.box(x, -1.42, up, x + 0.09, -0.46, up + 0.04, flat("#5a6268", 0.35, 0.7))
        g.box(x, -0.5, up, x + 0.09, -0.45, up + 0.6, flat("#5a6268", 0.35, 0.7))
    n = 14
    for x0, y, q in ((-0.5, -0.16, 0.22), (0.36, -0.16, 0.22), (-0.46, 0.7, 0.18), (0.32, 0.7, 0.18)):
        p = lambda k, x, s=1: (x, y + q * s * math.cos(2 * math.pi * k / n), q + q * s * math.sin(2 * math.pi * k / n))
        for k in range(n):
            g.quad([p(k, x0), p(k, x0 + 0.14), p(k + 1, x0 + 0.14), p(k + 1, x0)], tyre)
            for x in (x0, x0 + 0.14):
                g.quad([(x, y, q), (x, y, q), p(k, x), p(k + 1, x)], tyre)
                g.quad([(x + (0.004 if x > x0 else -0.004), y, q)] * 2 + [p(k, x + (0.004 if x > x0 else -0.004), 0.5), p(k + 1, x + (0.004 if x > x0 else -0.004), 0.5)], flat("#d9dcdd", 0.5))
    # kierowca
    vest, skin = flat("#e0662a", 0.85), flat("#e0b090", 0.8)
    g.box(-0.2, 0.14, 0.8, 0.2, 0.42, 1.32, vest)
    g.box(-0.204, 0.13, 1.0, 0.204, 0.424, 1.06, flat("#f0efe4", 0.6))
    for s in (-1, 1):
        g.beam((s * 0.2, 0.26, 1.24), (s * 0.13, -0.05, 1.04), 0.09, vest)
        g.beam((s * 0.1, 0.2, 0.82), (s * 0.12, -0.12, 0.7), 0.13, flat("#34495e", 0.85))
    g.cyl(0, 0.27, 1.34, 1.56, 0.1, skin, n=12)
    g.cyl(0, 0.26, 1.5, 1.6, 0.125, flat(KEY, 0.4), 0.07, 14)
    g.beam((0, -0.12, 0.66), (0, -0.04, 1.02), 0.04, dark)
    if load:
        t = base(g, -0.42, -1.38, 0.42, -0.54, up + 0.04)
        cartons(g, -0.4, -1.36, 0.4, -0.56, t, 0.78)
