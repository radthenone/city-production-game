// Farma z zewnątrz: zabudowania i trzy kwadratowe pola albo pastwiska, każde z własnym rytmem. Jednostką jest metr.
import { hash } from '../world/rng';
import { Pasture } from './pasture';

export interface Thing {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  draw: () => void;
}
export interface Actor {
  sheet: string;
  x: number;
  y: number;
  dir: number;
  act: 'walk' | 'work' | 'stand';
  gone: number;
  /** Pół długości; ludzie nie podają. */
  size?: number;
}
interface Machine {
  sprite: string;
  x: number; // tylny narożnik obrazka
  y: number;
  box: [number, number, number, number];
}
/** Obrazek w danym miejscu; brakujących nazw się nie rysuje. */
export type Draw = (sprite: string, x: number, y: number) => void;
/** Co gra wie o polu; null = pole jeszcze niedostępne. */
export interface Plot {
  crop: string;
  busy: boolean;
  young: boolean;
}

/** Kwadrat ziemi należący do farmy: pole albo pastwisko. */
export interface Ground {
  readonly k: number;
  readonly plot: Plot | null;
  /** Czy ciągnik z podwórza pracuje teraz tutaj. */
  readonly tractor: boolean;
  at(w: number): [number, number];
  update(dt: number, plot: Plot | null): void;
  draw(w: number, draw: Draw, things: Thing[], actor: (a: Actor) => void): void;
}

const HOUSES: [sprite: string, x: number, y: number, w: number, d: number][] = [['yard_silo_0', -2.4, -4.6, 3, 3], ['yard_barn_0', 0.6, -7.4, 6, 7], ['yard_house_0', 7.6, -6.2, 6, 5]];
/** Za oborą: silosy i dom, a sama obora jest otwarta, żeby było widać krowy. */
const BARN: typeof HOUSES = [['yard_silo_0', -4.4, -4.2, 3, 3], ['yard_silo_0', -0.8, -5, 3, 3], ['yard_house_0', 6.4, -8.2, 6, 5]];
export const SIDE = 12; // bok pola w metrach
const TOP = -1;
/** Tylny narożnik: pierwszy kwadrat na prawo od podwórza, drugi przed nim, trzeci przed podwórzem. */
export const place = (k: number, w: number): [number, number] => (k === 0 ? [w + 1, TOP] : k === 1 ? [w + 1, TOP + SIDE + 1] : [w - SIDE, TOP + SIDE + 1]);
const PLAN = { sow: 40, soil: 7, sprout: 15, ripe: 14, reap: 44, rest: 6 };
const ROUND = Object.values(PLAN).reduce((a, b) => a + b, 0);
const TALL = ['wheat', 'rye'];
const ROWS = ['veg', 'potato', 'soil', 'sprout'];

class Field implements Ground {
  private clock: number;
  plot: Plot | null = null;

  constructor(readonly k: number) {
    // każde pole jest na innym etapie, więc zawsze coś się dzieje
    this.clock = [PLAN.sow * 0.45, PLAN.sow + PLAN.soil + PLAN.sprout + PLAN.ripe + 14, PLAN.sow + PLAN.soil + PLAN.sprout + 2][k]!;
  }

  at(w: number): [number, number] {
    return place(this.k, w);
  }

  update(dt: number, plot: Plot | null): void {
    if (plot && this.plot && plot.crop !== this.plot.crop) this.clock = PLAN.sow * 0.3;
    this.plot = plot;
    if (plot?.busy) this.clock = (this.clock + dt) % ROUND;
  }

  private now(): { step: keyof typeof PLAN; part: number } {
    let t = this.clock;
    for (const [step, days] of Object.entries(PLAN) as [keyof typeof PLAN, number][]) {
      if (t < days) return { step, part: t / days };
      t -= days;
    }
    return { step: 'rest', part: 1 };
  }

  /** Czy ciągnik z podwórza pracuje teraz na tym polu. */
  get tractor(): boolean {
    const { plot } = this;
    const { step } = this.now();
    return !!plot?.busy && !plot.young && (step === 'sow' || (step === 'reap' && !TALL.includes(plot.crop)));
  }

  /** Położenie maszyny jadącej wężykiem: środek, kierunek (jak obrót mebla) i do którego miejsca pasa zajechała. */
  private lane(part: number, wide: number, size: number): { x: number; y: number; turn: number; row: number; front: number } {
    const lanes = SIDE / wide;
    const run = SIDE + size;
    const s = part * (lanes * (run + wide) - wide);
    const row = Math.min(lanes - 1, Math.floor(s / (run + wide)));
    const u = s - row * (run + wide);
    const back = row % 2 === 1;
    const at = Math.min(run, u) - size / 2;
    const slip = Math.max(0, u - run);
    return { x: back ? SIDE - at : at, y: (row + 0.5) * wide + slip, turn: slip ? 0 : back ? 3 : 1, row, front: at + size / 2 };
  }

  private machine(ox: number, oy: number, crop: string): { m: Machine; wide: number; row: number; front: number } | null {
    const { step, part } = this.now();
    if (this.plot!.young || (step !== 'sow' && step !== 'reap')) return null;
    const comb = step === 'reap' && TALL.includes(crop);
    const wide = comb ? 4 : 2;
    const [long, across] = comb ? [6, 4] : [3, 2];
    const p = this.lane(part, wide, long);
    const [bw, bd] = p.turn ? [long, across] : [across, long];
    const [x, y] = [ox + p.x - bw / 2, oy + p.y - bd / 2];
    // skoszone jest tylko to, co za przodem maszyny, więc zboże przed nią nigdy na nią nie nachodzi
    const cut = Math.floor((p.front + 0.4) / 2) * 2;
    const box: Machine['box'] = p.turn === 1 ? [x, y + 0.1, ox + Math.max(p.front - long, cut) - 0.05, y + bd - 0.1] : p.turn === 3 ? [ox + SIDE - Math.max(cut, p.front - long) + 0.05, y + 0.1, x + bw, y + bd - 0.1] : [x, y, x + bw, y + bd];
    // model ciągnika stoi o ćwierć obrotu inaczej niż kombajn
    return { m: { sprite: comb ? `harvester_${p.turn}` : `tractor_${(p.turn + 3) % 4}`, x, y, box }, wide, row: p.row, front: cut };
  }

  /** Płaskie zagony idą od razu na ziemię, a wysokie rośliny do listy sortowanej razem z ludźmi. */
  draw(w: number, draw: Draw, things: Thing[], person: (a: Actor) => void): void {
    const [ox, oy] = this.at(w);
    const { plot } = this;
    if (!plot) {
      // odłogiem, za płotem
      for (let i = 0; i < SIDE; i++) {
        things.push({ x0: ox + i, y0: oy - 0.1, x1: ox + i + 1, y1: oy, draw: () => draw('yard_fence_0', ox + i, oy) });
        things.push({ x0: ox - 0.1, y0: oy + i, x1: ox, y1: oy + i + 1, draw: () => draw('yard_fence_1', ox, oy + i) });
      }
      return;
    }
    const { crop } = plot;
    const { step, part } = this.now();
    const job = this.machine(ox, oy, crop);
    const grain = TALL.includes(crop);
    for (let j = 0; j < SIDE; j += 2) for (let i = 0; i < SIDE; i += 2) {
      let kind: string;
      const turn = (j / 2 + i / SIDE) / (SIDE / 2); // rośnie w tej kolejności, w jakiej było siane
      if (plot.young) kind = 'sprout';
      else if (job) {
        const row = Math.floor(j / job.wide);
        const u = row % 2 ? SIDE - i - 2 : i;
        const done = row < job.row || (row === job.row && u + 2 <= job.front);
        kind = step === 'sow' ? (done ? 'soil' : 'stubble') : done ? (grain ? 'stubble' : 'soil') : crop;
      } else if (step === 'soil') kind = part > turn ? 'sprout' : 'soil';
      else if (step === 'sprout') kind = part > 0.5 + turn * 0.5 ? crop : 'sprout';
      else kind = step === 'ripe' ? crop : grain ? 'stubble' : 'soil';
      const [x, y] = [ox + i, oy + j];
      // rzędy warzyw i redliny biegną wzdłuż jazdy, a zboże może rosnąć byle jak
      const name = `field_${kind}_${ROWS.includes(kind) || hash(i, j, 7 + this.k) < 0.5 ? 0 : 1}`;
      if (kind === crop) things.push({ x0: x, y0: y, x1: x + 2, y1: y + 2, draw: () => draw(name, x, y) });
      else draw(name, x, y);
    }
    if (!plot.busy) return;
    if (job) {
      const { m } = job;
      things.push({ x0: m.box[0], y0: m.box[1], x1: m.box[2], y1: m.box[3], draw: () => draw(m.sprite, m.x, m.y) });
    }
    // ludzie w polu: pielą młode rośliny, a warzywa i ziemniaki zbierają za ciągnikiem
    const care = plot.young || step === 'soil' || (step === 'sprout' && part < 0.6);
    if (care) for (let n = 0; n < 2; n++) this.hand(n, ox, oy + 1 + n * 6 + this.k * 2, person);
    else if (job && step === 'reap' && !grain) for (let n = 0; n < 2; n++) {
      const p = this.lane(part, 2, 3);
      const back = p.front - 4.2 - n * 1.5;
      if (back < 0.3) continue;
      const left = p.row % 2 === 1;
      person({ sheet: `farmer${n + 1}`, x: ox + (left ? SIDE - back : back), y: oy + p.row * 2 + 0.6 + n * 0.8, dir: left ? 4 : 0, act: Math.floor(this.clock * 0.6 + n * 0.5) % 2 ? 'work' : 'walk', gone: this.clock });
    }
  }

  /** Idzie wzdłuż rzędu, zatrzymuje się i pracuje. */
  private hand(n: number, ox: number, y: number, person: (a: Actor) => void): void {
    const t = this.clock * 0.2 + n * 0.6;
    const q = Math.floor(t);
    const span = Math.floor((SIDE - 2) / 2);
    const at = (i: number) => 1 + 2 * Math.abs(((i + n * 2 + this.k) % (2 * span)) - span);
    const go = Math.min(1, (t - q) * 3);
    const [a, b] = [at(q), at(q + 1)];
    person({ sheet: `farmer${n + 1}`, x: ox + a + (b - a) * go, y, dir: b > a ? 0 : 4, act: go < 1 ? 'walk' : 'work', gone: go < 1 ? go * 2 : this.clock });
  }
}

interface Hen {
  x: number;
  y: number;
  tx: number;
  ty: number;
  turn: number;
  wait: number;
}

export class Yard {
  readonly fields: Ground[];
  private readonly hens: Hen[] = Array.from({ length: 5 }, (_, i) => ({ x: 2 + i, y: 8.4 + (i % 2), tx: 2 + i, ty: 8.4 + (i % 2), turn: i % 4, wait: i }));
  private clock = 0;

  /** `barn`: farma ze zwierzętami, na której zamiast podwórza jest obora ze ścianami. */
  constructor(readonly barn: boolean) {
    this.fields = [0, 1, 2].map((k) => (barn ? new Pasture(k) : new Field(k)));
  }

  /** Ile metrów na prawo od podwórza i przed nim sięgają pola. */
  static readonly reach = SIDE + 2;
  static readonly deep = TOP + 2 * SIDE + 2;

  /** Ile ciągników wyjechało z podwórza w pole. */
  get away(): number {
    return this.fields.filter((f) => f.tractor).length;
  }

  update(dt: number, w: number, d: number, plots: (Plot | null)[]): void {
    this.clock += dt;
    this.fields.forEach((f, k) => f.update(dt, plots[k] ?? null));
    for (const h of this.hens) {
      const [ex, ey] = [h.tx - h.x, h.ty - h.y];
      const far = Math.hypot(ex, ey);
      if (far > 0.05) {
        const step = Math.min(far, dt * 0.7);
        h.x += (ex / far) * step;
        h.y += (ey / far) * step;
        h.turn = Math.abs(ex) > Math.abs(ey) ? (ex > 0 ? 1 : 3) : ey > 0 ? 0 : 2;
      } else if ((h.wait -= dt) < 0) {
        // drepcze po trawie między podwórzem a polem
        [h.tx, h.ty] = [Math.min(w - 1, Math.max(0.5, h.x + (Math.random() - 0.5) * 3)), d + 0.5 + Math.random() * 2.6];
        h.wait = 2 + Math.random() * 5;
      }
    }
  }

  /** Zabudowania za podwórzem, płot z bramą, sad i drobiazgi. */
  buildings(w: number, d: number, gate: number, draw: Draw, things: Thing[]): void {
    const put = (sprite: string, x: number, y: number, bw: number, bd: number) => things.push({ x0: x, y0: y, x1: x + bw, y1: y + bd, draw: () => draw(sprite, x, y) });
    for (const [s, x, y, bw, bd] of this.barn ? BARN : HOUSES) put(s, x, y, bw, bd);
    const [fx, fy] = this.fields[0]!.at(w);
    for (const [x, y] of [[-4.6, 0.4], [-4.9, 3.6], [-4.4, 6.8], [fx + 9.6, fy - 4.4], [fx + 12.8, fy - 3.2], [fx + 6.8, fy - 5.2], [-4.7, 13.5], [-4.3, 17.2]] as const) put('yard_tree_0', x, y, 2, 2);
    for (const [x, y, t] of [[fx + 2.2, fy - 1.7, 0], [fx + 3.3, fy - 1.9, 0], [fx + 2.7, fy - 2.7, 1], [fx + 5.4, fy - 1.8, 1]] as const) put(`yard_bale_${t}`, x, y, 1, 1);
    put('yard_barrow_1', w - 1.2, d + 0.6, 1, 1);
    put(`yard_dog_0${this.frame(1.6, 0)}`, 6.6, d + 0.6, 1, 1);
    this.hens.forEach((h, i) => things.push({ x0: h.x - 0.15, y0: h.y - 0.15, x1: h.x + 0.15, y1: h.y + 0.15, draw: () => draw(`yard_hen_${h.turn}${h.wait > 0 && Math.abs(h.tx - h.x) + Math.abs(h.ty - h.y) < 0.1 ? this.frame(3, i) : ''}`, h.x - 0.5, h.y - 0.5) }));
    for (let y = -1; y < Yard.deep; y += 2) put('yard_hedge_1', fx + SIDE + 1, y, 1, 2);
    if (this.barn) return;
    for (let y = -1; y < d; y++) if (y !== gate) things.push({ x0: -0.1, y0: y, x1: 0, y1: y + 1, draw: () => draw('yard_fence_1', 0, y) });
    put('yard_scarecrow_0', fx + SIDE * 0.7, fy - 1.3, 1, 1);
    put('yard_crates_0', 4.6, -0.95 + 0.02, 2, 0.9);
    put('yard_flowers_0', 8, -1.05, 2, 0.9);
    put('yard_flowers_0', 11.2, -1.05, 2, 0.9);
  }

  private frame(speed: number, shift: number): string {
    const f = Math.floor(this.clock * speed + shift * 1.7) % 4;
    return f ? `.${f}` : '';
  }
}
