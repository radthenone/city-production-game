// Kolejność rysowania rzeczy stojących na podłodze.
import type { Thing } from './yard';

const behind = (a: Thing, b: Thing) => (a.x1 <= b.x0 + 1e-3 || a.y1 <= b.y0 + 1e-3) && !(b.x1 <= a.x0 + 1e-3 || b.y1 <= a.y0 + 1e-3);

/** Od najdalszych do najbliższych; przedmioty zajmują różną liczbę pól, więc sama suma x + y nie wystarcza. */
export function sorted(list: Thing[]): Thing[] {
  const n = list.length;
  list.sort((a, b) => a.x0 + a.y0 - b.x0 - b.y0);
  const state = new Uint8Array(n);
  const out: Thing[] = [];
  const visit = (i: number) => {
    if (state[i]) return;
    state[i] = 1;
    for (let j = 0; j < n; j++) if (!state[j] && behind(list[j]!, list[i]!)) visit(j);
    out.push(list[i]!);
  };
  for (let i = 0; i < n; i++) visit(i);
  return out;
}
