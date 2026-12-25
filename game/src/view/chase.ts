// Pojazdy, które wyjechały z placu później niż w symulacji i doganiają swoje prawdziwe miejsce na trasie.
import type { Sim, Vehicle } from '../sim/sim';
import { TILE, type Path, type Pose } from '../world/route';

export const NEAR = 7; // tyle metrów przed końcem trasy pojazd zaczyna skręcać w bramę

interface Late {
  path: Path;
  s: number;
  /** Przesunięcie względem trasy; szybko maleje. */
  dx: number;
  dy: number;
  end: string; // dokąd prowadzi ta trasa
}

export class Chase {
  private readonly late = new Map<number, Late>();

  has = (id: number): boolean => this.late.has(id);

  pose(id: number, back = 0): Pose | null {
    const l = this.late.get(id);
    if (!l) return null;
    const p = l.path.at(l.s - back);
    return { x: p.x + l.dx, y: p.y + l.dy, heading: p.heading };
  }

  /** Pojazd rusza trasą od miejsca `s`; `from` to punkt, w którym go teraz widać. */
  add(sim: Sim, v: Vehicle, from: { x: number; y: number }, s = 0): void {
    const path = sim.path(v);
    const q = path.at(s);
    this.late.set(v.id, { path, s, dx: from.x - q.x, dy: from.y - q.y, end: v.leg[1] });
  }

  /** Dalej jedzie starą trasą do punktu `end`. */
  follow(id: number, path: Path, s: number, end: string): void {
    this.late.set(id, { path, s, dx: 0, dy: 0, end });
  }

  /** `lots.visit` próbuje wpuścić na plac pojazd, który w symulacji zdążył już stamtąd odjechać. */
  update(dt: number, rush: number, sim: Sim, alive: Map<number, Vehicle>, lots: { open(place: string): boolean; host(place: string): string; visit(sim: Sim, v: Vehicle, place: string, at: Pose): boolean }): void {
    for (const [id, l] of this.late) {
      const v = alive.get(id);
      if (!v) {
        this.late.delete(id);
        continue;
      }
      const same = sim.path(v) === l.path;
      // przed bramą placu czeka się kawałek wcześniej, żeby było skąd skręcić
      const end = l.path.length - (lots.open(lots.host(l.end)) ? NEAR : 0);
      const goal = same ? Math.min(v.s, end) : end;
      l.s = Math.min(goal, l.s + 17 * (1 + 1.3 * rush) * dt);
      // przesunięcie znika płynnie, ale nigdy szybciej, niż jeździ pojazd
      const off = Math.hypot(l.dx, l.dy);
      const k = off > 0 ? 1 - Math.min(off * (1 - Math.exp(-dt * 1.2)), 20 * (1 + 1.3 * rush) * dt) / off : 0;
      l.dx *= k;
      l.dy *= k;
      if (!same && l.s >= goal && lots.open(lots.host(l.end))) {
        const part = v.s / sim.path(v).length;
        if (part < 0.6 && lots.visit(sim, v, lots.host(l.end), this.pose(id)!)) {
          this.late.delete(id);
          continue;
        }
        if (part < 0.3) continue; // plac zajęty, jeszcze poczeka
      }
      if (l.s < goal) continue;
      if (same) {
        if (Math.hypot(l.dx, l.dy) < 0.3) this.late.delete(id);
        continue;
      }
      const at = this.pose(id)!;
      this.late.delete(id);
      const near = sim.path(v).at(0);
      if (Math.hypot(near.x - at.x, near.y - at.y) < 2 * TILE) this.add(sim, v, at);
    }
  }
}
