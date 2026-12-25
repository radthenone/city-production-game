// Całe łańcuchy dostaw: czy każdy towar da się dowieźć na każdą półkę, która ma go przyjmować, i co się dzieje przy zmianach.
import { beforeEach, describe, expect, it } from 'vitest';
import { DAY_SECONDS, LINES, MAKERS, SITES, type Product, type Retail } from '../src/sim/config';
import { DEFAULT_FOUNDING, ME, newState, Sim, type Vehicle } from '../src/sim/sim';
import { troubles } from '../src/sim/trouble';
import type { SiteType, Works } from '../src/world/catalog';
import { generate } from '../src/world/gen';

const map = generate(12, 2); // mniejsza mapa wystarcza do zasad i liczy się szybciej
const day = DAY_SECONDS;
let sim: Sim;
const goodsIn = (v: Vehicle[]) => v.reduce((a, q) => a + q.cargo, 0);
/** Najbliższy wolny punkt danego rodzaju, od razu kupiony. */
const get = (type: SiteType, near?: string, line = 0): string => {
  const p = map.places.filter((q) => q.type === type && !q.grow && sim.site(q.id).owner < 0).sort((a, b) => (near ? sim.far(near, a.id) - sim.far(near, b.id) : 0))[0]!;
  expect(sim.buySite(p.id, ME, line)).toBe(true);
  return p.id;
};
const send = (from: string, to: string, product: Product | null = null) => {
  const v = sim.buyVehicle('truck_big', { from, to, product });
  expect(v, `${from} do ${to}: ${product ?? 'cokolwiek'}`).not.toBeNull();
  return v!;
};

beforeEach(() => {
  sim = new Sim(map, newState(map, { ...DEFAULT_FOUNDING, rivals: 0, rich: true }));
  sim.buyHq(map.places.find((p) => p.type === 'hq' && p.city === 1)!.id);
  sim.site(sim.me.hq!).level = 5;
});

describe('każdy towar na każdą półkę', () => {
  const shops = (Object.keys(SITES) as SiteType[]).filter((t) => SITES[t].pull && map.places.some((p) => p.type === t && !p.grow));
  for (const type of shops) it(`${SITES[type].name} sprzedaje wszystko, co przyjmuje`, () => {
    const shop = get(type);
    const { accepts } = sim.def(shop);
    const works = new Map<SiteType, { id: string; used: number }[]>();
    for (const p of accepts) {
      const { type: maker, line } = MAKERS[p];
      const mine = works.get(maker) ?? [];
      works.set(maker, mine);
      // na mapie bywa mniej fabryk niż towarów: wtedy kolejny towar dostaje następną linię w tej samej
      const free = map.places.some((q) => q.type === maker && !q.grow && sim.site(q.id).owner < 0);
      const from = free ? get(maker, shop, line) : mine.sort((a, b) => a.used - b.used)[0]!.id;
      sim.site(from).level = 3; // zasięg na cały kraj, tu sprawdzamy tylko, czy towar przechodzi
      const had = mine.find((q) => q.id === from);
      if (had) sim.site(from).lines[had.used++] = line;
      else {
        mine.push({ id: from, used: 1 });
        if (maker !== 'packer') sim.site(from).lines = [line, line, line];
      }
      // surowce z importu albo z magazynu, bez budowania kopalni
      for (const q of sim.def(from).accepts) sim.site(from).stock[q] = 80;
      send(from, shop, p);
    }
    sim.step(90 * day);
    const { sells, makes } = sim.def(shop);
    // hala z jedną linią ma na sprzedaż tylko to, co ta linia robi
    const sold = sells!.filter((p) => (!makes || makes.includes(p)) && !((sim.site(shop).sales[p] ?? 0) > 0));
    expect(sold).toEqual([]);
  });

  it('od owcy do sklepu z ubraniami, a wymiana stada zajmuje czas', () => {
    const ranch = map.places.filter((p) => p.type === 'ranch').map((p) => p.id);
    // wolne farmy mają różne stada, więc na mapie widać świnie, bydło i owce
    expect(new Set(ranch.map((id) => sim.site(id).lines[0])).size).toBeGreaterThan(1);
    const shop = get('fashion');
    const garment = get('garment', shop);
    const mill = get('textile', garment);
    const sheep = get('ranch', mill, 2);
    for (const id of [garment, mill, sheep]) sim.site(id).level = 3;
    send(sheep, mill, 'wool');
    send(mill, garment, 'cloth');
    send(garment, shop, 'clothes');
    sim.step(120 * day);
    expect(sim.site(shop).sales.clothes ?? 0).toBeGreaterThan(0);
    expect(sim.setLine(sheep, 0, 0)).toBe(true);
    sim.step(day);
    expect(sim.site(sheep).stock.pigs ?? 0).toBe(0); // młode stado jeszcze dorasta
    sim.step(60 * day);
    expect(sim.site(sheep).stock.pigs ?? 0).toBeGreaterThan(0);
  });

  it('każdy zakład przyjmuje surowce od każdego, kto je robi', () => {
    const makers = (p: Product) => (Object.keys(SITES) as Works[]).flatMap((t) => (LINES[t]?.list ?? (SITES[t].recipe ? [{ recipe: SITES[t].recipe! }] : [])).map((l, line) => [t, line, l.recipe.out] as const)).filter(([, , out]) => out === p);
    for (const t of Object.keys(SITES) as Works[]) {
      const lines = LINES[t]?.list ?? [{ recipe: SITES[t].recipe }];
      lines.forEach((l, line) => {
        if (!l.recipe) return;
        for (const p of Object.keys(l.recipe.in) as Product[]) for (const [from, fromLine] of makers(p)) {
          const a = get(from, undefined, fromLine);
          sim.site(a).level = 3;
          const b = get(t, a, line);
          send(a, b, p);
          sim.sellSite(a);
          sim.sellSite(b);
        }
      });
    }
  });
});

describe('centrum logistyczne', () => {
  it('zbiera różne plony z kilku farm i jednym autem zaopatruje sklep', () => {
    const hub = get('packer');
    const farms = [get('dairy', hub), get('farm', hub, 2), get('farm', hub, 3), get('mill', hub)];
    sim.site(farms[3]!).stock.grain = 80;
    for (const f of farms) send(f, hub);
    const shop = get('supermarket', hub);
    const v = send(hub, shop);
    const seen = new Set<Product>();
    for (let i = 0; i < 200; i++) {
      sim.step(day);
      if (v.cargo > 0) seen.add(v.product);
    }
    expect([...seen].sort()).toEqual(['bread', 'greens', 'milk', 'spuds']);
    for (const p of ['bread', 'milk', 'spuds', 'greens'] as Retail[]) expect(sim.me.sold[p], p).toBeGreaterThan(5);
  });

  it('do portu oddaje tylko nadwyżkę, gdy zaopatruje też sklep', () => {
    const hub = get('packer');
    const shop = get('kiosk', hub);
    send(hub, shop);
    const v = send(hub, 'port');
    sim.site(hub).stock.milk = 40;
    sim.step(20 * day);
    expect(sim.me.sold.export).toBe(0);
    expect(v.cargo).toBe(0);
    sim.site(hub).stock.milk = 150;
    sim.step(20 * day);
    expect(sim.me.sold.export).toBeGreaterThan(0);
  });

  it('towar nie krąży między dwoma centrami', () => {
    const [a, b] = [get('packer'), get('packer')];
    expect(sim.buyVehicle('truck_big', { from: a, to: b, product: 'milk' })).toBeNull();
  });
});

describe('zmiana przydziału i linii', () => {
  it('zmiana uprawy zostawia plony w magazynie, a auto jeździ dalej na swojej trasie', () => {
    const farm = get('farm', undefined, 2);
    const hub = get('packer', farm);
    const v = send(farm, hub, 'potato');
    sim.step(10 * day);
    sim.site(farm).stock.potato = 30;
    const invest = sim.me.month.export;
    expect(sim.setLine(farm, 0, 3)).toBe(true);
    expect(sim.site(farm).stock.potato).toBe(30);
    expect(sim.me.month.export).toBe(invest);
    expect([v.from, v.to]).toEqual([farm, hub]);
    sim.step(60 * day);
    // resztki dowiezione, a potem to samo auto wozi nową uprawę
    expect(sim.site(farm).stock.potato).toBeLessThan(0.1);
    expect(v.product).toBe('veg');
  });

  it('zakład bez odbiorcy nowego towaru zostawia auto na miejscu i zgłasza kłopot, zamiast wysyłać je do portu', () => {
    const plant = get('furniture');
    const shop = get('store', plant);
    sim.site(plant).level = 3;
    const v = send(plant, shop, 'furniture');
    const grain = get('farm');
    const mill = get('mill', grain);
    const w = send(grain, mill, 'grain');
    sim.step(day);
    expect(sim.setLine(grain, 0, 3)).toBe(true); // młyn nie przyjmie warzyw
    sim.site(grain).stock = {};
    expect([w.to, v.to]).toEqual([mill, shop]);
    expect(troubles(sim, grain).join()).toContain('nie ma stąd czego wozić');
  });

  it('resztki można wyprzedać, ale obecnego towaru już nie', () => {
    const farm = get('farm', undefined, 2);
    sim.step(5 * day);
    sim.setLine(farm, 0, 0);
    expect(sim.leftovers(farm)).toEqual(['potato']);
    const { money } = sim.me;
    expect(sim.clearStock(farm, 'potato')).toBe(true);
    expect(sim.me.money).toBeGreaterThan(money);
    expect(sim.clearStock(farm, 'grain')).toBe(false);
  });

  it('dostawcy przechodzą z jednego sklepu do drugiego bez zgubienia towaru', () => {
    const hub = get('packer');
    const [a, b] = [get('kiosk', hub), get('store', hub)];
    const mill = get('mill', hub);
    const fleet = [send(hub, a), send(hub, a, 'milk'), send(mill, a)];
    for (const s of [hub, mill]) sim.site(s).stock = { milk: 60, bread: 60 };
    sim.site(mill).stock = { bread: 60 };
    // chwyć je w różnych fazach
    for (let i = 0; i < 40; i++) {
      sim.step(0.7 * day);
      const before = goodsIn(fleet) + [hub, mill, a, b].reduce((q, id) => q + (sim.site(id).stock.milk ?? 0) + (sim.site(id).stock.bread ?? 0), 0);
      const [from, to] = i % 2 ? [b, a] : [a, b];
      expect(sim.takeSuppliers(from, to)).toEqual([3, 0]);
      const after = goodsIn(fleet) + [hub, mill, a, b].reduce((q, id) => q + (sim.site(id).stock.milk ?? 0) + (sim.site(id).stock.bread ?? 0), 0);
      expect(after).toBeCloseTo(before, 6);
    }
    sim.step(10 * day);
    for (const v of fleet) expect(v.to).toBe(a);
    expect(sim.me.sold.bread + sim.me.sold.milk).toBeGreaterThan(1);
  });

  it('auto w drodze nie przeskakuje przy zmianie przydziału', () => {
    const hub = get('packer');
    const [a, b] = [get('supermarket', hub), get('supermarket')];
    sim.site(hub).level = 3;
    const v = send(hub, a);
    const dairy = get('dairy', hub);
    sim.site(hub).stock.milk = 160;
    sim.site(dairy).stock.rawmilk = 80;
    let last = sim.pose(v);
    for (let i = 0; i < 1500; i++) {
      if (i % 130 === 60) sim.reroute(v.id, { from: hub, to: v.to === a ? b : a, product: null });
      if (i % 390 === 380) sim.reroute(v.id, { from: dairy, to: hub, product: null });
      sim.step(0.1);
      const p = sim.pose(v);
      expect(Math.hypot(p.x - last.x, p.y - last.y)).toBeLessThan(13); // na rampie zmienia pas ruchu, więc kilka metrów różnicy
      last = p;
    }
  });
});
