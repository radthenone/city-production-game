// Interfejs: pasek górny, cele, flota, panel zakładu i finansów. Zwykły DOM, bez bibliotek.
import {
  CITY_ROLE, DAYS_PER_MONTH, IMPORTS, LOAN_MAX, LOAN_STEP, PRODUCTS, PRODUCT_IDS, RETAIL, RETAIL_IDS, RIVALS, VEHICLES, VEHICLE_KINDS,
  type Product, type Retail, type VehicleKind,
} from '../sim/config';
import { GOALS, type Ledger, type Notice, type Route, type Sim, type Vehicle } from '../sim/sim';
import type { MapCamera } from '../view/camera';
import { px, py } from '../view/scene';
import { CITIES, type SiteType } from '../world/catalog';

export type Selection = { kind: 'site'; id: string } | { kind: 'vehicle'; id: number } | { kind: 'city'; id: number } | { kind: 'finance' } | { kind: 'help' } | null;
type Bind = () => string | number;
interface Mark {
  el: HTMLButtonElement;
  x: number;
  y: number;
  city: boolean;
  w: number;
}

const $ = (id: string) => document.getElementById(id)!;
const zl = (n: number) => `${Math.round(n).toLocaleString('pl-PL')} zł`;
const signed = (n: number) => `${n > 0 ? '+' : ''}${zl(n)}`;
const tons = (n: number) => `${n < 10 ? n.toFixed(1).replace('.', ',') : Math.round(n)} t`;
const icon = (d: string) => `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${d}"/></svg>`;
const ICONS = {
  pause: icon('M5 4h3.5v12H5zM11.5 4H15v12h-3.5z'),
  x1: icon('M6 4l9 6-9 6z'),
  x2: icon('M3 4l7 6-7 6zM10 4l7 6-7 6z'),
  x4: icon('M1 5l5.5 5L1 15zM7 5l5.5 5L7 15zM13 5l5.5 5-5.5 5z'),
  plus: icon('M8.8 3h2.4v5.8H17v2.4h-5.8V17H8.8v-5.8H3V8.8h5.8z'),
  minus: icon('M3 8.8h14v2.4H3z'),
  close: icon('M4.6 3.2L10 8.6l5.4-5.4 1.4 1.4L11.4 10l5.4 5.4-1.4 1.4L10 11.4l-5.4 5.4-1.4-1.4L8.6 10 3.2 4.6z'),
};
const LEDGER: Record<keyof Ledger, string> = {
  shop: 'Sprzedaż w sklepach', export: 'Eksport', import: 'Import', upkeep: 'Utrzymanie zakładów', vehicles: 'Utrzymanie pojazdów', interest: 'Odsetki', invest: 'Inwestycje',
};
/** Gdzie szukać tego, o co prosi cel. */
const GOAL_SITE: Record<string, SiteType> = { buy: 'farm', route: 'farm', store: 'store', bread: 'store', train: 'coal', export: 'port', cities: 'store', tools: 'tools' };
const int = (n: number) => Math.floor(n).toLocaleString('pl-PL');
const km = (m: number) => `${(m / 1000).toFixed(1).replace('.', ',')} km`;
const cap = (t: string) => t.replace(/^./, (c) => c.toUpperCase());
const swatch = (p: Product) => `<i class="dot" style="background:${PRODUCTS[p].color}"></i>`;

export class Hud {
  selection: Selection = null;
  speed = 1;
  private binds = new Map<string, Bind>();
  private count = 0;
  private key = '';
  private kind: VehicleKind = 'truck_small';
  private target = ''; // tylko świadomy wybór gracza; inaczej podpowiadamy najbliższy cel
  private marks = new Map<string, Mark>();
  private topBinds = new Map<string, Bind>();
  private sim!: Sim;

  constructor(
    private readonly thumbs: Record<string, string>,
    private readonly on: { select: (s: Selection) => void; newWorld: (n?: number) => void; zoom: (k: number) => void },
  ) {
    $('zoom').innerHTML = `<button data-do="zoom" data-a="1.5" aria-label="Przybliż" title="Przybliż">${ICONS.plus}</button><button data-do="zoom" data-a="0.67" aria-label="Oddal" title="Oddal">${ICONS.minus}</button>`;
    document.addEventListener('click', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-do]');
      if (el && !(el as HTMLButtonElement).disabled) this.act(el.dataset.do!, el.dataset.a ?? '');
    });
    document.addEventListener('input', (e) => {
      const el = e.target as HTMLInputElement;
      if (el.dataset.price) this.sim.setPrice(Number(el.dataset.city), el.dataset.price as Retail, Number(el.value));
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
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        this.setSpeed(this.speed ? 0 : 1);
      } else if (e.code === 'Escape') this.on.select(null);
      else if (['Digit1', 'Digit2', 'Digit3'].includes(e.code)) this.setSpeed([1, 2, 4][Number(e.code.slice(5)) - 1]!);
    });
  }

  /** Podpina nowy świat. */
  load(sim: Sim): void {
    this.sim = sim;
    this.selection = null;
    this.key = this.goalKey = this.fleetKey = '';
    this.target = '';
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

  /** Odległość po siatce ulic; do porównywania celów wystarcza. */
  private far(a: string, b: string): number {
    const [p, q] = [this.sim.place(a).gate, this.sim.place(b).gate];
    return (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1])) * 12;
  }

  private act(what: string, a: string): void {
    const { sim } = this;
    switch (what) {
      case 'speed': return this.setSpeed(Number(a));
      case 'zoom': return this.on.zoom(Number(a));
      case 'close': return this.on.select(null);
      case 'finance': return this.on.select(this.selection?.kind === 'finance' ? null : { kind: 'finance' });
      case 'help': this.asking = false; return this.on.select(this.selection?.kind === 'help' ? null : { kind: 'help' });
      case 'site': this.target = ''; return this.on.select({ kind: 'site', id: a });
      case 'city': return this.on.select({ kind: 'city', id: Number(a) });
      case 'vehicle': return this.on.select({ kind: 'vehicle', id: Number(a) });
      case 'show': {
        const id = this.find(a as SiteType);
        return id ? this.act('site', id) : undefined;
      }
      case 'buy': sim.buySite(a); break;
      case 'upgrade': sim.upgrade(a); break;
      case 'kind': this.kind = a as VehicleKind; this.target = ''; break;
      case 'send': {
        const v = sim.buyVehicle(this.kind, this.route(a));
        if (v) this.toast({ text: `${VEHICLES[v.kind].name} rusza: ${this.name(v.from)} – ${this.name(v.to)}`, tone: 'info' });
        break;
      }
      case 'sell': sim.sellVehicle(Number(a)); return this.on.select(null);
      case 'loan': sim.borrow(Number(a) > 0 ? 1 : -1); break;
      case 'ask': this.asking = true; break;
      case 'world': {
        this.asking = false;
        const n = Number(($('panel').querySelector('#world') as HTMLInputElement | null)?.value);
        return this.on.newWorld(n > 0 ? Math.floor(n) : undefined);
      }
    }
    this.refresh(true);
  }
  private asking = false;

  /** Najbliższy zakład danego rodzaju: najpierw własny, potem najbliżej tego, co gracz już ma. */
  private find(type: SiteType): string | undefined {
    const { sim } = this;
    const mine = sim.map.places.filter((p) => sim.state.sites[p.id]!.owned);
    const score = (id: string) => (sim.state.sites[id]!.owned && type !== 'store' ? -1 : 0) + (mine.length ? Math.min(...mine.map((m) => this.far(m.id, id))) / 1e5 : 0);
    return sim.map.places.filter((p) => p.type === type && !(type === 'store' && sim.state.sites[p.id]!.owned)).map((p) => p.id).sort((a, b) => score(a) - score(b))[0];
  }

  setSpeed(s: number): void {
    this.speed = s;
    document.querySelectorAll<HTMLElement>('[data-do=speed]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.a) === s)));
  }

  // --- elementy z żywymi liczbami: HTML powstaje raz, potem zmienia się tylko tekst ---
  private live(fn: Bind, cls = ''): string {
    const id = `b${this.count++}`;
    this.binds.set(id, fn);
    return `<span data-b="${id}" class="${cls}">${fn()}</span>`;
  }

  private bar(fn: () => number, cls = ''): string {
    const id = `b${this.count++}`;
    this.binds.set(id, () => `${Math.round(Math.min(1, Math.max(0, fn())) * 100)}%`);
    return `<div class="bar ${cls}"><i data-w="${id}" style="width:${this.binds.get(id)!()}"></i></div>`;
  }

  private flush(root: ParentNode, binds: Map<string, Bind>): void {
    root.querySelectorAll<HTMLElement>('[data-b]').forEach((el) => {
      const v = String(binds.get(el.dataset.b!)?.() ?? '');
      if (el.textContent !== v) el.textContent = v;
    });
    root.querySelectorAll<HTMLElement>('[data-w]').forEach((el) => (el.style.width = String(binds.get(el.dataset.w!)?.() ?? '0')));
  }

  private buildTop(): void {
    const s = () => this.sim.state;
    const keep = this.binds;
    this.binds = this.topBinds;
    const btn = (v: number, i: string, t: string) => `<button data-do="speed" data-a="${v}" aria-pressed="${v === 1}" aria-label="${t}" title="${t}">${i}</button>`;
    $('top').innerHTML = `
      <strong class="brand">Miasto i Fracht</strong>
      <button class="money" data-do="finance" title="Finanse"><b>${this.live(() => zl(s().money))}</b><small>${this.live(() => {
        const m = s().lastMonth;
        return s().day < DAYS_PER_MONTH ? 'pierwszy miesiąc' : `${signed(m.shop + m.export + m.import + m.upkeep + m.vehicles + m.interest)} w zeszłym miesiącu`;
      })}</small></button>
      <div class="fact"><b>${this.live(() => int(s().cities.reduce((n, c) => n + c.population, 0)))}</b><small>mieszkańców kraju</small></div>
      <div class="fact date"><b>${this.live(() => {
        const d = Math.floor(s().day);
        return `Rok ${Math.floor(d / 360) + 1}, miesiąc ${(Math.floor(d / 30) % 12) + 1}`;
      })}</b><small>${this.live(() => `dzień ${(Math.floor(s().day) % 30) + 1}`)}</small></div>
      <div class="speed" role="group" aria-label="Tempo gry">${btn(0, ICONS.pause, 'Pauza (spacja)')}${btn(1, ICONS.x1, 'Tempo x1')}${btn(2, ICONS.x2, 'Tempo x2')}${btn(4, ICONS.x4, 'Tempo x4')}</div>
      <button class="plain" data-do="help">Pomoc</button>`;
    this.topBinds = this.binds;
    this.binds = keep;
  }

  // --- znaczniki nad zakładami ------------------------------------------------------------
  private buildMarks(): void {
    const box = $('marks');
    box.innerHTML = '';
    this.marks.clear();
    const add = (key: string, what: string, a: string, x: number, y: number, city: boolean) => {
      const el = document.createElement('button');
      el.className = city ? 'mark town' : 'mark';
      el.dataset.do = what;
      el.dataset.a = a;
      box.append(el);
      this.marks.set(key, { el, x, y, city, w: 0 });
    };
    for (const c of this.sim.map.cities) add(`city${c.id}`, 'city', String(c.id), px(c.x, c.y), py(c.x, c.y), true);
    for (const p of this.sim.map.places) add(p.id, 'site', p.id, px(p.x + p.w / 2, p.y + p.d / 2), py(p.x + p.w / 2, p.y + p.d / 2) - 70, false);
  }

  /** Etykiety: miasta z daleka, zakłady dopiero z bliska; swoje widać wcześniej. */
  placeMarks(cam: MapCamera): void {
    const [w, h] = [innerWidth, innerHeight];
    const taken: [number, number, number][] = [];
    const list = [...this.marks.entries()].map(([id, m]) => {
      const sel = this.selection?.kind === 'site' && this.selection.id === id;
      const mine = !m.city && this.sim.state.sites[id]!.owned;
      return { id, m, rank: sel ? 0 : m.city ? (cam.zoom < 0.38 ? 1 : 9) : mine ? 2 : 3, mine, sel };
    });
    list.sort((a, b) => a.rank - b.rank);
    for (const { id, m, mine, sel } of list) {
      const p = cam.toScreen(m.x, m.y);
      let on = p.x > -60 && p.x < w + 60 && p.y > 50 && p.y < h + 40;
      if (m.city) on &&= cam.zoom < 0.62;
      else on &&= sel || cam.zoom > (mine ? 0.13 : this.sim.type(id) === 'store' ? 0.5 : 0.24);
      if (on) {
        // zachodzące na siebie etykiety ustępują ważniejszym
        const half = (m.w || 110) / 2;
        const tall = m.city ? 44 : 40;
        if (!sel && taken.some(([x, y, q]) => Math.abs(x - p.x) < q + half + 4 && Math.abs(y - p.y) < tall)) on = false;
        else taken.push([p.x, p.y, half]);
      }
      if (m.el.hidden === on) m.el.hidden = !on;
      if (!on) continue;
      m.el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`;
      if (!m.w) m.w = m.el.offsetWidth;
    }
  }

  private updateMarks(): void {
    const { sim } = this;
    for (const [id, m] of this.marks) {
      let state = 'town';
      let html: string;
      if (m.city) {
        const c = sim.map.cities[Number(id.slice(4))]!;
        html = `<b>${c.name}</b><small>${CITIES[c.kind].title}, ${int(Math.round(sim.state.cities[c.id]!.population / 100) * 100)}</small>`;
      } else {
        const st = sim.state.sites[id]!;
        const def = sim.def(id);
        state = def.price === 0 ? 'public' : !st.owned ? 'sale' : sim.type(id) === 'store' ? (st.running > 0.02 ? 'on' : 'idle') : st.running > 0.12 ? 'on' : 'idle';
        const info = state === 'sale' ? zl(def.price) : state === 'idle' ? this.why(id) : '';
        html = `<b>${def.name}</b>${info ? `<small>${info}</small>` : ''}`;
      }
      if (m.el.dataset.state !== state || m.el.dataset.html !== html) {
        m.el.dataset.state = state;
        m.el.dataset.html = html;
        m.el.innerHTML = html;
        m.w = 0;
      }
      m.el.classList.toggle('sel', this.selection?.kind === 'site' && this.selection.id === id);
    }
  }

  /** Dlaczego zakład stoi. */
  private why(id: string): string {
    const { recipe } = this.sim.def(id);
    const { stock } = this.sim.state.sites[id]!;
    if (!recipe) return 'brakuje towaru';
    const missing = (Object.keys(recipe.in) as Product[]).filter((p) => (stock[p] ?? 0) < 0.05);
    if (missing.length) return `brakuje: ${missing.map((p) => PRODUCTS[p].name.toLowerCase()).join(', ')}`;
    return (stock[recipe.out] ?? 0) >= this.sim.capacity(id) - 0.5 ? 'pełny magazyn' : 'rusza';
  }

  // --- odświeżanie --------------------------------------------------------------------------
  refresh(force = false): void {
    const s = this.sim.state;
    for (const n of this.sim.notices.splice(0)) this.toast(n);
    this.flush($('top'), this.topBinds);
    $('top').classList.toggle('red', s.money < 0);
    this.updateMarks();
    this.renderGoals();
    this.renderFleet();
    const panel = $('panel');
    if (s.bankrupt) {
      this.setPanel('bankrupt', () => `<div class="body"><h2>Koniec gry</h2><p>Firma była trzy miesiące z rzędu na minusie i bank ją zamknął. Doszła do ${Math.floor(s.day / 30)}. miesiąca.</p><button class="go" data-do="world">Zacznij w nowym świecie</button></div>`, force);
      panel.hidden = false;
      return;
    }
    const sel = this.selection;
    panel.hidden = !sel;
    document.body.classList.toggle('open', !!sel);
    if (!sel) {
      this.key = '';
      return;
    }
    if (sel.kind === 'site') this.renderSite(sel.id, force);
    else if (sel.kind === 'vehicle') this.renderVehicle(sel.id, force);
    else if (sel.kind === 'city') this.renderCity(sel.id, force);
    else if (sel.kind === 'finance') this.renderFinance(force);
    else this.renderHelp(force);
  }

  private setPanel(key: string, html: () => string, force: boolean): void {
    const panel = $('panel');
    // nie przebudowujemy panelu w trakcie przeciągania suwaka ani wyboru z listy
    const busy = panel.contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement!.tagName);
    if (force || (key !== this.key && !busy)) {
      const top = key.split('|')[0] === this.key.split('|')[0] ? panel.scrollTop : 0;
      this.key = key;
      this.binds = new Map();
      panel.innerHTML = `<button class="close" data-do="close" aria-label="Zamknij">${ICONS.close}</button>${html()}`;
      panel.scrollTop = top;
    } else this.flush(panel, this.binds);
  }

  private head(img: string, title: string, sub: string): string {
    return `${this.thumbs[img] ? `<img class="${img.includes('_') ? 'car' : ''}" src="${this.thumbs[img]}" alt="" width="640" height="320">` : ''}<div class="body"><h2>${title}</h2><p>${sub}</p>`;
  }

  private renderSite(id: string, force: boolean): void {
    const { sim } = this;
    const st = sim.state.sites[id]!;
    const def = sim.def(id);
    const type = sim.type(id);
    const city = sim.city(id);
    const here = sim.state.vehicles.filter((v) => v.from === id || v.to === id);
    const afford = (n: number) => sim.state.money >= n;
    const up = sim.upgradePrice(id);
    const key = ['site', id, st.owned, st.level, here.map((v) => v.id).join(), afford(def.price), up !== null && afford(up), VEHICLE_KINDS.map((k) => afford(VEHICLES[k].price)).join(), sim.map.places.filter((p) => sim.state.sites[p.id]!.owned).length].join('|');
    this.setPanel(key, () => {
      let h = this.head(type, def.name, def.text);
      const bonus = sim.bonus(id);
      h += `<button class="link" data-do="city" data-a="${city.id}">${city.name}, ${CITIES[city.kind].title}${bonus > 1 ? `: wydajność +${Math.round((bonus - 1) * 100)}%` : ''}</button>`;
      if (type === 'port') {
        h += `<h3>Ceny za tonę</h3><table><tr><th></th><th>Skup</th><th>Import</th></tr>${PRODUCT_IDS.map((p) => `<tr><td>${swatch(p)}${PRODUCTS[p].name}</td><td>${this.live(() => zl(sim.exportPrice(p)))}</td><td>${IMPORTS.includes(p) ? this.live(() => zl(sim.importPrice(p))) : ''}</td></tr>`).join('')}</table>`;
        h += this.dispatch(id);
        if (here.length) h += `<h3>Pojazdy na trasach</h3>${this.vehicleList(here)}`;
        return `${h}</div>`;
      }
      if (def.recipe) {
        const inputs = Object.keys(def.recipe.in) as Product[];
        h += `<div class="flow">${inputs.map((p) => `${swatch(p)}${PRODUCTS[p].name}`).join(' + ')}${inputs.length ? '<span>daje</span>' : ''}${swatch(def.recipe.out)}${PRODUCTS[def.recipe.out].name}<b>${this.live(() => `${sim.rate(id).toFixed(1).replace('.', ',')} t dziennie`)}</b></div>`;
      }
      if (!st.owned) {
        h += `<dl><dt>Cena zakupu</dt><dd>${zl(def.price)}</dd><dt>Utrzymanie</dt><dd>${zl(def.upkeep * DAYS_PER_MONTH)} miesięcznie</dd></dl>
          <button class="go" data-do="buy" data-a="${id}" ${afford(def.price) ? '' : 'disabled'}>${afford(def.price) ? `${type === 'store' ? 'Zbuduj' : 'Kup'} za ${zl(def.price)}` : `Brakuje ${zl(def.price - sim.state.money)}`}</button>`;
        if (type === 'store') h += this.marketTable(city.id);
        return `${h}</div>`;
      }
      if (def.recipe) h += `<h3>Praca ${this.live(() => `${Math.round(st.running * 100)}%`, 'num')}</h3>${this.bar(() => st.running, 'work')}<p class="hint">${this.live(() => (st.running < 0.9 ? cap(this.why(id)) : 'Pełna moc'))}</p>`;
      const products = [...def.accepts, ...(def.recipe ? [def.recipe.out] : [])];
      h += `<h3>Magazyn</h3>${products.map((p) => `<div class="stock"><span>${swatch(p)}${PRODUCTS[p].name}</span>${this.live(() => `${tons(st.stock[p] ?? 0)} z ${sim.capacity(id)}`, 'num')}${this.bar(() => (st.stock[p] ?? 0) / sim.capacity(id))}</div>`).join('')}`;
      if (type === 'store') h += RETAIL_IDS.map((p) => this.priceBox(city.id, p)).join('');
      if (def.recipe) h += this.dispatch(id);
      if (here.length) h += `<h3>Pojazdy na trasach</h3>${this.vehicleList(here)}`;
      h += `<h3>Poziom ${st.level} z 3</h3><p class="hint">Utrzymanie ${zl(sim.upkeep(id) * DAYS_PER_MONTH)} miesięcznie.</p>`;
      if (up !== null) h += `<button class="second" data-do="upgrade" data-a="${id}" ${afford(up) ? '' : 'disabled'}>${def.recipe ? `Rozbuduj do ${sim.rate(id, st.level + 1).toFixed(1).replace('.', ',')} t dziennie` : 'Powiększ magazyn'} za ${zl(up)}</button>`;
      return `${h}</div>`;
    }, force);
  }

  private priceBox(city: number, p: Retail): string {
    const { sim } = this;
    const m = sim.state.cities[city]!.market[p];
    const { ref } = RETAIL[p];
    return `<h3>${PRODUCTS[p].name}: cena ${this.live(() => zl(m.price), 'num')}</h3>
      <input type="range" id="price-${p}" data-price="${p}" data-city="${city}" aria-label="Cena: ${PRODUCTS[p].name}" min="${ref * 0.5}" max="${ref * 1.8}" step="10" value="${m.price}">
      <dl><dt>${RIVALS[city]} sprzedaje za</dt><dd>${this.live(() => zl(m.rival))}</dd><dt>Twój udział w rynku</dt><dd>${this.live(() => `${Math.round(m.share * 100)}%`)}</dd><dt>Popyt w mieście</dt><dd>${this.live(() => `${sim.demand(city, p).toFixed(1).replace('.', ',')} t dziennie`)}</dd></dl>`;
  }

  private marketTable(city: number): string {
    const { sim } = this;
    return `<h3>Rynek</h3><table><tr><th></th><th>Popyt dziennie</th><th>Cena konkurencji</th></tr>${RETAIL_IDS.map((p) => `<tr><td>${swatch(p)}${PRODUCTS[p].name}</td><td>${this.live(() => `${sim.demand(city, p).toFixed(1).replace('.', ',')} t`)}</td><td>${this.live(() => zl(sim.state.cities[city]!.market[p].rival))}</td></tr>`).join('')}</table>`;
  }

  private renderCity(id: number, force: boolean): void {
    const { sim } = this;
    const c = sim.map.cities[id]!;
    const places = sim.map.places.filter((p) => p.city === id);
    this.setPanel(['city', id, places.map((p) => sim.state.sites[p.id]!.owned).join()].join('|'), () => `<div class="body"><h2>${c.name}</h2>
      <p>${cap(CITIES[c.kind].title)}. ${CITY_ROLE[c.kind].text}</p>
      <div class="worth"><b>${this.live(() => int(sim.state.cities[id]!.population))}</b><small>mieszkańców; miasto rośnie szybciej, gdy dowozisz do niego towar</small></div>
      ${this.marketTable(id)}
      <h3>Zakłady i handel</h3>
      <ul class="list places">${places.map((p) => {
        const st = sim.state.sites[p.id]!;
        const def = sim.def(p.id);
        return `<li><button data-do="site" data-a="${p.id}"><img src="${this.thumbs[p.type] ?? ''}" alt="" width="640" height="320"><span><b>${def.name}</b><small>${def.price === 0 ? 'otwarty dla każdego' : st.owned ? 'Twoja własność' : `do kupienia za ${zl(def.price)}`}</small></span></button></li>`;
      }).join('')}</ul></div>`, force);
  }

  /** Kupno pojazdu od razu z trasą. */
  private dispatch(from: string): string {
    const { sim } = this;
    const port = sim.type(from) === 'port';
    const def = VEHICLES[this.kind];
    const routes = sim.routes(this.kind, from).sort((a, b) => this.far(from, a.to) - this.far(from, b.to));
    const id = (r: Route) => `${r.from}>${r.to}>${r.product}`;
    const pick = routes.find((r) => id(r) === this.target) ?? routes.find((r) => sim.type(r.to) !== 'port') ?? routes[0];
    const ok = sim.state.money >= def.price;
    const out = sim.def(from).recipe?.out;
    const missing = out ? sim.map.places.filter((p) => !sim.usable(p.id) && sim.def(p.id).accepts.includes(out)).sort((a, b) => this.far(from, a.id) - this.far(from, b.id)).slice(0, 2) : [];
    if (port && !sim.routes('truck_small', from).length) return '<p class="hint">Surowce sprowadzisz stąd do własnego zakładu. Na razie nie masz żadnego, który je przyjmuje.</p>';
    return `<h3>${port ? 'Sprowadź surowiec' : `Wyślij towar: ${PRODUCTS[out!].name.toLowerCase()}`}</h3>
      <div class="kinds">${VEHICLE_KINDS.map((k) => `<button data-do="kind" data-a="${k}" aria-pressed="${k === this.kind}"><img src="${this.thumbs[k]}" alt="" width="180" height="90"><b>${VEHICLES[k].name}</b><small>${VEHICLES[k].capacity} t, ${zl(VEHICLES[k].price)}</small></button>`).join('')}</div>
      ${pick ? `<label class="row">Dokąd <select id="target" data-target>${routes.map((r) => `<option value="${id(r)}" ${r === pick ? 'selected' : ''}>${port ? `${PRODUCTS[r.product].name}: ` : ''}${this.name(r.to)}, ok. ${km(this.far(from, r.to))}</option>`).join('')}</select></label>
      <button class="go" data-do="send" data-a="${id(pick)}" ${ok ? '' : 'disabled'}>${ok ? `Kup i wyślij za ${zl(def.price)}` : `Brakuje ${zl(def.price - sim.state.money)}`}</button>` : '<p class="hint">Pociągi jeżdżą między stacjami różnych miast. W innym mieście nie masz jeszcze zakładu, który przyjmie ten towar.</p>'}
      ${missing.length ? `<p class="hint">Ten towar przyjmą też, gdy je kupisz:</p>${missing.map((p) => `<button class="link" data-do="site" data-a="${p.id}">${this.name(p.id)}, ok. ${km(this.far(from, p.id))}</button>`).join('')}` : ''}`;
  }

  private status(v: Vehicle): string {
    const { sim } = this;
    if (v.phase === 'loading') return sim.type(v.from) !== 'port' && (sim.state.sites[v.from]!.stock[v.product] ?? 0) < 0.1 && v.cargo < VEHICLES[v.kind].capacity ? 'czeka na towar' : 'załadunek';
    if (v.phase === 'unloading') return sim.type(v.to) !== 'port' && (sim.state.sites[v.to]!.stock[v.product] ?? 0) >= sim.capacity(v.to) - 0.1 ? 'czeka, magazyn pełny' : 'rozładunek';
    return v.phase === 'toPickup' ? 'jedzie po towar' : 'wiezie towar';
  }

  private vehicleList(list: Vehicle[]): string {
    return `<ul class="list">${list.map((v) => `<li><button data-do="vehicle" data-a="${v.id}"><img src="${this.thumbs[v.kind]}" alt="" width="180" height="90"><span><b>${this.name(v.from)} – ${this.name(v.to)}</b><small>${swatch(v.product)}${this.live(() => `${tons(v.cargo)}, ${this.status(v)}`)}</small></span></button></li>`).join('')}</ul>`;
  }

  private renderVehicle(id: number, force: boolean): void {
    const { sim } = this;
    const v = sim.state.vehicles.find((o) => o.id === id);
    if (!v) return this.on.select(null);
    const def = VEHICLES[v.kind];
    const routes = sim.routes(v.kind);
    this.setPanel(['vehicle', id, v.from, v.to, routes.length].join('|'), () => `${this.head(v.kind, `${def.name} nr ${id}`, '')}
      <h3>${this.live(() => this.status(v).replace(/^./, (c) => c.toUpperCase()))}</h3>
      <div class="stock"><span>${swatch(v.product)}${PRODUCTS[v.product].name}</span>${this.live(() => `${tons(v.cargo)} z ${def.capacity}`, 'num')}${this.bar(() => v.cargo / def.capacity)}</div>
      <label class="row">Trasa <select id="route" data-reroute="${id}">${routes.map((r) => `<option value="${r.from}>${r.to}>${r.product}" ${r.from === v.from && r.to === v.to && r.product === v.product ? 'selected' : ''}>${PRODUCTS[r.product].name}: ${this.name(r.from)} – ${this.name(r.to)}</option>`).join('')}</select></label>
      <p class="hint">Zmiana trasy opróżnia pojazd.</p>
      <dl><dt>Prędkość</dt><dd>${Math.round(def.speed * 3.6)} km/h</dd><dt>Utrzymanie</dt><dd>${zl(def.upkeep * DAYS_PER_MONTH)} miesięcznie</dd></dl>
      <button class="second" data-do="sell" data-a="${id}">Sprzedaj za ${zl(def.price * 0.6)}</button></div>`, force);
  }

  private renderFinance(force: boolean): void {
    const { sim } = this;
    const s = sim.state;
    const rows = Object.keys(LEDGER) as (keyof Ledger)[];
    this.setPanel(['finance', s.loan, s.history.length, s.loan < LOAN_MAX, s.money > 0].join('|'), () => {
      const h = s.history.slice(-24);
      const max = Math.max(...h.map(Math.abs), 1);
      return `<div class="body"><h2>Finanse</h2>
        <div class="worth"><b>${this.live(() => zl(sim.worth()))}</b><small>wartość firmy</small></div>
        ${h.length > 1 ? `<div class="chart" role="img" aria-label="Wartość firmy w kolejnych miesiącach">${h.map((v) => `<i class="${v < 0 ? 'neg' : ''}" style="height:${Math.max(3, (Math.abs(v) / max) * 100)}%" title="${zl(v)}"></i>`).join('')}</div><p class="hint">Wartość firmy, ostatnie ${h.length} mies.</p>` : ''}
        <table><tr><th></th><th>Ten miesiąc</th><th>Poprzedni</th></tr>${rows.map((k) => `<tr><td>${LEDGER[k]}</td><td>${this.live(() => zl(s.month[k]))}</td><td>${this.live(() => zl(s.lastMonth[k]))}</td></tr>`).join('')}
        <tr class="sum"><td>Razem</td><td>${this.live(() => zl(rows.reduce((a, k) => a + s.month[k], 0)))}</td><td>${this.live(() => zl(rows.reduce((a, k) => a + s.lastMonth[k], 0)))}</td></tr></table>
        <h3>Kredyt ${zl(s.loan)}</h3><p class="hint">Do ${zl(LOAN_MAX)}, 1% miesięcznie.</p>
        <div class="pair"><button class="second" data-do="loan" data-a="1" ${s.loan < LOAN_MAX ? '' : 'disabled'}>Pożycz ${zl(LOAN_STEP)}</button><button class="second" data-do="loan" data-a="-1" ${s.loan > 0 && s.money > 0 ? '' : 'disabled'}>Spłać</button></div></div>`;
    }, force);
  }

  private renderHelp(force: boolean): void {
    this.setPanel(`help|${this.asking}`, () => `<div class="body"><h2>Jak grać</h2>
      <p>Kupuj zakłady, woź między nimi towar i sprzedawaj go w miastach albo przez port. Kliknij zakład lub miasto na mapie, żeby zacząć.</p>
      <h3>Łańcuchy towarów</h3>
      <p>${swatch('grain')}Zboże z farmy → młyn → ${swatch('bread')}pieczywo → dom handlowy</p>
      <p>${swatch('wood')}Drewno z tartaku → ${swatch('furniture')}fabryka mebli → dom handlowy</p>
      <p>${swatch('coal')}Węgiel i ${swatch('ore')}ruda → huta → ${swatch('steel')}stal → fabryka → ${swatch('tools')}narzędzia → dom handlowy</p>
      <h3>Miasta</h3>
      <p>Każde miasto ma swoją funkcję: w górniczym kopalnie dają więcej, w rolniczym farmy, a stolica kupuje najwięcej mebli. Port skupuje wszystko i sprowadza surowce.</p>
      <h3>Sterowanie</h3>
      <dl><dt>Przesuwanie</dt><dd>przeciąganie, WSAD lub strzałki</dd><dt>Przybliżanie</dt><dd>kółko myszy, + i -</dd><dt>Skok w inne miejsce</dt><dd>mała mapa</dd><dt>Pauza</dt><dd>spacja</dd><dt>Tempo</dt><dd>1, 2, 3</dd></dl>
      <h3>Świat nr ${this.sim.map.seed}</h3>
      <p class="hint">Gra zapisuje się sama w tej przeglądarce. Każdy nowy świat ma inne miasta, rzeki i lasy.</p>
      ${this.asking ? `<label class="row">Numer <input id="world" type="number" min="1" max="999999" placeholder="losowy" inputmode="numeric"></label>
      <p class="hint">Obecna firma przepadnie.</p><button class="go" data-do="world">Zacznij nowy świat</button>` : '<button class="second" data-do="ask">Nowy świat</button>'}
      <p class="hint">Modele pojazdów: Polyfork, licencja CC BY 4.0.</p></div>`, force);
  }

  private goalKey = '';
  private renderGoals(): void {
    const { goals } = this.sim.state;
    const key = goals.join();
    if (key === this.goalKey && $('goals').innerHTML) return;
    this.goalKey = key;
    const next = GOALS.filter((g) => !goals.includes(g.id)).slice(0, 3);
    $('goals').innerHTML = next.length
      ? `<h2>Cele <small>${goals.length} z ${GOALS.length}</small></h2><ul>${next.map((g, i) => `<li class="${i ? '' : 'now'}">${g.text}${g.reward ? `<small>nagroda ${zl(g.reward)}</small>` : ''}${!i && GOAL_SITE[g.id] ? `<button class="link" data-do="show" data-a="${GOAL_SITE[g.id]}">Pokaż na mapie</button>` : ''}</li>`).join('')}</ul>`
      : '<h2>Wszystkie cele osiągnięte</h2>';
  }

  private fleetKey = '';
  private fleetBinds = new Map<string, Bind>();
  private renderFleet(): void {
    const list = this.sim.state.vehicles;
    const sel = this.selection?.kind === 'vehicle' ? this.selection.id : 0;
    const key = `${sel}|${list.map((v) => `${v.id}${v.from}${v.to}`).join()}`;
    const el = $('fleet');
    el.hidden = !list.length;
    if (key !== this.fleetKey) {
      this.fleetKey = key;
      const keep = this.binds;
      this.binds = this.fleetBinds = new Map();
      el.innerHTML = list.map((v) => `<button data-do="vehicle" data-a="${v.id}" aria-pressed="${v.id === sel}" title="${this.name(v.from)} – ${this.name(v.to)}"><img src="${this.thumbs[v.kind]}" alt="${VEHICLES[v.kind].name} nr ${v.id}" width="180" height="90">${this.bar(() => v.cargo / VEHICLES[v.kind].capacity)}</button>`).join('');
      this.binds = keep;
    } else this.flush(el, this.fleetBinds);
  }

  toast(n: Notice): void {
    const d = document.createElement('div');
    d.className = `toast ${n.tone}`;
    d.textContent = n.text;
    $('toasts').append(d);
    while ($('toasts').childElementCount > 3) $('toasts').firstElementChild!.remove();
    setTimeout(() => d.remove(), 5200);
  }
}
