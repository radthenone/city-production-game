// Jakie budynki stoją w jakich częściach miasta. Nazwy odpowiadają obrazkom z Blendera (blender/sprites).
const seq = (name: string, n: number) => Array.from({ length: n }, (_, i) => `${name}${i + 1}`);

export const KINDS = {
  house: seq('house', 9),
  row: seq('tenement', 8),
  shop: seq('shop', 4),
  officeSmall: seq('office_small', 3),
  block: seq('slab_block', 3), // 2x1
  apartments: seq('apartments', 4), // od tego miejsca 2x2
  tower: seq('tower_flats', 4),
  office: seq('office', 4),
  sky: [...seq('skyscraper', 5), ...seq('deco_tower', 2)],
  plant: seq('plant', 4),
  warehouse: seq('warehouse', 2), // 2x1
} as const;

export type SiteType = 'farm' | 'mill' | 'sawmill' | 'furniture' | 'coal' | 'iron' | 'steel' | 'tools' | 'store' | 'port';
/** Obrys zakładu w polach przy ustawieniu frontem na +y; po obrocie boki się zamieniają. */
export const FOOT: Record<SiteType | 'station', [number, number]> = {
  farm: [3, 3], mill: [2, 2], sawmill: [3, 3], furniture: [3, 3], coal: [4, 4], iron: [4, 4], steel: [5, 4], tools: [3, 3], store: [2, 2], port: [5, 4], station: [4, 2],
};

export type CityKind = 'capital' | 'port' | 'mining' | 'industry' | 'farming' | 'forest';
export interface CityProfile {
  title: string;
  /** Promień zabudowy w polach. */
  radius: number;
  population: number;
  /** Ludność, przy której miasto wypełnia cały promień. */
  full: number;
  /** Ile przemysłu na obrzeżach (0..1) i jak wysoko rośnie centrum (0..1). */
  works: number;
  rise: number;
}
export const CITIES: Record<CityKind, CityProfile> = {
  capital: { title: 'stolica', radius: 15, population: 42_000, full: 90_000, works: 0.06, rise: 1 },
  port: { title: 'miasto portowe', radius: 12, population: 21_000, full: 50_000, works: 0.3, rise: 0.82 },
  industry: { title: 'miasto przemysłowe', radius: 11, population: 18_000, full: 42_000, works: 0.45, rise: 0.7 },
  mining: { title: 'miasto górnicze', radius: 9, population: 10_000, full: 26_000, works: 0.22, rise: 0.55 },
  farming: { title: 'miasto rolnicze', radius: 8, population: 7_000, full: 20_000, works: 0.05, rise: 0.42 },
  forest: { title: 'miasto leśne', radius: 8, population: 6_000, full: 18_000, works: 0.1, rise: 0.42 },
};

export const NAMES: Record<CityKind, string[]> = {
  capital: ['Wielgorze', 'Królewiec Nowy', 'Starogród', 'Miłograd', 'Złotowice', 'Sławogród'],
  port: ['Solnica', 'Bursztynowo', 'Kotwica', 'Morzany', 'Falmierz', 'Helenowo'],
  industry: ['Żelazna', 'Hutów', 'Stalowiec', 'Kuźnica', 'Dymin', 'Piecowice'],
  mining: ['Szybowice', 'Rudno', 'Węglin', 'Czarnogóra', 'Kopalnica', 'Gwarków'],
  farming: ['Zbożny', 'Kłosowo', 'Pszenica', 'Sadków', 'Miodowo', 'Żytnia'],
  forest: ['Borowina', 'Sosnowiec Dolny', 'Leśniów', 'Jodłowo', 'Dębina', 'Świerkowo'],
};
