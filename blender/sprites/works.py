"""Zakłady gracza, przemysł, port i kolej, pola, lasy oraz kafle dróg, torów i mostów."""
import math

from kit import (T, Wall, bush, car, chimney, cornice, driveway, fence, flat_roof, gable, gate_x, hip, lot, mat, parking, rooftop, tree, walls)

ITEMS = {}
FRAME = "#f0ede6"


def item(zone, w=1, d=1, n=1, turns=2):
    def deco(fn):
        for k in range(n):
            ITEMS[fn.__name__ + (str(k + 1) if n > 1 else "")] = (w, d, zone, fn, k, turns)
        return fn
    return deco


# --- klocki przemysłowe -------------------------------------------------------------
def hall(g, b, h, wall, roof=None, kind="saw", bay=6.0, doors=True):
    """Hala: ściany z bramami i pasem okien; dach szedowy, dwuspadowy albo płaski."""
    fr, dark = mat("flat", "#3a4046", 0.5), mat("seam", "#6f7f86", 0.4)

    def side(W):
        W.quad(0, 0, W.w, h * 0.62, wall)
        W.hole(0, h * 0.62, W.w, h, 0.5, h * 0.66, W.w - 0.5, h * 0.9, wall, 0.15)
        n = max(1, round((W.w - 1) / 1.6))
        for i in range(n):
            a = 0.5 + (W.w - 1) * i / n
            W.pane(a, h * 0.66, a + (W.w - 1) / n, h * 0.9, 0.15, fr, 1, 2)
        if doors and W.side in "SE":
            m = max(1, int(W.w / bay))
            for i in range(m):
                c = W.w * (i + 0.5) / m
                W.slab(c - 1.8, 0, c + 1.8, min(4.2, h * 0.6), 0.08, dark)
                W.slab(c - 2.0, min(4.2, h * 0.6), c + 2.0, min(4.5, h * 0.62), 0.5, fr)
    walls(g, b, 0, side)
    x0, y0, x1, y1 = b
    roof = roof or mat("seam", "#8b979d", 0.5)
    if kind == "saw":
        n = max(2, round((x1 - x0) / 6))
        s = (x1 - x0) / n
        gl = mat("glass", "#4a6676", 2)
        for i in range(n):
            a = x0 + i * s
            g.quad([(a + s, y0, h), (a + s, y1, h), (a + s * 0.3, y1, h + 2.4), (a + s * 0.3, y0, h + 2.4)], roof)
            g.quad([(a, y1, h), (a, y0, h), (a + s * 0.3, y0, h + 2.4), (a + s * 0.3, y1, h + 2.4)], gl)
            for y in (y0, y1):
                g.quad([(a, y, h), (a + s, y, h), (a + s * 0.3, y, h + 2.4)], wall)
            for q in range(int((y1 - y0) / 2)):
                yy = y0 + q * 2
                g.beam((a - 0.02, yy, h), (a + s * 0.3 - 0.02, yy, h + 2.4), 0.12, fr)
    elif kind == "gable":
        gable(g, b, h, 2.6, roof, wall, "x" if x1 - x0 > y1 - y0 else "y", 0.3)
        c = (y0 + y1) / 2
        if x1 - x0 > y1 - y0:
            g.box(x0 + 2, c - 0.8, h + 2.2, x1 - 2, c + 0.8, h + 3.2, roof)
    else:
        flat_roof(g, b, h, wall, 0.6)
        rooftop(g, b, h, 1.0)


def stack(g, x, y, h, r=1.1, color="#9a4f3c", bands=True):
    m = mat("brick", color)
    g.cyl(x, y, 0, h, r, m, r * 0.68, 24, mat("flat", "#1c1a19", 1.0))
    if bands:
        for z in (h - 1.6, h - 4.4):
            rr = r * (1 - 0.32 * z / h) + 0.03
            g.cyl(x, y, z, z + 1.2, rr, mat("flat", "#ddd8cc", 0.8), rr * 0.98, 24)
    g.cyl(x, y, 0, 1.2, r * 1.35, mat("concrete", "#a09b90", 9.0, 9.0), r * 1.3, 24)


def tank(g, x, y, r, h, color="#c9cdcd"):
    m = mat("seam", color, 1.2)
    g.cyl(x, y, 0, h, r, m, n=28)
    g.cyl(x, y, h, h + r * 0.25, r, m, r * 0.1, 28)
    k = mat("flat", "#5a6166", 0.5)
    for i in range(14):  # schody spiralne
        a = i / 14 * 2.2 - 1.9
        g.beam((x + math.cos(a) * (r + 0.4), y + math.sin(a) * (r + 0.4), h * i / 14), (x + math.cos(a + 0.16) * (r + 0.4), y + math.sin(a + 0.16) * (r + 0.4), h * (i + 1) / 14), 0.35, k)


def heap(g, x, y, r, h, color):
    """Hałda: nieregularny stożek."""
    n, m, R = 22, mat("soil", color), g.r
    rings = [(1.0, 0.0), (0.72, 0.38), (0.42, 0.76), (0.14, 0.98)]
    pts = [[(x + math.cos(2 * math.pi * i / n) * r * q * R.uniform(0.9, 1.1), y + math.sin(2 * math.pi * i / n) * r * q * R.uniform(0.9, 1.1), h * z * R.uniform(0.92, 1.05)) for i in range(n)] for q, z in rings]
    for a, b in zip(pts, pts[1:]):
        for i in range(n):
            j = (i + 1) % n
            q = [a[i], a[j], b[j], b[i]]
            g.quad(q, m, [(p[0], p[1]) for p in q])
    g.quad(pts[-1], m, [(p[0], p[1]) for p in pts[-1]])


def conveyor(g, p, q, w=1.6, color="#7f8a8f"):
    m = mat("seam", color, 0.6)
    g.beam(p, q, w, m)
    leg = mat("flat", "#4a5054", 0.5)
    L = math.dist(p, q)
    for i in range(1, max(2, int(L / 7))):
        t = i / max(2, int(L / 7))
        c = [p[k] + (q[k] - p[k]) * t for k in range(3)]
        if c[2] > 2:
            for s in (-0.7, 0.7):
                g.beam((c[0] + s, c[1] + s, 0), (c[0] + s * 0.4, c[1] + s * 0.4, c[2] - 0.6), 0.22, leg)


def headframe(g, x, y, h=24):
    """Wieża szybowa z kołami."""
    m = mat("flat", "#7d3428", 0.55)
    for sx in (-2.4, 2.4):
        for sy in (-2.4, 2.4):
            g.beam((x + sx, y + sy, 0), (x + sx * 0.55, y + sy * 0.55, h), 0.42, m)
    for i in range(6):
        z0, z1 = h * i / 6, h * (i + 1) / 6
        a, b = 2.4 * (1 - 0.45 * i / 6), 2.4 * (1 - 0.45 * (i + 1) / 6)
        for sx, sy, tx, ty in ((-1, -1, 1, -1), (1, -1, 1, 1), (-1, 1, 1, 1), (-1, -1, -1, 1)):
            g.beam((x + sx * a, y + sy * a, z0), (x + tx * b, y + ty * b, z1), 0.18, m)
            g.beam((x + sx * b, y + sy * b, z1), (x + tx * b, y + ty * b, z1), 0.2, m)
    g.beam((x + 1.2, y + 9, 0), (x + 0.7, y + 1.4, h), 0.45, m)
    g.beam((x - 1.2, y + 9, 0), (x - 0.7, y + 1.4, h), 0.45, m)
    g.box(x - 2, y - 2, h, x + 2, y + 2, h + 0.3, mat("flat", "#55595c", 0.6))
    n = 18
    for cx in (-0.7, 0.7):
        for i in range(n):
            a, b = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
            g.beam((x + cx, y + 2 * math.cos(a), h + 2.4 + 2 * math.sin(a)), (x + cx, y + 2 * math.cos(b), h + 2.4 + 2 * math.sin(b)), 0.25, mat("flat", "#2c2f31", 0.5))
            if i % 3 == 0:
                g.beam((x + cx, y, h + 2.4), (x + cx, y + 2 * math.cos(a), h + 2.4 + 2 * math.sin(a)), 0.1, mat("flat", "#2c2f31", 0.5))


def yard_edge(g, w, d, gap=None):
    """Ogrodzenie zakładu z przerwą na bramę od frontu."""
    c = "#6f757a"
    x, e = gate_x(g, w), 0.4
    a, b = gap or (x - 4, x + 4)
    if not gap:  # słupki i odsunięte skrzydło bramy
        post = mat("concrete", "#b9b4a8", 4.0, 4.0)
        for p in (a, b):
            g.box(p - 0.3, e - 0.3, 0, p + 0.3, e + 0.3, 2.3, post)
        fence(g, b if b + 7 < w * T else a - 7, e + 0.45, b + 7 if b + 7 < w * T else a, e + 0.45, 1.9, "#4b5257", 0.6)
    for x0, y0, x1, y1 in ((e, e, a, e), (b, e, w * T - e, e), (e, d * T - e, w * T - e, d * T - e), (e, e, e, d * T - e), (w * T - e, e, w * T - e, d * T - e)):
        fence(g, x0, y0, x1, y1, 1.8, c, 1.5)


# --- przemysł miejski ------------------------------------------------------------------
@item("industry", 2, 2, n=4)
def plant(g, k):
    lot(g, 2, 2, ["concrete", "asphalt", "concrete", "gravel"][k])
    wall = mat(*[("brick", "#8f4f3c"), ("seam", "#c3c8c8", 0.6), ("concrete", "#b9b5aa", 4.0, 3.0), ("brick", "#a5684b")][k])
    if k == 0:
        hall(g, (2, 7, 22, 22), 7, wall)
        stack(g, 20, 4.4, 24, 1.0)
        g.model("material-pallet", 5, 3.5, 20)
        g.model("timber-crate", 8, 4, 0)
        g.model("delivery-truck", 12, 4.4, 90, 1, 0.03)
    elif k == 1:
        hall(g, (2, 8.5, 22, 22.4), 8, wall, kind="flat")
        parking(g, 1, 1, 14, 6, 0.6)
        g.model("flatbed-delivery-lorry", 18, 4, 90, 1, 0.03)
    elif k == 2:
        for x, y, r, h in ((6, 6, 4, 9), (16, 6.4, 4.6, 7), (6.6, 17, 4.6, 11), (17, 17.4, 4, 12)):
            tank(g, x, y, r, h, g.r.choice(["#d5d8d6", "#c3c9ca", "#b8a98a"]))
        for y in (11, 11.8):
            g.beam((1, y, 1.2), (23, y, 1.2), 0.4, mat("flat", "#a9382c", 0.5))
        for x in (3, 9, 15, 21):
            g.beam((x, 11.4, 0), (x, 11.4, 1.2), 0.25, mat("flat", "#5a6166", 0.5))
    else:
        hall(g, (2, 12, 22, 22), 6, wall, kind="gable")
        hall(g, (2, 2.4, 9, 10), 5, wall, kind="flat", doors=False)
        for x, y in ((12, 4), (13, 7), (17, 5), (20, 8)):
            g.model(g.r.choice(["timber-crate", "material-pallet", "freight-crate-and-sack"]), x, y, g.r.uniform(0, 90))
        g.model("tracked-excavator", 17, 8.4, 40)
    yard_edge(g, 2, 2)


@item("industry", 2, 1, n=2)
def warehouse(g, k):
    lot(g, 2, 1, "asphalt")
    wall = mat("seam", ["#8fa3ad", "#b7a88c"][k], 0.6)
    hall(g, (1, 4.2, 23, 11.4), 6.4, wall, kind=["flat", "gable"][k], bay=5.5)
    g.model("delivery-truck", 7, 2.1, 90, 1, 0.03)
    g.model("boxy-delivery-van", 17, 2.0, 90, 1, 0.03)


# --- zakłady gracza ------------------------------------------------------------------------
@item("site", 3, 3)
def farm(g, k):
    lot(g, 3, 3)
    dirt = mat("soil", "#8f7650")
    g.rect(3, 10.6, 33, 18.4, 0.005, dirt)
    driveway(g, 3, 14.5, 4, 32)
    red, white = mat("siding", "#8c2f26"), mat("flat", "#eeeae0", 0.7)
    b = (3, 18.5, 15, 33)

    def barn(W):
        W.quad(0, 0, W.w, 6, red)
        W.slab(0, 0, 0.3, 6, 0.06, white)
        W.slab(W.w - 0.3, 0, W.w, 6, 0.06, white)
        if W.side == "S":
            W.slab(W.w / 2 - 2.2, 0, W.w / 2 + 2.2, 4.4, 0.1, white)
            W.slab(W.w / 2 - 2.0, 0.1, W.w / 2 - 0.05, 4.2, 0.14, red)
            W.slab(W.w / 2 + 0.05, 0.1, W.w / 2 + 2.0, 4.2, 0.14, red)
        else:
            for i in range(4):
                u = W.w * (i + 0.5) / 4
                W.slab(u - 0.6, 2.2, u + 0.6, 3.4, 0.08, white)
                W.slab(u - 0.45, 2.35, u + 0.45, 3.25, 0.1, mat("glass", "#222d36", 1))
    walls(g, b, 0, barn)
    gable(g, b, 6, 5.2, mat("seam", "#8b979d", 0.5), red, "y", 0.6)
    h = (22, 20, 32, 28)
    wall = mat("plaster", "#ece4d2")
    walls(g, h, 0.3, lambda W: W.windows(0.3, 2.9, 2, 2.6, wall, mat("flat", FRAME, 0.6), (1.2, 1.4), 0.9, trim=mat("flat", "#5f7a5a", 0.7)))
    gable(g, h, 6.1, 3.4, mat("tiles", "#7d4330"), wall, "x")
    chimney(g, 29, 24.5, 7, 10.6)
    for x in (18.0, 20.6):
        tank(g, x, 31.5, 1.25, 11, "#c9cfd0")
    s = (2.5, 3, 12.5, 10)
    wood = mat("wood", "#8a6844")
    walls(g, s, 0, lambda W: W.quad(0, 0, W.w, 3.4 if W.side != "S" else 0.9, wood))
    gable(g, s, 3.4, 1.8, mat("seam", "#a05a42", 0.5), wood, "x", 0.5)
    for i in range(5):
        g.cyl(24 + i * 1.7, 5.2, 0, 1.4, 0.75, mat("soil", "#c6a653"), n=14)
    g.model("compact-tractor", 11, 11.6, 80)
    for x, y in ((34, 3), (34.4, 10), (34, 18), (20, 34.6), (27, 34.4), (33.6, 33), (1, 14), (30, 1.4)):
        tree(g, x, y, g.r.uniform(6, 9))
    fence(g, 22.2, 1, 33, 1, 1.1, "#a5876a", 1.4)
    fence(g, 22.2, 1, 22.2, 11, 1.1, "#a5876a", 1.4)


@item("site", 2, 2)
def mill(g, k):
    """Młyn przemysłowy z piekarnią."""
    lot(g, 2, 2, "concrete")
    driveway(g, 2)
    wall, fr, trim = mat("brick", "#9c5a42"), mat("flat", FRAME, 0.6), mat("stone", "#d8ccb4")
    b = (11, 9, 22, 21)
    walls(g, b, 0, lambda W: W.windows(0, 3.6, 5, 2.6, wall, fr, (1.3, 1.9), 0.9, 0.25, trim=trim, lintel=True))
    hip(g, b, 18, 4, mat("tiles", "#4f5358"), 0.5)
    c = (2, 12, 11, 21)
    walls(g, c, 0, lambda W: W.windows(0, 3.6, 2, 3, wall, fr, (1.6, 1.9), 0.9, 0.25, trim=trim))
    flat_roof(g, c, 7.2, wall, 0.6)
    for x, y in ((4, 14.2), (8.4, 14.2), (4, 18.4), (8.4, 18.4)):
        g.cyl(x, y, 7.2, 20, 2.0, mat("concrete", "#d9d4c8", 6.0, 2.0), n=24)
        g.cyl(x, y, 20, 21, 2.05, mat("seam", "#8b979d", 0.4), 0.3, 24)
    g.box(2.4, 15, 20.6, 10, 17.4, 23.4, mat("seam", "#a9b0b2", 0.5))
    conveyor(g, (9.6, 16.2, 22.4), (12.4, 15.5, 19.4), 1.2)
    p = (1.6, 8.2, 9, 12.6)
    walls(g, p, 0, lambda W: W.shop(0, 4.2, ["#b9782f"], bay=3.5, wall=mat("plaster", "#ecdcb9"), awning=1))
    hip(g, p, 4.2, 2, mat("tiles", "#8a4630"), 0.4)
    stack(g, 9.8, 10.4, 15, 0.6, "#8f4a35", False)
    g.model("freight-crate-and-sack", 13, 8, 20)
    g.model("material-pallet", 20, 8, 0)
    yard_edge(g, 2, 2)


@item("site", 3, 3)
def sawmill(g, k):
    lot(g, 3, 3, "soil")
    driveway(g, 3)
    wood = mat("wood", "#94693f")
    hall(g, (3, 16, 24, 30), 5.5, wood, mat("seam", "#6b7a72", 0.5), "gable")
    hall(g, (26, 20, 34, 31), 4.5, mat("siding", "#7f8f86"), None, "gable", doors=False)
    logc, cut = mat("wood", "#6a4a30"), mat("wood", "#c9a26c")
    r = g.r
    for px, py, L in ((2.6, 8.8, 7), (11.4, 8.8, 7)):
        for row in range(4):
            for i in range(6 - row):
                y = py + (i + row / 2) * 0.86
                z = 0.42 + row * 0.74
                q = r.uniform(-0.3, 0.3)
                n = 10
                c = [(math.cos(2 * math.pi * a / n) * 0.42, math.sin(2 * math.pi * a / n) * 0.42) for a in range(n)]
                for a in range(n):
                    A, B = c[a], c[(a + 1) % n]
                    g.quad([(px + q, y + A[0], z + A[1]), (px + L + q, y + A[0], z + A[1]), (px + L + q, y + B[0], z + B[1]), (px + q, y + B[0], z + B[1])], logc)
                g.quad([(px + L + q, y + a, z + b) for a, b in c], cut)
    for x in (28, 32.6):
        for y in (10, 14.4):
            for i in range(5):
                g.box(x - 1.8, y - 1.0, 0.15 + i * 0.5, x + 1.8, y + 1.0, 0.55 + i * 0.5, cut)
    heap(g, 22.4, 11.4, 3, 2, "#c4a06a")
    conveyor(g, (22, 16.5, 4.6), (22, 12, 3.4), 0.8)
    for x, y in ((1.5, 34), (12, 34), (24.6, 34), (34.6, 34)):
        tree(g, x, y, r.uniform(8, 11), "spruce")


@item("site", 3, 3)
def furniture(g, k):
    """Fabryka mebli."""
    lot(g, 3, 3, "asphalt")
    driveway(g, 3)
    wall = mat("brick", "#b5764f")
    hall(g, (3, 13, 33, 32), 7.5, wall)
    o = (20, 8, 33, 13)
    walls(g, o, 0, lambda W: W.windows(0, 3.5, 3, 2.6, mat("plaster", "#e8e0cf"), mat("flat", "#3a4046", 0.5), (1.9, 1.9), 0.8, 0.2))
    flat_roof(g, o, 10.5, mat("plaster", "#e8e0cf"), 0.7)
    rooftop(g, o, 10.5, 1.2)
    g.box(22, 7.6, 7.4, 31, 8, 9.6, mat("flat", "#2f5f50", 0.5))
    g.box(23, 7.55, 7.9, 30, 7.62, 9.1, mat("flat", "#f3eee2", 0.5))
    parking(g, 2, 7.8, 18, 12.6, 0.65)
    tank(g, 5, 33, 1.6, 9)
    yard_edge(g, 3, 3)


def mine(g, ore, wall):
    lot(g, 4, 4, "gravel")
    driveway(g, 4)
    r = g.r
    headframe(g, 15, 27, 26)
    b = (9, 36, 21, 45)
    walls(g, b, 0, lambda W: W.windows(0, 5, 2, 3, wall, mat("flat", FRAME, 0.6), (1.5, 3), 1, 0.3, 2, 3, mat("stone", "#cfc4ae"), True))
    gable(g, b, 10, 3, mat("tiles", "#5a4a42"), wall, "x", 0.4)
    s = (26, 26, 38, 38)
    walls(g, s, 0, lambda W: W.windows(0, 4, 4, 3, wall, mat("flat", "#3a4046", 0.5), (1.6, 2), 1.2, 0.25))
    flat_roof(g, s, 16, wall, 0.8)
    rooftop(g, s, 16, 0.8)
    conveyor(g, (16.6, 27, 13), (27, 31, 15))
    conveyor(g, (34, 27, 12), (34, 18, 9.4))
    conveyor(g, (25, 18, 7.6), (34, 18, 9.4))
    heap(g, 24, 15.6, 6.8, 6.2, ore)
    heap(g, 35, 13.4, 5, 4.4, ore)
    heap(g, 9, 12.4, 4.8, 4.0, "#7b7266" if ore == "#26272a" else "#8a7a68")
    stack(g, 42, 42, 28, 1.3)
    hall(g, (33, 40, 40, 46), 6, wall, None, "gable", doors=False)
    a = (3, 16, 9, 30)
    walls(g, a, 0, lambda W: W.windows(0, 3.4, 2, 2.6, mat("plaster", "#d9ceb6"), mat("flat", FRAME, 0.6), (1.3, 1.6)))
    gable(g, a, 6.8, 2.4, mat("tiles", "#7d4330"), mat("plaster", "#d9ceb6"), "y")
    g.model("articulated-dump-truck", 16, 20.6, 90, 1, 0.03)
    g.model("tracked-excavator", 29.4, 21, 210, 1, 0.03)
    parking(g, 40.5, 14, 46, 30, 0.7, "y")
    for x, y in ((2, 34), (2.4, 41), (5, 46), (24, 46.4), (46, 34), (46.6, 9.4), (1.4, 8.8)):
        tree(g, x, y, r.uniform(6, 9), "birch")
    yard_edge(g, 4, 4)


@item("site", 4, 4)
def coal(g, k):
    mine(g, "#26272a", mat("brick", "#8f4a36"))


@item("site", 4, 4)
def iron(g, k):
    mine(g, "#8a4a30", mat("brick", "#a87a58"))


@item("site", 5, 4)
def steel(g, k):
    """Huta: wielki piec, nagrzewnice, hala walcowni i kominy."""
    lot(g, 5, 4, "gravel")
    driveway(g, 5)
    wall = mat("brick", "#7f4535")
    hall(g, (3, 25, 40, 45), 12, wall, mat("seam", "#6d7478", 0.6))
    hall(g, (3, 15, 22, 23), 8, wall, None, "gable")
    dark, rust = mat("seam", "#4a4440", 0.7), mat("seam", "#7a4a36", 0.7)
    x, y = 48, 34
    g.cyl(x, y, 0, 7, 5, mat("concrete", "#8f8b83", 5.0, 3.0), 4.6, 28)
    g.cyl(x, y, 7, 19, 4.4, rust, 3.2, 28)
    g.cyl(x, y, 19, 26, 3.2, rust, 1.8, 28)
    g.cyl(x, y, 26, 29, 1.8, dark, 1.8, 20)
    for z in (9, 14, 19, 24):
        for a in range(16):
            p, q = 2 * math.pi * a / 16, 2 * math.pi * (a + 1) / 16
            g.beam((x + 5.4 * math.cos(p), y + 5.4 * math.sin(p), z), (x + 5.4 * math.cos(q), y + 5.4 * math.sin(q), z), 0.4, dark)
    for sx in (-1, 1):
        for sy in (-1, 1):
            g.beam((x + sx * 4.4, y + sy * 4.4, 0), (x + sx * 4, y + sy * 4, 30), 0.5, dark)
    g.box(x - 4.2, y - 4.2, 29.6, x + 4.2, y + 4.2, 30, dark)
    conveyor(g, (30, 15, 1), (46, 31, 29), 2.0, "#5d5a56")
    for i in range(3):
        g.cyl(56, 28 + i * 5.4, 0, 20, 2.1, mat("seam", "#8a8f90", 0.8), n=24)
        g.cyl(56, 28 + i * 5.4, 20, 22, 2.1, dark, 0.4, 24)
    g.beam((56, 28, 21.5), (56, 39, 21.5), 1.0, rust)
    g.beam((56, 33, 21.5), (50, 34, 25), 1.0, rust)
    for sx in (8, 16, 24):
        stack(g, sx, 46.4, 34, 1.4)
    heap(g, 28, 15, 6, 5, "#26272a")
    heap(g, 40.6, 13.8, 5.6, 5, "#8a4a30")
    heap(g, 53, 13, 5, 4, "#a59d8e")
    g.model("yard-crane", 50, 21, 0)
    tank(g, 5.4, 11, 3, 7)
    for i in range(4):
        g.box(11 + i * 1.6, 8, 0, 12 + i * 1.6, 13.6, 0.9, mat("flat", "#7c8488", 0.35, 0.8))
    g.model("articulated-dump-truck", 35, 20, 60, 1, 0.03)
    yard_edge(g, 5, 4)


@item("site", 3, 3)
def tools(g, k):
    """Fabryka narzędzi."""
    lot(g, 3, 3, "concrete")
    driveway(g, 3)
    wall = mat("brick", "#8a4636")
    hall(g, (2.5, 14, 24, 33), 8, wall)
    b = (24, 14, 34, 33)
    walls(g, b, 0, lambda W: W.windows(0, 3.8, 4, 2.7, wall, mat("flat", "#2f3539", 0.5), (1.9, 2.5), 0.8, 0.3, 3, 3, mat("stone", "#cbbfa8")))
    flat_roof(g, b, 15.2, wall, 1.0)
    rooftop(g, b, 15.2, 1)
    g.model("rooftop-water-tower", 29, 27, 0, 1, 15.2)
    stack(g, 21, 11, 26, 1.1)
    parking(g, 2, 8.2, 18, 13.2, 0.6)
    for x, y in ((28, 8.6), (31, 8.6), (28, 11.6), (31, 11.6)):
        g.model("timber-crate", x, y, 0, 1.3)
    yard_edge(g, 3, 3)


@item("site", 2, 2)
def store(g, k):
    """Dom handlowy; markizy, szyldy i flagi w kolorze KEY z firms.py."""
    lot(g, 2, 2, "pave")
    b = (1.4, 2.6, 22.6, 22)
    wall, gold = mat("stone", "#ddd0b6"), mat("flat", "#a07c3a", 0.35, 0.6)
    walls(g, b, 0, lambda W: W.shop(0, 5.4, ["#e000e0"], bay=4.4, awning=1, wall=wall))
    gl = mat("glass", "#35505f", 2)

    def side(W):
        W.windows(5.4, 4.0, 3, 4.4, wall, gold, (3.2, 3.0), 0.5, 0.35, 4, 2, wall)
        n = max(1, round(W.w / 4.4))
        for i in range(n + 1):
            u = i * (W.w - 0.7) / n
            W.slab(u, 5.4, u + 0.7, 18, 0.35, wall)
        W.slab(W.w * 0.22, 15.6, W.w * 0.78, 17.3, 0.5, mat("flat", "#e000e0", 0.5))
        W.slab(W.w * 0.27, 16.0, W.w * 0.73, 16.9, 0.56, mat("flat", "#f6eedd", 0.4))
    walls(g, b, 5.4, side)
    cornice(g, b, 17.8, wall, 0.6, 0.9)
    flat_roof(g, b, 18, wall, 1.0)
    g.box(8, 9, 18, 16, 16, 18.6, wall)
    hip(g, (8.4, 9.4, 15.6, 15.6), 18.8, 2.4, gl, 0)
    rooftop(g, (1.4, 16, 22.6, 22), 18, 1.5)
    for x in (3, 21):
        g.beam((x, 3.2, 18.8), (x, 3.2, 24), 0.12, gold)
        g.quad([(x, 3.2, 22.4), (x + 2, 3.2, 22.4), (x + 2, 3.2, 23.8), (x, 3.2, 23.8)], mat("flat", "#e000e0", 0.7))
    for x in (2, 9, 15, 22):
        tree(g, x, 1.1, 4.6, "linden")


@item("site", 2, 2)
def depot(g, k):
    """Baza transportowa."""
    lot(g, 2, 2, "asphalt")
    wall = mat("plaster", "#d9d2c2")
    b = (2, 13, 22, 22.4)
    dark = mat("seam", "#3f6f78", 0.4)

    def side(W):
        W.quad(0, 0, W.w, 6, wall)
        W.slab(0, 5.0, W.w, 5.8, 0.08, dark)
        if W.side == "S":
            for i in range(4):
                W.slab(0.7 + i * 4.8, 0, 4.7 + i * 4.8, 4.4, 0.07, dark if i != 1 else mat("flat", "#22272a", 0.9))
    walls(g, b, 0, side)
    flat_roof(g, b, 6, wall, 0.6)
    rooftop(g, b, 6, 0.8)
    for i, m in enumerate(("delivery-truck", "flatbed-delivery-lorry", "delivery-truck", "boxy-delivery-van")):
        g.model(m, 3.6 + i * 4.4, 6.6, 0 if i % 2 else 180, 1, 0.03)
    tank(g, 21.4, 4, 1.4, 3.4, "#c23a2b")
    yard_edge(g, 2, 2)


@item("site", 4, 2)
def station(g, k):
    """Stacja towarowa: budynek z lewej, z prawej plac, na którym ciężarówki cofają pod długi peron."""
    lot(g, 4, 2, "pave")
    wall, trim, fr = mat("brick", "#a3563d"), mat("stone", "#ddd1b8"), mat("flat", FRAME, 0.6)
    g.rect(17.5, 0.2, 47.8, 19, 0.03, mat("asphalt", "#5d5e60"))
    b = (2, 6, 15, 14.5)
    walls(g, b, 0, lambda W: W.windows(0, 4.4, 2, 3, wall, fr, (1.5, 2.7), 0.8, 0.3, 2, 2, trim, True))
    hip(g, b, 8.8, 4, mat("tiles", "#50565b"), 0.7)
    t = (6.4, 4.6, 11.2, 9)
    walls(g, t, 0, lambda W: W.windows(0, 4.4, 3, 4.8, wall, fr, (1.6, 2.7), 0.8, 0.3, 2, 2, trim, True))
    hip(g, t, 13.4, 3.6, mat("tiles", "#50565b"), 0.4)
    g.box(8.1, 4.5, 10.4, 9.5, 4.62, 11.8, mat("flat", "#f6f2e6", 0.4))
    g.box(1, 19.2, 0, 47, 25.4, 1.0, mat("concrete", "#bdb8ac", 3.0, 3.0))  # peron od strony torów
    white, yellow = mat("flat", "#eceae2", 0.8), mat("flat", "#d9b23a", 0.8)
    g.rect(1, 24.9, 47, 25.15, 1.02, yellow)
    post, roof = mat("flat", "#3f5a50", 0.5), mat("seam", "#6f7f78", 0.5)
    for x in range(3, 18, 5):
        g.beam((x, 21.6, 1), (x, 21.6, 4.6), 0.22, post)
    g.quad([(1.5, 19.8, 4.9), (18, 19.8, 4.9), (18, 21.6, 4.5), (1.5, 21.6, 4.5)], roof)
    g.quad([(18, 23.4, 4.9), (1.5, 23.4, 4.9), (1.5, 21.6, 4.5), (18, 21.6, 4.5)], roof)
    for x in (21, 25, 29.3, 33.2, 36.8, 40.3):  # stanowiska przy rampie
        g.rect(x - 0.08, 8.5, x + 0.08, 19, 0.05, white)
    for x, y in ((20.3, 22), (30, 22.4), (45.2, 22.2)):
        g.model(g.r.choice(["timber-crate", "freight-crate-and-sack", "material-pallet"]), x, y, g.r.uniform(0, 60), 1, 1.0)
    for x, y in ((2, 2), (6, 1.8), (13, 2), (16.6, 8)):
        tree(g, x, y, 5)


PAINTS = ["#a63a2c", "#2f5f8f", "#d0872f", "#3f7a5a", "#7d8488", "#c9c4b6", "#5b3f6f"]


@item("site", 5, 4)
def port(g, k):
    """Terminal portowy: nabrzeże, place i magazyn z rampami; suwnice rysuje gra. Strona wody to -Y i +X."""
    lot(g, 5, 4, "concrete")
    r = g.r
    quay, tar = mat("concrete", "#8f8b82", 3.0, 2.0), mat("asphalt", "#66676a")
    g.box(-0.05, -0.05, -3, 60.05, 1.6, 0.35, quay)
    for x in range(3, 60, 5):
        g.cyl(x, 0.8, 0.35, 0.9, 0.28, mat("flat", "#2c2f31", 0.6), n=10)
    rail = mat("flat", "#4a4e50", 0.4, 0.7)
    white, yellow = mat("flat", "#eceae2", 0.8), mat("flat", "#d9b23a", 0.8)
    # pas pod suwnicami, objazd i plac manewrowy
    g.rect(0.3, 5.6, 59.7, 12, 0.03, tar)
    g.rect(0.3, 12, 4.6, 15, 0.03, tar)
    g.rect(0.3, 15, 59.7, 19.6, 0.03, tar)
    g.rect(30, 19.6, 59.7, 37, 0.03, tar)
    for y in (3.2, 14.4):
        g.rect(0, y, 60, y + 0.25, 0.06, rail)
    for x in range(5, 58, 6):
        g.rect(x, 8.7, x + 3, 8.9, 0.05, yellow)
    for bx in (4, 16.6):  # kontenery na placu
        for i in range(4):
            y = 21 + i * 2.7
            for z in range(r.choice([1, 2, 3, 3])):
                g.box(bx, y, z * 2.6, bx + 6, y + 2.45, z * 2.6 + 2.55, mat("seam", r.choice(PAINTS), 0.3))
            for z in range(1 if bx > 10 else r.choice([1, 2, 2, 3])):
                g.box(bx + 6.15, y, z * 2.6, bx + 12.15, y + 2.45, z * 2.6 + 2.55, mat("seam", r.choice(PAINTS), 0.3))
    if g.turn:  # z tej strony pierwszy hangar stoi za biurowcem, więc jest częścią obrazka
        dock(g, 34, 41)
    g.box(31, 37, 0, 57, 41, 1.1, mat("concrete", "#b5b1a6", 3.0, 3.0))  # rampa
    for x in range(6):  # stanowiska
        g.rect(31.62 + x * 4.6, 25, 31.78 + x * 4.6, 37, 0.05, white)
    o = (4, 38, 18, 46.6)
    walls(g, o, 0, lambda W: W.ribbon(0, 3.4, 3, mat("plaster", "#e4e0d6"), mat("flat", "#3a4046", 0.5), mat("glass", "#26343f", 1)))
    flat_roof(g, o, 10.2, mat("plaster", "#e4e0d6"), 0.7)
    rooftop(g, o, 10.2, 1)
    parking(g, 19, 38, 29, 44, 0.7)


KEY = "#e000e0"  # gra maluje to na kolor firmy, która zajmuje hangar


def dock(g, x, y, w=4.5, d=6.6):
    """Hangar z jedną bramą: przód w `y`, przed nim rampa (`y` - 4) i stanowisko ciężarówki."""
    paint, shell, fr = mat("seam", KEY, 0.45), mat("seam", "#b9c3c7", 0.5), mat("flat", "#3a4046", 0.5)
    dark, door, white, rubber = mat("flat", "#1b2023", 0.9), mat("seam", "#d5dadc", 0.35), mat("flat", "#f6f3ea", 0.6), mat("flat", "#23272a", 0.8)
    b = (x - w / 2 + 0.04, y, x + w / 2 - 0.04, y + d)
    walls(g, b, 0, lambda W: W.quad(0, 0, W.w, 5.6, shell))
    # dach łukowy z doświetleniem
    n = 8
    arc = [(x - math.cos(math.pi * i / n) * (w / 2 + 0.06), 5.5 + math.sin(math.pi * i / n) * 2.1) for i in range(n + 1)]
    for i in range(n):
        (x0, z0), (x1, z1) = arc[i], arc[i + 1]
        m = mat("glass", "#8fb2c0", 1) if i == 5 else paint
        g.quad([(x0, y - 0.45, z0), (x1, y - 0.45, z1), (x1, b[3] + 0.2, z1), (x0, b[3] + 0.2, z0)], m)
        g.beam((x0, y - 0.45, z0), (x1, y - 0.45, z1), 0.26, white)
    for yy in (y - 0.02, b[3]):
        g.quad([(x0, yy, z0) for x0, z0 in arc], paint)
    g.box(b[0], y - 0.12, 4.7, b[2], y, 5.6, paint)
    g.box(x - 1.35, y - 0.2, 4.86, x + 1.35, y - 0.12, 5.44, white)
    # brama z daszkiem
    g.box(x - 1.65, y - 0.14, 1.1, x + 1.65, y, 4.6, fr)
    g.box(x - 1.45, y - 0.2, 1.1, x + 1.45, y - 0.1, 4.4, dark)
    g.box(x - 1.45, y - 0.26, 3.8, x + 1.45, y - 0.18, 4.4, door)
    # odboje i pas w kolorze firmy na stanowisku
    for s in (-1.1, 0.8):
        g.box(x + s, y - 4.15, 0.5, x + s + 0.3, y - 4, 1.05, rubber)
    g.box(x - w / 2 + 0.1, y - 4.03, 0.62, x + w / 2 - 0.1, y - 3.98, 1.0, paint)
    flat = mat("flat", KEY, 0.8)
    for s in (-2.05, 1.65):
        g.rect(x + s, y - 13, x + s + 0.4, y - 4.2, 0.055, flat)


@item("prop")
def dockbay(g, k):
    """Hangar portu i lotniska; środek bramy w x = 6, przód w y = 4."""
    dock(g, 6, 4)


@item("prop")
def gatebay(g, k):
    """Bramka stanowiska na stacji: środek w x = 6, krawędź peronu w y = 4."""
    paint, white, post = mat("flat", KEY, 0.5), mat("flat", "#f6f3ea", 0.6), mat("flat", "#4a5358", 0.5)
    for s in (-1.62, 1.62):
        g.beam((6 + s, 4.5, 1), (6 + s, 4.5, 5.2), 0.2, post)
        g.beam((6 + s, 4.5, 4.5), (6 + s, 3.4, 5.1), 0.12, post)
    g.box(4.2, 4.38, 4.7, 7.8, 4.62, 5.8, paint)
    g.box(4.85, 4.3, 4.95, 7.15, 4.38, 5.55, white)
    g.quad([(4.2, 3.0, 4.95), (7.8, 3.0, 4.95), (7.8, 4.4, 5.3), (4.2, 4.4, 5.3)], paint)
    g.box(4.3, 3.96, 0.62, 7.7, 4.0, 0.95, paint)
    for s in (-1.62, 1.42):
        g.rect(6 + s, -6, 6 + s + 0.34, 3.8, 0.055, paint)


def crane_parts(g, part):
    """Suwnica nabrzeżowa ze środkiem w x = 6; y liczone jak w porcie. Trzy obrazki, bo tiry jeżdżą między nogami, a statek stoi pod wysięgnikiem."""
    m, red, cx = mat("flat", "#e0dcd0", 0.5), mat("flat", "#c8452f", 0.5), 6
    if part == "top":
        for sx in (-4, 4):
            g.beam((cx + sx * 0.5, -20, 26.6), (cx + sx * 0.5, 24, 26.6), 0.8, red)
            g.beam((cx + sx * 0.5, -18, 27), (cx, 3.3, 36), 0.25, m)
            g.beam((cx + sx * 0.5, 22, 27), (cx, 3.3, 36), 0.25, m)
            g.beam((cx + sx, 3.3, 25), (cx, 3.3, 36), 0.6, m)
            g.beam((cx + sx, 14.5, 25), (cx + sx, 14.5, 27), 0.8, m)
        for y in (3.3, 14.5):
            g.beam((cx - 4, y, 25), (cx + 4, y, 25), 0.7, m)
        for y in range(-20, 25, 4):
            g.beam((cx - 2, y, 26.6), (cx + 2, y, 26.6), 0.3, red)
        g.box(cx - 2.2, 16, 27, cx + 2.2, 21, 30, mat("seam", "#dfe1e0", 0.5))
        return
    y = 3.3 if part == "front" else 14.5
    for sx in (-4, 4):
        g.beam((cx + sx, y, 0.6), (cx + sx, y, 25), 0.8, m)
        g.box(cx + sx - 0.9, y - 0.5, 0, cx + sx + 0.9, y + 0.5, 0.8, red)
        if part == "back":
            g.beam((cx + sx, 3.3, 14.6), (cx + sx, 14.5, 14.6), 0.6, m)
            g.beam((cx + sx, 3.3, 14.6), (cx + sx, 14.5, 25), 0.4, m)
    g.beam((cx - 4, y, 14), (cx + 4, y, 14), 0.6, m)


@item("prop")
def craneb(g, k):
    crane_parts(g, "back")


@item("prop")
def cranef(g, k):
    crane_parts(g, "front")


@item("prop")
def cranet(g, k):
    crane_parts(g, "top")


@item("site", 12, 7)
def airport(g, k):
    """Lotnisko: pas przy froncie, za nim droga kołowania, płyta postojowa i budynki. Wjazd z tyłu po stronie +X."""
    W, D = 12 * T, 7 * T
    lot(g, 12, 7)
    r = g.r
    tar, slab = mat("asphalt", "#4c4d50"), mat("concrete", "#a9a69d", 5.0, 5.0)
    white, yellow = mat("flat", "#eceae2", 0.8), mat("flat", "#d9b23a", 0.8)
    edge = mat("asphalt", "#66675f")
    # pas startowy
    g.rect(1, 3.4, W - 1, 22.6, 0.02, edge)
    g.rect(1, 4.6, W - 1, 21.4, 0.03, tar)
    for x in range(22, 122, 9):
        g.rect(x, 12.75, x + 5, 13.25, 0.05, white)
    for x0 in (3, W - 13):
        for i in range(8):
            y = 5.6 + i * 1.95
            g.rect(x0, y, x0 + 10, y + 1.05, 0.05, white)
    for x in (30, W - 38):
        for y in (8.2, 16.4):
            g.rect(x, y, x + 8, y + 1.4, 0.05, white)
    for y in (5.0, 20.8):
        g.rect(1.5, y, W - 1.5, y + 0.2, 0.05, white)
    lamp = mat("flat", "#fff2c0", 0.3)
    for x in range(4, 144, 10):
        for y in (3.9, 22.1):
            g.box(x, y - 0.15, 0, x + 0.3, y + 0.15, 0.45, lamp)
    # droga kołowania z dwoma zjazdami i płyta
    g.rect(6, 35, W - 6, 45, 0.03, tar)
    for x in (6, W - 16):
        g.rect(x, 21, x + 10, 36, 0.035, tar)
        g.rect(x + 4.8, 21.6, x + 5.2, 40, 0.06, yellow)
    g.rect(11, 39.8, W - 11, 40.2, 0.06, yellow)
    g.rect(18, 45, 126, 62, 0.03, slab)
    for x in (34, 66):
        g.rect(x, 40, x + 0.35, 58, 0.06, yellow)
        g.rect(x - 3, 58, x + 3.35, 58.35, 0.06, yellow)
    # od lewej: hangar, magazyn towarowy, terminal z wieżą
    g.rect(1.5, 62, W - 0.06, D - 0.06, 0.025, mat("asphalt", "#5d5e60"))
    g.model("vehicle-depot-hangar", 12, 71.5, 0, 1.12, 0.02)
    # magazyn cargo: z lewej bramy dla wózków widłowych, z prawej rampa z hangarami, które rysuje gra
    shell = mat("seam", "#9fb0b8", 0.6)
    hall(g, (22, 64, 44, 80), 7.4, shell, None, "gable", doors=False)
    dark = mat("flat", "#3a4046", 0.5)
    for x in (26, 33, 40):
        g.box(x - 2, 63.86, 0, x + 2, 64, 4.4, dark)
        g.box(x - 1.8, 63.82, 0, x + 1.8, 64, 4.2, mat("flat", "#20262a", 0.9))
    g.box(44, 69.5, 0, 63, 73.6, 1.1, mat("concrete", "#b5b1a6", 3.0, 3.0))
    for x in range(5):
        g.rect(44.17 + x * 4.5, 56, 44.33 + x * 4.5, 69.4, 0.05, white)
    glass, frame, wall = mat("glass", "#22303a", 1), mat("flat", "#d9dcdc", 0.4), mat("plaster", "#ece8de")
    t = (80, 64, 120, 76)
    walls(g, t, 0, lambda q: q.ribbon(0, 4.2, 2, wall, frame, glass))
    flat_roof(g, t, 8.4, wall, 0.8)
    rooftop(g, t, 8.4, 1)
    sign = mat("flat", "#2f5f8f", 0.5)
    g.box(92, 63.4, 8.6, 108, 63.9, 11.4, sign)
    g.box(94, 63.25, 9.5, 106, 63.4, 10.5, white)
    for x in (88, 112):  # rękawy
        g.box(x, 57.5, 2.6, x + 2.6, 64, 5.4, mat("seam", "#dfe1e0", 0.6))
        for y in (58.2, 61.5):
            g.beam((x + 1.3, y, 0), (x + 1.3, y, 2.6), 0.5, frame)
    g.model("control-tower", 128, 71, 0, 0.62, 0.02)
    # samoloty na postoju, wózki i kontenery
    g.model("business-jet", 98, 52.5, 180, 0.92, 0.05)
    g.model("single-engine-light-aircraft", 113, 52, 200, 1.0, 0.05)
    g.model("single-engine-light-aircraft", 14, 53, 165, 1.0, 0.05)
    for i in range(3):
        g.model("container-dolly", 14.5, 56 - i * 0.1 + i * 2.6, 0, 1, 0.03)
    for i in range(4):  # paczki czekające na lot
        x, y = 28.4 + i * 1.8, 61.4
        g.box(x, y, 0.05, x + 1.4, y + 1.4, 0.2, mat("wood", "#a8855a"))
        g.box(x + 0.08, y + 0.08, 0.2, x + 1.32, y + 1.32, 1.3, mat("flat", g.r.choice(["#bd9460", "#a63a2c", "#2f5f8f", "#d0872f"]), 0.8))
    for x, y in ((3, 28), (24, 29), (66, 28.5), (110, 29), (134, 58), (3, 50)):
        tree(g, x, y, 4)
    mast = mat("flat", "#d9dcdd", 0.4, 0.5)
    g.cyl(60, 29, 0, 6, 0.12, mast, 0.08, 8)
    g.beam((60, 29, 5.8), (62.6, 28.6, 5.3), 0.7, mat("flat", "#d9622b", 0.7))


# --- pola, sady i lasy ------------------------------------------------------------------------
def rows(g, soil, colors, step, w, h, gap=0.0, jitter=0.12, size=T):
    """Łan z kępek ustawionych w rzędy."""
    r = g.r
    e = 0.05
    g.rect(-e, -e, size + e, size + e, 0.0, mat("soil", soil))
    ms = [mat("flat", c, 0.95) for c in colors]
    y = step / 2
    while y < size:
        x = 0.0
        while x < size - 0.05:
            if r.random() > gap:
                a, hh = r.uniform(-0.5, 0.5), h * r.uniform(0.75, 1.15)
                cx, cy = x + r.uniform(0, 0.25), y + r.uniform(-jitter, jitter)
                m = r.choice(ms)
                for t in (a, a + 1.57):
                    dx, dy = math.cos(t) * w / 2, math.sin(t) * w / 2
                    g.quad([(cx - dx * 0.6, cy - dy * 0.6, 0), (cx + dx * 0.6, cy + dy * 0.6, 0), (cx + dx * 1.2, cy + dy * 1.2, hh), (cx - dx * 1.2, cy - dy * 1.2, hh)], m)
            x += w * 0.8
        y += step


def ridges(g, soil, size, step=0.75, h=0.24):
    """Redliny wzdłuż X."""
    m = mat("soil", soil)
    e = 0.05
    n = round(size / step)
    for i in range(n):
        y0, y1 = i * step - (e if i == 0 else 0), (i + 1) * step + (e if i == n - 1 else 0)
        c = (y0 + y1) / 2
        g.quad([(-e, y0, 0), (size + e, y0, 0), (size + e, c, h), (-e, c, h)], m, [(0, y0), (size, y0), (size, c), (0, c)])
        g.quad([(-e, c, h), (size + e, c, h), (size + e, y1, 0), (-e, y1, 0)], m, [(0, c), (size, c), (size, y1), (0, y1)])


def blob(g, x, y, z, r, m, k=0.8):
    """Mała kula z kilku ścian: kapusta albo krzak ziemniaka."""
    a0 = g.r.uniform(0, 1)
    n = 6
    ring = lambda q, zz: [(x + math.cos(a0 + 2 * math.pi * i / n) * q, y + math.sin(a0 + 2 * math.pi * i / n) * q, zz) for i in range(n)]
    a, b = ring(r, z + r * k * 0.5), ring(r * 0.6, z + r * k * 1.25)
    lo = ring(r * 0.7, z)
    for i in range(n):
        j = (i + 1) % n
        g.quad([lo[i], lo[j], a[j], a[i]], m)
        g.quad([a[i], a[j], b[j], b[i]], m)
    g.quad(b, m)


def crop(g, kind, size):
    """Jedna uprawa na kwadracie o danym boku; te same reguły dla całego pola mapy i dla małych kawałków."""
    r = g.r
    if kind == "wheat":
        rows(g, "#a08146", ["#c9a550", "#d6b55e", "#b8923f", "#dcc070"], 0.42, 0.42, 0.8, size=size)
    elif kind == "rye":  # wyższe i jaśniejsze od pszenicy, z zielonkawym odcieniem
        rows(g, "#8f8250", ["#b7b27a", "#c5bd88", "#a3a468", "#cfc79a"], 0.5, 0.36, 1.25, size=size)
    elif kind == "stubble":
        rows(g, "#a98f5a", ["#d3bb78", "#c4a866", "#dcc98d"], 0.375, 0.16, 0.16, 0.25, 0.05, size=size)
    elif kind == "sprout":
        rows(g, "#664c33", ["#6fa044", "#7fb04f", "#5f8f3a"], 0.5, 0.26, 0.22, 0.12, 0.04, size=size)
    elif kind == "soil":
        ridges(g, "#6b5036", size)
    elif kind == "potato":
        ridges(g, "#664b32", size)
        ms = [mat("flat", c, 0.95) for c in ("#3f6f2c", "#4d8035", "#355f26")]
        flower = mat("flat", "#efe9f2", 0.9)
        for i in range(round(size / 0.75)):
            x = 0.2
            while x < size - 0.1:
                blob(g, x + r.uniform(-0.06, 0.06), (i + 0.5) * 0.75 + r.uniform(-0.05, 0.05), 0.18, r.uniform(0.24, 0.32), r.choice(ms), 1.1)
                if r.random() < 0.3:
                    g.box(x, (i + 0.5) * 0.75, 0.55, x + 0.1, (i + 0.5) * 0.75 + 0.1, 0.62, flower)
                x += 0.5
    elif kind == "veg":  # na przemian kapusta, marchew i sałata
        g.rect(-0.05, -0.05, size + 0.05, size + 0.05, 0, mat("soil", "#6b4f34"))
        beds = [("#8fbf6a", "#7fae5c", 0.27, 0.6), ("#4f8a36", "#5f9a40", 0.16, 0.375), ("#7d4a6a", "#8c5878", 0.24, 0.6), ("#a5c94f", "#96bb45", 0.22, 0.5)]
        for i in range(round(size / 0.75)):
            a, b, q, step = beds[(i // 2) % 4]
            x = step / 2
            while x < size:
                blob(g, x, (i + 0.5) * 0.75 + r.uniform(-0.04, 0.04), 0, q * r.uniform(0.85, 1.1), mat("flat", r.choice([a, b]), 0.9), 0.9 if q > 0.2 else 1.8)
                x += step


CROPS = ("wheat", "rye", "potato", "veg", "sprout", "soil", "stubble")
for _name in CROPS:  # całe pole mapy i kawałek 3 x 3 m, którym gra pokazuje postęp żniw
    ITEMS[f"crop_{_name}"] = (1, 1, "ground", lambda g, k, c=_name: crop(g, c, T), 0, 2)
    ITEMS[f"bit_{_name}"] = (0.25, 0.25, "ground", lambda g, k, c=_name: crop(g, c, T / 4), 0, 2)


@item("ground", n=2, turns=1)
def pasture(g, k):
    """Pastwisko: jaśniejsza trawa z wydeptanymi miejscami."""
    r = g.r
    e = 0.05
    g.rect(-e, -e, T + e, T + e, 0, mat("grass", "#5c7a34"))
    for i in range(5):
        x, y, q = r.uniform(2, 10), r.uniform(2, 10), r.uniform(0.6, 1.5)
        g.quad([(x + math.cos(a * 0.7) * q * r.uniform(0.8, 1.2), y + math.sin(a * 0.7) * q * 0.7, 0.012 + i * 0.004) for a in range(9)], mat("soil", "#7f7248"))
    ms = [mat("flat", c, 0.95) for c in ("#6f9040", "#7d9c48", "#587a30")]
    for _ in range(70):
        x, y = r.uniform(0.2, T - 0.2), r.uniform(0.2, T - 0.2)
        g.quad([(x - 0.12, y, 0), (x + 0.12, y, 0), (x + 0.2, y + 0.05, 0.3), (x - 0.18, y - 0.03, 0.3)], r.choice(ms))


@item("prop", turns=2)
def paddock(g, k):
    """Odcinek płotu wzdłuż tylnej krawędzi pola."""
    from kit import fence
    fence(g, 0, T - 0.1, T, T - 0.1, 1.15, "#a88f6c", 1.5)


@item("prop", turns=2)
def trough(g, k):
    """Paśnik z sianem i koryto z wodą."""
    wood = mat("wood", "#7c5c3c")
    g.box(3, 5.4, 0, 7, 6.6, 0.55, wood, mat("soil", "#cfae5a"))
    for x in (3.1, 4.4, 5.7, 6.9):
        g.beam((x, 5.4, 0.5), (x, 5.9, 1.5), 0.1, wood)
        g.beam((x, 6.6, 0.5), (x, 6.1, 1.5), 0.1, wood)
    g.box(8.4, 5.2, 0, 10.6, 6.2, 0.7, mat("flat", "#9aa3a8", 0.4, 0.5), mat("water", "#4f93ad"))


@item("field", n=2, turns=2)
def wheat(g, k):
    rows(g, "#a08146", ["#c9a550", "#d6b55e", "#b8923f", "#dcc070"], 0.42, 0.42, 0.8)


@item("field", n=1, turns=2)
def corn(g, k):
    rows(g, "#6f5638", ["#4f7a2c", "#5f8a35", "#426a26", "#7a9440"], 0.8, 0.6, 1.7)


@item("field", n=1, turns=2)
def cabbage(g, k):
    rows(g, "#6b4f34", ["#5f8f45", "#74a354", "#4f7f3c"], 1.0, 0.55, 0.35, 0.05, 0.05)


@item("field", n=1, turns=2)
def plowed(g, k):
    e = 0.05
    m = mat("soil", "#6b5036")
    n = 16
    for i in range(n):
        y0, y1 = -e + (T + 2 * e) * i / n, -e + (T + 2 * e) * (i + 1) / n
        c = (y0 + y1) / 2
        g.quad([(-e, y0, 0), (T + e, y0, 0), (T + e, c, 0.28), (-e, c, 0.28)], m, [(0, y0), (T, y0), (T, c), (0, c)])
        g.quad([(-e, c, 0.28), (T + e, c, 0.28), (T + e, y1, 0), (-e, y1, 0)], m, [(0, c), (T, c), (T, y1), (0, y1)])


@item("field", n=1, turns=1)
def hay(g, k):
    e = 0.05
    g.rect(-e, -e, T + e, T + e, 0, mat("soil", "#a88f4c"))
    hayc = mat("soil", "#cfae5a")
    for x, y in ((2.6, 3), (8.8, 4.6), (4.6, 9.2)):
        n, rr = 16, 0.8
        c = [(math.cos(2 * math.pi * i / n) * rr, rr + math.sin(2 * math.pi * i / n) * rr) for i in range(n)]
        for i in range(n):
            a, b = c[i], c[(i + 1) % n]
            g.quad([(x, y + a[0], a[1]), (x + 1.4, y + a[0], a[1]), (x + 1.4, y + b[0], b[1]), (x, y + b[0], b[1])], hayc)
        g.quad([(x + 1.4, y + a, z) for a, z in c], mat("soil", "#e0c67c"))


@item("field", n=1, turns=1)
def orchard(g, k):
    lot(g, 1, 1)
    for x in (2, 6, 10):
        for y in (2, 6, 10):
            tree(g, x, y, g.r.uniform(3.8, 4.6), "maple")


def _wood(g, kinds, hs, n):
    r = g.r
    pts = []
    for _ in range(400):
        x, y = r.uniform(0.6, 11.4), r.uniform(0.6, 11.4)
        if all(math.hypot(x - a, y - b) > 2.5 for a, b in pts):
            pts.append((x, y))
        if len(pts) >= n:
            break
    for x, y in pts:
        tree(g, x, y, r.uniform(*hs), r.choice(kinds))
    for _ in range(4):
        bush(g, r.uniform(0.5, 11.5), r.uniform(0.5, 11.5), r.uniform(0.7, 1.4))


@item("forest", n=4, turns=1)
def leafy(g, k):
    _wood(g, ["oak", "maple", "linden", "oak", "birch"] + (["autumn"] if k == 3 else []), (8, 13), 9 + k % 2)


@item("forest", n=4, turns=1)
def conifer(g, k):
    _wood(g, ["spruce", "spruce", "spruce", "pine"], (10, 16), 10 + k % 2)


@item("forest", n=3, turns=1)
def mixed(g, k):
    _wood(g, ["spruce", "oak", "birch", "pine", "maple"], (8, 14), 9)


@item("forest", n=3, turns=1)
def copse(g, k):
    """Luźne drzewa na skraju lasu."""
    _wood(g, ["oak", "birch", "maple", "spruce"], (6, 11), 3 + k)


@item("forest", n=2, turns=1)
def rocks(g, k):
    r = g.r
    m = mat("soil", "#8b8680")
    for _ in range(5 + 3 * k):
        x, y, s = r.uniform(2, 10), r.uniform(2, 10), r.uniform(0.6, 1.9)
        n = 9
        rings = []
        for q, z in ((1, 0), (0.95, 0.5), (0.55, 0.95)):
            rings.append([(x + math.cos(2 * math.pi * i / n) * s * q * r.uniform(0.75, 1.15), y + math.sin(2 * math.pi * i / n) * s * q * r.uniform(0.75, 1.15), s * z * r.uniform(0.8, 1.1)) for i in range(n)])
        for a, b in zip(rings, rings[1:]):
            for i in range(n):
                j = (i + 1) % n
                g.quad([a[i], a[j], b[j], b[i]], m)
        g.quad(rings[-1], m)
    for _ in range(4):
        bush(g, r.uniform(1, 11), r.uniform(1, 11), 1)


@item("prop", n=6, turns=1)
def single(g, k):
    """Pojedyncze drzewa uliczne i polne; środek pola."""
    tree(g, 6, 6, [5.2, 5.8, 9.5, 11, 8, 12][k], ["linden", "maple", "oak", "birch", "autumn", "spruce"][k])


@item("prop", turns=2)
def lamp(g, k):
    m = mat("flat", "#33383b", 0.45)
    g.beam((6, 6, 0), (6, 6, 5.4), 0.16, m)
    g.beam((6, 6, 5.4), (6, 7.6, 5.7), 0.12, m)
    g.box(5.8, 7.2, 5.55, 6.2, 8.1, 5.75, mat("flat", "#e8e2c8", 0.4))
    g.cyl(6, 6, 0, 0.5, 0.2, m, n=10)


# --- drogi, tory, mosty: maska sąsiadów 1=N(-y) 2=E(+x) 4=S(+y) 8=W(-x) w układzie gry ------------
def arms(mask):
    return [d for b, d in ((1, (0, 1)), (2, (1, 0)), (4, (0, -1)), (8, (-1, 0))) if mask & b]


def road(g, mask, city):
    e, C, HALF = 0.05, T / 2, 3.6
    asp, line = mat("asphalt", "#4b4c4f" if city else "#5d5c59"), mat("flat", "#d5d3c8", 0.8)
    A = arms(mask)
    side = mat("pave", "#a9a296") if city else mat("soil", "#9a8c6a")
    kerb = mat("flat", "#c4bfb4", 0.8)
    m = C - HALF
    # tło: chodnik w mieście na całym polu, za miastem tylko wąskie pobocze
    if city:
        g.rect(-e, -e, T + e, T + e, 0.12, side)
        z = 0.13
    else:
        z = 0.02
        sh = 0.8
        pads = [(C - HALF - sh, C - HALF - sh, C + HALF + sh, C + HALF + sh)] + [
            (C - HALF - sh, C, C + HALF + sh, T + e) if d == (0, 1) else (C - HALF - sh, -e, C + HALF + sh, C) if d == (0, -1) else
            (C, C - HALF - sh, T + e, C + HALF + sh) if d == (1, 0) else (-e, C - HALF - sh, C, C + HALF + sh) for d in A]
        for i, p in enumerate(pads):
            g.rect(*p, 0.004 + i * 0.002, side)
    straight = len(A) == 2 and A[0][0] == -A[1][0] and A[0][1] == -A[1][1]
    curve = len(A) == 2 and not straight
    if curve:
        ox, oy = C + (A[0][0] + A[1][0]) * C, C + (A[0][1] + A[1][1]) * C
        a0 = math.atan2(-(A[0][1] + A[1][1]), -(A[0][0] + A[1][0])) - math.pi / 4
        n = 14

        def ring(r0, r1, zz, mt, dash=False):
            for i in range(n):
                if dash and i % 3 == 2:
                    continue
                a, b = a0 + math.pi / 2 * i / n, a0 + math.pi / 2 * (i + 1) / n
                q = [(ox + math.cos(a) * r0, oy + math.sin(a) * r0, zz), (ox + math.cos(a) * r1, oy + math.sin(a) * r1, zz), (ox + math.cos(b) * r1, oy + math.sin(b) * r1, zz), (ox + math.cos(b) * r0, oy + math.sin(b) * r0, zz)]
                g.quad(q, mt, [(p[0], p[1]) for p in q])
        if not city:
            g.v, g.f, g.uv, g.mi = [], [], [], []  # prostokątne pobocze zastępujemy łukiem
            ring(C - HALF - 0.8, C + HALF + 0.8, 0.01, side)
        else:
            ring(C - HALF - 0.2, C + HALF + 0.2, z, kerb)
        ring(C - HALF, C + HALF, z + 0.01, asp)
        ring(C - 0.07, C + 0.07, z + 0.02, line, True)
        if not city:
            ring(C - HALF + 0.25, C - HALF + 0.38, z + 0.02, line)
            ring(C + HALF - 0.38, C + HALF - 0.25, z + 0.02, line)
        return
    core = (C - HALF, C - HALF, C + HALF, C + HALF)
    spans = []
    for dx, dy in A:
        spans.append((C + HALF, C - HALF, T + e, C + HALF) if dx > 0 else (-e, C - HALF, C - HALF, C + HALF) if dx < 0 else
                     (C - HALF, C + HALF, C + HALF, T + e) if dy > 0 else (C - HALF, -e, C + HALF, C - HALF))
    if city:
        for p in [core] + spans:
            g.rect(p[0] - (0.2 if p[0] > 0 else 0), p[1] - (0.2 if p[1] > 0 else 0), p[2] + (0.2 if p[2] < T else 0), p[3] + (0.2 if p[3] < T else 0), z, kerb)
    for p in [core] + spans:
        g.rect(*p, z + 0.01, asp)
    zz = z + 0.02
    if straight:
        n = 4
        for i in range(n):
            a = T * (i + 0.2) / n
            b = T * (i + 0.8) / n
            g.rect(*((a, C - 0.07, b, C + 0.07) if A[0][0] else (C - 0.07, a, C + 0.07, b)), zz, line)
        if not city:
            for s in (C - HALF + 0.25, C + HALF - 0.38):
                g.rect(*((-e, s, T + e, s + 0.13) if A[0][0] else (s, -e, s + 0.13, T + e)), zz, line)
    elif len(A) > 2 and city:  # zebry i linie zatrzymania
        for dx, dy in A:
            for i in range(7):
                s = C - HALF + 0.35 + i * 1.0
                u0, u1 = C + HALF + 0.35, C + HALF + 2.0
                if dx:
                    x0, x1 = (u0, u1) if dx > 0 else (T - u1, T - u0)
                    g.rect(x0, s, x1, s + 0.5, zz, line)
                else:
                    y0, y1 = (u0, u1) if dy > 0 else (T - u1, T - u0)
                    g.rect(s, y0, s + 0.5, y1, zz, line)
    if city and len(A) > 2 or mask in (5, 10) and city:
        dark = mat("flat", "#2f3032", 0.6)
        g.cyl(C + 1.6, C - 1.4, zz - 0.01, zz, 0.42, dark, n=12)


def rail(g, mask):
    e, C = 0.05, T / 2
    bal, wood, iron = mat("soil", "#8a8278"), mat("wood", "#54402f"), mat("flat", "#a9a39a", 0.3, 0.8)
    A = arms(mask)
    OFF, W = 2.3, 0.75
    pairs = [(a, b) for i, a in enumerate(A) for b in A[i + 1:]]
    if len(A) == 1:
        pairs = [(A[0], (-A[0][0], -A[0][1]))]
    if len(A) > 2:
        st = [p for p in pairs if p[0][0] == -p[1][0]]
        pairs = st + [p for p in pairs if p not in st][: 2 if len(A) == 3 else 0]
    for level, (a, b) in enumerate(pairs):
        z = level * 0.004
        if a[0] == -b[0] and a[1] == -b[1]:
            L0, L1 = (-e, T + e) if len(A) > 1 else ((C - 2, T + e) if a[0] + a[1] > 0 else (-e, C + 2))

            def P(u, v, zz):
                return (u, C + v, zz) if a[0] else (C + v, u, zz)

            def strip(u0, u1, v0, v1, z0, z1, mt):
                p, q = P(u0, v0, z0), P(u1, v1, z1)
                g.box(min(p[0], q[0]), min(p[1], q[1]), z0, max(p[0], q[0]), max(p[1], q[1]), z1, mt)
            strip(L0, L1, -OFF - 1.7, OFF + 1.7, 0, 0.12 + z, bal)
            u = 0.3
            while u < T:
                if L0 <= u <= L1:
                    for s in (-OFF, OFF):
                        strip(u - 0.13, u + 0.13, s - 1.3, s + 1.3, 0.1, 0.2 + z, wood)
                u += 0.6
            for s in (-OFF, OFF):
                for r in (-W, W):
                    strip(L0, L1, s + r - 0.06, s + r + 0.06, 0.2, 0.34, iron)
        else:
            ox, oy = C + (a[0] + b[0]) * C, C + (a[1] + b[1]) * C
            a0 = math.atan2(-(a[1] + b[1]), -(a[0] + b[0])) - math.pi / 4
            n = 18

            def ring(r0, r1, zz, mt, t0=0.0, t1=1.0, k=n):
                for i in range(k):
                    p, q = a0 + math.pi / 2 * (t0 + (t1 - t0) * i / k), a0 + math.pi / 2 * (t0 + (t1 - t0) * (i + 1) / k)
                    v = [(ox + math.cos(p) * r0, oy + math.sin(p) * r0, zz), (ox + math.cos(p) * r1, oy + math.sin(p) * r1, zz), (ox + math.cos(q) * r1, oy + math.sin(q) * r1, zz), (ox + math.cos(q) * r0, oy + math.sin(q) * r0, zz)]
                    g.quad(v, mt, [(c[0], c[1]) for c in v])
            ring(C - OFF - 1.7, C + OFF + 1.7, 0.12 + z, bal)
            for s in (-OFF, OFF):
                R = C + s
                m = max(6, int(R * math.pi / 2 / 0.62))
                for i in range(m):
                    t = (i + 0.5) / m
                    h = 0.13 / (R * math.pi / 2)
                    ring(R - 1.3, R + 1.3, 0.2 + z, wood, t - h, t + h, 1)
                for r in (-W, W):
                    ring(R + r - 0.06, R + r + 0.06, 0.34, iron)


MASKS = [3, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15, 1, 2, 4, 8]


def _tiles():
    for m in MASKS:
        ITEMS[f"street{m}"] = (1, 1, "ground", lambda g, k: road(g, k, True), m, 1)
        ITEMS[f"road{m}"] = (1, 1, "ground", lambda g, k: road(g, k, False), m, 1)
        ITEMS[f"rail{m}"] = (1, 1, "ground", lambda g, k: rail(g, k), m, 1)


_tiles()


@item("ground", turns=1, n=2)
def crossing(g, k):
    """Przejazd kolejowy: droga wzdłuż x (1) albo y (2)."""
    m, r = (10, 5) if k == 0 else (5, 10)
    rail(g, r)
    asp, line = mat("asphalt", "#5d5c59"), mat("flat", "#d5d3c8", 0.8)
    C, h = T / 2, 3.6
    g.rect(*((-0.05, C - h, T + 0.05, C + h) if k == 0 else (C - h, -0.05, C + h, T + 0.05)), 0.3, asp)
    iron = mat("flat", "#8d877e", 0.3, 0.8)
    for s in (-2.3, 2.3):
        for q in (-0.75, 0.75):
            c = C + s + q
            g.rect(*((c - 0.08, C - h, c + 0.08, C + h) if k == 0 else (C - h, c - 0.08, C + h, c + 0.08)), 0.31, iron)
    for a in (0.8, T - 1.2):
        g.rect(*((a, C - h, a + 0.4, C + h) if k == 0 else (C - h, a, C + h, a + 0.4)), 0.31, line)


@item("bridge", turns=2)
def road_bridge(g, k):
    """Przęsło mostu drogowego wzdłuż x (tylko nad wodą); obrót daje drugi kierunek."""
    e, C = 0.05, T / 2
    conc, asp, line = mat("concrete", "#b5afa2", 3.0, 2.0), mat("asphalt", "#5d5c59"), mat("flat", "#d5d3c8", 0.8)
    g.box(-e, 1.0, -0.6, T + e, T - 1.0, 0.25, conc)
    g.rect(-e, C - 3.6, T + e, C + 3.6, 0.27, asp)
    for i in range(4):
        g.rect(T * (i + 0.2) / 4, C - 0.07, T * (i + 0.8) / 4, C + 0.07, 0.29, line)
    for y in (1.0, T - 1.4):
        g.box(-e, y, 0.25, T + e, y + 0.4, 0.55, conc)
        g.rail(0, y + 0.2, T, y + 0.2, 0.5, 0.9, mat("flat", "#5a6a70", 0.5), 1.5)
    for x in (3, 9):
        g.box(x - 0.6, 1.6, -4, x + 0.6, T - 1.6, -0.6, conc)


@item("bridge", turns=2)
def rail_bridge(g, k):
    """Stalowe przęsło kolejowe wzdłuż x."""
    e, C = 0.05, T / 2
    st = mat("flat", "#7a3f33", 0.5)
    rail(g, 10)
    g.box(-e, 1.2, -0.8, T + e, T - 1.2, -0.02, st)
    for y in (1.2, T - 1.6):  # niskie blachownice, żeby nie zasłaniały składów
        g.box(-e, y, -0.8, T + e, y + 0.4, 1.0, st)
        for x in range(0, 12, 2):
            g.box(x + 0.9, y - 0.12, -0.7, x + 1.1, y + 0.52, 1.1, st)
    for x in (3, 9):
        g.box(x - 0.7, 1.8, -4, x + 0.7, T - 1.8, -0.8, mat("concrete", "#a39d91", 3.0, 2.0))
