// Ogólne pociągi: jeżdżą po stałych liniach, a na stacjach doczepiają i odczepiają wagony firm.
import { TRAIN, WAGON_LENGTH, WAGON_OF, type WagonType } from './config';
import type { Line, Network, Stop } from './network';
import { TILE, type Path, type Pose } from '../world/route';
import type { Sim, Vehicle } from './sim';

export interface Train {
  id: number;
  line: number;
  way: 0 | 1;
  s: number;
  /** Najbliższy przystanek na linii; pociąg na nim stoi, gdy wait > 0. */
  next: number;
  wait: number;
  held: number; // s czekania za innym pociągiem
  /** Pojazdy (zestawy wagonów) firm w kolejności doczepienia. */
  sets: number[];
}
/** Lokomotywy i wagony, które zawsze jadą w składzie. */
const HEADS = [
  { sheet: 'loco_steam', length: 12, own: ['wagon_van', 'wagon_open'] },
  { sheet: 'loco_diesel', length: 16, own: ['wagon_van', 'wagon_van', 'wagon_tank'] },
];
const OWN_LENGTH: Record<string, number> = { wagon_van: 6.5, wagon_open: 6, wagon_tank: 6.2 };
const GAP = 0.6;

export const headOf = (t: Train) => HEADS[t.line % 2]!;
export const wayOf = (net: Network, t: Train): Line['ways'][number] => net.lines[t.line]!.ways[t.way];
export const pathOf = (net: Network, t: Train): Path => wayOf(net, t).path;

/** Pociągi rozstawione równo po wszystkich liniach. */
export function startTrains(net: Network): Train[] {
  const out: Train[] = [];
  net.lines.forEach(({ ways }, line) => {
    const round = ways[0].path.length + ways[1].path.length;
    const many = Math.max(1, Math.round(round / TRAIN.every / (net.map.cities.length > 60 ? 2 : 1)));
    for (let i = 0; i < many; i++) {
      let s = ((i + (line % 3) * 0.33) / many) * round;
      const way = s >= ways[0].path.length ? 1 : 0;
      if (way) s -= ways[0].path.length;
      const { stops } = ways[way];
      out.push({ id: out.length, line, way, s, next: Math.max(1, stops.findIndex((q) => q.s > s)), wait: 0, held: 0, sets: [] });
    }
  });
  return out;
}

export interface Part {
  sheet: string;
  back: number; // od środka lokomotywy
  set: Vehicle | null;
}
/** Skład od lokomotywy do ostatniego wagonu. */
export function partsOf(sim: Sim, t: Train): Part[] {
  const head = headOf(t);
  const out: Part[] = [{ sheet: head.sheet, back: 0, set: null }];
  let end = head.length / 2;
  const add = (sheet: string, length: number, set: Vehicle | null) => {
    out.push({ sheet, back: end + GAP + length / 2, set });
    end += GAP + length;
  };
  for (const w of head.own) add(w, OWN_LENGTH[w]!, null);
  for (const id of t.sets) {
    const v = sim.vehicle(id);
    if (!v) continue;
    const type: WagonType = WAGON_OF[v.product];
    for (let i = 0; i < v.count; i++) add(`own_${type}`, WAGON_LENGTH[type], v);
  }
  return out;
}

/** Miasto, do którego jadą wagony. */
const goal = (sim: Sim, v: Vehicle) => sim.place(v.phase === 'toDropoff' ? v.to : v.from).city;
/** Miasto, w którym wagony stoją albo czekają na pociąg. */
export const yard = (sim: Sim, v: Vehicle) => (v.halt >= 0 ? v.halt : sim.place(v.phase === 'toDropoff' || v.phase === 'loading' ? v.from : v.to).city);

/** Czy pociąg dowiezie wagony do miasta `to`; jadący tam dużym objazdem przepuszczają. */
const suits = (sim: Sim, from: Stop, to: number, ahead: Stop[]): boolean => {
  const q = ahead.find((o) => o.city === to);
  return !!q && q.s - from.s < sim.net.ride(from.city, to) * 1.3 + 600;
};

/** Ile sekund do najbliższego pociągu, który zabierze te wagony; do podpowiedzi w panelu. */
export function nextTrain(sim: Sim, v: Vehicle): number {
  const a = yard(sim, v);
  const b = sim.net.hop(a, goal(sim, v));
  let best = Infinity;
  for (const t of sim.state.trains) {
    let s = 0;
    for (let k = 0; k < 2; k++) {
      const { path, stops } = sim.net.lines[t.line]!.ways[(t.way + k) % 2]!;
      const at = k ? 0 : t.s;
      const i = stops.findIndex((q) => q.city === a && q.s >= at - 1);
      if (i >= 0 && suits(sim, stops[i]!, b, stops.slice(i + 1))) {
        best = Math.min(best, (s + stops[i]!.s - at) / TRAIN.speed + (k ? stops.length : i) * TRAIN.dwell * 0.6);
        break;
      }
      s += path.length - at;
    }
  }
  return best;
}

function couple(sim: Sim, t: Train, stop: Stop, ahead: Stop[]): void {
  let free = TRAIN.cars - t.sets.reduce((a, id) => a + (sim.vehicle(id)?.count ?? 0), 0);
  const waiting = sim.state.vehicles.filter((v) => v.kind === 'wagon' && v.train < 0 && (v.phase === 'toDropoff' || v.phase === 'toPickup') && yard(sim, v) === stop.city && suits(sim, stop, sim.net.hop(stop.city, goal(sim, v)), ahead));
  for (const v of waiting.sort((a, b) => b.wait - a.wait)) {
    if (v.count > free) continue;
    free -= v.count;
    v.train = t.id;
    v.wait = 0;
    t.sets.push(v.id);
    const off = sim.net.hop(stop.city, goal(sim, v));
    v.halt = off === goal(sim, v) ? -1 : off;
    const far = Math.abs(ahead.find((q) => q.city === off)!.s - stop.s) / 1000;
    sim.book(v.owner, 'vehicles', -v.cargo * TRAIN.fee * far);
  }
}

function uncouple(sim: Sim, t: Train, city: number): void {
  t.sets = t.sets.filter((id) => {
    const v = sim.vehicle(id);
    if (!v) return false;
    if ((v.halt >= 0 ? v.halt : goal(sim, v)) !== city) return true;
    v.train = -1;
    if (v.halt >= 0) return false; // przesiadka: wagony czekają tu na następny pociąg
    v.phase = v.phase === 'toDropoff' ? 'unloading' : 'loading';
    v.wait = 0;
    return false;
  });
}

const NEAR = 200;
const cellOf = (p: Pose, wide: number) => (Math.floor(p.y / NEAR) + 1) * wide + Math.floor(p.x / NEAR) + 1;

/** Ostatnie położenia pociągów i to, czy ktoś stoi przed nimi; nie trafia do zapisu. */
const watch = new WeakMap<Sim, { trains: Train[]; turn: number; poses: Pose[]; jam: boolean[] }>();

export function runTrains(sim: Sim, dt: number): void {
  const { trains } = sim.state;
  // przy setkach pociągów każdy rozgląda się co kilka kroków, z zapasem drogi na ten czas
  const share = Math.max(1, Math.round(trains.length / 80));
  let w = watch.get(sim);
  if (w?.trains !== trains) watch.set(sim, (w = { trains, turn: 0, poses: trains.map((t) => pathOf(sim.net, t).at(t.s)), jam: trains.map(() => false) }));
  const { poses, jam } = w;
  const turn = (w.turn = (w.turn + 1) % share);
  trains.forEach((t, i) => {
    if (i % share === turn) poses[i] = pathOf(sim.net, t).at(t.s);
  });
  // siatka co 200 m, żeby każdy skład sprawdzał tylko sąsiadów, a nie wszystkie pociągi w kraju
  const wide = Math.ceil((sim.map.n * TILE) / NEAR) + 2;
  const near: number[][] = [];
  poses.forEach((p, i) => (near[cellOf(p, wide)] ??= []).push(i));
  for (const [i, t] of trains.entries()) {
    const { path, stops } = wayOf(sim.net, t);
    if (t.wait > 0) {
      t.wait -= dt;
      if (t.wait > 0) continue;
      // odjazd: na końcu linii pociąg zawraca
      if (t.next >= stops.length - 1) {
        t.way = t.way ? 0 : 1;
        t.s = 0;
        t.next = 0;
      }
      const now = wayOf(sim.net, t).stops;
      couple(sim, t, now[t.next]!, now.slice(t.next + 1));
      t.next++;
      continue;
    }
    // zator na rozjeździe: po 9 s czekania pociąg przez 4 s jedzie mimo wszystko
    if (i % share === turn) jam[i] = ahead(sim, t, trains, poses, near, wide, 20 + (share - 1) * TRAIN.speed * dt);
    if (t.held > 13 || !jam[i]) t.held = 0;
    else if ((t.held += dt) < 9) continue;
    const stop = stops[t.next] ?? { city: -1, s: path.length };
    t.s = Math.min(t.s + TRAIN.speed * dt, stop.s);
    if (t.s < stop.s) continue;
    t.wait = TRAIN.dwell;
    uncouple(sim, t, stop.city);
  }
}

/** Czy przed lokomotywą, na tym samym torze, jest inny skład. */
function ahead(sim: Sim, t: Train, trains: Train[], poses: Pose[], near: number[][], wide: number, reach: number): boolean {
  const me = poses[t.id]!;
  const [cos, sin] = [Math.cos(me.heading), Math.sin(me.heading)];
  const mid = cellOf(me, wide);
  for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) for (const i of near[mid + j * wide + k] ?? []) {
    const p = poses[i]!;
    const o = trains[i]!;
    if (o === t || Math.abs(p.x - me.x) + Math.abs(p.y - me.y) > 190) continue;
    const path = pathOf(sim.net, o);
    for (const { back } of partsOf(sim, o)) {
      if (back > o.s + 1) break; // ogon, który wystaje za początek linii
      const q = path.at(o.s - back);
      const dx = q.x - me.x;
      const dy = q.y - me.y;
      const along = dx * cos + dy * sin;
      if (along > 0.1 && along < reach && Math.abs(dy * cos - dx * sin) < 1.6 && Math.cos(q.heading - me.heading) > 0.3) return true;
    }
  }
  return false;
}
