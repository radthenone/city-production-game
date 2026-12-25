// Okno „Projekty”: deska kreślarska, na której gracz składa własny model, i katalog tego, co firma już zaprojektowała.
import { CITY_ROLE, FACELIFT, MAKERS, PRODUCTS, RETAIL, SITES, type Product, type Retail } from '../sim/config';
import { baseOf, DESIGNED, designDays, DESIGNS_MAX, draftPrice, FORMS, formIcon, GRADE_IDS, GRADES, isDesigned, NAME_MAX, PAINTS, PARTS, PARTS_MAX, specOf, tasteOf, type Design, type Designed, type Draft, type Grade } from '../sim/projects';
import { ME, type Sim } from '../sim/sim';
import type { CityKind } from '../world/catalog';
import { bar, cap, esc, left, live, pct, swatch, tons, zl } from './parts';

type Thumb = (name: string, color: string) => string;

/** Świeża kartka: pierwsza forma, której firma jeszcze nie ma. */
export function blankDraft(sim: Sim, product?: Designed): Draft {
  const makes = new Set(sim.sitesOf(ME).flatMap((p) => sim.def(p.id).makes ?? []));
  const p = product ?? DESIGNED.find((q) => makes.has(q)) ?? 'furniture';
  const had = new Set(sim.designsOf(p).map((d) => d.form));
  const forms = Object.keys(FORMS[p]);
  return { product: p, form: forms.find((f) => !had.has(f)) ?? forms[0]!, name: '', grade: 'plain', color: PAINTS.includes(sim.me.color) ? sim.me.color : PAINTS[0]!, parts: [] };
}

/** Jeden wybór na desce, zapisany jako `co:wartość`. */
export function editDraft(sim: Sim, d: Draft, what: string): Draft {
  const at = what.indexOf(':');
  const [key, v] = [what.slice(0, at), what.slice(at + 1)];
  if (key === 'product' && isDesigned(v as Product)) return blankDraft(sim, v as Designed);
  if (key === 'form') return { ...d, form: v };
  if (key === 'grade') return { ...d, grade: v as Grade };
  if (key === 'color') return { ...d, color: v };
  if (key === 'part') return { ...d, parts: d.parts.includes(v) ? d.parts.filter((p) => p !== v) : [...d.parts, v].slice(-PARTS_MAX) };
  return d;
}

/** Miasta, w których taki model spodoba się najbardziej. */
function likes(sim: Sim, d: Pick<Draft, 'product' | 'form' | 'grade'>): string {
  const want = (k: CityKind) => tasteOf(d, k) * CITY_ROLE[k].demand[d.product as Retail];
  return [...sim.map.cities].filter((c) => tasteOf(d, c.kind) > 1.02).sort((a, b) => want(b.kind) - want(a.kind)).slice(0, 4).map((c) => c.name).join(', ');
}

/** Linie firmy, które robią ten towar. */
const linesOf = (sim: Sim, p: Product) => sim.sitesOf(ME).flatMap(({ id }) => (sim.def(id).recipes ?? []).slice(0, sim.site(id).level).flatMap((r, k) => (r.out === p ? [{ id, k }] : [])));

export function projectsKey(sim: Sim, d: Draft): string {
  const { name: _, ...rest } = d;
  const costs = [draftPrice(d), ...sim.designsOf(d.product).map((q) => sim.redrawPrice(q))];
  return `${JSON.stringify(rest)}|${sim.changes}|${Math.floor(sim.state.day / 10)}|${costs.map((q) => Number(sim.me.money >= q)).join('')}`;
}

export function projectsWindow(sim: Sim, d: Draft, quit: string, thumb: Thumb): string {
  const { product: p } = d;
  const { ref } = RETAIL[p as Retail];
  const spec = specOf(d);
  const price = draftPrice(d);
  const own = sim.designsOf(p);
  const full = own.length >= DESIGNS_MAX;
  const can = sim.me.money >= price && !full;
  const picture = (q: Pick<Draft, 'product' | 'form' | 'color'>, size = '') => `<img ${size} src="${thumb(formIcon(q.product, q.form), q.color || sim.me.color)}" alt="" width="240" height="160">`;
  const lines = linesOf(sim, p);
  const { type } = MAKERS[p];
  const sign = (k: number) => `${k >= 1 ? '+' : '−'}${pct(Math.abs(k - 1))}`;

  const board = `<div class="board">
      <div class="sheet">${picture(d, 'class="big"')}
        <dl><dt>Zwykła cena za tonę</dt><dd>${zl(ref * spec.value)}</dd><dt>Surowce na tonę</dt><dd>${spec.material === 1 ? 'jak zwykle' : sign(spec.material)}</dd><dt>Tempo linii</dt><dd>${spec.pace === 1 ? 'jak zwykle' : sign(spec.pace)}</dd><dt>Praca nad projektem</dt><dd>${left(designDays(p)).replace('zostało ', '')}</dd></dl>
        <p class="hint">Najchętniej kupią: ${likes(sim, d) || 'nikt nie wyróżnia się na tle innych miast'}.</p></div>
      <div class="tools">
        <h3>Forma</h3><div class="forms">${Object.entries(FORMS[p]).map(([id, f]) => `<button data-do="draft" data-a="form:${id}" aria-pressed="${id === d.form}" title="${f.text}">${picture({ ...d, form: id })}<span>${f.name}</span></button>`).join('')}</div>
        <p class="hint">${FORMS[p][d.form]!.text}</p>
        <h3>Jakość</h3><div class="picks">${GRADE_IDS.map((g) => `<button data-do="draft" data-a="grade:${g}" aria-pressed="${g === d.grade}"><span>${GRADES[g].name}</span></button>`).join('')}</div><p class="hint">${GRADES[d.grade].text}</p>
        <h3>Dodatki, najwyżej ${PARTS_MAX}</h3><div class="picks">${Object.entries(PARTS[p]).map(([id, q]) => `<button data-do="draft" data-a="part:${id}" aria-pressed="${d.parts.includes(id)}"><span>${q.name}, cena ${sign(1 + q.value)}</span></button>`).join('')}</div>
        <h3>Kolor</h3><div class="paints">${PAINTS.map((c) => `<button data-do="draft" data-a="color:${c}" aria-pressed="${c === d.color}" aria-label="Kolor ${c}" style="background:${c}"></button>`).join('')}</div>
        <label class="row">Nazwa <input type="text" data-draft maxlength="${NAME_MAX}" value="${esc(d.name)}" placeholder="${FORMS[p][d.form]!.name}"></label>
        <button class="go" data-do="draw" ${can ? '' : 'disabled'}>${full ? `Masz już ${DESIGNS_MAX} modeli, wycofaj któryś` : can ? `Zaprojektuj za ${zl(price)}` : `Brakuje ${zl(price - sim.me.money)}`}</button>
      </div></div>`;

  const card = (q: Design) => {
    const age = sim.age(q);
    const s = specOf(q);
    const on = lines.filter(({ id, k }) => sim.lineDesign(id, k) === q.id).length;
    const cost = sim.redrawPrice(q);
    const news = sim.fresh(q);
    const state = age < 0 ? `<p class="tag">Projekt: ${left(-age)}</p>${bar(() => 1 + sim.age(q) / designDays(p), 'work')}`
      : `<p class="tag">${on ? `W produkcji na ${on} z ${lines.length} linii` : 'Gotowy do produkcji'}</p><div class="stock"><span>Nowość</span><span class="num">${news >= 1.09 ? 'świeży' : news > 0.95 ? 'znany' : 'przestarzały'}</span>${bar(() => (sim.fresh(q) - 0.6) / 0.5)}</div>`;
    const look = [GRADES[q.grade].name.toLowerCase(), ...q.parts.map((id) => PARTS[p][id]!.name.toLowerCase())].join(', ');
    return `<li class="own">${picture(q)}<h3>${esc(q.name)}</h3><p>${FORMS[p][q.form]!.name}: ${look}</p>
      <dl><dt>Zwykła cena za tonę</dt><dd>${zl(ref * s.value)}</dd><dt>Lubią go w</dt><dd>${likes(sim, q) || 'każdym mieście tak samo'}</dd><dt>Sprzedano</dt><dd>${live(() => tons(q.sold))}</dd></dl>${state}
      ${age >= 0 && on < lines.length ? `<button class="go" data-do="produce" data-a="${q.id}">Rób na wszystkich liniach</button>` : ''}
      ${age >= FACELIFT.after ? `<button class="second" data-do="redraw" data-a="${q.id}" ${sim.me.money >= cost ? '' : 'disabled'}>Odśwież za ${zl(cost)}</button>` : ''}
      ${q.id === baseOf(p) ? '' : `<button class="plainer" data-do="retire" data-a="${q.id}">${quit === q.id ? 'Na pewno wycofać? Kliknij jeszcze raz' : 'Wycofaj model'}</button>`}</li>`;
  };
  const chips = DESIGNED.map((q) => {
    const n = sim.designsOf(q).length;
    return `<button data-do="draft" data-a="product:${q}" aria-pressed="${q === p}">${swatch(q)}<span>${PRODUCTS[q].name}${n ? ` (${n})` : ''}</span></button>`;
  }).join('');
  return `<h2>Projekty</h2><p>Zaprojektuj własny model i rób go w swoim zakładzie. Lepiej dobrany do miasta przyciąga więcej klientów, a kilka różnych modeli w sklepie daje większy wybór.</p>
    <div class="picks chips">${chips}</div>
    ${lines.length ? '' : `<p class="warn">Nie masz linii, która robi ten towar. Potrzebny jest zakład: ${SITES[type].name.toLowerCase()}.</p><button class="link" data-do="show" data-a="${type}">Pokaż na mapie</button>`}
    ${board}
    <h3>${cap(PRODUCTS[p].name)}: twoje modele</h3>${own.length ? `<ul class="cars">${own.map(card).join('')}</ul>` : `<p class="hint">Na razie robisz zwykły towar bez projektu.</p>`}`;
}
/** Wstawia model na każdą linię firmy, która robi ten towar. */
export function produceAll(sim: Sim, id: string): number {
  const d = sim.design(ME, id);
  return d ? linesOf(sim, d.product).filter(({ id: site, k }) => sim.setModel(site, d.id, ME, k)).length : 0;
}
