// Miasta nad wodą: jezioro wykopane tuż przy mieście, plaża, promenada i molo na przedłużeniu głównej ulicy.
import type { CityKind } from './catalog';
import { fbm, hash } from './rng';

/** Brzeg miasta. Oś `u` biegnie od rynku w stronę wody (0 = +x, 1 = +y, czyli zawsze ku widzowi), oś `v` wzdłuż brzegu. */
export interface Shore {
  city: number;
  axis: 0 | 1;
  /** Rynek, od którego liczone są `u` i `v`. */
  x: number;
  y: number;
  /** `u` bulwaru: ostatniej ulicy przed promenadą i plażą. */
  street: number;
  /** Połowa długości promenady. */
  half: number;
  /** Półosie jeziora: wzdłuż brzegu i w głąb. */
  a: number;
  b: number;
}

/** Plaża zaczyna się za promenadą i ma około trzech pól. */
export const PROM = 1;
export const WATER = 5;
/** Jaka część miast danego rodzaju leży nad wodą. */
const CHANCE: Record<CityKind, number> = { resort: 1, capital: 0.7, metro: 0.6, forest: 0.4, tech: 0.4, town: 0.3, farming: 0.25, mining: 0, industry: 0, port: 0 };

export const cellOf = (s: Shore, u: number, v: number): [number, number] => (s.axis ? [s.x + v, s.y + u] : [s.x + u, s.y + v]);
export const local = (s: Shore, x: number, y: number): [number, number] => (s.axis ? [y - s.y, x - s.x] : [x - s.x, y - s.y]);

export const wants = (seed: number, k: number, kind: CityKind): boolean => hash(seed, k, 51) < CHANCE[kind];

/** Prostokąt zajęty przez brzeg i jezioro, z zapasem: x0, y0, x1, y1. */
export function bounds(s: Shore, pad = 3): [number, number, number, number] {
  const [x0, y0] = cellOf(s, s.street - 1, -s.a - pad);
  const [x1, y1] = cellOf(s, s.street + WATER + 2 * s.b + pad, s.a + pad);
  return [x0, y0, x1, y1];
}

/** Odległość od lustra jeziora w polach: ujemna na wodzie. Bliższy brzeg jest prawie prosty, dalszy nieregularny. */
export function depth(seed: number, s: Shore, x: number, y: number): number {
  const [u, v] = local(s, x, y);
  const du = u - (s.street + WATER + s.b);
  const p = du < 0 ? 3.2 : 2.2;
  const rho = ((Math.abs(du) / s.b) ** p + (Math.abs(v) / s.a) ** p) ** (1 / p);
  return (rho - 1) * Math.min(s.a, s.b) + (fbm(seed + 53, x * 0.16, y * 0.16, 2) - 0.5) * (du > 0 ? 1 + (5 * du) / s.b : 1.2);
}

/** Szuka przy rynku strony, po której zmieści się jezioro. */
export function plan(seed: number, k: number, city: number, x: number, y: number, r: number, n: number, free: (x: number, y: number) => boolean, dry: (x: number, y: number) => boolean, apart: (box: [number, number, number, number]) => boolean): Shore | null {
  const first = (hash(seed, k, 52) < 0.5 ? 0 : 1) as 0 | 1;
  const half = Math.round(r * 0.82);
  for (const axis of [first, (1 - first) as 0 | 1]) {
    const s: Shore = { city, axis, x, y, street: Math.max(4, Math.round(r * 0.52)), half, a: half + 3 + hash(seed, k, 53) * 3, b: r * 0.62 + 3 + hash(seed, k, 54) * 3 };
    const [x0, y0, x1, y1] = bounds(s);
    if (x0 < 3 || y0 < 3 || x1 > n - 4 || y1 > n - 4 || !apart([x0, y0, x1, y1])) continue;
    let ok = true;
    for (let j = Math.floor(y0); j <= y1 && ok; j++) for (let i = Math.floor(x0); i <= x1 && ok; i++) if (!free(i, j)) ok = false;
    // rzeka nie może przeciąć bulwaru ani plaży
    for (let u = 0; u < s.street + WATER && ok; u++) for (let v = -half; v <= half && ok; v++) if (!dry(...cellOf(s, u, v))) ok = false;
    if (ok) return s;
  }
  return null;
}
