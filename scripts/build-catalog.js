// Builds catalog.json (names, aliases, images) from VEXIL's data files. Re-run after adding flags to VEXIL.
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { VEXIL_DIR } = require("../lib/config");

const html = fs.readFileSync(path.join(VEXIL_DIR, "index.html"), "utf8");
const window = {};
vm.createContext(window);
window.window = window;
for (const [, file] of html.matchAll(/<script src="(data\/[^"]+)"/g)) {
  vm.runInContext(fs.readFileSync(path.join(VEXIL_DIR, file), "utf8"), window);
}

const byImage = new Map(); // themed lists repeat flags, so one name + image is one flag
for (const c of window.FLAG_CATEGORIES) {
  for (const f of c.flags) {
    const key = `${f.name}|${f.image}`;
    if (byImage.has(key)) continue;
    byImage.set(key, {
      id: `${c.id}/${f.name}`,
      name: f.name,
      category: c.name,
      aliases: f.aliases || [],
      image: f.image,
    });
  }
}
const flags = [...byImage.values()];
fs.writeFileSync(path.join(__dirname, "..", "catalog.json"), JSON.stringify(flags, null, 1) + "\n");
console.log(`${flags.length} flags`);
