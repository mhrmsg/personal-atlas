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

    // Upper-right diffused warm sunlight (matches the exact golden rim angle on the right side of her hair)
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
    // Wind sweeps gently from right-to-left / cross-slope, matching her wind-blown hair strands!
    vec2 windDir = normalize(vec2(-0.78, 0.36));
    vec2 crossDir = vec2(-windDir.y, windDir.x);

    float proj1 = dot(worldXZ, windDir) * 0.26 - time * 1.42;
    float proj2 = dot(worldXZ, vec2(-0.58, -0.81)) * 0.34 - time * 1.02;
    float proj3 = dot(worldXZ, vec2(-0.94, 0.15)) * 0.66 - time * 2.28;

    float swell = sin(proj1) * 0.50 + sin(proj2 + sin(proj1 * 0.7)) * 0.32 + sin(proj3) * 0.18;
    float gust = smoothstep(-0.35, 0.75, swell);

    float phase = yaw * 3.7 + worldXZ.x * 1.9 + worldXZ.y * 1.4;
    float flutter = sin(time * 3.7 + phase) * 0.040 * (0.35 + gust * 0.65);

    vec2 stalkDir = vec2(cos(yaw), sin(yaw));
    float bendCurve = pow(hNorm, 1.68);
    float gustPush = (0.09 + gust * 0.42 + flutter) / max(stiffness, 0.6);

    vec2 disp = stalkDir * (naturalLean * 0.68 * bendCurve)
              + windDir * ((naturalLean * 0.30 + gustPush) * bendCurve)
              + crossDir * (cos(time * 1.7 + phase) * 0.034 * bendCurve);

    // Camera personal bubble so close foreground stalks part smoothly without blocking the lens
    vec2 fromCam = worldXZ - camPos.xz;
    float camDistXZ = length(fromCam);
    float camFade = smoothstep(0.65, 1.70, camDistXZ);
    if (camDistXZ < 2.0 && camDistXZ > 0.001) {
      float push = (1.0 - smoothstep(0.4, 2.0, camDistXZ)) * 0.52;
      disp += (fromCam / camDistXZ) * push * pow(hNorm, 1.2);
    }

    // Interactive cursor grass parting ("移鼠拨草")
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

/** Builds the authentic Lushfoil 7-segment curved wild grass leaf blade (15 verts, 13 tris). */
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

/** Builds a delicate 3D stem-anchored wild oat / foxtail seed-head panicle ("芒穗"). */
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
 * Full-bleed 100vw x 100vh Authentic Lushfoil Misty Grass Wilderness
 * seamlessly integrating the 3D Depth-Relief Portrait Figure amidst living
 * foreground & background 3D grass waves, hair-wisp breeze, and 85mm close-up glide.
 */
export class WildernessStage {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.2, 130);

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

    this.sharedUniforms = {
      uTime: { value: 0 },
      uOvercast: { value: 0 },
      uCamPos: { value: new THREE.Vector3(0, 1.15, 0.35) },
      uCursorWorld: { value: new THREE.Vector3(0, -99, 99) },
      uCursorVel: { value: new THREE.Vector2(0, 0) },
      uCursorActive: { value: 0 },
    };

    // 1. Authentic Lushfoil Misty Sky + Distant Upper-Left Ridge
    this.buildSkyAndRidges();

    // 2. Unbroken Shadowed Forest-Moss Hillside Ground (zero roads, zero stones, zero rings)
    this.buildHillsideGround();

    // 3. 76,000 Lushfoil Multi-Tonal Grass Blades + 12,000 3D Wild Oat Seed-Head Plumes
    this.buildMeadowFlora();

    // 4. 3D Depth-Relief Portrait Figure Standing Waist-Deep in the Swaying Grass
    this.buildMeadowPortraitFigure();

    // 5. Drifting Sunlit Dandelion/Pollen Fluff & Faint Distant Mist Birds
    const { geo: pGeo, base: pBase } = this.buildWindParticles();
    this.seedParticleGeo = pGeo;
    this.seedParticleBase = pBase;
    this.birdGeo = this.buildMistBirds();

    // 6. 4x MSAA Resolve + 4K Contrast-Adaptive Sharpening (CAS) + 35mm Fine Grain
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
          // 5-tap Contrast-Adaptive Sharpening (CAS) for 4K crispness on hair strands, eyes & grass blades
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

          // Gentle optical lens vignette (preserves 100% center portrait luminosity)
          vec2 centered = vUv - vec2(0.5, 0.54);
          float vig = 1.0 - dot(centered * vec2(0.75, 0.85), centered * vec2(0.75, 0.85)) * 0.22;
          float bottomShade = mix(0.84, 1.0, smoothstep(0.0, 0.22, vUv.y));
          graded *= vig * bottomShade;

          // Subtle 35mm photographic grain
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

    // Distant second misty hillside ridge on the upper-left (exact Lushfoil composition)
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
      const z = 1.6 - u * 44.5;
      const halfSpan = 5.6 + Math.max(0, -z) * 1.12;
      const x = (rand() * 2 - 1) * halfSpan;

      // Clear behind & around her (-1.45m .. +0.65m in Z) so wind-bent stalks from behind never poke into her hair!
      const dxGirl = x - PORTRAIT_X;
      const dzGirl = z - PORTRAIT_Z;
      if (Math.abs(dxGirl) < 1.15 && dzGirl > -1.45 && dzGirl < 0.65) continue;

      const y = hillHeight(x, z);
      const clump = Math.sin(x * 0.55 + z * 0.48) * 0.5 + 0.5;
      const heroBoost = rand() > 0.92 ? 0.22 : 0.0;
      let height = 0.58 + rand() * 0.48 + clump * 0.16 + heroBoost;

      // Wide sightline corridor (|x| < 1.35, accounting for wind lean) keeps foreground grass
      // at coat/chest height (0.30m..0.46m) so 3D grass waves across her coat without crossing her face!
      if (z > PORTRAIT_Z + 0.08 && Math.abs(dxGirl) < 1.35) {
        const corridorMix = 1.0 - Math.min(1.0, Math.abs(dxGirl) / 1.35);
        const maxSightlineH = 0.30 + rand() * 0.16;
        height = THREE.MathUtils.lerp(height, maxSightlineH, corridorMix * 0.96);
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
          // Authentic sampled Lushfoil botanical palette:
          // Deep shadowed roots (#121510) -> damp moss-olive mid-stalk (#2f3825) -> sage/russet tips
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

          // Silvery-warm overcast sky sheen rolling across wind-bent waves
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
      const z = 1.2 - u * 28.0;
      const halfSpan = 4.6 + Math.max(0, -z) * 0.95;
      const x = (rand() * 2 - 1) * halfSpan;
      const patchDensity = Math.sin(x * 0.62 - z * 0.44 + 0.8) * 0.5 + 0.5;
      if (rand() > 0.30 + patchDensity * 0.70) continue;

      // Frame her flanks and background hillside with wild oat plumes without leaning into her hair or face!
      if (z > PORTRAIT_Z - 1.45 && Math.abs(x - PORTRAIT_X) < 1.35) continue;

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
   * Places the 3D Depth-Relief Portrait Figure waist-deep inside the Lushfoil meadow:
   * - Hardware depth-tested against foreground 3D swaying grass blades (which wave across her wool coat!)
   * - Premultiplied color-unmixed hair strands blending seamlessly over background 3D grass & misty sky
   * - Synchronized GLSL micro-breeze on outer sunlit flyaway hair wisps while keeping her face 100% distortion-free!
   */
  private buildMeadowPortraitFigure() {
    const baseGroundY = hillHeight(PORTRAIT_X, PORTRAIT_Z);
    const meshW = 1.42;
    const meshH = 1.893; // exact 3:4 aspect ratio (1200 x 1600)
    this.portraitGroup.position.set(
      PORTRAIT_X,
      baseGroundY + meshH * 0.5 - 0.06,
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
      this.portraitTex = loader.load(
        "./assets/wilderness/portrait-rgba.webp",
        () => {
          this.portraitMat.uniforms.uLoaded.value = 1;
          this.onAssetLoaded?.();
        },
      );
      this.portraitTex.colorSpace = THREE.NoColorSpace;
      this.portraitTex.minFilter = THREE.LinearFilter;
      this.portraitTex.magFilter = THREE.LinearFilter;
      this.portraitTex.generateMipmaps = false;

      this.portraitDepthTex = loader.load(
        "./assets/wilderness/portrait-depth.webp",
        () => this.onAssetLoaded?.(),
      );
      this.portraitDepthTex.colorSpace = THREE.NoColorSpace;
      this.portraitDepthTex.minFilter = THREE.LinearFilter;
      this.portraitDepthTex.magFilter = THREE.LinearFilter;
      this.portraitDepthTex.generateMipmaps = false;
    }

    const reliefGeo = new THREE.PlaneGeometry(meshW, meshH, 96, 128);

    this.portraitMat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      uniforms: {
        tPortrait: { value: this.portraitTex ?? placeholderRGBA },
        tDepth: { value: this.portraitDepthTex ?? placeholderDepth },
        uLoaded: { value: 0 },
        uTime: this.sharedUniforms.uTime,
        uOvercast: this.sharedUniforms.uOvercast,
      },
      vertexShader: /* glsl */ `
        uniform sampler2D tDepth;
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          float d = texture2D(tDepth, uv).r;
          vec3 p = position;
          // True 2.5D anatomical relief displacement toward camera (+13cm on brow/nose/coat)
          p.z += d * 0.135;

          // Subtle gentle breathing rise in shoulders/chest
          float breath = sin(uTime * 1.45) * 0.0035 * smoothstep(0.0, 0.55, 1.0 - uv.y);
          p.y += breath;

          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform sampler2D tPortrait;
        uniform float uLoaded;
        uniform float uTime;
        uniform float uOvercast;

        void main() {
          if (uLoaded < 0.5) discard;

          // Protect her face/eyes/lips oval from any UV wave so facial features stay 100.0% tack-sharp,
          // while gently rippling outer sunlit flyaway hair wisps in sync with the meadow breeze!
          vec2 faceDist = (vUv - vec2(0.485, 0.56)) / vec2(0.185, 0.24);
          float outsideFace = smoothstep(0.85, 1.45, length(faceDist));
          float upperHairZone = smoothstep(0.28, 0.52, vUv.y);
          float hairWispMask = outsideFace * upperHairZone;

          float gust = 0.5 + 0.5 * sin(uTime * 1.42 + 1.8);
          float waveX = sin(vUv.y * 24.0 - uTime * 2.8) * 0.0028 + sin(vUv.y * 46.0 - uTime * 4.4) * 0.0012;
          float waveY = cos(vUv.x * 18.0 + uTime * 2.2) * 0.0016;
          vec2 sampleUv = clamp(vUv + vec2(waveX, waveY) * hairWispMask * (0.45 + 0.55 * gust), vec2(0.002), vec2(0.998));

          vec4 tex = texture2D(tPortrait, sampleUv);
          if (tex.a < 0.015) discard;

          vec3 col = tex.rgb;

          // Subtle golden rim-light breathing along right-side sunlit copper hair wisps
          float rightSunRim = smoothstep(0.56, 0.88, sampleUv.x) * smoothstep(0.30, 0.85, sampleUv.y);
          float sunBreath = (0.5 + 0.5 * sin(uTime * 0.85)) * (1.0 - uOvercast * 0.75);
          col += vec3(0.032, 0.022, 0.008) * rightSunRim * sunBreath;

          // Harmonize subtly when user toggles overcast deep-mist mode
          col = mix(col, col * vec3(0.90, 0.94, 0.97), uOvercast * 0.55);

          // Blend lower 12% of her dark moss wool coat softly into deep grass root shadow
          float rootShadow = mix(0.76, 1.0, smoothstep(0.02, 0.22, sampleUv.y));
          col *= rootShadow;

          gl_FragColor = vec4(col, tex.a);
        }
      `,
    });

    const portraitMesh = new THREE.Mesh(reliefGeo, this.portraitMat);
    portraitMesh.renderOrder = 2; // Draw right after opaque 3D grass so foreground grass occludes her coat!
    this.portraitGroup.add(portraitMesh);

    this.portraitHitMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.1, 1.75),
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

    this.smoothedCursorVel.multiplyScalar(Math.exp(-dt * 8.0));
    this.sharedUniforms.uCursorVel.value.copy(this.smoothedCursorVel);

    // =========================================================================
    // Camera Glide: from Wide Lushfoil Meadow (z = +0.35) to Intimate 85mm
    // Close-Up Portrait Framing (z = -2.45, 2.75m from her eyes!)
    // =========================================================================
    const wp = smooth(0, 1, this.walkProgress);
    const camZ = THREE.MathUtils.lerp(0.35, -2.45, wp);
    const lateralArc =
      (pointer.x * 0.28 + THREE.MathUtils.clamp(dragYaw, -0.22, 0.22) * 1.4) *
      THREE.MathUtils.lerp(1.0, 0.55, wp);
    const camX =
      lateralArc + (motion ? Math.sin(time * 0.34) * 0.025 : 0);

    const girlGroundY = hillHeight(PORTRAIT_X, PORTRAIT_Z);
    const camGroundY = hillHeight(camX, camZ);
    const camY =
      THREE.MathUtils.lerp(camGroundY + 0.96, girlGroundY + 1.06, wp) +
      pointer.y * 0.08 +
      (motion ? Math.cos(time * 0.29) * 0.01 : 0);

    const targetFov = THREE.MathUtils.lerp(36, 38.5, wp);
    if (Math.abs(this.camera.fov - targetFov) > 0.02) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }

    this.camera.position.set(camX, camY, camZ);
    this.sharedUniforms.uCamPos.value.copy(this.camera.position);

    // Keep portrait gently facing within a natural 3D relief parallax window
    this.portraitGroup.rotation.y = THREE.MathUtils.clamp(
      (camX - PORTRAIT_X) * 0.08,
      -0.12,
      0.12,
    );

    const lookX =
      THREE.MathUtils.lerp(0.05, 0.0, wp) +
      pointer.x * THREE.MathUtils.lerp(0.45, 0.14, wp);
    const lookY =
      girlGroundY +
      THREE.MathUtils.lerp(0.94, 1.04, wp) +
      pointer.y * 0.16 -
      THREE.MathUtils.clamp(dragPitch, -2.5, 2.5) * 0.12;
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

        // Drift right-to-left in harmony with her wind-blown copper hair strands!
        let x = ((bx - time * 0.72 * spd + 18) % 36) - 18;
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
