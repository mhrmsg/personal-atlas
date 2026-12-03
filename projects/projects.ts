import { previewBlockReason } from "./preview-policy";

type State =
  "queued" | "loading" | "requested" | "paused" | "unavailable" | "blocked";
interface Preview {
  root: HTMLElement;
  viewport: HTMLElement;
  message: HTMLElement;
  detail: HTMLElement;
  status: HTMLElement;
  load: HTMLButtonElement;
  retry: HTMLButtonElement;
  url: string;
  state: State;
  visible: boolean;
  frame?: HTMLIFrameElement;
  timeout?: number;
}

const disabled = new URLSearchParams(location.search).get("previews") === "off";
const saveData = (
  navigator as Navigator & { connection?: { saveData?: boolean } }
).connection?.saveData;
let ready = false;
let stopped = false;
const pending = new Set<number>();
const query = <T extends HTMLElement>(root: HTMLElement, selector: string) =>
  root.querySelector<T>(selector)!;
const previews: Preview[] = [
  ...document.querySelectorAll<HTMLElement>("[data-preview-url]"),
].map((root) => ({
  root,
  viewport: query(root, ".preview-viewport"),
  message: query(root, ".preview-message"),
  detail: query(root, ".preview-detail"),
  status: query(root, ".preview-status"),
  load: query(root, ".preview-load"),
  retry: query(root, ".preview-retry"),
  url: root.dataset.previewUrl!,
  state: disabled || saveData ? "paused" : "queued",
  visible: false,
}));

function setState(preview: Preview, state: State, detail?: string) {
  preview.state = state;
  preview.root.dataset.state = state;
  const labels: Record<State, [string, string, string]> = {
    queued: [
      "实时窗口按需载入",
      "上方与下方直达链接可随时访问。",
      "按需加载 · 不阻塞导航",
    ],
    loading: [
      "正在连接远端页面…",
      "可随时点击「直达入口」在新窗口打开。",
      "连接中 · 直达链接可用",
    ],
    requested: ["", "", "窗口已驻留 · 可手动刷新"],
    paused: [
      "预览等待手动开启",
      "点击「载入预览」后驻留窗口，直达链接始终可用。",
      "省流待命 · 直达链接可用",
    ],
    unavailable: [
      "内嵌画面暂未就绪",
      "远端响应超时或策略限制内嵌，可重试或直接新窗口打开。",
      "暂未内嵌 · 直达链接可用",
    ],
    blocked: ["请从新窗口直接访问", "", "当前协议限制内嵌预览"],
  };
  const label = labels[state];
  preview.message.textContent = label[0];
  preview.detail.textContent = detail ?? label[1];
  preview.status.textContent = label[2];
  preview.load.hidden = state === "blocked" || state === "loading";
  preview.load.textContent = state === "requested" ? "手动刷新" : "载入预览";
  preview.retry.hidden = state !== "unavailable";
}

function release(preview: Preview) {
  clearTimeout(preview.timeout);
  preview.frame?.remove();
  preview.frame = undefined;
}

function resize(preview: Preview) {
  if (preview.frame)
    preview.frame.style.transform = `scale(${preview.viewport.clientWidth / 1200})`;
}

function load(preview: Preview, refresh = false) {
  if (stopped || document.hidden) return;
  // A retained frame is the cache for this visit; only an explicit refresh replaces it.
  if (preview.frame && !refresh) return;
  const reason = previewBlockReason(location.protocol, preview.url);
  release(preview);
  if (reason) {
    setState(preview, "blocked", reason);
    return;
  }
  setState(preview, "loading");
  const frame = document.createElement("iframe");
  frame.title = preview.root.dataset.previewTitle!;
  frame.tabIndex = -1;
  frame.setAttribute("aria-hidden", "true");
  // A display-only window: no forms, popups, downloads or top-level navigation.
  frame.setAttribute("sandbox", "allow-scripts allow-same-origin");
  frame.referrerPolicy = "no-referrer";
  frame.loading = "lazy";
  frame.allow =
    "camera 'none'; microphone 'none'; geolocation 'none'; payment 'none'";
  frame.addEventListener("load", () => {
    if (preview.frame !== frame) return;
    clearTimeout(preview.timeout);
    setState(preview, "requested");
  });
  frame.addEventListener("error", () => {
    if (preview.frame !== frame) return;
    release(preview);
    setState(preview, "unavailable");
  });
  preview.frame = frame;
  frame.src = preview.url;
  preview.viewport.append(frame);
  resize(preview);
  preview.timeout = window.setTimeout(() => {
    if (preview.frame !== frame || preview.state !== "loading") return;
    release(preview);
    setState(preview, "unavailable");
  }, 16000);
}

function schedule(preview: Preview) {
  if (
    !ready ||
    !preview.visible ||
    preview.state !== "queued" ||
    document.hidden ||
    stopped
  )
    return;
  const timer = window.setTimeout(() => {
    pending.delete(timer);
    if (preview.visible && preview.state === "queued") load(preview);
  }, 180);
  pending.add(timer);
}

previews.forEach((preview) => {
  const reason = previewBlockReason(location.protocol, preview.url);
  setState(preview, reason ? "blocked" : preview.state, reason ?? undefined);
  preview.load.addEventListener("click", () => load(preview, true));
  preview.retry.addEventListener("click", () => load(preview, true));
});

const observer =
  "IntersectionObserver" in window
    ? new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            const preview = previews.find((p) => p.root === entry.target)!;
            preview.visible = entry.isIntersecting;
            if (preview.visible) schedule(preview);
          });
        },
        { rootMargin: "0px", threshold: 0.1 },
      )
    : undefined;
previews.forEach((preview) => {
  if (observer) observer.observe(preview.root);
  else preview.visible = true;
});

const sizeObserver =
  "ResizeObserver" in window
    ? new ResizeObserver(() => previews.forEach(resize))
    : undefined;
previews.forEach((preview) => sizeObserver?.observe(preview.viewport));
const resizeAll = () => previews.forEach(resize);
if (!sizeObserver) window.addEventListener("resize", resizeAll);

// Progressive category filter bar (safe under minimal VM tests using querySelectorAll)
const filterBar = [...document.querySelectorAll<HTMLElement>(".filter-bar")][0];
const filterButtons = [
  ...document.querySelectorAll<HTMLButtonElement>("[data-filter]"),
];
const allCards = [
  ...document.querySelectorAll<HTMLElement>("[data-project]"),
];
const groups = [...document.querySelectorAll<HTMLElement>("[data-server]")];
const directoryLinks = [
  ...document.querySelectorAll<HTMLAnchorElement>("[data-server-link]"),
];

if (filterBar && filterButtons.length > 0) {
  filterBar.hidden = false;
  filterButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const cat = btn.dataset.filter || "all";
      filterButtons.forEach((b) => {
        const active = b === btn;
        b.classList.toggle("is-active", active);
        b.setAttribute("aria-pressed", String(active));
      });
      allCards.forEach((card) => {
        card.hidden = cat !== "all" && card.dataset.category !== cat;
      });
      groups.forEach((group) => {
        const groupCards = [
          ...group.querySelectorAll<HTMLElement>("[data-project]"),
        ];
        const visibleCount = groupCards.filter((c) => !c.hidden).length;
        group.hidden = cat !== "all" && visibleCount === 0;
        const link = directoryLinks.find(
          (l) => l.dataset.serverLink === group.dataset.server,
        );
        const countEl = link?.querySelector<HTMLElement>(".directory-count");
        if (countEl) {
          countEl.textContent =
            cat === "all"
              ? groupCards.length
                ? String(groupCards.length)
                : "—"
              : visibleCount
                ? String(visibleCount)
                : "0";
        }
      });
    });
  });
}

function afterPageLoad() {
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (stopped) return;
      ready = true;
      previews.forEach(schedule);
    }),
  );
}
if (document.readyState === "complete") afterPageLoad();
else window.addEventListener("load", afterPageLoad, { once: true });

function visibility() {
  if (!document.hidden) previews.forEach(schedule);
}
document.addEventListener("visibilitychange", visibility);
function cleanup() {
  stopped = true;
  pending.forEach(clearTimeout);
  previews.forEach(release);
  observer?.disconnect();
  sizeObserver?.disconnect();
  document.removeEventListener("visibilitychange", visibility);
  window.removeEventListener("resize", resizeAll);
  window.removeEventListener("load", afterPageLoad);
  directoryObserver?.disconnect();
  window.removeEventListener("pagehide", pagehide);
  window.removeEventListener("pageshow", restore);
}
function restore(event: PageTransitionEvent) {
  if (event.persisted) previews.forEach(schedule);
}
function pagehide(event: PageTransitionEvent) {
  if (!event.persisted) cleanup();
}
window.addEventListener("pagehide", pagehide);
window.addEventListener("pageshow", restore);

const directoryObserver =
  "IntersectionObserver" in window
    ? new IntersectionObserver(
        (entries) => {
          for (const entry of entries)
            if (entry.isIntersecting) {
              const id = (entry.target as HTMLElement).dataset.server;
              directoryLinks.forEach((link) => {
                if (link.dataset.serverLink === id)
                  link.setAttribute("aria-current", "location");
                else link.removeAttribute("aria-current");
              });
            }
        },
        { rootMargin: "-12% 0px -68% 0px", threshold: 0 },
      )
    : undefined;
groups.forEach((group) => directoryObserver?.observe(group));
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    cleanup();
    window.removeEventListener("pageshow", restore);
  });
