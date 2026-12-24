import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-ext-400.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-ext-600.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-ext-600.css';
import './ui/hud.css';
import * as THREE from 'three';
import { SITE_IDS, VEHICLES, type SiteId } from './sim/config';
import { newState, Sim, type State } from './sim/sim';
import { World, type Layout } from './sim/world';
import { Hud, type Selection } from './ui/hud';
import { Actors } from './view/actors';
import { ASSETS, Stage, toScene } from './view/stage';

const SAVE_KEY = 'miasto-i-fracht.v1';
const cover = document.getElementById('cover')!;

function loadSave(): State | null {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as State | null;
    return s?.version === 1 && !s.bankrupt ? s : null;
  } catch {
    return null;
  }
}

async function start(): Promise<void> {
  const stage = new Stage(document.getElementById('view') as HTMLCanvasElement);
  let got = 0;
  const total = 2_300_000; // przybliżony rozmiar map, tylko do paska postępu
  const progress = (n: number) => {
    got += n;
    document.getElementById('coverBar')!.style.width = `${Math.min(100, (got / total) * 100)}%`;
  };
  const [layout, fixed, dynamic, vehicles] = await Promise.all([
    fetch(`${ASSETS}layout.json`).then((r) => r.json() as Promise<Layout>),
    stage.load('static', progress),
    stage.load('dynamic', progress),
    stage.load('vehicles', progress),
  ]);
  const world = new World(layout);
  const sim = new Sim(world, loadSave() ?? newState(Date.now() >>> 0));
  stage.scene.add(fixed);
  const actors = new Actors(sim, stage.scene, dynamic, vehicles);

  // zaznaczenie zakładu: obrys placu; pojazdu: linia trasy
  const outline = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#ffffff', depthTest: false, transparent: true }));
  const routeLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#ffd34d', depthTest: false, transparent: true }));
  outline.visible = routeLine.visible = false;
  outline.renderOrder = routeLine.renderOrder = 5;
  stage.scene.add(outline, routeLine);

  const boxes = new Map<SiteId, THREE.Box3>();
  for (const id of SITE_IDS) {
    const [x0, y0, x1, y1, h] = layout.sites[id].pick;
    boxes.set(id, new THREE.Box3().setFromPoints([toScene(x0, y0, 0), toScene(x1, y1, h)]));
  }

  const drawRoute = (id: number) => {
    const v = sim.state.vehicles.find((o) => o.id === id);
    if (!v) return;
    const pts: THREE.Vector3[] = [];
    if (VEHICLES[v.kind].rail) {
      const a = layout.sites[v.from].rail!;
      const len = (layout.sites[v.to].rail! - a + world.railLength) % world.railLength;
      for (let s = 0; s <= len; s += 3) {
        const p = world.railAt(a + s);
        pts.push(toScene(p.x, p.y, 0.6));
      }
    } else for (const [x, y] of world.truckPath(v.from, v.to).pts) pts.push(toScene(x, y, 0.4));
    routeLine.geometry.dispose();
    routeLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);
  };

  const select = (s: Selection) => {
    hud.selection = s;
    outline.visible = s?.kind === 'site';
    routeLine.visible = s?.kind === 'vehicle';
    if (s?.kind === 'site') {
      const b = boxes.get(s.id)!;
      const size = b.getSize(new THREE.Vector3());
      const mid = b.getCenter(new THREE.Vector3());
      outline.geometry.dispose();
      outline.geometry = new THREE.EdgesGeometry(new THREE.PlaneGeometry(size.x, size.z).rotateX(-Math.PI / 2));
      outline.position.set(mid.x, 0.3, mid.z);
      stage.focus(new THREE.Vector3(mid.x, 0, mid.z), Math.max(85, Math.min(150, stage.camera.position.distanceTo(stage.controls.target))));
    }
    if (s?.kind === 'vehicle') {
      drawRoute(s.id);
      const p = actors.position(s.id);
      if (p) stage.focus(p, 70);
    }
    hud.refresh(true);
  };
  const save = () => {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(sim.state));
    } catch {
      // przeglądarka bez pamięci lokalnej: gra działa, tylko się nie zapisuje
    }
  };
  let leaving = false;
  const restart = () => {
    leaving = true;
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      // jak wyżej
    }
    location.reload();
  };
  const hud = new Hud(sim, { select, restart });

  // kliknięcie odróżniamy od przeciągania mapy
  let down: { x: number; y: number } | null = null;
  const canvas = stage.renderer.domElement;
  canvas.addEventListener('pointerdown', (e) => (down = e.button === 0 ? { x: e.clientX, y: e.clientY } : null));
  canvas.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), stage.camera);
    const vehicle = actors.pick(ray);
    if (vehicle !== null) return select({ kind: 'vehicle', id: vehicle });
    let hit: { id: SiteId; d: number } | null = null;
    const p = new THREE.Vector3();
    for (const [id, b] of boxes) {
      if (!ray.ray.intersectBox(b, p)) continue;
      const d = p.distanceTo(ray.ray.origin);
      if (!hit || d < hit.d) hit = { id, d };
    }
    select(hit ? { kind: 'site', id: hit.id } : null);
  });

  const markPos = new THREE.Vector3();
  const placeMarks = () => {
    for (const [id, b] of boxes) {
      b.getCenter(markPos).y = b.max.y + 2;
      const near = markPos.distanceTo(stage.camera.position) < 170;
      markPos.project(stage.camera);
      const on = markPos.z < 1 && Math.abs(markPos.x) < 1.05 && Math.abs(markPos.y) < 1.05;
      hud.placeMark(id, (markPos.x * 0.5 + 0.5) * innerWidth, (0.5 - markPos.y * 0.5) * innerHeight, on, near);
    }
  };

  let last = performance.now();
  let uiClock = 0;
  let saveClock = 0;
  const tick = (now: number) => {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    const simDt = sim.state.bankrupt ? 0 : dt * hud.speed;
    sim.step(simDt);
    actors.update(dt, simDt);
    if (hud.selection?.kind === 'vehicle') {
      const p = actors.position(hud.selection.id);
      if (p) stage.follow(p);
    }
    stage.update(dt);
    placeMarks();
    if ((uiClock += dt) > 0.2) {
      uiClock = 0;
      hud.refresh();
    }
    if ((saveClock += dt) > 8) {
      saveClock = 0;
      save();
    }
  };
  addEventListener('pagehide', () => {
    if (!leaving) save();
  });
  hud.refresh();
  stage.renderer.setAnimationLoop(tick);
  cover.classList.add('off');
  if (import.meta.env.DEV || location.hash === '#test') Object.assign(window, { game: { sim, stage, hud, select, tick, actors } });
}

start().catch((e: unknown) => {
  console.error(e);
  document.getElementById('coverText')!.textContent = 'Nie udało się uruchomić mapy. Gra potrzebuje przeglądarki z WebGL 2.';
});
