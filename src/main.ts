import "./style.css";
import { profile, journey } from "./content";
import type { Locale } from "./content";
import { locations } from "./terrain";
import { celestialJourney, celestialLocations } from "./celestial-content";
import { arrow, atlasMark, mountainMark } from "./artwork";
import { cityMapArtwork } from "./city-artwork";
import type { createWorld, PaletteMode, RealmMode } from "./scene";

const app = document.querySelector<HTMLDivElement>("#app")!;
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
const palettes: PaletteMode[] = ["morning", "twilight", "blueprint"];
let locale: Locale = "zh",
  realm: RealmMode = "city",
  chapter = -1,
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

const activeLocations = () =>
  realm === "celestial" ? celestialLocations : locations;
const activeJourney = () =>
  realm === "celestial" ? celestialJourney : journey;

function paletteLabel(mode: PaletteMode) {
  if (mode === "twilight") return t("暮色", "TWILIGHT");
  if (mode === "blueprint") return t("蓝图", "BLUEPRINT");
  return realm === "celestial" ? t("天青", "CELADON") : t("晨纸", "PARCHMENT");
}

function syncThemeAttributes() {
  document.documentElement.dataset.palette = palette;
  document.documentElement.dataset.realm = realm;
  const meta = document.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]',
  );
  if (meta) {
    meta.content =
      palette === "twilight"
        ? "#1d242f"
        : palette === "blueprint"
          ? "#1a374f"
          : realm === "celestial"
            ? "#eaf1ef"
            : "#f3eed7";
  }
}

function syncRealmDOM() {
  const places = activeLocations();
  syncThemeAttributes();
  q(".palette-label").textContent = paletteLabel(palette);

  // Sync top realm toggle button
  const realmBtn = q<HTMLButtonElement>(".realm-button");
  realmBtn.dataset.realm = realm;
  realmBtn.innerHTML =
    realm === "celestial"
      ? `<span class="realm-tag">Ⅱ</span><span>${t("云阙 · 仙境", "CELESTIAL")}</span>`
      : `<span class="realm-tag">Ⅰ</span><span>${t("城廓 · 人间", "URBAN CITY")}</span>`;
  realmBtn.title =
    realm === "celestial"
      ? t("点击切回第一卷：人间城廓", "Switch to Volume I: Urban City")
      : t("点击前往第二卷：栖光云阙（东方仙境）", "Switch to Volume II: Celestial Sanctuary");

  // Sync floating landmark pins
  document
    .querySelectorAll<HTMLButtonElement>(".landmark-pin")
    .forEach((pin, i) => {
      const l = places[i];
      pin.setAttribute("aria-label", `${t("前往", "Explore")} ${l.name[locale]}`);
      pin.querySelector(".pin-name")!.innerHTML =
        `${esc(l.name[locale])}<small>${esc(l.english)}</small>`;
    });

  // Sync bottom chapter navigation labels
  const overviewBtn = q<HTMLButtonElement>('button[data-chapter="-1"] span');
  overviewBtn.textContent =
    realm === "celestial"
      ? t("云海总览", "Cloud Sea")
      : t("全城总览", "Overview");
  places.forEach((l, i) => {
    const btn = q<HTMLButtonElement>(`button[data-chapter="${i}"]`);
    btn.querySelector("span")!.textContent = l.name[locale];
    btn.querySelector("i")!.textContent = l.english;
  });

  // Sync bottom-left world caption & map title
  q(".world-caption .tiny-cross").innerHTML =
    realm === "celestial" ? mountainMark : atlasMark;
  q(".world-caption p").innerHTML =
    realm === "celestial"
      ? t(
          "万顷流云吞吐青绿群峰，<br>于白玉长阶与飞檐天阙间，留一处栖心旷野。",
          "Rolling clouds embrace celadon peaks—<br>a celestial sanctuary of white jade and sweeping eaves.",
        )
      : t(
          "以钢笔与淡彩绘一座微缩之城，<br>收录求索、远行、深耕与影像的四段光阴。",
          "An architectural miniature in ink and wash—<br>four chapters of study, flight, craft, and film.",
        );
  q(".map-grid-title").textContent =
    realm === "celestial"
      ? t("山海云阙舆图 · 四处仙境", "CELESTIAL SCROLL · 04 SANCTUARIES")
      : t("微缩城廓测绘图 · 四幕坐标", "CARTOGRAPHIC SURVEY · 04 COORDINATES");
  q(".journey-label").textContent =
    realm === "celestial"
      ? "VOLUME II · SEA OF CLOUDS & JADE HALLS"
      : "VOLUME I · INK, LIGHT & MINIATURE CITY";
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
  const places = activeLocations();
  app.innerHTML = `
    <main class="experience" aria-label="${t("MHR，双卷三维微缩旅途", "MHR, a two-volume 3D journey")}" data-view="world">
      <div class="static-background" aria-hidden="true">${cityMapArtwork()}</div>
      <canvas class="world-canvas" aria-label="${t("三维双卷世界：人间城廓与栖光云阙。滚轮漫游，在入镜章继续下翻可破云切换仙境地图。", "3D dual-realm world: Urban City and Celestial Cloud Sanctuary. Scroll past chapter 04 to ascend through the clouds.")}"></canvas>
      <div class="paper-overlay" aria-hidden="true"></div>
      <div class="frame-lines" aria-hidden="true"></div>
      <header class="hud-header">
        <button class="menu-button" aria-label="${t("打开双卷总目", "Open two-volume index")}" aria-haspopup="dialog"><span class="menu-glyph"><i></i><i></i></span><span>${t("卷目", "INDEX")}</span></button>
        <button class="wordmark" data-home aria-label="${t("返回当前地图总览", "Return to realm overview")}"><span>${esc(profile.name[locale])}</span><small>${profile.tagline}</small></button>
        <div class="header-right">
          <button class="realm-button" data-realm="${realm}"></button>
          <span class="separator"></span>
          <button class="language-button" aria-label="${t("Switch to English", "切换为中文")}">${t("EN", "中文")}</button>
          <span class="separator"></span>
          <button class="map-button" aria-pressed="false"><span>${t("舆图", "MAP")}</span><svg viewBox="0 0 28 18" fill="none" aria-hidden="true"><path d="m1 4 8-3 10 3 8-3v13l-8 3-10-3-8 3V4Zm8-3v13m10-10v13" stroke="currentColor" stroke-width=".8"/></svg></button>
        </div>
      </header>
      <div class="loading" role="status"><span>INKING THE ATLAS</span><i></i><small>${t("墨线铺陈，山海与城廓正在显影", "Unfolding city and celestial clouds")}</small></div>
      <div class="landmark-pins" aria-label="${t("当前地图坐标", "Places in current realm")}">${places.map((l, i) => `<button class="landmark-pin" data-place="${i}" aria-label="${t("前往", "Explore")} ${l.name[locale]}"><span class="pin-ring"><i></i></span><span class="pin-name">${l.name[locale]}<small>${l.english}</small></span><span class="pin-line"></span></button>`).join("")}</div>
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
      <div class="world-caption"><span class="tiny-cross" aria-hidden="true">${atlasMark}</span><p></p></div>
      <div class="map-grid" aria-hidden="true"><span class="map-grid-title"></span><span class="map-scale">0 ───── 100 ───── 200 m</span></div>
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
        <nav class="chapter-nav" aria-label="${t("旅程四幕", "Four chapters")}"><button data-chapter="-1"><small>00</small><span></span></button>${places.map((l, i) => `<button data-chapter="${i}"><small>${l.number}</small><span>${l.name[locale]}</span><i>${l.english}</i></button>`).join("")}</nav>
        <div class="footer-meta"><p class="interaction-hint"></p><span class="journey-label"></span><span class="coordinates">X 056.0 · Z 080.0</span></div>
      </footer>
      <p class="fallback-notice" role="status" hidden>${t("当前设备启用静态手绘视图，仍可通过下方导航展读全部章节。", "Static illustrated map active. All chapters remain available below.")}</p>
    </main>
    <dialog class="index-dialog" aria-labelledby="index-title">
      <button class="index-close" aria-label="${t("关闭卷目", "Close index")}">×</button>
      <div class="index-inner">
        <p class="eyebrow">TWO REALMS · EIGHT COORDINATES</p>
        <h2 id="index-title">${t("双卷舆图 · 城廓与山海", "Two Realms: City & Celestial")}</h2>
        <p class="index-section-label">${t("第一卷 · 人间城廓（现实足迹）", "VOLUME I · URBAN CHAPTERS")}</p>
        <nav>${locations.map((l, i) => `<button data-index-realm="city" data-index="${i}"><small>${l.number}</small><span>${l.name[locale]}</span><em>${l.english}</em>${arrow}</button>`).join("")}</nav>
        <p class="index-section-label">${t("第二卷 · 栖光云阙（山海仙境）", "VOLUME II · CELESTIAL SANCTUARY")}</p>
        <nav>${celestialLocations.map((l, i) => `<button data-index-realm="celestial" data-index="${i}"><small>${l.number}</small><span>${l.name[locale]}</span><em>${l.english}</em>${arrow}</button>`).join("")}</nav>
        <p class="index-foot">${t("在「04 入镜」继续向下滚动，即可破云驶离城廓，登临山海天阙。", "Scroll past Chapter 04 In Frame to ascend through the clouds into the Celestial Sanctuary.")}</p>
      </div>
    </dialog>`;
  syncRealmDOM();
  bind();
  updateUI();
  const fallback = () => {
    if (token !== version) return;
    failed = true;
    ready = true;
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
        onAction: (index, playing) => {
          if (index !== chapter || index < 0) return;
          const stories = activeJourney();
          q(".action-status").textContent = playing
            ? stories[index].activity[locale]
            : "";
          q(".scene-action").classList.toggle("is-playing", playing);
          q(".scene-action").dataset.playing = String(playing);
          q(".action-label").textContent = playing
            ? t("重演这一幕", "REPLAY SCENE")
            : stories[index].action[locale];
        },
        onSelect: choose,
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
          q(".coordinates").textContent =
            `X ${x.toFixed(1)} · Z ${z.toFixed(1)}`;
          const travelling = progress < 0.62;
          q(".experience").classList.toggle("is-travelling", travelling);
          q(".experience").dataset.phase = travelling
            ? "travelling"
            : progress < 1
              ? "arriving"
              : "settled";
          q<HTMLElement>(".chapter-title").inert =
            detail || mapMode || travelling;
          if (restoreStoryFocus && !travelling && !detail && !mapMode) {
            restoreStoryFocus = false;
            q<HTMLButtonElement>(".discover").focus({ preventScroll: true });
          }
        },
      });
      if (chapter >= 0) world.select(chapter);
      if (mapMode) world.setMap(true);
    })
    .catch((e) => {
      console.warn("Using static experience", e);
      fallback();
    });
}

function updateHash() {
  const places = activeLocations();
  const hash =
    chapter === -1
      ? realm === "celestial"
        ? "#celestial"
        : "#world"
      : `#${places[chapter].id}`;
  history.replaceState(null, "", hash);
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

function switchRealm(nextRealm: RealmMode, targetChapter = -1) {
  restoreStoryFocus = false;
  closePanel(false, false);
  mapMode = false;
  realm = nextRealm;
  chapter = Math.max(-1, Math.min(3, targetChapter));
  syncRealmDOM();
  world?.setRealm(realm, chapter);
  updateHash();
  updateUI(true);
}

function updateUI(animate = false) {
  const el = q(".experience");
  const places = activeLocations();
  const stories = activeJourney();
  clearTimeout(titleTimer);
  const updateTitle = () => {
    el.dataset.view = mapMode ? "map" : chapter === -1 ? "world" : "chapter";
    el.dataset.chapter = String(chapter);
    q(".chapter-kicker").textContent = mapMode
      ? realm === "celestial"
        ? "CELESTIAL SCROLL"
        : "CARTOGRAPHIC OVERVIEW"
      : chapter === -1
        ? realm === "celestial"
          ? t("第二卷 · 山海栖居之境", "VOLUME II · CELESTIAL SANCTUARY")
          : ""
        : places[chapter].subtitle[locale];
    q(".chapter-title h1").textContent =
      chapter === -1
        ? realm === "celestial"
          ? t("栖光", "QIGUANG")
          : profile.homeTitle[locale]
        : places[chapter].name[locale];
    q(".chapter-subtitle").textContent =
      chapter === -1
        ? realm === "celestial"
          ? "Beyond the Sea of Clouds"
          : profile.tagline
        : places[chapter].english;
    q<HTMLButtonElement>(".discover").hidden = chapter === -1 || mapMode;
    q(".chapter-memory").textContent =
      chapter >= 0 ? places[chapter].caption[locale] : "";
    const action = q<HTMLButtonElement>(".scene-action");
    action.hidden = chapter < 0 || mapMode || failed;
    action.disabled = !motion;
    action.title = !motion
      ? t("开启动态后可触发场景演出", "Enable motion to play this scene")
      : "";
    q(".action-label").textContent =
      chapter >= 0 ? stories[chapter].action[locale] : "";
    q(".action-status").textContent = "";
    q(".scene-action").classList.remove("is-playing");
    q(".scene-action").dataset.playing = "false";

    // Portal cue at the end of Volume I (04 入镜) or return cue at end of Volume II (04 栖光)
    const portal = q<HTMLButtonElement>(".portal-button");
    if (!mapMode && realm === "city" && chapter === 3) {
      portal.hidden = false;
      portal.innerHTML = `${t("继续下翻 · 破云登临山海云阙", "SCROLL DOWN · ASCEND TO CELESTIAL REALM")} <span aria-hidden="true">↓</span>`;
    } else if (!mapMode && realm === "celestial" && chapter === 3) {
      portal.hidden = false;
      portal.innerHTML = `${t("回返第一卷 · 人间城廓", "RETURN TO URBAN CHAPTERS")} <span aria-hidden="true">↺</span>`;
    } else {
      portal.hidden = true;
    }
  };
  if (animate && ready && motion && !failed) {
    el.classList.add("is-travelling");
    q<HTMLElement>(".chapter-title").inert = true;
    titleTimer = window.setTimeout(updateTitle, 240);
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
    : realm === "city" && chapter === 3
      ? t(
          "继续下滚破云入仙境 · 拖拽环视",
          "SCROLL DOWN TO ENTER CELESTIAL REALM · DRAG TO ORBIT",
        )
      : realm === "celestial" && chapter === -1
        ? t(
            "下滚探访四处仙境 · 上滚回返人间城廓",
            "SCROLL DOWN TO EXPLORE · SCROLL UP TO RETURN TO CITY",
          )
        : t(
            "滚轮漫游 · 拖拽环视 · 切换双卷地图",
            "SCROLL TO TRAVEL · DRAG TO ORBIT · SWITCH REALMS",
          );
  if (failed)
    q(".interaction-hint").textContent = t(
      "通过下方章节导航浏览",
      "EXPLORE USING THE CHAPTERS BELOW",
    );
}

function panelContent() {
  const places = activeLocations();
  const stories = activeJourney();
  const story = stories[chapter];
  const isLast = chapter === 3;
  const nextLabel = isLast
    ? realm === "city"
      ? t("破云入下卷 · 栖光云阙", "ENTER VOLUME II · CELESTIAL REALM")
      : t("回望第一卷 · 人间城廓", "RETURN TO VOLUME I · URBAN CITY")
    : t("下一处 · ", "NEXT · ") + places[chapter + 1].name[locale];
  return `<p class="eyebrow">${story.footnote[locale]}</p>
    <h2 tabindex="-1">${esc(story.title[locale]).replace(/\n/g, "<br>")}</h2>
    <p>${esc(story.intro[locale])}</p>
    <div class="memory-vignette"><span class="memory-number">${places[chapter].number}</span><p>${esc(story.memory[locale])}</p></div>
    <p class="eyebrow scene-inventory-title">${t("场景风物志", "SCENE ELEMENTS")}</p>
    <ul class="scene-inventory">${story.objects[locale].map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
    <button class="panel-next" data-next="${isLast ? "portal" : String(chapter + 1)}">${nextLabel} ${arrow}</button>`;
}
function openPanel() {
  restoreStoryFocus = false;
  if (chapter < 0) return;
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
    if (val === "portal") {
      switchRealm(realm === "city" ? "celestial" : "city", -1);
    } else {
      choose(Number(val));
    }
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
  q<HTMLElement>(".chapter-title").inert = false;
  if (moveCamera) world?.setDetail(false);
  if (returnFocus) {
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
  q(".realm-button").addEventListener("click", () =>
    switchRealm(realm === "city" ? "celestial" : "city", -1),
  );
  q(".portal-button").addEventListener("click", () =>
    switchRealm(realm === "city" ? "celestial" : "city", -1),
  );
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
  q(".language-button").addEventListener("click", () => {
    locale = locale === "zh" ? "en" : "zh";
    detail = false;
    render();
  });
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
  document
    .querySelectorAll<HTMLButtonElement>("[data-index]")
    .forEach((b) =>
      b.addEventListener("click", () => {
        dialog.close();
        const targetRealm = (b.dataset.indexRealm as RealmMode) || "city";
        const idx = Number(b.dataset.index);
        if (targetRealm !== realm) switchRealm(targetRealm, idx);
        else choose(idx);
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
    q<HTMLElement>(".chapter-title").inert = detail || mapMode;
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
    if (realm === "city" && chapter === 3) switchRealm("celestial", -1);
    else choose(chapter >= 3 ? -1 : chapter + 1);
  }
  if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
    e.preventDefault();
    if (realm === "celestial" && chapter === -1) switchRealm("city", 3);
    else choose(Math.max(-1, chapter - 1));
  }
}
const onReduce = (e: MediaQueryListEvent) => {
  motion = !e.matches;
  syncMotion();
};
reduce.addEventListener("change", onReduce);
window.addEventListener("keydown", keyboard);

// Parse initial hash across both Urban City and Celestial Sanctuary
if (location.hash === "#celestial") {
  realm = "celestial";
  chapter = -1;
} else {
  const celestialIdx = celestialLocations.findIndex(
    (l) => `#${l.id}` === location.hash,
  );
  if (celestialIdx >= 0) {
    realm = "celestial";
    chapter = celestialIdx;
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
