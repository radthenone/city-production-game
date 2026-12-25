// Pasaż centrum handlowego: lokale wzdłuż dwóch ścian, a przed nimi plac z fontanną, kawiarnią i spacerującymi ludźmi.
import { BACK, occupied, footprint, isShelf, isStore, type Item, type Room, type Turn } from '../sim/room';
import type { Sim } from '../sim/sim';
import type { Place } from '../world/gen';
import { skin, wallArt, type Box, type InsideArt } from './art';
import { Crowd, eighth, FACE, frameOf, GUESTS, near, pickOne, rnd, type Person } from './crowd';
import { sorted } from './depth';
import { CX, CY, sx, sy, UP, WALL } from './inside';
import type { Thing } from './yard';

const W = 44;
const D = 35;
const DEEP = 8; // głębokość lokali
/** Wejście z ulicy na prawym brzegu placu. */
const DOOR = [W - 0.4, 22] as const;

/** Miejsce lokalu: pod tylną ścianą albo, obrócone o ćwierć, pod lewą. */
interface Slot {
  id: string;
  side: 0 | 1;
  at: number;
  wide: number;
}
/** Numery lokali idą od lewej ściany do prawego końca tylnej; duży lokal stoi pośrodku. */
const ORDER: Pick<Slot, 'side' | 'at' | 'wide'>[] = [
  { side: 0, at: DEEP, wide: 18 }, { side: 0, at: 26, wide: 9 }, { side: 0, at: 35, wide: 9 },
  { side: 1, at: 8, wide: 9 }, { side: 1, at: 17, wide: 9 }, { side: 1, at: 26, wide: 9 },
];
const PROPS: [sprite: string, x: number, y: number, w: number, d: number][] = [
  ['mall_fountain_0', 22, 18, 5, 5], ['mall_cafe_0', 32, 26, 4, 3], ['mall_info_0', 38, 15, 2, 2],
  ['mall_tree_0', 14, 13, 3, 3], ['mall_tree_0', 32, 13, 3, 3], ['mall_tree_0', 14, 25, 3, 3], ['mall_tree_0', 25, 29, 3, 3],
  ['mall_bench_0', 20, 13, 4, 1], ['mall_bench_0', 26, 13, 4, 1], ['mall_bench_1', 14, 18, 1, 4], ['mall_bench_0', 19, 30, 4, 1],
  ['mall_table_0', 29, 25, 2, 2], ['mall_table_0', 29, 28, 2, 2], ['mall_table_0', 32, 30, 2, 2], ['mall_table_0', 35, 30, 2, 2], ['mall_table_0', 37, 27, 2, 2],
  ['plant_0', 10, 33, 1, 1], ['plant_0', 42, 12, 1, 1], ['plant_0', 42, 33, 1, 1], ['vending_0', 43, 9, 1, 1],
];

/** Przedmiot z wnętrza lokalu przeniesiony na plan pasażu. */
function moved(s: Slot, i: Item): Item {
  if (!s.side) return { ...i, x: s.at + i.x };
  return { kind: i.kind, x: i.y, y: s.at + s.wide - i.x - footprint(i)[0], turn: ((i.turn + 1) % 4) as Turn };
}

/** Spacerowicze: krążą między witrynami, wchodzą do otwartych sklepów i wychodzą na ulicę. */
class Strollers extends Crowd {
  /** Miejsca, przy których warto się zatrzymać: przed wolnym lokalem, przy półce, przy ławce. */
  stops: { x: number; y: number; dir: number; work: boolean }[] = [];
  private readonly left = new Map<Person, number>();
  want = 34;

  plan(solid: Uint8Array): void {
    this.room = { w: W, d: D, floor: 'stone', wall: 'plaster', items: [] };
    this.grid = solid;
    this.seen = Uint16Array.from(solid, (q) => (q ? 0 : 1));
    this.stops = this.stops.filter((q) => this.free(Math.floor(q.x), Math.floor(q.y)));
    for (const p of [...this.people]) {
      p.path = [];
      if (!this.free(Math.floor(p.x), Math.floor(p.y))) this.people.splice(this.people.indexOf(p), 1);
    }
  }

  private add(x: number, y: number): void {
    const p: Person = { sheet: `guest${1 + Math.floor(Math.random() * GUESTS)}`, guest: true, post: -1, slot: 0, x, y, turn: Math.PI, path: [], pace: rnd(0.85, 1.25), now: 0, gone: Math.random() * 4, best: 1e9, slow: 0, wait: rnd(0, 3), act: 'stand', plan: [], leaving: false, carry: false, cart: null, till: -1, place: 0, paid: false };
    this.left.set(p, 2 + Math.floor(Math.random() * 5));
    this.people.push(p);
  }

  /** Od razu pełny pasaż, zamiast czekać, aż ludzie nadejdą. */
  fillUp(): void {
    for (const s of [...this.stops].sort(() => Math.random() - 0.5).slice(0, this.want)) this.add(s.x, s.y);
  }

  override update(dt: number): void {
    if (!dt) return;
    this.spawn -= dt;
    if (this.people.length < this.want && this.spawn <= 0) {
      this.spawn = rnd(0.6, 2);
      this.add(DOOR[0], DOOR[1] + rnd(-1.4, 1.4));
    }
    for (const p of [...this.people]) {
      if (p.path.length) {
        this.walk(p, dt);
        continue;
      }
      p.now = 0;
      const s = p.plan[0];
      if (s) p.turn += near((s.dir * Math.PI) / 4, p.turn) * Math.min(1, dt * 5);
      p.act = s?.act === 'work' ? 'work' : 'stand';
      p.gone += dt;
      if ((p.wait -= dt) > 0) continue;
      const more = this.left.get(p) ?? 0;
      this.left.set(p, more - 1);
      if (more < 0) {
        this.left.delete(p);
        this.people.splice(this.people.indexOf(p), 1);
        continue;
      }
      // z ostatniego miejsca idzie się do wyjścia
      const free = this.stops.filter((q) => !this.people.some((o) => o !== p && Math.hypot((o.plan[0]?.x ?? o.x) - q.x, (o.plan[0]?.y ?? o.y) - q.y) < 0.7));
      const t = more ? pickOne(free) : { x: DOOR[0], y: DOOR[1] + rnd(-1.4, 1.4), dir: 0, work: false };
      if (!t) continue;
      p.plan = [{ x: t.x, y: t.y, dir: t.dir, time: 0, act: t.work && Math.random() < 0.6 ? 'work' : 'stand' }];
      p.path = this.pathTo(t.x, t.y, p);
      p.wait = more ? rnd(1.5, 6) : 0;
    }
  }
}

export class Passage {
  zoom = 1;
  private x = 0;
  private y = 0;
  private goal: { x: number; y: number; zoom: number } | null = null;
  private floor: HTMLCanvasElement | null = null;
  private key = '';
  private readonly slots: Slot[];
  private things: Thing[] = [];
  private readonly crowd: Strollers;
  /** Ekspedienci stoją za kasami. */
  private clerks: { x: number; y: number; dir: number; n: number }[] = [];
  private g!: CanvasRenderingContext2D;
  /** Wysokość dołu ekranu zajęta przez panel. */
  inset = { x: 0, y: 0 };

  constructor(private readonly canvas: HTMLCanvasElement, private readonly art: InsideArt, private readonly sim: Sim, units: Place[]) {
    this.slots = units.map((p, k) => ({ id: p.id, ...ORDER[k]! }));
    this.crowd = new Strollers(sim, units[0]!.id);
    this.load();
    this.crowd.fillUp();
    this.fit();
    for (let i = 0; i < 120; i++) this.crowd.update(0.1);
  }

  private room(s: Slot): Room | null {
    return this.sim.site(s.id).owner >= 0 ? this.sim.room(s.id) : null;
  }

  /** Buduje plan od nowa, gdy zmieni się właściciel, branża albo ustawienie sklepu. */
  private load(): void {
    const { sim } = this;
    const solid = new Uint8Array(W * D);
    const block = (x: number, y: number, w: number, d: number) => {
      for (let j = Math.floor(y); j < y + d; j++) for (let i = Math.floor(x); i < x + w; i++) if (i >= 0 && j >= 0 && i < W && j < D) solid[j * W + i] = 1;
    };
    this.things = [];
    this.clerks = [];
    this.crowd.stops = [];
    block(0, 0, DEEP, DEEP);
    for (const [name, x, y, w, d] of PROPS) {
      block(x, y, w, d);
      this.put(name, x, y, w, d);
      if (name.startsWith('mall')) for (let k = 0; k < 2; k++) {
        this.crowd.stops.push({ x: x + rnd(0.3, w - 0.3), y: y + d + 0.4, dir: 6, work: false }, { x: x + w + 0.4, y: y + rnd(0.3, d - 0.3), dir: 4, work: false });
      }
    }
    for (const s of this.slots) {
      const room = this.room(s);
      const end = s.at + s.wide;
      // ścianki między lokalami są niskie, żeby było widać środek
      if (s.at > DEEP) this.screen(s.side, s.at);
      if (s.side && end === D) this.screen(1, D - 0.12);
      if (!room) {
        // wolny lokal stoi pusty, ludzie zaglądają najwyżej z pasażu
        for (let k = 1; k < s.wide; k += 3) this.crowd.stops.push(s.side ? { x: DEEP + 0.8, y: s.at + k, dir: 4, work: false } : { x: s.at + k, y: DEEP + 0.8, dir: 6, work: false });
        if (s.side) block(0, s.at, DEEP, s.wide);
        else block(s.at, 0, s.wide, DEEP);
        continue;
      }
      // z pasażu widać salę, a zaplecze jest za ścianą
      const items = room.items.filter((i) => !isStore(i.kind)).map((i) => ({ ...i, y: i.y - (room.gap === undefined ? 0 : BACK) })).filter((i) => i.x + footprint(i)[0] <= s.wide && i.y + footprint(i)[1] <= DEEP).map((i) => moved(s, i));
      const inner = occupied({ w: W, d: D, floor: 'stone', wall: 'plaster', items });
      for (let q = 0; q < inner.length; q++) if (inner[q]) solid[q] = 1;
      const type = sim.type(s.id);
      for (const i of items) {
        const [w, d] = footprint(i);
        const full = !isShelf(i.kind) ? '' : (sim.site(s.id).stock[i.kind] ?? 0) / Math.max(1, sim.capacity(s.id, i.kind));
        this.put(`${skin(i.kind, type)}_${i.turn}${full === '' || full > 0.45 ? '' : full > 0.01 ? '.half' : '.empty'}`, i.x, i.y, w, d);
        const [fx, fy] = ([[0, 1], [1, 0], [0, -1], [-1, 0]] as const)[i.turn];
        const [mx, my] = [i.x + w / 2 + fx * (w / 2 + 0.45), i.y + d / 2 + fy * (d / 2 + 0.45)];
        if (isShelf(i.kind)) this.crowd.stops.push({ x: mx, y: my, dir: FACE[i.turn], work: true });
        if (i.kind === 'checkout' && sim.staff(s.id)) this.clerks.push({ x: i.x + w / 2 - fx * (w / 2 + 0.42), y: i.y + d / 2 - fy * (d / 2 + 0.42), dir: (FACE[i.turn] + 4) % 8, n: this.clerks.length });
      }
    }
    this.crowd.plan(solid);
    this.floor = null;
    this.key = this.state();
  }

  private state(): string {
    return this.slots.map((s) => {
      const st = this.sim.site(s.id);
      return [st.owner, st.trade, st.level, st.room?.items.length ?? 0, ...Object.values(st.stock).map((q) => (q > 0.1 ? 1 : 0))].join();
    }).join('|');
  }

  private put(name: string, x: number, y: number, w: number, d: number): void {
    const { sprites } = this.art.meta;
    const b: Box | undefined = sprites[name] ?? sprites[name.replace(/\..*/, '')];
    if (b) this.things.push({ x0: x, y0: y, x1: x + w, y1: y + d, draw: () => this.art.draw(this.g, b, sx(x, y), sy(x, y)) });
  }

  /** Niska ścianka działowa ze szkłem. */
  private screen(side: 0 | 1, at: number): void {
    const t = 0.12;
    const [x0, y0, x1, y1] = side ? [0, at, DEEP - 0.6, at + t] : [at, 0, at + t, DEEP - 0.6];
    const h = 1.15 * UP;
    this.things.push({ x0, y0, x1, y1, draw: () => {
      const { g } = this;
      const face = (ax: number, ay: number, bx: number, by: number, low: number, high: number, color: string) => {
        g.beginPath();
        g.moveTo(sx(ax, ay), sy(ax, ay) - low);
        g.lineTo(sx(bx, by), sy(bx, by) - low);
        g.lineTo(sx(bx, by), sy(bx, by) - high);
        g.lineTo(sx(ax, ay), sy(ax, ay) - high);
        g.fillStyle = color;
        g.fill();
      };
      const [m, n, p, q] = side ? [x0, y1, x1, y1] : [x1, y0, x1, y1];
      face(m, n, p, q, 0, h * 0.42, side ? '#d9d5cb' : '#c3beb3');
      face(m, n, p, q, h * 0.42, h, '#cfe3e98c');
      face(m, n, p, q, h - 5, h, '#5b6468');
      if (side) face(x1, y0, x1, y1, 0, h, '#aaa59a');
      else face(x0, y1, x1, y1, 0, h, '#e6e2d8');
    } });
  }

  // --- kadr ------------------------------------------------------------------------------------
  fit(): void {
    const { clientWidth: cw, clientHeight: ch } = this.canvas;
    const [vw, vh] = [cw - this.inset.x * 2, ch - this.inset.y * 2];
    const whole = Math.min(vw / ((W + D) * CX + 60), vh / ((W + D) * CY + WALL + 100));
    this.goal = { x: ((W - D) * CX) / 2, y: ((W + D) * CY - WALL) / 2 - 20, zoom: Math.max(cw < 700 ? 0.2 : 0.24, whole) };
    if (cw < 700) [this.goal.x, this.goal.y] = [sx(19, 13), sy(19, 13)];
  }

  /** Najazd na jeden lokal. */
  focus(id: string): void {
    const s = this.slots.find((q) => q.id === id);
    if (!s) return;
    const [x, y] = s.side ? [DEEP / 2, s.at + s.wide / 2] : [s.at + s.wide / 2, DEEP / 2];
    const { clientWidth: cw } = this.canvas;
    this.goal = { x: sx(x, y), y: sy(x, y) - WALL * 0.4, zoom: Math.min(cw < 700 ? 0.42 : 0.72, (cw - this.inset.x * 2) / ((s.wide + DEEP + 2) * CX)) };
  }

  pan(dx: number, dy: number): void {
    this.goal = null;
    this.x = Math.min(W * CX, Math.max(-D * CX, this.x - dx / this.zoom));
    this.y = Math.min((W + D) * CY, Math.max(-WALL, this.y - dy / this.zoom));
  }

  scale(k: number, px: number, py: number): void {
    this.goal = null;
    const [cx, cy] = [this.canvas.clientWidth / 2 - this.inset.x, this.canvas.clientHeight / 2 - this.inset.y];
    const z = Math.min(1.8, Math.max(0.15, this.zoom * k));
    this.x += (px - cx) * (1 / this.zoom - 1 / z);
    this.y += (py - cy) * (1 / this.zoom - 1 / z);
    this.zoom = z;
  }

  /** Lokal pod palcem: jego podłoga albo ściana za nim. */
  pick(px: number, py: number): string | null {
    const wx = (px - this.canvas.clientWidth / 2 + this.inset.x) / this.zoom + this.x;
    const wy = (py - this.canvas.clientHeight / 2 + this.inset.y) / this.zoom + this.y;
    for (let up = 0; up <= 1.4 * WALL; up += WALL / 4) {
      const [x, y] = [(wx / CX + (wy + up) / CY) / 2, ((wy + up) / CY - wx / CX) / 2];
      const s = this.slots.find((q) => (q.side ? x >= 0 && x < DEEP && y >= q.at && y < q.at + q.wide : y >= 0 && y < DEEP && x >= q.at && x < q.at + q.wide));
      if (s) return s.id;
    }
    return null;
  }

  update(dt: number, real: number): void {
    if (this.key !== this.state()) this.load();
    this.crowd.update(dt);
    if (!this.goal) return;
    const k = Math.min(1, real * 6);
    this.x += (this.goal.x - this.x) * k;
    this.y += (this.goal.y - this.y) * k;
    this.zoom *= (this.goal.zoom / this.zoom) ** k;
    if (Math.abs(this.goal.zoom / this.zoom - 1) < 0.002 && Math.hypot(this.goal.x - this.x, this.goal.y - this.y) < 0.5) this.goal = null;
  }

  // --- rysowanie -------------------------------------------------------------------------------
  private quad(g: CanvasRenderingContext2D, x: number, y: number, w: number, d: number): void {
    g.beginPath();
    for (const [a, b] of [[x, y], [x + w, y], [x + w, y + d], [x, y + d]] as const) g.lineTo(sx(a, b), sy(a, b));
    g.closePath();
  }

  /** Podłoga, ściany i szyldy nie ruszają się, więc są jednym obrazem. */
  private paint(): HTMLCanvasElement {
    const { art, sim } = this;
    const { sprites } = art.meta;
    const k = this.canvas.clientWidth < 700 ? 0.6 : 0.8;
    const top = WALL + 100;
    const c = document.createElement('canvas');
    [c.width, c.height] = [(W + D) * CX * k, ((W + D) * CY + top + 20) * k];
    const g = c.getContext('2d')!;
    g.imageSmoothingQuality = 'high';
    g.setTransform(k, 0, 0, k, D * CX * k, top * k);
    const tiles = (name: string, x0: number, y0: number, w: number, d: number) => {
      g.save();
      this.quad(g, x0, y0, w, d);
      g.clip();
      for (let y = Math.floor(y0 / 2) * 2; y < y0 + d; y += 2) for (let x = Math.floor(x0 / 2) * 2; x < x0 + w; x += 2) art.draw(g, sprites[name]!, sx(x, y), sy(x, y));
      g.restore();
    };
    // brzeg stropu
    for (const [ax, ay, bx, by, color] of [[0, D, W, D, '#8d857a'], [W, D, W, 0, '#6f685f']] as const) {
      g.beginPath();
      g.moveTo(sx(ax, ay), sy(ax, ay));
      g.lineTo(sx(bx, by), sy(bx, by));
      g.lineTo(sx(bx, by), sy(bx, by) + 16);
      g.lineTo(sx(ax, ay), sy(ax, ay) + 16);
      g.fillStyle = color;
      g.fill();
    }
    tiles('floor_stone', DEEP, DEEP, W - DEEP, D - DEEP);
    tiles('floor_concrete', 0, 0, DEEP, DEEP);
    // ciemniejsze pasy prowadzą od wejścia do fontanny i wzdłuż witryn
    const strip = (x: number, y: number, w: number, d: number, color: string) => {
      this.quad(g, x, y, w, d);
      g.fillStyle = color;
      g.fill();
    };
    strip(DEEP + 2.2, DEEP + 2.2, W - DEEP - 2.2, 0.35, '#7d6f5c66');
    strip(DEEP + 2.2, DEEP + 2.2, 0.35, D - DEEP - 2.2, '#7d6f5c66');
    strip(27.4, 20.2, W - 27.4, 0.35, '#7d6f5c66');
    strip(27.4, 23.4, W - 27.4, 0.35, '#7d6f5c66');
    g.strokeStyle = '#7d6f5c66';
    g.lineWidth = 16;
    g.beginPath();
    g.ellipse(sx(24.5, 20.5), sy(24.5, 20.5), 4 * CX * 1.414, 4 * CY * 1.414, 0, 0, 7);
    g.stroke();
    // światło ze szklanego dachu
    g.save();
    g.globalCompositeOperation = 'soft-light';
    for (let i = 0; i < 6; i++) strip(DEEP + 3 + i * 6, DEEP, 2.6, D - DEEP, 'rgba(255,248,226,.5)');
    g.restore();
    // wycieraczka przy wejściu
    strip(W - 2, 20.6, 2, 2.8, '#3b4348');

    const wall = (style: string, side: 0 | 1, x: number, y: number, kind = 'plain') => art.draw(g, wallArt(sprites, style, side, kind), sx(x, y), sy(x, y));
    for (let i = 0; i < DEEP; i++) {
      wall('plaster', 0, i, DEEP, 'plain');
      wall('plaster', 1, DEEP, i + 1, 'plain');
    }
    for (const s of this.slots) {
      const room = this.room(s);
      const area: [number, number, number, number] = s.side ? [0, s.at, DEEP, s.wide] : [s.at, 0, s.wide, DEEP];
      const st = sim.site(s.id);
      const color = st.owner >= 0 ? sim.company(st.owner).color : '#e9b92c';
      tiles(`floor_${room?.floor ?? 'concrete'}`, ...area);
      for (let i = 0; i < s.wide; i++) {
        if (s.side) wall(room?.wall ?? 'brick', 1, 0, s.at + i + 1);
        else wall(room?.wall ?? 'brick', 0, s.at + i, 0);
      }
      // próg w barwach firmy
      if (s.side) strip(DEEP - 0.3, s.at + 0.1, 0.3, s.wide - 0.2, color);
      else strip(s.at + 0.1, DEEP - 0.3, s.wide - 0.2, 0.3, color);
      g.save();
      g.globalCompositeOperation = 'multiply';
      const f = s.side ? g.createLinearGradient(sx(0, 20), sy(0, 20), sx(2.2, 21.3), sy(2.2, 21.3)) : g.createLinearGradient(sx(20, 0), sy(20, 0), sx(21.3, 2.2), sy(21.3, 2.2));
      f.addColorStop(0, '#a39c92');
      f.addColorStop(1, '#ffffff');
      this.quad(g, ...area);
      g.fillStyle = f;
      g.fill();
      g.restore();
      this.sign(g, s, color);
      if (!room) this.offer(g, s);
    }
    return c;
  }

  /** Szyld na ścianie nad lokalem. */
  private sign(g: CanvasRenderingContext2D, s: Slot, color: string): void {
    const { sim } = this;
    const st = sim.site(s.id);
    const mid = s.at + s.wide / 2;
    const half = (s.wide / 2 - 0.35) * CX;
    g.save();
    if (s.side) g.transform(1, -0.5, 0, 1, sx(0, mid), sy(0, mid) - WALL);
    else g.transform(1, 0.5, 0, 1, sx(mid, 0), sy(mid, 0) - WALL);
    g.fillStyle = '#2c3136';
    g.fillRect(-half - 4, -66, half * 2 + 8, 70);
    g.fillStyle = st.owner >= 0 ? color : '#f4f1e6';
    g.fillRect(-half, -62, half * 2, 62);
    g.fillStyle = st.owner >= 0 ? '#ffffff' : '#20191a';
    g.textAlign = 'center';
    g.font = "600 44px 'Barlow Condensed', Barlow, sans-serif";
    g.fillText(`${s.id.split('.')[1]}  ${st.owner >= 0 ? sim.def(s.id).name.toUpperCase() : 'WOLNY LOKAL'}`, 0, -17, half * 2 - 24);
    g.restore();
  }

  /** Cena wymalowana na podłodze pustego lokalu. */
  private offer(g: CanvasRenderingContext2D, s: Slot): void {
    const [x, y] = s.side ? [DEEP / 2, s.at + s.wide / 2] : [s.at + s.wide / 2, DEEP / 2];
    g.save();
    g.setLineDash([26, 18]);
    g.strokeStyle = '#e9b92c';
    g.lineWidth = 7;
    this.quad(g, ...((s.side ? [0.8, s.at + 0.8, DEEP - 1.8, s.wide - 1.6] : [s.at + 0.8, 0.8, s.wide - 1.6, DEEP - 1.8]) as [number, number, number, number]));
    g.stroke();
    if (s.side) g.transform(1, -0.5, 1, 0.5, sx(x, y), sy(x, y));
    else g.transform(1, 0.5, -1, 0.5, sx(x, y), sy(x, y));
    g.textAlign = 'center';
    g.fillStyle = '#f7f3e8';
    g.font = "600 74px 'Barlow Condensed', Barlow, sans-serif";
    g.fillText(`${this.sim.def(s.id).price.toLocaleString('pl-PL')} zł`, 0, 8);
    g.font = "500 40px Barlow, sans-serif";
    g.fillText('do kupienia', 0, 62);
    g.restore();
  }

  draw(selected: string | null): void {
    const { canvas, art, crowd } = this;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const [cw, ch] = [Math.round(canvas.clientWidth * dpr), Math.round(canvas.clientHeight * dpr)];
    if (canvas.width !== cw || canvas.height !== ch) [canvas.width, canvas.height] = [cw, ch];
    const g = (this.g = canvas.getContext('2d')!);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#4b5653';
    g.fillRect(0, 0, cw, ch);
    const k = this.zoom * dpr;
    g.setTransform(k, 0, 0, k, cw / 2 - this.inset.x * dpr - this.x * k, ch / 2 - this.inset.y * dpr - this.y * k);
    g.imageSmoothingQuality = 'high';
    const back = (this.floor ??= this.paint());
    g.drawImage(back, -D * CX, -WALL - 100, (W + D) * CX, (W + D) * CY + WALL + 120);
    const s = this.slots.find((q) => q.id === selected);
    if (s) {
      if (s.side) this.quad(g, 0, s.at, DEEP, s.wide);
      else this.quad(g, s.at, 0, s.wide, DEEP);
      g.fillStyle = '#ffffff33';
      g.fill();
      g.strokeStyle = '#ffffff';
      g.lineWidth = 3 / this.zoom;
      g.stroke();
    }
    const things = [...this.things];
    const person = (sheet: string, x: number, y: number, dir: number, p: { act: string; gone: number; hold?: boolean }) => {
      const m = art.meta.people[sheet]!;
      things.push({ x0: x - 0.15, y0: y - 0.15, x1: x + 0.15, y1: y + 0.15, draw: () => art.draw(g, m.frames[dir * m.cols + frameOf(m, p)]!, sx(x, y), sy(x, y)) });
    };
    for (const c of this.clerks) person(`clerk${1 + (c.n % 2)}`, c.x, c.y, c.dir, { act: 'work', gone: performance.now() / 1000 + c.n });
    for (const p of crowd.people) person(p.sheet, p.x, p.y, eighth(p.turn), p);
    for (const t of sorted(things)) t.draw();
  }
}
