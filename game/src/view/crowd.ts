// Ludzie we wnętrzach: klienci z wózkami, kasjerzy i załoga, która nosi kartony z zaplecza na półki.
// Ich liczba wynika z prawdziwej sprzedaży i załogi, ale sami nie zmieniają stanu gry.
import type { Shelves } from './shelves';
import { backDoor, doorOf, edge, footprint, isMachine, isShelf, isStore, ITEMS, MACHINES, occupied, reach, usable, type Item, type Room, type Turn } from '../sim/room';
import type { Product } from '../sim/config';
import type { Sim } from '../sim/sim';

type Act = 'stand' | 'work' | 'gone';
interface Stop {
  x: number;
  y: number;
  /** W którą stronę patrzy, w ósmych częściach obrotu. */
  dir: number;
  time: number;
  act: Act;
  /** Zajęcie na czas przestoju: robi się je także, gdy zakład stoi. */
  chore?: boolean;
  /** Co się dzieje po odejściu z tego miejsca. */
  then?: 'cart' | 'uncart' | 'load' | 'drop';
  /** Półka, z której klient coś bierze albo do której obsługa coś donosi. */
  shelf?: number;
}
export interface Person {
  sheet: string;
  guest: boolean;
  /** Stałe miejsce pracy: numer przedmiotu, -1 = chodzi po sali. */
  post: number;
  slot: number;
  x: number;
  y: number;
  /** Kąt patrzenia; obraca się płynnie. */
  turn: number;
  path: [number, number][];
  pace: number;
  now: number;
  gone: number;
  /** Jak blisko następnego punktu drogi już był i od jak dawna się nie zbliża. */
  best: number;
  slow: number;
  wait: number;
  act: 'walk' | Act;
  plan: Stop[];
  leaving: boolean;
  carry: boolean;
  cart: { turn: number; load: number } | null;
  /** Numer kasy, do której stoi, i miejsce w kolejce. */
  till: number;
  place: number;
  paid: boolean;
}

/** Kierunek patrzenia na przedmiot, gdy stoi się przed jego przodem. */
export const FACE: Record<Turn, number> = { 0: 6, 1: 4, 2: 2, 3: 0 };
const RURAL = ['farm', 'dairy', 'ranch'];
export const GUESTS = 8;
const STRIDE = 1.5; // metrów na pełny cykl kroków
export const rnd = (a: number, b: number) => a + Math.random() * (b - a);
export const pickOne = <T>(list: readonly T[]): T | undefined => list[Math.floor(Math.random() * list.length)];
export const near = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
export const eighth = (turn: number) => Math.round(turn / (Math.PI / 4)) & 7;

/** Klatka w arkuszu postaci: 8 kroków, stanie, praca, 8 kroków z rękami przed sobą. */
export function frameOf(m: { walk: number; work: number }, p: { act: string; gone: number; hold?: boolean }): number {
  const step = Math.floor((p.gone / STRIDE) * m.walk) % m.walk;
  if (p.hold) return m.walk + 1 + m.work + (p.act === 'walk' ? step : 2);
  return p.act === 'walk' ? step : p.act === 'work' ? m.walk + 1 + (Math.floor(p.gone * 3.2) % m.work) : m.walk;
}

export class Crowd {
  readonly people: Person[] = [];
  protected spawn = 0;
  protected room!: Room;
  protected grid!: Uint8Array;
  protected seen!: Uint16Array;
  private ok: boolean[] = [];
  /** Kolumna drzwi na zaplecze w tylnej ścianie. */
  back = -1;

  constructor(protected readonly sim: Sim, protected readonly id: string, private readonly shelves?: Pick<Shelves, 'take' | 'put'>) {}

  /** Po zmianie ustawienia wszyscy szukają drogi od nowa. */
  load(room: Room): void {
    this.room = room;
    this.grid = occupied(room);
    this.seen = reach(room, this.grid);
    this.ok = room.items.map((i) => usable(room, i, this.seen));
    this.back = backDoor(room, this.seen);
    const [dx, dy] = doorOf(room);
    for (const p of this.people) {
      p.path = [];
      p.plan = [];
      p.wait = 0;
      p.till = -1;
      p.carry = false;
      if (!this.free(Math.floor(p.x), Math.floor(p.y))) [p.x, p.y] = [dx + 0.5, dy + 0.5];
      if (!p.guest) p.post = -1;
    }
  }

  protected free(x: number, y: number): boolean {
    const { w, d } = this.room;
    return x >= 0 && y >= 0 && x < w && y < d && this.seen[y * w + x]! > 0;
  }

  /** Czy da się przejść prosto, z zapasem na ramiona. */
  private clear(ax: number, ay: number, bx: number, by: number): boolean {
    const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 0.2);
    for (let i = 0; i <= n; i++) {
      const [x, y] = [ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n];
      for (const [ox, oy] of [[0.24, 0.24], [-0.24, 0.24], [0.24, -0.24], [-0.24, -0.24]] as const) if (!this.free(Math.floor(x + ox), Math.floor(y + oy))) return false;
    }
    return true;
  }

  /** Droga po wolnych polach, wyprostowana wszędzie tam, gdzie widać następny punkt. */
  protected pathTo(tx: number, ty: number, p: Person): [number, number][] {
    const { w, d } = this.room;
    const [ax, ay, bx, by] = [p.x, p.y, tx, ty].map(Math.floor) as [number, number, number, number];
    const start = by * w + bx;
    const goal = ay * w + ax;
    const cost = new Float32Array(w * d).fill(1e9);
    const from = new Int32Array(w * d).fill(-1);
    cost[start] = 0;
    from[start] = start;
    const queue = [start];
    for (const q of queue) {
      const [cx, cy] = [q % w, Math.floor(q / w)];
      for (const [mx, my] of [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
        const [nx, ny] = [cx + mx, cy + my];
        if (nx < 0 || ny < 0 || nx >= w || ny >= d) continue;
        const n = ny * w + nx;
        if (this.grid[n] || (mx && my && (this.grid[cy * w + nx] || this.grid[ny * w + cx]))) continue;
        const c = cost[q]! + (mx && my ? 1.414 : 1);
        if (c < cost[n]! - 1e-3) {
          cost[n] = c;
          from[n] = q;
          queue.push(n);
        }
      }
    }
    if (from[goal]! < 0) return [];
    const list: [number, number][] = [[p.x, p.y]];
    for (let q = goal; q !== start;) {
      q = from[q]!;
      if (q !== start) list.push([(q % w) + 0.5, Math.floor(q / w) + 0.5]);
    }
    list.push([tx, ty]);
    const out: [number, number][] = [];
    for (let i = 0; i < list.length - 1;) {
      let j = list.length - 1;
      while (j > i + 1 && !this.clear(...list[i]!, ...list[j]!)) j--;
      out.push(list[j]!);
      i = j;
    }
    return out;
  }

  private taken(x: number, y: number, me: Person): boolean {
    return this.people.some((p) => {
      if (p === me) return false;
      const [px, py] = p.path.at(-1) ?? [p.x, p.y];
      return Math.hypot(px - x, py - y) < 0.55;
    });
  }

  /** Wolne miejsce przed przedmiotem (albo za nim). */
  private front(k: number, me: Person, time: number, act: Act, side: 1 | -1 = 1): Stop | null {
    const i = this.room.items[k]!;
    const spots = edge(i, side).filter(([x, y]) => this.free(x, y)).map(([x, y]) => [x + 0.5, y + 0.5] as const).filter(([x, y]) => !this.taken(x, y, me));
    const c = pickOne(spots);
    if (!c) return null;
    const dir = (FACE[i.turn] + (side < 0 ? 4 : 0)) % 8;
    // podchodzi się blisko, ale każdy trochę inaczej
    const a = (dir * Math.PI) / 4;
    const [near, along] = [rnd(0.02, 0.14), rnd(-0.16, 0.16)];
    return { x: c[0] + Math.cos(a) * near - Math.sin(a) * along, y: c[1] + Math.sin(a) * near + Math.cos(a) * along, dir, time, act };
  }

  private person(sheet: string, guest: boolean): Person {
    const [x, y] = doorOf(this.room);
    return { sheet, guest, post: -1, slot: 0, x: x + 0.3, y: y + 0.5, turn: 0, path: [], pace: rnd(1.0, 1.45), now: 0, gone: Math.random() * 4, best: 1e9, slow: 0, wait: 0, act: 'stand', plan: [], leaving: false, carry: false, cart: null, till: -1, place: 0, paid: false };
  }

  private kinds(test: (i: Item) => boolean): number[] {
    return this.room.items.flatMap((i, k) => (this.ok[k] && test(i) ? [k] : []));
  }

  get guests(): number {
    return this.people.filter((p) => p.guest).length;
  }

  update(dt: number): void {
    if (!dt) return;
    const { sim, id, room } = this;
    const def = sim.def(id);
    const { stock } = sim.site(id);
    const type = sim.type(id);
    const shelves = def.pull ? this.kinds((i) => isShelf(i.kind) && (stock[i.kind as Product] ?? 0) > 0.1) : [];
    const tills = this.kinds((i) => i.kind === 'checkout');
    if (def.pull) {
      const sold = Object.values(sim.site(id).sales).reduce((a, q) => a + (q ?? 0), 0);
      const want = shelves.length && tills.length && sim.staff(id) ? Math.min(26, (room.w * room.d) / 7, 2 + 3.2 * Math.sqrt(sold)) : 1;
      this.spawn -= dt;
      if (this.guests < want && this.spawn <= 0) {
        this.spawn = rnd(0.7, 2.6);
        this.enter(shelves, type === 'carshop');
      }
    }
    const crew = this.people.filter((p) => !p.guest);
    const staff = type === 'farm' ? 0 : sim.staff(id); // na farmie ludzi prowadzi yard.ts
    const sheets = type === 'carshop' ? ['seller1', 'seller2'] : def.pull ? ['clerk1', 'clerk2'] : RURAL.includes(type) ? ['farmer1', 'farmer2'] : ['worker1', 'worker2'];
    while (crew.length < staff) {
      const p = this.person(sheets[crew.length % 2]!, false);
      crew.push(p);
      this.people.push(p);
    }
    for (const p of crew.slice(staff)) p.leaving = true;
    // w sklepie na zmianę: kasjer, wykładacz, kasjer, a przy pozostałych kasach klienci kasują się sami;
    // w restauracji i hotelu część załogi stoi przy kasie, a część w kuchni albo w pralni
    const manned = type in MACHINES ? tills.length : type === 'carshop' ? 1 : Math.ceil(staff / 2);
    const posts = [...tills.slice(0, manned).map((k) => [k, 0] as const), ...this.kinds((i) => isMachine(i.kind)).flatMap((k) => Array.from({ length: ITEMS[room.items[k]!.kind].crew }, (_, n) => [k, n] as const))];
    crew.slice(0, staff).forEach((p, n) => {
      const [post, slot] = posts[n] ?? [-1, 0];
      if (post === p.post && slot === p.slot) return;
      [p.post, p.slot, p.plan, p.wait, p.carry] = [post, slot, [], 0, false];
    });
    const busy = def.pull ? shelves.length > 0 : sim.site(id).running > 0.08;
    for (const p of [...this.people]) this.move(p, dt, shelves, tills, busy);
  }

  private enter(shelves: number[], cars: boolean): void {
    const p = this.person(`guest${1 + Math.floor(Math.random() * GUESTS)}`, true);
    p.pace *= 0.86; // klienci się nie spieszą
    if (this.taken(p.x, p.y, p)) return;
    this.people.push(p);
    const stands = this.kinds((i) => i.kind === 'trolleys');
    const cart = stands.length && Math.random() < 0.55 && this.people.filter((q) => q.cart || q.plan.some((s) => s.then === 'cart')).length < 9;
    if (cart) {
      const s = this.front(pickOne(stands)!, p, 0.7, 'work', 1) ?? this.front(stands[0]!, p, 0.7, 'work', -1);
      if (s) p.plan.push({ ...s, then: 'cart' });
    }
    // półki po drodze, od najbliższej
    const tour = [...shelves].sort(() => Math.random() - 0.5).slice(0, cart ? 3 + Math.floor(Math.random() * 3) : 1 + Math.floor(Math.random() * 3));
    let [x, y] = [p.x, p.y];
    while (tour.length) {
      const far = (k: number) => Math.hypot(this.room.items[k]!.x - x, this.room.items[k]!.y - y);
      const k = tour.sort((a, b) => far(a) - far(b)).shift()!;
      const s = this.front(k, p, rnd(1.2, cars ? 5 : 3), 'stand');
      if (!s) continue;
      p.plan.push(s);
      if (Math.random() < (cars ? 0.5 : 0.85)) p.plan.push({ ...s, time: rnd(0.9, 2), act: 'work', shelf: k });
      if (cars) {
        // auto ogląda się dookoła
        const [i, [w, d]] = [this.room.items[k]!, footprint(this.room.items[k]!)];
        for (const [cx, cy, dir] of [[i.x + w, i.y + d / 2 - 0.5, 4], [i.x - 1, i.y + d / 2 - 0.5, 0]] as const) if (Math.random() < 0.6 && this.free(Math.floor(cx), Math.floor(cy))) p.plan.push({ x: cx + 0.5, y: cy + 0.5, dir, time: rnd(1.5, 4), act: 'stand' });
      }
      [x, y] = [s.x, s.y];
    }
  }

  /** Miejsca w kolejce: pierwsze przy ladzie, następne wzdłuż przejścia. */
  private queue(k: number): [number, number][] {
    const i = this.room.items[k]!;
    const cells = edge(i, 1).filter(([x, y]) => this.free(x, y));
    const first = cells[cells.length - 1];
    if (!first) return [];
    const a = (FACE[i.turn] * Math.PI) / 4;
    const [bx, by] = [-Math.cos(a), -Math.sin(a)]; // od lady
    const [lx, ly] = [-Math.abs(by), -Math.abs(bx)]; // wzdłuż lady
    const out: [number, number][] = [[first[0] + 0.5 - bx * 0.1, first[1] + 0.5 - by * 0.1]];
    for (let n = 1; n < 5; n++) {
      const [x, y] = [out[0]![0] + lx * 0.95 * n + bx * 0.12 * n, out[0]![1] + ly * 0.95 * n + by * 0.12 * n];
      if (!this.free(Math.floor(x), Math.floor(y))) break;
      out.push([x, y]);
    }
    return out;
  }

  private move(p: Person, dt: number, shelves: number[], tills: number[], busy: boolean): void {
    if (p.cart) p.cart.turn += near(this.cartAim(p), p.cart.turn) * Math.min(1, dt * 5);
    if (p.path.length) return this.walk(p, dt);
    p.now = 0;
    if (p.till >= 0) return this.waitInLine(p, dt);
    const stop = p.plan[0];
    if (stop && Math.hypot(p.x - stop.x, p.y - stop.y) < 0.05) {
      p.act = stop.act === 'work' && !busy && !p.guest && !stop.chore ? 'stand' : stop.act;
      p.turn += near((stop.dir * Math.PI) / 4, p.turn) * Math.min(1, dt * 6);
      p.gone += dt;
      stop.time -= dt;
      if (stop.time > 0) return;
      if (p.guest && stop.act === 'work' && p.cart && !stop.then) p.cart.load++;
      if (stop.then === 'cart') p.cart = { turn: p.turn, load: 0 };
      else if (stop.then === 'uncart') p.cart = null;
      else if (stop.then === 'load') p.carry = true;
      else if (stop.then === 'drop') p.carry = false;
      if (stop.shelf !== undefined) p.guest ? this.shelves?.take(stop.shelf) : this.shelves?.put(stop.shelf);
      p.plan.shift();
      return;
    }
    p.act = 'stand';
    if ((p.wait -= dt) > 0) return;
    if (stop) {
      p.path = this.pathTo(stop.x, stop.y, p);
      if (!p.path.length) p.plan.shift();
      return;
    }
    if (p.guest && !p.paid && tills.length && shelves.length) {
      const size = (k: number) => this.people.filter((q) => q.till === k).length;
      const k = [...tills].sort((a, b) => size(a) - size(b) + (Math.random() - 0.5) * 0.4)[0]!;
      if (size(k) >= this.queue(k).length) p.wait = rnd(0.6, 1.5);
      else [p.till, p.place, p.wait] = [k, size(k), 0];
      return;
    }
    if (p.guest || p.leaving) {
      if (p.cart) {
        const k = pickOne(this.kinds((i) => i.kind === 'trolleys'));
        const s = k === undefined ? null : (this.front(k, p, 0.6, 'work', 1) ?? this.front(k, p, 0.6, 'work', -1));
        if (s) return void p.plan.push({ ...s, then: 'uncart' });
        p.cart = null;
      }
      const [dx, dy] = doorOf(this.room);
      if (Math.hypot(p.x - dx - 0.3, p.y - dy - 0.5) < 0.3) this.people.splice(this.people.indexOf(p), 1);
      else {
        p.path = this.pathTo(dx + 0.3, dy + 0.5, p);
        if (!p.path.length) this.people.splice(this.people.indexOf(p), 1);
      }
      return;
    }
    const jobs = p.post >= 0 ? this.atPost(p) : this.errand(p);
    if (jobs.length) p.plan.push(...jobs);
    else p.wait = 1;
  }

  private waitInLine(p: Person, dt: number): void {
    const ahead = this.people.filter((q) => q !== p && q.till === p.till);
    // luka przed nami: kolejka się przesuwa
    if (p.place > 0 && !ahead.some((q) => q.place === p.place - 1)) p.place--;
    const spots = this.queue(p.till);
    const at = spots[Math.min(p.place, spots.length - 1)];
    if (!at || !this.ok[p.till]) {
      p.till = -1;
      return;
    }
    if (Math.hypot(at[0] - p.x, at[1] - p.y) > 0.08) {
      p.path = this.pathTo(at[0], at[1], p);
      if (!p.path.length) [p.x, p.y] = at;
      return;
    }
    const first = p.place === 0;
    const till = this.room.items[p.till]!;
    const face = (FACE[till.turn] * Math.PI) / 4;
    const next = spots[p.place - 1];
    p.turn += near(first ? face : Math.atan2(next![1] - p.y, next![0] - p.x), p.turn) * Math.min(1, dt * 6);
    p.act = first ? 'work' : 'stand';
    p.gone += dt;
    if (first && (p.wait += dt) > 3 + (p.cart?.load ?? 0) * 0.5) [p.till, p.paid, p.wait] = [-1, true, 0];
    else if (!first) p.wait = 0;
  }

  protected walk(p: Person, dt: number): void {
    const [tx, ty] = p.path[0]!;
    const [ex, ey] = [tx - p.x, ty - p.y];
    const far = Math.hypot(ex, ey);
    const last = p.path.length === 1;
    const want = Math.atan2(ey, ex);
    const off = near(want, p.turn);
    p.turn += off * Math.min(1, dt * 7);
    // na zakręcie i przed celem zwalnia, a gdy ktoś idzie tuż przed nim, czeka
    let top = p.pace * (p.carry ? 0.85 : 1) * Math.max(0.35, 1 - Math.abs(off) * 0.45) * (last ? Math.min(1, 0.35 + far) : 1);
    // kto od sekundy się nie zbliża, przez chwilę przeciska się prosto do celu
    if (far < p.best - 0.04) [p.best, p.slow] = [far, Math.min(0, p.slow)];
    else if ((p.slow += dt) > 1) [p.best, p.slow] = [1e9, -1.5];
    const squeeze = p.slow < 0;
    if (squeeze) p.slow = Math.min(0, p.slow + dt);
    let [sx, sy] = [0, 0];
    let queue = false;
    for (const q of squeeze ? [] : this.people) {
      if (q === p || q.act === 'gone') continue;
      const [qx, qy] = [q.x - p.x, q.y - p.y];
      const gap = Math.hypot(qx, qy);
      if (gap > 0.7 || gap < 1e-4) continue;
      const ahead = (qx * Math.cos(want) + qy * Math.sin(want)) / gap;
      queue ||= ahead > 0.5 && q.path.length > 0 && Math.cos(near(q.turn, p.turn)) > 0.5;
      // mija z prawej strony
      const push = (0.7 - gap) * 1.6;
      sx += (-qx / gap) * push - Math.sin(want) * push * Math.max(0, ahead);
      sy += (-qy / gap) * push + Math.cos(want) * push * Math.max(0, ahead);
    }
    if (queue) top *= 0.45;
    // omijanie zawsze jest słabsze od kroku, a przy samym celu znika, więc tłum nikogo nie przytrzyma
    const most = p.now * 0.6 * (last ? Math.min(1, far / 0.8) : 1);
    const push = Math.hypot(sx, sy);
    if (push > most) [sx, sy] = [(sx / push) * most, (sy / push) * most];
    p.now += (top - p.now) * Math.min(1, dt * 5);
    const step = Math.min(far, p.now * dt);
    p.act = 'walk';
    p.gone += step;
    if (far <= Math.max(0.03, step)) {
      [p.x, p.y] = [tx, ty];
      p.path.shift();
      p.best = 1e9;
      return;
    }
    const [nx, ny] = [p.x + (ex / far) * step + sx * dt, p.y + (ey / far) * step + sy * dt];
    if (this.free(Math.floor(nx), Math.floor(ny))) {
      // odepchnięty musi nadal widzieć następny punkt drogi
      if ((sx || sy) && !this.clear(nx, ny, tx, ty) && this.clear(p.x, p.y, tx, ty)) [p.x, p.y] = [p.x + (ex / far) * step, p.y + (ey / far) * step];
      else [p.x, p.y] = [nx, ny];
    } else [p.x, p.y] = [p.x + (ex / far) * step, p.y + (ey / far) * step];
  }

  /** Wózek jedzie przodem, a przy półce staje wzdłuż niej, żeby nie wjechać w towar. */
  private cartAim(p: Person): number {
    if (p.path.length && (p.path.length > 1 || Math.hypot(p.path[0]![0] - p.x, p.path[0]![1] - p.y) > 0.9)) return p.turn;
    const stop = p.plan[0];
    const face = stop ? (stop.dir * Math.PI) / 4 : p.turn;
    if (p.till >= 0 && p.place > 0) return p.turn;
    const free = (a: number) => this.free(Math.floor(p.x + Math.cos(a) * 0.95), Math.floor(p.y + Math.sin(a) * 0.95));
    const sides = [face + Math.PI / 2, face - Math.PI / 2].sort((a, b) => Math.abs(near(a, p.cart!.turn)) - Math.abs(near(b, p.cart!.turn)));
    return sides.find(free) ?? p.turn;
  }

  /** Kasjer stoi za ladą, robotnik przy maszynie, a gotowy towar co jakiś czas odnosi na regał. */
  private atPost(p: Person): Stop[] {
    const i = this.room.items[p.post]!;
    const till = i.kind === 'checkout';
    const side = till ? -1 : 1;
    const cells = edge(i, side);
    // kasa stoi przy jednym końcu lady
    const want = till ? (i.turn === 0 || i.turn === 3 ? 1 : 0) : Math.min(cells.length - 1, p.slot * 2 + (cells.length > 2 && p.slot === 0 ? 1 : 0));
    const cell = [cells[want]!, ...cells].find(([x, y]) => this.free(x, y));
    if (!cell) return [];
    const stay: Stop = { x: cell[0] + 0.5, y: cell[1] + 0.5, dir: (FACE[i.turn] + (side < 0 ? 4 : 0)) % 8, time: rnd(6, 13), act: 'work' };
    if (till) return [stay];
    const racks = this.kinds((q) => isStore(q.kind));
    if (this.sim.site(this.id).running <= 0.08) {
      // bez drugiego zajęcia zostaje przy maszynie, więc nie może przy niej stać bezczynnie raz po raz
      const next = this.chore(p);
      return [{ ...stay, time: rnd(1.5, 4), act: 'work', chore: !next.length || Math.random() < 0.5 }, ...next];
    }
    const rack = racks.length ? this.front(pickOne(racks)!, p, rnd(1.2, 2), 'work') : null;
    return rack ? [{ ...stay, then: 'load' }, { ...rack, then: 'drop' }] : [stay];
  }

  /** Porządki, gdy nie ma czego robić: przegląd maszyn, układanie na regałach, przecieranie półek. */
  private chore(p: Person): Stop[] {
    const list = this.kinds((i) => isMachine(i.kind) || isStore(i.kind) || isShelf(i.kind));
    for (let n = 0; n < 4 && list.length; n++) {
      const s = this.front(pickOne(list)!, p, rnd(2, 5), 'work');
      if (s) return [{ ...s, chore: true }];
    }
    return [];
  }

  /** Noszenie towaru z regału do maszyny, gdy w zakładzie jest więcej ludzi niż stanowisk. */
  private haul(p: Person): Stop[] {
    const [racks, machines] = [this.kinds((i) => isStore(i.kind)), this.kinds((i) => isMachine(i.kind))];
    if (!racks.length || !machines.length || this.sim.site(this.id).running <= 0.08) return this.chore(p);
    const [from, to] = [this.front(pickOne(racks)!, p, rnd(1.2, 2.2), 'work'), this.front(pickOne(machines)!, p, rnd(2, 4), 'work')];
    return from && to ? [{ ...from, then: 'load' }, { ...to, then: 'drop' }] : this.chore(p);
  }

  /** Dokładanie towaru: karton z zaplecza albo z regału i na półkę, na której jest najmniej. */
  private errand(p: Person): Stop[] {
    const { sim, id, room } = this;
    const { stock } = sim.site(id);
    if (sim.type(id) === 'carshop') {
      // doradca podchodzi do klienta oglądającego auto
      const guest = pickOne(this.people.filter((q) => q.guest && !q.path.length && q.till < 0));
      const cars = this.kinds((i) => i.kind === 'car');
      const s = cars.length ? this.front(pickOne(cars)!, p, rnd(3, 6), Math.random() < 0.5 ? 'work' : 'stand') : null;
      if (guest) for (const a of [0, 2, 4, 6]) {
        const [x, y] = [guest.x + Math.cos((a * Math.PI) / 4) * 0.95, guest.y + Math.sin((a * Math.PI) / 4) * 0.95];
        if (this.free(Math.floor(x), Math.floor(y)) && !this.taken(x, y, p)) return [{ x, y, dir: (a + 4) % 8, time: rnd(3, 6), act: 'work' }];
      }
      return s ? [s] : [];
    }
    if (!sim.def(id).pull) return this.haul(p);
    const shelves = this.kinds((i) => isShelf(i.kind));
    const left = (k: number) => (stock[room.items[k]!.kind as Product] ?? 0) / Math.max(1, sim.capacity(id, room.items[k]!.kind as Product));
    const full = shelves.filter((k) => left(k) > 0.01).sort((a, b) => left(a) - left(b) + (Math.random() - 0.5) * 0.5);
    if (!full.length) return this.chore(p);
    const spot = this.front(full[0]!, p, rnd(3, 5.5), 'work');
    if (!spot) return [];
    const to: Stop = { ...spot, shelf: full[0]! };
    const racks = this.kinds((q) => isStore(q.kind));
    const rack = racks.length && (this.back < 0 || Math.random() < 0.35) ? this.front(pickOne(racks)!, p, rnd(1.2, 2.2), 'work') : null;
    const from: Stop | null = rack ?? (this.back < 0 ? null : { x: this.back + 0.5, y: 0.16, dir: 6, time: rnd(1.5, 4), act: 'gone' });
    return from ? [{ ...from, then: 'load' }, { ...to, then: 'drop' }] : [to];
  }
}
