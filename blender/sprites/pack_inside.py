"""Składa wnętrza (inside.py) w osobne atlasy, które gra pobiera dopiero po wejściu do budynku.

python pack_inside.py <katalog z renderem> <game/public/assets>
"""
import json
import os
import sys

import numpy as np
from PIL import Image

from atlas import Atlas, crop, load

SRC, OUT = sys.argv[1], sys.argv[2]
SIZE, PAD = 2048, 3


def clean(img):
    """Sam cień pod przedmiotem: bez słabej poświaty z całej podłogi i bez ucięcia na brzegu obrazka."""
    h, w = img.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    edge = np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy))
    dark = (img[..., :3].max(axis=2) < 14) & (img[..., 3] < 250)
    a = np.clip((img[..., 3].astype(float) - 26) / (235 - 26), 0, 1) * np.clip(edge / 10, 0, 1)
    img[..., 3] = np.where(dark, a * 255, img[..., 3]).astype(np.uint8)
    return img


jobs, meta = [], {"cell": 96, "sprites": {}, "people": {}}
for f in sorted(os.listdir(SRC)):
    if not f.endswith(".json"):
        continue
    name = f[:-5]
    m = json.load(open(f"{SRC}/{f}"))
    img = load(f"{SRC}/{name}.png")
    if m.get("sheet"):
        (cw, ch), (fx, fy) = m["cell"], m["foot"]
        meta["people"][name] = {"walk": m["walk"], "work": m["work"], "cols": m["cols"], "frames": [None] * (m["cols"] * m["dirs"])}
        for i in range(m["cols"] * m["dirs"]):
            r, c = divmod(i, m["cols"])
            part, cx, cy = crop(clean(img[r * ch:(r + 1) * ch, c * cw:(c + 1) * cw].copy()), 12)
            jobs.append((part, "people", name, i, cx - fx, cy - fy))
    elif m.get("floor"):
        # romb 2 x 2 pola, o włos większy, żeby między kaflami nie było szpar
        h, w = img.shape[:2]
        yy, xx = np.mgrid[0:h, 0:w]
        img[np.abs((xx + 0.5) / w * 2 - 1) + np.abs((yy + 0.5) / h * 2 - 1) > 1.03] = 0
        jobs.append((img, "sprites", name, None, -w // 2, 0))
    else:
        part, cx, cy = crop(img if name.startswith("wall") else clean(img))
        jobs.append((part, "sprites", name, None, m["rect"][0] + cx, cy - m["rect"][3]))

atlas = Atlas(SIZE, PAD)
for img, group, name, i, x, y in sorted(jobs, key=lambda j: (-j[0].shape[0], -j[0].shape[1])):
    layer, u, v = atlas.add(img)
    box = [layer, u, v, img.shape[1], img.shape[0], x, y]
    if i is None:
        meta[group][name] = box
    else:
        meta[group][name]["frames"][i] = box
for f in os.listdir(OUT):
    if f.startswith("inside"):
        os.remove(f"{OUT}/{f}")
meta["heights"] = []
for i, a in enumerate(atlas.layers):
    used = min(SIZE, (int(np.where(a[..., 3].any(axis=1))[0].max()) + 16) // 16 * 16)
    meta["heights"].append(used)
    Image.fromarray(a[:used]).save(f"{OUT}/inside{i}.webp", quality=84, alpha_quality=90, method=6)
json.dump(meta, open(f"{OUT}/inside.json", "w"), separators=(",", ":"))
print("warstwy", meta["heights"], "obrazki", len(jobs), "MB", round(sum(os.path.getsize(f"{OUT}/{f}") for f in os.listdir(OUT) if f.startswith("inside")) / 1e6, 1))
