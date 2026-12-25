"""Farma hodowlana, ubojnia, zakład mięsny, włókienniczy i odzieżowy oraz sklepy z mięsem i ubraniami.
Purpurę gra maluje na kolor firmy."""
import math

from firms import FRAME, KEY, item, key, sign
from kit import Wall, driveway, fence, flat_roof, gable, lot, mat, parking, rooftop, tree, walls
from leisure import flat
from stores import pallet
from works import hall, stack, yard_edge


def ball(g, x, y, z, r, m, n=16, k=1.0):
    """Kula spłaszczona do wysokości `k`."""
    p = [(math.sin(math.pi * i / 8) * r, -math.cos(math.pi * i / 8) * r * k) for i in range(9)]
    for (a, u), (b, v) in zip(p, p[1:]):
        g.cyl(x, y, z + u, z + v, max(a, 0.001), m, max(b, 0.001), n)


def tube(g, pts, q, m):
    """Gruba rura przez podane punkty."""
    for a, b in zip(pts, pts[1:]):
        g.beam(a, b, q * 2, m)
    for a in pts:
        ball(g, *a, q * 1.06, m, 10)


def big_sausage(g, x, y, z, w):
    """Pęto kiełbasy na dach: łuk z wiązaniami."""
    m = flat("#a5432c", 0.35)
    n = 14
    pts = [(x + w * math.cos(math.pi * (1.12 + 0.76 * k / n)), y, z + w * 0.75 + w * 0.75 * math.sin(math.pi * (1.12 + 0.76 * k / n))) for k in range(n + 1)]
    for a, b in zip(pts, pts[1:]):
        tube(g, [a, b], w * 0.17, m)
    for p, s in ((pts[0], -1), (pts[-1], 1)):
        ball(g, p[0] + s * 0.12 * w, y, p[2] + 0.1 * w, w * 0.13, m, 12)
        g.beam((p[0] + s * 0.16 * w, y, p[2] + 0.16 * w), (p[0] + s * 0.26 * w, y, p[2] + 0.3 * w), w * 0.06, flat("#efe0c0", 0.7))
    for k in (4, 7, 10):  # ślady grilla
        a = pts[k]
        g.beam((a[0] - w * 0.06, y - w * 0.165, a[2] - w * 0.09), (a[0] + w * 0.06, y - w * 0.165, a[2] + w * 0.09), w * 0.05, flat("#5a2216", 0.6))


def big_ham(g, x, y, z, s):
    ball(g, x, y, z + 1.5 * s, 1.5 * s, flat("#c96a5c", 0.35), 24, 0.9)
    g.cyl(x + 1.15 * s, y - 0.7 * s, z + 1.2 * s, z + 1.9 * s, 0.05, flat("#f0d9cc"), n=8)
    b = flat("#f4ead8", 0.5)
    g.beam((x - 1.0 * s, y, z + 2.1 * s), (x - 2.3 * s, y, z + 2.9 * s), 0.55 * s, b)
    for d in (-0.22, 0.22):
        ball(g, x - 2.4 * s, y + d * s, z + (2.98 + d) * s, 0.36 * s, b, 12)


def shirt(g, x, y, z, s, m, trim):
    """Wielka koszulka stojąca przodem do ulicy; (x, z) to środek dołu, grubość 0,7 m."""
    d = 0.35

    def plate(pts, mm, y0, y1):
        pts = [(x + a * s, z + b * s) for a, b in pts]
        for q, o in ((y0, 1), (y1, -1)):
            for a, b in zip(pts[1:], pts[2:]):
                t = [(pts[0][0], q, pts[0][1]), (a[0], q, a[1]), (b[0], q, b[1])][::o]
                g.quad(t, mm)
        for a, b in zip(pts, pts[1:] + pts[:1]):
            g.quad([(b[0], y0, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1]), (a[0], y0, a[1])], mm)
    plate([(-1.1, 0), (1.1, 0), (1.15, 3.2), (-1.15, 3.2)], m, y - d, y + d)
    plate([(1.1, 1.9), (2.2, 1.45), (2.6, 2.2), (1.15, 3.2)], m, y - d, y + d)
    plate([(-1.15, 3.2), (-2.6, 2.2), (-2.2, 1.45), (-1.1, 1.9)], m, y - d, y + d)
    plate([(-0.55, 3.21), (-0.3, 2.8), (0.3, 2.8), (0.55, 3.21)], trim, y - d - 0.05, y + d + 0.05)
    plate([(-0.62, 1.35), (0.62, 1.35), (0.62, 2.15), (-0.62, 2.15)], trim, y - d - 0.05, y - d)


def crates(g, x, y, colors, n=4, gap=2.3, h=1.4, fill=None):
    for i in range(n):
        u, hh = x + i * gap, h + 0.35 * (i % 2)
        pallet(g, u, y, 1.9, 1.7)
        c = flat(colors[i % len(colors)], 0.8)
        for q in range(round(hh / 0.45)):
            g.box(u + 0.08, y + 0.08, 0.18 + q * 0.45, u + 1.82, y + 1.62, 0.58 + q * 0.45, c)
        if fill:
            fill(u + 0.95, y + 0.85, 0.18 + round(hh / 0.45) * 0.45, i)


@item(3, 3)
def ranch(g, k):
    """Farma hodowlana: czerwona stodoła z łukowym dachem, silosy, chlewnia i wybiegi z przodu."""
    lot(g, 3, 3)
    r = g.r
    g.rect(2, 13.2, 34, 19, 0.005, mat("concrete", "#aaa598", 4.0, 4.0))
    driveway(g, 3, 16, 3, 27, 2.2)
    red, white, roof = mat("siding", "#a5382c"), flat("#f1ece0", 0.7), mat("seam", "#6d7479", 0.6)
    x0, y0, x1, y1 = b = (3, 20, 16, 32.6)

    def side(W):
        W.quad(0, 0, W.w, 4.6, red)
        for u in (0, W.w - 0.3):
            W.slab(u, 0, u + 0.3, 4.6, 0.06, white)
        if W.side in "SE":
            c = W.w / 2
            W.slab(c - 2.3, 0, c + 2.3, 4.2, 0.1, mat("wood", "#7c2a20"))
            for a in (c - 2.3, c - 0.1, c + 2.1):
                W.slab(a, 0, a + 0.2, 4.2, 0.18, white, 0.1)
            for z in (0, 2.0, 4.0):
                W.slab(c - 2.3, z, c + 2.3, z + 0.2, 0.18, white, 0.1)
            for u in (c - 4.6, c + 3.4):
                W.pane(u, 1.7, u + 1.2, 3.1, -0.06, white, 2, 2)
    walls(g, b, 0, side)
    # dach łamany: strome boki i łagodny szczyt
    c, o = (y0 + y1) / 2, 0.6
    prof = [(y0 - o, 4.3), (y0 + 2.2, 8.2), (c, 10.3), (y1 - 2.2, 8.2), (y1 + o, 4.3)]
    for (a, p), (d, q) in zip(prof, prof[1:]):
        g.quad([(x0 - o, a, p), (x1 + o, a, p), (x1 + o, d, q), (x0 - o, d, q)], roof)
        for x in (x0 - o, x1 + o):
            g.beam((x, a, p - 0.12), (x, d, q - 0.12), 0.28, white)
    for x in (x0, x1):
        g.quad([(x, y0, 4.5), (x, y1, 4.5), (x, y1 - 2.2, 8.1), (x, y0 + 2.2, 8.1)], red)
        g.quad([(x, y0 + 2.2, 8.1), (x, y1 - 2.2, 8.1), (x, c, 10.2)], red)
    W = Wall(g, b, "E")
    W.slab(W.w / 2 - 1.1, 5.4, W.w / 2 + 1.1, 7.6, 0.15, white)
    W.slab(W.w / 2 - 0.85, 5.65, W.w / 2 + 0.85, 7.35, 0.22, mat("wood", "#4f3326"), 0.15)
    g.box(8, c - 0.8, 9.8, 9.6, c + 0.8, 11.4, white)
    gable(g, (8, c - 0.8, 9.6, c + 0.8), 11.4, 0.9, roof, white, "x", 0.25)
    # chlewnia i owczarnia: niski długi budynek z otwartym frontem
    n = (18, 24.4, 33.6, 32.6)
    pl = mat("plaster", "#e9e0cc")
    walls(g, n, 0, lambda W: (W.quad(0, 0, W.w, 1.1, mat("concrete", "#b3aea2", 4.0, 4.0)), W.hole(0, 1.1, W.w, 3.8, 0.4, 1.5, W.w - 0.4, 3.0, pl, 0.2),
                              W.pane(0.4, 1.5, W.w - 0.4, 3.0, 0.2, mat("wood", "#7c5c3c"), max(3, int(W.w / 1.8)), 1)))
    gable(g, n, 3.8, 2.6, mat("tiles", "#8c4a34"), pl, "x", 0.6)
    Wall(g, n, "S").slab(5.6, 0, 9.0, 3.3, 0.1, red)
    for x in (20.5, 25, 29.5):
        g.box(x, 28, 5.9, x + 1.2, 29, 7.2, white)
    for x, y, h in ((18.8, 22.2, 11), (22.4, 22.2, 9)):  # silosy na paszę
        g.cyl(x, y, 1.4, h, 1.45, mat("seam", "#dfe4e4", 0.6), n=24)
        g.cyl(x, y, h, h + 1.0, 1.45, mat("seam", "#b9c2c4", 0.6), 0.25, 24)
        g.cyl(x, y, 0, 1.4, 0.5, flat("#7f8d92", 0.4, 0.5), 1.45, 20)
        g.cyl(x, y, h - 2.2, h - 1.3, 1.5, key(), n=24)
    straw = mat("soil", "#d2b35f")
    for i in range(5):  # bele słomy pod ścianą
        g.beam((26.6 + (i % 3) * 2.2 + (i // 3) * 1.1, 21.6, 0.85 + (i // 3) * 1.35), (28.2 + (i % 3) * 2.2 + (i // 3) * 1.1, 21.6, 0.85 + (i // 3) * 1.35), 1.4, straw)
    for a in ((0.8, 0.8, 13.8, 0.8), (13.8, 0.8, 13.8, 12.8), (0.8, 12.8, 13.8, 12.8), (0.8, 0.8, 0.8, 12.8), (22.2, 0.8, 35.2, 0.8), (35.2, 0.8, 35.2, 12.8), (22.2, 12.8, 35.2, 12.8), (22.2, 0.8, 22.2, 12.8)):
        fence(g, *a, 1.1, "#f1ece0", 1.5)
    for x, y in ((1.3, 34.6), (17, 34.8), (27, 34.8), (35, 34.4), (1.2, 17.4), (35, 18.6)):
        tree(g, x, y, r.uniform(6, 8.5))


@item(3, 3)
def abattoir(g, k):
    """Ubojnia: biała chłodnia, rampa dla zwierząt z zagrodami i wielka szynka na dachu."""
    lot(g, 3, 3, "asphalt")
    driveway(g, 3)
    white, fr, conc = mat("seam", "#eef0ee", 1.0), flat("#39434a", 0.4), mat("concrete", "#aaa598", 4.0, 4.0)
    b = (2.6, 19, 23, 33.4)

    def side(W):
        W.quad(0, 0, W.w, 7.8, white)
        W.slab(0, 6.2, W.w, 7.2, 0.12, key())
        W.slab(0, 0, W.w, 1.0, 0.08, conc)
        if W.side == "S":
            for u in (10.4, 15.2):
                W.slab(u - 0.25, 0, u + 3.85, 4.4, 0.45, fr)
                W.slab(u, 0, u + 3.6, 4.0, 0.5, mat("seam", "#8f989c", 0.4), 0.4)
        if W.side in "SE":
            for i in range(int(W.w / 2.6)):
                W.pane(0.9 + i * 2.6, 4.8, 2.7 + i * 2.6, 5.8, -0.06, fr, 2, 1, mat("glass", "#6d9aa8", 2))
    walls(g, b, 0, side)
    flat_roof(g, b, 7.8, white, 0.7)
    steel = flat("#c3ccce", 0.3, 0.6)
    for i in range(3):  # agregaty chłodnicze
        x = 11 + i * 3.8
        g.box(x, 28.2, 8.0, x + 3.2, 31.6, 9.8, steel)
        for u in (0.85, 2.35):
            for v in (0.9, 2.5):
                g.cyl(x + u, 28.2 + v, 9.8, 10.0, 0.65, flat("#2f363b", 0.6), n=16)
    # biuro z szyldem i szynką
    o = (2.6, 11.4, 11, 19)
    walls(g, o, 0, lambda W: (W.windows(0, 3.3, 1, 2.1, mat("siding", "#f4f1e8"), fr, (1.3, 1.6)), W.windows(3.3, 3.1, 1, 2.1, mat("siding", "#f4f1e8"), fr, (1.3, 1.5))))
    flat_roof(g, o, 6.4, white, 0.6)
    sign(Wall(g, o, "S"), 0.8, 5.2, 7.6, 7.2, 0.35)
    big_ham(g, 7.4, 15.4, 6.5, 1.55)
    # zagrody przy rampie: siano, bramki, wiata
    g.rect(24, 19, 34.4, 33.6, 0.006, mat("soil", "#a08a5c"))
    for y in (19.2, 24, 28.8, 33.4):
        fence(g, 24.2, y, 34.2, y, 1.3, "#aeb6ba", 1.4)
    for x in (24.2, 34.2):
        fence(g, x, 19.2, x, 33.4, 1.3, "#aeb6ba", 1.4)
    for x in (25, 33.4):
        for y in (25, 32.6):
            g.beam((x, y, 0), (x, y, 4.0), 0.22, steel)
    g.quad([(24.4, 24.2, 3.7), (34.0, 24.2, 3.7), (34.0, 33.2, 4.7), (24.4, 33.2, 4.7)], mat("seam", "#a5463a", 0.7))
    g.quad([(24.4, 24.2, 3.62), (24.4, 33.2, 4.62), (34.0, 33.2, 4.62), (34.0, 24.2, 3.62)], fr)
    pink, brown = flat("#e0a596", 0.7), flat("#7a4428", 0.7)
    for x, y, c, s in ((25.8, 20.6, pink, 1), (28, 22, pink, 1), (30.4, 20.8, pink, 1), (32.4, 22.4, pink, 1), (27, 25.4, brown, 1.5), (31.4, 25.6, brown, 1.5)):
        g.beam((x - 0.55 * s, y, 0.72 * s), (x + 0.55 * s, y, 0.72 * s), 0.62 * s, c)
        g.beam((x + 0.55 * s, y, 0.85 * s), (x + 0.95 * s, y, 0.78 * s), 0.42 * s, c)
        for u in (-0.42, 0.42):
            for v in (-0.2, 0.2):
                g.beam((x + u * s, y + v * s, 0), (x + u * s, y + v * s, 0.5 * s), 0.16 * s, c)
    crates(g, 13, 13.4, ("#c8322b", "#f1f2ef"), 4, 2.4, 1.3)
    g.cyl(25.6, 14.4, 0, 6.2, 1.2, mat("seam", "#dfe4e4", 0.6), n=22)
    g.cyl(28.6, 14.4, 0, 6.2, 1.2, mat("seam", "#dfe4e4", 0.6), n=22)
    for x in (25.6, 28.6):
        g.cyl(x, 14.4, 6.2, 6.9, 1.2, steel, 0.3, 22)
        g.cyl(x, 14.4, 4.4, 5.2, 1.25, key(), n=22)
    parking(g, 2, 8, 12, 10.8, 0.7)
    for x, y in ((1.3, 13), (1.3, 17), (34.8, 10), (34.6, 17)):
        tree(g, x, y, 5.4)
    yard_edge(g, 3, 3)


@item(3, 3)
def meatworks(g, k):
    """Zakład mięsny: ceglane wędzarnie z kominami, hala i pęto kiełbasy na dachu."""
    lot(g, 3, 3, "asphalt")
    driveway(g, 3)
    brick, white, fr = mat("brick", "#a4553c"), mat("seam", "#f1ead8", 1.0), flat("#39434a", 0.4)
    b = (12.4, 18, 33.4, 33.4)

    def side(W):
        W.quad(0, 0, W.w, 8.4, white)
        W.slab(0, 6.8, W.w, 7.8, 0.12, key())
        if W.side in "SE":
            n = int(W.w / 2.6)
            for i in range(n):
                W.pane(0.8 + i * (W.w - 1.6) / n, 4.7, 0.6 + (i + 1) * (W.w - 1.6) / n, 6.2, -0.08, fr, 2, 1, mat("glass", "#6d9aa8", 2))
        if W.side == "S":
            for u in (3, 8, 13):
                W.slab(u, 0, u + 3.8, 4.0, 0.1, mat("seam", "#8f989c", 0.4))
                W.slab(u - 0.2, 4.0, u + 4.0, 4.3, 1.1, fr)
    walls(g, b, 0, side)
    flat_roof(g, b, 8.4, white, 0.7)
    rooftop(g, (14, 27, 33, 33.4), 8.4, 1.6, True)
    # wędzarnia: ceglany korpus i trzy kominy
    s = (2.6, 21, 12.4, 33.4)
    walls(g, s, 0, lambda W: (W.quad(0, 0, W.w, 9.6, brick), [W.pane(1.0 + i * 3.0, 5.4, 2.6 + i * 3.0, 7.6, -0.1, flat(FRAME, 0.6), 2, 3) for i in range(int((W.w - 1) / 3))] if W.side in "SE" else None,
                              W.slab(0, 8.9, W.w, 9.6, 0.25, mat("stone", "#cfc6b4"))))
    gable(g, s, 9.6, 2.4, mat("tiles", "#6f4436"), brick, "y", 0.4)
    for y in (23.6, 27.2, 30.8):
        g.box(6.7, y - 0.8, 10.6, 8.3, y + 0.8, 15.6, brick)
        g.box(6.5, y - 1.0, 15.0, 8.5, y + 1.0, 15.5, mat("stone", "#cfc6b4"))
        for d in (-0.4, 0.4):
            g.cyl(7.5, y + d, 15.6, 16.4, 0.26, flat("#7a3b2a", 0.7), n=10)
    o = (2.6, 11.2, 12.4, 21)
    walls(g, o, 0, lambda W: W.shop(0, 4.6, [KEY], bay=4.8, wall=brick, awning=1))
    flat_roof(g, o, 4.6, brick, 0.9)
    sign(Wall(g, o, "S"), 1.4, 5.4, 8.4, 7.4, 0.3)
    g.box(4.6, 15.7, 4.6, 10.4, 16.3, 5.4, fr)
    big_sausage(g, 7.5, 16, 5.4, 4.4)
    steel = flat("#c3ccce", 0.3, 0.6)
    for x in (30.4, 32.6):
        g.cyl(x, 14.6, 1.2, 7.4, 1.0, steel, n=20)
        g.cyl(x, 14.6, 7.4, 8.0, 1.0, steel, 0.25, 20)
        g.cyl(x, 14.6, 0, 1.2, 0.4, steel, 1.0, 20)

    def top(x, y, z, i):
        for q in range(6):
            tube(g, [(x - 0.6, y - 0.6 + q * 0.24, z + 0.1), (x + 0.6, y - 0.6 + q * 0.24, z + 0.1)], 0.1, flat(("#8e3a26", "#b0643a")[(q + i) % 2], 0.4))
    crates(g, 17.2, 12.6, ("#c8322b", "#f1f2ef", "#8a5a36"), 5, 2.3, 1.0, top)
    parking(g, 2, 8, 12, 10.8, 0.7)
    for x, y in ((1.3, 13), (1.3, 18), (34.8, 10), (34.9, 17.6)):
        tree(g, x, y, 5.4)
    yard_edge(g, 3, 3)


@item(3, 3)
def textile(g, k):
    """Zakład włókienniczy: stara ceglana przędzalnia z dachem szedowym, kominem i wielkimi szpulami."""
    lot(g, 3, 3, "asphalt")
    driveway(g, 3)
    brick, stone = mat("brick", "#9a4f3c"), mat("stone", "#d4cab6")
    b = (2.6, 17.4, 33.4, 33.4)
    hall(g, b, 7.2, brick, mat("seam", "#7d8a90", 0.5), "saw", 7.7)
    W = Wall(g, b, "S")
    W.slab(0, 6.5, W.w, 7.3, 0.2, key())
    for i in range(5):  # pilastry
        u = i * (W.w - 0.8) / 4
        W.slab(u, 0, u + 0.8, 7.2, 0.3, brick)
    # wieża klatki schodowej z zegarem
    t = (2.6, 11.2, 9.4, 18)
    walls(g, t, 0, lambda W: ([W.windows(z, 3.4, 1, 2.2, brick, flat(FRAME, 0.6), (1.4, 2.0), trim=stone) for z in (0, 3.4, 6.8)], W.slab(0, 10.0, W.w, 10.6, 0.3, stone)))
    walls(g, t, 10.2, lambda W: W.quad(0, 10.2, W.w, 12.6, brick))
    x0, y0, x1, y1 = t
    m = mat("seam", "#4f6f63", 0.5)
    top = ((x0 + x1) / 2, (y0 + y1) / 2, 16.2)
    q = [(x0 - 0.5, y0 - 0.5, 12.5), (x1 + 0.5, y0 - 0.5, 12.5), (x1 + 0.5, y1 + 0.5, 12.5), (x0 - 0.5, y1 + 0.5, 12.5)]
    for a, c in zip(q, q[1:] + q[:1]):
        g.quad([a, c, top], m)
    g.beam(top, (top[0], top[1], 18), 0.15, flat("#39434a"))
    sign(Wall(g, t, "S"), 0.9, 10.7, 5.9, 12.3, 0.25)
    stack(g, 30.8, 15.0, 22, 1.15)
    # szpule z nićmi i bele tkanin na placu
    wood = mat("wood", "#c79a63")
    for i, c in enumerate(("#e8dfc8", KEY, "#38598f")):
        x, y = 12.6 + i * 4.1, 13.6
        g.cyl(x, y, 0, 0.35, 1.55, wood, n=26)
        g.cyl(x, y, 0.35, 3.1, 1.05, flat(c, 0.95), 1.05, 26)
        for q in range(9):
            g.cyl(x, y, 0.45 + q * 0.29, 0.58 + q * 0.29, 1.12, flat(c, 0.95), n=26)
        g.cyl(x, y, 3.1, 3.45, 1.55, wood, n=26)
        g.cyl(x, y, 3.45, 3.5, 0.4, flat("#4a3424"), n=14)
    cl = ("#b8433f", "#38598f", "#e0b040", "#3f7a5a", "#efe8da", "#6a4a7a", "#c97a94")
    for i in range(7):
        z, u = 0.55 + (i // 4) * 0.95, 12.6 + (i % 4) * 1.15 + (i // 4) * 0.57 + 12.0
        g.beam((u, 12.4, z), (u, 15.4, z), 1.0, flat(cl[i], 0.92))
    parking(g, 2, 8, 12, 10.6, 0.7)
    for x, y in ((1.3, 13), (1.3, 20), (34.9, 10), (34.9, 16)):
        tree(g, x, y, 5.4)
    yard_edge(g, 3, 3)


@item(3, 3)
def garment(g, k):
    """Fabryka odzieży: szklana pracownia, hala i wielka koszulka w kolorze firmy."""
    lot(g, 3, 3, "asphalt")
    driveway(g, 3)
    wall, fr = mat("seam", "#e9e4da", 1.0), flat("#39434a", 0.4)
    b = (14, 18, 33.4, 33.4)

    def side(W):
        W.quad(0, 0, W.w, 8.6, wall)
        W.slab(0, 7.0, W.w, 8.0, 0.12, key())
        if W.side in "SE":
            n = int(W.w / 2.4)
            for i in range(n):
                W.pane(0.8 + i * (W.w - 1.6) / n, 4.8, 0.7 + (i + 1) * (W.w - 1.6) / n, 6.4, -0.08, fr, 1, 1, mat("glass", "#6d9aa8", 2))
        if W.side == "S":
            for u in (2.4, 7.6, 12.8):
                W.slab(u, 0, u + 3.8, 4.0, 0.1, mat("seam", "#8f989c", 0.4))
    walls(g, b, 0, side)
    flat_roof(g, b, 8.6, wall, 0.7)
    rooftop(g, (15, 24, 33, 33.4), 8.6, 1.8, True)
    for i in range(3):
        g.box(16 + i * 5.6, 19.4, 8.6, 19.8 + i * 5.6, 22.6, 9.3, flat("#d5d8d8", 0.4), mat("glass", "#5a7487", 2))
    o = (2.6, 12, 14, 33.4)
    walls(g, o, 0, lambda W: (W.curtain(0, 10.4, mat("curtain", "#2f4f5f", "#c4d8e0"), fr, 3.45, 1.6, 0.15), W.slab(0, 10.0, W.w, 10.6, 0.3, key())))
    flat_roof(g, o, 10.4, fr, 0.5)
    g.box(5.4, 14.4, 10.4, 11.2, 15.2, 11.0, fr)
    shirt(g, 8.3, 14.8, 11.0, 1.55, key(0.7), flat("#fbf7ec", 0.7))
    rooftop(g, (3, 20, 13.6, 33), 10.4, 1.2)
    # witryna z manekinami przy wejściu
    for i, c in enumerate(("#b8433f", "#e0b040", "#38598f")):
        x = 4.6 + i * 3.4
        g.cyl(x, 11.5, 0, 0.25, 0.7, flat("#efe9dd"), n=16)
        g.cyl(x, 11.5, 0.7, 2.0, 0.62, flat(c, 0.85), 0.26, 16)
        g.cyl(x, 11.5, 2.0, 3.0, 0.26, flat(c, 0.85), 0.38, 16)
        ball(g, x, 11.5, 3.5, 0.25, flat("#efe2cc", 0.6), 12, 1.2)
    # drążki z ubraniami przed bramą
    cl = ("#b8433f", "#38598f", "#e0b040", "#3f7a5a", "#efe8da", "#6a4a7a", "#c97a94")
    for j in range(3):
        x, y = 17 + j * 5.2, 13.6
        for u in (0, 4):
            g.beam((x + u, y, 0), (x + u, y, 2.3), 0.14, fr)
            g.beam((x + u, y - 0.6, 0.1), (x + u, y + 0.6, 0.1), 0.14, fr)
        g.beam((x, y, 2.3), (x + 4, y, 2.3), 0.14, fr)
        for q in range(11):
            g.box(x + 0.3 + q * 0.33, y - 0.55, 0.7, x + 0.52 + q * 0.33, y + 0.55, 2.2, flat(cl[(j * 2 + q // 2) % 7], 0.9))
    parking(g, 2, 8, 12, 10.6, 0.7)
    for x, y in ((1.3, 14), (1.3, 20), (34.9, 10), (34.9, 15)):
        tree(g, x, y, 5.4)
    yard_edge(g, 3, 3)


@item(1, 1)
def butcher(g, k):
    """Sklep mięsny: kafelkowana kamieniczka z markizą i kiełbasą nad szyldem."""
    lot(g, 1, 1, "pave")
    b = (0.7, 2.0, 11.3, 10.8)
    wall, cream = mat("stone", "#efe9dc"), mat("plaster", "#ead9b8")
    walls(g, b, 0, lambda W: W.shop(0, 4.2, [KEY], bay=5.3 if W.side in "SN" else 4.4, wall=wall, awning=1))
    walls(g, b, 4.2, lambda W: W.windows(4.2, 3.0, 1, 2.6, cream, flat(FRAME, 0.6), (1.2, 1.6), trim=mat("stone", "#cfc6b4")))
    gable(g, b, 7.2, 2.6, mat("tiles", "#7a3b30"), cream, "x", 0.4)
    g.box(8.6, 7.4, 8.0, 9.6, 8.4, 11.4, mat("brick", "#a4553c"))
    sign(Wall(g, b, "S"), 1.6, 6.5, 9.0, 8.0, 0.4)
    g.box(4.0, 1.6, 8.0, 8.0, 2.0, 8.3, flat("#39434a"))
    big_sausage(g, 6, 1.9, 8.1, 2.5)
    # tablica z ofertą i skrzynki
    g.box(9.4, 0.7, 0, 10.8, 0.95, 1.7, flat("#4a3424"), flat("#4a3424"))
    g.box(9.55, 0.66, 0.35, 10.65, 0.7, 1.55, flat("#26302c"))
    for x in (0.9, 11.2):
        tree(g, x, 0.7, 3.8)


@item(2, 2)
def fashion(g, k):
    """Sklep odzieżowy: jasna kamienica z wysokimi witrynami, manekinami i wieszakiem na dachu."""
    lot(g, 2, 2, "pave")
    b = (1.6, 6.4, 22.4, 22.4)
    stone, fr = mat("plaster", "#f3eee4"), flat("#2f3438", 0.4)

    def side(W):
        W.quad(0, 0, W.w, 9.6, stone)
        if W.side in "SE":
            n = round(W.w / 4.2)
            s = (W.w - 0.8) / n
            for i in range(n):
                u = 0.4 + i * s
                W.pane(u + 0.35, 0.3, u + s - 0.35, 4.6, -0.12, fr, 1, 1, mat("glass", "#7fa3ad", 1))
                W.pane(u + 0.35, 5.9, u + s - 0.35, 8.8, -0.12, fr, 2, 1, mat("glass", "#6d93a0", 2))
                W.slab(u + 0.15, 4.6, u + s - 0.15, 5.0, 1.2, key(0.8))
        W.slab(0, 5.05, W.w, 5.5, 0.25, mat("stone", "#d9cfba"))
        W.slab(0, 9.1, W.w, 9.7, 0.4, mat("stone", "#d9cfba"))
    walls(g, b, 0, side)
    flat_roof(g, b, 9.6, stone, 0.9)
    rooftop(g, (6, 12, 22, 22.4), 9.6, 1.3)
    sign(Wall(g, b, "S"), 6.2, 9.5, 14.6, 11.8, 0.3)
    # manekiny stoją przed szybą na podestach
    cl = ("#b8433f", "#38598f", "#e0b040", "#3f7a5a", "#6a4a7a")
    for i in range(5):
        x, c = 3.7 + i * 4.15, cl[i]
        if i == 2:
            continue
        g.box(x - 1.3, 5.4, 0, x + 1.3, 6.35, 0.3, mat("stone", "#cfc6b4"))
        for u, dress in ((-0.6, i % 2 == 0), (0.6, i % 2 == 1)):
            m = flat(c if dress else cl[(i + 2) % 5], 0.85)
            g.cyl(x + u, 5.85, 0.3 if dress else 1.6, 1.75, 0.55 if dress else 0.3, m, 0.24 if dress else 0.3, 14)
            if not dress:
                for v in (-0.15, 0.15):
                    g.cyl(x + u + v, 5.85, 0.3, 1.6, 0.13, flat("#2b3138", 0.85), n=8)
            g.cyl(x + u, 5.85, 1.75, 2.65, 0.24 if dress else 0.3, m, 0.36, 14)
            ball(g, x + u, 5.85, 3.05, 0.22, flat("#efe2cc", 0.6), 10, 1.2)
    g.rect(10.4, 3.2, 13.6, 6.2, 0.02, key(0.9))  # dywan przed wejściem
    # wieszak nad szyldem
    y, z = 6.6, 11.8
    pts = [(12, y, z + 2.2), (12, y, z + 3.0), (12.5, y, z + 3.5), (12.1, y, z + 3.95), (11.6, y, z + 3.6)]
    for a, c in zip(pts, pts[1:]):
        g.beam(a, c, 0.24, fr)
    for a, c in (((12, y, z + 2.3), (8.4, y, z + 0.5)), ((12, y, z + 2.3), (15.6, y, z + 0.5)), ((8.4, y, z + 0.5), (15.6, y, z + 0.5))):
        g.beam(a, c, 0.4, mat("wood", "#c79a63"))
    for x, y in ((2.2, 2.4), (8, 2.2), (16, 2.2), (21.8, 2.4)):
        tree(g, x, y, 5.2)
    for x in (5, 18.8):
        g.box(x - 1.2, 2.6, 0.4, x + 1.2, 3.3, 0.6, mat("wood", "#a5794a"))
        for u in (-1, 0.8):
            g.box(x + u, 2.7, 0, x + u + 0.2, 3.2, 0.4, fr)
