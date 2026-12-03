import * as THREE from "three";
import { cloudPalaceVistas } from "./celestial-content";
import { smooth } from "./motion";

/**
 * Full-bleed 100vw x 100vh WebGL 3D Depth-Parallax & Atmospheric Shader Stage
 * for the Qiguang-inspired Cloud Palace ("太虚云宫").
 */
export class CloudPalaceStage {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(34, 16 / 9, 0.1, 50);
  geometry = new THREE.PlaneGeometry(16, 9, 240, 135);
  material: THREE.ShaderMaterial;
  mesh: THREE.Mesh;
  loader = new THREE.TextureLoader();
  colorTextures: THREE.Texture[] = [];
  depthTextures: THREE.Texture[] = [];
  loaded = false;
  loadingStarted = false;

  currentIndex = 0;
  targetIndex = 0;
  transition = 0; // 0 = settled on currentIndex, 0..1 morphing to targetIndex

  constructor(private onLoaded?: () => void) {
    this.camera.position.set(0, 0, 14.2);

    const placeholder = new THREE.DataTexture(
      new Uint8Array([225, 232, 238, 255]),
      1,
      1,
    );
    placeholder.needsUpdate = true;
    const flatDepth = new THREE.DataTexture(
      new Uint8Array([64, 64, 64, 255]),
      1,
      1,
    );
    flatDepth.needsUpdate = true;
    this.colorTextures = [placeholder, placeholder, placeholder];
    this.depthTextures = [flatDepth, flatDepth, flatDepth];

    this.material = new THREE.ShaderMaterial({
      depthTest: true,
      depthWrite: true,
      uniforms: {
        tColorA: { value: placeholder },
        tDepthA: { value: flatDepth },
        tColorB: { value: placeholder },
        tDepthB: { value: flatDepth },
        uMix: { value: 0 },
        uSceneA: { value: 0 },
        uSceneB: { value: 0 },
        uTime: { value: 0 },
        uPointer: { value: new THREE.Vector2(0, 0) },
        uFocusX: { value: 0.5 },
        uViewportAspect: { value: 16 / 9 },
        uEnterVeil: { value: 0 },
      },
      vertexShader: `
        uniform sampler2D tDepthA;
        uniform sampler2D tDepthB;
        uniform float uMix;
        uniform float uTime;
        varying vec2 vUv;
        varying float vDepth;
        void main() {
          vUv = uv;
          float dA = texture2D(tDepthA, uv).r;
          float dB = texture2D(tDepthB, uv).r;
          float d = mix(dA, dB, uMix);
          vDepth = d;
          vec3 p = position;
          // True 3D spatial relief displacement toward camera
          float zShift = (d - 0.35) * 1.65;
          // Compensate perspective scale so foreground edges never clip or distort at rest
          float perspScale = 1.0 - zShift / 14.2;
          p.xy *= perspScale;
          p.z += zShift;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        varying float vDepth;
        uniform sampler2D tColorA;
        uniform sampler2D tDepthA;
        uniform sampler2D tColorB;
        uniform sampler2D tDepthB;
        uniform float uMix;
        uniform float uSceneA;
        uniform float uSceneB;
        uniform float uTime;
        uniform vec2 uPointer;
        uniform float uEnterVeil;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + 1.0), f.x),
            f.y
          );
        }
        float fbm(vec2 p) {
          float v = 0.0, a = 0.5;
          mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p = rot * p * 2.02 + vec2(13.1, 7.7);
            a *= 0.5;
          }
          return v;
        }

        // Falling & wind-whipped snow layer for Vista II (苍檐听雪)
        float snowLayer(vec2 uv, float scale, float speed, float seed) {
          vec2 wind = vec2(-uTime * speed * 1.45, uTime * speed * 0.62);
          vec2 p = uv * vec2(scale * 1.77, scale) + wind + seed * 17.3;
          vec2 id = floor(p);
          vec2 f = fract(p) - 0.5;
          float rnd = hash(id);
          if (rnd < 0.62) return 0.0;
          vec2 jitter = (vec2(hash(id + 3.1), hash(id + 9.7)) - 0.5) * 0.65;
          float d = length(f - jitter);
          float r = 0.04 + 0.06 * hash(id + 5.4);
          return smoothstep(r, r * 0.15, d) * (0.45 + 0.55 * rnd);
        }

        vec3 renderVista(sampler2D tCol, sampler2D tDep, float sceneId, vec2 baseUv) {
          float d = texture2D(tDep, baseUv).r;
          // Fine micro-parallax offset driven by cursor & breathing
          vec2 microParallax = uPointer * (d - 0.35) * vec2(0.014, 0.009);
          vec2 uv = clamp(baseUv - microParallax, vec2(0.002), vec2(0.998));

          // Vista 0 (玉柱临渊): subtle water-mirror promenade ripple & cloud-sea drift
          if (sceneId < 0.5) {
            if (uv.y < 0.162) {
              float wave = sin(uv.y * 210.0 - uTime * 2.2 + uv.x * 18.0) * 0.0014 * (1.0 - uv.y / 0.162);
              uv.x = clamp(uv.x + wave, 0.002, 0.998);
            }
          }
          // Vista 2 (天门瞻龙): subtle cascading waterfall shimmer on right floating cliffs
          if (sceneId > 1.5 && uv.x > 0.70 && uv.y > 0.24 && uv.y < 0.76) {
            float cascadeMask = smoothstep(0.70, 0.76, uv.x) * smoothstep(0.24, 0.34, uv.y) * smoothstep(0.76, 0.60, uv.y);
            float fall = fbm(vec2(uv.x * 48.0, uv.y * 16.0 + uTime * 1.65));
            uv.y = clamp(uv.y + (fall - 0.5) * 0.003 * cascadeMask, 0.002, 0.998);
          }

          vec3 col = texture2D(tCol, uv).rgb;

          if (sceneId < 0.5) {
            // Vista 0: Flowing silk mist across the right cloud horizon & warm raking pillar light
            float cloudZone = smoothstep(0.38, 0.65, uv.x) * smoothstep(0.14, 0.24, uv.y) * smoothstep(0.50, 0.34, uv.y);
            float drift = fbm(vec2(uv.x * 5.5 - uTime * 0.055, uv.y * 12.0 + uTime * 0.015));
            col = mix(col, vec3(0.97, 0.975, 0.985), cloudZone * smoothstep(0.38, 0.82, drift) * 0.22);
            // Warm morning sunbeam breathing across the carved white-jade pillars
            float sunRay = smoothstep(0.55, 0.0, uv.x) * smoothstep(0.15, 0.95, uv.y) * (0.5 + 0.5 * sin(uTime * 0.55));
            col += vec3(0.032, 0.022, 0.010) * sunRay;
          } else if (sceneId < 1.5) {
            // Vista 1 (苍檐听雪): Wind-whipped snow particles & eave blizzard plumes
            float s1 = snowLayer(uv, 26.0, 0.32, 1.0);
            float s2 = snowLayer(uv, 46.0, 0.21, 2.0) * 0.65;
            float s3 = snowLayer(uv, 78.0, 0.14, 3.0) * 0.4;
            float mistFlow = fbm(vec2(uv.x * 4.5 + uTime * 0.16, uv.y * 5.2 - uTime * 0.07));
            float snowPlume = smoothstep(0.45, 0.12, uv.y) * smoothstep(0.32, 0.78, mistFlow) * 0.24;
            col = mix(col, vec3(0.91, 0.95, 0.98), clamp((s1 + s2 + s3) * 0.58 + snowPlume, 0.0, 0.65));
          } else {
            // Vista 2 (天门瞻龙): Rolling golden cumulus luminescence & waterfall mist
            float mist = fbm(vec2(uv.x * 4.8 - uTime * 0.04, uv.y * 4.8 - uTime * 0.025));
            float cloudBand = smoothstep(0.14, 0.32, uv.y) * smoothstep(0.72, 0.42, uv.y);
            col += vec3(0.038, 0.030, 0.016) * cloudBand * smoothstep(0.42, 0.82, mist) * (0.65 + 0.35 * sin(uTime * 0.5));
            // Cascading silver waterfall mist on the right floating crags
            float wfMask = smoothstep(0.70, 0.75, uv.x) * (1.0 - smoothstep(0.95, 1.0, uv.x)) * smoothstep(0.24, 0.36, uv.y) * smoothstep(0.76, 0.55, uv.y);
            float streak = fbm(vec2(uv.x * 65.0, uv.y * 14.0 + uTime * 1.9));
            col += vec3(0.08, 0.085, 0.09) * wfMask * smoothstep(0.48, 0.82, streak);
          }
          return col;
        }

        void main() {
          vec3 colA = renderVista(tColorA, tDepthA, uSceneA, vUv);
          vec3 color = colA;

          if (uMix > 0.001) {
            float clouds = fbm(vUv * vec2(3.8, 2.8) + vec2(uTime * 0.12, -uTime * 0.08));
            // Organic cloud-wave morph mask between vistas
            float mask = smoothstep(
              clamp(1.05 - uMix * 1.45, -0.3, 1.0),
              clamp(1.38 - uMix * 1.45, 0.02, 1.35),
              clouds * 0.52 + 0.48 - length((vUv - 0.5) * vec2(0.7, 0.6)) * 0.28
            );
            vec3 colB = renderVista(tColorB, tDepthB, uSceneB, vUv);
            float veilPeak = sin(uMix * 3.14159265) * smoothstep(0.25, 0.8, clouds) * 0.35;
            color = mix(colA, colB, mask);
            color = mix(color, vec3(0.93, 0.95, 0.97), veilPeak);
          }

          // Cross-realm cloud curtain when ascending from Urban City into Cloud Palace
          if (uEnterVeil > 0.001) {
            float veilNoise = fbm(vUv * vec2(3.4, 2.6) + vec2(uTime * 0.15, uTime * 0.1));
            float cover = clamp(uEnterVeil * (0.82 + veilNoise * 0.36), 0.0, 1.0);
            color = mix(color, vec3(0.94, 0.955, 0.965), cover);
          }

          gl_FragColor = vec4(color, 1.0);
        }
      `,
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.scene.add(this.mesh);
  }

  /** Lazily stream the 3 high-res Cloud Palace WebP plates & depth maps. */
  ensureLoaded() {
    if (this.loadingStarted) return;
    this.loadingStarted = true;
    let remaining = cloudPalaceVistas.length * 2;
    const done = () => {
      remaining--;
      if (remaining <= 0) {
        this.loaded = true;
        this.syncUniformTextures();
        this.onLoaded?.();
      }
    };
    cloudPalaceVistas.forEach((v, idx) => {
      const cTex = this.loader.load(v.image, done, undefined, done);
      cTex.colorSpace = THREE.SRGBColorSpace;
      cTex.minFilter = THREE.LinearFilter;
      cTex.magFilter = THREE.LinearFilter;
      cTex.generateMipmaps = false;
      this.colorTextures[idx] = cTex;

      const dTex = this.loader.load(v.depth, done, undefined, done);
      dTex.minFilter = THREE.LinearFilter;
      dTex.magFilter = THREE.LinearFilter;
      dTex.generateMipmaps = false;
      this.depthTextures[idx] = dTex;
    });
    this.syncUniformTextures();
  }

  private syncUniformTextures() {
    this.material.uniforms.tColorA.value =
      this.colorTextures[this.currentIndex];
    this.material.uniforms.tDepthA.value =
      this.depthTextures[this.currentIndex];
    this.material.uniforms.uSceneA.value = this.currentIndex;
    this.material.uniforms.tColorB.value = this.colorTextures[this.targetIndex];
    this.material.uniforms.tDepthB.value = this.depthTextures[this.targetIndex];
    this.material.uniforms.uSceneB.value = this.targetIndex;
  }

  goTo(index: number, immediate = false) {
    this.ensureLoaded();
    const clamped = Math.max(0, Math.min(cloudPalaceVistas.length - 1, index));
    if (immediate) {
      this.currentIndex = this.targetIndex = clamped;
      this.transition = 0;
      this.material.uniforms.uMix.value = 0;
      this.syncUniformTextures();
      return;
    }
    if (clamped === this.targetIndex) return;
    // If already mid-transition, snap current to whichever side is dominant
    if (this.transition > 0.5) {
      this.currentIndex = this.targetIndex;
    }
    this.targetIndex = clamped;
    this.transition = 0.001;
    this.syncUniformTextures();
  }

  resize(width: number, height: number) {
    const aspect = Math.max(0.35, width / Math.max(1, height));
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.material.uniforms.uViewportAspect.value = aspect;

    // Exact 3D frustum "object-fit: cover" + 10% parallax safety overscan so 100vw x 100vh is ALWAYS filled!
    const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const visH = 2 * Math.tan(vFovRad * 0.5) * 14.2;
    const visW = visH * aspect;
    const meshAspect = 16 / 9;
    const visAspect = visW / visH;
    const overscan = 1.11;
    let scale = 1;
    if (visAspect > meshAspect) {
      scale = (visW / 16) * overscan;
    } else {
      scale = (visH / 9) * overscan;
    }
    this.mesh.scale.set(scale, scale, 1);
  }

  update(
    time: number,
    rawDt: number,
    motion: boolean,
    pointer: THREE.Vector2,
    orbitOffset: number,
    tiltOffset: number,
    enterVeil: number,
  ) {
    this.material.uniforms.uTime.value = time;
    this.material.uniforms.uEnterVeil.value = enterVeil;

    if (this.transition > 0) {
      this.transition = Math.min(
        1,
        this.transition + (motion ? rawDt / 1.55 : 1),
      );
      const eased = smooth(0, 1, this.transition);
      this.material.uniforms.uMix.value = eased;
      if (this.transition >= 1) {
        this.currentIndex = this.targetIndex;
        this.transition = 0;
        this.material.uniforms.uMix.value = 0;
        this.syncUniformTextures();
      }
    }

    const activeVista = cloudPalaceVistas[this.targetIndex];
    const aspect = this.camera.aspect;
    // On narrow portrait screens, gently bias X toward each vista's focal subject
    const portraitBias =
      aspect < 1.25 ? (activeVista.focusX - 0.5) * (1.25 - aspect) * 4.2 : 0;

    // Slow Qiguang cinematic camera breathing + 3D pointer & drag parallax
    const breathZ = motion ? Math.sin(time * 0.24) * 0.36 : 0;
    const breathX = motion ? Math.cos(time * 0.18) * 0.14 : 0;
    const px = THREE.MathUtils.clamp(
      pointer.x * 0.52 + orbitOffset * 1.8 + breathX + portraitBias,
      -0.95,
      0.95,
    );
    const py = THREE.MathUtils.clamp(
      pointer.y * 0.34 - tiltOffset * 0.06,
      -0.58,
      0.58,
    );

    this.material.uniforms.uPointer.value.set(
      pointer.x * 0.75 + orbitOffset * 1.2,
      pointer.y * 0.75 - tiltOffset * 0.05,
    );
    this.camera.position.set(px, py, 14.2 - breathZ);
    this.camera.lookAt(portraitBias * 0.65, py * 0.25, 0);
  }

  render(renderer: THREE.WebGLRenderer) {
    renderer.setRenderTarget(null);
    renderer.clear();
    renderer.render(this.scene, this.camera);
  }

  get isTransitioning() {
    return this.transition > 0 && this.transition < 0.75;
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
    const seen = new Set<THREE.Texture>();
    [...this.colorTextures, ...this.depthTextures].forEach((tex) => {
      if (!seen.has(tex)) {
        seen.add(tex);
        tex.dispose();
      }
    });
  }
}
