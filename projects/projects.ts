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
      "实时预览将独立载入",
      "项目链接已经可以访问。",
      "按需加载 · 不影响导航",
    ],
    loading: [
      "正在连接项目…",
      "可以先点击「打开项目」直接访问。",
      "预览连接中 · 导航可用",
    ],
    requested: ["", "", "窗口已保留 · 手动刷新更新"],
    paused: [
      "预览等待载入",
      "点击「载入预览」后保留窗口，项目链接始终可用。",
      "手动载入 · 直达链接可用",
    ],
    unavailable: [
      "预览暂未就绪",
      "原站响应较慢或限制了嵌入，可以重试或直接访问。",
      "预览暂不可用 · 链接可用",
    ],
    blocked: ["请在新窗口查看", "", "当前页面无法内嵌此项目"],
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
    // Cross-origin content cannot be inspected. A load event is not proof of embedding permission.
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

// No remote frame exists before the independent navigation document has finished loading and painted.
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
  // Hidden tabs and offscreen cards keep the same DOM nodes and embedded documents.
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
  // Browser back/forward cache owns the frozen page; do not force a reload on return.
  if (!event.persisted) cleanup();
}
window.addEventListener("pagehide", pagehide);
window.addEventListener("pageshow", restore);
const directoryLinks = [
  ...document.querySelectorAll<HTMLAnchorElement>("[data-server-link]"),
];
const groups = [...document.querySelectorAll<HTMLElement>("[data-server]")];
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
