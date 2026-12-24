// Okno handlu zagranicznego: nowe zlecenie, własne kontenery i zlecenia w toku.
import { AIR, AIR_GOODS, BOX, EXPORT_DAYS, EXPORT_FINE, IMPORTS, PARTNERS, PARTNER_IDS, PRODUCTS, PRODUCT_IDS, RETAIL, SELL_BACK, type Partner, type Product, type Retail } from '../sim/config';
import { ME, type Sim } from '../sim/sim';
import { abroad, boxesFor, daysOf, freeBoxes, freight, hubOf, next, ordersOf, quote, type Deal, type Order, type Way } from '../sim/trade';
import { bar, cap, ICONS, live, many, pct, swatch, tons, zl } from './parts';

export const NEW_DEAL: Deal = { dir: 'export', way: 'sea', partner: 'germany', product: 'milk', qty: 40, repeat: false };
const step = (way: Way) => (way === 'sea' ? BOX : AIR);
const days = (n: number) => many(Math.max(0, Math.round(n)), 'dzień', 'dni', 'dni');
const inDays = (n: number) => (n < 1 ? 'dzisiaj' : n === 1 ? 'jutro' : `za ${days(n)}`);
/** Ile dni do odjazdu; dzisiejszy statek już zabrał, co miał zabrać. */
export const leaves = (sim: Sim, way: Way): number => next(way, 'leave', Math.floor(sim.state.day) + 1) - Math.floor(sim.state.day);

const goods = (dir: Deal['dir'], way: Way): Product[] =>
  PRODUCT_IDS.filter((p) => (way === 'sea' || AIR_GOODS.includes(p)) && PARTNER_IDS.some((q) => PARTNERS[q][dir === 'export' ? 'buys' : 'sells'][p]));

/** Na czysto za tonę po odliczeniu frachtu (eksport) albo razem z nim (import). */
const perTon = (sim: Sim, d: Deal, partner: Partner): number => {
  const q = quote(sim, ME, { ...d, partner });
  return q ? q.price + ((d.dir === 'export' ? -1 : 1) * q.freight) / d.qty : 0;
};
const traders = (sim: Sim, d: Deal): Partner[] => {
  const k = d.dir === 'export' ? -1 : 1;
  return PARTNER_IDS.filter((p) => abroad(sim, d.dir, p, d.product) !== null).sort((a, b) => k * (perTon(sim, d, a) - perTon(sim, d, b)));
};

/** Zmienia jedno pole i dopasowuje resztę, żeby zlecenie zawsze miało sens. */
export function adjust(sim: Sim, d: Deal, more: Partial<Deal>): Deal {
  const n = { ...d, ...more };
  const list = goods(n.dir, n.way);
  if (!list.includes(n.product)) n.product = list.find((p) => (n.dir === 'export' ? sim.sitesOf(ME).some((s) => sim.def(s.id).makes?.includes(p!)) : p in RETAIL)) ?? list[0]!;
  const { load, max } = step(n.way);
  n.qty = Math.min(max, Math.max(1, Math.round(n.qty / load))) * load;
  const who = traders(sim, n);
  if (!who.includes(n.partner) || ((more.product || more.dir || more.way) && !more.partner)) n.partner = who[0]!;
  return n;
}
/** Pierwsze zlecenie podpowiada towar, który firma robi. */
export function suggest(sim: Sim, way: Way): Deal {
  const made = sim.sitesOf(ME).flatMap((s) => sim.def(s.id).makes ?? []).find((p) => goods('export', way).includes(p));
  return adjust(sim, { ...NEW_DEAL, way }, { product: made ?? NEW_DEAL.product });
}

export function orderText(sim: Sim, o: Order): string {
  const left = o.until - Math.floor(sim.state.day);
  const ship = o.way === 'sea' ? 'statek' : 'samolot';
  switch (o.phase) {
    case 'open': return `zebrano ${tons(o.done)} z ${o.qty} t, termin ${inDays(left)}`;
    case 'ready': return `komplet, ${ship} odpływa ${inDays(leaves(sim, o.way))}`.replace('samolot odpływa', 'samolot odlatuje');
    case 'back': return `zapłacone, kontenery wrócą ${inDays(left)}`;
    case 'rest': return 'następna partia, gdy zejdzie zapas';
    default: return o.dir === 'export' ? `w drodze, zapłata ${inDays(left)}` : `w drodze, na miejscu ${inDays(left)}`;
  }
}

/** `asking` to numer umowy, której zerwanie czeka na potwierdzenie. */
export function ordersTable(sim: Sim, list: Order[], asking = ''): string {
  const part = (o: Order) => (o.phase === 'open' ? o.done / o.qty : o.phase === 'ready' || o.phase === 'rest' ? 1 : o.phase === 'back' ? 1 - (o.until - sim.state.day) / daysOf('sea', o.partner) : (sim.state.day - o.left) / Math.max(1, o.until - o.left));
  return `<ul class="orders">${list.map((o) => `<li><div><b>${swatch(o.product)}${PRODUCTS[o.product].name}, ${o.dir === 'export' ? 'eksport' : 'import'}: ${PARTNERS[o.partner].name}</b><small>${live(() => cap(orderText(sim, o)))}</small>${bar(() => part(o), o.phase === 'open' ? '' : 'work')}
      <small>${o.qty} t po ${zl(o.price)}, ${o.way === 'sea' ? `${many(o.own + o.rented || boxesFor(o.qty), 'kontener', 'kontenery', 'kontenerów')}${o.own ? `, własne: ${o.own}` : ''}` : 'samolotem'}${o.repeat ? ', powtarzane' : ''}</small></div>
      ${o.phase === 'open' ? `<button class="link" data-do="giveUp" data-a="${o.id}">${asking === String(o.id) ? `Na pewno? Kara ${zl((o.qty - o.done) * o.price * EXPORT_FINE)}` : 'Zakończ teraz'}</button>` : o.repeat ? `<button class="link" data-do="giveUp" data-a="${o.id}">Nie powtarzaj</button>` : ''}</li>`).join('')}</ul>`;
}

export function tradeWindow(sim: Sim, d: Deal, asking = ''): string {
  const { me } = sim;
  const mine = ordersOf(sim, ME);
  const free = freeBoxes(sim, ME);
  const q = quote(sim, ME, d)!;
  const out = d.dir === 'export';
  const { load, max } = step(d.way);
  const seg = (field: string, list: [string, string][]) => `<div class="seg">${list.map(([v, t]) => `<button data-do="deal" data-a="${field}>${v}" aria-pressed="${String(d[field as keyof Deal]) === v}">${t}</button>`).join('')}</div>`;
  const where = d.way === 'sea' ? 'w porcie' : 'na lotnisku';
  const cost = out ? 0 : q.goods + q.freight;
  const can = me.money >= cost;
  const spot = out ? `Bez umowy ${where} dostaniesz od razu ${zl(sim.exportPrice(d.product))} za tonę.`
    : [d.way === 'sea' && IMPORTS.includes(d.product) ? `Bez zlecenia kupisz to w porcie od ręki po ${zl(sim.importPrice(d.product))} za tonę.` : '', d.product in RETAIL ? `W sklepach tona kosztuje zwykle ${zl(RETAIL[d.product as Retail].ref)}.` : ''].join(' ');
  const row = (p: Partner) => {
    const price = abroad(sim, d.dir, p, d.product)!;
    const fr = freight(d.way, p, d.qty, q.own) / d.qty;
    return `<li><button data-do="deal" data-a="partner>${p}" aria-pressed="${p === d.partner}"><b>${PARTNERS[p].name}</b><span class="num">${zl(perTon(sim, d, p))}</span><small>${out ? 'płaci' : 'bierze'} ${zl(price)}, fracht ${zl(fr)}, ${days(daysOf(d.way, p))} w drodze</small><small class="end">${out ? 'na czysto za tonę' : 'za tonę z frachtem'}</small></button></li>`;
  };
  return `<h2>Handel zagraniczny</h2><p>Eksport: składasz zlecenie, zwozisz towar do portu albo na lotnisko, a zapłata przychodzi, gdy dotrze do klienta. Import: płacisz od razu, a towar odbierasz własnymi pojazdami. Statki, samoloty, port i lotnisko są wspólne dla wszystkich firm.</p>
    <div class="tiles"><div><b>${free} z ${me.boxes}</b><small>wolne własne kontenery</small></div><div><b>${live(() => cap(inDays(leaves(sim, 'sea'))))}</b><small>odpływa najbliższy statek</small></div><div><b>${live(() => cap(inDays(leaves(sim, 'air'))))}</b><small>odlatuje najbliższy samolot</small></div></div>
    <div class="cols"><div><h3 class="first">Nowe zlecenie</h3>
      ${seg('dir', [['export', 'Eksport'], ['import', 'Import']])}${seg('way', [['sea', 'Statkiem'], ['air', 'Samolotem']])}
      <label class="row">Towar <select data-deal="product">${goods(d.dir, d.way).map((p) => `<option value="${p}" ${p === d.product ? 'selected' : ''}>${PRODUCTS[p].name}</option>`).join('')}</select></label>
      <div class="step"><span>${d.qty} t${d.way === 'sea' ? `, ${many(d.qty / load, 'kontener', 'kontenery', 'kontenerów')}` : ''}</span><button data-do="deal" data-a="qty>${d.qty - load}" aria-label="Mniej" ${d.qty > load ? '' : 'disabled'}>${ICONS.minus}</button><button data-do="deal" data-a="qty>${d.qty + load}" aria-label="Więcej" ${d.qty < load * max ? '' : 'disabled'}>${ICONS.plus}</button></div>
      <ul class="traders">${traders(sim, d).map(row).join('')}</ul>
      <p class="hint">${spot}</p>
      <dl><dt>${out ? 'Zapłata po dostawie' : 'Towar'}</dt><dd>${zl(q.goods)}</dd><dt>Fracht${out ? ', płatny przy odjeździe' : ''}</dt><dd>${zl(q.freight)}</dd>${d.way === 'sea' ? `<dt>Kontenery</dt><dd>własne ${q.own}, wynajęte ${q.rented}</dd>` : ''}${out ? `<dt>Czas na dowiezienie</dt><dd>${EXPORT_DAYS / 30} miesięcy</dd>` : ''}</dl>
      <label class="check"><input type="checkbox" data-deal="repeat" ${d.repeat ? 'checked' : ''}> Powtarzaj to zlecenie</label>
      <button class="go" data-do="order" ${can ? '' : 'disabled'}>${!can ? `Brakuje ${zl(cost - me.money)}` : out ? 'Podpisz umowę' : `Zamów za ${zl(cost)}`}</button>
      ${out ? `<p class="hint">Towar dowieź ${d.way === 'sea' ? 'do portu' : 'na lotnisko'} własnymi pojazdami. Za to, czego zabraknie w terminie, zapłacisz ${pct(EXPORT_FINE)} kary.</p>` : ''}</div>
    <div><h3 class="first">Twoje zlecenia</h3>${mine.length ? ordersTable(sim, mine, asking) : '<p class="hint">Nie masz jeszcze żadnego zlecenia.</p>'}
      <h3>Własne kontenery</h3><p>Pływają na ogólnych statkach w kolorze firmy i mieszczą po ${BOX.load} t. Za własny kontener płacisz ${pct(BOX.own)} zwykłego frachtu, a po dostawie wraca on pusty do kraju.</p>
      <div class="pair"><button class="second" data-do="boxes" data-a="1" ${me.money >= BOX.price ? '' : 'disabled'}>Kup jeden za ${zl(BOX.price)}</button><button class="second" data-do="boxes" data-a="5" ${me.money >= BOX.price * 5 ? '' : 'disabled'}>Kup pięć</button></div>
      ${free > 0 ? `<button class="plainer" data-do="boxes" data-a="-1">Sprzedaj wolny za ${zl(BOX.price * SELL_BACK)}</button>` : ''}</div></div>`;
}

/** Skrót do panelu portu i lotniska. */
export function hubBox(sim: Sim, way: Way, asking = ''): string {
  const hub = hubOf(way);
  const yard = (Object.entries(sim.me.yard[hub]) as [Product, number][]).filter(([, q]) => q > 0.05);
  const list = ordersOf(sim, ME).filter((o) => o.way === way);
  return `<dl><dt>${way === 'sea' ? 'Statek odpływa' : 'Samolot odlatuje'}</dt><dd>${live(() => inDays(leaves(sim, way)))}</dd></dl>
    <button class="go" data-do="abroad" data-a="${way}">Zleć eksport albo import</button>
    ${yard.length ? `<h3>Twój towar do odebrania</h3><dl>${yard.map(([p]) => `<dt>${swatch(p)}${PRODUCTS[p].name}</dt><dd>${live(() => tons(sim.me.yard[hub][p] ?? 0))}</dd>`).join('')}</dl>` : ''}
    ${list.length ? `<h3>Twoje zlecenia</h3>${ordersTable(sim, list, asking)}` : ''}`;
}
