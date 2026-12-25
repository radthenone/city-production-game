// Co w punkcie nie działa i czego brakuje. Mapa pokazuje z tego tylko wykrzyknik, a panel pełne zdania.
import { isHub, isHq, isService } from '../world/catalog';
import { PRODUCTS, RETAIL, type Product, type Retail } from './config';
import { hasRoom } from './room';
import type { Sim } from './sim';

const list = (goods: Product[]) => goods.map((p) => PRODUCTS[p].name.toLowerCase()).join(', ');

export function troubles(sim: Sim, id: string): string[] {
  const type = sim.type(id);
  const st = sim.site(id);
  if (st.owner < 0 || isHub(type) || isHq(type)) return [];
  const { accepts, makes, recipes, pull } = sim.def(id);
  const out: string[] = [];
  const fleet = sim.state.vehicles.filter((v) => v.owner === st.owner);
  const [coming, leaving] = [fleet.filter((v) => v.to === id), fleet.filter((v) => v.from === id)];
  const lacks = (p: Product) => (st.stock[p] ?? 0) < 0.1;
  /** Czy ktoś w ogóle ma to tu wozić. */
  const served = (p: Product) => coming.some((v) => (v.want ? v.want === p : v.product === p || sim.goodsOf(v.from, v.owner).includes(p)));

  if (hasRoom(type) && sim.staff(id) === 0) out.push('Nie ma tu ani jednego pracownika.');
  if (pull && !recipes) {
    const { shelves } = sim.stats(id);
    const blocked = accepts.filter((p) => !lacks(p) && !(shelves[p as Retail]! > 0));
    if (blocked.length) out.push(`Towar leży na zapleczu, bo nie ma półki albo nie da się do niej dojść: ${list(blocked)}.`);
    const empty = accepts.filter((p) => p in RETAIL && shelves[p as Retail]! > 0 && lacks(p));
    if (!coming.length) out.push('Nikt tu nie wozi towaru.');
    else if (empty.length === accepts.length) out.push('Półki są puste, dostawa jeszcze nie dojechała.');
    else {
      const late = empty.filter(served);
      if (late.length) out.push(`Skończył się towar, dostawy nie nadążają: ${list(late)}.`);
    }
  } else {
    if (type === 'packer') {
      if (!coming.length) out.push('Nikt tu nie wozi towaru.');
    } else {
      const missing = accepts.filter(lacks);
      const none = missing.filter((p) => !served(p));
      const late = missing.filter(served);
      if (none.length) out.push(`Brakuje surowca i nikt go nie wozi: ${list(none)}.`);
      if (late.length && st.running < 0.12) out.push(`Czeka na dostawę: ${list(late)}.`);
    }
    if (pull && !Object.values(sim.stats(id).shelves).some((n) => n! > 0)) out.push(isService(type) ? 'Goście nie mają gdzie usiąść ani spać: dokup stoliki albo pokoje.' : 'Klienci nie mają czego oglądać: dokup ekspozycję do tego, co tu powstaje.');
    if (recipes && type !== 'packer' && !isService(type)) for (const p of makes!) if ((st.stock[p] ?? 0) >= sim.capacity(id, p) - 0.5) out.push(`${leaving.length ? 'Magazyn pełny, pojazdy nie nadążają' : 'Magazyn pełny, nikt nie odbiera towaru'}: ${list([p])}.`);
    const raw = accepts.filter((p) => type === 'packer' && (st.stock[p] ?? 0) >= sim.capacity(id, p) - 0.5);
    if (raw.length) out.push(`Magazyn pełny: ${list(raw)}. Wyślij stąd więcej aut albo rozbuduj punkt.`);
  }
  const idle = leaving.filter((v) => !sim.hasWork(v)).length;
  if (idle) out.push(idle === 1 ? 'Jeden pojazd nie ma stąd czego wozić. Zmień mu przydział.' : `Pojazdy bez towaru do wożenia: ${idle}. Zmień im przydział.`);
  return out;
}
