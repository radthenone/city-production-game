"""Klocki do realistycznych budynków: materiały proceduralne, elewacje z oknami, dachy, wyposażenie dachu.

Wszystko w metrach. Działka zaczyna się w (0, 0); front budynku patrzy na -Y, bok na +X
(te dwie ściany widzi kamera izometryczna). UV ścian też są w metrach: u wzdłuż ściany, v w górę.
"""
import math
import random

import bpy

T = 12.0  # bok pola mapy w metrach


def lin(h):
    out = []
    for k in (1, 3, 5):
        c = int(h[k:k + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


# --- materiały ---------------------------------------------------------------
class Nodes:
    """Skrót do składania węzłów materiału."""

    def __init__(self, name):
        self.m = bpy.data.materials.new(name)
        self.m.use_nodes = True
        self.t = self.m.node_tree
        self.bsdf = self.t.nodes["Principled BSDF"]

    def add(self, kind, inputs=None, **props):
        n = self.t.nodes.new(kind)
        for k, v in props.items():
            setattr(n, k, v)
        for k, v in (inputs or {}).items():
            self.put(n.inputs[k], v)
        return n

    def put(self, sock, v):
        if hasattr(v, "is_output"):
            self.t.links.new(v, sock)
        else:
            sock.default_value = v

    def set(self, **kw):
        for k, v in kw.items():
            self.put(self.bsdf.inputs[k.replace("_", " ")], v)

    def uv(self, sx=1.0, sy=1.0):
        u = self.add("ShaderNodeUVMap", uv_map="UVMap").outputs[0]
        return self.add("ShaderNodeMapping", {"Vector": u, "Scale": (sx, sy, 1)}).outputs[0]

    def noise(self, vec, scale, detail=4.0, lo=0.0, hi=1.0):
        n = self.add("ShaderNodeTexNoise", {"Vector": vec, "Scale": scale, "Detail": detail}).outputs[0]
        return self.add("ShaderNodeMapRange", {"Value": n, "From Min": 0.3, "From Max": 0.7, "To Min": lo, "To Max": hi}).outputs[0]

    def pos(self):
        return self.add("ShaderNodeNewGeometry").outputs["Position"]

    def mul(self, color, value):
        c = self.add("ShaderNodeCombineColor", {0: value, 1: value, 2: value}).outputs[0]
        return self.mix("MULTIPLY", 1.0, color, c)

    def mix(self, blend, fac, a, b):
        n = self.add("ShaderNodeMix", data_type="RGBA", blend_type=blend)
        self.put(n.inputs[0], fac)
        self.put(n.inputs[6], a)
        self.put(n.inputs[7], b)
        return n.outputs[2]

    def bump(self, height, dist, strength=1.0):
        return self.add("ShaderNodeBump", {"Height": height, "Distance": dist, "Strength": strength}).outputs[0]

    def weather(self, color, streaks=0.18, dirt=0.35):
        """Zacieki z góry na dół, plamy i ciemniejszy pas przy ziemi."""
        spots = self.noise(self.pos(), 0.25, 5, 0.86, 1.06)
        run = self.noise(self.uv(1.6, 0.06), 1.0, 3, 1 - streaks, 1.03)
        z = self.add("ShaderNodeSeparateXYZ", {0: self.pos()}).outputs[2]
        low = self.add("ShaderNodeMapRange", {"Value": z, "From Min": 0.0, "From Max": 2.2, "To Min": 1 - dirt, "To Max": 1.0}).outputs[0]
        return self.mul(self.mul(self.mul(color, spots), run), low)


_mats = {}


def mat(kind, color="#ffffff", *extra):
    key = (kind, color, *extra)
    if key not in _mats:
        n = Nodes("_".join(map(str, key)))
        MATERIALS[kind](n, lin(color), *extra)
        _mats[key] = n.m
    return _mats[key]


def _plaster(n, c):
    n.set(Base_Color=n.weather(c), Roughness=0.9, Normal=n.bump(n.noise(n.pos(), 6), 0.02))


def _brick(n, c, mortar="#a59a8c"):
    dark = tuple(v * 0.62 for v in c[:3]) + (1,)
    b = n.add("ShaderNodeTexBrick", {"Vector": n.uv(), "Color1": c, "Color2": dark, "Mortar": lin(mortar), "Scale": 1.0,
                                     "Mortar Size": 0.012, "Brick Width": 0.32, "Row Height": 0.11, "Bias": -0.1})
    n.set(Base_Color=n.weather(b.outputs[0], 0.12), Roughness=0.88, Normal=n.bump(b.outputs[1], -0.01))


def _concrete(n, c, w=3.0, h=3.0):
    """Beton z podziałem na płyty."""
    b = n.add("ShaderNodeTexBrick", {"Vector": n.uv(), "Color1": c, "Color2": tuple(v * 0.93 for v in c[:3]) + (1,), "Mortar": tuple(v * 0.35 for v in c[:3]) + (1,),
                                     "Scale": 1.0, "Mortar Size": 0.03, "Brick Width": w, "Row Height": h}, offset=0.0)
    n.set(Base_Color=n.weather(b.outputs[0], 0.28), Roughness=0.85)


def _stone(n, c):
    b = n.add("ShaderNodeTexBrick", {"Vector": n.uv(), "Color1": c, "Color2": tuple(v * 0.85 for v in c[:3]) + (1,), "Mortar": tuple(v * 0.5 for v in c[:3]) + (1,),
                                     "Scale": 1.0, "Mortar Size": 0.02, "Brick Width": 1.1, "Row Height": 0.5})
    n.set(Base_Color=n.weather(b.outputs[0], 0.2), Roughness=0.8, Normal=n.bump(b.outputs[1], -0.02))


def _siding(n, c):
    w = n.add("ShaderNodeTexWave", {"Vector": n.uv(), "Scale": 0.8, "Distortion": 0.0}, bands_direction="Y", wave_profile="SAW").outputs[1]
    n.set(Base_Color=n.weather(c, 0.08, 0.2), Roughness=0.7, Normal=n.bump(w, 0.05))


def _wood(n, c):
    g = n.noise(n.uv(7, 0.5), 1.0, 4, 0.65, 1.15)
    n.set(Base_Color=n.mul(c, g), Roughness=0.75)


def _tiles(n, c):
    """Dachówka: rzędy z cieniem i losowym odcieniem."""
    b = n.add("ShaderNodeTexBrick", {"Vector": n.uv(), "Color1": c, "Color2": tuple(v * 0.6 for v in c[:3]) + (1,), "Mortar": tuple(v * 0.22 for v in c[:3]) + (1,),
                                     "Scale": 1.0, "Mortar Size": 0.035, "Brick Width": 0.32, "Row Height": 0.36})
    w = n.add("ShaderNodeTexWave", {"Vector": n.uv(), "Scale": 0.88, "Distortion": 0.0}, bands_direction="Y", wave_profile="SAW").outputs[1]
    moss = n.noise(n.pos(), 0.5, 5, 0.8, 1.1)
    n.set(Base_Color=n.mul(b.outputs[0], moss), Roughness=0.8, Normal=n.bump(w, 0.08))


def _seam(n, c, step=0.5):
    """Blacha na rąbek / trapezowa."""
    w = n.add("ShaderNodeTexWave", {"Vector": n.uv(), "Scale": 0.314 / step, "Distortion": 0.0}, bands_direction="X").outputs[1]
    rust = n.noise(n.uv(0.5, 0.12), 1.0, 5, 0.78, 1.06)
    n.set(Base_Color=n.mul(c, rust), Roughness=0.42, Metallic=0.35, Normal=n.bump(w, 0.06))


def _bitumen(n, c):
    n.set(Base_Color=n.mul(n.mul(c, n.noise(n.pos(), 0.3, 6, 0.75, 1.15)), n.noise(n.pos(), 9, 2, 0.88, 1.1)), Roughness=0.95)


def _pave(n, c, size=0.6):
    b = n.add("ShaderNodeTexBrick", {"Vector": n.uv(), "Color1": c, "Color2": tuple(v * 0.86 for v in c[:3]) + (1,), "Mortar": tuple(v * 0.55 for v in c[:3]) + (1,),
                                     "Scale": 1.0, "Mortar Size": 0.018, "Brick Width": size, "Row Height": size}, offset=0.5)
    n.set(Base_Color=n.mul(b.outputs[0], n.noise(n.pos(), 0.3, 5, 0.82, 1.08)), Roughness=0.9)


def _asphalt(n, c):
    n.set(Base_Color=n.mul(n.mul(c, n.noise(n.pos(), 0.22, 6, 0.8, 1.15)), n.noise(n.pos(), 14, 2, 0.85, 1.15)), Roughness=0.92)


def _grass(n, c):
    big = n.noise(n.pos(), 0.35, 5)
    fine = n.noise(n.pos(), 7, 3, 0.55, 1.35)
    dry = tuple(min(1, a * b) for a, b in zip(c[:3], (1.55, 1.15, 1.0))) + (1,)
    n.set(Base_Color=n.mul(n.mix("MIX", big, c, dry), fine), Roughness=1.0, Specular_IOR_Level=0.1)


def _soil(n, c):
    n.set(Base_Color=n.mul(n.mul(c, n.noise(n.pos(), 0.3, 6, 0.65, 1.2)), n.noise(n.pos(), 4, 5, 0.65, 1.3)), Roughness=1.0,
          Normal=n.bump(n.noise(n.pos(), 2.5, 6), 0.25))


def _flat(n, c, rough=0.6, metal=0.0):
    n.set(Base_Color=c, Roughness=rough, Metallic=metal)


def _water(n, c):
    n.set(Base_Color=c, Roughness=0.08, Normal=n.bump(n.noise(n.pos(), 1.5, 3), 0.05))


def _glass(n, c, v=0):
    """Okno: ciemne wnętrze, czasem zasłona, z domieszką odbitego nieba u góry szyby."""
    sky = n.noise(n.pos(), 0.12, 3)
    top = n.mix("MIX", sky, c, lin(["#5f7f97", "#46647c", "#8fa9ba"][v % 3]))
    n.set(Base_Color=top, Roughness=0.08, Specular_IOR_Level=0.8)


def _curtain(n, c, sky="#a9c6da"):
    """Szklana elewacja wieżowca: chmury i niebo odbite w pasach."""
    s = n.noise(n.pos(), 0.035, 5)
    pane = n.add("ShaderNodeTexBrick", {"Vector": n.uv(), "Color1": (1, 1, 1, 1), "Color2": (0.55, 0.6, 0.66, 1), "Mortar": (1, 1, 1, 1), "Scale": 1.0,
                                        "Mortar Size": 0.0, "Brick Width": 1.5, "Row Height": 3.6}, offset=0.0).outputs[0]
    col = n.mix("MIX", s, c, lin(sky))
    n.set(Base_Color=n.mix("MULTIPLY", 0.55, col, pane), Roughness=0.1, Specular_IOR_Level=0.9, Metallic=0.25)


def _vcol(n, c):
    n.set(Base_Color=n.add("ShaderNodeVertexColor", layer_name="Color").outputs[0], Roughness=0.55)


MATERIALS = dict(plaster=_plaster, brick=_brick, concrete=_concrete, stone=_stone, siding=_siding, wood=_wood, tiles=_tiles, seam=_seam, bitumen=_bitumen,
                 pave=_pave, asphalt=_asphalt, grass=_grass, soil=_soil, flat=_flat, water=_water, glass=_glass, curtain=_curtain, vcol=_vcol)

WINDOWS = [("glass", "#1b242c", 0), ("glass", "#222d36", 1), ("glass", "#141b21", 0), ("glass", "#2b3a45", 2), ("flat", "#c9bfa8", 0.6), ("flat", "#9a9388", 0.6)]
WEIGHTS = [5, 4, 4, 3, 1.2, 1]


# --- siatka -------------------------------------------------------------------
class Mesh:
    def __init__(self, seed=0):
        self.v, self.f, self.uv, self.mi, self.mats = [], [], [], [], []
        self.r = random.Random(seed)
        self.turn = 0  # 1 = obrazek działki obróconej frontem w prawo
        self.extra = []  # (nazwa modelu, x, y, z, obrót, skala, barwa)

    def quad(self, p, m, uv=None):
        """Czworokąt (lub wielokąt) z UV w metrach, liczonym od pierwszej krawędzi."""
        if m not in self.mats:
            self.mats.append(m)
        n = len(self.v)
        self.v += p
        self.f.append(tuple(range(n, n + len(p))))
        self.mi.append(self.mats.index(m))
        if uv is None:
            a, b = p[0], p[1]
            e = [b[k] - a[k] for k in range(3)]
            L = math.sqrt(sum(x * x for x in e)) or 1
            e = [x / L for x in e]
            uv = []
            for q in p:
                d = [q[k] - a[k] for k in range(3)]
                along = sum(x * y for x, y in zip(d, e))
                off = [d[k] - along * e[k] for k in range(3)]
                uv.append((along, math.sqrt(sum(x * x for x in off))))
        self.uv += uv

    def rect(self, x0, y0, x1, y1, z, m):
        self.quad([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], m, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)])

    def box(self, x0, y0, z0, x1, y1, z1, m, top=None):
        self.rect(x0, y0, x1, y1, z1, top or m)
        c = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
        for k in range(4):
            (ax, ay), (bx, by) = c[k], c[(k + 1) % 4]
            self.quad([(ax, ay, z0), (bx, by, z0), (bx, by, z1), (ax, ay, z1)], m)

    def cyl(self, x, y, z0, z1, r0, m, r1=None, n=20, top=None):
        r1 = r0 if r1 is None else r1
        c = [(math.cos(2 * math.pi * k / n), math.sin(2 * math.pi * k / n)) for k in range(n)]
        step = 2 * math.pi * r0 / n
        for k in range(n):
            a, b = c[k], c[(k + 1) % n]
            self.quad([(x + a[0] * r0, y + a[1] * r0, z0), (x + b[0] * r0, y + b[1] * r0, z0), (x + b[0] * r1, y + b[1] * r1, z1), (x + a[0] * r1, y + a[1] * r1, z1)], m,
                      [(k * step, 0), (k * step + step, 0), (k * step + step, z1 - z0), (k * step, z1 - z0)])
        if r1 > 0.01:
            self.quad([(x + a[0] * r1, y + a[1] * r1, z1) for a in c], top or m)

    def beam(self, p, q, w, m):
        """Belka kwadratowa w x w między punktami."""
        d = [q[k] - p[k] for k in range(3)]
        L = math.sqrt(sum(x * x for x in d)) or 1
        d = [x / L for x in d]
        up = (0, 0, 1) if abs(d[2]) < 0.9 else (1, 0, 0)
        s = (d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0])
        sl = math.sqrt(sum(x * x for x in s))
        s = [x / sl * w / 2 for x in s]
        t = [(s[1] * d[2] - s[2] * d[1]), (s[2] * d[0] - s[0] * d[2]), (s[0] * d[1] - s[1] * d[0])]
        off = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
        A = [tuple(p[k] + a * s[k] + b * t[k] for k in range(3)) for a, b in off]
        B = [tuple(q[k] + a * s[k] + b * t[k] for k in range(3)) for a, b in off]
        for k in range(4):
            j = (k + 1) % 4
            self.quad([A[k], A[j], B[j], B[k]], m)
        self.quad(B, m)

    def rail(self, x0, y0, x1, y1, z, h=1.0, m=None, step=1.5):
        """Balustrada: poręcz i słupki."""
        m = m or mat("flat", "#3a3d40", 0.5)
        L = math.hypot(x1 - x0, y1 - y0)
        n = max(1, round(L / step))
        for k in range(n + 1):
            x, y = x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n
            self.beam((x, y, z), (x, y, z + h), 0.06, m)
        for zz in (z + h, z + h / 2):
            self.beam((x0, y0, zz), (x1, y1, zz), 0.07, m)

    def model(self, name, x, y, rot=0.0, scale=1.0, z=0.0, tint=None):
        self.extra.append((name, x, y, z, rot, scale, tint))

    def build(self, name, coll):
        # powtórzone ściany (słupki w narożnikach) dawałyby czarne plamy
        seen, keep = set(), []
        for i, f in enumerate(self.f):
            key = frozenset((round(x, 3), round(y, 3), round(z, 3)) for x, y, z in (self.v[j] for j in f))
            if key not in seen:
                seen.add(key)
                keep.append(i)
        self.uv = [self.uv[j] for i in keep for j in self.f[i]]
        self.f, self.mi = [self.f[i] for i in keep], [self.mi[i] for i in keep]
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], self.f)
        lay = me.uv_layers.new(name="UVMap")
        lay.data.foreach_set("uv", [c for p in self.uv for c in p])
        for m in self.mats:
            me.materials.append(m)
        me.polygons.foreach_set("material_index", self.mi)
        me.update()
        ob = bpy.data.objects.new(name, me)
        coll.objects.link(ob)
        return ob


# --- elewacje -------------------------------------------------------------------
SIDES = {"S": ((0, 0), (1, 0), (0, -1)), "E": ((1, 0), (0, 1), (1, 0)), "N": ((1, 1), (-1, 0), (0, 1)), "W": ((0, 1), (0, -1), (-1, 0))}


class Wall:
    """Jedna ściana prostopadłościanu we współrzędnych (u wzdłuż, z w górę, n na zewnątrz)."""

    def __init__(self, g, box, side):
        x0, y0, x1, y1 = box
        o, self.d, self.n = SIDES[side]
        self.g, self.side = g, side
        self.ox, self.oy = x0 + o[0] * (x1 - x0), y0 + o[1] * (y1 - y0)
        self.w = (x1 - x0) if side in "SN" else (y1 - y0)

    def p(self, u, z, out=0.0):
        return (self.ox + self.d[0] * u + self.n[0] * out, self.oy + self.d[1] * u + self.n[1] * out, z)

    def quad(self, u0, z0, u1, z1, m, out=0.0):
        self.g.quad([self.p(u0, z0, out), self.p(u1, z0, out), self.p(u1, z1, out), self.p(u0, z1, out)], m, [(u0, z0), (u1, z0), (u1, z1), (u0, z1)])

    def slab(self, u0, z0, u1, z1, out, m, base=0.0):
        """Wystająca płyta: gzyms, parapet, balkon, szyld."""
        P = self.p
        self.quad(u0, z0, u1, z1, m, out)
        self.g.quad([P(u0, z1, out), P(u1, z1, out), P(u1, z1, base), P(u0, z1, base)], m)
        self.g.quad([P(u0, z0, base), P(u1, z0, base), P(u1, z0, out), P(u0, z0, out)], m)
        self.g.quad([P(u0, z0, base), P(u0, z0, out), P(u0, z1, out), P(u0, z1, base)], m)
        self.g.quad([P(u1, z0, out), P(u1, z0, base), P(u1, z1, base), P(u1, z1, out)], m)

    def hole(self, u0, z0, u1, z1, a0, b0, a1, b1, m, depth, reveal=None):
        """Pole ściany (u0..u1, z0..z1) z otworem (a0..a1, b0..b1) i głębokim ościeżem."""
        if a0 > u0: self.quad(u0, z0, a0, z1, m)
        if u1 > a1: self.quad(a1, z0, u1, z1, m)
        if b0 > z0: self.quad(a0, z0, a1, b0, m)
        if z1 > b1: self.quad(a0, b1, a1, z1, m)
        r, P = reveal or m, self.p
        self.g.quad([P(a0, b0), P(a1, b0), P(a1, b0, -depth), P(a0, b0, -depth)], r)
        self.g.quad([P(a0, b1, -depth), P(a1, b1, -depth), P(a1, b1), P(a0, b1)], r)
        self.g.quad([P(a0, b0), P(a0, b0, -depth), P(a0, b1, -depth), P(a0, b1)], r)
        self.g.quad([P(a1, b0, -depth), P(a1, b0), P(a1, b1), P(a1, b1, -depth)], r)

    def pane(self, a0, b0, a1, b1, depth, frame, cols=2, rows=1, glass=None):
        """Szyba z ramą i szprosami, cofnięta o `depth`."""
        g = glass or mat(*self.g.r.choices(WINDOWS, WEIGHTS)[0])
        self.quad(a0, b0, a1, b1, g, -depth)
        t = 0.09
        for k in range(cols + 1):
            u = a0 + (a1 - a0 - t) * k / cols
            self.quad(u, b0, u + t, b1, frame, -depth + 0.04)
        for k in range(rows + 1):
            z = b0 + (b1 - b0 - t) * k / rows
            self.quad(a0, z, a1, z + t, frame, -depth + 0.05)

    def windows(self, z0, fh, floors, bay, wall, frame, win=(1.3, 1.6), sill=0.9, depth=0.22, cols=2, rows=1, trim=None, lintel=False,
                balcony=None, skip=None, margin=0.0):
        """Regularna siatka okien. `balcony(piętro, oś)` mówi, gdzie balkon; `skip` gdzie sama ściana."""
        n = max(1, round((self.w - 2 * margin) / bay))
        bw = (self.w - 2 * margin) / n
        if margin:
            self.quad(0, z0, margin, z0 + fh * floors, wall)
            self.quad(self.w - margin, z0, self.w, z0 + fh * floors, wall)
        ww = min(win[0], bw - 0.3)
        for f in range(floors):
            z = z0 + f * fh
            for k in range(n):
                u = margin + k * bw
                if skip and skip(f, k, n):
                    self.quad(u, z, u + bw, z + fh, wall)
                    continue
                c = u + bw / 2
                bal = balcony and balcony(f, k, n)
                s, h, w2 = (0.12, 2.25, ww * 1.25) if bal else (sill, win[1], ww)
                w2 = min(w2, bw - 0.25)
                self.hole(u, z, u + bw, z + fh, c - w2 / 2, z + s, c + w2 / 2, z + s + h, wall, depth, trim)
                self.pane(c - w2 / 2, z + s, c + w2 / 2, z + s + h, depth, frame, cols, rows)
                if trim and not bal:
                    self.slab(c - w2 / 2 - 0.12, z + s - 0.12, c + w2 / 2 + 0.12, z + s, 0.12, trim)
                if trim and lintel:
                    self.slab(c - w2 / 2 - 0.15, z + s + h, c + w2 / 2 + 0.15, z + s + h + 0.22, 0.1, trim)
                if bal:
                    self.balcony(u + 0.12, z, u + bw - 0.12, bal if isinstance(bal, tuple) else ("rail", 1.3))

    def balcony(self, u0, z, u1, spec):
        kind, out = spec[0], spec[1]
        slab = mat("concrete", "#b9b6ae", 9.0, 9.0)
        self.slab(u0, z - 0.1, u1, z + 0.08, out, slab)
        if kind == "rail":
            m = mat("flat", "#2f3337", 0.5)
            n = max(2, int((u1 - u0) / 0.3))
            for k in range(n + 1):
                u = u0 + (u1 - u0 - 0.04) * k / n
                self.quad(u, z + 0.08, u + 0.05, z + 1.05, m, out - 0.03)
            self.slab(u0, z + 1.0, u1, z + 1.08, out, m, out - 0.08)
            for u in (u0 + 0.02, u1 - 0.02):
                self.g.quad([self.p(u, z + 0.98), self.p(u, z + 0.98, out), self.p(u, z + 1.08, out), self.p(u, z + 1.08)], m)
        else:  # pełna płyta albo szkło
            m = mat(*spec[2])
            self.slab(u0, z, u1, z + 1.05, out, m, out - 0.08)
            for u in (u0, u1):
                self.g.quad([self.p(u, z), self.p(u, z, out), self.p(u, z + 1.05, out), self.p(u, z + 1.05)], m)
        if self.g.r.random() < 0.35:  # donice, suszarka
            c = self.g.r.uniform(u0 + 0.3, u1 - 0.7)
            self.slab(c, z + 1.0, c + 0.5, z + 1.3, out + 0.12, mat("flat", self.g.r.choice(["#3f6b32", "#a03c3c", "#d8d3c8", "#4d6f8f"]), 0.9), out - 0.05)

    def ribbon(self, z0, fh, floors, wall, frame, glass, sill=0.9, h=1.9, mull=1.5, depth=0.18, margin=0.4):
        """Ciągłe pasy okien biurowca."""
        for f in range(floors):
            z = z0 + f * fh
            self.hole(0, z, self.w, z + fh, margin, z + sill, self.w - margin, z + sill + h, wall, depth)
            n = max(1, round((self.w - 2 * margin) / mull))
            for k in range(n):
                a = margin + (self.w - 2 * margin) * k / n
                self.pane(a, z + sill, a + (self.w - 2 * margin) / n, z + sill + h, depth, frame, 1, 1, glass if self.g.r.random() < 0.7 else None)

    def curtain(self, z0, z1, glass, frame, fh=3.6, mull=1.5, fin=0.12, band=None):
        """Szklana ściana z pionowymi żebrami i pasami stropów."""
        self.quad(0, z0, self.w, z1, glass)
        n = max(1, round(self.w / mull))
        for k in range(n + 1):
            u = min(self.w - 0.1, max(0, self.w * k / n - 0.05))
            self.slab(u, z0, u + 0.1, z1, fin, frame)
        for f in range(int(round((z1 - z0) / fh)) + 1):
            z = min(z1 - 0.3, z0 + f * fh)
            self.slab(0, z, self.w, z + (0.7 if band else 0.16), 0.06, band or frame)

    def shop(self, z0, h, colors, frame="#2a2d30", bay=4.0, awning=0.6, wall=None):
        """Parter z witrynami, szyldami i markizami."""
        fr = mat("flat", frame, 0.5)
        wall = wall or mat("stone", "#8d867b")
        n = max(1, round(self.w / bay))
        bw = self.w / n
        r = self.g.r
        for k in range(n):
            u = k * bw
            col = r.choice(colors)
            self.hole(u, z0, u + bw, z0 + h, u + 0.3, z0 + 0.35, u + bw - 0.3, z0 + h - 0.95, wall, 0.3, fr)
            self.pane(u + 0.3, z0 + 0.35, u + bw - 0.3, z0 + h - 0.95, 0.3, fr, 3, 1, mat("glass", r.choice(["#3c4a52", "#54493a", "#2f3b45"]), 2))
            self.slab(u + 0.25, z0 + h - 0.85, u + bw - 0.25, z0 + h - 0.2, 0.18, mat("flat", col, 0.5))
            self.slab(u + bw * 0.25, z0 + h - 0.65, u + bw * 0.75, z0 + h - 0.42, 0.22, mat("flat", "#efe9dc", 0.5))
            if r.random() < awning:
                P, a, z = self.p, col, z0 + h - 0.95
                m1, m2 = mat("flat", a, 0.8), mat("flat", "#ece6da", 0.8)
                s = max(4, int((bw - 0.5) / 0.45))
                for j in range(s):
                    a0 = u + 0.25 + (bw - 0.5) * j / s
                    a1 = u + 0.25 + (bw - 0.5) * (j + 1) / s
                    self.g.quad([P(a0, z - 0.6, 1.5), P(a1, z - 0.6, 1.5), P(a1, z, 0.1), P(a0, z, 0.1)], m1 if j % 2 else m2)


def walls(g, box, z0, fn, sides="SENW"):
    for s in sides:
        fn(Wall(g, box, s))


def cornice(g, box, z, m, out=0.4, h=0.5):
    x0, y0, x1, y1 = box
    g.box(x0 - out, y0 - out, z, x1 + out, y1 + out, z + h * 0.5, m)
    g.box(x0 - out * 0.55, y0 - out * 0.55, z - h * 0.5, x1 + out * 0.55, y1 + out * 0.55, z, m)


# --- dachy ------------------------------------------------------------------------
def flat_roof(g, box, z, wall, parapet=0.9, floor=None, cap=None):
    x0, y0, x1, y1 = box
    t = 0.3
    g.rect(x0, y0, x1, y1, z + 0.02, floor or mat("bitumen", g.r.choice(["#77756f", "#8b8880", "#5f605e", "#9a958a"])))
    cap = cap or mat("flat", "#b8b4aa", 0.7)
    for a in ((x0, y0, x1, y0 + t), (x0, y1 - t, x1, y1), (x0, y0 + t, x0 + t, y1 - t), (x1 - t, y0 + t, x1, y1 - t)):
        g.box(a[0], a[1], z, a[2], a[3], z + parapet, wall)
        g.box(a[0], a[1], z + parapet, a[2], a[3], z + parapet + 0.08, cap)


def gable(g, box, z, h, roof, wall, axis="x", over=0.5):
    """Dach dwuspadowy; kalenica wzdłuż `axis`."""
    x0, y0, x1, y1 = box
    if axis == "x":
        c, k = (y0 + y1) / 2, h / ((y1 - y0) / 2)
        lo = z - over * k
        g.quad([(x0 - over, y0 - over, lo), (x1 + over, y0 - over, lo), (x1 + over, c, z + h), (x0 - over, c, z + h)], roof)
        g.quad([(x1 + over, y1 + over, lo), (x0 - over, y1 + over, lo), (x0 - over, c, z + h), (x1 + over, c, z + h)], roof)
        for x in (x0, x1):
            g.quad([(x, y0, z), (x, y1, z), (x, c, z + h - 0.05)], wall)
        b = mat("flat", "#d9d3c6", 0.7)
        for x in (x0 - over, x1 + over):
            g.beam((x, y0 - over, lo - 0.1), (x, c, z + h - 0.1), 0.2, b)
            g.beam((x, y1 + over, lo - 0.1), (x, c, z + h - 0.1), 0.2, b)
    else:
        c, k = (x0 + x1) / 2, h / ((x1 - x0) / 2)
        lo = z - over * k
        g.quad([(x1 + over, y0 - over, lo), (x1 + over, y1 + over, lo), (c, y1 + over, z + h), (c, y0 - over, z + h)], roof)
        g.quad([(x0 - over, y1 + over, lo), (x0 - over, y0 - over, lo), (c, y0 - over, z + h), (c, y1 + over, z + h)], roof)
        for y in (y0, y1):
            g.quad([(x0, y, z), (x1, y, z), (c, y, z + h - 0.05)], wall)
        b = mat("flat", "#d9d3c6", 0.7)
        for y in (y0 - over, y1 + over):
            g.beam((x0 - over, y, lo - 0.1), (c, y, z + h - 0.1), 0.2, b)
            g.beam((x1 + over, y, lo - 0.1), (c, y, z + h - 0.1), 0.2, b)


def hip(g, box, z, h, roof, over=0.5):
    x0, y0, x1, y1 = box[0] - over, box[1] - over, box[2] + over, box[3] + over
    w, d = x1 - x0, y1 - y0
    if w >= d:
        a, b = (x0 + d / 2, (y0 + y1) / 2, z + h), (x1 - d / 2, (y0 + y1) / 2, z + h)
        g.quad([(x0, y0, z), (x1, y0, z), b, a], roof)
        g.quad([(x1, y1, z), (x0, y1, z), a, b], roof)
        g.quad([(x1, y0, z), (x1, y1, z), b], roof)
        g.quad([(x0, y1, z), (x0, y0, z), a], roof)
    else:
        a, b = ((x0 + x1) / 2, y0 + w / 2, z + h), ((x0 + x1) / 2, y1 - w / 2, z + h)
        g.quad([(x1, y0, z), (x1, y1, z), b, a], roof)
        g.quad([(x0, y1, z), (x0, y0, z), a, b], roof)
        g.quad([(x0, y0, z), (x1, y0, z), a], roof)
        g.quad([(x1, y1, z), (x0, y1, z), b], roof)
    g.box(x0, y0, z - 0.15, x1, y1, z, mat("flat", "#d9d3c6", 0.7))


def chimney(g, x, y, z0, z1, w=0.8, color="#8a4a38"):
    g.box(x - w / 2, y - w / 2, z0, x + w / 2, y + w / 2, z1, mat("brick", color))
    g.box(x - w / 2 - 0.1, y - w / 2 - 0.1, z1, x + w / 2 + 0.1, y + w / 2 + 0.1, z1 + 0.15, mat("flat", "#9a948a", 0.8))


def rooftop(g, box, z, density=1.0, big=False):
    """Klimatyzatory, kanały, nadbudówka windy, świetliki, anteny."""
    x0, y0, x1, y1 = box[0] + 1, box[1] + 1, box[2] - 1, box[3] - 1
    r = g.r
    met, dark = mat("seam", "#b4b8ba", 0.4), mat("flat", "#34383b", 0.7)
    used = []

    def spot(w, d):
        for _ in range(25):
            if x1 - x0 < w or y1 - y0 < d:
                return None
            x, y = r.uniform(x0, x1 - w), r.uniform(y0, y1 - d)
            if all(x + w + 0.4 < a or a + aw + 0.4 < x or y + d + 0.4 < b or b + bd + 0.4 < y for a, b, aw, bd in used):
                used.append((x, y, w, d))
                return x, y
        return None

    area = (x1 - x0) * (y1 - y0)
    if area > 45:
        w, d, h = (6, 5, 4.2) if big else (3.4, 3, 2.7)
        p = spot(w, d)
        if p:
            wall = mat("plaster", r.choice(["#c4bfb4", "#a9a7a1", "#8f8d88"]))
            g.box(p[0], p[1], z, p[0] + w, p[1] + d, z + h, wall, mat("bitumen", "#6d6c68"))
            g.quad([(p[0] + 0.5, p[1] - 0.02, z), (p[0] + 1.5, p[1] - 0.02, z), (p[0] + 1.5, p[1] - 0.02, z + 2.1), (p[0] + 0.5, p[1] - 0.02, z + 2.1)], dark)
            if r.random() < 0.6:
                g.beam((p[0] + w / 2, p[1] + d / 2, z + h), (p[0] + w / 2, p[1] + d / 2, z + h + r.uniform(3, 7)), 0.12, dark)
    for _ in range(int(min(16, area / 22 * density))):
        k = r.random()
        if k < 0.55:
            w, d, h = r.choice([(1.4, 1.2, 1.1), (2.2, 1.4, 1.3), (2.8, 1.8, 1.6)])
            p = spot(w, d)
            if p:
                g.box(p[0], p[1], z + 0.2, p[0] + w, p[1] + d, z + 0.2 + h, met)
                g.cyl(p[0] + w / 2, p[1] + d / 2, z + 0.2 + h, z + 0.32 + h, min(w, d) * 0.36, dark, n=12)
        elif k < 0.75:
            p = spot(0.6, 0.6)
            if p:
                g.cyl(p[0] + 0.3, p[1] + 0.3, z, z + 0.9, 0.25, met, n=10)
        elif k < 0.9:
            L = r.uniform(3, 7)
            p = spot(L, 0.7)
            if p:
                g.box(p[0], p[1], z + 0.35, p[0] + L, p[1] + 0.6, z + 0.9, met)
        else:
            p = spot(1.6, 1.6)
            if p:
                g.box(p[0], p[1], z, p[0] + 1.6, p[1] + 1.6, z + 0.4, mat("flat", "#d5d8d8", 0.4), mat("glass", "#5a7487", 2))


# --- teren działki -------------------------------------------------------------------
def lot(g, w, d, kind="grass"):
    m = {"grass": lambda: mat("grass", "#4b622f"), "pave": lambda: mat("pave", "#a8a196"), "asphalt": lambda: mat("asphalt", "#56575a"),
         "concrete": lambda: mat("concrete", "#a5a29a", 4.0, 4.0), "soil": lambda: mat("soil", "#6b5338"), "gravel": lambda: mat("soil", "#8b8376")}[kind]()
    e = 0.06  # zakładka, żeby między sąsiednimi działkami nie było szpary
    g.rect(-e, -e, w * T + e, d * T + e, 0.0, m)


def tree(g, x, y, h=6.0, kind=None):
    g.model("@" + (kind or g.r.choice(["oak", "maple", "linden", "birch"])), x, y, g.r.uniform(0, 360), h)


def bush(g, x, y, h=1.2):
    g.model("@bush", x, y, g.r.uniform(0, 360), h)


def hedge(g, x0, y0, x1, y1, h=1.1):
    L = math.hypot(x1 - x0, y1 - y0)
    n = max(1, int(L / 0.9))
    for k in range(n + 1):
        bush(g, x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n, h * g.r.uniform(0.9, 1.15))


def fence(g, x0, y0, x1, y1, h=1.0, color="#e6e1d6", step=0.35):
    m = mat("flat", color, 0.8)
    L = math.hypot(x1 - x0, y1 - y0)
    n = max(1, int(L / step))
    for k in range(n + 1):
        x, y = x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n
        g.beam((x, y, 0), (x, y, h), 0.12, m)
    for z in (h * 0.35, h * 0.8):
        g.beam((x0, y0, z), (x1, y1, z), 0.08, m)


CARS = ["family-crossover-suv", "compact-hatchback", "family-minivan", "town-car", "station-wagon-70s", "suburban-pickup-truck"]
PAINTS = ["#b9bcc0", "#e4e4e2", "#24272b", "#7f1d1d", "#1f3f6b", "#4c5358", "#87643a", "#2f5a45", "#c9b48a"]


def car(g, x, y, rot, name=None):
    g.model(name or g.r.choice(CARS), x, y, rot, 1.0, 0.03, g.r.choice(PAINTS))


def gate_x(g, w):
    """Środek wjazdu z ulicy na froncie działki; generator mapy stawia drogę przy tym samym polu."""
    return (w - (w >> 1) - 0.5) * T if g.turn else ((w >> 1) + 0.5) * T


def driveway(g, w, lane=4.6, x0=1.0, x1=None, wide=2.3):
    """Wjazd z drogi i pas, na którym staje ciężarówka; `lane` musi się zgadzać z LANES w view/drive.ts."""
    x, asp, edge = gate_x(g, w), mat("asphalt", "#5d5c59"), mat("flat", "#b9b6aa", 0.8)
    x1 = w * T - 1.0 if x1 is None else x1
    y0, y1 = lane - wide, lane + wide
    g.rect(x0 - 0.18, y0 - 0.18, x1 + 0.18, y1 + 0.18, 0.012, edge)
    g.rect(x - 3.78, -0.06, x + 3.78, y0, 0.013, edge)
    g.rect(x0, y0, x1, y1, 0.02, asp)
    g.rect(x - 3.6, -0.06, x + 3.6, y0 + 0.1, 0.021, asp)
    line = mat("flat", "#d5d3c8", 0.8)
    for i in range(6):  # linia zatrzymania przed drogą
        g.rect(x - 3.2 + i * 0.55, 0.9, x - 2.9 + i * 0.55, 1.2, 0.03, line)
    for s in (1, -1):  # koperta na miejsce rozładunku
        a = x + s * 4.4
        b = max(x0 + 0.5, min(x1 - 0.5, x + s * 15.5))
        if (b - a) * s < 9:
            continue
        for y in (y0 + 0.15, y1 - 0.27):
            g.rect(min(a, b), y, max(a, b), y + 0.12, 0.03, line)
        g.rect(b - 0.06, y0 + 0.15, b + 0.06, y1 - 0.15, 0.03, line)


def parking(g, x0, y0, x1, y1, fill=0.6, row="x"):
    """Asfaltowy parking z liniami i autami."""
    g.rect(x0, y0, x1, y1, 0.02, mat("asphalt", "#55565a"))
    white = mat("flat", "#d9d9d4", 0.8)
    along = (x1 - x0) if row == "x" else (y1 - y0)
    n = int(along / 2.7)
    for k in range(n + 1):
        a = k * 2.7 + 0.1
        if row == "x":
            g.rect(x0 + a, y0, x0 + a + 0.12, min(y1, y0 + 5), 0.035, white)
            if k < n and g.r.random() < fill:
                car(g, x0 + a + 1.4, y0 + 2.6, g.r.choice([0, 180]))
        else:
            g.rect(x0, y0 + a, min(x1, x0 + 5), y0 + a + 0.12, 0.035, white)
            if k < n and g.r.random() < fill:
                car(g, x0 + 2.6, y0 + a + 1.4, g.r.choice([90, 270]))
