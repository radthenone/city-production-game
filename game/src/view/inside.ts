// Widok wnętrza punktu: sala z obrazków z Blendera, klienci i obsługa. Rysowany w zwykłym canvasie 2D.
import { defOf, type Product, type Retail } from '../sim/config';
import { BACK, doorOf, edge, footprint, hasHalls, isDecor, isShelf, isStore, isYard, sectionOf, sections, STORE_DEPTH, type Item, type Room, type WallStyle } from '../sim/room';
import type { Works } from '../world/catalog';
import { Lift } from './lift';
import type { Sim } from '../sim/sim';
import { hash } from '../world/rng';
import { skin, storeArt, wallArt, type Box, type InsideArt } from './art';
import { Shelves } from './shelves';
import { Crowd, eighth, frameOf } from './crowd';
import { sorted } from './depth';
import { LANE, SIDE, Yard, type Plot, type Thing } from './yard';

export const CX = 48; // pół pola na ekranie
export const CY = 24;
export const sx = (x: number, y: number) => (x - y) * CX;
export const sy = (x: number, y: number) => (x + y) * CY;
export const WALL = 176; // wysokość ściany w pikselach
export const UP = WALL / 2.9; // metr w górę

/** Roślina na polu według towaru farmy. */
const FIELD: Partial<Record<Product, string>> = { grain: 'wheat', rye: 'rye', potato: 'potato', veg: 'veg', rawmilk: 'rawmilk', pigs: 'pigs', cattle: 'cattle', wool: 'wool' };
/** Napisy nad działami sklepu. */
const SIGNS: Partial<Record<Retail, string>> = { bread: 'PIECZYWO', milk: 'NABIAŁ', greens: 'WARZYWA', spuds: 'ZIEMNIAKI', soap: 'CHEMIA', tools: 'NARZĘDZIA', toys: 'ZABAWKI', bikes: 'ROWERY', tv: 'TELEWIZORY', agd: 'AGD', furniture: 'MEBLE',
  books: 'KSIĄŻKI', games: 'GRY', notes: 'PAPIERNICZE', scooters: 'HULAJNOGI', mopeds: 'SKUTERY', fitness: 'SIŁOWNIA', kayaks: 'KAJAKI', tents: 'NAMIOTY', meat: 'MIĘSO', ham: 'WĘDLINY', clothes: 'UBRANIA', shoes: 'BUTY' };

export interface Ghost {
  item: Item;
  moving: number; // numer przestawianego przedmiotu, -1 = nowy
  ok: boolean;
}

export class InsideView {
  zoom = 1;
  private x = 0; // punkt sali na środku kadru
  private y = 0;
  private floor: HTMLCanvasElement | null = null;
  private floorKey = '';
  private room!: Room;
  readonly crowd: Crowd;
  private readonly shelves: Shelves;
  /** Podwórze i pole; null = zwykła sala ze ścianami. */
  private readonly yard: Yard | null;
  private readonly halls: boolean;
  private readonly lift = new Lift();
  private lifting = false;
  private grass: HTMLCanvasElement | null = null;
  private walls: { side: 0 | 1; x: number; y: number; kind: string }[] = [];
  private clock = 0;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly art: InsideArt, private readonly sim: Sim, private readonly id: string) {
    const names = Object.keys(art.meta.sprites);
    this.shelves = new Shelves(sim, id, (p) => ['', ...names.filter((q) => q.startsWith(`${p}~`) && q.endsWith('_0') && art.has(q)).map((q) => q.slice(p.length, -2))]);
    this.crowd = new Crowd(sim, id, this.shelves);
    this.yard = isYard(sim.type(id)) ? new Yard(sim.type(id) !== 'farm') : null;
    this.halls = hasHalls(sim.type(id));
    this.load();
    this.fit();
    for (let i = 0; i < 500; i++) this.crowd.update(0.1); // sala od razu żyje
  }

  load(): void {
    this.room = this.sim.room(this.id);
    this.crowd.load(this.room);
    this.shelves.load(this.room);
    this.grass = null;
    this.walls = this.yard && !this.yard.barn ? [] : this.wallPlan();
    this.lifting = this.halls && this.lift.load(this.room);
  }

  update(dt: number): void {
    this.clock += dt;
    this.crowd.update(dt);
    this.shelves.update(dt);
    this.yard?.update(dt, this.room.w, this.room.d, this.plots(), this.room.items.flatMap((i) => (i.kind === 'slab' ? [[i.x + 1.5, i.y + 3.3] as [number, number]] : [])));
    if (this.lifting) this.lift.update(dt, this.sim.site(this.id).running > 0.08, (x, y) => this.crowd.people.some((p) => p.act !== 'gone' && Math.hypot(p.x - x, p.y - y) < 0.8));
  }

  /** Stan pól farmy: poziom daje kolejne pole, a każde ma własną uprawę i zasiew. */
  private plots(): (Plot | null)[] {
    const { sim, id } = this;
    const st = sim.site(id);
    const { recipes } = sim.def(id);
    return [0, 1, 2].map((k) => (k < st.level && recipes?.[k] ? { crop: FIELD[recipes[k].out] ?? 'wheat', busy: st.runs[k]! > 0.08, young: st.sown[k]! > sim.state.day } : null));
  }

  /** Co wisi na każdym metrze ścian. */
  private wallPlan(): { side: 0 | 1; x: number; y: number; kind: string }[] {
    const b = this.room.gap === undefined ? 0 : BACK;
    const { w, d } = this.room;
    const door = doorOf(this.room)[1];
    const shop = !!this.sim.def(this.id).pull;
    const tall = new Set(this.room.items.flatMap((i) => (i.y === 0 && !isDecor(i.kind) ? Array.from({ length: footprint(i)[0] }, (_, n) => i.x + n) : [])));
    const back = shop
      ? (x: number) => (tall.has(x) ? 'plain' : (['plain', 'board', 'plain', 'clock', 'plain', 'safety', 'plain', 'plain', 'board', 'plain'][x % 10]!))
      : (x: number) => ['window', 'window', 'pipes', 'window', 'window', tall.has(x) ? 'plain' : 'board', 'window', 'window', 'safety', 'window', 'window', 'clock'][x % 12]!;
    return [
      ...Array.from({ length: w }, (_, x) => ({ side: 0 as const, x, y: 0, kind: x === this.crowd.back ? 'back' : x === w - 1 && !shop ? 'plain' : back(x) })),
      ...Array.from({ length: d }, (_, y) => ({ side: 1 as const, x: 0, y: y + 1, kind: y === door ? 'door' : shop && y < b ? (y === 1 ? 'safety' : 'plain') : shop ? `glass${(d - y + 1) % 3}` : y % 4 === 3 ? 'safety' : 'window' })),
    ];
  }

  /** Cała sala w kadrze. */
  fit(): void {
    const { w, d } = this.room;
    if (this.yard) {
      // w kadrze podwórze i pola, które już pracują
      const { clientWidth: cw, clientHeight: ch } = this.canvas;
      const { level } = this.sim.site(this.id);
      const [x0, x1, y1] = [level > 2 ? Math.min(0, w - SIDE) : 0, w + SIDE + LANE, level > 1 ? Yard.deep : SIDE];
      const [left, right, top, bottom] = [sx(x0, level > 2 ? y1 : d), sx(x1, -3), -330, sy(x1, y1)];
      this.zoom = Math.min(1.2, Math.max(cw < 700 ? 0.34 : 0.3, Math.min(cw / (right - left + 80), ch / (bottom - top + 40))));
      [this.x, this.y] = [(left + right) / 2, (top + bottom) / 2];
      if (cw < 700) [this.x, this.y] = [sx(w - 1, d / 2), sy(w - 1, d / 2) - 40];
      return;
    }
    const { clientWidth: cw, clientHeight: ch } = this.canvas;
    this.zoom = Math.min(1.5, Math.max(this.halls ? 0.27 : 0.2, Math.min(cw / ((w + d) * CX + 60), ch / ((w + d) * CY + WALL + 70))));
    [this.x, this.y] = [((w - d) * CX) / 2, ((w + d) * CY - WALL) / 2];
  }

  pan(dx: number, dy: number): void {
    const { w, d } = this.room;
    const [more, deep] = this.yard ? [Yard.reach, Yard.deep] : [0, d];
    this.x = Math.min((w + more) * CX, Math.max(-deep * CX, this.x - dx / this.zoom));
    this.y = Math.min((w + more + deep) * CY, Math.max(-WALL * (more ? 2 : 1), this.y - dy / this.zoom));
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
    return list.find(({ i }) => this.art.solid(this.look(i, 0), x - sx(i.x, i.y), y - sy(i.x, i.y)))?.k ?? -1;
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
    if (this.halls) this.zones(g);
    if (this.room.gap !== undefined) this.backroom(g);
    if (!this.yard) this.light(g);
    this.floorKey = key;
    return (this.floor = c);
  }

  /** Zaplecze sklepu ma beton i chłodniejsze światło niż sala. */
  private backroom(g: CanvasRenderingContext2D): void {
    const { w } = this.room;
    g.save();
    this.poly(g, 0, 0, w, BACK - 0.06);
    g.clip();
    for (let y = 0; y < BACK; y += 2) for (let x = 0; x < w; x += 2) this.art.draw(g, this.art.meta.sprites.floor_concrete!, sx(x, y), sy(x, y));
    g.fillStyle = '#3f4a5430';
    g.fillRect(-BACK * CX, 0, (w + BACK) * CX, (w + BACK) * CY);
    g.restore();
    this.poly(g, 0, 1.04, w, 0.07);
    g.fillStyle = '#e9b92cd9';
    g.fill();
  }

  /** Niska ścianka działowa z przejściem: towar na zapleczu widać nad nią. */
  private partition(g: CanvasRenderingContext2D, things: Thing[], wall: WallStyle): void {
    const { w, gap } = this.room;
    if (gap === undefined) return;
    const [front, top, end] = wall === 'firm' ? [this.sim.me.color, '#f1eee8', '#00000033'] : ({ plaster: ['#e4dfd5', '#f6f3ec', '#bdb6a9'], wood: ['#b98d5f', '#d3ab7c', '#8d683f'], brick: ['#a9644c', '#c9866c', '#7d4634'], steel: ['#aab3b8', '#cfd6d9', '#848d93'] } as const)[wall];
    const high = 1.15 * UP;
    const [y0, y1] = [BACK - 0.16, BACK - 0.02];
    const side = (pts: [number, number, number][], color: string) => {
      g.beginPath();
      for (const [x, y, z] of pts) g.lineTo(sx(x, y), sy(x, y) - z);
      g.closePath();
      g.fillStyle = color;
      g.fill();
    };
    for (let x = 0; x < w; x++) {
      if (x === gap || x === gap + 1) continue;
      things.push({ x0: x, y0, x1: x + 1, y1, draw: () => {
        side([[x, y1, 0], [x + 1.01, y1, 0], [x + 1.01, y1, high], [x, y1, high]], front);
        side([[x, y1, 0], [x + 1.01, y1, 0], [x + 1.01, y1, 7], [x, y1, 7]], '#00000026');
        side([[x, y0, high], [x + 1.01, y0, high], [x + 1.01, y1, high], [x, y1, high]], top);
        if (x + 1 !== gap && x + 1 !== w) return;
        side([[x + 1, y0, 0], [x + 1, y1, 0], [x + 1, y1, high], [x + 1, y0, high]], front);
        side([[x + 1, y0, 0], [x + 1, y1, 0], [x + 1, y1, high], [x + 1, y0, high]], end);
      } });
    }
  }

  /** Zbiory na płytach magazynowych: tyle skrzyń i snopków, ile towaru naprawdę czeka na farmie. */
  private loads(things: Thing[], skip: number): void {
    const { sim, id, room, art } = this;
    const slabs = room.items.filter((i, n) => i.kind === 'slab' && n !== skip);
    const st = sim.site(id);
    const crops = [...new Set((sim.def(id).recipes ?? []).slice(0, st.level).map((q) => q.out))];
    const share = (9 * slabs.length) / Math.max(1, crops.length);
    const list = crops.flatMap((p) => {
      const have = st.stock[p] ?? 0;
      return Array<string>(have < 0.5 ? 0 : Math.max(1, Math.round(share * Math.min(1, have / sim.capacity(id, p))))).fill(`load_${p}_0`);
    });
    list.slice(0, 9 * slabs.length).forEach((name, n) => {
      // po równo na wszystkie płyty
      const slab = slabs[n % slabs.length]!;
      const cell = Math.floor(n / slabs.length);
      const [x, y] = [slab.x + 0.02 + (cell % 3) * 0.98, slab.y + 0.02 + Math.floor(cell / 3) * 0.98];
      const b = art.meta.sprites[name];
      if (b) things.push({ x0: x, y0: y, x1: x + 0.96, y1: y + 0.96, draw: () => art.draw(this.canvas.getContext('2d')!, b, sx(x, y), sy(x, y) - 4) });
    });
  }

  /** Hala magazynowa ma beton i żółte linie, a przed nią każda linia produkcyjna ma swój odcinek. */
  private zones(g: CanvasRenderingContext2D): void {
    const { w, d } = this.room;
    const { sprites } = this.art.meta;
    g.save();
    g.beginPath();
    for (const [x, y] of [[0, 0], [w, 0], [w, STORE_DEPTH], [0, STORE_DEPTH]] as const) g.lineTo(sx(x, y), sy(x, y));
    g.clip();
    for (let y = 0; y < STORE_DEPTH; y += 2) for (let x = 0; x < w; x += 2) this.art.draw(g, sprites.floor_concrete!, sx(x, y), sy(x, y));
    g.fillStyle = '#3f4a5424';
    g.fillRect(-d * CX, 0, (w + d) * CX, (w + d) * CY);
    g.restore();
    const line = (x: number, y: number, a: number, b: number, color: string) => {
      this.poly(g, x, y, a, b);
      g.fillStyle = color;
      g.fill();
    };
    const yellow = '#e9b92cd9';
    line(0, STORE_DEPTH - 0.09, w, 0.18, yellow);
    line(0, 1.04, w, 0.07, yellow);
    line(0, 2.9, w, 0.07, yellow);
    for (let x = 0.5; x < w - 0.6; x += 1.6) line(x, 1.97, 0.8, 0.07, '#f4f1e6b8');
    const type = this.sim.type(this.id) as Works;
    const { level } = this.sim.site(this.id);
    const at = sections(type).slice(0, level);
    at.forEach((x0, k) => {
      const x1 = at[k + 1] ?? w;
      if (k) line(x0 - 0.05, STORE_DEPTH, 0.1, d - STORE_DEPTH, '#f4f1e6b0');
      g.save();
      const [x, y] = [x0 + (x1 - x0) * 0.4, d - 0.55];
      g.transform(1, 0.5, -1, 0.5, sx(x, y), sy(x, y));
      g.textAlign = 'center';
      g.font = "700 46px 'Barlow Condensed', Barlow, sans-serif";
      g.fillStyle = '#20191a40';
      g.fillText(`LINIA ${k + 1}`, 2, 18);
      g.fillStyle = '#f4f1e6d9';
      g.fillText(`LINIA ${k + 1}`, 0, 16);
      g.restore();
    });
  }

  /** Światło na podłodze: cień pod ścianami, plamy pod lampami i słońce wpadające przez witrynę. */
  private light(g: CanvasRenderingContext2D): void {
    const { w, d } = this.room;
    const shop = !!this.sim.def(this.id).pull;
    g.save();
    g.globalCompositeOperation = 'multiply';
    const shade = (x0: number, y0: number, x1: number, y1: number, from: string) => {
      const f = g.createLinearGradient(sx(x0, y0), sy(x0, y0), sx(x1, y1), sy(x1, y1));
      f.addColorStop(0, from);
      f.addColorStop(1, '#ffffff');
      g.fillStyle = f;
      g.fillRect(-d * CX, 0, (w + d) * CX, (w + d) * CY);
    };
    g.fillStyle = '#f7f4ef';
    g.fillRect(-d * CX, 0, (w + d) * CX, (w + d) * CY);
    // kierunek dobrany tak, żeby na ekranie cień szedł prostopadle do ściany
    shade(0, 0, 0.6 * 2.2, 2.2, '#a39c92');
    if (!shop) shade(0, 0, 1.8, 0.6 * 1.8, '#a8a299');
    g.globalCompositeOperation = 'soft-light';
    for (let y = 2; y < d; y += 4) for (let x = 2; x < w + 1; x += 4) {
      const r = 2.7 * CX;
      const f = g.createRadialGradient(0, 0, 0, 0, 0, r);
      f.addColorStop(0, 'rgba(255,250,238,.55)');
      f.addColorStop(1, 'rgba(255,248,230,0)');
      g.save();
      g.translate(sx(x, y), sy(x, y));
      g.scale(1, 0.5);
      g.fillStyle = f;
      g.fillRect(-r, -r, 2 * r, 2 * r);
      g.restore();
    }
    if (shop) {
      // słońce z ulicy
      for (let y = this.room.gap === undefined ? 0 : BACK; y < d; y++) {
        const f = g.createLinearGradient(sx(0, y), sy(0, y), sx(3.4, y + 1.2), sy(3.4, y + 1.2));
        f.addColorStop(0, 'rgba(255,244,214,.85)');
        f.addColorStop(1, 'rgba(255,244,214,0)');
        g.fillStyle = f;
        g.beginPath();
        for (const [a, b] of [[0, y + 0.06], [3.4, y + 1.26], [3.4, y + 2.1], [0, y + 0.92]] as const) g.lineTo(sx(a, b), sy(a, b));
        g.fill();
      }
    }
    g.restore();
  }

  /** Tablice pod dachem między magazynem a produkcją. */
  private boards(g: CanvasRenderingContext2D): void {
    const at = sections(this.sim.type(this.id) as Works).slice(0, this.sim.site(this.id).level);
    at.forEach((x0, k) => {
      const x = (x0 + (at[k + 1] ?? this.room.w)) / 2;
      g.save();
      g.transform(1, 0.5, 0, 1, sx(x, STORE_DEPTH - 0.6), sy(x, STORE_DEPTH - 0.6) - 2.75 * UP);
      g.fillStyle = '#2c3136';
      for (const q of [-46, 44]) g.fillRect(q, -44, 2, 30);
      g.fillStyle = this.sim.me.color;
      g.fillRect(-62, -15, 124, 30);
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.font = "600 22px 'Barlow Condensed', Barlow, sans-serif";
      g.fillText(`MAGAZYN ${k + 1}`, 0, 8);
      g.restore();
    });
  }

  /**
   * Towar na regale albo palecie w magazynie: każda linia trzyma w swoim odcinku surowce i to, co robi, a na paletach
   * z przodu czeka gotowy towar. Zapełnienie to 0, 0,5 albo 1.
   */
  private stored(i: Item): { p: Product; part: number } | null {
    const { sim, id, room } = this;
    const def = sim.def(id);
    const type = sim.type(id) as Works;
    const pool = (q: Item): Product[] => {
      if (def.pull && !this.halls) return def.accepts;
      const recipe = def.recipes![Math.min(sectionOf(type, q), sim.site(id).level - 1)]!;
      return this.halls && q.y >= STORE_DEPTH ? [recipe.out] : [...(Object.keys(recipe.in) as Product[]), recipe.out];
    };
    const good = new Map<Item, Product>();
    const seen = new Map<string, number>();
    for (const q of room.items) if (isStore(q.kind)) {
      const goods = pool(q);
      const key = goods.join() + q.kind;
      const n = seen.get(key) ?? 0;
      seen.set(key, n + 1);
      good.set(q, goods[n % goods.length]!);
    }
    const p = good.get(i);
    if (!p) return null;
    const all = [...good].filter(([, q]) => q === p).map(([q]) => q);
    const part = (sim.site(id).stock[p] ?? 0) / Math.max(1, sim.capacity(id, p));
    // zapełniają się po kolei, ale nie od rogu, tylko rozrzucone po całej hali
    const n = (all.indexOf(i) * 5 + (all.length % 5 ? 0 : Math.floor(all.indexOf(i) / Math.max(1, all.length / 5)))) % all.length;
    const steps = part < 0.004 ? 0 : Math.max(1, Math.ceil(Math.min(1, part * 1.25) * 2 * all.length));
    return { p, part: Math.min(2, Math.floor(steps / all.length) + (n < steps % all.length ? 1 : 0)) / 2 };
  }

  /** Obrazek przedmiotu: półka według zapasu, a maszyna według klatki ruchu. */
  private look(i: Item, n: number): Box {
    const { sprites } = this.art.meta;
    const type = this.sim.type(this.id);
    if (i.kind === 'car') {
      // na podestach stoją modele, które naprawdę są w magazynie
      const { owner } = this.sim.site(this.id);
      const cars = this.sim.kindsAt(this.id, 'car').filter(([, q]) => q > 0.05).sort((a, b) => b[1] - a[1]);
      const nth = this.room.items.filter((q) => q.kind === 'car').indexOf(i);
      const form = cars.length ? this.sim.design(owner, cars[Math.max(0, nth) % cars.length]![0])?.form : null;
      return (form && sprites[`car_${form}_${i.turn}`]) || sprites[`car_${i.turn}`]!;
    }
    const pick = (name: string, tail: string) => sprites[`${name}_${i.turn}${tail}`] ?? sprites[`${name}_${i.turn & 1}${tail}`] ?? sprites[`${name}_0${tail}`];
    if (isStore(i.kind) && i.kind !== 'slab') {
      const s = this.stored(i);
      const name = s ? storeArt(this.art.has, i.kind as 'rack' | 'pallet', s.p) : i.kind;
      const part = s && n >= 0 ? s.part : 1;
      return pick(name, part >= 1 ? '' : part > 0 ? '.half' : '.empty') ?? pick(name, '')!;
    }
    const name = skin(i.kind, type);
    const base = `${name}_${i.turn}`;
    if (isShelf(i.kind)) {
      const k = this.room.items.indexOf(i);
      if (n < 0 || k < 0) return sprites[base]!;
      const part = this.shelves.part(k);
      const set = this.shelves.set(k);
      // pusta półka wygląda tak samo, cokolwiek na niej leżało
      if (!part) return sprites[`${base}.empty`] ?? sprites[base]!;
      const tail = part > 1 ? '' : '.half';
      return sprites[`${name}${set}_${i.turn}${tail}`] ?? sprites[`${base}${tail}`] ?? sprites[base]!;
    }
    if (i.kind === 'pen') {
      // w kojcu stoi to samo stado, co na pastwisku tej części obory
      const st = this.sim.site(this.id);
      const out = defOf('ranch', st.lines[Math.min(sectionOf('ranch', i), st.level - 1)]).recipe!.out;
      const f = Math.floor(this.clock * 1.1 + Math.max(0, n) * 1.7) % 4;
      return sprites[`pen_${out}_${i.turn}${f ? `.${f}` : ''}`] ?? sprites[`pen_${out}_${i.turn}`] ?? sprites.pen_0!;
    }
    const f = this.sim.site(this.id).running > 0.08 || i.kind === 'milking' ? Math.floor(this.clock * (i.kind === 'milking' ? 1.4 : 5) + n * 1.7) % 4 : 0;
    return (f && sprites[`${base}.${f}`]) || sprites[base] || sprites[`${skin(i.kind, type)}_0`]!;
  }

  /** Trawa dookoła podwórza i pola, z plamami, żeby nie było widać powtórzeń. */
  private meadow(g: CanvasRenderingContext2D, yard: Yard): void {
    const { w } = this.room;
    const [x0, y0, x1, y1] = [-16, -20, w + Yard.reach + 16, Yard.deep + 14];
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
      for (let i = 0; i < 110; i++) {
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
    // droga z podwórza między pola
    g.fillStyle = '#a3906bcc';
    this.poly(g, w + 0.05, -1, LANE - 0.2, yard.fields[1]!.plot ? 2 * SIDE + 1 : SIDE + 1);
    g.fill();
    this.poly(g, w - SIDE - 1, SIDE - 0.9, SIDE + 1.05, 0.8);
    g.fill();
    // ziemia dookoła zagonów, a zamknięte pola to łąka z napisem
    yard.fields.forEach((f, k) => {
      const [x, y] = f.at(w);
      if (f.plot && yard.barn) {
        this.poly(g, x, y, SIDE, SIDE);
        g.fillStyle = '#7fa53a4d';
        g.fill();
        // wydeptane przy bramie i poidle
        for (const [a, b, r] of [[9, 1.4, 1.7], [1.2, 6, 1.5]] as const) {
          const f0 = g.createRadialGradient(0, 0, 0, 0, 0, r * CX);
          f0.addColorStop(0, '#8a6b41a6');
          f0.addColorStop(1, '#8a6b4100');
          g.save();
          g.translate(sx(x + a, y + b), sy(x + a, y + b));
          g.scale(1, 0.5);
          g.fillStyle = f0;
          g.fillRect(-r * CX, -r * CX, 2 * r * CX, 2 * r * CX);
          g.restore();
        }
        return;
      }
      if (f.plot) {
        this.poly(g, x - 0.2, y - 0.2, SIDE + 0.4, SIDE + 0.4);
        g.fillStyle = '#5e4a31';
        g.fill();
        return;
      }
      this.poly(g, x, y, SIDE, SIDE);
      g.fillStyle = '#5f7d2f55';
      g.fill();
      g.save();
      g.transform(1, 0.5, -1, 0.5, sx(x + SIDE / 2, y + SIDE / 2), sy(x + SIDE / 2, y + SIDE / 2));
      g.textAlign = 'center';
      g.fillStyle = '#f4f0dcd9';
      g.font = "600 62px 'Barlow Condensed', Barlow, sans-serif";
      g.fillText(`${yard.barn ? 'Pastwisko' : 'Pole'} ${k + 1}`, 0, -6);
      g.font = '500 34px Barlow, sans-serif';
      g.fillText(`od poziomu ${k + 1}`, 0, 40);
      g.restore();
    });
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
    const wall = (s: 0 | 1, x: number, y: number, kind: string) => art.draw(g, wallArt(art.meta.sprites, look.wall, s, kind), sx(x, y), sy(x, y));
    const door = doorOf(room)[1];
    for (const q of this.walls) wall(q.side, q.x, q.y, q.kind);
    if (!this.yard) {
      if (this.sim.def(this.id).pull) this.haze(g);
      if (room.gap === undefined) this.signs(g, 0, 2.42);
    }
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
        art.draw(g, this.look(i, n), sx(i.x, i.y), sy(i.x, i.y));
        g.globalAlpha = 1;
      } });
    };
    room.items.forEach((i, n) => {
      if (o.ghost?.moving === n) return;
      // po płycie się chodzi, więc leży pod wszystkim innym
      if (i.kind === 'slab') art.draw(g, this.look(i, n), sx(i.x, i.y), sy(i.x, i.y));
      else put(i, 1, n);
    });
    this.loads(things, o.ghost?.moving ?? -1);
    this.partition(g, things, look.wall);
    if (o.ghost) put(o.ghost.item, 0.8, -1);
    if (this.yard) {
      const at = (name: string, x: number, y: number, alpha = 1) => {
        const b = art.meta.sprites[name];
        if (!b) return;
        g.globalAlpha = alpha;
        art.draw(g, b, sx(x, y), sy(x, y));
        g.globalAlpha = 1;
      };
      this.yard.buildings(w, d, door, at, things);
      this.yard.work(w, this.sim.staff(this.id), at, things, (p) => {
        const m = art.meta.people[p.sheet]!;
        const q = p.size ?? 0.15;
        things.push({ x0: p.x - q, y0: p.y - q, x1: p.x + q, y1: p.y + q, draw: () => art.draw(g, m.frames[p.dir * m.cols + frameOf(m, p)]!, sx(p.x, p.y), sy(p.x, p.y)) });
      });
    }
    const cab = art.meta.people.lift_sheet;
    if (this.lifting && cab) {
      const { x, y, turn, loaded } = this.lift;
      const dir = eighth(turn);
      things.push({ x0: x - 0.6, y0: y - 0.6, x1: x + 0.6, y1: y + 0.6, draw: () => art.draw(g, cab.frames[dir * cab.cols + (loaded ? 1 : 0)]!, sx(x, y), sy(x, y)) });
    }
    const carts = art.meta.people.cart_sheet;
    for (const p of this.crowd.people) {
      if (p.act === 'gone') continue;
      const m = art.meta.people[p.sheet]!;
      const f = frameOf(m, { act: p.act, gone: p.gone, hold: p.carry || (!!p.cart && p.act === 'walk') });
      const { x, y } = p;
      const dir = eighth(p.turn);
      things.push({ x0: x - 0.15, y0: y - 0.15, x1: x + 0.15, y1: y + 0.15, draw: () => art.draw(g, m.frames[dir * m.cols + f]!, sx(x, y), sy(x, y)) });
      if (!p.cart || !carts) continue;
      const c = eighth(p.cart.turn);
      const [ax, ay] = [Math.cos((c * Math.PI) / 4), Math.sin((c * Math.PI) / 4)];
      const [cx, cy] = [x + ax * 0.82, y + ay * 0.82];
      const load = p.cart.load ? 1 : 0;
      things.push({ x0: cx - 0.2 - Math.abs(ax) * 0.2, y0: cy - 0.2 - Math.abs(ay) * 0.2, x1: cx + 0.2 + Math.abs(ax) * 0.2, y1: cy + 0.2 + Math.abs(ay) * 0.2, draw: () => art.draw(g, carts.frames[c * carts.cols + load]!, sx(cx, cy), sy(cx, cy)) });
    }
    for (const t of sorted(things)) t.draw();
    if (this.halls) this.boards(g);
    if (room.gap !== undefined) this.signs(g, BACK, 2.2);
    this.tags(g, o.blocked, o.ghost);
  }

  /** Ulica za szybą jest jaśniejsza i bledsza niż wnętrze. */
  private haze(g: CanvasRenderingContext2D): void {
    const { d } = this.room;
    const door = doorOf(this.room)[1];
    const f = g.createLinearGradient(0, 0, 0, -2.5 * UP);
    f.addColorStop(0, 'rgba(236,243,247,.2)');
    f.addColorStop(1, 'rgba(236,243,247,.52)');
    g.save();
    g.transform(1, -0.5, 0, 1, sx(0, d), sy(0, d));
    g.fillStyle = f;
    // metr przed drzwiami, a potem reszta witryny
    for (const [a, b] of [[0, d - door - 1], [d - door, d]] as const) g.fillRect(a * CX, -2.55 * UP, (b - a) * CX, 2.43 * UP);
    g.restore();
  }

  /** Szyldy działów: na ścianie nad regałami i zawieszone nad wyspami. */
  private signs(g: CanvasRenderingContext2D, row: number, high: number): void {
    const { color } = this.sim.me;
    const done = new Set<Item>();
    for (const i of this.room.items) {
      const text = isShelf(i.kind) ? SIGNS[i.kind] : undefined;
      if (!text || done.has(i) || i.y !== row || i.turn) continue;
      // kilka takich samych regałów obok siebie ma jeden szyld
      let end = i.x + footprint(i)[0];
      for (let q = this.room.items.find((j) => j.kind === i.kind && !j.turn && j.y === row && j.x === end); q; q = this.room.items.find((j) => j.kind === i.kind && !j.turn && j.y === row && j.x === end)) {
        done.add(q);
        end += footprint(q)[0];
      }
      const mid = (i.x + end) / 2;
      g.save();
      g.transform(1, 0.5, 0, 1, sx(mid, row), sy(mid, row) - high * UP);
      g.font = "600 21px 'Barlow Condensed', Barlow, sans-serif";
      const half = g.measureText(text).width / 2 + 10;
      g.fillStyle = '#0000002e';
      g.fillRect(-half + 3, -14, half * 2, 30);
      g.fillStyle = color;
      g.fillRect(-half, -17, half * 2, 30);
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.fillText(text, 0, 5);
      g.restore();
    }
  }

  /** Wykrzyknik nad pustą półką (żółty) i nad zastawionym sprzętem (czerwony). */
  private tags(g: CanvasRenderingContext2D, blocked: boolean[], ghost: Ghost | null): void {
    const { sim, id, room } = this;
    const st = sim.site(id);
    const z = 1 / Math.max(0.55, Math.min(1.3, this.zoom));
    room.items.forEach((i, n) => {
      if (ghost?.moving === n) return;
      const [w, d] = footprint(i);
      const b = this.look(i, 0);
      const [x, y] = [sx(i.x + w / 2, i.y + d / 2), sy(i.x, i.y) + b[6] - 6];
      const p = isShelf(i.kind) ? (i.kind as Retail) : null;
      const part = p ? (st.stock[p] ?? 0) / sim.capacity(id, p) : 1;
      // sam wykrzyknik, jeden na wszystkie regały z tym samym towarem; pełny opis jest w panelu obok
      const sold = !this.halls || sim.def(id).makes!.includes(p as Product); // w hali ekspozycja innej linii nie jest błędem
      const bad = blocked[n] || (p && sold && part < 0.004 && room.items.findIndex((q) => q.kind === i.kind) === n);
      if (!bad) return;
      const r = 11 * z;
      g.beginPath();
      g.arc(x, y - r, r, 0, Math.PI * 2);
      g.fillStyle = blocked[n] ? '#b3261e' : '#e8b23a';
      g.fill();
      g.lineWidth = 2 * z;
      g.strokeStyle = '#ffffff';
      g.stroke();
      g.font = `700 ${15 * z}px Barlow, sans-serif`;
      g.fillStyle = blocked[n] ? '#fff' : '#20191a';
      g.textAlign = 'center';
      g.fillText('!', x, y - r + 5.300 * z);
    });
  }
}
