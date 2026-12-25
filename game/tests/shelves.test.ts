import { expect, it } from 'vitest';
import { DEFAULT_FOUNDING, newState, Sim } from '../src/sim/sim';
import { Shelves } from '../src/view/shelves';
import { generate } from '../src/world/gen';

it('półki pustoszeją razem z zapasem i znów się zapełniają po dostawie', () => {
  const map = generate(12);
  const sim = new Sim(map, newState(map, { ...DEFAULT_FOUNDING, rivals: 0 }));
  const id = map.places.find((p) => p.type === 'bookshop')!.id;
  const st = sim.site(id);
  const room = sim.room(id);
  const shelves = new Shelves(sim, id, () => ['', '~b']);
  const books = room.items.flatMap((i, k) => (i.kind === 'books' ? [k] : []));
  expect(books.length).toBeGreaterThan(2);
  const full = () => books.reduce((a, k) => a + shelves.part(k), 0);
  st.stock.books = sim.capacity(id, 'books');
  shelves.load(room);
  expect(full()).toBe(books.length * 2);
  st.stock.books = 0;
  for (let n = 0; n < 400; n++) shelves.update(0.5);
  expect(full()).toBe(0);
  st.stock.books = sim.capacity(id, 'books');
  for (let n = 0; n < 400; n++) shelves.update(0.5);
  expect(full()).toBe(books.length * 2);
});
