import { beforeEach, describe, expect, it } from 'vitest';
import { DAY_SECONDS, IMPORT_MARKUP, START_MONEY, VEHICLES } from '../src/sim/config';
import { DEFAULT_FOUNDING, ME, newState, Sim, total, type State } from '../src/sim/sim';
import { generate } from '../src/world/gen';

const map = generate(12);
/** Świat bez konkurentów: sprawdzamy same zasady. */
const alone = () => newState(map, { ...DEFAULT_FOUNDING, rivals: 0 });
let sim: Sim;
const month = 30 * DAY_SECONDS;
const send = (kind: keyof typeof VEHICLES, from: string, to: string) => sim.buyVehicle(kind, sim.routes(kind, from).find((r) => r.to === to)!);
const nearest = (type: string, to: string) =>
  map.places.filter((p) => p.type === type).sort((a, b) => sim.distance('truck_small', a.id, to) - sim.distance('truck_small', b.id, to))[0]!.id;
const inCity = (type: string, city: number) => map.places.find((p) => p.type === type && p.city === city)!.id;

beforeEach(() => {
  sim = new Sim(map, alone());
});

describe('gospodarka', () => {
  it('kupuje zakład tylko za posiadane pieniądze', () => {
    expect(sim.buySite('farm1')).toBe(true);
    expect(sim.me.money).toBe(START_MONEY - 70_000);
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
      sim = new Sim(map, alone());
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
      sim = new Sim(map, alone());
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

describe('konkurencja', () => {
  it('firmy zaczynają w różnych miastach i różnych kolorach', () => {
    const { companies } = newState(map, { ...DEFAULT_FOUNDING, rivals: 5 });
    expect(companies).toHaveLength(6);
    expect(new Set(companies.map((c) => c.home)).size).toBe(6);
    expect(new Set(companies.map((c) => c.color)).size).toBe(6);
  });

  it('kupują punkty i zarabiają według tych samych zasad', () => {
    sim = new Sim(map, newState(map));
    sim.step(12 * month);
    const rivals = sim.state.companies.slice(1);
    expect(rivals.filter((c) => !c.bankrupt && sim.sitesOf(c.id).length >= 3).length).toBeGreaterThanOrEqual(2);
    expect(Math.max(...rivals.map((c) => total(c.lastMonth)))).toBeGreaterThan(20_000);
    for (const v of sim.state.vehicles) expect(sim.usable(v.from, v.owner) && sim.usable(v.to, v.owner)).toBe(true);
    for (const p of map.places) if (p.type !== 'hq') expect(sim.site(p.id).owner).not.toBe(ME);
  });

  it('punkt konkurenta można odkupić drożej, a jego pojazdy z tej trasy znikają', () => {
    sim = new Sim(map, newState(map));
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
    expect(sim.takeOver('hq1')).toBe(false);
  });

  it('po upadłości punkty firmy znów są do kupienia', () => {
    sim = new Sim(map, newState(map));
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
    for (const p of map.places) sim.buySite(p.id);
    for (const r of sim.routes('loco_steam')) expect(sim.place(r.from).city).not.toBe(sim.place(r.to).city);
    const coal = map.places.find((p) => p.type === 'coal' && map.cities[p.city]!.kind === 'mining')!.id;
    send('loco_steam', coal, 'steel1');
    sim.step(5 * month);
    expect(sim.site('steel1').stock.coal).toBeGreaterThan(5);
  });

  it('zapis i odczyt daje ten sam dalszy przebieg, także decyzji konkurentów', () => {
    sim = new Sim(map, newState(map));
    sim.step(2 * month);
    const copy = new Sim(generate(sim.state.world), JSON.parse(JSON.stringify(sim.state)) as State);
    sim.step(2 * month);
    copy.step(2 * month);
    expect(copy.state).toEqual(sim.state);
  });
});
