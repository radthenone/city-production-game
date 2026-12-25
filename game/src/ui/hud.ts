// Interfejs mapy: pasek górny, menu firmy, etykiety nad budynkami i panel zaznaczonego miejsca. Zwykły DOM, bez bibliotek.
import {
  ADS, AD_DAYS, REACH, defOf, HQ, HQ_TOP, UPGRADE_DAYS, CITY_ROLE, DAYS_PER_MONTH, IMPORTS, LINES, MAKERS, SOW_DAYS, PRODUCTS, RETAIL, RETAIL_IDS, SELL_BACK, SITES, TRAIN, WAGON_OF, WAGONS_MAX, VEHICLES, VEHICLE_KINDS, tradeDef, tradesOf, topLevel,
  type Product, type Retail, type Trade, type VehicleKind,
} from '../sim/config';
import { baseOf, designDays, formIcon, isDesigned, type Designed, type Draft } from '../sim/projects';
import { LESSONS, lesson } from '../sim/tutorial';
import { GOALS, ME, total, type Notice, type Haul, type Sim, type Vehicle } from '../sim/sim';
import type { Thumbs } from '../view/assets';
import type { MapCamera } from '../view/camera';
import { px, py } from '../view/scene';
import { CITIES, sizeName, isHq, isHub, isService, type SiteType, type Works } from '../world/catalog';
import { hasRoom, isYard, WAGE } from '../sim/room';
import { troubles } from '../sim/trouble';
import { giveUp, hubOf, place as sign, wayOf, type Deal, type Way } from '../sim/trade';
import { asking, auctionOf, talkOf } from '../sim/market';
import { auctionAct, auctionBox, putUpBox, talkBox } from './auction';
import { adjust, hubBox, NEW_DEAL, suggest } from './trade';
import { Inside } from './inside';
import { blankDraft, editDraft, produceAll } from './projects';
import { Mall } from './mall';
import type { Place } from '../world/gen';
import { $, badge, bar, cap, esc, firm, ICONS, int, km, left, live, logo, many, Pane, pct, short, signed, swatch, tons, zl } from './parts';
import { pct1, place, ranking, TABS, watchPlots, windowOf, type Choice, type Names, type Tab } from './windows';

export type Selection = { kind: 'site'; id: string } | { kind: 'vehicle'; id: number } | { kind: 'city'; id: number } | { kind: 'ad'; id: string } | null;
interface Mark {
  id: string;
  el: HTMLButtonElement;
  x: number;
  y: number;
  type: 'city' | 'site' | 'ad';
  w: number;
  on: boolean;
}
const LOW = 0.24; // poniżej tej skali punkty firm to same znaki

/** Która linia przychodzi z kolejnym poziomem. */
const NTH = ['', 'druga', 'trzecia', 'czwarta', 'piąta', 'szósta'];
export class Hud {
  selection: Selection = null;
  /** Otwarte okno menu; null = widać mapę. */
  choice: Choice | null = null;
  /** Model na desce kreślarskiej; zostaje po zamknięciu okna. */
  private draft: Draft | null = null;
  speed = 1;
  /** Wnętrze punktu, do którego gracz wszedł. */
  readonly inside = new Inside({ goods: (id) => this.goods(id), lines: (id) => this.lines(id), changed: () => this.refresh(true), name: (id) => this.name(id) });
  /** Pasaż centrum handlowego, po którym gracz chodzi. */
  readonly mall = new Mall({ pick: (id) => this.on.select(id ? { kind: 'site', id } : null), closed: () => { if (this.selection?.kind === 'site' && this.sim.place(this.selection.id).host) this.on.select(null); } });
  private kind: VehicleKind = 'truck_small';
  private wagons = 2; // ile wagonów w nowym zestawie
  private deal: Deal = NEW_DEAL;
  private quit = ''; // umowa, której zerwanie czeka na potwierdzenie
  private target = ''; // tylko świadomy wybór gracza; inaczej podpowiadamy najbliższy cel
  private cargo: Product | '' = ''; // towar wybrany dla nowego pojazdu; pusty = wszystko, czego brakuje
  private selling = ''; // punkt, którego sprzedaż czeka na potwierdzenie
  private marks = new Map<string, Mark>();
  private sim!: Sim;
  private readonly top = new Pane($('top'));
  private readonly panel = new Pane($('panel'));
  private readonly window = new Pane($('window'));
  private readonly names: Names = { site: (id) => this.name(id), status: (v) => this.status(v), why: (id) => this.why(id), spot: (id) => this.spotName(id), thumb: (k, c) => this.thumbs.get(k, c) };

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
      if (el.dataset.draft !== undefined && this.draft) this.draft.name = el.value; // bez odświeżania, żeby kursor został w polu
      if (el.dataset.load !== undefined) {
        this.cargo = el.value as Product | '';
        this.refresh(true);
      }
      if (el.dataset.deal) this.setDeal(el.dataset.deal === 'repeat' ? { repeat: el.checked } : { product: el.value as Product });
      if (el.dataset.reroute) {
        if (!this.sim.reroute(Number(el.dataset.reroute), this.route(el.value))) this.toast({ text: 'Na tej trasie nie ma czego wozić.', tone: 'bad' });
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
        else if (this.mall.id && !this.selection) this.mall.close();
        else this.on.select(null);
      } else if (['Digit1', 'Digit2', 'Digit3'].includes(e.code)) this.setSpeed([1, 2, 4][Number(e.code.slice(5)) - 1]!);
    });
  }

  /** Podpina nowy świat. */
  load(sim: Sim): void {
    this.inside.close();
    this.mall.close();
    this.sim = sim;
    this.selection = this.choice = null;
    this.panel.key = this.window.key = this.goalKey = '';
    this.target = this.cargo = this.selling = '';
    this.deal = NEW_DEAL;
    $('goals').innerHTML = $('toasts').innerHTML = '';
    this.buildTop();
    this.buildMarks();
    this.setSpeed(this.speed);
    this.refresh(true);
  }

  private route(a: string): Haul {
    const [from, to, product] = a.split('>') as [string, string, Product | ''];
    return { from, to, product: product || null };
  }

  /** Nazwa z miastem, a gdy w mieście są dwa takie same zakłady, także z numerem. */
  private name(id: string): string {
    const { sim } = this;
    const { host, city } = sim.place(id);
    if (host) return `${sim.name(id)}, lokal ${id.split('.')[1]}`;
    const same = sim.map.places.filter((p) => p.type === sim.type(id) && p.city === city);
    return `${sim.name(id)}${same.length > 1 ? ` ${same.findIndex((p) => p.id === id) + 1}` : ''}`;
  }

  private spotName(id: string): string {
    const q = this.sim.spot(id);
    const k = Number(id.split('.')[1]) + 1;
    return `${ADS[q.kind].name} ${q.kind === 'bus' || q.kind === 'tram' ? 'nr ' : ''}${k}`;
  }

  private setQuit(id: string): void {
    this.quit = id;
    if (this.choice) this.choice.quit = id;
  }

  private setDraft(d: Draft): void {
    this.draft = d;
    if (this.choice) this.choice.draft = d;
  }

  private setDeal(more: Partial<Deal>): void {
    this.deal = adjust(this.sim, this.deal, more);
    if (this.choice) this.choice.deal = this.deal;
    this.refresh(true);
  }

  open(tab: Tab | null, more: Partial<Choice> = {}): void {
    this.draft ??= blankDraft(this.sim);
    this.choice = tab ? { tab, company: -1, city: this.selection?.kind === 'city' ? this.selection.id : this.selection?.kind === 'ad' ? this.sim.spot(this.selection.id).city : this.selection?.kind === 'site' ? this.sim.place(this.selection.id).city : this.sim.me.home, asking: false, deal: this.deal, quit: '', draft: this.draft, ...more } : null;
    if (tab === 'trade' && this.deal === NEW_DEAL) this.deal = this.choice!.deal = suggest(this.sim, 'sea');
    this.window.key = '';
    this.refresh(true);
    document.querySelector('#menu [aria-pressed=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }

  private act(what: string, a: string): void {
    const { sim } = this;
    if (what !== 'sellSite') this.selling = '';
    const quit = this.quit;
    this.setQuit('');
    if (['site', 'city', 'vehicle', 'ad', 'show'].includes(what)) this.inside.close();
    // z pasażu wychodzi się na mapę, chyba że wybór dotyczy lokalu w tym samym centrum
    if (['city', 'vehicle', 'ad', 'show', 'cities'].includes(what) || (what === 'site' && sim.place(a).host !== this.mall.id)) this.mall.close();
    switch (what) {
      case 'mall': void this.mall.open(sim, a, this.name(a)); return this.on.select(null);
      case 'speed': return this.setSpeed(Number(a));
      case 'zoom': return this.on.zoom(Number(a));
      case 'close': case 'cities': return this.on.select(null);
      case 'tab': return this.open(this.choice?.tab === a && this.choice.company < 0 ? null : (a as Tab));
      case 'shut': return this.open(null);
      case 'company': return this.open('rivals', { company: Number(a) });
      case 'marketOf': return this.open('market', { city: Number(a) });
      case 'site': this.target = this.cargo = ''; this.choice = null; return this.on.select({ kind: 'site', id: a });
      case 'city': this.choice = null; return this.on.select({ kind: 'city', id: Number(a) });
      case 'vehicle': this.choice = null; return this.on.select({ kind: 'vehicle', id: Number(a) });
      case 'endLesson': sim.state.lesson = null; this.goalKey = ''; break;
      case 'show': {
        const id = this.find(a as SiteType);
        return id ? this.act('site', id) : this.toast({ text: 'Wszystkie takie punkty są już zajęte. Możesz odkupić punkt od konkurencji.', tone: 'info' });
      }
      case 'ad': this.choice = null; return this.on.select({ kind: 'ad', id: a });
      case 'adsOf': return this.open('ads', { city: Number(a) });
      case 'buyAd': if (sim.buyAd(a)) this.toast({ text: `${this.spotName(a)}, ${sim.map.cities[sim.spot(a).city]!.name}: reklama na 6 miesięcy`, tone: 'good' }); break;
      case 'buyHq': {
        const first = !sim.me.hq;
        if (sim.buyHq(a)) {
          this.toast({ text: first ? 'Centrala otwarta. Czas rusza, kup pierwszy zakład i sklep.' : 'Centrala przeniesiona.', tone: 'good' });
          this.buildTop();
          this.goalKey = '';
        }
        break;
      }
      case 'upHq': sim.upgradeHq(); break;
      case 'buy': sim.buySite(a); break;
      case 'trade': {
        const [id, trade] = a.split('>') as [string, Trade];
        if (sim.setTrade(id, trade) && sim.site(id).owner === ME) this.toast({ text: `Nowa branża: ${tradeDef(sim.type(id), trade).name.toLowerCase()}. Sprawdź, skąd przywieźć towar.`, tone: 'good' });
        break;
      }
      case 'offer': {
        const from = sim.company(sim.site(a).owner).name;
        if (sim.takeOver(a, ME, asking(sim, a))) this.toast({ text: `${from} sprzedaje Ci punkt: ${this.name(a)}`, tone: 'good' });
        break;
      }
      case 'bid': case 'propose': case 'putUp': case 'answer': {
        const said = auctionAct(sim, what, a);
        if (said) this.toast(said);
        break;
      }
      case 'sellSite': {
        if (this.selling === a) {
          sim.sellSite(a);
          this.selling = '';
        } else this.selling = a;
        break;
      }
      case 'inside': this.choice = null; void this.inside.open(sim, a); break;
      case 'upgrade': sim.upgrade(a); break;
      case 'abroad': this.deal = suggest(sim, a as Way); return this.open('trade');
      case 'deal': {
        const [field, v] = a.split('>') as [keyof Deal, string];
        return this.setDeal({ [field]: field === 'qty' ? Number(v) : v });
      }
      case 'order': {
        const o = sign(sim, ME, this.deal);
        if (o) this.toast({ text: o.dir === 'export' ? `Umowa podpisana. Dowieź ${o.qty} t ${o.way === 'sea' ? 'do portu' : 'na lotnisko'}: ${PRODUCTS[o.product].name.toLowerCase()}` : 'Zamówienie złożone, towar rusza w drogę', tone: 'good' });
        break;
      }
      case 'giveUp': {
        const open = sim.state.orders.find((o) => o.id === Number(a))?.phase === 'open';
        if (open && quit !== a) this.setQuit(a);
        else giveUp(sim, Number(a));
        break;
      }
      case 'boxes': sim.trade(Number(a)); break;
      case 'kind': this.kind = a as VehicleKind; this.target = ''; break;
      case 'wagons': this.wagons = Math.min(WAGONS_MAX, Math.max(1, this.wagons + Number(a))); break;
      case 'model': {
        const [id, k, m] = a.split('>') as [string, string, string];
        sim.setModel(id, m, ME, Number(k));
        break;
      }
      case 'line': {
        const [id, k, line] = a.split('>') as [string, string, string];
        const name = ({ farm: 'Pole', ranch: 'Stado' } as Record<string, string>)[sim.type(id)] ?? 'Linia';
        if (sim.setLine(id, Number(k), Number(line))) this.toast({ text: `${name} ${Number(k) + 1}: ${LINES[sim.type(id) as Works]!.list[Number(line)]!.name.toLowerCase()}`, tone: 'good' });
        break;
      }
      case 'projects':
        this.draft = blankDraft(sim, a ? (a as Designed) : undefined);
        return this.open('projects');
      case 'draft': this.setDraft(editDraft(sim, this.draft!, a)); break;
      case 'draw': {
        const d = sim.draw(this.draft!);
        if (d) {
          this.toast({ text: `Rusza projekt: ${d.name}. Będzie gotowy za ${designDays(d.product)} dni`, tone: 'good' });
          this.setDraft(blankDraft(sim, d.product));
        }
        break;
      }
      case 'redraw': if (sim.redraw(a)) this.toast({ text: `${sim.design(ME, a)!.name}: model odświeżony, znów przyciąga klientów`, tone: 'good' }); break;
      case 'retire':
        if (quit !== a) this.setQuit(a);
        else sim.retire(a);
        break;
      case 'produce': {
        const n = produceAll(sim, a);
        this.toast({ text: n ? `${sim.design(ME, a)!.name}: rusza na ${many(n, 'linii', 'liniach', 'liniach')}` : 'Żadna linia nie robi tego towaru', tone: n ? 'good' : 'bad' });
        break;
      }
      case 'send': {
        const v = sim.buyVehicle(this.kind, this.route(a), ME, this.wagons);
        if (v) this.toast({ text: `${v.kind === 'wagon' ? many(v.count, 'wagon czeka', 'wagony czekają', 'wagonów czeka') : `${VEHICLES[v.kind].name} rusza`}: ${this.name(v.from)} – ${this.name(v.to)}`, tone: 'info' });
        break;
      }
      case 'take': {
        const [old, to] = a.split('>') as [string, string];
        const [moved, left] = sim.takeSuppliers(old, to);
        this.toast({ text: `${many(moved, 'pojazd jeździ', 'pojazdy jeżdżą', 'pojazdów jeździ')} teraz do punktu ${this.name(to)}${left ? `, a ${left} zostaje na starej trasie: za daleko albo nieprzyjmowany towar` : ''}`, tone: moved ? 'good' : 'bad' });
        break;
      }
      case 'clear': {
        const [id, p] = a.split('>') as [string, Product];
        sim.clearStock(id, p);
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
    return sim.map.places.filter((p) => p.type === type && sim.site(p.id).owner < 0 && (isHq(type) || sim.isOpen(p.id))).map((p) => p.id).sort((a, b) => score(a) - score(b))[0];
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
    const add = (key: string, what: string, a: string, x: number, y: number, type: Mark['type']) => {
      const el = document.createElement('button');
      el.className = type === 'city' ? 'mark town' : 'mark';
      el.dataset.do = what;
      el.dataset.a = a;
      el.hidden = true;
      box.append(el);
      this.marks.set(key, { id: key, el, x, y, type, w: 0, on: false });
    };
    for (const c of this.sim.map.cities) add(`city${c.id}`, 'city', String(c.id), px(c.x, c.y), py(c.x, c.y), 'city');
    for (const p of this.sim.map.places) if (!p.host) add(p.id, 'site', p.id, px(p.x + p.w / 2, p.y + p.d / 2), py(p.x, p.y) - this.roof(p), 'site');
    for (const q of this.sim.map.spots) if (q.kind !== 'bus' && q.kind !== 'tram') add(q.id, 'ad', q.id, px(q.x + 0.5, q.y + 0.5), py(q.x, q.y) - (q.kind === 'stop' ? -8 : q.kind === 'metro' ? 34 : 74), 'ad');
  }

  /** Z daleka miasta i znaki firm, z bliska nazwy działalności, a wolne punkty dopiero po przybliżeniu. */
  placeMarks(cam: MapCamera): void {
    const [w, h] = [innerWidth, innerHeight];
    const low = cam.zoom < LOW;
    if ($('marks').classList.toggle('low', low) !== this.low) {
      this.low = low;
      for (const m of this.marks.values()) m.w = 0;
    }
    const choosing = !this.sim.me.hq;
    const zero = cam.toScreen(0, 0);
    const taken: [number, number, number][] = [];
    const list: { m: Mark; rank: number; sel: boolean; x: number; y: number }[] = [];
    for (const [id, m] of this.marks) {
      const p = { x: zero.x + m.x * cam.zoom, y: zero.y + m.y * cam.zoom };
      const sel = (this.selection?.kind === 'site' || this.selection?.kind === 'ad') && this.selection.id === id;
      let on = p.x > -60 && p.x < w + 60 && p.y > 50 && p.y < h + 40;
      let rank = 0;
      if (m.type === 'ad') {
        on &&= (sel || cam.zoom > 0.68) && !choosing && (sel || !this.sim.ad(id)) && this.sim.spot(id).grow <= this.sim.spread(this.sim.spot(id).city);
        rank = 6;
      } else if (m.type === 'city') {
        on &&= cam.zoom < 0.5;
        rank = cam.zoom < 0.38 ? 1 : 9;
      } else if (on) {
        const type = this.sim.type(id);
        const { owner } = this.sim.site(id);
        const offer = isHq(type) && owner < 0;
        const from = offer ? (choosing ? 0.2 : 9) : owner >= 0 ? 0.09 : isHub(type) ? 0.13 : type === 'kiosk' ? 0.55 : SITES[type].pull ? 0.42 : 0.26;
        on = (sel || cam.zoom > from) && (isHq(type) || this.sim.stage(id) > 0) && (!choosing || offer || owner >= 0);
        rank = offer ? 2 : owner === ME ? 2 : owner > 0 ? 3 : 4;
      }
      if (on) list.push({ m, rank: sel ? 0 : rank, sel, ...p });
      else if (m.on) m.on = !(m.el.hidden = true);
    }
    list.sort((a, b) => a.rank - b.rank);
    for (const { m, sel, x, y } of list) {
      // zachodzące na siebie etykiety ustępują ważniejszym
      const half = (m.w || (low && m.type !== 'city' ? 26 : 110)) / 2;
      const tall = m.type === 'city' ? 44 : low ? 24 : 40;
      const on = sel || !taken.some(([tx, ty, q]) => Math.abs(tx - x) < q + half + 3 && Math.abs(ty - y) < tall);
      if (on) taken.push([x, y, half]);
      if (m.on !== on) {
        if (on) this.updateMark(m.id, m);
        m.on = on;
        m.el.hidden = !on;
      }
      if (!on) continue;
      m.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      if (!m.w) m.w = m.el.offsetWidth;
    }
  }
  private low = false;

  /** Tylko etykiety na ekranie; pozostałe dostają treść, gdy się na nim pojawią. */
  private updateMarks(): void {
    for (const [id, m] of this.marks) if (m.on) this.updateMark(id, m);
  }

  private updateMark(id: string, m: Mark): void {
    const { sim } = this;
    let state = 'town';
    let html: string;
    let color = '';
    if (m.type === 'ad') {
      state = 'ad';
      const a = sim.ad(id);
      html = `<b><i>${ADS[sim.spot(id).kind].name}</i></b><small>${a ? esc(sim.company(a.owner).name) : zl(sim.adPrice(id))}</small>`;
    } else if (m.type === 'city') {
      const c = sim.map.cities[Number(id.slice(4))]!;
      html = `<b>${c.name}</b><small>${sizeName(sim.state.cities[c.id]!.population)}, ${int(Math.round(sim.state.cities[c.id]!.population / 100) * 100)}</small>`;
    } else {
      const { owner, build, level } = sim.site(id);
      const def = sim.def(id);
      const p = sim.place(id);
      const y = py(p.x, p.y) - this.roof(p); // budynek mógł urosnąć
      m.y = y;
      if (isHq(p.type)) {
        const c = owner >= 0 ? sim.company(owner) : null;
        color = c?.color ?? '';
        state = c ? 'own' : 'sale';
        html = c ? `<b>${logo(c.logo)}<i>Centrala</i></b><small>${build ? `w budowie, ${left(build.until - sim.state.day)}` : `${esc(c.name)}, ${HQ[level - 1]!.name.toLowerCase()}`}</small>` : `<b><i>${def.name}</i></b><small>${zl(sim.hqPrice(id))}</small>`;
      } else if (!sim.isOpen(id)) {
        state = 'public';
        html = `<b><i>${def.name}</i></b><small>w budowie, ${left(sim.site(id).open - sim.state.day)}</small>`;
      } else if (owner >= 0) {
        const c = sim.company(owner);
        color = c.color;
        state = 'own';
        const bad = owner === ME && troubles(sim, id).length > 0;
        html = `<b>${logo(c.logo)}<i>${def.name}</i></b><small>${esc(c.name)}</small>${bad ? '<em title="Coś tu nie działa, kliknij">!</em>' : ''}${auctionOf(sim, id) ? `<em class="lot" title="Licytacja">${ICONS.hammer}</em>` : ''}`;
      } else {
        state = def.price === 0 ? 'public' : 'sale';
        const units = p.type === 'mall' ? this.units(id) : [];
        const free = units.filter((q) => sim.site(q.id).owner < 0).length;
        // centrum z moim sklepem ma na mapie mój znak
        const own = units.some((q) => sim.site(q.id).owner === ME);
        html = `<b>${own ? logo(sim.me.logo) : ''}<i>${def.name}</i></b>${def.price ? `<small>${zl(def.price)}</small>` : units.length ? `<small>${free ? many(free, 'wolny lokal', 'wolne lokale', 'wolnych lokali') : 'wszystko zajęte'}</small>` : ''}`;
      }
    }
    if (m.el.dataset.state !== state || m.el.dataset.html !== html || m.el.dataset.color !== color) {
      Object.assign(m.el.dataset, { state, html, color });
      m.el.style.setProperty('--firm', color);
      m.el.innerHTML = html;
      m.w = 0;
    }
    m.el.classList.toggle('sel', (this.selection?.kind === 'site' || this.selection?.kind === 'ad') && this.selection.id === id);
  }

  /** Dlaczego punkt nie pracuje na pełnych obrotach. */
  private why(id: string, k = 0): string {
    const { recipes, accepts } = this.sim.def(id);
    const recipe = recipes?.[k];
    const { stock, sown } = this.sim.site(id);
    if (sown[k]! > this.sim.state.day) return this.sim.type(id) === 'ranch' ? 'nowe stado dorasta' : 'nowy zasiew rośnie';
    const missing = (recipe ? (Object.keys(recipe.in) as Product[]) : accepts).filter((p) => (stock[p] ?? 0) < 0.1);
    if (!recipe && missing.length === accepts.length) return 'puste półki';
    if (missing.length) return `brakuje: ${missing.map((p) => PRODUCTS[p].name.toLowerCase()).join(', ')}`;
    return recipe && (stock[recipe.out] ?? 0) >= this.sim.capacity(id, recipe.out) - 0.5 ? 'pełny magazyn' : 'rusza';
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
    if (this.inside.id) return this.inside.refresh(force);
    const sel = this.selection;
    const choosing = !sim.me.hq && !!$('found').hidden;
    document.body.classList.toggle('choosing', choosing);
    $('panel').hidden = !sel && !choosing;
    document.body.classList.toggle('open', !!sel || choosing);
    if (!sel && choosing) this.renderChoice(force);
    else if (!sel) this.panel.key = '';
    else if (sel.kind === 'ad') this.renderAd(sel.id, force);
    else if (sel.kind === 'site') this.renderSite(sel.id, force);
    else if (sel.kind === 'vehicle') this.renderVehicle(sel.id, force);
    else this.renderCity(sel.id, force);
  }

  /** Drugi krok zakładania firmy: lista miast z miejscami na centralę. */
  private renderChoice(force: boolean): void {
    const { sim } = this;
    this.panel.set(`choice|${sim.map.seed}`, () => `<div class="body"><h2>Gdzie stanie centrala?</h2><p>Wybierz miasto, a potem biuro z ceną. Na początek kupujesz małe biuro. Później je rozbudujesz albo przeniesiesz firmę na większy teren. Miasto z centralą rośnie szybciej, a Twoje punkty w nim kosztują mniej.</p>
      <ul class="list cities">${sim.map.cities.map((c) => {
        const homes = sim.state.companies.filter((q) => q.home === c.id);
        const from = Math.min(...sim.map.places.filter((p) => p.type === 'hq' && p.city === c.id && sim.site(p.id).owner < 0).map((p) => sim.hqPrice(p.id)));
        return `<li><button data-do="city" data-a="${c.id}"><span><b>${c.name}</b><small>${cap(sizeName(sim.state.cities[c.id]!.population))}, ${int(sim.state.cities[c.id]!.population)} mieszkańców</small><small>${CITY_ROLE[c.kind].text}</small></span><span class="end">${homes.map((q) => badge(q)).join('')}<small>biuro od ${zl(from)}</small></span></button></li>`;
      }).join('')}</ul></div>`, force);
  }

  /** Działki na centralę w mieście, od najtańszej. */
  private offices(city: number): string {
    const { sim } = this;
    const list = sim.map.places.filter((p) => isHq(p.type) && p.city === city && sim.site(p.id).owner < 0).sort((a, b) => sim.hqPrice(a.id) - sim.hqPrice(b.id));
    return `<h3>Miejsca na centralę</h3>${list.length ? `<ul class="list places">${list.map((p) => {
      const c = sim.map.cities[city]!;
      const far = Math.hypot(p.x + p.w / 2 - c.x, p.y + p.d / 2 - c.y) / (c.radius * sim.spread(city));
      return `<li><button data-do="site" data-a="${p.id}"><img src="${this.thumbs.get(p.type === 'hq' ? 'hq1' : 'hq4', sim.me.color)}" alt="" width="480" height="240"><span><b>${sim.def(p.id).name}</b><small>${far < 0.35 ? 'przy rynku' : far < 0.7 ? 'w śródmieściu' : 'na obrzeżach'}, ${zl(sim.hqPrice(p.id))}</small></span></button></li>`;
    }).join('')}</ul>` : '<p class="hint">Wszystkie są zajęte.</p>'}`;
  }

  private renderHq(id: string, force: boolean): void {
    const { sim } = this;
    const st = sim.site(id);
    const city = sim.city(id);
    const big = sim.type(id) === 'hqbig';
    const { me } = sim;
    const price = st.owner < 0 ? sim.hqPrice(id) : sim.hqUpgradePrice(st.owner);
    const ok = price !== null && me.money >= price;
    this.setPanel(['hq', id, sim.changes, ok, !!st.build].join('|'), () => {
      const facts = (l: number) => `<dl><dt>Punkty, które obsłuży</dt><dd>${HQ[l - 1]!.sites > 900 ? 'bez limitu' : `do ${HQ[l - 1]!.sites}`}</dd><dt>Niższe koszty w tym mieście</dt><dd>${pct(HQ[l - 1]!.saving)}</dd><dt>Utrzymanie</dt><dd>${zl(HQ[l - 1]!.upkeep * DAYS_PER_MONTH)} miesięcznie</dd></dl>`;
      const link = `<button class="link" data-do="city" data-a="${city.id}">${city.name}, ${sizeName(sim.state.cities[city.id]!.population)}</button>`;
      if (st.owner < 0) {
        const l = big ? 4 : 1;
        const move = me.hq ? `<p class="hint">Firma może mieć jedną centralę. Obecna zostanie sprzedana, bank zwróci ${pct(SELL_BACK)} jej wartości.</p>` : '';
        return `${this.head(HQ[l - 1]!.sprite, sim.def(id).name, sim.def(id).text, me.color)}${link}${facts(l)}
          ${big ? `<p class="hint">Budowa potrwa ${HQ[3]!.days} dni. Do tego czasu firma ma limit ${HQ[2]!.sites} punktów. Potem można dobudować wieżowiec.</p>` : ''}${move}
          <button class="go" data-do="buyHq" data-a="${id}" ${ok ? '' : 'disabled'}>${ok ? `${me.hq ? 'Przenieś centralę' : 'Kup centralę'} za ${zl(price!)}` : `Brakuje ${zl(price! - me.money)}`}</button>
          ${me.hq ? '' : '<button class="second" data-do="cities">Wróć do listy miast</button>'}</div>`;
      }
      const c = sim.company(st.owner);
      const def = HQ[st.level - 1]!;
      let h = `${this.head(st.build ? (big ? 'rise33' : 'rise22') : def.sprite, st.build && big && st.level === 3 ? 'Centrum firmy w budowie' : def.name, `Centrala firmy ${esc(c.name)}.`, c.color)}<button class="owner" data-do="company" data-a="${c.id}">${firm(c)}</button>${link}${facts(st.level)}`;
      if (st.build) {
        const { from, until } = st.build;
        h += `<h3>Budowa ${live(() => pct(Math.min(1, (sim.state.day - from) / (until - from))), 'num')}</h3>${bar(() => (sim.state.day - from) / (until - from), 'work')}<p class="hint">${live(() => cap(left(until - sim.state.day)))} do otwarcia: ${HQ[st.level]!.name.toLowerCase()}.</p>`;
      }
      if (c.id !== ME) return `${h}</div>`;
      h += `<h3>Punkty firmy</h3><p>${sim.sitesOf(ME).length} z ${def.sites > 900 ? 'dowolnej liczby' : def.sites}</p>`;
      if (!st.build && price !== null) {
        const next = HQ[st.level]!;
        h += `<h3>Rozbudowa: ${next.name.toLowerCase()}</h3>${facts(st.level + 1)}<p class="hint">Budowa potrwa ${next.days} dni. Potem do miasta wprowadzi się ${int(next.people)} osób.</p>
          <button class="go" data-do="upHq" ${ok ? '' : 'disabled'}>${ok ? `Rozbuduj za ${zl(price)}` : `Brakuje ${zl(price - me.money)}`}</button>`;
      }
      if (st.level >= HQ_TOP.hq && !big) h += '<p class="hint">Na tej działce wyżej się nie da. Na większy teren trafi centrum firmy.</p>';
      if (!big) {
        const more = sim.map.places.filter((p) => p.type === 'hqbig' && sim.site(p.id).owner < 0).sort((a, b) => sim.far(id, a.id) - sim.far(id, b.id)).slice(0, 3);
        if (more.length) h += `<h3>Większy teren</h3>${more.map((p) => `<button class="link" data-do="site" data-a="${p.id}">${sim.city(p.id).name}, ${zl(sim.hqPrice(p.id))}</button>`).join('')}`;
      }
      return `${h}</div>`;
    }, force);
  }

  private renderAd(id: string, force: boolean): void {
    const { sim } = this;
    const q = sim.spot(id);
    const c = sim.map.cities[q.city]!;
    const a = sim.ad(id);
    const own = a?.owner === ME;
    const price = sim.adPrice(id);
    const ok = sim.me.money >= price;
    const full = !!a && a.until - sim.state.day > AD_DAYS;
    this.setPanel(['ad', id, sim.changes, ok, full, Math.round(price / 500)].join('|'), () => `${this.head(q.kind === 'way' ? 'billboard' : q.kind, this.spotName(id), ADS[q.kind].text, a ? sim.company(a.owner).color : undefined)}
      ${a ? `<button class="owner" data-do="company" data-a="${a.owner}">${firm(sim.company(a.owner))}</button>` : ''}
      <button class="link" data-do="city" data-a="${c.id}">${c.name}, ${sizeName(sim.state.cities[c.id]!.population)}</button>
      <dl><dt>Przychód Twoich sklepów w mieście</dt><dd>+${pct1(sim.adPower(id))}</dd><dt>Razem z reklam masz tu</dt><dd>+${pct1(sim.adBoost(c.id, ME))}</dd>${a ? `<dt>Umowa</dt><dd>${live(() => left(a.until - sim.state.day))}</dd>` : ''}</dl>
      ${sim.retailIn(c.id).some((s) => sim.site(s).owner === ME) ? '' : '<p class="hint">Nie masz tu jeszcze sklepu, więc reklama na razie nic nie da.</p>'}
      ${a && !own ? '<p class="hint">Miejsce zwolni się, gdy umowa wygaśnie.</p>' : `<button class="go" data-do="buyAd" data-a="${id}" ${ok && !full ? '' : 'disabled'}>${full ? 'Przedłużona na kolejne pół roku' : ok ? `${own ? 'Przedłuż' : 'Wykup'} na 6 miesięcy za ${zl(price)}` : `Brakuje ${zl(price - sim.me.money)}`}</button>`}
      <button class="second" data-do="adsOf" data-a="${c.id}">Wszystkie reklamy w mieście</button></div>`, force);
  }

  private setPanel(key: string, html: () => string, force: boolean): void {
    this.panel.set(key, () => `<button class="close" data-do="close" aria-label="Zamknij">${ICONS.close}</button>${html()}`, force);
  }

  private head(img: string, title: string, sub: string, color?: string): string {
    const src = this.thumbs.get(img, color);
    return `${src ? `<img class="${/^(truck|semi|auto|own)/.test(img) ? 'car' : ''}" src="${src}" alt="" width="480" height="240">` : ''}<div class="body"><h2>${title}</h2><p>${sub}</p>`;
  }

  private renderSite(id: string, force: boolean): void {
    const { sim } = this;
    const { me } = sim;
    const st = sim.site(id);
    const def = sim.def(id);
    const type = sim.type(id);
    if (isHq(type)) return this.renderHq(id, force);
    if (type === 'mall') return this.renderMall(id, force);
    const city = sim.city(id);
    const mine = st.owner === ME;
    const here = sim.state.vehicles.filter((v) => v.owner === ME && (v.from === id || v.to === id));
    const afford = (n: number) => me.money >= n;
    const up = sim.upgradePrice(id);
    const ask = st.owner > 0 ? asking(sim, id) : 0;
    const lot = auctionOf(sim, id);
    const bad = mine ? troubles(sim, id) : [];
    const { host } = sim.place(id);
    const key = ['site', id, lot ? `${lot.bid}/${Math.floor(me.money / 5000)}` : '', talkOf(sim, id)?.tries, st.trade, bad.join(), mine ? this.held(id).join() + sim.leftovers(id).join() : '', sim.changes, st.level, !!st.build, sim.isOpen(id), sim.hasRoom(ME), here.map((v) => v.id).join(), afford(def.price), afford(ask), Math.round(ask / 5000), up !== null && afford(up), isHub(type) && sim.hubGoods(type).join(), ...[0, 1, 2].map((k) => sim.linePrice(id, k)), hasRoom(type) ? sim.stats(id).lines.join() : 0, me.money >= (LINES[type as Works]?.price ?? 0), this.quit, VEHICLE_KINDS.map((k) => afford(VEHICLES[k].price)).join(), this.selling].join('|');
    this.setPanel(key, () => {
      const owner = st.owner < 0 ? null : sim.company(st.owner);
      let h = this.head(sim.place(id).sprite, def.name, def.text, owner?.color);
      if (host) h += `<button class="link" data-do="site" data-a="${host}">Lokal ${id.split('.')[1]}, ${SITES.mall.name.toLowerCase()}</button>`;
      if (owner) h += `<button class="owner" data-do="company" data-a="${owner.id}">${firm(owner)}</button>`;
      const bonus = sim.bonus(id);
      h += `<button class="link" data-do="city" data-a="${city.id}">${city.name}, ${sizeName(sim.state.cities[city.id]!.population)}${bonus > 1 ? `: wydajność +${Math.round((bonus - 1) * 100)}%` : ''}</button>`;
      if (isHub(type)) {
        h += hubBox(sim, wayOf(type), this.quit);
        h += `<h3>Od ręki, za tonę</h3><table><tr><th></th><th>Skup</th>${type === 'port' ? '<th>Sprzedaż</th>' : ''}</tr>${def.accepts.map((p) => `<tr><td>${swatch(p)}${PRODUCTS[p].name}</td><td>${live(() => zl(sim.exportPrice(p)))}</td>${type === 'port' ? `<td>${IMPORTS.includes(p) ? live(() => zl(sim.importPrice(p))) : ''}</td>` : ''}</tr>`).join('')}</table>`;
        h += this.dispatch(id);
        if (here.length) h += `<h3>Twoje pojazdy na trasach</h3>${this.vehicleList(here)}`;
        return `${h}</div>`;
      }
      if (def.recipe) {
        const inputs = type === 'packer' ? [] : def.accepts;
        if (type === 'packer') h += `<div class="flow">${def.recipes!.map((q) => `${swatch(q.out)}${PRODUCTS[q.out].name}`).join(' ')}<b>pakuje ${live(() => `${sim.rate(id).toFixed(1).replace('.', ',')} t dziennie`)}</b></div>`;
        else h += `<div class="flow">${inputs.map((p) => `${swatch(p)}${PRODUCTS[p].name}`).join(' + ')}${inputs.length ? '<span>daje</span>' : ''}${def.makes!.map((p) => `${swatch(p)}${PRODUCTS[p].name}`).join(' i ')}<b>${live(() => `${sim.rate(id).toFixed(1).replace('.', ',')} t dziennie`)}</b></div>`;
      } else h += `<div class="flow">Sprzedaje: ${def.accepts.map((p) => `${swatch(p)}${PRODUCTS[p].name.toLowerCase()}`).join(' ')}</div>`;
      if (!sim.isOpen(id)) return `${h}<p class="hint">Miasto dopiero to buduje. ${live(() => cap(left(st.open - sim.state.day)))}, potem będzie można kupić.</p></div>`;
      if (!mine) {
        const price = owner ? ask : def.price;
        if (st.trade && !owner) h += `<h3>Co tu sprzedawać?</h3>${this.trades(id)}`;
        h += `<dl>${owner ? `<dt>Wartość punktu</dt><dd>${zl(sim.value(id))}</dd>` : ''}${lot ? '' : `<dt>${owner ? 'Właściciel odda za' : 'Cena zakupu'}</dt><dd>${zl(price)}</dd>`}<dt>Utrzymanie</dt><dd>${zl(def.upkeep * DAYS_PER_MONTH)} miesięcznie</dd><dt>Pensje załogi (${sim.crew(id)})</dt><dd>${zl(sim.crew(id) * WAGE)} miesięcznie</dd></dl>
          ${sim.hasRoom(ME) ? '' : `<p class="hint">Twoja centrala obsługuje najwyżej ${sim.siteLimit(ME)} punktów.</p><button class="second" data-do="site" data-a="${me.hq}">Rozbuduj centralę</button>`}
          ${lot ? auctionBox(sim, id) : `<button class="go" data-do="${owner ? 'offer' : 'buy'}" data-a="${id}" ${afford(price) && sim.hasRoom(ME) ? '' : 'disabled'}>${afford(price) ? `${owner ? 'Odkup' : 'Kup'} za ${zl(price)}` : `Brakuje ${zl(price - me.money)}`}</button>${owner ? talkBox(sim, id) : ''}`}`;
        if (owner && def.pull) h += `<h3>Ceny w tym sklepie</h3><dl>${def.sells!.map((p) => `<dt>${PRODUCTS[p].name}</dt><dd>${live(() => ((st.stock[p] ?? 0) > 0.1 ? zl(sim.priceOf(id, p)) : 'brak towaru'))}</dd>`).join('')}</dl>`;
        else if (def.pull) h += this.marketTable(city.id, def.sells);
        return `${h}</div>`;
      }
      h += auctionBox(sim, id);
      if (bad.length) h += `<ul class="warn">${bad.map((t) => `<li>${t}</li>`).join('')}</ul>`;
      if (hasRoom(type)) h += `<button class="go" data-do="inside" data-a="${id}">${type === 'farm' ? 'Podwórze i pole' : isYard(type) ? 'Obora i pastwiska' : 'Wejdź do środka'}</button>`;
      h += `<dl><dt>Wynik w tym miesiącu</dt><dd>${live(() => signed(st.month))}</dd><dt>W poprzednim</dt><dd>${live(() => signed(st.last))}</dd></dl>`;
      if (def.recipe) h += this.lines(id);
      h += this.wares(id);
      h += this.takeover(id);
      if (here.length) h += `<h3>Pojazdy na trasach</h3>${this.vehicleList(here)}`;
      h += `<h3>Poziom ${st.level} z ${topLevel(type)}</h3><p class="hint">Utrzymanie ${zl(sim.upkeep(id) * DAYS_PER_MONTH)}, pensje ${zl(sim.wages(id) * DAYS_PER_MONTH)} miesięcznie.</p>`;
      if (st.build) h += `<h3>Rozbudowa ${live(() => pct(1 - (st.build ? st.build.until - sim.state.day : 0) / UPGRADE_DAYS), 'num')}</h3>${bar(() => 1 - (st.build ? st.build.until - sim.state.day : 0) / UPGRADE_DAYS, 'work')}`;
      else if (up !== null) h += `<button class="second" data-do="upgrade" data-a="${id}" ${afford(up) ? '' : 'disabled'}>${def.recipe ? `Rozbuduj: ${sim.rate(id, st.level + 1).toFixed(1).replace('.', ',')} t dziennie ${type === 'farm' ? `, ${st.level === 1 ? 'drugie' : 'trzecie'} pole` : type === 'packer' ? '' : `, ${NTH[st.level]} linia`}${isService(type) || !REACH[st.level] ? '' : ` i dostawy do ${km(REACH[st.level]!)}`}` : 'Powiększ sklep, przyjdzie więcej klientów,'} za ${zl(up)}</button>`;
      if (st.trade) h += `<h3>Zmiana branży</h3>${this.trades(id)}<p class="hint">W cenie jest nowe wyposażenie. Stary towar pójdzie na tani skup.</p>`;
      if (!lot) h += putUpBox(sim, id);
      const back = zl(sim.value(id) * SELL_BACK);
      h += `<button class="plainer" data-do="sellSite" data-a="${id}">${this.selling === id ? `Na pewno sprzedać za ${back}? Kliknij jeszcze raz` : `Sprzedaj punkt za ${back}`}</button>`;
      return `${h}</div>`;
    }, force);
  }

  private units(mall: string): Place[] {
    return this.sim.map.places.filter((p) => p.host === mall);
  }

  /** Branże do wyboru: w wolnym lokalu to tylko plan, we własnym od razu przebudowa. */
  private trades(id: string): string {
    const { sim } = this;
    const { trade, owner } = sim.site(id);
    const type = sim.type(id);
    return `<div class="picks trades">${tradesOf(type).map((t) => {
      const d = tradeDef(type, t);
      const poor = owner === ME && t !== trade && sim.me.money < sim.tradePrice(id, t);
      // we własnym punkcie cena przebudowy, w wolnym supermarkecie cena zakupu
      const cost = owner === ME ? (t === trade ? '' : zl(sim.tradePrice(id, t))) : type === 'supermarket' ? zl(defOf(type, 0, t).price) : '';
      return `<button data-do="trade" data-a="${id}>${t}" aria-pressed="${t === trade}" title="${d.text}" ${poor ? 'disabled' : ''}><b>${t === 'mixed' ? 'Wszystko po trochu' : d.name.replace(/^(Superm|M)arket /, '').replace(/^./, (c) => c.toUpperCase())}</b><span>${d.accepts.length > 6 ? `${d.accepts.length} towarów` : d.accepts.map((p) => swatch(p)).join('')}</span>${cost ? `<small>${cost}</small>` : ''}</button>`;
    }).join('')}</div>`;
  }

  /** Centrum handlowe: lista lokali z ceną albo firmą, która już tam sprzedaje. */
  private renderMall(id: string, force: boolean): void {
    const { sim } = this;
    const city = sim.city(id);
    this.setPanel(['mall', id, sim.changes, sim.isOpen(id)].join('|'), () => {
      const def = sim.def(id);
      let h = `${this.head(sim.place(id).sprite, def.name, def.text)}<button class="link" data-do="city" data-a="${city.id}">${city.name}, ${sizeName(sim.state.cities[city.id]!.population)}</button>`;
      if (!sim.isOpen(id)) return `${h}<p class="hint">Miasto dopiero to buduje. ${live(() => cap(left(sim.site(id).open - sim.state.day)))}, potem będzie można kupić lokale.</p></div>`;
      return `${h}<button class="go" data-do="mall" data-a="${id}">Wejdź do środka</button><h3>Lokale</h3><ul class="list places">${this.units(id).map((p, k) => {
        const st = sim.site(p.id);
        const d = sim.def(p.id);
        const c = st.owner >= 0 ? sim.company(st.owner) : null;
        return `<li><button data-do="site" data-a="${p.id}"><span class="slot" style="${c ? `background:${c.color};color:#fff` : ''}">${k + 1}</span><span><b>${c ? d.name : p.type === 'anchor' ? 'Duży wolny lokal' : 'Wolny lokal'}</b><small>${c ? firm(c) : `do kupienia za ${zl(d.price)}`}</small></span></button></li>`;
      }).join('')}</ul></div>`;
    }, force);
  }

  /** Linie zakładu albo pola farmy: co robi każda z nich, w jakim tempie i na ilu maszynach. */
  private lines(id: string): string {
    const { sim } = this;
    if (sim.type(id) === 'packer') {
      const { machines } = sim.stats(id);
      return `<h3>Pakowanie</h3><div class="units"><div class="unit"><div class="top"><b>Mleko, ziemniaki i warzywa</b>${live(() => `${sim.rate(id).toFixed(1).replace('.', ',')} t dziennie`, 'num')}</div>${bar(() => sim.site(id).running, 'work')}<small>Pakuje to, co przywiozą, bez przestawiania. ${cap(many(machines, 'maszyna', 'maszyny', 'maszyn'))}, dokupienie następnej przyspieszy pracę.</small></div></div>`;
    }
    const st = sim.site(id);
    const type = sim.type(id) as Works;
    const set = LINES[type];
    const farm = type === 'farm';
    const herd = type === 'ranch';
    const barn = type === 'dairy' || herd;
    const [unit, next] = barn ? ['Stado', ['', 'drugie', 'trzecie']] : farm ? ['Pole', ['', 'drugie', 'trzecie']] : ['Linia', NTH.map((q) => q.replace(/a$/, 'ą'))];
    const cards = st.lines.map((line, k) => {
      if (k >= st.level) return k === st.level && k < topLevel(type) ? `<p class="unit locked"><b>${unit} ${k + 1}</b><small>${st.build ? 'W budowie' : `Poziom ${k + 1} daje ${next[k]} ${barn ? 'pastwisko, stado i miejsce w oborze' : farm ? 'pole i własną uprawę na nim' : 'linię i miejsce na jej maszyny'}`}</small></p>` : '';
      const { recipe } = defOf(type, line);
      const cost = sim.linePrice(id, k);
      const { machines, lines } = sim.stats(id);
      const n = isYard(type) ? machines : lines[k]!;
      const gear = sim.gear(id, k);
      const pick = set ? `<div class="picks">${set.list.map((l, q) => `<button data-do="line" data-a="${id}>${k}>${q}" aria-pressed="${q === line}" title="${l.text}" ${q !== line && sim.me.money < cost ? 'disabled' : ''}>${swatch(l.recipe.out === 'bread' ? (Object.keys(l.recipe.in)[0] as Product) : l.recipe.out)}<span>${l.name}</span></button>`).join('')}</div>`
        : '';
      const { out } = recipe!;
      const now = sim.lineDesign(id, k);
      const ready = isDesigned(out) ? sim.designsOf(out).filter((d) => sim.ready(d)) : [];
      const plain = baseOf(out) ? '' : `<button data-do="model" data-a="${id}>${k}>" aria-pressed="${!now}">${swatch(out)}<span>Zwykłe</span></button>`;
      const models = !isDesigned(out) ? '' : `<p class="models">Model <button class="link" data-do="projects" data-a="${out}">Zaprojektuj własny</button></p>${ready.length ? `<div class="picks">${plain}${ready.map((d) => `<button data-do="model" data-a="${id}>${k}>${d.id}" aria-pressed="${now === d.id}"><img src="${this.thumbs.get(formIcon(out, d.form), d.color || sim.me.color)}" alt="" width="180" height="90"><span>${esc(d.name)}</span></button>`).join('')}</div>` : ''}`;
      const busy = () => (st.sown[k]! > sim.state.day ? herd ? `Nowe stado dorasta, jeszcze ${left(st.sown[k]! - sim.state.day)}` : `Nowy zasiew rośnie, ${left(st.sown[k]! - sim.state.day)} do zbiorów` : st.runs[k]! < 0.9 ? cap(this.why(id, k)) : 'Pełna moc');
      return `<div class="unit"><div class="top"><b>${unit} ${k + 1}: ${(set?.list[line]?.name ?? PRODUCTS[out].name).toLowerCase()}${now ? `, ${esc(sim.design(ME, now)!.name)}` : ''}</b>${live(() => `${sim.unitRate(id, k).toFixed(1).replace('.', ',')} t dziennie`, 'num')}</div>
        ${bar(() => st.runs[k]!, 'work')}<small>${live(busy)}. ${farm ? 'Pole ma swój ciągnik.' : barn && k ? '' : n ? `${cap(herd ? many(n, 'kojec', 'kojce', 'kojców') : barn ? many(n, 'stanowisko udojowe', 'stanowiska udojowe', 'stanowisk udojowych') : many(n, 'maszyna', 'maszyny', 'maszyn'))}${gear < 1.79 ? ', dokupienie następnej przyspieszy pracę' : ', więcej już nie przyspieszy'}.` : 'Nie ma tu maszyny, więc linia stoi. Dokup ją w środku.'}</small>
        ${pick}${cost && set ? `<small>Zmiana kosztuje ${zl(cost)}${farm ? ` i ${SOW_DAYS} dni czekania na plony` : herd ? ` i ${SOW_DAYS} dni, zanim stado podrośnie` : ''}.</small>` : ''}${models}</div>`;
    }).join('');
    return `<h3>${herd ? 'Stada i pastwiska' : barn ? 'Stada krów' : farm ? 'Pola i uprawy' : 'Linie produkcyjne'}</h3><div class="units">${cards}</div>`;
  }

  /** Jakie modele leżą w zakładzie albo w sklepie. */
  private mix(id: string, p: Product): string {
    if (!isDesigned(p) || (p !== 'car' && this.sim.designsOf(p, this.sim.site(id).owner).length === 0)) return '';
    return `<p class="hint">${live(() => this.sim.kindsAt(id, p).filter(([, q]) => q >= 0.05).map(([m, q]) => `${esc(this.sim.design(this.sim.site(id).owner, m)?.name ?? 'zwykłe')} ${tons(q)}`).join(', ') || 'Nie ma tu teraz żadnego modelu.')}</p>`;
  }

  /** Towar i transport punktu, pokazywane także w jego wnętrzu. */
  /** Towary, które magazyn pokazuje: w centrum logistycznym tylko te, które przez nie przechodzą. */
  private held(id: string): Product[] {
    const { sim } = this;
    const { accepts, makes, recipes } = sim.def(id);
    const all = [...new Set([...accepts, ...(makes ?? [])])];
    if (sim.type(id) !== 'packer') return all;
    const fleet = sim.state.vehicles.filter((v) => v.to === id);
    const own = new Set(recipes!.flatMap((r) => [...(Object.keys(r.in) as Product[]), r.out]));
    return all.filter((p) => own.has(p) || (sim.site(id).stock[p] ?? 0) > 0.05 || fleet.some((v) => v.product === p));
  }

  private depot(id: string): string {
    const { sim } = this;
    const rest = sim.leftovers(id).map((p) => `${this.stock(id, p)}<button class="link" data-do="clear" data-a="${id}>${p}">Tego już tu nie robisz. Wyprzedaj resztę za ${live(() => zl((sim.site(id).stock[p] ?? 0) * sim.exportPrice(p) * 0.6))}</button>`);
    return `<h3>Magazyn</h3>${sim.type(id) === 'packer' ? '<p class="hint">Każdy towar ma osobne miejsce. Oprócz mleka, ziemniaków i warzyw przyjmie też każdy gotowy towar sklepowy, na przykład pieczywo albo meble.</p>' : ''}${this.held(id).map((p) => this.stock(id, p)).join('')}${rest.join('')}`;
  }

  /** Przejęcie dostawców innego własnego punktu, bez ustawiania tras od nowa. */
  private takeover(id: string): string {
    const { sim } = this;
    const { accepts } = sim.def(id);
    const from = new Map<string, number>();
    for (const v of sim.state.vehicles) if (v.owner === ME && v.to !== id && !isHub(sim.type(v.to)) && v.from !== id && sim.inReach(v.from, id) && (v.want ? accepts.includes(v.want) : sim.goodsOf(v.from).some((p) => accepts.includes(p)))) from.set(v.to, (from.get(v.to) ?? 0) + 1);
    if (!from.size) return '';
    return `<h3>Przekieruj dostawców tutaj</h3><p class="hint">Auta, które wożą towar do wybranego punktu, zaczną jeździć do tego.</p>${[...from].map(([old, n]) => `<button class="link" data-do="take" data-a="${old}>${id}">${this.name(old)}: ${many(n, 'pojazd', 'pojazdy', 'pojazdów')}</button>`).join('')}`;
  }

  private goods(id: string): string {
    const { sim } = this;
    const def = sim.def(id);
    const here = sim.state.vehicles.filter((v) => v.owner === ME && (v.from === id || v.to === id));
    const trips = here.length ? `<h3>Pojazdy na trasach</h3>${this.vehicleList(here)}` : '';
    return `${def.recipe ? this.lines(id) : ''}${this.wares(id)}${this.takeover(id)}${trips}`;
  }

  /** Zapasy, ceny i transport: sklep sprzedaje, zakład wysyła, hala budowlana robi jedno i drugie, a restauracja i hotel zużywają dostawy i sprzedają na miejscu. */
  private wares(id: string): string {
    const def = this.sim.def(id);
    const prices = (def.sells ?? []).filter((p) => !def.makes || def.makes.includes(p) || (this.sim.site(id).stock[p] ?? 0) > 0.05).map((p) => this.priceBox(id, p)).join('');
    if (!def.recipe) return `${prices}${this.suppliers(id)}`;
    if (def.pull && !isService(this.sim.type(id))) return `<h3>Sprzedaż na miejscu</h3>${prices}${this.depot(id)}${this.dispatch(id)}`;
    if (def.pull) return `<h3>Dla gości</h3>${prices}<h3>Spiżarnia</h3>${def.accepts.map((p) => this.stock(id, p)).join('')}${this.suppliers(id)}`;
    return `${this.depot(id)}${this.dispatch(id)}`;
  }

  private stock(id: string, p: Product): string {
    const { sim } = this;
    const { stock } = sim.site(id);
    return `<div class="stock"><span>${swatch(p)}${PRODUCTS[p].name}</span>${live(() => `${tons(stock[p] ?? 0)} z ${sim.capacity(id, p)}`, 'num')}${bar(() => (stock[p] ?? 0) / sim.capacity(id, p))}</div>${this.mix(id, p)}`;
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
    const lacking = sim.def(id).accepts.filter((p) => !sim.state.vehicles.some((v) => v.to === id && (v.want ? v.want === p : sim.goodsOf(v.from, v.owner).includes(p))));
    if (!lacking.length) return '';
    return `<h3>Tego nikt tu nie wozi</h3>${lacking.map((p) => {
      const from = sim.sitesOf(ME).find((q) => sim.goodsOf(q.id).includes(p));
      const { type } = MAKERS[p];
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
    this.setPanel(`city|${id}|${sim.changes}`, () => `<div class="body"><h2>${c.name}</h2><p>${cap(sizeName(sim.state.cities[c.id]!.population))}, ${live(() => int(sim.state.cities[id]!.population))} mieszkańców</p>
      <p>${CITY_ROLE[c.kind].text}</p>
      ${homes.length ? `<p class="homes">Centrale: ${homes.map(firm).join(' ')}</p>` : ''}
      ${sim.me.hq ? '' : `${this.offices(id)}<button class="second" data-do="cities">Wróć do listy miast</button>`}
      <div class="stock"><span>Zabudowa miasta</span>${live(() => pct(this.size(id)), 'num')}${bar(() => this.size(id))}</div><p class="hint">Największe może mieć ${int(CITIES[c.kind].full)} mieszkańców.</p>
      <button class="link" data-do="adsOf" data-a="${id}">Reklama w mieście: ${sim.spotsIn(id).filter((q) => !sim.ad(q.id)).length} wolnych miejsc${sim.adBoost(id, ME) ? `, Twoja premia +${pct1(sim.adBoost(id, ME))}` : ''}</button>
      ${this.marketTable(id)}
      <h3>Punkty</h3><ul class="list places">${sim.map.places.filter((p) => p.city === id && !p.host && !isHq(p.type) && sim.stage(p.id) > 0).sort((a, b) => SITES[b.type as SiteType].price - SITES[a.type as SiteType].price).map((p) => {
        const { owner } = sim.site(p.id);
        const def = sim.def(p.id);
        return `<li><button data-do="site" data-a="${p.id}"><img src="${this.thumbs.get(p.sprite, owner < 0 ? undefined : sim.company(owner).color)}" alt="" width="480" height="240"><span><b>${def.name}</b><small>${owner >= 0 ? firm(sim.company(owner)) : !sim.isOpen(p.id) ? 'w budowie' : def.price ? `do kupienia za ${zl(def.price)}` : p.type === 'mall' ? many(this.units(p.id).filter((q) => sim.site(q.id).owner < 0).length, 'wolny lokal', 'wolne lokale', 'wolnych lokali') : 'otwarty dla każdego'}</small></span></button></li>`;
      }).join('')}</ul></div>`, force);
  }

  /** Jaką część największego obszaru zajmuje miasto. */
  private size(id: number): number {
    const c = this.sim.map.cities[id]!;
    return Math.min(1, this.sim.state.cities[id]!.population / CITIES[c.kind].full);
  }

  /** Kupno pojazdu od razu z trasą. */
  private dispatch(from: string): string {
    const { sim } = this;
    const port = isHub(sim.type(from));
    const def = VEHICLES[this.kind];
    const price = def.price * (def.rail ? this.wagons : 1);
    const routes = sim.routes(this.kind, from);
    const goal = (id: string) => (isHub(sim.type(id)) ? 1 : 0);
    const ends = [...new Set(routes.map((r) => r.to))].sort((a, b) => goal(a) - goal(b) || sim.far(from, a) - sim.far(from, b));
    const to = ends.includes(this.target) ? this.target : ends[0];
    const goods = routes.filter((r) => r.to === to).map((r) => r.product);
    // import trzeba nazwać, a z własnego punktu auto może wozić to, czego akurat brakuje
    const load = goods.includes(this.cargo as Product) ? this.cargo : port || goods.length === 1 ? (goods[0] ?? '') : '';
    const ok = sim.me.money >= price;
    const made = sim.def(from).makes ?? [];
    const out = load || goods[0] || made[0];
    const fits = (p: Place) => made.some((q) => sim.def(p.id).accepts.includes(q)) && !(sim.type(from) === 'packer' && p.type === 'packer');
    const missing = sim.receivers(from).filter((p) => sim.site(p).owner < 0).map((p) => sim.place(p)).sort((a, b) => sim.far(from, a.id) - sim.far(from, b.id)).slice(0, 3);
    const away = made.length && !def.rail ? sim.sitesOf(ME).filter((p) => p.id !== from && fits(p) && !sim.inReach(from, p.id)) : [];
    if (port && !sim.routes('truck_small', from).length) return `<p class="hint">${sim.type(from) === 'port' ? 'Surowce sprowadzisz stąd do własnego zakładu. Na razie nie masz żadnego, który je przyjmuje.' : 'Gdy zamówisz import samolotem, stąd odbierzesz towar własnymi pojazdami.'}</p>`;
    const limit = port ? '' : `<p class="hint">Samochody dojadą stąd do ${km(sim.reach(from))}, na wyższym poziomie dalej. Odbiorcy w zasięgu mają na mapie kolor Twojej firmy: mocniejszy Twoi, słabszy ci do kupienia. Możesz wysyłać do ilu chcesz, każde auto ma swojego odbiorcę.</p>`;
    const deal = (id: string) => sim.state.orders.some((o) => o.owner === ME && o.phase === 'open' && goods.includes(o.product) && hubOf(o.way) === id);
    return `<h3>${port ? 'Odbierz towar' : 'Wyślij towar'}</h3>${limit}
      <div class="kinds">${VEHICLE_KINDS.map((k) => `<button data-do="kind" data-a="${k}" aria-pressed="${k === this.kind}"><img src="${this.vehicleImg(k, sim.me.color, out)}" alt="" width="180" height="90"><b>${VEHICLES[k].name}</b><small>${VEHICLES[k].capacity} t, ${zl(VEHICLES[k].price)}</small></button>`).join('')}</div>
      ${def.rail ? `<div class="step"><span>Liczba wagonów</span><button data-do="wagons" data-a="-1" aria-label="Mniej" ${this.wagons > 1 ? '' : 'disabled'}>${ICONS.minus}</button><b>${this.wagons}</b><button data-do="wagons" data-a="1" aria-label="Więcej" ${this.wagons < WAGONS_MAX ? '' : 'disabled'}>${ICONS.plus}</button></div>
      <p class="hint">Ogólny pociąg zabierze je na stacji w mieście ${sim.city(from).name}. Kolej bierze ${zl(TRAIN.fee)} za tonę i kilometr.</p>` : ''}
      ${to ? `<label class="row">Dokąd <select data-target>${ends.map((q) => `<option value="${q}" ${q === to ? 'selected' : ''}>${this.name(q)}${deal(q) ? ', masz umowę' : ''}, ok. ${km(sim.far(from, q))}</option>`).join('')}</select></label>
      <label class="row">Co wozi <select data-load>${this.loads(goods, load, port, isHub(sim.type(to)))}</select></label>
      <button class="go" data-do="send" data-a="${from}>${to}>${load}" ${ok ? '' : 'disabled'}>${ok ? `Kup i wyślij za ${zl(price)}` : `Brakuje ${zl(price - sim.me.money)}`}</button>` : `<p class="hint">${def.rail ? 'Wagony jeżdżą między stacjami różnych miast. W innym mieście nie masz jeszcze punktu, który przyjmie ten towar.' : 'Nie masz jeszcze w zasięgu punktu, który przyjmie ten towar.'}</p>`}
      ${away.length ? `<p class="hint">Za daleko dla samochodów: ${away.map((p) => `${this.name(p.id)} (${km(sim.far(from, p.id))})`).join('; ')}. Rozbuduj ten punkt albo wyślij towar wagonem.</p>` : ''}
      ${missing.length ? `<p class="hint">Ten towar przyjmą też, gdy je kupisz:</p>${missing.map((p) => `<button class="link" data-do="site" data-a="${p.id}">${this.name(p.id)}, ok. ${km(sim.far(from, p.id))}, ${short(sim.def(p.id).price)}</button>`).join('')}` : ''}`;
  }

  /** Wybór towaru dla pojazdu; pusta wartość = wszystko, czego brakuje. */
  private loads(goods: Product[], now: Product | '', named: boolean, hub: boolean): string {
    const any = goods.length > 1 && !named ? `<option value="" ${now ? '' : 'selected'}>${hub ? 'Wszystko, co zostaje' : 'Wszystko, czego tam brakuje'}</option>` : '';
    return any + goods.map((p) => `<option value="${p}" ${p === now ? 'selected' : ''}>${PRODUCTS[p].name}</option>`).join('');
  }

  private vehicleImg(k: VehicleKind, color: string, p?: Product): string {
    return this.thumbs.get(k === 'van' ? 'auto_van' : k === 'wagon' ? `own_${WAGON_OF[p ?? 'milk']}` : k, color);
  }

  private status(v: Vehicle): string {
    const { sim } = this;
    const at = (id: string) => sim.site(id).stock[v.product] ?? 0;
    if (v.phase === 'loading') {
      const hub = sim.type(v.from);
      if (isHub(hub)) return at(v.to) + v.cargo >= sim.capacity(v.to, v.product) ? 'czeka, magazyn celu pełny' : (sim.company(v.owner).yard[hub][v.product] ?? 0) < 0.05 && !sim.buysHere(hub, v.product, v.owner) ? 'czeka na dostawę z zagranicy' : 'załadunek';
      return at(v.from) < 0.1 && v.cargo < sim.capacityOf(v) ? 'czeka na towar' : 'załadunek';
    }
    if (v.phase === 'unloading') return !isHub(sim.type(v.to)) && at(v.to) >= sim.capacity(v.to, v.product) - 0.1 ? 'czeka, magazyn pełny' : 'rozładunek';
    if (v.kind === 'wagon' && v.train < 0) {
      const days = sim.trainIn(v);
      return days === Infinity ? 'czeka na pociąg' : `czeka na pociąg, ok. ${many(Math.max(1, Math.round(days)), 'dzień', 'dni', 'dni')}`;
    }
    return v.phase === 'toPickup' ? (v.kind === 'wagon' ? 'wraca po towar' : 'jedzie po towar') : 'wiezie towar';
  }

  private vehicleList(list: Vehicle[]): string {
    return `<ul class="list">${list.map((v) => `<li><button data-do="vehicle" data-a="${v.id}"><img src="${this.vehicleImg(v.kind, this.sim.company(v.owner).color, v.product)}" alt="" width="180" height="90"><span><b>${this.name(v.from)} – ${this.name(v.to)}</b><small>${swatch(v.product)}${v.count > 1 ? `${many(v.count, 'wagon', 'wagony', 'wagonów')}, ` : ''}${live(() => `${tons(v.cargo)}, ${this.status(v)}`)}</small></span></button></li>`).join('')}</ul>`;
  }

  private renderVehicle(id: number, force: boolean): void {
    const { sim } = this;
    const v = sim.state.vehicles.find((o) => o.id === id);
    if (!v) return this.on.select(null);
    const def = VEHICLES[v.kind];
    const c = sim.company(v.owner);
    const mine = v.owner === ME;
    const routes = mine ? sim.routes(v.kind) : [];
    const near = (a: string, b: string) => sim.far(v.from, a) - sim.far(v.from, b);
    const [starts, ends] = [[...new Set(routes.map((r) => r.from))].sort(near), [...new Set(routes.filter((r) => r.from === v.from).map((r) => r.to))].sort(near)];
    const goods = routes.filter((r) => r.from === v.from && r.to === v.to).map((r) => r.product);
    const named = isHub(sim.type(v.from));
    const pick = (value: string, on: boolean, text: string) => `<option value="${value}" ${on ? 'selected' : ''}>${text}</option>`;
    /** Pierwszy sensowny odbiorca z nowego miejsca: obecny, a jeśli nie, to najbliższy sklep albo zakład. */
    const first = (from: string) => {
      const list = routes.filter((r) => r.from === from).sort((a, b) => Number(b.to === v.to) - Number(a.to === v.to) || Number(isHub(sim.type(a.to))) - Number(isHub(sim.type(b.to))) || sim.far(from, a.to) - sim.far(from, b.to));
      return `${from}>${list[0]!.to}>${isHub(sim.type(from)) ? list[0]!.product : ''}`;
    };
    const ending = (to: string) => `${v.from}>${to}>${named ? routes.find((r) => r.from === v.from && r.to === to)!.product : ''}`;
    this.setPanel(['vehicle', id, v.from, v.to, v.want, starts.join(), ends.join(), goods.join()].join('|'), () => `${this.head(v.kind === 'van' ? 'auto_van' : v.kind === 'wagon' ? `own_${WAGON_OF[v.product]}` : v.kind, `${v.kind === 'wagon' ? cap(many(v.count, 'własny wagon', 'własne wagony', 'własnych wagonów')) : `${def.name} nr ${id}`}`, v.kind === 'wagon' ? 'Jeżdżą doczepione do ogólnych pociągów.' : '', c.color)}
      <button class="owner" data-do="company" data-a="${c.id}">${firm(c)}</button>
      <h3>${live(() => cap(this.status(v)))}</h3>
      <div class="stock"><span>${swatch(v.product)}${PRODUCTS[v.product].name}${isDesigned(v.product) ? live(() => (v.model ? `, ${esc(sim.design(v.owner, v.model)?.name ?? '')}` : '')) : ''}</span>${live(() => `${tons(v.cargo)} z ${sim.capacityOf(v)}`, 'num')}${bar(() => v.cargo / sim.capacityOf(v))}</div>
      ${mine ? `<h3>Przydział</h3>
      <label class="row">Skąd <select data-reroute="${id}">${starts.includes(v.from) ? '' : pick('', true, this.name(v.from))}${starts.map((q) => pick(first(q), q === v.from, this.name(q))).join('')}</select></label>
      <label class="row">Dokąd <select data-reroute="${id}">${ends.includes(v.to) ? '' : pick('', true, this.name(v.to))}${ends.map((q) => pick(ending(q), q === v.to, `${this.name(q)}, ok. ${km(sim.far(v.from, q))}`)).join('')}</select></label>
      ${goods.length ? `<label class="row">Co wozi <select data-reroute="${id}">${goods.length > 1 && !named ? pick(`${v.from}>${v.to}>`, !v.want, isHub(sim.type(v.to)) ? 'Wszystko, co zostaje' : 'Wszystko, czego tam brakuje') : ''}${goods.map((p) => pick(`${v.from}>${v.to}>${p}`, v.want === p || (goods.length === 1 && !v.want), PRODUCTS[p].name)).join('')}</select></label>` : '<p class="hint">Na tej trasie nie ma już czego wozić. Wybierz innego odbiorcę.</p>'}
      <p class="hint">Pojazd najpierw dowiezie to, co ma na pace, a potem przejdzie na nową trasę.</p>` : `<button class="link" data-do="site" data-a="${v.from}">Skąd: ${this.name(v.from)}</button><button class="link" data-do="site" data-a="${v.to}">Dokąd: ${this.name(v.to)}</button>`}
      <dl><dt>Prędkość</dt><dd>${Math.round(def.speed * 3.6)} km/h</dd><dt>Utrzymanie</dt><dd>${zl(def.upkeep * v.count * DAYS_PER_MONTH)} miesięcznie</dd>${def.rail ? `<dt>Opłata za przewóz</dt><dd>${zl(TRAIN.fee)} za t i km</dd>` : ''}</dl>
      ${mine ? `<button class="second" data-do="sell" data-a="${id}">Sprzedaj za ${zl(def.price * v.count * SELL_BACK)}</button>` : ''}</div>`, force);
  }

  private goalKey = '';
  private renderGoals(): void {
    const { goals } = this.sim.state;
    const now = lesson(this.sim);
    const step = this.sim.state.lesson;
    const at = now?.where?.(this.sim);
    const key = `${step}|${at ?? ''}|${goals.join()}`;
    if (key === this.goalKey && $('goals').innerHTML) return;
    this.goalKey = key;
    $('goals').classList.toggle('lesson', step !== null);
    if (step !== null) {
      $('goals').innerHTML = now
        ? `<h2>${now.title} <small>${step + 1} z ${LESSONS.length}</small></h2><p>${now.text}</p><div class="links">${at ? `<button class="link" data-do="site" data-a="${at}">Pokaż na mapie</button>` : ''}<button class="link" data-do="endLesson">Zakończ samouczek</button></div>`
        : `<h2>Samouczek ukończony</h2><p>Pieniądze zostają, więc możesz grać dalej bez limitu. Spróbuj piekarni, fabryk, wagonów i zamówień z zagranicy.</p><button class="go" data-do="endLesson">Gram dalej</button>`;
      return;
    }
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
