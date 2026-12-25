"""Renderuje wszystkie duszki budynków do katalogu roboczego; pomija gotowe, więc można wznawiać.

python render_all.py <katalog> [--only nazwa,nazwa] [--shard 0/2] [--samples 72] [--force]
"""
import argparse
import json
import math
import os
import time

import bpy
import studio
from kit import T, Mesh

ap = argparse.ArgumentParser()
ap.add_argument("out")
ap.add_argument("--only", default="")
ap.add_argument("--shard", default="0/1")
ap.add_argument("--samples", type=int, default=72)
ap.add_argument("--force", action="store_true")
ap.add_argument("--icons", action="store_true", help="zamiast obrazków na mapę duże obrazki zakładów do okien gry")
args = ap.parse_args()

import city  # noqa: E402
import firms  # noqa: E402
import leisure  # noqa: E402,F401  (dopisuje się do firms.ITEMS)
import sights  # noqa: E402,F401
import stores  # noqa: E402,F401
import town  # noqa: E402
import trades  # noqa: E402,F401
import works  # noqa: E402

ITEMS = {**city.ITEMS, **works.ITEMS, **firms.ITEMS, **town.ITEMS}

os.makedirs(args.out, exist_ok=True)
sc = studio.reset()
i, n = map(int, args.shard.split("/"))
# budynki, które gra pokazuje w oknach; reszta miasta nie potrzebuje dużych obrazków
WINDOWS = "farm dairy mill packer sawmill furniture coal iron steel tools oil chem electro carplant kiosk supermarket store mall galeria carshop bookshop toyshop restaurant hotel papermill printer sportshop sportworks snackworks buildhall buildstore ranch abattoir meatworks textile garment butcher fashion hq port airport station billboard metro stop rise33 rise22"
if args.icons and not args.only:
    args.only = ",".join(WINDOWS.split())
names = [k for k in ITEMS if not args.only or any(k.startswith(p) for p in args.only.split(","))]
jobs = [(name, turn) for name in names for turn in range(1 if args.icons else ITEMS[name][5])]
for name, turn in jobs[i::n]:
    w, d, zone, fn, k, _ = ITEMS[name]
    label = f"{name}_{turn}"
    meta = f"{args.out}/{label}.json"
    if os.path.exists(f"{args.out}/{name}.png" if args.icons else meta) and not args.force:
        continue
    t = time.time()
    g = Mesh(f"{name}")
    g.turn = turn
    fn(g, k)
    obs = [g.build(label, sc.collection)] + studio.spawn(g, sc.collection)
    from mathutils import Matrix
    # układ gry: x w prawo-dół ekranu, y w lewo-dół; narożnik (0, 0) pola to tylny róg działki
    m = Matrix.Translation((0, -d * T, 0))
    if turn:
        m = Matrix.Translation((0, -w * T, 0)) @ Matrix.Translation((d * T, 0, 0)) @ Matrix.Rotation(math.pi / 2, 4, "Z")
    bpy.context.view_layer.update()
    for o in obs:
        o.matrix_world = m @ o.matrix_world
    fw, fd = (d, w) if turn else (w, d)
    if args.icons:
        bpy.context.view_layer.update()
        studio.icon(f"{args.out}/{name}.png", obs, 800, 400, args.samples)
        rect = [0, 0, 800, 400]
    else:
        rect, sh = studio.sprite(args.out, label, obs, fw + fd, args.samples)
        json.dump({"w": fw, "d": fd, "zone": zone, "rect": rect, "shadow": sh}, open(meta, "w"))
    for o in obs:
        bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.meshes.remove(bpy.data.meshes[label])
    print(f"@ {label} {time.time() - t:.1f}s {rect[2] - rect[0]}x{rect[3] - rect[1]}", flush=True)
