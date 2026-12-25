// Pasaż centrum handlowego na całym ekranie: przesuwanie, wybór lokalu i wejście do własnego sklepu.
import type { Trade } from '../sim/config';
import type { Sim } from '../sim/sim';
import { small } from '../view/assets';
import { groupsOf, InsideArt, type Group } from '../view/art';
import { Passage } from '../view/passage';
import { $ } from './parts';

/** Sprzęt w pasażu ma neutralny kolor, bo stoją tu obok siebie sklepy różnych firm. */
const NEUTRAL = '#5c6b73';

export class Mall {
  /** Centrum, w którym jesteśmy; null = widać mapę. */
  id: string | null = null;
  selected: string | null = null;
  private art: InsideArt | null = null;
  private view: Passage | null = null;
  private loading = 0;
  private sim: Sim | null = null;
  private goods = '';
  private readonly canvas = $('mallView') as HTMLCanvasElement;
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private moved = 0;

  constructor(private readonly on: { pick: (unit: string | null) => void; closed: () => void }) {
    $('mall').addEventListener('click', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-mall]');
      if (!el) return;
      const { clientWidth: w, clientHeight: h } = this.canvas;
      if (el.dataset.mall === 'exit') this.close();
      else if (el.dataset.mall === 'fit') this.view?.fit();
      else this.view?.scale(Number(el.dataset.a), w / 2, h / 2);
    });
    this.pointer();
  }

  async open(sim: Sim, id: string, title: string): Promise<void> {
    this.id = id;
    this.view = null;
    this.selected = null;
    document.body.classList.add('strolling');
    $('mall').hidden = false;
    $('mallTitle').textContent = title;
    $('mallWait').hidden = false;
    $('mallWait').textContent = 'Wchodzę do pasażu';
    const run = ++this.loading;
    try {
      this.art ??= await InsideArt.load(NEUTRAL, small());
      await this.art.need(this.groups(sim, id));
    } catch {
      if (run === this.loading) $('mallWait').textContent = 'Nie udało się pobrać obrazków pasażu. Sprawdź połączenie i wejdź jeszcze raz.';
      return;
    }
    if (run !== this.loading) return;
    this.view = new Passage(this.canvas, this.art, sim, sim.map.places.filter((p) => p.host === id));
    this.sim = sim;
    this.goods = this.trades(sim, id).join();
    $('mallWait').hidden = true;
  }

  /** Branże otwartych lokali. */
  private trades(sim: Sim, id: string): Trade[] {
    return sim.map.places.filter((p) => p.host === id && sim.site(p.id).owner >= 0).map((p) => sim.site(p.id).trade!);
  }

  /** Pasaż i półki tych branż, które ktoś tu prowadzi. */
  private groups(sim: Sim, id: string): Group[] {
    return ['hall', 'shop', 'mall', ...this.trades(sim, id).flatMap((t) => groupsOf('unit', true, t)).filter((g) => g !== 'depot' && g !== 'stock')];
  }

  close(): void {
    if (!this.id) return;
    this.id = this.selected = this.view = this.art = null; // obrazki pasażu zwalniają pamięć telefonu
    this.loading++;
    document.body.classList.remove('strolling');
    $('mall').hidden = true;
    this.on.closed();
  }

  /** Zaznaczony lokal; panel zajmuje część ekranu, więc środek kadru się przesuwa. */
  select(unit: string | null): void {
    if (unit === this.selected) return;
    this.selected = unit;
    if (!this.view) return;
    this.view.inset = !unit ? { x: 0, y: 0 } : innerWidth > 760 ? { x: 185, y: 0 } : { x: 0, y: innerHeight * 0.25 };
    if (unit) this.view.focus(unit);
    else this.view.fit();
  }

  draw(dt: number, real: number): void {
    if (this.view && this.id && this.goods !== this.trades(this.sim!, this.id).join()) {
      // ktoś kupił lokal albo zmienił branżę: dochodzą nowe półki
      this.goods = this.trades(this.sim!, this.id).join();
      void this.art!.need(this.groups(this.sim!, this.id)).catch(() => undefined);
    }
    this.view?.update(dt, real);
    this.view?.draw(this.selected);
  }

  private pointer(): void {
    const c = this.canvas;
    const at = (e: PointerEvent) => {
      const r = c.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      this.pointers.set(e.pointerId, at(e));
      if (this.pointers.size === 1) this.moved = 0;
    });
    c.addEventListener('pointermove', (e) => {
      const old = this.pointers.get(e.pointerId);
      if (!old || !this.view) return;
      const p = at(e);
      this.moved += Math.hypot(p.x - old.x, p.y - old.y);
      if (this.pointers.size === 2) {
        const other = [...this.pointers].find(([k]) => k !== e.pointerId)![1];
        this.view.scale(Math.hypot(p.x - other.x, p.y - other.y) / Math.max(1, Math.hypot(old.x - other.x, old.y - other.y)), (p.x + other.x) / 2, (p.y + other.y) / 2);
        this.view.pan((p.x - old.x) / 2, (p.y - old.y) / 2);
      } else if (this.moved > 6) this.view.pan(p.x - old.x, p.y - old.y);
      this.pointers.set(e.pointerId, p);
    });
    const up = (e: PointerEvent) => {
      if (!this.pointers.delete(e.pointerId) || e.type === 'pointercancel' || this.pointers.size || this.moved > 6 || !this.view) return;
      const p = at(e);
      this.on.pick(this.view.pick(p.x, p.y));
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      const p = at(e as unknown as PointerEvent);
      this.view?.scale(Math.exp(-e.deltaY * 0.0014), p.x, p.y);
    }, { passive: false });
  }
}
