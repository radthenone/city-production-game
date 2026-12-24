"""Wnętrza: wyposażenie sklepów i zakładów, ściany, podłogi i ludzie z gotowym chodem.

python inside.py <katalog> [--only nazwa,nazwa] [--shard 0/2] [--samples 48] [--force]
Pole wnętrza ma 1 m. Przód wyposażenia patrzy na -Y, czyli w grze w lewo w dół (obrót 0).
"""
import argparse
import json
import math
import os
import sys

import bpy
import studio
from kit import Mesh, lin, mat
from mathutils import Matrix, Vector

ap = argparse.ArgumentParser()
ap.add_argument("out")
ap.add_argument("--only", default="")
ap.add_argument("--shard", default="0/1")
ap.add_argument("--samples", type=int, default=48)
ap.add_argument("--force", action="store_true")
ap.add_argument("--icons", action="store_true", help="zamiast wnętrz duże obrazki wyposażenia i towarów do okien gry")
args = ap.parse_args()
os.makedirs(args.out, exist_ok=True)

CELL = 96  # szerokość pola na ekranie
studio.S = CELL / math.sqrt(2)
KEY = "#e000e0"
sc = studio.reset()
sc.view_settings.exposure = 0.15
sun = bpy.data.objects["sun"]
sun.data.angle, sun.data.energy = math.radians(16), 3.0  # miękkie światło z góry
sun.rotation_euler = Vector((-0.3, -0.55, 1.9)).to_track_quat("Z", "Y").to_euler()
bg = sc.world.node_tree.nodes["Background"]
bg.inputs[0].default_value, bg.inputs[1].default_value = lin("#f1ece2"), 0.95
ground = bpy.data.objects["ground"]

ITEMS, FRAMES = {}, {}
FRAME = 0  # klatka ruchu, którą właśnie rysuje przedmiot z animacją


class Kit(Mesh):
    """Każdy kolejny klocek jest o włos większy, żeby stykające się ściany nie migotały."""
    n = 0

    def __init__(self, seed=0):
        super().__init__(seed)
        self.meshes = []  # gotowe siatki z położeniem

    def box(self, x0, y0, z0, x1, y1, z1, *a):
        self.n += 1
        e = self.n * 0.00025
        super().box(x0 - e, y0 - e, z0, x1 + e, y1 + e, z1 + e, *a)


def item(w, d, frames=1):
    def deco(fn):
        ITEMS[fn.__name__] = (w, d, fn)
        FRAMES[fn.__name__] = frames
        return fn
    return deco


def flat(c, rough=0.6, metal=0.0):
    return mat("flat", c, rough, metal)


def glow(c, power=1.6):
    name = f"glow{c}{power}"
    m = bpy.data.materials.get(name)
    if not m:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = lin(c)
        b.inputs["Emission Color"].default_value = lin(c)
        b.inputs["Emission Strength"].default_value = power
    return m


WHITE, DARK, STEEL = "#eceae4", "#2c3136", "#9aa3a8"


def frame(g, w, d, h, m, posts=0.05):
    for x in (0.06, w - 0.06):
        for y in (0.1, d - 0.08):
            g.beam((x, y, 0), (x, y, h), posts, m)


# --- sklep ---------------------------------------------------------------------------------
@item(2, 1)
def bread(g):
    """Regał z pieczywem."""
    wood, dark = mat("wood", "#b98a56"), mat("wood", "#7c5836")
    g.box(0.05, 0.86, 0, 1.95, 0.93, 1.95, dark)
    for x in (0.05, 1.89):
        g.box(x, 0.12, 0, x + 0.06, 0.9, 1.95, wood)
    g.box(0.05, 0.1, 0, 1.95, 0.9, 0.22, wood)
    for i, z in enumerate((0.42, 0.9, 1.38)):
        y0 = 0.14 + i * 0.1
        g.quad([(0.1, y0, z), (1.9, y0, z), (1.9, 0.86, z + 0.16), (0.1, 0.86, z + 0.16)], wood)
        g.box(0.1, y0 - 0.02, z - 0.03, 1.9, y0 + 0.02, z + 0.09, dark)
        for k in range(6):
            for row in range(2):
                g.model("bread-loaf", 0.27 + k * 0.29, y0 + 0.17 + row * 0.24, g.r.choice([0, 0, 90]) + g.r.uniform(-8, 8), 1.15, z + 0.06 + row * 0.07)
    g.box(0.02, 0.1, 1.95, 1.98, 0.96, 2.18, flat(KEY))


@item(2, 1)
def milk(g):
    """Lodówka z nabiałem."""
    body, inner = flat(WHITE, 0.4), flat("#f7fbfd", 0.5)
    g.box(0.03, 0.8, 0, 1.97, 0.97, 2.05, body)
    for x in (0.03, 1.89):
        g.box(x, 0.1, 0, x + 0.08, 0.9, 2.05, body)
    g.box(0.03, 0.08, 0, 1.97, 0.9, 0.34, body)
    g.box(0.03, 0.1, 1.86, 1.97, 0.95, 2.12, flat(KEY))
    g.box(0.12, 0.16, 1.83, 1.88, 0.24, 1.86, glow("#ffffff", 4))
    colors = ["#2f6fb8", "#f4f4f0", "#3f9a5a", "#d8463a", "#f0c94a"]
    for i, z in enumerate((0.34, 0.86, 1.34)):
        g.box(0.11, 0.2 + i * 0.05, z - 0.03, 1.89, 0.82, z, inner)
        x = 0.16
        while x < 1.8:
            c = g.r.choice(colors)
            for y in (0.28 + i * 0.05, 0.48 + i * 0.05, 0.66):
                g.box(x, y, z, x + 0.1, y + 0.1, z + 0.24, flat("#f6f6f2", 0.4), flat(c, 0.4))
                g.box(x - 0.002, y - 0.002, z + 0.07, x + 0.102, y + 0.102, z + 0.16, flat(c, 0.4))
            x += 0.125


@item(2, 1)
def greens(g):
    """Stoisko z warzywami w skrzynkach pod daszkiem."""
    wood, dark = mat("wood", "#a97c4c"), mat("wood", "#6f4d2f")
    r = g.r
    g.box(0.05, 0.3, 0, 1.95, 0.9, 0.35, dark)
    for x in (0.06, 1.88):
        g.beam((x + 0.03, 0.9, 0), (x + 0.03, 0.9, 2.0), 0.06, dark)
        g.beam((x + 0.03, 0.9, 1.98), (x + 0.03, 0.15, 1.84), 0.05, dark)
    for i in range(8):  # pasiasta markiza
        a = 0.02 + i * 0.245
        g.quad([(a, 0.1, 1.84), (a + 0.245, 0.1, 1.84), (a + 0.245, 0.94, 2.08), (a, 0.94, 2.08)], flat(KEY if i % 2 else "#f4f0e6", 0.8))
        g.quad([(a, 0.1, 1.7), (a + 0.245, 0.1, 1.7), (a + 0.245, 0.1, 1.84), (a, 0.1, 1.84)], flat(KEY if i % 2 else "#f4f0e6", 0.8))
    kinds = [("#8fbf6a", 0.085), ("#d9601f", 0.05), ("#c8332a", 0.06), ("#5f9a40", 0.075), ("#7d4a6a", 0.08), ("#e2b23a", 0.055)]
    for row in range(2):
        for k in range(3):
            x0, y0, z = 0.09 + k * 0.61, 0.12 + row * 0.4, 0.36 + row * 0.32
            if row:
                g.box(x0, y0, 0.35, x0 + 0.58, y0 + 0.38, z, dark)
            for a in ((x0, y0, x0 + 0.58, y0 + 0.02), (x0, y0 + 0.36, x0 + 0.58, y0 + 0.38), (x0, y0, x0 + 0.02, y0 + 0.38), (x0 + 0.56, y0, x0 + 0.58, y0 + 0.38)):
                g.box(a[0], a[1], z, a[2], a[3], z + 0.17, wood)
            c, q = kinds[(k + row * 3) % 6]
            for _ in range(int(0.16 / q ** 2 * 0.45)):
                x, y = r.uniform(x0 + 0.05 + q, x0 + 0.53 - q), r.uniform(y0 + 0.04 + q * 0.6, y0 + 0.34 - q * 0.6)
                ball(g, x, y, z + r.uniform(0.1, 0.19), q, flat(c, 0.6))
            g.box(x0 + 0.2, y0 - 0.015, z + 0.03, x0 + 0.38, y0, z + 0.13, flat("#f7f3ea", 0.7))


def ball(g, x, y, z, q, m, n=7):
    for a in range(4):
        t0, t1 = math.pi * a / 4, math.pi * (a + 1) / 4
        for k in range(n):
            p0, p1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
            p = lambda t, f: (x + q * math.sin(t) * math.cos(f), y + q * math.sin(t) * math.sin(f), z + q * math.cos(t))
            g.quad([p(t1, p0), p(t1, p1), p(t0, p1), p(t0, p0)], m)


@item(2, 1)
def spuds(g):
    """Ziemniaki w siatkach i workach na drewnianych paletach."""
    r = g.r
    wood = mat("wood", "#a5814f")
    for x in (0.08, 1.04):
        for k in range(4):
            g.box(x, 0.14 + k * 0.2, 0.1, x + 0.88, 0.26 + k * 0.2, 0.14, wood)
        for y in (0.14, 0.44, 0.76):
            g.box(x, y, 0, x + 0.88, y + 0.08, 0.1, wood)
    sack = [flat(c, 0.95) for c in ("#b9935a", "#c29d66", "#ad874f")]
    for x0, top in ((0.08, 4), (1.04, 3)):
        for z in range(top):
            for i in range(2):
                for j in range(2):
                    x, y = x0 + 0.03 + i * 0.42 + r.uniform(-0.01, 0.01), 0.16 + j * 0.35 + r.uniform(-0.01, 0.01)
                    b, h = 0.14 + z * 0.19, 0.18
                    m = r.choice(sack)
                    lo = [(x + 0.04, y + 0.03), (x + 0.38, y + 0.03), (x + 0.38, y + 0.3), (x + 0.04, y + 0.3)]
                    mid = [(x, y), (x + 0.41, y), (x + 0.41, y + 0.33), (x, y + 0.33)]
                    for q in range(4):
                        k = (q + 1) % 4
                        g.quad([(*lo[q], b), (*lo[k], b), (*mid[k], b + h * 0.5), (*mid[q], b + h * 0.5)], m)
                        g.quad([(*mid[q], b + h * 0.5), (*mid[k], b + h * 0.5), (*lo[k], b + h), (*lo[q], b + h)], m)
                    g.quad([(*p, b + h) for p in lo], m)
                    if j == 0:
                        g.box(x + 0.12, y - 0.004, b + 0.05, x + 0.3, y + 0.01, b + 0.14, flat(KEY, 0.8))
    g.beam((1.0, 0.9, 0), (1.0, 0.9, 1.9), 0.05, flat(DARK))
    g.box(0.5, 0.87, 1.5, 1.5, 0.93, 1.95, flat(KEY))
    g.box(0.6, 0.86, 1.6, 1.4, 0.87, 1.85, flat("#f7f3ea"))


@item(3, 2)
def furniture(g):
    """Ekspozycja mebli: sofa, stolik, lampa na dywanie."""
    g.box(0.12, 0.12, 0, 2.88, 1.88, 0.09, mat("wood", "#8a6238"))
    g.box(0.35, 0.3, 0.09, 2.6, 1.75, 0.105, flat("#c9bfae", 0.95))
    g.model("sofa", 1.3, 1.36, 0, 1.0, 0.1, "#3f6f78")
    g.model("coffee-table", 1.3, 0.58, 0, 0.9, 0.1)
    g.model("floor-lamp", 2.62, 1.6, 0, 1.0, 0.1)
    g.box(2.5, 0.2, 0.09, 2.78, 0.26, 0.6, flat(KEY))


@item(2, 1)
def tools(g):
    """Ściana z narzędziami."""
    red, m = flat("#b8332a", 0.4), flat(STEEL, 0.35, 0.7)
    g.box(0.05, 0.84, 0, 1.95, 0.92, 2.0, flat("#4a5258", 0.6))
    g.box(0.05, 0.2, 0, 1.95, 0.86, 0.5, red, flat("#3a4046", 0.6))
    for k in range(4):
        g.box(0.12 + k * 0.45, 0.17, 0.08, 0.5 + k * 0.45, 0.2, 0.42, flat("#d9dcdd", 0.4, 0.5))
    for i in range(9):  # klucze, młotki i piły na ścianie
        x, h = 0.2 + i * 0.2, g.r.uniform(0.28, 0.5)
        g.beam((x, 0.81, 1.72), (x, 0.81, 1.72 - h), 0.045, g.r.choice([m, flat("#c58a3a", 0.6), flat("#2f6f9a", 0.5)]))
        g.box(x - 0.07, 0.77, 1.68, x + 0.07, 0.83, 1.78, m)
    for k in range(3):
        g.model("tool-case", 0.4 + k * 0.6, 0.5, 0, 0.85, 0.5, ["#b8332a", "#2f5f8f", "#d79a2f"][k])
    g.box(0.02, 0.78, 1.92, 1.98, 0.96, 2.14, flat(KEY))


@item(2, 1)
def tv(g):
    """Telewizory."""
    g.box(0.05, 0.8, 0, 1.95, 0.92, 2.1, flat("#33393f", 0.5))
    g.box(0.05, 0.3, 0, 1.95, 0.82, 0.55, flat(WHITE, 0.4))
    g.model("flat-screen-television", 1.0, 0.55, 0, 1.0, 0.55)
    g.box(0.47, 0.42, 0.72, 1.53, 0.43, 1.3, glow("#4f9fd8", 1.2))
    for x, c in ((0.12, "#e07a3a"), (0.74, "#58b070"), (1.36, "#6a6fd0")):
        g.box(x, 0.74, 1.46, x + 0.54, 0.8, 1.8, flat("#14171a", 0.3))
        g.box(x + 0.03, 0.735, 1.49, x + 0.51, 0.74, 1.77, glow(c, 1.1))
    g.box(0.02, 0.76, 1.9, 1.98, 0.96, 2.14, flat(KEY))


@item(5, 3)
def car(g):
    """Podest z samochodem."""
    g.box(0.15, 0.35, 0, 4.85, 2.65, 0.16, flat("#d9dcdd", 0.35), flat("#c3c8ca", 0.25))
    g.box(0.12, 0.32, 0, 4.88, 0.35, 0.08, flat(KEY))
    g.model("compact-hatchback", 2.5, 1.5, 90, 1.0, 0.17, KEY)


@item(2, 1)
def checkout(g):
    """Kasa."""
    g.model("service-counter-module", 1.0, 0.42, 0, 0.95)
    g.box(1.25, 0.3, 0.9, 1.62, 0.6, 1.0, flat(DARK, 0.4))
    g.beam((1.44, 0.5, 1.0), (1.44, 0.5, 1.2), 0.04, flat(DARK))
    g.box(1.24, 0.46, 1.12, 1.64, 0.5, 1.4, flat(DARK, 0.3))
    g.box(0.2, 0.18, 0.905, 1.05, 0.62, 0.925, flat("#23272a", 0.8))
    g.beam((1.88, 0.75, 0), (1.88, 0.75, 1.9), 0.05, flat(STEEL, 0.4, 0.5))
    g.box(1.62, 0.7, 1.7, 1.97, 0.8, 2.05, flat(KEY))


@item(2, 1)
def rack(g):
    """Regał magazynowy z kartonami."""
    blue, shelf = flat("#2f5f8f", 0.5, 0.3), flat("#d08a35", 0.5, 0.2)
    frame(g, 2, 0.95, 2.15, blue, 0.07)
    for z in (0.12, 0.82, 1.52):
        g.box(0.04, 0.08, z - 0.05, 1.96, 0.9, z, shelf)
        x = 0.1
        while x < 1.6:
            w, h = g.r.uniform(0.28, 0.5), g.r.uniform(0.28, 0.55)
            c = g.r.choice(["#b08a5c", "#a57e50", "#c09a6a"])
            g.box(x, 0.16, z, min(x + w, 1.92), 0.8, z + h, flat(c, 0.9))
            g.box(x, 0.155, z + h * 0.4, min(x + w, 1.92), 0.16, z + h * 0.55, flat("#e6dcc4", 0.8))
            x += w + 0.03


@item(1, 1)
def plant(g):
    g.model("floor-houseplant", 0.5, 0.5, 0, 1.05)


@item(1, 1)
def vending(g):
    g.model("vending-machine", 0.5, 0.52, 0, 0.86)


@item(1, 1)
def poster(g):
    """Stojak reklamowy."""
    g.model("sandwich-board-sign", 0.5, 0.5, 0, 1.1)
    g.box(0.2, 0.44, 1.08, 0.8, 0.56, 1.36, flat(KEY))


@item(2, 1)
def lounge(g):
    """Kącik do odpoczynku."""
    g.model("lounge-armchair", 0.45, 0.5, 10, 0.95)
    g.model("lounge-armchair", 1.55, 0.5, -10, 0.95)
    g.cyl(1.0, 0.45, 0, 0.42, 0.05, flat(DARK), n=10)
    g.cyl(1.0, 0.45, 0.42, 0.46, 0.24, mat("wood", "#b98a56"), n=20)


# --- zakłady -------------------------------------------------------------------------------
def cow(g, x, y, part, dark):
    """Krowa ze szkieletem: przeżuwa, schyla się po siano i macha ogonem; part 0..1 to miejsce w cyklu."""
    from rig import Rig
    r = Rig("cow-base")
    r.use("Idle", part)
    s = math.sin(2 * math.pi * part)
    r.aim("Neck", (0.1 * s, -0.75, -0.35 - 0.35 * s), "Head")
    r.turn("Head", 14 * s)
    r.turn("Tail", 22 * math.sin(2 * math.pi * part + 1), "Y")
    for me in r.bake():
        if dark:
            a = me.color_attributes[0]
            for c in a.data:
                if c.color[0] > c.color[2] * 1.6:
                    c.color = (*lin("#1f1b19")[:3], 1)
        g.meshes.append((me, Matrix.Translation((x, y, 0.06)) @ Matrix.Scale(1.05, 4)))
    r.drop()


@item(3, 2)
def tractor(g):
    g.model("compact-tractor", 1.5, 1.0, 90, 1.0, 0.0, "#b3282d")


def tuft(g, x, y, h, lean, stem, ear, r, thick=0.013):
    a = r.uniform(0, 6.28)
    tx, ty = x + math.cos(a) * lean, y + math.sin(a) * lean
    g.beam((x, y, 0.02), (tx, ty, h), thick, stem)
    if ear:
        g.beam((tx, ty, h - 0.02), (tx + math.cos(a) * 0.03, ty + math.sin(a) * 0.03, h + 0.12), thick * 2.6, ear)


def soil(g, color, ridge=0.045):
    """Ziemia w redlinach wzdłuż osi x; zagon wystaje o włos, żeby sąsiednie się stykały."""
    m, r = mat("soil", color), g.r
    n = 8
    for i in range(n):
        y0, y1 = i * 2 / n - 0.004, (i + 1) * 2 / n + 0.004
        c = (y0 + y1) / 2
        g.quad([(-0.01, y0, 0), (2.01, y0, 0), (2.01, c, ridge), (-0.01, c, ridge)], m)
        g.quad([(-0.01, c, ridge), (2.01, c, ridge), (2.01, y1, 0), (-0.01, y1, 0)], m)
    for _ in range(60):
        x, y, q = r.uniform(0, 1.95), r.uniform(0, 1.95), r.uniform(0.015, 0.04)
        g.box(x, y, 0, x + q, y + q, ridge + q, m)


def field(kind):
    def fn(g):
        r = g.r
        cs = lambda *c: [flat(q, 0.95) for q in c]
        if kind in ("wheat", "rye"):
            soil(g, "#8a6c3e", 0.02)
            stem = cs("#c9a650", "#bd9844", "#d3b460") if kind == "wheat" else cs("#a9a86a", "#9a9c5c", "#b7b57c")
            ear = cs("#e0bd62", "#d4ab4a", "#ecd084") if kind == "wheat" else cs("#c9c48c", "#d5cf9c", "#bdb97c")
            h, lean = (0.72, 0.05) if kind == "wheat" else (1.05, 0.12)
            for i in range(16):
                for k in range(34):
                    tuft(g, (k + r.uniform(0, 1)) * 2 / 34, (i + 0.5) * 2 / 16 + r.uniform(-0.03, 0.03), h * r.uniform(0.86, 1.08), lean, r.choice(stem), r.choice(ear), r)
        elif kind == "stubble":
            soil(g, "#9c7f4c", 0.02)
            ms = cs("#d3bb78", "#c4a866", "#dcc98d")
            for i in range(16):
                for k in range(20):
                    tuft(g, (k + r.uniform(0, 1)) / 10, (i + 0.5) / 8, r.uniform(0.08, 0.15), 0.01, r.choice(ms), None, r, 0.016)
            for _ in range(90):
                x, y, a = r.uniform(0.1, 1.9), r.uniform(0.1, 1.9), r.uniform(0, 3.14)
                g.beam((x, y, 0.04), (x + math.cos(a) * 0.16, y + math.sin(a) * 0.16, 0.06), 0.012, r.choice(ms))
        elif kind == "sprout":
            soil(g, "#674c33")
            ms = cs("#7fb04f", "#6fa044", "#93c05e")
            for i in range(8):
                for k in range(18):
                    for _ in range(3):
                        tuft(g, (k + 0.5) / 9 + r.uniform(-0.02, 0.02), (i + 0.5) / 4, r.uniform(0.11, 0.18), 0.06, r.choice(ms), None, r, 0.018)
        elif kind == "soil":
            soil(g, "#6b5036", 0.07)
        elif kind == "potato":
            soil(g, "#664b32", 0.12)
            ms, white = cs("#3f6f2c", "#4d8035", "#5a8f3e"), flat("#f2ecf4", 0.9)
            for i in range(4):
                for k in range(5):
                    x, y = (k + 0.5) * 0.4 + r.uniform(-0.03, 0.03), (i + 0.5) / 2
                    for _ in range(9):
                        ball(g, x + r.uniform(-0.13, 0.13), y + r.uniform(-0.12, 0.12), r.uniform(0.14, 0.36), r.uniform(0.06, 0.1), r.choice(ms), 5)
                    if r.random() < 0.5:
                        ball(g, x + 0.03, y - 0.05, 0.46, 0.035, white, 5)
        else:  # warzywa: kapusta, marchew, czerwona kapusta, sałata
            soil(g, "#6b4f34")
            for i, (a, b, q, step) in enumerate((("#8fbf6a", "#7fae5c", 0.17, 0.4), ("#4f8a36", "#68a548", 0.0, 0.14), ("#7d4a6a", "#94607f", 0.16, 0.4), ("#a5c94f", "#b7d862", 0.14, 0.34))):
                y, x = (i + 0.5) / 2, step / 2
                while x < 2:
                    if q:
                        ball(g, x, y, q * 0.75, q * 0.8, flat(a, 0.8), 8)
                        for k in range(7):
                            t = k * 0.9
                            g.quad([(x + math.cos(t - 0.45) * q * 0.6, y + math.sin(t - 0.45) * q * 0.6, 0.05), (x + math.cos(t + 0.45) * q * 0.6, y + math.sin(t + 0.45) * q * 0.6, 0.05),
                                    (x + math.cos(t + 0.35) * q * 1.4, y + math.sin(t + 0.35) * q * 1.4, q * 1.0), (x + math.cos(t - 0.35) * q * 1.4, y + math.sin(t - 0.35) * q * 1.4, q * 1.0)], flat(b, 0.8))
                    else:
                        g.cyl(x, y, 0.02, 0.09, 0.028, flat("#d9702a", 0.7), n=7)
                        for _ in range(6):
                            tuft(g, x, y, r.uniform(0.2, 0.34), 0.09, flat(r.choice([a, b]), 0.9), None, r, 0.016)
                    x += step
    return fn


FIELDS = ("wheat", "rye", "potato", "veg", "sprout", "soil", "stubble")
for _k in FIELDS:  # zagon 2 x 2 m na polu za podwórzem farmy; dwa obroty to dwa wyglądy
    ITEMS[f"field_{_k}"] = (2, 2, field(_k))
    FRAMES[f"field_{_k}"] = 1


def big(name, w, d, model, scale, turn=0):
    def fn(g):
        g.model(model, w / 2, d / 2, turn, scale)
    ITEMS[name] = (w, d, fn)
    FRAMES[name] = 1


big("yard_barn", 6, 7, "red-barn", 0.95)
big("yard_house", 6, 5, "gabled-farmhouse", 0.95)
big("yard_silo", 3, 3, "grain-silo", 1)
big("yard_scarecrow", 1, 1, "scarecrow", 0.9)
big("yard_bale", 1, 1, "hay-bale", 1)


@item(1, 1)
def yard_fence(g):
    """Metr płotu wzdłuż tylnej krawędzi pola."""
    m = mat("wood", "#a88f6c")
    g.beam((0.5, 0.96, 0), (0.5, 0.96, 1.05), 0.08, m)
    for z in (0.45, 0.85):
        g.beam((-0.01, 0.96, z), (1.01, 0.96, z), 0.06, m)


@item(4, 6)
def harvester(g):
    """Ten sam czerwony kombajn co na mapie, zmniejszony do skali podwórza."""
    from harvester import combine
    combine(g)
    g.v = [(2 + x * 0.62, 2.95 + y * 0.62, z * 0.62) for x, y, z in g.v]


@item(3, 3, frames=4)
def milking(g):
    """Dwa stanowiska dla krów: ściółka, przegrody, żłób z sianem i dojarka rurociągowa."""
    m, conc = flat("#b4bcc0", 0.3, 0.8), mat("concrete", "#a9a59b", 2.0, 2.0)
    r = g.r
    g.box(0.03, 0.05, 0, 2.97, 2.95, 0.05, conc)
    g.box(0.08, 0.95, 0.05, 2.92, 2.85, 0.07, mat("soil", "#c9a860"))
    straw = [flat(c, 0.95) for c in ("#d9bd74", "#c7a558", "#e6cf92")]
    for _ in range(260):
        x, y, a = r.uniform(0.15, 2.85), r.uniform(1.0, 2.8), r.uniform(0, 3.14)
        dx, dy = math.cos(a) * 0.11, math.sin(a) * 0.11
        g.beam((x - dx, y - dy, 0.08), (x + dx, y + dy, 0.08 + r.uniform(0, 0.05)), 0.012, r.choice(straw))
    # żłób
    g.box(0.05, 0.1, 0.05, 2.95, 0.18, 0.42, conc)
    g.box(0.05, 0.72, 0.05, 2.95, 0.8, 0.5, conc)
    for x in (0.05, 1.46, 2.87):
        g.box(x, 0.18, 0.05, x + 0.08, 0.72, 0.42, conc)
    for _ in range(300):
        x, y, a = r.uniform(0.15, 2.85), r.uniform(0.22, 0.68), r.uniform(0, 3.14)
        dx, dy, z = math.cos(a) * 0.09, math.sin(a) * 0.05, r.uniform(0.2, 0.44)
        g.beam((x - dx, y - dy, z), (x + dx, y + dy, z + r.uniform(-0.04, 0.06)), 0.013, flat(r.choice(["#8f9a4a", "#a8a85a", "#c2b468"]), 0.95))
    # przegrody z rur i karczownik
    for x in (0.08, 1.5, 2.92):
        g.beam((x, 0.8, 0.05), (x, 0.8, 1.75), 0.05, m)
        g.beam((x, 0.8, 1.15), (x, 2.3, 1.15), 0.045, m)
        g.beam((x, 2.3, 1.15), (x, 2.45, 0.95), 0.045, m)
        g.beam((x, 2.45, 0.95), (x, 2.3, 0.6), 0.045, m)
        g.beam((x, 2.3, 0.6), (x, 0.8, 0.6), 0.045, m)
    g.beam((0.08, 0.8, 1.3), (2.92, 0.8, 1.3), 0.045, m)
    # rurociąg mleczny z aparatami
    g.beam((0.08, 0.8, 1.72), (2.92, 0.8, 1.72), 0.06, flat("#e9eef0", 0.15, 0.6))
    for x in (1.5,):
        g.cyl(x + 0.02, 0.95, 1.2, 1.55, 0.1, flat("#eef3f5", 0.1, 0.1), n=16)
        g.cyl(x + 0.02, 0.95, 1.2, 1.38, 0.101, flat("#ffffff", 0.3), n=16)
        g.beam((x, 0.95, 1.55), (x, 0.8, 1.72), 0.03, flat(DARK))
        g.beam((x, 0.95, 1.2), (x - 0.25, 1.75, 0.62), 0.03, flat(DARK))
    for x in (0.42, 1.92):
        g.box(x, 0.755, 1.36, x + 0.5, 0.79, 1.6, flat(KEY))
        g.box(x + 0.08, 0.745, 1.42, x + 0.42, 0.76, 1.54, flat("#f7f3ea"))
    cow(g, 0.79, 1.72, FRAME / 4, True)
    cow(g, 2.21, 1.72, (FRAME / 4 + 0.4) % 1, False)


@item(3, 2)
def oven(g):
    """Piec piekarski i stół z chlebem."""
    g.model("clay-bread-oven", 0.95, 1.05, 0, 1.1)
    g.model("stainless-prep-table", 2.45, 1.0, 90, 0.95)
    for k in range(5):
        g.model("bread-loaf", 2.35, 0.55 + k * 0.23, 90, 1.2, 0.87)


@item(4, 2)
def saw(g):
    """Traka z kłodą."""
    m, y = flat("#3c6b4a", 0.5, 0.2), flat("#d9a92f", 0.5)
    for x in (0.2, 1.3, 2.7, 3.8):
        g.box(x - 0.06, 0.6, 0, x + 0.06, 1.4, 0.6, m)
    g.box(0.1, 0.62, 0.55, 3.9, 0.76, 0.66, flat(STEEL, 0.3, 0.7))
    g.box(0.1, 1.24, 0.55, 3.9, 1.38, 0.66, flat(STEEL, 0.3, 0.7))
    bark, cut = mat("wood", "#6a4a30"), flat("#d9b27a", 0.8)
    n = 14
    for x0, x1 in ((0.25, 1.75), (2.15, 3.7)):
        for k in range(n):
            a, b = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
            p = [(1.0 + 0.27 * math.cos(t), 0.93 + 0.27 * math.sin(t)) for t in (a, b)]
            g.quad([(x0, *p[0]), (x1, *p[0]), (x1, *p[1]), (x0, *p[1])], bark if x0 < 2 else cut)
            for x in (x0, x1):
                g.quad([(x, 1.0, 0.93), (x, *p[0]), (x, *p[1])], cut)
    g.box(1.8, 0.35, 0, 2.1, 0.55, 1.9, m)
    g.box(1.8, 1.45, 0, 2.1, 1.65, 1.9, m)
    g.box(1.75, 0.35, 1.6, 2.15, 1.65, 2.0, y)
    g.box(1.93, 0.5, 0.6, 1.97, 1.5, 1.6, flat("#d5dadd", 0.2, 0.9))
    for k in range(4):
        g.box(0.4, 1.62, 0.02 + k * 0.08, 1.6, 1.9, 0.08 + k * 0.08, cut)


@item(2, 2)
def bench(g):
    """Stół montażowy."""
    g.model("upgradeable-assembly-workbench", 1.0, 1.25, 0, 0.95)
    g.model("lounge-armchair", 0.55, 0.45, 25, 0.8, 0, "#c9b48a")
    g.box(1.2, 0.2, 0, 1.75, 0.6, 0.45, mat("wood", "#b98a56"))
    g.box(1.3, 0.25, 0.45, 1.65, 0.55, 0.75, mat("wood", "#8a6238"))


@item(3, 2)
def cart(g):
    """Wagonik na szynach i kosz z urobkiem."""
    r, wood = flat("#5a5450", 0.4, 0.6), mat("wood", "#5f4630")
    for k in range(6):
        g.box(0.15 + k * 0.52, 0.45, 0, 0.35 + k * 0.52, 1.55, 0.06, wood)
    for y in (0.72, 1.28):
        g.box(0.05, y - 0.03, 0.06, 2.95, y + 0.03, 0.15, r)
    g.model("mine-cart", 1.5, 1.0, 90, 1.0, 0.12)


@item(3, 3)
def furnace(g):
    """Piec hutniczy z rynną."""
    g.model("smelting-furnace", 1.5, 1.8, 0, 1.2)
    g.box(1.25, 0.1, 0.02, 1.75, 0.95, 0.16, flat("#4a4643", 0.8))
    g.box(1.38, 0.12, 0.13, 1.62, 0.95, 0.18, glow("#ff8a2a", 6))
    for k in range(3):
        g.box(2.35, 0.2 + k * 0.28, 0, 2.85, 0.42 + k * 0.28, 0.14, flat("#8f9aa2", 0.35, 0.8))


@item(2, 2)
def press(g):
    """Prasa."""
    body = flat("#3f6a86", 0.45, 0.2)
    g.box(0.15, 0.5, 0, 1.85, 1.85, 0.75, body, flat("#8f979b", 0.35, 0.6))
    g.box(0.15, 1.35, 0.75, 1.85, 1.85, 2.2, body)
    g.box(0.15, 0.6, 1.65, 1.85, 1.4, 2.2, body)
    g.box(0.15, 0.56, 1.8, 1.85, 0.6, 2.05, flat(KEY))
    g.cyl(1.0, 0.98, 1.15, 1.65, 0.14, flat("#d5dadd", 0.2, 0.9), n=16)
    g.box(0.6, 0.65, 1.0, 1.4, 1.3, 1.16, flat("#5c6468", 0.35, 0.7))
    g.box(0.5, 0.62, 0.75, 1.5, 1.25, 0.8, flat("#b9c0c4", 0.25, 0.8))
    g.box(1.6, 0.3, 0.8, 1.85, 0.5, 1.3, flat("#e0b43a", 0.5))
    g.cyl(1.72, 0.29, 1.1, 1.14, 0.05, flat("#c0302a", 0.4), n=12)


@item(3, 2)
def pump(g):
    """Pompa i zbiornik ropy."""
    m, pipe = flat("#3a4046", 0.4, 0.4), flat("#c9a13a", 0.45, 0.2)
    g.model("sump-return-pump", 0.75, 1.0, 0, 7.0)
    g.cyl(2.15, 1.1, 0.1, 1.6, 0.62, flat("#8f3b2c", 0.45, 0.2), n=28)
    g.cyl(2.15, 1.1, 1.6, 1.75, 0.62, flat("#8f3b2c", 0.45, 0.2), 0.2, 28)
    g.cyl(2.15, 1.1, 0.7, 0.95, 0.63, flat(KEY), n=28)
    for z in (0.35, 1.3):
        g.beam((0.9, 1.0, z), (1.6, 1.0, z), 0.12, pipe)
    g.beam((2.15, 0.45, 0.5), (2.15, 0.1, 0.5), 0.12, pipe)
    g.box(1.5, 0.45, 0, 2.8, 1.75, 0.1, m)


@item(3, 2)
def reactor(g):
    """Reaktor chemiczny z rurami."""
    s, pipe = flat("#dfe4e6", 0.22, 0.7), flat("#3f7f8c", 0.4, 0.2)
    for x, r, h in ((0.8, 0.58, 2.0), (2.1, 0.48, 1.6)):
        g.cyl(x, 1.1, 0.25, h, r, s, n=28)
        g.cyl(x, 1.1, h, h + 0.22, r, s, 0.12, 28)
        g.cyl(x, 1.1, h * 0.5, h * 0.5 + 0.14, r + 0.01, flat(KEY), n=28)
        for a in (0.8, 2.3, 3.9, 5.5):
            g.beam((x + r * 0.8 * math.cos(a), 1.1 + r * 0.8 * math.sin(a), 0), (x + r * 0.8 * math.cos(a), 1.1 + r * 0.8 * math.sin(a), 0.3), 0.09, flat(DARK))
    g.beam((0.8, 1.1, 2.2), (0.8, 1.1, 2.45), 0.12, pipe)
    g.beam((0.75, 1.1, 2.42), (2.15, 1.1, 2.42), 0.12, pipe)
    g.beam((2.1, 1.1, 1.8), (2.1, 1.1, 2.45), 0.12, pipe)
    g.beam((2.1, 0.6, 0.45), (2.75, 0.6, 0.45), 0.12, pipe)
    g.box(2.6, 0.35, 0, 2.95, 0.7, 1.15, flat(WHITE, 0.4))
    g.box(2.64, 0.345, 0.75, 2.91, 0.35, 1.05, glow("#58c08a", 1.4))


@item(4, 2)
def line(g):
    """Taśma montażowa telewizorów."""
    g.box(0.05, 0.6, 0.62, 3.95, 1.3, 0.74, flat("#5c6468", 0.4, 0.4), flat("#23272a", 0.8))
    for x in (0.25, 1.4, 2.6, 3.75):
        for y in (0.66, 1.24):
            g.beam((x, y, 0), (x, y, 0.62), 0.07, flat(STEEL, 0.4, 0.5))
    g.box(0.05, 0.57, 0.6, 3.95, 0.6, 0.76, flat(KEY))
    for k in range(4):
        x = 0.2 + k * 0.95
        g.box(x, 0.9, 0.76, x + 0.62, 0.98, 1.16, flat("#14171a", 0.3))
        g.box(x + 0.03, 0.895, 0.79, x + 0.59, 0.9, 1.13, glow("#4f9fd8", 1.0) if k % 2 else flat("#1d242a", 0.15))
    g.box(1.62, 1.35, 0, 1.9, 1.7, 2.1, flat(WHITE, 0.4))
    g.box(1.62, 0.7, 1.85, 1.9, 1.5, 2.1, flat(WHITE, 0.4))
    g.box(1.66, 0.74, 1.82, 1.86, 1.2, 1.85, glow("#ffffff", 4))


@item(4, 2, frames=4)
def packline(g):
    """Linia pakująca: kosz z towarem, taśma, zamykarka i kartony na rolkach."""
    s, dark = flat("#c9d0d3", 0.3, 0.7), flat("#24282b", 0.7)
    go = FRAME / 4
    for x in (0.95, 2.1, 3.0, 3.85):
        for y in (0.62, 1.32):
            g.beam((x, y, 0), (x, y, 0.72), 0.06, s)
    g.box(0.75, 0.6, 0.7, 3.95, 1.35, 0.78, s, dark)
    g.box(0.75, 0.56, 0.68, 3.95, 0.6, 0.84, flat(KEY))
    for k in range(16):  # listwy taśmy i rolki
        x = 0.8 + (k + go) * 0.2 % 3.1
        g.box(x, 0.64, 0.78, x + 0.03, 1.31, 0.787, flat("#3b4247", 0.6))
    # kosz zasypowy
    for a, b in (((0.05, 0.45), (0.95, 0.45)), ((0.95, 0.45), (0.95, 1.5)), ((0.95, 1.5), (0.05, 1.5)), ((0.05, 1.5), (0.05, 0.45))):
        c = (0.5, 0.97)
        q = lambda p, k: (c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k)
        g.quad([(*q(a, 0.4), 0.95), (*q(b, 0.4), 0.95), (*b, 1.65), (*a, 1.65)], s)
        g.quad([(*b, 1.64), (*a, 1.64), (*q(a, 0.4), 0.96), (*q(b, 0.4), 0.96)], s)
    for x in (0.1, 0.9):
        for y in (0.5, 1.45):
            g.beam((x, y, 0), (x, y, 1.6), 0.05, s)
    r = g.r
    for _ in range(70):
        ball(g, r.uniform(0.15, 0.85), r.uniform(0.55, 1.4), 1.52 + r.uniform(0, 0.12), 0.075, flat(r.choice(["#b98d50", "#8fbf6a", "#d9772f"]), 0.7), 6)
    # zamykarka
    g.box(1.75, 0.45, 0.8, 1.85, 1.5, 1.75, flat("#eef0ef", 0.35))
    g.box(2.45, 0.45, 0.8, 2.55, 1.5, 1.75, flat("#eef0ef", 0.35))
    g.box(1.75, 0.45, 1.55, 2.55, 1.5, 1.95, flat("#eef0ef", 0.35))
    g.box(1.8, 0.44, 1.62, 2.1, 0.45, 1.85, glow("#58c08a" if FRAME % 2 else "#4f9fd8", 1.4))
    g.box(2.2, 0.43, 1.66, 2.45, 0.45, 1.8, flat(KEY))
    h = 1.28 - 0.14 * abs(math.sin(math.pi * go))
    g.box(1.95, 0.7, h, 2.35, 1.25, h + 0.12, dark)
    for y in (0.85, 1.1):
        g.beam((2.15, y, h + 0.1), (2.15, y, 1.6), 0.05, flat("#d5dadd", 0.2, 0.9))
    g.cyl(2.15, 1.38, 1.95, 2.12, 0.035, flat("#e0b43a"), n=8)
    # kartony jadą: przed zamykarką otwarte z towarem, za nią zaklejone
    for k in range(4):
        x = 0.95 + (k + go) * 0.72
        if x > 3.45:
            continue
        box = flat("#bd9460", 0.9)
        if x < 1.85:
            for a in ((x, 0.76, x + 0.42, 0.78), (x, 1.16, x + 0.42, 1.18), (x, 0.76, x + 0.02, 1.18), (x + 0.4, 0.76, x + 0.42, 1.18)):
                g.box(a[0], a[1], 0.79, a[2], a[3], 1.06, box)
            for i in range(3):
                for j in range(3):
                    ball(g, x + 0.09 + i * 0.12, 0.85 + j * 0.12, 1.0, 0.065, flat(["#b98d50", "#8fbf6a", "#d9772f"][(i + j) % 3], 0.7), 6)
        else:
            g.box(x, 0.76, 0.79, x + 0.42, 1.18, 1.09, box)
            g.box(x + 0.18, 0.755, 0.79, x + 0.24, 1.185, 1.096, flat("#e6dcc4", 0.6))
            g.box(x + 0.05, 0.752, 0.86, x + 0.16, 0.76, 1.0, flat(KEY))
    for k in range(3):  # gotowe kartony na palecie
        g.box(2.75, 1.5, 0.1 + k * 0.3, 3.2, 1.92, 0.38 + k * 0.3, flat("#b58c58", 0.9))
        if k < 2:
            g.box(3.26, 1.5, 0.1 + k * 0.3, 3.71, 1.92, 0.38 + k * 0.3, flat("#c09a6a", 0.9))
    g.box(2.7, 1.46, 0, 3.78, 1.96, 0.1, mat("wood", "#a5814f"))


@item(5, 4)
def robot(g):
    """Stanowisko spawania karoserii: robot i auto w kolorze firmy."""
    o, d = flat("#e2791f", 0.4), flat("#2c3136", 0.4)
    g.box(0.1, 0.1, 0, 4.9, 2.7, 0.02, flat("#d6b23a", 0.8), flat("#8d9396", 0.8))
    g.box(0.35, 0.45, 0, 4.65, 2.35, 0.3, flat("#5c6468", 0.5, 0.4))
    g.model("compact-hatchback", 2.5, 1.4, 90, 1.0, 0.3, KEY)
    for x, k in ((1.3, 1), (3.7, -1)):
        g.cyl(x, 3.4, 0, 0.4, 0.4, d, n=20)
        g.cyl(x, 3.4, 0.4, 0.9, 0.28, o, n=20)
        g.beam((x, 3.4, 0.85), (x + 0.1 * k, 3.25, 2.1), 0.28, o)
        g.beam((x + 0.1 * k, 3.25, 2.1), (x + 0.45 * k, 2.2, 2.0), 0.22, o)
        g.beam((x + 0.45 * k, 2.2, 2.0), (x + 0.5 * k, 2.0, 1.65), 0.12, d)
        g.cyl(x + 0.1 * k, 3.25, 2.0, 2.2, 0.2, d, n=16)


# --- ściany i podłogi ------------------------------------------------------------------------
H = 2.9
WALLS = {
    "plaster": (("plaster", "#ece4d2"), "#8a7a66"),
    "firm": (("plaster", "#f3f1ec"), KEY),
    "wood": (("wood", "#a5794e"), "#5f4630"),
    "brick": (("brick", "#a8654a"), "#4a4643"),
    "steel": (("seam", "#c3cacd", 0.5), "#5c6468"),
}
FLOORS = {
    "tiles": lambda g, m: checker(g, "#e6e1d6", "#c9beaa", 0.35),
    "firm": lambda g, m: checker(g, "#f1eee8", KEY, 0.4),
    "wood": lambda g, m: [g.quad([(x, y / 5, 0), (x + 1, y / 5, 0), (x + 1, y / 5 + 0.2, 0), (x, y / 5 + 0.2, 0)], mat("wood", ["#b58a5c", "#a97e50", "#bf9466", "#b08456"][(x % 2 * 3 + y % 10 * 7) % 4])) for x in range(-4, 4) for y in range(-20, 20)],
    "stone": lambda g, m: checker(g, "#b9bcbb", "#adb1b0", 0.5),
    "concrete": lambda g, m: g.rect(-4, -4, 4, 4, 0, mat("concrete", "#a9aaa6", 2.0, 2.0)),
    "dirt": lambda g, m: loose(g, "#94805c", ("#a8946e", "#7d6b4b", "#b5a27c"), 700, 0.045),
    "cobble": lambda g, m: cobble(g),
    "grass": lambda g, m: turf(g),
}


def tiled(n, seed, fn):
    """To samo w każdym kaflu 2 x 2 pola, więc sąsiednie kafle się zgadzają."""
    import random
    r = random.Random(seed)
    for _ in range(n):
        x, y = r.uniform(0, 2), r.uniform(0, 2)
        s = r.random()
        for i in (-2, 0, 2):
            for j in (-2, 0, 2):
                fn(x + i, y + j, random.Random(s))


def loose(g, base, stones, n, size):
    g.rect(-4, -4, 4, 4, 0, flat(base, 0.95))

    def one(x, y, r):
        q = r.uniform(0.25, 1) ** 2 * size
        ball(g, x, y, 0, q, flat(r.choice(stones), 0.95), 5)
    tiled(n, 4, one)


def cobble(g):
    g.rect(-4, -4, 4, 4, 0, flat("#6f675a", 0.95))
    import random
    for i in range(-16, 16):
        for j in range(-20, 20):
            r = random.Random((i % 8) * 31 + (j % 10) * 7)
            x, y = i * 0.25 + (0.125 if j % 2 else 0), j * 0.2
            m = flat(r.choice(["#a29a8c", "#8f887b", "#b0a899", "#99917f"]), 0.85)
            e, z = 0.022, 0.03 + r.uniform(0, 0.012)
            lo = [(x + e, y + e), (x + 0.25 - e, y + e), (x + 0.25 - e, y + 0.2 - e), (x + e, y + 0.2 - e)]
            up = [(x + 2 * e, y + 2 * e), (x + 0.25 - 2 * e, y + 2 * e), (x + 0.25 - 2 * e, y + 0.2 - 2 * e), (x + 2 * e, y + 0.2 - 2 * e)]
            for k in range(4):
                n = (k + 1) % 4
                g.quad([(*lo[k], 0), (*lo[n], 0), (*up[n], z), (*up[k], z)], m)
            g.quad([(*p, z) for p in up], m)


def turf(g):
    g.rect(-4, -4, 4, 4, 0, flat("#566e2c", 0.95))
    ms = ["#6b8436", "#7a9440", "#5c7530", "#87a04a"]

    def blade(x, y, r):
        a, h = r.uniform(0, 6.28), r.uniform(0.05, 0.13)
        c, s, m = math.cos(a), math.sin(a), flat(r.choice(ms), 0.95)
        g.quad([(x - 0.012 * s, y + 0.012 * c, 0), (x + 0.012 * s, y - 0.012 * c, 0), (x + c * 0.05 + 0.004 * s, y + s * 0.05 - 0.004 * c, h), (x + c * 0.05 - 0.004 * s, y + s * 0.05 + 0.004 * c, h)], m)
    tiled(1500, 8, blade)


def checker(g, a, b, rough):
    for x in range(-8, 8):
        for y in range(-8, 8):
            g.box(x / 2 + 0.008, y / 2 + 0.008, -0.02, x / 2 + 0.492, y / 2 + 0.492, 0, flat(a if (x + y) % 2 else b, rough))
    g.rect(-4, -4, 4, 4, -0.004, flat("#9a9488", 0.9))


def wall(style, side, kind):
    """Jedno pole ściany; side 0 to ściana wzdłuż X, 1 wzdłuż Y."""
    (m, base) = WALLS[style]
    g = Mesh(style)
    face, foot, cap = mat(*m), flat(base, 0.6), flat("#d9d3c6", 0.8)
    a, b = -0.02, 1.02

    def quad(u0, z0, u1, z1, out, mt):
        if side == 0:
            g.quad([(u0, -out, z0), (u1, -out, z0), (u1, -out, z1), (u0, -out, z1)], mt, [(u0, z0), (u1, z0), (u1, z1), (u0, z1)])
        else:
            g.quad([(out, 1 - u0, z0), (out, 1 - u1, z0), (out, 1 - u1, z1), (out, 1 - u0, z1)][::-1], mt, [(u1, z0), (u0, z0), (u0, z1), (u1, z1)][::-1])

    def slab(u0, z0, u1, z1, out, mt):
        if side == 0:
            g.box(u0, -out, z0, u1, 0.0, z1, mt)
        else:
            g.box(0.0, 1 - u1, z0, out, 1 - u0, z1, mt)
    quad(a, 0, b, H, 0, face)
    slab(a, 0, b, 0.12, 0.03, foot)
    if style == "firm":
        slab(a, 2.46, b, 2.7, 0.012, foot)
    if side == 0:
        g.box(a, 0, H - 0.02, b, 0.14, H, cap)
    else:
        g.box(-0.14, a, H - 0.02, 0, b, H, cap)
    fr = flat("#4a4f53" if style in ("steel", "brick") else "#f4f1ea", 0.5)
    if kind == "window":
        slab(a, 0.95, b, 1.03, 0.05, fr)
        slab(a, 2.32, b, 2.4, 0.05, fr)
        slab(a, 0.95, a + 0.05, 2.4, 0.04, fr)
        slab(b - 0.05, 0.95, b, 2.4, 0.04, fr)
        quad(a + 0.05, 1.03, b - 0.05, 2.32, 0.012, glow("#bfe0f2", 0.9))
    if kind == "door":
        slab(0.02, 0, 0.98, 2.35, 0.04, fr)
        quad(0.08, 0.05, 0.92, 2.28, 0.05, glow("#d4ecf7", 1.0))
        slab(0.48, 0.05, 0.52, 2.28, 0.055, fr)
        slab(0.55, 1.0, 0.58, 1.35, 0.09, flat(DARK, 0.3, 0.7))
        slab(-0.02, 2.42, 1.02, 2.72, 0.09, flat(KEY))
    return g


# --- ludzie ----------------------------------------------------------------------------------
PEOPLE = {  # nazwa -> (model, część ubrania w barwach firmy)
    "guest1": ("graduate-student", None), "guest2": ("salaryman-commuter", None), "guest3": ("slot-tourist", None), "guest4": ("standing-worker-on-a", None),
    "guest5": ("trainspotter", None), "guest6": ("school-student", None),
    "clerk1": ("shopkeeper", "coat"), "clerk2": ("pumpkin-stand-keeper", "coat"),
    "worker1": ("construction-worker", None), "worker2": ("tradesman", "coat"), "farmer1": ("villager", None),
}
WALK, WORK, DIRS = 6, 4, 8


def pose(name, cloth):
    """Zamrożone siatki: kroki, stanie i praca rękami."""
    import models
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=models.model_path(name))
    new = [o for o in bpy.data.objects if o not in before]
    rig = next(o for o in new if o.type == "ARMATURE")
    parts = [o for o in new if o.type == "MESH" and any(m.type == "ARMATURE" for m in o.modifiers)]
    act = {a.name.split(".")[0]: a for a in bpy.data.actions}
    for t in rig.animation_data.nla_tracks:
        t.mute = True

    def use(action, frame):
        a = act[action]
        rig.animation_data.action = a
        if hasattr(rig.animation_data, "action_slot") and a.slots:
            rig.animation_data.action_slot = a.slots[0]
        sc.frame_set(int(frame), subframe=frame % 1)

    def bake():
        bpy.context.view_layer.update()
        dg = bpy.context.evaluated_depsgraph_get()
        out = []
        for o in parts:
            e = o.evaluated_get(dg)
            me = bpy.data.meshes.new_from_object(e, preserve_all_data_layers=True, depsgraph=dg)
            me.transform(o.matrix_world)
            if cloth and f"attach-{cloth}" in o.name:
                me.materials.clear()
                me.materials.append(flat(KEY, 0.8))
            out.append(me)
        return out
    frames = []
    for k in range(WALK):
        use("Walk", 32 * k / WALK)
        frames.append(bake())
    use("Idle", 0)
    frames.append(bake())
    for k in range(WORK):
        use("Idle", 0)
        rig.animation_data.action = None
        s = math.sin(2 * math.pi * k / WORK)
        for side, sg in (("Left", 1), ("Right", -1)):
            for bone, ang in (("Arm", 42 + 9 * s * sg), ("ForeArm", 30 - 12 * s * sg)):
                b = rig.pose.bones[side + bone]
                b.rotation_mode = "QUATERNION"
                bpy.context.view_layer.update()
                # obrót wokół osi X świata: ręce wysunięte przed siebie
                M = rig.matrix_world @ b.matrix
                P = M.translation
                R = Matrix.Translation(P) @ Matrix.Rotation(math.radians(-ang * (1 if bone == "Arm" else 1)), 4, "X") @ Matrix.Translation(-P)
                b.matrix = rig.matrix_world.inverted() @ R @ M
        bpy.context.view_layer.update()
        frames.append(bake())
    for o in new:
        bpy.data.objects.remove(o, do_unlink=True)
    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a)
    return frames


def spot(px, py):
    a, b = px / studio.S * math.sqrt(2), py / studio.S * 2 * math.sqrt(2)
    return (a - b) / 2, (a + b) / 2


def person(name):
    model, cloth = PEOPLE[name]
    frames = pose(model, cloth)
    cw, ch, foot = 96, 132, (42, 22)
    obs = []
    n = len(frames)
    for d in range(DIRS):
        for i, parts in enumerate(frames):
            x, y = spot(i * cw + foot[0], (DIRS - 1 - d) * ch + foot[1])
            m = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(-2 * math.pi * d / DIRS + math.pi / 2, 4, "Z")
            for me in parts:
                ob = bpy.data.objects.new(name, me)
                ob.matrix_world = m
                sc.collection.objects.link(ob)
                obs.append(ob)
    ground.is_shadow_catcher, ground.visible_camera, ground.hide_render = True, True, False
    studio.shoot(f"{args.out}/{name}.png", (0, 0, n * cw, DIRS * ch), args.samples)
    json.dump({"sheet": True, "cell": [cw, ch], "foot": [foot[0], ch - foot[1]], "cols": n, "dirs": DIRS, "walk": WALK, "work": WORK}, open(f"{args.out}/{name}.json", "w"))
    for o in obs:
        bpy.data.objects.remove(o)


# --- obrazki ---------------------------------------------------------------------------------
def shoot(label, obs, shadow, meta):
    lo, hi = studio.bounds(obs)
    q = 4
    grow = 26 if shadow else 0
    rect = [math.floor(lo[0] / q) * q - q, math.floor(lo[1] / q) * q - q - grow // 3, math.ceil(hi[0] / q) * q + q + grow, math.ceil(hi[1] / q) * q + q]
    ground.is_shadow_catcher = ground.visible_camera = shadow
    ground.hide_render = not shadow
    studio.shoot(f"{args.out}/{label}.png", rect, args.samples)
    json.dump({**meta, "rect": rect}, open(f"{args.out}/{label}.json", "w"))
    for o in obs:
        bpy.data.objects.remove(o, do_unlink=True)


def equipment(name, turn, frame=0):
    global FRAME
    FRAME = frame
    w, d, fn = ITEMS[name]
    g = Kit(name)
    fn(g)
    obs = [g.build(f"{name}_{turn}", sc.collection)] + studio.spawn(g, sc.collection)
    for me, m in g.meshes:
        ob = bpy.data.objects.new(name, me)
        ob.matrix_world = m
        sc.collection.objects.link(ob)
        obs.append(ob)
    # po obrocie obrys znów zaczyna się w (0, 0) i biegnie w głąb gry, czyli ku -Y
    fw, fd = (d, w) if turn % 2 else (w, d)
    m = Matrix.Translation((fw / 2, -fd / 2, 0)) @ Matrix.Rotation(math.pi / 2 * turn, 4, "Z") @ Matrix.Translation((-w / 2, -d / 2, 0))
    bpy.context.view_layer.update()
    for o in obs:
        o.matrix_world = m @ o.matrix_world
    if args.icons:
        bpy.context.view_layer.update()
        studio.icon(f"{args.out}/{name if name.startswith('goods_') else f'item_{name}'}.png", obs, 336, 240, args.samples)
        for o in obs:
            bpy.data.objects.remove(o, do_unlink=True)
        return
    shoot(f"{name}_{turn}" + (f".{frame}" if frame else ""), obs, True, {"w": fw, "d": fd})


def flooring(name):
    g = Mesh(name)
    FLOORS[name](g, None)
    ob = g.build(name, sc.collection)
    ground.hide_render = True
    # kafel 2 x 2 pola: wycinamy romb w pakowaniu, dlatego wzór wychodzi poza niego
    studio.shoot(f"{args.out}/floor_{name}.png", (-CELL, 0, CELL, CELL), args.samples)
    json.dump({"floor": True, "rect": [-CELL, 0, CELL, CELL]}, open(f"{args.out}/floor_{name}.json", "w"))
    bpy.data.objects.remove(ob, do_unlink=True)


TURNS = {"yard_barn": 1, "yard_house": 1, "yard_silo": 1, "yard_scarecrow": 1, "yard_bale": 2, "yard_fence": 2, **{f"field_{k}": 2 for k in FIELDS}}  # reszta w czterech obrotach
jobs = [("item", n, (t, f)) for n in ITEMS for t in range(TURNS.get(n, 4)) for f in range(FRAMES[n])]
jobs += [("wall", f"wall_{s}_{side}_{k}", (s, side, k)) for s in WALLS for side in (0, 1) for k in ("plain", "window", "door")]
jobs += [("floor", f, 0) for f in FLOORS] + [("person", p, 0) for p in PEOPLE]
if args.icons:
    from goods import GOODS
    jobs = [("item", n, (0, 0)) for n in ITEMS if not n.startswith(("yard_", "field_", "harvester"))]
    ITEMS.update({f"goods_{n}": (1, 1, fn) for n, fn in GOODS.items()})
    jobs += [("item", f"goods_{n}", (0, 0)) for n in GOODS]
if args.only:
    jobs = [j for j in jobs if any(j[1].startswith(p) or f"{j[0]}:" == p for p in args.only.split(","))]
i, n = map(int, args.shard.split("/"))
for kind, name, extra in jobs[i::n]:
    label = {"item": f"{name}_{extra[0]}" + (f".{extra[1]}" if extra[1] else "") if kind == "item" else "", "floor": f"floor_{name}"}.get(kind, name)
    if not args.icons and os.path.exists(f"{args.out}/{label}.json") and not args.force:
        continue
    if kind == "item":
        equipment(name, *extra)
    elif kind == "person":
        person(name)
    elif kind == "floor":
        flooring(name)
    else:
        style, side, k = extra
        shoot(label, [wall(style, side, k).build(label, sc.collection)], False, {"w": 1, "d": 1})
    print("@", label, flush=True)
sys.stdout.flush()
