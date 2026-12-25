// Projekty: formy, jakość i dodatki, z których firma składa własne modele aut i innych towarów. Liczby projektów są tutaj, reszta w `config.ts`.
import type { CityKind } from '../world/catalog';
import { CARS, type CarDef, type Product } from './config';

/** Cechy formy są takie same jak u auta: cena, zużycie surowca, tempo, koszt projektu i gusta miast. */
export type FormDef = CarDef;
export type Designed = 'car' | 'furniture' | 'bikes' | 'scooters' | 'mopeds' | 'toys' | 'games' | 'books' | 'tv' | 'agd' | 'fitness' | 'kayaks' | 'tents';
export type Grade = 'eco' | 'plain' | 'premium';

const form = (name: string, value: number, material: number, pace: number, design: number, text: string, taste: FormDef['taste'] = {}): FormDef => ({ name, value, material, pace, design, taste, text });
export const FORMS: Record<Designed, Record<string, FormDef>> = {
  car: CARS,
  furniture: {
    chair: form('Krzesło', 0.86, 0.8, 1.22, 9_000, 'Schodzi z linii najszybciej.', { tech: 1.2, industry: 1.1 }),
    table: form('Stół', 1, 1.05, 1.05, 12_000, 'Potrzebny w każdym domu.', { farming: 1.3, forest: 1.15 }),
    sofa: form('Sofa', 1.24, 1.05, 0.88, 20_000, 'Wygodna i droga.', { capital: 1.2, resort: 1.15, mining: 0.85 }),
    bed: form('Łóżko', 1.16, 1.1, 0.94, 17_000, 'Dla domów i hoteli.', { resort: 1.4, port: 1.1 }),
    wardrobe: form('Szafa', 1.1, 1.22, 0.98, 15_000, 'Zużywa dużo desek.', { industry: 1.2, mining: 1.2, tech: 0.85 }),
  },
  bikes: {
    city: form('Miejski', 1, 1, 1, 15_000, 'Z koszykiem i błotnikami.', { capital: 1.2, tech: 1.25 }),
    kids: form('Dziecięcy', 0.8, 0.7, 1.25, 10_000, 'Mały, z bocznymi kółkami.', { farming: 1.2, mining: 1.2 }),
    trail: form('Górski', 1.22, 1.08, 0.9, 24_000, 'Na leśne ścieżki.', { forest: 1.6, resort: 1.3, port: 0.85 }),
    electric: form('Elektryczny', 1.65, 1.25, 0.68, 48_000, 'Drogi, ale sam pomaga pedałować.', { capital: 1.3, resort: 1.35, tech: 1.2, farming: 0.6, mining: 0.6 }),
  },
  scooters: {
    kick: form('Zwykła', 0.85, 0.85, 1.2, 9_000, 'Składana, na dwóch kółkach.', { farming: 1.1, industry: 1.1 }),
    electric: form('Elektryczna', 1.5, 1.2, 0.76, 34_000, 'Najlepsza na dojazdy.', { capital: 1.35, tech: 1.4, farming: 0.6, mining: 0.7 }),
    stunt: form('Wyczynowa', 1.12, 1, 0.98, 16_000, 'Mocna, do skoków w skateparku.', { tech: 1.2, port: 1.15 }),
  },
  mopeds: {
    box: form('Dostawczy', 1.08, 1.05, 1, 28_000, 'Z kufrem na zamówienia.', { capital: 1.25, industry: 1.25, port: 1.15 }),
    retro: form('Retro', 1.25, 1.02, 0.9, 38_000, 'Krągły, jak z wakacji.', { resort: 1.5, port: 1.2, mining: 0.75 }),
    electric: form('Elektryczny', 1.5, 1.2, 0.74, 60_000, 'Cichy i nowoczesny.', { capital: 1.3, tech: 1.4, farming: 0.6 }),
  },
  toys: {
    teddy: form('Miś', 0.92, 0.7, 1.15, 7_000, 'Pluszowy klasyk.', { farming: 1.2, resort: 1.2 }),
    bricks: form('Klocki', 1.15, 1.05, 1, 16_000, 'Budują i dzieci, i dorośli.', { tech: 1.35, capital: 1.15 }),
    train: form('Kolejka', 1.3, 1.2, 0.86, 22_000, 'Z drewnianym torem.', { industry: 1.3, mining: 1.3 }),
    rocket: form('Rakieta', 1.08, 0.95, 1.02, 13_000, 'Dla małych odkrywców.', { tech: 1.25, port: 1.1 }),
  },
  games: {
    family: form('Rodzinna', 1, 1, 1, 9_000, 'Dla wszystkich przy stole.', { farming: 1.2, resort: 1.2 }),
    strategy: form('Strategiczna', 1.45, 1.3, 0.78, 24_000, 'Wielkie pudełko i długie wieczory.', { tech: 1.5, capital: 1.2, farming: 0.7 }),
    cards: form('Karciana', 0.75, 0.55, 1.35, 6_000, 'Mała i tania, w sam raz do kieszeni.', { mining: 1.2, port: 1.2 }),
    puzzle: form('Puzzle', 0.94, 0.95, 1.12, 7_000, 'Obrazek z tysiąca kawałków.', { resort: 1.35, forest: 1.2 }),
  },
  books: {
    novel: form('Powieść', 1, 1, 1.05, 8_000, 'Czytają ją wszyscy.', { capital: 1.1, resort: 1.25 }),
    crime: form('Kryminał', 0.94, 0.9, 1.18, 8_000, 'Szybko się drukuje i szybko schodzi.', { industry: 1.25, port: 1.2, mining: 1.15 }),
    kids: form('Dla dzieci', 1.12, 0.95, 1, 11_000, 'Grube kartki i dużo obrazków.', { farming: 1.3, forest: 1.2 }),
    album: form('Album', 1.55, 1.4, 0.74, 24_000, 'Ciężki i pięknie wydany.', { capital: 1.35, tech: 1.2, resort: 1.2, mining: 0.6 }),
  },
  tv: {
    small: form('Mały', 0.8, 0.8, 1.22, 25_000, 'Do kuchni i do sypialni.', { mining: 1.25, farming: 1.25 }),
    wide: form('Szeroki', 1.08, 1.02, 1, 40_000, 'Do zwykłego salonu.', { port: 1.1, industry: 1.1 }),
    cinema: form('Kinowy', 1.62, 1.35, 0.7, 85_000, 'Ekran na całą ścianę.', { capital: 1.35, tech: 1.4, resort: 1.2, mining: 0.6, farming: 0.6 }),
  },
  agd: {
    microwave: form('Kuchenka mikrofalowa', 0.82, 0.75, 1.22, 18_000, 'Mała i tania.', { tech: 1.35, port: 1.1 }),
    washer: form('Pralka', 1.04, 1.05, 1, 32_000, 'Potrzebna w każdym domu.', { industry: 1.25, mining: 1.3 }),
    fridge: form('Lodówka', 1.18, 1.18, 0.92, 38_000, 'Duża, z zamrażarką.', { farming: 1.2, capital: 1.1 }),
    coffee: form('Ekspres do kawy', 1.35, 0.9, 0.84, 42_000, 'Drobny, ale drogi.', { capital: 1.4, tech: 1.3, resort: 1.25, farming: 0.65, mining: 0.7 }),
  },
  fitness: {
    treadmill: form('Bieżnia', 1.35, 1.2, 0.82, 32_000, 'Najdroższa, dla siłowni.', { capital: 1.4, resort: 1.2 }),
    bike: form('Rower treningowy', 1.1, 1, 1, 21_000, 'Jeździ, choć stoi.', { resort: 1.35, tech: 1.15 }),
    bench: form('Ławka ze sztangą', 0.98, 1.1, 1.05, 15_000, 'Dla siłaczy.', { industry: 1.35, port: 1.2 }),
    dumbbells: form('Hantle', 0.8, 0.95, 1.25, 8_000, 'Proste i tanie.', { mining: 1.35, forest: 1.2 }),
  },
  kayaks: {
    lake: form('Jeziorowy', 0.95, 0.95, 1.1, 12_000, 'Krótki i stabilny.', { resort: 1.2, forest: 1.2 }),
    sea: form('Morski', 1.3, 1.15, 0.88, 26_000, 'Długi, na fale.', { port: 1.6, forest: 0.8 }),
    canoe: form('Kanadyjka', 1.12, 1.1, 0.96, 18_000, 'Dla dwojga i bagażu.', { forest: 1.45, resort: 1.15 }),
  },
  tents: {
    dome: form('Kopuła', 0.95, 0.9, 1.12, 10_000, 'Lekki, na dwie osoby.', { tech: 1.3, forest: 1.15 }),
    ridge: form('Dwuspadowy', 0.86, 0.85, 1.18, 8_000, 'Prosty, jak dawniej.', { forest: 1.3, farming: 1.2 }),
    family: form('Rodzinny', 1.42, 1.3, 0.82, 24_000, 'Wysoki, z przedsionkiem.', { resort: 1.4, capital: 1.2 }),
  },
};
export const DESIGNED = Object.keys(FORMS) as Designed[];
export const isDesigned = (p: Product): p is Designed => p in FORMS;

/** Jakość: droższe wykonanie wolą bogate miasta, tanie biedniejsze. */
export const GRADES: Record<Grade, { name: string; value: number; material: number; pace: number; cost: number; text: string }> = {
  eco: { name: 'Ekonomiczna', value: 0.82, material: 0.85, pace: 1.12, cost: 0.7, text: 'Taniej i szybciej. Dobra dla mniejszych miast.' },
  plain: { name: 'Zwykła', value: 1, material: 1, pace: 1, cost: 1, text: 'Dla każdego.' },
  premium: { name: 'Premium', value: 1.3, material: 1.2, pace: 0.85, cost: 1.6, text: 'Drogie materiały. Dla stolicy i uzdrowisk.' },
};
export const GRADE_IDS = Object.keys(GRADES) as Grade[];
const WEALTH: Record<CityKind, number> = { capital: 1, resort: 1, metro: 0.85, tech: 0.85, port: 0.65, industry: 0.45, forest: 0.4, mining: 0.35, farming: 0.3, town: 0.25 };

export interface PartDef {
  name: string;
  value: number;
  material: number;
}
const part = (name: string, value: number, material: number): PartDef => ({ name, value, material });
/** Dodatki: każdy podnosi cenę i zużycie surowca, a linia robi przy nich trochę wolniej. */
export const PARTS: Record<Designed, Record<string, PartDef>> = {
  car: { air: part('Klimatyzacja', 0.07, 0.03), leather: part('Skórzane fotele', 0.1, 0.04), roof: part('Szklany dach', 0.08, 0.05), safety: part('Poduszki powietrzne', 0.06, 0.02) },
  furniture: { drawers: part('Szuflady', 0.07, 0.06), soft: part('Miękkie obicie', 0.09, 0.04), carved: part('Rzeźbione zdobienia', 0.12, 0.08) },
  bikes: { lights: part('Lampki', 0.05, 0.01), rack: part('Bagażnik', 0.06, 0.04), shocks: part('Amortyzatory', 0.11, 0.07) },
  scooters: { lights: part('Świecące kółka', 0.06, 0.01), bell: part('Dzwonek i koszyk', 0.05, 0.03), wide: part('Szeroki podest', 0.08, 0.06) },
  mopeds: { screen: part('Szyba', 0.06, 0.03), box: part('Kufer', 0.07, 0.05), dash: part('Cyfrowy licznik', 0.09, 0.01) },
  toys: { sound: part('Dźwięki', 0.09, 0.02), box: part('Ozdobne pudełko', 0.05, 0.04), large: part('Duży zestaw', 0.12, 0.1) },
  games: { figures: part('Figurki', 0.13, 0.08), board: part('Składana plansza', 0.06, 0.04), dice: part('Drewniane kostki', 0.05, 0.02) },
  books: { hard: part('Twarda okładka', 0.1, 0.06), pictures: part('Kolorowe ilustracje', 0.09, 0.03), ribbon: part('Wstążka i złocenia', 0.07, 0.01) },
  tv: { smart: part('Aplikacje', 0.09, 0.01), sound: part('Lepszy dźwięk', 0.07, 0.03), slim: part('Cienka rama', 0.06, 0.02) },
  agd: { screen: part('Dotykowy panel', 0.09, 0.01), quiet: part('Cichy silnik', 0.07, 0.03), save: part('Oszczędza prąd', 0.06, 0.02) },
  fitness: { screen: part('Ekran z treningiem', 0.11, 0.02), pulse: part('Pomiar tętna', 0.06, 0.01), fold: part('Składana rama', 0.06, 0.04) },
  kayaks: { seat: part('Wygodne siedzisko', 0.06, 0.03), hatch: part('Schowek na bagaż', 0.07, 0.04), rudder: part('Ster', 0.09, 0.04) },
  tents: { porch: part('Przedsionek', 0.09, 0.07), net: part('Moskitiera', 0.05, 0.02), floor: part('Nieprzemakalna podłoga', 0.07, 0.05) },
};
export const PARTS_MAX = 2;
const PART = { cost: 0.15, pace: 0.97 };

/** Kolory do wyboru; to samo widać na ikonie, na półce i na ulicy. */
export const PAINTS = ['#c8322b', '#e07a1f', '#e8b92c', '#4f9a45', '#1b8f8a', '#2f6fc4', '#1f3f73', '#7a4aa8', '#d2628f', '#8a5a34', '#e9e6df', '#8b939c', '#2b2f36'];

export interface Draft {
  product: Designed;
  form: string;
  name: string;
  grade: Grade;
  color: string;
  parts: string[];
}
export interface Design extends Draft {
  id: string;
  /** Dzień, w którym projekt jest gotowy albo został odświeżony. */
  day: number;
  sold: number; // t
  /** Wycofany: linie już go nie robią, ale zapas się sprzedaje. */
  old?: boolean;
}
export interface Spec {
  value: number;
  material: number;
  pace: number;
}
/** Nowe auto powstaje dłużej niż nowe krzesło. */
export const designDays = (p: Designed): number => (p === 'car' ? 40 : 20);
/** Tyle modeli jednego towaru firma może mieć naraz. */
export const DESIGNS_MAX = 12;
export const NAME_MAX = 24;

/** Model, od którego każdy zaczyna: miejskie auto, a przy innych towarach zwykły, nienazwany wyrób. */
export const baseOf = (p: Product): string => (p === 'car' ? 'mini' : '');
export const firstDesigns = (): Design[] => [{ id: 'mini', product: 'car', form: 'mini', name: CARS.mini.name, grade: 'plain', color: '', parts: [], day: 0, sold: 0 }];
export const PLAIN: Spec = { value: 1, material: 1, pace: 1 };

export function specOf(d: Pick<Draft, 'product' | 'form' | 'grade' | 'parts'>): Spec {
  const f = FORMS[d.product][d.form]!;
  const g = GRADES[d.grade];
  const parts = d.parts.map((p) => PARTS[d.product][p]!);
  return {
    value: f.value * g.value * (1 + parts.reduce((a, p) => a + p.value, 0)),
    material: f.material * g.material * (1 + parts.reduce((a, p) => a + p.material, 0)),
    pace: f.pace * g.pace * PART.pace ** parts.length,
  };
}
export const draftPrice = (d: Pick<Draft, 'product' | 'form' | 'grade' | 'parts'>): number => Math.round((FORMS[d.product][d.form]!.design * GRADES[d.grade].cost * (1 + PART.cost * d.parts.length)) / 100) * 100;
/** Jak bardzo miasto lubi taką formę w takim wykonaniu; 1 = zwyczajnie. */
export function tasteOf(d: Pick<Draft, 'product' | 'form' | 'grade'>, kind: CityKind): number {
  const rich = WEALTH[kind];
  return (FORMS[d.product][d.form]!.taste[kind] ?? 1) * (d.grade === 'premium' ? 0.65 + 0.5 * rich : d.grade === 'eco' ? 1.25 - 0.4 * rich : 1);
}
export const validDraft = (d: Draft): boolean =>
  isDesigned(d.product) && Object.hasOwn(FORMS[d.product], d.form) && d.grade in GRADES && /^#[0-9a-f]{6}$/i.test(d.color) && d.parts.length <= PARTS_MAX && new Set(d.parts).size === d.parts.length && d.parts.every((p) => Object.hasOwn(PARTS[d.product], p));
/** Obrazek formy: auta mają swoje ikony jeżdżące po mapie, reszta osobne. */
export const formIcon = (p: Designed, f: string): string => (p === 'car' ? `auto_${f}` : `form_${p}_${f}`);
