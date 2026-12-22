import fs from "node:fs";
const base = new URL("../", import.meta.url);
const read = (path) => JSON.parse(fs.readFileSync(new URL(path, base), "utf8"));
const catalog = read("projects/catalog.json");
const servers = read("projects/servers.json");
const esc = (text) =>
  String(text).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const link = (url) =>
  `href="${esc(url)}" target="_blank" rel="noopener noreferrer"`;
const relayMark = `<svg class="quiet-glyph" viewBox="0 0 32 32" fill="none" aria-hidden="true"><circle cx="16" cy="16" r="11" stroke="currentColor" stroke-width=".9" stroke-dasharray="2.5 2.5" opacity=".6"/><path d="M16 7.5 23.5 16 16 24.5 8.5 16Z" stroke="currentColor" stroke-width="1"/><circle cx="16" cy="16" r="2" fill="currentColor"/></svg>`;

let sequence = 0;
const card = (p) => {
  const shot = p.snapshot;
  if (shot && !fs.existsSync(new URL(`public${shot.src}`, base)))
    throw new Error(`Missing snapshot: ${p.id}`);
  const category = p.category || "utility";
  return `<article class="project-card project-compact" id="project-${esc(p.id)}" data-project="${esc(p.id)}" data-category="${esc(category)}">
    <div class="project-copy">
      <span class="project-number" aria-hidden="true">${String(++sequence).padStart(2, "0")}</span>
      <div class="project-kind">${esc(p.kind)}</div>
      <h3><a ${link(p.url)}>${esc(p.name)}<span aria-hidden="true">↗</span></a></h3>
      <p class="project-description">${esc(p.description)}</p>
      <div class="tags">${p.tags.map((t) => `<span>${esc(t)}</span>`).join("")}</div>
      <a class="project-open" ${link(p.url)}>直达入口 <span aria-hidden="true">↗</span></a>
      <p class="project-address">${esc(p.address)}</p>
    </div>
    <div class="preview" ${shot ? 'data-preview-mode="snapshot"' : `data-preview-url="${esc(p.url)}" data-preview-title="${esc(p.name)}的实时预览"`}>
      <div class="preview-bar"><span class="window-dots" aria-hidden="true"><i></i><i></i><i></i></span><span>${esc(p.previewLabel)}</span><span class="live-label">${shot ? "SNAPSHOT" : "LIVE HTTPS"}</span></div>
      <div class="preview-stage${shot ? " snapshot-stage" : ""}">
        ${shot ? `<img class="preview-image" src="${esc(shot.src)}" alt="${esc(p.name)} · ${esc(shot.label)}" width="${shot.width}" height="${shot.height}" loading="lazy" decoding="async" />` : `<div class="preview-placeholder"><span class="preview-symbol" aria-hidden="true">↗</span><p class="preview-message" role="status">实时窗口按需载入</p><p class="preview-detail">上方与下方直达链接可随时访问。</p><button class="preview-retry" type="button" hidden>重新载入</button></div><div class="preview-viewport" inert></div>`}
        <a class="preview-visit" ${link(p.url)} aria-label="在新窗口打开${esc(p.name)}项目"></a>
      </div>
      <div class="preview-footer"><p class="preview-status" role="status">${shot ? `${esc(shot.label)} · <time datetime="${shot.date}">${shot.date.replaceAll("-", ".")}</time>` : "进入视口时加载并驻留"}</p><div class="preview-actions">${shot ? "" : `<button class="preview-load" type="button" hidden>载入预览</button>`}<a ${link(p.url)}>新窗口打开 <span aria-hidden="true">↗</span></a></div></div>
      <p class="preview-note">${shot ? "静态快照仅供速览，点击画面即可前往在线服务。" : "会话期间驻留缓存，不随滚动重建；需更新画面可点击手动刷新。"}</p>
    </div>
  </article>`;
};
const items = (s) => catalog.filter((p) => p.server === s.id);
for (const p of catalog)
  if (!servers.some((s) => s.id === p.server))
    throw new Error(`Unknown server: ${p.id}`);

const counts = {
  all: catalog.length,
  ai: catalog.filter((p) => p.category === "ai").length,
  network: catalog.filter((p) => p.category === "network").length,
  utility: catalog.filter((p) => p.category === "utility").length,
};
const filterBar = `<div class="filter-bar" role="toolbar" aria-label="按类别筛选服务" hidden>
  <button type="button" class="filter-chip is-active" data-filter="all" aria-pressed="true">全部服务 <span>${counts.all}</span></button>
  <button type="button" class="filter-chip" data-filter="ai" aria-pressed="false">AI 与模型网关 <span>${counts.ai}</span></button>
  <button type="button" class="filter-chip" data-filter="network" aria-pressed="false">网络与监控面板 <span>${counts.network}</span></button>
  <button type="button" class="filter-chip" data-filter="utility" aria-pressed="false">文件、邮局与日常 <span>${counts.utility}</span></button>
</div>`;

const directory = `<aside class="directory"><nav aria-label="服务器目录"><p class="eyebrow">NODE DIRECTORY</p><h2>机器目录<span>按所在节点归档</span></h2><ol class="directory-line">${servers.map((s, i) => `<li><a href="#server-${s.id}" data-server-link="${s.id}" ${i === 0 ? 'aria-current="location"' : ""}><span class="directory-number">${String(i + 1).padStart(2, "0")}</span><span class="directory-name">${esc(s.name)}<small>${esc(s.address)}</small></span><span class="directory-count">${items(s).length || "—"}</span></a></li>`).join("")}</ol><a class="directory-top" href="#projects">回到顶部 ↑</a><p class="directory-caption">五台自用机器与边缘节点，<br />整理平时常开的入口。</p></nav></aside>`;
const groups = servers
  .map(
    (s, i) =>
      `<section class="server-group" id="server-${s.id}" data-server="${s.id}" aria-labelledby="title-${s.id}"><header class="server-heading"><span class="server-stop" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span><div><p class="eyebrow">${esc(s.label)} / ${String(items(s).length).padStart(2, "0")} SERVICES</p><h2 id="title-${s.id}">${esc(s.name)}<span>${esc(s.address)}</span></h2><p class="server-description">${esc(s.description)}</p></div></header>${items(s).length ? `<div class="compact-grid">${items(s).map(card).join("\n")}</div>` : `<div class="quiet-station">${relayMark}<p>专线与底层转发节点</p><small>该主机仅监听内网管理端口与底层链路，未对外开放 Web 界面。</small></div>`}</section>`,
  )
  .join("\n");
const sections = `${filterBar}\n<div class="project-atlas">${directory}<div class="server-sections">${groups}</div></div>`;
const target = new URL("projects/index.html", base);
let html = fs.readFileSync(target, "utf8");
html = html
  .replace(
    /<!-- PROJECTS:START -->[\s\S]*?<!-- PROJECTS:END -->/,
    `<!-- PROJECTS:START -->\n${sections}\n<!-- PROJECTS:END -->`,
  )
  .replace(
    /(?:A SMALL COLLECTION|INFRASTRUCTURE &amp; WORKS) \/ \d+/g,
    `INFRASTRUCTURE &amp; WORKS / ${String(catalog.length).padStart(2, "0")}`,
  )
  .replace(/M \/ \d+/g, `M / ${String(catalog.length).padStart(2, "0")}`);
fs.writeFileSync(target, html);
console.log(
  `Generated ${catalog.length} projects in ${servers.length} server groups; ${catalog.filter((p) => p.snapshot).length} local snapshots.`,
);
