// Liczby gry w jednym miejscu: towary, zakłady, sklepy, pojazdy, funkcje miast, konkurenci.
import type { AdKind, CityKind, SiteType, Works } from '../world/catalog';

export type Product = 'grain' | 'rye' | 'potato' | 'veg' | 'rawmilk' | 'milk' | 'spuds' | 'greens' | 'wood' | 'coal' | 'ore' | 'oil' | 'steel' | 'plastic' | 'bread' | 'furniture' | 'toys' | 'tools' | 'bikes' | 'soap' | 'tv' | 'agd' | 'car' | 'paper' | Leisure | Daily | Herd;
/** Towary na co dzień i materiały budowlane. */
type Daily = 'chips' | 'drinks' | 'sweets' | 'cosmetics' | 'tiles' | 'planks' | 'roofing';
/** Zwierzęta i to, co z nich powstaje. */
type Herd = 'pigs' | 'cattle' | 'wool' | 'meat' | 'ham' | 'leather' | 'cloth' | 'clothes' | 'shoes';
/** Towary z księgarni, sklepu sportowego i usług. */
type Leisure = 'books' | 'games' | 'notes' | 'scooters' | 'mopeds' | 'fitness' | 'kayaks' | 'tents' | 'meal' | 'stay';
export type Retail = 'bread' | 'milk' | 'spuds' | 'greens' | 'soap' | 'furniture' | 'toys' | 'tools' | 'bikes' | 'tv' | 'agd' | 'car' | 'meat' | 'ham' | 'clothes' | 'shoes' | Leisure | Daily;
export type VehicleKind = 'van' | 'truck_small' | 'truck_mid' | 'truck_big' | 'semi' | 'wagon';
export type CarModel = 'mini' | 'sedan' | 'kombi' | 'van' | 'pickup' | 'suv' | 'sport';

export const PRODUCTS: Record<Product, { name: string; export: number; color: string }> = {
  grain: { name: 'Pszenica', export: 210, color: '#d9a93a' },
  rye: { name: 'Żyto', export: 175, color: '#a9a05a' },
  potato: { name: 'Ziemniaki', export: 150, color: '#9a7444' },
  veg: { name: 'Warzywa', export: 280, color: '#5f9a40' },
  rawmilk: { name: 'Mleko od krów', export: 330, color: '#b9cbd3' },
  milk: { name: 'Mleko w kartonach', export: 600, color: '#6fa3c4' },
  spuds: { name: 'Ziemniaki w workach', export: 330, color: '#c09a63' },
  greens: { name: 'Warzywa pakowane', export: 560, color: '#8fc06a' },
  bread: { name: 'Pieczywo', export: 760, color: '#c4803d' },
  wood: { name: 'Drewno', export: 230, color: '#8a6238' },
  furniture: { name: 'Meble', export: 1150, color: '#a5533c' },
  toys: { name: 'Zabawki', export: 1650, color: '#d99a2b' },
  coal: { name: 'Węgiel', export: 180, color: '#3b3f47' },
  ore: { name: 'Ruda', export: 200, color: '#a8583a' },
  steel: { name: 'Blacha i stal', export: 1500, color: '#7f93a6' },
  tools: { name: 'Narzędzia', export: 2700, color: '#3f7f8c' },
  bikes: { name: 'Rowery', export: 2850, color: '#2f8f5b' },
  oil: { name: 'Ropa', export: 260, color: '#4a3b52' },
  plastic: { name: 'Plastik', export: 820, color: '#c95d8c' },
  soap: { name: 'Chemia domowa', export: 900, color: '#4fa9c9' },
  tv: { name: 'Telewizory', export: 3300, color: '#4c5fb0' },
  agd: { name: 'Sprzęt AGD', export: 3150, color: '#8c93a8' },
  car: { name: 'Samochody', export: 5400, color: '#b3282d' },
  paper: { name: 'Papier', export: 620, color: '#cfc7b4' },
  books: { name: 'Książki', export: 1900, color: '#7a4a8c' },
  games: { name: 'Gry planszowe', export: 2100, color: '#d0632f' },
  notes: { name: 'Artykuły papiernicze', export: 1250, color: '#3f8fd0' },
  scooters: { name: 'Hulajnogi', export: 2500, color: '#1fa38a' },
  mopeds: { name: 'Skutery', export: 3900, color: '#d1495b' },
  fitness: { name: 'Sprzęt do ćwiczeń', export: 2600, color: '#5a6472' },
  kayaks: { name: 'Kajaki', export: 2200, color: '#e0a020' },
  tents: { name: 'Namioty', export: 2300, color: '#6f8f3a' },
  chips: { name: 'Chipsy', export: 880, color: '#e0402f' },
  drinks: { name: 'Napoje', export: 950, color: '#2f8fd0' },
  sweets: { name: 'Słodycze', export: 1250, color: '#a8567c' },
  cosmetics: { name: 'Kosmetyki', export: 1650, color: '#d99aa8' },
  tiles: { name: 'Płytki', export: 1050, color: '#7fa6b0' },
  planks: { name: 'Deski podłogowe', export: 850, color: '#bd8d55' },
  roofing: { name: 'Dachówka', export: 1100, color: '#b4502f' },
  pigs: { name: 'Świnie', export: 340, color: '#dc9a92' },
  cattle: { name: 'Bydło', export: 380, color: '#8a5b3c' },
  wool: { name: 'Wełna', export: 420, color: '#d8d0bd' },
  meat: { name: 'Mięso', export: 860, color: '#b8433f' },
  ham: { name: 'Wędliny', export: 1300, color: '#92392f' },
  leather: { name: 'Skóry', export: 680, color: '#7c4a2a' },
  cloth: { name: 'Tkaniny', export: 880, color: '#5f78b8' },
  clothes: { name: 'Ubrania', export: 1800, color: '#38598f' },
  shoes: { name: 'Buty', export: 2050, color: '#6d4630' },
  meal: { name: 'Posiłki', export: 0, color: '#c9662e' },
  stay: { name: 'Noclegi', export: 0, color: '#4a6fa5' },
};
export const PRODUCT_IDS = Object.keys(PRODUCTS) as Product[];
/** Usługi powstają i sprzedają się w tym samym lokalu: nie da się ich wozić ani eksportować. Tona to 200 posiłków albo 20 noclegów. */
export const SERVICES: readonly Product[] = ['meal', 'stay'];
export const isService = (p: Product): boolean => SERVICES.includes(p);
/** Wszystko, co można załadować na ciężarówkę. */
export const CARGO = PRODUCT_IDS.filter((p) => !isService(p));
/** Surowce, które można sprowadzić statkiem, i narzut na cenę eksportową. */
export const IMPORTS: Product[] = ['grain', 'wood', 'coal', 'ore', 'oil', 'steel', 'plastic', 'paper', 'leather', 'cloth'];
export const IMPORT_MARKUP = 1.6;

/** Lekkie towary, które opłaca się wozić samolotem. */
export const AIR_GOODS: Product[] = ['bread', 'milk', 'greens', 'furniture', 'toys', 'tools', 'bikes', 'tv', 'agd', 'books', 'games', 'notes', 'sweets', 'cosmetics', 'meat', 'ham', 'clothes', 'shoes'];

export interface Recipe {
  in: Partial<Record<Product, number>>;
  out: Product;
  rate: number; // t na dzień
}
export interface SiteDef {
  name: string;
  price: number;
  upkeep: number; // zł na dzień
  recipe?: Recipe;
  /** Co robi każda czynna linia i co razem z tego wychodzi; ustawia to `defOf`. */
  recipes?: Recipe[];
  makes?: Product[];
  accepts: Product[];
  /** Co kupują tu klienci; ustawia to `defOf`. W sklepie to samo, co przyjmuje, w restauracji i hotelu to, co sam robi. */
  sells?: Retail[];
  /** Tylko handel: siła przyciągania klientów i pojemność magazynu na towar. */
  pull?: number;
  store?: number;
  text: string;
}
export const SITES: Record<SiteType, SiteDef> = {
  farm: { name: 'Farma', price: 70_000, upkeep: 35, recipe: { in: {}, out: 'grain', rate: 1.8 }, accepts: [], text: 'Ma własne pola. Wybierasz, co na nich rośnie.' },
  dairy: { name: 'Farma mleczna', price: 80_000, upkeep: 50, recipe: { in: {}, out: 'rawmilk', rate: 1.7 }, accepts: [], text: 'Krowy na pastwisku i w oborze. Mleko trzeba zapakować, zanim trafi do sklepu.' },
  mill: { name: 'Młyn i piekarnia', price: 85_000, upkeep: 50, recipe: { in: { grain: 1 }, out: 'bread', rate: 1.8 }, accepts: ['grain'], text: 'Miele zboże i wypieka pieczywo.' },
  packer: { name: 'Centrum logistyczne', price: 75_000, upkeep: 45, recipe: { in: { rawmilk: 1 }, out: 'milk', rate: 4.5 }, accepts: ['rawmilk'], store: 160, text: 'Przyjmuje towar z wielu farm i fabryk, trzyma go w dużym magazynie i rozwozi do sklepów. Mleko, ziemniaki i warzywa pakuje na miejscu.' },
  sawmill: { name: 'Tartak', price: 75_000, upkeep: 40, recipe: { in: {}, out: 'wood', rate: 1.8 }, accepts: [], text: 'Wycina las i tnie drewno na deski.' },
  furniture: { name: 'Fabryka mebli', price: 120_000, upkeep: 70, recipe: { in: { wood: 1 }, out: 'furniture', rate: 1.6 }, accepts: ['wood'], text: 'Z drewna robi meble albo zabawki.' },
  coal: { name: 'Kopalnia węgla', price: 110_000, upkeep: 60, recipe: { in: {}, out: 'coal', rate: 2.2 }, accepts: [], text: 'Wydobywa węgiel dla hut.' },
  iron: { name: 'Kopalnia rudy', price: 115_000, upkeep: 60, recipe: { in: {}, out: 'ore', rate: 2.2 }, accepts: [], text: 'Wydobywa rudę żelaza dla hut.' },
  steel: { name: 'Huta stali', price: 210_000, upkeep: 130, recipe: { in: { coal: 1, ore: 1 }, out: 'steel', rate: 2 }, accepts: ['coal', 'ore'], text: 'Z węgla i rudy wytapia stal i walcuje blachę.' },
  tools: { name: 'Fabryka narzędzi', price: 180_000, upkeep: 105, recipe: { in: { steel: 1 }, out: 'tools', rate: 1.7 }, accepts: ['steel'], text: 'Ze stali robi narzędzia albo rowery.' },
  oil: { name: 'Szyb naftowy', price: 130_000, upkeep: 65, recipe: { in: {}, out: 'oil', rate: 2.2 }, accepts: [], text: 'Pompuje ropę dla zakładów tworzyw.' },
  chem: { name: 'Zakład chemiczny', price: 160_000, upkeep: 95, recipe: { in: { oil: 1 }, out: 'plastic', rate: 2 }, accepts: ['oil'], text: 'Z ropy robi plastik dla fabryk, a do sklepów chemię domową i kosmetyki.' },
  electro: { name: 'Fabryka elektroniki', price: 240_000, upkeep: 145, recipe: { in: { plastic: 1, steel: 0.4 }, out: 'tv', rate: 1.4 }, accepts: ['plastic', 'steel'], text: 'Z plastiku i blachy składa telewizory albo sprzęt AGD.' },
  carplant: { name: 'Fabryka samochodów', price: 420_000, upkeep: 230, recipe: { in: { steel: 1, plastic: 0.4 }, out: 'car', rate: 1.8 }, accepts: ['steel', 'plastic'], text: 'Tłoczy blachę i składa auta. Sprzedają je tylko salony.' },
  papermill: { name: 'Papiernia', price: 130_000, upkeep: 75, recipe: { in: { wood: 1 }, out: 'paper', rate: 1.8 }, accepts: ['wood'], text: 'Z drewna robi papier dla drukarni.' },
  printer: { name: 'Drukarnia', price: 170_000, upkeep: 95, recipe: { in: { paper: 0.9 }, out: 'books', rate: 1.5 }, accepts: ['paper'], text: 'Drukuje książki, gry planszowe i artykuły papiernicze.' },
  sportworks: { name: 'Fabryka sprzętu sportowego', price: 200_000, upkeep: 115, recipe: { in: { steel: 0.7, plastic: 0.3 }, out: 'scooters', rate: 1.3 }, accepts: ['steel', 'plastic'], text: 'Robi hulajnogi, skutery, sprzęt do ćwiczeń, kajaki i namioty.' },
  snackworks: { name: 'Zakład spożywczy', price: 135_000, upkeep: 80, recipe: { in: { potato: 1 }, out: 'chips', rate: 1.6 }, accepts: ['potato'], text: 'Robi chipsy, napoje i słodycze z tego, co przyjedzie prosto z farm.' },
  buildhall: { name: 'Hala budowlana', price: 165_000, upkeep: 95, recipe: { in: { coal: 0.4, ore: 0.5 }, out: 'tiles', rate: 1.7 }, accepts: ['coal', 'ore'], pull: 0.8, text: 'Robi płytki, deski podłogowe i dachówkę. Sprzedaje je ludziom na miejscu, a resztę wysyła do sklepów budowlanych i do portu.' },
  ranch: { name: 'Farma hodowlana', price: 85_000, upkeep: 50, recipe: { in: {}, out: 'pigs', rate: 2 }, accepts: [], text: 'Pastwiska i obora na świnie, bydło albo owce. Każde stado może być inne.' },
  abattoir: { name: 'Ubojnia', price: 125_000, upkeep: 75, recipe: { in: { pigs: 1 }, out: 'meat', rate: 2 }, accepts: ['pigs'], text: 'Bierze zwierzęta z farm i robi mięso, a z bydła także skóry.' },
  meatworks: { name: 'Zakład mięsny', price: 140_000, upkeep: 85, recipe: { in: { meat: 0.9 }, out: 'ham', rate: 1.6 }, accepts: ['meat'], text: 'Wędzi szynki i kiełbasy z mięsa z ubojni.' },
  textile: { name: 'Zakład włókienniczy', price: 135_000, upkeep: 80, recipe: { in: { wool: 0.9 }, out: 'cloth', rate: 1.8 }, accepts: ['wool'], text: 'Przędzie i tka materiał dla fabryk odzieży.' },
  garment: { name: 'Fabryka odzieży', price: 170_000, upkeep: 95, recipe: { in: { cloth: 0.9 }, out: 'clothes', rate: 1.5 }, accepts: ['cloth'], text: 'Szyje ubrania z tkanin i buty ze skór.' },
  restaurant: { name: 'Restauracja', price: 105_000, upkeep: 65, recipe: { in: { spuds: 0.5, greens: 0.4 }, out: 'meal', rate: 0.8 }, accepts: ['spuds', 'greens'], pull: 1.3, store: 30, text: 'Kucharze gotują z dowiezionych produktów, a goście jedzą na miejscu.' },
  hotel: { name: 'Hotel', price: 260_000, upkeep: 140, recipe: { in: { soap: 0.15, bread: 0.3 }, out: 'stay', rate: 0.75 }, accepts: ['soap', 'bread'], pull: 1.4, store: 25, text: 'Sprzedaje noclegi. Potrzebuje pieczywa na śniadania i chemii do prania pościeli.' },
  kiosk: { name: 'Mały sklep', price: 38_000, upkeep: 20, accepts: ['bread', 'milk', 'greens', 'drinks'], pull: 0.7, store: 30, text: 'Osiedlowy sklepik z pieczywem, mlekiem, warzywami i napojami.' },
  supermarket: { name: 'Supermarket', price: 95_000, upkeep: 60, accepts: ['bread', 'milk', 'spuds', 'greens', 'chips', 'drinks', 'sweets', 'soap', 'cosmetics', 'tools', 'meat', 'ham'], pull: 1.7, store: 70, text: 'Duży sklep spożywczy z chemią domową, kosmetykami i narzędziami.' },
  store: { name: 'Dom handlowy', price: 110_000, upkeep: 70, accepts: ['bread', 'milk', 'spuds', 'greens', 'soap', 'furniture', 'toys', 'tools', 'bikes', 'tv', 'agd', 'sweets', 'cosmetics', 'clothes', 'shoes'], pull: 1.4, store: 70, text: 'W samym centrum miasta. Od pieczywa i ubrań po meble i telewizory.' },
  mall: { name: 'Centrum handlowe', price: 0, upkeep: 0, accepts: [], text: 'Stoi przy rynku i przyciąga tłumy. Kupujesz w nim osobne lokale na swoje sklepy.' },
  unit: { name: 'Lokal w galerii', price: 62_000, upkeep: 40, accepts: [], pull: 1.15, store: 40, text: 'Sklep w pasażu centrum handlowego. Wybierasz branżę, a klienci i tak przechodzą obok drzwi.' },
  anchor: { name: 'Duży lokal w galerii', price: 150_000, upkeep: 95, accepts: [], pull: 2.1, store: 90, text: 'Największy lokal w centrum handlowym, na wprost głównego wejścia.' },
  carshop: { name: 'Salon samochodowy', price: 150_000, upkeep: 85, accepts: ['car'], pull: 1.5, store: 60, text: 'Jedyne miejsce, w którym sprzedasz samochody.' },
  bookshop: { name: 'Księgarnia', price: 88_000, upkeep: 50, accepts: ['books', 'games', 'notes'], pull: 1.4, store: 60, text: 'Książki, gry planszowe i artykuły papiernicze w jednym miejscu.' },
  toyshop: { name: 'Sklep z zabawkami', price: 84_000, upkeep: 48, accepts: ['toys', 'games', 'bikes'], pull: 1.4, store: 60, text: 'Zabawki, gry i rowery dla dzieci.' },
  sportshop: { name: 'Sklep sportowy', price: 120_000, upkeep: 70, accepts: ['bikes', 'scooters', 'mopeds', 'fitness', 'kayaks', 'tents'], pull: 1.5, store: 60, text: 'Wszystko na dwóch kołach, na wodę, na biwak i do ćwiczeń.' },
  buildstore: { name: 'Sklep budowlany', price: 115_000, upkeep: 65, accepts: ['tiles', 'planks', 'roofing', 'tools'], pull: 1.5, store: 70, text: 'Płytki, podłogi, dachówka i narzędzia do remontu.' },
  butcher: { name: 'Sklep mięsny', price: 68_000, upkeep: 40, accepts: ['meat', 'ham'], pull: 1.5, store: 50, text: 'Chłodnicza lada ze świeżym mięsem i wędzarnia pachnąca na całą ulicę.' },
  fashion: { name: 'Sklep odzieżowy', price: 105_000, upkeep: 60, accepts: ['clothes', 'shoes'], pull: 1.5, store: 60, text: 'Ubrania na wieszakach, manekiny w witrynie i ściana butów.' },
  hq: { name: 'Biuro na centralę', price: 0, upkeep: 0, accepts: [], text: 'Małe biuro, które rozbudujesz do wieży. Centrala może stać tylko w jednym miejscu.' },
  hqbig: { name: 'Teren pod centrum firmy', price: 0, upkeep: 0, accepts: [], text: 'Duża działka w śródmieściu. Stanie na niej centrum firmy, a potem wieżowiec.' },
  port: { name: 'Port', price: 0, upkeep: 0, accepts: CARGO, text: 'Wspólny dla wszystkich firm. Skupuje towary na eksport i sprowadza surowce.' },
  airport: { name: 'Lotnisko', price: 0, upkeep: 0, accepts: AIR_GOODS, text: 'Wspólne dla wszystkich firm. Samolot dowozi lekki towar w kilka dni, ale fracht jest drogi.' },
};

/** Co zakład może robić do wyboru: zasiew na farmie, mąka w młynie, produkt fabryki. */
export interface Line {
  name: string;
  recipe: Recipe;
  text: string;
}
export const LINES: Partial<Record<Works, { title: string; price: number; list: Line[] }>> = {
  farm: {
    title: 'Co rośnie na polach', price: 3_000,
    list: [
      { name: 'Pszenica', recipe: { in: {}, out: 'grain', rate: 1.8 }, text: 'Młyn robi z niej pieczywo.' },
      { name: 'Żyto', recipe: { in: {}, out: 'rye', rate: 2.1 }, text: 'Tańsze, ale rośnie szybciej. Dla młyna.' },
      { name: 'Ziemniaki', recipe: { in: {}, out: 'potato', rate: 2.6 }, text: 'Duże plony. Trafiają do centrum logistycznego.' },
      { name: 'Warzywa', recipe: { in: {}, out: 'veg', rate: 1.7 }, text: 'Najdroższe. Trafiają do centrum logistycznego.' },
    ],
  },
  mill: {
    title: 'Z czego piecze', price: 2_000,
    list: [
      { name: 'Z pszenicy', recipe: { in: { grain: 1 }, out: 'bread', rate: 1.8 }, text: 'Jasne pieczywo.' },
      { name: 'Z żyta', recipe: { in: { rye: 1 }, out: 'bread', rate: 1.8 }, text: 'Ciemne pieczywo z tańszego zboża.' },
    ],
  },
  furniture: {
    title: 'Co składa', price: 6_000,
    list: [
      { name: 'Meble', recipe: { in: { wood: 1 }, out: 'furniture', rate: 1.6 }, text: 'Najchętniej kupowane w stolicy.' },
      { name: 'Zabawki', recipe: { in: { wood: 0.8 }, out: 'toys', rate: 1.1 }, text: 'Droższe od mebli, ale powstają wolniej.' },
    ],
  },
  tools: {
    title: 'Co tłoczy', price: 8_000,
    list: [
      { name: 'Narzędzia', recipe: { in: { steel: 1 }, out: 'tools', rate: 1.7 }, text: 'Młotki, klucze i skrzynki.' },
      { name: 'Rowery', recipe: { in: { steel: 0.9 }, out: 'bikes', rate: 1.6 }, text: 'Lubią je studenci i kuracjusze.' },
    ],
  },
  chem: {
    title: 'Co robi z ropy', price: 8_000,
    list: [
      { name: 'Plastik', recipe: { in: { oil: 1 }, out: 'plastic', rate: 2 }, text: 'Dla fabryk elektroniki i samochodów.' },
      { name: 'Chemia domowa', recipe: { in: { oil: 0.8 }, out: 'soap', rate: 1.9 }, text: 'Płyny i proszki, od razu na półki.' },
      { name: 'Kosmetyki', recipe: { in: { oil: 0.6 }, out: 'cosmetics', rate: 1.3 }, text: 'Kremy i perfumy. Drogie, ale powstają wolniej.' },
    ],
  },
  electro: {
    title: 'Co składa', price: 10_000,
    list: [
      { name: 'Telewizory', recipe: { in: { plastic: 1, steel: 0.4 }, out: 'tv', rate: 1.4 }, text: 'Najwięcej plastiku.' },
      { name: 'Sprzęt AGD', recipe: { in: { steel: 0.9, plastic: 0.4 }, out: 'agd', rate: 1.5 }, text: 'Pralki i lodówki, głównie z blachy.' },
    ],
  },
  printer: {
    title: 'Co drukuje', price: 7_000,
    list: [
      { name: 'Książki', recipe: { in: { paper: 0.9 }, out: 'books', rate: 1.5 }, text: 'Najwięcej czytają w stolicy i na uczelniach.' },
      { name: 'Gry planszowe', recipe: { in: { paper: 0.7, plastic: 0.2 }, out: 'games', rate: 1.2 }, text: 'Pudełka z papieru, pionki z plastiku.' },
      { name: 'Artykuły papiernicze', recipe: { in: { paper: 1 }, out: 'notes', rate: 1.8 }, text: 'Zeszyty i notesy. Tanie, ale powstają szybko.' },
    ],
  },
  sportworks: {
    title: 'Co składa', price: 9_000,
    list: [
      { name: 'Hulajnogi', recipe: { in: { steel: 0.7, plastic: 0.3 }, out: 'scooters', rate: 1.3 }, text: 'Dla dzieci i studentów.' },
      { name: 'Skutery', recipe: { in: { steel: 0.9, plastic: 0.3 }, out: 'mopeds', rate: 1.1 }, text: 'Najdroższe z całej fabryki.' },
      { name: 'Sprzęt do ćwiczeń', recipe: { in: { steel: 1 }, out: 'fitness', rate: 1.2 }, text: 'Bieżnie, rowery treningowe, ławki i hantle.' },
      { name: 'Kajaki', recipe: { in: { plastic: 1 }, out: 'kayaks', rate: 1.2 }, text: 'Najlepiej schodzą w miastach nad wodą.' },
      { name: 'Namioty', recipe: { in: { plastic: 0.8 }, out: 'tents', rate: 1.3 }, text: 'Dla turystów i leśników.' },
    ],
  },
  snackworks: {
    title: 'Co robi', price: 6_000,
    list: [
      { name: 'Chipsy', recipe: { in: { potato: 1 }, out: 'chips', rate: 1.6 }, text: 'Z ziemniaków prosto z farmy, bez pakowania.' },
      { name: 'Napoje', recipe: { in: { veg: 0.6, plastic: 0.2 }, out: 'drinks', rate: 1.8 }, text: 'Soki i napoje w plastikowych butelkach.' },
      { name: 'Słodycze', recipe: { in: { grain: 0.5, rawmilk: 0.4 }, out: 'sweets', rate: 1.4 }, text: 'Czekolada, ciastka i cukierki z mąki i mleka.' },
    ],
  },
  buildhall: {
    title: 'Co robi', price: 8_000,
    list: [
      { name: 'Płytki', recipe: { in: { coal: 0.4, ore: 0.5 }, out: 'tiles', rate: 1.7 }, text: 'Wypalane w piecu z mielonej skały z kopalni.' },
      { name: 'Deski podłogowe', recipe: { in: { wood: 1 }, out: 'planks', rate: 1.9 }, text: 'Suszone i cięte z drewna z tartaku.' },
      { name: 'Dachówka', recipe: { in: { coal: 0.5, ore: 0.6 }, out: 'roofing', rate: 1.6 }, text: 'Najcięższa praca pieca. Najlepiej schodzi na wsi.' },
    ],
  },
  ranch: {
    title: 'Jakie stado', price: 4_000,
    list: [
      { name: 'Świnie', recipe: { in: {}, out: 'pigs', rate: 2 }, text: 'Szybko rosną. Dla ubojni.' },
      { name: 'Bydło', recipe: { in: {}, out: 'cattle', rate: 1.8 }, text: 'Ubojnia robi z niego mięso albo skóry.' },
      { name: 'Owce', recipe: { in: {}, out: 'wool', rate: 1.6 }, text: 'Wełna prosto do zakładu włókienniczego.' },
    ],
  },
  abattoir: {
    title: 'Co robi', price: 6_000,
    list: [
      { name: 'Wieprzowina', recipe: { in: { pigs: 1 }, out: 'meat', rate: 2 }, text: 'Mięso ze świń.' },
      { name: 'Wołowina', recipe: { in: { cattle: 0.9 }, out: 'meat', rate: 2 }, text: 'Mięso z bydła. Potrzebuje trochę mniej zwierząt.' },
      { name: 'Skóry', recipe: { in: { cattle: 0.8 }, out: 'leather', rate: 1.6 }, text: 'Garbowane skóry na buty.' },
    ],
  },
  textile: {
    title: 'Z czego tka', price: 6_000,
    list: [
      { name: 'Z wełny', recipe: { in: { wool: 0.9 }, out: 'cloth', rate: 1.8 }, text: 'Ciepłe tkaniny z owczej wełny.' },
      { name: 'Syntetyczne', recipe: { in: { plastic: 0.6 }, out: 'cloth', rate: 1.6 }, text: 'Włókno z plastiku, gdy w okolicy nie ma owiec.' },
    ],
  },
  garment: {
    title: 'Co szyje', price: 8_000,
    list: [
      { name: 'Ubrania', recipe: { in: { cloth: 0.9 }, out: 'clothes', rate: 1.5 }, text: 'Koszulki, kurtki, spodnie i sukienki.' },
      { name: 'Buty', recipe: { in: { leather: 0.9 }, out: 'shoes', rate: 1.3 }, text: 'Droższe od ubrań, ale powstają wolniej.' },
    ],
  },
  restaurant: {
    title: 'Kuchnia', price: 4_000,
    list: [
      { name: 'Kuchnia domowa', recipe: { in: { spuds: 0.5, greens: 0.4 }, out: 'meal', rate: 0.8 }, text: 'Z ziemniaków i warzyw. Najtańsza.' },
      { name: 'Pizzeria', recipe: { in: { bread: 0.5, milk: 0.4 }, out: 'meal', rate: 0.85 }, text: 'Z ciasta i sera. Najszybsza.' },
      { name: 'Bistro', recipe: { in: { bread: 0.4, greens: 0.5 }, out: 'meal', rate: 0.82 }, text: 'Kanapki i sałatki.' },
      { name: 'Grill', recipe: { in: { meat: 0.45, spuds: 0.4 }, out: 'meal', rate: 0.95 }, text: 'Steki i kotlety z ziemniakami. Najdroższe produkty, ale najwięcej gości.' },
    ],
  },
  packer: {
    title: 'Co pakuje', price: 5_000,
    list: [
      { name: 'Mleko', recipe: { in: { rawmilk: 1 }, out: 'milk', rate: 4.5 }, text: 'Rozlewa mleko do kartonów.' },
      { name: 'Ziemniaki', recipe: { in: { potato: 1 }, out: 'spuds', rate: 4.5 }, text: 'Myje, sortuje i pakuje do worków.' },
      { name: 'Warzywa', recipe: { in: { veg: 1 }, out: 'greens', rate: 4.5 }, text: 'Układa warzywa w skrzynkach.' },
    ],
  },
};
/** Tyle dni rośnie nowy zasiew, gdy farma zmienia uprawę. */
export const SOW_DAYS = 25;
/** Tyle linii ma zakład na najwyższym poziomie. */
export const UNITS = 6;
/** Zakłady przemysłowe rosną do szóstego poziomu, a farmy, sklepy i usługi do trzeciego. */
export const topLevel = (type: SiteType): number => (SITES[type].recipe && !['farm', 'dairy', 'ranch', 'restaurant', 'hotel'].includes(type) ? UNITS : 3);
/** Branże lokali w centrum handlowym i supermarketów. Sklep z jednym rodzajem towaru przyciąga po niego więcej klientów (`pull`) niż sklep ze wszystkim. */
export type MallTrade = 'food' | 'drug' | 'electro' | 'home' | 'play' | 'books' | 'wear' | 'deli' | 'all';
export type MarketTrade = 'mixed' | 'food' | 'home' | 'build' | 'wear' | 'electro';
export type Trade = MallTrade | MarketTrade;
interface TradeDef {
  name: string;
  accepts: Retail[];
  pull: number;
  text: string;
  /** Tylko supermarket: cena i opis sali w tej branży. */
  price?: number;
}
export const TRADES: Record<MallTrade, TradeDef> = {
  food: { name: 'Delikatesy', accepts: ['bread', 'milk', 'greens', 'spuds', 'drinks', 'sweets'], pull: 1, text: 'Codzienne zakupy, więc ruch jest przez cały dzień.' },
  electro: { name: 'Elektronika', accepts: ['tv', 'agd'], pull: 1.1, text: 'Drogie towary i ściana włączonych ekranów.' },
  home: { name: 'Dom i warsztat', accepts: ['tools', 'furniture'], pull: 1.1, text: 'Meble i narzędzia dla nowych mieszkań.' },
  play: { name: 'Zabawki i rowery', accepts: ['toys', 'bikes'], pull: 1.3, text: 'Rodziny z dziećmi chętnie tu zaglądają.' },
  drug: { name: 'Drogeria', accepts: ['soap', 'cosmetics'], pull: 1.5, text: 'Chemia i kosmetyki. Prawie każdy coś kupi.' },
  books: { name: 'Księgarnia', accepts: ['books', 'games', 'notes'], pull: 1.2, text: 'Książki, planszówki i zeszyty po drodze z zakupów.' },
  wear: { name: 'Moda', accepts: ['clothes', 'shoes'], pull: 1.4, text: 'Ubrania i buty. Po to najczęściej jeździ się do galerii.' },
  deli: { name: 'Mięso i wędliny', accepts: ['meat', 'ham'], pull: 1.4, text: 'Chłodnicza lada i haki z kiełbasą, tuż obok reszty zakupów.' },
  all: { name: 'Dom towarowy', accepts: ['bread', 'milk', 'greens', 'spuds', 'soap', 'furniture', 'tools', 'toys', 'bikes', 'tv', 'agd'], pull: 0.85, text: 'Wszystko w jednym miejscu. Mieści się tylko w dużym lokalu.' },
};
/** Branża, z którą lokal czeka na kupca: duży lokal, potem pięć małych. */
export const UNIT_TRADES: Trade[] = ['food', 'electro', 'play', 'home', 'drug', 'wear'];
/** Supermarket sprzedaje wszystkiego po trochu albo jest wielką halą jednej branży. */
export const MARKETS: Record<MarketTrade, TradeDef> = {
  mixed: { name: 'Supermarket', accepts: SITES.supermarket.accepts as Retail[], pull: 1, text: SITES.supermarket.text },
  food: { name: 'Supermarket spożywczy', accepts: ['bread', 'milk', 'greens', 'spuds', 'meat', 'ham', 'chips', 'drinks', 'sweets'], pull: 1.15, price: 100_000, text: 'Samo jedzenie: dłuższe lady, więcej świeżych warzyw i pełne alejki przekąsek.' },
  home: { name: 'Supermarket meblowy', accepts: ['furniture', 'tv', 'agd'], pull: 1.15, price: 130_000, text: 'Urządzone pokoje do obejrzenia, a pod ścianą telewizory i AGD.' },
  build: { name: 'Market budowlany', accepts: ['tiles', 'planks', 'roofing', 'tools'], pull: 1.1, price: 125_000, text: 'Hala z płytkami, podłogami, dachówką i ścianą narzędzi.' },
  wear: { name: 'Supermarket odzieżowy', accepts: ['clothes', 'shoes'], pull: 1.1, price: 115_000, text: 'Wieszaki od ściany do ściany i półki pełne butów.' },
  electro: { name: 'Supermarket elektroniczny', accepts: ['tv', 'agd'], pull: 1.2, price: 130_000, text: 'Ściana włączonych ekranów i alejki pralek i lodówek.' },
};
export const tradesOf = (type: SiteType): Trade[] => (type === 'supermarket' ? (Object.keys(MARKETS) as Trade[]) : (Object.keys(TRADES) as MallTrade[]).filter((t) => type === 'anchor' || (type === 'unit' && t !== 'all')));
export const tradeDef = (type: SiteType, trade: Trade): TradeDef => (type === 'supermarket' ? MARKETS[trade as MarketTrade] : TRADES[trade as MallTrade]);
/** Punkt razem z tym, co ustawiono na jego liniach; `recipe` to pierwsza z nich. */
const variants = new Map<string, SiteDef>();
export function defOf(type: SiteType, lines: number | readonly number[] = 0, trade: Trade | null = null): SiteDef {
  const base = SITES[type];
  if (trade) {
    const t = tradeDef(type, trade);
    let d = variants.get(type + trade);
    if (!d) variants.set(type + trade, (d = { ...base, name: t.name, accepts: t.accepts, sells: t.accepts, pull: base.pull! * t.pull, price: t.price ?? base.price, text: type === 'supermarket' ? t.text : base.text }));
    return d;
  }
  if (!base.recipe) return base.pull ? (base.sells ??= base.accepts as Retail[], base) : base;
  const on = typeof lines === 'number' ? [lines] : lines;
  const key = type + on.join();
  let d = variants.get(key);
  if (!d) {
    const recipes = on.map((l) => LINES[type as Works]?.list[l]?.recipe ?? base.recipe!);
    if (type === 'packer') {
      // centrum logistyczne pakuje naraz wszystko, co przywieziono, a gotowy towar sklepowy tylko przeładowuje
      const all = LINES.packer!.list.map((l) => l.recipe);
      const goods = RETAIL_IDS.filter((p) => p !== 'car' && !isService(p)) as Product[];
      d = { ...base, recipe: recipes[0]!, recipes: all, makes: goods, accepts: [...new Set([...all.flatMap((r) => Object.keys(r.in) as Product[]), ...goods])] };
    } else d = { ...base, recipe: recipes[0]!, recipes, makes: [...new Set(recipes.map((r) => r.out))], accepts: [...new Set(recipes.flatMap((r) => Object.keys(r.in) as Product[]))] };
    // hala ma ekspozycje wszystkiego, co potrafi robić, więc zmiana linii nie zamyka półki z resztą zapasu
    if (base.pull) d.sells = (isService(base.recipe.out) ? d.makes : LINES[type as Works]!.list.map((l) => l.recipe.out)) as Retail[];
    variants.set(key, d);
  }
  return d;
}
/** Kto robi dany towar i z jaką linią. */
export const MAKERS = Object.fromEntries(
  (Object.keys(SITES) as SiteType[]).flatMap((t) => (LINES[t as Works]?.list ?? [{ recipe: SITES[t].recipe }]).map((l, line) => [l.recipe?.out, { type: t as Works, line }] as const)).filter(([p]) => p).reverse(),
) as Record<Product, { type: Works; line: number }>;

export interface HqDef {
  name: string;
  sprite: string;
  /** Ile punktów firma może mieć naraz. */
  sites: number;
  /** O ile taniej utrzymuje się punkty w mieście centrali. */
  saving: number;
  price: number;
  upkeep: number; // zł na dzień
  days: number; // budowa
  /** Tylu nowych mieszkańców ściągają miejsca pracy. */
  people: number;
}
/** Poziomy centrali. Biuro (`hq`) rośnie do trzeciego, duży teren (`hqbig`) zaczyna od czwartego. */
export const HQ: HqDef[] = [
  { name: 'Małe biuro', sprite: 'hq1', sites: 6, saving: 0.1, price: 45_000, upkeep: 50, days: 0, people: 400 },
  { name: 'Biurowiec', sprite: 'hq2', sites: 12, saving: 0.14, price: 120_000, upkeep: 130, days: 40, people: 1800 },
  { name: 'Wieża firmowa', sprite: 'hq', sites: 20, saving: 0.18, price: 320_000, upkeep: 300, days: 55, people: 4500 },
  { name: 'Centrum firmy', sprite: 'hq4', sites: 32, saving: 0.22, price: 850_000, upkeep: 650, days: 70, people: 9000 },
  { name: 'Wieżowiec firmy', sprite: 'hq5', sites: 999, saving: 0.26, price: 1_900_000, upkeep: 1200, days: 90, people: 16_000 },
];
export const HQ_TOP = { hq: 3, hqbig: 5 } as const;
export const UPGRADE_DAYS = 20;

/** Reklama w mieście: umowa na pół roku, każda podnosi przychód sklepów firmy w tym mieście. */
export const AD_DAYS = 180;
export const ADS: Record<AdKind, { name: string; many: string; pull: number; text: string }> = {
  bus: { name: 'Linia autobusowa', many: 'Autobusy', pull: 0.85, text: 'Tablice na bokach i dachach autobusów jednej linii.' },
  tram: { name: 'Linia tramwajowa', many: 'Tramwaje', pull: 1, text: 'Tablice na wszystkich wagonach jednej linii.' },
  stop: { name: 'Przystanek', many: 'Przystanki', pull: 0.65, text: 'Podświetlany plakat i wiata w barwach firmy.' },
  metro: { name: 'Wejście do metra', many: 'Wejścia do metra', pull: 1.05, text: 'Słup reklamowy przy wejściu do metra.' },
  billboard: { name: 'Billboard', many: 'Billboardy', pull: 0.8, text: 'Wielka tablica przy ulicy.' },
  way: { name: 'Billboard przy autostradzie', many: 'Billboardy przy autostradach', pull: 1.2, text: 'Wielka tablica przy autostradzie. Widzą ją kierowcy z całego kraju, a działa w najbliższym mieście.' },
};
export const AD_KINDS = Object.keys(ADS) as AdKind[];

/** Funkcja miasta: co się w nim lepiej udaje i na co jest większy popyt. */
export const CITY_ROLE: Record<CityKind, { bonus: Partial<Record<SiteType, number>>; demand: Record<Retail, number>; text: string }> = {
  capital: { bonus: {}, demand: { bread: 1.1, milk: 1.1, spuds: 1, greens: 1.4, soap: 1.1, furniture: 1.5, toys: 1.3, tools: 1, bikes: 1, tv: 1.3, agd: 1.3, car: 1.4, books: 1.5, games: 1.3, notes: 1.3, scooters: 1.4, mopeds: 1.2, fitness: 1.5, kayaks: 0.8, tents: 0.9, meal: 1.8, stay: 2, chips: 1.2, drinks: 1.3, sweets: 1.4, cosmetics: 1.7, tiles: 1.4, planks: 1.4, roofing: 0.9, meat: 1.1, ham: 1.2, clothes: 1.7, shoes: 1.6 }, text: 'Najwięcej klientów w kraju. Najlepiej schodzą tu meble i samochody.' },
  metro: { bonus: { printer: 1.1, electro: 1.1, garment: 1.2 }, demand: { bread: 1.1, milk: 1.1, spuds: 1.1, greens: 1.2, soap: 1.1, furniture: 1.3, toys: 1.2, tools: 1.1, bikes: 1.2, tv: 1.2, agd: 1.2, car: 1.3, books: 1.2, games: 1.2, notes: 1.1, scooters: 1.3, mopeds: 1.2, fitness: 1.3, kayaks: 0.7, tents: 1, meal: 1.5, stay: 1.5, chips: 1.3, drinks: 1.4, sweets: 1.3, cosmetics: 1.4, tiles: 1.3, planks: 1.3, roofing: 0.9, meat: 1.2, ham: 1.2, clothes: 1.5, shoes: 1.4 }, text: 'Dużo klientów na wszystko, najchętniej na meble, samochody i obiady poza domem.' },
  port: { bonus: { furniture: 1.25, chem: 1.2 }, demand: { bread: 1.1, milk: 1, spuds: 1, greens: 1.1, soap: 1, furniture: 1, toys: 1, tools: 1, bikes: 1, tv: 1, agd: 1, car: 1, books: 1, games: 1, notes: 1, scooters: 1.1, mopeds: 1.2, fitness: 1, kayaks: 1.6, tents: 1, meal: 1.4, stay: 1.6, chips: 1.1, drinks: 1.2, sweets: 1.1, cosmetics: 1.1, tiles: 1.2, planks: 1.1, roofing: 1, meat: 1, ham: 1, clothes: 1.1, shoes: 1.1 }, text: 'Eksport i import morzem. Fabryka mebli i zakład chemiczny pracują tu szybciej.' },
  industry: { bonus: { steel: 1.3, tools: 1.3, carplant: 1.3, sportworks: 1.2, textile: 1.2, meatworks: 1.15 }, demand: { bread: 1.2, milk: 0.9, spuds: 1.4, greens: 0.8, soap: 1.2, furniture: 0.8, toys: 1, tools: 1.5, bikes: 1, tv: 1, agd: 1.1, car: 0.9, books: 0.8, games: 1, notes: 1, scooters: 0.9, mopeds: 1.2, fitness: 1, kayaks: 0.5, tents: 0.9, meal: 1.1, stay: 0.9, chips: 1.4, drinks: 1.3, sweets: 1.1, cosmetics: 0.8, tiles: 1.1, planks: 0.9, roofing: 1.2, meat: 1.4, ham: 1.3, clothes: 0.9, shoes: 1 }, text: 'Huty, fabryki narzędzi i samochodów pracują tu o 30% szybciej.' },
  mining: { bonus: { coal: 1.3, iron: 1.3 }, demand: { bread: 1.4, milk: 1.1, spuds: 1.5, greens: 0.8, soap: 1.4, furniture: 0.7, toys: 1.1, tools: 1.3, bikes: 0.7, tv: 0.9, agd: 1.1, car: 0.7, books: 0.7, games: 1, notes: 0.9, scooters: 0.7, mopeds: 1, fitness: 0.8, kayaks: 0.4, tents: 0.8, meal: 1, stay: 0.6, chips: 1.4, drinks: 1.4, sweets: 1.1, cosmetics: 0.7, tiles: 0.9, planks: 0.8, roofing: 1.2, meat: 1.5, ham: 1.4, clothes: 0.8, shoes: 1.1 }, text: 'Kopalnie wydobywają o 30% więcej. Szybko schodzi tu pieczywo.' },
  farming: { bonus: { farm: 1.3, mill: 1.3, dairy: 1.3, packer: 1.2, ranch: 1.3, abattoir: 1.2 }, demand: { bread: 0.7, milk: 0.5, spuds: 0.4, greens: 0.4, soap: 1, furniture: 0.8, toys: 1, tools: 1.5, bikes: 1.1, tv: 1, agd: 1, car: 0.8, books: 0.6, games: 0.8, notes: 0.8, scooters: 0.6, mopeds: 1.2, fitness: 0.4, kayaks: 0.8, tents: 0.7, meal: 0.7, stay: 0.5, chips: 0.8, drinks: 0.9, sweets: 1.1, cosmetics: 0.8, tiles: 1, planks: 1, roofing: 1.4, meat: 0.5, ham: 0.8, clothes: 0.9, shoes: 1.1 }, text: 'Farmy i młyny dają o 30% więcej, centra logistyczne o 20%. Dobrze schodzą narzędzia.' },
  forest: { bonus: { sawmill: 1.3, furniture: 1.15, papermill: 1.3 }, demand: { bread: 1.2, milk: 1.2, spuds: 1.1, greens: 1.1, soap: 1, furniture: 0.6, toys: 1.2, tools: 1.1, bikes: 1.2, tv: 0.9, agd: 1, car: 0.8, books: 0.8, games: 1.1, notes: 0.9, scooters: 0.7, mopeds: 0.9, fitness: 0.5, kayaks: 1.5, tents: 1.7, meal: 0.8, stay: 1, chips: 0.9, drinks: 0.9, sweets: 1.1, cosmetics: 0.8, tiles: 0.9, planks: 0.7, roofing: 1.4, meat: 1.1, ham: 1.2, clothes: 0.9, shoes: 1.2 }, text: 'Tartaki i papiernie pracują o 30% wydajniej. Dobrze schodzą namioty i kajaki.' },
  tech: { bonus: { electro: 1.3, chem: 1.15, printer: 1.3 }, demand: { bread: 1, milk: 1.2, spuds: 0.8, greens: 1.4, soap: 1, furniture: 1, toys: 1, tools: 0.8, bikes: 1.5, tv: 1.6, agd: 1.2, car: 1.1, books: 1.8, games: 1.6, notes: 1.8, scooters: 1.6, mopeds: 1.3, fitness: 1.4, kayaks: 1, tents: 1.4, meal: 1.5, stay: 1.2, chips: 1.6, drinks: 1.5, sweets: 1.2, cosmetics: 1.1, tiles: 1, planks: 1.1, roofing: 0.8, meat: 0.8, ham: 0.9, clothes: 1.4, shoes: 1.4 }, text: 'Fabryki elektroniki pracują tu o 30% szybciej. Dobrze schodzą telewizory i książki.' },
  resort: { bonus: { dairy: 1.2 }, demand: { bread: 1.3, milk: 1.4, spuds: 0.8, greens: 1.5, soap: 0.9, furniture: 1.1, toys: 1.2, tools: 0.6, bikes: 1.4, tv: 1.2, agd: 0.9, car: 1.3, books: 1.3, games: 1.3, notes: 0.7, scooters: 1.2, mopeds: 1.2, fitness: 1.4, kayaks: 2.4, tents: 2, meal: 2.6, stay: 3.6, chips: 1.1, drinks: 1.4, sweets: 1.5, cosmetics: 1.5, tiles: 1.2, planks: 1.2, roofing: 1, meat: 1.1, ham: 1.2, clothes: 1.3, shoes: 1.1 }, text: 'Klienci wydają tu dużo na jedzenie i samochody.' },
  town: { bonus: { farm: 1.15, dairy: 1.15, ranch: 1.15 }, demand: { bread: 1.2, milk: 0.9, spuds: 0.8, greens: 0.8, soap: 1.1, furniture: 0.8, toys: 1, tools: 1.3, bikes: 1.2, tv: 1, agd: 1, car: 0.8, books: 0.7, games: 0.9, notes: 0.9, scooters: 0.7, mopeds: 1.3, fitness: 0.5, kayaks: 0.9, tents: 0.9, meal: 0.8, stay: 0.6, chips: 1, drinks: 1, sweets: 1, cosmetics: 0.7, tiles: 0.8, planks: 0.8, roofing: 1.4, meat: 1, ham: 1.2, clothes: 1, shoes: 1 }, text: 'Mało sklepów i mała konkurencja. Farmy dają tu o 15% więcej.' },
};

export const LEVELS = [
  { rate: 1, upkeep: 1 },
  { rate: 1.7, upkeep: 1.4 },
  { rate: 2.6, upkeep: 1.9 },
  { rate: 3.6, upkeep: 2.5 },
  { rate: 4.7, upkeep: 3.1 },
  { rate: 5.9, upkeep: 3.7 },
];
/** Jak daleko od punktu na danym poziomie wożą samochody, w metrach. Pociągi, port i lotnisko są bez ograniczeń. */
export const REACH = [1800, 2800, 4200];
export const WORKS_STORE = 80; // magazyn zakładu na poziom

export interface VehicleDef {
  name: string;
  price: number;
  capacity: number;
  speed: number; // m/s
  upkeep: number;
  /** Wagon jeździ w ogólnych pociągach, a nie sam. */
  rail: boolean;
}
export const VEHICLES: Record<VehicleKind, VehicleDef> = {
  van: { name: 'Dostawczak', price: 11_000, capacity: 11, speed: 31, upkeep: 11, rail: false },
  truck_small: { name: 'Furgon', price: 18_000, capacity: 20, speed: 27, upkeep: 18, rail: false },
  truck_mid: { name: 'Ciężarówka zabudowana', price: 29_000, capacity: 31, speed: 25, upkeep: 26, rail: false },
  truck_big: { name: 'Ciężarówka', price: 42_000, capacity: 44, speed: 24, upkeep: 34, rail: false },
  semi: { name: 'Ciągnik z naczepą', price: 76_000, capacity: 80, speed: 23, upkeep: 56, rail: false },
  wagon: { name: 'Własny wagon', price: 26_000, capacity: 40, speed: 40, upkeep: 9, rail: true },
};
export const VEHICLE_KINDS = Object.keys(VEHICLES) as VehicleKind[];

/** Ogólne pociągi: jeżdżą po stałych liniach, a firmy doczepiają do nich swoje wagony. */
export const WAY_SPEED = 1.6; // o tyle szybciej jedzie się autostradą
export const TRAIN = { speed: 40, dwell: 5, cars: 9, every: 2600, fee: 8 }; // m/s, s postoju, najwięcej wagonów firm, m między pociągami, zł za tonę i kilometr
export const WAGONS_MAX = 6; // tyle wagonów można kupić na jedną trasę naraz
export type WagonType = 'hopper' | 'van' | 'open' | 'tank' | 'box';
export const WAGON_OF: Record<Product, WagonType> = {
  grain: 'hopper', rye: 'hopper', potato: 'hopper', veg: 'van', rawmilk: 'tank', coal: 'hopper', ore: 'hopper', wood: 'open', steel: 'open', car: 'open', oil: 'tank', milk: 'van', spuds: 'van', greens: 'van', bread: 'van', furniture: 'van', tools: 'box', plastic: 'box', tv: 'box', toys: 'box', bikes: 'van', soap: 'box', agd: 'box',
  paper: 'box', books: 'van', games: 'van', notes: 'van', scooters: 'van', mopeds: 'box', fitness: 'box', kayaks: 'open', tents: 'van', chips: 'van', drinks: 'van', sweets: 'van', cosmetics: 'van', tiles: 'box', planks: 'open', roofing: 'box', pigs: 'van', cattle: 'van', wool: 'van', meat: 'van', ham: 'van', leather: 'van', cloth: 'van', clothes: 'van', shoes: 'van', meal: 'van', stay: 'van',
};
export const WAGON_LENGTH: Record<WagonType, number> = { hopper: 7, van: 6.5, open: 6, tank: 6.2, box: 9 };

// --- handel zagraniczny ---------------------------------------------------------------
export type Partner = 'germany' | 'sweden' | 'britain' | 'china' | 'usa';
export interface PartnerDef {
  name: string;
  /** Dni w drodze statkiem i samolotem. */
  sea: number;
  air: number;
  /** Co kupuje i co sprzedaje, jako krotność zwykłej ceny skupu w porcie. */
  buys: Partial<Record<Product, number>>;
  sells: Partial<Record<Product, number>>;
}
export const PARTNERS: Record<Partner, PartnerDef> = {
  germany: { name: 'Niemcy', sea: 12, air: 2, buys: { bread: 1.28, milk: 1.3, greens: 1.3, potato: 1.5, furniture: 1.25, toys: 1.4, coal: 1.55, plastic: 1.25, paper: 1.3, games: 1.35, tents: 1.25, roofing: 1.3, cosmetics: 1.25 }, sells: { mopeds: 1.3, steel: 1.38, tools: 1.3, tv: 1.34 } },
  sweden: { name: 'Szwecja', sea: 9, air: 2, buys: { grain: 1.6, rye: 1.6, bread: 1.32, greens: 1.38, plastic: 1.28, bikes: 1.35, tv: 1.22, car: 1.2, books: 1.25, kayaks: 1.35, sweets: 1.35, tiles: 1.35 }, sells: { paper: 1.1, wood: 1.15, ore: 1.15, furniture: 1.32, steel: 1.42 } },
  britain: { name: 'Wielka Brytania', sea: 16, air: 3, buys: { milk: 1.42, spuds: 1.5, greens: 1.42, soap: 1.4, furniture: 1.3, coal: 1.65, tools: 1.22, car: 1.24, books: 1.3, scooters: 1.3, mopeds: 1.28, planks: 1.4, chips: 1.4 }, sells: { oil: 1.2, bread: 1.3, plastic: 1.38 } },
  china: { name: 'Chiny', sea: 42, air: 5, buys: { grain: 1.95, rye: 1.8, wood: 1.9, ore: 1.95, milk: 1.55, steel: 1.3, car: 1.34, paper: 1.6, cosmetics: 1.45, drinks: 1.5 }, sells: { fitness: 1.12, scooters: 1.12, tents: 1.1, tv: 1.12, agd: 1.14, toys: 1.12, tools: 1.14, plastic: 1.12, furniture: 1.15 } },
  usa: { name: 'Stany Zjednoczone', sea: 32, air: 4, buys: { furniture: 1.42, tools: 1.32, steel: 1.28, bikes: 1.3, agd: 1.3, tv: 1.28, wood: 1.75, kayaks: 1.35, fitness: 1.3, games: 1.32, planks: 1.6 }, sells: { grain: 1, oil: 1, coal: 1.05, milk: 1.3 } },
};
export const PARTNER_IDS = Object.keys(PARTNERS) as Partner[];
/** Kontener mieści 20 t. Własny kosztuje raz, a potem płaci się tylko część frachtu. */
export const BOX = { load: 20, price: 8_000, base: 1_300, perDay: 45, own: 0.35, max: 12 };
/** Fracht lotniczy liczy się od tony. */
export const AIR = { load: 5, base: 260, perDay: 70, max: 8 };
/** Umowa eksportowa: tyle dni na dowiezienie towaru, potem kara od brakującej części. */
export const EXPORT_DAYS = 150;
export const EXPORT_FINE = 0.1;
/** Po tylu tonach w krótkim czasie cena u partnera pogarsza się o ćwierć. */
export const GLUT = { full: 500, drop: 0.25, fade: 0.985 };
/** Rozkład ogólnych statków i samolotów: dni od pojawienia się na horyzoncie. */
export const SHIPS = { count: 3, every: 19, dock: 20, unload: 23, leave: 30, gone: 50, shift: 22 };
export const PLANES = { every: 12, land: 2.4, unload: 5, leave: 7, gone: 11.2, shift: 3 };

export interface CarDef {
  name: string;
  /** Cena względem zwykłej ceny samochodu. */
  value: number;
  /** Ile blachy i plastiku idzie na tonę względem zwykłego auta. */
  material: number;
  /** Tempo produkcji. */
  pace: number;
  design: number; // zł za projekt
  taste: Partial<Record<CityKind, number>>; // gdzie klienci chcą go bardziej albo mniej; bez wpisu 1
  text: string;
}
export const CARS: Record<CarModel, CarDef> = {
  mini: { name: 'Miejskie', value: 0.84, material: 0.8, pace: 1.25, design: 40_000, taste: { capital: 1.1, tech: 1.15, farming: 0.85 }, text: 'Małe i tanie. Najszybciej schodzi z taśmy.' },
  sedan: { name: 'Sedan', value: 1, material: 1, pace: 1, design: 60_000, taste: { capital: 1.15, port: 1.15, resort: 1.1 }, text: 'Zwykłe auto dla każdego.' },
  kombi: { name: 'Kombi', value: 1.08, material: 1.08, pace: 0.96, design: 80_000, taste: { mining: 1.4, industry: 1.35, forest: 1.2, capital: 0.95, resort: 0.9 }, text: 'Rodzinne, z dużym bagażnikiem.' },
  van: { name: 'Bus', value: 1.04, material: 0.98, pace: 1.02, design: 75_000, taste: { industry: 1.4, port: 1.35, farming: 1.1, resort: 0.75, capital: 0.95 }, text: 'Dla rzemieślników i dużych rodzin.' },
  pickup: { name: 'Pickup', value: 1.14, material: 1.15, pace: 0.94, design: 95_000, taste: { farming: 1.7, forest: 1.6, mining: 1.35, capital: 0.6, tech: 0.75, resort: 0.8 }, text: 'Do pracy w polu, w lesie i na budowie.' },
  suv: { name: 'Terenowe', value: 1.32, material: 1.28, pace: 0.84, design: 150_000, taste: { resort: 1.35, tech: 1.3, forest: 1.15, capital: 1.1, mining: 0.75 }, text: 'Duże i drogie. Lubią je turyści i inżynierowie.' },
  sport: { name: 'Sportowe', value: 1.85, material: 1.2, pace: 0.6, design: 260_000, taste: { capital: 1.25, resort: 1.4, tech: 1.15, farming: 0.4, mining: 0.45, industry: 0.6, forest: 0.5, port: 0.8 }, text: 'Najdroższe. Powstaje powoli, ale zarabia najwięcej.' },
};
export const CAR_IDS = Object.keys(CARS) as CarModel[];
export const DESIGN_DAYS = 40;
/** Odświeżenie modelu kosztuje tę część projektu, a można je zrobić po pół roku. */
export const FACELIFT = { cost: 0.45, after: 180 };

/** perHead: tony dziennie na mieszkańca w całym mieście, razem z konkurencją. */
export const RETAIL: Record<Retail, { ref: number; perHead: number; weight: number }> = {
  bread: { ref: 1400, perHead: 0.00016, weight: 0.2 },
  milk: { ref: 1150, perHead: 0.00016, weight: 0.16 },
  spuds: { ref: 620, perHead: 0.00015, weight: 0.1 },
  greens: { ref: 1050, perHead: 0.00013, weight: 0.13 },
  soap: { ref: 1650, perHead: 0.00009, weight: 0.05 },
  furniture: { ref: 2100, perHead: 0.00008, weight: 0.12 },
  toys: { ref: 2900, perHead: 0.000045, weight: 0.04 },
  tools: { ref: 4000, perHead: 0.00006, weight: 0.11 },
  bikes: { ref: 4300, perHead: 0.000035, weight: 0.04 },
  tv: { ref: 5200, perHead: 0.00005, weight: 0.1 },
  agd: { ref: 5000, perHead: 0.00005, weight: 0.05 },
  car: { ref: 8600, perHead: 0.000045, weight: 0.08 },
  books: { ref: 3300, perHead: 0.00006, weight: 0.05 },
  games: { ref: 3700, perHead: 0.00003, weight: 0.03 },
  notes: { ref: 2200, perHead: 0.00005, weight: 0.03 },
  scooters: { ref: 4200, perHead: 0.00003, weight: 0.03 },
  mopeds: { ref: 6500, perHead: 0.00003, weight: 0.04 },
  fitness: { ref: 4300, perHead: 0.00003, weight: 0.03 },
  kayaks: { ref: 3800, perHead: 0.000015, weight: 0.01 },
  tents: { ref: 4000, perHead: 0.00002, weight: 0.02 },
  chips: { ref: 1700, perHead: 0.00006, weight: 0.05 },
  drinks: { ref: 1750, perHead: 0.00009, weight: 0.08 },
  sweets: { ref: 2300, perHead: 0.00006, weight: 0.06 },
  cosmetics: { ref: 3000, perHead: 0.00004, weight: 0.04 },
  tiles: { ref: 1950, perHead: 0.00005, weight: 0.04 },
  planks: { ref: 1600, perHead: 0.00006, weight: 0.04 },
  roofing: { ref: 2050, perHead: 0.00004, weight: 0.03 },
  meat: { ref: 1650, perHead: 0.00012, weight: 0.12 },
  ham: { ref: 2450, perHead: 0.00008, weight: 0.08 },
  clothes: { ref: 3250, perHead: 0.00007, weight: 0.09 },
  shoes: { ref: 3700, perHead: 0.00004, weight: 0.05 },
  meal: { ref: 3300, perHead: 0.00004, weight: 0.06 },
  stay: { ref: 5200, perHead: 0.00002, weight: 0.04 },
};
export const RETAIL_IDS = Object.keys(RETAIL) as Retail[];
/** Siła drobnych sklepów, które nie należą do żadnej firmy. */
export const LOCAL_PULL = 1.1;

export const DAY_SECONDS = 3; // tyle trwa dzień gry przy prędkości x1
export const DAYS_PER_MONTH = 30;
export const START_MONEY = 350_000;
/** Gotówka w grze testowej: tyle, żeby pieniądze nigdy nie przeszkadzały w sprawdzaniu gry. */
export const TEST_MONEY = 1_000_000_000;
export const LOAN_STEP = 50_000;
export const LOAN_MAX = 500_000;
export const LOAN_RATE = 0.01; // miesięcznie
export const LOAD_SPEED = 8; // t na sekundę
export const SELL_BACK = 0.6; // tyle ceny wraca przy sprzedaży

// --- firmy ---------------------------------------------------------------------------
/** Pierwsze kolory są tak dobrane, żeby odróżniały je także osoby z daltonizmem. */
export const COLORS = ['#c8322b', '#1f6fd1', '#e08a00', '#1b8f5a', '#8a3fc0', '#0e9aa7', '#d6438a', '#6b4a35', '#b59a00', '#2b2f36'];
/** Znaki firmowe: ścieżki SVG w polu 24 x 24. */
export const LOGOS: Record<string, string> = {
  gwiazda: 'M12 2.2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.4l-6.1 3.4 1.4-6.8L2.2 9.3l6.9-.8z',
  korona: 'M2.5 7l5 4L12 4l4.5 7 5-4-2 11h-15zM4.6 19.6h14.8V21H4.6z',
  kolo: 'M12 2.5a9.5 9.5 0 100 19 9.5 9.5 0 000-19zm0 4a5.5 5.5 0 110 11 5.5 5.5 0 010-11zm0 3.4a2.1 2.1 0 100 4.2 2.1 2.1 0 000-4.2z',
  gora: 'M1.5 20L9 6.5l4 6.6 2.4-3.6L22.5 20z',
  lisc: 'M20.8 3.2C9 3.2 3.4 8.6 3.4 14.8c0 1.6.4 3 1.1 4.1L2.8 21l1.5 1.1 1.8-2.2c1 .6 2.2.9 3.6.9 6.6 0 11.1-6.2 11.1-17.600zM7.700 17.800c2.300-4 5.300-7 9-9.100-3 3-5.400 6.200-7.200 9.800z',
  piorun: 'M13.800 1.800L4.200 13.800h6.200L8.600 22.200l11.200-13h-6.700z',
  dom: 'M12 2.800L1.800 12h3v9h5.400v-6h3.600v6h5.400v-9h3z',
  tarcza: 'M12 2l8.500 3v6.500c0 5.200-3.600 8.900-8.500 10.500-4.900-1.600-8.500-5.300-8.500-10.500V5z',
};
export const LOGO_IDS = Object.keys(LOGOS);

/** Podpowiedzi nazwy dla nowej firmy. */
export const DEFAULT_NAMES = ['Moja Firma', 'Polski Handel', 'Nowa Era', 'Trzy Mosty', 'Złoty Kłos', 'Wschód i Spółka'];

export interface RivalDef {
  name: string;
  logo: string;
  /** Towary, od których firma zaczyna, w kolejności chęci. */
  focus: Retail[];
  text: string;
}
export const RIVALS: RivalDef[] = [
  { name: 'Orzeł Holding', logo: 'korona', focus: ['bread', 'meat', 'tools', 'car', 'shoes', 'tiles'], text: 'Stara firma rodzinna. Zaczyna od chleba, marzy o samochodach.' },
  { name: 'Mlekowit', logo: 'kolo', focus: ['milk', 'greens', 'bread', 'ham', 'meat', 'meal', 'sweets', 'furniture'], text: 'Chce mieć sklep spożywczy na każdej ulicy.' },
  { name: 'Drewex', logo: 'gora', focus: ['furniture', 'spuds', 'milk', 'clothes', 'planks', 'books', 'toys'], text: 'Meble dla całego kraju, najlepiej prosto z własnego lasu.' },
  { name: 'Wolt i Syn', logo: 'piorun', focus: ['tv', 'milk', 'tools', 'agd', 'drinks'], text: 'Elektronika przede wszystkim, nawet na kredyt.' },
  { name: 'Metalpol', logo: 'tarcza', focus: ['tools', 'car', 'bread', 'mopeds'], text: 'Przemysł ciężki: kopalnie, huty i fabryki.' },
];
/** Trudność: gotówka na start i co ile dni konkurenci podejmują decyzje. */
export const LEVELS_AI = {
  easy: { name: 'Spokojna', money: 0.7, pace: 14 },
  normal: { name: 'Zwykła', money: 1, pace: 8 },
  hard: { name: 'Ostra', money: 1.6, pace: 5 },
} as const;
export type Difficulty = keyof typeof LEVELS_AI;
