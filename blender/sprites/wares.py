"""Nowsze towary: półki księgarni, zabawek i sportu, stoliki restauracji, pokoje hotelu, maszyny papierni i drukarni,
kartony i palety dopasowane do towaru oraz obrazki modeli do działu „Projekty” (`FORMS`).

Funkcje półek dostają zapełnienie `fill` jak w `shop.py`, a przód patrzy na -Y.
"""
import math

import store
from goods import ball, good
from kit import mat
from shop import SHELVES, carton, facings, flat, glow, gondola, pick, screen, shelf, thing, washer

KEY = "#e000e0"
HUES = ["#c0392b", "#2f6f9f", "#e0b040", "#3f8a5a", "#7a3f7a", "#e07a3a", "#efe6d2", "#2b3a4a"]
FORMS = {}


def form(fn):
    FORMS[fn.__name__] = fn
    return fn


# --- pojedyncze przedmioty -------------------------------------------------------------------
def upright(g, x, y, z, t, d, h, c, label="#f4eedd"):
    """Książka stojąca grzbietem do przodu."""
    g.box(x, y, z, x + t, y + d, z + h, flat(c, 0.55))
    g.box(x + t * 0.12, y + 0.004, z + h * 0.93, x + t * 0.88, y + d - 0.004, z + h + 0.002, flat("#f4eedd", 0.9))
    g.box(x - 0.001, y - 0.002, z + h * 0.6, x + t + 0.001, y, z + h * 0.78, flat(label, 0.6))


def book(g, x, y, z, w, d, h, c, page="#f4eedd"):
    """Leżąca książka, grzbiet z tyłu."""
    m = flat(c, 0.5)
    g.box(x, y, z, x + w, y + d, z + h * 0.15, m)
    g.box(x + w * 0.03, y + d * 0.04, z + h * 0.15, x + w * 0.97, y + d, z + h * 0.85, flat(page, 0.9))
    g.box(x, y, z + h * 0.85, x + w, y + d, z + h, m)
    g.box(x, y + d * 0.95, z, x + w, y + d, z + h, m)


def standing(g, x, y, z, w, h, c, art="#f4eedd", t=0.05):
    """Okładka zwrócona do klienta: ramka, plama koloru i pasek tytułu."""
    g.box(x, y, z, x + w, y + t, z + h, flat(c, 0.45))
    g.box(x + w * 0.1, y - 0.003, z + h * 0.72, x + w * 0.9, y, z + h * 0.88, flat("#f7f3ea", 0.5))
    g.box(x + w * 0.2, y - 0.003, z + h * 0.16, x + w * 0.8, y, z + h * 0.6, flat(art, 0.5))


def disc(g, x, y0, y1, z, q, m, n=20, hole=0.0):
    """Walec leżący wzdłuż osi y."""
    p = [(math.cos(2 * math.pi * i / n), math.sin(2 * math.pi * i / n)) for i in range(n)]
    for i in range(n):
        a, b = p[i], p[(i + 1) % n]
        g.quad([(x + q * a[0], y0, z + q * a[1]), (x + q * b[0], y0, z + q * b[1]), (x + q * b[0], y1, z + q * b[1]), (x + q * a[0], y1, z + q * a[1])], m)
        for y in (y0, y1):
            g.quad([(x + q * a[0], y, z + q * a[1]), (x + q * b[0], y, z + q * b[1]), (x + hole * b[0], y, z + hole * b[1]), (x + (hole or 1e-3) * a[0], y, z + (hole or 1e-3) * a[1])], m)


def roll(g, y, x0, x1, z, q, m, end=None, n=20):
    """Walec leżący wzdłuż osi x."""
    p = [(math.cos(2 * math.pi * i / n), math.sin(2 * math.pi * i / n)) for i in range(n)]
    for i in range(n):
        a, b = p[i], p[(i + 1) % n]
        g.quad([(x0, y + q * a[0], z + q * a[1]), (x0, y + q * b[0], z + q * b[1]), (x1, y + q * b[0], z + q * b[1]), (x1, y + q * a[0], z + q * a[1])], m)
        for x in (x0, x1):
            g.quad([(x, y + q * a[0], z + q * a[1]), (x, y + q * b[0], z + q * b[1]), (x, y, z), (x, y + 1e-3, z)], end or m)


def dumbbell(g, x, y, z, s=1.0, c="#23272b"):
    steel = flat("#c5cbce", 0.25, 0.8)
    roll(g, y, x - 0.16 * s, x + 0.16 * s, z + 0.07 * s, 0.016 * s, steel, n=10)
    for k in (-1, 1):
        roll(g, y, x + k * 0.13 * s - 0.035 * s, x + k * 0.13 * s + 0.035 * s, z + 0.07 * s, 0.07 * s, flat(c, 0.6), n=12)


def treadmill(g, x, y, c=KEY):
    """Bieżnia 0,8 na 1,7 m, konsola z tyłu."""
    dark, s = flat("#24292d", 0.6), flat("#aeb6bb", 0.3, 0.7)
    g.box(x, y, 0.06, x + 0.8, y + 1.5, 0.2, s)
    g.box(x + 0.1, y - 0.01, 0.2, x + 0.7, y + 1.45, 0.215, dark)
    g.box(x, y + 0.02, 0.2, x + 0.09, y + 1.45, 0.23, flat(c, 0.5))
    g.box(x + 0.71, y + 0.02, 0.2, x + 0.8, y + 1.45, 0.23, flat(c, 0.5))
    for k in (0.05, 0.75):
        g.beam((x + k, y + 1.4, 0.1), (x + k, y + 1.52, 1.25), 0.06, s)
        g.beam((x + k, y + 1.45, 0.95), (x + k, y + 0.95, 0.95), 0.05, dark)
    g.box(x + 0.02, y + 1.42, 1.18, x + 0.78, y + 1.54, 1.5, dark)
    g.box(x + 0.14, y + 1.41, 1.24, x + 0.66, y + 1.42, 1.46, glow("#6fc4e8", 1.2))


def bench_press(g, x, y, c=KEY):
    """Ławeczka ze sztangą."""
    s, dark = flat("#3a4046", 0.4, 0.5), flat("#23272b", 0.6)
    g.box(x + 0.4, y + 0.1, 0.4, x + 0.75, y + 1.3, 0.5, flat(c, 0.6))
    for k in (0.2, 1.15):
        g.beam((x + 0.57, y + k, 0), (x + 0.57, y + k, 0.4), 0.07, s)
        g.beam((x + 0.36, y + k, 0.03), (x + 0.79, y + k, 0.03), 0.06, s)
    for k in (0.24, 0.91):
        g.beam((x + k, y + 1.2, 0), (x + k, y + 1.2, 1.05), 0.06, s)
    roll(g, y + 1.16, x - 0.06, x + 1.21, 1.08, 0.018, flat("#d5dadd", 0.2, 0.9), n=8)
    for a in (0.02, 1.06):
        roll(g, y + 1.16, x + a, x + a + 0.07, 1.08, 0.22, dark, n=22)
        roll(g, y + 1.16, x + a + 0.075, x + a + 0.11, 1.08, 0.15, flat(c, 0.5), n=20)


def exercise_bike(g, x, y, c=KEY):
    """Rower stacjonarny, przodem w głąb."""
    s, dark = flat("#3a4046", 0.4, 0.4), flat("#23272b", 0.6)
    for k in (0.05, 1.0):
        g.beam((x - 0.25, y + k, 0.04), (x + 0.25, y + k, 0.04), 0.07, s)
    g.beam((x, y + 0.05, 0.05), (x, y + 1.0, 0.05), 0.07, s)
    g.box(x - 0.09, y + 0.55, 0.12, x + 0.09, y + 1.05, 0.62, flat(c, 0.45))
    g.beam((x, y + 0.45, 0.1), (x, y + 0.2, 0.85), 0.07, s)
    g.box(x - 0.13, y + 0.04, 0.84, x + 0.13, y + 0.36, 0.93, dark)
    g.beam((x, y + 0.85, 0.55), (x, y + 0.98, 1.15), 0.06, s)
    g.beam((x - 0.24, y + 0.86, 1.14), (x + 0.24, y + 0.86, 1.14), 0.045, dark)
    g.box(x - 0.12, y + 0.94, 1.16, x + 0.12, y + 0.98, 1.36, glow("#6fc4e8", 0.9))
    for k in (-1, 1):
        g.box(x + k * 0.16 - 0.05, y + 0.6 + k * 0.1, 0.24 + k * 0.08, x + k * 0.16 + 0.05, y + 0.8 + k * 0.1, 0.28 + k * 0.08, dark)


def vespa(g, x, y, c):
    """Skuter w stylu retro, przodem w lewo."""
    m, dark, steel = flat(c, 0.25), flat("#23272b", 0.6), flat("#d5dadd", 0.2, 0.9)
    for k in (-0.62, 0.56):
        disc(g, x + k, y - 0.055, y + 0.055, 0.2, 0.2, dark, 24)
        disc(g, x + k, y - 0.06, y + 0.06, 0.2, 0.1, steel, 18)
    ball(g, x + 0.45, y, 0.44, 0.3, m, 22, 0.62, 0.85)
    ball(g, x + 0.2, y, 0.42, 0.2, m, 20, 0.85, 0.95)
    g.box(x - 0.42, y - 0.15, 0.22, x + 0.2, y + 0.15, 0.29, m, dark)
    ball(g, x - 0.62, y, 0.32, 0.18, m, 20, 0.62, 0.8)
    g.quad([(x - 0.42, y - 0.2, 0.26), (x - 0.42, y + 0.2, 0.26), (x - 0.5, y + 0.17, 0.92), (x - 0.5, y - 0.17, 0.92)], m)
    g.quad([(x - 0.47, y + 0.2, 0.26), (x - 0.47, y - 0.2, 0.26), (x - 0.55, y - 0.17, 0.92), (x - 0.55, y + 0.17, 0.92)], m)
    g.beam((x - 0.5, y, 0.4), (x - 0.42, y, 1.02), 0.08, m)
    g.beam((x - 0.4, y - 0.3, 1.04), (x - 0.4, y + 0.3, 1.04), 0.045, dark)
    ball(g, x - 0.46, y, 1.02, 0.1, m, 16)
    ball(g, x - 0.54, y, 1.02, 0.06, flat("#fff6d8", 0.1), 14)
    for k in (-0.22, 0.22):
        g.beam((x - 0.4, y + k, 1.05), (x - 0.36, y + k * 1.3, 1.2), 0.02, steel)
        ball(g, x - 0.36, y + k * 1.3, 1.22, 0.05, steel, 12)
    g.box(x + 0.08, y - 0.14, 0.7, x + 0.68, y + 0.14, 0.79, flat("#5a3a28", 0.6))
    g.box(x + 0.7, y - 0.1, 0.5, x + 0.74, y + 0.1, 0.6, flat("#d8463a", 0.3))


def tent_bag(g, x, y, z, w, q, c):
    roll(g, y, x, x + w, z + q, q, flat(c, 0.8), flat("#2c3136", 0.8), 16)
    for k in (0.25, 0.75):
        roll(g, y, x + w * k - 0.015, x + w * k + 0.015, z + q, q * 1.04, flat("#23272b", 0.8), n=16)


def teddy(g, x, y, z, s, fur="#b07a45", bow=KEY):
    a, b, e = flat(fur, 0.95), flat("#e8cba0", 0.95), flat("#2b2320", 0.3)
    ball(g, x, y, z + 0.24 * s, 0.22 * s, a, 18, 0.9, 1.05)
    ball(g, x, y - 0.13 * s, z + 0.23 * s, 0.13 * s, b, 16, 0.7, 1.1)
    ball(g, x, y - 0.02 * s, z + 0.56 * s, 0.17 * s, a, 18)
    ball(g, x, y - 0.15 * s, z + 0.52 * s, 0.075 * s, b, 14)
    ball(g, x, y - 0.22 * s, z + 0.545 * s, 0.024 * s, e, 10)
    for k in (-1, 1):
        ball(g, x + k * 0.13 * s, y, z + 0.69 * s, 0.065 * s, a, 12, 0.6)
        ball(g, x + k * 0.06 * s, y - 0.16 * s, z + 0.6 * s, 0.02 * s, e, 8)
        ball(g, x + k * 0.22 * s, y - 0.07 * s, z + 0.32 * s, 0.08 * s, a, 12, 0.9, 1.4)
        ball(g, x + k * 0.13 * s, y - 0.24 * s, z + 0.08 * s, 0.09 * s, a, 12, 1.2, 0.9)
    g.box(x - 0.08 * s, y - 0.18 * s, z + 0.39 * s, x + 0.08 * s, y - 0.12 * s, z + 0.45 * s, flat(bow, 0.5))


def bricks(g, x, y, z, s, colors):
    """Zamek z klocków."""
    u = 0.12 * s
    spots = [(0, 0, 0), (1, 0, 0), (2, 0, 0), (3, 0, 0), (0, 0, 1), (3, 0, 1), (0, 0, 2), (3, 0, 2), (1, 0, 1), (0, 1, 0), (3, 1, 0), (3, 1, 1), (0, 1, 1)]
    for k, (i, j, h) in enumerate(spots):
        c = flat(colors[k % len(colors)], 0.35)
        a, b, t = x + (i - 2) * u, y + (j - 1) * u, z + h * u
        g.box(a, b, t, a + u * 0.98, b + u * 0.98, t + u * 0.97, c)
        g.cyl(a + u / 2, b + u / 2, t + u * 0.97, t + u * 1.15, u * 0.28, c, n=10)


def loco(g, x, y, z, s, c=KEY):
    """Drewniana lokomotywa z wagonikiem, przodem w lewo."""
    red, dark, wood = flat(c, 0.45), flat("#2b3036", 0.5), mat("wood", "#c99a5e")
    b = lambda x0, y0, z0, x1, y1, z1, m: g.box(x + x0 * s, y + y0 * s, z + z0 * s, x + x1 * s, y + y1 * s, z + z1 * s, m)
    b(-0.5, -0.12, 0.09, 0.02, 0.12, 0.15, wood)
    roll(g, y, x - 0.46 * s, x - 0.14 * s, z + 0.25 * s, 0.1 * s, red, flat("#e8b23a", 0.4), 18)
    b(-0.16, -0.12, 0.15, 0.02, 0.12, 0.4, red)
    b(-0.13, -0.125, 0.27, -0.01, 0.125, 0.36, flat("#bfe0ee", 0.2))
    b(-0.2, -0.15, 0.4, 0.06, 0.15, 0.44, dark)
    g.cyl(x - 0.38 * s, y, z + 0.33 * s, z + 0.47 * s, 0.035 * s, dark, 0.055 * s, 14)
    b(0.1, -0.12, 0.09, 0.5, 0.12, 0.15, wood)
    b(0.12, -0.11, 0.15, 0.48, 0.11, 0.26, flat("#3a86c8", 0.45))
    for k, h in enumerate(("#f0bd2e", "#48a860", "#e0483a")):
        b(0.14 + k * 0.11, -0.07, 0.26, 0.24 + k * 0.11, 0.05, 0.35, flat(h, 0.45))
    for k in (-0.4, -0.24, -0.06, 0.18, 0.42):
        for e in (-0.14, 0.12):
            disc(g, x + k * s, y + e * s, y + (e + 0.02) * s, z + 0.07 * s, 0.07 * s, dark, 16)


def seat(g, x, y, rot=0, c=None, s=1.0, z=0.0):
    g.model("dining-chair", x, y, rot, s, z, c)


# --- półki sklepowe -----------------------------------------------------------------------------
def spines(g, fill, tall=1.0):
    r = g.r

    def row(x0, x1, a, b, z, h, sg):
        x = x0
        while x < x1 - 0.07:
            t = r.uniform(0.025, 0.06)
            hh = min(h, r.uniform(0.19, 0.29) * tall)
            if fill < 1 and r.random() < 0.09:
                x += r.uniform(0.12, 0.3)
                continue
            if r.random() < 0.06 and x < x1 - 0.24:  # okładka przodem
                f = a if sg < 0 else b - 0.05
                standing(g, x, f, z, 0.17, hh, r.choice(HUES), r.choice(HUES))
                x += 0.19
                continue
            f = a if sg < 0 else b - 0.17
            upright(g, x, f, z, t, 0.17, hh, r.choice(HUES))
            x += t + 0.002
    return row


@shelf(2, 1)
def books(g, fill):
    """Drewniany regał z książkami z obu stron i nowościami na szczycie."""
    top = gondola(g, 2, 1, (0.14, 0.5, 0.86, 1.22), fill, [spines(g, fill)], True, back="#8a6238", steel="#a5794a")
    if fill > 0:
        for k in range(4 if fill >= 1 else 2):
            standing(g, 0.2 + k * 0.42, 0.4, top + 0.2, 0.2, 0.28, HUES[k], HUES[(k + 3) % 8])


@shelf(2, 1)
def games(g, fill):
    """Planszówki w płaskich pudłach, a na górze rozłożona plansza."""
    box = lambda x, y, z, look: carton(g, x, y, z, 0.29, 0.26, 0.075, pick(look, HUES), pick(look + 0.4, HUES), -1)

    def pile(x0, x1, a, b, z, h, sg):
        x = x0
        while x < x1 - 0.29:
            y = a if sg < 0 else b - 0.27
            for k in range(int(h / 0.08) if fill >= 1 else g.r.randint(0, 3)):
                look = g.r.random()
                box(x, y, z + k * 0.08, look)
                if sg > 0:
                    g.box(x + 0.04, y + 0.26, z + k * 0.08 + 0.02, x + 0.25, y + 0.263, z + k * 0.08 + 0.055, flat("#f7f3ea", 0.5))
            x += 0.32

    def face(x0, x1, a, b, z, h, sg):
        facings(g, x0, x1, a, b, z, h, fill, sg, lambda x, y, k: standing(g, x, y, z, 0.26, 0.28, pick(k, HUES), pick(k + 0.3, HUES), 0.08), 0.27)
    top = gondola(g, 2, 1, (0.16, 0.6, 1.02), fill, [pile, face, pile], True, back="#355a6a", steel="#f0ece0")
    if fill > 0:
        board(g, 1.0, 0.5, top + 0.21, 0.9)


def board(g, x, y, z, s, c="#2f6f5a"):
    """Rozłożona plansza z polami, pionkami i kostkami."""
    g.box(x - 0.4 * s, y - 0.3 * s, z, x + 0.4 * s, y + 0.3 * s, z + 0.02 * s, flat(c, 0.5))
    n = 0
    for i in range(8):
        for j in range(6):
            if i in (0, 7) or j in (0, 5):
                n += 1
                g.box(x + (-0.38 + i * 0.096) * s, y + (-0.28 + j * 0.095) * s, z + 0.02 * s, x + (-0.294 + i * 0.096) * s, y + (-0.195 + j * 0.095) * s, z + 0.026 * s, flat(["#f1e6c8", "#e0a53a", "#c0483a", "#5a9ac0"][n % 4], 0.5))
    for k, h in enumerate((KEY, "#f0bd2e", "#f7f3ea")):
        px, py = x + (-0.2 + k * 0.18) * s, y + (-0.08 + (k % 2) * 0.13) * s
        g.cyl(px, py, z + 0.02 * s, z + 0.12 * s, 0.032 * s, flat(h, 0.35), 0.012 * s, 14)
        ball(g, px, py, z + 0.135 * s, 0.024 * s, flat(h, 0.35), 12)
    for k in range(2):
        a, b = x + (0.12 + k * 0.09) * s, y - 0.12 * s
        g.box(a, b, z + 0.02 * s, a + 0.06 * s, b + 0.06 * s, z + 0.08 * s, flat("#f7f5ee", 0.3))
        g.box(a + 0.022 * s, b + 0.022 * s, z + 0.08 * s, a + 0.038 * s, b + 0.038 * s, z + 0.083 * s, flat("#23272b", 0.4))


@shelf(2, 1)
def notes(g, fill):
    """Artykuły papiernicze: zeszyty, kubki z ołówkami, segregatory."""
    r = g.r

    def pencils(x, y, z, look):
        g.cyl(x + 0.05, y + 0.05, z, z + 0.1, 0.045, flat(pick(look, HUES), 0.4), n=12)
        for k in range(5):
            a = k * 1.25
            g.beam((x + 0.05 + 0.02 * math.cos(a), y + 0.05 + 0.02 * math.sin(a), z + 0.05), (x + 0.05 + 0.045 * math.cos(a), y + 0.05 + 0.045 * math.sin(a), z + 0.21), 0.011, flat(HUES[k], 0.5))
    rows = [
        lambda x0, x1, a, b, z, h, sg: facings(g, x0, x1, a, b, z, h, fill, sg, lambda x, y, k: upright(g, x, y, z, 0.07, 0.24, 0.3, pick(k, HUES[:5])), 0.072),
        lambda x0, x1, a, b, z, h, sg: facings(g, x0, x1, a, b, z, h, fill, sg, lambda x, y, k: [book(g, x, y, z + q * 0.022, 0.18, 0.24, 0.02, pick(k + q * 0.0, HUES)) for q in range(7)], 0.19),
        lambda x0, x1, a, b, z, h, sg: facings(g, x0, x1, a, b, z, h, fill, sg, lambda x, y, k: pencils(x, y, z, k), 0.115),
    ]
    gondola(g, 2, 1, (0.17, 0.6, 1.0), fill, rows, True, back="#dfe9ea", steel="#fbfaf4")


PAINT = ["#c8322b", "#2a7f9e", "#e0a526", "#3d8b57", "#7a4f9a", "#e8e6df"]


@shelf(2, 1)
def scooters(g, fill):
    """Hulajnogi w rzędzie na podeście, kaski na półce."""
    g.box(0.02, 0.08, 0, 1.98, 0.94, 0.08, flat("#e4e6e5", 0.4), flat("#5a6468", 0.8))
    g.box(0.02, 0.88, 0.08, 1.98, 0.95, 1.7, flat("#dfe4e4", 0.6))
    g.box(0.06, 0.62, 1.22, 1.94, 0.88, 1.25, flat("#f7f5ee", 0.4))
    n = 5 if fill >= 1 else 2 if fill > 0 else 0
    for k in range(n):
        q = k if fill >= 1 else k * 3
        g.model("scooter", 0.26 + q * 0.37, 0.48, 90, 1.12, 0.08, PAINT[(k + g.r.randint(0, 5)) % 6])
        ball(g, 0.26 + q * 0.37, 0.76, 1.3, 0.12, flat(PAINT[(k + 2) % 6], 0.3), 14, 1.15, 0.8)
    g.box(0.3, 0.86, 1.72, 1.7, 0.93, 1.96, flat(KEY, 0.5))


@shelf(3, 2)
def mopeds(g, fill):
    """Skutery na podeście z tablicą."""
    g.box(0.04, 0.1, 0, 2.96, 1.94, 0.1, flat("#e9e7e0", 0.35), flat("#3a4248", 0.5))
    g.box(0.04, 0.09, 0.02, 2.96, 0.1, 0.08, glow("#fff0cc", 1.6))
    n = 3 if fill >= 1 else 1 if fill > 0 else 0
    s = g.r.randint(0, 5)
    for k in range(n):
        vespa(g, 0.95 + (k % 2) * 0.75, 0.35 + k * 0.5, PAINT[(k + s) % 6])
    g.beam((2.85, 1.85, 0.1), (2.85, 1.85, 1.3), 0.04, flat("#2c3136"))
    g.box(2.5, 1.83, 1.0, 2.95, 1.87, 1.5, flat(KEY, 0.5))


@shelf(3, 2)
def fitness(g, fill):
    """Bieżnia, rower stacjonarny i stojak z hantlami na gumowej macie."""
    dark, s = flat("#2b3036", 0.8), flat("#aeb6bb", 0.3, 0.7)
    g.box(0.03, 0.05, 0, 2.97, 1.96, 0.03, dark, flat("#454c52", 0.9))
    if fill > 0:
        treadmill(g, 0.16, 0.2, PAINT[g.r.randint(0, 3)])
    if fill >= 1:
        exercise_bike(g, 1.4, 0.5, PAINT[g.r.randint(0, 3)])
    for x in (1.85, 2.85):
        g.beam((x, 1.35, 0), (x, 1.55, 0.95), 0.05, s)
    for k, z in enumerate((0.3, 0.6, 0.88)):
        g.box(1.82, 1.2 + k * 0.07, z - 0.03, 2.88, 1.5 + k * 0.07, z, s)
        for i in range(3):
            if fill >= 1 or (fill > 0 and (i + k) % 2):
                dumbbell(g, 2.0 + i * 0.34, 1.33 + k * 0.07, z, 0.95, PAINT[k])
    if fill >= 1:
        ball(g, 2.4, 0.6, 0.36, 0.33, flat("#4f9ac0", 0.35), 22)
    g.box(1.9, 1.72, 1.1, 2.8, 1.76, 1.4, flat(KEY, 0.5))
    for x in (1.95, 2.75):
        g.beam((x, 1.74, 0), (x, 1.74, 1.1), 0.035, dark)


@shelf(4, 1)
def kayaks(g, fill):
    """Kajaki na trzech wspornikach i wiosła."""
    d = flat("#2f3438", 0.5)
    for x in (0.7, 3.3):
        g.box(x - 0.04, 0.86, 0, x + 0.04, 0.96, 2.05, d)
        g.box(x - 0.05, 0.1, 0, x + 0.05, 0.96, 0.06, d)
        for z in (0.2, 0.86, 1.52):
            g.box(x - 0.03, 0.12, z - 0.05, x + 0.03, 0.9, z, d)
    c = [PAINT[(g.r.randint(0, 5) + k) % 5] for k in range(3)]
    for k, z in enumerate((0.2, 0.86, 1.52)):
        if fill >= 1 or (fill > 0 and k == 1):
            g.model("lake-kayak", 2.0, 0.5, 90, 1.0, z, c[k])
    g.box(1.2, 0.88, 2.02, 2.8, 0.95, 2.25, flat(KEY, 0.5))


@shelf(3, 2)
def tents(g, fill):
    """Rozbity namiot na sztucznej trawie, obok worki z namiotami."""
    g.box(0.03, 0.05, 0, 2.97, 1.96, 0.04, flat("#5d8a3c", 0.95))
    dome = g.r.random() < 0.6
    if fill > 0:
        g.model("dome-tent" if dome else "canvas-ridge-tent", 1.02, 1.0, 0 if dome else 90, 0.63 if dome else 0.52, 0.04, PAINT[g.r.randint(0, 3)])
    for z in (0.1, 0.62, 1.14):
        g.box(2.1, 1.3, z - 0.03, 2.95, 1.9, z, mat("wood", "#b98a56"))
        for k in range(3):
            if fill >= 1 or (fill > 0 and k == 1):
                tent_bag(g, 2.16, 1.4 + k * 0.17, z, 0.72, 0.08, PAINT[(k + int(z * 3)) % 5])
    for x in (2.1, 2.92):
        g.box(x, 1.84, 0, x + 0.04, 1.9, 1.75, mat("wood", "#8a6238"))
    if fill >= 1:
        g.cyl(2.5, 0.6, 0.04, 0.3, 0.16, flat("#e0a526", 0.4), 0.1, 14)
        g.beam((2.2, 0.5, 0.1), (2.75, 0.75, 0.1), 0.07, mat("wood", "#7a5a3c"))
    g.box(2.12, 1.84, 1.5, 2.94, 1.9, 1.78, flat(KEY, 0.5))


@shelf(2, 2)
def meal(g, fill):
    """Stolik na cztery osoby: nakryty z jedzeniem, w połowie albo pusty."""
    g.model("dining-table", 1.0, 1.0, 0, 0.82)
    g.box(0.24, 0.62, 0.62, 1.76, 1.38, 0.635, flat("#f7f3ea", 0.9))
    g.box(0.8, 0.615, 0.6205, 1.2, 1.385, 0.638, flat(KEY, 0.9))
    for x, y, a in ((0.62, 0.36, 180), (1.38, 0.36, 180), (0.62, 1.64, 0), (1.38, 1.64, 0)):
        seat(g, x, y, a)
    g.cyl(1.0, 1.0, 0.638, 0.74, 0.03, flat("#dfe8ea", 0.2), n=12)
    ball(g, 1.0, 1.0, 0.79, 0.06, flat("#d8564a", 0.8), 10)
    seats = ((0.6, 0.78), (1.4, 1.22), (1.4, 0.78), (0.6, 1.22))
    for k, (x, y) in enumerate(seats):
        if fill <= 0 or (fill < 1 and k > 1):
            continue
        g.cyl(x, y, 0.637, 0.65, 0.13, flat("#ffffff", 0.25), n=22)
        if k == 0:
            g.cyl(x, y, 0.65, 0.665, 0.11, flat("#d9a24a", 0.8), n=20)
            for i in range(5):
                g.cyl(x + 0.06 * math.cos(i * 1.3), y + 0.06 * math.sin(i * 1.3), 0.665, 0.67, 0.022, flat("#b8322a", 0.6), n=8)
        elif k == 1:
            g.model("hamburger", x, y, 0, 1.6, 0.65)
        elif k == 2:
            for i in range(9):
                ball(g, x + 0.07 * math.cos(i * 2.4), y + 0.07 * math.sin(i * 2.4), 0.67, 0.03, flat(["#6fa83c", "#d23a2a", "#8fc25a"][i % 3], 0.8), 8)
        else:
            g.cyl(x, y, 0.65, 0.685, 0.1, flat("#c4502e", 0.4), 0.12, 20)
        dx = 0.2 if x < 1 else -0.2
        g.cyl(x + dx, y, 0.637, 0.74, 0.03, flat(["#c98a2a", "#a5263a", "#e8b84a", "#7fb0c0"][k], 0.15), 0.036, 12)


@shelf(3, 3)
def stay(g, fill):
    """Pokój hotelowy: łóżko, szafki z lampkami, dywan i ścianka; pełny ma gościa z walizką, pusty czeka na pościel."""
    g.box(0.05, 0.1, 0, 2.95, 2.95, 0.03, flat("#b9a58a", 0.95))
    g.box(0.05, 2.86, 0, 2.95, 2.96, 1.5, mat("wood", "#8a6644"))
    g.box(0.05, 2.85, 1.42, 2.95, 2.97, 1.5, flat(KEY, 0.5))
    g.box(0.05, 0.9, 0, 0.12, 2.9, 1.1, mat("wood", "#9a7450"))
    if fill > 0:
        g.model("hotel-king-bed", 1.5, 1.72, 0, 0.95, 0.03)
        g.box(0.62, 0.98, 0.6, 2.38, 1.32, 0.665, flat(KEY, 0.9))
        for x in (1.1, 1.9):  # ręczniki
            roll(g, 1.5, x - 0.14, x + 0.14, 0.71, 0.05, flat("#ffffff", 0.95), n=12)
    else:
        g.box(0.6, 0.7, 0.12, 2.4, 2.75, 0.32, mat("wood", "#7a5232"))
        g.box(0.63, 0.73, 0.32, 2.37, 2.72, 0.52, flat("#e6e2d8", 0.95))
        g.box(1.5, 0.9, 0.52, 2.2, 1.5, 0.62, flat("#c9d4d8", 0.95))
        g.box(1.4, 1.2, 0.6, 1.95, 1.75, 0.7, flat("#d8dfe0", 0.95))
    for x in (0.32, 2.68):
        g.model("bedside-table", x, 2.6, 0, 1.0, 0.03)
        g.model("table-lamp", x, 2.6, 0, 1.0, 0.58)
    if fill >= 1:
        g.model("spinner-suitcase", 2.62, 0.75, 20, 0.85, 0.03, "#2a7f9e")
        g.box(0.5, 0.35, 0.03, 0.62, 0.62, 0.09, flat("#ffffff", 0.9))
        g.box(0.7, 0.35, 0.03, 0.82, 0.62, 0.09, flat("#ffffff", 0.9))


# --- meble na wystawie: ten sam obrys co sofa z `shop.py`, inny komplet ------------------------
def corner(g, wall, floor="#a87d50"):
    g.box(0.04, 0.06, 0, 2.96, 1.96, 0.07, mat("wood", floor))
    g.box(0.04, 1.86, 0.07, 2.96, 1.94, 1.55, mat("plaster", wall))
    g.beam((2.84, 0.18, 0.07), (2.84, 0.18, 0.95), 0.03, flat("#2c3136"))
    g.box(2.68, 0.15, 0.72, 2.99, 0.18, 1.0, flat(KEY, 0.5))
    g.box(2.72, 0.143, 0.8, 2.95, 0.152, 0.92, flat("#ffffff", 0.5))


def show(name):
    def deco(fn):
        SHELVES["furniture~" + name] = (3, 2, fn)
        return fn
    return deco


@show("chairs")
def _chairs(g, fill):
    """Krzesła w kilku kolorach, stołki i fotel biurowy na schodkach."""
    corner(g, "#8a7f9a")
    g.box(0.2, 1.1, 0.07, 2.7, 1.84, 0.4, mat("wood", "#c39a66"))
    c = ["#c46a3f", None, "#2f5f6f", "#e0b040", "#7a3f5a", None]
    for k in range(4):
        if fill >= 1 or k % 2:
            seat(g, 0.5 + k * 0.62, 1.48, 180 + k * 8, c[k], 1.0, 0.4)
    if fill >= 1:
        for k in range(2):
            seat(g, 0.5 + k * 0.6, 0.62, 160 + k * 30, c[k + 4], 1.0, 0.08)
        g.model("bar-stool", 1.65, 0.6, 0, 1.0, 0.08)
    g.model("office-chair", 2.25, 0.66, 200, 1.0, 0.08)


@show("table")
def _table(g, fill):
    """Stół z czterema krzesłami i lampą."""
    corner(g, "#a9b79a")
    g.box(0.3, 0.2, 0.07, 2.5, 1.75, 0.082, flat("#c9b48a", 0.95))
    g.model("dining-table", 1.4, 1.0, 0, 1.0, 0.08)
    for x, y, a in ((0.95, 0.42, 180), (1.8, 0.42, 180), (0.95, 1.58, 0), (1.8, 1.58, 0)):
        if fill >= 1 or y < 1:
            seat(g, x, y, a, "#c8794a", 1.0, 0.08)
    g.cyl(1.4, 1.0, 0.83, 0.95, 0.08, flat("#e8e2d0", 0.4), 0.13, 16)
    for k in range(4):
        ball(g, 1.36 + 0.05 * math.cos(k * 1.6), 1.0 + 0.05 * math.sin(k * 1.6), 0.97, 0.045, flat(["#d23a2a", "#e3a03a", "#8fc25a"][k % 3], 0.5), 10)


@show("bed")
def _bed(g, fill):
    """Sypialnia: łóżko, szafka nocna i lampka."""
    corner(g, "#7f94a8")
    g.model("hotel-king-bed", 1.3, 1.02, 90, 0.8, 0.07)
    g.model("bedside-table", 2.55, 1.6, 0, 1.0, 0.07)
    g.model("table-lamp", 2.55, 1.6, 0, 1.0, 0.62)


@show("wardrobe")
def _wardrobe(g, fill):
    """Szafa, komoda i lustro."""
    corner(g, "#c9b9a2")
    g.model("wardrobe", 0.62, 1.52, 0, 0.95, 0.07)
    g.model("chest-of-drawers", 1.8, 1.55, 0, 1.0, 0.07)
    g.box(1.45, 1.82, 1.05, 2.15, 1.85, 1.5, flat("#dfe9ee", 0.05, 0.6))
    if fill >= 1:
        g.model("lounge-armchair", 1.2, 0.6, 150, 0.9, 0.07, "#6f8a5a")
        g.model("floor-houseplant", 2.5, 1.5, 0, 0.8, 0.07)


# --- maszyny ---------------------------------------------------------------------------------------
MACHINES = {}


def machine(w, d, frames=1):
    def deco(fn):
        MACHINES[fn.__name__] = (w, d, fn, frames)
        return fn
    return deco


@machine(5, 3, 4)
def papermaker(g, t):
    """Maszyna papiernicza: kadź z masą, rząd gorących walców i nawijana rola."""
    teal, steel, dark, paper = flat("#3f7f7a", 0.45, 0.2), flat("#c5cdd0", 0.25, 0.7), flat("#2b3136", 0.6), flat("#f7f4ea", 0.8)
    for y in (0.35, 2.45):
        g.box(0.1, y, 0, 4.9, y + 0.14, 0.32, teal)
        for k in range(6):
            g.box(0.2 + k * 0.9, y, 0.3, 0.34 + k * 0.9, y + 0.14, 1.35, teal)
        g.box(0.95, y, 1.3, 3.95, y + 0.14, 1.46, teal)
    g.box(0.9, 0.33, 1.36, 3.98, 0.35, 1.44, flat(KEY, 0.45))
    g.box(0.05, 0.5, 0.3, 0.85, 2.44, 1.25, steel, flat("#e9e4d2", 0.15))  # kadź
    for k in range(3):
        y = 0.8 + (k + t) * 0.45
        g.box(0.12, y, 1.25, 0.78, y + 0.12, 1.262, flat("#f7f4ea", 0.3))
    for k in range(6):  # walce na przemian wyżej i niżej, z kreską pokazującą obrót
        x, z = 1.2 + k * 0.48, 0.62 if k % 2 else 1.06
        disc(g, x, 0.5, 2.44, z, 0.23, paper if k % 3 else steel, 22)
        a = 2 * math.pi * (t + k * 0.3) / 2
        g.beam((x, 0.485, z), (x + 0.2 * math.cos(a), 0.485, z + 0.2 * math.sin(a)), 0.05, dark)
    disc(g, 4.4, 0.56, 2.38, 0.78, 0.5, paper, 30)
    disc(g, 4.4, 0.4, 2.54, 0.78, 0.08, dark, 14)
    g.box(4.02, 0.6, 1.1, 4.4, 2.34, 1.115, paper)
    g.box(4.7, 0.05, 0, 4.98, 0.3, 1.15, dark)
    g.box(4.72, 0.035, 0.8, 4.96, 0.05, 1.1, glow("#7fe0a0" if int(t * 4) % 2 else "#58b6d8", 1.3))


@machine(4, 2, 4)
def offset(g, t):
    """Maszyna drukarska: cztery wieże z farbami, arkusze i stos gotowych okładek."""
    body, dark, steel = flat("#e6e9e8", 0.35), flat("#2b3136", 0.5), flat("#b9c2c6", 0.3, 0.7)
    g.box(0.55, 0.35, 0, 3.35, 1.75, 0.35, dark)
    g.box(0.05, 0.45, 0, 0.6, 1.65, 0.12, mat("wood", "#b08c5e"))
    g.box(0.1, 0.5, 0.12, 0.56, 1.6, 0.75, flat("#fbf9f0", 0.9))
    for k, c in enumerate(("#29a8d8", "#d83a8a", "#f0c62e", "#33383d")):
        x = 0.7 + k * 0.66
        g.box(x, 0.35, 0.35, x + 0.52, 1.75, 1.3, body)
        g.box(x + 0.06, 0.45, 1.3, x + 0.46, 1.65, 1.42, flat(c, 0.3))
        g.box(x + 0.08, 0.338, 0.7, x + 0.44, 0.35, 1.15, flat(c, 0.4))
        z = 0.52
        disc(g, x + 0.26, 0.3, 0.352, z, 0.13, steel, 18)
        a = 2 * math.pi * (t + k * 0.2) / 2
        g.beam((x + 0.26, 0.29, z), (x + 0.26 + 0.11 * math.cos(a), 0.29, z + 0.11 * math.sin(a)), 0.035, dark)
        if k < 3:  # arkusz między wieżami
            g.box(x + 0.5, 0.55, 0.9, x + 0.68, 1.55, 0.91, flat("#fbf9f0", 0.8))
    g.box(0.66, 0.33, 0.37, 3.24, 0.352, 0.45, flat(KEY, 0.45))
    g.box(3.4, 0.45, 0, 3.95, 1.65, 0.12, mat("wood", "#b08c5e"))
    h = 0.62
    g.box(3.44, 0.5, 0.12, 3.9, 1.6, h, flat("#fbf9f0", 0.9))
    for i in range(2):
        for j in range(4):
            g.box(3.47 + i * 0.22, 0.54 + j * 0.265, h, 3.65 + i * 0.22, 0.77 + j * 0.265, h + 0.006, flat(HUES[(i * 3 + j) % 6], 0.45))
    s = 0.85 - t * 0.2
    g.box(3.3 + t * 0.12, 0.55, s, 3.72 + t * 0.12, 1.55, s + 0.01, flat("#e8b23a", 0.6))


@machine(3, 2)
def stove(g, t):
    """Kuchnia restauracji: palniki z garnkami, piekarnik, blat i okap."""
    steel, dark = flat("#c9d0d3", 0.28, 0.7), flat("#23282c", 0.5)
    g.box(0.05, 0.75, 0.08, 1.75, 1.7, 0.86, steel, dark)
    g.box(0.08, 0.78, 0, 1.72, 1.66, 0.08, dark)
    for k in range(2):
        x = 0.12 + k * 0.82
        g.box(x, 0.735, 0.2, x + 0.74, 0.75, 0.66, dark)
        g.box(x + 0.08, 0.728, 0.28, x + 0.66, 0.738, 0.54, glow("#ffb45a", 0.9))
        g.beam((x + 0.06, 0.71, 0.62), (x + 0.68, 0.71, 0.62), 0.03, steel)
        for i in range(3):
            disc(g, x + 0.18 + i * 0.19, 0.71, 0.75, 0.76, 0.03, dark, 10)
    pots = ((0.45, 1.05, 0.17, 0.22, "#c9d0d3", "#d9a24a"), (1.3, 1.05, 0.2, 0.09, "#2b3036", "#c4502e"), (0.45, 1.45, 0.14, 0.16, "#b5673a", "#f1e6c8"), (1.3, 1.45, 0.18, 0.28, "#c9d0d3", "#7fa83c"))
    for x, y, q, h, c, food in pots:
        g.cyl(x, y, 0.86, 0.875, q * 0.8, glow("#ff7a2a", 2.5), n=16)
        g.cyl(x, y, 0.88, 0.88 + h, q, flat(c, 0.3, 0.6), n=20, top=flat(food, 0.7))
        g.beam((x + q, y, 0.88 + h * 0.8), (x + q + 0.16, y - 0.05, 0.88 + h * 0.8), 0.03, dark)
    g.box(0.05, 1.7, 0, 2.95, 1.78, 1.9, flat("#e9ecec", 0.4))
    g.box(0.0, 0.85, 1.9, 1.8, 1.8, 2.15, steel)
    g.box(0.4, 1.2, 2.15, 1.4, 1.78, 2.5, steel)
    g.box(0.0, 0.84, 1.94, 1.8, 0.852, 2.1, flat(KEY, 0.45))
    g.model("stainless-prep-table", 2.38, 1.2, 0, 0.6)
    g.box(1.86, 0.8, 0, 2.92, 1.68, 0.86, steel)
    g.box(2.0, 0.9, 0.86, 2.45, 1.2, 0.89, mat("wood", "#c39a66"))
    for k in range(5):
        ball(g, 2.08 + k * 0.08, 1.02 + (k % 2) * 0.08, 0.92, 0.04, flat(["#d23a2a", "#6fa83c", "#e8862a"][k % 3], 0.6), 10)
    for k in range(4):
        g.cyl(2.72, 1.4, 0.86 + k * 0.02, 0.875 + k * 0.02, 0.14, flat("#ffffff", 0.3), n=18)


@machine(3, 1)
def laundry(g, t):
    """Pralnia hotelu: dwie pralki i regał z ręcznikami."""
    washer(g, 0.06, 0.25)
    washer(g, 0.72, 0.25, 0, "#d9dfe2")
    g.box(0.04, 0.24, 0.87, 1.36, 0.88, 0.91, mat("wood", "#c39a66"))
    g.model("laundry-basket", 0.35, 0.55, 0, 0.9, 0.91)
    wood = mat("wood", "#a5794a")
    for x in (1.48, 2.9):
        g.box(x, 0.35, 0, x + 0.05, 0.9, 1.7, wood)
    for k, z in enumerate((0.1, 0.55, 1.0, 1.45)):
        g.box(1.5, 0.36, z - 0.04, 2.93, 0.9, z, wood)
        for i in range(4):
            for j in range(4 if k < 3 else 2):
                g.box(1.58 + i * 0.33, 0.42, z + j * 0.075, 1.86 + i * 0.33, 0.85, z + 0.068 + j * 0.075, flat(KEY if (i + k) % 4 == 1 else ["#ffffff", "#f1ece0", "#d9e6ea"][(i + j) % 3], 0.95))


# --- magazyn: opakowanie zależy od towaru ---------------------------------------------------------
KRAFT, WHITE = "#bd9460", "#f1efe8"
BOXES = {  # towar -> (wymiary kartonu, kolor kartonu, kolor nadruku)
    "bread": ((0.4, 0.38, 0.2), "#c98a3c", "#f7e6c0"), "milk": ((0.2, 0.2, 0.26), "#f4f7f8", "#3a7fc0"), "spuds": ((0.4, 0.38, 0.26), "#a5794a", "#e8d9a0"), "greens": ((0.4, 0.38, 0.2), "#4f8a3c", "#d9e8b0"),
    "soap": ((0.27, 0.25, 0.27), "#3a9ac0", "#ffffff"), "toys": ((0.27, 0.38, 0.27), "#e8b830", "#d8463a"), "tools": ((0.4, 0.38, 0.18), "#3a4046", "#e07a26"), "tv": ((0.8, 0.19, 0.5), WHITE, "#2b3a5a"),
    "agd": ((0.4, 0.38, 0.52), WHITE, "#5a7a90"), "books": ((0.27, 0.25, 0.18), "#a5764a", "#f4eedd"), "games": ((0.4, 0.38, 0.13), "#355a8a", "#f0bd2e"), "notes": ((0.27, 0.25, 0.13), "#e4ecec", "#c0392b"),
    "scooters": ((0.4, 0.76, 0.18), KRAFT, "#3d8b57"), "fitness": ((0.8, 0.38, 0.18), "#33393e", "#e0a526"), "furniture": ((0.8, 0.13, 0.52), KRAFT, "#2f6f9f"),
}


LOOSE = {}  # towary układane po swojemu, a nie w kartonach


def goods_on(g, p, x0, y0, x1, y1, z, h):
    """Towar `p` ułożony na palecie o podanym obrysie."""
    r = g.r
    if p in LOOSE:
        return LOOSE[p](g, x0, y0, x1, y1, z, h)
    if p == "paper":
        q = min(h / 2, (x1 - x0) / 4)
        for k in range(2):
            disc(g, x0 + q + k * 2 * q, y0, y1, z + q, q * 0.98, flat("#f7f4ea", 0.85), 24)
            disc(g, x0 + q + k * 2 * q, y0 - 0.01, y0 + 0.01, z + q, q * 0.2, flat("#7a5a3a", 0.8), 12)
        if h > q * 3.6:
            disc(g, x0 + 2 * q, y0, y1, z + q * 2.72, q * 0.98, flat("#fbf9f0", 0.85), 24)
            disc(g, x0 + 2 * q, y0 - 0.01, y0 + 0.01, z + q * 2.72, q * 0.2, flat("#7a5a3a", 0.8), 12)
        return
    if p == "bikes":
        g.box(x0, y0, z, x1, y1, z + 0.03, flat(KRAFT, 0.9))
        for k in range(2):
            g.model("kid-s-bmx-bike", (x0 + x1) / 2, y0 + (y1 - y0) * (0.3 + 0.42 * k), 90, min(0.62, h / 0.9), z + 0.03, PAINT[r.randint(0, 3)])
        return
    if p == "mopeds":
        for x in (x0, x1 - 0.04):
            for y in (y0, y1 - 0.04):
                g.box(x, y, z, x + 0.04, y + 0.04, z + h * 0.95, mat("wood", "#b98a56"))
        g.model("delivery-moped", (x0 + x1) / 2, (y0 + y1) / 2, 90, min(0.44, h / 1.35), z, PAINT[r.randint(0, 3)])
        return
    if p == "kayaks":
        n = max(1, int(h / 0.27))
        for k in range(n):
            g.model("lake-kayak", (x0 + x1) / 2, (y0 + y1) / 2 + (0.16 if k % 2 else -0.16), 90, 0.27, z + (k // 2) * 0.18, PAINT[(k + r.randint(0, 1)) % 5])
        return
    if p == "tents":
        q = 0.085
        n = int((y1 - y0) / (2 * q))
        for j in range(max(1, int(h / (1.75 * q)))):
            for k in range(n - j % 2):
                tent_bag(g, x0 + 0.02, y0 + q + k * 2 * q + (j % 2) * q, z + j * 1.75 * q, x1 - x0 - 0.04, q * 0.96, PAINT[r.randint(0, 4)])
        return
    if p == "car":
        s = flat("#8f9aa2", 0.35, 0.8)
        for k in range(max(1, int(h / 0.3))):  # opony i części w skrzyni
            for i in range(2):
                g.cyl(x0 + (x1 - x0) * (0.27 + 0.46 * i), (y0 + y1) / 2, z + k * 0.17, z + 0.155 + k * 0.17, (x1 - x0) * 0.235, flat("#24272b", 0.9), n=22, top=s if k % 2 else flat("#1b1d20", 0.9))
        return
    (w, d, t), c, c2 = BOXES[p]
    nx, ny, nz = max(1, int((x1 - x0) / w + 0.05)), max(1, int((y1 - y0) / d + 0.05)), max(1, int(h / t + 0.05))
    a, b = (x1 - x0) / nx, (y1 - y0) / ny
    for q in range(nz):
        for i in range(nx):
            for j in range(ny):
                if nz > 1 and q == nz - 1 and r.random() < 0.18:
                    continue
                x, y, zz = x0 + i * a, y0 + j * b, z + q * t
                g.box(x, y, zz, x + a - 0.012, y + b - 0.012, zz + t - 0.008, flat(c, 0.75))
                g.box(x + a * 0.14, y - 0.004, zz + t * 0.22, x + a * 0.8, y, zz + t * 0.74, flat(c2, 0.6))
                g.box(x + a - 0.012, y + b * 0.14, zz + t * 0.22, x + a - 0.008, y + b * 0.8, zz + t * 0.74, flat(c2, 0.6))
                g.box(x + a * 0.4, y + 0.002, zz + t - 0.008, x + a * 0.56, y + b - 0.014, zz + t - 0.005, flat("#e6dcc4", 0.5))
    # jeden egzemplarz na wierzchu, żeby było widać, co jest w środku
    x, y, zz = (x0 + x1) / 2, (y0 + y1) / 2, z + nz * t - 0.01
    if h < 0.9 or p in ("tv", "agd", "bread", "milk", "spuds", "greens", "soap"):
        return
    if p == "toys":
        teddy(g, x, y, zz, 0.6)
    elif p == "furniture":
        seat(g, x, y, 200, "#c46a3f", 0.62, zz)
    elif p == "books":
        for k in range(3):
            book(g, x - 0.16, y - 0.12, zz + k * 0.045, 0.32, 0.24, 0.042, HUES[k])
    elif p == "games":
        board(g, x, y, zz, 0.7)
    elif p == "scooters":
        g.model("scooter", x, y, 0, 0.8, zz, PAINT[1])
    elif p == "fitness":
        dumbbell(g, x, y, zz, 1.6, PAINT[0])


PACKED = [*BOXES, "paper", "bikes", "mopeds", "kayaks", "tents", "car"]


def _pallet(p):
    def fn(g, fill):
        t = store.base(g, 0.08, 0.1, 0.92, 0.9)
        if fill:
            goods_on(g, p, 0.1, 0.12, 0.9, 0.88, t, 1.0 if fill >= 1 else 0.52)
    return fn


def _rack(p):
    def fn(g, fill):
        levels = (0.1, 0.92, 1.72)
        store.posts(g, levels[1:])
        full = {1: (0, 1, 2, 3, 4, 5), 0.5: (0, 3, 4), 0: ()}[fill]
        for k, (x, z) in enumerate((x, z) for z in levels for x in (0.12, 1.04)):
            if not full and k not in (0, 3):
                continue
            t = store.base(g, x, 0.12, x + 0.84, 0.88, z if z > 0.1 else 0)
            if k in full:
                goods_on(g, p, x + 0.02, 0.14, x + 0.82, 0.86, t, 0.54)
    return fn


for _p in PACKED:
    store.STORE[f"pallet_{_p}"] = (1, 1, _pallet(_p))
    # `rack_milk` to kany z farmy mlecznej, więc kartony mają inną nazwę
    store.STORE["rack_milkbox" if _p == "milk" else f"rack_{_p}"] = (2, 1, _rack(_p))
# drugi zestaw towaru na tych samych półkach: nazwa zmienia losowanie, więc na regale leży co innego
AGAIN = ("bread", "soap", "toys", "tools", "greens", "books", "games", "notes", "scooters", "mopeds", "kayaks", "tents", "fitness")
for _p in AGAIN:
    SHELVES[f"{_p}~b"] = SHELVES[_p]


# --- towary do okien gry --------------------------------------------------------------------------
@good
def paper(g):
    """Rola papieru i ryzy."""
    disc(g, -0.12, -0.2, 0.3, 0.26, 0.26, flat("#f7f4ea", 0.85), 34)
    disc(g, -0.12, -0.215, -0.19, 0.26, 0.06, flat("#7a5a3a", 0.8), 16)
    for k in range(4):
        g.box(0.2, -0.24, k * 0.07, 0.52, 0.0, k * 0.07 + 0.064, flat("#fbfaf4", 0.8))
        g.box(0.27, -0.243, k * 0.07, 0.33, 0.003, k * 0.07 + 0.065, flat("#2f6f9f", 0.6))


@good
def books(g):
    for k, (c, w) in enumerate((("#2f6f9f", 0.62), ("#c0392b", 0.56), ("#e0b040", 0.5), ("#3f8a5a", 0.54))):
        book(g, -0.34 + k * 0.015, -0.22, k * 0.105, w, 0.4, 0.1, c)
    standing(g, 0.3, 0.02, 0, 0.3, 0.44, "#7a3f7a", "#e0b040", 0.07)


@good
def games(g):
    g.box(-0.42, 0.06, 0, 0.42, 0.34, 0.5, flat("#2f5a8a", 0.45))
    g.box(-0.34, 0.056, 0.3, 0.34, 0.06, 0.43, flat("#f0bd2e", 0.5))
    g.box(-0.24, 0.056, 0.06, 0.24, 0.06, 0.26, flat("#d8563a", 0.5))
    board(g, 0, -0.26, 0, 1.0)


@good
def notes(g):
    for k in range(5):
        book(g, -0.36, -0.2, k * 0.045, 0.36, 0.44, 0.04, HUES[k])
    g.cyl(0.24, 0.04, 0, 0.24, 0.12, flat("#2a7f9e", 0.4), n=24)
    for k in range(7):
        a = k * 0.9
        g.beam((0.24 + 0.04 * math.cos(a), 0.04 + 0.04 * math.sin(a), 0.1), (0.24 + 0.12 * math.cos(a), 0.04 + 0.12 * math.sin(a), 0.52), 0.026, flat(HUES[k % 6], 0.5))


@good
def scooters(g):
    g.model("scooter", 0, 0, 0, 1.0, 0, "#3d8b57")


@good
def mopeds(g):
    vespa(g, 0, 0, "#c8322b")


@good
def fitness(g):
    dumbbell(g, -0.1, -0.16, 0, 1.7, "#c8322b")
    dumbbell(g, 0.12, 0.14, 0, 1.7, "#2b3036")
    for x, c in ((0.42, "#e0a526"),):
        ball(g, x, -0.1, 0.12, 0.12, flat(c, 0.4), 18)
        g.cyl(x, -0.1, 0.22, 0.3, 0.05, flat("#23272b", 0.5), 0.07, 14)


@good
def kayaks(g):
    g.model("lake-kayak", 0, 0.1, 75, 1.0, 0, "#e0a526")
    g.model("hoe-canoe-paddle", 0.1, -0.7, -15, 1.5)


@good
def tents(g):
    g.model("dome-tent", 0, 0, 0, 1.0, 0, "#3d8b57")
    tent_bag(g, 0.9, -1.5, 0, 0.9, 0.16, "#e0a526")


@good
def meal(g):
    """Talerz z obiadem i szklanka."""
    g.cyl(0, 0, 0, 0.03, 0.42, flat("#ffffff", 0.25), 0.46, 40)
    g.cyl(-0.12, 0.05, 0.03, 0.09, 0.2, flat("#c98a3c", 0.7), 0.17, 24)
    for k in range(12):
        a, q = k * 2.4, 0.03 * (k % 4)
        ball(g, 0.2 + q * math.cos(a), 0.12 + q * math.sin(a) + 0.04, 0.09, 0.05, flat(["#6fa83c", "#d23a2a", "#8fc25a", "#e8862a"][k % 4], 0.7), 12)
    for k in range(9):
        ball(g, 0.08 + 0.07 * math.cos(k * 1.9), -0.2 + 0.06 * math.sin(k * 1.9), 0.07, 0.045, flat("#ead9a0", 0.8), 12)
    g.cyl(0.56, 0.2, 0, 0.36, 0.08, flat("#e8a83a", 0.12), 0.1, 24)
    for x in (-0.58, -0.66):
        g.box(x, -0.25, 0, x + 0.03, 0.25, 0.015, flat("#d5dadd", 0.2, 0.9))


@good
def stay(g):
    g.model("hotel-king-bed", 0, 0, 0, 1.0)
    g.model("spinner-suitcase", 1.35, -0.8, 20, 1.0, 0, "#c8322b")


# --- projekty: obrazek każdej formy, purpura to kolor wybrany przez gracza ------------------------------
def _models(**list_):
    for n, parts in list_.items():
        FORMS[n] = lambda g, parts=parts: [g.model(*p) for p in parts]


_models(
    furniture_sofa=[("sofa", 0, 0, 0, 1.0, 0, KEY)],
    furniture_chair=[("dining-chair", -0.3, 0, 200, 1.0, 0, KEY), ("dining-chair", 0.35, 0.1, 160, 1.0, 0, KEY)],
    furniture_table=[("dining-table", 0, 0, 0, 1.0, 0, KEY), ("dining-chair", -0.4, -0.55, 180), ("dining-chair", 0.4, -0.55, 180)],
    furniture_bed=[("hotel-king-bed", 0, 0, 0, 1.0, 0, KEY)],
    bikes_city=[("city-bicycle", 0, 0, 90, 1.0, 0, KEY)],
    bikes_kids=[("kid-s-bmx-bike", 0, 0, 90, 1.0, 0, KEY)],
    bikes_trail=[("trail-bike-on-a", 0, 0, 0, 1.0, 0, KEY)],
    scooters_kick=[("scooter", 0, 0, 0, 1.0, 0, KEY)],
    mopeds_box=[("delivery-moped", 0, 0, 90, 1.0, 0, KEY)],
    kayaks_lake=[("lake-kayak", 0, 0, 75, 1.0, 0, KEY)],
    kayaks_sea=[("sea-kayak", 0, 0, 75, 1.0, 0, KEY)],
    kayaks_canoe=[("wooden-canoe", 0, 0, 75, 1.0, 0, KEY)],
    tents_dome=[("dome-tent", 0, 0, 0, 1.0, 0, KEY)],
    tents_ridge=[("canvas-ridge-tent", 0, 0, 30, 1.0, 0, KEY)],
    agd_microwave=[("microwave-oven", 0, 0, 0, 1.0, 0, KEY)],
    agd_coffee=[("espresso-machine", 0, 0, 0, 1.0, 0, KEY), ("coffee-cup", 0.5, -0.2, 0, 1.0)],
)


@form
def toys_teddy(g):
    teddy(g, 0, 0, 0, 1.0)


@form
def toys_bricks(g):
    bricks(g, 0, 0, 0, 1.0, [KEY, "#f0bd2e", "#3a86c8", KEY, "#48a860", "#f7f3ea"])


@form
def toys_train(g):
    loco(g, 0, 0, 0, 1.0)


@form
def toys_rocket(g):
    g.model("toy-rocket", 0, 0, 0, 1.0, 0, KEY)


@form
def bikes_electric(g):
    g.model("city-bicycle", 0, 0, 90, 1.0, 0, KEY)
    g.box(-0.2, -0.09, 0.4, 0.1, 0.09, 0.62, flat("#23272b", 0.4))
    g.box(-0.16, -0.097, 0.52, -0.04, -0.09, 0.57, glow("#7fe0a0", 1.5))


@form
def scooters_electric(g):
    g.model("scooter", 0, 0, 0, 1.0, 0, KEY)
    g.box(-0.16, -0.07, 0.1, 0.12, 0.07, 0.17, flat("#23272b", 0.4))
    g.box(-0.1, -0.075, 0.12, 0.04, -0.07, 0.15, glow("#7fe0a0", 1.5))


def tv_set(g, w, h, legs):
    dark = flat("#1b1e21", 0.3)
    g.box(-w / 2, -0.03, 0.14, w / 2, 0.05, 0.14 + h, flat(KEY, 0.35))
    g.box(-w / 2 + 0.03, -0.036, 0.17, w / 2 - 0.03, -0.03, 0.11 + h, dark)
    screen(g, -w / 2 + 0.05, -0.04, 0.19, w / 2 - 0.05, 0.09 + h, legs)
    g.box(-w * 0.2, -0.14, 0, w * 0.2, 0.14, 0.03, dark)
    g.box(-0.05, -0.02, 0.02, 0.05, 0.03, 0.16, dark)


FORMS["tv_small"] = lambda g: tv_set(g, 0.7, 0.46, 0)
FORMS["tv_wide"] = lambda g: tv_set(g, 1.25, 0.7, 1)


@form
def tv_cinema(g):
    tv_set(g, 1.7, 0.95, 2)
    for x in (-1.05, 1.05):
        g.box(x - 0.1, -0.12, 0, x + 0.1, 0.12, 0.95, flat("#1b1d20", 0.4))
        for z in (0.3, 0.65):
            disc(g, x, -0.13, -0.12, z, 0.075, flat("#6a7278", 0.4), 18)


@form
def agd_washer(g):
    washer(g, -0.3, -0.3, 0, KEY)


def novel(cover, art):
    def fn(g):
        for k in range(3):
            book(g, -0.42, -0.1 + k * 0.01, k * 0.09, 0.4, 0.3, 0.085, KEY if k % 2 == 0 else "#f4eedd")
        g.box(0.06, -0.02, 0, 0.42, 0.06, 0.52, flat(KEY, 0.45))
        g.box(0.075, -0.016, 0.01, 0.43, 0.052, 0.51, flat("#f4eedd", 0.9))
        g.box(0.06, -0.032, 0, 0.42, -0.02, 0.52, flat(KEY, 0.45))
        g.box(0.1, -0.036, 0.38, 0.38, -0.032, 0.46, flat("#fbf6e6", 0.5))
        art(g, 0.24, -0.037, 0.2)
    return fn


def _heart(g, x, y, z):
    disc(g, x, y, y + 0.004, z, 0.1, flat("#fbf6e6", 0.5), 28)
    disc(g, x, y - 0.003, y, z, 0.06, flat("#d8463a", 0.5), 24)


def _keyhole(g, x, y, z):
    g.box(x - 0.12, y, z - 0.13, x + 0.12, y + 0.004, z + 0.13, flat("#1f242a", 0.5))
    disc(g, x, y - 0.003, y, z + 0.04, 0.05, flat("#e8c04a", 0.5), 24)
    g.box(x - 0.022, y - 0.003, z - 0.09, x + 0.022, y, z + 0.03, flat("#e8c04a", 0.5))


def _sun(g, x, y, z):
    g.box(x - 0.13, y, z - 0.13, x + 0.13, y + 0.004, z + 0.13, flat("#8fd0ea", 0.5))
    disc(g, x + 0.03, y - 0.003, y, z + 0.03, 0.065, flat("#f6c630", 0.5), 24)
    g.box(x - 0.13, y - 0.004, z - 0.13, x + 0.13, y, z - 0.06, flat("#58a84a", 0.5))


def _photo(g, x, y, z):
    g.box(x - 0.14, y, z - 0.15, x + 0.14, y + 0.004, z + 0.14, flat("#dfe8ea", 0.4))
    for k, (h, c) in enumerate(((0.2, "#4a6a7a"), (0.13, "#7a9a8a"), (0.17, "#2f4a5a"), (0.09, "#b9a27a"))):
        g.box(x - 0.13 + k * 0.065, y - 0.003, z - 0.14, x - 0.07 + k * 0.065, y, z - 0.14 + h, flat(c, 0.5))


FORMS.update(books_novel=novel(KEY, _heart), books_crime=novel(KEY, _keyhole), books_kids=novel(KEY, _sun), books_album=novel(KEY, _photo))


def boxed(g, art, deep=0.2):
    g.box(-0.42, 0.1, 0, 0.42, 0.1 + deep, 0.55, flat(KEY, 0.45))
    g.box(-0.36, 0.095, 0.4, 0.36, 0.1, 0.5, flat("#fbf6e6", 0.5))
    g.box(-0.3, 0.095, 0.05, 0.3, 0.1, 0.36, flat(art, 0.5))


@form
def games_family(g):
    boxed(g, "#f0bd2e")
    board(g, 0, -0.28, 0, 1.0, "#3a7fb0")


@form
def games_strategy(g):
    boxed(g, "#5a4a3a", 0.3)
    for i in range(5):  # mapa z sześciokątów i zamki
        for j in range(3):
            x, y = -0.32 + i * 0.16, -0.42 + j * 0.15 + (i % 2) * 0.07
            g.cyl(x, y, 0, 0.03, 0.088, flat(["#6fa04a", "#d9b45a", "#8a8f94", "#4a8ab0"][(i * 2 + j) % 4], 0.6), n=6)
    for x, y, c in ((-0.16, -0.27, KEY), (0.16, -0.12, "#f7f3ea"), (0.32, -0.3, KEY)):
        g.box(x - 0.04, y - 0.04, 0.03, x + 0.04, y + 0.04, 0.14, flat(c, 0.4))
        g.cyl(x, y, 0.14, 0.21, 0.06, flat(c, 0.4), 0.005, 12)


@form
def games_cards(g):
    g.box(-0.4, 0.05, 0, -0.08, 0.2, 0.46, flat(KEY, 0.45))
    g.box(-0.35, 0.045, 0.1, -0.13, 0.05, 0.36, flat("#fbf6e6", 0.5))
    for k in range(5):
        x = -0.02 + k * 0.1
        g.box(x, -0.3 + k * 0.035, k * 0.006, x + 0.22, 0.02 + k * 0.035, k * 0.006 + 0.005, flat("#fbfaf4", 0.4))
        g.box(x + 0.05, -0.23 + k * 0.035, k * 0.006 + 0.005, x + 0.17, -0.05 + k * 0.035, k * 0.006 + 0.007, flat([KEY, "#23272b", "#f0bd2e", "#3a86c8", KEY][k], 0.5))


@form
def games_puzzle(g):
    boxed(g, "#5ab0d0", 0.12)
    r = g.r
    for i in range(6):
        for j in range(3):
            if (i, j) in ((5, 0), (2, 0), (4, 1)):
                continue
            x, y = -0.36 + i * 0.12, -0.42 + j * 0.12
            g.box(x, y, 0, x + 0.113, y + 0.113, 0.03, flat([KEY, "#5ab0d0", "#f0bd2e", "#6fa04a"][(i + j * 2) % 4], 0.5))
            g.cyl(x + 0.113, y + 0.056, 0.002, 0.031, 0.024, flat([KEY, "#5ab0d0", "#f0bd2e", "#6fa04a"][(i + j * 2) % 4], 0.5), n=12)


FORMS["mopeds_retro"] = lambda g: vespa(g, 0, 0, KEY)


@form
def mopeds_electric(g):
    vespa(g, 0, 0, KEY)
    g.box(-0.1, -0.18, 0.2, 0.2, 0.18, 0.31, flat("#23272b", 0.4))
    g.box(-0.04, -0.186, 0.23, 0.14, -0.18, 0.28, glow("#7fe0a0", 1.5))


@form
def furniture_wardrobe(g):
    wood = mat("wood", "#b98a56")
    g.box(-0.6, -0.3, 0.06, 0.6, 0.3, 2.0, wood)
    g.box(-0.57, -0.27, 0, 0.57, 0.27, 0.06, flat("#3a332c", 0.7))
    for x in (-0.57, 0.01):
        g.box(x, -0.325, 0.12, x + 0.56, -0.3, 1.94, flat(KEY, 0.45))
    for x in (-0.07, 0.05):
        g.box(x, -0.35, 0.95, x + 0.025, -0.325, 1.2, flat("#e8c04a", 0.3, 0.6))


@form
def agd_fridge(g):
    g.box(-0.32, -0.28, 0.05, 0.32, 0.32, 1.9, flat(KEY, 0.35))
    g.box(-0.3, -0.26, 0, 0.3, 0.3, 0.05, flat("#23272b", 0.6))
    for z0, z1 in ((0.08, 1.2), (1.23, 1.87)):
        g.box(-0.31, -0.32, z0, 0.31, -0.28, z1, flat(KEY, 0.3))
        g.box(0.2, -0.36, z0 + (0.6 if z0 < 1 else 0.08), 0.235, -0.32, z0 + (1.0 if z0 < 1 else 0.4), flat("#d5dadd", 0.2, 0.8))
    g.box(-0.16, -0.326, 0.78, 0.06, -0.32, 1.06, flat("#23272b", 0.2))
FORMS["fitness_treadmill"] = lambda g: treadmill(g, -0.4, -0.8)
FORMS["fitness_bike"] = lambda g: exercise_bike(g, 0, -0.5)
FORMS["fitness_bench"] = lambda g: bench_press(g, -0.57, -0.7)
FORMS["fitness_dumbbells"] = lambda g: [dumbbell(g, -0.2 + 0.2 * k, -0.25 + 0.25 * k, 0, 1.4, KEY if k % 2 == 0 else "#2b3036") for k in range(3)]


@form
def tents_family(g):
    g.model("dome-tent", -0.55, 0, 0, 1.0, 0, KEY)
    g.model("dome-tent", 1.15, 0.25, 0, 0.72, 0, KEY)


@form
def scooters_stunt(g):
    g.model("scooter", 0, 0, 0, 0.9, 0, KEY)
    g.quad([(0.4, -0.35, 0), (1.1, -0.35, 0.42), (1.1, 0.35, 0.42), (0.4, 0.35, 0)], mat("wood", "#c39a66"))
    g.quad([(1.1, -0.35, 0), (1.1, 0.35, 0), (1.1, 0.35, 0.42), (1.1, -0.35, 0.42)], mat("wood", "#a5794a"))
    g.quad([(0.4, -0.35, 0), (1.1, -0.35, 0), (1.1, -0.35, 0.42), (0.4, -0.35, 0)], mat("wood", "#a5794a"))
