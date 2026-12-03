import * as THREE from "three";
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
    float camFade = smoothstep(0.65, 1.70, camDistXZ);
    if (camDistXZ < 2.0 && camDistXZ > 0.001) {
      float push = (1.0 - smoothstep(0.4, 2.0, camDistXZ)) * 0.52;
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
 * Computes the organic 3-phase hair-tuck choreography from local gesture timer [0 .. 5.4s]:
 * - tuckLift [0..1]: smooth elbow elevation from collarbone lapel to right temple
 * - strokeSlide [0..1]: gentle downward caress along temple curls while fingertips touch hair
 * - hairGather [0..1]: synchronized inward smoothing & calming of wind-blown temple curls
 */
function evaluateHairTuckGesture(timer: number): {
  lift: number;
  stroke: number;
  gather: number;
} {
  if (timer <= 0 || timer >= 5.4) {
    return { lift: 0, stroke: 0, gather: 0 };
  }
  // Phase 1 (0.0 -> 1.65s): Smooth S-curve lift to temple
  const liftUp = smooth(0.0, 1.65, timer);
  // Phase 3 (3.35 -> 5.40s): Graceful float back down to chest lapel
  const releaseDown = 1.0 - smooth(3.35, 5.4, timer);
  const lift = liftUp * releaseDown;

  // Phase 2 (1.45 -> 3.55s): Fingertips gently stroke downward along the ear/temple
  const stroke = smooth(1.45, 3.25, timer) * (1.0 - smooth(3.45, 5.1, timer));

  // Temple curls gather smoothly behind the ear as fingers brush past, lingering slightly before breeze returns
  const gather = smooth(1.35, 2.55, timer) * (1.0 - smooth(3.85, 5.35, timer));
  return { lift, stroke, gather };
}

/**
 * Full-bleed 100vw x 100vh Authentic Lushfoil Misty Grass Wilderness featuring:
 * - Full-body young woman in a billowing pale ivory & misty-celadon wind-coat/gown
 * - Calibrated 2-joint (elbow + wrist) 2.5D skeletal rig gently tucking her wind-blown hair
 *   behind her temple, synchronized with head micro-tilt & temple-curl response
 * - Large-amplitude 3D cloth-wave billowing on her coat wings, waist ribbon & linen skirt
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
  };

  private portraitGroup = new THREE.Group();
  private portraitMat!: THREE.ShaderMaterial;
  private portraitHitMesh!: THREE.Mesh;
  private portraitTex?: THREE.Texture;
  private portraitDepthTex?: THREE.Texture;
  private armTex?: THREE.Texture;

  private gestureTimer = 4.2; // Starts peaceful, then triggers first natural hair-tuck ~1.4s after entry!
  private nextAutoGestureIn = 1.4;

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
      uCamPos: { value: new THREE.Vector3(0, 1.15, 0.55) },
      uCursorWorld: { value: new THREE.Vector3(0, -99, 99) },
      uCursorVel: { value: new THREE.Vector2(0, 0) },
      uCursorActive: { value: 0 },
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
      this.nextAutoGestureIn = 8.5 + Math.random() * 3.0;
    }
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

      // Keep foreground sightline grass at knee/shin level (0.34m..0.54m) directly in front of her
      // so her billowing pale ivory skirt & celadon wind-coat stand tall and clear while foreground
      // 3D grass naturally veils her lower shins & ankles!
      if (z > PORTRAIT_Z + 0.05 && Math.abs(dxGirl) < 1.25) {
        const corridorMix = 1.0 - Math.min(1.0, Math.abs(dxGirl) / 1.25);
        const shinGrassH = 0.34 + rand() * 0.20;
        height = THREE.MathUtils.lerp(height, shinGrassH, corridorMix * 0.92);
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

      if (z > PORTRAIT_Z - 1.35 && Math.abs(x - PORTRAIT_X) < 1.15) continue;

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
   * Builds the Full-Body 2.5D Skinned Figure in Flowing Pale Ivory & Misty-Celadon Gown:
   * - Generous real-time 3D cloth-wave billowing on her waist-sash, coat wings & skirt hem
   * - Sub-pixel calibrated 2-joint (elbow + wrist) forearm & hand layer gently lifting from
   *   her chest lapel to brush back her wind-blown temple curls with synchronized head/hair response!
   */
  private buildFullBodyRiggedFigure() {
    const baseGroundY = hillHeight(PORTRAIT_X, PORTRAIT_Z);
    const meshH = 1.94;
    const meshW = meshH * (1152 / 2048); // exact 9:16 aspect ratio (1.091m x 1.94m)
    this.portraitGroup.position.set(
      PORTRAIT_X,
      baseGroundY + meshH * 0.5 + 0.04,
      PORTRAIT_Z,
    );

    const placeholderRGBA = new THREE.DataTexture(
      new Uint8Array([0, 0, 0, 0]),
      1,
      1,
    );
    placeholderRGBA.needsUpdate = true;
    const placeholderDepth = new THREE.DataTexture(
      new Uint8Array([0, 0, 0, 255]),
      1,
      1,
    );
    placeholderDepth.needsUpdate = true;

    if (typeof document !== "undefined") {
      const loader = new THREE.TextureLoader();
      let loadedCount = 0;
      const markReady = () => {
        loadedCount++;
        if (loadedCount >= 2) {
          this.portraitMat.uniforms.uLoaded.value = 1;
        }
        this.onAssetLoaded?.();
      };

      this.portraitTex = loader.load(
        "./assets/wilderness/portrait-rgba.webp",
        markReady,
      );
      this.portraitTex.colorSpace = THREE.NoColorSpace;
      this.portraitTex.minFilter = THREE.LinearFilter;
      this.portraitTex.magFilter = THREE.LinearFilter;
      this.portraitTex.generateMipmaps = false;

      this.armTex = loader.load(
        "./assets/wilderness/arm-rgba.webp",
        markReady,
      );
      this.armTex.colorSpace = THREE.NoColorSpace;
      this.armTex.minFilter = THREE.LinearFilter;
      this.armTex.magFilter = THREE.LinearFilter;
      this.armTex.generateMipmaps = false;

      this.portraitDepthTex = loader.load(
        "./assets/wilderness/portrait-depth.webp",
        () => this.onAssetLoaded?.(),
      );
      this.portraitDepthTex.colorSpace = THREE.NoColorSpace;
      this.portraitDepthTex.minFilter = THREE.LinearFilter;
      this.portraitDepthTex.magFilter = THREE.LinearFilter;
      this.portraitDepthTex.generateMipmaps = false;
    }

    const reliefGeo = new THREE.PlaneGeometry(meshW, meshH, 96, 160);

    this.portraitMat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      uniforms: {
        tPortrait: { value: this.portraitTex ?? placeholderRGBA },
        tArm: { value: this.armTex ?? placeholderRGBA },
        tDepth: { value: this.portraitDepthTex ?? placeholderDepth },
        uLoaded: { value: 0 },
        uTime: this.sharedUniforms.uTime,
        uOvercast: this.sharedUniforms.uOvercast,
        uTuckLift: { value: 0 },
        uTuckStroke: { value: 0 },
        uHairGather: { value: 0 },
      },
      vertexShader: /* glsl */ `
        uniform sampler2D tDepth;
        uniform float uTime;
        uniform float uTuckLift;
        varying vec2 vUv;
        varying float vClothWave;

        void main() {
          vUv = uv;
          float topY = 1.0 - uv.y; // 0 = crown/top, 1 = mid-calf hem
          float d = texture2D(tDepth, uv).r;
          vec3 p = position;

          // 2.5D cylindrical & facial relief
          p.z += d * 0.11;

          // Subtle tender head/upper-body lean toward her hand when tucking hair!
          float upperLean = smoothstep(0.46, 0.12, topY) * uTuckLift;
          p.x -= upperLean * 0.014;
          p.y += sin(uTime * 1.35) * 0.003 * smoothstep(0.85, 0.25, topY);

          // Large-amplitude 3D wind-billowing across her flowing celadon coat wings, waist ribbon & skirt!
          float skirtZone = smoothstep(0.40, 0.92, topY);
          float wingSpread = smoothstep(0.10, 0.44, abs(uv.x - 0.54));
          float billowAmp = skirtZone * (0.42 + 0.85 * wingSpread);

          float gust = 0.55 + 0.45 * sin(uTime * 1.48 + 1.2);
          float wave1 = sin(uv.x * 9.5 + topY * 7.0 + uTime * 2.65);
          float wave2 = cos(uv.x * 16.0 - topY * 11.0 + uTime * 3.9);
          float clothWave = (wave1 * 0.68 + wave2 * 0.32) * billowAmp * (0.55 + 0.45 * gust);
          vClothWave = clothWave;

          // Real 3D Z-billow & leftward wind surge on gown hem and flying sash!
          p.z += clothWave * 0.075;
          p.x -= (0.5 + 0.5 * wave1) * billowAmp * 0.032 * (0.5 + 0.5 * gust);

          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        varying float vClothWave;
        uniform sampler2D tPortrait;
        uniform sampler2D tArm;
        uniform float uLoaded;
        uniform float uTime;
        uniform float uOvercast;
        uniform float uTuckLift;
        uniform float uTuckStroke;
        uniform float uHairGather;

        // Sample the 2-joint (shoulder-gliding elbow + wrist) articulated forearm & hand in calibrated body pixel space.
        // Returns vec4(armRGB, armAlpha) and writes cuffShadowMask (zero shadow at feathered elbow!).
        vec4 sampleArticulatedArm(vec2 topUv, float lift, float stroke, float breath, out float cuffShadowMask) {
          vec2 bodyPx = topUv * vec2(1152.0, 2048.0);
          // Anatomically accurate shoulder-assisted elbow glide along her real right upper-arm celadon sleeve:
          // Rest (0.382, 0.432) -> Temple hair-tuck (0.380, 0.365), staying 100% on her slate-celadon coat sleeve!
          float p0x = mix(0.382, 0.380, lift) * 1152.0;
          float p0y = (mix(0.432, 0.365, lift) + stroke * 0.012) * 2048.0 + breath * 8.0;
          vec2 p0 = vec2(p0x, p0y);
          vec2 a0 = vec2(0.255 * 720.0, 0.805 * 960.0);
          float scale = 0.55;

          // Elbow rotation: +15.0 deg (poised softly at chest lapel) -> -16.5 deg (lifting fingertips into temple curls!)
          float elbowDeg = mix(15.0, -16.5, lift) + stroke * 2.5 + sin(uTime * 1.7) * 0.50 * (1.0 - lift * 0.5);
          float rad = radians(elbowDeg);
          float c = cos(rad);
          float s = sin(rad);

          vec2 d = (bodyPx - p0) / scale;
          float u = a0.x + d.x * c + d.y * s;
          float v = a0.y - d.x * s + d.y * c;

          // Wrist joint flex: relaxed +15 deg at chest -> gentle -12.5 deg curving fingertips into right-temple curls + stroke caress!
          float wristY = 0.40 * 960.0;
          float wristX = 0.47 * 720.0;
          float aboveWrist = clamp((wristY - v) / (0.28 * 960.0), 0.0, 1.0);
          float wristDeg = (mix(15.0, -12.5, lift) + stroke * 5.0) * aboveWrist;
          float wr = radians(wristDeg);
          float cw = cos(wr);
          float sw = sin(wr);
          vec2 duv = vec2(u - wristX, v - wristY);
          u = wristX + duv.x * cw + duv.y * sw;
          v = wristY - duv.x * sw + duv.y * cw;

          if (u < 1.0 || u > 719.0 || v < 1.0 || v > 959.0) {
            cuffShadowMask = 0.0;
            return vec4(0.0);
          }
          vec2 armUv = vec2(u / 720.0, 1.0 - v / 960.0);
          vec4 armSample = texture2D(tArm, armUv);
          // Discard 1/255 guard-ring texels used solely to protect LinearFilter from black border bleed
          if (armSample.a < 0.012) {
            cuffShadowMask = 0.0;
            return vec4(0.0);
          }
          // Only hand & cuff (v < 0.56 * 960) cast a soft contact shadow onto lapel; feathered elbow casts ZERO shadow!
          cuffShadowMask = armSample.a * (1.0 - smoothstep(0.42 * 960.0, 0.56 * 960.0, v));
          return armSample;
        }

        void main() {
          if (uLoaded < 0.5) discard;

          vec2 topUv = vec2(vUv.x, 1.0 - vUv.y); // (0,0) = top-left, (1,1) = bottom-right
          float gust = 0.55 + 0.45 * sin(uTime * 1.48 + 1.2);

          // 1. Protect her face oval & resting left hand while animating:
          //    a) Wind-blown copper curls + synchronized inward hair-gather when brushed by her fingers!
          //    b) Dramatic billowing ripples across her flying left waist-ribbon & flowing celadon-ivory gown!
          vec2 faceOval = (topUv - vec2(0.528, 0.175)) / vec2(0.075, 0.062);
          float outsideFace = smoothstep(0.88, 1.35, length(faceOval));
          vec2 leftHandBox = (topUv - vec2(0.59, 0.635)) / vec2(0.055, 0.055);
          float outsideLeftHand = smoothstep(0.75, 1.25, length(leftHandBox));

          // Hair breeze & fingertip hair-tuck gather on viewer's left temple curls (topUv.x < 0.49, topUv.y < 0.28)
          float hairMask = outsideFace * (1.0 - smoothstep(0.24, 0.30, topUv.y));
          float leftTempleMask = hairMask * (1.0 - smoothstep(0.43, 0.51, topUv.x));
          // Calm flutter while her fingers hold/smooth the temple curls, and draw curls gently inward toward her ear!
          float calmFactor = 1.0 - uHairGather * 0.68 * leftTempleMask;
          float hairWaveX = (sin(topUv.y * 42.0 - uTime * 3.1) * 0.0042 + sin(topUv.y * 78.0 - uTime * 4.8) * 0.0018) * hairMask * calmFactor * (0.5 + 0.5 * gust);
          float hairWaveY = cos(topUv.x * 28.0 + uTime * 2.5) * 0.0022 * hairMask * calmFactor;
          // Inward tuck gather (-uv offset samples from further left -> draws temple curls +X inward behind her ear!)
          float tuckGatherX = -leftTempleMask * uHairGather * 0.0175;
          float tuckGatherY = -leftTempleMask * uTuckStroke * 0.0060;

          // Large-amplitude wind ripple on her flying celadon waist-sash & wide flaring coat/skirt!
          float sashZone = (1.0 - smoothstep(0.36, 0.48, topUv.x)) * smoothstep(0.42, 0.50, topUv.y) * (1.0 - smoothstep(0.60, 0.68, topUv.y));
          float gownHemZone = smoothstep(0.46, 0.92, topUv.y) * outsideLeftHand * (0.35 + 0.85 * smoothstep(0.06, 0.32, abs(topUv.x - 0.54)));
          float fabricAmp = max(sashZone * 1.35, gownHemZone);

          float clothUvX = sin(topUv.y * 19.0 + topUv.x * 11.0 + uTime * 3.2) * 0.0135 * fabricAmp * (0.55 + 0.45 * gust);
          float clothUvY = cos(topUv.x * 15.0 - topUv.y * 12.0 + uTime * 2.7) * 0.0075 * fabricAmp * (0.55 + 0.45 * gust);

          vec2 bodyTopUv = clamp(
            topUv + vec2(hairWaveX + tuckGatherX + clothUvX, hairWaveY + tuckGatherY + clothUvY),
            vec2(0.002),
            vec2(0.998)
          );
          vec4 bodyTex = texture2D(tPortrait, vec2(bodyTopUv.x, 1.0 - bodyTopUv.y));
          if (bodyTex.a < 0.012) {
            bodyTex = vec4(0.0);
          }

          // 2. Sample the articulated hair-tucking right forearm & hand (+ soft cuff-only contact shadow on coat!)
          float breath = sin(uTime * 1.35) * 0.35;
          float dummyMask = 0.0;
          float shadowMask1 = 0.0;
          float shadowMask2 = 0.0;
          vec4 armTex = sampleArticulatedArm(topUv, uTuckLift, uTuckStroke, breath, dummyMask);
          sampleArticulatedArm(topUv - vec2(0.006, 0.007), uTuckLift, uTuckStroke, breath, shadowMask1);
          sampleArticulatedArm(topUv - vec2(0.011, 0.013), uTuckLift, uTuckStroke, breath, shadowMask2);
          float softShadow = (shadowMask1 + shadowMask2) * 0.5;

          float outAlpha = armTex.a + bodyTex.a * (1.0 - armTex.a);
          if (outAlpha < 0.018) discard;

          // Apply subtle cloth-wave light/shadow shimmer + soft hand/cuff contact shadow onto body
          vec3 bodyCol = bodyTex.rgb * (1.0 + vClothWave * 0.22);
          bodyCol *= 1.0 - softShadow * 0.11 * bodyTex.a;

          // Golden sunlight catch along tucked temple hair when her fingers brush past!
          bodyCol += vec3(0.055, 0.036, 0.012) * leftTempleMask * uHairGather;

          // Exact Porter-Duff "arm OVER body" straight-alpha composite (zero edge darkening on wisps!)
          vec3 premulFig = armTex.rgb * armTex.a + bodyCol * bodyTex.a * (1.0 - armTex.a);
          vec3 combined = premulFig / max(outAlpha, 0.0001);

          // Harmonize subtly in deep overcast mode & ground grass root shadow at calves
          combined = mix(combined, combined * vec3(0.90, 0.94, 0.97), uOvercast * 0.52);
          float calfShadow = mix(0.72, 1.0, smoothstep(0.02, 0.18, vUv.y));
          combined *= calfShadow;

          gl_FragColor = vec4(combined, outAlpha);
        }
      `,
    });

    const portraitMesh = new THREE.Mesh(reliefGeo, this.portraitMat);
    portraitMesh.renderOrder = 2;
    this.portraitGroup.add(portraitMesh);

    this.portraitHitMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.95, 1.85),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    this.portraitHitMesh.userData.kind = "portrait";
    this.portraitGroup.add(this.portraitHitMesh);

    this.scene.add(this.portraitGroup);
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
    if (approaching) this.triggerHairTuck();
    return approaching;
  }

  stepWalk(delta: number): boolean {
    if (delta < 0 && this.targetWalk <= 0.005 && this.walkProgress <= 0.05) {
      return false;
    }
    const prev = this.targetWalk;
    this.targetWalk = THREE.MathUtils.clamp(this.targetWalk + delta, 0, 1);
    if (prev < 0.45 && this.targetWalk >= 0.45) {
      this.triggerHairTuck();
    }
    return true;
  }

  resetWalk() {
    this.walkProgress = 0;
    this.targetWalk = 0;
    this.gestureTimer = 99;
    this.nextAutoGestureIn = 1.1;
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
    this.triggerHairTuck();
    this.targetWalk = this.targetWalk < 0.7 ? 1.0 : 0.0;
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
      this.gestureTimer < 5.45 ||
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

    const damp = motion ? 1 - Math.exp(-dt * 3.2) : 1;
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

    // Advance natural hair-tuck choreography
    if (motion) {
      if (this.gestureTimer < 6.0) {
        this.gestureTimer += dt;
      } else {
        this.nextAutoGestureIn -= dt;
        if (this.nextAutoGestureIn <= 0) {
          this.triggerHairTuck();
        }
      }
      const g = evaluateHairTuckGesture(this.gestureTimer);
      this.portraitMat.uniforms.uTuckLift.value = g.lift;
      this.portraitMat.uniforms.uTuckStroke.value = g.stroke;
      this.portraitMat.uniforms.uHairGather.value = g.gather;
    } else {
      this.portraitMat.uniforms.uTuckLift.value = 0.85;
      this.portraitMat.uniforms.uTuckStroke.value = 0.3;
      this.portraitMat.uniforms.uHairGather.value = 0.85;
    }

    this.smoothedCursorVel.multiplyScalar(Math.exp(-dt * 8.0));
    this.sharedUniforms.uCursorVel.value.copy(this.smoothedCursorVel);

    // =========================================================================
    // Camera Glide:
    // - walkProgress = 0: Full-Body Meadow Vista (z = +0.55, 5.75m away, framing
    //   her entire billowing celadon gown from sunlit crown to grass-veiled calves)
    // - walkProgress = 1: Half-Body Intimate Close-Up (z = -2.85, 2.35m away,
    //   watching her delicate fingertips brush her sunlit temple curls up close!)
    // =========================================================================
    const wp = smooth(0, 1, this.walkProgress);
    const camZ = THREE.MathUtils.lerp(0.55, -2.85, wp);
    const lateralArc =
      (pointer.x * 0.28 + THREE.MathUtils.clamp(dragYaw, -0.22, 0.22) * 1.4) *
      THREE.MathUtils.lerp(1.0, 0.52, wp);
    const camX = lateralArc + (motion ? Math.sin(time * 0.34) * 0.025 : 0);

    const girlGroundY = hillHeight(PORTRAIT_X, PORTRAIT_Z);
    const camGroundY = hillHeight(camX, camZ);
    const camY =
      THREE.MathUtils.lerp(camGroundY + 1.05, girlGroundY + 1.42, wp) +
      pointer.y * 0.08 +
      (motion ? Math.cos(time * 0.29) * 0.01 : 0);

    const targetFov = THREE.MathUtils.lerp(35, 36.5, wp);
    if (Math.abs(this.camera.fov - targetFov) > 0.02) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }

    this.camera.position.set(camX, camY, camZ);
    this.sharedUniforms.uCamPos.value.copy(this.camera.position);

    this.portraitGroup.rotation.y = THREE.MathUtils.clamp(
      (camX - PORTRAIT_X) * 0.08,
      -0.12,
      0.12,
    );

    const lookX =
      THREE.MathUtils.lerp(0.02, 0.0, wp) +
      pointer.x * THREE.MathUtils.lerp(0.42, 0.12, wp);
    const lookY =
      girlGroundY +
      THREE.MathUtils.lerp(1.06, 1.42, wp) +
      pointer.y * 0.14 -
      THREE.MathUtils.clamp(dragPitch, -2.5, 2.5) * 0.11;
    this.camera.lookAt(lookX, lookY, PORTRAIT_Z);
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
    this.portraitTex?.dispose();
    this.armTex?.dispose();
    this.portraitDepthTex?.dispose();
    this.postMaterial.dispose();
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
        o.geometry.dispose();
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
        else o.material.dispose();
      }
    });
  }
}
