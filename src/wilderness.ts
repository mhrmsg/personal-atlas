import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { smooth } from "./motion";
import type { XpMascotStage3D } from "./xp-mascots-3d";

/**
 * Volume II — Luminous Summer Woodland Meadow × SwitchLab/Clicks 3D Custom Mechanical Keyboard
 * --------------------------------------------------------------------------------------------
 * Synthesizes art-direction & interactive craft from:
 *  - `switchlab.app` & `clicks-type.vercel.app`: 82-key 75% custom CNC mechanical keyboard
 *    with sculpted Cherry-profile trapezoidal keycaps, 3 colorways (`KB-04 Retro Beige`,
 *    `Botanical Celadon`, `Dolch Slate`), 3D MX switch housings, 3.8mm 144Hz per-key spring
 *    travel driven by BOTH physical keyboard typing and mouse clicks, multi-switch acoustics
 *    (`Oil King`, `Cherry MX Blue`, `Holy Panda`), Auto-Type demo, and floating 3D typing HUD.
 *  - `isaac-mason.github.io/lively-crossing`: High-key sunlit chartreuse-to-teal painterly
 *    billowy tree canopies, cool sky-lifted shadows, and 4,800 GPU-instanced wind-rippling
 *    meadow grass blades & wildflowers.
 *  - `john-and-patricias-comfort-site`: Warm golden-hour oak desk bathed in live wind-drifting
 *    dappled leaf-gobo shadows, fluttering 3D woodland butterflies, and cozy night fireflies.
 *  - `akella.github.io/codevember-2026/12`: Vivid cobalt-to-azure sky, 3-tone painterly
 *    cumulonimbus clouds, breathing radial sunburst, soaring white herons, and sparkling
 *    sun-glitter woodland lake vista.
 */

const DESK_RADIUS = 14.2;
export const MILLENNIUM_SCENE_GLB_URL =
  "/assets/wilderness/millennium_dreamcore_scene.glb?v=2004meadow6";
export const MONITOR_SCREEN_W = 0.60;
export const MONITOR_SCREEN_H = 0.479;
export const MONITOR_SCREEN_Y = 0.4554;
export const MONITOR_SCREEN_Z = -0.1480;
export const MONITOR_TILT_X = -3.28 * (Math.PI / 180);

export function hillHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  if (r <= DESK_RADIUS + 0.6) return 0;
  const rim = smooth(DESK_RADIUS + 0.6, DESK_RADIUS + 4.5, r);
  return (
    rim *
    (0.35 + Math.sin(x * 0.25 + 0.4) * 0.18 + Math.cos(z * 0.25 - 0.3) * 0.18)
  );
}

export interface WildernessInteractionNotice {
  zh: string;
  en: string;
}

export type MechSwitchProfile = "oilking" | "mxblue" | "holypanda";
export type MechKeyKind = "alpha" | "mod" | "space" | "enter";

export type SaoSfxCue =
  | { type: "slash"; step: number; heavy?: boolean }
  | { type: "skill"; index: number }
  | { type: "hit"; critical?: boolean }
  | { type: "parry" }
  | { type: "shatter"; boss?: boolean }
  | { type: "dodge" }
  | { type: "playerHit" }
  | { type: "slam" }
  | { type: "bossWarn" }
  | { type: "enrage" }
  | { type: "heal" }
  | { type: "overdrive" }
  | { type: "temper" }
  | { type: "clear" }
  | { type: "tap" }
  | {
      type: "mechKey";
      profile: MechSwitchProfile;
      keyKind: MechKeyKind;
      up: boolean;
      seed: number;
    }
  | {
      type: "mechStroke";
      code: string;
      char: string;
      label: string;
      source: "physical" | "virtual3d" | "auto";
      inNativeInput: boolean;
      profile: MechSwitchProfile;
      colorwayIdx: number;
    }
  | {
      type: "mechConfig";
      profile: MechSwitchProfile;
      colorwayIdx: number;
      autoTyping: boolean;
    };

export interface FloatingDamageProjection {
  id: number;
  x: number;
  y: number;
  value: string;
  kind: "normal" | "crit" | "skill" | "parry" | "player" | "heal";
  alpha: number;
}

export interface MillenniumScreenProjection {
  left: number;
  top: number;
  width: number;
  height: number;
  powerOn: boolean;
  crtFilter: boolean;
  nightMode: boolean;
  bloomBoost: number;
  viewMode: "focus" | "balanced" | "desk";
  camX: number;
  camY: number;
  camZ: number;
  camQuat: [number, number, number, number];
  camFov: number;
  screenWorldW: number;
  screenWorldH: number;
  screenWorldY: number;
  screenWorldZ: number;
  screenTiltX: number;
}

export interface SaoGameSnapshot {
  floor: number;
  wave: number;
  maxWaves: number;
  playerLevel: number;
  playerHp: number;
  playerMaxHp: number;
  playerSp: number;
  playerMaxSp: number;
  playerAtk: number;
  weaponLevel: number;
  temperCost: number;
  healCrystals: number;
  maxHealCrystals: number;
  crystalCost: number;
  overdrive: number;
  overdriveActive: boolean;
  combo: number;
  comboTimer: number;
  scoreCol: number;
  scoreExp: number;
  skillCooldowns: [number, number, number, number];
  skillMaxCooldowns: [number, number, number, number];
  skillSpCosts: [number, number, number, number];
  dodgeCooldown: number;
  activeSkillName: { zh: string; en: string; slot: number } | null;
  targetEnemy: {
    nameZh: string;
    nameEn: string;
    hp: number;
    maxHp: number;
    bars: number;
    isBoss: boolean;
    enraged: boolean;
    staggered: boolean;
    screenX: number;
    screenY: number;
    onScreen: boolean;
  } | null;
  phase: "combat" | "wave_transition" | "victory" | "defeated";
  banner: { zh: string; en: string; subZh: string; subEn: string } | null;
  damages: FloatingDamageProjection[];
  millennium?: MillenniumScreenProjection;
}

// ============================================================================
// High-Key Luminous ACES + Cool Sky-Bounce Shadow Color Grading Composer
// ============================================================================

const POST_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const BLOOM_PREFILTER_FRAG = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec2 uTexelSize;
  uniform float uThreshold;
  varying vec2 vUv;

  vec3 sanitizeHdr(vec3 c) {
    return vec3(
      (c.r >= 0.0 && c.r < 50000.0) ? c.r : 0.0,
      (c.g >= 0.0 && c.g < 50000.0) ? c.g : 0.0,
      (c.b >= 0.0 && c.b < 50000.0) ? c.b : 0.0
    );
  }

  void main() {
    vec4 a = texture2D(tDiffuse, vUv + uTexelSize * vec2(-1.0, -1.0));
    vec4 b = texture2D(tDiffuse, vUv + uTexelSize * vec2( 1.0, -1.0));
    vec4 c = texture2D(tDiffuse, vUv + uTexelSize * vec2(-1.0,  1.0));
    vec4 d = texture2D(tDiffuse, vUv + uTexelSize * vec2( 1.0,  1.0));
    vec3 col = (
      sanitizeHdr(a.rgb) * clamp(a.a, 0.0, 1.0) +
      sanitizeHdr(b.rgb) * clamp(b.a, 0.0, 1.0) +
      sanitizeHdr(c.rgb) * clamp(c.a, 0.0, 1.0) +
      sanitizeHdr(d.rgb) * clamp(d.a, 0.0, 1.0)
    ) * 0.25;
    float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
    float knee = smoothstep(uThreshold - 0.18, uThreshold + 0.38, lum);
    gl_FragColor = vec4(min(col * knee, vec3(4.2)), 1.0);
  }
`;

const BLOOM_BLUR_FRAG = /* glsl */ `
  uniform sampler2D tDiffuse;
  uniform vec2 uTexelSize;
  uniform float uRadius;
  varying vec2 vUv;
  void main() {
    vec2 o = uTexelSize * uRadius;
    vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.28;
    sum += texture2D(tDiffuse, vUv + vec2( o.x,  o.y)).rgb * 0.18;
    sum += texture2D(tDiffuse, vUv + vec2(-o.x,  o.y)).rgb * 0.18;
    sum += texture2D(tDiffuse, vUv + vec2( o.x, -o.y)).rgb * 0.18;
    sum += texture2D(tDiffuse, vUv + vec2(-o.x, -o.y)).rgb * 0.18;
    gl_FragColor = vec4(sum, 1.0);
  }
`;

const COMPOSITE_FRAG = /* glsl */ `
  uniform sampler2D tScene;
  uniform sampler2D tBloom;
  uniform float uBloomStrength;
  uniform float uExposure;
  uniform float uCrtMode;
  uniform float uPortalVeil;
  uniform float uTime;
  uniform vec2 uResolution;
  varying vec2 vUv;

  vec3 acesFilm(vec3 x) {
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  }

  vec3 sanitizeHdr(vec3 c) {
    return vec3(
      (c.r >= 0.0 && c.r < 50000.0) ? c.r : 0.0,
      (c.g >= 0.0 && c.g < 50000.0) ? c.g : 0.0,
      (c.b >= 0.0 && c.b < 50000.0) ? c.b : 0.0
    );
  }

  void main() {
    vec2 uv = vUv;
    vec4 centerSample = texture2D(tScene, uv);
    centerSample.rgb = sanitizeHdr(centerSample.rgb);
    float alpha = clamp(centerSample.a, 0.0, 1.0);
    float veil = clamp(uPortalVeil, 0.0, 1.0);
    if (alpha <= 0.001 && veil <= 0.001) {
      gl_FragColor = vec4(0.0, 0.0, 0.0, 0.0);
      return;
    }

    vec2 dir = uv - vec2(0.5);
    float abStrength = 0.00022 + 0.0018 * uCrtMode;
    float off = abStrength * (0.18 + length(dir) * 1.10);
    vec4 sPlus = texture2D(tScene, uv + dir * off);
    vec4 sMinus = texture2D(tScene, uv - dir * off);
    sPlus.rgb = sanitizeHdr(sPlus.rgb);
    sMinus.rgb = sanitizeHdr(sMinus.rgb);
    // Disable radial chromatic offset across the 3D silver-bezel-to-LCD hole-punch alpha boundary!
    float interiorMask = step(0.99, min(alpha, min(sPlus.a, sMinus.a)));
    vec3 unpremultCenter = alpha > 0.001 ? (centerSample.rgb / alpha) : vec3(0.0);
    vec3 hdr = mix(unpremultCenter, vec3(sPlus.r, centerSample.g, sMinus.b), interiorMask);

    vec3 bloom = texture2D(tBloom, uv).rgb;
    vec3 col = (hdr + bloom * uBloomStrength) * uExposure;
    col = acesFilm(col);

    // True Photographic Contrast: preserve deep natural bark, oak-pore & grass-thatch black levels without artificial blue fog lift!
    if (uCrtMode > 0.01) {
      float scan = sin(uv.y * uResolution.y * 1.15 + uTime * 3.0) * 0.5 + 0.5;
      col *= 1.0 - 0.07 * uCrtMode * scan;
    }

    vec2 d = uv - vec2(0.5);
    float vig = 1.0 - dot(d, d) * 0.16;
    col *= clamp(vig, 0.86, 1.0);

    float grainSeed = dot(floor(uv * uResolution), vec2(12.9898, 78.233));
    float filmGrain = fract(sin(grainSeed) * 43758.5453) - 0.5;
    col += filmGrain * 0.003;

    col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
    col = mix(col, vec3(0.95, 0.97, 0.99), veil);
    float outAlpha = mix(alpha, 1.0, veil);
    gl_FragColor = vec4(col * outAlpha, outAlpha);
  }
`;

class WoodlandPostComposer {
  sceneTarget: THREE.WebGLRenderTarget;
  bloomA: THREE.WebGLRenderTarget;
  bloomB: THREE.WebGLRenderTarget;
  quadScene = new THREE.Scene();
  quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quadMesh: THREE.Mesh;
  prefilterMat: THREE.ShaderMaterial;
  blurMat: THREE.ShaderMaterial;
  compositeMat: THREE.ShaderMaterial;

  constructor(maxSamples = 4) {
    const samples = Math.min(4, Math.max(0, maxSamples));
    this.sceneTarget = new THREE.WebGLRenderTarget(16, 16, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      samples,
      depthBuffer: true,
    });
    this.bloomA = new THREE.WebGLRenderTarget(8, 8, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    });
    this.bloomB = new THREE.WebGLRenderTarget(8, 8, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    });

    this.prefilterMat = new THREE.ShaderMaterial({
      vertexShader: POST_VERT,
      fragmentShader: BLOOM_PREFILTER_FRAG,
      uniforms: {
        tDiffuse: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / 16, 1 / 16) },
        uThreshold: { value: 1.08 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.blurMat = new THREE.ShaderMaterial({
      vertexShader: POST_VERT,
      fragmentShader: BLOOM_BLUR_FRAG,
      uniforms: {
        tDiffuse: { value: null },
        uTexelSize: { value: new THREE.Vector2(1 / 8, 1 / 8) },
        uRadius: { value: 1.5 },
      },
      depthTest: false,
      depthWrite: false,
    });

    this.compositeMat = new THREE.ShaderMaterial({
      vertexShader: POST_VERT,
      fragmentShader: COMPOSITE_FRAG,
      uniforms: {
        tScene: { value: null },
        tBloom: { value: null },
        uBloomStrength: { value: 0.16 },
        uExposure: { value: 1.06 },
        uCrtMode: { value: 0 },
        uPortalVeil: { value: 0 },
        uTime: { value: 0 },
        uResolution: { value: new THREE.Vector2(1280, 720) },
      },
      depthTest: false,
      depthWrite: false,
    });

    const geo = new THREE.BufferGeometry();
    geo.setAttribute(
      "position",
      new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
    );
    geo.setAttribute(
      "uv",
      new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2),
    );
    this.quadMesh = new THREE.Mesh(geo, this.prefilterMat);
    this.quadMesh.frustumCulled = false;
    this.quadScene.add(this.quadMesh);
  }

  resize(width: number, height: number, dpr: number): void {
    const pw = Math.max(16, Math.round(width * dpr));
    const ph = Math.max(16, Math.round(height * dpr));
    this.sceneTarget.setSize(pw, ph);
    const bw = Math.max(8, Math.round(pw * 0.35));
    const bh = Math.max(8, Math.round(ph * 0.35));
    this.bloomA.setSize(bw, bh);
    this.bloomB.setSize(bw, bh);
    this.prefilterMat.uniforms.uTexelSize.value.set(1 / pw, 1 / ph);
    this.blurMat.uniforms.uTexelSize.value.set(1 / bw, 1 / bh);
    this.compositeMat.uniforms.uResolution.value.set(pw, ph);
  }

  render(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    time: number,
    portalVeil: number,
    bloomBoost: number,
    crtMode: number,
    nightMode: boolean,
  ): void {
    const prevTarget = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;
    renderer.autoClear = true;

    renderer.setRenderTarget(this.sceneTarget);
    renderer.render(scene, camera);

    this.quadMesh.material = this.prefilterMat;
    this.prefilterMat.uniforms.tDiffuse.value = this.sceneTarget.texture;
    renderer.setRenderTarget(this.bloomA);
    renderer.render(this.quadScene, this.quadCam);

    this.quadMesh.material = this.blurMat;
    this.blurMat.uniforms.tDiffuse.value = this.bloomA.texture;
    this.blurMat.uniforms.uRadius.value = 1.75;
    renderer.setRenderTarget(this.bloomB);
    renderer.render(this.quadScene, this.quadCam);

    this.blurMat.uniforms.tDiffuse.value = this.bloomB.texture;
    this.blurMat.uniforms.uRadius.value = 3.4;
    renderer.setRenderTarget(this.bloomA);
    renderer.render(this.quadScene, this.quadCam);

    this.quadMesh.material = this.compositeMat;
    this.compositeMat.uniforms.tScene.value = this.sceneTarget.texture;
    this.compositeMat.uniforms.tBloom.value = this.bloomA.texture;
    this.compositeMat.uniforms.uBloomStrength.value =
      (nightMode ? 0.28 : 0.16) + bloomBoost * 0.22;
    this.compositeMat.uniforms.uExposure.value = nightMode ? 0.98 : 1.06;
    this.compositeMat.uniforms.uCrtMode.value = crtMode;
    this.compositeMat.uniforms.uPortalVeil.value = portalVeil;
    this.compositeMat.uniforms.uTime.value = time;
    renderer.setRenderTarget(null);
    renderer.render(this.quadScene, this.quadCam);

    renderer.setRenderTarget(prevTarget);
    renderer.autoClear = prevAutoClear;
  }

  dispose(): void {
    this.sceneTarget.dispose();
    this.bloomA.dispose();
    this.bloomB.dispose();
    this.quadMesh.geometry.dispose();
    this.prefilterMat.dispose();
    this.blurMat.dispose();
    this.compositeMat.dispose();
  }
}

// ============================================================================
// Shaders: Akella × Lively-Crossing Sky/Clouds/Valley, Comfort-Site Animated
//          Leaf-Gobo Ground, Wind-Rippling Meadow Grass, and Sun-Glitter Lake!
// ============================================================================

const WOODLAND_SKY_VALLEY_GLSL = /* glsl */ `
  const float PI = 3.14159265359;

  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbmCloud(vec2 p) {
    float s = 0.0;
    float a = 0.54;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 5; i++) {
      s += a * vnoise(p);
      p = rot * p * 2.05 + vec2(5.7, 2.9);
      a *= 0.50;
    }
    return s;
  }

  // Native-4K Physical Rayleigh + Mie Atmospheric Summer Sky & 3D Perspective-Projected Cloud Layers
  // (100% analytic & infinite-DPI — ZERO stretched 2D equirectangular background photo!)
  vec3 evalLuminousSkyAndValley(vec3 rawDir, float time, float nightAmt, vec3 fogColor) {
    vec3 dir = normalize(rawDir);
    float y = dir.y;
    float az = atan(dir.z, dir.x);
    vec3 sunDir = normalize(vec3(0.7219, 0.4523, -0.5237));
    float sunCos = clamp(dot(dir, sunDir), 0.0, 1.0);

    // 1. Physical Afternoon Rayleigh + Mie Sky Gradient calibrated to clear summer daylight
    // (camera top ray is y ~ 0.13..0.22, so horizon haze stays tight to y < 0.045 while upper sky opens into rich cerulean!)
    float zenithT = pow(clamp(y * 3.4, 0.0, 1.0), 0.62);
    float horizonHaze = exp(-max(0.0, y) * 20.0);
    vec3 dayZenith  = vec3(0.048, 0.158, 0.445);
    vec3 dayMidSky  = vec3(0.135, 0.318, 0.625);
    vec3 dayHorizon = vec3(0.435, 0.578, 0.722);

    vec3 daySky = mix(dayMidSky, dayZenith, smoothstep(0.08, 0.92, zenithT));
    daySky = mix(daySky, dayHorizon, horizonHaze);

    // Warm forward Mie solar aureole & crisp soft solar disc (+26.9 deg upper-right afternoon sun)
    float mieWide = pow(sunCos, 5.0) * 0.14 * (0.40 + 0.60 * horizonHaze);
    float mieCore = pow(sunCos, 34.0) * 0.30;
    float sunDisc = smoothstep(0.9991, 0.99982, sunCos) * 2.35;
    daySky += vec3(0.96, 0.88, 0.70) * mieWide + vec3(1.05, 0.97, 0.82) * (mieCore + sunDisc);

    // 2. Two-Altitude 3D Perspective-Projected Summer Clouds (Cirrus Mares'-Tails + Fair-Weather Cumulus Humilis)
    if (y > 0.003) {
      // Layer A: High-altitude (8km) wind-sheared ice-crystal cirrus wisps
      vec2 cirrusPlane = dir.xz / (y + 0.11);
      vec2 cWind = vec2(time * 0.0055, -time * 0.0035);
      float cWarp = fbmCloud(cirrusPlane * 0.30 + cWind);
      vec2 cAniso = vec2(cirrusPlane.x * 0.52 + cirrusPlane.y * 0.24, cirrusPlane.y * 1.55 - cirrusPlane.x * 0.32);
      float cirrusF = fbmCloud(cAniso + vec2(cWarp * 0.85, -cWarp * 0.45) + cWind * 1.4);
      float cirrusAlpha = smoothstep(0.54, 0.84, cirrusF) * smoothstep(0.012, 0.09, y) * 0.30;
      vec3 cirrusCol = mix(vec3(0.90, 0.95, 1.00), vec3(1.06, 1.01, 0.93), pow(sunCos, 3.0));
      daySky = mix(daySky, cirrusCol, cirrusAlpha);

      // Layer B: Lower-troposphere (1.9km) fair-weather summer cumulus banks foreshortened toward the horizon
      vec2 cumPlane = dir.xz / (y + 0.052);
      vec2 mWind = vec2(time * 0.010, -time * 0.0070);
      float warp = fbmCloud(cumPlane * 0.17 + mWind * 0.7);
      float baseD = fbmCloud(cumPlane * 0.31 + vec2(warp * 0.62, -warp * 0.48) + mWind);
      float detailD = fbmCloud(cumPlane * 0.86 - mWind * 1.3 + warp * 0.4);
      float cloudField = baseD * 0.74 + detailD * 0.26;

      // Sculpt distinct fair-weather summer cumulus puffs visible right in the upper 28% sky band (y = 0.015..0.18)!
      float horizonGather = mix(0.55, 0.47, smoothstep(0.18, 0.02, y));
      float cloudDensity = smoothstep(horizonGather, horizonGather + 0.21, cloudField);
      float cloudMask = cloudDensity * smoothstep(0.005, 0.038, y) * (1.0 - smoothstep(0.36, 0.78, y) * 0.55);

      // Internal Beer-Lambert cloud self-shadowing along sun vector + silver-lining Mie rim
      vec2 sunStep = sunDir.xz * 0.085;
      float litSample = fbmCloud((cumPlane + sunStep) * 0.31 + vec2(warp * 0.62, -warp * 0.48) + mWind);
      float topLight = clamp(0.56 + (cloudField - litSample) * 2.5 + y * 0.85, 0.0, 1.0);
      vec3 cloudShade = mix(vec3(0.34, 0.45, 0.60), dayHorizon * 0.96, horizonHaze * 0.50);
      vec3 cloudBright = mix(vec3(0.98, 0.99, 1.00), vec3(1.10, 1.04, 0.94), pow(sunCos, 2.2));
      vec3 cumCol = mix(cloudShade, cloudBright, smoothstep(0.14, 0.86, topLight));
      cumCol = mix(dayHorizon, cumCol, smoothstep(0.003, 0.045, y));
      daySky = mix(daySky, cumCol, cloudMask * 0.88);
    } else {
      // Natural warm-olive meadow ground bounce hemisphere below horizon (feeds PMREM PBR reflections!)
      vec3 groundBounce = mix(dayHorizon, vec3(0.135, 0.198, 0.062), smoothstep(0.004, -0.14, y));
      daySky = groundBounce;
    }

    if (nightAmt <= 0.001) {
      return daySky;
    }

    // 3. Nocturnal Starry Midnight Dome & Lunar Halo
    vec3 nightSky = mix(
      vec3(0.022, 0.048, 0.092),
      vec3(0.004, 0.011, 0.032),
      smoothstep(0.0, 0.46, max(0.0, y))
    );
    if (y > 0.035) {
      vec2 suv = vec2(az * 30.0, y * 54.0);
      float st = hash21(floor(suv));
      if (st > 0.986) {
        float tw = 0.55 + 0.45 * sin(time * 2.4 + st * 90.0);
        nightSky += vec3(0.72, 0.84, 1.0) * tw * smoothstep(0.035, 0.20, y) * 0.85;
      }
    } else {
      nightSky = mix(nightSky, vec3(0.006, 0.014, 0.024), smoothstep(0.02, -0.12, y));
    }
    vec3 moonDir = normalize(vec3(0.7219, 0.36, -0.5237));
    float moonCos = max(0.0, dot(dir, moonDir));
    float moonDisc = smoothstep(0.99915, 0.99955, moonCos);
    float moonHalo = pow(max(1e-4, moonCos), 24.0) * 0.30 + pow(max(1e-4, moonCos), 6.5) * 0.075;
    nightSky += vec3(0.88, 0.93, 1.02) * moonDisc * 1.35 + vec3(0.14, 0.26, 0.44) * moonHalo;

    return mix(daySky, nightSky, nightAmt);
  }

  // Soft Rolling Cumulus Cloud-Shadow Drift across the Open Summer Countryside
  float evalCanopyGobo(vec2 worldXZ, float time) {
    vec2 w1 = worldXZ * 0.045 + vec2(time * 0.014, -time * 0.010);
    vec2 w2 = worldXZ * 0.130 - vec2(time * 0.020, time * 0.015);
    float g = vnoise(w1) * 0.68 + vnoise(w2) * 0.32;
    return smoothstep(0.24, 0.76, g);
  }

  // Winding Double-Track Country Farm Lane sweeping diagonally across the gentle left-mid pasture
  float evalCountryLaneRutMask(vec2 worldXZ) {
    float zForward = -worldXZ.y;
    if (zForward < 7.5 || zForward > 68.0) return 0.0;
    float s = zForward - 7.5;
    float laneCenter = -6.2 - 3.6 * sin(s * 0.075) - s * 0.42;
    float dCenter = (worldXZ.x - laneCenter) * 0.91;
    float rutL = 1.0 - smoothstep(0.12, 0.42, abs(dCenter + 0.52));
    float rutR = 1.0 - smoothstep(0.12, 0.42, abs(dCenter - 0.52));
    float endFade = smoothstep(7.5, 11.5, zForward) * (1.0 - smoothstep(50.0, 66.0, zForward));
    return clamp(max(rutL, rutR) * endFade, 0.0, 1.0);
  }

  // Shared Multi-Scale 3D Pasture Hillside & Under-Turf Shader (Zero 2D Photo Projection!)
  // Evaluated identically on both the near clearing sheet and the 106m 3D rolling countryside hills!
  vec3 evalSharedPastureTurf(
    vec3 worldPos,
    vec3 normalW,
    float time,
    float nightAmt,
    vec3 fogColor,
    sampler2D windTex
  ) {
    vec2 xz = worldPos.xz;
    float distCam = length(worldPos - cameraPosition);

    // Distance mip-fade on high-frequency turf noise eliminates sub-pixel horizon shimmer!
    float detailKeep = 1.0 - smoothstep(22.0, 68.0, distCam);
    float macroSwath = texture2D(windTex, xz * 0.018).r;
    float patchN     = vnoise(xz * 0.28) * 0.65 + texture2D(windTex, xz * 0.065 + vec2(0.31, 0.17)).r * 0.35;
    float midClump   = vnoise(xz * 1.35);
    float microTurf  = mix(0.5, vnoise(xz * 5.2) * 0.6 + vnoise(xz * 13.5) * 0.4, detailKeep);

    // Anisotropic wind-combed pasture grain across distant hillsides
    vec2 windDir = normalize(vec2(0.80, -0.60));
    vec2 windOrtho = vec2(-windDir.y, windDir.x);
    float combedStreak = vnoise(vec2(dot(xz, windDir) * 0.35, dot(xz, windOrtho) * 1.85));

    vec3 humusLoam   = vec3(0.045, 0.048, 0.019);
    vec3 lushClover  = vec3(0.056, 0.118, 0.027);
    vec3 oliveRye    = vec3(0.118, 0.192, 0.046);
    vec3 sunFescue   = vec3(0.188, 0.262, 0.068);
    vec3 goldenStraw = vec3(0.285, 0.246, 0.104);

    vec3 albedo = mix(lushClover, oliveRye, smoothstep(0.22, 0.72, patchN));
    albedo = mix(albedo, sunFescue, smoothstep(0.42, 0.86, macroSwath * 0.6 + combedStreak * 0.4) * 0.75);
    float strawSwath = smoothstep(0.54, 0.86, macroSwath * 0.58 + patchN * 0.42);
    albedo = mix(albedo, goldenStraw, strawSwath * 0.56);
    albedo = mix(humusLoam, albedo, smoothstep(0.14, 0.54, microTurf * 0.55 + midClump * 0.45));

    // Sun-baked chalk-ochre & sandy loam along the winding double-track country farm lane
    float rutMask = evalCountryLaneRutMask(xz);
    if (rutMask > 0.005) {
      vec3 chalkLoam = mix(vec3(0.215, 0.186, 0.124), vec3(0.295, 0.260, 0.182), midClump);
      albedo = mix(albedo, chalkLoam, rutMask * 0.78);
    }

    // Synchronized traveling wind-wave normal tilt & golden sun-sheen ripples across 12m..104m hills!
    float macroWave = texture2D(windTex, xz * 0.048 - windDir * time * 0.095).r;
    float midGust   = texture2D(windTex, xz * 0.135 - windDir * time * 0.185 + vec2(0.37, 0.19)).r;
    float gust = (macroWave - 0.36) * 0.78 + (midGust - 0.42) * 0.48;

    vec3 N = normalize(normalW + vec3(-windDir.x * gust * 0.22, 0.0, -windDir.y * gust * 0.22) * (1.0 - rutMask * 0.8));
    vec3 V = normalize(cameraPosition - worldPos);
    vec3 L = normalize(vec3(0.7219, 0.4523, -0.5237));

    float gobo = evalCanopyGobo(xz, time);
    float sunVis = mix(0.70, 1.12, gobo);
    float ndl = clamp(dot(N, L) * 0.72 + 0.28, 0.0, 1.0);
    vec3 sunRad = vec3(1.48, 1.40, 1.20) * ndl * sunVis;
    vec3 skyAmb = mix(vec3(0.16, 0.21, 0.13), vec3(0.25, 0.38, 0.52), clamp(N.y * 0.5 + 0.5, 0.0, 1.0));

    // Distant wind-wave waxy grass-stalk sheen + backlit chlorophyll scatter on hillside crests
    vec3 H = normalize(L + V + vec3(0.0, 1e-4, 0.0));
    float waveSheen = pow(max(1e-4, dot(N, H)), 18.0) * clamp(gust * 0.9 + 0.35, 0.0, 1.0) * sunVis * (1.0 - rutMask);
    float backCrest = pow(max(1e-4, dot(V, -L)), 2.6) * smoothstep(0.15, 0.85, 1.0 - N.y) * sunVis;
    vec3 dayCol = albedo * (sunRad + skyAmb) + vec3(0.16, 0.15, 0.10) * waveSheen + albedo * vec3(0.85, 0.92, 0.32) * backCrest;

    // Moonlit nocturnal hillsides + warm right-desk lamp pool near the deck
    vec3 moonL = normalize(vec3(0.7219, 0.36, -0.5237));
    float moonNdl = clamp(dot(N, moonL) * 0.60 + 0.40, 0.0, 1.0);
    vec3 nightCol = albedo * vec3(0.052, 0.098, 0.155) * moonNdl;
    float dLamp = length(worldPos - vec3(0.63, 0.44, -0.43));
    nightCol += albedo * vec3(1.58, 0.94, 0.42) * (0.95 / (1.0 + dLamp * dLamp * 1.55));

    vec3 col = mix(dayCol, nightCol, nightAmt);

    // Physical Rayleigh + Mie Aerial Perspective across 14m..106m 3D countryside ridges
    float hazeDist = max(0.0, distCam - 8.0);
    float aerialF = 1.0 - exp(-pow(hazeDist * 0.0108, 1.32));
    float sunForward = pow(max(1e-4, dot(-V, L)), 3.0) * (1.0 - nightAmt);
    vec3 aerialCol = mix(fogColor, fogColor * vec3(1.12, 1.06, 0.95), sunForward * 0.45);
    return mix(col, aerialCol, clamp(aerialF, 0.0, 0.76));
  }
`;

const SKY_DOME_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(wp.xyz - cameraPosition);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_DOME_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uNight;
  uniform vec3 uFogColor;
  varying vec3 vWorldDir;

  ${WOODLAND_SKY_VALLEY_GLSL}

  void main() {
    vec3 col = evalLuminousSkyAndValley(vWorldDir, uTime, uNight, uFogColor);
    gl_FragColor = vec4(col, 1.0);
  }
`;

const FOREST_GROUND_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    // Exact inverse-transpose world normal under KHR_mesh_quantization non-uniform scale!
    vec3 mc0 = modelMatrix[0].xyz;
    vec3 mc1 = modelMatrix[1].xyz;
    vec3 mc2 = modelMatrix[2].xyz;
    vNormalW = normalize(
      mc0 * (normal.x / max(1e-8, dot(mc0, mc0))) +
      mc1 * (normal.y / max(1e-8, dot(mc1, mc1))) +
      mc2 * (normal.z / max(1e-8, dot(mc2, mc2)))
    );
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FOREST_GROUND_FRAG = /* glsl */ `
  uniform sampler2D tBaked;
  uniform sampler2D tWindNoise;
  uniform vec3 uBakeTint;
  uniform float uTime;
  uniform float uNight;
  uniform float uIsTerrain;
  uniform vec3 uFogColor;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;

  ${WOODLAND_SKY_VALLEY_GLSL}

  void main() {
    vec3 bakedSrgb = texture2D(tBaked, vUv).rgb;
    vec3 bakedLin = pow(max(bakedSrgb, vec3(0.0)), vec3(2.2)) * uBakeTint;

    float rad = length(vWorldPos.xz);

    // Robust normal: KHR_materials_unlit terrain primitives omit vertex normals, so fall back to exact dFdx/dFdy geometric normal!
    vec3 geoN = normalize(cross(dFdx(vWorldPos), dFdy(vWorldPos)));
    if (geoN.y < 0.0) geoN = -geoN;
    float normLen = dot(vNormalW, vNormalW);
    vec3 effN = normLen > 0.10 ? normalize(vNormalW) : geoN;
    if (effN.y < 0.0 && uIsTerrain > 0.5) effN = -effN;
    float absNy = abs(effN.y);

    // Keep central cedar deck (rad < 2.1) and the two rail-fence top rails (rad < 6.7, y > -0.52) 100% baked wood!
    float fenceKeepMask = 1.0 - (1.0 - smoothstep(6.6, 7.2, rad)) * smoothstep(-0.56, -0.49, vWorldPos.y);
    float terrainSheetMask = uIsTerrain
      * smoothstep(0.75, 0.90, absNy)
      * fenceKeepMask;

    // Hand off seamlessly at rad = 9.8m to the continuous 106m 3D CountrysideHillsMesh (which starts tucked underneath at rad = 8.4m)!
    if (rad > 9.8 && terrainSheetMask > 0.5) {
      discard;
    }

    float outerMeadow = smoothstep(1.52, 2.35, rad) * terrainSheetMask;
    vec3 liveMeadow = evalSharedPastureTurf(vWorldPos, vec3(0.0, 1.0, 0.0), uTime, uNight, uFogColor, tWindNoise);

    float gobo = evalCanopyGobo(vWorldPos.xz, uTime);
    float deckDapple = mix(0.92, 1.06, gobo);
    vec3 litDeckAndRocks = bakedLin * mix(deckDapple, 1.0, uNight * 0.85);
    vec3 lampPos = vec3(0.63, 0.44, -0.43);
    float dLamp = length(vWorldPos - lampPos);
    float lampGlow = uNight * 1.18 / (1.0 + dLamp * dLamp * 2.4);
    litDeckAndRocks += bakedLin * vec3(1.58, 0.94, 0.44) * lampGlow;

    vec3 woodAndSoil = mix(litDeckAndRocks * 0.32 + liveMeadow * 0.72, liveMeadow, smoothstep(1.9, 3.4, rad));
    vec3 col = mix(litDeckAndRocks, woodAndSoil, outerMeadow);
    gl_FragColor = vec4(col, 1.0);
  }
`;

const COUNTRYSIDE_HILL_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vNormalW = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const COUNTRYSIDE_HILL_FRAG = /* glsl */ `
  uniform sampler2D tWindNoise;
  uniform float uTime;
  uniform float uNight;
  uniform vec3 uFogColor;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;

  ${WOODLAND_SKY_VALLEY_GLSL}

  void main() {
    vec3 col = evalSharedPastureTurf(vWorldPos, normalize(vNormalW), uTime, uNight, uFogColor, tWindNoise);
    gl_FragColor = vec4(col, 1.0);
  }
`;

// Photorealistic Two-Tier 414,000-Blade V-Keeled PBR Anisotropic Wind-Wave Meadow & Hillside Grass Engine!
const GRASS_VERT = /* glsl */ `
  attribute float aBladeSeed;
  uniform float uTime;
  uniform sampler2D tWindNoise;
  uniform float uFadeInStart;
  uniform float uFadeInEnd;
  uniform float uFadeOutStart;
  uniform float uFadeOutEnd;
  uniform float uMaxWidthBoost;
  varying float vHeightFrac;
  varying float vCrossU;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  varying float vClumpSeed;
  varying float vBladeSeed;
  varying float vWindLean;

  void main() {
    vCrossU = uv.x;
    vHeightFrac = clamp(uv.y, 0.0, 1.0);
    vBladeSeed = aBladeSeed;

    vec4 instOrigin = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    vClumpSeed = fract(sin(dot(instOrigin.xz, vec2(12.9898, 78.233))) * 43758.5453);

    float radOrigin = length(instOrigin.xz);
    float fadeIn = uFadeInEnd > 0.0 ? smoothstep(uFadeInStart, uFadeInEnd, radOrigin) : 1.0;
    float fadeOut = 1.0 - smoothstep(uFadeOutStart, uFadeOutEnd, radOrigin);
    float horizonTaper = fadeIn * fadeOut;
    float widthVanish = smoothstep(0.01, 0.22, horizonTaper);

    // Distance anti-aliasing width boost closes mid-to-far hillside gaps & eliminates sub-pixel shimmer out to 46m!
    float distCam = length(instOrigin.xyz - cameraPosition);
    float widthBoost = (1.0 + smoothstep(4.2, 34.0, distCam) * uMaxWidthBoost) * widthVanish;
    vec3 pos = position;
    pos.x *= mix(widthVanish, widthBoost, 0.74);
    pos.z *= mix(widthVanish, widthBoost, 0.74);
    pos.y *= horizonTaper;

    vec4 wp = instanceMatrix * vec4(pos, 1.0);
    vec3 nW = normalize(mat3(instanceMatrix) * normal);

    // Coherent Multi-Octave Advected Perlin Wind Billows rolling across the summer meadow!
    vec2 windDir = normalize(vec2(0.80, -0.60));
    float macroWave = texture2D(tWindNoise, instOrigin.xz * 0.048 - windDir * uTime * 0.095).r;
    float midGust   = texture2D(tWindNoise, instOrigin.xz * 0.135 - windDir * uTime * 0.185 + vec2(0.37, 0.19)).r;
    float flutter   = sin(uTime * 3.4 + instOrigin.x * 3.3 + instOrigin.z * 3.9 + aBladeSeed * 17.0) * 0.07;

    float gust = (macroWave - 0.36) * 0.78 + (midGust - 0.42) * 0.48 + flutter;
    float tallStalkFlex = mix(1.0, 1.32, smoothstep(0.78, 0.96, aBladeSeed));
    float bendProfile = pow(max(1e-4, vHeightFrac), 1.68);
    float leanDist = gust * 0.148 * tallStalkFlex * bendProfile * horizonTaper;

    wp.x += windDir.x * leanDist;
    wp.z += windDir.y * leanDist;
    // Length-preserving vertical arc drop when blades bend in wind gusts
    wp.y -= abs(leanDist) * 0.38 * vHeightFrac;

    // Tilt surface normal toward sky along the wind-bent blade arc so wave crests catch real specular sun & sky sheen!
    nW = normalize(nW + vec3(-windDir.x * gust * 0.35, abs(gust) * 0.55 * vHeightFrac, -windDir.y * gust * 0.35));

    vWindLean = clamp(gust * 0.8 + 0.35, 0.0, 1.0);
    vWorldPos = wp.xyz;
    vNormalW = nW;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const GRASS_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uNight;
  uniform vec3 uFogColor;
  uniform sampler2D tWindNoise;
  varying float vHeightFrac;
  varying float vCrossU;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  varying float vClumpSeed;
  varying float vBladeSeed;
  varying float vWindLean;

  void main() {
    // Clamp MSAA centroid-extrapolated varyings strictly > 0 so pow() NEVER emits NaN in ANGLE D3D11!
    float hFrac = clamp(vHeightFrac, 1e-4, 1.0);
    float crossU = clamp(vCrossU, 0.0, 1.0);

    // Macro pasture patch variation (fresh olive ryegrass swales vs sun-bleached golden wheat/dry-straw streaks in meadow_2!)
    float macroPatch = texture2D(tWindNoise, vWorldPos.xz * 0.065).r;
    float subPatch   = texture2D(tWindNoise, vWorldPos.xz * 0.22 + vec2(0.41, 0.17)).r;
    float dryStrawMask = smoothstep(0.62, 0.90, vBladeSeed * 0.70 + macroPatch * 0.44) * 0.92;
    float lushCloverMask = smoothstep(0.62, 0.88, (1.0 - vBladeSeed) * 0.55 + (1.0 - subPatch) * 0.55);

    // 1. Authentic meadow_2 Botanical Pigments (Linear RGB — natural olive-chlorophyll & warm straw thatch, ZERO cartoon neon!)
    vec3 thatchRoot = vec3(0.030, 0.034, 0.012);
    vec3 oliveMid   = mix(vec3(0.066, 0.134, 0.028), vec3(0.094, 0.165, 0.037), vClumpSeed);
    vec3 oliveTip   = mix(vec3(0.164, 0.252, 0.056), vec3(0.220, 0.308, 0.075), vClumpSeed);

    vec3 lushMid    = vec3(0.046, 0.108, 0.025);
    vec3 lushTip    = vec3(0.122, 0.210, 0.046);

    vec3 strawMid   = vec3(0.188, 0.164, 0.064);
    vec3 strawTip   = vec3(0.375, 0.322, 0.138);

    vec3 midPigment = mix(oliveMid, lushMid, lushCloverMask * 0.55);
    vec3 tipPigment = mix(oliveTip, lushTip, lushCloverMask * 0.55);
    midPigment = mix(midPigment, strawMid, dryStrawMask);
    tipPigment = mix(tipPigment, strawTip, dryStrawMask);

    vec3 albedo = mix(thatchRoot, midPigment, smoothstep(0.0, 0.38, hFrac));
    albedo = mix(albedo, tipPigment, smoothstep(0.32, 1.0, hFrac));

    // Golden summer seed-panicle / wheat-ear tip accent on taller overarching meadow stalks (vBladeSeed > 0.80)
    float panicleMask = smoothstep(0.80, 0.92, vBladeSeed) * smoothstep(0.68, 0.94, hFrac);
    albedo = mix(albedo, vec3(0.415, 0.358, 0.158), panicleMask * 0.68);

    // Subtle central blade rib shading across width vCrossU
    float rib = 1.0 - abs(crossU - 0.5) * 2.0;
    albedo *= 0.90 + 0.14 * rib;

    // 2. Real PBR Cuticle Lighting aligned 1:1 with meadow_2 afternoon sun (+0.7219, +0.4523, -0.5237)!
    vec3 V = normalize(cameraPosition - vWorldPos);
    vec3 N = length(vNormalW) > 1e-4 ? normalize(vNormalW) : vec3(0.0, 1.0, 0.0);
    if (dot(N, V) < 0.0) N = -N;
    vec3 L = normalize(vec3(0.7219, 0.4523, -0.5237));

    float rootAo = mix(0.22, 1.0, smoothstep(0.0, 0.64, hFrac));
    // Soft contact AO tucking grass neatly against the weathered cedar timber deck border
    float deckBox = max(abs(vWorldPos.x + 0.08) - 1.66, abs(vWorldPos.z - 0.32) - 1.15);
    float deckContactAo = mix(0.56, 1.0, smoothstep(0.0, 0.42, deckBox));
    float ao = rootAo * deckContactAo;

    float cloudDrift = texture2D(tWindNoise, vWorldPos.xz * 0.025 + vec2(uTime * 0.006, -uTime * 0.004)).r;
    float sunVis = mix(0.74, 1.10, smoothstep(0.26, 0.74, cloudDrift));

    float ndl = clamp(dot(N, L) * 0.62 + 0.38, 0.0, 1.0);
    vec3 sunRad = vec3(1.52, 1.44, 1.24) * ndl * sunVis;
    vec3 skyAmb = mix(vec3(0.18, 0.24, 0.14), vec3(0.28, 0.42, 0.58), clamp(N.y * 0.5 + 0.5, 0.0, 1.0));

    // Warm Backlit Chlorophyll Subsurface Scattering (SSS) when looking toward the afternoon sun!
    float backSun = pow(max(1e-4, dot(V, -L)), 2.8) * pow(hFrac, 1.15) * sunVis;
    vec3 sssRad = albedo * vec3(1.45, 1.55, 0.52) * backSun;

    // Waxy Cuticle Anisotropic Specular Sun Glint + Grazing Sky Fresnel across rolling wind waves!
    vec3 H = normalize(L + V + vec3(0.0, 1e-4, 0.0));
    float spec = pow(max(1e-4, dot(N, H)), 24.0) * pow(hFrac, 1.35) * (0.30 + 0.70 * vWindLean) * sunVis;
    float fresnel = pow(max(1e-4, 1.0 - clamp(dot(N, V), 0.0, 1.0)), 3.4) * pow(hFrac, 1.2);
    vec3 cuticleSheen = vec3(0.24, 0.23, 0.17) * spec + vec3(0.032, 0.056, 0.088) * fresnel;

    vec3 dayCol = (albedo * (sunRad + skyAmb) + sssRad + cuticleSheen) * ao;

    // 3. Moonlit Nocturnal Pasture + Warm Right-Desk Sage Lamp Illumination Pool at Night!
    vec3 moonL = normalize(vec3(0.7219, 0.36, -0.5237));
    float moonNdl = clamp(dot(N, moonL) * 0.55 + 0.45, 0.0, 1.0);
    vec3 moonH = normalize(moonL + V + vec3(0.0, 1e-4, 0.0));
    float moonSpec = pow(max(1e-4, dot(N, moonH)), 20.0) * pow(hFrac, 1.3) * 0.055;
    vec3 nightCol = (albedo * vec3(0.055, 0.105, 0.165) * moonNdl + vec3(0.014, 0.028, 0.048) * moonSpec) * ao;

    float dLamp = length(vWorldPos - vec3(0.63, 0.44, -0.43));
    float lampPool = 0.95 / (1.0 + dLamp * dLamp * 1.45);
    nightCol += albedo * vec3(1.68, 0.98, 0.42) * lampPool * mix(0.45, 1.0, hFrac);

    vec3 col = mix(dayCol, nightCol, uNight);

    float dist = length(vWorldPos - cameraPosition);
    float hazeDist = max(0.0, dist - 8.0);
    float aerialF = 1.0 - exp(-pow(hazeDist * 0.0108, 1.32));
    float sunForward = pow(max(1e-4, dot(-V, L)), 3.0) * (1.0 - uNight);
    vec3 aerialCol = mix(uFogColor, uFogColor * vec3(1.12, 1.06, 0.95), sunForward * 0.45);
    col = mix(col, aerialCol, clamp(aerialF, 0.0, 0.72));

    gl_FragColor = vec4(col, 1.0);
  }
`;

const COFFEE_STEAM_VERT = /* glsl */ `
  uniform float uTime;
  uniform sampler2D uPerlinTexture;
  varying vec2 vUv;

  vec2 rotate2D(vec2 value, float angle) {
    float s = sin(angle);
    float c = cos(angle);
    return mat2(c, s, -s, c) * value;
  }

  void main() {
    vec3 newPosition = position;
    float twistPerlin = texture2D(uPerlinTexture, vec2(0.5, uv.y * 0.2 - uTime * 0.005)).r;
    newPosition.xz = rotate2D(newPosition.xz, twistPerlin * 10.0);

    vec2 windOffset = vec2(
      texture2D(uPerlinTexture, vec2(0.25, uTime * 0.01)).r - 0.5,
      texture2D(uPerlinTexture, vec2(0.75, uTime * 0.01)).r - 0.5
    );
    newPosition.xz += windOffset * pow(uv.y, 2.0) * 0.55;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(newPosition, 1.0);
    vUv = uv;
  }
`;

const COFFEE_STEAM_FRAG = /* glsl */ `
  uniform float uTime;
  uniform sampler2D uPerlinTexture;
  varying vec2 vUv;

  void main() {
    vec2 smokeUv = vec2(vUv.x * 0.5, vUv.y * 0.3 - uTime * 0.035);
    float smoke = smoothstep(0.38, 1.0, texture2D(uPerlinTexture, smokeUv).r);
    smoke *= smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
    smoke *= smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.36, vUv.y);
    gl_FragColor = vec4(0.95, 0.94, 0.92, smoke * 0.46);
  }
`;

// GPU-Driven Woodland Pollen & Moonlit Bioluminescent Firefly Shader (Zero Per-Frame CPU Buffer Uploads!)
const POLLEN_VERT = /* glsl */ `
  attribute float aSeed;
  uniform float uTime;
  uniform float uNight;
  uniform float uPointScale;
  varying float vTwinkle;

  void main() {
    vec3 p = position;
    float phase = aSeed * 62.8318;
    float riseRate = mix(0.018, 0.008, uNight);
    p.y = -0.58 + mod((p.y + 0.58) + uTime * riseRate + sin(uTime * 1.2 + phase) * 0.025 * uNight, 2.53);
    p.x += sin(uTime * 0.55 + phase) * 0.042;
    p.z += cos(uTime * 0.48 + phase * 0.7) * 0.038;

    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    float worldSize = mix(0.017, 0.032, uNight) * (0.76 + 0.48 * fract(aSeed * 17.3));
    gl_PointSize = clamp(worldSize * uPointScale / max(0.25, -mvPos.z), 1.5, 28.0);
    vTwinkle = mix(0.88, 0.52 + 0.48 * sin(uTime * 2.4 + phase), uNight);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const POLLEN_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vTwinkle;

  void main() {
    vec2 d = gl_PointCoord - vec2(0.5);
    float r = length(d);
    if (r > 0.5) discard;
    float soft = smoothstep(0.5, 0.08, r);
    gl_FragColor = vec4(uColor, soft * uOpacity * vTwinkle);
  }
`;

// ============================================================================
// SwitchLab × Clicks 82-Key 75% Custom CNC 3D Mechanical Keyboard Subsystem
// ============================================================================

interface KeyDef {
  code: string;
  label: string;
  char?: string;
  u: number;
  kind: "alpha" | "mod" | "accent" | "space";
  gapAfter?: number;
}

const KEYBOARD_ROWS: KeyDef[][] = [
  [
    { code: "Escape", label: "ESC", u: 1, kind: "accent", gapAfter: 0.25 },
    { code: "F1", label: "F1", u: 1, kind: "alpha" },
    { code: "F2", label: "F2", u: 1, kind: "alpha" },
    { code: "F3", label: "F3", u: 1, kind: "alpha" },
    { code: "F4", label: "F4", u: 1, kind: "alpha", gapAfter: 0.25 },
    { code: "F5", label: "F5", u: 1, kind: "mod" },
    { code: "F6", label: "F6", u: 1, kind: "mod" },
    { code: "F7", label: "F7", u: 1, kind: "mod" },
    { code: "F8", label: "F8", u: 1, kind: "mod", gapAfter: 0.25 },
    { code: "F9", label: "F9", u: 1, kind: "alpha" },
    { code: "F10", label: "F10", u: 1, kind: "alpha" },
    { code: "F11", label: "F11", u: 1, kind: "alpha" },
    { code: "F12", label: "F12", u: 1, kind: "alpha", gapAfter: 0.25 },
    { code: "Insert", label: "INS", u: 1, kind: "mod" },
    { code: "Delete", label: "DEL", u: 1, kind: "accent" },
  ],
  [
    { code: "Backquote", label: "`", char: "`", u: 1, kind: "mod" },
    { code: "Digit1", label: "1", char: "1", u: 1, kind: "alpha" },
    { code: "Digit2", label: "2", char: "2", u: 1, kind: "alpha" },
    { code: "Digit3", label: "3", char: "3", u: 1, kind: "alpha" },
    { code: "Digit4", label: "4", char: "4", u: 1, kind: "alpha" },
    { code: "Digit5", label: "5", char: "5", u: 1, kind: "alpha" },
    { code: "Digit6", label: "6", char: "6", u: 1, kind: "alpha" },
    { code: "Digit7", label: "7", char: "7", u: 1, kind: "alpha" },
    { code: "Digit8", label: "8", char: "8", u: 1, kind: "alpha" },
    { code: "Digit9", label: "9", char: "9", u: 1, kind: "alpha" },
    { code: "Digit0", label: "0", char: "0", u: 1, kind: "alpha" },
    { code: "Minus", label: "-", char: "-", u: 1, kind: "alpha" },
    { code: "Equal", label: "=", char: "=", u: 1, kind: "alpha" },
    { code: "Backspace", label: "BKSP", u: 2.0, kind: "mod" },
    { code: "Home", label: "HOME", u: 1, kind: "mod" },
  ],
  [
    { code: "Tab", label: "TAB", u: 1.5, kind: "mod" },
    { code: "KeyQ", label: "Q", char: "q", u: 1, kind: "alpha" },
    { code: "KeyW", label: "W", char: "w", u: 1, kind: "alpha" },
    { code: "KeyE", label: "E", char: "e", u: 1, kind: "alpha" },
    { code: "KeyR", label: "R", char: "r", u: 1, kind: "alpha" },
    { code: "KeyT", label: "T", char: "t", u: 1, kind: "alpha" },
    { code: "KeyY", label: "Y", char: "y", u: 1, kind: "alpha" },
    { code: "KeyU", label: "U", char: "u", u: 1, kind: "alpha" },
    { code: "KeyI", label: "I", char: "i", u: 1, kind: "alpha" },
    { code: "KeyO", label: "O", char: "o", u: 1, kind: "alpha" },
    { code: "KeyP", label: "P", char: "p", u: 1, kind: "alpha" },
    { code: "BracketLeft", label: "[", char: "[", u: 1, kind: "alpha" },
    { code: "BracketRight", label: "]", char: "]", u: 1, kind: "alpha" },
    { code: "Backslash", label: "\\", char: "\\", u: 1.5, kind: "mod" },
    { code: "PageUp", label: "PGUP", u: 1, kind: "mod" },
  ],
  [
    { code: "CapsLock", label: "CAPS", u: 1.75, kind: "mod" },
    { code: "KeyA", label: "A", char: "a", u: 1, kind: "alpha" },
    { code: "KeyS", label: "S", char: "s", u: 1, kind: "alpha" },
    { code: "KeyD", label: "D", char: "d", u: 1, kind: "alpha" },
    { code: "KeyF", label: "F", char: "f", u: 1, kind: "alpha" },
    { code: "KeyG", label: "G", char: "g", u: 1, kind: "alpha" },
    { code: "KeyH", label: "H", char: "h", u: 1, kind: "alpha" },
    { code: "KeyJ", label: "J", char: "j", u: 1, kind: "alpha" },
    { code: "KeyK", label: "K", char: "k", u: 1, kind: "alpha" },
    { code: "KeyL", label: "L", char: "l", u: 1, kind: "alpha" },
    { code: "Semicolon", label: ";", char: ";", u: 1, kind: "alpha" },
    { code: "Quote", label: "'", char: "'", u: 1, kind: "alpha" },
    { code: "Enter", label: "ENTER", u: 2.25, kind: "accent" },
    { code: "PageDown", label: "PGDN", u: 1, kind: "mod" },
  ],
  [
    { code: "ShiftLeft", label: "SHIFT", u: 2.25, kind: "mod" },
    { code: "KeyZ", label: "Z", char: "z", u: 1, kind: "alpha" },
    { code: "KeyX", label: "X", char: "x", u: 1, kind: "alpha" },
    { code: "KeyC", label: "C", char: "c", u: 1, kind: "alpha" },
    { code: "KeyV", label: "V", char: "v", u: 1, kind: "alpha" },
    { code: "KeyB", label: "B", char: "b", u: 1, kind: "alpha" },
    { code: "KeyN", label: "N", char: "n", u: 1, kind: "alpha" },
    { code: "KeyM", label: "M", char: "m", u: 1, kind: "alpha" },
    { code: "Comma", label: ",", char: ",", u: 1, kind: "alpha" },
    { code: "Period", label: ".", char: ".", u: 1, kind: "alpha" },
    { code: "Slash", label: "/", char: "/", u: 1, kind: "alpha" },
    { code: "ShiftRight", label: "SHIFT", u: 1.75, kind: "mod" },
    { code: "ArrowUp", label: "↑", u: 1, kind: "mod" },
    { code: "End", label: "END", u: 1, kind: "mod" },
  ],
  [
    { code: "ControlLeft", label: "CTRL", u: 1.25, kind: "mod" },
    { code: "MetaLeft", label: "WIN", u: 1.25, kind: "mod" },
    { code: "AltLeft", label: "ALT", u: 1.25, kind: "mod" },
    { code: "Space", label: "", char: " ", u: 6.25, kind: "space" },
    { code: "AltRight", label: "ALT", u: 1, kind: "mod" },
    { code: "ContextMenu", label: "FN", u: 1, kind: "mod" },
    { code: "ControlRight", label: "CTRL", u: 1, kind: "mod" },
    { code: "ArrowLeft", label: "←", u: 1, kind: "mod" },
    { code: "ArrowDown", label: "↓", u: 1, kind: "mod" },
    { code: "ArrowRight", label: "→", u: 1, kind: "mod" },
  ],
];

interface ColorwayTheme {
  nameZh: string;
  nameEn: string;
  caseTop: number;
  caseBot: number;
  alphaBg: string;
  alphaSide: string;
  alphaText: string;
  modBg: string;
  modSide: string;
  modText: string;
  accentBg: string;
  accentSide: string;
  accentText: string;
}

const BOARD_COLORWAYS: ColorwayTheme[] = [
  {
    nameZh: "KB-04 复古灰白",
    nameEn: "KB-04 RETRO BEIGE",
    caseTop: 0xe7e1d3,
    caseBot: 0xcfc8b8,
    alphaBg: "#f2efe6",
    alphaSide: "#ded9cc",
    alphaText: "#262523",
    modBg: "#c7c0b2",
    modSide: "#afa899",
    modText: "#262523",
    accentBg: "#d95b38",
    accentSide: "#b84627",
    accentText: "#fbf8f3",
  },
  {
    nameZh: "林间青瓷",
    nameEn: "BOTANICAL CELADON",
    caseTop: 0xe3ebe6,
    caseBot: 0xc6d3cc,
    alphaBg: "#f3f6f2",
    alphaSide: "#dce3dd",
    alphaText: "#1f2e2a",
    modBg: "#5d8e8a",
    modSide: "#497470",
    modText: "#f5faf8",
    accentBg: "#d48a3b",
    accentSide: "#b36f28",
    accentText: "#fffaf2",
  },
  {
    nameZh: "暗夜客制",
    nameEn: "DOLCH SLATE",
    caseTop: 0x2c3036,
    caseBot: 0x1e2126,
    alphaBg: "#42474f",
    alphaSide: "#32363d",
    alphaText: "#eef2f5",
    modBg: "#25282e",
    modSide: "#1a1c20",
    modText: "#9ad6c8",
    accentBg: "#3ea68e",
    accentSide: "#2c826e",
    accentText: "#101816",
  },
];

const TYPING_VERSES = [
  "sunlight dapples the warm oak desk in summer breeze",
  "shall i compare thee to a summers day",
  "listen to the deep thock of oil king switches in the woods",
  "clouds drift over cobalt sky and rippling meadow grass",
];

interface KeyRuntime {
  def: KeyDef;
  cx: number;
  rowZ: number;
  restY: number;
  travel: number;
  vel: number;
  held: boolean;
  pitchSeed: number;
  cellIdx: number;
}

class SwitchLabKeyboard3D {
  root = new THREE.Group();
  deckTiltGroup = new THREE.Group();
  keycapsBatchMesh!: THREE.Mesh;

  switchProfile: MechSwitchProfile = "oilking";
  colorwayIdx = 0;
  autoTyping = false;

  private keys: KeyRuntime[] = [];
  private keyByCode = new Map<string, KeyRuntime>();
  private keyByChar = new Map<string, KeyRuntime>();
  private keyTravels = new Float32Array(88);

  private caseTopMat!: THREE.MeshStandardMaterial;
  private caseBotMat!: THREE.MeshStandardMaterial;
  private keycapMat!: THREE.MeshStandardMaterial;
  private activeGlowMesh!: THREE.Mesh;
  private activeGlowMat!: THREE.MeshBasicMaterial;
  private activeGlowAlpha = 0;
  private atlasCanvas: HTMLCanvasElement | null = null;
  private atlasTex: THREE.CanvasTexture | null = null;

  private verseIdx = 0;
  private cursorIdx = 0;
  private autoTimer = 0.25;

  private onSfx?: (cue: SaoSfxCue) => void;
  private onNotice?: (notice: WildernessInteractionNotice) => void;

  private geos: THREE.BufferGeometry[] = [];
  private mats: THREE.Material[] = [];
  private texs: THREE.Texture[] = [];

  constructor(
    onSfx?: (cue: SaoSfxCue) => void,
    onNotice?: (notice: WildernessInteractionNotice) => void,
  ) {
    this.onSfx = onSfx;
    this.onNotice = onNotice;

    // Seat flush directly atop the 2004 2K Honey-Oak Desk (bare wood under keyboard, dedicated cloth pad under mouse)!
    this.root.position.set(-0.04, 0.0002, 0.205);
    this.root.rotation.set(0, 0.065, 0);

    // Ergonomic 6.2 deg typing wedge angle (SwitchLab stepped CNC wedge!)
    this.deckTiltGroup.rotation.x = 6.2 * (Math.PI / 180);
    this.deckTiltGroup.position.y = 0.014;
    this.root.add(this.deckTiltGroup);

    this._buildCaseAndPlate();
    this._buildSculptedKeysAndSwitches();
  }

  private _regGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.geos.push(g);
    return g;
  }
  private _regMat<T extends THREE.Material>(m: T): T {
    this.mats.push(m);
    return m;
  }

  private _buildCaseAndPlate(): void {
    const theme = BOARD_COLORWAYS[this.colorwayIdx];
    const U = 0.0246; // Crisp 16u 75% desktop scale: 16u = 0.3936m + CNC bezel = 0.4216m wide!
    const boardW = 16.0 * U + 0.028;
    const boardD = 6.15 * U + 0.026;

    this.caseTopMat = this._regMat(
      new THREE.MeshStandardMaterial({
        color: theme.caseTop,
        roughness: 0.42,
        metalness: 0.06,
      }),
    );
    this.caseBotMat = this._regMat(
      new THREE.MeshStandardMaterial({
        color: theme.caseBot,
        roughness: 0.48,
        metalness: 0.08,
      }),
    );
    const plateMat = this._regMat(
      new THREE.MeshStandardMaterial({
        color: 0x22252a,
        roughness: 0.36,
        metalness: 0.62,
      }),
    );

    // Lower stepped wedge base sitting flush on desk
    const botGeo = this._regGeo(new THREE.BoxGeometry(boardW + 0.006, 0.013, boardD + 0.006));
    const botMesh = new THREE.Mesh(botGeo, this.caseBotMat);
    botMesh.position.set(0, -0.006, 0);
    botMesh.castShadow = true;
    botMesh.receiveShadow = true;
    this.deckTiltGroup.add(botMesh);

    // Upper CNC frame bezel (4 thick sculpted walls merged into 1 draw call!)
    const rimT = 0.014;
    const frameH = 0.013;
    const innerW = boardW - rimT * 2;
    const innerD = boardD - rimT * 2;

    const topBarGeo = new THREE.BoxGeometry(boardW, frameH, rimT);
    topBarGeo.translate(0, 0.006, -boardD * 0.5 + rimT * 0.5);
    const botBarGeo = new THREE.BoxGeometry(boardW, frameH, rimT);
    botBarGeo.translate(0, 0.006, boardD * 0.5 - rimT * 0.5);
    const leftBarGeo = new THREE.BoxGeometry(rimT, frameH, innerD);
    leftBarGeo.translate(-boardW * 0.5 + rimT * 0.5, 0.006, 0);
    const rightBarGeo = new THREE.BoxGeometry(rimT, frameH, innerD);
    rightBarGeo.translate(boardW * 0.5 - rimT * 0.5, 0.006, 0);

    const frameMergedGeo = this._regGeo(
      mergeGeometries([topBarGeo, botBarGeo, leftBarGeo, rightBarGeo], false)!,
    );
    topBarGeo.dispose();
    botBarGeo.dispose();
    leftBarGeo.dispose();
    rightBarGeo.dispose();
    const frameBezelMesh = new THREE.Mesh(frameMergedGeo, this.caseTopMat);
    frameBezelMesh.castShadow = true;
    frameBezelMesh.receiveShadow = true;

    // Recessed Brushed Aluminum Switch Plate
    const plateMesh = new THREE.Mesh(
      this._regGeo(new THREE.PlaneGeometry(innerW + 0.002, innerD + 0.002)),
      plateMat,
    );
    plateMesh.rotation.x = -Math.PI * 0.5;
    plateMesh.position.set(0, 0.0025, 0);
    plateMesh.receiveShadow = true;

    // Per-key warm under-cap switch LED glow pulse (highlights whichever 3D keycap was just pressed!)
    this.activeGlowMat = this._regMat(
      new THREE.MeshBasicMaterial({
        color: 0xffb347,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.activeGlowMesh = new THREE.Mesh(
      this._regGeo(new THREE.PlaneGeometry(U * 1.18, U * 1.18)),
      this.activeGlowMat,
    );
    this.activeGlowMesh.rotation.x = -Math.PI * 0.5;
    this.activeGlowMesh.position.set(0, 0.0046, 0);

    this.deckTiltGroup.add(frameBezelMesh, plateMesh, this.activeGlowMesh);

    // Custom Coiled USB + Chrome GX16 Aviator Connector on the Oak Desk behind the keyboard (16 rings merged into 1 draw call!)
    const coilMat = this._regMat(
      new THREE.MeshStandardMaterial({ color: 0xd8d2c5, roughness: 0.52 }),
    );
    const chromeMat = this._regMat(
      new THREE.MeshStandardMaterial({ color: 0xd6dce2, roughness: 0.22, metalness: 0.85 }),
    );
    const coilGroup = new THREE.Group();
    coilGroup.position.set(-0.08, 0.009, -boardD * 0.5 - 0.028);
    const baseRingGeo = new THREE.TorusGeometry(0.0075, 0.0022, 8, 16);
    baseRingGeo.rotateY(Math.PI * 0.5);
    const ringParts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 16; i++) {
      const part = baseRingGeo.clone();
      part.translate(i * 0.0046, 0, 0);
      ringParts.push(part);
    }
    baseRingGeo.dispose();
    const mergedCoilGeo = this._regGeo(mergeGeometries(ringParts, false)!);
    ringParts.forEach((g) => g.dispose());
    coilGroup.add(new THREE.Mesh(mergedCoilGeo, coilMat));

    const gx16 = new THREE.Mesh(
      this._regGeo(new THREE.CylinderGeometry(0.0052, 0.0052, 0.028, 14)),
      chromeMat,
    );
    gx16.rotation.z = Math.PI * 0.5;
    gx16.position.x = 16 * 0.0046 + 0.014;
    coilGroup.add(gx16);
    this.root.add(coilGroup);
  }

  private _createSculptedKeycapGeo(
    w: number,
    d: number,
    h: number,
    rowIdx: number,
    isSpace: boolean,
    cellIdx: number,
  ): THREE.BufferGeometry {
    // True trapezoidal Cherry-profile frustum: wide base skirt tapering to sculpted top face!
    const bw = w * 0.5;
    const bd = d * 0.5;
    const tw = Math.max(0.004, w * 0.5 - 0.0028);
    const td = Math.max(0.004, d * 0.5 - 0.0028);

    // Ergonomic row-by-row Cherry profile slant
    const rowSlants = [-0.0012, -0.0010, -0.0005, 0.0, 0.0008, isSpace ? 0.0004 : 0.0006];
    const slant = rowSlants[Math.min(5, rowIdx)];
    const yBack = h - slant;
    const yFront = h + slant;

    // 8 corners of trapezoidal frustum
    // Bottom: 0:(-bw,0,-bd), 1:(bw,0,-bd), 2:(bw,0,bd), 3:(-bw,0,bd)
    // Top:    4:(-tw,yBack,-td), 5:(tw,yBack,-td), 6:(tw,yFront,td), 7:(-tw,yFront,td)
    const p = [
      [-bw, 0, -bd],
      [bw, 0, -bd],
      [bw, 0, bd],
      [-bw, 0, bd],
      [-tw, yBack, -td],
      [tw, yBack, -td],
      [tw, yFront, td],
      [-tw, yFront, td],
    ];

    // 12x8 atlas cell coordinates
    const COLS = 12;
    const ROWS = 8;
    const col = cellIdx % COLS;
    const row = Math.floor(cellIdx / COLS);
    const u0 = (col + 0.06) / COLS;
    const u1 = (col + 0.94) / COLS;
    // Canvas Y=0 is top -> flipY=true in Three.js means V=1 is top of canvas!
    const vTop = 1.0 - (row + 0.06) / ROWS;
    const vBot = 1.0 - (row + 0.94) / ROWS;

    // Solid side-skirt UV sample at bottom-right corner of the same cell (guaranteed matching skirt shade!)
    const su = (col + 0.90) / COLS;
    const sv = 1.0 - (row + 0.90) / ROWS;

    const pos: number[] = [];
    const uvs: number[] = [];

    const pushQuad = (
      a: number[],
      b: number[],
      c: number[],
      dPt: number[],
      uva: [number, number],
      uvb: [number, number],
      uvc: [number, number],
      uvd: [number, number],
    ) => {
      pos.push(...a, ...b, ...c, ...a, ...c, ...dPt);
      uvs.push(...uva, ...uvb, ...uvc, ...uva, ...uvc, ...uvd);
    };

    // Top legend face (4, 7, 6, 5 -> counter-clockwise +Y up!)
    pushQuad(
      p[4],
      p[7],
      p[6],
      p[5],
      [u0, vTop],
      [u0, vBot],
      [u1, vBot],
      [u1, vTop],
    );
    // Front skirt (+Z: 7, 3, 2, 6)
    pushQuad(p[7], p[3], p[2], p[6], [su, sv], [su, sv], [su, sv], [su, sv]);
    // Back skirt (-Z: 5, 1, 0, 4)
    pushQuad(p[5], p[1], p[0], p[4], [su, sv], [su, sv], [su, sv], [su, sv]);
    // Left skirt (-X: 4, 0, 3, 7)
    pushQuad(p[4], p[0], p[3], p[7], [su, sv], [su, sv], [su, sv], [su, sv]);
    // Right skirt (+X: 6, 2, 1, 5)
    pushQuad(p[6], p[2], p[1], p[5], [su, sv], [su, sv], [su, sv], [su, sv]);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    const keyIdxArr = new Float32Array(pos.length / 3).fill(cellIdx);
    geo.setAttribute("aKeyIdx", new THREE.Float32BufferAttribute(keyIdxArr, 1));
    geo.computeVertexNormals();
    return geo;
  }

  private _buildSculptedKeysAndSwitches(): void {
    const U = 0.0246;
    const startX = -8.0 * U;
    const startZ = -2.55 * U;

    if (typeof document !== "undefined") {
      this.atlasCanvas = document.createElement("canvas");
      this.atlasCanvas.width = 1024;
      this.atlasCanvas.height = 1024;
      this.atlasTex = new THREE.CanvasTexture(this.atlasCanvas);
      this.atlasTex.colorSpace = THREE.SRGBColorSpace;
      this.atlasTex.anisotropy = 4;
      this.texs.push(this.atlasTex);
    }

    this.keycapMat = this._regMat(
      new THREE.MeshStandardMaterial({
        map: this.atlasTex,
        color: 0xffffff,
        roughness: 0.44,
        metalness: 0.04,
      }),
    );
    // Batch all 82 sculpted Cherry keycaps into 1 single draw call with GPU per-key 3.8mm spring depression (`uKeyTravel[84]`)!
    this.keycapMat.customProgramCacheKey = () => "switchlab-batched-keycaps-v1";
    this.keycapMat.onBeforeCompile = (shader) => {
      shader.uniforms.uKeyTravel = { value: this.keyTravels };
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nattribute float aKeyIdx;\nuniform float uKeyTravel[88];",
        )
        .replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nint kIdx = int(aKeyIdx + 0.5);\ntransformed.y -= uKeyTravel[kIdx];",
        );
    };

    // Count total keys for 1-draw-call InstancedMesh MX Switch Housings underneath!
    const totalKeys = KEYBOARD_ROWS.reduce((acc, r) => acc + r.length, 0);
    const swHousingGeo = this._regGeo(new THREE.BoxGeometry(0.014, 0.0055, 0.014));
    const swMat = this._regMat(
      new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.4, metalness: 0.2 }),
    );
    const swInst = new THREE.InstancedMesh(swHousingGeo, swMat, totalKeys);
    const dummy = new THREE.Object3D();
    const keyParts: THREE.BufferGeometry[] = [];

    let cellIdx = 0;
    KEYBOARD_ROWS.forEach((row, rIdx) => {
      let curU = 0;
      const rowZ = startZ + (rIdx + (rIdx > 0 ? 0.14 : 0)) * U;
      const rowHeights = [0.0112, 0.0110, 0.0102, 0.0098, 0.0103, 0.0108];
      const kh = rowHeights[Math.min(5, rIdx)];

      row.forEach((kDef) => {
        const kw = kDef.u * U - 0.0016;
        const kd = U - 0.0016;
        const cx = startX + (curU + kDef.u * 0.5) * U;

        dummy.position.set(cx, 0.0052, rowZ);
        dummy.updateMatrix();
        swInst.setMatrixAt(cellIdx, dummy.matrix);

        const restY = 0.0068;
        const geo = this._createSculptedKeycapGeo(
          kw,
          kd,
          kh,
          rIdx,
          kDef.kind === "space",
          cellIdx,
        );
        geo.translate(cx, restY, rowZ);
        keyParts.push(geo);

        const pitchSeed = Math.max(
          0,
          Math.min(1, (curU / 16.0) * 0.75 + (rIdx / 6.0) * 0.25),
        );
        const rt: KeyRuntime = {
          def: kDef,
          cx,
          rowZ,
          restY,
          travel: 0,
          vel: 0,
          held: false,
          pitchSeed,
          cellIdx,
        };
        this.keys.push(rt);
        this.keyByCode.set(kDef.code, rt);
        if (kDef.char) {
          this.keyByChar.set(kDef.char, rt);
        }

        curU += kDef.u + (kDef.gapAfter ?? 0);
        cellIdx++;
      });
    });

    const mergedKeysGeo = this._regGeo(mergeGeometries(keyParts, false)!);
    keyParts.forEach((g) => g.dispose());
    mergedKeysGeo.computeBoundingBox();
    mergedKeysGeo.computeBoundingSphere();
    this.keycapsBatchMesh = new THREE.Mesh(mergedKeysGeo, this.keycapMat);
    this.keycapsBatchMesh.name = "MechKeycaps_Batch82";
    this.keycapsBatchMesh.castShadow = true;
    this.keycapsBatchMesh.receiveShadow = true;
    this.deckTiltGroup.add(this.keycapsBatchMesh);

    swInst.instanceMatrix.needsUpdate = true;
    this.deckTiltGroup.add(swInst);
    this._paintKeycapAtlas();
  }

  private _paintKeycapAtlas(): void {
    if (!this.atlasCanvas || !this.atlasTex) return;
    const ctx = this.atlasCanvas.getContext("2d");
    if (!ctx) return;

    const theme = BOARD_COLORWAYS[this.colorwayIdx];
    this.caseTopMat.color.setHex(theme.caseTop);
    this.caseBotMat.color.setHex(theme.caseBot);

    const W = this.atlasCanvas.width;
    const H = this.atlasCanvas.height;
    const COLS = 12;
    const ROWS = 8;
    const cw = W / COLS;
    const ch = H / ROWS;

    ctx.clearRect(0, 0, W, H);

    for (const k of this.keys) {
      const col = k.cellIdx % COLS;
      const row = Math.floor(k.cellIdx / COLS);
      const x0 = col * cw;
      const y0 = row * ch;

      let bg = theme.alphaBg;
      let side = theme.alphaSide;
      let fg = theme.alphaText;
      if (k.def.kind === "mod") {
        bg = theme.modBg;
        side = theme.modSide;
        fg = theme.modText;
      } else if (k.def.kind === "accent") {
        bg = theme.accentBg;
        side = theme.accentSide;
        fg = theme.accentText;
      }

      // Fill top-dish color
      ctx.fillStyle = bg;
      ctx.fillRect(x0, y0, cw, ch);

      // Subtle inner dish highlight bevel
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.lineWidth = 2;
      ctx.strokeRect(x0 + 5, y0 + 5, cw - 10, ch - 10);

      // Paint bottom-right corner swatch with slightly darker skirt shade for 4 side skirts!
      ctx.fillStyle = side;
      ctx.fillRect(x0 + cw * 0.78, y0 + ch * 0.78, cw * 0.22, ch * 0.22);

      // Crisp Cherry/GMK upper-left legend typography
      if (k.def.label) {
        ctx.fillStyle = fg;
        const isWord = k.def.label.length >= 3;
        ctx.font = `${isWord ? "600 18px" : "600 26px"} "Segoe UI Variable Display", "Inter", sans-serif`;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(k.def.label, x0 + 13, y0 + 12);
      }

      // Tactile F & J homing bar!
      if (k.def.code === "KeyF" || k.def.code === "KeyJ") {
        ctx.fillStyle = fg;
        ctx.globalAlpha = 0.55;
        ctx.fillRect(x0 + cw * 0.34, y0 + ch * 0.72, cw * 0.30, 3);
        ctx.globalAlpha = 1.0;
      }
    }

    this.atlasTex.needsUpdate = true;
  }

  private _keyKindOf(def: KeyDef): MechKeyKind {
    if (def.kind === "space") return "space";
    if (def.code === "Enter") return "enter";
    if (def.kind === "mod" || def.kind === "accent") return "mod";
    return "alpha";
  }

  private _flashKeyGlow(k: KeyRuntime): void {
    this.activeGlowMesh.position.set(k.cx, 0.0048, k.rowZ);
    this.activeGlowMesh.scale.set(k.def.u, 1, 1);
    this.activeGlowMat.color.setHex(
      this.switchProfile === "mxblue"
        ? 0x56c8ff
        : this.switchProfile === "holypanda"
          ? 0xff8a4c
          : 0xffc456,
    );
    this.activeGlowAlpha = 0.92;
    this.activeGlowMat.opacity = 0.92;
  }

  private _emitStroke(
    k: KeyRuntime,
    charOverride: string | undefined,
    source: "physical" | "virtual3d" | "auto",
    inNativeInput: boolean,
  ): void {
    let ch = "";
    if (k.def.code === "Enter") {
      ch = "\n";
    } else if (k.def.code === "Space") {
      ch = " ";
    } else if (k.def.code === "Tab") {
      ch = "  ";
    } else if (
      charOverride &&
      charOverride.length === 1 &&
      charOverride !== "Dead"
    ) {
      ch = charOverride;
    } else if (k.def.char && k.def.char.length === 1) {
      ch = k.def.char;
    }

    this.onSfx?.({
      type: "mechStroke",
      code: k.def.code,
      char: ch,
      label: k.def.label || k.def.code.replace(/^Key|^Digit/, ""),
      source,
      inNativeInput,
      profile: this.switchProfile,
      colorwayIdx: this.colorwayIdx,
    });
  }

  private _emitConfig(): void {
    this.onSfx?.({
      type: "mechConfig",
      profile: this.switchProfile,
      colorwayIdx: this.colorwayIdx,
      autoTyping: this.autoTyping,
    });
  }

  pressKeyByCode(code: string, charHint?: string, inNativeInput = false): boolean {
    let k = this.keyByCode.get(code);
    if (!k && charHint && charHint.length === 1) {
      k = this.keyByChar.get(charHint.toLowerCase());
    }
    if (!k) return false;

    if (this.autoTyping) {
      this.autoTyping = false;
      this._emitConfig();
    }

    if (!k.held) {
      k.held = true;
      k.vel = -0.095;
      this._flashKeyGlow(k);
      this.onSfx?.({
        type: "mechKey",
        profile: this.switchProfile,
        keyKind: this._keyKindOf(k.def),
        up: false,
        seed: k.pitchSeed,
      });
    }

    this._emitStroke(k, charHint, "physical", inNativeInput);
    return true;
  }

  releaseKeyByCode(code: string, charHint?: string): void {
    let k = this.keyByCode.get(code);
    if (!k && charHint && charHint.length === 1) {
      k = this.keyByChar.get(charHint.toLowerCase());
    }
    if (!k || !k.held) return;
    k.held = false;
    this.onSfx?.({
      type: "mechKey",
      profile: this.switchProfile,
      keyKind: this._keyKindOf(k.def),
      up: true,
      seed: k.pitchSeed,
    });
  }

  hasKeyAtIndex(keyIdx: number): boolean {
    return keyIdx >= 0 && keyIdx < this.keys.length;
  }

  clickKeyByIndex(keyIdx: number): boolean {
    const k = this.keys[keyIdx];
    if (!k) return false;

    if (this.autoTyping) {
      this.autoTyping = false;
      this._emitConfig();
    }
    k.held = false;
    k.travel = 0.0037;
    k.vel = -0.045;
    this._flashKeyGlow(k);
    this.onSfx?.({
      type: "mechKey",
      profile: this.switchProfile,
      keyKind: this._keyKindOf(k.def),
      up: false,
      seed: k.pitchSeed,
    });
    this._emitStroke(k, k.def.char, "virtual3d", false);
    return true;
  }

  setSwitchProfile(next: MechSwitchProfile, announce = true): void {
    this.switchProfile = next;
    this._emitConfig();
    this.onSfx?.({
      type: "mechKey",
      profile: this.switchProfile,
      keyKind: "enter",
      up: false,
      seed: 0.6,
    });
    if (announce) {
      const labels: Record<MechSwitchProfile, WildernessInteractionNotice> = {
        oilking: {
          zh: "轴体已切到：佳达隆油王轴（55g 线性）",
          en: "SWITCH: GATERON OIL KING (55G LINEAR)",
        },
        mxblue: {
          zh: "轴体已切到：Cherry MX 青轴（60g 段落清脆）",
          en: "SWITCH: CHERRY MX BLUE (60G CLICKY)",
        },
        holypanda: {
          zh: "轴体已切到：Holy Panda 圣熊猫（67g 提前段落）",
          en: "SWITCH: HOLY PANDA (67G TACTILE)",
        },
      };
      this.onNotice?.(labels[this.switchProfile]);
    }
  }

  cycleSwitchProfile(): void {
    const order: MechSwitchProfile[] = ["oilking", "mxblue", "holypanda"];
    const next = order[(order.indexOf(this.switchProfile) + 1) % order.length];
    this.setSwitchProfile(next, true);
  }

  setColorway(idx: number, announce = true): void {
    this.colorwayIdx = ((idx % BOARD_COLORWAYS.length) + BOARD_COLORWAYS.length) % BOARD_COLORWAYS.length;
    this._paintKeycapAtlas();
    this._emitConfig();
    const th = BOARD_COLORWAYS[this.colorwayIdx];
    this.onSfx?.({
      type: "mechKey",
      profile: this.switchProfile,
      keyKind: "space",
      up: false,
      seed: 0.5,
    });
    if (announce) {
      this.onNotice?.({
        zh: `键盘配色：${th.nameZh}`,
        en: `KEYBOARD THEME: ${th.nameEn}`,
      });
    }
  }

  cycleColorway(): void {
    this.setColorway(this.colorwayIdx + 1, true);
  }

  setAutoType(mode: boolean | "toggle", announce = true): void {
    this.autoTyping = mode === "toggle" ? !this.autoTyping : mode;
    this.autoTimer = 0.08;
    this._emitConfig();
    if (announce) {
      this.onNotice?.(
        this.autoTyping
          ? {
              zh: "自动打字已开启，键盘与屏幕同步输入中",
              en: "AUTO-TYPE ON · 3D KEYCAPS & XP NOTEPAD IN SYNC",
            }
          : {
              zh: "自动打字已暂停",
              en: "AUTO-TYPE PAUSED",
            },
      );
    }
  }

  toggleAutoType(): void {
    this.setAutoType("toggle", true);
  }

  update(dt: number, time: number): void {
    // SwitchLab Auto-Type rhythmic poetry ghost-typer -> drives BOTH 3D keycaps AND XP monitor screen!
    if (this.autoTyping) {
      this.autoTimer -= dt;
      if (this.autoTimer <= 0) {
        const verse = TYPING_VERSES[this.verseIdx];
        const isLineEnd = this.cursorIdx >= verse.length;
        if (isLineEnd) {
          this.verseIdx = (this.verseIdx + 1) % TYPING_VERSES.length;
          this.cursorIdx = 0;
          const enterKey = this.keyByCode.get("Enter");
          if (enterKey) {
            enterKey.travel = 0.0038;
            enterKey.vel = -0.02;
            this._flashKeyGlow(enterKey);
            this.onSfx?.({
              type: "mechKey",
              profile: this.switchProfile,
              keyKind: "enter",
              up: false,
              seed: enterKey.pitchSeed,
            });
            this._emitStroke(enterKey, "\n", "auto", false);
          }
          this.autoTimer = 0.34;
        } else {
          const ch = verse[this.cursorIdx];
          this.cursorIdx++;
          const k = ch === " " ? this.keyByCode.get("Space") : this.keyByChar.get(ch.toLowerCase());
          if (k) {
            k.travel = 0.0038;
            k.vel = -0.02;
            this._flashKeyGlow(k);
            this.onSfx?.({
              type: "mechKey",
              profile: this.switchProfile,
              keyKind: this._keyKindOf(k.def),
              up: false,
              seed: k.pitchSeed,
            });
            this._emitStroke(k, ch, "auto", false);
          }
          this.autoTimer = ch === " " ? 0.15 : 0.088 + (Math.sin(time * 7.3) * 0.5 + 0.5) * 0.05;
        }
      }
    }

    // 144Hz Per-Key MX Spring Physics (3.8mm max travel, crisp rebound; zero work on sleeping keys!)
    const MAX_TRAVEL = 0.0038;
    for (let i = 0; i < this.keys.length; i++) {
      const k = this.keys[i];
      if (!k.held && k.travel === 0 && k.vel === 0) continue;
      const target = k.held ? MAX_TRAVEL : 0.0;
      const force = (target - k.travel) * 460.0 - k.vel * 30.0;
      k.vel += force * dt;
      k.travel = THREE.MathUtils.clamp(k.travel + k.vel * dt, 0.0, MAX_TRAVEL);
      if (!k.held && k.travel < 1e-5 && Math.abs(k.vel) < 1e-4) {
        k.travel = 0;
        k.vel = 0;
      }
      this.keyTravels[i] = k.travel;
    }

    if (this.activeGlowAlpha > 0) {
      this.activeGlowAlpha = Math.max(0, this.activeGlowAlpha - dt * 3.6);
      this.activeGlowMat.opacity = this.activeGlowAlpha;
    }
  }

  dispose(): void {
    this.geos.forEach((g) => g.dispose());
    this.mats.forEach((m) => m.dispose());
    this.texs.forEach((t) => t.dispose());
  }
}

// ============================================================================
// WildernessStage
// ============================================================================

interface InteractiveHotspot {
  mesh: THREE.Object3D;
  id: "monitor" | "crt" | "lamp" | "music" | "console" | "keyboard" | "mouse";
  notice: WildernessInteractionNotice;
}

interface FoliageSwayItem {
  obj: THREE.Object3D;
  rx: number;
  ry: number;
  rz: number;
  amp: number;
  freq: number;
  phase: number;
}

export class WildernessStage {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.06, 280);

  // Default Workstation Linkage Framing (0.52): showcases BOTH the 19" HP Windows XP monitor AND the 82-key 3D mechanical keyboard together!
  walkProgress = 0.10;
  targetWalk = 0.52;
  assetLoaded = true;
  hoveredInteractive = false;
  skillOrder: (0 | 1 | 2 | 3)[] = [0, 1, 2, 3];
  onSfx?: (cue: SaoSfxCue) => void;
  onWarmupStep?: () => void;

  private onReady?: () => void;
  private onInteract?: (notice: WildernessInteractionNotice) => void;
  private onProgress?: (fraction: number) => void;
  private composer: WoodlandPostComposer;
  private mechKeyboard!: SwitchLabKeyboard3D;
  private needsShaderWarmup = false;
  private deferHeavyWorkUntil = 0;
  private _pendingGlbBuffer: ArrayBuffer | null = null;
  private _glbParseTimer = 0;
  private _glbDisposed = false;
  private _warmupTexQueue: THREE.Texture[] = [];
  private _texturesCollected = false;
  private _compileInFlight = false;
  private _warmFrameRendered = false;
  private _shadowDirty = true;
  private _lastShadowUpdateAt = -9999;

  private width = 1280;
  private height = 720;
  private dpr = 1;
  private paused = false;
  private inspecting = false;
  private nightMode = false;
  private nightBlend = 0;
  private monitorPowerOn = true;
  private crtFilterOn = false;
  private crtBlend = 0;
  private bloomPulse = 0;

  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2(999, 999);
  private pointerDirty = false;
  private hotspots: InteractiveHotspot[] = [];
  private hoveredHotspot: InteractiveHotspot | null = null;
  private hoveredKeyIdx = -1;

  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private fillDirLight!: THREE.DirectionalLight;
  private deskLampLight!: THREE.PointLight;
  private screenBounceLight!: THREE.PointLight;
  private woodlandFog!: THREE.FogExp2;

  private skyMat!: THREE.ShaderMaterial;
  private countrysideHillMat!: THREE.ShaderMaterial;
  private bakedShaderMats: THREE.ShaderMaterial[] = [];
  private grassMat!: THREE.ShaderMaterial;
  private midGrassMat!: THREE.ShaderMaterial;
  private sharedPerlinTex!: THREE.Texture;
  private coffeeSteamMat: THREE.ShaderMaterial | null = null;
  private lcdHolePunchMat: THREE.ShaderMaterial | null = null;
  private lcdHolePunchMesh: THREE.Mesh | null = null;
  private monitorBlockers: THREE.Object3D[] = [];
  private deskMascots: XpMascotStage3D | null = null;

  private bakedMats: THREE.MeshBasicMaterial[] = [];
  private foliageStdMats: THREE.MeshStandardMaterial[] = [];
  private foliageSwayNodes: FoliageSwayItem[] = [];
  private foliageInstMeshes: THREE.InstancedMesh[] = [];
  private foliageWindTimeUniform = { value: 0 };
  private foliageNightUniform = { value: 0 };
  private chairSeatObj: THREE.Object3D | null = null;
  private clockSecondHand: THREE.Object3D | null = null;
  private clockMinuteHand: THREE.Object3D | null = null;
  private lampBulbMat: THREE.MeshStandardMaterial | null = null;

  // Live 1:1 Physical-to-3D 2004 Optical Wheel Mouse & Dynamic Braided Cord Linkage
  private mouseRootObj: THREE.Object3D | null = null;
  private mouseBtnLObj: THREE.Object3D | null = null;
  private mouseBtnRObj: THREE.Object3D | null = null;
  private mouseWheelObj: THREE.Object3D | null = null;
  private mouseOpticalMat: THREE.MeshStandardMaterial | null = null;
  private mouseCableMesh: THREE.Mesh | null = null;
  private mouseCablePosAttr: THREE.BufferAttribute | null = null;
  private mouseCableNormAttr: THREE.BufferAttribute | null = null;
  private mouseCablePts: THREE.Vector3[] = [];
  private mouseCableSmoothTmp: THREE.Vector3[] = [];
  private mouseNormX = 0;
  private mouseTargetX = 0.395;
  private mouseTargetZ = 0.205;
  private mouseCurX = 0.395;
  private mouseCurZ = 0.205;
  private mouseLastCableX = -999;
  private mouseLastCableZ = -999;
  private mouseLastCableYaw = -999;
  private mouseVelX = 0;
  private mouseVelZ = 0;
  private mouseCurYaw = THREE.MathUtils.degToRad(8.0);
  private mouseLeftHeld = false;
  private mouseRightHeld = false;
  private mouseLeftImpulse = 0;
  private mouseRightImpulse = 0;
  private mouseBtnLTravel = 0;
  private mouseBtnRTravel = 0;
  private mouseWheelAngle = 0;
  private mouseWheelVel = 0;
  private mouseActiveTimer = 0.65;
  private mouseSensorGlow = 0.6;
  private _cableP0 = new THREE.Vector3();
  private _cableP1 = new THREE.Vector3();
  private _cableP2 = new THREE.Vector3();
  private readonly _cableP3 = new THREE.Vector3(0.432, 0.0020, -0.340);
  private _cableTan = new THREE.Vector3();
  private _cableRight = new THREE.Vector3();
  private _cableUp = new THREE.Vector3();
  private readonly _worldUp = new THREE.Vector3(0, 1, 0);

  private _onPointerMoveBound?: (e: PointerEvent) => void;
  private _onPointerDownBound?: (e: PointerEvent) => void;
  private _onPointerUpBound?: (e: PointerEvent) => void;
  private _onWheelBound?: (e: WheelEvent) => void;

  private dustPoints!: THREE.Points;
  private dustMat!: THREE.ShaderMaterial;
  private envMapRT: THREE.WebGLRenderTarget | null = null;

  // Neutral photographic afternoon horizon haze -> serene moonlit indigo at night!
  private readonly dayFogLinear = new THREE.Color().setRGB(0.445, 0.582, 0.718);
  private readonly nightFogLinear = new THREE.Color().setRGB(0.014, 0.034, 0.068);
  private readonly curFogLinear = new THREE.Color().setRGB(0.445, 0.582, 0.718);
  private readonly nightSunColor = new THREE.Color(0x6e9bc4);
  private readonly nightFireflyColor = new THREE.Color(0xc8ff68);
  private readonly workColor = new THREE.Color();

  private _onKeyDownBound?: (e: KeyboardEvent) => void;
  private _onKeyUpBound?: (e: KeyboardEvent) => void;

  private screenProjection: MillenniumScreenProjection = {
    left: 220,
    top: 80,
    width: 840,
    height: 672,
    powerOn: true,
    crtFilter: false,
    nightMode: false,
    bloomBoost: 0,
    viewMode: "desk",
    camX: 1.85,
    camY: 1.42,
    camZ: 3.82,
    camQuat: [0, 0, 0, 1],
    camFov: 42,
    screenWorldW: MONITOR_SCREEN_W,
    screenWorldH: MONITOR_SCREEN_H,
    screenWorldY: MONITOR_SCREEN_Y,
    screenWorldZ: MONITOR_SCREEN_Z,
    screenTiltX: MONITOR_TILT_X,
  };

  private _projCorner = new THREE.Vector3();
  private _camLook = new THREE.Vector3();

  private disposables: {
    geos: THREE.BufferGeometry[];
    mats: THREE.Material[];
    texs: THREE.Texture[];
  } = { geos: [], mats: [], texs: [] };

  constructor(
    maxSamples = 4,
    onReady?: () => void,
    onInteract?: (notice: WildernessInteractionNotice) => void,
    onProgress?: (fraction: number) => void,
    initialPaused = false,
  ) {
    this.onReady = onReady;
    this.onInteract = onInteract;
    this.onProgress = onProgress;
    this.paused = initialPaused;
    if (initialPaused && typeof performance !== "undefined") {
      this.deferHeavyWorkUntil = performance.now() + 2080;
    }
    this.composer = new WoodlandPostComposer(maxSamples);

    this.scene.background = this.curFogLinear.clone();
    this.woodlandFog = new THREE.FogExp2(0x9cb8d4, 0.0086);
    this.woodlandFog.color.copy(this.dayFogLinear);
    this.scene.fog = this.woodlandFog;

    const fallbackNoise = this._regTex(
      new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1),
    );
    fallbackNoise.wrapS = THREE.RepeatWrapping;
    fallbackNoise.wrapT = THREE.RepeatWrapping;
    fallbackNoise.needsUpdate = true;
    this.sharedPerlinTex = fallbackNoise;

    this._buildLighting();
    this._buildLuminousSkyAndGlitterLake();
    this._buildInstancedWindMeadowAndFlowers();
    this._buildRecessedLcdGlassAndSteam();
    this._buildSwitchLabKeyboard();
    this._buildDynamicMouseCableAndListeners();
    this._buildCanopySunbeamsAndPollen();
    this._loadWoodlandClearingSceneGlb();
    this._updateCamera(0, new THREE.Vector2(0, 0), 0, 0);

    if (typeof window === "undefined") {
      queueMicrotask(() => this.onReady?.());
    }
  }

  get isSettling(): boolean {
    return (
      Math.abs(this.walkProgress - this.targetWalk) > 0.001 ||
      Math.abs(this.nightBlend - (this.nightMode ? 1 : 0)) > 0.002 ||
      this.bloomPulse > 0.005 ||
      Math.hypot(
        this.mouseTargetX - this.mouseCurX,
        this.mouseTargetZ - this.mouseCurZ,
      ) > 0.00025 ||
      Math.hypot(this.mouseVelX, this.mouseVelZ) > 0.0004 ||
      this.mouseBtnLTravel > 0.008 ||
      this.mouseBtnRTravel > 0.008 ||
      Math.abs(this.mouseWheelVel) > 0.008
    );
  }

  get isBackgroundWarmReady(): boolean {
    return (
      this.assetLoaded &&
      this.envMapRT !== null &&
      this._texturesCollected &&
      this._warmupTexQueue.length === 0 &&
      !this.needsShaderWarmup &&
      !this._compileInFlight &&
      this._warmFrameRendered
    );
  }

  get isWaitingAsyncWarmup(): boolean {
    return this._compileInFlight;
  }

  private _regGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.disposables.geos.push(g);
    return g;
  }

  private _regMat<T extends THREE.Material>(m: T): T {
    this.disposables.mats.push(m);
    return m;
  }

  private _regTex<T extends THREE.Texture>(t: T): T {
    this.disposables.texs.push(t);
    return t;
  }

  private _buildLighting(): void {
    // Natural photographic open-meadow daylight aligned 1:1 to Poly Haven `meadow_2` afternoon sun (+7.22, +4.52, -5.24)!
    this.hemiLight = new THREE.HemisphereLight(0xdceeff, 0x526b32, 1.55);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff7e6, 2.85);
    this.sunLight.position.set(7.22, 4.52, -5.24);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1536, 1536);
    this.sunLight.shadow.camera.near = 0.5;
    this.sunLight.shadow.camera.far = 20.0;
    this.sunLight.shadow.camera.left = -2.15;
    this.sunLight.shadow.camera.right = 2.15;
    this.sunLight.shadow.camera.top = 1.95;
    this.sunLight.shadow.camera.bottom = -1.95;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.018;
    this.sunLight.shadow.radius = 2.0;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.fillDirLight = new THREE.DirectionalLight(0xc8e0f8, 1.05);
    this.fillDirLight.position.set(-4.8, 3.8, 5.2);
    this.scene.add(this.fillDirLight);

    this.deskLampLight = new THREE.PointLight(0xffb25e, 0.04, 5.5, 1.6);
    this.deskLampLight.position.set(0.63, 0.44, -0.43);
    this.scene.add(this.deskLampLight);

    this.screenBounceLight = new THREE.PointLight(0x80c2ff, 0.48, 3.2, 1.8);
    this.screenBounceLight.position.set(0, MONITOR_SCREEN_Y, MONITOR_SCREEN_Z + 0.34);
    this.scene.add(this.screenBounceLight);
  }

  // Unified 3D Countryside Topography (`0m .. 106m`):
  //   - Inside `rad <= 9.2m`: matches Blender's `forest_terrain_z(x, y)` to the millimeter!
  //   - Outside `rad > 9.2m`: sculpts multi-plane 3D rolling pastoral hills, valleys & horizon ridges with real parallax!
  private _evalCountrysideFloorY(gx: number, gz: number): number {
    const yBl = -gz;
    const dx = (gx + 0.10) / 1.78;
    const dy = (yBl + 0.32) / 1.48;
    const rDeck = Math.max(Math.abs(dx), Math.abs(dy));
    let tRim = Math.min(1, Math.max(0, (rDeck - 0.92) / 1.15));
    tRim = tRim * tRim * (3 - 2 * tRim);
    const rad = Math.hypot(gx, yBl);
    const microSwells =
      0.068 * Math.sin(gx * 0.42 + 0.4) * Math.cos(yBl * 0.38 - 0.3) +
      0.034 * Math.sin(gx * 1.15 - yBl * 0.95);
    const flankRise =
      0.18 *
      Math.pow(Math.min(1, Math.max(0, (Math.abs(gx) - 4.2) / 6.5)), 1.3) *
      (1.0 - 0.55 * Math.min(1, Math.max(0, (rad - 11.5) / 5.5)));
    const outerLevel =
      -0.05 * Math.pow(Math.min(1, Math.max(0, (rad - 11.0) / 6.0)), 1.3);
    const nearY = -0.784 + tRim * (0.026 + microSwells) + flankRise + outerLevel;

    if (rad <= 9.2) {
      return nearY;
    }

    const hillMask = smooth(9.2, 19.0, rad);
    // Expansive Golden-Ratio Pastoral Topography:
    //   - Plane 1 (12..28m) rolls GENTLY (+0.35..+0.78m, staying below the 1.46m camera eye!) so you look OUT across
    //     a wide 95m meadow valley instead of staring into a steep near grass wall!
    //   - Plane 2 (34..54m) rises softly (+0.75..+1.35m) with full 3D trees & hedgerows visible from trunk to crown!
    //   - Plane 3 (58..104m) frames the distant pastoral horizon (+1.25..+2.45m), leaving the top ~28% of the screen
    //     open to clear cerulean summer sky & sunlit fair-weather cumulus clouds!
    const knollLeft =
      0.72 * Math.exp(-(((gx + 18.5) / 13.5) ** 2 + ((gz + 23.0) / 11.8) ** 2));
    const knollRight =
      0.84 * Math.exp(-(((gx - 19.5) / 15.0) ** 2 + ((gz + 25.0) / 13.0) ** 2));

    // Plane 2: Mid-far undulating pasture ridge behind a real 3D valley swale at z ~ -32m
    const midRidgeCenterZ = -44.0 - Math.sin(gx * 0.068) * 4.2;
    const ridgeMid =
      (0.92 + 0.42 * Math.sin(gx * 0.082 + 0.85) + 0.24 * Math.cos(gx * 0.15 - 0.4)) *
      Math.exp(-(((gz - midRidgeCenterZ) / 13.5) ** 2));

    // Plane 3: Distant pastoral horizon crest (52m..104m) dipping gently in the central sky vista
    const valleyWindow = Math.exp(-(((gx + 1.0) / 21.0) ** 2)) * (gz < 0 ? 1.0 : 0.0);
    const ridgeFar =
      smooth(48.0, 92.0, rad) *
      (1.85 +
        0.72 * Math.sin(gx * 0.048 - 0.55) +
        0.42 * Math.cos(gz * 0.046 + 1.05) -
        0.75 * valleyWindow);

    const pastoralRoll =
      0.16 * Math.sin(gx * 0.125 + gz * 0.10) +
      0.09 * Math.cos(gx * 0.25 - gz * 0.21);

    return nearY + hillMask * (knollLeft + knollRight + ridgeMid + ridgeFar + pastoralRoll);
  }

  private _evalCountryLaneRutWeight(gx: number, gz: number): number {
    const zForward = -gz;
    if (zForward < 7.5 || zForward > 68.0) return 0;
    const s = zForward - 7.5;
    const laneCenter = -6.2 - 3.6 * Math.sin(s * 0.075) - s * 0.42;
    const dCenter = (gx - laneCenter) * 0.91;
    const rutL = 1 - smooth(0.12, 0.44, Math.abs(dCenter + 0.52));
    const rutR = 1 - smooth(0.12, 0.44, Math.abs(dCenter - 0.52));
    const endFade = smooth(7.5, 11.5, zForward) * (1 - smooth(50.0, 66.0, zForward));
    return Math.max(rutL, rutR) * endFade;
  }

  private _buildLuminousSkyAndGlitterLake(): void {
    this.skyMat = this._regMat(
      new THREE.ShaderMaterial({
        vertexShader: SKY_DOME_VERT,
        fragmentShader: SKY_DOME_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uNight: { value: 0 },
          uFogColor: { value: this.curFogLinear.clone() },
        },
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    );
    const skyDome = new THREE.Mesh(
      this._regGeo(new THREE.SphereGeometry(155, 60, 40)),
      this.skyMat,
    );
    skyDome.renderOrder = -100;
    this.scene.add(skyDome);

    // Build Continuous 3D Rolling Countryside Hills & Valleys Mesh (`r = 8.4m .. 106m`, 17,024 tris, 1 draw call!)
    const ANG_SEGS = 112;
    const RAD_RINGS = 76;
    const R_MIN = 8.4;
    const R_MAX = 106.0;
    const hillPos = new Float32Array((RAD_RINGS + 1) * (ANG_SEGS + 1) * 3);
    const hillNorm = new Float32Array((RAD_RINGS + 1) * (ANG_SEGS + 1) * 3);
    const hillIdx: number[] = [];

    const sampleHillY = (x: number, z: number, r: number): number => {
      // Tuck 1.6cm cleanly under Forest_ClearingTerrain at r = 8.4..9.4m so handoff at r = 9.8m has zero gap or Z-fight!
      const tuck = -0.016 * (1 - smooth(8.4, 9.5, r));
      return this._evalCountrysideFloorY(x, z) + tuck;
    };

    let vPtr = 0;
    for (let ri = 0; ri <= RAD_RINGS; ri++) {
      const tr = ri / RAD_RINGS;
      const r = R_MIN + Math.pow(tr, 1.55) * (R_MAX - R_MIN);
      for (let ai = 0; ai <= ANG_SEGS; ai++) {
        const ang = (ai / ANG_SEGS) * Math.PI * 2;
        const x = Math.cos(ang) * r;
        const z = Math.sin(ang) * r;
        const y = sampleHillY(x, z, r);
        hillPos[vPtr * 3] = x;
        hillPos[vPtr * 3 + 1] = y;
        hillPos[vPtr * 3 + 2] = z;

        const eps = 0.35;
        const hx = this._evalCountrysideFloorY(x + eps, z) - this._evalCountrysideFloorY(x - eps, z);
        const hz = this._evalCountrysideFloorY(x, z + eps) - this._evalCountrysideFloorY(x, z - eps);
        let nx = -hx;
        let ny = 2 * eps;
        let nz = -hz;
        const nl = Math.hypot(nx, ny, nz) || 1;
        hillNorm[vPtr * 3] = nx / nl;
        hillNorm[vPtr * 3 + 1] = ny / nl;
        hillNorm[vPtr * 3 + 2] = nz / nl;
        vPtr++;
      }
    }

    const rowStride = ANG_SEGS + 1;
    for (let ri = 0; ri < RAD_RINGS; ri++) {
      for (let ai = 0; ai < ANG_SEGS; ai++) {
        const a = ri * rowStride + ai;
        const b = a + 1;
        const c = (ri + 1) * rowStride + ai;
        const d = c + 1;
        hillIdx.push(a, b, c, b, d, c);
      }
    }

    const hillGeo = this._regGeo(new THREE.BufferGeometry());
    hillGeo.setAttribute("position", new THREE.BufferAttribute(hillPos, 3));
    hillGeo.setAttribute("normal", new THREE.BufferAttribute(hillNorm, 3));
    hillGeo.setIndex(hillIdx);

    this.countrysideHillMat = this._regMat(
      new THREE.ShaderMaterial({
        vertexShader: COUNTRYSIDE_HILL_VERT,
        fragmentShader: COUNTRYSIDE_HILL_FRAG,
        uniforms: {
          tWindNoise: { value: this.sharedPerlinTex },
          uTime: { value: 0 },
          uNight: { value: 0 },
          uFogColor: { value: this.curFogLinear.clone() },
        },
        side: THREE.FrontSide,
      }),
    );
    const hillMesh = new THREE.Mesh(hillGeo, this.countrysideHillMat);
    hillMesh.receiveShadow = false;
    this.scene.add(hillMesh);
  }

  private _buildInstancedWindMeadowAndFlowers(): void {
    // Tier 1: 26,000 9-Blade Hero Near-Field V-Keeled Tussocks (`r = 1.24m .. 13.8m`, 234,000 blades in 1 draw call!)
    const segs = 3;
    const w0 = 0.0068;
    const hBlade = 0.255;
    const pos: number[] = [];
    const norms: number[] = [];
    const uvs: number[] = [];
    const bSeeds: number[] = [];
    const idx: number[] = [];

    const bladeSpecs: {
      yaw: number;
      arch: number;
      hMul: number;
      wMul: number;
      offR: number;
      offAng: number;
      bSeed: number;
    }[] = [
      { yaw: 0.14,  arch: 0.090, hMul: 1.04, wMul: 1.05, offR: 0.010, offAng: 0.20, bSeed: 0.22 },
      { yaw: 0.92,  arch: 0.120, hMul: 0.84, wMul: 1.12, offR: 0.056, offAng: 0.85, bSeed: 0.46 },
      { yaw: 1.68,  arch: 0.105, hMul: 1.52, wMul: 0.68, offR: 0.044, offAng: 1.55, bSeed: 0.87 },
      { yaw: 2.42,  arch: 0.135, hMul: 0.68, wMul: 1.14, offR: 0.088, offAng: 2.25, bSeed: 0.14 },
      { yaw: 3.12,  arch: 0.112, hMul: 0.98, wMul: 1.02, offR: 0.068, offAng: 2.95, bSeed: 0.58 },
      { yaw: -2.38, arch: 0.142, hMul: 0.60, wMul: 1.16, offR: 0.096, offAng: 3.65, bSeed: 0.33 },
      { yaw: -1.64, arch: 0.118, hMul: 1.16, wMul: 0.96, offR: 0.074, offAng: 4.35, bSeed: 0.72 },
      { yaw: -0.92, arch: 0.125, hMul: 1.72, wMul: 0.64, offR: 0.052, offAng: 5.05, bSeed: 0.95 },
      { yaw: -0.26, arch: 0.128, hMul: 0.78, wMul: 1.08, offR: 0.082, offAng: 5.75, bSeed: 0.41 },
    ];

    const buildTussockGeometry = (
      bladeList: typeof bladeSpecs,
      segCount: number,
      baseHalfWidth: number,
      baseHeight: number,
    ): THREE.BufferGeometry => {
      const pArr: number[] = [];
      const nArr: number[] = [];
      const uArr: number[] = [];
      const sArr: number[] = [];
      const iArr: number[] = [];
      for (let bIdx = 0; bIdx < bladeList.length; bIdx++) {
        const sp = bladeList[bIdx];
        const cosY = Math.cos(sp.yaw);
        const sinY = Math.sin(sp.yaw);
        const offX = Math.cos(sp.offAng) * sp.offR;
        const offZ = Math.sin(sp.offAng) * sp.offR;
        const vBase = bIdx * (segCount + 1) * 2;
        for (let s = 0; s <= segCount; s++) {
          const t = s / segCount;
          const w = baseHalfWidth * sp.wMul * Math.pow(1.0 - t * 0.88, 0.74);
          const y = t * baseHeight * sp.hMul - t * t * sp.arch * 0.22;
          const fwd = Math.pow(t, 1.55) * sp.arch;
          const keel = w * 0.26;

          pArr.push(
            -w * cosY + (fwd - keel) * sinY + offX,
            y,
             w * sinY + (fwd - keel) * cosY + offZ,
             w * cosY + (fwd - keel) * sinY + offX,
            y,
            -w * sinY + (fwd - keel) * cosY + offZ,
          );

          const slope = 1.55 * Math.pow(Math.max(0.01, t), 0.55) * sp.arch / Math.max(0.08, baseHeight * sp.hMul);
          const ny = Math.min(0.95, 0.36 + slope * 1.4);
          const nf = -0.82;
          const nl0x = -0.52 * cosY + nf * sinY;
          const nl0z =  0.52 * sinY + nf * cosY;
          const nl1x =  0.52 * cosY + nf * sinY;
          const nl1z = -0.52 * sinY + nf * cosY;
          const l0 = Math.hypot(nl0x, ny, nl0z);
          const l1 = Math.hypot(nl1x, ny, nl1z);
          nArr.push(nl0x / l0, ny / l0, nl0z / l0, nl1x / l1, ny / l1, nl1z / l1);

          uArr.push(0, t, 1, t);
          sArr.push(sp.bSeed, sp.bSeed);
          if (s < segCount) {
            const b = vBase + s * 2;
            iArr.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
          }
        }
      }
      const g = this._regGeo(new THREE.BufferGeometry());
      g.setAttribute("position", new THREE.Float32BufferAttribute(pArr, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(nArr, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uArr, 2));
      g.setAttribute("aBladeSeed", new THREE.Float32BufferAttribute(sArr, 1));
      g.setIndex(iArr);
      return g;
    };

    void pos; void norms; void uvs; void bSeeds; void idx;
    const bladeGeo = buildTussockGeometry(bladeSpecs, segs, w0, hBlade);

    this.grassMat = this._regMat(
      new THREE.ShaderMaterial({
        vertexShader: GRASS_VERT,
        fragmentShader: GRASS_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uNight: { value: 0 },
          uFogColor: { value: this.curFogLinear.clone() },
          tWindNoise: { value: this.sharedPerlinTex },
          uFadeInStart: { value: -1.0 },
          uFadeInEnd: { value: -0.5 },
          uFadeOutStart: { value: 10.6 },
          uFadeOutEnd: { value: 13.8 },
          uMaxWidthBoost: { value: 1.45 },
        },
        side: THREE.DoubleSide,
      }),
    );

    const COUNT = 26000;
    const grassInst = new THREE.InstancedMesh(bladeGeo, this.grassMat, COUNT);
    grassInst.frustumCulled = false;
    const dummy = new THREE.Object3D();

    let placed = 0;
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    while (placed < COUNT) {
      const ang = rand() * Math.PI * 2;
      const r = 1.24 + Math.pow(rand(), 0.84) * 12.55;
      const gx = Math.cos(ang) * r - 0.08;
      const gz = Math.sin(ang) * r + 0.28;
      if (gx > -1.64 && gx < 1.48 && gz > -0.78 && gz < 1.44) {
        continue;
      }
      const rutW = this._evalCountryLaneRutWeight(gx, gz);
      if (rutW > 0.55 && rand() < 0.72) {
        continue;
      }

      const baseY = this._evalCountrysideFloorY(gx, gz) - 0.008;
      dummy.position.set(gx, baseY, gz);
      dummy.rotation.set(
        (rand() - 0.5) * 0.12,
        rand() * Math.PI * 2,
        (rand() - 0.5) * 0.12,
      );
      const tussockWave = 0.86 + 0.34 * Math.sin(gx * 1.25 + gz * 1.05);
      const laneCut = 1.0 - rutW * 0.62;
      const sc = (0.84 + rand() * 0.56) * laneCut;
      const hVar = (0.80 + rand() * 0.62) * tussockWave * laneCut;
      dummy.scale.set(sc, sc * hVar, sc);
      dummy.updateMatrix();
      grassInst.setMatrixAt(placed, dummy.matrix);
      placed++;
    }
    grassInst.instanceMatrix.needsUpdate = true;
    this.scene.add(grassInst);

    // Tier 2: 30,000 6-Blade Mid-to-Far Rolling Hillside 3D Grass Tussocks (`r = 10.6m .. 46.5m`, 180,000 blades in 1 draw call!)
    // Gives true 3D depth parallax & visible rolling wind billows across the surrounding hills and tree groves!
    const midSpecs: typeof bladeSpecs = [
      { yaw: 0.20,  arch: 0.11, hMul: 1.05, wMul: 1.15, offR: 0.04, offAng: 0.3,  bSeed: 0.24 },
      { yaw: 1.25,  arch: 0.13, hMul: 0.86, wMul: 1.22, offR: 0.14, offAng: 1.3,  bSeed: 0.52 },
      { yaw: 2.30,  arch: 0.12, hMul: 1.56, wMul: 0.82, offR: 0.11, offAng: 2.4,  bSeed: 0.88 },
      { yaw: -2.85, arch: 0.14, hMul: 0.78, wMul: 1.20, offR: 0.16, offAng: 3.5,  bSeed: 0.16 },
      { yaw: -1.80, arch: 0.12, hMul: 1.18, wMul: 1.06, offR: 0.13, offAng: 4.6,  bSeed: 0.68 },
      { yaw: -0.75, arch: 0.13, hMul: 1.68, wMul: 0.78, offR: 0.10, offAng: 5.5,  bSeed: 0.94 },
    ];
    const midBladeGeo = buildTussockGeometry(midSpecs, 2, 0.0155, 0.31);
    this.midGrassMat = this._regMat(
      new THREE.ShaderMaterial({
        vertexShader: GRASS_VERT,
        fragmentShader: GRASS_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uNight: { value: 0 },
          uFogColor: { value: this.curFogLinear.clone() },
          tWindNoise: { value: this.sharedPerlinTex },
          uFadeInStart: { value: 10.4 },
          uFadeInEnd: { value: 13.0 },
          uFadeOutStart: { value: 31.5 },
          uFadeOutEnd: { value: 46.5 },
          uMaxWidthBoost: { value: 2.35 },
        },
        side: THREE.DoubleSide,
      }),
    );

    const MID_COUNT = 30000;
    const midGrassInst = new THREE.InstancedMesh(midBladeGeo, this.midGrassMat, MID_COUNT);
    midGrassInst.frustumCulled = false;
    let midPlaced = 0;
    while (midPlaced < MID_COUNT) {
      // Concentrate 85% of hillside 3D grass inside the forward & flank camera vista (ang in [-1.18*PI, 0.18*PI] -> z < +6m)
      let ang: number;
      if (rand() < 0.85) {
        ang = -Math.PI * 0.5 + (rand() - 0.5) * Math.PI * 1.28;
      } else {
        ang = Math.PI * 0.5 + (rand() - 0.5) * Math.PI * 0.72;
      }
      const r = 10.6 + Math.pow(rand(), 0.92) * 35.6;
      const gx = Math.cos(ang) * r;
      const gz = Math.sin(ang) * r;

      const rutW = this._evalCountryLaneRutWeight(gx, gz);
      if (rutW > 0.48 && rand() < 0.78) {
        continue;
      }

      const baseY = this._evalCountrysideFloorY(gx, gz) - 0.015;
      dummy.position.set(gx, baseY, gz);
      dummy.rotation.set(
        (rand() - 0.5) * 0.14,
        rand() * Math.PI * 2,
        (rand() - 0.5) * 0.14,
      );
      const laneCut = 1.0 - rutW * 0.65;
      const sc = (0.90 + rand() * 0.65) * laneCut;
      const hVar = (0.82 + rand() * 0.58) * laneCut;
      dummy.scale.set(sc, sc * hVar, sc);
      dummy.updateMatrix();
      midGrassInst.setMatrixAt(midPlaced, dummy.matrix);
      midPlaced++;
    }
    midGrassInst.instanceMatrix.needsUpdate = true;
    this.scene.add(midGrassInst);
  }

  private _buildSwitchLabKeyboard(): void {
    this.mechKeyboard = new SwitchLabKeyboard3D(
      (cue) => this.onSfx?.(cue),
      (notice) => this.onInteract?.(notice),
    );
    this.scene.add(this.mechKeyboard.root);
    this.monitorBlockers.push(this.mechKeyboard.root);

    // Register floating HUD & chassis for interactive raycasting
    this.hotspots.push({
      mesh: this.mechKeyboard.root,
      id: "keyboard",
      notice: {
        zh: "直接敲键盘或点桌上的键帽，都能在屏幕记事本里打字",
        en: "TYPE ON YOUR KEYBOARD OR CLICK ANY 3D KEYCAP",
      },
    });

    if (typeof window !== "undefined") {
      this._onKeyDownBound = (e: KeyboardEvent) => {
        if (this.paused) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        const target = e.target as HTMLElement | null;
        const inInput = Boolean(
          target?.closest("input,textarea,[contenteditable='true']"),
        );
        // Animate the physical 3D keycap + play mechanical switch sound + stream keystroke to Windows XP screen!
        const hit = this.mechKeyboard.pressKeyByCode(e.code, e.key, inInput);
        if (hit && !inInput && (e.code === "Space" || e.code === "Backspace")) {
          e.preventDefault();
        }
      };
      this._onKeyUpBound = (e: KeyboardEvent) => {
        this.mechKeyboard.releaseKeyByCode(e.code, e.key);
      };
      window.addEventListener("keydown", this._onKeyDownBound);
      window.addEventListener("keyup", this._onKeyUpBound);
    }
  }

  private _buildDynamicMouseCableAndListeners(): void {
    const RINGS = 24;
    const SIDES = 8;
    const vCount = RINGS * SIDES;
    const positions = new Float32Array(vCount * 3);
    const normals = new Float32Array(vCount * 3);
    const indices: number[] = [];
    for (let r = 0; r < RINGS - 1; r++) {
      const b0 = r * SIDES;
      const b1 = (r + 1) * SIDES;
      for (let s = 0; s < SIDES; s++) {
        const sNext = (s + 1) % SIDES;
        indices.push(b0 + s, b1 + s, b1 + sNext);
        indices.push(b0 + s, b1 + sNext, b0 + sNext);
      }
    }
    const geo = this._regGeo(new THREE.BufferGeometry());
    this.mouseCablePosAttr = new THREE.BufferAttribute(positions, 3);
    this.mouseCableNormAttr = new THREE.BufferAttribute(normals, 3);
    this.mouseCablePosAttr.setUsage(THREE.DynamicDrawUsage);
    this.mouseCableNormAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("position", this.mouseCablePosAttr);
    geo.setAttribute("normal", this.mouseCableNormAttr);
    geo.setIndex(indices);

    const cableMat = this._regMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e2124,
        roughness: 0.44,
        metalness: 0.16,
      }),
    );
    this.mouseCableMesh = new THREE.Mesh(geo, cableMat);
    this.mouseCableMesh.name = "Dynamic_Cable_Mouse";
    this.mouseCableMesh.castShadow = true;
    this.mouseCableMesh.receiveShadow = true;
    this.mouseCableMesh.frustumCulled = false;
    this.mouseCableMesh.visible = false;
    this.scene.add(this.mouseCableMesh);

    this.mouseCablePts = Array.from({ length: RINGS }, () => new THREE.Vector3());
    this.mouseCableSmoothTmp = Array.from(
      { length: RINGS },
      () => new THREE.Vector3(),
    );

    if (typeof window !== "undefined") {
      this._onPointerMoveBound = (e: PointerEvent) => {
        if (this._glbDisposed) return;
        const w = Math.max(1, this.width || window.innerWidth);
        const h = Math.max(1, this.height || window.innerHeight);
        const nx = THREE.MathUtils.clamp((e.clientX / w) * 2 - 1, -1, 1);
        const ny = THREE.MathUtils.clamp((e.clientY / h) * 2 - 1, -1, 1);
        this.mouseNormX = nx;
        // Map full screen cursor sweep onto the right 30x22cm wool mousepad with natural forearm wrist arc
        this.mouseTargetX = 0.395 + nx * 0.074;
        this.mouseTargetZ = 0.205 + ny * 0.046 + nx * nx * 0.005;
        this.mouseActiveTimer = 0.85;
        if (!this.paused) {
          this.onWarmupStep?.();
        }
      };
      this._onPointerDownBound = (e: PointerEvent) => {
        if (this._glbDisposed || this.paused) return;
        if (e.button === 0) {
          this.mouseLeftHeld = true;
          this.mouseLeftImpulse = 1.0;
        } else if (e.button === 2) {
          this.mouseRightHeld = true;
          this.mouseRightImpulse = 1.0;
        } else if (e.button === 1) {
          this.mouseWheelVel = THREE.MathUtils.clamp(
            this.mouseWheelVel + 7.5,
            -22,
            22,
          );
        }
        this.mouseActiveTimer = 0.9;
        this.onWarmupStep?.();
      };
      this._onPointerUpBound = (e: PointerEvent) => {
        if (this._glbDisposed) return;
        if (e.button === 0) {
          this.mouseLeftHeld = false;
        } else if (e.button === 2) {
          this.mouseRightHeld = false;
        } else {
          this.mouseLeftHeld = false;
          this.mouseRightHeld = false;
        }
        if (!this.paused) {
          this.onWarmupStep?.();
        }
      };
      this._onWheelBound = (e: WheelEvent) => {
        if (this._glbDisposed || this.paused) return;
        this.mouseWheelVel = THREE.MathUtils.clamp(
          this.mouseWheelVel + e.deltaY * 0.045,
          -24,
          24,
        );
        this.mouseActiveTimer = Math.max(this.mouseActiveTimer, 0.7);
        this.onWarmupStep?.();
      };

      window.addEventListener("pointermove", this._onPointerMoveBound, {
        passive: true,
        capture: true,
      });
      window.addEventListener("pointerdown", this._onPointerDownBound, {
        passive: true,
        capture: true,
      });
      window.addEventListener("pointerup", this._onPointerUpBound, {
        passive: true,
        capture: true,
      });
      window.addEventListener("pointercancel", this._onPointerUpBound, {
        passive: true,
        capture: true,
      });
      window.addEventListener("wheel", this._onWheelBound, {
        passive: true,
        capture: true,
      });
    }
  }

  private _updateDynamicMouseCable(): void {
    if (
      !this.mouseRootObj ||
      !this.mouseCableMesh ||
      !this.mouseCablePosAttr ||
      !this.mouseCableNormAttr
    ) {
      return;
    }
    this.mouseRootObj.updateMatrixWorld(true);

    // P0: exact tip of front rubber strain-relief boot on `PBR_Prop_Mouse`
    this._cableP0.set(0, 0.0050, -0.0665);
    this.mouseRootObj.localToWorld(this._cableP0);

    // P1: 7.5 cm collinear forward exit along mouse nose so cord never kinks at the boot
    this._cableP1.set(0, 0.0042, -0.142);
    this.mouseRootObj.localToWorld(this._cableP1);

    // P2: relaxed S-curve slack bowing around the right flank of the twin-bell alarm clock `(0.44, -0.14)`
    this._cableP2.set(
      0.552 + (this.mouseCurX - 0.395) * 0.24,
      0.0034,
      -0.148 + (this.mouseCurZ - 0.205) * 0.14,
    );

    const RINGS = this.mouseCablePts.length;
    const SIDES = 8;
    const RADIUS = 0.0030;
    const p0 = this._cableP0;
    const p1 = this._cableP1;
    const p2 = this._cableP2;
    const p3 = this._cableP3;

    for (let i = 0; i < RINGS; i++) {
      const t = i / (RINGS - 1);
      const u = 1 - t;
      const b0 = u * u * u;
      const b1 = 3 * u * u * t;
      const b2 = 3 * u * t * t;
      const b3 = t * t * t;
      const pt = this.mouseCablePts[i];
      pt.set(
        b0 * p0.x + b1 * p1.x + b2 * p2.x + b3 * p3.x,
        b0 * p0.y + b1 * p1.y + b2 * p2.y + b3 * p3.y,
        b0 * p0.z + b1 * p1.z + b2 * p2.z + b3 * p3.z,
      );
      // Push interior cord samples smoothly around the twin-bell alarm clock base `(0.44, -0.14)`
      if (i >= 2 && i <= RINGS - 3) {
        const cdx = pt.x - 0.44;
        const cdz = pt.z - -0.14;
        const cDist = Math.hypot(cdx, cdz);
        const minR = 0.076;
        if (cDist < minR) {
          if (cDist < 1e-4 || cdx >= -0.02) {
            // Slide cord naturally around the right (+X) side of the clock
            const ang = Math.atan2(cdz, Math.max(0.015, cdx));
            pt.x = 0.44 + Math.cos(ang) * minR;
            pt.z = -0.14 + Math.sin(ang) * minR;
          } else {
            pt.x = 0.44 + (cdx / cDist) * minR;
            pt.z = -0.14 + (cdz / cDist) * minR;
          }
        }
      }
    }

    // Two light C2 smoothing passes on interior points so clock contact deflection stays organic
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 2; i < RINGS - 2; i++) {
        this.mouseCableSmoothTmp[i]
          .copy(this.mouseCablePts[i])
          .multiplyScalar(0.5)
          .addScaledVector(this.mouseCablePts[i - 1], 0.25)
          .addScaledVector(this.mouseCablePts[i + 1], 0.25);
      }
      for (let i = 2; i < RINGS - 2; i++) {
        this.mouseCablePts[i].copy(this.mouseCableSmoothTmp[i]);
      }
    }

    // Ground interior cord height cleanly onto the 4.0mm vintage cloth mousepad or bare honey-oak tabletop
    for (let i = 1; i < RINGS - 1; i++) {
      const pt = this.mouseCablePts[i];
      const onMat =
        pt.z > 0.096 && pt.z < 0.314 && pt.x > 0.266 && pt.x < 0.524;
      const floorY = (onMat ? 0.0040 : 0.0002) + RADIUS * 0.86;
      if (i <= 3) {
        const blend = i / 4;
        pt.y = THREE.MathUtils.lerp(pt.y, floorY, blend);
      } else {
        pt.y = Math.max(floorY, pt.y * 0.35 + floorY * 0.65);
      }
    }

    const posArr = this.mouseCablePosAttr.array as Float32Array;
    const normArr = this.mouseCableNormAttr.array as Float32Array;
    for (let i = 0; i < RINGS; i++) {
      const prev = this.mouseCablePts[Math.max(0, i - 1)];
      const next = this.mouseCablePts[Math.min(RINGS - 1, i + 1)];
      this._cableTan.subVectors(next, prev);
      if (this._cableTan.lengthSq() < 1e-10) {
        this._cableTan.set(0, 0, -1);
      } else {
        this._cableTan.normalize();
      }
      this._cableRight.crossVectors(this._cableTan, this._worldUp);
      if (this._cableRight.lengthSq() < 1e-8) {
        this._cableRight.set(1, 0, 0);
      } else {
        this._cableRight.normalize();
      }
      this._cableUp.crossVectors(this._cableRight, this._cableTan).normalize();

      const center = this.mouseCablePts[i];
      const baseIdx = i * SIDES * 3;
      for (let s = 0; s < SIDES; s++) {
        const ang = (s / SIDES) * Math.PI * 2;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        const nx = this._cableRight.x * ca + this._cableUp.x * sa;
        const ny = this._cableRight.y * ca + this._cableUp.y * sa;
        const nz = this._cableRight.z * ca + this._cableUp.z * sa;
        const o = baseIdx + s * 3;
        normArr[o] = nx;
        normArr[o + 1] = ny;
        normArr[o + 2] = nz;
        posArr[o] = center.x + nx * RADIUS;
        posArr[o + 1] = center.y + ny * RADIUS;
        posArr[o + 2] = center.z + nz * RADIUS;
      }
    }

    this.mouseCablePosAttr.needsUpdate = true;
    this.mouseCableNormAttr.needsUpdate = true;
    this.mouseCableMesh.visible = true;
  }

  private _updatePhysicalMouseLinkage(dt: number): void {
    if (!this.mouseRootObj) return;

    // Unconditionally stable substepped critically-damped 85g mouse mass-spring (`k=460, c=42`)
    const subSteps = Math.max(1, Math.ceil(dt / 0.01));
    const h = dt / subSteps;
    for (let s = 0; s < subSteps; s++) {
      const ax =
        (this.mouseTargetX - this.mouseCurX) * 460 - this.mouseVelX * 42;
      const az =
        (this.mouseTargetZ - this.mouseCurZ) * 460 - this.mouseVelZ * 42;
      this.mouseVelX += ax * h;
      this.mouseVelZ += az * h;
      this.mouseCurX = THREE.MathUtils.clamp(
        this.mouseCurX + this.mouseVelX * h,
        0.314,
        0.476,
      );
      this.mouseCurZ = THREE.MathUtils.clamp(
        this.mouseCurZ + this.mouseVelZ * h,
        0.153,
        0.258,
      );
    }

    // Ergonomic wrist-pivot yaw fan (+8 deg rest angle + natural forearm sweep & flick lead)
    const baseYaw = THREE.MathUtils.degToRad(8.0);
    const targetYaw =
      baseYaw -
      this.mouseNormX * 0.24 -
      THREE.MathUtils.clamp(this.mouseVelX * 0.20, -0.14, 0.14);
    this.mouseCurYaw = THREE.MathUtils.lerp(
      this.mouseCurYaw,
      targetYaw,
      1 - Math.exp(-dt * 24),
    );
    const microRoll = THREE.MathUtils.clamp(
      -this.mouseVelX * 0.018,
      -0.012,
      0.012,
    );

    this.mouseRootObj.position.set(this.mouseCurX, 0.0040, this.mouseCurZ);
    this.mouseRootObj.rotation.set(0, this.mouseCurYaw, microRoll);

    // Left & Right primary microswitch depression (-0.95mm travel around rear transverse seam hinge)
    this.mouseLeftImpulse = Math.max(0, this.mouseLeftImpulse - dt * 9.0);
    this.mouseRightImpulse = Math.max(0, this.mouseRightImpulse - dt * 9.0);
    const wantL = this.mouseLeftHeld ? 1.0 : this.mouseLeftImpulse;
    const wantR = this.mouseRightHeld ? 1.0 : this.mouseRightImpulse;
    this.mouseBtnLTravel = THREE.MathUtils.lerp(
      this.mouseBtnLTravel,
      wantL,
      1 - Math.exp(-dt * 44),
    );
    this.mouseBtnRTravel = THREE.MathUtils.lerp(
      this.mouseBtnRTravel,
      wantR,
      1 - Math.exp(-dt * 44),
    );
    if (this.mouseBtnLObj) {
      this.mouseBtnLObj.rotation.x = -0.032 * this.mouseBtnLTravel;
    }
    if (this.mouseBtnRObj) {
      this.mouseBtnRObj.rotation.x = -0.032 * this.mouseBtnRTravel;
    }

    // 24-tooth black rubber scroll wheel spin
    if (Math.abs(this.mouseWheelVel) > 0.001) {
      this.mouseWheelAngle += this.mouseWheelVel * dt;
      this.mouseWheelVel *= Math.exp(-dt * 13.5);
      if (Math.abs(this.mouseWheelVel) < 0.004) this.mouseWheelVel = 0;
      if (this.mouseWheelObj) {
        this.mouseWheelObj.rotation.x = this.mouseWheelAngle;
      }
    }

    // Authentic 2004 Microsoft IO1.1 IntelliEye crimson optical tail sensor:
    // flares bright crimson (`2.15`) during hand motion/clicks, dims gently to `0.62` standby after 0.85s idle!
    const speed = Math.hypot(this.mouseVelX, this.mouseVelZ);
    if (
      speed > 0.003 ||
      this.mouseBtnLTravel > 0.08 ||
      this.mouseBtnRTravel > 0.08 ||
      Math.abs(this.mouseWheelVel) > 0.04
    ) {
      this.mouseActiveTimer = Math.max(this.mouseActiveTimer, 0.85);
    } else {
      this.mouseActiveTimer = Math.max(0, this.mouseActiveTimer - dt);
    }
    const wantGlow = this.mouseActiveTimer > 0 ? 1.0 : 0.0;
    this.mouseSensorGlow = THREE.MathUtils.lerp(
      this.mouseSensorGlow,
      wantGlow,
      1 - Math.exp(-dt * (wantGlow > 0.5 ? 26 : 4.2)),
    );
    if (this.mouseOpticalMat) {
      this.mouseOpticalMat.emissiveIntensity = THREE.MathUtils.lerp(
        0.62,
        2.15,
        this.mouseSensorGlow,
      );
    }

    this.deskMascots?.setLiveMousePos(this.mouseCurX, this.mouseCurZ);

    if (
      Math.abs(this.mouseCurX - this.mouseLastCableX) > 0.00004 ||
      Math.abs(this.mouseCurZ - this.mouseLastCableZ) > 0.00004 ||
      Math.abs(this.mouseCurYaw - this.mouseLastCableYaw) > 0.0001
    ) {
      this.mouseLastCableX = this.mouseCurX;
      this.mouseLastCableZ = this.mouseCurZ;
      this.mouseLastCableYaw = this.mouseCurYaw;
      this._updateDynamicMouseCable();
    }
  }

  private _buildRecessedLcdGlassAndSteam(): void {
    const sw = MONITOR_SCREEN_W;
    const sh = MONITOR_SCREEN_H;
    const bezelGroup = new THREE.Group();
    bezelGroup.position.set(0, MONITOR_SCREEN_Y, MONITOR_SCREEN_Z);
    bezelGroup.rotation.set(MONITOR_TILT_X, 0, 0);
    this.scene.add(bezelGroup);

    // True 3D Depth-Buffer CRT Aperture Hole-Punch (`NoBlending`, `renderOrder = 10`):
    //   Recessed 2.2mm inside the watertight 3D CRT shadow-mask throat (`PBR_CrtInnerShadowMask`) so:
    //   - Curved front beige CRT bezels & 3D AI dolls closer in Z-depth preserve crisp MSAA edges via hardware depthTest.
    //   - Visible CRT glass area writes rgba(0, 0, 0, 0), revealing the live CSS3D Windows XP screen behind the canvas with zero air gaps!
    this.lcdHolePunchMat = this._regMat(
      new THREE.ShaderMaterial({
        vertexShader: /* glsl */ `
          void main() {
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uPowerOn;
          void main() {
            gl_FragColor = mix(vec4(0.012, 0.016, 0.022, 1.0), vec4(0.0, 0.0, 0.0, 0.0), uPowerOn);
          }
        `,
        uniforms: {
          uPowerOn: { value: 1.0 },
        },
        blending: THREE.NoBlending,
        transparent: false,
        depthTest: true,
        depthWrite: true,
        side: THREE.FrontSide,
        fog: false,
      }),
    );
    this.lcdHolePunchMesh = new THREE.Mesh(
      this._regGeo(new THREE.PlaneGeometry(sw + 0.006, sh + 0.006)),
      this.lcdHolePunchMat,
    );
    this.lcdHolePunchMesh.position.set(0, 0, -0.0022);
    this.lcdHolePunchMesh.renderOrder = 10;
    bezelGroup.add(this.lcdHolePunchMesh);

    if (typeof window !== "undefined") {
      const texLoader = new THREE.TextureLoader();
      const perlinTex = this._regTex(
        texLoader.load("/assets/wilderness/monitor/perlin.png", (pt) => {
          pt.wrapS = THREE.RepeatWrapping;
          pt.wrapT = THREE.RepeatWrapping;
          pt.needsUpdate = true;
          this.sharedPerlinTex = pt;
          if (this.grassMat) {
            this.grassMat.uniforms.tWindNoise.value = pt;
          }
          if (this.midGrassMat) {
            this.midGrassMat.uniforms.tWindNoise.value = pt;
          }
          if (this.countrysideHillMat) {
            this.countrysideHillMat.uniforms.tWindNoise.value = pt;
          }
          for (const bMat of this.bakedShaderMats) {
            bMat.uniforms.tWindNoise.value = pt;
          }
        }),
      );
      perlinTex.wrapS = THREE.RepeatWrapping;
      perlinTex.wrapT = THREE.RepeatWrapping;
      this.sharedPerlinTex = perlinTex;
      if (this.grassMat) {
        this.grassMat.uniforms.tWindNoise.value = perlinTex;
      }

      this.coffeeSteamMat = this._regMat(
        new THREE.ShaderMaterial({
          vertexShader: COFFEE_STEAM_VERT,
          fragmentShader: COFFEE_STEAM_FRAG,
          uniforms: {
            uTime: { value: 0 },
            uPerlinTexture: { value: perlinTex },
          },
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.CustomBlending,
          blendEquation: THREE.AddEquation,
          blendSrc: THREE.SrcAlphaFactor,
          blendDst: THREE.OneMinusSrcAlphaFactor,
          blendSrcAlpha: THREE.ZeroFactor,
          blendDstAlpha: THREE.OneFactor,
        }),
      );
      const steamGeo = this._regGeo(new THREE.PlaneGeometry(0.11, 0.34, 16, 48));
      steamGeo.translate(0, 0.17, 0);
      const steamMesh = new THREE.Mesh(steamGeo, this.coffeeSteamMat);
      steamMesh.position.set(0.74, 0.068, 0.16);
      this.scene.add(steamMesh);
    }
  }

  private _loadWoodlandClearingSceneGlb(): void {
    if (typeof window === "undefined") return;
    this.assetLoaded = false;
    this.onProgress?.(0.04);
    const fileLoader = new THREE.FileLoader();
    fileLoader.setResponseType("arraybuffer");
    fileLoader.load(
      MILLENNIUM_SCENE_GLB_URL,
      (data) => {
        if (this._glbDisposed) return;
        this._pendingGlbBuffer = data as ArrayBuffer;
        this._scheduleOrRunGlbParse();
      },
      (ev) => {
        const expectedBytes = ev.total > 0 ? ev.total : 10_500_000;
        const frac = THREE.MathUtils.clamp(ev.loaded / expectedBytes, 0.04, 0.94);
        this.onProgress?.(frac);
      },
      (err) => {
        console.warn("Failed to load millennium_dreamcore_scene.glb", err);
        this.assetLoaded = true;
        this.onProgress?.(1.0);
        this.onReady?.();
      },
    );
  }

  private _scheduleOrRunGlbParse(): void {
    if (this._glbDisposed || !this._pendingGlbBuffer) return;
    const now = typeof performance !== "undefined" ? performance.now() : 99999;
    if (this.paused && !this.inspecting && now < this.deferHeavyWorkUntil) {
      clearTimeout(this._glbParseTimer);
      this._glbParseTimer = window.setTimeout(
        () => this._scheduleOrRunGlbParse(),
        Math.max(16, Math.ceil(this.deferHeavyWorkUntil - now)),
      );
      return;
    }
    const buf = this._pendingGlbBuffer;
    this._pendingGlbBuffer = null;
    clearTimeout(this._glbParseTimer);
    this._glbParseTimer = 0;

    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const basePath = MILLENNIUM_SCENE_GLB_URL.slice(
      0,
      MILLENNIUM_SCENE_GLB_URL.lastIndexOf("/") + 1,
    );
    loader.parse(
      buf,
      basePath,
      (gltf) => {
        if (this._glbDisposed) return;
        const root = gltf.scene;
        let swayIdx = 0;
        const sharedBakedShaders = new Map<string, THREE.ShaderMaterial>();
        const foliageTopRoots = new Set<THREE.Object3D>();

        root.traverse((obj) => {
          const nm = obj.name;

          // Fallback safety: hide any legacy static baked keyboard if present
          if (nm.includes("Prop_Keyboard")) {
            obj.visible = false;
            return;
          }

          if (nm.startsWith("Foliage_") || nm.startsWith("InstStatic_")) {
            foliageTopRoots.add(obj);
          }

          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            if (
              !Array.isArray(mesh.material) &&
              (mesh.material as THREE.MeshBasicMaterial).isMeshBasicMaterial &&
              (mesh.material as THREE.MeshBasicMaterial).map &&
              ((mesh.material.name || "").includes("Baked_Unlit_") ||
                nm.includes("ForestGround") ||
                nm.startsWith("Forest_"))
            ) {
              const oldBm = mesh.material as THREE.MeshBasicMaterial;
              const bakedTex = oldBm.map!;
              bakedTex.colorSpace = THREE.NoColorSpace;
              if (!mesh.geometry.attributes.normal) {
                mesh.geometry.computeVertexNormals();
              }
              const isTerrain =
                nm.includes("ClearingTerrain") || nm.includes("ForestGround");
              const cacheKey = `${oldBm.name || bakedTex.uuid}::${isTerrain ? "terrain" : "prop"}`;
              let shMat = sharedBakedShaders.get(cacheKey);
              if (!shMat) {
                shMat = this._regMat(
                  new THREE.ShaderMaterial({
                    vertexShader: FOREST_GROUND_VERT,
                    fragmentShader: FOREST_GROUND_FRAG,
                    side: THREE.DoubleSide,
                    uniforms: {
                      tBaked: { value: bakedTex },
                      tWindNoise: { value: this.sharedPerlinTex },
                      uBakeTint: { value: new THREE.Color(0xffffff) },
                      uTime: { value: 0 },
                      uNight: { value: this.nightBlend },
                      uIsTerrain: { value: isTerrain ? 1.0 : 0.0 },
                      uFogColor: { value: this.curFogLinear.clone() },
                    },
                  }),
                );
                sharedBakedShaders.set(cacheKey, shMat);
                this.bakedShaderMats.push(shMat);
              }
              mesh.material = shMat;
            } else {
              const mats = Array.isArray(mesh.material)
                ? mesh.material
                : [mesh.material];
              const isDeckOrMat =
                nm.startsWith("Cedar_") ||
                nm.includes("WoolMat") ||
                nm.includes("Mousepad");
              mesh.receiveShadow = true;
              mesh.castShadow = !isDeckOrMat;
              mats.forEach((m) => {
                if (!m) return;
                if ((m as THREE.MeshBasicMaterial).isMeshBasicMaterial) {
                  const bm = m as THREE.MeshBasicMaterial;
                  bm.fog = true;
                  this.bakedMats.push(bm);
                } else if ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
                  const sm = m as THREE.MeshStandardMaterial;
                  const mLow = (sm.name || "").toLowerCase();
                  const isAlphaFoliage =
                    mLow.includes("leaves") ||
                    mLow.includes("twigs") ||
                    mLow.includes("celandine") ||
                    mLow.includes("flower") ||
                    mLow.includes("dandelion") ||
                    mLow.includes("weed") ||
                    mLow.includes("shrub") ||
                    mLow.includes("fern") ||
                    mLow.includes("grass");
                  // Never allow accidental KHR_materials_transmission to trigger a full-scene refraction pass or turn metal props invisible!
                  if ("transmission" in (sm as unknown as Record<string, unknown>)) {
                    (sm as unknown as { transmission: number }).transmission = 0;
                  }
                  if (isAlphaFoliage) {
                    // Photographic `meadow_2` olive-sage botanical foliage tint (ZERO saturated neon green!)
                    sm.alphaTest = 0.36;
                    sm.transparent = false;
                    sm.depthWrite = true;
                    sm.side = THREE.DoubleSide;
                    sm.roughness = 0.66;
                    sm.metalness = 0.0;
                    sm.color.setRGB(0.94, 0.96, 0.84);
                    sm.emissive.setRGB(0.008, 0.018, 0.008);
                    sm.emissiveIntensity = 1.0;
                    sm.envMapIntensity = 0.38;
                    if (!this.foliageStdMats.includes(sm)) {
                      this.foliageStdMats.push(sm);
                    }
                  } else {
                    const isClearGlass =
                      !mLow.includes("amberglass") &&
                      !mLow.includes("lantern") &&
                      (mLow.includes("glass") ||
                        mLow.includes("lens") ||
                        mLow.includes("window") ||
                        mLow.includes("acrylic") ||
                        (sm.transparent && sm.opacity < 0.92));
                    if (isClearGlass) {
                      sm.transparent = true;
                      sm.opacity = Math.min(
                        sm.opacity < 0.95 ? sm.opacity : 0.34,
                        0.38,
                      );
                      sm.depthWrite = false;
                      sm.side = THREE.DoubleSide;
                      sm.roughness = Math.min(sm.roughness, 0.16);
                      sm.metalness = Math.min(sm.metalness, 0.15);
                      sm.envMapIntensity = 1.25;
                    } else {
                      // Apply FrontSide culling specifically to thin double-walled metal desk props (cup, clock, lamp, lantern)
                      // while preserving DoubleSide on Mon_Interactive (whose imported vintage CRT shell has reversed winding)!
                      sm.transparent = false;
                      sm.depthWrite = true;
                      if (
                        mLow.includes("alarm_clock") ||
                        mLow.includes("stationery") ||
                        mLow.includes("desk_lamp") ||
                        mLow.includes("lantern_01_brass")
                      ) {
                        sm.side = THREE.FrontSide;
                      }
                      // Specular anti-aliasing floor on curved metallic rims prevents subpixel HDR firefly flicker
                      if (sm.metalness > 0.25 || sm.metalnessMap) {
                        sm.roughness = Math.max(sm.roughness, 0.26);
                      }
                      if (mLow.includes("honeyoak")) {
                        sm.envMapIntensity = 1.15;
                        sm.aoMapIntensity = 0.88;
                        if (sm.map) sm.map.anisotropy = 16;
                        if (sm.normalMap) sm.normalMap.anisotropy = 16;
                        if (sm.roughnessMap) sm.roughnessMap.anisotropy = 16;
                      } else if (
                        mLow.includes("hpbrushed") ||
                        mLow.includes("cdirid") ||
                        mLow.includes("ceramic") ||
                        mLow.includes("espresso")
                      ) {
                        sm.envMapIntensity = 1.25;
                        if (sm.map) sm.map.anisotropy = 8;
                        if (sm.normalMap) sm.normalMap.anisotropy = 8;
                      } else {
                        if (mLow.includes("mouseopticalcrimson")) {
                          this.mouseOpticalMat = sm;
                        } else if (mLow.includes("desk_lamp_arm_01_light")) {
                          this.lampBulbMat = sm;
                          sm.emissive.setHex(0xffbe6b);
                          sm.emissiveIntensity = 0.04;
                        }
                        sm.envMapIntensity = 0.94;
                        if (sm.map) sm.map.anisotropy = 8;
                        if (sm.normalMap) sm.normalMap.anisotropy = 8;
                        if (sm.roughnessMap) sm.roughnessMap.anisotropy = 8;
                      }
                    }
                  }
                  sm.fog = true;
                  sm.needsUpdate = true;
                }
              });
            }
          }

          if (nm.includes("Env_chair_seat")) {
            this.chairSeatObj = obj;
          } else if (nm.includes("second_hand")) {
            this.clockSecondHand = obj;
          } else if (nm.includes("minute_hand")) {
            this.clockMinuteHand = obj;
          } else if (nm === "PBR_Prop_Mouse") {
            this.mouseRootObj = obj;
            this.mouseLastCableX = -999;
            this.hotspots.push({
              mesh: obj,
              id: "mouse",
              notice: {
                zh: "光电鼠标正在同步你的手部动作：移动鼠标、点击左右键或滚轮都会实时跟着动",
                en: "2004 OPTICAL MOUSE LINKED · MOVES, CLICKS & SCROLLS WITH YOUR CURSOR",
              },
            });
          } else if (nm === "PBR_Mouse_BtnL") {
            this.mouseBtnLObj = obj;
          } else if (nm === "PBR_Mouse_BtnR") {
            this.mouseBtnRObj = obj;
          } else if (nm === "PBR_Mouse_Wheel") {
            this.mouseWheelObj = obj;
          }

          if (nm.startsWith("Mon_")) {
            this.monitorBlockers.push(obj);
            this.hotspots.push({
              mesh: obj,
              id: "monitor",
              notice: {
                zh: "已拉近复古 CRT 显示器，再点一次米白外框可退回桌面视角",
                en: "RETRO CRT FOCUSED · CLICK BEIGE BEZEL TO STEP BACK",
              },
            });
          } else if (nm === "Comp_computer") {
            this.hotspots.push({
              mesh: obj,
              id: "crt",
              notice: {
                zh: "千禧年旧主机：已切换 CRT 扫描线滤镜",
                en: "Y2K RETRO PC CASE: TOGGLED CRT SCANLINE FILTER",
              },
            });
          } else if (nm.startsWith("PH_DeskLamp_")) {
            this.hotspots.push({
              mesh: obj,
              id: "lamp",
              notice: {
                zh: "摇臂台灯：已切换白天 / 夜晚灯光",
                en: "DESK LAMP: TOGGLED DAYLIGHT / NIGHT LAMP",
              },
            });
          } else if (nm.startsWith("PH_Cassette_") || nm.startsWith("PH_Boombox_")) {
            this.hotspots.push({
              mesh: obj,
              id: "music",
              notice: {
                zh: "磁带机正在放背景音乐，可在屏幕播放器里切歌",
                en: "CASSETTE DECK PLAYING · SWITCH TRACKS IN REALPLAYER",
              },
            });
          } else if (nm.startsWith("PH_GamingConsole_")) {
            this.hotspots.push({
              mesh: obj,
              id: "console",
              notice: {
                zh: "老游戏机：打开「我的电脑 → D 盘」能玩隐藏关卡",
                en: "RETRO CONSOLE: OPEN MY COMPUTER -> DRIVE D: FOR HIDDEN GAME",
              },
            });
          }
        });

        // Batch all repeated `Foliage_*` trees/firs/shrubs/ferns/grass & `InstStatic_*` mossy boulders/stepping-stones/logs
        // into GPU `THREE.InstancedMesh` draw calls (rigid static rocks/logs keep zero wind wobble!)
        root.updateMatrixWorld(true);
        interface FoliageBatchBucket {
          geo: THREE.BufferGeometry;
          mat: THREE.Material;
          kind: "static" | "small" | "tree";
          matrices: THREE.Matrix4[];
          sourceMeshes: THREE.Mesh[];
          ownerRoots: Set<THREE.Object3D>;
        }
        const buckets = new Map<string, FoliageBatchBucket>();
        for (const fRoot of foliageTopRoots) {
          const rName = fRoot.name;
          const kind: "static" | "small" | "tree" =
            rName.startsWith("InstStatic_") || rName.startsWith("Foliage_MossyLog_")
              ? "static"
              : rName.includes("Fern") || rName.includes("Grass") || rName.includes("Shrub")
                ? "small"
                : "tree";
          fRoot.traverse((child) => {
            if (!(child as THREE.Mesh).isMesh || Array.isArray((child as THREE.Mesh).material)) {
              return;
            }
            const m = child as THREE.Mesh;
            const mat = m.material as THREE.Material;
            const key = `${m.geometry.uuid}::${mat.uuid}::${kind}`;
            let bucket = buckets.get(key);
            if (!bucket) {
              bucket = {
                geo: m.geometry,
                mat,
                kind,
                matrices: [],
                sourceMeshes: [],
                ownerRoots: new Set(),
              };
              buckets.set(key, bucket);
            }
            const instMat = m.matrixWorld.clone();
            if (
              fRoot.name.startsWith("Foliage_Dandelion") ||
              fRoot.name.startsWith("Foliage_Celandine")
            ) {
              instMat.scale(new THREE.Vector3(1.30, 1.46, 1.30));
            }
            bucket.matrices.push(instMat);
            bucket.sourceMeshes.push(m);
            bucket.ownerRoots.add(fRoot);
          });
        }

        // Plant Real 3D Poly Haven Countryside Groves, Meandering Pasture Hedgerows & Fieldstones (`13.5m .. 74m`)
        // directly onto the 3D rolling hills (`_evalCountrysideFloorY`) — zero extra draw calls, true 3D depth parallax!
        interface ArchetypeProto {
          localMinY: number;
          entries: { bucket: FoliageBatchBucket }[];
        }
        const captureArchetype = (prefix: string): ArchetypeProto | null => {
          for (const fRoot of foliageTopRoots) {
            if (!fRoot.name.startsWith(prefix)) continue;
            let localMinY = Infinity;
            const entries: { bucket: FoliageBatchBucket }[] = [];
            const kind: "static" | "small" | "tree" =
              prefix.startsWith("InstStatic_")
                ? "static"
                : prefix.includes("Shrub")
                  ? "small"
                  : "tree";
            fRoot.traverse((child) => {
              if (!(child as THREE.Mesh).isMesh || Array.isArray((child as THREE.Mesh).material)) {
                return;
              }
              const m = child as THREE.Mesh;
              if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
              if (m.geometry.boundingBox) {
                localMinY = Math.min(localMinY, m.geometry.boundingBox.min.y);
              }
              const key = `${m.geometry.uuid}::${(m.material as THREE.Material).uuid}::${kind}`;
              const bucket = buckets.get(key);
              if (bucket) entries.push({ bucket });
            });
            if (entries.length > 0 && Number.isFinite(localMinY)) {
              return { localMinY, entries };
            }
          }
          return null;
        };

        const oakProto = captureArchetype("Foliage_BroadleafOak_");
        const slenderProto = captureArchetype("Foliage_SlenderTree_");
        const shrubProto = captureArchetype("Foliage_Shrub_");
        const rockProto = captureArchetype("InstStatic_MossRock_");

        const tmpPos = new THREE.Vector3();
        const tmpQuat = new THREE.Quaternion();
        const tmpEuler = new THREE.Euler();
        const tmpScale = new THREE.Vector3();

        const pushGroundedProto = (
          proto: ArchetypeProto | null,
          x: number,
          z: number,
          sx: number,
          sy: number,
          yaw: number,
          tiltX: number,
          tiltZ: number,
          sink: number,
        ) => {
          if (!proto) return;
          const groundY = this._evalCountrysideFloorY(x, z);
          tmpPos.set(x, groundY - proto.localMinY * sy - sink, z);
          tmpEuler.set(tiltX, yaw, tiltZ);
          tmpQuat.setFromEuler(tmpEuler);
          tmpScale.set(sx, sy, sx);
          const mat4 = new THREE.Matrix4().compose(tmpPos, tmpQuat, tmpScale);
          for (const e of proto.entries) {
            e.bucket.matrices.push(mat4.clone());
          }
        };

        // Curated Multi-Plane 3D Countryside Tree Groves (Left knoll copse, Right slope trees with open sky gaps,
        // Mid-far valley parallax pair, and Distant horizon crest silhouettes — keeping central vista open!)
        const hillsideTrees: [
          kind: "oak" | "slender",
          x: number,
          z: number,
          s: number,
          yaw: number,
        ][] = [
          // Plane 1 Left Knoll & Farm-Lane Grove (`15m .. 34m`)
          ["oak",     -13.5, -16.2, 3.85, 0.7],
          ["slender", -18.2, -19.8, 3.45, 2.1],
          ["oak",     -23.5, -24.5, 4.25, 3.9],
          ["slender", -10.8, -24.2, 3.15, 5.1],
          ["oak",     -16.4, -31.0, 4.10, 1.4],
          ["slender", -27.0, -17.5, 3.55, 4.2],
          // Plane 1b Right Rolling Pasture Copse (`16m .. 38m`, airy spacing with hillside visible between trunks!)
          ["slender",  12.4, -16.8, 3.35, 1.8],
          ["oak",      18.6, -20.5, 4.05, 3.3],
          ["slender",  24.8, -18.2, 3.40, 0.5],
          ["oak",      14.8, -29.5, 3.95, 4.8],
          ["slender",  22.5, -32.8, 3.60, 2.6],
          ["oak",      29.5, -26.4, 4.30, 1.1],
          // Plane 2 Mid-Far Valley Ridge Parallax Trees (`40m .. 54m`)
          ["slender",  -8.4, -43.5, 3.50, 0.9],
          ["oak",     -19.5, -45.0, 4.35, 2.8],
          ["slender",  10.6, -45.5, 3.45, 4.1],
          ["oak",      21.0, -47.2, 4.20, 5.5],
          ["oak",     -32.0, -41.5, 4.45, 1.7],
          ["slender",  34.0, -42.0, 3.75, 3.0],
          // Plane 3 Distant Pastoral Horizon Crest Silhouettes (`58m .. 76m`)
          ["oak",     -26.0, -63.0, 4.55, 0.4],
          ["slender", -14.5, -66.5, 3.80, 2.2],
          ["slender",   5.8, -69.0, 3.65, 3.7],
          ["oak",      17.5, -65.0, 4.50, 5.0],
          ["oak",      31.5, -62.0, 4.65, 1.3],
          ["slender", -40.0, -58.0, 3.95, 4.5],
        ];
        for (const [tk, tx, tz, ts, tyaw] of hillsideTrees) {
          const proto = tk === "oak" ? oakProto : slenderProto;
          const sy = tk === "oak" ? ts * 1.09 : ts;
          pushGroundedProto(proto, tx, tz, ts, sy, tyaw, 0.015 * Math.sin(tyaw), -0.015 * Math.cos(tyaw), 0.08);
        }

        // Meandering 3D Pasture Hedgerow Bushes (`Foliage_Shrub`) along the farm-lane verge & hillside contours!
        let hSeed = 9041;
        const hRand = () => {
          hSeed = (hSeed * 16807) % 2147483647;
          return (hSeed - 1) / 2147483646;
        };
        // Left lane-side hedgerow cluster (`z = -12 .. -48m`)
        for (let i = 0; i < 24; i++) {
          const zf = 12.0 + i * 1.55 + (hRand() - 0.5) * 0.8;
          if (i % 5 === 2) continue;
          const s = zf - 7.5;
          const laneCenter = -6.2 - 3.6 * Math.sin(s * 0.075) - s * 0.42;
          const side = i % 3 === 0 ? 1.85 + hRand() * 1.2 : -(2.15 + hRand() * 2.4);
          const hx = laneCenter + side;
          const hz = -zf;
          const hs = 0.85 + hRand() * 0.65;
          pushGroundedProto(shrubProto, hx, hz, hs * 1.12, hs * 0.96, hRand() * Math.PI * 2, 0, 0, 0.05);
        }
        // Right hillside contour hedgerow (`x = +7.5 .. +32m, z = -13 .. -46m`)
        for (let i = 0; i < 26; i++) {
          const t = i / 25;
          if (i % 6 === 3) continue;
          const hx = 7.8 + t * 24.5 + (hRand() - 0.5) * 2.2;
          const hz = -13.5 - t * 31.0 + Math.sin(t * 5.2) * 2.8 + (hRand() - 0.5) * 1.4;
          const hs = 0.88 + hRand() * 0.72;
          pushGroundedProto(shrubProto, hx, hz, hs * 1.14, hs, hRand() * Math.PI * 2, 0, 0, 0.05);
        }
        // Scattered sun-warmed mossy fieldstones along the lane & hillside knolls (`11m .. 28m`)
        for (let i = 0; i < 14; i++) {
          const zf = 10.5 + i * 1.35;
          const s = zf - 7.5;
          const laneCenter = -6.2 - 3.6 * Math.sin(s * 0.075) - s * 0.42;
          const rx = i % 2 === 0 ? laneCenter - (1.45 + hRand() * 1.6) : 8.2 + hRand() * 11.5;
          const rz = -zf - hRand() * 1.8;
          const rs = 0.42 + hRand() * 0.48;
          pushGroundedProto(rockProto, rx, rz, rs * 1.15, rs * 0.82, hRand() * Math.PI * 2, (hRand() - 0.5) * 0.15, (hRand() - 0.5) * 0.15, 0.12 * rs);
        }

        const instancedRoots = new Set<THREE.Object3D>();
        const windMatCache = new Map<string, THREE.Material>();
        for (const [, bucket] of buckets) {
          if (bucket.matrices.length < 2) {
            if (bucket.kind !== "static") {
              for (const fRoot of bucket.ownerRoots) {
                this.foliageSwayNodes.push({
                  obj: fRoot,
                  rx: fRoot.rotation.x,
                  ry: fRoot.rotation.y,
                  rz: fRoot.rotation.z,
                  amp: bucket.kind === "small" ? 0.025 : 0.010,
                  freq: bucket.kind === "small" ? 1.25 : 0.68,
                  phase: swayIdx * 1.37,
                });
                swayIdx++;
              }
            }
            continue;
          }

          let batchMat: THREE.Material;
          if (bucket.kind === "static") {
            batchMat = bucket.mat;
          } else {
            const isSmall = bucket.kind === "small";
            const matKey = `${bucket.mat.uuid}::${bucket.kind}`;
            let swayMat = windMatCache.get(matKey);
            if (!swayMat) {
              const cloned = this._regMat(bucket.mat.clone());
              const isLeafCutout =
                (cloned as THREE.MeshStandardMaterial).isMeshStandardMaterial &&
                cloned.alphaTest > 0.05;
              if (isLeafCutout) {
                this.foliageStdMats.push(cloned as THREE.MeshStandardMaterial);
              }
              const amp = isSmall ? 0.020 : 0.016;
              const freq = isSmall ? 1.28 : 0.66;
              const heightScale = isSmall ? 1.10 : 0.28;
              const timeUni = this.foliageWindTimeUniform;
              const nightUni = this.foliageNightUniform;
              cloned.customProgramCacheKey = () =>
                `woodland-inst-wind-v2-${bucket.kind}-${isLeafCutout ? "leaf" : "bark"}`;
              cloned.onBeforeCompile = (shader) => {
                shader.uniforms.uFoliageTime = timeUni;
                shader.uniforms.uFoliageNight = nightUni;
                shader.vertexShader =
                  "uniform float uFoliageTime;\nvarying vec3 vFolWorldPos;\n" +
                  shader.vertexShader.replace(
                    "#include <project_vertex>",
                    `
                    vec4 mvPosition = vec4( transformed, 1.0 );
                    #ifdef USE_BATCHING
                      mvPosition = batchingMatrix * mvPosition;
                    #endif
                    #ifdef USE_INSTANCING
                      mvPosition = instanceMatrix * mvPosition;
                      float fPhase = instanceMatrix[3].x * 1.9 + instanceMatrix[3].z * 2.3;
                      float swayH = clamp((mvPosition.y + 0.76) * ${heightScale.toFixed(2)}, 0.0, 1.75);
                      float flutter = sin(uFoliageTime * 2.85 + mvPosition.x * 4.2 + mvPosition.y * 3.6 + mvPosition.z * 3.8) * 0.0055 * swayH;
                      mvPosition.x += sin(uFoliageTime * ${freq.toFixed(2)} + fPhase) * ${amp.toFixed(4)} * swayH + flutter;
                      mvPosition.z += cos(uFoliageTime * ${(freq * 0.78).toFixed(2)} + fPhase * 1.3) * ${(amp * 0.65).toFixed(4)} * swayH;
                    #endif
                    vFolWorldPos = mvPosition.xyz;
                    mvPosition = modelViewMatrix * mvPosition;
                    gl_Position = projectionMatrix * mvPosition;
                    `,
                  );
                if (isLeafCutout) {
                  shader.fragmentShader =
                    "uniform float uFoliageNight;\nvarying vec3 vFolWorldPos;\n" +
                    shader.fragmentShader
                      .replace(
                        "#include <color_fragment>",
                        `
                        #include <color_fragment>
                        float folCrownH = clamp((vFolWorldPos.y + 0.68) / 4.4, 0.0, 1.0);
                        float folVar = fract(sin(dot(floor(vFolWorldPos.xz * 0.45), vec2(12.9898, 78.233))) * 43758.5453);
                        vec3 innerShade = vec3(0.70, 0.80, 0.76);
                        vec3 sunCrown = mix(vec3(1.02, 1.06, 0.92), vec3(1.12, 1.08, 0.86), folVar);
                        diffuseColor.rgb *= mix(innerShade, sunCrown, smoothstep(0.06, 0.88, folCrownH));
                        `,
                      )
                      .replace(
                        "#include <emissivemap_fragment>",
                        `
                        #include <emissivemap_fragment>
                        vec3 folViewDir = normalize(cameraPosition - vFolWorldPos);
                        vec3 folSunDir = normalize(vec3(0.7219, 0.4523, -0.5237));
                        float folBackSun = pow(max(0.0, dot(folViewDir, -folSunDir)), 2.5) * smoothstep(0.10, 0.85, folCrownH);
                        totalEmissiveRadiance += diffuseColor.rgb * vec3(0.32, 0.38, 0.10) * folBackSun * (1.0 - uFoliageNight);
                        float dSageLamp = length(vFolWorldPos - vec3(0.63, 0.44, -0.43));
                        float sageLampPool = uFoliageNight * 0.72 / (1.0 + dSageLamp * dSageLamp * 1.55);
                        float moonCrownRim = uFoliageNight * smoothstep(0.32, 0.96, folCrownH) * 0.032;
                        totalEmissiveRadiance += diffuseColor.rgb * (vec3(1.42, 0.82, 0.36) * sageLampPool + vec3(0.26, 0.46, 0.70) * moonCrownRim);
                        `,
                      );
                }
              };
              swayMat = cloned;
              windMatCache.set(matKey, swayMat);
            }
            batchMat = swayMat;
          }

          const inst = new THREE.InstancedMesh(
            bucket.geo,
            batchMat,
            bucket.matrices.length,
          );
          for (let i = 0; i < bucket.matrices.length; i++) {
            inst.setMatrixAt(i, bucket.matrices[i]);
          }
          inst.instanceMatrix.needsUpdate = true;
          inst.frustumCulled = false;
          // Exclude distant wind-swaying tree canopies from desktop shadow map (ground/deck already uses smooth 60fps evalCanopyGobo!),
          // eliminating 50,000 shadow alpha-test tris/frame AND preventing leaf-shadow texel shimmer across glossy metal desk props!
          inst.castShadow = false;
          inst.receiveShadow = true;
          this.scene.add(inst);
          this.foliageInstMeshes.push(inst);

          for (const sm of bucket.sourceMeshes) sm.visible = false;
          for (const r of bucket.ownerRoots) instancedRoots.add(r);
        }

        for (const r of instancedRoots) {
          let allHidden = true;
          r.traverse((ch) => {
            if ((ch as THREE.Mesh).isMesh && ch.visible) allHidden = false;
          });
          if (allHidden && r.parent) {
            r.parent.remove(r);
          }
        }

        this.scene.add(root);
        this.assetLoaded = true;
        this.needsShaderWarmup = true;
        this._texturesCollected = false;
        this._warmupTexQueue.length = 0;
        this._warmFrameRendered = false;
        this._applyMoodToEnvironment();
        this.onProgress?.(1.0);
        this.onReady?.();
      },
      (err) => {
        console.warn("Failed to parse millennium_dreamcore_scene.glb", err);
        this.assetLoaded = true;
        this.onProgress?.(1.0);
        this.onReady?.();
      },
    );
  }

  private _buildCanopySunbeamsAndPollen(): void {
    // Photographic open-meadow golden pollen motes by day -> glowing fireflies at night (no artificial additive sunbeam fog quads!)
    const count = 96;
    const dustPositions = new Float32Array(count * 3);
    const dustSeeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      dustPositions[i * 3] = -3.4 + Math.random() * 6.8;
      dustPositions[i * 3 + 1] = -0.58 + Math.random() * 2.53;
      dustPositions[i * 3 + 2] = -2.8 + Math.random() * 4.8;
      dustSeeds[i] = Math.random();
    }
    const dustGeo = this._regGeo(new THREE.BufferGeometry());
    dustGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(dustPositions, 3),
    );
    dustGeo.setAttribute("aSeed", new THREE.BufferAttribute(dustSeeds, 1));
    this.dustMat = this._regMat(
      new THREE.ShaderMaterial({
        vertexShader: POLLEN_VERT,
        fragmentShader: POLLEN_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uNight: { value: 0 },
          uPointScale: { value: 360 },
          uColor: { value: new THREE.Color(0xfff6c8) },
          uOpacity: { value: 0.54 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendEquation: THREE.AddEquation,
        blendSrc: THREE.SrcAlphaFactor,
        blendDst: THREE.OneFactor,
        blendSrcAlpha: THREE.ZeroFactor,
        blendDstAlpha: THREE.OneFactor,
      }),
    );
    this.dustPoints = new THREE.Points(dustGeo, this.dustMat);
    this.dustPoints.frustumCulled = false;
    this.scene.add(this.dustPoints);
  }

  private _applyMoodToEnvironment(): void {
    const dayBake = new THREE.Color(0xffffff);
    const nightBake = new THREE.Color(0x56708a);
    dayBake.lerp(nightBake, this.nightBlend);
    for (const m of this.bakedMats) {
      m.color.copy(dayBake);
    }

    this.curFogLinear
      .copy(this.dayFogLinear)
      .lerp(this.nightFogLinear, this.nightBlend);
    this.woodlandFog.color.copy(this.curFogLinear);
    this.woodlandFog.density = THREE.MathUtils.lerp(0.0068, 0.018, this.nightBlend);
    this.scene.background = this.curFogLinear;
    this.scene.environmentIntensity = THREE.MathUtils.lerp(0.78, 0.22, this.nightBlend);

    if (this.skyMat) {
      (this.skyMat.uniforms.uFogColor.value as THREE.Color).copy(this.curFogLinear);
    }
    if (this.countrysideHillMat) {
      (this.countrysideHillMat.uniforms.uFogColor.value as THREE.Color).copy(this.curFogLinear);
      this.countrysideHillMat.uniforms.uNight.value = this.nightBlend;
    }
    if (this.grassMat) {
      (this.grassMat.uniforms.uFogColor.value as THREE.Color).copy(this.curFogLinear);
      this.grassMat.uniforms.uNight.value = this.nightBlend;
    }
    if (this.midGrassMat) {
      (this.midGrassMat.uniforms.uFogColor.value as THREE.Color).copy(this.curFogLinear);
      this.midGrassMat.uniforms.uNight.value = this.nightBlend;
    }
    for (const shMat of this.bakedShaderMats) {
      (shMat.uniforms.uBakeTint.value as THREE.Color).copy(dayBake);
      (shMat.uniforms.uFogColor.value as THREE.Color).copy(this.curFogLinear);
      shMat.uniforms.uNight.value = this.nightBlend;
    }

    this.foliageNightUniform.value = this.nightBlend;
    for (const fm of this.foliageStdMats) {
      fm.color.setRGB(
        THREE.MathUtils.lerp(0.94, 0.34, this.nightBlend),
        THREE.MathUtils.lerp(0.96, 0.46, this.nightBlend),
        THREE.MathUtils.lerp(0.84, 0.62, this.nightBlend),
      );
      fm.emissive.setRGB(
        THREE.MathUtils.lerp(0.008, 0.0015, this.nightBlend),
        THREE.MathUtils.lerp(0.018, 0.0040, this.nightBlend),
        THREE.MathUtils.lerp(0.008, 0.0075, this.nightBlend),
      );
      fm.envMapIntensity = THREE.MathUtils.lerp(0.38, 0.14, this.nightBlend);
    }

    if (this.dustMat) {
      this.workColor.setHex(0xfff6c8).lerp(this.nightFireflyColor, this.nightBlend);
      (this.dustMat.uniforms.uColor.value as THREE.Color).copy(this.workColor);
      this.dustMat.uniforms.uNight.value = this.nightBlend;
      this.dustMat.uniforms.uOpacity.value = THREE.MathUtils.lerp(
        0.52,
        0.88,
        this.nightBlend,
      );
    }
  }

  // ==========================================================================
  // Public Control Surface
  // ==========================================================================

  mountDeskMascots(mascots: XpMascotStage3D): void {
    if (this.deskMascots === mascots) return;
    this.deskMascots = mascots;
    this.scene.add(mascots.stageRoot);
    if (!this.monitorBlockers.includes(mascots.stageRoot)) {
      this.monitorBlockers.push(mascots.stageRoot);
    }
    mascots.setNightBlend(this.nightBlend);
  }

  isScreenPassThroughAt(
    ndc: { x: number; y: number },
    clientX: number,
    clientY: number,
  ): boolean {
    if (
      !this.monitorPowerOn ||
      this.paused ||
      this.walkProgress <= 0.35 ||
      !this.lcdHolePunchMesh
    ) {
      return false;
    }
    if (this.deskMascots?.isDraggingOrHitAt(clientX, clientY)) {
      return false;
    }
    this.raycaster.setFromCamera(
      this.pointerNdc.set(ndc.x, ndc.y),
      this.camera,
    );
    const targets: THREE.Object3D[] = [
      this.lcdHolePunchMesh,
      ...this.monitorBlockers,
    ];
    const hits = this.raycaster.intersectObjects(targets, true);
    return hits.length > 0 && hits[0].object === this.lcdHolePunchMesh;
  }

  resize(width: number, height: number, dpr: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.dpr = dpr;
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.composer.resize(this.width, this.height, dpr);
    if (this.dustMat) {
      this.dustMat.uniforms.uPointScale.value =
        (this.height * this.dpr * 0.5) /
        Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    }
  }

  toggleMood(): boolean {
    this.nightMode = !this.nightMode;
    this._shadowDirty = true;
    this.onSfx?.({ type: "tap" });
    return this.nightMode;
  }

  toggleApproachHalo(): boolean {
    // Smoothly toggle between Full Windows XP Screen Focus (0.96) and Default Screen+Keyboard Linkage Workstation (0.52)
    this.targetWalk = this.targetWalk > 0.76 ? 0.52 : 0.96;
    return this.targetWalk > 0.76;
  }

  stepWalk(delta: number): boolean {
    if (delta < 0 && this.targetWalk <= 0.015 && this.walkProgress <= 0.04) {
      return false;
    }
    this.targetWalk = THREE.MathUtils.clamp(this.targetWalk + delta * 0.62, 0, 1);
    return true;
  }

  setWalkTarget(v: number): void {
    this.targetWalk = THREE.MathUtils.clamp(v, 0, 1);
  }

  resetWalk(): void {
    this.walkProgress = 0.12;
    this.targetWalk = 0.52;
  }

  suspendCombat(paused: boolean, preview = false): void {
    this.paused = paused;
    this.inspecting = preview;
    if (paused && !preview && typeof performance !== "undefined") {
      this.deferHeavyWorkUntil = Math.max(
        this.deferHeavyWorkUntil,
        performance.now() + 2080,
      );
    } else {
      this.deferHeavyWorkUntil = 0;
      this._scheduleOrRunGlbParse();
    }
  }

  setSwordHand(_reversed: boolean): void {}

  setPortraitView(closeUp: boolean): void {
    this.targetWalk = closeUp ? 0.96 : 0.52;
  }

  configureKeyboard(cmd: {
    profile?: MechSwitchProfile;
    colorwayIdx?: number;
    autoType?: boolean | "toggle";
  }): void {
    if (cmd.profile) {
      this.mechKeyboard.setSwitchProfile(cmd.profile, true);
    }
    if (typeof cmd.colorwayIdx === "number") {
      this.mechKeyboard.setColorway(cmd.colorwayIdx, true);
    }
    if (cmd.autoType !== undefined) {
      this.mechKeyboard.setAutoType(cmd.autoType, true);
    }
  }

  setExternalMove(_dx: number, _dz: number): void {}

  queuePointer(ndc: { x: number; y: number }): void {
    this.pointerNdc.set(ndc.x, ndc.y);
    this.pointerDirty = true;
  }

  onPointerLeave(): void {
    this.hoveredHotspot = null;
    this.hoveredKeyIdx = -1;
    this.hoveredInteractive = false;
  }

  onClick(ndc: { x: number; y: number }): boolean {
    this.queuePointer(ndc);
    this._raycastProps();

    // 1. Direct click on any of the 82 3D mechanical keycaps -> depresses keycap, plays switch sound & types live on the XP screen!
    if (this.hoveredKeyIdx >= 0) {
      if (this.mechKeyboard.clickKeyByIndex(this.hoveredKeyIdx)) {
        if (this.targetWalk < 0.36) {
          this.targetWalk = 0.52; // Bring both monitor screen & 3D keyboard into clear linkage view!
        }
        return true;
      }
    }

    const hit = this.hoveredHotspot;

    // 2. When zoomed tightly on the monitor (focus mode): clicking silver bezel steps back to Default Screen+Keyboard Linkage view (0.52)!
    if (this.walkProgress > 0.76) {
      if (hit && hit.id !== "monitor") {
        this.onSfx?.({ type: "tap" });
        if (hit.id === "crt") this.crtFilterOn = !this.crtFilterOn;
        else if (hit.id === "lamp") this.nightMode = !this.nightMode;
        else if (hit.id === "music") this.bloomPulse = 0.55;
        else if (hit.id === "keyboard" || hit.id === "mouse") this.targetWalk = 0.52;
        this.onInteract?.(hit.notice);
        return true;
      }
      this.targetWalk = 0.52;
      this.onSfx?.({ type: "tap" });
      this.onInteract?.({
        zh: "已回到「屏幕与键盘」联动视角 · 敲击键盘或点按 3D 键帽可实时在屏幕记事本打字",
        en: "SCREEN & KEYBOARD LINKAGE VIEW · TYPE OR CLICK 3D KEYCAPS TO TYPE LIVE ON SCREEN",
      });
      return true;
    }

    // 3. In Forest Panorama (0.12) or Default Screen+Keyboard Linkage (0.52) view:
    if (!hit) return false;
    this.onSfx?.({ type: "tap" });

    if (hit.id === "monitor") {
      this.targetWalk = this.walkProgress < 0.36 ? 0.52 : 0.96;
    } else if (hit.id === "keyboard") {
      this.targetWalk = 0.52;
    } else if (hit.id === "mouse") {
      this.mouseLeftImpulse = 1.0;
      this.mouseActiveTimer = 1.1;
      if (this.targetWalk < 0.36) this.targetWalk = 0.52;
    } else if (hit.id === "crt") {
      this.crtFilterOn = !this.crtFilterOn;
    } else if (hit.id === "lamp") {
      this.nightMode = !this.nightMode;
    } else if (hit.id === "music") {
      this.bloomPulse = 0.55;
    } else if (hit.id === "console") {
      this.bloomPulse = 0.40;
    }
    this.onInteract?.(hit.notice);
    return true;
  }

  triggerAction(
    action:
      | 0
      | 1
      | 2
      | 3
      | "attack"
      | "dodge"
      | "heal"
      | "overdrive"
      | "temper"
      | "buyCrystal"
      | "restart",
  ): void {
    if (action === "dodge") {
      this.crtFilterOn = !this.crtFilterOn;
    } else if (action === "overdrive") {
      this.nightMode = !this.nightMode;
    } else if (action === 0) {
      this.bloomPulse = Math.max(this.bloomPulse, 0.25);
    } else if (action === 1) {
      this.mechKeyboard.cycleSwitchProfile();
    } else if (action === 2) {
      this.mechKeyboard.cycleColorway();
    } else if (action === 3) {
      this.mechKeyboard.toggleAutoType();
    }
  }

  private _raycastProps(): void {
    if (typeof window === "undefined") return;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);

    // Priority 1: O(1) faceIndex hit-test against single 82-keycap batched mesh (10 triangles per keycap)
    const keyHits = this.raycaster.intersectObject(
      this.mechKeyboard.keycapsBatchMesh,
      false,
    );
    if (keyHits.length > 0 && keyHits[0].faceIndex != null) {
      const kIdx = Math.floor(keyHits[0].faceIndex / 10);
      if (this.mechKeyboard.hasKeyAtIndex(kIdx)) {
        this.hoveredKeyIdx = kIdx;
        this.hoveredHotspot = null;
        this.hoveredInteractive = true;
        return;
      }
    }
    this.hoveredKeyIdx = -1;

    if (this.hotspots.length === 0) return;
    const objs = this.hotspots.map((h) => h.mesh);
    const hits = this.raycaster.intersectObjects(objs, true);
    if (hits.length === 0) {
      this.hoveredHotspot = null;
      this.hoveredInteractive = this.walkProgress > 0.72;
      return;
    }
    let cur: THREE.Object3D | null = hits[0].object;
    let matched: InteractiveHotspot | null = null;
    while (cur && !matched) {
      matched = this.hotspots.find((h) => h.mesh === cur) ?? null;
      cur = cur.parent;
    }
    this.hoveredHotspot = matched;
    this.hoveredInteractive = matched !== null || this.walkProgress > 0.72;
  }

  private _updateCamera(
    time: number,
    softPointer: { x: number; y: number },
    orbit: number,
    tilt: number,
  ): void {
    const w = this.walkProgress;

    // 3-Stage Poetic Camera Spline:
    //   w = 0.00..0.14 ("desk"):     Wide Sunlit Woodland Meadow, Ancient Oaks & Lake Vista
    //   w = 0.52 ("balanced"):       DEFAULT Screen + 3D Keyboard Linkage Framing (BOTH full 19" XP monitor AND full 82-key 3D keyboard centered!)
    //   w = 0.96..1.00 ("focus"):    Full 19" HP TCO '03 Windows XP Screen Close-Up (all 4 silver bezels clickable!)
    let baseX: number;
    let baseY: number;
    let baseZ: number;
    let lookX: number;
    let lookY: number;
    let lookZ: number;
    let fov: number;

    // Aspect-responsive framing:
    //   - Ultrawide (> 1.78): gently pull back so front honey-oak desk edge & 3D AI dolls stay visible head-to-toe.
    //   - Mobile Portrait (< 1.10, e.g. 390x844 = 0.462): pull back & center proportionally so the 0.60m Windows XP CRT,
    //     82-key 3D keyboard, oak tabletop props, and rolling 3D meadow hills frame completely without horizontal clipping!
    const wideExcess = Math.max(0, Math.min(0.45, this.camera.aspect - 1.78));
    const portraitDeficit =
      this.camera.aspect < 1.12
        ? Math.min(1.55, 1.12 / Math.max(0.40, this.camera.aspect) - 1.0)
        : 0;
    const isPortrait = portraitDeficit > 0.15;

    const panoX = THREE.MathUtils.lerp(1.95, 1.05, Math.min(1, portraitDeficit * 0.72));
    const panoY = 1.46 + portraitDeficit * 0.34;
    const panoZ = 3.95 + portraitDeficit * 1.38;

    const balX = THREE.MathUtils.lerp(0.10, 0.02, Math.min(1, portraitDeficit));
    const balZ = 1.38 + wideExcess * 0.52 + portraitDeficit * 0.98;
    const balY = 0.656 + wideExcess * 0.105 + portraitDeficit * 0.21;

    const focusZ = 0.762 + portraitDeficit * 0.74;
    const focusY = 0.498 + portraitDeficit * 0.042;
    const focusFov = isPortrait ? 42 : 36;

    if (w <= 0.52) {
      const t1 = smooth(0.02, 0.52, w);
      baseX = THREE.MathUtils.lerp(panoX, balX, t1);
      baseY = THREE.MathUtils.lerp(panoY, balY, t1);
      baseZ = THREE.MathUtils.lerp(panoZ, balZ, t1);

      lookX = THREE.MathUtils.lerp(-0.16, -0.01, t1);
      lookY = THREE.MathUtils.lerp(0.28, isPortrait ? 0.285 : 0.316, t1);
      lookZ = THREE.MathUtils.lerp(-0.14, 0.03, t1);
      fov = THREE.MathUtils.lerp(43, isPortrait ? 45 : 43, t1);
    } else {
      const t2 = smooth(0.52, 0.96, w);
      baseX = THREE.MathUtils.lerp(balX, 0.0, t2);
      baseY = THREE.MathUtils.lerp(balY, focusY, t2);
      baseZ = THREE.MathUtils.lerp(balZ, focusZ, t2);

      lookX = THREE.MathUtils.lerp(-0.01, 0.0, t2);
      lookY = THREE.MathUtils.lerp(isPortrait ? 0.285 : 0.316, MONITOR_SCREEN_Y - 0.004, t2);
      lookZ = THREE.MathUtils.lerp(0.03, MONITOR_SCREEN_Z, t2);
      fov = THREE.MathUtils.lerp(isPortrait ? 45 : 43, focusFov, t2);
    }

    const focusCurve = smooth(0.52, 0.96, w);
    const orbitScale = THREE.MathUtils.lerp(0.75, 0.0, focusCurve);
    const effOrbit = orbit * orbitScale;
    const effTilt = tilt * THREE.MathUtils.lerp(0.24, 0.0, focusCurve);

    // Lock camera 100% subpixel-still in monitor focus mode so CSS3DRenderer matrix3d edges never crawl or shimmer!
    const breathe = Math.sin(time * 0.55) * 0.006 * (1 - focusCurve);
    const px = softPointer.x * THREE.MathUtils.lerp(0.14, 0.0, focusCurve);
    const py = softPointer.y * THREE.MathUtils.lerp(0.08, 0.0, focusCurve);

    const dx = baseX - lookX;
    const dz = baseZ - lookZ;
    const cosO = Math.cos(effOrbit);
    const sinO = Math.sin(effOrbit);

    this.camera.position.set(
      lookX + dx * cosO + dz * sinO + px,
      baseY + effTilt + py + breathe,
      lookZ - dx * sinO + dz * cosO,
    );

    this._camLook.set(lookX, lookY, lookZ);
    this.camera.lookAt(this._camLook);
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld(true);
  }

  private _computeScreenProjection(): void {
    const hw = MONITOR_SCREEN_W * 0.5;
    const hh = MONITOR_SCREEN_H * 0.5;
    const cosT = Math.cos(MONITOR_TILT_X);
    const sinT = Math.sin(MONITOR_TILT_X);

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    const corners = [
      [-hw, -hh],
      [hw, -hh],
      [hw, hh],
      [-hw, hh],
    ];
    for (let i = 0; i < 4; i++) {
      const lx = corners[i][0];
      const ly = corners[i][1];
      this._projCorner
        .set(
          lx,
          MONITOR_SCREEN_Y + ly * cosT,
          MONITOR_SCREEN_Z + ly * sinT,
        )
        .project(this.camera);
      const sx = (this._projCorner.x * 0.5 + 0.5) * this.width;
      const sy = (-this._projCorner.y * 0.5 + 0.5) * this.height;
      if (sx < minX) minX = sx;
      if (sx > maxX) maxX = sx;
      if (sy < minY) minY = sy;
      if (sy > maxY) maxY = sy;
    }

    this.screenProjection.left = minX;
    this.screenProjection.top = minY;
    this.screenProjection.width = Math.max(64, maxX - minX);
    this.screenProjection.height = Math.max(48, maxY - minY);
    this.screenProjection.powerOn = this.monitorPowerOn;
    this.screenProjection.crtFilter = this.crtFilterOn;
    this.screenProjection.nightMode = this.nightMode;
    this.screenProjection.bloomBoost = this.bloomPulse;
    this.screenProjection.viewMode =
      this.walkProgress > 0.72
        ? "focus"
        : this.walkProgress > 0.35
          ? "balanced"
          : "desk";
    this.screenProjection.camX = this.camera.position.x;
    this.screenProjection.camY = this.camera.position.y;
    this.screenProjection.camZ = this.camera.position.z;
    this.screenProjection.camQuat = [
      this.camera.quaternion.x,
      this.camera.quaternion.y,
      this.camera.quaternion.z,
      this.camera.quaternion.w,
    ];
    this.screenProjection.camFov = this.camera.fov;
    this.screenProjection.screenWorldW = MONITOR_SCREEN_W;
    this.screenProjection.screenWorldH = MONITOR_SCREEN_H;
    this.screenProjection.screenWorldY = MONITOR_SCREEN_Y;
    this.screenProjection.screenWorldZ = MONITOR_SCREEN_Z;
    this.screenProjection.screenTiltX = MONITOR_TILT_X;
  }

  update(
    time: number,
    rawDt: number,
    motion: boolean,
    softPointer: { x: number; y: number },
    orbit: number,
    tilt: number,
    _portalVeil: number,
  ): void {
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    // Gentle, unhurried camera glide (damping = 2.8 instead of snappy 6.5!)
    const lerpRate = motion ? 1 - Math.exp(-dt * 2.85) : 1;
    this.walkProgress = THREE.MathUtils.lerp(
      this.walkProgress,
      this.targetWalk,
      lerpRate,
    );

    const prevNight = this.nightBlend;
    this.nightBlend = THREE.MathUtils.lerp(
      this.nightBlend,
      this.nightMode ? 1 : 0,
      1 - Math.exp(-dt * 3.5),
    );
    if (Math.abs(this.nightBlend - prevNight) > 0.0005) {
      this._applyMoodToEnvironment();
    }

    this.crtBlend = THREE.MathUtils.lerp(
      this.crtBlend,
      this.crtFilterOn ? 1 : 0,
      1 - Math.exp(-dt * 7.5),
    );
    this.bloomPulse = Math.max(0, this.bloomPulse - dt * 1.15);

    this.skyMat.uniforms.uTime.value = time;
    this.skyMat.uniforms.uNight.value = this.nightBlend;
    this.countrysideHillMat.uniforms.uTime.value = time;
    this.grassMat.uniforms.uTime.value = time;
    this.midGrassMat.uniforms.uTime.value = time;
    for (const shMat of this.bakedShaderMats) {
      shMat.uniforms.uTime.value = time;
    }
    if (this.coffeeSteamMat) {
      this.coffeeSteamMat.uniforms.uTime.value = time;
    }

    this.mechKeyboard.update(dt, time);
    this._updatePhysicalMouseLinkage(dt);

    this.sunLight.intensity = THREE.MathUtils.lerp(2.95, 0.35, this.nightBlend);
    this.sunLight.color
      .setHex(0xfff5dc)
      .lerp(this.nightSunColor, this.nightBlend);
    this.hemiLight.intensity = THREE.MathUtils.lerp(1.85, 0.52, this.nightBlend);
    this.fillDirLight.intensity = THREE.MathUtils.lerp(1.35, 0.28, this.nightBlend);
    this.deskLampLight.intensity = THREE.MathUtils.lerp(
      0.04,
      3.35,
      this.nightBlend,
    );
    if (this.lampBulbMat) {
      this.lampBulbMat.emissiveIntensity = THREE.MathUtils.lerp(
        0.04,
        2.85,
        this.nightBlend,
      );
    }
    this.screenBounceLight.intensity = this.monitorPowerOn
      ? THREE.MathUtils.lerp(0.45, 0.95, this.nightBlend) + this.bloomPulse * 0.4
      : 0.02;

    if (motion && !this.paused) {
      this.foliageWindTimeUniform.value = time;
      if (this.dustMat) {
        this.dustMat.uniforms.uTime.value = time;
      }
      for (let i = 0; i < this.foliageSwayNodes.length; i++) {
        const fn = this.foliageSwayNodes[i];
        const w1 = Math.sin(time * fn.freq + fn.phase) * fn.amp;
        const w2 = Math.cos(time * (fn.freq * 0.78) + fn.phase * 1.3) * fn.amp * 0.65;
        fn.obj.rotation.x = fn.rx + w1;
        fn.obj.rotation.z = fn.rz + w2;
      }

      if (this.chairSeatObj) {
        this.chairSeatObj.rotation.y = Math.sin(time * 0.50) * 0.055;
      }
      if (this.clockSecondHand) {
        this.clockSecondHand.rotation.z = -time * (Math.PI / 30);
      }
      if (this.clockMinuteHand) {
        this.clockMinuteHand.rotation.z = -time * (Math.PI / 1800);
      }
    }

    this._updateCamera(time, softPointer, orbit, tilt);
    if (this.dustMat) {
      this.dustMat.uniforms.uPointScale.value =
        (this.height * this.dpr * 0.5) /
        Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5));
    }
    this._computeScreenProjection();

    if (this.lcdHolePunchMat) {
      this.lcdHolePunchMat.uniforms.uPowerOn.value = this.monitorPowerOn
        ? 1.0
        : 0.0;
    }
    this.deskMascots?.setNightBlend(this.nightBlend);

    if (this.pointerDirty) {
      this.pointerDirty = false;
      this._raycastProps();
    }
  }

  private _ensureEnvMap(renderer: THREE.WebGLRenderer): void {
    if (this.envMapRT) return;
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileCubemapShader();
    const envScene = new THREE.Scene();
    const envGeo = new THREE.SphereGeometry(20, 24, 16);
    const envDome = new THREE.Mesh(envGeo, this.skyMat);
    envScene.add(envDome);
    this.envMapRT = pmrem.fromScene(envScene, 0.025);
    envGeo.dispose();
    pmrem.dispose();
    this.scene.environment = this.envMapRT.texture;
    this.scene.environmentIntensity = THREE.MathUtils.lerp(
      0.82,
      0.24,
      this.nightBlend,
    );
  }

  private _collectSceneTextures(): void {
    this._texturesCollected = true;
    const seen = new Set<THREE.Texture>();
    const pushTex = (t: unknown) => {
      if (
        t &&
        (t as THREE.Texture).isTexture &&
        (t as THREE.Texture).image &&
        !seen.has(t as THREE.Texture)
      ) {
        seen.add(t as THREE.Texture);
      }
    };
    this.scene.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh && !(obj as THREE.Points).isPoints) return;
      const rawMat = (obj as THREE.Mesh).material;
      const mats = Array.isArray(rawMat) ? rawMat : [rawMat];
      for (const m of mats) {
        if (!m) continue;
        const rec = m as unknown as Record<string, unknown>;
        pushTex(rec.map);
        pushTex(rec.normalMap);
        pushTex(rec.roughnessMap);
        pushTex(rec.metalnessMap);
        pushTex(rec.aoMap);
        pushTex(rec.emissiveMap);
        pushTex(rec.alphaMap);
        if ((m as THREE.ShaderMaterial).uniforms) {
          for (const u of Object.values((m as THREE.ShaderMaterial).uniforms)) {
            if (u) pushTex(u.value);
          }
        }
      }
    });
    this._warmupTexQueue = [...seen];
  }

  private _renderSceneNow(renderer: THREE.WebGLRenderer): void {
    const prevShadowEnabled = renderer.shadowMap.enabled;
    const prevShadowType = renderer.shadowMap.type;
    renderer.shadowMap.enabled = !this.nightMode;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.composer.render(
      renderer,
      this.scene,
      this.camera,
      this.skyMat.uniforms.uTime.value,
      0,
      this.bloomPulse,
      this.crtBlend,
      this.nightMode,
    );
    renderer.shadowMap.enabled = prevShadowEnabled;
    renderer.shadowMap.type = prevShadowType;
  }

  render(renderer: THREE.WebGLRenderer): void {
    // Progressive time-sliced GPU warmup while covered by the opaque LINK START overlay:
    // spreads PMREM, ~120 WebP texture uploads (6/frame), and KHR_parallel_shader_compile
    // across frames so neither the 00:02->00:01->00:00 countdown nor warp tunnel ever drops a frame.
    if (this.paused && !this.inspecting) {
      if (!this.assetLoaded) return;
      if (!this.envMapRT) {
        this._ensureEnvMap(renderer);
        return;
      }
      if (!this._texturesCollected) {
        this._collectSceneTextures();
      }
      if (this._warmupTexQueue.length > 0) {
        const batch = Math.min(6, this._warmupTexQueue.length);
        for (let i = 0; i < batch; i++) {
          const tex = this._warmupTexQueue.pop()!;
          renderer.initTexture(tex);
        }
        return;
      }
      if (this.needsShaderWarmup) {
        if (!this._compileInFlight) {
          const asyncCompiler = (
            renderer as unknown as {
              compileAsync?: (
                s: THREE.Object3D,
                c: THREE.Camera,
              ) => Promise<unknown>;
            }
          ).compileAsync;
          if (typeof asyncCompiler === "function") {
            this._compileInFlight = true;
            asyncCompiler
              .call(renderer, this.scene, this.camera)
              .then(() => {
                this._compileInFlight = false;
                this.needsShaderWarmup = false;
                if (!this._glbDisposed) this.onWarmupStep?.();
              })
              .catch(() => {
                this._compileInFlight = false;
                this.needsShaderWarmup = false;
                if (!this._glbDisposed) this.onWarmupStep?.();
              });
          } else {
            this.needsShaderWarmup = false;
            renderer.compile(this.scene, this.camera);
          }
        }
        return;
      }
      if (!this._warmFrameRendered) {
        this._renderSceneNow(renderer);
        this._warmFrameRendered = true;
      }
      return;
    }

    this._ensureEnvMap(renderer);
    this._texturesCollected = true;
    this._warmupTexQueue.length = 0;
    if (this.needsShaderWarmup && !this._compileInFlight) {
      this.needsShaderWarmup = false;
      renderer.compile(this.scene, this.camera);
    }
    this._renderSceneNow(renderer);
    this._warmFrameRendered = true;
  }

  getGameSnapshot(): SaoGameSnapshot {
    return {
      floor: 2004,
      wave: 1,
      maxWaves: 1,
      playerLevel: 99,
      playerHp: 2004,
      playerMaxHp: 2004,
      playerSp: 100,
      playerMaxSp: 100,
      playerAtk: 512,
      weaponLevel: 5,
      temperCost: 0,
      healCrystals: 3,
      maxHealCrystals: 5,
      crystalCost: 0,
      overdrive: 100,
      overdriveActive: this.crtFilterOn,
      combo: 0,
      comboTimer: 0,
      scoreCol: 2004,
      scoreExp: 2004,
      skillCooldowns: [0, 0, 0, 0],
      skillMaxCooldowns: [1, 1, 1, 1],
      skillSpCosts: [0, 0, 0, 0],
      dodgeCooldown: 0,
      activeSkillName: null,
      targetEnemy: null,
      phase: "combat",
      banner: null,
      damages: [],
      millennium: this.screenProjection,
    };
  }

  dispose(): void {
    this._glbDisposed = true;
    this._pendingGlbBuffer = null;
    clearTimeout(this._glbParseTimer);
    if (typeof window !== "undefined") {
      if (this._onKeyDownBound) {
        window.removeEventListener("keydown", this._onKeyDownBound);
      }
      if (this._onKeyUpBound) {
        window.removeEventListener("keyup", this._onKeyUpBound);
      }
      if (this._onPointerMoveBound) {
        window.removeEventListener("pointermove", this._onPointerMoveBound, {
          capture: true,
        });
      }
      if (this._onPointerDownBound) {
        window.removeEventListener("pointerdown", this._onPointerDownBound, {
          capture: true,
        });
      }
      if (this._onPointerUpBound) {
        window.removeEventListener("pointerup", this._onPointerUpBound, {
          capture: true,
        });
        window.removeEventListener("pointercancel", this._onPointerUpBound, {
          capture: true,
        });
      }
      if (this._onWheelBound) {
        window.removeEventListener("wheel", this._onWheelBound, {
          capture: true,
        });
      }
    }
    this.mechKeyboard.dispose();
    this.composer.dispose();
    this.sunLight.shadow.map?.dispose();
    if (this.envMapRT) {
      this.envMapRT.dispose();
      this.envMapRT = null;
      this.scene.environment = null;
    }
    this.foliageInstMeshes.forEach((im) => im.dispose());
    this.disposables.geos.forEach((g) => g.dispose());
    this.disposables.mats.forEach((m) => m.dispose());
    this.disposables.texs.forEach((t) => t.dispose());
  }
}
