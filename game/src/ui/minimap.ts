// Mała mapa całego świata z ramką widoku i pojazdami.
import type { MapData } from '../world/gen';
import { lateral } from '../world/highway';
import { TILE } from '../world/route';

export interface Dot {
  x: number;
  y: number;
  color: string;
  r: number;
}

export class Minimap {
  private readonly base = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D;
  private n = 1;

  constructor(private readonly canvas: HTMLCanvasElement, go: (tx: number, ty: number) => void) {
    this.ctx = canvas.getContext('2d')!;
    const move = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const u = ((e.clientX - r.left) / r.width - 0.5) * this.n;
      const v = ((e.clientY - r.top) / r.height) * this.n;
      go(v + u, v - u);
    };
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      move(e);
    });
    canvas.addEventListener('pointermove', (e) => e.buttons && move(e));
  }

  /** Pole mapy -> piksel miniatury; ten sam rzut co duża mapa. */
  private at(x: number, y: number): [number, number] {
    const { width: w, height: h } = this.canvas;
    return [((x - y) / this.n / 2 + 0.5) * w, ((x + y) / this.n / 2) * h];
  }

  load(map: MapData, town: { road: Uint8Array; built: Uint8Array }): void {
    this.n = map.n;
    const { width: w, height: h } = this.canvas;
    this.base.width = w;
    this.base.height = h;
    const g = this.base.getContext('2d')!;
    const img = g.createImageData(w, h);
    const fields = new Set(map.fields.map((f) => f.y * map.n + f.x));
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const u = (i / w - 0.5) * map.n;
      const v = (j / h) * map.n;
      const x = Math.floor(v + u);
      const y = Math.floor(v - u);
      if (x < 0 || y < 0 || x >= map.n || y >= map.n) continue;
      const q = y * map.n + x;
      let c = [138, 160, 88];
      if (map.land[q]! < 0) c = map.land[q]! < -2.5 ? [44, 92, 118] : [72, 124, 142];
      else if (map.forest[q]! > 0.4) c = [74, 108, 58];
      else if (fields.has(q)) c = [206, 182, 98];
      if (map.used[q] === 6) c = [214, 176, 78];
      if (town.built[q]) c = [178, 122, 104];
      if (map.used[q] === 3) c = [120, 74, 66];
      if (town.road[q]) c = map.street[q] ? [226, 218, 212] : [240, 236, 226];
      if (map.rail[q]) c = [58, 50, 52];
      img.data.set([...c, 255], (j * w + i) * 4);
    }
    g.putImageData(img, 0, 0);
    for (const [color, wide] of [['#7a4a12', 5], ['#f2b13c', 3]] as const) for (const l of map.high?.lines ?? []) {
      g.beginPath();
      for (let t = l.from; t <= l.to; t += 6) {
        const [lat] = lateral(l, t);
        g[t > l.from ? 'lineTo' : 'moveTo'](...this.at(l.axis ? lat : t, l.axis ? t : lat));
      }
      g.lineWidth = wide;
      g.strokeStyle = color;
      g.stroke();
    }
  }

  draw(corners: { x: number; y: number }[], dots: Dot[]): void {
    const g = this.ctx;
    const { width: w, height: h } = this.canvas;
    g.clearRect(0, 0, w, h);
    g.drawImage(this.base, 0, 0);
    for (const d of dots) {
      const [x, y] = this.at(d.x / TILE, d.y / TILE);
      g.beginPath();
      g.arc(x, y, d.r + 1.5, 0, 7);
      g.fillStyle = '#fff';
      g.fill();
      g.beginPath();
      g.arc(x, y, d.r, 0, 7);
      g.fillStyle = d.color;
      g.fill();
    }
    g.beginPath();
    corners.forEach((c, i) => g[i ? 'lineTo' : 'moveTo'](...this.at(c.x, c.y)));
    g.closePath();
    g.strokeStyle = '#fff';
    g.lineWidth = 3;
    g.stroke();
  }
}
