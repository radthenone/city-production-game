// Place przed zakładami: wjazd jest naprzeciw drogi, a rysunek ciężarówki jedzie bez przeskoków.
import { describe, expect, it } from 'vitest';
import { Sim, newState } from '../src/sim/sim';
import { FOOT } from '../src/world/catalog';
import { generate } from '../src/world/gen';
import { TILE } from '../src/world/route';
import type { Atlas } from '../src/view/assets';
import { Freight } from '../src/view/freight';
import { LANES, hasLot, sides } from '../src/view/lanes';
import { px, py, type Scene } from '../src/view/scene';

const map = generate(12, 2); // mniejsza mapa wystarcza do zasad i liczy się szybciej

describe('place przed budynkami', () => {
  it('każdy zakład ma bramę od strony drogi', () => {
    for (const p of map.places) if (LANES[p.type as keyof typeof LANES] && !['supermarket', 'carshop', 'mall'].includes(p.type)) expect(hasLot(p), p.id).toBe(true);
  });

  it('na każdym placu jest gdzie stanąć', () => {
    for (const type of Object.keys(LANES) as (keyof typeof LANES)[]) for (const turn of [0, 1]) {
      const w = FOOT[type][0];
      const gate = (turn ? w - (w >> 1) - 0.5 : (w >> 1) + 0.5) * TILE;
      for (const side of sides(w * TILE, gate)) {
        const stand = gate + side * (w === 2 ? 10.5 : 12);
        expect(stand).toBeGreaterThan(3);
        expect(stand).toBeLessThan(w * TILE - 3);
      }
    }
  });

  it('ciężarówki wjeżdżają na plac i wyjeżdżają bez przeskoków', () => {
    const sim = new Sim(map, newState(map));
    sim.me.money = 1e8;
    sim.buyHq(map.places.find((q) => q.type === 'hq' && sim.site(q.id).owner < 0)!.id);
    for (let i = 0; i < 3000; i++) sim.step(0.1);
    const freight = new Freight(map, { sheets: {} } as unknown as Atlas, {} as Scene);
    const busy = new Map<string, number>();
    for (const v of sim.state.vehicles) if (v.kind !== 'wagon') for (const id of [v.from, v.to]) busy.set(id, (busy.get(id) ?? 0) + 1);
    const ids = [...busy].sort((a, b) => b[1] - a[1]).map(([id]) => id).filter((id) => map.places.some((p) => p.id === id && hasLot(p)));
    let visits = 0;
    for (const id of ids.slice(0, 4)) {
      const p = map.places.find((q) => q.id === id)!;
      const [X, Y] = [px(p.x + p.w / 2, p.y + p.d / 2), py(p.x + p.w / 2, p.y + p.d / 2)];
      const view = { x0: X - 700, y0: Y - 400, x1: X + 700, y1: Y + 400, zoom: 1 };
      const last = new Map<number, { x: number; y: number }>();
      let inside = 0;
      let jump = 0;
      freight.update(0, 1, sim, view);
      for (let i = 0; i < 2400; i++) {
        sim.step(0.05);
        freight.update(0.05, 1, sim, view);
        for (const v of sim.state.vehicles) {
          if (v.kind === 'wagon') continue;
          const q = freight.pose(v) ?? sim.pose(v);
          const l = last.get(v.id);
          const near = Math.abs(q.x / TILE - p.x - p.w / 2) < 5 && Math.abs(q.y / TILE - p.y - p.d / 2) < 5;
          if (l && near) jump = Math.max(jump, Math.hypot(q.x - l.x, q.y - l.y));
          if (near && q.x > p.x * TILE && q.x < (p.x + p.w) * TILE && q.y > p.y * TILE && q.y < (p.y + p.d) * TILE) inside++;
          last.set(v.id, { x: q.x, y: q.y });
        }
      }
      visits += inside;
      expect(jump, id).toBeLessThan(5);
    }
    expect(visits).toBeGreaterThan(500);
  }, 60_000);
});
