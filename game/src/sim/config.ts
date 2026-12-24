// Liczby gry w jednym miejscu: towary, zakłady, pojazdy, miasto.

export type Product = 'grain' | 'coal' | 'ore' | 'steel' | 'bread' | 'tools';
export type RetailProduct = 'bread' | 'tools';
export type SiteId = 'coal' | 'iron' | 'farm' | 'mill' | 'steel' | 'tools' | 'shop' | 'export' | 'depot';
export type VehicleKind = 'truck_small' | 'truck_big' | 'train_steam' | 'train_diesel';

export const PRODUCTS: Record<Product, { name: string; export: number; color: string }> = {
  grain: { name: 'Zboże', export: 190, color: '#d9a93a' },
  bread: { name: 'Chleb', export: 700, color: '#c4803d' },
  coal: { name: 'Węgiel', export: 160, color: '#3b3f47' },
  ore: { name: 'Ruda', export: 180, color: '#a8583a' },
  steel: { name: 'Stal', export: 1450, color: '#7f93a6' },
  tools: { name: 'Narzędzia', export: 2500, color: '#3f7f8c' },
};
export const PRODUCT_IDS = Object.keys(PRODUCTS) as Product[];

export interface SiteDef {
  price: number;
  upkeep: number; // zł na dzień
  recipe?: { in: Partial<Record<Product, number>>; out: Product; rate: number }; // rate = szt. na dzień
  accepts: Product[];
  text: string;
}

export const SITES: Record<SiteId, SiteDef> = {
  farm: { price: 70_000, upkeep: 70, recipe: { in: {}, out: 'grain', rate: 1.5 }, accepts: [], text: 'Uprawia pszenicę i kukurydzę. Zboże wozi się do młyna albo na eksport.' },
  mill: { price: 85_000, upkeep: 110, recipe: { in: { grain: 1 }, out: 'bread', rate: 1.5 }, accepts: ['grain'], text: 'Miele zboże i piecze chleb. Potrzebuje stałych dostaw z farmy.' },
  coal: { price: 110_000, upkeep: 120, recipe: { in: {}, out: 'coal', rate: 2 }, accepts: [], text: 'Wydobywa węgiel. Leży przy torach, więc najlepiej obsłuży ją pociąg.' },
  iron: { price: 115_000, upkeep: 120, recipe: { in: {}, out: 'ore', rate: 2 }, accepts: [], text: 'Wydobywa rudę żelaza. Ma własny punkt załadunku na kolei.' },
  steel: { price: 210_000, upkeep: 260, recipe: { in: { coal: 1, ore: 1 }, out: 'steel', rate: 1.8 }, accepts: ['coal', 'ore'], text: 'Z tony węgla i tony rudy wytapia tonę stali.' },
  tools: { price: 180_000, upkeep: 210, recipe: { in: { steel: 1 }, out: 'tools', rate: 1.5 }, accepts: ['steel'], text: 'Przerabia stal na narzędzia, najdroższy towar w grze.' },
  shop: { price: 60_000, upkeep: 110, accepts: ['bread', 'tools'], text: 'Twój sklep w mieście. Ustalasz ceny i walczysz o klientów z konkurencją.' },
  export: { price: 0, upkeep: 0, accepts: ['grain', 'bread', 'coal', 'ore', 'steel', 'tools'], text: 'Skupuje każdy towar po cenie hurtowej. Płaci od razu, ale mniej niż klienci w sklepie.' },
  depot: { price: 0, upkeep: 0, accepts: [], text: 'Tu kupujesz ciężarówki i pociągi.' },
};
export const SITE_IDS = Object.keys(SITES) as SiteId[];

export const LEVELS = [
  { rate: 1, upkeep: 1 },
  { rate: 1.7, upkeep: 1.4 },
  { rate: 2.6, upkeep: 1.9 },
];
export const STORE_PER_LEVEL = 60;

export interface VehicleDef {
  name: string;
  price: number;
  capacity: number;
  speed: number; // m/s
  upkeep: number;
  rail: boolean;
}
export const VEHICLES: Record<VehicleKind, VehicleDef> = {
  truck_small: { name: 'Furgon', price: 18_000, capacity: 10, speed: 16, upkeep: 20, rail: false },
  truck_big: { name: 'Ciężarówka', price: 42_000, capacity: 24, speed: 14, upkeep: 38, rail: false },
  train_steam: { name: 'Parowóz', price: 130_000, capacity: 60, speed: 20, upkeep: 130, rail: true },
  train_diesel: { name: 'Lokomotywa spalinowa', price: 310_000, capacity: 120, speed: 28, upkeep: 220, rail: true },
};
export const VEHICLE_KINDS = Object.keys(VEHICLES) as VehicleKind[];

export const RETAIL: Record<RetailProduct, { ref: number; perHead: number; weight: number }> = {
  bread: { ref: 1300, perHead: 0.0006, weight: 0.6 },
  tools: { ref: 3800, perHead: 0.0004, weight: 0.4 },
};
export const RETAIL_IDS = Object.keys(RETAIL) as RetailProduct[];

export const DAY_SECONDS = 2; // tyle trwa dzień gry przy prędkości x1
export const DAYS_PER_MONTH = 30;
export const START_MONEY = 280_000;
export const START_POPULATION = 4000;
export const LOAN_STEP = 50_000;
export const LOAN_MAX = 500_000;
export const LOAN_RATE = 0.01; // miesięcznie
export const LOAD_SPEED = 5; // t na sekundę
export const RIVAL = 'Ludwik i S-ka';
