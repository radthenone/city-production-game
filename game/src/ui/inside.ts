// Ekran wnętrza: panel z wyposażeniem, towarem, załogą i wynikami oraz tryb budowy na podłodze sali.
import { troubles } from '../sim/trouble';
import { DAYS_PER_MONTH, PRODUCTS, SELL_BACK, type Product, type Retail } from '../sim/config';
import { catalogue, findPlace, fits, FLOORS, floorsOf, hasHalls, isYard, STORE_DEPTH, footprint, hasRoom, isDecor, isShelf, ITEMS, WAGE, WAGE_RANGE, WALLS, type FloorStyle, type Item, type ItemKind, type Room, type Turn, type WallStyle } from '../sim/room';
import { ME, type Sim } from '../sim/sim';
import { small } from '../view/assets';
import { groupsOf, InsideArt, skin } from '../view/art';
import { InsideView, type Ghost } from '../view/inside';
import { $, bar, ICONS, live, many, Pane, pct, signed, swatch, tons, zl } from './parts';
import { pct1 } from './windows';

type Tab = 'items' | 'goods' | 'crew' | 'result';
const TABS: [Tab, string][] = [['items', 'Wyposażenie'], ['goods', 'Towar'], ['crew', 'Załoga'], ['result', 'Wyniki']];

export class Inside {
  /** Punkt, w którym jesteśmy; null = widać mapę. */
  id: string | null = null;
  private sim!: Sim;
  private view: InsideView | null = null;
  private art: InsideArt | null = null;
  private artColor = '';
  private tab: Tab = 'items';
  private selected = -1;
  private ghost: Ghost | null = null;
  /** Przymierzana podłoga i ściany; płaci się dopiero po zatwierdzeniu. */
  private trial: Partial<Pick<Room, 'floor' | 'wall'>> = {};
  private version = 0;
  private loading = 0;
  private readonly canvas = $('roomView') as HTMLCanvasElement;
  private readonly panel = new Pane($('roomPanel'));
  private readonly tools = new Pane($('roomTools'));
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private moved = 0;
  private dragging = false;

  constructor(private readonly on: { goods: (id: string) => string; lines: (id: string) => string; changed: () => void; name: (id: string) => string }) {
    $('inside').addEventListener('click', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-in]');
      if (el && !(el as HTMLButtonElement).disabled) this.act(el.dataset.in!, el.dataset.a ?? '');
    });
    $('inside').addEventListener('input', (e) => {
      const el = e.target as HTMLInputElement;
      if (el.dataset.wage !== undefined && this.id) this.sim.setWage(this.id, Number(el.value));
    });
    addEventListener('keydown', (e) => {
      if (!this.id || e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return;
      if (e.code === 'KeyR') this.act('turn', '');
      else if (e.code === 'Escape') {
        e.stopImmediatePropagation();
        if (this.ghost || this.selected >= 0 || this.trying) this.act('cancel', '');
        else this.close();
      } else if (e.code === 'Delete' && this.selected >= 0 && !this.ghost) this.act('sell', '');
    }, true);
    this.pointer();
  }

  async open(sim: Sim, id: string): Promise<void> {
    if (sim.site(id).owner !== ME || !hasRoom(sim.type(id))) return;
    this.sim = sim;
    this.id = id;
    this.tab = 'items';
    this.selected = -1;
    this.ghost = null;
    this.trial = {};
    this.view = null;
    this.panel.key = this.tools.key = '';
    document.body.classList.add('indoors');
    $('inside').hidden = false;
    $('roomWait').hidden = false;
    $('roomWait').textContent = 'Wchodzę do środka';
    this.refresh(true);
    const run = ++this.loading;
    try {
      if (!this.art || this.artColor !== sim.me.color) {
        this.art = await InsideArt.load(sim.me.color, small());
        this.artColor = sim.me.color;
      }
      await this.art.need(groupsOf(sim.type(id), !!sim.def(id).pull, sim.site(id).trade));
    } catch {
      if (run === this.loading) $('roomWait').textContent = 'Nie udało się pobrać obrazków wnętrza. Sprawdź połączenie i wejdź jeszcze raz.';
      return;
    }
    if (run !== this.loading || this.id !== id) return;
    this.view = new InsideView(this.canvas, this.art, sim, id);
    $('roomWait').hidden = true;
    this.refresh(true);
  }

  close(): void {
    if (!this.id) return;
    this.id = null;
    this.view = null;
    this.ghost = null;
    this.trial = {};
    this.loading++;
    document.body.classList.remove('indoors');
    $('inside').hidden = true;
    this.on.changed();
  }

  /** Jedna klatka; dt = 0 przy pauzie. */
  draw(dt: number): void {
    const { id, view, sim } = this;
    if (!id || !view) return;
    if (sim.room(id).w !== this.width) {
      // rozbudowa właśnie się skończyła
      if (this.width) this.changed();
      this.width = sim.room(id).w;
    }
    view.update(dt);
    view.draw({ grid: this.tab === 'items' && (!!this.ghost || this.selected >= 0), selected: this.selected, ghost: this.ghost, blocked: sim.stats(id).blocked, trial: this.trial });
  }
  private width = 0;

  private changed(): void {
    this.version++;
    this.view?.load();
    if (this.ghost) this.check(this.ghost.item);
    this.on.changed();
  }

  private act(what: string, a: string): void {
    const { sim, id } = this;
    if (!id) return;
    const items = sim.room(id).items;
    switch (what) {
      case 'exit': return this.close();
      case 'tab':
        this.tab = a as Tab;
        this.ghost = null;
        this.trial = {};
        this.selected = -1;
        break;
      case 'take': {
        const kind = a as ItemKind;
        const { w, d } = sim.room(id);
        this.selected = -1;
        this.trial = {};
        this.ghost = { item: findPlace(sim.room(id), kind, 0, hasHalls(sim.type(id)) ? STORE_DEPTH + 1 : 0) ?? { kind, x: w >> 1, y: d >> 1, turn: 0 }, moving: -1, ok: false };
        this.check(this.ghost.item);
        break;
      }
      case 'move':
        this.ghost = { item: { ...items[this.selected]! }, moving: this.selected, ok: true };
        break;
      case 'turn': this.turn(); break;
      case 'put': this.put(false); break;
      case 'cancel':
        if (this.trying) this.trial = {};
        else if (!this.ghost) this.selected = -1;
        this.ghost = null;
        break;
      case 'sell':
        if (sim.dropItem(id, this.selected)) {
          this.selected = -1;
          this.changed();
        }
        break;
      case 'floor': case 'wall': {
        const { [what]: _, ...rest } = this.trial;
        this.trial = a === sim.room(id)[what] ? rest : { ...rest, [what]: a as FloorStyle & WallStyle };
        this.selected = -1;
        this.ghost = null;
        break;
      }
      case 'restyle': {
        if (sim.me.money < this.trialPrice()) break;
        const { floor, wall } = this.trial;
        this.trial = {};
        if (floor) sim.restyle(id, 'floor', floor);
        if (wall) sim.restyle(id, 'wall', wall);
        this.changed();
        break;
      }
      case 'staff': sim.setStaff(id, a === 'full' ? null : sim.staff(id) + Number(a)); this.version++; break;
      case 'fit': this.view?.fit(); return;
      case 'zoom': this.view?.scale(Number(a), this.canvas.clientWidth / 2, this.canvas.clientHeight / 2); return;
    }
    this.refresh(true);
  }

  private get trying(): boolean {
    return !!(this.trial.floor || this.trial.wall);
  }

  private trialPrice(): number {
    const { floor, wall } = this.trial;
    return (floor ? this.sim.stylePrice(this.id!, 'floor', floor) : 0) + (wall ? this.sim.stylePrice(this.id!, 'wall', wall) : 0);
  }

  private check(item: Item): void {
    if (!this.ghost || !this.id) return;
    const r = this.sim.room(this.id);
    const [w, d] = footprint(item);
    this.ghost.item = { ...item, x: Math.min(r.w - w, Math.max(0, item.x)), y: Math.min(r.d - d, Math.max(0, item.y)) };
    this.ghost.ok = fits(r, this.ghost.item, this.ghost.moving);
  }

  private turn(): void {
    const { sim, id } = this;
    if (!id) return;
    const next = (i: Item): Item => ({ ...i, turn: ((i.turn + 1) % 4) as Turn });
    if (this.ghost) this.check(next(this.ghost.item));
    else if (this.selected >= 0) {
      const i = next(sim.room(id).items[this.selected]!);
      if (sim.moveItem(id, this.selected, i)) this.changed();
      else {
        // po obrocie nie mieści się w tym samym miejscu, więc trzeba je wskazać
        this.ghost = { item: i, moving: this.selected, ok: false };
        this.check(i);
      }
    }
    this.refresh(true);
  }

  private put(more: boolean): void {
    const { sim, id, ghost } = this;
    if (!id || !ghost || !ghost.ok) return;
    const done = ghost.moving >= 0 ? sim.moveItem(id, ghost.moving, ghost.item) : sim.putItem(id, ghost.item);
    if (!done) return this.on.changed();
    if (ghost.moving >= 0 || !more || sim.me.money < ITEMS[ghost.item.kind].price) this.ghost = null;
    this.changed();
    this.refresh(true);
  }

  /** Mysz: przedmiot jedzie za kursorem, klik stawia. Palec: przeciąga albo wskazuje pole, stawia przycisk. */
  private pointer(): void {
    const c = this.canvas;
    const at = (e: PointerEvent) => {
      const r = c.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const aim = (p: { x: number; y: number }) => {
      if (!this.ghost || !this.view) return;
      const [x, y] = this.view.cell(p.x, p.y);
      const [w, d] = footprint(this.ghost.item);
      const [nx, ny] = [Math.round(x - w / 2), Math.round(y - d / 2)];
      if (nx === this.ghost.item.x && ny === this.ghost.item.y) return;
      this.check({ ...this.ghost.item, x: nx, y: ny });
      this.refresh();
    };
    c.addEventListener('pointerdown', (e) => {
      if (!this.view) return;
      c.setPointerCapture(e.pointerId);
      const p = at(e);
      this.pointers.set(e.pointerId, p);
      this.moved = 0;
      if (this.ghost && e.pointerType !== 'mouse' && this.pointers.size === 1) {
        const [x, y] = this.view.cell(p.x, p.y);
        const i = this.ghost.item;
        const [w, d] = footprint(i);
        this.dragging = x > i.x - 1.2 && y > i.y - 1.2 && x < i.x + w + 1.2 && y < i.y + d + 1.2;
      } else this.dragging = false;
    });
    c.addEventListener('pointermove', (e) => {
      const p = at(e);
      const old = this.pointers.get(e.pointerId);
      if (!old) {
        if (e.pointerType === 'mouse') aim(p);
        return;
      }
      if (!this.view) return;
      this.moved += Math.hypot(p.x - old.x, p.y - old.y);
      if (this.pointers.size === 2) {
        const other = [...this.pointers].find(([k]) => k !== e.pointerId)![1];
        const [a, b] = [Math.hypot(old.x - other.x, old.y - other.y), Math.hypot(p.x - other.x, p.y - other.y)];
        this.view.scale(b / Math.max(1, a), (p.x + other.x) / 2, (p.y + other.y) / 2);
        this.view.pan((p.x - old.x) / 2, (p.y - old.y) / 2);
      } else if (this.dragging) aim(p);
      else if (this.moved > 6) this.view.pan(p.x - old.x, p.y - old.y);
      this.pointers.set(e.pointerId, p);
    });
    const up = (e: PointerEvent) => {
      const had = this.pointers.delete(e.pointerId);
      if (!had || e.type === 'pointercancel' || this.pointers.size || this.moved > 6 || !this.view) return;
      const p = at(e);
      if (this.ghost) {
        aim(p);
        if (e.pointerType === 'mouse') this.put(true);
        return;
      }
      if (this.trying) return;
      this.selected = this.view.pick(p.x, p.y);
      if (this.selected >= 0) this.tab = 'items';
      this.refresh(true);
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      const r = c.getBoundingClientRect();
      this.view?.scale(Math.exp(-e.deltaY * 0.0014), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
  }

  // --- panel ---------------------------------------------------------------------------------
  refresh(force = false): void {
    const { sim, id } = this;
    if (!id) return;
    if (sim.site(id).owner !== ME) return this.close();
    const { money } = sim.me;
    const st = sim.site(id);
    const list = catalogue(sim.fit(id), sim.def(id).sells);
    const can = list.map((k) => (money >= ITEMS[k].price ? 1 : 0)).join('');
    const bad = this.tab === 'goods' || this.tab === 'items' ? troubles(sim, id) : [];
    const key = [this.tab, id, this.version, bad.join(), st.level, !!st.build, this.selected, !!this.view, this.tab === 'items' ? `${can}${this.trial.floor}${this.trial.wall}${sim.def(id).pull ? '' : `${sim.changes}${[0, 1, 2].map((k) => sim.linePrice(id, k))}${money >= 10_000}`}` : '', this.tab === 'goods' ? sim.changes + sim.state.vehicles.length : ''].join('|');
    this.panel.set(key, () => `<div class="roomhead"><div><h2>${this.on.name(id)}</h2><p>${live(() => `Wynik w tym miesiącu: ${signed(st.month)}`)}</p></div><button class="exit" data-in="exit">${ICONS.close}<span>${this.sim.place(id).host && document.body.classList.contains('strolling') ? 'Do pasażu' : 'Na mapę'}</span></button></div>
      <div class="tabs" role="tablist">${TABS.map(([t, n]) => `<button role="tab" data-in="tab" data-a="${t}" aria-selected="${t === this.tab}">${n}</button>`).join('')}</div>
      <div class="scroll">${bad.length ? `<ul class="warn">${bad.map((t) => `<li>${t}</li>`).join('')}</ul>` : ''}${this.tab === 'items' ? this.items(list) : this.tab === 'goods' ? this.on.goods(id) : this.tab === 'crew' ? this.crew() : this.result()}</div>`, force);
    this.toolbar(force);
  }

  private toolbar(force: boolean): void {
    const { ghost, sim, id } = this;
    const i = ghost?.item ?? sim.room(id!).items[this.selected];
    $('roomTools').hidden = !i && !this.trying;
    if (this.trying) {
      const { floor, wall } = this.trial;
      const price = this.trialPrice();
      const poor = sim.me.money < price;
      const what = [floor && `podłoga: ${FLOORS[floor].name.toLowerCase()}`, wall && `ściany: ${WALLS[wall].name.toLowerCase()}`].filter(Boolean).join(', ');
      this.tools.set(['trial', floor, wall, price, poor].join('|'), () => `<b>Podgląd</b><small>${what[0]!.toUpperCase()}${what.slice(1)}. ${poor ? 'Za mało gotówki.' : 'Jeszcze nic nie kosztuje.'}</small>
      <div><button class="go" data-in="restyle" ${poor ? 'disabled' : ''}>Zatwierdź za ${zl(price)}</button><button class="second" data-in="cancel">Cofnij</button></div>`, force);
      return;
    }
    if (!i) return;
    const def = ITEMS[i.kind];
    const poor = !!ghost && ghost.moving < 0 && sim.me.money < def.price;
    this.tools.set([!!ghost, ghost?.moving, ghost?.ok, i.kind, poor, this.selected, this.version].join('|'), () => `<b>${def.name}</b>${ghost ? `<small>${poor ? 'Za mało gotówki' : ghost.ok ? 'Przesuń na wybrane miejsce' : 'Tu się nie zmieści'}</small>` : sim.stats(id!).blocked[this.selected] ? '<small>Nie da się do niego dojść, więc nie działa</small>' : `<small>${def.text}</small>`}
      <div>${ghost
        ? `<button class="go" data-in="put" ${ghost.ok && !poor ? '' : 'disabled'}>${ghost.moving >= 0 ? 'Postaw tutaj' : `Postaw za ${zl(def.price)}`}</button><button class="second" data-in="turn">Obróć</button><button class="second" data-in="cancel">Anuluj</button>`
        : `<button class="go" data-in="move">Przestaw</button><button class="second" data-in="turn">Obróć</button><button class="second" data-in="sell">Sprzedaj za ${zl(def.price * SELL_BACK)}</button>`}</div>`, force);
  }

  private styles(): { what: 'floor' | 'wall'; style: string; name: string; price: number; charm: number }[] {
    const { sim } = this;
    const row = (what: 'floor' | 'wall', from: Record<string, { name: string; charm: number }>) => Object.entries(from).filter(([style]) => what === 'wall' || floorsOf(sim.type(this.id!)).includes(style as FloorStyle)).map(([style, d]) => ({ what, style, name: d.name, charm: d.charm, price: sim.stylePrice(this.id!, what, style) }));
    return [...row('floor', FLOORS), ...row('wall', WALLS)];
  }

  private items(list: ItemKind[]): string {
    const { sim } = this;
    const art = this.view && this.art;
    const id = this.id!;
    const shop = !!sim.def(id).pull;
    const { money } = sim.me;
    const st = sim.stats(id);
    const have = (k: ItemKind) => sim.room(id).items.filter((i) => i.kind === k).length;
    const effect = (k: ItemKind) => {
      const { charm, crew } = ITEMS[k];
      if (charm) return `${shop ? 'klienci' : 'zapał załogi'} +${pct1(shop ? charm : charm * 0.4)}`;
      if (k === 'rack' || k === 'slab') return 'magazyn +20 t';
      if (k === 'pallet') return 'magazyn +5 t';
      if (isShelf(k)) return 'więcej towaru i klientów';
      return k === 'checkout' ? 'krótsza kolejka' : `${many(crew, 'pracownik', 'pracowników', 'pracowników')}`;
    };
    const card = (k: ItemKind) => `<button class="item" data-in="take" data-a="${k}" ${money >= ITEMS[k].price ? '' : 'disabled'} title="${ITEMS[k].text}">${art ? `<img src="${art.thumb(skin(k, sim.type(id)))}" alt="" width="168" height="120">` : ''}<b>${ITEMS[k].name}</b><small>${zl(ITEMS[k].price)}, ${effect(k)}</small><i>${have(k)}</i></button>`;
    const room = sim.room(id);
    const swatches = (what: 'floor' | 'wall') => `<div class="styles">${this.styles().filter((s) => s.what === what).map((s) => `<button data-in="${what}" data-a="${s.style}" aria-pressed="${(this.trial[what] ?? room[what]) === s.style}"><b>${s.name}</b><small>${room[what] === s.style ? 'teraz' : zl(s.price)}</small></button>`).join('')}</div>`;
    const bad = st.blocked.filter(Boolean).length;
    const farm = sim.type(id) === 'farm';
    const hint = farm ? 'na podwórzu. Zbiory z pól trafiają na płyty magazynowe' : sim.type(id) === 'ranch' ? 'w oborze. Każdy kolejny kojec to większe stado' : isYard(sim.type(id)) ? 'w oborze. Z każdym stanowiskiem udojowym jest więcej mleka' : shop && !hasHalls(sim.type(id)) ? 'w sali. Regały i palety z zapasem stoją na zapleczu' : 'w hali. Maszyna pracuje na tej linii, na której odcinku stoi, a z tyłu jest magazyn';
    return `${sim.def(id).recipe ? this.on.lines(id) : ''}<p class="hint">Wybierz przedmiot i wskaż mu miejsce. To, co już stoi, możesz przestawić, obrócić albo sprzedać: kliknij je ${hint}.</p>
      ${bad ? `<p class="warn">${many(bad, 'przedmiot jest zastawiony', 'przedmioty są zastawione', 'przedmiotów jest zastawionych')} i nie działa. Zostaw przejście od wejścia.</p>` : ''}
      <div class="items">${list.filter((k) => !isDecor(k)).map(card).join('')}</div>
      <h3>Wygoda i wystrój <span>+${pct1(shop ? st.charm : st.charm * 0.4)}</span></h3><div class="items">${list.filter(isDecor).map(card).join('')}</div>
      <h3>${farm ? 'Nawierzchnia podwórza' : 'Podłoga'}</h3><p class="hint">Dotknij, żeby zobaczyć podgląd${farm ? '' : ' w sali'}. Płacisz dopiero po zatwierdzeniu.</p>${swatches('floor')}${farm ? '' : `<h3>Ściany</h3>${swatches('wall')}`}`;
  }

  private crew(): string {
    const { sim } = this;
    const id = this.id!;
    const st = sim.site(id);
    const need = sim.crew(id);
    const have = sim.staff(id);
    return `<h3 class="first">Pracownicy</h3>
      <div class="stepper"><button data-in="staff" data-a="-1" aria-label="Zwolnij jedną osobę" ${have > 0 ? '' : 'disabled'}>${ICONS.minus}</button><b>${have} <small>z ${need} potrzebnych</small></b><button data-in="staff" data-a="1" aria-label="Zatrudnij jedną osobę" ${have < need ? '' : 'disabled'}>${ICONS.plus}</button></div>
      ${sim.def(id).pull && !sim.def(id).recipe ? '<p class="hint">Pierwszy pracownik obsługuje kasę, drugi wykłada towar z zaplecza. Każdy poziom daje jeszcze jedną osobę.</p>' : sim.type(id) === 'farm' ? '<p class="hint">Jedna osoba nosi zbiory na płytę, a każde pole ma swojego pracownika z ciągnikiem.</p>' : ''}
      ${st.staff === null ? '<p class="hint">Pełna obsada: gdy dostawisz sprzęt, potrzebni ludzie przyjdą sami.</p>' : '<button class="second" data-in="staff" data-a="full">Zatrudniaj zawsze tylu, ilu trzeba</button>'}
      <h3>Pensja ${live(() => zl(st.wage), 'num')}</h3>
      <input type="range" data-wage min="${WAGE_RANGE[0]}" max="${WAGE_RANGE[1]}" step="100" value="${st.wage}" aria-label="Pensja miesięczna na osobę">
      <p class="hint">Zwykła pensja to ${zl(WAGE)}. Lepiej opłacana załoga pracuje szybciej, a zbyt nisko opłacana się nie stara.</p>
      <dl><dt>Zapał załogi</dt><dd>${live(() => pct(sim.mood(id)))}</dd><dt>${sim.def(id).pull ? 'Jakość obsługi' : 'Tempo pracy'}</dt><dd>${live(() => pct(sim.service(id)))}</dd><dt>Pensje razem</dt><dd>${live(() => zl(sim.wages(id) * DAYS_PER_MONTH))} miesięcznie</dd></dl>`;
  }

  private result(): string {
    const { sim } = this;
    const id = this.id!;
    const st = sim.site(id);
    const def = sim.def(id);
    const { city } = sim.place(id);
    const s = sim.stats(id);
    const money = `<dl><dt>Wynik w tym miesiącu</dt><dd>${live(() => signed(st.month))}</dd><dt>W poprzednim</dt><dd>${live(() => signed(st.last))}</dd><dt>Utrzymanie lokalu</dt><dd>${zl(sim.upkeep(id) * DAYS_PER_MONTH)} miesięcznie</dd><dt>Pensje</dt><dd>${live(() => zl(sim.wages(id) * DAYS_PER_MONTH))} miesięcznie</dd></dl>`;
    let made = '';
    if (def.recipe) {
      made = `<h3>Produkcja</h3>${def.recipes!.map(({ out }, k) => `<div class="stock"><span>${swatch(out)}${PRODUCTS[out].name}</span>${live(() => `${sim.unitRate(id, k).toFixed(1).replace('.', ',')} t dziennie`, 'num')}${bar(() => st.runs[k]!, 'work')}</div>`).join('')}
        <p class="hint">${live(() => `Wykorzystanie mocy: ${pct(st.running)}.`)}</p>
        <dl>${s.machines ? `<dt>Maszyny</dt><dd>${s.machines}</dd>` : ''}<dt>Tempo pracy załogi</dt><dd>${live(() => pct(sim.service(id)))}</dd></dl>`;
      if (!def.sells) return money + made;
    }
    const goods = def.sells as Retail[];
    return `${money}${made}<h3>Sprzedaż miesięcznie</h3><table><tr><th></th><th>Ilość</th><th>Przychód</th><th>Udział w mieście</th></tr>${goods.map((p) => `<tr><td>${swatch(p as Product)}${PRODUCTS[p].name}</td><td>${live(() => tons((st.sales[p] ?? 0) * DAYS_PER_MONTH))}</td><td>${live(() => zl((st.sales[p] ?? 0) * DAYS_PER_MONTH * sim.priceOf(id, p) * (1 + sim.adBoost(city, ME))))}</td><td>${live(() => pct(sim.share(city, p, ME)))}</td></tr>`).join('')}</table>
      <h3>Co przyciąga klientów</h3><dl><dt>Stoiska z towarem</dt><dd>${s.stands}</dd><dt>Wystrój</dt><dd>+${pct1(s.charm)}</dd><dt>Kasy</dt><dd>${s.checkouts}${sim.queue(id) < 1 ? `, kolejka odstrasza ${pct(1 - sim.queue(id))}` : ', bez kolejek'}</dd><dt>Obsługa</dt><dd>${live(() => pct(sim.service(id)))}</dd><dt>Reklama w mieście</dt><dd>+${live(() => pct1(sim.adBoost(city, ME)))} przychodu</dd></dl>`;
  }
}
