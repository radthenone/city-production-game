// Co widać na każdej półce sklepu: ile jeszcze zostało i jaki towar akurat na niej leży.
// To tylko obraz. Łączne zapełnienie zawsze goni prawdziwy zapas sklepu, a klienci i obsługa przesuwają je między półkami.
import type { Product } from '../sim/config';
import { isShelf, type Room } from '../sim/room';
import type { Sim } from '../sim/sim';

/** Stan półki: 0 pusta, 1 przebrana, 2 pełna. */
type Level = 0 | 1 | 2;
/** Która ekspozycja pokazuje daną formę mebla z projektów. */
const FORM_LOOK: Partial<Record<Product, Record<string, string>>> = { furniture: { chair: '~chairs', table: '~table', bed: '~bed', wardrobe: '~wardrobe', sofa: '' } };

export class Shelves {
  private readonly level = new Map<number, Level>();
  private readonly look = new Map<number, string>();
  private groups: { p: Product; list: number[]; wait: number }[] = [];

  /** `sets` to dopiski do nazw wszystkich zestawów danej półki. */
  constructor(private readonly sim: Sim, private readonly id: string, private readonly sets: (p: Product) => string[], private readonly rnd: () => number = Math.random) {}

  load(room: Room): void {
    this.level.clear();
    this.look.clear();
    this.groups = [];
    room.items.forEach((i, k) => {
      if (!isShelf(i.kind)) return;
      const g = this.groups.find((q) => q.p === i.kind);
      if (g) g.list.push(k);
      else this.groups.push({ p: i.kind, list: [k], wait: this.rnd() * 4 });
    });
    for (const g of this.groups) {
      const all = this.goal(g);
      g.list.forEach((k, n) => {
        this.level.set(k, Math.min(2, Math.floor(all / g.list.length) + (n < all % g.list.length ? 1 : 0)) as Level);
        this.swap(g.p, k);
      });
    }
  }

  part(k: number): Level {
    return this.level.get(k) ?? 2;
  }

  /** Dopisek do nazwy obrazka, na przykład `~b`. */
  set(k: number): string {
    return this.look.get(k) ?? '';
  }

  /** Klient zdjął towar z półki. */
  take(k: number): void {
    const now = this.level.get(k);
    if (now) this.level.set(k, (now - 1) as Level);
  }

  /** Obsługa doniosła towar: na pustej półce może pojawić się coś innego. */
  put(k: number): void {
    const g = this.groups.find((q) => q.list.includes(k));
    if (!g || !this.goal(g)) return;
    if (!this.level.get(k)) this.swap(g.p, k);
    this.level.set(k, 2);
  }

  update(dt: number): void {
    for (const g of this.groups) {
      const goal = this.goal(g);
      const sum = g.list.reduce((a, k) => a + this.level.get(k)!, 0);
      if (sum > goal) {
        const some = g.list.filter((k) => this.level.get(k));
        this.take(some[Math.floor(this.rnd() * some.length)]!);
      } else if (sum < goal && (g.wait -= dt) <= 0) {
        g.wait = 3 + this.rnd() * 5;
        const k = [...g.list].sort((a, b) => this.level.get(a)! - this.level.get(b)!)[0]!;
        if (!this.level.get(k)) this.swap(g.p, k);
        this.level.set(k, Math.min(2, this.level.get(k)! + Math.min(2, goal - sum)) as Level);
      }
    }
  }

  /** Ile połówek półek powinno być zajętych przy obecnym zapasie. */
  private goal({ p, list }: { p: Product; list: number[] }): number {
    const part = (this.sim.site(this.id).stock[p] ?? 0) / Math.max(1, this.sim.capacity(this.id, p));
    return part < 0.004 ? 0 : Math.max(1, Math.min(2 * list.length, Math.round(part * 3 * list.length)));
  }

  /** Inny zestaw niż poprzednio; gdy sklep ma projekty mebli, stoją te formy, które są w zapasie. */
  private swap(p: Product, k: number): void {
    const forms = FORM_LOOK[p];
    let sets = this.sets(p);
    if (forms) {
      const { owner } = this.sim.site(this.id);
      const kinds = this.sim.kindsAt(this.id, p).filter(([, q]) => q > 0.05).map(([m]) => this.sim.design(owner, m)?.form);
      if (kinds.length && kinds.every((f) => f !== undefined)) sets = kinds.map((f) => forms[f!] ?? '');
    }
    const other = sets.filter((q) => q !== this.look.get(k));
    const list = other.length ? other : sets;
    this.look.set(k, list[Math.floor(this.rnd() * list.length)] ?? '');
  }
}
