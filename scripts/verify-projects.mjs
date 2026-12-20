import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const root = new URL("../", import.meta.url);
const read = (file) => fs.readFileSync(new URL(file, root), "utf8");
const policy = ts.transpileModule(read("projects/preview-policy.ts"), {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const { previewBlockReason } = await import(
  `data:text/javascript;base64,${Buffer.from(policy).toString("base64")}`
);
assert.equal(previewBlockReason("https:", "https://sub.mhrmsg.com/"), null);
assert.equal(
  previewBlockReason("http:", "http://179.255.146.69:8317/management.html"),
  null,
);
assert.match(
  previewBlockReason("https:", "http://179.255.146.69:8317/management.html"),
  /HTTP/,
);
assert.ok(previewBlockReason("https:", "javascript:alert(1)"));
assert.ok(previewBlockReason("https:", "invalid-address"));

// These checks target the shipped documents, where a bundler regression could
// accidentally make the escape route depend on the main application again.
const home = read("dist/index.html");
assert.match(
  home,
  /<a\b[^>]*id="project-entry"[^>]*href="\.\/projects\/"[^>]*>[\s\S]*?<\/a\s*>\s*<div id="app"><\/div>/,
);
assert.match(home, /<style>[\s\S]*?#project-entry/);
for (const link of home.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*>/g)) {
  assert.match(
    link[0],
    /media="print"/,
    "Main CSS must not block the independent entry",
  );
  assert.match(link[0], /onload=/, "Main CSS still applies after loading");
}
assert.ok(
  !/<script(?![^>]*type="module")[^>]+src=/.test(home),
  "No blocking classic script before the entry",
);

const projects = read("dist/projects/index.html");
assert.ok(
  !/<iframe\b/i.test(projects),
  "No remote iframe may delay the document's initial load",
);
const catalog = JSON.parse(read("projects/catalog.json"));
for (const { url } of catalog) {
  assert.ok(
    projects.includes(`href="${url}"`),
    "Project destinations exist without JavaScript",
  );
}

const servers = JSON.parse(read("projects/servers.json"));
assert.equal(servers[0].id, "42");
let priorPosition = -1;
for (const server of servers) {
  const position = projects.indexOf(`id="server-${server.id}"`);
  assert.ok(
    position > priorPosition,
    "Server sections follow the directory order",
  );
  priorPosition = position;
  assert.ok(projects.includes(`href="#server-${server.id}"`));
}
assert.equal((projects.match(/data-project=/g) || []).length, catalog.length);
for (const project of catalog) {
  if (project.url.startsWith("http:")) {
    assert.ok(
      project.snapshot,
      "HTTP projects have a locally captured preview",
    );
    assert.ok(!projects.includes(`data-preview-url="${project.url}"`));
    assert.ok(
      fs.statSync(new URL(`dist${project.snapshot.src}`, root)).size > 1000,
    );
    const shippedSource = path.posix.relative("projects", project.snapshot.src.slice(1));
    assert.ok(projects.includes(`src="${shippedSource}"`));
  }
}
assert.equal((projects.match(/data-preview-url=/g) || []).length, 4);

const visited = new Set();
function inspectAsset(relative) {
  const normalized = path.posix.normalize(relative);
  if (visited.has(normalized)) return;
  visited.add(normalized);
  assert.ok(
    !/(?:three|scene|main|wilderness)-[^/]+\.(?:js|css)$/.test(normalized),
    "Projects must not import the 3D app",
  );
  const source = read(`dist/${normalized}`);
  if (normalized.endsWith(".css")) {
    assert.ok(
      !/@font-face|@import/.test(source),
      "Navigation has no external font dependency",
    );
    return;
  }
  for (const imported of source.matchAll(
    /(?:from\s*|import\s*|import\s*\()\s*["'](\.\.?\/[^"']+\.js)["']/g,
  )) {
    inspectAsset(path.posix.join(path.posix.dirname(normalized), imported[1]));
  }
}
for (const resource of projects.matchAll(
  /(?:src|href)="(\.\.\/assets\/[^"?#]+\.(?:js|css))"/g,
)) {
  inspectAsset(path.posix.join("projects", resource[1]));
}
assert.ok(visited.size >= 2, "Both navigation JS and CSS must be checked");
console.log(
  "PASS: independent HTML entry, nonblocking home CSS, static project links, isolated bundles, deferred frames and mixed-content policy",
);
