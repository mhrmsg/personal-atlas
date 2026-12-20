/**
 * SAO NerveGear 3D Cylindrical Hyper-Tunnel & GPU Radial Motion-Blur Engine
 * -------------------------------------------------------------------------
 * Zero-dependency WebGL pipeline (with automatic High-DPI Canvas2D fallback)
 * faithfully recreating A-1 Pictures' Sword Art Online Episode 01 warp optics:
 *  - Pure luminous white cyberspace field (#FFFFFF / #F6F8FA)
 *  - 760 volumetric 3D cylindrical capsules (Magenta, Cyan, Chartreuse, Crimson,
 *    Emerald, Gold, Violet + Matte Obsidian & Titanium Grey cel-contrast rods)
 *  - 2-Pass FBO Shader: 3D Depth-Tested Perspective Cylinders -> 18-Tap Velocity-
 *    Weighted Radial Zoom Motion Blur, Lens Dispersion & Singularity White Bloom
 *  - Explicit GPU memory release (`hibernate()` / `dispose()`) when overlay exits!
 */

const SAO_PIGMENTS: Array<[string, number]> = [
  ["#D91ED9", 0.2], // Vivid Fuchsia / Magenta
  ["#1CC4E0", 0.16], // Electric Cerulean Cyan
  ["#96DC38", 0.14], // Chartreuse / Acid Lime
  ["#DC243E", 0.11], // Vermilion Crimson
  ["#24C254", 0.1], // Viridian Emerald
  ["#17191E", 0.09], // Matte Ink Obsidian (essential anime cel contrast on white)
  ["#EACA32", 0.07], // Cadmium Gold
  ["#878F9B", 0.07], // Cool Titanium Grey
  ["#7B34E2", 0.06], // Deep Violet
];

function hexToRgb01(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickWeightedPigment(rand: () => number): string {
  const r = rand();
  let acc = 0;
  for (let i = 0; i < SAO_PIGMENTS.length; i++) {
    acc += SAO_PIGMENTS[i][1];
    if (r <= acc) return SAO_PIGMENTS[i][0];
  }
  return SAO_PIGMENTS[0][0];
}

const SCENE_VS = `
  attribute vec3 aLocalPos;
  attribute vec3 aNormal;
  attribute vec4 aInstA;
  attribute vec3 aInstB;
  attribute vec3 aColor;

  uniform float uTravel;
  uniform float uTunnelSpan;
  uniform float uRoll;
  uniform float uFovTan;
  uniform float uAspect;
  uniform vec2 uTilt;
  uniform float uDensityRatio;

  varying vec3 vColor;
  varying vec3 vNormal;
  varying float vDepth;
  varying float vDiscard;

  void main() {
    float instOrder = fract(aInstA.x * 0.15915494 + aInstA.z * 0.0137);
    if (instOrder > uDensityRatio) {
      vDiscard = 1.0;
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    vDiscard = 0.0;

    float theta = aInstA.x + uRoll;
    float rad = aInstA.y;
    float zCenter = mod(aInstA.z + uTravel * aInstB.y, uTunnelSpan) - (uTunnelSpan - 3.5);

    float c = cos(theta);
    float s = sin(theta);
    vec2 centerXY = vec2(c * rad, s * rad);

    float endTaper = 1.0 - 0.38 * pow(abs(aLocalPos.z), 3.0);
    float rLocal = aInstB.x * endTaper;

    vec2 radialDir = vec2(c, s);
    vec2 tangentDir = vec2(-s, c);
    vec2 offsetXY = radialDir * (aLocalPos.x * rLocal) + tangentDir * (aLocalPos.y * rLocal);

    vec3 worldPos;
    worldPos.xy = centerXY + offsetXY;
    worldPos.z = zCenter + aLocalPos.z * (aInstA.w * 0.5);
    worldPos.xy += uTilt * (-worldPos.z * 0.14);

    float near = 0.12;
    float far = 95.0;
    float f = 1.0 / uFovTan;

    vec4 clip;
    clip.x = (worldPos.x * f / uAspect);
    clip.y = (worldPos.y * f);
    clip.z = (worldPos.z * (far + near) / (near - far)) + (2.0 * far * near / (near - far));
    clip.w = -worldPos.z;

    gl_Position = clip;

    vec2 worldNormXY = radialDir * aNormal.x + tangentDir * aNormal.y;
    vNormal = normalize(vec3(worldNormXY, aNormal.z * 0.35));
    vColor = aColor;
    vDepth = -worldPos.z;
  }
`;

const SCENE_FS = `
  precision highp float;

  varying vec3 vColor;
  varying vec3 vNormal;
  varying float vDepth;
  varying float vDiscard;

  uniform float uTunnelSpan;
  uniform vec3 uBgColor;

  void main() {
    if (vDiscard > 0.5) discard;

    vec3 lightDir = normalize(vec3(-0.35, 0.55, 0.75));
    float ndl = dot(normalize(vNormal), lightDir) * 0.5 + 0.5;
    float celHighlight = smoothstep(0.68, 0.86, ndl);
    float rim = 1.0 - abs(vNormal.z);

    vec3 shaded = mix(vColor * 0.94, min(vec3(1.0), vColor * 1.14 + vec3(0.10)), celHighlight * 0.55);
    shaded = mix(shaded, vColor * 0.88, smoothstep(0.75, 1.0, rim) * 0.18);

    float farStart = uTunnelSpan * 0.42;
    float farEnd = uTunnelSpan - 4.5;
    float farFog = smoothstep(farStart, farEnd, vDepth);

    float nearFade = 1.0 - smoothstep(0.14, 0.48, vDepth);
    float fog = clamp(max(farFog, nearFade * 0.45), 0.0, 1.0);

    vec3 finalCol = mix(shaded, uBgColor, fog);
    gl_FragColor = vec4(finalCol, 1.0);
  }
`;

const POST_VS = `
  attribute vec2 aQuad;
  varying vec2 vUv;
  void main() {
    vUv = aQuad * 0.5 + 0.5;
    gl_Position = vec4(aQuad, 0.0, 1.0);
  }
`;

const POST_FS = `
  precision highp float;

  varying vec2 vUv;
  uniform sampler2D uSceneTex;
  uniform vec2 uCenter;
  uniform float uBlurStrength;
  uniform float uChromatic;
  uniform float uCoreGlow;
  uniform float uWhiteOut;
  uniform float uAspect;

  void main() {
    vec2 dir = uCenter - vUv;
    vec2 aspectDir = vec2(dir.x * uAspect, dir.y);
    float dist = length(aspectDir);

    float blurAmp = uBlurStrength * (0.18 + 0.82 * smoothstep(0.03, 0.68, dist));

    vec3 acc = vec3(0.0);
    float totalW = 0.0;

    for (int i = 0; i < 18; i++) {
      float fi = float(i) / 17.0;
      float w = 1.0 - fi * 0.58;
      vec2 stepVec = dir * (fi * blurAmp);

      float r = texture2D(uSceneTex, clamp(vUv + stepVec * (1.0 - uChromatic), 0.001, 0.999)).r;
      float g = texture2D(uSceneTex, clamp(vUv + stepVec, 0.001, 0.999)).g;
      float b = texture2D(uSceneTex, clamp(vUv + stepVec * (1.0 + uChromatic), 0.001, 0.999)).b;

      acc += vec3(r, g, b) * w;
      totalW += w;
    }

    vec3 col = acc / totalW;

    float coreMask = exp(-dist * dist * 18.0) * uCoreGlow;
    col = mix(col, vec3(1.0), clamp(coreMask, 0.0, 1.0));
    col = mix(col, vec3(1.0), clamp(uWhiteOut, 0.0, 1.0));

    gl_FragColor = vec4(col, 1.0);
  }
`;

export interface TunnelRenderParams {
  travel?: number;
  roll?: number;
  fovDeg?: number;
  blurStrength?: number;
  chromatic?: number;
  coreGlow?: number;
  whiteOut?: number;
  tiltX?: number;
  tiltY?: number;
  densityRatio?: number;
  bgRgb?: [number, number, number];
}

interface StarShard {
  angle: number;
  cos: number;
  sin: number;
  speed: number;
  len: number;
  width: number;
  color: string;
  delay: number;
}

interface Cylinder2D {
  theta: number;
  radius: number;
  zBase: number;
  len: number;
  thick: number;
  speedMul: number;
  color: string;
}

interface ConvergenceRay {
  cos: number;
  sin: number;
  r0: number;
  len: number;
  w: number;
  speed: number;
  color: string;
}

export class SAOTunnelEngine {
  public width = 1280;
  public height = 720;

  private canvas: HTMLCanvasElement;
  private overlay: HTMLCanvasElement;
  private ovCtx: CanvasRenderingContext2D | null;
  private gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
  private useFallback2D = false;
  private ctx2d: CanvasRenderingContext2D | null = null;
  private dpr = 1;

  private maxCylinders = 760;
  private tunnelSpan = 62.0;
  private vertexCount = 0;

  private starShards: StarShard[] = [];
  private cylinders2D: Cylinder2D[] = [];
  private convergenceRays: ConvergenceRay[] = [];

  private sceneProg: WebGLProgram | null = null;
  private postProg: WebGLProgram | null = null;
  private cylinderVBO: WebGLBuffer | null = null;
  private quadVBO: WebGLBuffer | null = null;
  private fbo: WebGLFramebuffer | null = null;
  private fboTex: WebGLTexture | null = null;
  private fboDepth: WebGLRenderbuffer | null = null;
  private fboW = 0;
  private fboH = 0;

  private sceneLoc!: {
    aLocalPos: number;
    aNormal: number;
    aInstA: number;
    aInstB: number;
    aColor: number;
    uTravel: WebGLUniformLocation | null;
    uTunnelSpan: WebGLUniformLocation | null;
    uRoll: WebGLUniformLocation | null;
    uFovTan: WebGLUniformLocation | null;
    uAspect: WebGLUniformLocation | null;
    uTilt: WebGLUniformLocation | null;
    uDensityRatio: WebGLUniformLocation | null;
    uBgColor: WebGLUniformLocation | null;
  };

  private postLoc!: {
    aQuad: number;
    uSceneTex: WebGLUniformLocation | null;
    uCenter: WebGLUniformLocation | null;
    uBlurStrength: WebGLUniformLocation | null;
    uChromatic: WebGLUniformLocation | null;
    uCoreGlow: WebGLUniformLocation | null;
    uWhiteOut: WebGLUniformLocation | null;
    uAspect: WebGLUniformLocation | null;
  };

  constructor(canvas: HTMLCanvasElement, overlayCanvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.overlay = overlayCanvas;
    this.ovCtx = overlayCanvas ? overlayCanvas.getContext("2d") : null;

    this._initParticles();
    this._initWebGL();
  }

  private _initParticles(): void {
    const rand = mulberry32(20221106);
    this.starShards = [];
    for (let i = 0; i < 270; i++) {
      const angle = rand() * Math.PI * 2;
      this.starShards.push({
        angle,
        cos: Math.cos(angle),
        sin: Math.sin(angle),
        speed: 0.22 + Math.pow(rand(), 1.45) * 0.98,
        len: 6 + rand() * 32,
        width: 0.9 + rand() * 2.7,
        color: pickWeightedPigment(rand),
        delay: rand() * 95,
      });
    }

    this.cylinders2D = [];
    for (let i = 0; i < 360; i++) {
      const theta = rand() * Math.PI * 2;
      const radius = 0.72 + Math.pow(rand(), 0.85) * 5.2;
      this.cylinders2D.push({
        theta,
        radius,
        zBase: rand() * this.tunnelSpan,
        len: 2.2 + rand() * 4.2,
        thick: 0.055 + rand() * 0.085,
        speedMul: 0.88 + rand() * 0.34,
        color: pickWeightedPigment(rand),
      });
    }

    this.convergenceRays = [];
    const convColors = [
      "#1CC4E0",
      "#38D4EC",
      "#28486E",
      "#96DC38",
      "#D91ED9",
      "#878F9B",
    ];
    for (let i = 0; i < 150; i++) {
      const a = rand() * Math.PI * 2;
      this.convergenceRays.push({
        cos: Math.cos(a),
        sin: Math.sin(a),
        r0: 0.08 + rand() * 0.65,
        len: 0.14 + rand() * 0.38,
        w: 1.0 + rand() * 2.6,
        speed: 0.7 + rand() * 0.8,
        color: convColors[(rand() * convColors.length) | 0],
      });
    }
  }

  private _compileShader(
    gl: WebGLRenderingContext,
    type: number,
    src: string,
  ): WebGLShader {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const err = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error("Shader compile failed: " + err);
    }
    return sh;
  }

  private _linkProgram(
    gl: WebGLRenderingContext,
    vsSrc: string,
    fsSrc: string,
  ): WebGLProgram {
    const vs = this._compileShader(gl, gl.VERTEX_SHADER, vsSrc);
    const fs = this._compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const err = gl.getProgramInfoLog(prog);
      throw new Error("Program link failed: " + err);
    }
    return prog;
  }

  private _initWebGL(): void {
    if (!this.canvas) return;
    try {
      const opts: WebGLContextAttributes = {
        alpha: false,
        antialias: true,
        depth: true,
        powerPreference: "high-performance",
      };
      const gl =
        this.canvas.getContext("webgl2", opts) ||
        this.canvas.getContext("webgl", opts);
      if (!gl) throw new Error("WebGL unavailable");
      this.gl = gl;

      this.sceneProg = this._linkProgram(gl, SCENE_VS, SCENE_FS);
      this.postProg = this._linkProgram(gl, POST_VS, POST_FS);

      this._buildCylinderBatch(gl);
      this._buildPostQuad(gl);
      this._createFBO(gl, 1280, 720);
    } catch {
      this.useFallback2D = true;
      this.ctx2d = this.canvas.getContext("2d");
    }
  }

  private _buildCylinderBatch(gl: WebGLRenderingContext): void {
    const SEGMENTS = 10;
    const Z_RINGS = [-1.0, -0.78, 0.78, 1.0];
    const rand = mulberry32(20120707);

    const templateVerts: number[] = [];
    for (let r = 0; r < Z_RINGS.length - 1; r++) {
      const z0 = Z_RINGS[r];
      const z1 = Z_RINGS[r + 1];
      for (let s = 0; s < SEGMENTS; s++) {
        const a0 = (s / SEGMENTS) * Math.PI * 2;
        const a1 = ((s + 1) / SEGMENTS) * Math.PI * 2;
        const x0 = Math.cos(a0),
          y0 = Math.sin(a0);
        const x1 = Math.cos(a1),
          y1 = Math.sin(a1);

        const nz0 = z0 < -0.85 ? -0.6 : z0 > 0.85 ? 0.6 : 0.0;
        const nz1 = z1 < -0.85 ? -0.6 : z1 > 0.85 ? 0.6 : 0.0;

        templateVerts.push(x0, y0, z0, x0, y0, nz0);
        templateVerts.push(x1, y1, z0, x1, y1, nz0);
        templateVerts.push(x1, y1, z1, x1, y1, nz1);

        templateVerts.push(x0, y0, z0, x0, y0, nz0);
        templateVerts.push(x1, y1, z1, x1, y1, nz1);
        templateVerts.push(x0, y0, z1, x0, y0, nz1);
      }
    }

    const vertsPerCyl = templateVerts.length / 6;
    const totalVerts = this.maxCylinders * vertsPerCyl;
    const floatsPerVert = 16;
    const data = new Float32Array(totalVerts * floatsPerVert);

    let ptr = 0;
    for (let i = 0; i < this.maxCylinders; i++) {
      const golden = i * 2.39996323 + (rand() - 0.5) * 0.48;
      const theta = golden % (Math.PI * 2);

      const u = rand();
      const tunnelRadius = 0.68 + Math.pow(u, 0.78) * 5.75;
      const zBase = rand() * this.tunnelSpan;
      const cylLength = 2.6 + rand() * 5.4 + (tunnelRadius > 3.2 ? 1.8 : 0.0);
      const cylRadius = (0.068 + rand() * 0.105) * (0.88 + tunnelRadius * 0.1);
      const speedMul = 0.9 + rand() * 0.26;
      const hex = pickWeightedPigment(rand);
      const rgb = hexToRgb01(hex);

      for (let v = 0; v < vertsPerCyl; v++) {
        const tv = v * 6;
        data[ptr++] = templateVerts[tv];
        data[ptr++] = templateVerts[tv + 1];
        data[ptr++] = templateVerts[tv + 2];

        data[ptr++] = templateVerts[tv + 3];
        data[ptr++] = templateVerts[tv + 4];
        data[ptr++] = templateVerts[tv + 5];

        data[ptr++] = theta;
        data[ptr++] = tunnelRadius;
        data[ptr++] = zBase;
        data[ptr++] = cylLength;

        data[ptr++] = cylRadius;
        data[ptr++] = speedMul;
        data[ptr++] = i / this.maxCylinders;

        data[ptr++] = rgb[0];
        data[ptr++] = rgb[1];
        data[ptr++] = rgb[2];
      }
    }

    this.vertexCount = totalVerts;
    this.cylinderVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cylinderVBO);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);

    const p = this.sceneProg!;
    this.sceneLoc = {
      aLocalPos: gl.getAttribLocation(p, "aLocalPos"),
      aNormal: gl.getAttribLocation(p, "aNormal"),
      aInstA: gl.getAttribLocation(p, "aInstA"),
      aInstB: gl.getAttribLocation(p, "aInstB"),
      aColor: gl.getAttribLocation(p, "aColor"),
      uTravel: gl.getUniformLocation(p, "uTravel"),
      uTunnelSpan: gl.getUniformLocation(p, "uTunnelSpan"),
      uRoll: gl.getUniformLocation(p, "uRoll"),
      uFovTan: gl.getUniformLocation(p, "uFovTan"),
      uAspect: gl.getUniformLocation(p, "uAspect"),
      uTilt: gl.getUniformLocation(p, "uTilt"),
      uDensityRatio: gl.getUniformLocation(p, "uDensityRatio"),
      uBgColor: gl.getUniformLocation(p, "uBgColor"),
    };
  }

  private _buildPostQuad(gl: WebGLRenderingContext): void {
    const quad = new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]);
    this.quadVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVBO);
    gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);

    const p = this.postProg!;
    this.postLoc = {
      aQuad: gl.getAttribLocation(p, "aQuad"),
      uSceneTex: gl.getUniformLocation(p, "uSceneTex"),
      uCenter: gl.getUniformLocation(p, "uCenter"),
      uBlurStrength: gl.getUniformLocation(p, "uBlurStrength"),
      uChromatic: gl.getUniformLocation(p, "uChromatic"),
      uCoreGlow: gl.getUniformLocation(p, "uCoreGlow"),
      uWhiteOut: gl.getUniformLocation(p, "uWhiteOut"),
      uAspect: gl.getUniformLocation(p, "uAspect"),
    };
  }

  private _createFBO(gl: WebGLRenderingContext, w: number, h: number): void {
    const pw = Math.max(2, w);
    const ph = Math.max(2, h);
    if (this.fbo && this.fboW === pw && this.fboH === ph) return;

    if (this.fboTex) gl.deleteTexture(this.fboTex);
    if (this.fboDepth) gl.deleteRenderbuffer(this.fboDepth);
    if (this.fbo) gl.deleteFramebuffer(this.fbo);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      pw,
      ph,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, pw, ph);

    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      tex,
      0,
    );
    gl.framebufferRenderbuffer(
      gl.FRAMEBUFFER,
      gl.DEPTH_ATTACHMENT,
      gl.RENDERBUFFER,
      depth,
    );
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    this.fbo = fbo;
    this.fboTex = tex;
    this.fboDepth = depth;
    this.fboW = pw;
    this.fboH = ph;
  }

  /**
   * Release heavy FBO VRAM while overlay is hidden so Three.js Aincrad game gets 100% GPU bandwidth.
   */
  hibernate(): void {
    if (this.gl && !this.useFallback2D) {
      if (this.fboTex) this.gl.deleteTexture(this.fboTex);
      if (this.fboDepth) this.gl.deleteRenderbuffer(this.fboDepth);
      if (this.fbo) this.gl.deleteFramebuffer(this.fbo);
      this.fbo = null;
      this.fboTex = null;
      this.fboDepth = null;
      this.fboW = 0;
      this.fboH = 0;
    }
  }

  wake(): void {
    if (this.gl && !this.useFallback2D && !this.fbo) {
      const pw = Math.max(2, this.canvas.width || Math.round(this.width * this.dpr));
      const ph = Math.max(2, this.canvas.height || Math.round(this.height * this.dpr));
      this._createFBO(this.gl, pw, ph);
    }
  }

  resize(cssWidth: number, cssHeight: number): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    this.width = Math.max(320, Math.round(cssWidth));
    this.height = Math.max(180, Math.round(cssHeight));
    const pw = Math.round(this.width * this.dpr);
    const ph = Math.round(this.height * this.dpr);

    if (this.canvas && (this.canvas.width !== pw || this.canvas.height !== ph)) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    if (
      this.overlay &&
      (this.overlay.width !== pw || this.overlay.height !== ph)
    ) {
      this.overlay.width = pw;
      this.overlay.height = ph;
    }
    if (this.gl && !this.useFallback2D) {
      this._createFBO(this.gl, pw, ph);
    }
  }

  renderTunnel(params: TunnelRenderParams = {}): void {
    const {
      travel = 0,
      roll = 0,
      fovDeg = 96,
      blurStrength = 0.085,
      chromatic = 0.022,
      coreGlow = 0.65,
      whiteOut = 0.0,
      tiltX = 0.0,
      tiltY = 0.0,
      densityRatio = 0.92,
      bgRgb = [0.976, 0.98, 0.988],
    } = params;

    if (this.useFallback2D || !this.gl) {
      this._renderFallback2D(params);
      return;
    }

    const gl = this.gl;
    if (!this.fbo) this.wake();
    const pw = this.canvas.width;
    const ph = this.canvas.height;
    const aspect = pw / Math.max(1, ph);
    const fovTan = Math.tan((fovDeg * Math.PI) / 360);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, pw, ph);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.clearColor(bgRgb[0], bgRgb[1], bgRgb[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.useProgram(this.sceneProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.cylinderVBO);

    const stride = 16 * 4;
    const L = this.sceneLoc;
    gl.enableVertexAttribArray(L.aLocalPos);
    gl.vertexAttribPointer(L.aLocalPos, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(L.aNormal);
    gl.vertexAttribPointer(L.aNormal, 3, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(L.aInstA);
    gl.vertexAttribPointer(L.aInstA, 4, gl.FLOAT, false, stride, 24);
    gl.enableVertexAttribArray(L.aInstB);
    gl.vertexAttribPointer(L.aInstB, 3, gl.FLOAT, false, stride, 40);
    gl.enableVertexAttribArray(L.aColor);
    gl.vertexAttribPointer(L.aColor, 3, gl.FLOAT, false, stride, 52);

    gl.uniform1f(L.uTravel, travel);
    gl.uniform1f(L.uTunnelSpan, this.tunnelSpan);
    gl.uniform1f(L.uRoll, roll);
    gl.uniform1f(L.uFovTan, fovTan);
    gl.uniform1f(L.uAspect, aspect);
    gl.uniform2f(L.uTilt, tiltX, tiltY);
    gl.uniform1f(L.uDensityRatio, densityRatio);
    gl.uniform3f(L.uBgColor, bgRgb[0], bgRgb[1], bgRgb[2]);

    gl.drawArrays(gl.TRIANGLES, 0, this.vertexCount);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, pw, ph);
    gl.disable(gl.DEPTH_TEST);

    gl.useProgram(this.postProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVBO);
    const P = this.postLoc;
    gl.enableVertexAttribArray(P.aQuad);
    gl.vertexAttribPointer(P.aQuad, 2, gl.FLOAT, false, 0, 0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.fboTex);
    gl.uniform1i(P.uSceneTex, 0);
    gl.uniform2f(P.uCenter, 0.5 - tiltX * 0.08, 0.5 - tiltY * 0.08);
    gl.uniform1f(P.uBlurStrength, blurStrength);
    gl.uniform1f(P.uChromatic, chromatic);
    gl.uniform1f(P.uCoreGlow, coreGlow);
    gl.uniform1f(P.uWhiteOut, whiteOut);
    gl.uniform1f(P.uAspect, aspect);

    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  clearCanvas(hexColor = "#F4F5F7"): void {
    if (this.gl && !this.useFallback2D) {
      const rgb = hexToRgb01(hexColor);
      this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null);
      this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      this.gl.clearColor(rgb[0], rgb[1], rgb[2], 1.0);
      this.gl.clear(this.gl.COLOR_BUFFER_BIT);
    } else if (this.ctx2d) {
      this.ctx2d.fillStyle = hexColor;
      this.ctx2d.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }

  clearOverlay(): void {
    if (!this.ovCtx || !this.overlay) return;
    this.ovCtx.clearRect(0, 0, this.overlay.width, this.overlay.height);
  }

  drawPrismaticStarburst(localTMs: number, fadeAlpha: number): void {
    if (!this.ovCtx || !this.overlay) return;
    const ctx = this.ovCtx;
    const pw = this.overlay.width;
    const ph = this.overlay.height;
    const unit = ph / 720;
    const cx = pw * 0.5;
    const cy = ph * 0.48;

    ctx.save();
    ctx.lineCap = "round";

    const bp = Math.max(0, Math.min(1, (localTMs - 60) / 820));
    const easeBp = 1 - Math.pow(1 - bp, 3);
    if (easeBp > 0 && fadeAlpha > 0.01) {
      const drifts = [
        { tx: 0.61, ty: 0.28, col: "rgba(217, 30, 217, 0.26)", scale: 1.0 },
        { tx: 0.38, ty: 0.66, col: "rgba(28, 196, 224, 0.22)", scale: 0.85 },
      ];
      drifts.forEach((d) => {
        for (let k = 0; k < 4; k++) {
          const q = Math.max(0, easeBp - k * 0.05);
          if (q <= 0) continue;
          const qx = cx + (pw * d.tx - cx) * q;
          const qy = cy + (ph * d.ty - cy) * q;
          const rx = (10 + 28 * q) * unit * d.scale;
          const ry = (7 + 18 * q) * unit * d.scale;
          const grad = ctx.createRadialGradient(qx, qy, 0, qx, qy, rx * 1.5);
          grad.addColorStop(0, d.col);
          grad.addColorStop(1, "rgba(255,255,255,0)");
          ctx.globalAlpha = fadeAlpha * (1 - k * 0.2);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse(qx, qy, rx * 1.5, ry * 1.5, -0.45, 0, Math.PI * 2);
          ctx.fill();
        }
      });
    }

    for (let i = 0; i < this.starShards.length; i++) {
      const s = this.starShards[i];
      const p = (localTMs - s.delay) / 860;
      if (p <= 0 || p >= 1.18) continue;
      const cp = Math.min(1, p);
      const r = (8 + s.speed * 560 * Math.pow(cp, 1.48)) * unit;
      const len = s.len * unit * (1.28 - 0.55 * cp);
      const alpha = Math.max(0, 1 - cp * 0.78) * fadeAlpha;
      if (alpha <= 0.01) continue;

      ctx.globalAlpha = alpha;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = Math.max(1, s.width * unit * (1.35 - 0.35 * cp));
      ctx.beginPath();
      ctx.moveTo(cx + s.cos * r, cy + s.sin * r);
      ctx.lineTo(cx + s.cos * (r + len), cy + s.sin * (r + len));
      ctx.stroke();
    }

    const ringP = Math.max(0, Math.min(1, localTMs / 740));
    if (ringP > 0 && ringP < 1) {
      const rr = (14 + 420 * (1 - Math.pow(1 - ringP, 3))) * unit;
      ctx.globalAlpha = (1 - ringP) * 0.32 * fadeAlpha;
      ctx.strokeStyle = "#1CC4E0";
      ctx.lineWidth = 1.4 * unit;
      ctx.beginPath();
      ctx.arc(cx, cy, rr, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  drawConvergenceBurst(progress: number, alpha: number): void {
    if (!this.ovCtx || !this.overlay || alpha <= 0.01) return;
    const ctx = this.ovCtx;
    const pw = this.overlay.width;
    const ph = this.overlay.height;
    const cx = pw * 0.5;
    const cy = ph * 0.5;
    const maxR = Math.hypot(pw, ph) * 0.58;
    const unit = ph / 720;

    ctx.save();
    ctx.lineCap = "round";
    for (let i = 0; i < this.convergenceRays.length; i++) {
      const ray = this.convergenceRays[i];
      const p = (progress * ray.speed + ray.r0) % 1.0;
      const rInner = Math.pow(p, 1.8) * maxR;
      const rOuter = rInner + ray.len * maxR * (0.35 + p * 0.9);

      ctx.globalAlpha = alpha * Math.sin(p * Math.PI) * 0.85;
      ctx.strokeStyle = ray.color;
      ctx.lineWidth = ray.w * unit * (0.7 + p * 1.6);
      ctx.beginPath();
      ctx.moveTo(cx + ray.cos * rInner, cy + ray.sin * rInner);
      ctx.lineTo(cx + ray.cos * rOuter, cy + ray.sin * rOuter);
      ctx.stroke();
    }
    ctx.restore();
  }

  private _renderFallback2D(params: TunnelRenderParams): void {
    if (!this.ctx2d) return;
    const ctx = this.ctx2d;
    const pw = this.canvas.width;
    const ph = this.canvas.height;
    const cx = pw * (0.5 - (params.tiltX || 0) * 0.08);
    const cy = ph * (0.5 - (params.tiltY || 0) * 0.08);
    const fovScale =
      (ph * 0.5) / Math.tan(((params.fovDeg || 96) * Math.PI) / 360);

    ctx.fillStyle = "#F8FAFC";
    ctx.fillRect(0, 0, pw, ph);
    ctx.save();
    ctx.lineCap = "round";

    const items: Array<{ c: Cylinder2D; zFront: number; zBack: number }> = [];
    for (let i = 0; i < this.cylinders2D.length; i++) {
      const c = this.cylinders2D[i];
      const zFront =
        ((c.zBase + (params.travel || 0) * c.speedMul) % this.tunnelSpan) -
        (this.tunnelSpan - 2.0);
      const zBack =
        zFront - c.len * (1 + (params.blurStrength || 0.08) * 6.5);
      if (zFront >= -0.25 || zBack >= -0.25) continue;
      items.push({ c, zFront, zBack });
    }
    items.sort((a, b) => a.zFront - b.zFront);

    for (let i = 0; i < items.length; i++) {
      const { c, zFront, zBack } = items[i];
      const ang = c.theta + (params.roll || 0);
      const wx = Math.cos(ang) * c.radius;
      const wy = Math.sin(ang) * c.radius;

      const s1 = fovScale / -zFront;
      const s2 = fovScale / -zBack;
      const x1 = cx + wx * s1,
        y1 = cy + wy * s1;
      const x2 = cx + wx * s2,
        y2 = cy + wy * s2;
      const fog = Math.max(0, Math.min(1, 1 - (-zFront - 24) / 36));

      ctx.globalAlpha = fog;
      ctx.strokeStyle = c.color;
      ctx.lineWidth = Math.max(1.5, c.thick * ((s1 + s2) * 0.85));
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }

    if ((params.whiteOut || 0) > 0.01) {
      ctx.globalAlpha = Math.min(1, params.whiteOut || 0);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, pw, ph);
    }
    ctx.restore();
  }

  dispose(): void {
    this.hibernate();
    if (this.gl && !this.useFallback2D) {
      if (this.cylinderVBO) this.gl.deleteBuffer(this.cylinderVBO);
      if (this.quadVBO) this.gl.deleteBuffer(this.quadVBO);
      if (this.sceneProg) this.gl.deleteProgram(this.sceneProg);
      if (this.postProg) this.gl.deleteProgram(this.postProg);
      this.cylinderVBO = null;
      this.quadVBO = null;
      this.sceneProg = null;
      this.postProg = null;
    }
  }
}
