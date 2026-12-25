// Wnętrza punktów: co stoi w środku i co z tego wynika dla sprzedaży i produkcji. Pole ma 1 m, tylny narożnik to (0, 0).
import { isService, type Retailer, type SiteType, type Works } from '../world/catalog';
import { UNITS, type Retail, type Trade } from './config';

export type Machine = 'milking' | 'packline' | 'oven' | 'saw' | 'bench' | 'cart' | 'furnace' | 'press' | 'pump' | 'reactor' | 'line' | 'robot' | 'papermaker' | 'offset' | 'stove' | 'laundry' | 'filler' | 'kiln' | 'pen' | 'cutter' | 'smoker' | 'loom' | 'sewing';
export type Decor = 'feeder' | 'plant' | 'poster' | 'lounge' | 'vending' | 'trolleys';
export type ItemKind = Retail | Machine | Decor | 'checkout' | 'rack' | 'pallet' | 'slab';
export type Turn = 0 | 1 | 2 | 3;
export interface Item {
  kind: ItemKind;
  x: number;
  y: number;
  /** Przód patrzy na: 0 = +y, 1 = +x, 2 = -y, 3 = -x. */
  turn: Turn;
}
export type FloorStyle = 'tiles' | 'firm' | 'wood' | 'stone' | 'concrete' | 'dirt' | 'cobble';
export type WallStyle = 'plaster' | 'firm' | 'wood' | 'brick' | 'steel';
export interface Room {
  w: number;
  d: number;
  floor: FloorStyle;
  wall: WallStyle;
  items: Item[];
  /** Sklep z zapleczem: od której kolumny jest przejście w ściance (dwa pola). */
  gap?: number;
}
export interface ItemDef {
  name: string;
  w: number; // przy ustawieniu 0
  d: number;
  price: number;
  /** Ilu ludzi potrzebuje. */
  crew: number;
  /** O ile przyjemniej jest w środku. */
  charm: number;
  text: string;
}

const shelf = (name: string, w: number, d: number, price: number, text: string): ItemDef => ({ name, w, d, price, crew: 1 / 5, charm: 0, text });
const machine = (name: string, w: number, d: number, price: number, crew: number, text: string): ItemDef => ({ name, w, d, price, crew, charm: 0, text });
const decor = (name: string, w: number, d: number, price: number, charm: number, text: string): ItemDef => ({ name, w, d, price, crew: 0, charm, text });
export const ITEMS: Record<ItemKind, ItemDef> = {
  bread: shelf('Regał z pieczywem', 2, 1, 2500, 'Więcej półek z chlebem, więcej klientów po chleb.'),
  milk: shelf('Lodówka z nabiałem', 2, 1, 4500, 'Bez lodówki nie sprzedasz mleka.'),
  spuds: shelf('Palety z ziemniakami', 2, 1, 1800, 'Ziemniaki w siatkach i workach, prosto z palety.'),
  greens: shelf('Stoisko z warzywami', 2, 1, 2800, 'Skrzynki świeżych warzyw pod daszkiem.'),
  soap: shelf('Regał z chemią', 2, 1, 2600, 'Płyny, proszki i papier.'),
  toys: shelf('Regał z zabawkami', 2, 1, 3000, 'Klocki, misie i kolejki przyciągają dzieci.'),
  bikes: shelf('Stojak z rowerami', 2, 1, 3200, 'Rowery w kilku kolorach.'),
  agd: shelf('Ekspozycja AGD', 2, 1, 4500, 'Pralki, lodówki i kuchenki.'),
  furniture: shelf('Ekspozycja mebli', 3, 2, 6000, 'Sofa i stolik, na których można usiąść.'),
  tools: shelf('Ściana z narzędziami', 2, 1, 3500, 'Młotki, klucze i skrzynki.'),
  tv: shelf('Regał z telewizorami', 2, 1, 5000, 'Włączone ekrany przyciągają wzrok.'),
  car: shelf('Podest z samochodem', 5, 3, 15_000, 'Nowy model w kolorze firmy.'),
  books: shelf('Regał z książkami', 2, 1, 2600, 'Powieści, kryminały i albumy.'),
  games: shelf('Regał z grami', 2, 1, 2800, 'Planszówki, karty i puzzle.'),
  notes: shelf('Regał z papierem', 2, 1, 2200, 'Zeszyty, notesy i przybory.'),
  scooters: shelf('Stojak z hulajnogami', 2, 1, 3000, 'Hulajnogi w rzędzie, od małych po elektryczne.'),
  mopeds: shelf('Podest ze skuterem', 3, 2, 7000, 'Skuter, na którym można usiąść.'),
  fitness: shelf('Ekspozycja siłowni', 3, 2, 6500, 'Bieżnia i ciężary do wypróbowania.'),
  kayaks: shelf('Stojak z kajakami', 4, 1, 4200, 'Kajaki jeden nad drugim.'),
  tents: shelf('Rozłożony namiot', 3, 2, 3800, 'Można wejść i sprawdzić, czy wygodny.'),
  chips: shelf('Regał z chipsami', 2, 1, 2300, 'Duże torby na dole, tuby na górze.'),
  drinks: shelf('Regał z napojami', 2, 1, 2300, 'Butelki, puszki i soki.'),
  sweets: shelf('Regał ze słodyczami', 2, 1, 2500, 'Czekolady i cukierki na wagę.'),
  cosmetics: shelf('Regał z kosmetykami', 2, 1, 3400, 'Podświetlona półka z kremami i perfumami.'),
  tiles: shelf('Ekspozycja płytek', 3, 1, 3000, 'Plansze z wzorami i paczki gotowe do zabrania.'),
  planks: shelf('Ekspozycja podłóg', 3, 1, 3000, 'Próbki drewna i paczki desek.'),
  roofing: shelf('Ekspozycja dachówki', 3, 1, 3200, 'Kawałek prawdziwego dachu i palety dachówki.'),
  meat: shelf('Lada z mięsem', 2, 1, 3600, 'Chłodzona witryna ze stekami, schabem i mielonym.'),
  ham: shelf('Lada z wędlinami', 2, 1, 3200, 'Szynki pod szkłem, a nad nimi kiełbasy na hakach.'),
  clothes: shelf('Stojak z ubraniami', 2, 1, 2800, 'Koszule, kurtki i sukienki na wieszakach.'),
  shoes: shelf('Regał z butami', 2, 1, 2900, 'Pary na podświetlonych półkach i pudełka na dole.'),
  meal: shelf('Stolik dla gości', 2, 2, 2400, 'Więcej stolików, więcej posiłków dziennie.'),
  stay: shelf('Pokój hotelowy', 3, 3, 16_000, 'Łóżko, szafka i lampka. Więcej pokoi, więcej gości.'),
  checkout: { name: 'Kasa', w: 2, d: 1, price: 3000, crew: 1, charm: 0, text: 'Jedna wystarcza na sześć stoisk. Kas bez kasjera klienci używają sami. Z tyłu zostaw miejsce dla kasjera.' },
  rack: { name: 'Regał magazynowy', w: 2, d: 1, price: 2000, crew: 0, charm: 0, text: 'Magazyn większy o 20 t na każdy towar. W sklepie stoi na zapleczu.' },
  slab: { name: 'Płyta magazynowa', w: 3, d: 3, price: 2000, crew: 0, charm: 0, text: 'Tu trafiają skrzynie i snopki z pól. Magazyn większy o 20 t na każdy towar.' },
  pallet: { name: 'Paleta z towarem', w: 1, d: 1, price: 700, crew: 0, charm: 0, text: 'Zajmuje mało miejsca. Magazyn większy o 5 t na każdy towar.' },
  milking: machine('Stanowisko udojowe', 3, 3, 16_000, 1, 'Dwie krowy przy żłobie i dojarka.'),
  packline: machine('Linia pakująca', 4, 2, 14_000, 1, 'Pakuje towar w kartony i worki.'),
  oven: machine('Piec piekarski', 3, 2, 15_000, 1, 'Piecze chleb przez cały dzień.'),
  saw: machine('Trak', 4, 2, 13_000, 2, 'Tnie kłody na deski.'),
  bench: machine('Stół montażowy', 2, 2, 14_000, 1, 'Stolarz składa na nim meble.'),
  cart: machine('Wagonik z urobkiem', 3, 2, 15_000, 1, 'Wywozi urobek na powierzchnię.'),
  furnace: machine('Piec hutniczy', 3, 3, 45_000, 2, 'Wytapia stal.'),
  press: machine('Prasa', 2, 2, 26_000, 1, 'Tłoczy narzędzia z blachy.'),
  pump: machine('Pompa ropy', 3, 2, 28_000, 1, 'Pompuje ropę do zbiornika.'),
  reactor: machine('Reaktor chemiczny', 3, 2, 36_000, 2, 'Zamienia ropę w plastik.'),
  line: machine('Taśma montażowa', 4, 2, 45_000, 2, 'Składa telewizory.'),
  robot: machine('Robot spawalniczy', 5, 4, 90_000, 3, 'Składa karoserie.'),
  papermaker: machine('Maszyna papiernicza', 5, 3, 34_000, 2, 'Zamienia masę drzewną w wielkie role papieru.'),
  offset: machine('Maszyna drukarska', 4, 2, 38_000, 2, 'Drukuje arkusz za arkuszem.'),
  filler: machine('Linia spożywcza', 5, 2, 30_000, 2, 'Smaży, rozlewa i pakuje.'),
  kiln: machine('Piec tunelowy', 5, 2, 36_000, 2, 'Wypala płytki i dachówkę, suszy deski.'),
  pen: machine('Kojec z paśnikiem', 3, 3, 12_000, 1, 'Ściółka, poidło i pasza dla części stada.'),
  cutter: machine('Linia rozbioru', 4, 2, 24_000, 2, 'Tusze jadą na hakach, a rzeźnicy kroją je na stole.'),
  smoker: machine('Wędzarnia', 2, 2, 22_000, 1, 'Szynki i kiełbasy dojrzewają w dymie.'),
  loom: machine('Krosno', 4, 2, 24_000, 2, 'Przędza na szpulach, a z przodu gotowy materiał.'),
  sewing: machine('Stanowisko szycia', 2, 2, 21_000, 1, 'Maszyna do szycia, manekin i sterta materiału.'),
  stove: machine('Kuchnia z okapem', 3, 2, 12_000, 1, 'Kucharz gotuje na niej posiłki.'),
  laundry: machine('Pralnia', 3, 1, 11_000, 1, 'Pierze pościel, żeby pokoje były gotowe na czas.'),
  feeder: decor('Karmidło', 3, 1, 1800, 0.05, 'Siano pod daszkiem. Najedzone zwierzęta rosną szybciej i dają więcej mleka.'),
  plant: decor('Roślina', 1, 1, 300, 0.015, 'Trochę zieleni.'),
  poster: decor('Stojak reklamowy', 1, 1, 600, 0.02, 'Promocja tygodnia.'),
  vending: decor('Automat z napojami', 1, 1, 3000, 0.035, 'Coś zimnego dla klientów i załogi.'),
  trolleys: decor('Wózki sklepowe', 2, 1, 900, 0.02, 'Klient z wózkiem kupuje wygodniej.'),
  lounge: decor('Kącik wypoczynkowy', 2, 1, 2200, 0.045, 'Fotele, na których można odpocząć.'),
};
export const FLOORS: Record<FloorStyle, { name: string; price: number; charm: number }> = {
  dirt: { name: 'Ubita ziemia', price: 10, charm: 0 },
  cobble: { name: 'Bruk', price: 110, charm: 0.03 },
  concrete: { name: 'Beton', price: 20, charm: 0 },
  tiles: { name: 'Płytki', price: 60, charm: 0.01 },
  wood: { name: 'Deski', price: 90, charm: 0.025 },
  stone: { name: 'Kamień', price: 140, charm: 0.035 },
  firm: { name: 'W kolorze firmy', price: 160, charm: 0.045 },
};
export const WALLS: Record<WallStyle, { name: string; price: number; charm: number }> = {
  steel: { name: 'Blacha', price: 40, charm: 0 },
  brick: { name: 'Cegła', price: 80, charm: 0.01 },
  plaster: { name: 'Tynk', price: 90, charm: 0.01 },
  wood: { name: 'Drewno', price: 150, charm: 0.025 },
  firm: { name: 'W kolorze firmy', price: 190, charm: 0.045 },
};
export const CHARM_MAX = 0.3;
export const RACK_STORE = 20;
const PALLET = 0.25; // paleta mieści tyle regału
export const WAGE = 3000; // zwykła pensja miesięczna
export const WAGE_RANGE = [2000, 5000] as const;

const RETAIL_KINDS: readonly string[] = ['bread', 'milk', 'spuds', 'greens', 'soap', 'furniture', 'toys', 'tools', 'bikes', 'tv', 'agd', 'car', 'books', 'games', 'notes', 'scooters', 'mopeds', 'fitness', 'kayaks', 'tents', 'chips', 'drinks', 'sweets', 'cosmetics', 'tiles', 'planks', 'roofing', 'meat', 'ham', 'clothes', 'shoes', 'meal', 'stay'];
export const isShelf = (k: ItemKind): k is Retail => RETAIL_KINDS.includes(k);
export const isDecor = (k: ItemKind): k is Decor => ITEMS[k].charm > 0;
export const isStore = (k: ItemKind): boolean => k === 'rack' || k === 'pallet' || k === 'slab';
export const isMachine = (k: ItemKind): k is Machine => !isShelf(k) && !isDecor(k) && !isStore(k) && k !== 'checkout';

export type Shop = Retailer;
/** Farma nie ma maszyn do ustawiania: ciągnik należy do pola. */
export const MACHINES: Record<Exclude<Works, 'farm'>, Machine> = {
  dairy: 'milking', mill: 'oven', packer: 'packline', sawmill: 'saw', furniture: 'bench', coal: 'cart', iron: 'cart', steel: 'furnace',
  tools: 'press', oil: 'pump', chem: 'reactor', electro: 'line', carplant: 'robot', papermill: 'papermaker', printer: 'offset', sportworks: 'line', snackworks: 'filler', buildhall: 'kiln', ranch: 'pen', abattoir: 'cutter', meatworks: 'smoker', textile: 'loom', garment: 'sewing', restaurant: 'stove', hotel: 'laundry',
};

/** Co stoi w środku od początku i co przybywa z każdą rozbudową, która poszerza salę. */
type Spot = [kind: ItemKind, x: number, y: number, turn?: Turn];
interface Plan {
  size: [number, number];
  look: [FloorStyle, WallStyle];
  /** Sama nazwa: miejsce znajdzie się samo. Z położeniem: sklep urządzony ręcznie. */
  items: (ItemKind | Spot)[];
  more: number;
  /** Położenia liczone od początku dobudowanej części. */
  next: (ItemKind | Spot)[];
  /** Sklep: przejście na zaplecze, które leży za salą. Położenia w planie liczy się bez zaplecza. */
  gap?: number;
}
/** Zaplecze sklepu: regały pod ścianą, przejście, palety i ścianka działowa w ostatnim rzędzie. */
export const BACK = 4;
/** Zaczynają nowy odcinek zaplecza: dwa regały i dwie palety na początek, z każdą rozbudową jeszcze jeden regał. */
const STOCK: Spot[] = [['rack', 0, 0], ['rack', 2, 0], ['pallet', 1, 2, 2], ['pallet', 2, 2, 2]];
const MORE: Spot[] = [['rack', 0, 0]];
/** Hala magazynowa sięga od tylnej ściany do tej linii, a przed nią stoją maszyny. */
export const STORE_DEPTH = 5;
/**
 * Zakład: każdy poziom to para hal, z tyłu magazyn, z przodu produkcja jednej linii.
 * Kolejna para ma tę samą szerokość i to samo wyposażenie; `at` to położenia maszyn od początku pary.
 */
function works(kind: Machine, look: Plan['look'], at: [number, number][], w = 9, d = 12): Plan {
  const racks = Array.from({ length: (w - 1) >> 1 }, (_, k): Spot => ['rack', k * 2, 0]);
  const pallets = Array.from({ length: w - 2 }, (_, k) => k + 1).filter((x) => x % 3).map((x): Spot => ['pallet', x, 3]);
  // gotowy towar czeka na ciężarówkę przy przedniej krawędzi
  const ready = [w - 3, w - 2].map((x): Spot => ['pallet', x, d - 1, 2]);
  const items = [...racks, ...pallets, ...ready, ...at.map(([x, y]): Spot => [kind, x, y])];
  return { size: [w, d], look, items, more: w, next: items };
}
const ROW = STORE_DEPTH + 1;
/** Zakład, w którym ludzie kupują na miejscu: przed maszynami stoją ekspozycje i kasa. */
function market(kind: Machine, look: Plan['look'], at: [number, number][], w: number, d: number): Plan {
  const base = works(kind, look, at, w, d);
  const hall: Spot[] = [['tiles', 1, ROW + 5], ['planks', 5, ROW + 5], ['roofing', 9, ROW + 5], ['checkout', 5, d - 3], ['plant', w - 1, ROW + 3]];
  const items = [...base.items, ...hall];
  return { ...base, items, next: items };
}
/** Duży lokal: regały pod ścianą, wyspy na środku, a z przodu kasy i wejście na całą szerokość. */
function anchor(look: Plan['look'], back: Retail[], isles: Retail[]): Plan {
  let x = 2;
  const middle = isles.map((k): Spot => {
    const at: Spot = [k, x, 3];
    x += k === 'furniture' ? 4 : 3;
    return at;
  });
  return {
    size: [18, 8], look, more: 4, gap: 14,
    items: [
      ...back.map((k, i): Spot => [k, i * 2 + (i > 2 ? 1 : 0), 0]), ['plant', 17, 0], ...middle, ...STOCK, ['rack', 4, 0], ['rack', 6, 0],
      ['checkout', 6, 6], ['checkout', 10, 6], ['trolleys', 2, 7], ['poster', 14, 7], ['plant', 17, 7],
    ],
    next: [...new Set([back[0]!, back[3]!, isles[0]!]), ['checkout', 1, 6], ...MORE],
  };
}
/** Wnętrze zależy od rodzaju punktu, a w lokalu centrum handlowego także od branży. */
export type Fit = Works | Exclude<Retailer, 'unit' | 'anchor'> | `unit:${Exclude<Trade, 'all'>}` | `anchor:${Trade}`;
const PLANS: Record<Fit, Plan> = {
  kiosk: {
    size: [8, 6], look: ['tiles', 'plaster'], more: 5, gap: 6,
    items: [['bread', 0, 0], ['milk', 2, 0], ['greens', 4, 0], ['drinks', 1, 2], ['checkout', 4, 3], ['plant', 7, 2], ['poster', 7, 5], ...STOCK],
    next: [['bread', 0, 0], ['drinks', 2, 0], ['checkout', 1, 3], ...MORE],
  },
  supermarket: {
    size: [14, 10], look: ['tiles', 'plaster'], more: 5, gap: 10,
    items: [
      ['milk', 0, 0], ['meat', 2, 0], ['ham', 5, 0], ['bread', 7, 0], ['plant', 13, 0], ...STOCK, ['rack', 4, 0],
      ['greens', 0, 2, 1], ['spuds', 0, 4, 1],
      ['soap', 3, 3], ['cosmetics', 5, 3], ['tools', 8, 3], ['sweets', 10, 3],
      ['milk', 3, 5], ['bread', 5, 5], ['chips', 8, 5], ['drinks', 10, 5],
      ['checkout', 4, 7], ['checkout', 7, 7], ['checkout', 10, 7],
      ['trolleys', 2, 9], ['poster', 6, 9], ['plant', 13, 9], ['vending', 13, 5],
    ],
    next: [['milk', 0, 0], ['drinks', 2, 0], ['soap', 0, 3], ['sweets', 2, 3], ['greens', 0, 5], ['chips', 2, 5], ['checkout', 0, 7], ['plant', 4, 9], ...MORE],
  },
  store: {
    size: [17, 11], look: ['wood', 'plaster'], more: 5, gap: 13,
    items: [
      ['milk', 0, 0], ['bread', 2, 0], ['tv', 5, 0], ['tv', 7, 0], ['agd', 9, 0], ['agd', 11, 0], ['plant', 16, 0], ...STOCK, ['rack', 4, 0], ['rack', 6, 0],
      ['greens', 0, 2, 1], ['spuds', 0, 4, 1],
      ['soap', 3, 3], ['tools', 5, 3], ['toys', 8, 3], ['cosmetics', 10, 3], ['bikes', 13, 3],
      ['furniture', 3, 5], ['clothes', 7, 5], ['shoes', 9, 5], ['sweets', 12, 5], ['lounge', 14, 6, 3],
      ['checkout', 4, 8], ['checkout', 8, 8], ['checkout', 12, 8],
      ['trolleys', 2, 10], ['poster', 7, 10], ['plant', 0, 7], ['plant', 16, 10], ['vending', 16, 4],
    ],
    next: [['tv', 0, 0], ['clothes', 2, 0], ['toys', 0, 3], ['tools', 2, 3], ['furniture', 0, 5], ['checkout', 1, 8], ['plant', 4, 10], ...MORE],
  },
  'unit:food': {
    size: [9, 7], look: ['tiles', 'plaster'], more: 3, gap: 6,
    items: [['milk', 0, 0], ['bread', 2, 0], ['drinks', 4, 0], ['greens', 2, 3], ['spuds', 4, 3], ['sweets', 2, 5], ['checkout', 6, 5], ['plant', 8, 0], ...STOCK],
    next: ['bread', 'drinks', ['checkout', 0, 5], ...MORE],
  },
  'unit:electro': {
    size: [9, 7], look: ['stone', 'plaster'], more: 3, gap: 6,
    items: [['tv', 0, 0], ['tv', 2, 0], ['agd', 4, 0], ['agd', 3, 3], ['tv', 5, 3], ['checkout', 6, 5], ['plant', 8, 0], ['poster', 3, 6], ...STOCK],
    next: ['tv', 'agd', ['checkout', 0, 5], ...MORE],
  },
  'unit:home': {
    size: [9, 7], look: ['wood', 'plaster'], more: 3, gap: 6,
    items: [['tools', 0, 0], ['tools', 2, 0], ['furniture', 2, 2], ['furniture', 6, 2], ['checkout', 6, 5], ['plant', 8, 0], ['poster', 3, 6], ...STOCK],
    next: [['tools', 0, 0], ['furniture', 0, 2], ['checkout', 0, 5], ...MORE],
  },
  'unit:play': {
    size: [9, 7], look: ['wood', 'firm'], more: 3, gap: 6,
    items: [['toys', 0, 0], ['toys', 2, 0], ['toys', 4, 0], ['bikes', 2, 3], ['bikes', 5, 3], ['checkout', 6, 5], ['plant', 8, 0], ['poster', 3, 6], ...STOCK],
    next: ['toys', 'bikes', ['checkout', 0, 5], ...MORE],
  },
  'unit:drug': {
    size: [9, 7], look: ['tiles', 'firm'], more: 3, gap: 6,
    items: [['soap', 0, 0], ['soap', 2, 0], ['cosmetics', 4, 0], ['soap', 2, 3], ['cosmetics', 4, 3], ['checkout', 6, 5], ['plant', 8, 0], ['poster', 3, 6], ...STOCK],
    next: ['soap', 'cosmetics', ['checkout', 0, 5], ...MORE],
  },
  'unit:books': {
    size: [9, 7], look: ['wood', 'firm'], more: 3, gap: 6,
    items: [['books', 0, 0], ['books', 2, 0], ['notes', 4, 0], ['games', 2, 3], ['books', 4, 3], ['checkout', 6, 5], ['plant', 8, 0], ['poster', 3, 6], ...STOCK],
    next: ['books', 'games', ['checkout', 0, 5], ...MORE],
  },
  'unit:wear': {
    size: [9, 7], look: ['wood', 'plaster'], more: 3, gap: 6,
    items: [['clothes', 0, 0], ['clothes', 2, 0], ['shoes', 4, 0], ['clothes', 2, 3], ['shoes', 4, 3], ['checkout', 6, 5], ['plant', 8, 0], ['poster', 3, 6], ...STOCK],
    next: ['clothes', 'shoes', ['checkout', 0, 5], ...MORE],
  },
  'unit:deli': {
    size: [9, 7], look: ['tiles', 'firm'], more: 3, gap: 6,
    items: [['meat', 0, 0], ['meat', 2, 0], ['ham', 4, 0], ['ham', 2, 3], ['meat', 4, 3], ['checkout', 6, 5], ['plant', 8, 0], ['poster', 3, 6], ...STOCK],
    next: ['meat', 'ham', ['checkout', 0, 5], ...MORE],
  },
  'anchor:food': anchor(['tiles', 'plaster'], ['milk', 'drinks', 'bread', 'greens', 'sweets'], ['bread', 'greens', 'spuds', 'drinks']),
  'anchor:electro': anchor(['stone', 'plaster'], ['tv', 'tv', 'tv', 'agd', 'agd', 'agd'], ['tv', 'agd', 'tv', 'agd']),
  'anchor:home': anchor(['wood', 'plaster'], ['tools', 'tools', 'tools', 'tools', 'tools', 'tools'], ['furniture', 'furniture', 'furniture']),
  'anchor:play': anchor(['wood', 'firm'], ['toys', 'toys', 'toys', 'bikes', 'bikes', 'bikes'], ['toys', 'bikes', 'toys', 'bikes']),
  'anchor:drug': anchor(['tiles', 'firm'], ['soap', 'soap', 'soap', 'cosmetics', 'cosmetics', 'cosmetics'], ['soap', 'cosmetics', 'soap', 'cosmetics']),
  'anchor:books': anchor(['wood', 'firm'], ['books', 'books', 'books', 'notes', 'notes', 'games'], ['games', 'books', 'notes', 'books']),
  'anchor:wear': anchor(['wood', 'plaster'], ['clothes', 'clothes', 'clothes', 'shoes', 'shoes', 'shoes'], ['clothes', 'shoes', 'clothes', 'clothes']),
  'anchor:deli': anchor(['tiles', 'firm'], ['meat', 'meat', 'meat', 'ham', 'ham', 'ham'], ['ham', 'meat', 'ham', 'meat']),
  'anchor:all': anchor(['stone', 'plaster'], ['milk', 'bread', 'greens', 'tv', 'agd', 'soap'], ['spuds', 'tools', 'toys', 'bikes', 'furniture']),
  carshop: {
    size: [18, 12], look: ['stone', 'firm'], more: 7,
    items: [
      ['car', 1, 1], ['car', 8, 1], ['car', 12, 6], ['checkout', 8, 6], ['lounge', 15, 3], ['lounge', 2, 6, 2], ['plant', 6, 0],
      ['plant', 0, 0], ['plant', 14, 0], ['plant', 17, 11], ['plant', 1, 6], ['vending', 17, 0],
    ],
    next: [['car', 1, 1], ['checkout', 2, 6], ['plant', 0, 0], ['plant', 6, 11]],
  },
  bookshop: {
    size: [12, 10], look: ['wood', 'firm'], more: 5, gap: 10,
    items: [
      ['books', 0, 0], ['books', 2, 0], ['books', 4, 0], ['notes', 6, 0], ['notes', 8, 0], ...STOCK, ['rack', 4, 0],
      ['books', 0, 2, 1], ['games', 3, 3], ['games', 5, 3], ['notes', 8, 3], ['books', 3, 5], ['books', 5, 5], ['games', 8, 5],
      ['checkout', 4, 8], ['checkout', 8, 8], ['lounge', 11, 5, 3], ['plant', 0, 5], ['plant', 11, 9], ['poster', 2, 9],
    ],
    next: [['books', 0, 0], ['notes', 2, 0], ['games', 0, 3], ['books', 2, 3], ['games', 0, 5], ['checkout', 1, 8], ['plant', 4, 9], ...MORE],
  },
  toyshop: {
    size: [12, 10], look: ['tiles', 'firm'], more: 5, gap: 10,
    items: [
      ['toys', 0, 0], ['toys', 2, 0], ['toys', 4, 0], ['bikes', 6, 0], ['bikes', 8, 0], ...STOCK, ['rack', 4, 0],
      ['toys', 0, 2, 1], ['toys', 3, 3], ['toys', 5, 3], ['games', 8, 3], ['games', 3, 5], ['games', 5, 5], ['bikes', 8, 5],
      ['checkout', 4, 8], ['checkout', 8, 8], ['plant', 0, 5], ['plant', 11, 9], ['poster', 2, 9], ['vending', 11, 5],
    ],
    next: [['toys', 0, 0], ['bikes', 2, 0], ['games', 0, 3], ['toys', 2, 3], ['games', 0, 5], ['checkout', 1, 8], ['plant', 4, 9], ...MORE],
  },
  sportshop: {
    size: [18, 13], look: ['stone', 'firm'], more: 7, gap: 8,
    items: [
      ['bikes', 0, 0], ['bikes', 2, 0], ['scooters', 4, 0], ['scooters', 6, 0], ...STOCK, ['rack', 4, 0], ['rack', 6, 0], ['kayaks', 11, 0], ['plant', 17, 0],
      ['fitness', 3, 3], ['fitness', 7, 3], ['mopeds', 11, 3], ['tents', 3, 7], ['tents', 7, 7], ['mopeds', 11, 7],
      ['checkout', 5, 11], ['checkout', 10, 11], ['lounge', 17, 4, 3], ['plant', 0, 5], ['plant', 17, 12], ['poster', 2, 12], ['vending', 17, 8],
    ],
    next: [['kayaks', 0, 0], ['bikes', 4, 0], ['fitness', 0, 3], ['mopeds', 4, 3], ['tents', 0, 7], ['scooters', 4, 7], ['checkout', 2, 11], ['plant', 6, 12], ...MORE],
  },
  buildstore: {
    size: [15, 12], look: ['concrete', 'firm'], more: 7, gap: 12,
    items: [
      ['tiles', 0, 0], ['tiles', 3, 0], ['tools', 6, 0], ['tools', 8, 0], ...STOCK, ['rack', 4, 0], ['rack', 6, 0], ['plant', 14, 0],
      ['planks', 2, 3], ['planks', 5, 3], ['tiles', 9, 3], ['roofing', 2, 6], ['roofing', 5, 6], ['tools', 9, 6],
      ['checkout', 4, 9], ['checkout', 8, 9], ['trolleys', 2, 11], ['poster', 7, 11], ['plant', 14, 11], ['vending', 14, 5],
    ],
    next: [['planks', 0, 0], ['tools', 3, 0], ['tiles', 0, 3], ['roofing', 3, 3], ['planks', 0, 6], ['tiles', 3, 6], ['checkout', 2, 9], ['plant', 6, 11], ...MORE],
  },
  butcher: {
    size: [10, 8], look: ['tiles', 'firm'], more: 4, gap: 8,
    items: [
      ['meat', 0, 0], ['meat', 2, 0], ['ham', 4, 0], ['ham', 6, 0], ...STOCK, ['rack', 4, 0], ['meat', 2, 3], ['ham', 4, 3],
      ['checkout', 5, 6], ['plant', 9, 3], ['plant', 9, 7], ['poster', 2, 7],
    ],
    next: [['meat', 0, 0], ['ham', 0, 3], ['checkout', 0, 6], ['plant', 3, 7], ...MORE],
  },
  fashion: {
    size: [13, 10], look: ['wood', 'plaster'], more: 5, gap: 10,
    items: [
      ['clothes', 0, 0], ['clothes', 2, 0], ['clothes', 4, 0], ['shoes', 6, 0], ['shoes', 8, 0], ...STOCK, ['rack', 4, 0], ['plant', 12, 0],
      ['clothes', 0, 2, 1], ['clothes', 3, 3], ['clothes', 5, 3], ['shoes', 8, 3], ['shoes', 3, 5], ['clothes', 5, 5], ['clothes', 8, 5],
      ['checkout', 4, 8], ['checkout', 8, 8], ['lounge', 12, 5, 3], ['plant', 0, 5], ['plant', 12, 9], ['poster', 2, 9],
    ],
    next: [['clothes', 0, 0], ['shoes', 2, 0], ['clothes', 0, 3], ['shoes', 2, 3], ['clothes', 0, 5], ['checkout', 1, 8], ['plant', 4, 9], ...MORE],
  },
  restaurant: {
    size: [14, 10], look: ['wood', 'brick'], more: 5,
    items: [
      ['stove', 0, 0], ['stove', 4, 0], ['rack', 8, 0], ['plant', 13, 0],
      ['meal', 0, 4], ['meal', 3, 4], ['meal', 6, 4], ['meal', 9, 4], ['meal', 3, 7], ['meal', 6, 7],
      ['checkout', 11, 8], ['plant', 9, 9], ['poster', 2, 9], ['plant', 13, 4],
    ],
    next: [['stove', 0, 0], ['meal', 0, 4], ['meal', 3, 4], ['meal', 0, 7], ['checkout', 3, 8], ['plant', 4, 0]],
  },
  hotel: {
    size: [16, 11], look: ['stone', 'plaster'], more: 8,
    items: [
      ['stay', 0, 0], ['stay', 4, 0], ['stay', 8, 0], ['stay', 12, 0], ['laundry', 8, 5], ['laundry', 12, 5], ['rack', 14, 7],
      ['checkout', 4, 7], ['lounge', 7, 9], ['lounge', 10, 9], ['plant', 0, 5], ['plant', 15, 10], ['plant', 3, 10], ['vending', 15, 0], ['poster', 5, 10],
    ],
    next: [['stay', 0, 0], ['stay', 4, 0], ['laundry', 1, 5], ['checkout', 4, 7], ['plant', 7, 0], ['lounge', 1, 9]],
  },
  farm: { size: [11, 7], look: ['dirt', 'wood'], items: [['slab', 7, 1]], more: 3, next: [['slab', 0, 1]] },
  dairy: {
    size: [12, 9], look: ['concrete', 'wood'], more: 4,
    items: [['milking', 1, 0], ['milking', 5, 0], ['rack', 9, 0], ['feeder', 3, 8], ['feeder', 7, 8]],
    next: [['milking', 0, 0], ['feeder', 0, 8]],
  },
  ranch: {
    size: [12, 9], look: ['concrete', 'wood'], more: 4,
    items: [['pen', 1, 0], ['pen', 5, 0], ['rack', 9, 0], ['feeder', 3, 8], ['feeder', 7, 8]],
    next: [['pen', 0, 0], ['feeder', 0, 8]],
  },
  abattoir: works('cutter', ['tiles', 'steel'], [[0, ROW], [5, ROW]]),
  meatworks: works('smoker', ['tiles', 'brick'], [[0, ROW], [3, ROW], [6, ROW]]),
  textile: works('loom', ['concrete', 'brick'], [[0, ROW], [5, ROW]]),
  garment: works('sewing', ['wood', 'plaster'], [[0, ROW], [3, ROW], [6, ROW]]),
  mill: works('oven', ['tiles', 'brick'], [[1, ROW], [5, ROW]]),
  packer: works('packline', ['tiles', 'steel'], [[0, ROW], [5, ROW]]),
  sawmill: works('saw', ['concrete', 'wood'], [[0, ROW], [5, ROW]]),
  furniture: works('bench', ['wood', 'brick'], [[0, ROW], [3, ROW], [6, ROW]]),
  coal: works('cart', ['concrete', 'steel'], [[1, ROW], [5, ROW]]),
  iron: works('cart', ['concrete', 'steel'], [[1, ROW], [5, ROW]]),
  steel: works('furnace', ['concrete', 'steel'], [[1, ROW], [5, ROW]], 9, 13),
  tools: works('press', ['concrete', 'brick'], [[0, ROW], [3, ROW], [6, ROW]]),
  oil: works('pump', ['concrete', 'steel'], [[1, ROW], [5, ROW]]),
  chem: works('reactor', ['tiles', 'steel'], [[1, ROW], [5, ROW]]),
  electro: works('line', ['tiles', 'plaster'], [[0, ROW], [5, ROW]]),
  papermill: works('papermaker', ['concrete', 'steel'], [[1, ROW], [7, ROW]], 13, 14),
  printer: works('offset', ['tiles', 'brick'], [[0, ROW], [5, ROW]]),
  sportworks: works('line', ['concrete', 'plaster'], [[0, ROW], [5, ROW]]),
  snackworks: works('filler', ['tiles', 'steel'], [[1, ROW], [7, ROW]], 13, 13),
  buildhall: market('kiln', ['concrete', 'steel'], [[1, ROW], [7, ROW]], 13, 17),
  carplant: works('robot', ['concrete', 'steel'], [[1, ROW], [7, ROW]], 13, 15),
};
/** Farmy ogląda się od zewnątrz: podwórze albo obora, a obok pola lub pastwiska, po jednym na poziom. */
/** Wszystkie rodzaje wnętrz. */
export const FITS = Object.keys(PLANS) as Fit[];
export const typeOf = (f: Fit): SiteType => f.split(':')[0] as SiteType;
export const tradeOf = (f: Fit): Trade | null => (f.split(':')[1] as Trade | undefined) ?? null;
export const isYard = (t: SiteType): boolean => t === 'farm' || t === 'dairy' || t === 'ranch';
/** Zakład z halą magazynową za produkcją. */
export const hasHalls = (t: SiteType): t is Works => t in MACHINES && !isYard(t) && !isService(t);
/** Nawierzchnie do wyboru; ziemia i bruk pasują tylko na podwórze. */
export const floorsOf = (t: SiteType): FloorStyle[] => (Object.keys(FLOORS) as FloorStyle[]).filter((f) => (t === 'farm' ? ['dirt', 'cobble', 'concrete', 'stone'] : ['tiles', 'firm', 'wood', 'stone', 'concrete']).includes(f));
export const hasRoom = (t: SiteType): boolean => t in PLANS || t === 'unit' || t === 'anchor';

export const footprint = (i: Pick<Item, 'kind' | 'turn'>): [number, number] => {
  const { w, d } = ITEMS[i.kind];
  return i.turn % 2 ? [d, w] : [w, d];
};
/** Wejście jest w lewej ścianie; tego pola i następnego nie wolno zastawić. */
export const doorOf = (r: Pick<Room, 'd'>): [number, number] => [0, r.d - 2];

const FRONT: readonly [number, number][] = [[0, 1], [1, 0], [0, -1], [-1, 0]];
/** Pola tuż przed przodem (side 1) albo za tyłem (side -1). */
export function edge(i: Item, side: 1 | -1): [number, number][] {
  const [w, d] = footprint(i);
  const [fx, fy] = FRONT[(i.turn + (side < 0 ? 2 : 0)) % 4]!;
  if (fy) return Array.from({ length: w }, (_, k) => [i.x + k, fy > 0 ? i.y + d : i.y - 1]);
  return Array.from({ length: d }, (_, k) => [fx > 0 ? i.x + w : i.x - 1, i.y + k]);
}

/** Zajęte pola: numer przedmiotu + 1. */
export function occupied(r: Room, skip = -1): Uint8Array {
  const out = new Uint8Array(r.w * r.d);
  r.items.forEach((i, k) => {
    if (k === skip) return;
    const [w, d] = footprint(i);
    for (let y = i.y; y < i.y + d; y++) for (let x = i.x; x < i.x + w; x++) out[y * r.w + x] = k + 1;
  });
  // ścianka między zapleczem a salą
  if (r.gap !== undefined) for (let x = 0; x < r.w; x++) if (x !== r.gap && x !== r.gap + 1) out[(BACK - 1) * r.w + x] = 255;
  return out;
}

export function fits(r: Room, i: Item, skip = -1, grid = occupied(r, skip)): boolean {
  const [w, d] = footprint(i);
  if (i.x < 0 || i.y < 0 || i.x + w > r.w || i.y + d > r.d) return false;
  const [dx, dy] = doorOf(r);
  if (i.x <= dx + 1 && i.y <= dy && i.y + d > dy) return false;
  if (r.gap !== undefined) {
    // magazyn tylko na zapleczu, reszta tylko na sali, a przejście zostaje wolne
    if (isStore(i.kind) ? i.y + d >= BACK : i.y < BACK) return false;
    if (i.y <= BACK && i.x <= r.gap + 1 && i.x + w > r.gap && i.y + d > BACK - 2) return false;
  }
  for (let y = i.y; y < i.y + d; y++) for (let x = i.x; x < i.x + w; x++) if (grid[y * r.w + x]) return false;
  return true;
}

/** Przejście na zaplecze w tylnej ścianie: najdalsze wolne pole, do którego da się dojść; -1, gdy całą ścianę zastawiono. */
export function backDoor(r: Room, seen = reach(r)): number {
  for (let x = r.w - 1; x >= 0; x--) if (seen[x]) return x;
  return -1;
}

/** Odległość w krokach od wejścia; 0 = nie da się dojść. */
export function reach(r: Room, grid = occupied(r)): Uint16Array {
  const { w, d } = r;
  const out = new Uint16Array(w * d);
  const [sx, sy] = doorOf(r);
  const queue = [sy * w + sx];
  out[queue[0]!] = 1;
  for (const q of queue) {
    const [x, y] = [q % w, Math.floor(q / w)];
    for (const [ax, ay] of FRONT) {
      const [nx, ny] = [x + ax, y + ay];
      const n = ny * w + nx;
      if (nx < 0 || ny < 0 || nx >= w || ny >= d || out[n] || grid[n]) continue;
      out[n] = out[q]! + 1;
      queue.push(n);
    }
  }
  return out;
}

const open = (r: Room, seen: Uint16Array, cells: [number, number][]) => cells.some(([x, y]) => x >= 0 && y >= 0 && x < r.w && y < r.d && seen[y * r.w + x]! > 0);
/** Czy da się podejść: do kasy z obu stron, do reszty od przodu, a ozdobom to obojętne. */
export const usable = (r: Room, i: Item, seen: Uint16Array): boolean => isDecor(i.kind) || (open(r, seen, edge(i, 1)) && (i.kind !== 'checkout' || open(r, seen, edge(i, -1))));

export interface RoomStats {
  shelves: Partial<Record<Retail, number>>;
  stands: number;
  machines: number;
  checkouts: number;
  racks: number;
  charm: number;
  crew: number;
  /** Maszyny na każdej linii: linia zajmuje swój odcinek hali. */
  lines: number[];
  /** Przedmioty, do których nie da się dojść. */
  blocked: boolean[];
  value: number;
}
/** Od której kolumny zaczynają się kolejne linie: pierwsza ma halę od początku, następne to, co dobudowano. */
export const sections = (type: Fit): number[] => Array.from({ length: UNITS }, (_, k) => (k ? PLANS[type].size[0] + (k - 1) * PLANS[type].more : 0));
export const sectionOf = (type: Fit, i: Item): number => {
  const mid = i.x + footprint(i)[0] / 2;
  return sections(type).reduce((a, x, k) => (mid >= x ? k : a), 0);
};
export function statsOf(r: Room, type?: Fit): RoomStats {
  const seen = reach(r);
  const out: RoomStats = { shelves: {}, stands: 0, machines: 0, checkouts: 0, racks: 0, charm: FLOORS[r.floor].charm + WALLS[r.wall].charm, crew: 0, lines: Array<number>(UNITS).fill(0), blocked: [], value: 0 };
  let crew = 0;
  for (const i of r.items) {
    const def = ITEMS[i.kind];
    const ok = usable(r, i, seen);
    out.blocked.push(!ok);
    out.value += def.price;
    if (!ok) continue;
    crew += def.crew;
    out.charm += def.charm;
    if (isShelf(i.kind)) {
      out.shelves[i.kind] = (out.shelves[i.kind] ?? 0) + 1;
      out.stands++;
    } else if (i.kind === 'checkout') out.checkouts++;
    else if (isStore(i.kind)) out.racks += i.kind === 'pallet' ? PALLET : 1;
    else if (!isDecor(i.kind)) {
      out.machines++;
      if (type) out.lines[sectionOf(type, i)]!++;
    }
  }
  out.charm = Math.min(CHARM_MAX, out.charm);
  out.crew = Math.ceil(crew - 1e-6);
  return out;
}

/** Ilu ludzi potrzebuje punkt: w sklepie i na farmie dwoje na pierwszym poziomie i jedno więcej z każdym następnym, w zakładach decydują maszyny. */
export const crewOf = (type: Fit, level: number, s: RoomStats): number => (type in MACHINES ? s.crew : level + 1);

/** Miejsce na przedmiot w pustej części sali (od kolumny `from`): pod ścianą, a gdy brak, w rzędach. Maszyny najpierw szukają go od rzędu `top`. */
export function findPlace(r: Room, kind: ItemKind, from = 0, top = 0): Item | null {
  const def = ITEMS[kind];
  const grid = occupied(r);
  const big = (def.crew >= 1 && kind !== 'checkout') || kind === 'car';
  // kolejne takie same półki tworzą wyspy na środku sali
  const island = isShelf(kind) && def.d === 1 && r.w > 9 && r.items.some((i) => i.kind === kind && (i.x >= from || !from));
  const spots: Item[] = [];
  const b = r.gap === undefined ? 0 : BACK; // pierwszy rząd sali
  const row = (y: number, turn: Turn, right = false) => {
    const [w] = footprint({ kind, turn });
    const xs = Array.from({ length: Math.max(0, r.w - w - from + 1) }, (_, k) => from + k);
    for (const x of right ? xs.reverse() : xs) spots.push({ kind, x, y, turn });
  };
  const left = (y0: number) => {
    if (from === 0) for (let y = y0; y + footprint({ kind, turn: 1 })[1] <= r.d; y++) spots.push({ kind, x: 0, y, turn: 1 });
  };
  if (b && isStore(kind)) {
    if (kind === 'pallet') row(2, 2);
    row(0, 0);
  } else if (kind === 'checkout') for (let y = r.d - 3; y > b + 1; y -= 3) for (let x = Math.max(2, from); x + 2 <= r.w; x += 1) spots.push({ kind, x, y, turn: 0 });
  else if (kind === 'plant') {
    const [r1, d1, mid] = [r.w - 1, r.d - 1, Math.floor((from + r.w) / 2)];
    for (const [x, y] of [[r1, d1], [r1, b], [from, b], [mid, d1], [r1, d1 >> 1], [from + 1, d1]] as const) spots.push({ kind, x, y, turn: 0 });
    row(d1, 0, true);
  } else if (kind === 'poster') row(r.d - 1, 0);
  else if (kind === 'lounge') {
    left(b + 2);
    row(r.d - 1, 2, true);
  } else if (!island) row(b, 0);
  if (big && top) for (let y = top; y + def.d <= r.d; y++) row(y, 0);
  if (!(b && isStore(kind)) && (!isDecor(kind) || kind === 'vending' || kind === 'feeder')) {
    if (!big && !island) left(b + 2);
    for (let y = b + (big ? def.d + 1 : 3); y + def.d <= r.d; y += island ? 3 : 1) {
      if (island) for (let x = from + (from ? 0 : 3); x + def.w <= r.w - 1; x++) spots.push({ kind, x, y, turn: 0 });
      else row(y, 0);
    }
    if (island) {
      row(b, 0);
      left(b + 2);
      for (let y = b + 3; y < r.d; y++) row(y, 0);
    }
  }
  const before = reach(r, grid);
  const was = r.items.map((i) => usable(r, i, before));
  for (const i of spots) {
    if (!fits(r, i, -1, grid)) continue;
    const [w, d] = footprint(i);
    // maszyny i kasy stoją luźno, żeby było którędy przejść
    if ((big || kind === 'checkout') && !fitsLoose(r, i, w, d, grid)) continue;
    const next: Room = { ...r, items: [...r.items, i] };
    const seen = reach(next);
    if (usable(next, i, seen) && r.items.every((q, k) => !was[k] || usable(next, q, seen))) return i;
  }
  return null;
}
function fitsLoose(r: Room, i: Item, w: number, d: number, grid: Uint8Array): boolean {
  for (let y = i.y; y < i.y + d; y++) for (const x of [i.x - 1, i.x + w]) if (x >= 0 && x < r.w && grid[y * r.w + x]) return false;
  return true;
}

function fill(r: Room, kinds: (ItemKind | Spot)[], from: number): Room {
  for (const k of kinds) {
    const [kind, x = -1, y = 0, turn = 0] = typeof k === 'string' ? ([k] as [ItemKind]) : k;
    const own: Item = { kind, x: x + from, y: y + (r.gap === undefined || isStore(kind) ? 0 : BACK), turn };
    const i = x >= 0 && fits(r, own) ? own : (findPlace(r, kind, from) ?? (from ? findPlace(r, kind) : null));
    if (i) r.items.push(i);
  }
  return r;
}
/** Sala po rozbudowie: szersza, z nowym wyposażeniem w dobudowanej części. */
export function extend(type: Fit, r: Room): Room {
  const p = PLANS[type];
  return fill({ ...r, w: r.w + p.more, items: r.items.map((i) => ({ ...i })) }, p.next, r.w);
}

/**
 * Dawna hala zakładu przeniesiona do nowego układu: zostaje wystrój i wszystko, co gracz dokupił ponad fabryczne wyposażenie.
 * Zwraca też wartość przedmiotów, na które zabrakło miejsca.
 */
export function rebuild(type: Exclude<Works, 'farm'>, level: number, old: Room): { room: Room; refund: number } {
  const r: Room = structuredClone(layout(type, level));
  if (floorsOf(type).includes(old.floor)) r.floor = old.floor;
  r.wall = old.wall;
  const main = MACHINES[type];
  const had = { [main]: (['furniture', 'coal', 'iron', 'tools'].includes(type) ? 3 : 2) + level - 1, rack: (['dairy', 'sawmill', 'coal', 'iron', 'oil'].includes(type) ? 1 : 2) + (type === 'tools' || type === 'furniture' ? level - 1 : 0) } as Partial<Record<ItemKind, number>>;
  let refund = 0;
  for (const { kind } of old.items) {
    if (had[kind]) {
      had[kind]!--;
      continue;
    }
    const i = findPlace(r, kind, 0, ROW);
    if (i) r.items.push(i);
    else refund += ITEMS[kind].price;
  }
  return { room: r, refund };
}

/**
 * Dawny sklep dostaje zaplecze, a farma płyty zamiast ciągników i półek. Ustawienie gracza zostaje:
 * w sklepie przesuwa się razem z salą, a na nowe miejsce idzie tylko magazyn.
 */
export function renew(type: Fit, level: number, old: Room): { room: Room; refund: number } {
  const plan = layout(type, level);
  const farm = type === 'farm';
  const fresh = plan.items.filter((i) => isStore(i.kind)).map((i) => ({ ...i }));
  const r: Room = { ...plan, w: Math.max(old.w, plan.w), floor: old.floor, wall: old.wall, items: fresh };
  // tyle regałów i ciągników było fabrycznie
  let [racks, tractors, refund] = [farm || type !== 'kiosk' ? 1 : 0, level + 1, 0];
  for (const i of old.items) {
    if ((i.kind as string) === 'tractor') {
      if (tractors-- <= 0) refund += 14_000;
      continue;
    }
    if (isStore(i.kind) && i.kind !== 'pallet' && racks-- > 0) continue;
    const kind = farm && i.kind === 'rack' ? 'slab' : i.kind;
    const own: Item = { ...i, kind, y: i.y + (farm ? 0 : BACK) };
    const at = !isStore(kind) && fits(r, own) ? own : findPlace(r, kind);
    if (at) r.items.push(at);
    else refund += ITEMS[kind].price;
  }
  return { room: r, refund };
}

const cache = new Map<string, Room>();
/** Fabryczne wyposażenie punktu na danym poziomie. Tego obiektu nie wolno zmieniać. */
export function layout(type: Fit, level: number): Room {
  const key = `${type}${level}`;
  let r = cache.get(key);
  if (!r) {
    const p = PLANS[type];
    r = level > 1 ? extend(type, layout(type, level - 1)) : fill({ w: p.size[0], d: p.size[1] + (p.gap === undefined ? 0 : BACK), floor: p.look[0], wall: p.look[1], items: [], ...(p.gap === undefined ? {} : { gap: p.gap }) }, p.items, 0);
    cache.set(key, r);
  }
  return r;
}
const standards = new Map<string, RoomStats>();
export function standard(type: Fit, level: number): RoomStats {
  const key = `${type}${level}`;
  let s = standards.get(key);
  if (!s) {
    s = statsOf(layout(type, level), type);
    s.crew = crewOf(type, level, s);
    standards.set(key, s);
  }
  return s;
}
/** Co można tu postawić; `sells` to towary, które kupują tu klienci. */
export function catalogue(type: Fit, sells: readonly Retail[] = []): ItemKind[] {
  if (type === 'farm') return ['slab', 'plant', 'poster', 'vending', 'lounge'];
  const own: ItemKind[] = [...sells, ...(type in MACHINES ? [MACHINES[type as keyof typeof MACHINES]] : []), ...(sells.length ? (['checkout'] as const) : [])];
  const cart = sells.length && !isService(typeOf(type)) && type !== 'carshop';
  return [...own, 'rack', ...(type === 'dairy' || type === 'ranch' ? (['feeder'] as const) : hasHalls(typeOf(type)) || layout(type, 1).gap !== undefined ? (['pallet'] as const) : []), 'plant', 'poster', 'vending', 'lounge', ...(cart ? (['trolleys'] as const) : [])];
}
