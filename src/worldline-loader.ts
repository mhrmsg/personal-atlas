/**
 * Canonical Steins;Gate (White Fox 2011 Anime / 5pb. Nitroplus VN)
 * Worldline Shift (`世界線変動`), Reading Steiner (`リーディング・シュタイナー`),
 * & 8-Tube IN-14 Nixie Divergence Meter (`ダイバージェンスメーター`) Cinema Engine
 * ---------------------------------------------------------------------------------
 * Strictly faithful 3-Act anime cut with ZERO immersion-breaking web progress bars:
 *  - Act I   (`steiner_in`):  Sudden B&W photographic negative strobe, radial optic-nerve
 *                             tunnel warp, analog CRT static tear & tinnitus/heartbeat foley,
 *                             collapsing via a hard 35mm blackout cut.
 *  - Act II  (`meter`):       Full-viewport pitch-black macro shot of Okabe's handmade
 *                             8-tube IN-14 Nixie Divergence Meter (identical glass envelopes
 *                             including `[.]` decimal tube with unlit 0-9 wire cage, top/bottom
 *                             perforated mica insulators, steel support rods, honeycomb anode
 *                             mesh, 3D front/back wire occlusion, violet argon base ionization,
 *                             exposed double-layer fiberglass PCB, brass hex standoffs & hookup
 *                             wires). Furious unison multi-digit shutter-blur tumbling -> erratic
 *                             non-linear convergence cascade -> 860ms dead-still anime hold!
 *  - Act III (`steiner_out`): Sharp B&W negative flash + live WebGL radial FOV vertigo settle
 *                             straight into the rewritten 3D worldline.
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

// Authentic Soviet IN-14 slender curved wire cathode numerals (normalized 0..1 box, tall narrow ~0.46 aspect)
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

// Physical IN-14 front-to-back wire stack depth order (front wires cast thin dark silhouettes over lit back digits!)
const FRONT_CATHODE_STACK = ["6", "2", "1"];
const BACK_CATHODE_STACK = ["8", "0", "3", "9", "5", "4", "7"];

// Non-linear Steins;Gate convergence delays (seconds after convergence trigger):
// Tube [0] (Attractor integer 1. / 0.) locks FIRST, followed by rapid erratic bursts and a final flickering digit!
const CONVERGENCE_DELAYS_SEC: Record<number, number> = {
  0: 0.00,
  5: 0.09,
  2: 0.13,
  7: 0.20,
  3: 0.24,
  4: 0.31,
  6: 0.39,
};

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

  /** Canonical Reading Steiner onset: sharp tinnitus ear-ring + CRT static crackle + double heartbeat drop */
  playReadingSteinerOnset(allowCreate = false): void {
    const ctx = this._getCtx(allowCreate);
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Eerie binaural tinnitus whine (~3160 Hz & 3186 Hz)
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

    // 2. Bandpass CRT analog TV static tear burst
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

    // 3. Heavy double heartbeat / spacetime warp sub-bass drop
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

  /** Act III Reading Steiner emergence snap into the reconstructed worldline */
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

  private rafId = 0;
  private disposed = false;
  private reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private fromUserGesture = false;
  private onSteinerFrame?: (state: SteinerFrameState) => void;
  private onComplete?: () => void;
  private tickSoundAccum = 0;
  private meshPattern: CanvasPattern | null = null;
  private staticTile: HTMLCanvasElement;
  private staticTileCtx: CanvasRenderingContext2D;
  private staticPattern: CanvasPattern | null = null;
  private noiseOffsetX = 0;
  private noiseOffsetY = 0;
  private lastNoiseRefresh = 0;

  private viewW = 1280;
  private viewH = 720;
  private dpr = 1;

  constructor(opts: WorldlineLoaderOptions) {
    this.minSpinMs = this.reducedMotion ? 360 : (opts.minSpinMs ?? 1380);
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

    // Reusable low-cost 256x144 monochrome TV static snow buffer refreshed at 24fps anime cadence
    this.staticTile = document.createElement("canvas");
    this.staticTile.width = 256;
    this.staticTile.height = 144;
    this.staticTileCtx = this.staticTile.getContext("2d")!;
    this._refreshStaticSnow();

    this._handleResize();
    this._buildAnodeMeshPattern();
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

  private _handleResize = (): void => {
    this.viewW = Math.max(320, window.innerWidth || 1280);
    this.viewH = Math.max(240, window.innerHeight || 720);
    this.dpr = Math.min(2.25, Math.max(1, window.devicePixelRatio || 1));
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
        lockFlash: isDot ? 0.25 : 0,
        spinAccum: (i * 0.0043) % 0.02,
        // Fast incommensurate 42-58 Hz cathode tumbling periods so tubes blur chaotically like the anime!
        spinPeriod: 0.0175 + ((i * 3) % 5) * 0.0019,
      });
    }
  }

  private _buildAnodeMeshPattern(): void {
    const pCan = document.createElement("canvas");
    pCan.width = 14;
    pCan.height = 12;
    const pCtx = pCan.getContext("2d")!;
    pCtx.strokeStyle = "rgba(255, 184, 126, 0.13)";
    pCtx.lineWidth = 0.75;
    pCtx.beginPath();
    pCtx.moveTo(3.5, 0);
    pCtx.lineTo(10.5, 0);
    pCtx.lineTo(14, 6);
    pCtx.lineTo(10.5, 12);
    pCtx.lineTo(3.5, 12);
    pCtx.lineTo(0, 6);
    pCtx.closePath();
    pCtx.stroke();
    this.meshPattern = this.ctx.createPattern(pCan, "repeat");
  }

  private _refreshStaticSnow(): void {
    const w = this.staticTile.width;
    const h = this.staticTile.height;
    const img = this.staticTileCtx.createImageData(w, h);
    const d = img.data;
    let seed = (Math.floor(performance.now() * 13.7) ^ 0x5a827999) >>> 0;
    for (let i = 0; i < d.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const r = seed >>> 24;
      const v = r > 184 ? 252 : r < 72 ? 6 : r;
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = 255;
    }
    this.staticTileCtx.putImageData(img, 0, 0);
    this.staticPattern = this.ctx.createPattern(this.staticTile, "repeat");
    this.noiseOffsetX = (seed & 255);
    this.noiseOffsetY = ((seed >>> 8) & 127);
  }

  setProgress(_fraction01: number, _statusText?: string): void {
    // Pure anime cinema mode: never renders a web progress bar; convergence waits for markReady().
  }

  markReady(_finalStatusText?: string): void {
    this.assetReady = true;
  }

  /** Trigger a full 3-Act canonical Steins;Gate Worldline Shift over the live 3D scene! */
  replayShift(preset: WorldlinePreset): void {
    if (this.disposed) return;
    this.fromUserGesture = true;
    this.isLiveReplay = true;
    sharedWorldlineAudio.unlockFromGesture();

    const prevTarget = this.tubes.map((t) => t.targetChar).join("") || "1.048596";
    this._initTubes(preset.divergence, prevTarget);
    this.assetReady = true;
    this.minSpinMs = this.reducedMotion ? 360 : 1220;
    this.meterSpinElapsed = 0;
    this.converging = false;
    this.convElapsed = 0;
    this.allLockedHold = 0;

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

    if (now - this.lastNoiseRefresh > 41) {
      this.lastNoiseRefresh = now;
      this._refreshStaticSnow();
    }

    if (this.phase === "steiner_in") {
      // Act I: Reading Steiner Onset (520ms over live 3D scene on replay; crisp 280ms CRT static awakening on initial boot)
      const dur = this.isLiveReplay ? 0.52 : 0.28;
      const p = Math.min(1, this.phaseElapsed / dur);

      // Sharp anime photographic negative frame cuts (NOT mushy fades!)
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
        this._setPhase("meter");
      }
    } else if (this.phase === "meter") {
      // Act II: Full-Viewport Pitch-Black 8-Tube IN-14 Divergence Meter Cut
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
          tb.lockFlash = Math.max(0, tb.lockFlash - dt * 2.2);
          continue;
        }

        if (!tb.locked && this.converging && this.convElapsed >= tb.lockDelaySec) {
          tb.locked = true;
          tb.trail2Char = tb.trail1Char;
          tb.trail2Alpha = tb.trail1Alpha * 0.5;
          tb.trail1Char = tb.currentChar;
          tb.trail1Alpha = 0.55;
          tb.currentChar = tb.targetChar;
          tb.lockFlash = 1.0;
          sharedWorldlineAudio.playTubeLockClack(i, this.fromUserGesture);
        }

        if (!tb.locked) {
          allLocked = false;
          // Slight deceleration stutter right in the final 100ms before this tube locks!
          const nearLock =
            this.converging && tb.lockDelaySec - this.convElapsed < 0.11 ? 1.85 : 1.0;
          tb.spinAccum += dt;
          const effPeriod = tb.spinPeriod * nearLock;
          if (tb.spinAccum >= effPeriod) {
            tb.spinAccum %= effPeriod;
            tb.trail2Char = tb.trail1Char;
            tb.trail2Alpha = Math.max(tb.trail2Alpha, 0.34);
            tb.trail1Char = tb.currentChar;
            tb.trail1Alpha = 0.68;
            // Non-repeating pseudo-random jump so consecutive digits flash distinctly across the stack
            const step = 3 + ((i * 2 + Math.floor(now * 0.17)) % 6);
            tb.currentChar = String((Number(tb.currentChar || "0") + step) % 10);
          }
        }

        tb.trail1Alpha = Math.max(0, tb.trail1Alpha - dt * 11.5);
        tb.trail2Alpha = Math.max(0, tb.trail2Alpha - dt * 9.0);
        tb.lockFlash = Math.max(0, tb.lockFlash - dt * 3.1);
      }

      this.tickSoundAccum += dt;
      if (!allLocked && this.tickSoundAccum >= 0.044) {
        this.tickSoundAccum = 0;
        sharedWorldlineAudio.playNixieSpinTick(this.fromUserGesture);
      }

      this._drawAnimeDivergenceMeter(now * 0.001, allLocked);

      if (allLocked && this.assetReady) {
        this.allLockedHold += dt;
        // Canonical ~860ms dead-still Steins;Gate hold so the locked worldline (`1.048596` / `0.571024`) burns into memory!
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
      // Act III: Reading Steiner Reality Snap-Back directly over the live 3D WebGL scene!
      const dur = 0.48;
      const p = Math.min(1, this.phaseElapsed / dur);
      const decay = Math.pow(1 - p, 1.55);
      const invStrobe = (p < 0.15 || (p > 0.24 && p < 0.36)) ? 1.0 : 0.0;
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

  /**
   * Renders canonical White Fox anime Reading Steiner 24fps monochrome speed-focus streaks,
   * CRT horizontal tracking tear bands, analog TV static snow & hard blackout frame cuts.
   */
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
      // Hard anime cut to pitch-black right before the Divergence Meter ignites (with thin CRT horizontal collapse flash!)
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
      // Crisp whiteout impact flash frame
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.55 * env).toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }

    // 1. Fine 1:1 Native-Pixel 35mm Analog TV Static Snow overlay (zero blocky upscaling!)
    if (this.staticPattern) {
      ctx.save();
      ctx.globalAlpha = (opaqueBackdrop ? 0.30 : 0.22) * env;
      ctx.translate(-this.noiseOffsetX, -this.noiseOffsetY);
      ctx.fillStyle = this.staticPattern;
      ctx.fillRect(0, 0, W + 256, H + 144);
      ctx.restore();
    }

    // 2. Horizontal CRT / VHS Sync-Tear Glitch Bands
    const tearCount = 7;
    for (let s = 0; s < tearCount; s++) {
      const hash = Math.sin(p * 97.3 + s * 19.7) * 43758.5453;
      const frac = hash - Math.floor(hash);
      const y = frac * H;
      const h = (3 + ((s * 7) % 18)) * this.dpr;
      const bright = (s + Math.floor(p * 24)) % 2 === 0;
      ctx.fillStyle = bright
        ? `rgba(255, 255, 255, ${(0.28 * env).toFixed(3)})`
        : `rgba(0, 0, 0, ${(0.42 * env).toFixed(3)})`;
      ctx.fillRect(0, y, W, h);
    }

    // 3. White Fox Anime Monochrome Radial Optic-Nerve Focus Streaks around periphery!
    const cx = W * 0.5;
    const cy = H * 0.5;
    const maxR = Math.hypot(cx, cy);
    const rays = 64;
    ctx.save();
    ctx.translate(cx, cy);
    const streakDark = invStrobe > 0.5;
    ctx.strokeStyle = streakDark
      ? `rgba(10, 10, 10, ${(0.46 * env).toFixed(3)})`
      : `rgba(248, 246, 240, ${(0.38 * env).toFixed(3)})`;
    for (let r = 0; r < rays; r++) {
      const ang = (r / rays) * Math.PI * 2 + Math.sin(p * 34.0 + r) * 0.018;
      const innerFrac = 0.24 + ((r * 17) % 19) * 0.016 + (1 - env) * 0.25;
      const r0 = maxR * innerFrac;
      const r1 = maxR * 1.04;
      ctx.lineWidth = (1.0 + (r % 3) * 0.9) * this.dpr;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
      ctx.lineTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
      ctx.stroke();
    }
    ctx.restore();

    // 4. Heavy Peripheral Tunnel-Vision Vignette
    const vig = ctx.createRadialGradient(cx, cy, maxR * 0.22, cx, cy, maxR * 0.98);
    vig.addColorStop(0, "rgba(0, 0, 0, 0)");
    vig.addColorStop(1, `rgba(0, 0, 0, ${(0.72 * env).toFixed(3)})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);
  }

  /**
   * Renders Okabe Rintaro's canonical 8-Tube IN-14 Nixie Divergence Meter in a pitch-black
   * 35mm anime macro darkroom (exposed fiberglass PCB, brass hex standoffs, hookup wires,
   * brushed gunmetal box, mica insulator discs, honeycomb anode mesh & 3D cathode wire stack).
   */
  private _drawAnimeDivergenceMeter(timeSec: number, allLocked: boolean): void {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;

    // 1. Pitch-Black 35mm Anime Darkroom Void
    ctx.fillStyle = "#030202";
    ctx.fillRect(0, 0, W, H);

    // Subtle tense 35mm anime slow push-in (`1.000 -> 1.036`) + ultra-delicate handheld breath
    const pushProgress = Math.min(1, this.meterSpinElapsed / 2.2);
    const camZoom = 1.0 + 0.036 * (1 - Math.pow(1 - pushProgress, 2.0));
    const breathX = Math.sin(timeSec * 2.1) * 0.7 * this.dpr;
    const breathY = Math.cos(timeSec * 1.7) * 0.7 * this.dpr;

    // Isotropic virtual 1460x740 cinema stage centered in viewport
    const fitScale = Math.min(W / 1460, H / 740) * camZoom;

    // Warm atmospheric neon-orange halation cloud in the darkroom air behind the 8 tubes
    const totalFlash = this.tubes.reduce((acc, t) => acc + t.lockFlash, 0) * 0.125;
    const airGlow = ctx.createRadialGradient(
      W * 0.5,
      H * 0.46,
      12 * fitScale,
      W * 0.5,
      H * 0.46,
      690 * fitScale,
    );
    const airAlpha = Math.min(0.36, 0.20 + totalFlash * 0.16);
    airGlow.addColorStop(0, `rgba(255, 86, 12, ${airAlpha.toFixed(3)})`);
    airGlow.addColorStop(0.45, `rgba(145, 30, 4, ${(airAlpha * 0.42).toFixed(3)})`);
    airGlow.addColorStop(1, "rgba(3, 2, 2, 0)");
    ctx.fillStyle = airGlow;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(W * 0.5 + breathX, H * 0.5 + breathY);
    ctx.scale(fitScale, fitScale);

    // Virtual stage metrics: ALL 8 IN-14 tubes share IDENTICAL physical dimensions!
    const tubeW = 128;
    const tubeH = 318;
    const pitchX = 146;
    const startCx = -3.5 * pitchX; // -511 .. +511 (total 8-tube span = 1150)
    const topY = -224;
    const botY = topY + tubeH; // +94

    // ==========================================================================
    // A. Handmade Future-Gadget Double-Deck PCB, Brass Hex Standoffs & Metal Base
    // ==========================================================================
    const pcbW = 1204;
    const pcbLeft = -pcbW * 0.5;
    const upperPcbY = botY + 14; // +108
    const upperPcbH = 11;
    const lowerPcbY = upperPcbY + 42; // +150
    const lowerPcbH = 9;
    const boxY = lowerPcbY + lowerPcbH; // +159
    const boxW = 1232;
    const boxLeft = -boxW * 0.5;
    const boxH = 84;

    // 1. Open Cavity Between Upper & Lower PCB: Hookup Wires & Electrolytic Capacitors!
    ctx.fillStyle = "#080605";
    ctx.fillRect(pcbLeft + 18, upperPcbY + upperPcbH, pcbW - 36, lowerPcbY - (upperPcbY + upperPcbH));

    // Curved insulated hookup wires (crimson, ochre-amber, dark grey) tucked between PCB decks
    const wireSpecs: [number, number, number, string, number][] = [
      [-520, -290, 12, "rgba(176, 38, 22, 0.78)", 3.2],
      [-310, -40, -9, "rgba(204, 134, 34, 0.72)", 2.8],
      [-65, 225, 11, "rgba(42, 46, 50, 0.88)", 3.4],
      [140, 415, -10, "rgba(182, 44, 24, 0.74)", 3.0],
      [295, 535, 10, "rgba(196, 126, 32, 0.68)", 2.6],
    ];
    const gapMidY = (upperPcbY + upperPcbH + lowerPcbY) * 0.5;
    for (const [wx0, wx1, sag, wCol, wThick] of wireSpecs) {
      ctx.strokeStyle = wCol;
      ctx.lineWidth = wThick;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(wx0, gapMidY - sag * 0.35);
      ctx.bezierCurveTo(
        wx0 + (wx1 - wx0) * 0.33,
        gapMidY + sag,
        wx0 + (wx1 - wx0) * 0.66,
        gapMidY - sag,
        wx1,
        gapMidY + sag * 0.3,
      );
      ctx.stroke();
    }

    // Miniature cylindrical HV capacitors & K155ID1 DIP driver chips inside the open PCB gap
    for (let i = 0; i < 8; i++) {
      const cx = startCx + i * pitchX;
      // Dark DIP IC body on lower PCB
      ctx.fillStyle = "#151415";
      ctx.fillRect(cx - 24, lowerPcbY - 11, 48, 11);
      ctx.strokeStyle = "rgba(210, 175, 130, 0.25)";
      ctx.lineWidth = 0.9;
      ctx.strokeRect(cx - 24, lowerPcbY - 11, 48, 11);
      // Silver IC legs
      ctx.fillStyle = "rgba(195, 182, 162, 0.52)";
      for (let leg = -3; leg <= 3; leg++) {
        ctx.fillRect(cx + leg * 6 - 1, lowerPcbY - 3, 2, 4);
      }
      // Protruding brass/kovar solder pin tips under upper socket PCB
      for (let p = -4; p <= 4; p++) {
        ctx.fillStyle = "rgba(218, 170, 106, 0.58)";
        ctx.fillRect(cx + p * 8.5 - 1, upperPcbY + upperPcbH, 2, 5.5);
      }
    }

    // 7 Machined 3-Facet Brass Hex Standoffs (`六角黄铜隔离柱`) bridging Upper & Lower PCBs!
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
      const stGrad = ctx.createLinearGradient(sx - 8, 0, sx + 8, 0);
      stGrad.addColorStop(0, "#4a3319");
      stGrad.addColorStop(0.28, "#c89648");
      stGrad.addColorStop(0.55, "#f0c372");
      stGrad.addColorStop(0.82, "#8c612a");
      stGrad.addColorStop(1, "#33210e");
      ctx.fillStyle = stGrad;
      ctx.fillRect(sx - 7.5, stTop, 15, stH);
      //Facet edge lines of hexagonal brass spacer
      ctx.strokeStyle = "rgba(255, 224, 162, 0.35)";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(sx - 2.6, stTop);
      ctx.lineTo(sx - 2.6, stTop + stH);
      ctx.moveTo(sx + 2.8, stTop);
      ctx.lineTo(sx + 2.8, stTop + stH);
      ctx.stroke();

      // Slotted brass machine screw head on top of Upper PCB
      ctx.fillStyle = stGrad;
      ctx.beginPath();
      ctx.roundRect(sx - 8.5, upperPcbY - 4.5, 17, 5, 1.5);
      ctx.fill();
    }

    // 2. Upper Exposed Dark Fiberglass Printed Circuit Board (`基板`) + Gold Copper Traces
    const pcbGrad = ctx.createLinearGradient(0, upperPcbY, 0, upperPcbY + upperPcbH);
    pcbGrad.addColorStop(0, "#243022");
    pcbGrad.addColorStop(0.4, "#172116");
    pcbGrad.addColorStop(1, "#0d130d");
    ctx.fillStyle = pcbGrad;
    ctx.beginPath();
    ctx.roundRect(pcbLeft, upperPcbY, pcbW, upperPcbH, 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 166, 88, 0.34)";
    ctx.lineWidth = 1;
    ctx.stroke();

    // Fine copper trace bus & axial striped resistors along upper PCB surface
    ctx.strokeStyle = "rgba(222, 156, 78, 0.36)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(pcbLeft + 18, upperPcbY + 3.5);
    ctx.lineTo(pcbLeft + pcbW - 18, upperPcbY + 3.5);
    ctx.stroke();

    for (let r = 0; r < 7; r++) {
      const rx = startCx + (r + 0.5) * pitchX;
      // Axial beige/brown resistor sitting between adjacent tube sockets
      ctx.fillStyle = "#8d6b46";
      ctx.beginPath();
      ctx.roundRect(rx - 9, upperPcbY - 4.2, 18, 4.4, 2);
      ctx.fill();
      ctx.fillStyle = "#c93b24";
      ctx.fillRect(rx - 5, upperPcbY - 4.2, 2.2, 4.4);
      ctx.fillStyle = "#d9a438";
      ctx.fillRect(rx + 2, upperPcbY - 4.2, 2.2, 4.4);
    }

    // 3. Lower PCB + Heavy Brushed Dark Gunmetal / Aluminum Laboratory Chassis Box
    ctx.fillStyle = "#161f15";
    ctx.fillRect(pcbLeft + 4, lowerPcbY, pcbW - 8, lowerPcbH);
    ctx.strokeStyle = "rgba(232, 164, 92, 0.22)";
    ctx.lineWidth = 0.9;
    ctx.strokeRect(pcbLeft + 4, lowerPcbY, pcbW - 8, lowerPcbH);

    const boxGrad = ctx.createLinearGradient(0, boxY, 0, boxY + boxH);
    boxGrad.addColorStop(0, "#272526");
    boxGrad.addColorStop(0.10, "#191819");
    boxGrad.addColorStop(0.75, "#0e0d0e");
    boxGrad.addColorStop(1, "#050405");
    ctx.fillStyle = boxGrad;
    ctx.beginPath();
    ctx.roundRect(boxLeft, boxY, boxW, boxH, 4);
    ctx.fill();

    // Brushed steel horizontal micro-grain lines + chamfered top specular edge
    ctx.strokeStyle = "rgba(255, 198, 142, 0.32)";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(boxLeft + 5, boxY + 1);
    ctx.lineTo(boxLeft + boxW - 5, boxY + 1);
    ctx.stroke();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.03)";
    ctx.lineWidth = 1;
    for (let gy = boxY + 10; gy < boxY + boxH - 8; gy += 6) {
      ctx.beginPath();
      ctx.moveTo(boxLeft + 12, gy);
      ctx.lineTo(boxLeft + boxW - 12, gy);
      ctx.stroke();
    }

    // Recessed industrial hex Allen machine bolts on front gunmetal faceplate
    for (const bx of [boxLeft + 34, boxLeft + 260, -boxLeft - 260, -boxLeft - 34]) {
      const by = boxY + 42;
      ctx.fillStyle = "#090809";
      ctx.beginPath();
      ctx.arc(bx, by, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(215, 178, 140, 0.24)";
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.fillStyle = "#1d1b1c";
      ctx.beginPath();
      ctx.arc(bx, by, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // ==========================================================================
    // B. All 8 Identical Soviet IN-14 Borosilicate Glass Nixie Vacuum Tubes
    // ==========================================================================
    for (let i = 0; i < 8; i++) {
      const tb = this.tubes[i];
      const cx = startCx + i * pitchX;
      const leftX = cx - tubeW * 0.5;
      const rightX = cx + tubeW * 0.5;
      const shimmer = 0.96 + 0.04 * Math.sin(timeSec * 58.0 + i * 2.3);
      const glowStrength = (tb.isDot ? 0.62 : 0.95) * shimmer + tb.lockFlash * 0.55;

      // Neighbor luminescence for realistic glass-to-glass orange side reflections!
      const leftNeighborGlow =
        i > 0 ? (this.tubes[i - 1].isDot ? 0.55 : 0.92) + this.tubes[i - 1].lockFlash * 0.5 : 0;
      const rightNeighborGlow =
        i < 7 ? (this.tubes[i + 1].isDot ? 0.55 : 0.92) + this.tubes[i + 1].lockFlash * 0.5 : 0;

      // 1. Warm Neon-Orange Downlight Reflection Pools on Upper PCB & Gunmetal Chassis Lip
      const pcbRefl = ctx.createRadialGradient(cx, upperPcbY + 2, 4, cx, upperPcbY + 2, 78);
      pcbRefl.addColorStop(0, `rgba(255, 106, 18, ${(0.42 * glowStrength).toFixed(3)})`);
      pcbRefl.addColorStop(1, "rgba(255, 106, 18, 0)");
      ctx.fillStyle = pcbRefl;
      ctx.fillRect(cx - 80, upperPcbY - 10, 160, 26);

      const boxRefl = ctx.createRadialGradient(cx, boxY + 4, 4, cx, boxY + 14, 88);
      boxRefl.addColorStop(0, `rgba(255, 98, 16, ${(0.24 * glowStrength).toFixed(3)})`);
      boxRefl.addColorStop(1, "rgba(255, 98, 16, 0)");
      ctx.fillStyle = boxRefl;
      ctx.fillRect(cx - 90, boxY - 2, 180, 52);

      // 2. Circular Dark Bakelite Socket Collar & Metallic Clamp Ring (`botY - 4 .. upperPcbY`)
      const sockGrad = ctx.createLinearGradient(cx - 52, 0, cx + 52, 0);
      sockGrad.addColorStop(0, "#0b0908");
      sockGrad.addColorStop(0.32, "#261e19");
      sockGrad.addColorStop(0.68, "#1b1411");
      sockGrad.addColorStop(1, "#090706");
      ctx.fillStyle = sockGrad;
      ctx.beginPath();
      ctx.roundRect(cx - tubeW * 0.43, botY - 4, tubeW * 0.86, 19, 3.5);
      ctx.fill();
      ctx.strokeStyle = `rgba(255, 166, 92, ${(0.22 + 0.16 * glowStrength).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.stroke();

      // 3. Top Evacuated Glass Exhaust Pip (`排気チップ` pinched glass nipple at dome apex!)
      ctx.beginPath();
      ctx.moveTo(cx - 10.5, topY + 3);
      ctx.quadraticCurveTo(cx - 4.5, topY - 10, cx - 2.2, topY - 22);
      ctx.quadraticCurveTo(cx, topY - 26, cx + 2.2, topY - 22);
      ctx.quadraticCurveTo(cx + 4.5, topY - 10, cx + 10.5, topY + 3);
      ctx.closePath();
      const pipGrad = ctx.createLinearGradient(cx - 8, topY - 24, cx + 8, topY + 3);
      pipGrad.addColorStop(0, "rgba(255, 232, 206, 0.34)");
      pipGrad.addColorStop(0.5, `rgba(255, 140, 52, ${(0.18 * glowStrength).toFixed(3)})`);
      pipGrad.addColorStop(1, "rgba(20, 12, 10, 0.6)");
      ctx.fillStyle = pipGrad;
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 224, 192, 0.32)";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // 4. Main Cylindrical Borosilicate Glass Envelope
      const domeR = tubeW * 0.5;
      const traceEnvelopePath = (inset: number) => {
        const lx = leftX + inset;
        const rx = rightX - inset;
        const ty = topY + inset;
        const by = botY - 3;
        const r = Math.max(8, domeR - inset);
        ctx.beginPath();
        ctx.moveTo(lx + 3, by);
        ctx.lineTo(lx, by - 12);
        ctx.lineTo(lx, ty + r * 0.80);
        ctx.quadraticCurveTo(lx, ty, cx, ty);
        ctx.quadraticCurveTo(rx, ty, rx, ty + r * 0.80);
        ctx.lineTo(rx, by - 12);
        ctx.lineTo(rx - 3, by);
        ctx.closePath();
      };

      ctx.save();
      traceEnvelopePath(0);

      // Deep vacuum interior + warm neon-argon plasma ionization cloud
      const glowCenterY = tb.isDot ? botY - 58 : topY + tubeH * 0.54;
      const glowCenterX = tb.isDot ? cx + 25 : cx;
      const tubeBg = ctx.createRadialGradient(
        glowCenterX,
        glowCenterY,
        8,
        cx,
        topY + tubeH * 0.54,
        tubeW * 1.05,
      );
      tubeBg.addColorStop(0, `rgba(255, 92, 12, ${(0.31 * glowStrength).toFixed(3)})`);
      tubeBg.addColorStop(0.48, `rgba(148, 30, 4, ${(0.18 * glowStrength).toFixed(3)})`);
      tubeBg.addColorStop(0.82, "rgba(18, 10, 9, 0.90)");
      tubeBg.addColorStop(1, "rgba(7, 5, 5, 0.96)");
      ctx.fillStyle = tubeBg;
      ctx.fill();

      ctx.clip();

      // Subtle violet-blue argon/mercury trace UV ionization fringe near lower cathode feed!
      const argonGrad = ctx.createRadialGradient(
        glowCenterX,
        botY - 38,
        4,
        glowCenterX,
        botY - 38,
        54,
      );
      argonGrad.addColorStop(0, `rgba(128, 96, 255, ${(0.14 * glowStrength).toFixed(3)})`);
      argonGrad.addColorStop(1, "rgba(128, 96, 255, 0)");
      ctx.fillStyle = argonGrad;
      ctx.fillRect(leftX, botY - 94, tubeW, 88);

      // 5. Internal Kovar Pin Leads & Left/Right Vertical Stainless Support Rods
      const micaTopY = topY + 38;
      const micaBotY = botY - 27;

      for (let p = -4; p <= 4; p++) {
        const px = cx + p * 8.4;
        ctx.strokeStyle = `rgba(185, 140, 102, ${(0.22 + 0.14 * glowStrength).toFixed(3)})`;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(px, micaBotY + 2);
        ctx.lineTo(px * 0.998 + (cx - px) * 0.12, botY + 2);
        ctx.stroke();
      }

      for (const side of [-1, 1] as const) {
        const rodX = cx + side * (tubeW * 0.36);
        ctx.strokeStyle = "rgba(56, 44, 38, 0.85)";
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.moveTo(rodX, topY + 28);
        ctx.lineTo(rodX, botY - 6);
        ctx.stroke();

        // Warm orange inner rim glint on steel support rod facing the glowing plasma
        ctx.strokeStyle = `rgba(255, 164, 86, ${(0.36 * glowStrength).toFixed(3)})`;
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(rodX - side * 1.1, topY + 30);
        ctx.lineTo(rodX - side * 1.1, botY - 12);
        ctx.stroke();
      }

      // 6. Internal Hexagonal Honeycomb Anode Wire Cage (`六角メッシュ陽極`)
      const cageX = leftX + 12;
      const cageY = micaTopY;
      const cageW = tubeW - 24;
      const cageH = micaBotY - micaTopY;
      if (this.meshPattern) {
        ctx.fillStyle = this.meshPattern;
        ctx.fillRect(cageX, cageY, cageW, cageH);
      }
      ctx.strokeStyle = "rgba(120, 86, 64, 0.28)";
      ctx.lineWidth = 1;
      ctx.strokeRect(cageX, cageY, cageW, cageH);

      // Top & Bottom Perforated Ceramic / Mica Insulator Discs (`マイカ絶縁板`)
      ctx.fillStyle = `rgba(225, 206, 188, ${(0.18 + 0.12 * glowStrength).toFixed(3)})`;
      ctx.strokeStyle = `rgba(255, 188, 132, ${(0.30 + 0.18 * glowStrength).toFixed(3)})`;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(cx, micaTopY, tubeW * 0.39, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = `rgba(235, 192, 152, ${(0.20 + 0.18 * glowStrength).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(cx, micaBotY, tubeW * 0.40, 5.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 7. 3D Cathode Wire Stack (Back Unlit Wires -> Active Neon-Orange Plasma -> Front Occluding Wires!)
      const glyphW = 84;
      const glyphH = 196;
      const glyphX = cx - glyphW * 0.5;
      const glyphY = micaTopY + 14;

      // Back unlit metallic wire stack (rendered inside ALL 8 tubes—including behind the '.' in tube #2!)
      for (let bi = 0; bi < BACK_CATHODE_STACK.length; bi++) {
        const bChar = BACK_CATHODE_STACK[bi];
        if (!tb.isDot && bChar === tb.currentChar) continue;
        const ox = ((bi % 3) - 1) * 1.1;
        const oy = ((bi % 2) - 0.5) * 1.1;
        this._strokeGlyph(
          ctx,
          bChar,
          glyphX + ox,
          glyphY + oy,
          glyphW,
          glyphH,
          2.0,
          "rgba(74, 52, 40, 0.24)",
          0,
          "transparent",
        );
      }

      if (!tb.isDot) {
        // 24fps Anime Shutter Persistence Trails (overlapping glowing ghost digits during rapid spin!)
        if (tb.trail2Alpha > 0.02 && tb.trail2Char !== tb.currentChar) {
          this._renderGlowingCathodeDigit(
            ctx,
            tb.trail2Char,
            glyphX,
            glyphY,
            glyphW,
            glyphH,
            tb.trail2Alpha * 0.36,
          );
        }
        if (tb.trail1Alpha > 0.02 && tb.trail1Char !== tb.currentChar) {
          this._renderGlowingCathodeDigit(
            ctx,
            tb.trail1Char,
            glyphX,
            glyphY,
            glyphW,
            glyphH,
            tb.trail1Alpha * 0.56,
          );
        }

        // Primary Active IN-14 Neon-Orange Cathode Filament
        const activeInt = (0.95 + 0.05 * shimmer) * (1 + tb.lockFlash * 0.62);
        this._renderGlowingCathodeDigit(
          ctx,
          tb.currentChar,
          glyphX,
          glyphY,
          glyphW,
          glyphH,
          activeInt,
        );

        // Front-Stack Unlit Cathode Wire Silhouettes crossing IN FRONT OF the glowing orange plasma!
        for (let fi = 0; fi < FRONT_CATHODE_STACK.length; fi++) {
          const fChar = FRONT_CATHODE_STACK[fi];
          if (fChar === tb.currentChar) continue;
          const ox = (fi - 1) * 0.9;
          this._strokeGlyph(
            ctx,
            fChar,
            glyphX + ox,
            glyphY,
            glyphW,
            glyphH,
            1.25,
            "rgba(24, 12, 8, 0.44)",
            0,
            "transparent",
          );
          this._strokeGlyph(
            ctx,
            fChar,
            glyphX + ox + 0.6,
            glyphY,
            glyphW,
            glyphH,
            0.65,
            `rgba(255, 168, 96, ${(0.18 * glowStrength).toFixed(3)})`,
            0,
            "transparent",
          );
        }
      } else {
        // Tube #2 (`i === 1`): Full-Size IN-14 Tube with Unlit Front Wires + Blazing Right-Hand Decimal Cathode!
        for (let fi = 0; fi < FRONT_CATHODE_STACK.length; fi++) {
          this._strokeGlyph(
            ctx,
            FRONT_CATHODE_STACK[fi],
            glyphX + (fi - 1) * 0.9,
            glyphY,
            glyphW,
            glyphH,
            1.4,
            "rgba(66, 46, 36, 0.22)",
            0,
            "transparent",
          );
        }

        const dotX = cx + 25;
        const dotY = glyphY + glyphH * 0.89;
        const dotPulse = 0.94 + 0.06 * Math.sin(timeSec * 9.5);

        // Vertical cathode support stem feeding the right-hand decimal bead
        ctx.strokeStyle = "rgba(110, 74, 52, 0.52)";
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(dotX, micaBotY);
        ctx.lineTo(dotX, dotY + 6);
        ctx.stroke();

        for (const [rad, col, blur, shCol] of [
          [26, `rgba(214, 34, 0, ${(0.34 * dotPulse).toFixed(3)})`, 32, "#d82200"],
          [14, `rgba(255, 108, 12, ${(0.82 * dotPulse).toFixed(3)})`, 18, "#ff6c0c"],
          [7.5, `rgba(255, 186, 74, ${(0.94 * dotPulse).toFixed(3)})`, 8, "#ffb444"],
          [4.2, "rgba(255, 248, 224, 0.99)", 3, "#fff4d2"],
        ] as const) {
          ctx.save();
          ctx.shadowColor = shCol;
          ctx.shadowBlur = blur;
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(dotX, dotY, rad, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // 8. Lock-In High-Voltage Ignition Flash inside Vacuum Envelope
      if (tb.lockFlash > 0.01) {
        const flashGrad = ctx.createRadialGradient(
          glowCenterX,
          glowCenterY,
          8,
          cx,
          glowCenterY,
          tubeW * 0.85,
        );
        flashGrad.addColorStop(0, `rgba(255, 232, 186, ${(tb.lockFlash * 0.44).toFixed(3)})`);
        flashGrad.addColorStop(0.6, `rgba(255, 126, 24, ${(tb.lockFlash * 0.24).toFixed(3)})`);
        flashGrad.addColorStop(1, "rgba(255, 90, 10, 0)");
        ctx.fillStyle = flashGrad;
        ctx.fillRect(leftX, topY, tubeW, tubeH);
      }

      // 9. Tube-to-Tube Neighbor Orange Glass Reflections + Curved Borosilicate Specular Streaks!
      if (leftNeighborGlow > 0.05) {
        const nLeft = ctx.createLinearGradient(leftX, 0, leftX + 20, 0);
        nLeft.addColorStop(0, `rgba(255, 112, 22, ${(0.22 * leftNeighborGlow).toFixed(3)})`);
        nLeft.addColorStop(1, "rgba(255, 112, 22, 0)");
        ctx.fillStyle = nLeft;
        ctx.fillRect(leftX, topY + 26, 20, tubeH - 42);
      }
      if (rightNeighborGlow > 0.05) {
        const nRight = ctx.createLinearGradient(rightX - 20, 0, rightX, 0);
        nRight.addColorStop(0, "rgba(255, 112, 22, 0)");
        nRight.addColorStop(1, `rgba(255, 112, 22, ${(0.22 * rightNeighborGlow).toFixed(3)})`);
        ctx.fillStyle = nRight;
        ctx.fillRect(rightX - 20, topY + 26, 20, tubeH - 42);
      }

      // Crisp left cylindrical cold-glass reflection band
      const specL = ctx.createLinearGradient(leftX + 5, 0, leftX + 26, 0);
      specL.addColorStop(0, "rgba(255, 240, 224, 0)");
      specL.addColorStop(0.36, "rgba(255, 246, 235, 0.24)");
      specL.addColorStop(0.62, "rgba(255, 232, 208, 0.08)");
      specL.addColorStop(1, "rgba(255, 240, 224, 0)");
      ctx.fillStyle = specL;
      ctx.fillRect(leftX + 5, topY + 22, 21, tubeH - 38);

      // Secondary right glass wall rim reflection
      const specR = ctx.createLinearGradient(rightX - 18, 0, rightX - 3, 0);
      specR.addColorStop(0, "rgba(255, 220, 185, 0)");
      specR.addColorStop(0.68, "rgba(255, 228, 198, 0.16)");
      specR.addColorStop(1, "rgba(255, 220, 185, 0)");
      ctx.fillStyle = specR;
      ctx.fillRect(rightX - 18, topY + 26, 15, tubeH - 42);

      // Curved glass dome shoulder highlight arc
      ctx.strokeStyle = "rgba(255, 244, 230, 0.28)";
      ctx.lineWidth = 2.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(cx, topY + domeR * 0.88, domeR - 10, Math.PI * 1.12, Math.PI * 1.44);
      ctx.stroke();

      ctx.restore();

      // Double-wall borosilicate outer & inner glass refraction contour
      traceEnvelopePath(0);
      ctx.strokeStyle =
        tb.lockFlash > 0.08
          ? `rgba(255, 212, 156, ${(0.36 + tb.lockFlash * 0.44).toFixed(3)})`
          : "rgba(255, 214, 182, 0.24)";
      ctx.lineWidth = 1.6;
      ctx.stroke();

      traceEnvelopePath(3.2);
      ctx.strokeStyle = `rgba(255, 150, 72, ${(0.10 * glowStrength).toFixed(3)})`;
      ctx.lineWidth = 0.9;
      ctx.stroke();

      // White Fox Anime Photography (`撮影` Diffusion Filter) Outer Optical Halation Bloom
      // Bleeds warm orange neon glow softly past the glass wall into inter-tube darkness!
      const halX = tb.isDot ? cx + 25 : cx;
      const halY = tb.isDot ? botY - 58 : topY + tubeH * 0.53;
      const halR = tb.isDot ? 68 : 112;
      const outerBloom = ctx.createRadialGradient(halX, halY, 8, halX, halY, halR);
      const bloomA = (tb.isDot ? 0.13 : 0.19) * glowStrength;
      outerBloom.addColorStop(0, `rgba(255, 118, 22, ${bloomA.toFixed(3)})`);
      outerBloom.addColorStop(0.45, `rgba(232, 56, 4, ${(bloomA * 0.45).toFixed(3)})`);
      outerBloom.addColorStop(1, "rgba(210, 32, 0, 0)");
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      ctx.fillStyle = outerBloom;
      ctx.fillRect(halX - halR, halY - halR, halR * 2, halR * 2);
      ctx.restore();
    }

    ctx.restore();

    // ==========================================================================
    // C. Fine 1:1 35mm Silver-Halide Anime Film Grain & Anamorphic Vignette
    // ==========================================================================
    if (this.staticPattern) {
      ctx.save();
      ctx.globalAlpha = allLocked ? 0.024 : 0.034;
      ctx.globalCompositeOperation = "screen";
      ctx.translate(-this.noiseOffsetX, -this.noiseOffsetY);
      ctx.fillStyle = this.staticPattern;
      ctx.fillRect(0, 0, W + 256, H + 144);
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
    outerVig.addColorStop(1, "rgba(0, 0, 0, 0.68)");
    ctx.fillStyle = outerVig;
    ctx.fillRect(0, 0, W, H);
  }

  private _renderGlowingCathodeDigit(
    ctx: CanvasRenderingContext2D,
    ch: string,
    x: number,
    y: number,
    w: number,
    h: number,
    intensity: number,
  ): void {
    const a = Math.min(1.65, Math.max(0, intensity));
    // Pass 1: Wide crimson-red neon gas ionization cloud
    this._strokeGlyph(
      ctx,
      ch,
      x,
      y,
      w,
      h,
      20.0,
      `rgba(216, 32, 2, ${(0.27 * a).toFixed(3)})`,
      34,
      "#d82000",
    );
    // Pass 2: Saturated Steins;Gate fiery neon-orange plasma sheath
    this._strokeGlyph(
      ctx,
      ch,
      x,
      y,
      w,
      h,
      10.2,
      `rgba(255, 108, 12, ${(0.76 * Math.min(1.2, a)).toFixed(3)})`,
      18,
      "#ff6a08",
    );
    // Pass 3: Bright amber-gold inner plasma envelope
    this._strokeGlyph(
      ctx,
      ch,
      x,
      y,
      w,
      h,
      5.0,
      `rgba(255, 188, 76, ${(0.88 * Math.min(1.15, a)).toFixed(3)})`,
      8,
      "#ffb848",
    );
    // Pass 4: Incandescent white-hot cathode filament core
    this._strokeGlyph(
      ctx,
      ch,
      x,
      y,
      w,
      h,
      2.3,
      `rgba(255, 248, 224, ${Math.min(1, 0.96 * a).toFixed(3)})`,
      3,
      "#fff2cc",
    );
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
