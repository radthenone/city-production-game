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

export const RETAILERS = ['kiosk', 'supermarket', 'store', 'carshop', 'unit', 'anchor'] as const;
/** Sklepy i usługi, które miasto otwiera na zwykłych działkach; `gen.ts` dokłada je na końcu, żeby nie ruszyć starych map. */
export const NEWCOMERS = ['bookshop', 'toyshop', 'sportshop', 'restaurant', 'hotel', 'buildstore', 'butcher', 'fashion'] as const;
export type Newcomer = (typeof NEWCOMERS)[number];
/** Usługi: mają załogę i linie jak zakład, a klientów jak sklep. */
export type Service = 'restaurant' | 'hotel';
export const isService = (t: string): t is Service => t === 'restaurant' || t === 'hotel';
export type Retailer = (typeof RETAILERS)[number] | 'bookshop' | 'toyshop' | 'sportshop' | 'buildstore' | 'butcher' | 'fashion';
export type Works = 'farm' | 'dairy' | 'mill' | 'packer' | 'sawmill' | 'furniture' | 'coal' | 'iron' | 'steel' | 'tools' | 'oil' | 'chem' | 'electro' | 'carplant' | 'papermill' | 'printer' | 'sportworks' | 'snackworks' | 'buildhall' | 'ranch' | 'abattoir' | 'meatworks' | 'textile' | 'garment' | Service;
/** Wspólne punkty, przez które towar jedzie za granicę i z powrotem. */
export type Hub = 'port' | 'airport';
export const isHub = (t: string): t is Hub => t === 'port' || t === 'airport';
/** `hq` to działka pod biuro albo biurowiec, `hqbig` teren pod duże centrum firmy. */
export type SiteType = Works | Retailer | 'hq' | 'hqbig' | Hub | 'mall';
/** Centrum handlowe stoi od początku i nie jest do kupienia; kupuje się w nim lokale. */
export const MALL_UNITS: ('unit' | 'anchor')[] = ['anchor', 'unit', 'unit', 'unit', 'unit', 'unit'];
export const isUnit = (t: string): boolean => t === 'unit' || t === 'anchor';
export const isHq = (t: string): boolean => t === 'hq' || t === 'hqbig';
/** Obrys zakładu w polach przy ustawieniu frontem na +y; po obrocie boki się zamieniają. */
export const FOOT: Record<SiteType | 'station', [number, number]> = {
  farm: [3, 3], dairy: [3, 3], mill: [2, 2], packer: [3, 2], sawmill: [3, 3], furniture: [3, 3], coal: [4, 4], iron: [4, 4], steel: [5, 4], tools: [3, 3],
  oil: [3, 3], chem: [4, 3], electro: [3, 3], carplant: [5, 4], papermill: [3, 3], printer: [3, 3], sportworks: [3, 3], snackworks: [3, 3], buildhall: [3, 3], ranch: [3, 3], abattoir: [3, 3], meatworks: [3, 3], textile: [3, 3], garment: [3, 3],
  kiosk: [1, 1], supermarket: [2, 2], store: [2, 2], mall: [4, 3], unit: [4, 3], anchor: [4, 3], carshop: [2, 2], bookshop: [2, 2], toyshop: [2, 2], sportshop: [2, 2], restaurant: [2, 2], hotel: [2, 2], buildstore: [2, 2], butcher: [1, 1], fashion: [2, 2], hq: [2, 2], hqbig: [3, 3], port: [5, 4], airport: [12, 7], station: [4, 2],
};
export const KIOSKS = 3; // tyle jest wyglądów małego sklepu

export type CityKind = 'capital' | 'metro' | 'port' | 'mining' | 'industry' | 'farming' | 'forest' | 'tech' | 'resort' | 'town';
export interface CityProfile {
  /** Największy promień zabudowy w polach. */
  radius: number;
  population: number;
  /** Największa ludność; cały promień zapełnia się trochę wcześniej. */
  full: number;
  /** Ile przemysłu na obrzeżach (0..1) i jak wysoko rośnie centrum (0..1). */
  works: number;
  rise: number;
  /** Punkty handlowe w mieście i zakłady dookoła niego. */
  shops: Partial<Record<Retailer | 'mall', number>>;
  /** Punkty, które miasto zbuduje dopiero, gdy urośnie. */
  later: Partial<Record<Retailer | 'mall', number>>;
  sites: Works[];
  /** Nowsze sklepy i usługi: ile stoi od początku i ile powstanie później. */
  extra: Partial<Record<Newcomer, [now: number, later: number]>>;
  /** Miejsca na reklamę: linie autobusów i tramwajów, przystanki, wejścia do metra, billboardy. */
  ads: Partial<Record<AdKind, number>>;
}
export type AdKind = 'bus' | 'tram' | 'stop' | 'metro' | 'billboard' | 'way';
/** Reklamy, które stoją na własnym polu i da się w nie kliknąć jak w budynek. */
export const isBoard = (k: AdKind): boolean => k === 'billboard' || k === 'metro' || k === 'way';
export const CITIES: Record<CityKind, CityProfile> = {
  capital: {
    radius: 19, population: 42_000, full: 230_000, works: 0.06, rise: 1,
    shops: { kiosk: 7, supermarket: 3, store: 2, mall: 1, carshop: 2 }, later: { kiosk: 3, supermarket: 1, mall: 2 },
    sites: ['mill', 'dairy', 'farm', 'tools', 'electro'], extra: { bookshop: [2, 1], toyshop: [1, 1], sportshop: [1, 1], restaurant: [2, 2], hotel: [2, 1], buildstore: [1, 1], butcher: [2, 1], fashion: [2, 1] },
    ads: { bus: 4, tram: 2, stop: 6, metro: 5, billboard: 8 },
  },
  metro: {
    radius: 17, population: 30_000, full: 165_000, works: 0.16, rise: 0.9,
    shops: { kiosk: 6, supermarket: 2, store: 2, mall: 1, carshop: 2 }, later: { kiosk: 3, supermarket: 1, mall: 1 },
    sites: ['mill', 'dairy', 'electro', 'furniture', 'printer'], extra: { bookshop: [1, 1], toyshop: [1, 1], sportshop: [1, 1], restaurant: [2, 2], hotel: [1, 1], buildstore: [1, 1], butcher: [1, 1], fashion: [2, 1] },
    ads: { bus: 3, tram: 2, stop: 5, metro: 3, billboard: 6 },
  },
  port: {
    radius: 15, population: 21_000, full: 120_000, works: 0.3, rise: 0.82,
    shops: { kiosk: 4, supermarket: 2, store: 1, mall: 1, carshop: 1 }, later: { kiosk: 2, supermarket: 1, mall: 1 },
    sites: ['furniture', 'oil', 'chem', 'mill'], extra: { bookshop: [1, 0], toyshop: [1, 0], sportshop: [1, 0], restaurant: [2, 1], hotel: [1, 1], buildstore: [1, 0], butcher: [1, 0], fashion: [1, 0] },
    ads: { bus: 3, tram: 1, stop: 4, metro: 2, billboard: 5 },
  },
  industry: {
    radius: 14, population: 18_000, full: 100_000, works: 0.45, rise: 0.7,
    shops: { kiosk: 4, supermarket: 1, store: 1, carshop: 1 }, later: { kiosk: 2, supermarket: 1, mall: 1 },
    sites: ['steel', 'tools', 'coal', 'carplant'], extra: { bookshop: [0, 1], toyshop: [1, 0], sportshop: [1, 0], restaurant: [1, 1], buildstore: [1, 1], butcher: [1, 0], fashion: [1, 0] },
    ads: { bus: 2, tram: 1, stop: 3, metro: 1, billboard: 4 },
  },
  tech: {
    radius: 14, population: 19_000, full: 110_000, works: 0.14, rise: 0.8,
    shops: { kiosk: 4, supermarket: 1, store: 1, carshop: 1 }, later: { kiosk: 2, supermarket: 1, mall: 1 },
    sites: ['electro', 'chem', 'oil', 'dairy'], extra: { bookshop: [2, 0], toyshop: [0, 1], sportshop: [1, 0], restaurant: [1, 1], hotel: [0, 1], buildstore: [0, 1], butcher: [0, 1], fashion: [1, 1] },
    ads: { bus: 2, tram: 1, stop: 4, metro: 2, billboard: 4 },
  },
  mining: {
    radius: 11, population: 10_000, full: 55_000, works: 0.22, rise: 0.55,
    shops: { kiosk: 3, supermarket: 1, store: 1 }, later: { kiosk: 1, carshop: 1, mall: 1 },
    sites: ['coal', 'iron', 'coal', 'iron'], extra: { toyshop: [1, 0], restaurant: [1, 0], buildstore: [1, 0], butcher: [1, 0], fashion: [0, 1] },
    ads: { bus: 1, stop: 2, billboard: 3 },
  },
  farming: {
    radius: 10, population: 7_000, full: 42_000, works: 0.05, rise: 0.42,
    shops: { kiosk: 3, supermarket: 1, store: 1 }, later: { kiosk: 1, carshop: 1 },
    sites: ['farm', 'mill', 'dairy', 'farm'], extra: { toyshop: [0, 1], restaurant: [1, 0], buildstore: [1, 0], butcher: [1, 0], fashion: [0, 1] },
    ads: { bus: 1, stop: 2, billboard: 2 },
  },
  forest: {
    radius: 10, population: 6_000, full: 38_000, works: 0.1, rise: 0.42,
    shops: { kiosk: 3, supermarket: 1, store: 1 }, later: { kiosk: 1, carshop: 1 },
    sites: ['sawmill', 'furniture', 'sawmill', 'farm'], extra: { sportshop: [1, 0], restaurant: [1, 0], hotel: [0, 1], buildstore: [0, 1], butcher: [1, 0], fashion: [0, 1] },
    ads: { bus: 1, stop: 2, billboard: 2 },
  },
  resort: {
    radius: 12, population: 11_000, full: 60_000, works: 0, rise: 0.6,
    shops: { kiosk: 4, supermarket: 1, store: 1, carshop: 1 }, later: { kiosk: 1, supermarket: 1, mall: 1 },
    sites: ['dairy', 'farm', 'mill', 'sawmill'], extra: { bookshop: [1, 0], toyshop: [0, 1], sportshop: [1, 0], restaurant: [2, 1], hotel: [2, 1], buildstore: [0, 1], butcher: [1, 0], fashion: [1, 1] },
    ads: { bus: 1, stop: 3, billboard: 3 },
  },
  town: {
    radius: 8, population: 3_200, full: 19_000, works: 0.06, rise: 0.3,
    shops: { kiosk: 2, store: 1 }, later: { kiosk: 1, supermarket: 1 },
    sites: ['farm'], extra: { restaurant: [1, 0], buildstore: [0, 1], butcher: [0, 1] },
    ads: { bus: 1, stop: 1, billboard: 1 },
  },
};
/** Miasta w kolejności stawiania na mapie. */
export const CITY_ORDER: CityKind[] = ['port', 'capital', 'industry', 'mining', 'farming', 'forest', 'tech', 'resort', 'farming', 'industry'];
/** Dużą mapę zaczynają wielkie i średnie miasta, a na końcu wypełniają ją małe, których jest najwięcej. */
export const BIG_ORDER: CityKind[] = [
  'port', 'capital', 'metro', 'metro', 'metro',
  'industry', 'tech', 'resort', 'industry', 'tech', 'resort', 'industry', 'tech', 'resort', 'industry',
  'mining', 'farming', 'forest', 'mining', 'farming', 'forest', 'mining', 'farming', 'forest', 'mining', 'farming', 'forest', 'farming',
  ...Array<CityKind>(20).fill('town'),
];
const times = (k: number, ...kinds: CityKind[]): CityKind[] => Array.from({ length: k }, () => kinds).flat();
/** Miasta świata trzy na trzy: 108, w tym ponad połowa miasteczek. */
export const HUGE_ORDER: CityKind[] = [
  'port', 'capital', ...times(7, 'metro'), ...times(7, 'industry', 'tech', 'resort'), 'industry', ...times(7, 'mining', 'farming', 'forest'), ...times(57, 'town'),
];
/** Zakłady, które na dużej mapie dostaje każde miasto poza zwykłym zestawem. */
export const BIG_SITES: Record<CityKind, Works[]> = {
  capital: ['farm', 'mill', 'sportworks', 'furniture'], metro: ['farm', 'farm', 'tools', 'sportworks'], port: ['farm', 'dairy', 'steel'], industry: ['farm', 'farm', 'iron', 'mill', 'chem'],
  tech: ['farm', 'farm', 'mill', 'printer'], resort: ['farm', 'papermill'], mining: ['farm', 'mill', 'steel'], farming: ['farm', 'farm', 'dairy'], forest: ['sawmill', 'mill', 'papermill'], town: [],
};
/** Zakłady na wsi, między miastami, w kolejności stawiania. */
export const RURAL: Works[] = ['farm', 'dairy', 'farm', 'packer', 'farm', 'sawmill', 'farm', 'mill', 'farm', 'coal', 'farm', 'dairy', 'farm', 'packer', 'iron', 'farm', 'oil'];

export const NAMES: Record<CityKind, string[]> = {
  metro: ['Orlina', 'Bielany Wielkie', 'Radomysł', 'Wierzbno', 'Mostowice', 'Kamień Wielki', 'Gródek', 'Złota Góra'],
  town: ['Brzezinka', 'Olszany', 'Lipowo', 'Kruszyna', 'Dąbrówka', 'Młynary', 'Pieńki', 'Jaworek', 'Stary Dwór', 'Kalinka', 'Zagórki', 'Wólka', 'Topolno', 'Rybitwy', 'Podlesie', 'Skowronki', 'Zawady', 'Bociany', 'Czereśnia', 'Grabówka', 'Osiek Mały', 'Wierzbinka', 'Chmielów', 'Różanka'],
  capital: ['Wielgorze', 'Królewiec Nowy', 'Starogród', 'Miłograd', 'Złotowice', 'Sławogród'],
  port: ['Solnica', 'Bursztynowo', 'Kotwica', 'Morzany', 'Falmierz', 'Helenowo'],
  industry: ['Żelazna', 'Hutów', 'Stalowiec', 'Kuźnica', 'Dymin', 'Piecowice'],
  mining: ['Szybowice', 'Rudno', 'Węglin', 'Czarnogóra', 'Kopalnica', 'Gwarków'],
  farming: ['Zbożny', 'Kłosowo', 'Pszenica', 'Sadków', 'Miodowo', 'Żytnia'],
  forest: ['Borowina', 'Sosnowiec Dolny', 'Leśniów', 'Jodłowo', 'Dębina', 'Świerkowo'],
  tech: ['Akademin', 'Nowy Lublin', 'Rektorów', 'Kopernikowo', 'Żaków', 'Mędrzec'],
  resort: ['Zdroje', 'Kryniczno', 'Jeziorany', 'Cieplin', 'Letnisko', 'Słoneczna'],
};

/** Dalsze nazwy dla dużej mapy; osobno, żeby losowanie na dawnych mapach się nie zmieniło. */
export const MORE_NAMES: Partial<Record<CityKind, string[]>> = {
  industry: ['Wielki Piec', 'Tokarnia', 'Walcowo', 'Mechanów'], mining: ['Srebrna', 'Sztolnia', 'Kamionka', 'Łupków'], farming: ['Jęczmiennik', 'Owsianka', 'Ogrody', 'Pastewnik', 'Spichlerz'],
  forest: ['Bukowiec', 'Modrzewie', 'Grzybowo', 'Jagodno'], tech: ['Instytutowo', 'Biblin', 'Studencin'], resort: ['Pogodna', 'Solanka', 'Zacisze', 'Mineralna'],
};

/** Dalsze nazwy miasteczek dla świata trzy na trzy. */
export const HUGE_NAMES: Partial<Record<CityKind, string[]>> = {
  metro: ['Trójmoście', 'Wysokie'],
  town: [
    'Barcinek', 'Brzózka', 'Ceglanka', 'Dolna Wieś', 'Dzikowo', 'Gajówka', 'Gąski', 'Górki', 'Jabłonka', 'Jarzębina', 'Jaskółki', 'Jelonki', 'Kamyki', 'Karczma', 'Konary', 'Koziołki', 'Krzywa Wieś', 'Krynka', 'Kukułki',
    'Leszczyna', 'Łąki', 'Łosie', 'Makowo', 'Malinówka', 'Mchy', 'Mostki', 'Nowa Wola', 'Orzechowo', 'Paproć', 'Piaski', 'Pniewki', 'Polana', 'Porzeczki', 'Potoki', 'Przystań', 'Rogatka', 'Rosochy', 'Ruczaj', 'Sady', 'Sarnówka',
    'Sokółka', 'Stawki', 'Stodoły', 'Strumyk', 'Śliwice', 'Turza', 'Wiatraki', 'Wierzby', 'Wrzosowo', 'Zalesie', 'Zapiecek', 'Źródła',
  ],
};

/** Wspólna pula nazw: nazwa nie zdradza, z czego miasto żyje. */
export const POOL: string[] = [...new Set([NAMES, MORE_NAMES, HUGE_NAMES].flatMap((q) => Object.values(q).flat()))];

/** Ile działek w mieście czeka na miejsca dla turystów: kina, teatry, zabytki, place. */
export const SIGHTS: Record<CityKind, number> = { capital: 7, metro: 5, resort: 6, port: 3, tech: 3, industry: 2, mining: 2, farming: 2, forest: 2, town: 1 };

/** Podpis miasta mówi tylko o wielkości; z czego żyje, widać po budynkach. */
export const sizeName = (population: number): string => (population < 6_000 ? 'miasteczko' : population < 24_000 ? 'miasto' : population < 90_000 ? 'duże miasto' : 'metropolia');

/** Jak daleko od rynku sięga zabudowa, w ułamku największego promienia miasta; ponad 1 miasto już tylko rośnie w górę. */
export const spread = (kind: CityKind, population: number): number => Math.sqrt(population / CITIES[kind].full) * 1.32;
