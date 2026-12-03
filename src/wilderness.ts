import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { smooth } from "./motion";

/** Deterministic PRNG for reproducible meadow flora, obelisks, and golden embers. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Gentle ceremonial S-curve path leading straight to the cliff-edge altar at (0, -29.5). */
export function trailCenterX(z: number): number {
  const toAltar = smooth(-30, -18, z);
  return Math.sin(z * 0.12 + 0.3) * 1.10 * toAltar;
}

/** Sweeping alpine promontory rising gently toward the dramatic cliff brink at z = -32.2. */
export function hillHeight(x: number, z: number): number {
  const cliffDrop = z < -32.4 ? -Math.pow(-z - 32.4, 1.48) * 1.05 : 0.0;
  const gentleRise = Math.min(2.0, Math.max(-0.3, -z * 0.056));
  const valleyDish = Math.min(2.2, (x * x) * 0.0042);
  const undulation =
    Math.sin(x * 0.09 + z * 0.07) * 0.20 +
    Math.cos(x * 0.17 - z * 0.12) * 0.08;
  return gentleRise + valleyDish + undulation + cliffDrop;
}

const OBELISK_SPECS: ReadonlyArray<[number, number, number, number]> = [
  [-2.25, -6.8, 2.25, 0.04],
  [2.35, -11.2, 2.55, -0.05],
  [-2.55, -16.8, 2.95, 0.03],
  [2.65, -21.5, 3.25, -0.04],
  [-3.45, -27.2, 3.95, 0.06],
  [3.45, -27.2, 3.95, -0.06],
];

const SHARED_GLSL_HASH_NOISE = /* glsl */ `
  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  float noise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x),
      mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  float fbm4(vec2 p) {
    float v = 0.0;
    float a = 0.52;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += a * noise2(p);
      p = rot * p * 2.04 + vec2(13.7, 7.9);
      a *= 0.48;
    }
    return v;
  }
`;

const SHARED_GLSL_ATMOS = /* glsl */ `
  // Rich chiaroscuro linear-HDR sky so the blazing Divine Halo contrasts dramatically against deep storm slate!
  vec3 computeEpicSkyBase(vec3 dir, vec3 haloDir, float dawnMode) {
    float up = clamp(dir.y * 1.55 + 0.05, 0.0, 1.0);
    float toHalo = max(0.0, dot(normalize(dir), haloDir));

    // Mode 0 ("圣辉" Deep Storm Slate & Molten Gold) vs Mode 1 ("苍穹" Deep Celestial Indigo & Silver)
    vec3 zenithA  = vec3(0.012, 0.020, 0.038);
    vec3 midSkyA  = vec3(0.032, 0.046, 0.072);
    vec3 horizonA = vec3(0.095, 0.076, 0.052);

    vec3 zenithB  = vec3(0.018, 0.042, 0.088);
    vec3 midSkyB  = vec3(0.052, 0.088, 0.145);
    vec3 horizonB = vec3(0.135, 0.165, 0.205);

    vec3 zenith  = mix(zenithA, zenithB, dawnMode);
    vec3 midSky  = mix(midSkyA, midSkyB, dawnMode);
    vec3 horizon = mix(horizonA, horizonB, dawnMode);

    vec3 sky = mix(horizon, midSky, smoothstep(0.0, 0.38, up));
    sky = mix(sky, zenith, smoothstep(0.30, 0.92, up));

    // Controlled warm atmospheric glow near the Halo (below bloom knee so sky stays moody & crisp!)
    vec3 haloScatterTint = mix(vec3(0.22, 0.14, 0.06), vec3(0.16, 0.20, 0.28), dawnMode);
    sky += haloScatterTint * pow(toHalo, 4.8) * 0.55;
    return sky;
  }

  vec3 applyEpicAerialPerspective(vec3 col, vec3 worldPos, vec3 camPos, vec3 haloPos, float dawnMode) {
    vec3 toFrag = worldPos - camPos;
    float dist = length(toFrag);
    vec3 dir = toFrag / max(dist, 0.0001);
    vec3 haloDir = normalize(haloPos - camPos);

    vec3 aerial = computeEpicSkyBase(dir, haloDir, dawnMode);
    float fog = 1.0 - exp(-pow(dist * 0.0115, 1.55));
    return mix(col, aerial, clamp(fog, 0.0, 0.72));
  }
`;

const SHARED_GLSL_WIND = /* glsl */ `
  struct WindSample {
    vec2 offset;
    float gust;
    float camFade;
  };

  WindSample sampleEpicMeadowWind(
    vec2 worldXZ,
    float time,
    float hNorm,
    float stiffness,
    float naturalLean,
    float yaw,
    vec3 camPos,
    vec3 cursorWorld,
    vec2 cursorVel,
    float cursorActive
  ) {
    // Wind sweeps outward from the Divine Halo canyon across the meadow!
    vec2 windDir = normalize(vec2(0.52, 0.85));
    vec2 crossDir = vec2(-windDir.y, windDir.x);

    float p1 = dot(worldXZ, windDir) * 0.24 - time * 1.65;
    float p2 = dot(worldXZ, vec2(0.82, -0.57)) * 0.31 - time * 1.15;
    float p3 = dot(worldXZ, vec2(-0.35, 0.93)) * 0.62 - time * 2.45;

    float swell = sin(p1) * 0.52 + sin(p2 + sin(p1 * 0.65)) * 0.30 + sin(p3) * 0.18;
    float gust = smoothstep(-0.32, 0.76, swell);

    float phase = yaw * 3.3 + worldXZ.x * 2.1 + worldXZ.y * 1.7;
    float flutter = sin(time * 4.2 + phase) * 0.038 * (0.3 + gust * 0.7);

    vec2 stalkDir = vec2(cos(yaw), sin(yaw));
    float bendCurve = pow(hNorm, 1.72);
    float gustPush = (0.09 + gust * 0.42 + flutter) / max(stiffness, 0.62);

    vec2 disp = stalkDir * (naturalLean * 0.65 * bendCurve)
              + windDir * ((naturalLean * 0.25 + gustPush) * bendCurve)
              + crossDir * (cos(time * 1.8 + phase) * 0.03 * bendCurve);

    // Camera personal clearance so zero blades ever poke near the lens
    vec2 fromCam = worldXZ - camPos.xz;
    float camDistXZ = length(fromCam);
    float camFade = smoothstep(0.65, 1.85, camDistXZ);
    if (camDistXZ < 2.2 && camDistXZ > 0.001) {
      float push = (1.0 - smoothstep(0.4, 2.2, camDistXZ)) * 0.52;
      disp += (fromCam / camDistXZ) * push * pow(hNorm, 1.2);
    }

    // Interactive cursor grass-parting wake
    if (cursorActive > 0.001) {
      vec2 away = worldXZ - cursorWorld.xz;
      float d = length(away);
      float radius = 2.8;
      if (d < radius) {
        float falloff = pow(1.0 - d / radius, 1.8) * cursorActive;
        vec2 pushDir = d > 0.001 ? away / d : windDir;
        disp += (pushDir * 0.78 + cursorVel * 0.45) * (falloff * 0.68 * pow(hNorm, 1.3));
      }
    }

    WindSample res;
    res.offset = disp;
    res.gust = gust;
    res.camFade = camFade;
    return res;
  }
`;

/** Builds a fine, slender 7-segment curved grass blade (baseHalfW = 0.0088m -> crisp botanical delicacy). */
function createFineGrassBladeGeometry(): THREE.BufferGeometry {
  const segs = 7;
  const positions: number[] = [];
  const sideAttr: number[] = [];
  const hAttr: number[] = [];
  const indices: number[] = [];

  const baseHalfW = 0.0088;
  for (let i = 0; i < segs; i++) {
    const t = i / segs;
    const halfW = baseHalfW * (1.0 - Math.pow(t, 1.22));
    const archZ = Math.pow(t, 1.85) * 0.072;
    const ribZ = 0.0022 * (1.0 - t * 0.7);

    positions.push(-halfW, t, archZ - ribZ);
    sideAttr.push(-1);
    hAttr.push(t);

    positions.push(halfW, t, archZ + ribZ);
    sideAttr.push(1);
    hAttr.push(t);
  }
  positions.push(0, 1.0, 0.078);
  sideAttr.push(0);
  hAttr.push(1.0);

  for (let i = 0; i < segs - 1; i++) {
    const b = i * 2;
    indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
  }
  const lastRow = (segs - 1) * 2;
  indices.push(lastRow, lastRow + 1, segs * 2);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("aSide", new THREE.Float32BufferAttribute(sideAttr, 1));
  geo.setAttribute("aH", new THREE.Float32BufferAttribute(hAttr, 1));
  geo.setIndex(indices);
  return geo;
}

/**
 * Builds the precision outer Celestial Astrolabe Ring with 72 radial degree needles
 * & 12 cardinal sacred lance finials ("周天星轨刻度神环").
 */
function createAstrolabeRingGeometry(radius: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const push = (g: THREE.BufferGeometry) => {
    parts.push(g.index ? g.toNonIndexed() : g);
  };

  // Twin concentric slender architectural rings
  push(new THREE.TorusGeometry(radius, 0.068, 16, 180));
  push(new THREE.TorusGeometry(radius + 0.62, 0.036, 12, 180));

  // 72 radial degree ticks bridging & extending from the outer astrolabe ring
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const isMajor = i % 6 === 0;
    const isMedium = i % 2 === 0;
    const tickLen = isMajor ? 1.55 : isMedium ? 0.72 : 0.42;
    const tickThick = isMajor ? 0.042 : 0.020;
    const rCenter = radius + 0.31 + (isMajor ? 0.38 : 0.0);

    const tick = new THREE.BoxGeometry(tickLen, tickThick, tickThick);
    tick.rotateZ(a);
    tick.translate(Math.cos(a) * rCenter, Math.sin(a) * rCenter, 0);
    push(tick);
  }

  const merged = mergeGeometries(parts, false);
  merged.computeVertexNormals();
  parts.forEach((p) => p.dispose());
  return merged;
}

/**
 * Full-bleed 100vw x 100vh Epic HDR Divine Halo & Alpine Promontory Wilderness
 * ("太虚圣环 · 断崖草海") featuring:
 * - Colossal 31m-diameter HDR Divine Halo with turbulent solar-flame corona,
 *   72-tick rotating celestial astrolabe, and 3D gyroscopic sacred gold rings
 * - True HalfFloat HDR pipeline + Screen-Space Radial Volumetric God-Rays + Multi-Pass Bloom
 * - 105,000 fine micro-veined grass stalks & backlit silver-gold plumes
 * - Cliff-edge circular stone observatory altar, 6 golden-rune obsidian obelisks,
 *   churning golden-lit cloud sea, flanking mountain crags, and 450 rising sacred embers
 * - Full-journey approach from meadow trailhead right up to the cliff altar beneath the Halo!
 */
export class WildernessStage {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(41, 16 / 9, 0.25, 220);

  private msaaTarget?: THREE.WebGLRenderTarget;
  private bloomTargetA?: THREE.WebGLRenderTarget;
  private bloomTargetB?: THREE.WebGLRenderTarget;

  private passScene = new THREE.Scene();
  private passCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private passQuad: THREE.Mesh;
  private extractRayMat: THREE.ShaderMaterial;
  private blurMat: THREE.ShaderMaterial;
  private compositeMat: THREE.ShaderMaterial;

  private readonly haloWorldCenter = new THREE.Vector3(0, 0, -54.0);
  private haloGroup = new THREE.Group();
  private astrolabeMesh!: THREE.Mesh;
  private gyroRingA!: THREE.Mesh;
  private gyroRingB!: THREE.Mesh;
  private haloHitMesh!: THREE.Mesh;
  private haloScreenUV = new THREE.Vector2(0.5, 0.62);
  private projectedTemp = new THREE.Vector3();

  private sharedUniforms: {
    uTime: { value: number };
    uDawnMode: { value: number };
    uCamPos: { value: THREE.Vector3 };
    uHaloPos: { value: THREE.Vector3 };
    uHaloPulse: { value: number };
    uCursorWorld: { value: THREE.Vector3 };
    uCursorVel: { value: THREE.Vector2 };
    uCursorActive: { value: number };
  };

  private obeliskHitMeshes: THREE.Mesh[] = [];
  private emberGeo: THREE.BufferGeometry;
  private emberBase: Float32Array;
  private birdGeo: THREE.BufferGeometry;
  private birdVerts = new Float32Array(7 * 18);

  private raycaster = new THREE.Raycaster();
  private lastCursorXZ = new THREE.Vector2();
  private smoothedCursorVel = new THREE.Vector2();

  walkProgress = 0;
  targetWalk = 0;
  dawnMode = false;
  haloBoost = 0;
  hoveredInteractive = false;

  private width = 1440;
  private height = 900;
  private dpr = 1.85;
  private maxSamples = 4;

  constructor(maxSamples = 4) {
    this.maxSamples = Math.min(4, Math.max(0, maxSamples));
    const cliffBrinkY = hillHeight(0, -31.5);
    this.haloWorldCenter.set(0, cliffBrinkY + 9.2, -54.0);

    this.sharedUniforms = {
      uTime: { value: 0 },
      uDawnMode: { value: 0 },
      uCamPos: { value: new THREE.Vector3(0, 1.8, 0) },
      uHaloPos: { value: this.haloWorldCenter.clone() },
      uHaloPulse: { value: 0 },
      uCursorWorld: { value: new THREE.Vector3(0, -99, 99) },
      uCursorVel: { value: new THREE.Vector2(0, 0) },
      uCursorActive: { value: 0 },
    };

    // 1. Epic Storm-Parted Sky Dome, Flanking Mountain Crags & Cliff-Abyss Cloud Sea
    this.buildEpicSkyMountainsAndCloudSea();

    // 2. Alpine Promontory Ground, Ceremonial Stone Path, Cliff-Edge Altar & 6 Golden-Rune Obelisks
    this.buildPromontoryAltarAndObelisks();

    // 3. Monumental 31m HDR Divine Halo (Core + Solar-Flame Corona + 72-Tick Astrolabe + 3D Gyro Rings)
    this.buildColossalDivineHalo();

    // 4. 105,000 Fine Backlit Micro-Veined Grass Stalks & Golden-Rim Plumes
    this.buildBacklitMeadowGrass();

    // 5. 450 Upward-Streaming Sacred Golden Light Embers & 7 Soaring Cliff Eagles/Birds
    const { geo: eGeo, base: eBase } = this.buildSacredGoldenEmbers();
    this.emberGeo = eGeo;
    this.emberBase = eBase;
    this.birdGeo = this.buildSoaringBirds();

    // =========================================================================
    // 6. HDR Volumetric Radial God-Ray + Dual-Scale Bloom + ACES/CAS Post Pipeline
    // =========================================================================
    this.extractRayMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tScene: { value: null },
        uHaloUV: { value: new THREE.Vector2(0.5, 0.62) },
        uAspect: { value: 16 / 9 },
        uHaloVisible: { value: 1.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform sampler2D tScene;
        uniform vec2 uHaloUV;
        uniform float uAspect;
        uniform float uHaloVisible;

        vec3 brightExtract(vec3 c) {
          float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
          // Strict HDR threshold: ONLY true emissive sacred gold (> 1.15) blooms!
          float knee = smoothstep(1.15, 2.55, lum);
          return min(c * knee, vec3(5.5));
        }

        void main() {
          vec3 baseBright = brightExtract(texture2D(tScene, vUv).rgb);

          // Interleaved Gradient Noise jitter completely eliminates concentric ring echoes!
          float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          vec2 delta = (vUv - uHaloUV) * 0.84 / 24.0;
          vec2 sampleUv = vUv - delta * ign;
          vec3 rays = vec3(0.0);
          float decay = 1.0;
          for (int i = 0; i < 24; i++) {
            sampleUv -= delta;
            vec2 clamped = clamp(sampleUv, vec2(0.002), vec2(0.998));
            vec3 s = texture2D(tScene, clamped).rgb;
            float sLum = dot(s, vec3(0.2126, 0.7152, 0.0722));
            rays += min(s * smoothstep(1.25, 2.8, sLum), vec3(3.0)) * decay * 0.024;
            decay *= 0.938;
          }

          vec2 aspectDiff = (vUv - uHaloUV) * vec2(uAspect, 1.0);
          float radialFalloff = exp(-dot(aspectDiff, aspectDiff) * 1.45) * uHaloVisible;

          gl_FragColor = vec4(baseBright * 0.55 + rays * (0.35 + 0.65 * radialFalloff), 1.0);
        }
      `,
    });

    this.blurMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tInput: { value: null },
        uTexel: { value: new THREE.Vector2(1 / 480, 1 / 270) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform sampler2D tInput;
        uniform vec2 uTexel;
        void main() {
          // Wide 13-tap dual-ring Kawase/tent bloom filter for lush, silky divine halo glow
          vec2 t1 = uTexel * 1.5;
          vec2 t2 = uTexel * 3.8;
          vec3 sum = texture2D(tInput, vUv).rgb * 0.20;
          sum += texture2D(tInput, vUv + vec2( t1.x,  t1.y)).rgb * 0.11;
          sum += texture2D(tInput, vUv + vec2(-t1.x,  t1.y)).rgb * 0.11;
          sum += texture2D(tInput, vUv + vec2( t1.x, -t1.y)).rgb * 0.11;
          sum += texture2D(tInput, vUv + vec2(-t1.x, -t1.y)).rgb * 0.11;
          sum += texture2D(tInput, vUv + vec2( t2.x,  0.0)).rgb * 0.09;
          sum += texture2D(tInput, vUv + vec2(-t2.x,  0.0)).rgb * 0.09;
          sum += texture2D(tInput, vUv + vec2( 0.0,  t2.y)).rgb * 0.09;
          sum += texture2D(tInput, vUv + vec2( 0.0, -t2.y)).rgb * 0.09;
          gl_FragColor = vec4(sum, 1.0);
        }
      `,
    });

    this.compositeMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tScene: { value: null },
        tBloom: { value: null },
        uTexel: { value: new THREE.Vector2(1 / 1920, 1 / 1080) },
        uTime: { value: 0 },
        uEnterVeil: { value: 0 },
        uDawnMode: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform sampler2D tScene;
        uniform sampler2D tBloom;
        uniform vec2 uTexel;
        uniform float uTime;
        uniform float uEnterVeil;
        uniform float uDawnMode;

        float hash12(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * 0.1031);
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.x + p3.y) * p3.z);
        }

        vec3 acesFilm(vec3 x) {
          const float a = 2.51;
          const float b = 0.03;
          const float c = 2.43;
          const float d = 0.59;
          const float e = 0.14;
          return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
        }

        void main() {
          // 5-tap HDR Contrast-Adaptive Sharpening on crisp geometry before adding soft bloom
          vec3 c = texture2D(tScene, vUv).rgb;
          vec3 n = texture2D(tScene, vUv + vec2(0.0, uTexel.y)).rgb;
          vec3 s = texture2D(tScene, vUv - vec2(0.0, uTexel.y)).rgb;
          vec3 e = texture2D(tScene, vUv + vec2(uTexel.x, 0.0)).rgb;
          vec3 w = texture2D(tScene, vUv - vec2(uTexel.x, 0.0)).rgb;

          vec3 minRGB = min(min(min(n, s), min(e, w)), c);
          vec3 maxRGB = max(max(max(n, s), max(e, w)), c);
          vec3 amp = clamp(min(minRGB, 1.5 - min(maxRGB, vec3(1.5))) / max(maxRGB, vec3(0.001)), 0.0, 1.0);
          vec3 weight = -sqrt(amp) * 0.10;
          vec3 sharpHDR = max(vec3(0.0), (c + (n + s + e + w) * weight) / (1.0 + 4.0 * weight));

          vec3 bloom = texture2D(tBloom, vUv).rgb;
          vec3 hdr = sharpHDR + bloom * 0.52;

          // Subtle cinema lens vignette & rich foreground shadow framing for crisp HUD text
          vec2 centered = vUv - vec2(0.5, 0.54);
          float vig = 1.0 - dot(centered * vec2(0.78, 0.88), centered * vec2(0.78, 0.88)) * 0.32;
          float bottomShade = mix(0.68, 1.0, smoothstep(0.0, 0.24, vUv.y));
          vec3 mapped = acesFilm(hdr * vig * bottomShade * 0.96);

          // Linear -> sRGB
          vec3 srgb = pow(max(mapped, vec3(0.0)), vec3(1.0 / 2.2));

          float grain = hash12(gl_FragCoord.xy + fract(uTime * 7.13) * 193.0) - 0.5;
          srgb += grain * 0.010;

          if (uEnterVeil > 0.001) {
            vec3 curtain = mix(vec3(0.86, 0.82, 0.74), vec3(0.84, 0.88, 0.92), uDawnMode);
            srgb = mix(srgb, curtain, smoothstep(0.0, 1.0, uEnterVeil));
          }

          gl_FragColor = vec4(clamp(srgb, 0.0, 1.0), 1.0);
        }
      `,
    });

    this.passQuad = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      this.compositeMat,
    );
    this.passQuad.frustumCulled = false;
    this.passScene.add(this.passQuad);
  }

  private buildEpicSkyMountainsAndCloudSea() {
    // 1. Dramatic Storm-Parted & Golden-Lit Sky Dome
    const skyGeo = new THREE.SphereGeometry(185, 48, 32);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: this.sharedUniforms.uTime,
        uDawnMode: this.sharedUniforms.uDawnMode,
        uCamPos: this.sharedUniforms.uCamPos,
        uHaloPos: this.sharedUniforms.uHaloPos,
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vWorldPos;
        uniform float uTime;
        uniform float uDawnMode;
        uniform vec3 uCamPos;
        uniform vec3 uHaloPos;
        ${SHARED_GLSL_HASH_NOISE}
        ${SHARED_GLSL_ATMOS}
        void main() {
          vec3 dir = normalize(vWorldPos - uCamPos);
          vec3 haloDir = normalize(uHaloPos - uCamPos);
          vec3 col = computeEpicSkyBase(dir, haloDir, uDawnMode);

          // Sculpted epic cloud canyons parting around the Divine Halo!
          if (dir.y > -0.08) {
            vec2 skyUV = dir.xy / max(dir.y + 0.36, 0.16);
            float n1 = fbm4(skyUV * 1.45 + vec2(uTime * 0.012, -uTime * 0.006));
            float n2 = fbm4(skyUV * 3.10 - vec2(uTime * 0.020, uTime * 0.010));
            float cloudDensity = smoothstep(0.36, 0.82, n1 * 0.68 + n2 * 0.32);

            // Part the heavy storm clouds right around the Divine Halo so light bursts through!
            float angToHalo = acos(clamp(dot(dir, haloDir), -1.0, 1.0));
            float sanctuaryOpening = smoothstep(0.14, 0.48, angToHalo);
            float clouds = cloudDensity * (0.32 + 0.68 * sanctuaryOpening) * smoothstep(-0.06, 0.12, dir.y);

            vec3 darkCloud = mix(vec3(0.012, 0.016, 0.026), vec3(0.032, 0.052, 0.088), uDawnMode);
            // Crisp molten-gold cloud silver-linings (below bloom knee so clouds stay sculpted & dramatic!)
            float rimLight = pow(max(0.0, dot(dir, haloDir)), 5.5) * smoothstep(0.28, 0.72, n1) * (1.0 - cloudDensity * 0.45);
            vec3 goldRim = mix(vec3(0.62, 0.40, 0.16), vec3(0.45, 0.52, 0.65), uDawnMode);

            col = mix(col, darkCloud, clouds * 0.82);
            col += goldRim * rimLight * 0.72;
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    sky.frustumCulled = false;
    this.scene.add(sky);

    // 2. Flanking Monumental Smooth-Ridged Mountain Crags framing the Halo Valley
    const cragParts: THREE.BufferGeometry[] = [];
    const buildMountainFlank = (side: -1 | 1) => {
      const mGeo = new THREE.PlaneGeometry(76, 62, 64, 48);
      mGeo.rotateX(-Math.PI / 2);
      const p = mGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) {
        const lx = p.getX(i);
        const lz = p.getZ(i);
        const wx = side * 38 + lx * 0.48;
        const wz = -74 + lz * 0.72;
        const distFromCenter = Math.max(0, Math.abs(wx) - 18.0);
        const env =
          Math.exp(-Math.pow((wz + 72) / 26, 2)) *
          smooth(0, 20, distFromCenter) *
          smooth(62, 42, Math.abs(wx));
        const ridge =
          (0.5 + 0.5 * Math.sin(wx * 0.12 + side * 0.8)) * 11.5 +
          (0.5 + 0.5 * Math.cos(wx * 0.24 - wz * 0.16)) * 4.8 +
          Math.sin(wx * 0.45 + wz * 0.35) * 1.1;
        const wy = -6.5 + env * (9.0 + ridge);
        p.setXYZ(i, wx, wy, wz);
      }
      // Compute smooth vertex normals BEFORE converting to non-indexed so zero polygon facets show!
      mGeo.computeVertexNormals();
      const nonIdx = mGeo.toNonIndexed();
      mGeo.dispose();
      cragParts.push(nonIdx);
    };
    buildMountainFlank(-1);
    buildMountainFlank(1);
    const cragsGeo = mergeGeometries(cragParts, false);
    cragParts.forEach((g) => g.dispose());

    const cragsMat = new THREE.ShaderMaterial({
      uniforms: {
        uCamPos: this.sharedUniforms.uCamPos,
        uHaloPos: this.sharedUniforms.uHaloPos,
        uDawnMode: this.sharedUniforms.uDawnMode,
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorld;
        varying vec3 vNormal;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          vNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vWorld;
        varying vec3 vNormal;
        uniform vec3 uCamPos;
        uniform vec3 uHaloPos;
        uniform float uDawnMode;
        ${SHARED_GLSL_HASH_NOISE}
        ${SHARED_GLSL_ATMOS}
        void main() {
          float strata = fbm4(vec2(vWorld.x * 0.18, vWorld.y * 0.35 + vWorld.z * 0.08));
          vec3 toHalo = normalize(uHaloPos - vWorld);
          float rim = pow(max(0.0, dot(vNormal, toHalo)), 2.6) * smoothstep(-1.0, 14.0, vWorld.y);
          vec3 rock = mix(vec3(0.014, 0.018, 0.026), vec3(0.032, 0.038, 0.048), strata)
                    + vec3(0.42, 0.28, 0.12) * rim * (0.45 + 0.55 * strata);
          vec3 col = applyEpicAerialPerspective(rock, vWorld, uCamPos, uHaloPos, uDawnMode);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.scene.add(new THREE.Mesh(cragsGeo, cragsMat));

    // 3. Churning Golden-Lit Cloud Sea in the Cliff Abyss right past z = -32.5!
    const cloudSeaGeo = new THREE.PlaneGeometry(180, 88, 64, 32);
    cloudSeaGeo.rotateX(-Math.PI / 2);
    cloudSeaGeo.translate(0, -1.2, -72);
    const cloudSeaMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: this.sharedUniforms.uTime,
        uDawnMode: this.sharedUniforms.uDawnMode,
        uHaloPos: this.sharedUniforms.uHaloPos,
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorld;
        varying vec2 vUv;
        uniform float uTime;
        ${SHARED_GLSL_HASH_NOISE}
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float billow = fbm4(wp.xz * 0.055 + vec2(uTime * 0.035, -uTime * 0.022));
          wp.y += (billow - 0.5) * 3.4;
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vWorld;
        varying vec2 vUv;
        uniform float uTime;
        uniform float uDawnMode;
        uniform vec3 uHaloPos;
        ${SHARED_GLSL_HASH_NOISE}
        void main() {
          float n = fbm4(vWorld.xz * 0.075 + vec2(uTime * 0.04, -uTime * 0.02));
          float edgeFade = smoothstep(0.0, 0.16, vUv.y) * smoothstep(1.0, 0.52, vUv.y)
                         * smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
          float distToHaloXZ = length(vWorld.xz - uHaloPos.xz);
          float haloGlow = exp(-distToHaloXZ * 0.055);

          vec3 shadowCloud = mix(vec3(0.022, 0.030, 0.046), vec3(0.045, 0.072, 0.115), uDawnMode);
          vec3 litCloud    = mix(vec3(0.58, 0.38, 0.16), vec3(0.46, 0.52, 0.64), uDawnMode);
          vec3 col = mix(shadowCloud, litCloud, smoothstep(0.28, 0.84, n) * (0.20 + 0.80 * haloGlow));

          gl_FragColor = vec4(col, edgeFade * smoothstep(0.18, 0.65, n) * 0.92);
        }
      `,
    });
    this.scene.add(new THREE.Mesh(cloudSeaGeo, cloudSeaMat));
  }

  private buildPromontoryAltarAndObelisks() {
    // 1. Alpine Promontory Ground + Ceremonial Slate Path
    const groundGeo = new THREE.PlaneGeometry(96, 52, 110, 72);
    groundGeo.rotateX(-Math.PI / 2);
    const pos = groundGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i) - 21;
      pos.setXYZ(i, x, hillHeight(x, z), z);
    }
    groundGeo.computeVertexNormals();

    const groundMat = new THREE.ShaderMaterial({
      uniforms: {
        uCamPos: this.sharedUniforms.uCamPos,
        uHaloPos: this.sharedUniforms.uHaloPos,
        uDawnMode: this.sharedUniforms.uDawnMode,
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorld;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vWorld;
        uniform vec3 uCamPos;
        uniform vec3 uHaloPos;
        uniform float uDawnMode;
        ${SHARED_GLSL_HASH_NOISE}
        ${SHARED_GLSL_ATMOS}
        void main() {
          float n = noise2(vWorld.xz * 0.9);
          vec3 earth = mix(vec3(0.012, 0.018, 0.011), vec3(0.028, 0.038, 0.022), n);

          // Ceremonial weathered slate path converging to the cliff-edge altar at z = -29.8
          float toAltar = smoothstep(-30.0, -18.0, vWorld.z);
          float pathCenter = sin(vWorld.z * 0.12 + 0.3) * 1.10 * toAltar;
          float pathMask = (1.0 - smoothstep(0.45, 1.15, abs(vWorld.x - pathCenter))) * step(-31.8, vWorld.z);
          vec3 slate = vec3(0.032, 0.036, 0.042) + vec3(0.025, 0.020, 0.012) * noise2(vWorld.xz * 3.5);
          earth = mix(earth, slate, pathMask * 0.78);

          gl_FragColor = vec4(applyEpicAerialPerspective(earth, vWorld, uCamPos, uHaloPos, uDawnMode), 1.0);
        }
      `,
    });
    this.scene.add(new THREE.Mesh(groundGeo, groundMat));

    // 2. Cliff-Edge Circular Stone Observatory Dais ("断崖观星圆坛" at z = -29.8) + 6 Tapered Golden-Rune Obelisks
    const altarZ = -29.8;
    const altarY = hillHeight(0, altarZ);
    const stoneParts: THREE.BufferGeometry[] = [];
    const runeParts: THREE.BufferGeometry[] = [];

    const pushStone = (g: THREE.BufferGeometry) =>
      stoneParts.push(g.index ? g.toNonIndexed() : g);
    const pushRune = (g: THREE.BufferGeometry) =>
      runeParts.push(g.index ? g.toNonIndexed() : g);

    // Stepped circular cliff-brink platform where the traveler stands right before the Divine Halo
    const step1 = new THREE.CylinderGeometry(3.8, 4.1, 0.28, 48);
    step1.translate(0, altarY + 0.02, altarZ);
    pushStone(step1);

    const step2 = new THREE.CylinderGeometry(2.85, 3.05, 0.22, 48);
    step2.translate(0, altarY + 0.22, altarZ);
    pushStone(step2);

    // Glowing golden astrolabe rings inlaid right into the stone cliff dais!
    const daisInlay = new THREE.RingGeometry(2.35, 2.44, 64);
    daisInlay.rotateX(-Math.PI / 2);
    daisInlay.translate(0, altarY + 0.338, altarZ);
    pushRune(daisInlay);

    const daisInnerInlay = new THREE.RingGeometry(1.35, 1.41, 48);
    daisInnerInlay.rotateX(-Math.PI / 2);
    daisInnerInlay.translate(0, altarY + 0.338, altarZ);
    pushRune(daisInnerInlay);

    // 6 Slender Tapered Obsidian-Basalt Obelisks with Vertical Golden Light Inlays
    OBELISK_SPECS.forEach(([ox, oz, oh, tiltZ]) => {
      const oy = hillHeight(ox, oz);
      const shaft = new THREE.CylinderGeometry(0.08, 0.22, oh, 4);
      shaft.rotateY(Math.PI * 0.25);
      shaft.translate(0, oh * 0.5 - 0.1, 0);
      const apex = new THREE.ConeGeometry(0.08, 0.32, 4);
      apex.rotateY(Math.PI * 0.25);
      apex.translate(0, oh + 0.06, 0);

      shaft.rotateZ(tiltZ);
      apex.rotateZ(tiltZ);
      shaft.translate(ox, oy, oz);
      apex.translate(ox, oy, oz);
      pushStone(shaft);
      pushStone(apex);

      // Hair-thin HDR golden light vein etched up the obelisk face
      const vein = new THREE.BoxGeometry(0.022, oh * 0.72, 0.24);
      vein.translate(0, oh * 0.52, 0);
      vein.rotateZ(tiltZ);
      vein.translate(ox, oy, oz);
      pushRune(vein);

      const hit = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.55, oh + 0.6, 8),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      hit.position.set(ox, oy + oh * 0.5, oz);
      hit.userData.kind = "obelisk";
      this.scene.add(hit);
      this.obeliskHitMeshes.push(hit);
    });

    const stoneGeo = mergeGeometries(stoneParts, false);
    stoneGeo.computeVertexNormals();
    stoneParts.forEach((p) => p.dispose());

    const stoneMat = new THREE.ShaderMaterial({
      uniforms: {
        uCamPos: this.sharedUniforms.uCamPos,
        uHaloPos: this.sharedUniforms.uHaloPos,
        uDawnMode: this.sharedUniforms.uDawnMode,
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorld;
        varying vec3 vNormal;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          vNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vWorld;
        varying vec3 vNormal;
        uniform vec3 uCamPos;
        uniform vec3 uHaloPos;
        uniform float uDawnMode;
        ${SHARED_GLSL_HASH_NOISE}
        ${SHARED_GLSL_ATMOS}
        void main() {
          float tex = noise2(vWorld.xz * 4.5 + vWorld.y * 2.2);
          vec3 basalt = mix(vec3(0.024, 0.028, 0.034), vec3(0.052, 0.058, 0.066), tex);
          vec3 toHalo = normalize(uHaloPos - vWorld);
          vec3 viewDir = normalize(uCamPos - vWorld);
          vec3 halfV = normalize(toHalo + viewDir);
          // Golden divine rim & wet stone specular reflection on the cliff altar!
          float spec = pow(max(0.0, dot(vNormal, halfV)), 24.0);
          float diff = max(0.0, dot(vNormal, toHalo)) * 0.55 + max(0.0, vNormal.y) * 0.45;
          vec3 lit = basalt * (0.45 + diff * 0.95) + vec3(0.85, 0.62, 0.30) * spec * 0.65;
          gl_FragColor = vec4(applyEpicAerialPerspective(lit, vWorld, uCamPos, uHaloPos, uDawnMode), 1.0);
        }
      `,
    });
    this.scene.add(new THREE.Mesh(stoneGeo, stoneMat));

    const runeGeo = mergeGeometries(runeParts, false);
    runeParts.forEach((p) => p.dispose());
    const runeMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        uTime: this.sharedUniforms.uTime,
        uHaloPulse: this.sharedUniforms.uHaloPulse,
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorld;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vWorld;
        uniform float uTime;
        uniform float uHaloPulse;
        void main() {
          float pulse = 0.78 + 0.22 * sin(uTime * 2.2 - vWorld.z * 0.25) + uHaloPulse * 0.9;
          // True HDR emissive gold (> 1.5 triggers soft sacred bloom!)
          vec3 hdrGold = vec3(2.4, 1.72, 0.78) * pulse;
          gl_FragColor = vec4(hdrGold, 1.0);
        }
      `,
    });
    this.scene.add(new THREE.Mesh(runeGeo, runeMat));
  }

  /**
   * Builds the Monumental 24-Meter Divine Halo ("太虚圣环 · 圣辉日冕") with Eclipse Chiaroscuro:
   * dark interior sky so the 72-tick rotating astrolabe & 3D tilted gold rings stay razor-sharp!
   */
  private buildColossalDivineHalo() {
    this.haloGroup.position.copy(this.haloWorldCenter);

    // 1. Sculpted Solar-Eclipse Corona Filaments hugging r = 11.4m (interior kept dark & clear!)
    const coronaGeo = new THREE.PlaneGeometry(36, 36);
    const coronaMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: this.sharedUniforms.uTime,
        uDawnMode: this.sharedUniforms.uDawnMode,
        uHaloPulse: this.sharedUniforms.uHaloPulse,
      },
      vertexShader: /* glsl */ `
        varying vec2 vPos;
        void main() {
          vPos = position.xy;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vPos;
        uniform float uTime;
        uniform float uDawnMode;
        uniform float uHaloPulse;
        ${SHARED_GLSL_HASH_NOISE}
        void main() {
          float r = length(vPos);
          float ang = atan(vPos.y, vPos.x);
          float ringR = 11.4;
          float distFromRing = abs(r - ringR);

          // Fine radial solar corona prominences & plasma strands streaming outward from r = 11.4m
          float raysFine = noise2(vec2(ang * 34.0, r * 0.55 - uTime * 0.75));
          float raysWide = fbm4(vec2(ang * 9.0 + uTime * 0.12, r * 0.35 - uTime * 0.42));
          float strands = pow(clamp(raysFine * 0.58 + raysWide * 0.42, 0.0, 1.0), 1.65);

          // Tight fiery rim + outward corona wisps (attenuated sharply inward so center stays dark!)
          float inwardCut = smoothstep(7.2, 11.1, r);
          float outerFade = smoothstep(17.8, 11.6, r);
          float tightRim  = exp(-distFromRing * 4.2) * 0.95;
          float flameAura = exp(-distFromRing * 0.92) * strands * 0.72 * inwardCut * outerFade;

          // Asymmetric Elden-Ring crown prominence
          float crownBias = 0.72 + 0.55 * pow(0.5 + 0.5 * sin(ang - 0.42), 2.0);

          // Subtle vertical pillar of grace descending from bottom crest into the cloud abyss
          float pillar = exp(-abs(vPos.x) * 0.45) * smoothstep(-9.5, -13.0, vPos.y) * smoothstep(-18.0, -12.0, vPos.y) * 0.22;

          float intensity = ((tightRim + flameAura) * crownBias + pillar) * (1.0 + uHaloPulse * 0.65);
          vec3 goldCorona = mix(vec3(1.85, 1.18, 0.42), vec3(1.25, 1.55, 2.05), uDawnMode * 0.7);
          vec3 whiteCore  = vec3(2.8, 2.3, 1.5) * tightRim;

          gl_FragColor = vec4(goldCorona * intensity + whiteCore * 0.35, 1.0);
        }
      `,
    });
    const coronaMesh = new THREE.Mesh(coronaGeo, coronaMat);
    coronaMesh.position.z = -0.15;
    this.haloGroup.add(coronaMesh);

    // 2. Primary Incandescent Sacred Core Ring (Radius = 11.4m, ultra-smooth 220 radial segments)
    const coreRingMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.sharedUniforms.uTime,
        uDawnMode: this.sharedUniforms.uDawnMode,
        uHaloPulse: this.sharedUniforms.uHaloPulse,
      },
      vertexShader: /* glsl */ `
        varying float vAng;
        void main() {
          vAng = atan(position.y, position.x);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAng;
        uniform float uTime;
        uniform float uDawnMode;
        uniform float uHaloPulse;
        void main() {
          float wave = 0.85 + 0.30 * sin(vAng * 3.0 - uTime * 0.9) + uHaloPulse * 0.85;
          vec3 col = mix(vec3(4.2, 3.1, 1.55), vec3(3.4, 3.9, 4.8), uDawnMode * 0.65) * wave;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const coreRing = new THREE.Mesh(
      new THREE.TorusGeometry(11.4, 0.145, 28, 220),
      coreRingMat,
    );
    this.haloGroup.add(coreRing);

    // 3. Precision 72-Tick Rotating Celestial Astrolabe Outer Ring (Radius = 12.45m)
    const astroMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.sharedUniforms.uTime,
        uDawnMode: this.sharedUniforms.uDawnMode,
        uHaloPulse: this.sharedUniforms.uHaloPulse,
      },
      vertexShader: /* glsl */ `
        varying float vAng;
        void main() {
          vAng = atan(position.y, position.x);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAng;
        uniform float uTime;
        uniform float uDawnMode;
        uniform float uHaloPulse;
        void main() {
          float gleam = 0.62 + 0.58 * pow(0.5 + 0.5 * sin(vAng * 2.0 + uTime * 0.7), 2.0);
          vec3 metallicGold = mix(vec3(2.2, 1.58, 0.72), vec3(1.75, 2.0, 2.45), uDawnMode * 0.6) * (gleam + uHaloPulse * 0.7);
          gl_FragColor = vec4(metallicGold, 1.0);
        }
      `,
    });
    this.astrolabeMesh = new THREE.Mesh(
      createAstrolabeRingGeometry(12.45),
      astroMat,
    );
    this.haloGroup.add(this.astrolabeMesh);

    // 4. Two 3D Precessing Gyroscopic Inner Sacred Rings clearly visible against the dark eclipse core!
    this.gyroRingA = new THREE.Mesh(
      new THREE.TorusGeometry(9.95, 0.055, 16, 180),
      astroMat,
    );
    this.gyroRingA.rotation.set(0.42, 0.32, 0.0);
    this.haloGroup.add(this.gyroRingA);

    this.gyroRingB = new THREE.Mesh(
      new THREE.TorusGeometry(8.35, 0.042, 14, 160),
      astroMat,
    );
    this.gyroRingB.rotation.set(-0.36, -0.46, 0.5);
    this.haloGroup.add(this.gyroRingB);

    // Interactive click target covering the Divine Halo
    this.haloHitMesh = new THREE.Mesh(
      new THREE.CircleGeometry(14.5, 32),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    this.haloHitMesh.userData.kind = "halo";
    this.haloGroup.add(this.haloHitMesh);

    this.scene.add(this.haloGroup);
  }

  private buildBacklitMeadowGrass() {
    const rand = mulberry32(771235);
    const grassCount = 102000;
    const baseBlade = createFineGrassBladeGeometry();
    const grassGeo = new THREE.InstancedBufferGeometry();
    grassGeo.index = baseBlade.index;
    grassGeo.attributes.position = baseBlade.attributes.position;
    grassGeo.attributes.aSide = baseBlade.attributes.aSide;
    grassGeo.attributes.aH = baseBlade.attributes.aH;
    grassGeo.instanceCount = grassCount;

    const offsets = new Float32Array(grassCount * 4);
    const traits = new Float32Array(grassCount * 4);

    let placed = 0;
    while (placed < grassCount) {
      // Distribute seamlessly from foreground z = +1.5 all the way to the cliff brink z = -32.2!
      const u = Math.pow(rand(), 1.15);
      const z = 1.5 - u * 33.6;
      const halfSpan = 7.5 + Math.max(0, -z) * 0.88;
      const x = (rand() * 2 - 1) * halfSpan;

      // Clear grass from the circular stone cliff altar at (0, -29.8) & ceremonial slate walkway
      const dxAltar = x;
      const dzAltar = z + 29.8;
      if (dxAltar * dxAltar + dzAltar * dzAltar < 3.55 * 3.55) continue;

      const distToTrail = Math.abs(x - trailCenterX(z));
      if (distToTrail < 0.62 && rand() < 0.85) continue;

      // Small clearings around the 6 obelisks
      let nearObelisk = false;
      for (let oi = 0; oi < OBELISK_SPECS.length; oi++) {
        const dox = x - OBELISK_SPECS[oi][0];
        const doz = z - OBELISK_SPECS[oi][1];
        if (dox * dox + doz * doz < 0.36) {
          nearObelisk = true;
          break;
        }
      }
      if (nearObelisk) continue;

      const y = hillHeight(x, z);
      const clump = Math.sin(x * 0.48 + z * 0.42) * 0.5 + 0.5;
      const isPlumeStalk = rand() > 0.78; // 22% tall feathery silver-gold backlit reed plumes!
      const height = isPlumeStalk
        ? 0.82 + rand() * 0.36
        : 0.44 + rand() * 0.42 + clump * 0.14;

      const yaw = (rand() * 2 - 1) * Math.PI;
      const stiffness = 0.72 + rand() * 0.58;
      const naturalLean = 0.18 + rand() * 0.34;
      const tint = isPlumeStalk ? 0.85 + rand() * 0.15 : rand() * 0.82;

      const i4 = placed * 4;
      offsets[i4] = x;
      offsets[i4 + 1] = y - 0.03;
      offsets[i4 + 2] = z;
      offsets[i4 + 3] = height;

      traits[i4] = yaw;
      traits[i4 + 1] = stiffness;
      traits[i4 + 2] = naturalLean;
      traits[i4 + 3] = tint;
      placed++;
    }

    grassGeo.setAttribute(
      "aOffset",
      new THREE.InstancedBufferAttribute(offsets, 4),
    );
    grassGeo.setAttribute(
      "aTrait",
      new THREE.InstancedBufferAttribute(traits, 4),
    );

    const grassMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        uTime: this.sharedUniforms.uTime,
        uDawnMode: this.sharedUniforms.uDawnMode,
        uCamPos: this.sharedUniforms.uCamPos,
        uHaloPos: this.sharedUniforms.uHaloPos,
        uHaloPulse: this.sharedUniforms.uHaloPulse,
        uCursorWorld: this.sharedUniforms.uCursorWorld,
        uCursorVel: this.sharedUniforms.uCursorVel,
        uCursorActive: this.sharedUniforms.uCursorActive,
      },
      vertexShader: /* glsl */ `
        attribute float aSide;
        attribute float aH;
        attribute vec4 aOffset;
        attribute vec4 aTrait;

        uniform float uTime;
        uniform vec3 uCamPos;
        uniform vec3 uCursorWorld;
        uniform vec2 uCursorVel;
        uniform float uCursorActive;

        varying float vH;
        varying float vSide;
        varying float vTint;
        varying float vGust;
        varying float vCursorGlow;
        varying vec3 vWorld;
        varying vec3 vNormal;

        ${SHARED_GLSL_WIND}

        void main() {
          vH = aH;
          vSide = aSide;
          vTint = aTrait.w;

          vec3 basePos = aOffset.xyz;
          float yaw = aTrait.x;

          WindSample w = sampleEpicMeadowWind(
            basePos.xz,
            uTime,
            aH,
            aTrait.y,
            aTrait.z,
            yaw,
            uCamPos,
            uCursorWorld,
            uCursorVel,
            uCursorActive
          );
          vGust = w.gust;

          float bladeH = aOffset.w * w.camFade;
          float cy = cos(yaw);
          float sy = sin(yaw);
          vec3 local = position;
          local.y *= bladeH;

          // Feathery golden plume stalks slightly flare near the upper crest (0.72..0.95)
          if (aTrait.w > 0.83) {
            float plumeBell = sin(clamp((aH - 0.68) / 0.32, 0.0, 1.0) * 3.14159) * 1.45;
            local.x *= 1.0 + plumeBell;
          }

          float camDist = length(basePos - uCamPos);
          local.x *= 1.0 + smoothstep(12.0, 42.0, camDist) * 0.85;

          vec3 rotated = vec3(
            local.x * cy - local.z * sy,
            local.y,
            local.x * sy + local.z * cy
          );

          vec2 horizDisp = w.offset * bladeH;
          float vertDrop = min(bladeH * 0.50, dot(horizDisp, horizDisp) / max(bladeH * 1.95, 0.2));

          vec3 worldPos = basePos + vec3(rotated.x + horizDisp.x, rotated.y - vertDrop, rotated.z + horizDisp.y);
          vWorld = worldPos;

          vec3 ribNormal = normalize(vec3(-sy + aSide * cy * 0.48, 0.52 + w.gust * 0.38, cy + aSide * sy * 0.48));
          vNormal = ribNormal;

          float cd = length(basePos.xz - uCursorWorld.xz);
          vCursorGlow = uCursorActive * smoothstep(2.6, 0.2, cd) * smoothstep(0.2, 1.0, aH);

          gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vH;
        varying float vSide;
        varying float vTint;
        varying float vGust;
        varying float vCursorGlow;
        varying vec3 vWorld;
        varying vec3 vNormal;

        uniform float uDawnMode;
        uniform float uHaloPulse;
        uniform vec3 uCamPos;
        uniform vec3 uHaloPos;

        ${SHARED_GLSL_ATMOS}

        void main() {
          // Rich linear-HDR alpine meadow palette with micro-vein fiber detail
          vec3 rootCol = vec3(0.005, 0.008, 0.005);
          vec3 emeraldMid = mix(vec3(0.022, 0.038, 0.018), vec3(0.042, 0.062, 0.028), vTint);
          vec3 plumeGold  = vec3(0.16, 0.13, 0.065);

          bool isPlume = vTint > 0.83;
          vec3 midCol = isPlume ? mix(emeraldMid, plumeGold, smoothstep(0.55, 0.85, vH)) : emeraldMid;
          vec3 tipCol = isPlume ? vec3(0.42, 0.34, 0.18) : vec3(0.085, 0.115, 0.052);

          float ao = smoothstep(0.0, 0.62, vH);
          vec3 bladeCol = mix(rootCol, midCol, ao);
          bladeCol = mix(bladeCol, tipCol, smoothstep(0.52, 1.0, vH));

          // Micro longitudinal botanical veins + spine fold contrast
          float microVein = 0.90 + 0.10 * sin(vSide * 12.5);
          bladeCol *= microVein * (0.86 + 0.24 * (vSide * 0.5 + 0.5));

          // Divine Halo Subsurface Backlight & Rolling Wind-Wave Golden Sheen!
          vec3 viewDir = normalize(uCamPos - vWorld);
          vec3 toHalo  = normalize(uHaloPos - vWorld);
          float forwardScatter = pow(max(0.0, dot(-viewDir, toHalo)), 3.2);
          float tipMask = smoothstep(0.35, 1.0, vH);

          vec3 divineRim = mix(vec3(0.68, 0.46, 0.18), vec3(0.55, 0.65, 0.82), uDawnMode * 0.6);
          bladeCol += divineRim * forwardScatter * tipMask * (0.38 + vGust * 0.85 + (isPlume ? 0.55 : 0.0) + uHaloPulse * 0.5);

          // Sky bounce sheen on wind-flattened stalks
          vec3 n = gl_FrontFacing ? vNormal : -vNormal;
          float skyBounce = pow(clamp(n.y * 0.65 + 0.35, 0.0, 1.0), 2.2) * tipMask;
          bladeCol += vec3(0.055, 0.072, 0.065) * skyBounce * (0.25 + vGust * 0.65);

          // Golden dew wake where cursor parts the grass
          bladeCol += vec3(0.32, 0.24, 0.10) * vCursorGlow;

          vec3 finalCol = applyEpicAerialPerspective(bladeCol, vWorld, uCamPos, uHaloPos, uDawnMode);
          gl_FragColor = vec4(finalCol, 1.0);
        }
      `,
    });

    const grassMesh = new THREE.Mesh(grassGeo, grassMat);
    grassMesh.frustumCulled = false;
    this.scene.add(grassMesh);
  }

  private buildSacredGoldenEmbers() {
    const count = 420;
    const rand = mulberry32(61803);
    const positions = new Float32Array(count * 3);
    const base = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      // Concentrate sacred rising embers along the ceremonial trail, cliff altar, and Halo chasm
      const nearAltar = rand() > 0.42;
      const x = nearAltar
        ? (rand() * 2 - 1) * 14
        : (rand() * 2 - 1) * 24;
      const z = nearAltar
        ? -24 - rand() * 28
        : 0 - rand() * 38;
      const hSpan = 0.4 + rand() * 11.5;
      const y = hillHeight(x, Math.max(-38.5, z)) + hSpan;

      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      base[i * 4] = x;
      base[i * 4 + 1] = hSpan;
      base[i * 4 + 2] = z;
      base[i * 4 + 3] = 0.45 + rand() * 1.15;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uDpr: { value: 1.85 },
        uDawnMode: this.sharedUniforms.uDawnMode,
      },
      vertexShader: /* glsl */ `
        uniform float uDpr;
        varying float vAlpha;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float dist = -mv.z;
          vAlpha = smoothstep(1.2, 3.5, dist) * (1.0 - smoothstep(42.0, 72.0, dist));
          gl_PointSize = clamp((20.0 / max(dist, 1.0)) * uDpr, 1.8, 7.5);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        uniform float uDawnMode;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float glow = exp(-d * d * 3.8) * smoothstep(1.0, 0.05, d);
          // HDR emissive sacred golden light motes!
          vec3 col = mix(vec3(2.2, 1.55, 0.65), vec3(1.6, 1.85, 2.3), uDawnMode * 0.6);
          gl_FragColor = vec4(col * glow * vAlpha, 1.0);
        }
      `,
    });
    const pts = new THREE.Points(geo, mat);
    pts.userData.dprUniform = mat.uniforms.uDpr;
    pts.frustumCulled = false;
    this.scene.add(pts);
    return { geo, base };
  }

  private buildSoaringBirds(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute(
      "position",
      new THREE.BufferAttribute(this.birdVerts, 3),
    );
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      uniforms: {},
      vertexShader: /* glsl */ `
        void main() {
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        void main() {
          gl_FragColor = vec4(vec3(0.08, 0.09, 0.11), 0.78);
        }
      `,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    return geo;
  }

  toggleMood(): boolean {
    this.dawnMode = !this.dawnMode;
    return this.dawnMode;
  }

  /** Toggle smooth flight straight to the cliff-edge altar beneath the Divine Halo (or back). */
  toggleApproachHalo(): boolean {
    const approaching = this.targetWalk < 0.72;
    this.targetWalk = approaching ? 1.0 : 0.0;
    this.haloBoost = 1.4;
    return approaching;
  }

  stepWalk(delta: number): boolean {
    if (delta < 0 && this.targetWalk <= 0.005 && this.walkProgress <= 0.05) {
      return false;
    }
    this.targetWalk = THREE.MathUtils.clamp(this.targetWalk + delta, 0, 1);
    return true;
  }

  resetWalk() {
    this.walkProgress = 0;
    this.targetWalk = 0;
  }

  onPointerMove(ndc: THREE.Vector2): boolean {
    this.raycaster.setFromCamera(ndc, this.camera);
    const o = this.raycaster.ray.origin;
    const d = this.raycaster.ray.direction;
    let hitFound = false;
    if (d.y < 0.12) {
      let tMin = 1.2,
        tMax = 32.0;
      for (let s = 0; s < 12; s++) {
        const tMid = (tMin + tMax) * 0.5;
        const px = o.x + d.x * tMid;
        const py = o.y + d.y * tMid;
        const pz = o.z + d.z * tMid;
        if (py > hillHeight(px, pz) + 0.35) {
          tMin = tMid;
        } else {
          tMax = tMid;
          hitFound = true;
        }
      }
      if (hitFound) {
        const hitX = o.x + d.x * tMax;
        const hitZ = o.z + d.z * tMax;
        this.smoothedCursorVel.set(
          THREE.MathUtils.clamp((hitX - this.lastCursorXZ.x) * 2.5, -1.8, 1.8),
          THREE.MathUtils.clamp((hitZ - this.lastCursorXZ.y) * 2.5, -1.8, 1.8),
        );
        this.lastCursorXZ.set(hitX, hitZ);
        this.sharedUniforms.uCursorWorld.value.set(
          hitX,
          hillHeight(hitX, hitZ),
          hitZ,
        );
        this.sharedUniforms.uCursorActive.value = 1;
      }
    }
    if (!hitFound) {
      this.sharedUniforms.uCursorActive.value = 0;
    }

    const hits = this.raycaster.intersectObjects([
      this.haloHitMesh,
      ...this.obeliskHitMeshes,
    ]);
    this.hoveredInteractive = hits.length > 0;
    return this.hoveredInteractive;
  }

  onPointerLeave() {
    this.sharedUniforms.uCursorActive.value = 0;
    this.hoveredInteractive = false;
  }

  /** Clicking the Divine Halo glides you right up to the cliff altar beneath it; clicking obelisks pulses golden light! */
  onClick(ndc: THREE.Vector2): boolean {
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects([
      this.haloHitMesh,
      ...this.obeliskHitMeshes,
    ]);
    if (!hits.length) return false;
    const kind = hits[0].object.userData.kind;
    if (kind === "halo") {
      this.targetWalk = this.targetWalk < 0.85 ? 1.0 : 0.0;
      this.haloBoost = 1.85;
      return true;
    }
    if (kind === "obelisk") {
      this.haloBoost = 1.65;
      return true;
    }
    return false;
  }

  resize(width: number, height: number, dpr: number) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.dpr = Math.min(dpr, 1.9);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();

    const pw = Math.max(2, Math.floor(this.width * this.dpr));
    const ph = Math.max(2, Math.floor(this.height * this.dpr));
    const bw = Math.max(2, Math.floor(pw / 3));
    const bh = Math.max(2, Math.floor(ph / 3));

    if (!this.msaaTarget) {
      this.msaaTarget = new THREE.WebGLRenderTarget(pw, ph, {
        samples: this.maxSamples,
        type: THREE.HalfFloatType,
        depthBuffer: true,
        stencilBuffer: false,
      });
      this.msaaTarget.texture.minFilter = THREE.LinearFilter;
      this.msaaTarget.texture.magFilter = THREE.LinearFilter;

      this.bloomTargetA = new THREE.WebGLRenderTarget(bw, bh, {
        type: THREE.HalfFloatType,
        depthBuffer: false,
        stencilBuffer: false,
      });
      this.bloomTargetA.texture.minFilter = THREE.LinearFilter;
      this.bloomTargetA.texture.magFilter = THREE.LinearFilter;

      this.bloomTargetB = new THREE.WebGLRenderTarget(bw, bh, {
        type: THREE.HalfFloatType,
        depthBuffer: false,
        stencilBuffer: false,
      });
      this.bloomTargetB.texture.minFilter = THREE.LinearFilter;
      this.bloomTargetB.texture.magFilter = THREE.LinearFilter;
    } else {
      this.msaaTarget.setSize(pw, ph);
      this.bloomTargetA!.setSize(bw, bh);
      this.bloomTargetB!.setSize(bw, bh);
    }

    this.extractRayMat.uniforms.uAspect.value = this.width / this.height;
    this.blurMat.uniforms.uTexel.value.set(1 / bw, 1 / bh);
    this.compositeMat.uniforms.uTexel.value.set(1 / pw, 1 / ph);

    this.scene.traverse((o) => {
      if (o.userData.dprUniform) o.userData.dprUniform.value = this.dpr;
    });
  }

  get isSettling(): boolean {
    return (
      Math.abs(this.walkProgress - this.targetWalk) > 0.001 ||
      Math.abs(
        this.sharedUniforms.uDawnMode.value - (this.dawnMode ? 1 : 0),
      ) > 0.002 ||
      this.haloBoost > 0.01
    );
  }

  update(
    time: number,
    dt: number,
    motion: boolean,
    pointer: THREE.Vector2,
    dragYaw: number,
    dragPitch: number,
    enterVeil: number,
  ) {
    this.sharedUniforms.uTime.value = time;
    this.compositeMat.uniforms.uTime.value = time;
    this.compositeMat.uniforms.uEnterVeil.value = enterVeil;

    const damp = motion ? 1 - Math.exp(-dt * 3.0) : 1;
    this.walkProgress = THREE.MathUtils.lerp(
      this.walkProgress,
      this.targetWalk,
      damp,
    );
    this.sharedUniforms.uDawnMode.value = THREE.MathUtils.lerp(
      this.sharedUniforms.uDawnMode.value,
      this.dawnMode ? 1 : 0,
      motion ? 1 - Math.exp(-dt * 2.4) : 1,
    );
    this.compositeMat.uniforms.uDawnMode.value =
      this.sharedUniforms.uDawnMode.value;

    this.haloBoost *= Math.exp(-dt * 1.15);
    this.sharedUniforms.uHaloPulse.value = this.haloBoost;

    this.smoothedCursorVel.multiplyScalar(Math.exp(-dt * 8.0));
    this.sharedUniforms.uCursorVel.value.copy(this.smoothedCursorVel);

    // =========================================================================
    // Epic Full-Journey Camera: glides from Meadow Vista (z = 0) to z = -23.8
    // framing BOTH the glowing circular cliff altar & the entire towering Halo!
    // =========================================================================
    const wp = smooth(0, 1, this.walkProgress);
    const camZ = -wp * 23.8;
    const camX =
      trailCenterX(camZ) * 0.85 +
      pointer.x * 0.42 +
      (motion ? Math.sin(time * 0.32) * 0.04 : 0);
    const groundY = hillHeight(camX, camZ);
    const eyeHeight = THREE.MathUtils.lerp(1.62, 2.15, wp);
    const camY =
      groundY +
      eyeHeight +
      pointer.y * 0.14 +
      (motion ? Math.cos(time * 0.28) * 0.015 : 0);

    const targetFov = THREE.MathUtils.lerp(40, 55, wp);
    if (Math.abs(this.camera.fov - targetFov) > 0.02) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }

    this.camera.position.set(camX, camY, camZ);
    this.sharedUniforms.uCamPos.value.copy(this.camera.position);

    const baseLookY = THREE.MathUtils.lerp(
      this.haloWorldCenter.y - 2.6,
      this.haloWorldCenter.y - 3.1,
      wp,
    );
    const lookX = pointer.x * 1.45 + dragYaw * 16.0;
    const lookY = baseLookY + pointer.y * 0.95 - dragPitch * 0.55;
    const lookZ = this.haloWorldCenter.z;
    this.camera.lookAt(lookX, lookY, lookZ);
    this.camera.updateMatrixWorld(true);

    // Project Divine Halo center to 2D screen UV for Volumetric Radial God-Rays!
    this.projectedTemp.copy(this.haloWorldCenter).project(this.camera);
    this.haloScreenUV.set(
      this.projectedTemp.x * 0.5 + 0.5,
      this.projectedTemp.y * 0.5 + 0.5,
    );
    this.extractRayMat.uniforms.uHaloUV.value.copy(this.haloScreenUV);
    this.extractRayMat.uniforms.uHaloVisible.value =
      this.projectedTemp.z < 1.0 ? 1.0 : 0.0;

    // Majestic slow counter-rotation of the Astrolabe & 3D Gyroscopic Sacred Rings
    if (motion) {
      this.astrolabeMesh.rotation.z = time * 0.038;
      this.gyroRingA.rotation.z = -time * 0.065;
      this.gyroRingA.rotation.x = 0.38 + Math.sin(time * 0.18) * 0.08;
      this.gyroRingB.rotation.z = time * 0.082;
      this.gyroRingB.rotation.y = -0.42 + Math.cos(time * 0.15) * 0.09;
    }

    // Animate 420 upward-rising sacred golden light embers
    if (motion) {
      const posArr = (
        this.emberGeo.attributes.position as THREE.BufferAttribute
      ).array as Float32Array;
      const count = this.emberBase.length / 4;
      for (let i = 0; i < count; i++) {
        const bx = this.emberBase[i * 4];
        const bh = this.emberBase[i * 4 + 1];
        const bz = this.emberBase[i * 4 + 2];
        const spd = this.emberBase[i * 4 + 3];

        // Ascend gracefully skyward toward the Divine Halo!
        const rise = ((bh + time * 0.65 * spd) % 13.5);
        const swayX = bx + Math.sin(time * 0.7 + i * 1.9) * 0.45;
        const baseGround = hillHeight(swayX, Math.max(-38.5, bz));

        posArr[i * 3] = swayX;
        posArr[i * 3 + 1] = baseGround + 0.25 + rise;
        posArr[i * 3 + 2] = bz;
      }
      this.emberGeo.attributes.position.needsUpdate = true;

      // 7 soaring cliff eagles circling slowly before the Divine Halo
      for (let i = 0; i < 7; i++) {
        const a = time * 0.11 + i * 0.88;
        const radius = 14 + (i % 3) * 5;
        const bx = Math.sin(a) * radius;
        const bz = -46 - Math.cos(a * 0.8) * 7;
        const by = this.haloWorldCenter.y - 4.5 + Math.sin(a * 1.3 + i) * 3.8;
        const wing = Math.sin(time * 4.2 + i * 1.5) * 0.22;
        const off = i * 18;
        this.birdVerts.set(
          [
            bx - 0.36,
            by + wing,
            bz,
            bx,
            by,
            bz + 0.18,
            bx,
            by,
            bz - 0.12,
            bx,
            by,
            bz + 0.18,
            bx + 0.36,
            by + wing,
            bz,
            bx,
            by,
            bz - 0.12,
          ],
          off,
        );
      }
      this.birdGeo.attributes.position.needsUpdate = true;
    }
  }

  render(renderer: THREE.WebGLRenderer) {
    if (!this.msaaTarget || !this.bloomTargetA || !this.bloomTargetB) {
      this.resize(this.width, this.height, this.dpr);
    }

    // Pass 1: Render 4x MSAA Linear-HDR Scene
    renderer.setRenderTarget(this.msaaTarget!);
    renderer.clear(true, true, false);
    renderer.render(this.scene, this.camera);

    // Pass 2: Extract HDR Highlights + 22-Step Radial Volumetric God-Rays from Divine Halo
    this.extractRayMat.uniforms.tScene.value = this.msaaTarget!.texture;
    this.passQuad.material = this.extractRayMat;
    renderer.setRenderTarget(this.bloomTargetA!);
    renderer.render(this.passScene, this.passCamera);

    // Pass 3: Wide Dual-Scale Bloom Blur
    this.blurMat.uniforms.tInput.value = this.bloomTargetA!.texture;
    this.passQuad.material = this.blurMat;
    renderer.setRenderTarget(this.bloomTargetB!);
    renderer.render(this.passScene, this.passCamera);

    // Pass 4: 4K CAS Sharpen + HDR Bloom/God-Ray Composite + ACES Filmic Tone Map to Screen
    this.compositeMat.uniforms.tScene.value = this.msaaTarget!.texture;
    this.compositeMat.uniforms.tBloom.value = this.bloomTargetB!.texture;
    this.passQuad.material = this.compositeMat;
    renderer.setRenderTarget(null);
    renderer.render(this.passScene, this.passCamera);
  }

  dispose() {
    this.msaaTarget?.dispose();
    this.bloomTargetA?.dispose();
    this.bloomTargetB?.dispose();
    this.extractRayMat.dispose();
    this.blurMat.dispose();
    this.compositeMat.dispose();
    this.passQuad.geometry.dispose();
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
        o.geometry.dispose();
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
        else o.material.dispose();
      }
    });
  }
}
