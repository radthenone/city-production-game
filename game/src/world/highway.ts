// Autostrady: plan osi na dużej mapie, węzły ze ślimakami, wysokość jezdni nad drogami i wodą oraz przejazd między zjazdami.
import { WAY_SPEED } from '../sim/config';
import type { Rng } from './rng';
import { DIRS, Path, TILE, type Cell, type Hop } from './route';

/** Miejsce, w którym oś biegnie prosto: skrzyżowanie autostrad, węzeł z drogą, koniec nad morzem albo granica kraju. */
export interface Pin {
  t: number;
  lat: number;
  half: number; // tyle pól w każdą stronę oś jest prosta
  kind: 'cross' | 'town' | 'end' | 'edge';
}
/** Oś autostrady: dla każdego t (pola wzdłuż x albo y) jej położenie w poprzek. */
export interface Line {
  axis: 0 | 1; // 0 = biegnie wzdłuż x, 1 = wzdłuż y
  from: number;
  to: number;
  pins: Pin[];
  /** Wysokość jezdni w metrach co pół pola. */
  z: Float32Array;
  /** 1 = most: pod jezdnią jest droga, tor, woda albo druga autostrada. */
  span: Uint8Array;
}
type Join = { line: number; way: 0 | 1; t: number };
type Gate = { cell: Cell; d: number };
/** Łącznica albo wjazd: jednokierunkowa jezdnia. */
export interface Ramp {
  pts: [number, number, number][]; // metry i wysokość
  /** Odległość lewej i prawej krawędzi od toru jazdy w kolejnych punktach. */
  left: number[];
  right: number[];
  from: Join | Gate;
  to: Join | Gate;
  length: number;
  /** Koniec autostrady: jezdnia jest już częścią osi. */
  bare?: boolean;
}
export interface Highway {
  lines: Line[];
  ramps: Ramp[];
  /** Dodatkowe połączenia dróg z wjazdami: pole -> maska kierunków. */
  mouths: Map<number, number>;
  hops: Map<number, Hop[]>;
}

export const LANES = [3.2, 6.6] as const; // środki pasów od osi
export const EDGE = 10.2; // krawędź pobocza
export const AUX = 10.6; // środek pasa włączania
export const INNER = 8.3; // linia krawędziowa
const LOOP = 22; // promień ślimaka
const REACH = 142; // tyle metrów od skrzyżowania zaczynają się łącznice
export const CROSS = 12; // połowa boku węzła w polach
const TOWN = 13;
// zjazd dochodzi do drogi pod autostradą na jej piątym, a wjazd na ósmym polu od osi, każdy na swoim pasie
const OUT = 5 * TILE - 1.8;
const IN = 8 * TILE + 1.8;
const DECK = 6.2; // m nad drogą

const smooth = (q: number) => q * q * (3 - 2 * q);
const right = ([x, y]: readonly [number, number]): [number, number] => [-y, x];

/** Położenie osi w poprzek i jej nachylenie. */
export function lateral(l: Line, t: number): [number, number] {
  const { pins } = l;
  for (let i = 1; i < pins.length; i++) {
    const [a, b] = [pins[i - 1]!, pins[i]!];
    if (t > b.t - b.half && i < pins.length - 1) continue;
    const [t0, t1] = [a.t + a.half, b.t - b.half];
    if (t <= t0) return [a.lat, 0];
    if (t >= t1) return [b.lat, 0];
    const q = (t - t0) / (t1 - t0);
    return [a.lat + (b.lat - a.lat) * smooth(q), ((b.lat - a.lat) * 6 * q * (1 - q)) / (t1 - t0)];
  }
  return [pins[pins.length - 1]!.lat, 0];
}
/** Punkt na jezdni w metrach; `off` w prawo od osi dla kierunku rosnącego t. */
export function spot(l: Line, t: number, off = 0): { x: number; y: number; ux: number; uy: number } {
  const [lat, slope] = lateral(l, t);
  const k = 1 / Math.hypot(1, slope);
  const [ux, uy] = l.axis ? [slope * k, k] : [k, slope * k];
  const [x, y] = l.axis ? [lat, t] : [t, lat];
  return { x: x * TILE - uy * off, y: y * TILE + ux * off, ux, uy };
}
export function heightAt(l: Line, t: number): number {
  const q = Math.min(l.z.length - 1.001, Math.max(0, (t - l.from) * 2));
  const i = Math.floor(q);
  return l.z[i]! + (l.z[i + 1]! - l.z[i]!) * (q - i);
}
/** Zwężenie przed końcem autostrady: 1 = pełna szerokość, 0 = zwykła droga. */
export const narrow = (l: Line, t: number): number => (l.pins[l.pins.length - 1]!.kind === 'end' ? smooth(Math.min(1, Math.max(0, (l.to - t) / 9))) : 1);

/** Prostokąt węzła na mapie: [x, y, szer., głęb.]. */
export function zone(l: Line, p: Pin): [number, number, number, number] {
  const c = Math.floor(p.lat);
  const m = Math.floor(p.t);
  const [a0, a1, side] = p.kind === 'cross' ? [m - CROSS, m + CROSS, CROSS] : p.kind === 'town' ? [m - TOWN, m + TOWN, 9] : [l.to - 12, l.to - 1, 4];
  return l.axis ? [c - side, a0, 2 * side + 1, a1 - a0 + 1] : [a0, c - side, a1 - a0 + 1, 2 * side + 1];
}

/** Gdzie na mapie (ułamek jej boku) biegną autostrady wzdłuż morza i w jego stronę oraz ile węzłów mają między skrzyżowaniami. */
const ALONG = [0.29, 0.65];
const TOWARD = [0.2, 0.5, 0.8];
const KNOTS_ALONG = [1, 2, 2, 1];
const KNOTS_TOWARD = [1, 2, 1];

/**
 * Siatka autostrad: dwie wzdłuż morza i trzy w jego stronę. `bad` liczy wodę w prostokącie (rzeka bardzo dużo),
 * a `shore` mówi, gdzie zaczyna się morze na danej wysokości brzegu.
 */
export function plan(n: number, rng: Rng, seaSide: 0 | 1, bad: (x: number, y: number, w: number, d: number) => number, shore: (a: number) => number): Line[] | null {
  const along = seaSide; // oś autostrad biegnących wzdłuż brzegu
  const line = (axis: 0 | 1, to: number): Line => ({ axis, from: 0, to, pins: [], z: new Float32Array(0), span: new Uint8Array(0) });
  const A = ALONG.map(() => line(along, n));
  const B = TOWARD.map(() => line((1 - along) as 0 | 1, n));
  const half = (v: number) => Math.floor(v) + 0.5;
  const best = (many: number, make: () => { l: Line; p: Pin }): Pin | null => {
    let pin: Pin | null = null;
    let score = 1000;
    for (let i = 0; i < many; i++) {
      const { l, p } = make();
      const v = bad(...zone(l, p));
      if (v < score) [pin, score] = [p, v];
    }
    return pin;
  };
  // skrzyżowania: a wzdłuż brzegu, b w stronę morza
  const cross: Pin[][] = [];
  for (const [i, a] of ALONG.entries()) {
    cross.push([]);
    for (const b of TOWARD) {
      const p = best(50, () => ({ l: A[i]!, p: { t: half(n * b + rng.range(-16, 16)), lat: half(n * a + rng.range(-16, 16)), half: CROSS + 1, kind: 'cross' } }));
      if (!p) return null;
      cross[i]!.push(p);
    }
  }
  const fill = (l: Line, fixed: Pin[], many: number[]): boolean => {
    const out: Pin[] = [fixed[0]!];
    for (let i = 1; i < fixed.length; i++) {
      const end = fixed[i]!;
      for (let k = 0; k < many[i - 1]!; k++) {
        const a = out[out.length - 1]!;
        const q = 1 / (many[i - 1]! - k + 1);
        const p = best(40, () => {
          const t = half(a.t + (end.t - a.t) * q + rng.range(-6, 6));
          const room = Math.max(0, Math.min(t - a.t - a.half - TOWN - 1, 40)) * 0.42;
          const lat = half(a.lat + (end.lat - a.lat) * q + rng.range(-9, 9));
          return { l, p: { t, lat: Math.min(half(a.lat + room), Math.max(half(a.lat - room), lat)), half: TOWN + 1, kind: 'town' } };
        });
        if (!p) return false;
        out.push(p);
      }
      const a = out[out.length - 1]!;
      if ((Math.abs(end.lat - a.lat) * 1.5) / (end.t - end.half - a.t - a.half) > 0.8) return false;
      out.push(end);
    }
    l.pins = out;
    return true;
  };
  const edge = (t: number, lat: number): Pin => ({ t, lat: half(lat + rng.range(-10, 10)), half: 2, kind: 'edge' });
  for (const [i, l] of A.entries()) {
    const row = cross[i]!;
    if (!fill(l, [edge(0, row[0]!.lat), ...row, edge(n, row[row.length - 1]!.lat)], KNOTS_ALONG)) return null;
  }
  for (const [j, l] of B.entries()) {
    const row = cross.map((c): Pin => ({ t: c[j]!.lat, lat: c[j]!.t, half: CROSS + 1, kind: 'cross' }));
    const lat = half(row[row.length - 1]!.lat + rng.range(-8, 8));
    l.to = Math.floor(Math.min(...[-6, -3, 0, 3, 6].map((k) => shore(lat + k)))) - 21;
    const end: Pin = { t: l.to, lat, half: 13, kind: 'end' };
    if (bad(...zone(l, end)) > 0) return null;
    if (!fill(l, [edge(0, row[0]!.lat), ...row, end], KNOTS_TOWARD)) return null;
  }
  return [...A, ...B];
}

/** Wszystkie węzły typu „ósemka" z polami drogi, która pod nimi przechodzi. */
export function crossings(lines: Line[]): { ends: [Cell, Cell]; cells: Cell[] }[] {
  return lines.flatMap((l) => l.pins.filter((p) => p.kind === 'town').map((p) => {
    const cells: Cell[] = [];
    for (let v = -10; v <= 10; v++) cells.push(l.axis ? [Math.floor(p.lat) + v, Math.floor(p.t)] : [Math.floor(p.t), Math.floor(p.lat) + v]);
    return { ends: [cells[0]!, cells[20]!] as [Cell, Cell], cells };
  }));
}
/** Pole zwykłej drogi, w które przechodzi autostrada na swoim końcu. */
export const terminals = (lines: Line[]): Cell[] => lines.flatMap((l) => {
  const p = l.pins[l.pins.length - 1]!;
  return p.kind !== 'end' ? [] : [(l.axis ? [Math.floor(p.lat), l.to] : [l.to, Math.floor(p.lat)]) as Cell];
});

/** Wysokość jezdni, łącznice i graf przejazdów; drogi i tory muszą już leżeć. */
export function raise(n: number, lines: Line[], busy: (x: number, y: number) => 0 | 1 | 2): Highway {
  // --- wysokość: most nad każdą drogą, torem i wodą, a pomiędzy łagodne zjazdy --------------
  lines.forEach((l) => {
    const many = (l.to - l.from) * 2 + 1;
    const need = new Float32Array(many).fill(0.3);
    l.span = new Uint8Array(many);
    for (let i = 0; i < many; i++) {
      const t = l.from + i / 2;
      // na końcu jezdnia schodzi do poziomu drogi, w którą przechodzi
      if (l.pins[l.pins.length - 1]!.kind === 'end' && t > l.to - 12) continue;
      for (const off of [-13, -7, 0, 7, 13]) {
        const p = spot(l, t, off);
        const b = busy(Math.floor(p.x / TILE), Math.floor(p.y / TILE));
        if (!b) continue;
        l.span[i] = 1;
        for (let j = Math.max(0, i - 2); j <= Math.min(many - 1, i + 2); j++) need[j] = Math.max(need[j]!, b === 1 ? DECK : 2.6);
      }
      if (l.axis !== lines[0]!.axis) for (const p of l.pins) if (p.kind === 'cross' && Math.abs(t - p.t) < 3) {
        need[i] = DECK;
        if (Math.abs(t - p.t) < 1.6) l.span[i] = 1;
      }
    }
    for (let i = 1; i < many; i++) need[i] = Math.max(need[i]!, need[i - 1]! - 0.42);
    for (let i = many - 2; i >= 0; i--) need[i] = Math.max(need[i]!, need[i + 1]! - 0.42);
    l.z = need.map((_, i) => {
      let sum = 0;
      for (let j = -3; j <= 3; j++) sum += need[Math.min(many - 1, Math.max(0, i + j))]!;
      // koniec schodzi równo do zwykłej drogi
      return (sum / 7) * (l.pins[l.pins.length - 1]!.kind === 'end' ? Math.min(1, (many - 1 - i) / 6) : 1);
    });
  });
  // --- łącznice -----------------------------------------------------------------------------------
  const ramps: Ramp[] = [];
  type Plane = { o: [number, number]; u: readonly [number, number] };
  type Local = [number, number];
  const arc = (cx: number, cy: number, r: number, a0: number, a1: number): Local[] => {
    const many = Math.max(3, Math.ceil((Math.abs(a1 - a0) * r) / 4));
    return Array.from({ length: many + 1 }, (_, i) => [cx + r * Math.cos(a0 + ((a1 - a0) * i) / many), cy + r * Math.sin(a0 + ((a1 - a0) * i) / many)]);
  };
  /** Zmiana odsunięcia z v0 na v1 między u0 i u1. */
  const shift = (u0: number, v0: number, u1: number, v1: number, many = 8): Local[] => Array.from({ length: many + 1 }, (_, i) => [u0 + ((u1 - u0) * i) / many, v0 + (v1 - v0) * smooth(i / many)]);
  const add = (f: Plane, list: Local[], from: Ramp['from'], to: Ramp['to'], start: ((p: Local) => number) | null, end: ((p: Local) => number) | null, offA: (p: Local) => number, offB: (p: Local) => number) => {
    const r = right(f.u);
    const pts = list.filter((p, i) => !i || Math.hypot(p[0] - list[i - 1]![0], p[1] - list[i - 1]![1]) > 0.01);
    const len = [0];
    pts.forEach((p, i) => i && len.push(len[i - 1]! + Math.hypot(p[0] - pts[i - 1]![0], p[1] - pts[i - 1]![1])));
    // na odcinku przy autostradzie łącznica ma jej wysokość, dalej łagodnie przechodzi do wysokości końca
    let a = 0;
    let b = pts.length - 1;
    if (start) while (a < pts.length - 1 && offA(pts[a + 1]!) < AUX + 0.4) a++;
    if (end) while (b > a + 1 && offB(pts[b - 1]!) < AUX + 0.4) b--;
    const za = start ? start(pts[a]!) : 0.1;
    const zb = end ? end(pts[b]!) : 0.1;
    const left: number[] = [];
    const rightE: number[] = [];
    const out = pts.map((p, i): [number, number, number] => {
      const off = i <= a && start ? offA(p) : i >= b && end ? offB(p) : null;
      left.push(off === null ? 2.6 : off - Math.max(INNER, off - 2.6));
      rightE.push(off === null ? 2.6 : Math.max(EDGE, off + 2.6) - off);
      const z = i <= a && start ? start(p) : i >= b && end ? end(p) : za + (zb - za) * smooth((len[i]! - len[a]!) / (len[b]! - len[a]!));
      return [f.o[0] + p[0] * f.u[0] + p[1] * r[0], f.o[1] + p[0] * f.u[1] + p[1] * r[1], z];
    });
    ramps.push({ pts: out, left, right: rightE, from, to, length: len[len.length - 1]! });
  };
  const LANE = LANES[1];
  const unit = (l: Line, way: 0 | 1): [number, number] => (l.axis ? [0, way ? -1 : 1] : [way ? -1 : 1, 0]);
  const dirOf = (u: readonly [number, number]) => DIRS.findIndex(([x, y]) => x === Math.round(u[0]) && y === Math.round(u[1]));
  const wayOf = (l: Line, u: readonly [number, number]): 0 | 1 => ((l.axis ? u[1] : u[0]) > 0 ? 0 : 1);
  const sign = (w: 0 | 1) => (w ? -1 : 1);
  const mouths = new Map<number, number>();
  const mouth = (c: Cell, d: number) => mouths.set(c[1] * n + c[0], (mouths.get(c[1] * n + c[0]) ?? 0) | (1 << d));

  const rows = lines.filter((l) => l.axis === lines[0]!.axis).length;
  for (const [i, a] of lines.slice(0, rows).entries()) for (const [k, pa] of a.pins.filter((p) => p.kind === 'cross').entries()) {
    const j = rows + k;
    const b = lines[j]!;
    const o: [number, number] = a.axis ? [pa.lat * TILE, pa.t * TILE] : [pa.t * TILE, pa.lat * TILE];
    for (const [p, q, ip, iq] of [[a, b, i, j], [b, a, j, i]] as const) for (const way of [0, 1] as const) {
      const u = unit(p, way);
      const r = right(u);
      const [tp, tq] = [p === a ? pa.t : pa.lat, q === a ? pa.t : pa.lat];
      const zp = ([s]: Local) => heightAt(p, tp + (sign(way) * s) / TILE);
      const c = AUX + LOOP;
      // ślimak w lewo: 270 stopni w prawo
      const wl = wayOf(q, [-r[0], -r[1]]);
      add({ o, u }, [...shift(c - 34, LANE, c - 6, AUX), ...arc(c, c, LOOP, -Math.PI / 2, Math.PI), ...shift(c - 6, AUX, c - 34, LANE).map(([x, y]): Local => [y, x])],
        { line: ip, way, t: tp + (sign(way) * (c - 34)) / TILE }, { line: iq, way: wl, t: tq - (sign(wl) * (c - 34)) / TILE },
        zp, ([, v]) => heightAt(q, tq - (sign(wl) * v) / TILE), ([, v]) => v, ([s]) => s);
      // łącznica w prawo dookoła ślimaka
      const wr = wayOf(q, r);
      const R = 42;
      const e = REACH - 30;
      add({ o, u }, [...shift(-REACH, LANE, -e, AUX), ...arc(-e, AUX + R, R, -Math.PI / 2, -Math.PI / 4), ...arc(-AUX - R, e, R, -Math.PI / 4, 0), ...shift(e, -AUX, REACH, -LANE).map(([x, y]): Local => [y, x])],
        { line: ip, way, t: tp - (sign(way) * REACH) / TILE }, { line: iq, way: wr, t: tq + (sign(wr) * REACH) / TILE },
        zp, ([, v]) => heightAt(q, tq + (sign(wr) * v) / TILE), ([, v]) => v, ([s]) => -s);
    }
  }
  lines.forEach((l, line) => {
    for (const p of l.pins) {
      if (p.kind === 'town') for (const way of [0, 1] as const) {
        const u = unit(l, way);
        const r = right(u);
        const o: [number, number] = l.axis ? [p.lat * TILE, p.t * TILE] : [p.t * TILE, p.lat * TILE];
        const cell = (v: number): Cell => [Math.floor(o[0] / TILE + r[0] * v), Math.floor(o[1] / TILE + r[1] * v)];
        const z = ([s]: Local) => heightAt(l, p.t + (sign(way) * s) / TILE);
        const off = ([, v]: Local) => v;
        const R = (OUT - AUX) / 2;
        // zjazd zawija pętlą do drogi, wjazd omija ją szerokim łukiem
        const back: [number, number] = [-u[0], -u[1]];
        add({ o, u }, [...shift(10, LANE, 38, AUX), ...arc(44, AUX + R, R, -Math.PI / 2, Math.PI / 2), [24, OUT], [6, OUT]],
          { line, way, t: p.t + (sign(way) * 10) / TILE }, { cell: cell(5), d: dirOf(back) }, z, null, off, off);
        add({ o, u }, [[6, IN], [18, IN], ...shift(30, IN, 132, AUX, 26), ...shift(136, AUX, 160, LANE)],
          { cell: cell(8), d: dirOf(u) }, { line, way, t: p.t + (sign(way) * 160) / TILE }, null, z, off, off);
        mouth(cell(5), dirOf(u));
        mouth(cell(8), dirOf(u));
      }
      if (p.kind === 'end') {
        const c = terminals([l])[0]!;
        for (const way of [0, 1] as const) {
          const pts = Array.from({ length: 19 }, (_, i): [number, number, number] => {
            const t = l.to - 9 + i / 2;
            const q = spot(l, t, sign(way) * (1.8 + (LANE - 1.8) * narrow(l, t)));
            return [q.x, q.y, heightAt(l, t)];
          });
          const join: Join = { line, way, t: l.to - 9 };
          const gate: Gate = { cell: c, d: dirOf(unit(l, way)) };
          ramps.push({ pts: way ? pts.reverse() : pts, left: [], right: [], from: way ? gate : join, to: way ? join : gate, length: 9 * TILE, bare: true });
        }
        mouth(c, dirOf(unit(l, 1)));
      }
    }
  });
  const high: Highway = { lines, ramps, mouths, hops: new Map() };
  chart(high, n);
  return high;
}

/** Najkrótsze przejazdy autostradą z każdego wjazdu do każdego zjazdu. */
function chart(h: Highway, n: number): void {
  const { ramps } = h;
  const next = ramps.map((r) => {
    const { to } = r;
    if ('cell' in to) return [];
    return ramps.flatMap((q, i) => {
      if ('cell' in q.from || q.from.line !== to.line || q.from.way !== to.way) return [];
      const ahead = (q.from.t - to.t) * sign2(to.way);
      return ahead >= -0.01 ? [[i, ahead * TILE] as const] : [];
    });
  });
  ramps.forEach((r, start) => {
    if (!('cell' in r.from)) return;
    const dist = ramps.map(() => Infinity);
    const prev = ramps.map(() => -1);
    const done = new Set<number>();
    dist[start] = r.length;
    for (;;) {
      let at = -1;
      for (let i = 0; i < ramps.length; i++) if (!done.has(i) && dist[i]! < Infinity && (at < 0 || dist[i]! < dist[at]!)) at = i;
      if (at < 0) break;
      done.add(at);
      for (const [i, d] of next[at]!) {
        const v = dist[at]! + d + ramps[i]!.length;
        if (v < dist[i]!) [dist[i], prev[i]] = [v, at];
      }
    }
    const q = r.from.cell[1] * n + r.from.cell[0];
    const list = h.hops.get(q) ?? [];
    ramps.forEach((e, i) => {
      if (!('cell' in e.to) || dist[i] === Infinity || i === start) return;
      const chain = [i];
      while (chain[0] !== start) chain.unshift(prev[chain[0]!]!);
      list.push({ out: (r.from as Gate).d, to: e.to.cell[1] * n + e.to.cell[0], din: e.to.d, cost: dist[i]! / TILE / WAY_SPEED + 1, chain });
    });
    h.hops.set(q, list);
  });
}
const sign2 = (w: 0 | 1) => (w ? -1 : 1);

/** Tor jazdy po kolejnych łącznicach i prawym pasie autostrady między nimi. */
export function ride(h: Highway, chain: number[]): [number, number, number][] {
  const out: [number, number, number][] = [];
  chain.forEach((k, i) => {
    const r = h.ramps[k]!;
    out.push(...r.pts);
    const b = h.ramps[chain[i + 1] ?? -1];
    if (!b || 'cell' in r.to || 'cell' in b.from) return;
    const l = h.lines[r.to.line]!;
    const s = sign2(r.to.way);
    for (let t = r.to.t + s; (b.from.t - t) * s > 0.2; t += s) {
      const p = spot(l, t, s * LANES[1]);
      out.push([p.x, p.y, heightAt(l, t)]);
    }
  });
  return out;
}

/** Oś jako tor jednego pasa, do ruchu w tle. */
export function lane(l: Line, way: 0 | 1, off: number): Path {
  const pts: [number, number, number][] = [];
  const last = l.to - (l.pins[l.pins.length - 1]!.kind === 'end' ? 9 : 0);
  for (let t = l.from; t <= last; t++) {
    const p = spot(l, t, sign2(way) * off);
    pts.push([p.x, p.y, heightAt(l, t)]);
  }
  return new Path(way ? pts.reverse() : pts);
}
