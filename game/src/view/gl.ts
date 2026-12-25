// Cienka warstwa WebGL 2: teren w shaderze, obrazki jako instancje, cienie w osobnym buforze.
import type { MapData } from '../world/gen';
import type { Atlas, Images } from './assets';
import { VERTEX, type Chunk, type Deck } from './deck';
import type { Part } from './scene';
import { sandy } from './shore';

/** Rozmiar pola na ekranie przy skali 1. */
export const HW = 96;
export const HH = 48;
export const HEIGHT = 9.798; // pikseli na metr w górę
/**
 * Liczb na jeden obrazek: x, y, szer., wys., u, v, szer. i wys. w atlasie, warstwa, krycie, jasność, kolor firmy (r, g, b) i tryb.
 * Tryb 0: zwykły obrazek, 1: elementy firmowe przemalowane na kolor firmy, od 1.1 do 1.5: do tego cały obrazek nim zabarwiony, 2: obrys w tym kolorze
 * (dla obrysu zamiast krycia i jasności: przesunięcie paska w obrazku i pełna szerokość obrazka).
 */
export const STRIDE = 15;

const COMMON = `#version 300 es
precision highp float;
precision highp sampler2DArray;
uniform vec2 uView;   // rozmiar płótna w pikselach
uniform vec3 uCam;    // środek świata (x, y) i skala
`;
const QUAD_VS = `${COMMON}
layout(location=0) in vec2 aPos;
layout(location=1) in vec4 aDst;
layout(location=2) in vec4 aSrc;
layout(location=3) in vec3 aMisc;
layout(location=4) in vec4 aTint;
uniform float uSize;
uniform float uLine;  // grubość obrysu w pikselach świata
out vec3 vUv;
out vec2 vMisc;
flat out vec4 vTint;
flat out vec4 vBox;
void main() {
  vec2 q = aPos * aDst.zw;
  vec2 t = aPos * aSrc.zw;
  if (aTint.a > 1.5) {
    // obrys wystaje poza obrazek, ale nie na styku dwóch pasków tego samego budynku
    vec2 grow = (aPos * 2.0 - 1.0) * uLine;
    if (aPos.x < 0.5 ? aMisc.y > 0.5 : aMisc.y + aSrc.z < aMisc.z - 0.5) grow.x = 0.0;
    q += grow;
    t += grow;
    vBox = vec4(aSrc.x - aMisc.y, aSrc.y, aSrc.x - aMisc.y + aMisc.z, aSrc.y + aSrc.w);
  } else vBox = vec4(0.0);
  vec2 p = (aDst.xy + q - uCam.xy) * uCam.z / uView * 2.0;
  vUv = vec3((aSrc.xy + t) / uSize, aMisc.x);
  vMisc = aMisc.yz;
  vTint = aTint;
  gl_Position = vec4(p.x, -p.y, 0.0, 1.0);
}`;
const SPRITE_FS = `${COMMON}
uniform sampler2DArray uTex;
uniform float uSize;
uniform float uLine;
uniform float uLod;
in vec3 vUv;
in vec2 vMisc;
flat in vec4 vTint;
flat in vec4 vBox;
out vec4 o;
float solid(vec2 at) {
  if (at.x < vBox.x || at.y < vBox.y || at.x > vBox.z || at.y > vBox.w) return 0.0;
  return textureLod(uTex, vec3(at / uSize, vUv.z), uLod).a;
}
void main() {
  if (vTint.a > 1.5) {
    vec2 at = vUv.xy * uSize;
    float a = 0.0;
    for (int i = 0; i < 12; i++) {
      float w = float(i) * 0.5236;
      a = max(a, solid(at + vec2(cos(w), sin(w)) * uLine * 0.92));
    }
    o = vec4(vTint.rgb, 1.0) * smoothstep(0.3, 0.7, a) * (1.0 - solid(at));
    return;
  }
  vec4 c = texture(uTex, vUv, -0.4);
  if (vTint.a > 0.5 && c.a > 0.01) {
    // purpura z Blendera oznacza kolor firmy; zostaje jej światło i cień
    vec3 p = c.rgb / c.a;
    float top = max(p.r, p.b);
    float key = clamp((min(p.r, p.b) - p.g) / max(top, 0.01) / 0.476, 0.0, 1.0);
    c.rgb = clamp(p + key * top * (vTint.rgb * 1.15 - vec3(0.95, 0.476, 1.0)), 0.0, 1.0) * c.a;
  }
  if (vTint.a > 1.1) {
    // punkt, do którego można stąd wozić: cały w kolorze firmy, ale ze swoim światłem i cieniem
    float lum = dot(c.rgb, vec3(0.3, 0.59, 0.11));
    c.rgb = mix(c.rgb, clamp(vTint.rgb * (0.35 * c.a + 1.15 * lum), 0.0, 1.0) * c.a, (vTint.a - 1.0) * 2.0);
  }
  o = vec4(c.rgb * vMisc.y, c.a) * vMisc.x;
}`;
const SHADOW_FS = `${COMMON}
uniform sampler2DArray uTex;
in vec3 vUv;
in vec2 vMisc;
out vec4 o;
void main() { o = vec4(texture(uTex, vUv).r); }`;
const FULL_VS = `${COMMON}
layout(location=0) in vec2 aPos;
out vec2 vScreen;
out vec2 vTile;
void main() {
  vScreen = aPos;
  vec2 w = uCam.xy + (aPos - 0.5) * uView / uCam.z;
  vTile = vec2(w.x / ${HW}.0 + w.y / ${HH}.0, w.y / ${HH}.0 - w.x / ${HW}.0) * 0.5;
  gl_Position = vec4(aPos.x * 2.0 - 1.0, 1.0 - aPos.y * 2.0, 0.0, 1.0);
}`;
const GROUND_FS = `${COMMON}
uniform sampler2DArray uGround;
uniform sampler2D uMap;
uniform float uN;
uniform float uTime;
in vec2 vScreen;
in vec2 vTile;
out vec4 o;
vec3 g(float layer, vec2 uv) { return texture(uGround, vec3(uv, layer)).rgb; }
void main() {
  vec2 t = vTile;
  vec4 m = texture(uMap, t / uN);
  float rough = g(3.0, t * 0.23).b - 0.5;
  float land = m.r * 12.0 - 6.0 + rough * 0.45;
  float macro = g(3.0, t * 0.021).b;
  vec3 grass = mix(g(0.0, t / 4.5), g(0.0, t.yx / 7.3 + 0.37), 0.4);
  grass *= mix(vec3(0.86, 0.92, 0.84), vec3(1.16, 1.08, 0.98), smoothstep(0.25, 0.75, macro));
  vec3 col = mix(grass, g(1.0, t / 3.7), smoothstep(0.25, 0.8, m.g + rough * 0.4) * 0.9);
  float beach = max(1.0 - smoothstep(0.12, 0.42, land), smoothstep(0.32, 0.62, m.b + rough * 0.35));
  vec3 wet = g(2.0, t / 3.0) * mix(0.62, 1.0, smoothstep(-0.05, 0.16, land));
  col = mix(col, wet, beach);
  if (land < 0.06) {
    float depth = clamp(-land / 3.2, 0.0, 1.0);
    vec2 n = g(3.0, t * 0.31 + uTime * vec2(0.010, 0.006)).rg + g(3.0, t.yx * 0.47 - uTime * vec2(0.007, 0.011)).rg - 1.0;
    vec3 sea = mix(vec3(0.33, 0.52, 0.50), vec3(0.085, 0.235, 0.32), pow(depth, 0.55));
    sea += n.x * 0.16 + vec3(0.20, 0.23, 0.23) * smoothstep(0.26, 0.7, n.x + n.y * 0.6);
    float wave = smoothstep(0.10, 0.0, abs(land + 0.10 + 0.05 * sin(uTime * 0.9 + rough * 18.0)));
    sea = mix(sea, vec3(0.86, 0.90, 0.89), wave * 0.42);
    col = mix(col, sea, smoothstep(0.05, -0.12, land));
  }
  // poza mapą teren znika w mgle
  vec2 e = max(-t, t - uN);
  col = mix(col, vec3(0.70, 0.78, 0.80), smoothstep(0.0, 9.0, max(e.x, e.y)));
  o = vec4(col, 1.0);
}`;
const SHADE_FS = `${COMMON}
uniform sampler2D uShadow;
in vec2 vScreen;
in vec2 vTile;
out vec4 o;
void main() {
  float s = texture(uShadow, vec2(vScreen.x, 1.0 - vScreen.y)).r;
  o = vec4(mix(vec3(1.0), vec3(0.40, 0.45, 0.55), s), 1.0);
}`;
const CLOUD_FS = `${COMMON}
uniform sampler2DArray uGround;
uniform float uTime;
in vec2 vScreen;
in vec2 vTile;
out vec4 o;
void main() {
  vec2 t = vTile * 0.0085 + uTime * vec2(0.0011, -0.0007);
  float c = textureLod(uGround, vec3(t, 3.0), 4.5).b * 0.65 + textureLod(uGround, vec3(t * 2.7 + 0.3, 3.0), 4.0).b * 0.35;
  o = vec4(vec3(1.0 - 0.17 * smoothstep(0.55, 0.78, c)), 1.0);
}`;

// autostrady: siatka w metrach, głębokość liczona wzdłuż spojrzenia kamery
const DECK_VS = `${COMMON}
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aData;
out vec3 vData;
out vec2 vTile;
flat out int vKind;
flat out float vLight;
out float vFlag;
void main() {
  vec2 t = aPos.xy / 12.0;
  vec2 w = vec2((t.x - t.y) * ${HW}.0, (t.x + t.y) * ${HH}.0 - aPos.z * ${HEIGHT});
  vec2 p = (w - uCam.xy) * uCam.z / uView * 2.0;
  vTile = t;
  vKind = int(aData.x + 0.5);
  vData = vec3(aData.yz, aPos.z);
  vFlag = aData.w;
  vLight = aData.w;
  float near = (t.x + t.y - uCam.y / ${HH}.0) * 7.35 + aPos.z * 0.5;
  gl_Position = vec4(p.x, -p.y, -near / 12000.0, 1.0);
}`;
const DECK_FS = `${COMMON}
uniform sampler2DArray uGround;
in vec3 vData;
in vec2 vTile;
flat in int vKind;
flat in float vLight;
in float vFlag;
out vec4 o;
vec3 g(float layer, vec2 uv) { return texture(uGround, vec3(uv, layer)).rgb; }
/** Pas farby o szerokości w wokół miejsca at; z daleka blednie, zamiast migotać. */
float paint(float x, float at, float w) {
  float f = max(fwidth(x), 0.0001);
  float d = max(w, f);
  return (1.0 - smoothstep(d * 0.5 - f * 0.5, d * 0.5 + f * 0.5, abs(x - at))) * min(1.0, w / f);
}
float dash(float v, float on, float period) {
  float f = max(fwidth(v), 0.0001);
  float q = mod(v, period);
  float a = smoothstep(0.0, f, q) * (1.0 - smoothstep(on, on + f, q));
  return mix(a, on / period, smoothstep(period * 0.3, period, f));
}
void main() {
  float u = vData.x;
  float v = vData.y;
  float grain = g(3.0, vTile * 2.3).b - 0.5;
  float macro = g(3.0, vTile * 0.11).b - 0.5;
  vec3 asphalt = vec3(0.385, 0.405, 0.425) * (1.0 + grain * 0.16 + macro * 0.14);
  if (vKind == 0) {
    int flags = int(vLight + 0.5);
    float a = abs(u);
    // koleiny na pasach i jaśniejsze pobocze
    vec3 c = asphalt * (1.0 - 0.05 * cos((a - 4.9) * 3.6));
    c = mix(c, vec3(0.50, 0.505, 0.49) * (1.0 + grain * 0.2), smoothstep(8.4, 8.6, a) * 0.55);
    c = mix(c, vec3(0.62, 0.62, 0.60) * (1.0 + grain * 0.1), 1.0 - smoothstep(0.5, 0.7, a));
    float white = paint(a, 4.9, 0.24) * dash(v, 6.0, 12.0) + paint(a, 1.55, 0.24);
    bool merge = u > 0.0 ? (flags & 1) != 0 : (flags & 2) != 0;
    white += paint(a, 8.35, merge ? 0.4 : 0.28) * (merge ? dash(v, 2.2, 4.4) : 1.0);
    if ((flags & 4) != 0) white = paint(a, 9.4, 0.3) + paint(a, 0.3, 0.2) + paint(a, 4.9, 0.24) * dash(v, 6.0, 12.0);
    c = mix(c, vec3(0.93, 0.93, 0.90), clamp(white, 0.0, 1.0));
    o = vec4(c, 1.0);
  } else if (vKind == 1) {
    bool joined = vFlag > 50.0;
    float wide = vFlag - (joined ? 100.0 : 0.0);
    float white = paint(u, wide - 0.55, 0.26) + (joined ? 0.0 : paint(u, 0.55, 0.26));
    vec3 c = mix(asphalt, vec3(0.93, 0.93, 0.90), clamp(white, 0.0, 1.0));
    o = vec4(c, 1.0);
  } else if (vKind == 2) {
    o = vec4(vec3(0.80, 0.80, 0.77) * vLight * (1.0 + grain * 0.12) * (0.88 + 0.12 * u), 1.0);
  } else if (vKind == 3) {
    vec3 grass = mix(g(0.0, vTile / 4.5), g(0.0, vTile.yx / 7.3 + 0.37), 0.4);
    grass *= mix(vec3(0.86, 0.92, 0.84), vec3(1.16, 1.08, 0.98), smoothstep(0.25, 0.75, g(3.0, vTile * 0.021).b));
    // przy jezdni żwirowe pobocze, a skarpa jest jaśniejsza od strony słońca
    vec3 n = normalize(cross(dFdx(vec3(vTile * 12.0, vData.z)), dFdy(vec3(vTile * 12.0, vData.z))) + vec3(0.0, 0.0, 1e-6));
    if (n.z < 0.0) n = -n;
    float sun = clamp(dot(n, normalize(vec3(-0.62, 1.0, 1.7))) / 0.822, 0.55, 1.25);
    o = vec4(mix(vec3(0.60, 0.565, 0.46) * (1.0 + grain * 0.5), grass, smoothstep(0.05, 0.3, u + grain * 0.2)) * sun, 1.0);
  } else {
    float a = (1.0 - smoothstep(0.86, 1.0, abs(u))) * 0.42;
    o = vec4(vec3(0.05, 0.07, 0.12) * a, a);
  }
}`;

export interface Camera {
  x: number;
  y: number;
  zoom: number; // piksele płótna na piksel świata
}

/** Co widać na ekranie. */
export const viewOf = (cam: Camera, w: number, h: number): Box => ({ x0: cam.x - w / 2 / cam.zoom, x1: cam.x + w / 2 / cam.zoom, y0: cam.y - h / 2 / cam.zoom, y1: cam.y + h / 2 / cam.zoom });
/** Prostokąt w pikselach świata. */
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

class Batch {
  readonly vao: WebGLVertexArrayObject;
  private readonly buf: WebGLBuffer;
  count = 0;

  constructor(private readonly gl: WebGL2RenderingContext, quad: WebGLBuffer, private readonly usage: number) {
    this.vao = gl.createVertexArray()!;
    this.buf = gl.createBuffer()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    for (const loc of [1, 2, 3, 4]) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribDivisor(loc, 1);
    }
    this.point(0);
    gl.bindVertexArray(null);
  }

  /** Od którego obrazka zaczyna się rysowanie. */
  private point(first: number): void {
    const { gl } = this;
    for (const [loc, size, off] of [[1, 4, 0], [2, 4, 4], [3, 3, 8], [4, 4, 11]] as const) gl.vertexAttribPointer(loc, size, gl.FLOAT, false, STRIDE * 4, (first * STRIDE + off) * 4);
  }

  set(data: Float32Array, count: number): void {
    const { gl } = this;
    this.count = count;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, count * STRIDE), this.usage);
  }

  drop(): void {
    this.gl.deleteBuffer(this.buf);
    this.gl.deleteVertexArray(this.vao);
  }

  draw([from, to]: [number, number] = [0, this.count]): void {
    const { gl } = this;
    const many = Math.min(to, this.count) - from;
    if (many <= 0) return;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    this.point(from);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, many);
  }
}

export class Renderer {
  readonly gl: WebGL2RenderingContext;
  /** Osobny bufor na każdą część świata (patrz `Part` w scene.ts). */
  private parts: { ground: Batch; shadows: Batch }[] = [];
  private readonly quad: WebGLBuffer;
  readonly objects: Batch;
  /** Pojazdy pod mostami autostrad: rysują się przed mostami. */
  readonly under: Batch;
  private readonly mesh: { vao: WebGLVertexArrayObject; buf: WebGLBuffer };
  private deck: Deck | null = null;
  private readonly full: WebGLVertexArrayObject;
  private readonly programs: Record<'sprite' | 'shadow' | 'ground' | 'shade' | 'cloud' | 'deck', { p: WebGLProgram; u: (n: string) => WebGLUniformLocation | null }>;
  private readonly tex: { atlas: WebGLTexture; shadow: WebGLTexture; ground: WebGLTexture; map: WebGLTexture; mask: WebGLTexture };
  private readonly fbo: WebGLFramebuffer;
  private mask = [0, 0];
  private n = 1;
  /** Rozmiar atlasu na karcie względem oryginału: 1 albo 0,5 na telefonach. */
  private readonly detail: number;

  constructor(readonly canvas: HTMLCanvasElement, private readonly atlas: Atlas, images: Images) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('Brak WebGL 2');
    this.gl = gl;
    this.detail = images.atlas[0]!.width / atlas.size;
    const compile = (vs: string, fs: string) => {
      const p = gl.createProgram()!;
      for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'program');
      const cache = new Map<string, WebGLUniformLocation | null>();
      return { p, u: (n: string) => (cache.has(n) ? cache.get(n)! : (cache.set(n, gl.getUniformLocation(p, n)), cache.get(n)!)) };
    };
    this.programs = { sprite: compile(QUAD_VS, SPRITE_FS), shadow: compile(QUAD_VS, SHADOW_FS), ground: compile(FULL_VS, GROUND_FS), shade: compile(FULL_VS, SHADE_FS), cloud: compile(FULL_VS, CLOUD_FS), deck: compile(DECK_VS, DECK_FS) };
    const quad = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    this.quad = quad;
    this.objects = new Batch(gl, quad, gl.DYNAMIC_DRAW);
    this.under = new Batch(gl, quad, gl.DYNAMIC_DRAW);
    this.mesh = { vao: gl.createVertexArray()!, buf: gl.createBuffer()! };
    gl.bindVertexArray(this.mesh.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.mesh.buf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, VERTEX * 4, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, VERTEX * 4, 12);
    this.full = gl.createVertexArray()!;
    gl.bindVertexArray(this.full);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    this.tex = { atlas: this.array(images.atlas), shadow: this.array(images.shadow), ground: this.groundArray(images.ground), map: gl.createTexture()!, mask: gl.createTexture()! };
    this.fbo = gl.createFramebuffer()!;
  }

  private array(list: ImageBitmap[]): WebGLTexture {
    const { gl } = this;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
    const size = list[0]!.width; // na telefonach połowa rozmiaru; współrzędne i tak są względne
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 6, gl.RGBA8, size, size, list.length);
    list.forEach((b, i) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, b.width, b.height, 1, gl.RGBA, gl.UNSIGNED_BYTE, b));
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  /** Cztery kwadraty ułożone w pionie: trawa, ściółka, piasek, fale. */
  private groundArray(img: ImageBitmap): WebGLTexture {
    const { gl } = this;
    const n = img.width;
    const c = new OffscreenCanvas(n, n * 4);
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0);
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(n) + 1, gl.RGBA8, n, n, 4);
    for (let i = 0; i < 4; i++) gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, n, n, 1, gl.RGBA, gl.UNSIGNED_BYTE, ctx.getImageData(0, i * n, n, n).data);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return t;
  }

  /** Brzeg i las w małej teksturze; filtrowanie wygładza linię brzegu między polami. */
  setMap(map: MapData, deck: Deck | null): void {
    const { gl } = this;
    this.deck = deck;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.mesh.buf);
    gl.bufferData(gl.ARRAY_BUFFER, deck?.data ?? new Float32Array(0), gl.STATIC_DRAW);
    this.n = map.n;
    const px = new Uint8Array(map.n * map.n * 4);
    const sand = sandy(map);
    for (let i = 0; i < map.n * map.n; i++) {
      px[i * 4] = Math.round(((map.land[i]! + 6) / 12) * 255);
      px[i * 4 + 1] = Math.round(map.forest[i]! * 255);
      px[i * 4 + 2] = sand[i]!;
    }
    gl.bindTexture(gl.TEXTURE_2D, this.tex.map);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, map.n, map.n, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  private use(name: keyof Renderer['programs'], cam: Camera, w: number, h: number, scale = 1) {
    const { gl } = this;
    const pr = this.programs[name];
    gl.useProgram(pr.p);
    gl.uniform2f(pr.u('uView'), w, h);
    gl.uniform3f(pr.u('uCam'), cam.x, cam.y, cam.zoom * scale);
    return pr.u;
  }

  private bind(unit: number, target: number, t: WebGLTexture): void {
    this.gl.activeTexture(this.gl.TEXTURE0 + unit);
    this.gl.bindTexture(target, t);
  }

  /** Wysyła do karty graficznej tylko te listy, które się zmieniły. */
  load(parts: Part[]): void {
    const { gl } = this;
    while (this.parts.length > parts.length) {
      const old = this.parts.pop()!;
      old.ground.drop();
      old.shadows.drop();
    }
    while (this.parts.length < parts.length) this.parts.push({ ground: new Batch(gl, this.quad, gl.STATIC_DRAW), shadows: new Batch(gl, this.quad, gl.STATIC_DRAW) });
    parts.forEach(({ fresh, ground, shadows }, i) => {
      if (fresh.ground) this.parts[i]!.ground.set(ground.data, ground.n);
      if (fresh.objects) this.parts[i]!.shadows.set(shadows.data, shadows.n);
      fresh.ground = fresh.objects = false;
    });
  }

  private stretch(list: Chunk[], cam: Camera, view: Box, w: number, h: number): void {
    const { gl } = this;
    this.use('deck', cam, w, h);
    this.bind(0, gl.TEXTURE_2D_ARRAY, this.tex.ground);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.bindVertexArray(this.mesh.vao);
    for (const { from, count, box } of list) if (box.x1 > view.x0 && box.x0 < view.x1 && box.y1 > view.y0 && box.y0 < view.y1) gl.drawArrays(gl.TRIANGLES, from, count);
    gl.disable(gl.DEPTH_TEST);
  }

  /** Z każdej części rysuje się tylko pas, który może być na ekranie. */
  render(cam: Camera, time: number, parts: Part[]): void {
    const view = viewOf(cam, this.canvas.width, this.canvas.height);
    const strip = (what: 'ground' | 'shadows') => parts.forEach((p, i) => p[what].meets(view) && this.parts[i]![what].draw(p[what].band(view)));
    const { gl, canvas } = this;
    const w = canvas.width;
    const h = canvas.height;
    const mw = Math.ceil(w / 2);
    const mh = Math.ceil(h / 2);
    if (this.mask[0] !== mw || this.mask[1] !== mh) {
      this.mask = [mw, mh];
      gl.deleteTexture(this.tex.mask);
      this.tex.mask = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, this.tex.mask);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, mw, mh);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex.mask, 0);
    }
    const A = gl.TEXTURE_2D_ARRAY;
    // 1. cienie: najciemniejszy wygrywa, więc nakładanie nie robi czarnych plam
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, mw, mh);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.MAX);
    gl.blendFunc(gl.ONE, gl.ONE);
    let u = this.use('shadow', cam, mw, mh, mw / w);
    gl.uniform1f(u('uSize'), this.atlas.size);
    this.bind(0, A, this.tex.shadow);
    strip('shadows');
    gl.blendEquation(gl.FUNC_ADD);
    // 2. teren
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND);
    u = this.use('ground', cam, w, h);
    this.bind(0, A, this.tex.ground);
    this.bind(1, gl.TEXTURE_2D, this.tex.map);
    gl.uniform1i(u('uMap'), 1);
    gl.uniform1f(u('uN'), this.n);
    gl.uniform1f(u('uTime'), time);
    gl.bindVertexArray(this.full);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    // 3. pola, drogi, tory
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    u = this.use('sprite', cam, w, h);
    gl.uniform1f(u('uSize'), this.atlas.size);
    this.bind(0, A, this.tex.atlas);
    strip('ground');
    // 4. cień na ziemi
    gl.blendFunc(gl.DST_COLOR, gl.ZERO);
    this.use('shade', cam, w, h);
    this.bind(0, gl.TEXTURE_2D, this.tex.mask);
    gl.bindVertexArray(this.full);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    // 5. autostrady: nasypy i łącznice, pod mostami pojazdy, na końcu same mosty
    if (this.deck) {
      gl.clear(gl.DEPTH_BUFFER_BIT);
      this.stretch(this.deck.base, cam, view, w, h);
      if (this.under.count) {
        gl.uniform1f(this.use('sprite', cam, w, h)('uSize'), this.atlas.size);
        this.bind(0, A, this.tex.atlas);
        this.under.draw();
      }
      this.stretch(this.deck.top, cam, view, w, h);
    }
    // 6. budynki, drzewa, pojazdy, ludzie
    u = this.use('sprite', cam, w, h);
    gl.uniform1f(u('uSize'), this.atlas.size);
    const line = Math.min(16, Math.max(2.5, (3 * (globalThis.devicePixelRatio || 1)) / cam.zoom));
    gl.uniform1f(u('uLine'), line);
    gl.uniform1f(u('uLod'), Math.max(0, Math.log2((this.detail / cam.zoom))));
    this.bind(0, A, this.tex.atlas);
    this.objects.draw();
    // 7. cienie chmur
    gl.blendFunc(gl.DST_COLOR, gl.ZERO);
    u = this.use('cloud', cam, w, h);
    gl.uniform1f(u('uTime'), time);
    this.bind(0, A, this.tex.ground);
    gl.bindVertexArray(this.full);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
  }
}
