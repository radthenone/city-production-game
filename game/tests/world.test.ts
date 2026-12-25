import { describe, expect, it } from 'vitest';
import { CITIES, FOOT, KINDS, MALL_UNITS, NEWCOMERS, spread } from '../src/world/catalog';
import { generate, type MapData } from '../src/world/gen';
import { REACH } from '../src/sim/config';
import { DIRS, follow, TILE } from '../src/world/route';
import { buildingsOn } from '../src/view/scene';

const SEEDS = [1, 2, 3, 77, 4242, 999_999];
/** Świat z dziesięcioma miastami, z 48 i ze 109, w których grają starsze zapisy, ze 109 i obecny z autostradami. */
const small = SEEDS.map((s) => generate(s, 2));
const large = [generate(12, 3), generate(12, 4), generate(4242)];
const maps = [...small, ...large];
const reach = (m: MapData, mask: Uint8Array, from: number) => {
  const seen = new Set<number>();
  const stack = [from];
  while (stack.length) {
    const q = stack.pop()!;
    if (seen.has(q)) continue;
    seen.add(q);
    DIRS.forEach(([dx, dy], d) => mask[q]! & (1 << d) && stack.push(q + dx + dy * m.n));
  }
  return seen;
};

describe('generator świata', () => {
  it('ten sam numer daje ten sam świat, inny numer inny', () => {
    const again = generate(77, 2);
    expect(again.places).toEqual(maps[3]!.places);
    expect(again.road).toEqual(maps[3]!.road);
    expect(maps[0]!.places).not.toEqual(maps[1]!.places);
    expect(generate(4242).places).toEqual(large[2]!.places);
  });

  it('duży świat ma 48 albo 109 miast, najwięcej małych, a przy każdym farmy, centrum logistyczne i sklep w zasięgu', () => {
    for (const m of large) {
      const many = m.n > 480 ? 109 : 48;
      const kinds = (k: string[]) => m.cities.filter((c) => k.includes(c.kind)).length;
      expect(m.cities).toHaveLength(many);
      expect(new Set(m.cities.map((c) => c.name)).size).toBe(many);
      expect(kinds(['town'])).toBeGreaterThan(kinds(['capital', 'port', 'metro']) * 2);
      expect(m.stations).toHaveLength(many);
      expect(m.places.length).toBeGreaterThan(many * 23);
      expect(m.places.filter((p) => p.type === 'farm').length).toBeGreaterThan(many * 4);
      for (const c of m.cities) {
        const here = m.places.filter((p) => p.city === c.id && !p.grow);
        expect(here.filter((p) => p.type === 'farm').length, c.name).toBeGreaterThanOrEqual(2);
        for (const type of ['hq', 'packer', 'kiosk']) expect(here.some((p) => p.type === type), `${m.seed} ${c.name} ${type}`).toBe(true);
        const [hub] = here.filter((p) => p.type === 'packer');
        const near = (type: string) => Math.min(...here.filter((p) => p.type === type).map((p) => (Math.abs(p.gate[0] - hub!.gate[0]) + Math.abs(p.gate[1] - hub!.gate[1])) * TILE));
        expect(near('farm'), `${m.seed} ${c.name}`).toBeLessThan(REACH[0]!);
        expect(near('kiosk'), `${m.seed} ${c.name}`).toBeLessThan(REACH[0]!);
      }
    }
  });

  it('starszy świat ma dziesięć miast o ośmiu funkcjach, każde ze stacją, siedzibą dla firmy i sklepami', () => {
    for (const m of small) {
      expect(m.cities).toHaveLength(10);
      expect(new Set(m.cities.map((c) => c.name)).size).toBe(10);
      expect(new Set(m.cities.map((c) => c.kind)).size).toBe(8);
      expect(m.stations).toHaveLength(10);
      expect(new Set(m.places.filter((p) => p.type === 'hq').map((p) => p.city)).size).toBe(10);
      expect(new Set(m.places.filter((p) => p.type === 'kiosk').map((p) => p.city)).size).toBe(10);
      expect(m.places.length).toBeGreaterThan(110);
      expect(m.places.filter((p) => p.type === 'port')).toHaveLength(1);
      for (const c of m.cities) expect(c.lots.length).toBeGreaterThan(20);
      expect(m.places.filter((p) => p.type === 'hqbig').length).toBeGreaterThanOrEqual(10);
      expect(m.cities.filter((c) => c.tram.length > 12).length).toBeGreaterThanOrEqual(4);
    }
  });

  it('z każdego zakładu da się dojechać drogą do każdego innego, a pociągiem do każdego miasta', () => {
    for (const m of maps) {
      const first = m.places[0]!.gate;
      const roads = reach(m, m.road, first[1] * m.n + first[0]);
      for (const p of [...m.places, ...m.stations]) expect(roads.has(p.gate[1] * m.n + p.gate[0]), `${m.seed} ${p.id}`).toBe(true);
      const [a] = m.stops;
      const tracks = reach(m, m.rail, a![1] * m.n + a![0]);
      for (const b of m.stops) expect(tracks.has(b[1] * m.n + b[0]), `tor ${m.seed}`).toBe(true);
    }
    for (const m of small) for (const a of m.stops) for (const b of m.stops) if (a !== b) expect(follow(m.rail, m.n, a, b), `tor ${m.seed}`).not.toBeNull();
  });

  it('główne ulice istnieją od początku, a boczne nie powstają w oderwaniu od reszty', () => {
    for (const m of maps) {
      const at = (level: number) => {
        const mask = m.road.map((v, q) => (m.paved[q]! <= level ? v : 0));
        for (let q = 0; q < m.n * m.n; q++) DIRS.forEach(([dx, dy], d) => mask[q]! & (1 << d) && !mask[q + dx + dy * m.n] && (mask[q]! &= ~(1 << d)));
        return mask;
      };
      for (const level of [0, 0.7, 1.4]) {
        const mask = at(level);
        const seen = reach(m, mask, m.places[0]!.gate[1] * m.n + m.places[0]!.gate[0]);
        for (const p of [...m.places, ...m.stations]) if (p.grow <= level) expect(seen.has(p.gate[1] * m.n + p.gate[0]), `${m.seed} ${p.id}`).toBe(true);
        for (let q = 0; q < m.n * m.n; q++) if (m.road[q] && m.paved[q]! <= level) expect(seen.has(q)).toBe(true);
      }
    }
  });

  it('połączenia dróg i torów są obustronne', () => {
    for (const m of maps) for (const mask of [m.road, m.rail]) for (let q = 0; q < m.n * m.n; q++) {
      DIRS.forEach(([dx, dy], d) => {
        if (mask[q]! & (1 << d)) expect(mask[q + dx + dy * m.n]! & (1 << (d ^ 2))).toBeTruthy();
      });
    }
  });

  it('lotnisko leży za miastem, na wolnym terenie i przy drodze', () => {
    for (const m of maps) {
      const [a] = m.places.filter((p) => p.type === 'airport');
      expect(a, `${m.seed}`).toBeDefined();
      for (const c of m.cities) expect(Math.hypot(a!.x + a!.w / 2 - c.x, a!.y + a!.d / 2 - c.y)).toBeGreaterThan(c.radius + 5);
      const under = (q: { x: number; y: number }) => q.x >= a!.x && q.y >= a!.y && q.x < a!.x + a!.w && q.y < a!.y + a!.d;
      expect([...m.trees, ...m.fields].filter((q) => under(q) || m.road[q.y * m.n + q.x])).toHaveLength(0);
    }
  });

  it('w środku każdego miasta stoi centrum handlowe z sześcioma lokalami', () => {
    for (const m of maps) for (const c of m.cities) {
      const [mall, ...more] = m.places.filter((p) => p.type === 'mall' && p.city === c.id);
      expect(more).toHaveLength(0);
      if (c.kind === 'town') {
        expect(mall).toBeUndefined(); // na miasteczko to za dużo
        continue;
      }
      if (['capital', 'port', 'metro'].includes(c.kind)) expect(mall!.grow).toBe(0);
      else expect(mall!.grow).toBeGreaterThan(spread(c.kind, CITIES[c.kind].population));
      expect(Math.hypot(mall!.gate[0] - c.x, mall!.gate[1] - c.y)).toBeLessThan(4);
      expect(m.places.filter((p) => p.host === mall!.id).map((p) => p.type)).toEqual(MALL_UNITS);
    }
  });

  it('gra założona przed przeniesieniem centrów handlowych zachowuje swoją mapę', () => {
    // to, co doszło później, stoi obok i nie rusza reszty
    const added: string[] = [...NEWCOMERS, 'papermill', 'printer', 'sportworks', 'snackworks', 'buildhall', 'ranch', 'abattoir', 'meatworks', 'textile', 'garment'];
    const m = generate(12, 1);
    const sum = m.places.filter((p) => !p.host && !added.includes(p.type)).reduce((a, p) => (a * 31 + p.x * 1009 + p.y * 7 + p.turn) >>> 0, 0);
    expect(sum).toBe(2973683079);
  });

  it('nic nie stoi na drodze, w wodzie ani na innym budynku', () => {
    for (const m of maps) {
      const taken = new Set<number>();
      const boxes = [...m.places.filter((p) => !p.host), ...m.stations, ...m.cities.flatMap((c) => c.lots), ...m.spots.filter((q) => q.kind === 'billboard' || q.kind === 'metro').map((q) => ({ ...q, w: 1, d: 1 })), ...m.plots];
      for (const b of boxes) for (let j = b.y; j < b.y + b.d; j++) for (let i = b.x; i < b.x + b.w; i++) {
        const q = j * m.n + i;
        expect(taken.has(q)).toBe(false);
        expect(m.road[q]! + m.rail[q]!).toBe(0);
        expect(m.land[q]!).toBeGreaterThan(0);
        taken.add(q);
      }
    }
  });
});

describe('pola', () => {
  it('każda farma ma trzy kwadratowe pola, hodowlana trzy pastwiska, a mleczarnia jedno, i to blisko', () => {
    for (const m of maps) {
      expect(m.places.filter((p) => p.type === 'packer').length).toBeGreaterThanOrEqual(m.cities.length);
      for (const p of m.places.filter((q) => q.type === 'farm' || q.type === 'dairy' || q.type === 'ranch')) {
        const mine = m.plots.filter((q) => q.site === p.id);
        expect(mine.length).toBe(p.type === 'dairy' ? 1 : 3);
        if (p.type === 'farm') for (const q of mine) expect(q.w).toBe(q.d);
        for (const q of mine) expect(Math.hypot(q.x + q.w / 2 - p.x - p.w / 2, q.y + q.d / 2 - p.y - p.d / 2)).toBeLessThan(20);
      }
    }
  });
});

describe('zabudowa miasta', () => {
  const m = maps[0]!;
  const c = m.cities.find((q) => q.kind === 'capital')!;
  const at = (pop: number) => c.lots.flatMap((l) => buildingsOn(c, l, pop, m.seed).map((b) => b.sprite));

  it('gęstnieje razem z liczbą mieszkańców', () => {
    const sky = (list: string[]) => list.filter((s) => KINDS.sky.some((k) => s.startsWith(k))).length;
    expect(sky(at(200_000))).toBeGreaterThan(sky(at(42_000)));
    expect(at(200_000).filter((s) => s.startsWith('house')).length).toBeLessThan(at(20_000).filter((s) => s.startsWith('house')).length + 1);
  });

  it('budynek zawsze mieści się na działce', () => {
    const size = (s: string): [number, number] => {
      const [, name, turn] = /^(.*)_(\d)$/.exec(s)!;
      const flip = ([w, d]: [number, number]): [number, number] => (turn === '1' ? [d, w] : [w, d]);
      if (name! in FOOT) return flip(FOOT[name as keyof typeof FOOT]);
      if (/^(slab_block|gas_station|warehouse)/.test(name!)) return flip([2, 1]);
      if (name === 'hospital') return flip([3, 2]);
      if (name === 'stadium') return [3, 3];
      return /^(apartments|tower|office\d|skyscraper|deco|plant|big_park|church|town_hall|school)/.test(name!) ? [2, 2] : [1, 1];
    };
    for (const l of c.lots) for (const b of buildingsOn(c, l, 170_000, m.seed)) {
      if (!b.sprite) continue;
      const [w, d] = size(b.sprite);
      expect(b.x + w <= l.x + l.w && b.y + d <= l.y + l.d, `${b.sprite} ${l.w}x${l.d}`).toBe(true);
    }
  });
});
