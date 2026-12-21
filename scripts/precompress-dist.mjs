import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const DIST_DIR = new URL("../dist", import.meta.url);
const COMPRESS_EXTS = new Set([".js", ".css", ".html", ".svg", ".json", ".glb"]);

function walk(dirPath) {
  const out = [];
  for (const ent of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, ent.name);
    if (ent.isDirectory()) out.push(...walk(full));
    else if (ent.isFile()) out.push(full);
  }
  return out;
}

const distPath = fs.realpathSync(DIST_DIR);
let rawTotal = 0;
let gzTotal = 0;
let count = 0;

for (const file of walk(distPath)) {
  const ext = path.extname(file).toLowerCase();
  if (!COMPRESS_EXTS.has(ext)) continue;
  const buf = fs.readFileSync(file);
  if (buf.length < 1024) continue;
  const gz = zlib.gzipSync(buf, { level: 9 });
  if (gz.length < buf.length * 0.94) {
    fs.writeFileSync(`${file}.gz`, gz);
    rawTotal += buf.length;
    gzTotal += gz.length;
    count++;
    if (ext === ".glb" || buf.length > 200 * 1024) {
      const rel = path.relative(distPath, file).replace(/\\/g, "/");
      console.log(
        `  [gzip-9] ${rel}: ${(buf.length / 1024).toFixed(1)} KB -> ${(gz.length / 1024).toFixed(1)} KB (-${(
          (1 - gz.length / buf.length) *
          100
        ).toFixed(1)}%)`,
      );
    }
  }
}

console.log(
  `Precompressed ${count} static assets: ${(rawTotal / 1024).toFixed(1)} KB -> ${(gzTotal / 1024).toFixed(1)} KB`,
);
