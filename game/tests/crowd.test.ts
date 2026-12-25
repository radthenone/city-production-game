// Ruch ludzi we wnętrzach: nikt nie kręci się w miejscu ani nie utyka w tłumie, a załoga ma zajęcie także bez towaru.
import { describe, expect, it } from 'vitest';
import { SITES, type Retail } from '../src/sim/config';
import { DEFAULT_FOUNDING, ME, newState, Sim } from '../src/sim/sim';
import { Crowd } from '../src/view/crowd';
import type { SiteType } from '../src/world/catalog';
import { generate } from '../src/world/gen';

const map = generate(12, 2); // mniejsza mapa wystarcza do zasad i liczy się szybciej
const DT = 1 / 30;

function hall(type: SiteType, level: number, full: boolean): Crowd {
  const sim = new Sim(map, newState(map, { ...DEFAULT_FOUNDING, rivals: 0, rich: true }));
  sim.buyHq(map.places.find((p) => p.type === 'hq' && p.city === 1)!.id);
  const id = map.places.find((p) => p.type === type && !p.grow)!.id;
  expect(sim.buySite(id, ME, 0)).toBe(true);
  sim.site(id).level = level;
  for (const p of full ? sim.def(id).accepts : []) {
    sim.site(id).stock[p] = sim.capacity(id, p) * 0.6;
    sim.site(id).sales[p as Retail] = 30;
  }
  if (full) sim.site(id).running = 1;
  const crowd = new Crowd(sim, id);
  crowd.load(sim.room(id));
  for (let i = 0; i < 400; i++) crowd.update(0.1);
  return crowd;
}

/** Ile razy ktoś przez trzy sekundy szedł, a nie oddalił się z miejsca. */
function stuck(crowd: Crowd, seconds: number): number {
  let count = 0;
  for (let t = 0; t < seconds; t += 3) {
    const seen = new Map(crowd.people.map((p) => [p, { x: p.x, y: p.y, walked: 0, far: 0 }]));
    for (let i = 0; i < 90; i++) {
      crowd.update(DT);
      for (const [p, s] of seen) {
        if (p.act === 'walk') s.walked++;
        s.far = Math.max(s.far, Math.hypot(p.x - s.x, p.y - s.y));
      }
    }
    for (const s of seen.values()) if (s.walked > 80 && s.far < 0.35) count++;
  }
  return count;
}

describe('ludzie we wnętrzach', () => {
  for (const type of ['supermarket', 'store', 'carshop'] as SiteType[]) {
    it(`${SITES[type].name}: w tłumie nikt nie kręci się w miejscu`, () => {
      const crowd = hall(type, 3, true);
      expect(crowd.people.length).toBeGreaterThan(5);
      expect(stuck(crowd, 300)).toBe(0);
    });
  }

  for (const type of ['supermarket', 'mill', 'packer', 'furniture'] as SiteType[]) it(`${SITES[type].name}: bez towaru nikt nie stoi bezczynnie dłużej niż chwilę`, () => {
    const crowd = hall(type, 2, false);
    const idle = new Map<object, number>();
    let worst = 0;
    for (let i = 0; i < 120 / DT; i++) {
      crowd.update(DT);
      for (const p of crowd.people) {
        if (p.guest || p.leaving || (type === 'supermarket' && p.post >= 0)) continue;
        idle.set(p, p.act === 'stand' ? (idle.get(p) ?? 0) + DT : 0);
        worst = Math.max(worst, idle.get(p)!);
      }
    }
    expect(crowd.people.length).toBeGreaterThan(1);
    expect(worst).toBeLessThan(7);
  });
});
