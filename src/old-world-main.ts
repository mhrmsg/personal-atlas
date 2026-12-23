import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { WorldlineDivergenceLoader, type WorldlinePreset } from "./worldline-loader";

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
    { code: "Insert", mainLabel: "INS", u: 1, kind: "mod" },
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
    { code: "Home", mainLabel: "HOME", u: 1, kind: "mod" },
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
    { code: "PageUp", mainLabel: "PGUP", u: 1, kind: "mod" },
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
    { code: "PageDown", mainLabel: "PGDN", u: 1, kind: "mod" },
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
    { code: "End", mainLabel: "END", u: 1, kind: "mod" },
  ],
  [
    { code: "ControlLeft", mainLabel: "CTRL", u: 1.25, kind: "mod" },
    { code: "MetaLeft", mainLabel: "WIN", u: 1.25, kind: "mod" },
    { code: "AltLeft", mainLabel: "ALT", u: 1.25, kind: "mod" },
    { code: "Space", mainLabel: "", char: " ", u: 6.25, kind: "space" },
    { code: "AltRight", mainLabel: "ALT", u: 1, kind: "mod" },
    { code: "ContextMenu", mainLabel: "FN", u: 1, kind: "mod" },
    { code: "ControlRight", mainLabel: "CTRL", u: 1, kind: "mod" },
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

  // Art-directed @lifelikeone Dappled Overhanging Forest-Canopy Leaf-Gap Sunlight (林荫叶隙斑驳暖阳)
  float evalOldWorldCanopySun(vec2 xz, float time) {
    vec2 sway = vec2(sin(time * 0.55 + xz.y * 2.4) * 0.0065, cos(time * 0.44 - xz.x * 2.1) * 0.0052);
    vec2 p = xz + sway;

    // 1. Broad golden afternoon sunbeam pouring across front-left keys, angler, spacebar & central koi lagoon
    vec2 dHero = (p - vec2(-0.19, 0.19)) / vec2(0.42, 0.30);
    float leafEdge = (fbm2(p * 11.5) - 0.5) * 0.32 + (vnoise2(p * 25.0) - 0.5) * 0.14;
    float heroPatch = 1.0 - smoothstep(0.56, 1.12, length(dHero) + leafEdge);

    vec2 dPondSun = (p - vec2(0.02, 0.41)) / vec2(0.35, 0.21);
    float pondSun = (1.0 - smoothstep(0.46, 1.12, length(dPondSun) + leafEdge * 0.9)) * 0.96;

    vec2 dSpace = (p - vec2(0.045, 0.155)) / vec2(0.19, 0.088);
    float spaceSun = 1.0 - smoothstep(0.50, 1.10, length(dSpace) + (vnoise2(p * 22.0) - 0.5) * 0.26);

    float mainSun = max(max(heroPatch, pondSun), spaceSun * 0.94);

    // 2. Scalloped overhanging leaf-branch shadow fingers dappling across right spacebar, E/R/T & front stone bezel!
    float boughShadow1 = smoothstep(0.54, 0.74, fbmWarped2(p * 6.8 + vec2(1.7, -2.3)));
    float dKeepHero = smoothstep(0.075, 0.19, length(p - vec2(-0.22, 0.21))); // Keep angler & CAPS/SHIFT warmly lit!
    mainSun *= 1.0 - boughShadow1 * 0.62 * dKeepHero;

    // 3. Scattered golden leaf-gap sun flecks kissing upper/right shaded keycaps & right pond cobblestones!
    float canopyGapField = fbm2(p * 8.4 - vec2(time * 0.018, -time * 0.014)) * 0.66
                         + vnoise2(p * 19.5 + vec2(3.1, 1.4)) * 0.34;
    float leafFlecks = smoothstep(0.655, 0.79, canopyGapField) * 0.86;

    return clamp(max(mainSun, leafFlecks), 0.0, 1.0);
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
  attribute vec4 aKoiRig;
  uniform float uKind;
  uniform float uTime;
  uniform float uPassMode;
  uniform vec4 uKoiSpine[8];
  uniform vec4 uKoiMotion; // x = tailPhase, y = pecPhase, z = glideFactor (0=kick..1=glide), w = bankRoll

  varying vec2 vUv;
  varying vec3 vLocalPos;
  varying vec3 vWorldPos;
  varying vec3 vNormalW;
  varying vec3 vNormalV;
  varying float vCreviceAo;
  varying vec3 vVertCol;
  varying vec3 vKoiRig;

  #if KIND_ID == 4
  vec3 getKoiSpineJoint(int idx) {
    if (idx <= 0) return uKoiSpine[0].xyz;
    if (idx == 1) return uKoiSpine[1].xyz;
    if (idx == 2) return uKoiSpine[2].xyz;
    if (idx == 3) return uKoiSpine[3].xyz;
    if (idx == 4) return uKoiSpine[4].xyz;
    if (idx == 5) return uKoiSpine[5].xyz;
    if (idx == 6) return uKoiSpine[6].xyz;
    return uKoiSpine[7].xyz;
  }

  vec3 sampleKoiSpinePos(float sFrac) {
    float f = clamp(sFrac, 0.0, 1.0) * 7.0;
    float fFloor = clamp(floor(f), 0.0, 6.0);
    int i1 = int(fFloor);
    int i0 = i1 > 0 ? (i1 - 1) : 0;
    int i2 = i1 + 1;
    int i3 = i1 < 6 ? (i1 + 2) : 7;
    float t = f - fFloor;
    vec3 p0 = getKoiSpineJoint(i0);
    vec3 p1 = getKoiSpineJoint(i1);
    vec3 p2 = getKoiSpineJoint(i2);
    vec3 p3 = getKoiSpineJoint(i3);
    float t2 = t * t;
    float t3 = t2 * t;
    return 0.5 * (
      (2.0 * p1) +
      (-p0 + p2) * t +
      (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2 +
      (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
    );
  }
  #endif

  void main() {
    vUv = uv;
    vLocalPos = position;
    vCreviceAo = aCreviceAo > 0.001 ? aCreviceAo : 1.0;
    vVertCol = aMossData.w > 0.001 ? aMossData.rgb : vec3(1.0);
    vKoiRig = aKoiRig.xyz;
    #ifdef USE_INSTANCING_COLOR
      vVertCol = instanceColor;
    #endif

    #include <skinbase_vertex>

    vec3 transformed = vec3(position);
    vec3 objectNormal = vec3(normal);

    #include <skinning_vertex>
    #include <skinnormal_vertex>

    #if KIND_ID == 4
      // True Biomechanical Path-Following Spine & Articulated Veil-Fins for Sculpted 3D Nishikigoi!
      float spineFrac = clamp(aKoiRig.x, 0.0, 1.0);
      float finKind   = aKoiRig.y;
      float finDist   = clamp(aKoiRig.z, 0.0, 1.0);
      float kScale    = max(0.2, uKoiSpine[0].w);

      float tailPhase = uKoiMotion.x;
      float pecPhase  = uKoiMotion.y;
      float glideAmt  = clamp(uKoiMotion.z, 0.0, 1.0);
      float bankRoll  = uKoiMotion.w;

      vec3 spineCenter = sampleKoiSpinePos(spineFrac);
      float eS = 0.022;
      vec3 pAhead  = sampleKoiSpinePos(max(0.0, spineFrac - eS));
      vec3 pBehind = sampleKoiSpinePos(min(1.0, spineFrac + eS));
      vec3 tangRaw = pAhead - pBehind;
      vec3 F = normalize(vec3(tangRaw.x, tangRaw.y * 0.35, tangRaw.z) + vec3(0.0, 0.0, 1e-5));
      vec3 R0 = normalize(vec3(F.z, 0.0, -F.x));
      vec3 U0 = normalize(cross(F, R0));

      float cb = cos(bankRoll);
      float sb = sin(bankRoll);
      vec3 R = R0 * cb + U0 * sb;
      vec3 U = U0 * cb - R0 * sb;

      float lx = transformed.x;
      float ly = transformed.y;
      float dAxial = 0.0;

      if (finKind > 0.55 && finKind < 0.85) {
        float side = lx >= 0.0 ? 1.0 : -1.0;
        float scullWave = sin(pecPhase + side * 1.05 - finDist * 1.45);
        float sweepAngle = mix(-0.22, 0.20, glideAmt) + scullWave * (0.08 + 0.20 * glideAmt);
        float outDist = max(0.0, abs(lx) - 0.0105);
        float spreadBoost = mix(0.92, 1.14, glideAmt);
        float ca = cos(sweepAngle * finDist);
        float sa = sin(sweepAngle * finDist);
        lx = side * (0.0105 + outDist * spreadBoost * ca);
        dAxial = outDist * spreadBoost * sa;
        ly += sin(pecPhase + side * 1.05 - finDist * 1.9) * 0.0034 * finDist * (0.28 + 0.72 * glideAmt);
      } else if (finKind > 0.20 && finKind < 0.50) {
        float dorsalLag = sin(spineFrac * 4.4 - tailPhase - finDist * 1.30);
        lx += dorsalLag * 0.0044 * finDist;
      } else if (finKind >= 0.85) {
        float veilBillow = sin(spineFrac * 4.8 - tailPhase - finDist * 1.65 + abs(lx) * 22.0);
        ly += veilBillow * 0.0036 * finDist;
        lx += veilBillow * 0.0032 * (finDist * finDist);
      }

      vec3 worldKoi = spineCenter + R * (lx * kScale) + U * (ly * kScale * 0.92) + F * (dAxial * kScale);
      vWorldPos = worldKoi;
      vNormalW = normalize(R * objectNormal.x + U * objectNormal.y + F * objectNormal.z);
      vNormalV = normalize((viewMatrix * vec4(vNormalW, 0.0)).xyz);
      gl_Position = projectionMatrix * viewMatrix * vec4(worldKoi, 1.0);
      return;
    #else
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
    #endif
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
  varying vec3 vKoiRig;

  ${SHARED_GOUACHE_GLSL}

  void main() {
    vec4 texSample = uHasMap > 0.5 ? texture2D(tMap, vUv) : vec4(uBaseColor, 1.0);

    // PassMode == 2.0 -> Fast 2048x2048 Sun Shadow Depth Pass
    if (uPassMode > 1.5) {
      #if KIND_ID == 4
        if (vKoiRig.y > 0.15 && texSample.a < 0.32) discard;
      #endif
      gl_FragColor = vec4(1.0);
      return;
    }

    vec3 nW = normalize(vNormalW);
    if (!gl_FrontFacing) nW = -nW;
    vec3 nV = normalize(vNormalV);
    if (!gl_FrontFacing) nV = -nV;

    // Fast-Path Normal-Only G-Buffer (uPassMode == 1.2 in normal Final view):
    // Skips 100% of procedural 3D FBM noise (evalGouacheStipple, evalOldWorldCanopySun) & 9-tap shadow PCF!
    if (uPassMode > 1.1) {
      vec3 gNorm = nV;
      #if KIND_ID == 2
        gNorm = normalize(mix(nV, vec3(0.0, 0.68, 0.73), 0.76));
      #elif KIND_ID == 5
        gNorm = normalize(mix(nV, vec3(0.0, 0.45, 0.89), 0.52));
      #elif KIND_ID == 7
        gNorm = normalize(mix(nV, vec3(0.0, 0.75, 0.66), 0.65));
      #elif KIND_ID == 9
        gNorm = normalize(mix(nV, vec3(0.0, 0.58, 0.81), 0.30));
      #endif
      vec3 normVis = normalize(vec3(gNorm.x * 1.05, gNorm.y * 0.95, gNorm.z)) * 0.5 + 0.5;
      gl_FragColor = vec4(normVis, 1.0);
      return;
    }

    float stipple = evalGouacheStipple(vWorldPos);
    float paperMicro = evalPaperMicroGrain();
    float canopy = evalOldWorldCanopySun(vWorldPos.xz, uTime);
    float ndl = dot(nW, normalize(uSunDir));
    float skyUp = clamp(nW.y * 0.5 + 0.5, 0.0, 1.0);

    float sunVis = evalSunShadow(tSunShadow, uShadowVP, vWorldPos, nW);

    float ao = vCreviceAo;
    #if KIND_ID == 2
      ao = clamp(vVertCol.r, 0.16, 1.0);
    #elif KIND_ID == 1
      float plateDepthAo = smoothstep(0.008, 0.026, vWorldPos.y);
      ao *= mix(0.36, 1.0, plateDepthAo);
    #endif

    // PassMode == 1.0 -> Normal + AO G-Buffer Pass
    if (uPassMode > 0.5) {
      vec3 gNorm = nV;
      #if KIND_ID == 2
        gNorm = normalize(mix(nV, vec3(0.0, 0.68, 0.73), 0.76));
      #elif KIND_ID == 5
        gNorm = normalize(mix(nV, vec3(0.0, 0.45, 0.89), 0.52));
      #elif KIND_ID == 7
        gNorm = normalize(mix(nV, vec3(0.0, 0.75, 0.66), 0.65));
      #elif KIND_ID == 9
        gNorm = normalize(mix(nV, vec3(0.0, 0.58, 0.81), 0.30));
      #endif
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

    float dither = (stipple - 0.5) * 0.24;
    float canopyStippled = smoothstep(0.20, 0.80, canopy + dither * 0.65);
    float directSunPatch = canopyStippled * mix(0.14, 1.0, smoothstep(0.15, 0.85, sunVis));

    vec3 col = texSample.rgb;
    float outAlpha = 1.0;

    #if KIND_ID == 0
      // KIND 0: Sculpted Pillow-Beveled Vintage PBT Keycaps & Hand-Painted Gouache Spacebar (2048x2048 Crisp Legends!)
      float inkMask = 1.0 - smoothstep(0.53, 0.71, dot(texSample.rgb, vec3(0.3333)));

      float macroWash = fbmWarped2(vWorldPos.xz * 13.5 + vec2(2.4, -1.7));
      float washCloud = fbmWarped2(vWorldPos.xz * 34.0 + vec2(vWorldPos.y * 18.0, 3.1));
      float bristle   = fbm2(vec2(vWorldPos.x * 125.0 + vWorldPos.z * 42.0, vWorldPos.z * 104.0));
      float dabMask   = smoothstep(0.38, 0.66, washCloud * 0.65 + bristle * 0.35);

      vec3 sunTop   = mix(vec3(0.885, 0.812, 0.578), vec3(0.988, 0.938, 0.752), dabMask);
      sunTop        = mix(sunTop, vec3(0.792, 0.805, 0.625), smoothstep(0.58, 0.88, macroWash) * 0.30);
      vec3 sunMid   = mix(vec3(0.755, 0.678, 0.452), vec3(0.872, 0.802, 0.572), bristle);
      vec3 sunShade = mix(vec3(0.495, 0.448, 0.292), vec3(0.615, 0.558, 0.382), washCloud);

      vec3 shdTop   = mix(vec3(0.352, 0.548, 0.532), vec3(0.492, 0.672, 0.635), dabMask);
      vec3 shdMid   = mix(vec3(0.242, 0.418, 0.412), vec3(0.345, 0.515, 0.495), bristle);
      vec3 shdDeep  = vec3(0.138, 0.258, 0.265);

      float planeLight = smoothstep(0.06, 0.86, ndl * 0.52 * mix(0.20, 1.0, sunVis) + skyUp * 0.55 + dither * 0.34);
      vec3 warmRamp = mix(sunShade, mix(sunMid, sunTop, smoothstep(0.36, 0.85, planeLight)), smoothstep(0.05, 0.58, planeLight));
      vec3 coolRamp = mix(shdDeep, mix(shdMid, shdTop, smoothstep(0.32, 0.84, planeLight)), smoothstep(0.05, 0.58, planeLight));

      vec3 capBody = mix(coolRamp, warmRamp, directSunPatch);

      float upperBevelMask = smoothstep(0.34, 0.76, 1.0 - abs(nW.y - 0.66) * 2.2) * smoothstep(0.02, 0.52, ndl);
      float dryCatch = smoothstep(0.28, 0.72, bristle * 0.68 + paperMicro * 0.32);
      capBody += vec3(0.145, 0.128, 0.082) * upperBevelMask * dryCatch * directSunPatch;

      float nearMoss = exp(-pow(length(vWorldPos.xz - vec2(-0.16, 0.12)) / 0.34, 2.0));
      float skirtRim = 1.0 - smoothstep(0.017, 0.037, vWorldPos.y);
      float mossPatina = skirtRim * (0.36 + 0.64 * nearMoss) * (0.38 + 0.62 * washCloud);
      capBody = mix(capBody, vec3(0.32, 0.46, 0.18), clamp(mossPatina * 0.64, 0.0, 0.58));

      if (vWorldPos.y < -0.002) {
        // Sunken riverbed keycaps: glowing warm golden-olive river stones in sunbeams vs moody deep viridian in canopy shadow!
        vec3 subSun = mix(vec3(0.735, 0.795, 0.435), vec3(0.905, 0.918, 0.585), dabMask);
        vec3 subShd = mix(vec3(0.165, 0.365, 0.345), vec3(0.285, 0.485, 0.435), bristle);
        vec3 subOlive = mix(subShd, subSun, directSunPatch * (0.32 + 0.68 * planeLight));
        float lichenSpeck = smoothstep(0.58, 0.82, bristle * 0.6 + washCloud * 0.4);
        subOlive = mix(subOlive, vec3(0.28, 0.44, 0.19), lichenSpeck * 0.32);
        capBody = mix(capBody, subOlive, 0.78);
      }

      vec3 legendInk = mix(vec3(0.15, 0.22, 0.21), vec3(0.21, 0.22, 0.16), directSunPatch);
      col = mix(capBody, legendInk, inkMask * (0.84 + 0.10 * paperMicro));
      col *= mix(0.35, 1.0, ao);
    #elif KIND_ID == 1
      // KIND 1: Weathered Porous Lichen-Stone Keyboard Chassis & Recessed Switch Plate (@lifelikeone mossy monolith texture!)
      float stoneMacro  = fbmWarped2(vWorldPos.xz * 14.0 + vWorldPos.y * 18.0);
      float stoneWash   = fbmWarped2(vWorldPos.xz * 36.0 + vWorldPos.y * 44.0);
      float knifeStroke = fbm2(vec2(vWorldPos.x * 96.0 - vWorldPos.y * 145.0, vWorldPos.z * 88.0));
      float poreSpeckle = snoise3(vWorldPos * 340.0);
      float stoneDab    = smoothstep(0.32, 0.68, stoneWash * 0.58 + knifeStroke * 0.42);

      vec3 sunLip   = mix(vec3(0.815, 0.752, 0.548), vec3(0.938, 0.885, 0.698), stoneDab);
      sunLip        = mix(sunLip, vec3(0.665, 0.728, 0.555), smoothstep(0.54, 0.86, stoneMacro) * 0.38);
      vec3 shadeLip = mix(vec3(0.365, 0.538, 0.518), vec3(0.492, 0.648, 0.608), stoneDab);
      vec3 wallLit  = mix(vec3(0.385, 0.505, 0.435), vec3(0.545, 0.635, 0.515), stoneDab);
      vec3 wallShd  = mix(vec3(0.185, 0.312, 0.318), vec3(0.285, 0.415, 0.402), stoneWash);
      vec3 wallWet  = vec3(0.115, 0.238, 0.205);

      float topFace = smoothstep(0.55, 0.92, nW.y);
      vec3 wallBase = mix(wallShd, wallLit, directSunPatch * smoothstep(-0.18, 0.45, ndl + 0.22));
      float wetBand = 1.0 - smoothstep(-0.003, 0.019, vWorldPos.y + (stoneWash - 0.5) * 0.013);
      float lichenFlecks = smoothstep(0.58, 0.78, poreSpeckle * 0.55 + stoneWash * 0.45);
      wallBase = mix(wallBase, vec3(0.22, 0.37, 0.16), lichenFlecks * (0.28 + 0.46 * wetBand));
      wallBase = mix(wallBase, mix(wallWet, vec3(0.23, 0.38, 0.18), knifeStroke * 0.75), wetBand * 0.88);

      vec3 topCol = mix(shadeLip, sunLip, directSunPatch);
      topCol = mix(topCol, vec3(0.33, 0.47, 0.21), lichenFlecks * 0.22);
      float lipRim = smoothstep(0.35, 0.80, 1.0 - abs(nW.y - 0.68) * 2.2) * max(0.0, ndl);
      topCol += vec3(0.12, 0.105, 0.062) * lipRim * directSunPatch;

      col = mix(wallBase, topCol, topFace);
      col *= 0.86 + 0.24 * knifeStroke + (poreSpeckle - 0.5) * 0.08 + (paperMicro - 0.5) * 0.05;

      float isPlate = (1.0 - smoothstep(0.012, 0.016, vWorldPos.y)) * topFace;
      col = mix(col, vec3(0.095, 0.162, 0.118), isPlate * 0.92);
      col *= mix(0.40, 1.0, ao);
    #elif KIND_ID == 2
      // KIND 2: High-Contrast Pointillist Gouache Botanical Moss Carpet
      float mossAo = clamp(vVertCol.r, 0.12, 1.0);
      float clumpMacro = fbm3(vWorldPos * 58.0);
      float clumpMid   = fbm3(vWorldPos * 165.0 + vec3(4.3, 1.9, 7.1));
      float sprigDab   = snoise3(vWorldPos * 390.0);
      float microLeaf  = snoise3(vWorldPos * 760.0 + vec3(2.1, 6.4, 3.8));

      float dabCluster = clumpMacro * 0.34 + clumpMid * 0.34 + sprigDab * 0.20 + microLeaf * 0.12;
      float fakeNdl = clamp(ndl * 0.55 + skyUp * 0.45 + (clumpMid - 0.5) * 0.65 + (sprigDab - 0.5) * 0.45, -0.3, 1.0);
      float mossLit = smoothstep(0.04, 0.66, fakeNdl) * mix(0.16, 1.0, sunVis);

      vec3 deepPine    = vec3(0.046, 0.135, 0.062);
      vec3 coolVirid   = vec3(0.115, 0.278, 0.185);
      vec3 woodlandMid = mix(vec3(0.168, 0.368, 0.108), vec3(0.248, 0.448, 0.138), vVertCol.b);
      vec3 cloverOlive = mix(vec3(0.375, 0.578, 0.162), vec3(0.495, 0.662, 0.198), clumpMacro);
      vec3 sporeGold   = mix(vec3(0.735, 0.825, 0.245), vec3(0.875, 0.905, 0.345), microLeaf);

      float val = mossAo * (0.28 + 0.72 * dabCluster) * (0.36 + 0.78 * mossLit);

      vec3 warmMoss = mix(deepPine, woodlandMid, smoothstep(0.14, 0.32, val));
      warmMoss = mix(warmMoss, cloverOlive, smoothstep(0.36, 0.54, val));
      float goldSparkle = smoothstep(0.58, 0.74, val) * smoothstep(0.54, 0.76, sprigDab * 0.6 + microLeaf * 0.4) * smoothstep(0.4, 0.9, sunVis);
      warmMoss = mix(warmMoss, sporeGold, goldSparkle * 0.92);

      vec3 shdMoss = mix(deepPine, coolVirid, smoothstep(0.16, 0.48, mossAo * dabCluster));
      shdMoss = mix(shdMoss, vec3(0.245, 0.425, 0.242), smoothstep(0.52, 0.76, dabCluster * mossAo));

      col = mix(shdMoss, warmMoss, 0.12 + 0.88 * directSunPatch);
      col += (paperMicro - 0.5) * 0.032;
    #elif KIND_ID == 3
      // KIND 3: Vintage Cream-POM Tactile Mechanical Switches in Missing-Keycap Wells
      float wellAo = smoothstep(0.011, 0.022, vWorldPos.y);
      vec3 swSun = uBaseColor * vec3(1.10, 1.04, 0.90);
      vec3 swShd = uBaseColor * vec3(0.56, 0.68, 0.64);
      float swLit = smoothstep(-0.15, 0.55, ndl * 0.58 + skyUp * 0.52 + dither * 0.28) * mix(0.25, 1.0, sunVis);
      col = mix(swShd, swSun, (0.24 + 0.76 * swLit) * mix(0.35, 1.0, directSunPatch));
      col *= mix(0.58, 1.0, wellAo);
      col += (paperMicro - 0.5) * 0.035;
    #elif KIND_ID == 4
      // KIND 4: Luminous Gouache 3D Nishikigoi with Dappled Underwater Caustics & Translucent Rayed Veil-Fins!
      vec3 koiAlb = texSample.rgb;
      float finKind = vKoiRig.y;
      float finDist = clamp(vKoiRig.z, 0.0, 1.0);
      float isFin = smoothstep(0.14, 0.28, finKind);

      float koiSun = smoothstep(-0.22, 0.52, ndl + dither * 0.30) * mix(0.28, 1.0, sunVis);
      vec3 koiWarmLight = vec3(1.14, 1.06, 0.92);
      vec3 koiCoolShade = vec3(0.60, 0.76, 0.74);
      vec3 koiIllum = mix(koiCoolShade, koiWarmLight, (0.32 + 0.68 * koiSun) * mix(0.38, 1.0, directSunPatch));

      float cA = fbm2(vWorldPos.xz * 22.0 + vec2(uTime * 0.20, -uTime * 0.16));
      float cB = vnoise2(vWorldPos.xz * 44.0 - vec2(uTime * 0.26, uTime * 0.21));
      float koiCaustic = smoothstep(0.48, 0.78, cA * 0.62 + cB * 0.38) * smoothstep(0.05, 0.72, nW.y) * mix(0.16, 1.0, sunVis) * canopy;

      vec3 viewDirK = normalize(cameraPosition - vWorldPos);
      float dorsalRim = pow(1.0 - clamp(abs(dot(nW, viewDirK)), 0.0, 1.0), 2.3) * smoothstep(-0.1, 0.7, nW.y);
      float dorsalSpec = pow(max(0.0, dot(reflect(-normalize(uSunDir), nW), viewDirK)), 20.0) * sunVis * canopy * (1.0 - isFin * 0.7);
      float bellyBounce = clamp(-nW.y, 0.0, 1.0);

      float koiWash = fbm3(vWorldPos * 64.0);
      col = koiAlb * koiIllum * (0.95 + 0.14 * koiWash);
      col += koiAlb * vec3(0.34, 0.35, 0.22) * koiCaustic;
      col += vec3(0.14, 0.20, 0.17) * dorsalRim * mix(0.40, 1.0, sunVis) + vec3(0.24, 0.22, 0.16) * dorsalSpec;
      col = mix(col, col * vec3(0.76, 0.88, 0.84), bellyBounce * 0.38);

      if (isFin > 0.01) {
        vec3 finGlow = mix(vec3(0.84, 0.92, 0.86), vec3(1.10, 1.04, 0.92), directSunPatch);
        col = mix(col, finGlow * (0.64 + 0.44 * koiAlb), isFin * (0.18 + 0.36 * finDist));
        float rawFinA = texSample.a * mix(0.99, 0.78, pow(finDist, 0.92));
        outAlpha = mix(1.0, clamp(rawFinA, 0.42, 0.98), isFin);
      }
      col += (paperMicro - 0.5) * 0.020;
    #elif KIND_ID == 5
      // KIND 5: Luminous Gouache Seated DeepSeek娘 Angler, Petticoat, Indigo Ribbon & Seasoned Bamboo Rod!
      if (uHasMap < 0.5) {
        float isRibbon = step(uBaseColor.b, uBaseColor.r) < 0.5 ? 1.0 : 0.0;
        if (isRibbon > 0.5) {
          float ribWeave = sin(vLocalPos.y * 2600.0) * 0.04 + (fbm3(vWorldPos * 220.0) - 0.5) * 0.08;
          vec3 ribLit = uBaseColor * vec3(1.12, 1.10, 1.04) + ribWeave;
          vec3 ribShd = uBaseColor * vec3(0.58, 0.66, 0.72) + ribWeave * 0.5;
          col = mix(ribShd, ribLit, smoothstep(-0.2, 0.5, ndl) * mix(0.22, 1.0, sunVis) * (0.35 + 0.65 * canopyStippled));
        } else {
          float culmFiber = fbm3(vec3(vWorldPos.x * 160.0, vWorldPos.y * 160.0, vWorldPos.z * 55.0));
          vec3 bamLit = mix(vec3(0.76, 0.62, 0.36), vec3(0.88, 0.75, 0.46), culmFiber);
          vec3 bamShd = mix(vec3(0.42, 0.34, 0.21), vec3(0.52, 0.43, 0.26), culmFiber);
          col = mix(bamShd, bamLit, smoothstep(-0.2, 0.55, ndl) * mix(0.30, 1.0, sunVis));
        }
      } else {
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
        col = col / (1.0 + max(vec3(0.0), col - vec3(0.78)) * 0.55);
      }
    #elif KIND_ID == 6
      // KIND 6: Flooded Old World Mossy Stone Pond Bed
      float bedMottle = fbmWarped2(vWorldPos.xz * 7.5);
      float pebbles   = fbm2(vWorldPos.xz * 36.0);
      vec3 deepMud  = vec3(0.085, 0.195, 0.175);
      vec3 mossyBed = vec3(0.215, 0.365, 0.245);
      col = mix(deepMud, mossyBed, bedMottle * 0.65 + pebbles * 0.35);
      col *= mix(0.46, 1.12, smoothstep(0.05, 0.95, sunVis) * (0.40 + 0.60 * canopy));
      col += (paperMicro - 0.5) * 0.020;
    #elif KIND_ID == 7
      // KIND 7: Crisp Botanical Floating Duckweed Pads (outAlpha = 0.45 -> blends seamlessly with water film without harsh black ink rings!)
      float padVar = vVertCol.g;
      float radialRim = smoothstep(0.0022, 0.0036, length(vLocalPos.xz));
      vec3 padDark = vec3(0.205, 0.385, 0.105);
      vec3 padLit  = mix(vec3(0.635, 0.785, 0.205), vec3(0.845, 0.895, 0.295), padVar);
      float padShade = smoothstep(-0.15, 0.68, nW.y * 0.62 + max(0.0, ndl) * 0.48) * mix(0.46, 1.0, sunVis);
      col = mix(padDark, padLit, padShade * (1.0 - radialRim * 0.45));
      col += (paperMicro - 0.5) * 0.025;
      outAlpha = 0.45;
    #elif KIND_ID == 8
      // KIND 8: Red-and-White Spherical Fishing Bobber
      vec3 bobLit = uBaseColor * vec3(1.06, 1.00, 0.90);
      vec3 bobShd = uBaseColor * vec3(0.52, 0.61, 0.62);
      col = mix(bobShd, bobLit, smoothstep(-0.15, 0.55, ndl + (stipple - 0.5) * 0.12) * mix(0.35, 1.0, sunVis));
      float spec = pow(max(0.0, dot(reflect(-normalize(uSunDir), nW), normalize(cameraPosition - vWorldPos))), 16.0);
      col += vec3(0.26, 0.24, 0.19) * spec * sunVis;
    #else
      // KIND 9: Hand-Woven Concentric Braided Golden Straw Sun-Hat
      float rCyl = length(vLocalPos.xz);
      float rStraw = rCyl + max(0.0, vLocalPos.y) * 0.52;
      float angHat = atan(vLocalPos.z, vLocalPos.x);

      float braidCoil  = sin(rStraw * 1520.0 + sin(angHat * 14.0) * 0.55) * 0.5 + 0.5;
      float crossPlait = sin(angHat * 108.0 + rStraw * 860.0) * 0.5 + 0.5;
      float reedFiber  = sin(angHat * 220.0 - rStraw * 320.0) * 0.5 + 0.5;
      float stalkTint  = vnoise2(vec2(rStraw * 210.0, angHat * 22.0));

      float weaveRelief = (braidCoil - 0.5) * 0.26 + (crossPlait - 0.5) * 0.18 + (reedFiber - 0.5) * 0.08;
      float ribbonCreaseAo = mix(0.66, 1.0, smoothstep(0.0012, 0.0068, abs(rCyl - 0.0152)));

      vec3 oatHighlight = vec3(0.962, 0.902, 0.715);
      vec3 goldenWheat  = mix(vec3(0.855, 0.718, 0.432), vec3(0.895, 0.768, 0.485), stalkTint);
      vec3 toastedSienna = vec3(0.688, 0.508, 0.268);
      vec3 coolUmber    = vec3(0.455, 0.368, 0.228);

      float strawLight = clamp(
        (0.38 + 0.52 * smoothstep(-0.22, 0.62, ndl + weaveRelief * 0.85) * mix(0.24, 1.0, sunVis) + 0.18 * skyUp) *
          ribbonCreaseAo,
        0.0,
        1.0
      );
      vec3 strawCol = mix(coolUmber, toastedSienna, smoothstep(0.10, 0.42, strawLight));
      strawCol = mix(strawCol, goldenWheat, smoothstep(0.36, 0.72, strawLight));
      strawCol = mix(strawCol, oatHighlight, smoothstep(0.70, 0.96, strawLight) * directSunPatch);

      float groove = (1.0 - smoothstep(0.15, 0.52, braidCoil)) * 0.15 + (1.0 - smoothstep(0.18, 0.55, crossPlait)) * 0.10;
      strawCol *= 1.0 - groove;
      col = strawCol + (paperMicro - 0.5) * 0.025;
    #endif

    gl_FragColor = vec4(max(col, vec3(0.0)), outAlpha);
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
  uniform vec4 uKoiWakes[4]; // xy = head/mid world xz, zw = velocity * wakeStrength
  uniform vec4 uKoiTails[4]; // xy = caudal tail tip world xz, z = tailFlickIntensity, w = scale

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
    vec2 center = vec2(0.030, 0.005);
    vec2 halfExt = vec2(0.518, 0.233) - vec2(0.014);
    vec2 q = abs(xz - center) - halfExt;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.014;
  }

  void main() {
    vec2 screenUv = (vClipPos.xy / vClipPos.w) * 0.5 + 0.5;
    vec2 xz = vWorldPos.xz;
    float paperMicro = evalPaperMicroGrain();

    vec3 wv = evalWaterWave(xz, uTime);
    vec2 waveGrad = wv.yz;

    // Multi-Koi Subsurface Bow Swell & Caudal Tail-Flick Refractive Wake Distortion!
    float koiCalligraphicWake = 0.0;
    for (int ki = 0; ki < 4; ki++) {
      vec2 kHead = uKoiWakes[ki].xy;
      vec2 kVel  = uKoiWakes[ki].zw;
      float kSpd = length(kVel);
      vec2 kDir  = kSpd > 1e-4 ? (kVel / kSpd) : vec2(1.0, 0.0);
      vec2 kPerp = vec2(-kDir.y, kDir.x);

      vec2 relH = xz - kHead;
      float along = dot(relH, kDir);
      float side  = dot(relH, kPerp);
      float dH    = length(relH);

      // Smooth elliptical bow pressure swell over the koi's back & trailing V-wake
      waveGrad += normalize(relH + vec2(1e-4)) * sin(dH * 78.0 - uTime * 4.8) * exp(-dH * 19.0) * (1.2 + kSpd * 14.0);

      // Subtle V-shaped trailing calligraphic wake lines behind swimming koi during active kicks!
      if (along < 0.008 && along > -0.135) {
        float backDist = max(0.0, 0.008 - along);
        float vSpread = 0.011 + backDist * 0.44;
        float wakeLine = 1.0 - smoothstep(0.0007, 0.0022, abs(abs(side) - vSpread));
        float wakeBreak = smoothstep(0.32, 0.66, vnoise2(xz * 68.0 - kDir * uTime * 1.4 + float(ki) * 7.3));
        float wakeEnv = exp(-backDist * 22.0) * smoothstep(0.015, 0.075, kSpd);
        koiCalligraphicWake = max(koiCalligraphicWake, wakeLine * wakeBreak * wakeEnv * 0.58);
      }

      // Delicate swirl ring at caudal veil-tail tip during lively tail flicks!
      vec2 kTail = uKoiTails[ki].xy;
      float flick = uKoiTails[ki].z;
      if (flick > 0.05) {
        float rTail = evalCalligraphicRipples(xz, kTail, vec2(0.95, 1.05), uTime * 1.15, 0.006, 0.042 * uKoiTails[ki].w, float(ki) * 0.27, flick * 0.46);
        koiCalligraphicWake = max(koiCalligraphicWake, rTail);
      }
    }

    // Subtle optical wave-refraction kick from foot & bobber concentric rings!
    vec2 feetCenterPre = (uToeL + uToeR) * 0.5;
    vec2 dFeetPre = xz - feetCenterPre;
    float rFeetDist = length(dFeetPre);
    if (rFeetDist < 0.085) {
      waveGrad += normalize(dFeetPre + vec2(1e-4)) * sin(rFeetDist * 145.0 - uTime * 3.8) * exp(-rFeetDist * 26.0) * 1.45;
    }
    vec2 dBobPre = xz - uBobber;
    float rBobDist = length(dBobPre);
    if (rBobDist < 0.075) {
      waveGrad += normalize(dBobPre + vec2(1e-4)) * sin(rBobDist * 165.0 - uTime * 4.2) * exp(-rBobDist * 30.0) * (1.1 + uBitePulse * 1.8);
    }

    vec2 refrOffset = clamp(waveGrad * 0.00028, vec2(-0.0036), vec2(0.0036));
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

    // True Optically Refracted Underwater Gouache Ink Contours (@lifelikeone sunken keycap outlines rippling beneath waves!)
    vec2 uPx = vec2(0.00095, 0.00145);
    float udTL = linearizeDepth(texture2D(tUnderwaterDepth, clamp(finalUv + uPx * vec2(-1.0,  1.0), vec2(0.002), vec2(0.998))).x);
    float udTR = linearizeDepth(texture2D(tUnderwaterDepth, clamp(finalUv + uPx * vec2( 1.0,  1.0), vec2(0.002), vec2(0.998))).x);
    float udBL = linearizeDepth(texture2D(tUnderwaterDepth, clamp(finalUv + uPx * vec2(-1.0, -1.0), vec2(0.002), vec2(0.998))).x);
    float udBR = linearizeDepth(texture2D(tUnderwaterDepth, clamp(finalUv + uPx * vec2( 1.0, -1.0), vec2(0.002), vec2(0.998))).x);
    float underEdge = (abs(udTR - udBL) + abs(udTL - udBR)) / max(0.25, underViewZ);
    float underInk = smoothstep(0.0038, 0.0135, underEdge * (0.75 + 0.50 * paperMicro));
    underCol = mix(underCol, underCol * vec3(0.32, 0.44, 0.38), underInk * 0.68);

    // Real-time directional shadow cast by keyboard bezel, moss & DeepSeek娘's legs onto the water!
    float waterSunVis = evalSunShadow(tSunShadow, uShadowVP, vWorldPos, vec3(0.0, 1.0, 0.0));
    float pondCanopy  = evalOldWorldCanopySun(xz, uTime);
    float sunLagoon   = clamp(pondCanopy * mix(0.18, 1.0, waterSunVis), 0.0, 1.0);

    // Luminous Dappled Underwater Gouache Sun Caustics (golden-chartreuse warmth in sun pools!)
    float causA = fbm2(xz * 15.5 + waveGrad * 0.038 + vec2(uTime * 0.14, -uTime * 0.11));
    float causB = vnoise2(xz * 33.0 - vec2(uTime * 0.19, uTime * 0.15));
    float causticPatch = smoothstep(0.38, 0.74, causA * 0.65 + causB * 0.35) * sunLagoon;
    float shallowMask = exp(-waterDepth * 16.0);
    underCol += underCol * vec3(0.38, 0.42, 0.16) * causticPatch * (0.48 + 0.52 * shallowMask);

    // High-Contrast @lifelikeone Lagoon Absorption:
    //   - Crystal-clear sunlit emerald-gold lagoon in canopy sunbeams (vivid Kohaku vermilion & glowing olive-butter sunken keys!)
    //   - Deep moody forest-canopy indigo-viridian depth in shaded peripheral waters!
    float washWater = fbmWarped2(xz * 8.2 + vec2(uTime * 0.045, -uTime * 0.032));
    float effectiveDepth = max(0.0, waterDepth - 0.012);
    vec3 absorbRate = mix(vec3(9.4, 5.2, 5.8), vec3(4.6, 2.35, 3.85), sunLagoon);
    vec3 absorb = exp(-effectiveDepth * absorbRate);
    vec3 scatterSunLit  = mix(vec3(0.24, 0.49, 0.34), vec3(0.41, 0.59, 0.33), washWater);
    vec3 scatterCanopy  = mix(vec3(0.058, 0.185, 0.215), vec3(0.115, 0.278, 0.285), washWater);
    vec3 waterBodyTint  = mix(scatterCanopy, scatterSunLit, sunLagoon * exp(-effectiveDepth * 14.0));
    vec3 col = underCol * absorb + waterBodyTint * (1.0 - absorb);

    // Hand-Brushed Gouache Periwinkle-Cerulean Sky & Stream Ripple Strokes (@lifelikeone crisp horizontal-diagonal brushwork!)
    vec3 viewDir = normalize(cameraPosition - vWorldPos);
    vec3 waterNormal = normalize(vec3(-waveGrad.x * 0.045, 1.0, -waveGrad.y * 0.045));
    float fresnel = pow(1.0 - clamp(dot(waterNormal, viewDir), 0.0, 1.0), 3.0);

    float brushField = fbmWarped2(vec2(xz.x * 5.8 - xz.y * 8.5 + uTime * 0.09, xz.x * 9.5 + xz.y * 14.0 - uTime * 0.06));
    float streakA    = sin(xz.x * 18.0 - xz.y * 46.0 + brushField * 4.6 - uTime * 1.15) * 0.5 + 0.5;
    float streakB    = sin(xz.x * 31.0 - xz.y * 74.0 - brushField * 3.4 - uTime * 1.55) * 0.5 + 0.5;
    float ribbonMask = smoothstep(0.42, 0.74, brushField);
    float skyStroke  = (smoothstep(0.80, 0.96, streakA) * 0.75 + smoothstep(0.86, 0.98, streakB) * 0.45) * ribbonMask;
    float shadeRefl  = mix(1.15, 0.36, sunLagoon);

    vec3 skyReflTone = mix(vec3(0.16, 0.39, 0.49), vec3(0.30, 0.56, 0.66), brushField);
    vec3 glintStroke = mix(vec3(0.42, 0.69, 0.76), vec3(0.68, 0.85, 0.82), sunLagoon);
    col = mix(col, skyReflTone, clamp((fresnel * 0.38 + ribbonMask * 0.08) * shadeRefl, 0.0, 0.28));
    col = mix(col, glintStroke, clamp(skyStroke * 0.34 * mix(1.0, 0.52, sunLagoon), 0.0, 0.30));
    col += (paperMicro - 0.5) * 0.014;

    // Deep Cool Emerald Bezel Drop-Shadow & Wet Waterline Meniscus hugging the Keyboard Bank (@lifelikeone ankle/foot-ripple contrast!)
    float cSdf = chassisRoundedBoxSdf(xz);
    if (cSdf > -0.002 && cSdf < 0.095) {
      float bezelShadow = exp(-max(0.0, cSdf) * 26.0);
      col = mix(col, col * vec3(0.54, 0.68, 0.70), bezelShadow * 0.72);
      float meniscusWob = (vnoise2(xz * 85.0 + uTime * 0.7) - 0.5) * 0.0020;
      float meniscusBreak = smoothstep(0.26, 0.62, vnoise2(xz * 42.0 - uTime * 0.3));
      float meniscus = (1.0 - smoothstep(0.0005, 0.0024, abs(cSdf - 0.0022 + meniscusWob))) * meniscusBreak;
      col = mix(col, mix(vec3(0.58, 0.78, 0.76), vec3(0.88, 0.92, 0.78), sunLagoon), meniscus * 0.56);
    }

    // Delicate Calligraphic Ripples: crisp micro-meniscus around each shoe + unified gentle elliptical arcs + bobber rings!
    vec2 feetCenter = (uToeL + uToeR) * 0.5;
    float shoeKissL = 1.0 - smoothstep(0.0006, 0.0019, abs(length((xz - uToeL) * vec2(1.0, 1.18)) - 0.0115));
    float shoeKissR = 1.0 - smoothstep(0.0006, 0.0019, abs(length((xz - uToeR) * vec2(1.0, 1.18)) - 0.0110));
    float shoeMeniscus = max(shoeKissL, shoeKissR) * smoothstep(0.22, 0.65, vnoise2(xz * 120.0 + uTime * 0.8)) * 0.75;

    float rFeet = evalCalligraphicRipples(xz, feetCenter, vec2(0.86, 1.14), uTime, 0.018, 0.078, 0.05, 0.88);
    float rBob  = evalCalligraphicRipples(
      xz,
      uBobber,
      vec2(0.92, 1.08),
      uTime * (1.0 + uBitePulse * 0.55),
      0.008,
      0.062 + uBitePulse * 0.038,
      0.43,
      0.58 + uBitePulse * 0.42
    );
    float ripples = clamp(max(max(max(shoeMeniscus, rFeet), rBob), koiCalligraphicWake), 0.0, 1.0);
    vec3 rippleInk = mix(vec3(0.68, 0.85, 0.86), vec3(0.94, 0.95, 0.84), sunLagoon);
    col = mix(col, rippleInk, ripples * 0.80);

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
  uniform float uSteinerAmount; // 0..1 Canonical Steins;Gate Reading Steiner radial warp & monochrome drain
  uniform float uSteinerInvert; // 0..1 Sharp photographic B&W negative strobe
  uniform float uSteinerStatic; // 0..1 Analog TV snow & horizontal CRT scanline tear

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

  // Evaluate final Living Illustration frame at uv (with G-buffer Normal+Depth charcoal contours & crisp 2K gouache clarity)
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

    // 5-Tap Contrast-Adaptive Gouache Micro-Detail Sharpening (restores crisp hair strands, keycap legends, apron lace & koi scales!)
    vec3 shN = texture2D(tScene, clamp(uv + vec2(0.0, px.y * 0.92), vec2(0.001), vec2(0.999))).rgb;
    vec3 shS = texture2D(tScene, clamp(uv - vec2(0.0, px.y * 0.92), vec2(0.001), vec2(0.999))).rgb;
    vec3 shE = texture2D(tScene, clamp(uv + vec2(px.x * 0.92, 0.0), vec2(0.001), vec2(0.999))).rgb;
    vec3 shW = texture2D(tScene, clamp(uv - vec2(px.x * 0.92, 0.0), vec2(0.001), vec2(0.999))).rgb;
    vec3 detailBoost = col - 0.25 * (shN + shS + shE + shW);
    col = clamp(col + clamp(detailBoost * mix(0.20, 0.34, dryC), vec3(-0.065), vec3(0.065)), 0.0, 1.0);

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

    vec3 localPigment = col * col * vec3(0.38, 0.41, 0.34);
    vec3 inkCol = mix(localPigment, vec3(0.135, 0.168, 0.138), 0.34);
    col = mix(col, inkCol, clamp(inkAmt, 0.0, 0.74));

    // High-Threshold Specular Sunlight Glint Halation (zero muddy midtone fog over keycaps or character face!)
    vec3 glowAcc = vec3(0.0);
    vec2 bR1 = px * 4.2;
    vec2 bR2 = px * 9.5;
    vec3 s0 = texture2D(tScene, clamp(uv + vec2( bR1.x,  bR1.y), vec2(0.002), vec2(0.998))).rgb;
    vec3 s1 = texture2D(tScene, clamp(uv + vec2(-bR1.x,  bR1.y), vec2(0.002), vec2(0.998))).rgb;
    vec3 s2 = texture2D(tScene, clamp(uv + vec2( bR1.x, -bR1.y), vec2(0.002), vec2(0.998))).rgb;
    vec3 s3 = texture2D(tScene, clamp(uv + vec2(-bR1.x, -bR1.y), vec2(0.002), vec2(0.998))).rgb;
    vec3 s4 = texture2D(tScene, clamp(uv + vec2( bR2.x,  0.0),   vec2(0.002), vec2(0.998))).rgb;
    vec3 s5 = texture2D(tScene, clamp(uv + vec2(-bR2.x,  0.0),   vec2(0.002), vec2(0.998))).rgb;
    vec3 s6 = texture2D(tScene, clamp(uv + vec2( 0.0,    bR2.y), vec2(0.002), vec2(0.998))).rgb;
    vec3 s7 = texture2D(tScene, clamp(uv + vec2( 0.0,   -bR2.y), vec2(0.002), vec2(0.998))).rgb;
    glowAcc += max(vec3(0.0), s0 - vec3(0.86)) + max(vec3(0.0), s1 - vec3(0.86))
             + max(vec3(0.0), s2 - vec3(0.86)) + max(vec3(0.0), s3 - vec3(0.86));
    glowAcc += (max(vec3(0.0), s4 - vec3(0.88)) + max(vec3(0.0), s5 - vec3(0.88))
             +  max(vec3(0.0), s6 - vec3(0.88)) + max(vec3(0.0), s7 - vec3(0.88))) * 0.55;
    col += (glowAcc / 6.2) * vec3(0.16, 0.14, 0.08);

    // Subtle cold-press watercolor cotton paper tooth + Ghibli warm-sun / cool-forest split toning (clean HD clarity!)
    float lumaOut = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(col * vec3(0.965, 1.008, 1.025), col * vec3(1.025, 1.008, 0.965), smoothstep(0.28, 0.68, lumaOut));
    col += (paperTooth - 0.5) * 0.013 + (fineGrain - 0.5) * 0.0038;

    // Gentle deep-forest canopy vignette around outer edges
    vec2 vd = uv - vec2(0.5);
    float vig = clamp(1.0 - dot(vd, vd) * 0.22, 0.82, 1.0);
    col = mix(col * vec3(0.72, 0.86, 0.88), col, vig);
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
    if (uSteinerAmount > 0.001) {
      // Canonical Steins;Gate Reading Steiner optic-nerve barrel warp + horizontal CRT tracking tear!
      vec2 dc = uv - vec2(0.5);
      float r2 = dot(dc, dc);
      float zoomPull = 1.0 - uSteinerAmount * (0.14 + 0.36 * r2);
      float bandIdx = floor(uv.y * 68.0);
      float bandRnd = hash21c(vec2(bandIdx, floor(uTime * 36.0)));
      float tearShift = step(0.80, bandRnd) * (bandRnd - 0.89) * 0.24 * uSteinerStatic;
      uv = clamp(vec2(0.5) + dc * zoomPull + vec2(tearShift, 0.0), vec2(0.002), vec2(0.998));
    }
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

    if (uSteinerAmount > 0.001) {
      // Stark 35mm B&W monochrome contrast + sharp photographic negative strobe + fine 1px analog CRT snow!
      float lumaS = dot(outCol, vec3(0.299, 0.587, 0.114));
      float starkMono = smoothstep(0.11, 0.87, lumaS);
      float negMono = mix(starkMono, 1.0 - starkMono, uSteinerInvert);
      float snow = hash21c(floor(vUv * uResolution) + floor(uTime * 30.0) * 29.7);
      float scan = 0.91 + 0.09 * sin(vUv.y * uResolution.y * 1.5);
      vec3 steinerRgb = vec3(clamp(negMono * scan + (snow - 0.5) * 0.28 * uSteinerStatic, 0.0, 1.0));
      outCol = mix(outCol, steinerRgb, clamp(uSteinerAmount * 1.2, 0.0, 1.0));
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

// Rounded beveled solid 16u 75% keyboard chassis geometry (widened front bezel shelf z1 = 0.238 so angler & hat have zero keycap collision!)
function createBeveledChassisGeometry(): THREE.BufferGeometry {
  // Outer bounds: X in [-0.488, +0.548] (16.0u = 0.960m + symmetrical 38mm stone bezel walls!), Z in [-0.228, +0.238], Y in [-0.030, +0.0288]
  // Inner recessed switch plate well: X in [-0.454, +0.514], Z in [-0.194, +0.184], floor Y = +0.011
  const shape = new THREE.Shape();
  const x0 = -0.488, x1 = 0.548, z0 = -0.228, z1 = 0.238, r = 0.016;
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
  const hx0 = -0.454, hx1 = 0.514, hz0 = -0.194, hz1 = 0.184, hr = 0.006;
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

  private _ensureInteractiveCtx(): AudioContext | null {
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this._startGentleStream();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  playKeyThockAndRipple(pitchSeed = 0.5, isWaterRipple = false): void {
    const ctx = this._ensureInteractiveCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Warm POM / Vintage PBT mechanical switch thock
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    const baseFreq = isWaterRipple ? 420 : 165 + pitchSeed * 52;
    osc.frequency.setValueAtTime(baseFreq * 1.45, now);
    osc.frequency.exponentialRampToValueAtTime(isWaterRipple ? 680 : 72, now + (isWaterRipple ? 0.11 : 0.055));

    gain.gain.setValueAtTime(isWaterRipple ? 0.06 : 0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + (isWaterRipple ? 0.14 : 0.065));

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  playCastSwish(): void {
    const ctx = this._ensureInteractiveCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(590, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.22);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.075, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  playBobberPlop(fromGesture = false): void {
    const ctx = fromGesture ? this._ensureInteractiveCtx() : this.ctx;
    if (!ctx || ctx.state !== "running") return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.085);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playNibblePlink(): void {
    if (!this.ctx || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(540, now);
    osc.frequency.exponentialRampToValueAtTime(720, now + 0.06);
    gain.gain.setValueAtTime(0.042, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.08);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  playBitePlunge(): void {
    if (!this.ctx || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    for (const [delay, f0, f1] of [
      [0.0, 480, 220],
      [0.065, 620, 880],
    ] as const) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(f0, now + delay);
      osc.frequency.exponentialRampToValueAtTime(f1, now + delay + 0.10);
      gain.gain.setValueAtTime(0.085, now + delay);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + delay + 0.13);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + delay);
      osc.stop(now + delay + 0.14);
    }
  }

  playReelClick(tension: number): void {
    const ctx = this._ensureInteractiveCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    const f = 520 + tension * 340;
    osc.frequency.setValueAtTime(f, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.026);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.032);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.036);
  }

  playCatchChime(): void {
    if (!this.ctx || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    // Gentle Oriental pentatonic celadon bell arpeggio (D5 - F#5 - A5 - D6)
    const notes = [587.33, 739.99, 880.0, 1174.66];
    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      const t0 = now + idx * 0.068;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.068, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.42);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.45);
    });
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
  cx: number;
  cz: number;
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
  offX: number;
  offZ: number;
  vx: number;
  vz: number;
  scale: number;
  rotY: number;
  spinVel: number;
  phase: number;
}

interface LivingKoiActor {
  id: string;
  speciesCn: string;
  variant: "Koi_Kohaku" | "Koi_Sanke" | "Koi_Yamabuki";
  scale: number;
  baseDepthY: number;
  baseSpeed: number;
  inspectsBobber: boolean;

  curve: THREE.CatmullRomCurve3;
  loopLength: number;
  arcDist: number;
  speed: number;

  // Free-steering & fishing mini-game state (100% continuous blend with closed spline circuit!)
  freeBlend: number;
  freeX: number;
  freeZ: number;
  freeHeading: number;

  thrust: number;
  kickTimer: number;
  kickDuration: number;
  bobberCooldown: number;
  curiosityBrake: number;

  tailPhase: number;
  pecPhase: number;
  tailAmpSmooth: number;
  glideSmooth: number;
  bankRoll: number;
  prevHeading: number;

  // 8-joint inextensible follow-the-leader backbone in world XZ + Y
  backbone: THREE.Vector3[];
  spineUniforms: THREE.Vector4[];
  motionUniform: THREE.Vector4;

  mesh: THREE.Mesh | null;
  mat: THREE.ShaderMaterial | null;
}

interface ArticulatedWorldAxisJoint {
  bone: THREE.Object3D;
  restQuat: THREE.Quaternion;
  axisA: THREE.Vector3; // Parent-local axis corresponding to World Primary Axis (Lift for Tail, Down-Bend for Rod)
  axisB: THREE.Vector3; // Parent-local axis corresponding to World Secondary Axis (Horizontal Wag for Tail, Yaw for Rod)
  angA: number;
  velA: number;
  angB: number;
  velB: number;
}

type FishingPhase = "casting" | "waiting" | "bite" | "reeling" | "landed";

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
  private sunCam = new THREE.OrthographicCamera(-0.76, 0.78, 0.66, -0.66, 0.15, 3.2);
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
  private pointerHeldKey: KeyRuntime | null = null;
  private pointerHeldAt = 0;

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
    rodTip?: THREE.Object3D;
  } = {};
  private tailJoints: ArticulatedWorldAxisJoint[] = [];
  private rodJoints: ArticulatedWorldAxisJoint[] = [];
  private _tmpQuatA = new THREE.Quaternion();
  private _tmpQuatB = new THREE.Quaternion();
  private tailCurlTimer = 3.2;
  private tailPatTimer = 0;

  // Creekside Koi Fishing Mini-Game State (`溪畔垂钓`)
  private bobberGroup = new THREE.Group();
  private fishingLinePos = new Float32Array(33); // 11-vertex catenary / taut vibrating line
  private fishingLineGeo = new THREE.BufferGeometry();
  private bitePulse = 0;
  private fishPhase: FishingPhase = "waiting";
  private bobberHomeX = -0.105;
  private bobberHomeZ = 0.375;
  private castFrom = new THREE.Vector3(-0.18, 0.14, 0.34);
  private castTo = new THREE.Vector2(-0.105, 0.375);
  private castElapsed = 0;
  private castDuration = 0.46;
  private rodCastWhip = 0;
  private rodBendVel = 0;
  private rodBendCur = 0;
  private rodYawCur = 0;

  private stalkingKoiIdx = -1;
  private waitLureTimer = 1.6;
  private nibblesLeft = 2;
  private nibbleTimer = 0.9;
  private nibbleDip = 0;
  private biteWindowTimer = 0;
  private hookedKoiIdx = -1;
  private reelInputPointer = false;
  private reelInputSpace = false;
  private lineTension = 0;
  private reelProgress = 0;
  private overloadTimer = 0;
  private reelIdleTimer = 0;
  private koiSurgeTimer = 1.1;
  private koiSurgeActive = false;
  private fightAngle = 0;
  private reelClickAccum = 0;
  private landedTimer = 0;
  private catchCount = 0;
  private bestLengthCm = 0;
  private lastHudPhase = "";
  private lastHudPrompt = "";
  private worldlineLoader: WorldlineDivergenceLoader;
  private worldlinePresetIdx = 0;
  private steinerZoomDelta = 0;
  private steinerTremor = 0;
  private gpuWarmupFrames = 0;
  private lastRenderMs = 0;
  private lastShadowUpdateMs = -999;

  private koiActors: LivingKoiActor[] = [];
  private koiWakeUniforms: THREE.Vector4[] = [
    new THREE.Vector4(-0.3, 0.42, 0, 0),
    new THREE.Vector4(-0.2, 0.34, 0, 0),
    new THREE.Vector4(0.22, 0.34, 0, 0),
    new THREE.Vector4(-0.44, 0.40, 0, 0),
  ];
  private koiTailUniforms: THREE.Vector4[] = [
    new THREE.Vector4(-0.4, 0.42, 0, 1.25),
    new THREE.Vector4(-0.28, 0.34, 0, 0.75),
    new THREE.Vector4(0.16, 0.34, 0, 0.66),
    new THREE.Vector4(-0.50, 0.40, 0, 0.58),
  ];
  private _koiPtTmp = new THREE.Vector3();
  private _koiTanTmp = new THREE.Vector3();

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

    // 1024x1024 Float Depth Shadow Map (throttled to 24fps in _tick — cuts shadow GPU load by >85% with soft Vogel PCF!)
    const sunDepthTex = new THREE.DepthTexture(1024, 1024);
    sunDepthTex.type = THREE.FloatType;
    sunDepthTex.minFilter = THREE.NearestFilter;
    sunDepthTex.magFilter = THREE.NearestFilter;
    this.sunShadowTarget = new THREE.WebGLRenderTarget(1024, 1024, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthBuffer: true,
      depthTexture: sunDepthTex,
    });
    const sunTarget = new THREE.Vector3(-0.10, 0.00, 0.24);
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

    const maxSamples = Math.min(2, this.renderer.capabilities.maxSamples || 0);
    this.normalAoTarget = new THREE.WebGLRenderTarget(16, 16, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      samples: 0,
      depthBuffer: true,
    });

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
        uSteinerAmount: { value: 0 },
        uSteinerInvert: { value: 0 },
        uSteinerStatic: { value: 0 },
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

    // Hand off 0ms pitch-black cinema pre-veil immediately to the canonical Steins;Gate 8-Tube Divergence Meter!
    (window as unknown as { __owEngineBooted?: boolean }).__owEngineBooted = true;
    const preVeil = document.getElementById("ow-boot-loader");
    preVeil?.classList.add("is-ready");

    // Initial entry breaks past the 1% Alpha barrier (`0.571024` -> `1.048596` Steins Gate worldline!)
    this.worldlineLoader = new WorldlineDivergenceLoader({
      host: document.body,
      targetDivergence: "1.048596",
      initialDivergence: "0.571024",
      minSpinMs: 1380,
      onSteinerFrame: (st) => {
        this.compositeMat.uniforms.uSteinerAmount.value = st.active ? st.amount : 0;
        this.compositeMat.uniforms.uSteinerInvert.value = st.active ? st.invert : 0;
        this.compositeMat.uniforms.uSteinerStatic.value = st.active ? st.staticAmt : 0;
        this.steinerZoomDelta = st.active ? st.zoomDelta : 0;
        this.steinerTremor = st.active ? st.amount : 0;
      },
      onComplete: () => {
        const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
        if (meta) meta.content = "#eef1ec";
        this.bitePulse = Math.max(this.bitePulse, 0.72);
      },
    });

    void this._bootStagedPipeline();
  }

  private _setBootProgress(pct: number, stageText?: string, detailText?: string): void {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    const bar = document.getElementById("ow-boot-bar");
    const pctEl = document.getElementById("ow-boot-pct");
    const stgEl = document.getElementById("ow-boot-stage");
    const dtlEl = document.getElementById("ow-boot-detail");
    if (bar) bar.style.transform = `scaleX(${(clamped / 100).toFixed(3)})`;
    if (pctEl) pctEl.textContent = clamped < 10 ? `0${clamped}` : String(clamped);
    if (stageText && stgEl) stgEl.textContent = stageText;
    if (detailText && dtlEl) dtlEl.textContent = detailText;
    this.worldlineLoader?.setProgress(
      clamped / 100,
      stageText ? `${stageText}${detailText ? ` · ${detailText}` : ""}` : undefined,
    );
  }

  private _dismissBootVeil(): void {
    this._setBootProgress(100, "世界线 0.571024% 收束完成", "Reading Steiner");
    this.worldlineLoader?.markReady("世界线 0.571024% 收束完成 · 观测者视界重构");
    const loaderEl = document.getElementById("ow-boot-loader");
    if (loaderEl && !loaderEl.classList.contains("is-ready")) {
      requestAnimationFrame(() => {
        loaderEl.classList.add("is-ready");
      });
    }
  }

  private _nextFrame(): Promise<void> {
    return new Promise((resolve) => requestAnimationFrame(() => resolve()));
  }

  private async _bootStagedPipeline(): Promise<void> {
    this._setBootProgress(28, "02 / 构筑水体折射画布", "初始化四阶渲染缓冲");
    await this._nextFrame();

    this._buildFloodedPondAndWater();
    this._handleResize();
    this._setBootProgress(42, "03 / 雕琢沉水键帽与浮萍", "烘焙键帽图集与河床批次");
    await this._nextFrame();

    this._buildVintageKeyboardAndSunkenKeys();
    this._buildDuckweedAndBobber();
    this._initLivingKoiSchool();
    this._bindInteractionsAndUi();

    const ro = new ResizeObserver(() => this._handleResize());
    ro.observe(this.frameEl);

    this._setBootProgress(62, "04 / 唤入溪畔少女与游鲤", "预热特化着色器并流式解码");
    await this._nextFrame();

    // Start live 60fps loop immediately so keyboard & water compile cleanly before GLBs mount
    requestAnimationFrame(() => this._tick());
    this._loadBlenderSculptedAssets();
  }

  private _makeGouacheMaterial(opts: {
    kind: number;
    map?: THREE.Texture | null;
    color?: number;
    koiSpine?: THREE.Vector4[];
    koiMotion?: THREE.Vector4;
    transparent?: boolean;
    doubleSide?: boolean;
  }): THREE.ShaderMaterial {
    const defaultSpine = Array.from({ length: 8 }, (_, j) => new THREE.Vector4(0, -0.018, 0.07 - j * 0.025, 1.0));
    const mat = new THREE.ShaderMaterial({
      defines: {
        KIND_ID: Math.round(opts.kind),
      },
      vertexShader: GOUACHE_VERT,
      fragmentShader: GOUACHE_FRAG,
      transparent: opts.transparent ?? false,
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
        uKoiSpine: { value: opts.koiSpine ?? defaultSpine },
        uKoiMotion: { value: opts.koiMotion ?? new THREE.Vector4(0, 0, 0.5, 0) },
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
        uKoiWakes: { value: this.koiWakeUniforms },
        uKoiTails: { value: this.koiTailUniforms },
      },
    });
    this.waterMesh = new THREE.Mesh(waterGeo, this.waterMat);
    this.waterMesh.position.y = 0.0;
    this.scene.add(this.waterMesh);
  }

  private _paintVintageKeycapAtlas(keyList: { def: KeyDef; cellIdx: number }[]): THREE.CanvasTexture {
    // Crisp 2048x2048 High-DPI dye-sub keycap legend atlas with 16x anisotropic filtering!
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

    const tile = document.createElement("canvas");
    tile.width = 128;
    tile.height = 128;
    const tctx = tile.getContext("2d")!;
    const imgData = tctx.createImageData(128, 128);
    const d = imgData.data;
    let seed = 918273;
    for (let i = 0; i < d.length; i += 4) {
      seed = (seed * 16807) % 2147483647;
      const r = (seed - 1) / 2147483646;
      if (r < 0.08) {
        const light = r < 0.04;
        d[i] = light ? 255 : 110;
        d[i + 1] = light ? 252 : 104;
        d[i + 2] = light ? 240 : 78;
        d[i + 3] = 8;
      }
    }
    tctx.putImageData(imgData, 0, 0);
    const pat = ctx.createPattern(tile, "repeat");
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    for (const item of keyList) {
      const k = item.def;
      const col = item.cellIdx % COLS;
      const row = Math.floor(item.cellIdx / COLS);
      const x0 = col * cw;
      const y0 = row * ch;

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

      ctx.fillStyle = "#f4efe2";
      ctx.fillRect(x0 + cw * 0.80, y0 + ch * 0.80, cw * 0.20, ch * 0.20);

      ctx.save();
      ctx.fillStyle = "#22271e";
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

      if (k.code === "KeyF" || k.code === "KeyJ") {
        ctx.fillStyle = "rgba(34,39,30,0.56)";
        ctx.fillRect(x0 + cw * 0.32, y0 + ch * 0.72, cw * 0.32, 5.0);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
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

    const plateGeo = new THREE.PlaneGeometry(0.976, 0.386, 1, 1);
    plateGeo.rotateX(-Math.PI * 0.5);
    const plateMesh = new THREE.Mesh(plateGeo, chassisMat);
    plateMesh.position.set(0.030, 0.011, -0.004);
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
        const pitchSeed = Math.min(1, Math.max(0, (curU / 16) * 0.75 + (rIdx / 6) * 0.25));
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
        cx: entry.cx,
        cz: entry.cz,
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

    // Art-directed flooded cobblestone field of sunken lettered keycaps (@lifelikeone rich pond-bed density!)
    const candidateSunken: [string, number, number, number, number, number, number][] = [
      // [code, x, baseDepthY, z, rx, ry, rz]
      ["KeyP",  -0.352, -0.073, 0.304,  0.14,  0.28, -0.15],
      ["KeyB",  -0.442, -0.075, 0.320,  0.11,  0.18,  0.13],
      ["KeyO",  -0.535, -0.076, 0.352, -0.12,  0.34, -0.14],
      ["KeyA",  -0.462, -0.075, 0.402,  0.15, -0.54,  0.16],
      ["KeyR",  -0.382, -0.073, 0.392, -0.14,  0.42, -0.12],
      ["KeyL",  -0.388, -0.074, 0.478, -0.15,  0.64, -0.11],
      ["KeyR",  -0.306, -0.073, 0.472,  0.14, -0.34, -0.13],
      ["KeyJ",  -0.272, -0.072, 0.384,  0.12, -0.24,  0.14],
      ["KeyG",  -0.152, -0.071, 0.304, -0.11, -0.28,  0.12],
      ["KeyG",  -0.082, -0.071, 0.332,  0.12,  0.22, -0.11],
      ["KeyV",  -0.194, -0.072, 0.398,  0.13,  0.40, -0.12],
      ["Digit7",-0.182, -0.074, 0.476, -0.14, -0.58,  0.15],
      ["KeyC",  -0.092, -0.070, 0.448,  0.11, -0.18,  0.13], // Sunlit C below bobber
      ["KeyE",  -0.018, -0.069, 0.376, -0.11,  0.26, -0.10], // Sunlit E
      ["KeyB",  -0.016, -0.072, 0.296,  0.12, -0.46, -0.11],
      ["KeyD",   0.058, -0.069, 0.348,  0.13, -0.30,  0.12], // Sunlit D
      ["KeyO",   0.062, -0.073, 0.286, -0.12,  0.35, -0.12],
      ["KeyZ",   0.132, -0.072, 0.326,  0.14,  0.62,  0.11],
      ["KeyU",   0.198, -0.072, 0.294, -0.11,  0.22,  0.13],
      ["Digit2", 0.008, -0.071, 0.456, -0.13,  0.74,  0.14],
      ["KeyN",  -0.062, -0.073, 0.526,  0.14, -0.38,  0.12],
      ["KeyT",  -0.142, -0.074, 0.548, -0.12,  0.30, -0.13],
      ["KeyF",   0.088, -0.071, 0.432, -0.13,  0.46, -0.12],
      ["KeyV",   0.042, -0.072, 0.532,  0.15, -0.26,  0.11],
      ["KeyA",   0.132, -0.072, 0.514,  0.13, -0.48, -0.12],
      ["KeyD",   0.168, -0.071, 0.438, -0.11,  0.32,  0.13],
      ["KeyC",   0.236, -0.072, 0.376,  0.12, -0.36, -0.11],
      ["KeyI",   0.282, -0.073, 0.308, -0.12,  0.44,  0.12],
      ["KeyK",   0.256, -0.072, 0.462,  0.14, -0.28, -0.13],
      ["KeyM",   0.336, -0.073, 0.382, -0.13,  0.52,  0.12],
      ["KeyH",  -0.232, -0.074, 0.556,  0.14,  0.48, -0.12],
      ["KeyY",  -0.478, -0.075, 0.486, -0.13, -0.42,  0.14],
    ];

    const extraCodes = [
      "KeyW", "KeyK", "KeyM", "KeyN", "KeyH", "KeyY", "KeyZ", "KeyX",
      "Digit4", "Digit7", "KeyP", "KeyL", "KeyR", "KeyT", "KeyU", "KeyO",
      "KeyG", "KeyC", "KeyE", "KeyD", "KeyV", "KeyB",
    ];

    let sSeed = 6151;
    const sRand = () => {
      sSeed = (sSeed * 16807) % 2147483647;
      return (sSeed - 1) / 2147483646;
    };
    for (let i = 0; i < 144; i++) {
      const gx = -0.78 + (i % 16) * 0.088 + (sRand() - 0.5) * 0.036;
      const gz = 0.268 + Math.floor(i / 16) * 0.064 + (sRand() - 0.5) * 0.028;
      const code = extraCodes[i % extraCodes.length];
      const depthSlope = Math.min(0.010, Math.max(0.0, (gz - 0.27) * 0.018));
      candidateSunken.push([
        code,
        gx,
        -0.067 - depthSlope - sRand() * 0.006,
        gz,
        (sRand() - 0.5) * 0.32,
        (sRand() - 0.5) * 2.6,
        (sRand() - 0.5) * 0.32,
      ]);
    }
    for (let i = 0; i < 48; i++) {
      const gx = -0.88 + (i % 12) * 0.155 + (sRand() - 0.5) * 0.045;
      const gz = -0.18 + Math.floor(i / 12) * 0.125 + (sRand() - 0.5) * 0.035;
      const code = extraCodes[(i + 5) % extraCodes.length];
      candidateSunken.push([
        code,
        gx,
        -0.072 - sRand() * 0.006,
        gz,
        (sRand() - 0.5) * 0.28,
        (sRand() - 0.5) * 2.4,
        (sRand() - 0.5) * 0.28,
      ]);
    }

    // Strict Non-Overlapping Placement Filter & Repulsion Pass:
    //   1) Outside chassis keep-out [-0.534..+0.594] x [-0.274..+0.284] (zero chassis wall intersection!)
    //   2) Every pair of sunken keycaps separated by >= 0.0565m (> 55.6mm keycap width -> lush @lifelikeone cobblestone mosaic riverbed without overlap!)
    const MIN_KEY_SEP = 0.0565;
    const heroSunken: [string, number, number, number, number, number, number][] = [];
    for (let cIdx = 0; cIdx < candidateSunken.length; cIdx++) {
      const cand = candidateSunken[cIdx];
      let kx = cand[1];
      let kz = cand[3];
      const isHeroCand = cIdx < 32;
      if (kx > -0.534 && kx < 0.594 && kz > -0.274 && kz < 0.284) {
        if (isHeroCand && kz > 0.24) {
          kz = 0.286;
        } else {
          continue;
        }
      }
      for (let iter = 0; iter < (isHeroCand ? 10 : 2); iter++) {
        for (const placed of heroSunken) {
          const dx = kx - placed[1];
          const dz = kz - placed[3];
          const dist = Math.hypot(dx, dz);
          if (dist < MIN_KEY_SEP && isHeroCand) {
            const push = (MIN_KEY_SEP - dist) + 0.0015;
            const inv = dist > 1e-4 ? 1.0 / dist : 1.0;
            kx += (dist > 1e-4 ? dx * inv : 1.0) * push;
            kz += (dist > 1e-4 ? dz * inv : 0.0) * push;
            if (kx > -0.534 && kx < 0.594 && kz > -0.274 && kz < 0.284) {
              kz = 0.286;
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
    const sunkenBakedGeos: THREE.BufferGeometry[] = [];
    const skMat4 = new THREE.Matrix4();
    const skEuler = new THREE.Euler();
    const skQuat = new THREE.Quaternion();
    const skPos = new THREE.Vector3();
    const skScale = new THREE.Vector3(0.94, 0.94, 0.94);

    for (const [code, kx, ky, kz, rx, ry, rz] of heroSunken) {
      const g = geoByCode.get(code) ?? geoByCode.get("KeyA")!;
      // Bake static sunken keycaps into ONE single merged BufferGeometry (1 draw call instead of 80+ draw calls across 4 passes!)
      const baked = g.clone();
      skEuler.set(rx, ry, rz);
      skQuat.setFromEuler(skEuler);
      skPos.set(kx, ky, kz);
      skMat4.compose(skPos, skQuat, skScale);
      baked.applyMatrix4(skMat4);
      sunkenBakedGeos.push(baked);

      this._dummy.position.set(kx + 0.008, -0.0805, kz - 0.006);
      this._dummy.rotation.set(0, ry, 0);
      this._dummy.scale.setScalar(1.0);
      this._dummy.updateMatrix();
      sunkenShadowInst.setMatrixAt(shIdx++, this._dummy.matrix);
    }
    if (sunkenBakedGeos.length > 0) {
      const mergedSunken = mergeGeometries(sunkenBakedGeos, false);
      for (const bg of sunkenBakedGeos) bg.dispose();
      if (mergedSunken) {
        const sunkenFieldMesh = new THREE.Mesh(mergedSunken, keycapMat);
        this.scene.add(sunkenFieldMesh);
      }
    }
    sunkenShadowInst.count = shIdx;
    sunkenShadowInst.instanceMatrix.needsUpdate = true;
    this.sunkenShadowInst = sunkenShadowInst;
    this.scene.add(sunkenShadowInst);
  }

  private _buildDuckweedAndBobber(): void {
    // 1. Multi-Scale Botanical Floating Duckweed Colonies (mother pads + clustered micro-sprouts matching @lifelikeone!)
    const padGeo = new THREE.CylinderGeometry(0.0036, 0.0030, 0.0013, 10);

    const padMat = this._makeGouacheMaterial({ kind: 7, color: 0x95bc34 });
    const colonies: [number, number, number, number][] = [
      // [cx, cz, spread, count]
      [-0.132, 0.386, 0.088, 86], // Lush drifting raft around & below red bobber
      [ 0.062, 0.520, 0.084, 82], // Rich foreground bottom-right sunlit duckweed raft
      [-0.415, 0.258, 0.054, 38], // Hugging wet front-left CTRL/WIN stone waterline
      [ 0.255, 0.258, 0.062, 42], // Center-right chassis waterline colony
      [ 0.478, 0.264, 0.048, 28], // Far-right stone bezel corner colony
    ];

    let dSeed = 31337;
    const dRand = () => {
      dSeed = (dSeed * 16807) % 2147483647;
      return (dSeed - 1) / 2147483646;
    };

    for (const [cx, cz, spread, cnt] of colonies) {
      for (let i = 0; i < cnt; i++) {
        const ang = dRand() * Math.PI * 2;
        const rad = Math.pow(dRand(), 0.72) * spread;
        const px = cx + Math.cos(ang) * rad;
        const pz = cz + Math.sin(ang) * rad * 0.82;
        // Mix 4.2mm mother pads with delicate 1.9mm..2.8mm micro-sprouts!
        const sc = i % 3 === 0 ? 0.85 + dRand() * 0.42 : 0.44 + dRand() * 0.44;

        if (px > -0.498 && px < 0.558 && pz > -0.238 && pz < 0.248) continue;
        if (Math.hypot(px - (-0.220), pz - 0.262) < 0.034) continue;
        if (Math.hypot(px - (-0.105), pz - 0.375) < 0.016) continue;

        const myRad = 0.0039 * sc;
        let overlaps = false;
        for (const other of this.duckweeds) {
          const minSep = myRad + 0.0039 * other.scale + 0.0010;
          if (Math.hypot(px - other.baseX, pz - other.baseZ) < minSep) {
            overlaps = true;
            break;
          }
        }
        if (overlaps) continue;

        this.duckweeds.push({
          baseX: px,
          baseZ: pz,
          offX: 0,
          offZ: 0,
          vx: 0,
          vz: 0,
          scale: sc,
          rotY: dRand() * Math.PI * 2,
          spinVel: 0,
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
      color: 0xf4f2e2,
      transparent: true,
      opacity: 0.92,
    });
    const fishingLine = new THREE.Line(this.fishingLineGeo, lineMat);
    fishingLine.frustumCulled = false;
    this.fishingLine = fishingLine;
    this.scene.add(fishingLine);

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

  private _initLivingKoiSchool(): void {
    // 4-Koi Wide-Radius Pond Ecosystem inspired frame-by-frame by @lifelikeone:
    //   Every circuit uses sweeping >=0.23m turn radii so fish spines form poised, regal calligraphic S/C-curves (ZERO tight hairpin folds!):
    //   0: Hero Kohaku (scale 1.00) — glides in from front-left, hovers & sculls wide fan pectoral fins beside the red bobber,
    //      parts the duckweed raft, sweeps out right, and loops serenely around the pond!
    //   1: Right Companion Kohaku (scale 0.86) — cruises upward along the right duckweed & sunken keycap field (@lifelikeone step_6_shot_1)!
    //   2: Petite Foot-Ripple Sanke (scale 0.56) — weaves a smooth oval right past DeepSeek娘's dangling foot ripples!
    //   3: Tranquil Golden Yamabuki (scale 0.50) — patrols the upper-right sunlit sunken keycaps (@lifelikeone step_60_shot_1)!
    const specs: {
      id: string;
      variant: "Koi_Kohaku" | "Koi_Sanke" | "Koi_Yamabuki";
      scale: number;
      depthY: number;
      baseSpeed: number;
      startFrac: number;
      inspectsBobber: boolean;
      pts: [number, number][];
    }[] = [
      {
        id: "hero_kohaku",
        variant: "Koi_Kohaku",
        scale: 1.00,
        depthY: -0.0230,
        baseSpeed: 0.055,
        startFrac: 0.08,
        inspectsBobber: true,
        pts: [
          [-0.58, 0.525],
          [-0.36, 0.418],
          [-0.156, 0.392], // Gentle sinuous S-approach & pectoral scull beside red bobber (-0.105, 0.375)
          [0.015, 0.468],
          [0.205, 0.558],
          [0.375, 0.495],
          [0.325, 0.365],
          [0.095, 0.315],
          [-0.165, 0.322],
          [-0.445, 0.375],
        ],
      },
      {
        id: "right_kohaku",
        variant: "Koi_Kohaku",
        scale: 0.85,
        depthY: -0.0265,
        baseSpeed: 0.049,
        startFrac: 0.20,
        inspectsBobber: false,
        pts: [
          [0.065, 0.625],
          [0.235, 0.565],
          [0.345, 0.435],
          [0.265, 0.318],
          [0.065, 0.348],
          [-0.035, 0.495],
        ],
      },
      {
        id: "feet_sanke",
        variant: "Koi_Sanke",
        scale: 0.56,
        depthY: -0.0205,
        baseSpeed: 0.060,
        startFrac: 0.24,
        inspectsBobber: false,
        pts: [
          [-0.475, 0.445],
          [-0.315, 0.328],
          [-0.155, 0.308], // Graceful wide arc right outside DeepSeek娘's foot ripples!
          [-0.045, 0.368],
          [-0.145, 0.488],
          [-0.345, 0.515],
        ],
      },
      {
        id: "upper_yamabuki",
        variant: "Koi_Yamabuki",
        scale: 0.50,
        depthY: -0.0225,
        baseSpeed: 0.048,
        startFrac: 0.58,
        inspectsBobber: false,
        pts: [
          [0.225, 0.285],
          [0.425, 0.288],
          [0.565, 0.365],
          [0.515, 0.485],
          [0.335, 0.465],
          [0.195, 0.368],
        ],
      },
    ];

    for (let idx = 0; idx < specs.length; idx++) {
      const sp = specs[idx];
      const curvePts = sp.pts.map(([x, z]) => new THREE.Vector3(x, sp.depthY, z));
      const curve = new THREE.CatmullRomCurve3(curvePts, true, "centripetal", 0.5);
      const loopLength = curve.getLength();
      const arcDist = sp.startFrac * loopLength;
      const segLen = (0.202 * sp.scale) / 7.0;

      const backbone: THREE.Vector3[] = [];
      const spineUniforms: THREE.Vector4[] = [];
      for (let j = 0; j < 8; j++) {
        const dBack = (((arcDist - j * segLen) % loopLength) + loopLength) % loopLength;
        const pt = curve.getPointAt(dBack / loopLength);
        backbone.push(pt.clone());
        spineUniforms.push(new THREE.Vector4(pt.x, pt.y, pt.z, sp.scale));
      }

      const tan0 = curve.getTangentAt(sp.startFrac);
      const heading0 = Math.atan2(tan0.x, tan0.z);
      const pt0 = backbone[0];
      const speciesMap: Record<string, string> = {
        hero_kohaku: "丹顶红白锦鲤",
        right_kohaku: "绯衣红白锦鲤",
        feet_sanke: "大正三色锦鲤",
        upper_yamabuki: "山吹黄金锦鲤",
      };

      this.koiActors.push({
        id: sp.id,
        speciesCn: speciesMap[sp.id] ?? "红白锦鲤",
        variant: sp.variant,
        scale: sp.scale,
        baseDepthY: sp.depthY,
        baseSpeed: sp.baseSpeed,
        inspectsBobber: sp.inspectsBobber,
        curve,
        loopLength,
        arcDist,
        speed: sp.baseSpeed * 0.75,
        freeBlend: 0,
        freeX: pt0.x,
        freeZ: pt0.z,
        freeHeading: heading0,
        thrust: 0.45,
        kickTimer: 0.6 + idx * 0.85,
        kickDuration: 0.38,
        bobberCooldown: 0,
        curiosityBrake: 0,
        tailPhase: idx * 2.1,
        pecPhase: idx * 1.7,
        tailAmpSmooth: 0.45,
        glideSmooth: 0.55,
        bankRoll: 0,
        prevHeading: heading0,
        backbone,
        spineUniforms,
        motionUniform: new THREE.Vector4(idx * 2.1, idx * 1.7, 0.55, 0),
        mesh: null,
        mat: null,
      });
    }
  }

  private _loadBlenderSculptedAssets(): void {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);

    let livingLoadedBytes = 0;
    let anglerLoadedBytes = 0;
    let livingTotalBytes = 1170000;
    let anglerTotalBytes = 1250000;
    let doneCount = 0;

    const reportStreamProgress = () => {
      const loaded = livingLoadedBytes + anglerLoadedBytes;
      const total = Math.max(loaded, livingTotalBytes + anglerTotalBytes);
      const frac = Math.min(1, loaded / Math.max(1, total));
      const pct = 62 + frac * 34;
      const mbLoaded = (loaded / (1024 * 1024)).toFixed(2);
      const mbTotal = (total / (1024 * 1024)).toFixed(2);
      this._setBootProgress(pct, "04 / 唤入溪畔少女与游鲤", `${mbLoaded} / ${mbTotal} MB`);
    };

    const markAssetSettled = () => {
      doneCount += 1;
      if (doneCount >= 2) {
        clearTimeout(fallbackRevealTimer);
        this._dismissBootVeil();
      }
    };

    // Fail-safe: unveil interactive 3D keyboard & stream within 4.2s even on ultra-slow cellular links
    const fallbackRevealTimer = window.setTimeout(() => {
      this._dismissBootVeil();
    }, 4200);

    // 1. Load `old_world_living_assets.glb?v=ow11` (RGBA WebP + Deduped 3-Variant Nishikigoi + Exact 32-Bit Float `TEXCOORD_1` Fin Rig!)
    loader.load(
      "/assets/wilderness/old_world_living_assets.glb?v=ow13",
      (gltf) => {
      const koiProtoGeos = new Map<string, THREE.BufferGeometry>();
      let sharedKoiTex: THREE.Texture | null = null;

      gltf.scene.traverse((obj) => {
        if (!(obj as THREE.Mesh).isMesh) return;
        const m = obj as THREE.Mesh;

        if (m.name === "Moss_Overgrowth") {
          const mossGeo = m.geometry.clone();
          const colAttr = mossGeo.getAttribute("color");
          if (colAttr) {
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
        } else if (
          m.name === "Koi_Kohaku" ||
          m.name === "Koi_Sanke" ||
          m.name === "Koi_Yamabuki"
        ) {
          const stdMat = m.material as THREE.MeshStandardMaterial;
          if (stdMat?.map && !sharedKoiTex) {
            sharedKoiTex = stdMat.map;
            sharedKoiTex.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
          }
          const kGeo = m.geometry.clone();
          const posAttr = kGeo.getAttribute("position");
          // Read pure 32-bit IEEE float `(finKind, finDist)` from `TEXCOORD_1` (`uv1`), 100% immune to sRGB gamma or COLOR_0 synthesis!
          const rigUvAttr = kGeo.getAttribute("uv1") ?? kGeo.getAttribute("uv2");
          const n = posAttr.count;
          const rigArr = new Float32Array(n * 4);
          for (let vi = 0; vi < n; vi++) {
            // Exact 32-bit axial spine fraction: +0.0820 (snout tip) -> -0.1200 (caudal veil-tail tip, span = 0.2020m!)
            const lz = posAttr.getZ(vi);
            const spineFrac = THREE.MathUtils.clamp((0.0820 - lz) / 0.2020, 0.0, 1.0);
            const finKind = rigUvAttr ? rigUvAttr.getX(vi) : 0.0;
            const finDist = rigUvAttr ? THREE.MathUtils.clamp(rigUvAttr.getY(vi), 0.0, 1.0) : 0.0;
            rigArr[vi * 4 + 0] = spineFrac;
            rigArr[vi * 4 + 1] = finKind;
            rigArr[vi * 4 + 2] = finDist;
            rigArr[vi * 4 + 3] = 1.0;
          }
          kGeo.setAttribute("aKoiRig", new THREE.BufferAttribute(rigArr, 4));
          koiProtoGeos.set(m.name, kGeo);
        } else if (m.name === "Switch_Housing_Proto") {
          this.switchHousingProto = m.geometry.clone();
        } else if (m.name === "Switch_Stem_Proto") {
          this.switchStemProto = m.geometry.clone();
        }
      });

      // Instantiate all 4 living pond koi on their closed spline circuits!
      for (const actor of this.koiActors) {
        const proto = koiProtoGeos.get(actor.variant) ?? koiProtoGeos.get("Koi_Kohaku");
        if (!proto) continue;
        const koiMat = this._makeGouacheMaterial({
          kind: 4,
          map: sharedKoiTex,
          koiSpine: actor.spineUniforms,
          koiMotion: actor.motionUniform,
          transparent: true,
          doubleSide: true,
        });
        const koiMesh = new THREE.Mesh(proto, koiMat);
        koiMesh.frustumCulled = false;
        koiMesh.renderOrder = 6;
        this.scene.add(koiMesh);
        actor.mesh = koiMesh;
        actor.mat = koiMat;
      }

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
      livingLoadedBytes = livingTotalBytes;
      reportStreamProgress();
      markAssetSettled();
    },
    (ev) => {
      if (ev.total > 0) livingTotalBytes = ev.total;
      livingLoadedBytes = ev.loaded;
      reportStreamProgress();
    },
    () => {
      markAssetSettled();
    });

    // 2. Load Seated Gouache DeepSeek娘 Angler (`old_world_deepseek_angler.glb?v=ow5`)
    //    Seated cleanly at (-0.235, 0.0382, 0.231) with rotY = 0.14 so BOTH knees & calves clear the z=0.238m front chassis wall by >=12.7mm!
    this.anglerHolder.position.set(-0.235, 0.0382, 0.231);
    this.anglerHolder.rotation.set(0, 0.14, 0);
    this.anglerHolder.scale.setScalar(0.154);
    this.scene.add(this.anglerHolder);

    // Exact Blender-exported rod tip & toe anchors in model space (`old_world_deepseek_angler.glb?v=ow10`):
    this.rodTipAnchor.position.set(0.2399, 0.6046, 1.4528);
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

    loader.load(
      "/assets/wilderness/old_world_deepseek_angler.glb?v=ow14",
      (gltf) => {
      const model = gltf.scene;
      const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
      const rawTailBones: (THREE.Object3D | undefined)[] = [undefined, undefined, undefined, undefined];
      const rawRodBones: (THREE.Object3D | undefined)[] = [undefined, undefined, undefined];

      model.traverse((obj) => {
        obj.frustumCulled = false;
        const n = obj.name;
        if (n.startsWith("Angler_Spine")) this.anglerBones.spine = obj;
        else if (n.startsWith("Angler_Head")) this.anglerBones.head = obj;
        else if (n.startsWith("Angler_Knee_L")) this.anglerBones.kneeL = obj;
        else if (n.startsWith("Angler_Knee_R")) this.anglerBones.kneeR = obj;
        else if (n.startsWith("Angler_Arms")) this.anglerBones.arms = obj;
        else if (n.startsWith("Angler_WhaleTail")) this.anglerBones.whaleTail = obj;
        else if (n.startsWith("Angler_RodTip")) this.anglerBones.rodTip = obj;
        else if (n.startsWith("Angler_Tail_01")) rawTailBones[0] = obj;
        else if (n.startsWith("Angler_Tail_02")) rawTailBones[1] = obj;
        else if (n.startsWith("Angler_Tail_03")) rawTailBones[2] = obj;
        else if (n.startsWith("Angler_Tail_04")) rawTailBones[3] = obj;
        else if (n.startsWith("Angler_Rod_01")) rawRodBones[0] = obj;
        else if (n.startsWith("Angler_Rod_02")) rawRodBones[1] = obj;
        else if (n.startsWith("Angler_Rod_03")) rawRodBones[2] = obj;

        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          if (mesh.name.includes("StrawHat")) {
            // Hide legacy armature-bound hat since our sculpted ribboned straw hat sits cleanly on top of the moss sofa!
            mesh.visible = false;
          }
          const origMat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
          const mapTex = origMat?.map ?? null;
          if (mapTex) {
            mapTex.anisotropy = maxAniso;
          }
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
      this.anglerHolder.updateMatrixWorld(true);

      // Build exact world-axis articulated joints for the 4-bone whale tail & 3-bone elastic bamboo fishing rod!
      const makeWorldJoint = (
        bone: THREE.Object3D,
        worldAxisA: THREE.Vector3,
        worldAxisB: THREE.Vector3,
        initAngA = 0,
      ): ArticulatedWorldAxisJoint => {
        const parentWorldQ = new THREE.Quaternion();
        if (bone.parent) bone.parent.getWorldQuaternion(parentWorldQ);
        const invParentQ = parentWorldQ.clone().invert();
        return {
          bone,
          restQuat: bone.quaternion.clone(),
          axisA: worldAxisA.clone().applyQuaternion(invParentQ).normalize(),
          axisB: worldAxisB.clone().applyQuaternion(invParentQ).normalize(),
          angA: initAngA,
          velA: 0,
          angB: 0,
          velB: 0,
        };
      };

      // Compute exact per-segment horizontal perpendicular world-lift axes `normalize(-dz, 0, dx)` so every segment
      // of the curved behind-the-skirt whale tail lifts 100% vertically (`+Y_world`) off the mossy keyboard shelf!
      const wTailWag = new THREE.Vector3(0, 1, 0);
      this.tailJoints = [];
      const initTailDrop = [0.04, 0.14, 0.22, 0.28];
      const pCurW = new THREE.Vector3();
      const pNextW = new THREE.Vector3();
      for (let ti = 0; ti < 4; ti++) {
        const tb = rawTailBones[ti];
        if (!tb) continue;
        tb.getWorldPosition(pCurW);
        const nextTb = rawTailBones[ti + 1];
        let dxW = -1.0;
        let dzW = 0.0;
        if (nextTb) {
          nextTb.getWorldPosition(pNextW);
          dxW = pNextW.x - pCurW.x;
          dzW = pNextW.z - pCurW.z;
        }
        const hLen = Math.hypot(dxW, dzW);
        const wTailLift =
          hLen > 1e-4
            ? new THREE.Vector3(-dzW / hLen, 0, dxW / hLen)
            : new THREE.Vector3(0, 0, -1);
        this.tailJoints.push(makeWorldJoint(tb, wTailLift, wTailWag, initTailDrop[ti]));
      }

      // Bamboo rod extends along `+Z_world`: rotating around `(1, 0, 0)` bends rod tip DOWN (`-Y_world`) toward water; `(0, 1, 0)` yaws left/right!
      const wRodBend = new THREE.Vector3(1, 0, 0);
      const wRodYaw = new THREE.Vector3(0, 1, 0);
      this.rodJoints = [];
      for (let ri = 0; ri < 3; ri++) {
        const rb = rawRodBones[ri];
        if (rb) {
          this.rodJoints.push(makeWorldJoint(rb, wRodBend, wRodYaw, 0));
        }
      }

      anglerLoadedBytes = anglerTotalBytes;
      reportStreamProgress();
      markAssetSettled();
    },
    (ev) => {
      if (ev.total > 0) anglerTotalBytes = ev.total;
      anglerLoadedBytes = ev.loaded;
      reportStreamProgress();
    },
    () => {
      markAssetSettled();
    });
  }

  private _releasePointerHeldKey(immediate = false): void {
    const heldKey = this.pointerHeldKey;
    if (!heldKey) return;
    this.pointerHeldKey = null;
    const elapsed = performance.now() - this.pointerHeldAt;
    const minHoldMs = 115;
    if (immediate || elapsed >= minHoldMs) {
      heldKey.held = false;
    } else {
      window.setTimeout(() => {
        if (this.pointerHeldKey !== heldKey) {
          heldKey.held = false;
        }
      }, minHoldMs - elapsed);
    }
  }

  private _impartTailBounce(upImpulse: number, wagImpulse = 0): void {
    const segScale = [0.22, 0.62, 0.92, 1.22];
    for (let i = 0; i < this.tailJoints.length; i++) {
      const scale = segScale[i] ?? 0.8;
      this.tailJoints[i].velA = Math.min(2.4, this.tailJoints[i].velA + upImpulse * scale);
      this.tailJoints[i].velB += wagImpulse * scale * 0.85;
    }
  }

  private _pressKey(rt: KeyRuntime, fromPhysical: boolean): void {
    if (!rt.held || !fromPhysical) {
      if (fromPhysical) rt.held = true;
      rt.travel = fromPhysical ? rt.travel : 0.0085;
      rt.vel = fromPhysical ? -0.22 : -0.09;
      this.sound.playKeyThockAndRipple(rt.pitchSeed, false);
      this.bitePulse = Math.max(this.bitePulse, 0.38);

      // Physical mechanical keyboard shockwave transmitted to DeepSeek娘's whale tail resting on the front-left bezel!
      const distToTail = Math.hypot(rt.cx - (-0.315), rt.cz - 0.208);
      const proximity = Math.exp(-Math.pow(distToTail / 0.22, 2.0));
      const shock = 0.24 + 1.05 * proximity;
      this._impartTailBounce(shock, (rt.pitchSeed - 0.5) * 0.65 * (0.4 + proximity));
    }
  }

  private _updateFishingHud(force = false): void {
    const hud = document.getElementById("ow-fishing-hud");
    if (!hud) return;

    let phaseAttr = "waiting";
    let idxLabel = "01 / 溪畔垂钓";
    let prompt = "点击溪水任意处抛竿，静候锦鲤黑漂咬钩";
    let btnText = "抛竿 · SPACE";

    if (this.fishPhase === "casting") {
      phaseAttr = "casting";
      idxLabel = "01 / 挥竿落漂";
      prompt = "浮漂划过溪面…";
      btnText = "抛竿中";
    } else if (this.fishPhase === "waiting") {
      phaseAttr = "waiting";
      if (this.stalkingKoiIdx >= 0) {
        const koi = this.koiActors[this.stalkingKoiIdx];
        idxLabel = "02 / 游鲤试探";
        prompt = `${koi.speciesCn}正靠近浮漂试探，静候黑漂沉水…`;
      } else {
        idxLabel = "01 / 溪畔垂钓";
        prompt = "点击溪水任意处抛竿，静候锦鲤黑漂咬钩";
      }
      btnText = "重抛 · SPACE";
    } else if (this.fishPhase === "bite") {
      phaseAttr = "bite";
      idxLabel = "03 / 黑漂咬钩";
      prompt = "浮漂沉水！立即点击水面或按住空格提竿！";
      btnText = "提竿 · SPACE";
    } else if (this.fishPhase === "reeling") {
      phaseAttr = "reeling";
      idxLabel = "04 / 溜鱼博弈";
      prompt = this.koiSurgeActive
        ? "锦鲤发力冲刺！暂松鼠标或空格卸去张力"
        : "按住鼠标左键或空格收线，留意鱼线张力";
      btnText = "按住收线";
    } else if (this.fishPhase === "landed") {
      phaseAttr = "landed";
      idxLabel = "05 / 溪畔鱼拓";
      prompt = "已拓印鱼获并温柔放归溪水，点击水面继续垂钓";
      btnText = "再抛一竿 · SPACE";
    }

    if (force || phaseAttr !== this.lastHudPhase || prompt !== this.lastHudPrompt) {
      this.lastHudPhase = phaseAttr;
      this.lastHudPrompt = prompt;
      hud.setAttribute("data-phase", phaseAttr);
      const idxEl = document.getElementById("ow-fish-index");
      const prmEl = document.getElementById("ow-fish-prompt");
      const btnEl = document.getElementById("ow-btn-cast");
      if (idxEl) idxEl.textContent = idxLabel;
      if (prmEl) prmEl.textContent = prompt;
      if (btnEl) btnEl.textContent = btnText;
    }

    if (this.fishPhase === "reeling") {
      const tFill = document.getElementById("ow-gauge-tension");
      const rFill = document.getElementById("ow-gauge-reel");
      const tVal = document.getElementById("ow-tension-val");
      const rVal = document.getElementById("ow-reel-val");
      const tPct = Math.round(THREE.MathUtils.clamp(this.lineTension, 0, 1) * 100);
      const rPct = Math.round(THREE.MathUtils.clamp(this.reelProgress, 0, 1) * 100);
      if (tFill) {
        tFill.style.transform = `scaleX(${(tPct / 100).toFixed(3)})`;
        tFill.classList.toggle("is-danger", tPct >= 76);
      }
      if (rFill) {
        rFill.style.transform = `scaleX(${(rPct / 100).toFixed(3)})`;
      }
      if (tVal) tVal.textContent = tPct < 10 ? `0${tPct}` : String(tPct);
      if (rVal) rVal.textContent = rPct < 10 ? `0${rPct}` : String(rPct);
    }
  }

  private _releaseKoiToCircuit(koiIdx: number, burstThrust = 1.12): void {
    if (koiIdx < 0 || koiIdx >= this.koiActors.length) return;
    const koi = this.koiActors[koiIdx];
    // Snap `arcDist` to the closest forward point on `koi.curve` so blend-back is 100% seamless!
    let bestU = 0;
    let bestD = Infinity;
    const SAMPLES = 36;
    for (let s = 0; s < SAMPLES; s++) {
      const u = s / SAMPLES;
      koi.curve.getPointAt(u, this._koiPtTmp);
      const d = Math.hypot(this._koiPtTmp.x - koi.freeX, this._koiPtTmp.z - koi.freeZ);
      if (d < bestD) {
        bestD = d;
        bestU = u;
      }
    }
    koi.arcDist = ((bestU + 0.04) % 1.0) * koi.loopLength;
    koi.thrust = burstThrust;
    koi.kickDuration = 0.55;
    koi.kickTimer = 2.4;
    koi.curiosityBrake = 0;
    koi.bobberCooldown = 3.2;
  }

  private _castBobberTo(rawX: number, rawZ: number, fromGesture = true): void {
    if (this.hookedKoiIdx >= 0) {
      this._releaseKoiToCircuit(this.hookedKoiIdx, 1.15);
      this.hookedKoiIdx = -1;
    }
    if (this.stalkingKoiIdx >= 0) {
      this._releaseKoiToCircuit(this.stalkingKoiIdx, 0.85);
      this.stalkingKoiIdx = -1;
    }

    // Clamp target inside scenic sunlit open pond waters safely in front of keyboard bezel & dangling shoes!
    let tx = THREE.MathUtils.clamp(rawX, -0.48, 0.48);
    let tz = THREE.MathUtils.clamp(rawZ, 0.282, 0.545);
    if (Math.hypot(tx - (-0.23), tz - 0.272) < 0.068) {
      tz = 0.335;
    }

    this.anglerHolder.updateMatrixWorld(true);
    const tipObj = this.anglerBones.rodTip ?? this.rodTipAnchor;
    tipObj.getWorldPosition(this.castFrom);

    this.castTo.set(tx, tz);
    this.castElapsed = 0;
    this.castDuration = 0.44;
    this.fishPhase = "casting";
    this.rodCastWhip = -0.34;
    this.rodBendVel = 2.4;
    this.nibbleDip = 0;
    this.lineTension = 0;
    this.reelProgress = 0;
    this.reelInputPointer = false;
    this.reelInputSpace = false;

    if (fromGesture) {
      this.sound.playCastSwish();
    }
    this._impartTailBounce(0.42, 0.28);
    this._updateFishingHud(true);
  }

  private _castToScenicPondSpot(): void {
    const spots: [number, number][] = [
      [-0.105, 0.378],
      [0.065, 0.395],
      [-0.285, 0.392],
      [0.195, 0.365],
      [-0.025, 0.455],
    ];
    const pick = spots[Math.floor(Math.random() * spots.length)];
    this._castBobberTo(
      pick[0] + (Math.random() - 0.5) * 0.04,
      pick[1] + (Math.random() - 0.5) * 0.03,
      true,
    );
  }

  private _setHookOnBitingKoi(): void {
    if (this.fishPhase !== "bite" || this.stalkingKoiIdx < 0) return;
    this.hookedKoiIdx = this.stalkingKoiIdx;
    this.stalkingKoiIdx = -1;
    this.fishPhase = "reeling";
    this.lineTension = 0.28;
    this.reelProgress = 0.12;
    this.overloadTimer = 0;
    this.reelIdleTimer = 0;
    this.koiSurgeActive = false;
    this.koiSurgeTimer = 1.05;
    this.fightAngle = Math.random() * Math.PI * 2;
    this.bitePulse = 1.0;
    this.rodBendVel += 1.85;
    this.sound.playKeyThockAndRipple(0.82, true);
    this._impartTailBounce(0.85, 0.55);
    this._updateFishingHud(true);
  }

  private _bindInteractionsAndUi(): void {
    // Physical keyboard typing -> depresses sculpted 3D keycaps & controls Spacebar fishing!
    window.addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === "KeyH" && !e.repeat) {
        // Toggle clean wallpaper view AND still press H keycap!
        const isClean = document.body.dataset.clean === "true";
        document.body.dataset.clean = String(!isClean);
      }
      if (e.code === "Space") {
        e.preventDefault();
        if (this.fishPhase === "bite") {
          this.reelInputSpace = true;
          this._setHookOnBitingKoi();
        } else if (this.fishPhase === "reeling") {
          this.reelInputSpace = true;
        } else if (!e.repeat && (this.fishPhase === "waiting" || this.fishPhase === "landed")) {
          this._castToScenicPondSpot();
        }
      }
      let rt = this.keyByCode.get(e.code);
      if (!rt && e.key.length === 1) {
        rt = this.keyByChar.get(e.key.toLowerCase());
      }
      if (rt) {
        this._pressKey(rt, true);
      }
    });

    window.addEventListener("keyup", (e) => {
      if (e.code === "Space") {
        this.reelInputSpace = false;
      }
      let rt = this.keyByCode.get(e.code);
      if (!rt && e.key.length === 1) {
        rt = this.keyByChar.get(e.key.toLowerCase());
      }
      if (rt) rt.held = false;
    });

    // Pointer hover, immediate 3D keycap mouse press, tactile pond-only fishing hook/reel, & damped orbit drag
    this.canvas.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      const rect = this.canvas.getBoundingClientRect();
      this.pointerNdc.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      this.pointerNdc.y = -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);

      this.dragStart.x = e.clientX;
      this.dragStart.y = e.clientY;
      this.dragMoved = false;

      // 1. ALWAYS check 3D keycaps, exposed switches & DeepSeek娘 FIRST so fishing NEVER swallows keyboard clicks!
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      const hits = this.raycaster.intersectObjects(this.hitMeshes, false);
      if (hits.length > 0) {
        const hitObj = hits[0].object;
        const rt = this.keyByHitMesh.get(hitObj);
        if (rt) {
          this._releasePointerHeldKey(true);
          this.pointerHeldKey = rt;
          this.pointerHeldAt = performance.now();
          this._pressKey(rt, true);
          this.dragging = true;
          return;
        }
        if (hitObj === this.anglerHitMesh) {
          this.dragging = true;
          return;
        }
      }

      // 2. Only when clicking on open pond water (`z > 0.242`, off the keyboard chassis!) engage fishing hook-set & reel-hold!
      const pondHits = this.raycaster.intersectObject(this.waterMesh, false);
      const clickedOpenPond = pondHits.length > 0 && pondHits[0].point.z > 0.242;
      if (this.fishPhase === "bite" && clickedOpenPond) {
        this.reelInputPointer = true;
        this.dragging = false;
        this._setHookOnBitingKoi();
        return;
      }
      if (this.fishPhase === "reeling" && clickedOpenPond) {
        this.reelInputPointer = true;
        this.dragging = false;
        return;
      }

      this.dragging = true;
    });

    window.addEventListener("pointercancel", () => {
      this._releasePointerHeldKey(true);
      this.reelInputPointer = false;
      this.dragging = false;
    });

    window.addEventListener("pointermove", (e) => {
      const rect = this.canvas.getBoundingClientRect();
      this.pointerNdc.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      this.pointerNdc.y = -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);

      if (this.dragging) {
        const dx = e.clientX - this.dragStart.x;
        const dy = e.clientY - this.dragStart.y;
        const dist = Math.hypot(dx, dy);
        // Require >8px drag threshold before orbiting so fast mouse clicks on keycaps never drift!
        if (!this.dragMoved && dist <= 8) {
          return;
        }
        if (!this.dragMoved) {
          this.dragMoved = true;
          this._releasePointerHeldKey(true);
        }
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
        let overPond = false;
        if (hits.length === 0) {
          const wHits = this.raycaster.intersectObject(this.waterMesh, false);
          if (wHits.length > 0 && wHits[0].point.z > 0.258) {
            overPond = true;
          }
        }
        this.canvas.classList.toggle(
          "is-interactive",
          hits.length > 0 || overPond || this.fishPhase === "bite" || this.fishPhase === "reeling",
        );
      }
    });

    window.addEventListener("pointerup", (e) => {
      this.reelInputPointer = false;
      const hadPointerKey = this.pointerHeldKey !== null;
      this._releasePointerHeldKey(false);

      const wasClick = this.dragging && !this.dragMoved;
      this.dragging = false;
      if (!wasClick || hadPointerKey) return;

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
          this.bitePulse = 0.85;
          this.tailPatTimer = 1.15;
          this._impartTailBounce(1.15, 0.48);
          return;
        }
      }

      // Clicking open pond water casts the fishing bobber right to that spot in the stream!
      const waterHits = this.raycaster.intersectObject(this.waterMesh, false);
      if (waterHits.length > 0) {
        const hitPt = waterHits[0].point;
        if (hitPt.z > 0.252) {
          this._castBobberTo(hitPt.x, hitPt.z, true);
        } else {
          this.sound.playKeyThockAndRipple(0.5, true);
          this.bitePulse = 0.75;
        }
      }
    });

    this.canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        this.targetZoom = THREE.MathUtils.clamp(
          this.targetZoom + e.deltaY * 0.00045,
          0.76,
          1.36,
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

    const worldlinePresets: WorldlinePreset[] = [
      { divergence: "0.571024" },
      { divergence: "0.337187" },
      { divergence: "1.130205" },
      { divergence: "1.048596" },
    ];
    const btnWorldline = document.getElementById("ow-btn-worldline") as HTMLButtonElement | null;
    btnWorldline?.addEventListener("click", () => {
      const preset = worldlinePresets[this.worldlinePresetIdx % worldlinePresets.length];
      this.worldlinePresetIdx += 1;
      this.worldlineLoader.replayShift(preset);
      this._impartTailBounce(0.78, 0.42);
    });

    const btnCast = document.getElementById("ow-btn-cast") as HTMLButtonElement | null;
    btnCast?.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      if (this.fishPhase === "bite") {
        this.reelInputPointer = true;
        this._setHookOnBitingKoi();
      } else if (this.fishPhase === "reeling") {
        this.reelInputPointer = true;
      } else {
        this._castToScenicPondSpot();
      }
    });
    this._updateFishingHud(true);
  }

  private _handleResize(): void {
    const rect = this.frameEl.getBoundingClientRect();
    const w = Math.max(16, Math.round(rect.width));
    const h = Math.max(16, Math.round(rect.height));
    const rawDpr = Math.min(1.75, Math.max(1, window.devicePixelRatio || 1));
    // Cap pixel budget at 2.35M pixels (~2040x1150 QHD clarity) so 4K/5K monitors never spin up GPU fans on 8K FBOs!
    const MAX_FBO_PIXELS = 2_350_000;
    const budgetScale = Math.sqrt(MAX_FBO_PIXELS / Math.max(1, w * h));
    const dpr = Math.max(0.85, Math.min(rawDpr, budgetScale));
    const fboScale = Math.max(0.85, Math.min(Math.max(1.25, rawDpr), budgetScale));
    const pw = Math.max(16, Math.round(w * fboScale));
    const ph = Math.max(16, Math.round(h * fboScale));

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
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

    // Exact @lifelikeone Monumental Close-Up Telephoto Framing (+ Reading Steiner camera vertigo pulse):
    const tremorT = performance.now() * 0.045;
    const tremorAz = this.steinerTremor > 0.01 ? Math.sin(tremorT * 1.9) * 0.014 * this.steinerTremor : 0;
    const tremorEl = this.steinerTremor > 0.01 ? Math.cos(tremorT * 2.3) * 0.011 * this.steinerTremor : 0;
    const az = -27.5 * (Math.PI / 180) + this.userAzimuth + tremorAz;
    const el = 38.5 * (Math.PI / 180) + this.userElevation + tremorEl;

    const aspect = this.camera.aspect;
    const baseDist = aspect > 1.25 ? 1.54 : 1.64;
    const dist = baseDist * Math.max(0.62, this.zoomFactor + this.steinerZoomDelta);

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

    if (document.hidden) return;
    const nowMs = performance.now();
    // Cap continuous 3D gouache rendering cleanly to 60fps so 144Hz/165Hz/240Hz displays stay cool and silent!
    if (this.gpuWarmupFrames > 2 && nowMs - this.lastRenderMs < 15.6) {
      return;
    }
    this.lastRenderMs = nowMs;

    const now = nowMs * 0.001;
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

    // 1B. Creekside Koi-Pond Fishing Mini-Game State Machine (`casting` -> `waiting` -> `bite` -> `reeling` -> `landed`)
    let bobX = this.bobberHomeX + Math.sin(now * 1.7) * 0.0012;
    let bobZ = this.bobberHomeZ + Math.cos(now * 1.4) * 0.0012;
    let bobY = 0.0008 + Math.sin(now * 2.6) * 0.0007;

    if (this.fishPhase === "casting") {
      this.castElapsed += dt;
      const tCast = THREE.MathUtils.clamp(this.castElapsed / Math.max(0.1, this.castDuration), 0, 1);
      const easeOut = 1 - Math.pow(1 - tCast, 1.85);
      bobX = THREE.MathUtils.lerp(this.castFrom.x, this.castTo.x, easeOut);
      bobZ = THREE.MathUtils.lerp(this.castFrom.z, this.castTo.y, easeOut);
      bobY =
        THREE.MathUtils.lerp(this.castFrom.y, 0.001, tCast) +
        Math.sin(tCast * Math.PI) * 0.082;
      this.rodCastWhip = THREE.MathUtils.lerp(this.rodCastWhip, 0.08, 1 - Math.exp(-dt * 12.0));

      if (tCast >= 1.0) {
        this.bobberHomeX = this.castTo.x;
        this.bobberHomeZ = this.castTo.y;
        bobX = this.bobberHomeX;
        bobZ = this.bobberHomeZ;
        bobY = -0.0035;
        this.fishPhase = "waiting";
        this.waitLureTimer = 0.85;
        this.nibblesLeft = 1 + (Math.random() < 0.55 ? 1 : 0);
        this.nibbleTimer = 0.72;
        this.bitePulse = 0.95;
        this.rodCastWhip = 0;
        this.sound.playBobberPlop(false);

        // Gently part floating duckweed pads around the freshly landed bobber!
        for (let di = 0; di < this.duckweeds.length; di++) {
          const dw = this.duckweeds[di];
          const dxD = dw.baseX + dw.offX - bobX;
          const dzD = dw.baseZ + dw.offZ - bobZ;
          const distD = Math.hypot(dxD, dzD);
          if (distD < 0.068 && distD > 1e-4) {
            const push = (1 - distD / 0.068) * 0.095;
            dw.vx += (dxD / distD) * push;
            dw.vz += (dzD / distD) * push;
          }
        }
        this._updateFishingHud(true);
      }
    } else if (this.fishPhase === "waiting") {
      this.nibbleDip = Math.max(0, this.nibbleDip - dt * 3.6);
      this.waitLureTimer -= dt;

      if (this.waitLureTimer <= 0 && this.stalkingKoiIdx < 0 && this.koiActors.length > 0) {
        let bestIdx = 0;
        let bestDist = Infinity;
        for (let ki = 0; ki < this.koiActors.length; ki++) {
          const cand = this.koiActors[ki];
          const h = cand.backbone[0];
          const penalty = cand.bobberCooldown > 0 ? 0.28 : 0.0;
          const d = Math.hypot(h.x - this.bobberHomeX, h.z - this.bobberHomeZ) + penalty;
          if (d < bestDist) {
            bestDist = d;
            bestIdx = ki;
          }
        }
        const chosen = this.koiActors[bestIdx];
        chosen.freeX = chosen.backbone[0].x;
        chosen.freeZ = chosen.backbone[0].z;
        chosen.freeHeading = chosen.prevHeading;
        this.stalkingKoiIdx = bestIdx;
        this.nibblesLeft = 1 + (Math.random() < 0.5 ? 1 : 0);
        this.nibbleTimer = 0.65;
        this._updateFishingHud(true);
      }

      if (this.stalkingKoiIdx >= 0) {
        const sk = this.koiActors[this.stalkingKoiIdx];
        const dSnout = Math.hypot(
          sk.backbone[0].x - this.bobberHomeX,
          sk.backbone[0].z - this.bobberHomeZ,
        );
        if (dSnout < 0.052) {
          this.nibbleTimer -= dt;
          if (this.nibbleTimer <= 0) {
            if (this.nibblesLeft > 0) {
              this.nibblesLeft -= 1;
              this.nibbleTimer = 0.56 + Math.random() * 0.28;
              this.nibbleDip = 1.0;
              this.bitePulse = Math.max(this.bitePulse, 0.62);
              this.sound.playNibblePlink();
              // Alert distal fluke perk on DeepSeek娘's whale tail!
              for (let ti = 2; ti < this.tailJoints.length; ti++) {
                this.tailJoints[ti].velA = Math.min(1.8, this.tailJoints[ti].velA + 0.44 * (ti - 1));
              }
            } else {
              // Full `黑漂` Bite Plunge!
              this.fishPhase = "bite";
              this.biteWindowTimer = 1.95;
              this.bitePulse = 1.0;
              this.rodBendVel += 1.15;
              this.sound.playBitePlunge();
              this._impartTailBounce(0.58, 0.38);
              this._updateFishingHud(true);
            }
          }
        }
      }
      bobY -= this.nibbleDip * 0.0046;
    } else if (this.fishPhase === "bite") {
      this.biteWindowTimer -= dt;
      this.bitePulse = Math.max(this.bitePulse, 0.76);
      // Classic `黑漂`: bobber plunges cleanly beneath the water surface with rapid tug micro-tremor!
      bobY = -0.0138 + Math.sin(now * 19.0) * 0.0016;
      bobX = this.bobberHomeX + Math.sin(now * 14.0) * 0.0022;
      bobZ = this.bobberHomeZ + Math.cos(now * 15.0) * 0.0022;

      if (this.biteWindowTimer <= 0) {
        // Peaceful wallpaper fallback: koi releases unharmed if viewer is passively watching
        if (this.stalkingKoiIdx >= 0) {
          this._releaseKoiToCircuit(this.stalkingKoiIdx, 0.92);
          this.stalkingKoiIdx = -1;
        }
        this.fishPhase = "waiting";
        this.waitLureTimer = 3.4;
        this._updateFishingHud(true);
      }
    } else if (this.fishPhase === "reeling") {
      const reelingNow = this.reelInputPointer || this.reelInputSpace;
      this.koiSurgeTimer -= dt;
      if (this.koiSurgeTimer <= 0) {
        this.koiSurgeActive = !this.koiSurgeActive;
        this.koiSurgeTimer = this.koiSurgeActive
          ? 0.65 + Math.random() * 0.35
          : 1.15 + Math.random() * 0.55;
        this._updateFishingHud(true);
      }

      if (reelingNow) {
        this.reelIdleTimer = 0;
        const tGain = this.koiSurgeActive ? 0.62 : 0.20;
        const pGain = this.koiSurgeActive ? 0.16 : 0.39;
        this.lineTension = Math.min(1.04, this.lineTension + tGain * dt);
        this.reelProgress = Math.min(1.0, this.reelProgress + pGain * dt);
        this.reelClickAccum += dt * (7.5 + this.lineTension * 9.0);
        if (this.reelClickAccum >= 1.0) {
          this.reelClickAccum -= 1.0;
          this.sound.playReelClick(this.lineTension);
        }
      } else {
        this.reelIdleTimer += dt;
        this.lineTension = Math.max(0.08, this.lineTension - 0.54 * dt);
        this.reelProgress = Math.max(
          0.04,
          this.reelProgress - (this.koiSurgeActive ? 0.075 : 0.025) * dt,
        );
      }

      this.bitePulse = Math.max(this.bitePulse, 0.55 + this.lineTension * 0.42);
      if (this.hookedKoiIdx >= 0) {
        const hk = this.koiActors[this.hookedKoiIdx];
        bobX = hk.backbone[0].x;
        bobZ = hk.backbone[0].z;
        bobY = -0.0095 + Math.sin(now * 21.0) * 0.0014;
      }

      this.overloadTimer =
        this.lineTension >= 0.98
          ? this.overloadTimer + dt
          : Math.max(0, this.overloadTimer - dt * 2.2);

      if (this.overloadTimer > 0.34 || this.reelIdleTimer > 4.8) {
        const wasIdle = this.reelIdleTimer > 4.8 && this.overloadTimer <= 0.34;
        if (this.hookedKoiIdx >= 0) {
          this._releaseKoiToCircuit(this.hookedKoiIdx, wasIdle ? 0.95 : 1.38);
          this.hookedKoiIdx = -1;
        }
        this.reelInputPointer = false;
        this.reelInputSpace = false;
        this.lineTension = 0;
        this.reelProgress = 0;
        this.overloadTimer = 0;
        this.reelIdleTimer = 0;
        this.rodBendVel -= wasIdle ? 0.9 : 2.1;
        this.fishPhase = "waiting";
        this.waitLureTimer = 2.6;
        this._updateFishingHud(true);
        const prmEl = document.getElementById("ow-fish-prompt");
        if (prmEl && !wasIdle) prmEl.textContent = "鱼线张力满载，锦鲤摆尾脱钩游入浮萍深处…";
      } else if (this.reelProgress >= 1.0 && this.hookedKoiIdx >= 0) {
        const caught = this.koiActors[this.hookedKoiIdx];
        const rawCm = 20.4 + caught.scale * 16.4 + (Math.random() - 0.32) * 2.4;
        const lenCm = Math.round(rawCm * 10) / 10;
        this.catchCount += 1;
        if (lenCm > this.bestLengthCm) this.bestLengthCm = lenCm;

        const cntEl = document.getElementById("ow-catch-count");
        const bestEl = document.getElementById("ow-best-len");
        const specEl = document.getElementById("ow-fish-specimen");
        if (cntEl) cntEl.textContent = this.catchCount < 10 ? `0${this.catchCount}` : String(this.catchCount);
        if (bestEl) bestEl.textContent = this.bestLengthCm.toFixed(1);
        if (specEl) specEl.textContent = `鱼拓 · ${caught.speciesCn} ${lenCm.toFixed(1)} cm`;

        this.sound.playCatchChime();
        this.bitePulse = 1.0;
        this.tailPatTimer = 1.75;
        this._impartTailBounce(1.18, 0.68);
        this._releaseKoiToCircuit(this.hookedKoiIdx, 1.26);
        this.hookedKoiIdx = -1;
        this.reelInputPointer = false;
        this.reelInputSpace = false;
        this.lineTension = 0;
        this.reelProgress = 0;
        this.rodBendVel -= 1.45;
        this.fishPhase = "landed";
        this.landedTimer = 3.6;
        this._updateFishingHud(true);
      } else {
        this._updateFishingHud(false);
      }
    } else if (this.fishPhase === "landed") {
      this.landedTimer -= dt;
      if (this.landedTimer <= 0) {
        this.fishPhase = "waiting";
        this.waitLureTimer = 1.8;
        this._updateFishingHud(true);
      }
    }

    // 2. Seated DeepSeek娘 Micro-Motion + 4-Bone Gravity/Keyboard-Contact Whale-Tail Physics + 3-Bone Elastic Bamboo Rod!
    const breath = Math.sin(now * 1.35);
    const toeSwingL = -(0.5 + 0.5 * Math.sin(now * 1.65)) * 0.024;
    const toeSwingR = -(0.5 + 0.5 * Math.sin(now * 1.65 + 2.4)) * 0.024;
    const reelLean = this.fishPhase === "reeling" ? 0.055 + this.lineTension * 0.065 : 0;

    if (this.anglerBones.spine) {
      this.anglerBones.spine.rotation.x =
        breath * 0.014 - Math.sin(this.bitePulse * Math.PI) * 0.032 - reelLean;
    }
    if (this.anglerBones.head) {
      const lookBobX = THREE.MathUtils.clamp((bobX - (-0.20)) * 0.22, -0.10, 0.12);
      this.anglerBones.head.rotation.y = Math.sin(now * 0.65) * 0.028 + lookBobX;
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
        Math.sin(now * 1.4) * 0.012 -
        Math.sin(this.bitePulse * Math.PI) * 0.065 -
        reelLean * 1.35 +
        this.rodCastWhip * 0.45;
    }

    // 2B. 4-Segment Whale-Tail Gravity & Mossy-Keyboard-Surface Contact Physics (`Angler_Tail_01..04`)
    if (this.tailPatTimer > 0) {
      this.tailPatTimer = Math.max(0, this.tailPatTimer - dt);
    }
    this.tailCurlTimer -= dt;
    if (this.tailCurlTimer <= 0 && this.fishPhase === "waiting") {
      this.tailCurlTimer = 4.8 + Math.random() * 2.8;
      // Lazy cat-like distal fluke curl that lifts slightly off the moss and settles back under gravity!
      for (let ti = 2; ti < this.tailJoints.length; ti++) {
        this.tailJoints[ti].velA = Math.min(1.4, this.tailJoints[ti].velA + 0.34 * (ti - 1.1));
      }
    }

    const wagExcitement =
      this.fishPhase === "bite"
        ? 0.85
        : this.fishPhase === "reeling"
          ? 0.65 + this.lineTension * 0.35
          : this.tailPatTimer > 0
            ? Math.min(1.0, this.tailPatTimer * 0.95)
            : 0.0;

    for (let ti = 0; ti < this.tailJoints.length; ti++) {
      const tj = this.tailJoints[ti];
      const gravityAcc = -(5.4 + ti * 1.15); // Downward gravity pulling tail onto the mossy keyboard shelf!
      const parentLift = ti > 0 ? this.tailJoints[ti - 1].angA : 0;
      const coupleLift = (parentLift * 0.56 - tj.angA) * (15.0 - ti * 1.7);
      const liftWave =
        wagExcitement > 0.01
          ? (0.5 + 0.5 * Math.sin(now * 9.4 - ti * 0.85)) * wagExcitement * (1.8 + ti * 0.85)
          : 0;

      tj.velA += (gravityAcc + coupleLift + liftWave - tj.velA * 5.6) * dt;
      tj.angA += tj.velA * dt;

      // Physical keyboard bezel moss cushion floor (`angA = -0.008`) with soft elastomeric bounce restitution (`0.27`)!
      const mossFloorA = -0.008;
      if (tj.angA <= mossFloorA) {
        tj.angA = mossFloorA;
        if (tj.velA < -0.045) {
          tj.velA = -tj.velA * 0.27;
        } else {
          tj.velA = 0;
        }
      }
      tj.angA = Math.min(0.44, tj.angA);

      // Horizontal sweep across the mossy bezel shelf (higher moss contact friction when resting on surface!)
      const onSurface = tj.angA <= 0.016;
      const dampB = onSurface ? 9.2 : 4.8;
      const parentWag = ti > 0 ? this.tailJoints[ti - 1].angB : 0;
      const idleFlukeBreath = Math.sin(now * 1.25 - ti * 0.65) * (0.008 + ti * 0.007);
      const wagWave =
        wagExcitement > 0.01
          ? Math.sin(now * 7.6 - ti * 0.78) * wagExcitement * (2.5 + ti * 1.05)
          : 0;

      tj.velB += ((idleFlukeBreath + parentWag * 0.36 - tj.angB) * 18.0 + wagWave - tj.velB * dampB) * dt;
      tj.angB = THREE.MathUtils.clamp(tj.angB + tj.velB * dt, -0.18, 0.17);

      this._tmpQuatA.setFromAxisAngle(tj.axisA, tj.angA);
      this._tmpQuatB.setFromAxisAngle(tj.axisB, tj.angB);
      this._tmpQuatA.multiply(this._tmpQuatB);
      tj.bone.quaternion.multiplyQuaternions(this._tmpQuatA, tj.restQuat);
    }

    // 2C. 3-Segment Elastic Bamboo Fishing Rod Flex (`Angler_Rod_01..03`)
    let targetRodBend = Math.sin(now * 1.4) * 0.010;
    if (this.fishPhase === "casting") {
      targetRodBend = this.rodCastWhip;
    } else if (this.fishPhase === "bite") {
      targetRodBend = 0.15 + Math.sin(now * 18.5) * 0.032;
    } else if (this.fishPhase === "reeling") {
      targetRodBend =
        0.13 +
        this.lineTension * 0.35 +
        (this.koiSurgeActive ? Math.sin(now * 22.0) * 0.032 : Math.sin(now * 9.0) * 0.012);
    }
    const rodForce = (targetRodBend - this.rodBendCur) * 185.0 - this.rodBendVel * 18.5;
    this.rodBendVel += rodForce * dt;
    this.rodBendCur = THREE.MathUtils.clamp(this.rodBendCur + this.rodBendVel * dt, -0.36, 0.56);

    const targetRodYaw = THREE.MathUtils.clamp(
      Math.atan2(bobX - (-0.195), Math.max(0.10, bobZ - 0.255)) - 0.16,
      -0.38,
      0.38,
    );
    this.rodYawCur = THREE.MathUtils.lerp(this.rodYawCur, targetRodYaw, 1 - Math.exp(-dt * 8.0));

    const rodFlexWeights = [0.22, 0.36, 0.48];
    const rodYawWeights = [0.42, 0.34, 0.24];
    for (let ri = 0; ri < this.rodJoints.length; ri++) {
      const rj = this.rodJoints[ri];
      this._tmpQuatA.setFromAxisAngle(rj.axisA, this.rodBendCur * (rodFlexWeights[ri] ?? 0.33));
      this._tmpQuatB.setFromAxisAngle(rj.axisB, this.rodYawCur * (rodYawWeights[ri] ?? 0.33));
      this._tmpQuatA.multiply(this._tmpQuatB);
      rj.bone.quaternion.multiplyQuaternions(this._tmpQuatA, rj.restQuat);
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

    // 3. Biomechanical 4-Koi Swimming Ecosystem + Seamless Free-Steering Lure & Figure-8 Hooked Duel!
    let koiNearBob = 0;
    for (let ki = 0; ki < this.koiActors.length; ki++) {
      const koi = this.koiActors[ki];
      const isStalking =
        ki === this.stalkingKoiIdx && (this.fishPhase === "waiting" || this.fishPhase === "bite");
      const isHooked = ki === this.hookedKoiIdx && this.fishPhase === "reeling";

      if (koi.bobberCooldown > 0) {
        koi.bobberCooldown = Math.max(0, koi.bobberCooldown - dt);
      }

      const headNow = koi.backbone[0];
      const distBob = Math.hypot(headNow.x - bobX, headNow.z - bobZ);
      koiNearBob = Math.max(koiNearBob, Math.exp(-Math.pow(distBob / 0.068, 2.0)));

      let headPosX = 0;
      let headPosZ = 0;
      let heading = koi.prevHeading;

      if (isHooked) {
        koi.freeBlend = 1.0;
        this.fightAngle += dt * (this.koiSurgeActive ? 2.95 : 1.42);
        const anchorX = THREE.MathUtils.lerp(this.bobberHomeX, -0.175, this.reelProgress * 0.82);
        const anchorZ = THREE.MathUtils.lerp(this.bobberHomeZ, 0.296, this.reelProgress * 0.82);
        const sweepAmp = 0.135 * (1.0 - this.reelProgress * 0.55);
        const goalX = THREE.MathUtils.clamp(
          anchorX + Math.sin(this.fightAngle) * sweepAmp,
          -0.46,
          0.46,
        );
        const goalZ = THREE.MathUtils.clamp(
          anchorZ + Math.sin(this.fightAngle * 2.0) * 0.048,
          0.282,
          0.555,
        );

        const dxG = goalX - koi.freeX;
        const dzG = goalZ - koi.freeZ;
        const desiredYaw = Math.hypot(dxG, dzG) > 1e-4 ? Math.atan2(dxG, dzG) : koi.freeHeading;
        let diff = desiredYaw - koi.freeHeading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        koi.freeHeading += THREE.MathUtils.clamp(diff, -3.6 * dt, 3.6 * dt);

        koi.thrust = THREE.MathUtils.lerp(
          koi.thrust,
          this.koiSurgeActive ? 1.42 : 1.04,
          1 - Math.exp(-dt * 10.0),
        );
        koi.curiosityBrake = 0;
        const fightSpd = koi.baseSpeed * (this.koiSurgeActive ? 2.05 : 1.38);
        koi.speed = THREE.MathUtils.lerp(koi.speed, fightSpd, 1 - Math.exp(-dt * 7.0));

        koi.freeX = THREE.MathUtils.clamp(
          koi.freeX + Math.sin(koi.freeHeading) * koi.speed * dt,
          -0.52,
          0.52,
        );
        koi.freeZ = THREE.MathUtils.clamp(
          koi.freeZ + Math.cos(koi.freeHeading) * koi.speed * dt,
          0.278,
          0.57,
        );
        // Pull gently toward landing anchor when player holds reel!
        if (this.reelInputPointer || this.reelInputSpace) {
          koi.freeX = THREE.MathUtils.lerp(koi.freeX, goalX, 1 - Math.exp(-dt * 3.6));
          koi.freeZ = THREE.MathUtils.lerp(koi.freeZ, goalZ, 1 - Math.exp(-dt * 3.6));
        }

        headPosX = koi.freeX;
        headPosZ = koi.freeZ;
        heading = koi.freeHeading;
        this._koiTanTmp.set(Math.sin(heading), 0, Math.cos(heading));
      } else if (isStalking) {
        koi.freeBlend = THREE.MathUtils.lerp(koi.freeBlend, 1.0, 1 - Math.exp(-dt * 4.2));
        const dxB = this.bobberHomeX - koi.freeX;
        const dzB = this.bobberHomeZ - koi.freeZ;
        const dToBob = Math.hypot(dxB, dzB);
        const desiredYaw = dToBob > 1e-4 ? Math.atan2(dxB, dzB) : koi.freeHeading;
        let diff = desiredYaw - koi.freeHeading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        koi.freeHeading += THREE.MathUtils.clamp(diff, -2.25 * dt, 2.25 * dt);

        if (this.fishPhase === "bite") {
          koi.curiosityBrake = 0.55;
          koi.thrust = 0.88;
          koi.speed = THREE.MathUtils.lerp(koi.speed, koi.baseSpeed * 0.25, 1 - Math.exp(-dt * 6.0));
        } else if (dToBob < 0.038) {
          koi.curiosityBrake = THREE.MathUtils.lerp(koi.curiosityBrake, 0.86, 1 - Math.exp(-dt * 6.0));
          koi.thrust = THREE.MathUtils.lerp(koi.thrust, 0.26, 1 - Math.exp(-dt * 5.0));
          koi.speed = THREE.MathUtils.lerp(koi.speed, koi.baseSpeed * 0.14, 1 - Math.exp(-dt * 6.0));
        } else {
          koi.curiosityBrake = THREE.MathUtils.lerp(koi.curiosityBrake, 0.0, 1 - Math.exp(-dt * 4.0));
          koi.thrust = THREE.MathUtils.lerp(koi.thrust, 0.86, 1 - Math.exp(-dt * 6.0));
          koi.speed = THREE.MathUtils.lerp(koi.speed, koi.baseSpeed * 1.18, 1 - Math.exp(-dt * 5.0));
        }

        koi.freeX = THREE.MathUtils.clamp(
          koi.freeX + Math.sin(koi.freeHeading) * koi.speed * dt,
          -0.54,
          0.54,
        );
        koi.freeZ = THREE.MathUtils.clamp(
          koi.freeZ + Math.cos(koi.freeHeading) * koi.speed * dt,
          0.274,
          0.58,
        );

        // Also advance circuit cursor silently so blend stays close
        koi.arcDist = (koi.arcDist + koi.baseSpeed * 0.4 * dt) % koi.loopLength;
        koi.curve.getPointAt(koi.arcDist / koi.loopLength, this._koiPtTmp);

        headPosX = THREE.MathUtils.lerp(this._koiPtTmp.x, koi.freeX, koi.freeBlend);
        headPosZ = THREE.MathUtils.lerp(this._koiPtTmp.z, koi.freeZ, koi.freeBlend);
        heading = koi.freeHeading;
        this._koiTanTmp.set(Math.sin(heading), 0, Math.cos(heading));
      } else {
        if (koi.inspectsBobber && koi.freeBlend < 0.05) {
          if (distBob < 0.088 && koi.bobberCooldown <= 0 && koi.curiosityBrake < 0.05) {
            koi.curiosityBrake = 0.78;
            koi.bobberCooldown = 7.5;
            koi.kickDuration = 0;
            koi.kickTimer = 1.65;
          }
        }

        if (koi.curiosityBrake > 0) {
          koi.curiosityBrake = Math.max(0, koi.curiosityBrake - dt * 0.46);
          if (koi.curiosityBrake <= 0.04) {
            koi.curiosityBrake = 0;
            koi.thrust = 1.08;
            koi.kickDuration = 0.48;
            koi.kickTimer = 2.6;
          }
        }

        // Natural Nishikigoi Kick -> Glide state rhythm
        koi.kickTimer -= dt;
        if (koi.kickTimer <= 0 && koi.curiosityBrake < 0.15) {
          koi.kickDuration = 0.36 + ((ki * 0.13) % 0.22);
          koi.kickTimer = 2.1 + ((ki * 0.73 + Math.sin(now * 0.7 + ki)) * 0.5 + 0.5) * 1.6;
        }
        if (koi.kickDuration > 0) {
          koi.kickDuration -= dt;
          koi.thrust = THREE.MathUtils.lerp(koi.thrust, 0.96, 1 - Math.exp(-dt * 11.0));
        } else {
          koi.thrust = THREE.MathUtils.lerp(koi.thrust, 0.14, 1 - Math.exp(-dt * 1.85));
        }

        let targetSpeed =
          koi.baseSpeed * (0.38 + 0.96 * koi.thrust) * (1.0 - koi.curiosityBrake * 0.74);

        const uAhead = ((koi.arcDist + 0.085 * koi.scale) % koi.loopLength) / koi.loopLength;
        koi.curve.getPointAt(uAhead, this._koiPtTmp);
        for (let kj = 0; kj < this.koiActors.length; kj++) {
          if (kj === ki) continue;
          const other = this.koiActors[kj];
          const minClear = 0.095 * (koi.scale + other.scale);
          for (const bj of [0, 3, 6]) {
            const op = other.backbone[bj];
            const dPair = Math.hypot(this._koiPtTmp.x - op.x, this._koiPtTmp.z - op.z);
            if (dPair < minClear) {
              targetSpeed *= THREE.MathUtils.clamp((dPair / minClear) * 0.45, 0.12, 1.0);
            }
          }
        }

        koi.speed = THREE.MathUtils.lerp(koi.speed, targetSpeed, 1 - Math.exp(-dt * 4.6));
        koi.arcDist = (koi.arcDist + koi.speed * dt) % koi.loopLength;
        const uNorm = koi.arcDist / koi.loopLength;
        koi.curve.getPointAt(uNorm, this._koiPtTmp);
        koi.curve.getTangentAt(uNorm, this._koiTanTmp);
        const circuitHeading = Math.atan2(this._koiTanTmp.x, this._koiTanTmp.z);

        if (koi.freeBlend > 0.002) {
          koi.freeBlend = Math.max(0, koi.freeBlend - dt * 0.62);
          koi.freeX += Math.sin(koi.freeHeading) * koi.speed * dt;
          koi.freeZ = Math.max(0.274, koi.freeZ + Math.cos(koi.freeHeading) * koi.speed * dt);
          headPosX = THREE.MathUtils.lerp(this._koiPtTmp.x, koi.freeX, koi.freeBlend);
          headPosZ = THREE.MathUtils.lerp(this._koiPtTmp.z, koi.freeZ, koi.freeBlend);
          const dxMix = headPosX - headNow.x;
          const dzMix = headPosZ - headNow.z;
          heading = Math.hypot(dxMix, dzMix) > 1e-5 ? Math.atan2(dxMix, dzMix) : circuitHeading;
          this._koiTanTmp.set(Math.sin(heading), 0, Math.cos(heading));
        } else {
          koi.freeBlend = 0;
          headPosX = this._koiPtTmp.x;
          headPosZ = this._koiPtTmp.z;
          koi.freeX = headPosX;
          koi.freeZ = headPosZ;
          koi.freeHeading = circuitHeading;
          heading = circuitHeading;
        }
      }

      const depthLift =
        isHooked ? 0.0065 : isStalking ? 0.0038 : koi.curiosityBrake * 0.0020;
      const depthBob = Math.sin(now * 1.15 + ki * 1.9) * 0.0011 + depthLift;
      const newHeadY = koi.baseDepthY + depthBob;

      // Smooth turn banking roll from angular yaw rate
      let dYaw = heading - koi.prevHeading;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      koi.prevHeading = heading;
      const targetBank = THREE.MathUtils.clamp((dYaw / Math.max(0.004, dt)) * 0.11, -0.26, 0.26);
      koi.bankRoll = THREE.MathUtils.lerp(koi.bankRoll, targetBank, 1 - Math.exp(-dt * 6.5));

      // Advance biomechanical fin & spine wave phases — always preserve a supple living S-posture even during slow glides!
      koi.tailAmpSmooth = THREE.MathUtils.lerp(
        koi.tailAmpSmooth,
        0.52 + 0.58 * koi.thrust,
        1 - Math.exp(-dt * 6.0),
      );
      const targetGlide = THREE.MathUtils.clamp(
        1.05 - koi.thrust * 0.88 + koi.curiosityBrake * 0.55,
        0.0,
        1.0,
      );
      koi.glideSmooth = THREE.MathUtils.lerp(koi.glideSmooth, targetGlide, 1 - Math.exp(-dt * 5.5));

      koi.tailPhase += dt * (1.85 + 4.95 * koi.thrust);
      koi.pecPhase += dt * (2.4 + 2.8 * koi.glideSmooth);

      // Update 8-joint inextensible follow-the-leader backbone with anatomical max-bend-angle clamp (<=12.5 deg/joint)!
      const segLen = (0.204 * koi.scale) / 7.0;
      koi.backbone[0].set(headPosX, newHeadY, headPosZ);
      let prevSegAng = heading + Math.PI; // points backward from head along -tangent
      const MAX_JOINT_BEND = 0.22;
      for (let j = 1; j < 8; j++) {
        const prev = koi.backbone[j - 1];
        const cur = koi.backbone[j];
        const dx = cur.x - prev.x;
        const dz = cur.z - prev.z;
        let segAng = Math.hypot(dx, dz) > 1e-5 ? Math.atan2(dx, dz) : prevSegAng;
        let dAng = segAng - prevSegAng;
        if (dAng > Math.PI) dAng -= Math.PI * 2;
        if (dAng < -Math.PI) dAng += Math.PI * 2;
        dAng = THREE.MathUtils.clamp(dAng, -MAX_JOINT_BEND, MAX_JOINT_BEND);
        segAng = prevSegAng + dAng;
        prevSegAng = segAng;

        cur.x = prev.x + Math.sin(segAng) * segLen;
        cur.z = prev.z + Math.cos(segAng) * segLen;
        cur.y = THREE.MathUtils.lerp(cur.y, prev.y - 0.00018 * j, 1 - Math.exp(-dt * 12.0));
      }

      // Superimpose supple carangiform travelling propulsive wave perpendicular to the curved backbone!
      for (let j = 0; j < 8; j++) {
        const s = j / 7.0;
        const pA = koi.backbone[Math.max(0, j - 1)];
        const pB = koi.backbone[Math.min(7, j + 1)];
        let txJ = pA.x - pB.x;
        let tzJ = pA.z - pB.z;
        const tLen = Math.hypot(txJ, tzJ);
        if (tLen > 1e-5) {
          txJ /= tLen;
          tzJ /= tLen;
        } else {
          txJ = 0;
          tzJ = 1;
        }
        // Right normal perpendicular to local backbone tangent
        const nxJ = tzJ;
        const nzJ = -txJ;

        // Carangiform envelope: steady head around gill pivot (s=0.18), supple posterior S-curve & flowing forked veil-tail!
        const headRecoil = (0.18 - Math.min(0.18, s)) * 0.012;
        const bodyWhip = Math.pow(Math.max(0.0, s - 0.14) / 0.86, 1.62) * 0.029;
        const waveLat =
          Math.sin(s * 4.75 - koi.tailPhase) *
          (headRecoil + bodyWhip) *
          koi.scale *
          koi.tailAmpSmooth;

        koi.spineUniforms[j].set(
          koi.backbone[j].x + nxJ * waveLat,
          koi.backbone[j].y,
          koi.backbone[j].z + nzJ * waveLat,
          koi.scale,
        );
      }

      koi.motionUniform.set(koi.tailPhase, koi.pecPhase, koi.glideSmooth, koi.bankRoll);

      // Feed water surface wake & caudal tail-flick swirl uniforms
      if (ki < 4) {
        const shoulder = koi.spineUniforms[1];
        const tailTip = koi.spineUniforms[7];
        this.koiWakeUniforms[ki].set(
          shoulder.x,
          shoulder.z,
          this._koiTanTmp.x * koi.speed,
          this._koiTanTmp.z * koi.speed,
        );
        this.koiTailUniforms[ki].set(
          tailTip.x,
          tailTip.z,
          THREE.MathUtils.clamp((koi.thrust - 0.35) * 1.35, 0.0, 1.0),
          koi.scale,
        );
      }
    }

    // 4. Momentum-Driven Fluid Duckweed Drift & Swirl Advection as Koi Nose & Flick Through Duckweed Colonies!
    for (let i = 0; i < this.duckweeds.length; i++) {
      const dw = this.duckweeds[i];
      const curX = dw.baseX + dw.offX;
      const curZ = dw.baseZ + dw.offZ;

      for (let ki = 0; ki < this.koiActors.length; ki++) {
        const koi = this.koiActors[ki];
        // Check nose/shoulder & tail-whip fluid push
        for (const jIdx of [1, 6]) {
          const kp = koi.spineUniforms[jIdx];
          const dxK = curX - kp.x;
          const dzK = curZ - kp.z;
          const rad = (jIdx === 1 ? 0.048 : 0.042) * koi.scale;
          const dK = Math.hypot(dxK, dzK);
          if (dK < rad * 1.8 && dK > 1e-4) {
            const influence = Math.exp(-Math.pow(dK / rad, 2.0));
            const pushMag = (0.045 + koi.speed * 1.45) * influence * (jIdx === 6 ? 0.75 + koi.thrust * 0.6 : 1.0);
            dw.vx += (dxK / dK) * pushMag * dt * 7.5;
            dw.vz += (dzK / dK) * pushMag * dt * 7.5;
            // Subtle Karman vortex spin imparted to duckweed leaves as koi brushes past!
            const cross = dxK * this.koiWakeUniforms[ki].w - dzK * this.koiWakeUniforms[ki].z;
            dw.spinVel += Math.sign(cross) * influence * (0.8 + koi.speed * 18.0) * dt * 6.0;
          }
        }
      }

      // Gentle spring-back tether to colony home + viscous water drag
      dw.vx += -dw.offX * 1.45 * dt;
      dw.vz += -dw.offZ * 1.45 * dt;
      const drag = Math.exp(-dt * 2.35);
      dw.vx *= drag;
      dw.vz *= drag;
      dw.spinVel *= Math.exp(-dt * 2.6);

      dw.offX = THREE.MathUtils.clamp(dw.offX + dw.vx * dt, -0.048, 0.048);
      dw.offZ = THREE.MathUtils.clamp(dw.offZ + dw.vz * dt, -0.048, 0.048);
      dw.rotY += dw.spinVel * dt;

      let wx = dw.baseX + dw.offX + Math.sin(now * 1.3 + dw.phase) * 0.0014;
      let wz = dw.baseZ + dw.offZ + Math.cos(now * 1.1 + dw.phase) * 0.0012;
      // Never let an advected duckweed pad drift inside the 16u front chassis wall (z <= 0.246)!
      if (wx > -0.498 && wx < 0.558 && wz > -0.238 && wz < 0.246) {
        wz = 0.246;
        dw.vz = Math.max(0, dw.vz);
      }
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

    // 5. Bobbing Float + 11-Segment Catenary / Taut Vibrating Fishing Line from Flexing Bamboo Rod Tip!
    const effBite = Math.max(this.bitePulse, koiNearBob * 0.52);
    if (this.fishPhase === "waiting" || this.fishPhase === "landed") {
      bobY -= effBite * 0.0020 * (0.5 + 0.5 * Math.cos(now * 10.5));
    }
    this.bobberGroup.position.set(bobX, bobY, bobZ);
    const tiltSign = this.fishPhase === "reeling" ? 0.34 : this.fishPhase === "bite" ? 0.24 : 0.07;
    this.bobberGroup.rotation.z = Math.sin(now * 2.3) * 0.06 + effBite * tiltSign;
    this.bobberGroup.rotation.x = this.fishPhase === "casting" ? 0.45 : Math.cos(now * 1.9) * 0.05;
    (this.waterMat.uniforms.uBobber.value as THREE.Vector2).set(bobX, bobZ);

    this.anglerHolder.updateMatrixWorld(true);
    const liveRodTip = this.anglerBones.rodTip ?? this.rodTipAnchor;
    liveRodTip.getWorldPosition(this._tmpTip);
    const tx = this._tmpTip.x;
    const ty = this._tmpTip.y;
    const tz = this._tmpTip.z;
    const by = bobY + 0.009;

    const tautness =
      this.fishPhase === "reeling"
        ? THREE.MathUtils.clamp(0.65 + this.lineTension * 0.35, 0, 1)
        : this.fishPhase === "bite"
          ? 0.88
          : this.fishPhase === "casting"
            ? 0.45
            : 0.12;
    const catenarySag = 0.011 * (1.0 - tautness);
    const stringVibAmp =
      this.fishPhase === "reeling"
        ? 0.0016 * this.lineTension
        : this.fishPhase === "bite"
          ? 0.0011
          : 0.0;

    for (let li = 0; li <= 10; li++) {
      const u = li / 10.0;
      const arch = Math.sin(u * Math.PI);
      const vib = stringVibAmp > 0 ? Math.sin(now * 46.0 + li * 1.7) * stringVibAmp * arch : 0;
      this.fishingLinePos[li * 3 + 0] = THREE.MathUtils.lerp(tx, bobX, u) + vib;
      this.fishingLinePos[li * 3 + 1] = THREE.MathUtils.lerp(ty, by, u) - catenarySag * arch;
      this.fishingLinePos[li * 3 + 2] = THREE.MathUtils.lerp(tz, bobZ, u) - vib * 0.5;
    }
    (this.fishingLineGeo.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;

    // 6. Execute 5-Pass Living Illustration Render Pipeline (with Real-Time 2048x2048 Sun Shadow Depth Pass!)
    //    Pause all 5 heavy WebGL passes while the full-viewport pitch-black Divergence Meter covers 100% of the screen
    //    (after warming up shaders for 2 frames on boot), eliminating 100% of hidden background GPU fan load!
    this.gpuWarmupFrames += 1;
    if (this.gpuWarmupFrames > 2 && this.worldlineLoader?.isOpaqueBlackout()) {
      return;
    }

    const setKoiRenderState = (visible: boolean, alphaBlend: boolean) => {
      for (let k = 0; k < this.koiActors.length; k++) {
        const actor = this.koiActors[k];
        if (actor.mesh) actor.mesh.visible = visible;
        if (actor.mat) {
          actor.mat.blending = alphaBlend ? THREE.NormalBlending : THREE.NoBlending;
        }
      }
    };

    this.waterMesh.visible = false;
    this.duckweedInst.visible = false; // Exclude tiny 3.6mm surface duckweed discs from Pass 0 so sunken G/B keys get soft riverbed drop-shadows without sharp polka-dots!
    this.duckweedShadowInst.visible = false;
    if (this.sunkenShadowInst) this.sunkenShadowInst.visible = false;
    if (this.fishingLine) this.fishingLine.visible = false;

    // Pass 0: 1024x1024 Directional Sun Shadow Map (throttled to 24fps since sun is static & koi swim smoothly!)
    setKoiRenderState(true, false);
    const needShadowRefresh =
      this.gpuWarmupFrames <= 3 || nowMs - this.lastShadowUpdateMs >= 41.0;
    if (needShadowRefresh) {
      this.lastShadowUpdateMs = nowMs;
      for (let i = 0; i < this.gouacheMaterials.length; i++) {
        this.gouacheMaterials[i].uniforms.uTime.value = now;
        this.gouacheMaterials[i].uniforms.uPassMode.value = 2.0;
        this.gouacheMaterials[i].uniforms.tSunShadow.value = this.dummyShadowTex;
      }
      this.waterMat.uniforms.tSunShadow.value = this.dummyShadowTex;
      this.renderer.setRenderTarget(this.sunShadowTarget);
      this.renderer.clear();
      this.renderer.render(this.scene, this.sunCam);
    }

    // Rebind live DepthTexture for all camera lighting passes!
    const liveShadowTex = this.sunShadowTarget.depthTexture;
    for (let i = 0; i < this.gouacheMaterials.length; i++) {
      this.gouacheMaterials[i].uniforms.uTime.value = now;
      this.gouacheMaterials[i].uniforms.tSunShadow.value = liveShadowTex;
    }
    this.waterMat.uniforms.tSunShadow.value = liveShadowTex;

    this.duckweedInst.visible = false;
    this.duckweedShadowInst.visible = true;
    if (this.sunkenShadowInst) this.sunkenShadowInst.visible = true;
    if (this.fishingLine) this.fishingLine.visible = false;

    // Pass A: Render Underwater + Dry World (without water surface or surface duckweed) -> `underwaterTarget`
    setKoiRenderState(true, true);
    for (let i = 0; i < this.gouacheMaterials.length; i++) {
      this.gouacheMaterials[i].uniforms.uPassMode.value = 0.0;
    }
    this.renderer.setRenderTarget(this.underwaterTarget);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);

    // Enable floating surface duckweed & above-water fishing line for Pass B (Normal+AO) & Pass C (Final Scene)!
    this.duckweedInst.visible = true;
    if (this.fishingLine) this.fishingLine.visible = true;

    // Pass B: Render G-Buffer Normal (`uPassMode = 1.2` fast normal-only in Final view; `1.0` full clay AO only in Clay/Wipe views!)
    const normalPassMode = this.passMode === "final" ? 1.2 : 1.0;
    setKoiRenderState(true, false);
    for (let i = 0; i < this.gouacheMaterials.length; i++) {
      this.gouacheMaterials[i].uniforms.uPassMode.value = normalPassMode;
    }
    this.renderer.setRenderTarget(this.normalAoTarget);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);

    // Pass C: Restore Gouache Shading + Enable Refractive Water Surface -> `sceneTarget` (4x MSAA!)
    //         Hide underwater koi meshes in Pass C because `waterMesh` composites `underwaterTarget` cleanly with zero dry-alpha leak!
    setKoiRenderState(false, false);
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
