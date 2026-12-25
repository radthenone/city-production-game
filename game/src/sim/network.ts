// Trasy pojazdów po drogach i torach wygenerowanej mapy.
import type { MapData, Place } from '../world/gen';
import { follow, followAll, lanePath, TILE, type Cell, type Path, type Pose } from '../world/route';

export const ROAD_LANE = 1.8;
export const RAIL_LANE = 2.3;
const ALL_DIRECT = 12; // do tylu miast pociąg jeździ między każdą parą bez przesiadki
/** Tyle metrów jazdy warto nadłożyć, żeby nie czekać na następny pociąg. */
const CHANGE = 3500;
const LINES_MAX = 14;

/** Przystanek na linii: miasto i droga od początku linii. */
export interface Stop {
  city: number;
  s: number;
}
/** Linia ogólnych pociągów, osobno w każdym kierunku. */
export interface Line {
  ends: [number, number];
  ways: [{ path: Path; stops: Stop[] }, { path: Path; stops: Stop[] }];
}

export class Network {
  readonly places = new Map<string, Place>();
  private readonly cache = new Map<string, Path>();

  constructor(readonly map: MapData) {
    for (const p of map.places) this.places.set(p.id, p);
  }

  place(id: string): Place {
    return this.places.get(id)!;
  }

  private cached(key: string, from: Cell, to: Cell, mask: Uint8Array, lane: number, turnFree?: (x: number, y: number) => boolean): Path {
    let p = this.cache.get(key);
    if (!p) {
      const cells = from[0] === to[0] && from[1] === to[1] ? [from, [from[0] + 1, from[1]] as Cell] : follow(mask, this.map.n, from, to, turnFree, mask === this.map.road ? this.map.paved : undefined);
      if (!cells) throw new Error(`Brak połączenia ${key}`);
      p = lanePath(cells, lane);
      this.cache.set(key, p);
    }
    return p;
  }

  truck(from: string, to: string): Path {
    return this.cached(`${from}>${to}`, this.place(from).gate, this.place(to).gate, this.map.road, ROAD_LANE);
  }

  /** Pociągi kursują między stacjami miast, przy których leżą zakłady. */
  train(from: string, to: string): Path {
    const a = this.place(from).city;
    const b = this.place(to).city;
    return this.rails(a, b);
  }

  private rails(a: number, b: number): Path {
    return this.cached(`tor${a}>${b}`, this.map.stops[a]!, this.map.stops[b]!, this.map.rail, RAIL_LANE);
  }

  /** Stacje, które mija trasa, w kolejności jazdy. */
  private along(path: Path): Stop[] {
    const out: Stop[] = [];
    this.map.stops.forEach(([x, y], city) => {
      let near = TILE * 0.9;
      let at = -1;
      let s = 0;
      path.pts.forEach(([u, v], i) => {
        const p = path.pts[i - 1];
        if (p) s += Math.hypot(u - p[0], v - p[1]);
        const d = Math.hypot(u - (x + 0.5) * TILE, v - (y + 0.5) * TILE);
        if (d < near) [near, at] = [d, s];
      });
      if (at >= 0) out.push({ city, s: at });
    });
    return out.sort((p, q) => p.s - q.s);
  }

  private plan: Line[] | null = null;
  /** Najmniej linii, które łączą miasta bez przesiadki: na małej mapie każde z każdym, na dużej tyle, by z przesiadkami dojechać wszędzie. */
  get lines(): Line[] {
    if (this.plan) return this.plan;
    const { stops, cities, rail } = this.map;
    const n = cities.length;
    const city = new Map(stops.map(([x, y], i) => [y * this.map.n + x, i]));
    // kolejne miasta na trasie z a do b
    const tours = stops.map((from, a) => followAll(rail, this.map.n, from, stops.filter((_, b) => b !== a)).map((cells) => (cells ?? []).flatMap(([x, y]) => city.get(y * this.map.n + x) ?? [])));
    const all: { ends: [number, number]; pairs: number[] }[] = [];
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
      const pairs = [tours[a]![b - 1]!, tours[b]![a]!].flatMap((t) => t.flatMap((p, i) => t.slice(i + 1).map((q) => p * n + q)));
      all.push({ ends: [a, b], pairs });
    }
    const left = new Uint8Array(n * n).fill(1);
    for (let a = 0; a < n; a++) left[a * n + a] = 0;
    // na dużej mapie najważniejsze jest połączenie z portem i stolicą (miasta 0 i 1)
    const large = n > ALL_DIRECT;
    const worth = (k: number) => (large && (k % n < 2 || k < 2 * n) ? 6 : 1);
    const chosen: [number, number][] = [];
    while (chosen.length < (large ? LINES_MAX : Infinity)) {
      let best: (typeof all)[number] | null = null;
      let most = 0;
      for (const l of all) {
        let gain = 0;
        for (const k of l.pairs) if (left[k]) gain += worth(k);
        if (gain > most) [best, most] = [l, gain];
      }
      if (!best) break;
      chosen.push(best.ends);
      for (const k of best.pairs) left[k] = 0;
    }
    // miasto, którego nie mija żadna linia, dostaje własną do stolicy
    if (large) for (let c = 2; c < n; c++) if (left[c * n + 1] && !chosen.some(([a, b]) => [...tours[a]![b - 1]!, ...tours[b]![a]!].includes(c))) chosen.push([1, c]);
    return (this.plan = chosen.map(([a, b]) => {
      const [p, q] = [this.rails(a, b), this.rails(b, a)];
      return { ends: [a, b], ways: [{ path: p, stops: this.along(p) }, { path: q, stops: this.along(q) }] };
    }));
  }

  private direct: Float64Array | null = null;
  /** Najkrótsza jazda jednym pociągiem między miastami w metrach; Infinity, gdy trzeba się przesiąść. */
  ride(a: number, b: number): number {
    const n = this.map.cities.length;
    if (!this.direct) {
      this.direct = new Float64Array(n * n).fill(Infinity);
      for (const { ways } of this.lines) for (const { stops } of ways) stops.forEach((p, i) => {
        for (const q of stops.slice(i + 1)) this.direct![p.city * n + q.city] = Math.min(this.direct![p.city * n + q.city]!, q.s - p.s);
      });
    }
    return this.direct[a * n + b]!;
  }

  private readonly rides = new Map<number, number[]>();
  /** Dokąd jechać pociągiem z miasta a, żeby jak najszybciej dostać się do b: od razu do b albo do miasta, w którym trzeba się przesiąść. */
  hop(a: number, b: number): number {
    let to = this.rides.get(b);
    if (!to) {
      // od celu wstecz (Dijkstra): każde miasto pamięta, dokąd z niego jechać
      const n = this.map.cities.length;
      to = Array.from({ length: n }, () => -1);
      const far = to.map(() => Infinity);
      const open = new Set(to.keys());
      to[b] = b;
      far[b] = 0;
      while (open.size) {
        let c = -1;
        for (const i of open) if (c < 0 || far[i]! < far[c]!) c = i;
        open.delete(c);
        for (const i of open) {
          const d = far[c]! + this.ride(i, c) + (c === b ? 0 : CHANGE);
          if (d < far[i]!) [far[i], to[i]] = [d, c];
        }
      }
      this.rides.set(b, to);
    }
    return to[a]!;
  }

  /** Początek trasy pociągu z miasta a do b: tu stoją wagony, które czekają na pociąg. */
  platform(a: number, b: number): Pose {
    return this.rails(a, b).at(0);
  }
}
