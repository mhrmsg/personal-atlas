/**
 * SAO NerveGear "LINK START" Complete 6-Act Web Opening Sequence Controller
 * -------------------------------------------------------------------------
 * Deterministic timeline renderer (0ms .. 12800ms) ported from conversation
 * c5a649a0-f98c-467a-986c-b1985df25327 into Personal Atlas Volume II.
 */

import "./sao-link-start.css";
import { SAOSoundEngine, sharedSaoAudio } from "./sao-audio";
import { SAOTunnelEngine } from "./sao-tunnel-gl";

export const SAO_DURATION_MS = 12800;

const SENSES = ["TOUCH", "SIGHT", "HEARING", "TASTE", "SMELL"] as const;

export interface SAOActMeta {
  id: string;
  key: string;
  start: number;
  end: number;
  zh: string;
  en: string;
}

export const SAO_ACT_META: SAOActMeta[] = [
  {
    id: "01",
    key: "boot",
    start: 0,
    end: 1850,
    zh: "神经接驳点火",
    en: "Neural Transceiver Ignition",
  },
  {
    id: "02",
    key: "starburst",
    start: 1850,
    end: 2820,
    zh: "白昼奇点与彩屑星芒",
    en: "Singularity Optic Starburst",
  },
  {
    id: "03",
    key: "tunnel",
    start: 2820,
    end: 5450,
    zh: "三维圆柱高速穿梭",
    en: "3D Cylindrical Hyper-Tunnel",
  },
  {
    id: "04",
    key: "senses",
    start: 5450,
    end: 8850,
    zh: "双环五感校准与侧轨收束",
    en: "Five-Sense Vernier Calibration",
  },
  {
    id: "05",
    key: "auth",
    start: 8850,
    end: 11150,
    zh: "语言胶囊与潜行认证",
    en: "Language Capsule & Account Auth",
  },
  {
    id: "06",
    key: "arrival",
    start: 11150,
    end: 12800,
    zh: "二次跃迁与世界降临",
    en: "Aincrad Convergence Lockup",
  },
];

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const seg = (t: number, a: number, b: number) =>
  clamp01((t - a) / Math.max(1, b - a));
const easeOutCubic = (p: number) => 1 - Math.pow(1 - p, 3);
const easeInCubic = (p: number) => p * p * p;
const easeInOutCubic = (p: number) =>
  p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
const tent = (t: number, a: number, peak: number, b: number) =>
  t < peak ? seg(t, a, peak) : 1 - seg(t, peak, b);
const smoothstep01 = (x: number) => {
  const c = clamp01(x);
  return c * c * (3 - 2 * c);
};
const backOut = (p: number) => {
  const c = 1.65;
  return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2);
};

function buildDialSVG(idPrefix: string): string {
  let ticks = "";
  for (let i = 0; i < 60; i++) {
    const ang = (i * 6 * Math.PI) / 180;
    const major = i % 5 === 0;
    const r1 = major ? 150 : 155;
    const r2 = 162;
    const x1 = (180 + Math.cos(ang) * r1).toFixed(2);
    const y1 = (180 + Math.sin(ang) * r1).toFixed(2);
    const x2 = (180 + Math.cos(ang) * r2).toFixed(2);
    const y2 = (180 + Math.sin(ang) * r2).toFixed(2);
    ticks += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="rgba(23,26,31,${major ? "0.42" : "0.18"})" stroke-width="${major ? "1.4" : "1"}"/>`;
  }
  return `
    <svg class="sao-dial-svg" viewBox="0 0 360 360" fill="none" aria-hidden="true">
      <g class="${idPrefix}-outer">
        <circle cx="180" cy="180" r="168" stroke="rgba(23,26,31,0.16)" stroke-width="1"/>
        ${ticks}
        <circle cx="180" cy="180" r="138" stroke="#189AB4" stroke-width="2" stroke-dasharray="68 24 18 24 110 32" stroke-opacity="0.72"/>
      </g>
      <g class="${idPrefix}-inner">
        <circle cx="180" cy="180" r="118" stroke="rgba(23,26,31,0.28)" stroke-width="1.2" stroke-dasharray="8 6"/>
        <circle cx="180" cy="180" r="102" stroke="rgba(23,26,31,0.14)" stroke-width="1"/>
        <path d="M180 68 V80 M180 280 V292 M68 180 H80 M280 180 H292" stroke="rgba(23,26,31,0.45)" stroke-width="1.4"/>
      </g>
    </svg>
  `;
}

function buildMiniDialSVG(): string {
  return `
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <circle cx="24" cy="24" r="21" stroke="rgba(23,26,31,0.2)" stroke-width="1"/>
      <circle class="mini-spin-a" cx="24" cy="24" r="17" stroke="#1D9E78" stroke-width="1.6" stroke-dasharray="22 10 12 10" style="transform-origin: 24px 24px"/>
      <circle class="mini-spin-b" cx="24" cy="24" r="11.5" stroke="rgba(23,26,31,0.32)" stroke-width="1" stroke-dasharray="4 4" style="transform-origin: 24px 24px"/>
      <circle cx="24" cy="24" r="2.4" fill="#1D9E78"/>
    </svg>
  `;
}

export interface SAOLinkStartOptions {
  fullscreen?: boolean;
  autoPlay?: boolean;
  loop?: boolean;
  locale?: "zh" | "en";
  languageText?: string;
  accountText?: string;
  welcomeTitle?: string;
  welcomeSub?: string;
  warpSpeedMul?: number;
  cylinderDensity?: number;
  fovBase?: number;
  blurBase?: number;
  soundEngine?: SAOSoundEngine;
  onAudioToggle?: (enabled: boolean) => void;
  onTimeUpdate?: (timeMs: number, act: SAOActMeta) => void;
  onComplete?: () => void;
}

export class SAOLinkStartInstance {
  public host: HTMLElement;
  public root!: HTMLDivElement;
  public sound: SAOSoundEngine;
  public currentTimeMs = 0;
  public playing = false;
  public exited = false;

  private opts: Required<
    Omit<SAOLinkStartOptions, "onAudioToggle" | "onTimeUpdate" | "onComplete">
  > & {
    onAudioToggle?: (enabled: boolean) => void;
    onTimeUpdate?: (timeMs: number, act: SAOActMeta) => void;
    onComplete?: () => void;
  };
  private tunnel: SAOTunnelEngine;
  private _rafId = 0;
  private _lastFrameTs = 0;
  private _exitTimer = 0;
  private _ro?: ResizeObserver;
  private _onResize!: () => void;
  private _onKeyDown?: (e: KeyboardEvent) => void;

  private pointerTargetX = 0;
  private pointerTargetY = 0;
  private pointerX = 0;
  private pointerY = 0;

  private el!: {
    glCanvas: HTMLCanvasElement;
    fxCanvas: HTMLCanvasElement;
    hudGrid: HTMLElement;
    actBoot: HTMLElement;
    bootRingA: SVGGElement;
    bootRingB: SVGGElement;
    bootCountdown: HTMLElement;
    bootTitle: HTMLElement;
    bootBarFill: HTMLElement;
    bootPrompt: HTMLElement;
    actHud: HTMLElement;
    twinDials: HTMLElement;
    dialLeft: HTMLElement;
    dialRight: HTMLElement;
    dialLOuter: SVGGElement;
    dialLInner: SVGGElement;
    dialROuter: SVGGElement;
    dialRInner: SVGGElement;
    chipL: HTMLElement;
    chipLSense: HTMLElement;
    chipLState: HTMLElement;
    chipR: HTMLElement;
    chipRSense: HTMLElement;
    chipRState: HTMLElement;
    railItems: HTMLElement[];
    actAuth: HTMLElement;
    langCapsule: HTMLElement;
    langVal: HTMLElement;
    loginCard: HTMLElement;
    accTyped: HTMLElement;
    pwdTyped: HTMLElement;
    accCaret: HTMLElement;
    pwdCaret: HTMLElement;
    loginStatus: HTMLElement;
    actArrival: HTMLElement;
    arrivalMain: HTMLElement;
    arrivalRule: HTMLElement;
    arrivalSub: HTMLElement;
    flashLayer: HTMLElement;
    btnAudio: HTMLButtonElement | null;
    audioLabel: HTMLElement | null;
    audioWave: SVGPathElement | null;
    btnSkip: HTMLButtonElement | null;
  };

  constructor(hostEl: HTMLElement, options: SAOLinkStartOptions = {}) {
    this.host = hostEl;
    const loc = options.locale ?? "zh";
    this.opts = {
      fullscreen: options.fullscreen ?? true,
      autoPlay: options.autoPlay ?? true,
      loop: options.loop ?? false,
      locale: loc,
      languageText:
        options.languageText ??
        (loc === "zh" ? "CHINESE // JP" : "ENGLISH // JP"),
      accountText: options.accountText ?? "MHR // kirito",
      welcomeTitle: options.welcomeTitle ?? "Welcome to Sword Art Online!",
      welcomeSub:
        options.welcomeSub ??
        "AINCRAD FLOOR 74 // FULL-DIVE NEURAL LINK ESTABLISHED",
      warpSpeedMul: options.warpSpeedMul ?? 1.0,
      cylinderDensity: options.cylinderDensity ?? 0.92,
      fovBase: options.fovBase ?? 96,
      blurBase: options.blurBase ?? 0.088,
      soundEngine: options.soundEngine ?? sharedSaoAudio,
      onAudioToggle: options.onAudioToggle,
      onTimeUpdate: options.onTimeUpdate,
      onComplete: options.onComplete,
    };

    this.sound = this.opts.soundEngine;
    this._buildDOM();
    this.tunnel = new SAOTunnelEngine(this.el.glCanvas, this.el.fxCanvas);
    this._bindEvents();
    this.resize();
    this.renderAt(0, true);

    if (this.opts.autoPlay) {
      this.play();
    }
  }

  private _buildDOM(): void {
    const root = document.createElement("div");
    root.className =
      "sao-stage-root " +
      (this.opts.fullscreen ? "is-fullscreen is-visor-dark" : "is-inline");
    root.setAttribute("role", "dialog");
    root.setAttribute(
      "aria-label",
      this.opts.locale === "zh"
        ? "NerveGear 刀剑神域完全潜行加载序列"
        : "NerveGear Sword Art Online Full-Dive Sequence",
    );

    let railItemsHTML = "";
    for (let i = 0; i < SENSES.length; i++) {
      railItemsHTML += `
        <div class="sao-rail-item" data-sense-idx="${i}">
          <div class="sao-rail-meta">
            <span class="sao-rail-name">${SENSES[i]}</span>
            <span class="sao-rail-ok"><i class="sao-ok-pip"></i>OK</span>
          </div>
          <div class="sao-rail-leader"></div>
          <div class="sao-rail-ring">${buildMiniDialSVG()}</div>
        </div>
      `;
    }

    const isZh = this.opts.locale === "zh";
    const audioOnText = isZh
      ? this.sound.enabled
        ? "声效开启"
        : "静音运行"
      : this.sound.enabled
        ? "AUDIO ON"
        : "MUTED";
    const skipText = isZh ? "跳过潜行 · ESC" : "SKIP DIVE · ESC";
    const promptText = isZh
      ? "点击画面或按 SPACE 立即点火潜行"
      : "CLICK OR PRESS SPACE FOR INSTANT LINK START";

    root.innerHTML = `
      <canvas class="sao-gl-canvas"></canvas>
      <canvas class="sao-fx-canvas"></canvas>
      <div class="sao-hud-grid"></div>

      <div class="sao-act-boot">
        <div class="sao-boot-reticle">
          <svg class="sao-boot-svg" viewBox="0 0 224 224" fill="none" aria-hidden="true">
            <g class="sao-boot-ring-a" style="transform-origin: 112px 112px">
              <circle cx="112" cy="112" r="102" stroke="currentColor" stroke-opacity="0.18" stroke-width="1"/>
              <circle cx="112" cy="112" r="92" stroke="#1CC4E0" stroke-opacity="0.72" stroke-width="1.5" stroke-dasharray="48 18 12 18"/>
            </g>
            <g class="sao-boot-ring-b" style="transform-origin: 112px 112px">
              <circle cx="112" cy="112" r="76" stroke="currentColor" stroke-opacity="0.28" stroke-width="1" stroke-dasharray="5 5"/>
              <path d="M112 18 V30 M112 194 V206 M18 112 H30 M194 112 H206" stroke="currentColor" stroke-opacity="0.48" stroke-width="1.2"/>
            </g>
          </svg>
          <span class="sao-boot-countdown">00:02</span>
        </div>
        <div class="sao-boot-title">LINK START</div>
        <div class="sao-boot-sub">NERVEGEAR // DIRECT NEURAL INTERFACE</div>
        <div class="sao-boot-bar-track"><div class="sao-boot-bar-fill"></div></div>
        <div class="sao-boot-prompt">${promptText}</div>
      </div>

      <div class="sao-act-hud">
        <div class="sao-twin-dials">
          <div class="sao-dial-unit sao-dial-left">
            ${buildDialSVG("dial-l")}
            <div class="sao-dial-chip">
              <span class="sao-chip-sense">TOUCH</span>
              <span class="sao-chip-state"><i class="sao-ok-pip"></i><b>SYNC</b></span>
            </div>
          </div>
          <div class="sao-dial-unit sao-dial-right">
            ${buildDialSVG("dial-r")}
            <div class="sao-dial-chip">
              <span class="sao-chip-sense">SIGHT</span>
              <span class="sao-chip-state"><i class="sao-ok-pip"></i><b>SYNC</b></span>
            </div>
          </div>
        </div>
      </div>

      <div class="sao-rail-host">${railItemsHTML}</div>

      <div class="sao-act-auth">
        <div class="sao-lang-capsule">
          <div class="sao-lang-left">Language</div>
          <div class="sao-lang-right"><i class="sao-ok-pip"></i><span class="sao-lang-val"></span></div>
        </div>

        <div class="sao-login-card">
          <div class="sao-login-head">
            <span class="sao-login-title">Log in_::</span>
            <span class="sao-login-proto">ARGUS // AUTH-01</span>
          </div>
          <div class="sao-login-row">
            <div class="sao-login-label">Account</div>
            <div class="sao-login-input"><span class="sao-acc-typed"></span><i class="sao-caret sao-acc-caret"></i></div>
          </div>
          <div class="sao-login-row">
            <div class="sao-login-label">Password</div>
            <div class="sao-login-input"><span class="sao-pwd-typed"></span><i class="sao-caret sao-pwd-caret"></i></div>
          </div>
          <div class="sao-login-foot">
            <span class="sao-login-status">VERIFYING CREDENTIALS</span>
            <span>[ OK ]</span>
          </div>
        </div>
      </div>

      <div class="sao-act-arrival">
        <div class="sao-arrival-kicker">NEURAL LINK // 100% SYNCHRONIZED</div>
        <div class="sao-arrival-main"></div>
        <div class="sao-arrival-rule"></div>
        <div class="sao-arrival-sub"></div>
      </div>

      <div class="sao-flash-layer"></div>

      ${
        this.opts.fullscreen
          ? `<div class="sao-overlay-bar">
              <button type="button" class="sao-text-ctrl sao-btn-audio" aria-label="${isZh ? "切换声效" : "Toggle audio"}">
                <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2">
                  <path d="M2.5 6.2H5.2L8.8 3.2V12.8L5.2 9.8H2.5V6.2Z"/>
                  <path class="sao-audio-wave" style="opacity:${this.sound.enabled ? "1" : "0.2"}" d="M11.2 5.4C12.2 6.6 12.2 9.4 11.2 10.6M13.2 3.8C14.9 6.0 14.9 10.0 13.2 12.2"/>
                </svg>
                <span class="sao-audio-label">${audioOnText}</span>
              </button>
              <span class="sao-ctrl-sep"></span>
              <button type="button" class="sao-text-ctrl sao-btn-skip">${skipText}</button>
            </div>`
          : ""
      }
    `;

    this.host.appendChild(root);
    this.root = root;

    const q = <T extends Element = HTMLElement>(sel: string) =>
      root.querySelector<T>(sel)!;
    this.el = {
      glCanvas: q<HTMLCanvasElement>(".sao-gl-canvas"),
      fxCanvas: q<HTMLCanvasElement>(".sao-fx-canvas"),
      hudGrid: q(".sao-hud-grid"),
      actBoot: q(".sao-act-boot"),
      bootRingA: q<SVGGElement>(".sao-boot-ring-a"),
      bootRingB: q<SVGGElement>(".sao-boot-ring-b"),
      bootCountdown: q(".sao-boot-countdown"),
      bootTitle: q(".sao-boot-title"),
      bootBarFill: q(".sao-boot-bar-fill"),
      bootPrompt: q(".sao-boot-prompt"),
      actHud: q(".sao-act-hud"),
      twinDials: q(".sao-twin-dials"),
      dialLeft: q(".sao-dial-left"),
      dialRight: q(".sao-dial-right"),
      dialLOuter: q<SVGGElement>(".dial-l-outer"),
      dialLInner: q<SVGGElement>(".dial-l-inner"),
      dialROuter: q<SVGGElement>(".dial-r-outer"),
      dialRInner: q<SVGGElement>(".dial-r-inner"),
      chipL: q(".sao-dial-left .sao-dial-chip"),
      chipLSense: q(".sao-dial-left .sao-chip-sense"),
      chipLState: q(".sao-dial-left .sao-chip-state b"),
      chipR: q(".sao-dial-right .sao-dial-chip"),
      chipRSense: q(".sao-dial-right .sao-chip-sense"),
      chipRState: q(".sao-dial-right .sao-chip-state b"),
      railItems: Array.from(
        root.querySelectorAll<HTMLElement>(".sao-rail-item"),
      ),
      actAuth: q(".sao-act-auth"),
      langCapsule: q(".sao-lang-capsule"),
      langVal: q(".sao-lang-val"),
      loginCard: q(".sao-login-card"),
      accTyped: q(".sao-acc-typed"),
      pwdTyped: q(".sao-pwd-typed"),
      accCaret: q(".sao-acc-caret"),
      pwdCaret: q(".sao-pwd-caret"),
      loginStatus: q(".sao-login-status"),
      actArrival: q(".sao-act-arrival"),
      arrivalMain: q(".sao-arrival-main"),
      arrivalRule: q(".sao-arrival-rule"),
      arrivalSub: q(".sao-arrival-sub"),
      flashLayer: q(".sao-flash-layer"),
      btnAudio: root.querySelector<HTMLButtonElement>(".sao-btn-audio"),
      audioLabel: root.querySelector<HTMLElement>(".sao-audio-label"),
      audioWave: root.querySelector<SVGPathElement>(".sao-audio-wave"),
      btnSkip: root.querySelector<HTMLButtonElement>(".sao-btn-skip"),
    };

    this._syncStaticTexts();
  }

  private _syncStaticTexts(): void {
    const isZh = this.opts.locale === "zh";
    this.el.langVal.textContent = this.opts.languageText;
    this.el.arrivalMain.textContent = this.opts.welcomeTitle;
    this.el.arrivalSub.textContent = this.opts.welcomeSub;
    this.el.bootPrompt.textContent = isZh
      ? "点击画面或按 SPACE 立即点火潜行"
      : "CLICK OR PRESS SPACE FOR INSTANT LINK START";
    if (this.el.btnSkip) {
      this.el.btnSkip.textContent = isZh ? "跳过潜行 · ESC" : "SKIP DIVE · ESC";
    }
    this.syncAudioButtonUI();
  }

  syncAudioButtonUI(): void {
    const isZh = this.opts.locale === "zh";
    if (this.el.audioLabel) {
      this.el.audioLabel.textContent = isZh
        ? this.sound.enabled
          ? "声效开启"
          : "静音运行"
        : this.sound.enabled
          ? "AUDIO ON"
          : "MUTED";
    }
    if (this.el.audioWave) {
      this.el.audioWave.style.opacity = this.sound.enabled ? "1" : "0.2";
    }
  }

  setLocale(locale: "zh" | "en"): void {
    this.opts.locale = locale;
    this.opts.languageText =
      locale === "zh" ? "CHINESE // JP" : "ENGLISH // JP";
    this._syncStaticTexts();
  }

  private _bindEvents(): void {
    this._onResize = () => {
      if (!this.exited) this.resize();
    };
    window.addEventListener("resize", this._onResize);

    if (typeof ResizeObserver !== "undefined") {
      this._ro = new ResizeObserver(() => {
        if (!this.exited) this.resize();
      });
      this._ro.observe(this.root);
    }

    this.root.addEventListener("pointermove", (e) => {
      if (this.exited) return;
      const rect = this.root.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      this.pointerTargetX = Math.max(-1, Math.min(1, nx));
      this.pointerTargetY = Math.max(-1, Math.min(1, ny));
    });

    this.root.addEventListener("pointerleave", () => {
      this.pointerTargetX = 0;
      this.pointerTargetY = 0;
    });

    this.el.actBoot.addEventListener("click", () => {
      void this.sound.unlock().then(() => {
        if (this.exited) return;
        if (this.currentTimeMs < 1800) {
          this.seek(1820);
          this.play();
        }
      });
    });

    this.root.addEventListener(
      "pointerdown",
      () => {
        void this.sound.unlock();
      },
      { passive: true },
    );

    if (this.el.btnAudio) {
      this.el.btnAudio.addEventListener("click", (e) => {
        e.stopPropagation();
        void this.sound.unlock().then(() => {
          const next = !this.sound.enabled;
          this.sound.setEnabled(next);
          if (next) this.sound.playSaoMenuSelect();
          this.syncAudioButtonUI();
          this.opts.onAudioToggle?.(next);
        });
      });
    }

    if (this.el.btnSkip) {
      this.el.btnSkip.addEventListener("click", (e) => {
        e.stopPropagation();
        void this.sound.unlock().then(() => {
          this.dismissOverlay();
        });
      });
    }

    if (this.opts.fullscreen) {
      this._onKeyDown = (e: KeyboardEvent) => {
        if (this.exited) return;
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          void this.sound.unlock().then(() => {
            this.dismissOverlay();
          });
        } else if (e.code === "Space" && this.currentTimeMs < 1800) {
          e.preventDefault();
          e.stopPropagation();
          void this.sound.unlock().then(() => {
            if (!this.exited && this.currentTimeMs < 1800) {
              this.seek(1820);
              this.play();
            }
          });
        }
      };
      // Capture phase so Escape during LINK START skips the overlay instead of exiting Volume II!
      window.addEventListener("keydown", this._onKeyDown, true);
    }
  }

  resize(): void {
    if (this.exited || typeof window === "undefined") return;
    // Before the stylesheet arrives the root may be as tall as all six
    // unstyled acts. Never use that height for a fullscreen GPU allocation.
    const rect = this.opts.fullscreen
      ? { width: window.innerWidth, height: window.innerHeight }
      : this.root.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      const uiScale = Math.max(
        0.68,
        Math.min(1, rect.width / 860, rect.height / 500),
      );
      this.root.style.setProperty("--sao-scale", uiScale.toFixed(3));
      this.tunnel.resize(rect.width, rect.height);
      if (!this.playing && !this.exited) {
        this.renderAt(this.currentTimeMs, true);
      }
    }
  }

  play(): void {
    if (this.exited) return;
    if (this.currentTimeMs >= SAO_DURATION_MS) {
      this.currentTimeMs = 0;
      this.sound.resetTimeline();
    }
    this.tunnel.wake();
    this.playing = true;
    this._lastFrameTs = performance.now();
    cancelAnimationFrame(this._rafId);
    this._rafId = requestAnimationFrame((ts) => this._tick(ts));
  }

  pause(): void {
    this.sound.stopDive();
    this.playing = false;
    cancelAnimationFrame(this._rafId);
  }

  restart(): void {
    window.clearTimeout(this._exitTimer);
    this.exited = false;
    this.root.classList.remove("is-exiting");
    this.root.style.display = "";
    this.syncAudioButtonUI();
    void this.sound.unlock();
    this.sound.resetTimeline();
    this.tunnel.wake();
    this.resize();
    this.currentTimeMs = 0;
    this.renderAt(0, true);
    this.play();
  }

  seek(tMs: number): void {
    this.currentTimeMs = Math.max(0, Math.min(SAO_DURATION_MS, tMs));
    this.renderAt(this.currentTimeMs, true);
    this.opts.onTimeUpdate?.(
      this.currentTimeMs,
      this.getActForTime(this.currentTimeMs),
    );
  }

  getActForTime(tMs: number): SAOActMeta {
    for (let i = 0; i < SAO_ACT_META.length; i++) {
      if (tMs >= SAO_ACT_META[i].start && tMs <= SAO_ACT_META[i].end) {
        return SAO_ACT_META[i];
      }
    }
    return SAO_ACT_META[SAO_ACT_META.length - 1];
  }

  private _tick(ts: number): void {
    if (!this.playing || this.exited) return;
    const dtSec = Math.min(
      0.064,
      Math.max(0.001, (ts - this._lastFrameTs) / 1000),
    );
    this._lastFrameTs = ts;

    const ease = 1 - Math.exp(-dtSec * 8.2);
    this.pointerX += (this.pointerTargetX - this.pointerX) * ease;
    this.pointerY += (this.pointerTargetY - this.pointerY) * ease;

    this.currentTimeMs += dtSec * 1000;

    if (this.currentTimeMs >= SAO_DURATION_MS) {
      this.currentTimeMs = SAO_DURATION_MS;
      this.renderAt(SAO_DURATION_MS, false);
      this.opts.onTimeUpdate?.(
        SAO_DURATION_MS,
        this.getActForTime(SAO_DURATION_MS),
      );
      if (this.opts.loop) {
        this.currentTimeMs = 0;
        this.sound.resetTimeline();
        this._rafId = requestAnimationFrame((nextTs) => this._tick(nextTs));
      } else {
        this.playing = false;
        if (this.opts.fullscreen) {
          this.dismissOverlay();
        } else {
          this.opts.onComplete?.();
        }
      }
      return;
    }

    this.renderAt(this.currentTimeMs, false);
    this.opts.onTimeUpdate?.(
      this.currentTimeMs,
      this.getActForTime(this.currentTimeMs),
    );
    this._rafId = requestAnimationFrame((nextTs) => this._tick(nextTs));
  }

  renderAt(t: number, isScrubbing: boolean): void {
    this.sound.updateTimeline(
      t,
      isScrubbing,
      (this.opts.accountText || "kirito").length,
    );
    this.tunnel.clearOverlay();

    if (this.opts.fullscreen) {
      this.root.classList.toggle("is-visor-dark", t < 1860);
    }

    const flash1 = tent(t, 1790, 1880, 2060);
    const flash2 = tent(t, 5260, 5440, 5680);
    const flash3 = tent(t, 11060, 11160, 11320) * 0.75;
    this.el.flashLayer.style.opacity = String(
      Math.min(1, flash1 + flash2 + flash3),
    );

    if (t >= 2620 && t <= 5520) {
      const p = seg(t, 2680, 5420);
      const accel = Math.pow(p, 1.42);
      const surge = seg(t, 3950, 5350);
      const travel =
        (accel * 92.0 + surge * surge * 38.0) * this.opts.warpSpeedMul;
      const roll = -0.15 + p * 0.68 + surge * 0.25;
      const fovDeg = lerp(86, 114, easeInOutCubic(p));
      const blur =
        this.opts.blurBase * (0.35 + 0.95 * easeOutCubic(p) + 0.45 * surge);
      const whiteOut = Math.pow(seg(t, 5050, 5440), 1.8);

      const autoDriftX = Math.sin(p * Math.PI * 2.1) * 0.11;
      const autoDriftY = Math.cos(p * Math.PI * 1.6) * 0.07;

      this.tunnel.renderTunnel({
        travel,
        roll,
        fovDeg,
        blurStrength: blur,
        chromatic: 0.014 + 0.024 * p,
        coreGlow: 0.58 + 0.34 * surge,
        whiteOut,
        tiltX: autoDriftX + this.pointerX * 0.32,
        tiltY: autoDriftY - this.pointerY * 0.24,
        densityRatio: this.opts.cylinderDensity * seg(t, 2620, 2940),
        bgRgb: [0.98, 0.984, 0.992],
      });
    } else if (t >= 1840 && t < 2620) {
      this.tunnel.clearCanvas("#FAFBFD");
    } else if (t > 11120) {
      const p6 = seg(t, 11120, 11900);
      if (p6 < 0.92) {
        this.tunnel.renderTunnel({
          travel: 140 + p6 * 54,
          roll: 0.8 + p6 * 0.3,
          fovDeg: lerp(108, 122, p6),
          blurStrength: 0.13 * (1 - p6 * 0.4),
          chromatic: 0.02,
          coreGlow: 0.78,
          whiteOut: smoothstep01(seg(t, 11520, 11860)),
          tiltX: this.pointerX * 0.2,
          tiltY: -this.pointerY * 0.2,
          densityRatio: 0.45 * (1 - p6),
          bgRgb: [0.976, 0.982, 0.992],
        });
      } else {
        this.tunnel.clearCanvas("#F6F8FB");
      }
    } else {
      this.tunnel.clearCanvas("#F4F5F7");
    }

    if (t >= 1860 && t <= 3020) {
      const localT = t - 1870;
      const fade = 1 - seg(t, 2680, 3000);
      this.tunnel.drawPrismaticStarburst(localT, fade);
    }

    if (t >= 11140 && t <= 11880) {
      const cp = seg(t, 11140, 11880);
      const alpha = Math.sin(cp * Math.PI);
      this.tunnel.drawConvergenceBurst(cp, alpha);
    }

    const bootOn = t < 1880;
    this.el.actBoot.style.display = bootOn ? "flex" : "none";
    if (bootOn) {
      const fadeIn = seg(t, 0, 260);
      const fadeOut = 1 - seg(t, 1740, 1880);
      this.el.actBoot.style.opacity = String(fadeIn * fadeOut);
      this.el.bootRingA.style.transform = `rotate(${(t * 0.075).toFixed(1)}deg)`;
      this.el.bootRingB.style.transform = `rotate(${(-t * 0.052).toFixed(1)}deg)`;

      const remain = Math.max(0, 2 - Math.floor(t / 580));
      this.el.bootCountdown.textContent = "00:0" + remain;

      const titleP = easeOutCubic(seg(t, 120, 780));
      this.el.bootTitle.style.opacity = String(titleP);
      this.el.bootTitle.style.letterSpacing =
        lerp(0.92, 0.52, titleP).toFixed(3) + "em";
      this.el.bootBarFill.style.width =
        (easeOutCubic(seg(t, 80, 1780)) * 100).toFixed(1) + "%";
    }

    const gridOn = t >= 5420 && t <= 11180;
    this.el.hudGrid.style.opacity = gridOn
      ? String(seg(t, 5420, 5600) * (1 - seg(t, 10980, 11160)))
      : "0";

    const twinOn = t >= 5440 && t <= 8880;
    this.el.actHud.style.display = twinOn ? "block" : "none";
    if (twinOn) {
      const enterL = easeOutCubic(seg(t, 5460, 5920));
      const enterR = easeOutCubic(seg(t, 5580, 6040));
      const pan = easeInOutCubic(seg(t, 6860, 7360));
      const collapse = easeInOutCubic(seg(t, 8160, 8760));

      const wrapX = (pan * -0.055 + collapse * 0.34) * this.tunnel.width;
      const wrapScale = lerp(1.0, 1.02, pan) * lerp(1.0, 0.28, collapse);
      this.el.twinDials.style.opacity = String(1 - seg(t, 8520, 8850));
      this.el.twinDials.style.transform = `translate(-50%, -50%) translate3d(${wrapX.toFixed(1)}px, 0, 0) scale(${wrapScale.toFixed(3)})`;

      this.el.dialLeft.style.opacity = String(seg(t, 5460, 5660));
      this.el.dialLeft.style.transform = `translate3d(${(-(1 - enterL) * 110).toFixed(1)}px, 0, 0) scale(${lerp(1.06, 1, enterL).toFixed(3)})`;

      this.el.dialRight.style.opacity = String(seg(t, 5580, 5780));
      this.el.dialRight.style.transform = `translate3d(${((1 - enterR) * 110).toFixed(1)}px, 0, 0) scale(${lerp(1.06, 1, enterR).toFixed(3)})`;

      this.el.dialLOuter.setAttribute(
        "transform",
        `rotate(${(t * 0.045).toFixed(1)} 180 180)`,
      );
      this.el.dialLInner.setAttribute(
        "transform",
        `rotate(${(-t * 0.068).toFixed(1)} 180 180)`,
      );
      this.el.dialROuter.setAttribute(
        "transform",
        `rotate(${(-t * 0.042).toFixed(1)} 180 180)`,
      );
      this.el.dialRInner.setAttribute(
        "transform",
        `rotate(${(t * 0.064).toFixed(1)} 180 180)`,
      );

      if (t < 7020) {
        const okTouch = t >= 6020;
        const okSight = t >= 6320;
        this.el.chipLSense.textContent = "TOUCH";
        this.el.chipLState.textContent = okTouch ? "OK" : "CHECKING";
        this.el.chipL.classList.toggle("is-ok", okTouch);

        this.el.chipRSense.textContent = "SIGHT";
        this.el.chipRState.textContent = okSight ? "OK" : "CHECKING";
        this.el.chipR.classList.toggle("is-ok", okSight);
      } else {
        const okHearing = t >= 7240;
        const showSmell = t >= 7640;
        const okRight = showSmell ? t >= 7800 : t >= 7520;

        this.el.chipLSense.textContent = "HEARING";
        this.el.chipLState.textContent = okHearing ? "OK" : "CHECKING";
        this.el.chipL.classList.toggle("is-ok", okHearing);

        this.el.chipRSense.textContent = showSmell ? "SMELL" : "TASTE";
        this.el.chipRState.textContent = okRight ? "OK" : "CHECKING";
        this.el.chipR.classList.toggle("is-ok", okRight);
      }
    }

    const railVisible = t >= 6100 && t <= 11140;
    const railExit = 1 - seg(t, 10940, 11140);
    const unlockTimes = [6050, 6350, 7260, 7540, 7820];
    for (let i = 0; i < this.el.railItems.length; i++) {
      const item = this.el.railItems[i];
      if (!railVisible) {
        item.style.opacity = "0";
        continue;
      }
      const dockP = easeOutCubic(seg(t, unlockTimes[i], unlockTimes[i] + 340));
      const alpha = dockP * railExit;
      item.style.opacity = String(alpha);
      item.style.transform = `translate3d(${((1 - dockP) * 22).toFixed(1)}px, 0, 0)`;

      const spinA = item.querySelector<HTMLElement>(".mini-spin-a");
      const spinB = item.querySelector<HTMLElement>(".mini-spin-b");
      if (spinA)
        spinA.style.transform = `rotate(${(t * 0.08 + i * 36).toFixed(1)}deg)`;
      if (spinB)
        spinB.style.transform = `rotate(${(-t * 0.11 - i * 24).toFixed(1)}deg)`;
    }

    const authOn = t >= 8820 && t <= 11160;
    this.el.actAuth.style.display = authOn ? "flex" : "none";
    if (authOn) {
      const pillOn = t < 9860;
      this.el.langCapsule.style.display = pillOn ? "flex" : "none";
      if (pillOn) {
        const pIn = backOut(seg(t, 8860, 9220));
        const pOut = 1 - seg(t, 9660, 9840);
        const sc =
          parseFloat(this.root.style.getPropertyValue("--sao-scale")) || 1;
        this.el.langCapsule.style.opacity = String(seg(t, 8860, 9040) * pOut);
        this.el.langCapsule.style.transform = `scale(${(lerp(0.88, 1, pIn) * sc).toFixed(3)})`;
        this.el.langCapsule.classList.toggle("is-locked", t >= 9420);
      }

      const cardOn = t >= 9740;
      this.el.loginCard.style.display = cardOn ? "block" : "none";
      if (cardOn) {
        const cIn = easeOutCubic(seg(t, 9760, 10040));
        const cOut = 1 - easeInCubic(seg(t, 10960, 11140));
        const sc =
          parseFloat(this.root.style.getPropertyValue("--sao-scale")) || 1;
        this.el.loginCard.style.opacity = String(cIn * cOut);
        this.el.loginCard.style.transform = `translate3d(0, ${((1 - cIn) * 16).toFixed(1)}px, 0) scale(${(lerp(0.96, 1, cIn) * lerp(1.06, 1, cOut) * Math.max(0.82, sc)).toFixed(3)})`;

        const accStr = this.opts.accountText || "kirito";
        const pwdStr = "••••••••••";
        const accCount = Math.floor(seg(t, 9940, 10300) * accStr.length);
        const pwdCount = Math.floor(seg(t, 10360, 10740) * pwdStr.length);

        this.el.accTyped.textContent = accStr.slice(0, accCount);
        this.el.pwdTyped.textContent = pwdStr.slice(0, pwdCount);

        const blink = Math.floor(t / 160) % 2 === 0 ? "1" : "0.15";
        this.el.accCaret.style.opacity = t >= 9900 && t < 10350 ? blink : "0";
        this.el.pwdCaret.style.opacity = t >= 10350 && t < 10840 ? blink : "0";

        const confirmed = t >= 10840;
        this.el.loginCard.classList.toggle("is-confirmed", confirmed);
        this.el.loginStatus.textContent = confirmed
          ? "LINK AUTHORIZED // READY"
          : "VERIFYING CREDENTIALS";
      }
    }

    const arrOn = t >= 11500;
    this.el.actArrival.style.display = arrOn ? "flex" : "none";
    if (arrOn) {
      const aIn = easeOutCubic(seg(t, 11540, 12120));
      this.el.actArrival.style.opacity = String(aIn);
      this.el.arrivalMain.style.transform = `translate3d(0, ${((1 - aIn) * 12).toFixed(1)}px, 0)`;
      this.el.arrivalMain.style.letterSpacing =
        lerp(0.18, 0.08, aIn).toFixed(3) + "em";
      this.el.arrivalRule.style.width = (aIn * 168).toFixed(1) + "px";
    }
  }

  dismissOverlay(silent = false): void {
    if (this.exited) return;
    this.exited = true;
    this.pause();
    this.sound.stopAll();
    if (!silent && this.currentTimeMs < SAO_DURATION_MS) {
      this.sound.playSaoMenuOpen();
    }
    this.root.classList.add("is-exiting");
    window.clearTimeout(this._exitTimer);
    this._exitTimer = window.setTimeout(
      () => {
        this.root.style.display = "none";
        this.tunnel.hibernate();
        if (!silent) {
          this.opts.onComplete?.();
        }
      },
      silent ? 0 : 720,
    );
  }

  destroy(): void {
    this.pause();
    window.clearTimeout(this._exitTimer);
    this.sound.stopAll();
    window.removeEventListener("resize", this._onResize);
    if (this._onKeyDown) {
      window.removeEventListener("keydown", this._onKeyDown, true);
    }
    this._ro?.disconnect();
    this.tunnel.dispose();
    if (this.root && this.root.parentNode) {
      this.root.parentNode.removeChild(this.root);
    }
  }
}

export function mountSAOLinkStartOverlay(
  options?: SAOLinkStartOptions,
): SAOLinkStartInstance {
  return new SAOLinkStartInstance(document.body, {
    ...options,
    fullscreen: true,
  });
}
