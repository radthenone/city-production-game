// Interfejs mapy: pasek górny, menu firmy, etykiety nad budynkami i panel zaznaczonego miejsca. Zwykły DOM, bez bibliotek.
import {
  CITY_ROLE, DAYS_PER_MONTH, IMPORTS, PRODUCTS, PRODUCT_IDS, RETAIL, RETAIL_IDS, SELL_BACK, SITES, VEHICLES, VEHICLE_KINDS,
  type Product, type Retail, type VehicleKind,
} from '../sim/config';
import { GOALS, ME, total, type Notice, type Route, type Sim, type Vehicle } from '../sim/sim';
import type { Thumbs } from '../view/assets';
import type { MapCamera } from '../view/camera';
import { px, py } from '../view/scene';
import { CITIES, type SiteType } from '../world/catalog';
import type { Place } from '../world/gen';
import { $, badge, bar, cap, esc, firm, ICONS, int, km, live, logo, Pane, pct, short, signed, swatch, tons, zl } from './parts';
import { place, ranking, TABS, watchPlots, windowOf, type Choice, type Names, type Tab } from './windows';

export type Selection = { kind: 'site'; id: string } | { kind: 'vehicle'; id: number } | { kind: 'city'; id: number } | null;
interface Mark {
  el: HTMLButtonElement;
  x: number;
  y: number;
  city: boolean;
  w: number;
}
const LOW = 0.24; // poniżej tej skali punkty firm to same znaki

export class Hud {
  selection: Selection = null;
  /** Otwarte okno menu; null = widać mapę. */
  choice: Choice | null = null;
  speed = 1;
  private kind: VehicleKind = 'truck_small';
  private target = ''; // tylko świadomy wybór gracza; inaczej podpowiadamy najbliższy cel
  private selling = ''; // punkt, którego sprzedaż czeka na potwierdzenie
  private marks = new Map<string, Mark>();
  private sim!: Sim;
  private readonly top = new Pane($('top'));
  private readonly panel = new Pane($('panel'));
  private readonly window = new Pane($('window'));
  private readonly names: Names = { site: (id) => this.name(id), status: (v) => this.status(v), why: (id) => this.why(id) };

  constructor(private readonly thumbs: Thumbs, private readonly roof: (p: Place) => number, private readonly on: { select: (s: Selection) => void; found: () => void; zoom: (k: number) => void }) {
    $('zoom').innerHTML = `<button data-do="zoom" data-a="1.5" aria-label="Przybliż" title="Przybliż">${ICONS.plus}</button><button data-do="zoom" data-a="0.67" aria-label="Oddal" title="Oddal">${ICONS.minus}</button>`;
    $('menu').innerHTML = TABS.map((t) => `<button data-do="tab" data-a="${t.id}">${t.icon}<span>${t.name}</span></button>`).join('');
    watchPlots($('window'));
    document.addEventListener('click', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-do]');
      if (el && !(el as HTMLButtonElement).disabled) this.act(el.dataset.do!, el.dataset.a ?? '');
    });
    document.addEventListener('input', (e) => {
      const el = e.target as HTMLInputElement;
      if (el.dataset.price) this.sim.setPrice(el.dataset.site!, el.dataset.price as Retail, Number(el.value));
      if (el.dataset.market !== undefined && this.choice) {
        this.choice.city = Number(el.value);
        this.refresh(true);
      }
      if (el.dataset.target !== undefined) {
        this.target = el.value;
        this.refresh(true);
      }
      if (el.dataset.reroute) {
        this.sim.reroute(Number(el.dataset.reroute), this.route(el.value));
        this.refresh(true);
      }
    });
    addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || !$('found').hidden) return;
      if (e.code === 'Space') {
        e.preventDefault();
        this.setSpeed(this.speed ? 0 : 1);
      } else if (e.code === 'Escape') {
        if (this.choice) this.open(null);
        else this.on.select(null);
      } else if (['Digit1', 'Digit2', 'Digit3'].includes(e.code)) this.setSpeed([1, 2, 4][Number(e.code.slice(5)) - 1]!);
    });
  }

  /** Podpina nowy świat. */
  load(sim: Sim): void {
    this.sim = sim;
    this.selection = this.choice = null;
    this.panel.key = this.window.key = this.goalKey = '';
    this.target = this.selling = '';
    $('goals').innerHTML = $('toasts').innerHTML = '';
    this.buildTop();
    this.buildMarks();
    this.setSpeed(this.speed);
    this.refresh(true);
  }

  private route(a: string): Route {
    const [from, to, product] = a.split('>') as [string, string, Product];
    return { from, to, product };
  }

  /** Nazwa z miastem, a gdy w mieście są dwa takie same zakłady, także z numerem. */
  private name(id: string): string {
    const { sim } = this;
    const same = sim.map.places.filter((p) => p.type === sim.type(id) && p.city === sim.place(id).city);
    return `${sim.name(id)}${same.length > 1 ? ` ${same.findIndex((p) => p.id === id) + 1}` : ''}`;
  }

  open(tab: Tab | null, more: Partial<Choice> = {}): void {
    this.choice = tab ? { tab, company: -1, city: this.selection?.kind === 'city' ? this.selection.id : this.sim.me.home, asking: false, ...more } : null;
    this.window.key = '';
    this.refresh(true);
  }

  private act(what: string, a: string): void {
    const { sim } = this;
    if (what !== 'sellSite') this.selling = '';
    switch (what) {
      case 'speed': return this.setSpeed(Number(a));
      case 'zoom': return this.on.zoom(Number(a));
      case 'close': return this.on.select(null);
      case 'tab': return this.open(this.choice?.tab === a && this.choice.company < 0 ? null : (a as Tab));
      case 'shut': return this.open(null);
      case 'company': return this.open('rivals', { company: Number(a) });
      case 'marketOf': return this.open('market', { city: Number(a) });
      case 'site': this.target = ''; this.choice = null; return this.on.select({ kind: 'site', id: a });
      case 'city': this.choice = null; return this.on.select({ kind: 'city', id: Number(a) });
      case 'vehicle': this.choice = null; return this.on.select({ kind: 'vehicle', id: Number(a) });
      case 'show': {
        const id = this.find(a as SiteType);
        return id ? this.act('site', id) : this.toast({ text: 'Wszystkie takie punkty są już zajęte. Możesz odkupić punkt od konkurencji.', tone: 'info' });
      }
      case 'buy': sim.buySite(a); break;
      case 'offer': {
        const from = sim.company(sim.site(a).owner).name;
        if (sim.takeOver(a)) this.toast({ text: `${from} sprzedaje Ci punkt: ${this.name(a)}`, tone: 'good' });
        break;
      }
      case 'sellSite': {
        if (this.selling === a) {
          sim.sellSite(a);
          this.selling = '';
        } else this.selling = a;
        break;
      }
      case 'upgrade': sim.upgrade(a); break;
      case 'kind': this.kind = a as VehicleKind; this.target = ''; break;
      case 'send': {
        const v = sim.buyVehicle(this.kind, this.route(a));
        if (v) this.toast({ text: `${VEHICLES[v.kind].name} rusza: ${this.name(v.from)} – ${this.name(v.to)}`, tone: 'info' });
        break;
      }
      case 'sell': sim.sellVehicle(Number(a)); return this.on.select(null);
      case 'loan': sim.borrow(Number(a) > 0 ? 1 : -1); break;
      case 'ask': if (this.choice) this.choice.asking = true; break;
      case 'world': return this.on.found();
    }
    this.refresh(true);
  }

  /** Wolny punkt danego rodzaju, najbliżej tego, co gracz już ma. */
  private find(type: SiteType): string | undefined {
    const { sim } = this;
    const mine = sim.map.places.filter((p) => sim.site(p.id).owner === ME);
    const score = (id: string) => Math.min(...mine.map((m) => sim.far(m.id, id)));
    return sim.map.places.filter((p) => p.type === type && sim.site(p.id).owner < 0).map((p) => p.id).sort((a, b) => score(a) - score(b))[0];
  }

  setSpeed(s: number): void {
    this.speed = s;
    document.querySelectorAll<HTMLElement>('[data-do=speed]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.a) === s)));
  }

  private buildTop(): void {
    const { sim } = this;
    const { me } = sim;
    const btn = (v: number, i: string, t: string) => `<button data-do="speed" data-a="${v}" aria-pressed="${v === 1}" aria-label="${t}" title="${t}">${i}</button>`;
    this.top.set('top', () => `
      <button class="brand" data-do="tab" data-a="firm" title="Twoja firma">${badge(me)}<b>${esc(me.name)}</b></button>
      <button class="money" data-do="tab" data-a="money" title="Finanse"><b>${live(() => zl(me.money))}</b><small>${live(() => (sim.state.day < DAYS_PER_MONTH ? 'pierwszy miesiąc' : `${signed(total(me.lastMonth))} w zeszłym miesiącu`))}</small></button>
      <button class="fact" data-do="tab" data-a="rivals" title="Konkurencja"><b>${live(() => `${place(sim, ME)}. miejsce`)}</b><small>${live(() => `z ${ranking(sim).filter((c) => !c.bankrupt).length} firm w kraju`)}</small></button>
      <div class="fact date"><b>${live(() => {
        const d = Math.floor(sim.state.day);
        return `Rok ${Math.floor(d / 360) + 1}, miesiąc ${(Math.floor(d / 30) % 12) + 1}`;
      })}</b><small>${live(() => `dzień ${(Math.floor(sim.state.day) % 30) + 1}`)}</small></div>
      <div class="speed" role="group" aria-label="Tempo gry">${btn(0, ICONS.pause, 'Pauza (spacja)')}${btn(1, ICONS.x1, 'Tempo x1')}${btn(2, ICONS.x2, 'Tempo x2')}${btn(4, ICONS.x4, 'Tempo x4')}</div>`, true);
  }

  // --- etykiety nad budynkami -------------------------------------------------------------
  private buildMarks(): void {
    const box = $('marks');
    box.innerHTML = '';
    this.marks.clear();
    const add = (key: string, what: string, a: string, x: number, y: number, city: boolean) => {
      const el = document.createElement('button');
      el.className = city ? 'mark town' : 'mark';
      el.dataset.do = what;
      el.dataset.a = a;
      el.hidden = true;
      box.append(el);
      this.marks.set(key, { el, x, y, city, w: 0 });
    };
    for (const c of this.sim.map.cities) add(`city${c.id}`, 'city', String(c.id), px(c.x, c.y), py(c.x, c.y), true);
    for (const p of this.sim.map.places) add(p.id, 'site', p.id, px(p.x + p.w / 2, p.y + p.d / 2), py(p.x, p.y) - this.roof(p), false);
  }

  /** Z daleka miasta i znaki firm, z bliska nazwy działalności, a wolne punkty dopiero po przybliżeniu. */
  placeMarks(cam: MapCamera): void {
    const [w, h] = [innerWidth, innerHeight];
    const low = cam.zoom < LOW;
    if ($('marks').classList.toggle('low', low) !== this.low) {
      this.low = low;
      for (const m of this.marks.values()) m.w = 0;
    }
    const taken: [number, number, number][] = [];
    const list: { m: Mark; rank: number; sel: boolean; x: number; y: number }[] = [];
    for (const [id, m] of this.marks) {
      const p = cam.toScreen(m.x, m.y);
      const sel = this.selection?.kind === 'site' && this.selection.id === id;
      let on = p.x > -60 && p.x < w + 60 && p.y > 50 && p.y < h + 40;
      let rank = 0;
      if (m.city) {
        on &&= cam.zoom < 0.5;
        rank = cam.zoom < 0.38 ? 1 : 9;
      } else if (on) {
        const type = this.sim.type(id);
        const { owner } = this.sim.site(id);
        const from = owner >= 0 ? 0.09 : type === 'port' ? 0.13 : type === 'hq' ? 9 : type === 'kiosk' ? 0.55 : SITES[type].pull ? 0.42 : 0.26;
        on = sel || cam.zoom > from;
        rank = owner === ME ? 2 : owner > 0 ? 3 : 4;
      }
      if (on) list.push({ m, rank: sel ? 0 : rank, sel, ...p });
      else if (!m.el.hidden) m.el.hidden = true;
    }
    list.sort((a, b) => a.rank - b.rank);
    for (const { m, sel, x, y } of list) {
      // zachodzące na siebie etykiety ustępują ważniejszym
      const half = (m.w || (low && !m.city ? 26 : 110)) / 2;
      const tall = m.city ? 44 : low ? 24 : 40;
      const on = sel || !taken.some(([tx, ty, q]) => Math.abs(tx - x) < q + half + 3 && Math.abs(ty - y) < tall);
      if (on) taken.push([x, y, half]);
      if (m.el.hidden === on) m.el.hidden = !on;
      if (!on) continue;
      m.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      if (!m.w) m.w = m.el.offsetWidth;
    }
  }
  private low = false;

  private updateMarks(): void {
    const { sim } = this;
    for (const [id, m] of this.marks) {
      let state = 'town';
      let html: string;
      let color = '';
      if (m.city) {
        const c = sim.map.cities[Number(id.slice(4))]!;
        html = `<b>${c.name}</b><small>${CITIES[c.kind].title}, ${int(Math.round(sim.state.cities[c.id]!.population / 100) * 100)}</small>`;
      } else {
        const { owner, running } = sim.site(id);
        const def = sim.def(id);
        if (owner >= 0) {
          const c = sim.company(owner);
          color = c.color;
          const idle = owner === ME && sim.type(id) !== 'hq' && running < 0.12;
          state = idle ? 'idle' : 'own';
          html = `<b>${logo(c.logo)}<i>${def.name}</i></b><small>${idle ? this.why(id) : esc(c.name)}</small>`;
        } else {
          state = def.price === 0 ? 'public' : 'sale';
          html = `<b><i>${def.name}</i></b>${def.price ? `<small>${zl(def.price)}</small>` : ''}`;
        }
      }
      if (m.el.dataset.state !== state || m.el.dataset.html !== html || m.el.dataset.color !== color) {
        Object.assign(m.el.dataset, { state, html, color });
        m.el.style.setProperty('--firm', color);
        m.el.innerHTML = html;
        m.w = 0;
      }
      m.el.classList.toggle('sel', this.selection?.kind === 'site' && this.selection.id === id);
    }
  }

  /** Dlaczego punkt nie pracuje na pełnych obrotach. */
  private why(id: string): string {
    const { recipe, accepts } = this.sim.def(id);
    const { stock } = this.sim.site(id);
    const missing = (recipe ? (Object.keys(recipe.in) as Product[]) : accepts).filter((p) => (stock[p] ?? 0) < 0.1);
    if (!recipe && missing.length === accepts.length) return 'puste półki';
    if (missing.length) return `brakuje: ${missing.map((p) => PRODUCTS[p].name.toLowerCase()).join(', ')}`;
    return recipe && (stock[recipe.out] ?? 0) >= this.sim.capacity(id) - 0.5 ? 'pełny magazyn' : 'rusza';
  }

  // --- odświeżanie --------------------------------------------------------------------------
  refresh(force = false): void {
    const { sim } = this;
    for (const n of sim.notices.splice(0)) this.toast(n);
    this.top.set('top', () => '');
    $('top').classList.toggle('red', sim.me.money < 0);
    this.updateMarks();
    this.renderGoals();
    if (sim.me.bankrupt) {
      $('window').hidden = false;
      this.window.set('bankrupt', () => `<div class="scroll"><h2>Koniec gry</h2><p>Firma ${esc(sim.me.name)} była trzy miesiące z rzędu na minusie i bank ją zamknął. Doszła do ${Math.floor(sim.state.day / 30)}. miesiąca.</p><button class="go" data-do="world">Załóż nową firmę</button></div>`);
      return;
    }
    const w = this.choice;
    $('window').hidden = !w;
    document.body.classList.toggle('windowed', !!w);
    document.querySelectorAll<HTMLElement>('#menu button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.a === w?.tab)));
    if (w) {
      const { key, html } = windowOf(sim, w, this.names);
      this.window.set(`${w.tab}|${w.company}|${key}`, () => `<button class="close" data-do="shut" aria-label="Zamknij">${ICONS.close}</button><div class="scroll">${html()}</div>`, force);
    }
    const sel = this.selection;
    $('panel').hidden = !sel;
    document.body.classList.toggle('open', !!sel);
    if (!sel) this.panel.key = '';
    else if (sel.kind === 'site') this.renderSite(sel.id, force);
    else if (sel.kind === 'vehicle') this.renderVehicle(sel.id, force);
    else this.renderCity(sel.id, force);
  }

  private setPanel(key: string, html: () => string, force: boolean): void {
    this.panel.set(key, () => `<button class="close" data-do="close" aria-label="Zamknij">${ICONS.close}</button>${html()}`, force);
  }

  private head(img: string, title: string, sub: string, color?: string): string {
    const src = this.thumbs.get(img, color);
    return `${src ? `<img class="${img.includes('_') ? 'car' : ''}" src="${src}" alt="" width="480" height="240">` : ''}<div class="body"><h2>${title}</h2><p>${sub}</p>`;
  }

  private renderSite(id: string, force: boolean): void {
    const { sim } = this;
    const { me } = sim;
    const st = sim.site(id);
    const def = sim.def(id);
    const type = sim.type(id);
    const city = sim.city(id);
    const mine = st.owner === ME;
    const here = sim.state.vehicles.filter((v) => v.owner === ME && (v.from === id || v.to === id));
    const afford = (n: number) => me.money >= n;
    const up = sim.upgradePrice(id);
    const ask = st.owner > 0 ? sim.askingPrice(id) : 0;
    const key = ['site', id, sim.changes, st.level, here.map((v) => v.id).join(), afford(def.price), afford(ask), Math.round(ask / 5000), up !== null && afford(up), VEHICLE_KINDS.map((k) => afford(VEHICLES[k].price)).join(), this.selling].join('|');
    this.setPanel(key, () => {
      const owner = st.owner < 0 ? null : sim.company(st.owner);
      let h = this.head(sim.place(id).sprite, def.name, def.text, owner?.color);
      if (owner) h += `<button class="owner" data-do="company" data-a="${owner.id}">${firm(owner)}</button>`;
      const bonus = sim.bonus(id);
      h += `<button class="link" data-do="city" data-a="${city.id}">${city.name}, ${CITIES[city.kind].title}${bonus > 1 ? `: wydajność +${Math.round((bonus - 1) * 100)}%` : ''}</button>`;
      if (type === 'hq') return `${h}</div>`;
      if (type === 'port') {
        h += `<h3>Ceny za tonę</h3><table><tr><th></th><th>Skup</th><th>Import</th></tr>${PRODUCT_IDS.map((p) => `<tr><td>${swatch(p)}${PRODUCTS[p].name}</td><td>${live(() => zl(sim.exportPrice(p)))}</td><td>${IMPORTS.includes(p) ? live(() => zl(sim.importPrice(p))) : ''}</td></tr>`).join('')}</table>`;
        h += this.dispatch(id);
        if (here.length) h += `<h3>Twoje pojazdy na trasach</h3>${this.vehicleList(here)}`;
        return `${h}</div>`;
      }
      if (def.recipe) {
        const inputs = Object.keys(def.recipe.in) as Product[];
        h += `<div class="flow">${inputs.map((p) => `${swatch(p)}${PRODUCTS[p].name}`).join(' + ')}${inputs.length ? '<span>daje</span>' : ''}${swatch(def.recipe.out)}${PRODUCTS[def.recipe.out].name}<b>${live(() => `${sim.rate(id).toFixed(1).replace('.', ',')} t dziennie`)}</b></div>`;
      } else h += `<div class="flow">Sprzedaje: ${def.accepts.map((p) => `${swatch(p)}${PRODUCTS[p].name.toLowerCase()}`).join(' ')}</div>`;
      if (!mine) {
        const price = owner ? ask : def.price;
        h += `<dl>${owner ? `<dt>Wartość punktu</dt><dd>${zl(sim.value(id))}</dd>` : ''}<dt>${owner ? 'Właściciel odda za' : 'Cena zakupu'}</dt><dd>${zl(price)}</dd><dt>Utrzymanie</dt><dd>${zl(def.upkeep * DAYS_PER_MONTH)} miesięcznie</dd></dl>
          <button class="go" data-do="${owner ? 'offer' : 'buy'}" data-a="${id}" ${afford(price) ? '' : 'disabled'}>${afford(price) ? `${owner ? 'Odkup' : 'Kup'} za ${zl(price)}` : `Brakuje ${zl(price - me.money)}`}</button>`;
        if (owner && def.pull) h += `<h3>Ceny w tym sklepie</h3><dl>${(def.accepts as Retail[]).map((p) => `<dt>${PRODUCTS[p].name}</dt><dd>${live(() => ((st.stock[p] ?? 0) > 0.1 ? zl(sim.priceOf(id, p)) : 'brak towaru'))}</dd>`).join('')}</dl>`;
        else if (def.pull) h += this.marketTable(city.id, def.accepts as Retail[]);
        return `${h}</div>`;
      }
      h += `<dl><dt>Wynik w tym miesiącu</dt><dd>${live(() => signed(st.month))}</dd><dt>W poprzednim</dt><dd>${live(() => signed(st.last))}</dd></dl>`;
      if (def.recipe) h += `<h3>Praca ${live(() => pct(st.running), 'num')}</h3>${bar(() => st.running, 'work')}<p class="hint">${live(() => (st.running < 0.9 ? cap(this.why(id)) : 'Pełna moc'))}</p>`;
      const products = [...def.accepts, ...(def.recipe ? [def.recipe.out] : [])];
      if (def.recipe) h += `<h3>Magazyn</h3>${products.map((p) => this.stock(id, p)).join('')}`;
      else h += (def.accepts as Retail[]).map((p) => this.priceBox(id, p)).join('');
      if (def.recipe) h += this.dispatch(id);
      else h += this.suppliers(id);
      if (here.length) h += `<h3>Pojazdy na trasach</h3>${this.vehicleList(here)}`;
      h += `<h3>Poziom ${st.level} z 3</h3><p class="hint">Utrzymanie ${zl(sim.upkeep(id) * DAYS_PER_MONTH)} miesięcznie.</p>`;
      if (up !== null) h += `<button class="second" data-do="upgrade" data-a="${id}" ${afford(up) ? '' : 'disabled'}>${def.recipe ? `Rozbuduj do ${sim.rate(id, st.level + 1).toFixed(1).replace('.', ',')} t dziennie` : 'Powiększ sklep, przyjdzie więcej klientów,'} za ${zl(up)}</button>`;
      const back = zl(sim.value(id) * SELL_BACK);
      h += `<button class="plainer" data-do="sellSite" data-a="${id}">${this.selling === id ? `Na pewno sprzedać za ${back}? Kliknij jeszcze raz` : `Sprzedaj punkt za ${back}`}</button>`;
      return `${h}</div>`;
    }, force);
  }

  private stock(id: string, p: Product): string {
    const { sim } = this;
    const { stock } = sim.site(id);
    return `<div class="stock"><span>${swatch(p)}${PRODUCTS[p].name}</span>${live(() => `${tons(stock[p] ?? 0)} z ${sim.capacity(id)}`, 'num')}${bar(() => (stock[p] ?? 0) / sim.capacity(id))}</div>`;
  }

  /** Towar na półce: zapas, cena i sprzedaż. */
  private priceBox(id: string, p: Retail): string {
    const { sim } = this;
    const { city } = sim.place(id);
    const { ref } = RETAIL[p];
    return `<div class="goodbox">${this.stock(id, p)}
      <label>Cena za tonę ${live(() => zl(sim.priceOf(id, p)), 'num')}<input type="range" data-price="${p}" data-site="${id}" aria-label="Cena: ${PRODUCTS[p].name}" min="${ref * 0.5}" max="${ref * 1.8}" step="10" value="${sim.priceOf(id, p)}"></label>
      <p class="hint">${live(() => `Sprzedaż ${tons((sim.site(id).sales[p] ?? 0) * DAYS_PER_MONTH)} miesięcznie, w mieście masz ${pct(sim.share(city, p, ME))}. Drobne sklepy: ${zl(sim.state.cities[city]!.local[p])}.`)}</p></div>`;
  }

  /** Skąd sklep może dostać towar, którego nikt do niego nie wozi. */
  private suppliers(id: string): string {
    const { sim } = this;
    const lacking = sim.def(id).accepts.filter((p) => !sim.state.vehicles.some((v) => v.to === id && v.product === p));
    if (!lacking.length) return '';
    return `<h3>Tego nikt tu nie wozi</h3>${lacking.map((p) => {
      const from = sim.sitesOf(ME).find((q) => SITES[q.type as SiteType].recipe?.out === p);
      const type = Object.keys(SITES).find((t) => SITES[t as SiteType].recipe?.out === p) as SiteType;
      return `<button class="link" data-do="${from ? 'site' : 'show'}" data-a="${from ? from.id : type}">${PRODUCTS[p].name}: ${from ? `wyślij z punktu ${this.name(from.id)}` : `znajdź na sprzedaż: ${SITES[type].name.toLowerCase()}`}</button>`;
    }).join('')}`;
  }

  private marketTable(city: number, goods: readonly Retail[] = RETAIL_IDS): string {
    const { sim } = this;
    return `<h3>Rynek w mieście</h3><table><tr><th></th><th>Popyt miesięcznie</th><th>Cena</th><th>Twój udział</th></tr>${goods.map((p) => `<tr><td>${swatch(p)}${PRODUCTS[p].name}</td><td>${live(() => tons(sim.demand(city, p) * DAYS_PER_MONTH))}</td><td>${live(() => zl(sim.state.cities[city]!.local[p]))}</td><td>${live(() => pct(sim.share(city, p, ME)))}</td></tr>`).join('')}</table>
      <button class="link" data-do="marketOf" data-a="${city}">Kto tu sprzedaje najwięcej</button>`;
  }

  private renderCity(id: number, force: boolean): void {
    const { sim } = this;
    const c = sim.map.cities[id]!;
    const homes = sim.state.companies.filter((q) => q.home === id && !q.bankrupt);
    this.setPanel(`city|${id}|${sim.changes}`, () => `<div class="body"><h2>${c.name}</h2><p>${cap(CITIES[c.kind].title)}, ${live(() => int(sim.state.cities[id]!.population))} mieszkańców</p>
      <p>${CITY_ROLE[c.kind].text}</p>
      ${homes.length ? `<p class="homes">Siedziby: ${homes.map(firm).join(' ')}</p>` : ''}
      ${this.marketTable(id)}
      <h3>Punkty</h3><ul class="list places">${sim.map.places.filter((p) => p.city === id && p.type !== 'hq').sort((a, b) => SITES[b.type as SiteType].price - SITES[a.type as SiteType].price).map((p) => {
        const { owner } = sim.site(p.id);
        const def = sim.def(p.id);
        return `<li><button data-do="site" data-a="${p.id}"><img src="${this.thumbs.get(p.sprite, owner < 0 ? undefined : sim.company(owner).color)}" alt="" width="480" height="240"><span><b>${def.name}</b><small>${owner >= 0 ? firm(sim.company(owner)) : def.price ? `do kupienia za ${zl(def.price)}` : 'otwarty dla każdego'}</small></span></button></li>`;
      }).join('')}</ul></div>`, force);
  }

  /** Kupno pojazdu od razu z trasą. */
  private dispatch(from: string): string {
    const { sim } = this;
    const port = sim.type(from) === 'port';
    const def = VEHICLES[this.kind];
    const routes = sim.routes(this.kind, from).sort((a, b) => sim.far(from, a.to) - sim.far(from, b.to));
    const id = (r: Route) => `${r.from}>${r.to}>${r.product}`;
    const pick = routes.find((r) => id(r) === this.target) ?? routes.find((r) => sim.type(r.to) !== 'port') ?? routes[0];
    const ok = sim.me.money >= def.price;
    const out = sim.def(from).recipe?.out;
    const missing = out ? sim.map.places.filter((p) => sim.site(p.id).owner < 0 && p.type !== 'port' && sim.def(p.id).accepts.includes(out)).sort((a, b) => sim.far(from, a.id) - sim.far(from, b.id)).slice(0, 3) : [];
    if (port && !sim.routes('truck_small', from).length) return '<p class="hint">Surowce sprowadzisz stąd do własnego zakładu. Na razie nie masz żadnego, który je przyjmuje.</p>';
    return `<h3>${port ? 'Sprowadź surowiec' : `Wyślij towar: ${PRODUCTS[out!].name.toLowerCase()}`}</h3>
      <div class="kinds">${VEHICLE_KINDS.map((k) => `<button data-do="kind" data-a="${k}" aria-pressed="${k === this.kind}"><img src="${this.thumbs.get(k, sim.me.color)}" alt="" width="180" height="90"><b>${VEHICLES[k].name}</b><small>${VEHICLES[k].capacity} t, ${zl(VEHICLES[k].price)}</small></button>`).join('')}</div>
      ${pick ? `<label class="row">Dokąd <select data-target>${routes.map((r) => `<option value="${id(r)}" ${r === pick ? 'selected' : ''}>${port ? `${PRODUCTS[r.product].name}: ` : ''}${this.name(r.to)}, ok. ${km(sim.far(from, r.to))}</option>`).join('')}</select></label>
      <button class="go" data-do="send" data-a="${id(pick)}" ${ok ? '' : 'disabled'}>${ok ? `Kup i wyślij za ${zl(def.price)}` : `Brakuje ${zl(def.price - sim.me.money)}`}</button>` : '<p class="hint">Pociągi jeżdżą między stacjami różnych miast. W innym mieście nie masz jeszcze zakładu, który przyjmie ten towar.</p>'}
      ${missing.length ? `<p class="hint">Ten towar przyjmą też, gdy je kupisz:</p>${missing.map((p) => `<button class="link" data-do="site" data-a="${p.id}">${this.name(p.id)}, ok. ${km(sim.far(from, p.id))}, ${short(sim.def(p.id).price)}</button>`).join('')}` : ''}`;
  }

  private status(v: Vehicle): string {
    const { sim } = this;
    const at = (id: string) => sim.site(id).stock[v.product] ?? 0;
    if (v.phase === 'loading') {
      if (sim.type(v.from) === 'port') return at(v.to) + v.cargo >= sim.capacity(v.to) ? 'czeka, magazyn celu pełny' : 'załadunek';
      return at(v.from) < 0.1 && v.cargo < VEHICLES[v.kind].capacity ? 'czeka na towar' : 'załadunek';
    }
    if (v.phase === 'unloading') return sim.type(v.to) !== 'port' && at(v.to) >= sim.capacity(v.to) - 0.1 ? 'czeka, magazyn pełny' : 'rozładunek';
    return v.phase === 'toPickup' ? 'jedzie po towar' : 'wiezie towar';
  }

  private vehicleList(list: Vehicle[]): string {
    return `<ul class="list">${list.map((v) => `<li><button data-do="vehicle" data-a="${v.id}"><img src="${this.thumbs.get(v.kind, this.sim.company(v.owner).color)}" alt="" width="180" height="90"><span><b>${this.name(v.from)} – ${this.name(v.to)}</b><small>${swatch(v.product)}${live(() => `${tons(v.cargo)}, ${this.status(v)}`)}</small></span></button></li>`).join('')}</ul>`;
  }

  private renderVehicle(id: number, force: boolean): void {
    const { sim } = this;
    const v = sim.state.vehicles.find((o) => o.id === id);
    if (!v) return this.on.select(null);
    const def = VEHICLES[v.kind];
    const c = sim.company(v.owner);
    const mine = v.owner === ME;
    const routes = mine ? sim.routes(v.kind) : [];
    this.setPanel(['vehicle', id, v.from, v.to, routes.length].join('|'), () => `${this.head(v.kind, `${def.name} nr ${id}`, '', c.color)}
      <button class="owner" data-do="company" data-a="${c.id}">${firm(c)}</button>
      <h3>${live(() => cap(this.status(v)))}</h3>
      <div class="stock"><span>${swatch(v.product)}${PRODUCTS[v.product].name}</span>${live(() => `${tons(v.cargo)} z ${def.capacity}`, 'num')}${bar(() => v.cargo / def.capacity)}</div>
      ${mine ? `<label class="row">Trasa <select data-reroute="${id}">${routes.map((r) => `<option value="${r.from}>${r.to}>${r.product}" ${r.from === v.from && r.to === v.to && r.product === v.product ? 'selected' : ''}>${PRODUCTS[r.product].name}: ${this.name(r.from)} – ${this.name(r.to)}</option>`).join('')}</select></label>
      <p class="hint">Zmiana trasy opróżnia pojazd.</p>` : `<button class="link" data-do="site" data-a="${v.from}">Skąd: ${this.name(v.from)}</button><button class="link" data-do="site" data-a="${v.to}">Dokąd: ${this.name(v.to)}</button>`}
      <dl><dt>Prędkość</dt><dd>${Math.round(def.speed * 3.6)} km/h</dd><dt>Utrzymanie</dt><dd>${zl(def.upkeep * DAYS_PER_MONTH)} miesięcznie</dd></dl>
      ${mine ? `<button class="second" data-do="sell" data-a="${id}">Sprzedaj za ${zl(def.price * SELL_BACK)}</button>` : ''}</div>`, force);
  }

  private goalKey = '';
  private renderGoals(): void {
    const { goals } = this.sim.state;
    const key = goals.join();
    if (key === this.goalKey && $('goals').innerHTML) return;
    this.goalKey = key;
    const next = GOALS.find((g) => !goals.includes(g.id));
    $('goals').innerHTML = next
      ? `<h2>Cel <small>${goals.length + 1} z ${GOALS.length}</small></h2><p>${next.text}${next.reward ? `<small>nagroda ${zl(next.reward)}</small>` : ''}</p>${next.show ? `<button class="link" data-do="show" data-a="${next.show}">Pokaż na mapie</button>` : ''}`
      : '<h2>Wszystkie cele osiągnięte</h2>';
  }

  toast(n: Notice): void {
    const d = document.createElement('div');
    d.className = `toast ${n.tone}`;
    d.textContent = n.text;
    $('toasts').append(d);
    while ($('toasts').childElementCount > (innerWidth < 760 ? 1 : 3)) $('toasts').firstElementChild!.remove();
    setTimeout(() => d.remove(), 5200);
  }
}
