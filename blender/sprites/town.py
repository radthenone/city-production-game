"""Rosnące miasto: siedziby firm od małego biura po wieżowiec, place budowy, reklamy i tory tramwajowe."""
import math

from firms import KEY, flag, key, sign
from kit import T, Wall, bush, cornice, flat_roof, hedge, lot, mat, parking, rooftop, tree, walls
from works import heap

ITEMS = {}


def item(name, w=1, d=1, turns=2, zone="firm"):
    def deco(fn):
        ITEMS[name] = (w, d, zone, fn, 0, turns)
        return fn
    return deco


# --- siedziby (poziom 3 to `hq` z firms.py) -----------------------------------------------------
@item("hq1", 2, 2)
def office_small(g, k):
    """Małe biuro: piętrowy budynek z parkingiem."""
    lot(g, 2, 2, "grass")
    g.rect(0, 0, 24, 3.4, 0.02, mat("pave", "#b3aca0"))
    parking(g, 14.6, 3.4, 23.6, 21, 0.45, "y")
    b, wall = (2, 5, 13.4, 19.6), mat("plaster", "#e6ddc9")
    fr, trim = mat("flat", "#f0ede6", 0.6), mat("stone", "#cfc6b4")
    walls(g, b, 0, lambda W: W.shop(0, 4.0, [KEY], bay=3.8, awning=0.4, wall=mat("brick", "#9a5a42")))
    walls(g, b, 4.0, lambda W: W.windows(4.0, 3.2, 1, 2.6, wall, fr, (1.5, 1.7), trim=trim))
    cornice(g, b, 7.2, trim, 0.3, 0.4)
    flat_roof(g, b, 7.3, wall, 0.7)
    rooftop(g, b, 7.3, 1.2)
    sign(Wall(g, b, "S"), 2.0, 7.6, 9.4, 9.8, 0.3)
    sign(Wall(g, b, "E"), 3.6, 7.6, 11.0, 9.8, 0.3)
    flag(g, 2.6, 2.4, 0, 7.5)
    for x, y in ((5.4, 3.6), (9.6, 3.6), (1.2, 21.6), (6, 22), (11, 22), (17, 22.4)):
        tree(g, x, y, 5.0)
    hedge(g, 0.8, 5, 0.8, 19, 1.0)


@item("hq2", 2, 2)
def office_mid(g, k):
    """Biurowiec na sześć pięter."""
    lot(g, 2, 2, "pave")
    b, fr = (2.4, 4.6, 21.6, 21.4), mat("flat", "#3f474d", 0.5)
    wall, stone = mat("concrete", "#d3cec2", 4.8, 3.4), mat("stone", "#a59c8c")
    walls(g, b, 0, lambda W: W.shop(0, 4.8, [KEY], bay=4.6, awning=0, wall=stone))
    z = 4.8
    top = z + 3.4 * 6
    walls(g, b, z, lambda W: W.ribbon(z, 3.4, 6, wall, fr, mat("glass", "#31444f", 1), 0.9, 1.9, 1.6))
    cornice(g, b, top, stone, 0.35, 0.5)
    flat_roof(g, b, top, wall, 0.9)
    p = (6, 9, 18, 17)
    walls(g, p, top, lambda W: (W.quad(0, top, W.w, top + 4, mat("seam", "#aab2b6", 0.6)), sign(W, 0.5, top + 0.6, W.w - 0.5, top + 3.6, 0.35)))
    flat_roof(g, p, top + 4, mat("seam", "#aab2b6", 0.6), 0.3)
    for x in (4, 20):
        flag(g, x, 2, 0, 8)
    for x in (1.6, 8.6, 12, 15.4, 22.4):
        tree(g, x, 1.8, 5.2, "linden")


@item("hq4", 3, 3)
def campus(g, k):
    """Centrum firmy: dwie wieże na wspólnym cokole."""
    lot(g, 3, 3, "pave")
    fr, stone = mat("flat", "#cdd5d9", 0.35, 0.5), mat("stone", "#cfc8ba")
    gl = mat("curtain", "#24455c", "#b9d3e2")
    base = (2.4, 6, 33.6, 33.6)
    walls(g, base, 0, lambda W: W.shop(0, 6, [KEY], bay=5.2, awning=0, wall=stone))
    cornice(g, base, 6, stone, 0.4, 0.5)
    flat_roof(g, base, 6.1, stone, 0.8, mat("grass", "#54703a"))
    for x, y in ((6, 9), (30, 9), (18, 9), (17.6, 20), (17.6, 27)):
        g.model("@bush", x, y, 0, 1.6, 6.1)
    for (x0, y0, x1, y1), n in (((4.4, 13, 15.6, 31.6), 18), ((19.4, 9.6, 31.4, 27.6), 13)):
        top = 6.1 + 3.6 * n
        t = (x0, y0, x1, y1)
        walls(g, t, 6.1, lambda W: W.curtain(6.1, top, gl, fr, 3.6, 1.6, 0.25))
        flat_roof(g, t, top, fr, 1.0)
        p = (x0 + 1, y0 + 1, x1 - 1, y1 - 1)
        walls(g, p, top, lambda W: (W.quad(0, top, W.w, top + 5, mat("seam", "#aab2b6", 0.6)), sign(W, 0.4, top + 1.0, W.w - 0.4, top + 4.6, 0.4)))
        flat_roof(g, p, top + 5, mat("seam", "#aab2b6", 0.6), 0.3)
        rooftop(g, p, top + 5, 1)
    g.box(15.6, 18, 38, 19.4, 22, 42, mat("curtain", "#24455c", "#b9d3e2"), fr)
    for x in (5, 9, 27, 31):
        flag(g, x, 2.6, 0, 8.5)
    for x in (2, 13, 16, 20, 23, 34.4):
        tree(g, x, 3, 5.8, "linden")


@item("hq5", 3, 3)
def headquarters(g, k):
    """Wieżowiec z koroną w barwach firmy."""
    lot(g, 3, 3, "pave")
    fr, stone = mat("flat", "#e8edf0", 0.35, 0.5), mat("stone", "#d3d3ce")
    gl = mat("curtain", "#1d3a4d", "#a9cbdc")
    base = (3, 6, 33, 33)
    walls(g, base, 0, lambda W: W.curtain(0, 9, mat("glass", "#2c3d48", 2), stone, 9, 3.6, 0.35, stone))
    flat_roof(g, base, 9, stone, 0.8, mat("grass", "#54703a"))
    z = 9.0
    for (x0, y0, x1, y1), z1 in (((6, 8.6, 30, 31), 45), ((8.4, 11, 27.6, 28.6), 70.2), ((11, 13.4, 25, 26.2), 88.2)):
        b = (x0, y0, x1, y1)
        walls(g, b, z, lambda W: W.curtain(z, z1, gl, fr, 3.6, 1.8, 0.3))
        flat_roof(g, b, z1, fr, 1.4, cap=fr)
        g.box(x0 - 0.25, y0 - 0.25, z1 - 3.2, x1 + 0.25, y1 + 0.25, z1 - 1.4, key(0.4))
        z = z1
    p = (12.4, 14.8, 23.6, 24.8)
    walls(g, p, z, lambda W: (W.quad(0, z, W.w, z + 9, mat("seam", "#aab2b6", 0.6)), sign(W, 0.3, z + 1.2, W.w - 0.3, z + 8.4, 0.5)))
    flat_roof(g, p, z + 9, mat("seam", "#aab2b6", 0.6), 0.4)
    g.cyl(18, 19.8, z + 9, z + 24, 0.4, fr, 0.08, 8)
    sign(Wall(g, base, "S"), 9, 9.4, 21, 12.8, 0.3)
    for x in (4, 8, 12, 24, 28, 32):
        flag(g, x, 2.4, 0, 9)
    for x in (2, 6, 15, 18, 21, 30, 34.4):
        tree(g, x, 3.6, 5.8, "linden")


# --- place budowy ---------------------------------------------------------------------------------
YELLOW = "#e2a81e"


def board(g, w, d):
    """Blaszane ogrodzenie budowy z tablicą."""
    W, D = w * T, d * T
    m = mat("seam", "#8fa0a8", 0.5)
    for x0, y0, x1, y1 in ((0.4, D - 0.5, W - 0.4, D - 0.4), (0.4, 0.4, 0.5, D - 0.4)):
        g.box(x0, y0, 0, x1, y1, 1.9, m)
    for a in range(int(w * 5)):  # od frontu niskie barierki, żeby było widać budowę
        if a * 2.4 + 2 > W or w * 2.5 - 1.2 < a < w * 2.5 + 0.6:
            continue
        x = 0.4 + a * 2.4
        g.box(x, 0.4, 0.5, x + 2.1, 0.5, 1.1, mat("flat", "#e8e4da" if a % 2 else "#c8402f", 0.7))
        g.box(x + 0.1, 0.38, 0, x + 0.2, 0.52, 0.5, mat("flat", "#6f757a", 0.7))
    for a in range(int(d * 5)):
        y = 0.6 + a * 2.4
        if y + 2.1 < D:
            g.box(W - 0.5, y, 0.5, W - 0.4, y + 2.1, 1.1, mat("flat", "#e8e4da" if a % 2 else "#c8402f", 0.7))


def cabin(g, x, y):
    g.box(x, y, 0.2, x + 4.6, y + 2.3, 2.7, mat("seam", "#d9d4c6", 0.5), mat("seam", "#9aa4a8", 0.5))
    g.box(x + 0.5, y - 0.03, 1.2, x + 1.7, y, 2.1, mat("glass", "#2c3d48", 2))
    g.box(x + 3, y - 0.03, 0.3, x + 3.9, y, 2.3, mat("flat", "#3f6a86", 0.6))


def pile(g, x, y, color, n=4):
    for i in range(n):
        g.box(x, y + (i % 2) * 0.1, i * 0.4 + 0.05, x + 3, y + 1.3 + (i % 2) * 0.1, i * 0.4 + 0.4, mat("flat", color, 0.9))


def crane(g, x, y, h, reach):
    """Żuraw wieżowy z kratownicy; ramię wzdłuż +X."""
    m, r = mat("flat", YELLOW, 0.5), 0.7
    g.box(x - 1.8, y - 1.8, 0, x + 1.8, y + 1.8, 0.8, mat("concrete", "#a5a29a", 9.0, 9.0))
    for a in (-r, r):
        for b in (-r, r):
            g.beam((x + a, y + b, 0.5), (x + a, y + b, h), 0.2, m)
    n = int(h / 1.6)
    for i in range(n):
        z0, z1 = 0.6 + i * (h - 0.6) / n, 0.6 + (i + 1) * (h - 0.6) / n
        s = 1 if i % 2 else -1
        g.beam((x - r * s, y - r, z0), (x + r * s, y - r, z1), 0.13, m)
        g.beam((x + r, y - r * s, z0), (x + r, y + r * s, z1), 0.13, m)
    g.box(x - 0.9, y - 1.5, h, x + 0.9, y + 0.9, h + 2.1, mat("flat", "#e8e4da", 0.5))
    g.box(x - 0.5, y - 1.54, h + 0.8, x + 0.92, y - 1.0, h + 1.8, mat("glass", "#2c3d48", 2))
    top = h + 6.5
    g.beam((x, y, h + 2), (x, y, top), 0.5, m)
    for a, b in ((-reach * 0.36, 0), (0, reach)):
        for q in (-0.5, 0.5):
            g.beam((x + a, y + q, h + 2.2), (x + b, y + q, h + 2.2), 0.18, m)
        g.beam((x + a, y, h + 3.3), (x + b, y, h + 3.3), 0.16, m)
        k = int((b - a) / 1.5)
        for i in range(k):
            u, v = x + a + (b - a) * i / k, x + a + (b - a) * (i + 1) / k
            g.beam((u, y - 0.5, h + 2.2), ((u + v) / 2, y, h + 3.3), 0.1, m)
            g.beam(((u + v) / 2, y, h + 3.3), (v, y - 0.5, h + 2.2), 0.1, m)
    dark = mat("flat", "#33383b", 0.6)
    g.beam((x, y, top), (x + reach * 0.7, y, h + 3.3), 0.09, dark)
    g.beam((x, y, top), (x - reach * 0.33, y, h + 3.3), 0.09, dark)
    g.box(x - reach * 0.36, y - 0.8, h + 0.7, x - reach * 0.22, y + 0.8, h + 2.5, mat("concrete", "#8f8c84", 9.0, 9.0))
    c = x + reach * 0.62
    g.beam((c, y, h + 2.2), (c, y, h * 0.62), 0.08, dark)
    g.box(c - 1.4, y - 0.25, h * 0.62 - 0.5, c + 1.4, y + 0.25, h * 0.62, mat("flat", "#8a4a38", 0.8))


def dig(w, d):
    def fn(g, k):
        """Wykop: skarpy, zbrojenie, koparka i hałda ziemi."""
        W, D = w * T, d * T
        lot(g, w, d, "soil")
        board(g, w, d)
        dark, conc = mat("soil", "#4a3826"), mat("concrete", "#b5b1a7", 4.0, 4.0)
        x0, y0, x1, y1 = W * 0.2, D * 0.3, W * 0.8, D * 0.86
        g.box(x0 - 0.5, y0 - 0.5, 0, x1 + 0.5, y1 + 0.5, 0.25, dark)
        g.rect(x0, y0, x1, y1, 0.3, conc)
        rust = mat("flat", "#8a4a30", 0.8)
        n = max(3, int((x1 - x0) / 2.2))
        m = max(3, int((y1 - y0) / 2.2))
        for i in range(n + 1):
            for j in range(m + 1):
                if i in (0, n) or j in (0, m) or (i % 3 == 0 and j % 3 == 0):
                    x, y = x0 + 0.3 + (x1 - x0 - 0.6) * i / n, y0 + 0.3 + (y1 - y0 - 0.6) * j / m
                    g.beam((x, y, 0.2), (x, y, 1.9 + g.r.random() * 0.4), 0.1, rust)
        if w * d == 1:
            g.model("tracked-excavator", 8.6, 2.6, 70, 0.62)
            heap(g, 2.6, 9.4, 1.7, 1.5, "#5f4930")
            pile(g, 1.2, 2.2, "#a9553c", 3)
            return
        heap(g, W * 0.12 + 0.6, D * 0.82, 2.2, 2.4, "#5f4930")
        g.model("tracked-excavator", W * 0.34, D * 0.2, 60, 0.95)
        cabin(g, W - 6.4, D - 4)
        if w * d >= 4:
            heap(g, 3.4, D * 0.5, 2.4, 2.1, "#6b5338")
            g.model("concrete-mixer-truck", W * 0.72, 3.4, 90, 1.0)
            g.model("crawler-bulldozer", W * 0.55, D * 0.55, 200, 1.0, 0.3)
        if w * d >= 9:
            pile(g, W * 0.3, D * 0.9, "#b0aca2")
            pile(g, W * 0.45, D * 0.9, "#a9553c")
    return fn


def rise(w, d, floors):
    def fn(g, k):
        """Stan surowy: słupy, stropy, częściowo ściany, rusztowanie i żuraw."""
        W, D = w * T, d * T
        lot(g, w, d, "soil")
        board(g, w, d)
        conc, brick, steel = mat("concrete", "#b9b5aa", 6.0, 6.0), mat("brick", "#a5684b"), mat("flat", "#6f7a80", 0.4, 0.5)
        plank = mat("wood", "#a5805a")
        x0, y0, x1, y1 = W * 0.16, D * 0.24, W * 0.84, D * 0.88
        if w * d == 1:
            x0, y0, x1, y1 = 2.0, 3.0, 10.4, 10.6
        fh = 3.2 if w * d < 9 else 3.8
        nx, ny = max(2, round((x1 - x0) / 5)), max(2, round((y1 - y0) / 5))
        for f in range(floors):
            z = f * fh
            g.box(x0, y0, z, x1, y1, z + 0.35, conc)
            for i in range(nx + 1):
                for j in range(ny + 1):
                    if 0 < i < nx and 0 < j < ny:
                        continue
                    x, y = x0 + 0.3 + (x1 - x0 - 0.6) * i / nx, y0 + 0.3 + (y1 - y0 - 0.6) * j / ny
                    g.box(x - 0.25, y - 0.25, z + 0.35, x + 0.25, y + 0.25, z + fh, conc)
            if f < floors * 0.6:  # dolne piętra już murowane
                walls(g, (x0 + 0.1, y0 + 0.1, x1 - 0.1, y1 - 0.1), z + 0.35, lambda W: W.windows(z + 0.35, fh - 0.35, 1, 2.8, brick, mat("flat", "#2b2f31", 0.9), (1.4, 1.5)))
        top = floors * fh
        g.box(x0, y0, top, x1, y1, top + 0.3, conc)
        rust = mat("flat", "#8a4a30", 0.8)
        for i in range(nx * 2 + 1):
            x = x0 + 0.3 + (x1 - x0 - 0.6) * i / nx / 2
            for y in (y0 + 0.3, y1 - 0.3):
                g.beam((x, y, top), (x, y, top + 1.5), 0.12, rust)
        # rusztowanie od frontu i z prawej
        n = max(3, round((x1 - x0) / 2.4))
        lv = int(top / 2)
        for i in range(n + 1):
            x = x0 + (x1 - x0) * i / n
            g.beam((x, y0 - 0.3, 0), (x, y0 - 0.3, lv * 2 + 1), 0.09, steel)
            g.beam((x, y0 - 1.4, 0), (x, y0 - 1.4, lv * 2 + 1), 0.09, steel)
        for q in range(1, lv + 1):
            g.box(x0, y0 - 1.4, q * 2 - 0.08, x1, y0 - 0.3, q * 2, plank)
            g.beam((x0, y0 - 1.4, q * 2 + 0.9), (x1, y0 - 1.4, q * 2 + 0.9), 0.07, steel)
        if w * d == 1:
            pile(g, 7.6, 0.9, "#a9553c", 3)
            return
        cabin(g, 1.2, D - 3.2)
        pile(g, W - 4.6, 1.4, "#b98a56", 3)
        if w * d >= 4:
            crane(g, W * 0.1 + 0.6, D * 0.55, top + 12, W * 0.72)
            g.model("concrete-mixer-truck", W * 0.62, D * 0.1, 90, 0.95)
        g.model("scaffold-material-stack", W * 0.3, 1.8, 0, 0.9)
    return fn


for (w, d), n in {(1, 1): 2, (2, 1): 3, (2, 2): 6, (3, 3): 7, (4, 3): 2}.items():
    ITEMS[f"dig{w}{d}"] = (w, d, "site", dig(w, d), 0, 1 if w == d else 2)
    ITEMS[f"rise{w}{d}"] = (w, d, "site", rise(w, d, n), 0, 1 if w == d else 2)


# --- reklama ----------------------------------------------------------------------------------------
def poster(g, x0, z0, x1, z1, y, th=0.3):
    """Tablica z polem w barwach reklamującej się firmy."""
    g.box(x0 - 0.2, y, z0 - 0.2, x1 + 0.2, y + th, z1 + 0.2, mat("flat", "#33383b", 0.5))
    g.box(x0, y - 0.05, z0, x1, y, z1, key(0.45))
    w, h = x1 - x0, z1 - z0
    g.box(x0 + w * 0.1, y - 0.08, z0 + h * 0.36, x0 + w * 0.62, y - 0.04, z0 + h * 0.64, mat("flat", "#f7f3ea", 0.5))
    g.box(x0 + w * 0.7, y - 0.08, z0 + h * 0.28, x0 + w * 0.9, y - 0.04, z0 + h * 0.72, mat("flat", "#f7f3ea", 0.5))


@item("billboard")
def billboard(g, k):
    lot(g, 1, 1, "grass")
    steel = mat("flat", "#4a5054", 0.5)
    for x in (3.4, 8.6):
        g.beam((x, 6.3, 0), (x, 6.3, 9.4), 0.45, steel)
    poster(g, 0.8, 4.4, 11.2, 9.4, 5.6, 0.45)
    g.box(0.8, 4.6, 3.9, 11.2, 5.6, 4.05, steel)
    for x in (2.4, 6, 9.6):
        g.beam((x, 4.8, 4.0), (x, 4.2, 4.6), 0.1, steel)
        g.box(x - 0.35, 4.0, 4.5, x + 0.35, 4.3, 4.7, mat("flat", "#f3e9c0", 0.4))
    for x, y in ((1.6, 9.6), (6, 10.2), (10.4, 9.4)):
        tree(g, x, y, 4.6)
    hedge(g, 1, 3, 11, 3, 0.9)


@item("metro")
def metro(g, k):
    """Wejście do metra na małym placu, obok słup reklamowy."""
    for r in ((0, 0, 12, 3.7), (0, 9.5, 12, 12), (0, 3.7, 2.5, 9.5), (8.3, 3.7, 12, 9.5)):  # w środku zostaje otwór na schody
        g.rect(*(v - 0.06 if v == 0 else v + 0.06 if v == 12 else v for v in r), 0.0, mat("pave", "#a8a196"))
    g.model("subway-entrance", 5.4, 6.6, 0, 1.45, -2.4)
    steel = mat("flat", "#33383b", 0.5)
    g.box(9.4, 2.4, 0, 11.2, 4.2, 0.3, steel)
    g.box(9.5, 2.5, 0.3, 11.1, 4.1, 5.2, key(0.45))
    g.box(9.75, 2.44, 2.0, 10.85, 2.5, 3.8, mat("flat", "#f7f3ea", 0.5))
    g.box(11.1, 2.75, 2.0, 11.16, 3.85, 3.8, mat("flat", "#f7f3ea", 0.5))
    g.box(9.3, 2.3, 5.2, 11.3, 4.3, 5.6, steel)
    g.beam((1.4, 2.2, 0), (1.4, 2.2, 5), 0.2, steel)
    g.box(0.4, 2.0, 4.2, 2.4, 2.4, 6.2, mat("flat", "#2458a6", 0.4))
    m = mat("flat", "#f7f3ea", 0.5)
    for a, b in (((0.75, 4.5), (0.75, 5.9)), ((0.75, 5.9), (1.4, 5.0)), ((1.4, 5.0), (2.05, 5.9)), ((2.05, 5.9), (2.05, 4.5))):
        g.beam((a[0], 1.97, a[1]), (b[0], 1.97, b[1]), 0.24, m)
    for x, y in ((1.4, 10.6), (10.4, 10.4)):
        tree(g, x, y, 5.4, "linden")
    bush(g, 10.6, 6.4, 1)


@item("stop", zone="prop")
def stop(g, k):
    """Przystanek; środek pola to miejsce na chodniku."""
    g.model("bus-shelter", 6, 6, 0, 1.15, 0.1)
    g.box(3.7, 4.86, 2.62, 8.3, 5.0, 3.16, key(0.5))
    g.box(4.6, 4.83, 2.76, 7.4, 4.87, 3.02, mat("flat", "#f7f3ea", 0.5))
    steel = mat("flat", "#33383b", 0.5)
    g.box(9.0, 5.3, 0.1, 9.25, 6.9, 2.7, steel)
    g.box(9.25, 5.42, 0.5, 9.29, 6.78, 2.55, key(0.45))
    g.box(8.96, 5.42, 0.5, 9.0, 6.78, 2.55, key(0.45))
    g.beam((3.0, 5.1, 0), (3.0, 5.1, 3.4), 0.12, steel)
    g.box(2.6, 5.04, 2.7, 3.4, 5.16, 3.5, mat("flat", "#2458a6", 0.4))


def tramway(m):
    """Tory tramwajowe wpuszczone w jezdnię: 5 wzdłuż osi y gry, 10 wzdłuż x."""
    def fn(g, k):
        steel, dark = mat("flat", "#8f9599", 0.3, 0.8), mat("flat", "#3a3b3d", 0.8)
        e = 0.05
        for lane in (-1.8, 1.8):
            for r in (-0.72, 0.72):
                c = T / 2 + lane + r
                for half, z, mm in ((0.17, 0.15, dark), (0.08, 0.16, steel)):
                    if m == 10:
                        g.rect(-e, c - half, T + e, c + half, z, mm)
                    else:
                        g.rect(c - half, -e, c + half, T + e, z, mm)
    return fn


for m in (5, 10):
    ITEMS[f"tramway{m}"] = (1, 1, "ground", tramway(m), 0, 1)
