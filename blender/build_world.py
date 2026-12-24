"""Buduje świat gry w Blenderze i eksportuje go do gry.

Uruchomienie (Python 3.13 z pakietem bpy):  python blender/build_world.py
Wynik: build/miasto.blend, build/raw/{static,dynamic,vehicles}.glb, game/public/assets/layout.json
"""
import math
import os
import random
import sys

import bpy
from mathutils import Vector, noise

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)

import layout as L  # noqa: E402
import meshkit as K  # noqa: E402
from meshkit import MeshBuilder, add_object, place, place_moving  # noqa: E402

BUILD = os.path.join(ROOT, "build")
RAW = os.path.join(BUILD, "raw")
T = L.TILE
rng = random.Random(7)

COLORS = dict(
    asphalt="#4a4f57", line="#e9e4d2", walk="#b9b4a8", curb="#98938a", pave="#a9a69c",
    dirt="#a98a5f", dirt_dark="#6f6353", dirt_red="#96694c", gravel="#a39c8d", concrete="#9b9a94",
    lawn="#7fae55",
)
emitters = []


def smoke(site, x, y, z, size=1.0):
    emitters.append(dict(site=site, x=x, y=y, z=z, size=size))


def collection(name):
    c = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(c)
    return c


# --- teren -------------------------------------------------------------------
def smoothstep(a, b, v):
    t = min(1.0, max(0.0, (v - a) / (b - a)))
    return t * t * (3 - 2 * t)


def terrain_height(x, y):
    r = L.RAIL
    west, east = r["x0"] - 12 - x, x - r["x1"] - 12
    south, north = r["y0"] - 12 - y, y - r["y1"] - 12
    n = noise.noise(Vector((x * 0.028, y * 0.028, 3.1))) * 0.5 + 0.5
    n2 = noise.noise(Vector((x * 0.09, y * 0.09, 9.7)))
    hill = 0.0
    for d, amp in ((west, 27), (north, 24), (east, 9), (south, 3)):
        hill += amp * smoothstep(0, 34, d) * (0.45 + 0.8 * n)
    hill += n2 * 0.18 * hill
    rd = abs(x - L.river_x(y))
    hill *= smoothstep(8, 40, rd)
    return -0.14 + hill - 4.2 * (1 - smoothstep(5.0, 10.5, rd))


def terrain_color(p, normal):
    x, y, z = p
    n = noise.noise(Vector((x * 0.05, y * 0.05, 1.0)))
    k = noise.noise(Vector((x * 0.4, y * 0.4, 5.0)))
    if z < -0.6:
        return K.srgb("#b59f74" if z > -2.2 else "#7d7458")
    if z > 21 + 4 * n:
        return K.srgb("#dfe3e4")
    if z > 3 and normal.z < 0.80:
        return K.srgb("#8b8579" if k > 0 else "#7c776d")
    a, b = Vector(K.srgb("#76994f")[:3]), Vector(K.srgb("#93b064")[:3])
    c = a.lerp(b, min(1, max(0, 0.5 + n * 0.8 + k * 0.25)))
    if z > 8:
        c = c.lerp(Vector(K.srgb("#7a8a55")[:3]), 0.5)
    return (*c, 1.0)


def build_terrain(coll):
    x0, x1, y0, y1 = L.BOUNDS
    step = 3.0
    nx, ny = int((x1 - x0) / step), int((y1 - y0) / step)
    g = [[Vector((x0 + i * step, y0 + j * step, terrain_height(x0 + i * step, y0 + j * step)))
          for j in range(ny + 1)] for i in range(nx + 1)]
    mb = MeshBuilder()
    for i in range(nx):
        for j in range(ny):
            a, b, c, d = g[i][j], g[i + 1][j], g[i + 1][j + 1], g[i][j + 1]
            for tri in ((a, b, c), (a, c, d)) if (i + j) % 2 else ((a, b, d), (b, c, d)):
                nrm = (tri[1] - tri[0]).cross(tri[2] - tri[0]).normalized()
                mb.face(tri, terrain_color((tri[0] + tri[1] + tri[2]) / 3, nrm))
    # boki makiety: warstwa ziemi i skały
    border = [[g[i][0] for i in range(nx + 1)], [g[nx][j] for j in range(ny + 1)],
              [g[i][ny] for i in range(nx, -1, -1)], [g[0][j] for j in range(ny, -1, -1)]]
    for side in border:
        for a, b in zip(side, side[1:]):
            for za, zb, ta, tb, col in ((-6.5, -6.5, a.z, b.z, "#8a6a47"), (-13, -13, -6.5, -6.5, "#6b5644")):
                mb.face([(a.x, a.y, za), (b.x, b.y, zb), (b.x, b.y, tb), (a.x, a.y, ta)], col)
    add_object("terrain", mb.mesh("terrain"), coll)


def build_water(coll):
    mb = MeshBuilder()
    y, y1 = L.BOUNDS[2], L.BOUNDS[3]
    while y < y1:
        a, b = L.river_x(y), L.river_x(y + 5)
        mb.face([(a - 9, y, -1.7), (a + 9, y, -1.7), (b + 9, y + 5, -1.7), (b - 9, y + 5, -1.7)], "#4f9fc4")
        y += 5
    mat = K.material("water", roughness=0.18, color=K.srgb("#66b4d2"))
    add_object("water", mb.mesh("water", mat), coll)


# --- drogi ---------------------------------------------------------------------
def build_roads(coll):
    cells = L.road_cells(L.road_edges())
    mb = MeshBuilder()
    asphalt, line, walk = COLORS["asphalt"], COLORS["line"], COLORS["walk"]
    dirs = [(1, 0), (0, 1), (-1, 0), (0, -1)]
    for (i, j), con in sorted(cells.items()):
        cx, cy = i * T, j * T
        city = L.is_city((i, j))

        def rect(u0, v0, u1, v1, z, color, d=(1, 0)):
            """Prostokąt w układzie ramienia: u wzdłuż kierunku d, v w lewo."""
            px = [d[0] * u - d[1] * v for u in (u0, u1) for v in (v0, v1)]
            py = [d[1] * u + d[0] * v for u in (u0, u1) for v in (v0, v1)]
            mb.rect(cx + min(px), cy + min(py), cx + max(px), cy + max(py), z, color)

        def block(u0, v0, u1, v1, d):
            px = [d[0] * u - d[1] * v for u in (u0, u1) for v in (v0, v1)]
            py = [d[1] * u + d[0] * v for u in (u0, u1) for v in (v0, v1)]
            mb.box(cx + min(px), cy + min(py), -0.1, cx + max(px), cy + max(py), 0.13, COLORS["curb"], top=walk)

        rect(-3, -3, 3, 3, 0.02, asphalt)
        if len(con) == 1:  # ślepy wjazd dociągnięty do placu zakładu
            d = next(iter(con))
            rect(3, -3, 4.1, 3, 0.02, asphalt, (-d[0], -d[1]))
        for d in dirs:
            if d in con:
                rect(3, -3, 4, 3, 0.02, asphalt, d)
            elif city:
                block(3, -3, 4, 3, d)
            if city:  # narożnik chodnika
                block(3, 3, 4, 4, d)
        if len(con) == 2 and (tuple(con)[0][0] == -tuple(con)[1][0]) and (tuple(con)[0][1] == -tuple(con)[1][1]):
            d = tuple(con)[0]
            for u in (-3.2, 0.8):
                rect(u, -0.09, u + 2.2, 0.09, 0.035, line, d)
            for v in (-2.85, 2.73):
                rect(-4, v, 4, v + 0.12, 0.035, line, d)
        elif city and len(con) >= 3:
            for d in con:
                for k in range(6):
                    rect(3.05, -2.6 + k * 0.95, 3.95, -2.15 + k * 0.95, 0.035, line, d)
    # most drogowy: płyta, barierki i filary
    bx = [i * T for i, _ in L.BRIDGE_CELLS]
    x0, x1 = min(bx) - T / 2, max(bx) + T / 2
    mb.box(x0, -4.2, -0.9, x1, 4.2, 0.0, "#8d8a82", bottom=True)
    for y in (-4.1, 3.7):
        mb.box(x0, y, 0.0, x1, y + 0.4, 0.95, "#c3bdae")
        for k in range(9):
            px = x0 + k * (x1 - x0) / 8
            mb.box(px - 0.35, y - 0.1, 0.0, px + 0.35, y + 0.5, 1.35, "#aaa495")
    for px in (-27, -20, -13):
        mb.box(px - 0.8, -3.6, -4.6, px + 0.8, 3.6, -0.9, "#a29c8d")
    add_object("roads", mb.mesh("roads"), coll)


# --- tory ------------------------------------------------------------------------
def build_rail(coll):
    mb = MeshBuilder()
    ln = L.rail_length()

    def on_bridge(s):
        x, y, _ = L.rail_point(s)
        return abs(y) > 100 and abs(x - L.river_x(y)) < 11.9

    n = int(ln / 2)
    ds = ln / n
    for k in range(n):
        if on_bridge(k * ds) and on_bridge((k + 1) * ds):
            continue
        a, b = (L.rail_point(k * ds), L.rail_point((k + 1) * ds))

        def pt(p, side, z):
            return (p[0] - math.sin(p[2]) * side, p[1] + math.cos(p[2]) * side, z)

        def strip(s0, z0, s1, z1, col):
            mb.face([pt(a, s0, z0), pt(b, s0, z0), pt(b, s1, z1), pt(a, s1, z1)], col)

        strip(-2.1, -0.16, -1.45, 0.14, "#8f887c")
        strip(-1.45, 0.14, 1.45, 0.14, "#9a9386")
        strip(1.45, 0.14, 2.1, -0.16, "#8f887c")
        for c in (-0.76, 0.76):
            strip(c - 0.05, 0.14, c - 0.05, 0.3, "#6d5a4d")
            strip(c - 0.05, 0.3, c + 0.05, 0.3, "#c9ccd0")
            strip(c + 0.05, 0.3, c + 0.05, 0.14, "#6d5a4d")
    m = int(ln / 0.8)
    for k in range(m):
        s = k * ln / m
        if on_bridge(s):
            continue
        x, y, h = L.rail_point(s)
        c, sn = math.cos(h), math.sin(h)

        def q(u, v, z):
            return (x + c * u - sn * v, y + sn * u + c * v, z)

        u, v, z0, z1 = 0.13, 1.25, 0.14, 0.21
        mb.face([q(-u, -v, z1), q(u, -v, z1), q(u, v, z1), q(-u, v, z1)], "#7a5a3e")
        for sgn in (-1, 1):
            pts = [q(sgn * u, -v, z0), q(sgn * u, v, z0), q(sgn * u, v, z1), q(sgn * u, -v, z1)]
            mb.face(pts if sgn > 0 else pts[::-1], "#694c34")
    add_object("rail", mb.mesh("rail"), coll)
    for y in (L.RAIL["y0"], L.RAIL["y1"]):
        rx = L.river_x(y)
        for off in (0, 12):
            place("steel-girder-bridge", coll, rx - 12 + off, y, rot=90)


# --- elementy przemysłowe modelowane tutaj ------------------------------------------
def chimney(mb, x, y, h, r=1.0, body="#a5583f", band="#e8e2d4"):
    mb.box(x - r * 1.35, y - r * 1.35, 0, x + r * 1.35, y + r * 1.35, 2.2, "#8a7a6c")
    mb.tube((x, y, 2.2), (x, y, h), r, r * 0.66, body, 14, caps=False)
    for z in (h * 0.72, h * 0.86):
        rr = r * (1 - 0.34 * (z - 2.2) / (h - 2.2))
        mb.tube((x, y, z), (x, y, z + h * 0.05), rr * 1.04, rr * 1.03, band, 14, caps=False)
    mb.tube((x, y, h - 0.5), (x, y, h + 0.2), r * 0.82, r * 0.82, "#6f3d2e", 14, caps=False)
    mb.tube((x, y, h + 0.02), (x, y, h + 0.05), r * 0.8, r * 0.8, "#2b2624", 14)


def saw_hall(mb, x0, y0, x1, y1, h, teeth, wall, trim="#d9d2c0", roof="#5b6470", glass="#8fc3da"):
    """Hala z dachem szedowym: świetliki od północy, bramy od południa."""
    mb.box(x0, y0, 0, x1, y1, h, wall, top="#4c4a48")
    mb.box(x0 - 0.12, y0 - 0.12, 0, x1 + 0.12, y1 + 0.12, 0.7, "#7b746a")
    mb.box(x0 - 0.15, y0 - 0.15, h - 0.35, x1 + 0.15, y1 + 0.15, h, trim)
    w = (x1 - x0) / teeth
    for k in range(teeth):
        a, b, r = x0 + k * w, x0 + (k + 1) * w, h + w * 0.55
        mb.face([(a, y0, h), (b, y0, h), (b, y0, r)], wall)
        mb.face([(b, y1, h), (a, y1, h), (b, y1, r)], wall)
        mb.face([(a, y0, h), (b, y0, r), (b, y1, r), (a, y1, h)], roof)
        mb.face([(b, y0, h), (b, y1, h), (b, y1, r), (b, y0, r)], trim)
        mb.face([(b + 0.03, y0 + 0.4, h + 0.3), (b + 0.03, y1 - 0.4, h + 0.3), (b + 0.03, y1 - 0.4, r - 0.35), (b + 0.03, y0 + 0.4, r - 0.35)], glass)
        for y, sgn in ((y0, -1), (y1, 1)):  # pas okien
            for m in range(2):
                wx = a + w * (0.12 + 0.44 * m)
                pts = [(wx, y + sgn * 0.04, h * 0.5), (wx + w * 0.32, y + sgn * 0.04, h * 0.5),
                       (wx + w * 0.32, y + sgn * 0.04, h * 0.84), (wx, y + sgn * 0.04, h * 0.84)]
                mb.face(pts if sgn < 0 else pts[::-1], glass)
        gx = a + w * 0.28
        if k % 2 == 0:
            mb.box(gx, y0 - 0.1, 0, gx + w * 0.44, y0 + 0.1, h * 0.42, "#3f6f8c")


def blast_furnace(mb, x, y):
    mb.tube((x, y, 0), (x, y, 1.6), 4.0, 3.8, "#7d756b", 16)
    mb.tube((x, y, 1.6), (x, y, 7), 2.9, 3.4, "#8c4a37", 16)
    mb.tube((x, y, 7), (x, y, 14.5), 3.4, 2.1, "#7a3f30", 16)
    mb.tube((x, y, 14.5), (x, y, 17), 2.3, 1.5, "#4e5661", 16)
    for z in (4.2, 7, 10.4):
        mb.tube((x, y, z), (x, y, z + 0.35), 3.65, 3.65, "#4e5661", 16)
    for k in range(4):  # podpory pomostu
        a = math.pi / 4 + k * math.pi / 2
        px, py = x + 4.6 * math.cos(a), y + 4.6 * math.sin(a)
        mb.box(px - 0.25, py - 0.25, 0, px + 0.25, py + 0.25, 14.6, "#59636f")
    mb.box(x - 4.8, y - 4.8, 14.5, x + 4.8, y + 4.8, 14.9, "#59636f", bottom=True)
    for sx in (-1, 1):
        mb.beam((x + 4.7 * sx, y - 4.7, 15.8), (x + 4.7 * sx, y + 4.7, 15.8), 0.15, 0.15, "#d8b23c")
        mb.beam((x - 4.7, y + 4.7 * sx, 15.8), (x + 4.7, y + 4.7 * sx, 15.8), 0.15, 0.15, "#d8b23c")
    mb.beam((x - 21, y, 0.8), (x - 1.5, y, 16.6), 2.0, 0.5, "#6a7480")  # skip wsadowy
    for k in range(1, 5):
        px = x - 21 + k * 3.8
        mb.box(px - 0.2, y - 0.8, 0, px + 0.2, y + 0.8, 0.5 + (px - x + 21) * 0.81, "#59636f")
    for k in range(3):  # nagrzewnice
        sx = x + 8 + k * 4.2
        mb.tube((sx, y + 1, 0), (sx, y + 1, 11), 1.7, 1.7, "#9aa3ab", 14)
        mb.tube((sx, y + 1, 11), (sx, y + 1, 12.4), 1.7, 0.4, "#7f8a94", 14)
    mb.tube((x + 2, y + 1, 12), (x + 17, y + 1, 12.6), 0.55, 0.55, "#b7643f", 10)


def fence(mb, x0, y0, x1, y1, gap=None):
    """Płot wokół placu; gap = (oś, od, do) - przerwa na bramę."""
    sides = [((x0, y0), (x1, y0)), ((x1, y0), (x1, y1)), ((x1, y1), (x0, y1)), ((x0, y1), (x0, y0))]
    for a, b in sides:
        d = math.dist(a, b)
        n = max(1, round(d / 3))
        for k in range(n):
            p = [a[t] + (b[t] - a[t]) * k / n for t in (0, 1)]
            q = [a[t] + (b[t] - a[t]) * (k + 1) / n for t in (0, 1)]
            m = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
            if gap and math.dist(m, gap[:2]) < gap[2]:
                continue
            mb.box(p[0] - 0.09, p[1] - 0.09, 0, p[0] + 0.09, p[1] + 0.09, 1.3, "#6e5b45")
            for z in (0.55, 1.05):
                mb.beam((*p, z), (*q, z), 0.07, 0.14, "#8a7355")


def heap(mb, x, y, r, h, colors):
    """Hałda surowca: nieregularny stożek."""
    n = 11
    ring = [(x + r * (0.85 + 0.3 * rng.random()) * math.cos(2 * math.pi * k / n),
             y + r * (0.85 + 0.3 * rng.random()) * math.sin(2 * math.pi * k / n), 0) for k in range(n)]
    mid = [(x + (px - x) * 0.55 + rng.uniform(-.2, .2), y + (py - y) * 0.55 + rng.uniform(-.2, .2), h * rng.uniform(0.5, 0.68)) for px, py, _ in ring]
    top = (x, y, h)
    for k in range(n):
        m = (k + 1) % n
        mb.face([ring[k], ring[m], mid[m], mid[k]], rng.choice(colors))
        mb.face([mid[k], mid[m], top], rng.choice(colors))


# --- zakłady ------------------------------------------------------------------------
COAL = ["#2b2c30", "#36373c", "#222327"]
ORE = ["#9c5a3c", "#87492f", "#ad6a48"]


def build_sites(st, dyn):
    mb = MeshBuilder()
    for x0, y0, x1, y1, col in L.PADS.values():
        mb.box(x0, y0, -0.5, x1, y1, 0.0, COLORS[col])
    pads = L.PADS

    # kopalnia węgla
    place_moving("mine-headframe-735cf4", dyn, -127, 40, "sheave", {"sheave": ("x", 0.6)}, rot=0, scale=1.55, label="coal:headframe")
    place("coal-stage", st, -137.5, 36, rot=90, scale=1.1)
    place("mine-shack", st, -121, 22.5, rot=90)
    place("coal-merchant-s-bin", st, -139, 22, rot=90)
    place("coal-merchant-s-bin", st, -139, 26, rot=90)
    for x, y, r, h in ((-134, 45, 3.8, 3.2), (-131, 27, 3.2, 2.6), (-138, 46, 2.6, 2)):
        heap(mb, x, y, r, h, COAL)
    mb.beam((-128, 36, 5.4), (-134, 43.4, 3.6), 1.2, 0.35, "#5c5a57")
    place("coal-seam-deposit", st, -120.5, 46, scale=3.2)
    fence(mb, *pads["coal"][:4], gap=(-116, 32, 5))

    # kopalnia rudy
    place_moving("mine-headframe-de1ad0", dyn, -127, -28, "pulley", {"pulley": ("x", 0.6)}, rot=0, scale=1.9, label="iron:headframe")
    place("articulated-dump-truck", st, -121, -43, rot=205, scale=0.85)
    place_moving("tracked-excavator", dyn, -132, -44, "none", {}, rot=120, label="iron:excavator")
    place("mine-shack", st, -121, -22, rot=90)
    for x, y, s, r in ((-138, -46, 4.2, 20), (-137, -26, 3.6, 130), (-139, -36, 3, 70)):
        place("iron-ore-deposit", st, x, y, rot=r, scale=s)
    for x, y, r, h in ((-129, -38, 3.6, 2.8), (-122, -35, 2.4, 1.9)):
        heap(mb, x, y, r, h, ORE)
    fence(mb, *pads["iron"][:4], gap=(-116, -32, 5))

    # farma
    place("red-barn", st, -82, 53, scale=1.35)
    place("timber-barn", st, -73, 53.5)
    place("gabled-farmhouse", st, -74, 42, rot=270, scale=1.1)
    place("grain-silo", st, -89.5, 56, scale=1.35)
    place("grain-silo", st, -89.5, 51.4, rot=40, scale=1.35)
    place_moving("windpump-tower", dyn, -84, 40, "wheel", {"wheel": ("y", 0.45)}, scale=1.35, label="farm:windpump")
    place("compact-tractor", st, -79, 46.5, rot=60, scale=1.3)
    for x0, y0, x1, y1, crop in L.FIELDS:
        mb.box(x0, y0, -0.4, x1, y1, 0.02, "#7d5b3a" if crop == "corn" else "#a5863f")
        gap = 1.45
        ny = int((y1 - y0 - 1) / gap)
        nx = int((x1 - x0 - 1) / gap)
        for a in range(nx + 1):
            for b in range(ny + 1):
                if a % 6 == 5:
                    continue  # ścieżka technologiczna
                px, py = x0 + 0.8 + a * gap + rng.uniform(-.12, .12), y0 + 0.8 + b * gap + rng.uniform(-.12, .12)
                wheat = crop == "wheat"
                crop_mesh = K.simplified("wheat-crop" if wheat else "corn-crop", 0.3)
                add_object(crop, crop_mesh, st, (px, py, 0), rng.uniform(0, 360),
                           rng.uniform(1.75, 2.05) if wheat else rng.uniform(1.0, 1.2))

    # młyn i piekarnia nad rzeką
    mb.box(-31.5, 15, -4.6, -24.4, 25, 0.0, "#8d877b")
    place_moving("water-mill", dyn, -28, 20, "wheel", {"wheel": ("x", 0.12)}, scale=1.5, label="mill:watermill")
    place_moving("windmill", dyn, -55.5, 26.5, "sails", {"sails": ("y", 0.14)}, scale=1.6, label="mill:windmill")
    place("two-story-house", st, -41, 25.5, rot=0, scale=1.15)
    place("timber-barn", st, -34.8, 27.5, rot=0)
    place("market-stall", st, -37.5, 15.5, rot=0, scale=1.4)
    for x, y, r in ((-54, 15, 10), (-52, 14.4, 30), (-55.8, 14.6, 0)):
        place("freight-crate-and-sack", st, x, y, rot=r, scale=1.4)
    smoke("mill", -38.9, 26.2, 10.0, 0.7)

    # huta
    saw_hall(mb, -99, -91, -78, -76, 7.5, 4, "#9a5a45")
    blast_furnace(mb, -62, -83)
    for x, h in ((-97, 21), (-91, 23.5)):
        chimney(mb, x, -73.2, h, 1.25)
        smoke("steel", x, -73.2, h + 0.4, 1.5)
    smoke("steel", -62, -83, 17.4, 1.3)
    place("yard-crane", st, -79.5, -72, rot=-60)
    heap(mb, -82, -73, 1.6, 1.3, ORE)
    heap(mb, -57, -72, 2.6, 2.0, COAL)
    heap(mb, -50.5, -72.5, 2.4, 1.9, ORE)
    place("spare-rail-stack", st, -64, -72, rot=90, scale=1.2)
    place("depot-fuel-tank", st, -48.5, -80, rot=0, scale=0.9)
    mb.box(-80, -100.6, -0.4, -64, -96, 0.75, "#a29c8d", top="#b7b1a2")  # rampa kolejowa

    # fabryka narzędzi
    saw_hall(mb, -61, -37, -45, -23, 6.5, 3, "#b98a5a", roof="#4d6473")
    place("cast-iron-loft", st, -39.8, -27, rot=0, scale=0.85)
    chimney(mb, -58.5, -19.5, 17, 1.0, body="#b0694a")
    smoke("tools", -58.5, -19.5, 17.4, 1.1)
    place("rooftop-water-tower", st, -53, -19, scale=1.3)
    for x, y, r in ((-41, -17, 0), (-38.8, -16.4, 25), (-36.3, -17, 0)):
        place("timber-crate", st, x, y, rot=r, scale=1.3)
    place("material-pallet", st, -37, -14.2, rot=90)

    # baza transportowa
    place("auto-repair-garage", st, -82.5, 25.5, rot=0)
    place("depot-fuel-tank", st, -70.5, 24.5, rot=0, scale=0.8)
    place("delivery-truck", st, -88.5, 16, rot=180)
    place("flatbed-delivery-lorry", st, -72, 16.2, rot=180)

    # stacja towarowa
    s = L.SITES["export"]["rail"]
    place("country-station-building", st, s[0], 10, rot=180)
    for k in range(-2, 7):
        place("platform-run", st, s[0], k * 4 - 2, rot=180)
    for y in (-4, 0, 4):
        place("platform-canopy-run", st, s[0], y - 1, rot=180)
    place("station-clock-post", st, 119.4, 26.5, rot=90, z=0.8)
    for y in (-8.5, -6.4):
        place("railway-container", st, 112.5, y - 0.1, rot=90)
    place("yard-crane", st, 117, -7, rot=0)
    place("signal-box", st, 131, 40, rot=270)
    for d in (-40, 60):
        place("semaphore-signal", st, 126.8, d, rot=0)
    place("water-tower", st, 129, -26, rot=270)
    add_object("sites", mb.mesh("sites"), st)


# --- miasto ---------------------------------------------------------------------------
def build_city(st, dyn):
    mb = MeshBuilder()
    for a, b in zip(L.CITY_I, L.CITY_I[1:]):
        for c, d in zip(L.CITY_J, L.CITY_J[1:]):
            x0, x1, y0, y1 = a * T + 4, b * T - 4, c * T + 4, d * T - 4
            park = (a, c) == (2, 4)
            mb.box(x0, y0, -0.3, x1, y1, 0.13, COLORS["walk"], top=COLORS["pave"])
            mb.rect(x0 + 1.2, y0 + 1.2, x1 - 1.2, y1 - 1.2, 0.15, COLORS["lawn"] if park or c == -8 else "#9c978b")
    # park: alejki i fontanna
    mb.rect(33, 37.2, 35, 58.8, 0.17, "#cdb98c")
    mb.rect(21.2, 53, 50.8, 55, 0.17, "#cdb98c")
    mb.rect(26, 37.2, 28, 38.2, 0.17, "#cdb98c")
    mb.tube((43, 45.5, 0.1), (43, 45.5, 0.75), 3.4, 3.3, "#b9b2a2", 16)
    mb.tube((43, 45.5, 0.76), (43, 45.5, 0.78), 2.9, 2.9, "#69b3d1", 16)
    mb.tube((43, 45.5, 0.7), (43, 45.5, 2.2), 0.35, 0.25, "#c9c2b2", 10)
    mb.tube((43, 45.5, 2.1), (43, 45.5, 2.35), 0.5, 1.2, "#c9c2b2", 12)
    for m, x, y, r in L.CITY:
        place(m, st, x, y, rot=r, z=0.13)
    for x, y, r in ((46, 57, 0), (49, 57, 0), (43, 57, 0), (40, 57, 0)):
        place("market-stall", st, x, y, rot=r, scale=1.25, z=0.15)
    for x, y, r in ((39, 43, 90), (39, 48, 90), (47, 43, 270), (47, 48, 270)):
        place("station-bench", st, x, y, rot=r, z=0.15)
    # działki pod rozbudowę
    for k, g in enumerate(L.GROWTH):
        x0, y0, x1, y1 = K.footprint(g["model"], g["x"], g["y"], g["rot"])
        mb.rect(x0 + 0.3, y0 + 0.3, x1 - 0.3, y1 - 0.3, 0.17, COLORS["dirt"])
        body, _, _ = K.load(g["model"])
        add_object(f"grow:{k}", body, dyn, (g["x"], g["y"], 0.13), g["rot"])
    # latarnie, drzewa uliczne, światła
    cells = L.road_cells(L.road_edges())
    for (i, j), con in sorted(cells.items()):
        if not (2 <= i <= 12):
            continue
        x, y = i * T, j * T
        vertical = con == {(0, 1), (0, -1)}
        horizontal = con == {(1, 0), (-1, 0)}
        if vertical or horizontal:
            k = j if vertical else i
            for side in (-1, 1):
                px, py = (x + side * 3.6, y) if vertical else (x, y + side * 3.6)
                if (k + (side > 0)) % 2:
                    rot = (90 if side > 0 else 270) if vertical else (180 if side > 0 else 0)
                    place("street-lamp-29f365", st, px, py, rot=rot, z=0.13)
                else:
                    place("street-tree-0d33f3", st, px + (0.35 * side if vertical else 2.0), py + (2.0 if vertical else 0.35 * side), rot=rng.choice((0, 90, 180, 270)), scale=0.62, z=0.1)
        elif len(con) >= 3 and j in (-4, 0, 4) and i in (2, 7, 12):
            place("traffic-light-5e5ae6", st, x - 3.5, y - 3.5, rot=0, z=0.13, scale=1.15)
            place("traffic-light-5e5ae6", st, x + 3.5, y + 3.5, rot=180, z=0.13, scale=1.15)
    for x, y in ((22, 56), (24, 50.5), (30.5, 57), (31, 50.5), (37, 39.5), (49.5, 39.5), (49.5, 51), (37.5, 51.2), (22, 39.5), (46, 38.8)):
        place(rng.choice(("broadleaf-oak", "maple-tree", "broad-canopy-shade-tree")), st, x, y, rot=rng.uniform(0, 360), scale=rng.uniform(0.8, 1.0), z=0.1)
    for x, y in ((31, -48), (43, -48), (22, -48), (50, -40), (47, -48), (71, -48), (82, -48), (90, -48), (30, -16), (40, -15.5), (22, -15.5), (86, -16), (79, 24), (77.5, 38), (62, 47.8), (80, 5.8), (38, 16.5)):
        place(rng.choice(("broadleaf-oak", "maple-tree")), st, x, y, rot=rng.uniform(0, 360), scale=rng.uniform(0.6, 0.8), z=0.1)
    add_object("city_ground", mb.mesh("city_ground"), st)


# --- zieleń -----------------------------------------------------------------------------
def scatter_nature(st):
    cells = L.road_cells(L.road_edges())
    keep_out = [p[:4] for p in L.PADS.values()] + [f[:4] for f in L.FIELDS]
    n_rail = int(L.rail_length() / 3)
    rail = [L.rail_point(k * 3)[:2] for k in range(n_rail)]
    x0, x1, y0, y1 = L.BOUNDS

    def free(x, y, r):
        if any(a - r < x < c + r and b - r < y < d + r for a, b, c, d in keep_out):
            return False
        if abs(x - L.river_x(y)) < 11 + r:
            return False
        if 11 < x < 106 and -72 < y < 72:
            return False
        if any(abs(x - i * T) < 4.5 + r and abs(y - j * T) < 4.5 + r for i, j in cells):
            return False
        if 112 < x < 136 and -32 < y < 46:
            return False
        return all((x - a) ** 2 + (y - b) ** 2 > (3.8 + r) ** 2 for a, b in rail)

    placed = []
    for _ in range(5200):
        x, y = rng.uniform(x0 + 3, x1 - 3), rng.uniform(y0 + 3, y1 - 3)
        h = terrain_height(x, y)
        forest = noise.noise(Vector((x * 0.022, y * 0.022, 40.0)))
        dens = 0.95 if h > 2 else (0.75 if forest > 0.12 else 0.10)
        if h > 19 or rng.random() > dens or not free(x, y, 1.6):
            continue
        if any((x - a) ** 2 + (y - b) ** 2 < 3.1 ** 2 for a, b in placed):
            continue
        placed.append((x, y))
        pine = h > 5 or noise.noise(Vector((x * 0.03, y * 0.03, 70.0))) > 0.05
        name = rng.choices(("tall-pine-tree", "young-pine"), (4, 1))[0] if pine else rng.choices(
            ("broadleaf-oak", "maple-tree", "broad-canopy-shade-tree", "birch-tree"), (5, 1, 2, 3))[0]
        place(name, st, x, y, rot=rng.uniform(0, 360), scale=rng.uniform(0.75, 1.15), z=h - 0.12)
        if len(placed) > 620:
            break
    for _ in range(260):
        x, y = rng.uniform(x0 + 3, x1 - 3), rng.uniform(y0 + 3, y1 - 3)
        if free(x, y, 0.8):
            place("bush-8bb596", st, x, y, rot=rng.uniform(0, 360), scale=rng.uniform(1.4, 2.4), z=terrain_height(x, y) - 0.05)
    print("drzewa:", len(placed))


# --- pojazdy ------------------------------------------------------------------------------
TRUCKS = {"truck_small": "delivery-truck", "truck_big": "flatbed-delivery-lorry"}
CARS = {"car_taxi": "city-taxi", "car_hatch": "compact-hatchback", "car_suv": "family-crossover-suv",
        "car_van": "family-minivan", "car_bus": "city-bus", "car_garbage": "garbage-truck"}
RAILCARS = {"loco_steam": "tank-steam-locomotive", "loco_diesel": "mainline-diesel-locomotive", "wagon_hopper": "hopper-wagon",
            "wagon_open": "open-goods-wagon", "wagon_van": "covered-goods-van"}


def build_vehicles(coll):
    """Wzorce pojazdów w początku układu; koła jako osobne części z zapisanym promieniem."""
    for label, model in {**TRUCKS, **CARS, **RAILCARS}.items():
        rail = label in RAILCARS
        body, parts, (lo, hi) = K.load(model, r"wheel-[a-z0-9]+" + ("|rods" if rail else ""))
        root = add_object(label, None, coll)
        root["length"] = round(hi.y - lo.y, 3)
        add_object(label + ":body", body, coll, parent=root)
        ground = 0.3 if rail else 0.0
        for part, (mesh, pivot) in parts.items():
            ob = add_object(f"{label}:{part}", mesh, coll, pivot, parent=root)
            if part == "rods":
                ob["crank"] = 0.25
            else:
                ob["radius"] = round(pivot.z - ground, 3)
        if label == "truck_big":  # ładunek na skrzyni
            crate = K.load("timber-crate")[0]
            for k, y in enumerate((-0.2, 1.1, 2.4)):
                add_object(f"{label}:load{k}", crate, coll, (0.0, y, 1.0), rot=k * 90, scale=1.05, parent=root)


# --- eksport ---------------------------------------------------------------------------------
def export(coll, name):
    bpy.ops.object.select_all(action="DESELECT")
    for ob in coll.objects:
        ob.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(RAW, name + ".glb"), use_selection=True, export_extras=True,
        export_animations=False, export_vertex_color="ACTIVE", export_all_vertex_colors=False,
        export_texcoords=False, export_yup=True,
    )


def setup_view():
    sc = bpy.context.scene
    w = bpy.data.worlds.new("niebo")
    sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs[0].default_value = K.srgb("#a9cbe6")
    bg.inputs[1].default_value = 0.75
    sun = bpy.data.lights.new("slonce", "SUN")
    sun.energy = 4.2
    sun.angle = 0.02
    sun.color = (1.0, 0.93, 0.82)
    ob = bpy.data.objects.new("slonce", sun)
    ob.rotation_euler = (math.radians(48), 0, math.radians(-38))
    sc.collection.objects.link(ob)
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Medium High Contrast"
    sc.unit_settings.system = "METRIC"


def main():
    os.makedirs(RAW, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    st, dyn, veh = collection("statyczne"), collection("ruchome"), collection("pojazdy")
    build_terrain(st)
    build_water(dyn)
    build_roads(st)
    build_rail(st)
    build_sites(st, dyn)
    build_city(st, dyn)
    scatter_nature(st)
    build_vehicles(veh)

    prints = [(f"{m}@{x},{y}", K.footprint(m, x, y, r)) for m, x, y, r in L.CITY]
    prints += [(f"grow {g['model']}", K.footprint(g["model"], g["x"], g["y"], g["rot"])) for g in L.GROWTH]
    for a, b in L.check(prints):
        print("KOLIZJA:", a, "<->", b)

    bpy.context.view_layer.update()
    for coll, name in ((st, "static"), (dyn, "dynamic"), (veh, "vehicles")):
        export(coll, name)
    L.export_layout(os.path.join(ROOT, "game", "public", "assets", "layout.json"), emitters)
    setup_view()
    veh.hide_render = True
    veh.hide_viewport = True
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BUILD, "miasto.blend"), compress=True)
    tris = sum(len(o.data.loop_triangles) if o.data.loop_triangles else sum(len(p.vertices) - 2 for p in o.data.polygons)
               for o in st.objects if o.type == "MESH")
    print("obiekty statyczne:", len(st.objects), "trójkąty:", tris)


if __name__ == "__main__":
    main()
