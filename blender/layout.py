"""Plan świata gry: jedno źródło prawdy dla Blendera i dla gry.

Układ współrzędnych jak w Blenderze: x = wschód, y = północ, z = góra, jednostka = 1 m.
Drogi leżą na siatce pól TILE x TILE. `export_layout` zapisuje plik czytany przez grę.
"""
import json
import math

TILE = 8.0
BOUNDS = (-204.0, 180.0, -150.0, 150.0)  # x0, x1, y0, y1

# --- drogi -----------------------------------------------------------------
CITY_I = (2, 7, 12)
CITY_J = (-8, -4, 0, 4, 8)
BRIDGE_CELLS = {(-4, 0), (-3, 0), (-2, 0), (-1, 0)}


def _line(i0, j0, i1, j1):
    di = (i1 > i0) - (i1 < i0)
    dj = (j1 > j0) - (j1 < j0)
    out = [(i0, j0)]
    while out[-1] != (i1, j1):
        i, j = out[-1]
        out.append((i + di, j + dj))
    return out


def road_edges():
    """Zbiór krawędzi między sąsiednimi polami drogi."""
    lines = [
        _line(-13, 0, 13, 0),    # szosa główna: zachód - most - miasto - stacja
        _line(-13, -4, -13, 6),  # droga zachodnia: kopalnie i farma
        _line(-13, 6, -12, 6),   # wjazd: farma
        _line(-13, 4, -14, 4),   # wjazd: kopalnia węgla
        _line(-13, -4, -14, -4), # wjazd: kopalnia rudy
        _line(-6, 0, -6, 1),     # wjazd: młyn i piekarnia
        _line(-6, 0, -6, -1),    # wjazd: fabryka narzędzi
        _line(-9, 0, -9, -8),    # droga do huty
        _line(-10, 0, -10, 1),   # wjazd: baza ciężarówek
    ]
    lines += [_line(i, CITY_J[0], i, CITY_J[-1]) for i in CITY_I]
    lines += [_line(CITY_I[0], j, CITY_I[-1], j) for j in CITY_J]
    edges = set()
    for ln in lines:
        for a, b in zip(ln, ln[1:]):
            edges.add((min(a, b), max(a, b)))
    return edges


def road_cells(edges):
    cells = {}
    for a, b in edges:
        cells.setdefault(a, set()).add((b[0] - a[0], b[1] - a[1]))
        cells.setdefault(b, set()).add((a[0] - b[0], a[1] - b[1]))
    return cells


def is_city(cell):
    return cell[0] >= 2


# --- rzeka i teren ---------------------------------------------------------
def river_x(y):
    return -20.0 + 5.0 * math.sin(y / 38.0)


# --- kolej: zaokrąglony prostokąt, ruch przeciwnie do wskazówek zegara -------
RAIL = dict(x0=-150.0, x1=124.0, y0=-104.0, y1=104.0, r=36.0)


def rail_segments():
    x0, x1, y0, y1, r = (RAIL[k] for k in ("x0", "x1", "y0", "y1", "r"))
    q = math.pi / 2
    return [
        ("line", (x1, y0 + r), (x1, y1 - r)),
        ("arc", (x1 - r, y1 - r), r, 0.0, q),
        ("line", (x1 - r, y1), (x0 + r, y1)),
        ("arc", (x0 + r, y1 - r), r, q, 2 * q),
        ("line", (x0, y1 - r), (x0, y0 + r)),
        ("arc", (x0 + r, y0 + r), r, 2 * q, 3 * q),
        ("line", (x0 + r, y0), (x1 - r, y0)),
        ("arc", (x1 - r, y0 + r), r, 3 * q, 4 * q),
    ]


def rail_length():
    total = 0.0
    for s in rail_segments():
        total += math.dist(s[1], s[2]) if s[0] == "line" else s[2] * (s[4] - s[3])
    return total


def rail_point(dist):
    """Punkt i kierunek (kąt w radianach) toru w odległości `dist` od początku pętli."""
    dist %= rail_length()
    for s in rail_segments():
        if s[0] == "line":
            (ax, ay), (bx, by) = s[1], s[2]
            ln = math.dist(s[1], s[2])
            if dist <= ln:
                t = dist / ln
                return ax + (bx - ax) * t, ay + (by - ay) * t, math.atan2(by - ay, bx - ax)
        else:
            (cx, cy), r, a0, a1 = s[1:]
            ln = r * (a1 - a0)
            if dist <= ln:
                a = a0 + dist / r
                return cx + r * math.cos(a), cy + r * math.sin(a), a + math.pi / 2
        dist -= ln
    return rail_point(0.0)


# --- zakłady ---------------------------------------------------------------
# gate = pole wjazdu dla ciężarówek, rail = punkt zatrzymania pociągu (albo None)
# pick = prostopadłościan do klikania: x0, y0, x1, y1, wysokość
SITES = {
    "coal":  dict(name="Kopalnia węgla", gate=(-14, 4), rail=(-150, 34), pick=(-143, 17, -116, 50, 15)),
    "iron":  dict(name="Kopalnia rudy", gate=(-14, -4), rail=(-150, -34), pick=(-143, -50, -116, -17, 13)),
    "farm":  dict(name="Farma zbożowa", gate=(-12, 6), rail=None, pick=(-92, 32, -38, 92, 9)),
    "mill":  dict(name="Młyn i piekarnia", gate=(-6, 1), rail=None, pick=(-62, 12, -24, 33, 16)),
    "steel": dict(name="Huta stali", gate=(-9, -8), rail=(-72, -104), pick=(-101, -93, -45, -67, 24)),
    "tools": dict(name="Fabryka narzędzi", gate=(-6, -1), rail=None, pick=(-63, -39, -33, -12, 17)),
    "shop":  dict(name="Dom handlowy", gate=(4, 0), rail=None, pick=(20, 4, 36, 18, 24)),
    "export": dict(name="Stacja towarowa", gate=(13, 0), rail=(124, 0), pick=(108, 6, 121, 28, 11)),
    "depot": dict(name="Baza transportowa", gate=(-10, 1), rail=None, pick=(-91, 12, -67, 31, 8)),
}

PADS = {  # utwardzone place: x0, y0, x1, y1, kolor
    "coal": (-143, 17, -116, 50, "dirt_dark"),
    "iron": (-143, -50, -116, -17, "dirt_red"),
    "farm": (-92, 36, -69, 59, "dirt"),
    "mill": (-62, 12, -31, 33, "gravel"),
    "steel": (-101, -93, -45, -67, "concrete"),
    "tools": (-63, -39, -33, -12, "concrete"),
    "depot": (-91, 12, -67, 31, "concrete"),
    "export": (108, -10, 121, 28, "gravel"),
}

FIELDS = [  # x0, y0, x1, y1, uprawa
    (-92, 62, -67, 92, "wheat"),
    (-64, 62, -39, 92, "wheat"),
    (-66, 36, -39, 59, "corn"),
]

# --- miasto: (model, x, y, obrót w stopniach); front modelu patrzy na -Y ------
CITY = [
    # A1 domy
    ("two-storey-family-house", 25, -55.5, 0), ("split-level-house", 36.5, -55.5, 0), ("two-storey-family-house", 47.5, -55.5, 0),
    ("brownstone-row-house", 24.5, -40.5, 180), ("brownstone-row-house", 32.5, -40.5, 180), ("brownstone-row-house", 40.5, -40.5, 180),
    # A2
    ("brick-tenement", 24.5, -22.5, 0), ("brownstone-row-house", 32.5, -22.5, 0), ("cast-iron-loft", 43.5, -22.5, 0),
    ("one-storey-shop-row", 26.5, -9.2, 180), ("corner-shop", 47, -9.2, 180), ("brownstone-row-house", 38, -8.8, 180),
    # A3 (front na szosę główną)
    ("department-store", 28.2, 11.2, 0), ("classical-bank", 43.5, 10.8, 0),
    ("office-tower", 24.5, 23.5, 180), ("brick-tenement", 33, 22.7, 180),
    # A4 park z kościołem
    ("brick-church", 27, 44, 0),
    # B1
    ("two-storey-family-house", 65, -55.5, 0), ("split-level-house", 76.5, -55.5, 0), ("two-storey-family-house", 87.5, -55.5, 0),
    ("fire-station", 65, -40.5, 180), ("street-diner", 86, -38.8, 180),
    # B2
    ("art-deco-setback-tower", 69, -12, 180), ("brownstone-row-house", 65, -24, 0),
    ("brownstone-row-house", 73, -24, 0), ("cast-iron-loft", 85, -22.5, 0),
    # B3
    ("prewar-apartment-house", 69, 10, 0), ("office-tower", 85, 8.8, 0),
    ("parking-garage", 67, 22, 180),
    # B4
    ("brownstone-row-house", 64, 40.8, 0), ("brick-tenement", 72, 41.2, 0), ("split-level-house", 67, 55.5, 180),
]

# działki, na których miasto rośnie: próg mieszkańców -> nowy budynek
GROWTH = [
    dict(model="cast-iron-loft", x=84, y=22.8, rot=180, pop=4600),
    dict(model="brownstone-row-house", x=45, y=23.5, rot=180, pop=5200),
    dict(model="office-tower", x=87, y=-9, rot=180, pop=6000),
    dict(model="office-tower", x=80, y=56, rot=180, pop=7000),
    dict(model="office-tower", x=77, y=-40.8, rot=180, pop=8200),
    dict(model="art-deco-setback-tower", x=84, y=44, rot=0, pop=9500),
]


def rail_dist_of(px, py):
    ln = rail_length()
    return min((k * 0.5 for k in range(int(ln * 2))), key=lambda d: math.dist(rail_point(d)[:2], (px, py)))


def export_layout(path, emitters):
    edges = sorted(road_edges())
    data = dict(
        tile=TILE,
        bounds=BOUNDS,
        roadEdges=[[*a, *b] for a, b in edges],
        rail=RAIL,
        sites={
            k: dict(name=v["name"], gate=v["gate"], pick=v["pick"],
                    rail=None if v["rail"] is None else rail_dist_of(*v["rail"]))
            for k, v in SITES.items()
        },
        growth=GROWTH,
        emitters=emitters,
    )
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=1)


def _overlap(a, b):
    return min(a[2], b[2]) - max(a[0], b[0]) > 0.05 and min(a[3], b[3]) - max(a[1], b[1]) > 0.05


def check(footprints):
    """Zwraca listę kolizji między budynkami oraz budynków z ulicami."""
    bad = []
    items = list(footprints)
    for n, (na, a) in enumerate(items):
        for nb, b in items[n + 1:]:
            if _overlap(a, b):
                bad.append((na, nb))
        for (i, j) in road_cells(road_edges()):
            c = (i * TILE - 3.9, j * TILE - 3.9, i * TILE + 3.9, j * TILE + 3.9)
            if _overlap(a, c):
                bad.append((na, f"droga {i},{j}"))
    return bad
