import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { smooth } from "./motion";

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
export const MONITOR_SCREEN_W = 0.60;
export const MONITOR_SCREEN_H = 0.48;
export const MONITOR_SCREEN_Y = 0.42;
export const MONITOR_SCREEN_Z = -0.16;
export const MONITOR_TILT_X = -3 * (Math.PI / 180);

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
    vec3 a = texture2D(tDiffuse, vUv + uTexelSize * vec2(-1.0, -1.0)).rgb;
    vec3 b = texture2D(tDiffuse, vUv + uTexelSize * vec2( 1.0, -1.0)).rgb;
    vec3 c = texture2D(tDiffuse, vUv + uTexelSize * vec2(-1.0,  1.0)).rgb;
    vec3 d = texture2D(tDiffuse, vUv + uTexelSize * vec2( 1.0,  1.0)).rgb;
    vec3 col = (a + b + c + d) * 0.25;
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
  uniform float uIllustStyle;
  uniform float uPortalVeil;
  uniform float uTime;
  uniform vec2 uResolution;
  varying vec2 vUv;

  vec3 acesFilm(vec3 x) {
    return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
  }

  void main() {
    vec2 uv = vUv;
    vec2 dir = uv - vec2(0.5);
    float abStrength = 0.00022 + 0.0018 * uCrtMode;
    float off = abStrength * (0.18 + length(dir) * 1.10);
    float r = texture2D(tScene, uv + dir * off).r;
    float g = texture2D(tScene, uv).g;
    float b = texture2D(tScene, uv - dir * off).b;
    vec3 hdr = vec3(r, g, b);

    vec3 bloom = texture2D(tBloom, uv).rgb;
    vec3 col = (hdr + bloom * uBloomStrength) * uExposure;
    col = acesFilm(col);

    // @eddietree × @lifelikeone "Living Illustration" Fine Ink-Contour & Gouache Paper Stipple Pass!
    if (uIllustStyle > 0.01) {
      vec2 px = 1.15 / max(uResolution, vec2(64.0));
      vec3 cL = acesFilm(texture2D(tScene, uv - vec2(px.x, 0.0)).rgb * uExposure);
      vec3 cR = acesFilm(texture2D(tScene, uv + vec2(px.x, 0.0)).rgb * uExposure);
      vec3 cD = acesFilm(texture2D(tScene, uv - vec2(0.0, px.y)).rgb * uExposure);
      vec3 cU = acesFilm(texture2D(tScene, uv + vec2(0.0, px.y)).rgb * uExposure);
      float edge = length(cR - cL) + length(cU - cD);
      float inkLine = smoothstep(0.11, 0.46, edge) * 0.48 * uIllustStyle;
      col = mix(col, vec3(0.09, 0.12, 0.10), inkLine);

      // Subtle warm watercolor / gouache paper tooth stipple
      float pSeed = dot(floor(uv * uResolution * 0.85), vec2(12.9898, 78.233));
      float tooth = fract(sin(pSeed) * 43758.5453) - 0.5;
      col += tooth * 0.022 * uIllustStyle;
    }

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

    float grainSeed = dot(uv * uResolution, vec2(12.9898, 78.233)) + fract(uTime * 13.7) * 41.3;
    float filmGrain = fract(sin(grainSeed) * 43758.5453) - 0.5;
    col += filmGrain * 0.007;

    col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
    col = mix(col, vec3(0.95, 0.97, 0.99), clamp(uPortalVeil, 0.0, 1.0));
    gl_FragColor = vec4(col, 1.0);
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
        uThreshold: { value: 0.82 },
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
        uIllustStyle: { value: 0.34 },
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
    illustStyle = 0.34,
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
    this.compositeMat.uniforms.uIllustStyle.value = illustStyle;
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

    // 3. Breathing Radial Starburst Sun (Akella 12-Feather sunRock & glare!)
    vec3 sunDir = normalize(vec3(-0.54, 0.48, -0.69));
    float sunCos = max(0.0, dot(dir, sunDir));
    float breath = 0.94 + 0.06 * sin(time * 1.3);
    // Radial starburst rays around sun center
    vec3 sunRight = normalize(cross(sunDir, vec3(0.0, 1.0, 0.0)));
    vec3 sunUp = cross(sunRight, sunDir);
    float rayAng = atan(dot(dir, sunUp), dot(dir, sunRight)) + time * 0.03;
    float rays = pow(0.5 + 0.5 * cos(rayAng * 12.0), 6.0) * pow(sunCos, 16.0) * 0.35;
    float core = smoothstep(0.9965, 0.9994, sunCos) * 1.6 + pow(sunCos, 9.0) * 0.42 * breath;
    sky += mix(vec3(1.0, 0.93, 0.75) * (core + rays), vec3(0.18, 0.32, 0.52) * pow(sunCos, 14.0), nightAmt);

    // 4. Layered Distant Sunlit Emerald/Teal Valley Hills & Meadow Horizon (fading into Akella #6F9BE4 aerial haze!)
    float hill1 = 0.055 + 0.028 * sin(az * 3.0 + 0.8) + 0.014 * cos(az * 7.0 - 0.4);
    float hill2 = 0.022 + 0.018 * sin(az * 5.0 - 1.2) + 0.010 * sin(az * 13.0);
    if (y < hill1) {
      vec3 farHillDay = vec3(0.16, 0.38, 0.46); // Cool aerial-haze teal ridge
      vec3 farHillNight = vec3(0.016, 0.040, 0.068);
      float h1Mask = smoothstep(hill1, hill1 - 0.012, y);
      sky = mix(sky, mix(farHillDay, farHillNight, nightAmt), h1Mask * 0.85);
    }
    if (y < hill2) {
      // Sunlit distant chartreuse-emerald forest canopy foothills
      float treeBump = 0.5 + 0.5 * sin(az * 42.0 + sin(az * 11.0) * 2.0);
      vec3 midWoodDay = mix(vec3(0.10, 0.28, 0.20), vec3(0.26, 0.50, 0.18), treeBump * 0.7);
      vec3 midWoodNight = vec3(0.012, 0.032, 0.045);
      float h2Mask = smoothstep(hill2, hill2 - 0.010, y);
      sky = mix(sky, mix(midWoodDay, midWoodNight, nightAmt), h2Mask * 0.94);
    }

    // 5. Lower Meadow Valley Continuation below horizon (matches outer 3D sunlit meadow grass seamlessly!)
    if (y < 0.0) {
      vec3 farMeadowDay = mix(vec3(0.22, 0.44, 0.16), fogColor, 0.42);
      vec3 farMeadowNight = mix(vec3(0.012, 0.028, 0.036), fogColor, 0.55);
      vec3 gCol = mix(farMeadowDay, farMeadowNight, nightAmt);
      sky = mix(sky, gCol, smoothstep(0.0, -0.14, y));
    }

    // Subtle aerial mist band strictly hugging the distant shoreline
    float mistBand = exp(-pow((y - 0.004) * 18.0, 2.0)) * 0.16;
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
    vNormalW = normalize(mat3(modelMatrix) * normal);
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

    // Transform outer ground into Lively-Crossing vibrant sunlit emerald-chartreuse meadow moss,
    // while keeping the weathered cedar timber deck, mossy boulders, and honey-oak desk rich and crisp!
    float patchN = vnoise(vWorldPos.xz * 0.75);
    vec3 meadowShade = vec3(0.065, 0.195, 0.115);
    vec3 meadowSun   = vec3(0.245, 0.485, 0.135);
    float gobo = evalCanopyGobo(vWorldPos.xz, uTime);
    vec3 liveMeadow = mix(meadowShade, meadowSun, clamp(gobo * 0.78 + patchN * 0.28, 0.0, 1.0));
    liveMeadow = mix(liveMeadow, liveMeadow * vec3(0.12, 0.20, 0.28), uNight);

    // Animate Comfort-Site wind-drifting leaf-gobo sunlight across the honey-oak desk, deck & rocks,
    // and illuminate them with a warm golden-orange Anglepoise desk-lamp pool at night!
    float deckDapple = mix(0.84, 1.18, gobo);
    vec3 litDeckAndRocks = bakedLin * mix(deckDapple, 1.0, uNight * 0.82);
    vec3 lampPos = vec3(0.58, 0.42, -0.18);
    float dLamp = length(vWorldPos - lampPos);
    float lampGlow = uNight * 1.18 / (1.0 + dLamp * dLamp * 2.6);
    litDeckAndRocks += bakedLin * vec3(1.58, 0.94, 0.44) * lampGlow;

    vec3 col = mix(litDeckAndRocks, mix(litDeckAndRocks * 0.55 + liveMeadow * 0.65, liveMeadow, 0.72), outerMeadow);

    float distCam = length(vWorldPos - cameraPosition);
    float fogF = 1.0 - exp(-pow(distCam * 0.022, 2.0));
    col = mix(col, uFogColor, clamp(fogF, 0.0, 0.58));

    vec3 rayDir = normalize(vWorldPos - cameraPosition);
    vec3 backdropCol = evalLuminousSkyAndValley(rayDir, uTime, uNight, uFogColor);

    float edgeBlend = smoothstep(7.8, 10.6, rad) * terrainSheetMask;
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

    // Akella royal-cerulean water body + sky reflection + emerald bank reflection near front shore
    vec3 deepWater = mix(vec3(0.028, 0.175, 0.500), vec3(0.008, 0.026, 0.068), uNight);
    vec3 reflSky   = mix(vec3(0.240, 0.540, 0.880), vec3(0.030, 0.075, 0.145), uNight);
    vec3 shoreTint = mix(vec3(0.085, 0.340, 0.330), vec3(0.012, 0.042, 0.055), uNight);
    vec3 col = mix(deepWater, reflSky, smoothstep(0.0, 1.0, vUv.y) * 0.72);
    col = mix(shoreTint, col, smoothstep(0.05, 0.55, bankAlpha));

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

// ============================================================================
// Clearwater-Inspired Caustic Shallow Tide-Pool Shaders (`@lifelikeone` Old World)
// ============================================================================

const POND_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vLocalPos;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vLocalPos = position;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const POND_CAUSTICS_GLSL = /* glsl */ `
  float hash21p(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }
  vec2 hash22p(vec2 p) {
    float n = hash21p(p);
    return vec2(n, hash21p(p + n + 17.3));
  }
  // Clearwater-style dual-octave Voronoi water caustic light web
  float voronoiCaustic(vec2 p, float t) {
    vec2 ip = floor(p);
    vec2 fp = fract(p);
    float d1 = 8.0;
    float d2 = 8.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 rnd = hash22p(ip + g);
        vec2 o = 0.5 + 0.42 * sin(t * 1.65 + 6.2831 * rnd);
        float d = length(g + o - fp);
        if (d < d1) {
          d2 = d1;
          d1 = d;
        } else if (d < d2) {
          d2 = d;
        }
      }
    }
    return smoothstep(0.18, 0.01, d2 - d1);
  }
  float pondShoreMask(vec2 uv, float t) {
    vec2 c = (uv - vec2(0.5, 0.46)) * vec2(2.04, 2.15);
    // Hug straight along the front keyboard bezel (vUv.y near 1.0 in PlaneGeometry rotated -90 deg X -> top edge is back -Z!)
    float wob = sin(uv.x * 11.0 + 0.7) * 0.045 + cos(uv.y * 9.0 - 0.4) * 0.035;
    float boxDist = length(max(abs(c) - vec2(0.62, 0.52), 0.0)) + wob;
    return smoothstep(0.42, 0.08, boxDist);
  }
`;

const POND_BED_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uNight;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  ${POND_CAUSTICS_GLSL}
  void main() {
    float mask = pondShoreMask(vUv, uTime);
    if (mask < 0.01) discard;

    // Deep mossy river-slate & emerald shallow pond floor (high contrast so bright orange-white koi & ripples pop!)
    float pebble = hash21p(floor(vWorldPos.xz * 280.0));
    vec3 deepBed = vec3(0.016, 0.082, 0.086);
    vec3 mossRim = vec3(0.065, 0.175, 0.088);
    vec3 col = mix(mossRim, deepBed, smoothstep(0.08, 0.68, mask));
    col *= 0.90 + 0.16 * pebble;

    // Gentle dual-layer Clearwater Voronoi caustics dancing softly across the pond floor
    float c1 = voronoiCaustic(vWorldPos.xz * 44.0 + vec2(uTime * 0.16, -uTime * 0.11), uTime);
    float c2 = voronoiCaustic(vWorldPos.xz * 68.0 - vec2(uTime * 0.13, uTime * 0.15), uTime * 1.2);
    float caus = (c1 * 0.55 + c2 * 0.35) * smoothstep(0.10, 0.48, mask);
    col += vec3(0.09, 0.22, 0.19) * caus * (1.0 - uNight * 0.65);

    col = mix(col, col * vec3(0.22, 0.35, 0.48), uNight);
    gl_FragColor = vec4(col, mask * 0.96);
  }
`;

const POND_WATER_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uNight;
  uniform float uBitePulse;
  uniform vec2 uAnkleL;
  uniform vec2 uAnkleR;
  uniform vec2 uBobber;
  varying vec2 vUv;
  varying vec3 vLocalPos;
  varying vec3 vWorldPos;
  ${POND_CAUSTICS_GLSL}

  float rippleRings(vec2 p, vec2 center, float t, float amp, float maxR) {
    float d = length(p - center);
    float fade = 1.0 - smoothstep(0.004, maxR, d);
    float wave = sin(d * 520.0 - t * 5.8);
    float ring = smoothstep(0.72, 0.97, wave) * fade * smoothstep(0.002, 0.009, d);
    return ring * amp;
  }

  void main() {
    float mask = pondShoreMask(vUv, uTime);
    if (mask < 0.01) discard;

    // Local pond XZ plane (pondGeo pre-rotated -PI/2 around X -> vLocalPos.xz is exact pondGroup XZ!)
    vec2 pXZ = vLocalPos.xz;

    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    float fresnel = pow(1.0 - clamp(viewDir.y, 0.0, 1.0), 2.6);

    vec3 tealTint = mix(vec3(0.045, 0.20, 0.19), vec3(0.18, 0.44, 0.50), fresnel * 0.70);
    float cSurf = voronoiCaustic(vWorldPos.xz * 48.0 + vec2(uTime * 0.20, uTime * 0.13), uTime * 1.05);
    vec3 col = tealTint + vec3(0.12, 0.26, 0.23) * cSurf * 0.42;

    // Concentric @lifelikeone white ink/foam water ripples around DeepSeek娘's dangling ankles & fishing bobber!
    float rAnkL = rippleRings(pXZ, uAnkleL, uTime, 0.92 + uBitePulse * 0.35, 0.044);
    float rAnkR = rippleRings(pXZ, uAnkleR, uTime + 1.4, 0.86 + uBitePulse * 0.35, 0.042);
    float rBob  = rippleRings(pXZ, uBobber, uTime * (1.0 + uBitePulse * 0.8), 0.78 + uBitePulse * 0.95, 0.038 + uBitePulse * 0.026);
    float rings = clamp(rAnkL + rAnkR + rBob, 0.0, 1.0);

    col = mix(col, vec3(0.95, 0.99, 0.97), rings * 0.92);
    col = mix(col, col * vec3(0.25, 0.40, 0.55), uNight);

    float alpha = clamp((0.26 + fresnel * 0.22 + cSurf * 0.10 + rings * 0.58) * mask, 0.0, 0.88);
    gl_FragColor = vec4(col, alpha);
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
    { code: "Delete", label: "DEL", u: 1, kind: "mod" },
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
    { code: "PageDown", label: "PGDN", u: 1, kind: "mod" },
  ],
  [
    { code: "ControlLeft", label: "CTRL", u: 1.25, kind: "mod" },
    { code: "MetaLeft", label: "WIN", u: 1.25, kind: "mod" },
    { code: "AltLeft", label: "ALT", u: 1.25, kind: "mod" },
    { code: "Space", label: "", char: " ", u: 6.25, kind: "space" },
    { code: "AltRight", label: "ALT", u: 1, kind: "mod" },
    { code: "ContextMenu", label: "FN", u: 1, kind: "mod" },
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
    nameZh: "旧世界苔原",
    nameEn: "OLD WORLD MOSS",
    caseTop: 0xd8d1ba,
    caseBot: 0x8ea08b,
    alphaBg: "#e0d8be",
    alphaSide: "#c3baa0",
    alphaText: "#1c241b",
    modBg: "#9ab29b",
    modSide: "#7d967e",
    modText: "#172319",
    accentBg: "#6a8e64",
    accentSide: "#51704c",
    accentText: "#f6f8f1",
  },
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
  mesh: THREE.Mesh;
  restY: number;
  travel: number;
  vel: number;
  held: boolean;
  pitchSeed: number;
  cellIdx: number;
}

interface KoiActor {
  root: THREE.Group;
  tail: THREE.Mesh;
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  speed: number;
  phase: number;
}

class SwitchLabKeyboard3D {
  root = new THREE.Group();
  deckTiltGroup = new THREE.Group();
  keyMeshes: THREE.Mesh[] = [];
  anglerHitMesh!: THREE.Mesh;

  switchProfile: MechSwitchProfile = "oilking";
  colorwayIdx = 0;
  autoTyping = false;

  private keys: KeyRuntime[] = [];
  private keyByCode = new Map<string, KeyRuntime>();
  private keyByChar = new Map<string, KeyRuntime>();
  private keyByMesh = new Map<THREE.Object3D, KeyRuntime>();

  private caseTopMat!: THREE.MeshStandardMaterial;
  private caseBotMat!: THREE.MeshStandardMaterial;
  private keycapMat!: THREE.MeshStandardMaterial;
  private sunkenKeyMat!: THREE.MeshStandardMaterial;
  private activeGlowMesh!: THREE.Mesh;
  private activeGlowMat!: THREE.MeshBasicMaterial;
  private activeGlowAlpha = 0;
  private atlasCanvas: HTMLCanvasElement | null = null;
  private atlasTex: THREE.CanvasTexture | null = null;

  // @lifelikeone × Clearwater Old World Seated AI娘 Angler, Moss, Exposed Stems & Koi Pond
  private pondGroup = new THREE.Group();
  private pondBedMat!: THREE.ShaderMaterial;
  private pondWaterMat!: THREE.ShaderMaterial;
  private exposedStems: THREE.Object3D[] = [];
  private stemTravel = 0;
  private kois: KoiActor[] = [];
  private bobberGroup = new THREE.Group();
  private fishingLinePos!: Float32Array;
  private fishingLineGeo!: THREE.BufferGeometry;
  private anglerHolder = new THREE.Group();
  private rodTipAnchor = new THREE.Object3D();
  private anglerBones: {
    spine?: THREE.Object3D;
    head?: THREE.Object3D;
    kneeL?: THREE.Object3D;
    kneeR?: THREE.Object3D;
    arms?: THREE.Object3D;
    whaleTail?: THREE.Object3D;
  } = {};
  private bitePulse = 0;
  private _tmpTipWorld = new THREE.Vector3();
  private _tmpTipLocal = new THREE.Vector3();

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

    // Seat flush on the 2004 Honey-Oak Desk right in front of the 19" HP LCD monitor!
    this.root.position.set(-0.04, 0.0, 0.205);
    this.root.rotation.set(0, 0.065, 0);

    // Ergonomic 6.2 deg typing wedge angle (SwitchLab stepped CNC wedge!)
    this.deckTiltGroup.rotation.x = 6.2 * (Math.PI / 180);
    this.deckTiltGroup.position.y = 0.014;
    this.root.add(this.deckTiltGroup);

    this._buildCaseAndPlate();
    this._buildSculptedKeysAndSwitches();
    this._buildOldWorldMossKoiAndAngler();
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
    const U = 0.0252; // Crisp desktop scale: 15u = 0.378m + CNC bezel = 0.408m wide!
    const boardW = 15.0 * U + 0.028;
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
    this.deckTiltGroup.add(botMesh);

    // Upper CNC frame bezel (4 thick sculpted walls framing the recessed brushed aluminum plate!)
    const rimT = 0.014;
    const frameH = 0.013;
    const innerW = boardW - rimT * 2;
    const innerD = boardD - rimT * 2;

    const topBar = new THREE.Mesh(
      this._regGeo(new THREE.BoxGeometry(boardW, frameH, rimT)),
      this.caseTopMat,
    );
    topBar.position.set(0, 0.006, -boardD * 0.5 + rimT * 0.5);

    const botBar = new THREE.Mesh(
      this._regGeo(new THREE.BoxGeometry(boardW, frameH, rimT)),
      this.caseTopMat,
    );
    botBar.position.set(0, 0.006, boardD * 0.5 - rimT * 0.5);

    const leftBar = new THREE.Mesh(
      this._regGeo(new THREE.BoxGeometry(rimT, frameH, innerD)),
      this.caseTopMat,
    );
    leftBar.position.set(-boardW * 0.5 + rimT * 0.5, 0.006, 0);

    const rightBar = new THREE.Mesh(
      this._regGeo(new THREE.BoxGeometry(rimT, frameH, innerD)),
      this.caseTopMat,
    );
    rightBar.position.set(boardW * 0.5 - rimT * 0.5, 0.006, 0);

    // Recessed Brushed Aluminum Switch Plate
    const plateMesh = new THREE.Mesh(
      this._regGeo(new THREE.PlaneGeometry(innerW + 0.002, innerD + 0.002)),
      plateMat,
    );
    plateMesh.rotation.x = -Math.PI * 0.5;
    plateMesh.position.set(0, 0.0025, 0);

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

    this.deckTiltGroup.add(topBar, botBar, leftBar, rightBar, plateMesh, this.activeGlowMesh);

    // Custom Coiled USB + Chrome GX16 Aviator Connector on the Oak Desk behind the keyboard!
    const coilMat = this._regMat(
      new THREE.MeshStandardMaterial({ color: 0xd8d2c5, roughness: 0.52 }),
    );
    const chromeMat = this._regMat(
      new THREE.MeshStandardMaterial({ color: 0xd6dce2, roughness: 0.22, metalness: 0.85 }),
    );
    const coilGroup = new THREE.Group();
    coilGroup.position.set(-0.08, 0.009, -boardD * 0.5 - 0.028);
    for (let i = 0; i < 16; i++) {
      const ring = new THREE.Mesh(
        this._regGeo(new THREE.TorusGeometry(0.0075, 0.0022, 8, 16)),
        coilMat,
      );
      ring.rotation.y = Math.PI * 0.5;
      ring.position.x = i * 0.0046;
      coilGroup.add(ring);
    }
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
    geo.computeVertexNormals();
    return this._regGeo(geo);
  }

  private _buildSculptedKeysAndSwitches(): void {
    const U = 0.0252;
    const startX = -7.5 * U;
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
        roughness: 0.78,
        metalness: 0.0,
      }),
    );

    // Count total keys for 1-draw-call InstancedMesh MX Switch Housings underneath!
    const totalKeys = KEYBOARD_ROWS.reduce((acc, r) => acc + r.length, 0);
    const swHousingGeo = this._regGeo(new THREE.BoxGeometry(0.014, 0.0055, 0.014));
    const swMat = this._regMat(
      new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.4, metalness: 0.2 }),
    );
    const swInst = new THREE.InstancedMesh(swHousingGeo, swMat, totalKeys);
    const dummy = new THREE.Object3D();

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

        const geo = this._createSculptedKeycapGeo(
          kw,
          kd,
          kh,
          rIdx,
          kDef.kind === "space",
          cellIdx,
        );
        const mesh = new THREE.Mesh(geo, this.keycapMat);
        const restY = 0.0068;
        mesh.position.set(cx, restY, rowZ);
        mesh.name = `MechKey_${kDef.code}`;
        this.deckTiltGroup.add(mesh);
        this.keyMeshes.push(mesh);

        const pitchSeed = Math.max(
          0,
          Math.min(1, (curU / 15.0) * 0.75 + (rIdx / 6.0) * 0.25),
        );
        const rt: KeyRuntime = {
          def: kDef,
          mesh,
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
        this.keyByMesh.set(mesh, rt);

        curU += kDef.u + (kDef.gapAfter ?? 0);
        cellIdx++;
      });
    });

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

      // Subtle inner dish highlight bevel + fine living-illustration ink border
      ctx.strokeStyle = "rgba(255,255,255,0.25)";
      ctx.lineWidth = 2;
      ctx.strokeRect(x0 + 5, y0 + 5, cw - 10, ch - 10);
      ctx.strokeStyle = "rgba(28,34,28,0.26)";
      ctx.lineWidth = 1.6;
      ctx.strokeRect(x0 + 2, y0 + 2, cw - 4, ch - 4);

      // Paint bottom-right corner swatch with slightly darker skirt shade for 4 side skirts!
      ctx.fillStyle = side;
      ctx.fillRect(x0 + cw * 0.78, y0 + ch * 0.78, cw * 0.22, ch * 0.22);

      // Crisp Cherry/GMK upper-left legend typography (bold matte PBT ink for high legibility!)
      if (k.def.label) {
        ctx.fillStyle = fg;
        const isWord = k.def.label.length >= 3;
        ctx.font = `${isWord ? "700 19px" : "700 29px"} "Segoe UI Variable Display", "Inter", sans-serif`;
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(k.def.label, x0 + 13, y0 + 11);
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

  private _createKoiGeometry(primaryHex: number, accentHex: number): {
    bodyGeo: THREE.BufferGeometry;
    tailGeo: THREE.BufferGeometry;
  } {
    // Sculpted 8-ring spindle koi body with dorsal Kohaku calico vertex-color patches!
    const prof: [number, number, number][] = [
      [0.011, 0.0012, 0.0010],
      [0.008, 0.0032, 0.0028],
      [0.003, 0.0044, 0.0038],
      [-0.002, 0.0040, 0.0035],
      [-0.007, 0.0028, 0.0026],
      [-0.011, 0.0016, 0.0016],
      [-0.014, 0.0008, 0.0010],
    ];
    const N = 10;
    const pos: number[] = [];
    const cols: number[] = [];
    const baseC = new THREE.Color(primaryHex);
    const patchC = new THREE.Color(accentHex);

    const ringPts: [number, number, number][][] = [];
    for (const [z, rx, ry] of prof) {
      const ring: [number, number, number][] = [];
      for (let k = 0; k < N; k++) {
        const a = (k / N) * Math.PI * 2;
        ring.push([Math.cos(a) * rx, Math.sin(a) * ry, z]);
      }
      ringPts.push(ring);
    }

    const pushVert = (v: [number, number, number]) => {
      pos.push(v[0], v[1], v[2]);
      const isPatch =
        v[1] > 0.0 && Math.sin(v[2] * 360.0 + v[0] * 180.0) > -0.15;
      const c = isPatch ? patchC : baseC;
      cols.push(c.r, c.g, c.b);
    };

    for (let r = 0; r < ringPts.length - 1; r++) {
      const r0 = ringPts[r];
      const r1 = ringPts[r + 1];
      for (let k = 0; k < N; k++) {
        const kn = (k + 1) % N;
        pushVert(r0[k]);
        pushVert(r0[kn]);
        pushVert(r1[kn]);
        pushVert(r0[k]);
        pushVert(r1[kn]);
        pushVert(r1[k]);
      }
    }

    const bodyGeo = new THREE.BufferGeometry();
    bodyGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    bodyGeo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
    bodyGeo.computeVertexNormals();

    // Flowing horizontal forked caudal + pectoral fins so koi read clearly from elevated 3/4 view!
    const tPos = [
      // Horizontal/fanned forked caudal tail fin (visible from top-down!)
      0, 0.0004, 0,
      0.0046, 0.0008, -0.0085,
      0, 0.0002, -0.0045,
      0, 0.0002, -0.0045,
      -0.0046, 0.0008, -0.0085,
      0, 0.0004, 0,
      // Vertical dorsal/tail crest
      0, 0.0008, 0,
      0, 0.0032, -0.0075,
      0, -0.0018, -0.0070,
    ];
    const tailGeo = new THREE.BufferGeometry();
    tailGeo.setAttribute("position", new THREE.Float32BufferAttribute(tPos, 3));
    tailGeo.computeVertexNormals();

    return {
      bodyGeo: this._regGeo(bodyGeo),
      tailGeo: this._regGeo(tailGeo),
    };
  }

  private _buildOldWorldMossKoiAndAngler(): void {
    // 1. 220 Fine Multi-Tuft Velvety Botanical Moss Micro-Florets hugging the bezel & switch crevices (@lifelikeone Old World!)
    const mossGeo = this._regGeo(new THREE.IcosahedronGeometry(0.0023, 0));
    const mossMat = this._regMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.96,
        metalness: 0.0,
      }),
    );
    const mossClusters: [number, number, number, number, number][] = [];
    // Dense velvety moss seat mat along front-left bezel right under DeepSeek娘 (-0.168..-0.016, z=+0.075..+0.090)
    for (let i = 0; i < 148; i++) {
      const t = i / 147;
      const mx = -0.170 + t * 0.156 + Math.sin(i * 7.3) * 0.0055;
      const mz = 0.0815 + Math.cos(i * 5.9) * 0.0068;
      const my = 0.0110 + (Math.sin(i * 3.7) * 0.5 + 0.5) * 0.0024;
      const sc = 0.65 + (i % 7) * 0.15;
      mossClusters.push([mx, my, mz, sc, i]);
    }
    // Fine creeping moss micro-tufts along front-right corner, left bezel edge & bottom switch crevices
    const anchorPatches: [number, number, number, number][] = [
      [-0.194, 0.011, 0.068, 9],
      [-0.195, 0.011, 0.044, 7],
      [-0.092, 0.007, 0.065, 10],
      [-0.064, 0.007, 0.065, 10],
      [0.138, 0.011, 0.082, 12],
      [0.164, 0.011, 0.082, 12],
      [0.186, 0.011, 0.079, 8],
      [0.190, 0.013, -0.076, 8],
    ];
    let seedCounter = 200;
    for (const [ax, ay, az, cnt] of anchorPatches) {
      for (let j = 0; j < cnt; j++) {
        seedCounter++;
        const jx = ax + Math.sin(seedCounter * 4.1) * 0.0085;
        const jz = az + Math.cos(seedCounter * 5.3) * 0.0055;
        const jy = ay + (j % 3) * 0.0008;
        mossClusters.push([jx, jy, jz, 0.60 + (j % 5) * 0.16, seedCounter]);
      }
    }

    const mossInst = new THREE.InstancedMesh(mossGeo, mossMat, mossClusters.length);
    const dummy = new THREE.Object3D();
    const mCol = new THREE.Color();
    mossClusters.forEach(([mx, my, mz, sc, seed], i) => {
      dummy.position.set(mx, my, mz);
      dummy.rotation.set(seed * 0.9, seed * 1.7, seed * 0.6);
      dummy.scale.set(sc * 1.25, sc * 0.72, sc * 1.15);
      dummy.updateMatrix();
      mossInst.setMatrixAt(i, dummy.matrix);
      // Rich 3-tone botanical moss palette: deep forest moss -> olive moss -> sunlit spore tips!
      const shadeT = Math.sin(seed * 2.9) * 0.5 + 0.5;
      mCol.setRGB(
        THREE.MathUtils.lerp(0.11, 0.36, shadeT),
        THREE.MathUtils.lerp(0.28, 0.54, shadeT),
        THREE.MathUtils.lerp(0.07, 0.15, shadeT),
      );
      mossInst.setColorAt(i, mCol);
    });
    mossInst.instanceMatrix.needsUpdate = true;
    if (mossInst.instanceColor) mossInst.instanceColor.needsUpdate = true;
    this.deckTiltGroup.add(mossInst);

    // 2. Two Exposed Vintage Cream MX `+` Cross-Stem Tactile Switches (visible bare switch mechanics!)
    const stemHousingMat = this._regMat(
      new THREE.MeshStandardMaterial({ color: 0xe6dec6, roughness: 0.46 }),
    );
    const stemCrossMat = this._regMat(
      new THREE.MeshStandardMaterial({ color: 0xc97a4b, roughness: 0.38 }),
    );
    const housingGeo = this._regGeo(new THREE.BoxGeometry(0.013, 0.0055, 0.013));
    const barAGeo = this._regGeo(new THREE.BoxGeometry(0.0044, 0.0038, 0.0013));
    const barBGeo = this._regGeo(new THREE.BoxGeometry(0.0013, 0.0038, 0.0044));

    for (const [sx, sy, sz] of [
      [-0.142, 0.013, 0.081],
      [0.162, 0.013, 0.082],
    ]) {
      const swGrp = new THREE.Group();
      swGrp.position.set(sx, sy, sz);
      const base = new THREE.Mesh(housingGeo, stemHousingMat);
      const stem = new THREE.Group();
      stem.position.y = 0.0038;
      stem.add(new THREE.Mesh(barAGeo, stemCrossMat), new THREE.Mesh(barBGeo, stemCrossMat));
      swGrp.add(base, stem);
      this.deckTiltGroup.add(swGrp);
      this.exposedStems.push(stem);
    }

    // 3. Clearwater-Inspired Caustic Shallow Pond + 18 Sunken Tilted Keycaps + 3 Koi + Duckweed!
    this.pondGroup.position.set(-0.01, 0.0, 0.162);
    this.root.add(this.pondGroup);

    const pondBedGeo = this._regGeo(new THREE.PlaneGeometry(0.44, 0.172, 1, 1));
    pondBedGeo.rotateX(-Math.PI * 0.5);
    this.pondBedMat = this._regMat(
      new THREE.ShaderMaterial({
        vertexShader: POND_VERT,
        fragmentShader: POND_BED_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uNight: { value: 0 },
        },
        transparent: true,
        depthWrite: false,
      }),
    );
    const pondBedMesh = new THREE.Mesh(pondBedGeo, this.pondBedMat);
    pondBedMesh.position.y = 0.0005;
    this.pondGroup.add(pondBedMesh);

    // 18 Sunken Tilted Vintage Keycaps truly submerged on the pond bed (sk.y = -0.0052 so tops sit below water & below koi!)
    this.sunkenKeyMat = this._regMat(
      new THREE.MeshStandardMaterial({
        map: this.atlasTex,
        color: 0x7eb8a8,
        roughness: 0.55,
        metalness: 0.02,
      }),
    );
    const sunkenCodes = [
      "KeyJ", "KeyR", "KeyV", "KeyG", "KeyC", "KeyE",
      "KeyD", "KeyU", "KeyT", "KeyA", "KeyS", "KeyK",
      "KeyO", "KeyW", "KeyL", "KeyN", "KeyM", "KeyF",
    ];
    sunkenCodes.forEach((code, idx) => {
      const srcKey = this.keyByCode.get(code);
      if (!srcKey) return;
      const col = idx % 6;
      const row = Math.floor(idx / 6);
      const kx = -0.145 + col * 0.056 + Math.sin(idx * 2.7) * 0.014;
      const kz = -0.044 + row * 0.042 + Math.cos(idx * 3.4) * 0.010;
      const sk = new THREE.Mesh(srcKey.mesh.geometry, this.sunkenKeyMat);
      sk.position.set(kx, -0.0052 - (idx % 3) * 0.0005, kz);
      sk.rotation.set(
        Math.sin(idx * 1.9) * 0.22,
        idx * 0.85,
        Math.cos(idx * 2.3) * 0.20,
      );
      sk.scale.setScalar(0.82);
      this.pondGroup.add(sk);
    });

    // 3 Bold, Vivid Living 3D Koi Fish swimming cleanly ABOVE the sunken keycaps (@lifelikeone scale!)
    const koiSpecs: {
      c1: number;
      c2: number;
      cx: number;
      cz: number;
      rx: number;
      rz: number;
      spd: number;
      sc: number;
    }[] = [
      { c1: 0xfffdf6, c2: 0xf0481c, cx: -0.056, cz: -0.022, rx: 0.052, rz: 0.026, spd: 0.78, sc: 1.75 },
      { c1: 0xfffaf0, c2: 0xe63818, cx: 0.070, cz: 0.014, rx: 0.064, rz: 0.034, spd: 0.62, sc: 2.20 },
      { c1: 0xfff7dc, c2: 0xeb8d1e, cx: -0.118, cz: 0.022, rx: 0.044, rz: 0.024, spd: 0.70, sc: 1.62 },
    ];
    const koiBodyMat = this._regMat(
      new THREE.MeshBasicMaterial({
        vertexColors: true,
      }),
    );
    const koiPecGeo = this._regGeo(new THREE.CircleGeometry(0.0023, 12));
    koiPecGeo.rotateX(-Math.PI * 0.5);
    const koiTailMat = this._regMat(
      new THREE.MeshBasicMaterial({
        color: 0xfff6eb,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
      }),
    );
    koiSpecs.forEach((ks, idx) => {
      const { bodyGeo, tailGeo } = this._createKoiGeometry(ks.c1, ks.c2);
      const kGrp = new THREE.Group();
      kGrp.scale.setScalar(ks.sc);
      const bMesh = new THREE.Mesh(bodyGeo, koiBodyMat);
      const pecL = new THREE.Mesh(koiPecGeo, koiTailMat);
      pecL.position.set(0.0034, -0.0004, 0.0025);
      pecL.rotation.y = -0.42;
      pecL.scale.set(1.15, 1, 0.55);
      const pecR = new THREE.Mesh(koiPecGeo, koiTailMat);
      pecR.position.set(-0.0034, -0.0004, 0.0025);
      pecR.rotation.y = 0.42;
      pecR.scale.set(1.15, 1, 0.55);
      const tMesh = new THREE.Mesh(tailGeo, koiTailMat);
      tMesh.position.set(0, 0, -0.0135);
      kGrp.add(bMesh, pecL, pecR, tMesh);
      kGrp.position.set(ks.cx, 0.0031, ks.cz);
      this.pondGroup.add(kGrp);
      this.kois.push({
        root: kGrp,
        tail: tMesh,
        cx: ks.cx,
        cz: ks.cz,
        rx: ks.rx,
        rz: ks.rz,
        speed: ks.spd,
        phase: idx * 2.1,
      });
    });

    // 52 Instanced Floating Emerald Duckweed Pads on the water surface!
    const weedGeo = this._regGeo(new THREE.CircleGeometry(0.0024, 7));
    weedGeo.rotateX(-Math.PI * 0.5);
    const weedMat = this._regMat(
      new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }),
    );
    const weedInst = new THREE.InstancedMesh(weedGeo, weedMat, 52);
    const wCol = new THREE.Color();
    const clusterCenters = [
      [-0.085, -0.032],
      [-0.025, 0.018],
      [0.092, 0.035],
      [0.128, -0.028],
      [-0.148, 0.012],
    ];
    for (let i = 0; i < 52; i++) {
      const cc = clusterCenters[i % clusterCenters.length];
      const wx = cc[0] + Math.sin(i * 5.1) * 0.024;
      const wz = cc[1] + Math.cos(i * 3.7) * 0.018;
      dummy.position.set(wx, 0.0036, wz);
      dummy.rotation.set(0, i * 1.1, 0);
      const ws = 0.65 + (i % 4) * 0.25;
      dummy.scale.set(ws * 1.2, 1, ws * 0.9);
      dummy.updateMatrix();
      weedInst.setMatrixAt(i, dummy.matrix);
      wCol.setRGB(
        0.32 + (i % 3) * 0.08,
        0.58 + (i % 4) * 0.07,
        0.16 + (i % 2) * 0.05,
      );
      weedInst.setColorAt(i, wCol);
    }
    weedInst.instanceMatrix.needsUpdate = true;
    if (weedInst.instanceColor) weedInst.instanceColor.needsUpdate = true;
    this.pondGroup.add(weedInst);

    // Red-and-White Spherical Fishing Bobber floating right below DeepSeek娘's bamboo rod tip!
    this.bobberGroup.position.set(-0.055, 0.0037, 0.155);
    const bobRed = new THREE.Mesh(
      this._regGeo(
        new THREE.SphereGeometry(0.0032, 14, 10, 0, Math.PI * 2, Math.PI * 0.48, Math.PI * 0.52),
      ),
      this._regMat(new THREE.MeshStandardMaterial({ color: 0xd93829, roughness: 0.28 })),
    );
    const bobWhite = new THREE.Mesh(
      this._regGeo(
        new THREE.SphereGeometry(0.0032, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.50),
      ),
      this._regMat(new THREE.MeshStandardMaterial({ color: 0xfaf7ef, roughness: 0.30 })),
    );
    const bobPin = new THREE.Mesh(
      this._regGeo(new THREE.CylinderGeometry(0.0005, 0.0005, 0.0032, 6)),
      this._regMat(new THREE.MeshBasicMaterial({ color: 0xd9482b })),
    );
    bobPin.position.y = 0.0038;
    this.bobberGroup.add(bobRed, bobWhite, bobPin);
    this.root.add(this.bobberGroup);

    // Taut Silver Fishing Line stretching dynamically from bamboo rod tip -> red-white bobber!
    this.fishingLinePos = new Float32Array([
      -0.061, 0.051, 0.155,
      -0.060, 0.025, 0.158,
      -0.059, 0.006, 0.160,
    ]);
    this.fishingLineGeo = this._regGeo(new THREE.BufferGeometry());
    this.fishingLineGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(this.fishingLinePos, 3),
    );
    const fishingLine = new THREE.Line(
      this.fishingLineGeo,
      this._regMat(
        new THREE.LineBasicMaterial({
          color: 0xf4f7f8,
          transparent: true,
          opacity: 0.78,
        }),
      ),
    );
    fishingLine.frustumCulled = false;
    this.root.add(fishingLine);

    // Clearwater Translucent Caustic & Concentric-Ripple Water Surface
    const pondWaterGeo = this._regGeo(new THREE.PlaneGeometry(0.44, 0.172, 1, 1));
    pondWaterGeo.rotateX(-Math.PI * 0.5);
    this.pondWaterMat = this._regMat(
      new THREE.ShaderMaterial({
        vertexShader: POND_VERT,
        fragmentShader: POND_WATER_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uNight: { value: 0 },
          uBitePulse: { value: 0 },
          uAnkleL: { value: new THREE.Vector2(-0.0647, -0.0698) },
          uAnkleR: { value: new THREE.Vector2(-0.0695, -0.0674) },
          uBobber: { value: new THREE.Vector2(-0.045, -0.007) },
        },
        transparent: true,
        depthWrite: false,
      }),
    );
    const pondWaterMesh = new THREE.Mesh(pondWaterGeo, this.pondWaterMat);
    pondWaterMesh.position.y = 0.0038;
    this.pondGroup.add(pondWaterMesh);

    // 4. Seated Miniature DeepSeek娘 Angler Perched on the Front Mossy Keyboard Bezel!
    this.anglerHolder.position.set(-0.082, 0.0190, 0.084);
    this.anglerHolder.rotation.set(0, 0.48, 0);
    this.anglerHolder.scale.setScalar(0.066);
    this.root.add(this.anglerHolder);

    // Exact Blender-exported rod tip anchor (-0.138, 0.4836, 1.0881) in model space
    this.rodTipAnchor.position.set(-0.138, 0.4836, 1.0881);
    this.anglerHolder.add(this.rodTipAnchor);

    // Invisible click-collider around Seated DeepSeek娘 for direct mouse interaction!
    this.anglerHitMesh = new THREE.Mesh(
      this._regGeo(new THREE.SphereGeometry(0.032, 10, 8)),
      this._regMat(new THREE.MeshBasicMaterial({ visible: false })),
    );
    this.anglerHitMesh.position.set(-0.080, 0.034, 0.086);
    this.anglerHitMesh.name = "Keyboard_DeepSeek_Angler_Hit";
    this.root.add(this.anglerHitMesh);

    if (typeof window !== "undefined") {
      const loader = new GLTFLoader();
      loader.load(
        "/assets/wilderness/keyboard_deepseek_angler.glb?v=2026angler2",
        (gltf) => {
          const model = gltf.scene;
          model.traverse((obj) => {
            obj.frustumCulled = false;
            const n = obj.name;
            if (n.startsWith("Angler_Spine")) this.anglerBones.spine = obj;
            else if (n.startsWith("Angler_Head")) this.anglerBones.head = obj;
            else if (n.startsWith("Angler_Knee_L")) this.anglerBones.kneeL = obj;
            else if (n.startsWith("Angler_Knee_R")) this.anglerBones.kneeR = obj;
            else if (n.startsWith("Angler_Arms")) {
              this.anglerBones.arms = obj;
            } else if (n.startsWith("Angler_WhaleTail")) {
              this.anglerBones.whaleTail = obj;
            }

            if ((obj as THREE.Mesh).isMesh) {
              const m = (obj as THREE.Mesh).material;
              const arr = Array.isArray(m) ? m : [m];
              arr.forEach((mat) => {
                if (mat) mat.side = THREE.DoubleSide;
              });
            }
          });
          this.anglerHolder.add(model);
        },
        undefined,
        (err) => {
          console.warn("Failed to load keyboard_deepseek_angler.glb", err);
        },
      );
    }
  }

  triggerAnglerBite(fromClick = false): void {
    this.bitePulse = 1.0;
    this.stemTravel = 0.0034;
    if (fromClick) {
      this.onNotice?.({
        zh: "DeepSeek 大肥鱼女仆正坐在苔藓键盘边垂钓锦鲤 · 敲击按键会惊动红白鱼漂与水中沉键",
        en: "DEEPSEEK MAID ANGLING KOI ON THE MOSSY KEYBOARD · TYPING RIPPLES THE BOBBER & SUNKEN KEYS",
      });
    }
  }

  private _keyKindOf(def: KeyDef): MechKeyKind {
    if (def.kind === "space") return "space";
    if (def.code === "Enter") return "enter";
    if (def.kind === "mod" || def.kind === "accent") return "mod";
    return "alpha";
  }

  private _flashKeyGlow(k: KeyRuntime): void {
    this.activeGlowMesh.position.set(k.mesh.position.x, 0.0048, k.mesh.position.z);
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
    this.triggerAnglerBite(false);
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

  clickKeyMesh(obj: THREE.Object3D): boolean {
    const k = this.keyByMesh.get(obj);
    if (!k) return false;

    if (this.autoTyping) {
      this.autoTyping = false;
      this._emitConfig();
    }
    k.held = false;
    k.travel = 0.0037;
    k.vel = -0.045;
    this._flashKeyGlow(k);
    this.triggerAnglerBite(false);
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
          zh: "客制键盘轴体：佳达隆油王轴 (55g 线性深沉麻将音)",
          en: "SWITCH LAB: GATERON OIL KING (55G DEEP POM THOCK)",
        },
        mxblue: {
          zh: "客制键盘轴体：Cherry MX 青轴 (60g 清脆二段段落音)",
          en: "SWITCH LAB: CHERRY MX BLUE (60G CRISP CLICK JACKET)",
        },
        holypanda: {
          zh: "客制键盘轴体：圣熊猫轴 Holy Panda (67g 提前大段落石子音)",
          en: "SWITCH LAB: DROP HOLY PANDA (67G TACTILE MARBLE POP)",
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
        zh: `已切换键帽与铝坨坨外壳主题：${th.nameZh}`,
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
              zh: "已开启自动试轴联动 · 3D 键帽与千禧电脑屏幕正同步打字",
              en: "AUTO-TYPE LINKAGE ON · 3D KEYCAPS & XP SCREEN TYPING IN SYNC",
            }
          : {
              zh: "已停止自动试轴演示",
              en: "AUTO-TYPE DEMO PAUSED",
            },
      );
    }
  }

  toggleAutoType(): void {
    this.setAutoType("toggle", true);
  }

  update(dt: number, time: number, nightBlend = 0): void {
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
    this.triggerAnglerBite(false);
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

    // 144Hz Per-Key MX Spring Physics (3.8mm max travel, crisp rebound!)
    const MAX_TRAVEL = 0.0038;
    for (let i = 0; i < this.keys.length; i++) {
      const k = this.keys[i];
      const target = k.held ? MAX_TRAVEL : 0.0;
      const force = (target - k.travel) * 460.0 - k.vel * 30.0;
      k.vel += force * dt;
      k.travel = THREE.MathUtils.clamp(k.travel + k.vel * dt, 0.0, MAX_TRAVEL);
      k.mesh.position.y = k.restY - k.travel;
    }

    if (this.activeGlowAlpha > 0) {
      this.activeGlowAlpha = Math.max(0, this.activeGlowAlpha - dt * 3.6);
      this.activeGlowMat.opacity = this.activeGlowAlpha;
    }

    // Animate exposed `+` cross-stem mechanical switches
    this.stemTravel = Math.max(0, this.stemTravel - dt * 0.022);
    for (const st of this.exposedStems) {
      st.position.y = 0.0038 - this.stemTravel;
    }

    // Decay keystroke / click bobber-bite impulse
    if (this.bitePulse > 0) {
      this.bitePulse = Math.max(0, this.bitePulse - dt * 1.65);
    }

    // Update Clearwater pond shaders & bobber dip + ripples
    if (this.pondBedMat && this.pondWaterMat) {
      this.pondBedMat.uniforms.uTime.value = time;
      this.pondBedMat.uniforms.uNight.value = nightBlend;
      this.pondWaterMat.uniforms.uTime.value = time;
      this.pondWaterMat.uniforms.uNight.value = nightBlend;
      this.pondWaterMat.uniforms.uBitePulse.value = this.bitePulse;
    }

    // 144Hz Live Skeletal Micro-Animation on Seated DeepSeek娘 (swinging legs in water, wagging whale tail, rod tug!)
    const legSpeed = 2.6 + this.bitePulse * 4.5;
    const legAmp = 0.12 + this.bitePulse * 0.10;
    const swingL = Math.sin(time * legSpeed) * legAmp;
    const swingR = -Math.sin(time * legSpeed + 0.35) * legAmp;
    if (this.anglerBones.kneeL) {
      this.anglerBones.kneeL.rotation.x = swingL;
    }
    if (this.anglerBones.kneeR) {
      this.anglerBones.kneeR.rotation.x = swingR;
    }
    if (this.anglerBones.whaleTail) {
      const tailSpd = 3.4 + this.bitePulse * 7.5;
      this.anglerBones.whaleTail.rotation.y = Math.sin(time * tailSpd) * (0.18 + this.bitePulse * 0.16);
      this.anglerBones.whaleTail.rotation.z = Math.cos(time * tailSpd * 0.6) * 0.08;
    }
    if (this.anglerBones.spine) {
      this.anglerBones.spine.rotation.x = Math.sin(time * 1.5) * 0.03 - this.bitePulse * 0.07;
    }
    if (this.anglerBones.head) {
      this.anglerBones.head.rotation.y = Math.sin(time * 0.95) * 0.11;
      this.anglerBones.head.rotation.x = Math.sin(time * 1.3 + 0.8) * 0.04 - this.bitePulse * 0.08;
    }
    if (this.anglerBones.arms) {
      this.anglerBones.arms.rotation.x =
        Math.sin(time * 1.8) * 0.025 - Math.sin(this.bitePulse * Math.PI) * 0.18;
    }

    // Track exact dangling ankle positions in pond water for live concentric ripple rings!
    if (this.pondWaterMat) {
      (this.pondWaterMat.uniforms.uAnkleL.value as THREE.Vector2).set(
        -0.0647,
        -0.0698 - swingL * 0.011,
      );
      (this.pondWaterMat.uniforms.uAnkleR.value as THREE.Vector2).set(
        -0.0695,
        -0.0674 - swingR * 0.011,
      );
    }

    // Bobbing Red-and-White Float + Live Taut Silver Fishing Line from Bamboo Rod Tip!
    const bobDip =
      Math.sin(time * 3.2) * 0.00045 -
      Math.sin(this.bitePulse * Math.PI) * 0.0024 * Math.cos(time * 16.0 * this.bitePulse);
    this.bobberGroup.position.y = 0.0037 + bobDip;
    this.bobberGroup.rotation.z = Math.sin(time * 2.7) * 0.09 + this.bitePulse * 0.22;

    if (this.fishingLineGeo) {
      this.anglerHolder.updateMatrixWorld(true);
      this.rodTipAnchor.getWorldPosition(this._tmpTipWorld);
      this._tmpTipLocal.copy(this._tmpTipWorld);
      this.root.worldToLocal(this._tmpTipLocal);
      const rodLift = Math.sin(this.bitePulse * Math.PI) * 0.007;
      const tx = this._tmpTipLocal.x;
      const ty = this._tmpTipLocal.y + rodLift;
      const tz = this._tmpTipLocal.z;
      const bx = this.bobberGroup.position.x;
      const by = this.bobberGroup.position.y + 0.0038;
      const bz = this.bobberGroup.position.z;

      this.fishingLinePos[0] = tx;
      this.fishingLinePos[1] = ty;
      this.fishingLinePos[2] = tz;
      // Subtle natural line sag midpoint
      this.fishingLinePos[3] = (tx + bx) * 0.5;
      this.fishingLinePos[4] = (ty + by) * 0.5 - 0.0025 * (1.0 - this.bitePulse);
      this.fishingLinePos[5] = (tz + bz) * 0.5;
      this.fishingLinePos[6] = bx;
      this.fishingLinePos[7] = by;
      this.fishingLinePos[8] = bz;
      (
        this.fishingLineGeo.getAttribute("position") as THREE.BufferAttribute
      ).needsUpdate = true;
    }

    // 3 Living Swimming Koi Fish weaving around sunken keycaps & darting toward the bobber on keystrokes!
    for (let i = 0; i < this.kois.length; i++) {
      const koi = this.kois[i];
      const kt = time * koi.speed * (1.0 + this.bitePulse * 0.85) + koi.phase;
      let nx = koi.cx + Math.sin(kt) * koi.rx;
      let nz = koi.cz + Math.sin(kt * 2.0) * koi.rz;
      if (i === 0 && this.bitePulse > 0.05) {
        // Lead Kohaku koi darts curiously toward the red-white bobber (-0.045, -0.007)!
        nx = THREE.MathUtils.lerp(nx, -0.045, this.bitePulse * 0.52);
        nz = THREE.MathUtils.lerp(nz, -0.009, this.bitePulse * 0.52);
      }
      const dx = nx - koi.root.position.x;
      const dz = nz - koi.root.position.z;
      koi.root.position.set(nx, 0.0031, nz);
      if (Math.abs(dx) + Math.abs(dz) > 0.00002) {
        koi.root.rotation.y = Math.atan2(dx, dz);
      }
      koi.tail.rotation.y = Math.sin(time * (9.5 + this.bitePulse * 8.0) + koi.phase) * 0.38;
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
  id: "monitor" | "crt" | "lamp" | "music" | "console" | "keyboard";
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

  private onReady?: () => void;
  private onInteract?: (notice: WildernessInteractionNotice) => void;
  private composer: WoodlandPostComposer;
  private mechKeyboard!: SwitchLabKeyboard3D;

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
  private illustFilterOn = false;
  private illustBlend = 0;
  private anglerDioramaOn = false;
  private anglerDioramaBlend = 0;
  private hoveredAngler = false;
  private bloomPulse = 0;

  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2(999, 999);
  private pointerDirty = false;
  private hotspots: InteractiveHotspot[] = [];
  private hoveredHotspot: InteractiveHotspot | null = null;
  private hoveredKeyMesh: THREE.Object3D | null = null;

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
  private crtDimmerMat: THREE.MeshBasicMaterial | null = null;

  private bakedMats: THREE.MeshBasicMaterial[] = [];
  private foliageSwayNodes: FoliageSwayItem[] = [];
  private butterflies: ButterflyActor[] = [];
  private herons: HeronActor[] = [];
  private chairSeatObj: THREE.Object3D | null = null;
  private clockSecondHand: THREE.Object3D | null = null;
  private clockMinuteHand: THREE.Object3D | null = null;

  private sunbeamMats: THREE.ShaderMaterial[] = [];
  private dustPoints!: THREE.Points;
  private dustMat!: THREE.PointsMaterial;
  private dustPositions!: Float32Array;

  // Akella #6F9BE4 luminous summer sky-mist haze by day -> serene moonlit indigo at night!
  private readonly dayFogLinear = new THREE.Color().setRGB(0.32, 0.56, 0.84);
  private readonly nightFogLinear = new THREE.Color().setRGB(0.018, 0.044, 0.085);
  private readonly curFogLinear = new THREE.Color().setRGB(0.32, 0.56, 0.84);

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
  ) {
    this.onReady = onReady;
    this.onInteract = onInteract;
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
      Math.abs(this.anglerDioramaBlend - (this.anglerDioramaOn ? 1 : 0)) > 0.002 ||
      Math.abs(this.illustBlend - (this.illustFilterOn ? 1 : 0)) > 0.002 ||
      this.bloomPulse > 0.005
    );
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
    this.scene.add(this.sunLight);

    this.fillDirLight = new THREE.DirectionalLight(0xc2e0ff, 1.35);
    this.fillDirLight.position.set(4.5, 4.2, 5.2);
    this.scene.add(this.fillDirLight);

    this.deskLampLight = new THREE.PointLight(0xffb25e, 0.75, 5.5, 1.6);
    this.deskLampLight.position.set(0.58, 0.42, -0.18);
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
      }),
    );
    const lakeGeo = this._regGeo(new THREE.PlaneGeometry(38, 13, 1, 1));
    lakeGeo.rotateX(-Math.PI * 0.5);
    const lakeMesh = new THREE.Mesh(lakeGeo, this.waterMat);
    lakeMesh.position.set(0.5, -0.775, -13.2);
    this.scene.add(lakeMesh);
  }

  private _buildInstancedWindMeadowAndFlowers(): void {
    // 4,600 Curved 3-Segment Wind-Rippling Meadow Grass Blades (1 single draw call!)
    const segs = 3;
    const w0 = 0.018;
    const hBlade = 0.21;
    const pos: number[] = [];
    const uvs: number[] = [];
    const idx: number[] = [];

    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const w = w0 * (1.0 - t * 0.88);
      const y = t * hBlade;
      const zCurve = t * t * 0.032;
      pos.push(-w, y, zCurve, w, y, zCurve);
      uvs.push(0, t, 1, t);
      if (s < segs) {
        const b = s * 2;
        idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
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

    const COUNT = 4600;
    const grassInst = new THREE.InstancedMesh(bladeGeo, this.grassMat, COUNT);
    const dummy = new THREE.Object3D();

    // Deterministic Halton-like meadow distribution surrounding the weathered cedar timber deck
    let placed = 0;
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    while (placed < COUNT) {
      const ang = rand() * Math.PI * 2;
      const r = 1.42 + Math.pow(rand(), 0.68) * 6.9;
      const gx = Math.cos(ang) * r - 0.1;
      const gz = Math.sin(ang) * r + 0.25;
      // Leave clean breathing room on the weathered timber deck planks: X in [-1.58, 1.42], Z in [-0.78, 1.38]
      if (gx > -1.58 && gx < 1.44 && gz > -0.80 && gz < 1.40) {
        continue;
      }
      const distEdge = Math.hypot(gx + 0.1, gz - 0.25);
      const baseY = -0.765 - Math.max(0, distEdge - 6.8) * 0.04;
      dummy.position.set(gx, baseY, gz);
      dummy.rotation.set(
        (rand() - 0.5) * 0.18,
        rand() * Math.PI * 2,
        (rand() - 0.5) * 0.18,
      );
      const sc = 0.72 + rand() * 0.85;
      dummy.scale.set(sc, sc * (0.85 + rand() * 0.55), sc);
      dummy.updateMatrix();
      grassInst.setMatrixAt(placed, dummy.matrix);
      placed++;
    }
    grassInst.instanceMatrix.needsUpdate = true;
    this.scene.add(grassInst);

    // 140 Sunlit Meadow Daisies & Golden Buttercups nestled among the grass!
    const petalGeo = this._regGeo(new THREE.CircleGeometry(0.024, 7));
    petalGeo.rotateX(-Math.PI * 0.5);
    const flowerMatWhite = this._regMat(
      new THREE.MeshBasicMaterial({ color: 0xfffbed, side: THREE.DoubleSide }),
    );
    const flowerMatGold = this._regMat(
      new THREE.MeshBasicMaterial({ color: 0xffd84d, side: THREE.DoubleSide }),
    );
    const whiteFlowers = new THREE.InstancedMesh(petalGeo, flowerMatWhite, 85);
    const goldFlowers = new THREE.InstancedMesh(petalGeo, flowerMatGold, 55);

    for (let i = 0; i < 140; i++) {
      const ang = rand() * Math.PI * 2;
      const r = 1.65 + rand() * 4.8;
      const fx = Math.cos(ang) * r - 0.1;
      const fz = Math.sin(ang) * r + 0.25;
      if (fx > -1.65 && fx < 1.50 && fz > -0.85 && fz < 1.45) {
        dummy.scale.setScalar(0.001);
      } else {
        dummy.position.set(fx, -0.60 + rand() * 0.07, fz);
        dummy.rotation.set((rand() - 0.5) * 0.35, rand() * 6.28, (rand() - 0.5) * 0.35);
        dummy.scale.setScalar(0.8 + rand() * 0.65);
      }
      dummy.updateMatrix();
      if (i < 85) whiteFlowers.setMatrixAt(i, dummy.matrix);
      else goldFlowers.setMatrixAt(i - 85, dummy.matrix);
    }
    whiteFlowers.instanceMatrix.needsUpdate = true;
    goldFlowers.instanceMatrix.needsUpdate = true;
    this.scene.add(whiteFlowers, goldFlowers);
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

    // Register floating HUD & chassis for interactive raycasting
    this.hotspots.push({
      mesh: this.mechKeyboard.root,
      id: "keyboard",
      notice: {
        zh: "SwitchLab 客制机械键盘：可直接敲击实体键盘或点击任意 3D 键帽体验轴体声学",
        en: "SWITCHLAB 3D KEYBOARD: TYPE ON YOUR KEYBOARD OR CLICK ANY 3D KEYCAP",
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

  private _buildRecessedLcdGlassAndSteam(): void {
    const sw = MONITOR_SCREEN_W;
    const sh = MONITOR_SCREEN_H;
    const maxOffset = 0.008;
    const bezelGroup = new THREE.Group();
    bezelGroup.position.set(0, MONITOR_SCREEN_Y, MONITOR_SCREEN_Z);
    bezelGroup.rotation.set(MONITOR_TILT_X, 0, 0);
    this.scene.add(bezelGroup);

    const encloseMat = this._regMat(
      new THREE.MeshBasicMaterial({
        color: 0x16181c,
        side: THREE.DoubleSide,
        fog: false,
      }),
    );

    const leftWall = new THREE.Mesh(
      this._regGeo(new THREE.PlaneGeometry(maxOffset, sh)),
      encloseMat,
    );
    leftWall.position.set(-sw * 0.5, 0, maxOffset * 0.5);
    leftWall.rotation.y = Math.PI * 0.5;

    const rightWall = new THREE.Mesh(
      this._regGeo(new THREE.PlaneGeometry(maxOffset, sh)),
      encloseMat,
    );
    rightWall.position.set(sw * 0.5, 0, maxOffset * 0.5);
    rightWall.rotation.y = Math.PI * 0.5;

    const topWall = new THREE.Mesh(
      this._regGeo(new THREE.PlaneGeometry(sw, maxOffset)),
      encloseMat,
    );
    topWall.position.set(0, sh * 0.5, maxOffset * 0.5);
    topWall.rotation.x = Math.PI * 0.5;

    const botWall = new THREE.Mesh(
      this._regGeo(new THREE.PlaneGeometry(sw, maxOffset)),
      encloseMat,
    );
    botWall.position.set(0, -sh * 0.5, maxOffset * 0.5);
    botWall.rotation.x = Math.PI * 0.5;

    bezelGroup.add(leftWall, rightWall, topWall, botWall);

    if (typeof window !== "undefined") {
      const texLoader = new THREE.TextureLoader();

      const shadowTex = this._regTex(
        texLoader.load("/assets/wilderness/monitor/shadow-compressed.png"),
      );
      shadowTex.colorSpace = THREE.SRGBColorSpace;
      const shadowLayer = new THREE.Mesh(
        this._regGeo(new THREE.PlaneGeometry(sw, sh)),
        this._regMat(
          new THREE.MeshBasicMaterial({
            map: shadowTex,
            transparent: true,
            opacity: 0.36,
            depthWrite: false,
            fog: false,
          }),
        ),
      );
      shadowLayer.position.set(0, 0, 0.0015);
      bezelGroup.add(shadowLayer);

      const smudgeTex = this._regTex(
        texLoader.load("/assets/wilderness/monitor/smudges.jpg"),
      );
      smudgeTex.colorSpace = THREE.SRGBColorSpace;
      const smudgeLayer = new THREE.Mesh(
        this._regGeo(new THREE.PlaneGeometry(sw, sh)),
        this._regMat(
          new THREE.MeshBasicMaterial({
            map: smudgeTex,
            blending: THREE.AdditiveBlending,
            transparent: true,
            opacity: 0.06,
            depthWrite: false,
            fog: false,
          }),
        ),
      );
      smudgeLayer.position.set(0, 0, 0.003);
      bezelGroup.add(smudgeLayer);

      const reflTex = this._regTex(
        texLoader.load("/assets/wilderness/monitor/reflection-compressed.png"),
      );
      reflTex.colorSpace = THREE.SRGBColorSpace;
      const reflLayer = new THREE.Mesh(
        this._regGeo(new THREE.PlaneGeometry(sw, sh)),
        this._regMat(
          new THREE.MeshBasicMaterial({
            map: reflTex,
            blending: THREE.AdditiveBlending,
            transparent: true,
            opacity: 0.05,
            depthWrite: false,
            fog: false,
          }),
        ),
      );
      reflLayer.position.set(0, 0, 0.0045);
      bezelGroup.add(reflLayer);

      this.crtDimmerMat = this._regMat(
        new THREE.MeshBasicMaterial({
          color: 0x05080c,
          transparent: true,
          opacity: 0.0,
          depthWrite: false,
          fog: false,
        }),
      );
      const dimmer = new THREE.Mesh(
        this._regGeo(new THREE.PlaneGeometry(sw, sh)),
        this.crtDimmerMat,
      );
      dimmer.position.set(0, 0, 0.002);
      bezelGroup.add(dimmer);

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
        }),
      );
      const steamGeo = this._regGeo(new THREE.PlaneGeometry(0.11, 0.34, 16, 48));
      steamGeo.translate(0, 0.17, 0);
      const steamMesh = new THREE.Mesh(steamGeo, this.coffeeSteamMat);
      steamMesh.position.set(0.74, 0.108, 0.16);
      this.scene.add(steamMesh);
    }
  }

  private _loadWoodlandClearingSceneGlb(): void {
    if (typeof window === "undefined") return;
    this.assetLoaded = false;
    const loader = new GLTFLoader();
    loader.load(
      "/assets/wilderness/millennium_dreamcore_scene.glb?v=2004lively2",
      (gltf) => {
        const root = gltf.scene;
        let swayIdx = 0;
        const sharedBakedShaders = new Map<string, THREE.ShaderMaterial>();

        root.traverse((obj) => {
          const nm = obj.name;

          // Fallback safety: hide any legacy static baked keyboard if present
          if (nm.includes("Prop_Keyboard")) {
            obj.visible = false;
            return;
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
                    mLow.includes("shrub") ||
                    mLow.includes("fern") ||
                    mLow.includes("grass");
                  if (isAlphaFoliage) {
                    // Lively-Crossing vibrant sunlit chartreuse-emerald foliage lift + cool sky-bounce shade!
                    sm.alphaTest = 0.36;
                    sm.transparent = false;
                    sm.depthWrite = true;
                    sm.side = THREE.DoubleSide;
                    sm.roughness = 0.62;
                    sm.metalness = 0.0;
                    sm.color.setRGB(1.26, 1.34, 1.05);
                    sm.emissive.setRGB(0.05, 0.13, 0.08);
                    sm.emissiveIntensity = 1.0;
                  } else {
                    sm.transparent = false;
                    sm.depthWrite = true;
                    sm.roughness = 0.82;
                    sm.metalness = 0.0;
                    sm.color.setRGB(1.12, 1.08, 1.02);
                  }
                  sm.fog = true;
                  sm.needsUpdate = true;
                }
              });
            }
          }

          if (nm.startsWith("Foliage_BroadleafOak_")) {
            obj.position.y -= 0.30;
          }

          if (nm.startsWith("Foliage_")) {
            const isSmall =
              nm.includes("Fern") || nm.includes("Grass") || nm.includes("Shrub");
            this.foliageSwayNodes.push({
              obj,
              rx: obj.rotation.x,
              ry: obj.rotation.y,
              rz: obj.rotation.z,
              amp: isSmall ? 0.025 : 0.010,
              freq: isSmall ? 1.25 : 0.68,
              phase: swayIdx * 1.37,
            });
            swayIdx++;
          }

          if (nm.includes("Env_chair_seat")) {
            this.chairSeatObj = obj;
          } else if (nm.includes("second_hand")) {
            this.clockSecondHand = obj;
          } else if (nm.includes("minute_hand")) {
            this.clockMinuteHand = obj;
          }

          if (nm.startsWith("Mon_")) {
            this.hotspots.push({
              mesh: obj,
              id: "monitor",
              notice: {
                zh: "HP TCO '03 液晶显示器：已走近屏幕 · 点击银色边框可退入林间草甸",
                en: "HP TCO '03 LCD MONITOR: FOCUSED · CLICK SILVER BEZEL TO STEP BACK",
              },
            });
          } else if (nm === "Comp_computer") {
            this.hotspots.push({
              mesh: obj,
              id: "crt",
              notice: {
                zh: "复古软驱台式主机：已切换千禧扫描线与光学色散滤镜",
                en: "RETRO FLOPPY PC: TOGGLED VINTAGE SCANLINE & DISPERSION FILTER",
              },
            });
          } else if (nm.startsWith("PH_DeskLamp_")) {
            this.hotspots.push({
              mesh: obj,
              id: "lamp",
              notice: {
                zh: "橙色摇臂台灯：已切换 林间晴昼 / 林深暮夜 光影",
                en: "ARTICULATED DESK LAMP: TOGGLED SUNLIT MEADOW / STARRY WOODS NIGHT",
              },
            });
          } else if (nm.startsWith("PH_Cassette_") || nm.startsWith("PH_Boombox_")) {
            this.hotspots.push({
              mesh: obj,
              id: "music",
              notice: {
                zh: "磁带随身听与树桩收录机：正在流式合成林间电钢琴旋律",
                en: "WALKMAN & STUMP BOOMBOX: STREAMING WOODLAND RHODES BGM",
              },
            });
          } else if (nm.startsWith("PH_GamingConsole_")) {
            this.hotspots.push({
              mesh: obj,
              id: "console",
              notice: {
                zh: "复古家用主机：Windows XP 的 D 盘中藏着第 74 层实机彩蛋",
                en: "RETRO CONSOLE: CHECK DRIVE D:\\ IN WINDOWS XP FOR FLOOR 74 SURPRISE",
              },
            });
          }
        });

        this.scene.add(root);
        this.assetLoaded = true;
        this._applyMoodToEnvironment();
        this.onReady?.();
      },
      undefined,
      (err) => {
        console.warn("Failed to load millennium_dreamcore_scene.glb", err);
        this.assetLoaded = true;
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
          blending: THREE.AdditiveBlending,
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
    this.dustPositions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.dustPositions[i * 3] = -3.4 + Math.random() * 6.8;
      this.dustPositions[i * 3 + 1] = -0.58 + Math.random() * 2.55;
      this.dustPositions[i * 3 + 2] = -2.8 + Math.random() * 4.8;
    }
    const dustGeo = this._regGeo(new THREE.BufferGeometry());
    dustGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(this.dustPositions, 3),
    );
    this.dustMat = this._regMat(
      new THREE.PointsMaterial({
        color: 0xfff6c8,
        size: 0.018,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.dustPoints = new THREE.Points(dustGeo, this.dustMat);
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

    // Hide daytime butterflies & herons softly as night fireflies awaken!
    const dayVis = this.nightBlend < 0.65;
    for (const bf of this.butterflies) bf.root.visible = dayVis;
    for (const hr of this.herons) hr.root.visible = dayVis;

    if (this.dustMat) {
      this.dustMat.color
        .setHex(0xfff6c8)
        .lerp(new THREE.Color(0xc8ff68), this.nightBlend);
      this.dustMat.size = THREE.MathUtils.lerp(0.017, 0.032, this.nightBlend);
      this.dustMat.opacity = THREE.MathUtils.lerp(0.50, 0.86, this.nightBlend);
    }
  }

  // ==========================================================================
  // Public Control Surface
  // ==========================================================================

  resize(width: number, height: number, dpr: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.dpr = dpr;
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.composer.resize(this.width, this.height, dpr);
  }

  toggleMood(): boolean {
    this.nightMode = !this.nightMode;
    this.onSfx?.({ type: "tap" });
    return this.nightMode;
  }

  toggleApproachHalo(): boolean {
    // Smoothly toggle between Full Windows XP Screen Focus (0.96) and Default Screen+Keyboard Linkage Workstation (0.52)
    this.anglerDioramaOn = false;
    this.targetWalk = this.targetWalk > 0.76 ? 0.52 : 0.96;
    return this.targetWalk > 0.76;
  }

  stepWalk(delta: number): boolean {
    if (this.anglerDioramaOn) {
      this.anglerDioramaOn = false;
    }
    if (delta < 0 && this.targetWalk <= 0.015 && this.walkProgress <= 0.04) {
      return false;
    }
    this.targetWalk = THREE.MathUtils.clamp(this.targetWalk + delta * 0.62, 0, 1);
    return true;
  }

  setWalkTarget(v: number): void {
    this.anglerDioramaOn = false;
    this.targetWalk = THREE.MathUtils.clamp(v, 0, 1);
  }

  resetWalk(): void {
    this.anglerDioramaOn = false;
    this.walkProgress = 0.12;
    this.targetWalk = 0.52;
  }

  suspendCombat(paused: boolean, preview = false): void {
    this.paused = paused;
    this.inspecting = preview;
  }

  setSwordHand(_reversed: boolean): void {}

  setPortraitView(closeUp: boolean): void {
    this.anglerDioramaOn = false;
    this.targetWalk = closeUp ? 0.96 : 0.52;
  }

  configureKeyboard(cmd: {
    profile?: MechSwitchProfile;
    colorwayIdx?: number;
    autoType?: boolean | "toggle";
    diorama?: boolean | "toggle";
    illust?: boolean | "toggle";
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
    if (cmd.diorama !== undefined) {
      this.anglerDioramaOn =
        cmd.diorama === "toggle" ? !this.anglerDioramaOn : cmd.diorama;
      this.onSfx?.({ type: "tap" });
      if (this.anglerDioramaOn) {
        this.mechKeyboard.triggerAnglerBite(false);
        this.onInteract?.({
          zh: "已切入「旧世界 · 键盘垂钓」微缩特写 · 敲击实体键盘或点按 3D 键帽可实时惊动红白鱼漂与锦鲤",
          en: "OLD WORLD KEYBOARD ANGLER DIORAMA · TYPE OR CLICK 3D KEYCAPS TO RIPPLE THE BOBBER & KOI",
        });
      } else {
        this.onInteract?.({
          zh: "已回到「屏幕与键盘」联动视角",
          en: "RETURNED TO SCREEN & KEYBOARD LINKAGE VIEW",
        });
      }
    }
    if (cmd.illust !== undefined) {
      this.illustFilterOn =
        cmd.illust === "toggle" ? !this.illustFilterOn : cmd.illust;
      this.onSfx?.({ type: "tap" });
      this.onInteract?.(
        this.illustFilterOn
          ? {
              zh: "已增强「旧世界手绘水彩墨线」着色器 · 钢笔轮廓与纸纹颗粒全开",
              en: "LIVING ILLUSTRATION SHADER ENHANCED · INK CONTOURS & GOUACHE STIPPLE ACTIVE",
            }
          : {
              zh: "已切回清透晴昼渲染",
              en: "RESTORED CRISP DAYLIGHT SHADING",
            },
      );
    }
  }

  setExternalMove(_dx: number, _dz: number): void {}

  queuePointer(ndc: { x: number; y: number }): void {
    this.pointerNdc.set(ndc.x, ndc.y);
    this.pointerDirty = true;
  }

  onPointerLeave(): void {
    this.hoveredHotspot = null;
    this.hoveredKeyMesh = null;
    this.hoveredAngler = false;
    this.hoveredInteractive = false;
  }

  onClick(ndc: { x: number; y: number }): boolean {
    this.queuePointer(ndc);
    this._raycastProps();

    // 0. Direct click on Seated DeepSeek娘 Angler on the front mossy keyboard bezel!
    if (this.hoveredAngler) {
      this.onSfx?.({ type: "tap" });
      this.mechKeyboard.triggerAnglerBite(true);
      if (!this.anglerDioramaOn && this.walkProgress < 0.36) {
        this.anglerDioramaOn = true;
      }
      return true;
    }

    // 1. Direct click on any of the 82 3D mechanical keycaps -> depresses keycap, plays switch sound & types live on the XP screen!
    if (this.hoveredKeyMesh) {
      if (this.mechKeyboard.clickKeyMesh(this.hoveredKeyMesh)) {
        if (!this.anglerDioramaOn && this.targetWalk < 0.36) {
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
        else if (hit.id === "keyboard") this.targetWalk = 0.52;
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

    // Priority 0: Check Seated DeepSeek娘 Angler on the keyboard bezel
    if (this.mechKeyboard.anglerHitMesh) {
      const aHits = this.raycaster.intersectObject(
        this.mechKeyboard.anglerHitMesh,
        false,
      );
      if (aHits.length > 0) {
        this.hoveredAngler = true;
        this.hoveredKeyMesh = null;
        this.hoveredHotspot = null;
        this.hoveredInteractive = true;
        return;
      }
    }
    this.hoveredAngler = false;

    // Priority 1: Check 82 individual 3D sculpted keycaps
    const keyHits = this.raycaster.intersectObjects(
      this.mechKeyboard.keyMeshes,
      false,
    );
    if (keyHits.length > 0) {
      this.hoveredKeyMesh = keyHits[0].object;
      this.hoveredHotspot = null;
      this.hoveredInteractive = true;
      return;
    }
    this.hoveredKeyMesh = null;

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

    if (w <= 0.52) {
      const t1 = smooth(0.02, 0.52, w);
      baseX = THREE.MathUtils.lerp(1.95, 0.10, t1);
      baseY = THREE.MathUtils.lerp(1.46, 0.64, t1);
      baseZ = THREE.MathUtils.lerp(3.95, 1.41, t1);

      lookX = THREE.MathUtils.lerp(-0.16, -0.01, t1);
      lookY = THREE.MathUtils.lerp(0.28, 0.276, t1);
      lookZ = THREE.MathUtils.lerp(-0.14, 0.045, t1);
      fov = THREE.MathUtils.lerp(43, 44, t1);
    } else {
      const t2 = smooth(0.52, 0.96, w);
      baseX = THREE.MathUtils.lerp(0.10, 0.0, t2);
      baseY = THREE.MathUtils.lerp(0.64, 0.466, t2);
      baseZ = THREE.MathUtils.lerp(1.41, 0.748, t2);

      lookX = THREE.MathUtils.lerp(-0.01, 0.0, t2);
      lookY = THREE.MathUtils.lerp(0.276, MONITOR_SCREEN_Y - 0.004, t2);
      lookZ = THREE.MathUtils.lerp(0.045, MONITOR_SCREEN_Z, t2);
      fov = THREE.MathUtils.lerp(44, 36, t2);
    }

    // Optional @lifelikeone "Old World // 旧世界" 3/4 Elevated Diagonal Keyboard + Seated AI娘 + Koi Pond Diorama Close-Up!
    if (this.anglerDioramaBlend > 0.001) {
      const db = this.anglerDioramaBlend;
      baseX = THREE.MathUtils.lerp(baseX, 0.235, db);
      baseY = THREE.MathUtils.lerp(baseY, 0.245, db);
      baseZ = THREE.MathUtils.lerp(baseZ, 0.565, db);
      lookX = THREE.MathUtils.lerp(lookX, -0.062, db);
      lookY = THREE.MathUtils.lerp(lookY, 0.014, db);
      lookZ = THREE.MathUtils.lerp(lookZ, 0.282, db);
      fov = THREE.MathUtils.lerp(fov, 34, db);
    }

    const focusCurve = smooth(0.52, 0.96, w);
    const orbitScale = THREE.MathUtils.lerp(0.75, 0.08, focusCurve);
    const effOrbit = orbit * orbitScale;
    const effTilt = tilt * THREE.MathUtils.lerp(0.24, 0.025, focusCurve);

    const breathe = Math.sin(time * 0.55) * 0.007 * (1 - focusCurve * 0.85);
    const px = softPointer.x * THREE.MathUtils.lerp(0.16, 0.014, focusCurve);
    const py = softPointer.y * THREE.MathUtils.lerp(0.09, 0.010, focusCurve);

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
      this.anglerDioramaBlend > 0.45
        ? "desk"
        : this.walkProgress > 0.72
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
    this.anglerDioramaBlend = THREE.MathUtils.lerp(
      this.anglerDioramaBlend,
      this.anglerDioramaOn ? 1 : 0,
      1 - Math.exp(-dt * 3.6),
    );
    this.illustBlend = THREE.MathUtils.lerp(
      this.illustBlend,
      this.illustFilterOn ? 1 : 0,
      1 - Math.exp(-dt * 5.0),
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

    this.mechKeyboard.update(dt, time, this.nightBlend);

    this.sunLight.intensity = THREE.MathUtils.lerp(2.95, 0.35, this.nightBlend);
    this.sunLight.color
      .setHex(0xfff5dc)
      .lerp(new THREE.Color(0x6e9bc4), this.nightBlend);
    this.hemiLight.intensity = THREE.MathUtils.lerp(1.85, 0.52, this.nightBlend);
    this.fillDirLight.intensity = THREE.MathUtils.lerp(1.35, 0.28, this.nightBlend);
    this.deskLampLight.intensity = THREE.MathUtils.lerp(
      0.65,
      3.25,
      this.nightBlend,
    );
    this.screenBounceLight.intensity = this.monitorPowerOn
      ? THREE.MathUtils.lerp(0.45, 0.95, this.nightBlend) + this.bloomPulse * 0.4
      : 0.02;

    if (motion && !this.paused) {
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

      const posAttr = this.dustPoints.geometry.getAttribute(
        "position",
      ) as THREE.BufferAttribute;
      for (let i = 0; i < this.dustPositions.length; i += 3) {
        this.dustPositions[i + 1] +=
          dt * THREE.MathUtils.lerp(0.018, 0.008, this.nightBlend) +
          Math.sin(time * 1.2 + i) * dt * 0.012 * this.nightBlend;
        this.dustPositions[i] += Math.sin(time * 0.55 + i) * dt * 0.016;
        this.dustPositions[i + 2] += Math.cos(time * 0.48 + i * 0.7) * dt * 0.014;
        if (this.dustPositions[i + 1] > 1.95) this.dustPositions[i + 1] = -0.58;
      }
      posAttr.needsUpdate = true;
    }

    this._updateCamera(time, softPointer, orbit, tilt);
    this._computeScreenProjection();

    if (this.crtDimmerMat) {
      this.crtDimmerMat.opacity = this.monitorPowerOn ? 0.0 : 0.92;
    }

    if (this.pointerDirty) {
      this.pointerDirty = false;
      this._raycastProps();
    }
  }

  render(renderer: THREE.WebGLRenderer): void {
    const illustStrength = Math.min(
      1.0,
      0.32 + this.anglerDioramaBlend * 0.48 + this.illustBlend * 0.65,
    );
    this.composer.render(
      renderer,
      this.scene,
      this.camera,
      this.skyMat.uniforms.uTime.value,
      0,
      this.bloomPulse,
      this.crtBlend,
      this.nightMode,
      illustStrength,
    );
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
    if (typeof window !== "undefined") {
      if (this._onKeyDownBound) {
        window.removeEventListener("keydown", this._onKeyDownBound);
      }
      if (this._onKeyUpBound) {
        window.removeEventListener("keyup", this._onKeyUpBound);
      }
    }
    this.mechKeyboard.dispose();
    this.composer.dispose();
    this.disposables.geos.forEach((g) => g.dispose());
    this.disposables.mats.forEach((m) => m.dispose());
    this.disposables.texs.forEach((t) => t.dispose());
  }
}
