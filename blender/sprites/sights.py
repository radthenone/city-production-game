"""Miejsca, dla których ludzie przyjeżdżają do miasta: kina, teatry, muzea, wesołe miasteczka, zabytki, plaże i mola."""
import math

from kit import T, Wall, bush, cornice, flat_roof, gable, hedge, hip, lot, mat, rooftop, tree, walls
from leisure import flat
from town import ITEMS, item
from trades import ball

SKIN, TOPS, HAIR = ["#e0b090", "#c98f6a", "#ecc3a4", "#8a5a3c"], ["#b8433f", "#3f6f9a", "#e4dfd2", "#d9a441", "#5d8a5a", "#a35c86", "#2f3338", "#e8862a"], ["#3a2a1e", "#1f1a18", "#b99a62", "#777068"]
STONE, CREAM, COPPER = "#d8cdb6", "#efe5cf", "#5f8f7c"


def folk(g, x, y, z=0.0, sit=False):
    """Mały człowiek, który stoi albo siedzi."""
    r = g.r
    a, h = r.uniform(0, 6.28), 0.45 if sit else 0.85
    legs, top = flat(r.choice(["#2c3a52", "#3b3b3d", "#6b5a44", "#4a5f7a", "#8f8471"]), 0.8), flat(r.choice(TOPS), 0.8)
    for s in (-0.1, 0.1):
        g.beam((x + s * math.cos(a), y + s * math.sin(a), z), (x + s * math.cos(a), y + s * math.sin(a), z + h), 0.17, legs)
    g.cyl(x, y, z + h, z + h + 0.62, 0.2, top, 0.24, 10)
    ball(g, x, y, z + h + 0.8, 0.15, flat(r.choice(SKIN), 0.7), 8)
    ball(g, x, y, z + h + 0.87, 0.155, flat(r.choice(HAIR), 0.8), 8, 0.7)


def crowd(g, n, x0, y0, x1, y1, ok=lambda x, y: True, z=0.0):
    done = []
    for _ in range(n * 30):
        x, y = g.r.uniform(x0, x1), g.r.uniform(y0, y1)
        if len(done) < n and ok(x, y) and all(abs(x - a) + abs(y - b) > 0.8 for a, b in done):
            done.append((x, y))
            folk(g, x, y, z)
            if g.r.random() < 0.5 and ok(x + 0.55, y + 0.1):  # ludzie chodzą parami
                folk(g, x + 0.55, y + 0.1, z)


def parasol(g, x, y, c, c2="#f7f3ea", r=1.35, h=2.3, z=0.0):
    g.cyl(x, y, z, z + h, 0.05, flat("#e8e2d2", 0.5), n=6)
    n = 12
    for i in range(n):
        a, b = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
        p, q = (x + r * math.cos(a), y + r * math.sin(a), z + h - 0.45), (x + r * math.cos(b), y + r * math.sin(b), z + h - 0.45)
        g.quad([p, q, (x, y, z + h + 0.12)], flat(c if i % 2 else c2, 0.85))


def table(g, x, y, c, folks=2):
    """Stolik kawiarni pod parasolem."""
    g.cyl(x, y, 0.68, 0.74, 0.5, flat("#f1ece0", 0.4), n=14)
    parasol(g, x, y, c, r=1.45)
    for i in range(3):
        a = 0.4 + i * 2.1
        g.cyl(x + 0.95 * math.cos(a), y + 0.95 * math.sin(a), 0, 0.45, 0.24, flat("#8a5a36", 0.6), n=8)
        if i < folks:
            folk(g, x + 0.95 * math.cos(a), y + 0.95 * math.sin(a), 0.05, True)


def lamp(g, x, y, h=4.0):
    m = flat("#2f3b3a", 0.4, 0.4)
    g.cyl(x, y, 0, 0.5, 0.2, m, 0.1, 8)
    g.cyl(x, y, 0.5, h, 0.07, m, n=6)
    ball(g, x, y, h + 0.2, 0.26, flat("#fff2cf", 0.3), 10)


def column(g, x, y, z0, z1, r=0.42, m=None):
    m = m or mat("stone", CREAM)
    g.box(x - r * 1.35, y - r * 1.35, z0, x + r * 1.35, y + r * 1.35, z0 + 0.3, m)
    g.cyl(x, y, z0 + 0.3, z1 - 0.4, r, m, r * 0.85, 16)
    g.box(x - r * 1.3, y - r * 1.3, z1 - 0.4, x + r * 1.3, y + r * 1.3, z1, m)


def steps(g, x0, x1, y, n=5, rise=0.24, run=0.42, m=None):
    """Schody schodzące od `y` w stronę ulicy."""
    for i in range(n):
        g.box(x0, y - run * (n - i), 0, x1, y - run * (n - i - 1), rise * (i + 1), m or mat("stone", "#c4b9a4"))


def pediment(g, x0, x1, y, z, h, m, deep=0.5):
    c = (x0 + x1) / 2
    g.quad([(x0, y, z), (x1, y, z), (c, y, z + h)], m)
    for a, b in (((x0 - 0.3, y - 0.1, z), (c, y - 0.1, z + h + 0.1)), ((c, y - 0.1, z + h + 0.1), (x1 + 0.3, y - 0.1, z))):
        g.beam(a, b, deep, mat("stone", CREAM))


def dome(g, x, y, z, r, m, k=0.8, n=28):
    p = [(r * math.cos(math.pi / 2 * i / 8), r * k * math.sin(math.pi / 2 * i / 8)) for i in range(9)]
    for (a, u), (b, v) in zip(p, p[1:]):
        g.cyl(x, y, z + u, z + v, a, m, max(b, 0.001), n)


def fountain(g, x, y, r=2.6):
    st, wa = mat("stone", "#cfc4ae"), mat("water", "#58a5c2")
    g.cyl(x, y, 0, 0.7, r, st, n=32, top=st)
    g.cyl(x, y, 0.7, 0.72, r * 0.88, wa, n=32)
    g.cyl(x, y, 0.7, 1.9, r * 0.16, st, r * 0.12, 14)
    g.cyl(x, y, 1.9, 2.15, r * 0.24, st, r * 0.5, 22, wa)
    g.cyl(x, y, 2.15, 3.0, r * 0.09, st, r * 0.07, 12)
    g.cyl(x, y, 3.0, 3.2, r * 0.12, st, r * 0.26, 18, wa)
    jet = flat("#eaf6fa", 0.2)
    for i in range(26):  # piana, gdzie spada woda
        a = g.r.uniform(0, 6.28)
        ball(g, x + r * g.r.uniform(0.55, 0.8) * math.cos(a), y + r * g.r.uniform(0.55, 0.8) * math.sin(a), 0.73, 0.13, jet, 6, 0.5)
    for i in range(9):
        a = 2 * math.pi * i / 9
        p = [(x + r * (0.14 + 0.62 * t) * math.cos(a), y + r * (0.14 + 0.62 * t) * math.sin(a), 3.2 + 1.5 * t - 3.9 * t * t) for t in (0, 0.25, 0.5, 0.75, 1)]
        for u, v in zip(p, p[1:]):
            g.beam(u, v, 0.045, jet)
    g.cyl(x, y, 3.2, 4.6, 0.1, jet, 0.02, 8)


# --- rozrywka w centrum ---------------------------------------------------------------------------
@item("cinema", 2, 2)
def cinema(g, k):
    """Kino: ciemna bryła z ekranem na fasadzie, plakatami i świecącym daszkiem."""
    lot(g, 2, 2, "pave")
    dark, gold, fr = mat("seam", "#3a2f45", 1.0), flat("#e6b84a", 0.35, 0.3), flat("#201c26", 0.4)
    b = (1.6, 6.6, 22.4, 22.6)

    def side(W):
        W.quad(0, 0, W.w, 10.5, dark)
        W.slab(0, 9.6, W.w, 10.2, 0.2, gold)
        if W.side in "SE":
            W.curtain(0, 4.4, mat("curtain", "#8a6a3c", "#ffe6b4"), flat("#6a5a48", 0.4), 4.4, 1.6, 0.12)
            for i, c in enumerate((("#c8322b", "#f2c14a"), ("#2a5f8f", "#e8eef2"), ("#2f7a55", "#f4e6b8"))):
                u = 1.2 + i * (W.w - 2.4) / 3 if W.side == "E" else 13.6 + i * 2.4
                if W.side == "S" and i == 2:
                    continue
                w, h = (3.6, 3.6) if W.side == "E" else (2.0, 3.4)
                W.slab(u, 5.4, u + w, 5.4 + h, 0.18, gold)
                W.slab(u + 0.15, 5.55, u + w - 0.15, 5.25 + h, 0.24, flat(c[0], 0.4), 0.18)
                W.slab(u + w * 0.28, 5.4 + h * 0.36, u + w * 0.72, 5.4 + h * 0.8, 0.28, flat(c[1], 0.4), 0.24)
                W.slab(u + w * 0.2, 5.4 + h * 0.14, u + w * 0.8, 5.4 + h * 0.24, 0.28, flat("#ffffff", 0.4), 0.24)
    walls(g, b, 0, side)
    flat_roof(g, b, 10.5, dark, 0.7)
    rooftop(g, (6, 12, 22, 22.4), 10.5, 1.3)
    # wielki ekran z filmem
    W = Wall(g, b, "S")
    W.slab(1.0, 5.2, 12.4, 12.6, 0.7, fr)
    W.slab(1.4, 5.6, 12.0, 12.2, 0.76, flat("#f0a03a", 0.3), 0.7)
    W.slab(1.4, 5.6, 12.0, 7.6, 0.8, flat("#27406b", 0.4), 0.76)
    g.cyl(8.2, 5.8, 8.6, 8.6, 0.01, fr)
    for i in range(24):  # tarcza słońca na ekranie
        a, c = 2 * math.pi * i / 24, 2 * math.pi * (i + 1) / 24
        g.quad([(8.6, 5.77, 9.2), (8.6 + 1.9 * math.cos(a), 5.77, 9.2 + 1.9 * math.sin(a)), (8.6 + 1.9 * math.cos(c), 5.77, 9.2 + 1.9 * math.sin(c))], flat("#fbe3a0", 0.3))
    g.quad([(3.4, 5.72, 7.6), (7.2, 5.72, 7.6), (5.4, 5.72, 10.8)], flat("#1f2c4a", 0.5))
    g.quad([(6.0, 5.71, 7.6), (9.4, 5.71, 7.6), (7.8, 5.71, 9.6)], flat("#33486f", 0.5))
    # daszek z żarówkami i czerwony dywan
    g.box(3.0, 3.6, 4.4, 21.0, 6.6, 5.0, flat("#c8322b", 0.4))
    g.box(2.9, 3.5, 4.35, 21.1, 6.6, 4.45, gold)
    for i in range(23):
        ball(g, 3.3 + i * 0.77, 3.52, 4.72, 0.16, flat("#fff0c0", 0.2), 8)
    for i in range(12):
        g.box(4.2 + i * 1.35, 3.55, 4.55, 5.2 + i * 1.35, 3.6, 4.9, flat("#fffaf0", 0.3))
    for i, c in enumerate(("#c8322b", "#f2c14a", "#c8322b", "#f2c14a", "#c8322b")):  # pionowy znak
        g.box(20.6, 4.4, 5.4 + i * 1.9, 21.6, 6.4, 7.1 + i * 1.9, flat(c, 0.35))
        g.box(20.9, 4.36, 5.7 + i * 1.9, 21.3, 4.4, 6.8 + i * 1.9, flat("#fffaf0", 0.3))
    g.rect(10.4, 0, 13.6, 6.6, 0.03, flat("#a5262a", 0.9))
    for x in (10.2, 13.8):
        for y in (0.8, 2.6, 4.4):
            g.cyl(x, y, 0, 1.0, 0.09, gold, n=8)
    crowd(g, 9, 2, 0.8, 22, 5.6, lambda x, y: abs(x - 12) > 1)
    crowd(g, 3, 10.8, 0.6, 13.2, 5.5)
    for x in (2, 6.4, 17.6, 22):
        tree(g, x, 1.4, 5)


@item("theatre", 2, 2)
def theatre(g, k):
    """Teatr: portyk z kolumnami, kopuła z miedzi i plac przed schodami."""
    lot(g, 2, 2, "pave")
    wall, trim, fr, cop = mat("plaster", "#e8d3a6"), mat("stone", CREAM), flat("#f6f0e2", 0.6), mat("seam", COPPER, 0.7)
    b = (3, 9.4, 21, 22.6)
    g.box(2.7, 9.1, 0, 21.3, 22.8, 1.2, mat("stone", "#b9ad97"))
    walls(g, b, 1.2, lambda W: W.windows(1.2, 4.6, 2, 2.7, wall, fr, (1.4, 3.0), 0.8, 0.3, 1, 3, trim, True))
    cornice(g, b, 10.6, trim, 0.6, 1.0)
    hip(g, b, 11.0, 3.0, cop, 0.3)
    g.cyl(12, 16, 11.4, 14.6, 4.2, wall, n=28)
    for i in range(14):
        a = 2 * math.pi * i / 14
        g.box(12 + 4.25 * math.cos(a) - 0.25, 16 + 4.25 * math.sin(a) - 0.25, 11.6, 12 + 4.25 * math.cos(a) + 0.25, 16 + 4.25 * math.sin(a) + 0.25, 14.6, trim)
    g.cyl(12, 16, 14.6, 15.1, 4.8, trim, n=28)
    dome(g, 12, 16, 15.1, 4.3, cop, 0.85)
    g.cyl(12, 16, 18.6, 20.2, 0.7, trim, n=12)
    dome(g, 12, 16, 20.2, 0.8, flat("#e0b040", 0.3, 0.6), 1.2, 12)
    # portyk
    g.box(5, 5.6, 0, 19, 9.4, 1.2, mat("stone", "#c4b9a4"))
    steps(g, 5, 19, 5.6, 5)
    for i in range(6):
        column(g, 6.0 + i * 2.4, 6.4, 1.2, 9.4, 0.5)
    g.box(4.9, 5.7, 9.4, 19.1, 9.4, 10.6, trim)
    pediment(g, 4.9, 19.1, 5.7, 10.6, 3.0, mat("plaster", "#efdcb4"))
    g.quad([(4.6, 5.6, 10.6), (12, 5.6, 13.7), (12, 10, 13.7), (4.6, 10, 10.6)], cop)
    g.quad([(12, 5.6, 13.7), (19.4, 5.6, 10.6), (19.4, 10, 10.6), (12, 10, 13.7)], cop)
    gold = flat("#e0b040", 0.35, 0.5)
    ball(g, 12, 5.6, 11.9, 0.7, gold, 16)
    for i in range(3):  # drzwi i afisze
        g.box(7.6 + i * 3.4, 9.3, 1.2, 9.4 + i * 3.4, 9.42, 4.8, mat("wood", "#5a3420"))
    for x, c in ((5.6, "#a5262a"), (16.6, "#27406b")):
        g.box(x, 5.62, 4.4, x + 1.8, 5.7, 8.8, flat(c, 0.7))
        g.box(x + 0.4, 5.6, 6.2, x + 1.4, 5.64, 7.8, flat("#f4e6b8", 0.6))
    for x in (3.0, 21.0):
        g.box(x - 0.8, 4.2, 0, x + 0.8, 5.8, 1.4, trim)
        g.model("standing-knight-statue", x, 5.0, 0, 1.0, 1.4)
        lamp(g, x, 1.2)
    crowd(g, 8, 4, 0.8, 20, 3.4)
    for x, y in ((1.5, 9), (1.5, 15), (22.6, 9), (22.6, 15), (1.5, 21)):
        tree(g, x, y, 6.5, "linden")


@item("museum", 2, 2)
def museum(g, k):
    """Muzeum: skrzydła z kamienia, a między nimi szklana piramida."""
    lot(g, 2, 2, "pave")
    wall, trim, fr = mat("stone", "#d9ccb0"), mat("stone", CREAM), flat("#4a4238", 0.5)
    for b in ((2, 14, 22, 22.6), (2, 4.4, 7, 14), (17, 4.4, 22, 14)):
        walls(g, b, 0, lambda W: W.windows(0, 4.4, 2, 2.6, wall, fr, (1.3, 2.8), 0.9, 0.35, 1, 3, trim, True))
        cornice(g, b, 8.9, trim, 0.4, 0.8)
        hip(g, b, 9.3, 2.6, mat("seam", "#5d6e78", 0.6), 0.2)
    for i in range(6):
        column(g, 8.3 + i * 1.48, 13.4, 0, 7.4, 0.34)
    g.box(7, 12.9, 7.4, 17, 14, 8.6, trim)
    pediment(g, 8.4, 15.6, 12.9, 8.6, 2.0, wall)
    # piramida
    x0, y0, x1, y1, top = 8.8, 5.2, 15.2, 11.2, (12, 8.2, 5.2)
    gl, bar = mat("glass", "#7fb8cf", 2), flat("#e8eef0", 0.3, 0.5)
    q = [(x0, y0, 0.05), (x1, y0, 0.05), (x1, y1, 0.05), (x0, y1, 0.05)]
    for a, b in zip(q, q[1:] + q[:1]):
        g.quad([a, b, top], gl)
        g.beam(a, top, 0.14, bar)
        for t in (0.25, 0.5, 0.75):
            g.beam([a[i] + (top[i] - a[i]) * t for i in range(3)], [b[i] + (top[i] - b[i]) * t for i in range(3)], 0.07, bar)
            m = [a[i] + (b[i] - a[i]) * t for i in range(3)]
            g.beam(m, [m[i] + (top[i] - m[i]) * 0.98 for i in range(3)], 0.06, bar)
    for x, y in ((8.6, 2.2), (15.4, 2.2)):
        g.cyl(x, y, 0, 0.5, 1.3, trim, n=24, top=mat("water", "#58a5c2"))
        g.cyl(x, y, 0.5, 2.0, 0.08, flat("#eaf6fa", 0.2), 0.02, 6)
    for x, c in ((4.5, "#a5262a"), (19.5, "#27406b")):  # chorągwie z wystawą
        g.box(x - 0.8, 4.2, 3.0, x + 0.8, 4.32, 8.2, flat(c, 0.7))
        g.box(x - 0.45, 4.16, 5.0, x + 0.45, 4.22, 6.6, flat("#f4e6b8", 0.6))
    crowd(g, 10, 2, 0.6, 22, 12, lambda x, y: y < 4 or (7.4 < x < 8.6 or 15.5 < x < 16.6))
    for x in (1.6, 5.2, 18.8, 22.4):
        tree(g, x, 1.6, 5.5, "linden")
    hedge(g, 2.4, 3.6, 6.6, 3.6)
    hedge(g, 17.4, 3.6, 21.6, 3.6)


@item("opera", 2, 2)
def opera(g, k):
    """Filharmonia: białe żagle nad szklanym foyer."""
    lot(g, 2, 2, "pave")
    white, fr = flat("#f4f2ec", 0.25), flat("#59646a", 0.3, 0.5)
    base = (2, 5, 22, 22.4)
    g.box(1.6, 4.6, 0, 22.4, 22.8, 1.0, mat("stone", "#cbb9a0"))
    walls(g, (3, 6.4, 21, 21.6), 1.0, lambda W: W.curtain(1.0, 5.0, mat("curtain", "#3a5564", "#c6dbe4"), fr, 4, 1.5, 0.12))
    g.box(2.6, 6, 5.0, 21.4, 22, 5.5, white)
    # żagle: łupiny złożone z pasków
    for x, w, y0, y1, h in ((7.0, 4.4, 5.0, 21.5, 11.5), (12.6, 4.2, 6.2, 22, 14.5), (17.8, 3.6, 7.6, 21.5, 10.0)):
        n = 10
        for i in range(n):
            t0, t1 = i / n, (i + 1) / n
            ya, yb = y0 + (y1 - y0) * t0, y0 + (y1 - y0) * t1
            za, zb = 5.3 + h * (1 - t0) ** 0.62 * (0.25 + 0.75 * min(1, 1 - t0 * 0.9)), 5.3 + h * (1 - t1) ** 0.62 * (0.25 + 0.75 * min(1, 1 - t1 * 0.9))
            wa, wb = w * (0.72 + 0.28 * math.sin(math.pi * min(1, t0 + 0.35))), w * (0.72 + 0.28 * math.sin(math.pi * min(1, t1 + 0.35)))
            for s in (-1, 1):
                m0, m1 = (x + s * wa * 0.62, ya + 0.6, 5.3 + (za - 5.3) * 0.62), (x + s * wb * 0.62, yb + 0.6, 5.3 + (zb - 5.3) * 0.62)
                lo0, lo1 = (x + s * wa, ya + 1.2, 5.3), (x + s * wb, yb + 1.2, 5.3)
                up0, up1 = (x, ya, za), (x, yb, zb)
                for q in ([up0, up1, m1, m0], [m0, m1, lo1, lo0]):
                    g.quad(q if s < 0 else q[::-1], white)
        # szklana ściana w wylocie żagla
        gl = mat("glass", "#6d93a0", 2)
        wa = w * (0.72 + 0.28 * math.sin(math.pi * 0.35))
        za = 5.3 + h
        g.quad([(x - wa, y0 + 1.25, 5.3), (x + wa, y0 + 1.25, 5.3), (x + wa * 0.62, y0 + 0.65, 5.3 + h * 0.62), (x, y0 + 0.05, za), (x - wa * 0.62, y0 + 0.65, 5.3 + h * 0.62)], gl)
        for s in (-0.5, 0, 0.5):
            g.beam((x + s * wa, y0 + 1.2, 5.3), (x + s * wa * 0.4, y0 + 0.4, 5.3 + h * (0.82 - abs(s) * 0.2)), 0.12, fr)
    steps(g, 5, 19, 4.6, 4)
    for x in (2.4, 21.6):
        g.box(x - 1.4, 1.2, 0, x + 1.4, 3.6, 0.5, mat("stone", CREAM), mat("grass", "#4b622f"))
        tree(g, x, 2.4, 5)
    crowd(g, 9, 5, 0.6, 19, 2.8)
    for x in (4.4, 19.6):
        lamp(g, x, 1.2)


@item("square", 2, 2)
def square(g, k):
    """Rynek z fontanną, kolumną, kawiarniami i straganami."""
    lot(g, 2, 2, "pave")
    st = mat("stone", "#cbbfa8")
    g.cyl(12, 12, 0, 0.03, 8.4, mat("pave", "#c9b79a"), n=40)
    g.cyl(12, 12, 0.03, 0.05, 6.4, mat("pave", "#a9967c"), n=40)
    fountain(g, 12, 11, 3.2)
    g.box(4.2, 18.0, 0, 7.4, 21.2, 0.9, st)  # kolumna z posągiem
    g.box(4.9, 18.7, 0.9, 6.7, 20.5, 2.4, st)
    g.cyl(5.8, 19.6, 2.4, 9.4, 0.55, st, 0.45, 18)
    g.box(5.0, 18.8, 9.4, 6.6, 20.4, 9.8, st)
    g.model("standing-knight-statue", 5.8, 19.6, 0, 1.25, 9.8)
    for i, c in enumerate(("#b8433f", "#b8433f", "#b8433f", "#b8433f")):
        table(g, 18.4 + (i % 2) * 3.4, 3.4 + (i // 2) * 3.6, c, 1 + i % 3)
    for i in range(4):  # stragany
        x, y, c = 11.4 + i * 3.2, 20.6, ("#c8322b", "#2f7a55", "#d9a441", "#3f6f9a")[i]
        g.box(x, y, 0, x + 2.4, y + 1.2, 0.95, mat("wood", "#a5794a"))
        for q in range(8):
            ball(g, x + 0.25 + (q % 4) * 0.6, y + 0.3 + (q // 4) * 0.5, 1.05, 0.2, flat(("#c8322b", "#e8862a", "#7fb04a", "#e0c040")[(q + i) % 4], 0.6), 8, 0.8)
        for u in (0.05, 2.35):
            for v in (0.0, 1.5):
                g.cyl(x + u, y + v, 0, 2.3, 0.06, flat("#e8e2d2"), n=6)
        for q in range(6):
            g.quad([(x - 0.1 + q * 0.433, y - 0.5, 2.1), (x - 0.1 + (q + 1) * 0.433, y - 0.5, 2.1), (x - 0.1 + (q + 1) * 0.433, y + 1.7, 2.8), (x - 0.1 + q * 0.433, y + 1.7, 2.8)], flat(c if q % 2 else "#f7f3ea", 0.85))
        folk(g, x + 1.2, y + 1.6)
    g.model("ice-cream-kiosk-on", 3.6, 4.2, 90, 1.0)
    for x, y in ((8, 6), (16, 6), (8, 16.2), (16, 16.2)):
        lamp(g, x, y)
    for x, y, rot in ((6.4, 11, 90), (17.8, 11.6, -90), (12, 17.2, 0), (12, 4.8, 180)):
        g.model("cast-iron-plaza-bench", x, y, rot, 1.1)
    crowd(g, 20, 1.5, 1.5, 22.5, 19.4, lambda x, y: math.hypot(x - 12, y - 11) > 4.2 and not (x > 16.6 and y < 9) and not (x < 8 and y > 17) and not (x < 6 and y < 7))
    for x, y in ((1.4, 1.4), (1.4, 9), (1.4, 15), (22.6, 13), (22.6, 18), (9.4, 1.4)):
        g.box(x - 0.9, y - 0.9, 0, x + 0.9, y + 0.9, 0.4, st, mat("grass", "#4b622f"))
        tree(g, x, y, 5.4, "linden")


@item("funfair", 2, 2, 1)
def funfair(g, k):
    """Wesołe miasteczko: diabelski młyn, karuzela, namioty i budki."""
    lot(g, 2, 2, "pave")
    white, steel = flat("#f4f2ec", 0.4), flat("#dfe4e6", 0.3, 0.5)
    cx, cy, cz, R = 9.4, 15.5, 12.2, 10.0
    for y in (cy - 1.1, cy + 1.1):
        for s in (-1, 1):
            g.beam((cx + s * 5.4, y + (y - cy) * 1.4, 0), (cx, y, cz), 0.5, white)
        n = 40
        p = [(cx + R * math.cos(2 * math.pi * i / n), y, cz + R * math.sin(2 * math.pi * i / n)) for i in range(n)]
        for a, b in zip(p, p[1:] + p[:1]):
            g.beam(a, b, 0.28, flat("#c8322b", 0.4))
        for i in range(16):
            a = 2 * math.pi * i / 16
            g.beam((cx, y, cz), (cx + R * math.cos(a), y, cz + R * math.sin(a)), 0.1, steel)
            ball(g, cx + R * 0.6 * math.cos(a), y - 0.1, cz + R * 0.6 * math.sin(a), 0.17, flat("#ffe9a0", 0.2), 6)
    g.beam((cx, cy - 1.6, cz), (cx, cy + 1.6, cz), 0.9, flat("#e0b040", 0.35, 0.4))
    for i in range(16):
        a = 2 * math.pi * i / 16
        x, z, c = cx + R * math.cos(a), cz + R * math.sin(a), ("#e8862a", "#2f79c0", "#2f9a6a", "#d9486a")[i % 4]
        g.beam((x, cy - 1.1, z), (x, cy + 1.1, z), 0.14, steel)
        g.box(x - 0.75, cy - 0.8, z - 2.0, x + 0.75, cy + 0.8, z - 1.1, flat(c, 0.45))
        g.box(x - 0.8, cy - 0.85, z - 0.45, x + 0.8, cy + 0.85, z - 0.2, flat(c, 0.45))
        for u in (-0.7, 0.7):
            g.beam((x + u, cy, z - 1.2), (x + u, cy, z - 0.3), 0.08, steel)
    # karuzela
    x, y = 18.4, 8.6
    g.cyl(x, y, 0, 0.5, 3.6, flat("#d9a441", 0.5), n=28)
    g.cyl(x, y, 0.5, 4.0, 0.7, flat("#f7f3ea", 0.5), n=14)
    for i in range(16):
        a, b = 2 * math.pi * i / 16, 2 * math.pi * (i + 1) / 16
        m = flat("#c8322b" if i % 2 else "#f7f3ea", 0.6)
        g.quad([(x + 3.7 * math.cos(a), y + 3.7 * math.sin(a), 3.7), (x + 3.7 * math.cos(b), y + 3.7 * math.sin(b), 3.7), (x, y, 5.8)], m)
        g.quad([(x + 3.7 * math.cos(b), y + 3.7 * math.sin(b), 3.2), (x + 3.7 * math.cos(a), y + 3.7 * math.sin(a), 3.2), (x + 3.7 * math.cos(a), y + 3.7 * math.sin(a), 3.7), (x + 3.7 * math.cos(b), y + 3.7 * math.sin(b), 3.7)][::-1], flat("#e0b040", 0.4))
        if i % 2:
            u, v, h = x + 2.7 * math.cos(a), y + 2.7 * math.sin(a), 1.2 + 0.4 * math.sin(i)
            g.cyl(u, v, 0.5, 3.6, 0.05, flat("#e0b040", 0.3, 0.5), n=6)
            t = a + math.pi / 2
            g.beam((u - 0.5 * math.cos(t), v - 0.5 * math.sin(t), h), (u + 0.5 * math.cos(t), v + 0.5 * math.sin(t), h), 0.4, white)
            g.beam((u + 0.45 * math.cos(t), v + 0.45 * math.sin(t), h), (u + 0.75 * math.cos(t), v + 0.75 * math.sin(t), h + 0.55), 0.24, white)
            for q in (-0.35, 0.35):
                g.beam((u + q * math.cos(t), v + q * math.sin(t), h), (u + q * 1.2 * math.cos(t), v + q * 1.2 * math.sin(t), h - 0.55), 0.12, white)
    ball(g, x, y, 6.0, 0.3, flat("#e0b040", 0.3, 0.5), 10)
    # namioty i budki
    for x, y, c in ((20.4, 18.6, "#2f79c0"), (3.4, 5.4, "#d9486a")):
        for i in range(12):
            a, b = 2 * math.pi * i / 12, 2 * math.pi * (i + 1) / 12
            m = flat(c if i % 2 else "#f7f3ea", 0.8)
            pa, pb = (x + 2.6 * math.cos(a), y + 2.6 * math.sin(a)), (x + 2.6 * math.cos(b), y + 2.6 * math.sin(b))
            g.quad([(*pa, 0), (*pb, 0), (*pb, 2.4), (*pa, 2.4)], m)
            g.quad([(*pa, 2.4), (*pb, 2.4), (x, y, 4.8)], m)
        g.beam((x, y, 4.7), (x, y, 5.9), 0.08, white)
        g.quad([(x, y, 5.9), (x + 0.9, y, 5.65), (x, y, 5.4)], flat("#e0b040", 0.7))
    g.model("ice-cream-kiosk-on", 9.2, 3.2, 90, 1.0)
    for x in (0.7, 23.3):  # girlandy
        g.beam((x, 0.8, 0), (x, 0.8, 4), 0.12, white)
    for i in range(24):
        t = i / 23
        ball(g, 0.7 + 22.6 * t, 0.8, 4 - 1.4 * math.sin(math.pi * t), 0.15, flat(("#c8322b", "#e0b040", "#2f79c0", "#2f9a6a")[i % 4], 0.3), 6)
    crowd(g, 18, 1, 1.4, 23, 11, lambda x, y: math.hypot(x - 18.4, y - 8.6) > 4.4 and math.hypot(x - 3.4, y - 5.4) > 3.2 and abs(x - 9.2) + abs(y - 3.2) > 3)
    for x, y in ((1.4, 22.6), (17, 22.6), (22.6, 13.6), (1.4, 11)):
        tree(g, x, y, 5.5)


@item("aquapark", 2, 2)
def aquapark(g, k):
    """Aquapark: rury zjeżdżalni, baseny i leżaki."""
    lot(g, 2, 2, "pave")
    r, wa = g.r, mat("water", "#4fb3cf")
    edge = flat("#f4f6f4", 0.4)
    for x0, y0, x1, y1 in ((3, 3, 13, 9.4), (15.4, 3, 21.6, 12.6)):
        g.box(x0 - 0.5, y0 - 0.5, 0, x1 + 0.5, y1 + 0.5, 0.25, edge, edge)
        g.rect(x0, y0, x1, y1, 0.27, wa)
        for _ in range(7):
            x, y = r.uniform(x0 + 0.6, x1 - 0.6), r.uniform(y0 + 0.6, y1 - 0.6)
            ball(g, x, y, 0.4, 0.17, flat(r.choice(SKIN), 0.7), 8)
            if r.random() < 0.5:
                g.cyl(x, y, 0.24, 0.42, 0.45, flat(r.choice(["#e0402f", "#f2c14a", "#2f9a6a"]), 0.5), n=14)
    b = (2, 15.4, 13, 22.6)
    fr = flat("#59646a", 0.3, 0.5)
    walls(g, b, 0, lambda W: W.curtain(0, 6.2, mat("curtain", "#2a6a74", "#c4e4e4"), fr, 6.2, 1.8, 0.12))
    n = 8
    for i in range(n):  # falisty dach
        a, c = i / n, (i + 1) / n
        z = lambda t: 6.4 + 1.1 * math.sin(t * 2 * math.pi)
        g.quad([(1.5 + 12 * a, 14.9, z(a)), (1.5 + 12 * c, 14.9, z(c)), (1.5 + 12 * c, 23, z(c)), (1.5 + 12 * a, 23, z(a))], flat("#f4f2ec", 0.3))
        g.quad([(1.5 + 12 * a, 14.9, z(a) - 0.4), (1.5 + 12 * c, 14.9, z(c) - 0.4), (1.5 + 12 * c, 14.9, z(c)), (1.5 + 12 * a, 14.9, z(a))], flat("#2f79c0", 0.4))
    # wieża i zjeżdżalnie
    st = flat("#e8eaea", 0.4, 0.3)
    tx, ty = 18.8, 18.6
    for x in (tx - 1.4, tx + 1.4):
        for y in (ty - 1.4, ty + 1.4):
            g.beam((x, y, 0), (x, y, 12.6), 0.26, st)
    for z in (3.4, 6.8, 10.2):
        g.box(tx - 1.7, ty - 1.7, z, tx + 1.7, ty + 1.7, z + 0.2, st)
    hip(g, (tx - 1.7, ty - 1.7, tx + 1.7, ty + 1.7), 12.6, 1.8, flat("#e0402f", 0.5), 0.3)
    for c, z0, q, phase, end in (("#e8862a", 10.0, 3.6, 0.0, (18.4, 11.6)), ("#2f79c0", 6.6, 2.9, 2.2, (12.4, 8.2))):
        m, pts, t = flat(c, 0.35), [], 26
        for i in range(t + 1):
            s = i / t
            a = phase + s * 2 * math.pi * 1.35
            x, y = tx - 3.2 + q * math.cos(a), ty - 2.4 + q * math.sin(a)
            e = max(0, (s - 0.72) / 0.28)
            e = e * e * (3 - 2 * e)
            pts.append((x + (end[0] - x) * e, y + (end[1] - y) * e, z0 * (1 - s) ** 0.9 + 0.7))
        pts.insert(0, (tx, ty, z0 + 0.7))
        for a, d in zip(pts, pts[1:]):
            g.beam(a, d, 1.15, m)
        for a in pts:
            ball(g, *a, 0.6, m, 10)
        for a in pts[4:-3:5]:
            g.beam((a[0], a[1], 0), a, 0.2, st)
    for i in range(6):
        g.model("sun-lounger", 3.2 + i * 1.7, 12.2, 0, 1.0)
        if i % 2:
            parasol(g, 4.0 + i * 1.7, 12.6, ("#2f79c0", "#e0402f", "#f2c14a")[i // 2])
    crowd(g, 8, 1.4, 10.2, 14.4, 14.4, lambda x, y: not 11 < y < 13.6)
    for x, y in ((1.3, 1.4), (14, 1.6), (22.8, 1.6), (23, 14), (1.2, 13.8)):
        tree(g, x, y, 5)
    hedge(g, 0.6, 0.5, 23.4, 0.5)


@item("spa", 2, 2)
def spa(g, k):
    """Luksusowy hotel z tarasami, ogrodem i basenem od frontu."""
    lot(g, 2, 2)
    white, fr, gl = flat("#f6f3ec", 0.4), flat("#8a8f92", 0.3, 0.5), "#7fa8b8"
    g.rect(1, 1, 23, 11, 0.02, mat("pave", "#d9cdb8"))
    for f in range(8):
        y0 = 11 + f * 0.95
        b = (2, y0, 22, 22.4)
        z = f * 3.1
        walls(g, b, z, lambda W: (W.quad(0, z, W.w, z + 3.1, white), [W.pane(0.5 + i * (W.w - 1) / max(1, round(W.w / 2.5)), z + 0.3, 0.3 + (i + 1) * (W.w - 1) / max(1, round(W.w / 2.5)), z + 2.6, -0.06, fr, 2, 1, mat("glass", gl, 2)) for i in range(max(1, round(W.w / 2.5)))]))
        g.box(1.7, y0 - 0.95, z + 2.95, 22.3, y0 + 0.3, z + 3.15, white)
        if f:
            for i in range(8):
                x = 2.2 + i * 2.5
                g.box(x, y0 - 0.95, z, x + 2.2, y0 - 0.9, z + 0.9, mat("glass", "#a9cbd6", 1))
                if (i * 7 + f * 3) % 5 == 0:
                    bush(g, x + 0.4, y0 - 0.5, 0.8)
    top = 8 * 3.1
    flat_roof(g, (2, 18.6, 22, 22.4), top, white, 0.6)
    g.box(8, 19, top, 16, 21.8, top + 2.6, mat("glass", "#4f7f8f", 2), white)
    g.box(6.6, 18.5, top + 0.5, 17.4, 18.7, top + 2.4, flat("#2f4f5f", 0.4))
    for i in range(5):
        g.box(7.4 + i * 1.9, 18.4, top + 0.9, 8.7 + i * 1.9, 18.52, top + 2.0, flat("#f2d28a", 0.3))
    # basen i leżaki
    wa = mat("water", "#4fb3cf")
    g.cyl(9, 5.6, 0, 0.2, 3.9, white, n=36, top=white)
    g.cyl(14.4, 5.4, 0, 0.2, 3.1, white, n=36, top=white)
    g.cyl(9, 5.6, 0.2, 0.22, 3.5, wa, n=36)
    g.cyl(14.4, 5.4, 0.2, 0.23, 2.7, wa, n=36)
    g.rect(9, 3.4, 14.4, 7.6, 0.235, wa)
    for x, y in ((8, 5), (10, 6.6), (14.6, 5.2), (12, 5.8)):
        ball(g, x, y, 0.34, 0.17, flat(g.r.choice(SKIN), 0.7), 8)
    for i in range(3):
        g.model("sun-lounger", 19.4, 3 + i * 2.4, 90, 1.0)
        g.model("sun-lounger", 3.2, 3 + i * 2.4, -90, 1.0)
        parasol(g, 20.6, 4.1 + i * 2.4, "#e8d9b0")
        parasol(g, 2.2, 4.1 + i * 2.4, "#e8d9b0")
    g.box(9.6, 8.8, 3.0, 14.4, 11.2, 3.3, flat("#c9a24a", 0.35, 0.4))
    for x in (9.9, 14.1):
        g.cyl(x, 9.1, 0, 3.0, 0.14, flat("#c9a24a", 0.35, 0.4), n=10)
    crowd(g, 6, 4.6, 0.9, 18, 9.8, lambda x, y: math.hypot(x - 9, y - 5.6) > 4.3 and math.hypot(x - 14.4, y - 5.4) > 3.6)
    for x, y in ((1, 1), (6, 0.8), (18, 0.8), (23, 1), (23, 9.6), (1, 9.6)):
        tree(g, x, y, 4.6)
    hedge(g, 1.6, 0.4, 22.4, 0.4)


# --- zabytki ---------------------------------------------------------------------------------------
def battlement(g, x0, y0, x1, y1, z, m, step=0.9, t=0.5):
    L = max(1, round(math.hypot(x1 - x0, y1 - y0) / step))
    for i in range(L):
        if i % 2 == 0:
            a, b = i / L, (i + 1) / L
            xa, ya, xb, yb = x0 + (x1 - x0) * a, y0 + (y1 - y0) * a, x0 + (x1 - x0) * b, y0 + (y1 - y0) * b
            g.box(min(xa, xb) - (t / 2 if xa == xb else 0), min(ya, yb) - (t / 2 if ya == yb else 0), z, max(xa, xb) + (t / 2 if xa == xb else 0), max(ya, yb) + (t / 2 if ya == yb else 0), z + 0.9, m)


@item("castle", 2, 2)
def castle(g, k):
    """Zamek na wzgórzu: mury, baszty i dziedziniec."""
    lot(g, 2, 2)
    st, roof, dark = mat("stone", "#b5a88f"), mat("tiles", "#8f4a34"), flat("#2b2622", 0.8)
    for i in range(5):
        q = 0.3 + i * 0.55
        g.box(0.4 + q, 0.6 + q, i * 0.4, 23.6 - q, 23.6 - q, (i + 1) * 0.4, mat("grass", "#5d7a38"), mat("grass", "#5d7a38"))
    z = 2.0
    for x0, y0, x1, y1 in ((5, 5, 19, 6), (5, 19, 19, 20), (5, 5, 6, 20), (18, 5, 19, 20)):
        g.box(x0, y0, z, x1, y1, z + 5.4, st)
    for a in ((5, 5.2, 19, 5.2), (18.8, 5, 18.8, 20), (5.2, 5, 5.2, 20), (5, 19.8, 19, 19.8)):
        battlement(g, *a, z + 5.4, st)
    for x, y, h, r in ((5, 5, 9.0, 1.9), (19, 5, 9.0, 1.9), (5, 20, 9.6, 1.9), (19, 20, 13.6, 2.4)):
        g.cyl(x, y, z, z + h, r * 1.06, st, r, 20)
        g.cyl(x, y, z + h, z + h + 0.9, r * 1.18, st, n=20)
        g.cyl(x, y, z + h + 0.9, z + h + 0.9 + r * 2.3, r * 1.25, roof, 0.02, 20)
        g.beam((x, y, z + h + r * 2.9), (x, y, z + h + r * 2.3 + 2.6), 0.1, dark)
        g.quad([(x, y, z + h + r * 2.3 + 2.6), (x + 1.3, y, z + h + r * 2.3 + 2.25), (x, y, z + h + r * 2.3 + 1.8)], flat("#a5262a", 0.7))
        for a in (-1.9, -1.0, 0.0):
            for q in (0.35, 0.68):
                g.box(x + r * 1.03 * math.cos(a) - 0.16, y + r * 1.03 * math.sin(a) - 0.16, z + h * q, x + r * 1.03 * math.cos(a) + 0.16, y + r * 1.03 * math.sin(a) + 0.16, z + h * q + 1.1, dark)
    b = (8.4, 12.4, 17.6, 18.8)  # pałac
    walls(g, b, z, lambda W: W.windows(z, 4.0, 2, 2.4, mat("plaster", "#e2d2ae"), flat(FR, 0.6), (1.1, 2.2), 1.0, 0.3, trim=mat("stone", CREAM)))
    gable(g, b, z + 8, 4.6, roof, mat("plaster", "#e2d2ae"), "x", 0.4)
    g.box(10.2, 3.6, 0, 13.8, 6.4, z + 7.2, st)  # brama
    battlement(g, 10.2, 3.9, 13.8, 3.9, z + 7.2, st)
    battlement(g, 13.6, 3.6, 13.6, 6.4, z + 7.2, st)
    g.box(11.1, 3.55, 0.6, 12.9, 3.65, 4.4, dark)
    for i in range(5):
        g.beam((11.2 + i * 0.4, 3.5, 2.2), (11.2 + i * 0.4, 3.5, 4.4), 0.08, flat("#6a5a46"))
    for i in range(6):
        g.box(11.0, 0.2 + i * 0.58, 0, 13.0, 0.2 + (i + 1) * 0.58, 0.2 + i * 0.12, mat("wood", "#8a6440"))
    crowd(g, 5, 9.6, 0.4, 14.4, 2.6)
    for x, y in ((2, 2), (6, 1.4), (18, 1.4), (22, 2.4), (22.4, 9), (22.4, 15), (1.6, 9), (1.6, 15), (1.8, 21.6), (22, 22.4), (12, 22.6)):
        tree(g, x, y, g.r.uniform(4.5, 6.5))


FR = "#f0ede6"


@item("gate", 2, 1)
def gate(g, k):
    """Stara brama miejska z kawałkiem muru i ulicą pod łukiem."""
    lot(g, 2, 1, "pave")
    br, st, roof = mat("brick", "#a5573f"), mat("stone", "#cbbfa8"), mat("tiles", "#4f5a5a")
    for x0, x1 in ((0.4, 7), (17, 23.6)):
        g.box(x0, 4.6, 0, x1, 6.4, 5.0, br)
        battlement(g, x0, 4.8, x1, 4.8, 5.0, br)
    for x in (8.4, 15.6):
        g.cyl(x, 5.5, 0, 12, 2.0, br, 1.9, 22)
        g.cyl(x, 5.5, 11.4, 12.4, 2.25, st, n=22)
        g.cyl(x, 5.5, 12.4, 17.4, 2.4, roof, 0.02, 22)
        ball(g, x, 5.5, 17.6, 0.25, flat("#e0b040", 0.3, 0.5), 8)
        for a in (-1.57, 0.0):
            for z in (4, 7.6):
                g.box(x + 1.96 * math.cos(a) - 0.2, 5.5 + 1.96 * math.sin(a) - 0.2, z, x + 1.96 * math.cos(a) + 0.2, 5.5 + 1.96 * math.sin(a) + 0.2, z + 1.4, flat("#2b2622"))
    for x0, x1 in ((9.6, 10.4), (13.6, 14.4)):
        g.box(x0, 4.0, 0, x1, 7.0, 6.0, br)
    g.box(9.6, 4.0, 6.0, 14.4, 7.0, 10.4, br)
    for i in range(8):  # łuk
        a, b = math.pi * i / 8, math.pi * (i + 1) / 8
        g.beam((12 + 1.7 * math.cos(a), 3.95, 4.4 + 1.7 * math.sin(a)), (12 + 1.7 * math.cos(b), 3.95, 4.4 + 1.7 * math.sin(b)), 0.45, st)
    g.box(10.4, 6.6, 0, 13.6, 6.8, 5.8, flat("#1f1b18"))
    g.box(9.5, 3.9, 10.4, 14.5, 7.1, 10.8, st)
    hip(g, (9.6, 4.0, 14.4, 7.0), 10.8, 2.2, roof, 0.2)
    g.cyl(12, 3.92, 8.4, 8.4, 0.01, st)
    for i in range(20):  # zegar
        a, b = 2 * math.pi * i / 20, 2 * math.pi * (i + 1) / 20
        g.quad([(12, 3.93, 8.3), (12 + 1.0 * math.cos(a), 3.93, 8.3 + math.sin(a)), (12 + 1.0 * math.cos(b), 3.93, 8.3 + math.sin(b))], flat("#fbf6e6", 0.4))
    g.beam((12, 3.9, 8.3), (12, 3.9, 9.05), 0.1, flat("#222222"))
    g.beam((12, 3.9, 8.3), (12.5, 3.9, 8.1), 0.1, flat("#222222"))
    crowd(g, 8, 2, 0.6, 22, 3.4)
    for x in (3, 20.6):
        table(g, x, 2.2, "#2f7a55")
        lamp(g, x + 2.4, 1.0)
    for x, y in ((2, 9.4), (6, 9.8), (18, 9.8), (22, 9.4)):
        tree(g, x, y, 5.6)


@item("obelisk", 1, 1, 1)
def obelisk(g, k):
    lot(g, 1, 1, "pave")
    st = mat("stone", "#c4b79c")
    for i in range(3):
        g.box(3.2 + i * 0.6, 3.2 + i * 0.6, i * 0.35, 8.8 - i * 0.6, 8.8 - i * 0.6, (i + 1) * 0.35, st)
    g.box(5, 5, 1.05, 7, 7, 2.6, st)
    a, b, z0, z1 = 0.75, 0.42, 2.6, 11.6
    p = lambda s, z: [(6 - s, 6 - s, z), (6 + s, 6 - s, z), (6 + s, 6 + s, z), (6 - s, 6 + s, z)]
    lo, hi = p(a, z0), p(b, z1)
    for i in range(4):
        j = (i + 1) % 4
        g.quad([lo[i], lo[j], hi[j], hi[i]], st)
        g.quad([hi[i], hi[j], (6, 6, 12.6)], flat("#e0b040", 0.3, 0.5))
    for x, y in ((1.8, 1.8), (10.2, 1.8), (1.8, 10.2), (10.2, 10.2)):
        g.box(x - 1, y - 1, 0, x + 1, y + 1, 0.4, st, mat("grass", "#4b622f"))
        for i in range(9):
            ball(g, x - 0.7 + (i % 3) * 0.7, y - 0.7 + (i // 3) * 0.7, 0.55, 0.26, flat(("#c8322b", "#f2c14a", "#e8e2f0")[(i + int(x)) % 3], 0.8), 6)
    crowd(g, 5, 0.8, 0.8, 11.2, 11.2, lambda x, y: max(abs(x - 6), abs(y - 6)) > 3.4 and min(abs(x - 6), abs(y - 6)) < 2.6)


@item("fountain", 1, 1, 1)
def fountain_item(g, k):
    lot(g, 1, 1, "pave")
    g.cyl(6, 6, 0, 0.03, 4.8, mat("pave", "#c9b79a"), n=32)
    fountain(g, 6, 6, 2.6)
    for x, y, rot in ((6, 1.6, 180), (10.4, 6, -90), (1.6, 6, 90)):
        g.model("cast-iron-plaza-bench", x, y, rot, 1.0)
    for x, y in ((1.5, 1.5), (10.5, 1.5), (1.5, 10.5), (10.5, 10.5)):
        g.box(x - 0.9, y - 0.9, 0, x + 0.9, y + 0.9, 0.4, mat("stone", "#a59c8c"), mat("grass", "#4b622f"))
        tree(g, x, y, 5, "linden")
    crowd(g, 6, 1, 1, 11, 11, lambda x, y: 3.2 < math.hypot(x - 6, y - 6) < 4.6)


@item("cafe", 1, 1)
def cafe(g, k):
    """Ogródek kawiarni."""
    lot(g, 1, 1, "pave")
    g.rect(1, 1, 11, 11, 0.02, mat("wood", "#a5805a"))
    g.model("coffee-kiosk", 8.4, 8.6, 180, 1.0, 0, "#8a5a36")
    for i, (x, y) in enumerate(((2.8, 2.8), (6.2, 2.8), (9.4, 3.0), (2.8, 6.4), (3.0, 9.6))):
        table(g, x, y, ("#c8322b", "#2f7a55", "#d9a441")[i % 3], 1 + i % 3)
    for x in (0.7, 5.9, 11.3):
        g.box(x - 0.5, 0.5, 0, x + 0.5, 1.1, 0.5, mat("wood", "#7a5232"))
        bush(g, x, 0.8, 0.9)
    crowd(g, 3, 5, 5, 7.4, 10.6)
    tree(g, 0.9, 11.2, 5)


@item("playground", 1, 1, 1)
def playground(g, k):
    lot(g, 1, 1)
    g.rect(1.4, 1.4, 10.6, 10.6, 0.02, mat("soil", "#d8bf8c"))
    g.model("playground-slide", 3.6, 7.6, 0, 1.4, 0, "#e0402f")
    g.model("playground-roundabout", 7.8, 3.6, 0, 1.2, 0, "#2f79c0")
    g.model("backyard-swing-set", 7.4, 8.6, 0, 1.3, 0, "#f2c14a")
    crowd(g, 7, 1.6, 1.6, 10.4, 10.4)
    for a in ((0.6, 0.6, 11.4, 0.6), (11.4, 0.6, 11.4, 11.4)):
        hedge(g, *a, 0.9)
    for x, y in ((0.9, 11), (11, 11.2), (0.9, 5)):
        tree(g, x, y, 6)


@item("bandstand", 1, 1, 1)
def bandstand(g, k):
    lot(g, 1, 1)
    g.cyl(6, 6, 0, 0.03, 5.4, mat("pave", "#cdbb9c"), n=32)
    g.model("promenade-bandstand", 6, 6, 0, 0.85, 0, "#5f8f7c")
    crowd(g, 8, 0.8, 0.8, 11.2, 4, lambda x, y: math.hypot(x - 6, y - 6) > 4)
    for x, y in ((1, 1), (11, 11), (1, 11), (11, 1.2)):
        tree(g, x, y, 6)


# --- nad wodą ---------------------------------------------------------------------------------------
def towel(g, x, y, a, c):
    dx, dy = math.cos(a), math.sin(a)
    p = lambda u, v: (x + dx * u - dy * v, y + dy * u + dx * v, 0.06)
    g.quad([p(-0.9, -0.42), p(0.9, -0.42), p(0.9, 0.42), p(-0.9, 0.42)], flat(c, 0.9))
    s, m = flat(g.r.choice(SKIN), 0.7), flat(g.r.choice(TOPS), 0.8)
    q = lambda u, v, z: (x + dx * u - dy * v, y + dy * u + dx * v, z)
    g.beam(q(-0.35, 0, 0.17), q(0.1, 0, 0.17), 0.34, s)
    g.beam(q(0.1, 0, 0.17), q(0.3, 0, 0.17), 0.34, m)
    for v in (-0.1, 0.1):
        g.beam(q(0.3, v, 0.14), q(0.85, v * 1.4, 0.12), 0.14, s)
    ball(g, *q(-0.62, 0, 0.18), 0.15, flat(g.r.choice(HAIR), 0.8), 8)


def beach(g, k):
    """Kawałek plaży bez podłoża: piasek rysuje teren, a tu są parasole, leżaki i ludzie."""
    r = g.r
    cs = ("#e0402f", "#2f79c0", "#f2c14a", "#2f9a6a", "#e8862a", "#d9486a")
    if k == 3:
        g.model("lifeguard-tower", 6, 7, 0, 1.0, 0, "#e0402f")
        crowd(g, 3, 1, 1, 11, 4)
        for i in range(3):
            towel(g, 2 + i * 3.6, 2.2 + (i % 2), r.uniform(0, 6), cs[i])
        return
    if k == 4:
        g.model("beach-cafe-kiosk", 7, 7.4, 180, 1.1)
        for x, y in ((3, 3), (7, 2.6), (2.6, 7)):
            table(g, x, y, "#2f79c0", 2)
        return
    if k == 5:  # siatkówka
        for x in (6,):
            for y in (2.4, 9.6):
                g.cyl(x, y, 0, 2.4, 0.07, flat("#e8e2d2"), n=6)
        for i in range(9):
            g.beam((6, 2.4 + i * 0.9, 1.4), (6, 2.4 + i * 0.9, 2.35), 0.03, flat("#f7f3ea"))
        for z in (1.4, 1.72, 2.04, 2.35):
            g.beam((6, 2.4, z), (6, 9.6, z), 0.04, flat("#f7f3ea"))
        for x, y in ((3, 4), (3.4, 8), (9, 3.6), (8.6, 8.4)):
            folk(g, x, y)
        ball(g, 5, 6, 3.2, 0.16, flat("#fffaf0"), 8)
        return
    spots = []
    for _ in range(200):
        x, y = r.uniform(1.4, 10.6), r.uniform(1.4, 10.6)
        if len(spots) < 6 and all(math.hypot(x - a, y - b) > 2.7 for a, b in spots):
            spots.append((x, y))
    for i, (x, y) in enumerate(spots):
        c = cs[(i + k) % 6]
        parasol(g, x, y, c)
        a = r.uniform(-0.5, 0.5) + 1.57
        if (i + k) % 3 == 0:
            g.model("sun-lounger", x + 1.0, y - 0.7, 0, 1.0)
            g.model("sun-lounger", x - 0.9, y - 0.7, 0, 1.0)
        else:
            towel(g, x + 0.9, y - 0.9, a, cs[(i * 2 + k + 1) % 6])
            if i % 2:
                towel(g, x - 0.7, y - 1.0, a, cs[(i * 3 + k) % 6])
    crowd(g, 2, 1, 1, 11, 11, lambda x, y: all(math.hypot(x - a, y - b) > 1.7 for a, b in spots))


for _k in range(6):
    ITEMS[f"beach{_k + 1}"] = (1, 1, "flat", beach, _k, 1)


def deck(g, x0, y0, x1, y1, z=1.1):
    w = [mat("wood", c) for c in ("#a98a66", "#9a7c5a", "#b59a78")]
    along = x1 - x0 > y1 - y0
    n = int((x1 - x0 if along else y1 - y0) / 0.5)
    for i in range(n):
        if along:
            g.box(x0 + i * 0.5, y0, z - 0.12, x0 + i * 0.5 + 0.46, y1, z, w[(i * 7) % 3])
        else:
            g.box(x0, y0 + i * 0.5, z - 0.12, x1, y0 + i * 0.5 + 0.46, z, w[(i * 7) % 3])


def railing(g, a, b, z=1.1):
    m = flat("#f4f2ec", 0.5)
    L = max(1, round(math.hypot(b[0] - a[0], b[1] - a[1]) / 1.5))
    for i in range(L + 1):
        t = i / L
        x, y = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
        g.beam((x, y, z), (x, y, z + 1.0), 0.09, m)
    for h in (0.5, 1.0):
        g.beam((*a, z + h), (*b, z + h), 0.07, m)


def pier(g, k):
    """Odcinek mola wzdłuż osi y (obrót 1 daje oś x)."""
    pile = mat("wood", "#5a4634")
    for y in (1.5, 5.5, 9.5):
        for x in (3.6, 8.4):
            g.cyl(x, y, -0.4, 1.0, 0.22, pile, n=8)
    deck(g, 3.2, 0, 8.8, 12)
    railing(g, (3.3, 0), (3.3, 12))
    railing(g, (8.7, 0), (8.7, 12))
    for x in (3.3, 8.7):
        g.cyl(x, 6, 1.1, 4.4, 0.07, flat("#2f3b3a", 0.4, 0.4), n=6)
        ball(g, x, 6, 4.6, 0.26, flat("#fff2cf", 0.3), 8)
    crowd(g, 3, 4, 0.8, 8, 11.2, z=1.1)
    g.model("cast-iron-plaza-bench", 4.0, 9, 90, 1.0, 1.1)


ITEMS["pier"] = (1, 1, "flat", pier, 0, 2)


def pierhead(g, k):
    """Koniec mola: pawilon z restauracją."""
    pile = mat("wood", "#5a4634")
    for x in range(5):
        for y in range(5):
            g.cyl(2.4 + x * 4.8, 2.4 + y * 4.8, -0.4, 1.0, 0.26, pile, n=8)
    deck(g, 1.2, 1.2, 22.8, 22.8)
    for a, b in (((1.3, 1.3), (22.7, 1.3)), ((22.7, 1.3), (22.7, 22.7)), ((22.7, 22.7), (1.3, 22.7)), ((1.3, 22.7), (1.3, 1.3))):
        railing(g, a, b)
    white, cop = flat("#f6f3ec", 0.5), mat("seam", COPPER, 0.7)
    n, x, y = 8, 12, 12.6
    ring = lambda r, z: [(x + r * math.cos(2 * math.pi * (i + 0.5) / n), y + r * math.sin(2 * math.pi * (i + 0.5) / n), z) for i in range(n)]
    lo, hi = ring(6.2, 1.1), ring(6.2, 5.4)
    for i in range(n):
        j = (i + 1) % n
        g.quad([lo[i], lo[j], hi[j], hi[i]], mat("glass", "#6d93a0", 2))
        g.beam(lo[i], hi[i], 0.4, white)
        for z in (1.5, 3.2, 5.2):
            g.beam((*lo[i][:2], z), (*lo[j][:2], z), 0.24, white)
        a, b = ring(7.4, 5.4), ring(2.4, 8.2)
        g.quad([a[i], a[j], b[j], b[i]], cop)
        c, d = ring(2.2, 8.2), ring(2.2, 10.0)
        g.quad([c[i], c[j], d[j], d[i]], mat("glass", "#6d93a0", 2))
        g.beam(c[i], d[i], 0.24, white)
        e = ring(2.9, 10.0)
        g.quad([e[i], e[j], (x, y, 12.4)], cop)
    g.beam((x, y, 12.2), (x, y, 14.8), 0.12, white)
    g.quad([(x, y, 14.8), (x + 1.6, y, 14.4), (x, y, 14.0)], flat("#a5262a", 0.7))
    for i in range(6):
        table(g, 3.4 + (i % 3) * 8.4, 3.4 + (i // 3) * 17.4, ("#e8d9b0", "#2f79c0")[i % 2], 2)
    crowd(g, 6, 2, 2, 22, 5, z=1.1)
    for u, v in ((2, 9), (22, 9), (2, 17), (22, 17)):
        lamp(g, u, v, 5)


ITEMS["pierhead"] = (2, 2, "flat", pierhead, 0, 1)


def boat(g, x, y, rot, L=6.0, sail=False, c="#f4f2ec", trim="#2f79c0", z=0.0):
    """Mała łódź; dziób patrzy na -y przed obrotem."""
    a = math.radians(rot)
    p = lambda u, v, w: (x + u * math.cos(a) - v * math.sin(a), y + u * math.sin(a) + v * math.cos(a), z + w)
    B = L * 0.16
    prof = [(-L / 2, 0.02, 0.95), (-L * 0.3, 0.62, 0.86), (0, 1.0, 0.78), (L * 0.42, 0.86, 0.78)]
    hull, tr, wood = flat(c, 0.35), flat(trim, 0.4), mat("wood", "#b98f5e")
    for (v0, b0, h0), (v1, b1, h1) in zip(prof, prof[1:]):
        for s in (-1, 1):
            q = [p(s * B * b0, v0, h0), p(s * B * b1, v1, h1), p(s * B * b1 * 0.7, v1, 0), p(s * B * b0 * 0.7, v0, 0)]
            g.quad(q if s < 0 else q[::-1], hull)
            q = [p(s * B * b0 * 1.02, v0, h0 + 0.06), p(s * B * b1 * 1.02, v1, h1 + 0.06), p(s * B * b1 * 1.01, v1, h1 - 0.14), p(s * B * b0 * 1.01, v0, h0 - 0.14)]
            g.quad(q if s < 0 else q[::-1], tr)
        g.quad([p(-B * b0, v0, h0 - 0.06), p(B * b0, v0, h0 - 0.06), p(B * b1, v1, h1 - 0.06), p(-B * b1, v1, h1 - 0.06)], wood)
    v, b, h = prof[-1]
    g.quad([p(-B * b, v, h), p(-B * b * 0.7, v, 0), p(B * b * 0.7, v, 0), p(B * b, v, h)], hull)
    if sail:
        m = flat("#e8e4da", 0.3, 0.4)
        g.beam(p(0, -L * 0.08, 0.7), p(0, -L * 0.08, L * 1.35), 0.11, m)
        g.beam(p(0, -L * 0.08, 1.4), p(0, L * 0.4, 1.4), 0.1, m)
        w = flat("#fbf9f2", 0.8)
        t0, t1, t2 = p(0.02, -L * 0.06, L * 1.32), p(0.02, -L * 0.06, 1.5), p(L * 0.09, L * 0.38, 1.5)
        mid = p(L * 0.09, L * 0.1, L * 0.62)
        for q in ([t0, t1, mid], [t1, t2, mid], [t2, t0, mid]):
            g.quad(q, w)
            g.quad(q[::-1], w)
        f0, f1, f2 = p(0, -L * 0.1, L * 1.1), p(L * 0.05, -L * 0.1, 1.2), p(0, -L * 0.49, 1.0)
        for q in ([f0, f1, f2], [f2, f1, f0]):
            g.quad(q, flat(trim, 0.8))
    else:
        g.quad([p(-B * 0.8, -L * 0.12, 0.8), p(B * 0.8, -L * 0.12, 0.8), p(B * 0.6, -L * 0.04, 1.5), p(-B * 0.6, -L * 0.04, 1.5)], mat("glass", "#5a7f92", 2))
        for v in (0.05, 0.22):
            q = [p(-B * 0.7, L * v, 0.8), p(B * 0.7, L * v, 0.8), p(B * 0.7, L * (v + 0.09), 1.15), p(-B * 0.7, L * (v + 0.09), 1.15)]
            g.quad(q, flat("#c8322b" if trim != "#c8322b" else "#f2c14a", 0.7))
    fx = p(B * 0.3, L * 0.16, 0.7)
    folk(g, *fx[:2], fx[2], True)


def marina(g, k):
    """Przystań: pomosty i zacumowane jachty."""
    pile = mat("wood", "#5a4634")
    deck(g, 0, 10.4, 24, 13.2)
    for x in (6, 14, 22):
        deck(g, x - 0.9, 13.2, x + 0.9, 23)
        deck(g, x - 0.9, 1, x + 0.9, 10.4)
        for y in (2, 6, 17, 21):
            g.cyl(x - 1.0, y, -0.4, 2.0, 0.16, pile, n=8)
            g.cyl(x + 1.0, y, -0.4, 2.0, 0.16, pile, n=8)
    cs = ("#2f79c0", "#c8322b", "#2f7a55", "#27406b", "#e8862a", "#d9a441")
    i = 0
    for x in (3, 9.6, 11.2, 17.6, 19.2):
        for y in (5.6, 18.2):
            boat(g, x, y, 0 if y < 10 else 180, 6.2 + (i % 3) * 0.8, i % 3 != 1, "#f4f2ec" if i % 4 else "#e8d9b0", cs[i % 6])
            i += 1
    crowd(g, 7, 0.6, 10.8, 23.4, 12.9, z=1.1)
    for x in (2, 10, 18):
        g.cyl(x, 11, 1.1, 4.6, 0.07, flat("#2f3b3a", 0.4, 0.4), n=6)
        ball(g, x, 11, 4.8, 0.24, flat("#fff2cf", 0.3), 8)


ITEMS["marina"] = (2, 2, "flat", marina, 0, 2)


def lighthouse(g, k):
    g.cyl(6, 6, 0, 0.9, 5.4, mat("stone", "#9a9184"), 4.9, 24)
    g.model("old-lighthouse", 6, 6, 180, 0.95, 0.4, "#9a9184")
    crowd(g, 3, 2, 1.6, 10, 3, z=0.9)


ITEMS["lighthouse"] = (1, 1, "flat", lighthouse, 0, 1)


def promenade(g, k):
    """Promenada: morze jest od frontu (y = 0), a za plecami biegnie bulwar."""
    st, white = mat("stone", "#cbbfa8"), flat("#f4f2ec", 0.5)
    g.rect(0, 0, 12, 12, 0.02, mat("pave", "#d3c1a2"))
    g.rect(0, 5.4, 12, 6.0, 0.03, mat("pave", "#a9967c"))
    g.box(0, 0, 0, 12, 0.5, 0.55, st)
    for i in range(5):
        g.cyl(1.2 + i * 2.4, 0.25, 0.55, 1.15, 0.13, st, n=8)
    g.box(0, 0.08, 1.15, 12, 0.42, 1.28, st)
    lamp(g, 6, 1.0, 4.4)
    if k == 0:
        for x in (2.6, 9.4):
            g.model("cast-iron-plaza-bench", x, 2.2, 0, 1.1)
        for x in (3, 9):
            g.box(x - 1.6, 8.4, 0, x + 1.6, 10.2, 0.45, st, mat("grass", "#4b622f"))
            for i in range(8):
                ball(g, x - 1.2 + (i % 4) * 0.8, 8.8 + (i // 4) * 0.9, 0.55, 0.3, flat(("#c8322b", "#f2c14a", "#e8e2f0", "#d9486a")[(i + int(x)) % 4], 0.8), 6)
        tree(g, 6, 9.4, 5.6, "linden")
    elif k == 1:
        for i, x in enumerate((2.2, 5.8, 9.6)):
            table(g, x, 8.6, ("#2f79c0", "#f2c14a")[i % 2], 2)
        g.model("cast-iron-plaza-bench", 9.4, 2.2, 0, 1.1)
    else:
        g.model("ice-cream-kiosk-on", 3.4, 8.8, 90, 1.0)
        folk(g, 5.8, 7.4)
        folk(g, 6.5, 7.2)
        tree(g, 9.8, 9.4, 5.6, "linden")
        g.model("cast-iron-plaza-bench", 2.6, 2.2, 0, 1.1)
    crowd(g, 3, 1, 3.2, 11, 7)


for _k in range(3):
    ITEMS[f"prom{_k + 1}"] = (1, 1, "flat", promenade, _k, 2)


def swim(g, k):
    """Kąpiący się: głowy, dmuchane koła i materace."""
    r, foam = g.r, flat("#e4f1f4", 0.4)
    cs = ("#e0402f", "#f2c14a", "#2f9a6a", "#d9486a", "#f4f2ec")
    for i in range(6 if k < 2 else 3):
        x, y = r.uniform(1, 11), r.uniform(1, 11)
        g.cyl(x, y, 0.0, 0.03, 0.42, foam, n=14)
        if i % 3 == 1:
            g.cyl(x, y, 0.0, 0.18, 0.5, flat(cs[(i + k) % 5], 0.5), n=16)
        ball(g, x, y, 0.22, 0.17, flat(r.choice(SKIN), 0.7), 8)
        ball(g, x, y, 0.28, 0.165, flat(r.choice(HAIR), 0.8), 8, 0.7)
    if k != 1:  # materac
        x, y = r.uniform(3, 9), r.uniform(3, 9)
        g.box(x - 0.95, y - 0.4, 0.02, x + 0.95, y + 0.4, 0.2, flat(cs[k], 0.5))
        g.beam((x - 0.5, y, 0.32), (x + 0.7, y, 0.3), 0.3, flat(r.choice(SKIN), 0.7))
        ball(g, x - 0.72, y, 0.36, 0.15, flat(r.choice(HAIR), 0.8), 8)


for _k in range(3):
    ITEMS[f"swim{_k + 1}"] = (1, 1, "flat", swim, _k, 1)
