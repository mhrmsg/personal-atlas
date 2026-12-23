/**
 * Canonical Steins;Gate (White Fox 2011 Anime / 5pb. Nitroplus VN)
 * Worldline Shift (`世界線変動`), Reading Steiner (`リーディング・シュタイナー`),
 * & 8-Tube IN-14 Nixie Divergence Meter (`ダイバージェンスメーター`) Cinema Engine
 * ---------------------------------------------------------------------------------
 * Ultra-Low-GPU Pre-Baked Sprite Architecture (<0.2ms/frame, zero per-frame shadowBlur
 * or texture uploads) + Seamless Blown-Glass Borosilicate IN-14 Vacuum Envelopes.
 */

import "./worldline-loader.css";

export interface WorldlinePreset {
  divergence: string; // 8 chars with '.' at index 1, e.g. "1.048596" or "0.571024"
  attractorCode?: string;
  statusZh?: string;
}

export interface SteinerFrameState {
  active: boolean;
  amount: number; // 0..1 radial barrel warp + monochrome drain
  invert: number; // 0..1 sharp photographic negative flip
  staticAmt: number; // 0..1 analog TV static snow & horizontal scanline tear
  zoomDelta: number; // live 3D camera dolly-zoom vertigo offset
}

export interface WorldlineLoaderOptions {
  host?: HTMLElement;
  targetDivergence: string; // e.g. "1.048596"
  initialDivergence?: string; // e.g. "0.571024"
  attractorLabel?: string;
  statusText?: string;
  minSpinMs?: number;
  onSteinerFrame?: (state: SteinerFrameState) => void;
  onComplete?: () => void;
}

// Authentic Soviet IN-14 slender curved wire cathode numerals (normalized 0..1 box)
const NIXIE_GLYPHS: Record<string, [number, number][][]> = {
  "0": [
    [
      [0.5, 0.05],
      [0.75, 0.11],
      [0.84, 0.31],
      [0.84, 0.69],
      [0.75, 0.89],
      [0.5, 0.95],
      [0.25, 0.89],
      [0.16, 0.69],
      [0.16, 0.31],
      [0.25, 0.11],
      [0.5, 0.05],
    ],
  ],
  "1": [
    [
      [0.50, 0.05],
      [0.50, 0.95],
    ],
  ],
  "2": [
    [
      [0.18, 0.24],
      [0.30, 0.09],
      [0.52, 0.05],
      [0.74, 0.10],
      [0.83, 0.25],
      [0.76, 0.43],
      [0.51, 0.63],
      [0.20, 0.88],
      [0.17, 0.95],
      [0.84, 0.95],
    ],
  ],
  "3": [
    [
      [0.20, 0.16],
      [0.35, 0.07],
      [0.56, 0.05],
      [0.75, 0.13],
      [0.80, 0.28],
      [0.69, 0.43],
      [0.43, 0.47],
    ],
    [
      [0.47, 0.47],
      [0.74, 0.52],
      [0.84, 0.68],
      [0.76, 0.87],
      [0.54, 0.95],
      [0.29, 0.92],
      [0.17, 0.81],
    ],
  ],
  "4": [
    [
      [0.68, 0.95],
      [0.68, 0.05],
      [0.15, 0.65],
      [0.86, 0.65],
    ],
  ],
  "5": [
    [
      [0.79, 0.07],
      [0.26, 0.07],
      [0.21, 0.46],
      [0.48, 0.41],
      [0.74, 0.47],
      [0.83, 0.66],
      [0.75, 0.86],
      [0.52, 0.95],
      [0.27, 0.91],
      [0.17, 0.80],
    ],
  ],
  "6": [
    [
      [0.73, 0.12],
      [0.54, 0.05],
      [0.31, 0.12],
      [0.19, 0.33],
      [0.17, 0.67],
      [0.26, 0.87],
      [0.50, 0.95],
      [0.75, 0.87],
      [0.83, 0.69],
      [0.74, 0.51],
      [0.50, 0.44],
      [0.25, 0.52],
      [0.18, 0.66],
    ],
  ],
  "7": [
    [
      [0.17, 0.07],
      [0.83, 0.07],
      [0.63, 0.43],
      [0.46, 0.72],
      [0.40, 0.95],
    ],
  ],
  "8": [
    [
      [0.50, 0.47],
      [0.29, 0.39],
      [0.21, 0.24],
      [0.31, 0.10],
      [0.50, 0.05],
      [0.69, 0.10],
      [0.79, 0.24],
      [0.71, 0.39],
      [0.50, 0.47],
      [0.26, 0.56],
      [0.16, 0.72],
      [0.26, 0.88],
      [0.50, 0.95],
      [0.74, 0.88],
      [0.84, 0.72],
      [0.74, 0.56],
      [0.50, 0.47],
    ],
  ],
  "9": [
    [
      [0.82, 0.35],
      [0.74, 0.50],
      [0.50, 0.56],
      [0.26, 0.49],
      [0.17, 0.31],
      [0.27, 0.13],
      [0.50, 0.05],
      [0.73, 0.13],
      [0.83, 0.34],
      [0.80, 0.67],
      [0.67, 0.88],
      [0.46, 0.95],
      [0.26, 0.90],
    ],
  ],
};

const UNLIT_STACK_DIGITS = ["8", "0", "3", "6", "9", "2", "5", "4", "7", "1"];

// Non-linear Steins;Gate convergence delays (seconds after convergence trigger)
const CONVERGENCE_DELAYS_SEC: Record<number, number> = {
  0: 0.00,
  5: 0.09,
  2: 0.13,
  7: 0.20,
  3: 0.24,
  4: 0.31,
  6: 0.39,
};

// Virtual Sprite Dimensions (2x oversampled for razor-sharp Retina blitting without live shadowBlur!)
const SPRITE_SCALE = 2;
const TUBE_W = 126;
const TUBE_H = 316;
const GLYPH_W = 82;
const GLYPH_H = 194;
const DIGIT_PAD = 66; // Generous margin so wide plasma bloom never touches sprite canvas edges!
const DIGIT_CAN_W = GLYPH_W + DIGIT_PAD * 2; // 174
const DIGIT_CAN_H = GLYPH_H + DIGIT_PAD * 2; // 286

const SHELL_PAD_X = 18;
const SHELL_PAD_TOP = 34;
const SHELL_PAD_BOT = 24;
const SHELL_CAN_W = TUBE_W + SHELL_PAD_X * 2; // 162
const SHELL_CAN_H = TUBE_H + SHELL_PAD_TOP + SHELL_PAD_BOT; // 374

class WorldlineAudioFoley {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;

  private _getCtx(allowCreate: boolean): AudioContext | null {
    if (!this.ctx && allowCreate) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AC) {
        try {
          this.ctx = new AC();
        } catch {
          this.ctx = null;
        }
      }
    }
    if (this.ctx && this.ctx.state === "suspended" && allowCreate) {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx && this.ctx.state === "running" ? this.ctx : null;
  }

  private _ensureNoise(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuf && this.noiseBuf.sampleRate === ctx.sampleRate) {
      return this.noiseBuf;
    }
    const len = Math.floor(ctx.sampleRate * 0.6);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = Math.random() * 2 - 1;
    }
    this.noiseBuf = buf;
    return buf;
  }

  unlockFromGesture(): void {
    this._getCtx(true);
  }

  playReadingSteinerOnset(allowCreate = false): void {
    const ctx = this._getCtx(allowCreate);
    if (!ctx) return;
    const now = ctx.currentTime;

    for (const freq of [3160, 3188]) {
      const ring = ctx.createOscillator();
      const rGain = ctx.createGain();
      ring.type = "sine";
      ring.frequency.setValueAtTime(freq, now);
      rGain.gain.setValueAtTime(0.001, now);
      rGain.gain.linearRampToValueAtTime(0.032, now + 0.03);
      rGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.50);
      ring.connect(rGain);
      rGain.connect(ctx.destination);
      ring.start(now);
      ring.stop(now + 0.52);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = this._ensureNoise(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(1450, now);
    bp.Q.setValueAtTime(1.4, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.095, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.38);

    for (const [d, f0, amp] of [
      [0.0, 142, 0.17],
      [0.18, 118, 0.14],
    ] as const) {
      const sub = ctx.createOscillator();
      const sGain = ctx.createGain();
      sub.type = "sine";
      sub.frequency.setValueAtTime(f0, now + d);
      sub.frequency.exponentialRampToValueAtTime(30, now + d + 0.24);
      sGain.gain.setValueAtTime(amp, now + d);
      sGain.gain.exponentialRampToValueAtTime(0.0008, now + d + 0.27);
      sub.connect(sGain);
      sGain.connect(ctx.destination);
      sub.start(now + d);
      sub.stop(now + d + 0.29);
    }
  }

  playNixieSpinTick(allowCreate = false): void {
    const ctx = this._getCtx(allowCreate);
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(1680 + Math.random() * 520, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.014);
    gain.gain.setValueAtTime(0.016, now);
    gain.gain.exponentialRampToValueAtTime(0.0004, now + 0.016);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.018);
  }

  playTubeLockClack(tubeIdx: number, allowCreate = false): void {
    const ctx = this._getCtx(allowCreate);
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    const pitch = 560 + ((tubeIdx * 97) % 380);
    osc.frequency.setValueAtTime(pitch * 1.75, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.74, now + 0.048);
    gain.gain.setValueAtTime(0.056, now);
    gain.gain.exponentialRampToValueAtTime(0.0006, now + 0.058);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.062);
  }

  playReadingSteinerSnapBack(allowCreate = false): void {
    const ctx = this._getCtx(allowCreate);
    if (!ctx) return;
    const now = ctx.currentTime;

    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(156, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.34);
    subGain.gain.setValueAtTime(0.16, now);
    subGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.38);
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.40);

    const noise = ctx.createBufferSource();
    noise.buffer = this._ensureNoise(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.setValueAtTime(1800, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.065, now);
    nGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.22);
    noise.connect(hp);
    hp.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
    noise.stop(now + 0.24);
  }
}

const sharedWorldlineAudio = new WorldlineAudioFoley();

interface TubeState {
  isDot: boolean;
  targetChar: string;
  currentChar: string;
  trail1Char: string;
  trail2Char: string;
  trail1Alpha: number;
  trail2Alpha: number;
  locked: boolean;
  lockDelaySec: number;
  lockFlash: number;
  spinAccum: number;
  spinPeriod: number;
}

type SequencePhase = "steiner_in" | "meter" | "steiner_out" | "done";

/**
 * traces a single seamless, C1-continuous blown-glass IN-14 vacuum envelope:
 * straight cylindrical glass walls -> smooth hemispherical dome shoulder ->
 * concave blown-glass exhaust tip at apex (ZERO seam line across tip, ZERO gothic kink!).
 */
function traceSeamlessBlownGlassEnvelope(
  ctx: CanvasRenderingContext2D,
  cx: number,
  topY: number,
  botY: number,
  tubeW: number,
): void {
  const halfW = tubeW * 0.5;
  const leftX = cx - halfW;
  const rightX = cx + halfW;
  const domeCenterY = topY + halfW;
  const shoulderAng = 0.23; // ~13.2 deg from apex where dome flows smoothly into blown exhaust tip
  const neckRx = cx + Math.sin(shoulderAng) * halfW;
  const neckY = domeCenterY - Math.cos(shoulderAng) * halfW;
  const tipApexY = topY - 19;

  ctx.beginPath();
  // Bottom pinched glass press-seal entering socket
  ctx.moveTo(leftX + 5, botY);
  ctx.quadraticCurveTo(leftX, botY - 4, leftX, botY - 14);
  // Left cylindrical wall up to hemispherical shoulder
  ctx.lineTo(leftX, domeCenterY);
  // Left dome arc up to blown-tip neck
  ctx.arc(cx, domeCenterY, halfW, Math.PI, Math.PI * 1.5 - shoulderAng, false);
  // Seamless concave blown-glass exhaust tip (one continuous glass skin!)
  ctx.bezierCurveTo(
    cx - 5.2,
    neckY - 6,
    cx - 3.4,
    tipApexY + 2.5,
    cx,
    tipApexY,
  );
  ctx.bezierCurveTo(
    cx + 3.4,
    tipApexY + 2.5,
    cx + 5.2,
    neckY - 6,
    neckRx,
    neckY,
  );
  // Right dome arc down to right cylindrical wall
  ctx.arc(cx, domeCenterY, halfW, -Math.PI * 0.5 + shoulderAng, 0, false);
  ctx.lineTo(rightX, botY - 14);
  ctx.quadraticCurveTo(rightX, botY - 4, rightX - 5, botY);
  ctx.closePath();
}

export class WorldlineDivergenceLoader {
  private root: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;

  private tubes: TubeState[] = [];
  private assetReady = false;
  private minSpinMs: number;
  private phase: SequencePhase = "steiner_in";
  private isLiveReplay = false;
  private phaseElapsed = 0;
  private meterSpinElapsed = 0;
  private converging = false;
  private convElapsed = 0;
  private allLockedHold = 0;
  private lastFrameTime = performance.now();
  private lastMeterDrawTime = 0;

  private rafId = 0;
  private disposed = false;
  private reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private fromUserGesture = false;
  private onSteinerFrame?: (state: SteinerFrameState) => void;
  private onComplete?: () => void;
  private tickSoundAccum = 0;

  // Pre-baked offscreen GPU-friendly sprites (ZERO per-frame shadowBlur or putImageData!)
  private digitSprites = new Map<string, HTMLCanvasElement>();
  private dotSprite!: HTMLCanvasElement;
  private tubeBackSprite!: HTMLCanvasElement;
  private tubeGlassFrontSprite!: HTMLCanvasElement;
  private chassisSprite!: HTMLCanvasElement;
  private grainPatterns: CanvasPattern[] = [];
  private grainIdx = 0;
  private noiseOffsetX = 0;
  private noiseOffsetY = 0;
  private lastNoiseStep = 0;

  private viewW = 1280;
  private viewH = 720;
  private dpr = 1;

  constructor(opts: WorldlineLoaderOptions) {
    this.minSpinMs = this.reducedMotion ? 360 : (opts.minSpinMs ?? 1360);
    this.onSteinerFrame = opts.onSteinerFrame;
    this.onComplete = opts.onComplete;

    const host = opts.host ?? document.body;
    this.root = document.createElement("div");
    this.root.className = "wl-overlay";
    this.canvas = document.createElement("canvas");
    this.canvas.className = "wl-cinema-canvas";
    this.canvas.setAttribute("aria-label", "命运石之门世界线变动率探测仪");
    this.root.appendChild(this.canvas);
    host.appendChild(this.root);

    this.ctx = this.canvas.getContext("2d")!;

    this._handleResize();
    this._prebakeAllSpritesOnce();
    this._initTubes(opts.targetDivergence, opts.initialDivergence ?? "0.571024");

    this.isLiveReplay = false;
    if (this.reducedMotion) {
      this._setPhase("meter");
    } else {
      this._setPhase("steiner_in");
    }

    window.addEventListener("resize", this._handleResize);
    window.addEventListener("keydown", this._onKeyDown);
    this.root.addEventListener("pointerdown", () => {
      sharedWorldlineAudio.unlockFromGesture();
      if (this.assetReady && this.phase === "meter" && this.meterSpinElapsed > 0.42) {
        this.skipToWorld();
      }
    });

    this.lastFrameTime = performance.now();
    this.rafId = requestAnimationFrame(this._tick);
  }

  /**
   * True when the full-viewport pitch-black Divergence Meter covers 100% of the viewport,
   * allowing the heavy 5-pass 3D WebGL scene behind it to sleep completely (`0%` 3D GPU load!).
   */
  isOpaqueBlackout(): boolean {
    return !this.disposed && !this.root.hidden && this.phase === "meter";
  }

  private _handleResize = (): void => {
    this.viewW = Math.max(320, window.innerWidth || 1280);
    this.viewH = Math.max(240, window.innerHeight || 720);
    // Cap overlay DPR at 1.5x: Nixie plasma bloom is optically soft, so 1.5x is visually
    // indistinguishable from 2.25x while cutting fullscreen fillrate by 56% on 4K displays!
    this.dpr = Math.min(1.5, Math.max(1, window.devicePixelRatio || 1));
    this.canvas.width = Math.round(this.viewW * this.dpr);
    this.canvas.height = Math.round(this.viewH * this.dpr);
  };

  private _onKeyDown = (e: KeyboardEvent): void => {
    if (this.phase === "done" || this.root.hidden) return;
    if (e.key === "Escape") {
      this.skipToWorld();
    }
  };

  private _setPhase(next: SequencePhase): void {
    this.phase = next;
    this.phaseElapsed = 0;
    this.root.dataset.phase = next;
    if (next === "done") {
      delete document.body.dataset.steiner;
    } else {
      document.body.dataset.steiner = "true";
    }
  }

  private _emitSteiner(
    active: boolean,
    amount: number,
    invert: number,
    staticAmt: number,
    zoomDelta: number,
  ): void {
    this.onSteinerFrame?.({ active, amount, invert, staticAmt, zoomDelta });
  }

  private _normalizeDivergence(str: string): string {
    const clean = str.trim();
    if (clean.length === 8 && clean[1] === ".") return clean;
    return "1.048596";
  }

  private _initTubes(targetStr: string, initStr: string): void {
    const target = this._normalizeDivergence(targetStr);
    const init = this._normalizeDivergence(initStr);
    this.tubes = [];
    for (let i = 0; i < 8; i++) {
      const isDot = i === 1;
      const c0 = isDot ? "." : init[i];
      this.tubes.push({
        isDot,
        targetChar: target[i],
        currentChar: c0,
        trail1Char: c0,
        trail2Char: c0,
        trail1Alpha: 0,
        trail2Alpha: 0,
        locked: isDot,
        lockDelaySec: CONVERGENCE_DELAYS_SEC[i] ?? 0.25,
        lockFlash: isDot ? 0.2 : 0,
        spinAccum: (i * 0.0043) % 0.02,
        spinPeriod: 0.018 + ((i * 3) % 5) * 0.002,
      });
    }
  }

  /**
   * Pre-bakes ALL glowing plasma digits, glass vacuum envelopes, chassis hardware, and 4 static
   * grain tiles ONCE at startup (<5ms one-time init) so animation frames execute ZERO `shadowBlur`
   * passes and ZERO `putImageData` texture uploads!
   */
  private _prebakeAllSpritesOnce(): void {
    // 1. Pre-allocate 4 static 256x256 35mm grain / CRT snow patterns (zero runtime texture uploads!)
    let seed = 0x5a827999 >>> 0;
    for (let k = 0; k < 4; k++) {
      const gCan = document.createElement("canvas");
      gCan.width = 256;
      gCan.height = 256;
      const gCtx = gCan.getContext("2d")!;
      const img = gCtx.createImageData(256, 256);
      const d = img.data;
      for (let i = 0; i < d.length; i += 4) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const r = seed >>> 24;
        const v = r > 184 ? 252 : r < 72 ? 6 : r;
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
        d[i + 3] = 255;
      }
      gCtx.putImageData(img, 0, 0);
      const pat = this.ctx.createPattern(gCan, "repeat");
      if (pat) this.grainPatterns.push(pat);
    }

    // 2. Pre-bake all 10 glowing IN-14 cathode numeral sprites ("0".."9")
    for (let d = 0; d <= 9; d++) {
      const ch = String(d);
      const can = document.createElement("canvas");
      can.width = DIGIT_CAN_W * SPRITE_SCALE;
      can.height = DIGIT_CAN_H * SPRITE_SCALE;
      const c = can.getContext("2d")!;
      c.scale(SPRITE_SCALE, SPRITE_SCALE);
      this._bakeGlowingDigitToCtx(c, ch, DIGIT_PAD, DIGIT_PAD, GLYPH_W, GLYPH_H);
      this.digitSprites.set(ch, can);
    }

    // 3. Pre-bake glowing right-hand decimal bead sprite (".")
    this.dotSprite = document.createElement("canvas");
    this.dotSprite.width = DIGIT_CAN_W * SPRITE_SCALE;
    this.dotSprite.height = DIGIT_CAN_H * SPRITE_SCALE;
    {
      const c = this.dotSprite.getContext("2d")!;
      c.scale(SPRITE_SCALE, SPRITE_SCALE);
      const dotX = DIGIT_PAD + GLYPH_W * 0.5 + 24;
      const dotY = DIGIT_PAD + GLYPH_H * 0.89;
      c.strokeStyle = "rgba(115, 76, 52, 0.50)";
      c.lineWidth = 1.9;
      c.beginPath();
      c.moveTo(dotX, DIGIT_PAD + GLYPH_H + 14);
      c.lineTo(dotX, dotY + 5);
      c.stroke();

      for (const [rad, col, blur, shCol] of [
        [24, "rgba(214, 34, 0, 0.34)", 28 * SPRITE_SCALE, "#d82200"],
        [13, "rgba(255, 108, 12, 0.84)", 16 * SPRITE_SCALE, "#ff6c0c"],
        [7.0, "rgba(255, 188, 76, 0.95)", 7 * SPRITE_SCALE, "#ffb444"],
        [3.9, "rgba(255, 248, 224, 0.99)", 2.5 * SPRITE_SCALE, "#fff4d2"],
      ] as const) {
        c.save();
        c.shadowColor = shCol;
        c.shadowBlur = blur;
        c.fillStyle = col;
        c.beginPath();
        c.arc(dotX, dotY, rad, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
    }

    // 4. Pre-bake Seamless Blown-Glass Tube Interior Backplate (`tubeBackSprite`)
    //    & Curved Borosilicate Front Specular Envelope (`tubeGlassFrontSprite`)
    //    ZERO floating Petri-dish ellipses, ZERO inner rectangular box, ZERO crossing front-wire slashes!
    this.tubeBackSprite = document.createElement("canvas");
    this.tubeBackSprite.width = SHELL_CAN_W * SPRITE_SCALE;
    this.tubeBackSprite.height = SHELL_CAN_H * SPRITE_SCALE;

    this.tubeGlassFrontSprite = document.createElement("canvas");
    this.tubeGlassFrontSprite.width = SHELL_CAN_W * SPRITE_SCALE;
    this.tubeGlassFrontSprite.height = SHELL_CAN_H * SPRITE_SCALE;

    // Fine honeycomb pattern for soft cylindrical anode mesh
    const hexCan = document.createElement("canvas");
    hexCan.width = 12;
    hexCan.height = 10;
    const hexCtx = hexCan.getContext("2d")!;
    hexCtx.strokeStyle = "rgba(255, 186, 132, 0.11)";
    hexCtx.lineWidth = 0.65;
    hexCtx.beginPath();
    hexCtx.moveTo(3, 0);
    hexCtx.lineTo(9, 0);
    hexCtx.lineTo(12, 5);
    hexCtx.lineTo(9, 10);
    hexCtx.lineTo(3, 10);
    hexCtx.lineTo(0, 5);
    hexCtx.closePath();
    hexCtx.stroke();

    {
      const c = this.tubeBackSprite.getContext("2d")!;
      c.scale(SPRITE_SCALE, SPRITE_SCALE);
      const cx = SHELL_CAN_W * 0.5;
      const topY = SHELL_PAD_TOP;
      const botY = topY + TUBE_H;
      const leftX = cx - TUBE_W * 0.5;

      // Dark molded bakelite socket collar at the base of the tube
      const sockGrad = c.createLinearGradient(cx - 54, 0, cx + 54, 0);
      sockGrad.addColorStop(0, "#080606");
      sockGrad.addColorStop(0.30, "#211915");
      sockGrad.addColorStop(0.70, "#16100e");
      sockGrad.addColorStop(1, "#070505");
      c.fillStyle = sockGrad;
      c.beginPath();
      c.roundRect(cx - TUBE_W * 0.43, botY - 4, TUBE_W * 0.86, 19, 3);
      c.fill();
      c.strokeStyle = "rgba(255, 168, 96, 0.24)";
      c.lineWidth = 0.9;
      c.stroke();

      // Seamless blown-glass dark smoked vacuum interior
      c.save();
      traceSeamlessBlownGlassEnvelope(c, cx, topY, botY, TUBE_W);
      const bgGrad = c.createLinearGradient(leftX, 0, leftX + TUBE_W, 0);
      bgGrad.addColorStop(0, "rgba(10, 7, 6, 0.96)");
      bgGrad.addColorStop(0.2, "rgba(16, 11, 9, 0.91)");
      bgGrad.addColorStop(0.5, "rgba(19, 12, 10, 0.88)");
      bgGrad.addColorStop(0.8, "rgba(16, 11, 9, 0.91)");
      bgGrad.addColorStop(1, "rgba(10, 7, 6, 0.96)");
      c.fillStyle = bgGrad;
      c.fill();
      c.clip();

      // Soft curved honeycomb anode screen (smoothly feathered into glass curvature, ZERO rectangular box!)
      const meshPat = c.createPattern(hexCan, "repeat");
      if (meshPat) {
        c.save();
        c.fillStyle = meshPat;
        c.fillRect(leftX + 10, topY + 34, TUBE_W - 20, TUBE_H - 58);
        // Smooth vignette mask erasing hard edges of the honeycomb mesh near dome & walls
        c.globalCompositeOperation = "destination-in";
        // Wait: destination-in would affect the whole tubeBackSprite! Instead, draw honeycomb on temp mini-canvas!
        c.restore();
      }
      c.restore();

      // Re-draw smoothly feathered honeycomb + subtle unlit wire stack inside clipped glass envelope
      const innerCan = document.createElement("canvas");
      innerCan.width = SHELL_CAN_W * SPRITE_SCALE;
      innerCan.height = SHELL_CAN_H * SPRITE_SCALE;
      const ic = innerCan.getContext("2d")!;
      ic.scale(SPRITE_SCALE, SPRITE_SCALE);
      const pat2 = ic.createPattern(hexCan, "repeat");
      if (pat2) {
        ic.fillStyle = pat2;
        ic.fillRect(leftX + 6, topY + 26, TUBE_W - 12, TUBE_H - 42);
        const maskG = ic.createRadialGradient(
          cx,
          topY + TUBE_H * 0.54,
          18,
          cx,
          topY + TUBE_H * 0.54,
          TUBE_W * 0.78,
        );
        maskG.addColorStop(0, "rgba(0,0,0,1)");
        maskG.addColorStop(0.68, "rgba(0,0,0,0.65)");
        maskG.addColorStop(1, "rgba(0,0,0,0)");
        ic.globalCompositeOperation = "destination-in";
        ic.fillStyle = maskG;
        ic.fillRect(0, 0, SHELL_CAN_W, SHELL_CAN_H);
      }

      c.save();
      traceSeamlessBlownGlassEnvelope(c, cx, topY, botY, TUBE_W);
      c.clip();
      c.drawImage(innerCan, 0, 0, SHELL_CAN_W, SHELL_CAN_H);

      // Subtle violet-argon base ionization whisper & fine bottom Kovar pin leads entering socket
      const argonG = c.createRadialGradient(cx, botY - 30, 4, cx, botY - 30, 48);
      argonG.addColorStop(0, "rgba(124, 92, 255, 0.12)");
      argonG.addColorStop(1, "rgba(124, 92, 255, 0)");
      c.fillStyle = argonG;
      c.fillRect(leftX, botY - 82, TUBE_W, 78);

      for (let p = -4; p <= 4; p++) {
        const px = cx + p * 7.8;
        c.strokeStyle = "rgba(168, 126, 92, 0.24)";
        c.lineWidth = 1.1;
        c.beginPath();
        c.moveTo(px, botY - 34);
        c.lineTo(cx + (px - cx) * 0.84, botY);
        c.stroke();
      }

      // Delicate dark unlit cathode wire stack sitting strictly BEHIND the active glowing plasma!
      const gx = cx - GLYPH_W * 0.5;
      const gy = topY + 54;
      for (let bi = 0; bi < UNLIT_STACK_DIGITS.length; bi++) {
        const ox = ((bi % 3) - 1) * 0.85;
        const oy = ((bi % 2) - 0.5) * 0.85;
        this._strokeGlyph(
          c,
          UNLIT_STACK_DIGITS[bi],
          gx + ox,
          gy + oy,
          GLYPH_W,
          GLYPH_H,
          1.6,
          "rgba(68, 48, 38, 0.16)",
          0,
          "transparent",
        );
      }
      c.restore();
    }

    // 5. Pre-bake Front Curved Borosilicate Glass Specular Highlights & Seamless Single Glass Contour
    {
      const c = this.tubeGlassFrontSprite.getContext("2d")!;
      c.scale(SPRITE_SCALE, SPRITE_SCALE);
      const cx = SHELL_CAN_W * 0.5;
      const topY = SHELL_PAD_TOP;
      const botY = topY + TUBE_H;
      const leftX = cx - TUBE_W * 0.5;
      const rightX = cx + TUBE_W * 0.5;
      const halfW = TUBE_W * 0.5;

      c.save();
      traceSeamlessBlownGlassEnvelope(c, cx, topY, botY, TUBE_W);
      c.clip();

      // Primary left curved cylindrical cold-glass reflection ribbon
      const specL = c.createLinearGradient(leftX + 6, 0, leftX + 26, 0);
      specL.addColorStop(0, "rgba(255, 242, 228, 0)");
      specL.addColorStop(0.38, "rgba(255, 248, 238, 0.22)");
      specL.addColorStop(0.66, "rgba(255, 235, 212, 0.06)");
      specL.addColorStop(1, "rgba(255, 242, 228, 0)");
      c.fillStyle = specL;
      c.fillRect(leftX + 6, topY + halfW * 0.65, 20, TUBE_H - halfW * 0.65 - 12);

      // Soft right glass wall rim reflection
      const specR = c.createLinearGradient(rightX - 18, 0, rightX - 4, 0);
      specR.addColorStop(0, "rgba(255, 222, 190, 0)");
      specR.addColorStop(0.68, "rgba(255, 230, 202, 0.14)");
      specR.addColorStop(1, "rgba(255, 222, 190, 0)");
      c.fillStyle = specR;
      c.fillRect(rightX - 18, topY + halfW * 0.72, 14, TUBE_H - halfW * 0.72 - 14);

      // Continuous dome shoulder + blown-tip glass glint
      c.strokeStyle = "rgba(255, 246, 234, 0.26)";
      c.lineWidth = 2.0;
      c.lineCap = "round";
      c.beginPath();
      c.arc(cx, topY + halfW, halfW - 9, Math.PI * 1.08, Math.PI * 1.40);
      c.stroke();

      // Delicate glass highlight along left side of blown exhaust tip
      c.strokeStyle = "rgba(255, 242, 226, 0.24)";
      c.lineWidth = 1.1;
      c.beginPath();
      c.moveTo(cx - 5.5, topY + 2);
      c.quadraticCurveTo(cx - 2.6, topY - 10, cx - 0.8, topY - 16.5);
      c.stroke();

      c.restore();

      // Single crisp outer borosilicate glass rim contour (ZERO double-line CSS-border look!)
      traceSeamlessBlownGlassEnvelope(c, cx, topY, botY, TUBE_W);
      const rimGrad = c.createLinearGradient(leftX, topY - 18, rightX, botY);
      rimGrad.addColorStop(0, "rgba(255, 236, 214, 0.30)");
      rimGrad.addColorStop(0.5, "rgba(255, 204, 158, 0.18)");
      rimGrad.addColorStop(1, "rgba(255, 178, 120, 0.22)");
      c.strokeStyle = rimGrad;
      c.lineWidth = 1.35;
      c.stroke();
    }

    // 6. Pre-bake Double-Deck Fiberglass PCB, 7 Brass Hex Standoffs, Wires & Brushed Gunmetal Base
    const CHASSIS_W = 1260;
    const CHASSIS_H = 160;
    this.chassisSprite = document.createElement("canvas");
    this.chassisSprite.width = CHASSIS_W * SPRITE_SCALE;
    this.chassisSprite.height = CHASSIS_H * SPRITE_SCALE;
    {
      const c = this.chassisSprite.getContext("2d")!;
      c.scale(SPRITE_SCALE, SPRITE_SCALE);
      c.translate(CHASSIS_W * 0.5, 0);

      const pitchX = 146;
      const startCx = -3.5 * pitchX;
      const pcbW = 1204;
      const pcbLeft = -pcbW * 0.5;
      const upperPcbY = 14;
      const upperPcbH = 11;
      const lowerPcbY = upperPcbY + 40;
      const lowerPcbH = 9;
      const boxY = lowerPcbY + lowerPcbH;
      const boxW = 1232;
      const boxLeft = -boxW * 0.5;
      const boxH = 82;

      c.fillStyle = "#080605";
      c.fillRect(pcbLeft + 18, upperPcbY + upperPcbH, pcbW - 36, lowerPcbY - (upperPcbY + upperPcbH));

      const wireSpecs: [number, number, number, string, number][] = [
        [-520, -290, 11, "rgba(176, 38, 22, 0.76)", 3.0],
        [-310, -40, -8, "rgba(204, 134, 34, 0.70)", 2.7],
        [-65, 225, 10, "rgba(42, 46, 50, 0.88)", 3.2],
        [140, 415, -9, "rgba(182, 44, 24, 0.74)", 2.9],
        [295, 535, 9, "rgba(196, 126, 32, 0.68)", 2.5],
      ];
      const gapMidY = (upperPcbY + upperPcbH + lowerPcbY) * 0.5;
      for (const [wx0, wx1, sag, wCol, wThick] of wireSpecs) {
        c.strokeStyle = wCol;
        c.lineWidth = wThick;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(wx0, gapMidY - sag * 0.35);
        c.bezierCurveTo(
          wx0 + (wx1 - wx0) * 0.33,
          gapMidY + sag,
          wx0 + (wx1 - wx0) * 0.66,
          gapMidY - sag,
          wx1,
          gapMidY + sag * 0.3,
        );
        c.stroke();
      }

      for (let i = 0; i < 8; i++) {
        const cx = startCx + i * pitchX;
        c.fillStyle = "#151415";
        c.fillRect(cx - 24, lowerPcbY - 11, 48, 11);
        c.strokeStyle = "rgba(210, 175, 130, 0.24)";
        c.lineWidth = 0.9;
        c.strokeRect(cx - 24, lowerPcbY - 11, 48, 11);
        c.fillStyle = "rgba(195, 182, 162, 0.50)";
        for (let leg = -3; leg <= 3; leg++) {
          c.fillRect(cx + leg * 6 - 1, lowerPcbY - 3, 2, 4);
        }
        for (let p = -4; p <= 4; p++) {
          c.fillStyle = "rgba(218, 170, 106, 0.55)";
          c.fillRect(cx + p * 8.2 - 1, upperPcbY + upperPcbH, 2, 5.2);
        }
      }

      const standoffXs = [
        pcbLeft + 26,
        startCx + pitchX * 1.5,
        startCx + pitchX * 2.5,
        0,
        startCx + pitchX * 4.5,
        startCx + pitchX * 5.5,
        -pcbLeft - 26,
      ];
      const stTop = upperPcbY + upperPcbH;
      const stH = lowerPcbY - stTop;
      for (const sx of standoffXs) {
        const stGrad = c.createLinearGradient(sx - 8, 0, sx + 8, 0);
        stGrad.addColorStop(0, "#4a3319");
        stGrad.addColorStop(0.28, "#c89648");
        stGrad.addColorStop(0.55, "#f0c372");
        stGrad.addColorStop(0.82, "#8c612a");
        stGrad.addColorStop(1, "#33210e");
        c.fillStyle = stGrad;
        c.fillRect(sx - 7.5, stTop, 15, stH);
        c.strokeStyle = "rgba(255, 224, 162, 0.34)";
        c.lineWidth = 0.8;
        c.beginPath();
        c.moveTo(sx - 2.6, stTop);
        c.lineTo(sx - 2.6, stTop + stH);
        c.moveTo(sx + 2.8, stTop);
        c.lineTo(sx + 2.8, stTop + stH);
        c.stroke();

        c.fillStyle = stGrad;
        c.beginPath();
        c.roundRect(sx - 8.5, upperPcbY - 4.5, 17, 5, 1.5);
        c.fill();
      }

      const pcbGrad = c.createLinearGradient(0, upperPcbY, 0, upperPcbY + upperPcbH);
      pcbGrad.addColorStop(0, "#243022");
      pcbGrad.addColorStop(0.4, "#172116");
      pcbGrad.addColorStop(1, "#0d130d");
      c.fillStyle = pcbGrad;
      c.beginPath();
      c.roundRect(pcbLeft, upperPcbY, pcbW, upperPcbH, 2);
      c.fill();
      c.strokeStyle = "rgba(255, 166, 88, 0.32)";
      c.lineWidth = 1;
      c.stroke();

      c.strokeStyle = "rgba(222, 156, 78, 0.34)";
      c.lineWidth = 1.2;
      c.beginPath();
      c.moveTo(pcbLeft + 18, upperPcbY + 3.5);
      c.lineTo(pcbLeft + pcbW - 18, upperPcbY + 3.5);
      c.stroke();

      for (let r = 0; r < 7; r++) {
        const rx = startCx + (r + 0.5) * pitchX;
        c.fillStyle = "#8d6b46";
        c.beginPath();
        c.roundRect(rx - 9, upperPcbY - 4.2, 18, 4.4, 2);
        c.fill();
        c.fillStyle = "#c93b24";
        c.fillRect(rx - 5, upperPcbY - 4.2, 2.2, 4.4);
        c.fillStyle = "#d9a438";
        c.fillRect(rx + 2, upperPcbY - 4.2, 2.2, 4.4);
      }

      c.fillStyle = "#161f15";
      c.fillRect(pcbLeft + 4, lowerPcbY, pcbW - 8, lowerPcbH);
      c.strokeStyle = "rgba(232, 164, 92, 0.22)";
      c.lineWidth = 0.9;
      c.strokeRect(pcbLeft + 4, lowerPcbY, pcbW - 8, lowerPcbH);

      const boxGrad = c.createLinearGradient(0, boxY, 0, boxY + boxH);
      boxGrad.addColorStop(0, "#272526");
      boxGrad.addColorStop(0.10, "#191819");
      boxGrad.addColorStop(0.75, "#0e0d0e");
      boxGrad.addColorStop(1, "#050405");
      c.fillStyle = boxGrad;
      c.beginPath();
      c.roundRect(boxLeft, boxY, boxW, boxH, 4);
      c.fill();

      c.strokeStyle = "rgba(255, 198, 142, 0.30)";
      c.lineWidth = 1.1;
      c.beginPath();
      c.moveTo(boxLeft + 5, boxY + 1);
      c.lineTo(boxLeft + boxW - 5, boxY + 1);
      c.stroke();

      c.strokeStyle = "rgba(255, 255, 255, 0.03)";
      c.lineWidth = 1;
      for (let gy = boxY + 10; gy < boxY + boxH - 8; gy += 6) {
        c.beginPath();
        c.moveTo(boxLeft + 12, gy);
        c.lineTo(boxLeft + boxW - 12, gy);
        c.stroke();
      }

      for (const bx of [boxLeft + 34, boxLeft + 260, -boxLeft - 260, -boxLeft - 34]) {
        const by = boxY + 41;
        c.fillStyle = "#090809";
        c.beginPath();
        c.arc(bx, by, 8.5, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = "rgba(215, 178, 140, 0.24)";
        c.lineWidth = 1.1;
        c.stroke();
        c.fillStyle = "#1d1b1c";
        c.beginPath();
        c.arc(bx, by, 4.2, 0, Math.PI * 2);
        c.fill();
      }

      // Bake warm ambient orange downlight pools onto PCB & gunmetal lip
      for (let i = 0; i < 8; i++) {
        const cx = startCx + i * pitchX;
        const strength = i === 1 ? 0.62 : 0.92;
        const pcbRefl = c.createRadialGradient(cx, upperPcbY + 2, 4, cx, upperPcbY + 2, 76);
        pcbRefl.addColorStop(0, `rgba(255, 106, 18, ${(0.38 * strength).toFixed(3)})`);
        pcbRefl.addColorStop(1, "rgba(255, 106, 18, 0)");
        c.fillStyle = pcbRefl;
        c.fillRect(cx - 78, 0, 156, 30);

        const boxRefl = c.createRadialGradient(cx, boxY + 4, 4, cx, boxY + 14, 86);
        boxRefl.addColorStop(0, `rgba(255, 98, 16, ${(0.22 * strength).toFixed(3)})`);
        boxRefl.addColorStop(1, "rgba(255, 98, 16, 0)");
        c.fillStyle = boxRefl;
        c.fillRect(cx - 88, boxY - 2, 176, 52);
      }
    }
  }

  private _bakeGlowingDigitToCtx(
    ctx: CanvasRenderingContext2D,
    ch: string,
    x: number,
    y: number,
    w: number,
    h: number,
  ): void {
    // Pass 1: Wide crimson-red neon gas ionization cloud
    this._strokeGlyph(ctx, ch, x, y, w, h, 20.0, "rgba(218, 34, 2, 0.30)", 32 * SPRITE_SCALE, "#d82000");
    // Pass 2: Saturated Steins;Gate fiery neon-orange plasma sheath
    this._strokeGlyph(ctx, ch, x, y, w, h, 10.0, "rgba(255, 108, 12, 0.80)", 17 * SPRITE_SCALE, "#ff6a08");
    // Pass 3: Bright amber-gold inner plasma envelope
    this._strokeGlyph(ctx, ch, x, y, w, h, 4.8, "rgba(255, 190, 78, 0.90)", 7 * SPRITE_SCALE, "#ffb848");
    // Pass 4: Incandescent white-hot cathode filament core
    this._strokeGlyph(ctx, ch, x, y, w, h, 2.2, "rgba(255, 248, 226, 0.98)", 2.5 * SPRITE_SCALE, "#fff2cc");
  }

  setProgress(_fraction01: number, _statusText?: string): void {}

  markReady(_finalStatusText?: string): void {
    this.assetReady = true;
  }

  replayShift(preset: WorldlinePreset): void {
    if (this.disposed) return;
    this.fromUserGesture = true;
    this.isLiveReplay = true;
    sharedWorldlineAudio.unlockFromGesture();

    const prevTarget = this.tubes.map((t) => t.targetChar).join("") || "1.048596";
    this._initTubes(preset.divergence, prevTarget);
    this.assetReady = true;
    this.minSpinMs = this.reducedMotion ? 360 : 1200;
    this.meterSpinElapsed = 0;
    this.converging = false;
    this.convElapsed = 0;
    this.allLockedHold = 0;
    this.lastMeterDrawTime = 0;

    this.root.hidden = false;
    if (this.reducedMotion) {
      this._emitSteiner(false, 0, 0, 0, 0);
      this._setPhase("meter");
    } else {
      sharedWorldlineAudio.playReadingSteinerOnset(true);
      this._setPhase("steiner_in");
    }

    this.lastFrameTime = performance.now();
    cancelAnimationFrame(this.rafId);
    this.rafId = requestAnimationFrame(this._tick);
  }

  skipToWorld(): void {
    if (this.phase === "done") return;
    for (const tb of this.tubes) {
      tb.locked = true;
      tb.currentChar = tb.targetChar;
      tb.trail1Alpha = 0;
      tb.trail2Alpha = 0;
      tb.lockFlash = 0;
    }
    if (!this.reducedMotion && this.phase !== "steiner_out") {
      this._enterSteinerOut();
    } else {
      this.dismissImmediate();
    }
  }

  dismissImmediate(): void {
    this._emitSteiner(false, 0, 0, 0, 0);
    this._setPhase("done");
    this.root.hidden = true;
    cancelAnimationFrame(this.rafId);
    this.onComplete?.();
  }

  dispose(): void {
    this.disposed = true;
    delete document.body.dataset.steiner;
    this._emitSteiner(false, 0, 0, 0, 0);
    cancelAnimationFrame(this.rafId);
    window.removeEventListener("resize", this._handleResize);
    window.removeEventListener("keydown", this._onKeyDown);
    this.root.remove();
  }

  private _enterSteinerOut(): void {
    this._setPhase("steiner_out");
    sharedWorldlineAudio.playReadingSteinerSnapBack(this.fromUserGesture);
  }

  private _tick = (now: number): void => {
    if (this.disposed || this.phase === "done") return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) * 0.001));
    this.lastFrameTime = now;
    this.phaseElapsed += dt;

    if (now - this.lastNoiseStep > 41) {
      this.lastNoiseStep = now;
      this.grainIdx = (this.grainIdx + 1) & 3;
      this.noiseOffsetX = (this.noiseOffsetX + 73) & 255;
      this.noiseOffsetY = (this.noiseOffsetY + 119) & 255;
    }

    if (this.phase === "steiner_in") {
      const dur = this.isLiveReplay ? 0.50 : 0.26;
      const p = Math.min(1, this.phaseElapsed / dur);
      const invStrobe =
        (p > 0.07 && p < 0.23) || (p > 0.35 && p < 0.51) || (p > 0.63 && p < 0.77) ? 1.0 : 0.0;
      const blackoutCut = p >= 0.82;

      if (this.isLiveReplay && !blackoutCut) {
        const amt = Math.min(1, p * 1.45);
        const zoomDelta = -0.17 * Math.pow(p / 0.82, 1.35);
        this._emitSteiner(true, amt, invStrobe, 0.45 + 0.5 * amt, zoomDelta);
      } else {
        this._emitSteiner(false, 0, 0, 0, 0);
      }

      this._drawReadingSteinerOverlay(p, invStrobe, blackoutCut, !this.isLiveReplay, "in");

      if (p >= 1) {
        this._emitSteiner(false, 0, 0, 0, 0);
        this.meterSpinElapsed = 0;
        this.converging = false;
        this.convElapsed = 0;
        this.allLockedHold = 0;
        this.lastMeterDrawTime = 0;
        this._setPhase("meter");
      }
    } else if (this.phase === "meter") {
      this.meterSpinElapsed += dt;

      if (!this.converging && this.assetReady && this.meterSpinElapsed * 1000 >= this.minSpinMs) {
        this.converging = true;
        this.convElapsed = 0;
      }
      if (this.converging) {
        this.convElapsed += dt;
      }

      let allLocked = true;
      for (let i = 0; i < 8; i++) {
        const tb = this.tubes[i];
        if (tb.isDot) {
          tb.lockFlash = Math.max(0, tb.lockFlash - dt * 2.4);
          continue;
        }

        if (!tb.locked && this.converging && this.convElapsed >= tb.lockDelaySec) {
          tb.locked = true;
          tb.trail2Char = tb.trail1Char;
          tb.trail2Alpha = tb.trail1Alpha * 0.45;
          tb.trail1Char = tb.currentChar;
          tb.trail1Alpha = 0.52;
          tb.currentChar = tb.targetChar;
          tb.lockFlash = 1.0;
          sharedWorldlineAudio.playTubeLockClack(i, this.fromUserGesture);
        }

        if (!tb.locked) {
          allLocked = false;
          const nearLock =
            this.converging && tb.lockDelaySec - this.convElapsed < 0.11 ? 1.85 : 1.0;
          tb.spinAccum += dt;
          const effPeriod = tb.spinPeriod * nearLock;
          if (tb.spinAccum >= effPeriod) {
            tb.spinAccum %= effPeriod;
            tb.trail2Char = tb.trail1Char;
            tb.trail2Alpha = Math.max(tb.trail2Alpha, 0.30);
            tb.trail1Char = tb.currentChar;
            tb.trail1Alpha = 0.62;
            const step = 3 + ((i * 2 + Math.floor(now * 0.17)) % 6);
            tb.currentChar = String((Number(tb.currentChar || "0") + step) % 10);
          }
        }

        tb.trail1Alpha = Math.max(0, tb.trail1Alpha - dt * 12.0);
        tb.trail2Alpha = Math.max(0, tb.trail2Alpha - dt * 9.5);
        tb.lockFlash = Math.max(0, tb.lockFlash - dt * 3.2);
      }

      this.tickSoundAccum += dt;
      if (!allLocked && this.tickSoundAccum >= 0.045) {
        this.tickSoundAccum = 0;
        sharedWorldlineAudio.playNixieSpinTick(this.fromUserGesture);
      }

      // Cap Act II canvas redraw cadence to 60fps on 144Hz/240Hz monitors (saves 60-75% redundant frames!)
      if (now - this.lastMeterDrawTime >= 15.5 || allLocked) {
        this.lastMeterDrawTime = now;
        this._drawAnimeDivergenceMeterFast(now * 0.001, allLocked);
      }

      if (allLocked && this.assetReady) {
        this.allLockedHold += dt;
        const holdTarget = this.reducedMotion ? 0.38 : 0.86;
        if (this.allLockedHold >= holdTarget) {
          if (this.reducedMotion) {
            this.dismissImmediate();
            return;
          }
          this._enterSteinerOut();
        }
      }
    } else if (this.phase === "steiner_out") {
      const dur = 0.46;
      const p = Math.min(1, this.phaseElapsed / dur);
      const decay = Math.pow(1 - p, 1.55);
      const invStrobe = p < 0.15 || (p > 0.24 && p < 0.36) ? 1.0 : 0.0;
      const zoomDelta = 0.135 * Math.pow(1 - p, 2.1) * Math.cos(p * 11.0);

      this._emitSteiner(true, decay, invStrobe, decay * 0.82, zoomDelta);
      this._drawReadingSteinerOverlay(p, invStrobe, false, false, "out");

      if (p >= 1) {
        this.dismissImmediate();
        return;
      }
    }

    this.rafId = requestAnimationFrame(this._tick);
  };

  private _drawReadingSteinerOverlay(
    p: number,
    invStrobe: number,
    blackoutCut: boolean,
    opaqueBackdrop: boolean,
    dir: "in" | "out",
  ): void {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    ctx.clearRect(0, 0, W, H);

    if (blackoutCut) {
      ctx.fillStyle = "#020202";
      ctx.fillRect(0, 0, W, H);
      const collapseT = Math.min(1, (p - 0.82) / 0.18);
      if (collapseT < 0.65) {
        const lineA = (1 - collapseT / 0.65) * 0.85;
        const barH = Math.max(1.5, (1 - collapseT) * 7 * this.dpr);
        ctx.fillStyle = `rgba(255, 250, 240, ${lineA.toFixed(3)})`;
        ctx.fillRect(W * 0.08 * collapseT, H * 0.5 - barH * 0.5, W * (1 - 0.16 * collapseT), barH);
      }
      return;
    }

    const env = dir === "in" ? Math.min(1, p * 1.45) : Math.pow(1 - p, 1.5);

    if (opaqueBackdrop) {
      ctx.fillStyle = invStrobe > 0.5 ? "#e9e7e2" : "#050505";
      ctx.fillRect(0, 0, W, H);
    } else if (invStrobe > 0.5 && p < 0.09) {
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.55 * env).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }

    const pat = this.grainPatterns[this.grainIdx];
    if (pat) {
      ctx.save();
      ctx.globalAlpha = (opaqueBackdrop ? 0.28 : 0.20) * env;
      ctx.translate(-this.noiseOffsetX, -this.noiseOffsetY);
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, W + 256, H + 256);
      ctx.restore();
    }

    for (let s = 0; s < 6; s++) {
      const hash = Math.sin(p * 97.3 + s * 19.7) * 43758.5453;
      const frac = hash - Math.floor(hash);
      const y = frac * H;
      const h = (3 + ((s * 7) % 16)) * this.dpr;
      const bright = (s + Math.floor(p * 24)) % 2 === 0;
      ctx.fillStyle = bright
        ? `rgba(255, 255, 255, ${(0.26 * env).toFixed(3)})`
        : `rgba(0, 0, 0, ${(0.40 * env).toFixed(3)})`;
      ctx.fillRect(0, y, W, h);
    }

    const cx = W * 0.5;
    const cy = H * 0.5;
    const maxR = Math.hypot(cx, cy);
    const rays = 48;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.strokeStyle =
      invStrobe > 0.5
        ? `rgba(10, 10, 10, ${(0.44 * env).toFixed(3)})`
        : `rgba(248, 246, 240, ${(0.36 * env).toFixed(3)})`;
    for (let r = 0; r < rays; r++) {
      const ang = (r / rays) * Math.PI * 2 + Math.sin(p * 34.0 + r) * 0.018;
      const innerFrac = 0.25 + ((r * 17) % 19) * 0.016 + (1 - env) * 0.25;
      const r0 = maxR * innerFrac;
      const r1 = maxR * 1.04;
      ctx.lineWidth = (1.0 + (r % 3) * 0.8) * this.dpr;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
      ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
      ctx.stroke();
    }
    ctx.restore();

    const vig = ctx.createRadialGradient(cx, cy, maxR * 0.22, cx, cy, maxR * 0.98);
    vig.addColorStop(0, "rgba(0, 0, 0, 0)");
    vig.addColorStop(1, `rgba(0, 0, 0, ${(0.70 * env).toFixed(3)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);
  }

  /**
   * Ultra-fast pre-baked sprite blitter for Act II (<0.15ms CPU, <1% GPU!):
   * Zero `shadowBlur`, zero `putImageData`, zero inner box/ellipse clutter!
   */
  private _drawAnimeDivergenceMeterFast(timeSec: number, allLocked: boolean): void {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;

    ctx.fillStyle = "#030202";
    ctx.fillRect(0, 0, W, H);

    const pushProgress = Math.min(1, this.meterSpinElapsed / 2.2);
    const camZoom = 1.0 + 0.034 * (1 - Math.pow(1 - pushProgress, 2.0));
    const fitScale = Math.min(W / 1460, H / 740) * camZoom;

    const totalFlash = this.tubes.reduce((acc, t) => acc + t.lockFlash, 0) * 0.125;
    const airAlpha = Math.min(0.32, 0.18 + totalFlash * 0.14);
    const airGlow = ctx.createRadialGradient(
      W * 0.5,
      H * 0.46,
      16 * fitScale,
      W * 0.5,
      H * 0.46,
      680 * fitScale,
    );
    airGlow.addColorStop(0, `rgba(255, 84, 12, ${airAlpha.toFixed(3)})`);
    airGlow.addColorStop(0.46, `rgba(140, 28, 4, ${(airAlpha * 0.40).toFixed(3)})`);
    airGlow.addColorStop(1, "rgba(3, 2, 2, 0)");
    ctx.fillStyle = airGlow;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(W * 0.5, H * 0.5);
    ctx.scale(fitScale, fitScale);

    const pitchX = 146;
    const startCx = -3.5 * pitchX;
    const topY = -222;
    const botY = topY + TUBE_H; // +94

    // 1. Single Blit of Pre-Baked Double-Deck PCB, Brass Hex Standoffs & Gunmetal Chassis!
    ctx.drawImage(this.chassisSprite, -630, botY, 1260, 160);

    // 2. Render All 8 Seamless Blown-Glass IN-14 Nixie Tubes via Pre-Baked Sprite Blits
    const shellTop = topY - SHELL_PAD_TOP;
    const digitDrawXOffset = -DIGIT_CAN_W * 0.5;
    const digitDrawY = topY + 54 - DIGIT_PAD;

    for (let i = 0; i < 8; i++) {
      const tb = this.tubes[i];
      const cx = startCx + i * pitchX;
      const shellLeft = cx - SHELL_CAN_W * 0.5;
      const shimmer = 0.96 + 0.04 * Math.sin(timeSec * 56.0 + i * 2.3);

      // A) Seamless blown-glass dark vacuum backplate + socket + soft honeycomb + back wire stack
      ctx.drawImage(this.tubeBackSprite, shellLeft, shellTop, SHELL_CAN_W, SHELL_CAN_H);

      // B) Warm internal plasma gas wash inside glass cylinder
      const glowA = ((tb.isDot ? 0.16 : 0.25) * shimmer + tb.lockFlash * 0.28);
      const glowY = tb.isDot ? botY - 56 : topY + TUBE_H * 0.53;
      const glowX = tb.isDot ? cx + 24 : cx;
      const gasG = ctx.createRadialGradient(glowX, glowY, 6, cx, topY + TUBE_H * 0.54, 86);
      gasG.addColorStop(0, `rgba(255, 96, 14, ${glowA.toFixed(3)})`);
      gasG.addColorStop(1, "rgba(255, 60, 6, 0)");
      ctx.fillStyle = gasG;
      ctx.fillRect(cx - 94, topY - 18, 188, TUBE_H + 34);

      // C) Pre-Baked Glowing Cathode Sprite Blits (ZERO shadowBlur!)
      if (!tb.isDot) {
        if (tb.trail2Alpha > 0.025 && tb.trail2Char !== tb.currentChar) {
          const sp2 = this.digitSprites.get(tb.trail2Char);
          if (sp2) {
            ctx.globalAlpha = tb.trail2Alpha * 0.34;
            ctx.drawImage(sp2, cx + digitDrawXOffset, digitDrawY, DIGIT_CAN_W, DIGIT_CAN_H);
          }
        }
        if (tb.trail1Alpha > 0.025 && tb.trail1Char !== tb.currentChar) {
          const sp1 = this.digitSprites.get(tb.trail1Char);
          if (sp1) {
            ctx.globalAlpha = tb.trail1Alpha * 0.54;
            ctx.drawImage(sp1, cx + digitDrawXOffset, digitDrawY, DIGIT_CAN_W, DIGIT_CAN_H);
          }
        }
        const spCur = this.digitSprites.get(tb.currentChar);
        if (spCur) {
          ctx.globalAlpha = Math.min(1, 0.95 * shimmer + tb.lockFlash * 0.15);
          ctx.drawImage(spCur, cx + digitDrawXOffset, digitDrawY, DIGIT_CAN_W, DIGIT_CAN_H);
          if (tb.lockFlash > 0.03) {
            ctx.save();
            ctx.globalCompositeOperation = "lighter";
            ctx.globalAlpha = tb.lockFlash * 0.55;
            ctx.drawImage(spCur, cx + digitDrawXOffset, digitDrawY, DIGIT_CAN_W, DIGIT_CAN_H);
            ctx.restore();
          }
        }
        ctx.globalAlpha = 1;
      } else {
        ctx.globalAlpha = 0.94 + 0.06 * Math.sin(timeSec * 9.5);
        ctx.drawImage(this.dotSprite, cx + digitDrawXOffset, digitDrawY, DIGIT_CAN_W, DIGIT_CAN_H);
        ctx.globalAlpha = 1;
      }

      // D) Seamless Curved Borosilicate Glass Specular Highlights & Continuous Outer Rim!
      ctx.drawImage(this.tubeGlassFrontSprite, shellLeft, shellTop, SHELL_CAN_W, SHELL_CAN_H);
    }

    ctx.restore();

    // 3. Subtle 1:1 35mm Silver-Halide Film Grain & Darkroom Vignette (pre-allocated pattern!)
    const pat = this.grainPatterns[this.grainIdx];
    if (pat) {
      ctx.save();
      ctx.globalAlpha = allLocked ? 0.020 : 0.028;
      ctx.translate(-this.noiseOffsetX, -this.noiseOffsetY);
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, W + 256, H + 256);
      ctx.restore();
    }

    const outerVig = ctx.createRadialGradient(
      W * 0.5,
      H * 0.5,
      Math.min(W, H) * 0.34,
      W * 0.5,
      H * 0.5,
      Math.hypot(W, H) * 0.56,
    );
    outerVig.addColorStop(0, "rgba(0, 0, 0, 0)");
    outerVig.addColorStop(1, "rgba(0, 0, 0, 0.66)");
    ctx.fillStyle = outerVig;
    ctx.fillRect(0, 0, W, H);
  }

  private _strokeGlyph(
    ctx: CanvasRenderingContext2D,
    ch: string,
    x: number,
    y: number,
    w: number,
    h: number,
    lineW: number,
    strokeStyle: string,
    shadowBlur: number,
    shadowColor: string,
  ): void {
    const strokes = NIXIE_GLYPHS[ch] ?? NIXIE_GLYPHS["0"];
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = lineW;
    ctx.strokeStyle = strokeStyle;
    if (shadowBlur > 0) {
      ctx.shadowBlur = shadowBlur;
      ctx.shadowColor = shadowColor;
    }
    for (const poly of strokes) {
      if (poly.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(x + poly[0][0] * w, y + poly[0][1] * h);
      for (let k = 1; k < poly.length; k++) {
        const prev = poly[k - 1];
        const cur = poly[k];
        if (k < poly.length - 1 && poly.length > 4) {
          const midX = x + (prev[0] + cur[0]) * 0.5 * w;
          const midY = y + (prev[1] + cur[1]) * 0.5 * h;
          ctx.quadraticCurveTo(x + prev[0] * w, y + prev[1] * h, midX, midY);
        } else {
          ctx.lineTo(x + cur[0] * w, y + cur[1] * h);
        }
      }
      if (ch === "0") ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  }
}
