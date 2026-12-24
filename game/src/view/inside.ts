// Widok wnętrza punktu: sala z obrazków z Blendera, klienci i obsługa. Rysowany w zwykłym canvasie 2D.
import type { Product, Retail } from '../sim/config';
import { doorOf, edge, footprint, isDecor, isShelf, isYard, ITEMS, occupied, reach, usable, type Item, type Room, type Turn } from '../sim/room';
import type { Sim } from '../sim/sim';
import { Yard, TOP, type Thing } from './yard';
import { hash } from '../world/rng';
import { ASSETS, sharpen, tint } from './assets';

type Box = [layer: number, u: number, v: number, w: number, h: number, x: number, y: number];
interface Meta {
  sprites: Record<string, Box>;
  people: Record<string, { walk: number; work: number; cols: number; frames: Box[] }>;
  heights: number[];
}
export const CX = 48; // pół pola na ekranie
export const CY = 24;
export const sx = (x: number, y: number) => (x - y) * CX;
export const sy = (x: number, y: number) => (x + y) * CY;
const WALL = 176; // wysokość ściany w pikselach

/** Atlasy wnętrz, pobierane przy pierwszym wejściu do budynku i malowane na kolor firmy. */
export class InsideArt {
  private readonly thumbs = new Map<string, string>();
  private constructor(readonly meta: Meta, private readonly layers: HTMLCanvasElement[], private readonly q: number, private readonly color: string) {}

  static async load(color: string, half: boolean): Promise<InsideArt> {
    const get = async (name: string) => {
      const r = await fetch(ASSETS + name);
      if (!r.ok) throw new Error(`${name}: ${r.status}`);
      return r;
    };
    const meta = (await (await get('inside.json')).json()) as Meta;
    const q = half ? 0.5 : 1;
    const layers = await Promise.all(meta.heights.map(async (h, i) => {
      const bmp = await createImageBitmap(await (await get(`inside${i}.webp`)).blob());
      const c = document.createElement('canvas');
      c.width = 2048 * q;
      c.height = h * q;
      const g = c.getContext('2d')!;
      g.imageSmoothingQuality = 'high';
      g.drawImage(bmp, 0, 0, c.width, c.height);
      bmp.close();
      const img = g.getImageData(0, 0, c.width, c.height);
      tint(img.data, color);
      g.putImageData(img, 0, 0);
      return c;
    }));
    return new InsideArt(meta, layers, q, color);
  }

  draw(g: CanvasRenderingContext2D, b: Box, x: number, y: number): void {
    const { q } = this;
    g.drawImage(this.layers[b[0]]!, b[1] * q, b[2] * q, b[3] * q, b[4] * q, x + b[5], y + b[6], b[3], b[4]);
  }

  solid(b: Box, x: number, y: number): boolean {
    const [u, v] = [x - b[5], y - b[6]];
    if (u < 0 || v < 0 || u >= b[3] || v >= b[4]) return false;
    return this.layers[b[0]]!.getContext('2d')!.getImageData(Math.floor((b[1] + u) * this.q), Math.floor((b[2] + v) * this.q), 1, 1).data[3]! > 90;
  }

  thumb(kind: string): string {
    let url = this.thumbs.get(kind);
    if (!url) {
      const b = this.meta.sprites[`${kind}_0`]!;
      const c = document.createElement('canvas');
      [c.width, c.height] = [168, 120];
      const g = c.getContext('2d')!;
      const k = Math.min(160 / b[3], 114 / b[4], 1);
      g.imageSmoothingQuality = 'high';
      g.setTransform(k, 0, 0, k, (168 - b[3] * k) / 2, (120 - b[4] * k) / 2);
      this.draw(g, b, -b[5], -b[6]);
      this.thumbs.set(kind, (url = c.toDataURL()));
      void sharpen(`item_${kind}`, this.color, url, (sharp) => this.thumbs.set(kind, sharp));
    }
    return url;
  }
}

interface Stop {
  x: number;
  y: number;
  dir: number;
  time: number;
  act: 'stand' | 'work';
  pay?: number; // numer kasy
}
interface Person {
  sheet: string;
  guest: boolean;
  post: number; // stałe miejsce pracy: numer przedmiotu, -1 = chodzi po sali
  slot: number;
  x: number;
  y: number;
  dx: number; // drobne przesunięcie, żeby nikt nie stał idealnie na środku pola
  dy: number;
  dir: number;
  path: [number, number][];
  gone: number;
  wait: number;
  act: 'walk' | 'stand' | 'work';
  plan: Stop[];
  leaving: boolean;
}
/** Kierunek patrzenia na przedmiot, gdy stoi się przed jego przodem. */
const FACE: Record<Turn, number> = { 0: 6, 1: 4, 2: 2, 3: 0 };
/** Roślina na polu według towaru farmy. */
const FIELD: Partial<Record<Product, string>> = { grain: 'wheat', rye: 'rye', potato: 'potato', veg: 'veg' };
const RURAL = ['farm', 'dairy', 'sawmill'];

/** Ludzie w sali. Ich liczba wynika z prawdziwej sprzedaży i załogi, ale sami nie zmieniają stanu gry. */
class Crowd {
  readonly people: Person[] = [];
  private spawn = 0;
  private room!: Room;
  private grid!: Uint8Array;
  private seen!: Uint16Array;
  private ok: boolean[] = [];

  constructor(private readonly sim: Sim, private readonly id: string) {}

  /** Po zmianie ustawienia wszyscy szukają drogi od nowa. */
  load(room: Room): void {
    this.room = room;
    this.grid = occupied(room);
    this.seen = reach(room, this.grid);
    this.ok = room.items.map((i) => usable(room, i, this.seen));
    const [dx, dy] = doorOf(room);
    for (const p of this.people) {
      p.path = [];
      p.plan = [];
      p.wait = 0;
      if (!this.free(Math.round(p.x), Math.round(p.y))) [p.x, p.y] = [dx, dy];
      if (!p.guest) p.post = -1;
    }
  }

  private free(x: number, y: number): boolean {
    const { w, d } = this.room;
    return x >= 0 && y >= 0 && x < w && y < d && this.seen[y * w + x]! > 0;
  }

  private pathTo(x: number, y: number, p: Person): [number, number][] {
    const { w, d } = this.room;
    const [ax, ay] = [Math.round(p.x), Math.round(p.y)];
    if (ax === x && ay === y) return [];
    const from = new Int32Array(w * d).fill(-1);
    const goal = ay * w + ax;
    const start = y * w + x;
    from[start] = start;
    const queue = [start];
    for (const q of queue) {
      if (q === goal) break;
      const [cx, cy] = [q % w, Math.floor(q / w)];
      for (const [mx, my] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) {
        const [nx, ny] = [cx + mx, cy + my];
        const n = ny * w + nx;
        if (nx < 0 || ny < 0 || nx >= w || ny >= d || from[n]! >= 0 || this.grid[n]) continue;
        from[n] = q;
        queue.push(n);
      }
    }
    if (from[goal]! < 0) return [];
    const out: [number, number][] = [];
    for (let q = goal; q !== start;) {
      q = from[q]!;
      out.push([q % w, Math.floor(q / w)]);
    }
    return out;
  }

  private taken(x: number, y: number, me: Person): boolean {
    return this.people.some((p) => p !== me && ((Math.round(p.x) === x && Math.round(p.y) === y && !p.path.length) || (p.path.length > 0 && p.path.at(-1)![0] === x && p.path.at(-1)![1] === y)));
  }

  /** Wolne pole przed przedmiotem. */
  private front(k: number, me: Person, time: number, act: Stop['act'], side: 1 | -1 = 1): Stop | null {
    const i = this.room.items[k]!;
    const cells = edge(i, side).filter(([x, y]) => this.free(x, y) && !this.taken(x, y, me));
    const c = cells[Math.floor(Math.random() * cells.length)];
    return c ? { x: c[0], y: c[1], dir: (FACE[i.turn] + (side < 0 ? 4 : 0)) % 8, time, act } : null;
  }

  private person(sheet: string, guest: boolean): Person {
    const [x, y] = doorOf(this.room);
    return { sheet, guest, post: -1, slot: 0, x, y, dx: (Math.random() - 0.5) * 0.24, dy: (Math.random() - 0.5) * 0.2, dir: 0, path: [], gone: 0, wait: 0, act: 'stand', plan: [], leaving: false };
  }

  private shelves(): number[] {
    const { stock } = this.sim.site(this.id);
    return this.room.items.flatMap((i, k) => (this.ok[k] && isShelf(i.kind) && (stock[i.kind as Product] ?? 0) > 0.1 ? [k] : []));
  }

  get guests(): number {
    return this.people.filter((p) => p.guest).length;
  }

  update(dt: number): void {
    if (!dt) return;
    const { sim, id, room } = this;
    const def = sim.def(id);
    const shelves = def.pull ? this.shelves() : [];
    const tills = room.items.flatMap((i, k) => (this.ok[k] && i.kind === 'checkout' ? [k] : []));
    // klienci
    if (def.pull) {
      const sold = Object.values(sim.site(id).sales).reduce((a, q) => a + (q ?? 0), 0);
      const want = shelves.length && tills.length && sim.staff(id) ? Math.min(26, (room.w * room.d) / 7, 2 + 3.2 * Math.sqrt(sold)) : 1;
      this.spawn -= dt;
      if (this.guests < want && this.spawn <= 0) {
        this.spawn = 0.5 + Math.random() * 2;
        const p = this.person(`guest${1 + Math.floor(Math.random() * 6)}`, true);
        if (!this.taken(Math.round(p.x), Math.round(p.y), p)) {
          this.people.push(p);
          const tour = [...shelves].sort(() => Math.random() - 0.5).slice(0, 1 + Math.floor(Math.random() * 3));
          for (const k of tour) {
            const s = this.front(k, p, 1.5 + Math.random() * 3, Math.random() < 0.6 ? 'work' : 'stand');
            if (s) p.plan.push(s);
          }
          if (p.plan.length && tills.length) p.plan.push({ x: 0, y: 0, dir: 0, time: 2.2, act: 'work', pay: 1 });
        }
      }
    }
    // załoga
    const crew = this.people.filter((p) => !p.guest);
    const staff = sim.staff(id);
    const type = sim.type(id);
    const sheets = def.pull ? ['clerk1', 'clerk2'] : RURAL.includes(type) ? ['farmer1', 'worker2'] : ['worker1', 'worker2'];
    while (crew.length < staff) {
      const p = this.person(sheets[crew.length % 2]!, false);
      crew.push(p);
      this.people.push(p);
    }
    for (const p of crew.slice(staff)) p.leaving = true;
    const posts = def.pull ? tills.map((k) => [k, 0] as const) : room.items.flatMap((i, k) => (this.ok[k] && !isShelf(i.kind) && !isDecor(i.kind) && i.kind !== 'rack' ? Array.from({ length: ITEMS[i.kind].crew }, (_, n) => [k, n] as const) : []));
    crew.slice(0, staff).forEach((p, n) => {
      const post = posts[n];
      if ((post?.[0] ?? -1) !== p.post || (post?.[1] ?? 0) !== p.slot) {
        [p.post, p.slot] = [post?.[0] ?? -1, post?.[1] ?? 0];
        p.plan = [];
        p.wait = 0;
      }
    });
    const busy = def.pull ? shelves.length > 0 : sim.site(id).running > 0.08;
    for (const p of [...this.people]) this.move(p, dt, shelves, tills, busy);
  }

  private move(p: Person, dt: number, shelves: number[], tills: number[], busy: boolean): void {
    if (p.path.length) {
      let left = dt * 1.5;
      p.act = 'walk';
      p.gone += left;
      while (left > 0 && p.path.length) {
        const [tx, ty] = p.path[0]!;
        const [ex, ey] = [tx - p.x, ty - p.y];
        const far = Math.abs(ex) + Math.abs(ey);
        if (far > 0.001) p.dir = Math.round(Math.atan2(ey, ex) / (Math.PI / 4)) & 7;
        if (far <= left) {
          [p.x, p.y] = [tx, ty];
          left -= far;
          p.path.shift();
        } else {
          p.x += Math.sign(ex) * Math.min(Math.abs(ex), left);
          p.y += Math.sign(ey) * Math.min(Math.abs(ey), left);
          left = 0;
        }
      }
      if (p.path.length) return;
    }
    const stop = p.plan[0];
    if (stop && Math.round(p.x) === stop.x && Math.round(p.y) === stop.y && !(stop.pay === 1)) {
      p.act = stop.act === 'work' && !busy && !p.guest ? 'stand' : stop.act;
      p.dir = stop.dir;
      p.gone += dt;
      stop.time -= dt;
      if (stop.time <= 0) p.plan.shift();
      return;
    }
    p.act = 'stand';
    if ((p.wait -= dt) > 0) return;
    if (stop) {
      if (stop.pay === 1) {
        // do kasy podchodzi się dopiero, gdy jest przy niej miejsce
        const free = tills.map((k) => this.front(k, p, stop.time, 'work')).filter((s) => s !== null);
        const s = free[Math.floor(Math.random() * free.length)];
        if (!s) p.wait = 0.8;
        else p.plan[0] = { ...s, pay: 2 };
        return;
      }
      p.path = this.pathTo(stop.x, stop.y, p);
      if (!p.path.length) p.plan.shift();
      return;
    }
    if (p.guest || p.leaving) {
      const [dx, dy] = doorOf(this.room);
      if (Math.round(p.x) === dx && Math.round(p.y) === dy) this.people.splice(this.people.indexOf(p), 1);
      else {
        p.path = this.pathTo(dx, dy, p);
        if (!p.path.length) this.people.splice(this.people.indexOf(p), 1);
      }
      return;
    }
    const s = p.post >= 0 ? this.atPost(p) : this.errand(p, shelves);
    if (s) p.plan.push(s);
    else p.wait = 1;
  }

  /** Kasjer stoi za ladą, robotnik przy maszynie, a co jakiś czas idzie do regału. */
  private atPost(p: Person): Stop | null {
    const i = this.room.items[p.post]!;
    const racks = this.room.items.flatMap((q, k) => (this.ok[k] && q.kind === 'rack' ? [k] : []));
    if (i.kind !== 'checkout' && racks.length && Math.random() < 0.18) return this.front(racks[Math.floor(Math.random() * racks.length)]!, p, 2.5, 'work');
    const side = i.kind === 'checkout' ? -1 : 1;
    const cells = edge(i, side);
    // kasa stoi przy jednym końcu lady
    const want = i.kind === 'checkout' ? (i.turn === 0 || i.turn === 3 ? 1 : 0) : Math.min(cells.length - 1, p.slot * 2 + (cells.length > 2 && p.slot === 0 ? 1 : 0));
    const cell = [cells[want]!, ...cells].find(([x, y]) => this.free(x, y));
    return cell ? { x: cell[0], y: cell[1], dir: (FACE[i.turn] + (side < 0 ? 4 : 0)) % 8, time: 6 + Math.random() * 6, act: 'work' } : null;
  }

  /** Dokładanie towaru: z magazynu na półkę. */
  private errand(p: Person, shelves: number[]): Stop | null {
    const racks = this.room.items.flatMap((q, k) => (this.ok[k] && q.kind === 'rack' ? [k] : []));
    const list = racks.length && Math.random() < 0.4 ? racks : shelves.length ? shelves : this.room.items.flatMap((q, k) => (this.ok[k] && isShelf(q.kind) ? [k] : []));
    return list.length ? this.front(list[Math.floor(Math.random() * list.length)]!, p, 3 + Math.random() * 4, 'work') : null;
  }
}

export interface Ghost {
  item: Item;
  moving: number; // numer przestawianego przedmiotu, -1 = nowy
  ok: boolean;
}
const behind = (a: Thing, b: Thing) => (a.x1 <= b.x0 + 1e-3 || a.y1 <= b.y0 + 1e-3) && !(b.x1 <= a.x0 + 1e-3 || b.y1 <= a.y0 + 1e-3);

export class InsideView {
  zoom = 1;
  private x = 0; // punkt sali na środku kadru
  private y = 0;
  private floor: HTMLCanvasElement | null = null;
  private floorKey = '';
  private room!: Room;
  readonly crowd: Crowd;
  /** Podwórze i pole; null = zwykła sala ze ścianami. */
  private readonly yard: Yard | null;
  private grass: HTMLCanvasElement | null = null;
  private clock = 0;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly art: InsideArt, private readonly sim: Sim, private readonly id: string) {
    this.crowd = new Crowd(sim, id);
    this.yard = isYard(sim.type(id)) ? new Yard() : null;
    this.load();
    this.fit();
    for (let i = 0; i < 260; i++) this.crowd.update(0.12); // sala od razu żyje
  }

  load(): void {
    this.room = this.sim.room(this.id);
    this.crowd.load(this.room);
    this.yard?.load(this.sim.stats(this.id).machines);
    this.grass = null;
  }

  update(dt: number): void {
    this.clock += dt;
    this.crowd.update(dt);
    const { sim, id } = this;
    this.yard?.update(dt, sim.site(id).running > 0.08, FIELD[sim.def(id).recipe!.out] ?? 'wheat', sim.site(id).sown > sim.state.day);
  }

  /** Cała sala w kadrze. */
  fit(): void {
    const { w, d } = this.room;
    if (this.yard) {
      // podwórze i pole zajmują szeroki pas, więc na telefonie widać na początek ich środek
      const long = w + this.yard.reach;
      const { clientWidth: cw, clientHeight: ch } = this.canvas;
      this.zoom = Math.min(1.2, Math.max(cw < 700 ? 0.36 : 0.3, Math.min(cw / ((long + d + 7) * CX), ch / ((long + d + 6) * CY + 470))));
      [this.x, this.y] = [((long - d) * CX) / 2, ((long + d - 5) * CY - 330) / 2];
      if (cw < 700) [this.x, this.y] = [sx(w - 1, d / 2 - 1), sy(w - 1, d / 2 - 1) - 60];
      return;
    }
    const { clientWidth: cw, clientHeight: ch } = this.canvas;
    this.zoom = Math.min(1.5, Math.max(0.2, Math.min(cw / ((w + d) * CX + 60), ch / ((w + d) * CY + WALL + 70))));
    [this.x, this.y] = [((w - d) * CX) / 2, ((w + d) * CY - WALL) / 2];
  }

  pan(dx: number, dy: number): void {
    const { w, d } = this.room;
    const more = this.yard?.reach ?? 0;
    this.x = Math.min((w + more) * CX, Math.max(-d * CX, this.x - dx / this.zoom));
    this.y = Math.min((w + more + d) * CY, Math.max(-WALL * (more ? 2 : 1), this.y - dy / this.zoom));
  }

  scale(k: number, px: number, py: number): void {
    const { clientWidth: cw, clientHeight: ch } = this.canvas;
    const z = Math.min(2.4, Math.max(0.25, this.zoom * k));
    this.x += (px - cw / 2) * (1 / this.zoom - 1 / z);
    this.y += (py - ch / 2) * (1 / this.zoom - 1 / z);
    this.zoom = z;
  }

  private world(px: number, py: number): [number, number] {
    return [(px - this.canvas.clientWidth / 2) / this.zoom + this.x, (py - this.canvas.clientHeight / 2) / this.zoom + this.y];
  }

  /** Pole podłogi pod punktem ekranu, z ułamkiem. */
  cell(px: number, py: number): [number, number] {
    const [x, y] = this.world(px, py);
    return [(x / CX + y / CY) / 2, (y / CY - x / CX) / 2];
  }

  /** Przedmiot pod palcem, licząc od najbliższego. */
  pick(px: number, py: number): number {
    const [x, y] = this.world(px, py);
    const list = this.room.items.map((i, k) => ({ i, k })).sort((a, b) => b.i.x + b.i.y - a.i.x - a.i.y);
    return list.find(({ i }) => this.art.solid(this.art.meta.sprites[`${i.kind}_${i.turn}`]!, x - sx(i.x, i.y), y - sy(i.x, i.y)))?.k ?? -1;
  }

  private paintFloor(floor: Room['floor']): HTMLCanvasElement {
    const { w, d } = this.room;
    const key = `${w}|${d}|${floor}`;
    if (this.floor && this.floorKey === key) return this.floor;
    const c = document.createElement('canvas');
    [c.width, c.height] = [(w + d) * CX, (w + d) * CY];
    const g = c.getContext('2d')!;
    g.translate(d * CX, 0);
    g.beginPath();
    for (const [x, y] of [[0, 0], [w, 0], [w, d], [0, d]] as const) g.lineTo(sx(x, y), sy(x, y));
    g.clip();
    const b = this.art.meta.sprites[`floor_${floor}`]!;
    for (let y = 0; y < d; y += 2) for (let x = 0; x < w; x += 2) this.art.draw(g, b, sx(x, y), sy(x, y));
    this.floorKey = key;
    return (this.floor = c);
  }

  /** Klatka ruchu maszyny, która ma animację: krowy przeżuwają, a kartony jadą po taśmie. */
  private frame(i: Item, n: number): Box {
    const { sprites } = this.art.meta;
    const base = `${i.kind}_${i.turn}`;
    const f = this.sim.site(this.id).running > 0.08 || i.kind === 'milking' ? Math.floor(this.clock * (i.kind === 'milking' ? 1.4 : 5) + n * 1.7) % 4 : 0;
    return (f && sprites[`${base}.${f}`]) || sprites[base]!;
  }

  /** Trawa dookoła podwórza i pola, z plamami, żeby nie było widać powtórzeń. */
  private meadow(g: CanvasRenderingContext2D, yard: Yard): void {
    const { w, d } = this.room;
    const [x0, y0, x1, y1] = [-6, -12, w + yard.reach + 5, d + 6];
    const [ox, oy] = [sx(x0, y1), sy(x0, y0)];
    if (!this.grass) {
      const c = document.createElement('canvas');
      const k = 0.5; // to tylko tło
      [c.width, c.height] = [(sx(x1, y0) - ox) * k, (sy(x1, y1) - oy) * k];
      const q = c.getContext('2d')!;
      q.setTransform(k, 0, 0, k, -ox * k, -oy * k);
      const b = this.art.meta.sprites.floor_grass;
      if (b) for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) this.art.draw(q, b, sx(x, y), sy(x, y));
      q.globalCompositeOperation = 'source-atop';
      for (let i = 0; i < 70; i++) {
        const [x, y] = [x0 + hash(i, 1, 5) * (x1 - x0), y0 + hash(i, 2, 5) * (y1 - y0)];
        const r = 60 + hash(i, 3, 5) * 190;
        const f = q.createRadialGradient(0, 0, 0, 0, 0, r);
        const color = i % 2 ? '40,58,18' : '196,196,96';
        f.addColorStop(0, `rgba(${color},.16)`);
        f.addColorStop(1, `rgba(${color},0)`);
        q.save();
        q.translate(sx(x, y), sy(x, y));
        q.scale(1, 0.5);
        q.fillStyle = f;
        q.fillRect(-r, -r, 2 * r, 2 * r);
        q.restore();
      }
      this.grass = c;
    }
    g.drawImage(this.grass, ox, oy, sx(x1, y0) - ox, sy(x1, y1) - oy);
    // ziemia dookoła zagonów
    this.poly(g, w + 0.8, TOP - 0.2, yard.reach - 1.6, 8.4);
    g.fillStyle = '#5e4a31';
    g.fill();
  }

  private poly(g: CanvasRenderingContext2D, x: number, y: number, w: number, d: number): void {
    g.beginPath();
    for (const [a, b] of [[x, y], [x + w, y], [x + w, y + d], [x, y + d]] as const) g.lineTo(sx(a, b), sy(a, b));
    g.closePath();
  }

  draw(o: { grid: boolean; selected: number; ghost: Ghost | null; blocked: boolean[]; trial?: Partial<Pick<Room, 'floor' | 'wall'>> }): void {
    const { canvas, art, room } = this;
    const look = { floor: room.floor, wall: room.wall, ...o.trial };
    const dpr = Math.min(2, devicePixelRatio || 1);
    const [cw, ch] = [Math.round(canvas.clientWidth * dpr), Math.round(canvas.clientHeight * dpr)];
    if (canvas.width !== cw || canvas.height !== ch) [canvas.width, canvas.height] = [cw, ch];
    const g = canvas.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = this.yard ? '#5d7434' : '#4b5653';
    g.fillRect(0, 0, cw, ch);
    const k = this.zoom * dpr;
    g.setTransform(k, 0, 0, k, cw / 2 - this.x * k, ch / 2 - this.y * k);
    g.imageSmoothingQuality = 'high';
    const { w, d } = room;
    // krawędź płyty podłogi
    const side = (ax: number, ay: number, bx: number, by: number, color: string) => {
      g.beginPath();
      g.moveTo(sx(ax, ay), sy(ax, ay));
      g.lineTo(sx(bx, by), sy(bx, by));
      g.lineTo(sx(bx, by), sy(bx, by) + 14);
      g.lineTo(sx(ax, ay), sy(ax, ay) + 14);
      g.fillStyle = color;
      g.fill();
    };
    if (this.yard) this.meadow(g, this.yard);
    else {
      side(0, d, w, d, '#8d857a');
      side(w, d, w, 0, '#6f685f');
    }
    g.drawImage(this.paintFloor(look.floor), -d * CX, 0);
    const wall = (s: 0 | 1, x: number, y: number, kind: string) => art.draw(g, art.meta.sprites[`wall_${look.wall}_${s}_${kind}`]!, sx(x, y), sy(x, y));
    const door = doorOf(room)[1];
    if (!this.yard) for (let x = 0; x < w; x++) wall(0, x, 0, x % 3 === 1 ? 'window' : 'plain');
    if (!this.yard) for (let y = 0; y < d; y++) wall(1, 0, y + 1, y === door ? 'door' : y % 3 === 1 && y < door - 1 ? 'window' : 'plain');
    if (o.grid) {
      g.strokeStyle = '#20191a30';
      g.lineWidth = 1 / this.zoom;
      g.beginPath();
      for (let x = 0; x <= w; x++) {
        g.moveTo(sx(x, 0), sy(x, 0));
        g.lineTo(sx(x, d), sy(x, d));
      }
      for (let y = 0; y <= d; y++) {
        g.moveTo(sx(0, y), sy(0, y));
        g.lineTo(sx(w, y), sy(w, y));
      }
      g.stroke();
    }
    const mark = (i: Item, fill: string, line: string) => {
      this.poly(g, i.x, i.y, ...footprint(i));
      g.fillStyle = fill;
      g.fill();
      g.strokeStyle = line;
      g.lineWidth = 3 / this.zoom;
      g.stroke();
      if (isDecor(i.kind)) return;
      // pola, z których się korzysta
      for (const [x, y] of edge(i, 1)) if (x >= 0 && y >= 0 && x < w && y < d) {
        this.poly(g, x + 0.12, y + 0.12, 0.76, 0.76);
        g.fillStyle = '#ffffff55';
        g.fill();
      }
    };
    if (o.selected >= 0 && room.items[o.selected] && !o.ghost) mark(room.items[o.selected]!, '#ffffff55', '#ffffff');
    if (o.ghost) mark(o.ghost.item, o.ghost.ok ? '#2fae6a88' : '#d23b2f88', o.ghost.ok ? '#1c8a50' : '#a61f16');
    const things: Thing[] = [];
    const put = (i: Item, alpha: number, n = 0) => {
      const [iw, id] = footprint(i);
      things.push({ x0: i.x, y0: i.y, x1: i.x + iw, y1: i.y + id, draw: () => {
        g.globalAlpha = alpha;
        art.draw(g, this.frame(i, n), sx(i.x, i.y), sy(i.x, i.y));
        g.globalAlpha = 1;
      } });
    };
    // pierwszy ciągnik jest w polu, a wraca na podwórze, gdy się je urządza
    const out = this.yard?.away && !o.grid ? room.items.findIndex((i, n) => i.kind === 'tractor' && !o.blocked[n]) : -1;
    room.items.forEach((i, n) => {
      if (o.ghost?.moving !== n && n !== out) put(i, 1, n);
    });
    if (o.ghost) put(o.ghost.item, 0.8);
    if (this.yard) {
      const at = (name: string, x: number, y: number) => {
        const b = art.meta.sprites[name];
        if (b) art.draw(g, b, sx(x, y), sy(x, y));
      };
      this.yard.buildings(w, d, door, at, things);
      this.yard.field(w, at, things, (p) => {
        const m = art.meta.people[p.sheet]!;
        const f = p.act === 'walk' ? Math.floor(p.gone * 5.2) % m.walk : m.walk + 1 + (Math.floor(p.gone * 4) % m.work);
        things.push({ x0: p.x - 0.15, y0: p.y - 0.15, x1: p.x + 0.15, y1: p.y + 0.15, draw: () => art.draw(g, m.frames[p.dir * m.cols + f]!, sx(p.x, p.y), sy(p.x, p.y)) });
      });
    }
    for (const p of this.crowd.people) {
      const m = art.meta.people[p.sheet]!;
      const f = p.act === 'walk' ? Math.floor(p.gone * 5.2) % m.walk : p.act === 'work' ? m.walk + 1 + (Math.floor(p.gone * 4) % m.work) : m.walk;
      const [x, y] = [p.x + 0.5 + p.dx, p.y + 0.5 + p.dy];
      things.push({ x0: x - 0.15, y0: y - 0.15, x1: x + 0.15, y1: y + 0.15, draw: () => art.draw(g, m.frames[p.dir * m.cols + f]!, sx(x, y), sy(x, y)) });
    }
    for (const t of this.sorted(things)) t.draw();
    this.tags(g, o.blocked, o.ghost);
  }

  /** Od najdalszych do najbliższych; przedmioty zajmują różną liczbę pól, więc sama suma x + y nie wystarcza. */
  private sorted(list: Thing[]): Thing[] {
    const n = list.length;
    list.sort((a, b) => a.x0 + a.y0 - b.x0 - b.y0);
    const state = new Uint8Array(n);
    const out: Thing[] = [];
    const visit = (i: number) => {
      if (state[i]) return;
      state[i] = 1;
      for (let j = 0; j < n; j++) if (!state[j] && behind(list[j]!, list[i]!)) visit(j);
      out.push(list[i]!);
    };
    for (let i = 0; i < n; i++) visit(i);
    return out;
  }

  /** Nad półkami zapas towaru, nad zastawionym sprzętem ostrzeżenie. */
  private tags(g: CanvasRenderingContext2D, blocked: boolean[], ghost: Ghost | null): void {
    const { sim, id, room, art } = this;
    const st = sim.site(id);
    const z = 1 / Math.max(0.55, Math.min(1.3, this.zoom));
    room.items.forEach((i, n) => {
      if (ghost?.moving === n) return;
      const [w, d] = footprint(i);
      const b = art.meta.sprites[`${i.kind}_${i.turn}`]!;
      const [x, y] = [sx(i.x + w / 2, i.y + d / 2), sy(i.x, i.y) + b[6] - 6];
      const p = isShelf(i.kind) ? (i.kind as Retail) : null;
      const part = p ? (st.stock[p] ?? 0) / sim.capacity(id, p) : 1;
      const text = blocked[n] ? 'zastawione' : p && part < 0.01 ? 'brak towaru' : '';
      if (text) {
        g.font = `600 ${13 * z}px Barlow, sans-serif`;
        const tw = g.measureText(text).width + 14 * z;
        g.fillStyle = blocked[n] ? '#b3261e' : '#e8b23a';
        g.beginPath();
        g.roundRect(x - tw / 2, y - 21 * z, tw, 20 * z, 4 * z);
        g.fill();
        g.fillStyle = blocked[n] ? '#fff' : '#20191a';
        g.textAlign = 'center';
        g.fillText(text, x, y - 6.500 * z);
      } else if (p) {
        g.fillStyle = '#ffffffd9';
        g.beginPath();
        g.roundRect(x - 24 * z, y - 10 * z, 48 * z, 8 * z, 4 * z);
        g.fill();
        g.fillStyle = '#0b6f78';
        g.beginPath();
        g.roundRect(x - 22 * z, y - 8 * z, Math.max(4, 44 * Math.min(1, part)) * z, 4 * z, 2 * z);
        g.fill();
      }
    });
  }
}
