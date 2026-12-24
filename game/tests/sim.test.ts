import { describe, expect, it } from 'vitest';
import layoutJson from '../public/assets/layout.json';
import { DAY_SECONDS, SITES, SITE_IDS, START_MONEY, VEHICLES } from '../src/sim/config';
import { newState, Sim } from '../src/sim/sim';
import { World, type Layout } from '../src/sim/world';

const world = new World(layoutJson as unknown as Layout);
const make = (money = 5_000_000) => {
  const sim = new Sim(world, newState());
  sim.state.money = money;
  return sim;
};
const run = (sim: Sim, days: number) => {
  for (let k = 0; k < days; k++) sim.step(DAY_SECONDS);
};

describe('świat', () => {
  it('łączy drogą każdy zakład z każdym', () => {
    for (const a of SITE_IDS) for (const b of SITE_IDS) if (a !== b) expect(world.truckPath(a, b).length).toBeGreaterThan(8);
  });

  it('prowadzi auta prawym pasem', () => {
    const p = world.lanePath([[0, 0], [1, 0], [2, 0]]);
    expect(p.at(p.length).y).toBeCloseTo(-1.5);
  });

  it('nie robi skoków na trasach ani na pętli torów', () => {
    for (const path of [world.truckPath('farm', 'shop'), world.truckPath('steel', 'export')]) {
      for (let s = 0; s < path.length; s += 0.5) {
        const a = path.at(s);
        const b = path.at(s + 0.5);
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(0.51);
      }
    }
    for (let s = 0; s < world.railLength; s += 1) {
      const a = world.railAt(s);
      const b = world.railAt(s + 1);
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(1.01);
    }
  });

  it('ma przystanki kolejowe tam, gdzie zakłady', () => {
    const coal = world.railAt(world.layout.sites.coal.rail!);
    expect(coal.x).toBeCloseTo(-150, 0);
    expect(coal.y).toBeCloseTo(34, 0);
  });
});

describe('gospodarka', () => {
  it('startowa gotówka wystarcza na łańcuch chleba z dwoma furgonami', () => {
    const need = SITES.farm.price + SITES.mill.price + SITES.shop.price + 2 * VEHICLES.truck_small.price;
    expect(need).toBeLessThanOrEqual(START_MONEY);
  });

  it('nie pozwala kupić bez pieniędzy ani dwa razy', () => {
    const sim = make(1000);
    expect(sim.buySite('farm')).toBe(false);
    sim.state.money = 1e6;
    expect(sim.buySite('farm')).toBe(true);
    expect(sim.buySite('farm')).toBe(false);
  });

  it('łańcuch farma - młyn - sklep zarabia i rozwija miasto', () => {
    const sim = make(START_MONEY);
    for (const id of ['farm', 'mill', 'shop'] as const) expect(sim.buySite(id)).toBe(true);
    expect(sim.buyVehicle('truck_small', 'farm', 'mill')).not.toBeNull();
    expect(sim.buyVehicle('truck_small', 'mill', 'shop')).not.toBeNull();
    run(sim, 360);
    expect(sim.state.soldTotal.bread).toBeGreaterThan(50);
    expect(sim.state.population).toBeGreaterThan(4000);
    const m = sim.state.lastMonth;
    expect(m.shop + m.upkeep + m.vehicles).toBeGreaterThan(0);
    expect(sim.state.bankrupt).toBe(false);
  });

  it('pociągi zasilają hutę, a stal idzie na eksport', () => {
    const sim = make();
    for (const id of ['coal', 'iron', 'steel'] as const) sim.buySite(id);
    expect(sim.buyVehicle('train_steam', 'coal', 'steel')).not.toBeNull();
    expect(sim.buyVehicle('train_steam', 'iron', 'steel')).not.toBeNull();
    expect(sim.buyVehicle('train_steam', 'steel', 'export')).not.toBeNull();
    run(sim, 360);
    expect(sim.state.lastMonth.export).toBeGreaterThan(0);
  });

  it('towar nie bierze się znikąd: bilans zboża się zgadza', () => {
    const sim = make();
    sim.buySite('farm');
    sim.buyVehicle('truck_small', 'farm', 'export');
    run(sim, 200);
    const v = sim.state.vehicles[0]!;
    const inSystem = (sim.state.sites.farm.stock.grain ?? 0) + v.cargo;
    expect(inSystem).toBeGreaterThanOrEqual(0);
    expect(inSystem).toBeLessThanOrEqual(sim.capacity('farm') + VEHICLES.truck_small.capacity);
    expect(sim.rate('farm') * 200 - inSystem).toBeGreaterThan(0);
  });

  it('niższa cena przyciąga więcej klientów', () => {
    const sold = (price: number) => {
      const sim = make();
      sim.buySite('shop');
      sim.state.sites.shop.stock.bread = 60;
      sim.setPrice('bread', price);
      run(sim, 10);
      return sim.state.soldTotal.bread;
    };
    expect(sold(1000)).toBeGreaterThan(sold(1300));
    expect(sold(1300)).toBeGreaterThan(sold(1700));
  });

  it('trzy miesiące na minusie kończą grę', () => {
    const sim = make();
    sim.buySite('steel');
    sim.state.money = -10_000;
    run(sim, 95);
    expect(sim.state.bankrupt).toBe(true);
  });

  it('wiele aut na jednej trasie nie tworzy trwałego zatoru', () => {
    const sim = make();
    for (const id of ['farm', 'mill', 'coal', 'steel'] as const) sim.buySite(id);
    for (let k = 0; k < 6; k++) sim.buyVehicle('truck_small', 'farm', 'export');
    for (let k = 0; k < 4; k++) sim.buyVehicle('truck_big', 'coal', 'export');
    run(sim, 400);
    expect(sim.state.vehicles.every((v) => v.earned > 0)).toBe(true);
  });

  it('stan daje się zapisać i wczytać', () => {
    const sim = make();
    sim.buySite('farm');
    sim.buyVehicle('truck_small', 'farm', 'export');
    run(sim, 40);
    const copy = new Sim(world, JSON.parse(JSON.stringify(sim.state)));
    run(sim, 20);
    run(copy, 20);
    expect(copy.state).toEqual(sim.state);
  });
});
