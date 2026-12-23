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
  "/assets/wilderness/millennium_dreamcore_scene.glb?v=2004forest4";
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
  void main() {
    vec4 a = texture2D(tDiffuse, vUv + uTexelSize * vec2(-1.0, -1.0));
    vec4 b = texture2D(tDiffuse, vUv + uTexelSize * vec2( 1.0, -1.0));
    vec4 c = texture2D(tDiffuse, vUv + uTexelSize * vec2(-1.0,  1.0));
    vec4 d = texture2D(tDiffuse, vUv + uTexelSize * vec2( 1.0,  1.0));
    vec3 col = (a.rgb * a.a + b.rgb * b.a + c.rgb * c.a + d.rgb * d.a) * 0.25;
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

  void main() {
    vec2 uv = vUv;
    vec4 centerSample = texture2D(tScene, uv);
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
    // Disable radial chromatic offset across the 3D silver-bezel-to-LCD hole-punch alpha boundary!
    float interiorMask = step(0.99, min(alpha, min(sPlus.a, sMinus.a)));
    vec3 unpremultCenter = alpha > 0.001 ? (centerSample.rgb / alpha) : vec3(0.0);
    vec3 hdr = mix(unpremultCenter, vec3(sPlus.r, centerSample.g, sMinus.b), interiorMask);

    vec3 bloom = texture2D(tBloom, uv).rgb;
    vec3 col = (hdr + bloom * uBloomStrength) * uExposure;
    col = acesFilm(col);

    // Lively-Crossing & Akella Color Science: lift dark shadows with cool sky-blue/teal fill (never crushed black!)
    // while keeping sunlit foliage & warm oak golden and breathable.
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col += vec3(0.010, 0.022, 0.036) * (1.0 - smoothstep(0.0, 0.44, luma));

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
    for (int i = 0; i < 5; i++) {
      s += a * vnoise(p);
      p = p * 2.06 + vec2(5.7, 2.9);
      a *= 0.50;
    }
    return s;
  }

  // Shared Akella 12-Feather x Lively-Crossing Luminous Summer Sky, 3-Tone Cumulonimbus Clouds & Distant Valley!
  vec3 evalLuminousSkyAndValley(vec3 rawDir, float time, float nightAmt, vec3 fogColor) {
    vec3 dir = normalize(rawDir);
    float y = dir.y;
    float az = atan(dir.z, dir.x);

    // 1. Akella / Shinkai Royal Cobalt -> Vibrant Cerulean -> Warm Summer Horizon Mist (Linear RGB!)
    vec3 dayZenith  = vec3(0.012, 0.078, 0.480); // #1048B8 cobalt
    vec3 dayMid     = vec3(0.072, 0.285, 0.780); // #478FE8 summer azure
    vec3 dayHorizon = vec3(0.420, 0.680, 0.920); // #A9D8F8 luminous sky haze

    vec3 nightZenith  = vec3(0.004, 0.012, 0.048);
    vec3 nightMid     = vec3(0.014, 0.042, 0.115);
    vec3 nightHorizon = vec3(0.036, 0.088, 0.165);

    vec3 zenith  = mix(dayZenith, nightZenith, nightAmt);
    vec3 mid     = mix(dayMid, nightMid, nightAmt);
    vec3 horizon = mix(dayHorizon, nightHorizon, nightAmt);

    float upT = clamp(y, -0.02, 1.0);
    vec3 sky = mix(horizon, mid, smoothstep(-0.01, 0.12, upT));
    sky = mix(sky, zenith, smoothstep(0.11, 0.38, upT));

    // Twinkling summer night stars when nightAmt > 0.2
    if (nightAmt > 0.15 && y > 0.04) {
      vec2 suv = vec2(az * 24.0, y * 46.0);
      float st = hash21(floor(suv));
      if (st > 0.986) {
        float tw = 0.55 + 0.45 * sin(time * 2.6 + st * 90.0);
        sky += vec3(0.65, 0.78, 1.0) * tw * nightAmt * smoothstep(0.04, 0.22, y);
      }
    }

    // 2. Akella 3-Tone Painterly Cumulonimbus Cloud Banks billowing clearly through the canopy arches!
    if (y > -0.02) {
      vec2 cuv = vec2(az * 2.6 + time * 0.0055, (y + 0.03) * 5.4);
      float nBase = fbmCloud(cuv);
      float nDet  = fbmCloud(cuv * 2.4 - vec2(time * 0.004, 0.15));
      float puff  = nBase * 0.70 + nDet * 0.30;
      float heightEnv = smoothstep(-0.01, 0.045, y) * (1.0 - smoothstep(0.15, 0.36, y));
      float density = puff * heightEnv * 1.62;

      if (density > 0.35) {
        float cloudAlpha = smoothstep(0.35, 0.44, density);
        // 3 crisp painterly gouache value steps: royal periwinkle shade -> azure mid -> luminous sunlit cream crest!
        vec3 cShade = mix(vec3(0.15, 0.36, 0.74), vec3(0.03, 0.07, 0.15), nightAmt);
        vec3 cMid   = mix(vec3(0.56, 0.76, 0.96), vec3(0.08, 0.15, 0.26), nightAmt);
        vec3 cLight = mix(vec3(1.04, 1.01, 0.96), vec3(0.22, 0.34, 0.50), nightAmt);

        float litGrad = smoothstep(0.40, 0.60, puff + y * 0.42);
        vec3 cCol = mix(cShade, cMid, smoothstep(0.18, 0.48, litGrad));
        cCol = mix(cCol, cLight, smoothstep(0.50, 0.72, litGrad));
        sky = mix(sky, cCol, cloudAlpha * 0.96);
      }
    }

    // 3. Breathing Radial Starburst Sun by Day + Serene Silver Woodland Moon & Lunar Halo by Night!
    vec3 sunDir = normalize(vec3(-0.54, 0.48, -0.69));
    float sunCos = max(0.0, dot(dir, sunDir));
    float breath = 0.94 + 0.06 * sin(time * 1.3);
    vec3 sunRight = normalize(cross(sunDir, vec3(0.0, 1.0, 0.0)));
    vec3 sunUp = cross(sunRight, sunDir);
    float rayAng = atan(dot(dir, sunUp), dot(dir, sunRight)) + time * 0.03;
    float rays = pow(0.5 + 0.5 * cos(rayAng * 12.0), 6.0) * pow(sunCos, 16.0) * 0.35;
    float core = smoothstep(0.9965, 0.9994, sunCos) * 1.6 + pow(sunCos, 9.0) * 0.42 * breath;
    sky += vec3(1.0, 0.93, 0.75) * (core + rays) * (1.0 - nightAmt);

    if (nightAmt > 0.05 && y > 0.02) {
      vec3 moonDir = normalize(vec3(-0.46, 0.34, -0.82));
      float moonCos = max(0.0, dot(dir, moonDir));
      float moonDisc = smoothstep(0.99915, 0.99955, moonCos);
      float moonHalo = pow(moonCos, 22.0) * 0.34 + pow(moonCos, 6.5) * 0.085;
      sky += (vec3(0.86, 0.92, 1.02) * moonDisc * 1.35 + vec3(0.16, 0.30, 0.50) * moonHalo) * nightAmt;
    }

    // 4. Layered Distant Alpine/Temperate Valley Hills & Serrated Conifer Pine Treeline Horizon!
    float hill1 = 0.064 + 0.028 * sin(az * 3.0 + 0.8) + 0.015 * cos(az * 7.0 - 0.4);
    float pineSpire = (
      0.5 + 0.5 * sin(az * 68.0 + sin(az * 17.0) * 1.6)
    ) * 0.0075 + (0.5 + 0.5 * cos(az * 124.0)) * 0.0042;
    float hill2 = 0.025 + 0.018 * sin(az * 5.0 - 1.2) + 0.010 * sin(az * 13.0) + pineSpire;
    if (y < hill1) {
      vec3 farHillDay = vec3(0.15, 0.36, 0.46); // Cool aerial-haze teal mountain ridge
      vec3 farHillNight = vec3(0.015, 0.038, 0.068);
      float h1Mask = smoothstep(hill1, hill1 - 0.013, y);
      sky = mix(sky, mix(farHillDay, farHillNight, nightAmt), h1Mask * 0.86);
    }
    if (y < hill2) {
      // Multi-layered distant pine & broadleaf forest foothills along the far lake bank
      float treeBump = 0.5 + 0.5 * sin(az * 46.0 + sin(az * 11.0) * 2.0);
      vec3 midWoodDay = mix(vec3(0.085, 0.245, 0.185), vec3(0.225, 0.455, 0.165), treeBump * 0.72);
      vec3 midWoodNight = mix(vec3(0.009, 0.024, 0.038), vec3(0.016, 0.038, 0.056), treeBump * 0.5);
      float h2Mask = smoothstep(hill2, hill2 - 0.007, y);
      sky = mix(sky, mix(midWoodDay, midWoodNight, nightAmt), h2Mask * 0.95);
    }

    // 5. Lower Meadow Valley Continuation below horizon
    if (y < 0.0) {
      vec3 farMeadowDay = mix(vec3(0.20, 0.41, 0.15), fogColor, 0.44);
      vec3 farMeadowNight = mix(vec3(0.010, 0.024, 0.034), fogColor, 0.58);
      vec3 gCol = mix(farMeadowDay, farMeadowNight, nightAmt);
      sky = mix(sky, gCol, smoothstep(0.0, -0.14, y));
    }

    // Soft lakeside morning/moonlit mist ribbon hugging the distant conifer shoreline
    float mistBand = exp(-pow((y - 0.007) * 16.5, 2.0)) * mix(0.18, 0.24, nightAmt);
    sky = mix(sky, fogColor, mistBand);
    return sky;
  }

  // Comfort-Site Animated Wind-Drifting Dappled Tree-Canopy Leaf Gobo (1.0 = sunlit patch, 0.0 = cool leaf shade)
  float evalCanopyGobo(vec2 worldXZ, float time) {
    vec2 w1 = worldXZ * 0.95 + vec2(time * 0.11, -time * 0.08);
    vec2 w2 = worldXZ * 2.15 - vec2(time * 0.16, time * 0.12);
    float g = vnoise(w1) * 0.62 + vnoise(w2) * 0.38;
    return smoothstep(0.36, 0.66, g);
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

    // Isolate ONLY the horizontal clearing terrain sheet (y < -0.58, |normal.y| > 0.90)
    // inside Static_Atlas_ForestGround_2K so standing mossy oak trunks & boulders preserve 100% of their bark & stone detail!
    float terrainSheetMask = uIsTerrain
      * smoothstep(0.88, 0.97, abs(vNormalW.y))
      * (1.0 - smoothstep(-0.61, -0.53, vWorldPos.y));

    float rad = length(vWorldPos.xz);
    float outerMeadow = smoothstep(1.52, 2.35, rad) * terrainSheetMask;

    // Transform outer ground into richly textured mossy clover, woodland humus & dappled meadow turf!
    float patchN = vnoise(vWorldPos.xz * 0.75);
    float cloverMicro = vnoise(vWorldPos.xz * 4.2) * 0.62 + vnoise(vWorldPos.xz * 13.5) * 0.38;
    vec3 humusLoam   = vec3(0.082, 0.095, 0.058);
    vec3 meadowShade = vec3(0.058, 0.188, 0.105);
    vec3 meadowSun   = vec3(0.235, 0.470, 0.130);
    float gobo = evalCanopyGobo(vWorldPos.xz, uTime);
    vec3 liveMeadow = mix(meadowShade, meadowSun, clamp(gobo * 0.76 + patchN * 0.24 + (cloverMicro - 0.5) * 0.26, 0.0, 1.0));
    liveMeadow = mix(humusLoam, liveMeadow, smoothstep(0.24, 0.62, cloverMicro + patchN * 0.22));
    liveMeadow = mix(liveMeadow, liveMeadow * vec3(0.12, 0.20, 0.28), uNight);

    // Animate Comfort-Site wind-drifting leaf-gobo sunlight across the honey-oak desk, deck & rocks,
    // and illuminate them with a warm golden-amber vintage sage desk-lamp pool at night!
    float deckDapple = mix(0.84, 1.18, gobo);
    vec3 litDeckAndRocks = bakedLin * mix(deckDapple, 1.0, uNight * 0.82);
    vec3 lampPos = vec3(0.63, 0.44, -0.43);
    float dLamp = length(vWorldPos - lampPos);
    float lampGlow = uNight * 1.18 / (1.0 + dLamp * dLamp * 2.4);
    litDeckAndRocks += bakedLin * vec3(1.58, 0.94, 0.44) * lampGlow;

    vec3 col = mix(litDeckAndRocks, mix(litDeckAndRocks * 0.55 + liveMeadow * 0.65, liveMeadow, 0.72), outerMeadow);

    float distCam = length(vWorldPos - cameraPosition);
    float fogF = 1.0 - exp(-pow(distCam * 0.021, 2.0));
    col = mix(col, uFogColor, clamp(fogF, 0.0, 0.62));

    vec3 rayDir = normalize(vWorldPos - cameraPosition);
    vec3 backdropCol = evalLuminousSkyAndValley(rayDir, uTime, uNight, uFogColor);

    float edgeBlend = smoothstep(10.8, 14.4, rad) * terrainSheetMask;
    col = mix(col, backdropCol, edgeBlend);
    gl_FragColor = vec4(col, 1.0);
  }
`;

// Akella 12-Feather Sparkling Sun-Glitter Woodland Lake / Stream Vista Shader!
const WATER_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATER_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uNight;
  uniform vec3 uFogColor;
  varying vec2 vUv;
  varying vec3 vWorldPos;

  float hash21w(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float vnoisew(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21w(i), hash21w(i + vec2(1.0, 0.0)), u.x),
      mix(hash21w(i + vec2(0.0, 1.0)), hash21w(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    // Organic meandering lake shoreline mask so water nestles naturally into the sunlit meadow!
    vec2 c = (vUv - vec2(0.5)) * 2.0;
    float shoreNoise = (vnoisew(vWorldPos.xz * 0.42) - 0.5) * 0.24;
    float bankAlpha = smoothstep(1.0, 0.36, length(c) + shoreNoise);
    if (bankAlpha < 0.01) discard;

    // Akella royal-cerulean water body + sky reflection + shallow emerald pebble shelf & mirrored tree-line near front bank!
    vec3 deepWater   = mix(vec3(0.026, 0.168, 0.485), vec3(0.008, 0.026, 0.068), uNight);
    vec3 reflSky     = mix(vec3(0.245, 0.548, 0.885), vec3(0.030, 0.075, 0.145), uNight);
    vec3 shallowJade = mix(vec3(0.095, 0.345, 0.285), vec3(0.012, 0.042, 0.055), uNight);
    vec3 canopyRefl  = mix(vec3(0.048, 0.205, 0.165), vec3(0.008, 0.028, 0.038), uNight);
    vec3 col = mix(deepWater, reflSky, smoothstep(0.0, 1.0, vUv.y) * 0.74);
    float treeSilhouette = smoothstep(0.32, 0.75, vnoisew(vec2(vWorldPos.x * 0.48, vWorldPos.z * 0.22 + uTime * 0.04)));
    col = mix(col, canopyRefl, (1.0 - smoothstep(0.08, 0.52, bankAlpha)) * treeSilhouette * 0.58);
    col = mix(shallowJade, col, smoothstep(0.04, 0.46, bankAlpha));

    // Gentle lapping shoreline foam ribbon along the grassy pebble bank
    float lapWave = sin(bankAlpha * 46.0 - uTime * 2.1 + shoreNoise * 12.0) * 0.5 + 0.5;
    float shoreFoam = (1.0 - smoothstep(0.02, 0.18, bankAlpha)) * smoothstep(0.72, 0.95, lapWave);
    col += mix(vec3(0.62, 0.80, 0.88), vec3(0.10, 0.20, 0.30), uNight) * shoreFoam * 0.42;

    // Organic wind-rippled wave highlights (non-repeating FBM-warped ripples instead of uniform stripes!)
    float warp1 = vnoisew(vec2(vWorldPos.x * 0.52 + uTime * 0.18, vWorldPos.z * 1.35 - uTime * 0.32));
    float warp2 = vnoisew(vec2(vWorldPos.x * 1.25 - uTime * 0.24, vWorldPos.z * 2.90 + uTime * 0.40));
    float ripple = sin(vWorldPos.z * 5.2 + warp1 * 5.4 + warp2 * 2.6 - uTime * 1.9) * 0.5 + 0.5;
    float rippleEnv = smoothstep(0.42, 0.78, warp1 * 0.6 + warp2 * 0.4);
    float dash = smoothstep(0.80, 0.96, ripple) * rippleEnv;
    col += mix(vec3(0.46, 0.72, 0.98), vec3(0.08, 0.18, 0.30), uNight) * dash * 0.38;

    // High-intensity sparkling sun-glitter dancing across the sun corridor!
    float sunCorridor = exp(-pow((vWorldPos.x + 1.8) * 0.18, 2.0));
    vec2 cell = floor(vec2(vWorldPos.x * 6.8 + warp1 * 1.4, vWorldPos.z * 10.5 + uTime * 2.1));
    float sp = hash21w(cell);
    float twinkle = smoothstep(0.925, 0.994, sp * (0.66 + 0.34 * sin(uTime * 6.2 + sp * 42.0)));
    col += mix(vec3(1.50, 1.42, 1.12), vec3(0.35, 0.55, 0.80), uNight) * twinkle * sunCorridor;

    float dist = length(vWorldPos - cameraPosition);
    float fogF = 1.0 - exp(-pow(dist * 0.024, 2.0));
    col = mix(col, uFogColor, clamp(fogF, 0.0, 0.68));

    gl_FragColor = vec4(col, bankAlpha * 0.92);
  }
`;

// Lively-Crossing GPU-Instanced Wind-Rippling Meadow Grass Shader (4,800 Curved Blades in 1 Draw Call!)
const GRASS_VERT = /* glsl */ `
  uniform float uTime;
  varying float vHeightFrac;
  varying vec3 vWorldPos;
  varying float vSeed;

  void main() {
    vHeightFrac = clamp(uv.y, 0.0, 1.0);
    vec4 instOrigin = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
    vSeed = fract(sin(dot(instOrigin.xz, vec2(12.9898, 78.233))) * 43758.5453);

    vec3 pos = position;
    // Travelling wind-gust wave bending upper blade quadratically while pinning root at y=0
    float gust = sin(instOrigin.x * 0.85 + instOrigin.z * 0.65 - uTime * 2.15)
               + 0.45 * cos(instOrigin.x * 1.9 - instOrigin.z * 1.4 - uTime * 3.1 + vSeed * 6.28);
    float bend = vHeightFrac * vHeightFrac;
    vec4 wp = instanceMatrix * vec4(pos, 1.0);
    wp.x += gust * 0.055 * bend;
    wp.z += gust * 0.032 * bend;
    wp.y -= abs(gust) * 0.012 * bend;

    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const GRASS_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uNight;
  uniform vec3 uFogColor;
  varying float vHeightFrac;
  varying vec3 vWorldPos;
  varying float vSeed;

  float hash21g(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }
  float vnoiseg(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21g(i), hash21g(i + vec2(1.0, 0.0)), u.x),
      mix(hash21g(i + vec2(0.0, 1.0)), hash21g(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    // Lively-Crossing gouache grass gradient: cool teal-emerald root -> rich meadow mid -> warm chartreuse sunlit tip!
    vec3 rootCol = vec3(0.042, 0.145, 0.092);
    vec3 midCol  = vec3(0.140, 0.380, 0.110);
    vec3 tipCol  = mix(vec3(0.360, 0.640, 0.150), vec3(0.480, 0.720, 0.190), vSeed);

    vec3 col = mix(rootCol, midCol, smoothstep(0.0, 0.52, vHeightFrac));
    col = mix(col, tipCol, smoothstep(0.45, 1.0, vHeightFrac));

    // Scrolling Comfort-Site dappled canopy & cloud light across the meadow!
    float dapple = smoothstep(
      0.34,
      0.68,
      vnoiseg(vWorldPos.xz * 0.95 + vec2(uTime * 0.11, -uTime * 0.08))
    );
    col *= mix(0.62, 1.24, dapple);

    // Serene moonlit teal-blue shift in Night Mode
    vec3 nightGrass = col * vec3(0.11, 0.22, 0.32);
    col = mix(col, nightGrass, uNight);

    float dist = length(vWorldPos - cameraPosition);
    float fogF = 1.0 - exp(-pow(dist * 0.024, 2.0));
    col = mix(col, uFogColor, clamp(fogF, 0.0, 0.65));

    gl_FragColor = vec4(col, 1.0);
  }
`;

const SUNBEAM_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vViewDir;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SUNBEAM_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uNight;
  uniform float uOpacity;
  varying vec2 vUv;
  varying vec3 vNormalW;
  varying vec3 vViewDir;
  void main() {
    float edgeX = smoothstep(0.03, 0.34, vUv.x) * smoothstep(0.97, 0.66, vUv.x);
    float fadeY = smoothstep(0.02, 0.22, vUv.y) * smoothstep(0.98, 0.70, vUv.y) * pow(max(0.0, 1.0 - vUv.y), 1.25);
    float leafGaps = 0.76 + 0.24 * sin(vUv.x * 15.0 + sin(uTime * 0.55) * 1.3 + vUv.y * 4.0);
    float facing = smoothstep(0.20, 0.68, abs(dot(normalize(vNormalW), normalize(vViewDir))));
    float alpha = clamp(edgeX * fadeY * leafGaps * facing * uOpacity * (1.0 - uNight * 0.78), 0.0, 1.0);
    vec3 beamCol = mix(vec3(1.0, 0.96, 0.78), vec3(0.36, 0.58, 0.75), uNight);
    gl_FragColor = vec4(beamCol, alpha);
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

interface ButterflyActor {
  root: THREE.Group;
  wingL: THREE.Mesh;
  wingR: THREE.Mesh;
  center: THREE.Vector3;
  rx: number;
  rz: number;
  speed: number;
  phase: number;
}

interface HeronActor {
  root: THREE.Group;
  wingL: THREE.Mesh;
  wingR: THREE.Mesh;
  basePos: THREE.Vector3;
  phase: number;
}

export class WildernessStage {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.06, 220);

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
  private bakedShaderMats: THREE.ShaderMaterial[] = [];
  private waterMat!: THREE.ShaderMaterial;
  private grassMat!: THREE.ShaderMaterial;
  private coffeeSteamMat: THREE.ShaderMaterial | null = null;
  private lcdHolePunchMat: THREE.ShaderMaterial | null = null;
  private lcdHolePunchMesh: THREE.Mesh | null = null;
  private monitorBlockers: THREE.Object3D[] = [];
  private deskMascots: XpMascotStage3D | null = null;

  private bakedMats: THREE.MeshBasicMaterial[] = [];
  private foliageStdMats: THREE.MeshStandardMaterial[] = [];
  private flowerBasicMats: { mat: THREE.MeshBasicMaterial; dayHex: number; nightHex: number }[] = [];
  private foliageSwayNodes: FoliageSwayItem[] = [];
  private foliageInstMeshes: THREE.InstancedMesh[] = [];
  private foliageWindTimeUniform = { value: 0 };
  private foliageNightUniform = { value: 0 };
  private butterflies: ButterflyActor[] = [];
  private herons: HeronActor[] = [];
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

  private sunbeamMats: THREE.ShaderMaterial[] = [];
  private dustPoints!: THREE.Points;
  private dustMat!: THREE.ShaderMaterial;
  private envMapRT: THREE.WebGLRenderTarget | null = null;

  // Akella #6F9BE4 luminous summer sky-mist haze by day -> serene moonlit indigo at night!
  private readonly dayFogLinear = new THREE.Color().setRGB(0.32, 0.56, 0.84);
  private readonly nightFogLinear = new THREE.Color().setRGB(0.018, 0.044, 0.085);
  private readonly curFogLinear = new THREE.Color().setRGB(0.32, 0.56, 0.84);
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
    this.woodlandFog = new THREE.FogExp2(0x78aee6, 0.018);
    this.woodlandFog.color.copy(this.dayFogLinear);
    this.scene.fog = this.woodlandFog;

    this._buildLighting();
    this._buildLuminousSkyAndGlitterLake();
    this._buildInstancedWindMeadowAndFlowers();
    this._buildButterfliesAndAkellaHerons();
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
    // High-key Lively-Crossing lighting: cool sky-blue canopy bounce above, warm chartreuse meadow bounce below!
    this.hemiLight = new THREE.HemisphereLight(0xdff0ff, 0x5d8c44, 1.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff5dc, 2.95);
    this.sunLight.position.set(-5.6, 6.4, -5.2);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1536, 1536);
    this.sunLight.shadow.camera.near = 0.5;
    this.sunLight.shadow.camera.far = 18.0;
    this.sunLight.shadow.camera.left = -1.95;
    this.sunLight.shadow.camera.right = 1.95;
    this.sunLight.shadow.camera.top = 1.85;
    this.sunLight.shadow.camera.bottom = -1.85;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.018;
    this.sunLight.shadow.radius = 2.0;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.fillDirLight = new THREE.DirectionalLight(0xc2e0ff, 1.35);
    this.fillDirLight.position.set(4.5, 4.2, 5.2);
    this.scene.add(this.fillDirLight);

    this.deskLampLight = new THREE.PointLight(0xffb25e, 0.04, 5.5, 1.6);
    this.deskLampLight.position.set(0.63, 0.44, -0.43);
    this.scene.add(this.deskLampLight);

    this.screenBounceLight = new THREE.PointLight(0x80c2ff, 0.48, 3.2, 1.8);
    this.screenBounceLight.position.set(0, MONITOR_SCREEN_Y, MONITOR_SCREEN_Z + 0.34);
    this.scene.add(this.screenBounceLight);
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
      this._regGeo(new THREE.SphereGeometry(95, 48, 32)),
      this.skyMat,
    );
    skyDome.renderOrder = -100;
    this.scene.add(skyDome);

    // Akella Sparkling Sun-Glitter Woodland Lake / Stream nestled in the sunlit valley behind the glade!
    this.waterMat = this._regMat(
      new THREE.ShaderMaterial({
        vertexShader: WATER_VERT,
        fragmentShader: WATER_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uNight: { value: 0 },
          uFogColor: { value: this.curFogLinear.clone() },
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
    const lakeGeo = this._regGeo(new THREE.PlaneGeometry(38, 13, 1, 1));
    lakeGeo.rotateX(-Math.PI * 0.5);
    const lakeMesh = new THREE.Mesh(lakeGeo, this.waterMat);
    lakeMesh.position.set(0.5, -0.775, -13.2);
    this.scene.add(lakeMesh);
  }

  private _buildInstancedWindMeadowAndFlowers(): void {
    // 7,400 3-Blade Splayed Curved Meadow & Shoreline Reed Tufts (= 22,200 Blades in 1 Single Draw Call!)
    const segs = 3;
    const w0 = 0.021;
    const hBlade = 0.195;
    const pos: number[] = [];
    const uvs: number[] = [];
    const idx: number[] = [];

    const bladeAngles = [0, 2.08, -2.08];
    const bladeTilts = [0.036, 0.046, 0.042];
    const bladeHeights = [1.0, 0.88, 0.94];

    for (let bIdx = 0; bIdx < 3; bIdx++) {
      const yaw = bladeAngles[bIdx];
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const arch = bladeTilts[bIdx];
      const hMul = bladeHeights[bIdx];
      const offX = sinY * 0.016;
      const offZ = cosY * 0.016;
      const vBase = bIdx * (segs + 1) * 2;

      for (let s = 0; s <= segs; s++) {
        const t = s / segs;
        const w = w0 * (1.0 - t * 0.86);
        const y = t * hBlade * hMul;
        const fwd = t * t * arch;
        const lx0 = -w * cosY + fwd * sinY + offX;
        const lz0 = w * sinY + fwd * cosY + offZ;
        const lx1 = w * cosY + fwd * sinY + offX;
        const lz1 = -w * sinY + fwd * cosY + offZ;
        pos.push(lx0, y, lz0, lx1, y, lz1);
        uvs.push(0, t, 1, t);
        if (s < segs) {
          const b = vBase + s * 2;
          idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
        }
      }
    }
    const bladeGeo = this._regGeo(new THREE.BufferGeometry());
    bladeGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    bladeGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    bladeGeo.setIndex(idx);
    bladeGeo.computeVertexNormals();

    this.grassMat = this._regMat(
      new THREE.ShaderMaterial({
        vertexShader: GRASS_VERT,
        fragmentShader: GRASS_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uNight: { value: 0 },
          uFogColor: { value: this.curFogLinear.clone() },
        },
        side: THREE.DoubleSide,
      }),
    );

    const MEADOW_TUFTS = 7160;
    const SHORE_REEDS = 240;
    const COUNT = MEADOW_TUFTS + SHORE_REEDS;
    const grassInst = new THREE.InstancedMesh(bladeGeo, this.grassMat, COUNT);
    const dummy = new THREE.Object3D();

    let placed = 0;
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    while (placed < MEADOW_TUFTS) {
      const ang = rand() * Math.PI * 2;
      const r = 1.48 + Math.pow(rand(), 0.64) * 8.45;
      const gx = Math.cos(ang) * r - 0.1;
      const gz = Math.sin(ang) * r + 0.25;
      // Leave clean breathing room around the weathered cedar timber deck & lounge chair apron!
      if (gx > -1.78 && gx < 1.62 && gz > -0.92 && gz < 1.56) {
        continue;
      }
      const distEdge = Math.hypot(gx + 0.1, gz - 0.25);
      const microSwell =
        0.055 * Math.sin(gx * 0.55 + 0.4) * Math.cos(-gz * 0.48 - 0.3);
      const flankKnoll =
        0.26 *
        Math.pow(Math.min(1, Math.max(0, (Math.abs(gx) - 3.6) / 5.2)), 1.35) *
        (1.0 - 0.45 * Math.min(1, Math.max(0, (-gz - 6.5) / 5.0)));
      const lakeSlope =
        -0.22 * Math.pow(Math.min(1, Math.max(0, (-gz - 5.4) / 5.6)), 1.35);
      const baseY = -0.774 + microSwell + flankKnoll + lakeSlope - Math.max(0, distEdge - 9.5) * 0.032;
      dummy.position.set(gx, baseY, gz);
      dummy.rotation.set(
        (rand() - 0.5) * 0.18,
        rand() * Math.PI * 2,
        (rand() - 0.5) * 0.18,
      );
      const sc = 0.72 + rand() * 0.74;
      dummy.scale.set(sc, sc * (0.84 + rand() * 0.48), sc);
      dummy.updateMatrix();
      grassInst.setMatrixAt(placed, dummy.matrix);
      placed++;
    }

    // Tall swaying lakeside sedge & shoreline reed clusters along the front lake bank (`z = -5.4 .. -7.5m`)!
    while (placed < COUNT) {
      const rx = (rand() - 0.5) * 12.6;
      const rz = -5.45 - rand() * 2.15;
      const distEdge = Math.hypot(rx + 0.1, rz - 0.25);
      const baseY = -0.785 - Math.max(0, distEdge - 6.6) * 0.045;
      dummy.position.set(rx, baseY, rz);
      dummy.rotation.set(
        (rand() - 0.5) * 0.14,
        rand() * Math.PI * 2,
        (rand() - 0.5) * 0.14,
      );
      const wSc = 0.88 + rand() * 0.45;
      const hSc = 1.95 + rand() * 1.15;
      dummy.scale.set(wSc, hSc, wSc);
      dummy.updateMatrix();
      grassInst.setMatrixAt(placed, dummy.matrix);
      placed++;
    }
    grassInst.instanceMatrix.needsUpdate = true;
    this.scene.add(grassInst);

    // 300 3D Crossed-Blossom Woodland Wildflowers (Chamomile White, Golden Buttercup & Periwinkle Forget-Me-Not)!
    const p1 = new THREE.CircleGeometry(0.028, 7);
    p1.rotateX(-Math.PI * 0.36);
    const p2 = new THREE.CircleGeometry(0.024, 7);
    p2.rotateX(-Math.PI * 0.24);
    p2.rotateY(Math.PI * 0.52);
    p2.translate(0.008, 0.012, 0.006);
    const blossomGeo = this._regGeo(mergeGeometries([p1, p2], false)!);
    p1.dispose();
    p2.dispose();

    const flowerMatWhite = this._regMat(
      new THREE.MeshBasicMaterial({ color: 0xfffbed, side: THREE.DoubleSide, fog: true }),
    );
    const flowerMatGold = this._regMat(
      new THREE.MeshBasicMaterial({ color: 0xffd646, side: THREE.DoubleSide, fog: true }),
    );
    const flowerMatBlue = this._regMat(
      new THREE.MeshBasicMaterial({ color: 0x9ec4ff, side: THREE.DoubleSide, fog: true }),
    );
    this.flowerBasicMats.push(
      { mat: flowerMatWhite, dayHex: 0xfffbed, nightHex: 0x263848 },
      { mat: flowerMatGold, dayHex: 0xffd646, nightHex: 0x2e3626 },
      { mat: flowerMatBlue, dayHex: 0x9ec4ff, nightHex: 0x1c324a },
    );
    const whiteFlowers = new THREE.InstancedMesh(blossomGeo, flowerMatWhite, 130);
    const goldFlowers = new THREE.InstancedMesh(blossomGeo, flowerMatGold, 95);
    const blueFlowers = new THREE.InstancedMesh(blossomGeo, flowerMatBlue, 75);

    for (let i = 0; i < 300; i++) {
      const ang = rand() * Math.PI * 2;
      const r = 1.58 + rand() * 5.2;
      const fx = Math.cos(ang) * r - 0.1;
      const fz = Math.sin(ang) * r + 0.25;
      if (fx > -1.65 && fx < 1.50 && fz > -0.85 && fz < 1.45) {
        dummy.scale.setScalar(0.001);
      } else {
        dummy.position.set(fx, -0.58 + rand() * 0.10, fz);
        dummy.rotation.set((rand() - 0.5) * 0.28, rand() * 6.28, (rand() - 0.5) * 0.28);
        dummy.scale.setScalar(0.85 + rand() * 0.72);
      }
      dummy.updateMatrix();
      if (i < 130) whiteFlowers.setMatrixAt(i, dummy.matrix);
      else if (i < 225) goldFlowers.setMatrixAt(i - 130, dummy.matrix);
      else blueFlowers.setMatrixAt(i - 225, dummy.matrix);
    }
    whiteFlowers.instanceMatrix.needsUpdate = true;
    goldFlowers.instanceMatrix.needsUpdate = true;
    blueFlowers.instanceMatrix.needsUpdate = true;
    this.scene.add(whiteFlowers, goldFlowers, blueFlowers);
  }

  private _buildButterfliesAndAkellaHerons(): void {
    // 1. Comfort-Site Homage: 5 Fluttering 3D Woodland Butterflies (Swallowtail Gold & Sky Morpho)
    const wingGeoL = this._regGeo(new THREE.PlaneGeometry(0.036, 0.046));
    wingGeoL.translate(-0.018, 0, 0);
    wingGeoL.rotateX(-Math.PI * 0.5);

    const wingGeoR = this._regGeo(new THREE.PlaneGeometry(0.036, 0.046));
    wingGeoR.translate(0.018, 0, 0);
    wingGeoR.rotateX(-Math.PI * 0.5);

    const bColors = [0xffe066, 0x8ad8ff, 0xffb36b, 0xfff4b8, 0x9ce8ff];
    const bCenters = [
      new THREE.Vector3(-1.45, 0.18, 0.65),
      new THREE.Vector3(1.38, 0.24, 0.55),
      new THREE.Vector3(-0.85, 0.62, -1.15),
      new THREE.Vector3(1.15, 0.52, -1.35),
      new THREE.Vector3(0.25, 0.85, 1.05),
    ];

    bCenters.forEach((ctr, idx) => {
      const mat = this._regMat(
        new THREE.MeshBasicMaterial({
          color: bColors[idx],
          side: THREE.DoubleSide,
        }),
      );
      const root = new THREE.Group();
      const wingL = new THREE.Mesh(wingGeoL, mat);
      const wingR = new THREE.Mesh(wingGeoR, mat);
      root.add(wingL, wingR);
      root.position.copy(ctr);
      this.scene.add(root);
      this.butterflies.push({
        root,
        wingL,
        wingR,
        center: ctr,
        rx: 0.35 + (idx % 3) * 0.16,
        rz: 0.30 + (idx % 2) * 0.18,
        speed: 0.55 + idx * 0.09,
        phase: idx * 1.7,
      });
    });

    // 2. Akella 12-Feather Homage: 3 Graceful White Herons gliding high across the Cobalt Sky & Cloud Bank!
    const heronWingL = this._regGeo(new THREE.BufferGeometry());
    heronWingL.setAttribute(
      "position",
      new THREE.Float32BufferAttribute([0, 0, 0.14, -0.52, 0.04, -0.06, 0, 0, -0.14], 3),
    );
    heronWingL.computeVertexNormals();

    const heronWingR = this._regGeo(new THREE.BufferGeometry());
    heronWingR.setAttribute(
      "position",
      new THREE.Float32BufferAttribute([0, 0, 0.14, 0, 0, -0.14, 0.52, 0.04, -0.06], 3),
    );
    heronWingR.computeVertexNormals();

    const heronMat = this._regMat(
      new THREE.MeshBasicMaterial({ color: 0xf7f5ec, side: THREE.DoubleSide, fog: false }),
    );
    const heronSpecs = [
      new THREE.Vector3(-9.5, 8.8, -26.0),
      new THREE.Vector3(-7.8, 9.4, -27.5),
      new THREE.Vector3(-11.2, 8.3, -28.5),
    ];
    heronSpecs.forEach((hp, idx) => {
      const root = new THREE.Group();
      const wL = new THREE.Mesh(heronWingL, heronMat);
      const wR = new THREE.Mesh(heronWingR, heronMat);
      root.add(wL, wR);
      root.position.copy(hp);
      root.rotation.y = 0.45;
      this.scene.add(root);
      this.herons.push({ root, wingL: wL, wingR: wR, basePos: hp.clone(), phase: idx * 1.4 });
    });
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
        texLoader.load("/assets/wilderness/monitor/perlin.png"),
      );
      perlinTex.wrapS = THREE.RepeatWrapping;
      perlinTex.wrapT = THREE.RepeatWrapping;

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
                    mLow.includes("shrub") ||
                    mLow.includes("fern") ||
                    mLow.includes("grass");
                  // Never allow accidental KHR_materials_transmission to trigger a full-scene refraction pass or turn metal props invisible!
                  if ("transmission" in (sm as unknown as Record<string, unknown>)) {
                    (sm as unknown as { transmission: number }).transmission = 0;
                  }
                  if (isAlphaFoliage) {
                    // Natural temperate woodland foliage: rich sunlit jade-olive by day, moonlit pine-indigo at night!
                    sm.alphaTest = 0.36;
                    sm.transparent = false;
                    sm.depthWrite = true;
                    sm.side = THREE.DoubleSide;
                    sm.roughness = 0.62;
                    sm.metalness = 0.0;
                    sm.color.setRGB(1.06, 1.12, 0.94);
                    sm.emissive.setRGB(0.014, 0.038, 0.025);
                    sm.emissiveIntensity = 1.0;
                    sm.envMapIntensity = 0.42;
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
            bucket.matrices.push(m.matrixWorld.clone());
            bucket.sourceMeshes.push(m);
            bucket.ownerRoots.add(fRoot);
          });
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
                        vec3 folSunDir = normalize(vec3(-0.54, 0.48, -0.69));
                        float folBackSun = pow(max(0.0, dot(folViewDir, -folSunDir)), 2.5) * smoothstep(0.14, 0.86, folCrownH);
                        totalEmissiveRadiance += diffuseColor.rgb * vec3(0.36, 0.44, 0.12) * folBackSun * (1.0 - uFoliageNight);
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
    const beamConfigs = [
      { pos: [-1.15, 0.98, -0.55], rot: [-0.46, 0.58, -0.36], size: [1.45, 2.75], op: 0.062 },
      { pos: [-0.30, 0.92, -0.38], rot: [-0.44, 0.62, -0.32], size: [1.22, 2.55], op: 0.052 },
      { pos: [0.58, 0.95, -0.62], rot: [-0.48, 0.54, -0.35], size: [1.10, 2.40], op: 0.044 },
    ];
    for (const cfg of beamConfigs) {
      const sMat = this._regMat(
        new THREE.ShaderMaterial({
          vertexShader: SUNBEAM_VERT,
          fragmentShader: SUNBEAM_FRAG,
          uniforms: {
            uTime: { value: 0 },
            uNight: { value: 0 },
            uOpacity: { value: cfg.op },
          },
          transparent: true,
          depthWrite: false,
          blending: THREE.CustomBlending,
          blendEquation: THREE.AddEquation,
          blendSrc: THREE.SrcAlphaFactor,
          blendDst: THREE.OneFactor,
          blendSrcAlpha: THREE.ZeroFactor,
          blendDstAlpha: THREE.OneFactor,
          side: THREE.DoubleSide,
        }),
      );
      const sMesh = new THREE.Mesh(
        this._regGeo(new THREE.PlaneGeometry(cfg.size[0], cfg.size[1], 1, 1)),
        sMat,
      );
      sMesh.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      sMesh.rotation.set(cfg.rot[0], cfg.rot[1], cfg.rot[2]);
      this.scene.add(sMesh);
      this.sunbeamMats.push(sMat);
    }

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
    this.woodlandFog.density = THREE.MathUtils.lerp(0.016, 0.028, this.nightBlend);
    this.scene.background = this.curFogLinear;
    this.scene.environmentIntensity = THREE.MathUtils.lerp(0.82, 0.24, this.nightBlend);

    if (this.skyMat) {
      (this.skyMat.uniforms.uFogColor.value as THREE.Color).copy(this.curFogLinear);
    }
    if (this.waterMat) {
      (this.waterMat.uniforms.uFogColor.value as THREE.Color).copy(this.curFogLinear);
      this.waterMat.uniforms.uNight.value = this.nightBlend;
    }
    if (this.grassMat) {
      (this.grassMat.uniforms.uFogColor.value as THREE.Color).copy(this.curFogLinear);
      this.grassMat.uniforms.uNight.value = this.nightBlend;
    }
    for (const shMat of this.bakedShaderMats) {
      (shMat.uniforms.uBakeTint.value as THREE.Color).copy(dayBake);
      (shMat.uniforms.uFogColor.value as THREE.Color).copy(this.curFogLinear);
      shMat.uniforms.uNight.value = this.nightBlend;
    }

    this.foliageNightUniform.value = this.nightBlend;
    for (const fm of this.foliageStdMats) {
      fm.color.setRGB(
        THREE.MathUtils.lerp(1.06, 0.38, this.nightBlend),
        THREE.MathUtils.lerp(1.12, 0.52, this.nightBlend),
        THREE.MathUtils.lerp(0.94, 0.68, this.nightBlend),
      );
      fm.emissive.setRGB(
        THREE.MathUtils.lerp(0.014, 0.0018, this.nightBlend),
        THREE.MathUtils.lerp(0.038, 0.0048, this.nightBlend),
        THREE.MathUtils.lerp(0.025, 0.0085, this.nightBlend),
      );
      fm.envMapIntensity = THREE.MathUtils.lerp(0.42, 0.16, this.nightBlend);
    }
    for (const fl of this.flowerBasicMats) {
      this.workColor.setHex(fl.dayHex).lerp(new THREE.Color(fl.nightHex), this.nightBlend);
      fl.mat.color.copy(this.workColor);
    }

    // Hide daytime butterflies & herons softly as night fireflies awaken!
    const dayVis = this.nightBlend < 0.65;
    for (const bf of this.butterflies) bf.root.visible = dayVis;
    for (const hr of this.herons) hr.root.visible = dayVis;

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

    // Ultrawide aspect compensation (e.g. 2000x966 = 2.07:1): gently pull back & lift balanced workstation framing
    // so the front honey-oak desk edge, 3D mechanical keyboard & all 4 walking AI dolls stay 100% visible head-to-toe!
    const wideExcess = Math.max(0, Math.min(0.45, this.camera.aspect - 1.78));
    const balZ = 1.38 + wideExcess * 0.52;
    const balY = 0.656 + wideExcess * 0.105;

    if (w <= 0.52) {
      const t1 = smooth(0.02, 0.52, w);
      baseX = THREE.MathUtils.lerp(1.95, 0.10, t1);
      baseY = THREE.MathUtils.lerp(1.46, balY, t1);
      baseZ = THREE.MathUtils.lerp(3.95, balZ, t1);

      lookX = THREE.MathUtils.lerp(-0.16, -0.01, t1);
      lookY = THREE.MathUtils.lerp(0.28, 0.316, t1);
      lookZ = THREE.MathUtils.lerp(-0.14, 0.03, t1);
      fov = THREE.MathUtils.lerp(43, 43, t1);
    } else {
      const t2 = smooth(0.52, 0.96, w);
      baseX = THREE.MathUtils.lerp(0.10, 0.0, t2);
      baseY = THREE.MathUtils.lerp(balY, 0.498, t2);
      baseZ = THREE.MathUtils.lerp(balZ, 0.762, t2);

      lookX = THREE.MathUtils.lerp(-0.01, 0.0, t2);
      lookY = THREE.MathUtils.lerp(0.316, MONITOR_SCREEN_Y - 0.004, t2);
      lookZ = THREE.MathUtils.lerp(0.03, MONITOR_SCREEN_Z, t2);
      fov = THREE.MathUtils.lerp(43, 36, t2);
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
    this.waterMat.uniforms.uTime.value = time;
    this.grassMat.uniforms.uTime.value = time;
    for (const shMat of this.bakedShaderMats) {
      shMat.uniforms.uTime.value = time;
    }
    for (const sm of this.sunbeamMats) {
      sm.uniforms.uTime.value = time;
      sm.uniforms.uNight.value = this.nightBlend;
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

      // Fluttering Comfort-Site 3D Butterflies along figure-8 meadow paths!
      for (let i = 0; i < this.butterflies.length; i++) {
        const bf = this.butterflies[i];
        const bt = time * bf.speed + bf.phase;
        const nx = bf.center.x + Math.sin(bt) * bf.rx;
        const nz = bf.center.z + Math.sin(bt * 2.0) * bf.rz * 0.65;
        const ny = bf.center.y + Math.sin(bt * 3.1) * 0.08;
        const dx = nx - bf.root.position.x;
        const dz = nz - bf.root.position.z;
        bf.root.position.set(nx, ny, nz);
        if (Math.abs(dx) + Math.abs(dz) > 0.0001) {
          bf.root.rotation.y = Math.atan2(dx, dz);
        }
        const flap = Math.sin(time * 13.5 + bf.phase) * 0.85;
        bf.wingL.rotation.z = flap;
        bf.wingR.rotation.z = -flap;
      }

      // Akella 12-Feather White Herons banking across the upper-left cobalt sky!
      for (let i = 0; i < this.herons.length; i++) {
        const hr = this.herons[i];
        const glide = ((time * 0.85 + i * 5.0) % 28.0) - 14.0;
        hr.root.position.set(
          hr.basePos.x + glide * 0.95,
          hr.basePos.y + Math.sin(time * 1.6 + hr.phase) * 0.22,
          hr.basePos.z - glide * 0.25,
        );
        const beat = Math.sin(time * 3.4 + hr.phase) * 0.42;
        hr.wingL.rotation.z = beat;
        hr.wingR.rotation.z = -beat;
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
