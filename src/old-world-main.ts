import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

/**
 * Old World // 旧世界 — Dedicated Wallpaper-Grade Three.js Living Illustration Study
 * ----------------------------------------------------------------------------------
 * Frame-by-frame technical & artistic reconstruction inspired by `@lifelikeone` & `@eddietree`:
 *  - Pass 01 (`stipple`): Multi-scale stochastic gouache stipple / blue-noise blockout field
 *  - Pass 02 (`normal`):  High-craft smooth pillow-beveled keycaps, 3D moss sprigs, koi & angler normals
 *  - Pass 03 (`clay`):    Warm ivory clay shading with crevice Ambient Occlusion & soft directional shadows
 *  - Pass 04 (`final`):   Sunlit buttermilk-ochre <-> canopy-shadow celadon gouache ramp, G-buffer
 *                         Normal+Depth charcoal-sepia ink contours, optical screen-space water refraction,
 *                         Beer-Lambert depth absorption, concentric foot/bobber ripples & S-curve 3D koi.
 */

type RenderPassMode = "final" | "clay" | "normal" | "stipple" | "wipe";

interface KeyDef {
  code: string;
  topLabel?: string;
  mainLabel: string;
  char?: string;
  u: number;
  kind: "alpha" | "mod" | "space";
  gapAfter?: number;
  missing?: boolean;
}

const KEYBOARD_ROWS: KeyDef[][] = [
  [
    { code: "Escape", mainLabel: "ESC", u: 1, kind: "mod", gapAfter: 0.25 },
    { code: "F1", mainLabel: "F1", u: 1, kind: "alpha" },
    { code: "F2", mainLabel: "F2", u: 1, kind: "alpha" },
    { code: "F3", mainLabel: "F3", u: 1, kind: "alpha" },
    { code: "F4", mainLabel: "F4", u: 1, kind: "alpha", gapAfter: 0.25 },
    { code: "F5", mainLabel: "F5", u: 1, kind: "mod" },
    { code: "F6", mainLabel: "F6", u: 1, kind: "mod" },
    { code: "F7", mainLabel: "F7", u: 1, kind: "mod" },
    { code: "F8", mainLabel: "F8", u: 1, kind: "mod", gapAfter: 0.25 },
    { code: "F9", mainLabel: "F9", u: 1, kind: "alpha" },
    { code: "F10", mainLabel: "F10", u: 1, kind: "alpha" },
    { code: "F11", mainLabel: "F11", u: 1, kind: "alpha" },
    { code: "F12", mainLabel: "F12", u: 1, kind: "alpha", gapAfter: 0.25 },
    { code: "Delete", mainLabel: "DEL", u: 1, kind: "mod" },
  ],
  [
    { code: "Backquote", topLabel: "~", mainLabel: "`", char: "`", u: 1, kind: "mod" },
    { code: "Digit1", topLabel: "!", mainLabel: "1", char: "1", u: 1, kind: "alpha" },
    { code: "Digit2", topLabel: "@", mainLabel: "2", char: "2", u: 1, kind: "alpha" },
    { code: "Digit3", topLabel: "#", mainLabel: "3", char: "3", u: 1, kind: "alpha" },
    { code: "Digit4", topLabel: "$", mainLabel: "4", char: "4", u: 1, kind: "alpha" },
    { code: "Digit5", topLabel: "%", mainLabel: "5", char: "5", u: 1, kind: "alpha" },
    { code: "Digit6", topLabel: "^", mainLabel: "6", char: "6", u: 1, kind: "alpha" },
    { code: "Digit7", topLabel: "&", mainLabel: "7", char: "7", u: 1, kind: "alpha" },
    { code: "Digit8", topLabel: "*", mainLabel: "8", char: "8", u: 1, kind: "alpha" },
    { code: "Digit9", topLabel: "(", mainLabel: "9", char: "9", u: 1, kind: "alpha" },
    { code: "Digit0", topLabel: ")", mainLabel: "0", char: "0", u: 1, kind: "alpha" },
    { code: "Minus", topLabel: "_", mainLabel: "-", char: "-", u: 1, kind: "alpha" },
    { code: "Equal", topLabel: "+", mainLabel: "=", char: "=", u: 1, kind: "alpha" },
    { code: "Backspace", mainLabel: "BKSP", u: 2.0, kind: "mod" },
  ],
  [
    { code: "Tab", mainLabel: "TAB", u: 1.5, kind: "mod" },
    { code: "KeyQ", mainLabel: "Q", char: "q", u: 1, kind: "alpha" },
    { code: "KeyW", mainLabel: "W", char: "w", u: 1, kind: "alpha" },
    { code: "KeyE", mainLabel: "E", char: "e", u: 1, kind: "alpha" },
    { code: "KeyR", mainLabel: "R", char: "r", u: 1, kind: "alpha" },
    { code: "KeyT", mainLabel: "T", char: "t", u: 1, kind: "alpha" },
    { code: "KeyY", mainLabel: "Y", char: "y", u: 1, kind: "alpha" },
    { code: "KeyU", mainLabel: "U", char: "u", u: 1, kind: "alpha" },
    { code: "KeyI", mainLabel: "I", char: "i", u: 1, kind: "alpha" },
    { code: "KeyO", mainLabel: "O", char: "o", u: 1, kind: "alpha" },
    { code: "KeyP", mainLabel: "P", char: "p", u: 1, kind: "alpha" },
    { code: "BracketLeft", topLabel: "{", mainLabel: "[", char: "[", u: 1, kind: "alpha" },
    { code: "BracketRight", topLabel: "}", mainLabel: "]", char: "]", u: 1, kind: "alpha" },
    { code: "Backslash", topLabel: "|", mainLabel: "\\", char: "\\", u: 1.5, kind: "mod" },
  ],
  [
    { code: "CapsLock", mainLabel: "CAPS", u: 1.75, kind: "mod" },
    { code: "KeyA", mainLabel: "A", char: "a", u: 1, kind: "alpha" },
    { code: "KeyS", mainLabel: "S", char: "s", u: 1, kind: "alpha" },
    { code: "KeyD", mainLabel: "D", char: "d", u: 1, kind: "alpha", missing: true },
    { code: "KeyF", mainLabel: "F", char: "f", u: 1, kind: "alpha" },
    { code: "KeyG", mainLabel: "G", char: "g", u: 1, kind: "alpha", missing: true },
    { code: "KeyH", mainLabel: "H", char: "h", u: 1, kind: "alpha" },
    { code: "KeyJ", mainLabel: "J", char: "j", u: 1, kind: "alpha" },
    { code: "KeyK", mainLabel: "K", char: "k", u: 1, kind: "alpha" },
    { code: "KeyL", mainLabel: "L", char: "l", u: 1, kind: "alpha" },
    { code: "Semicolon", topLabel: ":", mainLabel: ";", char: ";", u: 1, kind: "alpha" },
    { code: "Quote", topLabel: "\"", mainLabel: "'", char: "'", u: 1, kind: "alpha" },
    { code: "Enter", mainLabel: "ENTER", u: 2.25, kind: "mod" },
  ],
  [
    { code: "ShiftLeft", mainLabel: "SHIFT", u: 2.25, kind: "mod" },
    { code: "KeyZ", mainLabel: "Z", char: "z", u: 1, kind: "alpha" },
    { code: "KeyX", mainLabel: "X", char: "x", u: 1, kind: "alpha" },
    { code: "KeyC", mainLabel: "C", char: "c", u: 1, kind: "alpha", missing: true },
    { code: "KeyV", mainLabel: "V", char: "v", u: 1, kind: "alpha", missing: true },
    { code: "KeyB", mainLabel: "B", char: "b", u: 1, kind: "alpha" },
    { code: "KeyN", mainLabel: "N", char: "n", u: 1, kind: "alpha", missing: true },
    { code: "KeyM", mainLabel: "M", char: "m", u: 1, kind: "alpha" },
    { code: "Comma", topLabel: "<", mainLabel: ",", char: ",", u: 1, kind: "alpha" },
    { code: "Period", topLabel: ">", mainLabel: ".", char: ".", u: 1, kind: "alpha" },
    { code: "Slash", topLabel: "?", mainLabel: "/", char: "/", u: 1, kind: "alpha" },
    { code: "ShiftRight", mainLabel: "SHIFT", u: 1.75, kind: "mod" },
    { code: "ArrowUp", mainLabel: "↑", u: 1, kind: "mod" },
    { code: "PageDown", mainLabel: "PGDN", u: 1, kind: "mod" },
  ],
  [
    { code: "ControlLeft", mainLabel: "CTRL", u: 1.25, kind: "mod" },
    { code: "MetaLeft", mainLabel: "WIN", u: 1.25, kind: "mod" },
    { code: "AltLeft", mainLabel: "ALT", u: 1.25, kind: "mod" },
    { code: "Space", mainLabel: "", char: " ", u: 6.25, kind: "space" },
    { code: "AltRight", mainLabel: "ALT", u: 1, kind: "mod" },
    { code: "ContextMenu", mainLabel: "FN", u: 1, kind: "mod" },
    { code: "ArrowLeft", mainLabel: "←", u: 1, kind: "mod" },
    { code: "ArrowDown", mainLabel: "↓", u: 1, kind: "mod" },
    { code: "ArrowRight", mainLabel: "→", u: 1, kind: "mod" },
  ],
];

// ============================================================================
// Shared GLSL Noise, Canopy Gobo Sunlight & Gouache Stipple Functions
// ============================================================================

const SHARED_GOUACHE_GLSL = /* glsl */ `
  float hash21(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float hash31(vec3 p) {
    p = fract(p * vec3(127.1, 311.7, 74.7));
    p += dot(p, p.yzx + 19.19);
    return fract((p.x + p.y) * p.z);
  }

  // Quintic C2-continuous 2D value noise (zero blocky grid artifacts even at macro zoom!)
  float vnoise2(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  // Quintic C2-continuous 3D value noise for isotropic sculpted moss & mineral grain
  float snoise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
    float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
    float nx00 = mix(n000, n100, u.x);
    float nx10 = mix(n010, n110, u.x);
    float nx01 = mix(n001, n101, u.x);
    float nx11 = mix(n011, n111, u.x);
    return mix(mix(nx00, nx10, u.y), mix(nx01, nx11, u.y), u.z);
  }

  float fbm2(vec2 p) {
    float s = 0.0;
    float a = 0.53;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      s += a * vnoise2(p);
      p = rot * p * 2.06 + vec2(7.3, 3.9);
      a *= 0.49;
    }
    return s;
  }

  float fbm3(vec3 p) {
    float s = 0.0;
    float a = 0.54;
    for (int i = 0; i < 3; i++) {
      s += a * snoise3(p);
      p = p * 2.12 + vec3(5.1, 3.7, 8.3);
      a *= 0.48;
    }
    return s;
  }

  // Wet-on-wet domain-warped gouache / watercolor pigment cloud wash
  float fbmWarped2(vec2 p) {
    vec2 q = vec2(fbm2(p), fbm2(p + vec2(5.2, 1.3)));
    return fbm2(p + 1.75 * q);
  }

  // Screen-resolution cold-press cotton paper micro-fiber (never magnifies into voxel blocks!)
  float evalPaperMicroGrain() {
    vec2 fc = gl_FragCoord.xy;
    float fiber = vnoise2(fc * 0.34) * 0.62 + vnoise2(fc * 0.85 + vec2(11.3, 4.7)) * 0.38;
    return fiber;
  }

  // Art-directed @lifelikeone Dappled Tree-Canopy Sun Patch
  float evalOldWorldCanopySun(vec2 xz, float time) {
    vec2 breath = vec2(sin(time * 0.65) * 0.0045, cos(time * 0.52) * 0.0038);
    vec2 p = xz + breath;

    vec2 dHero = (p - vec2(-0.23, 0.21)) / vec2(0.39, 0.28);
    float heroPatch = 1.0 - smoothstep(0.62, 1.18, length(dHero) + (fbm2(p * 11.5) - 0.5) * 0.28);

    vec2 dPondSun = (p - vec2(-0.02, 0.39)) / vec2(0.28, 0.16);
    float pondSun = (1.0 - smoothstep(0.50, 1.15, length(dPondSun) + (fbm2(p * 9.0) - 0.5) * 0.24)) * 0.94;

    vec2 dSpace = (p - vec2(0.055, 0.162)) / vec2(0.155, 0.072);
    float spaceFleck = 1.0 - smoothstep(0.55, 1.15, length(dSpace) + (vnoise2(p * 24.0) - 0.5) * 0.25);

    vec2 dFleckA = (p - vec2(-0.21, -0.015)) / vec2(0.074, 0.046);
    float fleckA = (1.0 - smoothstep(0.45, 1.08, length(dFleckA))) * 0.80;
    vec2 dFleckB = (p - vec2(0.135, 0.095)) / vec2(0.075, 0.048);
    float fleckB = (1.0 - smoothstep(0.45, 1.08, length(dFleckB))) * 0.70;

    return clamp(max(max(max(heroPatch, pondSun), spaceFleck * 0.92), max(fleckA, fleckB)), 0.0, 1.0);
  }

  // Smooth painterly dry-brush & cold-press paper stipple (100% free of blocky floor(worldPos) squares!)
  float evalGouacheStipple(vec3 wp) {
    float brushWash = fbm3(wp * 82.0);
    float fineBristle = snoise3(wp * 245.0);
    float paperMicro = evalPaperMicroGrain();
    return brushWash * 0.50 + fineBristle * 0.28 + paperMicro * 0.22;
  }

  // 9-Tap Rotated Vogel-Disk Soft Directional Gouache Shadow from 2048x2048 Float Depth Map
  float evalSunShadow(sampler2D shadowTex, mat4 shadowVP, vec3 worldPos, vec3 normalW) {
    vec4 shClip = shadowVP * vec4(worldPos + normalW * 0.0024, 1.0);
    vec3 shNdc = shClip.xyz / max(1e-5, shClip.w);
    vec2 shUv = shNdc.xy * 0.5 + 0.5;
    float shZ = shNdc.z * 0.5 + 0.5;
    if (shUv.x < 0.002 || shUv.x > 0.998 || shUv.y < 0.002 || shUv.y > 0.998 || shZ > 0.998) {
      return 1.0;
    }
    float rotAng = hash21(floor(gl_FragCoord.xy)) * 6.2831853;
    float vis = 0.0;
    float radius = 0.00145;
    float bias = 0.0017;
    for (int i = 0; i < 9; i++) {
      float fi = float(i);
      float r = sqrt((fi + 0.5) / 9.0) * radius;
      float theta = fi * 2.3999632 + rotAng;
      vec2 off = vec2(cos(theta), sin(theta)) * r;
      float closestZ = texture2D(shadowTex, shUv + off).x;
      vis += step(shZ - bias, closestZ);
    }
    return vis / 9.0;
  }
`;

// ============================================================================
// Custom Gouache Living Illustration Material (`uPassMode`: 0=Final, 1=Normal+AO)
//   uKind: 0 = Keycap (uses atlas), 1 = Chassis/Plate, 2 = Botanical Moss (uses Col),
//          3 = Vintage Switch, 4 = Koi (S-curve swim wave + tex), 5 = Angler/Props (skinned/tex),
//          6 = Pond Riverbed, 7 = Floating Duckweed, 8 = Bobber
// ============================================================================

const GOUACHE_VERT = /* glsl */ `
  #include <common>
  #include <skinning_pars_vertex>

  attribute float aCreviceAo;
  attribute vec4 aMossData;
  uniform float uKind;
  uniform float uTime;
  uniform float uKoiSpeed;
  uniform float uKoiPhase;
  uniform float uPassMode;

  varying vec2 vUv;
  varying vec3 vLocalPos;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  varying vec3 vNormalV;
  varying float vCreviceAo;
  varying vec3 vVertCol;

  void main() {
    vUv = uv;
    vLocalPos = position;
    vCreviceAo = aCreviceAo > 0.001 ? aCreviceAo : 1.0;
    vVertCol = aMossData.w > 0.001 ? aMossData.rgb : vec3(1.0);
    #ifdef USE_INSTANCING_COLOR
      vVertCol = instanceColor;
    #endif

    #include <skinbase_vertex>

    vec3 transformed = vec3(position);
    vec3 objectNormal = vec3(normal);

    #include <skinning_vertex>
    #include <skinnormal_vertex>

    // Smooth S-curve travelling spine wave for sculpted 3D Koi (snout at +Z, fan tail at -Z!)
    if (uKind > 3.5 && uKind < 4.5) {
      // local Z goes from +0.070 (snout) down to -0.095 (caudal fin tip)
      float tailFrac = clamp((0.068 - transformed.z) / 0.165, 0.0, 1.0);
      float wavePhase = transformed.z * 38.0 + uTime * uKoiSpeed + uKoiPhase;
      float latBend = sin(wavePhase) * (0.0022 + 0.0165 * pow(tailFrac, 1.65));
      transformed.x += latBend;
      // Subtle pectoral/caudal fin feathering roll
      transformed.y += cos(wavePhase * 1.2) * 0.0024 * tailFrac * abs(transformed.x) * 18.0;
      float dBendDz = cos(wavePhase) * 38.0 * (0.0022 + 0.0165 * pow(tailFrac, 1.65));
      objectNormal = normalize(vec3(objectNormal.x - dBendDz * 0.35, objectNormal.y, objectNormal.z));
    }

    vec4 worldPos4 = modelMatrix * vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      worldPos4 = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
      mat3 instMat3 = mat3(modelMatrix * instanceMatrix);
      vNormalW = normalize(instMat3 * objectNormal);
    #else
      vNormalW = normalize(mat3(modelMatrix) * objectNormal);
    #endif

    vWorldPos = worldPos4.xyz;
    vNormalV = normalize((viewMatrix * vec4(vNormalW, 0.0)).xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos4;
  }
`;

const GOUACHE_FRAG = /* glsl */ `
  uniform float uKind;
  uniform float uTime;
  uniform float uPassMode;
  uniform float uHasMap;
  uniform sampler2D tMap;
  uniform sampler2D tSunShadow;
  uniform mat4 uShadowVP;
  uniform vec3 uBaseColor;
  uniform vec3 uSunDir;

  varying vec2 vUv;
  varying vec3 vLocalPos;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  varying vec3 vNormalV;
  varying float vCreviceAo;
  varying vec3 vVertCol;

  ${SHARED_GOUACHE_GLSL}

  void main() {
    // PassMode == 2.0 -> Fast 2048x2048 Sun Shadow Depth Pass (with GPU skinning & Koi wave!)
    if (uPassMode > 1.5) {
      gl_FragColor = vec4(1.0);
      return;
    }

    vec3 nW = normalize(vNormalW);
    if (!gl_FrontFacing) nW = -nW;
    vec3 nV = normalize(vNormalV);
    if (!gl_FrontFacing) nV = -nV;

    float stipple = evalGouacheStipple(vWorldPos);
    float paperMicro = evalPaperMicroGrain();
    float canopy = evalOldWorldCanopySun(vWorldPos.xz, uTime);
    float ndl = dot(nW, normalize(uSunDir));
    float skyUp = clamp(nW.y * 0.5 + 0.5, 0.0, 1.0);

    // Sample 2048x2048 Soft Directional Sun Shadow on all above-bed geometry
    float sunVis = (vWorldPos.y < -0.036) ? 1.0 : evalSunShadow(tSunShadow, uShadowVP, vWorldPos, nW);

    // Compute cohesive Ambient Occlusion for G-buffer & Clay pass
    float ao = vCreviceAo;
    if (uKind > 1.5 && uKind < 2.5) {
      ao = clamp(vVertCol.r, 0.16, 1.0);
    } else if (uKind > 0.5 && uKind < 1.5) {
      float plateDepthAo = smoothstep(0.008, 0.026, vWorldPos.y);
      ao *= mix(0.36, 1.0, plateDepthAo);
    }

    // PassMode == 1.0 -> Normal + AO G-Buffer Pass (RGB = smooth surface normal, A = AO * shadow * light)
    if (uPassMode > 0.5) {
      vec3 gNorm = nV;
      if (uKind > 1.5 && uKind < 2.5) {
        gNorm = normalize(mix(nV, vec3(0.0, 0.68, 0.73), 0.76));
      } else if (uKind > 4.5 && uKind < 5.5) {
        gNorm = normalize(mix(nV, vec3(0.0, 0.45, 0.89), 0.52));
      } else if (uKind > 6.5 && uKind < 7.5) {
        gNorm = normalize(mix(nV, vec3(0.0, 0.75, 0.66), 0.65));
      } else if (uKind > 8.5) {
        gNorm = normalize(mix(nV, vec3(0.0, 0.58, 0.81), 0.30));
      }
      vec3 normVis = normalize(vec3(gNorm.x * 1.05, gNorm.y * 0.95, gNorm.z)) * 0.5 + 0.5;
      float clayShade = clamp(
        (0.42 + 0.44 * max(0.0, ndl) * mix(0.25, 1.0, sunVis) + 0.20 * skyUp) *
          ao *
          mix(0.74, 1.04, canopy),
        0.06,
        1.0
      );
      gl_FragColor = vec4(normVis, clayShade);
      return;
    }

    // Painterly dry-brush dithered directional illumination + real 3D cast shadow!
    float dither = (stipple - 0.5) * 0.24;
    float sunTerm = smoothstep(-0.12, 0.46, ndl + dither * 0.75) * mix(0.08, 1.0, sunVis);
    float canopyStippled = smoothstep(0.20, 0.80, canopy + dither * 0.65);
    // Cast shadows push sunlit areas smoothly into cool celadon-slate gouache shadow!
    float directSunPatch = canopyStippled * mix(0.14, 1.0, smoothstep(0.15, 0.85, sunVis));

    vec4 texSample = uHasMap > 0.5 ? texture2D(tMap, vUv) : vec4(uBaseColor, 1.0);
    vec3 col = texSample.rgb;

    if (uKind < 0.5) {
      // KIND 0: Sculpted Pillow-Beveled Vintage PBT Keycaps & Hand-Painted Gouache Spacebar!
      float inkMask = 1.0 - smoothstep(0.46, 0.82, dot(texSample.rgb, vec3(0.333)));

      // Multi-scale wet-on-wet gouache pigment washes + dry-brush mottling (breaks up long Spacebar & wide modifiers!)
      float macroWash = fbmWarped2(vWorldPos.xz * 13.5 + vec2(2.4, -1.7));
      float washCloud = fbmWarped2(vWorldPos.xz * 34.0 + vec2(vWorldPos.y * 18.0, 3.1));
      float bristle   = fbm2(vec2(vWorldPos.x * 125.0 + vWorldPos.z * 42.0, vWorldPos.z * 104.0));
      float dabMask   = smoothstep(0.38, 0.66, washCloud * 0.65 + bristle * 0.35);

      // Rich hand-painted sunlit buttermilk-ochre <-> tea-stained parchment <-> faint sage-patina gouache washes!
      vec3 sunTop   = mix(vec3(0.848, 0.784, 0.588), vec3(0.952, 0.908, 0.748), dabMask);
      sunTop        = mix(sunTop, vec3(0.765, 0.782, 0.635), smoothstep(0.58, 0.88, macroWash) * 0.34);
      vec3 sunMid   = mix(vec3(0.725, 0.658, 0.462), vec3(0.838, 0.776, 0.578), bristle);
      vec3 sunShade = mix(vec3(0.485, 0.445, 0.312), vec3(0.595, 0.548, 0.395), washCloud);

      vec3 shdTop   = mix(vec3(0.415, 0.568, 0.542), vec3(0.548, 0.688, 0.646), dabMask);
      vec3 shdMid   = mix(vec3(0.305, 0.448, 0.428), vec3(0.398, 0.542, 0.508), bristle);
      vec3 shdDeep  = vec3(0.185, 0.295, 0.285);

      float planeLight = smoothstep(0.08, 0.88, ndl * 0.50 * mix(0.22, 1.0, sunVis) + skyUp * 0.56 + dither * 0.34);
      vec3 warmRamp = mix(sunShade, mix(sunMid, sunTop, smoothstep(0.38, 0.86, planeLight)), smoothstep(0.05, 0.60, planeLight));
      vec3 coolRamp = mix(shdDeep, mix(shdMid, shdTop, smoothstep(0.34, 0.84, planeLight)), smoothstep(0.05, 0.60, planeLight));

      vec3 capBody = mix(coolRamp, warmRamp, directSunPatch);

      // Crisp dry-brushed pale-ivory gouache catchlight along sun-facing upper pillow bevels!
      float upperBevelMask = smoothstep(0.34, 0.76, 1.0 - abs(nW.y - 0.66) * 2.2) * smoothstep(0.02, 0.52, ndl);
      float dryCatch = smoothstep(0.30, 0.74, bristle * 0.68 + paperMicro * 0.32);
      capBody += vec3(0.125, 0.112, 0.075) * upperBevelMask * dryCatch * directSunPatch;

      // Subtle warm raw-sienna & mossy-olive edge weathering along lower skirts & corners
      float nearMoss = exp(-pow(length(vWorldPos.xz - vec2(-0.20, 0.15)) / 0.30, 2.0));
      float skirtRim = 1.0 - smoothstep(0.017, 0.036, vWorldPos.y);
      float mossPatina = skirtRim * (0.32 + 0.68 * nearMoss) * (0.40 + 0.60 * washCloud);
      capBody = mix(capBody, vec3(0.36, 0.48, 0.22), clamp(mossPatina * 0.58, 0.0, 0.54));

      if (vWorldPos.y < -0.002) {
        vec3 subOlive = mix(vec3(0.38, 0.57, 0.49), vec3(0.75, 0.79, 0.48), canopyStippled * (0.58 + 0.42 * dabMask));
        capBody = mix(capBody, subOlive, 0.52);
      }

      vec3 legendInk = mix(vec3(0.15, 0.22, 0.21), vec3(0.21, 0.22, 0.16), directSunPatch);
      col = mix(capBody, legendInk, inkMask * (0.84 + 0.10 * paperMicro));
      col *= mix(0.35, 1.0, ao);
    } else if (uKind < 1.5) {
      // KIND 1: Weathered Mineral Sage-Stone Keyboard Chassis & Recessed Switch Plate
      float stoneMacro  = fbmWarped2(vWorldPos.xz * 14.0 + vWorldPos.y * 18.0);
      float stoneWash   = fbmWarped2(vWorldPos.xz * 36.0 + vWorldPos.y * 44.0);
      float knifeStroke = fbm2(vec2(vWorldPos.x * 96.0 - vWorldPos.y * 145.0, vWorldPos.z * 88.0));
      float stoneDab    = smoothstep(0.34, 0.68, stoneWash * 0.6 + knifeStroke * 0.4);

      vec3 sunLip   = mix(vec3(0.785, 0.728, 0.548), vec3(0.908, 0.858, 0.688), stoneDab);
      sunLip        = mix(sunLip, vec3(0.665, 0.718, 0.585), smoothstep(0.55, 0.86, stoneMacro) * 0.36);
      vec3 shadeLip = mix(vec3(0.425, 0.568, 0.538), vec3(0.538, 0.668, 0.625), stoneDab);
      vec3 wallLit  = mix(vec3(0.395, 0.508, 0.455), vec3(0.535, 0.622, 0.528), stoneDab);
      vec3 wallShd  = mix(vec3(0.225, 0.342, 0.338), vec3(0.315, 0.435, 0.415), stoneWash);
      vec3 wallWet  = vec3(0.165, 0.288, 0.258);

      float topFace = smoothstep(0.55, 0.92, nW.y);
      vec3 wallBase = mix(wallShd, wallLit, directSunPatch * smoothstep(-0.18, 0.45, ndl + 0.22));
      float wetBand = 1.0 - smoothstep(-0.002, 0.017, vWorldPos.y + (stoneWash - 0.5) * 0.011);
      wallBase = mix(wallBase, mix(wallWet, vec3(0.26, 0.40, 0.21), knifeStroke * 0.72), wetBand * 0.86);

      vec3 topCol = mix(shadeLip, sunLip, directSunPatch);
      float lipRim = smoothstep(0.35, 0.80, 1.0 - abs(nW.y - 0.68) * 2.2) * max(0.0, ndl);
      topCol += vec3(0.10, 0.09, 0.055) * lipRim * directSunPatch;

      col = mix(wallBase, topCol, topFace);
      col *= 0.89 + 0.22 * knifeStroke + (paperMicro - 0.5) * 0.05;

      float isPlate = (1.0 - smoothstep(0.012, 0.016, vWorldPos.y)) * topFace;
      col = mix(col, vec3(0.12, 0.18, 0.14), isPlate * 0.90);
      col *= mix(0.42, 1.0, ao);
    } else if (uKind < 2.5) {
      // KIND 2: High-Contrast Pointillist Gouache Botanical Moss Carpet (@lifelikeone Ghibli micro-foliage clusters!)
      float mossAo = clamp(vVertCol.r, 0.12, 1.0);
      // Multi-scale crisp painterly foliage dabs (sharpened thresholds turn low-poly triangles into lush micro-clumps!)
      float clumpMacro = fbm3(vWorldPos * 58.0);
      float clumpMid   = fbm3(vWorldPos * 165.0 + vec3(4.3, 1.9, 7.1));
      float sprigDab   = snoise3(vWorldPos * 390.0);
      float microLeaf  = snoise3(vWorldPos * 760.0 + vec3(2.1, 6.4, 3.8));

      float dabCluster = clumpMacro * 0.34 + clumpMid * 0.34 + sprigDab * 0.20 + microLeaf * 0.12;
      // Perturb lighting normal slightly with 3D moss sprig gradient so flat polygon facets disappear completely!
      float fakeNdl = clamp(ndl * 0.55 + skyUp * 0.45 + (clumpMid - 0.5) * 0.65 + (sprigDab - 0.5) * 0.45, -0.3, 1.0);
      float mossLit = smoothstep(0.05, 0.68, fakeNdl) * mix(0.18, 1.0, sunVis);

      vec3 deepPine    = vec3(0.062, 0.155, 0.078); // Deep emerald-pine shadow crevice (#102714)
      vec3 coolVirid   = vec3(0.132, 0.295, 0.195); // Cool shaded viridian moss under hat & angler
      vec3 woodlandMid = mix(vec3(0.175, 0.365, 0.122), vec3(0.245, 0.435, 0.148), vVertCol.b);
      vec3 cloverOlive = mix(vec3(0.355, 0.555, 0.175), vec3(0.465, 0.635, 0.208), clumpMacro);
      vec3 sporeGold   = mix(vec3(0.685, 0.785, 0.265), vec3(0.825, 0.875, 0.355), microLeaf);

      float val = mossAo * (0.28 + 0.72 * dabCluster) * (0.36 + 0.78 * mossLit);

      // Sharpened gouache brush-dab transitions (preserves deep green pockets right next to sunlit clover & golden spore dabs!)
      vec3 warmMoss = mix(deepPine, woodlandMid, smoothstep(0.14, 0.32, val));
      warmMoss = mix(warmMoss, cloverOlive, smoothstep(0.36, 0.54, val));
      float goldSparkle = smoothstep(0.58, 0.74, val) * smoothstep(0.54, 0.76, sprigDab * 0.6 + microLeaf * 0.4) * smoothstep(0.4, 0.9, sunVis);
      warmMoss = mix(warmMoss, sporeGold, goldSparkle * 0.92);

      vec3 shdMoss = mix(deepPine, coolVirid, smoothstep(0.16, 0.48, mossAo * dabCluster));
      shdMoss = mix(shdMoss, vec3(0.245, 0.425, 0.242), smoothstep(0.52, 0.76, dabCluster * mossAo));

      col = mix(shdMoss, warmMoss, 0.12 + 0.88 * directSunPatch);
      col += (paperMicro - 0.5) * 0.032;
    } else if (uKind < 3.5) {
      // KIND 3: Vintage Cream-POM Tactile Mechanical Switches in Missing-Keycap Wells
      float wellAo = smoothstep(0.011, 0.022, vWorldPos.y);
      vec3 swSun = uBaseColor * vec3(1.10, 1.04, 0.90);
      vec3 swShd = uBaseColor * vec3(0.56, 0.68, 0.64);
      float swLit = smoothstep(-0.15, 0.55, ndl * 0.58 + skyUp * 0.52 + dither * 0.28) * mix(0.25, 1.0, sunVis);
      col = mix(swShd, swSun, (0.24 + 0.76 * swLit) * mix(0.35, 1.0, directSunPatch));
      col *= mix(0.58, 1.0, wellAo);
      col += (paperMicro - 0.5) * 0.035;
    } else if (uKind < 4.5) {
      // KIND 4: Sculpted 3D Kohaku & Sanke Koi Fish
      vec3 koiTex = texSample.rgb;
      float koiWash = fbm2(vWorldPos.xz * 48.0);
      float dorsalShade = clamp(0.62 + 0.44 * max(0.0, ndl) + 0.16 * skyUp + (koiWash - 0.5) * 0.10, 0.45, 1.16);
      col = koiTex * dorsalShade + (paperMicro - 0.5) * 0.024;
    } else if (uKind < 5.5) {
      // KIND 5: Luminous Gouache Seated DeepSeek娘 Angler, Indigo Ribbon & Seasoned Bamboo Rod!
      if (uHasMap < 0.5) {
        // Untextured props (Arched Seasoned Bamboo Rod & Woven Indigo Hat Ribbon)
        float isRibbon = step(uBaseColor.b, uBaseColor.r) < 0.5 ? 1.0 : 0.0;
        if (isRibbon > 0.5) {
          // Matte woven indigo grosgrain hat ribbon with fine fabric rib grain
          float ribWeave = sin(vLocalPos.y * 2600.0) * 0.04 + (fbm3(vWorldPos * 220.0) - 0.5) * 0.08;
          vec3 ribLit = uBaseColor * vec3(1.12, 1.10, 1.04) + ribWeave;
          vec3 ribShd = uBaseColor * vec3(0.58, 0.66, 0.72) + ribWeave * 0.5;
          col = mix(ribShd, ribLit, smoothstep(-0.2, 0.5, ndl) * mix(0.22, 1.0, sunVis) * (0.35 + 0.65 * canopyStippled));
        } else {
          // Seasoned golden-ochre to burnt-umber bamboo fishing rod with longitudinal culm fibers
          float culmFiber = fbm3(vec3(vWorldPos.x * 160.0, vWorldPos.y * 160.0, vWorldPos.z * 55.0));
          vec3 bamLit = mix(vec3(0.76, 0.62, 0.36), vec3(0.88, 0.75, 0.46), culmFiber);
          vec3 bamShd = mix(vec3(0.42, 0.34, 0.21), vec3(0.52, 0.43, 0.26), culmFiber);
          col = mix(bamShd, bamLit, smoothstep(-0.2, 0.55, ndl) * mix(0.30, 1.0, sunVis));
        }
      } else {
        // Textured Gouache Seated DeepSeek娘 Angler (soft highlight roll-off preserves delicate apron & lace folds!)
        vec3 baseAlb = texSample.rgb;
        baseAlb = mix(baseAlb, sqrt(max(baseAlb, vec3(0.0))) * vec3(0.91, 0.94, 0.97), 0.26);
        float clothWash = fbm3(vWorldPos * 46.0);
        baseAlb *= 0.92 + 0.12 * clothWash;

        vec3 warmLight  = vec3(0.98, 0.93, 0.80);
        vec3 coolShadow = vec3(0.58, 0.72, 0.73);
        float charLit = smoothstep(-0.22, 0.52, ndl + (stipple - 0.5) * 0.10) * mix(0.22, 1.0, sunVis);
        vec3 lightTint = mix(coolShadow, warmLight, charLit * (0.32 + 0.68 * canopyStippled));

        float downFace = clamp(-nW.y * 0.5 + 0.5, 0.0, 1.0);
        float nearWater = exp(-max(0.0, vWorldPos.y) * 16.0);
        vec3 pondBounce = vec3(0.05, 0.10, 0.09) * downFace * nearWater;

        float rim = pow(1.0 - clamp(abs(nV.z), 0.0, 1.0), 2.6) * max(0.0, ndl) * mix(0.25, 1.0, sunVis);
        float seatAo = smoothstep(0.024, 0.048, vWorldPos.y);
        col = baseAlb * lightTint * mix(0.76, 1.0, seatAo) + pondBounce + vec3(0.10, 0.085, 0.05) * rim;
        // Soft gouache paper highlight roll-off so white apron never blows out to flat #FFFFFF
        col = col / (1.0 + max(vec3(0.0), col - vec3(0.78)) * 0.55);
      }
    } else if (uKind < 6.5) {
      // KIND 6: Flooded Old World Mossy Stone Pond Bed
      float bedMottle = fbmWarped2(vWorldPos.xz * 7.5);
      float pebbles   = fbm2(vWorldPos.xz * 34.0);
      vec3 deepMud  = vec3(0.078, 0.168, 0.165);
      vec3 mossyBed = vec3(0.152, 0.272, 0.202);
      col = mix(deepMud, mossyBed, bedMottle * 0.68 + pebbles * 0.32);
      col += (paperMicro - 0.5) * 0.020;
    } else if (uKind < 7.5) {
      // KIND 7: Floating 3D Botanical Duckweed Pads on Water Surface
      float padVar = vVertCol.g;
      vec3 padDark = vec3(0.245, 0.415, 0.135);
      vec3 padLit  = mix(vec3(0.545, 0.695, 0.205), vec3(0.705, 0.785, 0.255), padVar);
      float padShade = smoothstep(-0.1, 0.75, nW.y * 0.58 + max(0.0, ndl) * 0.52) * mix(0.35, 1.0, sunVis);
      col = mix(padDark, padLit, padShade);
      col += (paperMicro - 0.5) * 0.03;
    } else if (uKind < 8.5) {
      // KIND 8: Red-and-White Spherical Fishing Bobber
      vec3 bobLit = uBaseColor * vec3(1.06, 1.00, 0.90);
      vec3 bobShd = uBaseColor * vec3(0.52, 0.61, 0.62);
      col = mix(bobShd, bobLit, smoothstep(-0.15, 0.55, ndl + (stipple - 0.5) * 0.12) * mix(0.35, 1.0, sunVis));
      float spec = pow(max(0.0, dot(reflect(-normalize(uSunDir), nW), normalize(cameraPosition - vWorldPos))), 16.0);
      col += vec3(0.26, 0.24, 0.19) * spec * sunVis;
    } else {
      // KIND 9: Hand-Woven Concentric Braided Golden Straw Sun-Hat (zero plastic specular, authentic woven reed fibers!)
      float rCyl = length(vLocalPos.xz);
      float rStraw = rCyl + max(0.0, vLocalPos.y) * 0.52;
      float angHat = atan(vLocalPos.z, vLocalPos.x);

      // Concentric braided straw coils + over/under diagonal reed plaiting + per-stalk wheat variation
      float braidCoil  = sin(rStraw * 1520.0 + sin(angHat * 14.0) * 0.55) * 0.5 + 0.5;
      float crossPlait = sin(angHat * 108.0 + rStraw * 860.0) * 0.5 + 0.5;
      float reedFiber  = sin(angHat * 220.0 - rStraw * 320.0) * 0.5 + 0.5;
      float stalkTint  = vnoise2(vec2(rStraw * 210.0, angHat * 22.0));

      float weaveRelief = (braidCoil - 0.5) * 0.26 + (crossPlait - 0.5) * 0.18 + (reedFiber - 0.5) * 0.08;
      // Soft ambient crease around the indigo ribbon junction (rCyl ~ 0.0152)
      float ribbonCreaseAo = mix(0.66, 1.0, smoothstep(0.0012, 0.0068, abs(rCyl - 0.0152)));

      vec3 oatHighlight = vec3(0.962, 0.902, 0.715); // Bleached sunlit oat straw (#F5E6B6)
      vec3 goldenWheat  = mix(vec3(0.855, 0.718, 0.432), vec3(0.895, 0.768, 0.485), stalkTint);
      vec3 toastedSienna = vec3(0.688, 0.508, 0.268); // Warm raw-sienna shaded straw
      vec3 coolUmber    = vec3(0.455, 0.368, 0.228);  // Shaded olive-umber underside/crevice

      float strawLight = clamp(
        (0.38 + 0.52 * smoothstep(-0.22, 0.62, ndl + weaveRelief * 0.85) * mix(0.24, 1.0, sunVis) + 0.18 * skyUp) *
          ribbonCreaseAo,
        0.0,
        1.0
      );
      vec3 strawCol = mix(coolUmber, toastedSienna, smoothstep(0.10, 0.42, strawLight));
      strawCol = mix(strawCol, goldenWheat, smoothstep(0.36, 0.72, strawLight));
      strawCol = mix(strawCol, oatHighlight, smoothstep(0.70, 0.96, strawLight) * directSunPatch);

      // Subtle dark woven-groove shadow between concentric straw braids
      float groove = (1.0 - smoothstep(0.15, 0.52, braidCoil)) * 0.15 + (1.0 - smoothstep(0.18, 0.55, crossPlait)) * 0.10;
      strawCol *= 1.0 - groove;
      col = strawCol + (paperMicro - 0.5) * 0.025;
    }

    gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
  }
`;

// ============================================================================
// Soft Underwater Contact / Koi / Duckweed Drop-Shadow Shader
// ============================================================================

const DROP_SHADOW_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    #ifdef USE_INSTANCING
      wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
    #endif
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const DROP_SHADOW_FRAG = /* glsl */ `
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    float r = length((vUv - vec2(0.5)) * 2.0);
    float a = (1.0 - smoothstep(0.15, 1.0, r)) * uOpacity;
    if (a < 0.005) discard;
    gl_FragColor = vec4(0.03, 0.08, 0.08, a);
  }
`;

// ============================================================================
// Optical Screen-Space Refractive & Beer-Lambert Painterly Water Surface Shader
// ============================================================================

const WATER_SURFACE_VERT = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec4 vClipPos;
  varying float vWaterViewZ;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vec4 vp = viewMatrix * wp;
    vWaterViewZ = -vp.z;
    vClipPos = projectionMatrix * vp;
    gl_Position = vClipPos;
  }
`;

const WATER_SURFACE_FRAG = /* glsl */ `
  uniform sampler2D tUnderwater;
  uniform sampler2D tUnderwaterDepth;
  uniform sampler2D tSunShadow;
  uniform mat4 uShadowVP;
  uniform float uTime;
  uniform float uNear;
  uniform float uFar;
  uniform float uBitePulse;
  uniform vec2 uToeL;
  uniform vec2 uToeR;
  uniform vec2 uBobber;
  uniform vec2 uKoiMain;

  varying vec3 vWorldPos;
  varying vec4 vClipPos;
  varying float vWaterViewZ;

  ${SHARED_GOUACHE_GLSL}

  float linearizeDepth(float d) {
    float zNdc = d * 2.0 - 1.0;
    return (2.0 * uNear * uFar) / (uFar + uNear - zNdc * (uFar - uNear));
  }

  vec3 evalWaterWave(vec2 p, float t) {
    float e = 0.012;
    float h0 = sin(p.x * 15.0 - p.y * 21.0 - t * 1.65) * 0.45
             + sin(p.x * 26.0 + p.y * 17.0 - t * 2.10) * 0.28
             + cos(p.x * 9.0 - p.y * 13.0 + t * 1.15) * 0.27;
    float hx = sin((p.x + e) * 15.0 - p.y * 21.0 - t * 1.65) * 0.45
             + sin((p.x + e) * 26.0 + p.y * 17.0 - t * 2.10) * 0.28
             + cos((p.x + e) * 9.0 - p.y * 13.0 + t * 1.15) * 0.27;
    float hy = sin(p.x * 15.0 - (p.y + e) * 21.0 - t * 1.65) * 0.45
             + sin(p.x * 26.0 + (p.y + e) * 17.0 - t * 2.10) * 0.28
             + cos(p.x * 9.0 - (p.y + e) * 13.0 + t * 1.15) * 0.27;
    return vec3(h0, (hx - h0) / e, (hy - h0) / e);
  }

  // Razor-thin, organically broken hand-drawn cream-ink calligraphic ripple arcs (@lifelikeone signature!)
  float evalCalligraphicRipples(vec2 p, vec2 center, vec2 stretch, float t, float minR, float maxR, float phaseOff, float strength) {
    vec2 dp = (p - center) * stretch;
    float ang = atan(dp.y, dp.x);
    float wob = sin(ang * 4.0 + t * 1.1) * 0.0012 + cos(ang * 3.0 - t * 0.85) * 0.0009;
    float d = length(dp) + wob;
    if (d > maxR + 0.004) return 0.0;

    float accum = 0.0;
    for (int i = 0; i < 2; i++) {
      float cyc = fract(t * 0.29 + phaseOff + float(i) * 0.50);
      float rRing = mix(minR, maxR, cyc);
      float halfWidth = mix(0.00075, 0.00125, cyc);
      float ring = 1.0 - smoothstep(halfWidth * 0.28, halfWidth, abs(d - rRing));
      // Break circle into delicate hand-drawn Ghibli ink arcs rather than thick closed bullseye targets!
      float arcBreak = smoothstep(0.28, 0.55, vnoise2(vec2(ang * 2.3 + float(i) * 4.1, cyc * 2.8 - t * 0.25)));
      float env = smoothstep(0.0, 0.12, cyc) * pow(1.0 - cyc, 1.35);
      accum = max(accum, ring * arcBreak * env);
    }
    return accum * strength;
  }

  float chassisRoundedBoxSdf(vec2 xz) {
    vec2 center = vec2(0.0, 0.005);
    vec2 halfExt = vec2(0.488, 0.233) - vec2(0.014);
    vec2 q = abs(xz - center) - halfExt;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.014;
  }

  void main() {
    vec2 screenUv = (vClipPos.xy / vClipPos.w) * 0.5 + 0.5;
    vec2 xz = vWorldPos.xz;
    float paperMicro = evalPaperMicroGrain();

    vec3 wv = evalWaterWave(xz, uTime);
    vec2 waveGrad = wv.yz;

    float dKoi = length(xz - uKoiMain);
    waveGrad += normalize(xz - uKoiMain + vec2(1e-4)) * sin(dKoi * 85.0 - uTime * 4.5) * exp(-dKoi * 18.0) * 2.2;

    vec2 refrOffset = clamp(waveGrad * 0.00024, vec2(-0.0032), vec2(0.0032));
    vec2 refrUv = clamp(screenUv + refrOffset, vec2(0.002), vec2(0.998));
    float refrDepthSample = texture2D(tUnderwaterDepth, refrUv).x;
    float refrViewZ = linearizeDepth(refrDepthSample);

    vec2 finalUv = refrUv;
    float underViewZ = refrViewZ;
    if (refrViewZ < vWaterViewZ - 0.0005) {
      finalUv = screenUv;
      underViewZ = linearizeDepth(texture2D(tUnderwaterDepth, screenUv).x);
    }

    vec3 underCol = texture2D(tUnderwater, finalUv).rgb;
    float waterDepth = max(0.0, (underViewZ - vWaterViewZ) * 0.62);

    // Real-time directional shadow cast by keyboard bezel, moss & DeepSeek娘's legs onto the water!
    float waterSunVis = evalSunShadow(tSunShadow, uShadowVP, vWorldPos, vec3(0.0, 1.0, 0.0));
    float pondCanopy  = evalOldWorldCanopySun(xz, uTime);

    // Soft dappled underwater gouache sun caustics (attenuated cleanly inside cast shadows!)
    float causA = fbm2(xz * 15.5 + waveGrad * 0.035 + vec2(uTime * 0.14, -uTime * 0.11));
    float causB = vnoise2(xz * 32.0 - vec2(uTime * 0.19, uTime * 0.15));
    float causticPatch = smoothstep(0.46, 0.78, causA * 0.65 + causB * 0.35) * mix(0.20, 1.0, waterSunVis);
    float shallowMask = exp(-waterDepth * 22.0);
    underCol *= 1.0 + causticPatch * 0.25 * (0.35 + 0.65 * shallowMask);

    // Physical Beer-Lambert absorption + multi-hue gouache pond scattering (warm olive-jade shallows -> deep Prussian teal)
    float washWater = fbmWarped2(xz * 8.5 + vec2(uTime * 0.04, -uTime * 0.03));
    vec3 absorb = exp(-waterDepth * vec3(16.2, 8.0, 10.2));
    vec3 scatterShallow = mix(vec3(0.23, 0.43, 0.36), vec3(0.32, 0.50, 0.38), pondCanopy * washWater);
    vec3 scatterDeep    = mix(vec3(0.095, 0.245, 0.275), vec3(0.145, 0.315, 0.318), washWater);
    vec3 waterBodyTint  = mix(scatterDeep, scatterShallow, exp(-waterDepth * 25.0)) * mix(0.76, 1.0, waterSunVis);
    vec3 col = underCol * absorb + waterBodyTint * (1.0 - absorb);

    // Smooth Hand-Brushed Gouache Cerulean & Viridian Surface Strokes (100% free of blocky floor(xz) squares!)
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    vec3 waterNormal = normalize(vec3(-waveGrad.x * 0.045, 1.0, -waveGrad.y * 0.045));
    float fresnel = pow(1.0 - clamp(dot(waterNormal, viewDir), 0.0, 1.0), 2.8);

    float brushField = fbmWarped2(vec2(xz.x * 7.2 - xz.y * 10.5 + uTime * 0.14, xz.x * 3.0 + xz.y * 4.6 - uTime * 0.09));
    float fineBrush  = fbm2(vec2(xz.x * 38.0 - xz.y * 52.0 + uTime * 0.35, xz.x * 16.0 + xz.y * 22.0));
    float streakWave = sin(xz.x * 23.0 - xz.y * 33.0 + brushField * 5.4 - uTime * 1.35) * 0.5 + 0.5;
    float skyBrush   = smoothstep(0.69, 0.94, streakWave * 0.68 + brushField * 0.34 + (fineBrush - 0.5) * 0.16) * mix(0.32, 1.0, waterSunVis);

    vec3 skyReflTone = mix(vec3(0.26, 0.46, 0.52), vec3(0.37, 0.58, 0.63), brushField);
    vec3 glintCrest  = vec3(0.66, 0.82, 0.80);
    col = mix(col, skyReflTone, clamp(fresnel * 0.54 + brushField * 0.11, 0.0, 0.48) * mix(0.72, 1.0, waterSunVis));
    col = mix(col, glintCrest, skyBrush * 0.26);
    col += (paperMicro - 0.5) * 0.014;

    // Wet Chassis Waterline Meniscus & Mossy Reflection hugging the Keyboard Bezel
    float cSdf = chassisRoundedBoxSdf(xz);
    if (cSdf > -0.002 && cSdf < 0.052) {
      float bezelShadow = exp(-max(0.0, cSdf) * 52.0);
      col *= mix(1.0, 0.72, bezelShadow);
      float meniscusWob = (vnoise2(xz * 85.0 + uTime * 0.7) - 0.5) * 0.0020;
      float meniscusBreak = smoothstep(0.28, 0.62, vnoise2(xz * 42.0 - uTime * 0.3));
      float meniscus = (1.0 - smoothstep(0.0005, 0.0022, abs(cSdf - 0.0020 + meniscusWob))) * meniscusBreak;
      col = mix(col, vec3(0.78, 0.88, 0.83), meniscus * 0.48);
    }

    // Delicate Calligraphic Ripples: crisp micro-meniscus around each shoe + unified gentle elliptical arcs + bobber rings!
    vec2 feetCenter = (uToeL + uToeR) * 0.5;
    float shoeKissL = 1.0 - smoothstep(0.0006, 0.0018, abs(length((xz - uToeL) * vec2(1.0, 1.18)) - 0.0115));
    float shoeKissR = 1.0 - smoothstep(0.0006, 0.0018, abs(length((xz - uToeR) * vec2(1.0, 1.18)) - 0.0110));
    float shoeMeniscus = max(shoeKissL, shoeKissR) * smoothstep(0.25, 0.65, vnoise2(xz * 120.0 + uTime * 0.8)) * 0.68;

    float rFeet = evalCalligraphicRipples(xz, feetCenter, vec2(0.88, 1.14), uTime, 0.019, 0.072, 0.05, 0.82);
    float rBob  = evalCalligraphicRipples(
      xz,
      uBobber,
      vec2(0.94, 1.08),
      uTime * (1.0 + uBitePulse * 0.55),
      0.008,
      0.058 + uBitePulse * 0.038,
      0.43,
      0.52 + uBitePulse * 0.44
    );
    float ripples = clamp(max(max(shoeMeniscus, rFeet), rBob), 0.0, 1.0);
    col = mix(col, vec3(0.89, 0.94, 0.88), ripples * 0.78);

    gl_FragColor = vec4(col, 0.25);
  }
`;

// ============================================================================
// Post-Processing Master Composite + 4-Pass Process Breakdown Diagonal Wipe
// ============================================================================

const POST_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const COMPOSITE_FRAG = /* glsl */ `
  uniform sampler2D tScene;
  uniform sampler2D tNormalAo;
  uniform sampler2D tDepth;
  uniform vec2 uResolution;
  uniform float uNear;
  uniform float uFar;
  uniform float uTime;
  uniform float uDisplayMode; // 0=Final, 1=Clay AO, 2=Normals, 3=Stipple Blockout, 4=Animated Diagonal Wipe!

  varying vec2 vUv;

  float hash21c(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
    return fract(p.x * p.y);
  }

  float vnoise2c(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21c(i), hash21c(i + vec2(1.0, 0.0)), u.x),
      mix(hash21c(i + vec2(0.0, 1.0)), hash21c(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float linearDepth(float d) {
    float zNdc = d * 2.0 - 1.0;
    return (2.0 * uNear * uFar) / (uFar + uNear - zNdc * (uFar - uNear));
  }

  // Evaluate final Living Illustration frame at uv (with G-buffer Normal+Depth charcoal contours & paper tooth)
  vec3 evalFinalIllustration(vec2 uv, vec2 px, float paperTooth, float fineGrain) {
    vec4 sceneSample = texture2D(tScene, uv);
    vec3 col = sceneSample.rgb;

    // Water surface pixels carry alpha == 0.25, while all above-water dry objects carry alpha == 1.0!
    // Masking post-outlines by dryC completely eliminates unrefracted ghost wireframes floating over underwater keycaps & koi!
    float dryC  = step(0.60, sceneSample.a);
    float dryTL = step(0.60, texture2D(tScene, uv + px * vec2(-1.0,  1.0)).a);
    float dryTR = step(0.60, texture2D(tScene, uv + px * vec2( 1.0,  1.0)).a);
    float dryBL = step(0.60, texture2D(tScene, uv + px * vec2(-1.0, -1.0)).a);
    float dryBR = step(0.60, texture2D(tScene, uv + px * vec2( 1.0, -1.0)).a);
    // Allow silhouette outline right along the dry-to-water boundary while blocking 100% of underwater-only G-buffer lines!
    float anyDryNeighbor = max(dryC, max(max(dryTL, dryTR), max(dryBL, dryBR)));

    // 4-Tap Roberts-Cross on True G-Buffer Surface Normals + Relative Eye-Depth Discontinuity!
    vec4 naTL = texture2D(tNormalAo, uv + px * vec2(-0.85,  0.85));
    vec4 naTR = texture2D(tNormalAo, uv + px * vec2( 0.85,  0.85));
    vec4 naBL = texture2D(tNormalAo, uv + px * vec2(-0.85, -0.85));
    vec4 naBR = texture2D(tNormalAo, uv + px * vec2( 0.85, -0.85));

    float normEdge = length(naTR.rgb - naBL.rgb) + length(naTL.rgb - naBR.rgb);

    float dC  = linearDepth(texture2D(tDepth, uv).x);
    float dTL = linearDepth(texture2D(tDepth, uv + px * vec2(-1.0,  1.0)).x);
    float dTR = linearDepth(texture2D(tDepth, uv + px * vec2( 1.0,  1.0)).x);
    float dBL = linearDepth(texture2D(tDepth, uv + px * vec2(-1.0, -1.0)).x);
    float dBR = linearDepth(texture2D(tDepth, uv + px * vec2( 1.0, -1.0)).x);
    float depthEdge = (abs(dTR - dBL) + abs(dTL - dBR)) / max(0.25, dC);

    float nibMod = 0.72 + 0.48 * paperTooth;

    // Delicate colored-pencil / gouache pigment contours tinted by local material hue (NEVER harsh uniform black cartoon ink!)
    float creaseInk = smoothstep(0.28, 0.74, normEdge * nibMod) * 0.36 * dryC;
    float silhInk   = smoothstep(0.0055, 0.0195, depthEdge * nibMod) * 0.60 * anyDryNeighbor;
    float inkAmt    = max(creaseInk, silhInk);

    vec3 localPigment = col * col * vec3(0.40, 0.42, 0.36);
    vec3 inkCol = mix(localPigment, vec3(0.145, 0.172, 0.142), 0.32);
    col = mix(col, inkCol, clamp(inkAmt, 0.0, 0.72));

    // Cold-press watercolor cotton paper tooth + ultra-subtle filmic warmth
    col += (paperTooth - 0.5) * 0.022 + (fineGrain - 0.5) * 0.011;

    // Gentle museum print vignette
    vec2 vd = uv - vec2(0.5);
    col *= clamp(1.0 - dot(vd, vd) * 0.15, 0.88, 1.0);
    return col;
  }

  // Pass 03: Soft Matte Warm-Beige Clay + Crevice Ambient Occlusion Pass (@lifelikeone step_39_shot_4!)
  vec3 evalClayPass(vec2 uv, vec2 px, float paperTooth) {
    float shade = texture2D(tNormalAo, uv).a;
    float dC  = linearDepth(texture2D(tDepth, uv).x);
    float dTR = linearDepth(texture2D(tDepth, uv + px).x);
    float dBL = linearDepth(texture2D(tDepth, uv - px).x);
    float sil = smoothstep(0.005, 0.020, abs(dTR - dBL) / max(0.25, dC)) * 0.28;
    vec3 clayLight = vec3(0.845, 0.822, 0.768);
    vec3 clayDark  = vec3(0.275, 0.268, 0.242);
    vec3 col = mix(clayDark, clayLight, smoothstep(0.10, 0.98, shade));
    col = mix(col, clayDark * 0.65, sil);
    col += (paperTooth - 0.5) * 0.018;
    return col;
  }

  // Pass 02: Pink/Magenta/Cyan Sculpted Surface Normals Pass (@lifelikeone step_39_shot_3!)
  vec3 evalNormalPass(vec2 uv) {
    vec3 n = texture2D(tNormalAo, uv).rgb;
    // Slight pastel normal-map boost matching Three.js MeshNormalMaterial sRGB look
    return clamp(pow(max(n, vec3(0.0)), vec3(0.88)) * vec3(1.04, 0.98, 1.06), 0.0, 1.0);
  }

  // Pass 01: Coarse Stochastic Stipple / Dithered Mossy-Stone Blockout (@lifelikeone step_39_shot_2!)
  vec3 evalStipplePass(vec2 uv, float fineGrain) {
    vec3 finalCol = texture2D(tScene, uv).rgb;
    float shade = texture2D(tNormalAo, uv).a;
    vec2 cell = floor(uv * uResolution * 0.42);
    float dither = hash21c(cell);
    float band = floor( clamp(shade + (dither - 0.5) * 0.55, 0.0, 0.999) * 4.0 ) / 3.0;
    vec3 mossyTint = mix(vec3(0.13, 0.17, 0.13), vec3(0.68, 0.69, 0.58), band);
    return mix(mossyTint, finalCol * (0.65 + 0.70 * dither), 0.36) + (fineGrain - 0.5) * 0.08;
  }

  vec3 getStageColor(int stage, vec2 uv, vec2 px, float paperTooth, float fineGrain) {
    if (stage == 0) return evalStipplePass(uv, fineGrain);
    if (stage == 1) return evalNormalPass(uv);
    if (stage == 2) return evalClayPass(uv, px, paperTooth);
    return evalFinalIllustration(uv, px, paperTooth, fineGrain);
  }

  void main() {
    vec2 uv = vUv;
    vec2 px = 1.0 / max(uResolution, vec2(64.0));

    float paperTooth = vnoise2c(uv * uResolution * 0.16) * 0.6 + vnoise2c(uv * uResolution * 0.42) * 0.4;
    // Ultra-subtle 8fps living paper shimmer (calm & non-distracting!)
    float boilTick = floor(uTime * 8.0) * 17.13;
    float fineGrain = hash21c(floor(uv * uResolution) + boilTick);

    vec3 outCol;
    if (uDisplayMode < 0.5) {
      outCol = evalFinalIllustration(uv, px, paperTooth, fineGrain);
    } else if (uDisplayMode < 1.5) {
      outCol = evalClayPass(uv, px, paperTooth);
    } else if (uDisplayMode < 2.5) {
      outCol = evalNormalPass(uv);
    } else if (uDisplayMode < 3.5) {
      outCol = evalStipplePass(uv, fineGrain);
    } else {
      // Mode 4: Exact @lifelikeone Top-Left -> Bottom-Right Diagonal Process Breakdown Wipe!
      // Cycles smoothly through 0(Stipple) -> 1(Normal) -> 2(Clay AO) -> 3(Final Gouache) -> hold on Final!
      float diag = (uv.x * 0.62 + (1.0 - uv.y) * 0.38); // 0 at top-left, 1 at bottom-right
      float loopT = mod(uTime * 0.42, 4.6);
      int curStage = 3;
      int nextStage = 3;
      float wipePos = 2.0;

      if (loopT < 1.0) {
        curStage = 0; nextStage = 1; wipePos = loopT * 1.25 - 0.12;
      } else if (loopT < 2.0) {
        curStage = 1; nextStage = 2; wipePos = (loopT - 1.0) * 1.25 - 0.12;
      } else if (loopT < 3.0) {
        curStage = 2; nextStage = 3; wipePos = (loopT - 2.0) * 1.25 - 0.12;
      } else if (loopT < 3.85) {
        // Hold pure Final Living Illustration so viewer savors the finished wallpaper
        curStage = 3; nextStage = 3; wipePos = 2.0;
      } else {
        curStage = 3; nextStage = 0; wipePos = ((loopT - 3.85) / 0.75) * 1.25 - 0.12;
      }

      vec3 cBefore = getStageColor(curStage, uv, px, paperTooth, fineGrain);
      vec3 cAfter  = getStageColor(nextStage, uv, px, paperTooth, fineGrain);
      float mask = 1.0 - smoothstep(wipePos - 0.014, wipePos + 0.014, diag);
      float wipeLine = exp(-pow((diag - wipePos) / 0.0045, 2.0)) * (curStage == nextStage ? 0.0 : 1.0);
      outCol = mix(cBefore, cAfter, mask) + vec3(0.96, 0.93, 0.78) * wipeLine * 0.55;
    }

    gl_FragColor = vec4(clamp(outCol, 0.0, 1.0), 1.0);
  }
`;

// ============================================================================
// High-Craft Pillow-Beveled & Spherical-Dished Keycap Geometry Builder
// ============================================================================

function createPillowBeveledKeycapGeo(
  w: number,
  d: number,
  h: number,
  rowIdx: number,
  isSpace: boolean,
  cellIdx: number,
): THREE.BufferGeometry {
  // Smooth rounded-corner + 3-ring top pillow bevel + spherical finger dish!
  // Produces smooth normal gradients matching @lifelikeone's Pass 2 Normal GIF!
  const COLS = 12;
  const ROWS = 8;
  const col = cellIdx % COLS;
  const row = Math.floor(cellIdx / COLS);
  const u0 = (col + 0.08) / COLS;
  const u1 = (col + 0.92) / COLS;
  const vTop = 1.0 - (row + 0.08) / ROWS;
  const vBot = 1.0 - (row + 0.92) / ROWS;
  const uBlank = (col + 0.90) / COLS;
  const vBlank = 1.0 - (row + 0.90) / ROWS;

  const rowSlants = [-0.0024, -0.0018, -0.0008, 0.0, 0.0014, isSpace ? -0.0012 : 0.0012];
  const slant = rowSlants[Math.min(5, rowIdx)];

  // Perimeter samples around rounded rectangle (4 corners x 5 arc steps = 20 perimeter columns)
  const ARC_STEPS = 4; // 5 verts per corner -> 20 verts per ring
  const N_PERIM = (ARC_STEPS + 1) * 4;

  // Profile rings from skirt bottom (s=0) up to inner dish rim (s=5):
  // [insetFrac, heightFrac, cornerRad, creviceAo, isTopUv]
  const baseInset = 0.0068; // Taper from wide skirt base to sculpted top!
  const profiles: [number, number, number, number, boolean][] = [
    [0.0, 0.00, 0.0052, 0.24, false], // 0: Skirt base (deep crevice AO = 0.24!)
    [0.26, 0.34, 0.0056, 0.62, false], // 1: Lower skirt
    [0.62, 0.76, 0.0062, 0.90, false], // 2: Upper skirt shoulder
    [0.82, 0.91, 0.0065, 0.98, false], // 3: Outer pillow bevel fillet
    [0.95, 0.985, 0.0066, 1.00, true], // 4: Inner pillow bevel rim
    [1.00, 1.00, 0.0066, 1.00, true],  // 5: Outer dish boundary
  ];

  const pos: number[] = [];
  const uvs: number[] = [];
  const aos: number[] = [];
  const idx: number[] = [];

  const ringAngles: number[] = [];
  const cornerSigns: [number, number][] = [
    [1, 1],   // Front-Right (+X, +Z)
    [-1, 1],  // Front-Left  (-X, +Z)
    [-1, -1], // Back-Left   (-X, -Z)
    [1, -1],  // Back-Right  (+X, -Z)
  ];
  const baseAngles = [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5];
  const cornerMapping: { sx: number; sz: number; ang: number }[] = [];
  for (let c = 0; c < 4; c++) {
    for (let s = 0; s <= ARC_STEPS; s++) {
      const ang = baseAngles[c] + (s / ARC_STEPS) * (Math.PI * 0.5);
      ringAngles.push(ang);
      cornerMapping.push({ sx: cornerSigns[c][0], sz: cornerSigns[c][1], ang });
    }
  }

  const topDishW = Math.max(0.014, w * 0.5 - baseInset);
  const topDishD = Math.max(0.014, d * 0.5 - baseInset);

  for (let r = 0; r < profiles.length; r++) {
    const [inF, hF, cRadRaw, ao, useTopUv] = profiles[r];
    const hw = Math.max(0.008, w * 0.5 - baseInset * inF);
    const hd = Math.max(0.008, d * 0.5 - baseInset * inF);
    const cRad = Math.min(cRadRaw, Math.min(hw, hd) * 0.68);

    for (let k = 0; k < N_PERIM; k++) {
      const cm = cornerMapping[k];
      const px = cm.sx * (hw - cRad) + Math.cos(cm.ang) * cRad;
      const pz = cm.sz * (hd - cRad) + Math.sin(cm.ang) * cRad;

      // Apply ergonomic row slant + convex spacebar vs concave cylindrical/spherical keycap dish
      const zNorm = pz / Math.max(0.008, hd);
      let py = h * hF + slant * zNorm * hF;
      if (isSpace && hF > 0.85) {
        py += (1.0 - zNorm * zNorm) * 0.0022 * ((hF - 0.85) / 0.15);
      }

      pos.push(px, py, pz);
      aos.push(ao);

      if (useTopUv) {
        const uu = THREE.MathUtils.clamp((px / (topDishW * 2.0)) + 0.5, 0.0, 1.0);
        const vv = THREE.MathUtils.clamp(0.5 - (pz / (topDishD * 2.0)), 0.0, 1.0);
        uvs.push(
          THREE.MathUtils.lerp(u0, u1, uu),
          THREE.MathUtils.lerp(vBot, vTop, vv),
        );
      } else {
        uvs.push(uBlank, vBlank);
      }
    }
  }

  // Add inner concave finger-dish ring (ring 6) + dish center vertex so normals curve smoothly across the entire top!
  const dishDepth = isSpace ? -0.0016 : 0.0024;
  const innerScale = 0.52;
  const ring6Start = profiles.length * N_PERIM;
  for (let k = 0; k < N_PERIM; k++) {
    const srcBase = (profiles.length - 1) * N_PERIM + k;
    const px = pos[srcBase * 3] * innerScale;
    const pz = pos[srcBase * 3 + 2] * innerScale;
    const zNorm = pz / Math.max(0.008, topDishD);
    const py = h + slant * zNorm - dishDepth * 0.72;
    pos.push(px, py, pz);
    aos.push(1.0);
    const uu = THREE.MathUtils.clamp((px / (topDishW * 2.0)) + 0.5, 0.0, 1.0);
    const vv = THREE.MathUtils.clamp(0.5 - (pz / (topDishD * 2.0)), 0.0, 1.0);
    uvs.push(
      THREE.MathUtils.lerp(u0, u1, uu),
      THREE.MathUtils.lerp(vBot, vTop, vv),
    );
  }

  const centerIdx = ring6Start + N_PERIM;
  pos.push(0, h - dishDepth, 0);
  aos.push(1.0);
  uvs.push((u0 + u1) * 0.5, (vBot + vTop) * 0.5);

  // Stitch side + bevel + dish rings (0..6)
  const totalRings = profiles.length + 1;
  for (let r = 0; r < totalRings - 1; r++) {
    const b0 = r * N_PERIM;
    const b1 = (r + 1) * N_PERIM;
    for (let k = 0; k < N_PERIM; k++) {
      const kn = (k + 1) % N_PERIM;
      // Outward CCW winding when viewed from outside/+Y!
      idx.push(b0 + k, b1 + kn, b0 + kn);
      idx.push(b0 + k, b1 + k, b1 + kn);
    }
  }

  // Stitch inner dish ring (ring 6) to center vertex
  for (let k = 0; k < N_PERIM; k++) {
    const kn = (k + 1) % N_PERIM;
    idx.push(ring6Start + k, centerIdx, ring6Start + kn);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute("aCreviceAo", new THREE.Float32BufferAttribute(aos, 1));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Rounded beveled solid keyboard chassis geometry (widened front bezel shelf z1 = 0.238 so angler & hat have zero keycap collision!)
function createBeveledChassisGeometry(): THREE.BufferGeometry {
  // Outer bounds: X in [-0.488, +0.488], Z in [-0.228, +0.238], Y in [-0.030, +0.0288]
  // Inner recessed switch plate well: X in [-0.454, +0.454], Z in [-0.194, +0.184], floor Y = +0.011
  const shape = new THREE.Shape();
  const x0 = -0.488, x1 = 0.488, z0 = -0.228, z1 = 0.238, r = 0.016;
  shape.moveTo(x0 + r, z0);
  shape.lineTo(x1 - r, z0);
  shape.quadraticCurveTo(x1, z0, x1, z0 + r);
  shape.lineTo(x1, z1 - r);
  shape.quadraticCurveTo(x1, z1, x1 - r, z1);
  shape.lineTo(x0 + r, z1);
  shape.quadraticCurveTo(x0, z1, x0, z1 - r);
  shape.lineTo(x0, z0 + r);
  shape.quadraticCurveTo(x0, z0, x0 + r, z0);

  // Hole for recessed switch well (we build the recessed plate separately at y = +0.011)
  const hole = new THREE.Path();
  const hx0 = -0.454, hx1 = 0.454, hz0 = -0.194, hz1 = 0.184, hr = 0.006;
  hole.moveTo(hx0 + hr, hz0);
  hole.lineTo(hx0 + hr, hz0);
  hole.lineTo(hx1 - hr, hz0);
  hole.quadraticCurveTo(hx1, hz0, hx1, hz0 + hr);
  hole.lineTo(hx1, hz1 - hr);
  hole.quadraticCurveTo(hx1, hz1, hx1 - hr, hz1);
  hole.lineTo(hx0 + hr, hz1);
  hole.quadraticCurveTo(hx0, hz1, hx0, hz1 - hr);
  hole.lineTo(hx0, hz0 + hr);
  hole.quadraticCurveTo(hx0, hz0, hx0 + hr, hz0);
  shape.holes.push(hole);

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: 0.052,
    bevelEnabled: true,
    bevelThickness: 0.0038,
    bevelSize: 0.0038,
    bevelSegments: 3,
    curveSegments: 10,
  });
  // Extrude runs along +Z -> rotate -90 deg around X so Y is up, and note Y_2d maps to -Z_3d -> flip Z so front/back match!
  extrude.rotateX(Math.PI * 0.5);
  // After rotateX(+90 deg): (x, y_2d, z_ext) -> (x, -z_ext, y_2d)!
  // Shift Y by +0.025 so top bezel lip sits cleanly at y = +0.0288 and base extends down to y = -0.030!
  extrude.translate(0, 0.025, 0);
  extrude.computeVertexNormals();
  return extrude;
}

// ============================================================================
// Gentle Procedural Stream Ambience & Vintage Tactile Switch WebAudio Engine
// ============================================================================

class OldWorldSoundEngine {
  private ctx: AudioContext | null = null;
  private streamGain: GainNode | null = null;
  enabled = false;

  toggle(): boolean {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this._startGentleStream();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    this.enabled = !this.enabled;
    if (this.streamGain && this.ctx) {
      this.streamGain.gain.setTargetAtTime(this.enabled ? 0.055 : 0.0, this.ctx.currentTime, 0.35);
    }
    return this.enabled;
  }

  private _startGentleStream(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 3;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2) * 0.35;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = 620;
    filter.Q.value = 0.85;

    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.18;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 180;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    this.streamGain = this.ctx.createGain();
    this.streamGain.gain.value = 0.0;
    src.connect(filter);
    filter.connect(this.streamGain);
    this.streamGain.connect(this.ctx.destination);
    src.start();
  }

  playKeyThockAndRipple(pitchSeed = 0.5, isWaterRipple = false): void {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this._startGentleStream();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    const now = this.ctx.currentTime;

    // Warm POM / Vintage PBT mechanical switch thock
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "triangle";
    const baseFreq = isWaterRipple ? 420 : 165 + pitchSeed * 52;
    osc.frequency.setValueAtTime(baseFreq * 1.45, now);
    osc.frequency.exponentialRampToValueAtTime(isWaterRipple ? 680 : 72, now + (isWaterRipple ? 0.11 : 0.055));

    gain.gain.setValueAtTime(isWaterRipple ? 0.06 : 0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + (isWaterRipple ? 0.14 : 0.065));

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }
}

// ============================================================================
// Main Old World Living Illustration Application
// ============================================================================

interface KeyRuntime {
  def: KeyDef;
  capMesh: THREE.Mesh | null;
  stemObj: THREE.Object3D | null;
  hitMesh: THREE.Mesh;
  restY: number;
  stemRestY: number;
  travel: number;
  vel: number;
  held: boolean;
  pitchSeed: number;
  cellIdx: number;
}

interface DuckweedPad {
  baseX: number;
  baseZ: number;
  scale: number;
  rotY: number;
  phase: number;
}

class OldWorldIllustrationApp {
  private canvas: HTMLCanvasElement;
  private frameEl: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(18.5, 16 / 9, 0.25, 12.0);
  private sound = new OldWorldSoundEngine();

  // Render Targets for 2048x2048 Soft Directional Sun Shadow + 4-Pass Living Illustration + Optical Water Refraction
  private sunShadowTarget: THREE.WebGLRenderTarget;
  private dummyShadowTex: THREE.DataTexture;
  private sunCam = new THREE.OrthographicCamera(-0.68, 0.62, 0.56, -0.56, 0.15, 3.2);
  private shadowVP = new THREE.Matrix4();
  private underwaterTarget: THREE.WebGLRenderTarget;
  private normalAoTarget: THREE.WebGLRenderTarget;
  private sceneTarget: THREE.WebGLRenderTarget;
  private postScene = new THREE.Scene();
  private postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private compositeMat: THREE.ShaderMaterial;

  private gouacheMaterials: THREE.ShaderMaterial[] = [];
  private waterMesh!: THREE.Mesh;
  private waterMat!: THREE.ShaderMaterial;
  private sunkenShadowInst!: THREE.InstancedMesh;
  private fishingLine!: THREE.Line;

  // Interactive Keyboard & Missing-Keycap Vintage Switches
  private keys: KeyRuntime[] = [];
  private keyByCode = new Map<string, KeyRuntime>();
  private keyByChar = new Map<string, KeyRuntime>();
  private keyByHitMesh = new Map<THREE.Object3D, KeyRuntime>();
  private hitMeshes: THREE.Object3D[] = [];
  private switchHousingProto: THREE.BufferGeometry | null = null;
  private switchStemProto: THREE.BufferGeometry | null = null;
  private pendingSwitchMounts: { rt: KeyRuntime; x: number; z: number }[] = [];

  // Angler, Rod, Toe Anchors, Bobber, Duckweed & Swimming 3D Koi
  private anglerHolder = new THREE.Group();
  private anglerHitMesh!: THREE.Mesh;
  private rodTipAnchor = new THREE.Object3D();
  private toeAnchorL = new THREE.Object3D();
  private toeAnchorR = new THREE.Object3D();
  private _tmpToeL = new THREE.Vector3();
  private _tmpToeR = new THREE.Vector3();
  private anglerBones: {
    spine?: THREE.Object3D;
    head?: THREE.Object3D;
    kneeL?: THREE.Object3D;
    kneeR?: THREE.Object3D;
    arms?: THREE.Object3D;
    whaleTail?: THREE.Object3D;
  } = {};
  private bobberGroup = new THREE.Group();
  private fishingLinePos = new Float32Array(9);
  private fishingLineGeo = new THREE.BufferGeometry();
  private bitePulse = 0;

  private koiHero: THREE.Mesh | null = null;
  private koiHeroShadow!: THREE.Mesh;
  private koiSub: THREE.Mesh | null = null;
  private koiSubShadow!: THREE.Mesh;

  private duckweeds: DuckweedPad[] = [];
  private duckweedInst!: THREE.InstancedMesh;
  private duckweedShadowInst!: THREE.InstancedMesh;
  private _dummy = new THREE.Object3D();

  // Camera framing & subtle damped user orbit
  private passMode: RenderPassMode = "final";
  private squareFrame = false;
  private userAzimuth = 0;
  private userElevation = 0;
  private targetAzimuth = 0;
  private targetElevation = 0;
  private zoomFactor = 1.0;
  private targetZoom = 1.0;
  private dragging = false;
  private dragStart = { x: 0, y: 0 };
  private dragMoved = false;

  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2(999, 999);
  private sunDir = new THREE.Vector3(-0.48, 0.77, 0.42).normalize();
  private lastTime = performance.now() * 0.001;
  private _tmpTip = new THREE.Vector3();

  constructor() {
    this.canvas = document.getElementById("ow-canvas") as HTMLCanvasElement;
    this.frameEl = document.getElementById("ow-canvas-frame") as HTMLElement;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      powerPreference: "high-performance",
    });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.setClearColor(0x1b3c3c, 1);

    // 1x1 dummy texture bound during Pass 0 to prevent WebGL2 DepthTexture feedback loops!
    this.dummyShadowTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    this.dummyShadowTex.needsUpdate = true;

    // 2048x2048 Float Depth Shadow Map aligned with @lifelikeone's warm upper-front-left canopy sun!
    const sunDepthTex = new THREE.DepthTexture(2048, 2048);
    sunDepthTex.type = THREE.FloatType;
    sunDepthTex.minFilter = THREE.NearestFilter;
    sunDepthTex.magFilter = THREE.NearestFilter;
    this.sunShadowTarget = new THREE.WebGLRenderTarget(2048, 2048, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: true,
      depthTexture: sunDepthTex,
    });
    const sunTarget = new THREE.Vector3(-0.12, 0.02, 0.16);
    this.sunCam.position.copy(sunTarget).addScaledVector(this.sunDir, 1.45);
    this.sunCam.lookAt(sunTarget);
    this.sunCam.updateProjectionMatrix();
    this.sunCam.updateMatrixWorld(true);
    this.shadowVP.multiplyMatrices(this.sunCam.projectionMatrix, this.sunCam.matrixWorldInverse);

    const depthTex = new THREE.DepthTexture(16, 16);
    depthTex.type = THREE.FloatType;
    depthTex.minFilter = THREE.NearestFilter;
    depthTex.magFilter = THREE.NearestFilter;

    this.underwaterTarget = new THREE.WebGLRenderTarget(16, 16, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      depthTexture: depthTex,
    });

    this.normalAoTarget = new THREE.WebGLRenderTarget(16, 16, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
    });

    const maxSamples = Math.min(4, this.renderer.capabilities.maxSamples || 0);
    this.sceneTarget = new THREE.WebGLRenderTarget(16, 16, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      samples: maxSamples,
      depthBuffer: true,
    });

    this.compositeMat = new THREE.ShaderMaterial({
      vertexShader: POST_VERT,
      fragmentShader: COMPOSITE_FRAG,
      uniforms: {
        tScene: { value: this.sceneTarget.texture },
        tNormalAo: { value: this.normalAoTarget.texture },
        tDepth: { value: this.underwaterTarget.depthTexture },
        uResolution: { value: new THREE.Vector2(1280, 720) },
        uNear: { value: this.camera.near },
        uFar: { value: this.camera.far },
        uTime: { value: 0 },
        uDisplayMode: { value: 0 },
      },
      depthTest: false,
      depthWrite: false,
    });

    const quadGeo = new THREE.BufferGeometry();
    quadGeo.setAttribute(
      "position",
      new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
    );
    quadGeo.setAttribute(
      "uv",
      new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2),
    );
    const quad = new THREE.Mesh(quadGeo, this.compositeMat);
    quad.frustumCulled = false;
    this.postScene.add(quad);

    this._buildFloodedPondAndWater();
    this._buildVintageKeyboardAndSunkenKeys();
    this._buildDuckweedAndBobber();
    this._loadBlenderSculptedAssets();
    this._bindInteractionsAndUi();
    this._handleResize();

    const ro = new ResizeObserver(() => this._handleResize());
    ro.observe(this.frameEl);
    requestAnimationFrame(() => this._tick());
  }

  private _makeGouacheMaterial(opts: {
    kind: number;
    map?: THREE.Texture | null;
    color?: number;
    koiSpeed?: number;
    koiPhase?: number;
    doubleSide?: boolean;
  }): THREE.ShaderMaterial {
    const mat = new THREE.ShaderMaterial({
      vertexShader: GOUACHE_VERT,
      fragmentShader: GOUACHE_FRAG,
      side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      uniforms: {
        uKind: { value: opts.kind },
        uTime: { value: 0 },
        uPassMode: { value: 0 },
        uHasMap: { value: opts.map ? 1.0 : 0.0 },
        tMap: { value: opts.map ?? null },
        tSunShadow: { value: this.sunShadowTarget.depthTexture },
        uShadowVP: { value: this.shadowVP },
        uBaseColor: { value: new THREE.Color(opts.color ?? 0xffffff) },
        uSunDir: { value: this.sunDir },
        uKoiSpeed: { value: opts.koiSpeed ?? 4.6 },
        uKoiPhase: { value: opts.koiPhase ?? 0.0 },
      },
    });
    this.gouacheMaterials.push(mat);
    return mat;
  }

  private _buildFloodedPondAndWater(): void {
    // 1. Wide Flooded Mossy Stone Riverbed (y = -0.082) -> 5-stratum non-overlapping pond height sandwich!
    const bedGeo = new THREE.PlaneGeometry(4.2, 4.2, 1, 1);
    bedGeo.rotateX(-Math.PI * 0.5);
    const bedMat = this._makeGouacheMaterial({ kind: 6, color: 0x1e3832 });
    const bedMesh = new THREE.Mesh(bedGeo, bedMat);
    bedMesh.position.y = -0.082;
    this.scene.add(bedMesh);

    // 2. Optical Screen-Space Refractive & Beer-Lambert Painterly Water Surface Plane (y = 0.000)
    const waterGeo = new THREE.PlaneGeometry(4.2, 4.2, 1, 1);
    waterGeo.rotateX(-Math.PI * 0.5);
    this.waterMat = new THREE.ShaderMaterial({
      vertexShader: WATER_SURFACE_VERT,
      fragmentShader: WATER_SURFACE_FRAG,
      blending: THREE.NoBlending,
      uniforms: {
        tUnderwater: { value: this.underwaterTarget.texture },
        tUnderwaterDepth: { value: this.underwaterTarget.depthTexture },
        tSunShadow: { value: this.sunShadowTarget.depthTexture },
        uShadowVP: { value: this.shadowVP },
        uTime: { value: 0 },
        uNear: { value: this.camera.near },
        uFar: { value: this.camera.far },
        uBitePulse: { value: 0 },
        uToeL: { value: new THREE.Vector2(-0.214, 0.242) },
        uToeR: { value: new THREE.Vector2(-0.228, 0.246) },
        uBobber: { value: new THREE.Vector2(-0.112, 0.362) },
        uKoiMain: { value: new THREE.Vector2(-0.18, 0.34) },
      },
    });
    this.waterMesh = new THREE.Mesh(waterGeo, this.waterMat);
    this.waterMesh.position.y = 0.0;
    this.scene.add(this.waterMesh);
  }

  private _paintVintageKeycapAtlas(keyList: { def: KeyDef; cellIdx: number }[]): THREE.CanvasTexture {
    const canvas = document.createElement("canvas");
    canvas.width = 2048;
    canvas.height = 2048;
    const ctx = canvas.getContext("2d")!;

    const COLS = 12;
    const ROWS = 8;
    const cw = canvas.width / COLS;
    const ch = canvas.height / ROWS;

    ctx.fillStyle = "#f7f3e8";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle organic gouache paper tooth speckles across PBT keycap tops
    let seed = 918273;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 18000; i++) {
      const gx = rand() * canvas.width;
      const gy = rand() * canvas.height;
      const alpha = 0.015 + rand() * 0.025;
      ctx.fillStyle = rand() > 0.5 ? `rgba(110,104,78,${alpha})` : `rgba(255,252,240,${alpha})`;
      ctx.fillRect(gx, gy, 2.2, 2.2);
    }

    for (const item of keyList) {
      const k = item.def;
      const col = item.cellIdx % COLS;
      const row = Math.floor(item.cellIdx / COLS);
      const x0 = col * cw;
      const y0 = row * ch;

      // Soft inner spherical dish highlight rim
      const grad = ctx.createRadialGradient(
        x0 + cw * 0.48,
        y0 + ch * 0.50,
        cw * 0.08,
        x0 + cw * 0.50,
        y0 + ch * 0.50,
        cw * 0.52,
      );
      grad.addColorStop(0, "rgba(232,226,208,0.22)");
      grad.addColorStop(1, "rgba(255,253,246,0.16)");
      ctx.fillStyle = grad;
      ctx.fillRect(x0 + 6, y0 + 6, cw - 12, ch - 12);

      // Clean blank swatch in bottom-right corner for bevel/skirt UVs
      ctx.fillStyle = "#f4efe2";
      ctx.fillRect(x0 + cw * 0.80, y0 + ch * 0.80, cw * 0.20, ch * 0.20);

      // Vintage Dye-Sub Charcoal-Olive PBT Typography (aspect-corrected so wide keys like SHIFT & CAPS never stretch!)
      ctx.save();
      ctx.fillStyle = "#2b3026";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      const aspectComp = 1.0 / Math.max(1.0, k.u * 0.88);
      ctx.translate(x0 + 26, y0 + 24);
      ctx.scale(aspectComp, 1.0);

      if (k.topLabel) {
        ctx.font = `600 32px "Segoe UI Variable Display", "Inter", sans-serif`;
        ctx.fillText(k.topLabel, 2, 0);
        ctx.font = `600 38px "Segoe UI Variable Display", "Inter", sans-serif`;
        ctx.fillText(k.mainLabel, 2, 42);
      } else if (k.mainLabel) {
        const isWord = k.mainLabel.length >= 3;
        ctx.font = `${isWord ? "600 34px" : "600 54px"} "Segoe UI Variable Display", "Inter", sans-serif`;
        ctx.fillText(k.mainLabel, 2, isWord ? 10 : 4);
      }
      ctx.restore();

      // Tactile F & J homing bar
      if (k.code === "KeyF" || k.code === "KeyJ") {
        ctx.fillStyle = "rgba(43,48,38,0.48)";
        ctx.fillRect(x0 + cw * 0.32, y0 + ch * 0.72, cw * 0.32, 5);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    tex.needsUpdate = true;
    return tex;
  }

  private _buildVintageKeyboardAndSunkenKeys(): void {
    const U = 0.060; // 60mm world pitch -> crisp sub-millimeter depth & contour precision!
    const startX = -7.5 * U; // -0.450

    // 1. Rounded Beveled Keyboard Chassis (half-submerged at y = 0.000 waterline!) + Recessed Switch Plate
    const chassisGeo = createBeveledChassisGeometry();
    const chassisMat = this._makeGouacheMaterial({ kind: 1, color: 0xcfc7ae });
    const chassisMesh = new THREE.Mesh(chassisGeo, chassisMat);
    this.scene.add(chassisMesh);

    const plateGeo = new THREE.PlaneGeometry(0.916, 0.386, 1, 1);
    plateGeo.rotateX(-Math.PI * 0.5);
    const plateMesh = new THREE.Mesh(plateGeo, chassisMat);
    plateMesh.position.set(0, 0.011, -0.004);
    this.scene.add(plateMesh);

    // Prepare key metadata first so we paint the 2048x2048 vintage dye-sub atlas
    const keyEntries: {
      def: KeyDef;
      rIdx: number;
      cx: number;
      cz: number;
      kw: number;
      kd: number;
      kh: number;
      cellIdx: number;
      pitchSeed: number;
    }[] = [];

    const rowZCoords = [-0.1608, -0.090, -0.030, 0.030, 0.090, 0.150];
    const rowHeights = [0.0325, 0.0315, 0.0295, 0.0285, 0.0298, 0.0310];

    let cellIdx = 0;
    KEYBOARD_ROWS.forEach((row, rIdx) => {
      let curU = 0;
      const cz = rowZCoords[rIdx];
      const kh = rowHeights[rIdx];
      row.forEach((def) => {
        const kw = def.u * U - 0.0044;
        const kd = U - 0.0044;
        const cx = startX + (curU + def.u * 0.5) * U;
        const pitchSeed = Math.min(1, Math.max(0, (curU / 15) * 0.75 + (rIdx / 6) * 0.25));
        keyEntries.push({ def, rIdx, cx, cz, kw, kd, kh, cellIdx, pitchSeed });
        curU += def.u + (def.gapAfter ?? 0);
        cellIdx++;
      });
    });

    const atlasTex = this._paintVintageKeycapAtlas(keyEntries);
    const keycapMat = this._makeGouacheMaterial({ kind: 0, map: atlasTex });

    // Invisible raycast hit material for missing-keycap switch wells
    const invHitMat = new THREE.MeshBasicMaterial({ visible: false });
    const geoByCode = new Map<string, THREE.BufferGeometry>();

    let jitterSeed = 4021;
    const jRand = () => {
      jitterSeed = (jitterSeed * 16807) % 2147483647;
      return (jitterSeed - 1) / 2147483646 - 0.5;
    };

    for (const entry of keyEntries) {
      const geo = createPillowBeveledKeycapGeo(
        entry.kw,
        entry.kd,
        entry.kh,
        entry.rIdx,
        entry.def.kind === "space",
        entry.cellIdx,
      );
      geoByCode.set(entry.def.code, geo);

      const restY = 0.0155 + jRand() * 0.0011;
      let capMesh: THREE.Mesh | null = null;
      let hitMesh: THREE.Mesh;

      if (!entry.def.missing) {
        capMesh = new THREE.Mesh(geo, keycapMat);
        capMesh.position.set(entry.cx, restY, entry.cz);
        // Subtle organic vintage mechanical keycap micro-tilt
        const tiltScale = entry.def.kind === "space" ? 0.25 : 1.0;
        capMesh.rotation.set(
          jRand() * 0.024 * tiltScale,
          jRand() * 0.020 * tiltScale,
          jRand() * 0.024 * tiltScale,
        );
        this.scene.add(capMesh);
        hitMesh = capMesh;
      } else {
        // Missing keycap well (KeyD, KeyG, KeyC, KeyV, KeyN) -> exposes 3D vintage tactile switch & moss!
        hitMesh = new THREE.Mesh(new THREE.BoxGeometry(entry.kw, 0.028, entry.kd), invHitMat);
        hitMesh.position.set(entry.cx, 0.024, entry.cz);
        this.scene.add(hitMesh);
      }

      const rt: KeyRuntime = {
        def: entry.def,
        capMesh,
        stemObj: null,
        hitMesh,
        restY,
        stemRestY: 0.011,
        travel: 0,
        vel: 0,
        held: false,
        pitchSeed: entry.pitchSeed,
        cellIdx: entry.cellIdx,
      };
      this.keys.push(rt);
      this.keyByCode.set(entry.def.code, rt);
      if (entry.def.char) this.keyByChar.set(entry.def.char, rt);
      this.keyByHitMesh.set(hitMesh, rt);
      this.hitMeshes.push(hitMesh);

      if (entry.def.missing) {
        this.pendingSwitchMounts.push({ rt, x: entry.cx, z: entry.cz });
      }
    }

    // 2. Blanket the Flooded Pond Bed with 62 Tumbled Sunken Lettered Keycaps + Soft Contact Drop-Shadows!
    const shadowPlaneGeo = new THREE.PlaneGeometry(0.072, 0.072);
    shadowPlaneGeo.rotateX(-Math.PI * 0.5);
    const sunkenShadowMat = new THREE.ShaderMaterial({
      vertexShader: DROP_SHADOW_VERT,
      fragmentShader: DROP_SHADOW_FRAG,
      uniforms: { uOpacity: { value: 0.42 } },
      transparent: true,
      depthWrite: false,
    });

    // Art-directed hero sunken keycaps — passed through a strict pairwise 3D non-overlapping solver
    // (min separation >= 0.086m > full 79mm rotated keycap diagonal, and >= 0.056m outside chassis wall!)
    const candidateSunken: [string, number, number, number, number, number, number][] = [
      // [code, x, baseDepthY, z, rx, ry, rz]
      ["KeyP", -0.348, -0.072, 0.308,  0.11,  0.25, -0.13],
      ["KeyB", -0.448, -0.074, 0.322,  0.09,  0.18,  0.11],
      ["KeyO", -0.548, -0.076, 0.356, -0.10,  0.30, -0.12],
      ["KeyA", -0.456, -0.075, 0.418,  0.12, -0.52,  0.14],
      ["KeyL", -0.376, -0.074, 0.488, -0.13,  0.62, -0.10],
      ["KeyJ", -0.262, -0.071, 0.386,  0.10, -0.22,  0.12],
      ["KeyR", -0.285, -0.073, 0.482,  0.13, -0.32, -0.11],
      ["KeyG", -0.142, -0.070, 0.312, -0.09, -0.26,  0.11],
      ["KeyV", -0.174, -0.071, 0.402,  0.11,  0.38, -0.10],
      ["KeyC", -0.082, -0.069, 0.446,  0.10, -0.18,  0.12], // Sunlit C below bobber
      ["KeyE", -0.022, -0.068, 0.372, -0.10,  0.24, -0.09], // Sunlit E
      ["KeyS", -0.044, -0.072, 0.288,  0.10, -0.48, -0.10],
      ["KeyD",  0.056, -0.069, 0.342,  0.11, -0.28,  0.11], // Sunlit D
      ["KeyU",  0.122, -0.072, 0.288, -0.11,  0.22,  0.12],
      ["KeyQ",  0.036, -0.073, 0.282,  0.11, -0.20, -0.12],
      ["Digit2", 0.018, -0.070, 0.464, -0.11, 0.72,  0.12],
      ["KeyT", -0.038, -0.073, 0.548,  0.13, -0.35,  0.10],
      ["KeyF",  0.108, -0.070, 0.432, -0.12,  0.44, -0.11],
      ["KeyA",  0.158, -0.072, 0.518,  0.12, -0.45, -0.11],
      ["KeyI",  0.214, -0.073, 0.302, -0.10,  0.42,  0.11],
      ["KeyK",  0.194, -0.071, 0.392,  0.12, -0.36, -0.10],
    ];

    const extraCodes = [
      "KeyW", "KeyK", "KeyM", "KeyN", "KeyH", "KeyY", "KeyZ", "KeyX",
      "Digit4", "Digit7", "KeyP", "KeyL", "KeyR", "KeyT", "KeyU", "KeyO",
    ];

    let sSeed = 6151;
    const sRand = () => {
      sSeed = (sSeed * 16807) % 2147483647;
      return (sSeed - 1) / 2147483646;
    };
    for (let i = 0; i < 44; i++) {
      const gx = -0.86 + (i % 9) * 0.185 + (sRand() - 0.5) * 0.05;
      const gz = -0.16 + Math.floor(i / 9) * 0.195 + (sRand() - 0.5) * 0.05;
      const code = extraCodes[i % extraCodes.length];
      candidateSunken.push([
        code,
        gx,
        -0.072 - sRand() * 0.006,
        gz,
        (sRand() - 0.5) * 0.24,
        (sRand() - 0.5) * 2.4,
        (sRand() - 0.5) * 0.24,
      ]);
    }

    // Strict Non-Overlapping Placement Filter & Repulsion Pass:
    //   1) Outside chassis keep-out [-0.546..+0.546] x [-0.286..+0.296] (zero chassis wall intersection!)
    //   2) Every pair of sunken keycaps separated by >= 0.086m (zero keycap-to-keycap intersection!)
    const MIN_KEY_SEP = 0.086;
    const heroSunken: [string, number, number, number, number, number, number][] = [];
    for (const cand of candidateSunken) {
      let kx = cand[1];
      let kz = cand[3];
      // Push outside chassis keep-out box if inside
      if (kx > -0.546 && kx < 0.546 && kz > -0.286 && kz < 0.296) {
        if (cand === candidateSunken[14]) {
          kz = 0.298;
        } else {
          continue;
        }
      }
      // Relax hero candidates gently if slightly closer than MIN_KEY_SEP, skip background collisions
      const isHeroCand = heroSunken.length < 21;
      for (let iter = 0; iter < (isHeroCand ? 10 : 1); iter++) {
        for (const placed of heroSunken) {
          const dx = kx - placed[1];
          const dz = kz - placed[3];
          const dist = Math.hypot(dx, dz);
          if (dist < MIN_KEY_SEP && isHeroCand) {
            const push = (MIN_KEY_SEP - dist) + 0.002;
            const inv = dist > 1e-4 ? 1.0 / dist : 1.0;
            kx += (dist > 1e-4 ? dx * inv : 1.0) * push;
            kz += (dist > 1e-4 ? dz * inv : 0.0) * push;
            if (kx > -0.546 && kx < 0.546 && kz > -0.286 && kz < 0.296) {
              kz = 0.298;
            }
          }
        }
      }
      let collides = false;
      for (const placed of heroSunken) {
        if (Math.hypot(kx - placed[1], kz - placed[3]) < MIN_KEY_SEP - 0.001) {
          collides = true;
          break;
        }
      }
      if (!collides) {
        heroSunken.push([cand[0], kx, cand[2], kz, cand[4], cand[5], cand[6]]);
      }
    }

    const sunkenShadowInst = new THREE.InstancedMesh(
      shadowPlaneGeo,
      sunkenShadowMat,
      heroSunken.length,
    );
    let shIdx = 0;
    for (const [code, kx, ky, kz, rx, ry, rz] of heroSunken) {
      const g = geoByCode.get(code) ?? geoByCode.get("KeyA")!;
      const sk = new THREE.Mesh(g, keycapMat);
      // Sunken keycaps rest at base y = -0.068..-0.078 (tops <= -0.039) -> guaranteed 10mm below swimming koi!
      sk.position.set(kx, ky, kz);
      sk.rotation.set(rx, ry, rz);
      sk.scale.setScalar(0.94);
      this.scene.add(sk);

      this._dummy.position.set(kx + 0.008, -0.0805, kz - 0.006);
      this._dummy.rotation.set(0, ry, 0);
      this._dummy.scale.setScalar(1.0);
      this._dummy.updateMatrix();
      sunkenShadowInst.setMatrixAt(shIdx++, this._dummy.matrix);
    }
    sunkenShadowInst.count = shIdx;
    sunkenShadowInst.instanceMatrix.needsUpdate = true;
    this.sunkenShadowInst = sunkenShadowInst;
    this.scene.add(sunkenShadowInst);
  }

  private _buildDuckweedAndBobber(): void {
    // 1. Delicate 3.6mm Botanical Floating Duckweed Sprinkles in 4 Natural Colonies + Soft Underwater Drop-Shadows!
    const padGeo = new THREE.CylinderGeometry(0.0036, 0.0030, 0.0014, 8);

    const padMat = this._makeGouacheMaterial({ kind: 7, color: 0x8fb334 });
    const colonies: [number, number, number, number][] = [
      // [cx, cz, spread, count]
      [-0.142, 0.372, 0.072, 48], // Main colony around & left of bobber
      [ 0.032, 0.525, 0.066, 46], // Foreground bottom-right colony
      [-0.432, 0.262, 0.044, 24], // Hugging wet front-left CTRL chassis corner (clear of z=0.238 wall!)
      [ 0.242, 0.262, 0.056, 28], // Upper-right chassis waterline colony
    ];

    let dSeed = 31337;
    const dRand = () => {
      dSeed = (dSeed * 16807) % 2147483647;
      return (dSeed - 1) / 2147483646;
    };

    for (const [cx, cz, spread, cnt] of colonies) {
      for (let i = 0; i < cnt; i++) {
        const ang = dRand() * Math.PI * 2;
        const rad = Math.pow(dRand(), 0.68) * spread;
        let px = cx + Math.cos(ang) * rad;
        let pz = cz + Math.sin(ang) * rad * 0.80;
        const sc = 0.62 + dRand() * 0.64;

        // Enforce strict keep-out from widened chassis [-0.498..+0.498] x [-0.238..+0.248], ankles (-0.22, 0.26), & bobber (-0.105, 0.375)
        if (px > -0.498 && px < 0.498 && pz > -0.238 && pz < 0.248) continue;
        if (Math.hypot(px - (-0.220), pz - 0.262) < 0.034) continue;
        if (Math.hypot(px - (-0.105), pz - 0.375) < 0.017) continue;

        // Enforce pairwise non-overlapping spacing between every floating duckweed pad (zero disc intersection!)
        const myRad = 0.0042 * sc;
        let overlaps = false;
        for (const other of this.duckweeds) {
          const minSep = myRad + 0.0042 * other.scale + 0.0018;
          if (Math.hypot(px - other.baseX, pz - other.baseZ) < minSep) {
            overlaps = true;
            break;
          }
        }
        if (overlaps) continue;

        this.duckweeds.push({
          baseX: px,
          baseZ: pz,
          scale: sc,
          rotY: dRand() * Math.PI * 2,
          phase: dRand() * Math.PI * 2,
        });
      }
    }

    this.duckweedInst = new THREE.InstancedMesh(padGeo, padMat, this.duckweeds.length);
    const pCol = new THREE.Color();
    this.duckweeds.forEach((dw, idx) => {
      pCol.setRGB(
        0.44 + (idx % 5) * 0.06,
        0.62 + (idx % 4) * 0.07,
        0.16 + (idx % 3) * 0.04,
      );
      this.duckweedInst.setColorAt(idx, pCol);
    });
    if (this.duckweedInst.instanceColor) this.duckweedInst.instanceColor.needsUpdate = true;
    this.scene.add(this.duckweedInst);

    const dwShadowGeo = new THREE.PlaneGeometry(0.010, 0.010);
    dwShadowGeo.rotateX(-Math.PI * 0.5);
    const dwShadowMat = new THREE.ShaderMaterial({
      vertexShader: DROP_SHADOW_VERT,
      fragmentShader: DROP_SHADOW_FRAG,
      uniforms: { uOpacity: { value: 0.34 } },
      transparent: true,
      depthWrite: false,
    });
    this.duckweedShadowInst = new THREE.InstancedMesh(
      dwShadowGeo,
      dwShadowMat,
      this.duckweeds.length,
    );
    this.scene.add(this.duckweedShadowInst);

    // 2. Red-and-White Spherical Fishing Bobber + Taut Pale-Cream Fishing Line
    this.bobberGroup.position.set(-0.105, 0.001, 0.375);
    const bobRed = new THREE.Mesh(
      new THREE.SphereGeometry(0.0078, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      this._makeGouacheMaterial({ kind: 8, color: 0xd43b27 }),
    );
    const bobWhite = new THREE.Mesh(
      new THREE.SphereGeometry(0.0078, 16, 12, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.48),
      this._makeGouacheMaterial({ kind: 8, color: 0xf4ecda }),
    );
    const bobStem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0011, 0.0011, 0.0075, 8),
      this._makeGouacheMaterial({ kind: 8, color: 0xd94e2a }),
    );
    bobStem.position.y = 0.0085;
    this.bobberGroup.add(bobRed, bobWhite, bobStem);
    this.scene.add(this.bobberGroup);

    this.fishingLineGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(this.fishingLinePos, 3),
    );
    const lineMat = new THREE.LineBasicMaterial({
      color: 0xe6eadf,
      transparent: true,
      opacity: 0.86,
    });
    const fishingLine = new THREE.Line(this.fishingLineGeo, lineMat);
    fishingLine.frustumCulled = false;
    this.fishingLine = fishingLine;
    this.scene.add(fishingLine);

    // 3. Soft Underwater Drop-Shadow Planes for Hero Kohaku Koi & Secondary Sanke Koi!
    const koiShadowGeo = new THREE.PlaneGeometry(0.075, 0.21);
    koiShadowGeo.rotateX(-Math.PI * 0.5);
    this.koiHeroShadow = new THREE.Mesh(
      koiShadowGeo,
      new THREE.ShaderMaterial({
        vertexShader: DROP_SHADOW_VERT,
        fragmentShader: DROP_SHADOW_FRAG,
        uniforms: { uOpacity: { value: 0.48 } },
        transparent: true,
        depthWrite: false,
      }),
    );
    this.koiSubShadow = new THREE.Mesh(
      koiShadowGeo,
      new THREE.ShaderMaterial({
        vertexShader: DROP_SHADOW_VERT,
        fragmentShader: DROP_SHADOW_FRAG,
        uniforms: { uOpacity: { value: 0.38 } },
        transparent: true,
        depthWrite: false,
      }),
    );
    this.koiSubShadow.scale.setScalar(0.68);
    this.scene.add(this.koiHeroShadow, this.koiSubShadow);

    // 4. Sculpted Hand-Woven Golden Straw Sun-Hat (`kind: 9`) with Matte Indigo Grosgrain Ribbon (`kind: 5`)
    //    resting cleanly ON TOP of the SDF-leveled Moss Plateau (y=0.0374) with gentle organic brim wave!
    const hatGroup = new THREE.Group();
    const hatMat = this._makeGouacheMaterial({ kind: 9, color: 0xe2c785, doubleSide: true });
    const ribbonMat = this._makeGouacheMaterial({ kind: 5, color: 0x324b66 });

    // Build custom single-piece organic woven straw hat mesh (smooth domed crown + gently undulating wide summer brim!)
    const HAT_SEGS = 44;
    const hatProfile: [number, number][] = [
      [0.0005, 0.0146],
      [0.0058, 0.0142],
      [0.0108, 0.0126],
      [0.0138, 0.0086],
      [0.0150, 0.0036],
      [0.0156, 0.0014],
      [0.0205, 0.0010],
      [0.0265, 0.0003],
      [0.0328, -0.0006],
    ];
    const hPos: number[] = [];
    const hUvs: number[] = [];
    const hIdx: number[] = [];
    for (let r = 0; r < hatProfile.length; r++) {
      const [rad, baseY] = hatProfile[r];
      const brimWeight = THREE.MathUtils.smoothstep(rad, 0.016, 0.0328);
      for (let s = 0; s <= HAT_SEGS; s++) {
        const ang = (s / HAT_SEGS) * Math.PI * 2;
        const brimWave =
          (Math.sin(ang * 3.0 + 0.4) * 0.00085 + Math.cos(ang * 2.0 - 0.7) * 0.00055) * brimWeight;
        hPos.push(Math.cos(ang) * rad, baseY + brimWave, Math.sin(ang) * rad);
        hUvs.push(s / HAT_SEGS, r / (hatProfile.length - 1));
      }
    }
    const stride = HAT_SEGS + 1;
    for (let r = 0; r < hatProfile.length - 1; r++) {
      for (let s = 0; s < HAT_SEGS; s++) {
        const a = r * stride + s;
        const b = a + 1;
        const c = (r + 1) * stride + s;
        const d = c + 1;
        hIdx.push(a, c, b, b, c, d);
      }
    }
    const hatGeo = new THREE.BufferGeometry();
    hatGeo.setAttribute("position", new THREE.Float32BufferAttribute(hPos, 3));
    hatGeo.setAttribute("uv", new THREE.Float32BufferAttribute(hUvs, 2));
    hatGeo.setIndex(hIdx);
    hatGeo.computeVertexNormals();
    const hatMesh = new THREE.Mesh(hatGeo, hatMat);

    const ribbon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0149, 0.0157, 0.0029, 36, 1, true),
      ribbonMat,
    );
    ribbon.position.y = 0.0027;

    hatGroup.add(hatMesh, ribbon);
    hatGroup.position.set(-0.128, 0.0414, 0.212);
    hatGroup.rotation.set(0.035, -0.22, -0.035);
    this.scene.add(hatGroup);
  }

  private _loadBlenderSculptedAssets(): void {
    const loader = new GLTFLoader();

    // 1. Load `old_world_living_assets.glb?v=ow4` (SDF-clean Zero-Clipping Botanical Moss, Sculpted 3D Koi & Vintage Switches!)
    loader.load("/assets/wilderness/old_world_living_assets.glb?v=ow4", (gltf) => {
      gltf.scene.traverse((obj) => {
        if (!(obj as THREE.Mesh).isMesh) return;
        const m = obj as THREE.Mesh;

        if (m.name === "Moss_Overgrowth") {
          const mossGeo = m.geometry.clone();
          const colAttr = mossGeo.getAttribute("color");
          if (colAttr) {
            // Copy RGB (AO, SunTip, HueJitter) + W=1.0 into `aMossData` so custom GLSL reads it cleanly without color macro clash!
            const n = colAttr.count;
            const mossArr = new Float32Array(n * 4);
            for (let vi = 0; vi < n; vi++) {
              mossArr[vi * 4 + 0] = colAttr.getX(vi);
              mossArr[vi * 4 + 1] = colAttr.getY(vi);
              mossArr[vi * 4 + 2] = colAttr.getZ(vi);
              mossArr[vi * 4 + 3] = 1.0;
            }
            mossGeo.setAttribute("aMossData", new THREE.BufferAttribute(mossArr, 4));
          }
          const mossMat = this._makeGouacheMaterial({ kind: 2 });
          const mossMesh = new THREE.Mesh(mossGeo, mossMat);
          this.scene.add(mossMesh);
        } else if (m.name === "Koi_Kohaku" || m.name === "Koi_Sanke") {
          const stdMat = m.material as THREE.MeshStandardMaterial;
          const koiTex = stdMat?.map ?? null;
          const isHero = m.name === "Koi_Kohaku";
          const koiMat = this._makeGouacheMaterial({
            kind: 4,
            map: koiTex,
            koiSpeed: isHero ? 4.8 : 5.6,
            koiPhase: isHero ? 0.0 : 2.2,
            doubleSide: true,
          });
          const koiMesh = new THREE.Mesh(m.geometry.clone(), koiMat);
          const kScale = isHero ? 1.24 : 0.84;
          // 5-Stratum Pond Sandwich: Koi spans y in [-0.005, -0.029] -> 100% below bobber/water (0.000) & >=11mm above all sunken keycaps (-0.040)!
          koiMesh.scale.set(kScale, kScale * 0.70, kScale);
          koiMesh.position.y = -0.0175;
          this.scene.add(koiMesh);
          if (isHero) this.koiHero = koiMesh;
          else this.koiSub = koiMesh;
        } else if (m.name === "Switch_Housing_Proto") {
          this.switchHousingProto = m.geometry.clone();
        } else if (m.name === "Switch_Stem_Proto") {
          this.switchStemProto = m.geometry.clone();
        }
      });

      // Mount detailed 3D vintage cream-ivory tactile switches into all 5 missing-keycap wells!
      if (this.switchHousingProto && this.switchStemProto) {
        const housingMat = this._makeGouacheMaterial({ kind: 3, color: 0xf0e7c8 });
        const stemMat = this._makeGouacheMaterial({ kind: 3, color: 0xd6caa4 });
        for (const item of this.pendingSwitchMounts) {
          const hMesh = new THREE.Mesh(this.switchHousingProto, housingMat);
          hMesh.position.set(item.x, 0.0125, item.z);
          const sMesh = new THREE.Mesh(this.switchStemProto, stemMat);
          sMesh.position.set(item.x, 0.0125, item.z);
          this.scene.add(hMesh, sMesh);
          item.rt.stemObj = sMesh;
          item.rt.stemRestY = 0.0125;
        }
      }
    });

    // 2. Load Seated Gouache DeepSeek娘 Angler (`old_world_deepseek_angler.glb?v=ow5`)
    //    Seated cleanly at (-0.235, 0.0382, 0.231) with rotY = 0.14 so BOTH knees & calves clear the z=0.238m front chassis wall by >=12.7mm!
    this.anglerHolder.position.set(-0.235, 0.0382, 0.231);
    this.anglerHolder.rotation.set(0, 0.14, 0);
    this.anglerHolder.scale.setScalar(0.154);
    this.scene.add(this.anglerHolder);

    // Exact Blender-exported rod tip & toe anchors in model space (`old_world_deepseek_angler.glb?v=ow5`):
    this.rodTipAnchor.position.set(0.242, 0.5734, 1.4637);
    this.toeAnchorL.position.set(0.0947, -0.2238, 0.2791);
    this.toeAnchorR.position.set(-0.1026, -0.2364, 0.2698);
    this.anglerHolder.add(this.rodTipAnchor, this.toeAnchorL, this.toeAnchorR);

    this.anglerHitMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 10, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    this.anglerHitMesh.position.set(-0.235, 0.092, 0.231);
    this.scene.add(this.anglerHitMesh);
    this.hitMeshes.push(this.anglerHitMesh);

    loader.load("/assets/wilderness/old_world_deepseek_angler.glb?v=ow5", (gltf) => {
      const model = gltf.scene;
      model.traverse((obj) => {
        obj.frustumCulled = false;
        const n = obj.name;
        if (n.startsWith("Angler_Spine")) this.anglerBones.spine = obj;
        else if (n.startsWith("Angler_Head")) this.anglerBones.head = obj;
        else if (n.startsWith("Angler_Knee_L")) this.anglerBones.kneeL = obj;
        else if (n.startsWith("Angler_Knee_R")) this.anglerBones.kneeR = obj;
        else if (n.startsWith("Angler_Arms")) this.anglerBones.arms = obj;
        else if (n.startsWith("Angler_WhaleTail")) this.anglerBones.whaleTail = obj;

        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          if (mesh.name.includes("StrawHat")) {
            // Hide legacy armature-bound hat since our sculpted ribboned straw hat sits cleanly on top of the moss sofa!
            mesh.visible = false;
          }
          const origMat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
          const mapTex = origMat?.map ?? null;
          const baseHex = origMat?.color ? origMat.color.getHex() : 0xffffff;
          const gouacheCharMat = this._makeGouacheMaterial({
            kind: 5,
            map: mapTex,
            color: baseHex,
            doubleSide: true,
          });
          mesh.material = gouacheCharMat;
        }
      });
      this.anglerHolder.add(model);
    });
  }

  private _triggerBiteAndRipple(): void {
    this.bitePulse = 1.0;
  }

  private _pressKey(rt: KeyRuntime, fromPhysical: boolean): void {
    if (!rt.held || !fromPhysical) {
      if (fromPhysical) rt.held = true;
      rt.travel = fromPhysical ? rt.travel : 0.0085;
      rt.vel = fromPhysical ? -0.22 : -0.09;
      this.sound.playKeyThockAndRipple(rt.pitchSeed, false);
      this._triggerBiteAndRipple();
    }
  }

  private _bindInteractionsAndUi(): void {
    // Physical keyboard typing -> depresses sculpted 3D keycaps & exposed missing-cap switches!
    window.addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === "KeyH" && !e.repeat) {
        // Toggle clean wallpaper view AND still press H keycap!
        const isClean = document.body.dataset.clean === "true";
        document.body.dataset.clean = String(!isClean);
      }
      let rt = this.keyByCode.get(e.code);
      if (!rt && e.key.length === 1) {
        rt = this.keyByChar.get(e.key.toLowerCase());
      }
      if (rt) {
        if (e.code === "Space") e.preventDefault();
        this._pressKey(rt, true);
      }
    });

    window.addEventListener("keyup", (e) => {
      let rt = this.keyByCode.get(e.code);
      if (!rt && e.key.length === 1) {
        rt = this.keyByChar.get(e.key.toLowerCase());
      }
      if (rt) rt.held = false;
    });

    // Pointer hover, subtle damped orbit drag & 3D keycap/koi/angler click
    this.canvas.addEventListener("pointerdown", (e) => {
      this.dragging = true;
      this.dragMoved = false;
      this.dragStart.x = e.clientX;
      this.dragStart.y = e.clientY;
    });

    window.addEventListener("pointermove", (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.pointerNdc.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      this.pointerNdc.y = -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);

      if (this.dragging) {
        const dx = e.clientX - this.dragStart.x;
        const dy = e.clientY - this.dragStart.y;
        if (Math.hypot(dx, dy) > 4) this.dragMoved = true;
        this.targetAzimuth = THREE.MathUtils.clamp(
          this.targetAzimuth - dx * 0.0022,
          -0.28,
          0.28,
        );
        this.targetElevation = THREE.MathUtils.clamp(
          this.targetElevation + dy * 0.0018,
          -0.16,
          0.18,
        );
        this.dragStart.x = e.clientX;
        this.dragStart.y = e.clientY;
      } else {
        this.raycaster.setFromCamera(this.pointerNdc, this.camera);
        const hits = this.raycaster.intersectObjects(this.hitMeshes, false);
        this.canvas.classList.toggle("is-interactive", hits.length > 0);
      }
    });

    window.addEventListener("pointerup", (e) => {
      const wasClick = this.dragging && !this.dragMoved;
      this.dragging = false;
      if (!wasClick) return;

      const rect = this.canvas.getBoundingClientRect();
      if (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      ) {
        return;
      }

      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      const hits = this.raycaster.intersectObjects(this.hitMeshes, false);
      if (hits.length > 0) {
        const obj = hits[0].object;
        if (obj === this.anglerHitMesh) {
          this.sound.playKeyThockAndRipple(0.7, true);
          this.bitePulse = 1.0;
          return;
        }
        const rt = this.keyByHitMesh.get(obj);
        if (rt) {
          this._pressKey(rt, false);
          return;
        }
      }

      // Clicking open water ripples the bobber gently
      const waterHits = this.raycaster.intersectObject(this.waterMesh, false);
      if (waterHits.length > 0) {
        this.sound.playKeyThockAndRipple(0.5, true);
        this.bitePulse = 0.85;
      }
    });

    this.canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        this.targetZoom = THREE.MathUtils.clamp(
          this.targetZoom + e.deltaY * 0.00045,
          0.76,
          1.26,
        );
      },
      { passive: false },
    );

    // UI Top & Bottom Controls
    const btnFrame = document.getElementById("ow-btn-frame") as HTMLButtonElement;
    btnFrame?.addEventListener("click", () => {
      this.squareFrame = !this.squareFrame;
      document.body.dataset.frame = this.squareFrame ? "square" : "bleed";
      btnFrame.setAttribute("aria-pressed", String(this.squareFrame));
      btnFrame.textContent = this.squareFrame ? "画幅：1:1 典藏方画" : "画幅：全屏壁纸";
      this.targetAzimuth = 0;
      this.targetElevation = 0;
      this.targetZoom = 1.0;
    });

    const btnAudio = document.getElementById("ow-btn-audio") as HTMLButtonElement;
    btnAudio?.addEventListener("click", () => {
      const on = this.sound.toggle();
      btnAudio.setAttribute("aria-pressed", String(on));
      btnAudio.textContent = on ? "溪音与轴体：鸣" : "溪音与轴体：静";
    });

    const btnClean = document.getElementById("ow-btn-clean") as HTMLButtonElement;
    const btnRestore = document.getElementById("ow-restore-clean") as HTMLButtonElement;
    btnClean?.addEventListener("click", () => {
      document.body.dataset.clean = "true";
    });
    btnRestore?.addEventListener("click", () => {
      document.body.dataset.clean = "false";
    });

    const btnWipe = document.getElementById("ow-btn-wipe") as HTMLButtonElement | null;
    btnWipe?.addEventListener("click", () => {
      const nextIsWipe = this.passMode !== "wipe";
      this.passMode = nextIsWipe ? "wipe" : "final";
      this.compositeMat.uniforms.uDisplayMode.value = nextIsWipe ? 4 : 0;
      btnWipe.setAttribute("aria-pressed", String(nextIsWipe));
      btnWipe.textContent = nextIsWipe ? "返回终版" : "过程扫掠";
    });
  }

  private _handleResize(): void {
    const rect = this.frameEl.getBoundingClientRect();
    const w = Math.max(16, Math.round(rect.width));
    const h = Math.max(16, Math.round(rect.height));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const pw = Math.max(16, Math.round(w * dpr));
    const ph = Math.max(16, Math.round(h * dpr));

    this.renderer.setSize(w, h, false);
    this.renderer.setPixelRatio(dpr);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    this.underwaterTarget.setSize(pw, ph);
    this.normalAoTarget.setSize(pw, ph);
    this.sceneTarget.setSize(pw, ph);
    this.compositeMat.uniforms.uResolution.value.set(pw, ph);
  }

  private _updateCamera(dt: number): void {
    const ease = 1.0 - Math.exp(-dt * 7.5);
    this.userAzimuth = THREE.MathUtils.lerp(this.userAzimuth, this.targetAzimuth, ease);
    this.userElevation = THREE.MathUtils.lerp(this.userElevation, this.targetElevation, ease);
    this.zoomFactor = THREE.MathUtils.lerp(this.zoomFactor, this.targetZoom, ease);

    // Exact @lifelikeone Monumental Close-Up Telephoto Framing:
    //   Crops ESC/TAB cleanly off left margin so CTRL, SHIFT, CAPS, Exposed Switches, Moss, DeepSeek娘 & Koi fill the frame!
    const az = -27.5 * (Math.PI / 180) + this.userAzimuth;
    const el = 38.5 * (Math.PI / 180) + this.userElevation;

    const aspect = this.camera.aspect;
    const baseDist = aspect > 1.25 ? 1.54 : 1.64;
    const dist = baseDist * this.zoomFactor;

    const lookX = -0.188;
    const lookY = -0.010;
    const lookZ = 0.222;

    const horiz = dist * Math.cos(el);
    this.camera.position.set(
      lookX + horiz * Math.sin(az),
      lookY + dist * Math.sin(el),
      lookZ + horiz * Math.cos(az),
    );
    this.camera.lookAt(lookX, lookY, lookZ);
    this.camera.updateMatrixWorld(true);
  }

  private _tick(): void {
    requestAnimationFrame(() => this._tick());

    const now = performance.now() * 0.001;
    const dt = Math.min(0.05, Math.max(0.001, now - this.lastTime));
    this.lastTime = now;

    this._updateCamera(dt);

    // 1. 144Hz Per-Key & Exposed-Switch Spring Travel Physics
    const MAX_TRAVEL = 0.0090;
    for (let i = 0; i < this.keys.length; i++) {
      const k = this.keys[i];
      const target = k.held ? MAX_TRAVEL : 0.0;
      const force = (target - k.travel) * 440.0 - k.vel * 29.0;
      k.vel += force * dt;
      k.travel = THREE.MathUtils.clamp(k.travel + k.vel * dt, 0.0, MAX_TRAVEL);
      if (k.capMesh) {
        k.capMesh.position.y = k.restY - k.travel;
      }
      if (k.stemObj) {
        k.stemObj.position.y = k.stemRestY - k.travel * 0.85;
      }
    }

    if (this.bitePulse > 0) {
      this.bitePulse = Math.max(0, this.bitePulse - dt * 1.25);
    }

    // 2. Calm, Restrained Living-Illustration Micro-Motion on Seated DeepSeek娘 (forward-only calf swing so calves NEVER swing back toward bezel!)
    const breath = Math.sin(now * 1.35);
    const toeSwingL = -(0.5 + 0.5 * Math.sin(now * 1.65)) * 0.024;
    const toeSwingR = -(0.5 + 0.5 * Math.sin(now * 1.65 + 2.4)) * 0.024;

    if (this.anglerBones.spine) {
      this.anglerBones.spine.rotation.x = breath * 0.014 - Math.sin(this.bitePulse * Math.PI) * 0.038;
    }
    if (this.anglerBones.head) {
      this.anglerBones.head.rotation.y = Math.sin(now * 0.65) * 0.035;
      this.anglerBones.head.rotation.x = Math.sin(now * 0.95 + 0.5) * 0.018;
    }
    if (this.anglerBones.kneeL) {
      this.anglerBones.kneeL.rotation.x = toeSwingL;
    }
    if (this.anglerBones.kneeR) {
      this.anglerBones.kneeR.rotation.x = toeSwingR;
    }
    if (this.anglerBones.arms) {
      this.anglerBones.arms.rotation.x =
        Math.sin(now * 1.4) * 0.012 - Math.sin(this.bitePulse * Math.PI) * 0.085;
    }
    if (this.anglerBones.whaleTail) {
      this.anglerBones.whaleTail.rotation.y = Math.sin(now * 1.6) * 0.055;
    }

    // Track exact world-space positions of DeepSeek娘's left & right shoes so concentric ripples lock 1:1 onto her feet!
    this.anglerHolder.updateMatrixWorld(true);
    this.toeAnchorL.getWorldPosition(this._tmpToeL);
    this.toeAnchorR.getWorldPosition(this._tmpToeR);
    (this.waterMat.uniforms.uToeL.value as THREE.Vector2).set(
      this._tmpToeL.x,
      this._tmpToeL.z - toeSwingL * 0.025,
    );
    (this.waterMat.uniforms.uToeR.value as THREE.Vector2).set(
      this._tmpToeR.x,
      this._tmpToeR.z - toeSwingR * 0.025,
    );

    // 3. Swimming Sculpted 3D Koi Choreography + Underwater Drop-Shadows (5-Stratum Zero-Clipping!)
    //    Hero Kohaku Koi glides at y = -0.0175 along a foreground arc (hz >= 0.402 near bobber z=0.375 -> zero bobber/line intersection!)
    const heroLoop = ((now * 0.072) % 1.0);
    const hx = THREE.MathUtils.lerp(-0.46, 0.34, heroLoop);
    const hz = 0.448 - Math.sin(heroLoop * Math.PI) * 0.044 + Math.sin(heroLoop * Math.PI * 2.0) * 0.010;
    const hNext = Math.min(1.0, heroLoop + 0.005);
    const hx2 = THREE.MathUtils.lerp(-0.46, 0.34, hNext);
    const hz2 = 0.448 - Math.sin(hNext * Math.PI) * 0.044 + Math.sin(hNext * Math.PI * 2.0) * 0.010;
    const heroYaw = Math.atan2(hx2 - hx, hz2 - hz);

    if (this.koiHero) {
      this.koiHero.position.set(hx, -0.0175, hz);
      this.koiHero.rotation.set(0, heroYaw, 0);
    }
    this.koiHeroShadow.position.set(hx + 0.014, -0.0795, hz - 0.010);
    this.koiHeroShadow.rotation.y = heroYaw;
    (this.waterMat.uniforms.uKoiMain.value as THREE.Vector2).set(hx, hz);

    const distKoiToBobber = Math.hypot(hx - (-0.105), hz - 0.375);
    const koiNearBob = Math.exp(-Math.pow(distKoiToBobber / 0.065, 2.0));

    // Secondary Smaller Sanke Koi glides at y = -0.0185 along z >= 0.305 (well clear of z=0.238 chassis wall & sunken keycaps!)
    const subLoop = ((now * 0.088 + 0.42) % 1.0);
    const sx = THREE.MathUtils.lerp(-0.02, 0.56, subLoop);
    const sz = 0.312 + Math.sin(subLoop * Math.PI * 1.5) * 0.024;
    const sNext = Math.min(1.0, subLoop + 0.005);
    const sx2 = THREE.MathUtils.lerp(-0.02, 0.56, sNext);
    const sz2 = 0.312 + Math.sin(sNext * Math.PI * 1.5) * 0.024;
    const subYaw = Math.atan2(sx2 - sx, sz2 - sz);

    if (this.koiSub) {
      this.koiSub.position.set(sx, -0.0185, sz);
      this.koiSub.rotation.set(0, subYaw, 0);
    }
    this.koiSubShadow.position.set(sx + 0.012, -0.0795, sz - 0.009);
    this.koiSubShadow.rotation.y = subYaw;

    // 4. Floating Duckweed Pads subtly bob & part gently as the Hero Koi passes beneath!
    for (let i = 0; i < this.duckweeds.length; i++) {
      const dw = this.duckweeds[i];
      const dxK = dw.baseX - hx;
      const dzK = dw.baseZ - hz;
      const dK = Math.hypot(dxK, dzK);
      const partPush = Math.exp(-Math.pow(dK / 0.058, 2.0)) * 0.0085;
      const invD = dK > 1e-4 ? 1.0 / dK : 0.0;

      const wx = dw.baseX + dxK * invD * partPush + Math.sin(now * 1.3 + dw.phase) * 0.0014;
      const wz = dw.baseZ + dzK * invD * partPush + Math.cos(now * 1.1 + dw.phase) * 0.0012;
      const wy = 0.0008 + Math.sin(now * 2.1 + dw.phase) * 0.0005;

      this._dummy.position.set(wx, wy, wz);
      this._dummy.rotation.set(
        Math.sin(now * 1.8 + dw.phase) * 0.06,
        dw.rotY + Math.sin(now * 0.5 + dw.phase) * 0.08,
        Math.cos(now * 1.6 + dw.phase) * 0.06,
      );
      this._dummy.scale.set(dw.scale * 1.15, 1.0, dw.scale * 0.92);
      this._dummy.updateMatrix();
      this.duckweedInst.setMatrixAt(i, this._dummy.matrix);

      this._dummy.position.set(wx + 0.009, -0.0798, wz - 0.007);
      this._dummy.rotation.set(0, dw.rotY, 0);
      this._dummy.scale.setScalar(dw.scale);
      this._dummy.updateMatrix();
      this.duckweedShadowInst.setMatrixAt(i, this._dummy.matrix);
    }
    this.duckweedInst.instanceMatrix.needsUpdate = true;
    this.duckweedShadowInst.instanceMatrix.needsUpdate = true;

    // 5. Bobbing Float + Taut Silver-Cream Fishing Line from Bamboo Rod Tip
    const effBite = Math.max(this.bitePulse, koiNearBob * 0.55);
    const bobY =
      0.0008 +
      Math.sin(now * 2.6) * 0.0007 -
      effBite * 0.0032 * (0.5 + 0.5 * Math.cos(now * 11.0));
    const bobX = -0.105 + Math.sin(now * 1.7) * 0.0012;
    const bobZ = 0.375 + Math.cos(now * 1.4) * 0.0012;
    this.bobberGroup.position.set(bobX, bobY, bobZ);
    this.bobberGroup.rotation.z = Math.sin(now * 2.2) * 0.07 + effBite * 0.16;
    (this.waterMat.uniforms.uBobber.value as THREE.Vector2).set(bobX, bobZ);

    this.anglerHolder.updateMatrixWorld(true);
    this.rodTipAnchor.getWorldPosition(this._tmpTip);
    const tx = this._tmpTip.x;
    const ty = this._tmpTip.y;
    const tz = this._tmpTip.z;
    const by = bobY + 0.009;

    this.fishingLinePos[0] = tx;
    this.fishingLinePos[1] = ty;
    this.fishingLinePos[2] = tz;
    this.fishingLinePos[3] = (tx + bobX) * 0.5;
    this.fishingLinePos[4] = (ty + by) * 0.5 - 0.0035 * (1.0 - effBite * 0.6);
    this.fishingLinePos[5] = (tz + bobZ) * 0.5;
    this.fishingLinePos[6] = bobX;
    this.fishingLinePos[7] = by;
    this.fishingLinePos[8] = bobZ;
    (this.fishingLineGeo.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;

    // 6. Execute 5-Pass Living Illustration Render Pipeline (with Real-Time 2048x2048 Sun Shadow Depth Pass!)
    this.waterMesh.visible = false;
    this.koiHeroShadow.visible = false;
    this.koiSubShadow.visible = false;
    this.duckweedShadowInst.visible = false;
    if (this.sunkenShadowInst) this.sunkenShadowInst.visible = false;
    if (this.fishingLine) this.fishingLine.visible = false;

    // Pass 0: 2048x2048 Directional Sun Shadow Map (`uPassMode = 2.0`, bind `dummyShadowTex` to avoid WebGL2 feedback loop!)
    for (let i = 0; i < this.gouacheMaterials.length; i++) {
      this.gouacheMaterials[i].uniforms.uTime.value = now;
      this.gouacheMaterials[i].uniforms.uPassMode.value = 2.0;
      this.gouacheMaterials[i].uniforms.tSunShadow.value = this.dummyShadowTex;
    }
    this.waterMat.uniforms.tSunShadow.value = this.dummyShadowTex;
    this.renderer.setRenderTarget(this.sunShadowTarget);
    this.renderer.clear();
    this.renderer.render(this.scene, this.sunCam);

    // Rebind live 2048x2048 DepthTexture for all camera lighting passes!
    const liveShadowTex = this.sunShadowTarget.depthTexture;
    for (let i = 0; i < this.gouacheMaterials.length; i++) {
      this.gouacheMaterials[i].uniforms.tSunShadow.value = liveShadowTex;
    }
    this.waterMat.uniforms.tSunShadow.value = liveShadowTex;

    this.koiHeroShadow.visible = true;
    this.koiSubShadow.visible = true;
    this.duckweedShadowInst.visible = true;
    if (this.sunkenShadowInst) this.sunkenShadowInst.visible = true;
    if (this.fishingLine) this.fishingLine.visible = true;

    // Pass A: Render Underwater + Dry World (without water surface) -> `underwaterTarget` (Color + Float DepthTexture!)
    for (let i = 0; i < this.gouacheMaterials.length; i++) {
      this.gouacheMaterials[i].uniforms.uPassMode.value = 0.0;
    }
    this.renderer.setRenderTarget(this.underwaterTarget);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);

    // Pass B: Render G-Buffer Normal + Crevice AO -> `normalAoTarget` (powers crisp crease outlines & 4-pass wipe!)
    for (let i = 0; i < this.gouacheMaterials.length; i++) {
      this.gouacheMaterials[i].uniforms.uPassMode.value = 1.0;
    }
    this.renderer.setRenderTarget(this.normalAoTarget);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);

    // Pass C: Restore Gouache Shading + Enable Refractive Water Surface -> `sceneTarget` (4x MSAA!)
    for (let i = 0; i < this.gouacheMaterials.length; i++) {
      this.gouacheMaterials[i].uniforms.uPassMode.value = 0.0;
    }
    this.waterMesh.visible = true;
    this.waterMat.uniforms.uTime.value = now;
    this.waterMat.uniforms.uBitePulse.value = effBite;
    this.renderer.setRenderTarget(this.sceneTarget);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);

    // Pass D: Master Living Illustration Composite (Normal+Depth Charcoal Contours, Paper Tooth & Process Wipe)
    this.compositeMat.uniforms.uTime.value = now;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCam);
  }
}

new OldWorldIllustrationApp();
