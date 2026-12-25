"""Mięso i ubrania: lady, stojaki, maszyny, palety i obrazki do okien oraz kojce ze zwierzętami.
Układ jak w `wares.py`: przód patrzy na -Y, purpura to kolor firmy."""
import math

import store
import wares
from goods import good
from kit import lin, mat
from mathutils import Matrix
from shop import SHELVES, ball, carton, clear, facings, flat, glow, gondola, pick, shelf
from wares import KEY, disc, machine, roll

MEAT, FAT = ["#a8322f", "#b8433f", "#8f2a2c"], "#f0d9cc"
SMOKED = ["#8e3a26", "#a5502f", "#74301f", "#b0643a"]
CLOTH = ["#38598f", "#b8433f", "#e0b040", "#3f7a5a", "#efe8da", "#6a4a7a", "#2b3138", "#c97a94"]
LEATHER = ["#7c4a2a", "#5a3420", "#93603a", "#2b2320"]
WOOL = ["#ece4d2", "#e2d8c2", "#f3eddf"]


# --- zwierzęta ------------------------------------------------------------------------------------
# maść: (model, skala, czym zastąpić jasne plamy, czym ciemne); pusto zostawia barwy modelu
COATS = {
    "cow1": ("cow-base", 1.05, None, None), "cow2": ("cow-base", 1.05, None, "#1f1b19"),
    "beef1": ("cow-base", 1.1, "#8a4b28", "#6f3a1f"), "beef2": ("cow-base", 1.1, "#3a2a22", "#2b1f1a"),
    "pig1": ("pig-base", 1.0, None, None), "pig2": ("pig-base", 0.94, "#e2ab98", "#4a3630"),
    "sheep1": ("sheep-base", 1.0, "#f0eadb", None), "sheep2": ("sheep-base", 0.95, "#cfc3ae", "#6a5544"),
}


def coat(parts, name):
    """Przemalowuje siatki na wybraną maść; pysk, racice i oczy zostają."""
    _, _, light, dark = COATS[name]
    for me in parts:
        for c in me.color_attributes[0].data:
            r, g, b, _ = c.color
            if light and r > 0.6 and g > 0.35:
                c.color = (*lin(light)[:3], 1)
            elif dark and r < 0.25 and r > b * 1.6 and r > 0.03:
                c.color = (*lin(dark)[:3], 1)
    return parts


def beast(g, name, x, y, rot, part, eat=1.0, size=1.0, z=0.06):
    """Zwierzę skubie i macha ogonem; `part` 0..1 to miejsce w cyklu, rot 0 patrzy na -Y."""
    from rig import Rig
    model, scale = COATS[name][:2]
    r = Rig(model)
    r.use("Idle", part)
    s = math.sin(2 * math.pi * part)
    r.aim("Neck", (0.12 * s, -0.75, -0.2 - eat * (0.35 + 0.25 * s)), "Head")
    r.turn("Head", 12 * s)
    r.turn("Tail", 22 * math.sin(2 * math.pi * part + 1), "Y")
    for me in coat(r.bake(), name):
        g.meshes.append((me, Matrix.Translation((x, y, z)) @ Matrix.Rotation(math.radians(rot), 4, "Z") @ Matrix.Scale(scale * size, 4)))
    r.drop()


def _pen(kind):
    def pen(g, t):
        """Kojec: ściółka, żłób z przodu, rurowe płotki i kilka zwierząt przy paszy."""
        r = g.r
        steel, conc = flat("#b4bcc0", 0.3, 0.8), mat("concrete", "#a9a59b", 2.0, 2.0)
        g.box(0.03, 0.05, 0, 2.97, 2.95, 0.05, conc)
        g.box(0.08, 0.8, 0.05, 2.92, 2.9, 0.07, mat("soil", "#c9a860"))
        straw = [flat(c, 0.95) for c in ("#d9bd74", "#c7a558", "#e6cf92")]
        for _ in range(330):
            x, y, a = r.uniform(0.15, 2.85), r.uniform(0.85, 2.82), r.uniform(0, 3.14)
            dx, dy = math.cos(a) * 0.11, math.sin(a) * 0.11
            g.beam((x - dx, y - dy, 0.08), (x + dx, y + dy, 0.08 + r.uniform(0, 0.05)), 0.012, r.choice(straw))
        # żłób z paszą
        trough = flat("#8f9a9e", 0.4, 0.6) if kind != "cattle" else conc
        for y in (0.14, 0.6):
            g.box(0.08, y, 0.05, 2.92, y + 0.06, 0.36, trough)
        for x in (0.08, 1.47, 2.86):
            g.box(x, 0.18, 0.05, x + 0.06, 0.62, 0.36, trough)
        feed = {"pigs": ("#c9a566", "#b98d4a", "#dcc08a"), "cattle": ("#8f9a4a", "#a8a85a", "#c2b468"), "wool": ("#9aa850", "#b8b060", "#cdbf78")}[kind]
        for _ in range(340):
            x, y, a, z = r.uniform(0.17, 2.83), r.uniform(0.22, 0.58), r.uniform(0, 3.14), r.uniform(0.18, 0.34)
            q = 0.05 if kind == "pigs" else 0.09
            g.beam((x - math.cos(a) * q, y - math.sin(a) * q * 0.6, z), (x + math.cos(a) * q, y + math.sin(a) * q * 0.6, z + r.uniform(-0.03, 0.05)), 0.02 if kind == "pigs" else 0.013, flat(r.choice(feed), 0.95))
        # płotki po bokach i z tyłu, tablica z numerem w kolorze firmy
        high = 1.25 if kind == "cattle" else 0.95
        for a, b in (((0.06, 0.75), (0.06, 2.92)), ((2.94, 0.75), (2.94, 2.92)), ((0.06, 2.92), (2.94, 2.92))):
            for k in range(3):
                z = high * (0.4 + 0.3 * k)
                g.beam((*a, z), (*b, z), 0.04, steel)
        for x, y in ((0.06, 0.75), (2.94, 0.75), (0.06, 2.92), (2.94, 2.92), (1.5, 2.92), (0.06, 1.85), (2.94, 1.85)):
            g.beam((x, y, 0), (x, y, high + 0.04), 0.055, steel)
        g.box(1.2, 2.86, high * 0.62, 1.8, 2.9, high + 0.12, flat(KEY, 0.5))
        g.box(1.32, 2.85, high * 0.76, 1.68, 2.862, high * 0.98, flat("#f7f3ea", 0.5))
        if kind == "pigs":
            for name, x, y, rot, p, eat in (("pig1", 0.62, 1.34, 4, 0.0, 1), ("pig2", 1.5, 1.32, -5, 0.35, 1), ("pig1", 2.38, 1.36, 3, 0.6, 1), ("pig1", 1.1, 2.4, 78, 0.2, 0.2)):
                beast(g, name, x, y, rot, (t + p) % 1, eat)
        elif kind == "cattle":
            for name, x, p in (("beef1", 0.8, 0.0), ("beef2", 2.18, 0.4)):
                beast(g, name, x, 1.72, 0, (t + p) % 1)
        else:
            for name, x, y, rot, p, eat in (("sheep1", 0.6, 1.36, 3, 0.0, 1), ("sheep1", 1.48, 1.34, -4, 0.45, 1), ("sheep2", 2.36, 1.37, 4, 0.7, 1), ("sheep1", 1.9, 2.38, -72, 0.25, 0.1)):
                beast(g, name, x, y, rot, (t + p) % 1, eat)
            for k in range(3):  # worki z runem przy bramce
                ball(g, 0.42 + k * 0.07, 2.5 + (k % 2) * 0.12, 0.24 + 0.2 * (k // 2), 0.22, flat(WOOL[k], 0.95), 12, 0.9)
    return pen


for _k in ("pigs", "cattle", "wool"):
    wares.MACHINES[f"pen_{_k}"] = (3, 3, _pen(_k), 4)
wares.MACHINES["pen"] = (3, 3, _pen("pigs"), 1)


# --- mięso ----------------------------------------------------------------------------------------
def steak(g, x, y, z, q, c, bone=False):
    g.cyl(x, y, z, z + q * 0.32, q, flat(FAT, 0.5), n=12)
    g.cyl(x, y, z + q * 0.05, z + q * 0.36, q * 0.86, flat(c, 0.35), n=12)
    if bone:
        g.cyl(x - q * 0.3, y, z + q * 0.36, z + q * 0.4, q * 0.24, flat("#f7efe2", 0.5), n=8)


def link(g, x, y, z, w, c, q=0.026):
    """Pętla kiełbasy wisząca na haku."""
    m, n = flat(c, 0.35), 9
    p = [(x + w * math.cos(math.pi * (1 + k / n)), y, z + w * 1.9 * math.sin(math.pi * (1 + k / n))) for k in range(n + 1)]
    for a, b in zip(p, p[1:]):
        g.beam(a, b, q * 2, m)
    for a in p[1:-1:2]:
        ball(g, *a, q * 1.18, m, 7)


def gammon(g, x, y, z, s, c):
    """Szynka z kością, wisząca."""
    ball(g, x, y, z - 0.2 * s, 0.13 * s, flat(c, 0.4), 12, 1.35)
    g.beam((x, y, z - 0.06 * s), (x, y, z + 0.02 * s), 0.045 * s, flat("#f2e8d6", 0.5))
    for k in (-0.28, -0.2, -0.12):
        g.cyl(x, y, z + k * s, z + (k + 0.012) * s, 0.13 * s, flat("#e8dcc0", 0.8), n=12)


def counter(g, back):
    """Lada chłodnicza: biała podstawa, pas w kolorze firmy, pochyła szyba i ściana za sprzedawcą."""
    body, steel = flat("#f1f2ef", 0.3), flat("#c6ccd0", 0.3, 0.7)
    g.box(0.0, 0.06, 0.08, 2.0, 0.56, 0.62, body)
    g.box(0.03, 0.1, 0, 1.97, 0.52, 0.08, flat("#33393e", 0.6))
    g.box(0.0, 0.045, 0.24, 2.0, 0.06, 0.46, flat(KEY, 0.45))
    g.box(0.0, 0.05, 0.6, 2.0, 0.58, 0.65, steel)
    for x in (0.0, 1.975):
        g.box(x, 0.06, 0.65, x + 0.025, 0.52, 1.0, clear("#cfe6ee", 0.25))
    g.quad([(0, 0.06, 0.65), (2, 0.06, 0.65), (2, 0.2, 1.02), (0, 0.2, 1.02)], clear())
    g.box(0.0, 0.2, 1.0, 2.0, 0.56, 1.025, clear("#cfe6ee", 0.3))
    g.box(0.05, 0.5, 0.95, 1.95, 0.54, 0.98, glow("#fff2ea", 4))
    g.box(0.0, 0.9, 0, 2.0, 0.98, 2.0, back)
    g.box(0.0, 0.86, 1.86, 2.0, 0.99, 2.06, flat(KEY, 0.45))
    g.box(0.7, 0.855, 1.91, 1.3, 0.86, 2.01, flat("#ffffff", 0.5))


def tray(g, x, y, w, d, z=0.655):
    g.box(x, y, z, x + w, y + d, z + 0.018, flat("#dfe4e5", 0.25, 0.5))
    for k in range(int(w / 0.06)):  # zielona ozdoba na brzegu
        ball(g, x + 0.03 + k * 0.06, y + 0.015, z + 0.03, 0.022, flat("#4f8a3c" if k % 3 else "#6aa84a", 0.8), 6)


@shelf(2, 1)
def meat(g, fill):
    """Lada z mięsem: steki, schab, żeberka i mielone na tacach, a za nią półtusze na hakach."""
    r = g.r
    counter(g, flat("#eef2f0", 0.25))
    for k in range(1, 10):  # białe kafelki na ścianie
        g.box(k * 0.2 - 0.004, 0.896, 0.6, k * 0.2 + 0.004, 0.9, 1.86, flat("#b3bfc0", 0.6))
        if k < 7:
            g.box(0, 0.896, 0.6 + k * 0.18, 2.0, 0.9, 0.608 + k * 0.18, flat("#b3bfc0", 0.6))
    for k in range(4):
        x = 0.05 + k * 0.48
        tray(g, x, 0.13, 0.45, 0.36)
        for i in range(4):
            for j in range(3):
                if fill <= 0 or (fill < 1 and r.random() < 0.55):
                    continue
                u, v = x + 0.065 + i * 0.107, 0.21 + j * 0.105
                if k == 0:
                    steak(g, u, v, 0.673, 0.05, MEAT[0], True)
                elif k == 1:
                    g.box(u - 0.045, v - 0.04, 0.673, u + 0.045, v + 0.04, 0.72, flat("#d98a7e", 0.4))
                    g.box(u - 0.047, v + 0.03, 0.673, u + 0.047, v + 0.044, 0.722, flat(FAT, 0.5))
                elif k == 2:
                    for q in range(5):
                        ball(g, u + r.uniform(-0.03, 0.03), v + r.uniform(-0.03, 0.03), 0.69 + q * 0.008, 0.026, flat(r.choice(["#c04a44", "#b03a38", "#d06a60"]), 0.6), 6)
                else:
                    steak(g, u, v, 0.673, 0.046, MEAT[2 if j % 2 else 1])
    steel = flat("#b9c2c6", 0.25, 0.8)
    g.beam((0.06, 0.78, 1.72), (1.94, 0.78, 1.72), 0.035, steel)
    for k in range(5):
        x = 0.22 + k * 0.39
        g.beam((x, 0.78, 1.72), (x, 0.78, 1.6), 0.018, steel)
        if fill <= 0 or (fill < 1 and k % 2):
            continue
        if k % 2:
            gammon(g, x, 0.78, 1.6, 1.1, "#c9776a")
        else:  # półtusza
            ball(g, x, 0.78, 1.28, 0.135, flat("#d99a8e", 0.45), 12, 2.2)
            ball(g, x, 0.73, 1.26, 0.1, flat("#a8322f", 0.45), 10, 2.3)
            for q in range(4):
                g.box(x - 0.08, 0.622 + abs(q - 1.5) * 0.012, 1.12 + q * 0.08, x + 0.08, 0.64 + abs(q - 1.5) * 0.012, 1.14 + q * 0.08, flat("#f4e6d8", 0.5))


@shelf(2, 1)
def ham(g, fill):
    """Lada z wędlinami: szynki, salami w plastrach, a nad nią pętle kiełbas na hakach."""
    r = g.r
    counter(g, mat("wood", "#7a5232"))
    for k in range(4):
        x = 0.05 + k * 0.48
        tray(g, x, 0.13, 0.45, 0.36)
        if fill <= 0:
            continue
        if k % 2 == 0:
            for j in range(3 if fill >= 1 else 1):
                y = 0.21 + j * 0.105
                roll(g, y, x + 0.04, x + 0.41, 0.72, 0.045, flat(SMOKED[(j + k) % 4], 0.4), flat("#d98a7e", 0.5), 12)
        else:
            for i in range(9 if fill >= 1 else 4):
                for j in range(3):
                    g.cyl(x + 0.06 + i * 0.04, 0.2 + j * 0.11, 0.673 + i * 0.003, 0.68 + i * 0.003, 0.046, flat("#b0453c" if k == 1 else "#e0a096", 0.5), n=10)
    steel = flat("#b9c2c6", 0.25, 0.8)
    for z, y in ((1.72, 0.7), (1.45, 0.82)):
        g.beam((0.06, y, z), (1.94, y, z), 0.03, steel)
    for k in range(10):
        if fill <= 0 or (fill < 1 and r.random() < 0.55):
            continue
        x = 0.15 + k * 0.19
        if k % 5 == 2:
            gammon(g, x, 0.7, 1.7, 0.95, SMOKED[k % 4])
        else:
            link(g, x, 0.7, 1.7, 0.062, SMOKED[k % 4])
        if k % 2 and k < 9:
            link(g, x + 0.09, 0.82, 1.43, 0.06, SMOKED[(k + 1) % 4])


@machine(4, 2, 4)
def cutter(g, t):
    """Linia rozbioru: tusze jadą na hakach nad stołem, na którym leży pokrojone mięso."""
    steel, dark = flat("#cfd6d8", 0.25, 0.75), flat("#2f363b", 0.6)
    for x in (0.08, 3.86):
        g.box(x, 1.5, 0, x + 0.07, 1.57, 2.25, steel)
        g.beam((x + 0.03, 1.53, 2.2), (x + 0.03, 1.0, 2.2), 0.06, steel)
    g.box(0.04, 1.02, 2.16, 3.96, 1.12, 2.26, steel)
    g.box(0.04, 1.0, 2.1, 3.96, 1.14, 2.16, flat(KEY, 0.45))
    for k in range(5):
        x = 0.1 + ((k + t) % 5) * 0.8
        if not 0.2 < x < 3.8:
            continue
        g.beam((x, 1.07, 2.12), (x, 1.07, 1.95), 0.025, steel)
        ball(g, x, 1.07, 1.52, 0.17, flat("#dba498", 0.45), 14, 2.4)
        ball(g, x, 1.0, 1.5, 0.125, flat("#a8322f", 0.45), 12, 2.4)
        for q in range(5):
            g.box(x - 0.09, 0.87 + abs(q - 2) * 0.014, 1.3 + q * 0.09, x + 0.09, 0.888 + abs(q - 2) * 0.014, 1.322 + q * 0.09, flat("#f4e6d8", 0.5))
    g.box(0.15, 0.3, 0.8, 3.85, 0.95, 0.86, steel)
    g.box(0.3, 0.36, 0.86, 3.7, 0.9, 0.885, flat("#f4f5f2", 0.5))
    for x in (0.2, 1.95, 3.72):
        for y in (0.36, 0.84):
            g.box(x, y, 0, x + 0.06, y + 0.06, 0.8, steel)
    g.box(0.2, 0.36, 0.2, 3.78, 0.9, 0.23, steel)
    for k in range(5):
        x = 0.5 + k * 0.42
        for j in range(2):
            steak(g, x, 0.5 + j * 0.23, 0.885, 0.09, MEAT[(k + j) % 3], k % 2 == 0)
    a = 0.12 * abs(math.sin(t * math.pi))  # tasak
    g.box(2.72, 0.5, 1.0 + a, 2.74, 0.78, 1.14 + a, flat("#e6ebed", 0.15, 0.9))
    g.beam((2.73, 0.5, 1.1 + a), (2.73, 0.34, 1.12 + a), 0.035, dark)
    for k, c in enumerate(("#c8322b", "#f4f5f2", "#c8322b")):  # skrzynki na mięso
        x = 0.35 + k * 1.15
        g.box(x, 0.4, 0.23, x + 0.85, 0.86, 0.48, flat(c, 0.55))
        for q in range(8):
            ball(g, x + 0.12 + (q % 4) * 0.2, 0.52 + (q // 4) * 0.22, 0.49, 0.085, flat(MEAT[q % 3], 0.4), 8, 0.6)
    for q in range(3):
        steak(g, 3.05 + q * 0.2, 0.62, 0.885, 0.08, "#d98a7e")


@machine(2, 2, 4)
def smoker(g, t):
    """Wędzarnia: stalowa szafa z oknem, żarem na dole i wózkiem kiełbas obok."""
    steel, dark = flat("#c3ccce", 0.28, 0.7), flat("#2f363b", 0.6)
    g.box(0.1, 0.85, 0.06, 1.9, 1.92, 2.0, steel)
    g.box(0.08, 0.83, 0, 1.92, 1.94, 0.08, dark)
    g.box(0.1, 0.835, 1.78, 1.9, 0.85, 1.94, flat(KEY, 0.45))
    for x in (0.18, 1.04):
        g.box(x, 0.825, 0.16, x + 0.78, 0.85, 1.72, flat("#dfe5e6", 0.25, 0.6))
        g.box(x + 0.1, 0.815, 0.5, x + 0.68, 0.83, 1.58, flat("#3a1f12", 0.4))
        g.box(x + 0.1, 0.812, 0.5, x + 0.68, 0.816, 0.6, glow("#ff8a30" if (int(t * 4) + int(x)) % 2 else "#ffa04a", 3))
        for k in range(3):
            gammon(g, x + 0.2 + k * 0.19, 0.8, 1.5, 0.8, SMOKED[k])
            link(g, x + 0.2 + k * 0.19, 0.8, 1.02, 0.06, SMOKED[(k + 1) % 4], 0.03)
    g.box(0.93, 0.8, 0.9, 1.0, 0.83, 1.15, dark)
    g.cyl(1.5, 1.4, 2.0, 2.45, 0.13, steel, n=16)
    g.cyl(1.5, 1.4, 2.45, 2.52, 0.2, dark, n=16)
    for k in range(4):
        q = (k + t) % 4 / 4
        ball(g, 1.5 + 0.12 * q, 1.4, 2.56 + q * 0.5, 0.06 + 0.09 * q, clear("#e8e6e0", 0.3 * (1 - q) + 0.04), 8)
    for x in (0.25, 1.7):  # wózek z kiełbasami
        for y in (0.15, 0.55):
            g.box(x, y, 0.08, x + 0.04, y + 0.04, 1.15, steel)
            disc(g, x + 0.02, y, y + 0.04, 0.05, 0.05, dark, 10)
    for z in (0.62, 1.12):
        for y in (0.17, 0.57):
            g.beam((0.25, y, z), (1.74, y, z), 0.03, steel)
        for k in range(6):
            link(g, 0.4 + k * 0.23, 0.17, z, 0.07, SMOKED[(k + int(z * 2)) % 4], 0.03)
            link(g, 0.4 + k * 0.23, 0.57, z, 0.07, SMOKED[(k + 2) % 4], 0.03)


# --- ubrania --------------------------------------------------------------------------------------
def prism(g, pts, y0, y1, m):
    """Wypukły kształt z przodu (punkty x, z przeciwnie do ruchu wskazówek) o grubości od y0 do y1."""
    a = pts[0]
    for b, c in zip(pts[1:], pts[2:]):
        g.quad([(a[0], y0, a[1]), (b[0], y0, b[1]), (c[0], y0, c[1]), (c[0], y0, c[1])], m)
        g.quad([(a[0], y1, a[1]), (c[0], y1, c[1]), (b[0], y1, b[1]), (b[0], y1, b[1])], m)
    for b, c in zip(pts, pts[1:] + pts[:1]):
        g.quad([(b[0], y0, b[1]), (b[0], y1, b[1]), (c[0], y1, c[1]), (c[0], y0, c[1])], m)


def garment(g, x, y, z, kind, c, s=1.0, t=0.07):
    """Ubranie przodem do klienta; `z` to linia ramion."""
    m, trim = flat(c, 0.85), flat("#f7f3ea" if c != "#efe8da" else "#38598f", 0.8)
    p = lambda *q: [(x + a * s, z + b * s) for a, b in q]
    if kind == "dress":
        prism(g, p((-0.1, -0.3), (0.1, -0.3), (0.15, 0), (-0.15, 0)), y, y + t, m)
        prism(g, p((-0.24, -0.78), (0.24, -0.78), (0.1, -0.3), (-0.1, -0.3)), y - 0.01, y + t + 0.01, m)
        g.box(x - 0.105 * s, y - 0.014, z - 0.33 * s, x + 0.105 * s, y + t + 0.014, z - 0.29 * s, trim)
    elif kind == "trousers":
        for k in (-1, 1):
            prism(g, p(*sorted_ccw(((0.01 * k, -0.76), (0.12 * k, -0.76), (0.15 * k, -0.02), (0, -0.02)))), y, y + t, m)
        g.box(x - 0.15 * s, y - 0.004, z - 0.05 * s, x + 0.15 * s, y + t + 0.004, z, flat("#5a3420", 0.6))
    else:
        prism(g, p((-0.15, -0.46), (0.15, -0.46), (0.17, 0), (-0.17, 0)), y, y + t, m)
        low = -0.4 if kind == "jacket" else -0.2
        for k in (-1, 1):
            g.beam((x + 0.16 * k * s, y + t / 2, z - 0.04 * s), (x + (0.27 if kind == "jacket" else 0.29) * k * s, y + t / 2, z + low * s), 0.085 * s, m)
        if kind == "jacket":
            g.box(x - 0.008, y - 0.006, z - 0.45 * s, x + 0.008, y, z - 0.02 * s, trim)
            for k in (-1, 1):
                prism(g, p(*sorted_ccw(((0.005 * k, -0.16), (0.075 * k, 0.0), (0.005 * k, 0.0)))), y - 0.01, y, trim)
        else:
            g.box(x - 0.055 * s, y - 0.006, z - 0.035 * s, x + 0.055 * s, y + 0.01, z + 0.004, trim)
            g.box(x - 0.09 * s, y - 0.005, z - 0.27 * s, x + 0.09 * s, y, z - 0.15 * s, trim)
    steel = flat("#8d969b", 0.3, 0.8)
    g.beam((x, y + t / 2, z), (x, y + t / 2, z + 0.09 * s), 0.014, steel)


def sorted_ccw(pts):
    cx, cz = sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
    return sorted(pts, key=lambda p: math.atan2(p[1] - cz, p[0] - cx))


def folded(g, x, y, z, n, colors, w=0.24, d=0.2):
    for k in range(n):
        g.box(x, y, z + k * 0.032, x + w, y + d, z + k * 0.032 + 0.028, flat(colors[k % len(colors)], 0.9))


def dummy(g, x, y, kind, c, c2="#2b3138"):
    """Manekin bez głowy na stojaku."""
    skin, dark = flat("#e9e2d4", 0.6), flat("#3a4046", 0.4, 0.4)
    g.cyl(x, y, 0, 0.03, 0.17, dark, n=18)
    g.cyl(x, y, 0.03, 0.8, 0.018, dark, n=8)
    if kind == "dress":
        g.cyl(x, y, 0.5, 0.98, 0.27, flat(c, 0.85), 0.115, 18)
        g.cyl(x, y, 0.98, 1.38, 0.115, flat(c, 0.85), 0.17, 18)
        g.cyl(x, y, 0.96, 1.0, 0.125, flat("#f7f3ea", 0.6), n=18)
    else:
        for k in (-0.075, 0.075):
            g.cyl(x + k, y, 0.12, 0.88, 0.062, flat(c2, 0.85), 0.085, 12)
        g.cyl(x, y, 0.84, 1.38, 0.15, flat(c, 0.8), 0.185, 18)
        g.box(x - 0.008, y - 0.195, 0.86, x + 0.008, y - 0.14, 1.36, flat("#f0ead8", 0.5))
        for k in (-1, 1):
            g.beam((x + k * 0.18, y, 1.34), (x + k * 0.27, y - 0.03, 0.92), 0.09, flat(c, 0.8))
    g.cyl(x, y, 1.38, 1.43, 0.17, skin, 0.06, 16)
    g.cyl(x, y, 1.43, 1.52, 0.055, skin, n=12)
    ball(g, x, y, 1.62, 0.1, skin, 12, 1.2)


def rail(g, y, z, fill, colors):
    """Drążek z ubraniami wiszącymi bokiem; po kilka takich samych obok siebie."""
    r, x, look, left = g.r, 0.13, 0, 0
    while x < 1.88:
        if left == 0:
            look, left = r.randrange(len(colors)), r.choice((2, 3, 4))
        left -= 1
        if fill >= 1 or r.random() > 0.6:
            h, m = 0.5 + 0.14 * (look % 3), flat(colors[look], 0.88)
            g.quad([(x, y - 0.2, z - 0.05), (x, y + 0.2, z - 0.05), (x, y + 0.22, z - h), (x, y - 0.22, z - h)], m)
            g.box(x - 0.018, y - 0.215, z - h, x + 0.018, y + 0.215, z - 0.1, m)
            g.box(x - 0.014, y - 0.15, z - 0.1, x + 0.014, y + 0.15, z - 0.05, m)
            g.beam((x, y, z - 0.05), (x, y, z + 0.02), 0.012, flat("#8d969b", 0.3, 0.8))
        x += 0.052


@shelf(2, 1)
def clothes(g, fill):
    """Ściana z wieszakami: gotowe zestawy przodem, niżej drążek pełen ubrań i półka ze złożonymi."""
    oak, steel = mat("wood", "#c39a66"), flat("#33393e", 0.35, 0.5)
    g.box(0.0, 0.88, 0, 2.0, 0.97, 2.05, flat("#efe9dd", 0.7))
    g.box(0.0, 0.84, 1.92, 2.0, 0.985, 2.12, flat(KEY, 0.45))
    g.box(0.72, 0.835, 1.97, 1.28, 0.84, 2.07, flat("#ffffff", 0.5))
    g.beam((0.05, 0.8, 1.84), (1.95, 0.8, 1.84), 0.03, steel)
    for k, (kind, c) in enumerate((("jacket", CLOTH[0]), ("shirt", CLOTH[2]), ("dress", CLOTH[1]), ("shirt", CLOTH[4]))):
        if fill >= 1 or (fill and k % 2 == 0):
            garment(g, 0.28 + k * 0.48, 0.76, 1.74, kind, c, 0.86)
    for x in (0.05, 1.92):
        g.box(x, 0.3, 0, x + 0.035, 0.335, 1.12, steel)
        g.beam((x + 0.017, 0.12, 0.02), (x + 0.017, 0.55, 0.02), 0.035, steel)
    g.beam((0.05, 0.32, 1.12), (1.95, 0.32, 1.12), 0.035, steel)
    if fill:
        rail(g, 0.32, 1.1, fill, CLOTH)
    g.box(0.04, 0.6, 0.0, 1.96, 0.9, 0.3, oak)
    for k in range(7):
        if fill:
            folded(g, 0.08 + k * 0.268, 0.64, 0.3, 5 if fill >= 1 else 2, [CLOTH[(k + q // 2) % 8] for q in range(5)])


def _dummies(g, fill):
    """Dwa manekiny, stolik ze złożonymi rzeczami i krótki drążek."""
    oak, steel = mat("wood", "#c39a66"), flat("#33393e", 0.35, 0.5)
    g.box(0.02, 0.05, 0, 1.98, 0.95, 0.06, flat("#efe9dd", 0.6))
    g.box(0.02, 0.04, 0, 1.98, 0.05, 0.06, flat(KEY, 0.45))
    if fill >= 1:
        dummy(g, 0.32, 0.42, "dress", CLOTH[1])
        dummy(g, 0.8, 0.5, "jacket", CLOTH[0], "#5a4a3a")
    else:
        dummy(g, 0.55, 0.45, "jacket", CLOTH[3])
    g.box(1.12, 0.14, 0.5, 1.94, 0.86, 0.56, oak)
    for x in (1.16, 1.85):
        for y in (0.18, 0.77):
            g.box(x, y, 0.06, x + 0.05, y + 0.05, 0.5, steel)
    g.box(1.14, 0.18, 0.24, 1.92, 0.82, 0.27, oak)
    for i in range(3):
        for j in range(2):
            n = (6 if fill >= 1 else 2) - (i + j) % 2
            folded(g, 1.15 + i * 0.262, 0.2 + j * 0.34, 0.56, n, [CLOTH[(i * 3 + j) % 8], CLOTH[(i * 3 + j) % 8], CLOTH[(i + j * 2 + 4) % 8]])
            if fill >= 1:
                folded(g, 1.17 + i * 0.255, 0.24 + j * 0.28, 0.27, 4, [CLOTH[(i + j * 3 + 1) % 8]], 0.22)


SHELVES["clothes~b"] = (2, 1, _dummies)


def shoe(g, x, y, z, s, c, sole, sg=-1, high=False):
    """But noskiem do klienta."""
    m, b = flat(c, 0.35), flat(sole, 0.6)
    for q, d in ((0.036, 0.0), (0.033, 0.055), (0.031, 0.11), (0.034, 0.17)):
        yy = y - sg * d * s
        g.cyl(x, yy, z, z + 0.016 * s, q * s, b, n=10)
        ball(g, x, yy, z + (0.016 + 0.02) * s, q * s * 0.95, m, 8, 0.95 + 5 * d)
    if high:
        g.cyl(x, y - sg * 0.155 * s, z + 0.05 * s, z + 0.19 * s, 0.035 * s, m, 0.042 * s, 12)
    g.cyl(x, y - sg * 0.155 * s, z + (0.19 if high else 0.075) * s, z + (0.2 if high else 0.09) * s, 0.03 * s, flat("#efe6d2", 0.8), n=10)


PAIRS = [("#6d4630", "#2b2320", False), ("#2b2728", "#3a3030", False), ("#e9ecec", "#c8322b", False), ("#9a5f38", "#d9b98a", True), ("#38598f", "#f4f4f0", False), ("#b8433f", "#2b2320", False)]


@shelf(2, 1)
def shoes(g, fill):
    """Buty: pary na podświetlonych półkach z obu stron, na dole pudełka."""
    def pair(x, y, z, k, sg):
        c, s, high = pick(k, PAIRS)
        if not high or z < 1.0:
            for d in (0.045, 0.135):
                shoe(g, x + d, y + (0.03 if sg < 0 else 0.24), z, 1.08, c, s, sg, high)
    rows = [
        lambda x0, x1, a, b, z, h, sg: facings(g, x0, x1, a, b, z, h, fill, sg, lambda x, y, k: [carton(g, x, y, z + q * 0.115, 0.3, 0.17, 0.11, pick(k, ["#c98a3c", "#efe8da", "#38598f", "#b8433f"]), "#f7f3ea", sg) for q in range(3)], 0.31),
        lambda x0, x1, a, b, z, h, sg: facings(g, x0, x1, a if sg < 0 else b - 0.27, a + 0.01 if sg < 0 else b - 0.26, z, h, fill, sg, lambda x, y, k: pair(x, y, z, k, sg), 0.2),
    ]
    gondola(g, 2, 1, (0.14, 0.58, 0.9, 1.2), fill, [rows[0], rows[1], rows[1], rows[1]], True, back="#f1ece2", steel="#b98f5e")
    for z in (0.86, 1.16):
        for y in (0.4, 0.58):
            g.box(0.06, y, z, 1.94, y + 0.02, z + 0.012, glow("#fff0d8", 3))


@machine(4, 2, 4)
def loom(g, t):
    """Krosno: stojak ze szpulami, naprężona osnowa i zwój gotowej tkaniny."""
    green, steel, dark = flat("#3f6f66", 0.45, 0.2), flat("#c3ccce", 0.28, 0.7), flat("#2f363b", 0.6)
    for y in (0.3, 0.95, 1.6):  # stojak ze szpulami
        g.box(0.08, y, 0, 0.14, y + 0.06, 1.75, steel)
    for i in range(6):
        z = 0.25 + i * 0.27
        g.beam((0.11, 0.3, z), (0.11, 1.66, z), 0.03, steel)
        for j in range(6):
            y = 0.4 + j * 0.23
            m = flat(WOOL[(i + j) % 3] if (i + j) % 4 else CLOTH[0], 0.95)
            g.cyl(0.3, y, z - 0.05, z + 0.13, 0.085, m, 0.055, 12)
            g.cyl(0.3, y, z + 0.13, z + 0.16, 0.02, flat("#c98a3c", 0.6), n=8)
    for y in (0.2, 1.7):  # rama krosna
        g.box(1.2, y, 0, 1.34, y + 0.12, 1.35, green)
        g.box(3.3, y, 0, 3.44, y + 0.12, 1.0, green)
        g.box(1.2, y, 0.82, 3.44, y + 0.12, 0.94, green)
        g.box(2.2, y, 0.9, 2.36, y + 0.12, 1.75, green)
    g.box(2.16, 0.2, 1.7, 2.4, 1.82, 1.88, green)
    g.box(2.15, 0.6, 1.74, 2.16, 1.4, 1.85, flat(KEY, 0.45))
    g.box(2.4, 0.6, 1.74, 2.41, 1.4, 1.85, flat(KEY, 0.45))
    thread = flat("#efe8da", 0.9)
    for k in range(24):  # osnowa
        y = 0.38 + k * 0.055
        up = 0.09 * (1 if k % 2 == int(t * 4) % 2 else -1)
        g.beam((0.4, 0.4 + (k % 6) * 0.23, 0.4 + (k // 4) * 0.22), (1.27, y, 1.12), 0.006, thread)
        g.beam((1.27, y, 1.12), (2.2, y, 1.08 + up), 0.008, thread)
        g.beam((2.2, y, 1.08 + up), (2.62, y, 1.02), 0.008, thread)
    for k in range(4):  # nicielnice
        x, d = 2.0 + k * 0.055, 0.09 * (1 if k % 2 == int(t * 4) % 2 else -1)
        g.box(x, 0.34, 0.86 + d, x + 0.016, 1.68, 0.89 + d, steel)
        g.box(x, 0.34, 1.32 + d, x + 0.016, 1.68, 1.35 + d, steel)
    b = 0.12 * math.sin(t * 2 * math.pi)
    g.box(2.48 + b, 0.34, 0.95, 2.53 + b, 1.68, 1.2, mat("wood", "#c39a66"))
    m = flat(CLOTH[0], 0.92)
    g.quad([(2.62, 0.38, 1.02), (2.62, 1.65, 1.02), (3.36, 1.65, 0.98), (3.36, 0.38, 0.98)][::-1], m)
    for k in range(5):
        g.box(2.66 + ((k + t) % 5) * 0.14, 0.38, 1.018, 2.7 + ((k + t) % 5) * 0.14, 1.65, 1.026, flat("#d9c07a", 0.9))
    for z, q, c in ((0.98, 0.07, steel), (0.42, 0.27, m)):  # wałek i zwój materiału
        disc(g, 3.38 if q < 0.1 else 3.62, 0.34, 1.7, z, q, c, 24)
    g.quad([(3.44, 0.38, 0.98), (3.44, 1.65, 0.98), (3.86, 1.65, 0.5), (3.86, 0.38, 0.5)][::-1], m)
    for y in (0.26, 1.72):
        g.box(3.56, y, 0, 3.68, y + 0.06, 0.5, dark)


@machine(2, 2, 4)
def sewing(g, t):
    """Stanowisko szycia: stół z maszyną, materiał, nici i manekin w trakcie przymiarki."""
    white, dark, oak, steel = flat("#f4f5f2", 0.3), flat("#2f363b", 0.6), mat("wood", "#c39a66"), flat("#8d969b", 0.3, 0.7)
    g.box(0.08, 0.55, 0.7, 1.5, 1.25, 0.75, oak)
    for x in (0.12, 1.4):
        for y in (0.6, 1.14):
            g.box(x, y, 0, x + 0.05, y + 0.05, 0.7, steel)
    g.box(0.2, 0.76, 0.75, 0.86, 1.02, 0.8, white)  # maszyna do szycia
    g.box(0.72, 0.8, 0.8, 0.86, 0.98, 1.08, white)
    g.box(0.24, 0.81, 1.02, 0.86, 0.97, 1.14, white)
    g.box(0.24, 0.82, 0.92, 0.34, 0.96, 1.04, white)
    g.box(0.4, 0.803, 1.045, 0.68, 0.81, 1.12, flat(KEY, 0.45))
    disc(g, 0.29, 0.79, 0.81, 1.0, 0.012, dark, 8)
    n = 0.035 * math.sin(t * 2 * math.pi)
    g.beam((0.29, 0.88, 0.84 + n), (0.29, 0.88, 0.94 + n), 0.014, steel)
    g.cyl(0.6, 0.89, 1.14, 1.24, 0.03, flat(CLOTH[1], 0.8), n=10)
    disc(g, 0.9, 0.86, 0.92, 1.0, 0.075, dark, 16)
    m = flat(CLOTH[3], 0.9)  # materiał spływa ze stołu
    g.quad([(0.12, 0.54, 0.806), (0.62, 0.54, 0.806), (0.62, 0.98, 0.806), (0.12, 0.98, 0.806)], m)
    for k in range(5):
        a, b = 0.12 + k * 0.1, 0.22 + k * 0.1
        d = 0.03 * (k % 2)
        g.quad([(a, 0.53 - d, 0.35), (b, 0.5 + d, 0.35), (b, 0.54, 0.806), (a, 0.54, 0.806)], m)
    folded(g, 1.06, 0.8, 0.75, 7, [CLOTH[0], CLOTH[0], CLOTH[2], CLOTH[1]], 0.34, 0.3)
    for k in range(4):
        g.cyl(1.05 + k * 0.1, 0.66, 0.75, 0.83, 0.03, flat(CLOTH[(k * 2 + 1) % 8], 0.8), n=10)
    g.beam((0.98, 1.2, 0.75), (0.98, 1.2, 1.35), 0.025, dark)  # lampa
    g.beam((0.98, 1.2, 1.35), (0.7, 1.0, 1.42), 0.025, dark)
    g.cyl(0.68, 0.98, 1.33, 1.42, 0.09, dark, 0.04, 14)
    g.cyl(0.68, 0.98, 1.322, 1.33, 0.08, glow("#fff0c8", 5), n=14)
    g.model("bar-stool", 0.5, 0.26, 0, 0.62)
    dummy(g, 1.74, 0.62, "dress", KEY)
    for k in range(5):  # bele tkanin pod ścianą
        disc(g, 0.28 + k * 0.31, 1.5, 1.95, 0.15, 0.14, flat(CLOTH[(k * 3 + 1) % 8], 0.9), 16, 0.03)
        if k < 4:
            disc(g, 0.44 + k * 0.31, 1.5, 1.95, 0.41, 0.14, flat(CLOTH[(k * 2) % 8], 0.9), 16, 0.03)


# --- kartony i palety -----------------------------------------------------------------------------
wares.BOXES.update({
    "meat": ((0.4, 0.38, 0.17), "#c8322b", "#ffffff"), "ham": ((0.4, 0.38, 0.17), "#8a5a36", "#f4e6c8"),
    "clothes": ((0.4, 0.38, 0.26), "#bd9460", "#38598f"), "shoes": ((0.27, 0.25, 0.13), "#efe8da", "#6d4630"),
})


def loose(p):
    def deco(fn):
        wares.LOOSE[p] = fn
        return fn
    return deco


@loose("wool")
def _bales(g, x0, y0, x1, y1, z, h):
    """Bele runa ściśnięte taśmą."""
    for q in range(max(1, round(h / 0.4))):
        zz, t = z + q * 0.4, 0.38
        g.box(x0 + 0.03, y0 + 0.03, zz, x1 - 0.03, y1 - 0.03, zz + t, flat(WOOL[q % 3], 0.95))
        for _ in range(60):
            u, v = g.r.uniform(x0 + 0.06, x1 - 0.06), g.r.uniform(y0 + 0.06, y1 - 0.06)
            ball(g, *g.r.choice(((u, y0 + 0.04, zz + g.r.uniform(0.06, t - 0.05)), (x1 - 0.04, v, zz + g.r.uniform(0.06, t - 0.05)), (u, v, zz + t - 0.02))), g.r.uniform(0.04, 0.07), flat(g.r.choice(WOOL), 0.95), 6)
        for u in (0.3, 0.68):
            x = x0 + (x1 - x0) * u
            g.box(x, y0 - 0.015, zz, x + 0.03, y1 + 0.015, zz + t + 0.03, flat("#3a4046", 0.6))


@loose("leather")
def _hides(g, x0, y0, x1, y1, z, h):
    """Skóry w stosie i w rulonach."""
    n = max(3, round(h * 0.6 / 0.035))
    for q in range(n):
        a, b, c = g.r.uniform(0, 0.05), g.r.uniform(0, 0.05), LEATHER[(q // 3) % 4]
        g.box(x0 + a, y0 + b, z + q * 0.035, x1 - b, y1 - a, z + q * 0.035 + 0.03, flat(c, 0.45))
    top = z + n * 0.035
    for k in range(3):
        roll(g, y0 + 0.14 + k * 0.22, x0 + 0.06, x1 - 0.06, top + 0.09, 0.09, flat(LEATHER[k], 0.45), flat("#c9a27a", 0.8), 14)


@loose("cloth")
def _rolls(g, x0, y0, x1, y1, z, h):
    """Bele tkanin ułożone jak kłody."""
    q = 0.095
    for j in range(max(1, int(h / (q * 1.75)))):
        for k in range(4 - j % 2):
            y = y0 + q + (k + (j % 2) / 2) * (y1 - y0 - 2 * q) / 3
            roll(g, y, x0 + 0.02 * (k % 2), x1 - 0.02 * (j % 2), z + q + j * q * 1.75, q, flat(CLOTH[(j * 3 + k * 2) % 8], 0.92), flat("#d9c39a", 0.8), 14)


MORE = ["wool", "leather", "cloth", "meat", "ham", "clothes", "shoes"]
for _p in MORE:
    store.STORE[f"pallet_{_p}"] = (1, 1, wares._pallet(_p))
    store.STORE[f"rack_{_p}"] = (2, 1, wares._rack(_p))
for _p in ("meat", "ham", "shoes"):
    SHELVES[f"{_p}~b"] = SHELVES[_p]


# --- obrazki do okien gry -------------------------------------------------------------------------
def _portrait(fn_name, name, rot, size):
    def draw(g):
        beast(g, name, 0, 0, rot, 0.15, -0.8, size, 0.0)
    draw.__name__ = fn_name
    return good(draw)


_portrait("pigs", "pig1", -20, 0.85)
_portrait("cattle", "beef1", -20, 0.62)


@good
def wool(g):  # noqa: F811
    beast(g, "sheep1", -0.1, 0.16, -20, 0.15, -0.8, 0.66, 0.0)
    for x, y, c in ((0.42, -0.2, "#f3eddf"), (0.2, -0.42, CLOTH[0])):
        ball(g, x, y, 0.13, 0.13, flat(c, 0.95), 18)
        for k in range(7):
            a = k * math.pi / 7
            g.beam((x + 0.132 * math.cos(a), y - 0.03, 0.13 + 0.132 * math.sin(a)), (x - 0.1 * math.cos(a), y - 0.12, 0.13 + 0.06 * math.sin(a)), 0.012, flat("#d9cfb8" if c != CLOTH[0] else "#2b4675", 0.95))


@good
def meat(g):  # noqa: F811
    g.box(-0.5, -0.32, 0, 0.5, 0.34, 0.05, mat("wood", "#c39a66"))
    steak(g, -0.2, -0.04, 0.05, 0.24, MEAT[0], True)
    steak(g, 0.24, 0.08, 0.05, 0.17, "#d98a7e")
    steak(g, 0.2, -0.18, 0.05, 0.12, MEAT[2])
    for k in range(5):
        ball(g, -0.42 + k * 0.05, 0.24 + 0.02 * (k % 2), 0.08, 0.035, flat("#4f8a3c", 0.8), 8)


@good
def ham(g):  # noqa: F811
    g.box(-0.55, -0.34, 0, 0.55, 0.36, 0.05, mat("wood", "#c39a66"))
    ball(g, -0.18, 0.08, 0.24, 0.24, flat("#a5502f", 0.35), 22, 0.8)
    g.beam((0.0, 0.08, 0.26), (0.2, 0.08, 0.36), 0.07, flat("#f2e8d6", 0.5))
    roll(g, -0.2, -0.4, 0.12, 0.12, 0.07, flat("#74301f", 0.4), flat("#c9574c", 0.5), 22)
    for k in range(5):
        g.cyl(0.2 + k * 0.05, -0.2 + 0.01 * k, 0.05 + k * 0.008, 0.062 + k * 0.008, 0.07, flat("#b0453c", 0.5), n=20)
    for k in range(3):
        ball(g, 0.36, 0.06 + k * 0.1, 0.09, 0.05, flat("#8e3a26", 0.35), 14, 0.9)


@good
def leather(g):  # noqa: F811
    for q in range(5):
        g.box(-0.46 + 0.02 * (q % 2), -0.1, q * 0.05, 0.3 - 0.02 * (q % 3), 0.4, q * 0.05 + 0.042, flat(LEATHER[q % 3], 0.4))
    for k, y in enumerate((-0.24, 0.1)):
        roll(g, y, -0.3, 0.46, 0.1 if k == 0 else 0.35, 0.1, flat(LEATHER[k], 0.4), flat("#c9a27a", 0.8), 24)


@good
def cloth(g):  # noqa: F811
    for x, y, z, c in ((0, -0.24, 0.13, 0), (0, 0.04, 0.13, 1), (0, 0.32, 0.13, 3), (0.03, -0.1, 0.36, 2), (0.03, 0.18, 0.36, 5)):
        roll(g, y, x - 0.46, x + 0.42, z, 0.13, flat(CLOTH[c], 0.92), flat("#d9c39a", 0.8), 26)
    g.quad([(-0.1, -0.36, 0.14), (0.3, -0.36, 0.14), (0.34, -0.56, 0.01), (-0.14, -0.56, 0.01)][::-1], flat(CLOTH[0], 0.92))


@good
def clothes(g):  # noqa: F811
    garment(g, -0.24, 0.1, 0.98, "jacket", CLOTH[0], 1.15, 0.1)
    garment(g, 0.36, 0.02, 0.98, "dress", CLOTH[1], 1.05, 0.1)
    g.beam((-0.62, 0.12, 1.12), (0.72, 0.12, 1.12), 0.03, flat("#33393e", 0.35, 0.5))
    folded(g, -0.42, -0.36, 0, 4, [CLOTH[2], CLOTH[3], CLOTH[4], CLOTH[0]], 0.4, 0.3)


@good
def shoes(g):  # noqa: F811
    g.box(-0.02, 0.0, 0, 0.52, 0.34, 0.2, flat("#efe8da", 0.7))
    g.box(-0.03, -0.01, 0.17, 0.53, 0.35, 0.22, flat("#6d4630", 0.7))
    for x in (-0.36, -0.16):
        shoe(g, x, -0.24, 0, 2.4, "#9a5f38", "#2b2320", -1, True)
    for x in (0.16, 0.36):
        shoe(g, x, -0.34, 0, 2.1, "#e9ecec", "#c8322b")
