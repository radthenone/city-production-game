// Scena Three.js: świat z Blendera, światło, kamera.
import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export const ASSETS = './assets/';

/** Blender (x wschód, y północ, z góra) -> Three.js (y góra). */
export const toScene = (x: number, y: number, z = 0) => new THREE.Vector3(x, z, -y);
/** Kierunek jazdy -> obrót modelu, którego przód patrzy w Blenderze na -Y. */
export const headingToRotation = (h: number) => h + Math.PI / 2;
/** Nazwa nadana w Blenderze (loader usuwa z `name` dwukropki). */
export const blenderName = (o: THREE.Object3D): string => (o.userData.name as string | undefined) ?? o.name;

export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(38, 1, 2, 1400);
  readonly renderer: THREE.WebGLRenderer;
  readonly controls: MapControls;
  private readonly sun = new THREE.DirectionalLight('#fff0d6', 3.1);
  private readonly keys = new Set<string>();
  private frame = 0;
  private slow = 0;
  private shadowEvery = 2;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.95;
    const sky = new THREE.Color('#b9d8ea');
    this.scene.background = sky;
    this.scene.fog = new THREE.Fog(sky, 420, 900);

    this.scene.add(new THREE.HemisphereLight('#d8ecff', '#6f7a4c', 1.35));
    this.sun.position.set(-150, 210, 130);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(4096, 4096);
    Object.assign(this.sun.shadow.camera, { left: -235, right: 235, top: 190, bottom: -190, near: 10, far: 620 });
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.35;
    this.scene.add(this.sun);

    this.camera.position.set(-20, 175, 235);
    this.controls = new MapControls(this.camera, canvas);
    this.controls.target.set(-22, 0, 14);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.minDistance = 22;
    this.controls.maxDistance = 430;
    this.controls.maxPolarAngle = 1.36;
    this.controls.zoomToCursor = true;

    addEventListener('resize', () => this.resize());
    addEventListener('keydown', (e) => {
      if (!(e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement)) this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    this.resize();
  }

  resize(): void {
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = innerWidth / innerHeight;
    // w pionie pokazujemy szerszy kąt, żeby mapa mieściła się na telefonie
    this.camera.fov = this.camera.aspect < 0.8 ? 56 : 38;
    this.camera.updateProjectionMatrix();
  }

  async load(name: string, progress: (bytes: number) => void): Promise<THREE.Group> {
    // wersja do udostępniania linkiem trzyma modele jako tekst, bo tamten serwer nie podaje plików .glb
    const asText = import.meta.env.MODE === 'link';
    const res = await fetch(`${ASSETS}${name}.glb${asText ? '.json' : ''}`);
    if (!res.ok || !res.body) throw new Error(`Nie wczytano ${name}.glb (${res.status})`);
    const chunks: Uint8Array[] = [];
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      progress(value.length);
    }
    const blob = new Blob(chunks as BlobPart[]);
    const data = asText ? Uint8Array.from(atob(JSON.parse(await blob.text()) as string), (c) => c.charCodeAt(0)).buffer : await blob.arrayBuffer();
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(data, '');
    gltf.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.castShadow = o.receiveShadow = true;
      if (o instanceof THREE.InstancedMesh) o.frustumCulled = false;
    });
    return gltf.scene;
  }

  /** Płynny dojazd kamery do punktu. */
  private fly: { target: THREE.Vector3; dist: number; t: number } | null = null;
  focus(p: THREE.Vector3, dist = 95): void {
    this.fly = { target: p.clone(), dist, t: 0 };
  }

  follow(p: THREE.Vector3): void {
    const d = p.clone().sub(this.controls.target).multiplyScalar(0.12);
    this.controls.target.add(d);
    this.camera.position.add(d);
  }

  private moveByKeys(dt: number): void {
    const k = (a: string, b: string) => (this.keys.has(a) || this.keys.has(b) ? 1 : 0);
    const fwd = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown');
    const side = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft');
    const turn = k('KeyQ', 'KeyQ') - k('KeyE', 'KeyE');
    if (!fwd && !side && !turn) return;
    this.fly = null;
    const view = this.controls.target.clone().sub(this.camera.position).setY(0);
    const speed = (0.55 * this.camera.position.distanceTo(this.controls.target) + 12) * dt;
    view.normalize();
    const move = view.clone().multiplyScalar(fwd * speed).add(new THREE.Vector3(-view.z, 0, view.x).multiplyScalar(side * speed));
    this.controls.target.add(move);
    this.camera.position.add(move);
    if (turn) this.camera.position.sub(this.controls.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn * dt * 1.4).add(this.controls.target);
  }

  update(dt: number): void {
    this.moveByKeys(dt);
    if (this.fly) {
      this.fly.t += dt;
      const k = Math.min(1, dt * 5);
      const off = this.camera.position.clone().sub(this.controls.target);
      off.setLength(off.length() + (this.fly.dist - off.length()) * k);
      // dolot zawsze kończy się widokiem z góry, żeby domy nie zasłaniały celu
      const polar = Math.acos(off.y / off.length());
      if (polar > 0.9) {
        const flat = new THREE.Vector3(off.x, 0, off.z).normalize();
        const p = polar + (0.9 - polar) * k;
        off.copy(flat.multiplyScalar(Math.sin(p) * off.length()).setY(Math.cos(p) * off.length()));
      }
      this.controls.target.lerp(this.fly.target, k);
      this.camera.position.copy(this.controls.target).add(off);
      if (this.fly.t > 1.4) this.fly = null;
    }
    const t = this.controls.target;
    const before = t.clone();
    t.set(THREE.MathUtils.clamp(t.x, -165, 140), 0, THREE.MathUtils.clamp(t.z, -115, 115));
    this.camera.position.add(t.clone().sub(before));
    this.controls.update();

    // na słabszej karcie najpierw rzadsze cienie, potem niższa rozdzielczość
    this.slow = dt > 1 / 28 ? this.slow + 1 : Math.max(0, this.slow - 1);
    if (this.slow > 60) {
      this.slow = 0;
      if (this.shadowEvery < 8) this.shadowEvery = 8;
      else if (this.renderer.getPixelRatio() > 0.8) this.renderer.setPixelRatio(this.renderer.getPixelRatio() * 0.8);
    }
    if (this.frame++ % this.shadowEvery === 0) this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
  }
}
