// Trasy pojazdów po drogach i torach wygenerowanej mapy.
import type { MapData, Place } from '../world/gen';
import { follow, lanePath, TILE, type Cell, type Path } from '../world/route';

export const ROAD_LANE = 1.8;
export const RAIL_LANE = 2.3;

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
  /** Najmniej linii, które razem łączą każde miasto z każdym bez przesiadki. */
  get lines(): Line[] {
    if (this.plan) return this.plan;
    const n = this.map.cities.length;
    const all: Line[] = [];
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
      const [p, q] = [this.rails(a, b), this.rails(b, a)];
      all.push({ ends: [a, b], ways: [{ path: p, stops: this.along(p) }, { path: q, stops: this.along(q) }] });
    }
    const left = new Set<string>();
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) if (a !== b) left.add(`${a}>${b}`);
    const pairs = (l: Line) => l.ways.flatMap(({ stops }) => stops.flatMap((p, i) => stops.slice(i + 1).map((q) => `${p.city}>${q.city}`)));
    const covers = new Map(all.map((l) => [l, pairs(l)]));
    const out: Line[] = [];
    while (left.size) {
      const gain = (l: Line) => covers.get(l)!.filter((k) => left.has(k)).length;
      const best = all.reduce((p, q) => (gain(q) > gain(p) ? q : p));
      if (!gain(best)) break;
      out.push(best);
      for (const k of covers.get(best)!) left.delete(k);
    }
    return (this.plan = out);
  }
}
