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
from harvester import combine
from kit import Mesh, lin, mat, walls
from sights import boat
from mathutils import Matrix

ap = argparse.ArgumentParser()
ap.add_argument("out")
ap.add_argument("--samples", type=int, default=64)
ap.add_argument("--only", default="")
ap.add_argument("--icons", action="store_true", help="zamiast arkuszy duże obrazki pojazdów do okien gry")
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
    if args.icons or args.only and args.only not in name:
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


ICONS = ("truck_small", "truck_mid", "truck_big", "semi", "trailer", "bus", "tram")
cab = []


def icon(name, make):
    """Pojazd w kierunku 0; ciągnik siodłowy razem z naczepą, 7,6 m za nim."""
    if name not in ICONS and not name.startswith(("auto_", "own_")) or args.only and args.only not in name:
        return
    parts = make()
    if name == "semi":
        cab.extend(parts)
        return
    if name == "trailer":
        name = "semi"
        parts = cab + [(me, Matrix.Translation((0, 7.6, 0)) @ m) for me, m in parts]
    obs = []
    for me, m in parts:
        ob = bpy.data.objects.new(name, me)
        ob.matrix_world = Matrix.Rotation(math.pi / 2, 4, "Z") @ m
        sc.collection.objects.link(ob)
        obs.append(ob)
    bpy.context.view_layer.update()
    studio.icon(f"{args.out}/{name}.png", obs, 480, 240, args.samples)
    for o in obs:
        bpy.data.objects.remove(o)
    print("@", name, flush=True)


def turntable(name, make, length, n=16, height=4.0, per_row=8, samples=None, part="all"):
    if args.icons:
        return icon(name, make)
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


def chassis(g):
    """Podkontenerowa naczepa: sama rama z kołami."""
    fr, dark, tyre = mat("flat", KEY, 0.5), mat("flat", "#3a4046", 0.5), mat("flat", "#1c1e20", 0.9)
    for x in (-0.45, 0.3):
        g.box(x, -5.2, 1.0, x + 0.15, 5.2, 1.25, fr)
    for y in (-5.1, -3.1, -1, 1, 3.05, 5.0):
        g.box(-1.2, y, 1.05, 1.2, y + 0.16, 1.25, dark)
    for y in (2.2, 3.5):
        for x in (-1.22, 0.8):
            wheel(g, x, y, 0.5, 0.42, tyre)
    g.box(-1.2, 5.16, 0.55, 1.2, 5.3, 0.9, fr)


def wheel(g, x, y, r, w, m):
    n = 12
    c = [(y + r * math.cos(2 * math.pi * i / n), r + 0.02 + r * math.sin(2 * math.pi * i / n)) for i in range(n)]
    for (y0, z0), (y1, z1) in zip(c, c[1:] + c[:1]):
        g.quad([(x, y0, z0), (x + w, y0, z0), (x + w, y1, z1), (x, y1, z1)], m)
    for q in (x, x + w):
        p = [(q, a, b) for a, b in c]
        g.quad(p if q == x else p[::-1], mat("flat", "#6a7074", 0.5))


def forklift(g):
    """Wózek widłowy; widły w stronę -Y. Na mapie o ćwierć większy, żeby było go widać."""
    yel, dark, tyre = mat("flat", "#e8a820", 0.45), mat("flat", "#2c3136", 0.6), mat("flat", "#1c1e20", 0.9)
    g.box(-0.6, -0.5, 0.35, 0.6, 1.2, 0.95, yel)
    g.box(-0.6, 0.6, 0.95, 0.6, 1.3, 1.3, dark)
    g.box(-0.3, 0.0, 0.95, 0.3, 0.5, 1.15, dark)
    for x in (-0.55, 0.47):
        for y in (-0.42, 0.95):
            g.beam((x + 0.04, y, 0.95), (x + 0.04, y, 2.2), 0.08, dark)
        g.beam((x + 0.04, -0.75, 0.15), (x + 0.04, -0.75, 2.5), 0.12, dark)
        g.box(x - 0.02, -1.9, 0.12, x + 0.14, -0.75, 0.2, dark)
    g.box(-0.62, -0.5, 2.18, 0.62, 1.05, 2.26, yel)
    for x in (-0.68, 0.46):
        wheel(g, x, -0.35, 0.32, 0.22, tyre)
        wheel(g, x, 0.95, 0.28, 0.22, tyre)
    # kierowca w kasku
    g.box(-0.2, 0.05, 1.15, 0.2, 0.32, 1.7, mat("flat", "#e0662a", 0.8))
    g.cyl(0, 0.18, 1.7, 1.95, 0.12, mat("flat", "#e0b090", 0.8), n=10)
    g.cyl(0, 0.18, 1.88, 2.04, 0.15, mat("flat", "#f2f0e8", 0.5), 0.08, 10)


def pallet(g):
    """Paleta paczek w kolorze firmy, z białymi naklejkami."""
    r, white, w = g.r, mat("flat", "#f7f3ea", 0.7), mat("wood", "#a8855a")
    for x in (-0.6, -0.08, 0.44):
        g.box(x, -0.6, 0.0, x + 0.16, 0.6, 0.14, w)
    g.box(-0.62, -0.62, 0.14, 0.62, 0.62, 0.18, w)
    tan = mat("flat", "#c49a62", 0.85)
    for i, (x, y, z, a, b, h, m) in enumerate(((-0.6, -0.6, 0.18, 0.62, 0.6, 0.55, 0), (0.04, -0.6, 0.18, 0.56, 0.6, 0.45, 1), (-0.6, 0.02, 0.18, 0.56, 0.58, 0.5, 1), (0.0, 0.02, 0.18, 0.6, 0.58, 0.6, 0),
                                                   (-0.55, -0.55, 0.73, 0.6, 0.55, 0.45, 1), (0.08, -0.5, 0.63, 0.5, 0.5, 0.5, 0), (-0.5, 0.05, 0.68, 0.45, 0.5, 0.4, 0), (0.02, 0.05, 0.78, 0.5, 0.5, 0.35, 1))):
        box = mat("flat", KEY, 0.7) if m == 0 else tan
        tape = white if m == 0 else mat("flat", KEY, 0.7)
        g.box(x, y, z, x + a, y + b, z + h, box)
        for q in ((x + a * 0.25, y - 0.012, z + h * 0.3, x + a * 0.75, y, z + h * 0.8), (x + a, y + b * 0.25, z + h * 0.3, x + a + 0.012, y + b * 0.75, z + h * 0.8), (x - 0.012, y + b * 0.25, z + h * 0.3, x, y + b * 0.75, z + h * 0.8), (x + a * 0.25, y + b, z + h * 0.3, x + a * 0.75, y + b + 0.012, z + h * 0.8)):
            g.box(*q, tape)


def spreader(g):
    """Wózek suwnicy i chwytak nad kontenerem; liny dorysowuje gra."""
    m = mat("flat", "#e8a820", 0.5)
    for x in (-1.1, 0.95):
        g.box(x, -3.0, 0, x + 0.15, 3.0, 0.22, m)
    for y in (-3.0, -0.15, 2.85):
        g.box(-1.1, y, 0, 1.1, y + 0.18, 0.22, m)
    g.box(-0.5, -0.6, 0.2, 0.5, 0.6, 0.55, mat("flat", "#2c3136", 0.6))


def trolley(g):
    g.box(-1.7, -1.4, 0, 1.7, 1.4, 0.7, mat("flat", "#2c3136", 0.6))
    g.box(0.5, -2.6, -1.9, 1.7, -1.3, 0.1, mat("flat", "#e8e6e0", 0.4))
    g.box(0.55, -2.66, -1.6, 1.65, -2.58, -0.6, mat("flat", "#26343f", 0.2))


def big(fn, k):
    return lambda: [(me, m @ Matrix.Scale(k, 4)) for me, m in built(fn)()]


turntable("chassis", built(chassis), 10.6, height=1.4)
turntable("forklift", big(forklift, 1.3), 4.2, height=3.4)
turntable("pallet", big(pallet, 1.3), 2.2, height=2.0, n=8)
turntable("spreader", built(spreader), 6.2, height=0.8)
turntable("trolley", lambda: [(me, Matrix.Translation((0, 0, 2)) @ m) for me, m in built(trolley)()], 5, height=3.2, n=8)
for part, name in (("body", "plane"), ("shadow", "plane_shadow")):
    turntable(name, lambda: [(studio.tinted("cargo-freighter", None), Matrix.Translation((0, 0, 0.05)) @ Matrix.Scale(0.8, 4))], 35, height=13, part=part)
turntable("tractor", model("compact-tractor"), 2.8, height=2.1)
turntable("loco_steam", model("tender-steam-locomotive", z=0.08), 12, height=4.6)
turntable("loco_diesel", model("mainline-diesel-locomotive", z=0.08), 16, height=4.6)
turntable("wagon_hopper", model("hopper-wagon", z=0.08), 7, height=4.2)
turntable("wagon_van", model("covered-goods-van", z=0.08), 6.5, height=4.2)
turntable("wagon_open", model("open-goods-wagon", z=0.08), 6, height=3)
turntable("boat", model("small-fishing-boat", z=-0.3), 6.8, height=3)



def dinghy(name, length, height, **look):
    """Łódki na jeziora; purpury tu nie ma, bo nie należą do żadnej firmy."""
    def make(g):
        boat(g, 0, 0, 0, length, z=-0.12, **look)
    turntable(name, built(make), length, height=height)


dinghy("sail1", 7.0, 10, sail=True, trim="#c8322b")
dinghy("sail2", 6.4, 9.2, sail=True, trim="#2f79c0", c="#e8d9b0")
dinghy("motorboat", 5.4, 2.2, trim="#c8322b")
dinghy("pedalo", 3.6, 2.2, trim="#2f79c0", c="#f2c14a")
turntable("ship_box", built(ship_box), 78, 8, 27, 4)
turntable("ship_bulk", built(ship_bulk), 56, 8, 22, 4)
people = {(a, p): person(a, p) for a in range(len(LOOKS)) for p in range(4)}
sheet("people", [[([(people[a, p], Matrix.Identity(4))], 2 * math.pi * d / 8, 1.25) for d in range(8) for p in range(4)] for a in range(len(LOOKS))],
      (32, 40), (13, 9), args.samples, {"dirs": 8, "phases": 4, "looks": len(LOOKS)})


# --- pole i zagroda -----------------------------------------------------------------------
def part(fn):
    """Siatka z klocków do złożenia z gotowym modelem."""
    return built(fn)()[0][0]


def tractor(behind):
    """Ciągnik z maszyną albo przyczepą; przód ciągnika w stronę -Y."""
    return lambda: [(studio.tinted("compact-tractor", "#2f6f3a"), Matrix.Translation((0, -1.6, 0.03)) @ Matrix.Scale(1.45, 4)), (part(behind), Matrix.Identity(4))]


def seeder(g):
    """Brona z siewnikiem."""
    fr, dark = mat("flat", "#c9582a", 0.5), mat("flat", "#2f3336", 0.6)
    g.beam((0, 0.2, 0.7), (0, 1.8, 0.7), 0.14, dark)
    g.box(-2.7, 1.8, 0.6, 2.7, 2.0, 0.75, fr)
    g.box(-2.6, 2.1, 0.8, 2.6, 2.8, 1.5, fr, mat("flat", "#d9c48a", 0.9))
    for i in range(12):
        x = -2.6 + i * 5.2 / 11
        g.beam((x, 2.0, 0.7), (x, 2.4, 0.05), 0.07, dark)
        g.cyl(x, 3.0, 0.02, 0.34, 0.16, dark, n=8)
    g.box(-2.7, 2.95, 0.3, 2.7, 3.05, 0.38, fr)


def cart(g):
    """Przyczepa z plonem; barwę plonu nadaje gra."""
    side, dark = mat("wood", "#7a5a3c"), mat("flat", "#1f2122", 0.9)
    g.beam((0, 0.2, 0.6), (0, 1.4, 0.7), 0.12, dark)
    g.box(-1.1, 1.3, 0.75, 1.1, 5.2, 0.9, side)
    for a in ((-1.12, 1.3, -1.04, 5.2), (1.04, 1.3, 1.12, 5.2), (-1.1, 1.3, 1.1, 1.38), (-1.1, 5.12, 1.1, 5.2)):
        g.box(a[0], a[1], 0.8, a[2], a[3], 1.55, side)
    r = g.r
    for _ in range(90):
        x, y = r.uniform(-0.95, 0.95), r.uniform(1.45, 5.05)
        z = 1.35 + 0.4 * (1 - (x / 1.1) ** 2) * (1 - ((y - 3.25) / 2.2) ** 2)
        q = r.uniform(0.13, 0.2)
        g.box(x - q, y - q, z - q, x + q, y + q, z + q, mat("flat", KEY, 0.9))
    for x in (-1.25, 1.1):
        for y in (2.1, 4.4):
            g.box(x, y - 0.42, 0.05, x + 0.15, y + 0.42, 0.8, dark)


turntable("combine", built(combine), 9.4, height=3.8)
turntable("tractor_seed", tractor(seeder), 7.6, height=2.9)
turntable("tractor_cart", tractor(cart), 10.6, height=2.9)


def flock(kind):
    """Stado w dwóch maściach; na każdą 4 kroki, 2 klatki skubania trawy i 2 stania."""
    from herd import COATS, coat
    from rig import Rig
    r = Rig(COATS[f"{kind}1"][0])
    out = []
    for k in range(4):
        r.use("Walk", k / 4)
        out.append(r.bake())
    for k in range(2):
        r.use("Idle", 0.25 * k)
        r.aim("Neck", (0, -0.6, -0.8), "Head")
        r.turn("Head", 30 - 12 * k)
        out.append(r.bake())
    for k in range(2):
        r.use("Idle", 0.5 * k)
        r.turn("Tail", 0 if k else 25, "Y")
        out.append(r.bake())
    r.drop()
    return [[coat([me.copy() for me in parts], f"{kind}{k}") for parts in out] for k in (1, 2)]


def crew():
    """Rolnicy i robotnicy z towarem w rękach: 4 kroki, 4 kroki z paczką, 2 schylania, 2 pracy rękami."""
    from rig import Rig
    looks = []
    for name in ("farmer-304a43", "villager", "groundworker", "crane-banksman", "railway-carter", "construction-worker"):
        r = Rig(name)
        out = []
        for k in range(4):
            r.use("Walk", k / 4)
            out.append([(me, Matrix.Identity(4)) for me in r.bake()])
        for k in range(4):
            r.use("Walk", k / 4)
            r.arms((0.12, -0.45, -0.9), (-0.02, -1, 0.05))
            h = r.hands()
            g = Mesh(k)
            g.box(h.x - 0.23, h.y - 0.36, h.z - 0.1, h.x + 0.23, h.y + 0.02, h.z + 0.24, mat("flat", KEY, 0.8))
            g.box(h.x - 0.1, h.y - 0.37, h.z, h.x + 0.1, h.y - 0.35, h.z + 0.16, mat("flat", "#f7f3ea", 0.8))
            ob = g.build("paczka", sc.collection)
            box = ob.data
            bpy.data.objects.remove(ob)
            out.append([(me, Matrix.Identity(4)) for me in r.bake() + [box]])
        for k in range(2):
            r.use("Idle", 0)
            for b, a in (("LeftUpLeg", -28), ("RightUpLeg", -14), ("LeftLeg", 40), ("RightLeg", 30), ("Spine", 48), ("Spine1", 18)):
                r.turn(b, a)
            r.arms((0.15, -0.35, -0.9), (0.05, -0.3 - 0.3 * k, -0.9))
            out.append([(me, Matrix.Identity(4)) for me in r.bake()])
        for k in range(2):
            r.use("Idle", 0)
            r.arms((0.15, -0.6, -0.8), (-0.1, -1, 0.1 + 0.35 * k))
            out.append([(me, Matrix.Identity(4)) for me in r.bake()])
        r.drop()
        looks.append(out)
    return looks


def porters():
    """Tragarz z dwukołowym wózkiem: rząd z paczkami i rząd pusty, po 4 kroki."""
    from rig import Rig
    r = Rig("groundworker")
    rows = [[], []]
    for k in range(4):
        r.use("Walk", k / 4)
        r.arms((0.1, -0.5, -0.8), (-0.02, -0.95, -0.2))
        man = r.bake()
        for row, load in zip(rows, (True, False)):
            g = Mesh("wozek")
            fr, tyre = mat("flat", "#c8452f", 0.5), mat("flat", "#1c1e20", 0.9)
            for x in (-0.28, 0.24):
                g.beam((x + 0.02, -0.5, 1.12), (x + 0.02, -1.0, 0.12), 0.06, fr)
                wheel(g, x - 0.06, -0.95, 0.17, 0.1, tyre)
            g.box(-0.3, -1.45, 0.08, 0.3, -1.0, 0.13, fr)
            if load:
                g.box(-0.34, -1.55, 0.14, 0.34, -0.95, 0.62, mat("flat", KEY, 0.75))
                g.box(-0.16, -1.565, 0.26, 0.16, -1.55, 0.52, mat("flat", "#f7f3ea", 0.7))
                g.box(-0.3, -1.45, 0.62, 0.3, -0.85, 1.0, mat("flat", "#c49a62", 0.85))
                g.box(-0.14, -1.465, 0.7, 0.14, -1.45, 0.92, mat("flat", KEY, 0.7))
            ob = g.build("wozek", sc.collection)
            row.append([(me, Matrix.Identity(4)) for me in man + [ob.data]])
            bpy.data.objects.remove(ob)
    r.drop()
    return rows


if not args.only or "porter" in args.only:
    sheet("porter", [[(row[p], 2 * math.pi * d / 8, 1.25) for d in range(8) for p in range(4)] for row in porters()],
          (56, 56), (26, 18), args.samples, {"dirs": 8, "phases": 4, "looks": 2})
for kind, size in (("cow", 1.15), ("beef", 1.2), ("pig", 1.25), ("sheep", 1.25)):
    if not args.only or kind in args.only:
        sheet(kind, [[([(me, Matrix.Identity(4)) for me in look[p]], 2 * math.pi * d / 8, size) for d in range(8) for p in range(8)] for look in flock(kind)],
              (44, 44), (20, 14), args.samples, {"dirs": 8, "phases": 8, "looks": 2})
if not args.only or "crew" in args.only:
    sheet("crew", [[(look[p], 2 * math.pi * d / 8, 1.25) for d in range(8) for p in range(12)] for look in crew()],
          (44, 44), (20, 12), args.samples, {"dirs": 8, "phases": 12, "looks": 6})
