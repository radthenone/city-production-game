// Zamienia mapę i stan gry na obrazki: co, gdzie i w jakiej kolejności narysować.
import { KINDS, CITIES, SIGHTS, spread, type CityKind } from '../world/catalog';
import type { City, Lot, MapData, Place, Spot } from '../world/gen';
import { fbm, hash } from '../world/rng';
import { TILE } from '../world/route';
import type { Atlas, Sheet } from './assets';
import { HEIGHT, HH, HW, STRIDE, viewOf, type Box, type Camera } from './gl';
import { hasLot } from './lanes';
import { covers } from './deck';
import { quays, type Quay } from './shore';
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
    const { n } = this;
    // klucz i numer w jednej liczbie: sortowanie samych liczb jest wielokrotnie szybsze
    const order = new Float64Array(n);
    for (let i = 0; i < n; i++) order[i] = Math.round((this.keys[i]! + 8) * 4096) * 1048576 + i;
    order.sort();
    const d = new Float32Array(this.data.length);
    const k = new Float32Array(this.keys.length);
    this.above = this.below = 0;
    const box = (this.box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
    for (let i = 0; i < n; i++) {
      const j = order[i]! % 1048576;
      const from = j * STRIDE;
      const to = i * STRIDE;
      for (let q = 0; q < STRIDE; q++) d[to + q] = this.data[from + q]!;
      k[i] = this.keys[j]!;
      const line = k[i]! * HH;
      const [x, y, w, h] = [d[to]!, d[to + 1]!, d[to + 2]!, d[to + 3]!];
      if (line - y > this.above) this.above = line - y;
      if (y + h - line > this.below) this.below = y + h - line;
      if (x < box.x0) box.x0 = x;
      if (y < box.y0) box.y0 = y;
      if (x + w > box.x1) box.x1 = x + w;
      if (y + h > box.y1) box.y1 = y + h;
    }
    this.data = d;
    this.keys = k;
  }

  /** Najdalej ile obrazek wystaje nad linię swojego klucza i pod nią. */
  private above = 0;
  private below = 0;
  private box: Box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  /** Czy posortowana lista ma cokolwiek w tym prostokącie. */
  meets(v: Box): boolean {
    const b = this.box;
    return b.x0 < v.x1 && b.x1 > v.x0 && b.y0 < v.y1 && b.y1 > v.y0;
  }

  /** Od którego do którego elementu posortowanej listy może sięgać pas ekranu między y0 a y1. */
  band({ y0, y1 }: Box): [number, number] {
    const first = (key: number) => {
      let lo = 0;
      let hi = this.n;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (this.keys[mid]! < key) lo = mid + 1;
        else hi = mid;
      }
      return lo;
    };
    return [first((y0 - this.below) / HH), first((y1 + this.above) / HH + 0.01)];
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
/** Dokąd ludzie przyjeżdżają; pierwsze na liście stają najbliżej rynku. */
const ATTRACTIONS: Record<CityKind, string[]> = {
  capital: ['theatre', 'square', 'museum', 'cinema', 'opera', 'castle', 'funfair'], metro: ['cinema', 'square', 'theatre', 'museum', 'funfair', 'castle', 'opera'], resort: ['square', 'spa', 'cinema', 'aquapark', 'spa', 'funfair'],
  port: ['square', 'cinema', 'museum'], tech: ['museum', 'square', 'cinema', 'opera'], industry: ['cinema', 'square'], mining: ['square', 'cinema'], farming: ['square', 'castle'], forest: ['castle', 'square'], town: ['square', 'castle', 'cinema'],
};
const seats = new WeakMap<City, Map<Lot, string>>();
/** Które działki zajmują atrakcje. W światach z dawnych układów biorą kilka zwykłych dużych działek. */
function sights(city: City, seed: number): Map<Lot, string> {
  let out = seats.get(city);
  if (out) return out;
  out = new Map();
  const own = city.lots.filter((l) => l.use === 'sight');
  const list = ATTRACTIONS[city.kind];
  const lots = (own.length ? own : city.lots.filter((l) => l.w === 2 && l.d === 2 && l.use === 'mix' && !l.low)).sort((a, b) => a.rank - b.rank);
  // w miasteczku jest jedna atrakcja, za każdym razem inna; w większych miastach kolejność zaczyna się od różnych miejsc
  const from = Math.floor(hash(seed + 13, city.x, city.y) * (SIGHTS[city.kind] < 3 ? list.length : 2));
  // w dawnych układach najwyżej co trzecia duża działka, żeby zostało miejsce na wieżowce
  const many = own.length ? own.length : Math.min(SIGHTS[city.kind], Math.ceil(lots.length / 3));
  const step = own.length ? 1 : Math.max(2, Math.floor(lots.length / many));
  for (let k = 0; k < many; k++) {
    const lot = lots[own.length ? k : Math.min(lots.length - 1, k * step + 1)];
    if (lot) out.set(lot, list[(from + k) % list.length]!);
  }
  seats.set(city, out);
  return out;
}
const SQUARES = ['fountain', 'cafe', 'playground', 'bandstand', 'obelisk'];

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
  const squareAt = (x: number, y: number) => {
    const s = from(SQUARES, x, y);
    return `${s}_${s === 'cafe' ? lot.turn : 0}`;
  };
  if (v < -0.02) return each((x, y) => (hash(seed + 3, x, y) < 0.35 ? `copse${1 + Math.floor(hash(seed, x, y) * 3)}_0` : ''));
  const sight = sights(city, seed).get(lot);
  if (sight) return one(sight, sight === 'funfair' ? 0 : lot.turn);
  const big = lot.w === 2 && lot.d === 2;
  if (lot.use === 'park') return big ? one('big_park', 0) : each((x, y) => (v > 0.1 && hash(seed + 15, x, y) < 0.5 ? squareAt(x, y) : v > 0.75 && h < 0.4 ? 'plaza_0' : `${from(['park1', 'park2', 'park3'], x, y)}_0`));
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

export interface Emitter {
  site: string;
  x: number;
  y: number;
  key: number;
}

/** Kawałek świata z własnymi listami: teren poza miastami albo jedno miasto z zakładami wokół. */
export class Part {
  readonly ground: List;
  readonly shadows: List;
  readonly fixed: List;
  readonly places: Place[] = [];
  readonly spots: Spot[] = [];
  /** Zmienił się właściciel czegokolwiek; `stale` = miasto coś zbudowało. */
  old = false;
  stale = false;
  drawn = -Infinity;
  /** Listy, których karta graficzna jeszcze nie ma. */
  readonly fresh = { ground: false, objects: false };

  constructor(cap: number) {
    this.ground = new List(cap >> 1);
    this.shadows = new List(cap >> 1);
    this.fixed = new List(cap);
  }

  sort(): void {
    this.ground.sort();
    this.shadows.sort();
    this.fixed.sort();
  }

  seen(v: Box): boolean {
    return this.fixed.meets(v) || this.shadows.meets(v) || this.ground.meets(v);
  }
}

export class Scene {
  /** Pierwsza część to teren poza miastami (drzewa, pola, szosy), który się nie zmienia; dalej po jednej na miasto. */
  readonly parts: Part[];
  /** Listy części, którą właśnie rysujemy. */
  private ground = new List(16);
  private shadows = new List(16);
  private fixed = new List(16);
  readonly emitters: Emitter[] = [];
  readonly town: Town;
  /** Rośnie przy każdej nowej ulicy albo budynku. */
  version = 0;
  private owned = '';
  private readonly arms = new Map<number, number>();
  private readonly tram = new Map<number, number>();
  private readonly stops: Set<number>;
  private places = false;
  /** Wysokość mostów autostrad nad polami i lista pojazdów, które pod nimi jadą. */
  private readonly covers: Map<number, number>;
  readonly under = new List(64);
  /** Pierwszy obrazek każdego zakładu, do podświetlenia zaznaczenia. */
  glow: string | null = null;

  private readonly shores: Map<number, Quay[]>;

  constructor(readonly atlas: Atlas, readonly map: MapData, populations: number[]) {
    this.town = new Town(map, atlas);
    this.shores = new Map(map.shores.map((s) => [s.city, quays(map, s)]));
    this.covers = map.high ? covers(map.high, map.n) : new Map();
    this.town.reset(populations);
    this.parts = [new Part(65536), ...map.cities.map(() => new Part(1024))];
    // droga dochodzi do samej bramy, choć dla tras kończy się przed działką
    for (const p of [...map.places.filter((q) => !q.host), ...map.stations]) if (hasLot(p) || p.type === 'port' || p.type === 'airport' || p.type === 'station') {
      const [x, y] = p.gate;
      const arm = y === p.y - 1 ? 4 : x === p.x + p.w ? 8 : y === p.y + p.d ? 1 : 2;
      this.arms.set(y * map.n + x, (this.arms.get(y * map.n + x) ?? 0) | arm);
    }
    for (const c of map.cities) for (const [x, y] of c.tram) this.tram.set(y * map.n + x, c.tram[0]![1] === c.tram[1]?.[1] ? 10 : 5);
    this.stops = new Set(map.spots.filter((q) => q.kind === 'stop').map((q) => q.y * map.n + q.x));
    this.buildWild();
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

  private shadow(name: string, x: number, y: number, list = this.shadows): void {
    const s = this.atlas.shadows[name];
    if (!s) return;
    const [layer, u, v, w, h, sx, sy, q] = s;
    list.add(x + y, px(x, y) + sx, py(x, y) + sy, w * q, h * q, u, v, w, h, layer);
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

  private pave(q: number): void {
    const { map } = this;
    const [x, y] = [q % map.n, (q / map.n) | 0];
    const g = this.ground;
    const mask = this.town.road[q]!;
    const road = mask && (mask | (this.arms.get(q) ?? 0));
    const rail = map.rail[q]!;
    if (!road && !rail) return;
    const wet = map.land[q]! <= 0.3;
    if (road && rail) this.sprite(g, road === 10 ? 'crossing1_0' : 'crossing2_0', x, y, x + y + 0.5);
    else if (road && wet) this.sprite(g, `road_bridge_${road === 10 ? 0 : 1}`, x, y, x + y + 0.5);
    else if (rail && wet) this.sprite(g, `rail_bridge_${rail === 10 ? 0 : 1}`, x, y, x + y + 0.5);
    else if (road) this.sprite(g, `${map.street[q] ? 'street' : 'road'}${road}_0`, x, y, x + y + 0.4);
    else this.sprite(g, `rail${rail}_0`, x, y, x + y + 0.4);
    if (road && !rail && this.tram.has(q)) this.sprite(g, `tramway${this.tram.get(q)}_0`, x, y, x + y + 0.45);
  }

  private open(part: Part): void {
    ({ ground: this.ground, fixed: this.fixed, shadows: this.shadows } = part);
  }

  private buildWild(): void {
    const { map } = this;
    const [part] = this.parts as [Part];
    this.open(part);
    for (const f of map.fields) this.sprite(this.ground, f.sprite, f.x, f.y, f.x + f.y);
    for (const p of map.plots) if (p.kind === 'pasture') for (let j = 0; j < p.d; j++) for (let i = 0; i < p.w; i++) this.sprite(this.ground, `pasture${1 + ((i * 3 + j) % 2)}_0`, p.x + i, p.y + j, p.x + i + p.y + j);
    for (let q = 0; q < map.n * map.n; q++) if (!map.street[q]) this.pave(q);
    for (const t of map.trees) this.block(t.sprite, t.x, t.y, 0.84 + 0.34 * fbm(map.seed + 70, t.x * 0.21, t.y * 0.21, 2)); // plamy światła maskują powtórzenia
    for (const f of map.fields) if (f.sprite.startsWith('orchard')) this.block(f.sprite, f.x, f.y);
    // płoty pastwisk; cztery boki tym samym odcinkiem ustawionym przy tylnej krawędzi pola
    for (const p of map.plots) if (p.kind === 'pasture') {
      for (const y of [p.y, p.y + p.d]) for (let i = 0; i < p.w; i++) this.sprite(this.fixed, 'paddock_0', p.x + i, y, p.x + i + 0.5 + y);
      for (const x of [p.x, p.x + p.w]) for (let j = 0; j < p.d; j++) this.sprite(this.fixed, 'paddock_1', x, p.y + j, x + p.y + j + 0.5);
      this.prop('trough_0', p.x, p.y, 0.6, 0.35);
    }
    for (const p of map.stations) this.block(`station_${p.turn}`, p.x, p.y, 1, NOBODY);
    part.sort();
    part.fresh.ground = part.fresh.objects = true;
  }

  private buildStreets(city: number): void {
    const part = this.parts[city + 1]!;
    this.open(part);
    part.ground.n = 0;
    for (const q of this.town.streets[city]!) this.pave(q);
    part.ground.sort();
    part.fresh.ground = true;
  }

  private buildCity(city: number, day: number, look: (p: Place) => Look | null, ad: (spot: string) => string | null): void {
    const { map } = this;
    const { road, spreads } = this.town;
    const part = this.parts[city + 1]!;
    this.open(part);
    this.fixed.n = 0;
    this.shadows.n = 0;
    for (const p of part.places) {
      const light = this.glow === p.id ? 1.28 : 1;
      const q = look(p);
      if (q) this.block(`${q.sprite}_${q.turn}`, p.x, p.y, light, q.color ? tint(q.color) : NOBODY, !!q.color, q.wash ?? 1);
      else if (p.type === 'hqbig' || p.sprite === 'galeria') for (let j = 0; j < p.d; j++) for (let i = 0; i < p.w; i++) this.block((i + j) % 2 ? 'park1_0' : 'plaza_0', p.x + i, p.y + j, light);
    }
    for (const q of part.spots) {
      if (q.grow > spreads[city]!) continue;
      const light = this.glow === q.id ? 1.28 : 1;
      const own = ad(q.id);
      const color = own ? tint(own) : NOBODY;
      if (q.kind === 'stop') this.prop(`stop_${q.turn}`, q.x, q.y, ...(q.turn ? [0.1, 0.5] : [0.5, 0.1]) as [number, number], light, color);
      else this.block(`${q.kind === 'way' ? 'billboard' : q.kind}_${q.turn}`, q.x, q.y, light, color);
    }
    this.town.each(city, day, (sprite, x, y) => this.block(sprite, x, y));
    for (const q of this.shores.get(city) ?? []) if (q.grow <= spreads[city]!) this.block(q.sprite, q.x, q.y);
    // latarnie i drzewa przy ulicach
    for (const q of this.town.streets[city]!) {
      const m = road[q]!;
      if ((m !== 5 && m !== 10) || this.stops.has(q)) continue;
      const [x, y] = [q % map.n, (q / map.n) | 0];
      const h = hash(map.seed + 60, x, y);
      const side = h < 0.5 ? 0.13 : 0.87;
      const at = (name: string, along: number, across: number) => this.prop(name, x, y, ...(m === 10 ? [along, across] : [across, along]) as [number, number]);
      if ((x + y) % 2) at(`lamp_${m === 10 ? 0 : 1}`, 0.5, 0.12);
      else at(`single${h < 0.6 ? 1 : 2}_0`, 0.3 + h * 0.4, side);
    }
    part.fixed.sort();
    part.shadows.sort();
    part.fresh.objects = true;
    part.stale = part.old = false;
    this.version++;
  }

  /** Wczytany zapis albo nowa firma: miasta od razu w stanie zgodnym z liczbą mieszkańców. */
  settle(populations: number[]): void {
    this.town.reset(populations);
    this.owned = '';
    for (const p of this.parts) p.drawn = -Infinity;
  }

  /**
   * Buduje od nowa listy obiektów miast, w których coś się zmieniło. Gdy zmienił się właściciel punktu, od razu te na ekranie,
   * a resztę po jednym mieście na klatkę; rosnące miasto najwyżej co 2 s. Dzięki temu gra nie przycina na telefonie.
   */
  refresh(now: number, day: number, populations: number[], mark: string, look: (p: Place) => Look | null, ad: (spot: string) => string | null, view: Box): void {
    mark += `|${this.glow}`;
    const grown = this.town.update(day, populations);
    for (const i of grown.buildings) this.parts[i + 1]!.stale = true;
    for (const i of grown.streets) this.parts[i + 1]!.stale = true;
    const cities = this.map.cities;
    if (!this.places) {
      this.places = true;
      for (const p of this.map.places) if (!p.host) this.parts[p.city + 1]!.places.push(p);
      for (const q of this.map.spots) if (q.kind !== 'bus' && q.kind !== 'tram') this.parts[q.city + 1]!.spots.push(q);
    }
    if (mark !== this.owned) for (const c of cities) this.parts[c.id + 1]!.old = true;
    this.owned = mark;
    let spare = 1;
    for (const c of cities) {
      const part = this.parts[c.id + 1]!;
      const first = part.drawn === -Infinity;
      if (first || grown.streets.includes(c.id)) this.buildStreets(c.id);
      const must = first || (part.old && part.seen(view));
      if (!must && !((part.old || (part.stale && now - part.drawn > 2000)) && spare-- > 0)) continue;
      part.drawn = now;
      this.buildCity(c.id, day, look, ad);
    }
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
    if (this.covers.size && (this.covers.get(Math.floor(ty) * this.map.n + Math.floor(tx)) ?? 0) - z > 2.5) list = this.under;
    list.add(tx + ty + lift + z * 0.01, px(tx, ty) + f[5], py(tx, ty) + f[6] - z * HEIGHT, f[3], f[4], f[1], f[2], f[3], f[4], f[0], alpha, light, color);
  }

  private readonly pick = { from: [] as number[], order: [] as number[] };
  private sorted = new Float64Array(0);
  /** Składa widoczne obiekty nieruchome i ruchome w jedną listę od najdalszych do najbliższych. */
  compose(moving: List, cam: Camera, w: number, h: number, out: Float32Array): { data: Float32Array; count: number } {
    moving.sort();
    const v = viewOf(cam, w, h);
    const lists = [...this.parts.map((p) => p.fixed), moving].filter((l) => l.meets(v));
    // najpierw wszystko, co widać, potem jedno sortowanie samych liczb: głębokość i numer
    let c = 0;
    const { from, order } = this.pick;
    lists.forEach((l, k) => {
      const { data: D, keys } = l;
      const [i, end] = l.band(v);
      for (let q = i; q < end; q++) {
        const o = q * STRIDE;
        if (D[o]! >= v.x1 || D[o]! + D[o + 2]! <= v.x0 || D[o + 1]! >= v.y1 || D[o + 1]! + D[o + 3]! <= v.y0) continue;
        from[c * 2] = k;
        from[c * 2 + 1] = o;
        order[c] = Math.round((keys[q]! + 8) * 4096) * 1048576 + c;
        c++;
      }
    });
    order.length = c;
    if (this.sorted.length < c) this.sorted = new Float64Array(c + 4096);
    const line = this.sorted.subarray(0, c);
    line.set(order);
    line.sort();
    if (out.length < c * STRIDE) out = new Float32Array((c + 2048) * STRIDE);
    for (let i = 0; i < c; i++) {
      const id = line[i]! % 1048576;
      const D = lists[from[id * 2]!]!.data;
      const o = from[id * 2 + 1]!;
      const t = i * STRIDE;
      for (let k = 0; k < STRIDE; k++) out[t + k] = D[o + k]!;
    }
    return { data: out, count: c };
  }
}
