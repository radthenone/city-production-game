// Symulacja gospodarki i transportu. Nie zna WebGL ani DOM, więc da się ją testować.
import {
  CITY_ROLE, DAY_SECONDS, DAYS_PER_MONTH, IMPORT_MARKUP, IMPORTS, LEVELS, LOAD_SPEED, LOAN_MAX, LOAN_RATE, LOAN_STEP, PRODUCTS, PRODUCT_IDS, RETAIL,
  RETAIL_IDS, SITES, START_MONEY, STORE_PER_LEVEL, VEHICLES, type Product, type Retail, type SiteDef, type VehicleKind,
} from './config';
import { CITIES, type SiteType } from '../world/catalog';
import type { City, MapData, Place } from '../world/gen';
import type { Path, Pose } from '../world/route';
import { Network } from './network';

export type Phase = 'toPickup' | 'loading' | 'toDropoff' | 'unloading';
export interface Vehicle {
  id: number;
  kind: VehicleKind;
  from: string;
  to: string;
  product: Product;
  cargo: number;
  phase: Phase;
  s: number; // przebyta droga na bieżącej trasie
  wait: number;
  blocked: number;
  moving: boolean;
}
export interface SiteState {
  owned: boolean;
  level: number;
  stock: Partial<Record<Product, number>>;
  running: number; // 0..1, wygładzone wykorzystanie mocy
}
export type LedgerKey = 'shop' | 'export' | 'import' | 'upkeep' | 'vehicles' | 'interest' | 'invest';
export type Ledger = Record<LedgerKey, number>;
export interface Market {
  price: number;
  rival: number;
  share: number;
}
export interface CityState {
  population: number;
  market: Record<Retail, Market>;
}
export interface State {
  version: 2;
  world: number; // numer świata: z niego powstaje cała mapa
  day: number;
  money: number;
  loan: number;
  cities: CityState[];
  sites: Record<string, SiteState>;
  vehicles: Vehicle[];
  nextId: number;
  exportMod: Record<Product, number>;
  month: Ledger;
  lastMonth: Ledger;
  history: number[]; // wartość firmy na koniec miesiąca
  redMonths: number;
  bankrupt: boolean;
  sold: Record<Retail | 'export', number>;
  goals: string[];
  seed: number;
}
export type Notice = { text: string; tone: 'good' | 'bad' | 'info' };
export interface Route {
  from: string;
  to: string;
  product: Product;
}

const emptyLedger = (): Ledger => ({ shop: 0, export: 0, import: 0, upkeep: 0, vehicles: 0, interest: 0, invest: 0 });

export function newState(map: MapData): State {
  const market = () => Object.fromEntries(RETAIL_IDS.map((p) => [p, { price: RETAIL[p].ref, rival: RETAIL[p].ref, share: 0 }])) as Record<Retail, Market>;
  return {
    version: 2, world: map.seed, day: 0, money: START_MONEY, loan: 0,
    cities: map.cities.map((c) => ({ population: CITIES[c.kind].population, market: market() })),
    sites: Object.fromEntries(map.places.map((p) => [p.id, { owned: false, level: 1, stock: {}, running: 0 }])),
    vehicles: [], nextId: 1, exportMod: Object.fromEntries(PRODUCT_IDS.map((p) => [p, 1])) as Record<Product, number>,
    month: emptyLedger(), lastMonth: emptyLedger(), history: [], redMonths: 0, bankrupt: false,
    sold: { bread: 0, furniture: 0, tools: 0, export: 0 }, goals: [], seed: map.seed ^ 0x5bd1e995,
  };
}

export interface Goal {
  id: string;
  text: string;
  reward: number;
  done: (sim: Sim) => boolean;
}
export const GOALS: Goal[] = [
  { id: 'buy', text: 'Kup farmę i młyn', reward: 0, done: (s) => s.owns('farm') && s.owns('mill') },
  { id: 'route', text: 'Wyślij auto ze zbożem do młyna', reward: 5_000, done: (s) => s.state.vehicles.some((v) => v.product === 'grain' && s.type(v.to) === 'mill') },
  { id: 'store', text: 'Otwórz dom handlowy i dowieź pieczywo', reward: 10_000, done: (s) => s.state.sold.bread > 0 },
  { id: 'bread', text: 'Sprzedaj 100 ton pieczywa', reward: 25_000, done: (s) => s.state.sold.bread >= 100 },
  { id: 'train', text: 'Kup pierwszy pociąg', reward: 20_000, done: (s) => s.state.vehicles.some((v) => VEHICLES[v.kind].rail) },
  { id: 'export', text: 'Wyeksportuj towar za 100 000 zł', reward: 20_000, done: (s) => s.state.sold.export >= 100_000 },
  { id: 'cities', text: 'Miej domy handlowe w 3 miastach', reward: 40_000, done: (s) => s.map.places.filter((p) => p.type === 'store' && s.state.sites[p.id]!.owned).length >= 3 },
  { id: 'tools', text: 'Sprzedaj 50 ton narzędzi', reward: 60_000, done: (s) => s.state.sold.tools >= 50 },
  { id: 'capital', text: 'Rozwiń stolicę do 60 000 mieszkańców', reward: 80_000, done: (s) => s.state.cities.some((c, i) => s.map.cities[i]!.kind === 'capital' && c.population >= 60_000) },
  { id: 'worth', text: 'Osiągnij 5 mln zł wartości firmy', reward: 0, done: (s) => s.worth() >= 5_000_000 },
];

export class Sim {
  notices: Notice[] = [];
  readonly net: Network;

  constructor(readonly map: MapData, public state: State = newState(map)) {
    this.net = new Network(map);
  }

  // --- odczyt ---------------------------------------------------------------
  place(id: string): Place {
    return this.net.place(id);
  }

  type(id: string): SiteType {
    return this.place(id).type as SiteType;
  }

  def(id: string): SiteDef {
    return SITES[this.type(id)];
  }

  city(id: string): City {
    return this.map.cities[this.place(id).city]!;
  }

  /** Nazwa z miastem, bo zakładów tego samego rodzaju jest po kilka. */
  name(id: string): string {
    const n = this.def(id).name;
    return `${n}, ${this.city(id).name}`;
  }

  owns(type: SiteType): boolean {
    return this.map.places.some((p) => p.type === type && this.state.sites[p.id]!.owned);
  }

  capacity(id: string): number {
    return STORE_PER_LEVEL * this.state.sites[id]!.level;
  }

  upkeep(id: string): number {
    return this.def(id).upkeep * LEVELS[this.state.sites[id]!.level - 1]!.upkeep;
  }

  bonus(id: string): number {
    return CITY_ROLE[this.city(id).kind].bonus[this.type(id)] ?? 1;
  }

  rate(id: string, level = this.state.sites[id]!.level): number {
    return (this.def(id).recipe?.rate ?? 0) * LEVELS[level - 1]!.rate * this.bonus(id);
  }

  upgradePrice(id: string): number | null {
    const { level } = this.state.sites[id]!;
    return level >= LEVELS.length ? null : Math.round(this.def(id).price * 0.7 * level);
  }

  exportPrice(p: Product): number {
    return Math.round(PRODUCTS[p].export * this.state.exportMod[p]);
  }

  importPrice(p: Product): number {
    return Math.round(this.exportPrice(p) * IMPORT_MARKUP);
  }

  demand(city: number, p: Retail): number {
    return this.state.cities[city]!.population * RETAIL[p].perHead * CITY_ROLE[this.map.cities[city]!.kind].demand[p];
  }

  usable(id: string): boolean {
    return this.type(id) === 'port' || this.state.sites[id]!.owned;
  }

  worth(): number {
    const s = this.state;
    let sum = s.money - s.loan;
    for (const p of this.map.places) {
      const st = s.sites[p.id]!;
      if (!st.owned) continue;
      const { price } = this.def(p.id);
      sum += price * 0.8;
      for (let l = 1; l < st.level; l++) sum += price * 0.7 * l * 0.8;
    }
    for (const v of s.vehicles) sum += VEHICLES[v.kind].price * 0.6;
    return Math.round(sum);
  }

  /** Dostępne trasy: skąd, dokąd i z czym. Z portu wozi się surowce z importu. */
  routes(kind: VehicleKind, only?: string): Route[] {
    const { rail } = VEHICLES[kind];
    const out: Route[] = [];
    for (const a of this.map.places) {
      if ((only && a.id !== only) || !this.usable(a.id)) continue;
      const goods = a.type === 'port' ? IMPORTS : SITES[a.type as SiteType].recipe ? [SITES[a.type as SiteType].recipe!.out] : [];
      for (const product of goods) for (const b of this.map.places) {
        if (b === a || !this.usable(b.id) || !this.def(b.id).accepts.includes(product) || (rail && a.city === b.city)) continue;
        out.push({ from: a.id, to: b.id, product });
      }
    }
    return out;
  }

  /** Długość trasy w metrach. */
  distance(kind: VehicleKind, from: string, to: string): number {
    return (VEHICLES[kind].rail ? this.net.train(from, to) : this.net.truck(from, to)).length;
  }

  path(v: Vehicle): Path {
    const back = v.phase === 'toPickup' || v.phase === 'loading';
    const [a, b] = back ? [v.to, v.from] : [v.from, v.to];
    return VEHICLES[v.kind].rail ? this.net.train(a, b) : this.net.truck(a, b);
  }

  pose(v: Vehicle, back = 0): Pose {
    return this.path(v).at(v.s - back);
  }

  // --- decyzje gracza ---------------------------------------------------------
  private spend(amount: number, key: LedgerKey): boolean {
    if (this.state.money < amount) {
      this.notices.push({ text: 'Za mało gotówki. Możesz wziąć kredyt.', tone: 'bad' });
      return false;
    }
    this.state.money -= amount;
    this.state.month[key] -= amount;
    return true;
  }

  buySite(id: string): boolean {
    const st = this.state.sites[id]!;
    const { price } = this.def(id);
    if (st.owned || price === 0 || !this.spend(price, 'invest')) return false;
    st.owned = true;
    return true;
  }

  upgrade(id: string): boolean {
    const cost = this.upgradePrice(id);
    const st = this.state.sites[id]!;
    if (!st.owned || cost === null || !this.spend(cost, 'invest')) return false;
    st.level++;
    return true;
  }

  buyVehicle(kind: VehicleKind, r: Route): Vehicle | null {
    const ok = this.routes(kind, r.from).some((q) => q.to === r.to && q.product === r.product);
    if (!ok || !this.spend(VEHICLES[kind].price, 'invest')) return null;
    const v: Vehicle = { id: this.state.nextId++, kind, ...r, cargo: 0, phase: 'loading', s: 0, wait: 0, blocked: 0, moving: false };
    v.s = this.path(v).length; // nowy pojazd stoi od razu przy załadunku
    this.state.vehicles.push(v);
    return v;
  }

  reroute(id: number, r: Route): boolean {
    const v = this.state.vehicles.find((o) => o.id === id);
    if (!v || !this.routes(v.kind, r.from).some((q) => q.to === r.to && q.product === r.product)) return false;
    Object.assign(v, r, { cargo: 0, phase: 'loading', wait: 0, blocked: 0 });
    v.s = this.path(v).length;
    return true;
  }

  sellVehicle(id: number): void {
    const i = this.state.vehicles.findIndex((o) => o.id === id);
    if (i < 0) return;
    const gain = VEHICLES[this.state.vehicles[i]!.kind].price * 0.6;
    this.state.vehicles.splice(i, 1);
    this.book('invest', gain);
  }

  setPrice(city: number, p: Retail, price: number): void {
    const { ref } = RETAIL[p];
    this.state.cities[city]!.market[p].price = Math.round(Math.min(ref * 1.8, Math.max(ref * 0.5, price)) / 10) * 10;
  }

  borrow(sign: 1 | -1): void {
    const s = this.state;
    const step = sign > 0 ? Math.min(LOAN_STEP, LOAN_MAX - s.loan) : Math.min(LOAN_STEP, s.loan, Math.max(0, s.money));
    s.loan += sign * step;
    s.money += sign * step;
  }

  // --- krok symulacji -----------------------------------------------------------
  /** dt w sekundach gry (już pomnożone przez prędkość). */
  step(dt: number): void {
    if (this.state.bankrupt) return;
    for (let left = dt; left > 1e-9; left -= 0.1) this.substep(Math.min(left, 0.1));
  }

  private substep(dt: number): void {
    const s = this.state;
    const days = dt / DAY_SECONDS;
    const month = Math.floor(s.day / DAYS_PER_MONTH);
    for (const p of this.map.places) {
      if (!s.sites[p.id]!.owned) continue;
      this.produce(p.id, days);
      this.book('upkeep', -this.upkeep(p.id) * days);
    }
    s.cities.forEach((_, i) => this.sell(i, days));
    this.moveVehicles(dt);
    for (const v of s.vehicles) this.book('vehicles', -VEHICLES[v.kind].upkeep * days);
    s.day += days;
    if (Math.floor(s.day / DAYS_PER_MONTH) > month) this.closeMonth();
    for (const g of GOALS) {
      if (s.goals.includes(g.id) || !g.done(this)) continue;
      s.goals.push(g.id);
      s.money += g.reward;
      this.notices.push({ text: `Cel osiągnięty: ${g.text}${g.reward ? ` (+${g.reward.toLocaleString('pl-PL')} zł)` : ''}`, tone: 'good' });
    }
  }

  private book(key: LedgerKey, amount: number): void {
    this.state.money += amount;
    this.state.month[key] += amount;
  }

  private produce(id: string, days: number): void {
    const { recipe } = this.def(id);
    if (!recipe) return;
    const st = this.state.sites[id]!;
    const want = this.rate(id) * days;
    let made = Math.min(want, this.capacity(id) - (st.stock[recipe.out] ?? 0));
    const needs = Object.entries(recipe.in) as [Product, number][];
    for (const [p, q] of needs) made = Math.min(made, (st.stock[p] ?? 0) / q);
    made = Math.max(0, made);
    for (const [p, q] of needs) st.stock[p] = (st.stock[p] ?? 0) - made * q;
    st.stock[recipe.out] = (st.stock[recipe.out] ?? 0) + made;
    st.running += ((want > 0 ? made / want : 0) - st.running) * Math.min(1, days * 0.5);
  }

  private sell(city: number, days: number): void {
    const s = this.state;
    const c = s.cities[city]!;
    const shop = s.sites[`store${city}`]!;
    let satisfaction = 0;
    for (const id of RETAIL_IDS) {
      const { ref, weight } = RETAIL[id];
      const m = c.market[id];
      const stock = shop.owned ? (shop.stock[id] ?? 0) : 0;
      const mine = stock > 0 ? (ref / m.price) ** 3 : 0;
      const share = mine / (mine + (ref / m.rival) ** 3);
      const demand = this.demand(city, id);
      const sold = Math.min(stock, demand * share * (ref / m.price) ** 0.8 * days);
      if (sold > 0) {
        shop.stock[id] = stock - sold;
        this.book('shop', sold * m.price);
        s.sold[id] += sold;
      }
      const real = days > 0 ? sold / (demand * days) : 0;
      m.share += (Math.min(1, real) - m.share) * Math.min(1, days * 0.2);
      satisfaction += weight * m.share;
    }
    if (shop.owned) shop.running = Math.min(1, satisfaction * 2);
    // miasto rośnie samo powoli, a dużo szybciej, gdy jest dobrze zaopatrzone; zwalnia przy pełnej zabudowie
    const room = Math.max(0, 1 - c.population / (CITIES[this.map.cities[city]!.kind].full * 1.25));
    c.population += c.population * (0.00025 + 0.004 * satisfaction) * room * days;
  }

  private closeMonth(): void {
    const s = this.state;
    this.book('interest', -s.loan * LOAN_RATE);
    s.lastMonth = s.month;
    s.month = emptyLedger();
    for (const c of s.cities) for (const id of RETAIL_IDS) {
      const m = c.market[id];
      const { ref } = RETAIL[id];
      // konkurent schodzi z ceny, gdy traci klientów, a podnosi ją, gdy ma ich dość
      if (m.share > 0.5) m.rival = Math.max(ref * 0.8, m.rival * 0.96);
      else if (m.share < 0.35) m.rival = Math.min(ref * 1.15, m.rival * 1.02);
      m.rival = Math.round(m.rival / 10) * 10;
    }
    for (const p of PRODUCT_IDS) s.exportMod[p] = Math.min(1.25, Math.max(0.8, s.exportMod[p] + (this.random() - 0.5) * 0.12));
    s.history.push(this.worth());
    if (s.history.length > 60) s.history.shift();
    s.redMonths = s.money < 0 ? s.redMonths + 1 : 0;
    if (s.redMonths >= 3) {
      s.bankrupt = true;
      this.notices.push({ text: 'Trzeci miesiąc pod kreską. Bank zamyka firmę.', tone: 'bad' });
    } else if (s.redMonths > 0) {
      this.notices.push({ text: `Konto na minusie (${s.redMonths}. miesiąc z 3). Weź kredyt albo sprzedaj pojazd.`, tone: 'bad' });
    }
  }

  private random(): number {
    this.state.seed = (Math.imul(this.state.seed, 1664525) + 1013904223) >>> 0;
    return this.state.seed / 4294967296;
  }

  // --- transport -------------------------------------------------------------------
  private moveVehicles(dt: number): void {
    const list = this.state.vehicles;
    const poses = new Map(list.map((v) => [v.id, this.pose(v)]));
    for (const v of list) {
      v.moving = false;
      if (v.phase === 'loading') this.load(v, dt);
      else if (v.phase === 'unloading') this.unload(v, dt);
      else this.drive(v, dt, poses);
    }
  }

  private drive(v: Vehicle, dt: number, poses: Map<number, Pose>): void {
    const me = poses.get(v.id)!;
    const { rail, speed, wagons } = VEHICLES[v.kind];
    const gap = rail ? 24 + wagons * 8 : 11;
    const cos = Math.cos(me.heading);
    const sin = Math.sin(me.heading);
    const ahead = this.state.vehicles.some((o) => {
      // stojące przy rampie nie blokują przejazdu
      if (o === v || VEHICLES[o.kind].rail !== rail || o.phase === 'loading' || o.phase === 'unloading') return false;
      const p = poses.get(o.id)!;
      const dx = p.x - me.x;
      const dy = p.y - me.y;
      if (Math.abs(dx) > 60 || Math.abs(dy) > 60 || Math.cos(p.heading - me.heading) < 0.7) return false;
      const along = dx * cos + dy * sin;
      return Math.abs(-dx * sin + dy * cos) < 1.5 && (along > 0.01 || (along > -0.01 && o.id < v.id)) && along < gap;
    });
    v.blocked = ahead ? v.blocked + dt : 0;
    if (ahead && v.blocked < 4) return; // po 4 s przepuszczamy, żeby nie powstał zator
    const { length } = this.path(v);
    v.s = Math.min(length, v.s + speed * dt);
    v.moving = true;
    if (v.s >= length) {
      v.phase = v.phase === 'toPickup' ? 'loading' : 'unloading';
      v.wait = 0;
    }
  }

  private depart(v: Vehicle, phase: Phase): void {
    v.phase = phase;
    v.wait = 0;
    v.s = 0;
  }

  private load(v: Vehicle, dt: number): void {
    const { capacity, rail } = VEHICLES[v.kind];
    const speed = LOAD_SPEED * (rail ? 3 : 1) * dt;
    let q = Math.min(speed, capacity - v.cargo);
    if (this.type(v.from) === 'port') {
      const price = this.importPrice(v.product);
      q = Math.min(q, Math.max(0, this.state.money) / price);
      this.book('import', -q * price);
    } else {
      const { stock } = this.state.sites[v.from]!;
      q = Math.min(q, stock[v.product] ?? 0);
      stock[v.product] = (stock[v.product] ?? 0) - q;
    }
    v.cargo += q;
    v.wait += dt;
    const full = v.cargo >= capacity - 1e-6;
    if (full || (v.wait > 12 && v.cargo >= capacity * 0.5) || (v.wait > 30 && v.cargo > 1)) this.depart(v, 'toDropoff');
  }

  private unload(v: Vehicle, dt: number): void {
    let q = Math.min(LOAD_SPEED * (VEHICLES[v.kind].rail ? 3 : 1) * dt, v.cargo);
    if (this.type(v.to) === 'port') {
      const pay = q * this.exportPrice(v.product);
      this.book('export', pay);
      this.state.sold.export += pay;
    } else {
      const { stock } = this.state.sites[v.to]!;
      q = Math.max(0, Math.min(q, this.capacity(v.to) - (stock[v.product] ?? 0)));
      stock[v.product] = (stock[v.product] ?? 0) + q;
    }
    v.cargo -= q;
    v.wait += dt;
    if (v.cargo <= 1e-6) {
      v.cargo = 0;
      this.depart(v, 'toPickup');
    }
  }
}
