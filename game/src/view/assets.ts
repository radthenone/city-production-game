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

/** Miniatury do paneli, wycięte z atlasu: zakłady, sklepy i pojazdy, w kolorze wybranej firmy. */
export class Thumbs {
  private readonly raw = new Map<string, HTMLCanvasElement>();
  private readonly done = new Map<string, string>();

  constructor(atlas: Atlas, images: Images) {
    const q = images.atlas[0]!.width / atlas.size;
    const cut = (name: string, w: number, h: number, box: readonly number[], fill: number) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d', { willReadFrequently: true })!;
      const [layer, u, v, bw, bh] = box as [number, number, number, number, number];
      const k = Math.min((w * fill) / bw, (h * fill) / bh);
      g.imageSmoothingQuality = 'high';
      g.drawImage(images.atlas[layer]!, u * q, v * q, bw * q, bh * q, (w - bw * k) / 2, (h - bh * k) / 2, bw * k, bh * k);
      this.raw.set(name, c);
    };
    for (const s of [...Object.keys(FOOT).filter((t) => t !== 'kiosk'), ...Array.from({ length: KIOSKS }, (_, i) => `kiosk${i + 1}`), 'hq1', 'hq2', 'hq4', 'hq5', 'billboard', 'metro', 'stop', 'rise33', 'rise22']) {
      const sp = atlas.sprites[`${s}_0`];
      if (sp) cut(s, 480, 240, sp.box, 0.94);
    }
    for (const [name, s] of Object.entries(atlas.sheets)) if (/^(truck|semi|auto|own|bus$|tram$)/.test(name)) cut(name, 180, 90, s.frames[0]!, /^auto/.test(name) ? 0.8 : 0.94);
    // ciągnik razem z naczepą, ustawioną 7,6 m za nim
    const [cab, trailer] = [atlas.sheets.semi?.frames[0], atlas.sheets.trailer?.frames[0]];
    const both = this.raw.get('semi')?.getContext('2d');
    if (!cab || !trailer || !both) return;
    const [dx, dy] = [(-7.6 / 12) * 96, (-7.6 / 12) * 48];
    const [x0, y0] = [Math.min(cab[5], trailer[5] + dx), Math.min(cab[6], trailer[6] + dy)];
    const w = Math.max(cab[5] + cab[3], trailer[5] + dx + trailer[3]) - x0;
    const h = Math.max(cab[6] + cab[4], trailer[6] + dy + trailer[4]) - y0;
    const k = Math.min(172 / w, 86 / h);
    both.clearRect(0, 0, 180, 90);
    for (const [f, ox, oy] of [[trailer, dx, dy], [cab, 0, 0]] as const) {
      both.drawImage(images.atlas[f[0]]!, f[1] * q, f[2] * q, f[3] * q, f[4] * q, (180 - w * k) / 2 + (f[5] + ox - x0) * k, (90 - h * k) / 2 + (f[6] + oy - y0) * k, f[3] * k, f[4] * k);
    }
  }

  get(name: string, color = '#8b9298'): string {
    const key = name + color;
    const had = this.done.get(key);
    if (had !== undefined) return had;
    const src = this.raw.get(name);
    if (!src) return '';
    const { width: w, height: h } = src;
    const img = src.getContext('2d')!.getImageData(0, 0, w, h);
    tint(img.data, color);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d')!;
    g.putImageData(img, 0, 0);
    const site = w > 200;
    if (site) {
      g.globalCompositeOperation = 'destination-over';
      g.fillStyle = '#7d9159';
      g.fillRect(0, 0, w, h);
    }
    const url = c.toDataURL(site ? 'image/jpeg' : 'image/png', 0.88);
    this.done.set(key, url);
    return url;
  }
}
