// Symulacja gospodarki i transportu. Nie zna Three.js ani DOM, więc da się ją testować.
import {
  DAY_SECONDS, DAYS_PER_MONTH, LEVELS, LOAD_SPEED, LOAN_MAX, LOAN_RATE, LOAN_STEP, PRODUCTS, PRODUCT_IDS, RETAIL, RETAIL_IDS,
  SITES, SITE_IDS, START_MONEY, START_POPULATION, STORE_PER_LEVEL, VEHICLES,
  type Product, type RetailProduct, type SiteId, type VehicleKind,
} from './config';
import type { Pose, World } from './world';

export type Phase = 'toPickup' | 'loading' | 'toDropoff' | 'unloading';
export interface Vehicle {
  id: number;
  kind: VehicleKind;
  from: SiteId;
  to: SiteId;
  product: Product;
  cargo: number;
  phase: Phase;
  s: number; // droga: pozycja na trasie albo na pętli torów
  wait: number;
  blocked: number;
  slot: number; // miejsce na placu, gdy stoi kilka aut
  moving: boolean;
  earned: number;
}
export interface SiteState {
  owned: boolean;
  level: number;
  stock: Partial<Record<Product, number>>;
  running: number; // 0..1, wygładzone wykorzystanie mocy
}
export type LedgerKey = 'shop' | 'export' | 'upkeep' | 'vehicles' | 'interest' | 'invest';
export type Ledger = Record<LedgerKey, number>;
export interface Market {
  price: number;
  rival: number;
  share: number;
  demand: number; // szt. dziennie w całym mieście
  soldMonth: number;
}
export interface State {
  version: 1;
  day: number;
  money: number;
  loan: number;
  population: number;
  sites: Record<SiteId, SiteState>;
  vehicles: Vehicle[];
  nextId: number;
  market: Record<RetailProduct, Market>;
  exportMod: Record<Product, number>;
  month: Ledger;
  lastMonth: Ledger;
  history: number[]; // wartość firmy na koniec miesiąca
  redMonths: number;
  bankrupt: boolean;
  soldTotal: Record<RetailProduct, number>;
  goals: string[];
  seed: number;
}
export type Notice = { text: string; tone: 'good' | 'bad' | 'info' };

const emptyLedger = (): Ledger => ({ shop: 0, export: 0, upkeep: 0, vehicles: 0, interest: 0, invest: 0 });

export function newState(seed = 1): State {
  const sites = {} as Record<SiteId, SiteState>;
  for (const id of SITE_IDS) sites[id] = { owned: false, level: 1, stock: {}, running: 0 };
  const market = {} as Record<RetailProduct, Market>;
  for (const id of RETAIL_IDS) market[id] = { price: RETAIL[id].ref, rival: RETAIL[id].ref, share: 0, demand: 0, soldMonth: 0 };
  return {
    version: 1, day: 0, money: START_MONEY, loan: 0, population: START_POPULATION, sites, vehicles: [], nextId: 1, market,
    exportMod: Object.fromEntries(PRODUCT_IDS.map((p) => [p, 1])) as Record<Product, number>,
    month: emptyLedger(), lastMonth: emptyLedger(), history: [], redMonths: 0, bankrupt: false,
    soldTotal: { bread: 0, tools: 0 }, goals: [], seed,
  };
}

export interface Goal {
  id: string;
  text: string;
  reward: number;
  done: (sim: Sim) => boolean;
}
export const GOALS: Goal[] = [
  { id: 'chain', text: 'Kup farmę, młyn i dom handlowy', reward: 0, done: ({ state: s }) => s.sites.farm.owned && s.sites.mill.owned && s.sites.shop.owned },
  { id: 'route1', text: 'Wyślij auto ze zbożem z farmy do młyna', reward: 5_000, done: ({ state: s }) => s.vehicles.some((v) => v.from === 'farm' && v.to === 'mill') },
  { id: 'route2', text: 'Wyślij auto z chlebem z młyna do domu handlowego', reward: 5_000, done: ({ state: s }) => s.vehicles.some((v) => v.from === 'mill' && v.to === 'shop') },
  { id: 'bread', text: 'Sprzedaj 50 ton chleba w mieście', reward: 25_000, done: ({ state: s }) => s.soldTotal.bread >= 50 },
  { id: 'train', text: 'Kup pierwszy pociąg', reward: 20_000, done: ({ state: s }) => s.vehicles.some((v) => VEHICLES[v.kind].rail) },
  { id: 'tools', text: 'Sprzedaj 50 ton narzędzi w mieście', reward: 60_000, done: ({ state: s }) => s.soldTotal.tools >= 50 },
  { id: 'city', text: 'Rozwiń miasto do 7000 mieszkańców', reward: 80_000, done: ({ state: s }) => s.population >= 7000 },
  { id: 'worth', text: 'Osiągnij 3 mln zł wartości firmy', reward: 0, done: (sim) => sim.worth() >= 3_000_000 },
];

export class Sim {
  notices: Notice[] = [];

  constructor(readonly world: World, public state: State = newState()) {}

  // --- odczyt ---------------------------------------------------------------
  capacity(site: SiteId): number {
    return STORE_PER_LEVEL * this.state.sites[site].level;
  }

  upkeep(site: SiteId): number {
    return SITES[site].upkeep * LEVELS[this.state.sites[site].level - 1]!.upkeep;
  }

  rate(site: SiteId, level = this.state.sites[site].level): number {
    return (SITES[site].recipe?.rate ?? 0) * LEVELS[level - 1]!.rate;
  }

  upgradePrice(site: SiteId): number | null {
    return this.state.sites[site].level >= LEVELS.length ? null : Math.round(SITES[site].price * 0.7 * this.state.sites[site].level);
  }

  exportPrice(p: Product): number {
    return Math.round(PRODUCTS[p].export * this.state.exportMod[p]);
  }

  /** Czy zakład może teraz działać: własny albo publiczny (eksport). */
  usable(site: SiteId): boolean {
    return site === 'export' || this.state.sites[site].owned;
  }

  worth(): number {
    const s = this.state;
    let sum = s.money - s.loan;
    for (const id of SITE_IDS) {
      if (!s.sites[id].owned) continue;
      sum += SITES[id].price * 0.8;
      for (let l = 1; l < s.sites[id].level; l++) sum += SITES[id].price * 0.7 * l * 0.8;
    }
    for (const v of s.vehicles) sum += VEHICLES[v.kind].price * 0.6;
    return Math.round(sum);
  }

  /** Dostępne trasy dla pojazdu: skąd, dokąd i z czym. */
  routes(kind: VehicleKind): { from: SiteId; to: SiteId; product: Product }[] {
    const rail = VEHICLES[kind].rail;
    const out: { from: SiteId; to: SiteId; product: Product }[] = [];
    for (const from of SITE_IDS) {
      const recipe = SITES[from].recipe;
      if (!recipe || !this.state.sites[from].owned || (rail && this.world.layout.sites[from].rail === null)) continue;
      for (const to of SITE_IDS) {
        if (to === from || !this.usable(to) || !SITES[to].accepts.includes(recipe.out)) continue;
        if (rail && this.world.layout.sites[to].rail === null) continue;
        out.push({ from, to, product: recipe.out });
      }
    }
    return out;
  }

  pose(v: Vehicle, back = 0): Pose {
    if (VEHICLES[v.kind].rail) return this.world.railAt(v.s - back);
    const path = v.phase === 'toPickup' || v.phase === 'loading' ? this.world.truckPath(v.to, v.from) : this.world.truckPath(v.from, v.to);
    const p = path.at(v.s);
    if (v.slot > 0) {
      const off = v.slot * 3;
      return { ...p, x: p.x + Math.sin(p.heading) * off, y: p.y - Math.cos(p.heading) * off };
    }
    return p;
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

  buySite(site: SiteId): boolean {
    const st = this.state.sites[site];
    if (st.owned || SITES[site].price === 0 || !this.spend(SITES[site].price, 'invest')) return false;
    st.owned = true;
    return true;
  }

  upgrade(site: SiteId): boolean {
    const cost = this.upgradePrice(site);
    if (!this.state.sites[site].owned || cost === null || !this.spend(cost, 'invest')) return false;
    this.state.sites[site].level++;
    return true;
  }

  buyVehicle(kind: VehicleKind, from: SiteId, to: SiteId): Vehicle | null {
    const route = this.routes(kind).find((r) => r.from === from && r.to === to);
    if (!route || !this.spend(VEHICLES[kind].price, 'invest')) return null;
    const rail = VEHICLES[kind].rail;
    const v: Vehicle = {
      id: this.state.nextId++, kind, from, to, product: route.product, cargo: 0, phase: 'toPickup',
      s: rail ? this.world.layout.sites.export.rail! + 30 : 0, wait: 0, blocked: 0, slot: 0, moving: false, earned: 0,
    };
    if (rail) {
      // nowy skład startuje w wolnym miejscu pętli
      const taken = this.state.vehicles.filter((o) => VEHICLES[o.kind].rail).map((o) => o.s);
      for (let k = 0; k < 12 && taken.some((t) => this.railGap(t, v.s) < 60 || this.railGap(v.s, t) < 60); k++) v.s += 70;
      v.s %= this.world.railLength;
    }
    this.state.vehicles.push(v);
    return v;
  }

  reroute(id: number, from: SiteId, to: SiteId): boolean {
    const v = this.state.vehicles.find((o) => o.id === id);
    const route = v && this.routes(v.kind).find((r) => r.from === from && r.to === to);
    if (!v || !route) return false;
    Object.assign(v, { from, to, product: route.product, cargo: 0, phase: 'toPickup', wait: 0, slot: 0 });
    if (!VEHICLES[v.kind].rail) v.s = 0;
    return true;
  }

  sellVehicle(id: number): void {
    const i = this.state.vehicles.findIndex((o) => o.id === id);
    if (i < 0) return;
    const gain = VEHICLES[this.state.vehicles[i]!.kind].price * 0.6;
    this.state.vehicles.splice(i, 1);
    this.state.money += gain;
    this.state.month.invest += gain;
  }

  setPrice(p: RetailProduct, price: number): void {
    const { ref } = RETAIL[p];
    this.state.market[p].price = Math.round(Math.min(ref * 1.8, Math.max(ref * 0.5, price)) / 10) * 10;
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
    this.produce(days);
    this.sell(days);
    this.moveVehicles(dt);
    for (const id of SITE_IDS) if (s.sites[id].owned) this.book('upkeep', -this.upkeep(id) * days);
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

  private produce(days: number): void {
    for (const id of SITE_IDS) {
      const st = this.state.sites[id];
      const recipe = SITES[id].recipe;
      if (!recipe) continue;
      let made = 0;
      const want = this.rate(id) * days;
      if (st.owned) {
        made = Math.min(want, this.capacity(id) - (st.stock[recipe.out] ?? 0));
        for (const [p, q] of Object.entries(recipe.in) as [Product, number][]) made = Math.min(made, (st.stock[p] ?? 0) / q);
        made = Math.max(0, made);
        for (const [p, q] of Object.entries(recipe.in) as [Product, number][]) st.stock[p] = (st.stock[p] ?? 0) - made * q;
        st.stock[recipe.out] = (st.stock[recipe.out] ?? 0) + made;
      }
      const target = want > 0 ? made / want : 0;
      st.running += (target - st.running) * Math.min(1, days * 0.5);
    }
  }

  private sell(days: number): void {
    const s = this.state;
    const shop = s.sites.shop;
    let satisfaction = 0;
    for (const id of RETAIL_IDS) {
      const { ref, perHead, weight } = RETAIL[id];
      const m = s.market[id];
      const stock = shop.owned ? (shop.stock[id] ?? 0) : 0;
      const mine = stock > 0 ? (ref / m.price) ** 3 : 0;
      const rival = (ref / m.rival) ** 3;
      const share = mine / (mine + rival);
      m.demand = s.population * perHead;
      const sold = Math.min(stock, m.demand * share * (ref / m.price) ** 0.8 * days);
      if (sold > 0) {
        shop.stock[id] = stock - sold;
        this.book('shop', sold * m.price);
        m.soldMonth += sold;
        s.soldTotal[id] += sold;
      }
      const real = days > 0 ? sold / (m.demand * days) : 0;
      m.share += (Math.min(1, real) - m.share) * Math.min(1, days * 0.2);
      satisfaction += weight * m.share;
    }
    shop.running = Math.min(1, satisfaction * 2);
    s.population += s.population * 0.003 * satisfaction * days;
  }

  private closeMonth(): void {
    const s = this.state;
    this.book('interest', -s.loan * LOAN_RATE);
    s.lastMonth = s.month;
    s.month = emptyLedger();
    for (const id of RETAIL_IDS) {
      const m = s.market[id];
      const { ref } = RETAIL[id];
      // konkurent schodzi z ceny, gdy traci klientów, a podnosi ją, gdy ma ich dość
      if (m.share > 0.5) m.rival = Math.max(ref * 0.8, m.rival * 0.96);
      else if (m.share < 0.35) m.rival = Math.min(ref * 1.15, m.rival * 1.02);
      m.rival = Math.round(m.rival / 10) * 10;
      m.soldMonth = 0;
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
  private railGap(from: number, to: number): number {
    const L = this.world.railLength;
    return (((to - from) % L) + L) % L;
  }

  private moveVehicles(dt: number): void {
    const list = this.state.vehicles;
    const poses = new Map(list.filter((v) => !VEHICLES[v.kind].rail).map((v) => [v.id, this.pose(v)]));
    for (const v of list) {
      v.moving = false;
      if (v.phase === 'loading') this.load(v, dt);
      else if (v.phase === 'unloading') this.unload(v, dt);
      else if (VEHICLES[v.kind].rail) this.moveTrain(v, dt);
      else this.moveTruck(v, dt, poses);
    }
  }

  private moveTruck(v: Vehicle, dt: number, poses: Map<number, Pose>): void {
    const me = poses.get(v.id)!;
    const ahead = this.state.vehicles.some((o) => {
      if (o === v || VEHICLES[o.kind].rail || o.phase === 'loading' || o.phase === 'unloading') return false;
      const p = poses.get(o.id)!;
      if (Math.cos(p.heading - me.heading) < 0.7) return false;
      const dx = p.x - me.x;
      const dy = p.y - me.y;
      const along = dx * Math.cos(me.heading) + dy * Math.sin(me.heading);
      const across = Math.abs(-dx * Math.sin(me.heading) + dy * Math.cos(me.heading));
      return across < 1.5 && (along > 0.01 || (along > -0.01 && o.id < v.id)) && along < 10;
    });
    v.blocked = ahead ? v.blocked + dt : 0;
    if (ahead && v.blocked < 4) return; // po 4 s przepuszczamy, żeby nie powstał zator
    const path = v.phase === 'toPickup' ? this.world.truckPath(v.to, v.from) : this.world.truckPath(v.from, v.to);
    v.s += VEHICLES[v.kind].speed * dt;
    v.moving = true;
    if (v.s >= path.length) this.arrive(v, path.length);
  }

  private moveTrain(v: Vehicle, dt: number): void {
    const stop = this.world.layout.sites[v.phase === 'toPickup' ? v.from : v.to].rail!;
    const step = VEHICLES[v.kind].speed * dt;
    const gap = this.railGap(v.s, stop);
    const blocked = this.state.vehicles.some((o) => o !== v && VEHICLES[o.kind].rail && this.railGap(v.s, o.s) < 62 && this.railGap(v.s, o.s) > 0);
    if (blocked) return;
    v.moving = true;
    if (gap <= step) this.arrive(v, stop);
    else v.s = (v.s + step) % this.world.railLength;
  }

  private arrive(v: Vehicle, s: number): void {
    v.s = s;
    v.wait = 0;
    v.phase = v.phase === 'toPickup' ? 'loading' : 'unloading';
    if (VEHICLES[v.kind].rail) return;
    const site = v.phase === 'loading' ? v.from : v.to;
    const taken = this.state.vehicles.filter((o) => o !== v && !VEHICLES[o.kind].rail && (o.phase === 'loading' ? o.from : o.phase === 'unloading' ? o.to : null) === site).map((o) => o.slot);
    v.slot = 0;
    while (taken.includes(v.slot)) v.slot++;
  }

  private depart(v: Vehicle, phase: Phase): void {
    v.phase = phase;
    v.wait = 0;
    v.slot = 0;
    if (!VEHICLES[v.kind].rail) v.s = 0;
  }

  private load(v: Vehicle, dt: number): void {
    const cap = VEHICLES[v.kind].capacity;
    const stock = this.state.sites[v.from].stock;
    const q = Math.min(LOAD_SPEED * (VEHICLES[v.kind].rail ? 3 : 1) * dt, cap - v.cargo, stock[v.product] ?? 0);
    stock[v.product] = (stock[v.product] ?? 0) - q;
    v.cargo += q;
    v.wait += dt;
    const full = v.cargo >= cap - 1e-6;
    // pociąg nie blokuje pętli dłużej niż 10 s; auto czeka na sensowny ładunek
    const enough = VEHICLES[v.kind].rail ? v.wait > 10 : (v.wait > 10 && v.cargo >= cap / 2) || (v.wait > 25 && v.cargo > 1);
    if (full || enough) this.depart(v, v.cargo > 0.5 ? 'toDropoff' : 'toPickup');
    if (v.phase === 'toPickup') v.s = (v.s + 0.5) % this.world.railLength; // pusty pociąg jedzie na kolejne okrążenie
  }

  private unload(v: Vehicle, dt: number): void {
    const stock = this.state.sites[v.to].stock;
    let q = Math.min(LOAD_SPEED * (VEHICLES[v.kind].rail ? 3 : 1) * dt, v.cargo);
    if (v.to === 'export') {
      const pay = q * this.exportPrice(v.product);
      this.book('export', pay);
      v.earned += pay;
    } else {
      q = Math.min(q, this.capacity(v.to) - (stock[v.product] ?? 0));
      stock[v.product] = (stock[v.product] ?? 0) + q;
    }
    v.cargo -= q;
    v.wait += dt;
    if (v.cargo <= 1e-6) {
      v.cargo = 0;
      this.depart(v, 'toPickup');
    } else if (VEHICLES[v.kind].rail && v.wait > 12) {
      this.depart(v, 'toDropoff');
      v.s = (v.s + 0.5) % this.world.railLength;
    }
  }
}
