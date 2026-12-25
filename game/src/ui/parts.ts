// Wspólne drobiazgi interfejsu: liczby po polsku, ikony, znaki firmowe i elementy z żywymi liczbami.
import { LOGOS, type Product } from '../sim/config';
import { iconUrl } from '../view/assets';
import type { Company } from '../sim/sim';

export const $ = (id: string) => document.getElementById(id)!;
export const zl = (n: number) => `${Math.round(n).toLocaleString('pl-PL')} zł`;
/** Duże kwoty skrócone do tysięcy i milionów. */
export const short = (n: number) => {
  const a = Math.abs(n);
  if (a >= 1e6) return `${(n / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace('.', ',')} mln zł`;
  return a >= 1e4 ? `${Math.round(n / 1e3)} tys. zł` : zl(n);
};
export const signed = (n: number) => `${n > 0 ? '+' : ''}${zl(n)}`;
export const tons = (n: number) => `${n < 0.05 ? 0 : n < 10 ? n.toFixed(1).replace('.', ',') : Math.round(n)} t`;
export const int = (n: number) => Math.floor(n).toLocaleString('pl-PL');
export const km = (m: number) => `${(m / 1000).toFixed(1).replace('.', ',')} km`;
export const pct = (n: number) => `${Math.round(n * 100)}%`;
export const cap = (t: string) => t.replace(/^./, (c) => c.toUpperCase());
/** Mały obrazek towaru przed jego nazwą. */
export const swatch = (p: Product) => `<img class="ware" src="${iconUrl(`goods_${p}`)}" alt="" width="168" height="120">`;
export const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** Jeden rzeczownik w trzech formach: 1 punkt, 2 punkty, 5 punktów. */
export const many = (n: number, one: string, few: string, lots: string) =>
  `${n} ${n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : lots}`;

const icon = (d: string) => `<svg viewBox="0 0 20 20" aria-hidden="true"><path fill-rule="evenodd" d="${d}"/></svg>`;
export const ICONS = {
  pause: icon('M5 4h3.5v12H5zM11.5 4H15v12h-3.5z'),
  x1: icon('M6 4l9 6-9 6z'),
  x2: icon('M3 4l7 6-7 6zM10 4l7 6-7 6z'),
  x4: icon('M1 5l5.500 5L1 15zM7 5l5.500 5L7 15zM13 5l5.500 5-5.500 5z'),
  plus: icon('M8.800 3h2.400v5.800H17v2.400h-5.800V17H8.800v-5.800H3V8.800h5.800z'),
  minus: icon('M3 8.800h14v2.400H3z'),
  close: icon('M4.600 3.200L10 8.600l5.400-5.400 1.400 1.400L11.400 10l5.400 5.400-1.400 1.400L10 11.400l-5.400 5.400-1.400-1.400L8.600 10 3.200 4.600z'),
  firm: icon('M3 18V5l7-3v5l7 2v9h-5v-4H8v4zM5.500 7v2h2V7zm0 4v2h2v-2zm7 0v2h2v-2z'),
  money: icon('M10 2a8 8 0 100 16 8 8 0 000-16zM9 5h2v1.200c1.300.3 2.200 1.100 2.300 2.400h-2c-.1-.6-.5-.9-1.300-.9s-1.300.3-1.300.8c0 .6.6.7 1.700 1 1.700.4 3.100.9 3.100 2.600 0 1.300-1 2.200-2.500 2.500V15.800H9v-1.200c-1.500-.3-2.400-1.200-2.500-2.600h2c.1.700.6 1.100 1.500 1.100s1.400-.3 1.400-.9-.6-.8-1.700-1C8 10.800 6.700 10.300 6.700 8.700 6.700 7.400 7.600 6.500 9 6.200z'),
  rivals: icon('M7 10a3.200 3.200 0 110-6.400A3.200 3.200 0 017 10zm6.500 0a2.600 2.600 0 110-5.200 2.600 2.600 0 010 5.200zM1 16.500C1 13.500 3.500 11.500 7 11.500s6 2 6 5zm13.200 0c0-2-.7-3.600-1.900-4.700 3.500-.6 6.700 1.200 6.700 4.700z'),
  market: icon('M3 17V9h3.500v8zm5.200 0V3h3.500v14zm5.300 0V6.500H17V17z'),
  goods: icon('M10 1.800l7.500 3.900v8.600L10 18.200l-7.500-3.900V5.700zM5 7.200v5.700l4 2.100V9.300zm10 0l-4 2.100V15l4-2.100zM10 4L6.300 5.900 10 7.700l3.700-1.800z'),
  truck: icon('M1 5h10.500v8.500H9.900a2.500 2.500 0 00-4.800 0H1zM12.700 7.500h3.300l3 3.200v2.800h-1.100a2.500 2.500 0 00-4.800 0h-.4zM7.500 12.700a1.700 1.700 0 110 3.400 1.700 1.700 0 010-3.400zm8 0a1.700 1.700 0 110 3.400 1.700 1.700 0 010-3.400z'),
  design: icon('M3 14.500V17h2.500L14 8.500 11.500 6zM15 7.500l1.600-1.600a1 1 0 000-1.400l-1.100-1.100a1 1 0 00-1.400 0L12.500 5zM10 15.500h7V17h-8.500z'),
  car: icon('M4.200 5.500C4.500 4.600 5 4 6 4h8c1 0 1.500.6 1.800 1.500L17 9c.9.3 1.500 1 1.500 2v4h-1.700v1.500h-2.600V15H5.800v1.500H3.200V15H1.500v-4c0-1 .6-1.700 1.500-2zM6 5.800L5 8.800h10l-1-3zM5 13.200a1.200 1.200 0 100-2.400 1.200 1.200 0 000 2.400zm10 0a1.200 1.200 0 100-2.400 1.200 1.200 0 000 2.400z'),
  ship: icon('M8 2h4v3h3v4l3 1-2.300 5.600c-.8.1-1.300.4-1.900.9-1.200-.9-2.600-.9-3.800 0-1.200-.9-2.600-.9-3.800 0-.6-.5-1.100-.8-1.900-.9L2 10l3-1V5h3zM7 7v1.300l3-1 3 1V7zM2 17.500c1.300 0 1.800-.8 2.700-.8s1.400.8 2.700.8 1.700-.8 2.600-.8 1.300.8 2.600.8 1.800-.8 2.700-.8 1.400.8 2.700.8V19c-1.300 0-1.800-.6-2.700-.6S13.900 19 12.600 19s-1.700-.6-2.600-.6-1.300.6-2.600.6-1.800-.6-2.700-.6S3.300 19 2 19z'),
  ads: icon('M2 7.500l9-4.500v13l-9-4.500zM12.500 6.200c2 .4 3.300 1.700 3.300 3.300s-1.300 2.900-3.300 3.300zM4 12.800l3 1.500V18H4zM17 9h2.500v1.200H17zM16.300 5.500l2-1.500.7 1-2 1.500zM16.300 13.600l.7-1 2 1.500-.7 1z'),
  goal: icon('M4 2h1.800v1.200h10L13.500 7l2.300 3.800h-10V18H4z'),
  hammer: icon('M11.300 1.500l4.700 4.700-1.200 1.200-.7-.2-3.300 3.300 6.400 6.400-1.700 1.700-6.400-6.400-.6.600.2.700-1.200 1.200-4.700-4.700L4 8.800l.7.200L9.900 3.400l-.2-.7zM2 16.500h8V18.500H2z'),
  help: icon('M10 2a8 8 0 100 16 8 8 0 000-16zM9 13h2v2H9zm1-8c2 0 3.300 1.100 3.300 2.800 0 1.300-.7 2-1.500 2.500-.6.400-.8.700-.8 1.500H9c0-1.700.6-2.300 1.500-2.900.6-.4.800-.6.800-1.100 0-.6-.5-1-1.300-1s-1.400.5-1.400 1.400h-2C6.600 6.200 8 5 10 5z'),
};

export const logo = (id: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${LOGOS[id] ?? ''}"/></svg>`;
export const badge = (c: Pick<Company, 'color' | 'logo'>) => `<span class="badge" style="background:${c.color}">${logo(c.logo)}</span>`;
export const firm = (c: Company) => `<span class="firm">${badge(c)}${esc(c.name)}</span>`;

type Bind = () => string | number;
let count = 0;
let current: Map<string, Bind> = new Map();

/** Tekst, który zmienia się bez przebudowy całego HTML-a. */
export function live(fn: Bind, cls = ''): string {
  const id = `b${count++}`;
  current.set(id, fn);
  return `<span data-b="${id}" class="${cls}">${fn()}</span>`;
}

export function bar(fn: () => number, cls = ''): string {
  const id = `b${count++}`;
  current.set(id, () => pct(Math.min(1, Math.max(0, fn()))));
  return `<div class="bar ${cls}"><i data-w="${id}" style="width:${current.get(id)!()}"></i></div>`;
}

/** Fragment strony, który powstaje raz na klucz, a potem odświeża same liczby. */
export class Pane {
  key = '';
  private binds = new Map<string, Bind>();

  constructor(readonly el: HTMLElement) {}

  set(key: string, html: () => string, force = false): void {
    // nie przebudowujemy w trakcie przeciągania suwaka ani wyboru z listy
    const busy = this.el.contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement!.tagName);
    if (force || (key !== this.key && !busy)) {
      const scroller = this.el.querySelector('.scroll') ?? this.el;
      const top = key.split('|', 2).join() === this.key.split('|', 2).join() ? scroller.scrollTop : 0;
      this.key = key;
      this.binds = current = new Map();
      this.el.innerHTML = html();
      (this.el.querySelector('.scroll') ?? this.el).scrollTop = top;
      return;
    }
    this.el.querySelectorAll<HTMLElement>('[data-b]').forEach((el) => {
      const v = String(this.binds.get(el.dataset.b!)?.() ?? '');
      if (el.textContent !== v) el.textContent = v;
    });
    this.el.querySelectorAll<HTMLElement>('[data-w]').forEach((el) => (el.style.width = String(this.binds.get(el.dataset.w!)?.() ?? '0')));
  }
}
export const left = (days: number) => (days < 30 ? `jeszcze ${many(Math.max(1, Math.ceil(days)), 'dzień', 'dni', 'dni')}` : `jeszcze ${many(Math.round(days / 30), 'miesiąc', 'miesiące', 'miesięcy')}`);
