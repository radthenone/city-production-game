// Pastwisko: ogrodzony kwadrat łąki, po którym zwierzęta chodzą, skubią trawę i odpoczywają.
import { hash } from '../world/rng';
import type { Actor, Draw, Ground, Plot, Thing } from './yard';
import { place, SIDE } from './yard';

interface Beast {
  sheet: string;
  x: number;
  y: number;
  tx: number;
  ty: number;
  dir: number;
  act: 'walk' | 'work' | 'stand';
  gone: number;
  wait: number;
}
const HERD = 4;
const EDGE = 1.6; // tyle metrów od płotu trzyma się stado
const PACE = 0.55; // m/s
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class Pasture implements Ground {
  plot: Plot | null = null;
  readonly tractor = false;
  private readonly herd: Beast[];

  constructor(readonly k: number) {
    this.herd = Array.from({ length: HERD }, (_, i) => {
      const [x, y] = [2.5 + (i % 2) * 6 + hash(i, k, 3) * 1.5, 2.5 + (i >> 1) * 5 + hash(i, k, 4) * 1.5];
      return { sheet: `cow${1 + ((i + k) % 2)}`, x, y, tx: x, ty: y, dir: Math.floor(hash(i, k, 5) * 8), act: 'work', gone: i * 0.7, wait: 2 + i * 2 };
    });
  }

  at(w: number): [number, number] {
    return place(this.k, w);
  }

  update(dt: number, plot: Plot | null): void {
    this.plot = plot;
    if (plot) for (const b of this.herd) this.move(b, dt);
  }

  private move(b: Beast, dt: number): void {
    if (b.act !== 'walk') {
      b.gone += dt * 0.35;
      if ((b.wait -= dt) > 0) return;
      const [x, y] = [rnd(EDGE, SIDE - EDGE), rnd(EDGE, SIDE - EDGE)];
      // poidło stoi przy tylnym płocie
      if (y < 3 && Math.abs(x - 9) < 2.5) return;
      [b.tx, b.ty, b.act, b.gone] = [x, y, 'walk', 0];
      return;
    }
    const [ex, ey] = [b.tx - b.x, b.ty - b.y];
    const far = Math.hypot(ex, ey);
    const step = Math.min(far, dt * PACE);
    const [nx, ny] = far ? [b.x + (ex / far) * step, b.y + (ey / far) * step] : [b.x, b.y];
    const near = this.herd.some((q) => q !== b && Math.hypot(q.x - nx, q.y - ny) < 2.1 && Math.hypot(q.x - nx, q.y - ny) < Math.hypot(q.x - b.x, q.y - b.y));
    if (far < 0.05 || near) {
      b.act = Math.random() < 0.75 ? 'work' : 'stand';
      b.wait = near ? rnd(1, 3) : rnd(6, 16);
      return;
    }
    [b.x, b.y] = [nx, ny];
    b.gone += step;
    b.dir = Math.round(Math.atan2(ey, ex) / (Math.PI / 4)) & 7;
  }

  draw(w: number, draw: Draw, things: Thing[], actor: (a: Actor) => void): void {
    const [ox, oy] = this.at(w);
    const sides = this.plot ? 2 : 1; // zamknięte pastwisko ma płot tylko z tyłu
    for (let s = 0; s < sides; s++) for (let i = 0; i < SIDE; i++) {
      const [x, y] = [ox + s * SIDE, oy + s * SIDE];
      things.push({ x0: ox + i, y0: y - 0.1, x1: ox + i + 1, y1: y, draw: () => draw('yard_fence_0', ox + i, y) });
      things.push({ x0: x - 0.1, y0: oy + i, x1: x, y1: oy + i + 1, draw: () => draw('yard_fence_1', x, oy + i) });
    }
    if (!this.plot) return;
    things.push({ x0: ox + 8, y0: oy + 0.4, x1: ox + 10, y1: oy + 1.4, draw: () => draw('yard_trough_0', ox + 8, oy + 0.4) });
    for (const b of this.herd) actor({ sheet: b.sheet, x: ox + b.x, y: oy + b.y, dir: b.dir, act: b.act, gone: b.gone, size: 0.75 });
  }
}
