// Pojazdy gracza na mapie i trafianie kliknięciem w pojazd albo zakład.
import { VEHICLES, type Product } from '../sim/config';
import type { Sim } from '../sim/sim';
import { TILE } from '../world/route';
import type { Atlas } from './assets';
import { HH, HW } from './gl';
import { List, px, py, tint, type Scene } from './scene';

const WAGON: Record<Product, string> = {
  milk: 'wagon_van', oil: 'wagon_tank', plastic: 'wagon_van', tv: 'wagon_van', car: 'wagon_open', grain: 'wagon_hopper', coal: 'wagon_hopper', ore: 'wagon_hopper', wood: 'wagon_open', steel: 'wagon_open', bread: 'wagon_van', furniture: 'wagon_van', tools: 'wagon_van',
};

/** Dopisuje pojazdy do listy obrazków i zwraca miejsca, z których leci para parowozów. */
export function drawVehicles(sim: Sim, atlas: Atlas, scene: Scene, list: List): { x: number; y: number }[] {
  const steam: { x: number; y: number }[] = [];
  for (const v of sim.state.vehicles) {
    const def = VEHICLES[v.kind];
    const loco = atlas.sheets[v.kind];
    if (!loco) continue;
    const path = sim.path(v);
    const p = path.at(v.s);
    scene.frame(loco, list, p.x, p.y, p.heading, 1, undefined, 0, def.rail ? null : tint(sim.company(v.owner).color)); // pociągi są ogólnokrajowe
    if (v.kind === 'loco_steam' && v.moving) steam.push({ x: p.x + Math.cos(p.heading) * 4, y: p.y + Math.sin(p.heading) * 4 });
    const wagon = atlas.sheets[WAGON[v.product]];
    if (!def.wagons || !wagon) continue;
    let back = (loco.length ?? 12) / 2 + 0.6;
    for (let i = 0; i < def.wagons; i++) {
      const len = wagon.length ?? 7;
      const q = path.at(v.s - back - len / 2);
      scene.frame(wagon, list, q.x, q.y, q.heading);
      back += len + 0.6;
    }
  }
  return steam;
}

export function pickVehicle(sim: Sim, p: { x: number; y: number }, zoom: number): number | null {
  let best: number | null = null;
  let near = Math.max(38, 16 / zoom);
  for (const v of sim.state.vehicles) {
    const parts = VEHICLES[v.kind].wagons + 1;
    for (let i = 0; i < parts; i++) {
      const q = sim.pose(v, i * 9);
      const d = Math.hypot(px(q.x / TILE, q.y / TILE) - p.x, py(q.x / TILE, q.y / TILE) - 12 - p.y);
      if (d < near) [near, best] = [d, v.id];
    }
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
