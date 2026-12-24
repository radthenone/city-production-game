// Rosnące miasta w obrazie: co stoi na działkach, gdzie trwa budowa i które ulice już istnieją.
import type { MapData } from '../world/gen';
import { spread } from '../world/catalog';
import { DIRS } from '../world/route';
import { hash } from '../world/rng';
import type { Atlas } from './assets';
import { buildingsOn, type Piece } from './scene';

interface Site {
  now: Piece[];
  next: Piece[] | null;
  from: number;
  days: number;
}
/** Zieleń i place powstają bez budowy. */
const SOFT = /^(copse|park|plaza|big_park|$)/;
const same = (a: Piece, b: Piece) => a.sprite === b.sprite && a.x === b.x && a.y === b.y;

export class Town {
  /** Widoczne ulice: maska połączeń z pominięciem tych, których miasto jeszcze nie zbudowało. */
  readonly road: Uint8Array;
  /** 1 = pole zabudowanej działki miejskiej, do małej mapy. */
  readonly built: Uint8Array;
  spreads: number[] = [];
  private readonly sites: Site[][];
  private checked: number[] = [];
  private streets = -1;

  constructor(private readonly map: MapData, private readonly atlas: Atlas) {
    this.road = new Uint8Array(map.road);
    this.built = new Uint8Array(map.n * map.n);
    this.sites = map.cities.map(() => []);
  }

  /** Od razu stan zgodny z liczbą mieszkańców, bez budów: nowa gra albo wczytany zapis. */
  reset(populations: number[]): void {
    this.map.cities.forEach((c, i) => {
      this.sites[i] = c.lots.map((l) => ({ now: buildingsOn(c, l, populations[i]!, this.map.seed), next: null, from: 0, days: 0 }));
    });
    this.checked = [...populations];
    this.streets = -1;
    this.grow(populations);
  }

  /** Zwraca, czy coś się zmieniło w budynkach i czy doszły ulice. */
  update(day: number, populations: number[]): { buildings: boolean; streets: boolean } {
    let buildings = false;
    for (const [i, c] of this.map.cities.entries()) {
      const check = Math.abs(populations[i]! / this.checked[i]! - 1) > 0.004;
      if (check) this.checked[i] = populations[i]!;
      for (const [k, s] of this.sites[i]!.entries()) {
        if (s.next) {
          const half = s.from + s.days / 2;
          if (day >= s.from + s.days) {
            s.now = s.next;
            s.next = null;
            buildings = true;
          } else if (s.days > 0 && day >= half && day - half < 1.5) buildings = true;
          continue;
        }
        if (!check) continue;
        const next = buildingsOn(c, c.lots[k]!, populations[i]!, this.map.seed);
        if (next.length === s.now.length && next.every((p, j) => same(p, s.now[j]!))) continue;
        s.next = next;
        s.from = day;
        const big = c.lots[k]!.w * c.lots[k]!.d;
        s.days = next.every((p) => SOFT.test(p.sprite) || s.now.some((q) => same(p, q))) ? 0 : (12 + big * 5) * (0.8 + 0.5 * hash(this.map.seed, k, i));
        buildings = true;
      }
    }
    const streets = this.grow(populations);
    return { buildings: buildings || streets, streets };
  }

  /** Budynki i place budowy w kolejności działek. */
  each(day: number, draw: (sprite: string, x: number, y: number) => void): void {
    this.built.fill(0);
    const { n } = this.map;
    for (const [i, c] of this.map.cities.entries()) for (const [k, s] of this.sites[i]!.entries()) {
      const list = s.next ?? s.now;
      for (const p of list) {
        if (!p.sprite) continue;
        if (!s.next || SOFT.test(p.sprite) || s.now.some((q) => same(p, q))) draw(p.sprite, p.x, p.y);
        else this.works(p, day < s.from + s.days / 2 ? 'dig' : 'rise', draw);
      }
      if (list.some((p) => p.sprite && !p.sprite.startsWith('copse'))) {
        const l = c.lots[k]!;
        for (let y = l.y; y < l.y + l.d; y++) for (let x = l.x; x < l.x + l.w; x++) this.built[y * n + x] = 1;
      }
    }
  }

  private works(p: Piece, stage: 'dig' | 'rise', draw: (sprite: string, x: number, y: number) => void): void {
    const { w, d } = this.atlas.sprites[p.sprite] ?? { w: 1, d: 1 };
    const name = w >= d ? `${stage}${w}${d}_0` : `${stage}${d}${w}_1`;
    if (this.atlas.sprites[name]) return draw(name, p.x, p.y);
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) draw(`${stage}11_0`, p.x + i, p.y + j);
  }

  private grow(populations: number[]): boolean {
    const { map, road } = this;
    const { n } = map;
    this.spreads = map.cities.map((c, i) => spread(c.kind, populations[i]!));
    const on = (q: number) => map.road[q]! > 0 && (!map.street[q] || map.paved[q]! <= this.spreads[map.street[q]! - 1]!);
    let count = 0;
    for (let q = 0; q < n * n; q++) if (on(q)) count++;
    if (count === this.streets) return false;
    this.streets = count;
    for (let q = 0; q < n * n; q++) {
      let m = on(q) ? map.road[q]! : 0;
      if (m && map.street[q]) for (let d = 0; d < 4; d++) if (m & (1 << d) && !on(q + DIRS[d]![0] + DIRS[d]![1] * n)) m &= ~(1 << d);
      road[q] = m;
    }
    return true;
  }
}
