// Handel gotowymi punktami: licytacje, targowanie się o punkt konkurenta i oferty kupna od konkurentów.
import { DAYS_PER_MONTH } from './config';
import { ME, type Company, type Sim } from './sim';
import { isHq } from '../world/catalog';
import { hash } from '../world/rng';

export const AUCTION_DAYS = 30; // tyle trwa licytacja
export const LAST_CALL = 6; // po każdej ofercie zostaje co najmniej tyle dni na przebicie
export const RAISE = 0.05; // najmniejsze przebicie
export const TALKS = 3; // tyle propozycji wysłucha właściciel, zanim przerwie rozmowy
export const SULK_DAYS = 60; // po tylu dniach można zacząć rozmowy od nowa

export interface Auction {
  id: string; // punkt
  seller: number;
  start: number;
  /** Najwyższa oferta; 0, dopóki nikt nie licytuje. Pieniądze prowadzącego są już wpłacone. */
  bid: number;
  leader: number; // -1 = nikt
  bids: number;
  ends: number; // dzień
}
/** Rozmowa gracza z właścicielem punktu. */
export interface Talk {
  until: number; // dzień, po którym właściciel zapomina o rozmowie
  tries: number;
  ask: number; // za tyle odda punkt po dotychczasowych rozmowach
}
/** Konkurent chce kupić punkt gracza. */
export interface Proposal {
  id: string;
  from: number;
  price: number;
  until: number;
}
export type Reply = 'sold' | 'counter' | 'insulted' | 'closed' | 'no';

const round = (v: number) => Math.round(v / 500) * 500;
const luck = (sim: Sim, id: string, k: number) => hash(sim.state.world, sim.map.places.findIndex((p) => p.id === id), k);

export const auctionOf = (sim: Sim, id: string): Auction | undefined => sim.state.auctions.find((a) => a.id === id);
/** Najmniejsza kwota, którą można teraz położyć. */
export const nextBid = (a: Auction): number => (a.bid ? round(a.bid * (1 + RAISE)) + (a.bid < 10_000 ? 500 : 0) : a.start);

/** Wystawia punkt na licytację. Centrali sprzedać nie można. */
export function putUp(sim: Sim, id: string, start: number, who = ME): boolean {
  const st = sim.site(id);
  if (st.owner !== who || isHq(sim.type(id)) || sim.def(id).price === 0 || auctionOf(sim, id) || !(start > 0)) return false;
  sim.state.auctions.push({ id, seller: who, start: round(start), bid: 0, leader: -1, bids: 0, ends: sim.state.day + AUCTION_DAYS });
  sim.state.proposals = sim.state.proposals.filter((q) => q.id !== id);
  sim.changes++;
  sim.report(who, `wystawia na licytację: ${sim.name(id)}`);
  if (who !== ME && sim.me.hq) sim.notices.push({ text: `${sim.company(who).name} wystawia na licytację: ${sim.name(id)}`, tone: 'info' });
  return true;
}

/** Oferta w licytacji. Kwotę wpłaca się od razu, a przebity dostaje swoją z powrotem. */
export function bid(sim: Sim, id: string, amount: number, who = ME): boolean {
  const a = auctionOf(sim, id);
  if (!a || a.seller === who || a.leader === who || amount < nextBid(a) || !sim.slot(who) || !sim.pay(who, [['invest', amount]])) return false;
  refund(sim, a);
  if (a.leader === ME) sim.notices.push({ text: `${sim.company(who).name} przebija Twoją ofertę: ${sim.name(id)}, teraz ${amount.toLocaleString('pl-PL')} zł`, tone: 'bad' });
  Object.assign(a, { bid: amount, leader: who, bids: a.bids + 1, ends: Math.max(a.ends, sim.state.day + LAST_CALL) });
  sim.changes++;
  return true;
}

const refund = (sim: Sim, a: Auction) => {
  if (a.leader >= 0) sim.book(a.leader, 'invest', a.bid);
};

/** Koniec licytacji bez rozstrzygnięcia, na przykład gdy punkt przestał istnieć. */
export function callOff(sim: Sim, id: string): void {
  const a = auctionOf(sim, id);
  if (!a) return;
  refund(sim, a);
  sim.state.auctions = sim.state.auctions.filter((q) => q !== a);
  sim.changes++;
}

/** Firma znika z rynku: jej oferty są nieważne. */
export function leave(sim: Sim, who: number): void {
  for (const a of sim.state.auctions) if (a.leader === who) Object.assign(a, { bid: 0, leader: -1 });
  sim.state.proposals = sim.state.proposals.filter((q) => q.from !== who);
}

function close(sim: Sim, a: Auction): void {
  sim.state.auctions = sim.state.auctions.filter((q) => q !== a);
  sim.changes++;
  const { id, seller, leader, bid: price } = a;
  if (leader >= 0) {
    sim.book(seller, 'invest', price); // zwycięzca zapłacił przy składaniu oferty
    sim.hand(id, leader);
    sim.report(leader, `wygrywa licytację: ${sim.name(id)}`);
    if (leader === ME) sim.notices.push({ text: `Wygrywasz licytację: ${sim.name(id)} za ${price.toLocaleString('pl-PL')} zł`, tone: 'good' });
    else if (seller === ME) sim.notices.push({ text: `${sim.company(leader).name} kupuje Twój punkt ${sim.name(id)} za ${price.toLocaleString('pl-PL')} zł`, tone: 'good' });
  } else if (seller === ME) sim.notices.push({ text: `Nikt nie licytował: ${sim.name(id)}. Punkt zostaje Twój.`, tone: 'info' });
  else if (sim.company(seller).money < 0) sim.sellSite(id, seller); // nie ma chętnych, a pieniądze są potrzebne
}

/** Ile punkt jest wart dla konkurenta: własna branża kusi bardziej, a każdy ma trochę inne zdanie. */
export function limit(sim: Sim, c: Company, id: string): number {
  const { sells, makes } = sim.def(id);
  const fits = (sells ?? makes ?? []).some((p) => (c.ai?.focus as string[] | undefined)?.includes(p));
  const taste = (fits ? 0.85 : 0.35) + 0.5 * luck(sim, id, 700 + c.id);
  // licytacja nie może zjeść pieniędzy na własne dostawy
  return Math.min(sim.value(id) * taste + Math.max(0, sim.site(id).last) * 3, c.money * 0.45 - 20_000);
}

/** Za tyle właściciel odda punkt od ręki, z uwzględnieniem dotychczasowych rozmów. */
export function asking(sim: Sim, id: string): number {
  const t = talkOf(sim, id);
  const full = sim.askingPrice(id);
  return t ? Math.min(t.ask, full) : full;
}
export const talkOf = (sim: Sim, id: string): Talk | undefined => {
  const t = sim.state.talks[id];
  return t && t.until > sim.state.day ? t : undefined;
};
/** Najniższa cena, na jaką właściciel się zgodzi. Gracz jej nie zna. */
const floorOf = (sim: Sim, id: string) => {
  const poor = sim.company(sim.site(id).owner).money < 40_000 || sim.site(id).last < 0;
  return Math.max(sim.value(id) * 0.9, sim.askingPrice(id) * (0.7 + 0.22 * luck(sim, id, 640 + Math.floor(sim.state.day / SULK_DAYS)) - (poor ? 0.1 : 0)));
};

/** Gracz proponuje cenę za punkt konkurenta: właściciel przyjmuje, schodzi z ceny albo się obraża. */
export function propose(sim: Sim, id: string, price: number): Reply {
  const { owner } = sim.site(id);
  if (owner <= ME || isHq(sim.type(id)) || auctionOf(sim, id)) return 'no';
  const ask = asking(sim, id);
  if (price >= ask) return sim.takeOver(id, ME, ask) ? 'sold' : 'no';
  const old = talkOf(sim, id);
  if (old && old.tries >= TALKS) return 'closed';
  const floor = floorOf(sim, id);
  if (price >= floor) return sim.takeOver(id, ME, price) ? 'sold' : 'no';
  const t = (sim.state.talks[id] = { until: old?.until ?? sim.state.day + SULK_DAYS, tries: (old?.tries ?? 0) + 1, ask });
  sim.changes++;
  if (price < floor * 0.6) {
    t.tries = TALKS;
    return 'insulted';
  }
  t.ask = Math.max(round(floor), round(ask - (ask - price) * 0.4));
  return 'counter';
}

/** Odpowiedź gracza na ofertę konkurenta. */
export function answer(sim: Sim, id: string, yes: boolean): boolean {
  const q = sim.state.proposals.find((r) => r.id === id);
  if (!q) return false;
  sim.state.proposals = sim.state.proposals.filter((r) => r !== q);
  sim.changes++;
  if (!yes || sim.site(id).owner !== ME || !sim.hasRoom(q.from) || !sim.pay(q.from, [['invest', q.price]])) return !yes;
  sim.book(ME, 'invest', q.price);
  sim.hand(id, q.from);
  sim.report(q.from, `odkupuje od firmy ${sim.me.name}: ${sim.name(id)}`);
  return true;
}

/** Codzienny ruch: konkurenci licytują, a skończone licytacje się zamykają. */
export function marketDay(sim: Sim): void {
  const s = sim.state;
  if (s.talks) for (const [id, t] of Object.entries(s.talks)) if (t.until <= s.day) delete s.talks[id];
  const late = s.proposals.filter((q) => q.until <= s.day || sim.site(q.id).owner !== ME);
  if (late.length) {
    s.proposals = s.proposals.filter((q) => !late.includes(q));
    sim.changes++;
  }
  for (const a of [...s.auctions]) {
    if (s.day >= a.ends) {
      close(sim, a);
      continue;
    }
    for (const c of s.companies) {
      if (!c.ai || c.bankrupt || !c.hq || c.id === a.seller || c.id === a.leader || !sim.hasRoom(c.id)) continue;
      const min = nextBid(a);
      // nie licytują w tej samej chwili, a im bliżej swojej granicy, tym dłużej się zastanawiają
      const top = limit(sim, c, a.id);
      if (min > top || sim.random() > 0.12 + 0.3 * (1 - min / top)) continue;
      bid(sim, a.id, Math.min(round(top), Math.max(min, round(min * (1 + 0.12 * sim.random())))), c.id);
    }
  }
}

/** Co miesiąc: kto wystawia swój punkt i kto chce kupić coś od gracza. */
export function marketMonth(sim: Sim): void {
  const s = sim.state;
  for (const c of s.companies) {
    if (!c.ai || c.bankrupt || !c.hq) continue;
    // zakład zawsze ma stratę, bo zarabia dopiero sklep: na sprzedaż idzie słaby sklep albo fabryka, z której nic nie jeździ
    const own = sim.sitesOf(c.id);
    const shops = own.filter((p) => sim.def(p.id).pull);
    const spare = [...(shops.length > 1 ? shops.filter((p) => sim.site(p.id).last < 0) : []), ...own.filter((p) => !sim.def(p.id).pull && !s.vehicles.some((v) => v.owner === c.id && v.from === p.id))].sort((a, b) => sim.site(a.id).last - sim.site(b.id).last)[0];
    if (own.length > 3 && s.auctions.length < 3 && s.day > 4 * DAYS_PER_MONTH && !s.auctions.some((a) => a.seller === c.id)) {
      const pick = spare ?? (shops.length > 3 ? shops[Math.floor(sim.random() * shops.length)] : undefined);
      if (pick && sim.random() < (spare ? 0.2 : 0.08)) putUp(sim, pick.id, sim.value(pick.id) * (spare ? 0.55 : 0.75), c.id);
    }
    if (!sim.me.hq || s.lesson !== null || s.proposals.length > 1 || !sim.hasRoom(c.id) || sim.random() > 0.1) continue;
    const want = sim.sitesOf(ME).filter((p) => !auctionOf(sim, p.id) && !s.proposals.some((q) => q.id === p.id)).map((p) => ({ id: p.id, top: limit(sim, c, p.id) })).sort((a, b) => b.top / sim.value(b.id) - a.top / sim.value(a.id))[0];
    if (!want || want.top < sim.value(want.id)) continue;
    const price = round(Math.min(want.top * (1 + 0.4 * sim.random()), c.money - 30_000));
    s.proposals.push({ id: want.id, from: c.id, price, until: s.day + 45 });
    sim.changes++;
    sim.notices.push({ text: `${c.name} chce kupić Twój punkt ${sim.name(want.id)}. Zajrzyj do okna Licytacje.`, tone: 'info' });
  }
}
