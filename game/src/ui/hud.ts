// Interfejs: pasek górny, cele, flota, panel zakładu i finansów. Zwykły DOM, bez bibliotek.
import {
  DAYS_PER_MONTH, LOAN_MAX, LOAN_STEP, PRODUCTS, PRODUCT_IDS, RETAIL, RETAIL_IDS, RIVAL, SITES, SITE_IDS, VEHICLES, VEHICLE_KINDS,
  type Product, type RetailProduct, type SiteId, type VehicleKind,
} from '../sim/config';
import { GOALS, type Ledger, type Notice, type Sim, type Vehicle } from '../sim/sim';
import { ASSETS } from '../view/stage';

export type Selection = { kind: 'site'; id: SiteId } | { kind: 'vehicle'; id: number } | { kind: 'finance' } | { kind: 'help' } | null;
type Bind = () => string | number;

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
  close: icon('M4.6 3.2L10 8.6l5.4-5.4 1.4 1.4L11.4 10l5.4 5.4-1.4 1.4L10 11.4l-5.4 5.4-1.4-1.4L8.6 10 3.2 4.6z'),
};
const LEDGER: Record<keyof Ledger, string> = {
  shop: 'Sprzedaż w sklepie', export: 'Eksport', upkeep: 'Utrzymanie zakładów', vehicles: 'Utrzymanie pojazdów', interest: 'Odsetki', invest: 'Inwestycje',
};
const swatch = (p: Product) => `<i class="dot" style="background:${PRODUCTS[p].color}"></i>`;

export class Hud {
  selection: Selection = null;
  speed = 1;
  private binds = new Map<string, Bind>();
  private count = 0;
  private key = '';
  private kind: VehicleKind = 'truck_small';
  private target: SiteId | null = null; // tylko świadomy wybór gracza; inaczej podpowiadamy najlepszy cel
  private marks = new Map<SiteId, HTMLButtonElement>();
  private topBinds = new Map<string, Bind>();

  constructor(
    private readonly sim: Sim,
    private readonly on: { select: (s: Selection) => void; restart: () => void },
  ) {
    this.buildTop();
    this.buildMarks();
    document.addEventListener('click', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-do]');
      if (el && !(el as HTMLButtonElement).disabled) this.act(el.dataset.do!, el.dataset.a ?? '');
    });
    document.addEventListener('input', (e) => {
      const el = e.target as HTMLInputElement;
      if (el.dataset.price) this.sim.setPrice(el.dataset.price as RetailProduct, Number(el.value));
      if (el.dataset.target !== undefined) {
        this.target = el.value as SiteId;
        this.refresh(true);
      }
      if (el.dataset.reroute) {
        const [from, to] = el.value.split('>') as [SiteId, SiteId];
        this.sim.reroute(Number(el.dataset.reroute), from, to);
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

  private name(id: SiteId): string {
    return this.sim.world.layout.sites[id].name;
  }

  private act(what: string, a: string): void {
    const { sim } = this;
    const [x, y] = a.split('>');
    switch (what) {
      case 'speed': return this.setSpeed(Number(a));
      case 'close': return this.on.select(null);
      case 'finance': return this.on.select(this.selection?.kind === 'finance' ? null : { kind: 'finance' });
      case 'help': return this.on.select(this.selection?.kind === 'help' ? null : { kind: 'help' });
      case 'site': this.target = null; return this.on.select({ kind: 'site', id: a as SiteId });
      case 'vehicle': return this.on.select({ kind: 'vehicle', id: Number(a) });
      case 'buy': sim.buySite(a as SiteId); break;
      case 'upgrade': sim.upgrade(a as SiteId); break;
      case 'kind': this.kind = a as VehicleKind; this.target = null; break;
      case 'send': {
        const v = sim.buyVehicle(this.kind, x as SiteId, y as SiteId);
        if (v) this.toast({ text: `${VEHICLES[v.kind].name} rusza na trasę ${this.name(v.from)} – ${this.name(v.to)}`, tone: 'info' });
        break;
      }
      case 'sell': sim.sellVehicle(Number(a)); return this.on.select(null);
      case 'loan': sim.borrow(Number(a) > 0 ? 1 : -1); break;
      case 'restart': return this.on.restart();
    }
    this.refresh(true);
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
        return s().day < DAYS_PER_MONTH ? 'pierwszy miesiąc' : `${signed(m.shop + m.export + m.upkeep + m.vehicles + m.interest)} w zeszłym miesiącu`;
      })}</small></button>
      <div class="fact"><b>${this.live(() => Math.floor(s().population).toLocaleString('pl-PL'))}</b><small>mieszkańców</small></div>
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
    for (const id of SITE_IDS) {
      const b = document.createElement('button');
      b.className = 'mark';
      b.dataset.do = 'site';
      b.dataset.a = id;
      $('marks').append(b);
      this.marks.set(id, b);
    }
  }

  placeMark(id: SiteId, x: number, y: number, visible: boolean, near: boolean): void {
    const m = this.marks.get(id)!;
    m.hidden = !visible;
    if (visible) m.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    m.classList.toggle('near', near);
  }

  private updateMarks(): void {
    for (const [id, el] of this.marks) {
      const st = this.sim.state.sites[id];
      const free = SITES[id].price === 0;
      const state = free ? 'public' : !st.owned ? 'sale' : id === 'shop' || st.running > 0.12 ? 'on' : 'idle';
      const info = state === 'sale' ? zl(SITES[id].price) : state === 'idle' ? this.why(id) : '';
      const html = `<b>${this.name(id)}</b>${info ? `<small>${info}</small>` : ''}`;
      if (el.dataset.state !== state || el.dataset.html !== html) {
        el.dataset.state = state;
        el.dataset.html = html;
        el.innerHTML = html;
      }
      el.classList.toggle('sel', this.selection?.kind === 'site' && this.selection.id === id);
    }
  }

  /** Dlaczego zakład stoi. */
  private why(id: SiteId): string {
    const recipe = SITES[id].recipe;
    const { stock } = this.sim.state.sites[id];
    if (!recipe) return '';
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
      this.setPanel('bankrupt', () => `<div class="body"><h2>Koniec gry</h2><p>Firma była trzy miesiące z rzędu na minusie i bank ją zamknął. Doszła do ${Math.floor(s.day / 30)}. miesiąca.</p><button class="go" data-do="restart">Zacznij od nowa</button></div>`, force);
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
    return `<img src="${ASSETS}thumbs/${img}.webp" alt="" width="560" height="280"><div class="body"><h2>${title}</h2><p>${sub}</p>`;
  }

  private renderSite(id: SiteId, force: boolean): void {
    const { sim } = this;
    const st = sim.state.sites[id];
    const def = SITES[id];
    const here = sim.state.vehicles.filter((v) => v.from === id || v.to === id);
    const afford = (n: number) => sim.state.money >= n;
    const up = sim.upgradePrice(id);
    const key = ['site', id, st.owned, st.level, here.map((v) => v.id).join(), sim.state.vehicles.length, afford(def.price), up !== null && afford(up), VEHICLE_KINDS.map((k) => afford(VEHICLES[k].price)).join(), SITE_IDS.map((k) => sim.state.sites[k].owned).join()].join('|');
    this.setPanel(key, () => {
      let h = this.head(id, this.name(id), def.text);
      if (id === 'depot') {
        h += `<p class="hint">Pojazd kupujesz w panelu zakładu, z którego ma wozić towar.</p><h3>Flota</h3>${this.vehicleList(sim.state.vehicles) || '<p class="hint">Nie masz jeszcze pojazdów.</p>'}`;
        return `${h}</div>`;
      }
      if (id === 'export') {
        h += `<h3>Ceny skupu za tonę</h3><table>${PRODUCT_IDS.map((p) => `<tr><td>${swatch(p)}${PRODUCTS[p].name}</td><td>${this.live(() => zl(sim.exportPrice(p)))}</td></tr>`).join('')}</table>`;
        if (here.length) h += `<h3>Dostawy</h3>${this.vehicleList(here)}`;
        return `${h}</div>`;
      }
      if (def.recipe) {
        const inputs = Object.keys(def.recipe.in) as Product[];
        h += `<div class="flow">${inputs.map((p) => `${swatch(p)}${PRODUCTS[p].name}`).join(' + ')}${inputs.length ? '<span>daje</span>' : ''}${swatch(def.recipe.out)}${PRODUCTS[def.recipe.out].name}<b>${this.live(() => `${sim.rate(id).toFixed(1).replace('.', ',')} t dziennie`)}</b></div>`;
      }
      if (!st.owned) {
        h += `<dl><dt>Cena zakupu</dt><dd>${zl(def.price)}</dd><dt>Utrzymanie</dt><dd>${zl(def.upkeep * DAYS_PER_MONTH)} miesięcznie</dd></dl>
          <button class="go" data-do="buy" data-a="${id}" ${afford(def.price) ? '' : 'disabled'}>${afford(def.price) ? `Kup za ${zl(def.price)}` : `Brakuje ${zl(def.price - sim.state.money)}`}</button>`;
        return `${h}</div>`;
      }
      if (def.recipe) h += `<h3>Praca ${this.live(() => `${Math.round(st.running * 100)}%`, 'num')}</h3>${this.bar(() => st.running, 'work')}<p class="hint">${this.live(() => (st.running < 0.9 ? this.why(id).replace(/^./, (c) => c.toUpperCase()) : 'Pełna moc'))}</p>`;
      const products = [...def.accepts, ...(def.recipe ? [def.recipe.out] : [])];
      h += `<h3>Magazyn</h3>${products.map((p) => `<div class="stock"><span>${swatch(p)}${PRODUCTS[p].name}</span>${this.live(() => `${tons(st.stock[p] ?? 0)} z ${sim.capacity(id)}`, 'num')}${this.bar(() => (st.stock[p] ?? 0) / sim.capacity(id))}</div>`).join('')}`;
      if (id === 'shop') h += RETAIL_IDS.map((p) => this.priceBox(p)).join('');
      if (def.recipe) h += this.dispatch(id);
      if (here.length) h += `<h3>Pojazdy na trasach</h3>${this.vehicleList(here)}`;
      h += `<h3>Poziom ${st.level} z 3</h3><p class="hint">Utrzymanie ${zl(sim.upkeep(id) * DAYS_PER_MONTH)} miesięcznie.</p>`;
      if (up !== null) h += `<button class="second" data-do="upgrade" data-a="${id}" ${afford(up) ? '' : 'disabled'}>${def.recipe ? `Rozbuduj do ${sim.rate(id, st.level + 1).toFixed(1).replace('.', ',')} t dziennie` : 'Powiększ magazyn'} za ${zl(up)}</button>`;
      return `${h}</div>`;
    }, force);
  }

  private priceBox(p: RetailProduct): string {
    const m = this.sim.state.market[p];
    const { ref } = RETAIL[p];
    return `<h3>${PRODUCTS[p].name}: cena ${this.live(() => zl(m.price), 'num')}</h3>
      <input type="range" id="price-${p}" data-price="${p}" aria-label="Cena: ${PRODUCTS[p].name}" min="${ref * 0.5}" max="${ref * 1.8}" step="10" value="${m.price}">
      <dl><dt>${RIVAL} sprzedaje za</dt><dd>${this.live(() => zl(m.rival))}</dd><dt>Twój udział w rynku</dt><dd>${this.live(() => `${Math.round(m.share * 100)}%`)}</dd><dt>Popyt w mieście</dt><dd>${this.live(() => `${m.demand.toFixed(1).replace('.', ',')} t dziennie`)}</dd></dl>`;
  }

  /** Kupno pojazdu od razu z trasą. */
  private dispatch(from: SiteId): string {
    const { sim } = this;
    const kinds = VEHICLE_KINDS.filter((k) => !VEHICLES[k].rail || sim.world.layout.sites[from].rail !== null);
    if (!kinds.includes(this.kind)) this.kind = kinds[0]!;
    const def = VEHICLES[this.kind];
    const routes = sim.routes(this.kind).filter((r) => r.from === from);
    const to = (routes.find((r) => r.to === this.target) ?? routes.find((r) => r.to !== 'export') ?? routes[0])?.to;
    const ok = sim.state.money >= def.price;
    const out = SITES[from].recipe!.out;
    const missing = SITE_IDS.filter((s) => SITES[s].price > 0 && !sim.state.sites[s].owned && SITES[s].accepts.includes(out));
    return `<h3>Wyślij towar: ${PRODUCTS[out].name.toLowerCase()}</h3>
      <div class="kinds">${kinds.map((k) => `<button data-do="kind" data-a="${k}" aria-pressed="${k === this.kind}"><img src="${ASSETS}thumbs/${k}.webp" alt="" width="360" height="180"><b>${VEHICLES[k].name}</b><small>${VEHICLES[k].capacity} t, ${zl(VEHICLES[k].price)}</small></button>`).join('')}</div>
      <label class="row">Dokąd <select id="target" data-target>${routes.map((r) => `<option value="${r.to}" ${r.to === to ? 'selected' : ''}>${this.name(r.to)}</option>`).join('')}</select></label>
      ${missing.map((s) => `<p class="hint">${this.name(s)} też przyjmuje ten towar, ale najpierw trzeba ten zakład kupić.</p>`).join('')}
      <button class="go" data-do="send" data-a="${from}>${to}" ${ok ? '' : 'disabled'}>${ok ? `Kup i wyślij za ${zl(def.price)}` : `Brakuje ${zl(def.price - sim.state.money)}`}</button>`;
  }

  private status(v: Vehicle): string {
    const { sim } = this;
    if (v.phase === 'loading') return (sim.state.sites[v.from].stock[v.product] ?? 0) < 0.1 && v.cargo < VEHICLES[v.kind].capacity ? 'czeka na towar' : 'załadunek';
    if (v.phase === 'unloading') return v.to !== 'export' && (sim.state.sites[v.to].stock[v.product] ?? 0) >= sim.capacity(v.to) - 0.1 ? 'czeka, magazyn pełny' : 'rozładunek';
    return v.phase === 'toPickup' ? 'jedzie po towar' : 'wiezie towar';
  }

  private vehicleList(list: Vehicle[]): string {
    return `<ul class="list">${list.map((v) => `<li><button data-do="vehicle" data-a="${v.id}"><img src="${ASSETS}thumbs/${v.kind}.webp" alt="" width="360" height="180"><span><b>${this.name(v.from)} – ${this.name(v.to)}</b><small>${swatch(v.product)}${this.live(() => `${tons(v.cargo)}, ${this.status(v)}`)}</small></span></button></li>`).join('')}</ul>`;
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
      <label class="row">Trasa <select id="route" data-reroute="${id}">${routes.map((r) => `<option value="${r.from}>${r.to}" ${r.from === v.from && r.to === v.to ? 'selected' : ''}>${this.name(r.from)} – ${this.name(r.to)}</option>`).join('')}</select></label>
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
    this.setPanel('help', () => `<div class="body"><h2>Jak grać</h2>
      <p>Kupuj zakłady, woź między nimi towar i sprzedawaj go w mieście albo na eksport. Kliknij zakład na mapie, żeby zacząć.</p>
      <h3>Łańcuchy towarów</h3>
      <p>${swatch('grain')}Zboże z farmy → młyn → ${swatch('bread')}chleb → dom handlowy</p>
      <p>${swatch('coal')}Węgiel i ${swatch('ore')}ruda → huta → ${swatch('steel')}stal → fabryka → ${swatch('tools')}narzędzia → dom handlowy</p>
      <h3>Sterowanie</h3>
      <dl><dt>Przesuwanie</dt><dd>lewy przycisk lub WSAD</dd><dt>Obrót</dt><dd>prawy przycisk lub Q, E</dd><dt>Przybliżanie</dt><dd>kółko myszy</dd><dt>Pauza</dt><dd>spacja</dd><dt>Tempo</dt><dd>1, 2, 3</dd></dl>
      <p class="hint">Gra zapisuje się sama w tej przeglądarce.</p>
      <button class="second" data-do="restart">Zacznij od nowa</button></div>`, force);
  }

  private goalKey = '';
  private renderGoals(): void {
    const { goals } = this.sim.state;
    const key = goals.join();
    if (key === this.goalKey && $('goals').innerHTML) return;
    this.goalKey = key;
    const next = GOALS.filter((g) => !goals.includes(g.id)).slice(0, 3);
    $('goals').innerHTML = next.length
      ? `<h2>Cele <small>${goals.length} z ${GOALS.length}</small></h2><ul>${next.map((g, i) => `<li class="${i ? '' : 'now'}">${g.text}${g.reward ? `<small>nagroda ${zl(g.reward)}</small>` : ''}</li>`).join('')}</ul>`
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
      el.innerHTML = list.map((v) => `<button data-do="vehicle" data-a="${v.id}" aria-pressed="${v.id === sel}" title="${this.name(v.from)} – ${this.name(v.to)}"><img src="${ASSETS}thumbs/${v.kind}.webp" alt="${VEHICLES[v.kind].name} nr ${v.id}" width="360" height="180">${this.bar(() => v.cargo / VEHICLES[v.kind].capacity)}</button>`).join('');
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
