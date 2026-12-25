// Place przed zakładami i sklepami: ciężarówka skręca z drogi w bramę, staje na pasie, cofa i wyjeżdża na drogę.
// Tylko obraz, tak jak przeładunek w porcie; po wyjeździe pojazd dogania swoje miejsce z symulacji (chase.ts).
import type { Sim, Vehicle } from '../sim/sim';
import type { SiteType } from '../world/catalog';
import type { MapData, Place } from '../world/gen';
import { TILE, type Path, type Pose } from '../world/route';
import type { View } from './ambient';
import type { Atlas, Sheet } from './assets';
import { NEAR, type Chase } from './chase';
import { CREW } from './farm';
import { LANES, hasLot, sides } from './lanes';
import { onSite, smooth, type Point } from './flight';
import { px, py, tint, type List, type Scene, type Tint } from './scene';

const TRAILER = 7.6; // od środka ciągnika do środka naczepy
const SPEED = 9; // m/s na placu
const BACK = 4;
const STAY = 3.5; // najkrótszy postój w sekundach

interface Slot {
  side: -1 | 1;
  stand: number; // gdzie staje środek pojazdu
  truck: Truck | null;
}
interface Truck {
  id: number;
  kind: Vehicle['kind'];
  color: Tint;
  stage: 'inn' | 'dock' | 'back' | 'out';
  s: number;
  tail: number;
  wait: number;
  loads: boolean;
  inn: Path;
  back: Path; // od miejsca, w którym zawraca, do postoju; jedzie nią tyłem
  out: Path | null;
  /** Tir na małym placu nie ma jak zawrócić, więc cofa aż na drogę. */
  astern: boolean;
  join: number; // w którym miejscu trasy wyjazd łączy się z drogą
  road?: { path: Path; end: string }; // trasa, na którą wyjeżdża
}

class Lot {
  readonly at: (p: Point) => Point;
  readonly slots: Slot[];
  readonly gate: number;
  readonly lane: number;
  readonly wall: number;
  readonly round: number;
  readonly narrow: boolean;
  private readonly key: number;
  shown = false;

  constructor(readonly place: Place) {
    this.at = onSite(place);
    const [w] = place.turn ? [place.d, place.w] : [place.w, place.d];
    this.gate = (place.turn ? w - (w >> 1) - 0.5 : (w >> 1) + 0.5) * TILE;
    ({ lane: this.lane, wall: this.wall } = LANES[place.type as SiteType]!);
    this.narrow = w === 2;
    this.round = this.narrow ? 3.4 : 4.4;
    this.slots = sides(w * TILE, this.gate).map((side) => ({ side, stand: this.gate + side * (this.narrow ? 10.5 : 12), truck: null }));
    this.key = place.x + place.w + place.y + place.d;
  }

  /** Pojazdy na placu leżą nad obrazkiem budynku, a między sobą według odległości od patrzącego. */
  lift(x: number, y: number, z = 0): number {
    const { place: p } = this;
    if (x < p.x * TILE || y < p.y * TILE || x > (p.x + p.w) * TILE || y > (p.y + p.d) * TILE) return 0;
    const d = (x + y) / TILE;
    return this.key + 0.01 + (d - p.x - p.y) * 0.01 - d - z * 0.01;
  }

  get moving(): boolean {
    return this.slots.some(({ truck: t }) => t && t.stage !== 'dock');
  }

  /** Wolne miejsce; tir potrzebuje całego pasa, więc wjeżdża tylko na pusty plac. */
  room(kind: Vehicle['kind']): Slot | null {
    const busy = this.slots.filter((s) => s.truck);
    if (busy.some((s) => s.truck!.kind === 'semi') || (kind === 'semi' && busy.length)) return null;
    return this.slots.find((s) => !s.truck) ?? null;
  }
}

/** Plac, na który wjeżdża się z kolejki przed bramą. */
export interface Gate {
  shown: boolean;
  moving: boolean;
  enter(sim: Sim, v: Vehicle, at: Pose): boolean;
}

export class Lots {
  /** Port i lotnisko mają własne place (freight.ts), ale kolejka na drodze jest wspólna. */
  readonly gates = new Map<string, Gate>();
  private readonly lots = new Map<string, Lot>();
  private readonly hosts = new Map<string, string>();
  /** Czekający przed bramą, jeden za drugim. */
  private readonly queue = new Map<number, { path: Path; s: number; place: string }>();
  private readonly docks = new Map<number, { lot: Lot; slot: Slot; truck: Truck }>();

  constructor(map: MapData, private readonly atlas: Atlas, private readonly scene: Scene, private readonly chase: Chase) {
    for (const p of map.places) {
      if (p.host) this.hosts.set(p.id, p.host);
      else if (hasLot(p)) this.lots.set(p.id, new Lot(p));
    }
  }

  has = (id: number): boolean => this.docks.has(id);

  pose(id: number, back = 0): Pose | null {
    const q = this.docks.get(id);
    if (q) return this.spot(q.truck, back);
    const w = this.queue.get(id);
    return w ? w.path.at(w.s - back) : null;
  }

  private spot(t: Truck, back = 0): Pose {
    return (t.stage === 'inn' ? t.inn : t.stage === 'out' && t.out ? t.out : t.back).at(t.s - back);
  }

  private tail(kind: Vehicle['kind']): number {
    if (kind === 'semi') return TRAILER + (this.atlas.sheets.trailer?.length ?? 11.3) / 2;
    return (this.atlas.sheets[kind === 'van' ? 'auto_van' : kind]?.length ?? 6) / 2;
  }

  /** Wpuszcza pojazd; `from` to miejsce na drodze, z którego skręca, a bez niego pojazd już stoi. */
  private enter(sim: Sim, lot: Lot, v: Vehicle, from: Pose | null): boolean {
    const slot = lot.room(v.kind);
    if (!slot) return false;
    const { gate, lane, round, at } = lot;
    const { side } = slot;
    const astern = lot.narrow && v.kind === 'semi';
    const there = !from;
    if (astern && !from) from = sim.path(v).at(sim.path(v).length - NEAR);
    const stand = slot.stand + (v.kind === 'semi' ? side * 1.5 : 0);
    const turn = gate - 1.4 - side * round; // tu kończy cofanie i skręca do wyjazdu
    const pts: Point[] = [[stand, lane]];
    if (from) {
      const p = this.place(lot, from);
      // z drogi biegnącej wzdłuż frontu skręca od razu, z biegnącej prosto w bramę trzyma się prawej strony
      const x = gate + (Math.abs(p.along) > 0.5 ? Math.sign(p.along) * 2.4 : 1.4);
      if (Math.abs(p.along) > 0.5) pts.unshift([x, p.y]);
      else pts.unshift([p.x, Math.min(p.y + 1, -1)]);
      pts.unshift([p.x, p.y]);
      pts.splice(2, 0, [x, lane]);
    } else pts.unshift([turn, lane]);
    const inn = smooth(pts.map(at), round);
    const back = astern ? inn : smooth([at([turn, lane]), at([stand, lane])], 1);
    const truck: Truck = {
      id: v.id, kind: v.kind, color: tint(sim.company(v.owner).color), stage: there ? 'dock' : 'inn', s: there ? back.length : 0, tail: this.tail(v.kind), wait: 0,
      loads: (this.host(v.leg[1]) === lot.place.id) === (v.phase === 'toPickup' || v.phase === 'loading'), inn, astern, back, out: null, join: 0,
    };
    slot.truck = truck;
    this.docks.set(v.id, { lot, slot, truck });
    this.queue.delete(v.id);
    return true;
  }

  /** Punkt mapy w metrach działki; `along` to ruch wzdłuż frontu. */
  private place(lot: Lot, p: Pose): { x: number; y: number; along: number } {
    const [ox, oy] = lot.at([0, 0]);
    const [ux, uy] = lot.at([1, 0]);
    const [ex, ey] = [ux - ox, uy - oy];
    const [vx, vy] = lot.at([0, 1]);
    const [X, Y] = [p.x - ox, p.y - oy];
    return { x: X * ex + Y * ey, y: X * (vx - ox) + Y * (vy - oy), along: Math.cos(p.heading) * ex + Math.sin(p.heading) * ey };
  }

  /** Spóźniony pojazd dojechał pod bramę, choć w symulacji już stąd ruszył. */
  visit = (sim: Sim, v: Vehicle, place: string, at: Pose): boolean => {
    const gate = this.gates.get(place);
    if (gate) return gate.shown && !gate.moving && gate.enter(sim, v, at);
    const lot = this.lots.get(place);
    return !!lot?.shown && !lot.moving && this.enter(sim, lot, v, at);
  };

  hold = (id: number, path: Path, s: number, place: string): void => void this.queue.set(id, { path, s, place });

  known = (place: string): boolean => this.lots.has(place);
  /** Lokal w centrum handlowym przyjmuje towar na placu całego centrum. */
  host = (place: string): string => this.hosts.get(place) ?? place;

  /** Czy punkt ma teraz na ekranie plac, na który można wjechać. */
  open = (place: string): boolean => !!(this.gates.get(place) ?? this.lots.get(place))?.shown;

  /** `coming` to pojazdy, które według symulacji są w danym punkcie albo zaraz do niego dojadą. */
  update(dt: number, rush: number, sim: Sim, view: View, coming: Map<string, Vehicle[]>, alive: Map<number, Vehicle>): void {
    for (const [id, w] of this.queue) {
      const v = alive.get(id);
      if (v && sim.path(v) === w.path && !this.chase.has(id)) continue;
      this.queue.delete(id);
      // w symulacji już odjechał, a na mapie dopiero czeka przed bramą: niech mimo to wjedzie
      if (v && !this.chase.has(id)) this.chase.follow(id, w.path, w.s, w.place);
    }
    for (const [id, lot] of this.lots) {
      const { place: p } = lot;
      const [X, Y] = [px(p.x + p.w / 2, p.y + p.d / 2), py(p.x + p.w / 2, p.y + p.d / 2)];
      const r = (p.w + p.d) * 60;
      const seen = view.zoom > 0.22 && X + r > view.x0 && X - r < view.x1 && Y + r > view.y0 && Y - r < view.y1;
      if (!seen) {
        if (lot.shown) {
          for (const s of lot.slots) this.leave(s);
          for (const v of coming.get(id) ?? []) this.queue.delete(v.id);
        }
        lot.shown = false;
        continue;
      }
      const list = (coming.get(id) ?? []).filter((v) => !this.docks.has(v.id) && !this.chase.has(v.id));
      if (!lot.shown) {
        // gracz dopiero tu spojrzał: kto miał być na placu, już tam stoi
        lot.shown = true;
        for (const v of list) if (v.phase === 'loading' || v.phase === 'unloading') this.enter(sim, lot, v, null);
      }
      if (!dt) continue;
      this.line(dt * (1 + rush), sim, p.id, list.filter((v) => !this.docks.has(v.id)));
      for (const s of lot.slots) if (s.truck) this.move(dt, rush, sim, lot, s, s.truck, alive.get(s.truck.id));
    }
  }

  /** Kolejka na drodze: pierwszy skręca w bramę, gdy na placu jest miejsce, reszta staje za nim. */
  line(dt: number, sim: Sim, place: string, list: Vehicle[]): void {
    const at = (v: Vehicle) => this.queue.get(v.id)?.s ?? v.s;
    let room = NEAR;
    list.sort((a, b) => sim.path(a).length - at(a) - sim.path(b).length + at(b)).forEach((v, i) => {
      const path = sim.path(v);
      const limit = Math.max(0, path.length - room);
      const was = this.queue.get(v.id);
      const old = was?.path === path ? was.s : null;
      // gdy ktoś stanie na początku kolejki, pozostali się nie cofają
      const s = old === null ? Math.min(v.s, limit) : Math.max(old, Math.min(v.s, limit, old + 14 * dt));
      room += this.tail(v.kind) * 2 + 2.5;
      if (!i && s > limit - 0.5 && this.visit(sim, v, place, path.at(s))) return;
      if (s < v.s) this.queue.set(v.id, { path, s, place });
      else this.queue.delete(v.id);
    });
  }

  private leave(slot: Slot): void {
    if (slot.truck) this.docks.delete(slot.truck.id);
    slot.truck = null;
  }

  private move(dt: number, rush: number, sim: Sim, lot: Lot, slot: Slot, t: Truck, v: Vehicle | undefined): void {
    if (!v) return this.leave(slot);
    const step = (1 + rush * 0.25) * dt;
    if (t.stage === 'inn') {
      t.s += Math.max(1.6, Math.min(SPEED, (t.inn.length - t.s) * 1.1)) * step;
      if (t.s >= t.inn.length) [t.stage, t.s, t.wait] = ['dock', t.back.length, 0];
    } else if (t.stage === 'dock') {
      t.wait += step;
      const busy = (v.phase === 'loading' || v.phase === 'unloading') && this.host(v.leg[1]) === lot.place.id;
      if (busy) t.loads = v.phase === 'loading';
      if (t.wait > STAY && !busy && !lot.moving) t.stage = 'back';
    } else if (t.stage === 'back') {
      t.s -= Math.max(0.8, Math.min(BACK, t.s * 1.2, (t.back.length - t.s) * 1.5 + 0.9)) * step;
      if (t.s > 0) return;
      // przy bliskim sąsiedzie w symulacji zdążył już obrócić i znów tu jedzie: zostaje na placu
      if (this.host(v.leg[1]) === lot.place.id) {
        [t.stage, t.s, t.inn] = ['inn', 0, t.back];
        return;
      }
      if (t.astern) {
        this.leave(slot);
        return this.chase.turn(sim, v, t.back.at(0));
      }
      [t.stage, t.s] = ['out', 0];
      this.plan(sim, lot, slot, t, v);
    } else {
      t.s += Math.min(SPEED, 1.5 + t.s) * step;
      if (t.s < t.out!.length) return;
      const p = this.spot(t);
      this.leave(slot);
      // stoi już u celu albo jest w drodze: rysunek dogania go od miejsca, w którym włączył się do ruchu
      if (!t.join || !t.road) return;
      // gdy w symulacji zaczął już następny odcinek, najpierw dojeżdża tym, na który wyjechał
      if (sim.path(v) === t.road.path) this.chase.add(sim, v, p, t.join);
      else this.chase.follow(v.id, t.road.path, t.join, t.road.end);
    }
  }

  /** Wyjazd z zakrętem od razu w stronę, w którą prowadzi trasa. */
  private plan(sim: Sim, lot: Lot, slot: Slot, t: Truck, v: Vehicle): void {
    const { gate, lane, round, at } = lot;
    const pts: Point[] = [[gate - 1.4 - slot.side * round, lane], [gate - 1.4, lane], [gate - 1.4, 0]].map((p) => at(p as Point));
    const path = sim.path(v);
    t.road = { path, end: v.leg[1] };
    const [a, b] = [path.at(0), path.at(6.5)];
    const [gx, gy] = [(lot.place.gate[0] + 0.5) * TILE, (lot.place.gate[1] + 0.5) * TILE];
    t.join = Math.hypot(a.x - gx, a.y - gy) < TILE && path.length > 12 ? 6.5 : 0;
    if (t.join) pts.push([a.x, a.y], [b.x, b.y]);
    t.out = smooth(pts, round);
  }

  draw(list: List, view: View): void {
    const { sheets } = this.atlas;
    for (const { lot, slot, truck: t } of this.docks.values()) {
      if (!lot.shown) continue;
      const put = (sheet: Sheet | undefined, x: number, y: number, heading: number, color: Tint | null, index?: number, z = 0) => {
        if (sheet) this.scene.frame(sheet, list, x, y, heading, 1, index, lot.lift(x, y, z), color, z);
      };
      const p = this.spot(t);
      put(sheets[t.kind === 'van' ? 'auto_van' : t.kind], p.x, p.y, p.heading, t.color);
      if (t.kind === 'semi') {
        const q = this.spot(t, TRAILER);
        put(sheets.trailer, q.x, q.y, q.heading, t.color);
      }
      if (t.stage === 'dock' && view.zoom > 0.3) this.crew(lot, slot, t, put);
    }
  }

  /** Ludzie noszą towar między tyłem pojazdu a budynkiem. */
  private crew(lot: Lot, slot: Slot, t: Truck, put: (sheet: Sheet | undefined, x: number, y: number, heading: number, color: Tint | null, index?: number, z?: number) => void): void {
    const { crew, pallet, forklift } = this.atlas.sheets;
    const rear = slot.stand - slot.side * (t.tail + 0.6);
    const works = lot.wall - lot.lane < 8 && !lot.narrow;
    if (pallet) {
      const [x, y] = lot.at([rear - slot.side * 1.6, lot.lane + 2]);
      put(pallet, x, y, 0, t.color);
    }
    const n = lot.place.x + lot.place.y;
    for (let i = 0; i < (works && forklift ? 3 : 2); i++) {
      const lift = i === 2;
      const a: Point = [rear - slot.side * (lift ? 1.2 : 0.2 + i), lot.lane + (lift ? 0.4 : 0.8)];
      const b: Point = [a[0], lot.wall - 0.4];
      const len = b[1] - a[1];
      const go = len / (lift ? 2.6 : 1.7);
      const q = (t.wait + i * go * 0.9) % (2 * go + 1.2);
      const there = q < go + 0.6; // idzie do budynku
      const w = there ? Math.min(1, q / go) : Math.max(0, 1 - (q - go - 0.6) / go);
      const [x, y] = lot.at([a[0], a[1] + len * w]);
      const [[ax, ay], [bx, by]] = [lot.at(a), lot.at(b)];
      const h = Math.atan2(by - ay, bx - ax) + (there ? 0 : Math.PI);
      const full = there !== t.loads;
      if (lift) {
        put(forklift, x, y, h, null);
        if (full) put(pallet, x + Math.cos(h) * 1.7, y + Math.sin(h) * 1.7, h, t.color, undefined, 0.35);
        continue;
      }
      if (!crew) continue;
      const dir = ((Math.round((h / (2 * Math.PI)) * 8) % 8) + 8) % 8;
      const frame = w === 0 || w === 1 ? CREW.bend + (Math.floor(t.wait * 3) % 2) : (full ? CREW.carry : CREW.walk) + (Math.floor((w * len) / 0.42) % 4);
      put(crew, x, y, 0, t.color, (((n + i * 2) % 6) * 8 + dir) * CREW.phases + frame);
    }
  }
}
