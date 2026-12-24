import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-ext-400.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-ext-600.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-ext-600.css';
import './ui/hud.css';
import { PRODUCTS, VEHICLES } from './sim/config';
import { newState, Sim, type State } from './sim/sim';
import { Hud, type Selection } from './ui/hud';
import { Minimap } from './ui/minimap';
import { Ambient, type View } from './view/ambient';
import { loadAssets, makeThumbs } from './view/assets';
import { MapCamera } from './view/camera';
import { HH, HW, Renderer } from './view/gl';
import { List, px, py, Scene } from './view/scene';
import { drawVehicles, pickPlace, pickVehicle } from './view/fleet';
import { generate } from './world/gen';
import { TILE } from './world/route';

const SAVE_KEY = 'miasto-i-fracht.v2';
const $ = (id: string) => document.getElementById(id)!;
const cover = $('cover');
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r)));

function loadSave(): State | null {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as State | null;
    return s?.version === 2 && !s.bankrupt ? s : null;
  } catch {
    return null;
  }
}

async function start(): Promise<void> {
  const canvas = $('view') as HTMLCanvasElement;
  const over = $('over') as HTMLCanvasElement;
  const { atlas, images } = await loadAssets((q) => ($('coverBar').style.width = `${q * 100}%`));
  const renderer = new Renderer(canvas, atlas, images);
  const hud = new Hud(makeThumbs(atlas, images), { select: (s) => select(s), newWorld: (n) => void newWorld(n), zoom: (k) => cam.step(k) });
  for (const b of [...images.atlas, ...images.shadow, images.ground]) b.close();

  let sim!: Sim;
  let scene!: Scene;
  let ambient!: Ambient;
  const moving = new List(4096);
  let drawn: Float32Array = new Float32Array(0);
  const minimap = new Minimap($('minimap') as HTMLCanvasElement, (x, y) => cam.focus(px(x, y), py(x, y)));
  const cam = new MapCamera(canvas, () => ({ x0: -sim.map.n * HW, x1: sim.map.n * HW, y0: 0, y1: 2 * sim.map.n * HH }), (sx, sy) => {
    const p = cam.toWorld(sx, sy);
    const v = pickVehicle(sim, p, cam.zoom);
    if (v !== null) return select({ kind: 'vehicle', id: v });
    const place = pickPlace(sim.map, atlas, p);
    if (place) return select({ kind: 'site', id: place });
    const x = Math.floor((p.x / HW + p.y / HH) / 2);
    const y = Math.floor((p.y / HH - p.x / HW) / 2);
    const c = sim.map.cities.find((q) => Math.hypot(q.x - x, q.y - y) < q.radius + 1);
    select(c ? { kind: 'city', id: c.id } : null);
  });

  const owned = (id: string) => sim.state.sites[id]?.owned ?? false;
  const rebuild = () => {
    if (!scene.refresh(sim.state.cities.map((c) => c.population), owned)) return;
    renderer.shadows.set(scene.shadows.data, scene.shadows.n);
  };
  const open = (seed: number, state?: State) => {
    const map = generate(seed);
    sim = new Sim(map, state ?? newState(map));
    scene = new Scene(atlas, map);
    ambient = new Ambient(map, atlas, scene);
    renderer.setMap(map);
    renderer.ground.set(scene.ground.data, scene.ground.n);
    rebuild();
    minimap.load(map);
    hud.load(sim);
    const c = map.cities.find((q) => q.kind === 'capital')!;
    cam.jump(px(c.x, c.y), py(c.x, c.y) + 60, innerWidth < 760 ? 0.42 : 0.55);
  };
  const newWorld = async (seed?: number) => {
    $('coverText').textContent = 'Układam nowy świat';
    cover.classList.remove('off');
    await new Promise((r) => setTimeout(r, 350));
    open(seed ?? Math.floor(Math.random() * 999_999) + 1);
    save();
    await nextFrame();
    cover.classList.add('off');
  };
  const save = () => {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(sim.state));
    } catch {
      // przeglądarka bez pamięci lokalnej: gra działa, tylko się nie zapisuje
    }
  };

  function select(s: Selection): void {
    hud.selection = s;
    hud.refresh(true);
    // panel zasłania część mapy, więc środek widoku przesuwamy na resztę ekranu
    const wide = innerWidth > 760;
    cam.inset = s ? (wide ? { x: 185, y: 0 } : { x: 0, y: innerHeight * 0.25 }) : { x: 0, y: 0 };
    scene.glow = s?.kind === 'site' ? s.id : null;
    rebuild();
    if (s?.kind === 'site') {
      const p = sim.place(s.id);
      cam.focus(px(p.x + p.w / 2, p.y + p.d / 2), py(p.x + p.w / 2, p.y + p.d / 2) - 60, Math.max(0.5, cam.zoom));
    } else if (s?.kind === 'city') {
      const c = sim.map.cities[s.id]!;
      cam.focus(px(c.x, c.y), py(c.x, c.y), Math.max(0.3, cam.zoom));
    } else if (s?.kind === 'vehicle') cam.step(Math.max(1, 0.6 / cam.zoom));
  }

  const saved = loadSave();
  try {
    open(saved?.world ?? Math.floor(Math.random() * 999_999) + 1, saved ?? undefined);
  } catch (e) {
    if (!saved) throw e;
    open(Math.floor(Math.random() * 999_999) + 1); // zapis z innej wersji generatora
  }

  const ctx = over.getContext('2d')!;
  let dirtyOver = false;
  const drawOver = (dpr: number) => {
    const s = hud.selection;
    if (!s && !dirtyOver) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, over.width, over.height);
    dirtyOver = false;
    const line = (pts: [number, number][], color: string, w: number, close = false) => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => {
        const p = cam.toScreen(px(x, y), py(x, y));
        ctx[i ? 'lineTo' : 'moveTo'](p.x * dpr, p.y * dpr);
      });
      if (close) ctx.closePath();
      ctx.lineJoin = ctx.lineCap = 'round';
      ctx.strokeStyle = '#20191acc';
      ctx.lineWidth = (w + 3) * dpr;
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = w * dpr;
      ctx.stroke();
      dirtyOver = true;
    };
    if (s?.kind === 'site') {
      const { x, y, w, d } = sim.place(s.id);
      line([[x, y + d], [x + w, y + d], [x + w, y]], '#ffffff', 2.5);
    } else if (s?.kind === 'vehicle') {
      const v = sim.state.vehicles.find((o) => o.id === s.id);
      if (v) line(sim.path(v).pts.map(([x, y]) => [x / TILE, y / TILE]), PRODUCTS[v.product].color, 3.5);
    }
  };

  const working = (id: string) => (owned(id) ? sim.state.sites[id]!.running : 0.4);
  let last = performance.now();
  let uiClock = 0;
  let saveClock = 0;
  let time = 0;
  const tick = (now: number) => {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    time += dt;
    const speed = sim.state.bankrupt ? 0 : hud.speed;
    sim.step(dt * speed);
    if (hud.selection?.kind === 'vehicle') {
      const { id } = hud.selection;
      const v = sim.state.vehicles.find((o) => o.id === id);
      if (v) {
        const p = sim.pose(v);
        cam.focus(px(p.x / TILE, p.y / TILE), py(p.x / TILE, p.y / TILE));
      }
    }
    cam.update(dt);
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = Math.round(canvas.clientWidth * dpr);
    const h = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = over.width = w;
      canvas.height = over.height = h;
      dirtyOver = true;
    }
    const a = cam.toWorld(0, 0);
    const b = cam.toWorld(canvas.clientWidth, canvas.clientHeight);
    const view: View = { x0: a.x, y0: a.y, x1: b.x, y1: b.y, zoom: cam.zoom };
    rebuild();
    moving.n = 0;
    const steam = drawVehicles(sim, atlas, scene, moving);
    ambient.update(speed ? dt * (1 + (speed - 1) * 0.35) : 0, view, working, steam);
    ambient.draw(moving, view);
    const c = { x: cam.x, y: cam.y, zoom: cam.zoom * dpr };
    const out = scene.compose(moving, c, w, h, drawn);
    drawn = out.data;
    renderer.objects.set(out.data, out.count);
    renderer.render(c, time);
    drawOver(dpr);
    hud.placeMarks(cam);
    if ((uiClock += dt) > 0.2) {
      uiClock = 0;
      hud.refresh();
      const tile = (q: { x: number; y: number }) => ({ x: (q.x / HW + q.y / HH) / 2, y: (q.y / HH - q.x / HW) / 2 });
      minimap.draw(
        [tile(a), tile({ x: b.x, y: a.y }), tile(b), tile({ x: a.x, y: b.y })],
        sim.state.vehicles.map((v) => ({ ...sim.pose(v), r: VEHICLES[v.kind].rail ? 5 : 3.5, color: PRODUCTS[v.product].color })),
      );
    }
    if ((saveClock += dt) > 8) {
      saveClock = 0;
      save();
    }
  };
  addEventListener('pagehide', save);
  tick(last);
  hud.refresh(true);
  cover.classList.add('off');
  const loop = (now: number) => {
    tick(now);
    requestAnimationFrame(loop);
  };
  if (location.hash !== '#test') requestAnimationFrame(loop);
  if (import.meta.env.DEV || location.hash === '#test') {
    Object.assign(window, { game: { get sim() { return sim; }, get scene() { return scene; }, get ambient() { return ambient; }, hud, cam, select, tick, open, renderer } });
  }
}

start().catch((e: unknown) => {
  console.error(e);
  $('coverText').textContent = 'Nie udało się uruchomić mapy. Gra potrzebuje przeglądarki z WebGL 2.';
});
