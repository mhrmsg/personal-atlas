import "./style.css";
import { profile, journey } from "./content";
import type { Locale } from "./content";
import { locations } from "./terrain";
import { wildernessMeta } from "./celestial-content";
import { arrow, atlasMark } from "./artwork";
import { cityMapArtwork } from "./city-artwork";
import type { createWorld, PaletteMode, RealmMode } from "./scene";
import type { SaoGameSnapshot, SaoSfxCue } from "./wilderness";
import { sharedSaoAudio } from "./sao-audio";
import {
  mountSAOLinkStartOverlay,
  type SAOLinkStartInstance,
} from "./sao-link-start";
import { MillenniumXpSystem } from "./xp-desktop";
import { WorldlineDivergenceLoader } from "./worldline-loader";

const app = document.querySelector<HTMLDivElement>("#app")!;
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const palettes: PaletteMode[] = ["morning", "twilight", "blueprint"];
let locale: Locale = "zh",
  realm: RealmMode = "city",
  chapter = -1,
  wildernessSunbreak = false,
  saoRaidSunbreak = false,
  saoRaidActive = false,
  mapMode = false,
  detail = false,
  motion = !reduce.matches,
  effects = true,
  palette: PaletteMode = "morning";
let world: ReturnType<typeof createWorld> | undefined;
let saoIntro: SAOLinkStartInstance | null = null;
let cityWorldlineLoader: WorldlineDivergenceLoader | null = null;
let hasPlayedInitialCityWorldline = false;
let xpSystem: MillenniumXpSystem | null = null;
let hasPlayedInitialDive = false;
let diveActive = false;
let wildernessAssetReady = false;
let wildernessStreamPct = 0;
let wildernessPreloadInjected = false;

function preloadWildernessAssets() {
  if (wildernessPreloadInjected || typeof document === "undefined") return;
  wildernessPreloadInjected = true;
  for (const href of [
    "/assets/wilderness/millennium_dreamcore_scene.glb?v=2004lively8",
    "/assets/wilderness/xp_anime_girls.glb?v=2026aigirls3",
  ]) {
    const link = document.createElement("link");
    link.rel = "preload";
    link.as = "fetch";
    link.crossOrigin = "anonymous";
    link.href = href;
    document.head.appendChild(link);
  }
  void import("./wilderness").catch(() => {});
}
let bgmWantedPlaying = true;
let bgmTrackIndex = 0;
let bgmVolume = 0.78;
let lastFrameStamp = performance.now();

let reverseHands = false;
let skillOrder: (0 | 1 | 2 | 3)[] = [0, 1, 2, 3];
let selectedSlot = -1;
let lastWeaponLevel = 0;

let version = 0,
  ready = false,
  failed = false,
  menuFocus: HTMLElement | null = null;
let titleTimer = 0,
  panelTimer = 0,
  loadingTimer = 0,
  portalTimer = 0,
  toastTimer = 0;
let restoreStoryFocus = false;

const t = (zh: string, en: string) => (locale === "zh" ? zh : en);
const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const q = <T extends Element = HTMLElement>(s: string) =>
  document.querySelector<T>(s)!;

interface MillenniumHudRefs {
  audioLabel: HTMLElement;
  audioWave: SVGPathElement | null;
  cameraToggleBtn: HTMLButtonElement;
  vistaToggleBtn: HTMLButtonElement;
  moodBtn: HTMLButtonElement;
  streamVeil: HTMLElement;
  streamFill: HTMLElement;
  streamPct: HTMLElement;
}
let millHud: MillenniumHudRefs | null = null;

interface SaoHudRefs {
  toast: HTMLElement;
  hpFill: HTMLElement;
  hpGhost: HTMLElement;
  hpPip: HTMLElement;
  hpText: HTMLElement;
  spFill: HTMLElement;
  spText: HTMLElement;
  overdriveFill: HTMLElement;
  lvlText: HTMLElement;
  floorWaveText: HTMLElement;
  colExpText: HTMLElement;
  comboBox: HTMLElement;
  comboNum: HTMLElement;
  comboBar: HTMLElement;
  skillCutin: HTMLElement;
  skillCutinName: HTMLElement;
  lockReticle: HTMLElement;
  targetWrap: HTMLElement;
  targetKicker: HTMLElement;
  targetName: HTMLElement;
  targetFill: HTMLElement;
  targetGhost: HTMLElement;
  targetHpText: HTMLElement;
  targetBars: HTMLElement;
  bannerWrap: HTMLElement;
  bannerTitle: HTMLElement;
  bannerSub: HTMLElement;
  bannerCta: HTMLButtonElement;
  skillBtns: HTMLButtonElement[];
  skillCurtains: HTMLElement[];
  skillTimers: HTMLElement[];
  dodgeCurtain: HTMLElement;
  crystalBtn: HTMLButtonElement;
  crystalCost: HTMLElement;
  overdriveBtn: HTMLButtonElement;
  overdriveCurtain: HTMLElement;
  overdriveCost: HTMLElement;
  menuLvl: HTMLElement;
  menuAtk: HTMLElement;
  menuTemper: HTMLElement;
  menuCol: HTMLElement;
  menuTemperTier: HTMLElement;
  menuTemperBtn: HTMLButtonElement;
  menuCrystalHeld: HTMLElement;
  menuCrystalBtn: HTMLButtonElement;
  dmgPool: HTMLElement[];
}
let saoHud: SaoHudRefs | null = null;
const damageBounds = new Float32Array(16 * 3);
let ghostHpPct = 100;
let ghostBossPct = 100;
let lastHudTime = 0;

function paletteLabel(mode: PaletteMode) {
  if (mode === "twilight") return t("夜色", "NIGHT");
  if (mode === "blueprint") return t("蓝图", "BLUEPRINT");
  return t("纸色", "PAPER");
}

function syncThemeAttributes() {
  document.documentElement.dataset.palette = palette;
  document.documentElement.dataset.realm = realm;
  document.documentElement.dataset.saoRaid = String(saoRaidActive);
  const meta = document.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]',
  );
  if (meta) {
    meta.content =
      realm === "celestial"
        ? saoRaidActive
          ? "#F4F5F7"
          : "#EBE5DA"
        : palette === "twilight"
          ? "#1d242f"
          : palette === "blueprint"
            ? "#1a374f"
            : "#f3eed7";
  }
}

function syncMoodButtonLabel() {
  if (!millHud) return;
  const pressed = saoRaidActive ? saoRaidSunbreak : wildernessSunbreak;
  millHud.moodBtn.setAttribute("aria-pressed", String(pressed));
  millHud.moodBtn.textContent = saoRaidActive
    ? pressed
      ? t("黄昏", "SUNSET")
      : t("白天", "DAYLIGHT")
    : pressed
      ? t("夜晚", "NIGHT")
      : t("白天", "DAY");
}

function showWildernessToast(notice: { zh: string; en: string }) {
  const el = document.querySelector<HTMLElement>(".palace-toast");
  if (!el) return;
  clearTimeout(toastTimer);
  el.textContent = notice[locale];
  el.dataset.visible = "true";
  toastTimer = window.setTimeout(() => {
    el.dataset.visible = "false";
  }, 3400);
}

function syncLoadout() {
  world?.setLoadout(reverseHands, skillOrder);
  const rightEl = document.querySelector<HTMLElement>(".sao-right-hand");
  const leftEl = document.querySelector<HTMLElement>(".sao-left-hand");
  const rows = document.querySelector<HTMLElement>(".sao-remap");
  const deck = document.querySelector<HTMLElement>(".sao-skill-bar");
  const dodge = document.querySelector<HTMLElement>("[data-sao-act='dodge']");
  if (!rightEl || !leftEl || !rows || !deck || !dodge) return;

  const plus = lastWeaponLevel > 0 ? ` +${lastWeaponLevel}` : "";
  const weapons = [
    `${t("阐释者", "Elucidator")}${plus}`,
    `${t("逐暗者", "Dark Repulser")}${plus}`,
  ];
  rightEl.textContent = weapons[Number(reverseHands)];
  leftEl.textContent = weapons[Number(!reverseHands)];
  rows.replaceChildren();
  skillOrder.forEach((id, i) => {
    const slot = q<HTMLButtonElement>(`[data-sao-skill="${id}"]`);
    slot.querySelector(".sao-slot-key")!.textContent = String(i + 1);
    deck.insertBefore(slot, dodge);
    const row = document.createElement("button");
    row.type = "button";
    row.dataset.slot = String(i);
    row.setAttribute("aria-pressed", String(i === selectedSlot));
    const label = slot.querySelector(".sao-slot-name")!.textContent;
    const cost = slot.querySelector(".sao-slot-cost")!.textContent;
    row.innerHTML = `<b>0${i + 1}</b><span>${label}</span><small>${cost}</small>`;
    rows.append(row);
  });
}

function showSwordMenu(open: boolean) {
  const dialog = document.querySelector<HTMLDialogElement>(".sao-menu");
  if (!dialog) return;
  if (
    open === dialog.open ||
    (open &&
      (realm !== "celestial" || !saoRaidActive || diveActive || !world))
  )
    return;
  selectedSlot = -1;
  q(".sao-portrait").setAttribute("aria-pressed", "false");
  if (open) {
    syncLoadout();
    dialog.showModal();
    sharedSaoAudio.playSaoMenuOpen();
  } else {
    dialog.close();
    sharedSaoAudio.playMenuClose();
  }
  q(".palace-hud").classList.toggle("inspecting", open);
  world?.setSwordMenu(open || diveActive, open);
}

function bindSwordMenu() {
  const dialog = q<HTMLDialogElement>(".sao-menu");
  let backdropDrag = false;
  let dragMoved = 0;
  let prevX = 0;
  let prevY = 0;
  let ignoreBackdropClick = false;

  q(".sao-open-menu").addEventListener("click", () => showSwordMenu(true));
  dialog.addEventListener("cancel", (e) => {
    e.preventDefault();
    showSwordMenu(false);
  });

  dialog.addEventListener("pointerdown", (e) => {
    if ((e.target as HTMLElement).closest(".sao-menu-inner")) return;
    backdropDrag = true;
    dragMoved = 0;
    prevX = e.clientX;
    prevY = e.clientY;
    dialog.setPointerCapture(e.pointerId);
  });
  dialog.addEventListener("pointermove", (e) => {
    if (!backdropDrag) return;
    const dx = e.clientX - prevX;
    const dy = e.clientY - prevY;
    prevX = e.clientX;
    prevY = e.clientY;
    dragMoved += Math.abs(dx) + Math.abs(dy);
    if (dragMoved >= 4) {
      world?.stepInspectOrbit(dx, dy);
    }
  });
  const endBackdropDrag = (e: PointerEvent) => {
    if (!backdropDrag) return;
    backdropDrag = false;
    ignoreBackdropClick = dragMoved >= 7;
    if (dialog.hasPointerCapture(e.pointerId)) {
      dialog.releasePointerCapture(e.pointerId);
    }
  };
  dialog.addEventListener("pointerup", endBackdropDrag);
  dialog.addEventListener("pointercancel", endBackdropDrag);

  dialog.addEventListener("click", (e) => {
    const el = e.target as HTMLElement;
    if (el === dialog) {
      if (ignoreBackdropClick) {
        ignoreBackdropClick = false;
        return;
      }
      showSwordMenu(false);
      return;
    }
    if (el.closest(".sao-resume")) {
      showSwordMenu(false);
      return;
    }
    const button = el.closest("button");
    if (!button) return;
    if (button.matches(".sao-forge-btn")) {
      world?.triggerSaoAction("temper");
      return;
    }
    if (button.matches(".sao-crystal-btn")) {
      world?.triggerSaoAction("buyCrystal");
      return;
    }
    sharedSaoAudio.playSaoMenuSelect();
    if (button.dataset.pane) {
      dialog.dataset.pane = button.dataset.pane;
      dialog
        .querySelectorAll("button[data-pane]")
        .forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
    } else if (button.matches(".sao-portrait")) {
      const closeUp = button.getAttribute("aria-pressed") !== "true";
      button.setAttribute("aria-pressed", String(closeUp));
      world?.setPortraitView(closeUp);
    } else if (button.matches(".sao-swap")) {
      reverseHands = !reverseHands;
      syncLoadout();
    } else if (button.dataset.slot) {
      const i = Number(button.dataset.slot);
      if (selectedSlot >= 0) {
        [skillOrder[i], skillOrder[selectedSlot]] = [
          skillOrder[selectedSlot],
          skillOrder[i],
        ];
        selectedSlot = -1;
      } else selectedSlot = i;
      syncLoadout();
      q(`.sao-remap [data-slot="${i}"]`).focus();
    }
  });
}

function dispatchSaoSfx(cue: SaoSfxCue) {
  if (cue.type === "mechKey") {
    sharedSaoAudio.playMechSwitchSfx(
      cue.profile,
      cue.keyKind,
      cue.up,
      cue.seed,
    );
    return;
  }
  if (cue.type === "mechStroke") {
    if (!saoRaidActive && !diveActive) {
      xpSystem?.handleMechKeyStroke(cue);
    }
    return;
  }
  if (cue.type === "mechConfig") {
    if (!saoRaidActive) {
      xpSystem?.syncMechKeyboardConfig(cue);
    }
    return;
  }
  if (!saoRaidActive) {
    if (cue.type === "tap") {
      sharedSaoAudio.playXpSfx("click");
    } else {
      sharedSaoAudio.playSaoMenuSelect();
    }
    return;
  }
  switch (cue.type) {
    case "slash":
      sharedSaoAudio.playSwordSlash(cue.step, cue.heavy);
      break;
    case "skill":
      sharedSaoAudio.playSwordSkillActivate(cue.index);
      break;
    case "hit":
      sharedSaoAudio.playHitImpact(cue.critical);
      break;
    case "parry":
      sharedSaoAudio.playParrySpark();
      break;
    case "shatter":
      sharedSaoAudio.playPolygonShatter(cue.boss);
      break;
    case "dodge":
      sharedSaoAudio.playStepDodge();
      break;
    case "playerHit":
      sharedSaoAudio.playPlayerHit();
      break;
    case "slam":
      sharedSaoAudio.playBossSlam();
      break;
    case "bossWarn":
      sharedSaoAudio.playBossWarning();
      break;
    case "enrage":
      sharedSaoAudio.playBossEnrage();
      break;
    case "heal":
      sharedSaoAudio.playHealCrystal();
      break;
    case "overdrive":
      sharedSaoAudio.playOverdriveAwaken();
      break;
    case "temper":
      sharedSaoAudio.playWeaponTemper();
      break;
    case "clear":
      sharedSaoAudio.playFloorClearedFanfare();
      break;
    case "tap":
      sharedSaoAudio.playSaoMenuSelect();
      break;
  }
}

function syncSaoAudioControls() {
  if (millHud) {
    millHud.audioLabel.textContent = sharedSaoAudio.enabled
      ? saoRaidActive
        ? t("音效", "SAO AUDIO")
        : t("音乐", "AUDIO")
      : t("静音", "MUTED");
    if (millHud.audioWave) {
      millHud.audioWave.style.opacity = sharedSaoAudio.enabled ? "1" : "0.22";
    }
  }
  saoIntro?.syncAudioButtonUI();
}

function syncWildernessStreamVeil() {
  if (!millHud) return;
  const showVeil =
    realm === "celestial" &&
    !diveActive &&
    !saoRaidActive &&
    !wildernessAssetReady;
  millHud.streamVeil.dataset.visible = String(showVeil);
  const pct = Math.max(4, Math.min(100, Math.round(wildernessStreamPct)));
  millHud.streamFill.style.transform = `scaleX(${(pct / 100).toFixed(3)})`;
  millHud.streamPct.textContent = `${pct}%`;
}

function syncXpVisibility() {
  syncWildernessStreamVeil();
  if (!xpSystem) return;
  xpSystem.setVisible(
    realm === "celestial" &&
      !diveActive &&
      !saoRaidActive &&
      wildernessAssetReady,
  );
}

async function enterSaoHiddenGame() {
  if (realm !== "celestial" || saoRaidActive) return;
  void sharedSaoAudio.unlock();
  sharedSaoAudio.stopDreamcoreBgm();
  sharedSaoAudio.playSaoMenuOpen();
  saoRaidActive = true;
  syncThemeAttributes();
  syncMoodButtonLabel();
  syncSaoAudioControls();
  syncXpVisibility();
  await world?.setSaoRaidMode(true);
  syncLoadout();
  if (sharedSaoAudio.enabled) {
    sharedSaoAudio.startArenaAmbience();
  }
  showWildernessToast({
    zh: "已进入第 74 层隐藏关卡，点右上角可随时回到老桌面",
    en: "FLOOR 74 HIDDEN GAME ACTIVE · CLICK TOP-RIGHT TO RETURN TO XP",
  });
}

async function exitSaoHiddenGame(silent = false) {
  if (!saoRaidActive) return;
  if (document.querySelector<HTMLDialogElement>(".sao-menu")?.open) {
    showSwordMenu(false);
  }
  saoRaidActive = false;
  sharedSaoAudio.stopArenaAmbience();
  syncThemeAttributes();
  syncMoodButtonLabel();
  syncSaoAudioControls();
  await world?.setSaoRaidMode(false);
  syncXpVisibility();
  if (realm === "celestial" && !diveActive) {
    if (!silent) sharedSaoAudio.playXpSfx("open");
    if (bgmWantedPlaying && sharedSaoAudio.enabled) {
      sharedSaoAudio.setDreamcoreBgm(true, bgmTrackIndex, bgmVolume);
    }
    if (!silent) {
      showWildernessToast({
        zh: "已回到林间老桌面",
        en: "RETURNED TO THE 2004 WINDOWS XP DESK",
      });
    }
  }
}

function launchSaoLinkStartDive() {
  if (diveActive && saoIntro && !saoIntro.exited) {
    return;
  }
  if (saoRaidActive) {
    void exitSaoHiddenGame(true);
  }
  diveActive = true;
  syncXpVisibility();
  world?.setSwordMenu(true);
  world?.setWildernessWalk(0.04);
  sharedSaoAudio.stopDreamcoreBgm();
  sharedSaoAudio.stopArenaAmbience();
  if (navigator.userActivation?.hasBeenActive) void sharedSaoAudio.unlock();

  const onDiveFinished = () => {
    diveActive = false;
    ensureXpSystem();
    world?.setSwordMenu(false);
    // Default Workstation Linkage Mode (0.52): frames BOTH the 19" HP Windows XP monitor AND the 82-key 3D custom mechanical keyboard together!
    world?.setWildernessWalk(0.52);
    syncSaoAudioControls();
    syncXpVisibility();
    if (realm === "celestial") {
      sharedSaoAudio.playXpStartupChord();
      if (wildernessAssetReady) {
        xpSystem?.notifyBootComplete();
      }
      if (bgmWantedPlaying && sharedSaoAudio.enabled) {
        sharedSaoAudio.setDreamcoreBgm(true, bgmTrackIndex, bgmVolume);
      }
      showWildernessToast({
        zh: "直接敲键盘或点桌上的键帽，就能在屏幕记事本里打字",
        en: "TYPE ON YOUR KEYBOARD OR CLICK 3D KEYCAPS TO WRITE IN NOTEPAD",
      });
    }
  };

  if (!saoIntro) {
    saoIntro = mountSAOLinkStartOverlay({
      autoPlay: true,
      locale,
      accountText: "MHR // CN-2004",
      welcomeTitle: "Welcome Back, 2004.",
      welcomeSub:
        locale === "zh"
          ? "CN-2004 // 树林里的 2004 老电脑已开机"
          : "CN-2004 // 2004 WOODLAND DESKTOP READY",
      soundEngine: sharedSaoAudio,
      onAudioToggle: () => {
        syncSaoAudioControls();
      },
      onComplete: onDiveFinished,
    });
  } else {
    saoIntro.setLocale(locale);
    saoIntro.restart();
  }
}

function updateMillenniumFrame(snap: SaoGameSnapshot) {
  const now = performance.now();
  const rawDt = Math.min(0.05, Math.max(0.001, (now - lastFrameStamp) * 0.001));
  lastFrameStamp = now;

  const proj = snap.millennium;
  if (!proj) return;

  if (millHud) {
    const camLabel =
      proj.viewMode !== "focus"
        ? t("拉近屏幕", "ZOOM SCREEN")
        : t("看回桌面", "DESK VIEW");
    if (millHud.cameraToggleBtn.textContent !== camLabel) {
      millHud.cameraToggleBtn.textContent = camLabel;
    }
    millHud.cameraToggleBtn.setAttribute(
      "aria-pressed",
      String(proj.viewMode === "focus"),
    );

    const vistaLabel =
      proj.viewMode === "desk"
        ? t("看回桌面", "DESK VIEW")
        : t("树林全景", "WIDE VIEW");
    if (millHud.vistaToggleBtn.textContent !== vistaLabel) {
      millHud.vistaToggleBtn.textContent = vistaLabel;
    }
    millHud.vistaToggleBtn.setAttribute(
      "aria-pressed",
      String(proj.viewMode === "desk"),
    );
  }

  const beat = sharedSaoAudio.getDreamcoreBeat();
  if (beat > 0.65) {
    world?.triggerSaoAction(0);
  }
  if (!diveActive && !saoRaidActive) {
    xpSystem?.updateFrame(proj, now * 0.001, rawDt, beat);
  }
}

function updateSaoHudFromSnapshot(snap: SaoGameSnapshot) {
  if (!saoHud) return;

  const now = performance.now();
  const frames = Math.min(3, (now - lastHudTime) * 0.06);
  lastHudTime = now;
  const hpPct = Math.max(
    0,
    Math.min(100, (snap.playerHp / Math.max(1, snap.playerMaxHp)) * 100),
  );
  ghostHpPct =
    hpPct > ghostHpPct
      ? hpPct
      : hpPct + (ghostHpPct - hpPct) * Math.pow(0.92, frames);

  const hpZone = hpPct < 24 ? "danger" : hpPct < 52 ? "warn" : "ok";
  if (ghostHpPct - hpPct > 1.2) {
    sharedSaoAudio.tickHpGaugeDrain(hpZone, false);
  }
  saoHud.hpFill.style.width = `${hpPct.toFixed(1)}%`;
  saoHud.hpFill.dataset.zone = hpZone;
  saoHud.hpPip.dataset.zone = hpZone;
  saoHud.hpGhost.style.width = `${ghostHpPct.toFixed(1)}%`;

  const hpStr = `${snap.playerHp.toLocaleString()} / ${snap.playerMaxHp.toLocaleString()}`;
  if (saoHud.hpText.textContent !== hpStr) saoHud.hpText.textContent = hpStr;

  const spPct = Math.max(
    0,
    Math.min(100, (snap.playerSp / Math.max(1, snap.playerMaxSp)) * 100),
  );
  saoHud.spFill.style.width = `${spPct.toFixed(1)}%`;
  const spStr = `SP ${snap.playerSp}`;
  if (saoHud.spText.textContent !== spStr) saoHud.spText.textContent = spStr;

  const odPct = Math.max(0, Math.min(100, snap.overdrive));
  saoHud.overdriveFill.style.width = `${odPct.toFixed(1)}%`;
  saoHud.overdriveFill.dataset.active = String(snap.overdriveActive);

  const lvlStr = `LV.${snap.playerLevel}`;
  if (saoHud.lvlText.textContent !== lvlStr)
    saoHud.lvlText.textContent = lvlStr;

  const fwStr = `FL.${snap.floor} · W0${snap.wave}/0${snap.maxWaves}`;
  if (saoHud.floorWaveText.textContent !== fwStr)
    saoHud.floorWaveText.textContent = fwStr;

  const ceStr = `COL ${snap.scoreCol.toLocaleString()} · ATK ${snap.playerAtk}`;
  if (saoHud.colExpText.textContent !== ceStr)
    saoHud.colExpText.textContent = ceStr;

  const cryStr = `×${snap.healCrystals}`;
  if (saoHud.crystalCost.textContent !== cryStr)
    saoHud.crystalCost.textContent = cryStr;
  saoHud.crystalBtn.dataset.lowsp = String(snap.healCrystals <= 0);

  const odReady = !snap.overdriveActive && snap.overdrive >= 100;
  saoHud.overdriveBtn.dataset.ready = String(odReady);
  saoHud.overdriveBtn.dataset.active = String(snap.overdriveActive);
  saoHud.overdriveCurtain.style.height = snap.overdriveActive
    ? "0%"
    : `${(100 - odPct).toFixed(1)}%`;
  const odLabel = snap.overdriveActive
    ? t("觉醒中", "ACTIVE")
    : odReady
      ? "READY"
      : `${snap.overdrive}%`;
  if (saoHud.overdriveCost.textContent !== odLabel)
    saoHud.overdriveCost.textContent = odLabel;

  if (snap.weaponLevel !== lastWeaponLevel) {
    lastWeaponLevel = snap.weaponLevel;
    const plus = lastWeaponLevel > 0 ? ` +${lastWeaponLevel}` : "";
    const weapons = [
      `${t("阐释者", "Elucidator")}${plus}`,
      `${t("逐暗者", "Dark Repulser")}${plus}`,
    ];
    q(".sao-right-hand").textContent = weapons[Number(reverseHands)];
    q(".sao-left-hand").textContent = weapons[Number(!reverseHands)];
  }
  const menuLvlStr = `LV.${snap.playerLevel} · FL.${snap.floor}`;
  if (saoHud.menuLvl.textContent !== menuLvlStr)
    saoHud.menuLvl.textContent = menuLvlStr;
  const atkStr = String(snap.playerAtk);
  if (saoHud.menuAtk.textContent !== atkStr)
    saoHud.menuAtk.textContent = atkStr;
  const tmpStr = `+${snap.weaponLevel}`;
  if (saoHud.menuTemper.textContent !== tmpStr)
    saoHud.menuTemper.textContent = tmpStr;
  const colStr = snap.scoreCol.toLocaleString();
  if (saoHud.menuCol.textContent !== colStr)
    saoHud.menuCol.textContent = colStr;
  const tierStr =
    snap.weaponLevel >= 5
      ? t("MAX (+5 满阶)", "MAX (+5)")
      : `+${snap.weaponLevel} → +${snap.weaponLevel + 1}`;
  if (saoHud.menuTemperTier.textContent !== tierStr)
    saoHud.menuTemperTier.textContent = tierStr;
  const forgeBtnLabel =
    snap.weaponLevel >= 5
      ? t("双剑已臻满阶 +5", "MAX TEMPER REACHED")
      : `${t("锻造强化双剑", "TEMPER DUAL BLADES")} · ${snap.temperCost.toLocaleString()} COL`;
  if (saoHud.menuTemperBtn.textContent !== forgeBtnLabel)
    saoHud.menuTemperBtn.textContent = forgeBtnLabel;
  saoHud.menuTemperBtn.disabled =
    snap.weaponLevel >= 5 || snap.scoreCol < snap.temperCost;

  const heldStr = `${snap.healCrystals} / ${snap.maxHealCrystals}`;
  if (saoHud.menuCrystalHeld.textContent !== heldStr)
    saoHud.menuCrystalHeld.textContent = heldStr;
  const cryBtnLabel =
    snap.healCrystals >= snap.maxHealCrystals
      ? t("治愈水晶携行已满", "CRYSTAL POUCH FULL")
      : `${t("合成治愈水晶", "SYNTHESIZE CRYSTAL")} · ${snap.crystalCost.toLocaleString()} COL`;
  if (saoHud.menuCrystalBtn.textContent !== cryBtnLabel)
    saoHud.menuCrystalBtn.textContent = cryBtnLabel;
  saoHud.menuCrystalBtn.disabled =
    snap.healCrystals >= snap.maxHealCrystals || snap.scoreCol < snap.crystalCost;

  if (snap.combo >= 2) {
    saoHud.comboBox.dataset.active = "true";
    const cStr = String(snap.combo);
    if (saoHud.comboNum.textContent !== cStr)
      saoHud.comboNum.textContent = cStr;
    const cTimerPct = Math.max(0, Math.min(100, (snap.comboTimer / 4.5) * 100));
    saoHud.comboBar.style.width = `${cTimerPct.toFixed(1)}%`;
  } else {
    saoHud.comboBox.dataset.active = "false";
  }

  if (snap.activeSkillName) {
    saoHud.skillCutin.dataset.active = "true";
    const sLabel =
      locale === "zh" ? snap.activeSkillName.zh : snap.activeSkillName.en;
    if (saoHud.skillCutinName.textContent !== sLabel) {
      saoHud.skillCutinName.textContent = sLabel;
    }
  } else {
    saoHud.skillCutin.dataset.active = "false";
  }

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const mobile = vw <= 700;
  const short = vh <= 560;
  const top = mobile ? 136 : 119;
  const bottom = vh - (short ? 71 : mobile ? 184 : 126);
  const notice =
    snap.banner && !short ? (mobile ? 188 : vw <= 1120 ? 204 : 174) : top;
  const left =
    snap.combo >= 2 || snap.activeSkillName ? (mobile ? 262 : 395) : 0;
  const clear = (x: number, y: number, w: number, h: number) =>
    y - h >= notice &&
    y + h <= bottom &&
    x - w >= 4 &&
    x + w <= vw - 4 &&
    (short || x - w > left || y - h > (mobile ? 322 : 380));
  let lockX = -100,
    lockY = -100;
  if (snap.targetEnemy) {
    const te = snap.targetEnemy;
    saoHud.targetWrap.dataset.visible = "true";
    saoHud.targetWrap.dataset.stagger = String(te.staggered);
    saoHud.targetWrap.dataset.enraged = String(te.enraged);

    if (
      te.onScreen &&
      snap.phase === "combat" &&
      clear(te.screenX * vw, te.screenY * vh, 29, 29) &&
      (saoHud.toast.dataset.visible !== "true" || te.screenY * vh < bottom - 75)
    ) {
      lockX = te.screenX * vw;
      lockY = te.screenY * vh;
      saoHud.lockReticle.dataset.visible = "true";
      saoHud.lockReticle.dataset.stagger = String(te.staggered);
      saoHud.lockReticle.style.transform = `translate3d(${(te.screenX * vw).toFixed(1)}px, ${(te.screenY * vh).toFixed(1)}px, 0) translate(-50%, -50%)`;
    } else {
      saoHud.lockReticle.dataset.visible = "false";
    }

    const totalPct = Math.max(0, Math.min(1, te.hp / Math.max(1, te.maxHp)));
    const barSpan = 1 / Math.max(1, te.bars);
    const activeBars = Math.max(1, Math.ceil(totalPct * te.bars));
    const currentBarPct = Math.max(
      0,
      Math.min(
        100,
        te.bars > 1
          ? ((totalPct - (activeBars - 1) * barSpan) / barSpan) * 100
          : totalPct * 100,
      ),
    );
    ghostBossPct =
      currentBarPct > ghostBossPct
        ? currentBarPct
        : currentBarPct +
          (ghostBossPct - currentBarPct) * Math.pow(0.9, frames);
    if (ghostBossPct - currentBarPct > 1.5) {
      sharedSaoAudio.tickHpGaugeDrain("ok", true);
    }

    saoHud.targetFill.style.width = `${currentBarPct.toFixed(1)}%`;
    saoHud.targetGhost.style.width = `${ghostBossPct.toFixed(1)}%`;
    const tName = locale === "zh" ? te.nameZh : te.nameEn;
    if (saoHud.targetName.textContent !== tName)
      saoHud.targetName.textContent = tName;

    const kicker = te.staggered
      ? mobile
        ? "×1.6"
        : t("破防 ×1.6", "STAGGER ×1.6")
      : te.enraged
        ? mobile
          ? t("暴走", "PHASE II")
          : t("魔眼暴走", "PHASE II")
        : te.isBoss
          ? mobile
            ? "BOSS"
            : `FL.${snap.floor} BOSS`
          : "TARGET";
    if (saoHud.targetKicker.textContent !== kicker)
      saoHud.targetKicker.textContent = kicker;

    const tHp = `${te.hp.toLocaleString()} / ${te.maxHp.toLocaleString()}`;
    if (saoHud.targetHpText.textContent !== tHp)
      saoHud.targetHpText.textContent = tHp;

    const barKey = `${activeBars}/${te.bars}`;
    if (saoHud.targetBars.dataset.key !== barKey) {
      saoHud.targetBars.dataset.key = barKey;
      let pipsHtml = "";
      for (let b = 0; b < te.bars; b++) {
        pipsHtml += `<i class="sao-bar-diamond${b < activeBars ? " is-full" : ""}"></i>`;
      }
      saoHud.targetBars.innerHTML = pipsHtml;
    }
  } else {
    saoHud.targetWrap.dataset.visible = "false";
    saoHud.lockReticle.dataset.visible = "false";
  }

  if (snap.banner) {
    saoHud.bannerWrap.dataset.visible = "true";
    saoHud.bannerWrap.dataset.phase = snap.phase;
    const bTitle = locale === "zh" ? snap.banner.zh : snap.banner.en;
    const bSub = locale === "zh" ? snap.banner.subZh : snap.banner.subEn;
    if (saoHud.bannerTitle.textContent !== bTitle)
      saoHud.bannerTitle.textContent = bTitle;
    if (saoHud.bannerSub.textContent !== bSub)
      saoHud.bannerSub.textContent = bSub;

    const showCta = snap.phase === "victory" || snap.phase === "defeated";
    saoHud.bannerCta.hidden = !showCta;
    if (showCta) {
      const ctaText =
        snap.phase === "victory"
          ? t(
              `进入第 ${snap.floor + 1} 层讨伐 · NEXT FLOOR`,
              `CHALLENGE FLOOR ${snap.floor + 1}`,
            )
          : t("重新挑战本层 · RETRY RAID", "RETRY FLOOR RAID");
      if (saoHud.bannerCta.textContent !== ctaText)
        saoHud.bannerCta.textContent = ctaText;
    }
  } else {
    saoHud.bannerWrap.dataset.visible = "false";
  }

  for (let i = 0; i < 4; i++) {
    const cd = snap.skillCooldowns[i];
    const maxCd = snap.skillMaxCooldowns[i];
    const cost = snap.skillSpCosts[i];
    const pct = cd > 0 ? Math.min(100, (cd / maxCd) * 100) : 0;
    saoHud.skillCurtains[i].style.height = `${pct.toFixed(1)}%`;
    saoHud.skillBtns[i].dataset.lowsp = String(cd <= 0 && snap.playerSp < cost);
    const cdStr = cd > 0.05 ? `${cd.toFixed(1)}s` : "";
    if (saoHud.skillTimers[i].textContent !== cdStr) {
      saoHud.skillTimers[i].textContent = cdStr;
    }
  }
  const dodgePct =
    snap.dodgeCooldown > 0
      ? Math.min(100, (snap.dodgeCooldown / 0.75) * 100)
      : 0;
  saoHud.dodgeCurtain.style.height = `${dodgePct.toFixed(1)}%`;

  let used = 0;
  const firstHit = snap.damages.length - (mobile ? 4 : 7);
  for (let i = 0; i < saoHud.dmgPool.length; i++) {
    const el = saoHud.dmgPool[i];
    const d = snap.damages[i];
    if (
      !d ||
      (i < firstHit &&
        d.kind !== "parry" &&
        d.kind !== "player" &&
        d.kind !== "heal")
    ) {
      if (el.style.opacity !== "0") el.style.opacity = "0";
      continue;
    }
    const hw =
      d.kind === "parry"
        ? 114
        : Math.ceil(d.value.length * (mobile ? 6.5 : 8.8)) + 6;
    const hh = mobile ? 14 : 18;
    let x = 0,
      y = 0,
      placed = false;
    for (let k = 0; k < 13; k++) {
      const row = k === 0 ? 0 : Math.ceil(k / 2) * (k % 2 ? -1 : 1);
      x = Math.max(hw + 5, Math.min(vw - hw - 5, d.x * vw));
      y = d.y * vh + row * hh * 2.1;
      if (
        !clear(x, y, hw, hh) ||
        (Math.abs(lockX - x) < hw + 31 && Math.abs(lockY - y) < hh + 31)
      )
        continue;
      if (y + hh > bottom - 45 && saoHud.toast.dataset.visible === "true")
        continue;
      let fits = true;
      for (let j = 0; j < used; j += 3) {
        if (
          Math.abs(x - damageBounds[j]) < hw + damageBounds[j + 2] &&
          Math.abs(y - damageBounds[j + 1]) < 2 * hh
        ) {
          fits = false;
          break;
        }
      }
      if (!fits) continue;
      damageBounds[used++] = x;
      damageBounds[used++] = y;
      damageBounds[used++] = hw;
      placed = true;
      break;
    }
    if (!placed) {
      el.style.opacity = "0";
      continue;
    }
    if (el.textContent !== d.value) el.textContent = d.value;
    el.dataset.kind = d.kind;
    el.style.opacity = d.alpha.toFixed(2);
    el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
  }
}

function cacheSaoHudRefs() {
  const skillBtns = [0, 1, 2, 3].map((i) =>
    q<HTMLButtonElement>(`[data-sao-skill="${i}"]`),
  );
  saoHud = {
    toast: q(".palace-toast"),
    hpFill: q(".sao-hp-fill"),
    hpGhost: q(".sao-hp-ghost"),
    hpPip: q(".sao-hp-pip"),
    hpText: q(".sao-hp-val"),
    spFill: q(".sao-sp-fill"),
    spText: q(".sao-sp-val"),
    overdriveFill: q(".sao-od-fill"),
    lvlText: q(".sao-player-lvl"),
    floorWaveText: q(".sao-player-floor"),
    colExpText: q(".sao-player-economy"),
    comboBox: q(".sao-combo-box"),
    comboNum: q(".sao-combo-num"),
    comboBar: q(".sao-combo-decay-fill"),
    skillCutin: q(".sao-skill-cutin"),
    skillCutinName: q(".sao-cutin-name"),
    lockReticle: q(".sao-lock-reticle"),
    targetWrap: q(".sao-boss-hud"),
    targetKicker: q(".sao-boss-kicker"),
    targetName: q(".sao-boss-title"),
    targetFill: q(".sao-boss-fill"),
    targetGhost: q(".sao-boss-ghost"),
    targetHpText: q(".sao-boss-hp-num"),
    targetBars: q(".sao-boss-bars"),
    bannerWrap: q(".sao-system-banner"),
    bannerTitle: q(".sao-banner-title"),
    bannerSub: q(".sao-banner-sub"),
    bannerCta: q<HTMLButtonElement>(".sao-primary-cta"),
    skillBtns,
    skillCurtains: skillBtns.map(
      (b) => b.querySelector<HTMLElement>(".sao-cd-curtain")!,
    ),
    skillTimers: skillBtns.map(
      (b) => b.querySelector<HTMLElement>(".sao-cd-timer")!,
    ),
    dodgeCurtain: q(".sao-dodge-curtain"),
    crystalBtn: q<HTMLButtonElement>("[data-sao-act='heal']"),
    crystalCost: q(".sao-crystal-cost"),
    overdriveBtn: q<HTMLButtonElement>("[data-sao-act='overdrive']"),
    overdriveCurtain: q(".sao-od-curtain"),
    overdriveCost: q(".sao-od-cost"),
    menuLvl: q(".sao-menu-lvl"),
    menuAtk: q(".sao-menu-atk"),
    menuTemper: q(".sao-menu-temper"),
    menuCol: q(".sao-menu-col"),
    menuTemperTier: q(".sao-menu-temper-tier"),
    menuTemperBtn: q<HTMLButtonElement>(".sao-forge-btn"),
    menuCrystalHeld: q(".sao-menu-crystal-held"),
    menuCrystalBtn: q<HTMLButtonElement>(".sao-crystal-btn"),
    dmgPool: [...document.querySelectorAll<HTMLElement>(".sao-dmg-float")],
  };
}

function render() {
  const token = ++version;
  restoreStoryFocus = false;
  [titleTimer, panelTimer, loadingTimer, portalTimer, toastTimer].forEach(
    clearTimeout,
  );
  cityWorldlineLoader?.dispose();
  cityWorldlineLoader = null;
  xpSystem?.dispose();
  xpSystem = null;
  world?.dispose();
  world = undefined;
  wildernessAssetReady = false;
  wildernessStreamPct = 0;
  ready = false;
  failed = false;
  document.documentElement.lang = locale === "zh" ? "zh-CN" : "en";
  document.documentElement.dataset.motion = String(motion);
  syncThemeAttributes();
  document.title = `MHR — ${profile.tagline}`;
  const entry = document.querySelector<HTMLAnchorElement>("#project-entry");
  if (entry) {
    entry.innerHTML = `${t("项目与服务", "PROJECTS")} <span aria-hidden="true">↗</span>`;
    entry.setAttribute(
      "aria-label",
      t("打开自建服务与项目列表", "Open self-hosted services and projects"),
    );
  }

  const dmgPoolHtml = Array.from(
    { length: 16 },
    () => `<span class="sao-dmg-float" style="opacity:0"></span>`,
  ).join("");

  app.innerHTML = `
    <main class="experience" aria-label="${t("MHR，人间城廓与林间旧梦", "MHR, Urban Chapters & Woodland Millennium Desk")}" data-view="world" data-realm="${realm}">
      <div class="static-background" aria-hidden="true">${cityMapArtwork()}</div>
      <canvas class="world-canvas" aria-label="${t("三维微缩城廓与林间千禧木桌画布", "3D miniature city and woodland 2004 computer canvas")}"></canvas>
      <div class="portal-mist" aria-hidden="true"></div>
      <div class="paper-overlay" aria-hidden="true"></div>
      <div class="frame-lines" aria-hidden="true"></div>

      <!-- Volume I: Urban City Editorial Chrome -->
      <header class="hud-header">
        <button class="menu-button" aria-label="${t("打开目录", "Open index")}" aria-haspopup="dialog"><span class="menu-glyph"><i></i><i></i></span><span>${t("目录", "INDEX")}</span></button>
        <button class="wordmark" data-home aria-label="${t("返回城市总览", "Return to city overview")}"><span>${esc(profile.name[locale])}</span><small>${profile.tagline}</small></button>
        <div class="header-right">
          <div class="header-portals">
            <button class="enter-palace-top" data-enter-wilderness aria-label="${t("去 2004 林间旧电脑", "Open 2004 Woodland PC")}">${t("林间电脑", "2004 PC")}<span class="dive-name"> · 2004</span><span aria-hidden="true">↗</span></button>
            <span class="portal-sep" aria-hidden="true"></span>
            <a class="enter-palace-top" href="./old-world/" style="text-decoration:none" aria-label="${t("打开溪畔旧键盘独立页面", "Open Old World Keyboard Pond")}">${t("溪畔键盘", "OLD WORLD")}<span aria-hidden="true">↗</span></a>
          </div>
          <span class="separator"></span>
          <button class="language-button" aria-label="${t("Switch to English", "切换为中文")}">${t("EN", "中文")}</button>
          <span class="separator"></span>
          <button class="map-button" aria-pressed="false"><span>${t("地图", "MAP")}</span><svg viewBox="0 0 28 18" fill="none" aria-hidden="true"><path d="m1 4 8-3 10 3 8-3v13l-8 3-10-3-8 3V4Zm8-3v13m10-10v13" stroke="currentColor" stroke-width=".8"/></svg></button>
        </div>
      </header>

      <!-- Volume II: Frameless Editorial Top Bar + Hidden SAO Floor 74 Combat HUD -->
      <section class="palace-hud" aria-label="${t("林间千禧桌面与隐藏第74层控制栏", "Woodland Millennium XP & Hidden Floor 74 Interface")}">
        <!-- Hidden SAO Raid Only: Target-Lock Reticle & Damage Layer -->
        <div class="sao-lock-reticle sao-raid-only" data-visible="false" data-stagger="false" aria-hidden="true">
          <svg viewBox="0 0 64 64" fill="none">
            <circle class="sao-lock-ring" cx="32" cy="32" r="22" stroke="currentColor" stroke-width="1.2" stroke-dasharray="18 8 6 8"/>
            <path d="M10 18V10H18M46 10H54V18M54 46V54H46M18 54H10V46" stroke="currentColor" stroke-width="1.3"/>
            <circle cx="32" cy="32" r="2.2" fill="currentColor"/>
          </svg>
        </div>
        <div class="sao-damage-layer sao-raid-only" aria-hidden="true">${dmgPoolHtml}</div>

        <!-- Hidden SAO Raid Only: Top-Left Kirito HP/SP Blade -->
        <div class="sao-player-hud sao-raid-only">
          <div class="sao-player-spine">
            <div class="sao-name-tag">
              <i class="sao-hp-pip" data-zone="ok"></i>
              <span class="sao-callsign-text">KIRITO</span>
            </div>
            <div class="sao-blade-column">
              <div class="sao-hp-chamfer">
                <div class="sao-hp-ghost" style="width:100%"></div>
                <div class="sao-hp-fill" data-zone="ok" style="width:100%"></div>
              </div>
              <div class="sao-sp-chamfer">
                <div class="sao-sp-fill" style="width:100%"></div>
              </div>
              <div class="sao-od-chamfer" aria-hidden="true">
                <div class="sao-od-fill" data-active="false" style="width:38%"></div>
              </div>
            </div>
          </div>
          <div class="sao-player-submeta">
            <span class="sao-hp-val">14,200 / 14,200</span>
            <span class="sao-meta-dot"></span>
            <span class="sao-sp-val">SP 100</span>
            <span class="sao-meta-dot"></span>
            <span class="sao-player-lvl">LV.78</span>
            <span class="sao-meta-dot"></span>
            <span class="sao-player-floor">FL.74 · W01/03</span>
          </div>
          <div class="sao-player-economy">COL 12,500 · EXP 48,600</div>
        </div>

        <!-- Hidden SAO Raid Only: Combo & Skill Cut-In -->
        <div class="sao-left-telemetry sao-raid-only">
          <div class="sao-combo-box" data-active="false">
            <div class="sao-combo-row">
              <span class="sao-combo-num">0</span>
              <div class="sao-combo-meta">
                <span class="sao-combo-unit">HITS</span>
                <span class="sao-combo-sub">SWORD CHAIN</span>
              </div>
            </div>
            <div class="sao-combo-decay"><div class="sao-combo-decay-fill"></div></div>
          </div>
          <div class="sao-skill-cutin" data-active="false">
            <span class="sao-cutin-kicker">SWORD SKILL ACTIVATED</span>
            <span class="sao-cutin-name"></span>
            <i class="sao-cutin-rule"></i>
          </div>
        </div>

        <!-- Hidden SAO Raid Only: Top-Center Boss Gauge -->
        <div class="sao-boss-hud sao-raid-only" data-visible="true" data-stagger="false">
          <div class="sao-boss-header">
            <div class="sao-boss-name-wrap">
              <span class="sao-boss-kicker">TARGET</span>
              <span class="sao-boss-title">FRENZY BOAR</span>
            </div>
            <div class="sao-boss-right">
              <span class="sao-boss-bars" data-key=""></span>
              <span class="sao-boss-hp-num">950 / 950</span>
            </div>
          </div>
          <div class="sao-boss-blade-outer">
            <div class="sao-boss-ghost" style="width:100%"></div>
            <div class="sao-boss-fill" style="width:100%"></div>
          </div>
        </div>

        <!-- Shared Frameless Top-Right Editorial Bar -->
        <div class="palace-top-right">
          <button class="sao-top-link xp-camera-toggle xp-desk-only" type="button" aria-pressed="false">${t("拉近屏幕", "ZOOM SCREEN")}</button>
          <span class="sao-hud-sep xp-desk-only"></span>
          <button class="sao-top-link xp-keyboard-focus xp-desk-only" type="button" aria-pressed="false">${t("树林全景", "WIDE VIEW")}</button>
          <span class="sao-hud-sep xp-desk-only"></span>
          <button class="sao-top-link xp-summon-mascots xp-desk-only" type="button">${t("桌宠", "BUDDIES")}</button>
          <span class="sao-hud-sep xp-desk-only"></span>
          <a class="sao-top-link xp-desk-only" href="./old-world/" style="text-decoration:none">${t("溪畔键盘", "OLD WORLD")} ↗</a>
          <span class="sao-hud-sep xp-desk-only"></span>

          <button class="sao-top-link sao-open-menu sao-raid-only" type="button">${t("角色菜单", "MENU")} · M</button>
          <span class="sao-hud-sep sao-raid-only"></span>
          <button class="sao-top-link sao-logout-xp sao-raid-only" type="button">${t("回到老桌面", "BACK TO XP")}</button>
          <span class="sao-hud-sep sao-raid-only"></span>

          <button class="sao-top-link sao-replay-dive" type="button">${t("重播片头", "REPLAY INTRO")}</button>
          <span class="sao-hud-sep"></span>
          <button class="sao-top-link sao-audio-toggle" type="button" aria-label="${t("切换背景音乐与音效", "Toggle background music & audio")}">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true">
              <path d="M2.5 6.2H5.2L8.8 3.2V12.8L5.2 9.8H2.5V6.2Z"/>
              <path class="sao-hud-audio-wave" style="opacity:${sharedSaoAudio.enabled ? "1" : "0.22"}" d="M11.2 5.4C12.2 6.6 12.2 9.4 11.2 10.6M13.2 3.8C14.9 6.0 14.9 10.0 13.2 12.2"/>
            </svg>
            <span class="sao-hud-audio-label">${sharedSaoAudio.enabled ? t("音乐", "AUDIO") : t("静音", "MUTED")}</span>
          </button>
          <span class="sao-hud-sep"></span>
          <button class="sao-top-link palace-mood" type="button" aria-pressed="${wildernessSunbreak}">${wildernessSunbreak ? t("夜晚", "NIGHT") : t("白天", "DAY")}</button>
          <span class="sao-hud-sep"></span>
          <button class="sao-top-link palace-return" type="button"><span aria-hidden="true">↖</span> ${t("回城市", "CITY")}</button>
          <span class="sao-hud-sep"></span>
          <button class="sao-top-link palace-lang" type="button" aria-label="${t("Switch to English", "切换为中文")}">${t("EN", "中文")}</button>
        </div>

        <!-- Hidden SAO Raid Only: System Announcement Banner -->
        <div class="sao-system-banner sao-raid-only" data-visible="false" data-phase="combat" role="status">
          <div class="sao-banner-kicker">CARDINAL SYSTEM // AINCRAD REALM</div>
          <h2 class="sao-banner-title"></h2>
          <p class="sao-banner-sub"></p>
          <button type="button" class="sao-primary-cta" hidden></button>
        </div>

        <p class="palace-toast" role="status" data-visible="false"></p>

        <!-- Architectural Stream Progress Veil (only visible if LINK START is skipped before the 3.2MB Woodland GLB finishes streaming) -->
        <div class="wilderness-stream-veil xp-desk-only" data-visible="false" role="status" aria-live="polite">
          <div class="wsv-inner">
            <div class="wsv-meta">
              <span class="wsv-kicker">2004 WOODLAND DESK</span>
              <span class="wsv-pct">4%</span>
            </div>
            <div class="wsv-title">${t("正在加载林间书桌与老电脑…", "Loading the 2004 woodland desk…")}</div>
            <div class="wsv-track"><div class="wsv-fill"></div></div>
          </div>
        </div>

        <!-- Hidden SAO Raid Only: Bottom-Center 8-Slot Dual-Blades Sword Skill Deck -->
        <div class="sao-bottom-deck sao-raid-only">
          <div class="sao-skill-bar" role="group" aria-label="${t("二刀流剑技指令槽", "Dual-Blades Sword Skill Slots")}">
            <button type="button" class="sao-skill-slot" data-sao-act="attack">
              <span class="sao-slot-key">J</span>
              <svg class="sao-slot-icon" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true">
                <path d="M5 23L22 6M18 5H23V10M6 9L9 6M23 23L6 6M10 5H5V10M22 9L19 6"/>
                <circle cx="14" cy="14" r="2.2"/>
              </svg>
              <span class="sao-slot-name">${t("二刀连斩", "SLASH")}</span>
              <span class="sao-slot-cost">SP +8</span>
            </button>

            <button type="button" class="sao-skill-slot" data-sao-skill="0">
              <span class="sao-cd-curtain"></span>
              <span class="sao-slot-key">1</span>
              <svg class="sao-slot-icon" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true">
                <path d="M4 22C9 14 15 8 24 4M7 24C12 17 17 12 24 8"/>
                <path d="M19 4H24V9"/>
              </svg>
              <span class="sao-slot-name">${t("倾斜斩", "SLANT")}</span>
              <span class="sao-slot-cost">SP 14</span>
              <span class="sao-cd-timer"></span>
            </button>

            <button type="button" class="sao-skill-slot" data-sao-skill="1">
              <span class="sao-cd-curtain"></span>
              <span class="sao-slot-key">2</span>
              <svg class="sao-slot-icon" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true">
                <path d="M14 3V25M9 10L14 3L19 10M7 16L14 11L21 16M10 22H18"/>
              </svg>
              <span class="sao-slot-name">${t("锐爪", "VORPAL")}</span>
              <span class="sao-slot-cost">SP 24</span>
              <span class="sao-cd-timer"></span>
            </button>

            <button type="button" class="sao-skill-slot" data-sao-skill="2">
              <span class="sao-cd-curtain"></span>
              <span class="sao-slot-key">3</span>
              <svg class="sao-slot-icon" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true">
                <path d="M14 3L25 14L14 25L3 14Z"/>
                <path d="M14 8L20 14L14 20L8 14Z"/>
                <circle cx="14" cy="14" r="1.6" fill="currentColor"/>
              </svg>
              <span class="sao-slot-name">${t("水平四方斩", "SQUARE")}</span>
              <span class="sao-slot-cost">SP 32</span>
              <span class="sao-cd-timer"></span>
            </button>

            <button type="button" class="sao-skill-slot is-ultimate" data-sao-skill="3">
              <span class="sao-cd-curtain"></span>
              <span class="sao-slot-key">4</span>
              <svg class="sao-slot-icon" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true">
                <path d="M14 2V26M2 14H26M5.5 5.5L22.5 22.5M22.5 5.5L5.5 22.5"/>
                <polygon points="14,8 20,14 14,20 8,14"/>
              </svg>
              <span class="sao-slot-name">${t("星爆气流斩", "STARBURST")}</span>
              <span class="sao-slot-cost">SP 48</span>
              <span class="sao-cd-timer"></span>
            </button>

            <button type="button" class="sao-skill-slot" data-sao-act="dodge">
              <span class="sao-cd-curtain sao-dodge-curtain"></span>
              <span class="sao-slot-key">SPC</span>
              <svg class="sao-slot-icon" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true">
                <polygon points="14,3 23,8 23,18 14,25 5,18 5,8"/>
                <path d="M9 18L19 8M19 18L9 8"/>
              </svg>
              <span class="sao-slot-name">${t("闪避 · 弹反", "PARRY")}</span>
              <span class="sao-slot-cost">SWITCH</span>
            </button>

            <button type="button" class="sao-skill-slot is-crystal" data-sao-act="heal">
              <span class="sao-slot-key">H</span>
              <svg class="sao-slot-icon" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true">
                <polygon points="14,3 22,11 14,25 6,11"/>
                <path d="M6 11H22M14 3V25"/>
              </svg>
              <span class="sao-slot-name">${t("治愈水晶", "CRYSTAL")}</span>
              <span class="sao-slot-cost sao-crystal-cost">×3</span>
            </button>

            <button type="button" class="sao-skill-slot is-overdrive" data-sao-act="overdrive" data-ready="false" data-active="false">
              <span class="sao-cd-curtain sao-od-curtain"></span>
              <span class="sao-slot-key">F</span>
              <svg class="sao-slot-icon" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true">
                <circle cx="14" cy="14" r="9.5" stroke-dasharray="6 3"/>
                <path d="M14 3L16.8 11.2L25 14L16.8 16.8L14 25L11.2 16.8L3 14L11.2 11.2Z"/>
              </svg>
              <span class="sao-slot-name">${t("二刀觉醒", "AWAKEN")}</span>
              <span class="sao-slot-cost sao-od-cost">38%</span>
            </button>
          </div>
          <p class="sao-controls-hint">${t("WASD / 点击地面移动 · J 连斩 · 1-4 二刀流剑技 · SPACE 弹反 · M 角色菜单 · 右上角可返回 XP", "WASD / Click Move · J Slash · 1-4 Sword Skills · SPACE Parry · M Menu · Top-Right Return to XP")}</p>
          <p class="sao-controls-hint-mobile">${t("点击地面走位 · 点触下方剑技槽释放二刀流与弹反", "Tap ground to move · Tap skill nodes below for Dual-Blades & Parry")}</p>
        </div>
      </section>

      <div class="loading" role="status"><span>LOADING CITY</span><i></i><small>${t("正在加载手绘城市场景…", "Loading miniature city…")}</small></div>
      <div class="landmark-pins" aria-label="${t("城中四站", "Four stops in the city")}">${locations.map((l, i) => `<button class="landmark-pin" data-place="${i}" aria-label="${t("前往", "Explore")} ${l.name[locale]}"><span class="pin-ring"><i></i></span><span class="pin-name">${l.name[locale]}<small>${l.english}</small></span><span class="pin-line"></span></button>`).join("")}</div>
      <section class="chapter-title" aria-live="polite">
        <p class="chapter-kicker"></p>
        <h1></h1>
        <p class="chapter-subtitle"></p>
        <p class="chapter-memory"></p>
        <div class="chapter-actions" hidden>
          <button class="discover" type="button"><span>${t("展开随笔", "READ NOTES")}</span><svg viewBox="0 0 16 12" fill="none" aria-hidden="true"><path d="M1 6h13.2M9.8 1.5 14.3 6l-4.5 4.5" stroke="currentColor" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
          <span class="chapter-action-sep" aria-hidden="true"></span>
          <button class="scene-action" type="button" hidden><i class="action-pip" aria-hidden="true"></i><span class="action-label"></span></button>
        </div>
        <button class="portal-button" type="button" hidden></button>
        <p class="action-status" role="status"></p>
      </section>
      <div class="world-caption"><span class="tiny-cross" aria-hidden="true">${atlasMark}</span><p>${t("一座钢笔淡彩画出的小城，<br>记下校园、试飞、日常工作与拍片的四段经历。", "A small city drawn in ink and wash—<br>four stops across school, fieldwork, workdays, and video.")}</p></div>
      <div class="map-grid" aria-hidden="true"><span class="map-grid-title">${t("城市平面图 · 四处站点", "CITY PLAN · 04 STOPS")}</span><span class="map-scale">0 ───── 100 ───── 200 m</span></div>
      <aside class="content-panel" aria-label="${t("站点随笔", "Chapter notes")}" hidden><button class="panel-close" aria-label="${t("关闭随笔", "Close notes")}">×</button><div class="panel-content"></div></aside>
      <div class="compass" aria-hidden="true"><span>N</span><svg viewBox="0 0 60 60" fill="none"><circle cx="30" cy="30" r="23" stroke="currentColor" stroke-width=".5"/><path d="M30 3v54M3 30h54" stroke="currentColor" stroke-width=".5"/><path d="m30 8 4 26-4-4-4 4 4-26Z" fill="currentColor"/><path d="m30 52-4-26 4 4 4-4-4 26Z" stroke="currentColor" stroke-width=".5"/></svg></div>
      <div class="scene-controls">
        <button class="palette-button" data-palette="${palette}" aria-label="${t("切换画卷意境", "Cycle shader mood")}"><span class="palette-dot" aria-hidden="true"></span><span class="palette-label">${paletteLabel(palette)}</span></button>
        <button class="effects-button" aria-pressed="${effects}" aria-label="${t("切换暖光辉光", "Toggle warm lantern glow")}"><span aria-hidden="true">☼</span> ${t("暖光", "GLOW")}</button>
        <button class="motion-button" aria-pressed="${motion}" aria-label="${t(motion ? "暂停环境动态" : "开启环境动态", motion ? "Pause ambient motion" : "Play ambient motion")}">${motion ? "Ⅱ" : "▷"}</button>
        <button class="reset-button" aria-label="${t("归位视角", "Reset camera")}">⟲</button>
      </div>
      <footer class="hud-footer">
        <div class="travel-line"><span class="travel-progress"></span>${["00", "01", "02", "03", "04"].map((n, i) => `<span class="travel-tick" style="left:${i * 25}%">${n}</span>`).join("")}</div>
        <nav class="chapter-nav" aria-label="${t("旅程四幕", "Four chapters")}"><button data-chapter="-1"><small>00</small><span>${t("全城总览", "Overview")}</span></button>${locations.map((l, i) => `<button data-chapter="${i}"><small>${l.number}</small><span>${l.name[locale]}</span><i>${l.english}</i></button>`).join("")}</nav>
        <div class="footer-meta"><p class="interaction-hint"></p><span class="journey-label">INK · LIGHT · MINIATURE ATLAS</span><span class="coordinates">X 056.0 · Z 080.0</span></div>
      </footer>
      <p class="fallback-notice" role="status" hidden>${t("当前设备启用静态手绘视图，仍可通过下方导航展读全部章节。", "Static illustrated map active. All chapters remain available below.")}</p>
    </main>

    <dialog class="sao-menu" data-pane="equipment" aria-label="${t("刀剑神域全息角色菜单", "SAO Cardinal System Menu")}">
      <div class="sao-menu-inner">
        <nav aria-label="${t("全息主菜单环", "Cardinal Ring Navigation")}">
          <button type="button" data-pane="equipment" aria-pressed="true" aria-label="${t("角色与武装", "Status & Arms")}" title="${t("角色与武装", "Status & Arms")}">
            <svg viewBox="0 0 24 24"><path d="m4 20 4-4m-3-3 6 6M7 14 16 4l5-1-1 5-10 9"/></svg>
          </button>
          <button type="button" data-pane="skills" aria-pressed="false" aria-label="${t("二刀流剑技", "Sword Skills")}" title="${t("二刀流剑技", "Sword Skills")}">
            <svg viewBox="0 0 24 24"><path d="M12 2 15 9 22 12 15 15 12 22 9 15 2 12 9 9Z M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/></svg>
          </button>
          <button type="button" data-pane="forge" aria-pressed="false" aria-label="${t("锻造与水晶", "Forge & Crystals")}" title="${t("锻造与水晶", "Forge & Crystals")}">
            <svg viewBox="0 0 24 24"><polygon points="12,2 20,9 12,22 4,9"/><path d="M4 9h16M12 2v20"/></svg>
          </button>
          <button type="button" class="sao-resume" aria-label="${t("返回战场", "Resume Raid")}" title="${t("返回战场", "Resume Raid")}">
            <svg viewBox="0 0 24 24"><path d="m6 6 12 12M6 18 18 6"/></svg>
          </button>
        </nav>
        <div class="sao-menu-sheet">
          <header class="sao-sheet-head">
            <div>
              <span class="sao-sheet-kicker">CARDINAL SYSTEM // PLAYER</span>
              <strong class="sao-sheet-callsign">KIRITO</strong>
            </div>
            <small class="sao-menu-lvl">LV.78 · FL.74</small>
          </header>
          <div class="sao-stat-strip" aria-label="${t("实时战斗属性", "Live Combat Telemetry")}">
            <div><small>ATK</small><strong class="sao-menu-atk">780</strong></div>
            <i class="sao-stat-sep"></i>
            <div><small>${t("锻造", "FORGE")}</small><strong class="sao-menu-temper">+0</strong></div>
            <i class="sao-stat-sep"></i>
            <div><small>COL</small><strong class="sao-menu-col">12,500</strong></div>
          </div>
          <section class="sao-equipment">
            <div class="sao-sec-head">
              <h2>01 · ${t("角色与武装", "ARMS & COAT")}</h2>
              <a class="sao-credits" href="/assets/wilderness/credits.html" target="_blank" rel="noopener">${t("模型署名", "Credits")} ↗</a>
            </div>
            <div class="sao-equip-list">
              <p><small>${t("右手主剑", "MAIN HAND")}</small><strong class="sao-right-hand"></strong></p>
              <p><small>${t("左手副剑", "OFF HAND")}</small><strong class="sao-left-hand"></strong></p>
              <p><small>${t("防具", "COAT")}</small><strong>${t("黑龙皮大衣 · 夜空银肩", "Blackwyrm Coat")}</strong></p>
            </div>
            <div class="sao-view-actions">
              <button type="button" class="sao-swap">${t("互换左右手双剑", "Swap Hands")}</button>
              <span class="sao-action-sep" aria-hidden="true"></span>
              <button type="button" class="sao-portrait" aria-pressed="false">${t("近景特写", "Portrait")}</button>
            </div>
            <p class="sao-turntable-hint">${t("拖拽左侧角色画面可 360° 环视检视细节", "Drag character viewport to orbit 360°")}</p>
          </section>
          <section class="sao-skills">
            <div class="sao-sec-head">
              <h2>02 · ${t("二刀流剑技序列", "SWORD SKILLS")}</h2>
              <small>DUAL BLADES</small>
            </div>
            <div class="sao-remap"></div>
            <p class="sao-turntable-hint">${t("依次点选两项剑技即可互换 1–4 快捷键位", "Select two skills sequentially to swap keys 1–4")}</p>
          </section>
          <section class="sao-forge">
            <div class="sao-sec-head">
              <h2>03 · ${t("莉兹工坊与水晶", "FORGE & CRYSTALS")}</h2>
              <small>LISBETH</small>
            </div>
            <div class="sao-equip-list">
              <p><small>${t("双剑锻造阶位", "BLADE TEMPER")}</small><strong class="sao-menu-temper-tier">+0 → +1</strong></p>
              <p><small>${t("强化增益", "BONUS")}</small><strong>${t("每阶剑技伤害 +16% · 光子刃芒", "+16% ATK & HDR Photon Edge")}</strong></p>
              <p><small>${t("携行治愈水晶", "HEAL CRYSTALS")}</small><strong class="sao-menu-crystal-held">3 / 5</strong></p>
            </div>
            <button type="button" class="sao-forge-btn">${t("锻造强化双剑", "TEMPER DUAL BLADES")} · 6,000 COL</button>
            <button type="button" class="sao-crystal-btn">${t("合成治愈水晶", "SYNTHESIZE CRYSTAL")} · 4,500 COL</button>
          </section>
        </div>
      </div>
    </dialog>

    <dialog class="index-dialog" aria-labelledby="index-title">
      <button class="index-close" aria-label="${t("关闭目录", "Close index")}">×</button>
      <div class="index-inner">
        <p class="eyebrow">CITY STOPS &amp; 2004 WOODLAND PC</p>
        <h2 id="index-title">${t("城市四站 · 林间旧电脑", "City Stops & 2004 Woodland PC")}</h2>
        <p class="index-section-label">${t("第一部分 · 城市四站", "PART I · CITY STOPS")}</p>
        <nav>${locations.map((l, i) => `<button data-index-realm="city" data-index="${i}"><small>${l.number}</small><span>${l.name[locale]}</span><em>${l.english}</em>${arrow}</button>`).join("")}</nav>
        <p class="index-section-label">${t("第二部分 · 2004 林间木桌", "PART II · 2004 WOODLAND DESK")}</p>
        <nav><button data-index-realm="celestial" data-index="0"><small>2004</small><span>${esc(wildernessMeta.title[locale])}</span><em>WOODLAND</em>${arrow}</button></nav>
        <p class="index-foot">${t("从「04 拍片」继续往下滚，或点右上角「林间电脑」，就能切到树林里的那张老书桌：里面有一台能直接敲字操作的 Windows XP、几首老歌和桌宠，D 盘里还藏着个小游戏。", "Scroll past Stop 04 or click 2004 PC top-right to visit an old oak desk in the woods running Windows XP, with music, desktop figures, and a hidden game on Drive D:.")}</p>
      </div>
    </dialog>`;

  millHud = {
    audioLabel: q(".sao-hud-audio-label"),
    audioWave: document.querySelector<SVGPathElement>(".sao-hud-audio-wave"),
    cameraToggleBtn: q<HTMLButtonElement>(".xp-camera-toggle"),
    vistaToggleBtn: q<HTMLButtonElement>(".xp-keyboard-focus"),
    moodBtn: q<HTMLButtonElement>(".palace-mood"),
    streamVeil: q(".wilderness-stream-veil"),
    streamFill: q(".wsv-fill"),
    streamPct: q(".wsv-pct"),
  };
  cacheSaoHudRefs();
  syncMoodButtonLabel();
  syncSaoAudioControls();

  bind();
  updateUI();

  if (realm === "celestial") {
    preloadWildernessAssets();
    ensureXpSystem();
  }

  if (realm === "celestial" && !hasPlayedInitialDive) {
    hasPlayedInitialDive = true;
    launchSaoLinkStartDive();
  } else {
    syncXpVisibility();
    if (
      realm === "celestial" &&
      !diveActive &&
      !saoRaidActive &&
      wildernessAssetReady
    ) {
      ensureXpSystem()?.notifyBootComplete();
    }
  }

  if (
    realm === "city" &&
    !hasPlayedInitialCityWorldline &&
    new URLSearchParams(location.search).get("view") !== "static"
  ) {
    hasPlayedInitialCityWorldline = true;
    q(".loading").setAttribute("hidden", "");
    cityWorldlineLoader = new WorldlineDivergenceLoader({
      host: document.body,
      targetDivergence: "1.048596",
      initialDivergence: "0.571024",
      attractorLabel:
        locale === "zh"
          ? "STEINS GATE // 世界线变动率观测"
          : "STEINS GATE // WORLDLINE DIVERGENCE",
      statusText: t(
        "正在跨越变动率收束至 1.048596% · 载入手绘微缩城市",
        "CONVERGING TO 1.048596% · LOADING MINIATURE CITY",
      ),
      minSpinMs: 1380,
    });
  }

  const fallback = () => {
    if (token !== version) return;
    cityWorldlineLoader?.dismissImmediate();
    failed = true;
    ready = true;
    realm = "city";
    saoRaidActive = false;
    syncThemeAttributes();
    syncXpVisibility();
    q(".experience").dataset.realm = "city";
    q(".experience").classList.add("is-ready", "is-fallback");
    q(".loading").setAttribute("hidden", "");
    q(".fallback-notice").removeAttribute("hidden");
    motion = false;
    syncMotion();
    q<HTMLButtonElement>(".motion-button").disabled = true;
    q<HTMLButtonElement>(".reset-button").disabled = true;
    q<HTMLButtonElement>(".map-button").disabled = true;
    q<HTMLButtonElement>(".effects-button").disabled = true;
    q<HTMLButtonElement>(".palette-button").disabled = true;
    q<HTMLCanvasElement>(".world-canvas").style.display = "none";
    updateUI();
  };
  if (new URLSearchParams(location.search).get("view") === "static") {
    fallback();
    return;
  }
  import("./scene")
    .then(({ createWorld }) => {
      if (token !== version) return;
      world = createWorld(q<HTMLCanvasElement>(".world-canvas"), {
        pins: [...document.querySelectorAll<HTMLElement>(".landmark-pin")],
        motion,
        effects,
        palette,
        realm,
        initialChapter: realm === "celestial" ? 0 : chapter,
        initialPaused: diveActive,
        onAction: (index, playing) => {
          if (realm !== "city" || index !== chapter || index < 0) return;
          const statusEl = q(".action-status");
          statusEl.textContent = playing
            ? journey[index].activity[locale]
            : "";
          statusEl.dataset.active = String(playing);
          q(".scene-action").classList.toggle("is-playing", playing);
          q(".scene-action").dataset.playing = String(playing);
          q(".action-label").textContent = playing
            ? journey[index].replay[locale]
            : journey[index].action[locale];
        },
        onSelect: (idx) => {
          if (realm === "city") choose(idx);
        },
        onRealmChange: switchRealm,
        onHover: (index) => {
          q(".experience").dataset.hover = String(index);
        },
        onFailure: fallback,
        onWildernessProgress: (fraction) => {
          if (token !== version) return;
          wildernessStreamPct = Math.max(wildernessStreamPct, fraction * 100);
          syncWildernessStreamVeil();
        },
        onWildernessReady: (loaded) => {
          if (token !== version) return;
          wildernessAssetReady = loaded;
          if (loaded) {
            wildernessStreamPct = 100;
            syncXpVisibility();
            if (realm === "celestial" && !diveActive && !saoRaidActive) {
              xpSystem?.notifyBootComplete();
            }
          } else {
            syncWildernessStreamVeil();
          }
        },
        onWildernessInteract: (notice) => {
          if (token !== version) return;
          showWildernessToast(notice);
        },
        onSwordMenu: () => {
          if (saoRaidActive) showSwordMenu(true);
        },
        onSaoState: (snapshot) => {
          if (token !== version || realm !== "celestial") return;
          if (saoRaidActive) {
            updateSaoHudFromSnapshot(snapshot);
          } else {
            updateMillenniumFrame(snapshot);
          }
        },
        onSaoSfx: (cue) => {
          if (token !== version || realm !== "celestial") return;
          dispatchSaoSfx(cue);
        },
        onReady: () => {
          if (!ready) {
            ready = true;
            q(".experience").classList.add("is-ready");
            q(".loading").classList.add("is-finished");
            cityWorldlineLoader?.markReady(
              t(
                "世界线 1.048596% 收束完成 · 观测者视界重构",
                "WORLDLINE 1.048596% LOCKED · READING STEINER",
              ),
            );
            loadingTimer = window.setTimeout(
              () => {
                if (token === version) q(".loading").setAttribute("hidden", "");
              },
              motion ? 700 : 0,
            );
          }
        },
        onCamera: (x, z, progress) => {
          if (realm === "city") {
            q(".coordinates").textContent =
              `X ${x.toFixed(1)} · Z ${z.toFixed(1)}`;
          }
          const travelling = progress < 0.62;
          q(".experience").classList.toggle("is-travelling", travelling);
          q(".experience").dataset.phase = travelling
            ? "travelling"
            : progress < 1
              ? "arriving"
              : "settled";
          q<HTMLElement>(".chapter-title").inert =
            realm === "celestial" || detail || mapMode || travelling;
          if (
            realm === "city" &&
            restoreStoryFocus &&
            !travelling &&
            !detail &&
            !mapMode
          ) {
            restoreStoryFocus = false;
            q<HTMLButtonElement>(".discover").focus({ preventScroll: true });
          }
        },
      });
      if (xpSystem) {
        world.attachDeskMascots(xpSystem.mascots3D);
      }
      world.setSwordMenu(diveActive);
      syncLoadout();
      if (saoRaidActive) {
        void world.setSaoRaidMode(true).then(() => {
          if (saoRaidSunbreak) world?.toggleWildernessMood();
        });
      } else {
        if (realm === "celestial" && !diveActive) {
          world.setWildernessWalk(0.52);
        }
        if (wildernessSunbreak) world.toggleWildernessMood();
      }
      if (realm === "city" && chapter >= 0) world.select(chapter);
      if (realm === "city" && mapMode) world.setMap(true);
    })
    .catch((e) => {
      console.warn("Using static experience", e);
      fallback();
    });
}

function updateHash() {
  if (realm === "celestial") {
    history.replaceState(null, "", "#wilderness");
  } else {
    history.replaceState(
      null,
      "",
      chapter === -1 ? "#world" : `#${locations[chapter].id}`,
    );
  }
}

function ensureXpSystem() {
  if (xpSystem) return xpSystem;
  const host = document.querySelector<HTMLElement>(".experience");
  if (!host) return null;
  xpSystem = new MillenniumXpSystem(host, locale, {
    onToggleCrtShader: () => {
      world?.triggerSaoAction("dodge");
    },
    onReplayLinkStart: () => {
      launchSaoLinkStartDive();
    },
    onReturnToCity: () => {
      switchRealm("city", 3);
    },
    onEnterSaoHiddenGame: () => {
      void enterSaoHiddenGame();
    },
    onZoomToMonitor: () => {
      world?.setWildernessWalk(0.52);
      showWildernessToast({
        zh: "已回到桌前，敲键盘或点桌上的键帽都能在记事本里打字",
        en: "BACK AT DESK · TYPE OR CLICK 3D KEYCAPS TO WRITE IN NOTEPAD",
      });
    },
    onConfigureKeyboard: (cmd) => {
      void sharedSaoAudio.unlock();
      world?.configureWildernessKeyboard(cmd);
    },
    onAudioToggle: () => {
      q<HTMLButtonElement>(".sao-audio-toggle").click();
    },
    isAudioEnabled: () => sharedSaoAudio.enabled,
    onPlaySfx: (kind) => {
      sharedSaoAudio.playXpSfx(kind);
    },
    onMusicStateChange: (playing, trackIdx, vol) => {
      bgmWantedPlaying = playing;
      bgmTrackIndex = trackIdx;
      bgmVolume = vol;
      if (!saoRaidActive) {
        sharedSaoAudio.setDreamcoreBgm(playing, trackIdx, vol);
      }
    },
  });
  world?.attachDeskMascots(xpSystem.mascots3D);
  syncXpVisibility();
  return xpSystem;
}

function choose(index: number) {
  restoreStoryFocus = false;
  chapter = Math.max(-1, Math.min(3, index));
  if (chapter >= 3) {
    preloadWildernessAssets();
    ensureXpSystem();
  }
  mapMode = false;
  closePanel(false, false);
  world?.select(chapter);
  updateHash();
  updateUI(true);
}

function switchRealm(nextRealm: RealmMode, targetIndex = 0) {
  restoreStoryFocus = false;
  closePanel(false, false);
  mapMode = false;
  if (document.querySelector<HTMLDialogElement>(".sao-menu")?.open) {
    showSwordMenu(false);
  }
  const changing = realm !== nextRealm;
  realm = nextRealm;
  if (realm === "city") {
    diveActive = false;
    if (saoRaidActive) {
      saoRaidActive = false;
      void world?.setSaoRaidMode(false);
    }
    world?.setSwordMenu(false);
    chapter = Math.max(-1, Math.min(3, targetIndex));
    sharedSaoAudio.stopDreamcoreBgm();
    sharedSaoAudio.stopArenaAmbience();
    if (saoIntro && !saoIntro.exited) {
      saoIntro.dismissOverlay(true);
    }
  } else if (changing) {
    preloadWildernessAssets();
    ensureXpSystem();
    hasPlayedInitialDive = true;
    launchSaoLinkStartDive();
  }
  syncThemeAttributes();
  syncMoodButtonLabel();
  syncXpVisibility();
  const exp = q(".experience");
  exp.dataset.realm = realm;
  if (changing && nextRealm === "city" && ready && motion && !failed) {
    clearTimeout(portalTimer);
    exp.classList.remove("is-portalling");
    void exp.offsetWidth;
    exp.classList.add("is-portalling");
    portalTimer = window.setTimeout(
      () => exp.classList.remove("is-portalling"),
      980,
    );
  }
  world?.setRealm(realm, realm === "celestial" ? 0 : chapter);
  updateHash();
  updateUI(true);
}

function updateUI(animate = false) {
  const el = q(".experience");
  el.dataset.realm = realm;

  q<HTMLElement>(".hud-header").inert = realm === "celestial";
  q<HTMLElement>(".hud-footer").inert = realm === "celestial";
  q<HTMLElement>(".scene-controls").inert = realm === "celestial";
  q<HTMLElement>(".palace-hud").inert = realm !== "celestial";

  if (realm === "celestial") {
    q<HTMLElement>(".chapter-title").inert = true;
    return;
  }

  clearTimeout(titleTimer);
  const updateTitle = () => {
    el.dataset.view = mapMode ? "map" : chapter === -1 ? "world" : "chapter";
    el.dataset.chapter = String(chapter);
    q(".chapter-kicker").textContent = mapMode
      ? "CARTOGRAPHIC OVERVIEW"
      : chapter === -1
        ? ""
        : locations[chapter].subtitle[locale];
    q(".chapter-title h1").textContent =
      chapter === -1
        ? profile.homeTitle[locale]
        : locations[chapter].name[locale];
    q(".chapter-subtitle").textContent =
      chapter === -1 ? profile.tagline : locations[chapter].english;
    const showChapterActions = chapter >= 0 && !mapMode;
    q<HTMLElement>(".chapter-actions").hidden = !showChapterActions;
    q<HTMLButtonElement>(".discover").hidden = !showChapterActions;
    q(".chapter-memory").textContent =
      chapter >= 0 ? locations[chapter].caption[locale] : "";
    const action = q<HTMLButtonElement>(".scene-action");
    const showSceneAction = showChapterActions && !failed;
    action.hidden = !showSceneAction;
    q<HTMLElement>(".chapter-action-sep").hidden = !showSceneAction;
    action.disabled = !motion;
    action.title = !motion
      ? t("开启动态后可触发场景动态", "Enable motion to trigger scene motion")
      : "";
    q(".action-label").textContent =
      chapter >= 0 ? journey[chapter].action[locale] : "";
    const statusEl = q(".action-status");
    statusEl.textContent = "";
    statusEl.dataset.active = "false";
    action.classList.remove("is-playing");
    action.dataset.playing = "false";

    const portal = q<HTMLButtonElement>(".portal-button");
    if (!mapMode && chapter === 3 && !failed) {
      portal.hidden = false;
      portal.innerHTML = `${t("继续往下 · 去 2004 林间电脑", "SCROLL DOWN · 2004 WOODLAND PC")} <span aria-hidden="true">↓</span>`;
    } else {
      portal.hidden = true;
    }
  };
  if (animate && ready && motion && !failed) {
    el.classList.add("is-travelling");
    q<HTMLElement>(".chapter-title").inert = true;
    titleTimer = window.setTimeout(updateTitle, 220);
  } else updateTitle();
  if (failed) el.classList.remove("is-travelling");
  document
    .querySelectorAll<HTMLButtonElement>("button[data-chapter]")
    .forEach((b) => {
      const active = Number(b.dataset.chapter) === chapter;
      b.classList.toggle("is-active", active);
      b.setAttribute("aria-current", active ? "step" : "false");
    });
  q(".travel-progress").style.width = `${((chapter + 1) / 4) * 100}%`;
  q<HTMLButtonElement>(".map-button").setAttribute(
    "aria-pressed",
    String(mapMode),
  );
  q(".map-button span").textContent = mapMode
    ? t("回漫游", "ROAM")
    : t("地图", "MAP");
  q(".interaction-hint").textContent = mapMode
    ? t(
        "点选站点 · 滚轮缩放 · 按住拖拽",
        "SELECT A STOP · SCROLL TO ZOOM · DRAG TO PAN",
      )
    : chapter === 3
      ? t(
          "再往下滚一步，切到林间那台老电脑",
          "SCROLL DOWN ONCE MORE FOR THE 2004 WOODLAND PC",
        )
      : t("滚轮切换站点 · 按住拖拽视角", "SCROLL TO MOVE · DRAG TO LOOK AROUND");
  if (failed)
    q(".interaction-hint").textContent = t(
      "通过下方章节导航浏览",
      "EXPLORE USING THE CHAPTERS BELOW",
    );
}

function panelContent() {
  const story = journey[chapter];
  const isLast = chapter === 3;
  const nextLabel = isLast
    ? t("去 2004 林间旧电脑", "2004 WOODLAND PC")
    : t("下一站 · ", "NEXT · ") + locations[chapter + 1].name[locale];
  return `<p class="eyebrow">${story.footnote[locale]}</p>
    <h2 tabindex="-1">${esc(story.title[locale]).replace(/\n/g, "<br>")}</h2>
    <p>${esc(story.intro[locale])}</p>
    <div class="memory-vignette"><span class="memory-number">${locations[chapter].number}</span><p>${esc(story.memory[locale])}</p></div>
    <p class="eyebrow scene-inventory-title">${t("场景里的小物件", "THINGS IN THIS SCENE")}</p>
    <ul class="scene-inventory">${story.objects[locale].map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
    <button class="panel-next" data-next="${isLast ? "portal" : String(chapter + 1)}">${nextLabel} ${arrow}</button>`;
}

function openPanel() {
  restoreStoryFocus = false;
  if (realm !== "city" || chapter < 0) return;
  clearTimeout(panelTimer);
  detail = true;
  mapMode = false;
  q(".panel-content").innerHTML = panelContent();
  q(".content-panel").removeAttribute("hidden");
  q(".content-panel").classList.remove("is-closing");
  q<HTMLElement>(".content-panel").inert = false;
  q(".experience").classList.add("has-panel");
  q<HTMLElement>(".chapter-title").inert = true;
  world?.setDetail(true);
  q(".panel-content h2").setAttribute("tabindex", "-1");
  q<HTMLElement>(".panel-content h2").focus({ preventScroll: true });
  q<HTMLElement>(".content-panel").scrollTop = 0;
  q<HTMLButtonElement>("[data-next]")?.addEventListener("click", (event) => {
    const val = (event.currentTarget as HTMLButtonElement).dataset.next;
    if (val === "portal") switchRealm("celestial", 0);
    else choose(Number(val));
  });
}

function closePanel(returnFocus = true, moveCamera = true) {
  if (!detail) return;
  detail = false;
  clearTimeout(panelTimer);
  const panel = q<HTMLElement>(".content-panel");
  panel.inert = true;
  panel.classList.add("is-closing");
  panelTimer = window.setTimeout(
    () => panel.setAttribute("hidden", ""),
    motion ? 350 : 0,
  );
  q(".experience").classList.remove("has-panel");
  q<HTMLElement>(".chapter-title").inert = realm === "celestial";
  if (moveCamera) world?.setDetail(false);
  if (returnFocus && realm === "city") {
    if (motion && world && !failed) restoreStoryFocus = true;
    else q<HTMLButtonElement>(".discover").focus({ preventScroll: true });
  }
}

function cyclePalette() {
  const nextIndex = (palettes.indexOf(palette) + 1) % palettes.length;
  palette = palettes[nextIndex];
  syncThemeAttributes();
  const btn = q<HTMLButtonElement>(".palette-button");
  btn.dataset.palette = palette;
  q(".palette-label").textContent = paletteLabel(palette);
  world?.setPalette(palette);
}

function toggleLocale() {
  locale = locale === "zh" ? "en" : "zh";
  detail = false;
  saoIntro?.setLocale(locale);
  render();
}

function bind() {
  bindSwordMenu();

  const engageCelestialAudio = () => {
    void sharedSaoAudio.unlock().then((ok) => {
      if (
        ok &&
        realm === "celestial" &&
        !diveActive &&
        (!saoIntro || saoIntro.exited) &&
        sharedSaoAudio.enabled
      ) {
        if (saoRaidActive) {
          sharedSaoAudio.startArenaAmbience();
        } else if (bgmWantedPlaying) {
          sharedSaoAudio.setDreamcoreBgm(true, bgmTrackIndex, bgmVolume);
        }
      }
    });
  };
  q(".experience").addEventListener("pointerdown", engageCelestialAudio, {
    passive: true,
  });

  document
    .querySelectorAll<HTMLButtonElement>(".sao-skill-slot, .sao-top-link")
    .forEach((btn) => {
      btn.addEventListener("pointerenter", () => {
        sharedSaoAudio.playSaoHoverTick();
      });
    });

  document
    .querySelectorAll<HTMLButtonElement>("button[data-chapter],[data-place]")
    .forEach((b) => {
      const i = Number(b.dataset.chapter ?? b.dataset.place);
      b.addEventListener("click", () => choose(i));
      b.addEventListener("pointerenter", () => world?.highlight(i));
      b.addEventListener("pointerleave", () => world?.highlight(-1));
      b.addEventListener("focus", () => world?.highlight(i));
      b.addEventListener("blur", () => world?.highlight(-1));
    });
  q("[data-home]").addEventListener("click", () => choose(-1));
  const prewarmWilderness = () => {
    preloadWildernessAssets();
    ensureXpSystem();
    world?.preloadWilderness();
  };
  q("[data-enter-wilderness]").addEventListener("pointerenter", prewarmWilderness);
  q("[data-enter-wilderness]").addEventListener("focus", prewarmWilderness);
  q("[data-enter-wilderness]").addEventListener("click", () =>
    switchRealm("celestial", 0),
  );
  q(".portal-button").addEventListener("pointerenter", prewarmWilderness);
  q(".portal-button").addEventListener("focus", prewarmWilderness);
  q(".portal-button").addEventListener("click", () =>
    switchRealm("celestial", 0),
  );

  // Millennium Desk Top-Right Controls
  q(".xp-camera-toggle").addEventListener("click", () => {
    void sharedSaoAudio.unlock();
    sharedSaoAudio.playXpSfx("click");
    const focusing = world?.toggleApproachHalo() ?? true;
    showWildernessToast(
      focusing
        ? {
            zh: "已拉近屏幕，点显示器银色外框可退回桌面视角",
            en: "SCREEN ZOOMED IN · CLICK SILVER BEZEL TO STEP BACK",
          }
        : {
            zh: "已回到桌面视角，敲键盘会同步带动桌上的键帽",
            en: "DESK VIEW · TYPING DRIVES BOTH 3D KEYCAPS & XP NOTEPAD",
          },
    );
  });

  q(".xp-summon-mascots").addEventListener("click", () => {
    void sharedSaoAudio.unlock();
    ensureXpSystem()?.mascots3D.summonOrCelebrateAll();
  });

  q(".xp-keyboard-focus").addEventListener("click", () => {
    void sharedSaoAudio.unlock();
    sharedSaoAudio.playXpSfx("click");
    const cur = world?.getWildernessWalk() ?? 0.52;
    if (cur < 0.35) {
      world?.setWildernessWalk(0.52);
      showWildernessToast({
        zh: "已回到桌前，敲键盘或点桌上的键帽都能在记事本里打字",
        en: "BACK AT DESK · TYPE OR CLICK 3D KEYCAPS TO WRITE IN NOTEPAD",
      });
    } else {
      world?.setWildernessWalk(0.12);
      showWildernessToast({
        zh: "已拉远到树林全景，按住鼠标可转动视角，点键盘回到桌前",
        en: "WIDE FOREST VIEW · DRAG TO LOOK AROUND, CLICK KEYBOARD FOR DESK",
      });
    }
  });

  q(".sao-logout-xp").addEventListener("click", () => {
    void exitSaoHiddenGame(false);
  });

  q(".sao-replay-dive").addEventListener("click", () => {
    launchSaoLinkStartDive();
  });

  q(".sao-audio-toggle").addEventListener("click", () => {
    void sharedSaoAudio.unlock().then(() => {
      sharedSaoAudio.setEnabled(!sharedSaoAudio.enabled);
      syncSaoAudioControls();
      if (sharedSaoAudio.enabled) {
        if (saoRaidActive) {
          sharedSaoAudio.playSaoMenuOpen();
          if (realm === "celestial" && (!saoIntro || saoIntro.exited)) {
            sharedSaoAudio.startArenaAmbience();
          }
        } else {
          sharedSaoAudio.playXpSfx("balloon");
          if (
            realm === "celestial" &&
            !diveActive &&
            (!saoIntro || saoIntro.exited) &&
            bgmWantedPlaying
          ) {
            sharedSaoAudio.setDreamcoreBgm(true, bgmTrackIndex, bgmVolume);
          }
        }
      }
    });
  });

  q(".palace-mood").addEventListener("click", () => {
    void sharedSaoAudio.unlock().then(() => {
      if (saoRaidActive) sharedSaoAudio.playSaoMenuSelect();
      else sharedSaoAudio.playXpSfx("click");
    });
    const nextState = world
      ? world.toggleWildernessMood()
      : saoRaidActive
        ? !saoRaidSunbreak
        : !wildernessSunbreak;
    if (saoRaidActive) {
      saoRaidSunbreak = nextState;
    } else {
      wildernessSunbreak = nextState;
    }
    syncMoodButtonLabel();
    showWildernessToast(
      saoRaidActive
        ? nextState
          ? {
              zh: "艾恩葛朗特第 74 层 · 暮光浮游城光照已激活",
              en: "AINCRAD FLOOR 74 · GOLDEN-HOUR RAID LIGHTING ACTIVE",
            }
          : {
              zh: "艾恩葛朗特第 74 层 · 晴空大理石圣殿光照已恢复",
              en: "AINCRAD FLOOR 74 · DAYLIGHT SANCTUM RESTORED",
            }
        : nextState
          ? {
              zh: "已切到夜晚，台灯和林间萤火亮起",
              en: "SWITCHED TO NIGHT · DESK LAMP & FIREFLIES ON",
            }
          : {
              zh: "已切回白天日光",
              en: "SWITCHED TO DAYLIGHT",
            },
    );
  });

  // Hidden SAO Raid Sword Skill Slots & Retry/Next CTA
  document
    .querySelectorAll<HTMLButtonElement>("[data-sao-skill]")
    .forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!saoRaidActive) return;
        void sharedSaoAudio.unlock();
        const idx = Number(btn.dataset.saoSkill) as 0 | 1 | 2 | 3;
        world?.triggerSaoAction(idx);
      });
    });

  document
    .querySelectorAll<HTMLButtonElement>("[data-sao-act]")
    .forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!saoRaidActive) return;
        void sharedSaoAudio.unlock();
        const act = btn.dataset.saoAct as
          | "attack"
          | "dodge"
          | "heal"
          | "overdrive";
        world?.triggerSaoAction(act);
      });
    });

  q(".sao-primary-cta").addEventListener("click", () => {
    if (!saoRaidActive) return;
    void sharedSaoAudio.unlock();
    world?.triggerSaoAction("restart");
  });

  q(".palace-return").addEventListener("click", () => switchRealm("city", 3));
  q(".map-button").addEventListener("click", () => {
    restoreStoryFocus = false;
    closePanel(false, false);
    mapMode = !mapMode;
    world?.setMap(mapMode);
    updateUI(true);
  });
  q(".discover").addEventListener("click", openPanel);
  q(".scene-action").addEventListener("click", () => {
    if (!motion || chapter < 0) return;
    world?.act();
  });
  q(".panel-close").addEventListener("click", () => closePanel());
  q(".language-button").addEventListener("click", toggleLocale);
  q(".palace-lang").addEventListener("click", toggleLocale);
  q(".palette-button").addEventListener("click", cyclePalette);
  q(".motion-button").addEventListener("click", () => {
    motion = !motion;
    syncMotion();
  });
  q(".reset-button").addEventListener("click", () => world?.reset());
  q(".effects-button").addEventListener("click", () => {
    effects = !effects;
    q(".effects-button").setAttribute("aria-pressed", String(effects));
    world?.setEffects(effects);
  });
  const dialog = q<HTMLDialogElement>(".index-dialog");
  q(".menu-button").addEventListener("click", () => {
    menuFocus = document.activeElement as HTMLElement;
    dialog.showModal();
  });
  q(".index-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => menuFocus?.focus());
  document.querySelectorAll<HTMLButtonElement>("[data-index]").forEach((b) => {
    if (b.dataset.indexRealm === "celestial") {
      b.addEventListener("pointerenter", prewarmWilderness);
      b.addEventListener("focus", prewarmWilderness);
    }
    b.addEventListener("click", () => {
      dialog.close();
      const targetRealm = (b.dataset.indexRealm as RealmMode) || "city";
      const idx = Number(b.dataset.index);
      if (targetRealm !== realm) switchRealm(targetRealm, idx);
      else if (realm === "city") choose(idx);
    });
  });
}

function syncMotion() {
  document.documentElement.dataset.motion = String(motion);
  world?.setMotion(motion);
  if (!motion) {
    clearTimeout(titleTimer);
    updateUI();
    q(".experience").classList.remove("is-travelling");
    q<HTMLElement>(".chapter-title").inert =
      realm === "celestial" || detail || mapMode;
  }
  q<HTMLButtonElement>(".scene-action").disabled = !motion;
  q<HTMLButtonElement>(".scene-action").title = !motion
    ? t("开启动态后可触发场景演出", "Enable motion to play this scene")
    : "";
  q(".motion-button").textContent = motion ? "Ⅱ" : "▷";
  q(".motion-button").setAttribute("aria-pressed", String(motion));
  q(".motion-button").setAttribute(
    "aria-label",
    t(
      motion ? "暂停环境动态" : "开启环境动态",
      motion ? "Pause ambient motion" : "Play ambient motion",
    ),
  );
}

function keyboard(e: KeyboardEvent) {
  if (q<HTMLDialogElement>(".index-dialog").open) return;
  if (diveActive || (saoIntro && !saoIntro.exited)) return;
  if (
    (e.target as HTMLElement)?.closest(
      "input,textarea,[contenteditable='true']",
    )
  ) {
    return;
  }
  if (realm === "celestial" && saoRaidActive) {
    const menu = q<HTMLDialogElement>(".sao-menu");
    if (e.code === "KeyM" || (menu.open && e.key === "Escape")) {
      e.preventDefault();
      if (!e.repeat) showSwordMenu(!menu.open);
      return;
    }
    if (menu.open) return;
    if (e.key === "Escape") {
      e.preventDefault();
      void exitSaoHiddenGame(false);
      return;
    }
    return;
  }
  if (e.key === "Escape") {
    if (realm === "celestial") {
      switchRealm("city", 3);
      return;
    }
    if (detail) closePanel();
    else if (mapMode) {
      mapMode = false;
      world?.setMap(false);
      updateUI();
    }
  }
  if (realm === "celestial") {
    return;
  }
  if (
    (e.target as HTMLElement).closest("button,a,input,summary,.content-panel")
  )
    return;
  if (e.key === "ArrowRight" || e.key === "ArrowDown") {
    e.preventDefault();
    if (chapter === 3) {
      switchRealm("celestial", 0);
    } else {
      choose(chapter + 1);
    }
  }
  if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
    e.preventDefault();
    choose(Math.max(-1, chapter - 1));
  }
}

const onReduce = (e: MediaQueryListEvent) => {
  motion = !e.matches;
  syncMotion();
};

const WILDERNESS_HASHES = [
  "#wilderness",
  "#xp",
  "#millennium",
  "#sao",
  "#aincrad",
  "#celestial",
  "#jade-pillars",
  "#snow-eaves",
  "#celestial-gate",
];
const LEGACY_CITY_HASHES = ["#origin", "#atelier", "#grove", "#shore"];

function parseHashRoute(hash: string): {
  nextRealm: RealmMode;
  nextChapter: number;
} {
  if (WILDERNESS_HASHES.includes(hash)) {
    return { nextRealm: "celestial", nextChapter: 0 };
  }
  const legacy = LEGACY_CITY_HASHES.indexOf(hash);
  if (legacy >= 0) {
    return { nextRealm: "city", nextChapter: legacy };
  }
  const found = locations.findIndex((l) => `#${l.id}` === hash);
  return { nextRealm: "city", nextChapter: found >= 0 ? found : -1 };
}

const onHashChange = () => {
  const { nextRealm, nextChapter } = parseHashRoute(location.hash);
  if (nextRealm !== realm) {
    switchRealm(nextRealm, nextChapter);
  } else if (realm === "city" && nextChapter !== chapter) {
    choose(nextChapter);
  }
};

reduce.addEventListener("change", onReduce);
window.addEventListener("keydown", keyboard);
window.addEventListener("hashchange", onHashChange);

const initialRoute = parseHashRoute(location.hash);
realm = initialRoute.nextRealm;
chapter = initialRoute.nextChapter;
if (realm === "celestial" || chapter >= 3) {
  preloadWildernessAssets();
}
render();
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    version++;
    [titleTimer, panelTimer, loadingTimer, portalTimer, toastTimer].forEach(
      clearTimeout,
    );
    cityWorldlineLoader?.dispose();
    cityWorldlineLoader = null;
    xpSystem?.dispose();
    xpSystem = null;
    world?.dispose();
    saoIntro?.destroy();
    saoIntro = null;
    reduce.removeEventListener("change", onReduce);
    window.removeEventListener("keydown", keyboard);
    window.removeEventListener("hashchange", onHashChange);
  });
