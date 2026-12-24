// Symulacja gospodarki i transportu wielu firm. Nie zna WebGL ani DOM, więc da się ją testować.
import {
  CITY_ROLE, COLORS, DAY_SECONDS, DAYS_PER_MONTH, HQ_SAVING, IMPORT_MARKUP, IMPORTS, LEVELS, LEVELS_AI, LOAD_SPEED, LOAN_MAX, LOAN_RATE, LOAN_STEP, LOCAL_PULL,
  PRODUCTS, PRODUCT_IDS, RETAIL, RETAIL_IDS, RIVALS, SELL_BACK, SITES, START_MONEY, VEHICLES, WORKS_STORE, type Difficulty, type Product, type Retail, type SiteDef, type VehicleKind,
} from './config';
import { CITIES, type SiteType } from '../world/catalog';
import type { City, MapData, Place } from '../world/gen';
import { TILE, type Path, type Pose } from '../world/route';
import { Network } from './network';
import { think } from './rivals';

export const ME = 0; // firma gracza jest zawsze pierwsza

export type Phase = 'toPickup' | 'loading' | 'toDropoff' | 'unloading';
export interface Vehicle {
  id: number;
  owner: number;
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
  owner: number; // -1 = do kupienia
  level: number;
  stock: Partial<Record<Product, number>>;
  running: number; // 0..1, wygładzone wykorzystanie mocy
  price: Partial<Record<Retail, number>>;
  sales: Partial<Record<Retail, number>>; // t dziennie, wygładzone
  month: number; // wynik w tym miesiącu
  last: number;
}
export type LedgerKey = 'shop' | 'export' | 'import' | 'upkeep' | 'vehicles' | 'interest' | 'invest';
export type Ledger = Record<LedgerKey, number>;
export interface Company {
  id: number;
  name: string;
  color: string;
  logo: string;
  home: number; // miasto siedziby
  ai: { focus: Retail[]; next: number } | null;
  money: number;
  loan: number;
  month: Ledger;
  lastMonth: Ledger;
  history: number[]; // wartość firmy na koniec miesiąca
  redMonths: number;
  bankrupt: boolean;
  sold: Record<Retail | 'export', number>;
}
export interface CityState {
  population: number;
  /** Cena drobnych sklepów spoza firm. */
  local: Record<Retail, number>;
  /** Jaka część popytu jest zaspokajana przez firmy, wygładzona. */
  served: Record<Retail, number>;
}
export interface News {
  day: number;
  company: number;
  text: string;
}
export interface State {
  version: 3;
  world: number; // numer świata: z niego powstaje cała mapa
  day: number;
  difficulty: Difficulty;
  companies: Company[];
  cities: CityState[];
  sites: Record<string, SiteState>;
  vehicles: Vehicle[];
  nextId: number;
  exportMod: Record<Product, number>;
  goals: string[];
  news: News[];
  seed: number;
}
export type Notice = { text: string; tone: 'good' | 'bad' | 'info' };
export interface Route {
  from: string;
  to: string;
  product: Product;
}
export interface Founding {
  name: string;
  color: string;
  logo: string;
  home: number;
  rivals: number;
  difficulty: Difficulty;
}
export const DEFAULT_FOUNDING: Founding = { name: 'Moja Firma', color: COLORS[0]!, logo: 'gwiazda', home: 1, rivals: 4, difficulty: 'normal' };

const emptyLedger = (): Ledger => ({ shop: 0, export: 0, import: 0, upkeep: 0, vehicles: 0, interest: 0, invest: 0 });
export const total = (l: Ledger, invest = false): number => l.shop + l.export + l.import + l.upkeep + l.vehicles + l.interest + (invest ? l.invest : 0);
const perRetail = (v: (p: Retail) => number) => Object.fromEntries(RETAIL_IDS.map((p) => [p, v(p)])) as Record<Retail, number>;

export function newState(map: MapData, f: Founding = DEFAULT_FOUNDING): State {
  const colors = COLORS.filter((c) => c !== f.color);
  const cash = START_MONEY * LEVELS_AI[f.difficulty].money;
  // konkurenci zaczynają w różnych miastach, z dala od siedziby gracza
  const homes = map.cities.map((c) => c.id).filter((c) => c !== f.home).sort((a, b) => map.cities[b]!.radius - map.cities[a]!.radius);
  const company = (id: number, name: string, color: string, logo: string, home: number, focus: Retail[] | null): Company => ({
    id, name, color, logo, home, ai: focus ? { focus: [...focus], next: 1 + id * 2 } : null, money: focus ? cash : START_MONEY, loan: 0,
    month: emptyLedger(), lastMonth: emptyLedger(), history: [], redMonths: 0, bankrupt: false, sold: { ...perRetail(() => 0), export: 0 },
  });
  const first = Math.floor(map.seed % RIVALS.length);
  const companies = [company(ME, f.name, f.color, f.logo, f.home, null)];
  for (let i = 0; i < Math.min(f.rivals, RIVALS.length); i++) {
    const r = RIVALS[(first + i) % RIVALS.length]!;
    companies.push(company(i + 1, r.name, colors[i]!, r.logo, homes[i]!, r.focus));
  }
  const sites: Record<string, SiteState> = {};
  for (const p of map.places) {
    const owner = p.type === 'hq' ? companies.findIndex((c) => c.home === p.city) : -1;
    sites[p.id] = { owner, level: 1, stock: {}, running: 0, price: {}, sales: {}, month: 0, last: 0 };
  }
  return {
    version: 3, world: map.seed, day: 0, difficulty: f.difficulty, companies,
    cities: map.cities.map((c) => ({ population: CITIES[c.kind].population, local: perRetail((p) => RETAIL[p].ref), served: perRetail(() => 0) })),
    sites, vehicles: [], nextId: 1, exportMod: Object.fromEntries(PRODUCT_IDS.map((p) => [p, 1])) as Record<Product, number>,
    goals: [], news: [], seed: map.seed ^ 0x5bd1e995,
  };
}

export interface Goal {
  id: string;
  text: string;
  reward: number;
  show?: SiteType; // gdzie na mapie szukać tego, o co prosi cel
  done: (sim: Sim) => boolean;
}
export const GOALS: Goal[] = [
  { id: 'works', text: 'Kup pierwszy zakład, na przykład farmę mleczną', reward: 0, show: 'dairy', done: (s) => s.sitesOf(ME).some((p) => !!SITES[p.type as SiteType].recipe) },
  { id: 'shop', text: 'Kup sklep', reward: 5_000, show: 'kiosk', done: (s) => s.sitesOf(ME).some((p) => !!SITES[p.type as SiteType].pull) },
  { id: 'route', text: 'Sprzedaj pierwszy towar we własnym sklepie', reward: 10_000, show: 'dairy', done: (s) => RETAIL_IDS.some((p) => s.me.sold[p] > 0) },
  { id: 'food', text: 'Sprzedaj 100 ton jedzenia', reward: 25_000, show: 'supermarket', done: (s) => s.me.sold.bread + s.me.sold.milk >= 100 },
  { id: 'train', text: 'Kup pierwszy pociąg', reward: 20_000, done: (s) => s.state.vehicles.some((v) => v.owner === ME && VEHICLES[v.kind].rail) },
  { id: 'cities', text: 'Miej sklepy w 3 miastach', reward: 30_000, show: 'store', done: (s) => new Set(s.sitesOf(ME).filter((p) => SITES[p.type as SiteType].pull).map((p) => p.city)).size >= 3 },
  { id: 'mall', text: 'Kup centrum handlowe', reward: 40_000, show: 'mall', done: (s) => s.sitesOf(ME).some((p) => p.type === 'mall') },
  { id: 'tv', text: 'Sprzedaj 50 ton telewizorów', reward: 60_000, show: 'electro', done: (s) => s.me.sold.tv >= 50 },
  { id: 'car', text: 'Sprzedaj 50 ton samochodów', reward: 100_000, show: 'carplant', done: (s) => s.me.sold.car >= 50 },
  { id: 'first', text: 'Zostań najbogatszą firmą w kraju', reward: 0, done: (s) => s.state.day > 180 && s.state.companies.length > 1 && s.state.companies.every((c) => c.id === ME || s.worth(c.id) < s.worth(ME)) },
  { id: 'worth', text: 'Osiągnij 10 mln zł wartości firmy', reward: 0, done: (s) => s.worth(ME) >= 10_000_000 },
];

export class Sim {
  notices: Notice[] = [];
  readonly net: Network;
  /** Rośnie przy każdej zmianie własności, żeby widok wiedział, że ma odświeżyć obrysy. */
  changes = 0;
  /** Sklepy w kolejnych miastach. */
  private readonly shops: string[][];

  constructor(readonly map: MapData, public state: State = newState(map)) {
    this.net = new Network(map);
    this.shops = map.cities.map((c) => map.places.filter((p) => p.city === c.id && SITES[p.type as SiteType].pull).map((p) => p.id));
  }

  // --- odczyt ---------------------------------------------------------------
  get me(): Company {
    return this.state.companies[ME]!;
  }

  company(id: number): Company {
    return this.state.companies[id]!;
  }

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

  site(id: string): SiteState {
    return this.state.sites[id]!;
  }

  /** Nazwa z miastem, bo zakładów tego samego rodzaju jest po kilka. */
  name(id: string): string {
    return `${this.def(id).name}, ${this.city(id).name}`;
  }

  /** Punkty firmy bez siedziby. */
  sitesOf(who: number): Place[] {
    return this.map.places.filter((p) => p.type !== 'hq' && this.state.sites[p.id]!.owner === who);
  }

  retailIn(city: number): string[] {
    return this.shops[city]!;
  }

  /** Magazyn na jeden towar. */
  capacity(id: string): number {
    return (this.def(id).store ?? WORKS_STORE) * this.site(id).level;
  }

  upkeep(id: string): number {
    const st = this.site(id);
    const home = st.owner >= 0 && this.company(st.owner).home === this.place(id).city;
    return this.def(id).upkeep * LEVELS[st.level - 1]!.upkeep * (home ? HQ_SAVING : 1);
  }

  bonus(id: string): number {
    return CITY_ROLE[this.city(id).kind].bonus[this.type(id)] ?? 1;
  }

  rate(id: string, level = this.site(id).level): number {
    return (this.def(id).recipe?.rate ?? 0) * LEVELS[level - 1]!.rate * this.bonus(id);
  }

  /** Siła przyciągania klientów: większe i rozbudowane sklepy mają więcej. */
  pull(id: string, level = this.site(id).level): number {
    return (this.def(id).pull ?? 0) * (1 + (level - 1) * 0.45);
  }

  upgradePrice(id: string): number | null {
    const { level } = this.site(id);
    return level >= LEVELS.length || this.def(id).price === 0 ? null : Math.round(this.def(id).price * 0.7 * level);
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

  priceOf(id: string, p: Retail): number {
    return this.site(id).price[p] ?? RETAIL[p].ref;
  }

  /** Udział firmy w sprzedaży towaru w mieście (0..1). */
  share(city: number, p: Retail, who: number): number {
    const d = this.demand(city, p);
    let sum = 0;
    for (const id of this.shops[city]!) if (this.site(id).owner === who) sum += this.site(id).sales[p] ?? 0;
    return d > 0 ? Math.min(1, sum / d) : 0;
  }

  usable(id: string, who: number): boolean {
    return this.type(id) === 'port' || (this.type(id) !== 'hq' && this.site(id).owner === who);
  }

  /** Ile włożono w punkt, licząc rozbudowę. */
  value(id: string): number {
    const { price } = this.def(id);
    let sum = price;
    for (let l = 1; l < this.site(id).level; l++) sum += price * 0.7 * l;
    return sum;
  }

  /** Za tyle konkurent odda swój punkt: wartość z narzutem i kwartał obrotów, ale najwyżej drugie tyle. Firma w kłopotach schodzi z ceny. */
  askingPrice(id: string): number {
    const st = this.site(id);
    if (st.owner < 0) return this.def(id).price;
    const c = this.company(st.owner);
    const need = c.money < 20_000 ? 1.15 : 1.7;
    return Math.round((this.value(id) * need + Math.min(this.value(id), Math.max(0, st.last) * 3)) / 1000) * 1000;
  }

  worth(who = ME): number {
    const c = this.company(who);
    let sum = c.money - c.loan;
    for (const p of this.sitesOf(who)) sum += this.value(p.id) * 0.8;
    for (const v of this.state.vehicles) if (v.owner === who) sum += VEHICLES[v.kind].price * SELL_BACK;
    return Math.round(sum);
  }

  /** Odległość bram po siatce ulic w metrach; szybkie przybliżenie do porównań. */
  far(a: string, b: string): number {
    const [p, q] = [this.place(a).gate, this.place(b).gate];
    return (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1])) * TILE;
  }

  /** Dostępne trasy firmy: skąd, dokąd i z czym. Z portu wozi się surowce z importu. */
  routes(kind: VehicleKind, only?: string, who = ME): Route[] {
    const { rail } = VEHICLES[kind];
    const out: Route[] = [];
    const mine = this.map.places.filter((p) => this.usable(p.id, who));
    for (const a of mine) {
      if (only && a.id !== only) continue;
      const recipe = SITES[a.type as SiteType].recipe;
      const goods = a.type === 'port' ? IMPORTS : recipe ? [recipe.out] : [];
      for (const product of goods) for (const b of mine) {
        if (b === a || !this.def(b.id).accepts.includes(product) || (rail && a.city === b.city)) continue;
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

  // --- decyzje firm -------------------------------------------------------------
  private spend(who: number, amount: number, key: LedgerKey): boolean {
    const c = this.company(who);
    if (c.money < amount) {
      if (who === ME) this.notices.push({ text: 'Za mało gotówki. Możesz wziąć kredyt.', tone: 'bad' });
      return false;
    }
    this.book(who, key, -amount);
    return true;
  }

  report(who: number, text: string): void {
    const { news } = this.state;
    news.push({ day: this.state.day, company: who, text });
    if (news.length > 80) news.shift();
  }

  buySite(id: string, who = ME): boolean {
    const st = this.site(id);
    const { price } = this.def(id);
    if (st.owner >= 0 || price === 0 || !this.spend(who, price, 'invest')) return false;
    st.owner = who;
    this.changes++;
    this.report(who, `kupuje: ${this.name(id)}`);
    return true;
  }

  /** Odkupienie punktu od konkurenta; jego pojazdy z tym punktem na trasie idą do sprzedaży. */
  takeOver(id: string, who = ME): boolean {
    const st = this.site(id);
    const seller = st.owner;
    const price = this.askingPrice(id);
    if (seller < 0 || seller === who || seller === ME || this.type(id) === 'hq' || !this.spend(who, price, 'invest')) return false;
    this.book(seller, 'invest', price);
    this.dropRoutes(id, seller);
    st.owner = who;
    this.changes++;
    this.report(who, `odkupuje od firmy ${this.company(seller).name}: ${this.name(id)}`);
    return true;
  }

  sellSite(id: string, who = ME): boolean {
    const st = this.site(id);
    if (st.owner !== who || this.def(id).price === 0) return false;
    this.dropRoutes(id, who);
    this.book(who, 'invest', this.value(id) * SELL_BACK);
    this.free(id);
    this.report(who, `sprzedaje: ${this.name(id)}`);
    return true;
  }

  private free(id: string): void {
    Object.assign(this.site(id), { owner: -1, level: 1, stock: {}, running: 0, price: {}, sales: {}, month: 0, last: 0 });
    this.changes++;
  }

  private dropRoutes(id: string, who: number): void {
    for (const v of [...this.state.vehicles]) if (v.owner === who && (v.from === id || v.to === id)) this.sellVehicle(v.id);
  }

  upgrade(id: string, who = ME): boolean {
    const cost = this.upgradePrice(id);
    const st = this.site(id);
    if (st.owner !== who || cost === null || !this.spend(who, cost, 'invest')) return false;
    st.level++;
    return true;
  }

  buyVehicle(kind: VehicleKind, r: Route, who = ME): Vehicle | null {
    const ok = this.routes(kind, r.from, who).some((q) => q.to === r.to && q.product === r.product);
    if (!ok || !this.spend(who, VEHICLES[kind].price, 'invest')) return null;
    const v: Vehicle = { id: this.state.nextId++, owner: who, kind, ...r, cargo: 0, phase: 'loading', s: 0, wait: 0, blocked: 0, moving: false };
    v.s = this.path(v).length; // nowy pojazd stoi od razu przy załadunku
    this.state.vehicles.push(v);
    return v;
  }

  reroute(id: number, r: Route): boolean {
    const v = this.state.vehicles.find((o) => o.id === id);
    if (!v || !this.routes(v.kind, r.from, v.owner).some((q) => q.to === r.to && q.product === r.product)) return false;
    Object.assign(v, r, { cargo: 0, phase: 'loading', wait: 0, blocked: 0 });
    v.s = this.path(v).length;
    return true;
  }

  sellVehicle(id: number): void {
    const i = this.state.vehicles.findIndex((o) => o.id === id);
    if (i < 0) return;
    const v = this.state.vehicles[i]!;
    this.state.vehicles.splice(i, 1);
    this.book(v.owner, 'invest', VEHICLES[v.kind].price * SELL_BACK);
  }

  setPrice(id: string, p: Retail, price: number): void {
    const { ref } = RETAIL[p];
    this.site(id).price[p] = Math.round(Math.min(ref * 1.8, Math.max(ref * 0.5, price)) / 10) * 10;
  }

  borrow(sign: 1 | -1, who = ME): void {
    const c = this.company(who);
    const step = sign > 0 ? Math.min(LOAN_STEP, LOAN_MAX - c.loan) : Math.min(LOAN_STEP, c.loan, Math.max(0, c.money));
    c.loan += sign * step;
    c.money += sign * step;
  }

  // --- krok symulacji -----------------------------------------------------------
  /** dt w sekundach gry (już pomnożone przez prędkość). */
  step(dt: number): void {
    if (this.me.bankrupt) return;
    for (let left = dt; left > 1e-9; left -= 0.1) this.substep(Math.min(left, 0.1));
  }

  private substep(dt: number): void {
    const s = this.state;
    const days = dt / DAY_SECONDS;
    const month = Math.floor(s.day / DAYS_PER_MONTH);
    for (const p of this.map.places) {
      const st = s.sites[p.id]!;
      if (st.owner < 0 || p.type === 'hq') continue;
      this.produce(p.id, days);
      const cost = this.upkeep(p.id) * days;
      this.book(st.owner, 'upkeep', -cost);
      st.month -= cost;
    }
    for (let i = 0; i < s.cities.length; i++) this.sell(i, days);
    this.moveVehicles(dt);
    for (const v of s.vehicles) this.book(v.owner, 'vehicles', -VEHICLES[v.kind].upkeep * days);
    s.day += days;
    for (const c of s.companies) {
      if (!c.ai || c.bankrupt || s.day < c.ai.next) continue;
      c.ai.next = s.day + LEVELS_AI[s.difficulty].pace * (0.7 + 0.6 * this.random());
      think(this, c);
    }
    if (Math.floor(s.day / DAYS_PER_MONTH) > month) this.closeMonth();
    for (const g of GOALS) {
      if (s.goals.includes(g.id) || !g.done(this)) continue;
      s.goals.push(g.id);
      this.me.money += g.reward;
      this.notices.push({ text: `Cel osiągnięty: ${g.text}${g.reward ? ` (+${g.reward.toLocaleString('pl-PL')} zł)` : ''}`, tone: 'good' });
    }
  }

  private book(who: number, key: LedgerKey, amount: number): void {
    const c = this.company(who);
    c.money += amount;
    c.month[key] += amount;
  }

  private produce(id: string, days: number): void {
    const { recipe } = this.def(id);
    if (!recipe) return;
    const st = this.site(id);
    const want = this.rate(id) * days;
    let made = Math.min(want, this.capacity(id) - (st.stock[recipe.out] ?? 0));
    const needs = Object.entries(recipe.in) as [Product, number][];
    for (const [p, q] of needs) made = Math.min(made, (st.stock[p] ?? 0) / q);
    made = Math.max(0, made);
    for (const [p, q] of needs) st.stock[p] = (st.stock[p] ?? 0) - made * q;
    st.stock[recipe.out] = (st.stock[recipe.out] ?? 0) + made;
    st.running += ((want > 0 ? made / want : 0) - st.running) * Math.min(1, days * 0.5);
  }

  /** Klienci miasta dzielą się między sklepy firm i drobny handel według ceny i wielkości sklepu. */
  private sell(city: number, days: number): void {
    const s = this.state;
    const c = s.cities[city]!;
    const blend = Math.min(1, days * 0.2);
    let satisfaction = 0;
    for (const p of RETAIL_IDS) {
      const { ref, weight } = RETAIL[p];
      const demand = this.demand(city, p);
      const draw = (id: string) => {
        const st = s.sites[id]!;
        return st.owner >= 0 && (st.stock[p] ?? 0) > 0 ? this.pull(id) * (ref / this.priceOf(id, p)) ** 3 : 0;
      };
      const list = this.shops[city]!;
      const local = LOCAL_PULL * (ref / c.local[p]) ** 3;
      const sum = local + list.reduce((a, id) => a + draw(id), 0);
      let served = 0;
      for (const id of list) {
        const st = s.sites[id]!;
        if (st.owner < 0) continue;
        const price = this.priceOf(id, p);
        const stock = st.stock[p] ?? 0;
        const sold = Math.min(stock, demand * (draw(id) / sum) * (ref / price) ** 0.8 * days);
        if (sold > 0) {
          st.stock[p] = stock - sold;
          this.book(st.owner, 'shop', sold * price);
          st.month += sold * price;
          this.company(st.owner).sold[p] += sold;
        }
        const rate = days > 0 ? sold / days : 0;
        st.sales[p] = (st.sales[p] ?? 0) + (rate - (st.sales[p] ?? 0)) * blend;
        served += rate;
      }
      c.served[p] += (Math.min(1, demand > 0 ? served / demand : 0) - c.served[p]) * blend;
      satisfaction += weight * c.served[p];
    }
    for (const id of this.shops[city]!) {
      const st = s.sites[id]!;
      if (st.owner < 0) continue;
      const goods = this.def(id).accepts;
      st.running = goods.filter((p) => (st.stock[p] ?? 0) > 0.1).length / goods.length;
    }
    // miasto rośnie samo powoli, a dużo szybciej, gdy jest dobrze zaopatrzone; zwalnia przy pełnej zabudowie
    const room = Math.max(0, 1 - c.population / (CITIES[this.map.cities[city]!.kind].full * 1.25));
    c.population += c.population * (0.00025 + 0.0035 * satisfaction) * room * days;
  }

  private closeMonth(): void {
    const s = this.state;
    for (const c of s.cities) for (const p of RETAIL_IDS) {
      const { ref } = RETAIL[p];
      // drobny handel schodzi z ceny, gdy traci klientów, a podnosi ją, gdy ma ich dość
      if (c.served[p] > 0.6) c.local[p] = Math.max(ref * 0.8, c.local[p] * 0.96);
      else if (c.served[p] < 0.35) c.local[p] = Math.min(ref * 1.15, c.local[p] * 1.02);
      c.local[p] = Math.round(c.local[p] / 10) * 10;
    }
    for (const p of PRODUCT_IDS) s.exportMod[p] = Math.min(1.25, Math.max(0.8, s.exportMod[p] + (this.random() - 0.5) * 0.12));
    for (const st of Object.values(s.sites)) {
      st.last = st.month;
      st.month = 0;
    }
    for (const c of s.companies) {
      if (c.bankrupt) continue;
      this.book(c.id, 'interest', -c.loan * LOAN_RATE);
      c.lastMonth = c.month;
      c.month = emptyLedger();
      c.history.push(this.worth(c.id));
      if (c.history.length > 60) c.history.shift();
      // nadmiar gotówki konkurenci wypłacają właścicielom, więc nie rosną bez końca
      if (c.ai && c.money > 1_500_000) c.money -= (c.money - 1_500_000) * 0.12;
      c.redMonths = c.money < 0 ? c.redMonths + 1 : 0;
      if (c.redMonths >= 3) this.liquidate(c);
      else if (c.id === ME && c.redMonths > 0) this.notices.push({ text: `Konto na minusie (${c.redMonths}. miesiąc z 3). Weź kredyt albo sprzedaj pojazd.`, tone: 'bad' });
    }
  }

  private liquidate(c: Company): void {
    c.bankrupt = true;
    this.report(c.id, 'ogłasza upadłość');
    if (c.id === ME) {
      this.notices.push({ text: 'Trzeci miesiąc pod kreską. Bank zamyka firmę.', tone: 'bad' });
      return;
    }
    this.notices.push({ text: `${c.name} bankrutuje. Jej punkty są znów do kupienia.`, tone: 'info' });
    this.state.vehicles = this.state.vehicles.filter((v) => v.owner !== c.id);
    for (const p of this.map.places) if (this.site(p.id).owner === c.id) this.free(p.id);
  }

  random(): number {
    this.state.seed = (Math.imul(this.state.seed, 1664525) + 1013904223) >>> 0;
    return this.state.seed / 4294967296;
  }

  // --- transport -------------------------------------------------------------------
  private moveVehicles(dt: number): void {
    const list = this.state.vehicles;
    // pojazdy w ruchu w kratkach mapy, żeby szukać poprzednika tylko w okolicy
    const near = new Map<number, { v: Vehicle; p: Pose }[]>();
    const cell = (x: number, y: number) => Math.floor(x / 60) * 4096 + Math.floor(y / 60);
    const poses = new Map<Vehicle, Pose>();
    for (const v of list) {
      if (v.phase === 'loading' || v.phase === 'unloading') continue; // stojące przy rampie nie blokują przejazdu
      const p = this.pose(v);
      poses.set(v, p);
      const k = cell(p.x, p.y);
      const l = near.get(k);
      if (l) l.push({ v, p });
      else near.set(k, [{ v, p }]);
    }
    for (const v of list) {
      v.moving = false;
      if (v.phase === 'loading') this.load(v, dt);
      else if (v.phase === 'unloading') this.unload(v, dt);
      else {
        const me = poses.get(v);
        if (me) this.drive(v, me, dt, near, cell);
      }
    }
  }

  private drive(v: Vehicle, me: Pose, dt: number, near: Map<number, { v: Vehicle; p: Pose }[]>, cell: (x: number, y: number) => number): void {
    const { rail, speed, wagons } = VEHICLES[v.kind];
    const gap = rail ? 24 + wagons * 8 : 11;
    const cos = Math.cos(me.heading);
    const sin = Math.sin(me.heading);
    let ahead = false;
    for (let i = -1; i <= 1 && !ahead; i++) for (let j = -1; j <= 1 && !ahead; j++) {
      for (const { v: o, p } of near.get(cell(me.x + i * 60, me.y + j * 60)) ?? []) {
        if (o === v || VEHICLES[o.kind].rail !== rail || Math.cos(p.heading - me.heading) < 0.7) continue;
        const dx = p.x - me.x;
        const dy = p.y - me.y;
        const along = dx * cos + dy * sin;
        if (Math.abs(-dx * sin + dy * cos) < 1.5 && (along > 0.01 || (along > -0.01 && o.id < v.id)) && along < gap) ahead = true;
      }
    }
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
      // importu nie kupujemy na zapas, gdy magazyn celu jest pełny
      const full = (this.site(v.to).stock[v.product] ?? 0) + v.cargo >= this.capacity(v.to);
      const price = this.importPrice(v.product);
      q = full ? 0 : Math.min(q, Math.max(0, this.company(v.owner).money) / price);
      this.book(v.owner, 'import', -q * price);
    } else {
      const { stock } = this.site(v.from);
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
      this.book(v.owner, 'export', pay);
      this.company(v.owner).sold.export += pay;
    } else {
      const { stock } = this.site(v.to);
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
