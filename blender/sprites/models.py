"""Wczytywanie gotowych modeli GLB z assets/models jako jednej siatki z kolorami wierzchołków."""
import os
import re

import bpy
import bmesh

MODELS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "assets", "models")


def material(name, roughness, metallic):
    """Wspólny materiał: barwę bierze z atrybutu wierzchołków "Color"."""
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    n = m.node_tree.nodes.new("ShaderNodeVertexColor")
    n.layer_name = "Color"
    m.node_tree.links.new(n.outputs["Color"], bsdf.inputs["Base Color"])
    return m


def canonical(src):
    """Każdy plik GLB ma własne materiały - sprowadzamy je do dwóch wspólnych."""
    bsdf = src.node_tree.nodes.get("Principled BSDF") if src and src.node_tree else None
    metal = bsdf.inputs["Metallic"].default_value if bsdf else 0.0
    return material("paint_metal", 0.45, 0.55) if metal > 0.4 else material("paint", 0.85, 0.0)


def model_path(name):
    for f in os.listdir(MODELS):
        if re.fullmatch(re.escape(name) + r"(-[0-9a-f]{6})?\.glb", f):
            return os.path.join(MODELS, f)
    raise FileNotFoundError(name)


_cache = {}


def load(name):
    if name in _cache:
        return _cache[name]
    objects, materials = set(bpy.data.objects), set(bpy.data.materials)
    bpy.ops.import_scene.gltf(filepath=model_path(name))
    new = [o for o in bpy.data.objects if o not in objects]
    bpy.context.view_layer.update()
    bm = bmesh.new()
    slots = []
    for ob in new:
        if ob.type != "MESH":
            continue
        remap = []
        for m in ob.data.materials or [None]:
            c = canonical(m)
            if c not in slots:
                slots.append(c)
            remap.append(slots.index(c))
        start_v, start_f = len(bm.verts), len(bm.faces)
        bm.from_mesh(ob.data)
        bm.verts.ensure_lookup_table()
        bm.faces.ensure_lookup_table()
        for v in bm.verts[start_v:]:
            v.co = ob.matrix_world @ v.co
        for f in bm.faces[start_f:]:
            f.material_index = remap[min(f.material_index, len(remap) - 1)]
    out = bpy.data.meshes.new(name)
    bm.to_mesh(out)
    bm.free()
    for extra in [a.name for a in out.color_attributes if a.name != "Color"]:
        out.color_attributes.remove(out.color_attributes[extra])
    out.color_attributes.active_color_index = out.color_attributes.render_color_index = 0
    for s in slots:
        out.materials.append(s)
    for ob in new:
        bpy.data.objects.remove(ob, do_unlink=True)
    for m in set(bpy.data.materials) - materials:
        if m.name not in ("paint", "paint_metal"):
            bpy.data.materials.remove(m)
    _cache[name] = out
    return out
