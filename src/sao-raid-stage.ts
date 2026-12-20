import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { smooth } from "./motion";

/**
 * Volume II — Playable 3D Sword Art Online ("刀剑神域 · 艾恩葛朗特第 74 层") Action RPG
 * ------------------------------------------------------------------------------------
 * Rig-local meshes are baked once per joint. Combat advances on simulation
 * time, while the sky and inspection camera use ambient motion.
 */

const ARENA_RADIUS = 14.2;

export function hillHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  if (r <= ARENA_RADIUS + 0.6) return 0;
  const rim = smooth(ARENA_RADIUS + 0.6, ARENA_RADIUS + 4.5, r);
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
}

// ============================================================================
// Anime Cel-Shading & Inverted-Hull Crisp Ink Outline Pipeline
// ============================================================================

const CEL_LIGHT_DIR = new THREE.Vector3(0.52, 0.72, 0.46).normalize();

interface CelMaterialOpts {
  color: number;
  shadowColor?: number;
  rimColor?: number;
  rimPower?: number;
  rimStrength?: number;
  specStrength?: number;
  emissive?: number;
  emissiveStrength?: number;
}

function createCelMaterial(
  opts: CelMaterialOpts,
  packed = false,
): THREE.ShaderMaterial {
  const base = new THREE.Color(opts.color);
  const shadow =
    opts.shadowColor !== undefined
      ? new THREE.Color(opts.shadowColor)
      : base.clone().multiply(new THREE.Color(0.62, 0.66, 0.78));
  const rim = new THREE.Color(opts.rimColor ?? 0x8ceeff);
  const emissive = new THREE.Color(opts.emissive ?? 0x000000);

  return new THREE.ShaderMaterial({
    defines: packed ? { SCULPT: 1 } : {},
    uniforms: {
      uBase: { value: base },
      uShadow: { value: shadow },
      uRim: { value: rim },
      uEmissive: { value: emissive },
      uEmissiveStrength: { value: opts.emissiveStrength ?? 0.0 },
      uRimPower: { value: opts.rimPower ?? 3.2 },
      uRimStrength: { value: opts.rimStrength ?? 0.38 },
      uSpecStrength: { value: opts.specStrength ?? 0.25 },
      uLightDir: { value: CEL_LIGHT_DIR },
      uFlash: { value: 0.0 },
    },
    vertexShader: `
      #include <common>
      #ifdef SCULPT
        attribute vec4 aBase, aRim;
        attribute vec3 aShade;
        varying vec4 vBase, vRim;
        varying vec3 vShade;
      #endif
      varying vec3 vWorldNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        #ifdef SCULPT
          vBase = aBase;
          vRim = aRim;
          vShade = aShade;
        #endif
        vWorldNormal = inverseTransformDirection(normalMatrix * normal, viewMatrix);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      #ifdef SCULPT
        varying vec4 vBase, vRim;
        varying vec3 vShade;
        #define uBase vBase.rgb
        #define uShadow vShade
        #define uRim vRim.rgb
        #define uRimPower vRim.a
        #define uSpecStrength vBase.a
        #define uRimStrength 1.0
      #else
      uniform vec3 uBase;
      uniform vec3 uShadow;
      uniform vec3 uRim;
      uniform vec3 uEmissive;
      uniform float uEmissiveStrength;
      uniform float uRimPower;
      uniform float uRimStrength;
      uniform float uSpecStrength;
      #endif
      uniform vec3 uLightDir;
      uniform float uFlash;
      #ifdef ARCADE
        uniform float uCutDepth;
      #endif

      varying vec3 vWorldNormal;
      varying vec3 vViewDir;

      void main() {
        #ifdef ARCADE
          if (1.0 / gl_FragCoord.w < uCutDepth) discard;
        #endif
        vec3 N = normalize(vWorldNormal);
        vec3 V = normalize(vViewDir);
        vec3 L = normalize(uLightDir);

        // 2-band A-1 Pictures crisp anime cel ramp
        float ndl = dot(N, L) * 0.5 + 0.5;
        float celBand = smoothstep(0.45, 0.50, ndl);
        float deepBand = smoothstep(0.20, 0.26, ndl);
        vec3 shadowTone = mix(uShadow * 0.84, uShadow, deepBand);
        vec3 col = mix(shadowTone, uBase, celBand);

        // Crisp anime specular highlight band
        vec3 H = normalize(L + V);
        float spec = smoothstep(0.949, 0.981, max(0.0, dot(N, H)));
        col += vec3(1.0, 0.99, 0.96) * (spec * uSpecStrength * uSpecStrength * celBand * 0.56);

        // Directional sky-side Fresnel rim light
        float fresnel = pow(1.0 - max(0.0, dot(N, V)), uRimPower);
        float rimMask = smoothstep(0.35, 0.75, fresnel) * (0.4 + 0.6 * max(0.0, N.y + 0.3));
        col += uRim * (rimMask * uRimStrength * 0.42);

        // Emissive + Crisp Anime Rim/Hit Flash (preserves deep cel color contrast during multi-hit!)
        #ifndef SCULPT
          col += uEmissive * uEmissiveStrength;
        #endif
        float haze = smoothstep(18.0, 105.0, 1.0 / gl_FragCoord.w);
        col = mix(col, vec3(0.72, 0.86, 0.98), haze * 0.78);
        col = mix(col, vec3(0.75, 0.96, 1.0), clamp(uFlash * 0.42, 0.0, 0.42));

        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

const sharedOutlineCache = new Map<number, THREE.ShaderMaterial>();

function getOutlineMaterial(
  thickness: number,
  colorHex = 0x141822,
): THREE.ShaderMaterial {
  const key = Math.round(thickness * 10000) * 0x1000000 + colorHex;
  const hit = sharedOutlineCache.get(key);
  if (hit) return hit;
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uThickness: { value: thickness },
      uColor: { value: new THREE.Color(colorHex) },
    },
    vertexShader: `
      ${thickness < 0 ? "attribute float aInk;" : "uniform float uThickness;"}
      void main() {
        vec3 extruded = position + normal * ${thickness < 0 ? "aInk" : "uThickness"};
        gl_Position = projectionMatrix * modelViewMatrix * vec4(extruded, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      void main() {
        gl_FragColor = vec4(uColor, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
  sharedOutlineCache.set(key, mat);
  return mat;
}

function createSkinnedOutlineMaterial(
  thickness: number,
  colorHex = 0x161c2a,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      uThickness: { value: thickness },
      uColor: { value: new THREE.Color(colorHex) },
    },
    vertexShader: `
      #include <common>
      #include <morphtarget_pars_vertex>
      #include <skinning_pars_vertex>
      uniform float uThickness;
      void main() {
        #include <beginnormal_vertex>
        #include <morphnormal_vertex>
        #include <skinbase_vertex>
        #include <begin_vertex>
        #include <morphtarget_vertex>
        if (length(objectNormal) > 0.001) {
          transformed += normalize(objectNormal) * uThickness;
        }
        #include <skinning_vertex>
        #include <project_vertex>
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      void main() {
        gl_FragColor = vec4(uColor, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

let sharedContactShadowMat: THREE.ShaderMaterial | null = null;

function createContactShadowMesh(radius: number, strength = 0.34): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(2, 2);
  geo.rotateX(-Math.PI / 2);
  if (!sharedContactShadowMat) {
    sharedContactShadowMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uOpacity: { value: 0.34 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv * 2.0 - 1.0;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float r = length(vUv);
          float soft = pow(max(0.0, 1.0 - r * r), 1.75);
          if (soft < 0.01) discard;
          gl_FragColor = vec4(vec3(0.07, 0.12, 0.21), soft * uOpacity);
          #include <colorspace_fragment>
        }
      `,
    });
  }
  const mat =
    Math.abs(strength - 0.34) < 0.01
      ? sharedContactShadowMat
      : sharedContactShadowMat.clone();
  if (mat !== sharedContactShadowMat) mat.uniforms.uOpacity.value = strength;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.scale.set(radius, 1, radius);
  mesh.position.y = 0.016;
  mesh.renderOrder = -1;
  return mesh;
}

/**
 * High-speed WebGL2 4x MSAA + Dual-Kawase Selective HDR Bloom + Radial Impact Composer
 */
class SaoAnimeComposer {
  private samples: number;
  private width = 0;
  private height = 0;
  private sceneRt?: THREE.WebGLRenderTarget;
  private bloomRtA?: THREE.WebGLRenderTarget;
  private bloomRtB?: THREE.WebGLRenderTarget;
  private quadScene = new THREE.Scene();
  private quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quadGeo = new THREE.PlaneGeometry(2, 2);
  private quadMesh: THREE.Mesh;
  private extractMat: THREE.ShaderMaterial;
  private blurMat: THREE.ShaderMaterial;
  private compositeMat: THREE.ShaderMaterial;

  constructor(maxSamples = 4) {
    this.samples = Math.max(0, Math.min(4, maxSamples));
    this.extractMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tInput: { value: null },
        uTexel: { value: new THREE.Vector2(1 / 640, 1 / 360) },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tInput;
        uniform vec2 uTexel;
        varying vec2 vUv;
        vec3 tapBright(vec2 uv) {
          vec3 c = max(vec3(0.0), texture2D(tInput, uv).rgb);
          float lum = max(c.r, max(c.g, c.b));
          float knee = smoothstep(0.88, 1.38, lum);
          return c * knee * min(1.8, max(0.0, lum - 0.84));
        }
        void main() {
          vec2 d = uTexel * 1.35;
          vec3 acc = tapBright(vUv) * 0.36;
          acc += tapBright(vUv + vec2(d.x, d.y)) * 0.16;
          acc += tapBright(vUv + vec2(-d.x, d.y)) * 0.16;
          acc += tapBright(vUv + vec2(d.x, -d.y)) * 0.16;
          acc += tapBright(vUv + vec2(-d.x, -d.y)) * 0.16;
          gl_FragColor = vec4(acc, 1.0);
        }
      `,
    });

    this.blurMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tInput: { value: null },
        uTexel: { value: new THREE.Vector2(1 / 320, 1 / 180) },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tInput;
        uniform vec2 uTexel;
        varying vec2 vUv;
        void main() {
          vec2 d1 = uTexel * 1.5;
          vec2 d2 = uTexel * 3.2;
          vec3 c = texture2D(tInput, vUv).rgb * 0.24;
          c += texture2D(tInput, vUv + vec2(d1.x, d1.y)).rgb * 0.11;
          c += texture2D(tInput, vUv + vec2(-d1.x, d1.y)).rgb * 0.11;
          c += texture2D(tInput, vUv + vec2(d1.x, -d1.y)).rgb * 0.11;
          c += texture2D(tInput, vUv + vec2(-d1.x, -d1.y)).rgb * 0.11;
          c += texture2D(tInput, vUv + vec2(d2.x, 0.0)).rgb * 0.08;
          c += texture2D(tInput, vUv - vec2(d2.x, 0.0)).rgb * 0.08;
          c += texture2D(tInput, vUv + vec2(0.0, d2.y)).rgb * 0.08;
          c += texture2D(tInput, vUv - vec2(0.0, d2.y)).rgb * 0.08;
          gl_FragColor = vec4(c, 1.0);
        }
      `,
    });

    this.compositeMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tScene: { value: null },
        tBloomNear: { value: null },
        tBloomWide: { value: null },
        uImpact: { value: 0.0 },
        uOverdrive: { value: 0.0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tScene;
        uniform sampler2D tBloomNear;
        uniform sampler2D tBloomWide;
        uniform float uImpact;
        uniform float uOverdrive;
        varying vec2 vUv;
        void main() {
          vec2 centered = vUv - 0.5;
          float rad = length(centered);
          vec2 dir = rad > 0.0001 ? centered / rad : vec2(0.0);

          // Micro radial zoom & chromatic edge prism on Sword Skill / Parry impact
          float prism = uImpact * rad * rad * 0.022;
          vec2 uvBase = vUv - centered * (uImpact * 0.024);
          vec3 baseCol;
          if (prism > 0.0002) {
            baseCol.r = texture2D(tScene, clamp(uvBase + dir * prism, 0.001, 0.999)).r;
            baseCol.g = texture2D(tScene, clamp(uvBase, 0.001, 0.999)).g;
            baseCol.b = texture2D(tScene, clamp(uvBase - dir * prism, 0.001, 0.999)).b;
          } else {
            baseCol = texture2D(tScene, uvBase).rgb;
          }

          vec3 bloom = texture2D(tBloomNear, uvBase).rgb * 0.58
                     + texture2D(tBloomWide, uvBase).rgb * 0.76;
          vec3 col = max(vec3(0.0), baseCol) + bloom;

          // Subtle peripheral anime speed-line sheen during heavy impact or Overdrive
          if (uImpact > 0.01 || uOverdrive > 0.01) {
            float ang = atan(centered.y, centered.x);
            float rays = pow(abs(sin(ang * 34.0)), 10.0);
            float edgeMask = smoothstep(0.36, 0.74, rad);
            col += vec3(0.38, 0.85, 1.0) * rays * edgeMask * (uImpact * 0.28 + uOverdrive * 0.07);
          }

          // Color-preserving Anime Filmic Highlight Shoulder (keeps 0..0.76 albedos crisp, rolls off >0.76 smoothly)
          vec3 over = max(vec3(0.0), col - vec3(0.74));
          col = min(col, vec3(0.74)) + over / (1.0 + over * 1.45);

          // Gentle anime saturation & daylight clarity lift
          float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
          col = mix(vec3(luma), col, 1.08);

          // Subtle optical corner vignette so HUD typography pops against sky
          col *= 1.0 - smoothstep(0.46, 0.92, rad) * 0.11;

          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }
      `,
    });

    this.quadMesh = new THREE.Mesh(this.quadGeo, this.compositeMat);
    this.quadMesh.frustumCulled = false;
    this.quadScene.add(this.quadMesh);
  }

  private ensureTargets(w: number, h: number) {
    if (this.sceneRt && this.width === w && this.height === h) return;
    this.width = w;
    this.height = h;
    this.sceneRt?.dispose();
    this.bloomRtA?.dispose();
    this.bloomRtB?.dispose();

    this.sceneRt = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      samples: this.samples,
      depthBuffer: true,
    });
    const hw = Math.max(2, Math.floor(w * 0.5));
    const hh = Math.max(2, Math.floor(h * 0.5));
    const qw = Math.max(2, Math.floor(w * 0.25));
    const qh = Math.max(2, Math.floor(h * 0.25));

    this.bloomRtA = new THREE.WebGLRenderTarget(hw, hh, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
    });
    this.bloomRtB = new THREE.WebGLRenderTarget(qw, qh, {
      type: THREE.HalfFloatType,
      depthBuffer: false,
    });
    this.extractMat.uniforms.uTexel.value.set(1 / hw, 1 / hh);
    this.blurMat.uniforms.uTexel.value.set(1 / qw, 1 / qh);
  }

  render(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
    impact: number,
    overdrive: number,
  ) {
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const w = Math.max(2, Math.floor(size.x));
    const h = Math.max(2, Math.floor(size.y));
    this.ensureTargets(w, h);

    renderer.setRenderTarget(this.sceneRt!);
    renderer.clear(true, true, false);
    renderer.render(scene, camera);

    this.quadMesh.material = this.extractMat;
    this.extractMat.uniforms.tInput.value = this.sceneRt!.texture;
    renderer.setRenderTarget(this.bloomRtA!);
    renderer.render(this.quadScene, this.quadCam);

    this.quadMesh.material = this.blurMat;
    this.blurMat.uniforms.tInput.value = this.bloomRtA!.texture;
    renderer.setRenderTarget(this.bloomRtB!);
    renderer.render(this.quadScene, this.quadCam);

    this.quadMesh.material = this.compositeMat;
    this.compositeMat.uniforms.tScene.value = this.sceneRt!.texture;
    this.compositeMat.uniforms.tBloomNear.value = this.bloomRtA!.texture;
    this.compositeMat.uniforms.tBloomWide.value = this.bloomRtB!.texture;
    this.compositeMat.uniforms.uImpact.value = impact;
    this.compositeMat.uniforms.uOverdrive.value = overdrive;
    renderer.setRenderTarget(null);
    if (!renderer.autoClear) renderer.clear(true, true, false);
    renderer.render(this.quadScene, this.quadCam);
  }

  dispose() {
    this.sceneRt?.dispose();
    this.bloomRtA?.dispose();
    this.bloomRtB?.dispose();
    this.quadGeo.dispose();
    this.extractMat.dispose();
    this.blurMat.dispose();
    this.compositeMat.dispose();
  }
}

// Author in local joint coordinates. Keep the silhouette and the ink shell in
// separate batches so the shadow pass only sees the solid surface.
function bakeSculpt(root: THREE.Group, joints: THREE.Group[] = []) {
  const bones = new Set([root, ...joints]);
  const batches: THREE.ShaderMaterial[] = [];
  for (const bone of bones) {
    const parts: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];
    const collect = (node: THREE.Object3D) => {
      for (const child of node.children) {
        if (child instanceof THREE.Group && bones.has(child)) continue;
        if (child instanceof THREE.Mesh && child.material.uniforms?.uBase)
          parts.push(child);
        collect(child);
      }
    };
    collect(bone);
    if (!parts.length) continue;
    bone.updateWorldMatrix(true, true);
    const inverse = bone.matrixWorld.clone().invert();
    const pos: number[] = [],
      normals: number[] = [],
      inks: number[] = [];
    const colors: number[] = [],
      shades: number[] = [],
      rims: number[] = [];
    const faces: number[] = [],
      outlines: number[] = [];
    const v = new THREE.Vector3();
    for (const mesh of parts) {
      const matrix = new THREE.Matrix4().multiplyMatrices(
        inverse,
        mesh.matrixWorld,
      );
      const normal = new THREE.Matrix3().getNormalMatrix(matrix);
      const { position: p, normal: n } = mesh.geometry.attributes;
      const start = pos.length / 3;
      const u = mesh.material.uniforms;
      const ink =
        (
          mesh.children[0] as THREE.Mesh<
            THREE.BufferGeometry,
            THREE.ShaderMaterial
          >
        )?.material?.uniforms?.uThickness?.value ?? 0;
      const light = u.uEmissive.value
        .clone()
        .multiplyScalar(u.uEmissiveStrength.value);
      const base = u.uBase.value.clone().add(light);
      const shade = u.uShadow.value.clone().add(light);
      const rim = u.uRim.value.clone().multiplyScalar(u.uRimStrength.value);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i)
          .applyMatrix4(matrix)
          .toArray(pos, pos.length);
        v.fromBufferAttribute(n, i)
          .applyNormalMatrix(normal)
          .toArray(normals, normals.length);
        colors.push(base.r, base.g, base.b, u.uSpecStrength.value);
        shades.push(shade.r, shade.g, shade.b);
        rims.push(rim.r, rim.g, rim.b, u.uRimPower.value);
        inks.push(ink * 0.66);
      }
      const idx = mesh.geometry.index;
      for (let i = 0; i < (idx?.count ?? p.count); i++) {
        const id = start + (idx ? idx.getX(i) : i);
        faces.push(id);
        if (ink) outlines.push(id);
      }
      mesh.removeFromParent();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute("aBase", new THREE.Float32BufferAttribute(colors, 4));
    geo.setAttribute("aShade", new THREE.Float32BufferAttribute(shades, 3));
    geo.setAttribute("aRim", new THREE.Float32BufferAttribute(rims, 4));
    geo.setIndex(faces);
    const surface = createCelMaterial({ color: 0xffffff }, true);
    const body = new THREE.Mesh(geo, surface);
    body.castShadow = parts.some((p) => p.castShadow);
    bone.add(body);
    batches.push(surface);
    if (outlines.length) {
      const shell = new THREE.BufferGeometry();
      shell.setAttribute("position", geo.attributes.position);
      shell.setAttribute("normal", geo.attributes.normal);
      shell.setAttribute("aInk", new THREE.Float32BufferAttribute(inks, 1));
      shell.setIndex(outlines);
      bone.add(new THREE.Mesh(shell, getOutlineMaterial(-1)));
    }
  }
  return batches;
}

type Point = [number, number, number];
type Section = [y: number, width: number, depth: number, z?: number];

// Elliptical cross sections with optional twist and fabric fluting, bottom to top.
function loft(rows: Section[], sides = 16, pleats = 0) {
  const vertices: number[] = [],
    indices: number[] = [];
  rows.forEach(([y, w, d, z = 0], j) => {
    for (let i = 0; i < sides; i++) {
      const a = (i * 2 * Math.PI) / sides;
      const r = 1 + pleats * Math.cos(6 * a + 4 * y);
      vertices.push(w * r * Math.sin(a), y, z + d * r * Math.cos(a));
      const k = j * sides + i,
        l = j * sides + ((i + 1) % sides);
      if (j) indices.push(k - sides, l - sides, k, l - sides, l, k);
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function seam(
  parent: THREE.Object3D,
  mat: THREE.Material,
  path: Point[],
  width: number,
  end = width,
  steps = 8,
) {
  const mesh = new THREE.Mesh(
    buildTaperedCurveGeometry(
      path.map((p) => new THREE.Vector3(...p)),
      width,
      end,
      steps,
      6,
    ),
    mat,
  );
  parent.add(mesh);
  return mesh;
}

function sculpt(
  parent: THREE.Object3D,
  mat: THREE.Material,
  rows: Section[],
  ink = 0.006,
  sides = 16,
  pleats = 0,
) {
  const mesh = makeCelMesh(loft(rows, sides, pleats), mat, ink);
  parent.add(mesh);
  return mesh;
}

// The face is projected in local millimetres. Keep the sides curved, but
// leave enough of a front plane for both eyes in three-quarter views.
function portraitGeometry() {
  const geo = loft(
    [
      [0.018, 0.002, 0.004, 0.109],
      [0.023, 0.024, 0.028, 0.087],
      [0.038, 0.049, 0.059, 0.065],
      [0.055, 0.071, 0.078, 0.056],
      [0.069, 0.087, 0.091, 0.048],
      [0.075, 0.094, 0.098, 0.044],
      [0.082, 0.1, 0.103, 0.04],
      [0.093, 0.108, 0.109, 0.033],
      [0.103, 0.114, 0.119, 0.025],
      [0.11, 0.119, 0.126, 0.02],
      [0.117, 0.122, 0.13, 0.017],
      [0.135, 0.129, 0.139, 0.01],
      [0.15, 0.133, 0.145, 0.004],
      [0.167, 0.137, 0.15],
      [0.192, 0.139, 0.153],
      [0.224, 0.14, 0.151],
      [0.26, 0.133, 0.14],
      [0.295, 0.11, 0.112],
      [0.33, 0.04, 0.04],
      [0.335, 0.001, 0.001],
    ],
    80,
  );
  const p = geo.attributes.position,
    uv = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    if (z > 0.05) {
      const plane = smooth(0.05, 0.12, z);
      const nose =
        0.018 * Math.exp(-((x / 0.012) ** 2) - ((y - 0.11) / 0.011) ** 2) +
        0.006 * Math.exp(-((x / 0.014) ** 2) - ((y - 0.127) / 0.029) ** 2);
      p.setZ(i, z + plane * (nose + 0.013 * Math.min(1, (x / 0.079) ** 2)));
    }
    uv.push(z > 0 ? 0.5 + x / 0.32 : 0.99, y / 0.36);
  }
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}

function portraitInk() {
  if (typeof window === "undefined" || typeof document === "undefined")
    return null;
  const canvas = document.createElement("canvas");
  canvas.width = 1536;
  canvas.height = 864;
  const c = canvas.getContext("2d");
  if (!c) return null;
  c.scale(2.4, 2.4);
  c.translate(160, 0);
  const fill = (color: string | CanvasGradient, path: string) => {
    c.fillStyle = color;
    c.fill(new Path2D(path));
  };
  const oval = (
    color: string | CanvasGradient,
    x: number,
    y: number,
    w: number,
    h: number,
  ) => {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    c.fill();
  };
  c.fillStyle = "#e8a693";
  c.fillRect(-160, 0, 320, 360);
  fill(
    "#ffdfca",
    "M-128 118 Q-139 228 -100 272 Q-75 305 6 350 Q72 316 103 268 Q135 220 120 127Z",
  );
  fill(
    "#fff0dd",
    "M-90 139 Q-130 207 -94 260 Q-73 302 7 340 Q54 313 78 280 L103 220 L80 133Z",
  );
  fill(
    "#f6c7b1",
    "M-135 128 L-108 213 L-97 165 L-83 178 L-84 154 Q-69 169 -42 167 L-55 157 Q-33 183 -9 188 L-13 166 L10 208 L20 173 L51 171 L49 158 L89 177 L97 165 L113 227 L137 129Z",
  );
  for (const s of [-1, 1]) {
    c.save();
    c.scale(s, 1);
    const blush = c.createRadialGradient(74, 235, 0, 74, 235, 41);
    blush.addColorStop(0, "#ff907346");
    blush.addColorStop(1, "#ff907300");
    oval(blush, 74, 235, 41, 24);
    fill("#ae675e", "M23 199 Q54 173 90 186 Q55 178 23 199");
    fill(
      "#252033",
      "M15 190 Q19 192 26 187 C46 175 77 164 99 169 Q74 164 28 183 L16 184Z",
    );
    const eye = "M21 212 Q46 183 88 194 Q86 226 60 227 Q36 227 21 212";
    fill("#fffcf7", eye);
    c.save();
    c.clip(new Path2D(eye));
    fill("#bbaeb5", "M15 218 Q59 190 97 205 L93 165 H15Z");
    oval("#161628", 54, 206, 17.4, 22);
    const iris = c.createLinearGradient(54, 190, 54, 227);
    iris.addColorStop(0, "#131120");
    iris.addColorStop(0.52, "#343452");
    iris.addColorStop(0.84, "#687b9d");
    iris.addColorStop(1, "#bed9eb");
    oval(iris, 54, 206, 15, 19);
    oval("#111221", 54, 204, 8.3, 14.5);
    fill(
      "#a5d2e6",
      "M41 212 Q45 221 54 221 Q44 222 41 212 M61 220 L68 211 L65 218Z",
    );
    oval("#fff", 54 - s * 9, 199, 4.7, 3.7);
    oval("#fafaff", 54 + s * 9, 216, 2.1, 1.9);
    oval("#a5bad9", 54 - s * 4, 204, 1, 1);
    c.restore();
    fill(
      "#161321",
      "M20 214 Q43 181 87 188 L96 184 L91 191 L97 190 L86 204 L86 195 C64 190 39 195 20 214Z",
    );
    fill(
      "#472f3c",
      "M79 217 L85 213 Q82 218 79 217 M39 224 Q57 230 72 223 Q57 232 39 224",
    );
    fill(
      "#d68e7e",
      "M68 235 L73 229 L70 235 M75 235 L80 229 L77 235 M82 234 L86 229 L84 234",
    );
    c.restore();
  }
  fill("#e7a089", "M1 239 L8 252 L1 257 L3 251 L-2 250Z");
  fill("#955548", "M2 250 L6 251 L2 254Z");
  fill("#fff", "M-5 246 L-1 241 L-2 248Z");
  fill(
    "#602f34",
    "M-27 285 Q-11 279 8 282 L24 284 Q10 283 -3 284 Q-19 283 -27 285",
  );
  fill("#efb8a3", "M-12 291 L12 291 Q4 297 -12 291");
  // Reuse the same face UVs on the second half for a blink. This keeps
  // the inspection animation free of per-frame uploads.
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(canvas, 0, 0, 768, 864, 768, 0, 768, 864);
  c.translate(1152, 0);
  c.scale(2.4, 2.4);
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    fill("#fff0dd", "M17 197 L62 179 L97 181 L101 220 L82 230 L25 230Z");
    fill("#26192a", "M18 212 Q54 225 95 205 Q70 230 18 212Z");
    c.restore();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.repeat.x = 0.5;
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

// Swept locks have a convex crest, a narrow return face and a broken
// reflection band. All strands are baked into the head batch.
function sweptHair(head: THREE.Group, ink: THREE.ShaderMaterial) {
  const tones = [0x151728, 0x21243b, 0x2b304b, 0x383f5b, 0x626e8b].map(
    (color, i) =>
      createCelMaterial({
        color,
        shadowColor: [0x101220, 0x171a2c, 0x22263d, 0x30354c, 0x535c76][i],
        rimStrength: 0.09,
        specStrength: 0.035,
      }),
  );
  const cap = loft(
    [
      [0.051, 0.064, 0.065, -0.07],
      [0.105, 0.134, 0.12, -0.041],
      [0.184, 0.153, 0.155, -0.014],
      [0.245, 0.153, 0.168, -0.008],
      [0.305, 0.135, 0.151, -0.01],
      [0.344, 0.097, 0.115, -0.016],
      [0.365, 0.048, 0.062, -0.017],
      [0.37, 0.001, 0.001, -0.02],
    ],
    40,
  );
  head.add(makeCelMesh(cap, ink, 0.003));
  function lock(
    points: Point[],
    width: number,
    angle: number,
    tone: number,
    glint = 0,
  ) {
    const curve = new THREE.CatmullRomCurve3(
      points.map((p) => new THREE.Vector3(...p).multiplyScalar(0.001)),
    );
    const radial = new THREE.Vector3(Math.sin(angle), 0.1, Math.cos(angle));
    const sample = (t: number, u: number, h: number) => {
      const p = curve.getPoint(t),
        tan = curve.getTangent(t);
      const across = new THREE.Vector3().crossVectors(radial, tan).normalize();
      const normal = new THREE.Vector3().crossVectors(tan, across);
      const r =
        width *
        0.001 *
        (0.005 + 0.995 * Math.sin(Math.PI * Math.pow(t, 0.81)) ** 0.84);
      return p.addScaledVector(across, u * r).addScaledVector(normal, h * r);
    };
    const pos: number[] = [],
      tri: number[] = [];
    const section = [
      [-1, 0],
      [-0.43, 0.32],
      [0.14, 0.45],
      [0.76, 0.2],
      [1, 0],
      [0, -0.33],
    ];
    for (let j = 0; j <= 16; j++)
      for (let k = 0; k < 6; k++) {
        const [u, h] = section[k];
        sample(j / 16, u, h).toArray(pos, pos.length);
        const a = j * 6 + k,
          b = j * 6 + ((k + 1) % 6);
        if (j) tri.push(a - 6, a, b - 6, b - 6, a, b);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(tri);
    g.computeVertexNormals();
    head.add(makeCelMesh(g, tones[tone], 0.0024));
    if (!glint) return;
    glint += 0.025 * Math.sin(angle * 13);
    for (const [u, v, t, len, mat] of [
      [-0.4, 0.1, glint, 0.031, 3],
      [
        0.18,
        0.23 + 0.2 * Math.abs(Math.sin(angle * 7)),
        glint + 0.01,
        0.019,
        4,
      ],
      [-0.52, -0.47, glint + 0.07, 0.105, 3],
    ]) {
      const patch = new THREE.BufferGeometry();
      const verts: number[] = [];
      for (const [a, b] of [
        [u, t],
        [u + 0.03, t + len],
        [v, t + 0.002],
        [v, t - len * 0.65],
      ]) {
        sample(b, a, 0.49 - Math.abs(a - 0.14) * 0.26).toArray(
          verts,
          verts.length,
        );
      }
      patch.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(verts, 3),
      );
      patch.setIndex([0, 1, 2, 0, 2, 3]);
      patch.computeVertexNormals();
      head.add(new THREE.Mesh(patch, tones[mat]));
    }
  }
  // Occipital layers sweep away from the part and break the silhouette.
  for (const side of [-1, 1])
    for (let i = 0; i < 12; i++) {
      const a = side * (1.13 + i * 0.181),
        wave = Math.sin(i * 7.4 + side * 0.8);
      const polar = (d: number, y: number, turn: number): Point => [
        Math.sin(a + turn) * d,
        y,
        Math.cos(a + turn) * d - 13,
      ];
      lock(
        [
          [-30, 362, -24],
          polar(112, 330 + wave * 12, -0.34),
          polar(164, 226 + wave * 22, -0.15),
          polar(148 + wave * 21, 72 + 29 * wave, 0.06),
        ],
        39,
        a,
        i % 2,
        0.51,
      );
      lock(
        [
          [-30, 365, -14],
          polar(108, 346, -0.51),
          polar(166, 278 + wave * 13, -0.18),
          polar(182 + wave * 18, 175 + wave * 44, 0.15),
        ],
        37,
        a,
        i % 3,
        0.61,
      );
    }
  for (const s of [-1, 1]) {
    lock(
      [
        [-25, 358, 32],
        [s * 102, 310, 99],
        [s * 147, 213, 90],
        [s * 124, 86, 88],
      ],
      35,
      s * 0.97,
      1,
      0.49,
    );
    lock(
      [
        [-23, 357, 35],
        [s * 110, 300, 102],
        [s * 130, 216, 117],
        [s * 146, 124, 92],
      ],
      27,
      s * 0.87,
      0,
      0.54,
    );
    lock(
      [
        [-23, 356, 42],
        [s * 91, 313, 126],
        [s * 110, 235, 130],
        [s * 110, 132, 116],
      ],
      25,
      s * 0.73,
      1,
      0.6,
    );
  }
  lock(
    [
      [-40, 350, 60],
      [-97, 307, 119],
      [-121, 243, 125],
      [-151, 188, 113],
    ],
    33,
    -0.56,
    1,
    0.56,
  );
  lock(
    [
      [-27, 357, 58],
      [-71, 311, 137],
      [-88, 235, 161],
      [-108, 166, 130],
    ],
    34,
    -0.38,
    2,
    0.57,
  );
  lock(
    [
      [-10, 357, 58],
      [69, 317, 130],
      [103, 246, 149],
      [126, 177, 105],
    ],
    33,
    0.47,
    1,
    0.55,
  );
  lock(
    [
      [-22, 355, 75],
      [35, 325, 144],
      [78, 251, 169],
      [99, 184, 128],
    ],
    37,
    0.36,
    2,
    0.54,
  );
  lock(
    [
      [-26, 364, 48],
      [-55, 317, 150],
      [-55, 253, 179],
      [-82, 189, 155],
    ],
    32,
    -0.25,
    1,
    0.59,
  );
  lock(
    [
      [-26, 361, 63],
      [8, 324, 153],
      [44, 253, 184],
      [68, 211, 161],
    ],
    35,
    0.23,
    1,
    0.59,
  );
  lock(
    [
      [-24, 360, 58],
      [-36, 317, 155],
      [-34, 243, 188],
      [-49, 185, 165],
    ],
    26,
    -0.16,
    2,
    0.51,
  );
  lock(
    [
      [-27, 359, 72],
      [-16, 313, 166],
      [16, 248, 192],
      [23, 163, 166],
    ],
    36,
    0.08,
    1,
    0.58,
  );
  lock(
    [
      [-34, 360, 63],
      [-32, 303, 176],
      [-14, 226, 193],
      [-17, 156, 165],
    ],
    20,
    -0.06,
    1,
    0.56,
  );
  lock(
    [
      [-21, 360, 67],
      [-28, 313, 172],
      [-8, 247, 202],
      [7, 134, 166],
    ],
    21,
    0,
    2,
    0.55,
  );
  for (const s of [-1, 1]) {
    lock(
      [
        [-12, 353, 65],
        [s * 72, 309, 149],
        [s * 125, 246, 137],
        [s * 165, 161, 87],
      ],
      10,
      s * 0.65,
      2,
    );
    lock(
      [
        [s * 22, 351, 62],
        [s * 108, 307, 130],
        [s * 130, 215, 118],
        [s * 117, 95, 98],
      ],
      12,
      s * 0.72,
      2,
    );
    lock(
      [
        [0, 357, -35],
        [s * 125, 318, -98],
        [s * 166, 227, -83],
        [s * 202, 197, -63],
      ],
      18,
      s * 1.97,
      1,
    );
    lock(
      [
        [0, 351, -25],
        [s * 103, 321, -115],
        [s * 145, 256, -128],
        [s * 184, 232, -109],
      ],
      13,
      s * 2.35,
      2,
    );
  }
  lock(
    [
      [-27, 350, 44],
      [-55, 377, 9],
      [-98, 358, -7],
      [-147, 312, -32],
    ],
    13,
    -0.92,
    1,
  );
  lock(
    [
      [-50, 356, 14],
      [6, 373, 23],
      [64, 363, 18],
      [124, 328, 0],
    ],
    16,
    1.2,
    1,
  );
}

function makeCelMesh(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  outlineThickness = 0.014,
  castShadow = true,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = castShadow;
  if (outlineThickness > 0) {
    const outline = new THREE.Mesh(geo, getOutlineMaterial(outlineThickness));
    outline.castShadow = false;
    outline.receiveShadow = false;
    mesh.add(outline);
  }
  return mesh;
}

/**
 * Procedural Tapered 3D Curve Tube Builder (for sculpted anime hair locks, spiral horns, tails, claws!)
 */
function buildTaperedCurveGeometry(
  points: THREE.Vector3[],
  radiusStart: number,
  radiusEnd: number,
  tubularSegments = 12,
  radialSegments = 7,
  flattenZ = 1.0,
  ridge = 0,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  const P = new THREE.Vector3();
  const N = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const u = i / tubularSegments;
    curve.getPointAt(u, P);
    // Smooth organic taper curve
    const r =
      THREE.MathUtils.lerp(radiusStart, radiusEnd, Math.pow(u, 1.15)) *
      (1 + ridge * Math.cos((i * Math.PI) / 2));
    const normal = frames.normals[i];
    const binormal = frames.binormals[i];

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);

      N.x = cos * normal.x + sin * binormal.x * flattenZ;
      N.y = cos * normal.y + sin * binormal.y * flattenZ;
      N.z = cos * normal.z + sin * binormal.z * flattenZ;
      positions.push(P.x + r * N.x, P.y + r * N.y, P.z + r * N.z);
      N.addScaledVector(binormal, sin * (1 / flattenZ - flattenZ)).normalize();
      normals.push(N.x, N.y, N.z);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  return geo;
}

/**
 * Canonical Extruded Sword Builders: Elucidator (阐释者) & Dark Repulser (逐暗者)
 */
function buildElucidatorGroup(): {
  root: THREE.Group;
  baseNode: THREE.Object3D;
  tipNode: THREE.Object3D;
} {
  const root = new THREE.Group();
  const obsidianMat = createCelMaterial({
    color: 0x1c212b,
    shadowColor: 0x0d1016,
    rimColor: 0x9ad8ff,
    rimStrength: 0.55,
    specStrength: 0.75,
  });
  const silverMat = createCelMaterial({
    color: 0xdce6f2,
    shadowColor: 0x8999b0,
    rimColor: 0xffffff,
    specStrength: 0.9,
  });

  // Sculpted Grip + Pommel
  const grip = makeCelMesh(
    new THREE.CylinderGeometry(0.022, 0.02, 0.24, 8),
    obsidianMat,
    0.006,
  );
  root.add(grip);

  const pommel = makeCelMesh(
    new THREE.OctahedronGeometry(0.04, 0),
    silverMat,
    0.006,
  );
  pommel.position.y = -0.14;
  root.add(pommel);

  // Iconic Asymmetrical Winged Crossguard + Right Knuckle-Bow Loop
  const guardShape = new THREE.Shape();
  guardShape.moveTo(-0.18, 0.11);
  guardShape.lineTo(-0.06, 0.15);
  guardShape.lineTo(0.06, 0.15);
  guardShape.lineTo(0.2, 0.21);
  guardShape.lineTo(0.16, 0.12);
  guardShape.lineTo(0.09, 0.09);
  guardShape.lineTo(0.11, -0.02);
  guardShape.lineTo(0.07, -0.04);
  guardShape.lineTo(0.07, 0.08);
  guardShape.lineTo(-0.07, 0.09);
  guardShape.closePath();

  const guardGeo = new THREE.ExtrudeGeometry(guardShape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 1,
  });
  guardGeo.translate(0, 0, -0.016);
  root.add(makeCelMesh(guardGeo, obsidianMat, 0.007));

  for (const s of [-1, 1]) {
    seam(
      root,
      silverMat,
      [
        [0.175, 0.188, 0.025 * s],
        [0.083, 0.136, 0.027 * s],
        [0, 0.123, 0.028 * s],
        [-0.14, 0.114, 0.026 * s],
      ],
      0.0035,
      0.0016,
    );
    for (let i = 0; i < 3; i++) {
      const stud = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.007),
        silverMat,
      );
      stud.position.set(0.086, 0.009 + i * 0.024, s * 0.025);
      root.add(stud);
    }
  }
  // Silver Ricasso Ring Inlay
  const ring = makeCelMesh(
    new THREE.TorusGeometry(0.045, 0.01, 6, 14),
    silverMat,
    0,
    false,
  );
  ring.position.set(0, 0.18, 0);
  root.add(ring);

  // Tapered Diamond-Bevel Blade Core (Obsidian) + Razor Silver Edge Strip
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.042, 0.15);
  bladeShape.lineTo(0.042, 0.15);
  bladeShape.lineTo(0.036, 1.18);
  bladeShape.lineTo(0, 1.38);
  bladeShape.lineTo(-0.036, 1.18);
  bladeShape.closePath();

  const silverEdgeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.008,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.009,
    bevelSegments: 1,
  });
  silverEdgeGeo.translate(0, 0, -0.004);
  root.add(makeCelMesh(silverEdgeGeo, silverMat, 0.008));

  const blackCoreGeo = loft(
    [
      [0.14, 0.033, 0.012],
      [0.28, 0.037, 0.024],
      [1.16, 0.029, 0.018],
      [1.344, 0.001, 0.001],
    ],
    4,
  );
  for (const z of [-1, 1]) {
    seam(
      root,
      silverMat,
      [
        [0, 0.196, z * 0.022],
        [0, 0.306, z * 0.025],
        [0, 0.417, z * 0.022],
      ],
      0.004,
      0.001,
    );
    seam(
      root,
      silverMat,
      [
        [-0.022, 0.267, z * 0.025],
        [0, 0.262, z * 0.026],
        [0.022, 0.267, z * 0.025],
      ],
      0.003,
    );
  }
  const blackCore = new THREE.Mesh(blackCoreGeo, obsidianMat);
  blackCore.castShadow = true;
  root.add(blackCore);

  const baseNode = new THREE.Object3D();
  baseNode.position.set(0, 0.16, 0);
  const tipNode = new THREE.Object3D();
  tipNode.position.set(0, 1.38, 0);
  root.add(baseNode, tipNode);

  return { root, baseNode, tipNode };
}

function buildDarkRepulserGroup(): {
  root: THREE.Group;
  baseNode: THREE.Object3D;
  tipNode: THREE.Object3D;
} {
  const root = new THREE.Group();
  const aquaBladeMat = createCelMaterial({
    color: 0x62ebd8,
    shadowColor: 0x24999c,
    rimColor: 0xd8ffff,
    rimStrength: 0.65,
    specStrength: 0.95,
    emissive: 0x189ab4,
    emissiveStrength: 0.18,
  });
  const tealHiltMat = createCelMaterial({
    color: 0x2b7d78,
    shadowColor: 0x174849,
    specStrength: 0.6,
  });
  const rubyGemMat = createCelMaterial({
    color: 0x1cc4e0,
    emissive: 0x56f2ff,
    emissiveStrength: 0.55,
  });

  const grip = makeCelMesh(
    new THREE.CylinderGeometry(0.022, 0.02, 0.24, 8),
    tealHiltMat,
    0.006,
  );
  root.add(grip);

  const pommel = makeCelMesh(
    new THREE.OctahedronGeometry(0.042, 0),
    aquaBladeMat,
    0.006,
  );
  pommel.position.y = -0.14;
  root.add(pommel);

  // Twin Dragon-Wing Aquamarine Crossguard
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0.09);
  wingShape.lineTo(0.21, 0.22);
  wingShape.lineTo(0.14, 0.12);
  wingShape.lineTo(0.18, 0.08);
  wingShape.lineTo(0.05, 0.12);
  wingShape.lineTo(0, 0.22);
  wingShape.lineTo(-0.05, 0.12);
  wingShape.lineTo(-0.18, 0.08);
  wingShape.lineTo(-0.14, 0.12);
  wingShape.lineTo(-0.21, 0.22);
  wingShape.closePath();

  const wingGeo = new THREE.ExtrudeGeometry(wingShape, {
    depth: 0.03,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 1,
  });
  wingGeo.translate(0, 0, -0.015);
  root.add(makeCelMesh(wingGeo, aquaBladeMat, 0.007));

  const gem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.036, 0),
    rubyGemMat,
  );
  gem.position.set(0, 0.145, 0);
  gem.scale.set(1, 1.3, 0.9);
  root.add(gem);

  const bevel = createCelMaterial({
    color: 0xe5ffff,
    shadowColor: 0x87e4ed,
    specStrength: 0.64,
  });
  for (const s of [-1, 1]) {
    for (const q of [-1, 1]) {
      seam(
        root,
        bevel,
        [
          [0.166 * q, 0.182, s * 0.024],
          [0.084 * q, 0.154, s * 0.027],
          [0.031 * q, 0.208, s * 0.025],
        ],
        0.004,
        0.002,
      );
      seam(
        root,
        tealHiltMat,
        [
          [0.126 * q, 0.131, s * 0.024],
          [0.057 * q, 0.137, s * 0.029],
          [0.018 * q, 0.156, s * 0.029],
        ],
        0.009,
        0.002,
      );
      seam(
        root,
        bevel,
        [
          [0.04 * q, 0.214, s * 0.014],
          [0.034 * q, 0.839, s * 0.015],
          [0.032 * q, 1.157, s * 0.014],
        ],
        0.0038,
        0.001,
      );
    }
    const stone = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.023),
      tealHiltMat,
    );
    stone.position.set(0, 0.141, 0.034 * s);
    stone.scale.y = 1.6;
    root.add(stone);
  }
  // Faceted Crystalline Aquamarine Blade
  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(-0.044, 0.16);
  bladeShape.lineTo(0.044, 0.16);
  bladeShape.lineTo(0.034, 1.16);
  bladeShape.lineTo(0, 1.37);
  bladeShape.lineTo(-0.034, 1.16);
  bladeShape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
    depth: 0.012,
    bevelEnabled: true,
    bevelThickness: 0.007,
    bevelSize: 0.008,
    bevelSegments: 1,
  });
  bladeGeo.translate(0, 0, -0.006);
  root.add(makeCelMesh(bladeGeo, aquaBladeMat, 0.008));

  sculpt(
    root,
    rubyGemMat,
    [
      [0.185, 0.012, 0.02],
      [0.32, 0.031, 0.029],
      [1.112, 0.016, 0.019],
      [1.324, 0.001, 0.001],
    ],
    0,
    4,
  );
  for (const s of [-1, 1]) {
    seam(
      root,
      tealHiltMat,
      [
        [s * 0.18, 0.185, 0],
        [s * 0.07, 0.148, 0],
        [0, 0.283, 0],
      ],
      0.019,
      0.006,
    );
    seam(
      root,
      aquaBladeMat,
      [
        [0, 0.256, s * 0.029],
        [0, 0.681, s * 0.024],
        [0, 1.218, s * 0.013],
      ],
      0.005,
      0.001,
    );
  }
  const baseNode = new THREE.Object3D();
  baseNode.position.set(0, 0.16, 0);
  const tipNode = new THREE.Object3D();
  tipNode.position.set(0, 1.37, 0);
  root.add(baseNode, tipNode);

  return { root, baseNode, tipNode };
}

// ============================================================================
// Dynamic 3D Sword Trail Ribbons, Flying Crescent Slash Waves & Hit Sparks
// ============================================================================

class BladeTrailRibbon {
  public mesh: THREE.Mesh;
  private geo: THREE.BufferGeometry;
  private positions: Float32Array;
  private alphas: Float32Array;
  private historyBase: THREE.Vector3[] = [];
  private historyTip: THREE.Vector3[] = [];
  private readonly segments: number;
  private mat: THREE.ShaderMaterial;

  constructor(segments: number, colorHex: number, coreHex: number) {
    this.segments = segments;
    const vertCount = segments * 2;
    this.positions = new Float32Array(vertCount * 3);
    this.alphas = new Float32Array(vertCount);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];

    for (let i = 0; i < segments; i++) {
      const u = i / Math.max(1, segments - 1);
      uvs[i * 4] = u;
      uvs[i * 4 + 1] = 0;
      uvs[i * 4 + 2] = u;
      uvs[i * 4 + 3] = 1;
      if (i < segments - 1) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
      this.historyBase.push(new THREE.Vector3());
      this.historyTip.push(new THREE.Vector3());
    }

    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute(
      "position",
      new THREE.BufferAttribute(this.positions, 3),
    );
    this.geo.setAttribute("aAlpha", new THREE.BufferAttribute(this.alphas, 1));
    this.geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    this.geo.setIndex(indices);

    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
      uniforms: {
        uColor: { value: new THREE.Color(colorHex) },
        uCore: { value: new THREE.Color(coreHex) },
        uIntensity: { value: 0.0 },
      },
      vertexShader: `
        attribute float aAlpha;
        varying vec2 vUv;
        varying float vAlpha;
        void main() {
          vUv = uv;
          vAlpha = aAlpha;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform vec3 uCore;
        uniform float uIntensity;
        varying vec2 vUv;
        varying float vAlpha;
        void main() {
          float headFade = pow(1.0 - vUv.x, 1.2);
          float sheath = smoothstep(0.32, 0.86, vUv.y);
          float hotCore = smoothstep(0.76, 0.985, vUv.y);
          float razorTip = smoothstep(0.93, 0.996, vUv.y);
          float innerVein = 0.52 * (1.0 - smoothstep(0.0, 0.024, abs(vUv.y - 0.72)));
          vec3 hdrCore = uCore * 2.35 + vec3(0.5, 0.8, 1.0) * razorTip;
          vec3 col = mix(uColor * 1.15, hdrCore, clamp(hotCore * 0.88 + razorTip * 0.5, 0.0, 1.0));
          float alpha = clamp(headFade * (sheath * 0.72 + razorTip * 0.95 + innerVein) * vAlpha * uIntensity, 0.0, 0.96);
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(col, alpha);
          #include <colorspace_fragment>
        }
      `,
    });

    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
  }

  setColors(colorHex: number, coreHex: number) {
    this.mat.uniforms.uColor.value.setHex(colorHex);
    this.mat.uniforms.uCore.value.setHex(coreHex);
  }

  reset(pos: THREE.Vector3) {
    for (let i = 0; i < this.segments; i++) {
      this.historyBase[i].copy(pos);
      this.historyTip[i].copy(pos);
      this.alphas[i * 2] = 0;
      this.alphas[i * 2 + 1] = 0;
    }
    this.mat.uniforms.uIntensity.value = 0;
  }

  pushSample(
    baseWorld: THREE.Vector3,
    tipWorld: THREE.Vector3,
    activeStrength: number,
    dt: number,
  ) {
    const fade = Math.exp(-dt * 13);
    if (this.historyBase[0].distanceToSquared(baseWorld) > 4)
      this.reset(baseWorld);
    for (let i = this.segments - 1; i > 0; i--) {
      this.historyBase[i].copy(this.historyBase[i - 1]);
      this.historyTip[i].copy(this.historyTip[i - 1]);
      this.alphas[i * 2] = this.alphas[(i - 1) * 2] * fade;
      this.alphas[i * 2 + 1] = this.alphas[(i - 1) * 2 + 1] * fade;
    }
    this.historyBase[0].copy(baseWorld);
    this.historyTip[0].copy(tipWorld);
    this.alphas[0] = activeStrength;
    this.alphas[1] = activeStrength;

    for (let i = 0; i < this.segments; i++) {
      const b = this.historyBase[i];
      const t = this.historyTip[i];
      const o = i * 6;
      this.positions[o] = b.x;
      this.positions[o + 1] = b.y;
      this.positions[o + 2] = b.z;
      this.positions[o + 3] = t.x;
      this.positions[o + 4] = t.y;
      this.positions[o + 5] = t.z;
    }
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
    this.mesh.visible =
      activeStrength > 0.01 || this.mat.uniforms.uIntensity.value > 0.01;
    this.mat.uniforms.uIntensity.value = Math.max(
      activeStrength,
      this.mat.uniforms.uIntensity.value * fade,
    );
  }

  dispose() {
    this.geo.dispose();
    this.mat.dispose();
  }
}

interface SlashCrescentWave {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  vel: THREE.Vector3;
  age: number;
  life: number;
  growSpeed: number;
}

interface PhantomAfterimage {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  parts: THREE.Mesh[];
  age: number;
  life: number;
}

interface PolygonShard {
  mesh: THREE.Object3D;
  color: number;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  age: number;
  life: number;
}

interface ShockRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  life: number;
  startScale: number;
  endScale: number;
}

interface FloatingDamageItem {
  id: number;
  worldPos: THREE.Vector3;
  value: string;
  kind: "normal" | "crit" | "skill" | "parry" | "player" | "heal";
  age: number;
  life: number;
}

interface HitFlareItem {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  age: number;
  life: number;
  maxScale: number;
}

interface BossWaveProjectile {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  age: number;
  life: number;
  damage: number;
}

type EnemyKind = "boar" | "kobold" | "knight" | "golem" | "gleam_eyes";

interface EnemyEntity {
  polearm?: THREE.Group;
  costume?: {
    model: THREE.Group;
    update: (dt: number, moving: boolean, hit: number) => void;
    release: () => void;
  };
  id: number;
  kind: EnemyKind;
  nameZh: string;
  nameEn: string;
  isBoss: boolean;
  enraged: boolean;
  enrageMats?: THREE.ShaderMaterial[];
  bars: number;
  root: THREE.Group;
  torso: THREE.Group;
  headGroup: THREE.Group;
  jawGroup: THREE.Group | null;
  rightArm: THREE.Group;
  rightForearm: THREE.Group;
  leftArm: THREE.Group;
  rightLeg: THREE.Group;
  leftLeg: THREE.Group;
  tailGroup: THREE.Group | null;
  celMats: THREE.ShaderMaterial[];
  telegraphOuter: THREE.Mesh;
  telegraphInner: THREE.Mesh;
  telegraphMat: THREE.MeshBasicMaterial;
  hp: number;
  maxHp: number;
  radius: number;
  chestHeight: number;
  speed: number;
  attackRange: number;
  attackDamage: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  state: "chase" | "windup" | "strike" | "recover" | "stagger";
  stateTimer: number;
  windupDuration: number;
  attackCooldown: number;
  attackPattern: "charge" | "cleave" | "slam" | "wave";
  hitFlash: number;
  animSeed: number;
}

const UP = new THREE.Vector3(0, 1, 0);
const CUT_PLANES = [0.66, -0.53, 0.12, -0.81, 0.93, -0.18];
const BASIC_BEATS = [[0.112], [0.108], [0.155], [0.223]];
const SKILL_BEATS = [
  [0.195],
  [0.255],
  [0.181, 0.312, 0.443, 0.574],
  [
    0.19, 0.31, 0.425, 0.53, 0.63, 0.73, 0.82, 0.91, 1.0, 1.084, 1.168, 1.252,
    1.336, 1.42, 1.548, 1.814,
  ],
];

const SKILL_COOLDOWNS: [number, number, number, number] = [2.4, 4.6, 6.8, 10.5];
const SKILL_SP_COSTS: [number, number, number, number] = [14, 24, 32, 48];
const SKILL_NAMES: Array<{ zh: string; en: string; slot: number }> = [
  { zh: "倾斜斩 · SLANT", en: "SWORD SKILL // SLANT", slot: 1 },
  { zh: "锐爪 · VORPAL STRIKE", en: "SWORD SKILL // VORPAL STRIKE", slot: 2 },
  {
    zh: "水平四方斩 · HORIZONTAL SQUARE",
    en: "SWORD SKILL // HORIZONTAL SQUARE",
    slot: 3,
  },
  {
    zh: "星爆气流斩 · STARBURST STREAM",
    en: "DUAL BLADES // STARBURST STREAM",
    slot: 4,
  },
];

function createCrescentArcGeometry(): THREE.BufferGeometry {
  // Razor-sharp tapered crescent moon blade-wave geometry in XZ plane facing +Z
  const segs = 24;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const arcSpan = Math.PI * 0.88;

  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const ang = (u - 0.5) * arcSpan;
    const taper = Math.sin(u * Math.PI); // thick in center, needle-sharp at both crescent tips!
    const rOuter = 1.65;
    const rInner = 1.65 - 0.62 * Math.pow(taper, 0.75);

    const s = Math.sin(ang);
    const c = Math.cos(ang);

    positions.push(s * rInner, 0, c * rInner);
    uvs.push(u, 0);
    positions.push(s * rOuter, 0, c * rOuter);
    uvs.push(u, 1);

    if (i < segs) {
      const a = i * 2;
      const b = a + 1;
      const cIdx = a + 2;
      const d = a + 3;
      indices.push(a, b, cIdx, b, d, cIdx);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function createArenaStoneTexture(): THREE.DataTexture {
  const size = 384;
  const data = new Uint8Array(size * size * 4);
  const half = size * 0.5;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const r = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);

      const grain =
        Math.sin(x * 0.14 + Math.cos(y * 0.11) * 2.0) * 3.0 +
        Math.cos(y * 0.19 - x * 0.09) * 2.2;

      const vein = Math.sin(r * 33 + Math.cos(ang * 7) * 0.48 + grain * 0.107);
      const marble = grain * 0.87 - 5 * smooth(0.91, 1, vein);
      const R = 238 + marble,
        G = 242 + marble,
        B = 247 + marble;
      const idx = (y * size + x) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round(R)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(G)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round(B)));
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export class WildernessStage {
  public readonly scene = new THREE.Scene();
  public readonly camera = new THREE.PerspectiveCamera(45, 16 / 9, 0.2, 340);

  public walkProgress = 0.42;
  public targetWalk = 0.42;
  public overcastMode = false;
  public assetLoaded = true;
  public hoveredInteractive: string | null = null;
  public onSfx?: (cue: SaoSfxCue) => void;

  private onInteract?: (notice: WildernessInteractionNotice) => void;
  private width = 1280;
  private height = 720;

  // Sky, Lighting & Floating Castle World
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private skyMat!: THREE.ShaderMaterial;
  private floatingRingsGroup = new THREE.Group();
  private cloudRingGroup = new THREE.Group();
  private teleportCrystalGroup = new THREE.Group();
  private gate = new THREE.Group();
  private arcadeDepth = { value: 0 };
  private astrolabeRingA!: THREE.Mesh;
  private astrolabeRingB!: THREE.Mesh;
  private dataMotesGeo!: THREE.BufferGeometry;
  private dataMotesBase!: Float32Array;
  private arenaTex!: THREE.DataTexture;
  private crescentGeo!: THREE.BufferGeometry;
  private hitFlareGeo!: THREE.BufferGeometry;
  private shardBatch!: THREE.InstancedMesh;
  private composer: SaoAnimeComposer;
  private cloudMat?: THREE.ShaderMaterial;
  private sunBeamMat?: THREE.ShaderMaterial;

  // Articulated swordsman with independent ankles, wrists and coat panels
  private playerRoot = new THREE.Group();
  private playerPelvis = new THREE.Group(); // Vertical jump & crouch height
  private playerSpine = new THREE.Group(); // Torso twist & forward sprint lean
  private portraitMap: THREE.CanvasTexture | null = null;
  private playerHead = new THREE.Group();
  private playerShoulderR = new THREE.Group();
  private playerElbowR = new THREE.Group();
  private playerWristR = new THREE.Group();
  private playerShoulderL = new THREE.Group();
  private playerElbowL = new THREE.Group();
  private playerWristL = new THREE.Group();
  private playerHipR = new THREE.Group();
  private playerKneeR = new THREE.Group();
  private ankleR = new THREE.Group();
  private ankleL = new THREE.Group();
  private playerHipL = new THREE.Group();
  private playerKneeL = new THREE.Group();
  private coatTailCenter = new THREE.Group();
  private coatTailLeft = new THREE.Group();
  private coatTailRight = new THREE.Group();

  private rightBladeBase!: THREE.Object3D;
  private rightBladeTip!: THREE.Object3D;
  private leftBladeBase!: THREE.Object3D;
  private leftBladeTip!: THREE.Object3D;
  private trailRight!: BladeTrailRibbon;
  private trailLeft!: BladeTrailRibbon;
  private playerAuraRing!: THREE.Mesh;
  private playerAuraMat!: THREE.MeshBasicMaterial;
  private parryShieldMesh!: THREE.Mesh;
  private parryShieldMat!: THREE.MeshBasicMaterial;
  private parryShieldTimer = 0;

  // Player Combat State
  private playerPos = new THREE.Vector3(0, 0, 5.4);
  private playerVel = new THREE.Vector3();
  private playerJumpY = 0;
  private playerYaw = Math.PI;
  private playerLevel = 78;
  private playerHp = 14200;
  private playerMaxHp = 14200;
  private playerSp = 100;
  private playerMaxSp = 100;
  private floorNumber = 74;
  private waveNumber = 1;
  private readonly maxWaves = 3;
  private comboCount = 0;
  private comboTimer = 0;
  private comboStep = 0;
  private scoreCol = 12500;
  private scoreExp = 48600;
  private weaponLevel = 0;
  private healCrystals = 3;
  private readonly maxHealCrystals = 5;
  private overdriveGauge = 38;
  private overdriveTimer = 0;
  private impactPulse = 0;
  private bossCamBlend = 0;
  private hitFlares: HitFlareItem[] = [];
  private bossWaves: BossWaveProjectile[] = [];
  private swordEdgeMats: THREE.ShaderMaterial[] = [];

  private attackAnimTimer = 0;
  private attackAnimDuration = 0.28;
  private activeSkillIdx = -1;
  private skillBannerIdx = -1;
  private skillBannerTimer = 0;
  private beat = 0;
  private lungeDistance = 0;
  private cutOrigin = new THREE.Vector3();
  private recoil = 0;
  private chainWindow = 0;
  private queuedSlash = false;
  private reduced = false;
  private paused = false;
  private inspect = false;
  private inspectionYaw = 0;
  private inspectClose = false;
  private inspectBlend = 0;
  public setPortraitView(closeUp: boolean) {
    this.inspectClose = closeUp;
  }
  private trailClock = 0;
  private skillCooldowns: [number, number, number, number] = [0, 0, 0, 0];
  private dodgeCooldown = 0;
  private dodgeTimer = 0;
  private parryWindowTimer = 0;
  private parryPoseTimer = 0;
  private invulnTimer = 0;
  private hitStopTimer = 0;
  private cameraShake = 0;
  private cameraFovPunch = 0;
  private walkCycle = 0;
  private sprintBlend = 0;

  // Input State
  private keysDown = new Set<string>();
  private externalMove = new THREE.Vector2();
  private clickMoveTarget: THREE.Vector3 | null = null;
  private keyboardBound = false;
  private _onKeyDown?: (e: KeyboardEvent) => void;
  private _onKeyUp?: (e: KeyboardEvent) => void;
  private _onBlur?: () => void;

  // Dynamic Combat VFX Pools
  private enemies: EnemyEntity[] = [];
  private nextEnemyId = 1;
  private lockedEnemyId = -1;
  private crescentWaves: SlashCrescentWave[] = [];
  private afterimages: PhantomAfterimage[] = [];
  private ghostInverse = new THREE.Matrix4();
  private ghostTransform = new THREE.Matrix4();
  private ghostVertex = new THREE.Vector3();
  private sparkPool = Array.from({ length: 80 }, () => ({
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    life: 0,
  }));
  private sparkCursor = 0;
  private sparkMesh!: THREE.InstancedMesh;
  private sparkColor = new THREE.Color();
  private sparkPose = new THREE.Object3D();
  private cracks!: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private crackTime = 0;
  private shards: PolygonShard[] = [];
  private shockRings: ShockRing[] = [];
  private squareFrameMesh!: THREE.LineSegments;
  private squareFrameMat!: THREE.LineBasicMaterial;
  private squareFrameTimer = 0;
  private vorpalBeamMesh!: THREE.Mesh;
  private vorpalBeamMat!: THREE.MeshBasicMaterial;
  private vorpalBeamTimer = 0;

  // Wave & Banner State
  private phase: "combat" | "wave_transition" | "victory" | "defeated" =
    "combat";
  private phaseTimer = 0;
  private banner: {
    zh: string;
    en: string;
    subZh: string;
    subEn: string;
  } | null = null;
  private bannerTimer = 0;
  private floatingDamages: FloatingDamageItem[] = [];
  private nextDamageId = 1;

  // Scratch vectors
  private _tmpVecA = new THREE.Vector3();
  private _tmpVecB = new THREE.Vector3();
  private _tmpVecC = new THREE.Vector3();
  private _tmpVecD = new THREE.Vector3();
  private _raycaster = new THREE.Raycaster();
  private _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  constructor(
    _maxSamples = 4,
    onReady?: () => void,
    onInteract?: (notice: WildernessInteractionNotice) => void,
  ) {
    this.onInteract = onInteract;
    this.composer = new SaoAnimeComposer(_maxSamples);
    this.shardBatch = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.18),
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0.94,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
      96,
    );
    this.shardBatch.count = 0;
    this.shardBatch.visible = false;
    this.shardBatch.frustumCulled = false;
    this.shardBatch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.shardBatch);
    this.crescentGeo = createCrescentArcGeometry();
    this.hitFlareGeo = new THREE.PlaneGeometry(1, 1);

    this._buildSkyAndLighting();
    this._buildAincradSanctum();
    this._buildSculptedKirito();
    this._buildSkillVfxMeshes();
    this._animateKiritoSkeleton(0, 0.3);
    this.trailLeft.mesh.visible = this.trailRight.mesh.visible = false;
    this._bindKeyboard();

    this._spawnWave(1);
    this._setBanner(
      "FLOOR 74 // 迷宫区讨伐开始",
      "FLOOR 74 // LABYRINTH RAID START",
      "肃清前哨守卫，迎击第 74 层守层头目「闪耀魔眼」",
      "CLEAR VANGUARD SENTINELS TO SUMMON THE GLEAM EYES",
      3.0,
    );

    this.assetLoaded = true;
    onReady?.();
  }

  get isSettling(): boolean {
    return true;
  }

  private _buildSkyAndLighting(): void {
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uZenith: { value: new THREE.Color(0x285e9e) },
        uMid: { value: new THREE.Color(0x6ba6de) },
        uHorizon: { value: new THREE.Color(0xdbeaf7) },
        uSunDir: { value: new THREE.Vector3(0.45, 0.52, 0.72).normalize() },
        uSunCol: { value: new THREE.Color(0xfffaf0) },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        float hashCloud(vec2 p) {
          vec3 a = fract(p.xyx * 0.1031);
          a += dot(a, a.yzx + 33.33);
          return fract((a.x+a.y)*a.z);
        }
        float noise(vec2 p) {
          vec2 i=floor(p), f=fract(p);
          f=f*f*(3.-2.*f);
          return mix(mix(hashCloud(i),hashCloud(i+vec2(1,0)),f.x),
            mix(hashCloud(i+vec2(0,1)),hashCloud(i+vec2(1)),f.x),f.y);
        }
        uniform vec3 uZenith;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uSunDir;
        uniform vec3 uSunCol;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 sky = mix(uHorizon, uMid, smoothstep(0.0, 0.24, h));
          sky = mix(sky, uZenith, smoothstep(0.22, 0.82, h));
          float sunAmt = max(0.0, dot(d, normalize(uSunDir)));
          sky += uSunCol * (pow(sunAmt, 24.0) * 0.18 + pow(sunAmt, 140.0) * 0.34);
          float below = 1.0 - smoothstep(-0.26, 0.02, d.y);
          sky = mix(sky, mix(uMid, uHorizon, 0.72), below);
          // Painted high-altitude anime cirrus bands without blowing out the horizon
          vec2 uv = d.xz * 2.8 / (0.26 + abs(d.y));
          float mist = noise(uv) + 0.5 * noise(uv * 2.13) + 0.24 * noise(uv * 4.5);
          float cloudBand = smoothstep(1.06, 1.48, mist) * smoothstep(0.03, 0.26, abs(d.y));
          vec3 cloudTint = mix(uHorizon, vec3(0.97, 0.985, 1.0), 0.75);
          sky = mix(sky, cloudTint, cloudBand * 0.52);
          gl_FragColor = vec4(sky, 1.0);
          #include <colorspace_fragment>
        }
      `,
    });
    this.scene.add(
      new THREE.Mesh(new THREE.SphereGeometry(240, 28, 18), this.skyMat),
    );

    this.scene.fog = new THREE.FogExp2(0xd9e8f6, 0.0021);

    this.hemiLight = new THREE.HemisphereLight(0xf2f8ff, 0xbccfe3, 1.16);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff7ea, 1.56);
    this.sunLight.position.set(15, 24, 18);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 4;
    this.sunLight.shadow.camera.far = 68;
    const d = 18.0;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0008;
    this.scene.add(this.sunLight);
  }

  private _buildAincradSanctum(): void {
    this.arenaTex = createArenaStoneTexture();

    const floorMat = new THREE.MeshStandardMaterial({
      map: this.arenaTex,
      roughness: 0.58,
      metalness: 0.05,
    });
    // Analytic inlays stay crisp at grazing angles and at inspection range.
    floorMat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <map_fragment>",
        `
        #include <map_fragment>
        vec2 tile = vMapUv*2.0-1.0;
        float radius = length(tile);
        float theta = atan(tile.y,tile.x+0.000001);
        float aa = max(0.0001,fwidth(radius)*0.62);
        float rings = min(abs(radius-0.243),abs(radius-0.855));
        float inset = 1.-smoothstep(0.004-aa,0.004+aa,rings);
        float line = min(abs(radius-0.551),abs(radius-0.814));
        float border = 1.-smoothstep(0.002-aa,0.002+aa,line);
        float facet = abs(sin(8.*theta))*radius;
        float edge = fwidth(facet)*0.62+0.0001;
        float joint = (1.-smoothstep(0.005-edge,0.005+edge,facet))*step(0.24,radius);
        float spoke = facet - 0.076*(0.485-radius);
        float rose = (1.-smoothstep(-edge,edge,spoke))*smoothstep(0.032,0.063,radius);
        float tick = abs(cos(theta*64.));
        float tickAA = max(0.001,fwidth(tick)*0.55);
        float marks = (1.-smoothstep(0.17-tickAA,0.17+tickAA,tick))*step(0.49,radius)*step(radius,0.535);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.605,0.694,0.762),max(joint,step(0.88,radius)));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.172,0.468,0.613),inset);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.715,0.511,0.234),max(rose,max(border,marks)));
      `,
      );
    };
    const floorMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(
        ARENA_RADIUS + 0.7,
        ARENA_RADIUS + 1.4,
        1.6,
        56,
      ),
      floorMat,
    );
    floorMesh.position.y = -0.8;
    floorMesh.receiveShadow = true;
    this.scene.add(floorMesh);

    const marbleMat = createCelMaterial({
      color: 0xf4f7fb,
      shadowColor: 0xc8d4e3,
      rimColor: 0xffffff,
      rimStrength: 0.25,
      specStrength: 0.35,
    });
    const indigoTrimMat = createCelMaterial({
      color: 0x28486e,
      shadowColor: 0x172b45,
      specStrength: 0.5,
    });
    const giltMat = createCelMaterial({
      color: 0xd4af6a,
      shadowColor: 0x8f6f36,
      specStrength: 0.85,
    });

    const arcade = new THREE.Group();
    const radius = ARENA_RADIUS + 0.95;
    const halfBay = radius * Math.sin(Math.PI / 16);
    for (let i = 0; i < 16; i++) {
      if (i % 8 === 0) continue;
      const a = (i * Math.PI) / 8;
      const pillar = new THREE.Group();
      pillar.position.set(Math.sin(a) * radius, 0, Math.cos(a) * radius);
      pillar.rotation.y = a;
      arcade.add(pillar);
      sculpt(
        pillar,
        marbleMat,
        [
          [0, 0.762, 0.762],
          [0.228, 0.762, 0.762],
          [0.31, 0.664, 0.664],
          [0.442, 0.664, 0.664],
          [0.53, 0.529, 0.529],
          [0.69, 0.529, 0.529],
          [0.76, 0.46, 0.46],
          [4.762, 0.349, 0.349],
          [4.81, 0.422, 0.422],
          [4.929, 0.422, 0.422],
          [5.172, 0.657, 0.657],
          [5.29, 0.731, 0.731],
          [5.436, 0.731, 0.731],
          [5.466, 0.482, 0.482],
          [7.806, 0.362, 0.362],
          [8.218, 0.051, 0.051],
        ],
        0,
        32,
        0.044,
      );
      for (const [y, w, h] of [
        [0.641, 0.568, 0.07],
        [0.841, 0.49, 0.079],
        [4.748, 0.416, 0.083],
        [5.324, 0.809, 0.083],
        [7.702, 0.429, 0.107],
      ]) {
        sculpt(
          pillar,
          giltMat,
          [
            [y, w, w],
            [y + h, w, w],
          ],
          0,
        );
      }
      sculpt(
        pillar,
        indigoTrimMat,
        [
          [7.814, 0.395, 0.395],
          [8.292, 0.229, 0.229],
          [9.615, 0.012, 0.012],
        ],
        0,
        8,
      );
      if ((i + 1) % 8 === 0) continue;
      const bay = new THREE.Group();
      const mid = a + Math.PI / 16;
      bay.rotation.y = mid;
      bay.position.set(
        radius * Math.cos(Math.PI / 16) * Math.sin(mid),
        0,
        radius * Math.cos(Math.PI / 16) * Math.cos(mid),
      );
      arcade.add(bay);
      for (const [y, d, h] of [
        [0.17, 0.48, 0.3],
        [8.24, 0.474, 0.24],
        [8.44, 0.515, 0.095],
      ]) {
        const ledge = new THREE.Mesh(
          new THREE.BoxGeometry(halfBay * 2, h, d),
          y > 8.4 ? giltMat : marbleMat,
        );
        ledge.position.y = y;
        bay.add(ledge);
      }
      for (const [r, w, z] of [
        [halfBay, 0.218, 0],
        [halfBay - 0.242, 0.041, -0.064],
        [halfBay + 0.103, 0.041, -0.188],
      ]) {
        const arch = new THREE.Mesh(
          new THREE.TorusGeometry(r, w, 8, 30, Math.PI),
          w > 0.1 ? marbleMat : giltMat,
        );
        arch.position.set(0, 5.112, z);
        bay.add(arch);
      }
      for (const side of [-1, 1]) {
        const banner = new THREE.Shape();
        banner.moveTo(-0.334, 0);
        banner.lineTo(0.334, 0);
        banner.lineTo(0.334, -2.053);
        banner.lineTo(0, -2.54);
        banner.lineTo(-0.334, -2.053);
        banner.closePath();
        const pennant = new THREE.Mesh(
          new THREE.ExtrudeGeometry(banner, {
            depth: 0.021,
            bevelEnabled: false,
          }),
          indigoTrimMat,
        );
        pennant.position.set(side * (halfBay - 0.692), 5.133, 0.093);
        bay.add(pennant);
        for (const k of [-1, 1])
          seam(
            pennant,
            giltMat,
            [
              [k * 0.284, -0.022, -0.012],
              [k * 0.284, -1.988, -0.012],
              [0, -2.418, -0.012],
            ],
            0.018,
          );
        const jewel = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.19),
          giltMat,
        );
        jewel.scale.y = 2.5;
        jewel.position.set(0, -1.316, -0.018);
        pennant.add(jewel);
      }
    }
    this.scene.add(arcade);

    // North Sanctuary Grand Aincrad Teleport Gate + Rotating Celestial Astrolabe Rings
    const gateGroup = this.gate;
    gateGroup.position.set(0, 0, -ARENA_RADIUS - 0.55);

    const archTorus = makeCelMesh(
      new THREE.TorusGeometry(3.1, 0.26, 10, 32, Math.PI),
      marbleMat,
      0.016,
    );
    archTorus.position.y = 2.6;
    gateGroup.add(archTorus);

    for (const s of [-1, 1]) {
      const post = makeCelMesh(
        new THREE.BoxGeometry(0.66, 2.7, 0.66),
        marbleMat,
        0.016,
      );
      post.position.set(s * 3.1, 1.35, 0);
      gateGroup.add(post);

      const finial = makeCelMesh(
        new THREE.ConeGeometry(0.36, 1.1, 6),
        giltMat,
        0.012,
      );
      finial.position.set(s * 3.1, 3.25, 0);
      gateGroup.add(finial);
    }

    const portalDisc = new THREE.Mesh(
      new THREE.CircleGeometry(2.85, 40),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv * 2.0 - 1.0;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          varying vec2 vUv;
          void main() {
            float r = length(vUv);
            float ring = smoothstep(0.98, 0.86, r) * (0.28 + 0.72 * smoothstep(0.42, 0.94, r));
            float inner = exp(-r * r * 3.8) * 0.45;
            vec3 col = mix(vec3(0.16, 0.78, 0.96), vec3(1.4, 2.2, 2.6), ring * 0.65 + inner);
            float a = clamp(ring * 0.52 + inner * 0.4, 0.0, 0.85);
            if (a < 0.01) discard;
            gl_FragColor = vec4(col * a, a);
            #include <colorspace_fragment>
          }
        `,
      }),
    );
    portalDisc.position.set(0, 2.6, 0);
    gateGroup.add(portalDisc);

    const astroMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.55, 1.85, 2.25),
      transparent: true,
      opacity: 0.76,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.astrolabeRingA = new THREE.Mesh(
      new THREE.TorusGeometry(2.25, 0.036, 6, 44),
      astroMat,
    );
    this.astrolabeRingA.position.set(0, 2.6, 0.08);
    this.astrolabeRingB = new THREE.Mesh(
      new THREE.TorusGeometry(1.65, 0.028, 6, 36),
      astroMat,
    );
    this.astrolabeRingB.position.set(0, 2.6, 0.12);
    gateGroup.add(this.astrolabeRingA, this.astrolabeRingB);

    const crystalMat = createCelMaterial({
      color: 0x42e0f5,
      shadowColor: 0x147b96,
      emissive: 0x38e4ff,
      emissiveStrength: 1.28,
      specStrength: 0.95,
    });
    for (const side of [-1, 1]) {
      const obelisk = makeCelMesh(
        new THREE.OctahedronGeometry(0.44, 0),
        crystalMat,
        0.012,
      );
      obelisk.scale.set(0.75, 2.05, 0.75);
      obelisk.position.set(side * 4.25, 2.4, 0.5);
      this.teleportCrystalGroup.add(obelisk);
    }
    for (let i = 0; i <= 24; i++) {
      const a = (Math.PI * i) / 24;
      const wedge = new THREE.Mesh(
        new THREE.BoxGeometry(0.324, i % 4 ? 0.408 : 0.748, 0.526),
        i % 4 ? marbleMat : giltMat,
      );
      wedge.position.set(Math.cos(a) * 3.364, 2.6 + Math.sin(a) * 3.364, 0);
      wedge.rotation.z = a - Math.PI / 2;
      gateGroup.add(wedge);
    }
    for (const s of [-1, 1]) {
      const pier = new THREE.Group();
      pier.position.x = s * 4.936;
      gateGroup.add(pier);
      sculpt(
        pier,
        marbleMat,
        [
          [0, 0.984, 0.984],
          [0.912, 0.984, 0.984],
          [1.254, 0.734, 0.734],
          [6.321, 0.569, 0.569],
          [6.52, 0.723, 0.723],
          [6.793, 0.723, 0.723],
          [6.825, 0.462, 0.462],
          [8.321, 0.367, 0.367],
        ],
        0,
        8,
      );
      sculpt(
        pier,
        indigoTrimMat,
        [
          [8.285, 0.548, 0.548],
          [8.545, 0.446, 0.446],
          [10.812, 0.018, 0.018],
        ],
        0,
        8,
      );
      for (const y of [1.281, 6.304, 6.789, 8.294])
        sculpt(
          pier,
          giltMat,
          [
            [y, 0.751, 0.751],
            [y + 0.077, 0.751, 0.751],
          ],
          0,
          8,
        );
    }
    for (const surface of bakeSculpt(arcade)) {
      surface.defines.ARCADE = 1;
      surface.uniforms.uCutDepth = this.arcadeDepth;
    }
    bakeSculpt(gateGroup);
    gateGroup.add(this.teleportCrystalGroup);
    this.scene.add(gateGroup);

    // Distant Floating Aincrad Upper-Floor Concentric Castle Tiers & Floating Islands
    const castleTopMat = createCelMaterial({
      color: 0xdce7f3,
      shadowColor: 0xa6bcd4,
    });
    const castleRockMat = createCelMaterial({
      color: 0x8ca6c2,
      shadowColor: 0x627c99,
    });
    const meadowMat = createCelMaterial({
      color: 0x5ca084,
      shadowColor: 0x39705c,
    });

    const upperTier = new THREE.Group();
    upperTier.position.set(-42, 40, -112);
    upperTier.rotation.set(0.09, 0, 0.06);
    upperTier.add(
      new THREE.Mesh(new THREE.CylinderGeometry(42, 34, 5.2, 32), castleTopMat),
    );
    const underSpire = new THREE.Mesh(
      new THREE.ConeGeometry(33, 22, 24),
      castleRockMat,
    );
    underSpire.rotation.x = Math.PI;
    underSpire.position.y = -13.5;
    upperTier.add(underSpire);
    const outerGear = new THREE.Mesh(
      new THREE.TorusGeometry(48, 0.85, 8, 44),
      castleTopMat,
    );
    outerGear.rotation.x = Math.PI / 2;
    upperTier.add(outerGear);
    this.floatingRingsGroup.add(upperTier);

    const islands = [
      [42, 7, -56, 7.2],
      [-50, 12, -45, 6.0],
      [54, -3, 18, 5.2],
      [-46, -5, 25, 5.8],
    ];
    for (const [ix, iy, iz, ir] of islands) {
      const isl = new THREE.Group();
      isl.position.set(ix, iy, iz);
      isl.add(
        new THREE.Mesh(
          new THREE.CylinderGeometry(ir, ir * 0.85, 1.3, 14),
          meadowMat,
        ),
      );
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(ir * 0.84, ir * 1.65, 12),
        castleRockMat,
      );
      cone.rotation.x = Math.PI;
      cone.position.y = -ir * 0.82 - 0.55;
      isl.add(cone);
      for (let i = 0; i < 14; i++) {
        const a = i * 2.4,
          r = Math.sqrt(i / 14) * ir * 0.81;
        const h = (1 - r / ir) * ir * (1.132 + 0.744 * Math.cos(i * 4.2));
        const w = ir * (i ? 0.119 : 0.19);
        const spire = new THREE.Group();
        spire.position.set(Math.sin(a) * r, 0.6, Math.cos(a) * r);
        isl.add(spire);
        sculpt(
          spire,
          castleTopMat,
          [
            [0, w, w],
            [h * 0.77, w, w],
            [h * 0.85, w * 1.2, w * 1.2],
            [h, w * 1.2, w * 1.2],
          ],
          0,
          8,
        );
        sculpt(
          spire,
          castleRockMat,
          [
            [h, w * 1.3, w * 1.3],
            [h + 3.8 * w, 0.01, 0.01],
          ],
          0,
          8,
        );
      }
      this.floatingRingsGroup.add(isl);
    }

    // Grand Hanging Aincrad Sky-Chains anchoring the Upper Floating Tier!
    const chainIronMat = createCelMaterial({
      color: 0x5c728d,
      shadowColor: 0x34465e,
      specStrength: 0.65,
    });
    const chainRoutes: Array<[THREE.Vector3, THREE.Vector3]> = [
      [new THREE.Vector3(-22, 26, -78), new THREE.Vector3(-48, 12, -45)],
      [new THREE.Vector3(-12, 28, -82), new THREE.Vector3(40, 7, -56)],
      [new THREE.Vector3(-56, 30, -96), new THREE.Vector3(-64, -4, -38)],
    ];
    for (const [p0, p1] of chainRoutes) {
      const mid = p0.clone().lerp(p1, 0.5);
      mid.y -= 4.2;
      const chainGeo = buildTaperedCurveGeometry([p0, mid, p1], 0.34, 0.26, 14, 6);
      this.floatingRingsGroup.add(new THREE.Mesh(chainGeo, chainIronMat));
    }

    bakeSculpt(this.floatingRingsGroup);
    this.scene.add(this.floatingRingsGroup);

    // Diagonal Golden-Azure Cathedral Sunbeam Shafts through the North Sanctuary Gate
    this.sunBeamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        void main() {
          float beam = sin(vUv.x * 3.14159265);
          float falloff = smoothstep(0.0, 0.25, vUv.y) * pow(1.0 - vUv.y, 1.45);
          float a = beam * beam * falloff * 0.16;
          if (a < 0.004) discard;
          gl_FragColor = vec4(vec3(0.95, 0.98, 1.05) * a, a);
          #include <colorspace_fragment>
        }
      `,
    });
    for (let b = -1; b <= 1; b++) {
      const shaftGeo = new THREE.PlaneGeometry(3.4, 15.5);
      const shaft = new THREE.Mesh(shaftGeo, this.sunBeamMat);
      shaft.position.set(b * 2.8, 5.8, -ARENA_RADIUS + 2.4);
      shaft.rotation.set(0.46, b * 0.18, -0.22);
      this.scene.add(shaft);
    }

    // Volumetric Cel-Shaded Cumulus Cloud Sea Strata (sunlit cream crowns + cerulean undersides)
    this.cloudMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uSunDir: { value: CEL_LIGHT_DIR },
      },
      vertexShader: `
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        void main() {
          vec4 mvPosition = vec4(position, 1.0);
          #ifdef USE_INSTANCING
            mvPosition = instanceMatrix * mvPosition;
          #endif
          vec4 worldPos = modelMatrix * mvPosition;
          mat3 instMat = mat3(1.0);
          #ifdef USE_INSTANCING
            instMat = mat3(instanceMatrix);
          #endif
          vNormalW = normalize(mat3(modelMatrix) * instMat * normal);
          vViewDir = normalize(cameraPosition - worldPos.xyz);
          gl_Position = projectionMatrix * viewMatrix * worldPos;
        }
      `,
      fragmentShader: `
        uniform vec3 uSunDir;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        void main() {
          vec3 N = normalize(vNormalW);
          vec3 V = normalize(vViewDir);
          float sun = dot(N, normalize(uSunDir)) * 0.5 + 0.5;
          float band1 = smoothstep(0.32, 0.52, sun);
          float band2 = smoothstep(0.64, 0.82, sun);
          vec3 shadowCol = vec3(0.63, 0.76, 0.90);
          vec3 midCol = vec3(0.87, 0.93, 0.99);
          vec3 crownCol = vec3(1.02, 1.01, 0.99);
          vec3 col = mix(shadowCol, midCol, band1);
          col = mix(col, crownCol, band2);
          float rim = pow(1.0 - max(0.0, dot(N, V)), 2.2);
          col += vec3(0.18, 0.24, 0.30) * rim * band2;
          float alpha = smoothstep(0.06, 0.42, max(0.0, dot(N, V))) * 0.86;
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(col, alpha);
          #include <colorspace_fragment>
        }
      `,
    });
    const puffGeo = new THREE.SphereGeometry(1, 14, 10);
    const cloudCount = 68;
    const clouds = new THREE.InstancedMesh(puffGeo, this.cloudMat, cloudCount);
    const puff = new THREE.Object3D();
    for (let i = 0; i < cloudCount; i++) {
      const ring = i < 42 ? 0 : 1;
      const idx = ring === 0 ? i : i - 42;
      const total = ring === 0 ? 42 : 26;
      const a = (idx / total) * Math.PI * 2 + ring * 0.19;
      const dist = ring === 0 ? 31 + (i % 5) * 9.5 : 64 + (i % 4) * 12.5;
      const yBase =
        ring === 0
          ? -7.2 - (i % 3) * 2.4 + (i % 7 === 0 ? 4.2 : 0)
          : 1.5 + (i % 4) * 3.6;
      puff.position.set(Math.sin(a) * dist, yBase, Math.cos(a) * dist);
      puff.rotation.y = -a + (i % 3) * 0.3;
      puff.scale.set(
        8.5 + (i % 5) * 3.8,
        2.8 + (i % 4) * 1.45,
        6.8 + (i % 4) * 2.6,
      );
      puff.updateMatrix();
      clouds.setMatrixAt(i, puff.matrix);
    }
    this.cloudRingGroup.add(clouds);
    this.scene.add(this.cloudRingGroup);

    // Floating Luminous Cyan Aincrad Data-Motes across the Sanctum
    const moteCount = 54;
    this.dataMotesBase = new Float32Array(moteCount * 4);
    const motePos = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const a = (i / moteCount) * Math.PI * 2;
      const rad = 2.5 + ((i * 7) % 12);
      const bx = Math.sin(a) * rad;
      const by = 0.5 + (i % 6) * 0.75;
      const bz = Math.cos(a) * rad;
      this.dataMotesBase[i * 4] = bx;
      this.dataMotesBase[i * 4 + 1] = by;
      this.dataMotesBase[i * 4 + 2] = bz;
      this.dataMotesBase[i * 4 + 3] = 0.6 + (i % 5) * 0.22;
      motePos[i * 3] = bx;
      motePos[i * 3 + 1] = by;
      motePos[i * 3 + 2] = bz;
    }
    this.dataMotesGeo = new THREE.BufferGeometry();
    this.dataMotesGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(motePos, 3),
    );
    const motes = new THREE.Points(
      this.dataMotesGeo,
      new THREE.PointsMaterial({
        color: 0x38d4ec,
        size: 0.14,
        transparent: true,
        opacity: 0.72,
      }),
    );
    this.scene.add(motes);
  }

  // =========================================================================
  // Sculpted anime swordsman
  // =========================================================================

  // The authored mesh and the lightweight fallback both follow the same
  // combat rig. No second clock, root motion or weapon transforms.
  private avatar?: THREE.Group;
  private avatarDisposed = false;
  private avatarLinks: [THREE.Object3D, THREE.Group][] = [];
  private expressions: number[][] = [];
  private fringe?: THREE.Object3D;
  private nape?: THREE.Object3D;
  private faceClock = 0;

  private releaseAvatar(model: THREE.Group) {
    const bones = new Set<THREE.Skeleton>();
    const maps = new Set<THREE.Texture>();
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    model.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      if (o instanceof THREE.SkinnedMesh && o.skeleton) bones.add(o.skeleton);
      geos.add(o.geometry);
      const list = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of list) {
        mats.add(m);
        const std = m as THREE.MeshStandardMaterial;
        for (const map of [std.map, std.normalMap]) {
          if (map) maps.add(map);
        }
      }
    });
    mats.forEach((m) => m.dispose());
    geos.forEach((g) => g.dispose());
    for (const map of maps) {
      map.dispose();
      if (
        typeof window !== "undefined" &&
        typeof ImageBitmap !== "undefined" &&
        map.source.data instanceof ImageBitmap
      )
        map.source.data.close();
    }
    bones.forEach((s) => s.dispose());
    model.removeFromParent();
  }

  private async dressAvatar(parts: THREE.Group[]) {
    if (typeof window === "undefined" || typeof document === "undefined")
      return;
    const drivers: Record<string, THREE.Group> = {
      Pelvis: this.playerPelvis,
      Spine: this.playerSpine,
      Head: this.playerHead,
      ShoulderL: this.playerShoulderL,
      ShoulderR: this.playerShoulderR,
      ElbowL: this.playerElbowL,
      ElbowR: this.playerElbowR,
      WristL: this.playerWristL,
      WristR: this.playerWristR,
      HipL: this.playerHipL,
      HipR: this.playerHipR,
      KneeL: this.playerKneeL,
      KneeR: this.playerKneeR,
      AnkleL: this.ankleL,
      AnkleR: this.ankleR,
    };
    let model: THREE.Group | undefined;
    try {
      model = (
        await new GLTFLoader().loadAsync("/assets/wilderness/nightfall.glb")
      ).scene;
      if (this.avatarDisposed) {
        this.releaseAvatar(model);
        return;
      }
      const links: [THREE.Object3D, THREE.Group][] = [];
      for (const [name, driver] of Object.entries(drivers)) {
        const joint = model.getObjectByName(name);
        if (!joint) throw new Error("Missing avatar joint " + name);
        links.push([joint, driver]);
      }
      const shapes: number[][] = [];
      const outlinePairs: Array<[THREE.SkinnedMesh, THREE.SkinnedMesh]> = [];
      model.traverse((o) => {
        if (!(o instanceof THREE.SkinnedMesh)) return;
        const old = o.material as THREE.MeshStandardMaterial;
        const paint = new THREE.MeshBasicMaterial({
          map: old.map,
          color: old.color,
          alphaTest: old.alphaTest,
          side: old.side,
          toneMapped: false,
        });
        const skin = old.name === "Face" || old.name === "Skin";
        const hair = old.name === "Hair";
        const cloth = ["Gloves", "Boots", "Breeches", "Coat"].includes(old.name);
        if (skin || hair || cloth) {
          paint.customProgramCacheKey = () =>
            skin ? "skin-v2" : hair ? "locks-v2" : "weave-v2";
          paint.onBeforeCompile = (shader) => {
            shader.vertexShader =
              "varying float vHeight; varying vec3 vPortraitNormal;\n" +
              shader.vertexShader.replace(
                "#include <defaultnormal_vertex>",
                "#include <defaultnormal_vertex>\n vHeight = position.y; vPortraitNormal = transformedNormal;",
              );
            shader.fragmentShader =
              "varying float vHeight; varying vec3 vPortraitNormal;\n" +
              shader.fragmentShader.replace(
                "#include <map_fragment>",
                `
              #include <map_fragment>
              vec3 n = normalize(vPortraitNormal) * (gl_FrontFacing ? 1.0 : -1.0);
              float sun = dot(n, normalize(vec3(-0.46, 0.72, 0.52)));
              float shade = smoothstep(-0.14, 0.03, sun);
              float edge = pow(1.0 - clamp(n.z, 0.0, 1.0), 2.8);
              ${
                skin
                  ? `
                if (vHeight < 0.616) diffuseColor.rgb = vec3(0.014, 0.018, 0.032);
                diffuseColor.rgb *= mix(vec3(0.95, 0.76, 0.72), vec3(1.01, 0.99, 0.98), smoothstep(-0.48, -0.28, sun));
                diffuseColor.rgb *= 1.0 - 0.14 * smoothstep(0.62, 1.0, edge);`
                  : `
                diffuseColor.rgb *= mix(vec3(0.54, 0.58, 0.70), vec3(1.12, 1.15, 1.24), shade);
                diffuseColor.rgb += vec3(0.11, 0.22, 0.36) * smoothstep(0.36, 0.84, edge) * smoothstep(-0.18, 0.48, n.y + 0.24);
                ${hair ? "diffuseColor.rgb += vec3(0.045, 0.085, 0.15) * smoothstep(0.64, 0.82, sun);" : ""}
              `
              }
            `,
              );
          };
        }
        o.material = paint;
        old.dispose();
        o.frustumCulled = false;
        o.castShadow = true;
        if (o.morphTargetInfluences) shapes.push(o.morphTargetInfluences);
        if (cloth || hair) {
          const outlineMat = createSkinnedOutlineMaterial(
            hair ? 0.0024 : 0.0046,
            0x121724,
          );
          const outlineMesh = new THREE.SkinnedMesh(o.geometry, outlineMat);
          outlineMesh.bind(o.skeleton, o.bindMatrix);
          outlineMesh.frustumCulled = false;
          if (o.morphTargetInfluences) {
            outlineMesh.morphTargetInfluences = o.morphTargetInfluences;
          }
          outlinePairs.push([o, outlineMesh]);
        }
      });
      for (const [src, outlineMesh] of outlinePairs) {
        src.parent?.add(outlineMesh);
      }
      this.fringe = model.getObjectByName("Fringe");
      this.nape = model.getObjectByName("Nape");
      this.avatarLinks = links;
      this.expressions = shapes;
      this.avatar = model;
      this.playerRoot.add(model);
      // nightfall.glb already includes Kirito's tailored high collar & chest crystal;
      // keep only the crossed back-scabbards and flush single left shoulder guard.
      for (const group of parts) {
        if (group.name === "ShoulderGuard" || group.name === "Sheath") {
          group.visible = true;
          if (group.name === "ShoulderGuard") {
            group.position.set(-0.194, 0.442, -0.006);
            group.scale.set(0.8, 0.84, 0.84);
          }
        } else {
          group.visible = false;
        }
      }
      for (const driver of Object.values(drivers)) {
        for (const mesh of driver.children)
          if (mesh instanceof THREE.Mesh) mesh.visible = false;
      }
    } catch (e) {
      if (model) this.releaseAvatar(model);
      if (!this.avatarDisposed)
        console.warn("Using built-in swordsman mesh", e);
    }
  }

  private syncAvatar() {
    if (!this.avatar) return;
    for (const [bone, driver] of this.avatarLinks) {
      bone.position.copy(driver.position);
      bone.quaternion.copy(driver.quaternion);
    }
    const fighting = !this.inspect && this.attackAnimTimer > 0;
    const blink =
      this.reduced || fighting
        ? 0
        : 1 - smooth(0.016, 0.092, Math.abs((this.faceClock % 4.27) - 3.88));
    for (const weights of this.expressions) {
      weights[0] = blink;
      weights[1] = (1 - blink) * (this.inspect ? 0.03 : fighting ? 0.54 : 0.21);
      weights[2] = fighting
        ? 0.19
        : this.recoil > 0 && !this.inspect
          ? 0.12
          : 0;
    }
    const sway = this.reduced ? 0 : 0.022 * Math.sin(this.faceClock * 3.5);
    const twist =
      this.inspect || this.reduced
        ? 0
        : this.skirtTwist - this.playerSpine.rotation.y;
    if (this.fringe)
      this.fringe.rotation.set(
        sway - 0.08 * Math.abs(twist),
        0,
        sway + 0.135 * twist,
      );
    if (this.nape)
      this.nape.rotation.set(
        sway + 0.085 * Math.abs(twist),
        twist * 0.12,
        -twist * 0.08,
      );
  }

  private _buildSculptedKirito(): void {
    const blackCoatMat = createCelMaterial({
      color: 0x30374d,
      shadowColor: 0x181c2c,
      rimColor: 0x7ce8ff,
      rimStrength: 0.45,
      specStrength: 0.12,
    });
    const charcoalShirtMat = createCelMaterial({
      color: 0x2a303d,
      shadowColor: 0x151922,
      specStrength: 0.2,
    });
    const silverMat = createCelMaterial({
      color: 0xdce6f2,
      shadowColor: 0x8999b0,
      specStrength: 0.88,
    });
    const skinMat = createCelMaterial({
      color: 0xfbe3d4,
      shadowColor: 0xf3c5b0,
      rimColor: 0xfff5eb,
      rimStrength: 0.25,
      specStrength: 0.12,
    });
    const hairMat = createCelMaterial({
      color: 0x171829,
      shadowColor: 0x121422,
      rimColor: 0x7cc8eb,
      rimStrength: 0.35,
      specStrength: 0.14,
    });

    // Underfoot SAO Tactical Ring
    this.playerAuraMat = new THREE.MeshBasicMaterial({
      color: 0x1d9e78,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
    });
    this.playerAuraRing = new THREE.Mesh(
      new THREE.RingGeometry(0.54, 0.63, 36),
      this.playerAuraMat,
    );
    this.playerAuraRing.rotation.x = -Math.PI / 2;
    this.playerAuraRing.position.y = 0.025;
    this.playerRoot.add(
      createContactShadowMesh(0.74, 0.35),
      this.playerAuraRing,
    );

    // Golden Hexagonal Aegis Parry Matrix (HDR glow on X-Guard Parry!)
    this.parryShieldMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.4, 1.95, 0.45),
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.parryShieldMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.92, 6),
      this.parryShieldMat,
    );
    this.parryShieldMesh.position.set(0, 1.18, 0.58);
    this.parryShieldMesh.visible = false;
    this.playerRoot.add(this.parryShieldMesh);

    // Pelvis Root (height = 0.88m standing)
    this.playerPelvis.position.y = 0.88;
    this.playerRoot.add(this.playerPelvis);

    const belt = makeCelMesh(
      new THREE.CylinderGeometry(0.185, 0.195, 0.11, 12),
      charcoalShirtMat,
      0.01,
    );
    this.playerPelvis.add(belt);
    const buckle = makeCelMesh(
      new THREE.BoxGeometry(0.08, 0.07, 0.04),
      silverMat,
      0.006,
    );
    buckle.position.set(0, 0, 0.19);
    this.playerPelvis.add(buckle);
    const beltInset = new THREE.Mesh(
      new THREE.BoxGeometry(0.057, 0.043, 0.009),
      charcoalShirtMat,
    );
    beltInset.position.set(0, 0, 0.211);
    this.playerPelvis.add(beltInset);

    // Spine & Sculpted V-Taper Male Anime Torso
    this.playerSpine.position.y = 0.04;
    this.playerPelvis.add(this.playerSpine);

    sculpt(
      this.playerSpine,
      blackCoatMat,
      [
        [-0.038, 0.2, 0.163],
        [0.04, 0.185, 0.15],
        [0.075, 0.19, 0.146],
        [0.112, 0.179, 0.133],
        [0.16, 0.188, 0.139],
        [0.27, 0.212, 0.152],
        [0.38, 0.239, 0.17],
        [0.443, 0.254, 0.16],
        [0.51, 0.228, 0.132],
        [0.547, 0.141, 0.106],
        [0.56, 0.069, 0.074],
      ],
      0.009,
      30,
      0.044,
    );

    // Cut the lapels and the folded facing from paired pattern edges.
    // Coordinates here are in millimetres in the joint's local frame.
    const graphite = createCelMaterial({
      color: 0x414960,
      shadowColor: 0x252b40,
      rimStrength: 0.13,
      specStrength: 0.06,
    });
    const lining = createCelMaterial({
      color: 0x171b2b,
      shadowColor: 0x0b0f1b,
      specStrength: 0,
    });
    const piping = createCelMaterial({
      color: 0xbecfe1,
      shadowColor: 0x8295b1,
      specStrength: 0.34,
    });
    const trim = createCelMaterial({
      color: 0x8493ae,
      shadowColor: 0x485875,
      specStrength: 0.34,
    });
    const strip = (
      joint: THREE.Group,
      side: number,
      mat: THREE.Material,
      rows: [Point, Point][],
    ) => {
      const p: number[] = [],
        idx: number[] = [];
      for (const row of rows) {
        const k = p.length / 3;
        for (const [x, y, z] of row)
          p.push(side * x * 0.001, y * 0.001, z * 0.001);
        if (k) {
          const ids = [k - 2, k - 1, k, k - 1, k + 1, k];
          idx.push(...(side > 0 ? ids : ids.reverse()));
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      // Folded fabrics are visible from both sides after batching.
      const normals = geo.attributes.normal;
      const back = Array.from(normals.array, (n) => -n);
      geo.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(p.concat(p), 3),
      );
      geo.setAttribute(
        "normal",
        new THREE.Float32BufferAttribute([...normals.array, ...back], 3),
      );
      geo.setIndex(
        idx.concat(
          idx
            .slice()
            .reverse()
            .map((i) => i + p.length / 3),
        ),
      );
      joint.add(new THREE.Mesh(geo, mat));
    };
    const thread = (
      joint: THREE.Group,
      side: number,
      mat: THREE.Material,
      pts: Point[],
      r = 3,
      end = r,
    ) => {
      seam(
        joint,
        mat,
        pts.map(([x, y, z]) => [side * x * 0.001, y * 0.001, z * 0.001]),
        r * 0.001,
        end * 0.001,
        12,
      );
    };
    const torso = this.playerSpine;
    const uniform = new THREE.Group();
    uniform.name = "FallbackUniform";
    const fittings = new THREE.Group();
    fittings.name = "CollarFittings";
    torso.add(uniform, fittings);
    const outfit = [uniform, fittings];
    sculpt(
      uniform,
      lining,
      [
        [0.48, 0.116, 0.115],
        [0.524, 0.105, 0.106],
        [0.54, 0.1, 0.099],
        [0.57, 0.085, 0.086],
        [0.589, 0.081, 0.079],
      ],
      0.003,
      24,
    );
    for (const s of [-1, 1]) {
      // Stand collar with a folded rear edge, contrasting inside and a turned point.
      const collar: [Point, Point][] = [
        [
          [0, 488, -128],
          [0, 644, -164],
        ],
        [
          [105, 471, -117],
          [113, 648, -128],
        ],
        [
          [137, 467, -61],
          [155, 644, -52],
        ],
        [
          [138, 472, 56],
          [162, 637, 57],
        ],
        [
          [109, 470, 124],
          [143, 624, 141],
        ],
        [
          [88, 457, 139],
          [108, 526, 148],
        ],
      ];
      strip(uniform, s, graphite, collar);
      thread(
        uniform,
        s,
        trim,
        collar.map((row) => row[1]),
        3.5,
      );
      thread(
        torso,
        s,
        piping,
        [
          [143, 624, 141],
          [111, 515, 143],
          [96, 474, 152],
          [47, 351, 180],
          [27, 227, 160],
          [24, 50, 159],
        ],
        5,
        3,
      );
      thread(
        torso,
        s,
        trim,
        [
          [143, 611, 137],
          [132, 522, 145],
          [119, 464, 153],
          [62, 350, 177],
          [44, 228, 159],
          [41, 55, 156],
        ],
        2.4,
        1.5,
      );
      strip(torso, s, lining, [
        [
          [0, 538, 126],
          [91, 537, 118],
        ],
        [
          [0, 481, 172],
          [99, 484, 151],
        ],
        [
          [0, 413, 184],
          [74, 412, 168],
        ],
        [
          [0, 345, 181],
          [47, 346, 174],
        ],
        [
          [0, 185, 158],
          [27, 185, 153],
        ],
        [
          [0, 38, 162],
          [26, 38, 159],
        ],
      ]);
      strip(torso, s, graphite, [
        [
          [143, 622, 141],
          [150, 591, 130],
        ],
        [
          [109, 516, 146],
          [183, 529, 112],
        ],
        [
          [94, 475, 155],
          [139, 489, 139],
        ],
        [
          [68, 406, 172],
          [161, 464, 135],
        ],
        [
          [46, 349, 181],
          [79, 373, 172],
        ],
        [
          [27, 228, 160],
          [41, 228, 159],
        ],
        [
          [24, 49, 159],
          [39, 49, 155],
        ],
      ]);
      thread(
        torso,
        s,
        trim,
        [
          [118, 488, 153],
          [158, 465, 138],
          [79, 375, 172],
          [42, 305, 175],
        ],
        2.8,
        0.5,
      );
      strip(torso, s, graphite, [
        [
          [188, 375, 105],
          [189, 374, 105],
        ],
        [
          [158, 334, 134],
          [185, 339, 111],
        ],
        [
          [96, 303, 153],
          [111, 306, 146],
        ],
        [
          [57, 278, 156],
          [58, 278, 156],
        ],
      ]);
      strip(torso, s, lining, [
        [
          [182, 328, 112],
          [186, 329, 109],
        ],
        [
          [150, 309, 131],
          [178, 306, 118],
        ],
        [
          [54, 272, 157],
          [55, 272, 157],
        ],
      ]);
      strip(torso, s, graphite, [
        [
          [160, 216, 87],
          [161, 216, 87],
        ],
        [
          [118, 178, 119],
          [155, 191, 98],
        ],
        [
          [84, 169, 133],
          [124, 175, 118],
        ],
        [
          [47, 146, 143],
          [48, 146, 143],
        ],
      ]);
      thread(
        torso,
        s,
        trim,
        [
          [184, 475, -95],
          [115, 373, -153],
          [0, 290, -162],
        ],
        15,
        10,
      );
      thread(
        torso,
        s,
        piping,
        [
          [184, 481, -107],
          [115, 384, -166],
          [0, 300, -172],
        ],
        3,
        2,
      );
      for (let k = 0; k < 3; k++) {
        const stud = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.009),
          piping,
        );
        stud.position.set(
          s * (0.059 + 0.004 * k),
          0.115 + 0.07 * k,
          0.145 + 0.006 * k,
        );
        torso.add(stud);
      }
    }
    thread(
      torso,
      1,
      graphite,
      [
        [0, 529, 137],
        [0, 481, 175],
        [0, 417, 186],
        [0, 333, 184],
        [0, 185, 162],
        [0, 54, 166],
      ],
      2.5,
    );
    // A small bevelled clasp sits on the facing, clear of the centre seam.
    for (const s of [-1, 1]) {
      thread(
        torso,
        1,
        silverMat,
        [
          [31, 391, 191],
          [31 + s * 39, 351, 196],
          [31, 311, 188],
        ],
        5,
        4,
      );
      thread(
        torso,
        1,
        trim,
        [
          [31 + s * 25, 367, 196],
          [31, 351, 199],
          [31 - s * 17, 331, 196],
        ],
        3,
        1,
      );
    }
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.012), piping);
    gem.position.set(0.031, 0.351, 0.2);
    torso.add(gem);

    // Two overlapping plates fitted to the deltoid.
    const guard = new THREE.Group();
    guard.name = "ShoulderGuard";
    outfit.push(guard);
    guard.position.set(-0.258, 0.469, 0);
    guard.rotation.z = 0.295;
    guard.scale.set(0.94, 0.96, 0.96);
    torso.add(guard);
    sculpt(
      guard,
      graphite,
      [
        [-0.041, 0.107, 0.105],
        [-0.03, 0.114, 0.11],
        [0.022, 0.108, 0.106],
        [0.067, 0.065, 0.069],
      ],
      0.004,
      20,
    );
    sculpt(
      guard,
      silverMat,
      [
        [-0.009, 0.122, 0.121],
        [0.002, 0.125, 0.123],
        [0.044, 0.111, 0.11],
        [0.077, 0.078, 0.078],
        [0.094, 0.045, 0.049],
        [0.1, 0.002, 0.002],
      ],
      0.004,
      24,
    );
    for (const [y, w] of [
      [-0.04, 0.11],
      [-0.008, 0.126],
    ]) {
      sculpt(
        guard,
        trim,
        [
          [y, w, 0.004 + w],
          [y + 0.008, w + 0.001, 0.003 + w],
        ],
        0.001,
        24,
      );
    }
    for (const side of [-1, 1])
      thread(
        guard,
        side,
        trim,
        [
          [0, 82, 73],
          [side * 24, 51, 108],
          [0, 14, 125],
        ],
        3,
        1,
      );
    thread(
      guard,
      1,
      piping,
      [
        [0, 81, 75],
        [0, 44, 115],
        [0, 17, 125],
      ],
      4,
      1,
    );

    for (const s of [-1, 1]) {
      const sheath = new THREE.Group();
      sheath.name = "Sheath";
      outfit.push(sheath);
      for (const s of [-1, 1]) {
        seam(
          sheath,
          trim,
          [
            [0, 0.407, -0.029],
            [s * 0.031, 0.361, -0.027],
            [0, 0.313, -0.03],
          ],
          0.004,
          0.002,
        );
        seam(
          sheath,
          trim,
          [
            [0, -0.448, -0.028],
            [s * 0.023, -0.406, -0.027],
            [0, -0.363, -0.027],
          ],
          0.003,
          0.002,
        );
        seam(
          sheath,
          trim,
          [
            [s * 0.03, -0.315, -0.017],
            [s * 0.034, 0.024, -0.018],
            [s * 0.036, 0.31, -0.021],
          ],
          0.002,
          0.001,
        );
      }
      const sigil = new THREE.Mesh(new THREE.OctahedronGeometry(0.01), piping);
      sigil.position.set(0, 0.363, -0.033);
      sigil.scale.y = 1.9;
      sheath.add(sigil);
      sheath.position.set(s * 0.032, 0.156, -0.202 - s * 0.033);
      sheath.rotation.set(-0.025, 0, s * 0.51);
      sculpt(
        sheath,
        s > 0 ? blackCoatMat : charcoalShirtMat,
        [
          [-0.621, 0.002, 0.005],
          [-0.558, 0.035, 0.019],
          [0.443, 0.047, 0.023],
          [0.475, 0.044, 0.021],
        ],
        0.007,
        8,
      );
      for (const y of [-0.547, -0.323, 0.326, 0.452]) {
        const w = y > 0 ? 0.051 : 0.043;
        sculpt(
          sheath,
          trim,
          [
            [y - 0.015, w, 0.025],
            [y + 0.015, w, 0.025],
          ],
          0.002,
          8,
        );
      }
      seam(
        sheath,
        s > 0 ? trim : silverMat,
        [
          [0, -0.563, -0.019],
          [0, 0, -0.021],
          [0, 0.468, -0.024],
        ],
        0.004,
        0.007,
      );
      this.playerSpine.add(sheath);
    }

    // Each tail is a curved pleated cloth surface with a separate return
    // face, bound hem and piping following the same seam coordinates.
    const panel = (joint: THREE.Group, side: number) => {
      const point = (u: number, t: number): Point => {
        const fold = Math.cos(2.3 * Math.PI * u + 0.48 * t);
        return [
          u * (side ? 0.096 + 0.052 * t : 0.128 + 0.066 * t) + side * 0.078 * t,
          -t * (0.758 - 0.054 * u * u - side * 0.072 * u + fold * 0.013),
          -0.064 * t -
            0.066 * t * t +
            0.025 * u * u +
            0.024 * fold * (0.32 + t),
        ];
      };
      for (const face of [-1, 1]) {
        const vertices: number[] = [],
          indices: number[] = [];
        for (let j = 0; j <= 8; j++)
          for (let i = 0; i <= 20; i++) {
            const [x, y, z] = point(i / 10 - 1, j / 8);
            vertices.push(x, y, z + face * 0.003);
            const k = j * 21 + i;
            if (i && j) {
              if (face === 1) indices.push(k - 22, k - 21, k, k - 22, k, k - 1);
              else indices.push(k, k - 21, k - 22, k - 1, k, k - 22);
            }
          }
        const cloth = new THREE.BufferGeometry();
        cloth.setAttribute(
          "position",
          new THREE.Float32BufferAttribute(vertices, 3),
        );
        cloth.setIndex(indices);
        cloth.computeVertexNormals();
        joint.add(
          new THREE.Mesh(cloth, face > 0 ? blackCoatMat : charcoalShirtMat),
        );
      }
      for (const edge of [-1, 1])
        seam(
          joint,
          silverMat,
          [point(edge, 0), point(edge, 0.5), point(edge, 1)],
          0.005,
          0.003,
        );
      seam(
        joint,
        silverMat,
        Array.from({ length: 21 }, (_, i) => point(i / 10 - 1, 0.966)),
        0.004,
        0.004,
        24,
      );
      // Trace the cloth itself so the embroidery bends with each panel.
      for (const edge of [-1, 1]) {
        const bind = (u: number, t: number): Point => {
          const [x, y, z] = point(edge * u, t);
          return [x, y, z - 0.007];
        };
        seam(
          joint,
          trim,
          [bind(0.905, 0.15), bind(0.905, 0.57), bind(0.905, 0.91)],
          0.0028,
          0.0017,
          15,
        );
        seam(
          joint,
          trim,
          [bind(0.905, 0.91), bind(0.765, 0.87), bind(0.616, 0.93)],
          0.003,
          0.0018,
        );
        if (!side) {
          seam(
            joint,
            trim,
            [bind(0, 0.53), bind(0.32, 0.72), bind(0, 0.891)],
            0.005,
            0.0025,
            14,
          );
          seam(
            joint,
            piping,
            [bind(0, 0.654), bind(0.15, 0.744), bind(0, 0.807)],
            0.004,
            0.0018,
            12,
          );
        }
      }
      joint.position.set(side * 0.161, 0.026, side ? -0.077 : -0.149);
      joint.rotation.y = -side * 0.87;
      this.playerSpine.add(joint);
    };
    panel(this.coatTailCenter, 0);
    panel(this.coatTailLeft, -1);
    panel(this.coatTailRight, 1);

    // Jaw, eye planes and swept locks
    this.playerHead.position.y = 0.62;
    this.playerSpine.add(this.playerHead);

    const neck = makeCelMesh(
      new THREE.CylinderGeometry(0.058, 0.068, 0.12, 10),
      skinMat,
      0.008,
    );
    neck.position.y = 0.02;
    this.playerHead.add(neck);
    const shade = createCelMaterial({
      color: 0xe5a38b,
      shadowColor: 0xce8d7b,
      specStrength: 0,
      rimStrength: 0,
    });
    const throat = loft(
      [
        [-0.012, 0.066, 0.066],
        [0.072, 0.061, 0.061],
      ],
      24,
    );
    const tp = throat.attributes.position;
    for (let i = 0; i < 24; i++)
      tp.setY(i, 0.008 + 0.23 * tp.getX(i) - 0.38 * tp.getZ(i));
    throat.computeVertexNormals();
    this.playerHead.add(new THREE.Mesh(throat, shade));

    for (const s of [-1, 1]) {
      const earpiece = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.019),
        trim,
      );
      earpiece.position.set(s * 0.144, 0.114, 0.01);
      this.playerHead.add(earpiece);
    }

    this.portraitMap = portraitInk();
    const face = makeCelMesh(
      portraitGeometry(),
      this.portraitMap
        ? new THREE.MeshBasicMaterial({ map: this.portraitMap })
        : skinMat,
      0.0027,
    );
    this.playerHead.add(face);
    for (const s of [-1, 1]) {
      sculpt(
        this.playerHead,
        skinMat,
        [
          [0.091, 0.002, 0.005],
          [0.119, 0.019, 0.02],
          [0.156, 0.022, 0.028],
          [0.173, 0.001, 0.002],
        ],
        0.003,
        10,
      ).position.x = s * 0.131;
    }
    sweptHair(this.playerHead, hairMat);
    this.playerHead.scale.setScalar(0.92);

    // Articulated Multi-Joint Arms (Shoulder -> UpperArm -> Elbow/Forearm -> Wrist/Sword)
    const upperArmGeo = loft(
      [
        [-0.297, 0.061, 0.062],
        [-0.253, 0.074, 0.073],
        [-0.219, 0.063, 0.066],
        [-0.178, 0.074, 0.078],
        [-0.074, 0.086, 0.087],
        [0, 0.092, 0.09],
        [0.053, 0.071, 0.074],
        [0.072, 0.008, 0.01],
      ],
      18,
      0.045,
    );
    const forearmGeo = loft(
      [
        [-0.255, 0.047, 0.046],
        [-0.195, 0.057, 0.058],
        [-0.128, 0.064, 0.062],
        [-0.057, 0.073, 0.074],
        [0, 0.061, 0.062],
        [0.034, 0.033, 0.034],
      ],
      16,
      0.03,
    );

    // Pinch the sleeve along two oblique creases above the elbow.
    for (const geo of [upperArmGeo, forearmGeo]) {
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          y = p.getY(i),
          z = p.getZ(i);
        p.setXYZ(
          i,
          x * 0.89,
          y +
            Math.sin(42 * y + 0.4) * z * 0.26 * Math.sin((Math.PI * y) / 0.28),
          z * 0.91,
        );
      }
      geo.computeVertexNormals();
    }

    // RIGHT ARM + ELUCIDATOR (阐释者)
    this.playerShoulderR.position.set(0.229, 0.48, 0);
    this.playerShoulderR.add(makeCelMesh(upperArmGeo, blackCoatMat, 0.009));
    this.playerElbowR.position.set(0, -0.27, 0);
    this.playerElbowR.add(makeCelMesh(forearmGeo, blackCoatMat, 0.009));
    const cuffR = new THREE.Mesh(
      new THREE.CylinderGeometry(0.054, 0.054, 0.045, 9),
      silverMat,
    );
    cuffR.position.y = -0.22;
    this.playerElbowR.add(cuffR);

    this.playerWristR.position.set(0, -0.26, 0);
    const handR = makeCelMesh(
      new THREE.SphereGeometry(0.048, 8, 8),
      charcoalShirtMat,
      0.006,
    );
    this.playerWristR.add(handR);

    const elu = buildElucidatorGroup();
    elu.root.rotation.x = Math.PI * 0.46;
    this.rightBladeBase = elu.baseNode;
    this.rightBladeTip = elu.tipNode;
    this.playerWristR.add(elu.root);

    this.playerElbowR.add(this.playerWristR);
    this.playerShoulderR.add(this.playerElbowR);
    this.playerSpine.add(this.playerShoulderR);

    // LEFT ARM + DARK REPULSER (逐暗者)
    this.playerShoulderL.position.set(-0.229, 0.48, 0);
    this.playerShoulderL.add(makeCelMesh(upperArmGeo, blackCoatMat, 0.009));
    this.playerElbowL.position.set(0, -0.27, 0);
    this.playerElbowL.add(makeCelMesh(forearmGeo, blackCoatMat, 0.009));
    const cuffL = new THREE.Mesh(
      new THREE.CylinderGeometry(0.054, 0.054, 0.045, 9),
      silverMat,
    );
    cuffL.position.y = -0.22;
    this.playerElbowL.add(cuffL);

    this.playerWristL.position.set(0, -0.26, 0);
    const handL = makeCelMesh(
      new THREE.SphereGeometry(0.048, 8, 8),
      charcoalShirtMat,
      0.006,
    );
    this.playerWristL.add(handL);

    const dr = buildDarkRepulserGroup();
    dr.root.rotation.x = Math.PI * 0.46;
    this.leftBladeBase = dr.baseNode;
    this.leftBladeTip = dr.tipNode;
    this.playerWristL.add(dr.root);

    this.playerElbowL.add(this.playerWristL);
    this.playerShoulderL.add(this.playerElbowL);
    this.playerSpine.add(this.playerShoulderL);

    // Articulated Multi-Joint Legs (Hip -> Thigh -> Knee/Shin -> Boot)
    const thighGeo = loft(
      [
        [-0.436, 0.061, 0.068],
        [-0.373, 0.077, 0.078],
        [-0.318, 0.072, 0.076],
        [-0.154, 0.096, 0.106],
        [0.033, 0.097, 0.124],
      ],
      16,
      0.046,
    );
    const shinGeo = loft(
      [
        [-0.415, 0.059, 0.062],
        [-0.33, 0.063, 0.062],
        [-0.19, 0.078, 0.086, -0.01],
        [-0.079, 0.074, 0.078],
        [0.022, 0.067, 0.077],
      ],
      14,
    );
    const bootFootGeo = loft(
      [
        [-0.469, 0.001, 0.001],
        [-0.468, 0.067, 0.139, 0.05],
        [-0.431, 0.072, 0.143, 0.05],
        [-0.399, 0.067, 0.127, 0.048],
        [-0.365, 0.063, 0.073],
      ],
      14,
    );

    const buildLeg = (
      hipGroup: THREE.Group,
      kneeGroup: THREE.Group,
      xOff: number,
    ) => {
      hipGroup.position.set(xOff, -0.02, 0);
      hipGroup.add(makeCelMesh(thighGeo, charcoalShirtMat, 0.009));
      kneeGroup.position.set(0, -0.41, 0);
      kneeGroup.add(makeCelMesh(shinGeo, blackCoatMat, 0.009));
      const kneePad = new THREE.Mesh(
        loft(
          [
            [-0.063, 0.002, 0.002],
            [-0.027, 0.056, 0.028],
            [0.027, 0.057, 0.031],
            [0.055, 0.006, 0.004],
          ],
          8,
        ),
        silverMat,
      );
      kneePad.position.set(0, -0.02, 0.06);
      kneeGroup.add(kneePad);
      const boot = xOff > 0 ? this.ankleR : this.ankleL;
      boot.position.y = -0.38;
      boot.add(
        makeCelMesh(
          bootFootGeo.clone().translate(0, 0.38, 0),
          blackCoatMat,
          0.008,
        ),
      );
      kneeGroup.add(boot);
      sculpt(
        kneeGroup,
        trim,
        [
          [-0.323, 0.071, 0.069],
          [-0.301, 0.072, 0.071],
        ],
        0,
        12,
      );
      sculpt(
        kneeGroup,
        trim,
        [
          [-0.112, 0.081, 0.079],
          [-0.102, 0.082, 0.08],
        ],
        0,
        12,
      );
      hipGroup.add(kneeGroup);
      this.playerPelvis.add(hipGroup);
    };

    buildLeg(this.playerHipR, this.playerKneeR, 0.105);
    buildLeg(this.playerHipL, this.playerKneeL, -0.105);

    for (const wrist of [this.playerWristL, this.playerWristR]) {
      for (let i = 0; i < 4; i++) {
        const finger = new THREE.Mesh(
          new THREE.SphereGeometry(0.022, 8, 5),
          charcoalShirtMat,
        );
        finger.scale.set(1.6, 1, 0.6);
        finger.position.set(0.012, -0.025, 0.026 * i - 0.039);
        wrist.add(finger);
      }
    }

    for (const side of [-1, 1]) {
      const upper = side > 0 ? this.playerShoulderR : this.playerShoulderL;
      const fore = side > 0 ? this.playerElbowR : this.playerElbowL;
      const hand = side > 0 ? this.playerWristR : this.playerWristL;
      strip(upper, side, graphite, [
        [
          [4, -132, 70],
          [6, -134, 70],
        ],
        [
          [12, -156, 69],
          [42, -152, 61],
        ],
        [
          [53, -184, 43],
          [61, -169, 37],
        ],
        [
          [66, -197, 3],
          [67, -197, 2],
        ],
      ]);
      strip(upper, side, lining, [
        [
          [-44, -185, 51],
          [-41, -187, 54],
        ],
        [
          [7, -212, 65],
          [26, -199, 62],
        ],
        [
          [51, -228, 37],
          [55, -223, 32],
        ],
      ]);
      thread(
        upper,
        side,
        trim,
        [
          [55, 17, -53],
          [74, -49, -28],
          [68, -129, -26],
          [64, -157, -13],
        ],
        2.5,
        0.6,
      );
      sculpt(
        fore,
        lining,
        [
          [-0.23, 0.051, 0.049],
          [-0.19, 0.056, 0.056],
          [-0.097, 0.065, 0.066],
          [-0.077, 0.071, 0.07],
        ],
        0.004,
        16,
      );
      sculpt(
        fore,
        trim,
        [
          [-0.089, 0.072, 0.072],
          [-0.079, 0.073, 0.073],
        ],
        0.001,
        16,
      );
      strip(fore, side, graphite, [
        [
          [0, -85, 72],
          [45, -85, 57],
        ],
        [
          [15, -165, 59],
          [44, -174, 41],
        ],
        [
          [21, -209, 49],
          [22, -209, 49],
        ],
      ]);
      thread(
        fore,
        side,
        piping,
        [
          [44, -85, 59],
          [43, -165, 43],
          [21, -209, 49],
        ],
        2.4,
        0.8,
      );
      const thumb = new THREE.Mesh(
        new THREE.SphereGeometry(0.018, 10, 7),
        graphite,
      );
      thumb.position.set(side * -0.023, 0.014, 0.023);
      thumb.scale.set(1, 2, 1);
      thumb.rotation.z = -side * 0.59;
      hand.add(thumb);
      for (let j = 0; j < 3; j++) {
        thread(
          hand,
          side,
          trim,
          [
            [37, 21, j * 19 - 24],
            [48, 0, j * 19 - 24],
            [40, -18, j * 19 - 23],
          ],
          1.8,
          0.4,
        );
      }
      const shin = side > 0 ? this.playerKneeR : this.playerKneeL;
      const foot = side > 0 ? this.ankleR : this.ankleL;
      strip(shin, side, graphite, [
        [
          [0, -60, 84],
          [39, -82, 68],
        ],
        [
          [0, -136, 83],
          [40, -128, 69],
        ],
        [
          [0, -273, 65],
          [20, -245, 67],
        ],
        [
          [0, -311, 63],
          [2, -311, 63],
        ],
      ]);
      thread(
        shin,
        side,
        trim,
        [
          [46, -105, 66],
          [38, -184, 67],
          [19, -262, 67],
          [0, -311, 65],
        ],
        2.8,
        1,
      );
      sculpt(
        foot,
        lining,
        [
          [-0.091, 0.067, 0.141, 0.05],
          [-0.078, 0.074, 0.147, 0.049],
        ],
        0.003,
        20,
      );
      for (let i = 0; i < 3; i++)
        thread(
          foot,
          side,
          graphite,
          [
            [0, 8 - i * 10, 63 + i * 20],
            [38, -3 - i * 10, 54 + i * 20],
            [64, -33 - i * 10, 13 + i * 20],
          ],
          4,
          2,
        );
    }
    this.weaponR = elu.root;
    this.weaponL = dr.root;
    // Live HDR photon edge filament on Elucidator & Dark Repulser (scales with forge temper + Overdrive)
    for (const [swordRoot, baseCol] of [
      [elu.root, new THREE.Color(0.55, 1.35, 2.2)],
      [dr.root, new THREE.Color(0.35, 2.15, 1.85)],
    ] as Array<[THREE.Group, THREE.Color]>) {
      const edgeMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uGlowColor: { value: baseCol },
          uBoost: { value: 0.24 },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform vec3 uGlowColor;
          uniform float uBoost;
          varying vec2 vUv;
          void main() {
            float spine = 1.0 - abs(vUv.x * 2.0 - 1.0);
            float taper = sin(vUv.y * 3.14159265);
            float a = pow(spine, 2.4) * taper * uBoost;
            if (a < 0.008) discard;
            gl_FragColor = vec4(uGlowColor * (1.35 + uBoost) * a, a);
            #include <colorspace_fragment>
          }
        `,
      });
      const stripMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(0.11, 1.18),
        edgeMat,
      );
      stripMesh.position.set(0, 0.76, 0);
      swordRoot.add(stripMesh);
      this.swordEdgeMats.push(edgeMat);
    }
    // Riveted collar, harness and bracers stay rigid over the soft skin.
    // Keep them separate from the proxy batches used for afterimages.
    const steel = createCelMaterial({
      color: 0xa8bfd5,
      shadowColor: 0x64728c,
      rimStrength: 0.16,
      specStrength: 0.42,
    });
    const inlay = createCelMaterial({
      color: 0x87dded,
      shadowColor: 0x4295ae,
      specStrength: 0.48,
    });
    const leather = createCelMaterial({
      color: 0x24283b,
      shadowColor: 0x15192a,
      rimStrength: 0.06,
      specStrength: 0.06,
    });
    const rivet = (
      joint: THREE.Group,
      mat: THREE.Material,
      x: number,
      y: number,
      z: number,
      r = 0.006,
    ) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 6), mat);
      m.position.set(x, y, z);
      joint.add(m);
    };
    sculpt(
      fittings,
      leather,
      [
        [0.416, 0.149, 0.122],
        [0.455, 0.167, 0.116],
        [0.492, 0.167, 0.112],
        [0.527, 0.139, 0.101],
        [0.55, 0.106, 0.088],
        [0.593, 0.078, 0.079],
      ],
      0.002,
      28,
    );
    for (const s of [-1, 1]) {
      // Piped lapel with a doubled edge.
      strip(fittings, s, graphite, [
        [
          [141, 616, 140],
          [153, 599, 123],
        ],
        [
          [105, 512, 147],
          [158, 525, 112],
        ],
        [
          [86, 473, 148],
          [134, 495, 135],
        ],
        [
          [62, 409, 150],
          [141, 466, 128],
        ],
        [
          [40, 368, 149],
          [86, 401, 146],
        ],
        [
          [28, 310, 144],
          [30, 310, 143],
        ],
      ]);
      thread(
        fittings,
        s,
        piping,
        [
          [143, 624, 141],
          [106, 518, 148],
          [78, 449, 151],
          [42, 370, 151],
          [29, 309, 144],
        ],
        3.8,
        1.8,
      );
      thread(
        fittings,
        s,
        trim,
        [
          [144, 607, 142],
          [118, 519, 148],
          [94, 452, 151],
          [58, 379, 151],
          [31, 309, 145],
        ],
        1.6,
        0.7,
      );
      thread(
        fittings,
        s,
        steel,
        [
          [108, 486, 145],
          [140, 467, 129],
          [82, 399, 148],
          [44, 354, 148],
        ],
        1.7,
        0.5,
      );
      thread(
        fittings,
        s,
        trim,
        [
          [0, 550, 96],
          [52, 558, 85],
          [91, 563, 35],
        ],
        2.2,
        1,
      );
      for (let k = 0; k < 2; k++)
        rivet(
          fittings,
          steel,
          s * (0.103 + k * 0.009),
          0.49 + k * 0.022,
          0.15,
          0.004,
        );
      // Contoured clasp and enamel inset.
      thread(
        fittings,
        s,
        steel,
        [
          [0, 455, 146],
          [32, 431, 155],
          [24, 408, 157],
          [0, 384, 151],
        ],
        4.7,
        2,
      );
      thread(
        fittings,
        s,
        silverMat,
        [
          [0, 447, 151],
          [21, 428, 158],
          [0, 395, 159],
        ],
        2.3,
        0.8,
      );
      thread(
        fittings,
        s,
        steel,
        [
          [29, 428, 153],
          [57, 436, 149],
          [74, 457, 148],
        ],
        4,
        1.8,
      );
      thread(
        fittings,
        s,
        trim,
        [
          [56, 434, 151],
          [49, 415, 152],
          [23, 407, 153],
        ],
        1.5,
        0.7,
      );
      strip(fittings, s, leather, [
        [
          [0, 453, 143],
          [0, 452, 143],
        ],
        [
          [0, 420, 151],
          [30, 426, 154],
        ],
        [
          [0, 388, 150],
          [1, 388, 150],
        ],
      ]);
      const bracer = new THREE.Group();
      (s > 0 ? this.playerElbowR : this.playerElbowL).add(bracer);
      outfit.push(bracer);
      sculpt(
        bracer,
        leather,
        [
          [-0.214, 0.055, 0.058],
          [-0.187, 0.058, 0.061],
          [-0.123, 0.069, 0.071],
          [-0.103, 0.072, 0.074],
        ],
        0.003,
        18,
      );
      for (const [h, r] of [
        [-0.21, 0.058],
        [-0.12, 0.073],
        [-0.107, 0.074],
      ]) {
        sculpt(
          bracer,
          h < -0.11 ? trim : piping,
          [
            [h, r, r + 0.002],
            [h + 0.005, r + 0.001, r + 0.003],
          ],
          0,
          18,
        );
      }
      for (const q of [-1, 1])
        thread(
          bracer,
          q,
          steel,
          [
            [0, -118, 76],
            [24, -143, 66],
            [0, -194, 64],
          ],
          2.6,
          0.5,
        );
      rivet(bracer, inlay, 0, -0.148, 0.069, 0.007);
      const gaiter = new THREE.Group();
      (s > 0 ? this.playerKneeR : this.playerKneeL).add(gaiter);
      outfit.push(gaiter);
      sculpt(
        gaiter,
        leather,
        [
          [-0.375, 0.056, 0.06],
          [-0.346, 0.063, 0.065],
          [-0.321, 0.057, 0.063],
          [-0.268, 0.064, 0.071],
          [-0.178, 0.071, 0.078, -0.007],
          [-0.117, 0.071, 0.078],
          [-0.075, 0.073, 0.076],
          [-0.059, 0.067, 0.069],
        ],
        0.003,
        18,
        0.033,
      );
      for (const [h, r] of [
        [-0.07, 0.073],
        [-0.089, 0.073],
        [-0.297, 0.061],
      ]) {
        sculpt(
          gaiter,
          leather,
          [
            [h, r, r + 0.005],
            [h + 0.017, r + 0.001, r + 0.006],
          ],
          0.002,
          20,
        );
        sculpt(
          gaiter,
          trim,
          [
            [h + 0.013, r + 0.003, r + 0.008],
            [h + 0.017, r + 0.003, r + 0.008],
          ],
          0,
          20,
        );
        rivet(gaiter, piping, s * 0.035, h + 0.009, r + 0.002, 0.005);
      }
      for (const q of [-1, 1]) {
        thread(
          gaiter,
          q,
          trim,
          [
            [0, -102, 81],
            [25, -139, 71],
            [0, -209, 71],
          ],
          2.6,
          1,
        );
      }
      const beltWing = new THREE.Group();
      this.playerPelvis.add(beltWing);
      outfit.push(beltWing);
      for (const h of [-0.044, 0.044])
        thread(
          beltWing,
          s,
          trim,
          [
            [0, h * 1000, 195],
            [75, h * 1000, 179],
            [143, h * 1000, 127],
            [193, h * 1000, 0],
          ],
          1.6,
          1,
        );
      for (const x of [0.061, 0.094, 0.126]) {
        const z = Math.sqrt(0.193 ** 2 - x * x);
        rivet(beltWing, steel, s * x, 0, z, 0.006);
      }
    }
    // A recessed diamond at the collar joint catches the sky light.
    for (const side of [-1, 1]) {
      thread(
        fittings,
        side,
        trim,
        [
          [0, 627, -169],
          [91, 631, -146],
          [141, 626, -83],
          [154, 618, 10],
          [146, 599, 108],
        ],
        1.8,
        1.5,
      );
      thread(
        fittings,
        side,
        steel,
        [
          [0, 533, 108],
          [46, 534, 102],
          [86, 553, 67],
        ],
        1.2,
        0.6,
      );
    }
    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.015), inlay);
    crest.scale.set(0.77, 1.46, 0.65);
    crest.position.set(0, 0.424, 0.16);
    fittings.add(crest);
    // Keep the rig-specific cuffs and greaves out of the loading proxy.
    for (const part of outfit)
      if (part !== uniform && part !== guard && part.name !== "Sheath")
        part.visible = false;

    bakeSculpt(this.playerPelvis, [
      ...outfit,
      elu.root,
      dr.root,
      this.ankleR,
      this.ankleL,
      this.playerSpine,
      this.playerHead,
      this.coatTailCenter,
      this.coatTailLeft,
      this.coatTailRight,
      this.playerHipR,
      this.playerKneeR,
      this.playerHipL,
      this.playerKneeL,
      this.playerShoulderR,
      this.playerElbowR,
      this.playerWristR,
      this.playerShoulderL,
      this.playerElbowL,
      this.playerWristL,
    ]);
    this.playerRoot.position.copy(this.playerPos);
    this.playerRoot.rotation.y = this.playerYaw;
    this.scene.add(this.playerRoot);
    void this.dressAvatar(outfit);

    this.trailRight = new BladeTrailRibbon(20, 0x28486e, 0xa8f0ff);
    this.trailLeft = new BladeTrailRibbon(20, 0x1d9e78, 0xb8fff2);
    this.scene.add(this.trailRight.mesh, this.trailLeft.mesh);
    this.trailRight.reset(this.playerPos);
    this.trailLeft.reset(this.playerPos);
  }

  private _buildSkillVfxMeshes(): void {
    this.sparkMesh = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(1),
      new THREE.MeshBasicMaterial(),
      this.sparkPool.length,
    );
    this.sparkMesh.frustumCulled = false;
    this.sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.sparkMesh.visible = false;
    this.scene.add(this.sparkMesh);
    const splits: number[] = [];
    for (let i = 0; i < 13; i++) {
      let x = 0,
        z = 0;
      for (let k = 0; k < 6; k++) {
        const a = i * 2.4 + 0.26 * Math.sin(i * 2 + k * 3);
        const r = (0.32 + 0.156 * Math.sin(i * 7)) * (k + 1);
        const u = Math.sin(a) * r,
          v = Math.cos(a) * r;
        const w = 0.025 * (1 - k / 6);
        const dx = w * Math.cos(a),
          dz = -w * Math.sin(a);
        splits.push(
          x - dx,
          0,
          z - dz,
          x + dx,
          0,
          z + dz,
          u,
          0,
          v,
          u,
          0,
          v,
          u + dx * 0.72,
          0,
          v + dz * 0.72,
          x + dx,
          0,
          z + dz,
        );
        x = u;
        z = v;
      }
    }
    const fissures = new THREE.BufferGeometry();
    fissures.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(splits, 3),
    );
    this.cracks = new THREE.Mesh(
      fissures,
      new THREE.MeshBasicMaterial({
        color: 0x19384f,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    this.cracks.visible = false;
    this.scene.add(this.cracks);
    const pts = [
      new THREE.Vector3(0, 0.5, -3.5),
      new THREE.Vector3(3.5, 0.5, 0),
      new THREE.Vector3(3.5, 0.5, 0),
      new THREE.Vector3(0, 0.5, 3.5),
      new THREE.Vector3(0, 0.5, 3.5),
      new THREE.Vector3(-3.5, 0.5, 0),
      new THREE.Vector3(-3.5, 0.5, 0),
      new THREE.Vector3(0, 0.5, -3.5),
      new THREE.Vector3(0, 1.0, -2.3),
      new THREE.Vector3(2.3, 1.0, 0),
      new THREE.Vector3(2.3, 1.0, 0),
      new THREE.Vector3(0, 1.0, 2.3),
      new THREE.Vector3(0, 1.0, 2.3),
      new THREE.Vector3(-2.3, 1.0, 0),
      new THREE.Vector3(-2.3, 1.0, 0),
      new THREE.Vector3(0, 1.0, -2.3),
    ];
    const sqGeo = new THREE.BufferGeometry().setFromPoints(pts);
    this.squareFrameMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(0.55, 2.2, 2.6),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
    });
    this.squareFrameMesh = new THREE.LineSegments(sqGeo, this.squareFrameMat);
    this.squareFrameMesh.visible = false;
    this.scene.add(this.squareFrameMesh);

    const beamGeo = new THREE.CylinderGeometry(0.09, 0.42, 9.0, 14);
    beamGeo.rotateX(Math.PI / 2);
    beamGeo.translate(0, 0, 4.5);
    this.vorpalBeamMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.4, 0.36, 0.62),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.vorpalBeamMesh = new THREE.Mesh(beamGeo, this.vorpalBeamMat);
    this.vorpalBeamMesh.visible = false;
    this.scene.add(this.vorpalBeamMesh);
  }

  private _bindKeyboard(): void {
    if (typeof window === "undefined" || this.keyboardBound) return;
    this.keyboardBound = true;

    this._onKeyDown = (e: KeyboardEvent) => {
      if (
        this.paused ||
        document.documentElement.dataset.realm !== "celestial" ||
        document.documentElement.dataset.saoRaid !== "true"
      )
        return;
      if (
        document.querySelector(".sao-stage-root:not(.is-exiting)") &&
        (document.querySelector(".sao-stage-root") as HTMLElement)?.style
          .display !== "none"
      ) {
        return;
      }
      if (
        (e.target as HTMLElement)?.closest("input,textarea,select,dialog[open]")
      ) {
        return;
      }

      const code = e.code;
      if (
        code === "KeyW" ||
        code === "KeyA" ||
        code === "KeyS" ||
        code === "KeyD" ||
        code === "ArrowUp" ||
        code === "ArrowDown" ||
        code === "ArrowLeft" ||
        code === "ArrowRight"
      ) {
        this.keysDown.add(code);
        this.clickMoveTarget = null;
        return;
      }

      if (code === "KeyJ") {
        e.preventDefault();
        this.triggerAction("attack");
      } else if (
        code === "Space" ||
        code === "ShiftLeft" ||
        code === "ShiftRight"
      ) {
        e.preventDefault();
        this.triggerAction("dodge");
      } else if (code === "Digit1") {
        e.preventDefault();
        this.triggerAction(this.skillOrder[0]);
      } else if (code === "Digit2") {
        e.preventDefault();
        this.triggerAction(this.skillOrder[1]);
      } else if (code === "Digit3") {
        e.preventDefault();
        this.triggerAction(this.skillOrder[2]);
      } else if (code === "Digit4") {
        e.preventDefault();
        this.triggerAction(this.skillOrder[3]);
      } else if (code === "KeyH") {
        e.preventDefault();
        this.triggerAction("heal");
      } else if (code === "KeyF" || code === "Digit5") {
        e.preventDefault();
        this.triggerAction("overdrive");
      } else if (
        code === "KeyR" &&
        (this.phase === "victory" || this.phase === "defeated")
      ) {
        e.preventDefault();
        this.triggerAction("restart");
      }
    };

    this._onKeyUp = (e: KeyboardEvent) => {
      this.keysDown.delete(e.code);
    };

    this._onBlur = () => {
      this.keysDown.clear();
      this.externalMove.set(0, 0);
    };

    window.addEventListener("keydown", this._onKeyDown);
    window.addEventListener("keyup", this._onKeyUp);
    window.addEventListener("blur", this._onBlur);
  }

  // =========================================================================
  // Sculpted Multi-Joint Enemies & Floor 74 Boss "The Gleam Eyes"
  // =========================================================================

  private _spawnWave(wave: number): void {
    this._clearEnemies();
    this.waveNumber = wave;
    this.phase = "combat";

    if (wave === 1) {
      this._createEnemy("boar", -3.4, -3.4);
      this._createEnemy("boar", 3.4, -3.8);
      this._createEnemy("kobold", -1.5, -6.4);
      this._createEnemy("kobold", 1.8, -6.2);
    } else if (wave === 2) {
      this._createEnemy("knight", -3.2, -4.8);
      this._createEnemy("knight", 3.2, -4.8);
      this._createEnemy("golem", 0, -7.2);
    } else {
      this._createEnemy("gleam_eyes", 0, -6.0);
      this.onSfx?.({ type: "bossWarn" });
      this._setBanner(
        "WARNING // 第 74 层守层头目降临",
        "WARNING // FLOOR 74 BOSS APPEARS",
        "THE GLEAM EYES · 闪耀魔眼（红环收缩瞬间按 SPACE 交叉剑弹反破防）",
        "THE GLEAM EYES · PRESS [SPACE] BEFORE STRIKE FOR X-GUARD PARRY",
        4.0,
      );
    }
  }

  private _createEnemy(kind: EnemyKind, x: number, z: number): EnemyEntity {
    const root = new THREE.Group();
    const torso = new THREE.Group();
    const headGroup = new THREE.Group();
    let jawGroup: THREE.Group | null = null;
    const rightArm = new THREE.Group();
    const rightForearm = new THREE.Group();
    const leftArm = new THREE.Group();
    const rightLeg = new THREE.Group();
    const leftLeg = new THREE.Group();
    let polearm: THREE.Group | undefined;
    let tailGroup: THREE.Group | null = null;
    const celMats: THREE.ShaderMaterial[] = [];
    const enrageMats: THREE.ShaderMaterial[] = [];

    const regMat = (opts: CelMaterialOpts) => {
      const m = createCelMaterial(opts);
      celMats.push(m);
      return m;
    };

    const scaleMul = 1 + Math.max(0, this.floorNumber - 74) * 0.18;
    let nameZh = "狂暴野猪";
    let nameEn = "FRENZY BOAR";
    let isBoss = false;
    let bars = 1;
    let maxHp = Math.round(950 * scaleMul);
    let radius = 0.75;
    let chestHeight = 0.75;
    let speed = 3.6;
    let attackRange = 2.25;
    let attackDamage = 780;
    let windupDuration = 0.85;
    let pattern: "charge" | "cleave" | "slam" = "charge";

    if (kind === "boar") {
      const hideMat = regMat({ color: 0x6b4f3d, shadowColor: 0x402c22 });
      const maneMat = regMat({
        color: 0xd64535,
        shadowColor: 0x87231b,
        emissive: 0xc83232,
        emissiveStrength: 0.15,
      });
      const tuskMat = regMat({ color: 0xf7f3e8, shadowColor: 0xc2b9a5 });

      torso.position.y = 0.58;
      const bodyProfile = [
        new THREE.Vector2(0.05, -0.58),
        new THREE.Vector2(0.38, -0.32),
        new THREE.Vector2(0.46, 0.12),
        new THREE.Vector2(0.34, 0.48),
        new THREE.Vector2(0.14, 0.74),
        new THREE.Vector2(0.02, 0.82),
      ];
      const bodyGeo = new THREE.LatheGeometry(bodyProfile, 12);
      bodyGeo.rotateX(Math.PI / 2);
      bodyGeo.scale(0.95, 1.0, 1.0);
      torso.add(makeCelMesh(bodyGeo, hideMat, 0.015));

      sculpt(
        torso,
        hideMat,
        [
          [-0.21, 0.09, 0.082, 0.667],
          [-0.115, 0.182, 0.145, 0.748],
          [0.02, 0.174, 0.157, 0.743],
          [0.16, 0.093, 0.11, 0.664],
        ],
        0.012,
      );
      const ember = regMat({
        color: 0xff943a,
        emissive: 0xff6020,
        emissiveStrength: 0.55,
      });
      for (const s of [-1, 1]) {
        seam(
          torso,
          ember,
          [
            [s * 0.115, 0.113, 0.745],
            [s * 0.184, 0.167, 0.688],
            [s * 0.22, 0.173, 0.579],
          ],
          0.029,
          0.01,
        );
        seam(
          torso,
          hideMat,
          [
            [s * 0.095, 0.14, 0.73],
            [s * 0.174, 0.217, 0.685],
            [s * 0.264, 0.216, 0.56],
          ],
          0.046,
          0.034,
        );
        seam(
          torso,
          maneMat,
          [
            [s * 0.12, 0.39, 0.33],
            [s * 0.19, 0.49, 0.11],
            [s * 0.19, 0.48, -0.24],
          ],
          0.08,
          0.006,
        );
      }
      // Fiery dorsal mane bristles
      for (let m = 0; m < 5; m++) {
        const bristle = makeCelMesh(
          new THREE.ConeGeometry(0.11, 0.36 - m * 0.03, 5),
          maneMat,
          0.01,
        );
        bristle.position.set(0, 0.48 - m * 0.05, 0.32 - m * 0.2);
        bristle.rotation.x = -0.45;
        torso.add(bristle);
      }

      // Curved Tapered Ivory Tusks + Ears + Glowing Eyes
      for (const s of [-1, 1]) {
        const tuskGeo = buildTaperedCurveGeometry(
          [
            new THREE.Vector3(s * 0.18, -0.06, 0.62),
            new THREE.Vector3(s * 0.32, 0.02, 0.82),
            new THREE.Vector3(s * 0.36, 0.28, 0.92),
          ],
          0.055,
          0.008,
          8,
          6,
        );
        torso.add(makeCelMesh(tuskGeo, tuskMat, 0.008));

        const ear = makeCelMesh(
          new THREE.ConeGeometry(0.08, 0.22, 5),
          hideMat,
          0.008,
        );
        ear.position.set(s * 0.24, 0.32, 0.42);
        ear.rotation.set(0.3, 0, -s * 0.6);
        torso.add(ear);
      }

      const legGeo = new THREE.CylinderGeometry(0.09, 0.065, 0.48, 7);
      legGeo.translate(0, -0.22, 0);
      rightLeg.position.set(0.24, 0.46, 0.3);
      rightLeg.add(makeCelMesh(legGeo, hideMat, 0.01));
      const backLegR = makeCelMesh(legGeo, hideMat, 0.01);
      backLegR.position.z = -0.62;
      rightLeg.add(backLegR);

      leftLeg.position.set(-0.24, 0.46, 0.3);
      leftLeg.add(makeCelMesh(legGeo, hideMat, 0.01));
      const backLegL = makeCelMesh(legGeo, hideMat, 0.01);
      backLegL.position.z = -0.62;
      leftLeg.add(backLegL);

      torso.add(headGroup);
      rightArm.add(rightForearm);
      torso.add(rightArm, leftArm);
      root.add(torso, rightLeg, leftLeg);
    } else if (kind === "gleam_eyes") {
      // =====================================================================
      // FLOOR 74 BOSS: THE GLEAM EYES (闪耀魔眼) — Sculpted Anatomical Demon Minotaur!
      // =====================================================================
      nameZh = "闪耀魔眼";
      nameEn = "THE GLEAM EYES";
      isBoss = true;
      bars = 4;
      maxHp = Math.round(10800 * scaleMul);
      radius = 1.55;
      chestHeight = 2.15;
      speed = 3.5;
      attackRange = 3.75;
      attackDamage = 1950;
      windupDuration = 0.9;
      pattern = "cleave";

      const cobaltSkinMat = regMat({
        color: 0x244678,
        shadowColor: 0x11223e,
        rimColor: 0x62f2ff,
        rimStrength: 0.62,
        specStrength: 0.35,
      });
      const darkBronzeMat = regMat({
        color: 0x2e364a,
        shadowColor: 0x151926,
        rimColor: 0xa6c4e8,
        specStrength: 0.82,
      });
      const giltArmorMat = regMat({
        color: 0xc89d54,
        shadowColor: 0x735221,
        specStrength: 0.9,
      });
      const gleamCyanMat = regMat({
        color: 0x56f2ff,
        shadowColor: 0x189ab4,
        emissive: 0x38d4ec,
        emissiveStrength: 0.85,
        specStrength: 0.95,
      });
      const hornBoneMat = regMat({
        color: 0xd6eaf8,
        shadowColor: 0x6b93b5,
        specStrength: 0.72,
      });
      const fangMat = regMat({ color: 0xf7f5ee, shadowColor: 0xc4bca8 });

      // Dedicated Unbaked HDR Demon Mana / Eye-Flame Shader (blooms in HDR & shifts Cyan -> Crimson-Violet in Phase 2!)
      const bossFlameMat = new THREE.ShaderMaterial({
        uniforms: {
          uEnrage: { value: 0.0 },
          uPulse: { value: 1.0 },
        },
        vertexShader: `
          varying vec3 vNormalW;
          varying vec3 vViewDir;
          void main() {
            vec4 worldPos = modelMatrix * vec4(position, 1.0);
            vNormalW = normalize(mat3(modelMatrix) * normal);
            vViewDir = normalize(cameraPosition - worldPos.xyz);
            gl_Position = projectionMatrix * viewMatrix * worldPos;
          }
        `,
        fragmentShader: `
          uniform float uEnrage;
          uniform float uPulse;
          varying vec3 vNormalW;
          varying vec3 vViewDir;
          void main() {
            float core = pow(max(0.15, dot(normalize(vNormalW), normalize(vViewDir))), 0.65);
            vec3 cyanHdr = mix(vec3(0.18, 1.25, 1.85), vec3(1.15, 2.55, 3.1), core);
            vec3 crimsonHdr = mix(vec3(1.85, 0.16, 0.58), vec3(3.2, 0.95, 1.55), core);
            vec3 col = mix(cyanHdr, crimsonHdr, uEnrage) * uPulse;
            gl_FragColor = vec4(col, 1.0);
            #include <colorspace_fragment>
          }
        `,
      });
      enrageMats.push(bossFlameMat);

      // Sculpted Muscular V-Taper Demon Torso (Lathe anatomical ribcage + narrow waist!)
      torso.position.y = 1.52;
      torso.scale.set(0.92, 1.04, 0.95);
      const bossTorsoProfile = [
        new THREE.Vector2(0.44, -0.15),
        new THREE.Vector2(0.5, 0.24),
        new THREE.Vector2(0.75, 0.68),
        new THREE.Vector2(1.08, 1.15),
        new THREE.Vector2(0.98, 1.48),
        new THREE.Vector2(0.42, 1.62),
      ];
      const bossTorsoGeo = new THREE.LatheGeometry(bossTorsoProfile, 32);
      bossTorsoGeo.scale(1.14, 1.0, 0.82);
      torso.add(makeCelMesh(bossTorsoGeo, cobaltSkinMat, 0.024));

      // Clean Angular Obsidian-Gilt Demon Pectoral Guard & Sharp Waist Faulds (zero cluttered tubes!)
      for (const s of [-1, 1]) {
        const plateShape = new THREE.Shape();
        plateShape.moveTo(0, 0.18);
        plateShape.lineTo(s * 0.58, 0.36);
        plateShape.lineTo(s * 0.66, 0.04);
        plateShape.lineTo(s * 0.38, -0.18);
        plateShape.lineTo(0, -0.1);
        plateShape.closePath();
        const plateGeo = new THREE.ExtrudeGeometry(plateShape, {
          depth: 0.11,
          bevelEnabled: true,
          bevelThickness: 0.026,
          bevelSize: 0.026,
          bevelSegments: 1,
        });
        const chestPlate = makeCelMesh(plateGeo, darkBronzeMat, 0.014);
        chestPlate.position.set(s * 0.09, 1.12, 0.68);
        chestPlate.rotation.y = s * 0.24;
        chestPlate.rotation.x = -0.12;
        torso.add(chestPlate);

        // Sleek V-Taper Battle Waist Fauld along outer hip (keeps front silhouette razor-clean)
        const fauldShape = new THREE.Shape();
        fauldShape.moveTo(0, 0.22);
        fauldShape.lineTo(s * 0.34, 0.1);
        fauldShape.lineTo(s * 0.26, -0.34);
        fauldShape.lineTo(0, -0.18);
        fauldShape.closePath();
        const fauldGeo = new THREE.ExtrudeGeometry(fauldShape, {
          depth: 0.06,
          bevelEnabled: true,
          bevelThickness: 0.018,
          bevelSize: 0.018,
          bevelSegments: 1,
        });
        const fauld = makeCelMesh(fauldGeo, darkBronzeMat, 0.012);
        fauld.position.set(s * 0.44, -0.02, 0.18);
        fauld.rotation.set(0.08, s * 0.72, -s * 0.14);
        torso.add(fauld);

        seam(
          torso,
          giltArmorMat,
          [
            [s * 0.12, 1.02, 0.82],
            [s * 0.48, 1.14, 0.74],
            [s * 0.72, 1.38, 0.54],
          ],
          0.022,
          0.008,
        );
      }

      // Blazing HDR Sternum Mana Scar
      const manaScar = new THREE.Mesh(
        buildTaperedCurveGeometry(
          [
            new THREE.Vector3(0, 1.38, 0.84),
            new THREE.Vector3(0, 0.96, 0.78),
            new THREE.Vector3(0, 0.48, 0.63),
          ],
          0.068,
          0.016,
          8,
          6,
        ),
        bossFlameMat,
      );
      torso.add(manaScar);

      // Fiery HDR Dorsal Energy Spines down hunched back
      for (let k = 0; k < 5; k++) {
        const spineGeo = buildTaperedCurveGeometry(
          [
            new THREE.Vector3(0, 1.52 - k * 0.28, -0.58 - k * 0.04),
            new THREE.Vector3(0, 1.78 - k * 0.28, -0.96 - k * 0.05),
            new THREE.Vector3(0, 2.08 - k * 0.3, -1.28),
          ],
          0.13 - k * 0.015,
          0.01,
          7,
          6,
        );
        torso.add(new THREE.Mesh(spineGeo, bossFlameMat));
      }

      // Whipping Tapered Serpent-Demon Tail
      tailGroup = new THREE.Group();
      tailGroup.position.set(0, -0.05, -0.45);
      const tailGeo = buildTaperedCurveGeometry(
        [
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0, -0.25, -0.85),
          new THREE.Vector3(0.25, 0.15, -1.65),
          new THREE.Vector3(0, 0.72, -2.25),
        ],
        0.19,
        0.025,
        14,
        8,
      );
      tailGroup.add(makeCelMesh(tailGeo, cobaltSkinMat, 0.016));
      torso.add(tailGroup);

      // Sculpted Snarling Goat-Demon Skull + Articulated Fanged Jaw + Tapered Helical Horns + Eye Flame Trails!
      headGroup.position.set(0, 1.766, 0.306);
      const midnight = regMat({
        color: 0x142342,
        shadowColor: 0x090d1a,
        rimStrength: 0.1,
      });
      sculpt(
        headGroup,
        cobaltSkinMat,
        [
          [-0.196, 0.222, 0.323, 0.16],
          [-0.11, 0.327, 0.415, 0.106],
          [0.036, 0.409, 0.467, 0.012],
          [0.189, 0.421, 0.403, -0.012],
          [0.283, 0.339, 0.37, -0.018],
          [0.39, 0.24, 0.228, -0.024],
          [0.44, 0.013, 0.038],
        ],
        0.017,
        24,
      );
      sculpt(
        headGroup,
        cobaltSkinMat,
        [
          [-0.174, 0.178, 0.242, 0.517],
          [-0.103, 0.202, 0.299, 0.509],
          [-0.021, 0.175, 0.292, 0.482],
          [0.124, 0.127, 0.194, 0.393],
          [0.211, 0.072, 0.125, 0.317],
        ],
        0.012,
      );
      sculpt(
        headGroup,
        midnight,
        [
          [-0.133, 0.064, 0.065, 0.784],
          [-0.063, 0.154, 0.078, 0.766],
          [-0.018, 0.108, 0.064, 0.748],
        ],
        0.005,
      );
      for (const s of [-1, 1]) {
        seam(
          headGroup,
          midnight,
          [
            [s * 0.085, 0.042, 0.489],
            [s * 0.223, 0.098, 0.43],
            [s * 0.399, 0.135, 0.247],
          ],
          0.074,
          0.051,
        );
        seam(
          headGroup,
          cobaltSkinMat,
          [
            [s * 0.049, 0.131, 0.49],
            [s * 0.28, 0.197, 0.391],
            [s * 0.535, 0.324, 0.114],
          ],
          0.071,
          0.014,
        );
        seam(
          headGroup,
          darkBronzeMat,
          [
            [s * 0.168, -0.165, 0.55],
            [s * 0.324, -0.036, 0.37],
            [s * 0.513, 0.038, 0.006],
          ],
          0.088,
          0.018,
        );
        seam(
          headGroup,
          gleamCyanMat,
          [
            [s * 0.092, 0.061, 0.545],
            [s * 0.209, 0.092, 0.495],
            [s * 0.393, 0.177, 0.341],
          ],
          0.032,
          0.004,
        );
      }

      // Articulated Roaring Lower Jaw + White Ivory Fangs
      jawGroup = new THREE.Group();
      jawGroup.position.set(0, -0.18, 0.18);
      sculpt(
        jawGroup,
        cobaltSkinMat,
        [
          [-0.205, 0.034, 0.094, 0.428],
          [-0.129, 0.194, 0.244, 0.321],
          [-0.056, 0.213, 0.321, 0.274],
          [-0.026, 0.14, 0.25, 0.274],
        ],
        0.012,
      );
      for (let k = 0; k < 5; k++) {
        for (const s of [-1, 1]) {
          const z = 0.428 - k * 0.074;
          seam(
            jawGroup,
            fangMat,
            [
              [s * 0.179, -0.066, z],
              [s * 0.178, -0.01, z],
              [s * 0.164, 0.041, z],
            ],
            0.034,
            0.002,
            4,
          );
          seam(
            headGroup,
            fangMat,
            [
              [s * 0.163, -0.106, z + 0.134],
              [s * 0.171, -0.174, z + 0.134],
              [s * 0.163, -0.24, z + 0.134],
            ],
            0.033,
            0.002,
            4,
          );
        }
      }

      for (const s of [-1, 1]) {
        const bottomFang = makeCelMesh(
          new THREE.ConeGeometry(0.052, 0.22, 6),
          fangMat,
          0.006,
        );
        bottomFang.position.set(s * 0.14, 0.06, 0.48);
        bottomFang.rotation.x = 0.18;
        jawGroup.add(bottomFang);

        const topFang = makeCelMesh(
          new THREE.ConeGeometry(0.048, 0.2, 6),
          fangMat,
          0.006,
        );
        topFang.rotation.x = Math.PI - 0.15;
        topFang.position.set(s * 0.15, -0.12, 0.62);
        headGroup.add(topFang);
      }
      headGroup.add(jawGroup);

      // Massive Tapered 3D Helical Ram Horns + Blazing Slit Eyes + Eye Flame Streamers!
      for (const s of [-1, 1]) {
        const hornGeo = buildTaperedCurveGeometry(
          // alternating growth ridges
          [
            new THREE.Vector3(s * 0.26, 0.22, 0.05),
            new THREE.Vector3(s * 0.72, 0.48, -0.18),
            new THREE.Vector3(s * 1.05, 0.16, -0.52),
            new THREE.Vector3(s * 0.88, -0.26, -0.12),
            new THREE.Vector3(s * 0.98, 0.04, 0.46),
          ],
          0.21,
          0.016,
          48,
          12,
          0.95,
          0.081,
        );
        headGroup.add(makeCelMesh(hornGeo, hornBoneMat, 0.016));

        // Blazing HDR Slit Eye + Streaming Demon Flame Trail ("The Gleam Eyes")
        const eye = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.092, 0),
          bossFlameMat,
        );
        eye.scale.set(1.38, 0.72, 0.85);
        eye.position.set(s * 0.21, 0.085, 0.45);
        headGroup.add(eye);

        const eyeFlameGeo = buildTaperedCurveGeometry(
          [
            new THREE.Vector3(s * 0.23, 0.09, 0.43),
            new THREE.Vector3(s * 0.52, 0.27, 0.06),
            new THREE.Vector3(s * 0.78, 0.54, -0.52),
          ],
          0.068,
          0.004,
          10,
          6,
        );
        headGroup.add(new THREE.Mesh(eyeFlameGeo, bossFlameMat));
      }
      torso.add(headGroup);

      // Concentric horn growth rings follow the exact arc and taper
      // of each horn, including the turn behind the skull.
      const nickel = regMat({
        color: 0x899bb9,
        shadowColor: 0x424e75,
        specStrength: 0.6,
      });
      const azure = regMat({
        color: 0x406da5,
        shadowColor: 0x173366,
        rimStrength: 0.36,
      });
      const deepSteel = regMat({
        color: 0x283657,
        shadowColor: 0x101529,
        specStrength: 0.3,
      });
      const flute = (
        joint: THREE.Group,
        side: number,
        mat: THREE.Material,
        points: Point[],
        r: number,
        end: number,
        flat = 0.53,
      ) => {
        const g = buildTaperedCurveGeometry(
          points.map(([x, y, z]) => new THREE.Vector3(side * x, y, z)),
          r,
          end,
          7,
          5,
          flat,
        );
        joint.add(makeCelMesh(g, mat, 0.005));
      };
      for (const s of [-1, 1]) {
        const arc = new THREE.CatmullRomCurve3(
          [
            [0.26, 0.22, 0.05],
            [0.72, 0.48, -0.18],
            [1.05, 0.16, -0.52],
            [0.88, -0.26, -0.12],
            [0.98, 0.04, 0.46],
          ].map(([x, y, z]) => new THREE.Vector3(s * x, y, z)),
        );
        for (let i = 1; i < 15; i++) {
          const u = i / 16;
          const r = THREE.MathUtils.lerp(0.21, 0.016, u ** 1.15);
          const ridge = new THREE.Mesh(
            new THREE.TorusGeometry(r * 1.02, 0.004 + r * 0.054, 4, 14),
            i <= 2 ? deepSteel : nickel,
          );
          ridge.position.copy(arc.getPointAt(u));
          ridge.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 0, 1),
            arc.getTangentAt(u),
          );
          headGroup.add(ridge);
        }
        for (let i = 0; i < 5; i++) {
          const a = i * 0.087;
          flute(
            headGroup,
            s,
            i % 2 ? midnight : azure,
            [
              [0.16 + a * 0.4, 0.29 - a, -0.08],
              [0.43 + a * 0.32, 0.39 - a * 1.35, -0.24],
              [0.57 + a * 0.34, 0.63 - a * 1.8, -0.69],
              [0.47 + a * 0.6, 0.74 - a * 2, -0.98],
            ],
            0.135,
            0.004,
          );
          flute(
            headGroup,
            s,
            i % 2 ? cobaltSkinMat : nickel,
            [
              [0.19 + a * 0.46, 0.37 - a, -0.076],
              [0.44 + a * 0.34, 0.432 - a * 1.35, -0.24],
              [0.58 + a * 0.34, 0.66 - a * 1.8, -0.69],
            ],
            0.025,
            0.002,
          );
        }
        flute(
          headGroup,
          s,
          deepSteel,
          [
            [0.052, 0.134, 0.475],
            [0.116, 0.345, 0.284],
            [0.15, 0.447, 0.12],
            [0.083, 0.57, -0.173],
          ],
          0.074,
          0.003,
        );
        flute(
          headGroup,
          s,
          nickel,
          [
            [0.04, 0.132, 0.501],
            [0.173, 0.204, 0.443],
            [0.292, 0.242, 0.382],
            [0.455, 0.321, 0.184],
          ],
          0.028,
          0.004,
        );
        flute(
          headGroup,
          s,
          midnight,
          [
            [0.056, -0.024, 0.813],
            [0.092, -0.068, 0.835],
            [0.132, -0.047, 0.805],
          ],
          0.026,
          0.002,
        );
        for (let i = 0; i < 3; i++) {
          const x = 0.261 + i * 0.061;
          flute(
            headGroup,
            s,
            i === 1 ? azure : deepSteel,
            [
              [x, -0.035, 0.416 - i * 0.073],
              [x + 0.1, -0.125, 0.33 - i * 0.078],
              [x + 0.16, -0.27 - i * 0.046, 0.16 - i * 0.076],
            ],
            0.063,
            0.004,
          );
        }
        flute(
          torso,
          s,
          giltArmorMat,
          [
            [0, 1.337, 0.91],
            [0.18, 1.158, 0.95],
            [0.11, 0.954, 0.94],
            [0, 0.831, 0.89],
          ],
          0.036,
          0.012,
        );
      }
      const heart = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.11),
        bossFlameMat,
      );
      heart.scale.set(0.78, 1.92, 0.72);
      heart.position.set(0, 1.125, 0.98);
      torso.add(heart);
      const crest = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.074),
        bossFlameMat,
      );
      crest.position.set(0, 0.245, 0.435);
      crest.scale.set(0.72, 1.78, 0.56);
      headGroup.add(crest);
      for (let i = 0; i < 4; i++) {
        const h = i * 0.064;
        flute(
          jawGroup,
          1,
          i % 2 ? azure : midnight,
          [
            [0, -0.09, 0.476],
            [0, -0.204, 0.435 - h],
            [0, -0.464 + h, 0.291 - h],
          ],
          0.097 - h * 0.27,
          0.003,
        );
      }

      // Articulated Muscular Demon Arms (Shoulder -> Bicep -> Forearm -> Clawed Hand + Serrated Zanbato!)
      const buildDemonArm = (
        armRoot: THREE.Group,
        forearmOut: THREE.Group | null,
        side: number,
      ) => {
        armRoot.position.set(side * 1.12, 1.32, 0.05);
        // Spiked Bronze Pauldron + Bulging Deltoid/Bicep
        sculpt(
          armRoot,
          darkBronzeMat,
          [
            [-0.177, 0.432, 0.382],
            [-0.035, 0.514, 0.451],
            [0.198, 0.445, 0.397],
            [0.333, 0.26, 0.261],
            [0.391, 0.021, 0.014],
          ],
          0.021,
          12,
        ).position.x = side * 0.095;
        for (let k = -1; k <= 1; k++) {
          const z = k * 0.239;
          seam(
            armRoot,
            hornBoneMat,
            [
              [side * 0.248, 0.139, z],
              [side * 0.433, 0.394, z * 1.212],
              [side * 0.643, 0.791 - Math.abs(k) * 0.237, z * 1.408],
            ],
            0.129,
            0.004,
          );
        }
        seam(
          armRoot,
          gleamCyanMat,
          [
            [0, -0.088, 0.428],
            [side * 0.416, 0.034, 0.363],
            [side * 0.595, 0.138, 0.028],
          ],
          0.024,
          0.005,
        );
        sculpt(
          armRoot,
          cobaltSkinMat,
          [
            [-0.892, 0.136, 0.16],
            [-0.782, 0.22, 0.212],
            [-0.576, 0.283, 0.318, 0.034],
            [-0.31, 0.316, 0.264],
            [-0.121, 0.369, 0.361],
            [0.147, 0.233, 0.196],
          ],
          0.018,
        );

        const fGroup = forearmOut ?? new THREE.Group();
        fGroup.position.set(0, -0.82, 0);
        sculpt(
          fGroup,
          cobaltSkinMat,
          [
            [-0.97, 0.087, 0.095],
            [-0.856, 0.214, 0.199],
            [-0.716, 0.169, 0.147],
            [-0.348, 0.257, 0.286],
            [-0.195, 0.291, 0.31],
            [0, 0.216, 0.214],
            [0.078, 0.102, 0.124],
          ],
          0.014,
        );

        const bracer = makeCelMesh(
          new THREE.CylinderGeometry(0.26, 0.22, 0.38, 10),
          darkBronzeMat,
          0.014,
        );
        bracer.position.y = -0.56;
        fGroup.add(bracer);

        // Overlapping bands and fluted vambraces. Bake into the existing
        // shoulder and elbow batches to keep the draw count constant.
        for (const [y, w, d] of [
          [-0.16, 0.467, 0.421],
          [-0.096, 0.507, 0.454],
          [-0.039, 0.531, 0.464],
        ]) {
          sculpt(
            armRoot,
            y < -0.15 ? nickel : deepSteel,
            [
              [y - 0.016, w - 0.027, d - 0.022],
              [y, w, d],
              [y + 0.027, w - 0.004, d - 0.004],
            ],
            0.005,
            22,
          ).position.x = side * 0.095;
        }
        for (let i = -2; i <= 2; i++) {
          const a = i * 0.5;
          const x = 0.095 + Math.sin(a) * 0.52;
          const z = Math.cos(a) * 0.461;
          const stud = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.028),
            nickel,
          );
          stud.position.set(side * x, -0.061, z);
          armRoot.add(stud);
          flute(
            armRoot,
            side,
            i % 2 ? nickel : deepSteel,
            [
              [x, -0.022, z],
              [0.095 + 0.81 * (x - 0.095), 0.228, z * 0.843],
              [0.151, 0.389, 0.05],
            ],
            0.024,
            0.006,
          );
        }
        for (let i = 0; i < 3; i++) {
          const u = i * 0.114;
          flute(
            armRoot,
            side,
            i === 0 ? azure : midnight,
            [
              [0.067 + u, -0.176, 0.327 - u * 0.63],
              [0.115 + u * 0.58, -0.4, 0.304 - u * 0.44],
              [0.041 + u * 0.63, -0.724, 0.224 - u * 0.23],
            ],
            0.062,
            0.003,
          );
        }
        sculpt(
          fGroup,
          deepSteel,
          [
            [-0.799, 0.187, 0.176],
            [-0.752, 0.237, 0.222],
            [-0.539, 0.245, 0.258],
            [-0.358, 0.281, 0.299],
            [-0.312, 0.269, 0.294],
          ],
          0.011,
          16,
        );
        for (const [y, r] of [
          [-0.74, 0.239],
          [-0.689, 0.242],
          [-0.412, 0.281],
          [-0.361, 0.294],
        ]) {
          sculpt(
            fGroup,
            y < -0.4 ? nickel : hornBoneMat,
            [
              [y - 0.013, r - 0.008, r],
              [y, r, r + 0.01],
              [y + 0.019, r - 0.009, r],
            ],
            0.004,
            16,
          );
        }
        for (let i = -2; i <= 2; i++) {
          const a = i * 0.6;
          const x = Math.sin(a),
            z = Math.cos(a);
          flute(
            fGroup,
            side,
            nickel,
            [
              [0.238 * x, -0.694, 0.25 * z],
              [0.261 * x, -0.536, 0.272 * z],
              [0.285 * x, -0.412, 0.295 * z],
            ],
            0.018,
            0.006,
          );
        }
        for (const s of [-1, 1]) {
          flute(
            fGroup,
            s,
            gleamCyanMat,
            [
              [0, -0.67, 0.257],
              [0.079, -0.539, 0.273],
              [0, -0.427, 0.302],
            ],
            0.013,
            0.006,
          );
          flute(
            fGroup,
            s,
            azure,
            [
              [0.045, -0.062, 0.218],
              [0.119, -0.244, 0.271],
              [0.096, -0.353, 0.241],
            ],
            0.051,
            0.011,
          );
        }
        flute(
          fGroup,
          side,
          nickel,
          [
            [0.17, -0.56, -0.067],
            [0.317, -0.336, -0.107],
            [0.451, -0.12, -0.198],
          ],
          0.092,
          0.003,
        );

        // 3 Curved Demon Claws
        for (let c = -1; c <= 1; c++) {
          const claw = makeCelMesh(
            new THREE.ConeGeometry(0.05, 0.26, 5),
            hornBoneMat,
            0.006,
          );
          claw.position.set(c * 0.08, -0.94, 0.08);
          claw.rotation.x = Math.PI - 0.35;
          fGroup.add(claw);
        }

        armRoot.add(fGroup);
        torso.add(armRoot);
        return fGroup;
      };

      buildDemonArm(rightArm, rightForearm, 1);
      const leftForearm = buildDemonArm(leftArm, null, -1);
      leftForearm.rotation.x = -0.55;

      // Iconic Extruded Curved Serrated *Demon's Zanbato* Greatsword in Right Forearm (swept forward/outward so always visible!)
      const zanbatoGroup = new THREE.Group();
      zanbatoGroup.position.set(0.04, -0.86, 0.14);
      zanbatoGroup.rotation.set(Math.PI * 0.28, -0.18, -0.22);

      const zHilt = makeCelMesh(
        new THREE.CylinderGeometry(0.065, 0.055, 0.72, 8),
        darkBronzeMat,
        0.012,
      );
      zanbatoGroup.add(zHilt);

      for (const s of [-1, 1]) {
        flute(
          zanbatoGroup,
          s,
          nickel,
          [
            [0, 0.39, 0.01],
            [0.28, 0.425, 0],
            [0.398, 0.576, -0.015],
            [0.432, 0.77, -0.02],
          ],
          0.122,
          0.009,
        );
        for (const q of [-1, 1]) {
          flute(
            zanbatoGroup,
            s,
            deepSteel,
            [
              [0, 0.86, 0.063 * q],
              [0.16, 0.549, 0.091 * q],
              [0.36, 0.442, 0.084 * q],
            ],
            0.046,
            0.005,
          );
          flute(
            zanbatoGroup,
            s,
            gleamCyanMat,
            [
              [0, 0.612, 0.127 * q],
              [0.112, 0.428, 0.152 * q],
              [0, 0.253, 0.128 * q],
            ],
            0.018,
            0.006,
          );
        }
      }
      const zGuard = makeCelMesh(
        new THREE.OctahedronGeometry(0.22),
        darkBronzeMat,
        0.014,
      );
      zGuard.scale.set(1.62, 1, 0.74);
      zGuard.position.y = 0.426;
      zanbatoGroup.add(zGuard);

      // Curved Serrated Butcher-Cleaver Zanbato Blade Shape
      const zShape = new THREE.Shape();
      zShape.moveTo(-0.18, 0.44);
      zShape.lineTo(0.2, 0.44);
      zShape.quadraticCurveTo(0.34, 1.85, 0.14, 3.18);
      zShape.lineTo(-0.16, 2.92);
      // 3 brutal back-serration notches
      zShape.lineTo(-0.06, 2.38);
      zShape.lineTo(-0.18, 2.28);
      zShape.lineTo(-0.07, 1.72);
      zShape.lineTo(-0.19, 1.62);
      zShape.closePath();

      const zBladeGeo = new THREE.ExtrudeGeometry(zShape, {
        depth: 0.06,
        bevelEnabled: true,
        bevelThickness: 0.025,
        bevelSize: 0.025,
        bevelSegments: 1,
      });
      zBladeGeo.translate(0, 0, -0.03);
      zanbatoGroup.add(makeCelMesh(zBladeGeo, darkBronzeMat, 0.02));

      // Glowing Cyan Rune Fuller Vein along Zanbato
      for (const s of [-1, 1]) {
        seam(
          zanbatoGroup,
          hornBoneMat,
          [
            [0.209, 0.446, s * 0.05],
            [0.274, 1.746, s * 0.05],
            [0.14, 3.18, s * 0.05],
          ],
          0.035,
          0.009,
          18,
        );
        for (let i = 0; i < 4; i++) {
          const y = 0.763 + i * 0.45;
          seam(
            zanbatoGroup,
            gleamCyanMat,
            [
              [-0.08, y + 0.17, s * 0.06],
              [0.061, y, s * 0.061],
              [0.177, y + 0.181, s * 0.061],
            ],
            0.02,
            0.009,
          );
        }
      }
      const runeStrip = new THREE.Mesh(
        new THREE.BoxGeometry(0.075, 2.28, 0.135),
        bossFlameMat,
      );
      runeStrip.position.set(0.065, 1.66, 0);
      zanbatoGroup.add(runeStrip);

      rightForearm.add(zanbatoGroup);

      // Digitigrade Reverse-Jointed Goat-Demon Hind Legs & Hooves!
      const buildDemonLeg = (legGroup: THREE.Group, side: number) => {
        legGroup.position.set(side * 0.468, 1.5, 0);
        legGroup.scale.set(1.04, 1.175, 1.04);
        sculpt(
          legGroup,
          cobaltSkinMat,
          [
            [-1.15, 0.162, 0.194, 0.09],
            [-0.91, 0.149, 0.17, -0.141],
            [-0.81, 0.172, 0.202, -0.131],
            [-0.659, 0.243, 0.282, 0.031],
            [-0.502, 0.224, 0.224, 0.184],
            [-0.312, 0.318, 0.319, 0.163],
            [-0.121, 0.361, 0.375, 0.088],
            [0.111, 0.251, 0.258],
          ],
          0.017,
        );
        for (const toe of [-1, 1]) {
          sculpt(
            legGroup,
            darkBronzeMat,
            [
              [-1.278, 0.127, 0.282, 0.125],
              [-1.168, 0.123, 0.269, 0.107],
              [-1.019, 0.095, 0.172, 0.027],
            ],
            0.015,
            8,
          ).position.x = toe * 0.121;
        }
        seam(
          legGroup,
          hornBoneMat,
          [
            [0, -0.578, 0.292],
            [0, -0.499, 0.412],
            [0, -0.411, 0.598],
          ],
          0.117,
          0.006,
        );

        root.add(legGroup);
      };

      buildDemonLeg(rightLeg, 1);
      buildDemonLeg(leftLeg, -1);
      root.add(torso);
    } else if (kind === "golem") {
      // Sculpted Asymmetric Floating Quartz Monolith Golem + Orbiting Rune Shards
      nameZh = "艾恩葛朗特晶石魔像";
      nameEn = "AINCRAD CRYSTAL GOLEM";
      maxHp = Math.round(3100 * scaleMul);
      bars = 2;
      radius = 1.15;
      chestHeight = 1.6;
      speed = 2.3;
      attackRange = 2.95;
      attackDamage = 1580;
      windupDuration = 1.0;
      pattern = "slam";

      const slateMat = regMat({ color: 0x5c7c91, shadowColor: 0x324859 });
      const quartzMat = regMat({
        color: 0x4ce4f8,
        shadowColor: 0x189ab4,
        emissive: 0x1cc4e0,
        emissiveStrength: 0.52,
        specStrength: 0.9,
      });

      torso.position.y = 1.35;
      const core = makeCelMesh(
        new THREE.OctahedronGeometry(0.72, 0),
        slateMat,
        0.022,
      );
      core.scale.set(1.18, 1.3, 0.9);
      torso.add(core);

      const heart = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 0),
        quartzMat,
      );
      heart.position.set(0, 0.1, 0.54);
      torso.add(heart);

      headGroup.position.y = 1.02;
      headGroup.add(
        makeCelMesh(new THREE.OctahedronGeometry(0.34, 0), quartzMat, 0.016),
      );
      torso.add(headGroup);

      rightArm.position.set(1.05, 0.35, 0);
      rightForearm.add(
        makeCelMesh(new THREE.DodecahedronGeometry(0.42, 0), slateMat, 0.018),
      );
      rightForearm.scale.set(0.85, 1.65, 0.85);
      rightForearm.position.y = -0.52;
      rightArm.add(rightForearm);

      leftArm.position.set(-1.05, 0.35, 0);
      const lFist = makeCelMesh(
        new THREE.DodecahedronGeometry(0.42, 0),
        slateMat,
        0.018,
      );
      lFist.scale.set(0.85, 1.65, 0.85);
      lFist.position.y = -0.52;
      leftArm.add(lFist);
      torso.add(rightArm, leftArm);

      for (const [lg, s] of [
        [rightLeg, 1],
        [leftLeg, -1],
      ] as Array<[THREE.Group, number]>) {
        lg.position.set(s * 0.42, 0.72, 0);
        const pillar = makeCelMesh(
          new THREE.DodecahedronGeometry(0.32, 0),
          slateMat,
          0.016,
        );
        pillar.scale.set(0.8, 1.5, 0.8);
        pillar.position.y = -0.32;
        lg.add(pillar);
        root.add(lg);
      }
      root.add(torso);
    } else {
      // Sculpted Lupine Kobold Sentinel OR Alabaster-Indigo Phantom Templar Paladin Knight!
      const isKnight = kind === "knight";
      nameZh = isKnight ? "浮游城圣殿骑士" : "遗迹狗头人戟兵";
      nameEn = isKnight ? "PHANTOM TEMPLAR KNIGHT" : "RUIN KOBOLD SENTINEL";
      maxHp = Math.round((isKnight ? 2150 : 1350) * scaleMul);
      radius = isKnight ? 0.8 : 0.7;
      chestHeight = isKnight ? 1.35 : 1.2;
      speed = isKnight ? 3.35 : 3.2;
      attackRange = isKnight ? 2.65 : 2.4;
      attackDamage = isKnight ? 1220 : 920;
      windupDuration = isKnight ? 0.78 : 0.82;
      pattern = "cleave";

      const sc = isKnight ? 1.08 : 0.96;
      const armorMat = regMat({
        color: isKnight ? 0xe6edf6 : 0x7d423b,
        shadowColor: isKnight ? 0xa5b6cc : 0x4a2320,
        specStrength: isKnight ? 0.82 : 0.35,
      });
      const trimMat = regMat({
        color: isKnight ? 0x28486e : 0x9aa8b8,
        shadowColor: isKnight ? 0x152740 : 0x596573,
        specStrength: 0.65,
      });
      const glowVisorMat = regMat({
        color: isKnight ? 0x38d4ec : 0xf2b830,
        emissive: isKnight ? 0x1cc4e0 : 0xe59819,
        emissiveStrength: 0.75,
      });

      torso.position.y = 0.88 * sc;
      const cuirass = makeCelMesh(
        new THREE.LatheGeometry(
          [
            new THREE.Vector2(0.2 * sc, 0),
            new THREE.Vector2(0.28 * sc, 0.35 * sc),
            new THREE.Vector2(0.25 * sc, 0.58 * sc),
            new THREE.Vector2(0.1 * sc, 0.65 * sc),
          ],
          12,
        ),
        armorMat,
        0.014,
      );
      cuirass.scale.set(1.08, 1, 0.8);
      torso.add(cuirass);

      if (isKnight) {
        // Flowing Song-Indigo Paladin Cape
        const cape = makeCelMesh(
          new THREE.BoxGeometry(0.48 * sc, 0.96 * sc, 0.03),
          trimMat,
          0.01,
        );
        cape.position.set(0, 0.08 * sc, -0.22 * sc);
        cape.rotation.x = 0.16;
        torso.add(cape);
      }

      headGroup.position.y = 0.72 * sc;
      if (isKnight) {
        // Crusader Greathelm + T-Visor Glow + Plume Crest
        const helm = makeCelMesh(
          new THREE.CylinderGeometry(0.17 * sc, 0.19 * sc, 0.34 * sc, 10),
          armorMat,
          0.012,
        );
        helm.position.y = 0.12 * sc;
        headGroup.add(helm);
        const visor = new THREE.Mesh(
          new THREE.BoxGeometry(0.2 * sc, 0.04 * sc, 0.06 * sc),
          glowVisorMat,
        );
        visor.position.set(0, 0.14 * sc, 0.17 * sc);
        headGroup.add(visor);
        const plume = makeCelMesh(
          new THREE.ConeGeometry(0.08 * sc, 0.34 * sc, 6),
          trimMat,
          0.008,
        );
        plume.position.set(0, 0.34 * sc, -0.06 * sc);
        plume.rotation.x = -0.55;
        headGroup.add(plume);
      } else {
        // A long jackal mask with overlapping cheek plates and swept ears.
        const iron = regMat({
          color: 0x3e3d4c,
          shadowColor: 0x191724,
          specStrength: 0.48,
        });
        const brass = regMat({
          color: 0xd5a061,
          shadowColor: 0x804321,
          specStrength: 0.71,
        });
        const ivory = regMat({ color: 0xffeed7, shadowColor: 0x9d7961 });
        sculpt(
          headGroup,
          iron,
          [
            [-0.093, 0.086, 0.12],
            [-0.027, 0.166, 0.183],
            [0.108, 0.18, 0.193],
            [0.21, 0.167, 0.164],
            [0.277, 0.102, 0.102],
            [0.304, 0.003, 0.004],
          ],
          0.007,
          20,
        );
        sculpt(
          headGroup,
          iron,
          [
            [-0.045, 0.013, 0.078, 0.209],
            [-0.023, 0.066, 0.128, 0.213],
            [0.033, 0.089, 0.14, 0.211],
            [0.075, 0.084, 0.145, 0.212],
            [0.111, 0.089, 0.129, 0.177],
            [0.17, 0.043, 0.047, 0.158],
          ],
          0.006,
        );
        sculpt(
          headGroup,
          brass,
          [
            [0.04, 0.042, 0.029, 0.319],
            [0.085, 0.074, 0.047, 0.331],
            [0.109, 0.054, 0.029, 0.317],
          ],
          0.003,
          8,
        );
        for (const side of [-1, 1]) {
          const ear = sculpt(
            headGroup,
            iron,
            [
              [0, 0.063, 0.061],
              [0.105, 0.078, 0.049, -0.028],
              [0.188, 0.041, 0.028, -0.069],
              [0.294, 0.002, 0.002, -0.116],
            ],
            0.006,
            10,
          );
          ear.position.set(side * 0.115, 0.203, -0.021);
          ear.rotation.z = -side * 0.22;
          seam(
            ear,
            brass,
            [
              [0, 0.031, 0.056],
              [side * 0.035, 0.125, 0.004],
              [0, 0.254, -0.084],
            ],
            0.013,
            0.003,
          );
          seam(
            headGroup,
            glowVisorMat,
            [
              [side * 0.046, 0.124, 0.192],
              [side * 0.1, 0.147, 0.164],
              [side * 0.16, 0.177, 0.092],
            ],
            0.018,
            0.005,
          );
          seam(
            headGroup,
            brass,
            [
              [0, 0.153, 0.199],
              [side * 0.095, 0.182, 0.171],
              [side * 0.22, 0.234, 0.005],
            ],
            0.024,
            0.003,
          );
          seam(
            headGroup,
            brass,
            [
              [side * 0.037, 0.075, 0.303],
              [side * 0.088, 0.107, 0.201],
              [side * 0.181, 0.116, 0.073],
            ],
            0.009,
            0.004,
          );
          seam(
            headGroup,
            ivory,
            [
              [side * 0.068, 0.032, 0.269],
              [side * 0.068, -0.01, 0.273],
              [side * 0.06, -0.059, 0.256],
            ],
            0.018,
            0.001,
          );
          for (let k = 0; k < 3; k++) {
            const trim = side * (0.127 + 0.02 * k);
            seam(
              headGroup,
              iron,
              [
                [trim, 0.091, 0.105 - 0.039 * k],
                [trim * 1.15, 0.065, 0.011 - 0.032 * k],
                [trim * 1.37, 0.024 + 0.022 * k, -0.167 - 0.039 * k],
              ],
              0.053,
              0.002,
            );
          }
        }
        seam(
          headGroup,
          brass,
          [
            [0, 0.15, 0.196],
            [0, 0.25, 0.138],
            [0, 0.302, 0],
          ],
          0.023,
          0.005,
        );
      }
      torso.add(headGroup);

      // Left Arm + Extruded Heraldic Kite Shield / Round Buckler
      leftArm.position.set(-0.34 * sc, 0.52 * sc, 0);
      const lArmMesh = makeCelMesh(
        new THREE.CylinderGeometry(0.08 * sc, 0.065 * sc, 0.54 * sc, 8),
        armorMat,
        0.01,
      );
      lArmMesh.position.y = -0.24 * sc;
      leftArm.add(lArmMesh);

      const shieldShape = new THREE.Shape();
      shieldShape.moveTo(0, 0.46 * sc);
      shieldShape.lineTo(0.28 * sc, 0.34 * sc);
      shieldShape.lineTo(0.22 * sc, -0.14 * sc);
      shieldShape.lineTo(0, -0.46 * sc);
      shieldShape.lineTo(-0.22 * sc, -0.14 * sc);
      shieldShape.lineTo(-0.28 * sc, 0.34 * sc);
      shieldShape.closePath();
      const shieldGeo = new THREE.ExtrudeGeometry(shieldShape, {
        depth: 0.05,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.012,
        bevelSegments: 1,
      });
      const shield = makeCelMesh(shieldGeo, trimMat, 0.012);
      shield.position.set(-0.1 * sc, -0.28 * sc, 0.24 * sc);
      shield.rotation.y = -0.35;
      leftArm.add(shield);
      for (const s of [-1, 1]) {
        seam(
          shield,
          armorMat,
          [
            [0, 0.403 * sc, 0.067],
            [s * 0.229 * sc, 0.303 * sc, 0.067],
            [s * 0.171 * sc, -0.124 * sc, 0.067],
            [0, -0.381 * sc, 0.067],
          ],
          0.022,
          0.011,
        );
        seam(
          shield,
          glowVisorMat,
          [
            [0, 0.241, 0.071],
            [s * 0.102, 0.079, 0.071],
            [0, -0.169, 0.071],
          ],
          0.018,
          0.006,
        );
        if (s === 1)
          sculpt(
            torso,
            trimMat,
            [
              [-0.024, 0.248, 0.208],
              [0.036, 0.241, 0.21],
              [0.124, 0.207, 0.179],
            ],
            0.007,
            12,
          ).position.y = 0.048;
        const plate = sculpt(
          torso,
          trimMat,
          [
            [0.353, 0.134, 0.158],
            [0.476, 0.191, 0.212],
            [0.563, 0.157, 0.179],
            [0.625, 0.048, 0.049],
          ],
          0.012,
          10,
        );
        plate.position.x = s * 0.317;
      }
      leftArm.rotation.x = -0.45;
      torso.add(leftArm);

      // Right Arm + Forearm + Broadsword / Halberd Polearm
      rightArm.position.set(0.34 * sc, 0.52 * sc, 0);
      const rUpper = makeCelMesh(
        new THREE.CylinderGeometry(0.085 * sc, 0.07 * sc, 0.34 * sc, 8),
        armorMat,
        0.01,
      );
      rUpper.position.y = -0.16 * sc;
      rightArm.add(rUpper);

      rightForearm.position.set(0, -0.32 * sc, 0);
      const rLower = makeCelMesh(
        new THREE.CylinderGeometry(0.07 * sc, 0.06 * sc, 0.32 * sc, 8),
        armorMat,
        0.01,
      );
      rLower.position.y = -0.15 * sc;
      rightForearm.add(rLower);

      const weapon = new THREE.Group();
      weapon.position.set(0, -0.28 * sc, 0.06 * sc);
      weapon.rotation.x = Math.PI * 0.42;
      const shaft = makeCelMesh(
        new THREE.CylinderGeometry(0.025 * sc, 0.025 * sc, 1.45 * sc, 6),
        trimMat,
        0.008,
      );
      shaft.position.y = 0.55 * sc;
      weapon.add(shaft);
      if (isKnight) {
        const blade = makeCelMesh(
          new THREE.BoxGeometry(0.11 * sc, 1.25 * sc, 0.03 * sc),
          armorMat,
          0.01,
        );
        blade.position.y = 0.78 * sc;
        weapon.add(blade);
      } else {
        polearm = weapon;
        const edge = new THREE.Shape();
        edge.moveTo(0, 0.82);
        edge.quadraticCurveTo(0.19, 0.89, 0.256, 0.706);
        edge.quadraticCurveTo(0.351, 0.977, 0.207, 1.28);
        edge.quadraticCurveTo(0.14, 1.07, 0, 1.124);
        edge.lineTo(-0.137, 1.19);
        edge.lineTo(-0.065, 0.961);
        edge.closePath();
        const axe = makeCelMesh(
          new THREE.ExtrudeGeometry(edge, {
            depth: 0.03,
            bevelSize: 0.008,
            bevelThickness: 0.009,
            bevelSegments: 2,
            curveSegments: 9,
          }),
          trimMat,
          0.006,
        );
        axe.position.z = -0.015;
        weapon.add(axe);
        sculpt(
          weapon,
          trimMat,
          [
            [1.12, 0.017, 0.017],
            [1.263, 0.078, 0.032],
            [1.56, 0.001, 0.001],
          ],
          0.004,
          4,
        );
        for (const y of [0.822, 0.876, 1.104, 1.169])
          sculpt(
            weapon,
            glowVisorMat,
            [
              [y, 0.039, 0.039],
              [y + 0.015, 0.039, 0.039],
            ],
            0.002,
            10,
          );
        for (const side of [-1, 1])
          seam(
            weapon,
            armorMat,
            [
              [0, 0.935, side * 0.027],
              [0.193, 0.952, side * 0.027],
              [0.222, 1.157, side * 0.027],
            ],
            0.018,
            0.002,
          );
      }
      rightForearm.add(weapon);
      rightArm.add(rightForearm);
      torso.add(rightArm);

      // Articulated Legs
      for (const leg of [rightLeg, leftLeg]) {
        leg.position.set(
          (leg === rightLeg ? 0.153 : -0.153) * sc,
          0.86 * sc,
          0,
        );
        leg.scale.setScalar(sc);
        sculpt(
          leg,
          armorMat,
          [
            [-0.806, 0.075, 0.084],
            [-0.55, 0.102, 0.118],
            [-0.446, 0.086, 0.115, 0.02],
            [-0.264, 0.131, 0.141],
            [0.058, 0.114, 0.141],
          ],
          0.011,
        );
        sculpt(
          leg,
          trimMat,
          [
            [-0.867, 0.113, 0.181, 0.058],
            [-0.773, 0.114, 0.176, 0.056],
            [-0.698, 0.089, 0.099],
            [-0.512, 0.113, 0.129],
          ],
          0.009,
        );
        const knee = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.115),
          trimMat,
        );
        knee.position.set(0, -0.422, 0.117);
        leg.add(knee);
      }

      root.add(torso, rightLeg, leftLeg);
    }

    const surfaces = bakeSculpt(root, [
      torso,
      headGroup,
      rightArm,
      rightForearm,
      leftArm,
      rightLeg,
      leftLeg,
      ...(polearm ? [polearm] : []),
      ...(jawGroup ? [jawGroup] : []),
      ...(tailGroup ? [tailGroup] : []),
    ]);
    celMats.splice(0, celMats.length, ...surfaces);

    // Concentric SAO Dual-Ring Holographic Danger Reticle (crisp outer boundary + contracting/expanding inner timing ring!)
    const telegraphMat = new THREE.MeshBasicMaterial({
      color: 0xdc243e,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const telegraphOuter = new THREE.Mesh(
      new THREE.RingGeometry(attackRange - 0.08, attackRange, 44),
      telegraphMat,
    );
    telegraphOuter.rotation.x = -Math.PI / 2;
    telegraphOuter.position.y = 0.03;
    telegraphOuter.visible = false;

    const telegraphInner = new THREE.Mesh(
      new THREE.RingGeometry(attackRange * 0.84, attackRange * 0.96, 44),
      telegraphMat,
    );
    telegraphInner.rotation.x = -Math.PI / 2;
    telegraphInner.position.y = 0.032;
    telegraphInner.visible = false;

    const contactShadow = createContactShadowMesh(
      isBoss ? 1.85 : radius * 1.18,
      isBoss ? 0.42 : 0.32,
    );
    contactShadow.name = "ContactShadow";
    root.add(contactShadow, telegraphOuter, telegraphInner);

    const pos = new THREE.Vector3(x, 0, z);
    root.position.copy(pos);
    this.scene.add(root);
    this._spawnShockRing(pos, 0x1cc4e0, 0.3, radius * 2.2, 0.42);

    const entity: EnemyEntity = {
      polearm,
      id: this.nextEnemyId++,
      kind,
      nameZh,
      nameEn,
      isBoss,
      enraged: false,
      enrageMats: enrageMats.length ? enrageMats : undefined,
      bars,
      root,
      torso,
      headGroup,
      jawGroup,
      rightArm,
      rightForearm,
      leftArm,
      rightLeg,
      leftLeg,
      tailGroup,
      celMats,
      telegraphOuter,
      telegraphInner,
      telegraphMat,
      hp: maxHp,
      maxHp,
      radius,
      chestHeight,
      speed,
      attackRange,
      attackDamage,
      pos,
      vel: new THREE.Vector3(),
      yaw: 0,
      state: "chase",
      stateTimer: 0,
      windupDuration,
      attackCooldown: 0.55 + Math.random() * 0.55,
      attackPattern: pattern,
      hitFlash: 0,
      animSeed: Math.random() * 10,
    };
    this.enemies.push(entity);
    if (!isBoss)
      void this.loadFoe(
        entity,
        kind === "golem" ? "frost" : kind === "boar" ? "boar" : "templar",
      );
    if (isBoss || this.lockedEnemyId === -1) {
      this.lockedEnemyId = entity.id;
    }
    return entity;
  }

  // Models stay local. Share the GLB download, but give every combatant
  // its own skeleton, clip clock, hit flash and disposable GPU resources.
  private enemyFiles = new Map<string, Promise<ArrayBuffer>>();
  private async loadFoe(e: EnemyEntity, file: string) {
    if (typeof window === "undefined" || typeof document === "undefined")
      return;
    let model: THREE.Group | undefined;
    try {
      let blob = this.enemyFiles.get(file);
      if (!blob) {
        blob = fetch("/assets/wilderness/" + file + ".glb").then((response) => {
          if (!response.ok) throw new Error(response.statusText);
          return response.arrayBuffer();
        });
        this.enemyFiles.set(file, blob);
      }
      const data = await blob;
      if (!this.enemies.includes(e)) return;
      const gltf = await new GLTFLoader().parseAsync(data, "");
      model = gltf.scene;
      if (!this.enemies.includes(e)) {
        this.releaseAvatar(model);
        return;
      }
      const guard = e.kind === "kobold";
      const frost = e.kind === "golem";
      const boar = e.kind === "boar";
      const flash = { value: 0 };
      const outlinePairs: Array<[THREE.Mesh, THREE.Mesh]> = [];
      model.traverse((node) => {
        if (!(node instanceof THREE.Mesh)) return;
        node.frustumCulled = false;
        node.castShadow = true;
        const mat = node.material as THREE.MeshStandardMaterial;
        mat.roughness = frost ? 0.42 : 0.62;
        mat.metalness = boar ? 0.0 : frost ? 0.08 : 0.22;
        if (guard) mat.color.setRGB(0.96, 0.46, 0.29);
        else if (boar) mat.color.setRGB(0.98, 0.72, 0.58);
        else if (frost) mat.color.setRGB(0.52, 0.88, 1.14);
        else mat.color.setRGB(0.96, 1.02, 1.12);
        mat.normalScale.set(0.42, 0.42);
        mat.customProgramCacheKey = () =>
          `sao-cel-foe-${guard ? "kob" : boar ? "boar" : frost ? "frost" : "kni"}`;
        mat.onBeforeCompile = (shader) => {
          shader.uniforms.foeHit = flash;
          shader.fragmentShader =
            "uniform float foeHit;\n" +
            shader.fragmentShader.replace(
              "#include <opaque_fragment>",
              `
            // Quantize PBR lighting into crisp A-1 Pictures 2-band anime cel ramp + cerulean sky rim!
            vec3 baseAlb = max(vec3(0.04), diffuseColor.rgb);
            vec3 ratio = outgoingLight / baseAlb;
            float litAmt = dot(ratio, vec3(0.299, 0.587, 0.114));
            float celStep = smoothstep(0.42, 0.56, litAmt);
            float specStep = smoothstep(1.18, 1.48, litAmt);
            vec3 shadowTint = baseAlb * vec3(0.52, 0.58, 0.74);
            vec3 litTint = baseAlb * ${frost ? "vec3(1.14, 1.24, 1.34)" : "vec3(1.06, 1.06, 1.09)"};
            outgoingLight = mix(shadowTint, litTint, celStep);
            outgoingLight += ${frost ? "vec3(0.45, 0.85, 1.1)" : "vec3(0.32, 0.34, 0.38)"} * specStep * 0.45;
            float fresnel = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 2.8);
            outgoingLight += ${
              frost
                ? "vec3(0.35, 1.05, 1.35)"
                : guard
                  ? "vec3(0.45, 0.32, 0.18)"
                  : "vec3(0.24, 0.52, 0.78)"
            } * smoothstep(0.35, 0.85, fresnel) * 0.46;
            outgoingLight = mix(outgoingLight, vec3(0.78, 1.45, 1.65), clamp(foeHit * 0.62, 0.0, 0.68));
            #include <opaque_fragment>
          `,
            );
        };

        // Skip outline on the hidden knight sword when spawning the halberd Kobold variant
        if (guard && node.name === "Group61487001") return;

        // Skinned / Static Inverted-Hull Anime Ink Outline matching Kirito & Sanctum
        const localOutline = guard
          ? 0.024
          : boar
            ? 0.017
            : frost
              ? 0.021
              : 0.021;
        const outlineMat = createSkinnedOutlineMaterial(
          localOutline,
          frost ? 0x13283d : 0x161a26,
        );
        if (node instanceof THREE.SkinnedMesh) {
          const outlineMesh = new THREE.SkinnedMesh(node.geometry, outlineMat);
          outlineMesh.bind(node.skeleton, node.bindMatrix);
          outlineMesh.frustumCulled = false;
          outlinePairs.push([node, outlineMesh]);
        } else {
          const outlineMesh = new THREE.Mesh(node.geometry, outlineMat);
          outlineMesh.frustumCulled = false;
          node.add(outlineMesh);
        }
      });
      for (const [src, outlineMesh] of outlinePairs) {
        src.parent?.add(outlineMesh);
      }
      model.scale.setScalar(
        guard ? 0.324 : boar ? 0.52 : frost ? 0.413 : 0.381,
      );
      model.position.y = guard ? 0.771 : boar ? 0.537 : frost ? 0.045 : 0.908;
      if (boar) model.rotation.y = Math.PI;
      const rig =
        frost || boar
          ? this.creatureAnimation(e, model, gltf.animations)
          : this.templarAnimation(e, model);
      rig.update(1 / 60, false);
      if (guard && e.polearm) {
        // This variant shares the knight mesh. Fold the visor inside its
        // collar, retaining the original skin weights and shoulder guards.
        const plate = model.getObjectByName("Group61487") as THREE.SkinnedMesh;
        const sword = model.getObjectByName("Group61487001");
        const helmet = model.getObjectByName("Helm")!;
        const elbow = model.getObjectByName("SwordElbow")!;
        const pos = plate.geometry.getAttribute("position");
        for (let i = 0; i < pos.count; i++) {
          if (pos.getY(i) > 2.36 && Math.abs(pos.getX(i)) < 0.424)
            pos.setY(i, 2.36 + (pos.getY(i) - 2.36) * 0.17);
        }
        pos.needsUpdate = true;
        if (sword) sword.visible = false;
        helmet.add(e.headGroup);
        e.headGroup.position.set(0, -0.21, 0.025);
        e.headGroup.scale.setScalar(3.06);
        e.headGroup.rotation.x = Math.PI / 2;
        elbow.add(e.polearm);
        e.polearm.position.set(-0.529, -0.11, -0.59);
        e.polearm.scale.setScalar(3.1);
        e.polearm.rotation.set(2.29, 0.08, 0.06);
      }
      // Only retire the procedural fallback once all clips/joints exist (keep ContactShadow & telegraphs).
      for (const child of e.root.children) {
        if (
          child !== e.telegraphInner &&
          child !== e.telegraphOuter &&
          child.name !== "ContactShadow"
        )
          child.visible = false;
      }
      e.root.add(model);
      e.costume = {
        model,
        update: (dt, moving, hit) => {
          flash.value = hit;
          rig.update(dt, moving);
        },
        release: rig.release,
      };
    } catch (err) {
      if (model) this.releaseAvatar(model);
      this.enemyFiles.delete(file);
      if (this.enemies.includes(e))
        console.warn("Keeping built-in enemy", file, err);
    }
  }

  private templarAnimation(e: EnemyEntity, model: THREE.Group) {
    const part = (name: string) => {
      const joint = model.getObjectByName(name);
      if (!joint) throw new Error("Missing knight joint " + name);
      return joint;
    };
    const chest = part("Chest"),
      head = part("Helm");
    const sword = part("SwordArm"),
      hand = part("SwordElbow");
    const guard = part("ShieldArm"),
      shield = part("ShieldElbow");
    const a = part("SwordHip"),
      b = part("ShieldHip");
    const kneeA = part("SwordKnee"),
      kneeB = part("ShieldKnee");
    let clock = e.animSeed;
    return {
      release: () => {},
      update: (dt: number, moving: boolean) => {
        clock += dt;
        const k = 1 - Math.exp(-dt * 18);
        const stride = moving ? 0.4 * Math.sin(clock * 8) : 0.055;
        const stagger = e.state === "stagger";
        const wind =
          e.state === "windup"
            ? smooth(0, 0.92, 1 - e.stateTimer / e.windupDuration)
            : 0;
        const swing =
          e.state === "strike" ? smooth(0, 0.91, 1 - e.stateTimer / 0.22) : 0;
        const pull = e.state === "strike" ? 1 - swing : wind;
        const through =
          e.state === "recover" ? smooth(0.09, 0.73, e.stateTimer) : swing;
        const lean = stagger ? 0.41 : 0.039 + 0.12 * through;
        chest.rotation.x += (lean - chest.rotation.x) * k;
        chest.rotation.z +=
          (-0.18 - 0.79 * pull + 1.02 * through - chest.rotation.z) * k;
        head.rotation.z = -0.77 * chest.rotation.z;
        head.rotation.x = stagger ? 0.39 : -0.02;
        a.rotation.x += (stride + (stagger ? -0.51 : 0) - a.rotation.x) * k;
        b.rotation.x += (-stride + (stagger ? 0.33 : 0) - b.rotation.x) * k;
        kneeA.rotation.x = Math.max(0, a.rotation.x) * 0.59;
        kneeB.rotation.x = Math.max(0, b.rotation.x) * 0.59;
        // Local Z is up in the armour bind pose. The shield turns with
        // the torso while the opposite shoulder draws back and cuts.
        sword.rotation.set(
          0.04 - 1.34 * pull - 0.88 * through + stride * 0.29,
          -0.33 + 0.56 * pull,
          -0.06 + 0.52 * through,
        );
        hand.rotation.set(-0.42 - 0.33 * pull + 1.76 * through, 0.015, -0.03);
        guard.rotation.set(-0.31 - 0.24 * pull, 0.34, -0.31);
        shield.rotation.set(-0.19 + 0.12 * through, -0.09, -0.12);
      },
    };
  }

  private creatureAnimation(
    e: EnemyEntity,
    model: THREE.Group,
    clips: THREE.AnimationClip[],
  ) {
    const boar = e.kind === "boar";
    const idle = boar ? "default" : "idle";
    const mixer = new THREE.AnimationMixer(model);
    const actions = new Map(
      clips.map((clip) => [clip.name, mixer.clipAction(clip)]),
    );
    for (const name of ["walk", idle, "attack", boar ? idle : "flinch"])
      if (!actions.has(name)) throw new Error("Missing creature clip " + name);
    let current: THREE.AnimationAction | undefined;
    return {
      release: () => {
        mixer.stopAllAction();
        mixer.uncacheRoot(model);
      },
      update: (dt: number, moving: boolean) => {
        const attack =
          e.state === "windup" || e.state === "strike" || e.state === "recover";
        const name =
          e.state === "stagger"
            ? boar
              ? idle
              : "flinch"
            : attack
              ? "attack"
              : moving
                ? "walk"
                : idle;
        const next = actions.get(name)!;
        if (next !== current) {
          current?.fadeOut(0.09);
          next.reset();
          if (current) next.fadeIn(0.09);
          next.play();
          next.paused = attack;
          if (!attack) next.timeScale = moving ? (boar ? 2.28 : 1.45) : 1;
          current = next;
        }
        if (attack) {
          // The boar lowers its head on frame 4 and lifts the tusks at frame 8 of 19.
          // The golem winds up through frame 11 and reaches full extension on 18 of 35.
          const start = boar ? 0.25 : 0.294,
            end = boar ? 0.6 : 0.592;
          const p =
            e.state === "windup"
              ? start * (1 - e.stateTimer / e.windupDuration)
              : e.state === "strike"
                ? start + (end - start) * (1 - e.stateTimer / 0.22)
                : end + (0.998 - end) * (1 - e.stateTimer / 0.78);
          next.time = next.getClip().duration * p;
        }
        if (boar) {
          const lunge =
            e.state === "strike"
              ? smooth(0, 0.6, 1 - e.stateTimer / 0.22)
              : e.state === "recover"
                ? smooth(0.25, 0.78, e.stateTimer)
                : 0;
          model.position.z = 0.52 * lunge;
        }
        mixer.update(dt);
      },
    };
  }

  private _clearEnemies(): void {
    for (const e of this.enemies) {
      this._disposeEnemyResources(e);
    }
    this.enemies.length = 0;
    this.lockedEnemyId = -1;
  }

  private _disposeEnemyResources(e: EnemyEntity): void {
    if (e.costume) {
      if (e.polearm) e.root.add(e.polearm, e.headGroup);
      e.costume.release();
      this.releaseAvatar(e.costume.model);
      e.costume = undefined;
    }
    this.scene.remove(e.root);
    e.root.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
      }
    });
    for (const m of e.celMats) m.dispose();
    if (e.enrageMats) for (const m of e.enrageMats) m.dispose();
    e.telegraphMat.dispose();
  }

  // =========================================================================
  // 3D HDR Photon Crescent Slash Wave, Hit Impact Flares & Boss Wave Spawners
  // =========================================================================

  private _spawnSlashCrescent(
    colorHex: number,
    coreHex: number,
    tiltRollRad: number,
    scale = 1.0,
    flySpeed = 5.5,
  ): void {
    const overdriveBoost = this.overdriveTimer > 0 ? 1.32 : 1.0;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
      uniforms: {
        uColor: { value: new THREE.Color(colorHex) },
        uCore: { value: new THREE.Color(coreHex) },
        uOpacity: { value: 0.96 },
        uBoost: { value: overdriveBoost },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform vec3 uCore;
        uniform float uOpacity;
        uniform float uBoost;
        varying vec2 vUv;
        void main() {
          float tipTaper = pow(sin(vUv.x * 3.14159265), 0.82);
          // Tight razor crescent band (outer 44% only — zero wide muddy wash over characters!)
          float sheath = smoothstep(0.52, 0.86, vUv.y);
          float hotCore = smoothstep(0.80, 0.985, vUv.y);
          float razorLeading = smoothstep(0.93, 0.998, vUv.y);
          float innerVein = 0.54 * (1.0 - smoothstep(0.0, 0.026, abs(vUv.y - 0.74)));
          float streaks = 0.88 + 0.12 * sin(vUv.x * 48.0 + vUv.y * 12.0);
          vec3 hdrEdge = uCore * (2.35 * uBoost) + vec3(0.55, 0.82, 1.05) * razorLeading;
          vec3 col = mix(uColor * (1.18 * uBoost), hdrEdge, clamp(hotCore * 0.88 + razorLeading * 0.5, 0.0, 1.0)) * streaks;
          float a = clamp(tipTaper * (sheath * 0.76 + razorLeading * 0.95 + innerVein) * uOpacity, 0.0, 0.96);
          if (a < 0.012) discard;
          gl_FragColor = vec4(col, a);
          #include <colorspace_fragment>
        }
      `,
    });

    const mesh = new THREE.Mesh(this.crescentGeo, mat);
    mesh.position.set(
      this.playerPos.x + Math.sin(this.playerYaw) * 0.62,
      1.12 + this.playerJumpY,
      this.playerPos.z + Math.cos(this.playerYaw) * 0.62,
    );
    mesh.rotation.order = "YXZ";
    mesh.rotation.y = this.playerYaw;
    mesh.rotation.z = tiltRollRad;
    mesh.scale.setScalar(scale);
    this.scene.add(mesh);

    this.crescentWaves.push({
      mesh,
      mat,
      vel: new THREE.Vector3(
        Math.sin(this.playerYaw) * flySpeed,
        0,
        Math.cos(this.playerYaw) * flySpeed,
      ),
      age: 0,
      life: 0.27,
      growSpeed: 2.35,
    });
  }

  private _spawnHitFlare(
    pos: THREE.Vector3,
    y: number,
    colorHex: number,
    maxScale = 1.65,
  ): void {
    if (this.reduced) return;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color(colorHex) },
        uOpacity: { value: 1.0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv * 2.0 - 1.0;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float r = length(vUv);
          float crossA = exp(-abs(vUv.x) * 18.0) * smoothstep(1.0, 0.0, abs(vUv.y));
          float crossB = exp(-abs(vUv.y) * 18.0) * smoothstep(1.0, 0.0, abs(vUv.x));
          float diag = exp(-abs(vUv.x - vUv.y) * 24.0) * smoothstep(0.72, 0.0, r) * 0.65;
          float core = exp(-r * r * 14.0);
          float intensity = (crossA + crossB + diag + core * 1.3) * uOpacity;
          if (intensity < 0.02) discard;
          vec3 col = mix(uColor * 1.6, vec3(2.8, 2.9, 3.0), clamp(core + 0.35, 0.0, 1.0));
          gl_FragColor = vec4(col * intensity, clamp(intensity, 0.0, 1.0));
          #include <colorspace_fragment>
        }
      `,
    });
    const mesh = new THREE.Mesh(this.hitFlareGeo, mat);
    mesh.position.set(
      pos.x + (Math.random() - 0.5) * 0.25,
      y + (Math.random() - 0.5) * 0.22,
      pos.z + (Math.random() - 0.5) * 0.25,
    );
    mesh.quaternion.copy(this.camera.quaternion);
    mesh.rotateZ(Math.random() * Math.PI);
    mesh.scale.setScalar(maxScale * 0.35);
    mesh.renderOrder = 12;
    this.scene.add(mesh);
    this.hitFlares.push({ mesh, mat, age: 0, life: 0.17, maxScale });
  }

  private _spawnBossWave(enemy: EnemyEntity): void {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uOpacity: { value: 1.0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          float taper = pow(sin(vUv.x * 3.14159265), 0.7);
          float body = smoothstep(0.05, 0.82, vUv.y);
          float core = smoothstep(0.72, 0.99, vUv.y);
          vec3 col = mix(vec3(2.1, 0.18, 0.62), vec3(3.1, 1.35, 2.2), core);
          float a = taper * body * uOpacity;
          if (a < 0.01) discard;
          gl_FragColor = vec4(col * a, a);
          #include <colorspace_fragment>
        }
      `,
    });
    const mesh = new THREE.Mesh(this.crescentGeo, mat);
    const spawnPos = new THREE.Vector3(
      enemy.pos.x + Math.sin(enemy.yaw) * 1.4,
      1.15,
      enemy.pos.z + Math.cos(enemy.yaw) * 1.4,
    );
    mesh.position.copy(spawnPos);
    mesh.rotation.order = "YXZ";
    mesh.rotation.y = enemy.yaw;
    mesh.rotation.z = 0.14;
    mesh.scale.setScalar(2.15);
    this.scene.add(mesh);
    this.bossWaves.push({
      mesh,
      mat,
      pos: spawnPos,
      vel: new THREE.Vector3(
        Math.sin(enemy.yaw) * 13.2,
        0,
        Math.cos(enemy.yaw) * 13.2,
      ),
      yaw: enemy.yaw,
      age: 0,
      life: 1.45,
      damage: Math.round(enemy.attackDamage * 0.82),
    });
  }

  private _spawnKiritoAfterimage(
    pos: THREE.Vector3,
    yaw: number,
    colorHex: number,
  ) {
    if (this.reduced) return;
    // Bake a snapshot of the actual joint transforms into one reusable
    // position buffer. No clone of the live skeleton or its GPU resources.
    let ghost = this.afterimages.find((a) => !a.mesh.visible);
    if (!ghost && this.afterimages.length < 5) {
      const parts: THREE.Mesh[] = [];
      const faces: number[] = [];
      let offset = 0;
      this.playerPelvis.traverse((node) => {
        if (
          !(node instanceof THREE.Mesh) ||
          !(
            node.material.uniforms?.uBase ||
            (this.portraitMap && node.material.map === this.portraitMap)
          )
        )
          return;
        parts.push(node);
        const idx = node.geometry.index;
        for (let i = 0; i < idx.count; i++) faces.push(offset + idx.getX(i));
        offset += node.geometry.attributes.position.count;
      });
      const geo = new THREE.BufferGeometry();
      geo.setIndex(faces);
      geo.setAttribute(
        "position",
        new THREE.BufferAttribute(new Float32Array(offset * 3), 3).setUsage(
          THREE.DynamicDrawUsage,
        ),
      );
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }),
      );
      mesh.frustumCulled = false;
      ghost = { mesh, parts, age: 0, life: 0.209 };
      this.afterimages.push(ghost);
      this.scene.add(mesh);
    }
    if (!ghost) return;
    const { mesh, parts } = ghost;
    this.playerRoot.updateMatrixWorld(true);
    const inv = this.ghostInverse.copy(this.playerRoot.matrixWorld).invert();
    const out = mesh.geometry.attributes.position;
    let offset = 0;
    for (const part of parts) {
      const src = part.geometry.attributes.position;
      const xform = this.ghostTransform.multiplyMatrices(inv, part.matrixWorld);
      for (let i = 0; i < src.count; i++) {
        const v = this.ghostVertex
          .fromBufferAttribute(src, i)
          .applyMatrix4(xform);
        out.setXYZ(offset++, v.x, v.y, v.z);
      }
    }
    out.needsUpdate = true;
    mesh.position.copy(pos);
    mesh.rotation.y = yaw;
    mesh.material.color.setHex(colorHex);
    mesh.material.opacity = 0.32;
    mesh.visible = true;
    ghost.age = 0;
  }

  private _sparks(pos: THREE.Vector3, y: number, color: number) {
    const batch = this.sparkMesh;
    for (let i = 0; i < 11; i++) {
      const id = this.sparkCursor++ % this.sparkPool.length;
      const s = this.sparkPool[id];
      const a = 2.4 * i + this.beat;
      s.pos.set(pos.x, y, pos.z);
      s.vel.set(Math.cos(a) * 5, 1.8 + Math.sin(i * 4.2) * 4, Math.sin(a) * 4);
      s.life = 0.135 + (i % 4) * 0.031;
      batch.setColorAt(id, this.sparkColor.setHex(i % 3 ? color : 0xfff6de));
    }
    batch.instanceColor!.needsUpdate = true;
  }

  private _fracture(pos: THREE.Vector3, yaw: number, size: number) {
    this.cracks.position.set(
      pos.x + Math.sin(yaw) * size,
      0.029,
      pos.z + Math.cos(yaw) * size,
    );
    this.cracks.rotation.y = yaw;
    this.cracks.scale.setScalar(size);
    this.cracks.visible = true;
    this.crackTime = 0.67;
  }

  // =========================================================================
  // Combat Actions: Basic 4-Hit Combo, Step-Dodge/Parry & 4 Sword Skills
  // =========================================================================

  private reversed = false;
  private weaponR!: THREE.Group;
  private weaponL!: THREE.Group;
  public skillOrder: (0 | 1 | 2 | 3)[] = [0, 1, 2, 3];

  public setSwordHand(reversed: boolean) {
    if (this.reversed === reversed) return;
    this.reversed = reversed;
    this.playerWristR.add(reversed ? this.weaponL : this.weaponR);
    this.playerWristL.add(reversed ? this.weaponR : this.weaponL);
    this.trailRight.reset(this.playerPos);
    this.trailLeft.reset(this.playerPos);
  }

  private resumePose?: () => void;

  private _previewEquipment() {
    const saved: (() => void)[] = [];
    // Preserve the cut in flight. Inspection uses the real weapons, with
    // a relaxed stance and no lingering combat effects in front of the face.
    this.playerPelvis.traverse((n) => {
      if (!(n instanceof THREE.Group)) return;
      const q = n.quaternion.clone(),
        p = n.position.clone();
      saved.push(() => {
        n.position.copy(p);
        n.quaternion.copy(q);
      });
    });
    for (const effect of [
      ...this.enemies.flatMap((e) => [
        e.root,
        e.telegraphOuter,
        e.telegraphInner,
      ]),
      this.trailRight.mesh,
      this.trailLeft.mesh,
      this.squareFrameMesh,
      this.vorpalBeamMesh,
      this.sparkMesh,
      this.shardBatch,
      this.cracks,
      this.parryShieldMesh,
      ...this.crescentWaves.map((w) => w.mesh),
      ...this.hitFlares.map((f) => f.mesh),
      ...this.bossWaves.map((bw) => bw.mesh),
      ...this.shockRings.map((r) => r.mesh),
      ...this.afterimages.map((a) => a.mesh),
    ]) {
      const visible = effect.visible;
      saved.push(() => {
        effect.visible = visible;
      });
      effect.visible = false;
    }
    this.playerPelvis.position.y = 0.872;
    this.playerPelvis.rotation.set(0, 0, 0);
    this.playerHead.rotation.set(0, 0.16, 0);
    this.playerSpine.rotation.set(0.0, -0.27, 0.013);
    this.playerHipL.rotation.set(-0.24, 0, -0.21);
    this.playerHipR.rotation.set(-0.08, 0, 0.19);
    this.playerKneeL.rotation.x = 0.27;
    this.playerKneeR.rotation.x = 0.16;
    this.ankleR.rotation.set(-0.08, 0.13, 0);
    this.ankleL.rotation.set(-0.03, -0.16, 0);
    this.playerShoulderR.rotation.set(0.11, -0.1, 0.285);
    this.playerElbowR.rotation.x = -0.39;
    this.playerShoulderL.rotation.set(-0.17, 0.15, -0.34);
    this.playerElbowL.rotation.x = -0.63;
    this._aimBlade(this.playerWristR, 1.48, 0.53, -1.2, 1);
    this._aimBlade(this.playerWristL, -1.56, 0.57, 1.28, 1);
    for (const panel of [
      this.coatTailCenter,
      this.coatTailLeft,
      this.coatTailRight,
    ]) {
      panel.rotation.y =
        panel === this.coatTailCenter
          ? 0
          : panel === this.coatTailRight
            ? -0.87
            : 0.87;
      panel.rotation.x = 0.172;
      panel.rotation.z = 0;
    }
    this.resumePose = () => saved.forEach((restore) => restore());
  }

  public suspendCombat(paused: boolean, inspect = false) {
    if (inspect && !this.inspect) this._previewEquipment();
    if (!inspect && this.resumePose) {
      this.resumePose();
      this.resumePose = undefined;
    }
    this.paused = paused;
    this.inspect = inspect;
    this.inspectionYaw = 0;
    this.inspectClose = false;
    this.inspectBlend = 0;
    if (this.portraitMap) this.portraitMap.offset.x = 0;
    for (const e of this.enemies) e.root.visible = !inspect;
    this.keysDown.clear();
    this.externalMove.set(0, 0);
    this.clickMoveTarget = null;
    this.queuedSlash = false;
  }

  public setExternalMove(dx: number, dz: number): void {
    this.externalMove.set(dx, dz);
  }

  public getTemperCost(): number {
    return 6000 + this.weaponLevel * 4500;
  }

  public getCrystalCost(): number {
    return 4500;
  }

  public temperWeapons(): boolean {
    if (this.weaponLevel >= 5) {
      this.onInteract?.({
        zh: "双剑已达当前楼层最高锻造等级 (+5 满阶)",
        en: "DUAL BLADES ALREADY AT MAX FLOOR TEMPER (+5)",
      });
      return false;
    }
    const cost = this.getTemperCost();
    if (this.scoreCol < cost) {
      this.onInteract?.({
        zh: `COL 不足（需要 ${cost.toLocaleString()} COL — 讨伐魔物可获取 COL）`,
        en: `INSUFFICIENT COL (NEEDS ${cost.toLocaleString()} COL)`,
      });
      return false;
    }
    this.scoreCol -= cost;
    this.weaponLevel++;
    for (const m of this.swordEdgeMats) {
      m.uniforms.uBoost.value = 0.24 + this.weaponLevel * 0.12;
    }
    this.onSfx?.({ type: "temper" });
    this.onInteract?.({
      zh: `莉兹贝特锻造成功！阐释者 & 逐暗者 强化至 +${this.weaponLevel}（剑技伤害 +${this.weaponLevel * 16}%）`,
      en: `FORGE SUCCESS! ELUCIDATOR & DARK REPULSER +${this.weaponLevel} (+${this.weaponLevel * 16}% ATK)`,
    });
    return true;
  }

  public buyCrystal(): boolean {
    if (this.healCrystals >= this.maxHealCrystals) {
      this.onInteract?.({
        zh: `治愈水晶携行已满 (${this.maxHealCrystals}/${this.maxHealCrystals})`,
        en: `HEALING CRYSTALS FULL (${this.maxHealCrystals}/${this.maxHealCrystals})`,
      });
      return false;
    }
    const cost = this.getCrystalCost();
    if (this.scoreCol < cost) {
      this.onInteract?.({
        zh: `COL 不足（合成治愈水晶需要 ${cost.toLocaleString()} COL）`,
        en: `INSUFFICIENT COL (NEEDS ${cost.toLocaleString()} COL)`,
      });
      return false;
    }
    this.scoreCol -= cost;
    this.healCrystals++;
    this.onSfx?.({ type: "heal" });
    this.onInteract?.({
      zh: `已合成治愈水晶 ×1（当前持有 ${this.healCrystals}/${this.maxHealCrystals}，按 H 键瞬发回复）`,
      en: `SYNTHESIZED HEALING CRYSTAL (${this.healCrystals}/${this.maxHealCrystals} HELD)`,
    });
    return true;
  }

  private _executeHealCrystal(): void {
    if (this.healCrystals <= 0) {
      this.onInteract?.({
        zh: "治愈水晶已耗尽 — 按 M 打开菜单可用 COL 补充水晶",
        en: "NO HEALING CRYSTALS — OPEN [M] MENU TO SYNTHESIZE MORE",
      });
      return;
    }
    if (this.playerHp >= this.playerMaxHp) {
      this.onInteract?.({
        zh: "当前生命值已满，无需消耗治愈水晶",
        en: "HP ALREADY FULL",
      });
      return;
    }
    this.healCrystals--;
    const healAmt = 5200;
    this.playerHp = Math.min(this.playerMaxHp, this.playerHp + healAmt);
    this.recoil = 0;
    this.onSfx?.({ type: "heal" });
    this._spawnShockRing(this.playerPos, 0x22e39a, 0.32, 2.8, 0.48);
    this._spawnShockRing(this.playerPos, 0x48f2ff, 0.18, 1.9, 0.36);
    this._sparks(this.playerPos, 1.15, 0x35f5a6);
    this._spawnHitFlare(this.playerPos, 1.25, 0x35f5a6, 1.85);
    this._pushFloatingText(
      this.playerPos,
      2.05,
      `+${healAmt} HP`,
      "heal",
    );
  }

  private _executeOverdrive(): void {
    if (this.overdriveTimer > 0) return;
    if (this.overdriveGauge < 100) {
      this.onInteract?.({
        zh: `二刀流觉醒蓄能中 (${Math.floor(this.overdriveGauge)}%) — 连斩或 SPACE 弹反可快速充能`,
        en: `OVERDRIVE CHARGING (${Math.floor(this.overdriveGauge)}%) — SLASH OR PARRY TO CHARGE`,
      });
      return;
    }
    this.overdriveGauge = 0;
    this.overdriveTimer = 9.0;
    this.playerSp = Math.min(this.playerMaxSp, this.playerSp + 48);
    this.invulnTimer = Math.max(this.invulnTimer, 0.65);
    this.impactPulse = 0.86;
    this.cameraFovPunch = 3.8;
    this.cameraShake = Math.max(this.cameraShake, 0.28);
    this.onSfx?.({ type: "overdrive" });
    this._spawnShockRing(this.playerPos, 0xf2c138, 0.45, 5.2, 0.52);
    this._spawnShockRing(this.playerPos, 0x38e8ff, 0.28, 3.8, 0.42);
    this._spawnSlashCrescent(0xf2b830, 0xfff8d6, 0.62, 1.6, 8.2);
    this._spawnSlashCrescent(0x1cc4e0, 0xe4ffff, -0.62, 1.6, 8.2);
    for (const e of [...this.enemies]) {
      if (e.pos.distanceTo(this.playerPos) <= 4.6 + e.radius) {
        this._damageEnemy(e, 720, "skill", true);
        if (e.state === "windup") {
          e.state = "stagger";
          e.stateTimer = 2.4;
          e.telegraphOuter.visible = e.telegraphInner.visible = false;
        }
      }
    }
    this.onInteract?.({
      zh: "二刀流觉醒发动！9 秒内攻击力 +35% · 移速与 SP 回复倍增",
      en: "DUAL BLADES OVERDRIVE! +35% ATK & 2X SP REGEN FOR 9S",
    });
  }

  public triggerAction(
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
    if (action === "temper") {
      this.temperWeapons();
      return;
    }
    if (action === "buyCrystal") {
      this.buyCrystal();
      return;
    }
    if (this.paused) return;
    if (action === "restart") {
      this.attackAnimTimer =
        this.dodgeCooldown =
        this.dodgeTimer =
        this.chainWindow =
          0;
      this.hitStopTimer =
        this.parryWindowTimer =
        this.parryPoseTimer =
        this.invulnTimer =
          0;
      this.recoil =
        this.comboTimer =
        this.skillBannerTimer =
        this.parryShieldTimer =
          0;
      this.overdriveTimer = 0;
      this.overdriveGauge = Math.max(this.overdriveGauge, 38);
      this.healCrystals = Math.max(this.healCrystals, 3);
      this.impactPulse = 0;
      this.skillBannerIdx = this.activeSkillIdx = -1;
      this.parryShieldMesh.visible = this.queuedSlash = false;
      this._updateVfxPools(5);
      this.playerVel.set(0, 0, 0);
      this.clickMoveTarget = null;
      if (this.phase === "victory") {
        this.floorNumber++;
      }
      this.playerHp = this.playerMaxHp;
      this.playerSp = this.playerMaxSp;
      this.skillCooldowns = [0, 0, 0, 0];
      this.comboCount = 0;
      this.playerPos.set(0, 0, 5.4);
      this.trailRight.reset(this.playerPos);
      this.trailLeft.reset(this.playerPos);
      this.playerYaw = Math.PI;
      this.onSfx?.({ type: "tap" });
      this._spawnWave(1);
      this._setBanner(
        `FLOOR ${this.floorNumber} // 讨伐再开`,
        `FLOOR ${this.floorNumber} // RAID ENGAGED`,
        "神经同步率 100% · 二刀流剑技就绪",
        "NEURAL SYNC 100% · DUAL BLADES READY",
        2.2,
      );
      return;
    }

    if (this.phase !== "combat" || this.parryPoseTimer > 0.15) return;
    if (this.parryPoseTimer > 0) this.parryPoseTimer = 0;

    if (action === "heal") {
      this._executeHealCrystal();
      return;
    }
    if (action === "overdrive") {
      this._executeOverdrive();
      return;
    }
    if (action === "dodge") {
      this._executeStepDodge();
      return;
    }
    if (action === "attack") {
      this._executeBasicSlash();
      return;
    }
    if (
      this.recoil <= 0.09 &&
      this.dodgeTimer <= 0 &&
      (this.attackAnimTimer <= 0 || this.beat > 0)
    ) {
      this.queuedSlash = false;
      this._executeSwordSkill(action);
    }
  }

  private _findNearestEnemy(maxDist = 999): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestD = maxDist;
    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      const d = e.pos.distanceTo(this.playerPos);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  private _faceAndLungeToward(
    target: EnemyEntity | null,
    maxLunge: number,
  ): void {
    if (!target) return;
    const dx = target.pos.x - this.playerPos.x;
    const dz = target.pos.z - this.playerPos.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.05) {
      this.playerYaw = Math.atan2(dx, dz);
      const stopDist = target.radius + 1.25;
      if (dist > stopDist) {
        const step = Math.min(maxLunge, dist - stopDist);
        this.playerPos.x += (dx / dist) * step;
        this.playerPos.z += (dz / dist) * step;
        this._clampToArena(this.playerPos, 0.75);
      }
    }
    this.lockedEnemyId = target.id;
  }

  private _executeBasicSlash(): void {
    if (this.activeSkillIdx >= 0 || this.recoil > 0.09 || this.dodgeTimer > 0)
      return;
    if (this.attackAnimTimer > 0) {
      if (this.attackAnimTimer < 0.165) this.queuedSlash = true;
      return;
    }
    this.comboStep = this.chainWindow > 0 ? (this.comboStep + 1) % 4 : 0;
    this.chainWindow = 0.92;
    this.queuedSlash = false;
    this._beginCut(-1, [0.253, 0.24, 0.339, 0.461][this.comboStep], 2.4);
  }

  private _basicImpact(isFinisher: boolean) {
    // Spawn matching 3D Crescent Slash Wave oriented to the exact swing angle!
    if (this.comboStep === 0) {
      this._spawnSlashCrescent(0x28486e, 0xb8f4ff, 0.58, 0.95, 5.2);
    } else if (this.comboStep === 1) {
      this._spawnSlashCrescent(0x1d9e78, 0xc4fff2, -0.35, 0.98, 5.2);
    } else if (this.comboStep === 2) {
      this._spawnSlashCrescent(0x189ab4, 0xd8ffff, 0.05, 1.18, 4.0);
    } else {
      // Twin X-Cross Scissor Crescents!
      this._spawnSlashCrescent(0x28486e, 0xc8f6ff, 0.68, 1.24, 6.5);
      this._spawnSlashCrescent(0x1d9e78, 0xc8fff4, -0.68, 1.24, 6.5);
      this.cameraFovPunch = 2.2;
    }

    const reach = isFinisher ? 3.5 : 3.05;
    const dmgBase = isFinisher ? 460 : 295;
    this._applyArcDamage(reach, Math.PI * 0.75, dmgBase, false, "normal");
  }

  private _executeStepDodge(): void {
    if (this.dodgeCooldown > 0 || this.activeSkillIdx === 3) return;
    this.attackAnimTimer = 0;
    this.activeSkillIdx = -1;
    this.queuedSlash = false;
    this.trailClock = 0;
    this.dodgeCooldown = 0.72;
    this.dodgeTimer = 0.24;
    this.parryWindowTimer = 0.4;
    this.invulnTimer = 0.44;
    this.clickMoveTarget = null;

    let parriedEnemy: EnemyEntity | null = null;
    for (const e of this.enemies) {
      if (
        e.state === "windup" &&
        e.pos.distanceTo(this.playerPos) <= e.attackRange + 1.8
      ) {
        const progress = 1 - e.stateTimer / Math.max(0.1, e.windupDuration);
        if (progress >= 0.28) {
          parriedEnemy = e;
          break;
        }
      }
    }

    if (parriedEnemy) {
      this._triggerParryCounter(parriedEnemy);
      return;
    }

    // Spawn cyan phantom afterimages along acrobatic phantom-step dash!
    this._spawnKiritoAfterimage(this.playerPos, this.playerYaw, 0x38d4ec);

    const moveDir = this._getDesiredMoveVector();
    if (moveDir.lengthSq() > 0.01) {
      this.playerYaw = Math.atan2(moveDir.x, moveDir.z);
    }
    this.playerVel.set(
      Math.sin(this.playerYaw) * 16.5,
      0,
      Math.cos(this.playerYaw) * 16.5,
    );
    this.onSfx?.({ type: "dodge" });
    this._spawnShockRing(this.playerPos, 0x1d9e78, 0.35, 1.5, 0.28);
  }

  private _triggerParryCounter(enemy: EnemyEntity): void {
    enemy.state = "stagger";
    enemy.stateTimer = 3.4;
    enemy.telegraphOuter.visible = false;
    enemy.telegraphInner.visible = false;

    this.dodgeTimer = 0;
    this.parryPoseTimer = 0.42;
    this.parryShieldTimer = 0.46;
    this.parryShieldMesh.visible = true;
    this.hitStopTimer = 0.09;
    this.cameraShake = 0.36;
    this.cameraFovPunch = 3.5;
    this.impactPulse = 0.85;
    this.overdriveGauge = Math.min(100, this.overdriveGauge + 28);
    this.playerSp = Math.min(this.playerMaxSp, this.playerSp + 34);
    this.playerHp = Math.min(this.playerMaxHp, this.playerHp + 720);

    this.onSfx?.({ type: "parry" });
    this._faceAndLungeToward(enemy, 1.6);
    this._spawnShockRing(enemy.pos, 0xeaca32, 0.45, 3.8, 0.48);
    this._spawnHitFlare(enemy.pos, enemy.chestHeight, 0xffdf6b, 2.35);
    this._spawnSlashCrescent(0xeaca32, 0xfff8c8, 0.42, 1.35, 6.0);
    this._spawnSlashCrescent(0x1cc4e0, 0xd8ffff, -0.42, 1.35, 6.0);

    this._damageEnemy(enemy, 740, "parry", true);
    this._pushFloatingText(
      enemy.pos,
      enemy.isBoss ? 2.9 : 1.9,
      "PARRY // SWITCH!",
      "parry",
    );
    this.onInteract?.({
      zh: `交叉剑弹反成功！${enemy.nameZh} 跪地破防硬直（承受 1.6× 伤害）`,
      en: `X-GUARD PARRY! ${enemy.nameEn} STAGGERED (1.6x DMG)`,
    });
  }

  private _executeSwordSkill(slot: 0 | 1 | 2 | 3): void {
    if (this.skillCooldowns[slot] > 0 || this.activeSkillIdx >= 0) return;
    if (this.playerSp < SKILL_SP_COSTS[slot]) {
      this.onInteract?.({
        zh: "SP 剑技值不足 — 二刀连斩或 SPACE 弹反可快速蓄满 SP",
        en: "INSUFFICIENT SP — SLASH OR PARRY TO RESTORE SP",
      });
      return;
    }
    this.playerSp -= SKILL_SP_COSTS[slot];
    this.skillCooldowns[slot] = SKILL_COOLDOWNS[slot];
    this.skillBannerIdx = slot;
    this.skillBannerTimer = slot === 3 ? 2.12 : 1.15;
    this.onSfx?.({ type: "skill", index: slot });
    this._beginCut(
      slot,
      [0.42, 0.52, 0.74, 2.02][slot],
      [4.4, 6.4, 0, 6][slot],
    );
    if (slot !== 0)
      this.invulnTimer = Math.max(
        this.invulnTimer,
        this.attackAnimDuration - 0.06,
      );
  }

  private _beginCut(skill: number, duration: number, lunge: number) {
    this.activeSkillIdx = skill;
    this.attackAnimTimer = this.attackAnimDuration = duration;
    this.beat = 0;
    this.trailClock = 0;
    const selected = this.enemies.find((e) => e.pos === this.clickMoveTarget);
    this.clickMoveTarget = null;
    this.cutOrigin.copy(this.playerPos);
    const target = selected ?? this._findNearestEnemy(skill < 0 ? 6 : 12);
    this._faceAndLungeToward(target, 0);
    this.lungeDistance =
      skill === 1
        ? lunge
        : target
          ? Math.min(
              lunge,
              Math.max(
                0,
                target.pos.distanceTo(this.playerPos) - target.radius - 1.05,
              ),
            )
          : 0;
    if (this.overdriveTimer > 0 && skill !== 1) {
      this.trailRight.setColors(0xe8a923, 0xfff8d6);
      this.trailLeft.setColors(0x18c4e4, 0xe6ffff);
    } else {
      this.trailRight.setColors(
        skill === 1 ? 0xd92648 : 0x2272c9,
        skill === 1 ? 0xffe4dc : 0xe8fbff,
      );
      this.trailLeft.setColors(0x0ab59e, 0xd8fff6);
    }
  }

  private _cutTimes() {
    if (this.activeSkillIdx >= 0) return SKILL_BEATS[this.activeSkillIdx];
    return BASIC_BEATS[this.comboStep];
  }

  // One clock for root motion, joints, sound and damage. Crossings (not
  // equality tests) guarantee every contact fires once even on long frames.
  private _advanceCut(dt: number) {
    if (this.attackAnimTimer <= 0) return;
    this.attackAnimTimer = Math.max(0, this.attackAnimTimer - dt);
    const t = this.attackAnimDuration - this.attackAnimTimer;
    const beats = this._cutTimes();
    const slot = this.activeSkillIdx;
    if (this.beat === 0) {
      const f = smooth(beats[0] * 0.32, beats[0], t);
      this.playerPos.set(
        this.cutOrigin.x + Math.sin(this.playerYaw) * this.lungeDistance * f,
        0,
        this.cutOrigin.z + Math.cos(this.playerYaw) * this.lungeDistance * f,
      );
      this._clampToArena(this.playerPos);
      if (
        slot >= 0 &&
        this.lungeDistance > 0.8 &&
        f > 0.02 &&
        f < 1 &&
        (this.trailClock -= dt) <= 0
      ) {
        this.trailClock = 0.037;
        this._spawnKiritoAfterimage(
          this.playerPos,
          this.playerYaw,
          slot === 1 ? 0xdb4052 : 0x239eae,
        );
      }
    }
    while (this.beat < beats.length && t >= beats[this.beat]) {
      const i = this.beat++;
      const last = this.beat === beats.length;
      const heavy =
        slot === 3
          ? last
          : slot < 0
            ? this.comboStep === 3
            : slot !== 2 || last;
      this.onSfx?.({
        type: "slash",
        step:
          ((slot < 0 ? this.comboStep : i % 4) + (this.reversed ? 1 : 0)) % 4,
        heavy,
      });
      if (slot < 0) {
        this._basicImpact(heavy);
      } else if (slot === 0) {
        this._spawnSlashCrescent(0x05aa88, 0xd4fff6, 0.73, 1.45, 10.5);
        this._spawnShockRing(this.playerPos, 0x189ab4, 0.4, 2.9, 0.32);
        this._applyArcDamage(4, Math.PI * 0.85, 890, true, "skill");
      } else if (slot === 1) {
        this.vorpalBeamMesh.position.copy(this.cutOrigin).y = 1.08;
        this.vorpalBeamMesh.rotation.y = this.playerYaw;
        this.vorpalBeamMesh.visible = true;
        this.vorpalBeamTimer = 0.44;
        const x = Math.sin(this.playerYaw),
          z = Math.cos(this.playerYaw);
        for (const e of [...this.enemies]) {
          const dx = e.pos.x - this.cutOrigin.x,
            dz = e.pos.z - this.cutOrigin.z;
          const along = dx * x + dz * z;
          if (
            along >= -0.8 &&
            along <= 9 &&
            Math.abs(dx * z - dz * x) <= e.radius + 1.4
          ) {
            this._damageEnemy(e, 1520, "skill", true);
            e.vel.x += x * 8;
            e.vel.z += z * 8;
          }
        }
      } else if (slot === 2) {
        if (!i) {
          this.squareFrameMesh.position.copy(this.playerPos).y = 0.1;
          this.squareFrameMesh.rotation.y = this.playerYaw + Math.PI * 0.25;
          this.squareFrameMesh.visible = true;
          this.squareFrameTimer = 0.6;
        }
        this._spawnKiritoAfterimage(this.playerPos, this.playerYaw, 0x1cc4e0);
        this._spawnSlashCrescent(0x109cb4, 0xe4ffff, 0.05, 1.65, 1.2);
        this.crescentWaves.at(-1)!.mesh.rotation.y += (i * Math.PI) / 2;
        this.crescentWaves.at(-1)!.vel.applyAxisAngle(UP, (i * Math.PI) / 2);
        for (const e of [...this.enemies]) {
          if (e.pos.distanceTo(this.playerPos) > 5 + e.radius) continue;
          this._damageEnemy(e, last ? 460 : 300, "skill", true);
          if (e.state === "windup") {
            e.state = "stagger";
            e.stateTimer = 2.2;
            e.telegraphOuter.visible = e.telegraphInner.visible = false;
          }
        }
      } else {
        if (i > 0) this._faceAndLungeToward(this._findNearestEnemy(9.5), 0.48);
        if (last) {
          this._spawnSlashCrescent(0x28486e, 0xd8f8ff, 0.72, 1.55, 8.5);
          this._spawnSlashCrescent(0x1cc4e0, 0xd8fff8, -0.72, 1.55, 8.5);
          this._applyArcDamage(4.4, Math.PI, 760, true, "skill");
        } else {
          this._spawnSlashCrescent(
            i % 2 ? 0x009e95 : 0x2864a2,
            0xd8ffff,
            CUT_PLANES[i % 6],
            1.05,
            5.4,
          );
          if (i % 3 === 0)
            this._spawnKiritoAfterimage(
              this.playerPos,
              this.playerYaw,
              0x1cc4e0,
            );
          this._applyArcDamage(3.6, Math.PI * 0.85, 176, false, "skill");
        }
      }
      if (heavy) {
        this.cameraFovPunch = slot === 3 ? 4.1 : 2.5;
        this.cameraShake = Math.max(this.cameraShake, 0.21);
        if (slot >= 0) {
          this.impactPulse = Math.max(
            this.impactPulse,
            slot === 3 ? 0.92 : slot === 1 ? 0.72 : 0.46,
          );
        }
        this._fracture(this.playerPos, this.playerYaw, slot === 3 ? 1.5 : 0.86);
        this._spawnShockRing(
          this.playerPos,
          slot === 1 ? 0xd83950 : 0x1cc4e0,
          0.4,
          slot === 3 ? 5.1 : 3.6,
          0.4,
        );
      }
    }
    if (this.attackAnimTimer === 0) this.activeSkillIdx = -1;
  }

  private _applyArcDamage(
    range: number,
    halfAngle: number,
    baseDamage: number,
    alwaysCrit: boolean,
    kind: "normal" | "crit" | "skill",
  ): void {
    const fwdX = Math.sin(this.playerYaw);
    const fwdZ = Math.cos(this.playerYaw);
    let hitAny = false;

    for (const e of [...this.enemies]) {
      const dx = e.pos.x - this.playerPos.x;
      const dz = e.pos.z - this.playerPos.z;
      const dist = Math.hypot(dx, dz);
      if (dist > range + e.radius) continue;

      if (dist > 0.25) {
        const dot = (dx / dist) * fwdX + (dz / dist) * fwdZ;
        if (Math.acos(THREE.MathUtils.clamp(dot, -1, 1)) > halfAngle) continue;
      }

      const isCrit = alwaysCrit || Math.random() < 0.28;
      const dmg = Math.round(baseDamage * (0.94 + Math.random() * 0.14));
      this._damageEnemy(
        e,
        dmg,
        isCrit && kind === "normal" ? "crit" : kind,
        isCrit,
      );
      hitAny = true;
    }

    if (hitAny && kind === "normal") {
      this.playerSp = Math.min(this.playerMaxSp, this.playerSp + 8);
    }
  }

  private _damageEnemy(
    enemy: EnemyEntity,
    rawAmount: number,
    kind: "normal" | "crit" | "skill" | "parry",
    critical: boolean,
  ): void {
    if (enemy.hp <= 0) return;
    const staggerMul = enemy.state === "stagger" ? 1.6 : 1.0;
    const critMul = critical ? 1.32 : 1.0;
    const comboMul = 1 + Math.min(0.45, this.comboCount * 0.02);
    const temperMul = 1 + this.weaponLevel * 0.16;
    const overdriveMul = this.overdriveTimer > 0 ? 1.35 : 1.0;
    const finalDmg = Math.round(
      rawAmount * staggerMul * critMul * comboMul * temperMul * overdriveMul,
    );

    enemy.hp = Math.max(0, enemy.hp - finalDmg);
    enemy.hitFlash = 1.0;
    if (this.overdriveTimer <= 0) {
      this.overdriveGauge = Math.min(
        100,
        this.overdriveGauge + (kind === "skill" ? 4.8 : 3.6),
      );
    }
    const burst = this.activeSkillIdx === 3;
    const finisher = burst && this.beat === 16;
    if (!burst || finisher || this.beat % 4 === 0) {
      this.hitStopTimer = Math.max(
        this.hitStopTimer,
        finisher ? 0.082 : burst ? 0.012 : critical ? 0.036 : 0.021,
      );
    }
    this.cameraShake = Math.max(this.cameraShake, burst ? 0.054 : 0.128);
    this._sparks(enemy.pos, enemy.chestHeight, critical ? 0xffbb48 : 0x23d9ef);
    if (critical || kind === "skill" || kind === "parry") {
      this._spawnHitFlare(
        enemy.pos,
        enemy.chestHeight,
        finisher
          ? 0x62f2ff
          : critical && kind === "normal"
            ? 0xffcb52
            : 0x38e4ff,
        finisher ? 2.6 : kind === "skill" ? 1.75 : 1.35,
      );
    }
    this.lockedEnemyId = enemy.id;

    this.comboCount++;
    this.comboTimer = 4.5;
    this.onSfx?.({ type: "hit", critical });

    const dx = enemy.pos.x - this.playerPos.x;
    const dz = enemy.pos.z - this.playerPos.z;
    const d = Math.max(0.1, Math.hypot(dx, dz));
    const push = enemy.isBoss ? 1.05 : 3.5;
    enemy.vel.x += (dx / d) * push;
    enemy.vel.z += (dz / d) * push;

    this._pushFloatingText(
      enemy.pos,
      enemy.chestHeight + 0.65,
      critical ? `${finalDmg}!` : `${finalDmg}`,
      kind,
    );

    // Phase 2 Awakening Trigger for Floor 74 Boss "The Gleam Eyes" (< 55% HP)
    if (
      enemy.isBoss &&
      !enemy.enraged &&
      enemy.hp > 0 &&
      enemy.hp <= enemy.maxHp * 0.55
    ) {
      enemy.enraged = true;
      enemy.speed *= 1.18;
      enemy.windupDuration = 0.78;
      if (enemy.enrageMats) {
        for (const em of enemy.enrageMats) {
          em.uniforms.uEnrage.value = 1.0;
        }
      }
      this.impactPulse = 0.92;
      this.cameraShake = 0.42;
      this.onSfx?.({ type: "enrage" });
      this._spawnShockRing(enemy.pos, 0xff2e63, 0.55, 6.4, 0.62);
      this._sparks(enemy.pos, enemy.chestHeight, 0xff2e63);
      this._setBanner(
        "WARNING // 闪耀魔眼 · 魔眼暴走第二形态",
        "WARNING // THE GLEAM EYES AWAKENED",
        "恶魔斩马刀解放远程剑压波 — 看准弧光按 SPACE 闪避或弹反！",
        "DEMON ZANBATO CRESCENT WAVE UNLOCKED — DODGE OR PARRY!",
        3.1,
      );
    }

    if (enemy.hp <= 0) {
      this._shatterEnemy(enemy);
    }
  }

  private _shatterEnemy(enemy: EnemyEntity): void {
    const shardCount = enemy.isBoss ? 48 : 22;
    const palette = [0x1cc4e0, 0x38d4ec, 0x1d9e78, 0x8ceeff, 0x28486e];

    for (let i = 0; i < shardCount; i++) {
      const mesh = new THREE.Object3D();
      const spread = enemy.isBoss ? 1.5 : 0.72;
      mesh.position.set(
        enemy.pos.x + (Math.random() - 0.5) * spread,
        0.5 + Math.random() * (enemy.isBoss ? 2.7 : 1.45),
        enemy.pos.z + (Math.random() - 0.5) * spread,
      );
      const sc = (enemy.isBoss ? 0.95 : 0.68) * (0.6 + Math.random() * 0.95);
      mesh.scale.set(sc, sc * 1.4, sc * 0.7);
      const ang = Math.random() * Math.PI * 2;
      const outSpd = 1.5 + Math.random() * (enemy.isBoss ? 5.0 : 3.3);
      this.shards.push({
        mesh,
        color: palette[i % palette.length],
        vel: new THREE.Vector3(
          Math.cos(ang) * outSpd,
          2.3 + Math.random() * 4.0,
          Math.sin(ang) * outSpd,
        ),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 9,
          (Math.random() - 0.5) * 9,
          (Math.random() - 0.5) * 9,
        ),
        age: 0,
        life: 0.9 + Math.random() * 0.55,
      });
    }

    this._spawnShockRing(
      enemy.pos,
      0x38d4ec,
      0.4,
      enemy.isBoss ? 6.8 : 3.1,
      enemy.isBoss ? 0.72 : 0.44,
    );
    this.onSfx?.({ type: "shatter", boss: enemy.isBoss });

    this.scoreCol += enemy.isBoss ? 48000 : 2400;
    this.scoreExp += enemy.isBoss ? 12400 : 850;
    this.playerSp = Math.min(this.playerMaxSp, this.playerSp + 18);

    this._disposeEnemyResources(enemy);
    const idx = this.enemies.indexOf(enemy);
    if (idx !== -1) this.enemies.splice(idx, 1);

    if (this.lockedEnemyId === enemy.id) {
      const next = this._findNearestEnemy();
      this.lockedEnemyId = next ? next.id : -1;
    }

    if (this.enemies.length === 0) {
      if (this.waveNumber < this.maxWaves) {
        this.phase = "wave_transition";
        this.phaseTimer = 1.45;
        this.playerHp = Math.min(this.playerMaxHp, this.playerHp + 2600);
        this._setBanner(
          `WAVE 0${this.waveNumber} CLEARED // 区域肃清`,
          `WAVE 0${this.waveNumber} CLEARED`,
          this.waveNumber === 2
            ? "高能反应接近 — 第 74 层守层头目即将降临"
            : "生命值已回复 · 下一波浮游城圣殿骑士逼近",
          this.waveNumber === 2
            ? "HIGH ENERGY SIGNATURE — FLOOR BOSS APPROACHING"
            : "HP RESTORED · TEMPLAR GUARDIAN WAVE INCOMING",
          1.45,
        );
      } else {
        this.phase = "victory";
        this.playerLevel++;
        this.playerHp = this.playerMaxHp;
        this.playerSp = this.playerMaxSp;
        this.onSfx?.({ type: "clear" });
        this._setBanner(
          `CONGRATULATIONS! // 第 ${this.floorNumber} 层攻略完成`,
          `CONGRATULATIONS! // FLOOR ${this.floorNumber} CLEARED`,
          "战利品：阐释者强化锭 +15 · 杂烩兔肉纪念章 · COL +48,000",
          "DROP ACQUIRED: ELUCIDATOR INGOT +15 · RAGOUT RABBIT MEDAL · COL +48,000",
          999,
        );
      }
    }
  }

  private _spawnShockRing(
    center: THREE.Vector3,
    colorHex: number,
    startScale: number,
    endScale: number,
    life: number,
  ): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.84, 1.0, 36), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(center.x, 0.045, center.z);
    mesh.scale.setScalar(startScale);
    this.scene.add(mesh);
    this.shockRings.push({ mesh, mat, age: 0, life, startScale, endScale });
  }

  private _pushFloatingText(
    origin: THREE.Vector3,
    yOffset: number,
    value: string,
    kind: "normal" | "crit" | "skill" | "parry" | "player" | "heal",
  ): void {
    this.floatingDamages.push({
      id: this.nextDamageId++,
      worldPos: new THREE.Vector3(
        origin.x + (Math.random() - 0.5) * 0.45,
        yOffset,
        origin.z + (Math.random() - 0.5) * 0.3,
      ),
      value,
      kind,
      age: 0,
      life: kind === "parry" ? 1.15 : 0.85,
    });
    if (this.floatingDamages.length > 16) {
      this.floatingDamages.shift();
    }
  }

  private _setBanner(
    zh: string,
    en: string,
    subZh: string,
    subEn: string,
    duration: number,
  ): void {
    this.banner = { zh, en, subZh, subEn };
    this.bannerTimer = duration;
  }

  private _clampToArena(v: THREE.Vector3, margin = 0.75): void {
    const maxR = ARENA_RADIUS - margin;
    const r = Math.hypot(v.x, v.z);
    if (r > maxR && r > 0.001) {
      v.x = (v.x / r) * maxR;
      v.z = (v.z / r) * maxR;
    }
  }

  private _getDesiredMoveVector(): THREE.Vector3 {
    let mx = this.externalMove.x;
    let mz = this.externalMove.y;
    if (this.keysDown.has("KeyW") || this.keysDown.has("ArrowUp")) mz -= 1;
    if (this.keysDown.has("KeyS") || this.keysDown.has("ArrowDown")) mz += 1;
    if (this.keysDown.has("KeyA") || this.keysDown.has("ArrowLeft")) mx -= 1;
    if (this.keysDown.has("KeyD") || this.keysDown.has("ArrowRight")) mx += 1;

    const out = this._tmpVecB.set(0, 0, 0);
    if (Math.abs(mx) > 0.01 || Math.abs(mz) > 0.01) {
      const camFwdX = this.playerPos.x - this.camera.position.x;
      const camFwdZ = this.playerPos.z - this.camera.position.z;
      const fLen = Math.max(0.001, Math.hypot(camFwdX, camFwdZ));
      const fx = camFwdX / fLen;
      const fz = camFwdZ / fLen;
      const rx = -fz;
      const rz = fx;
      out.set(rx * mx + fx * -mz, 0, rz * mx + fz * -mz).normalize();
    }
    return out;
  }

  // =========================================================================
  // Scene.ts & Test Suite Contract Methods
  // =========================================================================

  resetWalk(): void {
    this.walkProgress = 0.42;
    this.targetWalk = 0.42;
  }

  setWalkTarget(v: number): void {
    this.targetWalk = THREE.MathUtils.clamp(v, 0, 1);
  }

  stepWalk(delta: number): boolean {
    this.targetWalk = THREE.MathUtils.clamp(
      this.targetWalk + delta * 0.65,
      0.05,
      1,
    );
    return true;
  }

  toggleApproachHalo(): boolean {
    this.targetWalk = this.targetWalk < 0.65 ? 0.88 : 0.35;
    return this.targetWalk > 0.5;
  }

  toggleMood(): boolean {
    this.overcastMode = !this.overcastMode;
    if (this.overcastMode) {
      this.skyMat.uniforms.uZenith.value.setHex(0x375282);
      this.skyMat.uniforms.uMid.value.setHex(0xc98c76);
      this.skyMat.uniforms.uHorizon.value.setHex(0xf4dcc8);
      this.skyMat.uniforms.uSunCol.value.setHex(0xffd296);
      (this.scene.fog as THREE.FogExp2).color.setHex(0xeed7c6);
      this.sunLight.color.setHex(0xffc996);
      this.hemiLight.color.setHex(0xffe5d1);
    } else {
      this.skyMat.uniforms.uZenith.value.setHex(0x285e9e);
      this.skyMat.uniforms.uMid.value.setHex(0x6ba6de);
      this.skyMat.uniforms.uHorizon.value.setHex(0xdbeaf7);
      this.skyMat.uniforms.uSunCol.value.setHex(0xfffaf0);
      (this.scene.fog as THREE.FogExp2).color.setHex(0xd9e8f6);
      this.sunLight.color.setHex(0xfff7ea);
      this.hemiLight.color.setHex(0xf2f8ff);
    }
    return this.overcastMode;
  }

  queuePointer(ndc: THREE.Vector2): void {
    this._raycaster.setFromCamera(ndc, this.camera);
    let hoveringEnemy = false;
    for (const e of this.enemies) {
      const distSq = this._raycaster.ray.distanceSqToPoint(
        this._tmpVecA.set(e.pos.x, e.chestHeight, e.pos.z),
      );
      if (distSq < (e.radius + 0.85) * (e.radius + 0.85)) {
        hoveringEnemy = true;
        break;
      }
    }
    this.hoveredInteractive = hoveringEnemy ? "enemy" : null;
  }

  onPointerLeave(): void {
    this.hoveredInteractive = null;
  }

  onClick(ndc: THREE.Vector2): boolean {
    if (this.paused || this.phase !== "combat" || this.activeSkillIdx >= 0)
      return false;
    this._raycaster.setFromCamera(ndc, this.camera);
    const hitPoint = this._tmpVecD;
    const hit = this._raycaster.ray.intersectPlane(this._groundPlane, hitPoint);
    const nearest = this._findNearestEnemy(6.2);

    // Project the chest as well as the feet. A tap on a tall enemy may
    // intersect the floor several metres behind it, or miss the floor.
    let selected: EnemyEntity | undefined;
    let best = Infinity;
    for (const enemy of this.enemies) {
      this._tmpVecA.copy(enemy.pos).y = enemy.chestHeight;
      const miss = this._raycaster.ray.distanceToPoint(this._tmpVecA);
      const foot = hit ? enemy.pos.distanceTo(hitPoint) : Infinity;
      const score = Math.min(miss, foot) / (enemy.radius + 0.4);
      if (score < 1 && score < best) {
        best = score;
        selected = enemy;
      }
    }
    if (selected) {
      this.lockedEnemyId = selected.id;
      this.clickMoveTarget = selected.pos;
      if (selected.pos.distanceTo(this.playerPos) <= 6)
        this._executeBasicSlash();
      return true;
    }
    if (hit) {
      if (nearest && nearest.pos.distanceTo(this.playerPos) <= 4.5) {
        this.playerYaw = Math.atan2(
          hitPoint.x - this.playerPos.x,
          hitPoint.z - this.playerPos.z,
        );
        this._executeBasicSlash();
        return true;
      }
      this._clampToArena(hitPoint, 0.85);
      this.clickMoveTarget = hitPoint.clone();
      this._spawnShockRing(hitPoint, 0x1d9e78, 0.15, 0.78, 0.3);
      return true;
    }

    this._executeBasicSlash();
    return true;
  }

  resize(width: number, height: number, _dpr = 1): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
  }

  // =========================================================================
  // Master Simulation & Multi-Joint Skeletal Kinematics Loop
  // =========================================================================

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

    this.reduced = !motion;
    if (motion && (this.inspect || !this.paused)) this.faceClock += dt;
    if (this.paused) {
      if (this.inspect) {
        this.inspectionYaw += motion ? dt * 0.37 : 0;
        const phase = this.inspectionYaw;
        this.inspectBlend +=
          (Number(this.inspectClose) - this.inspectBlend) *
          (motion ? 1 - Math.exp(-dt * 11) : 1);
        this.playerHead.rotation.y = 0.31 + Math.sin(phase) * 0.24;
        this.playerHead.rotation.x = -0.078 + 0.012 * Math.sin(phase * 4);
        this.playerSpine.rotation.x = 0.009 * Math.sin(phase * 6);
        if (this.portraitMap)
          this.portraitMap.offset.x =
            motion && (phase + 0.39) % 1.61 < 0.04 ? 0.5 : 0;
      }
      this._updateCamera(orbit, tilt, softPointer);
      return;
    }
    this.walkProgress = THREE.MathUtils.lerp(
      this.walkProgress,
      this.targetWalk,
      1 - Math.exp(-dt * 8.0),
    );
    this.cameraFovPunch *= Math.exp(-dt * 9.5);
    this.impactPulse *= Math.exp(-dt * 7.8);
    if (this.overdriveTimer > 0) {
      this.overdriveTimer = Math.max(0, this.overdriveTimer - dt);
    }
    const edgeTarget =
      0.24 + this.weaponLevel * 0.12 + (this.overdriveTimer > 0 ? 0.55 : 0);
    for (const em of this.swordEdgeMats) {
      em.uniforms.uBoost.value = edgeTarget;
    }

    if (motion) {
      this.cloudRingGroup.rotation.y = time * 0.015;
      this.floatingRingsGroup.rotation.y = time * 0.006;
      this.astrolabeRingA.rotation.z = time * 0.32;
      this.astrolabeRingB.rotation.z = -time * 0.48;
      this.teleportCrystalGroup.children.forEach((c, idx) => {
        c.position.y = 2.4 + Math.sin(time * 2.1 + idx * Math.PI) * 0.18;
        c.rotation.y = time * 1.1 * (idx === 0 ? 1 : -1);
      });

      const posArr = (
        this.dataMotesGeo.attributes.position as THREE.BufferAttribute
      ).array as Float32Array;
      const mCount = this.dataMotesBase.length / 4;
      for (let i = 0; i < mCount; i++) {
        const bx = this.dataMotesBase[i * 4];
        const by = this.dataMotesBase[i * 4 + 1];
        const bz = this.dataMotesBase[i * 4 + 2];
        const spd = this.dataMotesBase[i * 4 + 3];
        posArr[i * 3] = bx + Math.sin(time * 0.45 * spd + i) * 0.35;
        posArr[i * 3 + 1] = by + ((time * 0.35 * spd + i * 0.4) % 2.4);
        posArr[i * 3 + 2] = bz + Math.cos(time * 0.4 * spd + i) * 0.35;
      }
      (
        this.dataMotesGeo.attributes.position as THREE.BufferAttribute
      ).needsUpdate = true;
    }

    for (let i = 0; i < 4; i++) {
      if (this.skillCooldowns[i] > 0) {
        this.skillCooldowns[i] = Math.max(0, this.skillCooldowns[i] - dt);
      }
    }
    if (this.dodgeCooldown > 0)
      this.dodgeCooldown = Math.max(0, this.dodgeCooldown - dt);
    if (this.parryWindowTimer > 0)
      this.parryWindowTimer = Math.max(0, this.parryWindowTimer - dt);
    if (this.parryPoseTimer > 0)
      this.parryPoseTimer = Math.max(0, this.parryPoseTimer - dt);
    if (this.invulnTimer > 0)
      this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.cameraShake > 0)
      this.cameraShake = Math.max(0, this.cameraShake - dt * 1.45);
    if (this.skillBannerTimer > 0) {
      this.skillBannerTimer -= dt;
      if (this.skillBannerTimer <= 0) this.skillBannerIdx = -1;
    }
    if (this.parryShieldTimer > 0) {
      this.parryShieldTimer -= dt;
      this.parryShieldMat.opacity =
        Math.max(0, this.parryShieldTimer / 0.46) * 0.9;
      this.parryShieldMesh.rotation.z += dt * 4.5;
      if (this.parryShieldTimer <= 0) this.parryShieldMesh.visible = false;
    }

    this.playerSp = Math.min(
      this.playerMaxSp,
      this.playerSp + dt * (this.overdriveTimer > 0 ? 11.2 : 5.4),
    );
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.comboCount = 0;
    }
    if (this.bannerTimer > 0 && this.bannerTimer < 500) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.banner = null;
    }

    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= dt;
      this._updateCamera(orbit, tilt, softPointer);
      return;
    }

    if (this.phase === "wave_transition") {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this._spawnWave(this.waveNumber + 1);
      }
    }

    this.chainWindow = Math.max(0, this.chainWindow - dt);
    this.recoil = Math.max(0, this.recoil - dt);
    if (
      this.queuedSlash &&
      this.attackAnimTimer <= 0 &&
      this.phase === "combat"
    )
      this._executeBasicSlash();
    this._advanceCut(dt);

    // Player Locomotion
    let moving = false;
    if (this.dodgeTimer > 0) {
      this.dodgeTimer -= dt;
      this.playerPos.addScaledVector(this.playerVel, dt);
      this.playerVel.multiplyScalar(Math.exp(-dt * 7.5));
      this.trailClock -= dt;
      if (this.trailClock <= 0) {
        this.trailClock += 0.055;
        this._spawnKiritoAfterimage(this.playerPos, this.playerYaw, 0x38d4ec);
      }
    } else if (
      this.attackAnimTimer <= 0 &&
      this.recoil < 0.1 &&
      this.phase !== "defeated"
    ) {
      const moveVec = this._getDesiredMoveVector();
      if (moveVec.lengthSq() > 0.001) {
        const moveSpd = this.overdriveTimer > 0 ? 8.7 : 7.0;
        this.playerPos.addScaledVector(moveVec, moveSpd * dt);
        const targetYaw = Math.atan2(moveVec.x, moveVec.z);
        let diff = targetYaw - this.playerYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.playerYaw += diff * (1 - Math.exp(-dt * 16));
        moving = true;
      } else if (this.clickMoveTarget) {
        const dx = this.clickMoveTarget.x - this.playerPos.x;
        const dz = this.clickMoveTarget.z - this.playerPos.z;
        const dist = Math.hypot(dx, dz);
        const tracking = this.enemies.some(
          (e) => e.pos === this.clickMoveTarget,
        );
        if (tracking ? dist <= 5.7 : this._findNearestEnemy(2.75)) {
          this._executeBasicSlash();
        } else if (dist > 0.35) {
          this.playerYaw = Math.atan2(dx, dz);
          this.playerPos.x += (dx / dist) * 7.0 * dt;
          this.playerPos.z += (dz / dist) * 7.0 * dt;
          moving = true;
        } else {
          this.clickMoveTarget = null;
        }
      }
    }

    this.sprintBlend = THREE.MathUtils.lerp(
      this.sprintBlend,
      moving ? 1 : 0,
      1 - Math.exp(-dt * 12),
    );
    if (moving) {
      this.walkCycle += dt * 15.5;
    }

    this._clampToArena(this.playerPos, 0.75);
    this._animateKiritoSkeleton(time, dt);
    this._updateVfxPools(dt);
    this._updateEnemies(time, dt);
    this._updateCamera(orbit, tilt, softPointer);
  }

  private poseJoints = [
    this.playerSpine,
    this.playerHead,
    this.playerShoulderL,
    this.playerShoulderR,
    this.playerWristR,
    this.playerWristL,
    this.playerElbowL,
    this.playerElbowR,
  ];
  private previousPose = this.poseJoints.map(() => new THREE.Quaternion());
  private bladeRotation = new THREE.Quaternion();
  private bladeAngles = new THREE.Euler();

  private _aimBlade(
    wrist: THREE.Group,
    yaw: number,
    pitch: number,
    roll: number,
    blend: number,
  ) {
    const elbow = wrist.parent!,
      shoulder = elbow.parent!;
    const local = this.bladeRotation
      .copy(this.playerSpine.quaternion)
      .multiply(shoulder.quaternion)
      .multiply(elbow.quaternion)
      .invert();
    this.bladeAngles.set(pitch, yaw, roll, "YXZ");
    local.multiply(this.aimRotation.setFromEuler(this.bladeAngles));
    local.multiply(
      this.aimRotation.setFromAxisAngle(this.xAxis, Math.PI * 0.04),
    );
    wrist.quaternion.slerp(local, blend);
  }
  private aimRotation = new THREE.Quaternion();
  private xAxis = new THREE.Vector3(1, 0, 0);

  // Solve in pelvis space. The pole points away from the ribs so the
  // elbow stays on the outside as the wrist crosses the sternum.
  private reachDir = new THREE.Vector3();
  private reachPole = new THREE.Vector3();
  private boneX = new THREE.Vector3();
  private boneY = new THREE.Vector3();
  private boneZ = new THREE.Vector3();
  private basis = new THREE.Matrix4();
  private reachHand(side: number, x: number, y: number, z: number) {
    const shoulder = side > 0 ? this.playerShoulderR : this.playerShoulderL;
    const elbow = side > 0 ? this.playerElbowR : this.playerElbowL;
    const inv = this.aimRotation.copy(this.playerSpine.quaternion).invert();
    const dir = this.reachDir.set(x, y, z).applyQuaternion(inv);
    const d = THREE.MathUtils.clamp(dir.length(), 0.165, 0.528);
    dir.normalize();
    const pole = this.reachPole.set(side * 0.85, -1, -0.35);
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const a = 0.27,
      b = 0.26;
    const c = (a * a + d * d - b * b) / (2 * a * d),
      s = Math.sqrt(Math.max(0, 1 - c * c));
    const yAxis = this.boneY
      .copy(dir)
      .multiplyScalar(-c)
      .addScaledVector(pole, -s);
    const zAxis = this.boneZ
      .copy(dir)
      .multiplyScalar(s)
      .addScaledVector(pole, -c);
    this.boneX.crossVectors(yAxis, zAxis);
    shoulder.quaternion.setFromRotationMatrix(
      this.basis.makeBasis(this.boneX, yAxis, zAxis),
    );
    elbow.rotation.set(-Math.acos((d * d - a * a - b * b) / (2 * a * b)), 0, 0);
  }

  // Keep both soles level as the pelvis drops. The knee bends in its
  // own sagittal plane, tilted to accommodate the stance width.
  private placeFoot(
    side: number,
    forward: number,
    out: number,
    lift: number,
    toe: number,
  ) {
    const hip = side > 0 ? this.playerHipR : this.playerHipL;
    const knee = side > 0 ? this.playerKneeR : this.playerKneeL;
    const boot = side > 0 ? this.ankleR : this.ankleL;
    const down = this.playerPelvis.position.y - 0.111 - lift;
    const vertical = Math.hypot(down, out);
    const d = Math.min(0.7899, Math.hypot(vertical, forward));
    const a = 0.41,
      b = 0.38;
    hip.rotation.set(
      -Math.atan2(forward, vertical) -
        Math.acos((a * a + d * d - b * b) / (2 * a * d)),
      0,
      Math.atan2(side * out, down),
      "ZXY",
    );
    knee.rotation.set(Math.acos((d * d - a * a - b * b) / (2 * a * b)), 0, 0);
    boot.quaternion
      .copy(hip.quaternion)
      .multiply(knee.quaternion)
      .invert()
      .multiply(
        this.aimRotation.setFromEuler(
          this.bladeAngles.set(toe, side * 0.17, 0, "YXZ"),
        ),
      );
  }

  private footLead = 0.19;
  private footSpread = 0.119;
  private skirtTwist = 0;

  private _animateKiritoSkeleton(time: number, dt: number): void {
    this.playerRoot.position.copy(this.playerPos);
    this.playerRoot.rotation.y = this.playerYaw;

    let trailStrength = 0;
    let rightInk = 1,
      leftInk = 1;
    this.playerPelvis.rotation.y = 0;
    for (let i = 0; i < this.poseJoints.length; i++)
      this.previousPose[i].copy(this.poseJoints[i].quaternion);
    this.playerJumpY = 0;

    const damp = 1 - Math.exp(-dt * 22);

    if (this.parryPoseTimer > 0) {
      // X-GUARD PARRY POSE: Both swords locked in a crisp X across Kirito's chest!
      trailStrength = 0.9;
      this.playerPelvis.position.y = 0.78;
      this.playerSpine.rotation.set(0.18, 0, 0);
      this.playerShoulderR.rotation.set(-1.15, -0.52, -0.82);
      this.playerElbowR.rotation.set(-0.68, 0, 0);
      this.playerWristR.rotation.set(0, 0, -0.35);

      this.playerShoulderL.rotation.set(-1.15, 0.52, 0.82);
      this.playerElbowL.rotation.set(-0.68, 0, 0);
      this.playerWristL.rotation.set(0, 0, 0.35);

      this._aimBlade(this.playerWristR, -0.93, -0.86, 0, 1);
      this._aimBlade(this.playerWristL, 0.93, -0.86, 0, 1);
      this.footLead = 0.195;
      this.footSpread = 0.22;
    } else if (this.attackAnimTimer > 0) {
      const t = this.attackAnimDuration - this.attackAnimTimer;
      const beats = this._cutTimes(),
        last = beats[beats.length - 1];
      const star = this.activeSkillIdx === 3,
        square = this.activeSkillIdx === 2;
      const thrust = this.activeSkillIdx === 1;
      const step = this.activeSkillIdx < 0 ? this.comboStep : 0;
      const spin = step === 2 || square,
        finisher = step === 3 || (star && t > 1.61);
      const rapid = star && !finisher;
      const hand = step === 1 ? -1 : 1;
      const hit = finisher ? last : beats[0];
      const load = smooth(finisher && star ? 1.59 : 0, hit - 0.047, t);
      const drive = smooth(hit - 0.071, hit + 0.058, t);
      const release = smooth(
        0,
        Math.min(0.157, this.attackAnimDuration - last),
        this.attackAnimTimer,
      );
      const spinT = smooth(0.014, this.attackAnimDuration - 0.041, t);
      // Alternate torso torque between adjacent contacts. The weight
      // transfer leads the hands, then the tip overtakes the guard.
      const tick = (sample: number) => {
        let i = 0;
        while (i < beats.length - 1 && beats[i] < sample) i++;
        const prev = beats[i - 1] ?? 0.02;
        return i + smooth(prev, beats[i], sample);
      };
      const twist = rapid
        ? 0.54 * Math.sin(Math.PI * tick(t + 0.015))
        : finisher
          ? 0
          : spin
            ? 0.19 * Math.cos(Math.PI * tick(t))
            : hand * (0.72 - 1.57 * smooth(hit - 0.089, hit + 0.045, t));
      const jump =
        step === 2
          ? 0.275 * Math.sin(spinT * Math.PI)
          : finisher
            ? 0.39 * Math.sin(Math.PI * smooth(hit - 0.187, hit + 0.013, t))
            : 0;
      this.playerJumpY = jump;
      const compress = finisher
        ? 0.2 * smooth(hit - 0.084, hit + 0.036, t)
        : thrust
          ? 0.196 * drive
          : rapid
            ? 0.077 + 0.044 * Math.cos(tick(t) * Math.PI * 2)
            : spin
              ? 0.085
              : 0.084 * load + 0.046 * Math.sin(drive * Math.PI);
      const targetHeight = 0.839 - compress * release + jump;
      this.playerPelvis.position.y +=
        (targetHeight - this.playerPelvis.position.y) *
        (1 - Math.exp(-dt * 54));
      this.playerPelvis.rotation.y = spin
        ? spinT * 2 * Math.PI
        : twist * 0.21 * release;
      this.playerSpine.rotation.set(
        0.11 +
          release *
            (finisher
              ? -0.42 * load + 0.99 * drive
              : thrust
                ? 0.53 * drive
                : rapid
                  ? 0.28 + 0.075 * Math.sin(tick(t) * Math.PI)
                  : spin
                    ? 0.21
                    : 0.25 * drive),
        twist * 0.81 * release,
        release * (spin ? -0.22 : twist * 0.245),
        "YXZ",
      );
      this.playerHead.rotation.set(
        -0.72 * this.playerSpine.rotation.x,
        -0.76 * twist * release,
        -0.14 * twist * release,
      );
      const weight = rapid ? smooth(0.59, 0.86, t) - smooth(1.24, 1.52, t) : 0;
      const lead = rapid
        ? 0.245 - 0.47 * weight
        : spin
          ? 0.075
          : thrust
            ? 0.336
            : finisher
              ? 0.29
              : hand * 0.254;
      this.footLead += (lead - this.footLead) * (1 - Math.exp(-dt * 24));
      this.footSpread +=
        ((spin ? 0.19 : finisher ? 0.18 : 0.139) - this.footSpread) * damp;
      trailStrength =
        release * (rapid || spin ? 1 : smooth(hit - 0.079, hit - 0.022, t));
      for (const side of [1, -1]) {
        const wrist = side > 0 ? this.playerWristR : this.playerWristL;
        let n = side > 0 ? 0 : 1;
        if (rapid)
          while (n + 2 < 15 && t > (beats[n] + beats[n + 2]) * 0.5) n += 2;
        const delta = t - (rapid ? beats[n] : hit);
        // Draw only the striking edge. The free hand is winding back.
        const show =
          spin || finisher
            ? 1
            : rapid
              ? 1 - smooth(0.031, 0.07, Math.abs(delta))
              : side === hand
                ? 1
                : 0;
        if (side > 0) rightInk = show;
        else leftInk = show;
        const plane = rapid
          ? CUT_PLANES[n % 6]
          : this.activeSkillIdx === 0
            ? 0.82
            : step === 1
              ? -0.47
              : 0.63;
        const u = rapid
          ? smooth(-0.057, 0.045, delta)
          : smooth(-0.081, 0.062, delta);
        const blade = rapid
          ? smooth(-0.046, 0.037, delta)
          : smooth(-0.058, 0.05, delta);
        const ext = Math.sin(Math.PI * u);
        const retrace = rapid ? smooth(0.043, 0.082, Math.abs(delta)) : 0;
        let x: number, y: number, z: number, az: number, pitch: number;
        if (finisher) {
          // Twin overhead chop. Stagger the heights on the way through.
          x = side * (0.125 - 0.39 * u);
          y = 0.39 - 0.74 * u + side * 0.061;
          z = 0.15 + 0.31 * ext + 0.14 * u;
          az = side * (0.94 - 1.69 * blade);
          pitch = -1.14 + 1.6 * blade;
        } else if (spin) {
          const torque = Math.cos(Math.PI * tick(t));
          x = side * 0.407;
          y = -0.1 + side * (0.14 * torque + 0.07);
          z = 0.19 + side * 0.12 * torque;
          az = side * 1.42 - 0.22;
          pitch = side * torque * 0.32;
        } else if (side !== hand && !rapid) {
          x = side * (0.185 + 0.1 * drive);
          y = -0.31 + 0.175 * drive;
          z = 0.21 - 0.51 * drive;
          az = side * (1.39 + 1.04 * drive);
          pitch = 0.29 - 0.52 * drive;
        } else if (thrust) {
          const stab = smooth(hit - 0.091, hit + 0.01, t);
          x = 0.138 - 0.26 * stab;
          y = -0.235 + 0.237 * stab;
          z = -0.122 + 0.65 * stab;
          az = 0.95 * (1 - stab);
          pitch = 0.21 - 0.17 * stab;
        } else {
          x = side * (0.285 - 0.594 * u) * (1 - retrace);
          y =
            (0.35 * plane * (1 - 2 * u) - 0.065) * (1 - retrace) -
            0.235 * retrace;
          z = 0.132 + 0.33 * ext + 0.097 * u;
          az =
            side * (1.64 - 2.94 * blade) * (1 - retrace) +
            side * 0.18 * retrace;
          pitch = plane * (2 * blade - 1) * (1 - retrace) - 0.84 * retrace;
          if (!rapid) pitch = Math.min(0.59, pitch);
        }
        const blend =
          (rapid
            ? smooth(0, 0.091, t)
            : finisher && star
              ? smooth(1.61, 1.681, t)
              : smooth(0, hit * 0.65, t)) * release;
        this.reachHand(
          side,
          THREE.MathUtils.lerp(side * 0.21, x, blend),
          THREE.MathUtils.lerp(-0.35, y, blend),
          THREE.MathUtils.lerp(0.17, z, blend),
        );
        this._aimBlade(
          wrist,
          THREE.MathUtils.lerp(side * 1.45, az, blend),
          THREE.MathUtils.lerp(0.28, pitch, blend),
          side * plane,
          1,
        );
      }
    } else {
      this.footLead += (0.19 - this.footLead) * damp;
      this.footSpread += (0.117 - this.footSpread) * damp;
      this.playerHead.rotation.z *= 1 - damp;
      // Blend smoothly between Low Dual-Blades Ready Stance and Aerodynamic Swordsman Sprint!
      const sp = this.sprintBlend;
      const cyc = this.walkCycle;
      const stride = Math.sin(cyc);
      const bob = 0.047 * Math.cos(2 * cyc) * sp;
      const breath = Math.sin(time * 2.6) * 0.03;

      this.playerPelvis.position.y = THREE.MathUtils.lerp(
        this.playerPelvis.position.y,
        THREE.MathUtils.lerp(0.83, 0.8 + bob, sp),
        damp,
      );
      this.playerSpine.rotation.x = THREE.MathUtils.lerp(
        this.playerSpine.rotation.x,
        THREE.MathUtils.lerp(0.12, 0.38, sp),
        damp,
      );
      this.playerSpine.rotation.y = THREE.MathUtils.lerp(
        this.playerSpine.rotation.y,
        THREE.MathUtils.lerp(-0.34, stride * 0.14, sp),
        damp,
      );
      this.playerSpine.rotation.z = THREE.MathUtils.lerp(
        this.playerSpine.rotation.z,
        0,
        damp,
      );
      // Keep head looking forward toward enemy even while torso is angled!
      this.playerHead.rotation.y = -this.playerSpine.rotation.y * 0.75;
      this.playerHead.rotation.x = -this.playerSpine.rotation.x * 0.62 - 0.042;

      // Idle: Dark Repulser forward guard, Elucidator chambered low-back | Sprint: Both blades swept back aerodynamically!
      this.playerShoulderR.rotation.set(
        THREE.MathUtils.lerp(0.32 + breath, 0.58 - stride * 0.24, sp),
        -0.18,
        0.48,
      );
      this.playerElbowR.rotation.set(
        THREE.MathUtils.lerp(-0.68, -0.45, sp),
        0,
        0,
      );
      this._aimBlade(
        this.playerWristR,
        1.97 + sp * 0.68,
        0.38 - sp * 0.24,
        -0.54,
        damp,
      );

      this.playerShoulderL.rotation.set(
        THREE.MathUtils.lerp(-0.78 - breath, 0.58 + stride * 0.24, sp),
        0.26,
        -0.49,
      );
      this.playerElbowL.rotation.set(
        THREE.MathUtils.lerp(-0.88, -0.45, sp),
        0,
        0,
      );
      this._aimBlade(
        this.playerWristL,
        -0.86 - sp * 1.62,
        -0.34 + sp * 0.54,
        0.35,
        damp,
      );
    }

    if (this.recoil > 0) {
      const force = Math.sin((this.recoil / 0.24) * Math.PI);
      this.playerSpine.rotation.x -= force * 0.114;
      this.playerHead.rotation.x = -0.49 * force;
      this.playerShoulderL.rotation.z -= 0.51 * force;
      this.playerShoulderR.rotation.z += 0.51 * force;
    }
    const hold = Math.exp(-dt * (this.attackAnimTimer > 0 ? 126 : 36));
    for (let i = 0; i < this.poseJoints.length; i++)
      this.poseJoints[i].quaternion.slerp(this.previousPose[i], hold);
    const rise = this.playerJumpY;
    const spread = this.footSpread;
    const lead = this.footLead;
    const running =
      this.attackAnimTimer > 0 || this.parryPoseTimer > 0
        ? 0
        : this.sprintBlend;
    const cycle = this.walkCycle;
    const stride = 0.365 * Math.sin(cycle);
    const maxHeight = 0.111 + Math.sqrt(0.789 ** 2 - lead ** 2 - spread ** 2);
    this.playerPelvis.position.y = Math.min(
      maxHeight + rise,
      this.playerPelvis.position.y,
    );
    for (const side of [-1, 1]) {
      // The trailing leg folds underneath the body before the forward
      // swing. The stance leg supports the pelvis on the opposite half.
      const swing = Math.max(0, -side * Math.cos(cycle));
      const advance = THREE.MathUtils.lerp(lead, stride, running);
      const width = THREE.MathUtils.lerp(spread, 0.032, running);
      const toe = running * swing * (0.59 + 0.45 * side * Math.sin(cycle));
      const clearance = Math.max(
        0,
        this.playerPelvis.position.y -
          0.111 -
          Math.sqrt(0.789 ** 2 - advance ** 2 - width ** 2),
      );
      this.placeFoot(
        side,
        -side * advance,
        width,
        Math.max(
          clearance,
          rise * (side > 0 ? 1.19 : 1.42) + running * (swing * 0.218 + 0.02),
        ),
        toe + rise * (side > 0 ? 1.36 : -0.6),
      );
    }
    this.skirtTwist +=
      (this.playerSpine.rotation.y - this.skirtTwist) * (1 - Math.exp(-dt * 8));
    const drag = this.skirtTwist - this.playerSpine.rotation.y;
    this.coatTailCenter.rotation.y = 0.55 * drag;

    // Dynamic 3-Panel Coat-Tail Billowing Physics
    const flare =
      0.16 +
      this.sprintBlend * 0.52 +
      (this.attackAnimTimer > 0 ? 0.48 : 0) +
      Math.sin(time * 3.4) * 0.06;
    const lift = flare - this.playerSpine.rotation.x * 0.48;
    this.coatTailCenter.rotation.x +=
      (lift - this.coatTailCenter.rotation.x) * damp;
    for (const panel of [this.coatTailLeft, this.coatTailRight]) {
      const side = panel === this.coatTailLeft ? -1 : 1;
      panel.rotation.y = -side * 0.87 + drag * 0.53;
      panel.rotation.x +=
        (lift * 0.86 + 0.073 * Math.sin(time * 5 + side) - panel.rotation.x) *
        damp;
      panel.rotation.z +=
        (side * flare * 0.34 -
          this.playerSpine.rotation.y * 0.16 +
          drag * 0.24 -
          panel.rotation.z) *
        damp;
    }

    this.playerAuraMat.color.setHex(
      this.parryWindowTimer > 0
        ? 0xeaca32
        : this.overdriveTimer > 0
          ? 0xf2b830
          : this.activeSkillIdx >= 0
            ? 0x1cc4e0
            : 0x1d9e78,
    );

    this.playerRoot.updateMatrixWorld(true);
    this.rightBladeBase.getWorldPosition(this._tmpVecA);
    this.rightBladeTip.getWorldPosition(this._tmpVecB);
    this.trailRight.pushSample(
      this._tmpVecA,
      this._tmpVecB,
      trailStrength * rightInk,
      dt,
    );

    this.leftBladeBase.getWorldPosition(this._tmpVecC);
    this.leftBladeTip.getWorldPosition(this._tmpVecD);
    this.trailLeft.pushSample(
      this._tmpVecC,
      this._tmpVecD,
      trailStrength * leftInk,
      dt,
    );
  }

  private _updateVfxPools(dt: number): void {
    if (this.squareFrameTimer > 0) {
      this.squareFrameTimer -= dt;
      const p = 1 - Math.max(0, this.squareFrameTimer) / 0.6;
      this.squareFrameMesh.scale.setScalar(0.55 + p * 0.88);
      this.squareFrameMesh.rotation.y += dt * 4.0;
      this.squareFrameMat.opacity = Math.sin(p * Math.PI) * 0.95;
      if (this.squareFrameTimer <= 0) this.squareFrameMesh.visible = false;
    }
    if (this.vorpalBeamTimer > 0) {
      this.vorpalBeamTimer -= dt;
      const p = Math.max(0, this.vorpalBeamTimer) / 0.44;
      this.vorpalBeamMat.opacity = p * 0.86;
      this.vorpalBeamMesh.scale.set(p, p, 1);
      if (this.vorpalBeamTimer <= 0) this.vorpalBeamMesh.visible = false;
    }

    // Flying 3D Crescent Slash Waves
    for (let i = this.crescentWaves.length - 1; i >= 0; i--) {
      const w = this.crescentWaves[i];
      w.age += dt;
      if (w.age >= w.life) {
        this.scene.remove(w.mesh);
        w.mat.dispose();
        this.crescentWaves.splice(i, 1);
        continue;
      }
      w.mesh.position.addScaledVector(w.vel, dt);
      w.mesh.scale.addScalar(w.growSpeed * dt);
      w.mat.uniforms.uOpacity.value = Math.pow(1 - w.age / w.life, 1.3) * 0.95;
    }

    for (const a of this.afterimages) {
      if (!a.mesh.visible) continue;
      a.age += dt;
      a.mesh.visible = a.age < a.life;
      a.mesh.material.opacity = 0.29 * (1 - a.age / a.life);
    }
    let live = false;
    const pose = this.sparkPose;
    for (let i = 0; i < this.sparkPool.length; i++) {
      const s = this.sparkPool[i];
      s.life = Math.max(0, s.life - dt);
      if (s.life > 0) {
        live = true;
        pose.position.copy(s.pos.addScaledVector(s.vel, dt));
        s.vel.y -= dt * 14;
        pose.quaternion.setFromUnitVectors(
          UP,
          this.ghostVertex.copy(s.vel).normalize(),
        );
        pose.scale.set(s.life * 0.095, s.life * 1.12, s.life * 0.095);
      } else pose.scale.setScalar(0);
      pose.updateMatrix();
      this.sparkMesh.setMatrixAt(i, pose.matrix);
    }
    this.sparkMesh.visible = live;
    if (live) this.sparkMesh.instanceMatrix.needsUpdate = true;
    if (this.cracks.visible) {
      this.crackTime -= dt;
      this.cracks.material.opacity = smooth(0, 0.48, this.crackTime) * 0.88;
      this.cracks.visible = this.crackTime > 0;
    }

    // Polygon Shatter Shards
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i];
      s.age += dt;
      if (s.age >= s.life) {
        this.shards.splice(i, 1);
        continue;
      }
      s.mesh.position.addScaledVector(s.vel, dt);
      s.vel.y += 1.5 * dt;
      s.vel.multiplyScalar(Math.exp(-dt * 1.8));
      s.mesh.rotation.x += s.rotVel.x * dt;
      s.mesh.rotation.y += s.rotVel.y * dt;
      s.mesh.rotation.z += s.rotVel.z * dt;
      s.mesh.scale.multiplyScalar(
        Math.exp(-dt * (0.55 + 6 * smooth(0.48, 1, s.age / s.life))),
      );
    }
    this.shardBatch.count = Math.min(
      this.shards.length,
      this.shardBatch.instanceMatrix.count,
    );
    for (let i = 0; i < this.shardBatch.count; i++) {
      const s = this.shards[i];
      s.mesh.updateMatrix();
      this.shardBatch.setMatrixAt(i, s.mesh.matrix);
      this.shardBatch.setColorAt(i, this.sparkColor.setHex(s.color));
    }
    this.shardBatch.visible = this.shardBatch.count > 0;
    if (this.shardBatch.visible) {
      this.shardBatch.instanceMatrix.needsUpdate = true;
      this.shardBatch.instanceColor!.needsUpdate = true;
    }

    // Ground Shock Rings
    for (let i = this.shockRings.length - 1; i >= 0; i--) {
      const r = this.shockRings[i];
      r.age += dt;
      if (r.age >= r.life) {
        this.scene.remove(r.mesh);
        r.mesh.geometry.dispose();
        r.mat.dispose();
        this.shockRings.splice(i, 1);
        continue;
      }
      const p = r.age / r.life;
      const ease = 1 - Math.pow(1 - p, 3);
      r.mesh.scale.setScalar(
        THREE.MathUtils.lerp(r.startScale, r.endScale, ease),
      );
      r.mat.opacity = (1 - p) * 0.8;
    }

    // 3D Cross-Star Hit Impact Flares
    for (let i = this.hitFlares.length - 1; i >= 0; i--) {
      const f = this.hitFlares[i];
      f.age += dt;
      if (f.age >= f.life) {
        this.scene.remove(f.mesh);
        f.mat.dispose();
        this.hitFlares.splice(i, 1);
        continue;
      }
      const p = f.age / f.life;
      f.mesh.quaternion.copy(this.camera.quaternion);
      f.mesh.scale.setScalar(f.maxScale * (0.38 + Math.sin(p * Math.PI) * 0.85));
      f.mat.uniforms.uOpacity.value = Math.pow(1 - p, 1.35);
    }

    // Phase 2 Boss Demon Sword-Beam Crescent Projectiles
    for (let i = this.bossWaves.length - 1; i >= 0; i--) {
      const bw = this.bossWaves[i];
      bw.age += dt;
      bw.pos.addScaledVector(bw.vel, dt);
      bw.mesh.position.copy(bw.pos);
      bw.mesh.scale.addScalar(dt * 0.75);
      bw.mat.uniforms.uOpacity.value = Math.max(0, 1 - bw.age / bw.life);

      const hitDist = Math.hypot(
        bw.pos.x - this.playerPos.x,
        bw.pos.z - this.playerPos.z,
      );
      if (hitDist <= 1.75 && this.phase === "combat") {
        if (this.parryWindowTimer > 0) {
          // X-Guard Parry shatters the Demon Wave!
          this.parryPoseTimer = 0.36;
          this.parryShieldTimer = 0.42;
          this.parryShieldMesh.visible = true;
          this.impactPulse = 0.78;
          this.playerSp = Math.min(this.playerMaxSp, this.playerSp + 28);
          this.overdriveGauge = Math.min(100, this.overdriveGauge + 26);
          this.onSfx?.({ type: "parry" });
          this._spawnShockRing(this.playerPos, 0xeaca32, 0.35, 3.2, 0.4);
          this._spawnHitFlare(this.playerPos, 1.25, 0xffdf6b, 2.2);
          this._pushFloatingText(
            this.playerPos,
            2.05,
            "WAVE PARRIED!",
            "parry",
          );
        } else if (this.invulnTimer <= 0) {
          this.playerHp = Math.max(0, this.playerHp - bw.damage);
          this.recoil = 0.22;
          this.invulnTimer = 0.55;
          this.cameraShake = 0.32;
          this._sparks(this.playerPos, 1.16, 0xff2e63);
          this.onSfx?.({ type: "playerHit" });
          this._pushFloatingText(
            this.playerPos,
            1.95,
            `-${bw.damage}`,
            "player",
          );
          if (this.playerHp <= 0) {
            this.phase = "defeated";
            this._setBanner(
              "HP DEPLETED // 神经同步中断",
              "HP DEPLETED // LINK INTERRUPTED",
              "点击「重新挑战本层」或按 R 键重返第 74 层战场",
              "CLICK RETRY RAID OR PRESS [R] TO RE-ENGAGE FLOOR 74",
              999,
            );
          }
        }
        this.scene.remove(bw.mesh);
        bw.mat.dispose();
        this.bossWaves.splice(i, 1);
        continue;
      }

      if (bw.age >= bw.life || Math.hypot(bw.pos.x, bw.pos.z) > ARENA_RADIUS + 2) {
        this.scene.remove(bw.mesh);
        bw.mat.dispose();
        this.bossWaves.splice(i, 1);
      }
    }

    // Floating Damage Projections
    for (let i = this.floatingDamages.length - 1; i >= 0; i--) {
      const d = this.floatingDamages[i];
      d.age += dt;
      d.worldPos.y += dt * 1.3;
      if (d.age >= d.life) {
        this.floatingDamages.splice(i, 1);
      }
    }
  }

  private _updateEnemies(time: number, dt: number): void {
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.hp <= 0) continue;

      e.pos.addScaledVector(e.vel, dt);
      e.vel.multiplyScalar(Math.exp(-dt * 8.5));

      for (let j = i + 1; j < this.enemies.length; j++) {
        const o = this.enemies[j];
        const dx = e.pos.x - o.pos.x;
        const dz = e.pos.z - o.pos.z;
        const minSep = e.radius + o.radius + 0.38;
        const d = Math.hypot(dx, dz);
        if (d > 0.001 && d < minSep) {
          const push = (minSep - d) * 0.5;
          e.pos.x += (dx / d) * push;
          e.pos.z += (dz / d) * push;
          o.pos.x -= (dx / d) * push;
          o.pos.z -= (dz / d) * push;
        }
      }
      this._clampToArena(e.pos, e.radius);

      const toPlayerX = this.playerPos.x - e.pos.x;
      const toPlayerZ = this.playerPos.z - e.pos.z;
      const distToPlayer = Math.hypot(toPlayerX, toPlayerZ);

      // Cel-Shader Hit Flash
      if (e.hitFlash > 0) {
        e.hitFlash = Math.max(0, e.hitFlash - dt * 5.8);
      }
      const flashVal =
        e.hitFlash > 0
          ? e.hitFlash
          : e.state === "stagger"
            ? 0.22 + Math.sin(time * 16) * 0.12
            : 0;
      for (const cm of e.celMats) {
        cm.uniforms.uFlash.value = flashVal;
      }

      if (e.enrageMats) {
        const pulse = 0.92 + Math.sin(time * (e.enraged ? 9.5 : 4.2)) * 0.16;
        for (const em of e.enrageMats) {
          em.uniforms.uPulse.value = pulse;
        }
      }
      if (e.tailGroup) {
        e.tailGroup.rotation.y = Math.sin(time * 3.2 + e.animSeed) * 0.35;
      }

      if (e.state === "stagger") {
        // Kneeling Stagger Pose!
        e.stateTimer -= dt;
        e.torso.rotation.x = 0.38;
        if (!e.costume) e.headGroup.rotation.x = 0.35;
        e.rightArm.rotation.set(0.32, -0.18, 0.25);
        e.rightForearm.rotation.x = -0.45;
        e.rightLeg.rotation.x = -0.55;
        e.leftLeg.rotation.x = 0.45;
        e.root.position.y = e.isBoss ? -0.32 : -0.18;
        if (e.stateTimer <= 0) {
          e.state = "chase";
          e.torso.rotation.set(0, 0, 0);
          if (!e.costume) e.headGroup.rotation.set(0, 0, 0);
          e.root.position.y = 0;
          e.attackCooldown = 0.55;
        }
      } else if (e.state === "chase") {
        e.root.position.y = 0;
        e.attackCooldown = Math.max(0, e.attackCooldown - dt);
        if (distToPlayer > 0.05) {
          e.yaw = Math.atan2(toPlayerX, toPlayerZ);
        }
        // Phase 2 Enraged Gleam Eyes can unleash a ranged Demon Sword Wave from mid-distance!
        if (
          e.isBoss &&
          e.enraged &&
          e.attackCooldown <= 0 &&
          this.phase === "combat" &&
          distToPlayer > e.attackRange * 0.95 &&
          distToPlayer < 11.5 &&
          Math.random() < 0.5
        ) {
          e.state = "windup";
          e.attackPattern = "wave";
          e.stateTimer = 0.72;
          e.telegraphOuter.visible = true;
          e.telegraphInner.visible = true;
          e.telegraphInner.scale.setScalar(1.32);
          e.telegraphMat.opacity = 0.32;
        } else if (distToPlayer > e.attackRange * 0.84) {
          e.pos.x += Math.sin(e.yaw) * e.speed * dt;
          e.pos.z += Math.cos(e.yaw) * e.speed * dt;
          const step = Math.sin(time * 8.5 + e.animSeed);
          e.rightLeg.rotation.x = step * 0.48;
          e.leftLeg.rotation.x = -step * 0.48;
          e.torso.rotation.x =
            (e.isBoss ? 0.04 : 0.046) + Math.abs(step) * 0.029;
          e.rightArm.rotation.set(
            (e.isBoss ? -0.62 : -0.35) - step * (e.isBoss ? 0.13 : 0.22),
            e.isBoss ? -0.24 : 0,
            e.isBoss ? 0.38 : 0,
          );
          e.rightForearm.rotation.x = e.isBoss ? -0.58 : -0.45;
          if (e.isBoss) e.leftArm.rotation.set(-0.32 + step * 0.14, 0.18, -0.26);
          if (e.jawGroup) e.jawGroup.rotation.x = 0.08;
        } else if (e.attackCooldown > 0 || this.phase !== "combat") {
          const settle = 1 - Math.exp(-dt * 10);
          e.leftLeg.rotation.x += (-0.085 - e.leftLeg.rotation.x) * settle;
          e.rightLeg.rotation.x += (0.085 - e.rightLeg.rotation.x) * settle;
          e.torso.rotation.x +=
            (0.014 * Math.sin(time * 2.8 + e.animSeed) - e.torso.rotation.x) *
            settle;
          e.rightArm.rotation.x +=
            ((e.isBoss ? -0.58 : -0.33) - e.rightArm.rotation.x) * settle;
          e.rightArm.rotation.y +=
            ((e.isBoss ? -0.22 : 0) - e.rightArm.rotation.y) * settle;
          e.rightArm.rotation.z +=
            ((e.isBoss ? 0.36 : 0) - e.rightArm.rotation.z) * settle;
          e.rightForearm.rotation.x +=
            ((e.isBoss ? -0.56 : -0.45) - e.rightForearm.rotation.x) * settle;
        } else {
          e.state = "windup";
          e.stateTimer = e.windupDuration;
          e.telegraphOuter.visible = true;
          e.telegraphInner.visible = true;
          e.telegraphInner.scale.setScalar(1.32);
          e.telegraphMat.opacity = 0.28;
          if (e.isBoss) {
            const roll = Math.random();
            e.attackPattern =
              e.enraged && roll < 0.28
                ? "wave"
                : roll < 0.62
                  ? "cleave"
                  : "slam";
          }
        }
      } else if (e.state === "windup") {
        e.stateTimer -= dt;
        const p = 1 - Math.max(0, e.stateTimer) / e.windupDuration;
        e.telegraphInner.scale.setScalar(1.32 - p * 0.32);
        e.telegraphMat.opacity = 0.28 + p * 0.52;

        // Dramatic Full-Body Windup Animation (Zanbato angled visibly diagonally so blade is never hidden!)
        e.rightLeg.rotation.x = -0.25 * p;
        e.leftLeg.rotation.x = 0.28 * p;
        if (e.jawGroup) e.jawGroup.rotation.x = 0.52 * p;
        if (e.attackPattern === "slam") {
          e.torso.rotation.x = -0.22 * p;
          e.torso.rotation.y = -0.28 * p;
          e.rightArm.rotation.set(-1.72 * p, -0.42 * p, 0.44 * p);
          e.rightForearm.rotation.x = -0.28 * p;
          e.leftArm.rotation.set(-1.35 * p, 0.25 * p, -0.38 * p);
        } else {
          e.torso.rotation.y = -0.82 * p;
          e.rightArm.rotation.set(-1.25 * p, -0.62 * p, 0.65 * p);
          e.rightForearm.rotation.x = -0.42 * p;
        }

        if (e.stateTimer <= 0) {
          e.telegraphOuter.visible = false;
          e.telegraphInner.visible = false;
          e.state = "strike";
          e.stateTimer = 0.22;
        }
      } else if (e.state === "strike") {
        // Explosive Swing Follow-Through Pose!
        e.stateTimer -= dt;
        const sp = smooth(0.06, 0.88, 1 - Math.max(0, e.stateTimer) / 0.22);
        if (e.jawGroup) e.jawGroup.rotation.x = 0.15;
        const impactAt = e.attackPattern === "slam" ? 0.067 : 0.11;
        if (e.stateTimer <= impactAt && e.stateTimer + dt > impactAt) {
          if (e.attackPattern === "wave") {
            this._spawnBossWave(e);
            this.onSfx?.({ type: "slash", step: 3, heavy: true });
          } else {
            this._resolveEnemyStrike(e, distToPlayer);
          }
          if (e.hp <= 0 || e.stateTimer > 0.22) continue;
        }
        if (e.attackPattern === "slam") {
          e.torso.rotation.x = THREE.MathUtils.lerp(-0.22, 0.42, sp);
          e.torso.rotation.y = THREE.MathUtils.lerp(-0.28, 0.12, sp);
          e.rightArm.rotation.set(
            THREE.MathUtils.lerp(-1.72, 0.68, sp),
            -0.25 * sp,
            THREE.MathUtils.lerp(0.44, -0.18, sp),
          );
          e.rightForearm.rotation.x = THREE.MathUtils.lerp(-0.28, 0.22, sp);
          e.leftArm.rotation.x = THREE.MathUtils.lerp(-1.35, 0.32, sp);
        } else {
          e.torso.rotation.y = THREE.MathUtils.lerp(-0.82, 0.88, sp);
          e.rightArm.rotation.set(
            THREE.MathUtils.lerp(-1.25, -0.55, sp),
            THREE.MathUtils.lerp(-0.62, 0.96, sp),
            THREE.MathUtils.lerp(0.65, -0.45, sp),
          );
          e.rightForearm.rotation.x = -0.12;
        }
        if (e.stateTimer <= 0) {
          e.state = "recover";
          e.stateTimer = e.isBoss ? 0.65 : 0.78;
        }
      } else if (e.state === "recover") {
        e.stateTimer -= dt;
        e.rightArm.rotation.y *= Math.exp(-dt * 11);
        e.rightArm.rotation.z *= Math.exp(-dt * 11);
        e.rightForearm.rotation.x +=
          (-0.45 - e.rightForearm.rotation.x) * (1 - Math.exp(-dt * 10));
        e.torso.rotation.y *= Math.exp(-dt * 8);
        e.torso.rotation.x *= Math.exp(-dt * 8);
        e.rightArm.rotation.x = THREE.MathUtils.lerp(
          e.rightArm.rotation.x,
          -0.35,
          1 - Math.exp(-dt * 8),
        );
        if (e.stateTimer <= 0) {
          e.state = "chase";
          e.attackCooldown = e.isBoss ? 0.72 : 1.05;
        }
      }

      const recoil = Math.sin(e.hitFlash * Math.PI);
      e.root.rotation.x = -recoil * (e.isBoss ? 0.061 : 0.16);
      e.root.rotation.z = recoil * Math.sin(e.animSeed) * 0.083;
      if (e.isBoss) {
        const load =
          e.state === "windup"
            ? smooth(0, 0.72, 1 - e.stateTimer / e.windupDuration)
            : 0;
        if (e.state === "windup") {
          e.headGroup.rotation.x = -load * 0.24;
          e.leftArm.rotation.z = -load * 0.63;
          e.root.position.y = -load * 0.126;
        } else if (e.state !== "stagger") {
          e.headGroup.rotation.x *= Math.exp(-dt * 14);
          e.leftArm.rotation.z *= Math.exp(-dt * 12);
          if (e.state !== "strike") e.leftArm.rotation.x *= Math.exp(-dt * 9);
          e.root.position.y *= Math.exp(-dt * 15);
        }
      }
      e.root.position.x = e.pos.x;
      e.root.position.z = e.pos.z;
      e.root.rotation.y = e.yaw;
      e.costume?.update(
        dt,
        e.state === "chase" && distToPlayer > e.attackRange * 0.84,
        flashVal,
      );
    }
  }

  private _resolveEnemyStrike(enemy: EnemyEntity, distToPlayer: number): void {
    this._spawnShockRing(
      enemy.pos,
      0xdc243e,
      0.4,
      enemy.attackRange * 1.06,
      0.32,
    );
    if (enemy.isBoss) {
      this._fracture(enemy.pos, enemy.yaw, 1.64);
      this._sparks(
        this._tmpVecC.set(
          enemy.pos.x + Math.sin(enemy.yaw) * 2.66,
          0,
          enemy.pos.z + Math.cos(enemy.yaw) * 2.66,
        ),
        0.15,
        0xff673d,
      );
      this.cameraShake = 0.33;
      this.onSfx?.({ type: "slam" });
    }
    if (enemy.attackPattern === "charge") {
      enemy.vel.x += Math.sin(enemy.yaw) * 9.5;
      enemy.vel.z += Math.cos(enemy.yaw) * 9.5;
    }

    if (distToPlayer > enemy.attackRange + 0.45) return;

    if (this.parryWindowTimer > 0) {
      this._triggerParryCounter(enemy);
      return;
    }
    if (this.invulnTimer > 0) return;

    this.playerHp = Math.max(0, this.playerHp - enemy.attackDamage);
    this.recoil = 0.24;
    this.hitStopTimer = 0.055;
    this.attackAnimTimer = 0;
    this.activeSkillIdx = -1;
    this.queuedSlash = false;
    this._sparks(this.playerPos, 1.16, 0xff8142);
    this.invulnTimer = 0.55;
    this.cameraShake = 0.34;
    this.onSfx?.({ type: "playerHit" });
    this._pushFloatingText(
      this.playerPos,
      1.95,
      `-${enemy.attackDamage}`,
      "player",
    );

    if (this.playerHp <= 0) {
      this.phase = "defeated";
      this._setBanner(
        "HP DEPLETED // 神经同步中断",
        "HP DEPLETED // LINK INTERRUPTED",
        "点击「重新挑战本层」或按 R 键重返第 74 层战场",
        "CLICK RETRY RAID OR PRESS [R] TO RE-ENGAGE FLOOR 74",
        999,
      );
    }
  }

  // The chase camera may leave the ring at wide zoom or in portrait.
  // Cut only foreground masonry, keeping nearby blades and enemies intact.
  private _frameArena() {
    this.camera.updateMatrixWorld(true);
    const view = this.camera.matrixWorldInverse;
    const playerDepth = -this._tmpVecA.copy(this.playerPos).applyMatrix4(view)
      .z;
    this.arcadeDepth.value = Math.max(0.2, playerDepth - 0.9);
    const gateDepth = -this._tmpVecA.copy(this.gate.position).applyMatrix4(view)
      .z;
    this.gate.visible = gateDepth > this.arcadeDepth.value;
  }

  private _updateCamera(
    orbit: number,
    tilt: number,
    softPointer: { x: number; y: number },
  ): void {
    if (this.inspect) {
      // Allow interactive user drag orbit (360-degree character turntable!) while M menu is open
      const a =
        this.playerYaw +
        0.19 +
        orbit * 2.6 +
        Math.sin(this.inspectionYaw) * 0.26;
      const narrow = this.width <= 700 && this.height > 560;
      const f = smooth(0, 1, this.inspectBlend);
      const d = THREE.MathUtils.lerp(
        narrow ? 4.38 : 3.35,
        narrow ? 1.48 : 1.06,
        f,
      );
      const offset = narrow
        ? 0
        : Math.min(0.23, 0.21 * this.camera.aspect) * d;
      this.camera.position.set(
        this.playerPos.x + Math.sin(a) * d,
        1.49 + 0.24 * f + tilt * 0.08,
        this.playerPos.z + Math.cos(a) * d,
      );
      this.camera.lookAt(
        this.playerPos.x + Math.cos(a) * offset,
        THREE.MathUtils.lerp(narrow ? 0.52 : 1.04, narrow ? 1.395 : 1.57, f),
        this.playerPos.z - Math.sin(a) * offset,
      );

      this._frameArena();
      return;
    }
    const slot = this.activeSkillIdx;
    const t = 1 - this.attackAnimTimer / this.attackAnimDuration;
    const envelope = this.reduced || slot < 0 ? 0 : Math.sin(t * Math.PI);
    const orbitCut =
      slot === 3
        ? -0.41 * Math.sin(t * 5.2)
        : slot === 2
          ? 0.33
          : slot === 1
            ? -0.29
            : 0.14;
    const locked =
      this.enemies.find((e) => e.isBoss && e.hp > 0) ||
      this.enemies.find((e) => e.id === this.lockedEnemyId);
    const portrait = this.camera.aspect < 0.9;
    const boss = !!locked?.isBoss;
    this.bossCamBlend += ((boss ? 1 : 0) - this.bossCamBlend) * 0.09;
    const targetFov =
      46 +
      this.bossCamBlend * 2.2 -
      this.walkProgress * 2.8 +
      (this.reduced ? 0 : this.cameraFovPunch) -
      envelope * (slot === 3 ? 3.5 : 1.4);
    if (Math.abs(this.camera.fov - targetFov) > 0.04) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }
    const margin =
      portrait && boss ? Math.min(5.1, 1.65 / this.camera.aspect) : 0;
    const camDist =
      (portrait ? 10.6 : 8.9) -
      3.6 * this.walkProgress +
      this.bossCamBlend * 2.35 +
      margin;
    const camHeight =
      3.56 +
      this.bossCamBlend * 0.64 -
      1.38 * this.walkProgress +
      tilt * 0.23 -
      envelope * 0.39;
    const azimuth =
      orbit * 1.85 +
      softPointer.x * 0.058 -
      0.244 +
      envelope * orbitCut * (portrait ? 0.48 : 1);
    const shake = this.reduced ? 0 : this.cameraShake;
    const x = Math.sin(azimuth),
      z = Math.cos(azimuth);
    const dx = (locked?.pos.x ?? this.playerPos.x) - this.playerPos.x;
    const dz = (locked?.pos.z ?? this.playerPos.z) - this.playerPos.z;
    const lead = Math.min(
      portrait && boss ? 0.56 : 0.42,
      (portrait ? (boss ? 2.55 : 1.16) : 1.5 + this.bossCamBlend * 0.55) /
        Math.max(0.1, Math.hypot(dx, dz)),
    );
    const focusX = this.playerPos.x + dx * lead;
    const focusZ = this.playerPos.z + dz * lead;
    this.camera.position.set(
      focusX + x * camDist + shake * (Math.random() - 0.5) * 0.24,
      camHeight + shake * (Math.random() - 0.5) * 0.19,
      focusZ + z * camDist,
    );
    this.camera.lookAt(
      focusX,
      1.12 +
        this.bossCamBlend * (portrait ? 0.68 : 0.52) -
        softPointer.y * 0.09,
      focusZ,
    );
    this._frameArena();
  }

  getGameSnapshot(): SaoGameSnapshot {
    let targetEnemy: SaoGameSnapshot["targetEnemy"] = null;
    const boss = this.enemies.find((e) => e.isBoss && e.hp > 0);
    const locked =
      boss ||
      this.enemies.find((e) => e.id === this.lockedEnemyId && e.hp > 0) ||
      this.enemies[0];

    if (locked) {
      this._tmpVecA
        .set(locked.pos.x, locked.chestHeight, locked.pos.z)
        .project(this.camera);
      const onScreen =
        this._tmpVecA.z < 1 &&
        Math.abs(this._tmpVecA.x) < 0.94 &&
        Math.abs(this._tmpVecA.y) < 0.92;
      targetEnemy = {
        nameZh: locked.nameZh,
        nameEn: locked.nameEn,
        hp: Math.ceil(locked.hp),
        maxHp: locked.maxHp,
        bars: locked.bars,
        isBoss: locked.isBoss,
        enraged: locked.enraged,
        staggered: locked.state === "stagger",
        screenX: this._tmpVecA.x * 0.5 + 0.5,
        screenY: -this._tmpVecA.y * 0.5 + 0.5,
        onScreen,
      };
    }

    const damages: FloatingDamageProjection[] = [];
    for (const d of this.floatingDamages) {
      this._tmpVecA.copy(d.worldPos).project(this.camera);
      if (this._tmpVecA.z < 1) {
        damages.push({
          id: d.id,
          x: this._tmpVecA.x * 0.5 + 0.5,
          y: -this._tmpVecA.y * 0.5 + 0.5,
          value: d.value,
          kind: d.kind,
          alpha: Math.max(0, 1 - d.age / d.life),
        });
      }
    }

    const baseAtk = Math.round(
      (780 + (this.playerLevel - 78) * 35) *
        (1 + this.weaponLevel * 0.16) *
        (this.overdriveTimer > 0 ? 1.35 : 1),
    );

    return {
      floor: this.floorNumber,
      wave: this.waveNumber,
      maxWaves: this.maxWaves,
      playerLevel: this.playerLevel,
      playerHp: Math.ceil(this.playerHp),
      playerMaxHp: this.playerMaxHp,
      playerSp: Math.floor(this.playerSp),
      playerMaxSp: this.playerMaxSp,
      playerAtk: baseAtk,
      weaponLevel: this.weaponLevel,
      temperCost: this.getTemperCost(),
      healCrystals: this.healCrystals,
      maxHealCrystals: this.maxHealCrystals,
      crystalCost: this.getCrystalCost(),
      overdrive: Math.floor(
        this.overdriveTimer > 0
          ? (this.overdriveTimer / 9.0) * 100
          : this.overdriveGauge,
      ),
      overdriveActive: this.overdriveTimer > 0,
      combo: this.comboCount,
      comboTimer: this.comboTimer,
      scoreCol: this.scoreCol,
      scoreExp: this.scoreExp,
      skillCooldowns: [...this.skillCooldowns] as [
        number,
        number,
        number,
        number,
      ],
      skillMaxCooldowns: SKILL_COOLDOWNS,
      skillSpCosts: SKILL_SP_COSTS,
      dodgeCooldown: this.dodgeCooldown,
      activeSkillName:
        this.skillBannerIdx >= 0 ? SKILL_NAMES[this.skillBannerIdx] : null,
      targetEnemy,
      phase: this.phase,
      banner: this.banner,
      damages,
    };
  }

  render(renderer: THREE.WebGLRenderer): void {
    this.syncAvatar();
    const prevShadow = renderer.shadowMap.enabled;
    const prevShadowType = renderer.shadowMap.type;
    const prevTone = renderer.toneMapping;
    const prevExposure = renderer.toneMappingExposure;

    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.toneMappingExposure = 1.0;

    this.composer.render(
      renderer,
      this.scene,
      this.camera,
      this.reduced ? 0 : this.impactPulse,
      this.overdriveTimer > 0 ? 1 : 0,
    );

    renderer.shadowMap.enabled = prevShadow;
    renderer.shadowMap.type = prevShadowType;
    renderer.toneMapping = prevTone;
    renderer.toneMappingExposure = prevExposure;
  }

  dispose(): void {
    this.avatarDisposed = true;
    this.enemyFiles.clear();
    if (this.avatar) this.releaseAvatar(this.avatar);
    this.avatar = undefined;
    this.avatarLinks.length = this.expressions.length = 0;
    if (typeof window !== "undefined" && this.keyboardBound) {
      if (this._onKeyDown)
        window.removeEventListener("keydown", this._onKeyDown);
      if (this._onKeyUp) window.removeEventListener("keyup", this._onKeyUp);
      if (this._onBlur) window.removeEventListener("blur", this._onBlur);
      this.keyboardBound = false;
    }
    this._clearEnemies();
    this.composer.dispose();
    this.trailRight.dispose();
    this.trailLeft.dispose();
    this.shardBatch.dispose();
    (this.cloudRingGroup.children[0] as THREE.InstancedMesh).dispose();
    this.cloudMat?.dispose();
    this.sunBeamMat?.dispose();
    this.crescentGeo.dispose();
    this.hitFlareGeo.dispose();
    this.arenaTex?.dispose();
    this.portraitMap?.dispose();

    for (const w of this.crescentWaves) w.mat.dispose();
    this.crescentWaves.length = 0;
    for (const f of this.hitFlares) {
      this.scene.remove(f.mesh);
      f.mat.dispose();
    }
    this.hitFlares.length = 0;
    for (const bw of this.bossWaves) {
      this.scene.remove(bw.mesh);
      bw.mat.dispose();
    }
    this.bossWaves.length = 0;
    for (const sm of this.swordEdgeMats) sm.dispose();
    this.swordEdgeMats.length = 0;

    this.sunLight.shadow.dispose();
    this.sparkMesh.dispose();
    this.afterimages.length = 0;

    this.shards.length = 0;

    for (const r of this.shockRings) {
      r.mesh.geometry.dispose();
      r.mat.dispose();
    }
    this.shockRings.length = 0;

    const sharedMats = new Set<THREE.Material>([
      ...Array.from(sharedOutlineCache.values()),
      ...(sharedContactShadowMat ? [sharedContactShadowMat] : []),
    ]);
    this.scene.traverse((o) => {
      if (
        o instanceof THREE.Mesh ||
        o instanceof THREE.LineSegments ||
        o instanceof THREE.Points
      ) {
        o.geometry.dispose();
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (!sharedMats.has(m)) {
            m.dispose();
          }
        }
      }
    });
  }
}
