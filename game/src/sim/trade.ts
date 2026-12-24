// Handel zagraniczny: rozkład ogólnych statków i samolotów, zlecenia eksportu i importu, własne kontenery.
import { AIR, BOX, CARS, EXPORT_DAYS, EXPORT_FINE, GLUT, PARTNERS, PLANES, PRODUCTS, SHIPS, type CarModel, type Partner, type Product } from './config';
import type { Hub } from '../world/catalog';
import { ME, type Sim } from './sim';

export type Way = 'sea' | 'air';
/** Warunki, które wybiera firma. */
export interface Deal {
  dir: 'export' | 'import';
  way: Way;
  partner: Partner;
  product: Product;
  qty: number; // t
  /** Po zakończeniu złóż takie samo zlecenie jeszcze raz. */
  repeat: boolean;
}
/**
 * open: ciężarówki zwożą towar na eksport, ready: komplet czeka na odjazd, away: w drodze,
 * back: puste kontenery wracają, rest: stały import czeka, aż zejdzie zapas z placu.
 */
export type OrderPhase = 'open' | 'ready' | 'away' | 'back' | 'rest';
export interface Order extends Deal {
  id: number;
  owner: number;
  phase: OrderPhase;
  price: number; // zł za tonę, uzgodnione przy składaniu
  /** Ile ton dowieziono i ile to warte zwykłych ton (droższe modele aut liczą się więcej). */
  done: number;
  worth: number;
  own: number; // własne kontenery w zleceniu
  rented: number;
  until: number; // koniec bieżącego etapu, dzień gry
  left: number; // dzień odjazdu
}
export const hubOf = (way: Way): Hub => (way === 'sea' ? 'port' : 'airport');
export const wayOf = (hub: Hub): Way => (hub === 'port' ? 'sea' : 'air');

// --- rozkład -----------------------------------------------------------------------------
const mod = (a: number, b: number) => ((a % b) + b) % b;
/** Ile dni temu statek `k` pojawił się na horyzoncie. */
export const shipPhase = (k: number, day: number): number => mod(day + SHIPS.shift + k * SHIPS.every, SHIPS.count * SHIPS.every);
export const planePhase = (day: number): number => mod(day + PLANES.shift, PLANES.every);

/** Najbliższy dzień od `day`, w którym statek albo samolot jest na danym etapie. */
export function next(way: Way, what: 'unload' | 'leave', day: number): number {
  const t = way === 'sea' ? SHIPS : PLANES;
  const from = Math.ceil(day);
  return from + mod(t[what] - t.shift - from, t.every);
}

// --- ceny ----------------------------------------------------------------------------------
export const boxesFor = (qty: number): number => Math.ceil(qty / BOX.load - 1e-9);
export const daysOf = (way: Way, p: Partner): number => PARTNERS[p][way];

export function freight(way: Way, p: Partner, qty: number, own = 0): number {
  if (way === 'air') return Math.round(qty * (AIR.base + AIR.perDay * PARTNERS[p].air));
  const box = BOX.base + BOX.perDay * PARTNERS[p].sea;
  return Math.round(box * (boxesFor(qty) - own + own * BOX.own));
}

/** Cena za tonę u partnera; null = tym towarem nie handluje. */
export function abroad(sim: Sim, dir: Deal['dir'], partner: Partner, product: Product): number | null {
  const k = PARTNERS[partner][dir === 'export' ? 'buys' : 'sells'][product];
  if (!k) return null;
  const busy = Math.min(1, (sim.state.abroad[`${dir}.${partner}.${product}`] ?? 0) / GLUT.full) * GLUT.drop;
  return Math.round((PRODUCTS[product].export * sim.state.exportMod[product] * k * (dir === 'export' ? 1 - busy : 1 + busy)) / 5) * 5;
}

export const ordersOf = (sim: Sim, who: number): Order[] => sim.state.orders.filter((o) => o.owner === who);
/** Własne kontenery, których nie zajmuje żadne zlecenie. */
export const freeBoxes = (sim: Sim, who: number): number => sim.company(who).boxes - ordersOf(sim, who).reduce((a, o) => a + o.own, 0);

/** Co firma płaci od razu, a co przy odjeździe i po dostawie. */
export function quote(sim: Sim, who: number, d: Deal): { price: number; own: number; rented: number; freight: number; goods: number } | null {
  const price = abroad(sim, d.dir, d.partner, d.product);
  if (price === null || d.qty <= 0) return null;
  const boxes = d.way === 'sea' ? boxesFor(d.qty) : 0;
  const own = Math.min(boxes, Math.max(0, freeBoxes(sim, who)));
  return { price, own, rented: boxes - own, freight: freight(d.way, d.partner, d.qty, own), goods: price * d.qty };
}

// --- zlecenia --------------------------------------------------------------------------------
export function place(sim: Sim, who: number, d: Deal): Order | null {
  const q = quote(sim, who, d);
  if (!q || !sim.def(hubOf(d.way)).accepts.includes(d.product)) return null;
  const today = Math.floor(sim.state.day);
  if (d.dir === 'import' && !sim.pay(who, [['import', q.goods], ['freight', q.freight]])) return null;
  const o: Order = {
    ...d, id: sim.state.nextId++, owner: who, phase: d.dir === 'export' ? 'open' : 'away', price: q.price, done: 0, worth: 0, own: q.own, rented: q.rented,
    until: d.dir === 'export' ? today + EXPORT_DAYS : next(d.way, 'unload', today + 1 + daysOf(d.way, d.partner)), left: today,
  };
  sim.state.orders.push(o);
  const key = `${d.dir}.${d.partner}.${d.product}`;
  sim.state.abroad[key] = (sim.state.abroad[key] ?? 0) + d.qty;
  sim.changes++;
  return o;
}

/** Ciężarówka zostawia towar w porcie albo na lotnisku; zwraca, ile ton poszło na zlecenia. */
export function fill(sim: Sim, who: number, hub: Hub, product: Product, q: number, model: CarModel | null): number {
  let left = q;
  for (const o of sim.state.orders) {
    if (left <= 0) break;
    if (o.owner !== who || o.phase !== 'open' || o.dir !== 'export' || o.product !== product || hubOf(o.way) !== hub) continue;
    const take = Math.min(left, o.qty - o.done);
    o.done += take;
    o.worth += take * (model ? CARS[model].value : 1);
    left -= take;
    if (o.done >= o.qty - 1e-6) {
      o.phase = 'ready';
      sim.changes++;
    }
  }
  return q - left;
}

const close = (sim: Sim, o: Order) => {
  sim.state.orders = sim.state.orders.filter((x) => x !== o);
  sim.changes++;
};

/** Firma rezygnuje z reszty umowy: płaci karę, a to, co już dowiozła, i tak popłynie. */
export function giveUp(sim: Sim, id: number): boolean {
  const o = sim.state.orders.find((x) => x.id === id);
  if (!o) return false;
  if (o.phase !== 'open') {
    // etap już trwa, więc można tylko nie powtarzać; stały import, który czeka, po prostu znika
    if (o.phase === 'rest') close(sim, o);
    else {
      if (!o.repeat) return false;
      o.repeat = false;
      sim.changes++;
    }
    return true;
  }
  sim.book(o.owner, 'export', -(o.qty - o.done) * o.price * EXPORT_FINE);
  o.repeat = false;
  if (o.done < 0.5) close(sim, o);
  else {
    o.qty = o.done;
    o.phase = 'ready';
    const boxes = o.way === 'sea' ? boxesFor(o.qty) : 0;
    o.own = Math.min(o.own, boxes);
    o.rented = boxes - o.own;
    sim.changes++;
  }
  return true;
}

const again = (sim: Sim, o: Order): boolean => !!place(sim, o.owner, { dir: o.dir, way: o.way, partner: o.partner, product: o.product, qty: o.qty, repeat: true });

/** Raz dziennie: odjazdy, dostawy i kończące się umowy. */
export function tradeDay(sim: Sim): void {
  const s = sim.state;
  const today = Math.floor(s.day);
  for (const k of Object.keys(s.abroad)) if ((s.abroad[k]! *= GLUT.fade) < 1) delete s.abroad[k];
  for (const o of [...s.orders]) {
    const mine = o.owner === ME;
    const what = `${PRODUCTS[o.product].name.toLowerCase()}, ${PARTNERS[o.partner].name}`;
    if (o.phase === 'open' && today >= o.until) {
      const { done, qty } = o;
      giveUp(sim, o.id);
      if (mine) sim.notices.push({ text: `Minął termin eksportu (${what}). Dowieziono ${Math.round(done)} z ${qty} t, za resztę jest kara.`, tone: 'bad' });
    } else if (o.phase === 'ready' && next(o.way, 'leave', today) === today) {
      sim.book(o.owner, 'freight', -freight(o.way, o.partner, o.qty, o.own));
      o.phase = 'away';
      o.left = today;
      o.until = today + daysOf(o.way, o.partner);
      if (o.repeat) again(sim, o);
      sim.changes++;
    } else if (o.phase === 'away' && today >= o.until) {
      if (o.dir === 'export') {
        const pay = o.worth * o.price;
        sim.book(o.owner, 'export', pay);
        sim.company(o.owner).sold.export += pay;
        sim.company(o.owner).deals++;
        if (mine) sim.notices.push({ text: `Eksport dotarł (${what}): +${Math.round(pay).toLocaleString('pl-PL')} zł`, tone: 'good' });
        o.phase = 'back';
        o.until = today + daysOf('sea', o.partner);
        sim.changes++;
        if (!o.own) close(sim, o);
      } else {
        const yard = sim.company(o.owner).yard[hubOf(o.way)];
        yard[o.product] = (yard[o.product] ?? 0) + o.qty;
        if (mine) sim.notices.push({ text: `Import czeka ${o.way === 'sea' ? 'w porcie' : 'na lotnisku'}: ${what}, ${o.qty} t`, tone: 'good' });
        o.own = o.rented = 0;
        o.phase = 'rest';
        sim.changes++;
        if (!o.repeat) close(sim, o);
      }
    } else if (o.phase === 'back' && today >= o.until) close(sim, o);
    // stały import: następna partia, gdy z poprzedniej zostaje połowa i firmę na nią stać
    if (o.phase === 'rest' && s.orders.includes(o) && (sim.company(o.owner).yard[hubOf(o.way)][o.product] ?? 0) < o.qty / 2) {
      const q = quote(sim, o.owner, o);
      if (q && sim.company(o.owner).money > q.goods + q.freight) {
        close(sim, o);
        again(sim, o);
      }
    }
  }
}

/** Kolory kontenerów firm na statku `k`: przed rozładunkiem import, potem coraz więcej eksportu. Puste = wynajęte. */
export function deck(sim: Sim, k: number): (string | null)[] {
  const { day, orders } = sim.state;
  const at = shipPhase(k, day);
  const born = Math.floor(day) - Math.floor(at); // dzień, w którym ten statek wypłynął na horyzont
  const out: (string | null)[] = [];
  const add = (list: Order[], part: number) => {
    const all = list.flatMap((o) => [...Array<string>(o.own).fill(sim.company(o.owner).color), ...Array<null>(o.rented).fill(null)]);
    out.push(...all.slice(0, Math.ceil(all.length * part)));
  };
  if (at < SHIPS.unload) add(orders.filter((o) => o.way === 'sea' && o.dir === 'import' && o.phase === 'away' && Math.abs(o.until - born - SHIPS.unload) <= 1), at < SHIPS.dock ? 1 : 1 - (at - SHIPS.dock) / (SHIPS.unload - SHIPS.dock));
  else if (at < SHIPS.leave) add(orders.filter((o) => o.way === 'sea' && o.phase === 'ready'), (at - SHIPS.unload) / (SHIPS.leave - SHIPS.unload));
  else add(orders.filter((o) => o.way === 'sea' && o.dir === 'export' && (o.phase === 'away' || o.phase === 'back') && Math.abs(o.left - born - SHIPS.leave) <= 1), 1);
  return out;
}

