// Ruch w tle na autostradach: auta trzymają odstęp, zjeżdżają łącznicami i ustępują ciężarówkom firm.
import type { MapData } from '../world/gen';
import { heightAt, LANES, lane, lateral, type Line, type Ramp } from '../world/highway';
import { Path, TILE, type Cell, type Pose } from '../world/route';
import type { Atlas } from './assets';
import type { View } from './ambient';
import { px, py, tint, type List, type Scene } from './scene';

/** Pas autostrady albo łącznica. */
interface Track {
  path: Path;
  /** Zjazdy z tego pasa: miejsce i numer toru łącznicy. */
  exits: { s: number; track: number }[];
  /** Dokąd prowadzi łącznica: pas i miejsce na nim; -1 = zwykła droga. */
  next: number;
  gate: { cell: Cell; d: number } | null;
  at: number;
  box: { x0: number; y0: number; x1: number; y1: number };
}
interface Car {
  sheet: string;
  s: number;
  speed: number;
  now: number;
  seen: number; // zjazd, przy którym kierowca już się zdecydował
  color?: string;
}
export interface Truck extends Pose {
  speed: number;
}
const SHEETS = ['car1', 'car2', 'car3', 'car4', 'car5', 'car6', 'car7', 'car8', 'car9', 'car10', 'taxi'];
const HEAVY = ['truck_mid', 'truck_big', 'semi', 'bus'];
const PLAIN = tint('#d9dcdd');
const HAULIERS = ['#d9dcdd', '#8fa3ad', '#b9a27a', '#6f7f6a', '#9a8fa3'].map(tint);
const SPACE = 95; // średni odstęp między autami na pasie w metrach
const TRAILER = 7.6;
const EDGE = 260; // tyle pikseli za ekranem auta się pojawiają i znikają

export class Motorway {
  private readonly tracks: Track[] = [];
  private readonly cars: Car[][] = [];
  private readonly lines: Line[];

  constructor(map: MapData, private readonly atlas: Atlas, private readonly scene: Scene) {
    const { lines, ramps } = map.high ?? { lines: [], ramps: [] as Ramp[] };
    this.lines = lines;
    // dla każdej osi cztery pasy: kierunek razy dwa plus pas
    for (const l of lines) for (const way of [0, 1] as const) for (const off of LANES) this.add(lane(l, way, off));
    const place = (line: number, way: 0 | 1, t: number) => {
      const l = lines[line]!;
      const { path } = this.tracks[line * 4 + way * 2 + 1]!;
      const last = l.to - (l.pins[l.pins.length - 1]!.kind === 'end' ? 9 : 0);
      return ((way ? last - t : t - l.from) / (last - l.from)) * path.length;
    };
    for (const r of ramps) if (!r.bare) {
      const track = this.add(new Path(r.pts));
      if (!('cell' in r.from)) this.tracks[r.from.line * 4 + r.from.way * 2 + 1]!.exits.push({ s: place(r.from.line, r.from.way, r.from.t), track });
      if ('cell' in r.to) this.tracks[track]!.gate = r.to;
      else [this.tracks[track]!.next, this.tracks[track]!.at] = [r.to.line * 4 + r.to.way * 2 + 1, place(r.to.line, r.to.way, r.to.t)];
    }
    for (const t of this.tracks) t.exits.sort((a, b) => a.s - b.s);
  }

  private add(path: Path): number {
    const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (const [x, y] of path.pts) {
      const [X, Y] = [px(x / TILE, y / TILE), py(x / TILE, y / TILE)];
      [box.x0, box.y0, box.x1, box.y1] = [Math.min(box.x0, X), Math.min(box.y0, Y), Math.max(box.x1, X), Math.max(box.y1, Y)];
    }
    this.cars.push([]);
    return this.tracks.push({ path, exits: [], next: -1, gate: null, at: 0, box }) - 1;
  }

  /** Od którego do którego metra pas jest na ekranie; null = wcale. */
  private stretch({ path, box }: Track, v: View): [number, number] | null {
    if (box.x1 < v.x0 - EDGE || box.x0 > v.x1 + EDGE || box.y1 < v.y0 - EDGE || box.y0 > v.y1 + EDGE) return null;
    let out: [number, number] | null = null;
    for (let s = 0; s <= path.length; s += 24) {
      const p = path.at(s);
      const [X, Y] = [px(p.x / TILE, p.y / TILE), py(p.x / TILE, p.y / TILE)];
      if (X < v.x0 - EDGE || X > v.x1 + EDGE || Y < v.y0 - EDGE || Y > v.y1 + EDGE) continue;
      if (!out) out = [s, s];
      out[1] = s;
    }
    return out && out[1] - out[0] > 60 ? out : null;
  }

  private make(s: number, now: number): Car {
    const right = now % 2 === 1 || now >= this.lines.length * 4;
    const heavy = right && Math.random() < 0.34;
    const sheet = heavy ? HEAVY[Math.floor(Math.random() * HEAVY.length)]! : SHEETS[Math.floor(Math.random() * SHEETS.length)]!;
    return { sheet, s, now, speed: heavy ? 15 + Math.random() * 2 : right ? 17 + Math.random() * 4 : 22 + Math.random() * 5, seen: -1 };
  }

  /** `leave` przejmuje auto, które zjechało na zwykłą drogę. */
  update(dt: number, view: View, trucks: Truck[], leave: (cell: Cell, d: number, sheet: string) => void): void {
    if (!this.lines.length) return;
    if (view.zoom < 0.1) {
      for (const list of this.cars) list.length = 0;
      return;
    }
    const heavy = this.locate(trucks, view);
    this.tracks.forEach((track, k) => {
      const list = this.cars[k]!;
      const seen = this.stretch(track, view);
      if (!seen) {
        list.length = 0;
        return;
      }
      const main = k < this.lines.length * 4;
      const [from, to] = seen;
      const space = main ? SPACE : 210;
      const want = (to - from) / space;
      if (!list.length && dt >= 0) {
        // gracz dopiero tu spojrzał: ruch już trwa
        for (let s = from + Math.random() * space; s < to; s += space * (0.35 + Math.random() * 1.3)) list.push(this.make(s, k));
      } else if (list.length < want * 0.8 && Math.random() < dt * 1.2) {
        const s = main || track.next < 0 ? from : 0;
        // łącznice zapełniają się tylko z dróg, a pasy zza krawędzi ekranu
        const free = !list.some((c) => Math.abs(c.s - s) < 26);
        if (free && (main || track.path.pts[0]![2]! < 0.5)) list.push(this.make(s, k));
      }
    });
    if (dt <= 0) return;
    this.cars.forEach((list, k) => {
      const { path, exits, next, at, gate } = this.tracks[k]!;
      const seen = list.length ? this.stretch(this.tracks[k]!, view) : null;
      list.sort((a, b) => b.s - a.s);
      const others = heavy.get(k) ?? [];
      for (let i = 0; i < list.length; i++) {
        const c = list[i]!;
        const size = this.atlas.sheets[c.sheet]?.length ?? 5;
        let pace = k < this.lines.length * 4 ? c.speed : Math.min(c.speed, 12);
        const lead = i ? list[i - 1]! : null;
        if (lead && lead.now === k) {
          const gap = lead.s - c.s - size - (lead.sheet === 'semi' ? 12 : 3);
          if (gap < 14) pace = Math.min(pace, Math.max(0, lead.speed * Math.min(1, gap / 7)));
        }
        for (const t of others) {
          const gap = t.s - c.s;
          if (gap > 0 && gap < 26) pace = Math.min(pace, t.speed * Math.max(0, (gap - 9) / 12));
          else if (gap <= 0 && gap > -24) pace = Math.max(pace, t.speed * 1.05); // tir za plecami
        }
        c.s += pace * dt;
        const exit = exits.find((e, n) => n > c.seen && c.s >= e.s && c.s < e.s + 12);
        if (exit) {
          c.seen = exits.indexOf(exit);
          if (Math.random() < 0.16 && !this.cars[exit.track]!.some((o) => o.s < 16)) {
            [c.now, c.s, c.seen] = [exit.track, c.s - exit.s, -1];
            this.cars[exit.track]!.push(c);
          }
        }
        if (gate && c.s >= path.length) leave(gate.cell, gate.d, c.sheet);
        if (c.now === k && c.s >= path.length && next >= 0) {
          [c.now, c.s, c.seen] = [next, at + c.s - path.length, this.tracks[next]!.exits.findIndex((e) => e.s > at) - 1];
          if (c.seen === -2) c.seen = this.tracks[next]!.exits.length;
          this.cars[next]!.push(c);
        }
      }
      this.cars[k] = list.filter((c) => c.now === k && c.s < path.length && (!seen || (c.s > seen[0] - 40 && c.s < seen[1] + 40)));
    });
  }

  /** Ciężarówki firm na prawych pasach. */
  private locate(trucks: Truck[], view: View): Map<number, { s: number; speed: number }[]> {
    const out = new Map<number, { s: number; speed: number }[]>();
    for (const t of trucks) {
      if (t.z === undefined) continue;
      const [X, Y] = [px(t.x / TILE, t.y / TILE), py(t.x / TILE, t.y / TILE)];
      if (X < view.x0 - 500 || X > view.x1 + 500 || Y < view.y0 - 500 || Y > view.y1 + 500) continue;
      this.lines.forEach((l, k) => {
        const [u, v] = l.axis ? [t.y / TILE, t.x / TILE] : [t.x / TILE, t.y / TILE];
        if (u < l.from || u > l.to || Math.abs(v - lateral(l, u)[0]) * TILE > 9 || Math.abs(heightAt(l, u) - t.z!) > 2) return;
        const way = (l.axis ? Math.sin(t.heading) : Math.cos(t.heading)) > 0 ? 0 : 1;
        const id = k * 4 + way * 2 + 1;
        const { length } = this.tracks[id]!.path;
        const last = l.to - (l.pins[l.pins.length - 1]!.kind === 'end' ? 9 : 0);
        const s = ((way ? last - u : u - l.from) / (last - l.from)) * length;
        out.set(id, [...(out.get(id) ?? []), { s, speed: t.speed }]);
      });
    }
    return out;
  }

  draw(list: List): void {
    const { sheets } = this.atlas;
    this.cars.forEach((cars, k) => {
      const { path } = this.tracks[k]!;
      for (const c of cars) {
        const sheet = sheets[c.sheet];
        if (!sheet) continue;
        const p = path.at(c.s);
        const firm = HEAVY.includes(c.sheet);
        const color = !firm ? null : c.sheet === 'bus' ? PLAIN : HAULIERS[Math.floor(c.speed * 997) % HAULIERS.length]!;
        this.scene.frame(sheet, list, p.x, p.y, p.heading, 1, undefined, 0, color, p.z);
        if (c.sheet !== 'semi' || !sheets.trailer) continue;
        const q = path.at(c.s - TRAILER);
        this.scene.frame(sheets.trailer, list, q.x, q.y, q.heading, 1, undefined, 0, color, q.z);
      }
    });
  }
}
