// Życie na mapie poza firmami: auta, linie autobusów i tramwajów, przechodnie, statki, dym. Bez wpływu na ekonomię.
import { shipPhase } from '../sim/trade';
import { SHIPS } from '../sim/config';
import type { MapData } from '../world/gen';
import { DIRS, lanePath, Path, TILE, type Cell } from '../world/route';
import type { Atlas } from './assets';
import { List, px, py, tint, type Emitter, type Scene } from './scene';
import { Cranes } from './cranes';
import { sailors, strollers } from './shore';
import { flight, type Flight } from './flight';

const LANE = 1.8;
/** Furgonetki drobnych przedsiębiorców, żeby nie myliły się z firmowymi. */
const PLAIN = tint('#d9dcdd');
interface Car {
  sheet: string;
  x: number; // pole
  y: number;
  din: number;
  dout: number;
  s: number;
  speed: number;
  path: Path;
  wait: number;
  /** Pojazd miejskiej linii: miejsce na reklamę i miasto. */
  line?: { spot: string; city: number };
  pause: number;
  /** Auto z fabryki którejś firmy ma jej kolor. */
  color?: string;
}
interface Walker {
  look: number;
  x: number; // pole
  y: number;
  c: number; // narożnik chodnika 0..3: NW, NE, SE, SW
  tx: number;
  ty: number;
  tc: number;
  t: number;
  speed: number;
  ox: number; // odsunięcie, żeby ludzie nie szli gęsiego
  oy: number;
}
interface Puff {
  x: number;
  y: number;
  key: number;
  age: number;
  life: number;
  size: number;
  dark: number;
}
interface Ship {
  sheet: string;
  path: Path;
  s: number;
}
const CORNER: Cell[] = [[1.15, 1.15], [10.85, 1.15], [10.85, 10.85], [1.15, 10.85]];
const CARS = ['car1', 'car2', 'car3', 'car4', 'car5', 'car6', 'car7', 'car8', 'car9', 'car10', 'car1', 'car3', 'car5', 'car2', 'car4', 'taxi', 'taxi', 'garbage', 'truck_small'];

const SEA = 1e4; // morze i niebo są zawsze przed lądem
const REACH = 1150; // tyle metrów przed portem statek wyłania się z morza

export interface View {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  zoom: number; // piksele CSS na piksel świata
}

export class Ambient {
  private cars: Car[] = [];
  private readonly lines: Car[] = [];
  private readonly started = new Set<string>();
  private readonly stops: Set<number>;
  private readonly rails: Set<number>[];
  private seen = -1;
  private walkers: Walker[] = [];
  private puffs: Puff[] = [];
  private readonly ships: Ship[] = [];
  private readonly sailors: ReturnType<typeof sailors>;
  private readonly strollers: ReturnType<typeof strollers>;
  private clock = 0;
  /** Tor ogólnych kontenerowców; ich położenie wynika z rozkładu, a nie z czasu animacji. */
  private readonly voyage: Path;
  private readonly flight: Flight | null;
  private readonly cranes: Cranes;
  /** Dzień gry i kolory kontenerów na statku; null = wynajęty. */
  abroad: { day: () => number; deck: (ship: number) => (string | null)[] } = { day: () => 0, deck: () => [] };
  private readonly turns = new Map<string, Path>();
  private emit = 0;
  private recount = 0;
  private crowds = { cars: 0, people: 0 };
  /** Losuje samochód firmy sprzedany w mieście; null = zwykłe auto. */
  brand: (city: number, r: number) => { model: string; color: string } | null = () => null;

  constructor(private readonly map: MapData, private readonly atlas: Atlas, private readonly scene: Scene) {
    const n = map.n;
    this.stops = new Set(map.spots.filter((q) => q.kind === 'stop').map((q) => q.y * n + q.x));
    this.rails = map.cities.map((c) => new Set(c.tram.map(([x, y]) => y * n + x)));
    const { x: qx, y: qy } = map.quay;
    // tor wodny: z krańca mapy łukiem do nabrzeża i dalej
    const along = map.seaSide ? qy : qx;
    const edge = map.seaSide ? qx : qy;
    const far = Math.min(n + 2, edge + 9);
    // najdalszy wysunięty kawałek lądu, z zapasem na długość statku; przy samym nabrzeżu woda jest pogłębiona
    const coast = Array.from({ length: n }, (_, a) => {
      let b = n - 1;
      while (b > 0 && map.land[map.seaSide ? a * n + b : b * n + a]! < -1.2) b--;
      return Math.abs(a - along) < 5 ? 0 : b;
    });
    const clear = (a: number) => Math.max(...coast.slice(Math.max(0, Math.floor(a) - 5), Math.max(1, Math.floor(a) + 6)), 0) + 2;
    const lane = (near: number, dirn: 1 | -1, far0 = far, bend = 26) => {
      const pts: [number, number][] = [];
      const raw = Array.from({ length: 161 }, (_, i) => {
        const a = along + (i / 80 - 1) * (n * 0.9 + 20) * dirn;
        const q = Math.min(1, Math.abs(a - along) / bend);
        return [a, Math.max(near + (far0 - near) * q * q * (3 - 2 * q), Math.abs(a - along) < 9 ? 0 : clear(a) + near - edge)] as const;
      });
      for (let k = 0; k < raw.length; k++) {
        const [a] = raw[k]!;
        const part = raw.slice(Math.max(0, k - 4), k + 5);
        // średnia łagodzi zakręty, ale nie może zepchnąć statku na ląd
        const b = Math.abs(a - along) < 3 ? near : Math.max(part.reduce((s, r) => s + r[1], 0) / part.length, Math.abs(a - along) < 9 ? near : clear(a));
        pts.push(map.seaSide ? [b * TILE, a * TILE] : [a * TILE, b * TILE]);
      }
      return new Path(pts);
    };
    this.voyage = lane(edge + 0.95, 1, n + 14, 88);
    this.sailors = sailors(map);
    this.strollers = strollers(map);
    const place = map.places.find((p) => p.type === 'airport');
    this.flight = place ? flight(place) : null;
    this.cranes = new Cranes(map, map.places.find((p) => p.type === 'port')!, scene, atlas.sheets, atlas.sprites);
    const out = lane(far + 3, -1);
    this.ships.push({ sheet: 'ship_bulk', path: out, s: out.length * 0.45 });
    for (let i = 0; i < 4; i++) {
      const p = lane(edge + 5 + i * 1.7, i % 2 ? 1 : -1);
      this.ships.push({ sheet: 'boat', path: p, s: p.length * ((i * 0.27 + 0.3) % 1) });
    }
  }

  private tilePath(din: number, dout: number): Path {
    const key = `${din}${dout}`;
    let p = this.turns.get(key);
    if (!p) {
      const [ax, ay] = DIRS[din]!;
      const [bx, by] = DIRS[dout]!;
      const full = lanePath([[5 - ax, 5 - ay], [5, 5], [5 + bx, 5 + by]], LANE);
      // sam środkowy kafel, liczony od jego rogu
      const pts = full.pts.filter(([u, v]) => u > 5 * TILE - 1e-6 && u < 6 * TILE + 1e-6 && v > 5 * TILE - 1e-6 && v < 6 * TILE + 1e-6).map(([u, v]) => [u - 5 * TILE, v - 5 * TILE] as [number, number]);
      p = new Path(pts);
      this.turns.set(key, p);
    }
    return p;
  }

  private get road(): Uint8Array {
    return this.scene.town.road;
  }

  /** Nowe linie wyjeżdżają, gdy miasto do nich dorośnie. */
  private openLines(): void {
    const { map } = this;
    const n = map.n;
    for (const q of map.spots) {
      if ((q.kind !== 'bus' && q.kind !== 'tram') || this.started.has(q.id) || q.grow > this.scene.town.spreads[q.city]!) continue;
      this.started.add(q.id);
      const c = map.cities[q.city]!;
      const k = Number(q.id.split('.')[1]);
      const cells = q.kind === 'tram' ? c.tram.filter(([x, y]) => this.road[y * n + x]) : c.lots.length ? this.around(c.x, c.y, q.city) : [];
      const many = q.kind === 'tram' ? 2 : c.radius > 13 ? 3 : 2;
      for (let i = 0; i < many; i++) {
        const [x, y] = cells[Math.floor(((i + 0.5 + k * 0.31) / many) * cells.length) % Math.max(1, cells.length)] ?? [c.x, c.y];
        const car: Car = { sheet: q.kind, x, y, din: 0, dout: 0, s: 0, speed: q.kind === 'tram' ? 8 : 9, path: this.tilePath(0, 0), wait: 0, line: { spot: q.id, city: q.city }, pause: 0 };
        const m = this.road[y * n + x]!;
        const ways = [0, 1, 2, 3].filter((d) => m & (1 << d) && (q.kind === 'bus' || this.rails[q.city]!.has((y + DIRS[d]![1]) * n + x + DIRS[d]![0])));
        if (!ways.length) continue;
        car.din = ways[i % ways.length]!;
        car.dout = this.follow(x, y, car);
        car.path = this.tilePath(car.din, car.dout);
        this.lines.push(car);
      }
    }
  }

  /** Ulice miasta w kolejności od rynku. */
  private around(x: number, y: number, city: number): Cell[] {
    const n = this.map.n;
    const out: Cell[] = [[x, y]];
    const had = new Set([y * n + x]);
    for (let i = 0; i < out.length && i < 160; i++) for (let d = 0; d < 4; d++) {
      const [a, b] = out[i]!;
      const q = (b + DIRS[d]![1]) * n + a + DIRS[d]![0];
      if (!(this.road[b * n + a]! & (1 << d)) || had.has(q) || this.map.street[q] !== city + 1) continue;
      had.add(q);
      out.push([q % n, (q / n) | 0]);
    }
    return out;
  }

  /** Dokąd z tego pola pojedzie autobus (po swoim mieście) albo tramwaj (po torach); na końcu zawraca. */
  private follow(x: number, y: number, c: Car): number {
    const n = this.map.n;
    const m = this.road[y * n + x]!;
    const opts: number[] = [];
    for (let d = 0; d < 4; d++) {
      const q = (y + DIRS[d]![1]) * n + x + DIRS[d]![0];
      if (!(m & (1 << d)) || d === (c.din ^ 2)) continue;
      if (c.sheet === 'tram' ? d === c.din && this.rails[c.line!.city]!.has(q) : this.map.street[q] === c.line!.city + 1) opts.push(d, ...(d === c.din ? [d] : []));
    }
    return opts.length ? opts[Math.floor(Math.random() * opts.length)]! : c.din ^ 2;
  }

  /** Linia, której pojazd kliknięto. */
  pick(p: { x: number; y: number }, zoom: number): string | null {
    let best: string | null = null;
    let near = Math.max(34, 14 / zoom);
    for (const c of this.lines) {
      const q = c.path.at(c.s);
      const d = Math.hypot(px(c.x + q.x / TILE, c.y + q.y / TILE) - p.x, py(c.x + q.x / TILE, c.y + q.y / TILE) - 14 - p.y);
      if (d < near) [near, best] = [d, c.line!.spot];
    }
    return best;
  }

  private choose(x: number, y: number, din: number): number {
    const m = this.road[y * this.map.n + x]!;
    const opts: number[] = [];
    for (let d = 0; d < 4; d++) if (m & (1 << d) && d !== (din ^ 2)) opts.push(d, ...(d === din ? [d, d] : []));
    return opts.length ? opts[Math.floor(Math.random() * opts.length)]! : -1;
  }

  /** Ile aut przypada zwykle na pole drogi: najwięcej przy rynku dużego miasta, najmniej na szosie. */
  private traffic(x: number, y: number): number {
    const city = this.map.street[y * this.map.n + x]! - 1;
    if (city < 0) return 0.06;
    const c = this.map.cities[city]!;
    const near = Math.max(0, 1 - Math.hypot(x - c.x, y - c.y) / c.radius);
    return 0.1 + 0.45 * near * Math.min(1, 0.35 + this.scene.town.spreads[city]!);
  }

  private count(view: View): { cars: number; people: number } {
    const n = this.map.n;
    let [cars, people] = [0, 0];
    // pola na skos ekranu: po = x + y, mo = x - y
    for (let po = Math.max(0, Math.floor(view.y0 / 48)); po <= view.y1 / 48; po++) for (let mo = Math.floor(view.x0 / 96); mo <= view.x1 / 96; mo++) {
      if ((po + mo) & 1) continue;
      const [x, y] = [(po + mo) / 2, (po - mo) / 2];
      if (x < 0 || y < 0 || x >= n || y >= n || !this.road[y * n + x]) continue;
      const k = this.traffic(x, y);
      cars += k;
      if (this.map.street[y * n + x]) people += k * 2.6;
    }
    return { cars, people };
  }

  /** Auto zjechało z autostrady na zwykłą drogę. */
  join = ([x, y]: Cell, din: number, sheet: string): void => {
    const dout = this.choose(x, y, din);
    if (dout < 0 || sheet === 'semi') return;
    const path = this.tilePath(din, dout);
    this.cars.push({ sheet, x, y, din, dout, s: 0, speed: 8 + Math.random() * 4, path, wait: 0, pause: 0 });
  };

  private spawn(view: View): void {
    const { map } = this;
    const n = map.n;
    // losowe pole w widocznym prostokącie
    const pickTile = (): Cell | null => {
      const X = view.x0 + Math.random() * (view.x1 - view.x0);
      const Y = view.y0 + Math.random() * (view.y1 - view.y0);
      const a = X / 96;
      const b = Y / 48;
      const x = Math.floor((a + b) / 2);
      const y = Math.floor((b - a) / 2);
      return x > 0 && y > 0 && x < n - 1 && y < n - 1 ? [x, y] : null;
    };
    const area = ((view.x1 - view.x0) * (view.y1 - view.y0)) / (192 * 48);
    if ((this.recount -= 1) < 0) {
      this.recount = 30;
      this.crowds = this.count(view);
    }
    const carsMax = view.zoom < 0.2 ? 0 : Math.min(420, this.crowds.cars);
    const walkMax = view.zoom < 0.42 ? 0 : Math.min(420, area * 0.34, this.crowds.people);
    for (let k = 0; k < 24 && this.cars.length < carsMax; k++) {
      const t = pickTile();
      if (!t) continue;
      const q = t[1] * n + t[0];
      const m = this.road[q]!;
      if (!m || map.rail[q] || Math.random() > this.traffic(...t) / 0.55) continue;
      const din = Math.floor(Math.random() * 4);
      if (!(m & (1 << (din ^ 2)))) continue;
      const dout = this.choose(...t, din);
      if (dout < 0 || this.cars.some((c) => c.x === t[0] && c.y === t[1] && c.din === din)) continue;
      const path = this.tilePath(din, dout);
      const own = map.street[q] ? this.brand(map.street[q]! - 1, Math.random()) : null;
      const sheet = own ? `auto_${own.model}` : map.street[q] ? CARS[Math.floor(Math.random() * CARS.length)]! : CARS[Math.floor(Math.random() * 10)]!;
      this.cars.push({ sheet, x: t[0], y: t[1], din, dout, s: Math.random() * path.length, speed: 8 + Math.random() * 4, path, wait: 0, pause: 0, ...(own && { color: own.color }) });
    }
    for (let k = 0; k < 24 && this.walkers.length < walkMax; k++) {
      const t = pickTile();
      if (!t || !map.street[t[1] * n + t[0]] || !this.road[t[1] * n + t[0]] || Math.random() > this.traffic(...t) / 0.55) continue;
      const c = Math.floor(Math.random() * 4);
      const w: Walker = { look: Math.floor(Math.random() * 8), x: t[0], y: t[1], c, tx: t[0], ty: t[1], tc: c, t: 1, speed: 1.5 + Math.random() * 0.7, ox: Math.random() * 1.3 - 0.65, oy: Math.random() * 1.3 - 0.65 };
      this.stroll(w);
      w.t = Math.random();
      this.walkers.push(w);
    }
    const out = (x: number, y: number) => {
      const X = px(x + 0.5, y + 0.5);
      const Y = py(x + 0.5, y + 0.5);
      return X < view.x0 - 200 || X > view.x1 + 200 || Y < view.y0 - 200 || Y > view.y1 + 200;
    };
    this.cars = this.cars.filter((c) => !out(c.x, c.y)).slice(0, Math.max(12, carsMax * 1.4));
    this.walkers = view.zoom < 0.42 ? [] : this.walkers.filter((c) => !out(c.x, c.y));
  }

  /** Następny narożnik chodnika: wzdłuż ulicy, przez zebrę na skrzyżowaniu albo na sąsiednie pole. */
  private stroll(w: Walker): void {
    const n = this.map.n;
    const [ox, oy, oc] = [w.x, w.y, w.c];
    [w.x, w.y, w.c] = [w.tx, w.ty, w.tc];
    const m = this.road[w.y * n + w.x]!;
    const junction = (m & (m - 1) & ((m & (m - 1)) - 1)) !== 0;
    const opts: [number, number, number][] = [];
    // strony kafla: 0 = N (NW-NE), 1 = E (NE-SE), 2 = S (SE-SW), 3 = W (SW-NW)
    for (const [side, to] of [[w.c, (w.c + 1) % 4], [(w.c + 3) % 4, (w.c + 3) % 4]] as const) {
      if (!(m & (1 << side)) || junction) opts.push([w.x, w.y, to]);
    }
    const cross: Record<number, [number, number][]> = { 0: [[0, 3], [3, 1]], 1: [[0, 2], [1, 0]], 2: [[2, 1], [1, 3]], 3: [[2, 0], [3, 2]] };
    for (const [d, to] of cross[w.c]!) {
      const x = w.x + DIRS[d]![0];
      const y = w.y + DIRS[d]![1];
      if (this.map.street[y * n + x] && this.road[y * n + x]) opts.push([x, y, to]);
    }
    const fresh = opts.filter(([x, y, c]) => x !== ox || y !== oy || c !== oc);
    const use = fresh.length ? fresh : opts;
    [w.tx, w.ty, w.tc] = use.length ? use[Math.floor(Math.random() * use.length)]! : [w.x, w.y, w.c];
    w.t = 0;
  }

  update(dt: number, view: View, working: (site: string) => number, smoke: { x: number; y: number }[], trucks: { x: number; y: number; heading: number; speed: number }[] = []): void {
    if (this.seen !== this.scene.version) {
      this.seen = this.scene.version;
      this.openLines();
    }
    this.spawn(view);
    const n = this.map.n;
    // auta: odstęp od poprzedzającego na tym samym albo następnym polu
    const lanes = new Map<number, Car[]>();
    const lane = (x: number, y: number, d: number) => (y * n + x) * 4 + d;
    const all = [...this.cars, ...this.lines];
    for (const c of all) {
      const k = lane(c.x, c.y, c.din);
      const l = lanes.get(k);
      if (l) l.push(c);
      else lanes.set(k, [c]);
    }
    const gone = new Set<Car>();
    const near = trucks.filter((t) => {
      const [X, Y] = [px(t.x / TILE, t.y / TILE), py(t.x / TILE, t.y / TILE)];
      return X > view.x0 - 300 && X < view.x1 + 300 && Y > view.y0 - 300 && Y < view.y1 + 300;
    });
    /** Szybsza ciężarówka firmy tuż za autem na tym samym pasie. */
    const pushed = (c: Car): number => {
      const p = c.path.at(c.s);
      const [x, y] = [c.x * TILE + p.x, c.y * TILE + p.y];
      for (const t of near) {
        const [dx, dy] = [x - t.x, y - t.y];
        const [cos, sin] = [Math.cos(t.heading), Math.sin(t.heading)];
        const along = dx * cos + dy * sin;
        if (along > -2 && along < 24 && Math.abs(dy * cos - dx * sin) < 1.6 && Math.cos(p.heading - t.heading) > 0.5) return t.speed;
      }
      return 0;
    };
    for (const c of all) {
      const push = near.length ? pushed(c) : 0;
      if (push) c.pause = 0;
      if (c.pause > 0) {
        c.pause -= dt;
        continue;
      }
      const len = this.atlas.sheets[c.sheet]?.length ?? 5;
      const gap = 4.5 + len;
      let free = true;
      for (const o of lanes.get(lane(c.x, c.y, c.din)) ?? []) if (o !== c && o.s > c.s && o.s - c.s < gap) free = false;
      const nx = c.x + DIRS[c.dout]![0];
      const ny = c.y + DIRS[c.dout]![1];
      if (c.s > c.path.length - gap) for (const o of lanes.get(lane(nx, ny, c.dout)) ?? []) if (o !== c && o.s + c.path.length - c.s < gap) free = false;
      c.wait = free ? 0 : c.wait + dt;
      if (!free && !push && c.wait < 5) continue;
      const s0 = c.s;
      c.s += Math.max(push * 1.05, c.speed * (c.din === c.dout ? 1 : 0.7)) * dt;
      if (c.line && s0 < 6 && c.s >= 6 && this.stops.has(c.y * n + c.x)) c.pause = 1.8;
      if (c.s < c.path.length) continue;
      const out = c.line ? this.follow(nx, ny, { ...c, din: c.dout }) : this.choose(nx, ny, c.dout);
      if (out < 0) {
        gone.add(c);
        continue;
      }
      c.s -= c.path.length;
      [c.x, c.y, c.din, c.dout] = [nx, ny, c.dout, out];
      c.path = this.tilePath(c.din, out);
    }
    if (gone.size) this.cars = this.cars.filter((c) => !gone.has(c));
    for (const w of this.walkers) {
      const [ax, ay] = CORNER[w.c]!;
      const [bx, by] = CORNER[w.tc]!;
      const L = Math.hypot((w.tx - w.x) * TILE + bx - ax, (w.ty - w.y) * TILE + by - ay) || 1;
      w.t += (w.speed * dt) / L;
      if (w.t >= 1) this.stroll(w);
    }
    this.clock += dt;
    for (const s of this.ships) s.s = (s.s + (s.sheet === 'boat' ? 5 : 9) * dt) % s.path.length;
    // dym z kominów czynnych zakładów i pary z parowozów
    this.emit += dt;
    if (this.emit > 0.22) {
      this.emit = 0;
      const puff = (e: Pick<Emitter, 'x' | 'y' | 'key'>, size: number, dark: number, life: number) => {
        if (e.x < view.x0 - 200 || e.x > view.x1 + 200 || e.y < view.y0 - 200 || e.y > view.y1 + 500) return;
        this.puffs.push({ x: e.x + (Math.random() - 0.5) * 6, y: e.y, key: e.key, age: 0, life: life * (0.8 + Math.random() * 0.4), size, dark });
      };
      for (const e of this.scene.emitters) if (Math.random() < 0.25 + 0.75 * working(e.site)) puff(e, 20, 0.8, 5);
      for (const s of smoke) puff({ x: px(s.x / TILE, s.y / TILE), y: py(s.x / TILE, s.y / TILE) - 44, key: (s.x + s.y) / TILE + 0.1 }, 13, 0.95, 2.4);
      if (this.puffs.length > 900) this.puffs.splice(0, this.puffs.length - 900);
    }
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i]!;
      p.age += dt;
      p.x += dt * (9 + p.age * 5);
      p.y -= dt * (26 - p.age * 3);
      if (p.age > p.life) this.puffs.splice(i, 1);
    }
  }

  draw(list: List, view: View, ad: (spot: string) => string | null): void {
    const { sheets, sprites } = this.atlas;
    for (const c of this.lines) {
      const p = c.path.at(c.s);
      const own = ad(c.line!.spot);
      const sh = sheets[c.sheet];
      if (sh) this.scene.frame(sh, list, c.x * TILE + p.x, c.y * TILE + p.y, p.heading, 1, undefined, 0, own ? tint(own) : PLAIN);
    }
    for (const c of this.cars) {
      const p = c.path.at(c.s);
      const sh = sheets[c.sheet];
      if (sh) this.scene.frame(sh, list, c.x * TILE + p.x, c.y * TILE + p.y, p.heading, 1, undefined, 0, c.color ? tint(c.color) : c.sheet === 'truck_small' ? PLAIN : null);
    }
    const people = sheets.people;
    if (people && view.zoom >= 0.42) for (const w of this.walkers) {
      const [ax, ay] = CORNER[w.c]!;
      const [bx, by] = CORNER[w.tc]!;
      const x0 = w.x * TILE + ax;
      const y0 = w.y * TILE + ay;
      const dx = w.tx * TILE + bx - x0;
      const dy = w.ty * TILE + by - y0;
      const dir = ((Math.round((Math.atan2(dy, dx) / (2 * Math.PI)) * 8) % 8) + 8) % 8;
      const step = Math.floor(w.t * Math.hypot(dx, dy) * 2.1) % 4;
      this.scene.frame(people, list, x0 + dx * w.t + w.ox, y0 + dy * w.t + w.oy, 0, 1, w.look * 32 + dir * 4 + step);
    }
    for (const s of this.ships) {
      const sh = sheets[s.sheet];
      const p = s.path.at(s.s);
      if (sh) this.scene.frame(sh, list, p.x, p.y, p.heading, 1, undefined, SEA);
    }
    this.lakes(list, view);
    this.liners(list);
    this.cranes.draw(list, this.abroad.day(), (k) => SEA + k * 100, SEA + 800, (k) => this.abroad.deck(k));
    this.flight?.draw(this.abroad.day(), this.scene, sheets, list, SEA * 1.5);
    const puff = sprites.puff;
    if (puff) for (const p of this.puffs) {
      const q = p.age / p.life;
      const r = p.size * (0.7 + q * 2.6);
      const [layer, u, v, w, h] = puff.box;
      list.add(p.key, p.x - r, p.y - r, 2 * r, 2 * r, u, v, w, h, layer, 0.5 * (1 - q) * Math.min(1, p.age * 4), p.dark);
    }
  }

  /** Łódki na jeziorach i ludzie na promenadach; ich położenie wynika z czasu, więc te poza ekranem nic nie kosztują. */
  private lakes(list: List, view: View): void {
    const { sheets } = this.atlas;
    const seen = (x: number, y: number, pad: number) => {
      const [X, Y] = [px(x / TILE, y / TILE), py(x / TILE, y / TILE)];
      return X > view.x0 - pad && X < view.x1 + pad && Y > view.y0 - pad && Y < view.y1 + pad;
    };
    for (const b of this.sailors) {
      const [x, y] = b.path.pts[0]!;
      const sheet = sheets[b.sheet];
      if (!sheet || !seen(x, y, 1600)) continue;
      const p = b.path.at((b.from + this.clock * b.speed) % b.path.length);
      this.scene.frame(sheet, list, p.x, p.y, p.heading);
    }
    const { people } = sheets;
    if (people && view.zoom >= 0.42) for (const w of this.strollers) {
      const L = w.path.length;
      const s = (w.from + this.clock * w.speed) % (2 * L);
      const p = w.path.at(s < L ? s : 2 * L - s);
      if (w.grow > this.scene.town.spreads[w.city]! || !seen(p.x, p.y, 60)) continue;
      const dir = ((Math.round((p.heading / (2 * Math.PI)) * 8) + (s < L ? 0 : 4)) % 8 + 8) % 8;
      this.scene.frame(people, list, p.x, p.y, 0, 1, w.look * 32 + dir * 4 + (Math.floor(s * 2.1) % 4), w.z ? 0.6 : 0, null, w.z);
    }
  }

  /** Ogólne kontenerowce według rozkładu, z kontenerami firm w ich kolorach. */
  private liners(list: List): void {
    const { ship_box: hull, container } = this.atlas.sheets;
    if (!hull || !container) return;
    const day = this.abroad.day();
    for (let k = 0; k < SHIPS.count; k++) {
      const at = shipPhase(k, day);
      if (at >= SHIPS.gone) continue;
      const before = Math.max(0, 1 - at / SHIPS.dock);
      const after = Math.max(0, (at - SHIPS.leave) / (SHIPS.gone - SHIPS.leave));
      const p = this.voyage.at(this.voyage.length / 2 + REACH * (after ** 1.7 - before ** 1.7));
      const alpha = Math.min(1, (at / SHIPS.dock) * 12, ((SHIPS.gone - at) / (SHIPS.gone - SHIPS.leave)) * 12);
      this.scene.frame(hull, list, p.x, p.y, p.heading, 1, undefined, SEA + k * 100, null, 0, alpha);
      // kadłub ma tylko tyle kierunków, ile obrazków: kontenery biorą jego kierunek, a nie dokładny kąt kursu
      const step = (2 * Math.PI) / hull.dirs;
      const course = Math.round(p.heading / step) * step;
      const [cos, sin] = [Math.cos(course), Math.sin(course)];
      for (const { slot: { along, side, z }, color } of this.cranes.deck(k, day, this.abroad.deck(k))) this.scene.frame(container, list, p.x + cos * along - sin * side, p.y + sin * along + cos * side, course, 1, undefined, SEA + k * 100 + 1, color, z, alpha);
    }
  }
}
