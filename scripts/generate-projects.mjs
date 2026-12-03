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
let sequence = 0;
const card = (p) => {
  const shot = p.snapshot;
  if (shot && !fs.existsSync(new URL(`public${shot.src}`, base)))
    throw new Error(`Missing snapshot: ${p.id}`);
  return `<article class="project-card project-compact" id="project-${esc(p.id)}" data-project="${esc(p.id)}">
    <div class="project-copy">
      <span class="project-number" aria-hidden="true">${String(++sequence).padStart(2, "0")}</span>
      <div class="project-kind">${esc(p.kind)}</div>
      <h3><a ${link(p.url)}>${esc(p.name)}<span aria-hidden="true">↗</span></a></h3>
      <p class="project-description">${esc(p.description)}</p>
      <div class="tags">${p.tags.map((t) => `<span>${esc(t)}</span>`).join("")}</div>
      <a class="project-open" ${link(p.url)}>打开项目 <span aria-hidden="true">↗</span></a>
      <p class="project-address">${esc(p.address)}</p>
    </div>
    <div class="preview" ${shot ? 'data-preview-mode="snapshot"' : `data-preview-url="${esc(p.url)}" data-preview-title="${esc(p.name)}的实时预览"`}>
      <div class="preview-bar"><span class="window-dots" aria-hidden="true"><i></i><i></i><i></i></span><span>${esc(p.previewLabel)}</span><span class="live-label">${shot ? "CAPTURED VIEW" : "LIVE VIEW"}</span></div>
      <div class="preview-stage${shot ? " snapshot-stage" : ""}">
        ${shot ? `<img class="preview-image" src="${esc(shot.src)}" alt="${esc(p.name)} · ${esc(shot.label)}" width="${shot.width}" height="${shot.height}" loading="lazy" decoding="async" />` : `<div class="preview-placeholder"><span class="preview-symbol" aria-hidden="true">↗</span><p class="preview-message" role="status">实时预览将独立载入</p><p class="preview-detail">项目链接已经可以访问。</p><button class="preview-retry" type="button" hidden>重新载入</button></div><div class="preview-viewport" inert></div>`}
        <a class="preview-visit" ${link(p.url)} aria-label="在新窗口打开${esc(p.name)}项目"></a>
      </div>
      <div class="preview-footer"><p class="preview-status" role="status">${shot ? `${esc(shot.label)} · <time datetime="${shot.date}">${shot.date.replaceAll("-", ".")}</time>` : "首次可见时加载"}</p><div class="preview-actions">${shot ? "" : `<button class="preview-load" type="button" hidden>载入预览</button>`}<a ${link(p.url)}>新窗口 <span aria-hidden="true">↗</span></a></div></div>
      <p class="preview-note">${shot ? "已留存的页面一瞥，点击前往当前页面。" : "载入后保留窗口；需要最新画面时，可手动刷新。"}</p>
    </div>
  </article>`;
};
const items = (s) => catalog.filter((p) => p.server === s.id);
for (const p of catalog)
  if (!servers.some((s) => s.id === p.server))
    throw new Error(`Unknown server: ${p.id}`);
const directory = `<aside class="directory"><nav aria-label="服务器目录"><p class="eyebrow">FIELD INDEX</p><h2>沿线目录<span>按服务器寻访</span></h2><ol class="directory-line">${servers.map((s, i) => `<li><a href="#server-${s.id}" data-server-link="${s.id}" ${i === 0 ? 'aria-current="location"' : ""}><span class="directory-number">${String(i + 1).padStart(2, "0")}</span><span class="directory-name">${esc(s.name)}<small>${esc(s.address)}</small></span><span class="directory-count">${items(s).length || "—"}</span></a></li>`).join("")}</ol><a class="directory-top" href="#projects">回到页首 ↑</a><p class="directory-caption">分散在云端，<br />沿着一条线，慢慢展开。</p></nav></aside>`;
const groups = servers
  .map(
    (s, i) =>
      `<section class="server-group" id="server-${s.id}" data-server="${s.id}" aria-labelledby="title-${s.id}"><header class="server-heading"><span class="server-stop" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span><div><p class="eyebrow">${esc(s.label)} / ${String(items(s).length).padStart(2, "0")} PROJECTS</p><h2 id="title-${s.id}">${esc(s.name)}<span>${esc(s.address)}</span></h2><p class="server-description">${esc(s.description)}</p></div></header>${items(s).length ? `<div class="compact-grid">${items(s).map(card).join("\n")}</div>` : `<div class="quiet-station"><span aria-hidden="true">✳</span><p>暂无公开网页</p><small>下一件作品，在路上。</small></div>`}</section>`,
  )
  .join("\n");
const sections = `<div class="project-atlas">${directory}<div class="server-sections">${groups}</div></div>`;
const target = new URL("projects/index.html", base);
let html = fs.readFileSync(target, "utf8");
html = html
  .replace(
    /<!-- PROJECTS:START -->[\s\S]*?<!-- PROJECTS:END -->/,
    `<!-- PROJECTS:START -->\n${sections}\n<!-- PROJECTS:END -->`,
  )
  .replace(
    /A SMALL COLLECTION \/ \d+/g,
    `A SMALL COLLECTION / ${String(catalog.length).padStart(2, "0")}`,
  )
  .replace(/M \/ \d+/g, `M / ${String(catalog.length).padStart(2, "0")}`);
fs.writeFileSync(target, html);
console.log(
  `Generated ${catalog.length} projects in ${servers.length} server groups; ${catalog.filter((p) => p.snapshot).length} local snapshots.`,
);
