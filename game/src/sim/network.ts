// Trasy pojazdów po drogach i torach wygenerowanej mapy.
import type { MapData, Place } from '../world/gen';
import { follow, lanePath, type Cell, type Path } from '../world/route';

export const ROAD_LANE = 1.8;
export const RAIL_LANE = 2.3;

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
    return this.cached(`tor${a}>${b}`, this.map.stops[a]!, this.map.stops[b]!, this.map.rail, RAIL_LANE);
  }
}
