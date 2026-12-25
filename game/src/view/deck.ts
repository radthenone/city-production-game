// Siatka autostrad dla karty graficznej: jezdnie, łącznice, nasypy, mosty z filarami i cienie. Same dane, bez WebGL.
import { EDGE, heightAt, lateral, narrow, spot, type Highway, type Line, type Ramp } from '../world/highway';
import { TILE } from '../world/route';
import { HEIGHT, HH, HW, type Box } from './gl';

/** Liczb na wierzchołek: x, y, z w metrach, rodzaj, dwie współrzędne na powierzchni i cecha zależna od rodzaju. */
export const VERTEX = 7;
/** Co rysuje shader: jezdnia główna, łącznica, beton, trawa nasypu i cień. */
const MAIN = 0;
const RAMP = 1;
const SOLID = 2;
const GRASS = 3;
const SHADE = 4;

const BEAM = 1.3; // grubość przęsła
const RAIL = 0.95; // wysokość barier
const SLOPE = 1.6; // metry w poziomie na metr nasypu
const CHUNK = 24; // tyle odcinków rysuje się naraz

export interface Chunk {
  from: number;
  count: number;
  box: Box;
}
/** `base` rysuje się przed pojazdami jadącymi pod mostami, `top` (same mosty) po nich. */
export interface Deck {
  data: Float32Array;
  base: Chunk[];
  top: Chunk[];
}
type P3 = readonly [number, number, number];

class Mesh {
  data = new Float32Array(1 << 18);
  n = 0;
  private start = 0;
  private box: Box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };

  private put(p: P3, kind: number, u: number, v: number, e: number): void {
    if ((this.n + 1) * VERTEX > this.data.length) {
      const more = new Float32Array(this.data.length * 2);
      more.set(this.data);
      this.data = more;
    }
    this.data.set([p[0], p[1], p[2], kind, u, v, e], this.n++ * VERTEX);
    const x = ((p[0] - p[1]) / TILE) * HW;
    const y = ((p[0] + p[1]) / TILE) * HH - p[2] * HEIGHT;
    const b = this.box;
    [b.x0, b.y0, b.x1, b.y1] = [Math.min(b.x0, x), Math.min(b.y0, y), Math.max(b.x1, x), Math.max(b.y1, y)];
  }

  /** Czworokąt a-b (początek odcinka) i c-d (koniec), z parą współrzędnych i cechą dla każdego rogu. */
  quad(kind: number, a: P3, b: P3, c: P3, d: P3, ua: number, ub: number, uc: number, ud: number, v0: number, v1: number, e = 0, f = e): void {
    this.put(a, kind, ua, v0, e);
    this.put(b, kind, ub, v0, e);
    this.put(c, kind, uc, v1, f);
    this.put(b, kind, ub, v0, e);
    this.put(c, kind, uc, v1, f);
    this.put(d, kind, ud, v1, f);
  }

  /** Pionowa ścianka między dwoma punktami, od wysokości `lo` do `hi` względem nich. */
  wall(p: P3, q: P3, lo: number, hi: number, light: number): void {
    // ściana zwrócona ku +y jest w słońcu, a ku +x w półcieniu, jak na obrazkach z Blendera
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const lit = light * (0.62 + 0.38 * Math.abs((q[0] - p[0]) / len));
    this.quad(SOLID, [p[0], p[1], p[2] + lo], [p[0], p[1], p[2] + hi], [q[0], q[1], q[2] + lo], [q[0], q[1], q[2] + hi], 0, 1, 0, 1, 0, 1, lit);
  }

  chunk(list: Chunk[]): void {
    if (this.n > this.start) list.push({ from: this.start, count: this.n - this.start, box: this.box });
    this.start = this.n;
    this.box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  }
}

/** Gdzie wzdłuż autostrady pobocze jest pasem włączania albo wyłączania: [oś, strona, od, do] w polach. */
function merges(h: Highway): Map<string, [number, number][]> {
  const out = new Map<string, [number, number][]>();
  for (const r of h.ramps) if (!r.bare) for (const [end, first] of [[r.from, true], [r.to, false]] as const) {
    if ('cell' in end) continue;
    const l = h.lines[end.line]!;
    const wide = r.right.map((w, i) => ({ i, on: r.left[i]! < 2.55 && w > -9 })).filter((q) => q.on).map((q) => q.i);
    const own = wide.filter((i) => (first ? i < r.pts.length / 2 : i > r.pts.length / 2));
    if (!own.length) continue;
    const at = own.map((i) => r.pts[i]![l.axis] / TILE);
    const key = `${end.line}.${end.way}`;
    out.set(key, [...(out.get(key) ?? []), [Math.min(...at), Math.max(...at)]]);
  }
  return out;
}

export function deckMesh(h: Highway): Deck {
  const m = new Mesh();
  const base: Chunk[] = [];
  const top: Chunk[] = [];
  const open = merges(h);
  const spans: { l: Line; from: number; to: number }[] = [];

  /** Jeden odcinek jezdni od t do u; most dostaje przęsło i pełne bariery, nasyp skarpy. */
  const piece = (l: Line, k: number, t: number, u: number, span: boolean) => {
    const [zt, zu] = [heightAt(l, t), heightAt(l, u)];
    const at = (s: number, off: number, z: number): P3 => {
      const p = spot(l, s, off);
      return [p.x, p.y, z];
    };
    const [wt, wu] = [0.42 + 0.58 * narrow(l, t), 0.42 + 0.58 * narrow(l, u)];
    const [vt, vu] = [t * TILE, u * TILE];
    const flag = [0, 1].map((way) => ((open.get(`${k}.${way}`) ?? []).some(([a, b]) => u > a && t < b) ? 1 : 0)) as [number, number];
    m.quad(MAIN, at(t, -EDGE * wt, zt), at(t, EDGE * wt, zt), at(u, -EDGE * wu, zu), at(u, EDGE * wu, zu), -EDGE, EDGE, -EDGE, EDGE, vt, vu, flag[0] + 2 * flag[1] + (wt < 0.999 || wu < 0.999 ? 4 : 0));
    // bariera pośrodku
    if (wt > 0.95 && wu > 0.95) m.wall(at(t, 0, zt), at(u, 0, zu), 0, 0.8, 0.86);
    for (const side of [-1, 1] as const) {
      const merge = flag[side > 0 ? 0 : 1];
      const [a, b] = [at(t, side * EDGE * wt, zt), at(u, side * EDGE * wu, zu)];
      if (span) {
        m.wall(a, b, -BEAM, 0, 0.74);
        if (!merge) m.wall(a, b, 0, RAIL, 0.95);
        continue;
      }
      if (merge) continue;
      const foot = (s: number, w: number, z: number): P3 => at(s, side * (EDGE * w + 0.4 + SLOPE * z), 0);
      m.quad(GRASS, a, foot(t, wt, zt), b, foot(u, wu, zu), 0, 1, 0, 1, vt, vu, 1);
      if (Math.max(zt, zu) > 0.9) m.wall([a[0], a[1], a[2] + 0.45], [b[0], b[1], b[2] + 0.45], 0, 0.35, 0.8);
    }
  };
  const shadow = (l: Line, t: number, u: number) => {
    const [zt, zu] = [heightAt(l, t), heightAt(l, u)];
    if (zt < 1.5 && zu < 1.5) return;
    const at = (s: number, off: number, z: number): P3 => {
      const p = spot(l, s, off);
      return [p.x + z * SUN[0], p.y + z * SUN[1], 0.36];
    };
    m.quad(SHADE, at(t, -EDGE, zt), at(t, EDGE, zt), at(u, -EDGE, zu), at(u, EDGE, zu), -1, 1, -1, 1, 0, 1);
  };

  h.lines.forEach((l, k) => {
    const flat = (t: number) => l.span[Math.min(l.span.length - 1, Math.round((t - l.from) * 2))]!;
    let many = 0;
    for (let t = l.from; t < l.to;) {
      // mosty i zmiany wysokości co pół pola, równe odcinki co całe
      const span = flat(t) || flat(Math.min(l.to, t + 0.5));
      const calm = !span && !flat(Math.min(l.to, t + 1)) && Math.abs(heightAt(l, t) - heightAt(l, t + 1)) < 0.02 && Number.isInteger(t);
      const u = Math.min(l.to, t + (calm ? 1 : 0.5));
      if (span) {
        const last = spans[spans.length - 1];
        if (last && last.l === l && last.to === t) last.to = u;
        else spans.push({ l, from: t, to: u });
      } else {
        piece(l, k, t, u, false);
        if (++many % CHUNK === 0) m.chunk(base);
      }
      t = u;
    }
    m.chunk(base);
  });
  /** Czy łącznica przechodzi tu nad niższą autostradą. */
  const over = (r: Ramp, i: number): boolean => {
    const [x, y, z] = r.pts[i]!;
    return z > 3 && h.lines.some((l) => {
      const [t, v] = l.axis ? [y / TILE, x / TILE] : [x / TILE, y / TILE];
      return t > l.from && t < l.to && Math.abs(lateral(l, t)[0] - v) * TILE < EDGE + 5 && heightAt(l, t) < z - 3;
    });
  };
  const flying: [Ramp, number][] = [];
  for (const r of h.ramps) if (!r.bare) {
    const lift = r.pts.map((_, i) => over(r, i));
    ramp(m, r, (i) => {
      if (!lift[i] && !lift[i + 1]) return false;
      flying.push([r, i]);
      return true;
    });
    m.chunk(base);
  }
  for (const s of spans) {
    for (let t = s.from; t < s.to; t += 0.5) shadow(s.l, t, t + 0.5);
    m.chunk(base);
  }
  for (const { l, from, to } of spans) {
    const k = h.lines.indexOf(l);
    // przyczółki na obu końcach i filary co dwa pola, ale nie na drodze: ta biegnie środkiem przęsła
    for (const t of [from, to]) for (const off of [-1, 1]) pillar(m, l, t, off * 6, 4);
    for (let t = from + 2; t < to - 1.5; t += 2) if (to - from > 3.4) for (const off of [-6, 0, 6]) pillar(m, l, t, off, 0.9);
    for (let t = from; t < to; t += 0.5) piece(l, k, t, t + 0.5, true);
    m.chunk(top);
  }
  for (const [r, i] of flying) ramp(m, r, (k) => k !== i, true);
  m.chunk(top);
  return { data: m.data.subarray(0, m.n * VERTEX), base, top };
}

/** Kierunek, w którym słońce rzuca cień, w metrach na metr wysokości; ten sam co na obrazkach z Blendera. */
const SUN: readonly [number, number] = [0.365, -0.59];

/** Słup pod jezdnią: dwie ściany zwrócone do kamery. */
function pillar(m: Mesh, l: Line, t: number, off: number, half: number): void {
  const z = heightAt(l, t) - BEAM * 0.6;
  if (z < 1) return;
  const { x, y, ux, uy } = spot(l, t, off);
  const w = 0.55; // połowa grubości wzdłuż jezdni
  const at = (a: number, b: number): P3 => [x + ux * a - uy * b, y + uy * a + ux * b, 0];
  const ring = [at(-w, -half), at(w, -half), at(w, half), at(-w, half)];
  ring.forEach((p, i) => m.wall(p, ring[(i + 1) % 4]!, 0, z, 0.7));
}

/** Odcinki łącznicy poza tymi, które `skip` odkłada na później; `span` rysuje je jako most. */
function ramp(m: Mesh, r: Ramp, skip: (i: number) => boolean, span = false): void {
  const many = r.pts.length;
  const dir = (i: number): [number, number] => {
    const [a, b] = [r.pts[Math.max(0, i - 1)]!, r.pts[Math.min(many - 1, i + 1)]!];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  };
  const side = (i: number, off: number, z: number): P3 => {
    const [ux, uy] = dir(i);
    const [x, y] = r.pts[i]!;
    return [x - uy * off, y + ux * off, z];
  };
  let v = 0;
  for (let i = 0; i + 1 < many; i++) {
    const j = i + 1;
    const [p, q] = [r.pts[i]!, r.pts[j]!];
    const next = v + Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (skip(i)) {
      v = next;
      continue;
    }
    // tuż pod jezdnią główną, żeby na styku wygrywała ona
    const [zi, zj] = [Math.max(0.05, p[2] - 0.03), Math.max(0.05, q[2] - 0.03)];
    const [li, lj, ri, rj] = [r.left[i]!, r.left[j]!, r.right[i]!, r.right[j]!];
    const joined = li < 2.55 || lj < 2.55;
    m.quad(RAMP, side(i, -li, zi), side(i, ri, zi), side(j, -lj, zj), side(j, rj, zj), 0, li + ri, 0, lj + rj, v, next, (joined ? 100 : 0) + li + ri, (joined ? 100 : 0) + lj + rj);
    for (const s of joined ? ([1] as const) : ([-1, 1] as const)) {
      const [oi, oj] = s > 0 ? [ri, rj] : [-li, -lj];
      const [a, b] = [side(i, oi, zi), side(j, oj, zj)];
      if (span) {
        m.wall(a, b, -BEAM, 0, 0.74);
        m.wall(a, b, 0, RAIL, 0.95);
        continue;
      }
      m.quad(GRASS, a, side(i, oi + s * (0.4 + SLOPE * zi), 0), b, side(j, oj + s * (0.4 + SLOPE * zj), 0), 0, 1, 0, 1, v, next, 1);
      if (Math.max(zi, zj) > 0.9) m.wall([a[0], a[1], a[2] + 0.45], [b[0], b[1], b[2] + 0.45], 0, 0.35, 0.8);
    }
    v = next;
  }
}

/** Wysokość mostu nad polami, które zasłania; pojazd na takim polu, a dużo niżej, chowa się pod mostem. */
export function covers(h: Highway, n: number): Map<number, number> {
  const out = new Map<number, number>();
  for (const l of h.lines) for (let t = l.from; t < l.to; t += 0.5) {
    const z = heightAt(l, t);
    if (z < 2.2 || !l.span[Math.round((t - l.from) * 2)]) continue;
    for (let off = -13; off <= 13; off += 5.2) {
      const p = spot(l, t, off);
      // most o wysokości z zasłania na ekranie to, co leży za nim
      for (const k of [0, 0.5, 1, 1.3]) {
        const back = (z * HEIGHT * k) / (2 * HH);
        const q = Math.floor(p.y / TILE - back) * n + Math.floor(p.x / TILE - back);
        out.set(q, Math.max(out.get(q) ?? 0, z));
      }
    }
  }
  return out;
}
