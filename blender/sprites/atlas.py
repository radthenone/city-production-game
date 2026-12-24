"""Wspólne części pakowania obrazków w atlasy."""
import numpy as np
from PIL import Image


class Atlas:
    """Pakowanie metodą linii horyzontu (skyline), warstwa po warstwie."""

    def __init__(self, size, pad):
        self.size, self.pad, self.layers, self.sky = size, pad, [], []

    def add(self, img):
        w, h = img.shape[1] + self.pad, img.shape[0] + self.pad
        assert w <= self.size and h <= self.size, (w, h)
        for i, sky in enumerate(self.sky):
            p = self._fit(sky, w, h)
            if p:
                return self._put(i, p, img, w, h)
        self.layers.append(np.zeros((self.size, self.size, img.shape[2]), np.uint8))
        self.sky.append([(0, 0, self.size)])
        return self._put(len(self.layers) - 1, (0, 0), img, w, h)

    def _fit(self, sky, w, h):
        best = None
        for i, (x, _, _) in enumerate(sky):
            if x + w > self.size:
                break
            y, left, j = 0, w, i
            while left > 0:
                y = max(y, sky[j][1])
                left -= sky[j][2]
                j += 1
            if y + h <= self.size and (best is None or y < best[1]):
                best = (x, y)
        return best

    def _put(self, i, p, img, w, h):
        x, y = p
        self.layers[i][y:y + img.shape[0], x:x + img.shape[1]] = img
        out = []
        for sx, sy, sw in self.sky[i]:
            if sx + sw <= x or sx >= x + w:
                out.append((sx, sy, sw))
                continue
            if sx < x:
                out.append((sx, sy, x - sx))
            if sx + sw > x + w:
                out.append((x + w, sy, sx + sw - x - w))
        out.append((x, y + h, w))
        out.sort()
        merged = [out[0]]
        for s in out[1:]:
            a = merged[-1]
            if a[1] == s[1] and a[0] + a[2] == s[0]:
                merged[-1] = (a[0], a[1], a[2] + s[2])
            else:
                merged.append(s)
        self.sky[i] = merged
        return i, x, y


def crop(img, floor=6):
    """Usuwa szum w kanale alfa i przycina do zawartości."""
    a = img[..., 3]
    img[a < floor] = 0
    ys, xs = np.where(a >= floor)
    if not len(xs):
        return img[:1, :1], 0, 0
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    return img[y0:y1, x0:x1], int(x0), int(y0)


def load(path):
    return np.array(Image.open(path).convert("RGBA"))
