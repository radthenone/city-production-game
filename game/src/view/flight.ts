// Ogólny samolot towarowy: ląduje, kołuje na płytę, stoi i odlatuje według rozkładu z sim/trade.ts.
import { PLANES } from '../sim/config';
import { planePhase } from '../sim/trade';
import { FOOT } from '../world/catalog';
import type { Place } from '../world/gen';
import { Path, TILE } from '../world/route';
import type { Atlas } from './assets';
import type { List, Scene } from './scene';

export interface Flight {
  draw: (day: number, scene: Scene, sheets: Atlas['sheets'], list: List, lift: number) => void;
}
export type Point = [number, number];
const W = FOOT.airport[0] * TILE;
const RUNWAY = 13; // oś pasa i drogi kołowania na obrazku z Blendera (works.py), w metrach od frontu
const TAXI = 40;
const STAND = 34; // przed magazynem towarowym
const TOUCH = 14;
const LIFTOFF = 122;

/** Metry na obrazku z Blendera (x od lewego frontu, y w głąb działki) -> metry na mapie. */
export const onSite = (p: { x: number; y: number; w: number; d: number; turn: number }) => {
  const [w, d] = p.turn ? [p.d * TILE, p.w * TILE] : [p.w * TILE, p.d * TILE];
  return ([x, y]: Point): Point => (p.turn ? [p.x * TILE + d - y, p.y * TILE + w - x] : [p.x * TILE + x, p.y * TILE + d - y]);
};

/** Łamana z zaokrąglonymi rogami. */
export function smooth(pts: Point[], r: number): Path {
  const out: Point[] = [pts[0]!];
  for (let i = 1; i < pts.length - 1; i++) {
    const [p, q, o] = [pts[i - 1]!, pts[i]!, pts[i + 1]!];
    const to = (e: Point): Point => {
      const l = Math.hypot(e[0] - q[0], e[1] - q[1]);
      const k = Math.min(0.5, r / l);
      return [q[0] + (e[0] - q[0]) * k, q[1] + (e[1] - q[1]) * k];
    };
    const [a, b] = [to(p), to(o)];
    for (let k = 0; k <= 8; k++) {
      const t = k / 8;
      const u = 1 - t;
      out.push([u * u * a[0] + 2 * u * t * q[0] + t * t * b[0], u * u * a[1] + 2 * u * t * q[1] + t * t * b[1]]);
    }
  }
  out.push(pts[pts.length - 1]!);
  return new Path(out.filter((q, i) => !i || Math.hypot(q[0] - out[i - 1]![0], q[1] - out[i - 1]![1]) > 1e-6));
}

export function flight(p: Place): Flight {
  const at = onSite(p);
  const come = smooth([[TOUCH, RUNWAY], [W - 11, RUNWAY], [W - 11, TAXI], [STAND, TAXI]].map((q) => at(q as Point)), 11);
  const go = smooth([[STAND, TAXI], [11, TAXI], [11, RUNWAY], [26, RUNWAY]].map((q) => at(q as Point)), 10);
  const [o, e] = [at([0, RUNWAY]), at([1, RUNWAY])];
  const heading = Math.atan2(e[1] - o[1], e[0] - o[0]);
  const along = (x: number) => ({ x: o[0] + (e[0] - o[0]) * x, y: o[1] + (e[1] - o[1]) * x, heading });
  const roll = 1.8;
  const speed = (come.length * roll) / (PLANES.unload - PLANES.land); // tuż po przyziemieniu, m na dzień
  const start = PLANES.leave + 1.5; // koniec kołowania na próg pasa

  /** Położenie, wysokość i przezroczystość; null = samolotu nie widać. */
  const pose = (day: number) => {
    const t = planePhase(day);
    if (t < PLANES.land) {
      const u = PLANES.land - t;
      const far = speed * u + 45 * u * u;
      return { ...along(TOUCH - far), z: far * 0.11, alpha: Math.min(1, t * 3) };
    }
    if (t < PLANES.unload) return { ...come.at(come.length * (1 - (1 - (t - PLANES.land) / (PLANES.unload - PLANES.land)) ** roll)), z: 0, alpha: 1 };
    if (t < PLANES.leave) return { ...come.at(come.length), z: 0, alpha: 1 };
    if (t < start) {
      const q = (t - PLANES.leave) / (start - PLANES.leave);
      return { ...go.at(go.length * q * q * (3 - 2 * q)), z: 0, alpha: 1 };
    }
    if (t >= PLANES.gone) return null;
    const x = 26 + 100 * (t - start) ** 2;
    return { ...along(x), z: Math.max(0, x - LIFTOFF) * 0.17, alpha: Math.min(1, (PLANES.gone - t) * 3) };
  };

  return {
    draw(day, scene, sheets, list, lift) {
      const q = pose(day);
      const { plane, plane_shadow: shade } = sheets;
      if (!q || !plane || !shade) return;
      // słońce świeci z lewej, więc cień ucieka w prawo tym dalej, im wyżej jest samolot
      scene.frame(shade, list, q.x + q.z * 0.365, q.y - q.z * 0.588, q.heading, 1, undefined, lift, null, 0, q.alpha * Math.max(0.2, 0.5 - q.z / 300));
      scene.frame(plane, list, q.x, q.y, q.heading, 1, undefined, lift + 1e3, null, q.z, q.alpha);
    },
  };
}
