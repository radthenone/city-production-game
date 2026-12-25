// Wózek widłowy w hali magazynowej: jeździ alejką między regałami a paletami i przewozi towar.
import { occupied, STORE_DEPTH, type Room } from '../sim/room';

const AISLE = 2; // środek alejki, metry od tylnej ściany
const PACE = 1.7;
const SPIN = 2.4; // rad/s

export class Lift {
  x = 0;
  readonly y = AISLE;
  /** Kąt jazdy: 0 = +x, jak u ludzi. */
  turn = 0;
  loaded = false;
  private from = 0;
  private to = 0;
  private goal = 0;
  private wait = 1;
  private rack = true;

  /** Najdłuższy wolny odcinek alejki; gdy gracz ją zastawi, wózka nie ma. */
  load(room: Room): boolean {
    const grid = occupied(room);
    let [best, start] = [0, 0];
    for (let x = 0; x <= room.w; x++) {
      if (x < room.w && !grid[room.w + x] && !grid[2 * room.w + x]) continue;
      if (x - start > best) [best, this.from, this.to] = [x - start, start + 1.1, x - 1.1];
      start = x + 1;
    }
    if (best < 5 || room.d <= STORE_DEPTH) return false;
    this.x = Math.min(this.to, Math.max(this.from, this.x || (this.from + this.to) / 2));
    this.pick();
    return true;
  }

  private pick(): void {
    this.goal = this.from + Math.random() * (this.to - this.from);
  }

  /** `blocked` mówi, czy ktoś stoi na drodze. Bez produkcji wózek dalej przestawia palety, tylko wolniej. */
  update(dt: number, busy: boolean, blocked: (x: number, y: number) => boolean): void {
    if (!busy) dt *= 0.55;
    const far = this.goal - this.x;
    if (Math.abs(far) > 0.05) {
      // najpierw obrót wzdłuż alejki, potem jazda
      const want = far > 0 ? 0 : Math.PI;
      if (this.spin(want, dt)) return;
      if (blocked(this.x + Math.sign(far) * 1.5, this.y)) return;
      this.x += Math.sign(far) * Math.min(Math.abs(far), PACE * dt);
      this.wait = 1.6;
      return;
    }
    // przodem do regału bierze paletę, przodem do rzędu palet ją odstawia
    if (this.spin(this.rack ? -Math.PI / 2 : Math.PI / 2, dt)) return;
    this.wait -= dt;
    if (this.wait > 0.8) return;
    this.loaded = this.rack;
    if (this.wait > 0) return;
    this.rack = !this.rack;
    this.pick();
  }

  private spin(want: number, dt: number): boolean {
    const off = Math.atan2(Math.sin(want - this.turn), Math.cos(want - this.turn));
    if (Math.abs(off) < 0.02) return false;
    this.turn += Math.sign(off) * Math.min(Math.abs(off), SPIN * dt);
    return true;
  }
}
