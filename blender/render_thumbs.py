"""Miniatury zakładów i pojazdów do interfejsu gry (z build/miasto.blend)."""
import math
import os
import sys

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import layout as L  # noqa: E402

OUT = os.path.join(ROOT, "game", "public", "assets", "thumbs")
VEHICLES = {"truck_small": ["truck_small"], "truck_big": ["truck_big"],
            "train_steam": ["loco_steam"], "train_diesel": ["loco_diesel"]}
# środek kadru, odległość, kąt poziomy (stopnie), kąt w dół
SITE_VIEWS = {
    "coal": ((-129, 36, 3), 50, -50, 28), "iron": ((-129, -34, 3), 48, -50, 28), "farm": ((-77, 52, 3), 54, -98, 30),
    "mill": ((-43, 22, 5), 50, -50, 20), "steel": ((-73, -80, 6), 72, -62, 24), "tools": ((-49, -27, 5), 56, 62, 26),
    "shop": ((28, 9, 9), 64, -80, 38), "export": ((115, 8, 2), 54, -112, 30), "depot": ((-79, 21, 2), 42, -65, 24),
}


def aim(cam, target, dist, yaw, pitch):
    a, b = math.radians(yaw), math.radians(pitch)
    d = Vector((math.cos(a) * math.cos(b), math.sin(a) * math.cos(b), math.sin(b)))
    cam.location = Vector(target) + d * dist
    cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()


def main():
    os.makedirs(OUT, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=os.path.join(ROOT, "build", "miasto.blend"))
    sc = bpy.context.scene
    cam = bpy.data.objects.new("miniatury", bpy.data.cameras.new("miniatury"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.data.lens = 42
    cam.data.clip_end = 1500
    sc.render.engine = "CYCLES"
    sc.cycles.samples = 16
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 3
    sc.render.resolution_x, sc.render.resolution_y = 560, 280
    sc.render.image_settings.file_format = "WEBP"
    sc.render.image_settings.quality = 82
    for k in range(len(L.GROWTH)):
        bpy.data.objects[f"grow:{k}"].hide_render = True
    only = set(sys.argv[1:])
    for site, view in SITE_VIEWS.items():
        if only and site not in only:
            continue
        aim(cam, *view)
        sc.render.filepath = os.path.join(OUT, f"{site}.webp")
        bpy.ops.render.render(write_still=True)

    # pojazdy osobno, na przezroczystym tle
    for name in ("statyczne", "ruchome"):
        bpy.data.collections[name].hide_render = True
    bpy.data.collections["pojazdy"].hide_render = False
    sc.render.film_transparent = True
    sc.render.resolution_x, sc.render.resolution_y = 360, 180
    roots = {o.name: o for o in bpy.data.collections["pojazdy"].objects if o.parent is None}
    for label, names in VEHICLES.items():
        if only and label not in only:
            continue
        for n, r in roots.items():
            for c in r.children_recursive:
                c.hide_render = n not in names
        ln = roots[names[0]]["length"]
        aim(cam, (0, 0, 1.7), ln * 1.75 + 4, -28, 16)
        sc.render.filepath = os.path.join(OUT, f"{label}.webp")
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
