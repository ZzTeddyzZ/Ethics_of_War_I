// Screenshot driver for the Babylon preview harness.
// Usage: CHROMIUM_PATH=/tmp/chromium LD_LIBRARY_PATH=/tmp/al2023x/lib:/tmp node assets/tools/preview/run_previews.mjs <spec.json>
// Spec: { "glb": "/assets/.../x.glb", "outDir": "assets/.../renders", "shots": [ { "name": "side", "view": "side", ... } ] }
// Every screenshot shows the exported GLB loaded through Babylon's glTF loader.
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../..");
const previewDir = path.join(repo, "assets/tools/_out/preview");
const spec = JSON.parse(readFileSync(process.argv[2], "utf8"));
const outDir = path.resolve(repo, spec.outDir);
mkdirSync(outDir, { recursive: true });

const types = { ".html": "text/html", ".js": "application/javascript", ".glb": "model/gltf-binary", ".png": "image/png" };
const server = createServer((req, res) => {
  const urlPath = decodeURIComponent(req.url.split("?")[0]);
  const file = urlPath.startsWith("/preview/")
    ? path.join(previewDir, urlPath.slice("/preview/".length))
    : path.join(repo, urlPath);
  if (!existsSync(file) || !statSync(file).isFile() || !file.startsWith(repo) && !file.startsWith(previewDir)) {
    res.writeHead(404).end();
    return;
  }
  const body = readFileSync(file);
  res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
  res.end(body);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ["--no-sandbox", "--headless=new", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-dev-shm-usage"],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errors.push(m.type() + ": " + m.text()); });
await page.goto(`${base}/preview/index.html`);
await page.waitForFunction(() => window.__previewBoot === true, null, { polling: 100, timeout: 60000 });

const info = await page.evaluate((glb) => window.preview.load(glb), spec.glb);
const log = { load: info, shots: [] };
for (const shot of spec.shots) {
  const { name, ...opts } = shot;
  const view = await page.evaluate((o) => window.preview.setView(o), opts);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.waitForTimeout(150);
  const file = path.join(outDir, `${name}.png`);
  await page.screenshot({ path: file });
  log.shots.push({ name, file: path.relative(repo, file), view });
  console.log("shot", name);
}
log.pageErrors = errors;
const disposed = await page.evaluate(() => window.preview.disposeAll());
log.disposed = disposed;
writeFileSync(path.join(outDir, "preview-log.json"), JSON.stringify(log, null, 2));
console.log(JSON.stringify({ load: info, disposed, pageErrors: errors }));
await browser.close();
server.close();
