// Local server: static pages, api/ handlers, VEXIL's flag images, and a daily sync.
// Usage: node scripts/serve.js [port]   (default 5318)
const http = require("http");
const fs = require("fs");
const path = require("path");
const { ROOT, VEXIL_DIR } = require("../lib/config");
const { syncAlbum } = require("../lib/sync");
const { load } = require("../lib/store");

const PORT = Number(process.argv[2]) || 5318;
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif",
  ".webp": "image/webp", ".woff": "font/woff", ".woff2": "font/woff2",
};
const PAGES = { "/": "index.html" };
const ASSET = /^\/(?:[\w-]+\.(?:css|png)|(?:app|chart|list|map|stats|theme)\.js|(?:map|places)\.json|fonts\/[\w.-]+|art\/[\w-]+\.(?:svg|png|jpg))$/;

function fileFor(url) {
  if (PAGES[url]) return path.join(ROOT, PAGES[url]);
  if (ASSET.test(url)) return path.join(ROOT, url);
  if (url.startsWith("/vexil/images/")) {
    const images = path.join(VEXIL_DIR, "images");
    const file = path.join(VEXIL_DIR, url.slice("/vexil/".length));
    return file.startsWith(images + path.sep) ? file : null;
  }
  return null;
}

http.createServer(async (req, res) => {
  try {
    const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
    // The published site is plain files; here the same addresses are answered live.
    const photo = url.match(/^\/photos\/([\w-]+)-(\w+)\.jpg$/);
    if (photo) req.url = `/api/photo?id=${photo[1]}&size=${photo[2]}`;
    if (photo || url === "/quest.json") return await require(`../api/${photo ? "photo" : "quest"}`)(req, res);
    if (/^\/api\/[a-z]+$/.test(url) && fs.existsSync(path.join(ROOT, `${url}.js`))) {
      return await require(path.join(ROOT, `${url}.js`))(req, res);
    }
    const file = fileFor(url);
    if (!file || !fs.existsSync(file)) return res.writeHead(404).end("Not found");
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file).toLowerCase()], "Cache-Control": "no-cache" });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    console.error(req.url, e);
    if (!res.headersSent) res.writeHead(e instanceof URIError ? 400 : 500);
    res.end();
  }
}).listen(PORT, "127.0.0.1", () => console.log(`Flag Quest: http://localhost:${PORT}`));

let tried = 0;
function daily() {
  const day = 864e5;
  if (Date.now() - load().lastSync < day || Date.now() - tried < day / 24) return;
  tried = Date.now();
  syncAlbum().then((r) => console.log("synced", r), (e) => console.error("sync failed:", e.message));
}
daily();
setInterval(daily, 10 * 60 * 1000);
