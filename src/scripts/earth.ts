// Земля на three.js под страницей. Камера, солнце и положение глобуса сняты покадрово
// с зацикленного клипа (PERIOD с на оборот) и запечены в треки. ?t=10 замораживает кадр.
import * as THREE from 'three';
import dayMap from '../assets/earth/earth_day.webp?url';
import nightMap from '../assets/earth/earth_night.webp?url';
import brcMap from '../assets/earth/earth_bump_roughness_clouds.webp?url';

const PERIOD = 20.933; // длина цикла, с
const FOV = 40; // вертикальный угол обзора, град
const AXIS_TILT = 22; // наклон оси планеты к камере, град
const SUN_ELEV = 15; // высота солнца над плоскостью взгляда, град
const MAX_PIXEL_RATIO = 1.5; // фону хватает: экономим GPU

// крутилки, доступны как window.__earth.look
const LOOK = {
  day: { value: 1.75 }, // яркость освещённой поверхности
  cloud: { value: 2.1 }, // яркость облаков
  lights: { value: 5.0 }, // яркость огней городов
  rim: { value: 0.9 }, // яркость атмосферы по краю
};

type Key = number[]; // [t, v1, v2, ...]

// Направление на солнце, град от оси взгляда вправо; подобрано по освещённой доле диска.
// prettier-ignore
const SUN_KEYS: Key[] = [
  [0, 100], [0.4, 90], [0.8, 84], [1.2, 84], [1.6, 88], [2, 90], [2.5, 90],
  [3, 94], [5, 104], [7, 112], [9, 114], [10.5, 112], [12, 106], [13.5, 108],
  [15, 106], [16.5, 117], [18, 122], [19, 121], [19.5, 114.9], [20, 108.7], [20.5, 105.7],
];

// Положение глобуса на экране: [t, cx (доля ширины), cy (доля высоты), r (доля высоты)].
// Первые шесть ключей — проход через стык цикла, остальное измерено по кромке атмосферы.
// prettier-ignore
const SCREEN_KEYS: Key[] = [
  [0.00, 0.416, 0.580, 1.02], [0.40, 0.540, 0.500, 1.05], [0.80, 0.640, 0.430, 1.04],
  [1.20, 0.665, 0.370, 1.00], [1.60, 0.680, 0.320, 0.96], [2.00, 0.690, 0.280, 0.92],
  [2.5, 0.703, 0.247, 0.894], [3.0, 0.716, 0.226, 0.877], [3.5, 0.725, 0.215, 0.868],
  [4.0, 0.706, 0.229, 0.821], [4.5, 0.690, 0.254, 0.782], [5.0, 0.667, 0.275, 0.743],
  [5.5, 0.647, 0.305, 0.711], [6.0, 0.624, 0.340, 0.675], [6.5, 0.605, 0.363, 0.648],
  [7.0, 0.584, 0.397, 0.617], [7.5, 0.565, 0.424, 0.593], [8.0, 0.548, 0.441, 0.570],
  [8.5, 0.537, 0.464, 0.553], [9.0, 0.527, 0.475, 0.539], [9.5, 0.521, 0.486, 0.528],
  [10.0, 0.518, 0.492, 0.522], [10.5, 0.515, 0.494, 0.524], [11.0, 0.507, 0.505, 0.533],
  [11.5, 0.496, 0.531, 0.544], [12.0, 0.486, 0.566, 0.549], [12.5, 0.472, 0.596, 0.563],
  [13.0, 0.443, 0.643, 0.589], [13.5, 0.416, 0.690, 0.617], [14.0, 0.385, 0.738, 0.640],
  [14.5, 0.360, 0.773, 0.660], [15.0, 0.329, 0.822, 0.692], [15.5, 0.306, 0.855, 0.714],
  [16.0, 0.290, 0.879, 0.737], [16.5, 0.283, 0.891, 0.758], [17.0, 0.289, 0.872, 0.775],
  [17.5, 0.311, 0.847, 0.787], [18.0, 0.331, 0.818, 0.825], [19.0, 0.342, 0.793, 0.859],
  [19.5, 0.310, 0.700, 0.920], [20.2, 0.380, 0.630, 0.980], [20.5, 0.400, 0.605, 1.000],
];

// Вращение в клипе не совсем равномерное: поправка долготы под камерой, град,
// снята по ориентирам (Красное море 6 с, Флорида 9.5 / 13 с, Аляска 16.5 с, Тайвань на стыке).
// prettier-ignore
const SPIN_KEYS: Key[] = [[0.4, 2], [3, -10], [6, -21], [9.5, -38], [13, -17], [16.5, -26], [19, 0], [20.5, 1]];
const SPIN_START = -3.764; // фаза, при которой Восточная Азия проходит кадр как в клипе
const OMEGA = (Math.PI * 2) / PERIOD; // один оборот за цикл, с запада на восток

// Около стыка цикла клип панорамирует, а не едет: центр, глубина и ширина перехода, с.
const SEAM = { center: 0.2, depth: 1.0, sigma: 2.7 };

// Частицы «ветра»: лучей, точек на луче, откуда и как далеко летят, оборотов за цикл.
const WIND = { rays: 1700, perRay: 4, from: 1.02, length: 3.0, laps: 3 };
const STAR_COUNT = 60000;
const BAKE_SAMPLES = 2048;
const SMOOTH_SIGMA = 0.6; // ширина размытия, с

const degToRad = THREE.MathUtils.degToRad;
const wrapTime = (t: number): number => ((t % PERIOD) + PERIOD) % PERIOD;

const VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv; varying vec3 vN; varying vec3 vP;
  void main() {
    vUv = uv;
    vN = normalize(mat3(modelMatrix) * normal);
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vP = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;

// Поверхность: приглушённая суша, глубокий океан, блик на воде, огни городов в темноте, атмосфера по краю.
const EARTH_FRAGMENT = /* glsl */ `
  uniform sampler2D dayMap, nightMap, brcMap; uniform vec3 sunDir;
  uniform float dayGain, lightsGain, rimGain;
  varying vec2 vUv; varying vec3 vN; varying vec3 vP;
  void main() {
    vec3 N = normalize(vN);
    vec3 V = normalize(cameraPosition - vP);
    float d = dot(N, sunDir);
    vec3 brc = texture2D(brcMap, vUv).rgb;            // R bump, G roughness, B clouds
    float water = 1.0 - smoothstep(0.35, 0.65, brc.g);
    float cloud = smoothstep(0.15, 1.0, brc.b);

    vec3 day = texture2D(dayMap, vUv).rgb;
    day = mix(vec3(dot(day, vec3(0.3, 0.59, 0.11))), day, 0.65) * vec3(0.92, 1.0, 1.08);
    day = mix(day, day * vec3(0.30, 0.62, 1.45) + vec3(0.0, 0.015, 0.07), water);
    float light = smoothstep(-0.03, 0.42, d);
    vec3 col = day * light * dayGain;

    vec3 H = normalize(sunDir + V);
    col += vec3(0.5, 0.7, 1.0) * pow(max(dot(N, H), 0.0), 160.0) * water * light * 0.12;

    float nightMask = 1.0 - smoothstep(-0.10, 0.04, d);
    vec3 nl = pow(max(texture2D(nightMap, vUv).rgb - 0.035, 0.0) / 0.965, vec3(1.1));
    vec3 lights = mix(vec3(dot(nl, vec3(0.4, 0.45, 0.15))), nl, 0.2) * vec3(0.95, 0.97, 1.0);
    col += lights * lightsGain * nightMask * (1.0 - cloud * 0.6);

    float nv = max(dot(N, V), 0.0);
    float lit = smoothstep(-0.25, 0.45, d);
    col = mix(col, vec3(0.20, 0.45, 1.0) * 0.55 * dayGain / 0.55, pow(1.0 - nv, 2.4) * lit * 0.45);
    col += vec3(0.10, 0.28, 1.0) * pow(1.0 - nv, 10.0) * (0.25 + 0.5 * lit) * rimGain;

    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;

const CLOUD_FRAGMENT = /* glsl */ `
  uniform sampler2D brcMap; uniform vec3 sunDir; uniform float cloudGain;
  varying vec2 vUv; varying vec3 vN; varying vec3 vP;
  void main() {
    float d = dot(normalize(vN), sunDir);
    float a = smoothstep(0.2, 1.0, texture2D(brcMap, vUv).b);
    float light = smoothstep(-0.03, 0.42, d);
    vec3 col = vec3(0.88, 0.94, 1.0) * light * cloudGain + vec3(0.10, 0.13, 0.20) * (1.0 - light);
    gl_FragColor = vec4(col, a * (0.35 + 0.6 * light));
    #include <colorspace_fragment>
  }`;

// Внешнее свечение: рисуется на обратной стороне чуть большей сферы.
const ATMOSPHERE_FRAGMENT = /* glsl */ `
  uniform vec3 sunDir; uniform float rimGain; varying vec3 vN; varying vec3 vP;
  void main() {
    vec3 N = normalize(vN);
    vec3 V = normalize(cameraPosition - vP);
    float r = -dot(V, N);                        // 0 на внешнем крае, ~0.3 у лимба
    float lit = smoothstep(-0.4, 0.4, dot(N, sunDir));
    float glow = pow(smoothstep(0.0, 0.3, r), mix(10.0, 3.0, lit));
    vec3 col = mix(vec3(0.10, 0.25, 1.0), vec3(0.35, 0.65, 1.0), lit);
    gl_FragColor = vec4(col * glow * (0.2 + 0.55 * lit) * rimGain, 1.0);
  }`;

const STARS_VERTEX = /* glsl */ `
  attribute float size; attribute float bright; attribute float seed;
  uniform float time, pr; varying float vB;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * pr;
    float tw = 0.82 + 0.18 * sin(time * (1.3 + 2.5 * seed) + seed * 80.0);   // мерцание
    vB = bright * tw;
    gl_Position = projectionMatrix * mv;
  }`;

// Частицы летят от поверхности наружу по своему лучу; u — доля пути, 0 у планеты, 1 вдали.
const DUST_VERTEX = /* glsl */ `
  attribute float phase, bright, seed; uniform float time, pr, from, len, rate; varying float vB;
  void main() {
    float u = fract(phase + time * rate);
    vec3 p = position * (from + len * u);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float dist = -mv.z;
    gl_PointSize = clamp((1.8 + 1.2 * seed) * 2.6 / dist, 1.4, 3.6) * pr;
    float fade = smoothstep(0.0, 0.06, u) * (1.0 - smoothstep(0.45, 1.0, u));
    vB = bright * fade * smoothstep(0.05, 0.3, dist);
    gl_Position = projectionMatrix * mv;
  }`;

const POINT_FRAGMENT = /* glsl */ `
  varying float vB;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    gl_FragColor = vec4(vec3(0.9, 0.94, 1.0) * vB * smoothstep(0.5, 0.1, d), 1.0);
  }`;

// Циклическая Catmull-Rom интерполяция по ключам [t, v1, v2, ...].
class KeyframeTrack {
  private readonly padded: Key[];
  private readonly dims: number;

  constructor(keys: Key[]) {
    const n = keys.length;
    const shift = (k: Key, dt: number): Key => [k[0] + dt, ...k.slice(1)];
    // ключи на концах переносятся на ±PERIOD, чтобы стык цикла был гладким
    this.padded = [
      shift(keys[n - 2], -PERIOD),
      shift(keys[n - 1], -PERIOD),
      ...keys,
      shift(keys[0], PERIOD),
      shift(keys[1], PERIOD),
    ];
    this.dims = keys[0].length - 1;
  }
  at(time: number): number[] {
    const t = wrapTime(time);
    const p = this.padded;
    let i = 1;
    while (t > p[i + 1][0]) i++;
    const [a, b, c, d] = [p[i - 1], p[i], p[i + 1], p[i + 2]];
    const u = (t - b[0]) / (c[0] - b[0]);
    const out: number[] = [];
    for (let j = 1; j <= this.dims; j++) out.push(KeyframeTrack.catmullRom(a[j], b[j], c[j], d[j], u));
    return out;
  }

  private static catmullRom(p0: number, p1: number, p2: number, p3: number, u: number): number {
    return (
      0.5 *
      (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u)
    );
  }
}

// Запечённый трек: функция цикла, засемплированная и размытая циркулярным гауссом.
class BakedTrack {
  private readonly samples: Float64Array;

  constructor(fn: (t: number) => number) {
    const raw = new Float64Array(BAKE_SAMPLES);
    for (let i = 0; i < BAKE_SAMPLES; i++) raw[i] = fn((i / BAKE_SAMPLES) * PERIOD);

    const sigma = (SMOOTH_SIGMA / PERIOD) * BAKE_SAMPLES;
    const radius = Math.ceil(sigma * 3);
    const weights: number[] = [];
    let total = 0;
    for (let k = -radius; k <= radius; k++) {
      const w = Math.exp(-(k * k) / (2 * sigma * sigma));
      weights.push(w);
      total += w;
    }

    this.samples = new Float64Array(BAKE_SAMPLES);
    for (let i = 0; i < BAKE_SAMPLES; i++) {
      let acc = 0;
      for (let k = -radius; k <= radius; k++) acc += raw[(i + k + BAKE_SAMPLES) % BAKE_SAMPLES] * weights[k + radius];
      this.samples[i] = acc / total;
    }
  }
  at(t: number): number {
    const x = (wrapTime(t) / PERIOD) * BAKE_SAMPLES;
    const i = Math.floor(x);
    const f = x - i;
    const s = this.samples;
    return s[i % BAKE_SAMPLES] * (1 - f) + s[(i + 1) % BAKE_SAMPLES] * f;
  }
}
class Tracks {
  readonly sx: BakedTrack;
  readonly sy: BakedTrack;
  readonly sr: BakedTrack;
  readonly slide: BakedTrack;
  readonly sunDeg: BakedTrack;
  readonly spinFixDeg: BakedTrack;

  constructor() {
    const screen = new KeyframeTrack(SCREEN_KEYS);
    const sun = new KeyframeTrack(SUN_KEYS);
    const spin = new KeyframeTrack(SPIN_KEYS);
    this.sx = new BakedTrack((t) => screen.at(t)[0]);
    this.sy = new BakedTrack((t) => screen.at(t)[1]);
    this.sr = new BakedTrack((t) => screen.at(t)[2]);
    this.slide = new BakedTrack(Tracks.slideAmount);
    this.sunDeg = new BakedTrack((t) => sun.at(t)[0]);
    this.spinFixDeg = new BakedTrack((t) => spin.at(t)[0]);
  }

  // Доля панорамирования (vs проезда) около стыка цикла: колокол вокруг SEAM.center.
  private static slideAmount(t: number): number {
    const u = ((((t - SEAM.center + PERIOD / 2) % PERIOD) + PERIOD) % PERIOD) - PERIOD / 2;
    return 1 - SEAM.depth * Math.exp(-(u * u) / (2 * SEAM.sigma * SEAM.sigma));
  }
}

interface Textures {
  day: THREE.Texture;
  night: THREE.Texture;
  brc: THREE.Texture;
}

// Три карты с CDN three.js: день, ночные огни, bump/roughness/clouds в каналах RGB.
class TextureSet {
  static async load(renderer: THREE.WebGLRenderer): Promise<Textures> {
    const loader = new THREE.TextureLoader();
    const load = (url: string, srgb: boolean) =>
      new Promise<THREE.Texture>((resolve, reject) =>
        loader.load(
          url,
          (tex) => {
            if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
            resolve(tex);
          },
          undefined,
          reject
        )
      );
    const [day, night, brc] = await Promise.all([load(dayMap, true), load(nightMap, true), load(brcMap, false)]);
    return { day, night, brc };
  }
}
class EarthModel {
  readonly spin = new THREE.Group();
  readonly clouds: THREE.Mesh;

  constructor(scene: THREE.Scene, textures: Textures, sunDir: THREE.Vector3) {
    const tilt = new THREE.Group();
    tilt.rotation.x = degToRad(AXIS_TILT);
    tilt.add(this.spin);
    scene.add(tilt);

    const surface = new THREE.ShaderMaterial({
      uniforms: {
        dayMap: { value: textures.day },
        nightMap: { value: textures.night },
        brcMap: { value: textures.brc },
        sunDir: { value: sunDir },
        dayGain: LOOK.day,
        lightsGain: LOOK.lights,
        rimGain: LOOK.rim,
      },
      vertexShader: VERTEX_SHADER,
      fragmentShader: EARTH_FRAGMENT,
    });
    this.spin.add(new THREE.Mesh(new THREE.SphereGeometry(1, 200, 100), surface));

    const cloudMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { brcMap: { value: textures.brc }, sunDir: { value: sunDir }, cloudGain: LOOK.cloud },
      vertexShader: VERTEX_SHADER,
      fragmentShader: CLOUD_FRAGMENT,
    });
    this.clouds = new THREE.Mesh(new THREE.SphereGeometry(1.005, 200, 100), cloudMaterial);
    this.spin.add(this.clouds);

    const atmosphere = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending,
      uniforms: { sunDir: { value: sunDir }, rimGain: LOOK.rim },
      vertexShader: VERTEX_SHADER,
      fragmentShader: ATMOSPHERE_FRAGMENT,
    });
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(1.035, 128, 64), atmosphere));
  }
  update(t: number, spinFixDeg: number): void {
    this.spin.rotation.y = SPIN_START + OMEGA * t - degToRad(spinFixDeg);
    this.clouds.rotation.y = 0.004 * Math.sin(OMEGA * t);
  }
}
abstract class PointCloud {
  readonly points: THREE.Points;
  protected readonly material: THREE.ShaderMaterial;

  protected constructor(
    attributes: Record<string, { array: Float32Array; size: number }>,
    material: THREE.ShaderMaterial
  ) {
    const geometry = new THREE.BufferGeometry();
    for (const [name, { array, size }] of Object.entries(attributes)) {
      geometry.setAttribute(name, new THREE.BufferAttribute(array, size));
    }
    this.material = material;
    this.points = new THREE.Points(geometry, material);
    this.points.frustumCulled = false;
  }

  update(t: number): void {
    this.material.uniforms.time.value = t;
  }
}

// Звёзды — дочерний узел камеры, поэтому прибиты к экрану, как в клипе.
class StarField extends PointCloud {
  constructor(camera: THREE.Camera, renderer: THREE.WebGLRenderer) {
    const n = STAR_COUNT;
    const position = new Float32Array(n * 3);
    const size = new Float32Array(n);
    const bright = new Float32Array(n);
    const seed = new Float32Array(n);
    const v = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      v.randomDirection().multiplyScalar(1500);
      position.set([v.x, v.y, v.z], i * 3);
      const big = Math.random() >= 0.93;
      size[i] = big ? 2.2 + Math.random() * 1.4 : 1.3 + Math.random() * 0.9;
      bright[i] = 0.25 + Math.pow(Math.random(), 3.0) * 1.1;
      seed[i] = Math.random();
    }
    super(
      {
        position: { array: position, size: 3 },
        size: { array: size, size: 1 },
        bright: { array: bright, size: 1 },
        seed: { array: seed, size: 1 },
      },
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { time: { value: 0 }, pr: { value: renderer.getPixelRatio() } },
        vertexShader: STARS_VERTEX,
        fragmentShader: POINT_FRAGMENT,
      })
    );
    camera.add(this.points);
  }
}

// «Ветер»: несколько точек на каждом луче с разной фазой, чтобы лучи выглядели пунктирными.
class WindDust extends PointCloud {
  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
    const n = WIND.rays * WIND.perRay;
    const direction = new Float32Array(n * 3);
    const phase = new Float32Array(n);
    const bright = new Float32Array(n);
    const seed = new Float32Array(n);
    const v = new THREE.Vector3();
    for (let r = 0; r < WIND.rays; r++) {
      v.randomDirection();
      const rayBright = 0.6 + Math.pow(Math.random(), 2.0) * 1.0;
      const rayPhase = Math.random();
      for (let k = 0; k < WIND.perRay; k++) {
        const i = r * WIND.perRay + k;
        direction.set([v.x, v.y, v.z], i * 3);
        phase[i] = (rayPhase + k / WIND.perRay + (Math.random() - 0.5) * 0.08 + 1) % 1;
        bright[i] = rayBright * (0.8 + Math.random() * 0.4);
        seed[i] = Math.random();
      }
    }
    super(
      {
        position: { array: direction, size: 3 },
        phase: { array: phase, size: 1 },
        bright: { array: bright, size: 1 },
        seed: { array: seed, size: 1 },
      },
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          time: { value: 0 },
          pr: { value: renderer.getPixelRatio() },
          from: { value: WIND.from },
          len: { value: WIND.length },
          rate: { value: WIND.laps / PERIOD },
        },
        vertexShader: DUST_VERTEX,
        fragmentShader: POINT_FRAGMENT,
      })
    );
    scene.add(this.points);
  }
}

class CameraRig {
  private readonly focal = 0.5 / Math.tan(degToRad(FOV / 2)); // фокусное расстояние в высотах кадра
  private readonly ray = new THREE.Vector3();
  private readonly travel = new THREE.Vector3();
  private readonly dolly = new THREE.Vector3();
  private readonly lookMatrix = new THREE.Matrix4();
  private readonly offset = new THREE.Quaternion();
  private readonly forward = new THREE.Vector3(0, 0, -1);
  private readonly origin = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor(
    readonly camera: THREE.PerspectiveCamera,
    private readonly tracks: Tracks
  ) {}

  place(t: number): void {
    const { camera, tracks, focal } = this;
    const sx = tracks.sx.at(t);
    const sy = tracks.sy.at(t);
    // радиус задан в долях высоты кадра (клип 16:9); на портретных экранах считаем его от ширины,
    // иначе планета шире окна
    const sr = tracks.sr.at(t) * Math.min(1, camera.aspect);
    const distance = Math.sqrt(1 + (focal / sr) ** 2);

    // ключи измерены на 16:9; живое соотношение сторон держит глобус в кадре на узких экранах
    this.ray.set((sx - 0.5) * camera.aspect, -(sy - 0.5), -focal).normalize();
    this.travel.copy(this.ray).multiplyScalar(-distance);
    this.dolly.set(0, 0, distance);
    camera.position.copy(this.dolly).lerp(this.travel, tracks.slide.at(t)).setLength(distance);

    this.lookMatrix.lookAt(camera.position, this.origin, this.up);
    camera.quaternion.setFromRotationMatrix(this.lookMatrix);
    this.offset.setFromUnitVectors(this.forward, this.ray);
    camera.quaternion.multiply(this.offset.invert());
    camera.updateMatrixWorld();
  }

  resize(): void {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
  }
}

// Солнце задано относительно взгляда камеры, в мир переводится через её поворот.
class SunTracker {
  readonly direction = new THREE.Vector3();
  private readonly local = new THREE.Vector3();
  private readonly elevation = degToRad(SUN_ELEV);

  constructor(
    private readonly camera: THREE.Camera,
    private readonly tracks: Tracks
  ) {}

  update(t: number): void {
    const azimuth = degToRad(this.tracks.sunDeg.at(t));
    const e = this.elevation;
    this.local.set(Math.sin(azimuth) * Math.cos(e), Math.sin(e), Math.cos(azimuth) * Math.cos(e));
    this.direction.copy(this.local).applyQuaternion(this.camera.quaternion);
  }
}
// Всё тяжёлое (контекст WebGL, текстуры, геометрия) живёт в Built и существует только на тёмной теме.
// На светлой сцена уничтожается целиком, при возврате собирается заново.
interface Built {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  textures: Textures;
  earth: EarthModel;
  stars: StarField;
  dust: WindDust;
}

class EarthBackground {
  private readonly root = document.documentElement;
  private readonly camera = new THREE.PerspectiveCamera(FOV, innerWidth / innerHeight, 0.005, 3000);
  private readonly tracks = new Tracks();
  private readonly rig = new CameraRig(this.camera, this.tracks);
  private readonly sun = new SunTracker(this.camera, this.tracks);
  private readonly frozenAt: number | null;
  private readonly startedAt = performance.now();
  private built: Built | null = null;
  private building = false;

  constructor(private readonly mount: HTMLElement) {
    // reduced-motion или ?t=N — один застывший кадр вместо анимации
    const params = new URLSearchParams(location.search);
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.frozenAt = params.has('t') ? parseFloat(params.get('t')!) : reduceMotion ? 10 : null;
  }

  start(): void {
    addEventListener('resize', this.resize);
    new MutationObserver(() => this.syncTheme()).observe(this.root, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    this.syncTheme();
  }

  private get light(): boolean {
    return this.root.dataset.theme === 'light';
  }

  private syncTheme(): void {
    if (this.light) this.teardown();
    else this.build();
  }

  private async build(): Promise<void> {
    if (this.built || this.building || this.root.classList.contains('no-earth')) return;
    this.building = true;
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    try {
      renderer.setPixelRatio(Math.min(devicePixelRatio, MAX_PIXEL_RATIO));
      renderer.setSize(innerWidth, innerHeight);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      const textures = await TextureSet.load(renderer);

      // пока грузились текстуры, тему могли переключить обратно
      if (this.light) {
        for (const tex of Object.values(textures)) tex.dispose();
        EarthBackground.dropRenderer(renderer);
        return;
      }

      const scene = new THREE.Scene();
      scene.add(this.camera);
      const earth = new EarthModel(scene, textures, this.sun.direction);
      const stars = new StarField(this.camera, renderer);
      const dust = new WindDust(scene, renderer);
      this.mount.appendChild(renderer.domElement);
      this.built = { renderer, scene, textures, earth, stars, dust };

      if (this.frozenAt != null) this.render();
      else renderer.setAnimationLoop(this.render);

      (window as unknown as { __earth: unknown }).__earth = {
        look: LOOK,
        applyFrame: this.applyFrame,
        renderer,
        scene,
        camera: this.camera,
        PERIOD,
      };
      this.root.classList.add('earth-ready');
    } catch (err) {
      console.warn('earth background disabled:', err);
      EarthBackground.dropRenderer(renderer);
      this.root.classList.add('no-earth');
    } finally {
      this.building = false;
    }
  }

  private teardown(): void {
    const b = this.built;
    if (!b) return;
    this.built = null;
    b.renderer.setAnimationLoop(null);
    b.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
        obj.geometry.dispose();
        (obj.material as THREE.Material).dispose();
      }
    });
    this.camera.clear();
    b.scene.clear();
    for (const tex of Object.values(b.textures)) tex.dispose();
    EarthBackground.dropRenderer(b.renderer);
    this.root.classList.remove('earth-ready');
  }

  private static dropRenderer(renderer: THREE.WebGLRenderer): void {
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
  }

  private applyFrame = (t: number): void => {
    const b = this.built;
    if (!b) return;
    this.rig.place(t);
    b.earth.update(t, this.tracks.spinFixDeg.at(t));
    this.sun.update(t);
    b.stars.update(t);
    b.dust.update(t);
  };

  private render = (): void => {
    const b = this.built;
    if (!b) return;
    const t = this.frozenAt ?? (performance.now() - this.startedAt) / 1000;
    this.applyFrame(wrapTime(t));
    b.renderer.render(b.scene, this.camera);
  };

  private resize = (): void => {
    this.rig.resize();
    this.built?.renderer.setSize(innerWidth, innerHeight);
    if (this.frozenAt != null) this.render();
  };
}

const mount = document.getElementById('earth');
if (mount) new EarthBackground(mount).start();
