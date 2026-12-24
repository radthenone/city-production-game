"""Punkty, które wykupują firmy: sklepy, centra handlowe, siedziby i nowsze fabryki.

Elementy w kolorze KEY (szyldy, markizy, flagi) gra przemalowuje na barwy właściciela.
"""
import math

from kit import T, Wall, bush, cornice, flat_roof, gable, hip, lot, mat, parking, rooftop, tree, walls
from works import hall, heap, stack, tank, yard_edge

KEY = "#e000e0"
FRAME = "#f0ede6"
ITEMS = {}


def item(w=1, d=1, n=1, turns=2):
    def deco(fn):
        for k in range(n):
            ITEMS[fn.__name__ + (str(k + 1) if n > 1 else "")] = (w, d, "firm", fn, k, turns)
        return fn
    return deco


def key(rough=0.55):
    return mat("flat", KEY, rough)


def sign(W, u0, z0, u1, z1, out=0.35):
    """Szyld: płyta w barwach firmy z jasnym polem na napis."""
    h, w = z1 - z0, u1 - u0
    W.slab(u0, z0, u1, z1, out, key())
    W.slab(u0 + w * 0.12, z0 + h * 0.3, u1 - w * 0.12, z1 - h * 0.3, out + 0.06, mat("flat", "#f7f3ea", 0.5), out)


def flag(g, x, y, z, h=7.0):
    pole = mat("flat", "#d9dcdd", 0.35, 0.6)
    g.cyl(x, y, z, z + h, 0.09, pole, 0.06, 8)
    n = 5
    for i in range(n):  # lekko pofalowana
        a, b = i * 2.6 / n, (i + 1) * 2.6 / n
        ya, yb = y + 0.18 * math.sin(a * 2.6), y + 0.18 * math.sin(b * 2.6)
        g.quad([(x + a, ya, z + h - 1.75), (x + b, yb, z + h - 1.75), (x + b, yb, z + h - 0.1), (x + a, ya, z + h - 0.1)], key(0.8))


def pylon(g, x, y, h=11.0, w=3.4):
    """Wysoki znak reklamowy przy drodze."""
    g.box(x - 0.25, y - 0.25, 0, x + 0.25, y + 0.25, h, mat("flat", "#4a5054", 0.5))
    g.box(x - w / 2, y - 0.3, h - 3.2, x + w / 2, y + 0.3, h, key())
    g.box(x - w / 2 + 0.4, y - 0.36, h - 2.3, x + w / 2 - 0.4, y + 0.36, h - 0.9, mat("flat", "#f7f3ea", 0.5))


# --- handel ------------------------------------------------------------------------------
@item(1, 1, n=3)
def kiosk(g, k):
    """Mały sklep."""
    lot(g, 1, 1, "pave")
    b = (0.7, 1.9, 11.3, 10.8)
    wall = mat(*[("plaster", "#e9dfc8"), ("brick", "#a4694c"), ("siding", "#d7dcd8")][k])
    walls(g, b, 0, lambda W: W.shop(0, 4.2, [KEY], bay=5.3 if W.side in "SN" else 4.5, wall=wall, awning=1))
    z = 4.2
    if k == 1:
        walls(g, b, z, lambda W: W.windows(z, 3.0, 1, 2.3, wall, mat("flat", FRAME, 0.6), (1.2, 1.5), trim=mat("stone", "#cfc6b4")))
        z += 3.0
        gable(g, b, z, 2.6, mat("tiles", "#8c4a34"), wall, "x", 0.4)
        sign(Wall(g, b, "S"), 2.2, z - 0.6, 8.4, z + 1.0)
    else:
        flat_roof(g, b, z, wall, 0.8)
        rooftop(g, b, z, 1.4)
        sign(Wall(g, b, "S"), 2.2, z + 0.5, 8.4, z + 2.1, 0.2)
    if k == 2:
        for i in range(3):  # skrzynki przed sklepem
            g.box(1.6 + i * 1.5, 0.7, 0, 2.8 + i * 1.5, 1.4, 0.8, mat("wood", "#a5805a"), mat("flat", ["#b8442f", "#4d8a3c", "#d9a53a"][i], 0.9))
    for x in (1.0, 11.0):
        tree(g, x, 0.7, 4.0)


@item(4, 3)
def mall(g, k):
    """Centrum handlowe: szklana rotunda, dwa skrzydła, parking."""
    lot(g, 4, 3, "asphalt")
    white, grey = mat("seam", "#e3e4e2", 1.2), mat("seam", "#8f989c", 0.9)
    fr, gl = mat("flat", "#4a5358", 0.4), mat("glass", "#4d7486", 2)
    left, right = (1.5, 16, 20, 34.6), (28, 14.5, 46.8, 34.6)
    for b, m, h in ((left, white, 9.5), (right, grey, 11.5)):
        def side(W, m=m, h=h):
            W.quad(0, 0, W.w, h, m)
            if W.side in "SE":
                n = max(2, int(W.w / 4.6))
                for i in range(n):
                    u = W.w * i / n + 0.5
                    W.pane(u, 0.3, u + W.w / n - 1, 4.0, -0.05, fr, 3, 1, gl)
                W.slab(0, 4.4, W.w, 5.1, 0.9, key())
                sign(W, W.w * 0.2, 6.2, W.w * 0.8, 8.8)
        walls(g, b, 0, side)
        flat_roof(g, b, h, m, 0.9)
        rooftop(g, b, h, 1.7, True)
    mid = (20, 18, 28, 34.6)
    walls(g, mid, 0, lambda W: W.quad(0, 0, W.w, 9, white))
    flat_roof(g, mid, 9, white, 0.6)
    cx, cy, r = 24, 17.4, 6.2  # rotunda
    n = 28
    for i in range(n):
        a, b = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
        p = [(cx + r * math.cos(t), cy + r * math.sin(t)) for t in (a, b)]
        g.quad([(*p[0], 0), (*p[1], 0), (*p[1], 13), (*p[0], 13)], mat("curtain", "#2d5468", "#bcd9e6"), [(i * 1.4, 0), (i * 1.4 + 1.4, 0), (i * 1.4 + 1.4, 13), (i * 1.4, 13)])
        g.beam((*p[0], 0), (*p[0], 13), 0.16, fr)
        for z in (4.2, 8.6, 12.9):
            g.beam((*p[0], z), (*p[1], z), 0.22, fr)
    g.cyl(cx, cy, 13, 13.7, r + 0.5, key(), n=n)
    g.cyl(cx, cy, 13.7, 16.4, r * 0.94, mat("glass", "#7fa3b3", 2), 0.6, n)
    flag(g, cx, cy, 16.2, 6.5)
    g.box(20.5, 10, 0, 27.5, 11.4, 0.18, mat("pave", "#c2bbae"))
    parking(g, 1, 1, 18, 6.2, 0.8)
    parking(g, 1, 7.6, 18, 12.8, 0.7)
    parking(g, 30, 1, 46.5, 6.2, 0.8)
    parking(g, 30, 7.4, 46.5, 12.6, 0.65)
    for x, y in ((20, 2), (28.2, 2), (20, 7), (28.2, 7), (47.3, 13.4), (0.9, 14.4)):
        tree(g, x, y, 5.2, "linden")
    pylon(g, 24, 2.2)


@item(2, 2)
def carshop(g, k):
    """Salon samochodowy."""
    lot(g, 2, 2, "pave")
    b = (2, 9, 22.4, 22.6)
    white, fr = mat("seam", "#eceded", 1.4), mat("flat", "#3a4046", 0.4)
    gl = mat("glass", "#52788a", 2)

    def side(W):
        if W.side in "SE":
            n = max(3, round(W.w / 2.9))
            W.quad(0, 0, W.w, 0.3, white)
            for i in range(n):
                W.pane(W.w * i / n, 0.3, W.w * (i + 1) / n, 5.4, 0.12, fr, 1, 2, gl)
            W.slab(0, 5.4, W.w, 7.4, 0.8, key())
            W.slab(W.w * 0.3, 5.9, W.w * 0.7, 6.9, 0.86, mat("flat", "#f7f3ea", 0.5), 0.8)
        else:
            W.quad(0, 0, W.w, 7.4, white)
    walls(g, b, 0, side)
    flat_roof(g, b, 7.4, white, 0.5)
    rooftop(g, b, 7.4, 1.4)
    for i, c in enumerate(["#b3282d", "#e4e4e2", "#1f3f6b", "#24272b", "#d0a53a"]):
        g.model("town-car" if i % 2 else "compact-hatchback", 3.4 + i * 4.2, 4.6, 25, 1, 0.03, c)
    for x in (1, 8, 15, 23):
        flag(g, x, 1.0, 0, 6.4)


@item(2, 2)
def hq(g, k):
    """Siedziba firmy: biurowiec na cokole, logo na dachu, flagi."""
    lot(g, 2, 2, "pave")
    stone, fr = mat("stone", "#d9d2c3"), mat("flat", "#c4ccd0", 0.35, 0.5)
    base, t = (2, 4.4, 22, 22), (4.4, 7.4, 20.4, 20.8)
    walls(g, base, 0, lambda W: W.shop(0, 5.4, [KEY], bay=4.4, awning=0, wall=stone))
    cornice(g, base, 5.4, stone, 0.4, 0.5)
    flat_roof(g, base, 5.5, stone, 0.7)
    top = 5.5 + 3.7 * 9
    walls(g, t, 5.5, lambda W: W.curtain(5.5, top, mat("curtain", "#24455c", "#b9d3e2"), fr, 3.7, 1.6, 0.25))
    flat_roof(g, t, top, fr, 1.0)
    p = (7, 10.4, 17.8, 18)
    walls(g, p, top, lambda W: (W.quad(0, top, W.w, top + 5, mat("seam", "#aab2b6", 0.6)), sign(W, 0.4, top + 1.0, W.w - 0.4, top + 4.6, 0.4)))
    flat_roof(g, p, top + 5, mat("seam", "#aab2b6", 0.6), 0.4)
    g.cyl(12.4, 14, top + 5, top + 14, 0.16, mat("flat", "#d9dcdd", 0.4), 0.05, 8)
    for x in (4, 8, 16, 20):
        flag(g, x, 1.8, 0, 8)
    for x in (2, 22.4):
        tree(g, x, 2.2, 5.4, "linden")
    for x in (10.4, 11.6, 12.8, 14):
        bush(g, x, 2.6, 0.8)


# --- produkcja -----------------------------------------------------------------------------
@item(3, 3)
def dairy(g, k):
    """Farma mleczna."""
    lot(g, 3, 3)
    r = g.r
    g.rect(13, 0, 18, 18, 0.02, mat("soil", "#a08a68"))
    g.rect(3, 13.5, 33, 18.5, 0.025, mat("concrete", "#aaa598", 4.0, 4.0))
    white, wood = mat("siding", "#ebe7da"), mat("wood", "#7c5c3c")
    b = (3, 19, 24, 32)  # długa obora
    walls(g, b, 0, lambda W: (W.quad(0, 0, W.w, 1.2, mat("concrete", "#b3aea2", 4.0, 4.0)), W.hole(0, 1.2, W.w, 4.6, 0.5, 1.9, W.w - 0.5, 3.6, white, 0.2),
                              W.pane(0.5, 1.9, W.w - 0.5, 3.6, 0.2, wood, max(3, int(W.w / 2)), 1)))
    gable(g, b, 4.6, 4.0, mat("seam", "#5d7d8c", 0.6), white, "x", 0.8)
    W = Wall(g, b, "E")
    W.slab(4.4, 0, 8.6, 4.2, 0.12, mat("seam", "#5d7d8c", 0.5))
    for x in (7, 12, 17):  # wywietrzniki
        g.box(x, 24.8, 8.3, x + 1.6, 26.2, 9.6, white)
    h = (26, 21, 34, 30)
    pl = mat("plaster", "#efe6d2")
    walls(g, h, 0, lambda W: W.windows(0, 3.2, 1, 2.6, pl, mat("flat", FRAME, 0.6), (1.4, 1.5)))
    gable(g, h, 3.2, 2.6, mat("tiles", "#8c4a34"), pl, "y", 0.5)
    for x, y in ((27.5, 32.6), (31, 32.6)):
        tank(g, x, y, 1.4, 9.5, "#e4e7e7")
    for i in range(3):
        a = 21 + i * 4.2
        g.cyl(a, 16.4, 0.6, 2.6, 0.95, mat("seam", "#dfe3e4", 0.8), n=16)
    g.model("delivery-truck", 9, 15.6, 90, 1, 0.03, KEY)
    from kit import fence
    for a in ((0.8, 0.8, 12.4, 0.8), (12.4, 0.8, 12.4, 12.8), (0.8, 12.8, 12.4, 12.8), (0.8, 0.8, 0.8, 12.8), (18.6, 0.8, 35.2, 0.8), (35.2, 0.8, 35.2, 12.8), (18.6, 12.8, 35.2, 12.8), (18.6, 0.8, 18.6, 12.8)):
        fence(g, *a, 1.1, "#b59a78", 1.5)
    for x, y in ((1.4, 34.4), (12, 34.8), (22, 34.6), (35, 34), (1.2, 17)):
        tree(g, x, y, r.uniform(6, 8.5))


def pump(g, x, y, rot=0):
    """Kiwon."""
    m, y2 = mat("flat", "#a8452f", 0.5), mat("flat", "#2f3438", 0.5)
    g.box(x - 3.4, y - 1.1, 0, x + 3.4, y + 1.1, 0.5, mat("concrete", "#a9a59b", 4.0, 4.0))
    for s in (-0.7, 0.7):
        g.beam((x - 1.2, y + s, 0.5), (x, y + s * 0.4, 5.4), 0.28, m)
        g.beam((x + 1.2, y + s, 0.5), (x, y + s * 0.4, 5.4), 0.28, m)
    g.beam((x - 3.4, y, 4.7), (x + 3.2, y, 6.0), 0.55, m)
    g.beam((x + 3.2, y, 4.4), (x + 3.5, y, 6.7), 0.7, m)
    g.beam((x + 3.5, y, 0.4), (x + 3.5, y, 4.6), 0.12, y2)
    g.box(x - 3.6, y - 0.6, 0.5, x - 1.8, y + 0.6, 2.1, y2)
    for s in (-0.75, 0.75):
        g.beam((x - 2.8, y + s, 1.5), (x - 3.3, y + s, 4.7), 0.18, m)


@item(3, 3)
def oil(g, k):
    """Szyb naftowy: wieża, kiwony, zbiorniki."""
    lot(g, 3, 3, "gravel")
    m = mat("flat", "#c9cdcf", 0.45, 0.3)
    x, y, h, a = 11, 24, 30, 4.2
    n = 7
    for i in range(n):
        z0, z1 = 3 + (h - 3) * i / n, 3 + (h - 3) * (i + 1) / n
        w0, w1 = a * (1 - 0.72 * i / n), a * (1 - 0.72 * (i + 1) / n)
        c0 = [(x - w0, y - w0, z0), (x + w0, y - w0, z0), (x + w0, y + w0, z0), (x - w0, y + w0, z0)]
        c1 = [(x - w1, y - w1, z1), (x + w1, y - w1, z1), (x + w1, y + w1, z1), (x - w1, y + w1, z1)]
        for j in range(4):
            g.beam(c0[j], c1[j], 0.36, m)
            g.beam(c0[j], c1[(j + 1) % 4], 0.16, m)
            g.beam(c0[(j + 1) % 4], c1[j], 0.16, m)
            g.beam(c1[j], c1[(j + 1) % 4], 0.2, m)
    g.box(x - 5, y - 5, 0, x + 5, y + 5, 3, mat("seam", "#7b868b", 0.8), mat("flat", "#5c6468", 0.7))
    g.box(x - 1.6, y - 1.6, h, x + 1.6, y + 1.6, h + 1.6, key())
    pump(g, 8, 8)
    pump(g, 20, 8)
    for cx, cy, r, t in ((26, 29, 4.6, 7), (30.4, 19.4, 3.6, 7), (22.4, 19.6, 2.4, 5.5)):
        tank(g, cx, cy, r, t, "#d6d2c6")
        g.cyl(cx, cy, t - 1.5, t - 0.6, r + 0.05, key(), n=28)
    for p, q in (((20, 9.4, 0.5), (26, 9.4, 0.5)), ((26, 9.4, 0.5), (30, 16, 0.5)), ((8, 9.6, 0.5), (8, 14, 0.5)), ((8, 14, 0.5), (22, 17, 0.5))):
        g.beam(p, q, 0.3, mat("flat", "#8d9599", 0.4))
    o = (28, 3, 34, 9)
    walls(g, o, 0, lambda W: W.windows(0, 3, 1, 2, mat("seam", "#d9dbd6", 0.7), mat("flat", "#3a4046", 0.5), (1.2, 1.3)))
    flat_roof(g, o, 3, mat("seam", "#d9dbd6", 0.7), 0.3)
    parking(g, 17.5, 1, 26, 5.4, 0.5)
    yard_edge(g, 3, 3, (12, 18))


@item(4, 3)
def chem(g, k):
    """Zakład tworzyw: kolumny, rury, zbiorniki."""
    lot(g, 4, 3, "concrete")
    steel, pipe = mat("seam", "#c5cccf", 0.9), mat("flat", "#b8bfc2", 0.35, 0.5)
    hall(g, (2, 15, 20, 33), 8.5, mat("seam", "#c4cdd0", 0.7), None, "flat")
    b = (2, 6.4, 12, 13)
    walls(g, b, 0, lambda W: W.ribbon(0, 3.5, 3, mat("plaster", "#e6e4dc"), mat("flat", "#3a4046", 0.5), mat("glass", "#26343f", 1)))
    flat_roof(g, b, 10.5, mat("plaster", "#e6e4dc"), 0.7)
    rooftop(g, b, 10.5, 1)
    sign(Wall(g, b, "S"), 1.6, 10.6, 8.4, 12.8, 0.2)
    for i, (x, y, r, h) in enumerate(((25, 29, 1.5, 24), (29, 30, 1.1, 19), (32.6, 28.6, 1.9, 15), (24.6, 23.6, 1.0, 17))):
        g.cyl(x, y, 0, h, r, steel, n=22)
        g.cyl(x, y, h, h + r * 0.7, r, steel, r * 0.3, 22)
        for z in range(4, int(h), 5):
            g.cyl(x, y, z, z + 0.25, r + 0.7, mat("flat", "#6a7276", 0.5), n=22)
        g.cyl(x, y, h - 2.2, h - 1.2, r + 0.04, key(), n=22)
    for z in (5, 6.2, 7.4):  # estakada rur
        g.beam((20, 21 + z * 0.2, z), (44, 21 + z * 0.2, z), 0.42, pipe)
    for x in (23, 29, 35, 41):
        for y in (21.4, 23.2):
            g.beam((x, y, 0), (x, y, 8), 0.3, mat("flat", "#5c6468", 0.6))
    for x, y, h in ((25, 27.6, 9), (32.6, 26.8, 7), (39, 27, 6)):
        g.beam((x, 22.3, 6), (x, y, h), 0.35, pipe)
    for x, y in ((39, 29.6), (44.4, 29.6)):
        g.cyl(x, y, 0.8, 1.2, 0.9, pipe, n=16)
        for i in range(7):  # zbiorniki kuliste
            a, c = -math.pi / 2 + math.pi * i / 7, -math.pi / 2 + math.pi * (i + 1) / 7
            g.cyl(x, y, 3.6 + 2.5 * math.sin(a), 3.6 + 2.5 * math.sin(c), max(0.02, 2.5 * math.cos(a)), steel, max(0.02, 2.5 * math.cos(c)), 22)
    for i in range(3):
        tank(g, 27 + i * 7, 14.4, 2.7, 7.5, "#dfe2e1")
    stack(g, 21.6, 33.4, 27, 1.0, "#a7a39a")
    parking(g, 14, 1, 30, 5.6, 0.7)
    g.model("delivery-truck", 17, 10.4, 90, 1, 0.03, KEY)
    heap(g, 40, 6.6, 3.6, 2.2, "#dfe3e6")
    for x, y in ((1.4, 2), (5, 2), (9, 2), (46.4, 2)):
        tree(g, x, y, 6)
    yard_edge(g, 4, 3, (30, 37))


@item(3, 3)
def electro(g, k):
    """Fabryka telewizorów."""
    lot(g, 3, 3, "asphalt")
    white, fr = mat("seam", "#e6e7e4", 1.1), mat("flat", "#39434a", 0.4)
    b = (2.4, 14, 33.6, 33.4)

    def side(W):
        W.quad(0, 0, W.w, 9, white)
        W.slab(0, 6.9, W.w, 7.9, 0.1, key())
        if W.side == "E":
            for i in range(3):
                W.slab(2 + i * 6, 0, 6 + i * 6, 4.2, 0.1, mat("seam", "#8f989c", 0.4))
    walls(g, b, 0, side)
    flat_roof(g, b, 9, white, 0.8)
    rooftop(g, b, 9, 1.8, True)
    o = (4, 8, 21, 14)
    walls(g, o, 0, lambda W: W.curtain(0, 11, mat("curtain", "#28505f", "#b5d3dc"), fr, 3.6, 1.7, 0.15))
    flat_roof(g, o, 11, fr, 0.7)
    sign(Wall(g, o, "S"), 4, 8.2, 13, 10.6, 0.4)
    # antena i czasza na dachu
    g.beam((28, 28, 9), (28, 28, 21), 0.25, fr)
    for z in (15, 17, 19):
        g.beam((26.4, 28, z), (29.6, 28, z), 0.12, fr)
    g.cyl(24, 29.5, 9, 11.4, 0.25, fr, n=10)
    g.cyl(24, 29.5, 11.4, 12.8, 0.4, mat("flat", "#eef0f0", 0.5), 2.3, 24, mat("flat", "#cfd5d8", 0.6))
    parking(g, 2, 1.4, 21, 6.4, 0.75)
    g.model("delivery-truck", 25, 9.4, 0, 1, 0.03, KEY)
    g.model("delivery-truck", 30, 9.4, 0, 1, 0.03, KEY)
    for x, y in ((22.6, 2), (34.8, 2), (1.2, 8), (1.2, 12)):
        tree(g, x, y, 5.6)
    yard_edge(g, 3, 3, (24, 33))


@item(5, 4)
def carplant(g, k):
    """Fabryka samochodów: długa hala montażu, lakiernia, plac gotowych aut."""
    lot(g, 5, 4, "asphalt")
    wall, blue = mat("brick", "#a05b43"), mat("seam", "#c9d0d3", 0.9)
    hall(g, (2.5, 27, 46, 46), 9.5, wall, None, "saw")
    p = (46, 27, 57.6, 46)
    walls(g, p, 0, lambda W: (W.quad(0, 0, W.w, 13, blue), W.slab(0, 10.4, W.w, 11.8, 0.1, key())))
    flat_roof(g, p, 13, blue, 0.7)
    rooftop(g, p, 13, 1.7, True)
    o = (3, 18, 24, 27)
    walls(g, o, 0, lambda W: W.ribbon(0, 3.7, 3, mat("plaster", "#ebe7dc"), mat("flat", "#39434a", 0.5), mat("glass", "#2f4756", 1), 0.8, 2.1))
    flat_roof(g, o, 11.1, mat("plaster", "#ebe7dc"), 0.8)
    rooftop(g, o, 11.1, 1.2)
    sign(Wall(g, o, "S"), 4, 11.3, 17, 14.4, 0.3)
    stack(g, 50, 24, 30, 1.2)
    stack(g, 54.4, 24, 30, 1.2)
    paints = ["#b3282d", "#e4e4e2", "#1f3f6b", "#24272b", "#d0a53a", "#4f6f5a", "#b9bcc0"]
    g.rect(27, 2, 57, 21, 0.02, mat("concrete", "#a9a69e", 5.0, 5.0))
    for row in range(3):  # gotowe auta czekające na odbiór
        for i in range(10):
            if g.r.random() < 0.9:
                g.model(["town-car", "compact-hatchback", "family-minivan"][row], 29 + i * 2.8, 5.2 + row * 6.2, 180, 1, 0.03, paints[(i + row * 3) % 7])
    parking(g, 2, 2, 22, 7, 0.75)
    parking(g, 2, 9, 22, 14, 0.6)
    g.model("flatbed-delivery-lorry", 25, 12, 0, 1, 0.03, KEY)
    for x in (4, 11, 18):
        flag(g, x, 16, 0, 8)
    for x, y in ((1.2, 16), (24, 1.6), (58.6, 23), (58.8, 1.4)):
        tree(g, x, y, 6)
    yard_edge(g, 5, 4, (23, 28))


@item(3, 2)
def packer(g, k):
    """Pakowalnia: niska hala z rampami, przy których stoją ciężarówki."""
    lot(g, 3, 2, "asphalt")
    wall, base, dark = mat("seam", "#dfe2df", 0.6), mat("concrete", "#a9a59b", 3.0, 3.0), mat("flat", "#2b3033", 0.7)
    b = (2, 10.5, 34, 22.6)
    dock = mat("seam", "#8f989c", 0.35)

    def side(W):
        W.quad(0, 0, W.w, 1.3, base)
        W.quad(0, 1.3, W.w, 7.2, wall)
        W.slab(0, 5.6, W.w, 6.8, 0.1, key())
        if W.side == "S":
            for i in range(6):
                u = 2.4 + i * 5.2
                W.slab(u - 0.35, 1.0, u + 3.35, 4.9, 0.45, dark)
                W.slab(u, 1.2, u + 3.0, 4.6, 0.5, dock if i % 3 else mat("flat", "#15181a", 0.9), 0.45)
                W.slab(u - 0.2, 0.7, u + 0.15, 1.2, 0.6, dark)
                W.slab(u + 2.85, 0.7, u + 3.2, 1.2, 0.6, dark)
        elif W.side == "E":
            sign(W, 2.2, 2.4, 9.6, 5.0)
        else:
            for u in range(3, int(W.w) - 2, 5):
                W.slab(u, 3.2, u + 2.6, 4.6, 0.05, mat("glass", "#26343f", 1))
    walls(g, b, 0, side)
    flat_roof(g, b, 7.2, wall, 0.6)
    rooftop(g, b, 7.2, 0.9)
    tank(g, 31, 8.0, 1.1, 5.5, "#dfe4e6")
    white = mat("flat", "#d9d9d4", 0.8)
    for i in range(7):
        g.rect(1.9 + i * 5.2, 1.6, 2.05 + i * 5.2, 9.6, 0.03, white)
    g.model("boxy-delivery-van", 11.2, 6.4, 0, 1.15, 0.03, KEY)
    g.model("delivery-truck", 21.6, 6.2, 0, 1.1, 0.03, KEY)
    for x, y in ((28.4, 8.7), (29.3, 7.4)):
        g.model("material-pallet", x, y, 10, 1.1)
    for x in (1, 35):
        tree(g, x, 1.2, 5.5)
