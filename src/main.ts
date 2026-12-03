import "./style.css";
import { profile, journey } from "./content";
import type { Locale } from "./content";
import { locations } from "./terrain";
import { wildernessMeta } from "./celestial-content";
import { arrow, atlasMark } from "./artwork";
import { cityMapArtwork } from "./city-artwork";
import type { createWorld, PaletteMode, RealmMode } from "./scene";

const app = document.querySelector<HTMLDivElement>("#app")!;
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const palettes: PaletteMode[] = ["morning", "twilight", "blueprint"];
let locale: Locale = "zh",
  realm: RealmMode = "city",
  chapter = -1,
  wildernessSunbreak = false,
  mapMode = false,
  detail = false,
  motion = !reduce.matches,
  effects = true,
  palette: PaletteMode = "morning";
let world: ReturnType<typeof createWorld> | undefined;
let version = 0,
  ready = false,
  failed = false,
  menuFocus: HTMLElement | null = null;
let titleTimer = 0,
  panelTimer = 0,
  loadingTimer = 0;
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

function paletteLabel(mode: PaletteMode) {
  if (mode === "twilight") return t("暮色", "TWILIGHT");
  if (mode === "blueprint") return t("蓝图", "BLUEPRINT");
  return t("晨纸", "PARCHMENT");
}

function syncThemeAttributes() {
  document.documentElement.dataset.palette = palette;
  document.documentElement.dataset.realm = realm;
  const meta = document.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]',
  );
  if (meta) {
    meta.content =
      realm === "celestial"
        ? "#2a3128"
        : palette === "twilight"
          ? "#1d242f"
          : palette === "blueprint"
            ? "#1a374f"
            : "#f3eed7";
  }
}

function render() {
  const token = ++version;
  restoreStoryFocus = false;
  [titleTimer, panelTimer, loadingTimer].forEach(clearTimeout);
  world?.dispose();
  world = undefined;
  ready = false;
  failed = false;
  document.documentElement.lang = locale === "zh" ? "zh-CN" : "en";
  document.documentElement.dataset.motion = String(motion);
  syncThemeAttributes();
  document.title = `MHR — ${profile.tagline}`;
  const entry = document.querySelector<HTMLAnchorElement>("#project-entry");
  if (entry) {
    entry.innerHTML = `${t("工坊与项目", "WORKS & ATLAS")} <span aria-hidden="true">↗</span>`;
    entry.setAttribute(
      "aria-label",
      t("打开工坊与云端服务索引", "Open cloud works and project index"),
    );
  }

  app.innerHTML = `
    <main class="experience" aria-label="${t("MHR，人间城廓与山海旷野", "MHR, Urban Chapters & Misty Wilderness")}" data-view="world" data-realm="${realm}">
      <div class="static-background" aria-hidden="true">${cityMapArtwork()}</div>
      <canvas class="world-canvas" aria-label="${t("三维漫游画布。在城廓入镜章继续下翻即可步入全屏山海旷野。", "3D canvas. Scroll past Chapter 04 to enter the full-screen Misty Wilderness.")}"></canvas>
      <div class="paper-overlay" aria-hidden="true"></div>
      <div class="frame-lines" aria-hidden="true"></div>

      <!-- Volume I: Urban City Editorial Chrome -->
      <header class="hud-header">
        <button class="menu-button" aria-label="${t("打开卷目", "Open index")}" aria-haspopup="dialog"><span class="menu-glyph"><i></i><i></i></span><span>${t("卷目", "INDEX")}</span></button>
        <button class="wordmark" data-home aria-label="${t("返回城市总览", "Return to city overview")}"><span>${esc(profile.name[locale])}</span><small>${profile.tagline}</small></button>
        <div class="header-right">
          <button class="enter-palace-top" aria-label="${t("前往山海旷野", "Enter Misty Wilderness")}">${t("旷野", "WILDERNESS")} <span aria-hidden="true">↗</span></button>
          <span class="separator"></span>
          <button class="language-button" aria-label="${t("Switch to English", "切换为中文")}">${t("EN", "中文")}</button>
          <span class="separator"></span>
          <button class="map-button" aria-pressed="false"><span>${t("舆图", "MAP")}</span><svg viewBox="0 0 28 18" fill="none" aria-hidden="true"><path d="m1 4 8-3 10 3 8-3v13l-8 3-10-3-8 3V4Zm8-3v13m10-10v13" stroke="currentColor" stroke-width=".8"/></svg></button>
        </div>
      </header>

      <!-- Volume II: Ultra-Minimal Full-Bleed Sacred Halo Wilderness Overlay (no 1,2,3,4 bar, 100vw x 100vh unobstructed) -->
      <section class="palace-hud" aria-label="${t("太虚圣境全屏实景", "Sacred Promontory Fullscreen Stage")}">
        <div class="palace-top-right">
          <button class="palace-approach" type="button" aria-pressed="false">${t("✦ 走近圣环", "✦ APPROACH HALO")}</button>
          <button class="palace-mood" type="button" aria-pressed="${wildernessSunbreak}">${wildernessSunbreak ? t("◌ 苍穹", "◌ AZURE DAWN") : t("✦ 圣辉", "✦ DIVINE GOLD")}</button>
          <button class="palace-return" type="button"><span aria-hidden="true">↖</span> ${t("回返城廓", "RETURN TO CITY")}</button>
          <button class="palace-lang" type="button" aria-label="${t("Switch to English", "切换为中文")}">${t("EN", "中文")}</button>
        </div>
        <div class="palace-inscription" aria-live="polite">
          <span class="palace-seal">${esc(wildernessMeta.seal[locale])}</span>
          <h2 class="palace-title">${esc(wildernessMeta.title[locale])}</h2>
          <p class="palace-poem">${esc(wildernessMeta.poem[locale])}</p>
        </div>
        <p class="palace-whisper">${esc(wildernessMeta.hint[locale])}</p>
      </section>

      <div class="loading" role="status"><span>INKING THE ATLAS</span><i></i><small>${t("墨线铺陈，微缩之城正在显影", "Inking lines across the miniature city")}</small></div>
      <div class="landmark-pins" aria-label="${t("城中四处坐标", "Four coordinates in the city")}">${locations.map((l, i) => `<button class="landmark-pin" data-place="${i}" aria-label="${t("前往", "Explore")} ${l.name[locale]}"><span class="pin-ring"><i></i></span><span class="pin-name">${l.name[locale]}<small>${l.english}</small></span><span class="pin-line"></span></button>`).join("")}</div>
      <section class="chapter-title" aria-live="polite">
        <p class="chapter-kicker"></p>
        <h1></h1>
        <p class="chapter-subtitle"></p>
        <button class="discover">${t("展读本章手记", "READ FIELD NOTES")}<span>↓</span></button>
        <p class="chapter-memory"></p>
        <button class="scene-action" hidden><span class="action-play" aria-hidden="true">▷</span><span class="action-label"></span></button>
        <button class="portal-button" hidden></button>
        <p class="action-status" role="status"></p>
      </section>
      <div class="world-caption"><span class="tiny-cross" aria-hidden="true">${atlasMark}</span><p>${t("以钢笔与淡彩绘一座微缩之城，<br>收录求索、远行、深耕与影像的四段光阴。", "An architectural miniature in ink and wash—<br>four chapters of study, flight, craft, and film.")}</p></div>
      <div class="map-grid" aria-hidden="true"><span class="map-grid-title">${t("微缩城廓测绘图 · 四幕坐标", "CARTOGRAPHIC SURVEY · 04 COORDINATES")}</span><span class="map-scale">0 ───── 100 ───── 200 m</span></div>
      <aside class="content-panel" aria-label="${t("章节手记", "Chapter field notes")}" hidden><button class="panel-close" aria-label="${t("合上手记", "Close notes")}">×</button><div class="panel-content"></div></aside>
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
    <dialog class="index-dialog" aria-labelledby="index-title">
      <button class="index-close" aria-label="${t("关闭卷目", "Close index")}">×</button>
      <div class="index-inner">
        <p class="eyebrow">CITY &amp; MISTY WILDERNESS</p>
        <h2 id="index-title">${t("人间城廓 · 山海旷野", "Urban Chapters & Misty Wilderness")}</h2>
        <p class="index-section-label">${t("上卷 · 人间城廓", "VOLUME I · URBAN CHAPTERS")}</p>
        <nav>${locations.map((l, i) => `<button data-index-realm="city" data-index="${i}"><small>${l.number}</small><span>${l.name[locale]}</span><em>${l.english}</em>${arrow}</button>`).join("")}</nav>
        <p class="index-section-label">${t("下卷 · 山海旷野（全屏实时草海）", "BEYOND THE CITY · MISTY WILDERNESS")}</p>
        <nav><button data-index-realm="celestial" data-index="0"><small>—</small><span>${esc(wildernessMeta.title[locale])}</span><em>MISTY WILDERNESS</em>${arrow}</button></nav>
        <p class="index-foot">${t("在「04 入镜」继续向下滚动，即可褪去凡城界面、步入十万青芒随风起伏的山海旷野。", "Scroll past Chapter 04 In Frame to enter the full-screen windswept meadow.")}</p>
      </div>
    </dialog>`;
  bind();
  updateUI();
  const fallback = () => {
    if (token !== version) return;
    failed = true;
    ready = true;
    realm = "city";
    syncThemeAttributes();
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
        onAction: (index, playing) => {
          if (realm !== "city" || index !== chapter || index < 0) return;
          q(".action-status").textContent = playing
            ? journey[index].activity[locale]
            : "";
          q(".scene-action").classList.toggle("is-playing", playing);
          q(".scene-action").dataset.playing = String(playing);
          q(".action-label").textContent = playing
            ? t("重演这一幕", "REPLAY SCENE")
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
        onReady: () => {
          if (!ready) {
            ready = true;
            q(".experience").classList.add("is-ready");
            q(".loading").classList.add("is-finished");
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
          } else {
            const nearAltar = z < -16;
            const approachBtn = document.querySelector<HTMLButtonElement>(".palace-approach");
            if (approachBtn && approachBtn.getAttribute("aria-pressed") !== String(nearAltar)) {
              approachBtn.setAttribute("aria-pressed", String(nearAltar));
              approachBtn.textContent = nearAltar
                ? t("↺ 远眺草海", "↺ MEADOW VISTA")
                : t("✦ 走近圣环", "✦ APPROACH HALO");
            }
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
      if (wildernessSunbreak) world.toggleWildernessMood();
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

function choose(index: number) {
  restoreStoryFocus = false;
  chapter = Math.max(-1, Math.min(3, index));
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
  realm = nextRealm;
  if (realm === "city") {
    chapter = Math.max(-1, Math.min(3, targetIndex));
  }
  syncThemeAttributes();
  q(".experience").dataset.realm = realm;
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
    q<HTMLButtonElement>(".discover").hidden = chapter === -1 || mapMode;
    q(".chapter-memory").textContent =
      chapter >= 0 ? locations[chapter].caption[locale] : "";
    const action = q<HTMLButtonElement>(".scene-action");
    action.hidden = chapter < 0 || mapMode || failed;
    action.disabled = !motion;
    action.title = !motion
      ? t("开启动态后可触发场景演出", "Enable motion to play this scene")
      : "";
    q(".action-label").textContent =
      chapter >= 0 ? journey[chapter].action[locale] : "";
    q(".action-status").textContent = "";
    q(".scene-action").classList.remove("is-playing");
    q(".scene-action").dataset.playing = "false";

    const portal = q<HTMLButtonElement>(".portal-button");
    if (!mapMode && chapter === 3 && !failed) {
      portal.hidden = false;
      portal.innerHTML = `${t("继续下翻 · 步入山海旷野", "SCROLL DOWN · ENTER MISTY WILDERNESS")} <span aria-hidden="true">↓</span>`;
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
    ? t("返回漫游", "JOURNEY")
    : t("舆图", "MAP");
  q(".interaction-hint").textContent = mapMode
    ? t(
        "点选地标 · 滚轮缩放 · 拖拽俯瞰",
        "SELECT A LANDMARK · SCROLL TO ZOOM · DRAG TO ORBIT",
      )
    : chapter === 3
      ? t(
          "继续下滚翻篇入旷野 · 拖拽环视",
          "SCROLL DOWN TO ENTER WILDERNESS · DRAG TO ORBIT",
        )
      : t(
          "滚轮漫游 · 拖拽环视",
          "SCROLL TO TRAVEL · DRAG TO ORBIT",
        );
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
    ? t("翻开下卷 · 步入山海旷野", "BEYOND THE CITY · MISTY WILDERNESS")
    : t("下一幕 · ", "NEXT · ") + locations[chapter + 1].name[locale];
  return `<p class="eyebrow">${story.footnote[locale]}</p>
    <h2 tabindex="-1">${esc(story.title[locale]).replace(/\n/g, "<br>")}</h2>
    <p>${esc(story.intro[locale])}</p>
    <div class="memory-vignette"><span class="memory-number">${locations[chapter].number}</span><p>${esc(story.memory[locale])}</p></div>
    <p class="eyebrow scene-inventory-title">${t("微缩场景里的风物", "MINIATURE SCENE DETAILS")}</p>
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
  render();
}
function bind() {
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
  q(".enter-palace-top").addEventListener("click", () =>
    switchRealm("celestial", 0),
  );
  q(".portal-button").addEventListener("click", () =>
    switchRealm("celestial", 0),
  );
  q(".palace-approach").addEventListener("click", () => {
    if (!world) return;
    const approaching = world.toggleApproachHalo();
    const btn = q<HTMLButtonElement>(".palace-approach");
    btn.setAttribute("aria-pressed", String(approaching));
    btn.textContent = approaching
      ? t("↺ 远眺草海", "↺ MEADOW VISTA")
      : t("✦ 走近圣环", "✦ APPROACH HALO");
  });
  q(".palace-mood").addEventListener("click", () => {
    wildernessSunbreak = world
      ? world.toggleWildernessMood()
      : !wildernessSunbreak;
    const btn = q<HTMLButtonElement>(".palace-mood");
    btn.setAttribute("aria-pressed", String(wildernessSunbreak));
    btn.textContent = wildernessSunbreak
      ? t("◌ 苍穹", "◌ AZURE DAWN")
      : t("✦ 圣辉", "✦ DIVINE GOLD");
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
  document.querySelectorAll<HTMLButtonElement>("[data-index]").forEach((b) =>
    b.addEventListener("click", () => {
      dialog.close();
      const targetRealm = (b.dataset.indexRealm as RealmMode) || "city";
      const idx = Number(b.dataset.index);
      if (targetRealm !== realm) switchRealm(targetRealm, idx);
      else if (realm === "city") choose(idx);
    }),
  );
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
  if ((e.target as HTMLElement).closest("button,a,summary,.content-panel"))
    return;
  if (e.key === "ArrowRight" || e.key === "ArrowDown") {
    e.preventDefault();
    if (realm === "celestial") {
      world?.stepWilderness(0.24);
    } else if (chapter === 3) {
      switchRealm("celestial", 0);
    } else {
      choose(chapter + 1);
    }
  }
  if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
    e.preventDefault();
    if (realm === "celestial") {
      if (!world || !world.stepWilderness(-0.24)) {
        switchRealm("city", 3);
      }
    } else {
      choose(Math.max(-1, chapter - 1));
    }
  }
}
const onReduce = (e: MediaQueryListEvent) => {
  motion = !e.matches;
  syncMotion();
};
reduce.addEventListener("change", onReduce);
window.addEventListener("keydown", keyboard);

// Initial URL hash routing
if (
  [
    "#wilderness",
    "#celestial",
    "#jade-pillars",
    "#snow-eaves",
    "#celestial-gate",
  ].includes(location.hash)
) {
  realm = "celestial";
} else {
  const legacy = ["#origin", "#atelier", "#grove", "#shore"].indexOf(
    location.hash,
  );
  const initial =
    legacy >= 0
      ? legacy
      : locations.findIndex((l) => `#${l.id}` === location.hash);
  if (initial >= 0) chapter = initial;
}
render();
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    version++;
    [titleTimer, panelTimer, loadingTimer].forEach(clearTimeout);
    world?.dispose();
    reduce.removeEventListener("change", onReduce);
    window.removeEventListener("keydown", keyboard);
  });
