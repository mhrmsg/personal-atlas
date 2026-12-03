import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { smooth } from "./motion";

/** Deterministic PRNG so the meadow flora and landmarks settle identically every visit. */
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

/** Gentle S-curve hidden footpath winding up the misty meadow. */
export function trailCenterX(z: number): number {
  return Math.sin(z * 0.11 + 0.35) * 1.15 - 0.35;
}

/** Shared rolling alpine hillside elevation matching the Lushfoil diagonal ridge silhouette. */
export function hillHeight(x: number, z: number): number {
  const mainSlope = -z * 0.064;
  const rightRise = x * 0.036;
  const undulation =
    Math.sin(x * 0.085 + z * 0.065) * 0.34 +
    Math.cos(x * 0.16 - z * 0.11) * 0.14 +
    Math.sin(z * 0.21) * 0.06;
  return mainSlope + rightRise + undulation;
}

/** Five delicate wrought-bronze reed-dew lanterns peeking softly among the swaying grass crests. */
const LANTERN_COORDS: ReadonlyArray<[number, number, number]> = [
  [1.38, -5.2, 0.88],
  [-1.52, -9.8, 0.92],
  [1.18, -15.4, 0.90],
  [-1.28, -21.8, 0.95],
  [0.58, -28.5, 0.98],
];

const SHARED_GLSL_MIST = /* glsl */ `
  vec3 computeSkyMistColor(vec3 viewDir, float sunbreak) {
    float h = clamp(viewDir.y * 2.2 + 0.08, 0.0, 1.0);
    // Calibrated Lushfoil overcast silver-slate mist (#94999b -> #8e9395)
    vec3 overcastHorizon = vec3(0.584, 0.604, 0.608);
    vec3 overcastZenith  = vec3(0.542, 0.562, 0.570);
    vec3 overcast = mix(overcastHorizon, overcastZenith, smoothstep(0.0, 0.85, h));

    // Optional clearing sunbreak ("霁光") warm alpine mist
    vec3 sunDir = normalize(vec3(-0.12, 0.20, -0.97));
    float sunGlow = pow(max(0.0, dot(viewDir, sunDir)), 5.0);
    vec3 clearHorizon = vec3(0.695, 0.685, 0.635) + vec3(0.18, 0.13, 0.06) * sunGlow;
    vec3 clearZenith  = vec3(0.49, 0.55, 0.59);
    vec3 clearing = mix(clearHorizon, clearZenith, smoothstep(0.0, 0.9, h));

    return mix(overcast, clearing, sunbreak);
  }

  vec3 applyWildernessMist(vec3 col, vec3 worldPos, vec3 camPos, float sunbreak) {
    vec3 toFrag = worldPos - camPos;
    float dist = length(toFrag);
    vec3 viewDir = toFrag / max(dist, 0.0001);
    vec3 mistCol = computeSkyMistColor(viewDir, sunbreak);
    float fogFactor = 1.0 - exp(-pow(dist * 0.038, 1.52));
    float valleyMist = smoothstep(4.5, 24.0, dist) * 0.09;
    return mix(col, mistCol, clamp(fogFactor + valleyMist, 0.0, 0.975));
  }
`;

/**
 * Ultra-fast analytical 3-swell harmonic meadow wind + camera personal bubble
 * (zero per-vertex hash loops -> 60fps locked, silky arcs, zero camera lens clipping).
 */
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
    vec2 windDir = normalize(vec2(0.84, 0.34));
    vec2 crossDir = vec2(-windDir.y, windDir.x);

    // 3 superposed traveling harmonic swell waves across the hillside
    float proj1 = dot(worldXZ, windDir) * 0.26 - time * 1.45;
    float proj2 = dot(worldXZ, vec2(0.62, -0.78)) * 0.34 - time * 1.05;
    float proj3 = dot(worldXZ, vec2(0.95, 0.12)) * 0.68 - time * 2.35;

    float swell = sin(proj1) * 0.50 + sin(proj2 + sin(proj1 * 0.7)) * 0.32 + sin(proj3) * 0.18;
    float gust = smoothstep(-0.35, 0.75, swell);

    float phase = yaw * 3.7 + worldXZ.x * 1.9 + worldXZ.y * 1.4;
    float flutter = sin(time * 3.8 + phase) * 0.042 * (0.35 + gust * 0.65);

    // Organic 360-degree natural stalk splay so blades crisscross like a wild meadow
    // instead of combing into parallel lines, while gusts sweep them together!
    vec2 stalkDir = vec2(cos(yaw), sin(yaw));
    float bendCurve = pow(hNorm, 1.68);
    float gustPush = (0.10 + gust * 0.44 + flutter) / max(stiffness, 0.6);

    vec2 disp = stalkDir * (naturalLean * 0.68 * bendCurve)
              + windDir * ((naturalLean * 0.32 + gustPush) * bendCurve)
              + crossDir * (cos(time * 1.7 + phase) * 0.035 * bendCurve);

    // Camera Personal Bubble: gently part and duck stalks right in front of the lens
    // so NO giant close-up blade ever cuts across the upper sky!
    vec2 fromCam = worldXZ - camPos.xz;
    float camDistXZ = length(fromCam);
    float camFade = smoothstep(0.68, 1.75, camDistXZ);
    if (camDistXZ < 2.1 && camDistXZ > 0.001) {
      float push = (1.0 - smoothstep(0.4, 2.1, camDistXZ)) * 0.55;
      disp += (fromCam / camDistXZ) * push * pow(hNorm, 1.2);
    }

    // Interactive cursor parting ("移鼠拨草")
    if (cursorActive > 0.001) {
      vec2 away = worldXZ - cursorWorld.xz;
      float d = length(away);
      float radius = 2.65;
      if (d < radius) {
        float falloff = pow(1.0 - d / radius, 1.8) * cursorActive;
        vec2 pushDir = d > 0.001 ? away / d : windDir;
        disp += (pushDir * 0.75 + cursorVel * 0.42) * (falloff * 0.65 * pow(hNorm, 1.3));
      }
    }

    WindSample res;
    res.offset = disp;
    res.gust = gust;
    res.camFade = camFade;
    return res;
  }
`;

/** Builds a smooth 7-segment curved wild grass leaf blade (15 verts, 13 tris) with zero sharp kinks. */
function createGrassBladeGeometry(): THREE.BufferGeometry {
  const segs = 7;
  const positions: number[] = [];
  const sideAttr: number[] = [];
  const hAttr: number[] = [];
  const indices: number[] = [];

  const baseHalfW = 0.0155; // realistic 3.1cm lush wild grass leaf ribbon at base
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
  // Smoothly tapered tip
  positions.push(0, 1.0, 0.058);
  sideAttr.push(0);
  hAttr.push(1.0);

  for (let i = 0; i < segs - 1; i++) {
    const b = i * 2;
    indices.push(b, b + 1, b + 2);
    indices.push(b + 1, b + 3, b + 2);
  }
  const lastRow = (segs - 1) * 2;
  const tipIdx = segs * 2;
  indices.push(lastRow, lastRow + 1, tipIdx);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("aSide", new THREE.Float32BufferAttribute(sideAttr, 1));
  geo.setAttribute("aH", new THREE.Float32BufferAttribute(hAttr, 1));
  geo.setIndex(indices);
  return geo;
}

/** Builds a delicate 3D wild oat / foxtail seed-head panicle ("芒穗", 6 husks on a slender stem). */
function createSeedPlumeGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const hAttr: number[] = [];
  const partAttr: number[] = [];
  const sideAttr: number[] = [];
  const indices: number[] = [];

  const stemSegs = 5;
  const stemHalfW = 0.0042;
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
    const splay = (0.011 + (1.0 - Math.abs(u - 0.45)) * 0.012) * (1.0 - u * 0.25);
    const dx = Math.cos(angle) * splay;
    const dz = Math.sin(angle) * splay;
    const len = 0.034 * (1.0 - u * 0.2);
    const hw = 0.0068 * (1.0 - u * 0.15);

    const px = -Math.sin(angle) * hw;
    const pz = Math.cos(angle) * hw;

    // Anchor husk base directly on stem spine so florets never look detached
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
 * Builds a sleek, curved wrought-bronze Reed-Dew Lantern ("流萤风灯"):
 * a slender organic arched bronze stem cradling a smooth 24-segment glowing amber dewdrop orb,
 * nestled gracefully *inside* the swaying grass (zero blocky low-poly stone facets!).
 */
function createReedLanternGeometries(height: number): {
  stem: THREE.BufferGeometry;
  orb: THREE.BufferGeometry;
} {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.08, 0),
    new THREE.Vector3(0.02, height * 0.45, 0.01),
    new THREE.Vector3(0.08, height * 0.88, 0.04),
    new THREE.Vector3(0.16, height * 1.02, 0.07),
    new THREE.Vector3(0.21, height * 0.95, 0.09),
  ]);
  const tube = new THREE.TubeGeometry(curve, 20, 0.0085, 8, false);
  const cap = new THREE.ConeGeometry(0.038, 0.026, 16);
  cap.translate(0.21, height * 0.935, 0.09);

  const stem = mergeGeometries([tube.toNonIndexed(), cap.toNonIndexed()], false);
  stem.computeVertexNormals();
  tube.dispose();
  cap.dispose();

  const orb = new THREE.SphereGeometry(0.034, 20, 16);
  orb.scale(0.88, 1.25, 0.88);
  orb.translate(0.21, height * 0.89, 0.09);
  return { stem, orb };
}

/**
 * Full-bleed 100vw x 100vh Pure Real-Time 3D WebGL Lushfoil Misty Grass Wilderness
 * ("山海旷野") — locked 60fps, 4x MSAA native Retina clarity, interactive grass parting,
 * nestled wrought-bronze reed-dew lanterns, and a distant eroded Celestial Ring in the fog.
 */
export class WildernessStage {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.25, 130);

  private msaaTarget?: THREE.WebGLRenderTarget;
  private postScene = new THREE.Scene();
  private postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private postMaterial: THREE.ShaderMaterial;

  private sharedUniforms: {
    uTime: { value: number };
    uSunbreak: { value: number };
    uCamPos: { value: THREE.Vector3 };
    uCursorWorld: { value: THREE.Vector3 };
    uCursorVel: { value: THREE.Vector2 };
    uCursorActive: { value: number };
    uLanterns: { value: THREE.Vector4[] };
  };

  private lanternLightCenters: THREE.Vector3[] = [];
  private lanternHitMeshes: THREE.Mesh[] = [];
  private lanternOrbs: THREE.Mesh[] = [];
  private lanternHalos: THREE.Mesh[] = [];
  private lanternBoost = [0, 0, 0, 0, 0];

  private ringGroup = new THREE.Group();
  private ringHitMesh: THREE.Mesh;
  private ringBoost = 0;

  private seedParticleGeo: THREE.BufferGeometry;
  private seedParticleBase: Float32Array;
  private birdGeo: THREE.BufferGeometry;
  private birdVerts = new Float32Array(5 * 18);

  private raycaster = new THREE.Raycaster();
  private lastCursorXZ = new THREE.Vector2();
  private smoothedCursorVel = new THREE.Vector2();

  walkProgress = 0;
  targetWalk = 0;
  sunbreakMode = false;
  hoveredInteractive = false;

  private width = 1440;
  private height = 900;
  private dpr = 1.75;
  private maxSamples = 4;

  constructor(maxSamples = 4) {
    this.maxSamples = Math.min(4, Math.max(0, maxSamples));

    this.lanternLightCenters = LANTERN_COORDS.map(([lx, lz, lh]) => {
      const ly = hillHeight(lx, lz);
      return new THREE.Vector3(lx + 0.21, ly + lh * 0.89, lz + 0.09);
    });

    this.sharedUniforms = {
      uTime: { value: 0 },
      uSunbreak: { value: 0 },
      uCamPos: { value: new THREE.Vector3(0, 0.85, 0) },
      uCursorWorld: { value: new THREE.Vector3(0, -99, 99) },
      uCursorVel: { value: new THREE.Vector2(0, 0) },
      uCursorActive: { value: 0 },
      uLanterns: {
        value: this.lanternLightCenters.map(
          (p) => new THREE.Vector4(p.x, p.y, p.z, 1.0),
        ),
      },
    };

    this.buildSkyAndRidges();
    this.buildHillsideGround();
    this.ringHitMesh = this.buildDistantCelestialAstrolabe();
    this.buildReedDewLanterns();
    this.buildMeadowFlora();

    const { geo: pGeo, base: pBase } = this.buildWindParticles();
    this.seedParticleGeo = pGeo;
    this.seedParticleBase = pBase;
    this.birdGeo = this.buildMistBirds();

    // Fast RGBA8 4x MSAA Resolve + Contrast-Adaptive Sharpening + 35mm Film Grain
    this.postMaterial = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tScene: { value: null },
        uTexel: { value: new THREE.Vector2(1 / 1920, 1 / 1080) },
        uTime: { value: 0 },
        uEnterVeil: { value: 0 },
        uSunbreak: { value: 0 },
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
        uniform float uSunbreak;

        float hash12(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * 0.1031);
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.x + p3.y) * p3.z);
        }

        void main() {
          // 5-tap Contrast-Adaptive Sharpening (CAS) for razor-sharp 4K grass blades
          vec3 c = texture2D(tScene, vUv).rgb;
          vec3 n = texture2D(tScene, vUv + vec2(0.0, uTexel.y)).rgb;
          vec3 s = texture2D(tScene, vUv - vec2(0.0, uTexel.y)).rgb;
          vec3 e = texture2D(tScene, vUv + vec2(uTexel.x, 0.0)).rgb;
          vec3 w = texture2D(tScene, vUv - vec2(uTexel.x, 0.0)).rgb;

          vec3 minRGB = min(min(min(n, s), min(e, w)), c);
          vec3 maxRGB = max(max(max(n, s), max(e, w)), c);
          vec3 amp = clamp(min(minRGB, 1.0 - maxRGB) / max(maxRGB, vec3(0.0001)), 0.0, 1.0);
          vec3 weight = -sqrt(amp) * 0.12;
          vec3 graded = clamp((c + (n + s + e + w) * weight) / (1.0 + 4.0 * weight), 0.0, 1.0);

          // Lushfoil photographic optical lens vignette & deep foreground root framing
          vec2 centered = vUv - vec2(0.5, 0.56);
          float vig = 1.0 - dot(centered * vec2(0.82, 0.92), centered * vec2(0.82, 0.92)) * 0.34;
          float bottomShade = mix(0.78, 1.0, smoothstep(0.0, 0.30, vUv.y));
          graded *= vig * bottomShade;

          // Subtle 35mm photographic grain (eliminates sky fog banding completely)
          float grain = hash12(gl_FragCoord.xy + fract(uTime * 7.13) * 193.0) - 0.5;
          graded += grain * 0.012;

          // Cross-realm mist curtain when flipping between City and Wilderness
          if (uEnterVeil > 0.001) {
            vec3 mistCurtain = mix(vec3(0.66, 0.68, 0.68), vec3(0.78, 0.76, 0.70), uSunbreak);
            graded = mix(graded, mistCurtain, smoothstep(0.0, 1.0, uEnterVeil));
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

  private buildSkyAndRidges() {
    const skyGeo = new THREE.SphereGeometry(105, 32, 20);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uSunbreak: this.sharedUniforms.uSunbreak,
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
        uniform float uSunbreak;
        uniform float uTime;
        ${SHARED_GLSL_MIST}
        void main() {
          vec3 col = computeSkyMistColor(normalize(vDir), uSunbreak);
          float w = sin(vDir.x * 5.0 + uTime * 0.04) * cos(vDir.y * 7.0 - uTime * 0.02);
          col += w * 0.008;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const sky = new THREE.Mesh(skyGeo, skyMat);
    sky.frustumCulled = false;
    this.scene.add(sky);

    // Distant second misty ridge on the upper-left (Lushfoil composition)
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
        uSunbreak: this.sharedUniforms.uSunbreak,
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
        uniform float uSunbreak;
        ${SHARED_GLSL_MIST}
        void main() {
          vec3 base = vec3(0.24, 0.27, 0.22);
          gl_FragColor = vec4(applyWildernessMist(base, vWorld, uCamPos, uSunbreak), 1.0);
        }
      `,
    });
    this.scene.add(new THREE.Mesh(ridgeGeo, ridgeMat));
  }

  private buildHillsideGround() {
    const groundGeo = new THREE.PlaneGeometry(100, 68, 100, 72);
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
        uSunbreak: this.sharedUniforms.uSunbreak,
        uLanterns: this.sharedUniforms.uLanterns,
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
        uniform float uSunbreak;
        uniform vec4 uLanterns[5];
        ${SHARED_GLSL_MIST}
        void main() {
          // Deep shadowed forest-moss soil (#11140f) + natural soft worn earth trail (no cartoon hexagons!)
          float m = sin(vWorld.x * 1.3 + vWorld.z * 0.9) * 0.5 + 0.5;
          vec3 soil = mix(vec3(0.065, 0.075, 0.056), vec3(0.105, 0.122, 0.088), m);

          float pathX = sin(vWorld.z * 0.11 + 0.35) * 1.15 - 0.35;
          float pathMask = 1.0 - smoothstep(0.12, 0.62, abs(vWorld.x - pathX));
          soil = mix(soil, vec3(0.135, 0.132, 0.112), pathMask * 0.52);

          for (int i = 0; i < 5; i++) {
            float ld = length(vWorld - uLanterns[i].xyz);
            soil += vec3(0.24, 0.15, 0.05) * exp(-ld * 0.95) * uLanterns[i].w;
          }

          gl_FragColor = vec4(applyWildernessMist(soil, vWorld, uCamPos, uSunbreak), 1.0);
        }
      `,
    });
    this.scene.add(new THREE.Mesh(groundGeo, groundMat));
  }

  /**
   * Distant eroded Triple-Arc Celestial Ring ("雾中太虚残环") veiled deep on the misty ridge:
   * ultra-slender concentric weathered bronze-slate & pale-gold arcs with procedural erosion gaps,
   * framed softly in the upper mist without ever clipping the screen top.
   */
  private buildDistantCelestialAstrolabe(): THREE.Mesh {
    const cx = -2.1;
    const cz = -42.5;
    const cy = hillHeight(cx, cz) + 2.35;
    this.ringGroup.position.set(cx, cy, cz);
    this.ringGroup.rotation.y = 0.18;

    const ringMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: true,
      uniforms: {
        uCamPos: this.sharedUniforms.uCamPos,
        uSunbreak: this.sharedUniforms.uSunbreak,
        uTime: this.sharedUniforms.uTime,
        uRingPulse: { value: 0 },
        uIsGold: { value: 0 },
        uGapSeed: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorld;
        varying vec3 vNormal;
        varying float vAngle;
        void main() {
          vAngle = atan(position.y, position.x);
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          vNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vWorld;
        varying vec3 vNormal;
        varying float vAngle;
        uniform vec3 uCamPos;
        uniform float uSunbreak;
        uniform float uTime;
        uniform float uRingPulse;
        uniform float uIsGold;
        uniform float uGapSeed;
        ${SHARED_GLSL_MIST}
        void main() {
          // Ancient eroded breaks along the outer crescent arcs so it feels like a timeless relic
          if (uGapSeed > 0.5) {
            float gapWave = sin(vAngle * 2.0 + uGapSeed * 3.1) + 0.45 * cos(vAngle * 5.0 - uGapSeed);
            if (gapWave > 0.58) discard;
          }

          float shimmer = 0.55 + 0.45 * sin(vAngle * 2.0 - uTime * 0.65);
          vec3 darkBronze = vec3(0.22, 0.25, 0.23) * (0.65 + 0.35 * max(0.0, vNormal.y));
          vec3 paleGold = vec3(0.76, 0.68, 0.48) * (0.72 + 0.42 * shimmer + uRingPulse * 0.75 + uSunbreak * 0.25);

          vec3 base = uIsGold > 0.5 ? paleGold : darkBronze;
          vec3 misted = applyWildernessMist(base, vWorld, uCamPos, uSunbreak);
          // Let the hairline inner gold arc faintly pierce the fog
          float pierce = uIsGold > 0.5 ? (0.18 + uRingPulse * 0.28 + uSunbreak * 0.14) : 0.04;
          vec3 col = mix(misted, base, pierce);
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    // 1. Primary slender weathered basalt-bronze arch (radius 4.35m, thin 0.14m profile)
    const mainArch = new THREE.Mesh(
      new THREE.TorusGeometry(4.35, 0.14, 20, 128),
      ringMat.clone(),
    );
    this.ringGroup.add(mainArch);

    // 2. Hairline luminous antique-gold inner ring (radius 4.12m, ultra-thin 0.042m)
    const goldMat = ringMat.clone();
    goldMat.uniforms.uIsGold.value = 1;
    const innerGold = new THREE.Mesh(
      new THREE.TorusGeometry(4.12, 0.042, 16, 128),
      goldMat,
    );
    this.ringGroup.add(innerGold);

    // 3. Eroded tilted outer celestial crescent arc (radius 4.88m, broken segments)
    const crescentMat = ringMat.clone();
    crescentMat.uniforms.uGapSeed.value = 1.7;
    const outerCrescent = new THREE.Mesh(
      new THREE.TorusGeometry(4.88, 0.065, 14, 128),
      crescentMat,
    );
    outerCrescent.rotation.set(0.16, -0.24, 0.35);
    this.ringGroup.add(outerCrescent);

    // 4. Subtle tilted inner astrolabe ring
    const innerCrescentMat = ringMat.clone();
    innerCrescentMat.uniforms.uIsGold.value = 1;
    innerCrescentMat.uniforms.uGapSeed.value = 3.2;
    const innerCrescent = new THREE.Mesh(
      new THREE.TorusGeometry(3.55, 0.032, 12, 112),
      innerCrescentMat,
    );
    innerCrescent.rotation.set(-0.22, 0.32, -0.4);
    this.ringGroup.add(innerCrescent);

    const hitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(5.2, 12, 10),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitMesh.userData.kind = "ring";
    this.ringGroup.add(hitMesh);

    this.scene.add(this.ringGroup);
    return hitMesh;
  }

  private buildReedDewLanterns() {
    const stemMat = new THREE.ShaderMaterial({
      uniforms: {
        uCamPos: this.sharedUniforms.uCamPos,
        uSunbreak: this.sharedUniforms.uSunbreak,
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
        uniform float uSunbreak;
        ${SHARED_GLSL_MIST}
        void main() {
          vec3 bronze = vec3(0.14, 0.16, 0.13);
          gl_FragColor = vec4(applyWildernessMist(bronze, vWorld, uCamPos, uSunbreak), 1.0);
        }
      `,
    });

    const haloGeo = new THREE.PlaneGeometry(1.45, 1.45);

    LANTERN_COORDS.forEach(([lx, lz, lh], idx) => {
      const ly = hillHeight(lx, lz);
      const { stem, orb } = createReedLanternGeometries(lh);

      const group = new THREE.Group();
      group.position.set(lx, ly, lz);
      group.rotation.y = idx * 1.35 + 0.4;

      group.add(new THREE.Mesh(stem, stemMat));

      const orbMat = new THREE.ShaderMaterial({
        uniforms: {
          uGlow: { value: 1.0 },
        },
        vertexShader: /* glsl */ `
          void main() {
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uGlow;
          void main() {
            vec3 amber = mix(vec3(0.95, 0.72, 0.36), vec3(1.0, 0.92, 0.72), clamp((uGlow - 0.8) * 0.5, 0.0, 1.0));
            gl_FragColor = vec4(amber, 1.0);
          }
        `,
      });
      const orbMesh = new THREE.Mesh(orb, orbMat);
      group.add(orbMesh);
      this.lanternOrbs.push(orbMesh);

      const haloMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uGlow: { value: 1.0 },
        },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            vec4 mvCenter = modelViewMatrix * vec4(0.21, ${(lh * 0.89).toFixed(3)}, 0.09, 1.0);
            mvCenter.xy += position.xy;
            gl_Position = projectionMatrix * mvCenter;
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec2 vUv;
          uniform float uGlow;
          void main() {
            float d = length(vUv - 0.5) * 2.0;
            float falloff = exp(-d * d * 5.2) * smoothstep(1.0, 0.1, d);
            vec3 col = vec3(0.88, 0.56, 0.22) * falloff * 0.34 * uGlow;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
      const haloMesh = new THREE.Mesh(haloGeo, haloMat);
      group.add(haloMesh);
      this.lanternHalos.push(haloMesh);

      const hit = new THREE.Mesh(
        new THREE.SphereGeometry(0.55, 8, 8),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      hit.position.set(0.21, lh * 0.85, 0.09);
      hit.userData.kind = "lantern";
      hit.userData.index = idx;
      group.add(hit);
      this.lanternHitMeshes.push(hit);

      this.scene.add(group);
    });
  }

  private buildMeadowFlora() {
    const rand = mulberry32(285828);

    // =========================================================================
    // Layer A: 72,000 Lush Curved 7-Segment Wild Grass Blades (Zero-Kink, 60fps)
    // =========================================================================
    const grassCount = 72000;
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
      const u = Math.pow(rand(), 1.48);
      const z = 1.6 - u * 44.5;
      const halfSpan = 5.6 + Math.max(0, -z) * 1.14;
      const x = (rand() * 2 - 1) * halfSpan;

      // Subtle natural footpath thinning & small clearing right around reed-lantern orbs
      const distToTrail = Math.abs(x - trailCenterX(z));
      if (distToTrail < 0.26 && rand() < 0.48) continue;
      let nearLantern = false;
      for (let li = 0; li < LANTERN_COORDS.length; li++) {
        const dlx = x - (LANTERN_COORDS[li][0] + 0.21);
        const dlz = z - (LANTERN_COORDS[li][1] + 0.09);
        if (dlx * dlx + dlz * dlz < 0.09 && rand() < 0.75) {
          nearLantern = true;
          break;
        }
      }
      if (nearLantern) continue;

      const y = hillHeight(x, z);
      const clump = Math.sin(x * 0.55 + z * 0.48) * 0.5 + 0.5;
      const heroBoost = rand() > 0.92 ? 0.22 : 0.0;
      const height = 0.56 + rand() * 0.48 + clump * 0.16 + heroBoost;

      // Full organic 360° yaw distribution so grass blades crisscross naturally!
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
        uSunbreak: this.sharedUniforms.uSunbreak,
        uCamPos: this.sharedUniforms.uCamPos,
        uCursorWorld: this.sharedUniforms.uCursorWorld,
        uCursorVel: this.sharedUniforms.uCursorVel,
        uCursorActive: this.sharedUniforms.uCursorActive,
        uLanterns: this.sharedUniforms.uLanterns,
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
          float stiffness = aTrait.y;
          float naturalLean = aTrait.z;

          WindSample w = sampleMeadowWind(
            basePos.xz,
            uTime,
            aH,
            stiffness,
            naturalLean,
            yaw,
            uCamPos,
            uCursorWorld,
            uCursorVel,
            uCursorActive
          );
          vGust = w.gust;

          // Smoothly duck stalks inside camera personal bubble (< 1.75m) so zero blades clip across sky!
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

        uniform float uSunbreak;
        uniform vec3 uCamPos;
        uniform vec4 uLanterns[5];

        ${SHARED_GLSL_MIST}

        void main() {
          // Sampled Lushfoil palette directly in perceptual sRGB-matched space:
          // Deep shadowed roots (#131611) -> muted moss-olive mid-stalk (#2f3825) -> sage/straw tips (#4d553c)
          vec3 rootCol = vec3(0.068, 0.078, 0.058);
          vec3 lushMid = mix(vec3(0.165, 0.198, 0.132), vec3(0.215, 0.252, 0.168), vTint);
          vec3 dryMid  = vec3(0.255, 0.232, 0.158);
          vec3 midCol  = vTint > 0.85 ? mix(lushMid, dryMid, 0.75) : lushMid;

          vec3 tipCol  = vTint > 0.85
            ? vec3(0.355, 0.325, 0.225)
            : vec3(0.285, 0.325, 0.225);

          float ao = smoothstep(0.0, 0.64, vH);
          vec3 bladeCol = mix(rootCol, midCol, ao);
          bladeCol = mix(bladeCol, tipCol, smoothstep(0.50, 1.0, vH));

          // Subtle spine fold contrast
          bladeCol *= 0.91 + 0.16 * (vSide * 0.5 + 0.5);

          // Silvery overcast sky sheen rolling across bent grass waves during gusts
          vec3 viewDir = normalize(uCamPos - vWorld);
          vec3 n = gl_FrontFacing ? vNormal : -vNormal;
          float skySheen = pow(clamp(n.y * 0.7 + 0.3, 0.0, 1.0), 2.2) * smoothstep(0.32, 1.0, vH);
          vec3 sheenTint = mix(vec3(0.14, 0.16, 0.13), vec3(0.24, 0.21, 0.13), uSunbreak);
          bladeCol += sheenTint * skySheen * (0.25 + vGust * 0.75);

          if (uSunbreak > 0.001) {
            vec3 sunDir = normalize(vec3(-0.12, 0.20, -0.97));
            float backLight = pow(max(0.0, dot(-viewDir, sunDir)), 3.0) * smoothstep(0.35, 1.0, vH);
            bladeCol += vec3(0.18, 0.14, 0.06) * backLight * uSunbreak;
          }

          // Warm amber subsurface illumination through grass blades around the 5 reed-dew lanterns!
          for (int i = 0; i < 5; i++) {
            float ld = length(vWorld - uLanterns[i].xyz);
            if (ld < 4.5) {
              float att = exp(-ld * 0.95) * uLanterns[i].w * (0.35 + 0.65 * vH);
              bladeCol += vec3(0.34, 0.21, 0.07) * att;
            }
          }

          bladeCol += vec3(0.09, 0.10, 0.07) * vCursorGlow;

          vec3 finalCol = applyWildernessMist(bladeCol, vWorld, uCamPos, uSunbreak);
          gl_FragColor = vec4(finalCol, 1.0);
        }
      `,
    });

    const grassMesh = new THREE.Mesh(grassGeo, grassMat);
    grassMesh.frustumCulled = false;
    this.scene.add(grassMesh);

    // =========================================================================
    // Layer B: 10,000 Wild Grass Seed-Head Plumes ("芒穗 / 野草花穗")
    // =========================================================================
    const plumeCount = 10000;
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
      const z = 1.2 - u * 28.0;
      const halfSpan = 4.6 + Math.max(0, -z) * 0.95;
      const x = (rand() * 2 - 1) * halfSpan;
      const patchDensity = Math.sin(x * 0.62 - z * 0.44 + 0.8) * 0.5 + 0.5;
      if (rand() > 0.30 + patchDensity * 0.70) continue;
      if (Math.abs(x - trailCenterX(z)) < 0.32) continue;

      const y = hillHeight(x, z);
      const height = 0.78 + rand() * 0.44;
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

        uniform float uSunbreak;
        uniform vec3 uCamPos;
        uniform vec4 uLanterns[5];

        ${SHARED_GLSL_MIST}

        void main() {
          vec3 stemCol = mix(vec3(0.08, 0.095, 0.068), vec3(0.22, 0.255, 0.175), smoothstep(0.0, 0.8, vH));
          vec3 huskCol = mix(vec3(0.32, 0.36, 0.25), vec3(0.45, 0.48, 0.35), vTint);
          huskCol += vec3(0.08, 0.09, 0.06) * (0.4 + 0.6 * vGust) * (0.5 + 0.5 * vSide);
          huskCol += vec3(0.14, 0.11, 0.05) * uSunbreak;

          vec3 col = vPart > 0.5 ? huskCol : stemCol;

          for (int i = 0; i < 5; i++) {
            float ld = length(vWorld - uLanterns[i].xyz);
            if (ld < 4.5) {
              col += vec3(0.38, 0.24, 0.08) * exp(-ld * 0.95) * uLanterns[i].w;
            }
          }

          gl_FragColor = vec4(applyWildernessMist(col, vWorld, uCamPos, uSunbreak), 1.0);
        }
      `,
    });

    const plumeMesh = new THREE.Mesh(plumeGeo, plumeMat);
    plumeMesh.frustumCulled = false;
    this.scene.add(plumeMesh);
  }

  private buildWindParticles() {
    const count = 240;
    const rand = mulberry32(99173);
    const positions = new Float32Array(count * 3);
    const base = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const x = (rand() * 2 - 1) * 18;
      const z = 1.0 - rand() * 34;
      const hAbove = 0.55 + rand() * 2.2;
      const y = hillHeight(x, z) + hAbove;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      base[i * 4] = x;
      base[i * 4 + 1] = hAbove;
      base[i * 4 + 2] = z;
      base[i * 4 + 3] = 0.5 + rand() * 0.9;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uSunbreak: this.sharedUniforms.uSunbreak,
        uLanterns: this.sharedUniforms.uLanterns,
        uDpr: { value: 1.75 },
      },
      vertexShader: /* glsl */ `
        uniform float uDpr;
        uniform vec4 uLanterns[5];
        varying float vWarmth;
        varying float vAlpha;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vec4 mv = viewMatrix * wp;
          float dist = -mv.z;
          float warm = 0.0;
          for (int i = 0; i < 5; i++) {
            warm += exp(-length(wp.xyz - uLanterns[i].xyz) * 0.75) * uLanterns[i].w;
          }
          vWarmth = clamp(warm, 0.0, 1.4);
          vAlpha = smoothstep(1.4, 3.2, dist) * (1.0 - smoothstep(18.0, 34.0, dist));
          gl_PointSize = clamp((12.0 / max(dist, 1.0)) * uDpr, 1.5, 5.8);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vWarmth;
        varying float vAlpha;
        uniform float uSunbreak;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          float mask = smoothstep(1.0, 0.1, d);
          vec3 fluff = mix(vec3(0.76, 0.79, 0.75), vec3(0.90, 0.85, 0.72), uSunbreak);
          vec3 ember = vec3(0.98, 0.74, 0.36);
          vec3 col = mix(fluff, ember, clamp(vWarmth, 0.0, 1.0));
          gl_FragColor = vec4(col, mask * vAlpha * (0.42 + vWarmth * 0.36));
        }
      `,
    });
    const pts = new THREE.Points(geo, mat);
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
      uniforms: {
        uSunbreak: this.sharedUniforms.uSunbreak,
      },
      vertexShader: /* glsl */ `
        void main() {
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uSunbreak;
        void main() {
          vec3 c = mix(vec3(0.42, 0.45, 0.44), vec3(0.46, 0.45, 0.42), uSunbreak);
          gl_FragColor = vec4(c, 0.55);
        }
      `,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    return geo;
  }

  toggleMood(): boolean {
    this.sunbreakMode = !this.sunbreakMode;
    return this.sunbreakMode;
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
    if (d.y < 0.18) {
      let tMin = 1.0,
        tMax = 28.0;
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
      }
    }
    if (!hitFound) {
      this.sharedUniforms.uCursorActive.value = 0;
    }

    const hits = this.raycaster.intersectObjects([
      ...this.lanternHitMeshes,
      this.ringHitMesh,
    ]);
    this.hoveredInteractive = hits.length > 0;
    return this.hoveredInteractive;
  }

  onPointerLeave() {
    this.sharedUniforms.uCursorActive.value = 0;
    this.hoveredInteractive = false;
  }

  onClick(ndc: THREE.Vector2): boolean {
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObjects([
      ...this.lanternHitMeshes,
      this.ringHitMesh,
    ]);
    if (!hits.length) return false;
    const obj = hits[0].object;
    if (obj.userData.kind === "lantern") {
      const idx = obj.userData.index as number;
      this.lanternBoost[idx] = 2.6;
      return true;
    }
    if (obj.userData.kind === "ring") {
      this.ringBoost = 1.8;
      return true;
    }
    return false;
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
      Math.abs(
        this.sharedUniforms.uSunbreak.value - (this.sunbreakMode ? 1 : 0),
      ) > 0.002 ||
      this.ringBoost > 0.01 ||
      this.lanternBoost.some((b) => b > 0.01)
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

    const damp = motion ? 1 - Math.exp(-dt * 3.6) : 1;
    this.walkProgress = THREE.MathUtils.lerp(
      this.walkProgress,
      this.targetWalk,
      damp,
    );
    this.sharedUniforms.uSunbreak.value = THREE.MathUtils.lerp(
      this.sharedUniforms.uSunbreak.value,
      this.sunbreakMode ? 1 : 0,
      motion ? 1 - Math.exp(-dt * 2.6) : 1,
    );
    this.postMaterial.uniforms.uSunbreak.value =
      this.sharedUniforms.uSunbreak.value;

    this.smoothedCursorVel.multiplyScalar(Math.exp(-dt * 8.0));
    this.sharedUniforms.uCursorVel.value.copy(this.smoothedCursorVel);

    // Camera walks gently along the misty meadow footpath from z = 0 -> z = -16.5
    const camZ = -this.walkProgress * 16.5;
    const camX =
      trailCenterX(camZ) * 0.65 +
      pointer.x * 0.30 +
      (motion ? Math.sin(time * 0.36) * 0.04 : 0);
    const groundY = hillHeight(camX, camZ);
    const stepBob =
      motion && Math.abs(this.targetWalk - this.walkProgress) > 0.008
        ? Math.sin(this.walkProgress * 46.0) * 0.016
        : 0;
    const camY =
      groundY +
      0.72 +
      stepBob +
      pointer.y * 0.10 +
      (motion ? Math.cos(time * 0.31) * 0.012 : 0);

    this.camera.position.set(camX, camY, camZ);
    this.sharedUniforms.uCamPos.value.copy(this.camera.position);

    const lookZ = camZ - 18.0;
    const lookX =
      THREE.MathUtils.lerp(0.25, -1.45, smooth(0, 1, this.walkProgress)) +
      pointer.x * 1.05 +
      dragYaw * 12.0;
    const lookY =
      hillHeight(lookX, lookZ) +
      1.12 +
      this.walkProgress * 0.38 +
      pointer.y * 0.55 -
      dragPitch * 0.35;
    this.camera.lookAt(lookX, lookY, lookZ);
    this.camera.updateMatrixWorld(true);

    // Animate slow rotation of distant Celestial Astrolabe rings + interactive pulse
    this.ringBoost *= Math.exp(-dt * 1.1);
    if (motion) {
      this.ringGroup.children[2].rotation.z = 0.35 + time * 0.025;
      this.ringGroup.children[3].rotation.z = -0.4 - time * 0.038;
    }
    this.ringGroup.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.ShaderMaterial) {
        if (o.material.uniforms.uRingPulse) {
          o.material.uniforms.uRingPulse.value = this.ringBoost;
        }
      }
    });

    // Animate 5 nestled reed-dew lanterns
    for (let i = 0; i < 5; i++) {
      this.lanternBoost[i] *= Math.exp(-dt * 1.4);
      const flicker = motion
        ? 0.90 +
          Math.sin(time * 3.4 + i * 2.1) * 0.07 +
          Math.sin(time * 7.8 + i * 4.7) * 0.03
        : 1.0;
      const totalStrength = flicker + this.lanternBoost[i];
      this.sharedUniforms.uLanterns.value[i].w = totalStrength;
      (this.lanternOrbs[i].material as THREE.ShaderMaterial).uniforms.uGlow.value =
        totalStrength;
      (this.lanternHalos[i].material as THREE.ShaderMaterial).uniforms.uGlow.value =
        totalStrength;
    }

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

        let x = ((bx + time * 0.82 * spd + 20) % 40) - 20;
        if (x < -20) x += 40;
        let z = bz + ((time * 0.26 * spd) % 36);
        if (z > 1.5) z -= 36;

        const y =
          hillHeight(x, z) + bh + Math.sin(time * 1.4 + i * 1.7) * 0.16;
        posArr[i * 3] = x;
        posArr[i * 3 + 1] = y;
        posArr[i * 3 + 2] = z;
      }
      this.seedParticleGeo.attributes.position.needsUpdate = true;

      for (let i = 0; i < 5; i++) {
        const t = time * 0.042 + i * 0.42;
        const bx = -24 + ((t * 28) % 52);
        const bz = -38 - Math.sin(i * 2.1 + time * 0.15) * 6;
        const by = 9.2 + i * 0.72 + Math.sin(time * 0.5 + i) * 0.35;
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
