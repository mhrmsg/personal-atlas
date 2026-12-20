import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { smooth } from "./motion";

/**
 * Volume II — Real Cycles-Baked Retro CRT Workstation × Millennium Dreamcore Sanctuary
 * ------------------------------------------------------------------------------------
 * Powered by genuine artist-modeled & Cycles GI-raytraced open-source 3D assets:
 *  - `millennium_dreamcore_scene.glb`: Henry Heffernan's Cycles GI-baked retro CRT monitor,
 *    horizontal 3.5" floppy desktop PC, 104-key PS/2 mechanical keyboard, mouse, cables,
 *    dark drawer desk, swivel chair, paper trays, binders, ceramic mug, and Monstera plant
 *    (MIT License), enriched with Poly Haven CC0 photoscanned vintage Walkman cassette player,
 *    twin-bell mechanical alarm clock, articulated metal study lamp, hardcover encyclopedias,
 *    wooden bookshelf, stereo boombox, and vintage CRT TV.
 *  - `mhrmsg/outer-site` multi-layer recessed CRT glass shaders (`shadow-compressed.png`,
 *    `smudges.jpg`, `reflection-compressed.png` + 4 enclosing CRT bezel depth walls) and
 *    animated Perlin-noise rising coffee steam shader (`perlin.png`).
 *  - Seamless Yuming-Huang × Millennium Dreamcore cloud-mist sky horizon, giant translucent
 *    Y2K moon, floating iridescent thin-film 3D soap bubbles, and 4x MSAA soft-halation bloom.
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
// Dreamcore Soft-Halation + Dual-Kawase HDR Bloom Post-Processing Composer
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
    float knee = smoothstep(uThreshold - 0.22, uThreshold + 0.36, lum);
    gl_FragColor = vec4(min(col * knee, vec3(5.5)), 1.0);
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
    // Subtle 2002 Digicam / Dreamcore radial chromatic dispersion at outer edges (stronger when CRT mode toggled)
    float abStrength = 0.00085 + 0.0018 * uCrtMode;
    float off = abStrength * (0.20 + length(dir) * 1.15);
    float r = texture2D(tScene, uv + dir * off).r;
    float g = texture2D(tScene, uv).g;
    float b = texture2D(tScene, uv - dir * off).b;
    vec3 hdr = vec3(r, g, b);

    vec3 bloom = texture2D(tBloom, uv).rgb;
    // Authentic Dreamcore Orton Soft-Focus Halation: milky luminous highlight bleed into pastel shadows
    vec3 col = (hdr + bloom * uBloomStrength) * uExposure;
    col = mix(col, col * 0.85 + bloom * 0.52, 0.20);
    col = acesFilm(col);

    // Dreamcore Periwinkle-Lavender shadow lift & nostalgic peach-rose highlight warmth
    float luma = dot(col, vec3(0.299, 0.587, 0.114));
    col += vec3(0.032, 0.030, 0.072) * (1.0 - smoothstep(0.0, 0.48, luma));
    col = mix(col, pow(max(col, vec3(0.0)), vec3(0.95, 0.96, 0.93)), 0.26);

    if (uCrtMode > 0.01) {
      float scan = sin(uv.y * uResolution.y * 1.15 + uTime * 3.0) * 0.5 + 0.5;
      col *= 1.0 - 0.07 * uCrtMode * scan;
    }

    vec2 d = uv - vec2(0.5);
    float vig = 1.0 - dot(d, d) * 0.24;
    col *= clamp(vig, 0.80, 1.0);

    // Subtle 35mm analog film grain (nostalgic 2002 CCD / memory haze)
    float grainSeed = dot(uv * uResolution, vec2(12.9898, 78.233)) + fract(uTime * 13.7) * 41.3;
    float filmGrain = fract(sin(grainSeed) * 43758.5453) - 0.5;
    col += filmGrain * 0.015;

    col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));
    col = mix(col, vec3(0.94, 0.96, 0.99), clamp(uPortalVeil, 0.0, 1.0));
    gl_FragColor = vec4(col, 1.0);
  }
`;

class DreamcorePostComposer {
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
        uThreshold: { value: 0.68 },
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
        uBloomStrength: { value: 0.28 },
        uExposure: { value: 1.03 },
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
    this.blurMat.uniforms.uRadius.value = 1.85;
    renderer.setRenderTarget(this.bloomB);
    renderer.render(this.quadScene, this.quadCam);

    this.blurMat.uniforms.tDiffuse.value = this.bloomB.texture;
    this.blurMat.uniforms.uRadius.value = 3.65;
    renderer.setRenderTarget(this.bloomA);
    renderer.render(this.quadScene, this.quadCam);

    this.quadMesh.material = this.compositeMat;
    this.compositeMat.uniforms.tScene.value = this.sceneTarget.texture;
    this.compositeMat.uniforms.tBloom.value = this.bloomA.texture;
    this.compositeMat.uniforms.uBloomStrength.value =
      (nightMode ? 0.44 : 0.30) + bloomBoost * 0.24;
    this.compositeMat.uniforms.uExposure.value = nightMode ? 0.96 : 0.99;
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
// Shaders: Dreamcore Sky Dome, Iridescent Soap Bubbles & Outer-Site Coffee Steam
// ============================================================================

const SKY_DOME_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_DOME_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uNight;
  varying vec3 vWorldDir;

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

  float fbm(vec2 p) {
    float s = 0.0;
    float a = 0.52;
    for (int i = 0; i < 4; i++) {
      s += a * vnoise(p);
      p = p * 2.04 + vec2(7.3, 3.1);
      a *= 0.5;
    }
    return s;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float y = dir.y;

    // Authentic Millennium Dreamcore Sky & Endless Cloud-Sea Backdrop!
    // Vivid Windows-XP-Bliss cerulean sky & pastel lavender-rose horizon (kept below bloom blowout so white Sky-Doors & clouds pop!).
    vec3 dayZenith  = vec3(0.09, 0.34, 0.86);
    vec3 dayMid     = vec3(0.22, 0.52, 0.92);
    vec3 dayHorizon = vec3(0.68, 0.58, 0.84);
    vec3 dayGround  = vec3(0.36, 0.44, 0.78);

    vec3 nightZenith  = vec3(0.05, 0.05, 0.18);
    vec3 nightMid     = vec3(0.15, 0.12, 0.36);
    vec3 nightHorizon = vec3(0.44, 0.23, 0.58);
    vec3 nightGround  = vec3(0.14, 0.13, 0.32);

    vec3 zenith  = mix(dayZenith, nightZenith, uNight);
    vec3 mid     = mix(dayMid, nightMid, uNight);
    vec3 horizon = mix(dayHorizon, nightHorizon, uNight);
    vec3 ground  = mix(dayGround, nightGround, uNight);

    vec3 col;
    if (y >= -0.06) {
      col = mix(horizon, mid, smoothstep(-0.06, 0.08, y));
      col = mix(col, zenith, smoothstep(0.08, 0.48, y));
    } else {
      col = mix(horizon, ground, smoothstep(0.0, 0.36, -(y + 0.06)));
    }

    // Billowing Dreamcore Cumulus Cloud Sea above & below the floating childhood bedroom island!
    float absY = abs(y + 0.04) + 0.15;
    vec2 cuv1 = dir.xz / absY * 1.45 + vec2(uTime * 0.012, -uTime * 0.007);
    vec2 cuv2 = dir.xz / absY * 2.60 - vec2(uTime * 0.008, uTime * 0.010);
    float cn = fbm(cuv1) * 0.68 + fbm(cuv2) * 0.32;
    float cMask = smoothstep(0.47, 0.76, cn) * smoothstep(-0.52, -0.06, y) * (1.0 - smoothstep(0.28, 0.66, y));
    vec3 cloudLit = mix(vec3(0.96, 0.88, 0.96), vec3(0.72, 0.52, 0.90), uNight);
    vec3 cloudShad = mix(vec3(0.58, 0.64, 0.92), vec3(0.26, 0.20, 0.48), uNight);
    vec3 cloudCol = mix(cloudShad, cloudLit, smoothstep(0.50, 0.80, cn));
    col = mix(col, cloudCol, cMask * 0.78);

    // Dreamy Apricot-Rose Sun Glow & Subtle Pastel Iridescent Rainbow Halo Ring outside the open window!
    vec3 sunGlowDir = normalize(vec3(-0.48, 0.14, -0.86));
    float sunCos = max(0.0, dot(dir, sunGlowDir));
    float sunGlow = pow(sunCos, 5.5);
    col += mix(vec3(0.58, 0.34, 0.38), vec3(0.34, 0.18, 0.52), uNight) * sunGlow * 0.36;

    // Faint iridescent Dreamcore optical rainbow parhelion arc outside the open window
    float haloRing = exp(-pow((sunCos - 0.84) * 16.0, 2.0));
    vec3 rainbow = 0.55 + 0.45 * cos((sunCos - 0.82) * 42.0 + vec3(0.0, 2.1, 4.2));
    col += rainbow * haloRing * mix(0.18, 0.12, uNight);

    // Translucent Daytime / Lucid-Dream Crescent Moon floating in the upper-right sky above the cutaway wall!
    vec3 moonDir = normalize(vec3(0.26, 0.34, -0.90));
    float mDot = dot(dir, moonDir);
    if (mDot > 0.982) {
      float rim = smoothstep(0.982, 0.985, mDot);
      float cut = smoothstep(0.981, 0.988, dot(dir, normalize(moonDir + vec3(0.055, -0.03, 0.0))));
      vec3 mCol = mix(vec3(0.98, 0.96, 1.04), vec3(1.08, 0.92, 1.10), uNight);
      col = mix(col, mCol, rim * (1.0 - cut * 0.82) * 0.78);
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

const CLOUD_SEA_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const CLOUD_SEA_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uNight;
  uniform sampler2D uPerlinTexture;
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vec2 centered = vUv - vec2(0.5);
    float r = length(centered) * 2.0;
    float radialFade = smoothstep(1.0, 0.30, r);
    // Leave clean breathing room right under the immediate bedroom floor center, thickening into surrounding cloud sea
    float n1 = texture2D(uPerlinTexture, vUv * 3.2 + vec2(uTime * 0.008, -uTime * 0.005)).r;
    float n2 = texture2D(uPerlinTexture, vUv * 6.8 - vec2(uTime * 0.011, uTime * 0.007)).r;
    float puff = smoothstep(0.36, 0.78, n1 * 0.65 + n2 * 0.35);
    vec3 topCol = mix(vec3(1.0, 0.94, 0.98), vec3(0.56, 0.42, 0.78), uNight);
    vec3 botCol = mix(vec3(0.74, 0.78, 0.98), vec3(0.24, 0.22, 0.48), uNight);
    vec3 c = mix(botCol, topCol, puff);
    float alpha = clamp(puff * radialFade * 0.56, 0.0, 0.75);
    gl_FragColor = vec4(c, alpha);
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
    float edgeX = smoothstep(0.02, 0.30, vUv.x) * smoothstep(0.98, 0.70, vUv.x);
    float fadeY = smoothstep(0.02, 0.20, vUv.y) * smoothstep(0.98, 0.72, vUv.y) * pow(max(0.0, 1.0 - vUv.y), 1.25);
    // Subtle Venetian-blind light striations along the beam
    float slats = 0.78 + 0.22 * sin(vUv.x * 22.0 + vUv.y * 6.0);
    float facing = smoothstep(0.22, 0.70, abs(dot(normalize(vNormalW), normalize(vViewDir))));
    float shimmer = 0.94 + 0.06 * sin(uTime * 0.7 + vUv.y * 4.0);
    float alpha = clamp(edgeX * fadeY * slats * facing * shimmer * uOpacity * (1.0 - uNight * 0.88), 0.0, 1.0);
    vec3 beamCol = mix(vec3(1.0, 0.72, 0.62), vec3(0.62, 0.56, 1.0), uNight);
    gl_FragColor = vec4(beamCol, alpha);
  }
`;

// Authentic mhrmsg/outer-site Perlin-Noise Twisting Rising Coffee Steam Shader!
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

    gl_FragColor = vec4(0.92, 0.90, 0.88, smoke * 0.46);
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
  private composer: DreamcorePostComposer;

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
  private deskLampLight!: THREE.PointLight;
  private screenBounceLight!: THREE.PointLight;
  private skyMat!: THREE.ShaderMaterial;
  private coffeeSteamMat: THREE.ShaderMaterial | null = null;
  private crtDimmerMat: THREE.MeshBasicMaterial | null = null;

  private bakedMats: THREE.MeshBasicMaterial[] = [];
  private windowCurtainMat: THREE.MeshBasicMaterial | null = null;
  private cloudSeaMats: THREE.ShaderMaterial[] = [];
  private chairSeatObj: THREE.Object3D | null = null;
  private skyDoorIslandObj: THREE.Object3D | null = null;
  private archIslandObj: THREE.Object3D | null = null;
  private skyDoorBaseY = 0;
  private floatingPortals: { group: THREE.Group; baseY: number; phase: number }[] = [];
  private clockSecondHand: THREE.Object3D | null = null;
  private clockMinuteHand: THREE.Object3D | null = null;
  private clockHourHand: THREE.Object3D | null = null;

  private sunbeamMats: THREE.ShaderMaterial[] = [];
  private dustPoints!: THREE.Points;
  private dustPositions!: Float32Array;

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
    this.composer = new DreamcorePostComposer(maxSamples);

    this.scene.background = new THREE.Color(0x88a4ee);

    this._buildLighting();
    this._buildDreamcoreSkyAndHorizon();
    this._buildRecessedCrtGlassAndSteam();
    this._buildBubblesAndMotes();
    this._loadOpenSourceSceneGlb();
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
    this.hemiLight = new THREE.HemisphereLight(0xf3f7ff, 0xd8cec2, 1.35);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff7e8, 2.25);
    this.sunLight.position.set(-4.5, 6.8, 5.2);
    this.scene.add(this.sunLight);

    const fillDir = new THREE.DirectionalLight(0xdceaff, 0.95);
    fillDir.position.set(5.0, 3.8, 4.0);
    this.scene.add(fillDir);

    // Warm incandescent pool from the Poly Haven orange articulated desk lamp
    this.deskLampLight = new THREE.PointLight(0xffad5c, 0.9, 6.5, 1.6);
    this.deskLampLight.position.set(-1.12, 1.28, -0.55);
    this.scene.add(this.deskLampLight);

    // Soft CRT phosphor bounce on keyboard
    this.screenBounceLight = new THREE.PointLight(0x6db6ff, 0.55, 3.5, 1.8);
    this.screenBounceLight.position.set(0, MONITOR_SCREEN_Y, MONITOR_SCREEN_Z + 0.36);
    this.scene.add(this.screenBounceLight);
  }

  private _buildDreamcoreSkyAndHorizon(): void {
    // 360° Dreamcore Sky Dome
    this.skyMat = this._regMat(
      new THREE.ShaderMaterial({
        vertexShader: SKY_DOME_VERT,
        fragmentShader: SKY_DOME_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uNight: { value: 0 },
        },
        side: THREE.BackSide,
        depthWrite: false,
      }),
    );
    const skyDome = new THREE.Mesh(
      this._regGeo(new THREE.SphereGeometry(95, 40, 28)),
      this.skyMat,
    );
    this.scene.add(skyDome);
  }

  private _buildRecessedCrtGlassAndSteam(): void {
    // Sleek 19" HP TCO '03 Flat-Panel LCD Inner Rim & Glass Layers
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

    // Load mhrmsg/outer-site multi-layer LCD glass textures & Perlin coffee steam texture in browser!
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
            opacity: 0.42,
            depthWrite: false,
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
            opacity: 0.08,
            depthWrite: false,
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
            opacity: 0.055,
            depthWrite: false,
          }),
        ),
      );
      reflLayer.position.set(0, 0, 0.0045);
      bezelGroup.add(reflLayer);

      // Power-off glass tint
      this.crtDimmerMat = this._regMat(
        new THREE.MeshBasicMaterial({
          color: 0x05080c,
          transparent: true,
          opacity: 0.0,
          depthWrite: false,
        }),
      );
      const dimmer = new THREE.Mesh(
        this._regGeo(new THREE.PlaneGeometry(sw, sh)),
        this.crtDimmerMat,
      );
      dimmer.position.set(0, 0, 0.002);
      bezelGroup.add(dimmer);

      // mhrmsg/outer-site Rising Perlin-Noise Coffee Steam right over the silky ceramic mug at (0.74, 0.108, 0.16)!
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

      // Two billowing 3D Dreamcore Cloud-Carpet Strata floating gently beneath our 2002 bedroom island!
      for (const [cy, csize] of [
        [-1.08, 28],
        [-1.65, 42],
      ] as [number, number][]) {
        const csMat = this._regMat(
          new THREE.ShaderMaterial({
            vertexShader: CLOUD_SEA_VERT,
            fragmentShader: CLOUD_SEA_FRAG,
            uniforms: {
              uTime: { value: 0 },
              uNight: { value: 0 },
              uPerlinTexture: { value: perlinTex },
            },
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
        );
        const csGeo = this._regGeo(new THREE.PlaneGeometry(csize, csize, 1, 1));
        csGeo.rotateX(-Math.PI / 2);
        const csMesh = new THREE.Mesh(csGeo, csMat);
        csMesh.position.set(-0.2, cy, -0.8);
        this.scene.add(csMesh);
        this.cloudSeaMats.push(csMat);
      }
    }
  }

  private _loadOpenSourceSceneGlb(): void {
    if (typeof window === "undefined") return;
    this.assetLoaded = false;
    const loader = new GLTFLoader();
    loader.load(
      "/assets/wilderness/millennium_dreamcore_scene.glb?v=2004dreamcore",
      (gltf) => {
        const root = gltf.scene;
        root.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            if (obj.name === "Win_GoldenCurtain") {
              this.windowCurtainMat = this._regMat(
                new THREE.MeshBasicMaterial({ color: 0xffebc6 }),
              );
              mesh.material = this.windowCurtainMat;
            } else {
              const mats = Array.isArray(mesh.material)
                ? mesh.material
                : [mesh.material];
              mats.forEach((m) => {
                if ((m as THREE.MeshBasicMaterial).isMeshBasicMaterial) {
                  this.bakedMats.push(m as THREE.MeshBasicMaterial);
                }
              });
            }
          }

          const nm = obj.name;
          if (nm.includes("Env_chair_seat")) {
            this.chairSeatObj = obj;
          } else if (nm === "Dream_SkydoorIsland") {
            this.skyDoorIslandObj = obj;
            this.skyDoorBaseY = obj.position.y;
          } else if (nm === "Dream_LiminalArchIsland") {
            this.archIslandObj = obj;
          } else if (nm.includes("second_hand")) {
            this.clockSecondHand = obj;
          } else if (nm.includes("minute_hand")) {
            this.clockMinuteHand = obj;
          } else if (nm.includes("houd_hand")) {
            this.clockHourHand = obj;
          }

          if (nm.startsWith("Mon_")) {
            this.hotspots.push({
              mesh: obj,
              id: "monitor",
              notice: {
                zh: "HP TCO '03 液晶显示器：已推近屏幕 · 点击银色边框可随时拉开全景",
                en: "HP TCO '03 LCD MONITOR: FOCUSED · CLICK BEZEL EDGE TO PULL BACK",
              },
            });
          } else if (nm === "Comp_computer") {
            this.hotspots.push({
              mesh: obj,
              id: "crt",
              notice: {
                zh: "复古软驱台式主机：已切换 CRT 扫描线与色散后期滤镜",
                en: "RETRO FLOPPY PC: TOGGLED CRT SCANLINE & CHROMATIC SHADER",
              },
            });
          } else if (nm.startsWith("PH_DeskLamp_")) {
            this.hotspots.push({
              mesh: obj,
              id: "lamp",
              notice: {
                zh: "橙色金属摇臂台灯：已切换 2004 夕阳黄昏 / 梦核深夜光影",
                en: "ARTICULATED STUDY LAMP: TOGGLED GOLDEN SUNSET / DREAMCORE NIGHT",
              },
            });
          } else if (nm.startsWith("PH_Cassette_") || nm.startsWith("PH_Boombox_")) {
            this.hotspots.push({
              mesh: obj,
              id: "music",
              notice: {
                zh: "千禧磁带随身听 & 双卡收录机：正在流式合成梦核电钢琴 BGM",
                en: "Y2K WALKMAN & BOOMBOX: STREAMING DREAMCORE RHODES SYNTH BGM",
              },
            });
          } else if (nm.startsWith("PH_GamingConsole_") || nm.startsWith("PH_Gamepad_")) {
            this.hotspots.push({
              mesh: obj,
              id: "console",
              notice: {
                zh: "书架次世代家用主机：D 盘中隐藏着《刀剑神域·第74层》3D 实机彩蛋",
                en: "BEDROOM CONSOLE: CHECK D:\\ IN WINDOWS XP FOR HIDDEN 3D SAO FLOOR 74",
              },
            });
          }
        });

        this.scene.add(root);
        this.assetLoaded = true;
        this._applyMoodToBakedMaterials();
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

  private _buildBubblesAndMotes(): void {
    // 3 Volumetric Golden-Hour Sunbeam Light-Shafts streaming diagonally from the recessed casement window onto the oak desk!
    const beamConfigs = [
      { pos: [-0.82, 0.44, -0.14], rot: [-0.52, 0.56, -0.34], size: [0.92, 1.55], op: 0.085 },
      { pos: [-0.66, 0.48, -0.18], rot: [-0.48, 0.62, -0.30], size: [0.76, 1.48], op: 0.068 },
      { pos: [-0.96, 0.38, -0.06], rot: [-0.56, 0.48, -0.38], size: [0.68, 1.38], op: 0.062 },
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

    // 3 Surreal Dreamcore Floating White Liminal Window/Door Portals suspended around the floating bedroom island!
    const frameMat = this._regMat(
      new THREE.MeshBasicMaterial({ color: 0xf6f4ff }),
    );
    const innerPortalMat = this._regMat(
      new THREE.MeshBasicMaterial({
        color: 0xffc8ea,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
      }),
    );
    const portalSpecs = [
      { pos: [-3.45, 0.85, 0.45], rot: [0.08, 0.62, -0.06], s: 0.85 },
      { pos: [2.75, 1.05, -0.85], rot: [-0.05, -0.54, 0.07], s: 0.92 },
      { pos: [-2.65, 2.05, -2.35], rot: [0.10, 0.32, 0.08], s: 0.76 },
    ];
    const barVGeo = this._regGeo(new THREE.BoxGeometry(0.055, 1.15, 0.055));
    const barHGeo = this._regGeo(new THREE.BoxGeometry(0.76, 0.055, 0.055));
    const paneGeo = this._regGeo(new THREE.PlaneGeometry(0.65, 1.04));
    portalSpecs.forEach((ps, idx) => {
      const g = new THREE.Group();
      const lBar = new THREE.Mesh(barVGeo, frameMat);
      lBar.position.x = -0.35;
      const rBar = new THREE.Mesh(barVGeo, frameMat);
      rBar.position.x = 0.35;
      const tBar = new THREE.Mesh(barHGeo, frameMat);
      tBar.position.y = 0.55;
      const bBar = new THREE.Mesh(barHGeo, frameMat);
      bBar.position.y = -0.55;
      const pane = new THREE.Mesh(paneGeo, innerPortalMat);
      g.add(lBar, rBar, tBar, bBar, pane);
      g.position.set(ps.pos[0], ps.pos[1], ps.pos[2]);
      g.rotation.set(ps.rot[0], ps.rot[1], ps.rot[2]);
      g.scale.setScalar(ps.s);
      this.scene.add(g);
      this.floatingPortals.push({ group: g, baseY: ps.pos[1], phase: idx * 2.1 });
    });

    // Warm floating sunlit dust motes drifting inside the Dreamcore bedroom & cloud volume
    const count = 72;
    this.dustPositions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.dustPositions[i * 3] = -1.65 + Math.random() * 2.85;
      this.dustPositions[i * 3 + 1] = -0.55 + Math.random() * 1.95;
      this.dustPositions[i * 3 + 2] = -0.48 + Math.random() * 1.75;
    }
    const dustGeo = this._regGeo(new THREE.BufferGeometry());
    dustGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(this.dustPositions, 3),
    );
    const dustMat = this._regMat(
      new THREE.PointsMaterial({
        color: 0xffdf9e,
        size: 0.014,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.dustPoints = new THREE.Points(dustGeo, dustMat);
    this.scene.add(this.dustPoints);
  }

  private _applyMoodToBakedMaterials(): void {
    // Smoothly shift Cycles-baked unlit materials between warm 5:28 PM Golden-Hour Sunset and cozy Dreamcore Indigo-Amber Night!
    const dayCol = new THREE.Color(0xffffff);
    const nightCol = new THREE.Color(0x8884c8);
    const mixed = dayCol.lerp(nightCol, this.nightBlend);
    for (const m of this.bakedMats) {
      m.color.copy(mixed);
    }
    if (this.windowCurtainMat) {
      this.windowCurtainMat.color
        .setHex(0xffebc6)
        .lerp(new THREE.Color(0x2a3158), this.nightBlend);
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

    // When zoomed in on the monitor (focus mode): clicking the monitor bezel edge, stand, desk, or wall
    // smoothly pulls the camera back out to the 3/4 Millennium Bedroom Diorama!
    if (this.walkProgress > 0.58) {
      if (hit && hit.id !== "monitor") {
        this.onSfx?.({ type: "tap" });
        if (hit.id === "crt") this.crtFilterOn = !this.crtFilterOn;
        else if (hit.id === "lamp") this.nightMode = !this.nightMode;
        else if (hit.id === "music") this.bloomPulse = 0.65;
        this.onInteract?.(hit.notice);
        return true;
      }
      this.targetWalk = 0.06;
      this.onSfx?.({ type: "tap" });
      this.onInteract?.({
        zh: "已拉开至千禧梦核卧室全景 · 点击显示器可再次推近",
        en: "PULLED BACK TO DREAMCORE BEDROOM DIORAMA · CLICK MONITOR TO ZOOM IN",
      });
      return true;
    }

    // When pulled back in 3/4 Bedroom Diorama view: clicking the monitor zooms in; clicking props interacts!
    if (!hit) return false;
    this.onSfx?.({ type: "tap" });

    if (hit.id === "monitor") {
      this.targetWalk = 0.96;
    } else if (hit.id === "crt") {
      this.crtFilterOn = !this.crtFilterOn;
    } else if (hit.id === "lamp") {
      this.nightMode = !this.nightMode;
    } else if (hit.id === "music") {
      this.bloomPulse = 0.65;
    } else if (hit.id === "console") {
      this.bloomPulse = 0.45;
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
    // Smooth cubic dolly between 3/4 Three.js-Journey Cutaway Bedroom Diorama (w=0) and Focused 19" HP LCD Screen (w=1)
    const focusCurve = smooth(0.04, 0.96, w);

    // At w=0 (3/4 Floating Dreamcore Bedroom Island in the Cloud Sea): (1.92, 1.62, 3.92) reveals the ENTIRE floating
    // cutaway 2002 bedroom corner resting on puffy 3D clouds in the cerulean-lavender sky, glowing fairy string lights,
    // phosphor wall stars, open window to the floating Bliss Sky-Doorway, and floating white liminal portals around the room!
    // At w=1 (HP LCD screen focus): (0.0, 0.466, 0.748) perpendicular to -3° tilted 0.60x0.48 LCD while keeping all 4 silver bezel edges clickable!
    const baseX = THREE.MathUtils.lerp(1.92, 0.0, focusCurve);
    const baseY = THREE.MathUtils.lerp(1.62, 0.466, focusCurve);
    const baseZ = THREE.MathUtils.lerp(3.92, 0.748, focusCurve);

    const lookX = THREE.MathUtils.lerp(-0.24, 0.0, focusCurve);
    const lookY = THREE.MathUtils.lerp(0.24, MONITOR_SCREEN_Y - 0.004, focusCurve);
    const lookZ = THREE.MathUtils.lerp(-0.08, MONITOR_SCREEN_Z, focusCurve);

    const orbitScale = THREE.MathUtils.lerp(1.0, 0.08, focusCurve);
    const effOrbit = orbit * orbitScale;
    const effTilt = tilt * THREE.MathUtils.lerp(0.24, 0.025, focusCurve);

    const breathe = Math.sin(time * 0.6) * 0.008 * (1 - focusCurve * 0.85);
    const px = softPointer.x * THREE.MathUtils.lerp(0.18, 0.014, focusCurve);
    const py = softPointer.y * THREE.MathUtils.lerp(0.11, 0.010, focusCurve);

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
    this.camera.fov = THREE.MathUtils.lerp(43, 36, focusCurve);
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
      this._applyMoodToBakedMaterials();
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
    for (const cm of this.cloudSeaMats) {
      cm.uniforms.uTime.value = time;
      cm.uniforms.uNight.value = this.nightBlend;
    }
    if (this.coffeeSteamMat) {
      this.coffeeSteamMat.uniforms.uTime.value = time;
    }

    // Smooth day <-> Dreamcore twilight lighting
    this.sunLight.intensity = THREE.MathUtils.lerp(2.3, 0.55, this.nightBlend);
    this.hemiLight.intensity = THREE.MathUtils.lerp(1.38, 0.72, this.nightBlend);
    this.deskLampLight.intensity = THREE.MathUtils.lerp(
      0.85,
      2.65,
      this.nightBlend,
    );
    this.screenBounceLight.intensity = this.monitorPowerOn
      ? THREE.MathUtils.lerp(0.45, 0.95, this.nightBlend) + this.bloomPulse * 0.4
      : 0.02;

    if (motion && !this.paused) {
      // Subtle chair swivel idle motion & weightless floating Dreamcore Sky-Door islands!
      if (this.chairSeatObj) {
        this.chairSeatObj.rotation.y = Math.sin(time * 0.55) * 0.06;
      }
      if (this.skyDoorIslandObj) {
        this.skyDoorIslandObj.position.y =
          this.skyDoorBaseY + Math.sin(time * 0.46) * 0.085;
      }
      if (this.archIslandObj) {
        this.archIslandObj.position.y = Math.cos(time * 0.38 + 1.1) * 0.095;
      }
      for (const fp of this.floatingPortals) {
        fp.group.position.y = fp.baseY + Math.sin(time * 0.55 + fp.phase) * 0.11;
        fp.group.rotation.z = Math.sin(time * 0.35 + fp.phase) * 0.06;
      }

      // Live Poly Haven twin-bell alarm clock hands
      if (this.clockSecondHand) {
        this.clockSecondHand.rotation.z = -time * (Math.PI / 30);
      }
      if (this.clockMinuteHand) {
        this.clockMinuteHand.rotation.z = -time * (Math.PI / 1800);
      }

      // Dust motes drifting gently through the golden window sunbeams
      const posAttr = this.dustPoints.geometry.getAttribute(
        "position",
      ) as THREE.BufferAttribute;
      for (let i = 0; i < this.dustPositions.length; i += 3) {
        this.dustPositions[i + 1] += dt * 0.022;
        this.dustPositions[i] += Math.sin(time * 0.65 + i) * dt * 0.012;
        if (this.dustPositions[i + 1] > 1.45) this.dustPositions[i + 1] = -0.55;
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
