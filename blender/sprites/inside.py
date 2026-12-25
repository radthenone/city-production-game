"""Wnętrza: wyposażenie sklepów i zakładów, ściany, podłogi i ludzie z gotowym chodem.

python inside.py <katalog> [--only początek,dokładna_nazwa=,rodzaj:] [--shard 0/2] [--samples 48] [--force]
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

import goods
import hall
import store
import wares  # przed odczytem SHELVES, bo dopisuje tam swoje półki
import daily  # noqa: F401  (dopisuje półki, palety i maszyny tak samo jak wares)
from shop import PLAIN, SHELVES, clear, trolley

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
    """Każdy kolejny klocek jest o włos większy, żeby stykające się ściany nie migotały; co 24 od nowa, bo na półkach są ich setki."""
    n = 0

    def __init__(self, seed=0):
        super().__init__(seed)
        self.meshes = []  # gotowe siatki z położeniem

    def box(self, x0, y0, z0, x1, y1, z1, *a):
        self.n += 1
        e = self.n % 24 * 0.00025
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


FILLS = {"": 1, ".half": 0.5, ".empty": 0}  # końcówka nazwy obrazka: ile towaru leży na półkach
for _n, (_w, _d, _fn) in {**SHELVES, **store.STORE}.items():
    for _k, _q in FILLS.items():
        if "~" in _n and not _q:
            continue  # pusta półka wygląda tak samo jak w pierwszym zestawie
        ITEMS[_n + _k], FRAMES[_n + _k] = (_w, _d, lambda g, fn=_fn, q=_q: fn(g, q)), 1
for _n, (_w, _d, _fn) in {**PLAIN, **store.PLAIN, **hall.ITEMS}.items():
    ITEMS[_n], FRAMES[_n] = (_w, _d, _fn), 1
for _n, (_w, _d, _fn, _k) in wares.MACHINES.items():
    ITEMS[_n], FRAMES[_n] = (_w, _d, lambda g, fn=_fn: fn(g, FRAME / 4)), _k

WHITE, DARK, STEEL = "#eceae4", "#2c3136", "#9aa3a8"


def frame(g, w, d, h, m, posts=0.05):
    for x in (0.06, w - 0.06):
        for y in (0.1, d - 0.08):
            g.beam((x, y, 0), (x, y, h), posts, m)


def ball(g, x, y, z, q, m, n=7):
    for a in range(4):
        t0, t1 = math.pi * a / 4, math.pi * (a + 1) / 4
        for k in range(n):
            p0, p1 = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
            p = lambda t, f: (x + q * math.sin(t) * math.cos(f), y + q * math.sin(t) * math.sin(f), z + q * math.cos(t))
            g.quad([p(t1, p0), p(t1, p1), p(t0, p1), p(t0, p0)], m)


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


def animal(name, model, scale, bend):
    """Zwierzę ze szkieletem bez gotowych ruchów; bend ustawia pozę klatki."""
    def fn(g):
        from rig import Rig
        r = Rig(model)
        bpy.context.view_layer.update()
        bend(r, FRAME)
        for me in r.bake():
            g.meshes.append((me, Matrix.Translation((0.5, 0.5, 0)) @ Matrix.Scale(scale, 4)))
        r.drop()
    ITEMS[name] = (1, 1, fn)
    FRAMES[name] = 4


def peck(r, k):
    r.turn("Neck", [0, 50, 75, 25][k])


def wag(r, k):
    r.use("Idle", k / 4)
    if "Tail" in r.rig.pose.bones:
        r.turn("Tail", [0, 25, 0, -25][k], "Y")


animal("yard_hen", "village-chicken", 1.15, peck)
animal("yard_dog", "farm-dog", 0.95, wag)
big("yard_barrow", 1, 1, "wheelbarrow", 0.9)


@item(2, 2)
def yard_tree(g):
    """Jabłoń z owocami."""
    r, bark = g.r, flat("#6b5138", 0.95)
    g.cyl(1, 1, 0, 1.0, 0.13, bark, r1=0.1, n=10)
    for a in range(5):
        t = a * 1.257
        g.beam((1, 1, 0.9), (1 + math.cos(t) * 0.55, 1 + math.sin(t) * 0.55, 1.55), 0.08, bark)
    ms = [flat(c, 0.9) for c in ("#4f7f35", "#5c9040", "#6ba14a", "#467431")]
    for _ in range(260):
        t, u = r.uniform(0, 6.283), r.uniform(-0.75, 1)
        q = math.sqrt(1 - u * u) * r.uniform(0.75, 1.0)
        ball(g, 1 + math.cos(t) * q * 0.95, 1 + math.sin(t) * q * 0.95, 2.05 + u * 0.8, r.uniform(0.12, 0.2), r.choice(ms), 6)
    for _ in range(34):
        t, u = r.uniform(0, 6.283), r.uniform(-0.6, 0.8)
        q = math.sqrt(1 - u * u) * 1.08
        ball(g, 1 + math.cos(t) * q, 1 + math.sin(t) * q, 2.05 + u * 0.88, 0.06, flat("#c8322b", 0.4), 8)


def lay(g, fn, x, y, scale=1.0):
    """Towar z goods.py, rysowany wokół zera, postawiony w danym miejscu pola."""
    n, k = len(g.v), len(g.extra)
    fn(g)
    g.v[n:] = [(x + a * scale, y + b * scale, c * scale) for a, b, c in g.v[n:]]
    g.extra[k:] = [(q[0], x + q[1] * scale, y + q[2] * scale, q[3] * scale, q[4], q[5] * scale, *q[6:]) for q in g.extra[k:]]


@item(3, 3)
def slab(g):
    """Płyta magazynowa na podwórzu: beton z krawężnikiem, na którym gra układa zbiory."""
    light, dark = flat("#b9b6ae", 0.9), flat("#8f8c85", 0.95)
    g.box(0.04, 0.04, 0, 2.96, 2.96, 0.07, dark)
    for i in range(3):
        for j in range(3):
            c = flat(g.r.choice(["#bdbab2", "#b5b2aa", "#c2bfb7"]), 0.9)
            g.box(0.07 + i * 0.96, 0.07 + j * 0.96, 0.05, 1.01 + i * 0.96, 1.01 + j * 0.96, 0.1, c)
    for x0, y0, x1, y1 in ((0.0, 2.9, 3.0, 3.0), (0.0, 0.0, 0.1, 3.0), (2.9, 0.0, 3.0, 3.0)):
        g.box(x0, y0, 0, x1, y1, 0.2, light)
    for x in (0.05, 2.95):
        g.cyl(x, 2.95, 0, 0.75, 0.05, flat("#e0b52e", 0.5), n=12)


def harvest(name, fn, spots, scale):
    def draw(g):
        for x, y in spots:
            lay(g, fn, x, y, scale)
    ITEMS[f"load_{name}"], FRAMES[f"load_{name}"] = (1, 1, draw), 1


def basket(fill):
    """Skrzynia przy polu i na płycie: pusta, z ziemniakami albo z warzywami."""
    def draw(g):
        goods.crate(g, -0.4, -0.32, 0.4, 0.32, 0.36)
        if fill:
            n = len(g.v)
            goods.potato(g)
            g.v[n:] = [(a * 0.74, b * 0.56, c * 0.55 + 0.24) for a, b, c in g.v[n:]]
    return draw


harvest("grain", goods.grain, ((0.3, 0.32), (0.7, 0.4), (0.45, 0.72)), 0.72)
harvest("rye", goods.rye, ((0.3, 0.32), (0.7, 0.4), (0.45, 0.72)), 0.72)
harvest("potato", basket(1), ((0.5, 0.5),), 1.05)
harvest("veg", goods.veg, ((0.5, 0.5),), 1.05)
harvest("none", basket(0), ((0.5, 0.5),), 1.05)


@item(2, 1)
def yard_crates(g):
    """Skrzynki, konewka i worki pod stodołą."""
    w = mat("wood", "#b98a56")
    for x, y, z in ((0.1, 0.35, 0), (0.12, 0.33, 0.32), (0.75, 0.4, 0)):
        for k in range(3):
            for q in (y, y + 0.42):
                g.box(x, q, z + 0.02 + k * 0.1, x + 0.58, q + 0.02, z + 0.1 + k * 0.1, w)
            for q in (x, x + 0.56):
                g.box(q, y, z + 0.02 + k * 0.1, q + 0.02, y + 0.44, z + 0.1 + k * 0.1, w)
        for i in range(12):
            ball(g, x + 0.1 + (i % 4) * 0.125, y + 0.09 + i // 4 * 0.125, z + 0.27, 0.065, flat(["#c8322b", "#d8a23a", "#8fbf5a"][int(z * 3.2 + x * 2) % 3], 0.5), 8)
    g.model("watering-can", 1.6, 0.35, 30, 0.9)
    g.model("feed-sack", 1.65, 0.75, -10, 0.8)


@item(2, 1)
def yard_flowers(g):
    """Rabata przed domem."""
    r = g.r
    g.box(0.05, 0.3, 0, 1.95, 0.9, 0.08, flat("#5e4630", 1))
    for _ in range(80):
        x, y = r.uniform(0.12, 1.88), r.uniform(0.36, 0.84)
        h = r.uniform(0.18, 0.42)
        g.beam((x, y, 0.05), (x, y, h), 0.015, flat("#5a8f3e", 0.9))
        ball(g, x, y, h, r.uniform(0.045, 0.07), flat(r.choice(["#e8b23a", "#d8463a", "#f2ecf4", "#b05aa8", "#e88a3a"]), 0.7), 6)
        ball(g, x + 0.03, y, h * 0.45, 0.06, flat("#5a8f3e", 0.9), 5)


@item(2, 1)
def yard_hedge(g):
    """Dwa metry żywopłotu na skraju działki."""
    r = g.r
    ms = [flat(c, 0.95) for c in ("#4f7f35", "#5c9040", "#467431", "#6a9a48")]
    for _ in range(190):
        ball(g, r.uniform(0.05, 1.95), r.uniform(0.3, 0.75), r.uniform(0.12, 0.85), r.uniform(0.1, 0.17), r.choice(ms), 6)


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
    "tiles": lambda g, m: slabs(g, 0.5, ("#e4e0d8", "#dedad1", "#e8e5dd", "#e1ddd5"), 0.22),
    "firm": lambda g, m: firm_floor(g),
    "wood": lambda g, m: planks(g),
    "stone": lambda g, m: slabs(g, 1.0, ("#c9c8c4", "#c2c1bd", "#cfcecb", "#c5c5c2"), 0.12, 420),
    "concrete": lambda g, m: slabs(g, 2.0, ("#b3b4b0",), 0.5, 900),
    "dirt": lambda g, m: loose(g, "#94805c", ("#a8946e", "#7d6b4b", "#b5a27c"), 700, 0.045),
    "cobble": lambda g, m: cobble(g),
    "grass": lambda g, m: turf(g),
}


def slabs(g, size, colors, rough, specks=0):
    """Płyty z cienką fugą; odcień zależy od miejsca w kaflu 2 x 2, więc wzór się powtarza bez szwów."""
    n = int(2 / size)
    g.rect(-4, -4, 4, 4, -0.004, flat("#a39e94", 0.9))
    e = 0.005 if size < 1.5 else 0.008
    for i in range(-2 * n, 2 * n):
        for j in range(-2 * n, 2 * n):
            c = colors[(i % n * 7 + j % n * 5 + (i % n) * (j % n)) % len(colors)]
            g.box(i * size + e, j * size + e, -0.02, (i + 1) * size - e, (j + 1) * size - e, 0, flat(c, rough))
    if specks:
        def one(x, y, r):
            q = r.uniform(0.004, 0.012)
            g.quad([(x - q, y - q, 0.0015), (x + q, y - q * 0.6, 0.0015), (x + q * 0.7, y + q, 0.0015), (x - q, y + q * 0.5, 0.0015)], flat(r.choice(["#8d8c88", "#a7a6a1", "#dedcd6"]), rough))
        tiled(specks, 12, one)


def firm_floor(g):
    slabs(g, 0.5, ("#f1efea", "#ebe8e2", "#f4f2ed"), 0.18)
    for a in range(-4, 5, 2):  # cienka listwa w kolorze firmy co dwa metry
        g.rect(a - 0.045, -4, a + 0.045, 4, 0.002, flat(KEY, 0.3))
        g.rect(-4, a - 0.045, 4, a + 0.045, 0.0025, flat(KEY, 0.3))


def planks(g):
    """Wąskie deski z przesuniętymi łączeniami."""
    w = 2 / 14
    g.rect(-4, -4, 4, 4, -0.004, flat("#5f4630", 0.9))
    tone = ["#b98f62", "#ad8255", "#c39a6c", "#b4895b", "#a97f54", "#be9466"]
    for j in range(-28, 28):
        cut = [0.3, 1.3, 0.75, 1.7, 0.1, 1.05, 0.5, 1.5, 0.9, 1.85, 0.2, 1.15, 0.65, 1.6][j % 14]
        for i in range(-3, 3):
            x = i * 2 + cut
            g.box(x + 0.002, j * w + 0.002, -0.02, x + 1.998, (j + 1) * w - 0.002, 0, mat("wood", tone[(j % 14 * 5 + 3) % 6]))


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


GLASS = ("glass0", "glass1", "glass2")


def street(put, k):
    """Metr ulicy za witryną; trzy kolejne metry składają się w całość, która się powtarza."""
    L = lambda a, z0, b, z1, c, p=0.95: put(max(a, k) - k, z0, min(b, k + 1) - k, z1, glow(c, p)) if min(b, k + 1) > max(a, k) else None
    for z0, z1, c in ((0.1, 0.52, "#b9b2a6"), (0.52, 0.56, "#8f897e"), (0.56, 0.95, "#6d6f72"), (0.95, 1.08, "#b5aea2"), (1.08, 1.7, "#cfe2ee"), (1.7, 2.1, "#b4d5ec"), (2.1, 2.6, "#92c2e6")):
        L(0, z0, 3, z1, c)
    for a, b, h, c, w in ((0, 0.92, 2.32, "#c98d68", "#5a4a44"), (0.92, 1.7, 2.02, "#d9c9a6", "#6a6258"), (1.7, 2.45, 2.5, "#a9b4b8", "#46545c"), (2.45, 3, 1.9, "#b9705a", "#5a3f38")):
        L(a, 1.06, b, h, c, 0.8)
        n = 3
        for i in range(n):
            for z in (1.42, 1.72, 2.02, 2.32):
                if z + 0.17 < h:
                    u = a + (b - a) * (i + 0.28) / n
                    L(u, z, u + (b - a) * 0.15, z + 0.17, w, 0.8)
        L(a + 0.05, 1.1, b - 0.05, 1.32, "#e9d9a8" if h > 2.1 else "#7d9aa6", 0.9)
    for x, q in ((0.45, 0.2), (1.62, 0.23), (2.62, 0.18)):  # drzewa na chodniku
        L(x - 0.018, 0.95, x + 0.018, 1.4, "#5f4a38", 0.7)
        for dx, dz, r, c in ((0, 0, 1, "#5f8f3f"), (-0.5, -0.25, 0.7, "#527f38"), (0.5, -0.2, 0.75, "#6da04a"), (0.1, 0.45, 0.7, "#79ab52")):
            for t in range(4):
                e = q * r * (1 - t * 0.02)
                h = [0.35, 0.7, 0.92, 1.0][t]
                w = [1.0, 0.85, 0.6, 0.3][t]
                L(x + dx * q - e * w, 1.55 + dz * q - e * h * 0.8, x + dx * q + e * w, 1.55 + dz * q + e * h * 0.8, c, 0.8)
    for a, b, z0, z1, c in ((0.95, 1.95, 0.66, 0.84, "#3f7fa8"), (1.15, 1.72, 0.84, 1.0, "#a9c6d4"), (1.08, 1.24, 0.6, 0.72, "#22262a"), (1.66, 1.82, 0.6, 0.72, "#22262a")):
        L(a, z0, b, z1, c, 0.8)


def wall(style, side, kind):
    """Jedno pole ściany; side 0 to ściana wzdłuż X, 1 wzdłuż Y."""
    (m, base) = WALLS[style]
    g = Mesh(style)
    face, foot, cap = mat(*m), flat(base, 0.6), flat("#e7e3da", 0.7)
    works = style in ("steel", "brick")
    a, b = -0.02, 1.02
    step = [0.0]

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

    def layer(u0, z0, u1, z1, mt):
        step[0] += 0.0006
        quad(u0, z0, u1, z1, 0.01 + step[0], mt)
    quad(a, 0, b, H, 0, face)
    if style in ("plaster", "firm"):
        quad(a, 0, b, H, 0.001, flat("#f0ece3" if style == "plaster" else "#f6f4ef", 0.85))
        quad(a, 0, b, 1.02, 0.002, flat("#d8d2c4" if style == "plaster" else "#e4e2dd", 0.7))
        slab(a, 1.0, b, 1.05, 0.018, flat("#fbf9f4", 0.5))
        slab(a, 0, b, 0.13, 0.025, flat("#fbf9f4" if style == "firm" else "#8f8574", 0.5))
    elif style == "wood":
        for k in range(8):
            slab(k / 8 + 0.008, 0.1, (k + 1) / 8 - 0.008, H - 0.12, 0.02, mat("wood", ["#a5794e", "#9b7047", "#b08457"][k % 3]))
        slab(a, 0, b, 0.12, 0.03, foot)
    else:
        slab(a, 0, b, 0.3 if style == "brick" else 0.18, 0.03, flat("#8d8f8c", 0.8))
        if style == "steel":
            for z in (1.05, 1.95):
                quad(a, z, b, z + 0.018, 0.004, flat("#6f7a80", 0.5))
    if style == "firm":
        slab(a, 2.3, b, 2.62, 0.012, flat(KEY, 0.5))
    if not works:
        slab(a, H - 0.1, b, H - 0.02, 0.05, flat("#fbf9f4", 0.5))
        quad(a, H - 0.13, b, H - 0.1, 0.03, glow("#fff1d6", 1.8))
    if side == 0:
        g.box(a, 0, H - 0.02, b, 0.14, H, cap)
    else:
        g.box(-0.14, a, H - 0.02, 0, b, H, cap)
    fr = flat("#3d454a" if works else "#f7f4ed", 0.4)
    alu = flat("#4a5257", 0.35, 0.4)
    if kind == "window" and works:  # przemysłowe okno pod dachem
        for z0, z1, c in ((1.5, 1.8, "#d9e6ec"), (1.8, 2.15, "#c4dcea"), (2.15, 2.55, "#a9cee6")):
            layer(0.0, z0, 1.0, z1, glow(c, 1.1))
        for u in (0.0, 0.333, 0.667, 1.0):
            slab(u - 0.014, 1.5, u + 0.014, 2.55, 0.04, fr)
        for z in (1.48, 1.84, 2.2, 2.55):
            slab(a, z, b, z + 0.03, 0.04, fr)
        slab(a, 1.42, b, 1.48, 0.1, flat("#8d8f8c", 0.7))
    elif kind == "window":
        for z0, z1, c in ((1.12, 1.5, "#a9c08a"), (1.5, 1.62, "#8fb0a0"), (1.62, 1.95, "#cfe4ef"), (1.95, 2.24, "#aed3ec")):
            layer(0.1, z0, 0.9, z1, glow(c, 1.0))
        for u0, u1 in ((0.06, 0.12), (0.47, 0.53), (0.88, 0.94)):
            slab(u0, 1.08, u1, 2.28, 0.045, fr)
        for z0, z1 in ((1.06, 1.12), (2.22, 2.28)):
            slab(0.06, z0, 0.94, z1, 0.045, fr)
        slab(0.02, 1.02, 0.98, 1.07, 0.14, fr)
        for u in (0.02, 0.86):  # zasłony
            for k in range(3):
                slab(u + k * 0.04, 1.1, u + k * 0.04 + 0.036, 2.34, 0.06 + 0.015 * (k % 2), flat("#c9b48e", 0.95))
    elif kind == "door":
        w0, w1 = 0.0, 1.0
        street(lambda u0, z0, u1, z1, mt: layer(u0, z0, u1, min(z1, 2.3), mt) if z0 < 2.3 else None, 1)
        for u in (w0, 0.485, w1 - 0.05):
            slab(u, 0, u + (0.03 if u == 0.485 else 0.05), 2.34, 0.05, alu)
        for z in (0.0, 2.3):
            slab(w0, z, w1, z + 0.07, 0.05, alu)
        for u in (0.42, 0.55):
            slab(u, 0.95, u + 0.025, 1.45, 0.1, flat("#c3c9cc", 0.25, 0.8))
        slab(-0.02, 2.4, 1.02, 2.74, 0.1, flat(KEY, 0.45))
        slab(0.2, 2.5, 0.8, 2.64, 0.106, flat("#ffffff", 0.5))
    elif kind == "back":  # wahadłowe drzwi na zaplecze
        slab(0.0, 0, 1.0, 2.2, 0.03, flat("#5c6468", 0.4, 0.4))
        for u0, u1, c in ((0.05, 0.49, 0.36), (0.51, 0.95, 0.64)):
            slab(u0, 0.02, u1, 2.13, 0.045, flat("#dfe3e2", 0.4))
            slab(u0, 0.02, u1, 0.5, 0.052, flat("#8f989c", 0.35, 0.6))
            slab(u0 + 0.12, 1.35, u1 - 0.12, 1.7, 0.052, flat("#2b3a44", 0.1))
        slab(0.14, 2.26, 0.86, 2.44, 0.03, flat("#2f6b45", 0.5))
        slab(0.24, 2.32, 0.76, 2.38, 0.034, flat("#ffffff", 0.5))
    elif kind in GLASS:
        k = int(kind[-1])
        street(layer, k)
        for u0, z0, u1, z1, al in ((0.12, 0.2, 0.3, 2.5, 0.10), (0.4, 0.2, 0.47, 2.5, 0.08)):
            pts = [(u0, z0), (u1, z0), (min(1, u1 + 0.45), z1), (min(1, u0 + 0.45), z1)]
            o = 0.03
            q = [((u, -o, z) if side == 0 else (o, 1 - u, z)) for u, z in pts]
            g.quad(q if side == 0 else q[::-1], clear("#ffffff", al))
        slab(a, 0, b, 0.12, 0.06, alu)
        slab(a, 2.56, b, 2.66, 0.06, alu)
        slab(a, 0.12, a + 0.045, 2.6, 0.05, alu) if k == 0 else slab(a, 0.12, a + 0.02, 2.6, 0.035, alu)
        slab(b - 0.02, 0.12, b, 2.6, 0.035, alu)
        slab(a, 2.66, b, H - 0.02, 0.02, flat(KEY if style == "firm" else "#e9e5dc", 0.5))
    elif kind == "clock":
        slab(0.25, 1.75, 0.75, 1.77, 0.0, face)
        n = 28
        for q, c, o in ((0.23, "#2c3136", 0.03), (0.205, "#fbfaf6", 0.034)):
            p = [(0.5 + q * math.cos(2 * math.pi * i / n), 1.95 + q * math.sin(2 * math.pi * i / n)) for i in range(n)]
            v = [((u, -o, z) if side == 0 else (o, 1 - u, z)) for u, z in p]
            g.quad(v if side == 0 else v[::-1], flat(c, 0.4))
        slab(0.49, 1.95, 0.51, 2.1, 0.038, flat("#2c3136"))
        slab(0.5, 1.94, 0.62, 1.96, 0.038, flat("#c8322b"))
    elif kind == "board":  # plakaty albo tablica
        pics = [("#e8b23a", "#c8322b", 0.06, 0.48), ("#2f7f9e", "#f4f0e4", 0.54, 0.95)] if not works else [("#b08a56", "#f4f0e4", 0.1, 0.9)]
        for c, d, u0, u1 in pics:
            slab(u0, 1.3, u1, 2.12, 0.02, flat("#2c3136", 0.4))
            slab(u0 + 0.02, 1.32, u1 - 0.02, 2.1, 0.024, flat(c, 0.6))
            slab(u0 + 0.07, 1.42, u1 - 0.07, 1.55, 0.027, flat(d, 0.6))
            if works:
                for i in range(5):
                    slab(u0 + 0.06 + i * 0.14, 1.65 + 0.07 * (i % 2), u0 + 0.16 + i * 0.14, 1.95 + 0.05 * (i % 2), 0.028, flat(["#ffffff", "#f7e27a", "#ffffff", "#cfe4ef", "#ffffff"][i], 0.8))
            else:
                slab(u0 + 0.12, 1.68, u1 - 0.12, 1.98, 0.027, flat(d, 0.6))
    elif kind == "safety":  # gaśnica i skrzynka
        slab(0.3, 1.62, 0.55, 1.87, 0.012, flat("#c8322b", 0.5))
        slab(0.37, 1.68, 0.42, 1.82, 0.016, flat("#ffffff", 0.5))
        for z0, z1, q, c in ((0.72, 1.2, 0.075, "#c8322b"), (1.2, 1.28, 0.03, "#23272a")):
            g.cyl(*((0.42, -0.1) if side == 0 else (0.1, 0.58)), z0, z1, q, flat(c, 0.3), n=14)
        slab(0.64, 1.15, 0.92, 1.6, 0.09, flat("#dfe3e2", 0.4))
        slab(0.68, 1.45, 0.88, 1.55, 0.094, flat("#f0c030", 0.4))
    elif kind == "pipes":
        for u, q, c in ((0.2, 0.055, "#c9a13a"), (0.42, 0.04, "#3f7f8c"), (0.58, 0.04, "#b4bcc0")):
            g.cyl(*((u, -0.1) if side == 0 else (0.1, 1 - u)), 0, H - 0.03, q, flat(c, 0.35, 0.4), n=12)
            for z in (0.5, 1.9):
                slab(u - q - 0.02, z, u + q + 0.02, z + 0.05, 0.13, flat("#5c6468", 0.4, 0.5))
        slab(0.72, 1.0, 0.95, 1.75, 0.12, flat("#aeb8bb", 0.4, 0.3))
        for z, c in ((1.55, "#5abf8a"), (1.4, "#e0533a")):
            slab(0.78, z, 0.84, z + 0.06, 0.128, glow(c, 1.4))
    return g


# --- ludzie ----------------------------------------------------------------------------------
PEOPLE = {  # nazwa -> (model, część ubrania w barwach firmy)
    "guest1": ("graduate-student", None), "guest2": ("salaryman-commuter", None), "guest3": ("slot-tourist", None), "guest4": ("cafe-customer", None),
    "guest5": ("trainspotter", None), "guest6": ("school-student", None), "guest7": ("townswoman", None), "guest8": ("standing-worker-on-a", None),
    "clerk1": ("shopkeeper", "coat"), "clerk2": ("pumpkin-stand-keeper", "coat"), "seller1": ("front-desk-clerk", None), "seller2": ("salaryman-commuter", None),
    "worker1": ("construction-worker", None), "worker2": ("tradesman", "coat"), "farmer1": ("villager", None), "farmer2": ("farmer", None),
}
WALK, WORK, DIRS = 8, 4, 8


def pose(name, cloth, load):
    """Zamrożone siatki: kroki, stanie, praca rękami i chód z rękami przed sobą (z kartonem albo za wózkiem)."""
    from rig import Rig
    r = Rig(name)
    frames = []
    for k in range(WALK):
        r.use("Walk", k / WALK)
        frames.append(r.bake(cloth, KEY))
    r.use("Idle", 0)
    frames.append(r.bake(cloth, KEY))
    for k in range(WORK):
        s = math.sin(2 * math.pi * k / WORK)
        r.use("Idle", 0)
        r.turn("Spine", 5) if "Spine" in r.rig.pose.bones else None
        r.arms((0.12, -0.55 - 0.12 * s, -0.75), (-0.1, -0.95, 0.12 + 0.22 * s))
        frames.append(r.bake(cloth, KEY))
    for k in range(WALK):
        r.use("Walk", k / WALK)
        r.arms((0.1, -0.35, -0.9) if load else (0.1, -0.5, -0.8), (-0.05, -1.0, 0.02))
        part = r.bake(cloth, KEY)
        if load:
            h = r.hands()
            g = Mesh("karton")
            x, y, z = h.x, h.y - 0.02, h.z - 0.08
            g.box(x - 0.23, y - 0.34, z, x + 0.23, y + 0.0, z + 0.3, flat("#bd9460", 0.9))
            g.box(x - 0.04, y - 0.345, z, x + 0.04, y + 0.005, z + 0.303, flat("#e0cfa8", 0.5))
            g.box(x + 0.07, y - 0.348, z + 0.08, x + 0.19, y - 0.3, z + 0.2, flat(KEY, 0.6))
            ob = g.build("karton", sc.collection)
            part.append(ob.data)
            bpy.data.objects.remove(ob)
        frames.append(part)
    r.drop()
    return frames


def spot(px, py):
    a, b = px / studio.S * math.sqrt(2), py / studio.S * 2 * math.sqrt(2)
    return (a - b) / 2, (a + b) / 2


def sheet(name, obs, cw, ch, foot, cols, walk, work):
    """Arkusz: kierunki w wierszach, klatki w kolumnach."""
    ground.is_shadow_catcher, ground.visible_camera, ground.hide_render = True, True, False
    studio.shoot(f"{args.out}/{name}.png", (0, 0, cols * cw, DIRS * ch), args.samples)
    json.dump({"sheet": True, "cell": [cw, ch], "foot": [foot[0], ch - foot[1]], "cols": cols, "dirs": DIRS, "walk": walk, "work": work}, open(f"{args.out}/{name}.json", "w"))
    for o in obs:
        bpy.data.objects.remove(o)


BEASTS = {"cow1": ("cow-base", 1.05, False), "cow2": ("cow-base", 1.05, True)}  # nazwa -> (model, skala, czy ciemna maść)


def beast(name):
    """Zwierzę na pastwisku: sześć kroków, postój i trzy klatki skubania trawy."""
    from rig import Rig
    model, scale, dark = BEASTS[name]
    r = Rig(model)
    frames = []
    for k in range(6):
        r.use("Walk", k / 6)
        frames.append(r.bake())
    r.use("Idle", 0.2)
    r.turn("Tail", 18, "Y")
    frames.append(r.bake())
    for k in range(3):
        r.use("Idle", 0.25 * k)
        r.aim("Neck", (0.12 * (k - 1), -0.6, -0.8), "Head")
        r.turn("Head", 30 - 9 * k)
        frames.append(r.bake())
    r.drop()
    if dark:
        for me in (m for parts in frames for m in parts):
            for c in me.color_attributes[0].data:
                if c.color[0] > c.color[2] * 1.6:
                    c.color = (*lin("#1f1b19")[:3], 1)
    cw, ch, foot = 272, 232, (128, 84)
    obs = []
    for d in range(DIRS):
        for i, parts in enumerate(frames):
            x, y = spot(i * cw + foot[0], (DIRS - 1 - d) * ch + foot[1])
            m = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(-2 * math.pi * d / DIRS + math.pi / 2, 4, "Z") @ Matrix.Scale(scale, 4)
            for me in parts:
                ob = bpy.data.objects.new(name, me)
                ob.matrix_world = m
                sc.collection.objects.link(ob)
                obs.append(ob)
    sheet(name, obs, cw, ch, foot, len(frames), 6, 3)


def person(name):
    model, cloth = PEOPLE[name]
    frames = pose(model, cloth, not name.startswith("guest"))
    cw, ch, foot = 96, 136, (42, 26)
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
    sheet(name, obs, cw, ch, foot, n, WALK, WORK)


def lifts():
    """Wózek widłowy w ośmiu kierunkach, pusty i z paletą."""
    cw, ch, foot = 240, 260, (112, 76)
    obs = []
    for d in range(DIRS):
        for i in range(2):
            g = Kit("lift")
            store.forklift(g, bool(i))
            x, y = spot(i * cw + foot[0], (DIRS - 1 - d) * ch + foot[1])
            ob = g.build("lift", sc.collection)
            ob.matrix_world = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(-2 * math.pi * d / DIRS + math.pi / 2, 4, "Z")
            obs.append(ob)
    sheet("lift_sheet", obs, cw, ch, foot, 2, 1, 0)


def carts():
    """Wózek sklepowy w ośmiu kierunkach, pusty i z zakupami."""
    cw, ch, foot = 144, 132, (72, 40)
    obs = []
    for d in range(DIRS):
        for i in range(2):
            g = Kit("cart")
            trolley(g, 0, 0, bool(i))
            x, y = spot(i * cw + foot[0], (DIRS - 1 - d) * ch + foot[1])
            m = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(-2 * math.pi * d / DIRS, 4, "Z")
            part = [g.build("cart", sc.collection)] + studio.spawn(g, sc.collection)
            bpy.context.view_layer.update()
            for ob in part:
                ob.matrix_world = m @ ob.matrix_world
            obs += part
    sheet("cart_sheet", obs, cw, ch, foot, 2, 1, 0)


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
        studio.icon(f"{args.out}/{name if name.startswith(('goods_', 'form_')) else f'item_{name}'}.png", obs, 336, 240, args.samples)
        for o in obs:
            bpy.data.objects.remove(o, do_unlink=True)
        return
    base, _, stock = name.partition(".")
    shoot(f"{base}_{turn}" + (f".{stock}" if stock else "") + (f".{frame}" if frame else ""), obs, True, {"w": fw, "d": fd})


def flooring(name):
    g = Mesh(name)
    FLOORS[name](g, None)
    ob = g.build(name, sc.collection)
    ground.hide_render = True
    # kafel 2 x 2 pola: wycinamy romb w pakowaniu, dlatego wzór wychodzi poza niego
    studio.shoot(f"{args.out}/floor_{name}.png", (-CELL, 0, CELL, CELL), args.samples)
    json.dump({"floor": True, "rect": [-CELL, 0, CELL, CELL]}, open(f"{args.out}/floor_{name}.json", "w"))
    bpy.data.objects.remove(ob, do_unlink=True)


TURNS = {**{n: 1 for n in store.STORE if n.startswith("pallet")}, **{f"rack_{n}": 2 for n in [*wares.PACKED, *daily.MORE]}, **{n: 2 if n == "mall_bench" else 1 for n in hall.ITEMS}, "yard_trough": 2, "yard_barn": 1, "yard_house": 1, "yard_silo": 1, "yard_scarecrow": 1, "yard_bale": 2, "yard_fence": 2, "yard_tree": 1, "yard_crates": 1, "slab": 1, **{f"load_{n}": 1 for n in ("grain", "rye", "potato", "veg", "none")}, "yard_flowers": 2, "yard_hedge": 2, **{f"field_{k}": 2 for k in FIELDS}}  # reszta w czterech obrotach
jobs = [("item", n, (t, f)) for n in ITEMS for t in range(TURNS.get(n.partition(".")[0], 4)) for f in range(FRAMES[n])]
jobs += [("wall", f"wall_{s}_{side}_{k}", (s, side, k)) for s in WALLS for side in (0, 1) for k in ("plain", "window", "door", "back", "clock", "board", "safety", *(("pipes",) if s in ("steel", "brick") else GLASS))]
jobs += [("floor", f, 0) for f in FLOORS] + [("person", p, 0) for p in PEOPLE] + [("carts", "cart_sheet", 0), ("lifts", "lift_sheet", 0)] + [("beast", b, 0) for b in BEASTS]
if args.icons:
    from goods import GOODS
    jobs = [("item", n, (0, 0)) for n in ITEMS if "." not in n and "~" not in n and not n.startswith(("yard_", "field_", "harvester", "mall_"))]
    ITEMS.update({f"goods_{n}": (1, 1, fn) for n, fn in GOODS.items()})
    jobs += [("item", f"goods_{n}", (0, 0)) for n in GOODS]
    ITEMS.update({f"form_{n}": (1, 1, fn) for n, fn in wares.FORMS.items()})
    jobs += [("item", f"form_{n}", (0, 0)) for n in wares.FORMS]
if args.only:
    jobs = [j for j in jobs if any(p in (f"{j[0]}:", f"{j[1]}=") or j[1].startswith(p) for p in args.only.split(","))]
i, n = map(int, args.shard.split("/"))
for kind, name, extra in jobs[i::n]:
    base, _, stock = name.partition(".")
    label = {"item": f"{base}_{extra[0]}" + (f".{stock}" if stock else "") + (f".{extra[1]}" if extra[1] else "") if kind == "item" else "", "floor": f"floor_{name}"}.get(kind, name)
    if not args.icons and os.path.exists(f"{args.out}/{label}.json") and not args.force:
        continue
    if kind == "item":
        equipment(name, *extra)
    elif kind == "person":
        person(name)
    elif kind == "carts":
        carts()
    elif kind == "lifts":
        lifts()
    elif kind == "beast":
        beast(name)
    elif kind == "floor":
        flooring(name)
    else:
        style, side, k = extra
        shoot(label, [wall(style, side, k).build(label, sc.collection)], False, {"w": 1, "d": 1})
    print("@", label, flush=True)
sys.stdout.flush()
