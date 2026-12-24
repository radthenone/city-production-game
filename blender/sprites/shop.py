"""Wyposażenie sklepów i salonu: gondole z towarem w trzech stopniach zapełnienia, lodówki, ekrany, auta, kasy.

Każda funkcja dostaje siatkę `g` i zapełnienie `fill`: 1 = pełno, 0.5 = przebrane, 0 = puste półki. Przód patrzy na -Y,
a wyspy mają towar z obu stron, bo w sali ogląda się je i od tyłu.
"""
import math

import bpy

from kit import lin, mat

KEY = "#e000e0"
SHELVES, PLAIN = {}, {}


def flat(c, rough=0.6, metal=0.0):
    return mat("flat", c, rough, metal)


def glow(c, power=1.6):
    name = f"glow{c}{power}"
    m = bpy.data.materials.get(name)
    if not m:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = b.inputs["Emission Color"].default_value = lin(c)
        b.inputs["Emission Strength"].default_value = power
    return m


def clear(c="#cfe6ee", alpha=0.16):
    """Szyba: prawie przezroczysta, z połyskiem."""
    name = f"clear{c}{alpha}"
    m = bpy.data.materials.get(name)
    if not m:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = lin(c)
        b.inputs["Roughness"].default_value = 0.05
        b.inputs["Alpha"].default_value = alpha
    return m


def shelf(w, d):
    def deco(fn):
        SHELVES[fn.__name__] = (w, d, fn)
        return fn
    return deco


def thing(w, d):
    def deco(fn):
        PLAIN[fn.__name__] = (w, d, fn)
        return fn
    return deco


def ball(g, x, y, z, q, m, n=8, sz=1.0):
    for a in range(5):
        t0, t1 = math.pi * a / 5, math.pi * (a + 1) / 5
        for k in range(n):
            p0, p1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
            p = lambda t, f: (x + q * math.sin(t) * math.cos(f), y + q * math.sin(t) * math.sin(f), z + q * sz * math.cos(t))
            g.quad([p(t1, p0), p(t1, p1), p(t0, p1), p(t0, p0)], m)


# --- towar na półce --------------------------------------------------------------------------
def carton(g, x, y, z, w, d, h, c, c2, sg):
    """Pudełko z nadrukiem od strony klienta (sg: -1 przód, 1 tył)."""
    g.box(x, y, z, x + w, y + d, z + h, flat(c, 0.45))
    f = y - 0.004 if sg < 0 else y + d + 0.004
    lo, hi = min(f, y + d / 2), max(f, y + d / 2)
    g.box(x + w * 0.12, lo, z + h * 0.3, x + w * 0.88, hi, z + h * 0.66, flat(c2, 0.5))


def bottle(g, x, y, z, q, h, c, cap, label="#f6f4ee", n=9):
    b = flat(c, 0.22)
    g.cyl(x, y, z, z + h * 0.68, q, b, n=n)
    g.cyl(x, y, z + h * 0.68, z + h * 0.85, q, b, q * 0.4, n)
    g.cyl(x, y, z + h * 0.85, z + h, q * 0.42, flat(cap, 0.4), n=n)
    g.cyl(x, y, z + h * 0.2, z + h * 0.52, q * 1.03, flat(label, 0.5), n=n)


def can(g, x, y, z, q, h, c, top="#c9cfd2", n=9):
    g.cyl(x, y, z, z + h, q, flat(c, 0.35), n=n, top=flat(top, 0.3, 0.6))
    g.cyl(x, y, z + h * 0.35, z + h * 0.65, q * 1.03, flat("#f4f0e4", 0.5), n=n)


def facings(g, x0, x1, y0, y1, z, room, fill, sg, make, width):
    """Rząd towarów obok siebie; po dwa lub trzy takie same, a im mniej towaru, tym więcej dziur."""
    r = g.r
    x, look, left = x0, None, 0
    while x + width <= x1 + 1e-6:
        if left == 0:
            look, left = r.random(), r.choice([2, 3, 3, 4])
        left -= 1
        rows = max(1, int((y1 - y0) / (width * 1.05)))
        for k in range(rows):
            near = k if sg < 0 else rows - 1 - k  # 0 = przy kliencie
            gone = 0 if fill >= 1 else (0.75 if near == 0 else 0.35 if near == 1 else 0.12)
            if r.random() < gone:
                continue
            make(x, y0 + k * (y1 - y0) / rows, look)
        x += width * 1.06


def gondola(g, w, d, tiers, fill, rows, header, back="#e9ebea", steel="#f3f4f3", both=True, sign=None):
    """Regał sklepowy: cokół, perforowane plecy, półki z listwą cenową. `rows` to funkcje układające towar na kolejnych półkach."""
    r = g.r
    mid = d / 2 if both else d - 0.06
    s = flat(steel, 0.4)
    top = tiers[-1] + 0.44
    g.box(0.03, mid - 0.025, 0.1, w - 0.03, mid + 0.025, top, flat(back, 0.6))
    for x in (0.0, w - 0.03):
        g.box(x, 0.05 if both else 0.09, 0, x + 0.03, d - 0.05 if both else d - 0.02, 0.16, s)
        g.box(x, mid - 0.035, 0, x + 0.03, mid + 0.035, top + 0.02, s)
    for sg in ((-1, 1) if both else (-1,)):
        for i, z in enumerate(tiers):
            deep = (mid - 0.05) - i * 0.05 - (0.05 if both else 0.08)
            a, b = (mid - 0.03 - deep, mid - 0.03) if sg < 0 else (mid + 0.03, mid + 0.03 + deep)
            g.box(0.02, a, z - 0.025, w - 0.02, b, z, s)
            if i == 0:
                g.box(0.03, a + 0.03 if sg < 0 else a, 0, w - 0.03, b if sg < 0 else b - 0.03, z - 0.03, flat("#3b4146", 0.6))
            f = a if sg < 0 else b
            g.box(0.02, min(f, f + sg * 0.012), z - 0.05, w - 0.02, max(f, f + sg * 0.012), z + 0.012, flat("#fbfbf8", 0.5))
            for k in range(int(w / 0.22)):  # cenówki
                x = 0.08 + k * 0.22 + r.uniform(0, 0.05)
                promo = r.random() < 0.18
                q = f + sg * 0.016
                g.box(x, min(f, q), z - 0.045, x + 0.075, max(f, q), z + 0.005, flat("#e8c832" if promo else "#dfe6ea", 0.5))
            if fill <= 0:
                continue
            room = (tiers[i + 1] - z if i + 1 < len(tiers) else 0.42) - 0.06
            rows[i % len(rows)](0.05, w - 0.05, a + 0.02, b - 0.02, z, room, sg)
    if header:
        g.box(0.02, mid - 0.03, top, w - 0.02, mid + 0.03, top + 0.2, flat(KEY, 0.5))
        for sg in ((-1, 1) if both else (-1,)):
            f = mid + sg * 0.031
            g.box(w * 0.5 - 0.34, min(f, f + sg * 0.004), top + 0.05, w * 0.5 + 0.34, max(f, f + sg * 0.004), top + 0.15, flat("#ffffff", 0.5))
    return top


def pick(look, options):
    return options[int(look * len(options)) % len(options)]


# --- spożywcze -------------------------------------------------------------------------------
@shelf(2, 1)
def bread(g, fill):
    """Piekarnia: szklana lada z ciastkami, za nią kosze z bochenkami i bagietkami."""
    r = g.r
    oak, dark = mat("wood", "#c39a66"), mat("wood", "#6e4c30")
    g.box(0.02, 0.9, 0, 1.98, 0.98, 1.78, dark)
    for x in (0.02, 1.93):
        g.box(x, 0.5, 0, x + 0.05, 0.92, 1.78, oak)
    # lada
    g.box(0.02, 0.08, 0, 1.98, 0.5, 0.62, oak)
    for k in range(9):
        g.box(0.06 + k * 0.215, 0.07, 0.04, 0.2 + k * 0.215, 0.085, 0.58, mat("wood", "#b0864f"))
    g.box(0.02, 0.05, 0.6, 1.98, 0.52, 0.64, flat("#f1eee6", 0.3))
    g.box(0.03, 0.06, 0.64, 1.97, 0.075, 0.9, clear())
    g.box(0.03, 0.06, 0.9, 1.97, 0.4, 0.915, clear())
    for x in (0.02, 1.965):
        g.box(x, 0.06, 0.64, x + 0.015, 0.44, 0.9, clear())
    g.box(0.05, 0.4, 0.86, 1.95, 0.42, 0.88, glow("#ffd9a0", 3))
    if fill > 0:
        for tray in range(4):
            x0 = 0.08 + tray * 0.475
            g.box(x0, 0.12, 0.645, x0 + 0.42, 0.4, 0.66, flat("#d8dcdd", 0.25, 0.7))
            for i in range(4):
                for j in range(3):
                    if fill < 1 and r.random() < 0.55:
                        continue
                    x, y = x0 + 0.06 + i * 0.1, 0.17 + j * 0.09
                    c = ["#c98a3f", "#7a4526", "#e6c98a", "#d9a24a"][tray]
                    ball(g, x, y, 0.685, 0.04, flat(c, 0.5), 8, 0.7)
                    if tray in (1, 2):
                        ball(g, x, y, 0.707, 0.022, flat("#d8405a" if tray == 1 else "#fff4e0", 0.4), 6)
    # półki z koszami
    for i, z in enumerate((0.78, 1.26)):
        g.box(0.05, 0.5, z - 0.03, 1.95, 0.92, z, oak)
        for k in range(3):
            x0 = 0.09 + k * 0.62
            wick = mat("wood", "#a9793f")
            for a in ((x0, 0.52, x0 + 0.57, 0.54), (x0, 0.86, x0 + 0.57, 0.88), (x0, 0.52, x0 + 0.02, 0.88), (x0 + 0.55, 0.52, x0 + 0.57, 0.88)):
                g.box(a[0], a[1], z, a[2], a[3], z + 0.13, wick)
            g.box(x0 + 0.02, 0.54, z, x0 + 0.55, 0.86, z + 0.04, flat("#e9dcc0", 0.9))
            if fill <= 0:
                continue
            if (i + k) % 3 == 1:
                for b in range(9 if fill >= 1 else 3):  # bagietki na stojąco
                    x, y = x0 + 0.07 + (b % 5) * 0.1, 0.62 + (b // 5) * 0.12
                    tip = (x + r.uniform(-0.05, 0.05), y + r.uniform(-0.03, 0.05), z + 0.42)
                    g.beam((x, y, z + 0.03), tip, 0.055, flat(r.choice(["#c98a45", "#b9783a", "#d49a55"]), 0.7))
            else:
                for n in range(7 if fill >= 1 else 2):
                    g.model("bread-loaf", x0 + 0.14 + (n % 3) * 0.14 + (0.07 if n > 5 else 0), 0.62 + (n // 3 % 2) * 0.15, r.choice([0, 90]) + r.uniform(-15, 15), 1.15, z + 0.06 + (0.1 if n > 5 else 0))
    g.box(0.1, 0.885, 1.5, 1.9, 0.9, 1.74, flat("#2b2622", 0.9))  # tablica z cenami
    for k in range(3):
        for j in range(3):
            g.box(0.2 + k * 0.58, 0.88, 1.54 + j * 0.06, 0.2 + k * 0.58 + r.uniform(0.2, 0.4), 0.886, 1.56 + j * 0.06, flat("#e9e3d2", 0.8))
    g.box(0.0, 0.86, 1.78, 2.0, 0.99, 1.85, flat(KEY, 0.5))


@shelf(2, 1)
def milk(g, fill):
    """Otwarta lada chłodnicza z nabiałem, podświetlona od góry."""
    r = g.r
    body, steel, inner = flat("#eceeed", 0.35), flat("#c6ccd0", 0.3, 0.7), flat("#f4f9fb", 0.4)
    g.box(0.0, 0.9, 0, 2.0, 0.99, 1.98, body)
    for x in (0.0, 1.95):
        g.box(x, 0.3, 0, x + 0.05, 0.92, 1.98, body)
        g.box(x, 0.1, 0, x + 0.05, 0.3, 0.52, body)
    g.box(0.0, 0.08, 0, 2.0, 0.9, 0.3, body)
    g.box(0.0, 0.07, 0.06, 2.0, 0.085, 0.2, flat("#4a5257", 0.5))
    for k in range(12):
        g.box(0.1 + k * 0.155, 0.065, 0.08, 0.2 + k * 0.155, 0.075, 0.18, flat("#23292d", 0.6))
    g.box(0.0, 0.07, 0.3, 2.0, 0.1, 0.5, clear("#cfe6ee", 0.14))
    g.box(0.0, 0.08, 0.5, 2.0, 0.11, 0.515, steel)
    g.box(0.05, 0.88, 0.3, 1.95, 0.905, 1.86, glow("#e9f6fb", 0.35))
    g.box(0.0, 0.34, 1.84, 2.0, 0.95, 2.0, body)
    g.box(0.0, 0.33, 1.86, 2.0, 0.345, 1.98, flat(KEY, 0.45))
    g.box(0.06, 0.4, 1.825, 1.94, 0.45, 1.842, glow("#f2fbff", 6))
    lids = ["#2f6fb8", "#d8463a", "#3f9a5a", "#f0c94a", "#8a4fa8", "#58b4d8"]

    def cups(x, y, z, q, look):
        c = pick(look, lids)
        g.cyl(x + q, y + q, z, z + 0.085, q * 0.72, flat("#fafaf7", 0.4), q * 0.9, 8, flat(c, 0.35))

    def pack(x, y, z, look, h=0.23):
        c = pick(look, lids)
        g.box(x, y, z, x + 0.085, y + 0.085, z + h, flat("#fbfbf8", 0.4), flat(c, 0.4))
        g.box(x - 0.002, y - 0.002, z + h * 0.18, x + 0.087, y + 0.087, z + h * 0.55, flat(c, 0.4))

    def tier(z, y0, y1, make, wd):
        g.box(0.05, y0 - 0.02, z - 0.02, 1.95, 0.89, z, inner)
        g.box(0.05, y0 - 0.035, z - 0.04, 1.95, y0 - 0.02, z + 0.015, flat("#fbfbf8", 0.4))
        for k in range(8):
            g.box(0.1 + k * 0.235, y0 - 0.04, z - 0.033, 0.18 + k * 0.235, y0 - 0.03, z + 0.01, flat("#e8c832" if r.random() < 0.2 else "#d8e2e8", 0.5))
        if fill > 0:
            facings(g, 0.08, 1.92, y0, y1, z, 0, fill, -1, make, wd)
    tier(0.34, 0.16, 0.86, lambda x, y, k: pack(x, y, 0.34, k), 0.095)
    tier(0.76, 0.42, 0.86, lambda x, y, k: pack(x, y, 0.76, k, 0.2), 0.095)
    tier(1.12, 0.46, 0.86, lambda x, y, k: [cups(x, y, 1.12, 0.045, k), cups(x, y, 1.205, 0.045, k)], 0.095)
    if fill > 0:
        def wedge(x, y, k):
            c = pick(k, ["#eec23f", "#f4dc86", "#e79a32", "#f8f0d8"])
            g.box(x, y, 1.47, x + 0.14, y + 0.12, 1.47 + 0.075, flat(c, 0.45))
            g.box(x + 0.02, y - 0.003, 1.485, x + 0.12, y + 0.06, 1.53, flat("#d8463a" if k < 0.5 else "#2f6fb8", 0.4))
    tier(1.47, 0.5, 0.86, wedge if fill > 0 else None, 0.15)


PRODUCE = [("#6fa83c", 0.075, 1.0), ("#d23a2a", 0.05, 0.9), ("#e8862a", 0.052, 0.95), ("#8fc25a", 0.08, 0.8), ("#e3c33a", 0.05, 1.0), ("#7a3f6a", 0.06, 1.2), ("#c0392b", 0.055, 1.0), ("#4f8a35", 0.05, 1.5)]


def crate_of(g, x0, y0, z0, w, d, tilt, look, fill, crate):
    """Skrzynka pochylona do klienta, pełna owoców albo warzyw."""
    r = g.r
    z = lambda y: z0 + (y - y0) * tilt
    e = 0.018
    for a in ((x0, y0, x0 + w, y0 + e), (x0, y0 + d - e, x0 + w, y0 + d)):
        g.quad([(a[0], a[1], z(a[1])), (a[2], a[1], z(a[1])), (a[2], a[1], z(a[1]) + 0.13), (a[0], a[1], z(a[1]) + 0.13)], crate)
        g.quad([(a[2], a[3], z(a[3])), (a[0], a[3], z(a[3])), (a[0], a[3], z(a[3]) + 0.13), (a[2], a[3], z(a[3]) + 0.13)], crate)
        g.quad([(a[0], a[1], z(a[1]) + 0.13), (a[2], a[1], z(a[1]) + 0.13), (a[2], a[3], z(a[3]) + 0.13), (a[0], a[3], z(a[3]) + 0.13)], crate)
    for a, b in ((x0, x0 + e), (x0 + w - e, x0 + w)):
        for x in (a, b):
            g.quad([(x, y0, z(y0)), (x, y0 + d, z(y0 + d)), (x, y0 + d, z(y0 + d) + 0.13), (x, y0, z(y0) + 0.13)], crate)
        g.quad([(a, y0, z(y0) + 0.13), (b, y0, z(y0) + 0.13), (b, y0 + d, z(y0 + d) + 0.13), (a, y0 + d, z(y0 + d) + 0.13)], crate)
    g.quad([(x0, y0, z(y0) + 0.02), (x0 + w, y0, z(y0) + 0.02), (x0 + w, y0 + d, z(y0 + d) + 0.02), (x0, y0 + d, z(y0 + d) + 0.02)], flat("#d9cdb0", 0.9))
    if fill <= 0:
        return
    c, q, sz = PRODUCE[look % len(PRODUCE)]
    step = q * 1.75
    nx, ny = int((w - 0.05) / step), int((d - 0.04) / step)
    for layer in range(2):
        for i in range(nx):
            for j in range(ny):
                if r.random() < (0 if fill >= 1 else 0.55 if layer == 0 else 0.92):
                    continue
                x = x0 + 0.03 + q + i * step + r.uniform(-0.012, 0.012) + layer * q * 0.5
                y = y0 + 0.025 + q + j * step + r.uniform(-0.012, 0.012)
                if x + q > x0 + w or y + q > y0 + d:
                    continue
                k = r.uniform(0.86, 1.1)
                col = "#" + "".join(f"{min(255, int(int(c[a:a + 2], 16) * k)):02x}" for a in (1, 3, 5))
                ball(g, x, y, z(y) + 0.03 + q * sz * 0.8 + layer * q * 1.2, q, flat(col, 0.45), 8, sz)
                if look % 8 in (0, 3):  # listki sałaty
                    for s in range(4):
                        t = r.uniform(0, 6.28)
                        ball(g, x + math.cos(t) * q * 0.6, y + math.sin(t) * q * 0.6, z(y) + 0.05 + q * 1.1 + layer * q * 1.2, q * 0.45, flat("#a5d06a" if s % 2 else "#5c9438", 0.6), 6, 0.6)


@shelf(2, 1)
def greens(g, fill):
    """Warzywniak: dwa piętra pochylonych skrzynek, czarna tablica i waga."""
    wood, dark = mat("wood", "#8a6238"), flat("#2a2d2c", 0.6)
    box = [mat("wood", "#c79b62"), flat("#30463a", 0.5)]
    g.box(0.03, 0.12, 0, 1.97, 0.96, 0.34, wood)
    for k in range(8):
        g.box(0.05 + k * 0.242, 0.105, 0.03, 0.27 + k * 0.242, 0.125, 0.32, mat("wood", "#a3764a"))
    g.box(0.03, 0.55, 0.34, 1.97, 0.96, 0.6, wood)
    for x in (0.03, 1.92):
        g.box(x, 0.9, 0, x + 0.05, 0.96, 1.5, dark)
    n = 0
    for row, (y0, z0) in enumerate(((0.08, 0.36), (0.5, 0.68))):
        for k in range(4):
            crate_of(g, 0.05 + k * 0.478, y0, z0, 0.46, 0.42, 0.32, n * 3 + row, fill, box[(k + row) % 2])
            g.box(0.2 + k * 0.478, y0 - 0.012, z0 + 0.03, 0.36 + k * 0.478, y0 - 0.002, z0 + 0.12, flat("#fbf7e6", 0.6))
            g.box(0.225 + k * 0.478, y0 - 0.016, z0 + 0.06, 0.335 + k * 0.478, y0 - 0.01, z0 + 0.09, flat("#c0392b", 0.6))
            n += 1
    g.box(0.0, 0.91, 1.3, 2.0, 0.95, 1.6, flat("#23382c", 0.7))
    g.box(0.0, 0.9, 1.58, 2.0, 0.96, 1.63, flat(KEY, 0.5))
    for x, c in ((0.3, "#e8862a"), (0.62, "#6fa83c"), (1.4, "#d23a2a"), (1.7, "#e3c33a")):
        g.box(x - 0.07, 0.9, 1.38, x + 0.07, 0.91, 1.52, flat(c, 0.6))
    if fill > 0:
        g.model("pineapple", 1.8, 0.8, 0, 0.7, 0.98)
        g.model("banana", 1.55, 0.78, 20, 1.3, 0.98)
        g.model("banana", 1.5, 0.84, 50, 1.3, 1.0)


@shelf(2, 1)
def spuds(g, fill):
    """Ziemniaki: worki na palecie, drewniana skrzynia do nabierania i waga."""
    r = g.r
    wood = mat("wood", "#b08a56")
    for k in range(5):
        g.box(0.06, 0.1 + k * 0.18, 0.1, 1.06, 0.2 + k * 0.18, 0.13, wood)
    for y in (0.1, 0.46, 0.82):
        g.box(0.06, y, 0, 1.06, y + 0.1, 0.1, wood)
    for z in range(4 if fill >= 1 else 2 if fill > 0 else 0):
        for i in range(2):
            for j in range(2):
                if fill < 1 and z == 1 and (i + j) % 2:
                    continue
                x, y, b, h = 0.09 + i * 0.48 + r.uniform(-0.015, 0.015), 0.12 + j * 0.41, 0.13 + z * 0.17, 0.17
                m = flat(r.choice(["#b9935a", "#c29d66", "#a9834c"]), 0.95)
                ring = [(0.05, 0), (0.0, 0.35), (0.01, 0.7), (0.06, 1.0)]
                for (e0, t0), (e1, t1) in zip(ring, ring[1:]):
                    a = [(x + e0, y + e0), (x + 0.45 - e0, y + e0), (x + 0.45 - e0, y + 0.39 - e0), (x + e0, y + 0.39 - e0)]
                    c = [(x + e1, y + e1), (x + 0.45 - e1, y + e1), (x + 0.45 - e1, y + 0.39 - e1), (x + e1, y + 0.39 - e1)]
                    for q in range(4):
                        k = (q + 1) % 4
                        g.quad([(*a[q], b + h * t0), (*a[k], b + h * t0), (*c[k], b + h * t1), (*c[q], b + h * t1)], m)
                g.quad([(x + 0.06, y + 0.06, b + h), (x + 0.39, y + 0.06, b + h), (x + 0.39, y + 0.33, b + h), (x + 0.06, y + 0.33, b + h)], m)
                g.box(x + 0.1, y - 0.004, b + 0.05, x + 0.34, y + 0.02, b + 0.13, flat("#f4ecd8" if i else KEY, 0.8))
    # skrzynia
    x0, x1 = 1.16, 1.95
    for k in range(4):
        z = 0.06 + k * 0.13
        for a in ((x0, 0.12, x1, 0.15), (x0, 0.83, x1, 0.86), (x0, 0.12, x0 + 0.03, 0.86), (x1 - 0.03, 0.12, x1, 0.86)):
            g.box(a[0], a[1], z, a[2], a[3], z + 0.11, mat("wood", "#c09a63" if k % 2 else "#b28b54"))
    for x in (x0, x1 - 0.06):
        for y in (0.11, 0.81):
            g.box(x, y, 0, x + 0.06, y + 0.06, 0.6, mat("wood", "#8a6238"))
    lvl = 0.5 if fill >= 1 else 0.25 if fill > 0 else 0.08
    g.box(x0 + 0.03, 0.15, 0.03, x1 - 0.03, 0.83, lvl - 0.04, flat("#8f6d42" if fill > 0 else "#7a5c3a", 0.95))
    for _ in range(95 if fill >= 1 else 45 if fill > 0 else 0):
        ball(g, r.uniform(x0 + 0.08, x1 - 0.08), r.uniform(0.2, 0.78), lvl + r.uniform(-0.03, 0.05), r.uniform(0.038, 0.055), flat(r.choice(["#c59a5c", "#b98d50", "#d0a86c"]), 0.8), 7, 0.8)
    g.beam((1.55, 0.93, 0), (1.55, 0.93, 1.35), 0.035, flat("#2c3136", 0.5))
    g.box(1.25, 0.9, 1.0, 1.85, 0.93, 1.35, flat("#fbf7e6", 0.6))
    g.box(1.25, 0.895, 1.26, 1.85, 0.935, 1.35, flat(KEY, 0.5))
    g.box(1.35, 0.893, 1.08, 1.75, 0.9, 1.2, flat("#c0392b", 0.6))


@shelf(2, 1)
def soap(g, fill):
    """Chemia domowa: płyny, proszki, papier."""
    hues = ["#3d7fd0", "#e2543a", "#35a56b", "#f0b92e", "#8c55c0", "#ea7fae", "#2fb0c0"]

    def jug(x, y, z, look):
        c = pick(look, hues)
        g.box(x, y + 0.01, z, x + 0.12, y + 0.09, z + 0.2, flat(c, 0.3))
        g.box(x + 0.01, y + 0.006, z + 0.05, x + 0.11, y + 0.094, z + 0.13, flat("#fdfdf9", 0.4))
        g.cyl(x + 0.035, y + 0.05, z + 0.2, z + 0.25, 0.024, flat("#ffffff" if look < 0.5 else "#f0b92e", 0.4), n=8)
    rows = [
        lambda x0, x1, a, b, z, h, sg: facings(g, x0, x1, a, b, z, h, fill, sg, lambda x, y, k: carton(g, x, y, z, 0.18, 0.1, 0.27, pick(k, hues), pick(k + 0.4, ["#ffffff", "#f7e27a", "#ffffff"]), sg), 0.19),
        lambda x0, x1, a, b, z, h, sg: facings(g, x0, x1, a, b, z, h, fill, sg, lambda x, y, k: jug(x, y, z, k), 0.135),
        lambda x0, x1, a, b, z, h, sg: facings(g, x0, x1, a, b, z, h, fill, sg, lambda x, y, k: bottle(g, x + 0.045, y + 0.045, z, 0.04, 0.26, pick(k, hues), pick(k * 3 % 1, ["#ffffff", "#e2543a", "#2c3136"])), 0.095),
        lambda x0, x1, a, b, z, h, sg: facings(g, x0, x1, a, b, z, h, fill, sg, lambda x, y, k: [g.box(x, y, z, x + 0.25, y + 0.13, z + 0.22, flat("#f8f8f4", 0.7)), g.box(x - 0.002, y - 0.003, z + 0.06, x + 0.252, y + 0.133, z + 0.14, flat(pick(k, ["#8fc6e8", "#f2b6c8", "#a8dba8"]), 0.6))], 0.26),
    ]
    gondola(g, 2, 1, (0.17, 0.55, 0.92, 1.28), fill, rows, True)


# --- dom i zabawa ----------------------------------------------------------------------------
@shelf(2, 1)
def toys(g, fill):
    """Zabawki: misie, klocki, piłki i samochodziki."""
    r = g.r
    hues = ["#e8483a", "#f4c430", "#3a8fd8", "#4cb862", "#f08a2c", "#b45fc4"]

    def teddy(x, y, z, look):
        m, l = flat(pick(look, ["#a9713f", "#d9b48a", "#8c8f98", "#e79ab4"]), 0.95), flat("#f3e3c6", 0.95)
        c, f = x + 0.09, y + 0.08
        ball(g, c, f, z + 0.08, 0.075, m, 8)
        ball(g, c, f, z + 0.2, 0.06, m, 8)
        ball(g, c, f - 0.045, z + 0.19, 0.027, l, 6)
        for s in (-1, 1):
            ball(g, c + s * 0.045, f, z + 0.25, 0.022, m, 6)
            ball(g, c + s * 0.07, f - 0.03, z + 0.1, 0.028, m, 6)
            ball(g, c + s * 0.045, f - 0.06, z + 0.03, 0.032, l, 6)

    def bricks(x, y, z, look):
        carton(g, x, y, z, 0.22, 0.09, 0.2, pick(look, hues), pick(look + 0.35, hues), -1)
        carton(g, x, y, z, 0.22, 0.09, 0.2, pick(look, hues), "#ffffff", 1)

    def play(x, y, z, look):
        if look < 0.4:
            ball(g, x + 0.08, y + 0.08, z + 0.08, 0.078, flat(pick(look * 2.4, hues), 0.35), 10)
        else:  # samochodzik
            c = flat(pick(look, hues), 0.35)
            g.box(x + 0.01, y + 0.03, z + 0.025, x + 0.16, y + 0.11, z + 0.07, c)
            g.box(x + 0.045, y + 0.035, z + 0.07, x + 0.12, y + 0.105, z + 0.105, flat("#2c3a48", 0.2))
            for a in (0.04, 0.13):
                g.box(x + a - 0.018, y + 0.02, z, x + a + 0.018, y + 0.12, z + 0.036, flat("#1d1f22", 0.6))
    rows = [
        lambda x0, x1, a, b, z, h, sg: facings(g, x0, x1, a, b, z, h, fill, sg, lambda x, y, k: bricks(x, y, z, k), 0.23),
        lambda x0, x1, a, b, z, h, sg: facings(g, x0, x1, a, b, z, h, fill, sg, lambda x, y, k: teddy(x, y, z, k), 0.185),
        lambda x0, x1, a, b, z, h, sg: facings(g, x0, x1, a, b, z, h, fill, sg, lambda x, y, k: play(x, y, z, k), 0.175),
    ]
    top = gondola(g, 2, 1, (0.17, 0.6, 1.0), fill, rows, True, back="#f7d65a", steel="#fbfaf4")
    if fill > 0:
        g.model("toy-rocket", 0.4, 0.5, 20, 0.9, top)
        g.model("toy-rocket", 1.6, 0.5, -30, 0.8, top)


@shelf(2, 1)
def tools(g, fill):
    """Narzędzia: na tablicy klucze i piły, niżej skrzynki, wiertarki i puszki farby."""
    r = g.r
    steel, red = flat("#aeb6bb", 0.3, 0.8), ["#c0392b", "#d98324", "#2c6fa8", "#e0b030"]
    mid = 0.5
    g.box(0.03, mid - 0.03, 0.1, 1.97, mid + 0.03, 1.72, flat("#d5d9da", 0.6))
    for x in (0.0, 1.95):
        g.box(x, mid - 0.05, 0, x + 0.05, mid + 0.05, 1.74, flat("#3a4046", 0.5))
        g.box(x, 0.06, 0, x + 0.05, 0.94, 0.14, flat("#3a4046", 0.5))
    for sg in (-1, 1):
        Y = lambda a, b: (mid + sg * a, mid + sg * b) if sg > 0 else (mid - b, mid - a)
        for z, deep in ((0.16, 0.44), (0.52, 0.36)):
            a, b = Y(0.03, deep)
            g.box(0.03, a, z - 0.03, 1.97, b, z, flat("#4a5258", 0.5))
            a, b = Y(deep, deep + 0.012)
            g.box(0.03, a, z - 0.05, 1.97, b, z + 0.015, flat("#fbfbf8", 0.5))
        if fill <= 0:
            for k in range(26):
                x, z = r.uniform(0.15, 1.85), r.uniform(0.95, 1.6)
                a, b = Y(0.03, 0.08)
                g.box(x, a, z, x + 0.012, b, z + 0.012, steel)
            continue
        for k in range(9):  # puszki farby
            if fill < 1 and r.random() < 0.5:
                continue
            for q in range(1 if fill < 1 else 2):
                can(g, 0.14 + k * 0.215, mid + sg * 0.33, 0.16 + q * 0.17, 0.085, 0.16, pick(r.random(), ["#e9e6dd", "#3f8fc8", "#d8463a", "#54a85e", "#e8b830"]), n=12)
        for k in range(5):
            if fill < 1 and k % 2:
                continue
            a, b = Y(0.1, 0.32)
            if k % 2 == 0:
                g.model("tool-case", 0.28 + k * 0.36, (a + b) / 2, 0 if sg < 0 else 180, 0.8, 0.52, red[(k // 2 + (sg > 0)) % 4])
            else:
                carton(g, 0.16 + k * 0.36, a, 0.52, 0.26, b - a, 0.24, red[(k + 1) % 4], "#f4f1e8", sg)
        for k in range(13):
            if fill < 1 and r.random() < 0.55:
                continue
            x, z = 0.14 + k * 0.143, 1.62
            y = mid + sg * 0.05
            kind = (k // 2) % 4
            grip = flat(red[(k // 2) % 4], 0.5)
            if kind == 0:  # młotek
                g.beam((x, y, z), (x, y, z - 0.34), 0.026, mat("wood", "#c0925a"))
                g.box(x - 0.055, y - 0.02, z - 0.03, x + 0.055, y + 0.02, z + 0.02, steel)
            elif kind == 1:  # klucz
                g.beam((x, y, z), (x, y, z - 0.3), 0.022, steel)
                g.box(x - 0.03, y - 0.012, z - 0.02, x + 0.03, y + 0.012, z + 0.04, steel)
                g.box(x - 0.026, y - 0.012, z - 0.34, x + 0.026, y + 0.012, z - 0.29, steel)
            elif kind == 2:  # śrubokręt
                g.beam((x, y, z), (x, y, z - 0.14), 0.036, grip)
                g.beam((x, y, z - 0.14), (x, y, z - 0.3), 0.012, steel)
            else:  # szczypce
                g.beam((x - 0.025, y, z - 0.3), (x + 0.012, y, z - 0.08), 0.022, grip)
                g.beam((x + 0.025, y, z - 0.3), (x - 0.012, y, z - 0.08), 0.022, grip)
                g.box(x - 0.022, y - 0.012, z - 0.09, x + 0.022, y + 0.012, z, steel)
            if kind == 0 and k % 2:
                g.box(x - 0.05, y - 0.012, 1.02, x + 0.05, y + 0.012, 1.16, grip)
        for k in range(8 if fill >= 1 else 3):  # zawieszki z drobnicą
            x = 0.14 + k * 0.235
            a, b = Y(0.03, 0.09)
            g.box(x, a, 0.98, x + 0.1, b, 1.16, flat(pick(r.random(), ["#e8b830", "#c0392b", "#2c6fa8"]), 0.4))
            g.box(x + 0.015, a - 0.004, 1.0, x + 0.085, b + 0.004, 1.09, flat("#eef2f4", 0.2))
    g.box(0.02, mid - 0.04, 1.74, 1.98, mid + 0.04, 1.92, flat(KEY, 0.5))


@shelf(2, 1)
def bikes(g, fill):
    """Stojak z rowerami na dwóch poziomach."""
    dark, s = flat("#2f3438", 0.5), flat("#b9c0c4", 0.3, 0.7)
    g.box(0.02, 0.06, 0, 1.98, 0.94, 0.05, flat("#d9dcdc", 0.5), flat("#8f9698", 0.8))
    for x in (0.12, 1.88):
        g.beam((x, 0.5, 0.05), (x, 0.5, 1.72), 0.06, dark)
    g.beam((0.12, 0.5, 1.05), (1.88, 0.5, 1.05), 0.05, dark)
    g.beam((0.12, 0.5, 1.72), (1.88, 0.5, 1.72), 0.05, dark)
    for x in (0.55, 1.45):
        g.beam((x, 0.3, 1.05), (x, 0.7, 1.05), 0.04, s)
    for k in range(3):
        g.box(0.3 + k * 0.6, 0.14, 0.05, 0.34 + k * 0.6, 0.86, 0.2, s)
    paint = ["#c8322b", "#2a7f9e", "#e0a526", "#3d8b57"]
    if fill >= 1:
        for k, (y, z, m, c) in enumerate(((0.22, 0.06, "city-bicycle", 0), (0.76, 0.06, "city-bicycle", 1), (0.36, 1.08, "kid-s-bmx-bike", 2), (0.66, 1.08, "city-bicycle", 3))):
            g.model(m, 1.0, y, 90 if k % 2 else -90, 0.98, z, paint[c])
    elif fill > 0:
        g.model("city-bicycle", 1.0, 0.76, 90, 0.98, 0.06, paint[1])
        g.model("kid-s-bmx-bike", 1.0, 0.36, -90, 0.98, 1.08, paint[2])
    g.box(0.5, 0.47, 1.74, 1.5, 0.53, 1.96, flat(KEY, 0.5))


def picture(g, x0, y, z0, x1, z1, k, dy=-1):
    """Obraz na włączonym ekranie: krajobraz, mecz, ryba, film."""
    w, h = x1 - x0, z1 - z0
    P = lambda a, b: (x0 + a * w, y, z0 + b * h)
    sets = [
        [("#2f7fd0", [(0, .45), (1, .45), (1, 1), (0, 1)]), ("#f7d56a", [(.68, .7), (.8, .7), (.8, .88), (.68, .88)]), ("#3f6f8f", [(0, .45), (.3, .8), (.55, .45)]), ("#35607c", [(.4, .45), (.72, .72), (1, .45)]), ("#4f9a3f", [(0, 0), (1, 0), (1, .47), (0, .4)])],
        [("#3f9a45", [(0, 0), (1, 0), (1, 1), (0, 1)]), ("#e9f3e6", [(.49, 0), (.51, 0), (.51, 1), (.49, 1)]), ("#e9f3e6", [(.0, .3), (.14, .3), (.14, .33), (.0, .33)]), ("#e84a3a", [(.3, .4), (.34, .4), (.34, .55), (.3, .55)]), ("#f4f4f4", [(.62, .5), (.66, .5), (.66, .65), (.62, .65)]), ("#e84a3a", [(.72, .2), (.76, .2), (.76, .35), (.72, .35)])],
        [("#0f5f8f", [(0, 0), (1, 0), (1, 1), (0, 1)]), ("#1f8fb8", [(0, .5), (1, .6), (1, 1), (0, 1)]), ("#f28a2c", [(.3, .5), (.48, .64), (.64, .5), (.48, .36)]), ("#f28a2c", [(.62, .5), (.74, .62), (.74, .38)]), ("#e86a8a", [(.05, 0), (.2, .3), (.3, 0)])],
        [("#2b1830", [(0, 0), (1, 0), (1, 1), (0, 1)]), ("#e8603a", [(0, .3), (1, .3), (1, .6), (0, .5)]), ("#f7b04a", [(.4, .42), (.6, .42), (.6, .62), (.4, .62)]), ("#120a16", [(0, 0), (1, 0), (1, .32), (.6, .4), (.3, .3), (0, .36)])],
    ]
    for n, (c, p) in enumerate(sets[k % 4]):
        g.quad([(P(a, b)[0], y + dy * (0.012 + 0.0008 * n), P(a, b)[2]) for a, b in p], glow(c, 1.15))


def screen(g, x0, y, z0, x1, z1, k, sg=-1, on=True):
    g.box(x0, y - 0.02, z0, x1, y + 0.02, z1, flat("#111316", 0.25))
    if on:
        e = 0.018
        if sg < 0:
            picture(g, x0 + e, y - 0.0215, z0 + e, x1 - e, z1 - e, k)
        else:
            picture(g, x1 - e, y + 0.0215, z0 + e, x0 + e, z1 - e, k, 1)


@shelf(2, 1)
def tv(g, fill):
    """Ściana z telewizorami i szafka z głośnikami."""
    dark, oak = flat("#24292e", 0.5), mat("wood", "#a5764a")
    g.box(0.02, 0.8, 0, 1.98, 0.92, 2.0, dark)
    for k in range(9):
        g.box(0.06 + k * 0.215, 0.79, 0.5, 0.2 + k * 0.215, 0.802, 1.96, mat("wood", "#8c6240"))
    g.box(0.02, 0.28, 0.08, 1.98, 0.82, 0.46, oak)
    g.box(0.04, 0.32, 0, 1.96, 0.8, 0.08, dark)
    for k in range(3):
        g.box(0.06 + k * 0.64, 0.268, 0.12, 0.66 + k * 0.64, 0.282, 0.42, flat("#efece4", 0.4))
    g.box(0.1, 0.785, 1.97, 1.9, 0.8, 1.985, glow("#ffe2b0", 4))
    if fill > 0:
        screen(g, 0.4, 0.6, 0.55, 1.6, 1.22, 0)
        g.box(0.8, 0.5, 0.46, 1.2, 0.7, 0.475, dark)
        g.box(0.97, 0.58, 0.47, 1.03, 0.62, 0.56, dark)
        for x in (0.2, 1.8):
            g.box(x - 0.09, 0.46, 0.46, x + 0.09, 0.68, 0.98, flat("#1b1d20", 0.4))
            for z in (0.6, 0.8):
                g.box(x - 0.055, 0.452, z - 0.055, x + 0.055, 0.462, z + 0.055, flat("#5a6066", 0.4))
    for k, x in enumerate((0.07, 1.04)):
        if fill >= 1 or (fill > 0 and k == 0):
            screen(g, x, 0.76, 1.34, x + 0.89, 1.86, k + 1)
        else:
            g.box(x + 0.3, 0.77, 1.5, x + 0.58, 0.79, 1.7, flat("#3a4046", 0.5))
    g.box(0.0, 0.78, 2.0, 2.0, 0.94, 2.08, flat(KEY, 0.5))


def washer(g, x, y, z=0.0, c="#f2f3f2", dark=False):
    """Pralka 60 x 60 cm z okrągłymi drzwiczkami."""
    b = flat(c, 0.3)
    g.box(x, y + 0.02, z + 0.04, x + 0.6, y + 0.6, z + 0.86, b)
    g.box(x + 0.02, y + 0.04, z, x + 0.58, y + 0.58, z + 0.05, flat("#2c3136", 0.6))
    g.box(x + 0.02, y + 0.008, z + 0.73, x + 0.58, y + 0.022, z + 0.84, flat("#dfe3e4" if not dark else "#3a4046", 0.3))
    g.box(x + 0.26, y + 0.002, z + 0.755, x + 0.42, y + 0.01, z + 0.815, glow("#58b6d8", 1.2))
    for k, (q, col, rough) in enumerate(((0.215, "#c3c9cc", 0.25), (0.175, "#20262b", 0.1), (0.13, "#5f7f94", 0.08))):
        n = 24
        yy = y + 0.018 - k * 0.006
        c0 = (x + 0.3, z + 0.4)
        g.quad([(c0[0] + q * math.cos(2 * math.pi * i / n), yy, c0[1] + q * math.sin(2 * math.pi * i / n)) for i in range(n)], flat(col, rough))
    g.cyl(x + 0.51, y + 0.012, z + 0.77, z + 0.8, 0.03, flat("#8f979b", 0.3), n=10)


@shelf(2, 1)
def agd(g, fill):
    """Sprzęt AGD: pralki, lodówka, piekarnik i kuchenki mikrofalowe."""
    g.box(0.01, 0.1, 0, 1.99, 0.97, 0.05, flat("#e4e6e5", 0.35))
    g.box(0.01, 0.9, 0.05, 1.99, 0.97, 1.95, flat("#cfd6d9", 0.5))
    g.box(0.06, 0.885, 1.86, 1.94, 0.9, 1.88, glow("#ffffff", 4))
    if fill > 0:
        washer(g, 0.06, 0.2, 0.05)
        g.model("microwave-oven", 0.36, 0.55, 0, 1.0, 0.92)
        if fill >= 1:
            washer(g, 0.7, 0.2, 0.05, "#5a6167", True)
            g.model("microwave-oven", 1.0, 0.55, 0, 1.0, 0.92)
            for k, c in enumerate(("#c0392b", "#e8e6df")):  # czajniki
                g.cyl(0.24 + k * 0.7, 0.58, 1.24, 1.42, 0.075, flat(c, 0.25), 0.055, 14)
                g.beam((0.31 + k * 0.7, 0.58, 1.4), (0.35 + k * 0.7, 0.58, 1.28), 0.02, flat("#23272a"))
            g.model("fridge-freezer", 1.66, 0.55, 0, 0.95, 0.05)
    g.box(0.0, 0.88, 1.95, 2.0, 0.99, 2.08, flat(KEY, 0.5))


@shelf(3, 2)
def furniture(g, fill):
    """Pokój na wystawie: ścianka z obrazem, sofa, stolik, lampa i dywan."""
    r = g.r
    g.box(0.04, 0.06, 0, 2.96, 1.96, 0.07, mat("wood", "#a87d50"))
    g.box(0.04, 1.86, 0.07, 2.96, 1.94, 1.55, mat("plaster", "#6f8a86"))
    g.box(0.04, 1.84, 0.07, 2.96, 1.86, 0.15, flat("#f1ede4", 0.5))
    g.box(0.45, 1.83, 0.95, 1.05, 1.86, 1.38, mat("wood", "#c39a66"))
    g.box(0.49, 1.825, 0.99, 1.01, 1.835, 1.34, flat("#efe6d2", 0.7))
    for k, c in enumerate(("#d98a4a", "#2f5f6f", "#e8c06a")):
        g.box(0.54 + k * 0.15, 1.82, 1.02 + k * 0.05, 0.68 + k * 0.15, 1.828, 1.2 + (k % 2) * 0.1, flat(c, 0.7))
    if fill > 0:
        g.box(0.4, 0.22, 0.07, 2.5, 1.5, 0.082, flat("#d9cfbb", 0.95))
        for k in range(6):
            g.box(0.5 + k * 0.33, 0.24, 0.0822, 0.62 + k * 0.33, 1.48, 0.0835, flat("#b9a98c" if k % 2 else "#a86a4a", 0.95))
        g.model("sofa", 1.35, 1.36, 0, 1.0, 0.08, "#c46a3f")
        for x, c in ((0.75, "#e8d9b8"), (1.95, "#2f5f6f")):
            g.box(x - 0.17, 1.42, 0.55, x + 0.17, 1.52, 0.86, flat(c, 0.95))
        g.model("coffee-table", 1.35, 0.58, 0, 0.9, 0.08)
        g.box(1.2, 0.5, 0.5, 1.42, 0.66, 0.53, flat("#c0392b", 0.6))
        g.box(1.22, 0.51, 0.53, 1.4, 0.65, 0.555, flat("#f1ede0", 0.6))
    if fill >= 1:
        g.model("floor-lamp", 2.66, 1.58, 0, 1.0, 0.07)
        g.model("floor-houseplant", 0.24, 1.6, 0, 0.75, 0.07)
        g.model("lounge-armchair", 2.52, 0.62, -60, 0.85, 0.08)
    g.beam((2.84, 0.18, 0.07), (2.84, 0.18, 0.95), 0.03, flat("#2c3136"))
    g.box(2.68, 0.15, 0.72, 2.99, 0.18, 1.0, flat(KEY, 0.5))
    g.box(2.72, 0.143, 0.8, 2.95, 0.152, 0.92, flat("#ffffff", 0.5))


# --- salon samochodowy -----------------------------------------------------------------------
CARS = {"mini": ("hatchback-80s", 1.0), "sedan": ("boxy-sedan-70s", 0.92), "kombi": ("station-wagon-70s", 0.9), "suv": ("family-crossover-suv", 0.97),
        "pickup": ("ranger-pickup-truck", 0.93), "van": ("kei-van", 1.15), "sport": ("wedge-coupe-80s", 1.0)}


def podium(g, w=5.0, d=3.0):
    """Lśniący podest z listwą świetlną i tabliczką z danymi auta."""
    dark = flat("#1d2124", 0.12)
    n, pts = 7, []
    for cx, cy, a0 in ((w - 0.55, 0.65, -90), (w - 0.55, d - 0.65, 0), (0.55, d - 0.65, 90), (0.55, 0.65, 180)):
        for k in range(n):
            a = math.radians(a0 + 90 * k / (n - 1))
            pts.append((cx + 0.5 * math.cos(a), cy + 0.55 * math.sin(a)))
    for z0, z1, e, m in ((0, 0.05, 0.03, glow("#fff1d0", 2.6)), (0.05, 0.13, 0.0, flat("#e9ebeb", 0.2))):
        q = [(x + (w / 2 - x) * e, y + (d / 2 - y) * e) for x, y in pts]
        for k in range(len(q)):
            a, b = q[k], q[(k + 1) % len(q)]
            g.quad([(*a, z0), (*b, z0), (*b, z1), (*a, z1)], m)
        g.quad([(*p, z1) for p in q], m)
    q = [(x + (w / 2 - x) * 0.05, y + (d / 2 - y) * 0.07) for x, y in pts]
    g.quad([(*p, 0.1315) for p in q], dark)


def info(g):
    g.beam((4.72, 0.28, 0), (4.72, 0.28, 0.95), 0.035, flat("#aeb6bb", 0.3, 0.7))
    g.quad([(4.5, 0.17, 0.92), (4.94, 0.17, 0.92), (4.94, 0.37, 1.12), (4.5, 0.37, 1.12)], flat("#f6f6f2", 0.4))
    g.quad([(4.53, 0.18, 0.935), (4.91, 0.18, 0.935), (4.91, 0.23, 0.985), (4.53, 0.23, 0.985)], flat(KEY, 0.5))


def showroom(name):
    m, k = CARS[name]

    def fn(g):
        podium(g)
        g.model(m, 2.45, 1.5, 90, k, 0.135, KEY)
        info(g)
    fn.__name__ = f"car_{name}"
    PLAIN[fn.__name__] = (5, 3, fn)


for _n in CARS:
    showroom(_n)


@shelf(5, 3)
def car(g, fill):
    """Podest; samo auto dochodzi jako osobny obrazek z danym modelem."""
    podium(g)
    info(g)


@thing(2, 1)
def desk(g):
    """Biurko doradcy w salonie: monitor, lampka, katalogi i krzesło dla klienta."""
    white, oak = flat("#f3f2ee", 0.3), mat("wood", "#b98a56")
    g.box(0.05, 0.36, 0.72, 1.95, 0.92, 0.77, oak)
    g.box(0.05, 0.36, 0, 0.12, 0.92, 0.72, white)
    g.box(1.88, 0.36, 0, 1.95, 0.92, 0.72, white)
    g.box(0.12, 0.38, 0.12, 1.88, 0.41, 0.72, white)
    g.box(0.12, 0.372, 0.5, 1.88, 0.382, 0.56, flat(KEY, 0.5))
    g.box(1.02, 0.62, 0.77, 1.3, 0.78, 0.785, flat("#2c3136"))
    g.beam((1.16, 0.7, 0.78), (1.16, 0.7, 0.92), 0.03, flat("#2c3136"))
    g.box(0.88, 0.68, 0.9, 1.44, 0.705, 1.24, flat("#1b1e21", 0.3))
    g.box(0.9, 0.704, 0.92, 1.42, 0.71, 1.22, glow("#7fb8e0", 1.0))
    for k, c in enumerate(("#c0392b", "#2f5f8f", "#e6e2d8")):
        g.box(0.2 + k * 0.03, 0.5 + k * 0.02, 0.77 + k * 0.012, 0.42 + k * 0.03, 0.8 + k * 0.02, 0.782 + k * 0.012, flat(c, 0.4))
    g.cyl(1.72, 0.66, 0.77, 0.79, 0.07, flat("#2c3136"), n=14)
    g.beam((1.72, 0.66, 0.79), (1.72, 0.66, 1.1), 0.02, flat("#2c3136"))
    g.cyl(1.72, 0.66, 1.06, 1.2, 0.1, flat("#f7ecd0", 0.6), 0.06, 14)
    g.model("meeting-chair", 0.5, 0.18, 180, 0.95)
    g.model("meeting-chair", 1.4, 0.18, 170, 0.95)


@thing(2, 1)
def checkout(g):
    """Kasa z taśmą, zakupami, skanerem i terminalem."""
    r = g.r
    body, steel, dark = flat("#f0f1ef", 0.35), flat("#aeb6bb", 0.28, 0.8), flat("#24292d", 0.5)
    g.box(0.04, 0.12, 0.06, 1.96, 0.66, 0.78, body)
    g.box(0.06, 0.15, 0, 1.94, 0.63, 0.07, dark)
    g.box(0.03, 0.105, 0.2, 1.97, 0.122, 0.62, flat(KEY, 0.45))
    g.box(0.02, 0.1, 0.78, 1.98, 0.68, 0.83, steel)
    g.box(0.06, 0.17, 0.83, 1.14, 0.6, 0.84, dark)
    for k in range(9):
        g.box(0.1 + k * 0.115, 0.17, 0.8405, 0.105 + k * 0.115, 0.6, 0.843, flat("#3b4247", 0.6))
    g.box(1.2, 0.24, 0.83, 1.44, 0.52, 0.842, flat("#0f1418", 0.08))
    g.quad([(1.23, 0.36, 0.8435), (1.41, 0.36, 0.8435), (1.41, 0.38, 0.8435), (1.23, 0.38, 0.8435)], glow("#ff4a3a", 3))
    # ekran kasjera i terminal klienta
    g.beam((1.62, 0.56, 0.83), (1.62, 0.56, 1.12), 0.035, dark)
    g.box(1.46, 0.55, 1.06, 1.8, 0.58, 1.3, dark)
    g.box(1.48, 0.579, 1.08, 1.78, 0.584, 1.28, glow("#a9dcf0", 1.1))
    g.box(1.52, 0.544, 1.13, 1.74, 0.552, 1.24, glow("#e9f3f6", 0.9))
    g.beam((1.82, 0.2, 0.83), (1.82, 0.2, 0.98), 0.025, dark)
    g.quad([(1.76, 0.14, 0.95), (1.88, 0.14, 0.95), (1.88, 0.24, 1.05), (1.76, 0.24, 1.05)], dark)
    g.box(1.785, 0.155, 0.985, 1.855, 0.175, 1.0, glow("#7fe0a0", 1.2))
    # zakupy na taśmie
    bottle(g, 0.2, 0.36, 0.842, 0.045, 0.28, "#3f8f5a", "#ffffff")
    carton(g, 0.32, 0.3, 0.842, 0.09, 0.09, 0.22, "#fbfbf8", "#2f6fb8", -1)
    g.model("bread-loaf", 0.58, 0.38, 20, 1.1, 0.88)
    carton(g, 0.72, 0.34, 0.842, 0.18, 0.08, 0.16, "#e8b830", "#c0392b", -1)
    can(g, 1.0, 0.33, 0.842, 0.04, 0.11, "#c0392b")
    can(g, 1.0, 0.45, 0.842, 0.04, 0.11, "#3f8f5a")
    g.box(0.88, 0.2, 0.842, 0.91, 0.56, 0.87, flat("#d8dcdd", 0.4))
    # numer kasy
    g.beam((1.93, 0.62, 0.8), (1.93, 0.62, 1.78), 0.035, steel)
    g.box(1.78, 0.58, 1.62, 2.08, 0.66, 1.92, glow("#fff3cf", 0.9))
    g.box(1.8, 0.572, 1.8, 2.06, 0.582, 1.9, flat(KEY, 0.45))
    # batony przy kasie
    g.box(0.04, 0.0, 0.0, 0.62, 0.1, 0.72, flat("#e4e6e5", 0.4))
    for z in (0.2, 0.42, 0.62):
        for k in range(7):
            c = pick(r.random(), ["#c0392b", "#e8b830", "#2f6fb8", "#7a4526", "#e86a9a", "#3f9a5a"])
            g.box(0.07 + k * 0.077, -0.012, z - 0.12, 0.13 + k * 0.077, 0.02, z + 0.02, flat(c, 0.35))


@thing(2, 1)
def rack(g):
    """Regał magazynowy: stalowe słupy, belki, kartony, pojemniki i palety."""
    r = g.r
    blue, orange = flat("#2b5c92", 0.45, 0.3), flat("#dd7f26", 0.45, 0.2)
    for x in (0.05, 1.95):
        for y in (0.1, 0.9):
            g.beam((x, y, 0), (x, y, 2.05), 0.06, blue)
            g.box(x - 0.07, y - 0.07, 0, x + 0.07, y + 0.07, 0.015, blue)
        for z in (0.35, 0.95, 1.55):
            g.beam((x, 0.1, z), (x, 0.9, z + 0.3), 0.025, blue)
    for z in (0.1, 0.78, 1.42):
        for y in (0.1, 0.9):
            g.box(0.05, y - 0.03, z - 0.09, 1.95, y + 0.03, z, orange)
        g.box(0.05, 0.12, z - 0.02, 1.95, 0.88, z, mat("wood", "#b99a6c"))
        x = 0.12
        while x < 1.6:
            w, h = r.choice([(0.4, 0.34), (0.34, 0.26), (0.5, 0.42), (0.3, 0.3)])
            if x + w > 1.9:
                break
            if r.random() < 0.22:
                c = flat(pick(r.random(), ["#2f7fb8", "#c0392b", "#4a5257"]), 0.4)
                g.box(x, 0.2, z, x + 0.4, 0.8, z + 0.22, c, flat("#20262b", 0.7))
                w = 0.4
            else:
                n = 2 if h < 0.3 else 1
                for q in range(n):
                    m = flat(r.choice(["#b98f5e", "#a87e4e", "#c49b6b", "#b08654"]), 0.9)
                    j = r.uniform(-0.012, 0.012)
                    g.box(x + j, 0.17, z + q * h, x + w + j, 0.83, z + q * h + h, m)
                    g.box(x + w * 0.42 + j, 0.166, z + q * h, x + w * 0.58 + j, 0.834, z + q * h + h + 0.002, flat("#d9c6a0", 0.5))
                    g.box(x + 0.03 + j, 0.163, z + q * h + h * 0.18, x + 0.13 + j, 0.17, z + q * h + h * 0.5, flat("#f7f5ee" if q else KEY, 0.7))
            x += w + 0.04


@thing(1, 1)
def plant(g):
    """Roślina w dużej donicy."""
    g.cyl(0.5, 0.5, 0, 0.42, 0.2, flat("#e9e7e1", 0.35), 0.27, 24, flat("#4a3526", 0.95))
    g.model("floor-houseplant", 0.5, 0.5, 30, 1.15, 0.16)


@thing(1, 1)
def vending(g):
    g.model("vending-machine", 0.5, 0.52, 0, 0.86)
    g.cyl(0.13, 0.2, 0, 0.55, 0.1, flat("#5c6468", 0.4, 0.4), n=16, top=flat("#1b1e21"))


@thing(1, 1)
def poster(g):
    """Promocja tygodnia: piramida kartonów i puszek z dużą ceną."""
    c = [flat(q, 0.4) for q in ("#c8322b", "#f0c030", "#2f6fb8")]
    g.box(0.08, 0.14, 0, 0.92, 0.9, 0.12, mat("wood", "#b08a56"))
    z = 0.12
    for k, n in enumerate((4, 3, 2)):
        s = 0.09 * k
        for i in range(n):
            for j in range(n):
                x, y = 0.12 + s + i * 0.19, 0.18 + s + j * 0.17
                can(g, x + 0.09, y + 0.08, z, 0.075, 0.2, ["#c8322b", "#f0c030", "#2f6fb8"][(i + k) % 3], n=10)
        z += 0.2
    g.beam((0.5, 0.86, 0.1), (0.5, 0.86, 1.5), 0.03, flat("#2c3136"))
    g.box(0.14, 0.83, 1.02, 0.86, 0.86, 1.5, flat("#f7d23a", 0.5))
    g.box(0.14, 0.822, 1.36, 0.86, 0.832, 1.5, flat(KEY, 0.5))
    g.box(0.24, 0.822, 1.1, 0.5, 0.832, 1.3, flat("#c8322b", 0.5))
    g.box(0.56, 0.822, 1.2, 0.76, 0.832, 1.3, flat("#c8322b", 0.5))


@thing(2, 1)
def lounge(g):
    """Kącik z fotelami, stolikiem, ekspresem do kawy i dywanikiem."""
    g.box(0.1, 0.08, 0, 1.9, 0.94, 0.012, flat("#7d8c86", 0.95))
    g.box(0.16, 0.14, 0.012, 1.84, 0.88, 0.016, flat("#a9b5ae", 0.95))
    g.model("lounge-armchair", 0.42, 0.56, 14, 0.95, 0.015)
    g.model("lounge-armchair", 1.58, 0.56, -14, 0.95, 0.015)
    g.cyl(1.0, 0.45, 0, 0.42, 0.04, flat("#2c3136"), n=10)
    g.cyl(1.0, 0.45, 0.42, 0.455, 0.25, mat("wood", "#b98a56"), n=24)
    g.cyl(0.92, 0.4, 0.455, 0.53, 0.032, flat("#f6f4ee", 0.3), 0.04, 12, flat("#5a3a24"))
    g.box(1.02, 0.42, 0.455, 1.16, 0.6, 0.465, flat("#c0392b", 0.4))


@thing(2, 1)
def trolleys(g):
    """Rząd wózków sklepowych wsuniętych jeden w drugi."""
    g.beam((0.05, 0.06, 0.05), (1.95, 0.06, 0.05), 0.04, flat("#c9a227", 0.4))
    g.beam((0.05, 0.94, 0.05), (1.95, 0.94, 0.05), 0.04, flat("#c9a227", 0.4))
    for k in range(5):
        trolley(g, 0.98 - k * 0.2 + 0.25, 0.5)


def trolley(g, cx, cy, load=False):
    """Wózek jadący w +X; środek kosza w (cx, cy)."""
    s, r = flat("#c8ced1", 0.25, 0.85), g.r
    B = lambda x, y, z: (cx + x, cy + y, z)
    lo, hi = [(-0.3, -0.2), (0.36, -0.15), (0.36, 0.15), (-0.3, 0.2)], [(-0.36, -0.26), (0.46, -0.2), (0.46, 0.2), (-0.36, 0.26)]
    z0, z1 = 0.5, 0.94
    for t in (0, 0.33, 0.66, 1):
        p = [(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t) for a, b in zip(lo, hi)]
        for q in range(4):
            g.beam(B(*p[q], z0 + (z1 - z0) * t), B(*p[(q + 1) % 4], z0 + (z1 - z0) * t), 0.016 if t < 1 else 0.026, s)
    for q in range(4):
        a, b, c, d = lo[q], lo[(q + 1) % 4], hi[q], hi[(q + 1) % 4]
        for k in range(7):
            t = k / 7
            g.beam(B(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, z0), B(c[0] + (d[0] - c[0]) * t, c[1] + (d[1] - c[1]) * t, z1), 0.01, s)
    for k in range(6):
        g.beam(B(-0.3 + k * 0.132, -0.19, z0), B(-0.3 + k * 0.132, 0.19, z0), 0.01, s)
    for y in (-0.2, 0.2):
        g.beam(B(-0.36, y, 0.5), B(-0.34, y, 0.12), 0.024, s)
        g.beam(B(-0.34, y, 0.12), B(0.36, y * 0.8, 0.12), 0.024, s)
        g.beam(B(-0.36, y * 1.25, 0.94), B(-0.5, y * 1.2, 1.02), 0.022, s)
        for x in (-0.32, 0.34):
            g.box(cx + x - 0.045, cy + y * 0.9 - 0.014, 0, cx + x + 0.045, cy + y * 0.9 + 0.014, 0.09, flat("#23272a", 0.6))
    g.beam(B(-0.5, -0.25, 1.02), B(-0.5, 0.25, 1.02), 0.038, flat(KEY, 0.4))
    if load:
        carton(g, cx - 0.22, cy - 0.12, 0.52, 0.18, 0.12, 0.26, "#e2543a", "#ffffff", -1)
        carton(g, cx + 0.02, cy + 0.0, 0.52, 0.16, 0.12, 0.3, "#3d7fd0", "#f7e27a", -1)
        bottle(g, cx + 0.24, cy - 0.06, 0.52, 0.045, 0.32, "#3f8f5a", "#ffffff")
        g.model("bread-loaf", cx - 0.1, cy + 0.08, 30, 1.1, 0.72)
        ball(g, cx + 0.1, cy - 0.08, 0.6, 0.07, flat("#8fc25a", 0.5))
