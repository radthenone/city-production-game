"""Renderuje film z build/miasto_animacja.blend (Cycles na procesorze).

Użycie: python blender/render_film.py KATALOG [klatka klatka ...]
Bez listy klatek renderuje całość; gotowe pliki pomija, więc przerwany render można wznowić.
"""
import os
import sys
import time

import bpy

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def main():
    out = os.path.abspath(sys.argv[1])
    os.makedirs(out, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=os.path.join(ROOT, "build", "miasto_animacja.blend"))
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = 10
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 3
    sc.cycles.transparent_max_bounces = 6
    sc.render.use_persistent_data = True
    sc.render.resolution_x, sc.render.resolution_y = 1280, 720
    sc.render.image_settings.file_format = "PNG"
    frames = [int(a) for a in sys.argv[2:]] or range(sc.frame_start, sc.frame_end + 1)
    for f in frames:
        path = os.path.join(out, f"{f:04d}.png")
        if os.path.exists(path):
            continue
        t = time.time()
        sc.frame_set(f)
        sc.render.filepath = path
        bpy.ops.render.render(write_still=True)
        print(f"klatka {f}: {time.time() - t:.1f} s", flush=True)


if __name__ == "__main__":
    main()
