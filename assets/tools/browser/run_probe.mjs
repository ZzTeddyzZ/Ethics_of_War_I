// Serves assets/tools/_out/browser and runs the GLB probe in headless Chromium (software WebGL).
// Usage: CHROMIUM_PATH=/path/to/chromium node assets/tools/browser/run_probe.mjs
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../_out/browser");
const types = { ".html": "text/html", ".js": "application/javascript", ".glb": "model/gltf-binary" };
const server = createServer((req, res) => {
  const name = req.url.split("?")[0].replace(/^\/+/, "") || "index.html";
  const file = path.join(root, name);
  if (!file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404).end();
    return;
  }
  const body = readFileSync(file);
  res.writeHead(200, { "Content-Type": types[path.extname(file)] || "application/octet-stream" });
  res.end(body);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const url = `http://127.0.0.1:${server.address().port}/index.html`;

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ["--no-sandbox", "--headless=new", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--disable-dev-shm-usage"],
});
const page = await browser.newPage({ viewport: { width: 640, height: 480 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
await page.goto(url);
const info = await page.evaluate(() => window.runGlbProbe("probe.glb"));
await page.screenshot({ path: path.join(root, "glb_probe.png") });
console.log(JSON.stringify({ info, pageErrors: errors }));
await browser.close();
server.close();
