"""Budynki miejskie: domy, kamienice, bloki, biurowce, wieżowce, usługi i parki."""
from kit import (T, bush, car, chimney, cornice, driveway, fence, flat_roof, gable, gate_x, hedge, hip, lot, mat, parking, rooftop, tree, walls)

FRAME = "#f0ede6"
ITEMS = {}  # nazwa -> (szerokość, głębokość, strefa, funkcja, ziarno, liczba ustawień)


def item(zone, w=1, d=1, n=1, turns=2):
    def deco(fn):
        for k in range(n):
            ITEMS[fn.__name__ + (str(k + 1) if n > 1 else "")] = (w, d, zone, fn, k, turns)
        return fn
    return deco


def door(W, u, z0, w=1.1, h=2.2, color="#5a3a26"):
    W.slab(u, z0, u + w, z0 + h, 0.06, mat("wood", color))
    W.slab(u - 0.2, z0 - 0.02, u + w + 0.2, z0 + 0.12, 0.9, mat("concrete", "#b5b1a8", 9.0, 9.0))


# --- domy jednorodzinne ----------------------------------------------------------
HOUSES = [  # ściana, dach, kształt dachu, bryła, piętra
    ("plaster", "#e6dcc6", "tiles", "#8c4b36", "gable-x", (2.0, 3.6, 9.6, 9.8), 2),
    ("brick", "#a0573d", "tiles", "#4c4a4b", "gable-y", (2.4, 3.0, 9.0, 10.2), 2),
    ("siding", "#c9d3d6", "tiles", "#5b5c62", "gable-x", (1.8, 3.8, 9.8, 9.6), 2),
    ("plaster", "#d8c39a", "tiles", "#7d3b28", "hip", (2.0, 3.2, 9.8, 10.0), 1),
    ("plaster", "#f0eee9", "seam", "#3c4248", "gable-y", (2.6, 3.0, 9.2, 10.4), 2),
    ("siding", "#7f9486", "tiles", "#6a5648", "gable-x", (1.8, 3.4, 9.6, 9.4), 1),
    ("brick", "#b8795a", "tiles", "#8a4630", "hip", (2.0, 3.2, 9.6, 10.0), 2),
    ("plaster", "#c9d8cf", "tiles", "#7a3f30", "gable-x", (2.0, 3.8, 9.4, 9.8), 2),
    ("wood", "#8a5c36", "seam", "#5a6a5c", "gable-y", (2.6, 3.4, 9.0, 10.0), 1),
]


@item("house", n=9)
def house(g, k):
    wk, wc, rk, rc, shape, b, floors = HOUSES[k]
    r = g.r
    lot(g, 1, 1)
    wall, roof, frame = mat(wk, wc), mat(rk, rc), mat("flat", FRAME, 0.6)
    trim = mat("flat", r.choice(["#e9e4d8", "#cfc7b8", "#8f8779"]), 0.7)
    fh, z0 = 2.8, 0.35
    top = z0 + fh * floors
    g.box(b[0] - 0.05, b[1] - 0.05, 0, b[2] + 0.05, b[3] + 0.05, z0, mat("stone", "#8d8578"))

    def side(W):
        doorbay = 1 if W.side == "S" else -1
        W.windows(z0, fh, floors, 2.5, wall, frame, (1.25, 1.35), 0.95, trim=trim, skip=lambda f, i, n: f == 0 and i == doorbay)
        if W.side == "S":
            bw = W.w / max(1, round(W.w / 2.5))
            door(W, bw * 1.5 - 0.55, z0)
            W.slab(bw * 1.5 - 1.0, z0 + 2.45, bw * 1.5 + 1.0, z0 + 2.6, 1.3, roof)
    walls(g, b, z0, side)
    ridge = 2.7 + 0.3 * (k % 3)
    if shape == "hip":
        hip(g, b, top, ridge * 0.9, roof, 0.6)
    else:
        gable(g, b, top, ridge, roof, wall, shape[-1])
    chimney(g, b[2] - 2, (b[1] + b[3]) / 2 + 0.8, top + 0.6, top + ridge + 0.9, 0.7)
    pave = mat("pave", "#b3ab9e")
    bw = (b[2] - b[0]) / max(1, round((b[2] - b[0]) / 2.5))
    dx = b[0] + bw * 1.5
    g.rect(dx - 0.6, 0, dx + 0.6, b[1], 0.03, pave)
    if k % 2:  # podjazd z garażem albo ogród z boku
        g.rect(9.9, 0, 11.7, 7.5, 0.03, pave)
        car(g, 10.9, 4.2, 0)
    else:
        tree(g, 10.8, 3.0, r.uniform(5, 6.5))
        bush(g, 10.9, 6.5)
        bush(g, 10.6, 8.6, 1.5)
    if k % 3 == 0:
        fence(g, 0.2, 0.25, dx - 0.9, 0.25)
        fence(g, dx + 0.9, 0.25, 9.7, 0.25)
    else:
        hedge(g, 0.4, 0.4, dx - 1.1, 0.4)
        hedge(g, dx + 1.1, 0.4, 9.3, 0.4)
    tree(g, 1.2, 10.9, r.uniform(5, 7))
    tree(g, 10.7, 10.9, r.uniform(4, 6))
    if k in (2, 6):
        g.box(0.4, 5.2, 0, 1.6, 9.0, 0.12, pave, mat("water", "#3f9cc0"))


# --- kamienice w zwartej zabudowie -------------------------------------------------
TENEMENTS = [  # ściana, detal, piętra, dach, sklepy
    ("brick", "#8f4a35", "#cbbfa8", 4, "flat", True), ("plaster", "#d9c08c", "#efe6d2", 4, "mansard", True),
    ("plaster", "#b9c4c0", "#eeebe2", 5, "mansard", False), ("brick", "#a8694a", "#d8ccb4", 3, "flat", True),
    ("stone", "#c4b698", "#e2d8c2", 5, "flat", True), ("plaster", "#c98f72", "#efe3d0", 3, "tiles", True),
    ("plaster", "#e8dfc9", "#ffffff", 4, "tiles", False), ("brick", "#6f3d32", "#b9ab95", 5, "flat", False),
]


@item("row", n=8)
def tenement(g, k):
    wk, wc, tc, floors, top, shops = TENEMENTS[k]
    r = g.r
    lot(g, 1, 1, "pave")
    b = (0.0, 0.5, 12.0, 11.2)
    wall, trim, frame = mat(wk, wc), mat("stone", tc), mat("flat", FRAME, 0.6)
    z0 = 4.0 if shops else 0.6
    if shops:
        walls(g, b, 0, lambda W: W.shop(0, 4.0, ["#7a2f2a", "#28514a", "#c9a24a", "#2f3f5f", "#3a3a3a"], wall=trim))
    else:
        g.box(b[0] - 0.05, b[1] - 0.05, 0, b[2] + 0.05, b[3], z0, mat("stone", "#8b8478"))
    fh = 3.2
    bal = (lambda f, i, n: (("rail", 1.1) if i == n // 2 and f > 0 else None)) if k in (1, 2, 6) else None

    def side(W):
        W.windows(z0, fh, floors, 2.35, wall, frame, (1.15, 1.85), 0.75, trim=trim, lintel=True, balcony=bal if W.side in "SE" else None)
        W.slab(0, z0 - 0.15, W.w, z0 + 0.15, 0.2, trim)
        for u in (0.0, W.w - 0.4):
            W.slab(u, z0, u + 0.4, z0 + fh * floors, 0.08, trim)
        if not shops and W.side == "S":
            door(W, W.w / 2 - 0.6, 0.3, 1.2, 2.8)
    walls(g, b, z0, side)
    z = z0 + fh * floors
    if top == "flat":
        cornice(g, b, z + 0.3, trim, 0.45, 0.6)
        flat_roof(g, b, z + 0.5, wall, 0.7)
        rooftop(g, b, z + 0.5, 1.4)
    elif top == "mansard":
        cornice(g, b, z + 0.2, trim, 0.4, 0.5)
        slate, i, h = mat("tiles", "#4d5359"), 1.5, 3.0
        x0, y0, x1, y1 = b
        c0, c1 = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], [(x0 + i, y0 + i), (x1 - i, y0 + i), (x1 - i, y1 - i), (x0 + i, y1 - i)]
        for a in range(4):
            j = (a + 1) % 4
            g.quad([(*c0[a], z + 0.4), (*c0[j], z + 0.4), (*c1[j], z + h), (*c1[a], z + h)], slate)
        for u in (2.4, 6.0, 9.6):  # lukarny
            for ax in "SE":
                def at(p, q):
                    return (u + p, y0 + q) if ax == "S" else (x1 - q, y0 - 0.5 + u + p)
                w = 0.75
                front = [(*at(-w, 0.35), z + 0.7), (*at(w, 0.35), z + 0.7), (*at(w, 0.35), z + 2.5), (*at(-w, 0.35), z + 2.5)]
                g.quad(front, trim)
                g.quad([(*at(-w + 0.2, 0.3), z + 0.9), (*at(w - 0.2, 0.3), z + 0.9), (*at(w - 0.2, 0.3), z + 2.3), (*at(-w + 0.2, 0.3), z + 2.3)], mat("glass", "#222d36", 1))
                g.quad([(*at(-w - 0.1, 0.2), z + 2.5), (*at(w + 0.1, 0.2), z + 2.5), (*at(w + 0.1, 1.8), z + 2.7), (*at(-w - 0.1, 1.8), z + 2.7)], slate)
                for s in (-w, w):
                    g.quad([(*at(s, 0.35), z + 0.7), (*at(s, 1.6), z + 2.5), (*at(s, 0.35), z + 2.5)], slate)
        inner = (c1[0][0], c1[0][1], c1[2][0], c1[2][1])
        g.rect(*inner, z + h, mat("bitumen", "#6f6d68"))
        rooftop(g, inner, z + h, 0.7)
        for cx in (1.2, 10.8):
            chimney(g, cx, 7.5, z + 0.5, z + h + 1.3)
    else:
        cornice(g, b, z + 0.1, trim, 0.35, 0.4)
        gable(g, b, z + 0.3, 3.8, mat("tiles", ["#8a4630", "#7a3d2c"][k % 2]), wall, "x", 0.25)
        chimney(g, 3, 7.5, z + 2, z + 5)
        chimney(g, 9, 7.5, z + 2, z + 5)


# --- bloki i apartamentowce ----------------------------------------------------------
@item("block", 2, 1, n=3)
def slab_block(g, k):
    """Blok z wielkiej płyty z balkonami."""
    r = g.r
    lot(g, 2, 1)
    b = (1.2, 3.4, 22.8, 11.0)
    floors = [5, 8, 11][k]
    wall = mat("concrete", ["#d8d2c4", "#c9cdcc", "#dcd6cc"][k], 3.6, 2.8)
    acc = ("flat", ["#c9803f", "#4f7f95", "#8a9a58"][k], 0.7)
    frame = mat("flat", FRAME, 0.6)
    g.box(b[0], b[1], 0, b[2], b[3], 0.8, mat("concrete", "#8f8b83", 4.0, 4.0))
    walls(g, b, 0.8, lambda W: W.windows(0.8, 2.8, floors, 3.6 if W.side in "SN" else 3.8, wall, frame, (1.9, 1.5), 0.9, 0.15,
                                         balcony=(lambda f, i, n: (("panel", 1.3, acc) if i % 2 == 0 else None)) if W.side == "S" else None,
                                         skip=(lambda f, i, n: W.side in "EW" and i != 1)))
    z = 0.8 + 2.8 * floors
    flat_roof(g, b, z, wall, 0.7)
    rooftop(g, b, z, 0.8)
    pave = mat("pave", "#b3ab9e")
    g.rect(0, 0.2, 24, 1.7, 0.03, pave)
    for u in (4.8, 12.0, 19.2):
        g.rect(u - 0.7, 1.6, u + 0.7, 3.4, 0.035, pave)
        g.box(u - 1.2, 2.6, 2.6, u + 1.2, 3.4, 2.75, mat("flat", acc[1], 0.7))
    for x in (2, 8, 15.5, 22.3):
        tree(g, x, 2.3, r.uniform(4.5, 6))
    for x in (6.5, 10, 17, 21):
        bush(g, x, 2.6)


@item("block", 2, 2, n=4)
def apartments(g, k):
    """Nowoczesne osiedle: bryły z tarasami wokół zielonego dziedzińca."""
    r = g.r
    lot(g, 2, 2)
    pave = mat("pave", "#bdb6a9")
    g.rect(0, 0.2, 24, 1.8, 0.03, pave)
    g.rect(22.2, 1.8, 23.8, 24, 0.03, pave)
    wall = mat("plaster", ["#f1efe9", "#e4ddd0", "#d8d9d6", "#efe9dd"][k])
    alt = [mat("wood", "#9a6a42"), mat("brick", "#8a4d3a"), mat("plaster", "#5d646a"), mat("brick", "#a8785a")][k]
    frame = mat("flat", "#33383c", 0.5)
    glass = ("glass", "#7f9aa8", 2)
    floors = [5, 6, 7, 6][k]
    boxes = [((2, 2.6, 20.8, 11), floors, wall), ((2, 11, 10.4, 22), floors - 1, alt)] if k % 2 == 0 else [((2, 2.6, 11, 22), floors, wall), ((12.6, 12, 21, 22), floors + 1, alt), ((11, 14, 12.6, 20), floors - 1, alt)]
    for i, (b, f, m) in enumerate(boxes):
        bal = ("panel", 1.4, glass) if k != 1 else ("rail", 1.4)
        walls(g, b, 0, lambda W: W.windows(0, 3.0, f, 3.0, m, frame, (1.7, 1.9), 0.55, 0.2, balcony=lambda fl, j, n: bal if fl > 0 and (j + fl // 2) % 3 == 0 else None))
        z = 3.0 * f
        flat_roof(g, b, z, m, 0.6)
        if i == 0:  # cofnięte penthouse'y z tarasem
            p = (b[0] + 2, b[1] + 1.8, b[2] - 2.2, b[3] - 1)
            walls(g, p, z, lambda W: W.windows(z, 3.0, 1, 2.6, alt, frame, (2.0, 2.2), 0.2, 0.15))
            flat_roof(g, p, z + 3.0, alt, 0.4)
            rooftop(g, p, z + 3.0, 0.8)
            for x in (b[0] + 1, b[2] - 1):
                bush(g, x, b[1] + 1.0, 1.0)
                g.extra[-1] = (*g.extra[-1][:3], z, *g.extra[-1][4:])
        else:
            rooftop(g, b, z, 0.7)
    for x, y in ((13.5, 14.5), (17, 18), (19, 13.8), (14, 20.5), (20.5, 21)) if k % 2 == 0 else ((14, 5), (18, 4), (16, 9), (20.5, 8), (12.8, 10)):
        tree(g, x, y, r.uniform(5, 8))
    if k % 2 == 0:
        g.rect(11.4, 11.6, 21.4, 12.6, 0.03, pave)
        g.box(15, 15.2, 0, 17.4, 16.6, 0.1, mat("soil", "#c9ae78"))
    else:
        parking(g, 13.2, 4.6, 21.4, 11, 0.7)


@item("tower", 2, 2, n=4, turns=1)
def tower_flats(g, k):
    """Wieża mieszkalna z balkonami."""
    r = g.r
    lot(g, 2, 2, "pave")
    floors = [18, 24, 30, 15][k]
    wall = mat(*[("concrete", "#d6d0c4", 3.2, 3.0), ("plaster", "#e8e6e0"), ("concrete", "#b9bcbc", 3.2, 3.0), ("brick", "#9a5f48")][k])
    frame = mat("flat", "#3a3f44", 0.5)
    b = (4, 4.5, 20, 19.5)
    walls(g, (3, 3.5, 21, 20.5), 0, lambda W: W.shop(0, 4.6, ["#3a4a52", "#6a5a42", "#7a2f2a"], bay=4.5, awning=0.2))
    g.rect(3, 3.5, 21, 20.5, 4.6, mat("bitumen", "#8a877f"))
    bal = ("panel", 1.5, [("plaster", "#f0ede6"), ("glass", "#8aa7b5", 2), ("concrete", "#8f9294", 9.0, 9.0), ("flat", "#e5dccb", 0.7)][k])
    pat = [lambda f, i, n: i in (0, n - 1), lambda f, i, n: (i + f) % 2 == 0, lambda f, i, n: i % 2 == 0, lambda f, i, n: i in (1, n - 2)][k]
    walls(g, b, 4.6, lambda W: W.windows(4.6, 3.0, floors, 3.0, wall, frame, (1.9, 1.7), 0.7, 0.18, balcony=lambda f, i, n: bal if pat(f, i, n) else None))
    z = 4.6 + 3 * floors
    flat_roof(g, b, z, wall, 1.0)
    p = (b[0] + 3, b[1] + 3, b[2] - 3, b[3] - 3)
    walls(g, p, z, lambda W: W.quad(0, z, W.w, z + 4.5, wall))
    flat_roof(g, p, z + 4.5, wall, 0.8)
    rooftop(g, p, z + 4.5, 1.5)
    for x in (1.5, 7, 13, 19, 22.5):
        tree(g, x, 1.4, r.uniform(4.5, 6))
    for y in (8, 14, 20):
        tree(g, 22.6, y, r.uniform(4.5, 6))


# --- handel -----------------------------------------------------------------------------
@item("shop", n=4)
def shop(g, k):
    r = g.r
    lot(g, 1, 1, "pave")
    b = (0.6, 1.6, 11.4, 10.8)
    wall = mat(*[("brick", "#9a5a42"), ("plaster", "#e0d4bb"), ("siding", "#5f7d86"), ("plaster", "#cfd3d1")][k])
    walls(g, b, 0, lambda W: W.shop(0, 4.2, [["#8e2b26"], ["#1f5a4c"], ["#d8a63a"], ["#2b4a78"]][k], bay=5.4 if W.side in "SN" else 4.6, wall=wall, awning=0.9))
    z = 4.2
    if k in (0, 3):
        walls(g, b, z, lambda W: W.windows(z, 3.0, 1, 2.3, wall, mat("flat", FRAME, 0.6), (1.2, 1.5), trim=mat("stone", "#cfc6b4")))
        z += 3.0
    flat_roof(g, b, z, wall, 0.8)
    rooftop(g, b, z, 1.6)
    g.box(3, 1.5, z + 0.9, 9, 1.8, z + 2.4, mat("flat", ["#8e2b26", "#1f5a4c", "#c9902a", "#2b4a78"][k], 0.5))
    g.box(3.6, 1.45, z + 1.3, 8.4, 1.5, z + 2.0, mat("flat", "#f4efe4", 0.5))
    for x in (1.0, 11.0):
        tree(g, x, 0.7, 4.2)


@item("shop", 2, 2)
def supermarket(g, k):
    """Czerwień szyldów zastępuje kolor KEY z firms.py."""
    lot(g, 2, 2, "asphalt")
    b = (1, 11.5, 23, 23)
    wall = mat("seam", "#dfe1e0", 0.8)
    red = mat("flat", "#e000e0", 0.5)
    walls(g, b, 0, lambda W: W.quad(0, 0, W.w, 6, wall))
    from kit import Wall
    W = Wall(g, b, "S")
    W.slab(4, 0, 18, 4.2, 1.6, mat("flat", "#e9e7e2", 0.6))
    for i in range(6):
        W.pane(4.4 + i * 2.2, 0.3, 6.4 + i * 2.2, 3.3, -1.63, mat("flat", "#3a3f44", 0.5), 1, 1, mat("glass", "#45606e", 2))
    W.slab(0, 4.8, W.w, 6.2, 0.12, red)
    W.slab(8, 4.4, 14.5, 7.2, 0.4, red)
    W.slab(8.8, 5.2, 13.7, 6.4, 0.45, mat("flat", "#ffffff", 0.5))
    flat_roof(g, b, 6, wall, 0.5, mat("bitumen", "#a8a69f"))
    rooftop(g, b, 6, 1.6)
    x = gate_x(g, 2)
    driveway(g, 2, 7.4, 0.5, 23.5, 2.0)
    if x > 12:
        parking(g, 0.4, 0.2, 14.2, 5.2, 0.8)
    else:
        parking(g, 9.8, 0.2, 23.6, 5.2, 0.8)
    g.rect(0.5, 9.6, 23.5, 11.5, 0.05, mat("pave", "#b7b0a4"))
    tree(g, 22.8 if x > 12 else 1.2, 1.6, 5)


@item("shop", 2, 1)
def gas_station(g, k):
    lot(g, 2, 1, "concrete")
    b = (14, 6, 23, 11.4)
    white, red = mat("flat", "#ecebe7", 0.5), mat("flat", "#c23a2b", 0.45)
    walls(g, b, 0, lambda W: W.shop(0, 3.8, ["#c23a2b"], bay=4.5, awning=0, wall=white))
    flat_roof(g, b, 3.8, white, 0.4)
    rooftop(g, b, 3.8, 1)
    for x in (4, 10):
        for y in (4, 7.5):
            g.box(x - 0.15, y - 0.15, 0, x + 0.15, y + 0.15, 5, white)
        g.box(x - 0.6, 3.6, 0, x + 0.6, 8, 0.2, mat("concrete", "#d0cdc5", 9.0, 9.0))
        for y in (4.8, 6.8):
            g.box(x - 0.35, y - 0.5, 0.2, x + 0.35, y + 0.5, 1.8, red, white)
    g.box(1.2, 2, 5, 12.8, 9.6, 5.7, white)
    g.box(1.15, 1.95, 5.15, 12.85, 9.65, 5.5, red, white)
    car(g, 6, 5.6, 0)
    car(g, 12, 6.4, 0)
    g.box(21.8, 1, 0, 22.2, 1.4, 5.5, white)
    g.box(20.6, 1.05, 5.5, 23.4, 1.35, 8, red)


# --- biura i wieżowce ----------------------------------------------------------------------
@item("office", n=3, turns=1)
def office_small(g, k):
    lot(g, 1, 1, "pave")
    b = (0.8, 1.2, 11.2, 11)
    floors = [6, 8, 5][k]
    wall = mat(*[("stone", "#cabfa6"), ("concrete", "#a9adad", 3.0, 3.4), ("brick", "#7d4536")][k])
    fr = mat("flat", ["#5a4a36", "#30353a", "#23282c"][k], 0.45)
    walls(g, b, 0, lambda W: W.shop(0, 4.4, ["#2b3236", "#6b5836"], bay=5, awning=0.1, wall=wall))
    if k == 1:
        walls(g, b, 4.4, lambda W: W.ribbon(4.4, 3.4, floors, wall, fr, mat("glass", "#26343f", 1)))
    else:
        walls(g, b, 4.4, lambda W: W.windows(4.4, 3.4, floors, 2.0, wall, fr, (1.45, 2.3), 0.6, 0.3))
    z = 4.4 + 3.4 * floors
    cornice(g, b, z + 0.2, wall, 0.25, 0.4)
    flat_roof(g, b, z + 0.3, wall, 1.0)
    rooftop(g, b, z + 0.3, 1.6)


@item("office", 2, 2, n=4, turns=1)
def office(g, k):
    r = g.r
    lot(g, 2, 2, "pave")
    floors = [9, 12, 14, 10][k]
    b = (2, 2.4, 22, 21.6)
    wall = mat(*[("concrete", "#cfcabd", 3.0, 3.6), ("stone", "#b8a88c"), ("plaster", "#dfe2e1"), ("brick", "#87503f")][k])
    fr = mat("flat", ["#3a4046", "#4a3c2c", "#5b6a74", "#262b2f"][k], 0.4)
    walls(g, b, 0, lambda W: W.shop(0, 5.0, ["#2b3236", "#4b5a62"], bay=5, awning=0, wall=wall))
    z = 5.0
    if k in (0, 2):
        gl = mat("glass", ["#22333f", "#35556a"][k // 2], 1)
        walls(g, b, z, lambda W: W.ribbon(z, 3.6, floors, wall, fr, gl, 0.8, 2.1))
    else:
        walls(g, b, z, lambda W: W.windows(z, 3.6, floors, 2.2, wall, fr, (1.5, 2.4), 0.6, 0.35))
        for s in "SE":
            from kit import Wall
            W = Wall(g, b, s)
            n = 5
            for i in range(n + 1):
                W.slab(i * (W.w - 0.6) / n, z, i * (W.w - 0.6) / n + 0.6, z + 3.6 * floors, 0.3, wall)
    z += 3.6 * floors
    cornice(g, b, z + 0.2, wall, 0.3, 0.5)
    flat_roof(g, b, z + 0.3, wall, 1.2)
    p = (6, 7, 16, 17)
    walls(g, p, z, lambda W: W.quad(0, z, W.w, z + 4.2, mat("seam", "#9aa0a3", 0.6)))
    flat_roof(g, p, z + 4.2, mat("seam", "#9aa0a3", 0.6), 0.5)
    rooftop(g, b, z + 0.3, 0.6)
    for x in (1, 6, 12, 18, 23):
        tree(g, x, 1.0, r.uniform(4.5, 5.5))


GLASS = [("#173450", "#a9c9de"), ("#1c4742", "#a7cfc4"), ("#3a3128", "#c9b89a"), ("#20272e", "#93a7b6"), ("#28466e", "#c5dbea")]


@item("sky", 2, 2, n=5, turns=1)
def skyscraper(g, k):
    """Szklane wieżowce z uskokami."""
    r = g.r
    lot(g, 2, 2, "pave")
    gl = mat("curtain", *GLASS[k])
    fr = mat("flat", ["#cdd5d9", "#dfe5e2", "#8a7452", "#8f999f", "#e8edf0"][k], 0.35, 0.5)
    stone = mat("stone", ["#a7a59e", "#c9c4b6", "#8c7a5f", "#6f7376", "#d3d3ce"][k])
    base = (1.6, 1.6, 22.4, 22.4)
    walls(g, base, 0, lambda W: W.curtain(0, 7.2, mat("glass", "#2c3d48", 2), stone, 7.2, 3.4, 0.35, stone))
    g.rect(*base, 7.2, mat("bitumen", "#8a877f"))
    tiers = [[(3, 3, 21, 21, 96)], [(3, 3, 21, 21, 52), (5, 5, 19, 19, 88), (7.5, 7.5, 16.5, 16.5, 112)], [(3, 3, 21, 21, 70), (5, 3.4, 19, 20.6, 92)],
             [(3, 3, 21, 21, 120)], [(3, 3, 21, 21, 40), (3.4, 3.4, 14, 20.6, 76), (3.8, 3.8, 13.6, 12, 104)]][k]
    z = 7.2
    band = [None, stone, stone, None, None][k]
    for i, (x0, y0, x1, y1, z1) in enumerate(tiers):
        b = (x0, y0, x1, y1)
        walls(g, b, z, lambda W: W.curtain(z, z1, gl, fr, 3.6, [1.5, 2.0, 3.0, 1.5, 1.8][k], [0.1, 0.12, 0.4, 0.3, 0.08][k], band))
        flat_roof(g, b, z1, fr, 1.6, cap=fr)
        z = z1
    b = tiers[-1][:4]
    rooftop(g, b, z, 1.6, b[2] - b[0] > 10)
    if k in (1, 3):
        c = ((b[0] + b[2]) / 2, (b[1] + b[3]) / 2)
        g.cyl(*c, z, z + 5, 1.6, fr, 1.2)
        g.cyl(*c, z + 5, z + 22, 0.35, fr, 0.08, 8)
    for x in (2, 8, 16, 22):
        tree(g, x, 0.8, 4.6)


@item("sky", 2, 2, n=2, turns=1)
def deco_tower(g, k):
    """Kamienny wieżowiec z lat trzydziestych."""
    lot(g, 2, 2, "pave")
    wall = mat("stone", ["#c9b38c", "#b7a99a"][k])
    fr = mat("flat", "#3a3128", 0.45)
    trim = mat("stone", ["#e3d3b0", "#d8cfc4"][k])
    z = 0.0
    tiers = [((1.5, 1.5, 22.5, 22.5), 8), ((3.5, 3.5, 20.5, 20.5), 9), ((5.5, 5.5, 18.5, 18.5), 9 + 4 * k), ((8, 8, 16, 16), 4)]
    walls(g, tiers[0][0], 0, lambda W: W.shop(0, 5, ["#5a1f22", "#23413a", "#8a6a2f"], bay=4.2, awning=0.4, wall=trim))
    z = 5.0
    for b, f in tiers:
        def side(W):
            W.windows(z, 3.5, f, 2.1, wall, fr, (1.2, 2.2), 0.6, 0.35)
            n = max(2, round(W.w / 4.2))
            for i in range(n + 1):
                u = i * (W.w - 0.5) / n
                W.slab(u, z, u + 0.5, z + 3.5 * f + 1.2, 0.35, trim)
        walls(g, b, z, side)
        z += 3.5 * f
        flat_roof(g, b, z, trim, 1.1)
    c = 12
    g.cyl(c, c, z, z + 5, 3.4, trim, 2.4, 8)
    g.cyl(c, c, z + 5, z + 10, 2.4, mat("seam", "#7fa08c", 0.5), 0.3, 8)
    g.cyl(c, c, z + 10, z + 20, 0.2, fr, 0.05, 6)


@item("sky", 3, 3, turns=1)
def twin_towers(g, k):
    """Siedziba korporacji: dwie wieże na wspólnym cokole z placem."""
    lot(g, 3, 3, "pave")
    gl, fr = mat("curtain", "#14304a", "#b7d3e4"), mat("flat", "#dfe5e8", 0.35, 0.5)
    stone = mat("stone", "#b5b1a6")
    base = (3, 9, 33, 33)
    walls(g, base, 0, lambda W: W.curtain(0, 9, mat("glass", "#2c3d48", 2), stone, 9, 3.6, 0.4, stone))
    flat_roof(g, base, 9, stone, 1.0)
    for b, h in (((5, 13, 16, 31), 118), ((20, 11, 31, 29), 142)):
        walls(g, b, 9, lambda W: W.curtain(9, h, gl, fr, 3.6, 1.5, 0.14))
        flat_roof(g, b, h, fr, 2.2, cap=fr)
        rooftop(g, b, h, 1.4, True)
    g.box(16, 18, 60, 20, 23, 67, gl, fr)
    g.cyl(18, 4.5, 0, 0.5, 3, stone, top=mat("water", "#4f93ad"))
    for x in (3, 8, 12, 24, 28, 33):
        tree(g, x, 3.5, 6)


# --- budynki publiczne i zieleń ----------------------------------------------------------------
@item("civic", 2, 2)
def church(g, k):
    lot(g, 2, 2)
    wall, roof = mat("brick", "#9c5540"), mat("tiles", "#4f5358")
    trim, fr = mat("stone", "#d2c5ab"), mat("flat", "#3a3128", 0.5)
    b = (7, 7, 17, 22)
    walls(g, b, 0, lambda W: W.windows(0, 8.5, 1, 3.0, wall, fr, (1.1, 5), 2, 0.4, 1, 4, trim))
    gable(g, b, 8.5, 6, roof, wall, "y", 0.5)
    t = (9, 2.5, 15, 8.5)
    walls(g, t, 0, lambda W: W.windows(0, 7, 3, 6, wall, fr, (1.3, 3.6), 2, 0.4, 1, 3, trim, True))
    cornice(g, t, 21, trim, 0.4, 0.8)
    for s in ((9, 2.5, 15, 2.5), (15, 2.5, 15, 8.5), (15, 8.5, 9, 8.5), (9, 8.5, 9, 2.5)):
        g.quad([(s[0], s[1], 21.4), (s[2], s[3], 21.4), (12, 5.5, 38)], mat("seam", "#5f8f7c", 0.6))
    g.beam((12, 5.5, 37), (12, 5.5, 41), 0.2, fr)
    g.beam((11.2, 5.5, 39.6), (12.8, 5.5, 39.6), 0.2, fr)
    g.box(11, 2.3, 0, 13, 2.5, 3.6, mat("wood", "#4f3220"))
    g.rect(11, 0, 13, 2.5, 0.03, mat("pave", "#b5ad9f"))
    for x, y in ((2.5, 3), (3, 12), (2.5, 20), (21, 4), (21.5, 13), (20.8, 21)):
        tree(g, x, y, g.r.uniform(7, 10), "linden")
    hedge(g, 0.6, 0.6, 9.5, 0.6)
    hedge(g, 14.5, 0.6, 23.4, 0.6)


@item("civic", 2, 2)
def town_hall(g, k):
    lot(g, 2, 2, "pave")
    wall, trim, fr = mat("plaster", "#dcc48e"), mat("stone", "#efe5cf"), mat("flat", FRAME, 0.6)
    b = (2.5, 6, 21.5, 20)
    g.box(2.3, 5.8, 0, 21.7, 20.2, 1.2, mat("stone", "#9d9384"))
    walls(g, b, 1.2, lambda W: W.windows(1.2, 4.2, 3, 2.6, wall, fr, (1.3, 2.5), 0.8, 0.3, trim=trim, lintel=True))
    cornice(g, b, 14, trim, 0.5, 0.8)
    hip(g, b, 14.4, 4.5, mat("tiles", "#8a4630"), 0.4)
    t = (9.4, 4.4, 14.6, 9.6)
    walls(g, t, 0, lambda W: W.windows(0, 5, 5, 5.2, wall, fr, (1.6, 2.6), 1.4, 0.3, trim=trim, lintel=True))
    cornice(g, t, 25, trim, 0.4, 0.7)
    for (x, y, dx, dy) in ((12, 4.0, 1, 0), (15.0, 7, 0, 1)):
        w = 1.3
        g.quad([(x - w * dx, y - w * dy, 21.4), (x + w * dx, y + w * dy, 21.4), (x + w * dx, y + w * dy, 24), (x - w * dx, y - w * dy, 24)], mat("flat", "#f6f2e6", 0.4))
        g.quad([(x - 0.1 * dx + 0.02 * dy, y - 0.1 * dy - 0.02 * dx, 22.6), (x + 0.1 * dx + 0.02 * dy, y + 0.1 * dy - 0.02 * dx, 22.6), (x + 0.1 * dx + 0.02 * dy, y + 0.1 * dy - 0.02 * dx, 23.8), (x - 0.1 * dx + 0.02 * dy, y - 0.1 * dy - 0.02 * dx, 23.8)], mat("flat", "#222222", 0.4))
    hip(g, t, 25.4, 6, mat("seam", "#5f8f7c", 0.6), 0.2)
    g.beam((12, 7, 31), (12, 7, 35), 0.12, mat("flat", "#444444", 0.5))
    for i in range(6):
        g.box(8.5 + 0.0, 4.4 - 0.4 * (6 - i), 0, 15.5, 4.8 - 0.4 * (6 - i), 0.2 * (i + 1), mat("stone", "#b9b0a0"))
    g.cyl(5, 2.6, 0, 0.6, 1.6, trim, top=mat("water", "#4f93ad"))
    for x in (1.2, 19, 22.6):
        tree(g, x, 2.2, 6)


@item("civic", 2, 2)
def school(g, k):
    lot(g, 2, 2)
    wall, fr = mat("brick", "#b0694a"), mat("flat", FRAME, 0.6)
    trim = mat("concrete", "#d6d0c2", 9.0, 9.0)
    for b in ((1.5, 12, 22.5, 21), (1.5, 3, 9, 12)):
        walls(g, b, 0, lambda W: W.windows(0, 3.6, 3 if b[1] > 5 else 2, 3.2, wall, fr, (2.5, 2.0), 0.9, 0.2, 3, 1, trim))
        z = 3.6 * (3 if b[1] > 5 else 2)
        flat_roof(g, b, z, wall, 0.7)
        rooftop(g, b, z, 0.7)
    g.rect(10.5, 2.0, 22, 10.2, 0.03, mat("asphalt", "#7a5a48"))
    w = mat("flat", "#e8e4da", 0.8)
    for a in ((10.9, 2.4, 21.6, 2.52), (10.9, 9.7, 21.6, 9.82), (10.9, 2.4, 11.02, 9.8), (21.5, 2.4, 21.62, 9.8), (16.2, 2.4, 16.32, 9.8)):
        g.rect(*a, 0.045, w)
    for x in (11.3, 21.2):
        g.box(x - 0.05, 5.9, 0, x + 0.05, 6.1, 3, mat("flat", "#44484c", 0.5))
        g.box(x - 0.06, 5.2, 2.6, x + 0.06, 6.8, 3.7, w)
    for x, y in ((23, 1), (23.2, 11), (0.9, 1), (12, 0.9), (17, 0.8)):
        tree(g, x, y, 6)


@item("civic", 3, 2)
def hospital(g, k):
    lot(g, 3, 2)
    wall, fr, red = mat("plaster", "#eef0ee"), mat("flat", "#5f7f8c", 0.4), mat("flat", "#c62828", 0.5)
    gl = mat("glass", "#3f5f6e", 1)
    for b, f in (((3, 9, 33, 20), 7), ((21, 3, 33, 9), 4)):
        walls(g, b, 0, lambda W: W.ribbon(0, 3.5, f, wall, fr, gl, 0.9, 1.7, 1.8))
        flat_roof(g, b, 3.5 * f, wall, 0.8)
        rooftop(g, b, 3.5 * f, 0.5, True)
    g.box(9.4, 8.7, 15, 14.6, 9, 23, wall)
    g.box(11.3, 8.6, 15.8, 12.7, 8.72, 22.2, red)
    g.box(9.9, 8.58, 18.2, 11.3, 8.73, 19.8, red)
    g.box(12.7, 8.58, 18.2, 14.1, 8.73, 19.8, red)
    g.cyl(27, 6, 14.3, 14.9, 4, mat("concrete", "#8f9294", 9.0, 9.0))
    g.rect(25.6, 5.75, 28.4, 6.25, 14.95, mat("flat", "#f3f3f0", 0.6))
    for x in (25.6, 28.0):
        g.rect(x, 4.2, x + 0.5, 7.8, 14.95, mat("flat", "#f3f3f0", 0.6))
    g.rect(2, 1, 20, 8, 0.02, mat("asphalt", "#5a5b5e"))
    parking(g, 3, 1.5, 19, 6.6, 0.7)
    g.box(14, 6.4, 3.4, 20, 9, 3.8, red)
    for x in (1, 21, 27, 35):
        tree(g, x, 1.4, 6)


@item("civic", 3, 3, turns=1)
def stadium(g, k):
    import math
    lot(g, 3, 3, "pave")
    grass, seat = mat("grass", "#4f7a30"), [mat("flat", c, 0.7) for c in ("#2f5f8f", "#e5e5e2", "#2f5f8f")]
    conc = mat("concrete", "#c9c5ba", 4.0, 4.0)
    n, c = 64, 18

    def ring(rx, ry, a):
        s, co = math.sin(a), math.cos(a)
        p = 0.55
        return c + rx * math.copysign(abs(co) ** p, co), c + ry * math.copysign(abs(s) ** p, s)
    prof = [(11.0, 8.4, 0.5), (13.0, 10.4, 1.6), (14.8, 12.2, 3.0), (16.4, 13.8, 4.8)]
    for i in range(n):
        a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
        for j in range(3):
            p, q = prof[j], prof[j + 1]
            g.quad([(*ring(p[0], p[1], a0), p[2]), (*ring(p[0], p[1], a1), p[2]), (*ring(q[0], q[1], a1), q[2]), (*ring(q[0], q[1], a0), q[2])], seat[(j + i // 8) % 3])
        p, q = prof[3], (17.0, 14.4)
        g.quad([(*ring(q[0], q[1], a0), 0), (*ring(q[0], q[1], a1), 0), (*ring(p[0], p[1], a1), 6), (*ring(p[0], p[1], a0), 6)], conc)
        p = prof[0]
        g.quad([(*ring(p[0], p[1], a0), 0), (*ring(p[0], p[1], a1), 0), (*ring(p[0], p[1], a1), 0.5), (*ring(p[0], p[1], a0), 0.5)], conc)
    g.rect(7, 9.6, 29, 26.4, 0.03, mat("asphalt", "#a0583f"))
    for i in range(9):
        g.rect(8.6 + i * 2.09, 11.4, 8.6 + i * 2.09 + 2.09, 24.6, 0.05, grass if i % 2 else mat("grass", "#5f8c3a"))
    w = mat("flat", "#f0f0ec", 0.8)
    for a in ((9, 11.8, 27, 11.95), (9, 24.1, 27, 24.25), (9, 11.8, 9.15, 24.2), (26.9, 11.8, 27.05, 24.2), (17.95, 11.8, 18.1, 24.2)):
        g.rect(*a, 0.07, w)


@item("park", 1, 1, n=3, turns=1)
def park(g, k):
    r = g.r
    lot(g, 1, 1)
    p = mat("soil", "#bfa980")
    if k == 0:
        g.rect(5.3, 0, 6.7, 12, 0.03, p)
        g.rect(0, 5.3, 12, 6.7, 0.035, p)
        g.cyl(6, 6, 0, 0.55, 1.9, mat("stone", "#c4bba9"), top=mat("water", "#4f93ad"))
        g.cyl(6, 6, 0.5, 1.6, 0.35, mat("stone", "#c4bba9"))
        pts = [(2, 2), (10, 2.2), (2.2, 10), (10, 10)]
    elif k == 1:
        g.rect(0, 2, 12, 3.4, 0.03, p)
        g.box(6.2, 5, 0, 10.6, 9.4, 0.12, mat("wood", "#7a5a3a"), mat("soil", "#d2ba86"))
        g.beam((7, 7, 0), (7, 7, 2.2), 0.12, mat("flat", "#b3382c", 0.5))
        g.beam((9.6, 7, 0), (9.6, 7, 2.2), 0.12, mat("flat", "#b3382c", 0.5))
        g.beam((7, 7, 2.2), (9.6, 7, 2.2), 0.12, mat("flat", "#2f6fa3", 0.5))
        pts = [(2, 6), (2.4, 10.2), (5, 11), (11, 11), (11, 0.9)]
    else:
        pts = [(2, 2), (5.6, 3), (9.6, 1.8), (3, 6.6), (7.4, 7), (10.4, 6.2), (2, 10.4), (6, 10.6), (10, 10.2)]
    for x, y in pts:
        tree(g, x, y, r.uniform(6, 9))
    for _ in range(6):
        bush(g, r.uniform(0.8, 11.2), r.choice([0.9, 11.2]), 1.1)
    for x, y in ((4.4, 4.6), (7.6, 4.6)) if k == 0 else ():
        g.box(x - 0.8, y - 0.25, 0.4, x + 0.8, y + 0.25, 0.5, mat("wood", "#8a5c36"))


@item("park", 2, 2, turns=1)
def big_park(g, k):
    import math
    r = g.r
    lot(g, 2, 2)
    n = 26
    pond = [(12 + (6.2 + 1.3 * math.sin(3 * a)) * math.cos(a), 13 + (4.6 + 0.9 * math.cos(2 * a)) * math.sin(a), 0.05) for a in (2 * math.pi * i / n for i in range(n))]
    rim = [(12 + (x - 12) * 1.1, 13 + (y - 13) * 1.12, 0.03) for x, y, _ in pond]
    g.quad(rim, mat("soil", "#a59468"), [(x, y) for x, y, _ in rim])
    g.quad(pond, mat("water", "#3c7f94"), [(x, y) for x, y, _ in pond])
    p = mat("soil", "#bfa980")
    g.rect(0, 4, 24, 5.6, 0.03, p)
    g.rect(20, 0, 21.6, 24, 0.035, p)
    for x, y in ((2, 2), (7, 2), (12, 1.6), (17, 2.2), (2, 8), (2.4, 13), (2, 18), (4, 22), (9, 22), (14, 21.8), (18, 20), (23, 9), (23, 15), (22.8, 21), (18.4, 7.6)):
        tree(g, x + r.uniform(-0.6, 0.6), y + r.uniform(-0.6, 0.6), r.uniform(6, 10))
    for _ in range(14):
        a = r.uniform(0, 6.28)
        bush(g, 12 + 8 * math.cos(a), 13 + 6 * math.sin(a), 1.1)


@item("park", 1, 1, turns=1)
def plaza(g, k):
    lot(g, 1, 1, "pave")
    st = mat("stone", "#a59c8c")
    g.box(4.6, 4.6, 0, 7.4, 7.4, 1.0, st)
    g.box(5.2, 5.2, 1.0, 6.8, 6.8, 3.4, st)
    g.cyl(6, 6, 3.4, 6.2, 0.45, mat("flat", "#4f7a68", 0.5, 0.4), 0.3, 10)
    for x, y in ((1.6, 1.6), (10.4, 1.6), (1.6, 10.4), (10.4, 10.4)):
        g.box(x - 1, y - 1, 0, x + 1, y + 1, 0.45, st, mat("grass", "#4b622f"))
        tree(g, x, y, 5.5, "linden")
