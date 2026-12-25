// Praca na polach farm i pastwiskach: ciągnik z siewnikiem, kombajn, zbieranie warzyw, krowy. Wszystko wynika z dnia gry.
import type { Product } from '../sim/config';
import { hash } from '../world/rng';
import type { MapData, Place, Plot } from '../world/gen';
import { TILE } from '../world/route';
import type { View } from './ambient';
import type { Atlas, Sheet } from './assets';
import { px, py, tint, type List, type Scene } from './scene';

const YEAR = 144; // dni od siewu do siewu na jednym polu
const LANE = 6; // szerokość pasa maszyny w metrach
const TURN = Math.PI * (LANE / 2); // długość nawrotu
const BIT = TILE / 4;
const LOOK: Partial<Record<Product, string>> = { grain: 'wheat', rye: 'rye', potato: 'potato', veg: 'veg' };
const LOAD = { potato: tint('#9a7444'), veg: tint('#6fa544') } as Record<string, ReturnType<typeof tint>>;
export const CREW = { phases: 12, walk: 0, carry: 4, bend: 8, work: 10 };

/** Miejsce maszyny jadącej wężykiem po pasach; `u` wzdłuż pasów, `v` w poprzek. */
export function serpentine(s: number, long: number, wide: number): { u: number; v: number; heading: number; lane: number; along: number } {
  const lanes = Math.max(1, Math.round(wide / LANE));
  const step = long + TURN;
  const lane = Math.min(lanes - 1, Math.floor(s / step));
  const along = Math.min(long, s - lane * step);
  const back = lane % 2 === 1;
  const v = (lane + 0.5) * LANE;
  const turn = lane < lanes - 1 ? Math.max(0, s - lane * step - long) / TURN : 0;
  if (!turn) return { u: back ? long - along : along, v, heading: back ? Math.PI : 0, lane, along };
  const a = turn * Math.PI;
  const out = (Math.sin(a) * LANE) / 2;
  return { u: back ? -out : long + out, v: v + ((1 - Math.cos(a)) * LANE) / 2, heading: back ? Math.PI - a : a, lane, along };
}
export const route = (long: number, wide: number): number => Math.max(1, Math.round(wide / LANE)) * (long + TURN) - TURN;

/** Co dzieje się na polu: stan przed maszyną i za nią oraz jak daleko już zajechała (0..1). */
interface Work {
  before: string;
  after: string;
  part: number;
  machine: 'sow' | 'reap' | null;
}
/** Arkusz zwierząt, maść (pusta: obie na zmianę) i ile ich chodzi po jednym polu pastwiska. */
const HERD: Partial<Record<Product, { sheet: 'cow' | 'beef' | 'pig' | 'sheep'; look: number | null; many: number }>> = {
  rawmilk: { sheet: 'cow', look: null, many: 0.45 }, cattle: { sheet: 'beef', look: null, many: 0.45 }, pigs: { sheet: 'pig', look: null, many: 0.6 }, wool: { sheet: 'sheep', look: null, many: 0.7 },
};
export function season(at: number, crop: string): Work {
  if (at < 0.25) return { before: 'stubble', after: 'soil', part: at * 4, machine: 'sow' };
  if (at < 0.5) return at < 0.29 ? { before: 'soil', after: 'sprout', part: (at - 0.25) / 0.04, machine: null } : at < 0.38 ? { before: 'sprout', after: 'sprout', part: 0, machine: null } : { before: 'sprout', after: crop, part: Math.min(1, (at - 0.38) / 0.05), machine: null };
  if (at < 0.75) return { before: crop, after: crop === 'wheat' || crop === 'rye' ? 'stubble' : 'soil', part: (at - 0.5) * 4, machine: 'reap' };
  return { before: 'stubble', after: 'stubble', part: 0, machine: null };
}

/** Ciągnik bez pracy: brzegiem pola wraca na jego początek i tam czeka. `q` to przejechana część drogi. */
export function homeward(q: number, long: number, wide: number): { u: number; v: number; heading: number } {
  const end = serpentine(route(long, wide), long, wide);
  const across = end.v - LANE / 2;
  const s = Math.min(1, q) * (end.u + across);
  if (s < end.u) return { u: end.u - s, v: end.v, heading: Math.PI };
  return { u: 0, v: end.v - (s - end.u), heading: s < end.u + across - 0.5 ? -Math.PI / 2 : 0 };
}

export class Farms {
  /** Pastwisko i które z kolei jest w swojej farmie. */
  private readonly pastures: { p: Plot; k: number }[];
  private readonly fields: Plot[][];
  private readonly barns: Place[];

  constructor(private readonly map: MapData, private readonly atlas: Atlas, private readonly scene: Scene) {
    const nth = new Map<string, number>();
    this.pastures = map.plots.filter((p) => p.kind === 'pasture').map((p) => {
      const k = nth.get(p.site) ?? 0;
      nth.set(p.site, k + 1);
      return { p, k };
    });
    this.fields = map.places.filter((p) => p.type === 'farm').map((p) => map.plots.filter((q) => q.kind === 'field' && q.site === p.id));
    this.barns = map.places.filter((p) => p.type === 'dairy' || p.type === 'ranch');
  }

  draw(list: List, view: View, day: number, site: (id: string) => { crop: Product; sown: number }[]): void {
    const seen = (x: number, y: number, w: number, d: number) => px(x + w, y) > view.x0 - 60 && px(x, y + d) < view.x1 + 60 && py(x + w, y + d) > view.y0 - 60 && py(x, y) < view.y1 + 60;
    for (const plots of this.fields) plots.forEach((p, k) => {
      if (!seen(p.x, p.y, p.w, p.d)) return;
      const unit = site(p.site)[k];
      if (!unit) return; // to pole dojdzie z następnym poziomem farmy
      const { crop, sown } = unit;
      // każde pole jest o ćwierć roku za poprzednim, więc na większej farmie zawsze ktoś pracuje
      const now = (((day / YEAR + this.shift(p.site) - k * 0.25) % 1) + 1) % 1;
      const look = LOOK[crop] ?? 'wheat';
      if (sown > day) this.field(list, p, sown - day > 8 ? { before: 'stubble', after: 'soil', part: 1 - (sown - day - 8) / 17, machine: 'sow' } : { before: 'soil', after: 'sprout', part: 1 - (sown - day) / 8, machine: null }, look, day, view, 0.4, sown - day < 8);
      else this.field(list, p, season(now, look), look, day, view, now, now >= 0.25 && now < (look === 'potato' || look === 'veg' ? 0.5 : 0.4));
    });
    if (view.zoom < 0.16) return;
    const { sheets } = this.atlas;
    /** Stado na pastwisku o numerze `k`; bez niego to pastwisko czeka na rozbudowę farmy. */
    const herd = (id: string, k: number) => {
      const unit = site(id)[k];
      const kind = unit && HERD[unit.crop];
      const sheet = kind && sheets[kind.sheet];
      return sheet ? { sheet, look: kind.look, many: kind.many * (unit.sown > day ? 0.5 : 1) } : null;
    };
    for (const { p, k } of this.pastures) {
      const h = seen(p.x, p.y, p.w, p.d) && herd(p.site, k);
      if (h) for (let i = 0; i < Math.round(p.w * p.d * h.many); i++) this.beast(list, h, i + p.x * 31, day, p.x * TILE + 3, p.y * TILE + 3, p.w * TILE - 6, p.d * TILE - 6);
    }
    // zagrody przy samej oborze
    for (const p of this.barns) if (seen(p.x, p.y, p.w, p.d)) for (const [bx, by, bw, bd, n] of [[2.5, 2.5, 8, 8, 3], [20.5, 2.5, 13, 8, 4]] as const) {
      const D = (p.turn ? p.w : p.d) * TILE;
      const W = (p.turn ? p.d : p.w) * TILE;
      const [x, y, w, d] = p.turn ? [D - by - bd, W - bx - bw, bd, bw] : [bx, D - by - bd, bw, bd];
      const h = herd(p.id, 0);
      if (h) for (let k = 0; k < n; k++) this.beast(list, h, k + p.x * 17 + bx, day, p.x * TILE + x, p.y * TILE + y, w, d, 2.15); // przed trawą z obrazka zagrody
    }
  }

  private shift(id: string): number {
    return hash(this.map.seed + 96, Number(id.slice(4)), 0);
  }

  private field(list: List, p: Plot, work: Work, crop: string, day: number, view: View, now: number, care: boolean): void {
    const { scene } = this;
    const along = p.w >= p.d; // pasy biegną wzdłuż dłuższego boku
    const [long, wide] = (along ? [p.w, p.d] : [p.d, p.w]).map((q) => q * TILE) as [number, number];
    const turn = along ? 0 : 1;
    const spot = (u: number, v: number): [number, number] => (along ? [p.x * TILE + u, p.y * TILE + v] : [p.x * TILE + v, p.y * TILE + u]);
    const at = serpentine(work.part * route(long, wide), long, wide);
    const done = (lane: number, u: number) => lane < at.lane || (lane === at.lane && (lane % 2 ? long - u : u) <= at.along);
    for (let j = 0; j < p.d; j++) for (let i = 0; i < p.w; i++) {
      const [x, y] = [p.x + i, p.y + j];
      if (!work.machine) {
        // rośnie w tej kolejności, w jakiej było siane
        const [u, v] = along ? [i / p.w, j] : [j / p.d, i];
        const grown = (v + u) / (along ? p.d : p.w) < work.part;
        scene.sprite(list, `crop_${grown ? work.after : work.before}_${turn}`, x, y, x + y);
        continue;
      }
      const [u0, v0] = along ? [i, j] : [j, i];
      const lanes = [v0 * 2, v0 * 2 + 1];
      const state = lanes.map((l) => [done(l, u0 * TILE + 0.01), done(l, (u0 + 1) * TILE - 0.01)]).flat();
      if (state.every((q) => q === state[0])) {
        scene.sprite(list, `crop_${state[0] ? work.after : work.before}_${turn}`, x, y, x + y);
        continue;
      }
      for (let b = 0; b < 4; b++) for (let a = 0; a < 4; a++) {
        const [u, v] = along ? [a, b] : [b, a];
        const over = done(lanes[v >> 1]!, u0 * TILE + (u + 0.5) * BIT);
        scene.sprite(list, `bit_${over ? work.after : work.before}_${turn}`, x + a / 4, y + b / 4, x + y + (a + b) / 4);
      }
    }
    if (view.zoom < 0.16) return;
    const face = (h: number) => (along ? h : Math.PI / 2 - h);
    const { sheets } = this.atlas;
    const grain = crop === 'wheat' || crop === 'rye';
    // ciągnik jest przypisany do pola: gdy nie pracuje, stoi na jego brzegu
    if (sheets.tractor_seed && (!work.machine || (work.machine === 'reap' && grain))) {
      const h = homeward(work.machine ? 1 : ((now % 0.5) - 0.25) / 0.03, long, wide);
      scene.frame(sheets.tractor_seed, list, ...spot(h.u, h.v), face(h.heading), 1, undefined, 0.02);
    }
    if (work.machine) {
      const sheet = work.machine === 'sow' ? sheets.tractor_seed : grain ? sheets.combine : sheets.tractor_cart;
      const [x, y] = spot(at.u, at.v);
      if (sheet) scene.frame(sheet, list, x, y, face(at.heading), 1, undefined, 0.02, LOAD[crop] ?? null);
      // warzywa i ziemniaki zbiera się ręcznie za przyczepą
      if (work.machine === 'reap' && !grain) for (let k = 0; k < 4; k++) {
        const back = at.along - 8 - k * 2.2;
        if (back < 0) continue;
        const u = at.lane % 2 ? long - back : back;
        const bend = Math.floor(day * 1.3 + k * 0.37) % 3 > 0;
        this.person(list, k % 2 ? 1 : 0, ...spot(u, at.v + ((k % 3) - 1) * 1.9), face(at.lane % 2 ? Math.PI : 0), bend ? CREW.bend + (Math.floor(day * 4 + k) % 2) : CREW.walk + (Math.floor(day * 8 + k) % 4));
      }
      return;
    }
    // pielenie i oględziny między siewem a żniwami
    if (care) for (let k = 0; k < 3; k++) {
      const t = day * 0.35 + k * 0.41;
      const leg = Math.floor(t);
      const walk = Math.min(1, (t - leg) * 2);
      const span = Math.floor((long - 8) / 5);
      const ping = (n: number) => 4 + 5 * Math.abs(((n + k * 3) % (2 * span)) - span);
      const [a, b] = [ping(leg), ping(leg + 1)];
      const v = (0.2 + 0.28 * k) * wide;
      this.person(list, [0, 1, 0][k]!, ...spot(a + (b - a) * walk, v), face(b < a ? Math.PI : 0), walk < 1 ? Math.floor(walk * 10) % 4 : CREW.work + (Math.floor(day * 3 + k) % 2));
    }
  }

  private person(list: List, look: number, x: number, y: number, heading: number, phase: number): void {
    const { crew } = this.atlas.sheets;
    if (!crew) return;
    const dir = ((Math.round((heading / (2 * Math.PI)) * 8) % 8) + 8) % 8;
    this.scene.frame(crew, list, x, y, 0, 1, (look * 8 + dir) * CREW.phases + phase, 0.03);
  }

  /** Zwierzę chodzi od miejsca do miejsca, a pomiędzy skubie trawę. */
  private beast(list: List, { sheet, look }: { sheet: Sheet; look: number | null }, id: number, day: number, x: number, y: number, w: number, d: number, lift = 0.03): void {
    const step = 14;
    const t = day / step + hash(id, 3, 1);
    const n = Math.floor(t);
    const at = (k: number): [number, number] => [x + hash(id, k, 11) * w, y + hash(id, k, 12) * d];
    const [a, b] = [at(n), at(n + 1)];
    const go = Math.min(1, (t - n) / 0.55);
    const heading = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const dir = ((Math.round((heading / (2 * Math.PI)) * 8) % 8) + 8) % 8;
    const phase = go < 1 ? Math.floor(go * Math.hypot(b[0] - a[0], b[1] - a[1]) * 1.4) % 4 : hash(id, n, 5) < 0.7 ? 4 + (Math.floor(day * 0.9 + id) % 2) : 6 + (Math.floor(day * 0.5 + id) % 2);
    this.scene.frame(sheet, list, a[0] + (b[0] - a[0]) * go, a[1] + (b[1] - a[1]) * go, 0, 1, ((look ?? (hash(id, 9, 9) < 0.5 ? 0 : 1)) * 8 + dir) * 8 + phase, lift);
  }
}
