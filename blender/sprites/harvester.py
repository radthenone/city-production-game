"""Czerwony kombajn zbożowy: ten sam na mapie i na polu za podwórzem farmy."""
import math

from kit import mat


def combine(g):
    """Czerwony kombajn zbożowy z hederem szerokim na 6 m."""
    red, dark, yel, grey = (mat("flat", c, 0.45) for c in ("#b3211b", "#24282a", "#e0b43a", "#9aa1a4"))
    gl, rub, rim = mat("flat", "#2a3a44", 0.15), mat("flat", "#1b1b1b", 0.9), mat("flat", "#e8c34a", 0.5)

    def wheel(x, y, r, w):
        n = 18
        c = [(y + math.cos(2 * math.pi * i / n) * r, r + math.sin(2 * math.pi * i / n) * r) for i in range(n)]
        for i in range(n):
            a, b = c[i], c[(i + 1) % n]
            g.quad([(x, *a), (x + w, *a), (x + w, *b), (x, *b)], rub)
        for xx in (x, x + w):
            g.quad([(xx, *p) for p in c], rub)
            g.quad([(xx + (0.02 if xx > x else -0.02), y + (p[0] - y) * 0.55, r + (p[1] - r) * 0.55) for p in c], rim)
    wheel(-1.75, -0.9, 0.95, 0.65)
    wheel(1.1, -0.9, 0.95, 0.65)
    wheel(-1.45, 3.0, 0.6, 0.4)
    wheel(1.05, 3.0, 0.6, 0.4)
    g.box(-1.35, -1.6, 0.9, 1.35, 3.9, 2.5, red)
    g.box(-1.38, 0.2, 1.5, 1.38, 3.2, 2.1, mat("flat", "#8f1712", 0.5))
    g.box(-1.5, -0.3, 2.5, 1.5, 2.2, 3.35, red, mat("flat", "#c9a24a", 0.9))  # zbiornik pełen ziarna
    g.box(-1.2, 2.4, 2.5, 1.2, 3.8, 2.9, dark)
    g.quad([(-1.3, 3.9, 0.9), (1.3, 3.9, 0.9), (1.2, 4.6, 1.3), (-1.2, 4.6, 1.3)], dark)
    g.quad([(-1.2, 4.6, 1.3), (1.2, 4.6, 1.3), (1.3, 3.9, 2.5), (-1.3, 3.9, 2.5)], red)
    g.box(-1.0, -2.2, 1.7, 1.0, -0.5, 3.5, gl, red)  # kabina
    g.box(-1.1, -2.35, 3.5, 1.1, -0.4, 3.65, red)
    for x in (-1.0, 0.92):
        g.beam((x + 0.04, -2.2, 1.7), (x + 0.04, -2.2, 3.5), 0.09, red)
    g.beam((1.5, 1.6, 3.2), (1.9, 3.8, 3.3), 0.32, red)  # rura wyładowcza złożona do tyłu
    g.cyl(0.8, 3.0, 2.9, 3.7, 0.09, grey, n=8)
    g.quad([(-0.7, -1.6, 1.0), (0.7, -1.6, 1.0), (0.8, -3.0, 0.3), (-0.8, -3.0, 0.3)], red)
    g.quad([(-0.7, -1.6, 1.7), (0.7, -1.6, 1.7), (0.8, -3.0, 1.0), (-0.8, -3.0, 1.0)], red)
    g.box(-3.05, -3.6, 0.15, 3.05, -3.0, 0.35, dark)
    g.box(-3.05, -3.1, 0.15, 3.05, -2.95, 1.15, red)
    for x in (-3.1, 3.0):
        g.box(x, -4.3, 0.1, x + 0.1, -2.95, 0.95, red)
    n = 6
    for i in range(n):  # nagarniacz
        a = 2 * math.pi * i / n + 0.3
        y, z = -3.85 + math.cos(a) * 0.5, 0.95 + math.sin(a) * 0.5
        g.beam((-2.95, y, z), (2.95, y, z), 0.07, yel)
        for x in (-2.9, -1.0, 1.0, 2.9):
            g.beam((x, -3.85, 0.95), (x, y, z), 0.05, yel)
    for s in (-1, 1):
        g.beam((s * 3.0, -3.0, 1.1), (s * 3.0, -3.85, 0.95), 0.08, dark)
