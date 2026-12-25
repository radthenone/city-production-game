// Suwnice w porcie: zdejmują kontenery ze statku prosto na podstawione tiry i ładują na statek te, które przyjechały.
// Wszystko wynika z rozkładu statków, więc po wczytaniu zapisu wygląda tak samo. Położenia liczone jak na obrazku portu (works.py).
import { SHIPS } from '../sim/config';
import { shipPhase } from '../sim/trade';
import type { MapData, Place } from '../world/gen';
import { hash } from '../world/rng';
import { TILE } from '../world/route';
import { approach, enter, leave } from './approach';
import type { Atlas } from './assets';
import { onSite, smooth, type Point } from './flight';
import { px, py, tint, type List, type Scene, type Tint } from './scene';

/** Miejsca na kontenery w górnych warstwach kontenerowca: do przodu, w bok i w górę od środka, w metrach. */
export const SLOTS = [11.9, 14.4].flatMap((z) => [0, 1, 2, 3].flatMap((bay) => [0, 1, 2, 3, 4].map((row) => ({ along: 16.35 - bay * 6.6, side: (row - 2) * 2.46, z, bay, row }))));
const RENTED = ['#a63a2c', '#2f5f8f', '#d0872f', '#3f7a5a', '#8a9094', '#c9c4b6', '#7f2f3f'].map(tint);
const HAULIERS = ['#d9dcdd', '#7d868c', '#3a4249', '#c9b98a'].map(tint);

const CYCLE = 1.5; // dni na jeden kontener
const START = SHIPS.dock + 0.4;
const SHIFT = 0.3; // druga suwnica pracuje z opóźnieniem, żeby tiry się mijały
const BAYS = [0, 2]; // rzędy statku pod suwnicami
const LANES = [6.2, 9.6]; // pas tirów pod każdą suwnicą
const SHIP_Y = -11.4;
const HIGH = 19;
const BED = 1.25;
const BOOM = 25.5;
const SPEED = 36; // m na dzień
const TRAILER = 7.6;

/** Kontenery, które w tym rejsie przechodzą przez suwnice; kolory ustalone raz, żeby nie zmieniały się w locie. */
interface Visit {
  trip: number;
  off: Tint[] | null;
  on: Tint[] | null;
  rest: Tint[];
  own: Set<Tint>;
}
export interface Hold {
  slot: (typeof SLOTS)[number];
  color: Tint;
}

/** Etap pracy suwnicy: numer cyklu 0..5 (trzy zdejmuje, trzy ładuje) i jego część 0..1. */
function work(j: number, at: number): { c: number; u: number } {
  const q = (at - START - j * SHIFT) / CYCLE;
  return { c: Math.floor(q), u: q - Math.floor(q) };
}
type Key = [u: number, y: number, z: number];
const between = (keys: Key[], u: number): [number, number] => {
  let i = 1;
  while (i < keys.length - 1 && keys[i]![0] < u) i++;
  const [a, b] = [keys[i - 1]!, keys[i]!];
  const t = Math.min(1, Math.max(0, (u - a[0]) / (b[0] - a[0] || 1)));
  const q = t * t * (3 - 2 * t);
  return [a[1] + (b[1] - a[1]) * q, a[2] + (b[2] - a[2]) * q];
};
/** Droga po ruszeniu z miejsca: łagodny start, potem stała prędkość. */
const roll = (t: number) => (SPEED * t * t) / (t + 0.25);

export class Cranes {
  private readonly at: (p: Point) => Point;
  private readonly centers: number[];
  private readonly lanes: { path: ReturnType<typeof smooth>; stop: number }[];
  private readonly side: number;
  private readonly heading: number;
  private readonly key: number;
  private readonly visits = new Map<number, Visit>();

  constructor(map: MapData, private readonly place: Place, private readonly scene: Scene, private readonly sheets: Atlas['sheets'], private readonly sprites: Atlas['sprites']) {
    this.at = onSite(place);
    const way = place.turn ? -1 : 1;
    this.side = -way;
    this.centers = BAYS.map((b) => 30 + way * SLOTS[b * 5]!.along);
    const [o, e] = [this.at([0, 0]), this.at([1, 0])];
    this.heading = Math.atan2(e[1] - o[1], e[0] - o[0]);
    this.key = place.x + place.w + place.y + place.d;
    const road = approach(map, place);
    this.lanes = this.centers.map((x, j) => {
      const y = LANES[j]!;
      const path = smooth(leave(enter(road.inn, ([[60, 31.5], [57.2, 31.5], [57.2, y], [3, y], [3, 12.8], [59, 12.8], [59, 28.5], [60, 28.5]] as Point[]).map(this.at)), road.out), 4);
      const [mx, my] = this.at([x, y]);
      let stop = 0;
      for (let s = 0, best = Infinity; s < path.length * 0.6; s += 0.25) {
        const p = path.at(s);
        const d = Math.hypot(p.x - mx, p.y - my);
        if (d < best) [best, stop] = [d, s];
      }
      return { path, stop: stop + TRAILER };
    });
  }

  /** Kolory na ten rejs; `own` to kontenery firm (null = wynajęte przez firmę). */
  private visit(k: number, trip: number, at: number, own: (string | null)[]): Visit {
    let v = this.visits.get(k);
    if (!v || v.trip !== trip) this.visits.set(k, (v = { trip, off: null, on: null, rest: [], own: new Set() }));
    const color = (i: number, salt: number): Tint => {
      const mine = own[i];
      if (mine) v.own.add(tint(mine));
      return mine ? tint(mine) : RENTED[Math.floor(hash(trip + salt, k, i) * RENTED.length)]!;
    };
    // kolejność: na zmianę obie suwnice
    const six = (salt: number) => [0, 1].flatMap((j) => [0, 1, 2].map((r) => color(j + 2 * r, salt)));
    if (at < SHIPS.unload) v.off ??= six(11);
    else {
      v.off ??= [0, 1, 2, 3, 4, 5].map((i) => RENTED[Math.floor(hash(trip + 11, k, i) * RENTED.length)]!);
      // umowy domykają się także w trakcie postoju, więc kolor ustalamy dopiero przed załadunkiem
      if (!v.on || at < START + 3 * CYCLE) v.on = six(23);
    }
    if (!v.rest.length) v.rest = SLOTS.map((_, i) => (at < SHIPS.unload && own[6 + i] ? tint(own[6 + i]!) : RENTED[Math.floor(hash(trip + 7, k, i) * RENTED.length)]!));
    return v;
  }

  /** Co stoi na pokładzie statku `k`. */
  deck(k: number, day: number, own: (string | null)[]): Hold[] {
    const at = shipPhase(k, day);
    const trip = Math.floor((day - at) / SHIPS.every + 0.5);
    const v = this.visit(k, trip, at, own);
    const out: Hold[] = [];
    SLOTS.forEach((slot, i) => {
      const j = BAYS.indexOf(slot.bay);
      const r = slot.row - 1;
      if (j >= 0 && r >= 0 && r < 3) {
        if (i >= 20) return; // nad kontenerami dla suwnic jest wolne
        const { c, u } = work(j, at);
        const n = j * 3 + r;
        if (c < r || (c === r && u < 0.25)) out.push({ slot, color: v.off![n]! });
        else if (v.on && (c > r + 3 || (c === r + 3 && u >= 0.63))) out.push({ slot, color: v.on[n]! });
      } else if (i < 20 || hash(trip, k, i) < 0.6) out.push({ slot, color: v.rest[i]! });
    });
    return out;
  }

  draw(list: List, day: number, deckKey: (k: number) => number, topKey: number, own: (k: number) => (string | null)[]): void {
    const { container, chassis, semi, spreader, trolley } = this.sheets;
    if (!container || !chassis || !semi || !spreader || !trolley) return;
    let k = -1;
    for (let i = 0; i < SHIPS.count; i++) if (shipPhase(i, day) >= SHIPS.dock - 0.5 && shipPhase(i, day) < SHIPS.leave + 6) k = i;
    const at = k < 0 ? 0 : shipPhase(k, day);
    const v = k < 0 ? null : this.visit(k, Math.floor((day - at) / SHIPS.every + 0.5), at, own(k));
    const { place: p, scene } = this;
    this.centers.forEach((cx, j) => {
      const lane = LANES[j]!;
      const { c, u } = work(j, at);
      const busy = v && c >= 0 && c < 6;
      const row = ((c % 3) + 3) % 3;
      const slotY = SHIP_Y + this.side * (row - 1) * 2.46;
      const unload: Key[] = [[0, lane, HIGH], [0.1, slotY, HIGH], [0.22, slotY, 11.9], [0.25, slotY, 11.9], [0.37, slotY, HIGH], [0.53, lane, HIGH], [0.66, lane, BED], [0.7, lane, BED], [0.8, lane, HIGH], [1, lane, HIGH]];
      const load: Key[] = [[0, lane, HIGH], [0.12, lane, BED], [0.15, lane, BED], [0.28, lane, HIGH], [0.46, slotY, HIGH], [0.6, slotY, 11.9], [0.63, slotY, 11.9], [0.75, slotY, HIGH], [1, lane, HIGH]];
      const [y, z] = busy ? between(c < 3 ? unload : load, u) : [lane, HIGH];
      const carries = busy && (c < 3 ? u >= 0.25 && u < 0.68 : u >= 0.15 && u < 0.63);
      const color = busy ? (c < 3 ? v.off! : v.on ?? v.off!)[j * 3 + row]! : null;
      // nogi suwnicy
      const [X0, Y0] = p.turn ? [p.x * TILE + p.w * TILE - TILE, p.y * TILE + p.d * TILE - cx - 6] : [p.x * TILE + cx - 6, p.y * TILE + p.d * TILE - TILE];
      const depth = (yy: number) => {
        const [a, b] = this.at([cx, yy]);
        return this.key + 0.01 + ((a + b) / TILE - p.x - p.y) * 0.01;
      };
      const [gx, gy] = [X0 / TILE, Y0 / TILE];
      scene.sprite(list, `craneb_${p.turn}`, gx, gy, depth(14.5));
      scene.sprite(list, `cranef_${p.turn}`, gx, gy, depth(3.3));
      scene.sprite(list, `cranet_${p.turn}`, gx, gy, topKey + 10);
      // wózek, liny, chwytak i kontener
      const [mx, my] = this.at([cx, y]);
      const land = y > 0.5;
      const lift = deckKey(Math.max(0, k)) + 1;
      if (land) {
        if (carries) this.inYard(list, container, mx, my, this.heading, z, color);
        this.inYard(list, spreader, mx, my, this.heading, z + 2.55, null, 0.002);
      } else {
        if (carries) scene.frame(container, list, mx, my, this.heading, 1, undefined, lift, color, z);
        scene.frame(spreader, list, mx, my, this.heading, 1, undefined, lift + 1, null, z + 2.55);
      }
      const rope = this.sprites.rope;
      if (rope) {
        const [layer, a, b, w, h] = rope.box;
        const [sx, sy] = [px(mx / TILE, my / TILE), py(mx / TILE, my / TILE)];
        const top = sy - BOOM * 9.798;
        const key = land ? depth(y) + 0.004 : lift + 2 + (mx + my) / TILE;
        list.add(key, sx - 10, top, w, (BOOM - z - 3) * 9.798, a, b, w, h, layer);
      }
      scene.frame(trolley, list, mx, my, this.heading, 1, undefined, topKey - (mx + my) / TILE, null, BOOM - 2);
      if (!v) return;
      // tiry: podjeżdżają pod suwnicę na czas i wracają na drogę
      const { path, stop } = this.lanes[j]!;
      for (let n = 0; n < 6; n++) {
        const t0 = START + j * SHIFT + n * CYCLE;
        const [come, go] = n < 3 ? [t0 + 0.5 * CYCLE, t0 + 0.72 * CYCLE] : [t0 + 0.08 * CYCLE, t0 + 0.22 * CYCLE];
        const s = at < come ? stop - roll(come - at) : at > go ? stop + roll(at - go) : stop;
        if (s < 0 || s > path.length) continue;
        const box = (n < 3 ? v.off! : v.on ?? v.off!)[n % 3 + j * 3]!;
        const cab = v.own.has(box) ? box : HAULIERS[Math.floor(hash(v.trip, j, n) * HAULIERS.length)]!;
        const a = path.at(s);
        const b = path.at(s - TRAILER);
        const alpha = Math.min(1, s / 14, (path.length - s) / 14);
        this.inYard(list, semi, a.x, a.y, a.heading, 0, cab, 0, alpha);
        this.inYard(list, chassis, b.x, b.y, b.heading, 0, cab, 0, alpha);
        const loaded = n < 3 ? n < c || (n === c && u >= 0.68) : n > c || (n === c && u < 0.15);
        if (loaded) this.inYard(list, container, b.x, b.y, b.heading, BED, box, 0.001, alpha);
      }
    });
  }

  private inYard(list: List, sheet: Atlas['sheets'][string], x: number, y: number, heading: number, z: number, color: Tint | null, up = 0, alpha = 1): void {
    const { place: p } = this;
    const d = (x + y) / TILE;
    const inside = x > p.x * TILE && y > p.y * TILE && x < (p.x + p.w) * TILE && y < (p.y + p.d) * TILE;
    this.scene.frame(sheet, list, x, y, heading, 1, undefined, inside ? this.key + 0.01 + (d - p.x - p.y) * 0.01 - d - z * 0.01 + up : 0, color, z, alpha);
  }
}
