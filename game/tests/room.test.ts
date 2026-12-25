import { describe, expect, it } from 'vitest';
import { defOf } from '../src/sim/config';
import { BACK, catalogue, extend, findPlace, fits, FITS, footprint, hasHalls, isShelf, isStore, isYard, layout, MACHINES, rebuild, refit, renew, SHOPS, standard, statsOf, tradeOf, typeOf, type Fit, type Room } from '../src/sim/room';
import { isService, type SiteType, type Works } from '../src/world/catalog';

const types = FITS;
const sells = (f: Fit) => defOf(typeOf(f), 0, tradeOf(f)).sells ?? [];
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
    for (const level of hasHalls(type as SiteType) ? [1, 2, 3, 4, 5, 6] : [1, 2, 3]) {
      const r = layout(type, level);
      const s = statsOf(r);
      expect(s.blocked.some(Boolean)).toBe(false);
      r.items.forEach((i, k) => expect(fits(r, i, k)).toBe(true));
      if (type === 'farm') expect(r.items.filter((i) => i.kind === 'slab').length).toBe(level);
      else if (type in MACHINES) expect(s.machines).toBe(statsOf(layout(type, 1)).machines * (isYard(type as SiteType) ? 1 : level) + (isYard(type as SiteType) ? level - 1 : 0) - (isService(type as SiteType) ? level - 1 : 0));
      if (sells(type).length) {
        for (const p of sells(type)) expect(s.shelves[p as 'bread']).toBeGreaterThan(0);
        expect(s.checkouts * 6).toBeGreaterThanOrEqual(s.stands);
      }
    }
  });

  it.each(types)('%s: jest wolne miejsce na dostawienie czegoś od siebie', (type) => {
    const main = catalogue(type, sells(type))[0]!;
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
    for (const type of ['farm', ...FITS.filter((f) => !(f in MACHINES))] as Fit[]) for (const level of [1, 2, 3]) expect(standard(type, level).crew).toBe(level + 1);
    expect(standard('carplant', 1).crew).toBe(6);
    expect(Object.keys(MACHINES).every((t) => standard(t as Works, 1).crew > 0)).toBe(true);
  });

  it.each(types.filter((f) => layout(f, 1).gap !== undefined))('%s: zaplecze mieści regały, a sala towar i kasy', (type) => {
    for (const level of [1, 2, 3]) {
      const r = layout(type, level);
      expect(r.items.filter((i) => i.kind === 'rack').length).toBeGreaterThanOrEqual(level + 1);
      for (const i of r.items) expect(isStore(i.kind) ? i.y < BACK - 1 : i.y >= BACK).toBe(true);
      expect(findPlace(r, 'rack')?.y ?? 0).toBeLessThan(BACK - 1);
    }
    expect(fits(layout(type, 1), { kind: 'plant', x: layout(type, 1).gap!, y: BACK, turn: 0 })).toBe(false);
  });

  it('sklep urządzony przez gracza dostaje nowy układ, a wygląd i dokupione rzeczy zostają', () => {
    const old: Room = { w: 8, d: 10, gap: 6, floor: 'firm', wall: 'wood', items: [
      { kind: 'bread', x: 0, y: 4, turn: 0 }, { kind: 'vending', x: 7, y: 9, turn: 0 }, { kind: 'rack', x: 0, y: 0, turn: 0 }, { kind: 'checkout', x: 4, y: 7, turn: 0 },
    ] };
    const { room, refund } = refit('kiosk', 1, old);
    expect([room.floor, room.wall, refund]).toEqual(['firm', 'wood', 0]);
    expect(room.items.length).toBe(layout('kiosk', 1).items.length + 1);
    expect(room.items.at(-1)!.kind).toBe('vending');
    expect(statsOf(room).blocked.some(Boolean)).toBe(false);
  });

  it('dawna farma dostaje płytę zamiast ciągników', () => {
    const yard = { w: 11, d: 7, floor: 'cobble', wall: 'wood', items: [0, 1, 2].map((k) => ({ kind: 'tractor', x: k * 3, y: 0, turn: 0 })) } as unknown as Room;
    const farm = renew(1, yard);
    expect(farm.refund).toBe(14_000);
    expect(farm.room.items.map((i) => i.kind)).toEqual(['slab']);
  });

  it.each(SHOPS)('%s: kasy stoją przy wyjściu, a ściana i regały są pełne', (type) => {
    const r = layout(type, 1);
    const back = r.items.filter((i) => isShelf(i.kind) && i.y === BACK).reduce((a, i) => a + footprint(i)[0], 0);
    expect(back).toBeGreaterThanOrEqual(r.gap! - 1);
    const last = Math.max(...r.items.filter((i) => isShelf(i.kind)).map((i) => i.y));
    for (const i of r.items) if (i.kind === 'checkout') expect(i.y).toBeGreaterThan(last);
  });
});
