// Przeładunek na oczach gracza: ciężarówki cofają pod rampy w porcie, na lotnisku i na stacjach, a ludzie i wózki widłowe noszą towar.
// Tylko obraz. Prawdziwa ciężarówka w symulacji rusza, gdy tylko zdąży załadować, więc jej rysunek nadrabia potem drogę.
import { PLANES } from '../sim/config';
import { ME, type Sim, type Vehicle } from '../sim/sim';
import { planePhase } from '../sim/trade';
import { yard as cityOf } from '../sim/trains';
import type { MapData, Place } from '../world/gen';
import { hash } from '../world/rng';
import { TILE, type Path, type Pose } from '../world/route';
import type { View } from './ambient';
import type { Atlas, Sheet } from './assets';
import { onSite, smooth, type Point } from './flight';
import { px, py, tint, type List, type Scene, type Tint } from './scene';

const TRAILER = 7.6; // od środka ciągnika do środka naczepy
const SPEED = 9; // m/s na placu
const BACK = 3.4;
const WALK = 1.7;
const CREW = 12; // klatek na kierunek w arkuszu `crew`
/** Obce firmy przewozowe. */
const HAULIERS = ['#d9dcdd', '#7d868c', '#3a4249', '#c9b98a'].map(tint);
const PARCELS = ['#a63a2c', '#2f5f8f', '#d0872f', '#3f7a5a', '#8a5a9a'].map(tint);

type Kind = 'port' | 'airport' | 'station';
interface Bay {
  inn: Path; // z drogi, wzdłuż rampy, za swoje stanowisko
  back: Path; // od rampy do końca `inn`; ciężarówka jedzie nią tyłem
  out: Path; // od rampy na drogę
  truck: Truck | null;
  x: number;
}
interface Truck {
  /** Numer pojazdu firmy; −1 to obcy przewoźnik. */
  id: number;
  kind: Vehicle['kind'];
  color: Tint;
  stage: 'inn' | 'back' | 'dock' | 'out';
  s: number;
  tail: number; // od środka pojazdu do tylnych drzwi
  wait: number;
  stay: number;
  loads: boolean; // towar idzie na ciężarówkę, a nie z niej
  /** Przesunięcie względem miejsca, w którym stała na drodze; szybko maleje. */
  dx: number;
  dy: number;
}
/** Pojazd, który wyjechał z rampy i dogania swoje prawdziwe miejsce na trasie. */
interface Late {
  path: Path;
  s: number;
  dx: number;
  dy: number;
}
interface Plan {
  tail: number; // gdzie stoją tylne drzwi
  ramp: number; // skąd noszą towar
  high: number; // wysokość rampy
  bays: number[];
  /** Droga od bramy do pasa przed rampą, dalej pas, a na końcu droga wyjazdowa. */
  inn: (x: number) => Point[];
  over: (x: number) => Point[];
  out: (x: number) => Point[];
  round: number;
  kinds: Vehicle['kind'][];
  crowd: number; // ile obcych ciężarówek stoi zwykle przy rampach
}

function plan(kind: Kind, turn: 0 | 1): Plan {
  if (kind === 'port')
    return {
      tail: 36.6, ramp: 41.2, high: 1.1, bays: turn ? [38.6, 43.2, 47.8, 52.4] : [34, 38.6, 43.2, 47.8, 52.4], round: 5, crowd: 3, kinds: ['semi', 'truck_big', 'semi', 'truck_mid'],
      inn: (x) => [[66, 31.5], [57.2, 31.5], [57.2, 17.8], [x - 14, 17.8]], over: (x) => [[x, 17.8], [x - 14, 17.8]], out: (x) => [[x, 16.2], [59, 16.2], [59, 28.5], [66, 28.5]],
    };
  if (kind === 'airport')
    return {
      tail: 69.1, ramp: 73.8, high: 1.1, bays: [50.5, 55, 59.5], round: 5, crowd: 2, kinds: ['truck_big', 'semi', 'van', 'truck_mid'],
      inn: (x) => [[150, 67.8], [139.8, 67.8], [139.8, 81.8], [70, 81.8], [70, 49.5], [x - 14, 49.5]], over: (x) => [[x, 49.5], [x - 14, 49.5]],
      out: (x) => [[x, 47.6], [74, 47.6], [74, 78.6], [136.2, 78.6], [136.2, 64.2], [150, 64.2]],
    };
  const gate = turn ? 18 : 30;
  const left = (x: number) => x < 30;
  return {
    tail: 18.8, ramp: 24.4, high: 1, bays: turn ? [31.5, 35, 38.5] : [23, 27, 31.5, 35, 38.5], round: 3.5, crowd: 2, kinds: ['truck_mid', 'van', 'truck_big', 'truck_small'],
    inn: (x) => [[gate - 1.8, -6], [gate - 1.8, 4.6], [left(x) ? x - 7.6 : x + 7.6, 4.6]], over: (x) => [[x, 4.6], [left(x) ? x - 7.6 : x + 7.6, 4.6]], out: (x) => [[x, 2.6], [gate + 1.8 + (x < gate + 4 && x > gate ? -1 : 0), 2.6], [gate + 1.8, -6]],
  };
}

class Yard {
  readonly at: (p: Point) => Point;
  readonly plan: Plan;
  readonly bays: Bay[];
  readonly key: number;
  shown = false;
  next = 0;

  constructor(readonly kind: Kind, readonly place: Place) {
    this.at = onSite(place);
    this.plan = plan(kind, place.turn);
    const { round, tail } = this.plan;
    const way = (pts: Point[]) => smooth(pts.map(this.at), round);
    this.bays = this.plan.bays.map((x) => ({ x, truck: null, inn: way(this.plan.inn(x)), back: way([[x, tail], ...this.plan.over(x)]), out: way([[x, tail], ...this.plan.out(x)]) }));
    this.key = place.x + place.w + place.y + place.d;
  }

  /** Na placu wszystko leży nad obrazkiem budynku, a między sobą według odległości od patrzącego. */
  lift(x: number, y: number, z = 0): number {
    const { place: p } = this;
    const more = this.kind === 'station' ? 2 : 0; // peron wystaje na tor
    const [a, b] = p.turn ? [more, 0] : [0, more];
    if (x < p.x * TILE - a || y < p.y * TILE - b || x > (p.x + p.w) * TILE || y > (p.y + p.d) * TILE) return 0;
    if (this.kind === 'airport') {
      // za terminalem ciężarówka ma zniknąć za budynkiem, a nie jechać po nim
      const [u, v] = p.turn ? [p.y * TILE + p.d * TILE - y, p.x * TILE + p.w * TILE - x] : [x - p.x * TILE, p.y * TILE + p.d * TILE - y];
      if (u > 78 && u < 136 && v > 63) return 0;
    }
    const d = (x + y) / TILE;
    return this.key + 0.01 + (d - p.x - p.y) * 0.01 - d - z * 0.01;
  }

  /** Jeden manewr naraz, żeby ciężarówki na siebie nie wjeżdżały. */
  get moving(): boolean {
    return this.bays.some(({ truck: t, inn, out }) => t && (t.stage === 'back' || (t.stage === 'inn' && t.s > 0 && inn.length > 0) || (t.stage === 'out' && t.s < out.length * 0.7)));
  }
}

export class Freight {
  private readonly yards: Yard[];
  private readonly late = new Map<number, Late>();
  private clock = 0;
  private count = 0;

  constructor(map: MapData, private readonly atlas: Atlas, private readonly scene: Scene) {
    this.yards = [
      ...map.places.filter((p) => p.type === 'port' || p.type === 'airport').map((p) => new Yard(p.type as Kind, p)),
      ...map.stations.map((p) => new Yard('station', p)),
    ];
  }

  private docked(id: number): { yard: Yard; bay: Bay; truck: Truck } | null {
    for (const yard of this.yards) if (yard.shown) for (const bay of yard.bays) if (bay.truck?.id === id) return { yard, bay, truck: bay.truck };
    return null;
  }

  /** Gdzie naprawdę widać pojazd firmy; null = tam, gdzie mówi symulacja. */
  pose(v: Vehicle, back = 0): Pose | null {
    if (v.kind === 'wagon') return null;
    const q = this.docked(v.id);
    if (q) return this.spot(q.bay, q.truck, back);
    const l = this.late.get(v.id);
    if (!l) return null;
    const p = l.path.at(l.s - back);
    return { x: p.x + l.dx, y: p.y + l.dy, heading: p.heading };
  }

  /** Rysunek stoi przy rampie, więc na mapie nie wolno go powtórzyć. */
  owns = (v: Vehicle): boolean => !!this.docked(v.id);

  private spot(bay: Bay, t: Truck, back = 0): Pose {
    const path = t.stage === 'inn' ? bay.inn : t.stage === 'out' ? bay.out : bay.back;
    const p = path.at(t.s - back);
    return { x: p.x + t.dx, y: p.y + t.dy, heading: p.heading };
  }

  private tail(kind: Vehicle['kind']): number {
    if (kind === 'semi') return TRAILER + (this.atlas.sheets.trailer?.length ?? 11.3) / 2;
    return (this.atlas.sheets[kind === 'van' ? 'auto_van' : kind]?.length ?? 6) / 2;
  }

  /** Firmy, które mają tu teraz sprawy: wagony na stacji, zlecenia w porcie i na lotnisku. */
  private firms(sim: Sim, yard: Yard): Tint[] {
    const s = sim.state;
    const ids = new Set<number>();
    if (yard.kind === 'station') for (const v of s.vehicles) { if (v.kind === 'wagon' && v.train < 0 && cityOf(sim, v) === yard.place.city) ids.add(v.owner); }
    else {
      for (const o of s.orders) if ((o.way === 'sea') === (yard.kind === 'port')) ids.add(o.owner);
      for (const v of s.vehicles) if (v.owner !== ME && (v.from === yard.place.id || v.to === yard.place.id)) ids.add(v.owner);
    }
    return [...ids].map((i) => tint(sim.company(i).color));
  }

  private hire(sim: Sim, yard: Yard): Truck {
    const n = ++this.count;
    const firms = this.firms(sim, yard);
    const h = hash(n, 3, 7);
    const { kinds } = yard.plan;
    const kind = kinds[Math.floor(hash(n, 5, 1) * kinds.length)]!;
    const color = firms.length && h < 0.65 ? firms[Math.floor(hash(n, 9, 2) * firms.length)]! : HAULIERS[Math.floor(h * 97) % HAULIERS.length]!;
    return { id: -1, kind, color, stage: 'inn', s: 0, tail: this.tail(kind), wait: 0, stay: 16 + 22 * hash(n, 4, 4), loads: hash(n, 8, 8) < 0.5, dx: 0, dy: 0 };
  }

  /** `dt` to czas animacji, `rush` ile razy szybciej od niej biegnie gra. */
  update(dt: number, rush: number, sim: Sim, view: View): void {
    this.clock += dt;
    const here = new Map<string, Vehicle[]>();
    const alive = new Map<number, Vehicle>();
    for (const v of sim.state.vehicles) {
      if (v.kind === 'wagon') continue;
      alive.set(v.id, v);
      const id = v.phase === 'loading' ? v.from : v.phase === 'unloading' ? v.to : '';
      if (id !== 'port' && id !== 'airport') continue;
      const l = here.get(id);
      if (l) l.push(v);
      else here.set(id, [v]);
    }
    for (const yard of this.yards) {
      const { place: p } = yard;
      const [X, Y] = [px(p.x + p.w / 2, p.y + p.d / 2), py(p.x + p.w / 2, p.y + p.d / 2)];
      const r = (p.w + p.d) * 60;
      const seen = view.zoom > 0.14 && X + r > view.x0 && X - r < view.x1 && Y + r > view.y0 && Y - r < view.y1;
      const list = here.get(p.id) ?? [];
      if (!seen) {
        if (yard.shown) for (const b of yard.bays) b.truck = null;
        yard.shown = false;
        continue;
      }
      if (!yard.shown) {
        // gracz dopiero tu spojrzał: przy rampach już ktoś stoi
        yard.shown = true;
        yard.next = 5;
        const free = [...yard.bays].sort((a, b) => hash(p.x, a.x, this.count) - hash(p.x, b.x, this.count));
        for (const v of list) {
          const b = free.pop();
          if (b && !this.late.has(v.id)) b.truck = this.adopt(sim, b, v, true);
        }
        for (let i = 0; i < yard.plan.crowd && free.length > 1; i++) {
          const b = free.pop()!;
          const t = this.hire(sim, yard);
          b.truck = { ...t, stage: 'dock', s: t.tail, wait: t.stay * hash(i, this.count, 6) };
        }
      }
      if (!dt) continue;
      const free = yard.bays.filter((b) => !b.truck);
      if (free.length && !yard.moving) {
        const v = list.find((q) => !this.docked(q.id) && !this.late.has(q.id));
        const b = free[Math.floor(hash(this.count, p.x, 9) * free.length)]!;
        if (v) b.truck = this.adopt(sim, b, v, false);
        else if ((yard.next -= dt) < 0 && free.length > 1 && yard.bays.filter((q) => q.truck?.id === -1).length < yard.plan.crowd) {
          yard.next = 4 + 9 * hash(this.count, p.y, 2);
          b.truck = this.hire(sim, yard);
        }
      }
      for (const b of yard.bays) if (b.truck) this.move(dt, rush, sim, yard, b, b.truck, alive);
    }
    for (const [id, l] of this.late) {
      const v = alive.get(id);
      if (!v) {
        this.late.delete(id);
        continue;
      }
      const path = sim.path(v);
      const goal = path === l.path ? v.s : l.path.length;
      l.s = Math.min(goal, l.s + 17 * (1 + 1.3 * rush) * dt);
      const k = Math.exp(-dt * 1.2);
      l.dx *= k;
      l.dy *= k;
      if (l.s >= goal && Math.hypot(l.dx, l.dy) < 0.3) this.late.delete(id);
    }
  }

  private adopt(sim: Sim, bay: Bay, v: Vehicle, there: boolean): Truck {
    const tail = this.tail(v.kind);
    const from = sim.pose(v);
    const start = bay.inn.at(0);
    return { id: v.id, kind: v.kind, color: tint(sim.company(v.owner).color), stage: there ? 'dock' : 'inn', s: there ? tail : 0, tail, wait: 0, stay: 7, loads: v.phase === 'loading', dx: there ? 0 : from.x - start.x, dy: there ? 0 : from.y - start.y };
  }

  private move(dt: number, rush: number, sim: Sim, yard: Yard, bay: Bay, t: Truck, alive: Map<number, Vehicle>): void {
    const k = Math.exp(-dt * 0.9);
    t.dx *= k;
    t.dy *= k;
    const v = t.id >= 0 ? alive.get(t.id) : undefined;
    // przy szybszej grze plac też działa żwawiej
    const pace = v ? 1 + rush * 0.25 : 1;
    if (t.stage === 'inn') {
      const left = bay.inn.length - t.s;
      t.s += Math.max(1.6, Math.min(SPEED, left * 0.9)) * pace * dt;
      if (t.s >= bay.inn.length) [t.stage, t.s] = ['back', bay.back.length];
    } else if (t.stage === 'back') {
      t.s -= Math.max(0.6, Math.min(BACK, (t.s - t.tail) * 0.9 + 0.3)) * pace * dt;
      if (t.s <= t.tail) [t.stage, t.s, t.wait] = ['dock', t.tail, 0];
    } else if (t.stage === 'dock') {
      t.wait += dt * pace;
      const id = yard.place.id;
      const busy = v && ((v.phase === 'loading' && v.from === id) || (v.phase === 'unloading' && v.to === id));
      if (busy) t.loads = v.phase === 'loading';
      if (t.wait > t.stay && !busy && !yard.moving) t.stage = 'out';
    } else {
      t.s += Math.min(SPEED, 1.5 + (t.s - t.tail) * 0.8) * pace * dt;
      if (t.s < bay.out.length) return;
      bay.truck = null;
      if (!v) return;
      const p = this.spot(bay, t);
      const path = sim.path(v);
      // stoi już u celu albo jest w drodze: rysunek dogania go od początku trasy
      const q = path.at(0);
      this.late.set(v.id, { path, s: 0, dx: p.x - q.x, dy: p.y - q.y });
    }
  }

  draw(list: List, sim: Sim, view: View): void {
    const { sheets } = this.atlas;
    for (const yard of this.yards) {
      if (!yard.shown) continue;
      const put = (sheet: Sheet | undefined, x: number, y: number, heading: number, color: Tint | null, z = 0, alpha = 1, index?: number) => {
        if (sheet) this.scene.frame(sheet, list, x, y, heading, 1, index, yard.lift(x, y, z), color, z, alpha);
      };
      for (const bay of yard.bays) {
        const t = bay.truck;
        if (!t) continue;
        // obcy pojawiają się i znikają na drodze przed bramą
        const alpha = t.id >= 0 ? 1 : t.stage === 'inn' ? Math.min(1, t.s / 6) : t.stage === 'out' ? Math.min(1, (bay.out.length - t.s) / 6) : 1;
        const p = this.spot(bay, t);
        put(sheets[t.kind === 'van' ? 'auto_van' : t.kind], p.x, p.y, p.heading, t.color, 0, alpha);
        if (t.kind === 'semi') {
          const q = this.spot(bay, t, TRAILER);
          put(sheets.trailer, q.x, q.y, q.heading, t.color, 0, alpha);
        }
        if (view.zoom > 0.3) this.crew(yard, bay, t, put, sim);
      }
      if (yard.kind === 'airport' && view.zoom > 0.25) this.apron(yard, sim, put);
    }
  }

  /** Ludzie i wózki przy jednej ciężarówce. */
  private crew(yard: Yard, bay: Bay, t: Truck, put: (sheet: Sheet | undefined, x: number, y: number, heading: number, color: Tint | null, z?: number, alpha?: number, index?: number) => void, sim: Sim): void {
    const { sheets } = this.atlas;
    const { tail, ramp, high } = yard.plan;
    const side = yard.place.turn ? -1 : 1; // ta strona drzwi, którą widać zza naczepy
    const n = Math.floor(bay.x * 7) + yard.place.x;
    // palety czekające obok drzwi
    const pile: Point = [bay.x + side * 2.25, tail + (yard.kind === 'station' ? 3.4 : 1.5)];
    const [ux, uy] = yard.at(pile);
    put(sheets.pallet, ux, uy, 0, t.stage === 'dock' && !t.loads ? t.color : PARCELS[n % PARCELS.length]!, high);
    if (t.stage !== 'dock') return;
    /** Droga tam i z powrotem; `full` mówi, czy w danej chwili coś niesie. */
    const trip = (a: Point, b: Point, speed: number, shift: number, rest: number) => {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const round = 2 * (len / speed + rest);
      const q = (((t.wait + shift * round) % round) + round) % round;
      const go = len / speed;
      const there = q < go + rest; // idzie do ciężarówki
      const w = there ? Math.min(1, q / go) : 1 - Math.min(1, (q - go - rest) / go);
      return { p: [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w] as Point, there, still: w === 0 || w === 1, full: there === t.loads, walked: w * len };
    };
    const facing = (a: Point, b: Point) => {
      const [p, q] = [yard.at(a), yard.at(b)];
      return Math.atan2(q[1] - p[1], q[0] - p[0]);
    };
    const inside = tail - 0.7; // dalej są już w naczepie
    if (yard.kind !== 'station') {
      // wózek widłowy z hali prosto do naczepy; wraca tyłem
      const [a, b]: [Point, Point] = [[bay.x, ramp + 1], [bay.x, tail - 0.4]];
      const k = trip(a, b, 2.6, 0, 0.9);
      if (k.p[1] < ramp - 0.2 && sheets.forklift) {
        const h = facing(a, b);
        const [x, y] = yard.at(k.p);
        put(sheets.forklift, x, y, h, null, high);
        if (k.full) {
          const [u, v] = yard.at([k.p[0], k.p[1] - 1.7]);
          put(sheets.pallet, u, v, h, t.color, high + 0.35);
        }
      }
    }
    // ładowacze z paczkami w rękach albo na wózku ręcznym
    const crew = sheets.crew;
    const porter = sheets.porter;
    if (!crew || !porter) return;
    const train = yard.kind === 'station' && sim.state.trains.some((q) => q.wait > 0 && sim.net.lines[q.line]!.ways[q.way].stops[q.next]?.city === yard.place.city);
    const hands = yard.kind === 'station' ? 3 : 2;
    for (let i = 0; i < hands; i++) {
      const from: Point = yard.kind === 'station' ? [bay.x + side * (0.6 + i * 1.1), train || i === 1 ? ramp + 0.6 : ramp - 1.8] : [bay.x + side * (2 + i * 0.4), tail + 2.2 + i * 0.7];
      const to: Point = [bay.x + side * (0.5 - i * 0.45), tail - 0.9];
      const cart = i === 1 && yard.kind === 'station';
      const k = trip(from, to, cart ? WALK * 0.85 : WALK, i / hands + 0.13 * i, 0.8);
      if (k.p[1] < inside) continue;
      const h = k.there ? facing(from, to) : facing(to, from);
      const dir = ((Math.round((h / (2 * Math.PI)) * 8) % 8) + 8) % 8;
      const step = Math.floor((k.walked / 0.42) % 4);
      const [x, y] = yard.at(k.p);
      if (cart) put(porter, x, y, 0, t.color, high, 1, (k.full ? 0 : 32) + dir * 4 + step);
      else put(crew, x, y, 0, t.color, high, 1, ((((n + i * 2) % 6) * 8 + dir) * CREW) + (k.still ? 8 + (Math.floor(t.wait * 3) % 2) : (k.full ? 4 : 0) + step));
    }
    // brygadzista z listą
    if (n % 2) {
      const [x, y] = yard.at([bay.x + side * 1.9, tail + 0.7]);
      const h = facing([0, 1], [0, 0]);
      const dir = ((Math.round((h / (2 * Math.PI)) * 8) % 8) + 8) % 8;
      put(crew, x, y, 0, t.color, high, 1, ((n % 6) * 8 + dir) * CREW + 10 + (Math.floor(this.clock * 1.5) % 2));
    }
  }

  /** Wózki widłowe między samolotem a magazynem: najpierw import, potem eksport. */
  private apron(yard: Yard, sim: Sim, put: (sheet: Sheet | undefined, x: number, y: number, heading: number, color: Tint | null, z?: number, alpha?: number) => void): void {
    const { forklift, pallet } = this.atlas.sheets;
    if (!forklift || !pallet) return;
    const t = planePhase(sim.state.day);
    const stay = PLANES.leave - PLANES.unload;
    const air = sim.state.orders.filter((o) => o.way === 'air');
    const colors = (dir: 'import' | 'export') => air.filter((o) => o.dir === dir && (dir === 'import' ? o.phase === 'away' : o.phase === 'ready' || o.phase === 'open')).map((o) => tint(sim.company(o.owner).color));
    const loops: Point[][] = [[[26, 66], [26, 60], [21.5, 56], [21.5, 45.5]], [[40, 66], [40, 60], [46.5, 56], [46.5, 45.5]]];
    loops.forEach((pts, j) => {
      const path = smooth(pts.map(yard.at), 3);
      const rides = 3; // tam i z powrotem na postój
      for (let i = 0; i < 2; i++) {
        const q = ((t - PLANES.unload) / stay) * rides - i * 0.5;
        const n = Math.floor(q);
        const u = q - n;
        if (q < 0 || n >= rides) {
          // samolotu nie ma: wózki czekają przed bramą
          const [x, y] = yard.at([pts[0]![0] + (i ? 1.6 : -1.6), 62.2]);
          const [a, b] = [yard.at([0, 1]), yard.at([0, 0])];
          put(forklift, x, y, Math.atan2(b[1] - a[1], b[0] - a[0]), null);
          continue;
        }
        const out = u < 0.5; // jedzie do samolotu
        const w = out ? Math.min(1, u / 0.44) : Math.max(0, 1 - (u - 0.5) / 0.44);
        const s = w * path.length;
        const dir = n + i * 0.5 < rides / 2 ? 'import' : 'export';
        const p = path.at(s);
        const h = p.heading + (out ? 0 : Math.PI);
        const shift = out ? 0.9 : -0.9; // dwa pasy, żeby się mijały
        const [x, y] = [p.x - Math.sin(p.heading) * shift, p.y + Math.cos(p.heading) * shift];
        if (s < 2.6) continue; // w hali
        put(forklift, x, y, h, null);
        if (out !== (dir === 'export')) continue;
        const list = colors(dir);
        const c = list.length && hash(n, i, j) < 0.7 ? list[(n + i + j) % list.length]! : PARCELS[(n * 3 + i + j * 2) % PARCELS.length]!;
        put(pallet, x + Math.cos(h) * 1.75, y + Math.sin(h) * 1.75, h, c, 0.35);
      }
    });
  }
}
