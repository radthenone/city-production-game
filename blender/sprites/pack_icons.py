"""Zapisuje duże obrazki do okien gry (`--icons`) jako osobne pliki WebP, pobierane dopiero, gdy są potrzebne.

python pack_icons.py <katalog z renderem> <game/public/assets/icons> [--add]

Z `--add` nie usuwa ikon, których nie ma w katalogu.
"""
import os
import sys

import numpy as np
from PIL import Image


def clean(img):
    """Sam cień pod przedmiotem: bez słabej poświaty z całej podłogi i bez ucięcia na brzegu obrazka."""
    a = np.asarray(img.convert("RGBA")).copy()
    h, w = a.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    edge = np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy))
    shade = (a[..., :3].max(axis=2) < 14) & (a[..., 3] < 250)
    k = np.clip((a[..., 3].astype(float) - 34) / (235 - 34), 0, 1) * np.clip(edge / 12, 0, 1)
    a[..., 3] = np.where(shade, k * 255, a[..., 3]).astype(np.uint8)
    return Image.fromarray(a)


src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
names = sorted(f[:-4] for f in os.listdir(src) if f.endswith(".png"))
for f in os.listdir(out) if "--add" not in sys.argv else []:
    if f[:-5] not in names:
        os.remove(f"{out}/{f}")
for n in names:
    clean(Image.open(f"{src}/{n}.png")).save(f"{out}/{n}.webp", quality=86, alpha_quality=88, method=6)
print("obrazki", len(names), "MB", round(sum(os.path.getsize(f"{out}/{f}") for f in os.listdir(out)) / 1e6, 2))
