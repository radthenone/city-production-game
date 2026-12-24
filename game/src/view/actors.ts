// Wszystko, co się rusza: pojazdy gracza, ruch uliczny, wiatraki, dym i nowe budynki.
import * as THREE from 'three';
import { VEHICLES, type Product, type VehicleKind } from '../sim/config';
import type { Sim, Vehicle } from '../sim/sim';
import type { Cell, Path, Pose } from '../sim/world';
import { blenderName, headingToRotation, toScene } from './stage';

interface Unit {
  root: THREE.Group;
  wheels: { node: THREE.Object3D; radius: number }[];
  rods: { node: THREE.Object3D; base: THREE.Vector3; crank: number }[];
  loads: THREE.Object3D[];
  length: number;
}
const WAGON: Record<Product, string> = {
  coal: 'wagon_hopper', ore: 'wagon_hopper', steel: 'wagon_open', grain: 'wagon_van', bread: 'wagon_van', tools: 'wagon_van',
};
const TRAIN: Partial<Record<VehicleKind, { loco: string; wagons: number }>> = {
  train_steam: { loco: 'loco_steam', wagons: 4 },
  train_diesel: { loco: 'loco_diesel', wagons: 5 },
};
const CARS = ['car_taxi', 'car_hatch', 'car_suv', 'car_van', 'car_bus', 'car_garbage'];

class Templates {
  private readonly map = new Map<string, THREE.Object3D>();

  constructor(group: THREE.Group) {
    group.updateMatrixWorld(true);
    group.traverse((o) => {
      const n = blenderName(o);
      if (/^(truck|car|loco|wagon)_[a-z]+$/.test(n)) this.map.set(n, o);
    });
  }

  make(name: string): Unit {
    const src = this.map.get(name);
    if (!src) throw new Error(`Brak modelu ${name}`);
    const root = new THREE.Group();
    const copy = src.clone(true);
    copy.position.set(0, 0, 0);
    root.add(copy);
    const unit: Unit = { root, wheels: [], rods: [], loads: [], length: (src.userData.length as number | undefined) ?? 6 };
    copy.traverse((o) => {
      const n = blenderName(o);
      if (o.userData.radius) unit.wheels.push({ node: o, radius: o.userData.radius as number });
      if (o.userData.crank) unit.rods.push({ node: o, base: o.position.clone(), crank: o.userData.crank as number });
      if (/:load\d$/.test(n)) unit.loads.push(o);
    });
    return unit;
  }
}

function place(u: Unit, p: Pose, z: number, travelled: number, k: number): void {
  const pos = toScene(p.x, p.y, z);
  // łagodne dojście zamiast skoku, gdy auto zmienia pas albo miejsce na placu
  if (u.root.position.distanceToSquared(pos) > 400) u.root.position.copy(pos);
  else u.root.position.lerp(pos, k);
  const want = headingToRotation(p.heading);
  const diff = Math.atan2(Math.sin(want - u.root.rotation.y), Math.cos(want - u.root.rotation.y));
  u.root.rotation.y += diff * k;
  for (const w of u.wheels) w.node.rotation.x = (travelled / w.radius) % (Math.PI * 2);
  for (const r of u.rods) {
    const a = u.wheels.length ? travelled / u.wheels[0]!.radius : 0;
    r.node.position.set(r.base.x, r.base.y + r.crank * (1 - Math.cos(a)), r.base.z - r.crank * Math.sin(a));
  }
}

export class Actors {
  private readonly templates: Templates;
  private readonly fleet = new Map<number, { key: string; units: Unit[]; travelled: number; lastS: number }>();
  private readonly traffic: { unit: Unit; path: Path; s: number; speed: number; wait: number }[] = [];
  private readonly spinners: { node: THREE.Object3D; axis: 'x' | 'y' | 'z'; rps: number; site: string }[] = [];
  private readonly growth: { node: THREE.Object3D; pop: number; t: number }[] = [];
  private readonly puffs: THREE.InstancedMesh;
  private readonly puffData: { pos: THREE.Vector3; age: number; life: number; size: number }[] = [];
  private emitClock = 0;
  private nextPuff = 0;

  constructor(private readonly sim: Sim, private readonly scene: THREE.Scene, dynamic: THREE.Group, vehicles: THREE.Group) {
    this.templates = new Templates(vehicles);
    scene.add(dynamic);
    dynamic.traverse((o) => {
      const n = blenderName(o);
      const axis = o.userData.spinAxis as string | undefined;
      // oś Y Blendera to -Z w Three.js
      if (axis) this.spinners.push({ node: o, axis: axis === 'y' ? 'z' : axis === 'z' ? 'y' : 'x', rps: o.userData.spinRps as number, site: n.split(':')[0]! });
      // ACES mocno przyciemnia błękity, więc woda w grze dostaje jaśniejszą barwę niż w Blenderze
      if (n === 'water' && o instanceof THREE.Mesh) (o.material as THREE.MeshStandardMaterial).color.set('#a4dbe4');
      const g = /^grow:(\d+)$/.exec(n);
      if (g) {
        const pop = sim.world.layout.growth[Number(g[1])]!.pop;
        const built = sim.state.population >= pop;
        o.visible = built;
        this.growth.push({ node: o, pop, t: built ? 1 : 0 });
      }
    });
    const mat = new THREE.MeshLambertMaterial({ color: '#e9e6e0', transparent: true, opacity: 0.62, depthWrite: false });
    this.puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), mat, 320);
    this.puffs.frustumCulled = false;
    for (let k = 0; k < this.puffs.count; k++) this.puffData.push({ pos: new THREE.Vector3(), age: 1, life: 1, size: 0 });
    scene.add(this.puffs);
    this.spawnTraffic();
  }

  private spawnTraffic(): void {
    const I = [2, 7, 12];
    const J = [-8, -4, 0, 4, 8];
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 18; k++) {
      const a = Math.floor(rnd() * 2);
      const b = a + 1 + Math.floor(rnd() * (2 - a));
      const c = Math.floor(rnd() * 4);
      const d = c + 1 + Math.floor(rnd() * (4 - c));
      const ring: Cell[] = [];
      for (let i = I[a]!; i < I[b]!; i++) ring.push([i, J[c]!]);
      for (let j = J[c]!; j < J[d]!; j++) ring.push([I[b]!, j]);
      for (let i = I[b]!; i > I[a]!; i--) ring.push([i, J[d]!]);
      for (let j = J[d]!; j > J[c]!; j--) ring.push([I[a]!, j]);
      if (rnd() < 0.5) ring.reverse();
      const path = this.sim.world.lanePath(ring, true);
      const unit = this.templates.make(CARS[k % 9 < 6 ? k % 9 : k % 4]!);
      this.scene.add(unit.root);
      this.traffic.push({ unit, path, s: rnd() * path.length, speed: 7 + rnd() * 3, wait: 0 });
    }
  }

  private unitsFor(v: Vehicle): { key: string; units: Unit[] } {
    const train = TRAIN[v.kind];
    const names = train ? [train.loco, ...Array<string>(train.wagons).fill(WAGON[v.product])] : [v.kind];
    return { key: names.join(), units: names.map((n) => this.templates.make(n)) };
  }

  /** Środek pojazdu w scenie - do śledzenia kamerą i klikania. */
  position(id: number): THREE.Vector3 | null {
    return this.fleet.get(id)?.units[0]?.root.position ?? null;
  }

  pick(ray: THREE.Raycaster): number | null {
    let best: { id: number; d: number } | null = null;
    const p = new THREE.Vector3();
    for (const [id, f] of this.fleet) {
      for (const u of f.units) {
        p.copy(u.root.position).y += 1.5;
        const d = ray.ray.distanceToPoint(p);
        const along = p.distanceTo(ray.ray.origin);
        if (d < Math.max(u.length * 0.45, along * 0.012) && (!best || along < best.d)) best = { id, d: along };
      }
    }
    return best?.id ?? null;
  }

  update(dt: number, simDt: number): void {
    const k = Math.min(1, dt * 14 * Math.max(1, simDt / Math.max(dt, 1e-6)));
    this.updateFleet(simDt, k);
    this.updateTraffic(simDt);
    for (const s of this.spinners) {
      const st = this.sim.state.sites[s.site as 'mill'];
      s.node.rotation[s.axis] += simDt * s.rps * Math.PI * 2 * (st?.owned ? 0.25 + 0.75 * st.running : 0.12);
    }
    for (const g of this.growth) {
      if (this.sim.state.population >= g.pop && g.t < 1) {
        g.t = Math.min(1, g.t + dt / 6);
        g.node.visible = true;
        g.node.scale.set(1, Math.max(0.01, 1 - (1 - g.t) ** 3), 1);
      }
    }
    this.updateSmoke(simDt);
  }

  private updateFleet(simDt: number, k: number): void {
    const { sim } = this;
    for (const [id, f] of this.fleet) {
      if (sim.state.vehicles.some((v) => v.id === id)) continue;
      for (const u of f.units) this.scene.remove(u.root);
      this.fleet.delete(id);
    }
    for (const v of sim.state.vehicles) {
      let f = this.fleet.get(v.id);
      const train = TRAIN[v.kind];
      const key = train ? [train.loco, ...Array<string>(train.wagons).fill(WAGON[v.product])].join() : v.kind;
      if (!f || f.key !== key) {
        if (f) for (const u of f.units) this.scene.remove(u.root);
        f = { ...this.unitsFor(v), travelled: 0, lastS: v.s };
        for (const u of f.units) this.scene.add(u.root);
        this.fleet.set(v.id, f);
        for (const u of f.units) u.root.position.set(1e6, 0, 0); // pierwsze ustawienie bez wygładzania
      }
      if (v.moving) f.travelled += VEHICLES[v.kind].speed * simDt;
      let back = 0;
      f.units.forEach((u, n) => {
        if (n > 0) back += u.length / 2;
        place(u, sim.pose(v, back), 0, f.travelled, VEHICLES[v.kind].rail ? 1 : k);
        back += u.length / 2 + 0.25;
        u.loads.forEach((l, m) => (l.visible = v.cargo > (VEHICLES[v.kind].capacity * (m + 0.2)) / u.loads.length));
      });
      if (v.kind === 'train_steam' && v.moving && Math.random() < simDt * 9) {
        const u = f.units[0]!.root;
        const stack = new THREE.Vector3(0, 4.6, 3.1).applyQuaternion(u.quaternion).add(u.position);
        this.puff(stack, 0.75, 1.8);
      }
    }
  }

  private updateTraffic(simDt: number): void {
    const dt = Math.min(simDt, 0.12);
    const trucks = this.sim.state.vehicles.filter((v) => !VEHICLES[v.kind].rail).map((v) => this.sim.pose(v));
    const poses = this.traffic.map((c) => c.path.at(c.s));
    this.traffic.forEach((c, n) => {
      const me = poses[n]!;
      const near = (p: Pose, reach: number) => {
        if (Math.cos(p.heading - me.heading) < 0.5) return false;
        const dx = p.x - me.x;
        const dy = p.y - me.y;
        const along = dx * Math.cos(me.heading) + dy * Math.sin(me.heading);
        return along > 0.05 && along < reach && Math.abs(-dx * Math.sin(me.heading) + dy * Math.cos(me.heading)) < 1.6;
      };
      const blocked = trucks.some((p) => near(p, 9)) || poses.some((p, m) => m !== n && near(p, 9.5));
      c.wait = blocked ? c.wait + dt : 0;
      if (!blocked || c.wait > 6) c.s = (c.s + c.speed * dt) % c.path.length;
      place(c.unit, c.path.at(c.s), 0, c.s, 1);
    });
  }

  private puff(pos: THREE.Vector3, size: number, life: number): void {
    const p = this.puffData[this.nextPuff]!;
    this.nextPuff = (this.nextPuff + 1) % this.puffData.length;
    p.pos.copy(pos);
    p.age = 0;
    p.life = life;
    p.size = size;
  }

  private updateSmoke(simDt: number): void {
    this.emitClock += simDt;
    if (this.emitClock > 0.34) {
      this.emitClock = 0;
      for (const e of this.sim.world.layout.emitters) {
        const st = this.sim.state.sites[e.site];
        if (st.owned && st.running > 0.12) this.puff(toScene(e.x, e.y, e.z), e.size * (0.6 + 0.5 * st.running), 5.5);
      }
    }
    const m = new THREE.Matrix4();
    const dt = Math.min(simDt, 0.2);
    this.puffData.forEach((p, i) => {
      if (p.age < p.life) {
        p.age += dt;
        p.pos.y += dt * 2.3;
        p.pos.x += dt * (0.7 + 0.25 * p.age);
      }
      const t = p.age / p.life;
      const s = t >= 1 ? 0 : p.size * (0.55 + 1.9 * t) * Math.min(1, (1 - t) * 2.2);
      m.makeScale(s, s, s).setPosition(p.pos);
      this.puffs.setMatrixAt(i, m);
    });
    this.puffs.instanceMatrix.needsUpdate = true;
  }
}
