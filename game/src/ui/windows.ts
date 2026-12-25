// Duże okna menu firmy: przegląd punktów, finanse, konkurencja, rynek, towary, transport, cele i pomoc.
import { ADS, AD_DAYS, AD_KINDS, HQ, CITY_ROLE, DAYS_PER_MONTH, CARS, CAR_IDS, DESIGN_DAYS, FACELIFT, IMPORTS, LINES, LOAN_MAX, LOAN_STEP, MAKERS, PRODUCTS, PRODUCT_IDS, RETAIL, RETAIL_IDS, RIVALS, SITES, VEHICLES, defOf, type CarModel, type Product, type Retail } from '../sim/config';
import { GOALS, ME, total, type Company, type Ledger, type Sim } from '../sim/sim';
import { ordersOf, type Deal } from '../sim/trade';
import { tradeWindow } from './trade';
import { CITIES, isHq, isHub, type SiteType, type Works } from '../world/catalog';
import { badge, bar, cap, esc, firm, ICONS, int, live, many, pct, short, signed, swatch, tons, zl } from './parts';

export type Tab = 'firm' | 'money' | 'rivals' | 'market' | 'goods' | 'transport' | 'trade' | 'cars' | 'ads' | 'goals' | 'help';
export const TABS: { id: Tab; name: string; icon: string }[] = [
  { id: 'firm', name: 'Firma', icon: ICONS.firm },
  { id: 'money', name: 'Finanse', icon: ICONS.money },
  { id: 'rivals', name: 'Konkurencja', icon: ICONS.rivals },
  { id: 'market', name: 'Rynek', icon: ICONS.market },
  { id: 'goods', name: 'Towary', icon: ICONS.goods },
  { id: 'transport', name: 'Transport', icon: ICONS.truck },
  { id: 'trade', name: 'Zagranica', icon: ICONS.ship },
  { id: 'cars', name: 'Auta', icon: ICONS.car },
  { id: 'ads', name: 'Reklama', icon: ICONS.ads },
  { id: 'goals', name: 'Cele', icon: ICONS.goal },
  { id: 'help', name: 'Pomoc', icon: ICONS.help },
];
/** Wybory zrobione w oknach. */
export interface Choice {
  tab: Tab;
  company: number; // otwarta firma w oknie konkurencji, -1 = ranking
  city: number; // miasto w oknie rynku, -1 = cały kraj
  asking: boolean; // pytanie o nową grę
  deal: Deal; // zlecenie, które gracz właśnie układa
  quit: string; // umowa, której zerwanie czeka na potwierdzenie
}
export interface Names {
  site: (id: string) => string;
  status: (v: Sim['state']['vehicles'][number]) => string;
  why: (id: string) => string;
  spot: (id: string) => string;
  thumb: (name: string, color: string) => string;
}

const LEDGER: Record<keyof Ledger, string> = {
  shop: 'Sprzedaż w sklepach', export: 'Eksport', import: 'Import', freight: 'Fracht za granicę', upkeep: 'Utrzymanie punktów i centrali', wages: 'Pensje', ads: 'Reklama', vehicles: 'Utrzymanie pojazdów', interest: 'Odsetki', invest: 'Inwestycje',
};
const go = (id: string, text: string) => `<button class="cell" data-do="site" data-a="${id}">${text}</button>`;
const alive = (sim: Sim) => sim.state.companies.filter((c) => !c.bankrupt);

/** Klucz przebudowy i treść okna. */
export function windowOf(sim: Sim, c: Choice, n: Names): { key: string; html: () => string } {
  const s = sim.state;
  const own = `${sim.changes}|${s.vehicles.filter((v) => v.owner === ME).length}`;
  const month = Math.floor(s.day / DAYS_PER_MONTH);
  switch (c.tab) {
    case 'firm': return { key: own, html: () => firmWindow(sim, n) };
    case 'money': return { key: `${month}|${sim.me.loan}|${sim.me.money > 0}`, html: () => moneyWindow(sim) };
    case 'rivals': return { key: `${c.company}|${month}|${sim.changes}|${Math.floor(sim.me.money / 20_000)}|${s.news.length ? s.news.at(-1)!.day : 0}`, html: () => (c.company < 0 ? rivalsWindow(sim) : companyWindow(sim, sim.company(c.company), n)) };
    case 'market': return { key: `${c.city}|${sim.changes}|${Math.floor(s.day / 5)}`, html: () => marketWindow(sim, c.city) };
    case 'goods': return { key: String(sim.changes), html: () => goodsWindow(sim) };
    case 'transport': return { key: own, html: () => transportWindow(sim, n) };
    case 'trade': return { key: `${JSON.stringify(c.deal)}|${c.quit}|${sim.changes}|${ordersOf(sim, ME).length}|${Math.floor(sim.me.money / 1000)}|${Math.floor(s.day / 10)}`, html: () => tradeWindow(sim, c.deal, c.quit) };
    case 'cars': return { key: `${sim.changes}|${Math.floor(s.day / 10)}|${CAR_IDS.map((m) => Number(sim.me.money >= sim.designPrice(m))).join('')}`, html: () => carsWindow(sim, n) };
    case 'ads': return { key: `${c.city}|${sim.changes}|${Math.floor(s.day / 10)}|${Math.floor(sim.me.money / 5000)}`, html: () => adsWindow(sim, Math.max(0, c.city), n) };
    case 'goals': return { key: s.goals.join(), html: () => goalsWindow(sim) };
    default: return { key: String(c.asking), html: () => helpWindow(sim, c.asking) };
  }
}

function firmWindow(sim: Sim, n: Names): string {
  const { me } = sim;
  const sites = sim.sitesOf(ME);
  const cars = sim.state.vehicles.filter((v) => v.owner === ME).length;
  const tile = (label: string, v: string) => `<div><b>${v}</b><small>${label}</small></div>`;
  return `<div class="who">${badge(me)}<div><h2>${esc(me.name)}</h2><p>${HQ[sim.hqLevel(ME) - 1]!.name} w mieście ${sim.map.cities[me.home]!.name}. Punkty w tym mieście mają o ${pct(HQ[sim.hqLevel(ME) - 1]!.saving)} niższe koszty.</p><button class="link" data-do="site" data-a="${me.hq}">Centrala i jej rozbudowa</button></div></div>
    <div class="tiles">${tile('wartość firmy', live(() => short(sim.worth())))}${tile('gotówka', live(() => short(me.money)))}${tile('zysk w zeszłym miesiącu', live(() => short(total(me.lastMonth))))}${tile('miejsce w kraju', live(() => `${place(sim, ME)} z ${alive(sim).length}`))}</div>
    <h3>${many(sites.length, 'punkt', 'punkty', 'punktów')} z ${sim.siteLimit(ME) > 900 ? 'dowolnej liczby' : sim.siteLimit(ME)} i ${many(cars, 'pojazd', 'pojazdy', 'pojazdów')}</h3>
    ${sites.length ? `<div class="wide"><table class="grid"><tr><th>Punkt</th><th>Praca</th><th>Ten miesiąc</th><th>Poprzedni</th><th class="t">Stan</th></tr>${sites.map((p) => {
      const st = sim.site(p.id);
      return `<tr><td>${go(p.id, n.site(p.id))}</td><td>${live(() => pct(st.running))}</td><td>${live(() => signed(st.month))}</td><td>${live(() => signed(st.last))}</td><td class="t">${live(() => (st.running < 0.9 ? cap(n.why(p.id)) : 'Pełna moc'))}</td></tr>`;
    }).join('')}</table></div><p class="hint">Zakłady wysyłają towar do Twoich sklepów bez faktury, więc u nich widać tylko koszty. Zarobek liczy się w sklepach i w porcie.</p>`
      : '<p>Nie masz jeszcze żadnego punktu. Na mapie białe etykiety z ceną oznaczają miejsca do kupienia. Dobry początek to farma mleczna, centrum logistyczne i sklep w pobliżu.</p>'}`;
}

export const ranking = (sim: Sim): Company[] => [...sim.state.companies].sort((a, b) => Number(a.bankrupt) - Number(b.bankrupt) || sim.worth(b.id) - sim.worth(a.id));
export const place = (sim: Sim, id: number): number => ranking(sim).findIndex((c) => c.id === id) + 1;

function moneyWindow(sim: Sim): string {
  const { me } = sim;
  const rows = Object.keys(LEDGER) as (keyof Ledger)[];
  return `<h2>Finanse</h2>
    <div class="cols"><div><table><tr><th></th><th>Ten miesiąc</th><th>Poprzedni</th></tr>${rows.map((k) => `<tr><td>${LEDGER[k]}</td><td>${live(() => zl(me.month[k]))}</td><td>${live(() => zl(me.lastMonth[k]))}</td></tr>`).join('')}
    <tr class="sum"><td>Razem</td><td>${live(() => zl(total(me.month, true)))}</td><td>${live(() => zl(total(me.lastMonth, true)))}</td></tr></table></div>
    <div><h3 class="first">Kredyt: ${zl(me.loan)}</h3><p class="hint">Bank pożyczy do ${zl(LOAN_MAX)}. Odsetki to 1% miesięcznie.</p>
    <div class="pair"><button class="second" data-do="loan" data-a="1" ${me.loan < LOAN_MAX ? '' : 'disabled'}>Pożycz ${zl(LOAN_STEP)}</button><button class="second" data-do="loan" data-a="-1" ${me.loan > 0 && me.money > 0 ? '' : 'disabled'}>Spłać</button></div>
    <h3>Wartość firmy</h3>${lines([me])}</div></div>`;
}

/** Wykres wartości firm w kolejnych miesiącach. Dokładne liczby pokazuje dymek, a bieżące tabela obok. */
function lines(list: Company[]): string {
  const len = Math.max(...list.map((c) => c.history.length));
  if (len < 2) return '<p class="hint">Wykres pojawi się po dwóch miesiącach.</p>';
  const [W, H, L, B] = [640, 220, 66, 24];
  const all = list.flatMap((c) => c.history);
  const lo = Math.min(0, ...all);
  const top = Math.max(1, ...all);
  const raw = (top - lo) / 3;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((k) => k * pow).find((k) => k >= raw)!;
  const min = Math.floor(lo / step) * step;
  const max = Math.ceil(top / step) * step;
  const x = (i: number) => L + (i / (len - 1)) * (W - L - 12);
  const y = (v: number) => 10 + (1 - (v - min) / (max - min)) * (H - B - 10);
  const ticks = Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => min + i * step);
  const data = list.map((c) => ({ name: c.name, color: c.color, v: [...Array(len - c.history.length).fill(null), ...c.history] }));
  return `<div class="plot" data-plot="${esc(JSON.stringify({ L, W, len, data }))}"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Wartość firm w kolejnych miesiącach">
    ${ticks.map((t) => `<line x1="${L}" x2="${W - 12}" y1="${y(t)}" y2="${y(t)}"/><text x="${L - 8}" y="${y(t) + 4}" text-anchor="end">${short(t).replace(' zł', '')}</text>`).join('')}
    <text x="${L}" y="${H - 5}">${len === 2 ? 'miesiąc temu' : `${len - 1} mies. temu`}</text><text x="${W - 12}" y="${H - 5}" text-anchor="end">teraz</text>
    ${data.map((d) => `<polyline stroke="${d.color}" points="${d.v.map((v, i) => (v === null ? '' : `${x(i).toFixed(1)},${y(v).toFixed(1)}`)).join(' ')}"/>`).join('')}
    <line class="cross" y1="10" y2="${H - B}" x1="0" x2="0"/></svg><div class="tip" hidden></div></div>`;
}

function rivalsWindow(sim: Sim): string {
  const list = ranking(sim);
  return `<h2>Konkurencja</h2>
    <div class="wide"><table class="grid"><tr><th></th><th class="t">Firma</th><th>Wartość</th><th>Zysk w zeszłym miesiącu</th><th>Punkty</th><th>Pojazdy</th><th class="t">Centrala</th></tr>${list.map((c, i) => `<tr class="${c.id === ME ? 'me' : ''}"><td>${c.bankrupt ? '' : i + 1}</td>
      <td class="t"><button class="cell" data-do="company" data-a="${c.id}">${firm(c)}</button></td>${c.bankrupt ? '<td colspan="5" class="t">zbankrutowała</td>' : `<td>${live(() => short(sim.worth(c.id)))}</td><td>${live(() => short(total(c.lastMonth)))}</td><td>${sim.sitesOf(c.id).length}</td><td>${live(() => sim.state.vehicles.filter((v) => v.owner === c.id).length)}</td><td class="t">${sim.map.cities[c.home]?.name ?? ''}</td>`}</tr>`).join('')}</table></div>
    <div class="cols"><div><h3>Wartość firm</h3>${lines(sim.state.companies.filter((c) => !c.bankrupt))}</div>
    <div><h3>Wiadomości z rynku</h3>${news(sim, () => true)}</div></div>`;
}

const news = (sim: Sim, pick: (company: number) => boolean) => {
  const list = sim.state.news.filter((q) => pick(q.company)).slice(-9).reverse();
  return list.length ? `<ul class="news">${list.map((q) => `<li>${q.company < 0 ? `<span class="badge town">${ICONS.firm}</span>` : badge(sim.company(q.company))}<span>${q.company < 0 ? '' : `<b>${esc(sim.company(q.company).name)}</b> `}${q.text}<small>${ago(sim.state.day - q.day)}</small></span></li>`).join('')}</ul>` : '<p class="hint">Na razie cisza.</p>';
};
const ago = (days: number) => (days < 1.5 ? 'dzisiaj' : `${Math.round(days)} dni temu`);

function companyWindow(sim: Sim, c: Company, n: Names): string {
  const about = RIVALS.find((r) => r.name === c.name)?.text ?? '';
  const sites = sim.sitesOf(c.id).sort((a, b) => sim.askingPrice(a.id) - sim.askingPrice(b.id));
  return `<button class="link" data-do="company" data-a="-1">Wróć do rankingu</button>
    <div class="who">${badge(c)}<div><h2>${esc(c.name)}</h2><p>${c.id === ME ? 'To Twoja firma.' : about} ${c.hq ? `${HQ[sim.hqLevel(c.id) - 1]!.name} w mieście ${sim.map.cities[c.home]!.name}.` : ''}</p></div></div>
    <div class="tiles"><div><b>${live(() => short(sim.worth(c.id)))}</b><small>wartość firmy</small></div><div><b>${live(() => short(total(c.lastMonth)))}</b><small>zysk w zeszłym miesiącu</small></div><div><b>${sites.length}</b><small>punkty</small></div></div>
    <div class="cols"><div><h3>Punkty</h3>${sites.length ? `<table class="grid"><tr><th>Punkt</th><th>${c.id === ME ? 'Wartość' : 'Odda za'}</th><th></th></tr>${sites.map((p) => {
      const price = c.id === ME ? sim.value(p.id) : sim.askingPrice(p.id);
      return `<tr><td>${go(p.id, n.site(p.id))}</td><td>${short(price)}</td><td>${c.id === ME ? '' : `<button class="small" data-do="offer" data-a="${p.id}" ${sim.me.money >= price ? '' : 'disabled'}>Kup</button>`}</td></tr>`;
    }).join('')}</table>` : '<p class="hint">Ta firma nie ma teraz żadnego punktu.</p>'}</div>
    <div><h3>Ostatnie ruchy</h3>${news(sim, (q) => q === c.id)}</div></div>`;
}

/** Udziały firm w sprzedaży; szare pole to drobne sklepy spoza firm. */
function marketWindow(sim: Sim, city: number): string {
  const cities = city < 0 ? sim.map.cities : [sim.map.cities[city]!];
  const firms = alive(sim);
  const row = (p: Retail) => {
    const demand = cities.reduce((a, c) => a + sim.demand(c.id, p), 0);
    const parts = firms.map((c) => ({ c, q: cities.reduce((a, t) => a + sim.share(t.id, p, c.id) * sim.demand(t.id, p), 0) / demand })).filter((q) => q.q > 0.004);
    const rest = Math.max(0, 1 - parts.reduce((a, q) => a + q.q, 0));
    const seg = (color: string, q: number, name: string) => `<i style="flex:${q.toFixed(4)};background:${color}" title="${esc(name)}: ${pct(q)}">${q > 0.12 ? pct(q) : ''}</i>`;
    const price = cities.reduce((a, c) => a + sim.state.cities[c.id]!.local[p], 0) / cities.length;
    return `<tr><td>${swatch(p)}${PRODUCTS[p].name}</td><td>${tons(demand * DAYS_PER_MONTH)}</td><td>${zl(price)}</td><td class="share"><div class="stack">${parts.map((q) => seg(q.c.color, q.q, q.c.name)).join('')}${rest > 0.004 ? seg('#c9c3c1', rest, 'Drobne sklepy') : ''}</div></td></tr>`;
  };
  const here = city < 0 ? [] : sim.retailIn(city);
  return `<h2>Rynek</h2>
    <label class="row">Miasto <select id="marketCity" data-market>${[`<option value="-1" ${city < 0 ? 'selected' : ''}>Cały kraj</option>`, ...sim.map.cities.map((c) => `<option value="${c.id}" ${c.id === city ? 'selected' : ''}>${c.name}, ${CITIES[c.kind].title}</option>`)].join('')}</select></label>
    ${city < 0 ? '' : `<p>${CITY_ROLE[cities[0]!.kind].text}</p>`}
    <div class="legend">${firms.map((c) => `<span><i class="dot" style="background:${c.color}"></i>${esc(c.name)}</span>`).join('')}<span><i class="dot" style="background:#c9c3c1"></i>Drobne sklepy</span></div>
    <div class="wide"><table class="grid market"><tr><th>Towar</th><th>Popyt miesięcznie</th><th>Cena w drobnych sklepach</th><th class="t">Udział w sprzedaży</th></tr>${RETAIL_IDS.map(row).join('')}</table></div>
    ${here.length ? `<h3>Punkty handlowe</h3><div class="wide"><table class="grid"><tr><th>Sklep</th><th class="t">Właściciel</th><th>Przyciąganie klientów</th></tr>${here.map((id) => {
      const { owner } = sim.site(id);
      return `<tr><td>${go(id, sim.def(id).name)}</td><td class="t">${owner < 0 ? `do kupienia za ${zl(sim.def(id).price)}` : firm(sim.company(owner))}</td><td>${sim.pull(id).toFixed(1).replace('.', ',')}</td></tr>`;
    }).join('')}</table></div>` : ''}`;
}

function goodsWindow(sim: Sim): string {
  const made = (p: Product) => sim.map.places.reduce((a, q) => a + (sim.site(q.id).owner >= 0 && sim.def(q.id).makes ? sim.output(q.id, p) : 0), 0) * DAYS_PER_MONTH;
  const need = (p: Product) => (p in RETAIL ? sim.map.cities.reduce((a, c) => a + sim.demand(c.id, p as Retail), 0) * DAYS_PER_MONTH : null);
  const where = (p: Product) => (Object.keys(SITES) as SiteType[]).filter((t) => !isHub(t) && !isHq(t) && (LINES[t as Works]?.list.some((l) => p in l.recipe.in) ?? SITES[t].accepts.includes(p))).map((t) => SITES[t].name.toLowerCase()).join(', ');
  return `<h2>Towary</h2><p>Kto co robi, z czego i gdzie to sprzedać. Ceny są za tonę.</p>
    <div class="wide"><table class="grid goods"><tr><th>Towar</th><th class="t">Powstaje w</th><th class="t">Z czego</th><th class="t">Kto przyjmie</th><th>Skup w porcie</th><th>Import</th><th>Zwykła cena w sklepie</th><th>Firmy robią miesięcznie</th><th>Klienci chcą miesięcznie</th></tr>${PRODUCT_IDS.map((p) => {
      const { type, line } = MAKERS[p];
      const parts = Object.entries(defOf(type, line).recipe!.in) as [Product, number][];
      const q = need(p);
      return `<tr><td>${swatch(p)}${PRODUCTS[p].name}</td><td class="t"><button class="cell" data-do="show" data-a="${type}">${SITES[type].name}</button></td><td class="t">${parts.map(([i, k]) => `${PRODUCTS[i].name.toLowerCase()}${k === 1 ? '' : ` (${String(k).replace('.', ',')} t na tonę)`}`).join(', ') || 'z natury'}</td><td class="t">${where(p)}</td><td>${live(() => zl(sim.exportPrice(p)))}</td><td>${IMPORTS.includes(p) ? live(() => zl(sim.importPrice(p))) : ''}</td><td>${p in RETAIL ? zl(RETAIL[p as Retail].ref) : ''}</td><td>${live(() => tons(made(p)))}</td><td>${q === null ? '' : live(() => tons(need(p)!))}</td></tr>`;
    }).join('')}</table></div>`;
}

function transportWindow(sim: Sim, n: Names): string {
  const list = sim.state.vehicles.filter((v) => v.owner === ME);
  return `<h2>Transport</h2>${list.length ? `<div class="wide"><table class="grid"><tr><th>Pojazd</th><th class="t">Trasa</th><th class="t">Towar</th><th>Ładunek</th><th class="t">Stan</th></tr>${list.map((v) => `<tr><td><button class="cell" data-do="vehicle" data-a="${v.id}">${v.kind === 'wagon' ? cap(many(v.count, 'wagon', 'wagony', 'wagonów')) : `${VEHICLES[v.kind].name} nr ${v.id}`}</button></td><td class="t">${n.site(v.from)} – ${n.site(v.to)}</td><td class="t">${swatch(v.product)}${PRODUCTS[v.product].name}</td><td>${live(() => tons(v.cargo))}${bar(() => v.cargo / sim.capacityOf(v))}</td><td class="t">${live(() => cap(n.status(v)))}</td></tr>`).join('')}</table></div>`
    : '<p>Nie masz jeszcze pojazdów. Kupisz je w panelu zakładu, który ma coś wysyłać, albo w porcie, gdy chcesz sprowadzić surowiec.</p>'}`;
}

/** Katalog modeli: projekty, odświeżanie i co się gdzie podoba. */
function carsWindow(sim: Sim, n: Names): string {
  const { me } = sim;
  const plants = sim.sitesOf(ME).filter((p) => p.type === 'carplant');
  const likes = (m: CarModel) => {
    const list = Object.entries(CARS[m].taste).filter(([, k]) => k > 1.08).sort((a, b) => b[1] - a[1]).map(([kind]) => sim.map.cities.filter((c) => c.kind === kind).map((c) => c.name)).flat();
    return list.slice(0, 4).join(', ');
  };
  const card = (m: CarModel) => {
    const def = CARS[m];
    const age = sim.carAge(m);
    const price = sim.designPrice(m);
    const can = me.money >= price;
    const made = plants.filter((p) => sim.site(p.id).models.slice(0, sim.site(p.id).level).includes(m)).length;
    const state = age === null ? '' : age < 0 ? `<p class="tag">Projekt: ${left(-age)}</p>${bar(() => 1 + (sim.carAge(m) ?? 0) / DESIGN_DAYS, 'work')}`
      : `<p class="tag">${made ? `W produkcji${made > 1 ? ` w ${made} fabrykach` : ''}` : 'Gotowy do produkcji'}</p><div class="stock"><span>Nowość</span><span class="num">${sim.fresh(m) >= 1.09 ? 'świeży' : sim.fresh(m) > 0.95 ? 'znany' : 'przestarzały'}</span>${bar(() => (sim.fresh(m) - 0.6) / 0.5)}</div>`;
    const button = age === null ? `<button class="go" data-do="design" data-a="${m}" ${can ? '' : 'disabled'}>${can ? `Zaprojektuj za ${zl(price)}` : `Brakuje ${zl(price - me.money)}`}</button>`
      : age >= FACELIFT.after ? `<button class="second" data-do="design" data-a="${m}" ${can ? '' : 'disabled'}>Odśwież za ${zl(price)}</button>` : '';
    return `<li class="${age === null ? '' : 'own'}"><img src="${n.thumb(`auto_${m}`, me.color)}" alt="" width="180" height="90"><h3>${def.name}</h3><p>${def.text}</p>
      <dl><dt>Zwykła cena za tonę</dt><dd>${zl(RETAIL.car.ref * def.value)}</dd><dt>Zużycie blachy i plastiku</dt><dd>${pct(def.material)}</dd><dt>Tempo produkcji</dt><dd>${pct(def.pace)}</dd>${me.soldCars[m] ? `<dt>Sprzedano</dt><dd>${live(() => tons(me.soldCars[m] ?? 0))}</dd>` : ''}</dl>
      <p class="hint">Najchętniej kupią: ${likes(m)}.</p>${state}${button}</li>`;
  };
  return `<h2>Modele aut</h2><p>Projekt trwa ${DESIGN_DAYS} dni. Gotowy model wybierasz w fabryce samochodów, na każdej linii inny, a sprzedaje go salon. Po roku model zaczyna się starzeć i warto go odświeżyć. Kilka modeli w jednym salonie przyciąga więcej klientów.</p>
    ${plants.length ? `<p>Twoje fabryki: ${plants.map((p) => go(p.id, `${n.site(p.id)} (${[...new Set(sim.site(p.id).models.slice(0, sim.site(p.id).level))].map((m) => CARS[m].name.toLowerCase()).join(', ')})`)).join(' ')}</p>` : '<p class="hint">Nie masz jeszcze fabryki samochodów.</p><button class="link" data-do="show" data-a="carplant">Znajdź fabrykę na sprzedaż</button>'}
    <ul class="cars">${CAR_IDS.map(card).join('')}</ul>`;
}

/** Miejsca na reklamę w jednym mieście: co daje, ile kosztuje i kto je ma. */
function adsWindow(sim: Sim, city: number, n: Names): string {
  const c = sim.map.cities[city]!;
  const list = sim.spotsIn(city);
  const shops = sim.retailIn(city).filter((id) => sim.site(id).owner === ME).length;
  const income = () => sim.retailIn(city).reduce((a, id) => a + (sim.site(id).owner === ME ? RETAIL_IDS.reduce((q, p) => q + (sim.site(id).sales[p] ?? 0) * sim.priceOf(id, p), 0) : 0), 0) * DAYS_PER_MONTH;
  const mine = sim.state.ads.filter((a) => a.owner === ME);
  const row = (id: string) => {
    const a = sim.ad(id);
    const price = sim.adPrice(id);
    const own = a?.owner === ME;
    const can = sim.me.money >= price && (!a || (own && a.until - sim.state.day <= AD_DAYS));
    return `<tr class="${own ? 'me' : ''}"><td><button class="cell" data-do="ad" data-a="${id}">${n.spot(id)}</button></td><td>+${(sim.adPower(id) * 100).toFixed(1).replace('.', ',')}%</td><td>${zl(price)}</td><td class="t">${a ? `${firm(sim.company(a.owner))} ${live(() => left(a.until - sim.state.day))}` : 'wolne'}</td><td>${a && !own ? '' : `<button class="small" data-do="buyAd" data-a="${id}" ${can ? '' : 'disabled'}>${own ? 'Przedłuż' : 'Wykup'}</button>`}</td></tr>`;
  };
  return `<h2>Reklama</h2><p>Każde wykupione miejsce podnosi przychód Twoich sklepów w tym mieście, w miasteczku o 1%, w wielkim mieście nawet o 5%. Umowa trwa 6 miesięcy.</p>
    <label class="row">Miasto <select data-market>${sim.map.cities.map((q) => {
      const k = mine.filter((a) => sim.spot(a.spot).city === q.id).length;
      return `<option value="${q.id}" ${q.id === city ? 'selected' : ''}>${q.name}, ${CITIES[q.kind].title}${k ? `, Twoje reklamy: ${k}` : ''}</option>`;
    }).join('')}</select></label>
    <div class="tiles"><div><b>+${pct1(sim.adBoost(city, ME))}</b><small>Twój przychód z reklam</small></div><div><b>${live(() => short(income() * sim.adBoost(city, ME)))}</b><small>tyle dają miesięcznie</small></div><div><b>${int(sim.state.cities[city]!.population)}</b><small>mieszkańców</small></div></div>
    ${shops ? '' : `<p class="hint">W mieście ${c.name} nie masz jeszcze sklepu, więc reklama na razie nic tu nie da.</p>`}
    ${AD_KINDS.map((k) => {
      const some = list.filter((q) => q.kind === k);
      return some.length ? `<h3>${ADS[k].many}</h3><p class="hint">${ADS[k].text}</p><div class="wide"><table class="grid ads"><tr><th>Miejsce</th><th>Przychód</th><th>Cena za 6 miesięcy</th><th class="t">Kto się reklamuje</th><th></th></tr>${some.map((q) => row(q.id)).join('')}</table></div>` : '';
    }).join('')}
    <p class="hint">Gdy miasto urośnie, dojdą nowe linie, przystanki i tablice.</p>`;
}
export const pct1 = (v: number) => `${(v * 100).toFixed(1).replace('.', ',')}%`;
export const left = (days: number) => (days < 30 ? `jeszcze ${many(Math.max(1, Math.ceil(days)), 'dzień', 'dni', 'dni')}` : `jeszcze ${many(Math.round(days / 30), 'miesiąc', 'miesiące', 'miesięcy')}`);

function goalsWindow(sim: Sim): string {
  const { goals } = sim.state;
  return `<h2>Cele</h2><p>Za osiągnięcie celu firma dostaje nagrodę.</p><ul class="goals">${GOALS.map((g) => `<li class="${goals.includes(g.id) ? 'done' : ''}"><span>${g.text}</span><small>${goals.includes(g.id) ? 'osiągnięty' : g.reward ? `nagroda ${zl(g.reward)}` : ''}</small></li>`).join('')}</ul>`;
}

function helpWindow(sim: Sim, asking: boolean): string {
  return `<h2>Jak grać</h2><div class="cols"><div>
    <p>Kupuj zakłady i sklepy, woź między nimi towar i zarabiaj na sprzedaży. Inne firmy robią to samo i wykupują punkty w okolicy. Budynki każdej firmy mają obrys w jej kolorze.</p>
    <h3>Na początek</h3>
    <p>Kup farmę mleczną, centrum logistyczne i mały sklep w pobliżu. W panelu farmy kup furgon i wyślij mleko do centrum logistycznego, a stamtąd do sklepu. Tak samo działają ziemniaki i warzywa z pól, a zboże idzie do młyna. Potem sięgnij po pieczywo, meble, narzędzia, telewizory, a na końcu samochody.</p>
    <p>Każdy pojazd ma przydział: skąd, dokąd i co wozi. Możesz go zmienić w każdej chwili, nic przy tym nie ginie. Z jednego punktu wyślesz towar do ilu sklepów chcesz, byle w zasięgu, a zasięg rośnie z poziomem. Centrum logistyczne zbiera różne towary i jednym autem dowiezie do sklepu to, czego w nim brakuje.</p>
    <p>Żółty wykrzyknik nad punktem znaczy, że coś w nim nie działa. Kliknij punkt, a panel powie co.</p>
    <h3>Centrala i miasta</h3>
    <p>Od wielkości centrali zależy, ile punktów możesz mieć. Rozbuduj ją albo kup większy teren. Miejsca pracy w centrali i pełne półki w sklepach przyciągają mieszkańców, więc miasto się rozrasta i powstają w nim nowe punkty.</p>
    <h3>Wnętrza</h3>
    <p>W panelu swojego punktu wybierz „Wejdź do środka”. Dostawisz tam regały, maszyny i ozdoby, zatrudnisz ludzi i ustalisz pensje. Półka musi mieć wolne dojście od wejścia, a kasjer miejsce za ladą.</p>
    <h3>Konkurencja</h3>
    <p>Klienci wybierają sklep według ceny i wielkości. Punkt innej firmy możesz odkupić, ale zapłacisz więcej niż za wolny. Gdy firma zbankrutuje, jej punkty znów są do kupienia.</p>
    <h3>Port, lotnisko i kolej</h3>
    <p>Są wspólne dla wszystkich. Do ogólnych pociągów doczepiasz własne wagony, które opłacają się na dużych odległościach. Port skupuje każdy towar i sprowadza surowce od ręki. Lepsze ceny dają zlecenia w oknie Zagranica: statkiem, najlepiej we własnych kontenerach, albo szybkim i drogim samolotem.</p></div><div>
    <h3 class="first">Sterowanie</h3>
    <dl><dt>Przesuwanie</dt><dd>przeciąganie, WSAD lub strzałki</dd><dt>Przybliżanie</dt><dd>kółko myszy, dwa palce, + i -</dd><dt>Skok w inne miejsce</dt><dd>mała mapa</dd><dt>Pauza</dt><dd>spacja</dd><dt>Tempo</dt><dd>1, 2, 3</dd><dt>Obrót mebla</dt><dd>R</dd></dl>
    <h3>Świat nr ${sim.map.seed}</h3>
    <p class="hint">Gra zapisuje się sama w tej przeglądarce. Każdy nowy świat ma inne miasta, rzeki i lasy.</p>
    ${asking ? '<p>Obecna firma przepadnie.</p><button class="go" data-do="world">Załóż nową firmę</button>' : '<button class="second" data-do="ask">Nowa gra</button>'}
    <p class="hint">Mieszkańców w kraju: ${int(sim.state.cities.reduce((a, c) => a + c.population, 0))}. Modele pojazdów, ludzi i mebli: Polyfork, licencja CC BY 4.0.</p></div></div>`;
}

/** Dymek i pionowa linia na wykresach. */
export function watchPlots(root: HTMLElement): void {
  const hide = () => root.querySelectorAll<HTMLElement>('.tip').forEach((t) => {
    t.hidden = true;
    t.parentElement!.classList.remove('hot');
  });
  root.addEventListener('pointermove', (e) => {
    const plot = (e.target as HTMLElement).closest<HTMLElement>('.plot');
    if (!plot) return hide();
    const { L, W, len, data } = JSON.parse(plot.dataset.plot!) as { L: number; W: number; len: number; data: { name: string; color: string; v: (number | null)[] }[] };
    const r = plot.getBoundingClientRect();
    const i = Math.min(len - 1, Math.max(0, Math.round((((e.clientX - r.left) / r.width) * W - L) / (W - L - 12) * (len - 1))));
    const x = L + (i / (len - 1)) * (W - L - 12);
    const cross = plot.querySelector('.cross')!;
    cross.setAttribute('x1', String(x));
    cross.setAttribute('x2', String(x));
    plot.classList.add('hot');
    const tip = plot.querySelector<HTMLElement>('.tip')!;
    tip.innerHTML = `<b>${i === len - 1 ? 'Teraz' : `${len - 1 - i} mies. temu`}</b>${data.filter((d) => d.v[i] !== null).sort((a, b) => b.v[i]! - a.v[i]!).map((d) => `<span><i class="dot" style="background:${d.color}"></i>${esc(d.name)}<em>${short(d.v[i]!)}</em></span>`).join('')}`;
    tip.hidden = false;
    tip.style.left = `${Math.min(r.width - tip.offsetWidth, Math.max(0, (x / W) * r.width + (x > W / 2 ? -tip.offsetWidth - 10 : 10)))}px`;
  });
  root.addEventListener('pointerleave', hide);
}
