// Zamienia mapę i stan gry na obrazki: co, gdzie i w jakiej kolejności narysować.
import { KINDS, CITIES, spread } from '../world/catalog';
import type { City, Lot, MapData, Place } from '../world/gen';
import { fbm, hash } from '../world/rng';
import { TILE } from '../world/route';
import type { Atlas, Sheet } from './assets';
import { HH, HW, STRIDE, type Camera } from './gl';
import { hasLot } from './lanes';
import { Town } from './town';

/** Pola -> piksele świata. */
export const px = (x: number, y: number) => (x - y) * HW;
export const py = (x: number, y: number) => (x + y) * HH;

/** Kolor firmy jako trzy liczby 0..1. */
export type Tint = readonly [number, number, number];
const tints = new Map<string, Tint>();
export function tint(hex: string): Tint {
  let t = tints.get(hex);
  if (!t) tints.set(hex, (t = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as unknown as Tint));
  return t;
}
/** Szyldy i markizy budynków, które nie należą do żadnej firmy. */
const NOBODY = tint('#8b9298');

/** Rosnąca lista obrazków z kluczem głębokości. */
export class List {
  data: Float32Array;
  keys: Float32Array;
  n = 0;

  constructor(cap = 1024) {
    this.data = new Float32Array(cap * STRIDE);
    this.keys = new Float32Array(cap);
  }

  add(key: number, x: number, y: number, w: number, h: number, u: number, v: number, uw: number, vh: number, layer: number, alpha = 1, light = 1, color: Tint | null = null, mode = 1): void {
    if (this.n === this.keys.length) {
      const d = new Float32Array(this.data.length * 2);
      d.set(this.data);
      this.data = d;
      const k = new Float32Array(this.keys.length * 2);
      k.set(this.keys);
      this.keys = k;
    }
    const o = this.n * STRIDE;
    const D = this.data;
    this.keys[this.n++] = key;
    D[o] = x; D[o + 1] = y; D[o + 2] = w; D[o + 3] = h;
    D[o + 4] = u; D[o + 5] = v; D[o + 6] = uw; D[o + 7] = vh;
    D[o + 8] = layer; D[o + 9] = alpha; D[o + 10] = light;
    if (color) {
      D[o + 11] = color[0]; D[o + 12] = color[1]; D[o + 13] = color[2]; D[o + 14] = mode;
    } else D[o + 14] = 0;
  }

  sort(): void {
    const idx = Array.from({ length: this.n }, (_, i) => i).sort((a, b) => this.keys[a]! - this.keys[b]! || a - b);
    const d = new Float32Array(this.data.length);
    const k = new Float32Array(this.keys.length);
    idx.forEach((j, i) => {
      d.set(this.data.subarray(j * STRIDE, (j + 1) * STRIDE), i * STRIDE);
      k[i] = this.keys[j]!;
    });
    this.data = d;
    this.keys = k;
  }
}

export interface Piece {
  sprite: string;
  x: number;
  y: number;
}
/** Czym narysować punkt; bez nazwy zostaje puste pole. */
export interface Look {
  sprite: string;
  turn: 0 | 1;
  color: string | null;
  /** Zabarwienie całego budynku kolorem: od 1.1 do 1.5. */
  wash?: number;
}

/** Co stoi na działce przy danej liczbie mieszkańców. */
export function buildingsOn(city: City, lot: Lot, population: number, seed: number): Piece[] {
  const prof = CITIES[city.kind];
  const v = spread(city.kind, population) - lot.rank; // <0: jeszcze pusto, im więcej, tym gęściej
  const h = hash(seed + 5, lot.x, lot.y);
  const one = (sprite: string, turn: number = lot.turn) => [{ sprite: `${sprite}_${turn}`, x: lot.x, y: lot.y }];
  const pick = (list: readonly string[], salt = 0) => list[Math.floor(hash(seed + 9 + salt, lot.x, lot.y) * list.length)]!;
  const each = (fn: (x: number, y: number) => string) => {
    const out: { sprite: string; x: number; y: number }[] = [];
    for (let j = 0; j < lot.d; j++) for (let i = 0; i < lot.w; i++) out.push({ sprite: fn(lot.x + i, lot.y + j), x: lot.x + i, y: lot.y + j });
    return out;
  };
  const from = (list: readonly string[], x: number, y: number) => list[Math.floor(hash(seed + 21, x, y) * list.length)]!;
  if (v < -0.02) return each((x, y) => (hash(seed + 3, x, y) < 0.35 ? `copse${1 + Math.floor(hash(seed, x, y) * 3)}_0` : ''));
  const big = lot.w === 2 && lot.d === 2;
  if (lot.use === 'park') return big ? one('big_park', 0) : each((x, y) => (v > 0.75 && h < 0.4 ? 'plaza_0' : `${from(['park1', 'park2', 'park3'], x, y)}_0`));
  if (lot.use === 'stadium') return one('stadium', 0);
  if (lot.use !== 'mix' && lot.use !== 'works') return one(lot.use);
  if (lot.use === 'works') return big ? one(pick(KINDS.plant)) : lot.w + lot.d === 3 ? one(pick(KINDS.warehouse)) : each((x, y) => `${from(KINDS.shop, x, y)}_${lot.turn}`);
  // wysokość zabudowy: rośnie ku centrum i razem z miastem
  const level = Math.min(v * (0.55 + 0.75 * prof.rise) + (h - 0.5) * 0.16, lot.low ? 0.34 : 9);
  const small = (x: number, y: number) => {
    const q = hash(seed + 33, x, y);
    return `${level > 0.3 ? (q < 0.17 ? from(KINDS.shop, x, y) : from(KINDS.row, x, y)) : from(KINDS.house, x, y)}_${lot.turn}`;
  };
  if (big) {
    if (level > 0.88) return one(pick(KINDS.sky), 0);
    if (level > 0.68) return one(h < 0.6 ? pick(KINDS.office) : pick(KINDS.tower), 0);
    if (level > 0.36) return h < 0.62 ? one(pick(KINDS.apartments)) : each(small);
    return each(small);
  }
  if (lot.w + lot.d === 3) return !lot.low && level > 0.26 && level < 0.8 && h < 0.6 ? one(pick(KINDS.block)) : each(small);
  if (level > 0.62 && h < 0.6) return one(pick(KINDS.officeSmall), 0);
  return each(small);
}

/** Miejsca, z których leci dym: metry na działce i wysokość. */
const STACKS: Record<string, [number, number, number][]> = {
  chem: [[40, 27, 26]], electro: [], steel: [[8, 46.4, 34], [16, 46.4, 34], [24, 46.4, 34], [48, 34, 30]],
  coal: [[42, 42, 28]], iron: [[42, 42, 28]], mill: [[9.8, 10.4, 15]], tools: [[21, 11, 26]],
};
const HEIGHT = 9.798; // pikseli na metr w górę

export interface Emitter {
  site: string;
  x: number;
  y: number;
  key: number;
}

export class Scene {
  ground = new List(8192);
  shadows = new List(4096);
  fixed = new List(16384);
  readonly emitters: Emitter[] = [];
  readonly town: Town;
  /** Rośnie przy każdej nowej ulicy albo budynku. */
  version = 0;
  private owned = '';
  private stale = false;
  private drawn = 0;
  /** Pierwszy obrazek każdego zakładu, do podświetlenia zaznaczenia. */
  glow: string | null = null;

  constructor(readonly atlas: Atlas, readonly map: MapData, populations: number[]) {
    this.town = new Town(map, atlas);
    this.town.reset(populations);
    this.buildGround();
    for (const p of map.places) if (!p.host) {
      for (const [bx, by, z] of STACKS[p.type] ?? []) {
        const [w, d] = p.turn ? [p.d, p.w] : [p.w, p.d];
        const gx = p.x + (p.turn ? d - by / TILE : bx / TILE);
        const gy = p.y + (p.turn ? w - bx / TILE : d - by / TILE);
        this.emitters.push({ site: p.id, x: px(gx, gy), y: py(gx, gy) - z * HEIGHT, key: p.x + p.w + p.y + p.d });
      }
    }
  }

  sprite(list: List, name: string, x: number, y: number, key: number, light = 1, color: Tint | null = null): void {
    const s = this.atlas.sprites[name];
    if (!s) return;
    const [layer, u, v, w, h] = s.box;
    list.add(key, px(x, y) + s.x, py(x, y) + s.y, w, h, u, v, w, h, layer, 1, light, color);
  }

  private shadow(name: string, x: number, y: number): void {
    const s = this.atlas.shadows[name];
    if (!s) return;
    const [layer, u, v, w, h, sx, sy, q] = s;
    this.shadows.add(0, px(x, y) + sx, py(x, y) + sy, w * q, h * q, u, v, w, h, layer);
  }

  /** Budynek tniemy na pionowe paski szerokości pół pola, a każdy dostaje głębokość swojej przedniej krawędzi. */
  private block(name: string, x: number, y: number, light = 1, color: Tint | null = null, outline = false, mode = 1): void {
    const s = this.atlas.sprites[name];
    if (!s) return;
    this.shadow(name, x, y);
    const [layer, u, v, w, h] = s.box;
    if (s.w + s.d === 2) {
      if (outline) this.fixed.add(x + y + 1.49, px(x, y) + s.x, py(x, y) + s.y, w, h, u, v, w, h, layer, 0, w, color, 2);
      this.fixed.add(x + y + 1.49, px(x, y) + s.x, py(x, y) + s.y, w, h, u, v, w, h, layer, 1, light, color, mode);
      return;
    }
    const X = px(x, y);
    const Y = py(x, y) + s.y;
    for (let k = -s.d; k < s.w; k++) {
      const a = k === -s.d ? s.x : Math.max(s.x, k * HW);
      const b = k === s.w - 1 ? s.x + w : Math.min(s.x + w, (k + 1) * HW);
      if (b <= a) continue;
      const c = k + 0.5;
      const front = s.d + c <= s.w ? s.d + c + s.d : s.w + s.w - c;
      const key = x + y + front - 0.01;
      if (outline) this.fixed.add(key, X + a, Y, b - a, h, u + a - s.x, v, b - a, h, layer, a - s.x, w, color, 2);
      this.fixed.add(key, X + a, Y, b - a, h, u + a - s.x, v, b - a, h, layer, 1, light, color, mode);
    }
  }

  private buildGround(): void {
    const { map } = this;
    const { road: roads } = this.town;
    const g = this.ground;
    g.n = 0;
    const n = map.n;
    const tram = new Map(map.cities.flatMap((c) => c.tram.map(([x, y]) => [y * n + x, c.tram[0]![1] === c.tram[1]?.[1] ? 10 : 5] as const)));
    for (const f of map.fields) this.sprite(g, f.sprite, f.x, f.y, f.x + f.y);
    for (const p of map.plots) if (p.kind === 'pasture') for (let j = 0; j < p.d; j++) for (let i = 0; i < p.w; i++) this.sprite(g, `pasture${1 + ((i * 3 + j) % 2)}_0`, p.x + i, p.y + j, p.x + i + p.y + j);
    // droga dochodzi do samej bramy, choć dla tras kończy się przed działką
    const arms = new Map<number, number>();
    for (const p of [...map.places.filter((q) => !q.host), ...map.stations]) if (hasLot(p) || p.type === 'port' || p.type === 'airport' || p.type === 'station') {
      const [x, y] = p.gate;
      const arm = y === p.y - 1 ? 4 : x === p.x + p.w ? 8 : y === p.y + p.d ? 1 : 2;
      arms.set(y * n + x, (arms.get(y * n + x) ?? 0) | arm);
    }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const q = y * n + x;
      const road = roads[q]! && (roads[q]! | (arms.get(q) ?? 0));
      const rail = map.rail[q]!;
      const wet = map.land[q]! <= 0.3;
      if (road && rail) this.sprite(g, road === 10 ? 'crossing1_0' : 'crossing2_0', x, y, x + y + 0.5);
      else if (road && wet) this.sprite(g, `road_bridge_${road === 10 ? 0 : 1}`, x, y, x + y + 0.5);
      else if (rail && wet) this.sprite(g, `rail_bridge_${rail === 10 ? 0 : 1}`, x, y, x + y + 0.5);
      else if (road) this.sprite(g, `${map.street[q] ? 'street' : 'road'}${road}_0`, x, y, x + y + 0.4);
      else if (rail) this.sprite(g, `rail${rail}_0`, x, y, x + y + 0.4);
      if (road && !rail && tram.has(q)) this.sprite(g, `tramway${tram.get(q)}_0`, x, y, x + y + 0.45);
    }
    g.sort();
  }

  /** Wczytany zapis albo nowa firma: miasta od razu w stanie zgodnym z liczbą mieszkańców. */
  settle(populations: number[]): void {
    this.town.reset(populations);
    this.buildGround();
    this.owned = '';
  }

  /** Buduje od nowa listę nieruchomych obiektów, gdy punkt zmienił właściciela albo miasto coś zbudowało (najwyżej co 2 s). */
  refresh(now: number, day: number, populations: number[], mark: string, look: (p: Place) => Look | null, ad: (spot: string) => string | null): { objects: boolean; ground: boolean } {
    mark += `|${this.glow}`;
    const forced = mark !== this.owned;
    const grown = this.town.update(day, populations);
    if (grown.streets) this.buildGround();
    this.stale ||= grown.buildings;
    if (!forced && !(this.stale && now - this.drawn > 2000)) return { objects: false, ground: grown.streets };
    this.owned = mark;
    this.stale = false;
    this.drawn = now;
    this.version++;
    const { map } = this;
    const { road: roads, spreads } = this.town;
    this.fixed.n = 0;
    this.shadows.n = 0;
    for (const t of map.trees) this.block(t.sprite, t.x, t.y, 0.84 + 0.34 * fbm(map.seed + 70, t.x * 0.21, t.y * 0.21, 2)); // plamy światła maskują powtórzenia
    for (const f of map.fields) if (f.sprite.startsWith('orchard')) this.block(f.sprite, f.x, f.y);
    // płoty pastwisk; cztery boki tym samym odcinkiem ustawionym przy tylnej krawędzi pola
    for (const p of map.plots) if (p.kind === 'pasture') {
      for (const y of [p.y, p.y + p.d]) for (let i = 0; i < p.w; i++) this.sprite(this.fixed, 'paddock_0', p.x + i, y, p.x + i + 0.5 + y);
      for (const x of [p.x, p.x + p.w]) for (let j = 0; j < p.d; j++) this.sprite(this.fixed, 'paddock_1', x, p.y + j, x + p.y + j + 0.5);
      this.prop('trough_0', p.x, p.y, 0.6, 0.35);
    }
    for (const p of map.stations) this.block(`station_${p.turn}`, p.x, p.y, 1, NOBODY);
    for (const p of map.places) if (!p.host) {
      const light = this.glow === p.id ? 1.28 : 1;
      const q = look(p);
      if (q) this.block(`${q.sprite}_${q.turn}`, p.x, p.y, light, q.color ? tint(q.color) : NOBODY, !!q.color, q.wash ?? 1);
      else if (p.type === 'hqbig' || p.sprite === 'galeria') for (let j = 0; j < p.d; j++) for (let i = 0; i < p.w; i++) this.block((i + j) % 2 ? 'park1_0' : 'plaza_0', p.x + i, p.y + j, light);
    }
    for (const q of map.spots) {
      if (q.kind === 'bus' || q.kind === 'tram' || q.grow > spreads[q.city]!) continue;
      const light = this.glow === q.id ? 1.28 : 1;
      const own = ad(q.id);
      const color = own ? tint(own) : NOBODY;
      if (q.kind === 'stop') this.prop(`stop_${q.turn}`, q.x, q.y, ...(q.turn ? [0.1, 0.5] : [0.5, 0.1]) as [number, number], light, color);
      else this.block(`${q.kind}_${q.turn}`, q.x, q.y, light, color);
    }
    this.town.each(day, (sprite, x, y) => this.block(sprite, x, y));
    // latarnie i drzewa przy ulicach
    const n = map.n;
    const stops = new Set(map.spots.filter((q) => q.kind === 'stop').map((q) => q.y * n + q.x));
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const q = y * n + x;
      const m = roads[q]!;
      if (!map.street[q] || (m !== 5 && m !== 10)) continue;
      if (stops.has(q)) continue;
      const h = hash(map.seed + 60, x, y);
      const side = h < 0.5 ? 0.13 : 0.87;
      const at = (name: string, along: number, across: number) => this.prop(name, x, y, ...(m === 10 ? [along, across] : [across, along]) as [number, number]);
      if ((x + y) % 2) at(`lamp_${m === 10 ? 0 : 1}`, 0.5, 0.12);
      else at(`single${h < 0.6 ? 1 : 2}_0`, 0.3 + h * 0.4, side);
    }
    this.fixed.sort();
    return { objects: true, ground: grown.streets };
  }

  /** Drobny obiekt w dowolnym miejscu pola: latarnia, drzewko, wiata. */
  private prop(name: string, x: number, y: number, fx: number, fy: number, light = 1, color: Tint | null = null): void {
    const sp = this.atlas.sprites[name];
    if (!sp) return;
    const [layer, u, v, w, h] = sp.box;
    const gx = x + fx - 0.5;
    const gy = y + fy - 0.5;
    this.shadow(name, gx, gy);
    this.fixed.add(x + fx + y + fy, px(gx, gy) + sp.x, py(gx, gy) + sp.y, w, h, u, v, w, h, layer, 1, light, color);
  }

  frame(sheet: Sheet, list: List, x: number, y: number, heading: number, light = 1, index?: number, lift = 0, color: Tint | null = null, z = 0, alpha = 1): void {
    const n = sheet.dirs;
    const d = ((Math.round((heading / (2 * Math.PI)) * n) % n) + n) % n;
    const f = sheet.frames[index ?? d]!;
    const tx = x / TILE;
    const ty = y / TILE;
    list.add(tx + ty + lift + z * 0.01, px(tx, ty) + f[5], py(tx, ty) + f[6] - z * HEIGHT, f[3], f[4], f[1], f[2], f[3], f[4], f[0], alpha, light, color);
  }

  /** Składa widoczne obiekty nieruchome i ruchome w jedną listę od najdalszych do najbliższych. */
  compose(moving: List, cam: Camera, w: number, h: number, out: Float32Array): { data: Float32Array; count: number } {
    moving.sort();
    const A = this.fixed;
    const B = moving;
    if (out.length < (A.n + B.n) * STRIDE) out = new Float32Array((A.n + B.n + 2048) * STRIDE);
    const x0 = cam.x - w / 2 / cam.zoom;
    const x1 = cam.x + w / 2 / cam.zoom;
    const y0 = cam.y - h / 2 / cam.zoom;
    const y1 = cam.y + h / 2 / cam.zoom;
    const seen = (D: Float32Array, o: number) => D[o]! < x1 && D[o]! + D[o + 2]! > x0 && D[o + 1]! < y1 && D[o + 1]! + D[o + 3]! > y0;
    let i = 0;
    let j = 0;
    let c = 0;
    const copy = (D: Float32Array, o: number) => {
      const t = c++ * STRIDE;
      for (let k = 0; k < STRIDE; k++) out[t + k] = D[o + k]!;
    };
    while (i < A.n || j < B.n) {
      if (j >= B.n || (i < A.n && A.keys[i]! <= B.keys[j]!)) {
        const o = i++ * STRIDE;
        if (seen(A.data, o)) copy(A.data, o);
      } else {
        const o = j++ * STRIDE;
        if (seen(B.data, o)) copy(B.data, o);
      }
    }
    return { data: out, count: c };
  }
}
