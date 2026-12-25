import { beforeEach, describe, expect, it } from 'vitest';
import { ADS, AD_DAYS, CARS, DAY_SECONDS, EXPORT_DAYS, HQ, IMPORT_MARKUP, PARTNERS, PLANES, REACH, SELL_BACK, SHIPS, SITES, TEST_MONEY, UNIT_TRADES, UPGRADE_DAYS, VEHICLES } from '../src/sim/config';
import { designDays, type Draft } from '../src/sim/projects';
import { DEFAULT_FOUNDING, ME, newState, Sim, slim, total, upgradeSave, type State, type Vehicle } from '../src/sim/sim';
import { answer, asking, auctionOf, AUCTION_DAYS, bid, nextBid, propose, putUp } from '../src/sim/market';
import { troubles } from '../src/sim/trouble';
import { findPlace, ITEMS, layout, standard, type Room } from '../src/sim/room';
import { abroad, deck, fill, freeBoxes, freight, giveUp, next, ordersOf, place, quote, shipPhase, type Deal } from '../src/sim/trade';
import { CITIES, isHq, type SiteType } from '../src/world/catalog';
import { generate } from '../src/world/gen';

const map = generate(12, 2); // mniejsza mapa wystarcza do zasad i liczy się szybciej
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
const send = (kind: keyof typeof VEHICLES, from: string, to: string) => {
  const r = sim.routes(kind, from).find((q) => q.to === to);
  return r ? sim.buyVehicle(kind, from === 'port' || from === 'airport' ? r : { ...r, product: null }) : null;
};
const nearest = (type: string, to: string) =>
  map.places.filter((p) => p.type === type && !p.grow).sort((a, b) => sim.distance('truck_small', a.id, to) - sim.distance('truck_small', b.id, to))[0]!.id;
const inCity = (type: string, city: number) => map.places.find((p) => p.type === type && p.city === city)!.id;

beforeEach(() => {
  sim = begin();
});

describe('gospodarka', () => {
  it('gra testowa daje ogromną gotówkę tylko graczowi', () => {
    const s = newState(map, { ...DEFAULT_FOUNDING, rich: true });
    expect(s.companies[ME]!.money).toBe(TEST_MONEY);
    expect(Math.max(...s.companies.slice(1).map((c) => c.money))).toBeLessThan(1e6);
  });

  it('kupuje zakład tylko za posiadane pieniądze', () => {
    const { money } = sim.me;
    expect(sim.buySite('farm1')).toBe(true);
    expect(sim.me.money).toBe(money - 70_000);
    expect(sim.buySite('farm1')).toBe(false);
    sim.me.money = 10;
    expect(sim.buySite('steel1')).toBe(false);
    expect(sim.me.money).toBe(10);
  });

  it('na początek wystarczy farma mleczna, pakowalnia, sklep i dwa furgony', () => {
    const packer = nearest('packer', 'dairy1');
    const shop = nearest('supermarket', packer);
    for (const id of ['dairy1', packer, shop]) expect(sim.buySite(id)).toBe(true);
    expect(sim.routes('truck_small', 'dairy1').some((r) => r.to === shop)).toBe(false);
    expect(send('truck_small', 'dairy1', packer)).not.toBeNull();
    expect(send('truck_small', packer, shop)).not.toBeNull();
    sim.step(6 * month);
    expect(sim.me.sold.milk).toBeGreaterThan(20);
    expect(total(sim.me.lastMonth)).toBeGreaterThan(0);
  });

  it('farma sieje, co się jej każe, a pakowalnia przygotowuje to do sklepu', () => {
    sim.me.money = 5e6;
    const packer = nearest('packer', 'farm1');
    const shop = nearest('supermarket', packer);
    for (const id of ['farm1', packer, shop]) sim.buySite(id);
    // świeżo kupiony punkt przestawia się za darmo i od razu
    const { money } = sim.me;
    expect(sim.setLine('farm1', 0, 2)).toBe(true);
    expect(sim.setLine(packer, 0, 1)).toBe(false); // centrum logistyczne pakuje wszystko naraz
    expect(sim.me.money).toBe(money);
    const [a, b] = [send('truck_small', 'farm1', packer)!, send('truck_small', packer, shop)!];
    sim.step(5 * month);
    expect([a.product, b.product]).toEqual(['potato', 'spuds']);
    expect(sim.me.sold.spuds).toBeGreaterThan(20);
    // zmiana uprawy w trakcie: koszt, czekanie na plony i nowe trasy
    const before = sim.me.month.invest;
    expect(sim.setLine('farm1', 0, 3)).toBe(true);
    expect(sim.me.month.invest).toBe(before - 3000);
    expect(sim.rate('farm1')).toBe(0);
    expect(sim.site('farm1').stock.potato ?? 0).toBeGreaterThanOrEqual(0);
    expect([a.to, b.to]).toEqual([packer, shop]);
    sim.step(6 * month);
    expect(sim.me.sold.greens).toBeGreaterThan(10);
  });

  it('zapis sprzed pakowalni: firma z mlekiem prosto z farmy dostaje pakowalnię i drugi odcinek trasy', () => {
    const shop = nearest('supermarket', 'dairy1');
    for (const id of ['dairy1', shop]) sim.buySite(id);
    sim.state.vehicles.push({ id: 900, owner: ME, kind: 'truck_small', from: 'dairy1', to: shop, product: 'milk', count: 1, train: -1, model: null, cargo: 9, phase: 'toDropoff', s: 5, wait: 0, blocked: 0, moving: true } as unknown as Vehicle);
    sim.site('dairy1').stock.milk = 12;
    const old = JSON.parse(JSON.stringify({ ...sim.state, version: 7 })) as State;
    for (const st of Object.values(old.sites)) Object.assign(st, { lines: undefined, runs: undefined, models: undefined, sown: undefined });
    for (const c of old.companies) delete (c.sold as Partial<typeof c.sold>).greens;
    for (const p of map.places) if (p.type === 'packer') delete old.sites[p.id];
    sim = new Sim(map, upgradeSave(old));
    expect(sim.state.version).toBe(20);
    expect(sim.site('dairy1').stock).toEqual({ rawmilk: 12 });
    expect(sim.sitesOf(ME).filter((p) => p.type === 'packer')).toHaveLength(1);
    sim.step(4 * month);
    expect(sim.me.sold.milk).toBeGreaterThan(10);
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
    expect(run('anchor', 1400)).toBeGreaterThan(run('kiosk', 1400));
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

describe('centrum handlowe', () => {
  const hall = map.places.find((p) => p.type === 'mall' && p.city === 1)!.id;

  it('lokal kupuje się osobno, z wybraną branżą, a całego centrum nie da się kupić', () => {
    sim.me.money = 1e6;
    expect(sim.buySite(hall)).toBe(false);
    expect(sim.buySite(`${hall}.3`, ME, 0, 'drug')).toBe(true);
    expect(sim.def(`${hall}.3`).accepts).toEqual(['soap', 'cosmetics']);
    expect(sim.buySite(`${hall}.4`, ME, 0, 'all')).toBe(true); // dom towarowy mieści się tylko w dużym lokalu
    expect(sim.site(`${hall}.4`).trade).toBe(UNIT_TRADES[3]);
    expect(sim.sitesOf(ME).filter((p) => p.host === hall)).toHaveLength(2);
  });

  it('sprzedaje, a zmiana branży czyści półki i trasy', () => {
    sim.me.money = 1e6;
    const id = `${hall}.1`;
    sim.buySite(id);
    sim.site(id).stock.bread = 50;
    sim.step(5 * DAY_SECONDS);
    expect(sim.me.sold.bread).toBeGreaterThan(0);
    const { money } = sim.me;
    expect(sim.setTrade(id, 'electro')).toBe(true);
    expect(sim.site(id).stock.bread).toBeUndefined();
    expect(sim.me.money).toBeLessThan(money);
    expect(Object.keys(sim.stats(id).shelves).sort()).toEqual(['agd', 'tv']);
  });

  it('supermarket można kupić od razu z jedną branżą, a cena i półki się do niej dopasowują', () => {
    sim.me.money = 1e6;
    const id = map.places.find((p) => p.type === 'supermarket' && sim.isOpen(p.id) && sim.site(p.id).owner < 0)!.id;
    expect([sim.site(id).trade, sim.def(id).name, sim.def(id).price]).toEqual(['mixed', 'Supermarket', 95_000]);
    expect(sim.setTrade(id, 'books')).toBe(false); // księgarnia jest tylko w centrum handlowym
    expect(sim.setTrade(id, 'home')).toBe(true);
    const { price, accepts } = sim.def(id);
    expect(accepts).toEqual(['furniture', 'tv', 'agd']);
    expect(sim.buySite(id)).toBe(true);
    expect(sim.me.money).toBe(1e6 - price);
    expect(Object.keys(sim.stats(id).shelves).sort()).toEqual(['agd', 'furniture', 'tv']);
    expect(sim.tradePrice(id, 'mixed')).toBeLessThan(sim.tradePrice(id, 'electro'));
  });

  it('w zapisie sprzed specjalizacji supermarket sprzedaje dalej wszystko, a urządzona sala dostaje nowy układ', () => {
    sim.me.money = 1e6;
    const id = map.places.find((p) => p.type === 'supermarket' && sim.isOpen(p.id) && sim.site(p.id).owner < 0)!.id;
    sim.buySite(id);
    const old = JSON.parse(JSON.stringify({ ...sim.state, version: 19 })) as State;
    const room: Room = { w: 14, d: 14, gap: 10, floor: 'wood', wall: 'brick', items: [{ kind: 'milk', x: 0, y: 4, turn: 0 }] };
    Object.assign(old.sites[id]!, { trade: null, room });
    const next = new Sim(map, upgradeSave(old));
    expect(next.def(id).accepts).toContain('meat');
    expect(next.room(id)).toMatchObject({ floor: 'wood', wall: 'brick', d: layout('supermarket:mixed', 1).d });
    expect(next.stats(id).shelves).toEqual(standard('supermarket:mixed', 1).shelves);
  });

  it('w starym zapisie właściciel centrum zostaje przy największym lokalu i dostaje zwrot', () => {
    const old = generate(12, 1);
    const mall = old.places.find((p) => p.type === 'mall' && !p.grow)!.id;
    const s = JSON.parse(JSON.stringify({ ...newState(old), version: 11, layout: undefined })) as State;
    for (const id of Object.keys(s.sites)) if (id.includes('.')) delete s.sites[id];
    Object.assign(s.sites[mall]!, { owner: ME, stock: { bread: 20 }, trade: undefined });
    s.vehicles.push({ id: 900, owner: ME, kind: 'truck_small', from: 'mill1', to: mall, product: 'bread', count: 1, train: -1, model: null, cargo: 0, phase: 'toPickup', s: 0, wait: 0, blocked: 0, moving: true } as unknown as Vehicle);
    const { money } = s.companies[ME]!;
    const up = upgradeSave(s);
    const moved = new Sim(generate(up.world, up.layout), up);
    expect(moved.site(mall).owner).toBe(-1);
    expect(moved.site(`${mall}.1`)).toMatchObject({ owner: ME, stock: { bread: 20 }, trade: 'all' });
    expect(moved.state.vehicles.find((v) => v.id === 900)!.to).toBe(`${mall}.1`);
    expect(moved.me.money).toBeGreaterThan(money);
  });
});

describe('rosnące miasto', () => {
  it('buduje nowe punkty, gdy zabudowa do nich dojdzie, i nie przekracza największej wielkości', () => {
    const p = map.places.filter((q) => SITES[q.type as SiteType].pull && q.grow > 0 && q.city === 1).sort((a, b) => b.grow - a.grow)[0]!;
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
    // na mapie testów nie ma autostrad, więc i billboardów przy nich
    expect(new Set(map.spots.map((q) => q.kind)).size).toBe(Object.keys(ADS).length - 1);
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
    sim.step(9 * month);
    const rivals = sim.state.companies.slice(1);
    // dostawy przychodzą partiami, więc jeden miesiąc niewiele mówi: liczy się cały kwartał
    const quarter = rivals.map(() => 0);
    for (let m = 0; m < 3; m++) {
      sim.step(month);
      rivals.forEach((c, i) => (quarter[i] = quarter[i]! + total(c.lastMonth)));
    }
    expect(rivals.filter((c) => !c.bankrupt && sim.sitesOf(c.id).length >= 3).length).toBeGreaterThanOrEqual(2);
    expect(Math.max(...quarter)).toBeGreaterThan(60_000);
    for (const v of sim.state.vehicles) expect(sim.usable(v.from, v.owner) && sim.usable(v.to, v.owner)).toBe(true);
    for (const p of map.places) if (!isHq(p.type)) expect(sim.site(p.id).owner).not.toBe(ME);
  });

  it('punkt konkurenta można odkupić drożej, a jego pojazdy z tej trasy znikają', () => {
    sim = begin(newState(map));
    const shop = nearest('packer', 'dairy1');
    for (const id of ['dairy1', shop]) sim.buySite(id, 1);
    expect(sim.buyVehicle('truck_small', { from: 'dairy1', to: shop, product: 'rawmilk' }, 1)).not.toBeNull();
    const price = sim.askingPrice(shop);
    expect(price).toBeGreaterThan(sim.def(shop).price);
    sim.me.money = price;
    expect(sim.takeOver(shop)).toBe(true);
    expect(sim.me.money).toBe(0);
    expect(sim.site(shop).owner).toBe(ME);
    expect(sim.state.vehicles).toHaveLength(0);
    expect(sim.takeOver(sim.company(1).hq!)).toBe(false);
  });

  describe('licytacje i targowanie się', () => {
    const rich = () => {
      sim = begin(newState(map, { ...DEFAULT_FOUNDING, rich: true }));
      huge();
      const shop = nearest('supermarket', 'dairy1');
      sim.company(1).money = 1e6;
      expect(sim.buySite(shop, 1)).toBe(true);
      return shop;
    };

    it('przebity dostaje pieniądze z powrotem, a punkt idzie do zwycięzcy', () => {
      const shop = rich();
      for (const c of sim.state.companies) if (c.ai) c.ai.next = 1e9; // konkurenci nic poza licytacją nie robią
      expect(putUp(sim, shop, 50_000, 1)).toBe(true);
      expect(bid(sim, shop, 40_000)).toBe(false); // poniżej ceny wywoławczej
      const before = sim.me.money;
      expect(bid(sim, shop, 50_000)).toBe(true);
      expect(sim.me.money).toBe(before - 50_000);
      expect(bid(sim, shop, 60_000)).toBe(false); // siebie się nie przebija
      sim.company(2).money = 1e6;
      expect(bid(sim, shop, nextBid(auctionOf(sim, shop)!), 2)).toBe(true);
      expect(sim.me.money).toBe(before);
      expect(sim.takeOver(shop)).toBe(false); // pod młotkiem nie ma sprzedaży od ręki
      expect(bid(sim, shop, 900_000)).toBe(true);
      const seller = sim.company(1).money;
      sim.step((AUCTION_DAYS + 2) * DAY_SECONDS);
      expect(auctionOf(sim, shop)).toBeUndefined();
      expect(sim.site(shop).owner).toBe(ME);
      expect(sim.company(1).money).toBeGreaterThan(seller + 700_000);
    });

    it('konkurenci licytują punkty wystawione przez gracza', () => {
      rich();
      for (const c of sim.state.companies) if (c.ai) Object.assign(c, { money: 2e6 });
      const own = nearest('furniture', 'dairy1');
      sim.buySite(own);
      expect(putUp(sim, own, 30_000)).toBe(true);
      sim.step(20 * DAY_SECONDS);
      const a = auctionOf(sim, own)!;
      expect(a.bids).toBeGreaterThan(0);
      expect(a.bid).toBeLessThan(sim.value(own) * 2);
      expect(sim.sellSite(own)).toBe(false); // jest już oferta
      for (let d = 0; d < 120 && auctionOf(sim, own); d++) sim.step(DAY_SECONDS);
      expect(sim.site(own).owner).toBeGreaterThan(ME);
    });

    it('właściciel schodzi z ceny, przyjmuje rozsądną ofertę i obraża się na śmieszną', () => {
      const shop = rich();
      const ask = sim.askingPrice(shop);
      expect(propose(sim, shop, ask * 0.6)).toBe('counter');
      const lower = asking(sim, shop);
      expect(lower).toBeLessThan(ask);
      const { money } = sim.me;
      expect(propose(sim, shop, lower)).toBe('sold');
      expect(sim.me.money).toBe(money - lower);
      expect(sim.site(shop).owner).toBe(ME);
      sim.company(1).money = 1e6;
      const other = nearest('kiosk', 'dairy1');
      sim.buySite(other, 1);
      expect(propose(sim, other, 1000)).toBe('insulted');
      expect(propose(sim, other, sim.askingPrice(other) * 0.95)).toBe('closed');
    });

    it('gracz może przyjąć ofertę konkurenta', () => {
      rich();
      const own = nearest('kiosk', 'dairy1');
      sim.buySite(own);
      sim.company(2).money = 1e6;
      sim.state.proposals.push({ id: own, from: 2, price: 200_000, until: 99 });
      const { money } = sim.me;
      expect(answer(sim, own, true)).toBe(true);
      expect(sim.me.money).toBe(money + 200_000);
      expect(sim.site(own).owner).toBe(2);
      expect(sim.state.proposals).toHaveLength(0);
    });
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
  it('o odbiorcach decyduje zasięg, który rośnie z poziomem, a nie ich liczba', () => {
    sim.me.money = 1e8;
    huge();
    sim.buySite('mill1');
    const shops = map.places.filter((p) => p.type === 'supermarket' && !p.grow).map((p) => p.id);
    shops.forEach((id) => sim.buySite(id));
    const near = (level: number) => shops.filter((id) => sim.far('mill1', id) <= REACH[level - 1]!);
    expect(near(2).length).toBeGreaterThan(near(1).length);
    for (const level of [1, 2]) {
      sim.site('mill1').level = level;
      expect(new Set(sim.routes('truck_small', 'mill1').map((r) => r.to))).toEqual(new Set([...near(level), 'port', ...(sim.def('airport').accepts.includes('bread') ? ['airport'] : [])]));
      for (const id of near(level)) expect(send('truck_small', 'mill1', id)).not.toBeNull();
    }
    sim.site('mill1').level = 1;
    const far = shops.find((id) => !near(1).includes(id))!;
    expect(sim.buyVehicle('truck_small', { from: 'mill1', to: far, product: 'bread' })).toBeNull();
    // pociągi wożą bez ograniczeń
    if (sim.place(far).city !== sim.place('mill1').city) expect(sim.buyVehicle('wagon', { from: 'mill1', to: far, product: 'bread' })).not.toBeNull();
  });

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
    const copy = new Sim(generate(sim.state.world, sim.state.layout), JSON.parse(JSON.stringify(slim(sim.state, map))) as State);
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
    expect(sim.capacity(id, 'bread')).toBe(room * 1.5); // stały dwa regały, jest trzeci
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
  const suvDraft: Draft = { product: 'car', form: 'suv', name: '', grade: 'plain', color: '#c8322b', parts: [] };

  it('nowy model trzeba zaprojektować, a potem wybrać w fabryce', () => {
    const { id } = plant();
    expect(sim.setModel(id, 'suv')).toBe(false);
    const { money } = sim.me;
    const suv = sim.draw(suvDraft)!;
    expect(sim.me.money).toBe(money - CARS.suv.design);
    expect(sim.setModel(id, suv.id)).toBe(false);
    sim.step((designDays('car') + 1) * DAY_SECONDS);
    expect(sim.setModel(id, suv.id)).toBe(true);
    feed(id);
    sim.step(20 * DAY_SECONDS);
    expect(Object.keys(sim.site(id).kinds.car!)).toContain(suv.id);
  });

  it('salon sprzedaje modele z taśmy, a droższy model daje większy przychód', () => {
    const { id, shop } = plant();
    send('truck_small', id, shop);
    const income = (m: 'mini' | 'sport') => {
      if (!sim.design(ME, m)) sim.me.designs.push({ ...suvDraft, form: m, id: m, day: 0, sold: 0 });
      sim.setModel(id, m);
      Object.assign(sim.site(shop), { stock: { car: 40 }, kinds: { car: { [m]: 40 } } });
      const [a, b] = [sim.me.sold.car, sim.me.month.shop];
      sim.step(5 * DAY_SECONDS);
      return (sim.me.month.shop - b) / (sim.me.sold.car - a);
    };
    const mini = income('mini');
    expect(income('sport') / mini).toBeCloseTo(CARS.sport.value / CARS.mini.value, 1);
    feed(id);
    sim.step(3 * month);
    const st = sim.site(shop);
    expect(sim.kindsAt(shop, 'car').reduce((a, [, q]) => a + q, 0)).toBeCloseTo(st.stock.car ?? 0, 3);
    expect(sim.design(ME, 'sport')!.sold).toBeGreaterThan(0);
  });

  it('model się starzeje, a odświeżenie przywraca zainteresowanie', () => {
    sim.me.money = 1e6;
    sim.state.day = 900;
    const mini = sim.design(ME, 'mini')!;
    const old = sim.fresh(mini);
    expect(old).toBeLessThan(0.95);
    expect(sim.redraw('mini')).toBe(true);
    expect(sim.fresh(mini)).toBeGreaterThan(old);
  });
});

describe('projekty towarów i usługi', () => {
  const rich = () => {
    sim.me.money = 1e8;
    huge();
  };
  const bed: Draft = { product: 'furniture', form: 'bed', name: ' Sen  Królewski ', grade: 'premium', color: '#2f6fc4', parts: ['soft'] };

  it('zaprojektowany mebel schodzi z linii i sprzedaje się drożej niż zwykły', () => {
    rich();
    const works = map.places.find((p) => p.type === 'furniture')!.id;
    const shop = nearest('store', works);
    sim.buySite(works);
    sim.buySite(shop);
    const d = sim.draw(bed)!;
    expect(d.name).toBe('Sen Królewski');
    sim.step((designDays('furniture') + 1) * DAY_SECONDS);
    expect(sim.setModel(works, d.id)).toBe(true);
    sim.site(works).stock.wood = 80;
    sim.step(5 * DAY_SECONDS);
    expect(sim.site(works).kinds.furniture![d.id]).toBeGreaterThan(0);
    sim.step(5 * DAY_SECONDS); // poza koniec miesiąca, bo wtedy zeruje się bilans
    const income = (m: string) => {
      Object.assign(sim.site(shop), { stock: { furniture: 40 }, kinds: { furniture: { [m]: 40 } } });
      const [a, b] = [sim.me.sold.furniture, sim.me.month.shop];
      sim.step(5 * DAY_SECONDS);
      return (sim.me.month.shop - b) / (sim.me.sold.furniture - a);
    };
    expect(income(d.id) / income('')).toBeGreaterThan(1.1);
    expect(d.sold).toBeGreaterThan(0);
  });

  it('projektu z obcymi częściami albo bez pieniędzy nie da się zamówić', () => {
    rich();
    expect(sim.draw({ ...bed, parts: ['nie-ma-takiej'] })).toBeNull();
    expect(sim.draw({ ...bed, form: 'suv' })).toBeNull();
    sim.me.money = 10;
    expect(sim.draw(bed)).toBeNull();
  });

  it('hala budowlana robi trzy rzeczy, sprzedaje je na miejscu i wysyła do sklepu budowlanego', () => {
    rich();
    const hall = map.places.find((p) => p.type === 'buildhall')!.id;
    const shop = nearest('buildstore', hall);
    expect(sim.buySite(hall)).toBe(true);
    expect(sim.buySite(shop)).toBe(true);
    Object.assign(sim.site(hall).stock, { coal: 60, ore: 60, tiles: 60 });
    expect(sim.goodsOf(hall)).toContain('tiles');
    expect(send('truck_small', hall, 'port')).not.toBeNull();
    sim.site(hall).level = 3; // dalej niż sąsiedztwo zakład wozi dopiero po rozbudowie
    expect(sim.inReach(hall, shop)).toBe(sim.far(hall, shop) <= REACH[2]!);
    sim.step(8 * DAY_SECONDS);
    expect(sim.me.sold.tiles).toBeGreaterThan(0);
    expect(sim.me.sold.export).toBeGreaterThan(0);
  });

  it('zakład przemysłowy rośnie do szóstego poziomu, a farma i sklep do trzeciego', () => {
    rich();
    const works = map.places.find((p) => p.type === 'snackworks')!.id;
    for (const id of [works, 'farm1', 'store1']) {
      if (sim.site(id).owner !== ME) expect(sim.buySite(id)).toBe(true);
      let n = 0;
      while (sim.upgradePrice(id) !== null && n++ < 9) {
        expect(sim.upgrade(id)).toBe(true);
        sim.step((UPGRADE_DAYS + 1) * DAY_SECONDS);
      }
      expect(sim.site(id).level).toBe(id === works ? 6 : 3);
    }
    // szósta linia działa tak samo jak pierwsza i może robić coś innego
    const near = (level: number) => sim.rate(works, level);
    expect(near(6)).toBeGreaterThan(near(3) * 2);
    sim.setLine(works, 5, 2);
    expect(sim.def(works).makes).toContain('sweets');
    Object.assign(sim.site(works).stock, { grain: 60, rawmilk: 60 });
    sim.step(3 * DAY_SECONDS);
    expect(sim.site(works).stock.sweets).toBeGreaterThan(0);
  });

  it('zapis sprzed szóstego poziomu dostaje miejsce na nowe linie i towary', () => {
    const old = JSON.parse(JSON.stringify(sim.state));
    old.version = 16;
    for (const st of Object.values(old.sites) as { lines: number[]; sown: number[]; runs: number[]; models: string[] }[]) for (const k of ['lines', 'sown', 'runs', 'models'] as const) st[k].length = 3;
    for (const id of Object.keys(old.sites)) if (/^(snackworks|buildhall|buildstore)/.test(id)) delete old.sites[id];
    for (const c of old.cities) delete c.local.chips;
    const next = new Sim(map, upgradeSave(old));
    for (const st of Object.values(next.state.sites)) expect([st.lines.length, st.sown.length, st.runs.length, st.models.length]).toEqual([6, 6, 6, 6]);
    expect(next.site(map.places.find((p) => p.type === 'buildhall')!.id).owner).toBeLessThan(0);
    next.step(month);
    expect(next.state.cities[0]!.local.chips).toBeGreaterThan(0);
  });

  it('restauracja zamienia produkty na posiłki i sprzedaje je na miejscu', () => {
    rich();
    const id = map.places.find((p) => p.type === 'restaurant')!.id;
    sim.site(id).open = 0;
    sim.buySite(id);
    expect(troubles(sim, id).join()).toContain('Brakuje surowca');
    for (const p of sim.def(id).accepts) sim.site(id).stock[p] = sim.capacity(id, p);
    sim.step(10 * DAY_SECONDS);
    expect(sim.me.sold.meal).toBeGreaterThan(0);
    expect(sim.goodsOf(id, ME)).not.toContain('meal');
  });

  it('zapis z dawnymi projektami aut zachowuje modele i auta na placu', () => {
    const old = JSON.parse(JSON.stringify(sim.state));
    old.version = 13;
    const lot = map.places.find((p) => p.type === 'carshop')!.id;
    for (const st of Object.values(old.sites) as Record<string, unknown>[]) {
      delete st.kinds;
      st.cars = {};
    }
    Object.assign(old.sites[lot], { stock: { car: 5 }, cars: { suv: 3, mini: 2 } });
    for (const c of old.companies) Object.assign(c, { designs: { mini: 0, suv: 12 }, soldCars: { suv: 7 } });
    const next = new Sim(map, upgradeSave(old));
    expect(next.state.version).toBe(20);
    expect(next.design(ME, 'suv')).toMatchObject({ product: 'car', form: 'suv', day: 12, sold: 7 });
    expect(Object.fromEntries(next.kindsAt(lot, 'car'))).toEqual({ suv: 3, mini: 2 });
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
    expect(next.ready(next.design(ME, 'mini'))).toBe(true);
  });
});

describe('handel zagraniczny', () => {
  const deal = (more: Partial<Deal> = {}): Deal => ({ dir: 'export', way: 'sea', partner: 'sweden', product: 'bread', qty: 40, repeat: false, ...more });
  const days = (n: number) => sim.step(n * DAY_SECONDS);

  it('przy nabrzeżu stoi naraz jeden statek, a rozkład się powtarza', () => {
    for (let d = 0; d < 120; d += 0.5) {
      const docked = Array.from({ length: SHIPS.count }, (_, k) => shipPhase(k, d)).filter((q) => q >= SHIPS.dock && q < SHIPS.leave);
      expect(docked.length).toBeLessThanOrEqual(1);
    }
    for (const way of ['sea', 'air'] as const) for (const what of ['unload', 'leave'] as const) {
      const first = next(way, what, 5);
      expect(first).toBeGreaterThanOrEqual(5);
      expect(next(way, what, first + 1) - first).toBe(way === 'sea' ? SHIPS.every : PLANES.every);
    }
    expect(Array.from({ length: SHIPS.count }, (_, k) => shipPhase(k, next('sea', 'leave', 40)))).toContain(SHIPS.leave);
  });

  it('towar dowieziony do portu wypływa statkiem, a zapłata przychodzi po rejsie', () => {
    sim.me.money = 1e7;
    const mill = nearest('mill', 'port');
    sim.buySite(mill);
    sim.site(mill).stock.bread = 60;
    const spot = sim.exportPrice('bread');
    const o = place(sim, ME, deal())!;
    expect(o.price).toBeGreaterThan(spot);
    send('truck_big', mill, 'port');
    for (let i = 0; i < 100 && o.phase === 'open'; i++) days(1);
    expect(o.phase).toBe('ready');
    expect(sim.me.sold.export).toBeLessThan(20 * spot); // najwyżej resztka z pełnej ciężarówki
    for (let i = 0; i < SHIPS.every + 1 && o.phase === 'ready'; i++) days(1);
    expect(o.phase).toBe('away');
    expect(sim.me.month.freight + sim.me.lastMonth.freight).toBeLessThan(0);
    const before = sim.me.sold.export; // nadwyżkę ponad umowę port skupuje od razu
    days(PARTNERS.sweden.sea + 1);
    expect(sim.me.sold.export - before).toBeGreaterThanOrEqual(40 * o.price - 1);
    expect(sim.me.deals).toBe(1);
    expect(sim.state.goals).toContain('abroad');
  });

  it('import opłaca się z góry, a odbierają go własne pojazdy', () => {
    sim.me.money = 1e7;
    const shop = nearest('store', 'port');
    sim.buySite(shop);
    expect(sim.routes('truck_small', 'port').some((r) => r.product === 'tv')).toBe(false);
    const { money } = sim.me;
    const d = deal({ dir: 'import', partner: 'china', product: 'tv', qty: 20 });
    const q = quote(sim, ME, d)!;
    const o = place(sim, ME, d)!;
    expect(sim.me.money).toBe(money - q.goods - q.freight);
    const v = sim.buyVehicle('truck_small', { from: 'port', to: shop, product: 'tv' })!;
    days(20);
    expect(v.cargo).toBe(0);
    days(o.until - sim.state.day + 1);
    expect((sim.me.yard.port.tv ?? 0) + v.cargo + (sim.site(shop).stock.tv ?? 0)).toBeGreaterThan(15);
    days(40);
    expect(sim.me.sold.tv).toBeGreaterThan(0);
    expect(ordersOf(sim, ME)).toHaveLength(0);
  });

  it('samolot jest szybszy i droższy, a ciężkich towarów nie bierze', () => {
    sim.me.money = 1e7;
    const air = place(sim, ME, deal({ dir: 'import', way: 'air', partner: 'china', product: 'tv', qty: 20 }))!;
    const sea = place(sim, ME, deal({ dir: 'import', partner: 'china', product: 'tv', qty: 20 }))!;
    expect(air.until).toBeLessThan(sea.until);
    expect(freight('air', 'china', 20)).toBeGreaterThan(freight('sea', 'china', 20));
    expect(place(sim, ME, deal({ way: 'air', product: 'grain' }))).toBeNull();
    days(air.until - sim.state.day + 1);
    expect(sim.me.yard.airport.tv).toBeCloseTo(20, 5);
    expect(sim.hubGoods('airport')).toEqual(['tv']);
  });

  it('własny kontener obniża fracht i wraca po rejsie', () => {
    sim.me.money = 1e7;
    expect(sim.trade(1)).toBe(true);
    const q = quote(sim, ME, deal())!;
    expect([q.own, q.rented]).toEqual([1, 1]);
    expect(q.freight).toBeLessThan(freight('sea', 'sweden', 40));
    const o = place(sim, ME, deal())!;
    expect(freeBoxes(sim, ME)).toBe(0);
    expect(sim.trade(-1)).toBe(false);
    fill(sim, ME, 'port', 'bread', 40, 1);
    days(SHIPS.every + PARTNERS.sweden.sea * 2 + 3);
    expect(sim.state.orders).not.toContain(o);
    expect(freeBoxes(sim, ME)).toBe(1);
    const seen = new Set<string | null>();
    place(sim, ME, deal());
    fill(sim, ME, 'port', 'bread', 40, 1);
    for (let i = 0; i < SHIPS.every; i++) {
      days(1);
      for (let k = 0; k < SHIPS.count; k++) deck(sim, k).forEach((c) => seen.add(c));
    }
    expect(seen).toContain(sim.me.color);
  });

  it('po terminie firma płaci karę za brakujący towar, a reszta i tak płynie', () => {
    const o = place(sim, ME, deal())!;
    fill(sim, ME, 'port', 'bread', 15, 1);
    days(EXPORT_DAYS + 1);
    expect(o.qty).toBe(15);
    expect(o.phase).not.toBe('open');
    expect(sim.me.month.export + sim.me.lastMonth.export).toBeLessThan(0);
  });

  it('stałe zlecenie ponawia się samo, a duże ilości psują cenę', () => {
    sim.me.money = 1e7;
    const first = place(sim, ME, deal({ repeat: true, qty: 200 }))!;
    expect(abroad(sim, 'export', 'sweden', 'bread')).toBeLessThan(first.price);
    fill(sim, ME, 'port', 'bread', 200, 1);
    days(SHIPS.every + 1);
    const again = ordersOf(sim, ME).find((o) => o.phase === 'open')!;
    expect(again).toMatchObject({ product: 'bread', qty: 200, repeat: true });
    expect(giveUp(sim, again.id)).toBe(true);
    expect(ordersOf(sim, ME)).not.toContain(again);
  });

  it('starszy zapis dostaje lotnisko i puste zlecenia', () => {
    const old = structuredClone(sim.state) as State;
    Object.assign(old, { version: 6 });
    Reflect.deleteProperty(old.sites, 'airport');
    for (const k of ['orders', 'abroad']) Reflect.deleteProperty(old, k);
    for (const c of old.companies) for (const k of ['boxes', 'yard', 'deals']) Reflect.deleteProperty(c, k);
    const later = new Sim(map, upgradeSave(old));
    later.step(month);
    expect(later.usable('airport', ME)).toBe(true);
    expect(later.me.money).not.toBeNaN();
    expect(place(later, ME, deal())).not.toBeNull();
  });
});
