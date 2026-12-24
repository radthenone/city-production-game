"""Narzędzia wspólne: budowanie siatek z kolorami wierzchołków i wczytywanie modeli GLB."""
import math
import os
import re

import bmesh
import bpy
from mathutils import Matrix, Vector

MODELS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "models")


def srgb(hexcode):
    """'#rrggbb' -> kolor liniowy RGBA."""
    out = []
    for k in (1, 3, 5):
        c = int(hexcode[k:k + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


# --- materiały -------------------------------------------------------------
def material(name, roughness=0.85, metallic=0.0, color=None, emission=None, strength=0.0):
    """Wspólny materiał; bez `color` bierze barwę z atrybutu wierzchołków "Color"."""
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if color:
        bsdf.inputs["Base Color"].default_value = color
    else:
        n = m.node_tree.nodes.new("ShaderNodeVertexColor")
        n.layer_name = "Color"
        m.node_tree.links.new(n.outputs["Color"], bsdf.inputs["Base Color"])
    if emission:
        bsdf.inputs["Emission Color"].default_value = emission
        bsdf.inputs["Emission Strength"].default_value = strength
    return m


def vc():
    return material("paint")


def _canonical(src):
    """Każdy plik GLB ma własne materiały - sprowadzamy je do kilku wspólnych."""
    if src is None:
        return vc()
    if "unlit" in src.name or "fire" in src.name:
        return material("fire", color=srgb("#ff9a2e"), emission=srgb("#ff8a1e"), strength=3.0)
    bsdf = src.node_tree.nodes.get("Principled BSDF") if src.node_tree else None
    metal = bsdf.inputs["Metallic"].default_value if bsdf else 0.0
    return material("paint_metal", 0.45, 0.55) if metal > 0.4 else vc()


# --- siatki proceduralne ----------------------------------------------------
class MeshBuilder:
    """Zbiera ściany z kolorem; każda ściana ma własne wierzchołki (płaskie cieniowanie)."""

    def __init__(self):
        self.verts, self.faces, self.colors = [], [], []

    def face(self, pts, color):
        n = len(self.verts)
        self.verts += [tuple(p) for p in pts]
        self.faces.append(tuple(range(n, n + len(pts))))
        self.colors.append(srgb(color) if isinstance(color, str) else color)

    def rect(self, x0, y0, x1, y1, z, color):
        self.face([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], color)

    def box(self, x0, y0, z0, x1, y1, z1, color, top=None, bottom=False):
        self.rect(x0, y0, x1, y1, z1, top or color)
        self.face([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], color)
        self.face([(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)], color)
        self.face([(x1, y1, z0), (x0, y1, z0), (x0, y1, z1), (x1, y1, z1)], color)
        self.face([(x0, y1, z0), (x0, y0, z0), (x0, y0, z1), (x0, y1, z1)], color)
        if bottom:
            self.face([(x0, y1, z0), (x1, y1, z0), (x1, y0, z0), (x0, y0, z0)], color)

    def tube(self, p0, p1, r0, r1, color, n=12, caps=True):
        """Walec lub stożek ścięty między dwoma punktami."""
        p0, p1 = Vector(p0), Vector(p1)
        axis = (p1 - p0).normalized()
        u = axis.orthogonal().normalized()
        v = axis.cross(u)
        ring = [u * math.cos(2 * math.pi * k / n) + v * math.sin(2 * math.pi * k / n) for k in range(n)]
        for k in range(n):
            a, b = ring[k], ring[(k + 1) % n]
            self.face([p0 + a * r0, p0 + b * r0, p1 + b * r1, p1 + a * r1], color)
        if caps:
            self.face([p1 + a * r1 for a in ring], color)
            self.face([p0 + a * r0 for a in reversed(ring)], color)

    def beam(self, p0, p1, w, h, color):
        """Belka o przekroju w x h między dwoma punktami (pochyła rampa, taśmociąg)."""
        p0, p1 = Vector(p0), Vector(p1)
        d = (p1 - p0).normalized()
        s = d.cross(Vector((0, 0, 1))).normalized() * (w / 2)
        t = s.cross(d).normalized() * (h / 2)
        a = [p0 - s - t, p0 + s - t, p0 + s + t, p0 - s + t]
        b = [p1 - s - t, p1 + s - t, p1 + s + t, p1 - s + t]
        for k in range(4):
            m = (k + 1) % 4
            self.face([a[k], b[k], b[m], a[m]], color)
        self.face(a, color)
        self.face(list(reversed(b)), color)

    def mesh(self, name, mat=None):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.verts, [], self.faces)
        attr = me.color_attributes.new("Color", "BYTE_COLOR", "CORNER")
        flat = []
        for f, c in zip(self.faces, self.colors):
            flat += list(c) * len(f)
        attr.data.foreach_set("color", flat)
        me.materials.append(mat or vc())
        me.validate()
        return me


def add_object(name, data, coll, loc=(0, 0, 0), rot=0.0, scale=1.0, parent=None):
    ob = bpy.data.objects.new(name, data)
    coll.objects.link(ob)
    ob.parent = parent
    ob.location = loc
    ob.rotation_euler = (0, 0, math.radians(rot))
    ob.scale = (scale,) * 3
    return ob


# --- wczytywanie modeli -----------------------------------------------------
_cache = {}


def model_path(name):
    for f in os.listdir(MODELS):
        if re.fullmatch(re.escape(name) + r"(-[0-9a-f]{6})?\.glb", f):
            return os.path.join(MODELS, f)
    raise FileNotFoundError(name)


def load(name, moving=None):
    """Wczytuje model i scala go do jednej siatki; części pasujące do `moving` zostają osobno.

    Zwraca (siatka korpusu, {nazwa części: (siatka, punkt obrotu)}, (min, max) w metrach).
    """
    key = (name, moving)
    if key in _cache:
        return _cache[key]
    before = set(bpy.data.objects)
    mats_before = set(bpy.data.materials)
    bpy.ops.import_scene.gltf(filepath=model_path(name))
    new = [o for o in bpy.data.objects if o not in before]
    bpy.context.view_layer.update()

    def group_of(ob):
        found = None
        while ob:
            if moving and re.fullmatch(moving, re.sub(r"\.\d+$", "", ob.name)):
                found = ob
            ob = ob.parent
        return found

    groups, lo, hi = {}, Vector((1e9,) * 3), Vector((-1e9,) * 3)
    for ob in new:
        if ob.type != "MESH":
            continue
        for c in ob.bound_box:
            w = ob.matrix_world @ Vector(c)
            lo = Vector(map(min, lo, w))
            hi = Vector(map(max, hi, w))
        groups.setdefault(group_of(ob), []).append(ob)

    def merge(label, obs, pivot):
        bm = bmesh.new()
        slots = []
        for ob in obs:
            me = ob.data
            remap = []
            for m in me.materials or [None]:
                c = _canonical(m)
                if c not in slots:
                    slots.append(c)
                remap.append(slots.index(c))
            start_v, start_f = len(bm.verts), len(bm.faces)
            bm.from_mesh(me)
            bm.verts.ensure_lookup_table()
            bm.faces.ensure_lookup_table()
            mat = Matrix.Translation(-pivot) @ ob.matrix_world
            for v in bm.verts[start_v:]:
                v.co = mat @ v.co
            for f in bm.faces[start_f:]:
                f.material_index = remap[min(f.material_index, len(remap) - 1)]
        out = bpy.data.meshes.new(label)
        bm.to_mesh(out)
        bm.free()
        for extra in [a.name for a in out.color_attributes if a.name != "Color"]:
            out.color_attributes.remove(out.color_attributes[extra])
        # eksport GLB bierze tylko aktywny atrybut koloru
        out.color_attributes.active_color_index = out.color_attributes.render_color_index = 0
        for s in slots:
            out.materials.append(s)
        return out

    body, parts = None, {}
    for g, obs in groups.items():
        if g is None:
            body = merge(name, obs, Vector())
        else:
            pivot = g.matrix_world.translation.copy()
            part = re.sub(r"\.\d+$", "", g.name)
            parts[part] = (merge(f"{name}:{part}", obs, pivot), pivot)
    for ob in new:
        bpy.data.objects.remove(ob, do_unlink=True)
    for m in set(bpy.data.materials) - mats_before:
        if m.name.split(".")[0] not in ("paint", "paint_metal", "fire"):
            bpy.data.materials.remove(m)
    _cache[key] = (body, parts, (lo, hi))
    return _cache[key]


def place(name, coll, x, y, rot=0.0, scale=1.0, z=0.0, label=None):
    """Stawia nieruchomy model na mapie (siatka współdzielona między kopiami)."""
    body, _, _ = load(name)
    return add_object(label or name, body, coll, (x, y, z), rot, scale)


def simplified(name, ratio):
    """Uproszczona kopia modelu stawianego setkami sztuk (np. zboże)."""
    key = f"{name}:lod"
    if key not in bpy.data.meshes:
        ob = bpy.data.objects.new(key, load(name)[0].copy())
        bpy.context.scene.collection.objects.link(ob)
        ob.modifiers.new("d", "DECIMATE").ratio = ratio
        deps = bpy.context.evaluated_depsgraph_get()
        mesh = bpy.data.meshes.new_from_object(ob.evaluated_get(deps))
        mesh.name = key
        mesh.color_attributes.active_color_index = mesh.color_attributes.render_color_index = 0
        bpy.data.objects.remove(ob, do_unlink=True)
    return bpy.data.meshes[key]


def footprint(name, x, y, rot, scale=1.0):
    lo, hi = load(name)[2]
    c, s = round(math.cos(math.radians(rot))), round(math.sin(math.radians(rot)))
    xs, ys = [], []
    for px in (lo.x, hi.x):
        for py in (lo.y, hi.y):
            xs.append(x + (px * c - py * s) * scale)
            ys.append(y + (px * s + py * c) * scale)
    return (min(xs), min(ys), max(xs), max(ys))


def place_moving(name, coll, x, y, moving, spec, rot=0.0, scale=1.0, z=0.0, label=None):
    """Stawia model z ruchomymi częściami.

    spec: {część: (oś 'x'|'y'|'z', obroty na sekundę)} - zapisywane jako właściwości obiektu,
    z których korzysta i animacja w Blenderze, i gra.
    """
    body, parts, _ = load(name, moving)
    root = add_object(label or name, None, coll, (x, y, z), rot, scale)
    if body:
        add_object(root.name + ":body", body, coll, parent=root)
    for part, (mesh, pivot) in parts.items():
        ob = add_object(f"{root.name}:{part}", mesh, coll, pivot, parent=root)
        if part in spec:
            ob["spinAxis"], ob["spinRps"] = spec[part]
    return root
