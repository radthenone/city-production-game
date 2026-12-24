import { beforeEach, describe, expect, it } from 'vitest';
import { DAY_SECONDS, IMPORT_MARKUP, START_MONEY, VEHICLES } from '../src/sim/config';
import { newState, Sim, type State } from '../src/sim/sim';
import { generate } from '../src/world/gen';

const map = generate(12);
let sim: Sim;
const month = 30 * DAY_SECONDS;
const send = (kind: keyof typeof VEHICLES, from: string, to: string) => sim.buyVehicle(kind, sim.routes(kind, from).find((r) => r.to === to)!);
const nearest = (type: string, to: string) =>
  map.places.filter((p) => p.type === type).sort((a, b) => sim.distance('truck_small', a.id, to) - sim.distance('truck_small', b.id, to))[0]!.id;

beforeEach(() => {
  sim = new Sim(map, newState(map));
});

describe('gospodarka', () => {
  it('kupuje zakład tylko za posiadane pieniądze', () => {
    expect(sim.buySite('farm1')).toBe(true);
    expect(sim.state.money).toBe(START_MONEY - 70_000);
    expect(sim.buySite('farm1')).toBe(false);
    sim.state.money = 10;
    expect(sim.buySite('steel1')).toBe(false);
    expect(sim.state.money).toBe(10);
  });

  it('łańcuch zboże, pieczywo, sklep zarabia na siebie', () => {
    const mill = nearest('mill', 'farm1');
    const store = nearest('store', mill);
    for (const id of ['farm1', mill, store]) sim.buySite(id);
    send('truck_small', 'farm1', mill);
    send('truck_small', mill, store);
    sim.step(8 * month);
    expect(sim.state.sold.bread).toBeGreaterThan(20);
    const l = sim.state.lastMonth;
    expect(l.shop + l.upkeep + l.vehicles).toBeGreaterThan(0);
  });

  it('funkcja miasta podnosi wydajność', () => {
    const mine = map.places.find((p) => p.type === 'coal' && map.cities[p.city]!.kind === 'mining')!;
    const other = map.places.find((p) => p.type === 'coal' && map.cities[p.city]!.kind !== 'mining')!;
    expect(sim.rate(mine.id)).toBeGreaterThan(sim.rate(other.id));
  });

  it('wyższa cena zmniejsza udział w rynku', () => {
    const run = (price: number) => {
      sim = new Sim(map, newState(map));
      sim.buySite('store1');
      sim.setPrice(1, 'bread', price);
      sim.state.sites.store1!.stock.bread = 80;
      sim.step(4 * DAY_SECONDS);
      return sim.state.cities[1]!.market.bread.share;
    };
    expect(run(1000)).toBeGreaterThan(run(2000));
  });

  it('zaopatrzone miasto rośnie szybciej', () => {
    sim.buySite('store1');
    Object.assign(sim.state.sites.store1!.stock, { bread: 80, furniture: 80, tools: 80 });
    sim.step(month);
    const start = newState(map).cities;
    const grown = (i: number) => sim.state.cities[i]!.population / start[i]!.population;
    expect(grown(1)).toBeGreaterThan(grown(2));
  });

  it('trzy miesiące na minusie kończą grę', () => {
    sim.state.money = -1_000_000;
    sim.step(3 * month + 1);
    expect(sim.state.bankrupt).toBe(true);
  });
});

describe('transport', () => {
  it('port skupuje towar i sprowadza surowce po wyższej cenie', () => {
    sim.state.money = 1e6;
    sim.buySite('furniture1');
    const v = sim.buyVehicle('truck_big', sim.routes('truck_big', 'port').find((r) => r.product === 'wood')!)!;
    expect(sim.importPrice('wood')).toBe(Math.round(sim.exportPrice('wood') * IMPORT_MARKUP));
    for (let i = 0; i < 3000 && !(sim.state.sites.furniture1!.stock.furniture! > 1); i++) sim.step(0.1);
    expect(v.product).toBe('wood');
    expect(sim.state.sites.furniture1!.stock.furniture).toBeGreaterThan(1);
    expect(sim.state.month.import + sim.state.lastMonth.import).toBeLessThan(0);
    sim.buyVehicle('truck_small', { from: 'furniture1', to: 'port', product: 'furniture' });
    sim.step(6 * month);
    expect(sim.state.sold.export).toBeGreaterThan(0);
  });

  it('pociąg jeździ tylko między miastami i dowozi ładunek', () => {
    sim.state.money = 1e7;
    for (const p of map.places) sim.buySite(p.id);
    for (const r of sim.routes('loco_steam')) expect(sim.city(r.from).id).not.toBe(sim.city(r.to).id);
    const coal = map.places.find((p) => p.type === 'coal' && map.cities[p.city]!.kind === 'mining')!.id;
    send('loco_steam', coal, 'steel1');
    sim.step(5 * month);
    expect(sim.state.sites.steel1!.stock.coal).toBeGreaterThan(5);
  });

  it('zapis i odczyt daje ten sam dalszy przebieg', () => {
    sim.buySite('farm1');
    const mill = nearest('mill', 'farm1');
    sim.buySite(mill);
    send('truck_small', 'farm1', mill);
    sim.step(50);
    const copy = new Sim(generate(sim.state.world), JSON.parse(JSON.stringify(sim.state)) as State);
    sim.step(100);
    copy.step(100);
    expect(copy.state).toEqual(sim.state);
  });
});
