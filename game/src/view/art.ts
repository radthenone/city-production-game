// Obrazki wnętrz z Blendera, podzielone na grupy, żeby telefon trzymał w pamięci tylko to, co widać.
import type { ItemKind } from '../sim/room';
import type { Product, Trade } from '../sim/config';
import { isService, type SiteType } from '../world/catalog';
import { ASSETS, sharpen, tint } from './assets';

export type Box = [layer: number, u: number, v: number, w: number, h: number, x: number, y: number];
export type Group = 'hall' | 'shop' | 'cars' | 'works' | 'farm' | 'cows' | 'leisure' | 'homes' | 'depot' | 'service' | 'press' | 'daily' | 'build' | 'mall' | 'herd' | 'meat' | 'wear' | 'stock';
export interface Sheet {
  walk: number;
  work: number;
  cols: number;
  frames: Box[];
}
interface Meta {
  sprites: Record<string, Box>;
  people: Record<string, Sheet>;
  layers: { group: Group; height: number }[];
}
const SIZE = 2048;

/** `leisure` to półki księgarni i sportu, `daily` półki z chipsami, napojami, słodyczami i kosmetykami, `build` ekspozycje i piec hali budowlanej, `homes` zestawy mebli, `herd` świnie, owce i kojce, `meat` lady i maszyny do mięsa, `wear` ubrania, buty, krosna i maszyny do szycia, `depot` i `stock` regały i palety z towarem, `service` kuchnia, stoliki i pokoje. */
const groups = (t: SiteType, shop: boolean, trade: Trade | null = null): Group[] => {
  if (t === 'farm') return ['hall', 'farm'];
  if (t === 'dairy') return ['hall', 'farm', 'cows'];
  if (t === 'ranch') return ['hall', 'farm', 'cows', 'herd'];
  if (t === 'butcher') return ['hall', 'shop', 'meat', 'depot'];
  if (t === 'fashion') return ['hall', 'shop', 'wear', 'depot'];
  if (isService(t)) return ['hall', 'shop', 'depot', 'service'];
  if (t === 'carshop') return ['hall', 'shop', 'cars', 'depot'];
  if (t === 'buildstore') return ['hall', 'shop', 'build', 'depot'];
  if (t === 'buildhall') return ['hall', 'shop', 'works', 'build', 'depot'];
  if (t === 'bookshop' || t === 'toyshop' || t === 'sportshop') return ['hall', 'shop', 'leisure', 'depot'];
  if (t === 'supermarket' && trade && !['mixed', 'food'].includes(trade)) return ['hall', 'shop', 'depot', ...(trade === 'home' ? (['homes'] as const) : trade === 'build' ? (['build'] as const) : trade === 'wear' ? (['wear'] as const) : [])];
  if (shop) return ['hall', 'shop', 'daily', 'depot', ...(t === 'store' || t === 'unit' || t === 'anchor' ? (['homes'] as const) : []), ...(t === 'supermarket' || trade === 'deli' ? (['meat'] as const) : []), ...(t === 'store' || trade === 'wear' ? (['wear'] as const) : []), ...(trade === 'books' ? (['leisure'] as const) : [])];
  return ['hall', 'works', 'depot', ...(t === 'papermill' || t === 'printer' ? (['press'] as const) : t === 'snackworks' ? (['daily'] as const) : t === 'abattoir' || t === 'meatworks' ? (['meat'] as const) : t === 'textile' || t === 'garment' ? (['wear'] as const) : [])];
};
export const groupsOf = (t: SiteType, shop: boolean, trade: Trade | null = null): Group[] => groups(t, shop, trade).flatMap((g): Group[] => (g === 'depot' ? ['depot', 'stock'] : [g]));
/**
 * Kawałek ściany. Nie każdy styl ma każdy rodzaj (rury są tylko na cegle i blasze, witryny tylko na jasnych ścianach),
 * więc brakujący zastępuje zwykła ściana albo okno.
 */
export const wallArt = (sprites: Record<string, Box>, style: string, side: 0 | 1, kind: string): Box => {
  const own = (k: string) => sprites[`wall_${style}_${side}_${k}`];
  return (own(kind) ?? own(kind === 'pipes' ? 'plain' : 'window'))!;
};

/** Regał i paleta dla towarów, które leżą w workach, beczkach albo luzem; reszta ma własne `rack_<towar>` i `pallet_<towar>`. */
const STORES: Partial<Record<Product, [rack: string, pallet: string]>> = {
  grain: ['rack', 'pallet_sack'], rye: ['rack', 'pallet_sack'], potato: ['rack_spuds', 'pallet_sack'], veg: ['rack_greens', 'pallet_greens'], rawmilk: ['rack_milk', 'pallet_milk'],
  milk: ['rack_milkbox', 'pallet_milk'], wood: ['rack_wood', 'pallet_plank'], coal: ['rack_coal', 'pallet_bag'], ore: ['rack_ore', 'pallet_bag'], steel: ['rack_steel', 'pallet_plate'], oil: ['rack_drum', 'pallet_drum'], plastic: ['rack_drum', 'pallet_drum'],
  pigs: ['rack', 'pallet_sack'], cattle: ['rack', 'pallet_sack'],
};
/** W czym leży dany towar w magazynie. */
export const storeArt = (has: (sprite: string) => boolean, kind: 'rack' | 'pallet', p: Product): string => {
  const name = STORES[p]?.[kind === 'rack' ? 0 : 1] ?? `${kind}_${p}`;
  return has(`${name}_0`) ? name : kind;
};
/** Niektóre przedmioty wyglądają inaczej w innym lokalu: w salonie i w hotelu zamiast kasy stoi biurko. */
export const skin = (kind: ItemKind, t: SiteType): string => (kind === 'checkout' && (t === 'carshop' || t === 'hotel') ? 'desk' : kind === 'car' ? 'car_sedan' : kind);

export class InsideArt {
  private readonly thumbs = new Map<string, string>();
  private readonly layers: (HTMLCanvasElement | null)[];
  private constructor(readonly meta: Meta, private readonly q: number, private readonly color: string) {
    this.layers = meta.layers.map(() => null);
  }

  static async load(color: string, half: boolean): Promise<InsideArt> {
    const r = await fetch(`${ASSETS}inside.json`);
    if (!r.ok) throw new Error(`inside.json: ${r.status}`);
    return new InsideArt((await r.json()) as Meta, half ? 0.5 : 1, color);
  }

  /** Pobiera brakujące grupy i zwalnia te, których teraz nie widać. */
  async need(groups: Group[]): Promise<void> {
    const { q } = this;
    await Promise.all(this.meta.layers.map(async ({ group, height }, i) => {
      if (!groups.includes(group)) return void (this.layers[i] = null);
      if (this.layers[i]) return;
      const r = await fetch(`${ASSETS}inside${i}.webp`);
      if (!r.ok) throw new Error(`inside${i}: ${r.status}`);
      const bmp = await createImageBitmap(await r.blob());
      const c = document.createElement('canvas');
      [c.width, c.height] = [SIZE * q, height * q];
      const g = c.getContext('2d')!;
      g.imageSmoothingQuality = 'high';
      g.drawImage(bmp, 0, 0, c.width, c.height);
      bmp.close();
      const img = g.getImageData(0, 0, c.width, c.height);
      tint(img.data, this.color);
      g.putImageData(img, 0, 0);
      this.layers[i] = c;
    }));
  }

  /** Czy obrazek istnieje i jego grupa jest teraz pobrana. */
  has = (name: string): boolean => !!this.layers[this.meta.sprites[name]?.[0] ?? -1];

  draw(g: CanvasRenderingContext2D, b: Box, x: number, y: number): void {
    const { q } = this;
    const from = this.layers[b[0]];
    if (from) g.drawImage(from, b[1] * q, b[2] * q, b[3] * q, b[4] * q, x + b[5], y + b[6], b[3], b[4]);
  }

  solid(b: Box, x: number, y: number): boolean {
    const [u, v] = [x - b[5], y - b[6]];
    const from = this.layers[b[0]];
    if (!from || u < 0 || v < 0 || u >= b[3] || v >= b[4]) return false;
    return from.getContext('2d')!.getImageData(Math.floor((b[1] + u) * this.q), Math.floor((b[2] + v) * this.q), 1, 1).data[3]! > 90;
  }

  thumb(name: string): string {
    let url = this.thumbs.get(name);
    if (!url) {
      const b = this.meta.sprites[`${name}_0`]!;
      const c = document.createElement('canvas');
      [c.width, c.height] = [168, 120];
      const g = c.getContext('2d')!;
      const k = Math.min(160 / b[3], 114 / b[4], 1);
      g.imageSmoothingQuality = 'high';
      g.setTransform(k, 0, 0, k, (168 - b[3] * k) / 2, (120 - b[4] * k) / 2);
      this.draw(g, b, -b[5], -b[6]);
      this.thumbs.set(name, (url = c.toDataURL()));
      void sharpen(`item_${name}`, this.color, url, (sharp) => this.thumbs.set(name, sharp));
    }
    return url;
  }
}
