"""Studio: światło, kamera izometryczna 2:1 i zapis duszków (budynek osobno, cień osobno)."""
import math
import os
import random

import bpy
import numpy as np

import models
import nature
from kit import Mesh, T, lin, mat

TILE_PX = 192  # szerokość pola mapy na ekranie przy pełnym zbliżeniu
S = TILE_PX / (T * math.sqrt(2))  # piksele na metr
R2, SE, CE = math.sqrt(0.5), math.sin(math.radians(30)), math.cos(math.radians(30))
RIGHT, UP, FWD = (R2, R2, 0), (-SE * R2, SE * R2, CE), (-CE * R2, CE * R2, -SE)
SHADOW = 0.25  # skala obrazka cienia
SUN = (-0.62, -1.0, 1.7)  # skąd świeci słońce


def project(x, y, z=0.0):
    """Metry sceny -> piksele (w prawo, w górę)."""
    return (x * RIGHT[0] + y * RIGHT[1]) * S, (x * UP[0] + y * UP[1] + z * UP[2]) * S


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 5
    sc.cycles.diffuse_bounces = 3
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.adaptive_threshold = 0.03
    sc.cycles.sample_clamp_indirect = 4
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA"
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Medium High Contrast"
    sc.view_settings.exposure = 0.35
    w = bpy.data.worlds.new("sky")
    sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs[0].default_value = lin("#a9c8ee")
    bg.inputs[1].default_value = 0.75
    sun = bpy.data.lights.new("sun", "SUN")
    sun.energy, sun.angle, sun.color = 4.6, math.radians(1.2), (1.0, 0.93, 0.82)
    so = bpy.data.objects.new("sun", sun)
    from mathutils import Vector
    so.rotation_euler = Vector(SUN).to_track_quat("Z", "Y").to_euler()
    sc.collection.objects.link(so)
    cam = bpy.data.cameras.new("cam")
    cam.type = "ORTHO"
    cam.clip_end = 2000
    co = bpy.data.objects.new("cam", cam)
    co.rotation_euler = (math.radians(60), 0, math.radians(45))
    sc.collection.objects.link(co)
    sc.camera = co
    ground = bpy.data.meshes.new("ground")
    ground.from_pydata([(-300, -300, -0.02), (300, -300, -0.02), (300, 300, -0.02), (-300, 300, -0.02)], [], [(0, 1, 2, 3)])
    ground.materials.append(mat("flat", "#7a7d62", 1.0))
    go = bpy.data.objects.new("ground", ground)
    sc.collection.objects.link(go)
    return sc


_tint = {}


def tinted(name, color):
    """Kopia modelu z polakierowaną karoserią (największa barwna powierzchnia)."""
    key = (name, color)
    if key in _tint:
        return _tint[key]
    me = models.load(name)
    if color:
        me = me.copy()
        a = me.color_attributes["Color"]
        n = len(a.data)
        c = np.empty(n * 4, np.float32)
        a.data.foreach_get("color", c)
        c = c.reshape(-1, 4)
        area = np.empty(len(me.polygons), np.float32)
        me.polygons.foreach_get("area", area)
        cnt = np.empty(len(me.polygons), np.int32)
        me.polygons.foreach_get("loop_total", cnt)
        if a.domain == "CORNER":
            w = np.repeat(area / cnt, cnt)
        else:
            w = np.ones(n, np.float32)
        lum = c[:, :3].max(1)
        q = np.round(c[:, :3] * 24).astype(int)
        ids = q[:, 0] * 10000 + q[:, 1] * 100 + q[:, 2]
        best, top = None, 0
        for i in np.unique(ids[lum > 0.09]):
            s = w[ids == i].sum()
            if s > top:
                best, top = i, s
        ref = c[ids == best][0, :3]
        near = np.abs(c[:, :3] / max(ref.max(), 1e-3) - ref / max(ref.max(), 1e-3)).max(1) < 0.3
        shade = c[near, :3].max(1, keepdims=True) / max(ref.max(), 1e-3)
        c[near, :3] = np.array(lin(color)[:3]) * shade
        a.data.foreach_set("color", c.ravel())
    _tint[key] = me
    return me


def livery(name, color, low, high=99.0):
    """Kopia modelu, w której wszystko między wysokościami low i high ma barwę firmy; odcień części zostaje."""
    key = (name, color, low, high)
    if key not in _tint:
        me = models.load(name).copy()
        a = me.color_attributes["Color"]
        c = np.empty(len(a.data) * 4, np.float32)
        a.data.foreach_get("color", c)
        c = c.reshape(-1, 4)
        co = np.empty(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get("co", co)
        z = co.reshape(-1, 3)[:, 2]
        hit = np.zeros(len(c), bool)
        for p in me.polygons:
            if low <= min(z[v] for v in p.vertices) and max(z[v] for v in p.vertices) <= high:
                hit[p.loop_start:p.loop_start + p.loop_total] = True
        hit &= c[:, 2] < c[:, 0] * 1.2  # szyby zostają
        lum = c[hit, :3].max(1, keepdims=True)
        shade = np.clip((lum / np.median(lum)) ** 0.4, 0.55, 1.1)
        c[hit, :3] = np.minimum(1, np.array(lin(color)[:3]) * shade)
        a.data.foreach_set("color", c.ravel())
        _tint[key] = me
    return _tint[key]


def spawn(g, coll):
    """Drzewa, auta i inne modele dołożone do działki."""
    out = []
    for name, x, y, z, rot, scale, tint in g.extra:
        if name.startswith("@"):
            me = nature.tree_mesh(name[1:], g.r.randrange(3))
        else:
            me = tinted(name, tint)
        ob = bpy.data.objects.new(name, me)
        ob.location, ob.rotation_euler, ob.scale = (x, y, z), (0, 0, math.radians(rot)), (scale,) * 3
        coll.objects.link(ob)
        out.append(ob)
    return out


def bounds(obs):
    from mathutils import Vector
    bpy.context.view_layer.update()
    lo, hi = [1e9, 1e9], [-1e9, -1e9]
    for ob in obs:
        for c in ob.bound_box:
            w = ob.matrix_world @ Vector(c)
            p = project(*w)
            for k in (0, 1):
                lo[k], hi[k] = min(lo[k], p[k]), max(hi[k], p[k])
    return lo, hi


def shoot(path, rect, samples, scale=1.0):
    """Renderuje prostokąt ekranu (x0, y0, x1, y1 w pikselach, y w górę)."""
    sc = bpy.context.scene
    x0, y0, x1, y1 = rect
    w, h = x1 - x0, y1 - y0
    sc.render.resolution_x, sc.render.resolution_y = int(w), int(h)
    sc.render.resolution_percentage = int(100 * scale)
    cam = sc.camera
    cam.data.ortho_scale = max(w, h) / S
    cx, cy = (x0 + x1) / 2 / S, (y0 + y1) / 2 / S
    cam.location = tuple(RIGHT[k] * cx + UP[k] * cy - FWD[k] * 800 for k in range(3))
    sc.cycles.samples = samples
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


def icon(path, obs, width, height, samples):
    """Duży obrazek do okien gry: obiekt z miękkim cieniem, wpisany w podany rozmiar."""
    lo, hi = bounds(obs)
    w, h = hi[0] - lo[0], hi[1] - lo[1]
    k = min(width / (w * 1.12), height / (h * 1.08))
    pad = (width / k - w) / 2, (height / k - h) / 2
    ground = bpy.data.objects["ground"]
    ground.is_shadow_catcher = ground.visible_camera = True
    ground.hide_render = False
    x0, y0, w, h = lo[0] - pad[0], lo[1] - pad[1], width / k, height / k
    os.makedirs(os.path.dirname(path), exist_ok=True)
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = width, height, 100
    cam = sc.camera
    cam.data.ortho_scale = max(w, h) / S
    cx, cy = (x0 + w / 2) / S, (y0 + h / 2) / S
    cam.location = tuple(RIGHT[j] * cx + UP[j] * cy - FWD[j] * 800 for j in range(3))
    sc.cycles.samples = samples
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


def sprite(out, name, obs, footprint, samples=72):
    """Dwa ujęcia: obiekt z kanałem alfa i sam cień na ziemi (w ćwiartce rozdzielczości)."""
    lo, hi = bounds(obs)
    ground = bpy.data.objects["ground"]
    q = 8
    rect = [math.floor(lo[0] / q) * q - q, math.floor(lo[1] / q) * q - q, math.ceil(hi[0] / q) * q + q, math.ceil(hi[1] / q) * q + q]
    ground.is_shadow_catcher, ground.visible_camera = False, False
    shoot(f"{out}/{name}.png", rect, samples)
    height = max((ob.matrix_world @ __import__("mathutils").Vector(c)).z for ob in obs for c in ob.bound_box)
    reach = height * 0.98 * S  # tak daleko sięga cień
    sh = [rect[0], rect[1], math.ceil((rect[2] + reach) / q) * q, max(rect[3] if height < 3 else 0, math.ceil((rect[1] + footprint * TILE_PX / 2 + reach * 0.24) / q) * q)]
    ground.is_shadow_catcher, ground.visible_camera = True, True
    for ob in obs:
        ob.visible_camera = False
    shoot(f"{out}/{name}.shadow.png", sh, 20, SHADOW)
    ground.is_shadow_catcher = False
    return rect, sh
