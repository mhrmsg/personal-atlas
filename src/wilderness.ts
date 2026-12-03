import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { smooth } from "./motion";

/** Deterministic PRNG so the Lushfoil meadow flora settles identically every visit. */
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

/** Shared rolling alpine hillside elevation matching the original Lushfoil diagonal ridge silhouette. */
export function hillHeight(x: number, z: number): number {
  const mainSlope = -z * 0.062;
  const rightRise = x * 0.034;
  const undulation =
    Math.sin(x * 0.085 + z * 0.065) * 0.32 +
    Math.cos(x * 0.16 - z * 0.11) * 0.13 +
    Math.sin(z * 0.21) * 0.05;
  return mainSlope + rightRise + undulation;
}

const PORTRAIT_Z = -5.2;
const PORTRAIT_X = 0.0;

const SHARED_GLSL_MIST = /* glsl */ `
  vec3 computeSkyMistColor(vec3 viewDir, float overcastOnly) {
    float h = clamp(viewDir.y * 2.1 + 0.08, 0.0, 1.0);

    // Calibrated Lushfoil misty sky + upper-right soft golden sunbreak matching her copper hair rim light!
    vec3 horizonMist = vec3(0.576, 0.602, 0.614);
    vec3 zenithMist  = vec3(0.532, 0.558, 0.574);
    vec3 baseSky = mix(horizonMist, zenithMist, smoothstep(0.0, 0.86, h));

    vec3 sunDir = normalize(vec3(0.44, 0.32, -0.84));
    float sunGlow = pow(max(0.0, dot(normalize(viewDir), sunDir)), 4.2);
    float warmFactor = 1.0 - overcastOnly * 0.72;
    baseSky += vec3(0.16, 0.125, 0.075) * sunGlow * warmFactor;

    return baseSky;
  }

  vec3 applyWildernessMist(vec3 col, vec3 worldPos, vec3 camPos, float overcastOnly) {
    vec3 toFrag = worldPos - camPos;
    float dist = length(toFrag);
    vec3 viewDir = toFrag / max(dist, 0.0001);
    vec3 mistCol = computeSkyMistColor(viewDir, overcastOnly);
    float fogFactor = 1.0 - exp(-pow(dist * 0.037, 1.50));
    float valleyMist = smoothstep(4.8, 24.0, dist) * 0.085;
    return mix(col, mistCol, clamp(fogFactor + valleyMist, 0.0, 0.975));
  }
`;

const SHARED_GLSL_WIND = /* glsl */ `
  struct WindSample {
    vec2 offset;
    float gust;
    float camFade;
  };

  WindSample sampleMeadowWind(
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
    // Wind sweeps right-to-left across the meadow, matching her billowing celadon coat & waist sash!
    vec2 windDir = normalize(vec2(-0.82, 0.32));
    vec2 crossDir = vec2(-windDir.y, windDir.x);

    float proj1 = dot(worldXZ, windDir) * 0.26 - time * 1.48;
    float proj2 = dot(worldXZ, vec2(-0.58, -0.81)) * 0.34 - time * 1.05;
    float proj3 = dot(worldXZ, vec2(-0.94, 0.15)) * 0.66 - time * 2.35;

    float swell = sin(proj1) * 0.50 + sin(proj2 + sin(proj1 * 0.7)) * 0.32 + sin(proj3) * 0.18;
    float gust = smoothstep(-0.35, 0.75, swell);

    float phase = yaw * 3.7 + worldXZ.x * 1.9 + worldXZ.y * 1.4;
    float flutter = sin(time * 3.7 + phase) * 0.040 * (0.35 + gust * 0.65);

    vec2 stalkDir = vec2(cos(yaw), sin(yaw));
    float bendCurve = pow(hNorm, 1.68);
    float gustPush = (0.10 + gust * 0.44 + flutter) / max(stiffness, 0.6);

    vec2 disp = stalkDir * (naturalLean * 0.66 * bendCurve)
              + windDir * ((naturalLean * 0.32 + gustPush) * bendCurve)
              + crossDir * (cos(time * 1.7 + phase) * 0.034 * bendCurve);

    vec2 fromCam = worldXZ - camPos.xz;
    float camDistXZ = length(fromCam);
    float camFade = smoothstep(0.26, 0.76, camDistXZ);
    if (camDistXZ < 1.35 && camDistXZ > 0.001) {
      float push = (1.0 - smoothstep(0.25, 1.35, camDistXZ)) * 0.36;
      disp += (fromCam / camDistXZ) * push * pow(hNorm, 1.2);
    }

    if (cursorActive > 0.001) {
      vec2 away = worldXZ - cursorWorld.xz;
      float d = length(away);
      float radius = 2.55;
      if (d < radius) {
        float falloff = pow(1.0 - d / radius, 1.8) * cursorActive;
        vec2 pushDir = d > 0.001 ? away / d : windDir;
        disp += (pushDir * 0.75 + cursorVel * 0.42) * (falloff * 0.64 * pow(hNorm, 1.3));
      }
    }

    WindSample res;
    res.offset = disp;
    res.gust = gust;
    res.camFade = camFade;
    return res;
  }
`;

function createGrassBladeGeometry(): THREE.BufferGeometry {
  const segs = 7;
  const positions: number[] = [];
  const sideAttr: number[] = [];
  const hAttr: number[] = [];
  const indices: number[] = [];

  const baseHalfW = 0.015;
  for (let i = 0; i < segs; i++) {
    const t = i / segs;
    const halfW = baseHalfW * (1.0 - Math.pow(t, 1.28));
    const archZ = t * t * 0.055;
    const ribZ = 0.0032 * (1.0 - t * 0.75);

    positions.push(-halfW, t, archZ - ribZ);
    sideAttr.push(-1);
    hAttr.push(t);

    positions.push(halfW, t, archZ + ribZ);
    sideAttr.push(1);
    hAttr.push(t);
  }
  positions.push(0, 1.0, 0.058);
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

function createSeedPlumeGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const hAttr: number[] = [];
  const partAttr: number[] = [];
  const sideAttr: number[] = [];
  const indices: number[] = [];

  const stemSegs = 5;
  const stemHalfW = 0.004;
  for (let i = 0; i <= stemSegs; i++) {
    const t = i / stemSegs;
    const hw = stemHalfW * (1.0 - t * 0.42);
    const zCurve = t * t * 0.065;
    positions.push(-hw, t, zCurve, hw, t, zCurve);
    hAttr.push(t, t);
    partAttr.push(0, 0);
    sideAttr.push(-1, 1);
  }
  for (let i = 0; i < stemSegs; i++) {
    const b = i * 2;
    indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
  }
  let vCount = (stemSegs + 1) * 2;

  const florets = 7;
  for (let f = 0; f < florets; f++) {
    const u = f / (florets - 1);
    const baseT = 0.72 + u * 0.25;
    const stemZ = baseT * baseT * 0.065;
    const angle = f * 2.399963 + 0.5;
    const splay =
      (0.011 + (1.0 - Math.abs(u - 0.45)) * 0.012) * (1.0 - u * 0.25);
    const dx = Math.cos(angle) * splay;
    const dz = Math.sin(angle) * splay;
    const len = 0.034 * (1.0 - u * 0.2);
    const hw = 0.0066 * (1.0 - u * 0.15);

    const px = -Math.sin(angle) * hw;
    const pz = Math.cos(angle) * hw;

    const bx = 0,
      by = baseT,
      bz = stemZ;
    const mx = dx * 0.58,
      my = baseT + len * 0.48,
      mz = stemZ + dz * 0.58;
    const tx = dx * 1.05,
      ty = baseT + len,
      tz = stemZ + dz * 1.05;

    positions.push(
      bx,
      by,
      bz,
      mx - px,
      my,
      mz - pz,
      mx + px,
      my,
      mz + pz,
      tx,
      ty,
      tz,
    );
    hAttr.push(baseT, Math.min(1, my), Math.min(1, my), Math.min(1, ty));
    partAttr.push(1, 1, 1, 1);
    sideAttr.push(0, -1, 1, 0.5);

    indices.push(
      vCount,
      vCount + 1,
      vCount + 2,
      vCount + 1,
      vCount + 3,
      vCount + 2,
    );
    vCount += 4;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("aH", new THREE.Float32BufferAttribute(hAttr, 1));
  geo.setAttribute("aPart", new THREE.Float32BufferAttribute(partAttr, 1));
  geo.setAttribute("aSide", new THREE.Float32BufferAttribute(sideAttr, 1));
  geo.setIndex(indices);
  return geo;
}

/**
 * Evaluates a single natural human eyelid blink curve (smooth 90ms close -> 105ms full closed lash hold -> 165ms gentle open).
 */
function singleBlinkPulse(t: number, start: number, dur = 0.36): number {
  const local = t - start;
  if (local <= 0 || local >= dur) return 0;
  const closeEnd = 0.09;
  const holdEnd = 0.195;
  if (local < closeEnd) {
    return smooth(0, closeEnd, local);
  }
  if (local < holdEnd) {
    return 1.0;
  }
  return 1.0 - smooth(holdEnd, dur, local);
}

/**
 * Full-bleed 100vw x 100vh Authentic Lushfoil Misty Grass Wilderness featuring:
 * - True 3D rigged & animated character (`character.glb`, 34k tris, 2K 360° Albedo)
 * - 4-way skeletal blend ('IdleBreeze', 'TuckHair', 'LeanGaze', 'LeanTuckHair') so as you
 *   approach with a low grass-level first-person camera, she leans down to look right into your lens
 * - Sub-pixel anatomical eyelid shader with cute double-blinks ("眨巴眨巴") & wet iris catchlights
 */
export class WildernessStage {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.2, 130);

  private msaaTarget?: THREE.WebGLRenderTarget;
  private postScene = new THREE.Scene();
  private postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private postMaterial: THREE.ShaderMaterial;

  private sharedUniforms: {
    uTime: { value: number };
    uOvercast: { value: number };
    uCamPos: { value: THREE.Vector3 };
    uCursorWorld: { value: THREE.Vector3 };
    uCursorVel: { value: THREE.Vector2 };
    uCursorActive: { value: number };
    uBlink: { value: number };
  };

  private portraitGroup = new THREE.Group();
  private portraitHitMesh!: THREE.Mesh;
  private characterMixer?: THREE.AnimationMixer;
  private idleAction?: THREE.AnimationAction;
  private tuckAction?: THREE.AnimationAction;
  private leanAction?: THREE.AnimationAction;
  private leanTuckAction?: THREE.AnimationAction;
  private tuckDuration = 6.0;

  private gestureTimer = 99;
  private nextAutoGestureIn = 1.0;

  // Natural single & cute double-blink ("眨巴眨巴") timers
  private blinkTimer = 99;
  private blinkIsDouble = true;
  private nextBlinkIn = 1.6;
  private blinkCount = 0;
  private wasCloseForBlink = false;

  private seedParticleGeo: THREE.BufferGeometry;
  private seedParticleBase: Float32Array;
  private birdGeo: THREE.BufferGeometry;
  private birdVerts = new Float32Array(5 * 18);

  private raycaster = new THREE.Raycaster();
  private lastCursorXZ = new THREE.Vector2();
  private smoothedCursorVel = new THREE.Vector2();

  walkProgress = 0;
  targetWalk = 0;
  overcastMode = false;
  hoveredInteractive = false;

  private width = 1440;
  private height = 900;
  private dpr = 1.9;
  private maxSamples = 4;

  constructor(maxSamples = 4, private onAssetLoaded?: () => void) {
    this.maxSamples = Math.min(4, Math.max(0, maxSamples));
    // Start cleanly at rest and perform first gentle hair-tuck 1.1s after arrival
    this.gestureTimer = 99;
    this.nextAutoGestureIn = 1.1;

    this.sharedUniforms = {
      uTime: { value: 0 },
      uOvercast: { value: 0 },
      uCamPos: { value: new THREE.Vector3(0, 1.0, 0.15) },
      uCursorWorld: { value: new THREE.Vector3(0, -99, 99) },
      uCursorVel: { value: new THREE.Vector2(0, 0) },
      uCursorActive: { value: 0 },
      uBlink: { value: 0 },
    };

    this.buildSkyAndRidges();
    this.buildHillsideGround();
    this.buildMeadowFlora();
    this.buildFullBodyRiggedFigure();

    const { geo: pGeo, base: pBase } = this.buildWindParticles();
    this.seedParticleGeo = pGeo;
    this.seedParticleBase = pBase;
    this.birdGeo = this.buildMistBirds();

    this.postMaterial = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tScene: { value: null },
        uTexel: { value: new THREE.Vector2(1 / 1920, 1 / 1080) },
        uTime: { value: 0 },
        uEnterVeil: { value: 0 },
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
        uniform vec2 uTexel;
        uniform float uTime;
        uniform float uEnterVeil;

        float hash12(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * 0.1031);
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.x + p3.y) * p3.z);
        }

        void main() {
          vec3 c = texture2D(tScene, vUv).rgb;
          vec3 n = texture2D(tScene, vUv + vec2(0.0, uTexel.y)).rgb;
          vec3 s = texture2D(tScene, vUv - vec2(0.0, uTexel.y)).rgb;
          vec3 e = texture2D(tScene, vUv + vec2(uTexel.x, 0.0)).rgb;
          vec3 w = texture2D(tScene, vUv - vec2(uTexel.x, 0.0)).rgb;

          vec3 minRGB = min(min(min(n, s), min(e, w)), c);
          vec3 maxRGB = max(max(max(n, s), max(e, w)), c);
          vec3 amp = clamp(min(minRGB, 1.0 - maxRGB) / max(maxRGB, vec3(0.0001)), 0.0, 1.0);
          vec3 weight = -sqrt(amp) * 0.11;
          vec3 graded = clamp((c + (n + s + e + w) * weight) / (1.0 + 4.0 * weight), 0.0, 1.0);

          vec2 centered = vUv - vec2(0.5, 0.54);
          float vig = 1.0 - dot(centered * vec2(0.75, 0.85), centered * vec2(0.75, 0.85)) * 0.22;
          float bottomShade = mix(0.84, 1.0, smoothstep(0.0, 0.22, vUv.y));
          graded *= vig * bottomShade;

          float grain = hash12(gl_FragCoord.xy + fract(uTime * 7.13) * 193.0) - 0.5;
          graded += grain * 0.010;

          if (uEnterVeil > 0.001) {
            graded = mix(graded, vec3(0.68, 0.71, 0.71), smoothstep(0.0, 1.0, uEnterVeil));
          }

          gl_FragColor = vec4(clamp(graded, 0.0, 1.0), 1.0);
        }
      `,
    });
    const postQuad = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      this.postMaterial,
    );
    postQuad.frustumCulled = false;
    this.postScene.add(postQuad);
  }

  /** Trigger a gentle hair-tuck gesture if she is currently resting (or near the end of a gesture). */
  triggerHairTuck() {
    if (this.gestureTimer > 5.0) {
      this.gestureTimer = 0;
      this.nextAutoGestureIn = 8.0 + Math.random() * 2.5;
    }
  }

  /** Trigger a tender "眨巴眨巴" double-blink! */
  triggerDoubleBlink(delay = 0.0) {
    this.blinkTimer = -delay;
    this.blinkIsDouble = true;
    this.nextBlinkIn = 2.2 + Math.random() * 1.1;
  }

  private buildSkyAndRidges() {
    const skyGeo = new THREE.SphereGeometry(105, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uOvercast: this.sharedUniforms.uOvercast,
        uTime: this.sharedUniforms.uTime,
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vDir;
        uniform float uOvercast;
        uniform float uTime;
        ${SHARED_GLSL_MIST}
        void main() {
          vec3 col = computeSkyMistColor(normalize(vDir), uOvercast);
          float w = sin(vDir.x * 5.0 - uTime * 0.04) * cos(vDir.y * 7.0 - uTime * 0.02);
          col += w * 0.008;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    sky.frustumCulled = false;
    this.scene.add(sky);

    const ridgeGeo = new THREE.PlaneGeometry(120, 28, 64, 16);
    ridgeGeo.rotateX(-Math.PI / 2);
    const rPos = ridgeGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < rPos.count; i++) {
      const x = rPos.getX(i) - 20;
      const z = rPos.getZ(i) - 52;
      const crest =
        Math.exp(-Math.pow((z + 52) / 10.5, 2)) *
        (3.4 - x * 0.042 + Math.sin(x * 0.08) * 0.55);
      rPos.setXYZ(i, x, hillHeight(x, -38) + crest - 0.8, z);
    }
    ridgeGeo.computeVertexNormals();
    const ridgeMat = new THREE.ShaderMaterial({
      uniforms: {
        uCamPos: this.sharedUniforms.uCamPos,
        uOvercast: this.sharedUniforms.uOvercast,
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
        uniform float uOvercast;
        ${SHARED_GLSL_MIST}
        void main() {
          vec3 base = vec3(0.24, 0.27, 0.22);
          gl_FragColor = vec4(applyWildernessMist(base, vWorld, uCamPos, uOvercast), 1.0);
        }
      `,
    });
    this.scene.add(new THREE.Mesh(ridgeGeo, ridgeMat));
  }

  private buildHillsideGround() {
    const groundGeo = new THREE.PlaneGeometry(100, 68, 96, 68);
    groundGeo.rotateX(-Math.PI / 2);
    const pos = groundGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i) - 26;
      pos.setXYZ(i, x, hillHeight(x, z), z);
    }
    groundGeo.computeVertexNormals();

    const groundMat = new THREE.ShaderMaterial({
      uniforms: {
        uCamPos: this.sharedUniforms.uCamPos,
        uOvercast: this.sharedUniforms.uOvercast,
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
        uniform float uOvercast;
        ${SHARED_GLSL_MIST}
        void main() {
          float m = sin(vWorld.x * 1.3 + vWorld.z * 0.9) * 0.5 + 0.5;
          vec3 soil = mix(vec3(0.062, 0.072, 0.054), vec3(0.098, 0.115, 0.082), m);
          gl_FragColor = vec4(applyWildernessMist(soil, vWorld, uCamPos, uOvercast), 1.0);
        }
      `,
    });
    this.scene.add(new THREE.Mesh(groundGeo, groundMat));
  }

  private buildMeadowFlora() {
    const rand = mulberry32(285828);

    // =========================================================================
    // Layer A: 76,000 Authentic Lushfoil Curved Multi-Tonal Wild Grass Blades
    // =========================================================================
    const grassCount = 76000;
    const baseBlade = createGrassBladeGeometry();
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
      const u = Math.pow(rand(), 1.50);
      const z = 1.8 - u * 44.5;
      const halfSpan = 5.6 + Math.max(0, -z) * 1.12;
      const x = (rand() * 2 - 1) * halfSpan;

      // Clear right around & 1.35m behind her billowing gown so no wind-bent stalk slices through her fabric
      const dxGirl = x - PORTRAIT_X;
      const dzGirl = z - PORTRAIT_Z;
      if (Math.abs(dxGirl) < 0.92 && dzGirl > -1.35 && dzGirl < 0.45) continue;

      const y = hillHeight(x, z);
      const clump = Math.sin(x * 0.55 + z * 0.48) * 0.5 + 0.5;
      const heroBoost = rand() > 0.92 ? 0.22 : 0.0;
      let height = 0.56 + rand() * 0.46 + clump * 0.16 + heroBoost;

      // Keep only a narrow central window (|dxGirl| < 0.40m) low directly in front of her so
      // tall swaying Lushfoil grass blades & wild oat plumes richly frame the left, right & lower
      // edges of your low first-person view without blocking her face!
      if (z > PORTRAIT_Z + 0.05 && z < PORTRAIT_Z + 2.1 && Math.abs(dxGirl) < 0.42) {
        const corridorMix = 1.0 - Math.min(1.0, Math.abs(dxGirl) / 0.42);
        const lowGrassH = 0.24 + rand() * 0.14;
        height = THREE.MathUtils.lerp(height, lowGrassH, corridorMix * 0.96);
      }

      const yaw = (rand() * 2 - 1) * Math.PI;
      const stiffness = 0.72 + rand() * 0.62;
      const naturalLean = 0.18 + rand() * 0.36;
      const tint = rand();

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
        uOvercast: this.sharedUniforms.uOvercast,
        uCamPos: this.sharedUniforms.uCamPos,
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

          WindSample w = sampleMeadowWind(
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

          float camDist = length(basePos - uCamPos);
          local.x *= 1.0 + smoothstep(12.0, 38.0, camDist) * 0.75;

          vec3 rotated = vec3(
            local.x * cy - local.z * sy,
            local.y,
            local.x * sy + local.z * cy
          );

          vec2 horizDisp = w.offset * bladeH;
          float vertDrop = min(bladeH * 0.52, dot(horizDisp, horizDisp) / max(bladeH * 1.9, 0.2));

          vec3 worldPos = basePos + vec3(rotated.x + horizDisp.x, rotated.y - vertDrop, rotated.z + horizDisp.y);
          vWorld = worldPos;

          vec3 ribNormal = normalize(vec3(-sy + aSide * cy * 0.45, 0.55 + w.gust * 0.35, cy + aSide * sy * 0.45));
          vNormal = ribNormal;

          float cd = length(basePos.xz - uCursorWorld.xz);
          vCursorGlow = uCursorActive * smoothstep(2.3, 0.2, cd) * smoothstep(0.2, 1.0, aH);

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

        uniform float uOvercast;
        uniform vec3 uCamPos;

        ${SHARED_GLSL_MIST}

        void main() {
          vec3 rootCol = vec3(0.065, 0.076, 0.056);
          vec3 lushMid = mix(vec3(0.160, 0.194, 0.128), vec3(0.212, 0.250, 0.165), vTint);
          vec3 dryMid  = vec3(0.250, 0.228, 0.154);
          vec3 midCol  = vTint > 0.85 ? mix(lushMid, dryMid, 0.75) : lushMid;

          vec3 tipCol  = vTint > 0.85
            ? vec3(0.350, 0.320, 0.220)
            : vec3(0.280, 0.322, 0.222);

          float ao = smoothstep(0.0, 0.64, vH);
          vec3 bladeCol = mix(rootCol, midCol, ao);
          bladeCol = mix(bladeCol, tipCol, smoothstep(0.50, 1.0, vH));

          bladeCol *= 0.91 + 0.16 * (vSide * 0.5 + 0.5);

          vec3 n = gl_FrontFacing ? vNormal : -vNormal;
          float skySheen = pow(clamp(n.y * 0.7 + 0.3, 0.0, 1.0), 2.2) * smoothstep(0.32, 1.0, vH);
          vec3 sheenTint = mix(vec3(0.18, 0.175, 0.135), vec3(0.135, 0.155, 0.130), uOvercast);
          bladeCol += sheenTint * skySheen * (0.24 + vGust * 0.72);
          bladeCol += vec3(0.09, 0.10, 0.07) * vCursorGlow;

          vec3 finalCol = applyWildernessMist(bladeCol, vWorld, uCamPos, uOvercast);
          gl_FragColor = vec4(finalCol, 1.0);
        }
      `,
    });

    const grassMesh = new THREE.Mesh(grassGeo, grassMat);
    grassMesh.frustumCulled = false;
    grassMesh.renderOrder = 0;
    this.scene.add(grassMesh);

    // =========================================================================
    // Layer B: 12,000 Stem-Anchored 3D Wild Oat / Foxtail Seed-Head Plumes ("芒穗")
    // =========================================================================
    const plumeCount = 12000;
    const basePlume = createSeedPlumeGeometry();
    const plumeGeo = new THREE.InstancedBufferGeometry();
    plumeGeo.index = basePlume.index;
    plumeGeo.attributes.position = basePlume.attributes.position;
    plumeGeo.attributes.aH = basePlume.attributes.aH;
    plumeGeo.attributes.aPart = basePlume.attributes.aPart;
    plumeGeo.attributes.aSide = basePlume.attributes.aSide;
    plumeGeo.instanceCount = plumeCount;

    const pOffsets = new Float32Array(plumeCount * 4);
    const pTraits = new Float32Array(plumeCount * 4);

    let pPlaced = 0;
    while (pPlaced < plumeCount) {
      const u = Math.pow(rand(), 1.65);
      const z = 1.4 - u * 28.0;
      const halfSpan = 4.6 + Math.max(0, -z) * 0.95;
      const x = (rand() * 2 - 1) * halfSpan;
      const patchDensity = Math.sin(x * 0.62 - z * 0.44 + 0.8) * 0.5 + 0.5;
      if (rand() > 0.30 + patchDensity * 0.70) continue;

      if (z > PORTRAIT_Z - 1.35 && z < PORTRAIT_Z + 0.45 && Math.abs(x - PORTRAIT_X) < 0.92) continue;
      if (z >= PORTRAIT_Z + 0.45 && z < PORTRAIT_Z + 2.2 && Math.abs(x - PORTRAIT_X) < 0.46) continue;

      const y = hillHeight(x, z);
      const height = 0.76 + rand() * 0.42;
      const i4 = pPlaced * 4;
      pOffsets[i4] = x;
      pOffsets[i4 + 1] = y - 0.02;
      pOffsets[i4 + 2] = z;
      pOffsets[i4 + 3] = height;

      pTraits[i4] = (rand() * 2 - 1) * Math.PI;
      pTraits[i4 + 1] = 0.68 + rand() * 0.48;
      pTraits[i4 + 2] = 0.20 + rand() * 0.30;
      pTraits[i4 + 3] = rand();
      pPlaced++;
    }

    plumeGeo.setAttribute(
      "aOffset",
      new THREE.InstancedBufferAttribute(pOffsets, 4),
    );
    plumeGeo.setAttribute(
      "aTrait",
      new THREE.InstancedBufferAttribute(pTraits, 4),
    );

    const plumeMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: grassMat.uniforms,
      vertexShader: /* glsl */ `
        attribute float aH;
        attribute float aPart;
        attribute float aSide;
        attribute vec4 aOffset;
        attribute vec4 aTrait;

        uniform float uTime;
        uniform vec3 uCamPos;
        uniform vec3 uCursorWorld;
        uniform vec2 uCursorVel;
        uniform float uCursorActive;

        varying float vH;
        varying float vPart;
        varying float vSide;
        varying float vTint;
        varying float vGust;
        varying vec3 vWorld;

        ${SHARED_GLSL_WIND}

        void main() {
          vH = aH;
          vPart = aPart;
          vSide = aSide;
          vTint = aTrait.w;

          vec3 basePos = aOffset.xyz;
          float yaw = aTrait.x;

          WindSample w = sampleMeadowWind(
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

          float stalkH = aOffset.w * w.camFade;
          float cy = cos(yaw);
          float sy = sin(yaw);
          vec3 local = position;
          local.y *= stalkH;

          vec3 rotated = vec3(
            local.x * cy - local.z * sy,
            local.y,
            local.x * sy + local.z * cy
          );

          vec2 horizDisp = w.offset * stalkH * 1.06;
          float vertDrop = min(stalkH * 0.52, dot(horizDisp, horizDisp) / max(stalkH * 1.9, 0.2));
          vec3 worldPos = basePos + vec3(rotated.x + horizDisp.x, rotated.y - vertDrop, rotated.z + horizDisp.y);
          vWorld = worldPos;

          gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vH;
        varying float vPart;
        varying float vSide;
        varying float vTint;
        varying float vGust;
        varying vec3 vWorld;

        uniform float uOvercast;
        uniform vec3 uCamPos;

        ${SHARED_GLSL_MIST}

        void main() {
          vec3 stemCol = mix(vec3(0.08, 0.095, 0.068), vec3(0.22, 0.255, 0.175), smoothstep(0.0, 0.8, vH));
          vec3 huskCol = mix(vec3(0.34, 0.37, 0.26), vec3(0.48, 0.50, 0.36), vTint);
          huskCol += vec3(0.11, 0.10, 0.06) * (0.4 + 0.6 * vGust) * (0.5 + 0.5 * vSide) * (1.0 - uOvercast * 0.5);

          vec3 col = vPart > 0.5 ? huskCol : stemCol;
          gl_FragColor = vec4(applyWildernessMist(col, vWorld, uCamPos, uOvercast), 1.0);
        }
      `,
    });

    const plumeMesh = new THREE.Mesh(plumeGeo, plumeMat);
    plumeMesh.frustumCulled = false;
    plumeMesh.renderOrder = 0;
    this.scene.add(plumeMesh);
  }

  /**
   * Loads the Rigged & Animated True 3D Character (`character.glb`) built in Hunyuan3D-2.1 + Blender 5.3:
   * - Real 34k-triangle 3D mesh with 2K 360° Albedo preserving her exact original face, freckles & sea-green eyes
   * - 16-joint glTF skeleton with 'IdleBreeze' + 'TuckHair' Actions driven by THREE.AnimationMixer
   * - Custom 3D Skinned Lushfoil Lighting + Dawn Fresnel Rim-Light + Real-Time 3D Coat Wind + Wilderness Mist
   */
  private buildFullBodyRiggedFigure() {
    const baseGroundY = hillHeight(PORTRAIT_X, PORTRAIT_Z);
    this.portraitGroup.position.set(
      PORTRAIT_X,
      baseGroundY - 0.03,
      PORTRAIT_Z,
    );
    // Subtle natural 3/4 meadow poise (-9 deg) so her 3D sculptural volume reads effortlessly
    this.portraitGroup.rotation.y = -0.16;

    this.portraitHitMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.46, 0.42, 1.74, 12),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    this.portraitHitMesh.position.set(0, 0.86, 0.14);
    this.portraitHitMesh.userData.kind = "portrait";
    this.portraitGroup.add(this.portraitHitMesh);
    this.scene.add(this.portraitGroup);

    if (typeof document !== "undefined") {
      const gltfLoader = new GLTFLoader();
      gltfLoader.load(
        "./assets/wilderness/character.glb?v=fpv4",
        (gltf) => {
          const root = gltf.scene;
          const sharedUniforms = this.sharedUniforms;

          root.traverse((child) => {
            if (!(child instanceof THREE.Mesh)) return;
            child.frustumCulled = false;
            child.renderOrder = 1;

            const origMat = Array.isArray(child.material)
              ? child.material[0]
              : child.material;
            const albedoMap: THREE.Texture | null =
              (origMat && "map" in origMat
                ? (origMat as THREE.MeshStandardMaterial).map
                : null) ?? null;

            if (albedoMap) {
              albedoMap.colorSpace = THREE.NoColorSpace;
              albedoMap.anisotropy = 4;
            }

            const charMat = new THREE.MeshBasicMaterial({
              map: albedoMap,
              toneMapped: false,
            });

            charMat.onBeforeCompile = (shader) => {
              shader.uniforms.uTime = sharedUniforms.uTime;
              shader.uniforms.uOvercast = sharedUniforms.uOvercast;
              shader.uniforms.uCamPos = sharedUniforms.uCamPos;
              shader.uniforms.uBlink = sharedUniforms.uBlink;

              shader.vertexShader = shader.vertexShader
                .replace(
                  "#include <common>",
                  /* glsl */ `
                  #include <common>
                  uniform float uTime;
                  varying vec3 vCharWorldPos;
                  varying vec3 vCharWorldNormal;
                  varying float vLocalHeight;
                  varying vec3 vBindPos;
                  `,
                )
                .replace(
                  "#include <begin_vertex>",
                  /* glsl */ `
                  #include <begin_vertex>
                  vBindPos = position;
                  `,
                )
                .replace(
                  "#include <skinning_vertex>",
                  /* glsl */ `
                  #include <skinning_vertex>
                  vLocalHeight = transformed.y;
                  // Real-time 3D cloth wind billowing along her open celadon coat & linen skirt hem!
                  float coatZone = smoothstep(0.95, 0.24, transformed.y) * smoothstep(0.10, 0.22, transformed.y);
                  float outerEdge = smoothstep(0.05, 0.19, abs(transformed.x));
                  float gust = 0.55 + 0.45 * sin(uTime * 1.48 + 1.2);
                  float clothRipple = sin(transformed.y * 7.5 + transformed.x * 9.0 + uTime * 2.85) * 0.65
                                    + cos(transformed.y * 12.0 - transformed.x * 6.0 + uTime * 3.9) * 0.35;
                  float amp = coatZone * (0.35 + 0.85 * outerEdge) * (0.55 + 0.45 * gust);
                  transformed.x -= (0.45 + 0.55 * sin(uTime * 2.1 + transformed.y * 4.0)) * amp * 0.036;
                  transformed.z += clothRipple * amp * 0.026;

                  vec4 charWp = modelMatrix * vec4(transformed, 1.0);
                  vCharWorldPos = charWp.xyz;
                  #ifdef USE_SKINNING
                    vCharWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
                  #else
                    vCharWorldNormal = normalize(mat3(modelMatrix) * normal);
                  #endif
                  `,
                );

              shader.fragmentShader = shader.fragmentShader
                .replace(
                  "#include <common>",
                  /* glsl */ `
                  #include <common>
                  uniform float uOvercast;
                  uniform vec3 uCamPos;
                  uniform float uBlink;
                  varying vec3 vCharWorldPos;
                  varying vec3 vCharWorldNormal;
                  varying float vLocalHeight;
                  varying vec3 vBindPos;
                  ${SHARED_GLSL_MIST}

                  // Sub-pixel anatomical eyelid blink + living corneal iris catchlight ("眨巴眨巴")!
                  // Uses exact bind-pose coordinates so eyes stay 100% locked when she bows forward & tilts her head!
                  vec3 applyEyeBlinkAndCatchlight(vec3 baseCol, vec3 bindP, float blinkAmt) {
                    if (bindP.z < 0.02 || bindP.y < 1.49 || bindP.y > 1.61 || abs(bindP.x - 0.012) > 0.085) {
                      return baseCol;
                    }
                    float projU = 0.141276 + ((bindP.x + 0.465326) / 0.956340) * 0.716797;
                    float projV = 0.016113 + (bindP.y / 1.680000) * 0.924317;
                    float px = projU * 1536.0;
                    float py = (1.0 - projV) * 2048.0;

                    // Pick closer eye center in 1536x2048 reference space: Right Eye (728.0, 261.0) or Left Eye (806.5, 261.0)
                    float cx = px < 767.25 ? 728.0 : 806.5;
                    float cy = 261.0;
                    float nx = (px - cx) / 20.5;
                    if (abs(nx) > 1.06) return baseCol;

                    float horizMask = smoothstep(1.05, 0.76, abs(nx));
                    float upperOpenY = cy - 8.4 * (1.0 - 0.62 * nx * nx);
                    float lowerOpenY = cy + 6.8 * (1.0 - 0.68 * nx * nx);

                    vec3 col = baseCol;

                    // 1. Living wet sky-catchlight glint on her sea-green irises when eyes are open!
                    float dCatch = length(vec2(px - (cx + 2.3), py - (cy - 2.0)));
                    float catchMask = smoothstep(2.1, 0.45, dCatch) * (1.0 - smoothstep(0.12, 0.42, blinkAmt));
                    col += vec3(0.25, 0.26, 0.27) * catchMask;

                    if (blinkAmt <= 0.002) return col;

                    // 2. Smoothly descending porcelain upper eyelid covering 100% of iris + lower lash at full blink!
                    float lidMarginY = mix(upperOpenY - 1.4, lowerOpenY + 1.8, blinkAmt);

                    if (py >= upperOpenY - 2.8 && py <= lowerOpenY + 3.0) {
                      float coverAlpha = smoothstep(lidMarginY + 1.15, lidMarginY - 1.05, py)
                                       * smoothstep(upperOpenY - 2.8, upperOpenY - 0.3, py)
                                       * horizMask
                                       * smoothstep(0.01, 0.10, blinkAmt);

                      // Warm porcelain upper-eyelid skin matched to her real face skin + subtle 3D dome & crease
                      vec3 lidSkin = vec3(0.735, 0.618, 0.562) * (1.03 - 0.08 * nx * nx);
                      float creaseShadow = 1.0 - 0.12 * exp(-pow((py - upperOpenY) / 2.4, 2.0));
                      lidSkin *= creaseShadow;
                      col = mix(col, lidSkin, coverAlpha);

                      // Expressive curved copper-auburn upper eyelash crescent tracing the moving lid margin!
                      float lashDist = abs(py - lidMarginY);
                      float lashAlpha = exp(-pow(lashDist / 1.55, 2.0))
                                      * horizMask
                                      * smoothstep(0.04, 0.20, blinkAmt) * 0.88;
                      col = mix(col, vec3(0.24, 0.145, 0.10), lashAlpha);
                    }
                    return col;
                  }
                  `,
                )
                .replace(
                  "vec3 outgoingLight = reflectedLight.indirectDiffuse;",
                  /* glsl */ `
                  vec3 N = normalize(vCharWorldNormal);
                  vec3 V = normalize(uCamPos - vCharWorldPos);

                  vec3 animatedAlbedo = applyEyeBlinkAndCatchlight(diffuseColor.rgb, vBindPos, uBlink);

                  // 1. Soft 3D Overcast Sky Hemisphere + Olive-Grass Ground Bounce
                  float hemi = N.y * 0.5 + 0.5;
                  vec3 skyBounce = mix(vec3(0.76, 0.80, 0.79), vec3(0.99, 1.00, 1.00), hemi);

                  // 2. Soft Wrapped Key Light (also gently illuminates her face when bowed forward looking down at you!)
                  vec3 keyDir = normalize(vec3(0.30, 0.36, 0.88));
                  float keyWrap = clamp(dot(N, keyDir) * 0.46 + 0.54, 0.0, 1.0);
                  vec3 litCol = animatedAlbedo * skyBounce * mix(0.86, 1.05, keyWrap);

                  // 3. Crisp Backlit-Only Golden Dawn Rim-Light along her 3D Copper Hair & Backlit Shoulder!
                  vec3 rimSunDir = normalize(vec3(0.52, 0.38, -0.76));
                  float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.2);
                  float sunSide = smoothstep(0.05, 0.65, dot(N, rimSunDir));
                  vec3 dawnRim = vec3(0.22, 0.155, 0.085) * fresnel * sunSide * (1.0 - uOvercast * 0.68);
                  litCol += dawnRim * smoothstep(0.45, 1.25, vLocalHeight);

                  // 4. Grass-Root Ambient Occlusion & Overcast Mood Harmonization
                  litCol *= mix(0.52, 1.0, smoothstep(0.02, 0.40, vLocalHeight));
                  litCol = mix(litCol, litCol * vec3(0.90, 0.94, 0.97), uOvercast * 0.45);

                  // 5. Exact Lushfoil Atmospheric Mist Integration
                  vec3 outgoingLight = applyWildernessMist(litCol, vCharWorldPos, uCamPos, uOvercast);
                  `,
                )
                .replace("#include <colorspace_fragment>", "");
            };

            child.material = charMat;
          });

          this.portraitGroup.add(root);

          // Set up 4-way Skeletal AnimationMixer ('IdleBreeze', 'TuckHair', 'LeanGaze', 'LeanTuckHair')
          const mixer = new THREE.AnimationMixer(root);
          this.characterMixer = mixer;
          const idleClip = THREE.AnimationClip.findByName(
            gltf.animations,
            "IdleBreeze",
          );
          const tuckClip = THREE.AnimationClip.findByName(
            gltf.animations,
            "TuckHair",
          );
          const leanClip = THREE.AnimationClip.findByName(
            gltf.animations,
            "LeanGaze",
          );
          const leanTuckClip = THREE.AnimationClip.findByName(
            gltf.animations,
            "LeanTuckHair",
          );

          if (idleClip) {
            this.idleAction = mixer.clipAction(idleClip);
            this.idleAction.setLoop(THREE.LoopRepeat, Infinity);
            this.idleAction.play();
          }
          if (leanClip) {
            this.leanAction = mixer.clipAction(leanClip);
            this.leanAction.setLoop(THREE.LoopRepeat, Infinity);
            this.leanAction.setEffectiveWeight(0);
            this.leanAction.play();
          }
          if (tuckClip) {
            this.tuckDuration = tuckClip.duration;
            this.tuckAction = mixer.clipAction(tuckClip);
            this.tuckAction.setLoop(THREE.LoopRepeat, Infinity);
            this.tuckAction.paused = true;
            this.tuckAction.setEffectiveWeight(0);
            this.tuckAction.play();
          }
          if (leanTuckClip) {
            this.leanTuckAction = mixer.clipAction(leanTuckClip);
            this.leanTuckAction.setLoop(THREE.LoopRepeat, Infinity);
            this.leanTuckAction.paused = true;
            this.leanTuckAction.setEffectiveWeight(0);
            this.leanTuckAction.play();
          }

          mixer.update(0.016);
          this.onAssetLoaded?.();
        },
      );
    }
  }

  private buildWindParticles() {
    const count = 220;
    const rand = mulberry32(99173);
    const positions = new Float32Array(count * 3);
    const base = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const x = (rand() * 2 - 1) * 15;
      const z = 0.8 - rand() * 28;
      const hAbove = 0.55 + rand() * 2.1;
      const y = hillHeight(x, z) + hAbove;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      base[i * 4] = x;
      base[i * 4 + 1] = hAbove;
      base[i * 4 + 2] = z;
      base[i * 4 + 3] = 0.45 + rand() * 0.85;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uOvercast: this.sharedUniforms.uOvercast,
        uDpr: { value: 1.9 },
      },
      vertexShader: /* glsl */ `
        uniform float uDpr;
        varying float vAlpha;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float dist = -mv.z;
          vAlpha = smoothstep(1.2, 2.8, dist) * (1.0 - smoothstep(16.0, 30.0, dist));
          gl_PointSize = clamp((11.5 / max(dist, 1.0)) * uDpr, 1.5, 5.2);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        uniform float uOvercast;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float mask = smoothstep(1.0, 0.1, d);
          vec3 col = mix(vec3(0.94, 0.86, 0.72), vec3(0.76, 0.79, 0.76), uOvercast);
          gl_FragColor = vec4(col, mask * vAlpha * 0.44);
        }
      `,
    });
    const pts = new THREE.Points(geo, mat);
    pts.renderOrder = 3;
    pts.userData.dprUniform = mat.uniforms.uDpr;
    pts.frustumCulled = false;
    this.scene.add(pts);
    return { geo, base };
  }

  private buildMistBirds(): THREE.BufferGeometry {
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
          gl_FragColor = vec4(vec3(0.40, 0.43, 0.43), 0.52);
        }
      `,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    return geo;
  }

  toggleMood(): boolean {
    this.overcastMode = !this.overcastMode;
    return this.overcastMode;
  }

  toggleApproachHalo(): boolean {
    const approaching = this.targetWalk < 0.65;
    this.targetWalk = approaching ? 1.0 : 0.0;
    if (approaching) {
      this.triggerDoubleBlink(0.45);
    }
    return approaching;
  }

  stepWalk(delta: number): boolean {
    if (delta < 0 && this.targetWalk <= 0.005 && this.walkProgress <= 0.05) {
      return false;
    }
    const prev = this.targetWalk;
    this.targetWalk = THREE.MathUtils.clamp(this.targetWalk + delta, 0, 1);
    if (prev < 0.55 && this.targetWalk >= 0.55) {
      this.triggerDoubleBlink(0.35);
    }
    return true;
  }

  resetWalk() {
    this.walkProgress = 0;
    this.targetWalk = 0;
    this.gestureTimer = 99;
    this.nextAutoGestureIn = 1.1;
    this.wasCloseForBlink = false;
  }

  onPointerMove(ndc: THREE.Vector2): boolean {
    this.raycaster.setFromCamera(ndc, this.camera);
    const o = this.raycaster.ray.origin;
    const d = this.raycaster.ray.direction;
    let hitFound = false;
    if (d.y < 0.16) {
      let tMin = 0.8,
        tMax = 26.0;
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
          THREE.MathUtils.clamp((hitX - this.lastCursorXZ.x) * 2.5, -1.6, 1.6),
          THREE.MathUtils.clamp((hitZ - this.lastCursorXZ.y) * 2.5, -1.6, 1.6),
        );
        this.lastCursorXZ.set(hitX, hitZ);
        this.sharedUniforms.uCursorWorld.value.set(
          hitX,
          hillHeight(hitX, hitZ),
          hitZ,
        );
        this.sharedUniforms.uCursorActive.value = 1;

        // If user stirs wind right beside her in the grass, gently trigger her hair-tuck response!
        if (
          Math.abs(hitX - PORTRAIT_X) < 1.6 &&
          Math.abs(hitZ - PORTRAIT_Z) < 1.8 &&
          this.smoothedCursorVel.lengthSq() > 0.35
        ) {
          this.triggerHairTuck();
        }
      }
    }
    if (!hitFound) {
      this.sharedUniforms.uCursorActive.value = 0;
    }

    const hits = this.raycaster.intersectObject(this.portraitHitMesh);
    this.hoveredInteractive = hits.length > 0;
    return this.hoveredInteractive;
  }

  onPointerLeave() {
    this.sharedUniforms.uCursorActive.value = 0;
    this.hoveredInteractive = false;
  }

  onClick(ndc: THREE.Vector2): boolean {
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObject(this.portraitHitMesh);
    if (!hits.length) return false;
    if (this.targetWalk < 0.7) {
      this.targetWalk = 1.0;
      this.triggerDoubleBlink(0.45);
    } else {
      // In close-up first-person view, clicking her prompts an intimate double-blink & gentle hair-tuck!
      this.triggerDoubleBlink(0.02);
      this.triggerHairTuck();
    }
    return true;
  }

  resize(width: number, height: number, dpr: number) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.dpr = Math.min(dpr, 2.0);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();

    const pw = Math.max(1, Math.floor(this.width * this.dpr));
    const ph = Math.max(1, Math.floor(this.height * this.dpr));

    if (!this.msaaTarget) {
      this.msaaTarget = new THREE.WebGLRenderTarget(pw, ph, {
        samples: this.maxSamples,
        type: THREE.UnsignedByteType,
        depthBuffer: true,
        stencilBuffer: false,
      });
      this.msaaTarget.texture.minFilter = THREE.LinearFilter;
      this.msaaTarget.texture.magFilter = THREE.LinearFilter;
      this.postMaterial.uniforms.tScene.value = this.msaaTarget.texture;
    } else {
      this.msaaTarget.setSize(pw, ph);
    }

    this.postMaterial.uniforms.uTexel.value.set(1 / pw, 1 / ph);
    this.scene.traverse((o) => {
      if (o.userData.dprUniform) o.userData.dprUniform.value = this.dpr;
    });
  }

  get isSettling(): boolean {
    return (
      Math.abs(this.walkProgress - this.targetWalk) > 0.001 ||
      this.gestureTimer < this.tuckDuration + 0.1 ||
      this.blinkTimer < 0.65 ||
      Math.abs(
        this.sharedUniforms.uOvercast.value - (this.overcastMode ? 1 : 0),
      ) > 0.002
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
    this.postMaterial.uniforms.uTime.value = time;
    this.postMaterial.uniforms.uEnterVeil.value = enterVeil;

    const damp = motion ? 1 - Math.exp(-dt * 2.8) : 1;
    this.walkProgress = THREE.MathUtils.lerp(
      this.walkProgress,
      this.targetWalk,
      damp,
    );
    this.sharedUniforms.uOvercast.value = THREE.MathUtils.lerp(
      this.sharedUniforms.uOvercast.value,
      this.overcastMode ? 1 : 0,
      motion ? 1 - Math.exp(-dt * 2.5) : 1,
    );

    const wp = smooth(0, 1, this.walkProgress);
    const leanBlend = smooth(0.10, 0.92, wp);

    // Trigger signature "眨巴眨巴" double-blink right as she leans down to meet your low camera!
    const isCloseNow = wp > 0.62;
    if (isCloseNow && !this.wasCloseForBlink) {
      this.triggerDoubleBlink(0.12);
    }
    this.wasCloseForBlink = isCloseNow;

    // Advance natural single & cute double-blink ("眨巴眨巴") choreography
    if (motion) {
      const blinkSeqDur = this.blinkIsDouble ? 0.84 : 0.38;
      if (this.blinkTimer < blinkSeqDur) {
        this.blinkTimer += dt;
      } else {
        this.nextBlinkIn -= dt;
        if (this.nextBlinkIn <= 0) {
          this.blinkTimer = 0;
          this.blinkCount++;
          // In close-up first-person gaze, she frequently does cute "眨巴眨巴" double-blinks!
          this.blinkIsDouble = isCloseNow
            ? this.blinkCount % 2 === 0
            : this.blinkCount % 3 === 0;
          this.nextBlinkIn = isCloseNow
            ? 1.9 + Math.random() * 0.9
            : 3.0 + Math.random() * 1.2;
        }
      }
      let bVal = singleBlinkPulse(this.blinkTimer, 0.0, 0.36);
      if (this.blinkIsDouble) {
        bVal = Math.max(bVal, singleBlinkPulse(this.blinkTimer, 0.44, 0.38));
      }
      this.sharedUniforms.uBlink.value = bVal;
    } else {
      this.sharedUniforms.uBlink.value = 0.0;
    }

    // Advance 4-way 3D Skeletal AnimationMixer ('IdleBreeze' / 'TuckHair' <-> 'LeanGaze' / 'LeanTuckHair')
    if (motion) {
      if (this.gestureTimer < this.tuckDuration + 0.2) {
        this.gestureTimer += dt;
      } else {
        this.nextAutoGestureIn -= dt;
        if (this.nextAutoGestureIn <= 0) {
          this.triggerHairTuck();
        }
      }
      if (this.characterMixer) {
        const tuckActive =
          this.gestureTimer >= 0 && this.gestureTimer < this.tuckDuration;
        const tuckW = tuckActive
          ? smooth(0.0, 0.55, this.gestureTimer) *
            (1.0 -
              smooth(
                this.tuckDuration - 0.65,
                this.tuckDuration,
                this.gestureTimer,
              ))
          : 0.0;

        const clampedTime = Math.min(
          Math.max(0, this.gestureTimer),
          this.tuckDuration - 0.02,
        );

        if (this.idleAction) {
          this.idleAction.setEffectiveWeight((1.0 - leanBlend) * (1.0 - tuckW));
        }
        if (this.tuckAction) {
          this.tuckAction.time = clampedTime;
          this.tuckAction.setEffectiveWeight((1.0 - leanBlend) * tuckW);
        }
        if (this.leanAction) {
          this.leanAction.setEffectiveWeight(leanBlend * (1.0 - tuckW));
        }
        if (this.leanTuckAction) {
          this.leanTuckAction.time = clampedTime;
          this.leanTuckAction.setEffectiveWeight(leanBlend * tuckW);
        }
        this.characterMixer.update(Math.min(dt, 0.05));
      }
    } else if (this.characterMixer) {
      if (this.idleAction) this.idleAction.setEffectiveWeight(1.0 - leanBlend);
      if (this.leanAction) this.leanAction.setEffectiveWeight(leanBlend);
      if (this.tuckAction) this.tuckAction.setEffectiveWeight(0);
      if (this.leanTuckAction) this.leanTuckAction.setEffectiveWeight(0);
      this.characterMixer.update(0);
    }

    this.smoothedCursorVel.multiplyScalar(Math.exp(-dt * 8.0));
    this.sharedUniforms.uCursorVel.value.copy(this.smoothedCursorVel);

    // =========================================================================
    // First-Person Low-Grass Camera ("靠近的时候镜头低下 + 她低下身子看向镜头的第一人称感觉"):
    // - wp = 0: Nestled in the swaying grass sea (5.35m away, camY = +0.88m)
    // - wp = 1: Camera drops LOW right down inside the swaying grass (1.64m away, camY = +0.57m),
    //   surrounded by peripheral Lushfoil grass & horizon while she crouches/leans down to gaze into your eyes!
    // =========================================================================
    this.portraitGroup.rotation.y = THREE.MathUtils.lerp(-0.14, 0.0, leanBlend);

    const baseDist = THREE.MathUtils.lerp(5.35, 1.54, wp);
    const orbitAngle =
      THREE.MathUtils.clamp(dragYaw, -0.55, 0.55) *
        THREE.MathUtils.lerp(0.85, 0.45, wp) +
      pointer.x * THREE.MathUtils.lerp(0.09, 0.07, wp) +
      (motion ? Math.sin(time * 0.34) * 0.010 : 0);

    const camX = PORTRAIT_X + Math.sin(orbitAngle) * baseDist;
    const camZ = PORTRAIT_Z + Math.cos(orbitAngle) * baseDist;

    const girlGroundY = hillHeight(PORTRAIT_X, PORTRAIT_Z);
    const camGroundY = hillHeight(camX, camZ);
    const camY =
      THREE.MathUtils.lerp(camGroundY + 0.88, girlGroundY + 0.68, wp) +
      pointer.y * THREE.MathUtils.lerp(0.07, 0.035, wp) +
      (motion ? Math.cos(time * 0.42) * 0.007 : 0);

    const targetFov = THREE.MathUtils.lerp(35, 42, wp);
    if (Math.abs(this.camera.fov - targetFov) > 0.02) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }

    this.camera.position.set(camX, camY, camZ);
    this.sharedUniforms.uCamPos.value.copy(this.camera.position);

    const lookX =
      PORTRAIT_X + pointer.x * THREE.MathUtils.lerp(0.24, 0.04, wp);
    const lookY =
      girlGroundY +
      THREE.MathUtils.lerp(1.00, 1.01, wp) +
      pointer.y * THREE.MathUtils.lerp(0.11, 0.045, wp) -
      THREE.MathUtils.clamp(dragPitch, -2.5, 2.5) * 0.08;
    const lookZ = PORTRAIT_Z + leanBlend * 0.38;
    this.camera.lookAt(lookX, lookY, lookZ);
    this.camera.updateMatrixWorld(true);

    if (motion) {
      const posArr = (
        this.seedParticleGeo.attributes.position as THREE.BufferAttribute
      ).array as Float32Array;
      const count = this.seedParticleBase.length / 4;
      for (let i = 0; i < count; i++) {
        const bx = this.seedParticleBase[i * 4];
        const bh = this.seedParticleBase[i * 4 + 1];
        const bz = this.seedParticleBase[i * 4 + 2];
        const spd = this.seedParticleBase[i * 4 + 3];

        let x = ((bx - time * 0.76 * spd + 18) % 36) - 18;
        if (x < -18) x += 36;
        let z = bz + ((time * 0.22 * spd) % 30);
        if (z > 1.2) z -= 30;

        const y =
          hillHeight(x, z) + bh + Math.sin(time * 1.4 + i * 1.7) * 0.14;
        posArr[i * 3] = x;
        posArr[i * 3 + 1] = y;
        posArr[i * 3 + 2] = z;
      }
      this.seedParticleGeo.attributes.position.needsUpdate = true;

      for (let i = 0; i < 5; i++) {
        const t = time * 0.04 + i * 0.42;
        const bx = 24 - ((t * 28) % 52);
        const bz = -38 - Math.sin(i * 2.1 + time * 0.15) * 6;
        const by = 9.0 + i * 0.72 + Math.sin(time * 0.5 + i) * 0.35;
        const wing = Math.sin(time * 4.5 + i * 1.4) * 0.15;
        const off = i * 18;
        this.birdVerts.set(
          [
            bx - 0.25,
            by + wing,
            bz,
            bx,
            by,
            bz + 0.12,
            bx,
            by,
            bz - 0.08,
            bx,
            by,
            bz + 0.12,
            bx + 0.25,
            by + wing,
            bz,
            bx,
            by,
            bz - 0.08,
          ],
          off,
        );
      }
      this.birdGeo.attributes.position.needsUpdate = true;
    }
  }

  render(renderer: THREE.WebGLRenderer) {
    if (!this.msaaTarget) {
      this.resize(this.width, this.height, this.dpr);
    }
    renderer.setRenderTarget(this.msaaTarget!);
    renderer.clear(true, true, false);
    renderer.render(this.scene, this.camera);

    renderer.setRenderTarget(null);
    renderer.render(this.postScene, this.postCamera);
  }

  dispose() {
    this.msaaTarget?.dispose();
    this.characterMixer?.stopAllAction();
    this.postMaterial.dispose();
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
        o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if ("map" in m && m.map instanceof THREE.Texture) m.map.dispose();
          m.dispose();
        }
      }
    });
  }
}
