// Kamera mapy: przeciąganie, kółko, szczypanie, klawisze i płynny dojazd do celu.
export interface MapPoint {
  x: number;
  y: number;
}
const MIN = 0.075;
const MAX = 1.3;

export class MapCamera {
  x = 0;
  y = 0;
  zoom = 0.6; // piksele CSS na piksel świata
  /** Środek widoku przesunięty, gdy panel zasłania część ekranu (piksele CSS). */
  inset = { x: 0, y: 0 };
  private wanted = 0.6;
  private anchor: MapPoint | null = null; // punkt ekranu, który ma zostać w miejscu
  private goal: MapPoint | null = null;
  private readonly keys = new Set<string>();
  private readonly touches = new Map<number, MapPoint>();
  private moved = 0;

  constructor(private readonly el: HTMLElement, private readonly limit: () => { x0: number; y0: number; x1: number; y1: number }, click: (x: number, y: number) => void) {
    el.addEventListener('pointerdown', (e) => {
      el.setPointerCapture(e.pointerId);
      if (!this.touches.size) this.moved = 0;
      this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    el.addEventListener('pointermove', (e) => {
      const p = this.touches.get(e.pointerId);
      if (!p) return;
      const others = [...this.touches.entries()].filter(([id]) => id !== e.pointerId).map(([, q]) => q);
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      this.moved += Math.hypot(dx, dy);
      if (others.length) {
        const o = others[0]!;
        const k = Math.hypot(e.clientX - o.x, e.clientY - o.y) / Math.max(1, Math.hypot(p.x - o.x, p.y - o.y));
        this.zoomAt((e.clientX + o.x) / 2, (e.clientY + o.y) / 2, this.zoom * k);
        this.wanted = this.zoom;
        this.pan(dx / 2, dy / 2);
      } else if (this.moved > 5) this.pan(dx, dy);
      this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    const up = (e: PointerEvent) => {
      const had = this.touches.delete(e.pointerId);
      if (had && !this.touches.size && this.moved <= 5 && e.type === 'pointerup' && e.button === 0) click(e.clientX, e.clientY);
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      const d = Math.max(-120, Math.min(120, e.deltaMode ? e.deltaY * 30 : e.deltaY));
      this.wanted = Math.min(MAX, Math.max(MIN, this.wanted * Math.exp(-d * 0.0022)));
      this.anchor = { x: e.clientX, y: e.clientY };
      this.goal = null;
    }, { passive: false });
    addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.ctrlKey || e.metaKey) return;
      this.keys.add(e.code);
      if (e.code === 'Equal' || e.code === 'NumpadAdd') this.step(1.35);
      if (e.code === 'Minus' || e.code === 'NumpadSubtract') this.step(1 / 1.35);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }

  step(k: number): void {
    this.wanted = Math.min(MAX, Math.max(MIN, this.wanted * k));
    this.anchor = null;
  }

  private pan(dx: number, dy: number): void {
    this.goal = null;
    this.x -= dx / this.zoom;
    this.y -= dy / this.zoom;
  }

  private zoomAt(sx: number, sy: number, z: number): void {
    const a = this.toWorld(sx, sy);
    this.zoom = Math.min(MAX, Math.max(MIN, z));
    const b = this.toWorld(sx, sy);
    this.x += a.x - b.x;
    this.y += a.y - b.y;
  }

  toWorld(sx: number, sy: number): MapPoint {
    return { x: this.x + (sx - this.el.clientWidth / 2) / this.zoom, y: this.y + (sy - this.el.clientHeight / 2) / this.zoom };
  }

  toScreen(x: number, y: number): MapPoint {
    return { x: (x - this.x) * this.zoom + this.el.clientWidth / 2, y: (y - this.y) * this.zoom + this.el.clientHeight / 2 };
  }

  focus(x: number, y: number, zoom?: number): void {
    this.goal = { x, y };
    this.anchor = null;
    if (zoom) this.wanted = Math.min(MAX, Math.max(MIN, zoom));
  }

  jump(x: number, y: number, zoom: number): void {
    this.goal = this.anchor = null;
    [this.x, this.y, this.zoom, this.wanted] = [x, y, zoom, zoom];
  }

  update(dt: number): void {
    const k = 1 - Math.exp(-dt * 11);
    if (Math.abs(this.wanted / this.zoom - 1) > 0.0005) {
      const c = this.anchor ?? { x: this.el.clientWidth / 2, y: this.el.clientHeight / 2 };
      this.zoomAt(c.x, c.y, this.zoom * (this.wanted / this.zoom) ** k);
    }
    if (this.goal) {
      const q = 1 - Math.exp(-dt * 6);
      this.x += (this.goal.x + this.inset.x / this.zoom - this.x) * q;
      this.y += (this.goal.y + this.inset.y / this.zoom - this.y) * q;
    }
    const has = (...c: string[]) => c.some((q) => this.keys.has(q));
    const v = 900 * dt;
    const dx = (has('ArrowRight', 'KeyD') ? 1 : 0) - (has('ArrowLeft', 'KeyA') ? 1 : 0);
    const dy = (has('ArrowDown', 'KeyS') ? 1 : 0) - (has('ArrowUp', 'KeyW') ? 1 : 0);
    if (dx || dy) this.pan(-dx * v, -dy * v);
    const l = this.limit();
    this.x = Math.min(l.x1, Math.max(l.x0, this.x));
    this.y = Math.min(l.y1, Math.max(l.y0, this.y));
  }
}
