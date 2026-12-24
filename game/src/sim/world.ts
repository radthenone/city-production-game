// Geometria świata z layout.json: sieć dróg, trasy ciężarówek i pętla kolejowa.
import type { SiteId } from './config';

export type Cell = [number, number];
export interface Layout {
  tile: number;
  bounds: [number, number, number, number];
  roadEdges: [number, number, number, number][];
  rail: { x0: number; x1: number; y0: number; y1: number; r: number };
  sites: Record<SiteId, { name: string; gate: Cell; pick: [number, number, number, number, number]; rail: number | null }>;
  growth: { model: string; x: number; y: number; rot: number; pop: number }[];
  emitters: { site: SiteId; x: number; y: number; z: number; size: number }[];
}
export interface Pose {
  x: number;
  y: number;
  heading: number; // radiany, 0 = wschód
}

/** Łamana z szybkim odczytem położenia po przebytej drodze. */
export class Path {
  readonly length: number;
  private readonly acc: number[] = [0];

  constructor(readonly pts: [number, number][]) {
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1]!;
      const [bx, by] = pts[i]!;
      this.acc.push(this.acc[i - 1]! + Math.hypot(bx - ax, by - ay));
    }
    this.length = this.acc[this.acc.length - 1]!;
  }

  at(s: number): Pose {
    const d = Math.min(Math.max(s, 0), this.length);
    let lo = 0;
    let hi = this.acc.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (this.acc[mid]! <= d) lo = mid;
      else hi = mid;
    }
    const [ax, ay] = this.pts[lo]!;
    const [bx, by] = this.pts[hi] ?? this.pts[lo]!;
    const seg = this.acc[hi]! - this.acc[lo]!;
    const t = seg > 0 ? (d - this.acc[lo]!) / seg : 0;
    return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t, heading: Math.atan2(by - ay, bx - ax) };
  }
}

const LANE = 1.5;
const key = (c: Cell) => `${c[0]},${c[1]}`;

export class World {
  readonly neighbours = new Map<string, Cell[]>();
  readonly railLength: number;
  private readonly cache = new Map<string, Path>();

  constructor(readonly layout: Layout) {
    for (const [a, b, c, d] of layout.roadEdges) {
      this.link([a, b], [c, d]);
      this.link([c, d], [a, b]);
    }
    const { x0, x1, y0, y1, r } = layout.rail;
    this.railLength = 2 * (x1 - x0 - 2 * r) + 2 * (y1 - y0 - 2 * r) + 2 * Math.PI * r;
  }

  private link(from: Cell, to: Cell) {
    const list = this.neighbours.get(key(from)) ?? [];
    list.push(to);
    this.neighbours.set(key(from), list);
  }

  /** Najkrótsza droga po polach (BFS). */
  route(from: Cell, to: Cell): Cell[] {
    const prev = new Map<string, Cell | null>([[key(from), null]]);
    const queue: Cell[] = [from];
    for (const c of queue) {
      if (c[0] === to[0] && c[1] === to[1]) break;
      for (const n of this.neighbours.get(key(c)) ?? []) {
        if (!prev.has(key(n))) {
          prev.set(key(n), c);
          queue.push(n);
        }
      }
    }
    if (!prev.has(key(to))) throw new Error(`Brak drogi ${key(from)} -> ${key(to)}`);
    const out: Cell[] = [];
    for (let c: Cell | null = to; c; c = prev.get(key(c)) ?? null) out.unshift(c);
    return out;
  }

  /** Tor jazdy prawym pasem przez podane pola, z łukami na skrzyżowaniach. */
  lanePath(cells: Cell[], closed = false): Path {
    const T = this.layout.tile;
    const pts: [number, number][] = [];
    const n = cells.length;
    const dir = (i: number): Cell => {
      const a = cells[((i % n) + n) % n]!;
      const b = cells[(i + 1) % n]!;
      return [b[0] - a[0], b[1] - a[1]];
    };
    for (let i = 0; i < n; i++) {
      const [cx, cy] = [cells[i]![0] * T, cells[i]![1] * T];
      const din = closed || i > 0 ? dir(i - 1) : null;
      const dout = closed || i < n - 1 ? dir(i) : null;
      const entry = (d: Cell): [number, number] => [cx - d[0] * (T / 2) + d[1] * LANE, cy - d[1] * (T / 2) - d[0] * LANE];
      const exit = (d: Cell): [number, number] => [cx + d[0] * (T / 2) + d[1] * LANE, cy + d[1] * (T / 2) - d[0] * LANE];
      if (din && dout) {
        const a = entry(din);
        const b = exit(dout);
        pts.push(a);
        if (din[0] !== dout[0] || din[1] !== dout[1]) {
          // punkt przecięcia pasów jako środek krzywej Béziera
          const m: [number, number] = [cx + (din[1] + dout[1]) * LANE, cy - (din[0] + dout[0]) * LANE];
          for (let k = 1; k < 6; k++) {
            const t = k / 6;
            const u = 1 - t;
            pts.push([u * u * a[0] + 2 * u * t * m[0] + t * t * b[0], u * u * a[1] + 2 * u * t * m[1] + t * t * b[1]]);
          }
        }
      } else if (din) {
        pts.push(entry(din), [cx + din[1] * LANE, cy - din[0] * LANE]);
      } else if (dout) {
        // zawrotka na placu: z pasa wjazdowego na wyjazdowy
        for (let k = 0; k <= 6; k++) {
          const a = (k / 6) * Math.PI;
          const side = -Math.cos(a) * LANE;
          const back = Math.sin(a) * 2.2;
          pts.push([cx - dout[0] * back + dout[1] * side, cy - dout[1] * back - dout[0] * side]);
        }
        pts.push(exit(dout));
      }
    }
    if (closed && pts.length) pts.push(pts[0]!);
    return new Path(pts.filter((p, i) => i === 0 || Math.hypot(p[0] - pts[i - 1]![0], p[1] - pts[i - 1]![1]) > 1e-6));
  }

  /** Trasa ciężarówki między bramami dwóch zakładów. */
  truckPath(from: SiteId, to: SiteId): Path {
    const k = `${from}>${to}`;
    let p = this.cache.get(k);
    if (!p) {
      p = this.lanePath(this.route(this.layout.sites[from].gate, this.layout.sites[to].gate));
      this.cache.set(k, p);
    }
    return p;
  }

  /** Położenie na pętli kolejowej; ruch przeciwnie do wskazówek zegara. */
  railAt(dist: number): Pose {
    const { x0, x1, y0, y1, r } = this.layout.rail;
    const h = y1 - y0 - 2 * r;
    const w = x1 - x0 - 2 * r;
    const q = (Math.PI / 2) * r;
    let s = ((dist % this.railLength) + this.railLength) % this.railLength;
    const sides: [number, number, number, number, number, number][] = [
      // długość odcinka, start x, start y, kierunek, środek łuku x, y
      [h, x1, y0 + r, Math.PI / 2, x1 - r, y1 - r],
      [w, x1 - r, y1, Math.PI, x0 + r, y1 - r],
      [h, x0, y1 - r, (3 * Math.PI) / 2, x0 + r, y0 + r],
      [w, x0 + r, y0, 2 * Math.PI, x1 - r, y0 + r],
    ];
    for (const [len, sx, sy, dir, ox, oy] of sides) {
      if (s <= len) return { x: sx + Math.cos(dir) * s, y: sy + Math.sin(dir) * s, heading: dir };
      s -= len;
      if (s <= q) {
        const a = dir - Math.PI / 2 + s / r;
        return { x: ox + r * Math.cos(a), y: oy + r * Math.sin(a), heading: a + Math.PI / 2 };
      }
      s -= q;
    }
    return this.railAt(0);
  }
}
