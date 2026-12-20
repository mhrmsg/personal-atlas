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
export const MONITOR_SCREEN_W = 1280 / 900; // 1.422222
export const MONITOR_SCREEN_H = 1024 / 900; // 1.137778 (exact 5:4 CRT bezel!)
export const MONITOR_SCREEN_Y = 950 / 900; // 1.055556
export const MONITOR_SCREEN_Z = 255 / 900; // 0.283333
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
    float knee = smoothstep(uThreshold - 0.16, uThreshold + 0.30, lum);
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
    vec3 hdr;
    if (uCrtMode > 0.01) {
      vec2 dir = uv - vec2(0.5);
      float off = 0.0016 * uCrtMode * (0.35 + length(dir));
      float r = texture2D(tScene, uv + dir * off).r;
      float g = texture2D(tScene, uv).g;
      float b = texture2D(tScene, uv - dir * off).b;
      hdr = vec3(r, g, b);
    } else {
      hdr = texture2D(tScene, uv).rgb;
    }

    vec3 bloom = texture2D(tBloom, uv).rgb;
    vec3 col = (hdr + bloom * uBloomStrength) * uExposure;
    col = acesFilm(col);

    // Subtle nostalgic 2002 CCD warm highlights & soft cool shadows
    col = mix(col, pow(col, vec3(0.96, 0.97, 0.99)), 0.25);

    if (uCrtMode > 0.01) {
      float scan = sin(uv.y * uResolution.y * 1.15 + uTime * 3.0) * 0.5 + 0.5;
      col *= 1.0 - 0.07 * uCrtMode * scan;
    }

    vec2 d = uv - vec2(0.5);
    float vig = 1.0 - dot(d, d) * 0.22;
    col *= clamp(vig, 0.80, 1.0);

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
    this.blurMat.uniforms.uRadius.value = 1.45;
    renderer.setRenderTarget(this.bloomB);
    renderer.render(this.quadScene, this.quadCam);

    this.blurMat.uniforms.tDiffuse.value = this.bloomB.texture;
    this.blurMat.uniforms.uRadius.value = 2.65;
    renderer.setRenderTarget(this.bloomA);
    renderer.render(this.quadScene, this.quadCam);

    this.quadMesh.material = this.compositeMat;
    this.compositeMat.uniforms.tScene.value = this.sceneTarget.texture;
    this.compositeMat.uniforms.tBloom.value = this.bloomA.texture;
    this.compositeMat.uniforms.uBloomStrength.value =
      (nightMode ? 0.36 : 0.24) + bloomBoost * 0.24;
    this.compositeMat.uniforms.uExposure.value = nightMode ? 0.96 : 1.03;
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

    // Seamless Yuming-Huang × Millennium Dreamcore Sky & Cloud-Mirror Horizon!
    // Brings luminous 2004 Windows-XP-Bliss cerulean blue & fluffy clouds right down into the upper
    // study backdrop while keeping the lower floor horizon soft cloud-mist matching baked_environment.jpg!
    vec3 dayZenith  = vec3(0.20, 0.50, 0.90);
    vec3 dayMid     = vec3(0.45, 0.72, 0.96);
    vec3 dayHorizon = vec3(0.79, 0.81, 0.84);
    vec3 dayGround  = vec3(0.75, 0.77, 0.80);

    vec3 nightZenith  = vec3(0.10, 0.13, 0.28);
    vec3 nightMid     = vec3(0.26, 0.23, 0.46);
    vec3 nightHorizon = vec3(0.54, 0.45, 0.60);
    vec3 nightGround  = vec3(0.38, 0.36, 0.46);

    vec3 zenith  = mix(dayZenith, nightZenith, uNight);
    vec3 mid     = mix(dayMid, nightMid, uNight);
    vec3 horizon = mix(dayHorizon, nightHorizon, uNight);
    vec3 ground  = mix(dayGround, nightGround, uNight);

    vec3 col;
    if (y >= -0.06) {
      col = mix(horizon, mid, smoothstep(-0.06, 0.09, y));
      col = mix(col, zenith, smoothstep(0.08, 0.48, y));
    } else {
      col = mix(horizon, ground, smoothstep(0.0, 0.26, -(y + 0.06)));
    }

    // Soft Dreamcore Cumulus Clouds clearly visible right behind the CRT monitor & study!
    if (y > -0.04) {
      vec2 cuv = dir.xz / max(0.20, y + 0.24) * 1.35 + vec2(uTime * 0.014, -uTime * 0.008);
      float n = fbm(cuv);
      float cMask = smoothstep(0.46, 0.74, n) * smoothstep(-0.04, 0.08, y);
      vec3 cloudCol = mix(vec3(1.03, 1.02, 1.04), vec3(0.86, 0.74, 0.94), uNight);
      col = mix(col, cloudCol, cMask * 0.82);
    }

    // Giant Translucent Y2K Dreamcore Moon in upper-right sky behind Monstera & CRT
    vec3 moonDir = normalize(vec3(0.36, 0.16, -0.92));
    float mDot = dot(dir, moonDir);
    if (mDot > 0.975) {
      float rim = smoothstep(0.975, 0.979, mDot);
      float crescent = smoothstep(0.975, 0.996, dot(dir, normalize(moonDir + vec3(-0.06, 0.05, 0.0))));
      vec3 mCol = mix(vec3(0.94, 0.98, 1.08), vec3(1.06, 0.88, 1.04), uNight);
      col = mix(col, mCol, rim * (0.30 + 0.48 * crescent));
    }

    gl_FragColor = vec4(col, 1.0);
  }
`;

const BUBBLE_VERT = /* glsl */ `
  varying vec3 vNormalW;
  varying vec3 vViewDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vViewDir = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const BUBBLE_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;
  varying vec3 vNormalW;
  varying vec3 vViewDir;
  void main() {
    float ndv = clamp(dot(normalize(vNormalW), normalize(vViewDir)), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 2.3);
    float film = ndv * 5.8 + uPhase + uTime * 0.85;
    vec3 rainbow = 0.56 + 0.44 * cos(film + vec3(0.0, 2.094, 4.188));
    float spec = pow(max(0.0, dot(reflect(-normalize(vViewDir), normalize(vNormalW)), normalize(vec3(0.4, 0.8, 0.5)))), 28.0);
    vec3 col = rainbow * (0.45 + 0.85 * fresnel) + vec3(1.35) * spec;
    float alpha = clamp(0.05 + 0.58 * fresnel + spec * 0.7, 0.0, 0.86);
    gl_FragColor = vec4(col, alpha);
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
  id: "crt" | "lamp" | "music" | "chair";
  notice: WildernessInteractionNotice;
}

interface FloatingBubble {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  basePos: THREE.Vector3;
  speed: number;
  phase: number;
  amp: number;
}

export class WildernessStage {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(39, 16 / 9, 0.08, 220);

  walkProgress = 0.92;
  targetWalk = 0.92;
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
  private chairSeatObj: THREE.Object3D | null = null;
  private clockSecondHand: THREE.Object3D | null = null;
  private clockMinuteHand: THREE.Object3D | null = null;
  private clockHourHand: THREE.Object3D | null = null;

  private bubbles: FloatingBubble[] = [];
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

    this.scene.background = new THREE.Color(0xc7ced6);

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

    // Seamless infinite horizon ground plane right beneath the feathered Cycles-baked shadow disc (y = -3.324)
    // matching baked_environment.jpg's neutral perimeter luminance so there is zero edge!
    const groundMat = this._regMat(
      new THREE.MeshBasicMaterial({
        color: 0xc5c9cf,
      }),
    );
    this.bakedMats.push(groundMat);
    const ground = new THREE.Mesh(
      this._regGeo(new THREE.CircleGeometry(92, 48)),
      groundMat,
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -3.324;
    this.scene.add(ground);
  }

  private _buildRecessedCrtGlassAndSteam(): void {
    // Recessed CRT Bezel Enclosing Planes (exact henryjeff/MonitorScreen.ts geometry!)
    // Bridges the recessed CSS3DObject Windows XP screen forward to the CRT bezel rim!
    const sw = MONITOR_SCREEN_W;
    const sh = MONITOR_SCREEN_H;
    const maxOffset = 0.115;
    const bezelGroup = new THREE.Group();
    bezelGroup.position.set(0, MONITOR_SCREEN_Y, MONITOR_SCREEN_Z);
    bezelGroup.rotation.set(MONITOR_TILT_X, 0, 0);
    this.scene.add(bezelGroup);

    const encloseMat = this._regMat(
      new THREE.MeshBasicMaterial({
        color: 0x48493f,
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

    // Load mhrmsg/outer-site multi-layer CRT glass textures & Perlin coffee steam texture in browser!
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
            opacity: 0.85,
            depthWrite: false,
          }),
        ),
      );
      shadowLayer.position.set(0, 0, 0.012);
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
            opacity: 0.11,
            depthWrite: false,
          }),
        ),
      );
      smudgeLayer.position.set(0, 0, 0.048);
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
            opacity: 0.07,
            depthWrite: false,
          }),
        ),
      );
      reflLayer.position.set(0, 0, 0.075);
      bezelGroup.add(reflLayer);

      // CRT Power-off / oblique perspective glass tint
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
      dimmer.position.set(0, 0, 0.02);
      bezelGroup.add(dimmer);

      // mhrmsg/outer-site Rising Perlin-Noise Coffee Steam right over the ceramic mug!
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
      const steamGeo = this._regGeo(new THREE.PlaneGeometry(0.36, 0.92, 16, 48));
      steamGeo.translate(0, 0.46, 0);
      const steamMesh = new THREE.Mesh(steamGeo, this.coffeeSteamMat);
      steamMesh.position.set(1.93, 0.04, 1.01);
      this.scene.add(steamMesh);
    }
  }

  private _loadOpenSourceSceneGlb(): void {
    if (typeof window === "undefined") return;
    this.assetLoaded = false;
    const loader = new GLTFLoader();
    loader.load(
      "/assets/wilderness/millennium_dreamcore_scene.glb?v=2004c",
      (gltf) => {
        const root = gltf.scene;
        root.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            const mats = Array.isArray(mesh.material)
              ? mesh.material
              : [mesh.material];
            mats.forEach((m) => {
              if ((m as THREE.MeshBasicMaterial).isMeshBasicMaterial) {
                this.bakedMats.push(m as THREE.MeshBasicMaterial);
              }
            });
          }

          const nm = obj.name;
          if (nm.includes("Env_chair_seat")) {
            this.chairSeatObj = obj;
          } else if (nm.includes("second_hand")) {
            this.clockSecondHand = obj;
          } else if (nm.includes("minute_hand")) {
            this.clockMinuteHand = obj;
          } else if (nm.includes("houd_hand")) {
            this.clockHourHand = obj;
          }

          if (nm === "Comp_computer") {
            this.hotspots.push({
              mesh: obj,
              id: "crt",
              notice: {
                zh: "复古软驱台式机：已切换 CRT 显像管扫描线与色散后期滤镜",
                en: "RETRO FLOPPY PC: TOGGLED CRT SCANLINE & CHROMATIC SHADER",
              },
            });
          } else if (nm === "PH_DeskLamp_Root") {
            this.hotspots.push({
              mesh: obj,
              id: "lamp",
              notice: {
                zh: "金属摇臂护眼台灯：已切换 2004 千禧午后 / 梦核暮夜光影",
                en: "ARTICULATED DESK LAMP: TOGGLED 2004 DAYLIGHT / DREAMCORE TWILIGHT",
              },
            });
          } else if (nm === "PH_Cassette_Root" || nm === "PH_Boombox_Root") {
            this.hotspots.push({
              mesh: obj,
              id: "music",
              notice: {
                zh: "千禧磁带随身听 & 收录机：正在播放程序化梦核电钢琴合成器电台",
                en: "Y2K WALKMAN & BOOMBOX: STREAMING DREAMCORE RHODES SYNTH BGM",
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
    // 14 subtle floating Dreamcore iridescent soap bubbles drifting around the outer study perimeter
    const bubbleGeo = this._regGeo(new THREE.SphereGeometry(1, 24, 18));
    for (let i = 0; i < 14; i++) {
      const bMat = this._regMat(
        new THREE.ShaderMaterial({
          vertexShader: BUBBLE_VERT,
          fragmentShader: BUBBLE_FRAG,
          uniforms: {
            uTime: { value: 0 },
            uPhase: { value: i * 1.13 },
          },
          transparent: true,
          depthWrite: false,
        }),
      );
      const bMesh = new THREE.Mesh(bubbleGeo, bMat);
      const radius = 0.14 + (i % 4) * 0.065;
      bMesh.scale.setScalar(radius);
      const ang = -0.85 + (i / 13) * 2.55;
      const dist = 4.6 + (i % 3) * 1.85;
      const basePos = new THREE.Vector3(
        Math.sin(ang) * dist,
        -0.4 + ((i * 37) % 100) * 0.032,
        -Math.cos(ang) * dist * 0.72,
      );
      bMesh.position.copy(basePos);
      this.scene.add(bMesh);
      this.bubbles.push({
        mesh: bMesh,
        mat: bMat,
        basePos,
        speed: 0.28 + (i % 5) * 0.07,
        phase: i * 1.7,
        amp: 0.22 + (i % 3) * 0.08,
      });
    }

    // Floating sunlit dust motes
    const count = 80;
    this.dustPositions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.dustPositions[i * 3] = (Math.random() - 0.5) * 11.0;
      this.dustPositions[i * 3 + 1] = -2.2 + Math.random() * 5.2;
      this.dustPositions[i * 3 + 2] = -2.5 + Math.random() * 6.5;
    }
    const dustGeo = this._regGeo(new THREE.BufferGeometry());
    dustGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(this.dustPositions, 3),
    );
    const dustMat = this._regMat(
      new THREE.PointsMaterial({
        color: 0xfff5dc,
        size: 0.032,
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.dustPoints = new THREE.Points(dustGeo, dustMat);
    this.scene.add(this.dustPoints);
  }

  private _applyMoodToBakedMaterials(): void {
    // Smoothly tint Cycles-baked unlit materials between crisp 2004 daylight and cozy warm-violet Dreamcore twilight!
    const dayCol = new THREE.Color(0xffffff);
    const nightCol = new THREE.Color(0xb8aee0);
    const mixed = dayCol.lerp(nightCol, this.nightBlend);
    for (const m of this.bakedMats) {
      if (m.map) {
        m.color.copy(mixed);
      } else {
        // Infinite ground plane matching baked_environment.jpg perimeter!
        m.color.setRGB(
          THREE.MathUtils.lerp(0.773, 0.44, this.nightBlend),
          THREE.MathUtils.lerp(0.788, 0.40, this.nightBlend),
          THREE.MathUtils.lerp(0.812, 0.52, this.nightBlend),
        );
      }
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
    this.targetWalk = this.targetWalk > 0.55 ? 0.14 : 0.94;
    return this.targetWalk > 0.55;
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
    this.walkProgress = 0.92;
    this.targetWalk = 0.92;
  }

  suspendCombat(paused: boolean, preview = false): void {
    this.paused = paused;
    this.inspecting = preview;
  }

  setSwordHand(_reversed: boolean): void {}

  setPortraitView(closeUp: boolean): void {
    this.targetWalk = closeUp ? 0.96 : 0.16;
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
    if (!this.hoveredHotspot) return false;
    const hit = this.hoveredHotspot;
    this.onSfx?.({ type: "tap" });

    if (hit.id === "crt") {
      this.crtFilterOn = !this.crtFilterOn;
    } else if (hit.id === "lamp") {
      this.nightMode = !this.nightMode;
    } else if (hit.id === "music") {
      this.bloomPulse = 0.65;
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
      this.hoveredInteractive = false;
      return;
    }
    let cur: THREE.Object3D | null = hits[0].object;
    let matched: InteractiveHotspot | null = null;
    while (cur && !matched) {
      matched = this.hotspots.find((h) => h.mesh === cur) ?? null;
      cur = cur.parent;
    }
    this.hoveredHotspot = matched;
    this.hoveredInteractive = matched !== null;
  }

  private _updateCamera(
    time: number,
    softPointer: { x: number; y: number },
    orbit: number,
    tilt: number,
  ): void {
    const w = this.walkProgress;
    // Smooth cubic dolly between 3/4 Millennium Dreamcore Study Diorama (w=0) and Focused CRT Screen (w=1)
    const focusCurve = smooth(0.04, 0.96, w);

    // At w=0 (3/4 study diorama): (-2.65, 1.75, 8.65) framing bookshelf, stereo boombox, full desk, CRT, lamp, chair, plant, retro TV & floor shadow!
    // At w=1 (CRT screen focus):  (0.0, 1.02, 2.24) perpendicular to the -3° tilted CRT glass!
    const baseX = THREE.MathUtils.lerp(-2.65, 0.0, focusCurve);
    const baseY = THREE.MathUtils.lerp(1.75, 1.02, focusCurve);
    const baseZ = THREE.MathUtils.lerp(8.65, 2.24, focusCurve);

    const lookX = THREE.MathUtils.lerp(-0.38, 0.0, focusCurve);
    const lookY = THREE.MathUtils.lerp(-0.42, MONITOR_SCREEN_Y - 0.01, focusCurve);
    const lookZ = THREE.MathUtils.lerp(0.0, MONITOR_SCREEN_Z, focusCurve);

    const orbitScale = THREE.MathUtils.lerp(1.0, 0.14, focusCurve);
    const effOrbit = orbit * orbitScale;
    const effTilt = tilt * THREE.MathUtils.lerp(0.32, 0.04, focusCurve);

    const breathe = Math.sin(time * 0.6) * 0.012 * (1 - focusCurve * 0.8);
    const px = softPointer.x * THREE.MathUtils.lerp(0.28, 0.025, focusCurve);
    const py = softPointer.y * THREE.MathUtils.lerp(0.16, 0.018, focusCurve);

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
    this.camera.fov = THREE.MathUtils.lerp(43, 37, focusCurve);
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
      // Subtle chair swivel idle motion
      if (this.chairSeatObj) {
        this.chairSeatObj.rotation.y = Math.sin(time * 0.55) * 0.06;
      }

      // Live Poly Haven twin-bell alarm clock hands
      if (this.clockSecondHand) {
        this.clockSecondHand.rotation.z = -time * (Math.PI / 30);
      }
      if (this.clockMinuteHand) {
        this.clockMinuteHand.rotation.z = -time * (Math.PI / 1800);
      }

      // Floating Dreamcore rainbow soap bubbles
      for (const b of this.bubbles) {
        b.mat.uniforms.uTime.value = time;
        b.mesh.position.x =
          b.basePos.x + Math.sin(time * b.speed + b.phase) * b.amp;
        b.mesh.position.y =
          b.basePos.y + Math.cos(time * b.speed * 0.8 + b.phase) * b.amp * 0.85;
        b.mesh.position.z =
          b.basePos.z + Math.sin(time * b.speed * 0.6 - b.phase) * (b.amp * 0.5);
      }

      // Dust motes
      const posAttr = this.dustPoints.geometry.getAttribute(
        "position",
      ) as THREE.BufferAttribute;
      for (let i = 0; i < this.dustPositions.length; i += 3) {
        this.dustPositions[i + 1] += dt * 0.045;
        this.dustPositions[i] += Math.sin(time * 0.6 + i) * dt * 0.02;
        if (this.dustPositions[i + 1] > 3.2) this.dustPositions[i + 1] = -2.2;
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
