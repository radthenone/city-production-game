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
  /** Pola ulic każdego miasta, a obok ich kolejność powstawania, żeby od razu wiedzieć, ile ich już jest. */
  readonly streets: number[][];
  private readonly order: Float32Array[];
  private readonly paved: number[];
  private readonly busy: number[];

  constructor(private readonly map: MapData, private readonly atlas: Atlas) {
    this.road = new Uint8Array(map.road);
    this.built = new Uint8Array(map.n * map.n);
    this.sites = map.cities.map(() => []);
    this.streets = map.cities.map(() => []);
    for (let q = 0; q < map.n * map.n; q++) if (map.street[q] && map.road[q]) this.streets[map.street[q]! - 1]!.push(q);
    this.order = this.streets.map((list) => Float32Array.from(list, (q) => map.paved[q]!).sort());
    this.paved = map.cities.map(() => -1);
    this.busy = map.cities.map(() => 0);
  }

  /** Od razu stan zgodny z liczbą mieszkańców, bez budów: nowa gra albo wczytany zapis. */
  reset(populations: number[]): void {
    this.map.cities.forEach((c, i) => {
      this.sites[i] = c.lots.map((l) => ({ now: buildingsOn(c, l, populations[i]!, this.map.seed), next: null, from: 0, days: 0 }));
    });
    this.checked = [...populations];
    this.paved.fill(-1);
    this.busy.fill(0);
    this.grow(populations);
  }

  /** Zwraca miasta, w których coś się zmieniło w budynkach, i te, w których doszły ulice. */
  update(day: number, populations: number[]): { buildings: number[]; streets: number[] } {
    const buildings: number[] = [];
    for (const [i, c] of this.map.cities.entries()) {
      const check = Math.abs(populations[i]! / this.checked[i]! - 1) > 0.004;
      if (check) this.checked[i] = populations[i]!;
      else if (!this.busy[i]) continue;
      let changed = false;
      this.busy[i] = 0;
      for (const [k, s] of this.sites[i]!.entries()) {
        if (s.next) {
          const half = s.from + s.days / 2;
          if (day >= s.from + s.days) {
            s.now = s.next;
            s.next = null;
            changed = true;
          } else {
            this.busy[i]++;
            if (s.days > 0 && day >= half && day - half < 1.5) changed = true;
          }
          continue;
        }
        if (!check) continue;
        const next = buildingsOn(c, c.lots[k]!, populations[i]!, this.map.seed);
        if (next.length === s.now.length && next.every((p, j) => same(p, s.now[j]!))) continue;
        s.next = next;
        s.from = day;
        const big = c.lots[k]!.w * c.lots[k]!.d;
        s.days = next.every((p) => SOFT.test(p.sprite) || s.now.some((q) => same(p, q))) ? 0 : (12 + big * 5) * (0.8 + 0.5 * hash(this.map.seed, k, i));
        this.busy[i]++;
        changed = true;
      }
      if (changed) buildings.push(i);
    }
    return { buildings, streets: this.grow(populations) };
  }

  /** Budynki i place budowy jednego miasta w kolejności działek. */
  each(i: number, day: number, draw: (sprite: string, x: number, y: number) => void): void {
    const { n } = this.map;
    const c = this.map.cities[i]!;
    for (const [k, s] of this.sites[i]!.entries()) {
      const list = s.next ?? s.now;
      for (const p of list) {
        if (!p.sprite) continue;
        if (!s.next || SOFT.test(p.sprite) || s.now.some((q) => same(p, q))) draw(p.sprite, p.x, p.y);
        else this.works(p, day < s.from + s.days / 2 ? 'dig' : 'rise', draw);
      }
      const full = list.some((p) => p.sprite && !p.sprite.startsWith('copse')) ? 1 : 0;
      const l = c.lots[k]!;
      for (let y = l.y; y < l.y + l.d; y++) for (let x = l.x; x < l.x + l.w; x++) this.built[y * n + x] = full;
    }
  }

  private works(p: Piece, stage: 'dig' | 'rise', draw: (sprite: string, x: number, y: number) => void): void {
    const { w, d } = this.atlas.sprites[p.sprite] ?? { w: 1, d: 1 };
    const name = w >= d ? `${stage}${w}${d}_0` : `${stage}${d}${w}_1`;
    if (this.atlas.sprites[name]) return draw(name, p.x, p.y);
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) draw(`${stage}11_0`, p.x + i, p.y + j);
  }

  private grow(populations: number[]): number[] {
    const { map, road } = this;
    const { n } = map;
    this.spreads = map.cities.map((c, i) => spread(c.kind, populations[i]!));
    const on = (q: number) => map.road[q]! > 0 && (!map.street[q] || map.paved[q]! <= this.spreads[map.street[q]! - 1]!);
    const out: number[] = [];
    this.order.forEach((order, i) => {
      let count = Math.max(0, this.paved[i]!);
      while (count > 0 && order[count - 1]! > this.spreads[i]!) count--;
      while (count < order.length && order[count]! <= this.spreads[i]!) count++;
      if (count === this.paved[i]) return;
      this.paved[i] = count;
      out.push(i);
      for (const q of this.streets[i]!) {
        let m = on(q) ? map.road[q]! : 0;
        for (let d = 0; d < 4; d++) if (m & (1 << d) && !on(q + DIRS[d]![0] + DIRS[d]![1] * n)) m &= ~(1 << d);
        road[q] = m;
      }
    });
    return out;
  }
}
