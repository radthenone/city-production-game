// Miasta nad wodą w obrazie: promenada, plaża z parasolami, molo, przystań, kąpiący się, łódki i spacerowicze.
import type { MapData } from '../world/gen';
import { hash } from '../world/rng';
import { Path, TILE } from '../world/route';
import { bounds, cellOf, local, PROM, WATER, type Shore } from '../world/shore';
import type { Piece } from './scene';

/** Kawałek wybrzeża, który pojawia się, gdy zabudowa sięgnie `grow`. */
export interface Quay extends Piece {
  grow: number;
}
export const PIER_Z = 1.1; // wysokość pomostu w metrach

const reach = (s: Shore, v: number) => 0.14 + Math.abs(v) / (s.half * 1.9);
/** `u`, przy którym kończy się molo, a zaczyna pawilon. */
const pierEnd = (s: Shore) => s.street + WATER + Math.round(Math.min(7, 2.5 + s.b * 0.3));

/** Piasek plaży w osobnej warstwie, bo przy zwykłym brzegu jest go tylko wąski pasek. */
export function sandy(map: MapData): Uint8Array {
  const out = new Uint8Array(map.n * map.n);
  for (const s of map.shores) for (let u = s.street + PROM; u < s.street + WATER + 5; u++) for (let v = -s.half - 2; v <= s.half + 2; v++) {
    const [x, y] = cellOf(s, u, v);
    if (u === s.street + PROM && street(map, s, v)) continue;
    if (map.land[y * map.n + x]! < 3.4) out[y * map.n + x] = 255;
  }
  return out;
}

function street(map: MapData, s: Shore, v: number): boolean {
  const [x, y] = cellOf(s, s.street, v);
  return map.street[y * map.n + x] === s.city + 1 && map.road[y * map.n + x]! > 0;
}

/** Kiedy powstaje bulwar w tym miejscu; promenada razem z nim. */
function paved(map: MapData, s: Shore, v: number): number {
  const [x, y] = cellOf(s, s.street, v);
  return map.paved[y * map.n + x]!;
}

/** Wszystko, co stoi nad brzegiem. */
export function quays(map: MapData, s: Shore): Quay[] {
  const { n, seed } = map;
  const out: Quay[] = [];
  const h = (u: number, v: number, salt = 0) => hash(seed + 71 + salt, ...cellOf(s, u, v));
  const put = (sprite: string, u: number, v: number, grow = reach(s, v)) => {
    const [x, y] = cellOf(s, u, v);
    out.push({ sprite, x, y, grow });
  };
  const end = pierEnd(s);
  const grand = s.half > 7;
  // molo: pomost biegnie w poprzek brzegu, więc jego obrót zależy od osi
  for (let u = s.street + PROM; u < end; u++) put(`pier_${s.axis ? 0 : 1}`, u, 0, 0.16);
  if (grand) put('pierhead_0', end, -0.5, 0.16);
  const side = h(0, 0, 3) < 0.5 ? 1 : -1;
  const taken = new Set<string>();
  const hold = (u: number, v: number, w: number, d: number) => {
    for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) taken.add(`${u + i},${v + j}`);
  };
  hold(s.street, 0, 40, 1);
  hold(end, -1, 3, 3);
  if (s.half > 5) {
    const v = side * Math.round(s.half * 0.62);
    for (let k = 0; k < (grand ? 2 : 1); k++) put(`marina_${s.axis}`, s.street + WATER + k * 2, v, 0.2);
    hold(s.street + WATER - 1, v - 1, 6, 4);
  }
  if (grand) {
    const v = -side * (s.half - 1);
    put('lighthouse_0', s.street + WATER + 1, v, 0.3);
    hold(s.street + WATER, v - 1, 3, 3);
  }
  const extras = ['beach4', 'beach5', 'beach6', 'beach5'];
  for (let v = -s.half - 1; v <= s.half + 1; v++) {
    if (v && street(map, s, v)) put(`prom${1 + Math.floor(h(0, v) * 3)}_${s.axis ? 0 : 1}`, s.street + PROM, v, paved(map, s, v));
    for (let u = s.street + PROM + 1; u < s.street + WATER + 4; u++) {
      if (taken.has(`${u},${v}`)) continue;
      const [x, y] = cellOf(s, u, v);
      const land = map.land[y * n + x]!;
      const q = h(u, v, 1);
      if (land > 0.75 && q < (Math.abs(v) < s.half * 0.6 ? 0.72 : 0.42)) put(`${extras.length && u === s.street + PROM + 1 && v % 3 === 1 && h(u, v, 5) < 0.6 ? extras.shift()! : `beach${1 + Math.floor(h(u, v, 2) * 3)}`}_0`, u, v, reach(s, v) + 0.06);
      else if (land < -0.55 && land > -2.3 && q < 0.55) put(`swim${1 + Math.floor(h(u, v, 2) * 3)}_0`, u, v, reach(s, v) + 0.06);
    }
  }
  // drugi brzeg: pojedyncze drzewa i kępy, niskie, żeby nie zasłaniały wody
  const [x0, y0, x1, y1] = bounds(s, 4).map(Math.round) as [number, number, number, number];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const [u, v] = local(s, x, y);
    const q = y * n + x;
    if ((u < s.street + WATER + 4 && Math.abs(v) <= s.half + 2) || map.used[q] !== 11 || map.land[q]! < 1 || map.road[q] || map.rail[q]) continue;
    const r = hash(seed + 79, x, y);
    if (r < 0.32) out.push({ sprite: r < 0.12 ? `copse${1 + Math.floor(r * 30)}_0` : `single${3 + (Math.floor(r * 1000) % 4)}_0`, x, y, grow: 0 });
  }
  return out;
}

interface Sailor {
  sheet: string;
  path: Path;
  speed: number;
  from: number;
}
interface Stroller {
  path: Path;
  look: number;
  speed: number;
  from: number;
  z: number;
  city: number;
  grow: number;
}

const FLEET: [string, number][] = [['sail1', 2.4], ['sail2', 2.1], ['motorboat', 6.5], ['pedalo', 1.1], ['sail1', 2.8], ['boat', 1.9]];

/** Łódki na wszystkich jeziorach: krążą wokół głębi, więc nigdy nie wpłyną na brzeg. */
export function sailors(map: MapData): Sailor[] {
  const { n, land, seed } = map;
  const out: Sailor[] = [];
  const spots: { x: number; y: number; d: number }[] = [];
  for (let y = 4; y < n - 4; y += 2) for (let x = 4; x < n - 4; x += 2) {
    const d = -land[y * n + x]!;
    // na otwartym morzu głębokość jest wszędzie największa i pływają tam statki
    if (d < 2.2 || (map.seaSide ? x > map.quay.x - 9 : y > map.quay.y - 9)) continue;
    spots.push({ x: x + 0.5, y: y + 0.5, d });
  }
  spots.sort((a, b) => b.d - a.d || a.y - b.y || a.x - b.x);
  const heads = map.shores.map((s) => cellOf(s, pierEnd(s) + 1, 0.5));
  const kept: typeof spots = [];
  for (const p of spots) {
    if (kept.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 0.8 * (q.d + p.d)) || heads.some(([x, y]) => Math.hypot(x - p.x, y - p.y) < p.d + 1.2)) continue;
    kept.push(p);
    const many = p.d > 4 ? 3 : p.d > 3 ? 2 : 1;
    for (let k = 0; k < many; k++) {
      const h = hash(seed + 83 + k, Math.floor(p.x), Math.floor(p.y));
      const [sheet, speed] = FLEET[Math.floor(h * FLEET.length)]!;
      const flat = 0.62 + h * 0.3;
      const way = k % 2 ? -1 : 1;
      // brzeg bywa postrzępiony, więc krąg maleje, aż cały mieści się na wodzie
      for (let r = (p.d - 1) * (1 - k * 0.28); r > 0.9; r *= 0.8) {
        const ring = Array.from({ length: 41 }, (_, i): [number, number] => {
          const a = (way * i * Math.PI) / 20 + h * 6;
          return [p.x + r * Math.cos(a), p.y + r * flat * Math.sin(a)];
        });
        if (ring.some(([x, y]) => land[Math.floor(y) * n + Math.floor(x)]! > -0.6)) continue;
        out.push({ sheet, path: new Path(ring.map(([x, y]) => [x * TILE, y * TILE])), speed, from: h * 900 });
        break;
      }
    }
  }
  return out;
}

/** Spacerowicze na promenadach i molach: chodzą tam i z powrotem. */
export function strollers(map: MapData): Stroller[] {
  const out: Stroller[] = [];
  for (const s of map.shores) {
    const line = (u0: number, v0: number, u1: number, v1: number): Path => new Path([cellOf(s, u0, v0), cellOf(s, u1, v1)].map(([x, y]): [number, number] => [x * TILE, y * TILE]));
    const add = (path: Path, k: number, z: number, grow: number) => {
      const h = hash(map.seed + 91, s.x + k * 3, s.y + k);
      out.push({ path, look: Math.floor(h * 8), speed: 1 + h * 0.7, from: h * 997, z, city: s.city, grow });
    };
    const spans: [number, number][] = [];
    for (let v = -s.half; v <= s.half; v++) if (street(map, s, v)) {
      const last = spans[spans.length - 1];
      if (last && last[1] === v) last[1] = v + 1;
      else spans.push([v, v + 1]);
    }
    let k = 0;
    for (const [a, b] of spans) if (b - a > 2) for (let v = a; v < b - 2; v += 1) {
      const u = s.street + PROM + 0.3 + hash(map.seed + 92, k, s.x) * 0.4;
      const w = Math.min(b, v + 3 + (k % 4));
      add(line(u, v, u, w), k++, 0, Math.max(paved(map, s, v), paved(map, s, w - 1)));
    }
    const end = pierEnd(s);
    for (let i = 0; i < (s.half > 7 ? 12 : 6); i++) {
      const v = 0.36 + 0.28 * hash(map.seed + 93, i, s.y);
      add(line(s.street + PROM + 0.6, v, end + (s.half > 7 ? 0.4 : -0.2), v), k++, PIER_Z, 0.16);
    }
  }
  return out;
}
