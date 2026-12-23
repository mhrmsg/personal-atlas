/**
 * Steins;Gate Worldline Divergence Meter (8-Tube IN-14 Nixie) & Reading Steiner Engine
 * ------------------------------------------------------------------------------------
 * High-DPI Canvas-2D vacuum-tube cathode renderer + synthesized WebAudio relay/Steiner
 * foley + monochrome negative spacetime snap transition into the live 3D canvas.
 */

import "./worldline-loader.css";

export interface WorldlinePreset {
  divergence: string; // Must be 8 chars with decimal at index 1, e.g. "1.048596" or "0.571024"
  attractorCode: string;
  statusZh: string;
  statusEn?: string;
}

export interface WorldlineLoaderOptions {
  host?: HTMLElement;
  targetDivergence: string; // e.g. "1.048596" or "0.571024"
  initialDivergence?: string; // e.g. "0.337187"
  attractorLabel: string; // e.g. "ATTRACTOR FIELD α // OLD WORLD"
  statusText: string;
  minSpinMs?: number; // Minimum dramatic Nixie spin duration before full lock (default 1450ms)
  enableSound?: boolean; // Play WebAudio Nixie relay clicks & Reading Steiner warp if unlocked
  onComplete?: () => void;
}

// Vector stroke paths for authentic 1970s Soviet IN-14 curved wire cathode numerals (normalized 0..1 box)
// Notice classic IN-14 traits: curved top-loop '3', open-neck '4', rounded '6'/'9', slender tall aspect!
const NIXIE_GLYPHS: Record<string, [number, number][][]> = {
  "0": [
    [
      [0.5, 0.08],
      [0.74, 0.14],
      [0.82, 0.34],
      [0.82, 0.66],
      [0.74, 0.86],
      [0.5, 0.92],
      [0.26, 0.86],
      [0.18, 0.66],
      [0.18, 0.34],
      [0.26, 0.14],
      [0.5, 0.08],
    ],
  ],
  "1": [
    [
      [0.33, 0.24],
      [0.53, 0.08],
      [0.53, 0.92],
    ],
  ],
  "2": [
    [
      [0.21, 0.26],
      [0.32, 0.11],
      [0.52, 0.08],
      [0.72, 0.13],
      [0.8, 0.27],
      [0.74, 0.44],
      [0.52, 0.62],
      [0.22, 0.86],
      [0.19, 0.92],
      [0.82, 0.92],
    ],
  ],
  "3": [
    [
      [0.22, 0.18],
      [0.36, 0.09],
      [0.56, 0.08],
      [0.74, 0.15],
      [0.78, 0.29],
      [0.68, 0.43],
      [0.44, 0.48],
    ],
    [
      [0.48, 0.48],
      [0.72, 0.53],
      [0.82, 0.68],
      [0.75, 0.85],
      [0.54, 0.92],
      [0.31, 0.9],
      [0.19, 0.8],
    ],
  ],
  "4": [
    [
      [0.67, 0.92],
      [0.67, 0.08],
      [0.17, 0.65],
      [0.84, 0.65],
    ],
  ],
  "5": [
    [
      [0.77, 0.1],
      [0.27, 0.1],
      [0.22, 0.46],
      [0.48, 0.42],
      [0.72, 0.48],
      [0.81, 0.65],
      [0.74, 0.84],
      [0.52, 0.92],
      [0.28, 0.89],
      [0.19, 0.79],
    ],
  ],
  "6": [
    [
      [0.71, 0.14],
      [0.54, 0.08],
      [0.33, 0.14],
      [0.21, 0.34],
      [0.19, 0.66],
      [0.27, 0.85],
      [0.5, 0.92],
      [0.73, 0.85],
      [0.81, 0.68],
      [0.73, 0.51],
      [0.5, 0.45],
      [0.26, 0.52],
      [0.2, 0.65],
    ],
  ],
  "7": [
    [
      [0.19, 0.1],
      [0.81, 0.1],
      [0.62, 0.44],
      [0.46, 0.72],
      [0.41, 0.92],
    ],
  ],
  "8": [
    [
      [0.5, 0.47],
      [0.3, 0.4],
      [0.23, 0.26],
      [0.32, 0.12],
      [0.5, 0.08],
      [0.68, 0.12],
      [0.77, 0.26],
      [0.7, 0.4],
      [0.5, 0.47],
      [0.27, 0.56],
      [0.18, 0.71],
      [0.27, 0.86],
      [0.5, 0.92],
      [0.73, 0.86],
      [0.82, 0.71],
      [0.73, 0.56],
      [0.5, 0.47],
    ],
  ],
  "9": [
    [
      [0.8, 0.36],
      [0.73, 0.5],
      [0.5, 0.56],
      [0.27, 0.49],
      [0.19, 0.32],
      [0.28, 0.15],
      [0.5, 0.08],
      [0.72, 0.15],
      [0.81, 0.35],
      [0.78, 0.66],
      [0.66, 0.86],
      [0.46, 0.92],
      [0.27, 0.88],
    ],
  ],
};

const GHOST_STACK_ORDER = ["8", "0", "3", "6", "9", "2", "5", "4", "7", "1"];

class WorldlineAudioFoley {
  private ctx: AudioContext | null = null;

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

  unlockFromGesture(): void {
    this._getCtx(true);
  }

  playNixieSpinTick(allowCreate = false): void {
    const ctx = this._getCtx(allowCreate);
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(1450 + Math.random() * 420, now);
    osc.frequency.exponentialRampToValueAtTime(380, now + 0.016);
    gain.gain.setValueAtTime(0.018, now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.018);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.02);
  }

  playTubeLockClack(tubeIdx: number, allowCreate = false): void {
    const ctx = this._getCtx(allowCreate);
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    const pitch = 520 + tubeIdx * 68;
    osc.frequency.setValueAtTime(pitch * 1.6, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.72, now + 0.055);
    gain.gain.setValueAtTime(0.052, now);
    gain.gain.exponentialRampToValueAtTime(0.0006, now + 0.065);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  playReadingSteinerSnap(allowCreate = false): void {
    const ctx = this._getCtx(allowCreate);
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Canonical Reading Steiner sub-bass heartbeat / spacetime warp drop
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(148, now);
    sub.frequency.exponentialRampToValueAtTime(36, now + 0.34);
    subGain.gain.setValueAtTime(0.16, now);
    subGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.38);
    sub.connect(subGain);
    subGain.connect(ctx.destination);
    sub.start(now);
    sub.stop(now + 0.4);

    // 2. High crystalline glass-tube harmonic resonance
    for (const [f, d] of [
      [1318.5, 0.0],
      [1975.5, 0.045],
      [2637.0, 0.09],
    ] as const) {
      const bell = ctx.createOscillator();
      const bGain = ctx.createGain();
      bell.type = "sine";
      bell.frequency.setValueAtTime(f, now + d);
      bGain.gain.setValueAtTime(0.001, now + d);
      bGain.gain.linearRampToValueAtTime(0.036, now + d + 0.012);
      bGain.gain.exponentialRampToValueAtTime(0.0006, now + d + 0.36);
      bell.connect(bGain);
      bGain.connect(ctx.destination);
      bell.start(now + d);
      bell.stop(now + d + 0.38);
    }
  }
}

const sharedWorldlineAudio = new WorldlineAudioFoley();

interface TubeState {
  isDot: boolean;
  targetChar: string;
  currentChar: string;
  prevChar: string;
  afterglow: number;
  locked: boolean;
  lockFlash: number;
  spinAccum: number;
  spinPeriod: number;
}

export class WorldlineDivergenceLoader {
  private root: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private pctEl: HTMLElement;
  private statusEl: HTMLElement;
  private attractorEl: HTMLElement;
  private stageEl: HTMLElement;
  private invertEl: HTMLElement;
  private slicesEl: HTMLElement;
  private ringEl: HTMLElement;

  private tubes: TubeState[] = [];
  private loadProgress = 0.08;
  private assetReady = false;
  private minSpinMs: number;
  private startTime = performance.now();
  private lastFrameTime = performance.now();
  private phase: "spinning" | "steiner" | "done" = "spinning";
  private steinerElapsed = 0;
  private allLockedHold = 0;
  private rafId = 0;
  private disposed = false;
  private reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private fromUserGesture = false;
  private onComplete?: () => void;
  private tickSoundAccum = 0;
  private meshPattern: CanvasPattern | null = null;

  constructor(opts: WorldlineLoaderOptions) {
    this.minSpinMs = this.reducedMotion ? 320 : (opts.minSpinMs ?? 1420);
    this.onComplete = opts.onComplete;

    const host = opts.host ?? document.body;
    this.root = document.createElement("div");
    this.root.className = "wl-overlay";
    this.root.dataset.phase = "spinning";
    this.root.setAttribute("role", "status");
    this.root.setAttribute("aria-live", "polite");

    this.root.innerHTML = `
      <div class="wl-chamber" aria-hidden="true"></div>
      <div class="wl-stage">
        <div class="wl-top-meta">
          <span class="wl-kicker"><i class="wl-pip" aria-hidden="true"></i><span class="wl-attractor"></span></span>
          <span class="wl-pct-wrap"><span class="wl-pct">08</span><span>%</span></span>
        </div>
        <canvas class="wl-meter-canvas" width="1480" height="500" aria-hidden="true"></canvas>
        <div class="wl-bottom-meta">
          <span class="wl-status-text"></span>
          <span class="wl-skip-hint" role="button" tabindex="0">跳过跳变 · ESC</span>
        </div>
      </div>
      <div class="wl-steiner-fx" aria-hidden="true">
        <div class="wl-steiner-invert"></div>
        <div class="wl-steiner-slices"></div>
        <div class="wl-steiner-ring"></div>
      </div>
    `;

    host.appendChild(this.root);

    this.canvas = this.root.querySelector<HTMLCanvasElement>(".wl-meter-canvas")!;
    this.ctx = this.canvas.getContext("2d")!;
    this.pctEl = this.root.querySelector<HTMLElement>(".wl-pct")!;
    this.statusEl = this.root.querySelector<HTMLElement>(".wl-status-text")!;
    this.attractorEl = this.root.querySelector<HTMLElement>(".wl-attractor")!;
    this.stageEl = this.root.querySelector<HTMLElement>(".wl-stage")!;
    this.invertEl = this.root.querySelector<HTMLElement>(".wl-steiner-invert")!;
    this.slicesEl = this.root.querySelector<HTMLElement>(".wl-steiner-slices")!;
    this.ringEl = this.root.querySelector<HTMLElement>(".wl-steiner-ring")!;

    this.attractorEl.textContent = opts.attractorLabel;
    this.statusEl.textContent = opts.statusText;

    this._buildAnodeMeshPattern();
    this._initTubes(opts.targetDivergence, opts.initialDivergence ?? "0.571024");

    const skipBtn = this.root.querySelector<HTMLElement>(".wl-skip-hint");
    skipBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      this.skipToWorld();
    });
    this.root.addEventListener("pointerdown", () => {
      sharedWorldlineAudio.unlockFromGesture();
      if (this.assetReady && performance.now() - this.startTime > 360) {
        this.skipToWorld();
      }
    });
    window.addEventListener("keydown", this._onKeyDown);

    this.rafId = requestAnimationFrame(this._tick);
  }

  private _onKeyDown = (e: KeyboardEvent): void => {
    if (this.phase === "done" || this.root.hidden) return;
    if (e.key === "Escape") {
      this.skipToWorld();
    }
  };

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
      this.tubes.push({
        isDot,
        targetChar: target[i],
        currentChar: isDot ? "." : init[i],
        prevChar: isDot ? "." : init[i],
        afterglow: 0,
        locked: isDot,
        lockFlash: isDot ? 0.5 : 0,
        spinAccum: 0,
        spinPeriod: 0.026 + (i % 4) * 0.006,
      });
    }
  }

  private _buildAnodeMeshPattern(): void {
    const pCan = document.createElement("canvas");
    pCan.width = 16;
    pCan.height = 14;
    const pCtx = pCan.getContext("2d")!;
    pCtx.strokeStyle = "rgba(255, 192, 132, 0.085)";
    pCtx.lineWidth = 0.8;
    pCtx.beginPath();
    pCtx.moveTo(4, 0);
    pCtx.lineTo(12, 0);
    pCtx.lineTo(16, 7);
    pCtx.lineTo(12, 14);
    pCtx.lineTo(4, 14);
    pCtx.lineTo(0, 7);
    pCtx.closePath();
    pCtx.stroke();
    this.meshPattern = this.ctx.createPattern(pCan, "repeat");
  }

  setProgress(fraction01: number, statusText?: string): void {
    this.loadProgress = Math.max(this.loadProgress, Math.max(0, Math.min(1, fraction01)));
    if (statusText && this.phase === "spinning") {
      this.statusEl.textContent = statusText;
    }
  }

  markReady(finalStatusText?: string): void {
    this.assetReady = true;
    this.loadProgress = 1.0;
    if (finalStatusText && this.phase === "spinning") {
      this.statusEl.textContent = finalStatusText;
    }
  }

  /** Replay a live Steins;Gate Worldline Shift on demand (e.g. clicking "世界线变动" in topbar!) */
  replayShift(preset: WorldlinePreset): void {
    if (this.disposed) return;
    this.fromUserGesture = true;
    sharedWorldlineAudio.unlockFromGesture();

    const prevTarget = this.tubes.map((t) => t.targetChar).join("") || "0.571024";
    this._initTubes(preset.divergence, prevTarget);
    this.attractorEl.textContent = preset.attractorCode;
    this.statusEl.textContent = preset.statusZh;
    this.loadProgress = 1.0;
    this.assetReady = true;
    this.minSpinMs = this.reducedMotion ? 320 : 1280;
    this.startTime = performance.now();
    this.lastFrameTime = this.startTime;
    this.phase = "spinning";
    this.steinerElapsed = 0;
    this.allLockedHold = 0;

    this.root.hidden = false;
    this.root.dataset.phase = "spinning";
    cancelAnimationFrame(this.rafId);
    this.rafId = requestAnimationFrame(this._tick);
  }

  skipToWorld(): void {
    if (this.phase === "done") return;
    for (const tb of this.tubes) {
      tb.locked = true;
      tb.currentChar = tb.targetChar;
      tb.lockFlash = 0;
    }
    if (!this.reducedMotion && this.phase === "spinning") {
      this._enterReadingSteiner();
    } else {
      this.dismissImmediate();
    }
  }

  dismissImmediate(): void {
    this.phase = "done";
    this.root.dataset.phase = "done";
    this.root.hidden = true;
    cancelAnimationFrame(this.rafId);
    this.onComplete?.();
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener("keydown", this._onKeyDown);
    this.root.remove();
  }

  private _enterReadingSteiner(): void {
    this.phase = "steiner";
    this.steinerElapsed = 0;
    this.root.dataset.phase = "steiner";
    sharedWorldlineAudio.playReadingSteinerSnap(this.fromUserGesture);
  }

  private _tick = (now: number): void => {
    if (this.disposed || this.phase === "done") return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) * 0.001));
    this.lastFrameTime = now;

    if (this.phase === "spinning") {
      const elapsed = now - this.startTime;
      const timeFrac = Math.min(1, elapsed / Math.max(180, this.minSpinMs));
      // Couple displayed divergence convergence to BOTH real asset progress AND minimum dramatic Nixie spin!
      const effectiveFrac = this.assetReady
        ? timeFrac
        : Math.min(this.loadProgress * 0.94, timeFrac * 0.94);

      const pctInt = Math.max(6, Math.min(100, Math.round(effectiveFrac * 100)));
      this.pctEl.textContent = pctInt < 10 ? `0${pctInt}` : String(pctInt);

      // Lock the 7 digit tubes sequentially left-to-right as effectiveFrac climbs from 0.18 -> 0.96!
      const digitTubeIndices = [0, 2, 3, 4, 5, 6, 7];
      let allLocked = true;

      for (let rank = 0; rank < digitTubeIndices.length; rank++) {
        const ti = digitTubeIndices[rank];
        const tb = this.tubes[ti];
        const lockThreshold = 0.18 + (rank / digitTubeIndices.length) * 0.78;

        if (!tb.locked && effectiveFrac >= lockThreshold) {
          tb.locked = true;
          tb.prevChar = tb.currentChar;
          tb.currentChar = tb.targetChar;
          tb.afterglow = 0.45;
          tb.lockFlash = 1.0;
          sharedWorldlineAudio.playTubeLockClack(rank, this.fromUserGesture);
        }

        if (!tb.locked) {
          allLocked = false;
          tb.spinAccum += dt;
          if (tb.spinAccum >= tb.spinPeriod) {
            tb.spinAccum %= tb.spinPeriod;
            tb.prevChar = tb.currentChar;
            const nextDigit = String((Number(tb.currentChar || "0") + 3 + (ti % 3)) % 10);
            tb.currentChar = nextDigit;
            tb.afterglow = 0.62;
          }
        }

        tb.afterglow = Math.max(0, tb.afterglow - dt * 9.5);
        tb.lockFlash = Math.max(0, tb.lockFlash - dt * 3.4);
      }

      this.tickSoundAccum += dt;
      if (!allLocked && this.tickSoundAccum >= 0.055) {
        this.tickSoundAccum = 0;
        sharedWorldlineAudio.playNixieSpinTick(this.fromUserGesture);
      }

      this._drawNixieMeter(now * 0.001, allLocked);

      if (allLocked && this.assetReady) {
        this.allLockedHold += dt;
        // Brief 150ms hold on the locked glowing worldline number (`1.048596` / `0.571024`) before Reading Steiner snaps!
        if (this.allLockedHold >= 0.15) {
          if (this.reducedMotion) {
            this.dismissImmediate();
            return;
          }
          this._enterReadingSteiner();
        }
      }
    } else if (this.phase === "steiner") {
      this.steinerElapsed += dt;
      const dur = 0.44;
      const p = Math.min(1, this.steinerElapsed / dur);

      // Authentic Steins;Gate double-pulse monochrome inversion + horizontal shear + expanding ring!
      const pulse1 = Math.exp(-Math.pow((p - 0.12) / 0.11, 2));
      const pulse2 = Math.exp(-Math.pow((p - 0.42) / 0.10, 2)) * 0.62;
      const invAlpha = Math.min(1, pulse1 + pulse2) * (1 - p * 0.35);

      this.invertEl.style.opacity = invAlpha.toFixed(3);
      this.slicesEl.style.opacity = (invAlpha * 0.88).toFixed(3);
      const jitterX = (Math.sin(p * 78.0) * 9.0 * (1 - p)).toFixed(1);
      this.slicesEl.style.transform = `translateX(${jitterX}px)`;

      const ringScale = 0.22 + Math.pow(p, 0.62) * 2.45;
      const ringAlpha = Math.sin(Math.min(1, p * 1.15) * Math.PI) * 0.85 * (1 - p * 0.5);
      this.ringEl.style.opacity = Math.max(0, ringAlpha).toFixed(3);
      this.ringEl.style.transform = `translate(-50%, -50%) scale(${ringScale.toFixed(3)})`;

      if (p >= 1) {
        this.phase = "done";
        this.root.dataset.phase = "done";
        const completeCb = this.onComplete;
        window.setTimeout(() => {
          if (!this.disposed && this.phase === "done") {
            this.root.hidden = true;
          }
        }, 180);
        completeCb?.();
        return;
      }
    }

    this.rafId = requestAnimationFrame(this._tick);
  };

  private _drawNixieMeter(timeSec: number, allLocked: boolean): void {
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    ctx.clearRect(0, 0, W, H);

    // 1. Brushed Dark Brass & Bakelite Future-Gadget Plinth (`FG-204 // VER 2.31`)
    const baseX = 76;
    const baseY = 382;
    const baseW = W - 152;
    const baseH = 74;

    const brassGrad = ctx.createLinearGradient(0, baseY, 0, baseY + baseH);
    brassGrad.addColorStop(0, "#2b221a");
    brassGrad.addColorStop(0.14, "#1b1510");
    brassGrad.addColorStop(0.86, "#110d0a");
    brassGrad.addColorStop(1, "#090705");

    ctx.fillStyle = brassGrad;
    ctx.beginPath();
    ctx.roundRect(baseX, baseY, baseW, baseH, 6);
    ctx.fill();

    ctx.strokeStyle = "rgba(255, 178, 102, 0.28)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Top specular chamfer line along brass chassis
    ctx.strokeStyle = "rgba(255, 212, 158, 0.34)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(baseX + 8, baseY + 1.5);
    ctx.lineTo(baseX + baseW - 8, baseY + 1.5);
    ctx.stroke();

    // Etched technical brass plate markings
    ctx.fillStyle = "rgba(238, 192, 140, 0.56)";
    ctx.font = `500 18px "Cascadia Mono", "Fira Code", monospace`;
    ctx.textAlign = "left";
    ctx.fillText("DIVERGENCE METER // FG-204 VER.2.31", baseX + 26, baseY + 43);

    const readoutStr = this.tubes.map((t) => t.currentChar).join("");
    ctx.textAlign = "right";
    ctx.fillStyle = allLocked ? "rgba(255, 196, 122, 0.92)" : "rgba(238, 192, 140, 0.48)";
    ctx.fillText(
      allLocked ? `LOCKED [ ${readoutStr}% ]` : `SHIFTING [ ${readoutStr}% ]`,
      baseX + baseW - 26,
      baseY + 43,
    );

    // 2. Render All 8 Individual IN-14 Borosilicate Glass Nixie Vacuum Tubes
    const tubeSpanW = W - 216;
    const stepX = tubeSpanW / 8;
    const startCenterX = 108 + stepX * 0.5;

    for (let i = 0; i < 8; i++) {
      const tb = this.tubes[i];
      const cx = startCenterX + i * stepX;
      const tubeW = tb.isDot ? 112 : 134;
      const tubeH = 312;
      const topY = 66;
      const botY = topY + tubeH;
      const leftX = cx - tubeW * 0.5;

      // Ambient orange plasma table reflection on brass top below each tube
      const glowStrength = (tb.isDot ? 0.65 : 0.88) + tb.lockFlash * 0.45;
      const reflGrad = ctx.createRadialGradient(cx, baseY + 4, 4, cx, baseY + 4, 78);
      reflGrad.addColorStop(0, `rgba(255, 118, 24, ${(0.34 * glowStrength).toFixed(3)})`);
      reflGrad.addColorStop(1, "rgba(255, 118, 24, 0)");
      ctx.fillStyle = reflGrad;
      ctx.fillRect(cx - 82, baseY - 12, 164, 34);

      // Ceramic socket collar & brass contact pins entering the chassis
      ctx.fillStyle = "#18130f";
      ctx.beginPath();
      ctx.roundRect(cx - tubeW * 0.42, botY - 14, tubeW * 0.84, 18, 3);
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 182, 112, 0.24)";
      ctx.lineWidth = 1;
      ctx.stroke();

      for (let p = -2; p <= 2; p++) {
        ctx.fillStyle = "rgba(218, 168, 102, 0.62)";
        ctx.fillRect(cx + p * 14 - 1.5, botY + 2, 3, 7);
      }

      // Evacuated glass exhaust tip (pip) at the apex of the vacuum dome
      ctx.beginPath();
      ctx.moveTo(cx - 9, topY + 4);
      ctx.quadraticCurveTo(cx, topY - 19, cx + 9, topY + 4);
      ctx.fillStyle = "rgba(255, 224, 192, 0.12)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 226, 196, 0.26)";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Main Borosilicate Glass Envelope Path
      ctx.save();
      ctx.beginPath();
      const domeR = tubeW * 0.5;
      ctx.moveTo(leftX, botY - 12);
      ctx.lineTo(leftX, topY + domeR * 0.78);
      ctx.quadraticCurveTo(leftX, topY, cx, topY);
      ctx.quadraticCurveTo(leftX + tubeW, topY, leftX + tubeW, topY + domeR * 0.78);
      ctx.lineTo(leftX + tubeW, botY - 12);
      ctx.closePath();

      // Warm internal argon-neon plasma atmosphere inside glass envelope
      const tubeBg = ctx.createRadialGradient(
        cx,
        topY + tubeH * 0.54,
        10,
        cx,
        topY + tubeH * 0.54,
        tubeW * 0.95,
      );
      const shimmer = 0.96 + 0.04 * Math.sin(timeSec * 52.0 + i * 2.1);
      tubeBg.addColorStop(
        0,
        `rgba(255, 96, 16, ${(0.24 * glowStrength * shimmer).toFixed(3)})`,
      );
      tubeBg.addColorStop(0.55, `rgba(140, 36, 6, ${(0.14 * glowStrength).toFixed(3)})`);
      tubeBg.addColorStop(1, "rgba(14, 10, 9, 0.82)");
      ctx.fillStyle = tubeBg;
      ctx.fill();

      ctx.clip();

      // Internal hexagonal wire anode cage mesh
      if (this.meshPattern) {
        ctx.fillStyle = this.meshPattern;
        ctx.fillRect(leftX + 8, topY + 24, tubeW - 16, tubeH - 46);
      }

      const glyphX = cx - 44;
      const glyphY = topY + 58;
      const glyphW = 88;
      const glyphH = 198;

      if (!tb.isDot) {
        // 10-Layer Unlit Ghost Cathode Stack (`0–9` thin dark metallic wires inside the tube!)
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        for (let gi = 0; gi < GHOST_STACK_ORDER.length; gi++) {
          const gChar = GHOST_STACK_ORDER[gi];
          if (gChar === tb.currentChar) continue;
          const offX = ((gi % 3) - 1) * 1.1;
          const offY = ((gi % 2) - 0.5) * 1.2;
          this._strokeGlyph(
            ctx,
            gChar,
            glyphX + offX,
            glyphY + offY,
            glyphW,
            glyphH,
            2.2,
            "rgba(78, 56, 44, 0.19)",
            0,
            "transparent",
          );
        }

        // Phosphor persistence afterglow of previous spinning digit
        if (tb.afterglow > 0.02 && tb.prevChar !== tb.currentChar) {
          this._renderGlowingCathodeDigit(
            ctx,
            tb.prevChar,
            glyphX,
            glyphY,
            glyphW,
            glyphH,
            tb.afterglow * 0.45,
          );
        }

        // Active Illuminated IN-14 Neon-Orange Cathode Filament!
        const activeInt = (0.94 + 0.06 * shimmer) * (1 + tb.lockFlash * 0.55);
        this._renderGlowingCathodeDigit(
          ctx,
          tb.currentChar,
          glyphX,
          glyphY,
          glyphW,
          glyphH,
          activeInt,
        );
      } else {
        // Tube #2 (`i === 1`): Classic Steins;Gate Right-Hand Glowing Decimal Point Cathode Bead!
        const dotX = cx + 10;
        const dotY = glyphY + glyphH * 0.86;
        const dotPulse = 0.92 + 0.08 * Math.sin(timeSec * 8.0);

        // Unlit structural support stem inside decimal tube
        ctx.strokeStyle = "rgba(90, 66, 52, 0.35)";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(dotX, botY - 14);
        ctx.lineTo(dotX, dotY + 8);
        ctx.stroke();

        for (const [rad, col, blur] of [
          [22, `rgba(235, 68, 8, ${(0.36 * dotPulse).toFixed(3)})`, 26],
          [11, `rgba(255, 132, 28, ${(0.85 * dotPulse).toFixed(3)})`, 14],
          [5.2, "rgba(255, 244, 214, 0.98)", 4],
        ] as const) {
          ctx.save();
          ctx.shadowColor = "#ff6e14";
          ctx.shadowBlur = blur;
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(dotX, dotY, rad, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Lock-in ignition flash flare inside tube when digit converges!
      if (tb.lockFlash > 0.01) {
        ctx.fillStyle = `rgba(255, 214, 152, ${(tb.lockFlash * 0.32).toFixed(3)})`;
        ctx.fillRect(leftX, topY, tubeW, tubeH);
      }

      // Left & right cylindrical glass specular reflection highlights
      const specL = ctx.createLinearGradient(leftX, 0, leftX + 24, 0);
      specL.addColorStop(0, "rgba(255, 235, 214, 0.04)");
      specL.addColorStop(0.38, "rgba(255, 242, 226, 0.22)");
      specL.addColorStop(1, "rgba(255, 235, 214, 0)");
      ctx.fillStyle = specL;
      ctx.fillRect(leftX + 4, topY + 18, 22, tubeH - 36);

      const specR = ctx.createLinearGradient(leftX + tubeW - 18, 0, leftX + tubeW, 0);
      specR.addColorStop(0, "rgba(255, 210, 170, 0)");
      specR.addColorStop(0.7, "rgba(255, 218, 182, 0.14)");
      specR.addColorStop(1, "rgba(255, 210, 170, 0.03)");
      ctx.fillStyle = specR;
      ctx.fillRect(leftX + tubeW - 18, topY + 22, 15, tubeH - 40);

      ctx.restore();

      // Outer glass tube contour stroke
      ctx.beginPath();
      ctx.moveTo(leftX, botY - 12);
      ctx.lineTo(leftX, topY + domeR * 0.78);
      ctx.quadraticCurveTo(leftX, topY, cx, topY);
      ctx.quadraticCurveTo(leftX + tubeW, topY, leftX + tubeW, topY + domeR * 0.78);
      ctx.lineTo(leftX + tubeW, botY - 12);
      ctx.strokeStyle =
        tb.lockFlash > 0.1
          ? `rgba(255, 210, 152, ${(0.38 + tb.lockFlash * 0.45).toFixed(3)})`
          : "rgba(255, 214, 180, 0.22)";
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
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
    const a = Math.min(1.5, Math.max(0, intensity));
    // Layer 1: Wide crimson-amber plasma gas halo
    this._strokeGlyph(
      ctx,
      ch,
      x,
      y,
      w,
      h,
      15.5,
      `rgba(228, 62, 6, ${(0.28 * a).toFixed(3)})`,
      28,
      "#ff4d00",
    );
    // Layer 2: Rich Steins;Gate neon-orange cathode sheath
    this._strokeGlyph(
      ctx,
      ch,
      x,
      y,
      w,
      h,
      8.2,
      `rgba(255, 128, 24, ${(0.78 * Math.min(1.15, a)).toFixed(3)})`,
      16,
      "#ff7b18",
    );
    // Layer 3: Incandescent white-gold hot wire filament core
    this._strokeGlyph(
      ctx,
      ch,
      x,
      y,
      w,
      h,
      3.3,
      `rgba(255, 245, 218, ${Math.min(1, 0.94 * a).toFixed(3)})`,
      6,
      "#ffd28a",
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
          const midX = x + ((prev[0] + cur[0]) * 0.5) * w;
          const midY = y + ((prev[1] + cur[1]) * 0.5) * h;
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
