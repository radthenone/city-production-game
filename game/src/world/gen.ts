// Generator świata: morze, rzeka, jeziora, miasta z funkcjami, zakłady, drogi, kolej, pola i lasy.
import { BIG_ORDER, HUGE_NAMES, HUGE_ORDER, BIG_SITES, CITIES, CITY_ORDER, FOOT, KIOSKS, NAMES, NEWCOMERS, POOL, RETAILERS, MALL_UNITS, MORE_NAMES, RURAL, SIGHTS, isHub, spread, type AdKind, type CityKind, type Newcomer, type SiteType, type Works } from './catalog';
import { fbm, hash, Rng } from './rng';
import * as way from './highway';
import * as sea from './shore';
import type { Shore } from './shore';
import { DIRS, findPath, TILE, type Cell } from './route';

/** Bok mapy w polach w dawnych układach (1 i 2) i w obecnym. */
const SMALL = 240;
const BIG = 480;
const HUGE = 720;

export interface Lot {
  x: number;
  y: number;
  w: number;
  d: number;
  turn: 0 | 1;
  /** Odległość od centrum 0..1 z odrobiną losu: im mniejsza, tym wcześniej i wyżej się zabudowuje. */
  rank: number;
  /** Tuż przed miejscem na centralę: zabudowa zostaje niska, żeby jej nie zasłonić. */
  low?: boolean;
  use: 'sight' | 'mix' | 'works' | 'park' | 'church' | 'town_hall' | 'school' | 'hospital' | 'stadium' | 'gas_station';
}
export interface City {
  id: number;
  kind: CityKind;
  name: string;
  x: number;
  y: number;
  radius: number;
  lots: Lot[];
  /** Prosta linia tramwajowa przez rynek; pusta, gdy miasto nie ma tramwajów. */
  tram: Cell[];
}
/** Miejsce na reklamę. Linie autobusów i tramwajów jeżdżą po całym mieście, więc ich położenie to rynek. */
export interface Spot {
  id: string;
  kind: AdKind;
  city: number;
  x: number;
  y: number;
  turn: 0 | 1;
  grow: number;
}
export interface Place {
  id: string;
  type: SiteType | 'station';
  city: number;
  x: number;
  y: number;
  w: number;
  d: number;
  turn: 0 | 1;
  gate: Cell; // pole drogi przed bramą
  sprite: string; // nazwa obrazka bez obrotu
  /** Miasto zbuduje ten punkt, gdy zabudowa sięgnie tak daleko (patrz `spread`); 0 = stoi od początku. */
  grow: number;
  /** Centrum handlowe, w którym jest ten lokal. */
  host?: string;
}
export interface Deco {
  sprite: string;
  x: number;
  y: number;
}
/** Pole farmy albo pastwisko mleczarni. */
export interface Plot {
  site: string;
  kind: 'field' | 'pasture';
  x: number;
  y: number;
  w: number;
  d: number;
}
export interface MapData {
  seed: number;
  layout: number;
  n: number;
  /** Odległość od brzegu w polach: dodatnia na lądzie, ujemna na wodzie. */
  land: Float32Array;
  forest: Float32Array;
  road: Uint8Array; // maska połączeń
  rail: Uint8Array;
  street: Uint8Array; // 1 = ulica miejska, wartość miasta + 1
  /** Kiedy powstaje ulica: 0 = od początku, inaczej zasięg zabudowy miasta. */
  paved: Float32Array;
  used: Uint8Array;
  cities: City[];
  places: Place[];
  stations: Place[];
  spots: Spot[];
  stops: Cell[]; // środek toru przy stacji
  fields: Deco[];
  trees: Deco[];
  plots: Plot[];
  seaSide: 0 | 1; // 0 = morze od +y, 1 = morze od +x
  quay: { x: number; y: number };
  /** Autostrady; w światach z dawnych układów ich nie ma. */
  high: way.Highway | null;
  /** Miasta nad jeziorem z plażą i molem. */
  shores: Shore[];
}

const FREE = 0;
const BLOCK = 1;
const LOT = 2;
const PLACE = 3;
const FIELD = 4;
const WOOD = 5;
const PLOT = 6;
// pas autostrady: droga i tor mogą przejść tylko na wprost pod spodem, w węźle wcale, a pobocze zostaje niezabudowane
const WAY_X = 7;
const WAY_Y = 8;
const KNOT = 9;
const VERGE = 10;
/** Promenada, plaża i jezioro przy mieście: nic innego tu nie stanie. */
const SHORE = 11;

const opp = (d: number) => d ^ 2;
/** Zostawia na liście tylko elementy spełniające warunek, w tej samej kolejności. */
function keep<T>(list: T[], ok: (q: T) => boolean): void {
  let k = 0;
  for (const q of list) if (ok(q)) list[k++] = q;
  list.length = k;
}

/**
 * Układ świata. Każda gra pamięta swój, żeby zapis trafił na te same miasta: 1 = centra handlowe na obrzeżach, 2 = w środku miast,
 * 3 = mapa cztery razy większa i zakłady także na wsi, 4 = dziewięć razy większa, 5 = autostrady,
 * 6 = miasta nad jeziorami, z plażą i molem, oraz miejsca dla turystów.
 * Zmiana, która przesuwa miejsca, dostaje kolejny numer.
 */
export const LAYOUT = 6;

/** Kolejne próby z innym ziarnem, aż powstanie mapa, na której wszystko jest połączone. */
export function generate(seed: number, layout = LAYOUT): MapData {
  for (let k = 0; k < 40; k++) {
    const m = attempt(seed, (seed + k * 7919) >>> 0, layout);
    if (m) return m;
  }
  throw new Error(`Nie udało się ułożyć mapy dla świata ${seed}`);
}

function attempt(id: number, seed: number, layout: number): MapData | null {
  const big = layout > 2;
  const huge = layout > 3;
  const motor = layout > 4;
  const coastal = layout > 5;
  const n = huge ? HUGE : big ? BIG : SMALL;
  const order = huge ? HUGE_ORDER : big ? BIG_ORDER : CITY_ORDER;
  const rng = new Rng(seed);
  const at = (x: number, y: number) => y * n + x;
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < n && y < n;
  const land = new Float32Array(n * n);
  const used = new Uint8Array(n * n);
  const road = new Uint8Array(n * n);
  const rail = new Uint8Array(n * n);
  const street = new Uint8Array(n * n);
  const seaSide = (hash(seed, 3, 9) < 0.5 ? 0 : 1) as 0 | 1;

  // --- woda -------------------------------------------------------------------------
  // (a, b): a wzdłuż brzegu, b w stronę morza
  const toAB = (x: number, y: number): Cell => (seaSide ? [y, x] : [x, y]);
  const fromAB = (a: number, b: number): Cell => (seaSide ? [b, a] : [a, b]);
  const base = n - rng.range(21, 25);
  const shore = (a: number) => base + (fbm(seed + 5, a * 0.045, 3.3) - 0.5) * 16 + (fbm(seed + 6, a * 0.2, 7.1, 2) - 0.5) * 3;
  const known = new Map<number, number>();
  const coast = (a: number) => {
    let v = known.get(a);
    if (v === undefined) known.set(a, (v = shore(a)));
    return v;
  };
  const lakes = Array.from({ length: huge ? rng.int(80, 106) : big ? rng.int(36, 48) : rng.int(9, 14) }, () => ({ x: rng.range(14, n - 14), y: rng.range(14, n - 14), r: big ? 3.5 + 11 * rng.next() ** 2 : rng.range(3.5, 8.5), s: rng.range(0.6, 1.5) }));
  const mouths: number[] = [];
  const riverDist = new Float32Array(n * n).fill(9);
  for (const [lo, hi] of big ? [[0.12, 0.42], [0.58, 0.88]] as const : [[0.25, 0.75]] as const) {
    const river: Cell[] = [];
    let a = rng.range(n * lo, n * hi);
    const p = rng.range(0, 6);
    for (let b = -2; b < n; b += 0.5) {
      a += (Math.sin(b * 0.07 + p) * 0.35 + (fbm(seed + 9, b * 0.06, 1.5) - 0.5) * 1.6) * 0.5;
      a = Math.min(n - 12, Math.max(12, a));
      river.push([a, b]);
      if (b > coast(a) + 3) break;
    }
    mouths.push(river[river.length - 1]![0]);
    river.forEach(([u, b], i) => {
      const w = 0.9 + (big ? 1.3 : 0.9) * (i / river.length);
      const [rx, ry] = fromAB(u, b);
      for (let y = Math.floor(ry - 6); y <= ry + 6; y++) {
        for (let x = Math.floor(rx - 6); x <= rx + 6; x++) {
          if (inside(x, y)) riverDist[at(x, y)] = Math.min(riverDist[at(x, y)]!, Math.hypot(x + 0.5 - rx, y + 0.5 - ry) - w);
        }
      }
    });
  }
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const [a, b] = toAB(x + 0.5, y + 0.5);
      land[at(x, y)] = Math.max(-6, Math.min(6, coast(a) - b, riverDist[at(x, y)]!));
    }
  }
  // jezioro sprawdza tylko swoją okolicę: dalej i tak wychodzi więcej niż 6
  for (const l of lakes) {
    const ry = l.r * 1.65 + 6;
    const rx = ry / l.s;
    for (let y = Math.max(0, Math.floor(l.y - ry)); y < Math.min(n, l.y + ry); y++) for (let x = Math.max(0, Math.floor(l.x - rx)); x < Math.min(n, l.x + rx); x++) {
      const wob = 0.35 + fbm(seed + 20, x * 0.13, y * 0.13, 3) * 1.3;
      const v = Math.hypot((x - l.x) * l.s, y - l.y) - l.r * wob;
      if (v < land[at(x, y)]!) land[at(x, y)] = Math.max(-6, v);
    }
  }
  const dry = (x: number, y: number) => inside(x, y) && land[at(x, y)]! > 0.75;
  const freeRect = (x: number, y: number, w: number, d: number, pad = 0) => {
    for (let j = y - pad; j < y + d + pad; j++) for (let i = x - pad; i < x + w + pad; i++) if (!dry(i, j) || used[at(i, j)] || road[at(i, j)] || rail[at(i, j)]) return false;
    return x - pad > 1 && y - pad > 1 && x + w + pad < n - 1 && y + d + pad < n - 1;
  };
  const mark = (x: number, y: number, w: number, d: number, v: number) => {
    for (let j = y; j < y + d; j++) for (let i = x; i < x + w; i++) if (inside(i, j)) used[at(i, j)] = v;
  };

  // --- autostrady: najpierw ich przebieg, a miasta staną obok --------------------------
  let lines: way.Line[] = [];
  if (motor) {
    // woda zliczona narastająco; rzeki nie wolno zasypać, więc waży bardzo dużo
    const sum = new Float64Array((n + 1) * (n + 1));
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const q = at(x, y);
      sum[(y + 1) * (n + 1) + x + 1] = (riverDist[q]! < 1.2 ? 1000 : land[q]! < 1.2 ? 1 : 0) + sum[y * (n + 1) + x + 1]! + sum[(y + 1) * (n + 1) + x]! - sum[y * (n + 1) + x]!;
    }
    const bad = (x: number, y: number, w: number, d: number) => (x < 2 || y < 2 || x + w > n - 2 || y + d > n - 2 ? 1e6 : sum[(y + d) * (n + 1) + x + w]! - sum[y * (n + 1) + x + w]! - sum[(y + d) * (n + 1) + x]! + sum[y * (n + 1) + x]!);
    let found: way.Line[] | null = null;
    for (let k = 0; k < 60 && !found; k++) found = way.plan(n, rng, seaSide, bad, coast);
    if (!found) return null;
    lines = found;
    for (const l of lines) {
      const code = l.axis ? WAY_Y : WAY_X;
      for (let t = l.from; t < l.to; t += 0.5) {
        const p = way.spot(l, t);
        const [cx, cy] = [p.x / TILE, p.y / TILE];
        for (let y = Math.floor(cy - 5); y <= cy + 5; y++) for (let x = Math.floor(cx - 5); x <= cx + 5; x++) {
          if (!inside(x, y)) continue;
          const far = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
          if (far < 2.4) used[at(x, y)] = code;
          else if (far < 4.4 && (!used[at(x, y)] || (far < 3.5 && used[at(x, y)] === BLOCK))) used[at(x, y)] = far < 3.5 ? VERGE : BLOCK;
        }
      }
    }
    for (const l of lines) for (const p of l.pins) if (p.kind !== 'edge') {
      const [x, y, w, d] = way.zone(l, p);
      mark(x, y, w, d, KNOT);
      for (let j = y; j < y + d; j++) for (let i = x; i < x + w; i++) land[at(i, j)] = Math.max(land[at(i, j)]!, 1.4);
    }
    // przedłużenia dróg pod węzłami i końce autostrad też muszą zostać wolne
    for (const c of [...way.crossings(lines).flatMap((q) => q.ends), ...way.terminals(lines)]) {
      if (!dry(...c)) return null;
      used[at(...c)] = BLOCK;
    }
  }
  /** Odległość od najbliższej osi autostrady. */
  const toWay = (x: number, y: number) => Math.min(...lines.map((l) => {
    const [u, v] = l.axis ? [y, x] : [x, y];
    const [lat, slope] = way.lateral(l, u);
    return u > l.to + 6 ? 99 : Math.abs(v - lat) / Math.hypot(1, slope);
  }), 99);
  const knots = lines.flatMap((l) => l.pins.filter((p) => p.kind === 'town').map((p): Cell => (l.axis ? [p.lat, p.t] : [p.t, p.lat])));

  // --- położenie miast ----------------------------------------------------------------
  const sites: { kind: CityKind; x: number; y: number }[] = [];
  let quay = { x: 0, y: 0 };
  const shores: Shore[] = [];
  for (const [nth, kind] of order.entries()) {
    const r = CITIES[kind].radius;
    let best: Cell | null = null;
    let lake: Shore | null = null;
    const seaside = coastal && sea.wants(seed, nth, kind);
    const apart = ([x0, y0, x1, y1]: [number, number, number, number]) => sites.every((s) => Math.hypot(Math.max(x0 - s.x, s.x - x1, 0), Math.max(y0 - s.y, s.y - y1, 0)) > CITIES[s.kind].radius + 9) && shores.map((s) => sea.bounds(s)).every((q) => x0 > q[2] + 3 || x1 < q[0] - 3 || y0 > q[3] + 3 || y1 < q[1] - 3);
    let score = -Infinity;
    for (let t = 0; t < 320; t++) {
      let x: number;
      let y: number;
      if (kind === 'port') {
        const a = rng.range(26, n - 26);
        if (mouths.some((m) => Math.abs(a - m) < 14)) continue;
        [x, y] = fromAB(a, coast(a) - r - 5);
      } else [x, y] = [rng.range(r + 7, n - r - 7), rng.range(r + 7, n - r - 7)];
      x = Math.round(x);
      y = Math.round(y);
      const gap = Math.min(...sites.map((s) => Math.hypot(s.x - x, s.y - y) - CITIES[s.kind].radius - r), 60);
      if (gap < 15) continue;
      if (motor && (toWay(x, y) < r + 7 || knots.some((k) => Math.max(Math.abs(k[0] - x), Math.abs(k[1] - y)) < r + 15))) continue;
      if (shores.map((s) => sea.bounds(s)).some((q) => Math.hypot(Math.max(q[0] - x, x - q[2], 0), Math.max(q[1] - y, y - q[3], 0)) < r + 9)) continue;
      // rynek i miejsce na centrum handlowe muszą być na suchym
      if (big) {
        let wet = false;
        for (let j = -6; j <= 6 && !wet; j++) for (let i = -6; i <= 6 && !wet; i++) wet = !dry(x + i, y + j);
        if (wet) continue;
      }
      let ok = 0;
      let all = 0;
      for (let j = -r; j <= r; j += 2) for (let i = -r; i <= r; i += 2) {
        if (Math.hypot(i, j) > r) continue;
        all++;
        if (dry(x + i, y + j)) ok++;
      }
      // na dużej mapie większe miasta stają daleko od siebie, a małe wypełniają luki
      const room = !big ? -Math.abs(gap - 24) * 0.5 : r > 10 ? Math.min(gap, 60) * 0.9 : -Math.abs(gap - 26) * 0.4;
      // większe miasta trzymają się węzłów autostrady
      const ramp = motor && r > 10 ? Math.max(0, Math.min(...knots.map((k) => Math.hypot(k[0] - x, k[1] - y))) - r - 26) * 0.35 : 0;
      let v = (ok / all) * 100 + room - ramp + rng.next() * (big ? 26 : 12);
      if (ok / all <= (big ? 0.86 : 0.8) || v + (seaside ? 80 : 0) <= score) continue;
      const bay = seaside ? sea.plan(seed, nth, sites.length, x, y, r, n, (i, j) => !used[at(i, j)], dry, apart) : null;
      if (bay) v += 80;
      if (v > score) [best, score, lake] = [[x, y], v, bay];
    }
    if (!best && kind === 'town') continue;
    if (!best) return null;
    sites.push({ kind, x: best[0], y: best[1] });
    if (lake) shores.push(lake);
  }
  for (const s of shores) {
    const [x0, y0, x1, y1] = sea.bounds(s, 6).map(Math.round) as [number, number, number, number];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (!inside(x, y)) continue;
      const q = at(x, y);
      const [u, v] = sea.local(s, x, y);
      const d = sea.depth(seed, s, x, y);
      if (u <= s.street) continue;
      if (d < 6) land[q] = Math.max(-6, Math.min(land[q]!, Math.max(d, u <= s.street + sea.PROM ? 1.5 : -6)));
      if ((d < 2.4 || (Math.abs(v) <= s.half + 1 && u < s.street + sea.WATER)) && !used[q]) used[q] = SHORE;
    }
  }

  // --- port: nabrzeże na brzegu, przed nim głęboka woda --------------------------------
  const places: Place[] = [];
  const stations: Place[] = [];
  const spots: Spot[] = [];
  const paved = new Float32Array(n * n);
  const stops: Cell[] = [];
  const turnOf = seaSide;
  const size = (type: SiteType | 'station', turn: number): Cell => (turn ? [FOOT[type][1], FOOT[type][0]] : [...FOOT[type]] as Cell);
  {
    const s = sites[0]!;
    const [a] = toAB(s.x, s.y);
    const a0 = Math.round(a) - 2;
    const b0 = Math.round(Math.min(...[0, 1, 2, 3, 4].map((i) => coast(a0 + i)))) - 3;
    if (b0 + 4 > n - 12) return null;
    for (let i = -4; i < 9; i++) for (let j = -2; j < n - b0; j++) {
      const [x, y] = fromAB(a0 + i, b0 + j);
      if (!inside(x, y)) continue;
      const q = at(x, y);
      const on = i >= 0 && i < 5;
      if (on && j < 4) land[q] = Math.max(land[q]!, 1);
      else if (on && j >= 4) land[q] = Math.min(land[q]!, j === 4 ? -1 : -2);
      else if (j >= 5) land[q] = Math.min(land[q]!, -1.5);
    }
    const [px, py] = fromAB(a0, b0);
    const [w, d] = size('port', turnOf);
    if (!freeRect(px, py, w, d)) return null;
    mark(px, py, w, d, PLACE);
    // brama od strony lądu
    const [gx, gy] = fromAB(a0 + 2, b0 - 1);
    if (!dry(gx, gy)) return null;
    places.push({ id: 'port', type: 'port', city: 0, x: px, y: py, w, d, turn: turnOf, gate: [gx, gy], sprite: 'port', grow: 0 });
    const [qx, qy] = fromAB(a0 + 2.5, b0 + 4);
    quay = { x: qx, y: qy };
  }

  // --- ulice i działki --------------------------------------------------------------------
  const link = (mask: Uint8Array, a: Cell, b: Cell) => {
    const d = DIRS.findIndex(([dx, dy]) => a[0] + dx === b[0] && a[1] + dy === b[1]);
    mask[at(...a)]! |= 1 << d;
    mask[at(...b)]! |= 1 << opp(d);
  };
  const cities: City[] = [];
  const count: Record<string, number> = {};
  const addPlace = (type: SiteType, city: number, x: number, y: number, w: number, d: number, at0: { turn: 0 | 1; gate: Cell }, grow = 0) => {
    const k = (count[type] = (count[type] ?? 0) + 1);
    places.push({ id: `${type}${k}`, type, city, x, y, w, d, ...at0, sprite: type === 'kiosk' ? `kiosk${1 + (k % KIOSKS)}` : type === 'mall' && layout > 1 ? 'galeria' : type, grow });
  };
  for (const [id, s] of sites.entries()) {
    const prof = CITIES[s.kind];
    // jezioro zabiera miastu jedną stronę, więc po pozostałych sięga trochę dalej
    const bay = shores.find((q) => q.city === id);
    const R = Math.round(prof.radius * (bay ? 1.12 : 1));
    const round = (x: number, y: number) => Math.hypot(x - s.x, y - s.y) / (R * (0.82 + fbm(seed + 31 + id, x * 0.13, y * 0.13, 2) * 0.42));
    // nad wodą miasto rośnie z dwóch środków: rynku i bulwaru, a za bulwarem już go nie ma
    const shape = !bay ? round : (x: number, y: number) => {
      const [u, v] = sea.local(bay, x, y);
      return u > bay.street ? 9 : Math.min(round(x, y), 0.16 + Math.hypot((bay.street - u) * 1.3, v * 0.7) / (R * 1.02));
    };
    // przy rynku kwartał w sam raz na centrum handlowe, frontem do jednej z dwóch głównych ulic
    const central = layout > 1 && s.kind !== 'town';
    const across = hash(seed, id, 41) < 0.5;
    const lines = (c: number, back = 0, ahead = 0) => {
      const out = [c];
      for (const sign of [-1, 1]) for (let p = c; Math.abs(p - c) < R + 4;) {
        const step = rng.pick([3, 3, 4, 4, 5]);
        out.push((p += sign * ((p === c && (sign < 0 ? back : ahead)) || step)));
      }
      return out;
    };
    const xs = new Set(!central ? lines(s.x) : across ? lines(s.x, 0, 5) : lines(s.x, 4));
    const ys = new Set(!central ? lines(s.y) : across ? lines(s.y, 4) : lines(s.y, 0, 5));
    if (bay) {
      const [own, c] = bay.axis ? [ys, s.y] : [xs, s.x];
      for (const p of own) if (p > c && p > c + bay.street - 3) own.delete(p);
      own.add(c + bay.street);
    }
    const isStreet = (x: number, y: number) => (xs.has(x) || ys.has(y)) && shape(x, y) < 1 && dry(x, y) && !used[at(x, y)];
    // zostaje tylko część połączona z rynkiem
    const seen = new Set<number>();
    const stack: Cell[] = [[s.x, s.y]];
    if (!isStreet(s.x, s.y)) return null;
    while (stack.length) {
      const [x, y] = stack.pop()!;
      if (seen.has(at(x, y))) continue;
      seen.add(at(x, y));
      for (const [dx, dy] of DIRS) if (isStreet(x + dx, y + dy)) stack.push([x + dx, y + dy]);
    }
    for (const q of seen) {
      const x = q % n;
      const y = (q / n) | 0;
      street[q] = id + 1;
      paved[q] = Math.max(0.01, shape(x, y) - 0.05);
      DIRS.forEach(([dx, dy], d) => {
        if (seen.has(at(x + dx, y + dy))) road[q]! |= 1 << d;
      });
    }
    // ślepe końcówki długości 1 tylko psują obraz
    for (let pass = 0; pass < 2; pass++) for (const q of seen) {
      const m = road[q]!;
      if (!m || (m & (m - 1)) !== 0) continue;
      const d = Math.log2(m);
      const o = q + DIRS[d]![0] + DIRS[d]![1] * n;
      road[q] = 0;
      street[q] = 0;
      road[o]! &= ~(1 << opp(d));
    }
    const city: City = { id, kind: s.kind, name: rng.pick((coastal ? POOL : big ? [...NAMES[s.kind], ...(MORE_NAMES[s.kind] ?? []), ...((huge && HUGE_NAMES[s.kind]) || [])] : NAMES[s.kind]).filter((q) => !cities.some((c) => c.name === q))), x: s.x, y: s.y, radius: R, lots: [], tram: [] };
    cities.push(city);
    // przedłużenia ulic zostają wolne, żeby drogi miały którędy wyjechać z miasta
    for (let y = s.y - R - 6; y <= s.y + R + 6; y++) for (let x = s.x - R - 6; x <= s.x + R + 6; x++) {
      if (inside(x, y) && (xs.has(x) || ys.has(y)) && !used[at(x, y)] && !road[at(x, y)] && shape(x, y) < 1.3) used[at(x, y)] = BLOCK;
    }
    const isRoad = (x: number, y: number) => inside(x, y) && road[at(x, y)]! > 0;
    const front = (x: number, y: number, w: number, d: number): { turn: 0 | 1; gate: Cell } | null => {
      for (let i = Math.floor(w / 2); i < w; i++) if (isRoad(x + i, y + d)) return { turn: 0, gate: [x + i, y + d] };
      for (let j = Math.floor(d / 2); j < d; j++) if (isRoad(x + w, y + j)) return { turn: 1, gate: [x + w, y + j] };
      for (let i = 0; i < w; i++) if (isRoad(x + i, y - 1)) return { turn: 0, gate: [x + i, y - 1] };
      for (let j = 0; j < d; j++) if (isRoad(x - 1, y + j)) return { turn: 1, gate: [x - 1, y + j] };
      return null;
    };
    if (central) {
      const [w, d] = size('mall', across ? 0 : 1);
      const [x, y] = across ? [s.x + 1, s.y - d] : [s.x - w, s.y + 1];
      const gate: Cell = across ? [x + (w >> 1), y + d] : [x + w, y + (d >> 1)];
      if (!freeRect(x, y, w, d) || !isRoad(...gate)) return null;
      mark(x, y, w, d, PLACE);
      // duże miasto ma je od razu, w mniejszym działka jest skwerem, dopóki miasto nie urośnie
      const now = spread(s.kind, prof.population);
      addPlace('mall', id, x, y, w, d, { turn: across ? 0 : 1, gate }, prof.shops.mall ? 0 : now + (prof.later.mall ? 0.08 : 0.2));
    }
    // punkty handlowe i działka pod siedzibę firmy: od rynku po obrzeża
    const cells: Cell[] = [];
    for (let y = s.y - R - 4; y <= s.y + R + 4; y++) for (let x = s.x - R - 4; x <= s.x + R + 4; x++) if (inside(x, y) && shape(x, y) < 1.12) cells.push([x, y]);
    cells.sort((a, b) => shape(...a) - shape(...b));
    const now = spread(s.kind, prof.population);
    const trade: [SiteType, number, boolean][] = [['hqbig', 0.2, true], ['hq', 0.14, true], ['hq', 0.34, true], ['hq', 0.5, true]];
    if (prof.ads.metro) trade.push(['hqbig', 0.42, true]);
    const reach: Partial<Record<SiteType, number>> = { store: 0.02, supermarket: 0.2, carshop: 0.35, kiosk: 0.1 };
    for (const type of RETAILERS) {
      const [first, more] = [prof.shops[type] ?? 0, prof.later[type] ?? 0];
      for (let k = 0; k < first; k++) trade.push([type, reach[type]! + (k / first) * (now - 0.08 - reach[type]!), true]);
      for (let k = 0; k < more; k++) trade.push([type, now + 0.06 + ((k + 0.3) / more) * (0.94 - now), false]);
    }
    trade.sort((a, b) => FOOT[b[0]][0] - FOOT[a[0]][0]);
    for (const [type, r0, open] of trade) {
      const [w, d] = FOOT[type];
      const from = Math.max(0, cells.findIndex(([x, y]) => shape(x, y) > r0));
      const spot = [...cells.slice(from), ...cells.slice(0, from).reverse()].find(([x, y]) => freeRect(x, y, w, d) && front(x, y, w, d));
      if (!spot) {
        if (big) continue;
        return null;
      }
      mark(...spot, w, d, PLACE);
      addPlace(type, id, ...spot, w, d, front(...spot, w, d)!, open ? 0 : shape(spot[0] + w / 2, spot[1] + d / 2) + 0.05);
    }
    // tramwaj: dłuższa z dwóch prostych ulic przez rynek
    if (prof.ads.tram) {
      const line = (axis: 0 | 1) => {
        const out: Cell[] = [[s.x, s.y]];
        for (const d of axis ? [0, 2] : [3, 1]) for (let [x, y]: Cell = [s.x, s.y]; road[at(x, y)]! & (1 << d);) {
          [x, y] = [x + DIRS[d]![0], y + DIRS[d]![1]];
          if (street[at(x, y)] !== id + 1) break;
          if (d === 0 || d === 3) out.unshift([x, y]);
          else out.push([x, y]);
        }
        return out;
      };
      const [a, b] = [line(0), line(1)];
      city.tram = a.length >= b.length ? a : b;
    }

    const put = (x: number, y: number, w: number, d: number, use: Lot['use']) => {
      const f = front(x, y, w, d);
      if (!f || !freeRect(x, y, w, d)) return false;
      mark(x, y, w, d, LOT);
      const rank = shape(x + w / 2, y + d / 2) + (hash(seed, x, y) - 0.5) * 0.24;
      city.lots.push({ x, y, w, d, turn: f.turn, rank: Math.max(0, rank), use });
      return true;
    };
    const special: [Lot['use'], number, number, number][] = [['town_hall', 2, 2, 0.15], ['church', 2, 2, 0.35], ['school', 2, 2, 0.55], ['gas_station', 2, 1, 0.8]];
    if (prof.full > 40_000) special.push(['hospital', 3, 2, 0.6], ['stadium', 3, 3, 0.7]);
    if (s.kind === 'capital') special.push(['school', 2, 2, 0.8], ['church', 2, 2, 0.75], ['gas_station', 2, 1, 0.6]);
    if (coastal) for (let k = 0, many = SIGHTS[s.kind]; k < many; k++) special.push(['sight', 2, 2, 0.12 + (0.6 * k) / many]);
    // duże działki pod wieżowce i biurowce, zanim drobna zabudowa zajmie całe kwartały
    if (coastal && R > 13) for (let k = 0; k < R - 6; k++) special.push(['mix', 2, 2, 0.15 + (0.55 * k) / (R - 6)]);
    for (const [use, w, d, r0] of special) {
      const from = cells.findIndex(([x, y]) => shape(x, y) > r0);
      for (const [x, y] of cells.slice(Math.max(0, from))) {
        const f = front(x, y, w, d);
        if (f && (f.turn === 0 || w === d) && put(x, y, w, d, use)) break;
        if (w !== d) {
          const g = front(x, y, d, w);
          if (g?.turn === 1 && put(x, y, d, w, use)) break;
        }
      }
    }
    for (const [x, y] of cells) {
      const h = hash(seed + 77, x, y);
      const q = shape(x, y);
      const works = q > 0.55 && fbm(seed + 88, x * 0.18, y * 0.18, 2) < (coastal && s.kind === 'port' ? 0.5 : prof.works) * 0.95 + 0.06;
      const use = works ? 'works' : 'mix';
      if (h < (q < 0.7 ? 0.8 : 0.45) && put(x, y, 2, 2, h > 0.76 && !works ? 'park' : use)) continue;
      if (h < 0.92) {
        const f = front(x, y, 2, 1);
        if (f?.turn === 0 && put(x, y, 2, 1, use)) continue;
        const g = front(x, y, 1, 2);
        if (g?.turn === 1 && put(x, y, 1, 2, use)) continue;
      }
      put(x, y, 1, 1, h > 0.94 ? 'park' : 'mix');
    }
    // podwórka bez dostępu do ulicy
    for (const [x, y] of cells) if (shape(x, y) < 0.98 && freeRect(x, y, 1, 1)) {
      mark(x, y, 1, 1, LOT);
      city.lots.push({ x, y, w: 1, d: 1, turn: 0, rank: shape(x, y), use: 'park' });
    }
    // miejsca na reklamę: od rynku po obrzeża, w odstępach
    const add = (kind: AdKind, k: number, x: number, y: number, turn: 0 | 1, grow: number) => spots.push({ id: `${kind}${id}.${k}`, kind, city: id, x, y, turn, grow });
    for (const kind of ['bus', 'tram'] as const) for (let k = 0; k < (prof.ads[kind] ?? 0); k++) add(kind, k, s.x, s.y, 0, k ? 0.45 + k * 0.17 : 0);
    const mine = () => spots.filter((q) => q.city === id && q.kind !== 'bus' && q.kind !== 'tram');
    const clear = (x: number, y: number) => mine().every((q) => Math.hypot(q.x - x, q.y - y) > 3.5);
    const spots1 = city.lots.filter((l) => l.w === 1 && l.d === 1 && (l.use === 'mix' || l.use === 'park') && front(l.x, l.y, 1, 1)).sort((a, b) => a.rank - b.rank);
    for (const kind of ['metro', 'billboard'] as const) for (let k = 0, many = prof.ads[kind] ?? 0; k < many; k++) {
      const r0 = 0.12 + (k / many) * 0.72;
      const l = spots1.find((q) => q.rank > r0 && clear(q.x, q.y));
      if (!l) continue;
      city.lots.splice(city.lots.indexOf(l), 1);
      spots1.splice(spots1.indexOf(l), 1);
      add(kind, k, l.x, l.y, l.turn, l.rank < now - 0.04 ? 0 : l.rank + 0.05);
    }
    const straights = cells.filter(([x, y]) => (road[at(x, y)] === 5 || road[at(x, y)] === 10) && street[at(x, y)]);
    for (let k = 0, many = prof.ads.stop ?? 0; k < many; k++) {
      const c = straights.find(([x, y]) => shape(x, y) > 0.08 + (k / many) * 0.72 && clear(x, y));
      if (c) add('stop', k, ...c, road[at(...c)] === 10 ? 0 : 1, shape(...c) < now - 0.04 ? 0 : shape(...c) + 0.03);
    }
  }

  // --- stacje: tor biegnie tyłem budynku --------------------------------------------------
  const seeRail: { cells: Cell[]; city: number }[] = [];
  for (const c of cities) {
    let done = false;
    for (let r = c.radius * 0.9; r < c.radius + 13 && !done; r += 0.7) {
      const start = rng.range(0, 6.28);
      for (let k = 0; k < 24 && !done; k++) {
        const ang = start + (k / 24) * Math.PI * 2;
        const cx = Math.round(c.x + Math.cos(ang) * r);
        const cy = Math.round(c.y + Math.sin(ang) * r);
        const turn = ((k + c.id) % 2) as 0 | 1;
        const [w, d] = size('station', turn);
        // miejsce na budynek, tor (z zapasem na długość składu) i drogę dojazdową
        const okLot = turn ? freeRect(cx, cy, w + 1, d) : freeRect(cx, cy, w, d + 1);
        const okRail = turn ? freeRect(cx - 2, cy - 4, 2, d + 8) : freeRect(cx - 4, cy - 2, w + 8, 2);
        if (!okLot || !okRail) continue;
        mark(cx, cy, w, d, PLACE);
        const track: Cell[] = [];
        for (let i = -3; i < 7; i++) track.push(turn ? [cx - 1, cy + i] : [cx + i, cy - 1]);
        track.forEach((q) => (used[at(...q)] = BLOCK));
        seeRail.push({ cells: track, city: c.id });
        stops.push(track[5]!);
        stations.push({ id: `station${c.id}`, type: 'station', city: c.id, x: cx, y: cy, w, d, turn, gate: turn ? [cx + w, cy + 2] : [cx + 2, cy + d], sprite: 'station', grow: 0 });
        used[at(...stations[stations.length - 1]!.gate)] = BLOCK;
        done = true;
      }
    }
    if (!done) return null;
  }

  // --- zakłady wokół miast --------------------------------------------------------------------
  const wanted = cities.flatMap((c) => {
    const { shops, later, sites: works } = CITIES[c.kind];
    const malls = Array.from({ length: layout > 1 ? 0 : (shops.mall ?? 0) + (later.mall ?? 0) }, (_, k) => ['mall', c, k < (shops.mall ?? 0) ? 0 : 0.78 + 0.16 * k] as const);
    return [...malls, ...works.map((type) => [type, c, 0] as const), ...(big ? BIG_SITES[c.kind] : []).map((type) => [type, c, 0] as const)];
  });
  for (const [type, c, grow] of wanted) {
    let done = false;
    for (let r = c.radius + (type === 'mall' ? -1 : 1); r < c.radius + 19 && !done; r += 0.5) {
      const start = rng.range(0, 6.28);
      for (let k = 0; k < 30 && !done; k++) {
        const ang = start + (k / 30) * Math.PI * 2;
        const turn = rng.int(0, 1) as 0 | 1;
        const [w, d] = size(type, turn);
        const x = Math.round(c.x + Math.cos(ang) * r - w / 2);
        const y = Math.round(c.y + Math.sin(ang) * r - d / 2);
        const [ew, ed] = turn ? [w + 1, d] : [w, d + 1];
        if (!freeRect(x, y, ew, ed, 1)) continue;
        const gate: Cell = turn ? [x + w, y + (d >> 1)] : [x + (w >> 1), y + d];
        mark(x, y, w, d, PLACE);
        used[at(...gate)] = BLOCK;
        addPlace(type, c.id, x, y, w, d, { turn, gate }, grow);
        done = true;
      }
    }
    if (!done && !big) return null;
  }

  // --- kolej: drzewo rozpinające stacje i jedna pętla ----------------------------------------------
  const solid = (x: number, y: number) => used[at(x, y)] === LOT || used[at(x, y)] === PLACE || used[at(x, y)] === PLOT || used[at(x, y)] === KNOT || used[at(x, y)] === SHORE;
  const lane = (q: number) => used[q] === WAY_X || used[q] === WAY_Y;
  /** Pas autostrady przecina się tylko w poprzek jej osi. */
  const under = (q: number, d: number) => (!lane(q) ? 0 : d % 2 === (used[q] === WAY_X ? 1 : 0) ? Infinity : 1);
  const water = (x: number, y: number) => land[at(x, y)]! <= 0.75;
  for (const t of seeRail) t.cells.forEach((c, i) => i && link(rail, t.cells[i - 1]!, c));
  const inTrack = new Set(seeRail.flatMap((t) => t.cells.map((c) => at(...c))));
  const gates = new Set([...places, ...stations].map((p) => at(...p.gate)));
  const railCost = (x: number, y: number, d: number) => {
    const q = at(x, y);
    if (solid(x, y) || gates.has(q)) return Infinity;
    if (street[q]) {
      // przejazd przez ulicę tylko w poprzek prostego odcinka
      const m = road[q]!;
      return (m === 5 && d % 2 === 1) || (m === 10 && d % 2 === 0) ? 5 : Infinity;
    }
    if (inTrack.has(q)) return (rail[q]! & 5 && d % 2 === 0) || (rail[q]! & 10 && d % 2 === 1) ? 0.6 : Infinity;
    if (rail[q]) return 0.4;
    return (water(x, y) ? 5 : 1) + under(q, d);
  };
  const joinRail = (a: number, b: number): boolean => {
    const goalCells = seeRail[b]!.cells;
    const ends = [goalCells[0]!, goalCells[goalCells.length - 1]!];
    let best: Cell[] | null = null;
    for (const [i, s] of [seeRail[a]!.cells[0]!, seeRail[a]!.cells[seeRail[a]!.cells.length - 1]!].entries()) {
      const horiz = seeRail[a]!.cells[0]![1] === seeRail[a]!.cells[1]![1];
      const startDir = horiz ? (i ? 1 : 3) : i ? 2 : 0;
      const p = findPath({ n, cost: railCost, straight: (x, y) => water(x, y) || lane(at(x, y)) || street[at(x, y)]! > 0 || inTrack.has(at(x, y)), turn: 3.5, startDir, ...(big && { pull: 1 }) }, s, (x, y) => ends.some((e) => e[0] === x && e[1] === y), big ? goalCells[4] : undefined);
      if (p && (!best || p.length < best.length)) best = p;
    }
    if (!best) return false;
    best.forEach((c, i) => i && link(rail, best[i - 1]!, c));
    return true;
  };
  const joined = new Set([0]);
  const near = (a: number, b: number) => Math.hypot(stops[a]![0] - stops[b]![0], stops[a]![1] - stops[b]![1]);
  while (joined.size < cities.length) {
    let pair: Cell | null = null;
    for (const a of joined) for (let b = 0; b < cities.length; b++) if (!joined.has(b) && (!pair || near(a, b) < near(...pair))) pair = [a, b];
    if (!joinRail(...pair!)) return null;
    joined.add(pair![1]);
  }

  // --- drogi ----------------------------------------------------------------------------------------
  const crossable = (q: number, d: number) => (rail[q] === 5 && d % 2 === 1) || (rail[q] === 10 && d % 2 === 0);
  const roadCost = (x: number, y: number, d: number) => {
    const q = at(x, y);
    if (solid(x, y)) return Infinity;
    if (road[q]) return rail[q] ? (road[q]! & (1 << d) ? 0.5 : Infinity) : street[q] ? 0.5 : 0.3;
    if (rail[q]) return !water(x, y) && crossable(q, d) && !inTrack.has(q) && !lane(q) ? 3 : Infinity;
    return (water(x, y) ? 5 : 1) + under(q, d);
  };
  const straight = (x: number, y: number) => water(x, y) || rail[at(x, y)]! > 0 || lane(at(x, y));
  const network = new Set<number>();
  const flood = (q0: number) => {
    const st = [q0];
    while (st.length) {
      const q = st.pop()!;
      if (network.has(q)) continue;
      network.add(q);
      DIRS.forEach(([dx, dy], d) => road[q]! & (1 << d) && st.push(q + dx + dy * n));
    }
  };
  const build = (from: Cell, goal: (x: number, y: number) => boolean, hint?: Cell): Cell[] | null => {
    const p = findPath({ n, cost: roadCost, straight, turn: 0.8, ...(big && { pull: 0.5 }) }, from, (x, y) => goal(x, y) && !straight(x, y), hint);
    p?.forEach((c, i) => i && link(road, p[i - 1]!, c));
    return p;
  };
  flood(at(cities[1]!.x, cities[1]!.y));
  const rest = cities.filter((c) => c.id !== 1);
  while (rest.length) {
    // najbliższe jeszcze nie podłączone miasto
    const links = cities.filter((c) => network.has(at(c.x, c.y)));
    rest.sort((a, b) => Math.min(...links.map((l) => Math.hypot(l.x - a.x, l.y - a.y))) - Math.min(...links.map((l) => Math.hypot(l.x - b.x, l.y - b.y))));
    const c = rest.shift()!;
    const l = links.sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0]!;
    if (!network.has(at(c.x, c.y)) && !build([c.x, c.y], (x, y) => network.has(at(x, y)), [l.x, l.y])) return null;
    flood(at(c.x, c.y));
    if (big) continue; // ponowne przejście całej sieci trwałoby na dużej mapie za długo
    network.clear();
    flood(at(cities[1]!.x, cities[1]!.y));
    if (!network.has(at(c.x, c.y))) return null;
  }
  // skróty między sąsiednimi miastami, gdy dojazd istniejącą drogą byłby dużo dłuższy
  if (big) for (const [i, a] of cities.entries()) for (const b of cities.slice(i + 1)) {
    const len = Math.hypot(a.x - b.x, a.y - b.y);
    const [mx, my] = [(a.x + b.x) / 2, (a.y + b.y) / 2];
    if (len > 130 || cities.some((c) => c !== a && c !== b && Math.hypot(c.x - mx, c.y - my) < len / 2)) continue;
    const cost = (x: number, y: number, d: number) => {
      const v = roadCost(x, y, d);
      return v < 0.5 ? 0.6 : v;
    };
    findPath({ n, cost, straight, turn: 0.8, pull: 0.75 }, [a.x, a.y], (x, y) => x === b.x && y === b.y, [b.x, b.y])?.forEach((c, k, p) => {
      if (k) link(road, p[k - 1]!, c);
      network.add(at(...c));
    });
  }
  // drogi pod węzłami łączą się z siecią z obu stron, a koniec autostrady przechodzi w zwykłą drogę
  if (motor) {
    const closest = ([x, y]: Cell): Cell => {
      const c = cities.reduce((a, b) => (Math.hypot(b.x - x, b.y - y) < Math.hypot(a.x - x, a.y - y) ? b : a));
      return [c.x, c.y];
    };
    const reach = (c: Cell) => {
      if (!network.has(at(...c)) && !build(c, (x, y) => network.has(at(x, y)), closest(c))) return false;
      flood(at(...c));
      return true;
    };
    for (const { ends, cells } of way.crossings(lines)) {
      if (!reach(ends[0]) || !reach(ends[1])) return null;
      cells.forEach((c, i) => i && link(road, cells[i - 1]!, c));
      for (const c of cells) network.add(at(...c));
    }
    if (!way.terminals(lines).every(reach)) return null;
  }
  // druga droga między dwoma najbliższymi miastami bez bezpośredniego połączenia dałaby skrót, ale zostawiamy sieć prostą
  for (const p of [...places, ...stations]) {
    const g = at(...p.gate);
    if (network.has(g)) continue;
    const c = cities[p.city]!;
    if (!build(p.gate, (x, y) => network.has(at(x, y)), [c.x, c.y])) return null;
    flood(g);
    if (big) continue;
    network.clear();
    flood(at(cities[1]!.x, cities[1]!.y));
    if (!network.has(g)) return null;
  }
  for (let q = 0; q < n * n; q++) if (used[q] === BLOCK) used[q] = FREE;
  pave(n, road, street, paved, cities, [...places, ...stations]);

  // --- pola uprawne ------------------------------------------------------------------------------------
  const fields: Deco[] = [];
  const crops: [string, number][] = [['wheat1', 4], ['wheat2', 3], ['corn', 3], ['cabbage', 2], ['plowed', 2], ['hay', 2], ['orchard', 1]];
  const bag = crops.flatMap(([s, k]) => Array<string>(k).fill(s));
  const patch = (cx: number, cy: number) => {
    const w = rng.int(3, 8);
    const d = rng.int(3, 8);
    const crop = rng.pick(bag);
    const turn = crop === 'hay' || crop === 'orchard' ? 0 : rng.int(0, 1);
    let ok = 0;
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) if (freeRect(cx + i, cy + j, 1, 1)) ok++;
    if (ok < w * d * 0.75) return;
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) {
      const [x, y] = [cx + i, cy + j];
      if (!freeRect(x, y, 1, 1)) continue;
      used[at(x, y)] = FIELD;
      fields.push({ sprite: `${crop}_${turn}`, x, y });
    }
  };
  for (const p of places.filter((q) => q.type === 'farm' || q.type === 'dairy')) for (let k = 0; k < 26; k++) patch(p.x + rng.int(-10, 9), p.y + rng.int(-10, 9));
  for (const c of cities) for (let k = 0; k < (c.kind === 'farming' ? 60 : 22); k++) {
    const a = rng.range(0, 6.28);
    const r = c.radius + rng.range(3, 17);
    patch(Math.round(c.x + Math.cos(a) * r), Math.round(c.y + Math.sin(a) * r));
  }

  // --- lasy i pojedyncze drzewa ---------------------------------------------------------------------------
  const trees: Deco[] = [];
  const forest = new Float32Array(n * n);
  const woods = cities.filter((c) => c.kind === 'forest');
  const dense = (x: number, y: number) =>
    fbm(seed + 40, x * 0.055, y * 0.055) + 0.13 * Math.max(0, ...woods.map((c) => 1 - Math.hypot(x - c.x, y - c.y) / 34)) + (hash(seed + 41, x, y) - 0.5) * 0.05;
  // drzewa tuż przed torem albo drogą zasłaniałyby pojazdy
  const hides = (x: number, y: number) => [[1, 0], [0, 1], [1, 1]].some(([i, j]) => {
    const q = at(Math.max(0, x - i!), Math.max(0, y - j!));
    return rail[q]! > 0 || (road[q]! > 0 && !street[q]);
  });
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const q = at(x, y);
    if (used[q] || road[q] || rail[q] || land[q]! < 0.9 || hides(x, y)) continue;
    const v = dense(x, y) - 0.545;
    const h = hash(seed + 42, x, y);
    if (v > 0.02) {
      const t = fbm(seed + 43, x * 0.05, y * 0.05, 2);
      const kind = t < 0.42 ? `conifer${1 + Math.floor(h * 4)}` : t < 0.55 ? `mixed${1 + Math.floor(h * 3)}` : `leafy${1 + Math.floor(h * 4)}`;
      trees.push({ sprite: `${kind}_0`, x, y });
      forest[q] = 1;
      used[q] = WOOD;
    } else if (v > -0.03 && h < 0.75) {
      trees.push({ sprite: `copse${1 + Math.floor(h * 4)}_0`, x, y });
      forest[q] = 0.5;
      used[q] = WOOD;
    } else if (h < 0.045) trees.push({ sprite: `single${3 + Math.floor(h * 1000) % 4}_0`, x, y });
    else if (h > 0.988) trees.push({ sprite: `rocks${1 + (Math.floor(h * 1e5) % 2)}_0`, x, y });
  }
  /** Droga zbudowana na końcu zabiera pola i drzewa ze swojego śladu. */
  const bare = (x: number, y: number) => {
    paved[at(x, y)] = forest[at(x, y)] = 0;
    if (!lane(at(x, y))) used[at(x, y)] = 0;
  };
  // --- lotnisko: wielki prostokąt za miastem, jak najbliżej stolicy ---------------------------------------
  // powstaje na końcu i bez losowania, więc reszta świata nie zależy od tego, gdzie się zmieści
  {
    const capital = cities[1]!;
    let best: Omit<Place, 'id' | 'type' | 'city' | 'sprite' | 'grow'> | null = null;
    let score = Infinity;
    for (const turn of [0, 1] as const) {
      const [w, d] = size('airport', turn);
      // zajęte pola zliczone narastająco, żeby każdy prostokąt sprawdzić od razu
      const sum = new Uint32Array((n + 1) * (n + 1));
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const q = at(x, y);
        const bad = !dry(x, y) || road[q] || rail[q] || used[q] === LOT || used[q] === PLACE || used[q] === BLOCK || used[q]! >= WAY_X ? 1 : 0;
        sum[(y + 1) * (n + 1) + x + 1] = bad + sum[y * (n + 1) + x + 1]! + sum[(y + 1) * (n + 1) + x]! - sum[y * (n + 1) + x]!;
      }
      const full = (x: number, y: number, i: number, j: number) => sum[j * (n + 1) + i]! - sum[y * (n + 1) + i]! - sum[j * (n + 1) + x]! + sum[y * (n + 1) + x]!;
      for (let y = 4; y < n - d - 4; y++) for (let x = 4; x < n - w - 4; x++) {
        if (full(x - 1, y - 1, x + w + 1, y + d + 1)) continue;
        const [cx, cy] = [x + w / 2, y + d / 2];
        const v = Math.hypot(capital.x - cx, capital.y - cy);
        if (v >= score || cities.some((c) => Math.hypot(c.x - cx, c.y - cy) - c.radius < 9)) continue;
        [best, score] = [{ x, y, w, d, turn, gate: turn ? [x + 1, y - 1] : [x + w, y + 1] }, v];
      }
    }
    if (!best) return null;
    mark(best.x, best.y, best.w, best.d, PLACE);
    const access = build(best.gate, (x, y) => network.has(at(x, y)) && !paved[at(x, y)], [capital.x, capital.y]);
    if (!access) return null;
    for (const [x, y] of access) bare(x, y);
    const { x: x0, y: y0, w: w0, d: d0 } = best;
    // także drzewa tuż przed pasem, bo by go zasłoniły
    const veil = (x: number, y: number) => x >= x0 && y >= y0 && x < x0 + w0 + 3 && y < y0 + d0 + 3;
    const gone = (q: Deco) => used[at(q.x, q.y)] === PLACE || road[at(q.x, q.y)]! > 0;
    keep(fields, (q) => !gone(q));
    keep(trees, (q) => !gone(q) && !hides(q.x, q.y) && !veil(q.x, q.y));
    for (let j = y0; j < y0 + d0 + 3; j++) for (let i = x0; i < x0 + w0 + 3; i++) {
      forest[at(i, j)] = 0;
      if (used[at(i, j)] === WOOD) used[at(i, j)] = FREE;
    }
    places.push({ id: 'airport', type: 'airport', city: capital.id, ...best, sprite: 'airport', grow: 0 });
  }
  // --- pakowalnie, kolejne farmy, pola farm i pastwiska: też na końcu i bez losowania ------------------------
  const plots: Plot[] = [];
  {
    /** Wolny prostokąt; pola i lasy ustępują miejsca. */
    const wild = (x: number, y: number, w: number, d: number) => {
      if (x < 2 || y < 2 || x + w > n - 2 || y + d > n - 2) return false;
      for (let j = y; j < y + d; j++) for (let i = x; i < x + w; i++) {
        const q = at(i, j);
        if (!dry(i, j) || road[q] || rail[q] || (used[q] !== FREE && used[q] !== FIELD && used[q] !== WOOD)) return false;
      }
      return true;
    };
    const extra = cities.flatMap((c): [Works, City][] => [
      ...Array<[Works, City]>(c.kind === 'capital' || c.kind === 'farming' ? 2 : 1).fill(['packer', c]),
      ['farm', c], ...(c.kind === 'port' || c.kind === 'mining' ? [['dairy', c] as [Works, City]] : []),
    ]);
    const cleared = new Set<number>();
    /** Stawia zakład i drogę do niego, jeśli jest miejsce. */
    const settle = (type: Works, c: City, x: number, y: number, w: number, d: number, turn: 0 | 1): boolean => {
      if (!wild(x - 1, y - 1, w + 2, d + 2)) return false;
      const gate: Cell = turn ? [x + w, y + (d >> 1)] : [x + (w >> 1), y + d];
      mark(x, y, w, d, PLACE);
      const access = build(gate, (a, b) => network.has(at(a, b)) && !paved[at(a, b)], [c.x, c.y]);
      if (!access) {
        mark(x, y, w, d, FREE);
        return false;
      }
      for (const [a, b] of access) {
        bare(a, b);
        cleared.add(at(a, b));
      }
      flood(at(...gate));
      addPlace(type, c.id, x, y, w, d, { turn, gate });
      return true;
    };
    const outside = ([type, c]: [Works, City], k: number) => {
      const start = hash(seed + 90, k, c.id) * 6.28;
      for (let r = c.radius + 2; r < c.radius + 24; r += 0.5) for (let i = 0; i < 36; i++) {
        const ang = start + (i / 36) * Math.PI * 2;
        const turn = (hash(seed + 91, k, i) < 0.5 ? 0 : 1) as 0 | 1;
        const [w, d] = size(type, turn);
        const x = Math.round(c.x + Math.cos(ang) * r - w / 2);
        const y = Math.round(c.y + Math.sin(ang) * r - d / 2);
        if (settle(type, c, x, y, w, d, turn)) return;
      }
    };
    extra.forEach(outside);
    // wieś: zakłady rozsiane między miastami, niedaleko dróg i z miejscem na pola dookoła
    if (big) {
      const near = new Uint8Array(n * n).fill(99);
      const queue = [...network].filter((q) => !street[q]);
      for (const q of queue) near[q] = 0;
      for (const q of queue) if (near[q]! < 16) for (const [dx, dy] of DIRS) {
        const o = q + dx + dy * n;
        if (near[o] !== 99 || !dry(o % n, (o / n) | 0)) continue;
        near[o] = near[q]! + 1;
        queue.push(o);
      }
      for (let k = 0, built = 0; k < (huge ? 14_000 : 6000) && built < (huge ? 500 : 220); k++) {
        const [x, y] = [3 + Math.floor(hash(seed + 92, k, 1) * (n - 10)), 3 + Math.floor(hash(seed + 92, k, 2) * (n - 10))];
        const off = near[at(x, y)]!;
        if (off < 4 || off === 99) continue;
        const type = RURAL[built % RURAL.length]!;
        const turn = (hash(seed + 93, k, 0) < 0.5 ? 0 : 1) as 0 | 1;
        const [w, d] = size(type, turn);
        const room = type === 'farm' || type === 'dairy' ? 13 : 9;
        if (places.some((p) => Math.abs(p.x + p.w / 2 - x) < room && Math.abs(p.y + p.d / 2 - y) < room)) continue;
        const c = cities.reduce((a, b) => (Math.hypot(b.x - x, b.y - y) - b.radius < Math.hypot(a.x - x, a.y - y) - a.radius ? b : a));
        if (Math.hypot(c.x - x, c.y - y) > c.radius + 8 && settle(type, c, x, y, w, d, turn)) built++;
      }
    }
    const lay = (p: Place, kind: Plot['kind'], sizes: Cell[]) => {
      let best: Plot | null = null;
      let score = Infinity;
      const [cx, cy] = [p.x + p.w / 2, p.y + p.d / 2];
      for (const [w, d] of sizes) for (let y = p.y - d - 10; y <= p.y + p.d + 10; y++) for (let x = p.x - w - 10; x <= p.x + p.w + 10; x++) {
        const v = Math.hypot(x + w / 2 - cx, y + d / 2 - cy) - w * d * 0.35;
        if (v < score && wild(x, y, w, d)) [best, score] = [{ site: p.id, kind, x, y, w, d }, v];
      }
      if (!best) return;
      mark(best.x, best.y, best.w, best.d, PLOT);
      plots.push(best);
    };
    const meadow: Cell[] = [[5, 4], [4, 5], [4, 4], [4, 3], [3, 4], [3, 3]];
    for (const p of places) if (p.type === 'dairy') lay(p, 'pasture', meadow);
    // trzy kwadratowe pola na farmę: najpierw każda dostaje pierwsze, potem drugie i trzecie
    for (let pass = 0; pass < 3; pass++) for (const p of places) if (p.type === 'farm') lay(p, 'field', [[4, 4], [3, 3]]);
    // papiernie, drukarnie i fabryki sprzętu sportowego dopiero po polach, żeby żadne pole się nie przesunęło
    const NEAR: Partial<Record<CityKind, Works[]>> = { forest: ['papermill'], tech: ['printer'], industry: ['sportworks'], capital: ['printer'], port: ['sportworks', 'papermill'] };
    cities.flatMap((c) => (NEAR[c.kind] ?? []).map((t): [Works, City] => [t, c])).forEach((e, k) => outside(e, extra.length + k));
    // zakłady spożywcze i hale budowlane doszły później, więc stają po tamtych
    const LATER: Partial<Record<CityKind, Works[]>> = { farming: ['snackworks'], capital: ['snackworks'], tech: ['snackworks'], industry: ['buildhall'], mining: ['buildhall'], port: ['buildhall'], metro: ['snackworks', 'buildhall'] };
    cities.flatMap((c) => (LATER[c.kind] ?? []).map((t): [Works, City] => [t, c])).forEach((e, k) => outside(e, 100 + k));
    // hodowla, mięso i ubrania doszły na końcu; pastwiska farm hodowlanych też biorą tylko to, co zostało wolne
    const HERDS: Record<CityKind, Works[]> = {
      capital: ['garment', 'meatworks', 'ranch'], metro: ['abattoir', 'textile', 'garment', 'ranch'], port: ['textile', 'meatworks', 'ranch'], industry: ['textile', 'garment', 'ranch'], tech: ['garment', 'ranch'],
      mining: ['abattoir', 'ranch', 'ranch'], farming: ['ranch', 'abattoir', 'ranch', 'ranch'], forest: ['ranch', 'textile'], resort: ['ranch', 'meatworks'], town: ['ranch'],
    };
    cities.flatMap((c) => HERDS[c.kind].map((t): [Works, City] => [t, c])).forEach((e, k) => outside(e, 200 + k));
    for (let pass = 0; pass < 3; pass++) for (const p of places) if (p.type === 'ranch') lay(p, 'pasture', meadow);
    for (const f of plots) for (let j = f.y; j <= f.y + f.d; j++) for (let i = f.x; i <= f.x + f.w; i++) cleared.add(at(i, j));
    // drzewa tuż przed zakładem zasłoniłyby go
    for (const p of places) if (p.type in FOOT && !isHub(p.type) && !street[at(...p.gate)]) for (let j = p.y; j < p.y + p.d + 3; j++) for (let i = p.x; i < p.x + p.w + 3; i++) if (inside(i, j)) cleared.add(at(i, j));
    const under = (q: number) => used[q] === PLACE || used[q] === PLOT || road[q]! > 0;
    keep(fields, ({ x, y }) => !under(at(x, y)));
    keep(trees, ({ x, y }) => !under(at(x, y)) && !cleared.has(at(x, y)) && !hides(x, y));
    for (const q of cleared) {
      forest[q] = 0;
      if (used[q] === WOOD) used[q] = FREE;
    }
  }
  for (const p of places) if (p.type === 'hq' || p.type === 'hqbig') {
    for (const l of cities[p.city]!.lots) if (l.x + l.w > p.x && l.y + l.d > p.y && l.x < p.x + p.w + 3 && l.y < p.y + p.d + 3) l.low = true;
  }
  // --- nowsze sklepy i usługi: zajmują zwykłe działki przy ulicy, a reszta miasta się nie rusza ---------------
  for (const c of cities) {
    const { extra, population } = CITIES[c.kind];
    const now = spread(c.kind, population);
    const own = (x: number, y: number) => inside(x, y) && street[at(x, y)] === c.id + 1;
    /** `s` to bok działki w polach: mięsny mieści się na jednym, reszta zajmuje dwa na dwa. */
    const door = (x: number, y: number, s = 2): { turn: 0 | 1; gate: Cell } | null => (own(x + s - 1, y + s) ? { turn: 0, gate: [x + s - 1, y + s] } : own(x + s, y + s - 1) ? { turn: 1, gate: [x + s, y + s - 1] } : null);
    const lotAt = new Map(c.lots.flatMap((l) => Array.from({ length: l.w * l.d }, (_, k) => [at(l.x + (k % l.w), l.y + Math.floor(k / l.w)), l] as const)));
    /** Kwadrat złożony z całych zwykłych działek; dużych nie ruszamy, bo na nich rosną wieżowce. */
    const square = (x: number, y: number, s: number): Lot[] | null => {
      const out = new Set<Lot>();
      for (let k = 0; k < s * s; k++) {
        const l = lotAt.get(at(x + (k % s), y + Math.floor(k / s)));
        if (!l || l.low || l.use !== 'mix' || l.w * l.d > 2 || l.x < x || l.y < y || l.x + l.w > x + s || l.y + l.d > y + s) return null;
        out.add(l);
      }
      return [...out];
    };
    const plain = (s: number) => c.lots.flatMap((l) => {
      const lots = square(l.x, l.y, s);
      return lots && door(l.x, l.y, s) ? [{ x: l.x, y: l.y, lots, rank: lots.reduce((a, q) => a + q.rank, 0) / lots.length }] : [];
    });
    const free = [plain(1), plain(2)] as const;
    type Square = (typeof free)[1][number];
    const take = (type: Newcomer, k: number, from: number, to: number, open: boolean) => {
      const [s] = FOOT[type];
      const span = free[s - 1]!.filter((l) => l.lots.every((q) => c.lots.includes(q)) && l.rank >= from && l.rank < to);
      // z dala od takich samych punktów
      const far = (l: Square) => Math.min(9, ...places.filter((p) => p.type === type && p.city === c.id).map((p) => Math.hypot(p.x - l.x, p.y - l.y)));
      const score = (l: Square) => far(l) + hash(seed + 95, l.x + k * 7, l.y + NEWCOMERS.indexOf(type) * 13) * 5;
      const l = span.sort((a, b) => score(b) - score(a))[0];
      if (!l) return;
      for (const q of l.lots) c.lots.splice(c.lots.indexOf(q), 1);
      mark(l.x, l.y, s, s, PLACE);
      const grow = open ? 0 : l.rank + 0.05;
      const way = door(l.x, l.y, s)!;
      addPlace(type, c.id, l.x, l.y, s, s, way, grow);
      lead(at(...way.gate), grow);
    };
    /** Boczna ulica pod nowym sklepem musi powstać razem z nim, aż do najbliższej już otwartej. */
    const lead = (from: number, grow: number) => {
      const up = new Map<number, number>([[from, -1]]);
      for (const q of up.keys()) {
        if (paved[q]! <= grow) {
          for (let o = up.get(q)!; o >= 0; o = up.get(o)!) paved[o] = grow;
          return;
        }
        DIRS.forEach(([dx, dy], d) => {
          const o = q + dx + dy * n;
          if (road[q]! & (1 << d) && !up.has(o)) up.set(o, q);
        });
      }
    };
    for (const type of NEWCOMERS) {
      const [first, later] = extra[type] ?? [0, 0];
      for (let k = 0; k < first; k++) take(type, k, 0, now + 0.12, true);
      for (let k = 0; k < later; k++) take(type, first + k, now + 0.04, 0.9, false);
    }
  }
  // lokale w centrach handlowych: osobne punkty pod wspólnym dachem i z tą samą bramą
  for (const m of places.filter((p) => p.type === 'mall')) MALL_UNITS.forEach((type, k) => places.push({ ...m, id: `${m.id}.${k + 1}`, type, host: m.id }));
  // --- autostrady na gotowych drogach i torach, a przy nich billboardy po stronie, z której nie zasłaniają jezdni ---
  const high = motor ? way.raise(n, lines, (x, y) => (!inside(x, y) ? 0 : road[at(x, y)] || rail[at(x, y)] ? 1 : land[at(x, y)]! < 0.5 ? 2 : 0)) : null;
  const boards = new Map<number, number>();
  for (const l of high?.lines ?? []) for (let t = l.from + 20, last = -99; t < l.to - 14; t++) {
    const p = way.spot(l, t);
    const x = Math.floor(p.x / TILE - (l.axis ? 2.5 : 0));
    const y = Math.floor(p.y / TILE - (l.axis ? 0 : 2.5));
    if (t - last < 34 || Math.abs(way.lateral(l, t)[1]) > 0.12 || way.heightAt(l, t) > 1.2 || !dry(x, y)) continue;
    const q = at(x, y);
    if (road[q] || rail[q] || used[q] === KNOT || used[q] === PLACE || used[q] === LOT || used[q] === PLOT) continue;
    const c = cities.reduce((a, b) => (Math.hypot(b.x - x, b.y - y) - b.radius < Math.hypot(a.x - x, a.y - y) - a.radius ? b : a));
    if (Math.hypot(c.x - x, c.y - y) > c.radius + 48) continue;
    const k = boards.get(c.id) ?? 0;
    boards.set(c.id, k + 1);
    spots.push({ id: `way${c.id}.${k}`, kind: 'way', city: c.id, x, y, turn: l.axis, grow: 0 });
    used[q] = VERGE;
    last = t;
  }
  return { seed: id, layout, n, land, forest, road, rail, street, paved, used, cities, places, stations, spots, stops, fields, trees, plots, seaSide, quay, high, shores };
}

/** Główne ulice (dojazdy do punktów i wyloty z miasta) istnieją od początku, a boczne powstają razem z zabudową wokół nich. */
function pave(n: number, road: Uint8Array, street: Uint8Array, paved: Float32Array, cities: City[], places: Place[]): void {
  for (let q = 0; q < n * n; q++) if (!street[q]) paved[q] = 0;
  const next = (q: number) => DIRS.flatMap(([dx, dy], d) => (road[q]! & (1 << d) ? [q + dx + dy * n] : []));
  for (const c of cities) {
    const up = new Map<number, number>([[c.y * n + c.x, -1]]);
    // na dużej mapie wystarcza okolica miasta; dalej są już same szosy, które istnieją od początku
    const near = n > SMALL ? c.radius + 45 : n;
    for (const q of up.keys()) if (Math.abs((q % n) - c.x) < near && Math.abs(((q / n) | 0) - c.y) < near) for (const o of next(q)) if (!up.has(o)) up.set(o, q);
    const open = (from: number, grow: number) => {
      for (let q = from; q >= 0; q = up.get(q)!) paved[q] = Math.min(paved[q]!, grow);
    };
    open(c.y * n + c.x, 0);
    for (const p of places) if (p.city === c.id) open(p.gate[1] * n + p.gate[0], p.grow);
    for (const q of up.keys()) if (street[q] === c.id + 1 && next(q).some((o) => !street[o])) open(q, 0);
    for (const [x, y] of c.tram) if (paved[y * n + x]! < 0.55) paved[y * n + x] = 0;
  }
  // boczna ulica nie może powstać przed tą, od której odchodzi
  const queue: number[] = [];
  const done = new Float32Array(n * n).fill(Infinity);
  for (let q = 0; q < n * n; q++) if (road[q] && !paved[q]) queue.push(q), (done[q] = 0);
  for (let i = 0; i < queue.length; i++) for (const o of next(queue[i]!)) {
    const v = Math.max(paved[o]!, done[queue[i]!]!);
    if (v < done[o]!) (done[o] = v), queue.push(o);
  }
  for (let q = 0; q < n * n; q++) if (road[q]) paved[q] = done[q]!;
}
