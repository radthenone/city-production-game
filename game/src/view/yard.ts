// Farma z zewnątrz: zabudowania za podwórzem, a obok pole, na którym widać siew, wzrost i zbiory. Jednostką jest metr sali.
import { hash } from '../world/rng';

export interface Thing {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  draw: () => void;
}
interface Actor {
  sheet: string;
  x: number;
  y: number;
  dir: number;
  act: 'walk' | 'work';
  gone: number;
}
interface Machine {
  sprite: string;
  x: number; // tylny narożnik obrazka
  y: number;
  box: [number, number, number, number];
}
/** Obrazek w danym miejscu; brakujących nazw się nie rysuje. */
type Draw = (sprite: string, x: number, y: number) => void;

const HOUSES: [sprite: string, x: number, y: number, w: number, d: number][] = [['yard_silo_0', -2.4, -4.6, 3, 3], ['yard_barn_0', 0.6, -7.4, 6, 7], ['yard_house_0', 7.6, -6.2, 6, 5]];
export const ROWS = 8; // szerokość pola w metrach
export const TOP = -1; // tylna krawędź pola
const PLAN = { sow: 40, soil: 7, sprout: 15, ripe: 12, reap: 40, rest: 6 };
const ROUND = Object.values(PLAN).reduce((a, b) => a + b, 0);
const TALL = ['wheat', 'rye'];

export class Yard {
  private clock = PLAN.sow * 0.3;
  private busy = false;
  private length = 10;
  private crop = 'wheat';
  private young = false;

  /** Ile metrów na prawo od podwórza kończy się pole. */
  get reach(): number {
    return this.length + 2;
  }

  /** Czy pierwszy ciągnik wyjechał z podwórza w pole. */
  get away(): boolean {
    const { step } = this.now();
    return this.busy && !this.young && (step === 'sow' || (step === 'reap' && !TALL.includes(this.crop)));
  }

  load(tractors: number): void {
    this.length = Math.min(18, 8 + tractors * 2);
  }

  update(dt: number, busy: boolean, crop: string, young: boolean): void {
    if (crop !== this.crop) this.clock = PLAN.sow * 0.3;
    this.crop = crop;
    this.busy = busy;
    this.young = young;
    if (busy) this.clock = (this.clock + dt) % ROUND;
  }

  private now(): { step: keyof typeof PLAN; part: number } {
    let t = this.clock;
    for (const [step, days] of Object.entries(PLAN) as [keyof typeof PLAN, number][]) {
      if (t < days) return { step, part: t / days };
      t -= days;
    }
    return { step: 'rest', part: 1 };
  }

  /** Położenie maszyny jadącej wężykiem: środek, kierunek (jak obrót mebla) i do którego miejsca pasa zajechała. */
  private lane(part: number, wide: number, size: number): { x: number; y: number; turn: number; row: number; front: number } {
    const lanes = ROWS / wide;
    const run = this.length + size;
    const s = part * (lanes * (run + wide) - wide);
    const row = Math.min(lanes - 1, Math.floor(s / (run + wide)));
    const u = s - row * (run + wide);
    const back = row % 2 === 1;
    const at = Math.min(run, u) - size / 2;
    const slip = Math.max(0, u - run);
    return { x: back ? this.length - at : at, y: (row + 0.5) * wide + slip, turn: slip ? 0 : back ? 3 : 1, row, front: at + size / 2 };
  }

  private machine(w: number): { m: Machine; wide: number; row: number; front: number } | null {
    const { step, part } = this.now();
    if (this.young || (step !== 'sow' && step !== 'reap')) return null;
    const comb = step === 'reap' && TALL.includes(this.crop);
    const wide = comb ? 4 : 2;
    const [long, across] = comb ? [6, 4] : [3, 2];
    const p = this.lane(part, wide, long);
    const [bw, bd] = p.turn ? [long, across] : [across, long];
    const [x, y] = [w + 1 + p.x - bw / 2, TOP + p.y - bd / 2];
    // skoszone jest tylko to, co za przodem maszyny, więc zboże przed nią nigdy na nią nie nachodzi
    const cut = Math.floor((p.front + 0.4) / 2) * 2;
    const box: Machine['box'] = p.turn === 1 ? [x, y + 0.1, w + 1 + Math.max(p.front - long, cut) - 0.05, y + bd - 0.1] : p.turn === 3 ? [w + 1 + this.length - Math.max(cut, p.front - long) + 0.05, y + 0.1, x + bw, y + bd - 0.1] : [x, y, x + bw, y + bd];
    // model ciągnika stoi o ćwierć obrotu inaczej niż kombajn
    return { m: { sprite: comb ? `harvester_${p.turn}` : `tractor_${(p.turn + 3) % 4}`, x, y, box }, wide, row: p.row, front: cut };
  }

  /** Płaskie rzeczy pod wszystkim: zagony bez wysokich roślin. Wysokie trafiają do listy sortowanej razem z ludźmi. */
  field(w: number, draw: Draw, things: Thing[], person: (a: Actor) => void): void {
    const { step, part } = this.now();
    const job = this.machine(w);
    const grain = TALL.includes(this.crop);
    for (let j = 0; j < ROWS; j += 2) for (let i = 0; i < this.length; i += 2) {
      let kind: string;
      const late = hash(i, j, 7);
      const turn = (j / 2 + i / this.length) / (ROWS / 2); // rośnie w tej kolejności, w jakiej było siane
      if (this.young) kind = 'sprout';
      else if (job) {
        const row = Math.floor(j / job.wide);
        const u = row % 2 ? this.length - i - 2 : i;
        const done = row < job.row || (row === job.row && u + 2 <= job.front);
        kind = step === 'sow' ? (done ? 'soil' : 'stubble') : done ? (grain ? 'stubble' : 'soil') : this.crop;
      } else if (step === 'soil') kind = part > turn ? 'sprout' : 'soil';
      else if (step === 'sprout') kind = part > 0.5 + turn * 0.5 ? this.crop : 'sprout';
      else kind = step === 'ripe' ? this.crop : grain ? 'stubble' : 'soil';
      const [x, y] = [w + 1 + i, TOP + j];
      const name = `field_${kind}_${late < 0.5 ? 0 : 1}`;
      if (kind === this.crop) things.push({ x0: x, y0: y, x1: x + 2, y1: y + 2, draw: () => draw(name, x, y) });
      else draw(name, x, y);
    }
    if (job && this.busy) {
      const { m } = job;
      things.push({ x0: m.box[0], y0: m.box[1], x1: m.box[2], y1: m.box[3], draw: () => draw(m.sprite, m.x, m.y) });
    }
    if (!this.busy) return;
    // ludzie w polu: pielą młode rośliny, a warzywa i ziemniaki zbierają za przyczepą
    const care = this.young || step === 'soil' || (step === 'sprout' && part < 0.6);
    if (care) for (let k = 0; k < 2; k++) this.hand(k, w, TOP + 1 + k * 4, person);
    else if (job && step === 'reap' && !grain) for (let k = 0; k < 2; k++) {
      const p = this.lane(part, 2, 3);
      const back = p.front - 4.2 - k * 1.5;
      if (back < 0.3) continue;
      const left = p.row % 2 === 1;
      person({ sheet: k ? 'worker2' : 'farmer1', x: w + 1 + (left ? this.length - back : back), y: TOP + p.row * 2 + 0.6 + k * 0.8, dir: left ? 4 : 0, act: Math.floor(this.clock * 0.6 + k * 0.5) % 2 ? 'work' : 'walk', gone: this.clock });
    }
  }

  /** Idzie wzdłuż rzędu, zatrzymuje się i pracuje. */
  private hand(k: number, w: number, y: number, person: (a: Actor) => void): void {
    const t = this.clock * 0.2 + k * 0.6;
    const n = Math.floor(t);
    const span = Math.floor((this.length - 2) / 2);
    const at = (q: number) => 1 + 2 * Math.abs(((q + k * 2) % (2 * span)) - span);
    const go = Math.min(1, (t - n) * 3);
    const [a, b] = [at(n), at(n + 1)];
    person({ sheet: k ? 'worker2' : 'farmer1', x: w + 1 + a + (b - a) * go, y, dir: b > a ? 0 : 4, act: go < 1 ? 'walk' : 'work', gone: go < 1 ? go * 2 : this.clock });
  }

  /** Zabudowania za podwórzem, płot z bramą i drobiazgi. */
  buildings(w: number, d: number, gate: number, draw: Draw, things: Thing[]): void {
    const put = (sprite: string, x: number, y: number, bw: number, bd: number) => things.push({ x0: x, y0: y, x1: x + bw, y1: y + bd, draw: () => draw(sprite, x, y) });
    for (const [s, x, y, bw, bd] of HOUSES) put(s, x, y, bw, bd);
    for (let y = -1; y < d; y++) if (y !== gate) things.push({ x0: -0.1, y0: y, x1: 0, y1: y + 1, draw: () => draw('yard_fence_1', 0, y) });
    put('yard_scarecrow_0', w + 1 + this.length * 0.7, TOP - 1.3, 1, 1);
    for (const [x, y, t] of [[w + 2.2, -2.6, 0], [w + 3.3, -2.8, 0], [w + 2.7, -3.6, 1], [w + 5.4, -2.7, 1]] as const) put(`yard_bale_${t}`, x, y, 1, 1);
  }
}
