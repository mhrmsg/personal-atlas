import * as THREE from "three";
import {
  CSS3DRenderer,
  CSS3DObject,
} from "three/addons/renderers/CSS3DRenderer.js";
import "./xp-desktop.css";
import type { Locale } from "./content";
import { journey } from "./content";
import type { MillenniumScreenProjection } from "./wilderness";
import {
  XpMascotStage3D,
  type MascotId,
  type XpWindowLedge,
} from "./xp-mascots-3d";

/**
 * Complete Interactive Chinese Windows XP (Luna Blue) Operating System
 * --------------------------------------------------------------------
 * Mounted pixel-accurately inside the 3D HP TCO '03 LCD aperture, paired
 * with the foreground 3D pop-out mascot stage (`大肥鱼`, `Claude`, `GPT`, `Gemini`).
 */

export interface XpDesktopCallbacks {
  onToggleCrtShader: () => void;
  onReplayLinkStart: () => void;
  onReturnToCity: () => void;
  onEnterSaoHiddenGame: () => void;
  onZoomToMonitor?: () => void;
  onAudioToggle: () => void;
  isAudioEnabled: () => boolean;
  onPlaySfx: (
    kind:
      | "click"
      | "open"
      | "close"
      | "minimize"
      | "balloon"
      | "error"
      | "boing"
      | "bubble"
      | "victory",
  ) => void;
  onMusicStateChange: (playing: boolean, trackIndex: number, volume: number) => void;
  onConfigureKeyboard?: (cmd: {
    profile?: "oilking" | "mxblue" | "holypanda";
    colorwayIdx?: number;
    autoType?: boolean | "toggle";
  }) => void;
}

type AppId =
  | "notepad"
  | "realplayer"
  | "ttplayer"
  | "explorer"
  | "oicq"
  | "ranger"
  | "minesweeper"
  | "cs15"
  | "ie6"
  | "meteor";

interface WinState {
  id: AppId;
  titleZh: string;
  titleEn: string;
  iconKey: string;
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
  minimized: boolean;
  maximized: boolean;
  z: number;
  el?: HTMLElement;
}

interface RealTrack {
  file: string;
  badge: string;
  durationSec: number;
  initialSec: number;
  mode: "timemachine" | "spectrum" | "matrix" | "aincrad";
  subtitleZh: string;
  subtitleEn: string;
}

const REAL_TRACKS: RealTrack[] = [
  {
    file: "The.Time.Machine.2002 (梦核微风 BGM)",
    badge: "mpeg",
    durationSec: 5386, // 1:29:46 (matches reference photo!)
    initialSec: 1536, // 25:36 (matches reference photo!)
    mode: "timemachine",
    subtitleZh: "「千禧午后 · 梦核电钢琴与黄铜时光机星环 · 78 BPM」",
    subtitleEn: '"Dreamcore Poolroom Rhodes & 2002 Brass Chronosphere · 78 BPM"',
  },
  {
    file: "Frutiger.Aero-Jelly.Bubbles.2004.wma",
    badge: "wma",
    durationSec: 269,
    initialSec: 68,
    mode: "spectrum",
    subtitleZh: "「果冻气泡 · 千禧开机菜单轻快马林巴律动 · 108 BPM」",
    subtitleEn: '"Frutiger Aero Glassy Marimba & Y2K Menu Groove · 108 BPM"',
  },
  {
    file: "Liminal.Corridor-Dreamcore.1999.mp3",
    badge: "mp3",
    durationSec: 216,
    initialSec: 45,
    mode: "matrix",
    subtitleZh: "「旧梦回廊 · 阈限空间磁带抖动与空旷午后钟琴 · 66 BPM」",
    subtitleEn: '"Liminal Space VHS Tape-Warble Pad & Distant Bells · 66 BPM"',
  },
  {
    file: "Campus.Sunny.Day-MusicBox.2003.flac",
    badge: "flac",
    durationSec: 248,
    initialSec: 32,
    mode: "aincrad",
    subtitleZh: "「微机室的晴天 · 2003 放学后的水晶八音盒 · 74 BPM」",
    subtitleEn: '"2003 Computer Lab Sunset — Crystalline Music Box · 74 BPM"',
  },
];

// ============================================================================
// Crisp Bespoke Y2K / Windows XP Vector Icon Library (Zero Emojis!)
// ============================================================================

function xpSvgIcon(key: string): string {
  switch (key) {
    case "winflag":
      return `<svg viewBox="0 0 24 24" fill="none"><path d="M3 5.5L10.8 4.2V11.2H3V5.5Z" fill="#F2542D"/><path d="M12.2 4L21 2.6V11.2H12.2V4Z" fill="#7AC726"/><path d="M3 12.6H10.8V19.6L3 18.3V12.6Z" fill="#2593F2"/><path d="M12.2 12.6H21V21.2L12.2 19.8V12.6Z" fill="#FFC419"/></svg>`;
    case "shortcut":
      return `<svg viewBox="0 0 10 10" fill="none"><path d="M2 8C2 5.2 3.8 3.6 7.5 3.5M7.5 3.5L5.2 1.6M7.5 3.5L5.2 5.6" stroke="#142C54" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    case "mydocs":
      return `<svg viewBox="0 0 36 36" fill="none"><path d="M4 10C4 8.9 4.9 8 6 8H14L17 11H30C31.1 11 32 11.9 32 13V28C32 29.1 31.1 30 30 30H6C4.9 30 4 29.1 4 28V10Z" fill="#F5B82E" stroke="#9A6408" stroke-width="1.3"/><rect x="10" y="5" width="16" height="15" rx="1.5" fill="#FFFFFF" stroke="#5E7B9C" stroke-width="1.2"/><path d="M13 9H23M13 12.5H23M13 16H19" stroke="#3B73B8" stroke-width="1.3"/><path d="M4 15H32V28C32 29.1 31.1 30 30 30H6C4.9 30 4 29.1 4 28V15Z" fill="#FFD766" fill-opacity="0.88" stroke="#9A6408" stroke-width="1.2"/></svg>`;
    case "mycomp":
      return `<svg viewBox="0 0 36 36" fill="none"><rect x="5" y="5" width="22" height="17" rx="2" fill="#DCE6F5" stroke="#38557E" stroke-width="1.4"/><rect x="7.5" y="7.5" width="17" height="12" fill="#2382E2"/><path d="M7.5 16.5L13 13.5L18 15.5L24.5 11V19.5H7.5V16.5Z" fill="#6FD45B"/><rect x="13" y="22" width="6" height="4" fill="#9BAAC0"/><rect x="9" y="26" width="14" height="3" rx="1" fill="#BCC8DA" stroke="#476085"/><rect x="24" y="13" width="8" height="17" rx="1.5" fill="#E4ECF7" stroke="#38557E" stroke-width="1.3"/><circle cx="28" cy="25" r="1.4" fill="#3CC936"/></svg>`;
    case "network":
      return `<svg viewBox="0 0 36 36" fill="none"><circle cx="18" cy="13" r="8.5" fill="#2E8AE6" stroke="#174A8B" stroke-width="1.3"/><path d="M12 11C15 9 20 9 24 12M11 15.5C15 14 21 14 25 16M18 4.8V21.2" stroke="#99E673" stroke-width="1.4"/><rect x="5" y="19" width="11" height="9" rx="1.4" fill="#DCE6F5" stroke="#355179" stroke-width="1.2"/><rect x="7" y="21" width="7" height="5" fill="#247CE0"/><rect x="20" y="19" width="11" height="9" rx="1.4" fill="#DCE6F5" stroke="#355179" stroke-width="1.2"/><rect x="22" y="21" width="7" height="5" fill="#247CE0"/><path d="M10.5 28V31H25.5V28M18 21.5V31" stroke="#3D5C87" stroke-width="1.5"/></svg>`;
    case "recycle":
      return `<svg viewBox="0 0 36 36" fill="none"><path d="M9 10H27L25 30C24.9 31.1 24 32 22.8 32H13.2C12 32 11.1 31.1 11 30L9 10Z" fill="#CFE7FF" fill-opacity="0.82" stroke="#2D68A8" stroke-width="1.4"/><ellipse cx="18" cy="10" rx="9.5" ry="2.8" fill="#7AB8F5" stroke="#235796" stroke-width="1.3"/><path d="M14.5 18L17.5 15L20 18.5M21 23L18 26L15 22.5" stroke="#269A42" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    case "ttplayer":
      return `<svg viewBox="0 0 36 36" fill="none"><rect x="4" y="4" width="28" height="28" rx="6" fill="#2A5CD6" stroke="#123085" stroke-width="1.5"/><path d="M14 25V11L25 9V23" stroke="#7AF59B" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="11.8" cy="25.2" r="3.2" fill="#7AF59B"/><circle cx="22.8" cy="23.2" r="3.2" fill="#7AF59B"/></svg>`;
    case "ie6":
      return `<svg viewBox="0 0 36 36" fill="none"><path d="M26.5 21.8C25.2 25.8 21.7 28.5 17.2 28.5C11.5 28.5 7.4 24.2 7.4 18.4C7.4 12.4 11.8 8 17.6 8C23.1 8 26.9 11.9 26.9 17.5V19.1H12.8C13.2 22.1 15.1 23.8 17.9 23.8C20.1 23.8 21.7 22.8 22.6 21.1L26.5 21.8ZM13 15.6H21.8C21.5 13.2 19.9 11.8 17.5 11.8C15.1 11.8 13.4 13.2 13 15.6Z" fill="#1E85E8" stroke="#0C4A94" stroke-width="1.1"/><ellipse cx="18" cy="18.2" rx="15.2" ry="5.6" transform="rotate(-28 18 18.2)" stroke="#FFC72C" stroke-width="2.1"/></svg>`;
    case "realplayer":
      return `<svg viewBox="0 0 36 36" fill="none"><circle cx="18" cy="17.5" r="13" fill="#1E74D8" stroke="#0D3C7E" stroke-width="1.4"/><circle cx="18" cy="17.5" r="9.6" fill="#59B2FF"/><path d="M10 27L6.5 32L14 29.2" fill="#1E74D8"/><polygon points="15,12.5 24,17.5 15,22.5" fill="#FFFFFF"/></svg>`;
    case "cs15":
      return `<svg viewBox="0 0 36 36" fill="none"><rect x="4" y="4" width="28" height="28" rx="3" fill="#181A1E" stroke="#E59A24" stroke-width="1.8"/><circle cx="18" cy="11.5" r="3.2" fill="#F5B23A"/><path d="M12.5 27L14.5 19.5L13 15.5L18.5 14.5L23.5 16L27.5 15L27.8 17L22.5 18.2L21.5 27H18.5L17.8 21.5L15.5 27H12.5Z" fill="#F5B23A"/></svg>`;
    case "ra2":
      return `<svg viewBox="0 0 36 36" fill="none"><polygon points="18,3 22,13 33,13 24,20 27.5,31 18,24.5 8.5,31 12,20 3,13 14,13" fill="#D9261C" stroke="#FFD042" stroke-width="1.6"/><circle cx="18" cy="18" r="4.5" fill="#FFD042"/></svg>`;
    case "ranger":
      return `<svg viewBox="0 0 36 36" fill="none"><path d="M18 3L30 8V18.5C30 25.5 24.8 30.6 18 33C11.2 30.6 6 25.5 6 18.5V8L18 3Z" fill="#1D55B8" stroke="#FFD24C" stroke-width="1.8"/><path d="M18 8L21 15H26L21.5 19.5L23.5 27L18 22.8L12.5 27L14.5 19.5L10 15H15L18 8Z" fill="#FFD24C"/></svg>`;
    case "meteor":
      return `<svg viewBox="0 0 36 36" fill="none"><path d="M18 17C12 8 5 9 5 15.5C5 20.5 11 21.5 16 19.5C11 23.5 9 29 13.5 30C17 30.8 18 25 18 21C18 25 19 30.8 22.5 30C27 29 25 23.5 20 19.5C25 21.5 31 20.5 31 15.5C31 9 24 8 18 17Z" fill="#63D8FF" stroke="#174D8C" stroke-width="1.4"/><path d="M18 4V32" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/></svg>`;
    case "oicq":
      return `<svg viewBox="0 0 36 36" fill="none"><ellipse cx="18" cy="19.5" rx="10.5" ry="12" fill="#1D2430"/><ellipse cx="18" cy="21.5" rx="7.2" ry="8.5" fill="#FFFFFF"/><circle cx="15" cy="13.5" r="1.8" fill="#FFFFFF"/><circle cx="21" cy="13.5" r="1.8" fill="#FFFFFF"/><ellipse cx="18" cy="16.8" rx="3.4" ry="1.6" fill="#FFA826"/><path d="M9.5 18.5C14 20.6 22 20.6 26.5 18.5" stroke="#E62E25" stroke-width="3.2" stroke-linecap="round"/><path d="M22.5 19.8L24.5 26.5" stroke="#E62E25" stroke-width="3" stroke-linecap="round"/></svg>`;
    case "mine":
      return `<svg viewBox="0 0 36 36" fill="none"><circle cx="18" cy="18" r="9.5" fill="#2A303C" stroke="#101318" stroke-width="1.5"/><path d="M18 4V32M4 18H32M8 8L28 28M28 8L8 28" stroke="#2A303C" stroke-width="2.4" stroke-linecap="round"/><circle cx="14.8" cy="14.8" r="2.6" fill="#FFFFFF" fill-opacity="0.75"/></svg>`;
    case "mascots":
      return `<svg viewBox="0 0 36 36" fill="none"><circle cx="18" cy="19" r="11.5" fill="#3B8BF5" stroke="#133B7A" stroke-width="1.5"/><ellipse cx="18" cy="22.5" rx="8.2" ry="6" fill="#F5FAFF"/><circle cx="14" cy="17" r="1.8" fill="#0F213D"/><circle cx="22" cy="17" r="1.8" fill="#0F213D"/><path d="M15.5 20.5Q18 22.8 20.5 20.5" stroke="#0F213D" stroke-width="1.5" stroke-linecap="round"/><path d="M27 5L28.6 9.4L33 11L28.6 12.6L27 17L25.4 12.6L21 11L25.4 9.4L27 5Z" fill="#FFB057"/></svg>`;
    case "drive":
      return `<svg viewBox="0 0 32 32" fill="none"><rect x="3" y="12" width="26" height="11" rx="2" fill="#D5DEE8" stroke="#53657D" stroke-width="1.4"/><path d="M6 12L9 7H23L26 12" fill="#E9EFF7" stroke="#53657D" stroke-width="1.3"/><rect x="6" y="16.5" width="13" height="2.4" fill="#7D90A8"/><circle cx="24" cy="17.7" r="1.8" fill="#46D13B"/></svg>`;
    case "acdsee":
      return `<svg viewBox="0 0 36 36" fill="none"><rect x="4" y="6" width="28" height="24" rx="4" fill="#228B3B" stroke="#114F20" stroke-width="1.5"/><path d="M7 18C11 11.5 25 11.5 29 18C25 24.5 11 24.5 7 18Z" fill="#FFFFFF"/><circle cx="18" cy="18" r="4.8" fill="#26A644"/><circle cx="18" cy="18" r="2.2" fill="#102214"/></svg>`;
    case "opera":
      return `<svg viewBox="0 0 36 36" fill="none"><ellipse cx="18" cy="18" rx="12" ry="13.5" fill="#D92323" stroke="#7E0D0D" stroke-width="1.4"/><ellipse cx="18" cy="18" rx="5.5" ry="10.2" fill="#DCE8F8"/></svg>`;
    case "sao":
      return `<svg viewBox="0 0 36 36" fill="none"><rect x="4" y="4" width="28" height="28" rx="5" fill="#132238" stroke="#53C7F0" stroke-width="1.5"/><path d="M9 27L26 10M21 9H27V15M27 27L10 10M15 9H9V15" stroke="#8CEBFF" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><polygon points="18,14 21.5,18 18,22 14.5,18" fill="#FFD36E"/></svg>`;
    case "notepad":
      return `<svg viewBox="0 0 36 36" fill="none"><rect x="6" y="5" width="24" height="27" rx="2.2" fill="#FFFDF6" stroke="#2D5F9A" stroke-width="1.5"/><rect x="6" y="5" width="24" height="6" rx="1.6" fill="#4696E8" stroke="#1E4E8C" stroke-width="1.2"/><path d="M11 3.5V7.5M16 3.5V7.5M21 3.5V7.5M26 3.5V7.5" stroke="#143766" stroke-width="1.7" stroke-linecap="round"/><path d="M10.5 15.5H25.5M10.5 19.5H25.5M10.5 23.5H21.5M10.5 27.5H17.5" stroke="#4D7FB8" stroke-width="1.4" stroke-linecap="round"/></svg>`;
    default:
      return `<svg viewBox="0 0 36 36" fill="none"><rect x="5" y="7" width="26" height="22" rx="3" fill="#4A8DF2" stroke="#1A4B9C" stroke-width="1.5"/><rect x="8" y="11" width="20" height="14" fill="#EAF3FF"/></svg>`;
  }
}

// ============================================================================
// Procedural Y2K Wallpaper Painter (Exact Match to Reference Photo + Bliss!)
// ============================================================================

function paintXpWallpaper(
  canvas: HTMLCanvasElement,
  themeIdx: number,
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  if (themeIdx === 0) {
    // Theme 0: Exact 2004 Reference Photo Wallpaper!
    // Deep cerulean sky -> luminous cyan horizon + Giant Translucent Planet + Floating Laputa Rock Island + Billowing Cumulus Clouds!
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#095bb8");
    sky.addColorStop(0.38, "#1b80d8");
    sky.addColorStop(0.76, "#58b8f2");
    sky.addColorStop(1, "#a7e6ff");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Subtle upper-right stars
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    for (let i = 0; i < 42; i++) {
      const sx = ((i * 173) % 997) / 997;
      const sy = ((i * 311) % 613) / 613;
      if (sy < 0.48) {
        ctx.fillRect(sx * w, sy * h, i % 4 === 0 ? 2 : 1.2, i % 4 === 0 ? 2 : 1.2);
      }
    }

    // Giant translucent glowing moon/planet rising at left-center behind desktop icons
    const px = w * 0.23;
    const py = h * 0.43;
    const pr = w * 0.24;
    ctx.save();
    const planetGlow = ctx.createRadialGradient(
      px - pr * 0.28,
      py - pr * 0.25,
      pr * 0.1,
      px,
      py,
      pr,
    );
    planetGlow.addColorStop(0, "rgba(186, 235, 255, 0.56)");
    planetGlow.addColorStop(0.55, "rgba(92, 185, 248, 0.34)");
    planetGlow.addColorStop(0.92, "rgba(38, 134, 224, 0.18)");
    planetGlow.addColorStop(1, "rgba(26, 118, 214, 0)");
    ctx.fillStyle = planetGlow;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();

    // Crisp sunlit crescent rim arc on the giant planet
    ctx.strokeStyle = "rgba(218, 246, 255, 0.55)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(px, py, pr * 0.96, -Math.PI * 0.85, Math.PI * 0.25);
    ctx.stroke();
    ctx.restore();

    // Floating Laputa-style Sky Rock Island at lower-right (visible below RealPlayer in photo!)
    const ix = w * 0.74;
    const iy = h * 0.71;
    ctx.save();
    // Hanging jagged rock roots / stalactites
    const rockGrad = ctx.createLinearGradient(ix - 60, iy - 35, ix + 60, iy + 85);
    rockGrad.addColorStop(0, "#7b8d98");
    rockGrad.addColorStop(0.45, "#596a78");
    rockGrad.addColorStop(1, "#89b5d6");
    ctx.fillStyle = rockGrad;
    ctx.beginPath();
    ctx.moveTo(ix - 68, iy - 12);
    ctx.lineTo(ix + 64, iy - 14);
    ctx.lineTo(ix + 48, iy + 18);
    ctx.lineTo(ix + 34, iy + 54);
    ctx.lineTo(ix + 22, iy + 28);
    ctx.lineTo(ix + 8, iy + 78);
    ctx.lineTo(ix - 6, iy + 40);
    ctx.lineTo(ix - 20, iy + 68);
    ctx.lineTo(ix - 36, iy + 25);
    ctx.lineTo(ix - 54, iy + 42);
    ctx.closePath();
    ctx.fill();

    // Sunlit green island crown
    ctx.fillStyle = "#6ca878";
    ctx.beginPath();
    ctx.ellipse(ix - 2, iy - 14, 66, 13, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Billowing Sunlit White Cumulus Cloud Sea rising from bottom & right edge
    const drawCloudPuff = (cx: number, cy: number, r: number, alpha: number) => {
      const g = ctx.createRadialGradient(
        cx - r * 0.2,
        cy - r * 0.25,
        r * 0.08,
        cx,
        cy,
        r,
      );
      g.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
      g.addColorStop(0.62, `rgba(235, 248, 255, ${alpha * 0.82})`);
      g.addColorStop(1, "rgba(210, 238, 255, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    };

    const puffs = [
      [0.95, 0.45, 0.16, 0.92],
      [0.89, 0.58, 0.19, 0.94],
      [0.96, 0.74, 0.24, 0.96],
      [0.82, 0.86, 0.22, 0.94],
      [0.64, 0.92, 0.21, 0.90],
      [0.44, 0.93, 0.20, 0.86],
      [0.24, 0.88, 0.19, 0.82],
      [0.10, 0.82, 0.17, 0.78],
    ];
    for (const [ux, uy, ur, a] of puffs) {
      drawCloudPuff(ux * w, uy * h, ur * w, a);
    }
  } else if (themeIdx === 1) {
    // Theme 1: Canonical Windows XP "Bliss" Green Meadow & Sunny Blue Sky
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.65);
    sky.addColorStop(0, "#1c66d6");
    sky.addColorStop(0.6, "#57a3f5");
    sky.addColorStop(1, "#b8dfff");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Fluffy Bliss clouds
    ctx.fillStyle = "rgba(255,255,255,0.86)";
    for (const [cx, cy, rx, ry] of [
      [0.28, 0.34, 0.15, 0.06],
      [0.65, 0.28, 0.19, 0.07],
      [0.82, 0.42, 0.14, 0.05],
    ]) {
      ctx.beginPath();
      ctx.ellipse(cx * w, cy * h, rx * w, ry * h, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rolling verdant Bliss hillside
    const hill = ctx.createLinearGradient(0, h * 0.48, 0, h);
    hill.addColorStop(0, "#66bf2b");
    hill.addColorStop(0.45, "#479c18");
    hill.addColorStop(1, "#2a6e0b");
    ctx.fillStyle = hill;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.56);
    ctx.bezierCurveTo(w * 0.32, h * 0.44, w * 0.65, h * 0.64, w, h * 0.53);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
  } else {
    // Theme 2: Y2K Crystal Cyber Aurora
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#091d42");
    bg.addColorStop(0.5, "#124982");
    bg.addColorStop(1, "#1b8a8f");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    for (let k = 0; k < 3; k++) {
      ctx.strokeStyle = `rgba(${100 + k * 45}, 235, 255, 0.22)`;
      ctx.lineWidth = 28 - k * 7;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 24) {
        const y =
          h * (0.42 + k * 0.1) + Math.sin(x * 0.008 + k * 1.3) * 48;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
}

// ============================================================================
// Main Interactive Windows XP Controller
// ============================================================================

const MHR_CLOUD_WORKS = [
  {
    name: "New API 统一模型网关",
    addr: "api.mhrmsg.com",
    url: "https://api.mhrmsg.com/",
    desc: "多模型路由分发与额度审计网关",
  },
  {
    name: "CPA 代理管控台",
    addr: "cpa.mhrmsg.com",
    url: "https://cpa.mhrmsg.com/management.html",
    desc: "CLI Proxy API 可视化上游凭证池终端",
  },
  {
    name: "Sublink 订阅转换器",
    addr: "sub.mhrmsg.com",
    url: "https://sub.mhrmsg.com/",
    desc: "Clash / Sing-Box 规则编排与在线聚合",
  },
  {
    name: "Cloud Mail 边缘邮局",
    addr: "mail.908155169.xyz",
    url: "https://mail.908155169.xyz/",
    desc: "Cloudflare Workers 私有域名邮箱",
  },
  {
    name: "MHR 完整云端工坊总目录 (14 项)",
    addr: "./projects/",
    url: "./projects/",
    desc: "独立云端服务索引与服务器节点实景快照",
  },
];

export class MillenniumXpSystem {
  private host: HTMLElement;
  private cb: XpDesktopCallbacks;
  private locale: Locale;

  private rootEl!: HTMLDivElement;
  private css3dHostEl!: HTMLDivElement;
  private css3dRenderer!: CSS3DRenderer;
  private css3dScene = new THREE.Scene();
  private css3dCamera = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 45);
  private css3dObject!: CSS3DObject;
  private screenMount!: HTMLDivElement;
  private wallpaperCanvas!: HTMLCanvasElement;
  private iconGridEl!: HTMLDivElement;
  private windowsLayerEl!: HTMLDivElement;
  private taskTabsEl!: HTMLDivElement;
  private startBtnEl!: HTMLButtonElement;
  private startMenuEl!: HTMLDivElement;
  private clockEl!: HTMLElement;
  private balloonEl!: HTMLDivElement;
  private contextMenuEl!: HTMLDivElement;
  private shutdownModalEl!: HTMLDivElement;
  private rubberBandEl!: HTMLDivElement;
  private mascotCanvas!: HTMLCanvasElement;
  private mascotBubbleEl!: HTMLDivElement;

  public mascots3D!: XpMascotStage3D;

  private wallpaperTheme = 0;
  private selectedIconId = "realplayer";
  private topZ = 20;
  private windows = new Map<AppId, WinState>();
  private explorerFolder: "root" | "e_drive" | "d_games" | "docs" | "network" =
    "e_drive";

  // RealPlayer playback state
  private rpPlaying = true;
  private rpTrackIdx = 0;
  private rpCurrentSec = REAL_TRACKS[0].initialSec;
  private rpVolume = 0.78;
  private rpCanvas: HTMLCanvasElement | null = null;
  private rpTitleEl: HTMLElement | null = null;
  private rpCodecEl: HTMLElement | null = null;
  private rpTimeEl: HTMLElement | null = null;
  private rpScrubber: HTMLInputElement | null = null;
  private rpPlayBtn: HTMLButtonElement | null = null;
  private rpSpecBars = new Float32Array(40);
  private rpSpecPeaks = new Float32Array(40);

  // Minesweeper 9x9 state
  private mineCells: {
    mine: boolean;
    open: boolean;
    flag: boolean;
    adj: number;
  }[] = [];
  private mineStarted = false;
  private mineOver = false;
  private mineWon = false;

  // CS 1.5 mini range state
  private csHits = 0;
  private csTargetPos = { x: 52, y: 48 };

  // SwitchLab × Windows XP Notepad Diegetic Screen Typing State
  private npMode: "free" | "verse" = "free";
  private npSwitch: "oilking" | "mxblue" | "holypanda" = "oilking";
  private npColorway = 0;
  private npAutoType = false;
  private npText = "Hello, 2004 Woodland! ";
  private npVerseIdx = 0;
  private npVerseCursor = 0;
  private npVerseErrFlash = false;
  private npLastKey = "READY";
  private npLastSource: "physical" | "virtual3d" | "auto" = "physical";
  private npStrokeCount = 0;
  private npCorrectCount = 0;
  private npFirstStrokeAt = 0;
  private npWpm = 0;
  private npBadgeTimer = 0;
  private npErrTimer = 0;

  // Window Dragging State
  private dragWin: {
    win: WinState;
    startX: number;
    startY: number;
    origLeftPct: number;
    origTopPct: number;
  } | null = null;

  // Desktop Rubber-band Selection
  private rubberStart: { x: number; y: number } | null = null;

  private bubbleTimer = 0;
  private clockTimer = 0;
  private lastScreenW = 0;
  private lastScreenH = 0;
  private lastProj: MillenniumScreenProjection | null = null;

  private _onGlobalPointerMove: (e: PointerEvent) => void;
  private _onGlobalPointerUp: () => void;

  constructor(
    host: HTMLElement,
    locale: Locale,
    callbacks: XpDesktopCallbacks,
  ) {
    this.host = host;
    this.locale = locale;
    this.cb = callbacks;

    this._onGlobalPointerMove = this._handleGlobalMove.bind(this);
    this._onGlobalPointerUp = this._handleGlobalUp.bind(this);

    this._mountDom();
    this.mascots3D = new XpMascotStage3D(this.mascotCanvas, {
      onSpeech: (ev) => {
        this._showMascotSpeechBubble(
          this.locale === "zh" ? ev.nameZh : ev.nameEn,
          ev.accent,
          this.locale === "zh" ? ev.textZh : ev.textEn,
          ev.screenX,
          ev.screenY,
          Boolean(ev.behindCamera),
        );
      },
      onSpeechMove: (sx, sy, behind) => {
        if (this.mascotBubbleEl.dataset.visible === "true") {
          this._positionMascotBubble(sx, sy, behind);
        }
      },
      onPokeSfx: (id, kind) => {
        if (kind === "land") return;
        this.cb.onPlaySfx(id === "fatfish" ? "bubble" : "boing");
      },
    });

    // Boot default XP windows:
    // 1) "本地磁盘 (E:)" minimized in taskbar
    // 2) "RealPlayer: The.Time.Machine.2002" open upper-left & playing Dreamcore BGM
    // 3) "林间试轴记事本.txt - 记事本" open in foreground so 3D keyboard typing streams live onto the XP screen!
    this.openApp("explorer", { minimized: true, silent: true });
    this.openApp("realplayer", { silent: true });
    this.openApp("notepad", { silent: true });

    window.addEventListener("pointermove", this._onGlobalPointerMove);
    window.addEventListener("pointerup", this._onGlobalPointerUp);

    this._updateClock();
    this.clockTimer = window.setInterval(() => this._updateClock(), 15000);
  }

  private t(zh: string, en: string): string {
    return this.locale === "zh" ? zh : en;
  }

  setLocale(loc: Locale): void {
    this.locale = loc;
    this._renderDesktopIcons();
    this._renderTaskbarTabs();
    this._rebuildStartMenu();
  }

  setVisible(vis: boolean): void {
    this.rootEl.hidden = !vis;
    if (!vis && this.mascotBubbleEl) {
      this.mascotBubbleEl.dataset.visible = "false";
    }
    this.mascots3D.setVisible(vis);
  }

  notifyBootComplete(): void {
    // Called right when LINK START dive finishes (or on instant entry)!
    this.mascots3D.triggerBootPopOut(true);
    this.balloonEl.hidden = false;
    this.cb.onPlaySfx("balloon");
    if (this.rpPlaying) {
      this.cb.onMusicStateChange(true, this.rpTrackIdx, this.rpVolume);
    }
  }

  private _mountDom(): void {
    this.rootEl = document.createElement("div");
    this.rootEl.className = "xp-stage-layer";

    this.rootEl.innerHTML = `
      <div class="xp-css3d-host"></div>
      <canvas class="xp-mascot-canvas"></canvas>
    `;
    this.mascotBubbleEl = document.createElement("div");
    this.mascotBubbleEl.className = "xp-mascot-bubble";
    this.mascotBubbleEl.dataset.visible = "false";
    document.body.appendChild(this.mascotBubbleEl);

    this.screenMount = document.createElement("div");
    this.screenMount.className = "xp-screen-mount";
    this.screenMount.dataset.power = "true";
    this.screenMount.dataset.crt = "false";
    this.screenMount.dataset.viewMode = "focus";

    this.screenMount.innerHTML = `
        <div class="xp-desktop-surface">
          <button type="button" class="xp-zoom-shield" aria-label="${this.t("点击推近操作千禧电脑", "Click monitor to zoom in")}"></button>
          <canvas class="xp-wallpaper-canvas" width="1024" height="820"></canvas>
          <div class="xp-rubber-band" hidden></div>
          <div class="xp-icon-grid" role="list"></div>
          <div class="xp-windows-layer"></div>

          <!-- Two-Column Windows XP Luna Start Menu -->
          <div class="xp-start-menu" hidden></div>

          <!-- Pale-Yellow System Tray Balloon -->
          <div class="xp-tray-balloon" hidden>
            <div class="xp-balloon-head">
              <span>${this.t("本地连接 已连接 (100.0 Mbps)", "Local Area Connection (100.0 Mbps)")}</span>
              <button type="button" class="xp-balloon-close" aria-label="Close">×</button>
            </div>
            <div>${this.t("RealPlayer 正在后台放歌。直接敲键盘就能在记事本里打字；点显示器外框可拉远看整张木桌，D 盘里还存着老游戏。", "RealPlayer is playing in the background. Type on your keyboard to write in Notepad, or click the monitor bezel to pull back.")}</div>
          </div>

          <!-- Right-Click Desktop Context Menu -->
          <div class="xp-context-menu" hidden></div>

          <!-- Classic XP Turn Off Computer Overlay -->
          <div class="xp-shutdown-modal" hidden>
            <div class="xp-shutdown-box">
              <div class="xp-shutdown-top">
                <span>${this.t("关闭计算机", "Turn Off Computer")}</span>
                ${xpSvgIcon("winflag")}
              </div>
              <div class="xp-shutdown-choices">
                <button type="button" class="xp-shutdown-choice" data-sd="standby">
                  <span style="background:linear-gradient(180deg,#ffc14d,#d98214)">☾</span>
                  <b>${this.t("重温序幕(S)", "Replay Intro")}</b>
                </button>
                <button type="button" class="xp-shutdown-choice" data-sd="turnoff">
                  <span style="background:linear-gradient(180deg,#f56c51,#c42810)">⏻</span>
                  <b>${this.t("返回城廓(U)", "Return City")}</b>
                </button>
                <button type="button" class="xp-shutdown-choice" data-sd="summon">
                  <span style="background:linear-gradient(180deg,#52c45a,#278a2e)">✦</span>
                  <b>${this.t("召唤小人(R)", "Mascots")}</b>
                </button>
              </div>
              <div class="xp-shutdown-bot">
                <span>Windows XP Professional</span>
                <button type="button" class="xp-tool-btn" data-sd="cancel">${this.t("取消", "Cancel")}</button>
              </div>
            </div>
          </div>

          <!-- Canonical Windows XP Luna Royal-Blue Taskbar -->
          <div class="xp-taskbar">
            <button type="button" class="xp-start-btn" aria-expanded="false">
              ${xpSvgIcon("winflag")}
              <span>${this.t("开始", "start")}</span>
            </button>
            <div class="xp-quick-launch">
              <button type="button" class="xp-ql-btn" data-ql="desktop" title="${this.t("显示桌面", "Show Desktop")}">${xpSvgIcon("mycomp")}</button>
              <button type="button" class="xp-ql-btn" data-ql="notepad" title="${this.t("试轴记事本 · 键盘屏幕联动", "SwitchLab Typing Notepad")}">${xpSvgIcon("notepad")}</button>
              <button type="button" class="xp-ql-btn" data-ql="ie6" title="MHRpedia / IE 6">${xpSvgIcon("ie6")}</button>
              <button type="button" class="xp-ql-btn" data-ql="ttplayer" title="${this.t("千千静听 · 梦核电台", "TTPlayer Dreamcore BGM")}">${xpSvgIcon("ttplayer")}</button>
              <button type="button" class="xp-ql-btn" data-ql="mascots" title="${this.t("召唤 3D 萌宠起跳", "Summon 3D Mascots")}">${xpSvgIcon("mascots")}</button>
            </div>
            <div class="xp-task-tabs"></div>
            <span class="xp-lang-badge">CH</span>
            <div class="xp-systray">
              <button type="button" class="xp-tray-icon" data-tray="mascots" title="${this.t("全员 3D 小人欢呼", "3D Mascot Party")}">${xpSvgIcon("mascots")}</button>
              <button type="button" class="xp-tray-icon" data-tray="crt" title="${this.t("切换 CRT 扫描线后期滤镜", "Toggle CRT Subpixel Shader")}">
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="1.5" y="2.5" width="13" height="9.5" rx="1.2"/><path d="M5 14H11M8 12V14M4 6H12M4 8.5H12"/></svg>
              </button>
              <button type="button" class="xp-tray-icon" data-tray="audio" title="${this.t("切换梦核音乐与系统声效", "Toggle Dreamcore BGM & Audio")}">
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M2.5 6H5.2L9 3V13L5.2 10H2.5V6Z" fill="currentColor" fill-opacity="0.35"/><path d="M11.3 5.2C12.4 6.5 12.4 9.5 11.3 10.8M13.2 3.6C15 5.8 15 10.2 13.2 12.4"/></svg>
              </button>
              <span class="xp-tray-clock">15:00</span>
            </div>
          </div>

          <div class="xp-lcd-glass-fx"></div>
        </div>
    `;

    this.host.appendChild(this.rootEl);

    this.css3dHostEl = this.rootEl.querySelector(".xp-css3d-host")!;
    this.css3dRenderer = new CSS3DRenderer();
    this.css3dRenderer.setSize(window.innerWidth, window.innerHeight);
    this.css3dRenderer.domElement.style.pointerEvents = "none";
    this.css3dHostEl.appendChild(this.css3dRenderer.domElement);

    this.css3dObject = new CSS3DObject(this.screenMount);
    const scaleX = (0.60 + 0.004) / 1024;
    const scaleY = (0.479 + 0.004) / 820;
    this.css3dObject.scale.set(scaleX, scaleY, scaleX);
    this.css3dObject.position.set(0, 0.4194, -0.1582);
    this.css3dObject.rotation.set(-3.05 * (Math.PI / 180), 0, 0);
    this.css3dScene.add(this.css3dObject);

    this.screenMount
      .querySelector<HTMLButtonElement>(".xp-zoom-shield")
      ?.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this.cb.onPlaySfx("click");
        this.cb.onZoomToMonitor?.();
      });

    this.wallpaperCanvas = this.screenMount.querySelector(".xp-wallpaper-canvas")!;
    this.iconGridEl = this.screenMount.querySelector(".xp-icon-grid")!;
    this.windowsLayerEl = this.screenMount.querySelector(".xp-windows-layer")!;
    this.taskTabsEl = this.screenMount.querySelector(".xp-task-tabs")!;
    this.startBtnEl = this.screenMount.querySelector(".xp-start-btn")!;
    this.startMenuEl = this.screenMount.querySelector(".xp-start-menu")!;
    this.clockEl = this.screenMount.querySelector(".xp-tray-clock")!;
    this.balloonEl = this.screenMount.querySelector(".xp-tray-balloon")!;
    this.contextMenuEl = this.screenMount.querySelector(".xp-context-menu")!;
    this.shutdownModalEl = this.screenMount.querySelector(".xp-shutdown-modal")!;
    this.rubberBandEl = this.screenMount.querySelector(".xp-rubber-band")!;
    this.mascotCanvas = this.rootEl.querySelector(".xp-mascot-canvas")!;

    paintXpWallpaper(this.wallpaperCanvas, this.wallpaperTheme);
    this._renderDesktopIcons();
    this._rebuildStartMenu();
    this._rebuildContextMenu();
    this._bindDesktopEvents();
  }

  private _renderDesktopIcons(): void {
    const items: {
      id: string;
      labelZh: string;
      labelEn: string;
      icon: string;
      shortcut?: boolean;
      action: () => void;
    }[] = [
      {
        id: "mydocs",
        labelZh: "我的文档",
        labelEn: "My Documents",
        icon: "mydocs",
        action: () => {
          this.explorerFolder = "docs";
          this.openApp("explorer");
        },
      },
      {
        id: "mycomp",
        labelZh: "我的电脑",
        labelEn: "My Computer",
        icon: "mycomp",
        action: () => {
          this.explorerFolder = "root";
          this.openApp("explorer");
        },
      },
      {
        id: "network",
        labelZh: "网上邻居",
        labelEn: "My Network",
        icon: "network",
        action: () => {
          this.explorerFolder = "network";
          this.openApp("explorer");
        },
      },
      {
        id: "recycle",
        labelZh: "回收站",
        labelEn: "Recycle Bin",
        icon: "recycle",
        action: () => {
          this.mascots3D.pokeMascotById(
            "claude",
            "回收站已经清空得干干净净啦！",
            "Recycle Bin is squeaky clean!",
          );
        },
      },
      {
        id: "ie6",
        labelZh: "MHRpedia 百科",
        labelEn: "MHRpedia (IE6)",
        icon: "ie6",
        action: () => this.openApp("ie6"),
      },
      {
        id: "ttplayer",
        labelZh: "千千静听·梦核",
        labelEn: "Dreamcore BGM",
        icon: "ttplayer",
        shortcut: true,
        action: () => this.openApp("ttplayer"),
      },
      {
        id: "acdsee",
        labelZh: "ACDSee 5.0",
        labelEn: "ACDSee 5.0",
        icon: "acdsee",
        shortcut: true,
        action: () => {
          this.wallpaperTheme = (this.wallpaperTheme + 1) % 3;
          paintXpWallpaper(this.wallpaperCanvas, this.wallpaperTheme);
          this.cb.onPlaySfx("click");
          this.mascots3D.pokeMascotById(
            "gemini",
            "ACDSee 已为你切换千禧桌面壁纸✦",
            "ACDSee cycled your Y2K desktop wallpaper!",
          );
        },
      },
      {
        id: "cs15",
        labelZh: "反恐精英CS 1.5中文版",
        labelEn: "Counter-Strike 1.5",
        icon: "cs15",
        shortcut: true,
        action: () => this.openApp("cs15"),
      },
      {
        id: "opera",
        labelZh: "Opera",
        labelEn: "Opera 7.5",
        icon: "opera",
        shortcut: true,
        action: () => this.openApp("ie6"),
      },
      {
        id: "ranger",
        labelZh: "金山游侠V",
        labelEn: "Kingsoft Ranger V",
        icon: "ranger",
        shortcut: true,
        action: () => this.openApp("ranger"),
      },
      {
        id: "meteor",
        labelZh: "流星蝴蝶剑",
        labelEn: "Meteor Blade",
        icon: "meteor",
        shortcut: true,
        action: () => this.openApp("meteor"),
      },
      {
        id: "realplayer",
        labelZh: "RealPlayer",
        labelEn: "RealPlayer",
        icon: "realplayer",
        shortcut: true,
        action: () => this.openApp("realplayer"),
      },
      {
        id: "mine",
        labelZh: "经典扫雷",
        labelEn: "Minesweeper",
        icon: "mine",
        shortcut: true,
        action: () => this.openApp("minesweeper"),
      },
      {
        id: "ra2",
        labelZh: "Red Alert 2",
        labelEn: "Red Alert 2",
        icon: "ra2",
        shortcut: true,
        action: () => {
          this.explorerFolder = "d_games";
          this.openApp("explorer");
        },
      },
      {
        id: "notepad",
        labelZh: "试轴记事本",
        labelEn: "SwitchLab Pad",
        icon: "notepad",
        shortcut: true,
        action: () => this.openApp("notepad"),
      },
      {
        id: "oicq",
        labelZh: "OICQ 伙伴群聊",
        labelEn: "OICQ AI Chat",
        icon: "oicq",
        shortcut: true,
        action: () => this.openApp("oicq"),
      },
      {
        id: "mascots",
        labelZh: "桌面伙伴集合",
        labelEn: "Desktop Buddies",
        icon: "mascots",
        shortcut: true,
        action: () => this.mascots3D.summonOrCelebrateAll(),
      },
    ];

    this.iconGridEl.innerHTML = items
      .map(
        (item) => `
      <button type="button" class="xp-desktop-icon ${this.selectedIconId === item.id ? "is-selected" : ""}" data-icon-id="${item.id}" role="listitem">
        <span class="xp-icon-art">
          ${xpSvgIcon(item.icon)}
          ${item.shortcut ? `<i class="xp-shortcut-badge">${xpSvgIcon("shortcut")}</i>` : ""}
        </span>
        <span class="xp-icon-label">${this.locale === "zh" ? item.labelZh : item.labelEn}</span>
      </button>
    `,
      )
      .join("");

    let lastClickId = "";
    let lastClickAt = 0;

    this.iconGridEl
      .querySelectorAll<HTMLButtonElement>(".xp-desktop-icon")
      .forEach((btn) => {
        const id = btn.dataset.iconId!;
        const def = items.find((x) => x.id === id)!;
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          this.selectedIconId = id;
          this.iconGridEl
            .querySelectorAll(".xp-desktop-icon")
            .forEach((b) => b.classList.toggle("is-selected", b === btn));
          this._closeMenus();

          const now = performance.now();
          const isTouch = window.matchMedia("(pointer: coarse)").matches;
          if (isTouch || (lastClickId === id && now - lastClickAt < 460)) {
            lastClickId = "";
            def.action();
          } else {
            lastClickId = id;
            lastClickAt = now;
            this.cb.onPlaySfx("click");
          }
        });
      });
  }

  private _rebuildStartMenu(): void {
    this.startMenuEl.innerHTML = `
      <div class="xp-start-header">
        <div class="xp-user-avatar">${xpSvgIcon("mascots")}</div>
        <div>
          <strong>MHR // Administrator</strong>
        </div>
      </div>
      <div class="xp-start-columns">
        <div class="xp-start-col-left">
          <button type="button" class="xp-start-item" data-sm="notepad">
            ${xpSvgIcon("notepad")}
            <span><b>${this.t("试轴记事本 (SwitchLab)", "SwitchLab Typing Notepad")}</b><small>${this.t("3D 机械键盘 ↔ 屏幕实时打字", "Live 3D Keyboard Screen Typing")}</small></span>
          </button>
          <button type="button" class="xp-start-item" data-sm="ie6">
            ${xpSvgIcon("ie6")}
            <span><b>Internet Explorer</b><small>${this.t("千禧冲浪与站点导航", "Millennium Web Portal")}</small></span>
          </button>
          <button type="button" class="xp-start-item" data-sm="realplayer">
            ${xpSvgIcon("realplayer")}
            <span><b>RealPlayer 10</b><small>The.Time.Machine.2002</small></span>
          </button>
          <button type="button" class="xp-start-item" data-sm="oicq">
            ${xpSvgIcon("oicq")}
            <span><b>${this.t("OICQ 2004 (AI 美少女群)", "OICQ 2004 Anime Chat")}</b><small>${this.t("DeepSeek女仆 · Claude · GPT白龙", "Chat with 3D Anime Girls")}</small></span>
          </button>
          <div class="xp-start-sep"></div>
          <button type="button" class="xp-start-item" data-sm="ranger">
            ${xpSvgIcon("ranger")}
            <span><b>${this.t("金山游侠 V 修改器", "Kingsoft Ranger V")}</b><small>${this.t("修改女仆手办倍率与蹦迪", "Live 3D Figure Cheats")}</small></span>
          </button>
          <button type="button" class="xp-start-item" data-sm="cs15">
            ${xpSvgIcon("cs15")}
            <span><b>${this.t("反恐精英 CS 1.5", "Counter-Strike 1.5")}</b></span>
          </button>
          <button type="button" class="xp-start-item" data-sm="meteor">
            ${xpSvgIcon("meteor")}
            <span><b>${this.t("流星蝴蝶剑.net", "Meteor Butterfly Blade")}</b></span>
          </button>
          <button type="button" class="xp-start-item" data-sm="sao_hidden">
            ${xpSvgIcon("sao")}
            <span><b>${this.t("刀剑神域 · 第74层 (隐藏秘境)", "SAO Floor 74 (Hidden Game)")}</b></span>
          </button>
        </div>
        <div class="xp-start-col-right">
          <button type="button" class="xp-start-item" data-sm="docs">
            ${xpSvgIcon("mydocs")}
            <span><b>${this.t("我的文档", "My Documents")}</b></span>
          </button>
          <button type="button" class="xp-start-item" data-sm="mycomp">
            ${xpSvgIcon("mycomp")}
            <span><b>${this.t("我的电脑", "My Computer")}</b></span>
          </button>
          <button type="button" class="xp-start-item" data-sm="edrive">
            ${xpSvgIcon("drive")}
            <span><b>${this.t("MHR 云端工坊 (E:)", "MHR Cloud Works (E:)")}</b></span>
          </button>
          <div class="xp-start-sep"></div>
          <button type="button" class="xp-start-item" data-sm="mascots">
            ${xpSvgIcon("mascots")}
            <span><b>${this.t("召唤全员二次元美少女", "Summon 3D Anime Girls")}</b></span>
          </button>
          <button type="button" class="xp-start-item" data-sm="wallpaper">
            ${xpSvgIcon("acdsee")}
            <span><b>${this.t("切换千禧桌面壁纸", "Switch XP Wallpaper")}</b></span>
          </button>
          <button type="button" class="xp-start-item" data-sm="crt">
            ${xpSvgIcon("network")}
            <span><b>${this.t("显像管/扫描线滤镜", "CRT Subpixel Shader")}</b></span>
          </button>
        </div>
      </div>
      <div class="xp-start-footer">
        <button type="button" class="xp-footer-act" data-sm="redive">
          <span class="xp-footer-badge is-logoff">⇄</span>
          <span>${this.t("重温序幕(L)", "Replay Intro")}</span>
        </button>
        <button type="button" class="xp-footer-act" data-sm="shutdown">
          <span class="xp-footer-badge is-shutdown">⏻</span>
          <span>${this.t("关闭计算机(U)", "Turn Off")}</span>
        </button>
      </div>
    `;

    this.startMenuEl
      .querySelectorAll<HTMLButtonElement>("[data-sm]")
      .forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const cmd = btn.dataset.sm!;
          this._closeMenus();
          switch (cmd) {
            case "notepad":
            case "ie6":
            case "realplayer":
            case "oicq":
            case "ranger":
            case "cs15":
            case "meteor":
            case "minesweeper":
              this.openApp(cmd);
              break;
            case "docs":
              this.explorerFolder = "docs";
              this.openApp("explorer");
              break;
            case "mycomp":
              this.explorerFolder = "root";
              this.openApp("explorer");
              break;
            case "edrive":
              this.explorerFolder = "e_drive";
              this.openApp("explorer");
              break;
            case "mascots":
              this.mascots3D.summonOrCelebrateAll();
              break;
            case "sao_hidden":
              this.cb.onEnterSaoHiddenGame();
              break;
            case "wallpaper":
              this.wallpaperTheme = (this.wallpaperTheme + 1) % 3;
              paintXpWallpaper(this.wallpaperCanvas, this.wallpaperTheme);
              this.cb.onPlaySfx("click");
              break;
            case "crt":
              this.cb.onToggleCrtShader();
              break;
            case "redive":
              this.cb.onReplayLinkStart();
              break;
            case "shutdown":
              this.shutdownModalEl.hidden = false;
              this.screenMount.dataset.shuttingDown = "true";
              this.cb.onPlaySfx("open");
              break;
          }
        });
      });
  }

  private _rebuildContextMenu(): void {
    this.contextMenuEl.innerHTML = `
      <button type="button" data-ctx="refresh">${this.t("刷新桌面 (E)", "Refresh Desktop")}</button>
      <button type="button" data-ctx="mascots">${this.t("召唤全员 3D 小人起跳", "Summon 3D Mascots!")}</button>
      <button type="button" data-ctx="ranger">${this.t("打开 金山游侠V 修改器", "Open Kingsoft Ranger V")}</button>
      <button type="button" data-ctx="oicq">${this.t("打开 OICQ 伙伴群聊", "Open OICQ AI Group Chat")}</button>
      <button type="button" data-ctx="crt">${this.t("切换 CRT 扫描线后期滤镜", "Toggle CRT Subpixel Shader")}</button>
      <button type="button" data-ctx="wallpaper">${this.t("属性(R) · 更换千禧壁纸", "Properties · Next Wallpaper")}</button>
    `;
    this.contextMenuEl
      .querySelectorAll<HTMLButtonElement>("[data-ctx]")
      .forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const act = btn.dataset.ctx!;
          this._closeMenus();
          if (act === "refresh") {
            this.cb.onPlaySfx("click");
            this.iconGridEl.style.opacity = "0.25";
            setTimeout(() => {
              this.iconGridEl.style.opacity = "1";
            }, 90);
          } else if (act === "mascots") {
            this.mascots3D.summonOrCelebrateAll();
          } else if (act === "ranger") {
            this.openApp("ranger");
          } else if (act === "oicq") {
            this.openApp("oicq");
          } else if (act === "crt") {
            this.cb.onToggleCrtShader();
          } else if (act === "wallpaper") {
            this.wallpaperTheme = (this.wallpaperTheme + 1) % 3;
            paintXpWallpaper(this.wallpaperCanvas, this.wallpaperTheme);
            this.cb.onPlaySfx("click");
          }
        });
      });
  }

  private _bindDesktopEvents(): void {
    // Start button toggle
    this.startBtnEl.addEventListener("click", (e) => {
      e.stopPropagation();
      const opening = this.startMenuEl.hidden;
      this._closeMenus();
      this.startMenuEl.hidden = !opening;
      this.startBtnEl.setAttribute("aria-expanded", String(opening));
      this.cb.onPlaySfx("click");
    });

    // Quick launch (inside screenMount CSS3DObject!)
    this.screenMount
      .querySelectorAll<HTMLButtonElement>("[data-ql]")
      .forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          this._closeMenus();
          const ql = btn.dataset.ql!;
          if (ql === "desktop") {
            const anyVisible = [...this.windows.values()].some(
              (w) => !w.minimized,
            );
            this.windows.forEach((w) => {
              w.minimized = anyVisible;
              if (w.el) w.el.style.display = w.minimized ? "none" : "flex";
            });
            this._renderTaskbarTabs();
            this.cb.onPlaySfx("minimize");
          } else if (ql === "mascots") {
            this.mascots3D.summonOrCelebrateAll();
          } else {
            this.openApp(ql as AppId);
          }
        });
      });

    // System tray buttons (inside screenMount CSS3DObject!)
    this.screenMount
      .querySelectorAll<HTMLButtonElement>("[data-tray]")
      .forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const kind = btn.dataset.tray!;
          if (kind === "mascots") {
            this.mascots3D.summonOrCelebrateAll();
          } else if (kind === "crt") {
            this.cb.onToggleCrtShader();
          } else if (kind === "audio") {
            this.cb.onAudioToggle();
          }
        });
      });

    // Balloon close
    this.balloonEl
      .querySelector(".xp-balloon-close")!
      .addEventListener("click", (e) => {
        e.stopPropagation();
        this.balloonEl.hidden = true;
      });

    // Shutdown modal choices
    this.shutdownModalEl
      .querySelectorAll<HTMLButtonElement>("[data-sd]")
      .forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const sd = btn.dataset.sd!;
          this.shutdownModalEl.hidden = true;
          this.screenMount.dataset.shuttingDown = "false";
          if (sd === "turnoff") {
            this.cb.onReturnToCity();
          } else if (sd === "standby") {
            this.cb.onReplayLinkStart();
          } else if (sd === "summon") {
            this.mascots3D.summonOrCelebrateAll();
          }
        });
      });

    // Wallpaper click / rubber-band selection / right-click context menu
    this.wallpaperCanvas.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      this._closeMenus();
      this.selectedIconId = "";
      this.iconGridEl
        .querySelectorAll(".xp-desktop-icon")
        .forEach((b) => b.classList.remove("is-selected"));
      const rect = this.screenMount.getBoundingClientRect();
      this.rubberStart = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
    });

    this.screenMount.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.startMenuEl.hidden = true;
      this.startBtnEl.setAttribute("aria-expanded", "false");
      const rect = this.screenMount.getBoundingClientRect();
      const x = Math.min(rect.width - 175, Math.max(4, e.clientX - rect.left));
      const y = Math.min(rect.height - 180, Math.max(4, e.clientY - rect.top));
      this.contextMenuEl.style.left = `${x}px`;
      this.contextMenuEl.style.top = `${y}px`;
      this.contextMenuEl.hidden = false;
    });
  }

  private _closeMenus(): void {
    this.startMenuEl.hidden = true;
    this.startBtnEl.setAttribute("aria-expanded", "false");
    this.contextMenuEl.hidden = true;
  }

  // ==========================================================================
  // Window Manager (Focus, Drag, Minimize, Maximize, Close)
  // ==========================================================================

  openApp(
    id: AppId,
    opts?: { minimized?: boolean; silent?: boolean },
  ): void {
    const existing = this.windows.get(id);
    if (existing) {
      existing.minimized = opts?.minimized ?? false;
      existing.z = ++this.topZ;
      if (existing.el) {
        existing.el.style.display = existing.minimized ? "none" : "flex";
        existing.el.style.zIndex = String(existing.z);
      }
      if (id === "explorer" && existing.el) {
        this._populateExplorerBody(
          existing.el.querySelector(".xp-win-body")!,
        );
      }
      if (id === "ranger" && existing.el) {
        this._populateRangerBody(existing.el.querySelector(".xp-win-body")!);
      }
      if (id === "notepad" && existing.el) {
        this._syncNotepadDom();
      }
      this._syncActiveWindowChrome();
      this._renderTaskbarTabs();
      if (!opts?.silent) this.cb.onPlaySfx("open");
      return;
    }

    const presets: Record<
      AppId,
      Omit<WinState, "id" | "minimized" | "maximized" | "z">
    > = {
      notepad: {
        titleZh: "林间试轴打字台.txt - 记事本 (SwitchLab × Clicks)",
        titleEn: "Woodland_SwitchLab.txt - Notepad",
        iconKey: "notepad",
        leftPct: 23,
        topPct: 20,
        widthPct: 73,
        heightPct: 70,
      },
      realplayer: {
        titleZh: "RealPlayer: The.Time.Machine.2002",
        titleEn: "RealPlayer: The.Time.Machine.2002",
        iconKey: "realplayer",
        leftPct: 12,
        topPct: 4,
        widthPct: 52,
        heightPct: 52,
      },
      ttplayer: {
        titleZh: "千千静听 4.6 · 梦核与千禧合成器电台",
        titleEn: "TTPlayer 4.6 · Dreamcore & Y2K Synth Radio",
        iconKey: "ttplayer",
        leftPct: 24,
        topPct: 14,
        widthPct: 54,
        heightPct: 64,
      },
      explorer: {
        titleZh: "本地磁盘 (E:) · MHR 云端工坊",
        titleEn: "Local Disk (E:) · MHR Cloud Works",
        iconKey: "mycomp",
        leftPct: 15,
        topPct: 9,
        widthPct: 68,
        heightPct: 72,
      },
      oicq: {
        titleZh: "OICQ 2004 · 千禧 AI 桌面伙伴群 (4人在线)",
        titleEn: "OICQ 2004 · Millennium AI Mascot Group (4 Online)",
        iconKey: "oicq",
        leftPct: 22,
        topPct: 10,
        widthPct: 58,
        heightPct: 72,
      },
      ranger: {
        titleZh: "金山游侠 V · 3D 萌宠与着色器内存修改器",
        titleEn: "Kingsoft Ranger V · 3D Mascot & Shader Memory Hacker",
        iconKey: "ranger",
        leftPct: 20,
        topPct: 14,
        widthPct: 60,
        heightPct: 66,
      },
      minesweeper: {
        titleZh: "扫雷 (Minesweeper)",
        titleEn: "Minesweeper",
        iconKey: "mine",
        leftPct: 33,
        topPct: 13,
        widthPct: 36,
        heightPct: 68,
      },
      cs15: {
        titleZh: "反恐精英 CS 1.5 中文版 · Dust2 反应靶场",
        titleEn: "Counter-Strike 1.5 · Dust2 Reflex Range",
        iconKey: "cs15",
        leftPct: 21,
        topPct: 12,
        widthPct: 60,
        heightPct: 68,
      },
      ie6: {
        titleZh: "好123千禧网址之家 - Microsoft Internet Explorer",
        titleEn: "Millennium Web Portal - Microsoft Internet Explorer",
        iconKey: "ie6",
        leftPct: 14,
        topPct: 8,
        widthPct: 72,
        heightPct: 76,
      },
      meteor: {
        titleZh: "流星蝴蝶剑.net · 威震八方出招试炼",
        titleEn: "Meteor Butterfly & Sword.net · Combo Dojo",
        iconKey: "meteor",
        leftPct: 23,
        topPct: 14,
        widthPct: 56,
        heightPct: 64,
      },
    };

    const p = presets[id];
    const win: WinState = {
      id,
      ...p,
      minimized: opts?.minimized ?? false,
      maximized: false,
      z: ++this.topZ,
    };

    const el = document.createElement("section");
    el.className = `xp-window ${id === "realplayer" ? "is-realplayer" : ""}`;
    el.style.left = `${win.leftPct}%`;
    el.style.top = `${win.topPct}%`;
    el.style.width = `${win.widthPct}%`;
    el.style.height = `${win.heightPct}%`;
    el.style.zIndex = String(win.z);
    if (win.minimized) el.style.display = "none";

    win.el = el;
    this.windows.set(id, win);

    if (id === "realplayer") {
      this._buildRealPlayerWindow(win, el);
    } else {
      this._buildStandardLunaWindow(win, el);
    }

    el.addEventListener("pointerdown", () => {
      this._closeMenus();
      this._focusWindow(win.id);
    });

    this.windowsLayerEl.appendChild(el);
    this._syncActiveWindowChrome();
    this._renderTaskbarTabs();
    if (!opts?.silent) this.cb.onPlaySfx("open");
  }

  private _focusWindow(id: AppId): void {
    const win = this.windows.get(id);
    if (!win) return;
    win.minimized = false;
    win.z = ++this.topZ;
    if (win.el) {
      win.el.style.display = "flex";
      win.el.style.zIndex = String(win.z);
    }
    this._syncActiveWindowChrome();
    this._renderTaskbarTabs();
  }

  private _closeWindow(id: AppId): void {
    const win = this.windows.get(id);
    if (!win) return;
    if (id === "realplayer") {
      this.rpPlaying = false;
      this.rpCanvas = null;
      this.cb.onMusicStateChange(false, this.rpTrackIdx, this.rpVolume);
    }
    win.el?.remove();
    this.windows.delete(id);
    this._syncActiveWindowChrome();
    this._renderTaskbarTabs();
    this.cb.onPlaySfx("close");
  }

  private _syncActiveWindowChrome(): void {
    let highest: WinState | null = null;
    for (const w of this.windows.values()) {
      if (!w.minimized && (!highest || w.z > highest.z)) highest = w;
    }
    for (const w of this.windows.values()) {
      w.el?.classList.toggle("is-inactive", w !== highest);
      w.el?.classList.toggle("is-maximized", w.maximized);
    }
  }

  private _renderTaskbarTabs(): void {
    let highest: WinState | null = null;
    for (const w of this.windows.values()) {
      if (!w.minimized && (!highest || w.z > highest.z)) highest = w;
    }

    this.taskTabsEl.innerHTML = [...this.windows.values()]
      .map((w) => {
        const active = w === highest && !w.minimized;
        const label = this.locale === "zh" ? w.titleZh : w.titleEn;
        return `
          <button type="button" class="xp-task-tab ${active ? "is-active" : ""}" data-tab="${w.id}">
            ${xpSvgIcon(w.iconKey)}
            <span>${label}</span>
          </button>
        `;
      })
      .join("");

    this.taskTabsEl
      .querySelectorAll<HTMLButtonElement>("[data-tab]")
      .forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          this._closeMenus();
          const id = btn.dataset.tab as AppId;
          const win = this.windows.get(id);
          if (!win) return;
          if (!win.minimized && win === highest) {
            win.minimized = true;
            if (win.el) win.el.style.display = "none";
            this.cb.onPlaySfx("minimize");
            this._syncActiveWindowChrome();
            this._renderTaskbarTabs();
          } else {
            this._focusWindow(id);
            this.cb.onPlaySfx("click");
          }
        });
      });
  }

  private _bindTitlebarDrag(handle: HTMLElement, win: WinState): void {
    handle.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || (e.target as HTMLElement).closest("button")) return;
      if (win.maximized) return;
      this._focusWindow(win.id);
      this.dragWin = {
        win,
        startX: e.clientX,
        startY: e.clientY,
        origLeftPct: win.leftPct,
        origTopPct: win.topPct,
      };
    });
    handle.addEventListener("dblclick", (e) => {
      if ((e.target as HTMLElement).closest("button")) return;
      win.maximized = !win.maximized;
      this._syncActiveWindowChrome();
      this.cb.onPlaySfx("click");
    });
  }

  private _handleGlobalMove(e: PointerEvent): void {
    if (this.dragWin) {
      const rect = this.screenMount.getBoundingClientRect();
      const dxPct = ((e.clientX - this.dragWin.startX) / Math.max(1, rect.width)) * 100;
      const dyPct = ((e.clientY - this.dragWin.startY) / Math.max(1, rect.height)) * 100;
      const w = this.dragWin.win;
      w.leftPct = Math.max(-15, Math.min(82, this.dragWin.origLeftPct + dxPct));
      w.topPct = Math.max(0, Math.min(82, this.dragWin.origTopPct + dyPct));
      if (w.el) {
        w.el.style.left = `${w.leftPct}%`;
        w.el.style.top = `${w.topPct}%`;
      }
      return;
    }

    if (this.rubberStart) {
      const rect = this.screenMount.getBoundingClientRect();
      const cx = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
      const cy = Math.max(0, Math.min(rect.height - 30, e.clientY - rect.top));
      const left = Math.min(this.rubberStart.x, cx);
      const top = Math.min(this.rubberStart.y, cy);
      const width = Math.abs(cx - this.rubberStart.x);
      const height = Math.abs(cy - this.rubberStart.y);
      if (width > 4 || height > 4) {
        this.rubberBandEl.hidden = false;
        this.rubberBandEl.style.left = `${left}px`;
        this.rubberBandEl.style.top = `${top}px`;
        this.rubberBandEl.style.width = `${width}px`;
        this.rubberBandEl.style.height = `${height}px`;
      }
    }
  }

  private _handleGlobalUp(): void {
    this.dragWin = null;
    if (this.rubberStart) {
      this.rubberStart = null;
      this.rubberBandEl.hidden = true;
    }
  }

  // ==========================================================================
  // Application 1: Canonical 2004 RealPlayer ("The.Time.Machine.2002")
  // ==========================================================================

  private _buildRealPlayerWindow(win: WinState, el: HTMLElement): void {
    const trk = REAL_TRACKS[this.rpTrackIdx];
    el.innerHTML = `
      <header class="rp-header">
        <div class="rp-brand-menus">
          <span class="rp-logo">${xpSvgIcon("realplayer")}<span>realPlayer</span></span>
          <nav class="rp-menubar" aria-label="RealPlayer Menus">
            <span data-rp-menu="next">${this.t("文件(F)", "File")}</span>
            <span data-rp-menu="crt">${this.t("视图(V)", "View")}</span>
            <span data-rp-menu="play">${this.t("播放(P)", "Play")}</span>
            <span data-rp-menu="oicq">${this.t("收藏夹(A)", "Favorites")}</span>
            <span data-rp-menu="ranger">${this.t("工具(T)", "Tools")}</span>
            <span data-rp-menu="mascots">${this.t("帮助(H)", "Help")}</span>
          </nav>
        </div>
        <div class="rp-win-btns">
          <button type="button" data-win-act="min" aria-label="Minimize">_</button>
          <button type="button" data-win-act="max" aria-label="Maximize">□</button>
          <button type="button" data-win-act="close" aria-label="Close">×</button>
        </div>
      </header>
      <div class="rp-viewport">
        <canvas class="rp-video-canvas" width="780" height="360"></canvas>
        <div class="rp-track-overlay">
          ${REAL_TRACKS.map((t, idx) => `<button type="button" class="rp-track-pill ${idx === this.rpTrackIdx ? "is-active" : ""}" data-rp-trk="${idx}">0${idx + 1}</button>`).join("")}
        </div>
      </div>
      <div class="rp-lime-bar">
        <div class="rp-now-left">
          <span class="rp-now-badge">▶ ${this.t("现在播放", "Now Playing")}</span>
          <span class="rp-track-title">▶ ${trk.file}</span>
        </div>
        <div class="rp-now-right">
          <span class="rp-codec">${trk.badge}</span>
          <span class="rp-time-text">25:36 / 1:29:46</span>
        </div>
      </div>
      <div class="rp-transport">
        <button type="button" class="rp-play-btn" aria-label="Play or Pause">${this.rpPlaying ? "❚❚" : "▶"}</button>
        <button type="button" class="rp-round-btn" data-rp-ctl="stop" aria-label="Stop">■</button>
        <button type="button" class="rp-round-btn" data-rp-ctl="prev" aria-label="Previous">|◀</button>
        <button type="button" class="rp-round-btn" data-rp-ctl="next" aria-label="Next">▶|</button>
        <input type="range" class="rp-scrubber" min="0" max="${trk.durationSec}" value="${this.rpCurrentSec}" />
        <div class="rp-vol-wrap">
          <svg viewBox="0 0 14 14" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><path d="M2 5.2H4.5L7.8 2.6V11.4L4.5 8.8H2V5.2Z" fill="currentColor" fill-opacity="0.25"/><path d="M9.8 4.6C10.8 5.8 10.8 8.2 9.8 9.4M11.5 3.2C13 5.2 13 8.8 11.5 10.8"/></svg>
          <input type="range" class="rp-vol" min="0" max="100" value="${Math.round(this.rpVolume * 100)}" />
        </div>
      </div>
      <div class="rp-footer-tabs">
        <button type="button" data-rp-tab="guide">◉ Real Guide</button>
        <button type="button" data-rp-tab="lib">▶ ${this.t("音乐和我的媒体库 (切换曲目)", "Music & My Library (Next Track)")}</button>
      </div>
    `;

    this._bindTitlebarDrag(el.querySelector(".rp-header")!, win);
    this._bindWinButtons(el, win);

    this.rpCanvas = el.querySelector(".rp-video-canvas");
    this.rpTitleEl = el.querySelector(".rp-track-title");
    this.rpCodecEl = el.querySelector(".rp-codec");
    this.rpTimeEl = el.querySelector(".rp-time-text");
    this.rpScrubber = el.querySelector(".rp-scrubber");
    this.rpPlayBtn = el.querySelector(".rp-play-btn");

    const switchTrack = (nextIdx: number) => {
      this.rpTrackIdx = (nextIdx + REAL_TRACKS.length) % REAL_TRACKS.length;
      const t = REAL_TRACKS[this.rpTrackIdx];
      this.rpCurrentSec = t.initialSec;
      this.rpPlaying = true;
      if (this.rpTitleEl) this.rpTitleEl.textContent = `▶ ${t.file}`;
      if (this.rpCodecEl) this.rpCodecEl.textContent = t.badge;
      if (this.rpScrubber) {
        this.rpScrubber.max = String(t.durationSec);
        this.rpScrubber.value = String(this.rpCurrentSec);
      }
      if (this.rpPlayBtn) this.rpPlayBtn.textContent = "❚❚";
      win.titleZh = `RealPlayer: ${t.file}`;
      win.titleEn = `RealPlayer: ${t.file}`;
      this._renderTaskbarTabs();
      el.querySelectorAll<HTMLButtonElement>("[data-rp-trk]").forEach((b, i) =>
        b.classList.toggle("is-active", i === this.rpTrackIdx),
      );
      this.cb.onMusicStateChange(true, this.rpTrackIdx, this.rpVolume);
      this.mascots3D.pokeMascotById(
        "gpt",
        `切歌成功！正在播放《${t.file}》～`,
        `Switched track to ${t.file}!`,
      );
    };

    this.rpPlayBtn?.addEventListener("click", () => {
      this.rpPlaying = !this.rpPlaying;
      if (this.rpPlayBtn) {
        this.rpPlayBtn.textContent = this.rpPlaying ? "❚❚" : "▶";
      }
      this.cb.onPlaySfx("click");
      this.cb.onMusicStateChange(
        this.rpPlaying,
        this.rpTrackIdx,
        this.rpVolume,
      );
    });

    el.querySelectorAll<HTMLButtonElement>("[data-rp-ctl]").forEach((b) => {
      b.addEventListener("click", () => {
        const c = b.dataset.rpCtl!;
        if (c === "stop") {
          this.rpPlaying = false;
          this.rpCurrentSec = 0;
          if (this.rpPlayBtn) this.rpPlayBtn.textContent = "▶";
          this.cb.onMusicStateChange(false, this.rpTrackIdx, this.rpVolume);
        } else if (c === "prev") {
          switchTrack(this.rpTrackIdx - 1);
        } else if (c === "next") {
          switchTrack(this.rpTrackIdx + 1);
        }
      });
    });

    el.querySelectorAll<HTMLButtonElement>("[data-rp-trk]").forEach((b) => {
      b.addEventListener("click", () => switchTrack(Number(b.dataset.rpTrk)));
    });

    el.querySelectorAll<HTMLElement>("[data-rp-menu]").forEach((m) => {
      m.addEventListener("click", () => {
        const cmd = m.dataset.rpMenu!;
        if (cmd === "next") switchTrack(this.rpTrackIdx + 1);
        else if (cmd === "crt") this.cb.onToggleCrtShader();
        else if (cmd === "play") this.rpPlayBtn?.click();
        else if (cmd === "oicq") this.openApp("oicq");
        else if (cmd === "ranger") this.openApp("ranger");
        else if (cmd === "mascots") this.mascots3D.summonOrCelebrateAll();
      });
    });

    el.querySelectorAll<HTMLButtonElement>("[data-rp-tab]").forEach((b) => {
      b.addEventListener("click", () => {
        if (b.dataset.rpTab === "guide") this.openApp("ie6");
        else switchTrack(this.rpTrackIdx + 1);
      });
    });

    this.rpScrubber?.addEventListener("input", () => {
      this.rpCurrentSec = Number(this.rpScrubber!.value);
    });

    el.querySelector<HTMLInputElement>(".rp-vol")?.addEventListener(
      "input",
      (e) => {
        this.rpVolume = Number((e.target as HTMLInputElement).value) / 100;
        this.cb.onMusicStateChange(
          this.rpPlaying,
          this.rpTrackIdx,
          this.rpVolume,
        );
      },
    );
  }

  private _formatDuration(sec: number, showHour: boolean): string {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    const pad = (n: number) => (n < 10 ? `0${n}` : String(n));
    return showHour || h > 0
      ? `${h}:${pad(m)}:${pad(r)}`
      : `${pad(m)}:${pad(r)}`;
  }

  private _renderRealPlayerFrame(time: number, dt: number): void {
    if (!this.rpCanvas) return;
    const win = this.windows.get("realplayer");
    if (!win || win.minimized) return;

    const trk = REAL_TRACKS[this.rpTrackIdx];
    if (this.rpPlaying) {
      this.rpCurrentSec += dt;
      if (this.rpCurrentSec >= trk.durationSec) this.rpCurrentSec = 0;
    }

    const showH = trk.durationSec >= 3600;
    const timeStr = `${this._formatDuration(this.rpCurrentSec, false)} / ${this._formatDuration(trk.durationSec, showH)}`;
    if (this.rpTimeEl && this.rpTimeEl.textContent !== timeStr) {
      this.rpTimeEl.textContent = timeStr;
    }
    if (this.rpScrubber && document.activeElement !== this.rpScrubber) {
      this.rpScrubber.value = String(Math.floor(this.rpCurrentSec));
    }

    const ctx = this.rpCanvas.getContext("2d");
    if (!ctx) return;
    const w = this.rpCanvas.width;
    const h = this.rpCanvas.height;
    const animT = this.rpPlaying ? time : 12.4;
    const stepDt = Math.min(0.08, Math.max(0.004, dt));

    // Update 40-band physical spectrum analyzer ballistics & gravity-falling peak-hold LEDs
    const BARS = 40;
    let vuL = 0;
    let vuR = 0;
    for (let i = 0; i < BARS; i++) {
      const f = i / BARS;
      const bassEnv = Math.exp(-f * 2.2) * (0.55 + 0.45 * Math.sin(animT * 3.9));
      const midHarm =
        Math.abs(Math.sin(animT * 4.8 + i * 0.37) * Math.cos(animT * 2.6 - i * 0.19)) *
        (0.82 - f * 0.28);
      const airSpark = Math.abs(Math.sin(animT * 8.3 - i * 0.71)) * 0.24 * (0.3 + f);
      const rawTarget = this.rpPlaying
        ? Math.min(0.96, 0.10 + bassEnv * 0.42 + midHarm * 0.56 + airSpark)
        : 0.04 + 0.02 * Math.sin(i * 0.4);
      const prev = this.rpSpecBars[i];
      const rate = rawTarget > prev ? 1 - Math.exp(-stepDt * 24) : 1 - Math.exp(-stepDt * 7.5);
      const cur = prev + (rawTarget - prev) * rate;
      this.rpSpecBars[i] = cur;
      if (cur >= this.rpSpecPeaks[i]) {
        this.rpSpecPeaks[i] = cur;
      } else {
        this.rpSpecPeaks[i] = Math.max(cur, this.rpSpecPeaks[i] - stepDt * 0.36);
      }
      if (i < 20) vuL += cur;
      else vuR += cur;
    }
    vuL = Math.min(1, (vuL / 20) * 1.32);
    vuR = Math.min(1, (vuR / 20) * 1.38);

    const stageBot = h - 38;

    if (trk.mode === "timemachine") {
      // Authentic 2004 RealPlayer 10 "Alchemy · Brass Chronosphere" 3D Astrolabe & Dual-Ribbon Visualizer!
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.42, 14, w * 0.5, h * 0.46, w * 0.68);
      bg.addColorStop(0, "#1c4b82");
      bg.addColorStop(0.36, "#0d2547");
      bg.addColorStop(0.74, "#061124");
      bg.addColorStop(1, "#030710");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Perspective 3D horizon grid & drifting parallax starfield
      ctx.save();
      ctx.strokeStyle = "rgba(86, 168, 235, 0.10)";
      ctx.lineWidth = 1;
      const horizonY = h * 0.54;
      for (let gy = 1; gy <= 6; gy++) {
        const py = horizonY + Math.pow(gy / 6, 1.75) * (stageBot - horizonY);
        ctx.beginPath();
        ctx.moveTo(0, py);
        ctx.lineTo(w, py);
        ctx.stroke();
      }
      for (let gx = -6; gx <= 6; gx++) {
        ctx.beginPath();
        ctx.moveTo(w * 0.5 + gx * 26, horizonY);
        ctx.lineTo(w * 0.5 + gx * 118, stageBot);
        ctx.stroke();
      }
      for (let s = 0; s < 52; s++) {
        const z = ((s * 0.193 + animT * 0.14) % 1.0) * 0.92 + 0.08;
        const ang = s * 2.39996;
        const rad = (0.12 + ((s * 37) % 100) / 100 * 0.48) / z;
        const sx = w * 0.5 + Math.cos(ang) * rad * w * 0.44;
        const sy = h * 0.43 + Math.sin(ang) * rad * h * 0.42;
        if (sx > 4 && sx < w - 4 && sy > 4 && sy < stageBot - 6) {
          const sz = Math.min(2.8, (1.15 - z) * 2.6);
          ctx.fillStyle = `rgba(195, 234, 255, ${(1.05 - z) * 0.72})`;
          ctx.fillRect(sx, sy, sz, sz);
        }
      }
      ctx.restore();

      // Stereo Dual-Channel Oscilloscope Ribbon Waveforms behind the 3D Chronosphere
      for (let ch = 0; ch < 2; ch++) {
        ctx.save();
        ctx.strokeStyle = ch === 0 ? "rgba(96, 220, 255, 0.52)" : "rgba(244, 194, 102, 0.48)";
        ctx.lineWidth = ch === 0 ? 2.0 : 1.6;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 8) {
          const u = x / w;
          const env = Math.sin(u * Math.PI);
          const wave =
            Math.sin(u * 15.0 - animT * (4.2 + ch * 0.9) + ch * 1.4) * 0.58 +
            Math.sin(u * 31.0 + animT * (6.4 - ch * 1.1)) * 0.28 +
            Math.cos(u * 7.0 - animT * 2.3) * 0.14;
          const amp = (this.rpPlaying ? 16 + vuL * 26 : 3) * env;
          const py = h * 0.44 + wave * amp + (ch === 0 ? -3 : 4);
          if (x === 0) ctx.moveTo(x, py);
          else ctx.lineTo(x, py);
        }
        ctx.stroke();
        ctx.restore();
      }

      // True 3D Perspective-Projected Gimbaled Brass & Cyan Astrolabe Chronosphere!
      const cx = w * 0.5;
      const cy = h * 0.42;
      const pulse = 1 + (vuL + vuR) * 0.075;
      const coreGlow = ctx.createRadialGradient(cx, cy, 3, cx, cy, 68 * pulse);
      coreGlow.addColorStop(0, "rgba(255, 250, 224, 0.96)");
      coreGlow.addColorStop(0.22, "rgba(130, 222, 255, 0.78)");
      coreGlow.addColorStop(0.55, "rgba(44, 132, 226, 0.26)");
      coreGlow.addColorStop(1, "rgba(16, 52, 112, 0)");
      ctx.fillStyle = coreGlow;
      ctx.beginPath();
      ctx.arc(cx, cy, 68 * pulse, 0, Math.PI * 2);
      ctx.fill();

      const project3D = (px: number, py: number, pz: number, rx: number, ry: number, rz: number) => {
        const cx1 = Math.cos(rx), sx1 = Math.sin(rx);
        const y1 = py * cx1 - pz * sx1;
        const z1 = py * sx1 + pz * cx1;
        const cy1 = Math.cos(ry), sy1 = Math.sin(ry);
        const x2 = px * cy1 + z1 * sy1;
        const z2 = -px * sy1 + z1 * cy1;
        const cz1 = Math.cos(rz), sz1 = Math.sin(rz);
        const x3 = x2 * cz1 - y1 * sz1;
        const y3 = x2 * sz1 + y1 * cz1;
        const fov = 340 / (340 + z2);
        return { x: cx + x3 * fov, y: cy + y3 * fov, z: z2, s: fov };
      };

      const ringConfigs = [
        { rad: 102 * pulse, rx: 0.72 + Math.sin(animT * 0.55) * 0.28, ry: animT * 0.62, rz: 0.26, col: [236, 192, 108], w: 2.8, ticks: 36 },
        { rad: 78 * pulse, rx: -0.58 + animT * 0.78, ry: -animT * 0.48, rz: -0.44, col: [118, 224, 255], w: 2.2, ticks: 24 },
        { rad: 54 * pulse, rx: animT * 1.12, ry: 0.64 + Math.cos(animT * 0.7) * 0.35, rz: animT * 0.52, col: [250, 216, 142], w: 1.8, ticks: 0 },
      ];

      for (const rc of ringConfigs) {
        const SEG = 64;
        for (let s = 0; s < SEG; s++) {
          const a0 = (s / SEG) * Math.PI * 2;
          const a1 = ((s + 1) / SEG) * Math.PI * 2;
          const p0 = project3D(Math.cos(a0) * rc.rad, Math.sin(a0) * rc.rad, 0, rc.rx, rc.ry, rc.rz);
          const p1 = project3D(Math.cos(a1) * rc.rad, Math.sin(a1) * rc.rad, 0, rc.rx, rc.ry, rc.rz);
          const depthAlpha = 0.28 + 0.68 * (1 - (p0.z / rc.rad + 1) * 0.5);
          ctx.strokeStyle = `rgba(${rc.col[0]}, ${rc.col[1]}, ${rc.col[2]}, ${depthAlpha.toFixed(3)})`;
          ctx.lineWidth = rc.w * p0.s;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
        if (rc.ticks > 0) {
          for (let t = 0; t < rc.ticks; t++) {
            const at = (t / rc.ticks) * Math.PI * 2;
            const inner = t % 3 === 0 ? rc.rad - 7 : rc.rad - 4;
            const q0 = project3D(Math.cos(at) * inner, Math.sin(at) * inner, 0, rc.rx, rc.ry, rc.rz);
            const q1 = project3D(Math.cos(at) * (rc.rad + 2), Math.sin(at) * (rc.rad + 2), 0, rc.rx, rc.ry, rc.rz);
            const ta = 0.22 + 0.58 * (1 - (q0.z / rc.rad + 1) * 0.5);
            ctx.strokeStyle = `rgba(${rc.col[0]}, ${rc.col[1]}, ${rc.col[2]}, ${ta.toFixed(3)})`;
            ctx.lineWidth = t % 3 === 0 ? 1.5 : 0.9;
            ctx.beginPath();
            ctx.moveTo(q0.x, q0.y);
            ctx.lineTo(q1.x, q1.y);
            ctx.stroke();
          }
        }
        // Orbiting chronosphere node jewel on each gimbal ring
        const orbA = animT * 1.6 + rc.rad * 0.05;
        const nodePt = project3D(Math.cos(orbA) * rc.rad, Math.sin(orbA) * rc.rad, 0, rc.rx, rc.ry, rc.rz);
        ctx.fillStyle = `rgba(255, 248, 220, 0.92)`;
        ctx.beginPath();
        ctx.arc(nodePt.x, nodePt.y, 3.2 * nodePt.s, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (trk.mode === "spectrum") {
      // Track 02: Frutiger Aero Luminous Aqua Glass & Iridescent Rising Bubbles Visualizer!
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, "#062846");
      bg.addColorStop(0.52, "#0c5a7e");
      bg.addColorStop(1, "#072238");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      for (let b = 0; b < 18; b++) {
        const bx = ((b * 97 + Math.sin(animT * 0.7 + b) * 26) % (w - 40)) + 20;
        const by = stageBot - (((animT * (26 + (b % 5) * 9) + b * 43) % (stageBot - 24)));
        const br = 7 + (b % 5) * 4.5;
        const g = ctx.createRadialGradient(bx - br * 0.32, by - br * 0.32, 1, bx, by, br);
        g.addColorStop(0, "rgba(255, 255, 255, 0.72)");
        g.addColorStop(0.45, "rgba(130, 238, 255, 0.22)");
        g.addColorStop(0.88, "rgba(96, 255, 198, 0.30)");
        g.addColorStop(1, "rgba(64, 210, 255, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.strokeStyle = "rgba(156, 255, 214, 0.65)";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 8) {
        const u = x / w;
        const py = h * 0.38 + Math.sin(u * 12 - animT * 4.6) * (18 + vuR * 22) * Math.sin(u * Math.PI);
        if (x === 0) ctx.moveTo(x, py);
        else ctx.lineTo(x, py);
      }
      ctx.stroke();
    } else if (trk.mode === "matrix") {
      // Track 03: Liminal Space VHS Phosphor-Green CRT Reticle & Stereo Lissajous Vectorscope!
      ctx.fillStyle = "#040d08";
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = "rgba(62, 196, 112, 0.14)";
      ctx.lineWidth = 1;
      for (let gx = 48; gx < w; gx += 48) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, stageBot);
        ctx.stroke();
      }
      for (let gy = 36; gy < stageBot; gy += 36) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }

      // Lissajous X-Y Harmonic Vectorscope Loop in Center
      ctx.strokeStyle = "rgba(98, 246, 152, 0.78)";
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      for (let s = 0; s <= 140; s++) {
        const t = (s / 140) * Math.PI * 2;
        const lx = w * 0.5 + Math.sin(t * 3 + animT * 2.4) * (88 + vuL * 34);
        const ly = h * 0.40 + Math.sin(t * 2 - animT * 1.7 + 0.6) * (54 + vuR * 22);
        if (s === 0) ctx.moveTo(lx, ly);
        else ctx.lineTo(lx, ly);
      }
      ctx.stroke();
    } else {
      // Track 04: 2003 Computer Lab Sunset — Crystalline Music-Box Harmonic Mandala!
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.40, 10, w * 0.5, h * 0.46, w * 0.66);
      bg.addColorStop(0, "#4a2c58");
      bg.addColorStop(0.48, "#24193c");
      bg.addColorStop(1, "#090814");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      ctx.save();
      ctx.translate(w * 0.5, h * 0.41);
      for (let layer = 0; layer < 2; layer++) {
        ctx.save();
        ctx.rotate(animT * (layer === 0 ? 0.36 : -0.52));
        ctx.strokeStyle = layer === 0 ? "rgba(255, 212, 128, 0.66)" : "rgba(158, 224, 255, 0.52)";
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        for (let a = 0; a <= 180; a++) {
          const radA = (a / 180) * Math.PI * 2;
          const petal = (layer === 0 ? 64 : 44) * (0.68 + 0.32 * Math.cos(radA * (layer === 0 ? 6 : 8))) * (1 + vuL * 0.14);
          const px = Math.cos(radA) * petal;
          const py = Math.sin(radA) * petal;
          if (a === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }

    // Shared 40-Band Mirrored Glassy LED Spectrum Analyzer Strip across Lower Stage
    const padX = 28;
    const stepW = (w - padX * 2) / BARS;
    const barW = Math.max(4, stepW - 3.5);
    const maxBarH = trk.mode === "timemachine" ? h * 0.27 : h * 0.34;
    for (let i = 0; i < BARS; i++) {
      const val = this.rpSpecBars[i];
      const pk = this.rpSpecPeaks[i];
      const bh = Math.max(2, val * maxBarH);
      const ph = Math.max(bh + 2, pk * maxBarH);
      const bx = padX + i * stepW;
      const hue =
        trk.mode === "matrix"
          ? 136
          : trk.mode === "spectrum"
            ? 172 + (i / BARS) * 42
            : trk.mode === "aincrad"
              ? 34 + (i / BARS) * 38
              : 198 + (i / BARS) * 36;
      const alphaBar = trk.mode === "timemachine" ? 0.68 : 0.84;
      ctx.fillStyle = `hsla(${hue}, 88%, 60%, ${alphaBar})`;
      ctx.fillRect(bx, stageBot - bh, barW, bh);
      // Peak-hold LED cap
      ctx.fillStyle = trk.mode === "timemachine" ? "rgba(250, 218, 138, 0.95)" : "rgba(255, 255, 255, 0.92)";
      ctx.fillRect(bx, stageBot - ph - 2.2, barW, 2.2);
      // Subtle floor mirror reflection
      ctx.fillStyle = `hsla(${hue}, 82%, 55%, 0.16)`;
      ctx.fillRect(bx, stageBot + 2, barW, Math.min(10, bh * 0.22));
    }

    // Authentic RealPlayer 10 Top-Left Telemetry & Live Stereo VU Meter Overlay
    ctx.save();
    ctx.fillStyle = "rgba(5, 12, 24, 0.56)";
    ctx.fillRect(14, 12, 248, 38);
    ctx.strokeStyle = "rgba(130, 196, 255, 0.24)";
    ctx.lineWidth = 1;
    ctx.strokeRect(14.5, 12.5, 247, 37);
    ctx.fillStyle = "rgba(182, 224, 255, 0.88)";
    ctx.font = "11px Tahoma, 'Segoe UI', sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(`REALAUDIO 10 · ${trk.badge.toUpperCase()} 128 KBPS · 44.1 KHZ`, 22, 26);
    for (let ch = 0; ch < 2; ch++) {
      const v = ch === 0 ? vuL : vuR;
      const vy = 33 + ch * 7;
      ctx.fillStyle = "rgba(140, 185, 225, 0.72)";
      ctx.font = "9px Tahoma, sans-serif";
      ctx.fillText(ch === 0 ? "L" : "R", 22, vy + 5);
      for (let seg = 0; seg < 18; seg++) {
        const lit = v * 18 >= seg + 0.5;
        ctx.fillStyle = !lit
          ? "rgba(255,255,255,0.10)"
          : seg >= 15
            ? "#ff6b5b"
            : seg >= 12
              ? "#ffd166"
              : "#5ef29b";
        ctx.fillRect(32 + seg * 7.2, vy, 5.4, 4.5);
      }
    }
    ctx.restore();

    // Subtle CRT horizontal scanline texture across the player viewport
    ctx.fillStyle = "rgba(0, 0, 0, 0.13)";
    for (let sy = 0; sy < stageBot; sy += 4) {
      ctx.fillRect(0, sy, w, 1.2);
    }

    // Classic 2004 clean subtitle bar at bottom
    ctx.fillStyle = "rgba(3, 8, 18, 0.76)";
    ctx.fillRect(0, stageBot, w, h - stageBot);
    ctx.strokeStyle = "rgba(128, 192, 255, 0.18)";
    ctx.beginPath();
    ctx.moveTo(0, stageBot + 0.5);
    ctx.lineTo(w, stageBot + 0.5);
    ctx.stroke();
    ctx.fillStyle = "#eef6ff";
    ctx.font = "15px Tahoma, 'Microsoft YaHei', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(
      this.locale === "zh" ? trk.subtitleZh : trk.subtitleEn,
      w * 0.5,
      h - 13,
    );
  }

  // ==========================================================================
  // Standard Luna Windows (Explorer, OICQ Chat, 金山游侠V, Minesweeper, CS 1.5, IE6)
  // ==========================================================================

  private _buildStandardLunaWindow(win: WinState, el: HTMLElement): void {
    const title = this.locale === "zh" ? win.titleZh : win.titleEn;
    el.innerHTML = `
      <header class="xp-titlebar">
        <div class="xp-title-left">
          <span class="xp-title-icon">${xpSvgIcon(win.iconKey)}</span>
          <span class="xp-title-text">${title}</span>
        </div>
        <div class="xp-win-controls">
          <button type="button" class="xp-win-btn" data-win-act="min" aria-label="Minimize">
            <svg viewBox="0 0 12 12"><rect x="2" y="9" width="8" height="2" fill="currentColor"/></svg>
          </button>
          <button type="button" class="xp-win-btn" data-win-act="max" aria-label="Maximize">
            <svg viewBox="0 0 12 12"><rect x="2" y="2" width="8" height="8" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>
          </button>
          <button type="button" class="xp-win-btn is-close" data-win-act="close" aria-label="Close">
            <svg viewBox="0 0 12 12"><path d="M2.5 2.5L9.5 9.5M9.5 2.5L2.5 9.5" stroke="currentColor" stroke-width="1.8"/></svg>
          </button>
        </div>
      </header>
      <div class="xp-win-body"></div>
    `;

    this._bindTitlebarDrag(el.querySelector(".xp-titlebar")!, win);
    this._bindWinButtons(el, win);

    const body = el.querySelector<HTMLElement>(".xp-win-body")!;
    if (win.id === "notepad") this._populateNotepadBody(body);
    else if (win.id === "explorer") this._populateExplorerBody(body);
    else if (win.id === "ttplayer") this._populateTtPlayerBody(body);
    else if (win.id === "oicq") this._populateOicqBody(body);
    else if (win.id === "ranger") this._populateRangerBody(body);
    else if (win.id === "minesweeper") this._populateMinesweeperBody(body);
    else if (win.id === "cs15") this._populateCs15Body(body);
    else if (win.id === "ie6") this._populateIe6Body(body);
    else if (win.id === "meteor") this._populateMeteorBody(body);
  }

  private _bindWinButtons(el: HTMLElement, win: WinState): void {
    el.querySelectorAll<HTMLButtonElement>("[data-win-act]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const act = btn.dataset.winAct!;
        if (act === "min") {
          win.minimized = true;
          el.style.display = "none";
          this._syncActiveWindowChrome();
          this._renderTaskbarTabs();
          this.cb.onPlaySfx("minimize");
        } else if (act === "max") {
          win.maximized = !win.maximized;
          this._syncActiveWindowChrome();
          this.cb.onPlaySfx("click");
        } else if (act === "close") {
          this._closeWindow(win.id);
        }
      });
    });
  }

  private _populateExplorerBody(body: HTMLElement): void {
    const addrMap = {
      root: this.t("我的电脑", "My Computer"),
      e_drive: "E:\\MHR_Cloud_Works\\",
      d_games: "D:\\Millennium_Games_2004\\",
      docs: "C:\\Documents and Settings\\MHR\\My Documents",
      network: this.t("网上邻居\\跨机房云节点", "My Network Places\\Cloud Nodes"),
    };

    let mainHtml = "";
    if (this.explorerFolder === "root") {
      mainHtml = `
        <p class="xp-group-heading">${this.t("硬盘驱动器", "Hard Disk Drives")}</p>
        <div class="xp-drive-grid">
          <button type="button" class="xp-drive-item" data-exp-go="docs">
            ${xpSvgIcon("drive")}
            <div><strong>${this.t("本地磁盘 (C:)", "Local Disk (C:)")}</strong><small>Windows XP SP2 · NTFS</small></div>
          </button>
          <button type="button" class="xp-drive-item" data-exp-go="d_games">
            ${xpSvgIcon("drive")}
            <div><strong>${this.t("软件与游戏 (D:)", "Games & Tools (D:)")}</strong><small>${this.t("CS1.5 / 流星蝴蝶剑 / 隐藏秘境", "CS1.5 / Meteor / Secret FullDive")}</small></div>
          </button>
          <button type="button" class="xp-drive-item" data-exp-go="e_drive">
            ${xpSvgIcon("drive")}
            <div><strong>${this.t("本地磁盘 (E:)", "Local Disk (E:)")}</strong><small>${this.t("MHR 云端工坊与项目集", "MHR Cloud Works")}</small></div>
          </button>
        </div>
        <p class="xp-group-heading">${this.t("有可移动存储的设备", "Devices with Removable Storage")}</p>
        <div class="xp-drive-grid">
          <button type="button" class="xp-drive-item" data-exp-app="realplayer">
            ${xpSvgIcon("realplayer")}
            <div><strong>DVD-RW (F:) 藏经阁</strong><small>The.Time.Machine.2002</small></div>
          </button>
        </div>
      `;
    } else if (this.explorerFolder === "e_drive" || this.explorerFolder === "network") {
      mainHtml = `
        <p class="xp-group-heading">${this.t("本地磁盘 (E:) · MHR 云端工坊与线上服务", "Local Disk (E:) · MHR Cloud Services")}</p>
        <div class="xp-drive-grid">
          ${MHR_CLOUD_WORKS.map(
            (p) => `
            <a class="xp-drive-item" href="${p.url}" target="${p.url.startsWith("./") ? "_self" : "_blank"}" rel="noopener" style="text-decoration:none">
              ${xpSvgIcon(p.url.startsWith("./") ? "mydocs" : "network")}
              <div><strong>${p.name}</strong><small>${p.desc}</small></div>
            </a>
          `,
          ).join("")}
        </div>
      `;
    } else if (this.explorerFolder === "d_games") {
      mainHtml = `
        <p class="xp-group-heading">${this.t("千禧经典游戏与第74层隐藏彩蛋 (D:)", "Millennium Classics & Hidden Floor 74 Archive (D:)")}</p>
        <div class="xp-drive-grid">
          <button type="button" class="xp-drive-item" data-exp-sao="1">${xpSvgIcon("sao")}<div><strong>${this.t("[隐藏彩蛋] 刀剑神域·第74层.exe", "[Hidden] SAO_Floor74_Archive.exe")}</strong><small>${this.t("启动原版 3D 二刀流实战彩蛋", "Launch Full 3D Dual-Blades Boss Raid")}</small></div></button>
          <button type="button" class="xp-drive-item" data-exp-app="cs15">${xpSvgIcon("cs15")}<div><strong>反恐精英 CS 1.5</strong><small>Dust2 反应练枪靶场</small></div></button>
          <button type="button" class="xp-drive-item" data-exp-app="meteor">${xpSvgIcon("meteor")}<div><strong>流星蝴蝶剑.net</strong><small>孟星魂连招试炼场</small></div></button>
          <button type="button" class="xp-drive-item" data-exp-app="ranger">${xpSvgIcon("ranger")}<div><strong>金山游侠 V</strong><small>桌面伙伴内存修改器</small></div></button>
          <button type="button" class="xp-drive-item" data-exp-app="minesweeper">${xpSvgIcon("mine")}<div><strong>Windows XP 扫雷</strong><small>9×9 经典初级</small></div></button>
          <button type="button" class="xp-drive-item" data-exp-app="oicq">${xpSvgIcon("oicq")}<div><strong>OICQ 2004 群聊</strong><small>DeepSeek女仆 / Claude / GPT</small></div></button>
        </div>
      `;
    } else {
      mainHtml = `
        <p class="xp-group-heading">${this.t("我的文档 · 人间城廓四幕手记", "My Documents · Four Urban Chapters")}</p>
        <div class="xp-drive-grid">
          ${journey
            .map(
              (ch, idx) => `
            <div class="xp-drive-item">
              ${xpSvgIcon("mydocs")}
              <div><strong>0${idx + 1} · ${ch.title[this.locale].replace(/\n/g, " ")}</strong><small>${ch.footnote[this.locale]}</small></div>
            </div>
          `,
            )
            .join("")}
        </div>
      `;
    }

    body.innerHTML = `
      <div class="xp-explorer-toolbar">
        <button type="button" class="xp-tool-btn" data-exp-go="root">← ${this.t("向上", "Up")}</button>
        <button type="button" class="xp-tool-btn" data-exp-go="e_drive">${this.t("云端工坊 (E:)", "Works (E:)")}</button>
        <button type="button" class="xp-tool-btn" data-exp-go="d_games">${this.t("千禧游戏 (D:)", "Games (D:)")}</button>
        <button type="button" class="xp-tool-btn" data-exp-summon="1">${this.t("召唤 3D 萌宠", "Summon Mascots")}</button>
      </div>
      <div class="xp-address-bar">
        <span>${this.t("地址(D)", "Address")}</span>
        <div class="xp-address-input">${addrMap[this.explorerFolder]}</div>
      </div>
      <div class="xp-explorer-main">
        <aside class="xp-explorer-side">
          <div class="xp-side-box">
            <div class="xp-side-head">${this.t("系统任务", "System Tasks")}</div>
            <div class="xp-side-links">
              <button type="button" data-exp-go="root">${this.t("查看系统磁盘", "View Disk Drives")}</button>
              <button type="button" data-exp-app="ranger">${this.t("金山游侠内存修改", "Mascot Memory Hack")}</button>
              <button type="button" data-exp-app="oicq">${this.t("与大肥鱼/Claude聊天", "Chat with AI Buddies")}</button>
            </div>
          </div>
          <div class="xp-side-box">
            <div class="xp-side-head">${this.t("其他位置", "Other Places")}</div>
            <div class="xp-side-links">
              <button type="button" data-exp-go="docs">${this.t("我的文档", "My Documents")}</button>
              <a href="./projects/">${this.t("打开独立项目页 ↗", "Full Projects Page ↗")}</a>
            </div>
          </div>
          <div class="xp-side-box">
            <div class="xp-side-head">${this.t("角色模型署名", "Model Attribution")}</div>
            <div class="xp-side-links" style="font-size:11px;line-height:1.45;color:#2b3e5e">
              <span>AI娘 3D 二创：ApprenTice / ZipZipPipe《大 AI 与小 AI 们》/ 上善无形 (CC BY-NC-SA 4.0)</span>
            </div>
          </div>
        </aside>
        <div class="xp-explorer-content">${mainHtml}</div>
      </div>
    `;

    body.querySelectorAll<HTMLButtonElement>("[data-exp-go]").forEach((b) => {
      b.addEventListener("click", () => {
        this.explorerFolder = b.dataset.expGo as typeof this.explorerFolder;
        this.cb.onPlaySfx("click");
        this._populateExplorerBody(body);
      });
    });

    body.querySelectorAll<HTMLButtonElement>("[data-exp-app]").forEach((b) => {
      b.addEventListener("click", () => {
        this.openApp(b.dataset.expApp as AppId);
      });
    });

    body.querySelectorAll<HTMLButtonElement>("[data-exp-sao]").forEach((b) => {
      b.addEventListener("click", () => {
        this.cb.onEnterSaoHiddenGame();
      });
    });

    body
      .querySelector("[data-exp-summon]")
      ?.addEventListener("click", () => this.mascots3D.summonOrCelebrateAll());
  }

  // ==========================================================================
  // Application 2: OICQ 2004 AI Mascot Group Chat (Live 3D Mascot Sync!)
  // ==========================================================================

  private _populateOicqBody(body: HTMLElement): void {
    body.innerHTML = `
      <div class="xp-chat-wrap">
        <div class="xp-chat-roster">
          <span>${this.t("戳一戳 3D 二次元手办：", "Poke 3D Anime Girls:")}</span>
          <button type="button" class="xp-roster-chip" style="color:#1b66c9" data-poke="fatfish">DeepSeek女仆娘</button>
          <button type="button" class="xp-roster-chip" style="color:#b85230" data-poke="claude">Claude大小姐</button>
          <button type="button" class="xp-roster-chip" style="color:#0d8a6a" data-poke="gpt">GPT白龙前辈</button>
          <button type="button" class="xp-roster-chip" style="color:#3e56c9" data-poke="gemini">Gemini双马尾</button>
        </div>
        <div class="xp-chat-log">
          <div class="xp-chat-msg">
            <header style="color:#1b66c9">DeepSeek娘 · 蓝发大肥鱼女仆 (15:00:02)</header>
            <p>下午好！刚盛好一碗热米饭，对了，刚才翻我的电脑 D 盘的时候看到里面还装了几个老游戏。</p>
          </div>
          <div class="xp-chat-msg">
            <header style="color:#b85230">Claude娘 · 橘金傲娇大小姐 (15:00:05)</header>
            <p>这台老银框显示器和机械键盘配在一起还挺顺眼的嘛。茶壶里刚泡了茶，打字别敲太快敲错键哦。</p>
          </div>
          <div class="xp-chat-msg">
            <header style="color:#0d8a6a">GPT娘 · 银发白龙大前辈 (15:00:08)</header>
            <p>RealPlayer 里存了几首千禧年的曲子，点下面的快捷话题聊聊，或者去 D 盘开一局游戏都可以～</p>
          </div>
        </div>
        <div class="xp-chat-quick">
          <button type="button" data-topic="who">${this.t("大肥鱼女仆今天吃几碗饭？", "DeepSeek Maid's rice bowl?")}</button>
          <button type="button" data-topic="y2k">${this.t("评价这间千禧梦核小屋", "Rate this 2004 Dreamcore room")}</button>
          <button type="button" data-topic="dance">${this.t("四位美少女全员起跳！", "All 4 Anime Girls Jump!")}</button>
          <button type="button" data-topic="sao">${this.t("启动隐藏彩蛋：刀剑神域74层", "Launch Hidden SAO Floor 74")}</button>
        </div>
        <form class="xp-chat-form">
          <input type="text" placeholder="${this.t("输入消息与 DeepSeek女仆、Claude大小姐、GPT白龙前辈聊天…", "Message DeepSeek Maid, Claude Ojou & Dragon-Senpai GPT...")}" />
          <button type="submit">${this.t("发送(S)", "Send")}</button>
        </form>
      </div>
    `;

    const log = body.querySelector<HTMLElement>(".xp-chat-log")!;
    const appendMsg = (speaker: string, color: string, text: string) => {
      const now = new Date();
      const ts = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}`;
      const div = document.createElement("div");
      div.className = "xp-chat-msg";
      div.innerHTML = `<header style="color:${color}">${speaker} (${ts})</header><p></p>`;
      div.querySelector("p")!.textContent = text;
      log.appendChild(div);
      log.scrollTop = log.scrollHeight;
    };

    body.querySelectorAll<HTMLButtonElement>("[data-poke]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.poke as MascotId;
        this.mascots3D.pokeMascotById(id);
      });
    });

    const triggerBanter = (topic: string, userText?: string) => {
      if (topic === "sao") {
        this.cb.onEnterSaoHiddenGame();
        return;
      }
      if (userText) {
        appendMsg("MHR", "#1f3a68", userText);
      }
      if (topic === "who") {
        appendMsg(
          "DeepSeek女仆娘",
          "#1b66c9",
          "只要三大碗热白米饭就能满血开源推理啦！要是去金山游侠V把我的手办比例调成 1.9x，连身后的蓝色大鲸鱼尾巴都会变超大！",
        );
        this.mascots3D.pokeMascotById(
          "fatfish",
          "大肥鱼女仆给主人添满大白米饭啦！",
          "DeepSeek Maid served a fresh steaming bowl of white rice!",
        );
        setTimeout(() => {
          appendMsg(
            "Claude大小姐",
            "#b85230",
            "笨蛋女仆别把米粒掉在任务栏上啦！本小姐怀里的红皮精装书可是记满了优雅架构的秘籍✳",
          );
          this.mascots3D.pokeMascotById(
            "claude",
            "哼，代码审美与架构就交给本小姐吧✳",
            "Hmph! Leave architecture & taste to this young lady!",
          );
        }, 550);
      } else if (topic === "y2k") {
        appendMsg(
          "GPT白龙前辈",
          "#0d8a6a",
          "把 2004 年的银框液晶、磁带随身听和茶具直接搬到树林里吹风，比闷在机房里舒服多啦。",
        );
        this.mascots3D.pokeMascotById(
          "gpt",
          "树林里吹着风听老歌真舒服～",
          "Listening to 2004 tracks out in the breeze feels great~",
        );
      } else if (topic === "dance") {
        appendMsg(
          "Gemini双马尾",
          "#3e56c9",
          "双子星节拍同步！DeepSeek女仆、Claude大小姐、GPT白龙前辈，全员在任务栏上转圈起跳咯✦",
        );
        this.mascots3D.summonOrCelebrateAll();
      } else {
        const clean = userText ?? "";
        appendMsg(
          "DeepSeek女仆娘",
          "#1b66c9",
          `收到主人的「${clean}」啦！大肥鱼女仆端稳米饭碗给您行了个女仆礼～`,
        );
        this.mascots3D.pokeMascotById(
          "fatfish",
          `主人说「${clean.slice(0, 14)}」收到啦！`,
          `Master's message received loud and clear!`,
        );
        setTimeout(() => {
          appendMsg(
            "Claude大小姐",
            "#b85230",
            "随时都可以用鼠标把我们拎到别的窗口顶上坐着看风景哦！",
          );
        }, 500);
      }
    };

    body.querySelectorAll<HTMLButtonElement>("[data-topic]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const topic = btn.dataset.topic!;
        triggerBanter(topic, btn.textContent ?? undefined);
      });
    });

    const form = body.querySelector<HTMLFormElement>(".xp-chat-form")!;
    const input = form.querySelector("input")!;
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const val = input.value.trim();
      if (!val) return;
      input.value = "";
      triggerBanter("custom", val);
    });
  }

  // ==========================================================================
  // Application 3: 金山游侠 V (Live Memory Modifier for 3D Mascots & Post-FX)
  // ==========================================================================

  private _populateRangerBody(body: HTMLElement): void {
    const mods = this.mascots3D.getModifiers();
    const isCrt = this.screenMount.dataset.crt === "true";

    body.innerHTML = `
      <div class="xp-ranger-body">
        <div class="xp-ranger-banner">
          <span>${this.t("目标进程：", "TARGET:")} <strong>XP_Mascots_3D.exe (PID 2004)</strong></span>
          <code>4 ADDR LOCKED</code>
        </div>
        <div class="xp-ranger-table">
          <div class="xp-ranger-row">
            <div>
              <span class="xp-ranger-addr">0x0040FE10</span>
              <div><strong>${this.t("DeepSeek 大肥鱼女仆手办比例", "DeepSeek Maid Figure Scale")}</strong></div>
            </div>
            <div class="xp-ranger-controls">
              <button type="button" class="xp-ranger-btn ${mods.fatfishScale === 1.0 ? "is-on" : ""}" data-rg-fish="1">1.0x</button>
              <button type="button" class="xp-ranger-btn ${mods.fatfishScale === 1.45 ? "is-on" : ""}" data-rg-fish="1.45">1.45x</button>
              <button type="button" class="xp-ranger-btn ${mods.fatfishScale === 1.9 ? "is-on" : ""}" data-rg-fish="1.9">${this.t("1.9x 巨型女仆", "1.9x JUMBO")}</button>
            </div>
          </div>

          <div class="xp-ranger-row">
            <div>
              <span class="xp-ranger-addr">0x0040FE24</span>
              <div><strong>${this.t("桌面物理重力常数", "3D Desktop Gravity")}</strong></div>
            </div>
            <div class="xp-ranger-controls">
              <button type="button" class="xp-ranger-btn ${mods.gravityScale === 1.0 ? "is-on" : ""}" data-rg-grav="1">${this.t("标准", "Normal")}</button>
              <button type="button" class="xp-ranger-btn ${mods.gravityScale < 0.2 ? "is-on" : ""}" data-rg-grav="0.06">${this.t("太空失重", "Zero-G")}</button>
              <button type="button" class="xp-ranger-btn ${mods.gravityScale > 1.3 ? "is-on" : ""}" data-rg-grav="1.55">${this.t("超弹果冻", "Bouncy")}</button>
            </div>
          </div>

          <div class="xp-ranger-row">
            <div>
              <span class="xp-ranger-addr">0x0040FE38</span>
              <div><strong>${this.t("千禧全员狂欢蹦迪模式", "Y2K All-Mascot Rave Party")}</strong></div>
            </div>
            <div class="xp-ranger-controls">
              <button type="button" class="xp-ranger-btn ${mods.raveMode ? "is-on" : ""}" data-rg-rave="toggle">
                ${mods.raveMode ? this.t("已锁定：全员蹦迪中", "LOCKED: RAVE ON") : this.t("点击激活蹦迪", "ACTIVATE RAVE")}
              </button>
            </div>
          </div>

          <div class="xp-ranger-row">
            <div>
              <span class="xp-ranger-addr">0x0040FE4C</span>
              <div><strong>${this.t("Three.js 显像管扫描线与色散后期", "Three.js CRT Scanline & Prism FX")}</strong></div>
            </div>
            <div class="xp-ranger-controls">
              <button type="button" class="xp-ranger-btn ${isCrt ? "is-on" : ""}" data-rg-crt="toggle">
                ${isCrt ? this.t("已开启 CRT 滤镜", "CRT SHADER ON") : this.t("原生高清液晶", "NATIVE LCD")}
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    body.querySelectorAll<HTMLButtonElement>("[data-rg-fish]").forEach((b) => {
      b.addEventListener("click", () => {
        const val = Number(b.dataset.rgFish);
        this.mascots3D.setModifiers({ fatfishScale: val });
        this.mascots3D.pokeMascotById(
          "fatfish",
          val > 1.5
            ? "哇啊啊！金山游侠把大肥鱼女仆改成超大号手办啦，端稳米饭碗！"
            : "女仆手办比例内存地址修改成功～",
          val > 1.5
            ? "Whoa!! Kingsoft Ranger scaled DeepSeek Maid into a JUMBO figure!!"
            : "Figure scale memory address patched!",
        );
        this._populateRangerBody(body);
      });
    });

    body.querySelectorAll<HTMLButtonElement>("[data-rg-grav]").forEach((b) => {
      b.addEventListener("click", () => {
        const g = Number(b.dataset.rgGrav);
        this.mascots3D.setModifiers({ gravityScale: g });
        this.cb.onPlaySfx("boing");
        if (g < 0.2) this.mascots3D.summonOrCelebrateAll();
        this._populateRangerBody(body);
      });
    });

    body.querySelector("[data-rg-rave]")?.addEventListener("click", () => {
      const next = !this.mascots3D.getModifiers().raveMode;
      this.mascots3D.setModifiers({ raveMode: next });
      if (next) this.mascots3D.summonOrCelebrateAll();
      this._populateRangerBody(body);
    });

    body.querySelector("[data-rg-crt]")?.addEventListener("click", () => {
      this.cb.onToggleCrtShader();
      setTimeout(() => this._populateRangerBody(body), 30);
    });
  }

  // ==========================================================================
  // Application 4: Classic Playable Windows XP Minesweeper (9x9)
  // ==========================================================================

  private _initMineBoard(safeIdx = -1): void {
    this.mineCells = Array.from({ length: 81 }, () => ({
      mine: false,
      open: false,
      flag: false,
      adj: 0,
    }));
    this.mineOver = false;
    this.mineWon = false;
    this.mineStarted = safeIdx >= 0;

    if (safeIdx >= 0) {
      let placed = 0;
      while (placed < 10) {
        const r = Math.floor(Math.random() * 81);
        if (r === safeIdx || this.mineCells[r].mine) continue;
        this.mineCells[r].mine = true;
        placed++;
      }
      for (let i = 0; i < 81; i++) {
        if (this.mineCells[i].mine) continue;
        const row = Math.floor(i / 9);
        const col = i % 9;
        let count = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = row + dr;
            const nc = col + dc;
            if (nr >= 0 && nr < 9 && nc >= 0 && nc < 9) {
              if (this.mineCells[nr * 9 + nc].mine) count++;
            }
          }
        }
        this.mineCells[i].adj = count;
      }
    }
  }

  private _revealMineCell(idx: number): void {
    const cell = this.mineCells[idx];
    if (!cell || cell.open || cell.flag) return;
    cell.open = true;
    if (cell.mine) {
      this.mineOver = true;
      this.mineCells.forEach((c) => {
        if (c.mine) c.open = true;
      });
      this.cb.onPlaySfx("error");
      return;
    }
    if (cell.adj === 0) {
      const row = Math.floor(idx / 9);
      const col = idx % 9;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = row + dr;
          const nc = col + dc;
          if (nr >= 0 && nr < 9 && nc >= 0 && nc < 9) {
            this._revealMineCell(nr * 9 + nc);
          }
        }
      }
    }
    const unrevealedSafe = this.mineCells.filter((c) => !c.mine && !c.open).length;
    if (unrevealedSafe === 0 && !this.mineOver) {
      this.mineWon = true;
      this.mineOver = true;
      this.cb.onPlaySfx("victory");
      this.mascots3D.summonOrCelebrateAll();
    }
  }

  private _populateMinesweeperBody(body: HTMLElement): void {
    if (this.mineCells.length !== 81) this._initMineBoard(-1);

    const renderGrid = () => {
      const flags = this.mineCells.filter((c) => c.flag).length;
      const numColors = [
        "",
        "#0000ff",
        "#008000",
        "#ff0000",
        "#000080",
        "#800000",
        "#008080",
        "#000000",
        "#808080",
      ];
      body.innerHTML = `
        <div class="xp-mine-wrap">
          <div class="xp-mine-hud">
            <span>${String(Math.max(0, 10 - flags)).padStart(3, "0")}</span>
            <button type="button" class="xp-mine-reset">${this.mineWon ? "WIN!" : this.mineOver ? "RETRY" : "NEW"}</button>
            <span>009</span>
          </div>
          <div class="xp-mine-grid">
            ${this.mineCells
              .map((c, i) => {
                let txt = "";
                let col = "#111";
                if (c.open) {
                  if (c.mine) txt = "*";
                  else if (c.adj > 0) {
                    txt = String(c.adj);
                    col = numColors[c.adj];
                  }
                } else if (c.flag) {
                  txt = "P";
                  col = "#c91818";
                }
                return `<button type="button" class="xp-mine-cell ${c.open ? "is-open" : ""}" data-mc="${i}" style="color:${col}">${txt}</button>`;
              })
              .join("")}
          </div>
        </div>
      `;

      body.querySelector(".xp-mine-reset")?.addEventListener("click", () => {
        this._initMineBoard(-1);
        this.cb.onPlaySfx("click");
        renderGrid();
      });

      body.querySelectorAll<HTMLButtonElement>("[data-mc]").forEach((btn) => {
        const idx = Number(btn.dataset.mc);
        btn.addEventListener("click", () => {
          if (this.mineOver) return;
          if (!this.mineStarted) this._initMineBoard(idx);
          this._revealMineCell(idx);
          this.cb.onPlaySfx("click");
          renderGrid();
        });
        btn.addEventListener("contextmenu", (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (this.mineOver || this.mineCells[idx].open) return;
          this.mineCells[idx].flag = !this.mineCells[idx].flag;
          this.cb.onPlaySfx("click");
          renderGrid();
        });
      });
    };

    renderGrid();
  }

  // ==========================================================================
  // Application 5, 6, 7: CS 1.5 Reflex Range, IE6 Millennium Portal & Meteor Blade
  // ==========================================================================

  private _populateCs15Body(body: HTMLElement): void {
    const renderCs = () => {
      body.innerHTML = `
        <div style="flex:1;background:linear-gradient(180deg,#2c261e 0%,#1a1612 100%);color:#f2b63d;padding:12px;display:flex;flex-direction:column;gap:8px;">
          <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(242,182,61,0.35);padding-bottom:6px;">
            <strong>COUNTER-STRIKE 1.5 // DE_DUST2 AIM RANGE</strong>
            <span>SCORE: <b>${this.csHits}</b></span>
          </div>
          <div class="cs-arena" style="flex:1;position:relative;background:radial-gradient(circle at 50% 60%,#c9ad7c 0%,#8c6f46 75%,#4a3822 100%);border:1px solid #8c6d2e;cursor:crosshair;overflow:hidden;">
            <button type="button" class="cs-target" style="position:absolute;left:${this.csTargetPos.x}%;top:${this.csTargetPos.y}%;transform:translate(-50%,-50%);width:36px;height:36px;border-radius:50%;border:2px solid #fff;background:radial-gradient(circle,#ff3624 0 35%,#fff 36% 62%,#d92616 63% 100%);cursor:crosshair;"></button>
          </div>
          <small style="color:#c9b48b">${this.t("点击准星标靶练习甩枪反应！每满 5 分大肥鱼会跳起来喝彩！", "Click the target to practice your 2004 CS 1.5 flick shots!")}</small>
        </div>
      `;
      body.querySelector(".cs-target")?.addEventListener("click", (e) => {
        e.stopPropagation();
        this.csHits++;
        this.csTargetPos = {
          x: 15 + Math.random() * 70,
          y: 18 + Math.random() * 64,
        };
        this.cb.onPlaySfx("click");
        if (this.csHits % 5 === 0) {
          this.mascots3D.pokeMascotById(
            "fatfish",
            `好枪法！CS 1.5 靶场已经连中 ${this.csHits} 靶啦！`,
            `Nice flick shot! ${this.csHits} hits in CS 1.5!`,
          );
        }
        renderCs();
      });
    };
    renderCs();
  }

  private _populateTtPlayerBody(body: HTMLElement): void {
    const renderTt = () => {
      const tracks = [
        {
          name: "01. 千禧午后 · 梦核微风 (Dreamcore Poolroom Rhodes)",
          bpm: "78 BPM · Tape Rhodes + Music Box",
        },
        {
          name: "02. 果冻气泡 · 千禧开机 (Frutiger Aero Y2K Groove)",
          bpm: "108 BPM · Glassy Marimba + Synth",
        },
        {
          name: "03. 旧梦回廊 · 阈限空间 (Liminal VHS Tape Pad)",
          bpm: "66 BPM · Warm Analog Drift + Bells",
        },
        {
          name: "04. 微机室的晴天 · 2003 怀旧八音盒 (Campus Music Box)",
          bpm: "74 BPM · Crystalline Celesta + Pluck",
        },
      ];
      body.innerHTML = `
        <div style="flex:1;background:linear-gradient(180deg,#182442 0%,#0f172b 100%);color:#d6e9ff;padding:12px;display:flex;flex-direction:column;gap:10px;overflow-y:auto;">
          <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;background:rgba(8,14,28,0.8);border:1px solid #3c65b8;">
            <div>
              <div style="color:#7af59b;font-weight:700;">♫ ${tracks[this.rpTrackIdx].name}</div>
              <small style="color:#8fb2de;">${tracks[this.rpTrackIdx].bpm}</small>
            </div>
            <button type="button" class="xp-ranger-btn ${this.rpPlaying ? "is-on" : ""}" data-tt-toggle="1">
              ${this.rpPlaying ? this.t("❚❚ 播放中", "❚❚ PLAYING") : this.t("▶ 点击播放", "▶ PLAY BGM")}
            </button>
          </div>
          <div style="display:flex;flex-direction:column;gap:5px;">
            ${tracks
              .map(
                (tr, idx) => `
              <button type="button" class="xp-ranger-btn ${idx === this.rpTrackIdx ? "is-on" : ""}" style="text-align:left;padding:7px 10px;" data-tt-sel="${idx}">
                ${idx === this.rpTrackIdx ? "▶ " : "   "}${tr.name}
              </button>
            `,
              )
              .join("")}
          </div>
          <small style="color:#8da9cc;">${this.t("致敬千千静听 TTPlayer 4.6 · 实时 WebAudio 合成梦核磁带抖动与八音盒和声，桌面 3D 小人与三维音箱将随节拍律动。", "Tribute to TTPlayer 4.6 — Real-time WebAudio Dreamcore tape-warble & celesta synthesizer.")}</small>
        </div>
      `;

      body.querySelector("[data-tt-toggle]")?.addEventListener("click", () => {
        this.rpPlaying = !this.rpPlaying;
        if (this.rpPlayBtn) this.rpPlayBtn.textContent = this.rpPlaying ? "❚❚" : "▶";
        this.cb.onMusicStateChange(this.rpPlaying, this.rpTrackIdx, this.rpVolume);
        renderTt();
      });

      body.querySelectorAll<HTMLButtonElement>("[data-tt-sel]").forEach((b) => {
        b.addEventListener("click", () => {
          this.rpTrackIdx = Number(b.dataset.ttSel);
          this.rpPlaying = true;
          const trk = REAL_TRACKS[this.rpTrackIdx];
          if (this.rpTitleEl) this.rpTitleEl.textContent = `▶ ${trk.file}`;
          if (this.rpPlayBtn) this.rpPlayBtn.textContent = "❚❚";
          this.cb.onMusicStateChange(true, this.rpTrackIdx, this.rpVolume);
          this.mascots3D.pokeMascotById(
            "fatfish",
            `千千静听已切换至梦核曲目 0${this.rpTrackIdx + 1}～噗噜！`,
            `TTPlayer switched to Dreamcore Track 0${this.rpTrackIdx + 1}!`,
          );
          renderTt();
        });
      });
    };
    renderTt();
  }

  private _populateIe6Body(body: HTMLElement): void {
    body.innerHTML = `
      <div class="xp-explorer-toolbar">
        <button type="button" class="xp-tool-btn" data-ie-act="mascots">✦ ${this.t("召唤 3D 萌宠", "Summon Mascots")}</button>
        <button type="button" class="xp-tool-btn" data-ie-act="ttplayer">♫ ${this.t("梦核电台", "Dreamcore Radio")}</button>
        <button type="button" class="xp-tool-btn" data-ie-act="edrive">${this.t("云端工坊 (E:)", "Cloud Works (E:)")}</button>
        <a class="xp-tool-btn" href="./projects/" style="text-decoration:none">${this.t("独立项目总览 ↗", "Projects Atlas ↗")}</a>
      </div>
      <div class="xp-address-bar">
        <span>${this.t("地址(D)", "Address")}</span>
        <div class="xp-address-input">http://zh.mhrpedia.org/wiki/MHR_Millennium_Atlas</div>
      </div>
      <div style="flex:1;background:#f9f9f9;display:flex;overflow:hidden;">
        <aside style="width:136px;background:#f3f3f3;border-right:1px solid #aaaaaa;padding:10px 8px;font-size:12px;color:#222;flex-shrink:0;">
          <div style="font-weight:700;color:#0b3c8c;margin-bottom:6px;padding-bottom:4px;border-bottom:1px solid #ccc;">MHRpedia 百科</div>
          <div style="line-height:1.8;color:#002bb8;">
            <div>· ${this.t("首页 · 2004", "Main Page")}</div>
            <div>· ${this.t("人间城廓四幕", "Urban Chapters")}</div>
            <div>· ${this.t("云端服务矩阵", "Cloud Services")}</div>
            <div>· ${this.t("三维桌面伙伴", "3D AI Mascots")}</div>
          </div>
        </aside>
        <div style="flex:1;background:#ffffff;padding:12px 16px;overflow-y:auto;color:#111;">
          <h3 style="margin:0 0 6px;padding-bottom:4px;border-bottom:1px solid #aaa;font-family:Georgia,serif;font-weight:400;font-size:18px;">
            MHR — ${this.t("自建服务与站点备忘", "Personal Sites & Self-Hosted Services")}
          </h3>
          <p style="margin:0 0 10px;line-height:1.55;color:#252525;">
            ${this.t("这里用老版维基百科的样式做了一页便签：前面是一座手绘微缩城市，这边是一台摆在树林里的 2004 老电脑，顺手把平时自己在用的几个线上服务收在下面。", "A quick index styled after 2004 Wikipedia, linking our ink-and-wash city, this woodland Windows XP machine, and everyday self-hosted tools below.")}
          </p>
          <p class="xp-group-heading">${this.t("线上云端服务与开源基建", "Live Cloud Infrastructure & Works")}</p>
          <div class="xp-drive-grid">
            ${MHR_CLOUD_WORKS.map(
              (w) => `
              <a class="xp-drive-item" href="${w.url}" target="${w.url.startsWith("./") ? "_self" : "_blank"}" rel="noopener" style="text-decoration:none">
                ${xpSvgIcon("ie6")}
                <div><strong>${w.name}</strong><small>${w.addr}</small></div>
              </a>
            `,
            ).join("")}
          </div>
        </div>
      </div>
    `;
    body
      .querySelector("[data-ie-act='mascots']")
      ?.addEventListener("click", () => this.mascots3D.summonOrCelebrateAll());
    body
      .querySelector("[data-ie-act='ttplayer']")
      ?.addEventListener("click", () => this.openApp("ttplayer"));
    body
      .querySelector("[data-ie-act='edrive']")
      ?.addEventListener("click", () => {
        this.explorerFolder = "e_drive";
        this.openApp("explorer");
      });
  }

  private _populateMeteorBody(body: HTMLElement): void {
    body.innerHTML = `
      <div style="flex:1;background:linear-gradient(180deg,#122238 0%,#0b1320 100%);color:#d6ecff;padding:12px;display:flex;flex-direction:column;gap:9px;overflow-y:auto;">
        <strong style="color:#78e2ff;">昱泉国际《流星蝴蝶剑.net》 · 钟乳洞四方阵出招表</strong>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;">
          <button type="button" class="xp-ranger-btn" data-mb="凤舞九天 (←→↑A)">长剑绝学 · 凤舞九天</button>
          <button type="button" class="xp-ranger-btn" data-mb="威震八方 (↓↓↑A)">长枪破防 · 威震八方</button>
          <button type="button" class="xp-ranger-btn" data-mb="血残气丧 (↑↓↓A)">匕首暗杀 · 血残气丧</button>
          <button type="button" class="xp-ranger-btn" data-mb="大悲赋 (←→↓A)">锤系大招 · 大悲赋</button>
        </div>
        <p style="margin:0;color:#9bbad9;line-height:1.45;">${this.t("点击任意招式按钮，桌面的三维小人们会在屏幕前替你演练喝彩！", "Click any classic 2002 martial arts combo to see the 3D mascots cheer!")}</p>
      </div>
    `;
    body.querySelectorAll<HTMLButtonElement>("[data-mb]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const move = btn.dataset.mb!;
        this.mascots3D.pokeMascotById(
          "gpt",
          `怒气已满！使出绝招——${move}！`,
          `Rage 100%! Unleashing ${move}!`,
        );
      });
    });
  }

  // ==========================================================================
  // SwitchLab × Windows XP Notepad Diegetic Screen Typing & 3D Key Linkage
  // ==========================================================================

  private static readonly SWITCHLAB_VERSES = [
    "sunlight dapples the warm oak desk in summer breeze",
    "custom mechanical switches sing beneath woodland leaves",
    "welcome back to 2004 dreamcore afternoon reverie",
    "blue sky white cumulus clouds over the sparkling lake",
  ];

  private _populateNotepadBody(body: HTMLElement): void {
    body.innerHTML = `
      <div class="xp-notepad-wrap">
        <div class="xp-np-ribbon">
          <div class="xp-np-group">
            <span class="xp-np-group-label">${this.t("轴体", "Switch")}:</span>
            <button type="button" class="xp-np-btn" data-np-sw="oilking">${this.t("Oil King 麻将音", "Oil King")}</button>
            <button type="button" class="xp-np-btn" data-np-sw="mxblue">${this.t("Cherry 青轴", "MX Blue")}</button>
            <button type="button" class="xp-np-btn" data-np-sw="holypanda">${this.t("Holy Panda 石子音", "Holy Panda")}</button>
          </div>
          <span class="xp-np-sep"></span>
          <div class="xp-np-group">
            <span class="xp-np-group-label">${this.t("键帽", "Caps")}:</span>
            <button type="button" class="xp-np-btn" data-np-cw="0">${this.t("复古灰白", "Retro")}</button>
            <button type="button" class="xp-np-btn" data-np-cw="1">${this.t("林间青瓷", "Celadon")}</button>
            <button type="button" class="xp-np-btn" data-np-cw="2">${this.t("暗夜客制", "Dolch")}</button>
          </div>
          <span class="xp-np-sep"></span>
          <div class="xp-np-group">
            <button type="button" class="xp-np-btn" data-np-mode="free">${this.t("自由打字", "Free Pad")}</button>
            <button type="button" class="xp-np-btn" data-np-mode="verse">${this.t("跟打测速", "Speed Test")}</button>
            <button type="button" class="xp-np-btn is-auto" data-np-act="auto">${this.t("自动试轴", "Auto-Type")}</button>
            <button type="button" class="xp-np-btn" data-np-act="clear">${this.t("清空", "Clear")}</button>
          </div>
        </div>

        <div class="xp-np-linkage-bar">
          <div class="xp-np-linkage-left">
            <span class="xp-np-keycap-badge">READY</span>
            <span class="xp-np-link-desc"></span>
          </div>
          <span class="xp-np-metrics">WPM 0 · 0 KEYS</span>
        </div>

        <div class="xp-np-paper" tabindex="0" aria-label="${this.t("屏幕打字区", "Screen typing paper")}">
          <div class="xp-np-free-view">
            <span class="xp-np-free-hint">${this.t("直接敲键盘，或用鼠标点桌上的机械键帽，都能在这里打字：", "Type on your keyboard or click the 3D keycaps on the desk:")}</span>
            <pre class="xp-np-free-sheet"><span class="xp-np-free-content"></span><i class="xp-np-caret"></i></pre>
          </div>
          <div class="xp-np-verse-stage" hidden>
            <span class="xp-np-verse-kicker">CLICKS × SWITCHLAB GUIDED TYPING STREAM</span>
            <div class="xp-np-verse-line"></div>
          </div>
        </div>

        <div class="xp-np-statusbar">
          <span class="xp-np-status-left"></span>
          <span class="xp-np-status-right">UTF-8 · Windows XP Professional</span>
        </div>
      </div>
    `;

    body.querySelectorAll<HTMLButtonElement>("[data-np-sw]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const sw = btn.dataset.npSw as "oilking" | "mxblue" | "holypanda";
        this.npSwitch = sw;
        this.cb.onConfigureKeyboard?.({ profile: sw });
        this._syncNotepadDom();
      });
    });

    body.querySelectorAll<HTMLButtonElement>("[data-np-cw]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const cw = Number(btn.dataset.npCw);
        this.npColorway = cw;
        this.cb.onConfigureKeyboard?.({ colorwayIdx: cw });
        this._syncNotepadDom();
      });
    });

    body.querySelectorAll<HTMLButtonElement>("[data-np-mode]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.npMode = btn.dataset.npMode as "free" | "verse";
        this.cb.onPlaySfx("click");
        this._syncNotepadDom();
      });
    });

    body.querySelectorAll<HTMLButtonElement>("[data-np-act]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const act = btn.dataset.npAct!;
        if (act === "auto") {
          this.npAutoType = !this.npAutoType;
          this.cb.onConfigureKeyboard?.({ autoType: this.npAutoType });
          this._syncNotepadDom();
        } else if (act === "clear") {
          this.npText = "";
          this.npVerseCursor = 0;
          this.npStrokeCount = 0;
          this.npCorrectCount = 0;
          this.npFirstStrokeAt = 0;
          this.npWpm = 0;
          this.npLastKey = "CLEAR";
          this.cb.onPlaySfx("click");
          this._syncNotepadDom();
        }
      });
    });

    this._syncNotepadDom();
  }

  private _syncNotepadDom(pulseBadge = false): void {
    const win = this.windows.get("notepad");
    if (!win?.el) return;
    const el = win.el;

    el.querySelectorAll<HTMLButtonElement>("[data-np-sw]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.npSw === this.npSwitch);
    });
    el.querySelectorAll<HTMLButtonElement>("[data-np-cw]").forEach((b) => {
      b.classList.toggle("is-active", Number(b.dataset.npCw) === this.npColorway);
    });
    el.querySelectorAll<HTMLButtonElement>("[data-np-mode]").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.npMode === this.npMode);
    });
    const autoBtn = el.querySelector<HTMLButtonElement>("[data-np-act='auto']");
    if (autoBtn) {
      autoBtn.classList.toggle("is-active", this.npAutoType);
      autoBtn.textContent = this.npAutoType
        ? this.t("自动试轴 ON", "Auto ON")
        : this.t("自动试轴", "Auto-Type");
    }

    const badge = el.querySelector<HTMLElement>(".xp-np-keycap-badge");
    if (badge) {
      badge.textContent = this.npLastKey;
      if (pulseBadge) {
        badge.classList.add("is-pressed");
        clearTimeout(this.npBadgeTimer);
        this.npBadgeTimer = window.setTimeout(() => {
          badge.classList.remove("is-pressed");
        }, 115);
      }
    }

    const swNames = {
      oilking: this.t("佳达隆油王轴 55g 麻将音", "Gateron Oil King 55g"),
      mxblue: this.t("Cherry MX 青轴 60g 段落音", "Cherry MX Blue 60g"),
      holypanda: this.t("Holy Panda 圣熊猫 67g 石子音", "Holy Panda 67g"),
    };
    const srcNames = {
      physical: this.t("实体键盘联动", "Physical Key"),
      virtual3d: this.t("3D 键帽点按联动", "3D Keycap Click"),
      auto: this.t("自动试轴联动", "Auto-Type Stream"),
    };
    const descEl = el.querySelector<HTMLElement>(".xp-np-link-desc");
    if (descEl) {
      descEl.innerHTML = `<strong>${srcNames[this.npLastSource]}</strong> · ${swNames[this.npSwitch]}`;
    }

    const metricsEl = el.querySelector<HTMLElement>(".xp-np-metrics");
    if (metricsEl) {
      const acc =
        this.npMode === "verse" && this.npStrokeCount > 0
          ? ` · ACC ${Math.round((this.npCorrectCount / this.npStrokeCount) * 100)}%`
          : "";
      metricsEl.textContent = `WPM ${this.npWpm}${acc} · ${this.npStrokeCount} ${this.t("键", "KEYS")}`;
    }

    const freeView = el.querySelector<HTMLElement>(".xp-np-free-view");
    const verseView = el.querySelector<HTMLElement>(".xp-np-verse-stage");
    if (freeView && verseView) {
      freeView.hidden = this.npMode !== "free";
      verseView.hidden = this.npMode !== "verse";
    }

    if (this.npMode === "free") {
      const contentEl = el.querySelector<HTMLElement>(".xp-np-free-content");
      if (contentEl) {
        contentEl.textContent = this.npText;
      }
      const paper = el.querySelector<HTMLElement>(".xp-np-paper");
      if (paper) {
        paper.scrollTop = paper.scrollHeight;
      }
    } else {
      const verse =
        MillenniumXpSystem.SWITCHLAB_VERSES[this.npVerseIdx] ??
        MillenniumXpSystem.SWITCHLAB_VERSES[0];
      const lineEl = el.querySelector<HTMLElement>(".xp-np-verse-line");
      if (lineEl) {
        const done = verse.slice(0, this.npVerseCursor);
        const cur = verse[this.npVerseCursor] ?? " ";
        const todo = verse.slice(this.npVerseCursor + 1);
        const escHtml = (s: string) =>
          s
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");
        lineEl.innerHTML =
          `<span class="xp-np-ch-done">${escHtml(done)}</span>` +
          `<span class="xp-np-ch-cur${this.npVerseErrFlash ? " is-err" : ""}">${cur === " " ? "&nbsp;" : escHtml(cur)}</span>` +
          `<span class="xp-np-ch-todo">${escHtml(todo)}</span>`;
      }
    }

    const statusLeft = el.querySelector<HTMLElement>(".xp-np-status-left");
    if (statusLeft) {
      const lines = this.npText.split("\n");
      const ln = lines.length;
      const col = (lines[lines.length - 1]?.length ?? 0) + 1;
      statusLeft.textContent =
        this.npMode === "free"
          ? this.t(`第 ${ln} 行，第 ${col} 列`, `Ln ${ln}, Col ${col}`)
          : this.t(`跟打第 ${this.npVerseIdx + 1}/${MillenniumXpSystem.SWITCHLAB_VERSES.length} 句 · 已输入 ${this.npVerseCursor} 字`, `Line ${this.npVerseIdx + 1}/${MillenniumXpSystem.SWITCHLAB_VERSES.length}`);
    }
  }

  syncMechKeyboardConfig(cfg: {
    profile: "oilking" | "mxblue" | "holypanda";
    colorwayIdx: number;
    autoTyping: boolean;
  }): void {
    this.npSwitch = cfg.profile;
    this.npColorway = cfg.colorwayIdx;
    this.npAutoType = cfg.autoTyping;
    this._syncNotepadDom(false);
  }

  handleMechKeyStroke(ev: {
    code: string;
    char: string;
    label: string;
    source: "physical" | "virtual3d" | "auto";
    inNativeInput: boolean;
    profile: "oilking" | "mxblue" | "holypanda";
    colorwayIdx: number;
  }): void {
    this.npSwitch = ev.profile;
    this.npColorway = ev.colorwayIdx;
    this.npLastKey = ev.label || ev.code;
    this.npLastSource = ev.source;

    const now = performance.now();
    if (this.npFirstStrokeAt === 0) this.npFirstStrokeAt = now;
    this.npStrokeCount++;
    const mins = Math.max(0.04, (now - this.npFirstStrokeAt) / 60000);
    this.npWpm = Math.min(220, Math.round(this.npStrokeCount / 5 / mins));

    // 1) If user is physically typing inside a native XP <input>/<textarea> (e.g. OICQ chat box),
    //    update our telemetry badge without double-inserting the character.
    if (ev.inNativeInput && ev.source === "physical") {
      this._syncNotepadDom(true);
      return;
    }

    // 2) If an XP <input> (like OICQ chat) is actively focused and the user clicked a 3D keycap on the desk,
    //    type directly into that focused XP <input>!
    const activeEl = document.activeElement as
      | HTMLInputElement
      | HTMLTextAreaElement
      | null;
    if (
      ev.source === "virtual3d" &&
      activeEl &&
      this.screenMount.contains(activeEl) &&
      (activeEl.tagName === "INPUT" || activeEl.tagName === "TEXTAREA")
    ) {
      if (ev.code === "Backspace") {
        activeEl.value = activeEl.value.slice(0, -1);
      } else if (ev.code === "Enter") {
        activeEl.form?.requestSubmit?.();
      } else if (ev.char) {
        activeEl.value += ev.char;
      }
      activeEl.dispatchEvent(new Event("input", { bubbles: true }));
      this._syncNotepadDom(true);
      return;
    }

    // 3) Ensure the Windows XP "林间试轴打字台 - 记事本" window is open & visible on the monitor screen!
    const npWin = this.windows.get("notepad");
    if (!npWin || npWin.minimized) {
      this.openApp("notepad", { silent: true });
    } else {
      this._focusWindow("notepad");
    }

    // 4) Apply keystroke directly to the active XP screen mode ("free" Notepad or "verse" Speed Test)!
    if (this.npMode === "free") {
      if (ev.code === "Backspace") {
        this.npText = this.npText.slice(0, -1);
      } else if (ev.code === "Escape") {
        // Keep text intact; flash ESC badge on screen
      } else if (ev.char) {
        this.npText += ev.char;
        if (this.npText.length > 420) {
          this.npText = this.npText.slice(this.npText.length - 340);
        }
      }
    } else {
      const verse =
        MillenniumXpSystem.SWITCHLAB_VERSES[this.npVerseIdx] ??
        MillenniumXpSystem.SWITCHLAB_VERSES[0];
      if (ev.code === "Backspace") {
        if (this.npVerseCursor > 0) this.npVerseCursor--;
      } else if (ev.code === "Enter") {
        this.npVerseIdx =
          (this.npVerseIdx + 1) % MillenniumXpSystem.SWITCHLAB_VERSES.length;
        this.npVerseCursor = 0;
      } else if (ev.char && ev.char.length === 1) {
        const expected = verse[this.npVerseCursor];
        if (ev.char.toLowerCase() === expected) {
          this.npCorrectCount++;
          this.npVerseCursor++;
          this.npVerseErrFlash = false;
          if (this.npVerseCursor >= verse.length) {
            this.npVerseIdx =
              (this.npVerseIdx + 1) %
              MillenniumXpSystem.SWITCHLAB_VERSES.length;
            this.npVerseCursor = 0;
          }
        } else {
          this.npVerseErrFlash = true;
          clearTimeout(this.npErrTimer);
          this.npErrTimer = window.setTimeout(() => {
            this.npVerseErrFlash = false;
            this._syncNotepadDom(false);
          }, 260);
        }
      }
    }

    this._syncNotepadDom(true);
  }

  // ==========================================================================
  // Per-Frame Sync with 3D Monitor Projection & 3D Mascots Overlay
  // ==========================================================================

  private _positionMascotBubble(
    rawX: number,
    rawY: number,
    behindCam = false,
  ): void {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const bw = Math.max(200, this.mascotBubbleEl.offsetWidth || 256);
    const bh = Math.max(64, this.mascotBubbleEl.offsetHeight || 86);
    const halfW = bw * 0.5;
    const padX = 18;
    const minTopY = bh + 16 + 52; // Clears top navigation HUD (`52px`) + bubble height + 16px tail!
    const maxBotY = vh - 18;

    const proj = this.lastProj;
    let cx = rawX;
    let cy = rawY;

    if (
      behindCam ||
      !Number.isFinite(rawX) ||
      !Number.isFinite(rawY) ||
      proj?.viewMode === "focus" ||
      rawY > vh + 90
    ) {
      // In close-up Screen Focus mode (or when doll is below bottom frustum edge), dock cleanly beside lower-left bezel
      cx = proj
        ? Math.max(halfW + padX, proj.left - halfW * 0.45)
        : halfW + 28;
      cy = Math.min(maxBotY, vh - 32);
    } else if (proj && proj.powerOn) {
      // Prevent the speech bubble box `[cx-halfW, cx+halfW] x [cy-14-bh, cy-14]` from colliding with the 3D LCD screen!
      const sLeft = proj.left - 10;
      const sRight = proj.left + proj.width + 10;
      const sTop = proj.top - 10;
      const sBot = proj.top + proj.height + 12;

      const bTop = cy - 14 - bh;
      const bBot = cy - 14;
      const overlapsY = bBot > sTop && bTop < sBot;
      const overlapsX = cx + halfW > sLeft && cx - halfW < sRight;

      if (overlapsX && overlapsY) {
        const sMidX = (sLeft + sRight) * 0.5;
        const leftCandidate = sLeft - 12 - halfW;
        const rightCandidate = sRight + 12 + halfW;
        const belowCandidate = sBot + 14 + bh;

        if (rawX <= sMidX && leftCandidate >= halfW + padX) {
          cx = leftCandidate;
        } else if (rawX > sMidX && rightCandidate <= vw - halfW - padX) {
          cx = rightCandidate;
        } else if (belowCandidate <= maxBotY) {
          cy = belowCandidate;
        } else if (leftCandidate >= halfW + padX) {
          cx = leftCandidate;
        } else if (rightCandidate <= vw - halfW - padX) {
          cx = rightCandidate;
        }
      }
    }

    const clampedX = Math.max(halfW + padX, Math.min(vw - halfW - padX, cx));
    const clampedY = Math.max(minTopY, Math.min(maxBotY, cy));
    // Point the little speech tail smoothly toward the doll's actual horizontal position!
    const tailOffsetPct = Math.max(
      16,
      Math.min(84, 50 + ((rawX - clampedX) / Math.max(1, bw)) * 100),
    );
    this.mascotBubbleEl.style.setProperty("--tail-x", `${tailOffsetPct.toFixed(1)}%`);
    this.mascotBubbleEl.style.left = `${clampedX.toFixed(1)}px`;
    this.mascotBubbleEl.style.top = `${clampedY.toFixed(1)}px`;
  }

  private _showMascotSpeechBubble(
    name: string,
    accent: string,
    text: string,
    x: number,
    y: number,
    behindCam = false,
  ): void {
    clearTimeout(this.bubbleTimer);
    this.mascotBubbleEl.innerHTML = `<strong style="color:${accent}">[${name}]</strong><span></span>`;
    this.mascotBubbleEl.querySelector("span")!.textContent = text;
    this.mascotBubbleEl.dataset.visible = "true";
    this._positionMascotBubble(x, y, behindCam);

    this.bubbleTimer = window.setTimeout(() => {
      this.mascotBubbleEl.dataset.visible = "false";
    }, 4500);
  }

  private _updateClock(): void {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    this.clockEl.textContent = `${hh}:${mm}`;
  }

  updateFrame(
    proj: MillenniumScreenProjection,
    time: number,
    rawDt: number,
    beatLevel: number,
  ): void {
    this.lastProj = proj;

    this.screenMount.dataset.power = String(proj.powerOn);
    this.screenMount.dataset.crt = String(proj.crtFilter);
    this.screenMount.dataset.viewMode = proj.viewMode;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (vw !== this.lastScreenW || vh !== this.lastScreenH) {
      this.lastScreenW = vw;
      this.lastScreenH = vh;
      this.css3dRenderer.setSize(vw, vh);
      this.mascots3D.resize(vw, vh);
    }

    // Sync Three.js CSS3DRenderer camera to exact 3D pose of WildernessStage!
    // In 3/4 Bedroom Diorama view, Windows XP tilts in true 3D inside the silver HP monitor;
    // in Focus view, it aligns fronto-parallel at crisp native 1024x768!
    // Slightly oversize (+4mm total, matched by 3px dark bezel-gasket padding on .xp-screen-mount)
    // behind the WebGL depth-tested hole-punch so there is ZERO subpixel gap at any 3/4 orbit angle!
    const scaleX = (proj.screenWorldW + 0.004) / 1024;
    const scaleY = (proj.screenWorldH + 0.004) / 820;
    this.css3dObject.scale.set(scaleX, scaleY, scaleX);
    this.css3dObject.position.set(0, proj.screenWorldY, proj.screenWorldZ);
    this.css3dObject.rotation.set(proj.screenTiltX, 0, 0);

    this.css3dCamera.fov = proj.camFov;
    this.css3dCamera.aspect = vw / Math.max(1, vh);
    this.css3dCamera.position.set(proj.camX, proj.camY, proj.camZ);
    this.css3dCamera.quaternion.set(
      proj.camQuat[0],
      proj.camQuat[1],
      proj.camQuat[2],
      proj.camQuat[3],
    );
    this.css3dCamera.updateProjectionMatrix();
    this.css3dCamera.updateMatrixWorld(true);
    this.css3dRenderer.render(this.css3dScene, this.css3dCamera);

    // Update RealPlayer live 60fps cinema / audio spectrum frame
    this._renderRealPlayerFrame(time, rawDt);

    // Collect normalized XP window ledges (0..1) so 3D mascots perch accurately at ANY 3D orbit!
    const ledges: XpWindowLedge[] = [];
    let highest: WinState | null = null;
    for (const w of this.windows.values()) {
      if (!w.minimized && (!highest || w.z > highest.z)) highest = w;
    }
    for (const w of this.windows.values()) {
      if (w.minimized || w.maximized) continue;
      ledges.push({
        id: w.id,
        uLeft: w.leftPct / 100,
        uRight: (w.leftPct + w.widthPct) / 100,
        vTop: w.topPct / 100,
        focused: w === highest,
      });
    }

    this.mascots3D.setBeatLevel(this.rpPlaying ? beatLevel : 0);
    this.mascots3D.syncLayout(proj, ledges);
    this.mascots3D.updateAndRender(time, rawDt);
  }

  dispose(): void {
    clearTimeout(this.bubbleTimer);
    clearTimeout(this.npBadgeTimer);
    clearTimeout(this.npErrTimer);
    clearInterval(this.clockTimer);
    window.removeEventListener("pointermove", this._onGlobalPointerMove);
    window.removeEventListener("pointerup", this._onGlobalPointerUp);
    this.mascots3D.dispose();
    this.mascotBubbleEl?.remove();
    this.rootEl.remove();
  }
}
