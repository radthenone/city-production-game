// Wjazdy na place zakładów i sklepów: gdzie są i po której stronie bramy można stanąć.
import type { SiteType } from '../world/catalog';
import type { Place } from '../world/gen';

/** Pas postojowy w metrach od frontu działki i ściana, z której wychodzą ludzie; musi się zgadzać z `driveway` w Blenderze. */
export const LANES: Partial<Record<SiteType, { lane: number; wall: number }>> = {
  farm: { lane: 14.5, wall: 18.5 }, dairy: { lane: 16, wall: 19 }, mill: { lane: 4.6, wall: 9 }, packer: { lane: 4.4, wall: 10.5 }, sawmill: { lane: 4.6, wall: 9 },
  furniture: { lane: 4.6, wall: 13 }, coal: { lane: 4.6, wall: 12 }, iron: { lane: 4.6, wall: 12 }, steel: { lane: 4.6, wall: 13 }, tools: { lane: 4.6, wall: 14 },
  oil: { lane: 4.6, wall: 10 }, chem: { lane: 4.6, wall: 12 }, electro: { lane: 4.6, wall: 8 }, carplant: { lane: 4.6, wall: 9 },
  papermill: { lane: 4.6, wall: 13 }, printer: { lane: 4.6, wall: 8.4 }, sportworks: { lane: 4.6, wall: 9 }, snackworks: { lane: 4.6, wall: 11 }, buildhall: { lane: 4.6, wall: 12.6 }, ranch: { lane: 16, wall: 19 }, abattoir: { lane: 4.6, wall: 11 }, meatworks: { lane: 4.6, wall: 11 }, textile: { lane: 4.6, wall: 11 }, garment: { lane: 4.6, wall: 11 },
  supermarket: { lane: 7.4, wall: 11.5 }, carshop: { lane: 6.8, wall: 9.4 }, mall: { lane: 7.4, wall: 12 },
};

/** Działka z placem ma wjazd tylko od frontu; sklep przy bocznej albo tylnej ulicy przyjmuje towar z jezdni. */
export function hasLot(p: Pick<Place, 'type' | 'x' | 'y' | 'w' | 'd' | 'turn' | 'gate'>): boolean {
  const [x, y] = p.turn ? [p.x + p.w, p.y + (p.d >> 1)] : [p.x + (p.w >> 1), p.y + p.d];
  return !!LANES[p.type as SiteType] && p.gate[0] === x && p.gate[1] === y;
}

/** Strony, po których można stanąć: −1 w lewo od bramy, 1 w prawo (patrząc z drogi). */
export function sides(width: number, gate: number): (-1 | 1)[] {
  const [l, r] = [gate >= 15, width - gate >= 15];
  return l && r ? [-1, 1] : l ? [-1] : [1];
}
