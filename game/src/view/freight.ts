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
import { approach, enter, leave, type Approach } from './approach';
import { Chase, JOIN, NEAR } from './chase';
import { onSite, smooth, type Point } from './flight';
import { Lots } from './lots';
import { px, py, tint, type List, type Scene, type Tint } from './scene';

const ROAD = 12; // m/s na drodze przed bramą
const CLEAR = 26; // po tylu metrach wyjeżdżający jest już na swoim pasie i nie blokuje wjazdu
const FREE = tint('#a4a79d'); // hangar, którego nikt teraz nie zajmuje
const TRAILER = 7.6; // od środka ciągnika do środka naczepy
const SPEED = 11; // m/s na placu
const BACK = 4.4;
const WALK = 1.7;
const CREW = 12; // klatek na kierunek w arkuszu `crew`
/** Obce firmy przewozowe. */
const HAULIERS = ['#d9dcdd', '#7d868c', '#3a4249', '#c9b98a'].map(tint);
const PARCELS = ['#a63a2c', '#2f5f8f', '#d0872f', '#3f7a5a', '#8a5a9a'].map(tint);

type Kind = 'port' | 'airport' | 'station';
interface Bay {
  back: Path; // od rampy na koniec wjazdu; ciężarówka jedzie nią tyłem
  /** Firma, która zajmuje hangar, dopóki ma tu towar. */
  firm: number | null;
  truck: Truck | null;
  x: number;
}
interface Truck {
  /** Numer pojazdu firmy; −1 to obcy przewoźnik. */
  id: number;
  kind: Vehicle['kind'];
  color: Tint;
  stage: 'inn' | 'back' | 'dock' | 'out';
  inn: Path; // z drogi, wzdłuż rampy, za swoje stanowisko
  gate: number; // tyle metrów wjazdu to jeszcze droga przed bramą
  out: Path | null; // od rampy na drogę; znana dopiero przy odjeździe
  turn: number; // tyle metrów przed końcem wyjazdu ciężarówka opuszcza plac
  s: number;
  tail: number; // od środka pojazdu do tylnych drzwi
  wait: number;
  stay: number;
  loads: boolean; // towar idzie na ciężarówkę, a nie z niej
  /** Przesunięcie względem miejsca, w którym stała na drodze; szybko maleje. */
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
      inn: (x) => [[60, 31.5], [56, 31.5], [56, 18.4], [x - 14, 18.4]], over: (x) => [[x, 18.4], [x - 14, 18.4]], out: (x) => [[x, 15.4], [59.4, 15.4], [59.4, 28.5], [60, 28.5]],
    };
  if (kind === 'airport')
    return {
      tail: 69.1, ramp: 73.8, high: 1.1, bays: [46, 50.5, 55, 59.5], round: 5, crowd: 2, kinds: ['truck_big', 'semi', 'van', 'truck_mid'],
      inn: (x) => [[144, 67.8], [139.8, 67.8], [139.8, 81.8], [70, 81.8], [70, 49.5], [x - 14, 49.5]], over: (x) => [[x, 49.5], [x - 14, 49.5]],
      out: (x) => [[x, 47.6], [74, 47.6], [74, 78.6], [136.2, 78.6], [136.2, 64.2], [144, 64.2]],
    };
  const gate = turn ? 18 : 30;
  const left = (x: number) => x < 30;
  return {
    tail: 18.8, ramp: 24.4, high: 1, bays: turn ? [31.5, 35, 38.5] : [23, 27, 31.5, 35, 38.5], round: 3.5, crowd: 2, kinds: ['truck_mid', 'van', 'truck_big', 'truck_small'],
    inn: (x) => [[gate - 1.8, 0], [gate - 1.8, 4.6], [left(x) ? x - 7.6 : x + 7.6, 4.6]], over: (x) => [[x, 4.6], [left(x) ? x - 7.6 : x + 7.6, 4.6]], out: (x) => [[x, 2.6], [gate + 1.8 + (x < gate + 4 && x > gate ? -1 : 0), 2.6], [gate + 1.8, 0]],
  };
}

class Yard {
  readonly at: (p: Point) => Point;
  readonly plan: Plan;
  readonly bays: Bay[];
  readonly key: number;
  shown = false;
  next = 0;
  /** Skąd i dokąd jeżdżą ciężarówki obcych firm. */
  private readonly road: Approach;

  constructor(readonly kind: Kind, readonly place: Place, map: MapData) {
    this.road = approach(map, place);
    this.at = onSite(place);
    this.plan = plan(kind, place.turn);
    const { round, tail } = this.plan;
    this.bays = this.plan.bays.map((x) => ({ x, truck: null, firm: null, back: smooth([[x, tail] as Point, ...this.plan.over(x)].map(this.at), round) }));
    this.key = place.x + place.w + place.y + place.d;
  }

  /** Wjazd na stanowisko z drogi `road`; bez niej z głównej drogi od strony miasta. */
  way(bay: Bay, road: Point[] = this.road.inn): Pick<Truck, 'inn' | 'gate'> {
    const pts = this.plan.inn(bay.x).map(this.at);
    const inn = smooth(enter(road, pts), this.plan.round);
    return { inn, gate: Math.max(0, inn.length - smooth(pts, this.plan.round).length - 3) };
  }

  /** Wyjazd ze stanowiska prosto w stronę, w którą prowadzi `road`. */
  exit(bay: Bay, road: Point[] = this.road.out): Pick<Truck, 'out' | 'turn'> {
    const pts = ([[bay.x, this.plan.tail], ...this.plan.out(bay.x)] as Point[]).map(this.at);
    const out = smooth(leave(pts, road), this.plan.round);
    return { out, turn: Math.max(0, out.length - smooth(pts, this.plan.round).length) };
  }

  /** Róg obrazka hangaru w polach i głębokość: hangar jest za wszystkim, co stoi przed jego bramą. */
  shed(x: number): { x: number; y: number; key: number } {
    const front = { port: 41, airport: 73.6, station: 19.2 }[this.kind];
    const [a, b] = this.at([x - 6, front + 8]);
    const [c, d] = this.at([x + 6, front - 4]);
    const [e, f] = this.at([x, front + (this.kind === 'station' ? 0.4 : 6)]);
    return { x: Math.min(a, c) / TILE, y: Math.min(b, d) / TILE, key: this.lift(e, f) + (e + f) / TILE };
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

  /** Ktoś właśnie dojeżdża drogą do bramy, więc nikt przed niego nie wjedzie. */
  get coming(): boolean {
    return this.bays.some(({ truck: t }) => t?.stage === 'inn' && t.s < t.gate + 12);
  }

  /** Jeden manewr naraz, żeby ciężarówki na siebie nie wjeżdżały. */
  get moving(): boolean {
    return this.bays.some(({ truck: t }) => t && (t.stage === 'back' || (t.stage === 'inn' && t.s >= t.gate) || (t.stage === 'out' && t.s < t.tail + CLEAR)));
  }
}

export class Freight {
  private readonly yards: Yard[];
  private readonly chase = new Chase();
  private readonly lots: Lots;
  private clock = 0;
  private count = 0;

  constructor(map: MapData, private readonly atlas: Atlas, private readonly scene: Scene) {
    this.yards = [
      ...map.places.filter((p) => p.type === 'port' || p.type === 'airport').map((p) => new Yard(p.type as Kind, p, map)),
      ...map.stations.map((p) => new Yard('station', p, map)),
    ];
    this.lots = new Lots(map, atlas, scene, this.chase);
    for (const yard of this.yards) if (yard.kind !== 'station') this.lots.gates.set(yard.place.id, {
      get shown() { return yard.shown; },
      get moving() { return yard.moving; },
      enter: (sim, v, at) => this.enter(sim, yard, v, at),
    });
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
    return this.lots.pose(v.id, back) ?? this.chase.pose(v.id, back);
  }

  /** Rysunek jest na placu, więc na mapie nie wolno go powtórzyć. */
  owns = (v: Vehicle): boolean => this.lots.has(v.id) || !!this.docked(v.id);

  private spot(bay: Bay, t: Truck, back = 0): Pose {
    const path = t.stage === 'inn' ? t.inn : t.stage === 'out' ? t.out! : bay.back;
    const p = path.at(t.s - back);
    return { x: p.x + t.dx, y: p.y + t.dy, heading: p.heading };
  }

  private tail(kind: Vehicle['kind']): number {
    if (kind === 'semi') return TRAILER + (this.atlas.sheets.trailer?.length ?? 11.3) / 2;
    return (this.atlas.sheets[kind === 'van' ? 'auto_van' : kind]?.length ?? 6) / 2;
  }

  /** Firmy, które mają tu teraz sprawy: wagony na stacji, zlecenia w porcie i na lotnisku. */
  private firms(sim: Sim, yard: Yard): number[] {
    const s = sim.state;
    const ids = new Set<number>();
    if (yard.kind === 'station') for (const v of s.vehicles) { if (v.kind === 'wagon' && v.train < 0 && cityOf(sim, v) === yard.place.city) ids.add(v.owner); }
    else {
      for (const o of s.orders) if ((o.way === 'sea') === (yard.kind === 'port')) ids.add(o.owner);
      for (const v of s.vehicles) if ((v.from === yard.place.id || v.to === yard.place.id)) ids.add(v.owner);
    }
    return [...ids].sort((a, b) => Number(b === ME) - Number(a === ME));
  }

  /** Każda firma, która ma tu towar, dostaje hangar w swoim kolorze i trzyma go do końca zlecenia. */
  private lease(sim: Sim, yard: Yard): void {
    const firms = this.firms(sim, yard);
    for (const b of yard.bays) if (b.firm !== null && !firms.includes(b.firm) && !b.truck) b.firm = null;
    for (const f of firms) {
      if (yard.bays.some((b) => b.firm === f)) continue;
      const free = yard.bays.filter((b) => b.firm === null);
      const b = free.find((q) => !q.truck) ?? free[0] ?? (f === ME ? yard.bays[0] : undefined);
      if (b) b.firm = f;
    }
  }

  /** Obca ciężarówka; do zajętego hangaru przyjeżdża w kolorze jego firmy. */
  private hire(sim: Sim, yard: Yard, bay: Bay): Truck {
    const n = ++this.count;
    const h = hash(n, 3, 7);
    const { kinds } = yard.plan;
    const kind = kinds[Math.floor(hash(n, 5, 1) * kinds.length)]!;
    const color = bay.firm !== null ? tint(sim.company(bay.firm).color) : HAULIERS[Math.floor(h * 97) % HAULIERS.length]!;
    return { id: -1, kind, color, stage: 'inn', ...yard.way(bay), out: null, turn: 0, s: 0, tail: this.tail(kind), wait: 0, stay: 16 + 22 * hash(n, 4, 4), loads: hash(n, 8, 8) < 0.5, dx: 0, dy: 0 };
  }

  /** `dt` to czas animacji, `rush` ile razy szybciej od niej biegnie gra. */
  update(dt: number, rush: number, sim: Sim, view: View): void {
    this.clock += dt;
    const here = new Map<string, Vehicle[]>();
    const coming = new Map<string, Vehicle[]>();
    const alive = new Map<number, Vehicle>();
    for (const v of sim.state.vehicles) {
      if (v.kind === 'wagon') continue;
      alive.set(v.id, v);
      const end = this.lots.host(v.leg[1]);
      if (this.lots.known(end) && (v.phase === 'loading' || v.phase === 'unloading' || sim.path(v).length - v.s < 90)) {
        const l = coming.get(end);
        if (l) l.push(v);
        else coming.set(end, [v]);
      }
      const id = v.leg[1];
      if ((id !== 'port' && id !== 'airport') || (v.phase !== 'loading' && v.phase !== 'unloading' && sim.path(v).length - v.s > 90)) continue;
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
        this.lease(sim, yard);
        const free = [...yard.bays].sort((a, b) => Number(a.firm !== null) - Number(b.firm !== null) || hash(p.x, a.x, this.count) - hash(p.x, b.x, this.count));
        for (const v of list) {
          if (this.chase.has(v.id) || (v.phase !== 'loading' && v.phase !== 'unloading')) continue;
          const b = free.find((q) => q.firm === v.owner) ?? free[0];
          if (!b) break;
          free.splice(free.indexOf(b), 1);
          b.truck = this.adopt(sim, yard, b, v, null);
        }
        for (let i = 0; i < yard.plan.crowd && free.length > 1; i++) {
          const b = free.pop()!;
          const t = this.hire(sim, yard, b);
          b.truck = { ...t, stage: 'dock', s: t.tail, wait: t.stay * hash(i, this.count, 6) };
        }
      }
      if (!dt) continue;
      this.lease(sim, yard);
      // pojazdy firm czekają w kolejce przed bramą, aż zwolni się hangar
      const queue = list.filter((q) => !this.docked(q.id) && !this.chase.has(q.id));
      if (yard.kind !== 'station') this.lots.line(dt * (1 + rush), sim, p.id, queue);
      const free = yard.bays.filter((b) => !b.truck);
      if (!queue.length && free.length > 1 && !yard.moving && !yard.coming) {
        if ((yard.next -= dt) < 0 && yard.bays.filter((q) => q.truck?.id === -1).length < yard.plan.crowd) {
          yard.next = 4 + 9 * hash(this.count, p.y, 2);
          // najpierw tam, gdzie jakaś firma czeka na towar
          const hot = free.filter((q) => q.firm !== null);
          const from = hot.length && hash(this.count, 6, p.x) < 0.75 ? hot : free;
          const b = from[Math.floor(hash(this.count, p.x, 9) * from.length)]!;
          b.truck = this.hire(sim, yard, b);
        }
      }
      for (const b of yard.bays) if (b.truck) this.move(dt, rush, sim, yard, b, b.truck, alive);
    }
    this.lots.update(dt, rush, sim, view, coming, alive);
    if (dt) this.chase.update(dt, rush, sim, alive, this.lots);
  }

  /** Pojazd firmy skręca z drogi na plac: najchętniej do hangaru w swoim kolorze. */
  private enter(sim: Sim, yard: Yard, v: Vehicle, at: Pose): boolean {
    if (yard.coming) return false;
    const free = yard.bays.filter((b) => !b.truck);
    const b = free.find((q) => q.firm === v.owner) ?? free.find((q) => q.firm === null) ?? free[0];
    if (!b) return false;
    b.truck = this.adopt(sim, yard, b, v, at);
    return true;
  }

  /** `at` to miejsce na drodze, z którego skręca; bez niego pojazd już stoi. */
  private adopt(sim: Sim, yard: Yard, bay: Bay, v: Vehicle, from: Pose | null): Truck {
    const tail = this.tail(v.kind);
    const path = sim.path(v);
    const at = from ?? path.at(path.length - NEAR);
    const there = !from;
    const behind: Point = [at.x - Math.cos(at.heading) * 14, at.y - Math.sin(at.heading) * 14];
    const { inn, gate } = yard.way(bay, [behind, [at.x, at.y]]);
    return { id: v.id, kind: v.kind, color: tint(sim.company(v.owner).color), stage: there ? 'dock' : 'inn', inn, gate, out: null, turn: 0, s: there ? tail : 14, tail, wait: 0, stay: 4, loads: (v.leg[1] === yard.place.id) === (v.phase === 'loading' || v.phase === 'toPickup'), dx: 0, dy: 0 };
  }

  private move(dt: number, rush: number, sim: Sim, yard: Yard, bay: Bay, t: Truck, alive: Map<number, Vehicle>): void {
    const k = Math.exp(-dt * 0.9);
    t.dx *= k;
    t.dy *= k;
    const v = t.id >= 0 ? alive.get(t.id) : undefined;
    // przy szybszej grze plac też działa żwawiej
    const pace = v ? 1 + rush * 0.25 : 1;
    if (t.stage === 'inn') {
      const { gate, inn } = t;
      const fast = t.s < gate ? Math.min(ROAD, SPEED * 0.7 + (gate - t.s) * 0.4) : SPEED;
      const was = t.s;
      const taken = was < gate && yard.moving;
      t.s += Math.max(1.6, Math.min(fast, (inn.length - t.s) * 0.9)) * pace * dt;
      // przed bramą czeka, aż na placu skończy się manewr
      if (taken && t.s >= gate) t.s = was;
      if (t.s >= inn.length) [t.stage, t.s] = ['back', bay.back.length];
    } else if (t.stage === 'back') {
      t.s -= Math.max(0.6, Math.min(BACK, (t.s - t.tail) * 0.9 + 0.3)) * pace * dt;
      if (t.s <= t.tail) [t.stage, t.s, t.wait] = ['dock', t.tail, 0];
    } else if (t.stage === 'dock') {
      t.wait += dt * pace;
      const id = yard.place.id;
      const busy = v && (v.phase === 'loading' || v.phase === 'unloading') && v.leg[1] === id;
      if (busy) t.loads = v.phase === 'loading';
      if (t.wait > t.stay && !busy && !yard.moving) {
        t.stage = 'out';
        const path = v && sim.path(v);
        // własna ciężarówka od razu skręca na swoją trasę
        const own = path && v.leg[0] === id && path.length > 14;
        Object.assign(t, yard.exit(bay, own ? [0, JOIN].map((q) => [path.at(q).x, path.at(q).y] as Point) : undefined));
      }
    } else {
      const out = t.out!;
      t.s += Math.min(t.s > out.length - t.turn ? ROAD : SPEED, 1.5 + (t.s - t.tail) * 0.8) * pace * dt;
      if (t.s < out.length) return;
      bay.truck = null;
      if (!v) return;
      // stoi już u celu albo jest w drodze: rysunek dogania go od miejsca, w którym włączył się w ruch
      this.chase.add(sim, v, this.spot(bay, t), sim.path(v).length > 14 ? JOIN : 0);
    }
  }

  draw(list: List, sim: Sim, view: View): void {
    this.lots.draw(list, view);
    const { sheets } = this.atlas;
    for (const yard of this.yards) {
      if (!yard.shown) continue;
      const put = (sheet: Sheet | undefined, x: number, y: number, heading: number, color: Tint | null, z = 0, alpha = 1, index?: number) => {
        if (sheet) this.scene.frame(sheet, list, x, y, heading, 1, index, yard.lift(x, y, z), color, z, alpha);
      };
      const sprite = `${yard.kind === 'station' ? 'gatebay' : 'dockbay'}_${yard.place.turn}`;
      for (const bay of yard.bays) {
        const shed = yard.shed(bay.x);
        this.scene.sprite(list, sprite, shed.x, shed.y, shed.key, 1, bay.firm === null ? FREE : tint(sim.company(bay.firm).color));
      }
      for (const bay of yard.bays) {
        const t = bay.truck;
        if (!t) continue;
        // obcy pojawiają się i znikają na drodze przed bramą
        const alpha = t.id >= 0 ? 1 : t.stage === 'inn' ? Math.min(1, t.s / 14) : t.stage === 'out' ? Math.min(1, (t.out!.length - t.s) / 14) : 1;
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
