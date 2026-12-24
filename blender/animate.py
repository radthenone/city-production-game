"""Ożywia świat w Blenderze: pojazdy na trasach, pociąg, wiatraki, dym i kamera z trzema ujęciami.

Czyta build/miasto.blend i zapisuje build/miasto_animacja.blend.
"""
import math
import os
import sys

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import build_world as W  # noqa: E402
import layout as L  # noqa: E402
import meshkit as K  # noqa: E402

FPS = 24
SHOT = 72  # klatek na ujęcie
END = SHOT * 3
LANE = 1.5


def key(ob, frame, loc=None, rot=None, scale=None):
    if loc is not None:
        ob.location = loc
        ob.keyframe_insert("location", frame=frame)
    if rot is not None:
        ob.rotation_euler = rot
        ob.keyframe_insert("rotation_euler", frame=frame)
    if scale is not None:
        ob.scale = (scale,) * 3
        ob.keyframe_insert("scale", frame=frame)


def clone(label, coll):
    """Kopia wzorca pojazdu (siatki współdzielone)."""
    src = bpy.data.objects[label]
    root = src.copy()
    coll.objects.link(root)
    parts = []
    for c in src.children:
        o = c.copy()
        o.parent = root
        coll.objects.link(o)
        parts.append(o)
    return root, parts, src["length"]


def lane_points(cells):
    """Prawy pas przez kolejne pola siatki, z zaokrąglonymi zakrętami."""
    pts = []
    T = L.TILE
    for k, (i, j) in enumerate(cells):
        din = (i - cells[k - 1][0], j - cells[k - 1][1]) if k else None
        dout = (cells[k + 1][0] - i, cells[k + 1][1] - j) if k + 1 < len(cells) else None
        din, dout = din or dout, dout or din
        cx, cy = i * T, j * T
        a = (cx - din[0] * T / 2 + din[1] * LANE, cy - din[1] * T / 2 - din[0] * LANE)
        b = (cx + dout[0] * T / 2 + dout[1] * LANE, cy + dout[1] * T / 2 - dout[0] * LANE)
        if din == dout:
            pts += [a, b]
        else:
            m = (cx + (din[1] + dout[1]) * LANE, cy - (din[0] + dout[0]) * LANE)
            pts += [tuple((1 - t) ** 2 * a[n] + 2 * t * (1 - t) * m[n] + t * t * b[n] for n in (0, 1)) for t in (0, .2, .4, .6, .8, 1)]
    out = pts[:1]
    for p in pts[1:]:
        if math.dist(p, out[-1]) > 1e-4:
            out.append(p)
    return out


def along(pts, s):
    for a, b in zip(pts, pts[1:]):
        d = math.dist(a, b)
        if s <= d:
            t = s / d
            return a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, math.atan2(b[1] - a[1], b[0] - a[0])
        s -= d
    a, b = pts[-2:]
    return b[0], b[1], math.atan2(b[1] - a[1], b[0] - a[0])


def drive(label, coll, pose, speed, z=0.0):
    """Klatki kluczowe jazdy; pose(droga) -> (x, y, kierunek)."""
    root, parts, _ = clone(label, coll)
    last = None
    for f in range(1, END + 2, 2):
        s = speed * f / FPS
        x, y, h = pose(s)
        r = h + math.pi / 2
        if last is not None:
            r = last + math.atan2(math.sin(r - last), math.cos(r - last))
        last = r
        key(root, f, (x, y, z), (0, 0, r))
    for p in parts:
        if "radius" in p:
            for f in (1, END + 1):
                key(p, f, rot=(speed * f / FPS / p["radius"], 0, 0))
        if "crank" in p:
            base = p.location.copy()
            radius = next(q["radius"] for q in parts if "radius" in q)
            for f in range(1, END + 2):
                a = speed * f / FPS / radius
                key(p, f, base + Vector((0, p["crank"] * math.sin(a), p["crank"] * (1 - math.cos(a)))))
    return root


def line(i0, j0, i1, j1):
    return L._line(i0, j0, i1, j1)


# model, pola trasy, prędkość m/s, przesunięcie startu w metrach
ROUTES = [
    ("truck_small", line(-13, 0, 12, 0), 9, 20), ("truck_big", line(-13, 0, 12, 0), 9, 62), ("truck_small", line(-13, 0, 12, 0), 9, 118),
    ("truck_big", line(12, 0, -13, 0), 9, 40), ("truck_small", line(12, 0, -13, 0), 9, 96), ("car_suv", line(12, 0, -13, 0), 10, 6),
    ("truck_small", line(-13, -4, -13, 6), 7, 4), ("truck_big", line(-9, -7, -9, 0) + line(-8, 0, 7, 0), 8, 6),
    ("car_bus", line(7, 8, 7, -8), 7, 20), ("car_taxi", line(7, -8, 7, 8), 8, 32), ("car_hatch", line(2, 8, 2, 1), 5, 6),
    ("car_van", line(12, -8, 12, 8), 8, 40), ("car_garbage", line(2, -4, 12, -4), 6, 10), ("car_taxi", line(12, 4, 2, 4), 8, 12),
    ("car_hatch", line(12, -8, 2, -8), 8, 8), ("car_suv", line(2, -8, 12, -8), 8, 14), ("car_van", line(12, -4, 2, -4), 8, 14),
    ("car_bus", line(2, 8, 12, 8), 7, 20),
]


def traffic(coll):
    for label, cells, speed, start in ROUTES:
        pts = lane_points(cells)
        drive(label, coll, lambda s, p=pts, o=start: along(p, s + o), speed)


def train(coll, start, wagons, speed=15):
    back = 0.0
    for n, label in enumerate(["loco_steam", *wagons]):
        ln = bpy.data.objects[label]["length"]
        back += ln / 2 if n else 0
        drive(label, coll, lambda s, b=back: L.rail_point(start + s - b), speed)
        back += ln / 2 + 0.25
    return start


def smoke(coll, mat):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1)
    ball = bpy.context.object
    data = ball.data
    bpy.data.objects.remove(ball)
    data.shade_smooth()
    data.materials.append(mat)
    life, count = 96, 8
    for n, e in enumerate(W.emitters):
        for k in range(count):
            ob = K.add_object(f"dym:{n}:{k}", data, coll)
            off = k * life // count + n * 5
            f = 1 - off % life
            while f < END:
                for t in (0, 0.15, 0.55, 1.0):
                    size = e["size"] * (0.01 if t in (0, 1.0) else 0.7 + 1.5 * t)
                    key(ob, f + int(t * (life - 1)), (e["x"] + 6 * t * t + 1.5 * t, e["y"] + 0.8 * math.sin(k * 2.1) * t, e["z"] + 11 * t), scale=size)
                f += life
    return data


def steam(coll, data, start, speed):
    """Para za kominem jadącego parowozu."""
    for k in range(END // 2):
        f = 1 + k * 2
        x, y, h = L.rail_point(start + speed * f / FPS + 3.1)
        ob = K.add_object(f"para:{k}", data, coll)
        side = 0.35 * math.sin(k * 2.4)
        for t, size in ((0, 0.25), (0.3, 0.8), (0.7, 1.15), (1.0, 0.01)):
            key(ob, f + int(38 * t), (x + 1.8 * t, y + side * (1 + t), 4.6 + 4.6 * t ** 0.7), scale=size)
        key(ob, f - 1, scale=0.0)


def camera():
    sc = bpy.context.scene
    data = bpy.data.cameras.new("film")
    cam = bpy.data.objects.new("film", data)
    sc.collection.objects.link(cam)
    sc.camera = cam
    data.clip_end = 1600
    data.lens = 34

    def look(f, pos, target):
        q = (Vector(target) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
        if cam.animation_data and abs(q.z - cam.rotation_euler.z) > math.pi:
            q.z += math.copysign(2 * math.pi, cam.rotation_euler.z - q.z)
        key(cam, f, pos, q)

    for f in range(1, SHOT + 1, 3):  # 1: przelot nad całym światem
        t = (f - 1) / (SHOT - 1)
        a = math.radians(-112 + 26 * t)
        look(f, (-10 + 250 * math.cos(a), 250 * math.sin(a), 150 - 38 * t), (-14 + 10 * t, -4, 4))
    look(SHOT, (-10 + 250 * math.cos(math.radians(-86)), 250 * math.sin(math.radians(-86)), 112), (-4, -4, 4))
    for f in range(SHOT + 1, 2 * SHOT + 1):  # 2: obok pociągu, na tle huty
        s = TRAIN_START + TRAIN_SPEED * f / FPS
        x, y, _ = L.rail_point(s - 9)
        t = (f - SHOT) / SHOT
        look(f, (x + 17 - 8 * t, y - 25, 10.5 - 1.5 * t), (x + 1, y + 3, 4.6))
    for f in range(2 * SHOT + 1, 3 * SHOT + 1, 3):  # 3: nad mostem do miasta
        t = (f - 2 * SHOT - 1) / (SHOT - 1)
        look(f, (-52 + 24 * t, -15 - 4 * t, 21 - 4 * t), (4 + 16 * t, 3, 8 + 3 * t))
    look(3 * SHOT, (-28, -19, 17), (20, 3, 11))


TRAIN_SPEED = 15
TRAIN_START = 0.0


def main():
    global TRAIN_START
    bpy.ops.wm.open_mainfile(filepath=os.path.join(ROOT, "build", "miasto.blend"))
    bpy.context.preferences.edit.keyframe_new_interpolation_type = "LINEAR"
    sc = bpy.context.scene
    sc.render.fps = FPS
    sc.frame_start, sc.frame_end = 1, END
    coll = W.collection("animacja")
    # w środku drugiego ujęcia pociąg mija hutę
    TRAIN_START = L.rail_dist_of(-84, L.RAIL["y0"]) - TRAIN_SPEED * 1.5 * SHOT / FPS

    traffic(coll)
    train(coll, TRAIN_START, ["wagon_hopper", "wagon_hopper", "wagon_hopper", "wagon_open", "wagon_van"], TRAIN_SPEED)
    mat = K.material("dym", roughness=1.0, color=K.srgb("#ece9e3"))
    mat.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.6
    import json
    with open(os.path.join(ROOT, "game", "public", "assets", "layout.json"), encoding="utf-8") as fh:
        W.emitters[:] = json.load(fh)["emitters"]
    data = smoke(coll, mat)
    steam(coll, data, TRAIN_START, TRAIN_SPEED)
    for ob in bpy.data.collections["ruchome"].objects:
        if "spinRps" in ob:
            axis = "xyz".index(ob["spinAxis"])
            for f in (1, END + 1):
                rot = [0, 0, 0]
                rot[axis] = 2 * math.pi * ob["spinRps"] * f / FPS
                key(ob, f, rot=rot)
    camera()
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "build", "miasto_animacja.blend"), compress=True)


if __name__ == "__main__":
    main()
