"""Pojazdy, statki i ludzie: każdy w wielu kierunkach na jednym arkuszu, razem z cieniem pod sobą.

python actors.py <katalog> [--samples 64] [--only nazwa]
Kierunek k: kąt 2*pi*k/n w układzie gry (0 = +x, w prawo w dół ekranu; rośnie ku +y, w lewo w dół).
"""
import argparse
import json
import math
import os

import bpy
import bmesh
import studio
from firms import KEY
from kit import Mesh, lin, mat, walls
from mathutils import Matrix

ap = argparse.ArgumentParser()
ap.add_argument("out")
ap.add_argument("--samples", type=int, default=64)
ap.add_argument("--only", default="")
args = ap.parse_args()
os.makedirs(args.out, exist_ok=True)
sc = studio.reset()
sc.render.use_persistent_data = False
ground = bpy.data.objects["ground"]
ground.is_shadow_catcher = True


def model(name, tint=None, z=0.03):
    return lambda: [(studio.tinted(name, tint), Matrix.Translation((0, 0, z)))]


def built(fn):
    def make():
        g = Mesh(fn.__name__)
        fn(g)
        ob = g.build(fn.__name__, sc.collection)
        me = ob.data
        bpy.data.objects.remove(ob)
        return [(me, Matrix.Identity(4))]
    return make


# --- statki: dziób w stronę -Y ------------------------------------------------------
def hull(g, L, B, D, color, deck, red="#7a2f28"):
    """Kadłub z przekrojów: ostry dziób, prosta rufa, zanurzenie pod wodą."""
    n = 22
    sec = []
    for i in range(n + 1):
        t = i / n
        y = -L / 2 + L * t
        w = B / 2 * (math.sin(min(1, t / 0.24) * math.pi / 2) ** 0.8 if t < 0.24 else 1 - max(0, t - 0.88) * 1.2)
        rise = D + (0.24 - t) * 7 if t < 0.24 else D
        sec.append((y, w, rise))
    top, low, boot = mat("flat", color, 0.45), mat("flat", red, 0.6), mat("flat", "#e8e4da", 0.5)
    for (ya, wa, ha), (yb, wb, hb) in zip(sec, sec[1:]):
        for s in (-1, 1):
            for za, zb, zc, zd, m, k in ((0, 0, 0.8, 0.8, low, 0.92), (0.8, 0.8, 1.0, 1.0, boot, 0.94), (1.0, 1.0, ha, hb, top, 1.0)):
                g.quad([(s * wa * 0.92, ya, za), (s * wb * 0.92, yb, zb), (s * wb * k, yb, zd), (s * wa * k, ya, zc)], m)
        g.quad([(-wa, ya, ha - 0.9), (wa, ya, ha - 0.9), (wb, yb, hb - 0.9), (-wb, yb, hb - 0.9)], deck)
    y, w, h = sec[-1]
    g.quad([(-w * 0.92, y, 0), (w * 0.92, y, 0), (w, y, h), (-w, y, h)], top)


def bridge(g, b, z, floors, color="#efeee9"):
    wall, gl = mat("plaster", color), mat("glass", "#1b242c", 0)
    walls(g, b, z, lambda W: W.ribbon(z, 2.7, floors, wall, wall, gl, 1.1, 1.0, 1.6, 0.08))
    top = z + 2.7 * floors
    g.rect(*b, top, mat("flat", "#c9c6bd", 0.8))
    w = (b[0] - 1.2, b[1] - 0.6, b[2] + 1.2, b[1] + 3.2)
    walls(g, w, top, lambda W: W.ribbon(top, 2.6, 1, wall, wall, gl, 0.9, 1.2, 1.4, 0.08, 0.2))
    g.rect(*w, top + 2.6, mat("flat", "#d9d6cd", 0.8))
    g.beam((0, b[1] + 1.5, top + 2.6), (0, b[1] + 1.5, top + 7), 0.25, mat("flat", "#d9d6cd", 0.6))


def ship_box(g):
    """Kontenerowiec."""
    L, B, D = 78, 13, 7.5
    hull(g, L, B, D, "#23405c", mat("flat", "#7a4a3c", 0.8))
    paints = ["#a63a2c", "#2f5f8f", "#d0872f", "#3f7a5a", "#8a9094", "#c9c4b6", "#7f2f3f"]
    for bay in range(7):
        y = -L / 2 + 13 + bay * 6.6
        for row in range(1 if bay == 0 else 0, 4 if bay == 0 else 5):  # przy dziobie kadłub jest węższy
            x = -B / 2 + 0.4 + row * 2.46
            # rzędy 1..4 mają dwie warstwy, a wyżej gra stawia kontenery firm
            for z in range(2 if bay < 5 else g.r.choice([3, 4, 4])):
                g.box(x, y, D - 0.6 + z * 2.5, x + 2.36, y + 6.1, D - 0.6 + z * 2.5 + 2.4, mat("seam", g.r.choice(paints), 0.3))
    bridge(g, (-5.4, 21, 5.4, 28), D - 0.9, 4)
    g.box(-1.8, 29.5, D, 1.8, 33, D + 10, mat("flat", "#23405c", 0.5), mat("flat", "#1c1a19", 1.0))
    g.box(-1.85, 29.45, D + 6.4, 1.85, 33.05, D + 8.2, mat("flat", "#c9a13a", 0.5))


def ship_bulk(g):
    """Masowiec z żurawiami."""
    L, B, D = 56, 10, 6
    hull(g, L, B, D, "#7f2f28", mat("flat", "#5f7466", 0.8), "#3a4a54")
    for i in range(3):
        y = -L / 2 + 10 + i * 9.4
        g.box(-3.4, y, D - 0.9, 3.4, y + 7.4, D + 0.6, mat("seam", "#8a9a90", 0.9))
        if i < 2:
            m = mat("flat", "#d8b23f", 0.5)
            g.beam((0, y + 8.4, D - 1), (0, y + 8.4, D + 9), 0.9, m)
            g.beam((0, y + 8.4, D + 8.4), (0, y - 1, D + 11.5), 0.5, m)
    bridge(g, (-4, 14.5, 4, 20.5), D - 0.9, 3)
    g.box(-1.4, 21.6, D, 1.4, 24.4, D + 7.4, mat("flat", "#e8e4da", 0.5), mat("flat", "#1c1a19", 1.0))


# --- ludzie ------------------------------------------------------------------------
LOOKS = [  # góra, dół, włosy, skóra, spódnica
    ("#b23a34", "#2c3a52", "#3a2a1e", "#e0b090", False), ("#3f6f9a", "#3b3b3d", "#1f1a18", "#c98f6a", False),
    ("#e4dfd2", "#6b5a44", "#8a6238", "#ecc3a4", False), ("#2f3338", "#23262a", "#5a4632", "#d9a684", False),
    ("#d9a441", "#4a5f7a", "#2a1c14", "#8a5a3c", False), ("#5d8a5a", "#8f8471", "#b99a62", "#f0cbb0", True),
    ("#a35c86", "#8a3f63", "#4a2f20", "#e8b898", True), ("#dcdad4", "#3f5a7a", "#777068", "#dcae8e", True),
]


def person(look, phase):
    """Prosty człowiek w kroku; faza 0..3 to cykl marszu."""
    top, legs, hair, skin, skirt = LOOKS[look]
    g = Mesh(look)
    sw = [0.32, 0.0, -0.32, 0.0][phase]
    t, l, h, s, shoe = (mat("flat", c, 0.8) for c in (top, legs, hair, skin, "#2a211c"))
    for side in (-1, 1):
        a = sw * side
        foot = (side * 0.1, -a, 0.06 + (0.08 if phase % 2 and side > 0 else 0))
        g.beam((side * 0.09, 0, 0.88), foot, 0.17, s if skirt else l)
        g.box(foot[0] - 0.07, foot[1] - 0.17, foot[2] - 0.06, foot[0] + 0.07, foot[1] + 0.09, foot[2] + 0.04, shoe)
        g.beam((side * 0.25, 0, 1.42), (side * 0.29, a * 0.9, 0.9), 0.12, t)
        g.box(side * 0.29 - 0.05, a * 0.9 - 0.05, 0.8, side * 0.29 + 0.05, a * 0.9 + 0.05, 0.92, s)
    if skirt:
        g.cyl(0, 0, 0.5, 0.98, 0.27, l, 0.17, 10)
    g.cyl(0, 0, 0.86, 1.2, 0.17, t, 0.2, 10)
    g.cyl(0, 0, 1.2, 1.5, 0.2, t, 0.13, 10)
    g.cyl(0, 0, 1.5, 1.58, 0.06, s, 0.06, 8)
    g.cyl(0, 0, 1.56, 1.68, 0.09, s, 0.115, 10)
    g.cyl(0, 0, 1.68, 1.8, 0.12, h, 0.07, 10)
    g.box(-0.1, 0.02, 1.56, 0.1, 0.13, 1.74, h)
    ob = g.build(f"p{look}{phase}", sc.collection)
    me = ob.data
    bpy.data.objects.remove(ob)
    return me


# --- arkusze -------------------------------------------------------------------------------
def spot(px, py):
    """Punkt na ziemi, który wypada w danym pikselu ekranu (y w górę)."""
    a, b = px / studio.S * math.sqrt(2), py / studio.S * 2 * math.sqrt(2)
    return (a - b) / 2, (a + b) / 2


def sheet(name, frames, cell, foot, samples, extra, part="all"):
    """frames: lista wierszy, każdy to lista (siatki, kąt). foot: położenie punktu (0, 0) w komórce od lewego dołu."""
    if args.only and args.only not in name:
        return
    cw, ch = cell
    obs, H = [], len(frames) * ch
    for j, row in enumerate(frames):
        for i, (parts, ang, scale) in enumerate(row):
            x, y = spot(i * cw + foot[0], H - (j + 1) * ch + foot[1])
            # przód modelu patrzy na -Y; kąt gry biegnie w dół ekranu, więc w Blenderze ma znak minus
            m = Matrix.Translation((x, y, 0)) @ Matrix.Rotation(-ang + math.pi / 2, 4, "Z") @ Matrix.Scale(scale, 4)
            for me, local in parts:
                ob = bpy.data.objects.new(name, me)
                ob.matrix_world = m @ local
                sc.collection.objects.link(ob)
                obs.append(ob)
    cols = max(map(len, frames))
    # samolot w locie: osobno sama bryła i osobno sam cień na ziemi
    ground.is_shadow_catcher = ground.visible_camera = part != "body"
    for ob in obs:
        ob.visible_camera = part != "shadow"
    studio.shoot(f"{args.out}/{name}.png", (0, 0, cols * cw, H), samples)
    json.dump({"cell": cell, "foot": [foot[0], ch - foot[1]], "cols": cols, "rows": len(frames), **extra}, open(f"{args.out}/{name}.json", "w"))
    for o in obs:
        bpy.data.objects.remove(o)
    print("@", name, cols * cw, H, flush=True)


def turntable(name, make, length, n=16, height=4.0, per_row=8, samples=None, part="all"):
    r = length / 2 * 1.02 * studio.S
    cw = int(math.ceil((2 * r + height * 0.7 * studio.S * 0.7 + 10) / 8) * 8)
    up = r / 2 + height * studio.CE * studio.S + 6
    down = r / 2 + 1.6 * studio.S / 2 + 6
    ch = int(math.ceil((up + down) / 8) * 8)
    parts = make()
    row = [(parts, 2 * math.pi * k / n, 1.0) for k in range(n)]
    sheet(name, [row[i:i + per_row] for i in range(0, n, per_row)], (cw, ch), (r + 5, down), samples or args.samples, {"dirs": n, "length": length}, part)


CARS = [("family-crossover-suv", "#b9bcc0", 4.7), ("compact-hatchback", "#8f2323", 4.0), ("compact-hatchback", "#e4e4e2", 4.0), ("family-minivan", "#2f5a7f", 4.9),
        ("town-car", "#24272b", 5.0), ("station-wagon-70s", "#87643a", 4.9), ("town-car", "#4f6f5a", 5.0), ("suburban-pickup-truck", "#c9b48a", 5.6),
        ("family-crossover-suv", "#1f2f4b", 4.7), ("compact-hatchback", "#d0a53a", 4.0)]
for i, (m, c, L) in enumerate(CARS):
    turntable(f"car{i + 1}", model(m, c), L, height=1.9)
turntable("taxi", model("city-taxi"), 4.4, height=1.8)


def advert(name, parts, side, x, z, roof):
    """Pojazd komunikacji miejskiej z tablicami reklamowymi na bokach i na dachu."""
    def make():
        g = Mesh(name)
        for y0, y1 in side:
            for s in (-1, 1):
                a, b = sorted((s * x, s * (x + 0.05)))
                g.box(a, y0, z[0], b, y1, z[1], mat("flat", KEY, 0.5))
                a, b = sorted((s * x, s * (x + 0.08)))
                q = (y1 - y0) * 0.3
                g.box(a, y0 + q, z[0] + 0.25, b, y1 - q, z[1] - 0.25, mat("flat", "#f7f3ea", 0.5))
            g.box(-0.16, y0 + 0.4, roof, 0.16, y1 - 0.4, roof + 0.75, mat("flat", KEY, 0.5))
        ob = g.build(name, sc.collection)
        me = ob.data
        bpy.data.objects.remove(ob)
        return [(studio.tinted(m, t), Matrix.Translation((0, y, 0.03)) @ Matrix.Scale(k, 4)) for m, t, y, k in parts] + [(me, Matrix.Identity(4))]
    return make


turntable("bus", advert("bus", [("city-bus", None, 0, 1.0)], [(-3.4, 4.2)], 1.09, (0.55, 1.5), 3.2), 11, height=4.1)
turntable("tram", advert("tram", [("city-tram", None, -4.5, 1.08), ("city-tram", None, 4.5, 1.08)], [(-7.4, -1.6), (1.6, 7.4)], 1.3, (0.6, 1.65), 3.9), 17.6, height=4.9)
turntable("garbage", model("garbage-truck"), 8, height=3.6)
turntable("truck_small", model("boxy-delivery-van", KEY), 6, height=3.0)
turntable("truck_big", model("flatbed-delivery-lorry", KEY), 7.5, height=3.2)
turntable("truck_mid", lambda: [(studio.livery("delivery-truck", KEY, 0.62), Matrix.Translation((0, 0, 0.03)))], 6, height=2.8)


def tractor_unit():
    """Ciągnik siodłowy: szoferka skrzyniowej ciężarówki na skróconej ramie."""
    me = studio.tinted("flatbed-delivery-lorry", KEY).copy()
    bm = bmesh.new()
    bm.from_mesh(me)
    gone = [f for f in bm.faces if f.calc_center_median().y > -1.75 and f.calc_center_median().z > 0.88]
    bmesh.ops.delete(bm, geom=gone, context="FACES")
    for v in bm.verts:
        if v.co.y > -1.5:
            v.co.y = -1.5 + (v.co.y + 1.5) * 0.6
    bm.to_mesh(me)
    bm.free()
    return [(me, Matrix.Translation((0, 0.9, 0.03)))]


turntable("semi", tractor_unit, 5.4, height=3.2)
turntable("trailer", lambda: [(studio.livery("box-trailer", KEY, 1.2), Matrix.Translation((0, 0, 0.03)) @ Matrix.Diagonal((1.05, 0.8, 0.92, 1)))], 11.3, height=3.8)

# modele z fabryki samochodów i własne wagony, wszystko w kolorze firmy
for name, m, L, H in (("mini", "hatchback-80s", 4.2, 1.7), ("sedan", "boxy-sedan-70s", 4.9, 1.6), ("kombi", "station-wagon-70s", 5.1, 1.7), ("suv", "family-crossover-suv", 4.6, 2.4),
                      ("pickup", "ranger-pickup-truck", 4.9, 2.1), ("van", "kei-van", 3.9, 2.4), ("sport", "wedge-coupe-80s", 4.5, 1.4)):
    k = 1.2 if name == "van" else 1.0
    turntable(f"auto_{name}", lambda: [(studio.tinted(m, KEY), Matrix.Translation((0, 0, 0.03)) @ Matrix.Scale(k, 4))], L, height=H)
for name, m, L, low in (("hopper", "hopper-wagon", 7, 1.15), ("van", "covered-goods-van", 6.5, 1.15), ("open", "open-goods-wagon", 6, 1.25), ("tank", "tank-wagon", 6.2, 1.3)):
    turntable(f"own_{name}", lambda: [(studio.livery(m, KEY, low), Matrix.Translation((0, 0, 0.08)))], L, height=4.2)


def container(g, y0=-3.05, z=0.0):
    """Kontener 20 stóp w kolorze firmy."""
    g.box(-1.22, y0, z, 1.22, y0 + 6.1, z + 2.6, mat("seam", KEY, 0.3))
    for y in (y0 - 0.02, y0 + 5.98):
        for x in (-1.24, 1.1):
            g.box(x, y, z, x + 0.14, y + 0.14, z + 2.62, mat("flat", "#f0ece2", 0.6))


turntable("own_box", lambda: model("flatbed-wagon", z=0.08)() + [(built(lambda g: container(g))()[0][0], Matrix.Translation((0, 0, 1.75)))], 9, height=4.6)
turntable("container", built(container), 6.1, height=2.7)
for part, name in (("body", "plane"), ("shadow", "plane_shadow")):
    turntable(name, lambda: [(studio.tinted("cargo-freighter", None), Matrix.Translation((0, 0, 0.05)) @ Matrix.Scale(0.8, 4))], 35, height=13, part=part)
turntable("tractor", model("compact-tractor"), 2.8, height=2.1)
turntable("loco_steam", model("tender-steam-locomotive", z=0.08), 12, height=4.6)
turntable("loco_diesel", model("mainline-diesel-locomotive", z=0.08), 16, height=4.6)
turntable("wagon_hopper", model("hopper-wagon", z=0.08), 7, height=4.2)
turntable("wagon_van", model("covered-goods-van", z=0.08), 6.5, height=4.2)
turntable("wagon_open", model("open-goods-wagon", z=0.08), 6, height=3)
turntable("boat", model("small-fishing-boat", z=-0.3), 6.8, height=3)
turntable("ship_box", built(ship_box), 78, 8, 27, 4)
turntable("ship_bulk", built(ship_bulk), 56, 8, 22, 4)
people = {(a, p): person(a, p) for a in range(len(LOOKS)) for p in range(4)}
sheet("people", [[([(people[a, p], Matrix.Identity(4))], 2 * math.pi * d / 8, 1.25) for d in range(8) for p in range(4)] for a in range(len(LOOKS))],
      (32, 40), (13, 9), args.samples, {"dirs": 8, "phases": 4, "looks": len(LOOKS)})
