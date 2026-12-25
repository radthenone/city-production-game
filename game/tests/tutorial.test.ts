// Samouczek da się przejść od początku do końca, robiąc dokładnie to, co podpowiada.
import { expect, it } from 'vitest';
import { DAY_SECONDS } from '../src/sim/config';
import { DEFAULT_FOUNDING, ME, newState, Sim } from '../src/sim/sim';
import { lesson, LESSONS } from '../src/sim/tutorial';
import { findPlace } from '../src/sim/room';
import { generate } from '../src/world/gen';

it.each([12, 777])('samouczek w świecie %i prowadzi do końca', (seed) => {
  const map = generate(seed);
  const sim = new Sim(map, newState(map, { ...DEFAULT_FOUNDING, lesson: true }));
  sim.buyHq(map.places.find((p) => p.type === 'hq' && sim.site(p.id).owner < 0)!.id);
  const step = (n: number) => {
    const now = lesson(sim);
    expect(sim.state.lesson).toBe(n);
    return now?.where?.(sim) ?? '';
  };
  const truck = (from: string, to: string) => expect(sim.buyVehicle('truck_small', { from, to, product: null })).not.toBeNull();
  const farm = step(0);
  expect(sim.buySite(farm)).toBe(true);
  const hub = step(1);
  expect(sim.buySite(hub)).toBe(true);
  expect(step(2)).toBe(farm);
  truck(farm, hub);
  const shop = step(3);
  expect(sim.buySite(shop)).toBe(true);
  expect(step(4)).toBe(hub);
  truck(hub, shop);
  step(5);
  sim.step(60 * DAY_SECONDS);
  expect(step(6)).toBe(shop);
  expect(sim.putItem(shop, findPlace(sim.room(shop), 'plant')!)).toBe(true);
  const other = step(7);
  expect(sim.buySite(other)).toBe(true);
  truck(hub, other);
  step(8);
  sim.upgrade(shop);
  const field = step(9);
  expect(sim.buySite(field)).toBe(true);
  expect(sim.setLine(field, 0, 3)).toBe(true);
  expect(lesson(sim)).toBeNull();
  expect(sim.state.lesson).toBe(LESSONS.length);
  expect(sim.site(shop).owner).toBe(ME);
});
