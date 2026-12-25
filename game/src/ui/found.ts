// Formularz założenia firmy, pierwszy z dwóch kroków: miejsce na centralę gracz wybiera potem na mapie.
import { COLORS, DEFAULT_NAMES, LEVELS_AI, LOGO_IDS, START_MONEY, TEST_MONEY, type Difficulty } from '../sim/config';
import type { Founding } from '../sim/sim';
import type { MapData } from '../world/gen';
import type { Thumbs } from '../view/assets';
import { $, badge, esc, logo, zl } from './parts';

export class FoundForm {
  private f!: Founding;

  constructor(
    private readonly thumbs: Thumbs,
    private readonly on: { look: (f: Founding) => void; world: (seed: number | null) => void; start: (f: Founding) => void; cancel: () => void },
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
      else if (t.name === 'rivals') this.f.rivals = Number(t.value);
      else if (t.name === 'mode') {
        this.f.rich = t.value === 'test';
        this.f.lesson = t.value === 'lesson';
        this.hint();
      } else if (t.name === 'level') this.f.difficulty = t.value as Difficulty;
      else return;
      this.sign();
      this.on.look(this.f);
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
    this.f = f;
    const radio = (name: string, value: string | number, on: boolean, body: string, title = '') => `<label ${title ? `title="${title}"` : ''}><input type="radio" name="${name}" value="${value}" ${on ? 'checked' : ''}>${body}</label>`;
    $('found').innerHTML = `<div class="scroll"><h1>Załóż firmę</h1>
      <div class="sign" id="sign"></div>
      <label class="field">Nazwa firmy<input name="firm" type="text" maxlength="24" value="${esc(f.name)}" autocomplete="off"></label>
      <fieldset class="colors"><legend>Kolor</legend>${COLORS.map((c, i) => radio('color', c, c === f.color, `<span style="background:${c}"></span>`, `Kolor ${i + 1}`)).join('')}</fieldset>
      <fieldset class="logos"><legend>Znak firmowy</legend>${LOGO_IDS.map((l) => radio('logo', l, l === f.logo, `<span>${logo(l)}</span>`, l)).join('')}</fieldset>
      <fieldset class="seg"><legend>Ilu konkurentów</legend>${[0, 1, 2, 3, 4, 5].map((n) => radio('rivals', n, n === f.rivals, `<span>${n}</span>`)).join('')}</fieldset>
      <fieldset class="seg"><legend>Konkurencja</legend>${(Object.keys(LEVELS_AI) as Difficulty[]).map((k) => radio('level', k, k === f.difficulty, `<span>${LEVELS_AI[k].name}</span>`)).join('')}</fieldset>
      <div class="field">Świat<div class="row"><input name="world" type="number" min="1" max="999999" inputmode="numeric" aria-label="Numer świata" value="${map.seed}"><button type="button" class="second" data-found="dice">Wylosuj inny</button></div></div>
      <fieldset class="seg"><legend>Rodzaj gry</legend>${radio('mode', 'lesson', !!f.lesson, '<span>Samouczek</span>')}${radio('mode', 'normal', !f.rich && !f.lesson, '<span>Zwykła</span>')}${radio('mode', 'test', !!f.rich, '<span>Testowa</span>')}</fieldset>
      <p class="hint" id="cash"></p>
      </div><div class="foot"><button class="go" type="submit">Dalej: wybierz miejsce na centralę</button>${back ? '<button type="button" class="second" data-found="cancel">Wróć do gry</button>' : ''}</div>`;
    $('found').hidden = false;
    this.sign();
    this.hint();
  }

  hide(): void {
    $('found').hidden = true;
  }

  private hint(): void {
    const cash = this.f.lesson ? `Krok po kroku od farmy do sklepu, z ${zl(TEST_MONEY)} na start. Potem grasz dalej w tej samej grze` : this.f.rich ? `Do sprawdzania gry: zaczynasz z ${zl(TEST_MONEY)}` : `Zaczynasz z ${zl(START_MONEY)}`;
    $('cash').textContent = `${cash}. W następnym kroku wybierzesz na mapie miejsce na pierwszą centralę.`;
  }

  private sign(): void {
    const { f } = this;
    $('sign').innerHTML = `${badge(f)}<b>${esc(f.name.trim() || ' ')}</b><img src="${this.thumbs.get('truck_big', f.color)}" alt="" width="180" height="90">`;
  }
}
