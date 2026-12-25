"""Składa obrazki z renderu w atlasy dla gry i tworzy powtarzalne tekstury podłoża.

python pack.py <katalog z renderem> <game/public/assets> [--add]

Z `--add` katalog ma tylko nowe budynki i pojazdy (`actors/`): dochodzą jako kolejne warstwy, a reszta atlasu zostaje bez zmian.
"""
import json
import os
import sys

import numpy as np
from PIL import Image

from atlas import Atlas, crop, load

SRC, OUT, ADD = sys.argv[1], sys.argv[2], "--add" in sys.argv
SIZE, PAD = 2048, 3
os.makedirs(OUT, exist_ok=True)


jobs, meta = [], {"tile": 192, "sprites": {}, "sheets": {}, "shadows": {}}
shadows = []
for f in sorted(os.listdir(SRC)):
    if not f.endswith(".json"):
        continue
    name = f[:-5]
    m = json.load(open(f"{SRC}/{f}"))
    img, cx, cy = crop(load(f"{SRC}/{name}.png"))
    x0, _, _, y1 = m["rect"]
    # położenie względem tylnego narożnika działki, oś y w dół
    jobs.append((img, ("sprites", name, {"x": x0 + cx, "y": -y1 + cy, "w": m["w"], "d": m["d"]})))
    if m["zone"] == "ground" or name.startswith(("wheat", "corn", "cabbage", "plowed", "hay")):
        continue
    sh = load(f"{SRC}/{name}.shadow.png")
    # cień: samo zaciemnienie, bez słabej poświaty z odszumiania
    a = np.clip((sh[..., 3].astype(float) - 22) / (200 - 22), 0, 1)
    sh[..., 3] = (a * 255).astype(np.uint8)
    s, cx, cy = crop(sh, 4)
    q = (m["shadow"][2] - m["shadow"][0]) / sh.shape[1]
    shadows.append((s[..., 3:], (name, {"x": m["shadow"][0] + cx * q, "y": -m["shadow"][3] + cy * q, "q": q})))

AC = f"{SRC}/actors"
for f in sorted(os.listdir(AC)) if os.path.isdir(AC) else []:
    if not f.endswith(".json"):
        continue
    name = f[:-5]
    m = json.load(open(f"{AC}/{f}"))
    sheet = load(f"{AC}/{name}.png")
    (cw, ch), (fx, fy) = m["cell"], m["foot"]
    n = m["dirs"] * m.get("phases", 1) * m.get("looks", 1)
    meta["sheets"][name] = {"frames": [None] * n, **{k: m[k] for k in ("dirs", "length", "phases", "looks") if k in m}}
    for i in range(n):
        r, c = divmod(i, m["cols"])
        cell = sheet[r * ch:(r + 1) * ch, c * cw:(c + 1) * cw].copy()
        img, cx, cy = crop(cell, 26)
        jobs.append((img, ("sheets", name, {"i": i, "x": round(cx - fx, 1), "y": round(cy - fy, 1)})))

if ADD:
    old = json.load(open(f"{OUT}/atlas.json"))
    atlas, sh = Atlas(SIZE, PAD), Atlas(SIZE, 2)
    for img, (group, name, info) in sorted(jobs, key=lambda j: (-j[0].shape[0], -j[0].shape[1])):
        layer, u, v = atlas.add(img)
        box = [old["layers"] + layer, u, v, img.shape[1], img.shape[0]]
        if group == "sheets":
            meta[group][name]["frames"][info["i"]] = box + [info["x"], info["y"]]
        else:
            old[group][name] = {"box": box, **info}
    old["sheets"].update(meta["sheets"])
    for img, (name, info) in sorted(shadows, key=lambda j: -j[0].shape[0]):
        layer, u, v = sh.add(img)
        old["shadows"][name] = [old["shadowLayers"] + layer, u, v, img.shape[1], img.shape[0], round(info["x"], 1), round(info["y"], 1), info["q"]]
    for i, a in enumerate(atlas.layers):
        Image.fromarray(a).save(f"{OUT}/atlas{old['layers'] + i}.webp", quality=86, alpha_quality=92, method=6)
    for i, a in enumerate(sh.layers):
        used = max(8, (np.where(a.any(axis=(1, 2)))[0].max() + 8) // 8 * 8)
        Image.fromarray(np.repeat(a[:used], 3, axis=2)).save(f"{OUT}/shadow{old['shadowLayers'] + i}.webp", quality=82, method=6)
    old["layers"] += len(atlas.layers)
    old["shadowLayers"] += len(sh.layers)
    json.dump(old, open(f"{OUT}/atlas.json", "w"), separators=(",", ":"))
    print("dołożone obrazki", len(jobs), "warstwy", old["layers"], "cienie", old["shadowLayers"])
    sys.exit()

# miękki kłąb dymu
yy, xx = np.mgrid[-1:1:64j, -1:1:64j]
rng = np.random.default_rng(3)
r = np.hypot(xx, yy)
puff = np.zeros((64, 64, 4), np.uint8)
puff[..., :3] = 255
puff[..., 3] = (np.clip(1 - r, 0, 1) ** 1.3 * 230).astype(np.uint8)
jobs.append((puff, ("sprites", "puff", {"x": -32, "y": -32, "w": 1, "d": 1})))

# liny suwnicy, rozciągane w grze do potrzebnej długości
rope = np.zeros((32, 20, 4), np.uint8)
rope[:, [1, 2, 17, 18]] = (38, 40, 42, 255)
jobs.append((rope, ("sprites", "rope", {"x": -10, "y": 0, "w": 1, "d": 1})))

atlas = Atlas(SIZE, PAD)
for img, (group, name, info) in sorted(jobs, key=lambda j: (-j[0].shape[0], -j[0].shape[1])):
    layer, u, v = atlas.add(img)
    box = [layer, u, v, img.shape[1], img.shape[0]]
    if group == "sheets":
        meta[group][name]["frames"][info["i"]] = box + [info["x"], info["y"]]
    else:
        meta[group][name] = {"box": box, **info}
sh = Atlas(SIZE, 2)
for img, (name, info) in sorted(shadows, key=lambda j: -j[0].shape[0]):
    layer, u, v = sh.add(img)
    meta["shadows"][name] = [layer, u, v, img.shape[1], img.shape[0], round(info["x"], 1), round(info["y"], 1), info["q"]]

for f in os.listdir(OUT):
    if f.startswith(("atlas", "shadow", "ground")):
        os.remove(f"{OUT}/{f}")
for i, a in enumerate(atlas.layers):
    Image.fromarray(a).save(f"{OUT}/atlas{i}.webp", quality=86, alpha_quality=92, method=6)
for i, a in enumerate(sh.layers):
    used = max(8, (np.where(a.any(axis=(1, 2)))[0].max() + 8) // 8 * 8)
    Image.fromarray(np.repeat(a, 3, axis=2)).save(f"{OUT}/shadow{i}.webp", quality=82, method=6)
meta["layers"], meta["shadowLayers"], meta["size"] = len(atlas.layers), len(sh.layers), SIZE


# --- tekstury podłoża: powtarzalny szum z transformaty Fouriera -------------------------------------
def noise(n, beta, seed, lo=0.0, hi=1.0):
    g = np.random.default_rng(seed)
    f = np.fft.fftfreq(n) * n
    k = np.hypot(*np.meshgrid(f, f))
    k[0, 0] = 1
    amp = k ** (-beta / 2) * (k > lo * n / 2) * (k < hi * n / 2 + 1)
    s = np.fft.ifft2(np.fft.fft2(g.standard_normal((n, n))) * amp).real
    s -= s.min()
    s /= s.max()
    return np.clip((s - 0.5) * 1.6 + 0.5, 0, 1)


def ramp(t, colors):
    c = np.array([[int(h[k:k + 2], 16) for k in (1, 3, 5)] for h in colors], float)
    x = t * (len(c) - 1)
    i = np.clip(x.astype(int), 0, len(c) - 2)
    q = (x - i)[..., None]
    return c[i] * (1 - q) + c[i + 1] * q


G = 512
fine, mid, big = (noise(G, b, s) for b, s in ((0.6, 1), (1.6, 2), (2.6, 3)))
grass = ramp(np.clip(0.55 * mid + 0.45 * big, 0, 1), ["#4f6426", "#5f7430", "#6d8238", "#7f8f46"]) * (0.72 + 0.56 * fine[..., None])
floor = ramp(np.clip(0.5 * mid + 0.5 * noise(G, 1.8, 5), 0, 1), ["#2f3a1c", "#3f4a24", "#4f5228", "#5c5530"]) * (0.7 + 0.6 * fine[..., None])
sand = ramp(big * 0.5 + mid * 0.5, ["#a8966c", "#bba97e", "#cdbd92"]) * (0.86 + 0.28 * fine[..., None])
h = noise(G, 2.4, 9)
gx, gy = np.roll(h, -1, 1) - np.roll(h, 1, 1), np.roll(h, -1, 0) - np.roll(h, 1, 0)
water = np.dstack([128 + gx * 2200, 128 + gy * 2200, h * 255])
strip = np.vstack([np.clip(t, 0, 255).astype(np.uint8) for t in (grass, floor, sand, water)])
Image.fromarray(strip).save(f"{OUT}/ground.webp", quality=88, method=6)
json.dump(meta, open(f"{OUT}/atlas.json", "w"), separators=(",", ":"))
print("warstwy", len(atlas.layers), "cienie", len(sh.layers), "obrazki", len(jobs), "MB", round(sum(os.path.getsize(f"{OUT}/{f}") for f in os.listdir(OUT)) / 1e6, 1))
