// Gra w dużym świecie: kolej z przesiadkami i konkurenci.
import { describe, expect, it } from 'vitest';
import { DAY_SECONDS } from '../src/sim/config';
import { ME, newState, Sim, upgradeSave, type State } from '../src/sim/sim';
import { isHq } from '../src/world/catalog';
import { generate } from '../src/world/gen';

const map = generate(12);
const start = () => {
  const sim = new Sim(map, newState(map));
  sim.me.money = 1e8;
  sim.buyHq(map.places.find((p) => p.type === 'hq' && sim.site(p.id).owner < 0)!.id);
  return sim;
};

describe('duży świat', () => {
  it('wagon jedzie z przesiadką tam, dokąd nie ma bezpośredniego pociągu', () => {
    const sim = start();
    const { net } = sim;
    const port = sim.place('port').city;
    const far = map.cities.filter((c) => c.id !== port && net.hop(c.id, port) !== port);
    expect(far.length).toBeGreaterThan(5);
    // z każdego miasta dojeżdża się wszędzie najwyżej trzema pociągami
    for (const a of map.cities) for (const b of map.cities) if (a !== b) {
      let at = a.id;
      let rides = 0;
      while (at !== b.id && rides < 9) [at, rides] = [net.hop(at, b.id), rides + 1];
      expect(rides, `${a.name} ${b.name}`).toBeLessThanOrEqual(3);
    }
    const from = map.places.find((p) => p.type === 'coal' && far.some((c) => c.id === p.city))!;
    expect(sim.buySite(from.id)).toBe(true);
    const v = sim.buyVehicle('wagon', { from: from.id, to: 'port', product: 'coal' })!;
    expect(v).not.toBeNull();
    let changed = false;
    for (let i = 0; i < 2000 && !(changed && v.phase === 'toPickup' && v.halt < 0); i++) {
      sim.step(DAY_SECONDS / 6);
      if (v.halt >= 0) changed = true;
    }
    expect(changed).toBe(true);
    // zapis w trasie wczytuje się i gra toczy się dalej
    const copy = new Sim(map, upgradeSave(JSON.parse(JSON.stringify(sim.state)) as State));
    copy.step(DAY_SECONDS * 5);
    expect(copy.state.vehicles.find((q) => q.id === v.id)).toBeDefined();
  }, 60_000);

  it('konkurenci kupują zakłady i sklepy, a ich towar dociera na półki', () => {
    const sim = start();
    sim.step(DAY_SECONDS * 120);
    for (const c of sim.state.companies) if (c.id !== ME) {
      expect(sim.sitesOf(c.id).filter((p) => !isHq(p.type)).length, c.name).toBeGreaterThanOrEqual(2);
      expect(Object.values(c.sold).reduce((a, b) => a + b, 0), c.name).toBeGreaterThan(0);
    }
  }, 60_000);
});
