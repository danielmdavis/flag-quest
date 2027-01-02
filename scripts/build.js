// Builds the public site into .vercel/output: static pages, the published flags, and only the images those use.
// Usage: node scripts/build.js, then: vercel deploy --prebuilt --prod
const fs = require("fs");
const path = require("path");
const { ROOT, VEXIL_DIR } = require("../lib/config");
const { load, photoCrop, photoFile } = require("../lib/store");
const { publicView } = require("../lib/quest");
const { statsOf } = require("../lib/sets");

const PLACES = require("../places.json");   // where each place is on the map

const PAGE_FILES = ["index.html", "app.js", "chart.js", "list.js", "map.js", "stats.js", "map.json", "places.json", "theme.js", "styles.css", "quest.css", "quest-favicon.png", "fonts"];

// The live server tells "Flag.svg" from "flag.svg", and é from e + accent. A Mac doesn't, so check names exactly.
function exists(file) {
  return fs.existsSync(file) && fs.readdirSync(path.dirname(file)).includes(path.basename(file));
}

// Every file the site needs, as { "path on the site": "path on this computer" }.
function siteFiles({ entries, countries = [] }) {
  const files = Object.fromEntries(PAGE_FILES.map((f) => [f, path.join(ROOT, f)]));
  const addPhoto = (id, size) => { files[`photos/${id}-${size}.jpg`] = photoFile(id, size); };
  for (const { photo: p } of entries) {
    addPhoto(p.id, "small");
    addPhoto(p.id, "large");
  }
  const addArt = (url) => {
    const at = decodeURIComponent(url).slice(1);
    files[at] = at.startsWith("vexil/") ? path.join(VEXIL_DIR, at.slice("vexil/".length)) : path.join(ROOT, at);
  };
  for (const c of countries) addArt(c.flag);
  for (const e of entries) {
    if (!e.official) {
      addPhoto(e.photo.id, `icon${e.icon}`);
      continue;
    }
    addArt(e.official);
  }
  return files;
}

// Places the map can't show yet.
const unmapped = ({ entries }) => [...new Set(entries.map((e) => e.photo.place))].filter((p) => p && !PLACES[p]);

function build(out = path.join(ROOT, ".vercel", "output")) {
  const { entries } = publicView(load().photos);
  const view = { entries, ...statsOf(entries) };
  for (const { photo: p } of view.entries) Object.assign(p, photoCrop(p.id));
  const lost = unmapped(view);
  if (lost.length) throw new Error(`Add to places.json, then run scripts/build-map.mjs: ${lost.join("; ")}`);
  const files = siteFiles(view);
  const missing = Object.entries(files).filter(([, from]) => !exists(from)).map(([to]) => to);
  if (missing.length) throw new Error(`Missing files:\n${missing.join("\n")}`);

  const site = path.join(out, "static");
  fs.rmSync(out, { recursive: true, force: true });
  for (const [to, from] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(site, to)), { recursive: true });
    fs.cpSync(from, path.join(site, to), { recursive: true });
  }
  fs.writeFileSync(path.join(site, "quest.json"), JSON.stringify(view));
  fs.writeFileSync(path.join(out, "config.json"), JSON.stringify({
    version: 3,
    routes: [
      { src: "/.*", headers: { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin" }, continue: true },
      { src: "/(photos|vexil|art|fonts)/.*", headers: { "Cache-Control": "public, max-age=86400" }, continue: true },
      { handle: "filesystem" },
    ],
  }, null, 1));
  return { flags: view.entries.length, files: Object.keys(files).length };
}

module.exports = { build, siteFiles, unmapped };
if (require.main === module) console.log(build());
