import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { smooth } from "./motion";

/**
 * Volume II — Photorealistic Woodland Clearing × 2004 Honey-Oak Millennium Workstation
 * ------------------------------------------------------------------------------------
 * Powered by photoscanned CC0 1.0 Poly Haven nature assets & Cycles OptiX GI baking:
 *  - `millennium_dreamcore_scene.glb`:
 *      1) Sculpted 3D woodland clearing floor (`forest_ground_04` 2K soil/moss/pine-needles),
 *         weathered cedar timber platform embedded in the earth, photoscanned mossy boulders
 *         (`rock_moss_set_01/02`), mossy tree stump (`tree_stump_01`), and fallen mossy log
 *         (`dead_tree_trunk_02`) baked with dappled canopy leaf shadows via Cycles OptiX +
 *         `epping_forest_01_2k.hdr`.
 *      2) Real-time alpha-cutout photoscanned broadleaf trees (`tree_small_02`), woodland firs
 *         (`fir_sapling_medium`), understory shrubs (`shrub_02`), ferns (`fern_02`), and
 *         woodland grass (`grass_medium_01`) with gentle breeze sway.
 *      3) Grounded 2004 honey-oak desk, swivel chair, 19" `HP TCO '03` 4:3 silver LCD monitor,
 *         mechanical keyboard, mouse, floppy PC, steaming ceramic coffee mug, vintage Walkman,
 *         boombox, 《现代汉语词典》, 2003 magazine, twin-bell clock, and orange desk lamp.
 *  - `forest_pano_2k.jpg`: Authentic 360° real sunlit forest photography (`epping_forest_01`)
 *    seamlessly fused with `THREE.FogExp2` woodland mist, Tyndall canopy sunbeams, drifting
 *    forest pollen / twilight fireflies, and photographic ACES Filmic color grading.
 */

const DESK_RADIUS = 14.2;
export const MONITOR_SCREEN_W = 0.60;
export const MONITOR_SCREEN_H = 0.48; // Exact 5:4 / 4:3 19" HP TCO '03 LCD aperture (1024x820)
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
  | { type: "tap" };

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
// Photographic ACES Filmic + Natural Canopy Bloom Post-Processing Composer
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
    gl_FragColor = vec4(min(col * knee, vec3(4.5)), 1.0);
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
    vec2 dir = uv - vec2(0.5);
    // Crisp photographic optics by default; stronger vintage dispersion only when CRT filter is toggled
    float abStrength = 0.00028 + 0.0018 * uCrtMode;
    float off = abStrength * (0.18 + length(dir) * 1.10);
    float r = texture2D(tScene, uv + dir * off).r;
    float g = texture2D(tScene, uv).g;
    float b = texture2D(tScene, uv - dir * off).b;
    vec3 hdr = vec3(r, g, b);

    vec3 bloom = texture2D(tBloom, uv).rgb;
    vec3 col = (hdr + bloom * uBloomStrength) * uExposure;
    col = acesFilm(col);

    // Subtle Kodak Portra natural woodland color balance (rich deep moss greens & warm sunlit bark, zero plastic purple tint!)
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col += vec3(0.006, 0.011, 0.008) * (1.0 - smoothstep(0.0, 0.42, luma));
    col = mix(col, smoothstep(vec3(-0.015), vec3(1.015), col), 0.12);

    if (uCrtMode > 0.01) {
      float scan = sin(uv.y * uResolution.y * 1.15 + uTime * 3.0) * 0.5 + 0.5;
      col *= 1.0 - 0.07 * uCrtMode * scan;
    }

    vec2 d = uv - vec2(0.5);
    float vig = 1.0 - dot(d, d) * 0.22;
    col *= clamp(vig, 0.82, 1.0);

    // Subtle 35mm photographic grain
    float grainSeed = dot(uv * uResolution, vec2(12.9898, 78.233)) + fract(uTime * 13.7) * 41.3;
    float filmGrain = fract(sin(grainSeed) * 43758.5453) - 0.5;
    col += filmGrain * 0.009;

    col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
    col = mix(col, vec3(0.94, 0.96, 0.95), clamp(uPortalVeil, 0.0, 1.0));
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
        uThreshold: { value: 0.78 },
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
        uBloomStrength: { value: 0.18 },
        uExposure: { value: 1.02 },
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
      (nightMode ? 0.30 : 0.17) + bloomBoost * 0.22;
    this.compositeMat.uniforms.uExposure.value = nightMode ? 0.96 : 1.02;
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
// Shaders: 360° Real Forest Panorama Sky, Canopy Tyndall Sunbeams & Coffee Steam
// ============================================================================

const WOODLAND_BACKDROP_FN = /* glsl */ `
  const float PI = 3.14159265359;

  vec3 evalWoodlandBackdrop(
    vec3 rawDir,
    sampler2D panoTex,
    float hasPano,
    float nightAmt,
    vec3 fogColor
  ) {
    vec3 dir = normalize(rawDir);
    float az = atan(dir.z, dir.x) + 2.35;
    float u = fract(az / (2.0 * PI));
    float v = clamp(asin(clamp(dir.y, -1.0, 1.0)) / PI + 0.5, 0.002, 0.998);

    vec3 panoSrgb = texture2D(panoTex, vec2(u, v)).rgb;
    vec3 panoLin = pow(max(panoSrgb, vec3(0.0)), vec3(2.2));

    vec3 fallbackTop = vec3(0.24, 0.44, 0.28);
    vec3 fallbackHor = vec3(0.40, 0.48, 0.36);
    vec3 fallbackGnd = vec3(0.10, 0.12, 0.08);
    vec3 fallback = dir.y >= 0.0
      ? mix(fallbackHor, fallbackTop, smoothstep(0.0, 0.65, dir.y))
      : mix(fallbackHor, fallbackGnd, smoothstep(0.0, 0.45, -dir.y));

    vec3 col = mix(fallback, panoLin, hasPano);

    float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
    vec3 moonlitWoods = mix(vec3(0.014, 0.028, 0.042), vec3(0.075, 0.135, 0.175), clamp(lum * 1.45, 0.0, 1.0));
    col = mix(col, moonlitWoods, nightAmt);

    vec3 sunDir = normalize(vec3(-0.56, 0.64, -0.52));
    float sunCos = max(0.0, dot(dir, sunDir));
    col += mix(vec3(0.42, 0.36, 0.20), vec3(0.05, 0.09, 0.14), nightAmt) * pow(sunCos, 7.0) * 0.34;

    float horizonMist = exp(-pow(max(0.0, dir.y + 0.04) * 5.2, 2.0)) * 0.42;
    float lowerGroundMist = smoothstep(-0.02, -0.34, dir.y) * 0.55;
    float mistAmt = clamp(max(horizonMist, lowerGroundMist), 0.0, 0.78);
    col = mix(col, fogColor, mistAmt);
    return col;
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
  uniform sampler2D uPanoTex;
  uniform float uHasPano;
  uniform float uTime;
  uniform float uNight;
  uniform vec3 uFogColor;
  varying vec3 vWorldDir;

  ${WOODLAND_BACKDROP_FN}

  void main() {
    vec3 col = evalWoodlandBackdrop(vWorldDir, uPanoTex, uHasPano, uNight, uFogColor);
    gl_FragColor = vec4(col, 1.0);
  }
`;

const FOREST_GROUND_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const FOREST_GROUND_FRAG = /* glsl */ `
  uniform sampler2D tBaked;
  uniform vec3 uBakeTint;
  uniform sampler2D uPanoTex;
  uniform float uHasPano;
  uniform float uNight;
  uniform vec3 uFogColor;
  varying vec2 vUv;
  varying vec3 vWorldPos;

  ${WOODLAND_BACKDROP_FN}

  void main() {
    vec3 bakedSrgb = texture2D(tBaked, vUv).rgb;
    vec3 bakedLin = pow(max(bakedSrgb, vec3(0.0)), vec3(2.2)) * uBakeTint;

    float rad = length(vWorldPos.xz);
    // Natural multi-scale woodland moss & leaf-litter micro-variation + sunlit earth warmth across the 3D glade floor
    float micro = 0.88 + 0.12 * sin(vWorldPos.x * 5.3 + cos(vWorldPos.z * 4.7) * 2.1)
                       + 0.08 * cos(vWorldPos.x * 13.7 - vWorldPos.z * 11.9);
    float outerMask = smoothstep(1.55, 2.55, rad);
    bakedLin *= mix(vec3(1.0), vec3(1.65, 1.62, 1.36) * micro, outerMask);

    float distCam = length(vWorldPos - cameraPosition);
    float fogF = 1.0 - exp(-pow(distCam * 0.028, 2.0));
    bakedLin = mix(bakedLin, uFogColor, clamp(fogF, 0.0, 0.62));

    vec3 rayDir = normalize(vWorldPos - cameraPosition);
    vec3 backdropCol = evalWoodlandBackdrop(rayDir, uPanoTex, uHasPano, uNight, uFogColor);

    // Keep 100% solid 3D mossy woodland floor all the way out to r = 8.0m, then feather seamlessly into the distant forest horizon by 10.6m!
    float edgeBlend = smoothstep(8.0, 10.6, rad);
    vec3 col = mix(bakedLin, backdropCol, edgeBlend);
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
    // Natural leaf-gap Tyndall striations slowly shimmering as upper leaves sway in the breeze
    float leafGaps = 0.76 + 0.24 * sin(vUv.x * 15.0 + sin(uTime * 0.45) * 1.1 + vUv.y * 4.0);
    float facing = smoothstep(0.20, 0.68, abs(dot(normalize(vNormalW), normalize(vViewDir))));
    float alpha = clamp(edgeX * fadeY * leafGaps * facing * uOpacity * (1.0 - uNight * 0.78), 0.0, 1.0);
    vec3 beamCol = mix(vec3(0.98, 0.93, 0.74), vec3(0.36, 0.56, 0.68), uNight);
    gl_FragColor = vec4(beamCol, alpha);
  }
`;

// Authentic mhrmsg/outer-site Perlin-Noise Twisting Rising Coffee Steam Shader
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

    float twistPerlin = texture2D(
      uPerlinTexture,
      vec2(0.5, uv.y * 0.2 - uTime * 0.005)
    ).r;
    float angle = twistPerlin * 10.0;
    newPosition.xz = rotate2D(newPosition.xz, angle);

    vec2 windOffset = vec2(
      texture2D(uPerlinTexture, vec2(0.25, uTime * 0.01)).r - 0.5,
      texture2D(uPerlinTexture, vec2(0.75, uTime * 0.01)).r - 0.5
    );
    windOffset *= pow(uv.y, 2.0) * 0.55;
    newPosition.xz += windOffset;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(newPosition, 1.0);
    vUv = uv;
  }
`;

const COFFEE_STEAM_FRAG = /* glsl */ `
  uniform float uTime;
  uniform sampler2D uPerlinTexture;
  varying vec2 vUv;

  void main() {
    vec2 smokeUv = vUv;
    smokeUv.x *= 0.5;
    smokeUv.y *= 0.3;
    smokeUv.y -= uTime * 0.035;

    float smoke = texture2D(uPerlinTexture, smokeUv).r;
    smoke = smoothstep(0.38, 1.0, smoke);

    smoke *= smoothstep(0.0, 0.12, vUv.x);
    smoke *= smoothstep(1.0, 0.88, vUv.x);
    smoke *= smoothstep(0.0, 0.12, vUv.y);
    smoke *= smoothstep(1.0, 0.36, vUv.y);

    gl_FragColor = vec4(0.92, 0.91, 0.88, smoke * 0.44);
  }
`;

// ============================================================================
// WildernessStage
// ============================================================================

interface InteractiveHotspot {
  mesh: THREE.Object3D;
  id: "monitor" | "crt" | "lamp" | "music" | "console";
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
  camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.06, 220);

  walkProgress = 0.96;
  targetWalk = 0.96;
  assetLoaded = true;
  hoveredInteractive = false;
  skillOrder: (0 | 1 | 2 | 3)[] = [0, 1, 2, 3];
  onSfx?: (cue: SaoSfxCue) => void;

  private onReady?: () => void;
  private onInteract?: (notice: WildernessInteractionNotice) => void;
  private composer: WoodlandPostComposer;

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

  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private fillDirLight!: THREE.DirectionalLight;
  private deskLampLight!: THREE.PointLight;
  private screenBounceLight!: THREE.PointLight;
  private woodlandFog!: THREE.FogExp2;

  private skyMat!: THREE.ShaderMaterial;
  private forestGroundMat: THREE.ShaderMaterial | null = null;
  private coffeeSteamMat: THREE.ShaderMaterial | null = null;
  private crtDimmerMat: THREE.MeshBasicMaterial | null = null;

  private bakedMats: THREE.MeshBasicMaterial[] = [];
  private foliageSwayNodes: FoliageSwayItem[] = [];
  private chairSeatObj: THREE.Object3D | null = null;
  private clockSecondHand: THREE.Object3D | null = null;
  private clockMinuteHand: THREE.Object3D | null = null;

  private sunbeamMats: THREE.ShaderMaterial[] = [];
  private dustPoints!: THREE.Points;
  private dustMat!: THREE.PointsMaterial;
  private dustPositions!: Float32Array;

  private readonly dayFogLinear = new THREE.Color().setRGB(0.32, 0.39, 0.30);
  private readonly nightFogLinear = new THREE.Color().setRGB(0.022, 0.042, 0.058);
  private readonly curFogLinear = new THREE.Color().setRGB(0.32, 0.39, 0.30);

  private screenProjection: MillenniumScreenProjection = {
    left: 220,
    top: 80,
    width: 840,
    height: 672,
    powerOn: true,
    crtFilter: false,
    nightMode: false,
    bloomBoost: 0,
    viewMode: "focus",
    camX: 0,
    camY: 1.05,
    camZ: 2.38,
    camQuat: [0, 0, 0, 1],
    camFov: 38,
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

    this.scene.background = new THREE.Color(0x52634d);
    this.woodlandFog = new THREE.FogExp2(0x52634d, 0.028);
    this.woodlandFog.color.copy(this.dayFogLinear);
    this.scene.fog = this.woodlandFog;

    this._buildLighting();
    this._buildWoodlandSkyAndPanorama();
    this._buildRecessedLcdGlassAndSteam();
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
    // Authentic Woodland Canopy Hemisphere Fill: sunlit sky-leaf bounce above, mossy soil bounce below!
    this.hemiLight = new THREE.HemisphereLight(0xd9ecda, 0x3b482e, 1.55);
    this.scene.add(this.hemiLight);

    // Afternoon Woodland Sun matching Blender Cycles OptiX `sun_dir = (0.56, -0.52, -0.64)` -> Three.js light pos `(-5.6, 6.4, -5.2)`!
    this.sunLight = new THREE.DirectionalLight(0xfff1d2, 2.55);
    this.sunLight.position.set(-5.6, 6.4, -5.2);
    this.scene.add(this.sunLight);

    // Gentle front-right open-glade sky fill so camera-facing bark & leaves have rich botanical translucency!
    this.fillDirLight = new THREE.DirectionalLight(0xcfe4d4, 1.05);
    this.fillDirLight.position.set(4.2, 3.6, 5.0);
    this.scene.add(this.fillDirLight);

    // Warm incandescent pool from the orange articulated desk lamp on the right desk corner (0.60, 0.42, -0.24)
    this.deskLampLight = new THREE.PointLight(0xffad5c, 0.75, 5.5, 1.6);
    this.deskLampLight.position.set(0.58, 0.42, -0.18);
    this.scene.add(this.deskLampLight);

    // Soft LCD screen glow onto mechanical keyboard & nearby ferns
    this.screenBounceLight = new THREE.PointLight(0x78bcff, 0.45, 3.2, 1.8);
    this.screenBounceLight.position.set(0, MONITOR_SCREEN_Y, MONITOR_SCREEN_Z + 0.34);
    this.scene.add(this.screenBounceLight);
  }

  private _buildWoodlandSkyAndPanorama(): void {
    const dummyData = new Uint8Array([82, 108, 76, 255]);
    const dummyTex = this._regTex(new THREE.DataTexture(dummyData, 1, 1));
    dummyTex.needsUpdate = true;

    this.skyMat = this._regMat(
      new THREE.ShaderMaterial({
        vertexShader: SKY_DOME_VERT,
        fragmentShader: SKY_DOME_FRAG,
        uniforms: {
          uPanoTex: { value: dummyTex },
          uHasPano: { value: 0 },
          uTime: { value: 0 },
          uNight: { value: 0 },
          uFogColor: { value: this.curFogLinear.clone() },
        },
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    );

    if (typeof window !== "undefined") {
      const texLoader = new THREE.TextureLoader();
      const panoTex = this._regTex(
        texLoader.load("/assets/wilderness/forest_pano_2k.jpg?v=epping2k", () => {
          this.skyMat.uniforms.uHasPano.value = 1.0;
          if (this.forestGroundMat) {
            this.forestGroundMat.uniforms.uHasPano.value = 1.0;
          }
        }),
      );
      panoTex.minFilter = THREE.LinearFilter;
      panoTex.magFilter = THREE.LinearFilter;
      panoTex.wrapS = THREE.RepeatWrapping;
      panoTex.wrapT = THREE.ClampToEdgeWrapping;
      // Keep raw sRGB bytes and decode `pow(rgb, 2.2)` explicitly in SKY_DOME_FRAG for 1:1 linear HDR accuracy!
      panoTex.colorSpace = THREE.NoColorSpace;
      this.skyMat.uniforms.uPanoTex.value = panoTex;
    }

    const skyDome = new THREE.Mesh(
      this._regGeo(new THREE.SphereGeometry(95, 48, 32)),
      this.skyMat,
    );
    this.scene.add(skyDome);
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
            opacity: 0.40,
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
            opacity: 0.07,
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

      // Rising Perlin-Noise Coffee Steam above the ceramic mug at (0.74, 0.108, 0.16) in the cool woodland breeze!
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
      "/assets/wilderness/millennium_dreamcore_scene.glb?v=2004forest1",
      (gltf) => {
        const root = gltf.scene;
        let swayIdx = 0;

        root.traverse((obj) => {
          const nm = obj.name;

          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            // Seamlessly fuse Static_Atlas_ForestGround_2K perimeter into the real 360° forest photography (0.00% horizon cutoff!)
            if (
              nm.includes("ForestGround") &&
              !Array.isArray(mesh.material) &&
              (mesh.material as THREE.MeshBasicMaterial).isMeshBasicMaterial &&
              (mesh.material as THREE.MeshBasicMaterial).map
            ) {
              const oldBm = mesh.material as THREE.MeshBasicMaterial;
              const bakedTex = oldBm.map!;
              bakedTex.colorSpace = THREE.NoColorSpace;
              this.forestGroundMat = this._regMat(
                new THREE.ShaderMaterial({
                  vertexShader: FOREST_GROUND_VERT,
                  fragmentShader: FOREST_GROUND_FRAG,
                  side: THREE.DoubleSide,
                  uniforms: {
                    tBaked: { value: bakedTex },
                    uBakeTint: { value: new THREE.Color(0xffffff) },
                    uPanoTex: { value: this.skyMat.uniforms.uPanoTex.value },
                    uHasPano: { value: this.skyMat.uniforms.uHasPano.value },
                    uNight: { value: this.nightBlend },
                    uFogColor: { value: this.curFogLinear.clone() },
                  },
                }),
              );
              mesh.material = this.forestGroundMat;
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
                    sm.alphaTest = 0.38;
                    sm.transparent = false;
                    sm.depthWrite = true;
                    sm.side = THREE.DoubleSide;
                    sm.roughness = 0.68;
                    sm.metalness = 0.0;
                  } else {
                    sm.transparent = false;
                    sm.depthWrite = true;
                    sm.roughness = 0.86;
                    sm.metalness = 0.0;
                  }
                  sm.fog = true;
                  sm.needsUpdate = true;
                }
              });
            }
          }

          // Bury the photogrammetry plaster scan-base ring on `island_tree_02` cleanly below the solid 3D mossy earth!
          if (nm.startsWith("Foliage_BroadleafOak_")) {
            obj.position.y -= 0.22;
          }

          // Register organic woodland wind sway on trees, shrubs, ferns & grass!
          if (nm.startsWith("Foliage_")) {
            const isSmall =
              nm.includes("Fern") || nm.includes("Grass") || nm.includes("Shrub");
            this.foliageSwayNodes.push({
              obj,
              rx: obj.rotation.x,
              ry: obj.rotation.y,
              rz: obj.rotation.z,
              amp: isSmall ? 0.022 : 0.0085,
              freq: isSmall ? 1.15 : 0.62,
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
                zh: "HP TCO '03 液晶显示器：已走近屏幕 · 点击银色边框可退入林间",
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
                en: "ARTICULATED DESK LAMP: TOGGLED SUNLIT CLEARING / DEEP WOODS NIGHT",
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
    // 3 Soft Woodland Canopy Tyndall Light-Shafts slanting through upper tree leaves across the clearing & oak desk!
    const beamConfigs = [
      { pos: [-1.15, 0.95, -0.55], rot: [-0.46, 0.58, -0.36], size: [1.35, 2.65], op: 0.056 },
      { pos: [-0.35, 0.88, -0.42], rot: [-0.44, 0.62, -0.32], size: [1.15, 2.45], op: 0.046 },
      { pos: [0.55, 0.92, -0.68], rot: [-0.48, 0.54, -0.35], size: [1.05, 2.35], op: 0.040 },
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

    // Floating sunlit woodland pollen motes by day -> softly glowing forest fireflies (`林深流萤`) at night!
    const count = 96;
    this.dustPositions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.dustPositions[i * 3] = -3.2 + Math.random() * 6.4;
      this.dustPositions[i * 3 + 1] = -0.62 + Math.random() * 2.55;
      this.dustPositions[i * 3 + 2] = -2.8 + Math.random() * 4.6;
    }
    const dustGeo = this._regGeo(new THREE.BufferGeometry());
    dustGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(this.dustPositions, 3),
    );
    this.dustMat = this._regMat(
      new THREE.PointsMaterial({
        color: 0xfff0b8,
        size: 0.018,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.dustPoints = new THREE.Points(dustGeo, this.dustMat);
    this.scene.add(this.dustPoints);
  }

  private _applyMoodToEnvironment(): void {
    // Shift Cycles-baked unlit ground & desk smoothly between sunlit forest day and cool moonlit woodland night
    const dayBake = new THREE.Color(0xffffff);
    const nightBake = new THREE.Color(0x526b7a);
    dayBake.lerp(nightBake, this.nightBlend);
    for (const m of this.bakedMats) {
      m.color.copy(dayBake);
    }

    // Sync FogExp2 & SkyDome horizon mist to exact same linear color so terrain perimeter vanishes seamlessly!
    this.curFogLinear
      .copy(this.dayFogLinear)
      .lerp(this.nightFogLinear, this.nightBlend);
    this.woodlandFog.color.copy(this.curFogLinear);
    this.woodlandFog.density = THREE.MathUtils.lerp(0.026, 0.036, this.nightBlend);
    this.scene.background = this.curFogLinear;
    if (this.skyMat) {
      (this.skyMat.uniforms.uFogColor.value as THREE.Color).copy(this.curFogLinear);
    }
    if (this.forestGroundMat) {
      (this.forestGroundMat.uniforms.uBakeTint.value as THREE.Color).copy(dayBake);
      (this.forestGroundMat.uniforms.uFogColor.value as THREE.Color).copy(
        this.curFogLinear,
      );
      this.forestGroundMat.uniforms.uNight.value = this.nightBlend;
    }

    // Shift floating pollen motes into glowing golden-lime woodland fireflies in night mode!
    if (this.dustMat) {
      this.dustMat.color
        .setHex(0xfff0b8)
        .lerp(new THREE.Color(0xc8ff68), this.nightBlend);
      this.dustMat.size = THREE.MathUtils.lerp(0.017, 0.030, this.nightBlend);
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
    this.targetWalk = this.targetWalk > 0.58 ? 0.06 : 0.96;
    return this.targetWalk > 0.58;
  }

  stepWalk(delta: number): boolean {
    if (delta < 0 && this.targetWalk <= 0.02 && this.walkProgress <= 0.06) {
      return false;
    }
    this.targetWalk = THREE.MathUtils.clamp(this.targetWalk + delta * 0.72, 0, 1);
    return true;
  }

  setWalkTarget(v: number): void {
    this.targetWalk = THREE.MathUtils.clamp(v, 0, 1);
  }

  resetWalk(): void {
    this.walkProgress = 0.96;
    this.targetWalk = 0.96;
  }

  suspendCombat(paused: boolean, preview = false): void {
    this.paused = paused;
    this.inspecting = preview;
  }

  setSwordHand(_reversed: boolean): void {}

  setPortraitView(closeUp: boolean): void {
    this.targetWalk = closeUp ? 0.96 : 0.06;
  }

  setExternalMove(_dx: number, _dz: number): void {}

  queuePointer(ndc: { x: number; y: number }): void {
    this.pointerNdc.set(ndc.x, ndc.y);
    this.pointerDirty = true;
  }

  onPointerLeave(): void {
    this.hoveredHotspot = null;
    this.hoveredInteractive = false;
  }

  onClick(ndc: { x: number; y: number }): boolean {
    this.queuePointer(ndc);
    this._raycastProps();
    const hit = this.hoveredHotspot;

    // When zoomed in on the monitor (focus mode): clicking the silver bezel edge, stand, desk, or trees
    // smoothly pulls the camera back out into the photorealistic 3/4 Woodland Clearing!
    if (this.walkProgress > 0.58) {
      if (hit && hit.id !== "monitor") {
        this.onSfx?.({ type: "tap" });
        if (hit.id === "crt") this.crtFilterOn = !this.crtFilterOn;
        else if (hit.id === "lamp") this.nightMode = !this.nightMode;
        else if (hit.id === "music") this.bloomPulse = 0.55;
        this.onInteract?.(hit.notice);
        return true;
      }
      this.targetWalk = 0.06;
      this.onSfx?.({ type: "tap" });
      this.onInteract?.({
        zh: "已退入林间空地全景 · 点击显示器屏幕可再次走近",
        en: "STEPPED BACK INTO THE WOODLAND CLEARING · CLICK MONITOR TO FOCUS",
      });
      return true;
    }

    // When pulled back in 3/4 Forest Clearing view: clicking the monitor zooms in; clicking props interacts!
    if (!hit) return false;
    this.onSfx?.({ type: "tap" });

    if (hit.id === "monitor") {
      this.targetWalk = 0.96;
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
    }
  }

  private _raycastProps(): void {
    if (typeof window === "undefined" || this.hotspots.length === 0) return;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const objs = this.hotspots.map((h) => h.mesh);
    const hits = this.raycaster.intersectObjects(objs, true);
    if (hits.length === 0) {
      this.hoveredHotspot = null;
      this.hoveredInteractive = this.walkProgress > 0.58;
      return;
    }
    let cur: THREE.Object3D | null = hits[0].object;
    let matched: InteractiveHotspot | null = null;
    while (cur && !matched) {
      matched = this.hotspots.find((h) => h.mesh === cur) ?? null;
      cur = cur.parent;
    }
    this.hoveredHotspot = matched;
    this.hoveredInteractive = matched !== null || this.walkProgress > 0.58;
  }

  private _updateCamera(
    time: number,
    softPointer: { x: number; y: number },
    orbit: number,
    tilt: number,
  ): void {
    const w = this.walkProgress;
    // Smooth cubic dolly between 3/4 Photorealistic Forest Clearing (w=0) and Focused 19" HP LCD Screen (w=1)
    const focusCurve = smooth(0.04, 0.96, w);

    const baseX = THREE.MathUtils.lerp(1.85, 0.0, focusCurve);
    const baseY = THREE.MathUtils.lerp(1.42, 0.466, focusCurve);
    const baseZ = THREE.MathUtils.lerp(3.82, 0.748, focusCurve);

    const lookX = THREE.MathUtils.lerp(-0.18, 0.0, focusCurve);
    const lookY = THREE.MathUtils.lerp(0.26, MONITOR_SCREEN_Y - 0.004, focusCurve);
    const lookZ = THREE.MathUtils.lerp(-0.12, MONITOR_SCREEN_Z, focusCurve);

    const orbitScale = THREE.MathUtils.lerp(1.0, 0.08, focusCurve);
    const effOrbit = orbit * orbitScale;
    const effTilt = tilt * THREE.MathUtils.lerp(0.24, 0.025, focusCurve);

    const breathe = Math.sin(time * 0.55) * 0.007 * (1 - focusCurve * 0.85);
    const px = softPointer.x * THREE.MathUtils.lerp(0.18, 0.014, focusCurve);
    const py = softPointer.y * THREE.MathUtils.lerp(0.10, 0.010, focusCurve);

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
    this.camera.fov = THREE.MathUtils.lerp(42, 36, focusCurve);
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
    const lerpRate = motion ? 1 - Math.exp(-dt * 6.5) : 1;
    this.walkProgress = THREE.MathUtils.lerp(
      this.walkProgress,
      this.targetWalk,
      lerpRate,
    );

    const prevNight = this.nightBlend;
    this.nightBlend = THREE.MathUtils.lerp(
      this.nightBlend,
      this.nightMode ? 1 : 0,
      1 - Math.exp(-dt * 3.8),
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
    for (const sm of this.sunbeamMats) {
      sm.uniforms.uTime.value = time;
      sm.uniforms.uNight.value = this.nightBlend;
    }
    if (this.coffeeSteamMat) {
      this.coffeeSteamMat.uniforms.uTime.value = time;
    }

    // Smooth sunlit afternoon woodland <-> moonlit deep-forest night lighting
    this.sunLight.intensity = THREE.MathUtils.lerp(2.55, 0.32, this.nightBlend);
    this.sunLight.color
      .setHex(0xfff1d2)
      .lerp(new THREE.Color(0x6e9bc4), this.nightBlend);
    this.hemiLight.intensity = THREE.MathUtils.lerp(1.55, 0.48, this.nightBlend);
    this.fillDirLight.intensity = THREE.MathUtils.lerp(1.05, 0.25, this.nightBlend);
    this.deskLampLight.intensity = THREE.MathUtils.lerp(
      0.70,
      3.10,
      this.nightBlend,
    );
    this.screenBounceLight.intensity = this.monitorPowerOn
      ? THREE.MathUtils.lerp(0.42, 0.95, this.nightBlend) + this.bloomPulse * 0.4
      : 0.02;

    if (motion && !this.paused) {
      // Gentle woodland breeze swaying trees, shrubs, ferns & grass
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

      // Drifting sunlit forest pollen motes (day) / hovering fireflies (night)
      const posAttr = this.dustPoints.geometry.getAttribute(
        "position",
      ) as THREE.BufferAttribute;
      for (let i = 0; i < this.dustPositions.length; i += 3) {
        this.dustPositions[i + 1] +=
          dt * THREE.MathUtils.lerp(0.018, 0.008, this.nightBlend) +
          Math.sin(time * 1.2 + i) * dt * 0.012 * this.nightBlend;
        this.dustPositions[i] += Math.sin(time * 0.55 + i) * dt * 0.016;
        this.dustPositions[i + 2] += Math.cos(time * 0.48 + i * 0.7) * dt * 0.014;
        if (this.dustPositions[i + 1] > 1.95) this.dustPositions[i + 1] = -0.62;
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
    this.composer.dispose();
    this.disposables.geos.forEach((g) => g.dispose());
    this.disposables.mats.forEach((m) => m.dispose());
    this.disposables.texs.forEach((t) => t.dispose());
  }
}
