// Symulacja gospodarki i transportu wielu firm. Nie zna WebGL ani DOM, więc da się ją testować.
import {
  ADS, AD_DAYS, BOX, HQ, HQ_TOP, UPGRADE_DAYS, CITY_ROLE, COLORS, DAY_SECONDS, DAYS_PER_MONTH, IMPORT_MARKUP, IMPORTS, LEVELS, LEVELS_AI, LOAD_SPEED, LOAN_MAX, LOAN_RATE, LOAN_STEP, LOCAL_PULL,
  FACELIFT, WAGONS_MAX, CARGO, PRODUCTS, PRODUCT_IDS, RETAIL, RETAIL_IDS, RIVALS, SELL_BACK, SITES, isService, START_MONEY, LINES, UNITS, SOW_DAYS, defOf, VEHICLES, WORKS_STORE, type Difficulty, type Product, type Retail, type SiteDef, type VehicleKind,
} from './config';
import { CITIES, isHq, isHub, spread, type Hub, type Retailer, type SiteType, type Works } from '../world/catalog';
import type { City, MapData, Place, Spot } from '../world/gen';
import { TILE, type Path, type Pose } from '../world/route';
import { Network } from './network';
import { baseOf, designDays, DESIGNS_MAX, draftPrice, firstDesigns, FORMS, isDesigned, NAME_MAX, PLAIN, specOf, tasteOf, validDraft, type Design, type Designed, type Draft, type Spec } from './projects';
import { think } from './rivals';
import { fill, freeBoxes, hubOf, tradeDay, type Order } from './trade';
import { nextTrain, partsOf, pathOf, runTrains, startTrains, type Train } from './trains';
import { extend, fits, FLOORS, hasRoom, isYard, ITEMS, layout, MACHINES, RACK_STORE, rebuild, standard, statsOf, WAGE, WAGE_RANGE, WALLS, type FloorStyle, type Item, type Room, type RoomStats, type WallStyle } from './room';

export const ME = 0; // firma gracza jest zawsze pierwsza

export type Phase = 'toPickup' | 'loading' | 'toDropoff' | 'unloading';
export interface Vehicle {
  id: number;
  owner: number;
  kind: VehicleKind;
  from: string;
  to: string;
  product: Product;
  /** Liczba wagonów w zestawie; dla ciężarówek zawsze 1. */
  count: number;
  /** Pociąg, który ciągnie wagony; -1 = stoją na stacji. */
  train: number;
  /** Jaki model wiezie, gdy towar ma projekty. */
  model: string | null;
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
  /** Podział zapasu na modele: numer projektu, a przy zwykłym wyrobie `baseOf`. */
  kinds: Partial<Record<Product, Record<string, number>>>;
  /** Punkt ma tyle czynnych linii (a farma pól), ile wynosi jego poziom; cztery listy niżej mają wpis dla każdej z trzech. */
  models: string[]; // projekt, który robi linia; pusty = zwykły wyrób
  lines: number[]; // co robi linia albo co rośnie na polu: numer z `LINES`
  sown: number[]; // dzień, w którym nowy zasiew zacznie dawać plony
  runs: number[]; // 0..1, wygładzone wykorzystanie mocy każdej linii
  running: number; // to samo dla całego punktu
  price: Partial<Record<Retail, number>>;
  sales: Partial<Record<Retail, number>>; // t dziennie, wygładzone
  month: number; // wynik w tym miesiącu
  last: number;
  /** Dzień otwarcia punktu, który miasto dopiero buduje; 0 = działa, -1 = jeszcze nie zaczęto. */
  open: number;
  /** Trwająca rozbudowa: poziom wzrośnie w dniu `until`. */
  build: { from: number; until: number } | null;
  /** Wnętrze urządzone przez gracza; null = fabryczne wyposażenie. */
  room: Room | null;
  /** Liczba pracowników; null = zawsze tylu, ilu trzeba. */
  staff: number | null;
  wage: number; // zł miesięcznie na osobę
}
/** Umowa na reklamę w jednym miejscu. */
export interface Ad {
  spot: string;
  owner: number;
  until: number;
}
export type LedgerKey = 'shop' | 'export' | 'import' | 'freight' | 'upkeep' | 'wages' | 'ads' | 'vehicles' | 'interest' | 'invest';
export type Ledger = Record<LedgerKey, number>;
export interface Company {
  id: number;
  name: string;
  color: string;
  logo: string;
  /** Działka centrali; null, dopóki gracz jej nie kupi. */
  hq: string | null;
  home: number; // miasto centrali, -1 bez centrali
  ai: { focus: Retail[]; next: number } | null;
  money: number;
  loan: number;
  month: Ledger;
  lastMonth: Ledger;
  history: number[]; // wartość firmy na koniec miesiąca
  redMonths: number;
  bankrupt: boolean;
  sold: Record<Retail | 'export', number>;
  /** Projekty firmy: auta i inne towary. */
  designs: Design[];
  /** Własne kontenery, sprowadzony towar czekający na odbiór i liczba zakończonych umów eksportowych. */
  boxes: number;
  yard: Record<Hub, Partial<Record<Product, number>>>;
  deals: number;
}
export interface CityState {
  population: number;
  /** Ludzie, których ściągnęły nowe miejsca pracy, a którzy jeszcze się nie wprowadzili. */
  coming: number;
  /** Cena drobnych sklepów spoza firm. */
  local: Record<Retail, number>;
  /** Jaka część popytu jest zaspokajana przez firmy, wygładzona. */
  served: Record<Retail, number>;
}
export interface News {
  day: number;
  company: number; // -1 = wiadomość z miasta
  text: string;
}
export interface State {
  version: 12;
  world: number; // numer świata: z niego powstaje cała mapa
  day: number;
  difficulty: Difficulty;
  companies: Company[];
  cities: CityState[];
  sites: Record<string, SiteState>;
  vehicles: Vehicle[];
  trains: Train[]; // powstają z linii kolejowych, gdy lista jest pusta
  ads: Ad[];
  orders: Order[];
  /** Tony z ostatnich zleceń u partnerów; im więcej, tym gorsza cena. */
  abroad: Record<string, number>;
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
  rivals: number;
  difficulty: Difficulty;
}
export const DEFAULT_FOUNDING: Founding = { name: 'Moja Firma', color: COLORS[0]!, logo: 'gwiazda', rivals: 4, difficulty: 'normal' };

const emptyLedger = (): Ledger => ({ shop: 0, export: 0, import: 0, freight: 0, upkeep: 0, wages: 0, ads: 0, vehicles: 0, interest: 0, invest: 0 });
export const total = (l: Ledger, invest = false): number => l.shop + l.export + l.import + l.freight + l.upkeep + l.wages + l.ads + l.vehicles + l.interest + (invest ? l.invest : 0);
const perRetail = (v: (p: Retail) => number) => Object.fromEntries(RETAIL_IDS.map((p) => [p, v(p)])) as Record<Retail, number>;

const trio = <T>(v: T): T[] => Array.from({ length: UNITS }, () => v);
const idle = () => ({ level: 1, stock: {}, kinds: {}, models: trio(''), lines: trio(0), sown: trio(0), runs: trio(0), running: 0, price: {}, sales: {}, month: 0, last: 0, build: null, room: null, staff: null, wage: WAGE });
const blank = (p: Place, owner = -1): SiteState => ({ owner, open: p.grow > 0 ? -1 : 0, ...idle() });

export function newState(map: MapData, f: Founding = DEFAULT_FOUNDING): State {
  const colors = COLORS.filter((c) => c !== f.color);
  const cash = START_MONEY * LEVELS_AI[f.difficulty].money;
  // konkurenci mają już małe biura w różnych miastach; gracz wybiera miejsce sam
  const homes = map.cities.map((c) => c.id).sort((a, b) => map.cities[b]!.radius - map.cities[a]!.radius);
  const office = (city: number) => map.places.filter((p) => p.type === 'hq' && p.city === city)[1]!.id;
  const company = (id: number, name: string, color: string, logo: string, home: number, focus: Retail[] | null): Company => ({
    id, name, color, logo, home, hq: home < 0 ? null : office(home), ai: focus ? { focus: [...focus], next: 1 + id * 2 } : null, money: focus ? cash : START_MONEY, loan: 0,
    month: emptyLedger(), lastMonth: emptyLedger(), history: [], redMonths: 0, bankrupt: false, sold: { ...perRetail(() => 0), export: 0 }, designs: firstDesigns(), boxes: 0, yard: { port: {}, airport: {} }, deals: 0,
  });
  const first = Math.floor(map.seed % RIVALS.length);
  const companies = [company(ME, f.name, f.color, f.logo, -1, null)];
  for (let i = 0; i < Math.min(f.rivals, RIVALS.length); i++) {
    const r = RIVALS[(first + i) % RIVALS.length]!;
    companies.push(company(i + 1, r.name, colors[i]!, r.logo, homes[i]!, r.focus));
  }
  const sites: Record<string, SiteState> = {};
  for (const p of map.places) {
    const owner = companies.findIndex((c) => c.hq === p.id);
    sites[p.id] = blank(p, owner);
  }
  return {
    version: 12, world: map.seed, day: 0, difficulty: f.difficulty, companies,
    cities: map.cities.map((c) => ({ population: CITIES[c.kind].population, coming: 0, local: perRetail((p) => RETAIL[p].ref), served: perRetail(() => 0) })),
    sites, vehicles: [], trains: [], ads: [], orders: [], abroad: {}, nextId: 1, exportMod: Object.fromEntries(PRODUCT_IDS.map((p) => [p, 1])) as Record<Product, number>,
    goals: [], news: [], seed: map.seed ^ 0x5bd1e995,
  };
}

/** Zapis ze starszej wersji: fabryczne wnętrza, jeden model auta, pociągi firm zamieniają się we własne wagony, a mleko z farmy czeka na pakowanie. */
export function upgradeSave(s: State): State {
  // przed wersją 10 cały punkt robił jedno: wszystkie linie dostają to samo
  type Old = Omit<SiteState, 'sown'> & { model?: string; line?: number; sown?: number | number[]; cars?: Record<string, number> };
  for (const st of Object.values(s.sites) as Old[]) {
    const sown = st.sown ?? 0;
    Object.assign(st, {
      room: st.room ?? null, staff: st.staff ?? null, wage: st.wage ?? WAGE, kinds: st.kinds ?? (st.cars ? { car: st.cars } : {}),
      models: st.models ?? trio(st.model ?? 'mini'), lines: st.lines ?? trio(st.line ?? 0), sown: Array.isArray(sown) ? sown : trio(sown), runs: st.runs ?? trio(st.running),
    });
    delete st.model;
    delete st.line;
    delete st.cars;
  }
  for (const [id, st] of Object.entries(s.sites)) {
    if (!id.startsWith('dairy') || st.stock.milk === undefined) continue;
    st.stock.rawmilk = st.stock.milk;
    delete st.stock.milk;
  }
  for (const c of s.companies) for (const p of RETAIL_IDS) c.sold[p] ??= 0;
  for (const c of s.cities) for (const p of RETAIL_IDS) {
    c.local[p] ??= RETAIL[p].ref;
    c.served[p] ??= 0;
  }
  for (const p of PRODUCT_IDS) s.exportMod[p] ??= 1;
  for (const c of s.companies) {
    for (const l of [c.month, c.lastMonth]) Object.assign(l, { wages: l.wages ?? 0, freight: l.freight ?? 0 });
    c.boxes ??= 0;
    c.yard ??= { port: {}, airport: {} };
    c.deals ??= 0;
    // przed wersją 12 projekty miały tylko auta, po jednym na formę
    if (!Array.isArray(c.designs)) {
      const old = c as unknown as { designs?: Record<string, number>; soldCars?: Record<string, number> };
      const [days, sold] = [old.designs ?? { mini: 0 }, old.soldCars ?? {}];
      const [base] = firstDesigns();
      c.designs = Object.entries(days).map(([form, day]) => ({ ...base!, id: form, form, name: FORMS.car[form]!.name, day, sold: sold[form] ?? 0 }));
      delete old.soldCars;
    }
  }
  s.trains ??= [];
  s.orders ??= [];
  s.abroad ??= {};
  for (const v of s.vehicles) {
    v.count ??= 1;
    v.train ??= -1;
    v.model ??= null;
    const old = { loco_steam: [3, 120_000], loco_diesel: [5, 290_000] }[v.kind as string];
    if (!old) continue;
    Object.assign(v, { kind: 'wagon', count: old[0]!, cargo: 0, phase: 'loading', wait: 0 });
    s.companies[v.owner]!.money += Math.max(0, old[1]! - old[0]! * VEHICLES.wagon.price);
  }
  // dawniej punkt mógł wysyłać towar wszędzie: dostaje poziom, który pozwala obsłużyć dotychczasowe trasy
  if (s.version < 9) for (const [id, st] of Object.entries(s.sites)) {
    const to = new Set(s.vehicles.filter((v) => v.from === id && v.owner === st.owner).map((v) => v.to));
    if (st.owner >= 0 && id !== 'port' && id !== 'airport') st.level = Math.max(st.level, Math.min(LEVELS.length, to.size));
  }
  // przed wersją 11 zakład był jedną halą bez magazynu, a mleczarnia nie miała pastwisk
  if (s.version < 11) for (const [id, st] of Object.entries(s.sites)) {
    const type = id.replace(/\d+$/, '') as Works;
    if (!st.room || !(type in MACHINES) || type === 'farm') continue;
    const { room, refund } = rebuild(type, st.level, st.room);
    Object.assign(st, { room, staff: null });
    if (st.owner >= 0) s.companies[st.owner]!.money += refund;
  }
  return Object.assign(s, { version: 12 });
}

export interface Goal {
  id: string;
  text: string;
  reward: number;
  show?: SiteType; // gdzie na mapie szukać tego, o co prosi cel
  done: (sim: Sim) => boolean;
}
export const GOALS: Goal[] = [
  { id: 'works', text: 'Kup pierwszy zakład, na przykład farmę', reward: 0, show: 'farm', done: (s) => s.sitesOf(ME).some((p) => !!SITES[p.type as SiteType].recipe && !SITES[p.type as SiteType].pull) },
  { id: 'shop', text: 'Kup sklep', reward: 5_000, show: 'kiosk', done: (s) => s.sitesOf(ME).some((p) => !!SITES[p.type as SiteType].pull) },
  { id: 'pack', text: 'Kup pakowalnię: mleko, ziemniaki i warzywa muszą przez nią przejść przed sklepem', reward: 10_000, show: 'packer', done: (s) => s.sitesOf(ME).some((p) => p.type === 'packer') },
  { id: 'route', text: 'Sprzedaj pierwszy towar we własnym sklepie', reward: 10_000, show: 'kiosk', done: (s) => RETAIL_IDS.some((p) => s.me.sold[p] > 0) },
  { id: 'inside', text: 'Zajrzyj do środka swojego punktu i dostaw coś od siebie', reward: 10_000, done: (s) => s.sitesOf(ME).some((p) => s.site(p.id).room) },
  { id: 'food', text: 'Sprzedaj 100 ton jedzenia', reward: 25_000, show: 'supermarket', done: (s) => s.me.sold.bread + s.me.sold.milk + s.me.sold.spuds + s.me.sold.greens >= 100 },
  { id: 'train', text: 'Doczep własny wagon do pociągu', reward: 20_000, done: (s) => s.state.vehicles.some((v) => v.owner === ME && VEHICLES[v.kind].rail) },
  { id: 'cities', text: 'Miej sklepy w 3 miastach', reward: 30_000, show: 'store', done: (s) => new Set(s.sitesOf(ME).filter((p) => SITES[p.type as SiteType].pull).map((p) => p.city)).size >= 3 },
  { id: 'ad', text: 'Wykup reklamę w mieście, w którym masz sklep', reward: 10_000, done: (s) => s.state.ads.some((a) => a.owner === ME && s.sitesOf(ME).some((p) => p.city === s.spot(a.spot).city && SITES[p.type as SiteType].pull)) },
  { id: 'hq', text: 'Rozbuduj centralę do biurowca', reward: 30_000, done: (s) => s.hqLevel(ME) >= 2 },
  { id: 'mall', text: 'Kup centrum handlowe', reward: 40_000, show: 'mall', done: (s) => s.sitesOf(ME).some((p) => p.type === 'mall') },
  { id: 'abroad', text: 'Zrealizuj zamówienie eksportowe', reward: 40_000, show: 'port', done: (s) => s.me.deals > 0 },
  { id: 'tv', text: 'Sprzedaj 50 ton telewizorów', reward: 60_000, show: 'electro', done: (s) => s.me.sold.tv >= 50 },
  { id: 'car', text: 'Sprzedaj 50 ton samochodów', reward: 100_000, show: 'carplant', done: (s) => s.me.sold.car >= 50 },
  { id: 'model', text: 'Zaprojektuj własny model: mebel, rower, grę albo auto', reward: 50_000, done: (s) => s.me.designs.length > 1 },
  { id: 'tower', text: 'Postaw wieżowiec firmy', reward: 250_000, show: 'hqbig', done: (s) => s.hqLevel(ME) >= 5 },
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
  private readonly spots: Map<string, Spot>;
  /** Umowy reklamowe według miejsca; odtwarzane ze stanu. */
  private readonly contracts = new Map<string, Ad>();
  /** Suma premii z reklam: miasto -> firma -> ułamek przychodu. */
  private boost: number[][] = [];
  /** Policzone wnętrza; wpis znika przy każdej zmianie w środku. */
  private readonly rooms = new Map<string, RoomStats>();

  constructor(readonly map: MapData, public state: State = newState(map)) {
    this.net = new Network(map);
    for (const p of map.places) state.sites[p.id] ??= blank(p); // punkt, którego nie było w starszym zapisie
    this.shops = map.cities.map((c) => map.places.filter((p) => p.city === c.id && SITES[p.type as SiteType].pull).map((p) => p.id));
    this.spots = new Map(map.spots.map((q) => [q.id, q]));
    for (const a of state.ads) this.contracts.set(a.spot, a);
    this.countAds();
    this.packMilk();
    if (!state.trains.length) state.trains = startTrains(this.net);
  }

  // --- odczyt ---------------------------------------------------------------
  get me(): Company {
    return this.state.companies[ME]!;
  }

  vehicle(id: number): Vehicle | undefined {
    return this.state.vehicles.find((v) => v.id === id);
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
    const { lines, level } = this.state.sites[id]!;
    return defOf(this.type(id), lines.slice(0, level));
  }

  city(id: string): City {
    return this.map.cities[this.place(id).city]!;
  }

  site(id: string): SiteState {
    return this.state.sites[id]!;
  }

  spot(id: string): Spot {
    return this.spots.get(id)!;
  }

  /** Etap budowy punktu: 0 = pusta działka, 1 = wykop, 2 = stan surowy, 3 = gotowy. */
  stage(id: string): 0 | 1 | 2 | 3 {
    const { open } = this.site(id);
    if (open < 0) return 0;
    const left = open - this.state.day;
    return left <= 0 ? 3 : left > 22 ? 1 : 2;
  }

  isOpen(id: string): boolean {
    const { open } = this.site(id);
    return open >= 0 && open <= this.state.day;
  }

  /** Jak daleko od rynku sięga teraz zabudowa miasta. */
  spread(city: number): number {
    return spread(this.map.cities[city]!.kind, this.state.cities[city]!.population);
  }

  // --- centrala ---------------------------------------------------------------
  /** Poziom centrali 1..5; 0 = firma jeszcze jej nie ma. Duży teren w budowie działa jak wieża. */
  hqLevel(who: number): number {
    const { hq } = this.company(who);
    return hq ? this.site(hq).level : 0;
  }

  siteLimit(who: number): number {
    return HQ[this.hqLevel(who) - 1]?.sites ?? 0;
  }

  /** Cena działki z pierwszym poziomem: w dużym mieście i blisko rynku drożej. */
  hqPrice(id: string): number {
    const p = this.place(id);
    const c = this.map.cities[p.city]!;
    const far = Math.hypot(p.x + p.w / 2 - c.x, p.y + p.d / 2 - c.y) / c.radius;
    const k = (0.75 + 0.5 * Math.min(1, this.state.cities[c.id]!.population / 60_000)) * (1.25 - 0.5 * Math.min(1, far * 1.5));
    return Math.round((HQ[p.type === 'hq' ? 0 : 3]!.price * k) / 1000) * 1000;
  }

  /** Kupno centrali; dotychczasowa idzie na sprzedaż. */
  buyHq(id: string, who = ME): boolean {
    const st = this.site(id);
    const c = this.company(who);
    if (!isHq(this.type(id)) || st.owner >= 0 || !this.spend(who, this.hqPrice(id), 'invest')) return false;
    const old = c.hq;
    c.hq = id;
    c.home = this.place(id).city;
    st.owner = who;
    if (this.type(id) === 'hqbig') {
      st.level = 3;
      st.build = { from: this.state.day, until: this.state.day + HQ[3]!.days };
    } else this.settle(c.home, HQ[0]!.people);
    if (old) {
      this.book(who, 'invest', this.hqValue(old) * SELL_BACK);
      this.free(old);
    }
    this.changes++;
    this.report(who, `${old ? 'przenosi centralę' : 'otwiera centralę'}: ${this.map.cities[c.home]!.name}`);
    return true;
  }

  private hqValue(id: string): number {
    const big = this.type(id) === 'hqbig';
    let sum = 0;
    for (let l = big ? 4 : 1; l <= this.site(id).level; l++) sum += HQ[l - 1]!.price;
    return Math.max(sum, HQ[big ? 3 : 0]!.price);
  }

  /** Cena następnego poziomu centrali; null, gdy na tej działce wyżej się nie da. */
  hqUpgradePrice(who: number): number | null {
    const { hq } = this.company(who);
    if (!hq) return null;
    const { level } = this.site(hq);
    return level >= HQ_TOP[this.type(hq) as 'hq' | 'hqbig'] ? null : HQ[level]!.price;
  }

  upgradeHq(who = ME): boolean {
    const { hq } = this.company(who);
    const cost = this.hqUpgradePrice(who);
    if (!hq || cost === null || this.site(hq).build || !this.spend(who, cost, 'invest')) return false;
    const { day } = this.state;
    this.site(hq).build = { from: day, until: day + HQ[this.site(hq).level]!.days };
    this.changes++;
    this.report(who, `rozbudowuje centralę: ${this.city(hq).name}`);
    return true;
  }

  private settle(city: number, people: number): void {
    this.state.cities[city]!.coming += people;
  }

  // --- reklama ------------------------------------------------------------------
  ad(spot: string): Ad | undefined {
    return this.contracts.get(spot);
  }

  /** Miejsca na reklamę, które już istnieją w mieście. */
  spotsIn(city: number): Spot[] {
    const now = this.spread(city);
    return this.map.spots.filter((q) => q.city === city && q.grow <= now);
  }

  /** Ułamek przychodu, jaki daje jedno miejsce: od 1% w miasteczku do 5% w wielkim mieście. */
  adPower(spot: string): number {
    const { kind, city } = this.spot(spot);
    const big = Math.min(1, this.state.cities[city]!.population / 200_000) ** 0.6;
    return Math.round(Math.min(5, Math.max(1, (1.2 + 4 * big) * ADS[kind].pull)) * 10) / 1000;
  }

  adPrice(spot: string): number {
    const pop = this.state.cities[this.spot(spot).city]!.population;
    return Math.round((1500 + this.adPower(spot) * 100 * pop * 0.09) / 100) * 100;
  }

  /** Łączna premia firmy z reklam w mieście. */
  adBoost(city: number, who: number): number {
    return this.boost[city]?.[who] ?? 0;
  }

  private countAds(): void {
    this.boost = this.map.cities.map(() => this.state.companies.map(() => 0));
    for (const a of this.contracts.values()) this.boost[this.spot(a.spot).city]![a.owner]! += this.adPower(a.spot);
  }

  /** Nowa umowa na pół roku albo przedłużenie własnej. */
  buyAd(spot: string, who = ME): boolean {
    const old = this.ad(spot);
    const { day } = this.state;
    if (this.spot(spot).grow > this.spread(this.spot(spot).city)) return false;
    if (old && (old.owner !== who || old.until - day > AD_DAYS)) return false;
    if (!this.spend(who, this.adPrice(spot), 'ads')) return false;
    if (old) old.until += AD_DAYS;
    else {
      const a = { spot, owner: who, until: day + AD_DAYS };
      this.state.ads.push(a);
      this.contracts.set(spot, a);
    }
    this.countAds();
    this.changes++;
    return true;
  }

  private dropAds(gone: (a: Ad) => boolean): void {
    const out = this.state.ads.filter(gone);
    if (!out.length) return;
    this.state.ads = this.state.ads.filter((a) => !gone(a));
    for (const a of out) this.contracts.delete(a.spot);
    this.countAds();
    this.changes++;
    const mine = out.filter((a) => a.owner === ME);
    if (mine.length) this.notices.push({ text: `Skończyła się umowa na reklamę: ${mine.slice(0, 3).map((a) => `${ADS[this.spot(a.spot).kind].name.toLowerCase()}, ${this.map.cities[this.spot(a.spot).city]!.name}`).join('; ')}${mine.length > 3 ? ` i ${mine.length - 3} inne` : ''}`, tone: 'info' });
  }

  // --- odczyt punktów --------------------------------------------------------------
  /** Nazwa z miastem, bo zakładów tego samego rodzaju jest po kilka. */
  name(id: string): string {
    return `${this.def(id).name}, ${this.city(id).name}`;
  }

  /** Punkty firmy bez centrali. */
  sitesOf(who: number): Place[] {
    return this.map.places.filter((p) => !isHq(p.type) && this.state.sites[p.id]!.owner === who);
  }

  retailIn(city: number): string[] {
    return this.shops[city]!;
  }

  // --- wnętrza ------------------------------------------------------------------
  /** Wnętrze punktu; samego obiektu nie wolno zmieniać poza metodami poniżej. */
  room(id: string): Room {
    return this.site(id).room ?? layout(this.type(id) as Works | Retailer, this.site(id).level);
  }

  stats(id: string): RoomStats {
    if (!this.site(id).room) return standard(this.type(id) as Works | Retailer, this.site(id).level);
    let out = this.rooms.get(id);
    if (!out) this.rooms.set(id, (out = statsOf(this.room(id), this.type(id) as Works | Retailer)));
    return out;
  }

  private norm(id: string): RoomStats {
    return standard(this.type(id) as Works | Retailer, this.site(id).level);
  }

  /** Magazyn na jeden towar: w sklepie zależy od liczby półek, regały magazynowe dodają resztę. */
  capacity(id: string, p?: Product): number {
    const def = this.def(id);
    const st = this.site(id);
    if (!hasRoom(this.type(id))) return WORKS_STORE;
    const [now, norm] = [this.stats(id), this.norm(id)];
    const base = (def.store ?? WORKS_STORE) * st.level;
    const part = def.pull && p && def.sells!.includes(p as Retail) ? (now.shelves[p as Retail] ?? 0) / (norm.shelves[p as Retail] ?? 1) : 1;
    return Math.max(1, Math.round(base * part + (now.racks - norm.racks) * RACK_STORE));
  }

  crew(id: string): number {
    return this.stats(id).crew;
  }

  staff(id: string): number {
    return Math.min(this.site(id).staff ?? 99, this.crew(id));
  }

  /** Zapał załogi: rośnie z pensją, a w zakładzie także z wygodą. */
  mood(id: string): number {
    const cosy = this.def(id).pull ? 0 : this.stats(id).charm * 0.4;
    return Math.min(1.25, Math.max(0.6, 1 + (this.site(id).wage / WAGE - 1) * 0.6) + cosy);
  }

  /** Jak dobrze załoga obsługuje punkt; 1 = pełna obsada za zwykłą pensję. */
  service(id: string): number {
    const need = this.crew(id);
    return need ? Math.min(1, this.staff(id) / need) ** 0.8 * this.mood(id) : 0;
  }

  /** Kolejka przy kasach; 1 = kas jest dość. */
  queue(id: string): number {
    const { stands, checkouts } = this.stats(id);
    return Math.min(1, checkouts / Math.max(1, Math.ceil(stands / 6))) ** 0.5;
  }

  wages(id: string): number {
    return (this.staff(id) * this.site(id).wage) / DAYS_PER_MONTH;
  }

  private edit(id: string, cost: number, change: (r: Room) => boolean | void): boolean {
    const st = this.site(id);
    if (st.owner !== ME || !hasRoom(this.type(id))) return false;
    const r = structuredClone(this.room(id));
    if (change(r) === false || (cost > 0 && !this.spend(ME, cost, 'invest'))) return false;
    if (cost < 0) this.book(ME, 'invest', -cost);
    st.room = r;
    this.rooms.delete(id);
    return true;
  }

  putItem(id: string, i: Item): boolean {
    return this.edit(id, ITEMS[i.kind].price, (r) => fits(r, i) && !!r.items.push({ ...i }));
  }

  moveItem(id: string, k: number, i: Item): boolean {
    return this.edit(id, 0, (r) => fits(r, i, k) && !!(r.items[k] = { ...i }));
  }

  dropItem(id: string, k: number): boolean {
    const i = this.room(id).items[k];
    return !!i && this.edit(id, -ITEMS[i.kind].price * SELL_BACK, (r) => void r.items.splice(k, 1));
  }

  /** Koszt nowej podłogi albo ścian w całej sali. */
  stylePrice(id: string, what: 'floor' | 'wall', style: string): number {
    const { w, d } = this.room(id);
    return what === 'floor' ? w * d * FLOORS[style as FloorStyle].price : (w + d) * 3 * WALLS[style as WallStyle].price;
  }

  restyle(id: string, what: 'floor' | 'wall', style: string): boolean {
    if (this.room(id)[what] === style) return false;
    return this.edit(id, this.stylePrice(id, what, style), (r) => void Object.assign(r, { [what]: style }));
  }

  setStaff(id: string, n: number | null): void {
    this.site(id).staff = n === null ? null : Math.min(this.crew(id), Math.max(0, n));
  }

  setWage(id: string, wage: number): void {
    this.site(id).wage = Math.min(WAGE_RANGE[1], Math.max(WAGE_RANGE[0], Math.round(wage / 100) * 100));
  }

  upkeep(id: string): number {
    const st = this.site(id);
    if (isHq(this.type(id))) return HQ[st.level - 1]!.upkeep;
    const home = st.owner >= 0 && this.company(st.owner).home === this.place(id).city;
    return this.def(id).upkeep * LEVELS[st.level - 1]!.upkeep * (home ? 1 - HQ[this.hqLevel(st.owner) - 1]!.saving : 1);
  }

  bonus(id: string): number {
    return CITY_ROLE[this.city(id).kind].bonus[this.type(id)] ?? 1;
  }

  /** Wydajność całego punktu w t dziennie. */
  rate(id: string, level = this.site(id).level): number {
    let sum = 0;
    for (let k = 0; k < level; k++) sum += this.unitRate(id, k);
    return sum;
  }

  /** Wydajność jednej linii albo pola: maszyny, do których da się dojść, i załoga, która je obsługuje. */
  unitRate(id: string, k: number): number {
    const st = this.site(id);
    const recipe = defOf(this.type(id), st.lines[k]).recipe;
    if (!recipe || st.sown[k]! > this.state.day) return 0;
    const part = LEVELS[k]!.rate - (LEVELS[k - 1]?.rate ?? 0);
    return recipe.rate * part * this.bonus(id) * this.gear(id, k) * this.service(id) * this.spec(st.owner, recipe.out, this.lineDesign(id, k)).pace;
  }

  /** Ile towaru punkt naprawdę teraz robi, w t dziennie. */
  output(id: string, p: Product): number {
    return (this.def(id).recipes ?? []).reduce((a, r, k) => a + (r.out === p ? this.unitRate(id, k) * this.site(id).runs[k]! : 0), 0);
  }

  /** Wyposażenie linii: 1 = tyle maszyn co fabrycznie. Ciągniki pracują po kolei na wszystkich polach. */
  gear(id: string, k: number): number {
    if (k >= this.site(id).level) return 1;
    const [now, norm] = [this.stats(id), this.norm(id)];
    return Math.min(1.8, isYard(this.type(id)) ? now.machines / norm.machines : now.lines[k]! / norm.lines[k]!);
  }

  /** Siła przyciągania klientów po dany towar: wielkość sklepu, liczba półek, wystrój, kolejki i obsługa. */
  pull(id: string, p?: Retail): number {
    const def = this.def(id);
    if (!def.pull) return 0;
    const [now, norm] = [this.stats(id), this.norm(id)];
    const size = p ? (now.shelves[p] ?? 0) / (norm.shelves[p] ?? 1) : now.stands / norm.stands;
    return def.pull * (1 + (this.site(id).level - 1) * 0.45) * Math.min(1.6, Math.sqrt(size)) * (1 + now.charm) * this.queue(id) * this.service(id);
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
    return isHub(this.type(id)) || (!isHq(this.type(id)) && this.site(id).owner === who);
  }

  /** Ile włożono w punkt, licząc rozbudowę. */
  value(id: string): number {
    if (isHq(this.type(id))) return this.hqValue(id);
    const { price } = this.def(id);
    let sum = price;
    for (let l = 1; l < this.site(id).level; l++) sum += price * 0.7 * l;
    return this.site(id).room ? sum + this.stats(id).value - this.norm(id).value : sum;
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
    if (c.hq) sum += this.hqValue(c.hq) * 0.8;
    for (const v of this.state.vehicles) if (v.owner === who) sum += VEHICLES[v.kind].price * v.count * SELL_BACK;
    return Math.round(sum + c.boxes * BOX.price * SELL_BACK);
  }

  /** Odległość bram po siatce ulic w metrach; szybkie przybliżenie do porównań. */
  far(a: string, b: string): number {
    const [p, q] = [this.place(a).gate, this.place(b).gate];
    return (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1])) * TILE;
  }

  /** Co firma może wywozić z portu albo z lotniska: surowce kupowane na miejscu i towar z własnych zleceń. */
  hubGoods(hub: Hub, who = ME): Product[] {
    const out = new Set<Product>(hub === 'port' ? IMPORTS : []);
    for (const [p, q] of Object.entries(this.company(who).yard[hub]) as [Product, number][]) if (q > 0.05) out.add(p);
    for (const o of this.state.orders) if (o.owner === who && o.dir === 'import' && hubOf(o.way) === hub) out.add(o.product);
    for (const v of this.state.vehicles) if (v.owner === who && v.from === hub) out.add(v.product);
    return CARGO.filter((p) => out.has(p));
  }

  /** Pojazdy czekają na własny import, zamiast dokupować ten sam towar na miejscu. */
  buysHere(hub: Hub, p: Product, who = ME): boolean {
    return hub === 'port' && IMPORTS.includes(p) && !this.state.orders.some((o) => o.owner === who && o.dir === 'import' && o.way === 'sea' && o.product === p);
  }

  /** Dostępne trasy firmy: skąd, dokąd i z czym. */
  routes(kind: VehicleKind, only?: string, who = ME): Route[] {
    const { rail } = VEHICLES[kind];
    const out: Route[] = [];
    const mine = this.map.places.filter((p) => this.usable(p.id, who));
    for (const a of mine) {
      if (only && a.id !== only) continue;
      const goods = isHub(a.type) ? this.hubGoods(a.type, who) : (this.def(a.id).makes ?? []).filter((p) => !isService(p));
      for (const product of goods) for (const b of mine) {
        if (b === a || (isHub(a.type) && isHub(b.type)) || !this.def(b.id).accepts.includes(product) || (rail && a.city === b.city)) continue;
        out.push({ from: a.id, to: b.id, product });
      }
    }
    return out;
  }

  /** Dokąd punkt już wysyła towar; `except` pomija pojazd, któremu właśnie zmieniamy trasę. */
  outlets(from: string, who = ME, except = -1): string[] {
    return [...new Set(this.state.vehicles.filter((v) => v.owner === who && v.from === from && v.id !== except).map((v) => v.to))];
  }

  /** Punkt na poziomie 1 zaopatruje jeden punkt, na 2 dwa, a na 3 trzy. Port i lotnisko wydają towar wszystkim. */
  canServe(from: string, to: string, who = ME, except = -1): boolean {
    if (isHub(this.type(from))) return true;
    const now = this.outlets(from, who, except);
    return now.includes(to) || now.length < this.site(from).level;
  }

  /** Długość trasy w metrach. */
  distance(kind: VehicleKind, from: string, to: string): number {
    return (VEHICLES[kind].rail ? this.net.train(from, to) : this.net.truck(from, to)).length;
  }

  /** Trasa pojazdu; wagony poza pociągiem stoją na jej początku. */
  path(v: Vehicle): Path {
    const back = v.phase === 'toPickup' || v.phase === 'loading';
    const [a, b] = back ? [v.to, v.from] : [v.from, v.to];
    return VEHICLES[v.kind].rail ? this.net.train(a, b) : this.net.truck(a, b);
  }

  pose(v: Vehicle, back = 0): Pose {
    if (!VEHICLES[v.kind].rail) return this.path(v).at(v.s - back);
    const t = this.state.trains[v.train];
    if (t) return pathOf(this.net, t).at(t.s - back - (partsOf(this, t).find((q) => q.set === v)?.back ?? 0));
    const waits = v.phase === 'toDropoff' || v.phase === 'toPickup';
    return this.path(v).at(waits ? 0 : Infinity);
  }

  capacityOf(v: Vehicle): number {
    return VEHICLES[v.kind].capacity * v.count;
  }

  /** Za ile dni przyjedzie pociąg, na który czekają wagony. */
  trainIn(v: Vehicle): number {
    return nextTrain(this, v) / DAY_SECONDS;
  }

  // --- projekty aut i innych towarów ----------------------------------------------------
  design(who: number, id: string): Design | undefined {
    return this.state.companies[who]?.designs.find((d) => d.id === id);
  }

  /** Czynne projekty firmy, także te, nad którymi jeszcze pracuje. */
  designsOf(p: Product, who = ME): Design[] {
    return this.company(who).designs.filter((d) => d.product === p && !d.old);
  }

  /** Dni od premiery albo odświeżenia; ujemne = projekt trwa. */
  age(d: Design): number {
    return this.state.day - d.day;
  }

  ready(d: Design | undefined): d is Design {
    return !!d && !d.old && this.age(d) >= 0;
  }

  /** Nowość przyciąga klientów przez rok, potem model się starzeje. */
  fresh(d: Design): number {
    const months = Math.max(0, this.age(d)) / DAYS_PER_MONTH;
    return Math.max(0.7, 1.1 - Math.max(0, months - 12) * 0.012);
  }

  spec(who: number, p: Product, id: string): Spec {
    const d = this.design(who, id);
    return d && d.product === p ? specOf(d) : PLAIN;
  }

  /** Nowy projekt; zwraca go, jeśli firmę na niego stać. */
  draw(draft: Draft, who = ME): Design | null {
    const c = this.company(who);
    if (!validDraft(draft) || this.designsOf(draft.product, who).length >= DESIGNS_MAX || !this.spend(who, draftPrice(draft), 'invest')) return null;
    const name = draft.name.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) || FORMS[draft.product][draft.form]!.name;
    const d: Design = { ...draft, parts: [...draft.parts], name, id: `p${this.state.nextId++}`, day: Math.floor(this.state.day) + designDays(draft.product), sold: 0 };
    c.designs.push(d);
    this.changes++;
    return d;
  }

  redrawPrice(d: Design): number {
    return Math.round((draftPrice(d) * FACELIFT.cost) / 100) * 100;
  }

  /** Odświeżenie starszego modelu: znów jest nowością. */
  redraw(id: string, who = ME): boolean {
    const d = this.design(who, id);
    if (!this.ready(d) || this.age(d) < FACELIFT.after || !this.spend(who, this.redrawPrice(d), 'invest')) return false;
    d.day = Math.floor(this.state.day);
    this.changes++;
    this.report(who, `odświeża model: ${d.name}`);
    return true;
  }

  /** Wycofany model znika z linii, a zapas sprzedaje się do końca. */
  retire(id: string, who = ME): boolean {
    const d = this.design(who, id);
    if (!d || d.old || d.id === baseOf(d.product)) return false;
    d.old = true;
    for (const p of this.sitesOf(who)) {
      const st = this.site(p.id);
      st.models = st.models.map((m) => (m === id ? '' : m));
    }
    this.changes++;
    return true;
  }

  /** Model, który naprawdę robi linia; projekt innego towaru się nie liczy. */
  lineDesign(id: string, k: number): string {
    const st = this.site(id);
    const p = defOf(this.type(id), st.lines[k]).recipe!.out;
    const d = this.design(st.owner, st.models[k]!);
    return this.ready(d) && d.product === p ? d.id : baseOf(p);
  }

  /** Model na jednej linii; bez numeru na wszystkich, które robią ten towar. */
  setModel(id: string, m: string, who = ME, k = -1): boolean {
    const st = this.site(id);
    const d = this.design(who, m);
    const out = (n: number) => defOf(this.type(id), st.lines[n]).recipe?.out;
    if (st.owner !== who || k >= st.level || (m && !this.ready(d))) return false;
    if (d && !Array.from({ length: st.level }, (_, n) => n).some((n) => (k < 0 || n === k) && out(n) === d.product)) return false;
    st.models = st.models.map((old, n) => ((k < 0 && (!d || out(n) === d.product)) || n === k ? m : old));
    this.changes++;
    return true;
  }

  // --- linie i pola: zasiew, mąka, pakowany towar, produkt fabryki ---------------------------
  /** Koszt zmiany; linia, która jeszcze nic nie zrobiła, przestawia się za darmo. */
  linePrice(id: string, k = 0): number {
    return this.site(id).runs[k]! > 0 ? (LINES[this.type(id) as Works]?.price ?? 0) : 0;
  }

  /** Nowy towar na linii `k`: resztki starego idą na tani skup, a pojazdy dostają trasę, na której mają co wozić. */
  setLine(id: string, k: number, line: number, who = ME): boolean {
    const st = this.site(id);
    const cost = this.linePrice(id, k);
    if (st.owner !== who || k >= st.level || !LINES[this.type(id) as Works]?.list[line] || line === st.lines[k] || !this.spend(who, cost, 'invest')) return false;
    st.lines[k] = line;
    st.runs[k] = 0;
    if (this.type(id) === 'farm' && cost) st.sown[k] = Math.floor(this.state.day) + SOW_DAYS;
    const { makes, accepts } = this.def(id);
    const keep = new Set<Product>([...accepts, ...makes!]);
    for (const [p, q] of Object.entries(st.stock) as [Product, number][]) {
      if (keep.has(p)) continue;
      this.book(who, 'export', q * this.exportPrice(p) * 0.6);
      delete st.stock[p];
    }
    for (const v of this.state.vehicles.filter((q) => q.owner === who && (q.from === id || q.to === id))) this.redirect(v);
    this.changes++;
    return true;
  }

  /** Pojazd, którego towaru już nikt na trasie nie robi albo nie przyjmuje, dostaje najbliższy sensowny cel. */
  private redirect(v: Vehicle): void {
    const goods = this.routes(v.kind, v.from, v.owner);
    if (goods.some((r) => r.to === v.to && r.product === v.product)) return;
    // najpierw towar, którego nikt stąd jeszcze nie wozi
    const carried = new Set(this.state.vehicles.filter((o) => o !== v && o.owner === v.owner && o.from === v.from).map((o) => o.product));
    const near = goods.sort((a, b) => Number(carried.has(a.product)) - Number(carried.has(b.product)) || this.far(v.from, a.to) - this.far(v.from, b.to));
    const own = near.filter((r) => !isHub(this.type(v.from)) || r.product === v.product);
    // najpierw cel, który ten punkt po zmianie już zaopatruje, żeby nie przekroczyć jego poziomu
    const busy = new Set(this.state.vehicles.filter((o) => o !== v && o.owner === v.owner && o.from === v.from && own.some((r) => r.to === o.to && r.product === o.product)).map((o) => o.to));
    if (!isHub(this.type(v.from)) && busy.size >= this.site(v.from).level) own.splice(0, own.length, ...own.filter((r) => busy.has(r.to)));
    const r = own.find((q) => q.to === v.to) ?? own.find((q) => !isHub(this.type(q.to))) ?? own[0];
    if (r) this.assign(v, r);
    else this.sellVehicle(v.id);
  }

  /** Zapis sprzed pakowalni: firma wożąca mleko prosto z farmy dostaje najbliższą wolną pakowalnię, a każdy pojazd partnera na drugi odcinek. */
  private packMilk(): void {
    const old = this.state.vehicles.filter((v) => v.product === 'milk' && this.type(v.from) === 'dairy');
    for (const v of old) {
      const { from, to } = v;
      const near = this.map.places.filter((p) => p.type === 'packer').sort((a, b) => this.far(from, a.id) - this.far(from, b.id));
      const packer = near.find((p) => this.site(p.id).owner === v.owner) ?? near.find((p) => this.site(p.id).owner < 0);
      this.detach(v);
      Object.assign(v, { product: 'rawmilk', to: 'port', cargo: 0, phase: 'loading', wait: 0, blocked: 0 });
      if (packer) {
        if (this.site(packer.id).owner < 0) {
          this.site(packer.id).owner = v.owner;
          if (v.owner === ME) this.notices.push({ text: `Mleko trafia teraz do sklepów w kartonach. Dostajesz pakowalnię: ${this.city(packer.id).name}`, tone: 'good' });
        }
        // wagon nie pojedzie do punktu w tym samym mieście, więc pierwszy odcinek robi furgon
        if (VEHICLES[v.kind].rail && packer.city === this.place(from).city) Object.assign(v, { from: packer.id, to, product: 'milk' });
        else v.to = packer.id;
        const first = v.from === from;
        const kind = v.kind === 'wagon' ? 'truck_small' : v.kind;
        const extra: Vehicle = { ...v, id: this.state.nextId++, kind, count: 1, ...(first ? { from: packer.id, to, product: 'milk' as Product } : { from, to: packer.id, product: 'rawmilk' as Product }) };
        extra.s = this.path(extra).length;
        this.state.vehicles.push(extra);
      }
      v.s = this.path(v).length;
    }
    if (old.length) this.changes++;
  }

  /** Zapas towaru z podziałem na modele; to, czego nie opisano, jest zwykłym wyrobem. */
  kindsAt(id: string, p: Product): [string, number][] {
    const st = this.site(id);
    const base = baseOf(p);
    const list = Object.entries(st.kinds[p] ?? {}).filter(([, q]) => q > 1e-6);
    const rest = (st.stock[p] ?? 0) - list.reduce((a, [, q]) => a + q, 0);
    return rest > 1e-3 ? [...list.filter(([m]) => m !== base), [base, (st.kinds[p]?.[base] ?? 0) + rest]] : list;
  }

  private addKind(id: string, p: Product, m: string, q: number): void {
    const kinds = (this.site(id).kinds[p] ??= {});
    const now = (kinds[m] ?? 0) + q;
    if (now > 1e-6) kinds[m] = now;
    else delete kinds[m];
  }

  /** Jak bardzo klienci z miasta chcą model tej firmy; 1 = zwykły wyrób. */
  appeal(p: Product, m: string, city: number, who: number): number {
    const d = this.design(who, m);
    return d && d.product === p ? tasteOf(d, this.map.cities[city]!.kind) * this.fresh(d) : 1;
  }

  /** Oferta sklepu: im bardziej lubiane modele i im większy wybór, tym więcej klientów. */
  offer(id: string, p: Product): number {
    if (!isDesigned(p)) return 1;
    const list = this.kindsAt(id, p);
    const sum = list.reduce((a, [, q]) => a + q, 0);
    const { city } = this.place(id);
    const like = sum > 0 ? list.reduce((a, [m, q]) => a + q * this.appeal(p, m, city, this.site(id).owner), 0) / sum : 1;
    return like * (1 + 0.08 * Math.min(5, Math.max(0, list.filter(([, q]) => q > 0.5).length - 1)));
  }

  /** Auta firm na ulicach: losuje markę według udziału w sprzedaży w mieście. */
  street(city: number, r: number): { model: string; color: string } | null {
    for (const c of this.state.companies) {
      const part = this.share(city, 'car', c.id) * 0.7;
      if (r < part) {
        const sold = c.designs.filter((d) => d.product === 'car' && d.sold > 0);
        const d = sold[Math.floor((r / part) * sold.length)];
        return d ? { model: d.form, color: d.color || c.color } : null;
      }
      r -= part;
    }
    return null;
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

  /** Zapłata z kilku pozycji naraz: albo za wszystko, albo wcale. */
  pay(who: number, items: [LedgerKey, number][]): boolean {
    const sum = items.reduce((a, [, q]) => a + q, 0);
    if (this.company(who).money < sum) return this.spend(who, sum, items[0]![0]);
    for (const [key, q] of items) this.book(who, key, -q);
    return true;
  }

  /** Kupno (n > 0) albo sprzedaż wolnych kontenerów. */
  trade(n: number, who = ME): boolean {
    const c = this.company(who);
    if (n < 0) n = -Math.min(-n, Math.max(0, freeBoxes(this, who)));
    if (!n || (n > 0 && !this.spend(who, n * BOX.price, 'invest'))) return false;
    if (n < 0) this.book(who, 'invest', -n * BOX.price * SELL_BACK);
    c.boxes += n;
    this.changes++;
    return true;
  }

  report(who: number, text: string): void {
    const { news } = this.state;
    news.push({ day: this.state.day, company: who, text });
    if (news.length > 80) news.shift();
  }

  /** Większa liczba punktów wymaga większej centrali. */
  hasRoom(who: number): boolean {
    return this.sitesOf(who).length < this.siteLimit(who);
  }

  private slot(who: number): boolean {
    if (this.hasRoom(who)) return true;
    if (who === ME) this.notices.push({ text: this.me.hq ? `Twoja centrala obsłuży najwyżej ${this.siteLimit(who)} punktów. Najpierw ją rozbuduj.` : 'Najpierw kup centralę firmy.', tone: 'bad' });
    return false;
  }

  buySite(id: string, who = ME, line = 0): boolean {
    const st = this.site(id);
    const { price } = this.def(id);
    if (st.owner >= 0 || price === 0 || !this.isOpen(id) || !this.slot(who) || !this.spend(who, price, 'invest')) return false;
    st.owner = who;
    st.lines = trio(line);
    this.changes++;
    this.report(who, `kupuje: ${this.name(id)}`);
    return true;
  }

  /** Odkupienie punktu od konkurenta; jego pojazdy z tym punktem na trasie idą do sprzedaży. */
  takeOver(id: string, who = ME): boolean {
    const st = this.site(id);
    const seller = st.owner;
    const price = this.askingPrice(id);
    if (seller < 0 || seller === who || seller === ME || isHq(this.type(id)) || !this.slot(who) || !this.spend(who, price, 'invest')) return false;
    this.book(seller, 'invest', price);
    this.dropRoutes(id, seller);
    // projekty zostają u sprzedawcy, a zapas idzie dalej jako zwykły towar
    Object.assign(st, { owner: who, kinds: {}, models: trio('') });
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
    Object.assign(this.site(id), { owner: -1, ...idle() });
    this.rooms.delete(id);
    this.changes++;
  }

  private dropRoutes(id: string, who: number): void {
    for (const v of [...this.state.vehicles]) if (v.owner === who && (v.from === id || v.to === id)) this.sellVehicle(v.id);
  }

  upgrade(id: string, who = ME): boolean {
    const cost = this.upgradePrice(id);
    const st = this.site(id);
    if (st.owner !== who || cost === null || st.build || !this.spend(who, cost, 'invest')) return false;
    st.build = { from: this.state.day, until: this.state.day + UPGRADE_DAYS };
    return true;
  }

  /** Pojazd od razu z trasą; wagony kupuje się zestawem. */
  buyVehicle(kind: VehicleKind, r: Route, who = ME, count = 1): Vehicle | null {
    const ok = this.routes(kind, r.from, who).some((q) => q.to === r.to && q.product === r.product);
    const n = VEHICLES[kind].rail ? Math.min(WAGONS_MAX, Math.max(1, Math.round(count))) : 1;
    if (!ok || !this.canServe(r.from, r.to, who) || !this.spend(who, VEHICLES[kind].price * n, 'invest')) return null;
    const v: Vehicle = { id: this.state.nextId++, owner: who, kind, ...r, count: n, train: -1, model: null, cargo: 0, phase: 'loading', s: 0, wait: 0, blocked: 0, moving: false };
    v.s = this.path(v).length; // nowy pojazd stoi od razu przy załadunku
    this.state.vehicles.push(v);
    return v;
  }

  reroute(id: number, r: Route): boolean {
    const v = this.vehicle(id);
    if (!v || !this.routes(v.kind, r.from, v.owner).some((q) => q.to === r.to && q.product === r.product) || !this.canServe(r.from, r.to, v.owner, id)) return false;
    this.assign(v, r);
    return true;
  }

  private assign(v: Vehicle, r: Route): void {
    this.detach(v);
    Object.assign(v, r, { cargo: 0, model: null, phase: 'loading', wait: 0, blocked: 0 });
    v.s = this.path(v).length;
  }

  private detach(v: Vehicle): void {
    const t = this.state.trains[v.train];
    if (t) t.sets = t.sets.filter((id) => id !== v.id);
    v.train = -1;
  }

  sellVehicle(id: number): void {
    const v = this.vehicle(id);
    if (!v) return;
    this.detach(v);
    this.state.vehicles.splice(this.state.vehicles.indexOf(v), 1);
    this.book(v.owner, 'invest', VEHICLES[v.kind].price * v.count * SELL_BACK);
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
    if (this.me.bankrupt || !this.me.hq) return;
    for (let left = dt; left > 1e-9; left -= 0.1) this.substep(Math.min(left, 0.1));
  }

  private substep(dt: number): void {
    const s = this.state;
    const days = dt / DAY_SECONDS;
    const month = Math.floor(s.day / DAYS_PER_MONTH);
    const today = Math.floor(s.day);
    for (const p of this.map.places) {
      const st = s.sites[p.id]!;
      if (st.owner < 0) continue;
      if (st.build && s.day >= st.build.until) this.finish(p.id);
      if (!isHq(p.type)) this.produce(p.id, days);
      const cost = this.upkeep(p.id) * days;
      this.book(st.owner, 'upkeep', -cost);
      const pay = hasRoom(p.type as SiteType) ? this.wages(p.id) * days : 0;
      this.book(st.owner, 'wages', -pay);
      st.month -= cost + pay;
    }
    for (let i = 0; i < s.cities.length; i++) this.sell(i, days);
    this.moveVehicles(dt);
    runTrains(this, dt);
    for (const v of s.vehicles) this.book(v.owner, 'vehicles', -VEHICLES[v.kind].upkeep * v.count * days);
    s.day += days;
    for (const c of s.companies) {
      if (!c.ai || c.bankrupt || s.day < c.ai.next) continue;
      c.ai.next = s.day + LEVELS_AI[s.difficulty].pace * (0.7 + 0.6 * this.random());
      think(this, c);
    }
    if (Math.floor(s.day) > today) this.cityWorks();
    if (Math.floor(s.day / DAYS_PER_MONTH) > month) this.closeMonth();
    for (const g of GOALS) {
      if (s.goals.includes(g.id) || !g.done(this)) continue;
      s.goals.push(g.id);
      this.me.money += g.reward;
      this.notices.push({ text: `Cel osiągnięty: ${g.text}${g.reward ? ` (+${g.reward.toLocaleString('pl-PL')} zł)` : ''}`, tone: 'good' });
    }
  }

  private finish(id: string): void {
    const st = this.site(id);
    st.build = null;
    const type = this.type(id);
    if (st.room && hasRoom(type)) {
      // większa sala: ustawienie gracza zostaje, w nowej części stoi nowy sprzęt
      st.room = extend(type, st.room);
      if (st.staff !== null) st.staff += standard(type, st.level + 1).crew - standard(type, st.level).crew;
      this.rooms.delete(id);
    }
    st.level++;
    const k = st.level - 1;
    if (st.lines[k] !== undefined) [st.lines[k], st.models[k], st.sown[k], st.runs[k]] = [st.lines[0]!, st.models[0]!, 0, 0];
    this.changes++;
    const city = this.place(id).city;
    if (!isHq(this.type(id))) {
      if (st.owner === ME) this.notices.push({ text: `Rozbudowa skończona: ${this.name(id)}`, tone: 'good' });
      return;
    }
    const def = HQ[st.level - 1]!;
    this.settle(city, def.people);
    this.report(st.owner, `otwiera nową centralę: ${def.name.toLowerCase()}, ${this.city(id).name}`);
    if (st.owner === ME) this.notices.push({ text: `Nowa centrala gotowa: ${def.name.toLowerCase()}. Do miasta ${this.city(id).name} wprowadzi się ${def.people.toLocaleString('pl-PL')} osób.`, tone: 'good' });
  }

  /** Raz dziennie: miasto zaczyna i kończy budowy punktów, a umowy na reklamę wygasają. */
  private cityWorks(): void {
    const s = this.state;
    for (const p of this.map.places) {
      if (!p.grow) continue;
      const st = this.site(p.id);
      const far = st.open < 0 && this.spread(p.city) >= p.grow;
      const near = p.city === this.me.home || p.type === 'mall';
      if (far) {
        st.open = Math.floor(s.day) + 45;
        this.changes++;
        this.report(-1, `${this.city(p.id).name}: rusza budowa, ${this.def(p.id).name.toLowerCase()}`);
      } else if (st.open > 0 && Math.floor(s.day) === st.open) {
        this.changes++;
        this.report(-1, `${this.city(p.id).name}: nowy punkt do kupienia, ${this.def(p.id).name.toLowerCase()}`);
        if (near) this.notices.push({ text: `Nowy punkt do kupienia: ${this.name(p.id)}`, tone: 'info' });
      }
    }
    this.dropAds((a) => a.until <= s.day);
    tradeDay(this);
    for (const c of s.companies) for (const d of c.designs) {
      if (d.old || !d.day || d.day !== Math.floor(s.day)) continue;
      this.report(c.id, `ma nowy model: ${d.name}`);
      if (c.id === ME) this.notices.push({ text: `Projekt gotowy: ${d.name}. Wybierz go na linii w swoim zakładzie.`, tone: 'good' });
      this.changes++;
    }
  }

  book(who: number, key: LedgerKey, amount: number): void {
    const c = this.company(who);
    c.money += amount;
    c.month[key] += amount;
  }

  private produce(id: string, days: number): void {
    const st = this.site(id);
    const { recipes } = this.def(id);
    if (!recipes) return;
    const plan = recipes.map((recipe, k) => ({ recipe, k, want: this.unitRate(id, k) * days, use: this.spec(st.owner, recipe.out, this.lineDesign(id, k)).material }));
    // wspólny surowiec dzielą między siebie linie, które go potrzebują
    const need: Partial<Record<Product, number>> = {};
    for (const { recipe, want, use } of plan) for (const [p, q] of Object.entries(recipe.in) as [Product, number][]) need[p] = (need[p] ?? 0) + want * q * use;
    const share = Object.fromEntries((Object.entries(need) as [Product, number][]).map(([p, q]) => [p, q > 0 ? Math.min(1, (st.stock[p] ?? 0) / q) : 0]));
    let [all, done] = [0, 0];
    for (const { recipe, k, want, use } of plan) {
      const { out } = recipe;
      const needs = Object.entries(recipe.in) as [Product, number][];
      const made = Math.max(0, Math.min(want * Math.min(1, ...needs.map(([p]) => share[p]!)), this.capacity(id, out) - (st.stock[out] ?? 0)));
      for (const [p, q] of needs) st.stock[p] = Math.max(0, (st.stock[p] ?? 0) - made * q * use);
      if (isDesigned(out)) this.addKind(id, out, this.lineDesign(id, k), made);
      st.stock[out] = (st.stock[out] ?? 0) + made;
      st.runs[k]! += ((want > 0 ? made / want : 0) - st.runs[k]!) * Math.min(1, days * 0.5);
      all += want;
      done += made;
    }
    st.running += ((all > 0 ? done / all : 0) - st.running) * Math.min(1, days * 0.5);
  }

  /** Klienci miasta dzielą się między sklepy firm i drobny handel według ceny i wielkości sklepu. */
  private sell(city: number, days: number): void {
    const s = this.state;
    const c = s.cities[city]!;
    const blend = Math.min(1, days * 0.2);
    let satisfaction = 0;
    const open = this.shops[city]!.filter((id) => s.sites[id]!.owner >= 0);
    for (const p of RETAIL_IDS) {
      const { ref, weight } = RETAIL[p];
      const demand = this.demand(city, p);
      const draw = (id: string) => {
        const st = s.sites[id]!;
        return (st.stock[p] ?? 0) > 0 ? this.pull(id, p) * this.offer(id, p) * (ref / this.priceOf(id, p)) ** 3 : 0;
      };
      const list = open.filter((id) => (s.sites[id]!.stock[p] ?? 0) > 0 || (s.sites[id]!.sales[p] ?? 0) > 1e-9);
      const local = LOCAL_PULL * (ref / c.local[p]) ** 3;
      const pulls = list.map(draw);
      const sum = local + pulls.reduce((a, q) => a + q, 0);
      let served = 0;
      for (const [k, id] of list.entries()) {
        const st = s.sites[id]!;
        const price = this.priceOf(id, p);
        const stock = st.stock[p] ?? 0;
        const sold = Math.min(stock, demand * (pulls[k]! / sum) * (ref / price) ** 0.8 * days);
        if (sold > 0) {
          const value = isDesigned(p) ? this.sellKinds(id, p, sold) : 1;
          st.stock[p] = stock - sold;
          const pay = sold * price * value * (1 + this.adBoost(city, st.owner));
          this.book(st.owner, 'shop', pay);
          st.month += pay;
          this.company(st.owner).sold[p] += sold;
        }
        const rate = days > 0 ? sold / days : 0;
        st.sales[p] = (st.sales[p] ?? 0) + (rate - (st.sales[p] ?? 0)) * blend;
        served += rate;
      }
      c.served[p] += (Math.min(1, demand > 0 ? served / demand : 0) - c.served[p]) * blend;
      satisfaction += weight * c.served[p];
    }
    for (const id of open) {
      const st = s.sites[id]!;
      const goods = this.def(id).accepts;
      if (this.def(id).recipe) continue;
      st.running = goods.filter((p) => (st.stock[p] ?? 0) > 0.1).length / goods.length;
    }
    // miasto rośnie samo powoli, a dużo szybciej, gdy jest dobrze zaopatrzone; zwalnia przy pełnej zabudowie
    const room = Math.max(0, 1 - c.population / CITIES[this.map.cities[city]!.kind].full);
    let offices = 0;
    for (const f of s.companies) if (f.home === city && !f.bankrupt) offices += this.hqLevel(f.id);
    c.population += c.population * (0.0004 + 0.0045 * satisfaction + 0.0004 * offices) * room * days;
    const move = Math.min(c.coming, (30 + c.coming * 0.03) * days) * Math.min(1, room * 3);
    c.coming -= move;
    c.population += move;
  }

  /** Klienci wybierają modele według upodobań; wynik to średnia wartość sprzedanego towaru. */
  private sellKinds(id: string, p: Designed, sold: number): number {
    const st = this.site(id);
    const { city } = this.place(id);
    const list = this.kindsAt(id, p).map(([m, q]) => ({ m, q, w: q * this.appeal(p, m, city, st.owner) }));
    let value = 0;
    let left = sold;
    let weight = list.reduce((a, c) => a + c.w, 0);
    // od najmniej do najbardziej zapełnionych, żeby reszta przeszła na następny model
    for (const c of list.sort((a, b) => a.q / a.w - b.q / b.w)) {
      const take = Math.min(c.q, weight > 0 ? (left * c.w) / weight : left);
      left -= take;
      weight -= c.w;
      value += take * this.spec(st.owner, p, c.m).value;
      const d = this.design(st.owner, c.m);
      if (d) d.sold += take;
      (st.kinds[p] ??= {})[c.m] = c.q - take;
    }
    return sold > 0 ? value / sold : 1;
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
    this.countAds();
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
    for (const v of this.state.vehicles) if (v.owner === c.id) this.detach(v);
    this.state.vehicles = this.state.vehicles.filter((v) => v.owner !== c.id);
    for (const p of this.map.places) if (this.site(p.id).owner === c.id) this.free(p.id);
    c.hq = null;
    c.home = -1;
    c.boxes = 0;
    this.state.orders = this.state.orders.filter((o) => o.owner !== c.id);
    this.dropAds((a) => a.owner === c.id);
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
      if (v.phase === 'loading' || v.phase === 'unloading' || v.kind === 'wagon') continue; // stojące przy rampie nie blokują przejazdu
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
      else if (v.kind === 'wagon') {
        v.wait += dt;
        v.moving = v.train >= 0 && this.state.trains[v.train]!.wait <= 0;
      } else {
        const me = poses.get(v);
        if (me) this.drive(v, me, dt, near, cell);
      }
    }
  }

  private drive(v: Vehicle, me: Pose, dt: number, near: Map<number, { v: Vehicle; p: Pose }[]>, cell: (x: number, y: number) => number): void {
    const { speed } = VEHICLES[v.kind];
    const cos = Math.cos(me.heading);
    const sin = Math.sin(me.heading);
    let ahead = false;
    for (let i = -1; i <= 1 && !ahead; i++) for (let j = -1; j <= 1 && !ahead; j++) {
      for (const { v: o, p } of near.get(cell(me.x + i * 60, me.y + j * 60)) ?? []) {
        if (o === v || Math.cos(p.heading - me.heading) < 0.7) continue;
        const dx = p.x - me.x;
        const dy = p.y - me.y;
        const along = dx * cos + dy * sin;
        if (Math.abs(-dx * sin + dy * cos) < 1.5 && (along > 0.01 || (along > -0.01 && o.id < v.id)) && along < (o.kind === 'semi' ? 22 : 11)) ahead = true;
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
    const capacity = this.capacityOf(v);
    const speed = this.loadSpeed(v) * dt;
    let q = Math.min(speed, capacity - v.cargo);
    const hub = this.type(v.from);
    if (isHub(hub)) {
      // importu nie kupujemy na zapas, gdy magazyn celu jest pełny
      const full = (this.site(v.to).stock[v.product] ?? 0) + v.cargo >= this.capacity(v.to, v.product);
      const yard = this.company(v.owner).yard[hub];
      const mine = yard[v.product] ?? 0;
      if (full) q = 0;
      else if (mine > 1e-3 || !this.buysHere(hub, v.product, v.owner)) {
        q = Math.min(q, mine);
        yard[v.product] = mine - q;
      } else {
        const price = this.importPrice(v.product);
        q = Math.min(q, Math.max(0, this.company(v.owner).money) / price);
        this.book(v.owner, 'import', -q * price);
      }
    } else {
      const { stock } = this.site(v.from);
      q = Math.min(q, stock[v.product] ?? 0);
      if (isDesigned(v.product)) {
        // jeden kurs to jeden model: ten, którego stoi najwięcej
        const list = this.kindsAt(v.from, v.product);
        if (v.cargo < 1e-6) v.model = list.sort((a, b) => b[1] - a[1])[0]?.[0] ?? baseOf(v.product);
        q = Math.min(q, list.find(([m]) => m === v.model)?.[1] ?? 0);
        this.addKind(v.from, v.product, v.model!, -q);
      }
      stock[v.product] = (stock[v.product] ?? 0) - q;
    }
    v.cargo += q;
    v.wait += dt;
    const full = v.cargo >= capacity - 1e-6;
    if (full || (v.wait > 12 && v.cargo >= capacity * 0.5) || (v.wait > 30 && v.cargo > 1)) this.depart(v, 'toDropoff');
  }

  private loadSpeed(v: Vehicle): number {
    return LOAD_SPEED * (v.kind === 'wagon' ? 1 + v.count : v.kind === 'semi' ? 2 : 1);
  }

  private unload(v: Vehicle, dt: number): void {
    let q = Math.min(this.loadSpeed(v) * dt, v.cargo);
    const hub = this.type(v.to);
    if (isHub(hub)) {
      // najpierw umowy eksportowe, a nadwyżkę skupuje port
      const worth = v.model ? this.spec(v.owner, v.product, v.model).value : 1;
      const pay = (q - fill(this, v.owner, hub, v.product, q, worth)) * this.exportPrice(v.product) * worth;
      this.book(v.owner, 'export', pay);
      this.company(v.owner).sold.export += pay;
    } else {
      const { stock } = this.site(v.to);
      q = Math.max(0, Math.min(q, this.capacity(v.to, v.product) - (stock[v.product] ?? 0)));
      stock[v.product] = (stock[v.product] ?? 0) + q;
      if (v.model !== null) this.addKind(v.to, v.product, v.model, q);
    }
    v.cargo -= q;
    v.wait += dt;
    if (v.cargo <= 1e-6) {
      v.cargo = 0;
      v.model = null;
      this.depart(v, 'toPickup');
    }
  }
}
