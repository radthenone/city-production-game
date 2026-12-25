import { describe, expect, it } from 'vitest';
import { generate } from '../src/world/gen';
import { TILE } from '../src/world/route';
import { cellOf, depth } from '../src/world/shore';
import { quays, sailors, strollers } from '../src/view/shore';

const map = generate(12);
const wet = (x: number, y: number) => map.land[Math.floor(y) * map.n + Math.floor(x)]! < 0;

describe('miasta nad wodą', () => {
  it('część miast leży nad jeziorem, a dawne układy zostają bez zmian', () => {
    const kinds = map.shores.map((s) => map.cities[s.city]!.kind);
    expect(kinds.length).toBeGreaterThan(20);
    expect(kinds.filter((k) => k === 'resort').length).toBeGreaterThan(4);
    expect(generate(12, 5).shores).toEqual([]);
  });

  it('główna ulica dochodzi do bulwaru, a molo kończy się nad wodą', () => {
    for (const s of map.shores) {
      const [x, y] = cellOf(s, s.street, 0);
      expect(map.street[y * map.n + x]).toBe(s.city + 1);
      const pier = quays(map, s).filter((q) => q.sprite.startsWith('pier_'));
      expect(pier.length).toBeGreaterThan(5);
      expect(wet(pier[pier.length - 1]!.x, pier[pier.length - 1]!.y)).toBe(true);
      expect(depth(map.seed, s, ...cellOf(s, s.street, 0))).toBeGreaterThan(3);
    }
  });

  it('plaży i jeziora przy mieście nie przecina żadna droga, tor ani zakład', () => {
    let cut = 0;
    for (let q = 0; q < map.used.length; q++) if (map.used[q] === 11 && map.road[q]! + map.rail[q]!) cut++;
    expect(cut).toBe(0);
    const over = map.shores.flatMap((s) => quays(map, s).filter((q) => !q.sprite.startsWith('prom')).flatMap((q) => map.places.filter((p) => q.x + 1 > p.x && q.y + 1 > p.y && q.x < p.x + p.w && q.y < p.y + p.d).map((p) => `${q.sprite} na ${p.id}`)));
    expect(over).toEqual([]);
  });

  it('łódki nigdy nie wpływają na brzeg', () => {
    const boats = sailors(map);
    expect(boats.length).toBeGreaterThan(60);
    for (const b of boats) for (const [x, y] of b.path.pts) expect(wet(x / TILE, y / TILE), `${b.sheet} ${x / TILE},${y / TILE}`).toBe(true);
  });

  it('spacerowicze trzymają się promenady i mola', () => {
    const people = strollers(map);
    expect(people.length).toBeGreaterThan(100);
    for (const w of people) if (!w.z) for (const [x, y] of w.path.pts) expect(wet(x / TILE, y / TILE)).toBe(false);
  });
});
