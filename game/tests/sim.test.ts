import { beforeEach, describe, expect, it } from 'vitest';
import { ADS, AD_DAYS, CARS, DESIGN_DAYS, DAY_SECONDS, HQ, IMPORT_MARKUP, SELL_BACK, UPGRADE_DAYS, VEHICLES } from '../src/sim/config';
import { DEFAULT_FOUNDING, ME, newState, Sim, total, upgradeSave, type State } from '../src/sim/sim';
import { findPlace, ITEMS } from '../src/sim/room';
import { CITIES, isHq } from '../src/world/catalog';
import { generate } from '../src/world/gen';

const map = generate(12);
/** Świat bez konkurentów: sprawdzamy same zasady. */
const alone = () => newState(map, { ...DEFAULT_FOUNDING, rivals: 0 });
const office = (s: Sim, city = 1) => s.map.places.find((p) => p.type === 'hq' && p.city === city && s.site(p.id).owner < 0)!.id;
/** Firma z kupioną centralą w stolicy i pełną kasą startową. */
const begin = (state = alone()) => {
  const s = new Sim(map, state);
  const { money } = s.me;
  s.me.money = 1e6;
  s.buyHq(office(s));
  s.me.money = money;
  return s;
};
/** Wieżowiec bez limitu punktów. */
const huge = () => (sim.site(sim.me.hq!).level = 5);
let sim: Sim;
const month = 30 * DAY_SECONDS;
const send = (kind: keyof typeof VEHICLES, from: string, to: string) => sim.buyVehicle(kind, sim.routes(kind, from).find((r) => r.to === to)!);
const nearest = (type: string, to: string) =>
  map.places.filter((p) => p.type === type && !p.grow).sort((a, b) => sim.distance('truck_small', a.id, to) - sim.distance('truck_small', b.id, to))[0]!.id;
const inCity = (type: string, city: number) => map.places.find((p) => p.type === type && p.city === city)!.id;

beforeEach(() => {
  sim = begin();
});

describe('gospodarka', () => {
  it('kupuje zakład tylko za posiadane pieniądze', () => {
    const { money } = sim.me;
    expect(sim.buySite('farm1')).toBe(true);
    expect(sim.me.money).toBe(money - 70_000);
    expect(sim.buySite('farm1')).toBe(false);
    sim.me.money = 10;
    expect(sim.buySite('steel1')).toBe(false);
    expect(sim.me.money).toBe(10);
  });

  it('na początek wystarczy farma mleczna, sklep i furgon', () => {
    const shop = nearest('supermarket', 'dairy1');
    for (const id of ['dairy1', shop]) expect(sim.buySite(id)).toBe(true);
    expect(send('truck_small', 'dairy1', shop)).not.toBeNull();
    sim.step(6 * month);
    expect(sim.me.sold.milk).toBeGreaterThan(20);
    expect(total(sim.me.lastMonth)).toBeGreaterThan(0);
  });

  it('łańcuch ropa, plastik i stal, telewizor, sklep działa', () => {
    sim.me.money = 5e6;
    const ids = { chem: nearest('chem', 'electro1'), oil: '', shop: nearest('store', 'electro1') };
    ids.oil = nearest('oil', ids.chem);
    for (const id of ['electro1', ids.chem, ids.oil, ids.shop]) sim.buySite(id);
    send('truck_small', ids.oil, ids.chem);
    send('truck_small', ids.chem, 'electro1');
    sim.buyVehicle('truck_small', { from: 'port', to: 'electro1', product: 'steel' });
    send('truck_small', 'electro1', ids.shop);
    sim.step(8 * month);
    expect(sim.me.sold.tv).toBeGreaterThan(5);
  });

  it('samochody przyjmują tylko salony i port', () => {
    sim.me.money = 1e9;
    huge();
    for (const p of map.places) sim.buySite(p.id);
    expect(new Set(sim.routes('truck_small', 'carplant1').map((r) => sim.type(r.to)))).toEqual(new Set(['carshop', 'port']));
  });

  it('funkcja miasta podnosi wydajność', () => {
    const mine = map.places.find((p) => p.type === 'coal' && map.cities[p.city]!.kind === 'mining')!;
    const other = map.places.find((p) => p.type === 'coal' && map.cities[p.city]!.kind !== 'mining')!;
    expect(sim.rate(mine.id)).toBeGreaterThan(sim.rate(other.id));
  });

  it('wyższa cena zmniejsza udział w rynku, a większy sklep go zwiększa', () => {
    const run = (type: string, price: number) => {
      sim = begin();
      const id = inCity(type, 1);
      sim.buySite(id);
      sim.setPrice(id, 'bread', price);
      sim.site(id).stock.bread = 80;
      sim.step(4 * DAY_SECONDS);
      return sim.share(1, 'bread', ME);
    };
    expect(run('store', 1000)).toBeGreaterThan(run('store', 2000));
    expect(run('mall', 1400)).toBeGreaterThan(run('kiosk', 1400));
  });

  it('zaopatrzone miasto rośnie szybciej', () => {
    const id = inCity('store', 1);
    const run = (stock: number) => {
      sim = begin();
      sim.buySite(id);
      Object.assign(sim.site(id).stock, { bread: stock, milk: stock, tv: stock });
      sim.step(month);
      return sim.state.cities[1]!.population;
    };
    expect(run(70)).toBeGreaterThan(run(0));
  });

  it('trzy miesiące na minusie kończą grę', () => {
    sim.me.money = -1_000_000;
    sim.step(3 * month + 1);
    expect(sim.me.bankrupt).toBe(true);
  });
});

describe('centrala', () => {
  const days = (n: number) => sim.step(n * DAY_SECONDS);

  it('czas rusza dopiero po kupieniu centrali, a miejsce w wielkim mieście kosztuje więcej', () => {
    sim = new Sim(map, alone());
    sim.step(100);
    expect(sim.state.day).toBe(0);
    expect(sim.buySite('farm1')).toBe(false);
    const cheap = office(sim, map.cities.find((c) => c.kind === 'forest')!.id);
    expect(sim.hqPrice(cheap)).toBeLessThan(sim.hqPrice(office(sim)));
    expect(sim.buyHq(cheap)).toBe(true);
    days(2);
    expect(sim.state.day).toBeGreaterThan(1);
  });

  it('wielkość centrali ogranicza liczbę punktów, a rozbudowa ją podnosi i przyciąga ludzi', () => {
    sim.me.money = 1e8;
    const list = map.places.filter((p) => p.type === 'kiosk' && !p.grow);
    for (const p of list.slice(0, HQ[0]!.sites)) expect(sim.buySite(p.id)).toBe(true);
    const next = list[HQ[0]!.sites]!.id;
    expect(sim.buySite(next)).toBe(false);
    expect(sim.upgradeHq()).toBe(true);
    expect(sim.upgradeHq()).toBe(false);
    expect(sim.buySite(next)).toBe(false);
    days(HQ[1]!.days + 1);
    expect(sim.hqLevel(ME)).toBe(2);
    expect(sim.buySite(next)).toBe(true);
    expect(sim.state.cities[1]!.coming).toBeGreaterThan(1000);
  });

  it('większy teren zastępuje starą centralę', () => {
    sim.me.money = 1e7;
    const old = sim.me.hq!;
    const big = map.places.find((p) => p.type === 'hqbig' && p.city === 0)!.id;
    expect(sim.buyHq(big)).toBe(true);
    expect(sim.site(old).owner).toBe(-1);
    expect(sim.me.home).toBe(0);
    days(HQ[3]!.days + 1);
    expect(sim.hqLevel(ME)).toBe(4);
    sim.upgradeHq();
    days(HQ[4]!.days + 1);
    expect(sim.hqLevel(ME)).toBe(5);
    expect(sim.hqUpgradePrice(ME)).toBeNull();
  });

  it('rozbudowa zakładu trwa', () => {
    sim.me.money = 1e7;
    sim.buySite('farm1');
    const rate = sim.rate('farm1');
    expect(sim.upgrade('farm1')).toBe(true);
    expect(sim.rate('farm1')).toBe(rate);
    days(UPGRADE_DAYS + 1);
    expect(sim.rate('farm1')).toBeGreaterThan(rate);
  });
});

describe('rosnące miasto', () => {
  it('buduje nowe punkty, gdy zabudowa do nich dojdzie, i nie przekracza największej wielkości', () => {
    const p = map.places.find((q) => q.type === 'mall' && q.grow > 0 && q.city === 1)!;
    sim.me.money = 1e8;
    sim.step(DAY_SECONDS * 2);
    expect(sim.stage(p.id)).toBe(0);
    expect(sim.buySite(p.id)).toBe(false);
    sim.state.cities[1]!.population = CITIES.capital.full * 0.99;
    sim.step(DAY_SECONDS * 2);
    expect(sim.stage(p.id)).toBe(1);
    sim.step(DAY_SECONDS * 46);
    expect(sim.buySite(p.id)).toBe(true);
    sim.state.cities[1]!.coming = 1e6;
    sim.step(6 * month);
    expect(sim.state.cities[1]!.population).toBeLessThan(CITIES.capital.full * 1.02);
  });
});

describe('reklama', () => {
  it('daje od 1 do 5% zależnie od wielkości miasta', () => {
    for (const q of map.spots) {
      const pop = sim.state.cities[q.city]!;
      const power = (n: number) => ((pop.population = n), sim.adPower(q.id));
      const [a, b] = [power(5_000), power(230_000)];
      expect(a).toBeGreaterThanOrEqual(0.01);
      expect(b).toBeLessThanOrEqual(0.05);
      expect(b).toBeGreaterThan(a);
    }
    expect(new Set(map.spots.map((q) => q.kind)).size).toBe(Object.keys(ADS).length);
  });

  it('podnosi przychód sklepów w mieście przez pół roku i jest na wyłączność', () => {
    const shop = inCity('store', 1);
    const spot = sim.spotsIn(1).find((q) => q.kind === 'metro')!.id;
    const run = (ad: boolean) => {
      sim = begin();
      sim.me.money = 1e6;
      sim.buySite(shop);
      sim.site(shop).stock.tv = 60;
      if (ad) expect(sim.buyAd(spot)).toBe(true);
      sim.step(5 * DAY_SECONDS);
      return sim.me.month.shop;
    };
    const plain = run(false);
    expect(run(true) / plain).toBeCloseTo(1 + sim.adPower(spot), 2);
    sim.state.companies.push({ ...sim.me, id: 1, money: 1e6 });
    expect(sim.buyAd(spot, 1)).toBe(false);
    expect(sim.buyAd(spot)).toBe(true); // przedłużenie
    expect(sim.ad(spot)!.until).toBeCloseTo(2 * AD_DAYS, 0);
    sim.state.companies.pop();
    sim.me.money = 1e6;
    sim.step(13 * month);
    expect(sim.ad(spot)).toBeUndefined();
    expect(sim.adBoost(1, ME)).toBe(0);
  });
});

describe('konkurencja', () => {
  it('firmy zaczynają w różnych miastach i różnych kolorach', () => {
    const s = begin(newState(map, { ...DEFAULT_FOUNDING, rivals: 5 }));
    s.buyHq(office(s, 9));
    const { companies } = s.state;
    expect(companies).toHaveLength(6);
    expect(new Set(companies.slice(1).map((c) => c.home)).size).toBe(5);
    expect(new Set(companies.map((c) => c.hq)).size).toBe(6);
    expect(new Set(companies.map((c) => c.color)).size).toBe(6);
  });

  it('kupują punkty i zarabiają według tych samych zasad', () => {
    sim = begin(newState(map));
    sim.step(12 * month);
    const rivals = sim.state.companies.slice(1);
    expect(rivals.filter((c) => !c.bankrupt && sim.sitesOf(c.id).length >= 3).length).toBeGreaterThanOrEqual(2);
    expect(Math.max(...rivals.map((c) => total(c.lastMonth)))).toBeGreaterThan(20_000);
    for (const v of sim.state.vehicles) expect(sim.usable(v.from, v.owner) && sim.usable(v.to, v.owner)).toBe(true);
    for (const p of map.places) if (!isHq(p.type)) expect(sim.site(p.id).owner).not.toBe(ME);
  });

  it('punkt konkurenta można odkupić drożej, a jego pojazdy z tej trasy znikają', () => {
    sim = begin(newState(map));
    const shop = nearest('kiosk', 'dairy1');
    for (const id of ['dairy1', shop]) sim.buySite(id, 1);
    sim.buyVehicle('truck_small', { from: 'dairy1', to: shop, product: 'milk' }, 1);
    const price = sim.askingPrice(shop);
    expect(price).toBeGreaterThan(sim.def(shop).price);
    sim.me.money = price;
    expect(sim.takeOver(shop)).toBe(true);
    expect(sim.me.money).toBe(0);
    expect(sim.site(shop).owner).toBe(ME);
    expect(sim.state.vehicles).toHaveLength(0);
    expect(sim.takeOver(sim.company(1).hq!)).toBe(false);
  });

  it('po upadłości punkty firmy znów są do kupienia', () => {
    sim = begin(newState(map));
    sim.buySite('dairy1', 1);
    sim.company(1).ai = null;
    sim.company(1).money = -5_000_000;
    sim.step(3 * month + 1);
    expect(sim.company(1).bankrupt).toBe(true);
    expect(sim.sitesOf(1)).toHaveLength(0);
  });
});

describe('transport', () => {
  it('port skupuje towar i sprowadza surowce po wyższej cenie', () => {
    sim.me.money = 1e6;
    sim.buySite('furniture1');
    const v = sim.buyVehicle('truck_big', sim.routes('truck_big', 'port').find((r) => r.product === 'wood')!)!;
    expect(sim.importPrice('wood')).toBe(Math.round(sim.exportPrice('wood') * IMPORT_MARKUP));
    for (let i = 0; i < 3000 && !(sim.site('furniture1').stock.furniture! > 1); i++) sim.step(0.1);
    expect(v.product).toBe('wood');
    expect(sim.site('furniture1').stock.furniture).toBeGreaterThan(1);
    expect(sim.me.month.import + sim.me.lastMonth.import).toBeLessThan(0);
    sim.buyVehicle('truck_small', { from: 'furniture1', to: 'port', product: 'furniture' });
    sim.step(6 * month);
    expect(sim.me.sold.export).toBeGreaterThan(0);
  });

  it('pociąg jeździ tylko między miastami i dowozi ładunek', () => {
    sim.me.money = 1e9;
    huge();
    for (const p of map.places) sim.buySite(p.id);
    for (const r of sim.routes('wagon')) expect(sim.place(r.from).city).not.toBe(sim.place(r.to).city);
    const coal = map.places.find((p) => p.type === 'coal' && map.cities[p.city]!.kind === 'mining')!.id;
    send('wagon', coal, 'steel1');
    sim.step(5 * month);
    expect(sim.site('steel1').stock.coal).toBeGreaterThan(5);
  });

  it('zapis i odczyt daje ten sam dalszy przebieg, także decyzji konkurentów', () => {
    sim = begin(newState(map));
    sim.step(2 * month);
    const copy = new Sim(generate(sim.state.world), JSON.parse(JSON.stringify(sim.state)) as State);
    sim.step(2 * month);
    copy.step(2 * month);
    expect(copy.state).toEqual(sim.state);
  });
});

describe('wnętrza punktów', () => {
  const shop = () => {
    const id = inCity('store', 1);
    sim.me.money = 2e6;
    expect(sim.buySite(id)).toBe(true);
    return id;
  };

  it('fabryczne wyposażenie i pełna załoga dają zwykłą wydajność', () => {
    sim.me.money = 2e6;
    const farm = nearest('farm', sim.me.hq!);
    sim.buySite(farm);
    expect(sim.service(farm)).toBeCloseTo(1, 1);
    expect(sim.staff(farm)).toBe(sim.crew(farm));
    expect(sim.capacity(farm)).toBe(80);
  });

  it('dostawiony regał powiększa zapas i przyciąga klientów, a sprzedany oddaje część ceny', () => {
    const id = shop();
    const [room, pull, money] = [sim.capacity(id, 'bread'), sim.pull(id, 'bread'), sim.me.money];
    const spot = findPlace(sim.room(id), 'bread')!;
    expect(sim.putItem(id, spot)).toBe(true);
    expect(sim.me.money).toBe(money - ITEMS.bread.price);
    expect(sim.capacity(id, 'bread')).toBe(room * 2);
    expect(sim.pull(id, 'bread')).toBeGreaterThan(pull);
    expect(sim.putItem(id, spot)).toBe(false);
    expect(sim.dropItem(id, sim.room(id).items.length - 1)).toBe(true);
    expect(sim.me.money).toBeCloseTo(money - ITEMS.bread.price * 0.4);
    expect(sim.capacity(id, 'bread')).toBe(room);
  });

  it('bez kasy albo bez załogi sklep nie sprzedaje', () => {
    const id = shop();
    sim.site(id).stock.bread = 50;
    sim.setStaff(id, 0);
    sim.step(month / 4);
    expect(sim.site(id).stock.bread).toBe(50);
    sim.setStaff(id, null);
    while (sim.stats(id).checkouts) sim.dropItem(id, sim.room(id).items.findIndex((i) => i.kind === 'checkout'));
    sim.step(month / 4);
    expect(sim.site(id).stock.bread).toBe(50);
  });

  it('wyższa pensja kosztuje więcej i poprawia obsługę', () => {
    const id = shop();
    const [pay, service] = [sim.wages(id), sim.service(id)];
    sim.setWage(id, 4000);
    expect(sim.wages(id)).toBeGreaterThan(pay);
    expect(sim.service(id)).toBeGreaterThan(service);
    sim.setWage(id, 2000);
    expect(sim.service(id)).toBeLessThan(service);
    sim.step(month / 2);
    expect(sim.me.month.wages).toBeCloseTo(-sim.wages(id) * 15, 0);
  });

  it('sprzedaż mebli przed sprzedażą punktu się nie opłaca', () => {
    const id = shop();
    const back = sim.value(id) * SELL_BACK;
    const before = sim.me.money;
    while (sim.room(id).items.length) sim.dropItem(id, 0);
    sim.sellSite(id);
    expect(sim.me.money - before).toBeCloseTo(back, 0);
  });

  it('rozbudowa powiększa urządzoną salę i dosyła sprzęt', () => {
    const id = shop();
    sim.putItem(id, findPlace(sim.room(id), 'plant')!);
    const { w, items } = sim.room(id);
    sim.upgrade(id);
    sim.step(UPGRADE_DAYS * DAY_SECONDS + 1);
    expect(sim.room(id).w).toBeGreaterThan(w);
    expect(sim.room(id).items.slice(0, items.length)).toEqual(items);
    expect(sim.stats(id).blocked.some(Boolean)).toBe(false);
  });

  it('stary zapis bez wnętrz dalej działa', () => {
    const id = shop();
    const old = JSON.parse(JSON.stringify(sim.state));
    old.version = 4;
    for (const st of Object.values(old.sites) as Record<string, unknown>[]) for (const k of ['room', 'staff', 'wage']) delete st[k];
    for (const c of old.companies) for (const l of [c.month, c.lastMonth]) delete l.wages;
    const next = new Sim(map, upgradeSave(old as State));
    next.step(month);
    expect(next.me.money).not.toBeNaN();
    expect(next.staff(id)).toBe(sim.staff(id));
  });
});

describe('modele samochodów', () => {
  const plant = () => {
    sim.me.money = 1e8;
    huge();
    const id = map.places.find((p) => p.type === 'carplant')!.id;
    const shop = nearest('carshop', id);
    sim.buySite(id);
    sim.buySite(shop);
    return { id, shop };
  };
  const feed = (id: string) => Object.assign(sim.site(id).stock, { steel: 80, plastic: 80 });

  it('nowy model trzeba zaprojektować, a potem wybrać w fabryce', () => {
    const { id } = plant();
    expect(sim.setModel(id, 'suv')).toBe(false);
    const { money } = sim.me;
    expect(sim.design('suv')).toBe(true);
    expect(sim.me.money).toBe(money - CARS.suv.design);
    expect(sim.design('suv')).toBe(false);
    sim.step((DESIGN_DAYS + 1) * DAY_SECONDS);
    expect(sim.setModel(id, 'suv')).toBe(true);
    feed(id);
    sim.step(20 * DAY_SECONDS);
    expect(Object.keys(sim.site(id).cars)).toContain('suv');
  });

  it('salon sprzedaje modele z taśmy, a droższy model daje większy przychód', () => {
    const { id, shop } = plant();
    send('truck_small', id, shop);
    const income = (m: 'mini' | 'sport') => {
      sim.me.designs[m] = 0;
      sim.setModel(id, m);
      Object.assign(sim.site(shop), { stock: { car: 40 }, cars: { [m]: 40 } });
      const [a, b] = [sim.me.sold.car, sim.me.month.shop];
      sim.step(5 * DAY_SECONDS);
      return (sim.me.month.shop - b) / (sim.me.sold.car - a);
    };
    const mini = income('mini');
    expect(income('sport') / mini).toBeCloseTo(CARS.sport.value / CARS.mini.value, 1);
    feed(id);
    sim.step(3 * month);
    const st = sim.site(shop);
    expect(sim.carsAt(shop).reduce((a, [, q]) => a + q, 0)).toBeCloseTo(st.stock.car ?? 0, 3);
    expect(sim.me.soldCars.sport).toBeGreaterThan(0);
  });

  it('model się starzeje, a odświeżenie przywraca zainteresowanie', () => {
    sim.me.money = 1e6;
    sim.state.day = 900;
    const old = sim.fresh('mini');
    expect(old).toBeLessThan(0.95);
    expect(sim.design('mini')).toBe(true);
    expect(sim.fresh('mini')).toBeGreaterThan(old);
  });
});

describe('ogólne pociągi', () => {
  it('linie łączą bez przesiadki każde miasto z każdym', () => {
    const pairs = new Set(sim.net.lines.flatMap((l) => l.ways.flatMap(({ stops }) => stops.flatMap((a, i) => stops.slice(i + 1).map((b) => `${a.city}>${b.city}`)))));
    expect(pairs.size).toBe(map.cities.length * (map.cities.length - 1));
  });

  it('zestaw wagonów jedzie z ładunkiem, wraca pusty i płaci za przewóz', () => {
    sim.me.money = 1e8;
    huge();
    for (const p of map.places.filter((q) => ['coal', 'steel'].includes(q.type))) sim.buySite(p.id);
    const r = sim.routes('wagon').find((q) => q.product === 'coal')!;
    const v = sim.buyVehicle('wagon', r, ME, 3)!;
    expect(sim.capacityOf(v)).toBe(120);
    sim.site(r.from).stock.coal = 80;
    const seen = new Set<string>();
    for (let i = 0; i < 4000; i++) {
      sim.step(0.1);
      seen.add(`${v.phase}${v.train >= 0 ? '+' : ''}`);
    }
    for (const k of ['loading', 'toDropoff+', 'unloading', 'toPickup+']) expect(seen).toContain(k);
    sim.sellVehicle(v.id);
    expect(sim.state.trains.every((t) => t.sets.length === 0)).toBe(true);
  });

  it('pociąg z dawnego zapisu zamienia się we własne wagony', () => {
    const old = JSON.parse(JSON.stringify(sim.state)) as State;
    const [a, b] = [inCity('coal', map.places.find((p) => p.type === 'coal')!.city), map.places.find((p) => p.type === 'steel')!.id];
    old.vehicles = [{ id: 7, owner: ME, kind: 'loco_steam', from: a, to: b, product: 'coal', cargo: 60, phase: 'toDropoff', s: 100, wait: 0, blocked: 0, moving: true } as never];
    Reflect.deleteProperty(old, 'trains');
    for (const c of old.companies) Reflect.deleteProperty(c, 'designs');
    const next = new Sim(map, upgradeSave(old));
    expect(next.state.vehicles[0]).toMatchObject({ kind: 'wagon', count: 3, train: -1 });
    next.step(month);
    expect(next.carReady('mini')).toBe(true);
  });
});
