import { describe, expect, it } from 'vitest';
import { defOf } from '../src/sim/config';
import { catalogue, extend, findPlace, fits, footprint, hasRoom, layout, MACHINES, rebuild, standard, statsOf, type Room } from '../src/sim/room';
import { isService, NEWCOMERS, RETAILERS, type Retailer, type SiteType, type Works } from '../src/world/catalog';

const types = [...new Set([...Object.keys(MACHINES), ...RETAILERS, ...NEWCOMERS])].filter((t): t is Works | Retailer => hasRoom(t as SiteType));
export const draw = (r: Room) => {
  const rows = Array.from({ length: r.d }, () => Array.from({ length: r.w }, () => '.'));
  for (const i of r.items) {
    const [w, d] = footprint(i);
    for (let y = i.y; y < i.y + d; y++) for (let x = i.x; x < i.x + w; x++) rows[y]![x] = ({ poster: '!', trolleys: 'w', bikes: 'r', soap: 'h', tools: 'n', toys: 'z', spuds: 's', checkout: '$', rack: '=', plant: '*' } as Record<string, string>)[i.kind] ?? i.kind[0]!;
  }
  return rows.map((q) => q.join('')).join('\n');
};

describe('wnętrza', () => {
  it.each(types)('%s: całe wyposażenie jest na miejscu i da się do niego dojść na każdym poziomie', (type) => {
    for (const level of [1, 2, 3]) {
      const r = layout(type, level);
      const s = statsOf(r);
      expect(s.blocked.some(Boolean)).toBe(false);
      r.items.forEach((i, k) => expect(fits(r, i, k)).toBe(true));
      if (type in MACHINES) expect(s.machines).toBe(statsOf(layout(type, 1)).machines * (type === 'farm' || type === 'dairy' ? 1 : level) + (type === 'farm' || type === 'dairy' ? level - 1 : 0) - (isService(type) ? level - 1 : 0));
      const { sells = [] } = defOf(type);
      if (sells.length) {
        for (const p of sells) expect(s.shelves[p as 'bread']).toBeGreaterThan(0);
        expect(s.checkouts * 6).toBeGreaterThanOrEqual(s.stands);
      }
    }
  });

  it.each(types)('%s: jest wolne miejsce na dostawienie czegoś od siebie', (type) => {
    const main = catalogue(type, defOf(type).sells)[0]!;
    expect(findPlace(layout(type, 1), main)).not.toBeNull();
  });

  it('rozbudowa zostawia ustawienie gracza i dodaje sprzęt w nowej części', () => {
    const r = { ...layout('kiosk', 1), items: layout('kiosk', 1).items.slice(1) };
    const big = extend('kiosk', r);
    expect(big.w).toBeGreaterThan(r.w);
    expect(big.items.slice(0, r.items.length)).toEqual(r.items);
    expect(big.items.slice(r.items.length).every((i) => i.x >= r.w)).toBe(true);
  });

  it('dawna hala dostaje nowy układ, a dokupione maszyny i wystrój zostają', () => {
    const old: Room = { w: 13, d: 7, floor: 'firm', wall: 'firm', items: [
      ...[0, 5].map((x) => ({ kind: 'line', x, y: 3, turn: 0 }) as const), { kind: 'line', x: 0, y: 5, turn: 0 }, { kind: 'rack', x: 0, y: 0, turn: 0 }, { kind: 'rack', x: 2, y: 0, turn: 0 }, { kind: 'vending', x: 12, y: 0, turn: 0 },
    ] };
    const { room, refund } = rebuild('electro', 1, old);
    expect([room.floor, room.wall, refund]).toEqual(['firm', 'firm', 0]);
    expect(room.d).toBe(layout('electro', 1).d);
    const s = statsOf(room, 'electro');
    expect(s.machines).toBe(standard('electro', 1).machines + 1);
    expect(s.blocked.some(Boolean)).toBe(false);
    expect(room.items.some((i) => i.kind === 'vending')).toBe(true);
  });

  it('zastawiony regał przestaje działać', () => {
    const r: Room = { w: 7, d: 6, floor: 'tiles', wall: 'plaster', items: [{ kind: 'bread', x: 5, y: 0, turn: 0 }, { kind: 'milk', x: 5, y: 1, turn: 0 }] };
    expect(statsOf(r).blocked).toEqual([true, false]);
  });

  it('załoga odpowiada wielkości punktu', () => {
    expect(standard('kiosk', 1).crew).toBe(2);
    expect(standard('mall', 1).crew).toBeGreaterThan(standard('supermarket', 1).crew);
    expect(standard('carplant', 1).crew).toBe(6);
    expect(Object.keys(MACHINES).every((t) => standard(t as Works, 1).crew > 0)).toBe(true);
  });
});
