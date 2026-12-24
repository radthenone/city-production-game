// Formularz założenia firmy. Mapa za nim od razu pokazuje wybrany świat i siedzibę w kolorze firmy.
import { CITY_ROLE, COLORS, DEFAULT_NAMES, LEVELS_AI, LOGO_IDS, START_MONEY, type Difficulty } from '../sim/config';
import type { Founding } from '../sim/sim';
import { CITIES } from '../world/catalog';
import type { MapData } from '../world/gen';
import type { Thumbs } from '../view/assets';
import { $, badge, esc, int, logo, zl } from './parts';

export class FoundForm {
  private f!: Founding;
  private map!: MapData;

  constructor(
    private readonly thumbs: Thumbs,
    private readonly on: { look: (f: Founding, home: boolean) => void; world: (seed: number | null) => void; start: (f: Founding) => void; cancel: () => void },
  ) {
    const el = $('found') as HTMLFormElement;
    el.addEventListener('submit', (e) => {
      e.preventDefault();
      this.f.name = this.f.name.trim() || DEFAULT_NAMES[0]!;
      this.on.start(this.f);
    });
    el.addEventListener('input', (e) => {
      const t = e.target as HTMLInputElement;
      if (t.name === 'firm') this.f.name = t.value;
      else if (t.name === 'color') this.f.color = t.value;
      else if (t.name === 'logo') this.f.logo = t.value;
      else if (t.name === 'home') this.f.home = Number(t.value);
      else if (t.name === 'rivals') this.f.rivals = Number(t.value);
      else if (t.name === 'level') this.f.difficulty = t.value as Difficulty;
      else return;
      this.sign();
      this.on.look(this.f, t.name === 'home');
    });
    el.addEventListener('change', (e) => {
      const t = e.target as HTMLInputElement;
      const n = Math.floor(Number(t.value));
      if (t.name === 'world' && n > 0) this.on.world(Math.min(999_999, n));
    });
    el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-found]');
      if (b?.dataset.found === 'dice') this.on.world(null);
      if (b?.dataset.found === 'cancel') this.on.cancel();
    });
  }

  show(map: MapData, f: Founding, back: boolean): void {
    this.map = map;
    this.f = f;
    const radio = (name: string, value: string | number, on: boolean, body: string, title = '') => `<label ${title ? `title="${title}"` : ''}><input type="radio" name="${name}" value="${value}" ${on ? 'checked' : ''}>${body}</label>`;
    $('found').innerHTML = `<div class="scroll"><h1>Załóż firmę</h1>
      <div class="sign" id="sign"></div>
      <label class="field">Nazwa firmy<input name="firm" type="text" maxlength="24" value="${esc(f.name)}" autocomplete="off"></label>
      <fieldset class="colors"><legend>Kolor</legend>${COLORS.map((c, i) => radio('color', c, c === f.color, `<span style="background:${c}"></span>`, `Kolor ${i + 1}`)).join('')}</fieldset>
      <fieldset class="logos"><legend>Znak firmowy</legend>${LOGO_IDS.map((l) => radio('logo', l, l === f.logo, `<span>${logo(l)}</span>`, l)).join('')}</fieldset>
      <label class="field">Siedziba<select name="home">${map.cities.map((c) => `<option value="${c.id}" ${c.id === f.home ? 'selected' : ''}>${c.name}, ${CITIES[c.kind].title}</option>`).join('')}</select></label>
      <p class="hint" id="homeInfo"></p>
      <fieldset class="seg"><legend>Ilu konkurentów</legend>${[0, 1, 2, 3, 4, 5].map((n) => radio('rivals', n, n === f.rivals, `<span>${n}</span>`)).join('')}</fieldset>
      <fieldset class="seg"><legend>Konkurencja</legend>${(Object.keys(LEVELS_AI) as Difficulty[]).map((k) => radio('level', k, k === f.difficulty, `<span>${LEVELS_AI[k].name}</span>`)).join('')}</fieldset>
      <div class="field">Świat<div class="row"><input name="world" type="number" min="1" max="999999" inputmode="numeric" aria-label="Numer świata" value="${map.seed}"><button type="button" class="second" data-found="dice">Wylosuj inny</button></div></div>
      </div><div class="foot"><button class="go" type="submit">Zakładam firmę</button>${back ? '<button type="button" class="second" data-found="cancel">Wróć do gry</button>' : ''}</div>`;
    $('found').hidden = false;
    this.sign();
  }

  hide(): void {
    $('found').hidden = true;
  }

  private sign(): void {
    const { f } = this;
    $('sign').innerHTML = `${badge(f)}<b>${esc(f.name.trim() || ' ')}</b><img src="${this.thumbs.get('truck_big', f.color)}" alt="" width="180" height="90">`;
    const c = this.map.cities[f.home]!;
    $('homeInfo').textContent = `${int(CITIES[c.kind].population)} mieszkańców. ${CITY_ROLE[c.kind].text} Zaczynasz z ${zl(START_MONEY)}.`;
  }
}
