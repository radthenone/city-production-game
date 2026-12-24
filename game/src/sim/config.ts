// Liczby gry w jednym miejscu: towary, zakłady, pojazdy, funkcje miast.
import type { CityKind, SiteType } from '../world/catalog';

export type Product = 'grain' | 'wood' | 'coal' | 'ore' | 'steel' | 'bread' | 'furniture' | 'tools';
export type Retail = 'bread' | 'furniture' | 'tools';
export type VehicleKind = 'truck_small' | 'truck_big' | 'loco_steam' | 'loco_diesel';

export const PRODUCTS: Record<Product, { name: string; export: number; color: string }> = {
  grain: { name: 'Zboże', export: 210, color: '#d9a93a' },
  bread: { name: 'Pieczywo', export: 760, color: '#c4803d' },
  wood: { name: 'Drewno', export: 230, color: '#8a6238' },
  furniture: { name: 'Meble', export: 1150, color: '#a5533c' },
  coal: { name: 'Węgiel', export: 180, color: '#3b3f47' },
  ore: { name: 'Ruda', export: 200, color: '#a8583a' },
  steel: { name: 'Stal', export: 1500, color: '#7f93a6' },
  tools: { name: 'Narzędzia', export: 2700, color: '#3f7f8c' },
};
export const PRODUCT_IDS = Object.keys(PRODUCTS) as Product[];
/** Surowce, które można sprowadzić statkiem, i narzut na cenę eksportową. */
export const IMPORTS: Product[] = ['grain', 'wood', 'coal', 'ore', 'steel'];
export const IMPORT_MARKUP = 1.6;

export interface SiteDef {
  name: string;
  price: number;
  upkeep: number; // zł na dzień
  recipe?: { in: Partial<Record<Product, number>>; out: Product; rate: number }; // rate = t na dzień
  accepts: Product[];
  text: string;
}
export const SITES: Record<SiteType, SiteDef> = {
  farm: { name: 'Farma', price: 70_000, upkeep: 60, recipe: { in: {}, out: 'grain', rate: 1.8 }, accepts: [], text: 'Uprawia zboże na okolicznych polach.' },
  mill: { name: 'Młyn i piekarnia', price: 85_000, upkeep: 90, recipe: { in: { grain: 1 }, out: 'bread', rate: 1.8 }, accepts: ['grain'], text: 'Miele zboże i wypieka pieczywo.' },
  sawmill: { name: 'Tartak', price: 75_000, upkeep: 70, recipe: { in: {}, out: 'wood', rate: 1.8 }, accepts: [], text: 'Wycina las i tnie drewno na deski.' },
  furniture: { name: 'Fabryka mebli', price: 120_000, upkeep: 130, recipe: { in: { wood: 1 }, out: 'furniture', rate: 1.6 }, accepts: ['wood'], text: 'Z drewna robi meble, najchętniej kupowane w stolicy.' },
  coal: { name: 'Kopalnia węgla', price: 110_000, upkeep: 110, recipe: { in: {}, out: 'coal', rate: 2.2 }, accepts: [], text: 'Wydobywa węgiel dla hut.' },
  iron: { name: 'Kopalnia rudy', price: 115_000, upkeep: 110, recipe: { in: {}, out: 'ore', rate: 2.2 }, accepts: [], text: 'Wydobywa rudę żelaza dla hut.' },
  steel: { name: 'Huta stali', price: 210_000, upkeep: 240, recipe: { in: { coal: 1, ore: 1 }, out: 'steel', rate: 2 }, accepts: ['coal', 'ore'], text: 'Z tony węgla i tony rudy wytapia tonę stali.' },
  tools: { name: 'Fabryka narzędzi', price: 180_000, upkeep: 190, recipe: { in: { steel: 1 }, out: 'tools', rate: 1.7 }, accepts: ['steel'], text: 'Przerabia stal na narzędzia, najdroższy towar w grze.' },
  store: { name: 'Dom handlowy', price: 60_000, upkeep: 90, accepts: ['bread', 'furniture', 'tools'], text: 'Twój sklep. Ustalasz ceny i walczysz z konkurencją o klientów tego miasta.' },
  port: { name: 'Port', price: 0, upkeep: 0, accepts: ['grain', 'bread', 'wood', 'furniture', 'coal', 'ore', 'steel', 'tools'], text: 'Skupuje każdy towar na eksport po cenie hurtowej. Możesz też sprowadzić stąd surowce.' },
};

/** Funkcja miasta: co się w nim lepiej udaje i na co jest większy popyt. */
export const CITY_ROLE: Record<CityKind, { bonus: Partial<Record<SiteType, number>>; demand: Record<Retail, number>; text: string }> = {
  capital: { bonus: {}, demand: { bread: 1.1, furniture: 1.5, tools: 1 }, text: 'Najwięcej klientów w kraju. Najlepiej schodzą tu meble.' },
  port: { bonus: { furniture: 1.25 }, demand: { bread: 1.1, furniture: 1, tools: 1 }, text: 'Eksport i import morzem. Fabryka mebli pracuje tu o 25% szybciej.' },
  industry: { bonus: { steel: 1.3, tools: 1.3 }, demand: { bread: 1.2, furniture: 0.8, tools: 1.5 }, text: 'Huty i fabryki narzędzi pracują tu o 30% szybciej.' },
  mining: { bonus: { coal: 1.3, iron: 1.3 }, demand: { bread: 1.4, furniture: 0.7, tools: 1.3 }, text: 'Kopalnie wydobywają o 30% więcej. Górnicy kupują dużo pieczywa.' },
  farming: { bonus: { farm: 1.3, mill: 1.3 }, demand: { bread: 0.7, furniture: 0.8, tools: 1.5 }, text: 'Farmy i młyny dają o 30% więcej. Rolnicy szukają narzędzi.' },
  forest: { bonus: { sawmill: 1.3, furniture: 1.15 }, demand: { bread: 1.2, furniture: 0.6, tools: 1.1 }, text: 'Tartaki tną o 30% więcej drewna.' },
};

export const LEVELS = [
  { rate: 1, upkeep: 1 },
  { rate: 1.7, upkeep: 1.4 },
  { rate: 2.6, upkeep: 1.9 },
];
export const STORE_PER_LEVEL = 80;

export interface VehicleDef {
  name: string;
  price: number;
  capacity: number;
  speed: number; // m/s
  upkeep: number;
  rail: boolean;
  wagons: number;
}
export const VEHICLES: Record<VehicleKind, VehicleDef> = {
  truck_small: { name: 'Furgon', price: 18_000, capacity: 20, speed: 27, upkeep: 18, rail: false, wagons: 0 },
  truck_big: { name: 'Ciężarówka', price: 42_000, capacity: 44, speed: 24, upkeep: 34, rail: false, wagons: 0 },
  loco_steam: { name: 'Parowóz', price: 120_000, capacity: 110, speed: 34, upkeep: 110, rail: true, wagons: 3 },
  loco_diesel: { name: 'Lokomotywa spalinowa', price: 290_000, capacity: 200, speed: 46, upkeep: 190, rail: true, wagons: 4 },
};
export const VEHICLE_KINDS = Object.keys(VEHICLES) as VehicleKind[];

/** perHead: tony dziennie na mieszkańca w całym mieście, razem z konkurencją. */
export const RETAIL: Record<Retail, { ref: number; perHead: number; weight: number }> = {
  bread: { ref: 1400, perHead: 0.00016, weight: 0.5 },
  furniture: { ref: 2100, perHead: 0.00008, weight: 0.25 },
  tools: { ref: 4000, perHead: 0.00006, weight: 0.25 },
};
export const RETAIL_IDS = Object.keys(RETAIL) as Retail[];

export const DAY_SECONDS = 3; // tyle trwa dzień gry przy prędkości x1
export const DAYS_PER_MONTH = 30;
export const START_MONEY = 300_000;
export const LOAN_STEP = 50_000;
export const LOAN_MAX = 500_000;
export const LOAN_RATE = 0.01; // miesięcznie
export const LOAD_SPEED = 8; // t na sekundę
export const RIVALS = ['Ludwik i S-ka', 'Delikatesy Krokus', 'Bazar u Heleny', 'Spółdzielnia Zgoda', 'Dom Towarowy Orzeł', 'Handel Braci Wilk'];
