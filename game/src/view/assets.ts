// Atlas obrazków z Blendera (blender/sprites/pack.py).
import { FOOT, KIOSKS } from '../world/catalog';

export const ASSETS = `${import.meta.env.BASE_URL}assets/`;

export type Box = [layer: number, u: number, v: number, w: number, h: number];
export interface Sprite {
  box: Box;
  x: number; // lewy górny róg względem tylnego narożnika działki, w pikselach świata
  y: number;
  w: number; // obrys w polach
  d: number;
}
export interface Sheet {
  frames: [layer: number, u: number, v: number, w: number, h: number, x: number, y: number][];
  dirs: number;
  length?: number;
  phases?: number;
  looks?: number;
}
export interface Atlas {
  sprites: Record<string, Sprite>;
  sheets: Record<string, Sheet>;
  shadows: Record<string, [layer: number, u: number, v: number, w: number, h: number, x: number, y: number, scale: number]>;
  layers: number;
  shadowLayers: number;
  size: number;
}
export interface Images {
  atlas: ImageBitmap[];
  shadow: ImageBitmap[];
  ground: ImageBitmap;
}

/** Telefony dostają atlasy w połowie rozmiaru, żeby zmieściły się w pamięci. */
export const small = (): boolean => matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;

export async function loadAssets(progress: (part: number) => void): Promise<{ atlas: Atlas; images: Images }> {
  const get = async (name: string) => {
    const r = await fetch(ASSETS + name);
    if (!r.ok) throw new Error(`${name}: ${r.status}`);
    return r;
  };
  const atlas = (await (await get('atlas.json')).json()) as Atlas;
  const total = atlas.layers + atlas.shadowLayers + 1;
  let done = 0;
  const half = small();
  const image = async (name: string, premultiplyAlpha: PremultiplyAlpha) => {
    const size = half && name.startsWith('atlas') ? { resizeWidth: atlas.size / 2, resizeHeight: atlas.size / 2, resizeQuality: 'high' as const } : {};
    const bmp = await createImageBitmap(await (await get(name)).blob(), { premultiplyAlpha, colorSpaceConversion: 'none', ...size });
    progress(++done / total);
    return bmp;
  };
  const many = (prefix: string, n: number, p: PremultiplyAlpha) => Promise.all(Array.from({ length: n }, (_, i) => image(`${prefix}${i}.webp`, p)));
  const [a, shadow, ground] = await Promise.all([many('atlas', atlas.layers, 'premultiply'), many('shadow', atlas.shadowLayers, 'none'), image('ground.webp', 'none')]);
  return { atlas, images: { atlas: a, shadow, ground } };
}

/** Purpura z Blendera względem najjaśniejszej składowej. */
const KEY = [0.95, 0.476, 1];

/** Maluje purpurę na kolor firmy: to samo co w shaderze (gl.ts), tylko na gotowych pikselach. */
export function tint(d: Uint8ClampedArray, color: string): void {
  const t = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255);
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 1]! >= d[i]! || d[i + 1]! >= d[i + 2]!) continue;
    const top = Math.max(d[i]!, d[i + 2]!);
    const k = Math.min(1, Math.max(0, (Math.min(d[i]!, d[i + 2]!) - d[i + 1]!) / Math.max(top, 3) / 0.476));
    if (k > 0) for (let j = 0; j < 3; j++) d[i + j] = d[i + j]! + k * top * (t[j]! * 1.15 - KEY[j]!);
  }
}

/** Duże obrazki do okien gry, osobno renderowane w Blenderze (`--icons`). */
export const iconUrl = (name: string) => `${ASSETS}icons/${name}.webp`;

/**
 * Pobiera duży obrazek i maluje go na kolor firmy. Gdy jest gotowy, podmienia nim zastępczy
 * wszędzie, gdzie ten już stoi na stronie; bez sieci zostaje zastępczy.
 */
export async function sharpen(name: string, color: string, low: string, ready: (url: string) => void, back?: string): Promise<void> {
  try {
    const r = await fetch(iconUrl(name));
    if (!r.ok) return;
    const bmp = await createImageBitmap(await r.blob());
    const c = document.createElement('canvas');
    [c.width, c.height] = [bmp.width, bmp.height];
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(bmp, 0, 0);
    bmp.close();
    const img = g.getImageData(0, 0, c.width, c.height);
    tint(img.data, color);
    g.putImageData(img, 0, 0);
    if (back) {
      g.globalCompositeOperation = 'destination-over';
      g.fillStyle = back;
      g.fillRect(0, 0, c.width, c.height);
    }
    const url = c.toDataURL('image/webp', 0.92);
    ready(url);
    for (const el of document.images) if (el.getAttribute('src') === low) el.src = url;
  } catch {
    // zostaje obrazek zastępczy z atlasu
  }
}

const GRASS = '#7d9159';
/** Pojazdy; reszta to budynki, pokazywane na trawie. */
const WHEELS = /^(truck|semi|auto|own|bus$|tram$)/;

/** Miniatury zakładów, sklepów i pojazdów do paneli: od razu wycięte z atlasu, po chwili ostre. */
export class Thumbs {
  private readonly raw = new Map<string, HTMLCanvasElement>();
  private readonly done = new Map<string, string>();

  constructor(atlas: Atlas, images: Images) {
    const q = images.atlas[0]!.width / atlas.size;
    const [w, h] = [240, 120];
    const cut = (name: string, box: readonly number[]) => {
      const c = document.createElement('canvas');
      [c.width, c.height] = [w, h];
      const g = c.getContext('2d', { willReadFrequently: true })!;
      const [layer, u, v, bw, bh] = box as [number, number, number, number, number];
      const k = Math.min((w * 0.9) / bw, (h * 0.9) / bh);
      g.imageSmoothingQuality = 'high';
      g.drawImage(images.atlas[layer]!, u * q, v * q, bw * q, bh * q, (w - bw * k) / 2, (h - bh * k) / 2, bw * k, bh * k);
      this.raw.set(name, c);
    };
    for (const s of [...Object.keys(FOOT).filter((t) => t !== 'kiosk'), ...Array.from({ length: KIOSKS }, (_, i) => `kiosk${i + 1}`), 'galeria', 'hq1', 'hq2', 'hq4', 'hq5', 'billboard', 'metro', 'stop', 'rise33', 'rise22']) {
      const sp = atlas.sprites[`${s}_0`];
      if (sp) cut(s, sp.box);
    }
    for (const [name, s] of Object.entries(atlas.sheets)) if (WHEELS.test(name)) cut(name, s.frames[0]!);
  }

  get(name: string, color = '#8b9298'): string {
    const key = name + color;
    const had = this.done.get(key);
    if (had !== undefined) return had;
    const src = this.raw.get(name);
    if (!src) {
      // formy z projektów nie leżą w atlasie: do czasu pobrania stoi pusty obrazek, inny dla każdej nazwy, żeby było co podmienić
      const empty = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160"><!--${key}--></svg>`)}`;
      this.done.set(key, empty);
      void sharpen(name, color, empty, (url) => this.done.set(key, url));
      return empty;
    }
    const { width: w, height: h } = src;
    const img = src.getContext('2d')!.getImageData(0, 0, w, h);
    tint(img.data, color);
    const c = document.createElement('canvas');
    [c.width, c.height] = [w, h];
    const g = c.getContext('2d')!;
    g.putImageData(img, 0, 0);
    const back = WHEELS.test(name) ? undefined : GRASS;
    if (back) {
      g.globalCompositeOperation = 'destination-over';
      g.fillStyle = back;
      g.fillRect(0, 0, w, h);
    }
    const low = c.toDataURL();
    this.done.set(key, low);
    void sharpen(name, color, low, (url) => this.done.set(key, url), back);
    return low;
  }
}
