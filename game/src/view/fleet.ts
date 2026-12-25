// Ciężarówki firm, ogólne pociągi z wagonami firm i trafianie kliknięciem w pojazd albo zakład.
import type { Sim } from '../sim/sim';
import { partsOf, pathOf } from '../sim/trains';
import { TILE } from '../world/route';
import type { Atlas } from './assets';
import type { Freight } from './freight';
import { HEIGHT, HH, HW } from './gl';
import { List, px, py, tint, type Scene } from './scene';

const TRAILER = 7.6; // od środka ciągnika do środka naczepy

/** Dopisuje pojazdy do listy obrazków i zwraca miejsca, z których leci para parowozów. */
export function drawVehicles(sim: Sim, atlas: Atlas, scene: Scene, list: List, freight: Freight): { x: number; y: number }[] {
  const steam: { x: number; y: number }[] = [];
  const { sheets } = atlas;
  for (const v of sim.state.vehicles) {
    const sheet = sheets[v.kind === 'van' ? 'auto_van' : v.kind];
    if (!sheet || v.kind === 'wagon' || freight.owns(v)) continue; // te przy rampach rysuje przeładunek
    const path = sim.path(v);
    const color = tint(sim.company(v.owner).color);
    const p = freight.pose(v) ?? path.at(v.s);
    scene.frame(sheet, list, p.x, p.y, p.heading, 1, undefined, 0, color, p.z);
    if (v.kind !== 'semi' || !sheets.trailer) continue;
    const q = freight.pose(v, TRAILER) ?? path.at(v.s - TRAILER);
    scene.frame(sheets.trailer, list, q.x, q.y, q.heading, 1, undefined, 0, color, q.z);
  }
  for (const t of sim.state.trains) {
    const path = pathOf(sim.net, t);
    for (const { sheet, back, set } of partsOf(sim, t)) {
      const sh = sheets[sheet];
      if (!sh) continue;
      const p = path.at(t.s - back);
      scene.frame(sh, list, p.x, p.y, p.heading, 1, undefined, 0, set ? tint(sim.company(set.owner).color) : null);
      if (sheet === 'loco_steam' && !back && t.wait <= 0) steam.push({ x: p.x + Math.cos(p.heading) * 4, y: p.y + Math.sin(p.heading) * 4 });
    }
  }
  return steam;
}

/** Kliknięty pojazd firmy; w pociągu liczą się tylko wagony firm. */
export function pickVehicle(sim: Sim, freight: Freight, p: { x: number; y: number }, zoom: number): number | null {
  let best: number | null = null;
  let near = Math.max(38, 16 / zoom);
  const test = (q: { x: number; y: number; z?: number }, id: number) => {
    const d = Math.hypot(px(q.x / TILE, q.y / TILE) - p.x, py(q.x / TILE, q.y / TILE) - 12 - (q.z ?? 0) * HEIGHT - p.y);
    if (d < near) [near, best] = [d, id];
  };
  for (const v of sim.state.vehicles) if (v.kind !== 'wagon') for (const back of v.kind === 'semi' ? [0, 4, 11] : [0]) test(freight.pose(v, back) ?? sim.pose(v, back), v.id);
  for (const t of sim.state.trains) {
    if (!t.sets.length) continue;
    const path = pathOf(sim.net, t);
    for (const { back, set } of partsOf(sim, t)) if (set) test(path.at(t.s - back), set.id);
  }
  return best;
}

/** Punkt pod kursorem: także kliknięty w ścianę albo dach, nie tylko w grunt. */
export function pickPlace(places: Iterable<{ id: string; x: number; y: number; w: number; d: number; sprite: string }>, atlas: Atlas, p: { x: number; y: number }): string | null {
  let best: string | null = null;
  let front = -1;
  for (const s of places) {
    const sprite = atlas.sprites[s.sprite];
    const rise = sprite ? Math.max(0, -sprite.y) * 0.75 : 80;
    for (let z = 0; z <= rise; z += 12) {
      const a = p.x / HW;
      const b = (p.y + z) / HH;
      const x = (a + b) / 2;
      const y = (b - a) / 2;
      if (x < s.x || y < s.y || x > s.x + s.w || y > s.y + s.d) continue;
      if (s.x + s.y > front) [front, best] = [s.x + s.y, s.id];
      break;
    }
  }
  return best;
}
