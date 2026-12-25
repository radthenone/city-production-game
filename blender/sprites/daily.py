"""Towary na co dzień (chipsy, napoje, słodycze, kosmetyki) i materiały budowlane (płytki, deski, dachówka):
półki, kartony, palety, maszyny i obrazki do okien. Układ jak w `wares.py`: przód patrzy na -Y, purpura to kolor firmy."""
import math

import store
import wares
from goods import good
from kit import mat
from shop import SHELVES, ball, bottle, can, carton, facings, flat, glow, gondola, pick, shelf
from wares import KEY, disc, machine

SNACK = ["#e0402f", "#f0b429", "#3f9a4c", "#2f79c0", "#8a4fa8", "#e8742c"]
SOFT = ["#c0282a", "#e8862a", "#3f9a4c", "#f0c63a", "#4a2a20", "#58b0d8"]
ROSE = ["#e7a9b8", "#f3e4d4", "#b7d3cf", "#c9a24a", "#8a3f5c", "#ffffff"]
GLAZE = ["#d9cfbf", "#8fb0b8", "#c26f4a", "#4f6a72", "#efece4", "#a9b48c"]
OAKS = ["#c79a63", "#9a6a3e", "#dcc29a", "#6e4a30", "#b8895a"]


def bag(g, x, y, z, w, d, h, c):
    """Nadęta torebka: płaskie zgrzewy na górze i dole, brzuch pośrodku."""
    m, s = flat(c, 0.25, 0.25), flat("#e9ebe8", 0.25, 0.6)
    mid = y + d / 2
    ring = [(0.0, 0.06), (0.12, 0.6), (0.3, 1.0), (0.7, 1.0), (0.88, 0.6), (1.0, 0.06)]
    for (a, p), (b, q) in zip(ring, ring[1:]):
        za, zb, pa, qb = z + a * h, z + b * h, p * d / 2, q * d / 2
        k = s if a == 0 or b == 1 else m
        g.quad([(x, mid - pa, za), (x + w, mid - pa, za), (x + w, mid - qb, zb), (x, mid - qb, zb)], k)
        g.quad([(x + w, mid + pa, za), (x, mid + pa, za), (x, mid + qb, zb), (x + w, mid + qb, zb)], k)
        g.quad([(x + w, mid - pa, za), (x + w, mid + pa, za), (x + w, mid + qb, zb), (x + w, mid - qb, zb)], k)
        g.quad([(x, mid + pa, za), (x, mid - pa, za), (x, mid - qb, zb), (x, mid + qb, zb)], k)
    for sg in (-1, 1):
        y0 = mid + sg * d / 2
        lo, hi = sorted((y0, y0 + sg * 0.004))
        g.box(x + w * 0.16, lo, z + h * 0.42, x + w * 0.84, hi, z + h * 0.66, flat("#fbf3da", 0.4))


def jar(g, x, y, z, q, h, colors, lid="#c9a24a"):
    """Słój pełen cukierków."""
    g.cyl(x, y, z, z + h * 0.86, q, flat("#f3f1ea", 0.12), n=14)
    r = g.r
    for j in range(5):
        for k in range(9):
            a = (k + j / 2) * 2 * math.pi / 9
            ball(g, x + q * 0.86 * math.cos(a), y + q * 0.86 * math.sin(a), z + h * (0.09 + 0.155 * j), q * 0.32, flat(r.choice(colors), 0.3), 6)
    g.cyl(x, y, z + h * 0.86, z + h, q * 1.05, flat(lid, 0.3, 0.6), n=14)


def slab(g, x0, y, z0, x1, z1, colors, n, grout="#f4f1ea"):
    """Ekspozytor płytek: plansza z fugami, od przodu."""
    g.box(x0, y, z0, x1, y + 0.04, z1, flat(grout, 0.8))
    m = max(1, round(n * (z1 - z0) / (x1 - x0)))
    a, b = (x1 - x0) / n, (z1 - z0) / m
    for i in range(n):
        for j in range(m):
            g.box(x0 + i * a + 0.008, y - 0.008, z0 + j * b + 0.008, x0 + (i + 1) * a - 0.008, y, z0 + (j + 1) * b - 0.008, flat(colors[(i * 2 + j * 3 + i * j) % len(colors)], 0.2))


def pantiles(g, x0, y0, x1, y1, za, zb, c, waves=8, rows=5):
    """Połać dachówki falistej od niższej krawędzi (y0, za) do wyższej (y1, zb)."""
    m, d = flat(c, 0.5), flat("#5a2a1e" if c != KEY else c, 0.7)
    for j in range(rows):
        ya, yb = y0 + (y1 - y0) * j / rows, y0 + (y1 - y0) * (j + 1.12) / rows
        a, b = za + (zb - za) * j / rows + 0.03, za + (zb - za) * (j + 1.12) / rows
        for i in range(waves * 4):
            p = lambda q: 0.035 * abs(math.sin(math.pi * q / 4))
            xa, xb = x0 + (x1 - x0) * i / (waves * 4), x0 + (x1 - x0) * (i + 1) / (waves * 4)
            g.quad([(xa, ya, a + p(i)), (xb, ya, a + p(i + 1)), (xb, yb, b + p(i + 1)), (xa, yb, b + p(i))], m)
            g.quad([(xa, ya, a - 0.03), (xb, ya, a - 0.03), (xb, ya, a + p(i + 1)), (xa, ya, a + p(i))], d)


# --- półki -----------------------------------------------------------------------------------
@shelf(2, 1)
def chips(g, fill):
    """Chipsy: duże torby na dole, mniejsze wyżej, tuby na samej górze."""
    rows = [
        lambda x0, x1, a, b, z, h, sg: facings(g, x0, x1, a, b, z, h, fill, sg, lambda x, y, k: bag(g, x, y, z, 0.25, 0.14, 0.36, pick(k, SNACK)), 0.255),
        lambda x0, x1, a, b, z, h, sg: facings(g, x0, x1, a, b, z, h, fill, sg, lambda x, y, k: bag(g, x, y, z, 0.2, 0.12, 0.3, pick(k * 0.9 + 0.1, SNACK)), 0.205),
        lambda x0, x1, a, b, z, h, sg: facings(g, x0, x1, a, b, z, h, fill, sg, lambda x, y, k: can(g, x + 0.05, y + 0.05, z, 0.047, 0.28, pick(k, SNACK), "#e8e4da"), 0.105),
    ]
    gondola(g, 2, 1, (0.17, 0.62, 1.03), fill, rows, True, back="#3a3f45", steel="#4a5057")


@shelf(2, 1)
def drinks(g, fill):
    """Napoje: zgrzewki dużych butelek, puszki i soki."""
    rows = [
        lambda x0, x1, a, b, z, h, sg: facings(g, x0, x1, a, b, z, h, fill, sg, lambda x, y, k: bottle(g, x + 0.055, y + 0.055, z, 0.052, 0.38, pick(k, SOFT), pick(k * 0.7 + 0.2, SOFT)), 0.112),
        lambda x0, x1, a, b, z, h, sg: facings(g, x0, x1, a, b, z, h, fill, sg, lambda x, y, k: [can(g, x + 0.04, y + 0.04, z + q * 0.135, 0.037, 0.13, pick(k, SOFT)) for q in range(2)], 0.08),
        lambda x0, x1, a, b, z, h, sg: facings(g, x0, x1, a, b, z, h, fill, sg, lambda x, y, k: carton(g, x, y, z, 0.1, 0.1, 0.27, pick(k, ["#f0a030", "#e8d23a", "#c8322b", "#7ab648"]), "#ffffff", sg), 0.105),
    ]
    gondola(g, 2, 1, (0.17, 0.64, 1.04), fill, rows, True, back="#cfe3ea", steel="#f4f7f8")


@shelf(2, 1)
def sweets(g, fill):
    """Słodycze: czekolady, bombonierki i słoje z cukierkami na wagę."""
    rows = [
        lambda x0, x1, a, b, z, h, sg: facings(g, x0, x1, a, b, z, h, fill, sg, lambda x, y, k: [carton(g, x, y, z + q * 0.055, 0.26, 0.17, 0.05, pick(k, ["#8a2f3f", "#d9b64a", "#5a3524", "#e7a9b8"]), "#f7ead0", sg) for q in range(5)], 0.265),
        lambda x0, x1, a, b, z, h, sg: facings(g, x0, x1, a, b, z, h, fill, sg, lambda x, y, k: [carton(g, x, y + q * 0.022, z, 0.12, 0.018, 0.22, pick(k, ["#5a3524", "#c8322b", "#2f5fa8", "#f0c63a", "#7a3f8a", "#e9e2d0"]), "#f4dfa8", sg) for q in range(5)], 0.125),
        lambda x0, x1, a, b, z, h, sg: facings(g, x0, x1, a, b, z, h, fill, sg, lambda x, y, k: jar(g, x + 0.095, y + 0.095, z, 0.088, 0.26, [pick(k, SNACK), pick(k * 0.6 + 0.3, SNACK), "#ffffff"]), 0.195),
    ]
    gondola(g, 2, 1, (0.17, 0.6, 1.0), fill, rows, True, back="#f3d9dc", steel="#fbf4ea")


@shelf(2, 1)
def cosmetics(g, fill):
    """Kosmetyki: podświetlana półka z perfumami, kremami i szminkami oraz lustrem."""

    def cream(x, y, z, k):
        g.cyl(x + 0.05, y + 0.05, z, z + 0.06, 0.046, flat(pick(k, ROSE), 0.2), n=16)
        g.cyl(x + 0.05, y + 0.05, z + 0.06, z + 0.095, 0.048, flat("#c9a24a", 0.25, 0.7), n=16)

    def scent(x, y, z, k):
        g.box(x, y, z, x + 0.1, y + 0.05, z + 0.13, flat(pick(k, ["#e9b9c4", "#d9a24a", "#9cc3cf", "#c9a8d8"]), 0.08))
        g.box(x + 0.032, y + 0.008, z + 0.13, x + 0.068, y + 0.042, z + 0.18, flat("#23272b" if k > 0.5 else "#c9a24a", 0.25, 0.5))
    rows = [
        lambda x0, x1, a, b, z, h, sg: facings(g, x0, x1, a, b, z, h, fill, sg, lambda x, y, k: bottle(g, x + 0.045, y + 0.045, z, 0.04, 0.29, pick(k, ROSE), "#c9a24a", pick(k * 0.8 + 0.2, ROSE)), 0.092),
        lambda x0, x1, a, b, z, h, sg: facings(g, x0, x1, a, b, z, h, fill, sg, lambda x, y, k: cream(x, y, z, k), 0.108),
        lambda x0, x1, a, b, z, h, sg: facings(g, x0, x1, a, b, z, h, fill, sg, lambda x, y, k: scent(x, y, z, k), 0.118),
    ]
    gondola(g, 2, 1, (0.17, 0.58, 0.92), fill, rows, True, back="#fbeef0", steel="#ffffff")
    for y in (0.43, 0.55):
        g.box(0.05, y, 1.33, 1.95, y + 0.02, 1.36, glow("#ffe6c8", 3))


def stack(g, x0, y0, x1, y1, n, make):
    for k in range(n):
        make(x0, y0, x1, y1, k)


@shelf(3, 1)
def tiles(g, fill):
    """Płytki: trzy plansze z ułożonym wzorem, a przed nimi paczki."""
    dark = flat("#33393e", 0.5)
    g.box(0.03, 0.82, 0, 2.97, 0.92, 2.05, dark)
    g.box(0.03, 0.78, 1.9, 2.97, 0.82, 2.05, flat(KEY, 0.45))
    sets = [GLAZE[:3], [GLAZE[4], GLAZE[3]], [GLAZE[5], GLAZE[4], GLAZE[1]]]
    g.r.shuffle(sets)
    for k in range(3):
        slab(g, 0.1 + k * 0.96, 0.775, 0.55, 0.98 + k * 0.96, 1.82, sets[k], (4, 3, 6)[k])
    n = {1: 8, 0.5: 3, 0: 0}[fill]
    for k in range(4):
        x, c = 0.12 + k * 0.72, GLAZE[(k * 2 + g.r.randint(0, 2)) % 6]
        g.box(x - 0.02, 0.14, 0, x + 0.62, 0.7, 0.07, mat("wood", "#b98a56"))
        for q in range(max(0, n - (k * 3 + g.r.randint(0, 1)) % 3)):
            g.box(x, 0.16, 0.07 + q * 0.052, x + 0.6, 0.68, 0.118 + q * 0.052, flat("#c79a63", 0.85))
            g.box(x + 0.2, 0.156, 0.08 + q * 0.052, x + 0.42, 0.16, 0.108 + q * 0.052, flat("#f7f3ea", 0.6))
        if n:
            g.box(x + 0.06, 0.2, 0.07 + n * 0.052, x + 0.5, 0.62, 0.085 + n * 0.052, flat(c, 0.15))


@shelf(3, 1)
def planks(g, fill):
    """Deski podłogowe: stojące próbki drewna i leżące paczki paneli."""
    g.box(0.03, 0.8, 0, 2.97, 0.92, 2.05, flat("#f1ede4", 0.6))
    g.box(0.03, 0.76, 1.9, 2.97, 0.8, 2.05, flat(KEY, 0.45))
    for k in range(10):
        c = OAKS[(k + g.r.randint(0, 1)) % 5]
        g.box(0.1 + k * 0.285, 0.75, 0.5, 0.355 + k * 0.285, 0.8, 1.84, mat("wood", c))
    n = {1: 6, 0.5: 2, 0: 0}[fill]
    for k in range(2):
        x = 0.08 + k * 1.46
        for xx in (x + 0.12, x + 1.16):
            g.box(xx, 0.12, 0, xx + 0.1, 0.72, 0.09, mat("wood", "#8a6238"))
        for q in range(n):
            for j in range(3):
                if q == n - 1 and j == k:
                    continue
                y, z, c = 0.13 + j * 0.2, 0.09 + q * 0.075, OAKS[(q + j + k * 2) % 5]
                g.box(x, y, z, x + 1.4, y + 0.19, z + 0.068, mat("wood", c))
                for u in (0.2, 1.1):
                    g.box(x + u, y - 0.003, z - 0.001, x + u + 0.07, y + 0.193, z + 0.07, flat("#f4f4f0", 0.3))


@shelf(3, 1)
def roofing(g, fill):
    """Dachówka: kawałek dachu na stojaku i stosy na paletach."""
    wood = mat("wood", "#b98a56")
    for x in (0.1, 1.45, 2.82):
        g.beam((x, 0.5, 0.82), (x, 0.92, 1.95), 0.07, wood)
        g.box(x - 0.03, 0.86, 0, x + 0.04, 0.94, 1.9, wood)
        g.box(x - 0.03, 0.46, 0, x + 0.04, 0.54, 0.86, wood)
    pantiles(g, 0.04, 0.42, 1.46, 0.94, 0.84, 2.0, "#b4502f", 6, 5)
    pantiles(g, 1.5, 0.42, 2.94, 0.94, 0.84, 2.0, KEY, 6, 5)
    n = {1: 5, 0.5: 2, 0: 0}[fill]
    for k in range(3):
        x = 0.1 + k * 0.97
        g.box(x, 0.06, 0, x + 0.84, 0.5, 0.08, wood)
        for q in range(max(0, n - k % 2)):
            c = ("#b4502f", "#5a3a34", "#4a5257")[(k + (g.r.random() < 0.2)) % 3]
            for j in range(9):
                g.box(x + 0.03 + j * 0.088, 0.09, 0.08 + q * 0.1, x + 0.1 + j * 0.088, 0.47, 0.17 + q * 0.1, flat(c, 0.55))


# --- kartony i palety ---------------------------------------------------------------------------
wares.BOXES.update({
    "chips": ((0.4, 0.38, 0.26), "#e0402f", "#fbf3da"), "drinks": ((0.27, 0.25, 0.26), "#2f79c0", "#ffffff"),
    "sweets": ((0.27, 0.25, 0.13), "#8a3f5c", "#f7ead0"), "cosmetics": ((0.27, 0.19, 0.18), "#f3dfe2", "#c9a24a"),
})


def loose(p):
    def deco(fn):
        wares.LOOSE[p] = fn
        return fn
    return deco


@loose("drinks")
def _packs(g, x0, y0, x1, y1, z, h):
    """Zgrzewki butelek w folii."""
    a, b, t = (x1 - x0) / 3, (y1 - y0) / 2, 0.27
    for q in range(max(1, int(h / t + 0.05))):
        for i in range(3):
            for j in range(2):
                c, x, y, zz = SOFT[(i + j * 2 + q) % 6], x0 + i * a, y0 + j * b, z + q * t
                for u in (0.17, 0.5, 0.83):
                    for v in (0.2, 0.5, 0.8):
                        bottle(g, x + a * u, y + b * v, zz, 0.04, t - 0.01, c, "#f4f4f0", n=7)


@loose("tiles")
def _tile_packs(g, x0, y0, x1, y1, z, h):
    a, b, t = (x1 - x0) / 2, (y1 - y0) / 2, 0.075
    for q in range(max(1, int(h * 0.72 / t))):
        for i in range(2):
            for j in range(2):
                x, y, zz = x0 + i * a, y0 + j * b, z + q * t
                g.box(x, y, zz, x + a - 0.014, y + b - 0.014, zz + t - 0.007, flat("#c79a63", 0.85))
                if j == 0:
                    g.box(x + a * 0.3, y - 0.003, zz + 0.016, x + a * 0.7, y, zz + 0.052, flat("#f7f3ea", 0.6))
                if i == 1:
                    g.box(x + a - 0.014, y + b * 0.3, zz + 0.016, x + a - 0.011, y + b * 0.7, zz + 0.052, flat("#2a7f9e", 0.6))
    top = z + max(1, int(h * 0.72 / t)) * t
    slabs = [GLAZE[1], GLAZE[2], GLAZE[0]]
    for k, c in enumerate(slabs):
        g.box(x0 + 0.05 + k * 0.23, y0 + 0.1, top, x0 + 0.27 + k * 0.23, y1 - 0.12, top + 0.016, flat(c, 0.12))


@loose("planks")
def _plank_packs(g, x0, y0, x1, y1, z, h):
    t, b = 0.09, (y1 - y0) / 4
    for q in range(max(1, int(h * 0.85 / t))):
        for j in range(4):
            y, zz = y0 + j * b, z + q * t
            g.box(x0, y, zz, x1, y + b - 0.012, zz + t - 0.008, mat("wood", OAKS[(q // 2 + j) % 3]))
            for u in (0.18, 0.74):
                x = x0 + (x1 - x0) * u
                g.box(x, y - 0.002, zz - 0.001, x + 0.06, y + b - 0.01, zz + t - 0.005, flat("#eef0ee", 0.3))


@loose("roofing")
def _roof_packs(g, x0, y0, x1, y1, z, h):
    n = max(1, int(h * 0.8 / 0.26))
    for q in range(n):
        c = ("#b4502f", "#a34628")[q % 2]
        zz = z + q * 0.26
        k = int((x1 - x0) / 0.062)
        for i in range(k):
            x = x0 + (x1 - x0) * i / k
            for j in range(2):
                y = y0 + j * (y1 - y0) / 2
                g.box(x, y, zz, x + 0.045, y + (y1 - y0) / 2 - 0.02, zz + 0.235, flat(c, 0.6))
        for y in (y0 + 0.14, y1 - 0.2):
            g.box(x0 - 0.004, y, zz + 0.236, x1 + 0.004, y + 0.05, zz + 0.243, flat("#23272b", 0.5))
            g.box(x1, y, zz, x1 + 0.004, y + 0.05, zz + 0.24, flat("#23272b", 0.5))


MORE = ["chips", "drinks", "sweets", "cosmetics", "tiles", "planks", "roofing"]
for _p in MORE:
    store.STORE[f"pallet_{_p}"] = (1, 1, wares._pallet(_p))
    store.STORE[f"rack_{_p}"] = (2, 1, wares._rack(_p))
for _p in ("chips", "drinks", "sweets", "cosmetics", "tiles"):
    SHELVES[f"{_p}~b"] = SHELVES[_p]


# --- maszyny ----------------------------------------------------------------------------------
@machine(5, 2, 4)
def filler(g, t):
    """Linia spożywcza: lej, piec z oparami, waga i taśma z torebkami oraz butelkami."""
    steel, dark, white = flat("#cfd6d8", 0.25, 0.75), flat("#2f363b", 0.6), flat("#f4f5f2", 0.35)
    # lej na surowiec
    for x, y in ((0.12, 0.5), (0.12, 1.6), (1.12, 0.5), (1.12, 1.6)):
        g.box(x, y, 0, x + 0.07, y + 0.07, 1.25, steel)
    for z0, z1, q0, q1 in ((0.95, 1.7, 0.16, 0.62), (1.7, 1.92, 0.62, 0.62)):
        g.cyl(0.65, 1.08, z0, z1, q0, steel, q1, 26)
    for k in range(18):
        a, q = k * 2.4, 0.13 * (k % 4)
        ball(g, 0.65 + q * math.cos(a), 1.08 + q * math.sin(a), 1.92 + 0.03 * (k % 3), 0.1, flat(("#c9a05c", "#b98d4a", "#d8b26c")[k % 3], 0.85), 7)
    # komora smażenia i rozlewania
    g.box(1.35, 0.55, 0, 2.75, 1.7, 1.35, white)
    g.box(1.35, 0.54, 1.12, 2.75, 0.55, 1.26, flat(KEY, 0.45))
    g.box(1.5, 0.535, 0.5, 2.2, 0.55, 0.98, flat("#22303a", 0.15))
    g.box(1.56, 0.53, 0.56, 2.14, 0.536, 0.7 + 0.05 * math.sin(t * 2 * math.pi), glow("#ffb547", 1.6))
    g.box(2.32, 0.53, 0.6, 2.62, 0.55, 0.96, glow("#7fe0a0" if int(t * 4) % 2 else "#58b6d8", 1.3))
    for x in (1.7, 2.35):
        g.cyl(x, 1.25, 1.35, 1.95, 0.12, steel, n=16)
        g.cyl(x, 1.25, 1.95, 2.02, 0.17, dark, n=16)
    g.beam((1.2, 1.08, 1.0), (1.4, 1.08, 1.0), 0.3, steel)
    # taśma
    g.box(2.75, 0.62, 0.66, 4.95, 1.3, 0.74, dark)
    for y in (0.58, 1.3):
        g.box(2.75, y, 0.62, 4.95, y + 0.05, 0.8, steel)
    for x in (2.95, 3.85, 4.75):
        for y in (0.62, 1.24):
            g.box(x, y, 0, x + 0.06, y + 0.06, 0.64, steel)
    for k in range(6):
        x = 2.8 + ((k + t) % 6) * 0.36
        if x < 4.72:
            bag(g, x, 0.68, 0.74, 0.21, 0.13, 0.28, SNACK[k % 6] if k % 2 else "#e0402f")
            bottle(g, x + 0.1, 1.12, 0.74, 0.05, 0.34, SOFT[(k * 2) % 6], "#f4f4f0")
    # głowica pakująca
    g.box(3.2, 0.5, 1.4, 3.75, 1.42, 1.85, steel)
    g.box(3.2, 0.49, 1.55, 3.75, 0.5, 1.7, flat(KEY, 0.45))
    for x in (3.22, 3.68):
        g.box(x, 0.5, 0.7, x + 0.05, 0.56, 1.4, steel)
        g.box(x, 1.36, 0.7, x + 0.05, 1.42, 1.4, steel)
    d = 0.1 * abs(math.sin(t * math.pi))
    g.box(3.36, 0.72, 1.16 - d, 3.6, 1.2, 1.4, dark)


@machine(5, 2, 4)
def kiln(g, t):
    """Piec tunelowy: z jednej strony surowe płytki, z drugiej gotowe, w środku ogień."""
    steel, dark, brick = flat("#aeb7ba", 0.35, 0.6), flat("#2f363b", 0.6), mat("brick", "#b86a48")
    g.box(1.2, 0.3, 0.0, 3.7, 1.75, 1.5, brick)
    for x in (1.2, 2.4, 3.6):
        g.box(x - 0.03, 0.26, 0, x + 0.13, 1.79, 1.56, steel)
    g.box(1.15, 0.26, 1.5, 3.78, 1.79, 1.6, steel)
    g.box(1.35, 0.25, 1.3, 3.58, 0.27, 1.44, flat(KEY, 0.45))
    for k in range(4):  # wizjery z ogniem
        x = 1.5 + k * 0.52 + (0.12 if k > 1 else 0)
        g.box(x, 0.285, 0.72, x + 0.3, 0.3, 0.98, dark)
        g.box(x + 0.03, 0.28, 0.75, x + 0.27, 0.287, 0.95, glow("#ff9a3c" if (k + int(t * 4)) % 2 else "#ffb95e", 4))
    g.box(3.72, 0.56, 0.68, 3.79, 1.5, 1.05, glow("#ff8a30", 3))
    for x in (1.9, 3.0):
        g.cyl(x, 1.1, 1.6, 2.15, 0.16, steel, n=18)
        g.cyl(x, 1.1, 2.15, 2.22, 0.22, dark, n=18)
    for x0, x1 in ((0.05, 1.18), (3.8, 4.95)):  # rolki
        for y in (0.5, 1.5):
            g.box(x0, y, 0.52, x1, y + 0.06, 0.68, steel)
            for x in (x0 + 0.04, x1 - 0.1):
                g.box(x, y, 0, x + 0.06, y + 0.06, 0.52, steel)
        n = int((x1 - x0) / 0.14)
        for k in range(n):
            disc(g, x0 + 0.08 + k * 0.14, 0.55, 1.5, 0.62, 0.045, flat("#d5dadd", 0.25, 0.8), 10)
    for k in range(3):
        for x0, lo, hi, c in ((0.0, 0.05, 1.15, "#d8c8b0"), (3.8, 3.8, 4.92, GLAZE[(k + 1) % 4])):
            x = x0 + ((k + t) % 3) * 0.42
            if lo <= x and x + 0.34 <= hi:
                for y in (0.6, 1.05):
                    g.box(x, y, 0.67, x + 0.34, y + 0.38, 0.69, flat(c, 0.15 if x0 else 0.8))


# --- obrazki do okien gry -----------------------------------------------------------------------
@good
def chips(g):  # noqa: F811
    bag(g, -0.42, 0.02, 0, 0.44, 0.24, 0.66, "#e0402f")
    bag(g, 0.06, 0.1, 0, 0.36, 0.2, 0.52, "#f0b429")
    for x, y in ((-0.44, -0.2), (-0.24, -0.26), (-0.04, -0.2), (0.16, -0.28), (-0.34, -0.42), (-0.1, -0.44)):
        g.cyl(x, y, 0, 0.022, 0.088, flat("#f0c659", 0.6), n=18)
        g.cyl(x, y, 0.022, 0.024, 0.06, flat("#f7da86", 0.6), n=18)


@good
def drinks(g):  # noqa: F811
    for x, y, c in ((-0.3, 0.12, "#c0282a"), (-0.06, 0.16, "#e8862a"), (0.18, 0.12, "#3f9a4c")):
        bottle(g, x, y, 0, 0.105, 0.74, c, "#f4f4f0", n=28)
    for x, y, c in ((0.42, -0.02, "#2f79c0"), (0.2, -0.2, "#f0c63a")):
        can(g, x, y, 0, 0.1, 0.32, c, n=28)


@good
def sweets(g):  # noqa: F811
    jar(g, 0.2, 0.12, 0, 0.23, 0.56, ["#e0402f", "#f0c63a", "#58b0d8", "#7ab648", "#e7a9b8"])
    for k, c in enumerate(("#5a3524", "#8a2f3f", "#d9b64a")):
        g.box(-0.46, -0.14 + k * 0.012, k * 0.07, -0.02, 0.22, k * 0.07 + 0.06, flat(c, 0.35))
        g.box(-0.4, -0.145 + k * 0.012, k * 0.07 + 0.012, -0.1, -0.13 + k * 0.012, k * 0.07 + 0.05, flat("#f7ead0", 0.4))
    for i in range(4):
        for j in range(2):
            g.box(-0.42 + i * 0.098, -0.06 + j * 0.12, 0.2, -0.334 + i * 0.098, 0.05 + j * 0.12, 0.23, flat("#4a2a1c", 0.35))
    for x, y, c in ((-0.1, -0.28, "#e0402f"), (0.12, -0.32, "#3f9a4c"), (0.36, -0.26, "#f0b429")):
        ball(g, x, y, 0.055, 0.055, flat(c, 0.25), 16)
        for s in (-1, 1):
            g.cyl(x + s * 0.085, y, 0.02, 0.09, 0.01, flat(c, 0.35), 0.035, 10)


@good
def cosmetics(g):  # noqa: F811
    gold = flat("#c9a24a", 0.25, 0.7)
    g.box(-0.36, 0.02, 0, -0.06, 0.18, 0.4, flat("#e9b9c4", 0.06))
    g.box(-0.26, 0.06, 0.4, -0.16, 0.14, 0.54, gold)
    g.box(-0.31, 0.015, 0.12, -0.11, 0.02, 0.24, flat("#fff7ee", 0.4))
    bottle(g, 0.14, 0.12, 0, 0.1, 0.6, "#b7d3cf", "#ffffff", "#8a3f5c", n=28)
    g.cyl(0.4, 0.0, 0, 0.13, 0.13, flat("#ffffff", 0.2), n=32)
    g.cyl(0.4, 0.0, 0.13, 0.2, 0.135, gold, n=32)
    g.cyl(-0.02, -0.2, 0, 0.14, 0.045, flat("#23272b", 0.2), n=20)
    g.cyl(-0.02, -0.2, 0.14, 0.18, 0.038, gold, n=20)
    g.cyl(-0.02, -0.2, 0.18, 0.27, 0.032, flat("#c8283f", 0.3), 0.022, 20)


@good
def tiles(g):  # noqa: F811
    for k in range(5):
        g.box(-0.46, -0.1, k * 0.045, 0.08, 0.42, k * 0.045 + 0.038, flat(GLAZE[0], 0.15))
    slab(g, -0.36, 0.44, 0, 0.44, 0.8, [GLAZE[1], GLAZE[4], GLAZE[3]], 4)
    for x, y, c in ((0.16, -0.06, GLAZE[2]), (0.24, -0.34, GLAZE[1])):
        g.box(x, y, 0, x + 0.26, y + 0.26, 0.035, flat(c, 0.12))


@good
def planks(g):  # noqa: F811
    for q in range(4):
        for j in range(3):
            if q == 3 and j == 0:
                continue
            g.box(-0.62, -0.24 + j * 0.18, q * 0.085, 0.62, -0.07 + j * 0.18, q * 0.085 + 0.075, mat("wood", OAKS[(q + j) % 3]))
    for x in (-0.4, 0.3):
        g.box(x, -0.245, 0, x + 0.08, 0.3, 0.262, flat("#eef0ee", 0.3))


@good
def roofing(g):  # noqa: F811
    pantiles(g, -0.52, -0.3, 0.52, 0.4, 0.1, 0.62, "#b4502f", 5, 4)
    for x in (-0.48, 0.44):
        g.box(x, 0.32, 0, x + 0.05, 0.38, 0.56, mat("wood", "#b98a56"))
        g.box(x, -0.26, 0, x + 0.05, -0.2, 0.1, mat("wood", "#b98a56"))
