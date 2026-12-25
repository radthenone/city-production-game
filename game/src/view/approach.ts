// Kawałek prawdziwej drogi przed bramą portu, lotniska albo stacji: tędy ciężarówki dojeżdżają na plac i odjeżdżają w miasto.
import type { MapData, Place } from '../world/gen';
import { follow, lanePath, type Cell, type Pose } from '../world/route';
import { ROAD_LANE } from '../sim/network';
import type { Point } from './flight';

const FAR = 11; // tyle pól od bramy ciężarówki obcych firm pojawiają się i znikają

export interface Approach {
  /** Od miasta do bramy. */
  inn: Point[];
  /** Od bramy do miasta. */
  out: Point[];
}

export function approach(map: MapData, place: Place): Approach {
  const c = map.cities[place.city]!;
  const cells = (follow(map.road, map.n, place.gate, [c.x, c.y], undefined, map.paved) ?? [place.gate]).slice(0, FAR) as Cell[];
  if (cells.length < 2) return { inn: [], out: [] };
  return { inn: lanePath([...cells].reverse(), ROAD_LANE).pts as Point[], out: lanePath(cells, ROAD_LANE).pts as Point[] };
}

/** Róg, w którym spotykają się dwa pasy ruchu; null, gdy biegną równolegle. */
export function corner(a: Point, b: Point, p: Pose): Point | null {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const [ex, ey] = [Math.cos(p.heading), Math.sin(p.heading)];
  const det = dx * ey - dy * ex;
  if (Math.abs(det) < 0.2 * Math.hypot(dx, dy)) return null;
  const t = ((p.x - a[0]) * ey - (p.y - a[1]) * ex) / det;
  return [a[0] + dx * t, a[1] + dy * t];
}

/** Droga i plac w jednej łamanej: `road` kończy się przed bramą, a `yard` zaczyna w niej. */
export function enter(road: Point[], yard: Point[]): Point[] {
  const n = road.length;
  if (n < 2) return yard;
  const [a, b] = [road[n - 2]!, road[n - 1]!];
  const c = corner(yard[0]!, yard[1]!, { x: b[0], y: b[1], heading: Math.atan2(b[1] - a[1], b[0] - a[0]) });
  return [...road, ...(c ? [c] : []), ...yard.slice(1)];
}

export function leave(yard: Point[], road: Point[]): Point[] {
  return enter([...road].reverse(), [...yard].reverse()).reverse();
}
