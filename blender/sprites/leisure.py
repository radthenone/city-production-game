"""Księgarnia, sklep z zabawkami, restauracja, hotel, papiernia i drukarnia. Purpurę gra maluje na kolor firmy."""
import math

from firms import FRAME, KEY, flag, item, key, pylon, sign
from kit import Wall, bush, cornice, driveway, flat_roof, hip, lot, mat, parking, rooftop, tree, walls
from works import hall, stack, tank, yard_edge


def flat(c, rough=0.55, metal=0.0):
    return mat("flat", c, rough, metal)


def book(g, x, y, z, w, d, h, color, page="#f4eedd"):
    """Leżąca książka: okładka i kartki widoczne z boku."""
    c = flat(color, 0.5)
    g.box(x, y, z, x + w, y + d, z + h * 0.16, c)
    g.box(x + w * 0.03, y + d * 0.04, z + h * 0.16, x + w * 0.97, y + d, z + h * 0.84, flat(page, 0.9))
    g.box(x, y, z + h * 0.84, x + w, y + d, z + h, c)
    g.box(x, y + d * 0.96, z, x + w, y + d, z + h, c)


@item(2, 2)
def bookshop(g, k):
    """Księgarnia: wysokie witryny z regałami w środku i stos wielkich książek na dachu."""
    lot(g, 2, 2, "pave")
    b = (1.6, 6, 22.4, 22.4)
    wall, fr = mat("brick", "#8d5a47"), flat("#25312f", 0.4)

    def side(W):
        if W.side not in "SE":
            return W.quad(0, 0, W.w, 9.6, wall)
        n = max(3, round(W.w / 4.4))
        bw = W.w / n
        for i in range(n):
            u = i * bw
            W.hole(u, 0, u + bw, 9.6, u + 0.5, 0.5, u + bw - 0.5, 8.2, wall, 0.5, fr)
            W.pane(u + 0.5, 0.5, u + bw - 0.5, 8.2, 0.5, fr, 2, 3, mat("glass", "#e8c98a", 2))
            for q, z in enumerate((1.3, 2.6, 5.4, 6.7)):  # grzbiety książek za szybą
                x = u + 0.75
                while x < u + bw - 1.0:
                    w = g.r.uniform(0.16, 0.34)
                    W.slab(x, z, x + w, z + g.r.uniform(0.7, 1.05), -0.4, flat(g.r.choice(["#c0392b", "#2f5f8f", "#e0b040", "#3f7a55", "#efe6d2", "#7a3f6a"]), 0.6), -0.48)
                    x += w + 0.03
        W.slab(0, 4.0, W.w, 5.0, 0.9, key())
    walls(g, b, 0, side)
    cornice(g, b, 9.7, mat("stone", "#d9cfba"), 0.5, 0.7)
    flat_roof(g, b, 10, mat("stone", "#d9cfba"), 0.8)
    sign(Wall(g, b, "S"), 4.6, 8.2, 16.2, 10.6, 0.7)
    x, y, z = 9.0, 13, 10.1
    for i, (c, turn) in enumerate(((KEY, 0), ("#e8b23a", 1.1), ("#2f6f8f", -0.7), (KEY, 0.5))):
        book(g, x + turn, y - turn * 0.5, z, 8.4 - i * 0.7, 6.0 - i * 0.4, 1.5, c)
        z += 1.52
    rooftop(g, (2.4, 14, 8, 22), 10, 1.0)
    for i in range(3):  # wózki z przecenioną książką
        px = 3.2 + i * 3.1
        g.box(px, 3.4, 0.5, px + 2.2, 4.6, 1.15, mat("wood", "#8a6238"))
        for j in range(8):
            g.box(px + 0.12 + j * 0.25, 3.55, 1.1, px + 0.32 + j * 0.25, 4.45, 1.5 + 0.12 * (j % 3), flat(["#c0392b", "#2f5f8f", "#e0b040", "#3f7a55"][(i + j) % 4], 0.6))
    g.model("sandwich-board-sign", 14.6, 3.6, 10, 1.7)
    for x in (18, 21.6):
        tree(g, x, 2.6, 5.2, "linden")


@item(2, 2)
def toyshop(g, k):
    """Sklep z zabawkami: kolorowe wieże z klocków, wielki miś i rakieta na dachu."""
    from goods import ball
    lot(g, 2, 2, "pave")
    b = (3, 7, 21.4, 22)
    wall, fr = mat("plaster", "#f3e2b4"), flat("#ffffff", 0.45)
    hues = ["#e0483a", "#f0bd2e", "#3a86c8", "#48a860"]

    def side(W):
        if W.side in "SE":
            W.shop(0, 5.2, [KEY], frame="#f7f4ea", bay=4.6, awning=1, wall=wall)
        else:
            W.quad(0, 0, W.w, 5.2, wall)
        W.quad(0, 5.2, W.w, 8.4, wall)
        n = int(W.w / 2.6)
        for i in range(n):  # kolorowe kółka i kwadraty na fryzie
            u = W.w * (i + 0.5) / n
            W.slab(u - 0.7, 6.1, u + 0.7, 7.5, 0.12, flat(hues[i % 4], 0.45))
            W.slab(u - 0.32, 6.5, u + 0.32, 7.1, 0.18, fr)
    walls(g, b, 0, side)
    flat_roof(g, b, 8.4, flat(hues[0], 0.5), 0.7)
    for (x, y), top in (((2.2, 6.2), 4), ((19.4, 6.2), 4), ((19.4, 20.2), 5)):  # wieże z klocków w narożnikach
        for i in range(top):
            c = flat([KEY, hues[1], hues[2], hues[3], hues[0]][i % 5], 0.4)
            g.box(x, y, i * 2.9, x + 2.9, y + 2.9, i * 2.9 + 2.8, c)
            g.box(x + 0.6, y - 0.05, i * 2.9 + 0.6, x + 2.3, y + 2.95, i * 2.9 + 2.2, fr)
            g.box(x - 0.05, y + 0.6, i * 2.9 + 0.6, x + 2.95, y + 2.3, i * 2.9 + 2.2, fr)
        z = top * 2.9
        g.cyl(x + 1.45, y + 1.45, z, z + 3.0, 2.3, flat(KEY if top == 4 else hues[1], 0.5), 0.05, 20)
    fur, light = flat("#b07a45", 0.95), flat("#ecd0a2", 0.95)
    x, y, z = 11.6, 12.5, 8.6
    ball(g, x, y, z + 2.3, 2.5, fur, 26)
    ball(g, x, y - 1.5, z + 2.2, 1.5, light, 22)
    ball(g, x, y - 0.2, z + 6.1, 2.0, fur, 26)
    ball(g, x, y - 1.8, z + 5.7, 0.9, light, 18)
    ball(g, x, y - 2.6, z + 6.0, 0.3, flat("#2b2320", 0.3), 12)
    for s in (-1, 1):
        ball(g, x + s * 1.5, y, z + 7.7, 0.8, fur, 18, 0.6)
        ball(g, x + s * 0.75, y - 1.85, z + 6.7, 0.24, flat("#2b2320", 0.2), 10)
        ball(g, x + s * 2.4, y - 0.9, z + 3.2, 0.95, fur, 18, 0.9, 1.4)
        ball(g, x + s * 1.5, y - 2.4, z + 0.9, 1.05, fur, 18, 1.2, 0.9)
    g.box(x - 1.0, y - 2.1, z + 4.0, x + 1.0, y - 1.3, z + 4.7, key())
    sign(Wall(g, b, "S"), 4.4, 5.6, 14, 8.2, 0.5)
    for i in range(4):
        g.cyl(5 + i * 3.6, 3, 0, 0.9, 0.45, flat(hues[i], 0.4), n=14)
        ball(g, 5 + i * 3.6, 3, 1.4, 0.6, flat(hues[(i + 1) % 4], 0.35), 14)
    for x in (1.2, 22.8):
        tree(g, x, 2.6, 4.8)


@item(2, 2)
def restaurant(g, k):
    """Restauracja: kamieniczka z ogródkiem, parasole w barwach firmy i pergola."""
    lot(g, 2, 2, "pave")
    b = (2, 11, 22, 22.4)
    wall, trim = mat("plaster", "#e7cfa6"), mat("stone", "#d9cfba")
    wood = mat("wood", "#7a5232")
    fr = flat("#4a3a2c", 0.5)
    walls(g, b, 0, lambda W: W.shop(0, 4.6, [KEY], frame="#4a3a2c", bay=5, awning=1, wall=wall) if W.side in "SE" else W.quad(0, 0, W.w, 4.6, wall))
    walls(g, b, 4.6, lambda W: W.windows(4.6, 3.6, 1, 2.8, wall, flat(FRAME, 0.6), (1.3, 1.9), trim=trim))
    cornice(g, b, 8.3, trim, 0.4, 0.5)
    hip(g, b, 8.5, 3.6, mat("tiles", "#a34e34"), 0.6)
    g.box(16.8, 18, 9, 18.2, 19.4, 14.2, mat("brick", "#8c5742"))
    sign(Wall(g, b, "S"), 5.4, 5.2, 14.6, 7.6, 0.5)
    g.box(1.4, 1.4, 0, 22.6, 10.4, 0.22, wood)  # taras
    for x0, y0, x1, y1 in ((1.4, 1.2, 9.6, 1.9), (14.2, 1.2, 22.6, 1.9), (22.0, 1.9, 22.7, 10.4)):
        g.box(x0, y0, 0.2, x1, y1, 1.0, wood, mat("grass", "#5d8a3c"))
        n = int(max(x1 - x0, y1 - y0) / 1.1)
        for i in range(n):
            t = (i + 0.5) / n
            bush(g, x0 + (x1 - x0) * t if x1 - x0 > 1 else (x0 + x1) / 2, y0 + (y1 - y0) * t if y1 - y0 > 1 else (y0 + y1) / 2, 0.95)
    for x, y in ((4.6, 4.6), (4.6, 8.4), (9.4, 6.4), (15.2, 6.4), (19.4, 4.6), (19.4, 8.4)):
        g.model("bistro-table", x, y, 0, 1.5, 0.22)
        for i in range(4):
            a = math.pi / 4 + i * math.pi / 2
            g.model("bistro-chair", x + 1.05 * math.cos(a), y + 1.05 * math.sin(a), math.degrees(a) - 90, 1.35, 0.22)
        n = 8
        g.cyl(x, y, 0.2, 3.9, 0.07, fr, n=8)
        for i in range(n):  # czasza na przemian w dwóch kolorach
            a, c = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
            p, q = [(x + 1.95 * math.cos(t), y + 1.95 * math.sin(t), 3.1) for t in (a, c)]
            m = key(0.8) if i % 2 else flat("#f5efe0", 0.8)
            g.quad([p, q, (x, y, 4.0), (x, y, 4.0)][:3] + [(x + 1e-3, y, 4.0)], m)
            g.quad([(p[0], p[1], 2.8), (q[0], q[1], 2.8), q, p], m)
    g.model("sandwich-board-sign", 12, 1.6, 0, 1.6)


@item(2, 2)
def hotel(g, k):
    """Hotel: wysoki, z balkonami, podjazdem pod daszkiem, basenem na tarasie i napisem na dachu."""
    lot(g, 2, 2, "pave")
    cream, white = mat("plaster", "#efe4cc"), flat("#f8f5ec", 0.5)
    base, t = (1.6, 6.4, 22.4, 22.6), (2.6, 10.4, 21.4, 22)
    walls(g, base, 0, lambda W: W.shop(0, 5, [KEY], frame="#8a6a3a", bay=4.6, awning=0, wall=mat("stone", "#cdbfa2")))
    cornice(g, base, 5.1, white, 0.4, 0.5)
    flat_roof(g, base, 5.2, white, 0.5, mat("pave", "#d9ccb0"))
    floors, fh = 8, 3.3
    top = 5.2 + floors * fh

    def side(W):
        W.windows(5.2, fh, floors, 3.1, cream, flat(FRAME, 0.6), (1.7, 2.2), 0.35, 0.25)
        if W.side in "SE":
            n = max(1, round(W.w / 3.1))
            bw = W.w / n
            for f in range(floors):
                z = 5.2 + f * fh
                for i in range(n):
                    W.slab(i * bw + 0.3, z, (i + 1) * bw - 0.3, z + 0.18, 1.15, white)
                    W.slab(i * bw + 0.3, z + 0.18, (i + 1) * bw - 0.3, z + 1.05, 1.15, mat("glass", "#7fb0c0", 2), 1.08)
                    W.slab(i * bw + 0.3, z + 1.05, (i + 1) * bw - 0.3, z + 1.13, 1.2, white, 1.02)
    walls(g, t, 5.2, side)
    cornice(g, t, top + 0.1, white, 0.9, 0.6)
    flat_roof(g, t, top + 0.4, white, 0.9)
    p = (6, 14, 18, 20)
    walls(g, p, top + 0.4, lambda W: (W.quad(0, top + 0.4, W.w, top + 4.4, white), sign(W, 0.5, top + 0.9, W.w - 0.5, top + 4.0, 0.4)))
    flat_roof(g, p, top + 4.4, white, 0.4)
    for i in range(5):  # gwiazdki nad szyldem
        x = 8.4 + i * 1.8
        g.cyl(x, 14.2, top + 5.0, top + 5.9, 0.5, flat("#f0c040", 0.3, 0.4), 0.05, 5)
    g.box(8, 1.6, 4.2, 16, 6.6, 4.8, key())  # daszek nad podjazdem
    g.box(8.3, 1.5, 4.32, 15.7, 1.62, 4.68, flat("#fff3cf", 0.4))
    for x in (8.5, 15.5):
        for y in (2.1, 5.8):
            g.cyl(x, y, 0, 4.2, 0.22, flat("#c9a45a", 0.3, 0.6), n=12)
    g.box(10.4, 1.4, 0.02, 13.6, 6.4, 0.08, flat("#a5262a", 0.9))
    g.model("town-car", 12, 3.3, 90, 1, 0.08, "#24272b")
    g.model("brass-luggage-cart", 16.9, 5.2, 90, 1.4)
    for x in (2.6, 5.2, 18.8, 21.4):
        flag(g, x, 1.5, 0, 7.4)
    for x in (3.6, 6.6, 18.4, 21.4):
        g.box(x - 0.6, 4.6, 0, x + 0.6, 5.8, 0.8, mat("stone", "#cdbfa2"))
        bush(g, x, 5.2, 1.8)


def bales(g, x0, y0, nx, ny, layers, c="#efece2"):
    """Bele papieru albo kartony ułożone w równy stos."""
    for z in range(layers):
        for i in range(nx - z):
            for j in range(ny):
                x, y = x0 + (i + z / 2) * 2.1, y0 + j * 1.9
                g.box(x, y, z * 1.5, x + 2.0, y + 1.8, z * 1.5 + 1.45, flat(c, 0.9))
                g.box(x + 0.9, y - 0.02, z * 1.5, x + 1.1, y + 1.82, z * 1.5 + 1.47, flat("#6b7a80", 0.5))


def reel(g, x, y, z, q, w, c="#f4f1e6"):
    """Rola papieru na boku, oś w stronę y."""
    n = 22
    pts = [(x + q * math.cos(2 * math.pi * i / n), z + q + q * math.sin(2 * math.pi * i / n)) for i in range(n)]
    for i in range(n):
        a, b = pts[i], pts[(i + 1) % n]
        g.quad([(a[0], y + w, a[1]), (b[0], y + w, b[1]), (b[0], y, b[1]), (a[0], y, a[1])], flat(c, 0.85))
        for yy in (y, y + w):
            g.quad([(a[0], yy, a[1]), (b[0], yy, b[1]), (x, yy, z + q), (x + 1e-3, yy, z + q)], flat("#ddd6c4", 0.9))
    for yy in (y - 0.03, y + w + 0.03):
        g.box(x - q * 0.16, yy - 0.02, z + q * 0.84, x + q * 0.16, yy + 0.02, z + q * 1.16, flat("#7a5a3a", 0.8))


@item(3, 3)
def papermill(g, k):
    """Papiernia: stosy kłód, warniki, komin i długa hala maszyny papierniczej z rolami przed bramą."""
    lot(g, 3, 3, "asphalt")
    driveway(g, 3)
    wall = mat("siding", "#cfd8d2")
    hall(g, (2.6, 20, 33.4, 33.4), 8.5, wall, mat("seam", "#5f8278", 0.5), "gable")
    Wall(g, (2.6, 20, 33.4, 33.4), "S").slab(0, 7.3, 30.8, 8.2, 0.12, key())
    o = (2.6, 13, 12.4, 20)
    walls(g, o, 0, lambda W: W.windows(0, 3.6, 3, 2.8, mat("plaster", "#ece6d6"), flat("#3a4046", 0.5), (1.8, 1.8), 0.9, 0.2))
    flat_roof(g, o, 10.8, mat("plaster", "#ece6d6"), 0.6)
    sign(Wall(g, o, "S"), 1.4, 8.4, 8.4, 10.6, 0.3)
    steel = flat("#b9c3c6", 0.3, 0.6)
    for x, h in ((22, 17), (26.4, 17), (30.8, 14)):  # warniki
        g.cyl(x, 17, 0, h, 1.8, steel, n=22)
        g.cyl(x, 17, h, h + 1.3, 1.8, steel, 0.4, 22)
        for z in (4, 8, 12):
            g.cyl(x, 17, z, z + 0.3, 1.95, flat("#7f8d92", 0.4, 0.5), n=22)
    g.beam((22, 17, 15.4), (30.8, 17, 12.6), 0.6, steel)
    stack(g, 31.4, 30.4, 25, 1.1)
    for z in range(4):  # kłody pod ścianą
        for i in range(6 - z):
            y = 8.4 + (i + z / 2) * 1.12
            n = 10
            c = [(y + 0.55 * math.cos(2 * math.pi * q / n), 0.55 + z * 0.95 + 0.55 * math.sin(2 * math.pi * q / n)) for q in range(n)]
            for q in range(n):
                a, b = c[q], c[(q + 1) % n]
                g.quad([(24.4, a[0], a[1]), (24.4, b[0], b[1]), (33.8, b[0], b[1]), (33.8, a[0], a[1])], mat("wood", "#7a5a3c"))
                for x in (24.4, 33.8):
                    g.quad([(x, a[0], a[1]), (x, b[0], b[1]), (x, y, 0.55 + z * 0.95), (x, y + 1e-3, 0.55 + z * 0.95)], flat("#d8b98a", 0.9))
    for i in range(4):
        reel(g, 15.0 + (i % 2) * 2.7, 13.4 + (i // 2) * 2.9, 0, 1.25, 2.4)
    reel(g, 16.35, 13.4, 2.2, 1.25, 2.4)
    parking(g, 2, 7.8, 12.4, 12.6, 0.7)
    for x, y in ((1.3, 14.5), (1.3, 18.5), (34.8, 18)):
        tree(g, x, y, 5.6)
    yard_edge(g, 3, 3)


@item(3, 3)
def printer(g, k):
    """Drukarnia: jasna hala z pasem okien, biuro ze szkła, role papieru i palety gotowych książek."""
    lot(g, 3, 3, "asphalt")
    driveway(g, 3)
    white, fr = mat("seam", "#e9e6de", 1.1), flat("#39434a", 0.4)
    b = (2.6, 15, 33.4, 33.4)

    def side(W):
        W.quad(0, 0, W.w, 9.4, white)
        if W.side in "SE":
            n = int(W.w / 2.2)
            for i in range(n):
                a = 0.6 + (W.w - 1.2) * i / n
                W.pane(a, 5.6, a + (W.w - 1.2) / n, 7.6, -0.08, fr, 1, 2, mat("glass", "#6d9aa8", 2))
            W.slab(0, 8.1, W.w, 9.1, 0.12, key())
            for i in range(3 if W.side == "S" else 2):  # bramy rozładunku
                u = W.w * (0.42 + 0.2 * i) if W.side == "S" else 3 + i * 7
                W.slab(u, 0, u + 4, 4.2, 0.1, mat("seam", "#8f989c", 0.4))
        for i, c in enumerate(("#29a8d8", "#d83a8a", "#f0c62e", "#2b2e33")):  # cztery farby druku
            W.slab(1 + i * 1.5, 1.2, 2.2 + i * 1.5, 4.6, 0.1, flat(c, 0.5))
    walls(g, b, 0, side)
    flat_roof(g, b, 9.4, white, 0.8)
    rooftop(g, b, 9.4, 1.7, True)
    o = (3.4, 8.4, 14, 15)
    walls(g, o, 0, lambda W: W.curtain(0, 11.4, mat("curtain", "#28505f", "#b5d3dc"), fr, 3.7, 1.7, 0.15))
    flat_roof(g, o, 11.4, fr, 0.7)
    sign(Wall(g, o, "S"), 1.2, 8.6, 9.4, 10.9, 0.4)
    book(g, 5.4, 9.6, 12.2, 6.4, 4.4, 1.3, KEY)
    book(g, 5.8, 9.9, 13.5, 5.6, 4.0, 1.2, "#e8b23a")
    for i in range(3):
        reel(g, 17.4 + i * 2.7, 11.6, 0, 1.25, 2.4)
    for i in range(2):
        reel(g, 18.75 + i * 2.7, 11.6, 2.2, 1.25, 2.4)
    bales(g, 26.4, 10.4, 3, 2, 2, "#c79a63")
    for x, y in ((1.5, 9), (1.5, 13), (34.8, 9)):
        tree(g, x, y, 5.6)
    yard_edge(g, 3, 3)


@item(2, 2)
def sportshop(g, k):
    """Sklep sportowy: łukowy dach, ścianka wspinaczkowa, a przed wejściem kajaki, namiot i hulajnogi."""
    lot(g, 2, 2, "pave")
    b = (2, 9, 22.2, 22.4)
    white, fr = mat("seam", "#eef0ee", 1.2), flat("#2f383d", 0.4)

    def side(W):
        if W.side in "SE":
            n = max(3, round(W.w / 3.2))
            for i in range(n):
                W.pane(W.w * i / n, 0.2, W.w * (i + 1) / n, 5.6, 0.12, fr, 1, 2, mat("glass", "#5d8696", 2))
        else:
            W.quad(0, 0, W.w, 5.6, white)
        W.slab(0, 5.6, W.w, 7.4, 0.35, key())
    walls(g, b, 0, side)
    n, x0, x1 = 16, b[0] - 0.4, b[2] + 0.4
    arc = [(x0 + (x1 - x0) * i / n, 7.4 + 3.6 * math.sin(math.pi * i / n)) for i in range(n + 1)]
    roof = mat("seam", "#4f7f8f", 0.8)
    for (xa, za), (xb, zb) in zip(arc, arc[1:]):
        g.quad([(xa, b[1] - 0.8, za), (xb, b[1] - 0.8, zb), (xb, b[3] + 0.4, zb), (xa, b[3] + 0.4, za)], roof)
        for y in (b[1], b[3]):
            g.quad([(xa, y, 7.4), (xb, y, 7.4), (xb, y, zb), (xa, y, za)], mat("glass", "#5d8696", 2) if y == b[1] else white)
        g.beam((xa, b[1] - 0.8, za), (xb, b[1] - 0.8, zb), 0.3, key())
    sign(Wall(g, b, "S"), 5.2, 5.2, 15, 7.9, 0.8)
    g.box(18.2, 7.2, 0, 22, 9, 12.4, flat("#d9c39a", 0.8))  # ścianka wspinaczkowa
    for i in range(34):
        u, z = g.r.uniform(18.5, 21.7), g.r.uniform(0.6, 12)
        g.box(u - 0.17, 7.0, z - 0.14, u + 0.17, 7.2, z + 0.14, flat(g.r.choice(["#d8463a", "#2f7fc0", "#f0bd2e", "#48a860"]), 0.5))
        v, z = g.r.uniform(7.4, 8.8), g.r.uniform(0.6, 12)
        g.box(22, v - 0.17, z - 0.14, 22.2, v + 0.17, z + 0.14, flat(g.r.choice(["#d8463a", "#2f7fc0", "#f0bd2e", "#48a860"]), 0.5))
    for i, c in enumerate(("#e0a526", "#c8322b", "#2a7f9e")):
        g.model("lake-kayak", 3.4 + i * 1.7, 4.4, 0, 1.5, 0.35, c)
    for y in (3.2, 5.8):
        g.box(2.4, y - 0.12, 0, 8, y + 0.12, 0.4, mat("wood", "#8a6238"))
    g.box(9.6, 1.4, 0, 14.8, 6.6, 0.08, mat("grass", "#6f9a48"))
    g.model("canvas-ridge-tent", 12.2, 4, 20, 1.45, 0.06, KEY)
    for i in range(4):
        g.model("scooter", 16.4 + i * 1.2, 3, 80, 1.7, 0, ["#3d8b57", "#c8322b", "#e0a526", "#2a7f9e"][i])
    for x in (15.8, 22.6):
        tree(g, x, 5.4 if x < 20 else 1.6, 4.8)


@item(3, 3)
def sportworks(g, k):
    """Fabryka sprzętu sportowego: hala z szedowym dachem, regał z kajakami i plac prób."""
    lot(g, 3, 3, "asphalt")
    driveway(g, 3)
    wall = mat("seam", "#dfe5e2", 1.0)
    b = (2.6, 17, 33.4, 33.4)
    hall(g, b, 8, wall, mat("seam", "#4f7f8f", 0.6), "saw")
    Wall(g, b, "S").slab(0, 6.9, 30.8, 7.8, 0.14, key())
    Wall(g, b, "E").slab(0, 6.9, 16.4, 7.8, 0.14, key())
    o = (2.6, 9, 12, 17)
    walls(g, o, 0, lambda W: W.curtain(0, 7.6, mat("curtain", "#2b5260", "#b8d6de"), flat("#39434a", 0.4), 3.7, 1.6, 0.15))
    flat_roof(g, o, 7.6, wall, 0.6)
    sign(Wall(g, o, "S"), 1.0, 5.2, 8.4, 7.4, 0.35)
    c = ["#e0a526", "#c8322b", "#2a7f9e", "#3d8b57"]
    for x in (15, 21.4):  # regał z kajakami
        for y in (10.4, 14.2):
            g.box(x - 0.12, y - 0.12, 0, x + 0.12, y + 0.12, 4.6, flat("#3a4046", 0.5))
        for z in (0.5, 1.9, 3.3):
            g.box(x - 0.1, 10.4, z - 0.14, x + 0.1, 14.2, z, flat("#dd7f26", 0.5))
    for i in range(9):
        g.model("lake-kayak", 18.2, 11 + (i % 3) * 1.35, 90, 1.7, (0.5, 1.9, 3.3)[i // 3], c[(i * 3 + i // 3) % 4])
    g.box(24.2, 8.4, 0, 34, 16, 0.08, mat("grass", "#6f9a48"))
    g.model("dome-tent", 27, 13, 0, 1.25, 0.06, KEY)
    g.model("canvas-ridge-tent", 31.4, 12.2, 15, 1.15, 0.06, KEY)
    for i in range(4):
        g.model("scooter", 25.4 + i * 1.2, 9.4, 80, 1.6, 0.06, c[i])
    for x, y in ((34.6, 8.6), (1.4, 8.6), (1.4, 15)):
        tree(g, x, y, 5.2)
    yard_edge(g, 3, 3)
