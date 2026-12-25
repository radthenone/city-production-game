// Drogi i tory: szukanie trasy po polach i gładki tor jazdy prawym pasem.
export type Cell = [number, number];
export const TILE = 12; // metry
export const DIRS: readonly Cell[] = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // bity 1, 2, 4, 8

export interface Pose {
  x: number;
  y: number;
  heading: number; // radiany, 0 = +x, rośnie ku +y
}

/** Łamana z szybkim odczytem położenia po przebytej drodze; ujemna droga przedłuża początek w tył. */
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
    const d = Math.min(s, this.length);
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

/** Tor jazdy prawą stroną przez środki pól, z łukami na zakrętach; `lane` to odsunięcie od osi w metrach. */
export function lanePath(cells: Cell[], lane: number): Path {
  const H = TILE / 2;
  const pts: [number, number][] = [];
  const n = cells.length;
  const dir = (i: number): Cell => [cells[i + 1]![0] - cells[i]![0], cells[i + 1]![1] - cells[i]![1]];
  for (let i = 0; i < n; i++) {
    const cx = cells[i]![0] * TILE + H;
    const cy = cells[i]![1] * TILE + H;
    const din = i > 0 ? dir(i - 1) : null;
    const dout = i < n - 1 ? dir(i) : null;
    // prawa strona kierunku (dx, dy) przy osi y w dół to (-dy, dx)
    const p = (d: Cell, along: number): [number, number] => [cx + d[0] * along - d[1] * lane, cy + d[1] * along + d[0] * lane];
    if (din && dout) {
      const a = p(din, -H);
      const b = p(dout, H);
      pts.push(a);
      if (din[0] !== dout[0] || din[1] !== dout[1]) {
        const m: [number, number] = [cx - (din[1] + dout[1]) * lane, cy + (din[0] + dout[0]) * lane];
        for (let k = 1; k < 8; k++) {
          const t = k / 8;
          const u = 1 - t;
          pts.push([u * u * a[0] + 2 * u * t * m[0] + t * t * b[0], u * u * a[1] + 2 * u * t * m[1] + t * t * b[1]]);
        }
      }
    } else if (din) pts.push(p(din, -H), p(din, 0));
    else if (dout) pts.push(p(dout, 0), p(dout, H));
  }
  return new Path(pts.filter((q, i) => i === 0 || Math.hypot(q[0] - pts[i - 1]![0], q[1] - pts[i - 1]![1]) > 1e-6));
}

/** Kopiec z priorytetem na tablicach liczb. */
class Heap {
  private k: number[] = [];
  private v: number[] = [];

  get size(): number {
    return this.k.length;
  }

  push(key: number, val: number): void {
    let i = this.k.length;
    this.k.push(key);
    this.v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.k[p]! <= key) break;
      this.k[i] = this.k[p]!;
      this.v[i] = this.v[p]!;
      i = p;
    }
    this.k[i] = key;
    this.v[i] = val;
  }

  pop(): number {
    const top = this.v[0]!;
    const key = this.k.pop()!;
    const val = this.v.pop()!;
    const n = this.k.length;
    if (n) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && this.k[c + 1]! < this.k[c]!) c++;
        if (this.k[c]! >= key) break;
        this.k[i] = this.k[c]!;
        this.v[i] = this.v[c]!;
        i = c;
      }
      this.k[i] = key;
      this.v[i] = val;
    }
    return top;
  }
}

export interface Search {
  n: number;
  /** Koszt wjazdu na pole z danego kierunku; Infinity = nie wolno. `straight` = pole trzeba przejechać na wprost. */
  cost: (x: number, y: number, dir: number) => number;
  straight: (x: number, y: number) => boolean;
  turn: number;
  startDir?: number;
  /** Jak mocno szukanie ciągnie do podpowiedzianego celu. */
  pull?: number;
}

// Bufory wspólne dla kolejnych poszukiwań: na dużej mapie samo ich zerowanie trwałoby dłużej niż szukanie.
let dist = new Float32Array(0);
let prev = new Int32Array(0);
let done = new Uint8Array(0);

/** Najtańsza trasa z pola na dowolne pole spełniające `goal` (stan = pole i kierunek). */
export function findPath(o: Search, from: Cell, goal: (x: number, y: number, dir: number) => boolean, hint?: Cell): Cell[] | null {
  let found: Cell[] | null = null;
  explore(o, from, (x, y, d, trace) => goal(x, y, d) && !!(found = trace()), hint);
  return found;
}

/** Rozchodzi się po polach od najtańszych; `visit` dostaje każde osiągnięte pole i kończy szukanie, zwracając true. */
function explore(o: Search, from: Cell, visit: (x: number, y: number, dir: number, trace: (each?: (q: number) => void) => Cell[]) => boolean, hint?: Cell): void {
  const { n } = o;
  if (dist.length < n * n * 4) {
    dist = new Float32Array(n * n * 4).fill(Infinity);
    prev = new Int32Array(n * n * 4).fill(-1);
    done = new Uint8Array(n * n * 4);
  }
  const touched: number[] = [];
  const heap = new Heap();
  const pull = o.pull ?? 0.25;
  const h = (x: number, y: number) => (hint ? (Math.abs(x - hint[0]) + Math.abs(y - hint[1])) * pull : 0);
  for (let d = 0; d < 4; d++) {
    if (o.startDir !== undefined && d !== o.startDir) continue;
    const s = (from[1] * n + from[0]) * 4 + d;
    dist[s] = 0;
    touched.push(s);
    heap.push(h(from[0], from[1]), s);
  }
  let at = 0;
  const trace = (each?: (q: number) => void) => {
    const out: Cell[] = [];
    if (each) for (let q = at; q >= 0; q = prev[q]!) each(q >> 2);
    else for (let q = at; q >= 0; q = prev[q]!) out.push([(q >> 2) % n, ((q >> 2) / n) | 0]);
    return out.reverse();
  };
  while (heap.size) {
    const s = heap.pop();
    if (done[s]) continue;
    done[s] = 1;
    const d = s & 3;
    const c = s >> 2;
    const x = c % n;
    const y = (c / n) | 0;
    at = s;
    if (prev[s]! >= 0 && visit(x, y, d, trace)) break;
    const only = o.straight(x, y) && prev[s]! >= 0;
    for (let e = 0; e < 4; e++) {
      if (e === (d ^ 2) || (only && e !== d)) continue;
      const nx = x + DIRS[e]![0];
      const ny = y + DIRS[e]![1];
      if (nx < 1 || ny < 1 || nx >= n - 1 || ny >= n - 1) continue;
      const w = o.cost(nx, ny, e);
      if (w === Infinity) continue;
      const t = (ny * n + nx) * 4 + e;
      const g = dist[s]! + w + (e === d ? 0 : o.turn);
      if (g < dist[t]!) {
        if (dist[t] === Infinity) touched.push(t);
        dist[t] = g;
        prev[t] = s;
        heap.push(g + h(nx, ny), t);
      }
    }
  }
  for (const t of touched) {
    dist[t] = Infinity;
    prev[t] = -1;
    done[t] = 0;
  }
}

const along = (mask: Uint8Array, n: number, blockedTurn?: (x: number, y: number) => boolean, paved?: Float32Array): Search => ({
  n,
  // ulice, które dopiero powstaną, tylko wtedy, gdy nie ma innego dojazdu
  cost: (x, y, d) => (mask[y * n + x]! & (1 << (d ^ 2)) ? 1 + (paved && paved[y * n + x]! > 0 ? 30 + paved[y * n + x]! * 30 : 0) : Infinity),
  straight: (x, y) => blockedTurn?.(x, y) ?? false,
  turn: 0.3,
});

/** Najkrótsza droga po gotowej sieci (maski połączeń pól). */
export function follow(mask: Uint8Array, n: number, from: Cell, to: Cell, blockedTurn?: (x: number, y: number) => boolean, paved?: Float32Array): Cell[] | null {
  return findPath(along(mask, n, blockedTurn, paved), from, (x, y) => x === to[0] && y === to[1]);
}

/** Z jednego pola do wszystkich stacji naraz: jakie miasta (`city`, pole -> miasto + 1) mija trasa do każdej z nich. */
export function tours(mask: Uint8Array, n: number, from: Cell, city: Uint8Array, many: number): number[][] {
  const out: number[][] = Array.from({ length: many }, () => []);
  let left = many - 1;
  explore(along(mask, n), from, (x, y, _, trace) => {
    const c = city[y * n + x]! - 1;
    if (c < 0 || out[c]!.length || (x === from[0] && y === from[1])) return false;
    trace((q) => city[q] && out[c]!.push(city[q]! - 1));
    out[c]!.reverse();
    return --left === 0;
  });
  return out;
}
