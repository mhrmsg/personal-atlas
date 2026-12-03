import "./style.css";
import { profile, journey } from "./content";
import type { Locale } from "./content";
import { locations } from "./terrain";
import { arrow } from "./artwork";
import { cityMapArtwork } from "./city-artwork";
import type { createWorld } from "./scene";

const app = document.querySelector<HTMLDivElement>("#app")!;
const reduce = matchMedia("(prefers-reduced-motion: reduce)");
let locale: Locale = "zh",
  chapter = -1,
  mapMode = false,
  detail = false,
  motion = !reduce.matches,
  effects = true;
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
  document.title = `MHR — ${profile.tagline}`;
  app.innerHTML = `
    <main class="experience" aria-label="${t("MHR，一段人生旅途", "MHR, a life’s journey")}" data-view="world">
      <div class="static-background" aria-hidden="true">${cityMapArtwork()}</div>
      <canvas class="world-canvas" aria-label="${t("三维世界。可拖动环视，滚轮切换章节，也可使用底部导航。", "3D world. Drag to look around, scroll to change chapters, or use the chapter navigation.")}"></canvas>
      <div class="paper-overlay" aria-hidden="true"></div>
      <div class="frame-lines" aria-hidden="true"></div>
      <header class="hud-header">
        <button class="menu-button" aria-label="${t("打开目录", "Open index")}" aria-haspopup="dialog"><span class="menu-glyph"><i></i><i></i></span><span>${t("目录", "INDEX")}</span></button>
        <button class="wordmark" data-home aria-label="${t("返回全景", "Return to the world")}"><span>${esc(profile.name[locale])}</span><small>${profile.tagline}</small></button>
        <div class="header-right"><button class="language-button" aria-label="${t("Switch to English", "切换为中文")}">${t("EN", "中文")}</button><span class="separator"></span><button class="map-button" aria-pressed="false"><span>${t("地图", "MAP")}</span><svg viewBox="0 0 28 18" fill="none" aria-hidden="true"><path d="m1 4 8-3 10 3 8-3v13l-8 3-10-3-8 3V4Zm8-3v13m10-10v13" stroke="currentColor" stroke-width=".8"/></svg></button></div>
      </header>
      <div class="loading" role="status"><span>DRAWING A CITY</span><i></i><small>${t("城市正在显影", "A city is emerging")}</small></div>
      <div class="landmark-pins" aria-label="${t("世界里的目的地", "Places in this world")}">${locations.map((l, i) => `<button class="landmark-pin" data-place="${i}" aria-label="${t("前往", "Explore")} ${l.name[locale]}"><span class="pin-ring"><i></i></span><span class="pin-name">${l.name[locale]}<small>${l.english}</small></span><span class="pin-line"></span></button>`).join("")}</div>
      <section class="chapter-title" aria-live="polite"><p class="chapter-kicker"></p><h1></h1><p class="chapter-subtitle"></p><button class="discover">${t("读这一段故事", "READ THIS CHAPTER")}<span>↓</span></button><p class="chapter-memory"></p><button class="scene-action" hidden><span class="action-play" aria-hidden="true">▷</span><span class="action-label"></span></button><p class="action-status" role="status"></p></section>
      <div class="world-caption"><span class="tiny-cross">✳</span><p>${t("从学院，到工作，再到镜头前。<br>把走过的日子，留在这座城市。", "From campus to work, and into the frame.<br>A city filled with moments along the way.")}</p></div>
      <div class="map-grid" aria-hidden="true"><span class="map-grid-title">MHR · ${profile.tagline}</span><span class="map-scale">0 ───── 100 ───── 200 m</span></div>
      <aside class="content-panel" aria-label="${t("章节内容", "Chapter details")}" hidden><button class="panel-close" aria-label="${t("关闭内容", "Close chapter")}">×</button><div class="panel-content"></div></aside>
      <div class="compass" aria-hidden="true"><span>N</span><svg viewBox="0 0 60 60" fill="none"><circle cx="30" cy="30" r="23" stroke="currentColor" stroke-width=".5"/><path d="M30 3v54M3 30h54" stroke="currentColor" stroke-width=".5"/><path d="m30 8 4 26-4-4-4 4 4-26Z" fill="currentColor"/><path d="m30 52-4-26 4 4 4-4-4 26Z" stroke="currentColor" stroke-width=".5"/></svg></div>
      <div class="scene-controls"><button class="effects-button" aria-pressed="${effects}" aria-label="${t("切换暖光效果", "Toggle warm lighting")}"><span aria-hidden="true">☼</span> ${t("暖光", "GLOW")}</button><button class="motion-button" aria-pressed="${motion}" aria-label="${t(motion ? "暂停环境动画" : "开启环境动画", motion ? "Pause ambient motion" : "Play ambient motion")}">${motion ? "Ⅱ" : "▷"}</button><button class="reset-button" aria-label="${t("重置视角", "Reset view")}">⟲</button></div>
      <footer class="hud-footer">
        <div class="travel-line"><span class="travel-progress"></span>${["00", "01", "02", "03", "04"].map((n, i) => `<span class="travel-tick" style="left:${i * 25}%">${n}</span>`).join("")}</div>
        <nav class="chapter-nav" aria-label="${t("旅程章节", "Journey chapters")}"><button data-chapter="-1"><small>00</small><span>${t("旅途全景", "The journey")}</span></button>${locations.map((l, i) => `<button data-chapter="${i}"><small>${l.number}</small><span>${l.name[locale]}</span><i>${l.english}</i></button>`).join("")}</nav>
        <div class="footer-meta"><p class="interaction-hint">${t("滚动前行 · 拖动环视", "SCROLL TO TRAVEL · DRAG TO LOOK AROUND")}</p><span class="journey-label">EVERY CHAPTER LEAVES A TRACE</span><span class="coordinates">X 048.0 · Z 064.0</span></div>
      </footer>
      <p class="fallback-notice" role="status" hidden>${t("当前设备使用静态地图，仍可通过章节导航浏览。", "Static view is active. All chapters remain available below.")}</p>
    </main>
    <dialog class="index-dialog" aria-labelledby="index-title"><button class="index-close" aria-label="${t("关闭目录", "Close index")}">×</button><div class="index-inner"><p class="eyebrow">A CITY OF CHAPTERS</p><h2 id="index-title">${t("旅途的章节", "Chapters along the way")}</h2><nav>${locations.map((l, i) => `<button data-index="${i}"><small>${l.number}</small><span>${l.name[locale]}</span><em>${l.english}</em>${arrow}</button>`).join("")}</nav><p class="index-foot">${t("毕业、工作、日常，与镜头里的自己。", "Graduation, work, everyday life, and stories on camera.")}</p></div></dialog>`;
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
        onAction: (index, playing) => {
          if (index !== chapter) return;
          q(".action-status").textContent = playing
            ? journey[index].activity[locale]
            : "";
          q(".scene-action").classList.toggle("is-playing", playing);
          q(".scene-action").dataset.playing = String(playing);
          q(".action-label").textContent = playing
            ? t("重播这一刻", "REPLAY THIS MOMENT")
            : journey[index].action[locale];
        },
        onSelect: choose,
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

function choose(index: number) {
  restoreStoryFocus = false;
  chapter = Math.max(-1, Math.min(3, index));
  mapMode = false;
  closePanel(false, false);
  world?.select(chapter);
  history.replaceState(
    null,
    "",
    chapter === -1 ? "#world" : `#${locations[chapter].id}`,
  );
  updateUI(true);
}
function updateUI(animate = false) {
  const el = q(".experience");
  clearTimeout(titleTimer);
  const updateTitle = () => {
    el.dataset.view = mapMode ? "map" : chapter === -1 ? "world" : "chapter";
    el.dataset.chapter = String(chapter);
    q(".chapter-kicker").textContent = mapMode
      ? "A CITY OF CHAPTERS"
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
      ? t("开启动画后体验此动作", "Enable motion to play this moment")
      : "";
    q(".action-label").textContent =
      chapter >= 0 ? journey[chapter].action[locale] : "";
    q(".action-status").textContent = "";
    q(".scene-action").classList.remove("is-playing");
    q(".scene-action").dataset.playing = "false";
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
    ? t("返回旅程", "JOURNEY")
    : t("地图", "MAP");
  q(".interaction-hint").textContent = mapMode
    ? t(
        "选择坐标 · 滚轮缩放 · 拖动环视",
        "SELECT A PLACE · SCROLL TO ZOOM · DRAG TO ORBIT",
      )
    : t("滚动前行 · 拖动环视", "SCROLL TO TRAVEL · DRAG TO LOOK AROUND");
  if (failed)
    q(".interaction-hint").textContent = t(
      "通过下方章节探索",
      "EXPLORE USING THE CHAPTERS BELOW",
    );
}

function panelContent() {
  const story = journey[chapter];
  const next = chapter === 3 ? -1 : chapter + 1;
  return `<p class="eyebrow">${story.footnote[locale]}</p>
    <h2 tabindex="-1">${esc(story.title[locale]).replace(/\n/g, "<br>")}</h2>
    <p>${esc(story.intro[locale])}</p>
    <div class="memory-vignette"><span class="memory-number">${locations[chapter].number}</span><p>${esc(story.memory[locale])}</p></div>
    <p class="eyebrow scene-inventory-title">${t("留在这一站的细节", "DETAILS IN THIS MEMORY")}</p>
    <ul class="scene-inventory">${story.objects[locale].map((s) => `<li>${esc(s)}</li>`).join("")}</ul>
    <button class="panel-next" data-next="${next}">${next < 0 ? t("回看整段旅途", "BACK TO THE JOURNEY") : t("下一站 · ", "NEXT · ") + locations[next].name[locale]} ${arrow}</button>`;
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
  q<HTMLButtonElement>("[data-next]")?.addEventListener("click", (event) =>
    choose(Number((event.currentTarget as HTMLButtonElement).dataset.next)),
  );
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
      choose(Number(b.dataset.index));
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
    ? t("开启动画后体验此动作", "Enable motion to play this moment")
    : "";
  q(".motion-button").textContent = motion ? "Ⅱ" : "▷";
  q(".motion-button").setAttribute("aria-pressed", String(motion));
  q(".motion-button").setAttribute(
    "aria-label",
    t(
      motion ? "暂停环境动画" : "开启环境动画",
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
    choose(chapter >= 3 ? -1 : chapter + 1);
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
reduce.addEventListener("change", onReduce);
window.addEventListener("keydown", keyboard);
const legacy = ["#origin", "#atelier", "#grove", "#shore"].indexOf(
  location.hash,
);
const initial =
  legacy >= 0
    ? legacy
    : locations.findIndex((l) => `#${l.id}` === location.hash);
if (initial >= 0) chapter = initial;
render();
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    version++;
    [titleTimer, panelTimer, loadingTimer].forEach(clearTimeout);
    world?.dispose();
    reduce.removeEventListener("change", onReduce);
    window.removeEventListener("keydown", keyboard);
  });
