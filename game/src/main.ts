import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-ext-400.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/barlow/latin-ext-600.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-ext-600.css';
import './ui/hud.css';
import { DEFAULT_NAMES, HQ, PRODUCTS, TEST_MONEY, VEHICLES } from './sim/config';
import { DEFAULT_FOUNDING, ME, newState, Sim, slim, upgradeSave, type Founding, type State } from './sim/sim';
import { deck } from './sim/trade';
import { FoundForm } from './ui/found';
import { Hud, type Selection } from './ui/hud';
import { Minimap } from './ui/minimap';
import { Ambient, type View } from './view/ambient';
import { Farms } from './view/farm';
import { Freight } from './view/freight';
import { loadAssets, Thumbs } from './view/assets';
import { MapCamera } from './view/camera';
import { deckMesh } from './view/deck';
import { HEIGHT, HH, HW, Renderer, viewOf } from './view/gl';
import { Motorway } from './view/motorway';
import { List, px, py, Scene } from './view/scene';
import { drawVehicles, pickPlace, pickVehicle } from './view/fleet';
import type { Look } from './view/scene';
import { isBoard, isHq } from './world/catalog';
import { generate, type Place } from './world/gen';
import { TILE } from './world/route';

const SAVE_KEY = 'miasto-i-fracht.v4';
const $ = (id: string) => document.getElementById(id)!;
const cover = $('cover');
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r)));

function loadSave(): State | null {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as State | null;
    return s && s.version >= 4 && !s.companies[ME]!.bankrupt ? upgradeSave(s) : null;
  } catch {
    return null;
  }
}

async function start(): Promise<void> {
  const canvas = $('view') as HTMLCanvasElement;
  const over = $('over') as HTMLCanvasElement;
  const { atlas, images } = await loadAssets((q) => ($('coverBar').style.width = `${q * 100}%`));
  const renderer = new Renderer(canvas, atlas, images);
  const thumbs = new Thumbs(atlas, images);
  const hud = new Hud(thumbs, (p) => {
    const q = look(p);
    return -(atlas.sprites[q ? `${q.sprite}_${q.turn}` : 'plaza_0']?.y ?? 0) - 8;
  }, { select: (s) => select(s), found: () => found(), zoom: (k) => cam.step(k) });
  let before: State | null = null; // gra, do której można wrócić z formularza
  let founding = false;
  const form = new FoundForm(thumbs, {
    look: (f) => setSim(newState(sim.map, f)),
    world: (n) => void newWorld(n ?? randomWorld()),
    start: () => play(),
    cancel: () => {
      open(before!.world, before!);
      play();
    },
  });
  for (const b of [...images.atlas, ...images.shadow, images.ground]) b.close();

  let sim!: Sim;
  let scene!: Scene;
  let ambient!: Ambient;
  let motorway!: Motorway;
  let freight!: Freight;
  let farms!: Farms;
  const moving = new List(4096);
  let drawn: Float32Array = new Float32Array(0);
  const minimap = new Minimap($('minimap') as HTMLCanvasElement, (x, y) => cam.focus(px(x, y), py(x, y)));
  const cam = new MapCamera(canvas, () => ({ x0: -sim.map.n * HW, x1: sim.map.n * HW, y0: 0, y1: 2 * sim.map.n * HH }), (sx, sy) => {
    const p = cam.toWorld(sx, sy);
    const v = pickVehicle(sim, freight, p, cam.zoom);
    if (v !== null) return select({ kind: 'vehicle', id: v });
    const seen = sim.map.places.filter((q) => !q.host).flatMap((q) => {
      const l = look(q);
      return l ? [{ ...q, sprite: `${l.sprite}_${l.turn}` }] : isHq(q.type) ? [{ ...q, sprite: 'plaza_0' }] : [];
    });
    const boards = sim.map.spots.filter((q) => isBoard(q.kind) && q.grow <= sim.spread(q.city)).map((q) => ({ ...q, w: 1, d: 1, sprite: `${q.kind === 'way' ? 'billboard' : q.kind}_${q.turn}` }));
    const hit = pickPlace([...seen, ...boards], atlas, p);
    if (hit) return select(sim.net.places.has(hit) ? { kind: 'site', id: hit } : { kind: 'ad', id: hit });
    const line = ambient.pick(p, cam.zoom);
    if (line) return select({ kind: 'ad', id: line });
    const x = Math.floor((p.x / HW + p.y / HH) / 2);
    const y = Math.floor((p.y / HH - p.x / HW) / 2);
    const stop = sim.map.spots.find((q) => q.kind === 'stop' && q.x === x && q.y === y && q.grow <= sim.spread(q.city));
    if (stop) return select({ kind: 'ad', id: stop.id });
    const c = sim.map.cities.find((q) => Math.hypot(q.x - x, q.y - y) < q.radius + 1);
    select(c ? { kind: 'city', id: c.id } : null);
  });

  let series = 0;
  /** Odbiorcy towaru z zaznaczonego punktu albo pojazdu; na mapie dostają kolor firmy. */
  let lit = new Map<string, number>();
  let litKey = '';
  const highlight = () => {
    const s = hud.selection;
    const v = s?.kind === 'vehicle' ? sim.vehicle(s.id) : undefined;
    const from = founding ? '' : s?.kind === 'site' && (sim.usable(s.id, ME)) ? s.id : v?.owner === ME ? v.from : '';
    const key = from && `${series}.${from}.${sim.changes}.${sim.site(from).level}`;
    if (key === litKey) return;
    litKey = key;
    lit = new Map();
    // lokal świeci razem ze swoim centrum; własne punkty mocniej niż te do kupienia
    if (from) for (const id of sim.receivers(from)) {
      const at = sim.place(id).host ?? id;
      lit.set(at, Math.max(lit.get(at) ?? 0, sim.site(id).owner === ME ? 1.3 : 1.17));
    }
  };
  const owner = (id: string) => {
    const o = sim.site(id).owner;
    return o < 0 ? null : sim.company(o).color;
  };
  /** Wygląd punktu: centrala według poziomu, a w trakcie budowy plac budowy. */
  const look = (p: Place): Look | null => {
    const color = owner(p.id);
    const st = sim.site(p.id);
    const works = (half: boolean): Look => (p.w >= p.d ? { sprite: `${half ? 'rise' : 'dig'}${p.w}${p.d}`, turn: 0, color } : { sprite: `${half ? 'rise' : 'dig'}${p.d}${p.w}`, turn: 1, color });
    if (isHq(p.type)) {
      if (st.owner < 0) return p.type === 'hq' ? { sprite: 'hq1', turn: p.turn, color: null } : null;
      if (st.build) return works(sim.state.day > (st.build.from + st.build.until) / 2);
      return { sprite: HQ[st.level - 1]!.sprite, turn: p.turn, color };
    }
    const stage = sim.stage(p.id);
    if (stage === 0) return null;
    if (stage < 3) return works(stage === 2);
    return lit.has(p.id) ? { sprite: p.sprite, turn: p.turn, color: sim.me.color, wash: lit.get(p.id)! } : { sprite: p.sprite, turn: p.turn, color };
  };
  const adColor = (spot: string) => {
    const a = sim.ad(spot);
    return a ? sim.company(a.owner).color : null;
  };
  /** Etapy budów, które zmieniają obraz bez zmiany właściciela. */
  let staged: { map: Sim['map'] | null; list: Place[] } = { map: null, list: [] };
  const phases = () => {
    let out = '';
    if (staged.map !== sim.map) staged = { map: sim.map, list: sim.map.places.filter((p) => p.grow || isHq(p.type)) };
    for (const p of staged.list) {
      if (p.grow) out += sim.stage(p.id);
      else if (isHq(p.type)) {
        const b = sim.site(p.id).build;
        if (b) out += `${p.id}${sim.state.day > (b.from + b.until) / 2}`;
      }
    }
    return out;
  };
  let mapped = -1;
  let mappedAt = 0;
  const rebuild = () => {
    highlight();
    const now = performance.now();
    const dpr = Math.min(2, devicePixelRatio || 1);
    scene.refresh(now, sim.state.day, sim.state.cities.map((c) => c.population), `${series}.${sim.changes}.${phases()}.${litKey}`, look, adColor, viewOf({ x: cam.x, y: cam.y, zoom: cam.zoom * dpr }, canvas.width, canvas.height));
    renderer.load(scene.parts);
    if (mapped !== scene.version && now - mappedAt > 4000) {
      mapped = scene.version;
      mappedAt = now;
      minimap.load(sim.map, scene.town);
    }
  };
  const setSim = (state: State) => {
    sim = new Sim(sim.map, state);
    series++;
    scene.settle(state.cities.map((c) => c.population));
    hud.load(sim);
  };
  const view = (city: number) => {
    const c = sim.map.cities[city]!;
    const hq = sim.me.hq && sim.me.home === city ? sim.place(sim.me.hq) : c;
    cam.inset = founding && innerWidth > 760 ? { x: -200, y: 0 } : { x: 0, y: 0 };
    cam.focus(px(hq.x + 1, hq.y + 1), py(hq.x + 1, hq.y + 1), innerWidth < 760 ? 0.42 : 0.55);
  };
  const randomWorld = () => Math.floor(Math.random() * 999_999) + 1;
  const open = (seed: number, state?: State) => {
    const map = generate(seed, state?.layout);
    sim = new Sim(map, state ?? newState(map));
    series++;
    scene = new Scene(atlas, map, sim.state.cities.map((c) => c.population));
    ambient = new Ambient(map, atlas, scene);
    motorway = new Motorway(map, atlas, scene);
    freight = new Freight(map, atlas, scene);
    farms = new Farms(map, atlas, scene);
    ambient.brand = (city, r) => sim.street(city, r);
    ambient.abroad = { day: () => sim.state.day, deck: (k) => deck(sim, k) };
    renderer.setMap(map, map.high && deckMesh(map.high));
    mappedAt = 0;
    mapped = -1;
    rebuild();
    hud.load(sim);
    const c = map.cities[Math.max(0, sim.me.home)]!;
    cam.jump(px(c.x, c.y), py(c.x, c.y) + 60, innerWidth < 760 ? 0.42 : 0.55);
  };
  /** Formularz na tle nowego świata; założenia firmy nie da się cofnąć dopiero po zatwierdzeniu. */
  const found = (seed = randomWorld(), old?: Founding) => {
    if (!founding) before = sim && !sim.me.bankrupt ? sim.state : null;
    founding = true;
    const f = old ?? { ...DEFAULT_FOUNDING, name: DEFAULT_NAMES[seed % DEFAULT_NAMES.length]! };
    if (sim?.map.seed !== seed || sim.state === before) open(seed);
    setSim(newState(sim.map, f));
    document.body.classList.add('founding');
    form.show(sim.map, f, !!before);
    view(1);
  };
  const newWorld = async (seed: number) => {
    const { name, color, logo } = sim.me;
    $('coverText').textContent = 'Układam nowy świat';
    cover.classList.remove('off');
    await new Promise((r) => setTimeout(r, 350));
    found(seed, { name, color, logo, rivals: sim.state.companies.length - 1, difficulty: sim.state.difficulty, rich: sim.me.money === TEST_MONEY && sim.state.lesson === null, lesson: sim.state.lesson !== null });
    await nextFrame();
    cover.classList.add('off');
  };
  const play = () => {
    founding = false;
    before = null;
    form.hide();
    document.body.classList.remove('founding');
    if (sim.me.hq) view(sim.me.home);
    else {
      // drugi krok: cały kraj w kadrze i lista miast w panelu
      cam.inset = innerWidth > 760 ? { x: 185, y: 0 } : { x: 0, y: innerHeight * 0.2 };
      const n = sim.map.n;
      cam.focus(px(n / 2, n / 2), py(n / 2, n / 2), innerWidth < 760 ? 0.045 : 0.075);
    }
    hud.refresh(true);
    if (!hud.speed) hud.setSpeed(1);
    save();
  };
  const save = () => {
    if (founding) return;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(slim(sim.state, sim.map)));
    } catch {
      // przeglądarka bez pamięci lokalnej: gra działa, tylko się nie zapisuje
    }
  };

  function select(s: Selection): void {
    hud.selection = s;
    hud.mall.select(s?.kind === 'site' && sim.place(s.id).host ? s.id : null);
    hud.refresh(true);
    // panel zasłania część mapy, więc środek widoku przesuwamy na resztę ekranu
    const wide = innerWidth > 760;
    cam.inset = s ? (wide ? { x: 185, y: 0 } : { x: 0, y: innerHeight * 0.25 }) : { x: 0, y: 0 };
    scene.glow = s?.kind === 'site' || s?.kind === 'ad' ? s.id : null;
    rebuild();
    if (s?.kind === 'site') {
      const p = sim.place(s.id);
      cam.focus(px(p.x + p.w / 2, p.y + p.d / 2), py(p.x + p.w / 2, p.y + p.d / 2) - 60, Math.max(0.5, cam.zoom));
    } else if (s?.kind === 'ad') {
      const q = sim.spot(s.id);
      if (q.kind !== 'bus' && q.kind !== 'tram') cam.focus(px(q.x + 0.5, q.y + 0.5), py(q.x + 0.5, q.y + 0.5) - 30, Math.max(0.8, cam.zoom));
    } else if (s?.kind === 'city') {
      const c = sim.map.cities[s.id]!;
      cam.focus(px(c.x, c.y), py(c.x, c.y), Math.max(0.3, cam.zoom));
    } else if (s?.kind === 'vehicle') cam.step(Math.max(1, 0.6 / cam.zoom));
  }

  const saved = loadSave();
  try {
    if (saved) open(saved.world, saved);
    else found();
  } catch (e) {
    if (!saved) throw e;
    found(); // zapis z innej wersji generatora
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
    } else if (s?.kind === 'ad') {
      const q = sim.spot(s.id);
      if (isBoard(q.kind)) line([[q.x, q.y + 1], [q.x + 1, q.y + 1], [q.x + 1, q.y]], '#ffffff', 2.5);
      else if (q.kind === 'tram') line(sim.map.cities[q.city]!.tram.map(([x, y]) => [x + 0.5, y + 0.5]), adColor(q.id) ?? '#8b9298', 3);
    } else if (s?.kind === 'vehicle') {
      const v = sim.state.vehicles.find((o) => o.id === s.id);
      if (v) line(sim.path(v).pts.map(([x, y, z = 0]) => [x / TILE - (z * HEIGHT) / HW, y / TILE - (z * HEIGHT) / HW]), PRODUCTS[v.product].color, 3.5);
    }
  };

  const working = (id: string) => (sim.site(id).owner >= 0 ? sim.site(id).running : 0);
  let last = performance.now();
  let uiClock = 0;
  let saveClock = 0;
  let time = 0;
  const tick = (now: number) => {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    time += dt;
    const speed = founding || !sim.me.hq || sim.me.bankrupt ? 0 : hud.speed;
    sim.step(dt * speed);
    if (hud.selection?.kind === 'vehicle') {
      const { id } = hud.selection;
      const v = sim.state.vehicles.find((o) => o.id === id);
      if (v) {
        const p = freight.pose(v) ?? sim.pose(v);
        cam.focus(px(p.x / TILE, p.y / TILE), py(p.x / TILE, p.y / TILE) - (p.z ?? 0) * HEIGHT);
      }
    }
    if (hud.inside.id || hud.mall.id) {
      // w środku budynku mapa stoi za ekranem, więc jej nie rysujemy
      const pace = dt * (speed ? 1 + (speed - 1) * 0.35 : 0);
      if (hud.inside.id) hud.inside.draw(pace);
      else hud.mall.draw(pace, dt);
      if ((uiClock += dt) > 0.2) {
        uiClock = 0;
        hud.refresh();
      }
      if ((saveClock += dt) > 8) {
        saveClock = 0;
        save();
      }
      return;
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
    moving.n = scene.under.n = 0;
    const pace = 1 + Math.max(0, speed - 1) * 0.35;
    const anim = speed || founding || !sim.me.hq ? dt * pace : 0;
    freight.update(anim, speed / pace, sim, view);
    const steam = drawVehicles(sim, atlas, scene, moving, freight);
    const trucks = sim.state.vehicles.filter((v) => v.kind !== 'wagon' && v.moving && !freight.owns(v)).map((v) => ({ ...sim.pose(v), speed: (VEHICLES[v.kind].speed * speed) / pace }));
    ambient.update(anim, view, working, steam, trucks);
    motorway.update(anim, view, trucks, ambient.join);
    ambient.draw(moving, view, adColor);
    motorway.draw(moving);
    freight.draw(moving, sim, view);
    farms.draw(moving, view, sim.state.day, (id) => sim.def(id).recipes!.map((r, k) => ({ crop: r.out, sown: sim.site(id).sown[k]! })));
    const c = { x: cam.x, y: cam.y, zoom: cam.zoom * dpr };
    const out = scene.compose(moving, c, w, h, drawn);
    drawn = out.data;
    renderer.objects.set(out.data, out.count);
    scene.under.sort();
    renderer.under.set(scene.under.data, scene.under.n);
    renderer.render(c, time, scene.parts);
    drawOver(dpr);
    hud.placeMarks(cam);
    if ((uiClock += dt) > 0.2) {
      uiClock = 0;
      hud.refresh();
      const tile = (q: { x: number; y: number }) => ({ x: (q.x / HW + q.y / HH) / 2, y: (q.y / HH - q.x / HW) / 2 });
      minimap.draw(
        [tile(a), tile({ x: b.x, y: a.y }), tile(b), tile({ x: a.x, y: b.y })],
        [
          ...sim.map.places.filter((p) => sim.site(p.id).owner >= 0).map((p) => ({ x: (p.x + p.w / 2) * TILE, y: (p.y + p.d / 2) * TILE, r: sim.site(p.id).owner === ME ? 4.5 : 3, color: owner(p.id)! })),
          ...sim.state.vehicles.filter((v) => v.owner === ME).map((v) => ({ ...sim.pose(v), r: VEHICLES[v.kind].rail ? 3 : 2, color: '#20191a' })),
        ],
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
    requestAnimationFrame(loop); // najpierw, żeby błąd w jednej klatce nie zatrzymał gry na dobre
    tick(now);
  };
  if (location.hash !== '#test') requestAnimationFrame(loop);
  if (import.meta.env.DEV || location.hash === '#test') {
    Object.assign(window, { game: { get sim() { return sim; }, get scene() { return scene; }, get ambient() { return ambient; }, get freight() { return freight; }, hud, cam, select, tick, open, renderer, found, play } });
  }
}

start().catch((e: unknown) => {
  console.error(e);
  $('coverText').textContent = 'Nie udało się uruchomić mapy. Gra potrzebuje przeglądarki z WebGL 2.';
});
