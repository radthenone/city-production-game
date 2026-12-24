// Atlas obrazków z Blendera (blender/sprites/pack.py).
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

export async function loadAssets(progress: (part: number) => void): Promise<{ atlas: Atlas; images: Images }> {
  const get = async (name: string) => {
    const r = await fetch(ASSETS + name);
    if (!r.ok) throw new Error(`${name}: ${r.status}`);
    return r;
  };
  const atlas = (await (await get('atlas.json')).json()) as Atlas;
  const total = atlas.layers + atlas.shadowLayers + 1;
  let done = 0;
  // telefony dostają atlasy w połowie rozmiaru, żeby zmieściły się w pamięci
  const half = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900;
  const image = async (name: string, premultiplyAlpha: PremultiplyAlpha) => {
    const small = half && name.startsWith('atlas') ? { resizeWidth: atlas.size / 2, resizeHeight: atlas.size / 2, resizeQuality: 'high' as const } : {};
    const bmp = await createImageBitmap(await (await get(name)).blob(), { premultiplyAlpha, colorSpaceConversion: 'none', ...small });
    progress(++done / total);
    return bmp;
  };
  const many = (prefix: string, n: number, p: PremultiplyAlpha) => Promise.all(Array.from({ length: n }, (_, i) => image(`${prefix}${i}.webp`, p)));
  const [a, shadow, ground] = await Promise.all([many('atlas', atlas.layers, 'premultiply'), many('shadow', atlas.shadowLayers, 'none'), image('ground.webp', 'none')]);
  return { atlas, images: { atlas: a, shadow, ground } };
}

/** Miniatury do paneli, wycięte z atlasu: zakłady, stacja, pojazdy i widok miast. */
export function makeThumbs(atlas: Atlas, images: Images): Record<string, string> {
  const out: Record<string, string> = {};
  const q = images.atlas[0]!.width / atlas.size;
  const draw = (name: string, w: number, h: number, box: readonly number[], fill: number, bg: string | null) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d')!;
    if (bg) {
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);
    }
    const [layer, u, v, bw, bh] = box as [number, number, number, number, number];
    const k = Math.min((w * fill) / bw, (h * fill) / bh);
    g.imageSmoothingQuality = 'high';
    g.drawImage(images.atlas[layer]!, u * q, v * q, bw * q, bh * q, (w - bw * k) / 2, (h - bh * k) / 2, bw * k, bh * k);
    out[name] = c.toDataURL(bg ? 'image/jpeg' : 'image/png', 0.88);
  };
  const sites = ['farm', 'mill', 'sawmill', 'furniture', 'coal', 'iron', 'steel', 'tools', 'store', 'port', 'station'];
  for (const s of sites) if (atlas.sprites[`${s}_0`]) draw(s, 640, 320, atlas.sprites[`${s}_0`]!.box, 0.96, '#7d9159');
  for (const [name, s] of Object.entries(atlas.sheets)) if (/^(truck|loco)/.test(name)) draw(name, 180, 90, s.frames[0]!, 0.94, null);
  return out;
}
