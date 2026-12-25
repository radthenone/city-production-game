"""Składa wnętrza (inside.py) w osobne atlasy, które gra pobiera dopiero po wejściu do budynku.

python pack_inside.py <katalog z renderem> <game/public/assets> [--add]

Z `--add` katalog ma tylko nowe obrazki: ich grupy pakowane są od nowa, a pozostałe warstwy zostają.
"""
import json
import os
import re
import sys

import numpy as np
from PIL import Image

from atlas import Atlas, crop, load

SRC, OUT, ADD = sys.argv[1], sys.argv[2], "--add" in sys.argv
SIZE, PAD = 2048, 3


def clean(img, low=26):
    """Sam cień pod przedmiotem: bez słabej poświaty z całej podłogi i bez ucięcia na brzegu obrazka."""
    h, w = img.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    edge = np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy))
    dark = (img[..., :3].max(axis=2) < 14) & (img[..., 3] < 250)
    a = np.clip((img[..., 3].astype(float) - low) / (235 - low), 0, 1) * np.clip(edge / 10, 0, 1)
    img[..., 3] = np.where(dark, a * 255, np.where(img[..., 3] < 30, 0, img[..., 3])).astype(np.uint8)
    return img


COWS = ("milking", "feeder", "rack_milk", "cow", "yard_trough")
STOCK = re.compile(r"(rack|pallet)_\d")  # zwykłe regały i palety stoją też na zapleczu sklepów
WORKS = ("rack_", "pallet", "lift_sheet")
FARM = ("slab", "load_", "yard_", "field_", "harvester", "tractor", "farmer", "floor_grass", "floor_dirt", "floor_cobble")
SHOP = ("bread", "milk_", "greens", "spuds", "soap", "toys", "tools", "bikes", "tv", "agd", "furniture", "checkout", "desk", "trolleys", "cart_sheet", "guest", "clerk", "seller")
MALL = ("mall_",)
HALL = ("wall", "floor", "rack", "plant", "vending", "poster", "lounge")


# drugie zestawy półek i towar na regałach: osobne grupy, bo potrzebują ich tylko niektóre lokale
LEISURE = ("books", "games", "notes", "scooters", "mopeds", "fitness", "kayaks", "tents")
DAILY = ("chips", "drinks", "sweets", "cosmetics")
BUILD = ("tiles", "planks", "roofing")
DEPOT = tuple(f"{k}_{p}_" for k in ("rack", "pallet") for p in ("milkbox", "milk", "bread", "spuds", "greens", "soap", "toys", "tools", "tv", "agd", "furniture", "paper", "bikes", "car") + LEISURE + DAILY + BUILD if (k, p) != ("rack", "milk"))
STOCK2 = tuple(f"{k}_{p}_" for k in ("rack", "pallet") for p in ("wool", "leather", "cloth", "meat", "ham", "clothes", "shoes"))  # osobno od `depot`, żeby nie renderować wszystkich regałów od nowa
MEAT = ("meat", "ham", "cutter", "smoker")
WEAR = ("clothes", "shoes", "loom", "sewing")
NEW = (("stock", STOCK2), ("herd", ("pen", "pig", "sheep", "beef")), ("meat", MEAT), ("wear", WEAR), ("press", ("papermaker", "offset")), ("service", ("stove", "laundry", "meal", "stay")), ("homes", ("furniture~",)), ("leisure", LEISURE), ("daily", (*DAILY, "filler")), ("build", (*BUILD, "kiln")), ("depot", DEPOT + ("bread~", "soap~", "toys~", "tools~", "greens~")))
GROUPS = ("hall", "shop", "cars", "works", "farm", "cows", "leisure", "homes", "depot", "service", "press", "daily", "build", "mall", "herd", "meat", "wear", "stock")


def group(name):
    """Do czego należy obrazek: gra pobiera i trzyma w pamięci tylko grupy potrzebne w danym budynku."""
    if STOCK.match(name):
        return "hall"
    for g, heads in (*NEW, ("mall", MALL), ("cows", COWS), ("works", WORKS), ("farm", FARM), ("cars", ("car_",)), ("shop", SHOP), ("hall", HALL)):
        if name.startswith(heads):
            return g
    return "works"


jobs, meta = [], {"sprites": {}, "people": {}, "layers": []}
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
            cell = img[r * ch:(r + 1) * ch, c * cw:(c + 1) * cw].copy()
            left = cell[:, :int(fx * 0.6)]  # czubek cienia postaci z sąsiedniej klatki
            left[(left[..., :3].max(axis=2) < 40) & (left[..., 3] < 215)] = 0
            part, cx, cy = crop(clean(cell, 56), 12)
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

fresh = {group(j[2]) for j in jobs}
if ADD:
    old = json.load(open(f"{OUT}/inside.json"))
    keep = [i for i, q in enumerate(old["layers"]) if q["group"] not in fresh]
    files = [open(f"{OUT}/inside{i}.webp", "rb").read() for i in keep]
    at = {i: k for k, i in enumerate(keep)}
    meta["layers"] = [old["layers"][i] for i in keep]
    meta["sprites"] = {n: [at[b[0]], *b[1:]] for n, b in old["sprites"].items() if b[0] in at}
    meta["people"] = {n: {**p, "frames": [[at[b[0]], *b[1:]] for b in p["frames"]]} for n, p in old["people"].items() if group(n) not in fresh} | meta["people"]
for f in os.listdir(OUT):
    if f.startswith("inside"):
        os.remove(f"{OUT}/{f}")
if ADD:
    for k, data in enumerate(files):
        open(f"{OUT}/inside{k}.webp", "wb").write(data)
for g in GROUPS:
    if g not in fresh:
        continue
    atlas, base = Atlas(SIZE, PAD), len(meta["layers"])
    for img, kind, name, i, x, y in sorted((j for j in jobs if group(j[2]) == g), key=lambda j: (-j[0].shape[0], -j[0].shape[1])):
        layer, u, v = atlas.add(img)
        box = [base + layer, u, v, img.shape[1], img.shape[0], x, y]
        if i is None:
            meta[kind][name] = box
        else:
            meta[kind][name]["frames"][i] = box
    for a in atlas.layers:
        used = min(SIZE, (int(np.where(a[..., 3].any(axis=1))[0].max()) + 16) // 16 * 16)
        Image.fromarray(a[:used]).save(f"{OUT}/inside{len(meta['layers'])}.webp", quality=84, alpha_quality=90, method=6)
        meta["layers"].append({"group": g, "height": used})
json.dump(meta, open(f"{OUT}/inside.json", "w"), separators=(",", ":"))
print("warstwy", [(q["group"], q["height"]) for q in meta["layers"]], "obrazki", len(jobs), "MB", round(sum(os.path.getsize(f"{OUT}/{f}") for f in os.listdir(OUT) if f.startswith("inside")) / 1e6, 1))
