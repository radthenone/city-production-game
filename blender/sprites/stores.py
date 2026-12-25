"""Zakład spożywczy, hala z materiałami budowlanymi i sklep budowlany. Purpurę gra maluje na kolor firmy."""
import math

from firms import KEY, item, key, sign
from kit import Wall, driveway, flat_roof, lot, mat, parking, rooftop, tree, walls
from leisure import flat
from works import hall, stack, yard_edge

CLAY = ("#b4502f", "#a34628")


def pallet(g, x, y, w=1.6, d=1.4):
    g.box(x, y, 0, x + w, y + d, 0.18, mat("wood", "#a5794a"))


def tile_stack(g, x, y, h=1.5, c="#c79a63"):
    pallet(g, x, y)
    n = round(h / 0.3)
    for k in range(n):
        g.box(x + 0.06, y + 0.06, 0.18 + k * 0.3, x + 1.54, y + 1.34, 0.45 + k * 0.3, flat(c, 0.85))
        g.box(x + 0.4, y + 0.02, 0.24 + k * 0.3, x + 1.2, y + 0.07, 0.4 + k * 0.3, flat("#f4efe2", 0.7))


def plank_stack(g, x, y, n=5, w=4.2):
    for u in (0.4, w - 0.7):
        g.box(x + u, y, 0, x + u + 0.3, y + 1.6, 0.2, mat("wood", "#7a5636"))
    for k in range(n):
        for j in range(4):
            g.box(x, y + j * 0.4, 0.2 + k * 0.26, x + w, y + j * 0.4 + 0.37, 0.43 + k * 0.26, mat("wood", ("#c79a63", "#b8895a", "#dcc29a")[(k + j) % 3]))
        for u in (0.8, w - 1.1):
            g.box(x + u, y - 0.02, 0.2 + k * 0.26, x + u + 0.22, y + 1.6, 0.44 + k * 0.26, flat("#eef0ee", 0.4))


def clay_stack(g, x, y, h=2, c=None):
    pallet(g, x, y)
    for k in range(h):
        z = 0.18 + k * 0.62
        for i in range(9):
            g.box(x + 0.06 + i * 0.165, y + 0.08, z, x + 0.18 + i * 0.165, y + 1.32, z + 0.56, flat(c or CLAY[k % 2], 0.65))


@item(3, 3)
def snackworks(g, k):
    """Zakład spożywczy: jasne hale, silosy, a na dachu wielka torba chipsów i butelka."""
    lot(g, 3, 3, "asphalt")
    driveway(g, 3)
    white, fr = mat("seam", "#f1efe8", 1.0), flat("#39434a", 0.4)
    b = (2.6, 18, 27, 33.4)

    def side(W):
        W.quad(0, 0, W.w, 9.2, white)
        W.slab(0, 7.4, W.w, 8.5, 0.12, key())
        if W.side in "SE":
            n = int(W.w / 2.4)
            for i in range(n):
                W.pane(0.8 + i * (W.w - 1.6) / n, 5.0, 0.8 + (i + 1) * (W.w - 1.6) / n, 6.6, -0.08, fr, 1, 1, mat("glass", "#6d9aa8", 2))
        if W.side == "S":
            for u in (12.6, 17.8):
                W.slab(u, 0, u + 4, 4.0, 0.1, mat("seam", "#8f989c", 0.4))
    walls(g, b, 0, side)
    flat_roof(g, b, 9.2, white, 0.8)
    rooftop(g, (12, 25, 27, 33.4), 9.2, 1.6, True)
    o = (2.6, 11, 12.4, 18)
    walls(g, o, 0, lambda W: W.curtain(0, 7.4, mat("curtain", "#2b5a50", "#bcd8cc"), fr, 3.7, 1.6, 0.15))
    flat_roof(g, o, 7.4, fr, 0.6)
    sign(Wall(g, o, "S"), 1.0, 5.0, 8.8, 7.2, 0.35)
    # torba i butelka na dachu biura
    foil, y0, y1 = flat("#d9dedd", 0.25, 0.6), 13.1, 15.7
    ring = [(0.0, 0.08), (0.12, 0.62), (0.3, 1.0), (0.7, 1.0), (0.88, 0.62), (1.0, 0.08)]
    mid, x0, x1, z0, h = 14.4, 3.8, 7.8, 8.2, 6.2
    for (a, p), (c, q) in zip(ring, ring[1:]):
        za, zb, pa, pb, m = z0 + a * h, z0 + c * h, p * 1.25, q * 1.25, foil if a == 0 or c == 1 else key(0.35)
        g.quad([(x0, mid - pa, za), (x1, mid - pa, za), (x1, mid - pb, zb), (x0, mid - pb, zb)], m)
        g.quad([(x1, mid + pa, za), (x0, mid + pa, za), (x0, mid + pb, zb), (x1, mid + pb, zb)], m)
        g.quad([(x1, mid - pa, za), (x1, mid + pa, za), (x1, mid + pb, zb), (x1, mid - pb, zb)], m)
        g.quad([(x0, mid + pa, za), (x0, mid - pa, za), (x0, mid - pb, zb), (x0, mid + pb, zb)], m)
    for y in (mid - 1.3, mid + 1.25):
        g.box(4.5, y, z0 + 2.4, 7.1, y + 0.05, z0 + 4.0, flat("#fbf3da", 0.5))
    g.box(4.2, mid - 0.2, 7.4, 7.4, mid + 0.2, z0 + 0.2, fr)
    g.cyl(10, 14.4, 7.6, 11.4, 1.0, flat("#e8862a", 0.2), n=22)
    g.cyl(10, 14.4, 11.4, 13, 1.0, flat("#e8862a", 0.2), 0.42, 22)
    g.cyl(10, 14.4, 13, 13.9, 0.46, flat("#f4f4f0", 0.4), n=18)
    g.cyl(10, 14.4, 8.7, 10.5, 1.04, flat("#fbf3da", 0.5), n=22)
    steel = flat("#c3ccce", 0.3, 0.6)
    for x, y in ((30.6, 31), (30.6, 26.6), (30.6, 22.2)):  # silosy na ziemniaki, zboże i cukier
        g.cyl(x, y, 1.6, 12.5, 1.9, steel, n=24)
        g.cyl(x, y, 12.5, 13.8, 1.9, steel, 0.4, 24)
        g.cyl(x, y, 0, 1.6, 0.5, steel, 1.9, 24)
        g.cyl(x, y, 9.6, 10.6, 1.95, key(), n=24)
        for a in range(4):
            u, v = x + 1.6 * math.cos(a * math.pi / 2 + 0.8), y + 1.6 * math.sin(a * math.pi / 2 + 0.8)
            g.beam((u, v, 0), (u, v, 2.4), 0.24, flat("#7f8d92", 0.4, 0.5))
    g.beam((30.6, 31, 14), (30.6, 22.2, 14), 0.5, steel)
    g.beam((30.6, 26.6, 14), (26, 26.6, 10.4), 0.5, steel)
    for i in range(8):  # skrzynie ziemniaków i zgrzewki przed bramą
        x, y, z = 23.6 + (i % 4) * 2.3, 10.4 + (i // 4) * 2.6, 0
        c = ("#a5794a", "#a5794a", "#2f79c0", "#e0402f")[i % 4]
        pallet(g, x, y, 1.9, 1.8)
        g.box(x + 0.08, y + 0.08, 0.18, x + 1.82, y + 1.72, 1.5 + (i % 3) * 0.3, flat(c, 0.8))
        if i % 4 < 2:
            for q in range(14):
                g.cyl(x + 0.3 + (q % 5) * 0.32, y + 0.36 + (q // 5) * 0.46, 1.45 + (i % 3) * 0.3, 1.72 + (i % 3) * 0.3, 0.18, flat(("#c9a05c", "#b98d4a")[q % 2], 0.9), 0.1, 8)
    parking(g, 2, 8, 12.4, 10.8, 0.7)
    for x, y in ((1.3, 13), (1.3, 17), (34.8, 9.4), (34.8, 18)):
        tree(g, x, y, 5.4)
    yard_edge(g, 3, 3)


@item(3, 3)
def buildhall(g, k):
    """Hala z materiałami budowlanymi: piec z kominem, wejście dla kupujących i plac pełen palet."""
    lot(g, 3, 3, "asphalt")
    driveway(g, 3)
    wall = mat("seam", "#e6ddc8", 1.0)
    b = (2.6, 20, 33.4, 33.4)
    hall(g, b, 8.5, wall, mat("seam", "#8a5a44", 0.6), "gable")
    Wall(g, b, "S").slab(0, 7.3, 30.8, 8.2, 0.14, key())
    stack(g, 30.8, 31, 21, 1.2)
    # salon sprzedaży: szkło, a nad wejściem kawałek prawdziwego dachu
    o, fr = (2.6, 12.6, 14.6, 20), flat("#39434a", 0.4)
    plaster = mat("plaster", "#f1ece0")

    def front(W):
        W.quad(0, 0, W.w, 6.7, plaster)
        if W.side in "SE":
            n = round(W.w / 2.6)
            for i in range(n):
                W.pane(0.4 + i * (W.w - 0.8) / n, 0.3, 0.4 + (i + 1) * (W.w - 0.8) / n, 4.2, -0.08, fr, 1, 2, mat("glass", "#5d8696", 2))
            W.slab(0, 4.4, W.w, 5.0, 0.5, key())
    walls(g, o, 0, front)
    sign(Wall(g, (2.6, 12.6, 14.6, 20), "S"), 1.2, 5.0, 10.8, 7.0, 0.35)
    x0, x1, clay = 2.2, 15, flat("#b4502f", 0.55)
    rows = 7
    for j in range(rows):
        ya, yb = 12.2 + j * 8 / rows, 12.2 + (j + 1.1) * 8 / rows
        za, zb = 6.7 + j * 3.4 / rows + 0.12, 6.7 + (j + 1.1) * 3.4 / rows
        for i in range(48):
            p = lambda q: 0.16 * abs(math.sin(math.pi * q / 4))
            xa, xb = x0 + (x1 - x0) * i / 48, x0 + (x1 - x0) * (i + 1) / 48
            g.quad([(xa, ya, za + p(i)), (xb, ya, za + p(i + 1)), (xb, yb, zb + p(i + 1)), (xa, yb, zb + p(i))], clay)
            g.quad([(xa, ya, za - 0.12), (xb, ya, za - 0.12), (xb, ya, za + p(i + 1)), (xa, ya, za + p(i))], flat("#7a3420", 0.7))
    for x in (2.6, 14.6):
        g.quad([(x, 12.6, 6.7), (x, 20, 6.7), (x, 20, 9.9), (x, 12.6, 6.8)], mat("plaster", "#f1ece0"))
    # plac: rzędy palet między alejkami
    for i in range(3):
        for j in range(2):
            tile_stack(g, 17.2 + i * 2.1, 14.6 + j * 2.4, 1.5 + 0.3 * ((i + j) % 2), ("#c79a63", "#e4ddd0", "#8fb0b8")[i])
            clay_stack(g, 24.2 + i * 2.1, 14.6 + j * 2.4, 2 + (i + j) % 2, "#4a5257" if i == 2 else None)
    for j in range(2):
        plank_stack(g, 17.4, 9.0 + j * 2.4, 5 - j)
        plank_stack(g, 23.0, 9.0 + j * 2.4, 4 + j)
    g.box(30.4, 8.4, 0, 33.8, 13.2, 0.2, mat("concrete", "#a9a498", 4.0, 4.0))
    for i, c in enumerate(("#8fb0b8", "#c26f4a", "#efece4")):  # tablice z wzorami płytek
        g.box(30.6 + i * 1.08, 12.6, 0.2, 31.56 + i * 1.08, 12.8, 3.4, flat(c, 0.3))
        for q in range(1, 5):
            g.box(30.6 + i * 1.08, 12.57, 0.2 + q * 0.64, 31.56 + i * 1.08, 12.6, 0.26 + q * 0.64, flat("#5b5f60", 0.8))
    parking(g, 2, 8, 14.4, 11.6, 0.6)
    for x, y in ((1.3, 14), (1.3, 18), (34.8, 17)):
        tree(g, x, y, 5.4)
    yard_edge(g, 3, 3)


@item(2, 2)
def buildstore(g, k):
    """Sklep budowlany: wysoka hala z żółtymi filarami, wielki młotek na dachu i towar przed wejściem."""
    lot(g, 2, 2, "pave")
    b = (1.8, 9.4, 22.2, 22.4)
    white, fr, sun = mat("seam", "#e9e4d6", 1.1), flat("#2f383d", 0.4), flat("#efb42c", 0.5)

    def side(W):
        W.quad(0, 0, W.w, 9.4, white)
        W.slab(0, 7.2, W.w, 9.0, 0.3, key())
        if W.side in "SE":
            n = max(3, round(W.w / 3.4))
            for i in range(n):
                W.pane(0.5 + i * (W.w - 1) / n, 0.2, 0.5 + (i + 1) * (W.w - 1) / n, 4.6, -0.08, fr, 2, 2, mat("glass", "#5d8696", 2))
            for i in range(n + 1):
                u = 0.1 + i * (W.w - 0.9) / n
                W.slab(u, 0, u + 0.7, 7.2, 0.4, sun)
    walls(g, b, 0, side)
    flat_roof(g, b, 9.4, white, 0.8)
    rooftop(g, (12, 14, 22, 22), 9.4, 1.4, True)
    sign(Wall(g, b, "S"), 4.6, 6.9, 15.8, 9.6, 0.75)
    # młotek na dachu
    wood, steel = mat("wood", "#c08a4a"), flat("#5f6b72", 0.35, 0.7)
    g.box(5.0, 12.2, 10.2, 9.0, 14.4, 10.6, fr)
    g.cyl(7, 13.3, 10.4, 16.2, 0.42, wood, 0.34, 16)
    g.box(6.3, 12.6, 15.0, 9.4, 14.0, 16.6, steel)
    g.cyl(9.7, 13.3, 15.0, 16.6, 0.8, steel, n=18)
    g.quad([(4.4, 12.6, 14.6), (6.3, 12.6, 15.0), (6.3, 12.6, 16.6), (4.4, 12.6, 15.9)], steel)
    g.quad([(4.4, 14.0, 14.6), (6.3, 14.0, 15.0), (6.3, 14.0, 16.6), (4.4, 14.0, 15.9)], steel)
    g.quad([(4.4, 12.6, 15.9), (6.3, 12.6, 16.6), (6.3, 14.0, 16.6), (4.4, 14.0, 15.9)], steel)
    g.quad([(4.4, 12.6, 14.6), (4.4, 14.0, 14.6), (4.4, 14.0, 15.9), (4.4, 12.6, 15.9)], steel)
    # wiata z towarem
    for x in (2.2, 9.6):
        g.box(x, 2.6, 0, x + 0.24, 2.84, 3.4, fr)
    g.box(1.8, 2.2, 3.4, 10.2, 9.4, 3.6, key())
    plank_stack(g, 2.4, 3.2, 6, 3.6)
    plank_stack(g, 2.4, 6.2, 4, 3.6)
    clay_stack(g, 7.4, 3.4, 3)
    tile_stack(g, 7.4, 6, 1.8, "#8fb0b8")
    clay_stack(g, 13.4, 5.6, 2, "#4a5257")
    tile_stack(g, 19.6, 5.4, 1.5)
    tile_stack(g, 19.6, 3.2, 1.2, "#e4ddd0")
    for i in range(3):  # taczki
        g.model("wheelbarrow", 13.2 + i * 1.7, 2.6, 10, 1.4)
    for x, y in ((22.7, 1.4), (1.2, 1.4), (17.6, 2)):
        tree(g, x, y, 4.6)
