// Autostrady: przebieg, mosty, wjazdy i trasy ciężarówek.
import { describe, expect, it } from 'vitest';
import { Network } from '../src/sim/network';
import { WAY_SPEED } from '../src/sim/config';
import { deckMesh, covers, VERTEX } from '../src/view/deck';
import { generate } from '../src/world/gen';
import { heightAt, lateral, type Line } from '../src/world/highway';
import { follow, TILE } from '../src/world/route';

const map = generate(12);
const high = map.high!;
const net = new Network(map);
/** Pole pod osią autostrady. */
const under = (l: Line, t: number) => {
  const v = Math.floor(lateral(l, t)[0]);
  return l.axis ? Math.floor(t) * map.n + v : v * map.n + Math.floor(t);
};

describe('autostrady', () => {
  it('są tylko w nowym układzie: dwie wzdłuż morza, trzy w jego stronę i węzeł na każdym skrzyżowaniu', () => {
    expect(generate(12, 4).high).toBeNull();
    expect(high.lines.map((l) => l.axis === high.lines[0]!.axis)).toEqual([true, true, false, false, false]);
    expect(high.lines.flatMap((l) => l.pins).filter((p) => p.kind === 'cross')).toHaveLength(12);
    expect(high.hops.size).toBeGreaterThan(40);
  });

  it('nad każdą drogą, torem i wodą jest most, a nic innego nie stoi na jezdni', () => {
    for (const l of high.lines) for (let t = l.from + 2; t < l.to - 14; t++) {
      const q = under(l, t);
      if (map.road[q] || map.rail[q]) expect(heightAt(l, t + 0.5), `${l.axis} ${t}`).toBeGreaterThan(4);
      else if (map.land[q]! < 0) expect(heightAt(l, t + 0.5), `${l.axis} ${t}`).toBeGreaterThan(1.5);
    }
    const lots = new Set(map.places.flatMap((p) => Array.from({ length: p.w * p.d }, (_, k) => (p.y + Math.floor(k / p.w)) * map.n + p.x + (k % p.w))));
    for (const l of high.lines) for (let t = l.from + 1; t < l.to; t++) expect(lots.has(under(l, t))).toBe(false);
  });

  it('daleka trasa skraca się autostradą i biegnie bez przerw i uskoków', () => {
    const far = map.places.filter((p) => p.type === 'packer');
    let fast = 0;
    for (let i = 0; i < 24; i++) {
      const [a, b] = [far[(i * 17) % far.length]!, far[(i * 41 + 9) % far.length]!];
      if (a === b) continue;
      const path = net.truck(a.id, b.id);
      let quick = 0;
      let last = path.at(0);
      for (let s = 1; s <= path.length; s++) {
        const p = path.at(s);
        expect(Math.hypot(p.x - last.x, p.y - last.y)).toBeLessThan(1.01);
        expect(Math.cos(p.heading - last.heading), `${a.id}>${b.id} ${s}`).toBeGreaterThan(0.7);
        expect(Math.abs((p.z ?? 0) - (last.z ?? 0))).toBeLessThan(0.15);
        if (path.quick(s)) quick++;
        last = p;
      }
      const plain = follow(map.road, map.n, a.gate, b.gate, undefined, map.paved)!.length * TILE;
      expect(path.length - quick + quick / WAY_SPEED).toBeLessThan(plain * 1.03);
      if (quick) fast++;
    }
    expect(fast).toBeGreaterThan(8);
  });

  it('przy autostradach stoją billboardy, każdy na wolnym polu', () => {
    const boards = map.spots.filter((q) => q.kind === 'way');
    expect(boards.length).toBeGreaterThan(30);
    expect(new Set(boards.map((q) => q.id)).size).toBe(boards.length);
    for (const { x, y } of boards) expect(map.road[y * map.n + x]! + map.rail[y * map.n + x]!).toBe(0);
  });

  it('siatka do rysowania jest pełna, a mosty wiedzą, co zasłaniają', () => {
    const { data, base, top } = deckMesh(high);
    expect(data.every(Number.isFinite)).toBe(true);
    expect([...base, ...top].reduce((a, c) => a + c.count, 0) * VERTEX).toBe(data.length);
    expect(top.length).toBeGreaterThan(10);
    const roofs = covers(high, map.n);
    for (const l of high.lines) for (let t = l.from + 2; t < l.to - 14; t++) if (map.road[under(l, t)]) expect(roofs.has(under(l, t))).toBe(true);
  });
});
