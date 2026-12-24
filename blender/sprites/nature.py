"""Drzewa i krzewy: pień z gałęziami i tysiące małych liści, więc korona nie wygląda jak kula."""
import math
import random

import bpy
from kit import Nodes, lin

KINDS = {  # wysokość wzorca zawsze 1; kolory liści, kształt korony, liczba kęp
    "oak": dict(leaf=["#3f5a22", "#4d6b28", "#5c7a30", "#34501f"], crown=(0.42, 0.36), base=0.24, clumps=34, leaves=120, size=0.040),
    "maple": dict(leaf=["#55702a", "#668336", "#4a6526", "#7a8c3c"], crown=(0.33, 0.40), base=0.22, clumps=30, leaves=120, size=0.038),
    "linden": dict(leaf=["#48692b", "#587c33", "#3d5c26", "#6a8a3c"], crown=(0.28, 0.42), base=0.2, clumps=28, leaves=120, size=0.034),
    "birch": dict(leaf=["#6d8a3e", "#7d9848", "#5e7b35", "#8fa552"], crown=(0.23, 0.42), base=0.22, clumps=30, leaves=80, size=0.028, bark="#d9d6cc"),
    "autumn": dict(leaf=["#a8622a", "#c07c30", "#8f4a22", "#b8953c"], crown=(0.33, 0.38), base=0.22, clumps=30, leaves=110, size=0.038),
    "spruce": dict(leaf=["#3f6238", "#4a7042", "#385832", "#567c49"], conifer=0.24, bark="#5a4636"),
    "pine": dict(leaf=["#4c6f3f", "#587d49", "#426338", "#668a4b"], crown=(0.2, 0.2), base=0.55, clumps=18, leaves=130, size=0.026, bark="#8a5a3c"),
    "bush": dict(leaf=["#476428", "#557430", "#3b5723"], crown=(0.62, 0.5), base=0.0, clumps=14, leaves=90, size=0.10),
}
_mats, _meshes = {}, {}


def leaf_mat():
    if "leaf" not in _mats:
        n = Nodes("leaf")
        c = n.add("ShaderNodeVertexColor", layer_name="Color").outputs[0]
        n.set(Base_Color=c, Roughness=0.6, Specular_IOR_Level=0.25)
        tr = n.add("ShaderNodeBsdfTranslucent", {0: c}).outputs[0]
        mix = n.add("ShaderNodeMixShader", {0: 0.35, 1: n.bsdf.outputs[0], 2: tr}).outputs[0]
        n.t.links.new(mix, n.t.nodes["Material Output"].inputs[0])
        _mats["leaf"] = n.m
    return _mats["leaf"]


def _vec(r):
    while True:
        v = [r.uniform(-1, 1) for _ in range(3)]
        L = math.sqrt(sum(x * x for x in v))
        if 0.05 < L <= 1:
            return [x / L for x in v]


def tree_mesh(kind, variant):
    key = (kind, variant)
    if key in _meshes:
        return _meshes[key]
    k, r = KINDS[kind], random.Random(f"{kind}{variant}")
    v, f, col = [], [], []
    leaf = [lin(c) for c in k["leaf"]]
    bark = lin(k.get("bark", "#5b4a3a"))

    def branch(a, b, ra, rb, n=6):
        i = len(v)
        for p, rr in ((a, ra), (b, rb)):
            for j in range(n):
                t = 2 * math.pi * j / n
                v.append((p[0] + math.cos(t) * rr, p[1] + math.sin(t) * rr, p[2]))
        for j in range(n):
            f.append((i + j, i + (j + 1) % n, i + n + (j + 1) % n, i + n + j))
            col.append(bark)

    def card(p, s, nrm, shade):
        a = _vec(r)
        t = [a[1] * nrm[2] - a[2] * nrm[1], a[2] * nrm[0] - a[0] * nrm[2], a[0] * nrm[1] - a[1] * nrm[0]]
        L = math.sqrt(sum(x * x for x in t)) or 1
        t = [x / L * s for x in t]
        q = [nrm[1] * t[2] - nrm[2] * t[1], nrm[2] * t[0] - nrm[0] * t[2], nrm[0] * t[1] - nrm[1] * t[0]]
        i = len(v)
        for x, y in ((-1, 0), (0, -0.55), (1, 0), (0, 0.55)):
            v.append(tuple(p[m] + t[m] * x + q[m] * y for m in range(3)))
        f.append((i, i + 1, i + 2, i + 3))
        c = r.choice(leaf)
        col.append(tuple(min(1, x * shade) for x in c[:3]) + (1,))

    if "conifer" in k:
        branch((0, 0, 0), (0, 0, 0.98), 0.022, 0.003)
        rows = 17
        for i in range(rows):
            t = i / (rows - 1)
            z, rad = 0.1 + 0.87 * t, k["conifer"] * (1 - t) ** 0.85 + 0.012
            arms = max(5, int(13 * (1 - t) + 4))
            spin = r.uniform(0, 7)
            for a in range(arms):
                ang = spin + 2 * math.pi * a / arms + r.uniform(-0.2, 0.2)
                L = rad * r.uniform(0.75, 1.1)
                for s in range(int(5 + 26 * (1 - t))):
                    d = r.random() ** 0.7
                    side = r.uniform(-0.22, 0.22) * (1.15 - d) * L
                    p = (math.cos(ang) * d * L - math.sin(ang) * side, math.sin(ang) * d * L + math.cos(ang) * side, z - d * L * 0.42 + r.uniform(-0.008, 0.008))
                    card(p, 0.02, (r.uniform(-0.5, 0.5), r.uniform(-0.5, 0.5), 1), 0.6 + 0.6 * d)
    else:
        rad, half = k["crown"]
        base = k["base"]
        cz = 1 - half
        if base:
            branch((0, 0, 0), (r.uniform(-0.02, 0.02), r.uniform(-0.02, 0.02), base + half * 0.5), 0.028, 0.014, 8)
        for _ in range(k["clumps"]):
            d = _vec(r)
            q = r.random() ** 0.45
            c = (d[0] * rad * q * 0.8, d[1] * rad * q * 0.8, cz + d[2] * half * q * 0.78)
            if c[2] < base:
                c = (c[0], c[1], base + r.uniform(0, 0.08))
            if base:
                branch((0, 0, min(c[2], base + 0.05)), c, 0.010, 0.004, 4)
            cr = rad * r.uniform(0.28, 0.46)
            for _ in range(k["leaves"]):
                n = _vec(r)
                m = r.random() ** 0.3
                p = (c[0] + n[0] * cr * m, c[1] + n[1] * cr * m, max(0.01, c[2] + n[2] * cr * m * 0.8))
                tilt = [n[0] + r.uniform(-0.7, 0.7), n[1] + r.uniform(-0.7, 0.7), n[2] + r.uniform(-0.4, 0.9)]
                L = math.sqrt(sum(x * x for x in tilt)) or 1
                card(p, k["size"] * r.uniform(0.6, 1.1), [x / L for x in tilt], 0.75 + 0.45 * m * (0.6 + 0.4 * n[2]))
    me = bpy.data.meshes.new(f"{kind}{variant}")
    me.from_pydata(v, [], f)
    a = me.color_attributes.new("Color", "FLOAT_COLOR", "CORNER")
    a.data.foreach_set("color", [x for face, c in zip(f, col) for _ in face for x in c])
    me.materials.append(leaf_mat())
    _meshes[key] = me
    return me
