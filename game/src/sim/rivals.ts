// Decyzje firm konkurencyjnych. Grają według tych samych zasad co gracz: kupują, wożą i sprzedają za własne pieniądze.
import { AD_DAYS, HQ, IMPORTS, LOAN_MAX, MAKERS, PARTNER_IDS, RETAIL, RETAIL_IDS, SELL_BACK, VEHICLES, defOf, isService, type Partner, type Product, type Retail, type VehicleKind } from './config';
import { DESIGNED, draftPrice, FORMS, GRADE_IDS, PARTS, specOf, tasteOf, type Draft } from './projects';
import { isHub, type Works } from '../world/catalog';
import { putUp } from './market';
import { daysOf, freeBoxes, ordersOf, place, quote, type Deal } from './trade';
import { total, type Company, type Route, type Sim, type Vehicle } from './sim';

const RESERVE = 25_000;

interface Plan {
  buy: string[];
  /** Linie kupowanych zakładów, które mają wybór. */
  lines: Record<string, number>;
  legs: (Route & { kind: VehicleKind })[];
  cost: number;
  /** Któregoś odcinka nie da się obsłużyć ani samochodem, ani koleją. */
  broken: boolean;
}

const van = (sim: Sim, c: Company, from: string, to: string): VehicleKind => {
  const far = sim.far(from, to);
  const flow = sim.rate(from);
  if (c.money > 260_000 && far > 1000 && flow > 1.7 && sim.place(from).city !== sim.place(to).city) return 'wagon';
  if (c.money > 500_000 && flow > 4) return 'semi';
  return c.money > 180_000 && (far > 900 || flow > 2.5) ? 'truck_big' : c.money > 140_000 && flow > 2 ? 'truck_mid' : 'truck_small';
};

export function think(sim: Sim, c: Company): void {
  prices(sim, c);
  finances(sim, c);
  deliveries(sim, c);
  supply(sim, c);
  office(sim, c);
  adverts(sim, c);
  projects(sim, c);
  abroad(sim, c);
  if (!sim.hasRoom(c.id)) return;
  if (c.money > 60_000 && expand(sim, c)) return;
  chain(sim, c);
}

/** Nadwyżki, których nie przyjmą własne sklepy, płyną na umowę za granicę; bogatsza firma kupuje do tego kontenery. */
function abroad(sim: Sim, c: Company): void {
  for (const f of sim.sitesOf(c.id)) {
    const p = sim.def(f.id).recipe?.out;
    if (!p || isService(p)) continue;
    const full = (sim.site(f.id).stock[p] ?? 0) / sim.capacity(f.id, p);
    const trucks = sim.state.vehicles.filter((v) => v.owner === c.id && v.from === f.id && v.to === 'port');
    if (ordersOf(sim, c.id).some((o) => o.product === p && o.phase === 'open')) continue;
    if (full < 0.75) {
      // bez nadwyżki ciężarówka do portu tylko zabierałaby towar sklepom
      for (const v of trucks) if (full < 0.4 && v.cargo < 0.1 && sim.state.vehicles.some((q) => q.owner === c.id && q.from === f.id && q.to !== 'port')) sim.sellVehicle(v.id);
      continue;
    }
    if (c.money < 150_000) continue;
    const deal = (partner: Partner): Deal => ({ dir: 'export', way: 'sea', partner, product: p, qty: 60, repeat: false });
    const net = (partner: Partner) => {
      const q = quote(sim, c.id, deal(partner));
      return q ? q.price - q.freight / 60 - daysOf('sea', partner) * 2 : 0;
    };
    const best = [...PARTNER_IDS].sort((a, b) => net(b) - net(a))[0]!;
    if (net(best) < sim.exportPrice(p) || !(trucks.length || sim.buyVehicle('truck_big', { from: f.id, to: 'port', product: p }, c.id))) continue;
    if (c.money > 260_000 && freeBoxes(sim, c.id) < 3 && c.boxes < 12) sim.trade(3, c.id);
    place(sim, c.id, deal(best));
  }
}

/** Większa centrala, gdy brakuje miejsca na kolejne punkty; bogata firma stawia wieżowiec. */
function office(sim: Sim, c: Company): void {
  const left = sim.siteLimit(c.id) - sim.sitesOf(c.id).length;
  if (left > 3 || !c.hq || sim.site(c.hq).build) return;
  const cost = sim.hqUpgradePrice(c.id);
  if (cost !== null) {
    if (c.money > cost + RESERVE * 2) sim.upgradeHq(c.id);
    return;
  }
  if (c.money < HQ[3]!.price * 1.4) return;
  const spot = sim.map.places.filter((p) => p.type === 'hqbig' && sim.site(p.id).owner < 0).sort((a, b) => sim.far(c.hq!, a.id) - sim.far(c.hq!, b.id))[0];
  if (spot && c.money > sim.hqPrice(spot.id) + RESERVE * 2) sim.buyHq(spot.id, c.id);
}

/** Firma projektuje to, co sama robi: formę i jakość dobiera do miast ze swoimi sklepami, a stare modele odświeża. */
function projects(sim: Sim, c: Company): void {
  const mine = sim.sitesOf(c.id);
  const lines = mine.flatMap((p) => (sim.def(p.id).recipes ?? []).slice(0, sim.site(p.id).level).map((r, k) => ({ id: p.id, k, p: r.out })));
  const busy = c.designs.some((d) => sim.age(d) < 0);
  for (const p of DESIGNED) {
    const own = lines.filter((l) => l.p === p);
    if (!own.length) continue;
    const cities = mine.filter((q) => sim.def(q.id).sells?.includes(p)).map((q) => sim.city(q.id).kind);
    const like = (d: Pick<Draft, 'product' | 'form' | 'grade'>) => (cities.length ? cities.reduce((a, k) => a + tasteOf(d, k), 0) / cities.length : 1);
    const gain = (d: Pick<Draft, 'product' | 'form' | 'grade' | 'parts'>) => specOf(d).value * specOf(d).pace * like(d);
    const best = sim.designsOf(p, c.id).filter((d) => sim.ready(d)).sort((a, b) => gain(b) * sim.fresh(b) - gain(a) * sim.fresh(a));
    own.forEach(({ id, k }, i) => {
      const d = best[i % best.length];
      if (d && sim.site(id).models[k] !== d.id) sim.setModel(id, d.id, c.id, k);
    });
    if (busy || c.money < 150_000) continue;
    const top = best[0];
    if (top && sim.age(top) > 700 && sim.redraw(top.id, c.id)) return;
    if (best.length > own.length) continue;
    const taken = new Set(sim.designsOf(p, c.id).map((d) => d.form));
    const options = Object.keys(FORMS[p]).filter((f) => !taken.has(f)).flatMap((form) => GRADE_IDS.map((grade) => ({ product: p, form, grade, parts: [] as string[] })));
    const next = options.sort((a, b) => gain(b) - gain(a))[0];
    if (!next || gain(next) <= (top ? gain(top) : 1) || c.money < draftPrice(next) * 3) continue;
    const parts = Object.keys(PARTS[p]);
    sim.draw({ ...next, name: '', color: c.color, parts: [parts[Math.floor(sim.random() * parts.length)]!] }, c.id);
    return;
  }
}

/** Reklama tam, gdzie sklepy firmy mają dość duży obrót, żeby się zwróciła. */
function adverts(sim: Sim, c: Company): void {
  if (c.money < 120_000) return;
  for (const { id: city } of sim.map.cities) {
    const income = sim.retailIn(city).reduce((a, id) => a + (sim.site(id).owner === c.id ? RETAIL_IDS.reduce((q, p) => q + (sim.site(id).sales[p] ?? 0) * sim.priceOf(id, p), 0) : 0), 0);
    if (!income) continue;
    // najwyżej co szóste miejsce w mieście, żeby zostało coś dla gracza i innych firm
    const all = sim.spotsIn(city);
    if (all.filter((q) => sim.ad(q.id)?.owner === c.id).length >= Math.max(1, all.length / 6)) continue;
    const spot = all.find((q) => !sim.ad(q.id) && sim.adPower(q.id) * income * AD_DAYS > sim.adPrice(q.id) * 1.6);
    if (spot && sim.adPrice(spot.id) < c.money * 0.1) return void sim.buyAd(spot.id, c.id);
  }
}

/** Pełny magazyn: taniej. Pusta półka i dobra sprzedaż: drożej. */
function prices(sim: Sim, c: Company): void {
  for (const p of sim.sitesOf(c.id)) for (const g of sim.def(p.id).sells ?? []) {
    const r = RETAIL[g as Retail];
    if (!r || !sim.def(p.id).pull) continue;
    const id = g as Retail;
    const fill = (sim.site(p.id).stock[g] ?? 0) / sim.capacity(p.id, g);
    const now = sim.priceOf(p.id, id);
    if (fill > 0.6) sim.setPrice(p.id, id, Math.max(r.ref * 0.78, now * 0.96));
    else if (fill < 0.1 && (sim.site(p.id).sales[id] ?? 0) > 0) sim.setPrice(p.id, id, Math.min(r.ref * 1.35, now * 1.04));
  }
}

function finances(sim: Sim, c: Company): void {
  if (c.money < 15_000 && c.loan < LOAN_MAX * 0.7) sim.borrow(1, c.id);
  else if (c.money > 250_000 && c.loan > 0) sim.borrow(-1, c.id);
  if (c.money > 0 || c.loan < LOAN_MAX * 0.7) return;
  // ratunek: najsłabszy punkt idzie pod młotek, a bez chętnych do skupu
  const [worst, other] = sim.sitesOf(c.id).filter((p) => sim.def(p.id).pull).sort((a, b) => sim.site(a.id).last - sim.site(b.id).last);
  // bez ostatniego sklepu fabryka nie miałaby gdzie sprzedawać
  if (worst && other && sim.site(worst.id).last < 0 && !sim.state.auctions.some((a) => a.seller === c.id)) putUp(sim, worst.id, sim.value(worst.id) * SELL_BACK, c.id);
}

/** Dokupuje pojazdy tam, gdzie towar zalega, i przestawia te, które wożą do pełnego magazynu. */
function deliveries(sim: Sim, c: Company): void {
  const mine = sim.sitesOf(c.id);
  const fleet = sim.state.vehicles.filter((v) => v.owner === c.id);
  const fill = (id: string, p: Product) => (sim.site(id).stock[p] ?? 0) / sim.capacity(id, p);
  const goal = (from: string, product: Product, busy: Vehicle[]) =>
    mine
      .filter((q) => q.id !== from && sim.inReach(from, q.id) && sim.def(q.id).accepts.includes(product) && fill(q.id, product) < 0.45)
      .map((q) => ({ id: q.id, w: (1 + busy.filter((v) => v.to === q.id).length) * (400 + sim.far(from, q.id)) * (0.3 + fill(q.id, product)) }))
      .sort((a, b) => a.w - b.w)[0]?.id;
  // firma pod kreską nie dokupuje aut bez końca
  const enough = (more: number) => fleet.length + more >= 3 + mine.length * 3 && total(c.lastMonth) < 0;
  let bought = 0;
  for (const f of mine) {
    const recipe = sim.def(f.id).recipe;
    if (!recipe || isService(recipe.out)) continue;
    const mineOut = fleet.filter((v) => v.from === f.id);
    if (fill(f.id, recipe.out) > (mineOut.length ? 0.55 : 0) && mineOut.length < 5 && bought < 2 && !enough(bought)) {
      const to = goal(f.id, recipe.out, mineOut) ?? (mineOut.length ? undefined : 'port');
      const kind = to && van(sim, c, f.id, to);
      if (to && kind && c.money > VEHICLES[kind].price * (kind === 'wagon' ? 3 : 1) + RESERVE && sim.buyVehicle(kind, { from: f.id, to, product: recipe.out }, c.id, 3)) bought++;
    }
  }
  for (const v of fleet) {
    if (v.phase !== 'unloading' || v.wait < 25 || isHub(sim.type(v.to))) continue;
    const to = goal(v.from, v.product, fleet);
    if (to && to !== v.to && (!VEHICLES[v.kind].rail || sim.place(v.from).city !== sim.place(to).city)) sim.reroute(v.id, { from: v.from, to, product: v.product });
  }
}

/** Fabryka stoi bez surowca: większa kopalnia, dodatkowy pojazd albo dowóz z importu. */
function supply(sim: Sim, c: Company): void {
  for (const f of sim.sitesOf(c.id)) {
    const recipe = sim.def(f.id).recipe;
    if (!recipe || sim.site(f.id).running > 0.8) continue;
    const fleetOf = (p: Product) => sim.state.vehicles.filter((v) => v.owner === c.id && v.to === f.id && v.product === p);
    // pierwsze dostawy są jeszcze w drodze: kolejne auta tylko zjadłyby gotówkę
    const all = (Object.keys(recipe.in) as Product[]).flatMap(fleetOf);
    if (all.length && Object.keys(recipe.in).every((p) => !sim.site(f.id).stock[p as Product]) && all.every((v) => v.phase !== 'toPickup')) continue;
    // najpierw surowiec, który wozi najmniej aut
    for (const p of (Object.keys(recipe.in) as Product[]).sort((a, b) => fleetOf(a).length - fleetOf(b).length)) {
      if ((sim.site(f.id).stock[p] ?? 0) > 6) continue;
      const fleet = fleetOf(p);
      const own = fleet.find((v) => v.from !== 'port')?.from;
      if (own && (sim.site(own).stock[p] ?? 0) < 20) {
        const cost = sim.upgradePrice(own);
        if (cost !== null) {
          if (cost + RESERVE < c.money) sim.upgrade(own, c.id);
          continue;
        }
      }
      // z importu opłaca się wozić, gdy gotowy towar jest dużo droższy od surowca
      const from = own && (sim.site(own).stock[p] ?? 0) >= 20 ? own : IMPORTS.includes(p) ? 'port' : null;
      if (!from || fleet.filter((v) => v.from === from).length >= 4) continue;
      const kind = c.money > 150_000 ? 'truck_big' : 'truck_small';
      if (c.money > VEHICLES[kind].price + RESERVE) sim.buyVehicle(kind, { from, to: f.id, product: p }, c.id);
    }
  }
}

/** Kolejny sklep dla towaru, którego jest nadmiar, albo rozbudowa wąskiego gardła. */
function expand(sim: Sim, c: Company): boolean {
  const mine = sim.sitesOf(c.id);
  for (const f of mine) {
    const recipe = sim.def(f.id).recipe;
    if (!recipe || !(recipe.out in RETAIL) || isService(recipe.out)) continue;
    const p = recipe.out as Retail;
    const st = sim.site(f.id);
    const shops = mine.filter((q) => sim.def(q.id).sells?.includes(p));
    const lying = (st.stock[p] ?? 0) / sim.capacity(f.id, p);
    const sales = shops.reduce((a, q) => a + (sim.site(q.id).sales[p] ?? 0), 0);
    if (lying > 0.4 || (st.running > 0.8 && sales < sim.rate(f.id) * 0.6)) {
      const shop = bestShop(sim, c, p, f.id);
      if (shop && sim.def(shop).price + VEHICLES.truck_small.price + RESERVE < c.money && sim.buySite(shop, c.id)) {
        sim.buyVehicle(van(sim, c, f.id, shop), { from: f.id, to: shop, product: p }, c.id, 2);
        return true;
      }
    } else if (st.running > 0.9 && sales > sim.rate(f.id) * 0.8) {
      const cost = sim.upgradePrice(f.id);
      if (cost !== null && cost + RESERVE * 2 < c.money) return sim.upgrade(f.id, c.id);
    }
  }
  return false;
}

/** Sklep, do którego można dowieźć towar; hala budowlana sprzedaje tylko to, co sama zrobi. */
const buys = (sim: Sim, id: string, p: Retail) => !!sim.def(id).sells?.includes(p) && sim.def(id).accepts.includes(p);

function bestShop(sim: Sim, c: Company, p: Retail, from: string): string | undefined {
  return sim.map.places
    .filter((q) => sim.site(q.id).owner < 0 && sim.isOpen(q.id) && buys(sim, q.id, p) && sim.def(q.id).price < c.money && sim.inReach(from, q.id))
    .map((q) => {
      const rivals = sim.retailIn(q.city).reduce((a, id) => a + (sim.site(id).owner >= 0 && sim.def(id).sells?.includes(p) ? sim.pull(id, p) : 0), 0);
      const pull = sim.def(q.id).pull!;
      const sales = (sim.demand(q.city, p) * pull) / (pull + rivals + 1.1) * RETAIL[p].ref;
      return { id: q.id, v: (Math.min(sales, 6000) - sim.def(q.id).upkeep - sim.wages(q.id)) / (700 + sim.far(from, q.id)) / Math.sqrt(sim.def(q.id).price) };
    })
    .filter((q) => q.v > 0)
    .sort((a, b) => b.v - a.v)[0]?.id;
}

/** Cały nowy łańcuch: od surowca po sklep. */
function chain(sim: Sim, c: Company): void {
  const mine = sim.sitesOf(c.id);
  // najpierw obecny interes musi zarabiać
  if (mine.length && total(c.lastMonth) <= 0 && c.money < 400_000) return;
  const have = new Set(mine.map((p) => sim.def(p.id).recipe?.out));
  const budget = c.money + Math.max(0, LOAN_MAX * 0.6 - c.loan) - RESERVE;
  const wish = [...c.ai!.focus, ...RETAIL_IDS.filter((p) => !c.ai!.focus.includes(p))].filter((p) => !have.has(p));
  // bogata firma stawia drugą fabrykę tego, co jej najlepiej idzie
  if (!wish.length && c.money > 900_000) wish.push(...c.ai!.focus);
  const room = sim.siteLimit(c.id) - mine.length;
  for (const p of wish.slice(0, 3)) {
    const plan = design(sim, c, p);
    if (!plan || plan.cost > budget || plan.buy.length > room) continue;
    while (c.money < plan.cost + RESERVE && c.loan < LOAN_MAX * 0.6) sim.borrow(1, c.id);
    for (const id of plan.buy) if (!sim.buySite(id, c.id, plan.lines[id])) return;
    for (const { kind, ...leg } of plan.legs) sim.buyVehicle(kind, leg, c.id, 2);
    return;
  }
}

function design(sim: Sim, c: Company, product: Retail): Plan | null {
  const plan: Plan = { buy: [], lines: {}, legs: [], cost: 0, broken: false };
  const home = c.hq!;
  const imported = (q: Product) => c.money < 500_000 && (q === 'steel' || q === 'plastic');
  // fabryka na surowiec z importu ma stać w rozsądnej odległości od portu, bo w dużym kraju dowóz trwa tygodniami
  const free = (type: Works, near: string, port: boolean) =>
    sim.map.places
      .filter((q) => q.type === type && !plan.buy.includes(q.id) && sim.isOpen(q.id) && sim.site(q.id).owner < 0)
      .sort((a, b) => sim.far(near, a.id) - sim.far(near, b.id) + (port ? sim.far('port', a.id) - sim.far('port', b.id) : 0))[0]?.id;
  const add = (id: string) => {
    if (sim.site(id).owner === c.id || plan.buy.includes(id)) return;
    plan.buy.push(id);
    plan.cost += sim.def(id).price;
  };
  const leg = (from: string, to: string, p: Product) => {
    // poza zasięgiem samochodów zostają wagony, o ile to inne miasto
    const kind = sim.inReach(from, to) ? 'truck_small' : 'wagon';
    if (kind === 'wagon' && sim.place(from).city === sim.place(to).city) plan.broken = true;
    plan.legs.push({ from, to, product: p, kind });
    plan.cost += VEHICLES[kind].price * (kind === 'wagon' ? 2 : 1);
  };
  const build = (p: Product, near: string): string | null => {
    const { type, line } = MAKERS[p];
    const needs = Object.keys(defOf(type, line).recipe!.in) as Product[];
    const id = free(type, near, needs.some(imported));
    if (!id) return null;
    add(id);
    plan.lines[id] = line;
    for (const q of needs) {
      // gdy własna kopalnia za droga albo zajęta, surowiec płynie z importu
      const src = imported(q) ? null : build(q, id);
      if (src) leg(src, id, q);
      else if (IMPORTS.includes(q)) leg('port', id, q);
      else return null;
    }
    return id;
  };
  const factory = build(product, home);
  if (!factory) return null;
  // usługa sprzedaje się na miejscu
  if (isService(product)) return plan;
  const shop = sim.sitesOf(c.id).find((q) => buys(sim, q.id, product))?.id ?? bestShop(sim, c, product, factory);
  if (!shop) return null;
  add(shop);
  leg(factory, shop, product);
  return plan.broken ? null : plan;
}
