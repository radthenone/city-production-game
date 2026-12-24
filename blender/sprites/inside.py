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

ITEMS = {}


class Kit(Mesh):
    """Każdy kolejny klocek jest o włos większy, żeby stykające się ściany nie migotały."""
    n = 0

    def box(self, x0, y0, z0, x1, y1, z1, *a):
        self.n += 1
        e = self.n * 0.00025
        super().box(x0 - e, y0 - e, z0, x1 + e, y1 + e, z1 + e, *a)


def item(w, d):
    def deco(fn):
        ITEMS[fn.__name__] = (w, d, fn)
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
def cow(g, x, y, c):
    m, d, pink = flat(c, 0.9), flat("#2a2320", 0.9), flat("#d9a090", 0.9)
    g.beam((x, y - 0.8, 1.05), (x, y + 0.85, 1.08), 0.62, m)
    g.beam((x + 0.03, y - 0.2, 1.1), (x + 0.03, y + 0.35, 1.12), 0.66, d)
    g.beam((x, y - 0.75, 1.25), (x, y - 1.15, 1.42), 0.32, m)
    g.beam((x, y - 1.1, 1.42), (x, y - 1.32, 1.26), 0.24, d)
    g.box(x - 0.16, y + 0.35, 0.62, x + 0.16, y + 0.65, 0.8, pink)
    for a in (-0.22, 0.22):
        for b in (-0.62, 0.7):
            g.beam((x + a, y + b, 0), (x + a, y + b, 0.8), 0.13, m)
        g.beam((x + a * 0.7, y - 1.05, 1.56), (x + a * 1.3, y - 1.05, 1.68), 0.06, flat("#e8dcc0"))


@item(3, 2)
def tractor(g):
    g.model("compact-tractor", 1.5, 1.0, 90, 1.0, 0.0, "#b3282d")


@item(3, 3)
def milking(g):
    """Stanowisko udojowe."""
    m = flat(STEEL, 0.35, 0.7)
    g.box(0.05, 0.05, 0, 2.95, 2.95, 0.03, flat("#c9b27a", 0.95))
    for x in (0.1, 1.05, 2.0):
        g.rail(x, 0.5, x, 2.7, 0, 1.15, m, 1.1)
    cow(g, 0.58, 1.75, "#efeae0")
    cow(g, 1.53, 1.75, "#7a4a30")
    g.cyl(2.5, 1.9, 0.2, 1.5, 0.36, flat("#dfe4e6", 0.25, 0.6), n=24)
    g.cyl(2.5, 1.9, 1.5, 1.66, 0.36, flat("#dfe4e6", 0.25, 0.6), 0.1, 24)
    g.beam((0.4, 2.6, 1.5), (2.5, 2.6, 1.5), 0.07, m)
    g.beam((2.5, 2.6, 1.5), (2.5, 1.9, 1.62), 0.07, m)
    g.model("milk-churn", 2.3, 0.7, 0, 1.0)
    g.model("milk-churn", 2.7, 0.9, 0, 1.0)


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
}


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


def equipment(name, turn):
    w, d, fn = ITEMS[name]
    g = Kit(name)
    fn(g)
    obs = [g.build(f"{name}_{turn}", sc.collection)] + studio.spawn(g, sc.collection)
    # po obrocie obrys znów zaczyna się w (0, 0) i biegnie w głąb gry, czyli ku -Y
    fw, fd = (d, w) if turn % 2 else (w, d)
    m = Matrix.Translation((fw / 2, -fd / 2, 0)) @ Matrix.Rotation(math.pi / 2 * turn, 4, "Z") @ Matrix.Translation((-w / 2, -d / 2, 0))
    bpy.context.view_layer.update()
    for o in obs:
        o.matrix_world = m @ o.matrix_world
    shoot(f"{name}_{turn}", obs, True, {"w": fw, "d": fd})


def flooring(name):
    g = Mesh(name)
    FLOORS[name](g, None)
    ob = g.build(name, sc.collection)
    ground.hide_render = True
    # kafel 2 x 2 pola: wycinamy romb w pakowaniu, dlatego wzór wychodzi poza niego
    studio.shoot(f"{args.out}/floor_{name}.png", (-CELL, 0, CELL, CELL), args.samples)
    json.dump({"floor": True, "rect": [-CELL, 0, CELL, CELL]}, open(f"{args.out}/floor_{name}.json", "w"))
    bpy.data.objects.remove(ob, do_unlink=True)


jobs = [("item", n, t) for n in ITEMS for t in range(4)]
jobs += [("wall", f"wall_{s}_{side}_{k}", (s, side, k)) for s in WALLS for side in (0, 1) for k in ("plain", "window", "door")]
jobs += [("floor", f, 0) for f in FLOORS] + [("person", p, 0) for p in PEOPLE]
if args.only:
    jobs = [j for j in jobs if any(j[1].startswith(p) or f"{j[0]}:" == p for p in args.only.split(","))]
i, n = map(int, args.shard.split("/"))
for kind, name, extra in jobs[i::n]:
    label = {"item": f"{name}_{extra}", "floor": f"floor_{name}"}.get(kind, name)
    if os.path.exists(f"{args.out}/{label}.json") and not args.force:
        continue
    if kind == "item":
        equipment(name, extra)
    elif kind == "person":
        person(name)
    elif kind == "floor":
        flooring(name)
    else:
        style, side, k = extra
        shoot(label, [wall(style, side, k).build(label, sc.collection)], False, {"w": 1, "d": 1})
    print("@", label, flush=True)
sys.stdout.flush()
