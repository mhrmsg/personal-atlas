import "./style.css";
import { profile, projects, notes } from "./content";
import type { Locale } from "./content";
import { artwork, mountainMark, arrow } from "./artwork";

const app = document.querySelector<HTMLDivElement>("#app")!;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
let locale: Locale = "zh";
let motion = !reducedMotion.matches;
let destroyScene: (() => void) | undefined;
let renderVersion = 0;
let revealObserver: IntersectionObserver | undefined;
let sectionObserver: IntersectionObserver | undefined;
let sceneController:
  { setMotion: (value: boolean) => void; reset: () => void } | undefined;
let lastFocused: HTMLElement | null = null;
const t = (zh: string, en: string) => (locale === "zh" ? zh : en);
const escape = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const safeUrl = (s: string) => (/^https:\/\//.test(s) ? escape(s) : "");

function render() {
  const version = ++renderVersion;
  destroyScene?.();
  sceneController = undefined;
  revealObserver?.disconnect();
  sectionObserver?.disconnect();
  document.documentElement.lang = locale === "zh" ? "zh-CN" : "en";
  document.documentElement.dataset.motion = String(motion);
  document.title = `${locale === "zh" ? `${profile.name.zh} ` : ""}${profile.wordmark} — A personal atlas`;
  app.innerHTML = `
    <a class="skip-link" href="#works">${t("跳到作品", "Skip to work")}</a>
    <header class="header">
      <a class="brand" href="#home" aria-label="${escape(profile.name[locale])}${t("，返回首页", ", back to home")}">
        <span class="brand-icon">${mountainMark}</span><span class="brand-name">${escape(profile.name[locale])}<small>${profile.wordmark} <span>✳</span></small></span>
      </a>
      <nav class="desktop-nav" aria-label="${t("主导航", "Main navigation")}">
        <a href="#home" class="is-active"><i>01</i>${t("一片天地", "The landscape")}</a>
        <a href="#works"><i>02</i>${t("一些作品", "Selected work")}</a>
        <a href="#about"><i>03</i>${t("关于我", "About me")}</a>
        <a href="#notes"><i>04</i>${t("日常札记", "Field notes")}</a>
      </nav>
      <div class="header-actions"><button class="language" aria-label="${t("Switch to English", "切换为中文")}">${t("EN", "中文")}</button><span class="header-divider"></span><a class="header-contact" href="#contact">${t("聊一聊", "Say hello")} ${arrow}</a><button class="menu-toggle" aria-expanded="false" aria-controls="mobile-menu" aria-label="${t("打开菜单", "Open menu")}"><span></span><span></span></button></div>
    </header>
    <nav id="mobile-menu" class="mobile-menu" aria-label="${t("移动端导航", "Mobile navigation")}" hidden>
      <a href="#home">01 ${t("一片天地", "The landscape")}</a><a href="#works">02 ${t("一些作品", "Selected work")}</a><a href="#about">03 ${t("关于我", "About me")}</a><a href="#notes">04 ${t("日常札记", "Field notes")}</a><a href="#contact">05 ${t("聊一聊", "Say hello")}</a>
    </nav>
    <main>
      <section class="hero" id="home" aria-labelledby="hero-title">
        <div class="hero-coordinates" aria-hidden="true">A PERSONAL ATLAS <span>EST. 2026</span></div>
        <div class="hero-copy">
          <p class="eyebrow"><span class="tiny-star">✳</span> ${t("设计 · 代码 · 自由生长", "DESIGN · CODE · CURIOSITY")}</p>
          <h1 id="hero-title">A world of<br><em>quiet</em> ideas<span class="title-period">.</span></h1>
          <p class="hero-chinese">${t("把想象，种成风景。", "A place for ideas to take root.")}</p>
          <p class="hero-description">${t("你好，欢迎来到我的一小片天地。<br>在这里，设计与代码相遇，好奇心自由生长。", "Welcome to my little corner of the world.<br>Where design meets code, and curiosity grows wild.")}</p>
          <a class="explore-link" href="#works"><span class="circle-arrow">↓</span><span>${t("沿途探索", "Take a little wander")}<small>EXPLORE THE LANDSCAPE</small></span></a>
        </div>
        <div class="landscape" aria-label="${t("交互式三维岛屿地图，拖动可以旋转", "Interactive 3D island. Drag horizontally to rotate.")}">
          <div class="map-grid" aria-hidden="true"></div>
          <div class="map-fallback">${artwork("terrain", t("等高线岛屿地图", "Island contour map"))}</div>
          <canvas class="webgl" aria-hidden="true"></canvas>
          <div class="map-pins">
            ${projects.map((p, i) => `<button class="map-pin pin-${i}" data-project="${p.id}" aria-label="${t("探索", "Explore")} ${p.title[locale]}"><span class="pin-number">${p.number}</span><span class="pin-label">${[t("创作之丘", "The makers’ hill"), t("灵感之森", "Forest of ideas"), t("时间之岸", "Shores of time")][i]}<small>${p.title[locale]} ↗</small></span><span class="pin-stem"></span></button>`).join("")}
          </div>
          <span class="map-name" aria-hidden="true">Terra Incognita</span>
          <span class="map-caption">FIG. 01 — ${t("一座不断生长的岛", "AN EVER-GROWING ISLAND")}</span>
          <div class="map-status" role="status">${t("正在绘制这片天地…", "Drawing a little world…")}</div>
          <div class="compass" aria-hidden="true"><span>N</span><svg viewBox="0 0 60 60" fill="none"><circle cx="30" cy="30" r="21" stroke="currentColor" stroke-width=".6"/><path d="M30 2v56M2 30h56" stroke="currentColor" stroke-width=".6"/><path d="m30 10 5 25-5-5-5 5 5-25Z" fill="currentColor"/><path d="m30 50-5-25 5 5 5-5-5 25Z" stroke="currentColor" stroke-width=".6"/></svg></div>
        </div>
        <div class="hero-bottom"><p><span class="status-dot"></span>${t("保持好奇，持续创作", "STAY CURIOUS. KEEP CREATING.")}</p><div class="map-controls"><span class="drag-hint">↔ ${t("拖动探索 · 点击坐标", "DRAG TO EXPLORE · CLICK A PIN")}</span><button class="reset-map" aria-label="${t("重置地图视角", "Reset map view")}" title="${t("重置视角", "Reset view")}">⟲</button><button class="motion-toggle" aria-pressed="${motion}">${motion ? "Ⅱ" : "▷"} <span>${t(motion ? "动态" : "静止", motion ? "MOTION ON" : "MOTION OFF")}</span></button></div><span class="edition">VOL. 001 / ${t("持续生长中", "ALWAYS GROWING")}</span></div>
      </section>
      <section class="works section-pad" id="works" aria-labelledby="works-title">
        <div class="section-heading reveal"><div><p class="eyebrow">02 / SELECTED WORK</p><h2 id="works-title">${t("一些想法，<em>慢慢成形。</em>", "Ideas, <em>taking shape.</em>")}</h2></div><p class="section-aside">${t("从一个念头，到一片新的风景。<br>关于探索、试验，也关于认真打磨。", "From a passing thought to a new landscape.<br>Experiments, explorations, and things made with care.")}</p></div>
        <div class="project-grid">${projects.map((p) => `<button class="project-card reveal" data-project="${p.id}"><div class="project-image">${artwork(p.kind, p.title[locale])}<span class="project-index">${p.number}</span><span class="project-open">${arrow}</span><span class="concept-label">${t("概念作品", "CONCEPT STUDY")}</span></div><div class="project-meta"><span>${p.category[locale]}</span><span>${p.year}</span></div><h3>${p.title[locale]}</h3><p>${p.description[locale]}</p></button>`).join("")}</div>
      </section>
      <section class="about section-pad" id="about" aria-labelledby="about-title">
        <div class="about-illustration reveal"><div class="about-orbit orbit-one"></div><div class="about-orbit orbit-two"></div><div class="about-stamp">${mountainMark}<span>ROOTED IN CURIOSITY</span><i>Always<br>becoming.</i><small>DESIGNER & CREATIVE DEVELOPER</small></div><span class="about-coordinate">FIELD STUDY NO. 003</span><span class="about-spark">✳</span></div>
        <div class="about-copy reveal"><p class="eyebrow">03 / THE PERSON BEHIND</p><h2 id="about-title">${t("心有旷野，<br><em>手有创造。</em>", "A curious mind.<br><em>A maker’s hands.</em>")}</h2><p class="about-role">${escape(profile.title[locale])}</p><p class="about-intro">${escape(profile.intro[locale])}</p><div class="about-tags"><span>${t("创意开发", "CREATIVE DEVELOPMENT")}</span><span>${t("视觉叙事", "VISUAL STORYTELLING")}</span><span>${t("交互体验", "INTERACTIVE EXPERIENCES")}</span></div><a class="text-link" href="#contact">${t("很高兴，在这里遇见你", "Glad our paths crossed")} ${arrow}</a></div>
      </section>
      <section class="notes section-pad" id="notes" aria-labelledby="notes-title"><div class="section-heading reveal"><div><p class="eyebrow">04 / FROM THE FIELD</p><h2 id="notes-title">${t("沿途，<em>拾起的片段。</em>", "Notes <em>along the way.</em>")}</h2></div><p class="section-aside">${t("记录灵感，也记录生长。", "Small observations. New beginnings.")}</p></div><div class="note-list">${notes.map((n, i) => `<button class="note-row reveal" data-note="${i}"><span class="note-date">${n.date}</span><h3>${n.title[locale]}</h3><span class="note-tag">${n.tag[locale]}</span><span class="note-arrow">${arrow}</span></button>`).join("")}</div></section>
      <section class="contact section-pad" id="contact" aria-labelledby="contact-title"><p class="eyebrow reveal">05 / A NEW BEGINNING</p><h2 id="contact-title" class="reveal">${t("下一片风景，<br><em>一起创造。</em>", "Let’s make<br><em>something matter.</em>")}</h2><p class="reveal">${t("一个想法、一次合作，或只是打个招呼。", "A new idea, a collaboration, or simply a hello.")}</p>${profile.email ? `<a class="contact-button" href="mailto:${escape(profile.email)}">${t("写一封信给我", "Write me a little note")} ${arrow}</a>` : `<button class="contact-button" data-contact>${t("打个招呼", "Say hello")} ${arrow}</button>`}<span class="contact-flower" aria-hidden="true">✳</span></section>
    </main>
    <footer class="footer"><a class="footer-brand" href="#home">${mountainMark}<span>${profile.wordmark}</span></a><p>© ${new Date().getFullYear()} ${escape(profile.name[locale])}. ${t("以好奇心为坐标。", "MADE OF CURIOSITY.")}</p><div>${safeUrl(profile.github) ? `<a href="${safeUrl(profile.github)}" target="_blank" rel="noopener noreferrer">GitHub ↗</a>` : ""}<a href="#home">${t("回到起点", "BACK TO TOP")} ↑</a></div></footer>
    <dialog class="detail-dialog" aria-labelledby="dialog-title"><button class="dialog-close" aria-label="${t("关闭详情", "Close details")}">×</button><div class="dialog-content"></div></dialog>`;

  bindUI();
  revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("is-visible");
          revealObserver?.unobserve(e.target);
        }
      });
    },
    { threshold: 0.08 },
  );
  document
    .querySelectorAll(".reveal")
    .forEach((el) => revealObserver!.observe(el));
  sectionObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting)
          document
            .querySelectorAll(".desktop-nav a")
            .forEach((a) =>
              a.classList.toggle(
                "is-active",
                a.getAttribute("href") === `#${e.target.id}`,
              ),
            );
      });
    },
    { rootMargin: "-15% 0px -60% 0px", threshold: 0 },
  );
  document
    .querySelectorAll("main section")
    .forEach((el) => sectionObserver!.observe(el));

  const fallback = () => {
    if (version !== renderVersion) return;
    const map = document.querySelector<HTMLElement>(".landscape")!;
    map.dataset.state = "fallback";
    map.setAttribute(
      "aria-label",
      t(
        "静态岛屿地图，点击坐标探索作品",
        "Static island map. Select a pin to explore a project.",
      ),
    );
    map.querySelectorAll<HTMLElement>(".map-pin").forEach((pin) => {
      pin.style.left = "";
      pin.style.top = "";
    });
    document.querySelector(".map-status")!.textContent = t(
      "静态地图 · 仍可点击坐标探索",
      "STATIC MAP · EXPLORE VIA THE PINS",
    );
    document.querySelector<HTMLElement>(".drag-hint")!.hidden = true;
    document.querySelector<HTMLButtonElement>(".reset-map")!.disabled = true;
    motion = false;
    syncMotion();
    document.querySelector<HTMLButtonElement>(".motion-toggle")!.disabled =
      true;
  };
  // An explicit lightweight view is also useful on devices with limited graphics.
  if (new URLSearchParams(location.search).get("view") === "static") {
    fallback();
    return;
  }
  import("./scene")
    .then(({ createLandscape }) => {
      if (version !== renderVersion) return;
      const scene = createLandscape(
        document.querySelector<HTMLCanvasElement>(".webgl")!,
        document.querySelector<HTMLElement>(".landscape")!,
        motion,
        fallback,
      );
      destroyScene = scene.destroy;
      sceneController = scene;
      document.querySelector<HTMLElement>(".landscape")!.dataset.state =
        "ready";
      document.querySelector(".map-status")!.textContent = "";
    })
    .catch((error) => {
      console.warn("Landscape unavailable; using illustrated map.", error);
      fallback();
    });
}

function showDialog(content: string) {
  lastFocused = document.activeElement as HTMLElement;
  const dialog = document.querySelector<HTMLDialogElement>("dialog")!;
  dialog.querySelector(".dialog-content")!.innerHTML = content;
  dialog.showModal();
  dialog.scrollTop = 0;
  document.body.classList.add("dialog-open");
}

function bindUI() {
  document.querySelector(".language")!.addEventListener("click", () => {
    const y = window.scrollY;
    locale = locale === "zh" ? "en" : "zh";
    render();
    window.scrollTo({ top: y, behavior: "instant" });
    document
      .querySelector<HTMLButtonElement>(".language")!
      .focus({ preventScroll: true });
  });
  const menu = document.querySelector<HTMLElement>("#mobile-menu")!;
  const menuButton = document.querySelector<HTMLButtonElement>(".menu-toggle")!;
  function closeMenu() {
    menu.hidden = true;
    menuButton.setAttribute("aria-expanded", "false");
    menuButton.setAttribute("aria-label", t("打开菜单", "Open menu"));
  }
  menuButton.addEventListener("click", () => {
    menu.hidden = !menu.hidden;
    menuButton.setAttribute("aria-expanded", String(!menu.hidden));
    menuButton.setAttribute(
      "aria-label",
      menu.hidden ? t("打开菜单", "Open menu") : t("关闭菜单", "Close menu"),
    );
  });
  menu
    .querySelectorAll("a")
    .forEach((a) => a.addEventListener("click", closeMenu));
  menu.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeMenu();
      menuButton.focus();
    }
  });
  document
    .querySelectorAll<HTMLButtonElement>("[data-project]")
    .forEach((button) =>
      button.addEventListener("click", () => {
        const p = projects.find((item) => item.id === button.dataset.project)!;
        showDialog(
          `<div class="dialog-art">${artwork(p.kind, p.title[locale])}</div><div class="dialog-text"><p class="eyebrow">${p.category[locale]} · ${p.year}</p><h2 id="dialog-title">${p.title[locale]}</h2><span class="dialog-badge">${t("概念作品 · 内容示例", "CONCEPT STUDY · SAMPLE CONTENT")}</span><p>${p.body[locale]}</p><ul>${p.details[locale].map((d) => `<li>${d}</li>`).join("")}</ul>${safeUrl(p.url) ? `<a class="text-link" href="${safeUrl(p.url)}" target="_blank" rel="noopener noreferrer">${t("访问项目", "Visit project")} ${arrow}</a>` : ""}</div>`,
        );
      }),
    );
  document
    .querySelectorAll<HTMLButtonElement>("[data-note]")
    .forEach((button) =>
      button.addEventListener("click", () => {
        const n = notes[Number(button.dataset.note)];
        showDialog(
          `<article class="dialog-text note-article"><p class="eyebrow">${n.date} / ${n.tag[locale]}</p><h2 id="dialog-title">${n.title[locale]}</h2><span class="dialog-badge">${t("示例札记", "SAMPLE FIELD NOTE")}</span><p>${n.body[locale]}</p><span class="article-end">✳</span></article>`,
        );
      }),
    );
  document
    .querySelector("[data-contact]")
    ?.addEventListener("click", () =>
      showDialog(
        `<div class="dialog-text contact-dialog"><span class="article-end">✳</span><p class="eyebrow">A NOTE TO A FUTURE FRIEND</p><h2 id="dialog-title">${t("很高兴，遇见你。", "Lovely to meet you.")}</h2><p>${t("这片天地还在生长，联系方式暂未公开。<br>谢谢你的到访，期待下一次相遇。", "This little world is still growing. Contact details have not been published yet.<br>Thank you for wandering by. Until our paths cross again.")}</p></div>`,
      ),
    );
  const dialog = document.querySelector<HTMLDialogElement>("dialog")!;
  document
    .querySelector(".dialog-close")!
    .addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (
        event.clientX < r.left ||
        event.clientX > r.right ||
        event.clientY < r.top ||
        event.clientY > r.bottom
      )
        dialog.close();
    }
  });
  dialog.addEventListener("close", () => {
    document.body.classList.remove("dialog-open");
    lastFocused?.focus({ preventScroll: true });
  });
  document.querySelector(".motion-toggle")!.addEventListener("click", () => {
    motion = !motion;
    syncMotion();
  });
  document
    .querySelector(".reset-map")!
    .addEventListener("click", () => sceneController?.reset());
}

function syncMotion() {
  document.documentElement.dataset.motion = String(motion);
  sceneController?.setMotion(motion);
  const button = document.querySelector<HTMLButtonElement>(".motion-toggle")!;
  button.setAttribute("aria-pressed", String(motion));
  button.innerHTML = `${motion ? "Ⅱ" : "▷"} <span>${t(motion ? "动态" : "静止", motion ? "MOTION ON" : "MOTION OFF")}</span>`;
}
const onReducedMotion = (event: MediaQueryListEvent) => {
  motion = !event.matches;
  syncMotion();
};
reducedMotion.addEventListener("change", onReducedMotion);
render();
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    destroyScene?.();
    revealObserver?.disconnect();
    sectionObserver?.disconnect();
    reducedMotion.removeEventListener("change", onReducedMotion);
  });
