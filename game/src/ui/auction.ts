// Okno licytacji: punkty pod młotkiem, oferty na punkty gracza i targowanie się w panelu punktu konkurenta.
import { isHq } from '../world/catalog';
import { asking, auctionOf, bid, nextBid, propose, putUp, answer, talkOf, TALKS, type Auction, type Reply } from '../sim/market';
import { ME, type Notice, type Sim } from '../sim/sim';
import { badge, cap, esc, live, many, short, zl } from './parts';
import type { Names } from './windows';

const days = (n: number) => (n < 1 ? 'ostatni dzień' : `jeszcze ${many(Math.ceil(n), 'dzień', 'dni', 'dni')}`);
const step = (v: number) => Math.round(v / 500) * 500;
const can = (sim: Sim, a: Auction, price: number) => a.leader !== ME && a.seller !== ME && sim.hasRoom(ME) && sim.me.money >= price;

/** Skrót stanu licytacji i rozmów: gdy się zmieni, okno i panel trzeba złożyć od nowa. */
export const marketKey = (sim: Sim): string => `${sim.state.auctions.map((a) => `${a.id}:${a.bid}`).join()}|${sim.state.proposals.map((q) => q.id).join()}|${Math.floor(sim.me.money / 5000)}|${sim.hasRoom(ME)}`;

/** Przyciski oferty: najmniejsze przebicie i dwa odważniejsze. */
function offers(sim: Sim, a: Auction): string {
  if (a.seller === ME) return '<p class="hint">To Twój punkt. Pieniądze dostaniesz, gdy licytacja się skończy.</p>';
  if (a.leader === ME) return `<p class="hint">Prowadzisz. ${zl(a.bid)} jest już wpłacone; gdy ktoś Cię przebije, wróci na konto.</p>`;
  const min = nextBid(a);
  const list = [min, step(min * 1.15), step(min * 1.35)];
  return `<div class="bids">${list.map((v, k) => `<button class="${k ? 'small' : 'small main'}" data-do="bid" data-a="${a.id}>${v}" ${can(sim, a, v) ? '' : 'disabled'}>${k ? '' : 'Daj '}${short(v)}</button>`).join('')}</div>${sim.hasRoom(ME) ? '' : '<p class="hint">Twoja centrala nie obsłuży kolejnego punktu.</p>'}`;
}
const leader = (sim: Sim, a: Auction) => (a.leader < 0 ? 'nikt jeszcze nie licytuje' : a.leader === ME ? 'prowadzisz' : `prowadzi ${esc(sim.company(a.leader).name)}`);

/** Licytacja w panelu punktu. */
export function auctionBox(sim: Sim, id: string): string {
  const a = auctionOf(sim, id);
  if (!a) return '';
  return `<div class="hammer"><h3>Licytacja${live(() => days(a.ends - sim.state.day))}</h3><dl><dt>${a.bid ? 'Najwyższa oferta' : 'Cena wywoławcza'}</dt><dd>${zl(a.bid || a.start)}</dd><dt>${cap(leader(sim, a))}</dt><dd></dd></dl>${offers(sim, a)}</div>`;
}

/** Targowanie się o punkt konkurenta: właściciel ma swoją cenę, ale można spróbować taniej. */
export function talkBox(sim: Sim, id: string): string {
  const t = talkOf(sim, id);
  const ask = asking(sim, id);
  if (t && t.tries >= TALKS) return `<p class="hint">Właściciel nie chce już negocjować. Wróć do tematu za ${many(Math.max(1, Math.ceil(t.until - sim.state.day)), 'dzień', 'dni', 'dni')} albo zapłać całą cenę.</p>`;
  const list = [0.95, 0.88, 0.8, 0.7].map((k) => step(ask * k));
  return `<h3>Zaproponuj mniej</h3><p class="hint">${t ? `Właściciel zszedł z ceny. Możesz spróbować jeszcze ${many(TALKS - t.tries, 'raz', 'razy', 'razy')}.` : 'Właściciel może się zgodzić, zejść z ceny albo obrazić, gdy oferta będzie za niska.'}</p>
    <div class="bids">${list.map((v) => `<button class="small" data-do="propose" data-a="${id}>${v}" ${sim.me.money >= v && sim.hasRoom(ME) ? '' : 'disabled'}>${short(v)}</button>`).join('')}</div>`;
}

/** Wystawienie własnego punktu na licytację. */
export function putUpBox(sim: Sim, id: string): string {
  const v = sim.value(id);
  return `<h3>Wystaw na licytację</h3><p class="hint">Wybierz cenę wywoławczą. Gdy nikt się nie zgłosi, punkt zostaje Twój.</p><div class="bids">${[0.6, 0.9, 1.2].map((k) => `<button class="small" data-do="putUp" data-a="${id}>${step(v * k)}">${short(step(v * k))}</button>`).join('')}</div>`;
}

const SAID: Record<Reply, Notice | null> = {
  sold: { text: 'Umowa stoi. Punkt jest Twój.', tone: 'good' }, counter: { text: 'Za mało, ale właściciel schodzi z ceny.', tone: 'info' },
  insulted: { text: 'Właściciel się obraził i kończy rozmowę.', tone: 'bad' }, closed: { text: 'Właściciel nie chce już negocjować.', tone: 'bad' }, no: null,
};
/** Kliknięcia w oknie i panelach; zwraca komunikat dla gracza. */
export function auctionAct(sim: Sim, what: string, a: string): Notice | null {
  const [id, v] = a.split('>') as [string, string];
  switch (what) {
    case 'bid': return bid(sim, id, Number(v)) ? { text: `Prowadzisz w licytacji: ${sim.name(id)}`, tone: 'good' } : null;
    case 'propose': return SAID[propose(sim, id, Number(v))];
    case 'putUp': return putUp(sim, id, Number(v)) ? { text: 'Punkt trafił na licytację.', tone: 'good' } : null;
    default: return answer(sim, id, v === 'tak') ? { text: v === 'tak' ? 'Sprzedane. Pieniądze są na koncie.' : 'Oferta odrzucona.', tone: 'info' } : { text: 'Ta firma nie ma już tylu pieniędzy albo miejsca na nowy punkt.', tone: 'bad' };
  }
}

export function auctionWindow(sim: Sim, n: Names): string {
  const { auctions, proposals } = sim.state;
  const card = (id: string, color: string, text: string) => `<img src="${n.thumb(sim.place(id).sprite, color)}" alt="" width="480" height="240"><div><button class="cell" data-do="site" data-a="${id}">${n.site(id)}</button>${text}</div>`;
  const color = (id: string) => sim.company(sim.site(id).owner)?.color ?? '';
  const rivals = sim.map.places.filter((p) => sim.site(p.id).owner > ME && !isHq(p.type) && !auctionOf(sim, p.id)).sort((a, b) => asking(sim, a.id) - asking(sim, b.id));
  return `<h2>Licytacje i oferty</h2>
    ${proposals.length ? `<h3>Chcą kupić Twoje punkty</h3><ul class="lots">${proposals.map((q) => `<li>${card(q.id, color(q.id), `<small>${esc(sim.company(q.from).name)} daje <strong>${zl(q.price)}</strong></small><small>wartość ${zl(sim.value(q.id))}, ${live(() => days(q.until - sim.state.day))}</small>`)}
      <div class="bids"><button class="small main" data-do="answer" data-a="${q.id}>tak">Sprzedaj</button><button class="small" data-do="answer" data-a="${q.id}>nie">Odrzuć</button></div></li>`).join('')}</ul>` : ''}
    <h3>Pod młotkiem</h3>${auctions.length ? `<ul class="lots">${auctions.map((a) => `<li>${card(a.id, color(a.id), `<small>${badge(sim.company(a.seller))}${esc(sim.company(a.seller).name)}, ${live(() => days(a.ends - sim.state.day))}</small><small>wartość ${zl(sim.value(a.id))}</small>
      <small><strong>${zl(a.bid || a.start)}</strong> ${a.bid ? leader(sim, a) : 'cena wywoławcza'}</small>`)}${offers(sim, a)}</li>`).join('')}</ul>` : '<p class="hint">Teraz nikt nic nie licytuje. Konkurenci wystawiają punkty, które przynoszą straty, zwykle raz na kilka miesięcy.</p>'}
    <h3>Punkty konkurentów</h3><p class="hint">Każdy można odkupić od ręki albo spróbować się potargować. Kliknij punkt, żeby zacząć rozmowę.</p>
    ${rivals.length ? `<div class="wide"><table class="grid"><tr><th>Punkt</th><th class="t">Właściciel</th><th>Wartość</th><th>Odda za</th></tr>${rivals.map((p) => `<tr><td><button class="cell" data-do="site" data-a="${p.id}">${n.site(p.id)}</button></td><td class="t">${badge(sim.company(sim.site(p.id).owner))}</td><td>${short(sim.value(p.id))}</td><td>${short(asking(sim, p.id))}</td></tr>`).join('')}</table></div>` : '<p class="hint">Konkurenci nie mają jeszcze punktów.</p>'}`;
}
