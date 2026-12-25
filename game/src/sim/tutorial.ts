// Samouczek: osobny rodzaj gry, który prowadzi przez pierwszy łańcuch dostaw. Kroki sprawdzają stan gry, więc każdy można zrobić po swojemu.
import { SITES } from './config';
import { ME, type Sim } from './sim';
import type { SiteType } from '../world/catalog';

export interface Lesson {
  title: string;
  text: string;
  /** Punkt, który warto pokazać na mapie. */
  where?: (s: Sim) => string | undefined;
  done: (s: Sim) => boolean;
}

const own = (s: Sim, type: SiteType): string[] => s.sitesOf(ME).filter((p) => p.type === type).map((p) => p.id);
const shops = (s: Sim): string[] => s.sitesOf(ME).filter((p) => SITES[p.type as SiteType].pull && s.def(p.id).accepts.includes('milk')).map((p) => p.id);
const drives = (s: Sim, from: string[], to: string[]): boolean => s.state.vehicles.some((v) => v.owner === ME && from.includes(v.from) && to.includes(v.to));
/** Wolne punkty danego rodzaju, od najbliższego. */
const free = (s: Sim, type: SiteType, near: string | null): string[] =>
  s.map.places.filter((p) => p.type === type && s.site(p.id).owner < 0 && s.isOpen(p.id)).map((p) => p.id).sort((a, b) => (near ? s.far(near, a) - s.far(near, b) : 0));
const within = (s: Sim, from: string[], to: string): boolean => from.some((id) => s.inReach(id, to));
/** Farma mleczna, z której da się zbudować cały łańcuch: centrum w jej zasięgu i mały sklep w zasięgu centrum. */
function dairy(s: Sim): string | undefined {
  const [farms, hubs, kiosks] = [free(s, 'dairy', s.me.hq), free(s, 'packer', null), free(s, 'kiosk', null)];
  return farms.find((d) => hubs.some((h) => s.inReach(d, h) && kiosks.some((k) => s.inReach(h, k)))) ?? farms[0];
}
const hub = (s: Sim) => own(s, 'packer').find((h) => within(s, own(s, 'dairy'), h)) ?? own(s, 'packer')[0];
const kiosk = (s: Sim) => free(s, 'kiosk', hub(s) ?? s.me.hq).find((k) => within(s, own(s, 'packer'), k));

export const LESSONS: Lesson[] = [
  { title: 'Kup farmę mleczną', text: 'Wszystko zaczyna się od surowca. Kliknij farmę na mapie i wybierz „Kup”.', where: dairy, done: (s) => own(s, 'dairy').length > 0 },
  {
    title: 'Kup centrum logistyczne', text: 'Mleko z farmy trzeba zapakować. Centrum musi leżeć w zasięgu farmy: po kliknięciu farmy punkty, do których dowiezie, świecą w kolorze Twojej firmy.',
    where: (s) => free(s, 'packer', own(s, 'dairy')[0] ?? null).find((h) => within(s, own(s, 'dairy'), h) && free(s, 'kiosk', null).some((k) => s.inReach(h, k))) ?? free(s, 'packer', own(s, 'dairy')[0] ?? null)[0],
    done: (s) => own(s, 'packer').some((h) => within(s, own(s, 'dairy'), h)),
  },
  { title: 'Wyślij pierwsze auto', text: 'Otwórz farmę i znajdź „Wyślij towar”. Wybierz centrum logistyczne, potem auto, i kup je. Będzie jeździć samo, w kółko.', where: (s) => own(s, 'dairy')[0], done: (s) => drives(s, own(s, 'dairy'), own(s, 'packer')) },
  { title: 'Kup mały sklep', text: 'Teraz potrzebny jest ktoś, kto mleko sprzeda. Wybierz sklep w zasięgu centrum.', where: kiosk, done: (s) => shops(s).some((k) => within(s, own(s, 'packer'), k)) },
  { title: 'Dowieź towar do sklepu', text: 'Otwórz centrum logistyczne i wyślij stamtąd auto do sklepu. Zostaw „Wszystko, czego tam brakuje”, a kierowca sam zdecyduje, co zabrać.', where: hub, done: (s) => drives(s, own(s, 'packer'), shops(s)) },
  { title: 'Poczekaj na pierwszą sprzedaż', text: 'Przyspiesz czas przyciskami u góry. Gdy coś stanie, nad budynkiem pojawi się wykrzyknik, a w jego panelu przeczytasz dlaczego.', where: (s) => shops(s)[0], done: (s) => s.me.sold.milk > 0 },
  { title: 'Urządź sklep', text: 'Kliknij sklep i „Wejdź do środka”. Dostaw cokolwiek: roślinę, półkę albo regał na zapleczu. Więcej półek to więcej klientów, a regały powiększają zapas.', where: (s) => shops(s)[0], done: (s) => shops(s).some((id) => s.site(id).room) },
  {
    title: 'Drugi sklep', text: 'Kup drugi sklep i wyślij do niego osobne auto z centrum. Trasę auta zmienisz w jego panelu, a „Przekieruj dostawców tutaj” w panelu sklepu przejmuje auta innego punktu.',
    where: kiosk, done: (s) => shops(s).filter((id) => drives(s, own(s, 'packer'), [id])).length > 1,
  },
  { title: 'Rozbuduj punkt', text: 'Wyższy poziom daje większą wydajność, dalszy zasięg dostaw i jednego pracownika więcej. Kliknij swój punkt i wybierz „Rozbuduj”.', where: (s) => shops(s)[0], done: (s) => s.sitesOf(ME).some((p) => s.site(p.id).level > 1 || !!s.site(p.id).build) },
  {
    title: 'Farma z wyborem uprawy', text: 'Kup zwykłą farmę i ustaw na polu warzywa albo ziemniaki. Też jadą do centrum, a potem do tych samych sklepów. Tak samo wybierasz linie w fabrykach.',
    where: (s) => own(s, 'farm')[0] ?? free(s, 'farm', hub(s) ?? s.me.hq)[0], done: (s) => own(s, 'farm').some((id) => s.def(id).recipes!.slice(0, s.site(id).level).some((r) => r.out === 'veg' || r.out === 'potato')),
  },
];

/** Przechodzi do następnego kroku, gdy obecny jest zrobiony; zwraca krok do pokazania. */
export function lesson(s: Sim): Lesson | null {
  const { state } = s;
  while (state.lesson !== null && LESSONS[state.lesson]?.done(s)) state.lesson++;
  return state.lesson === null ? null : (LESSONS[state.lesson] ?? null);
}
