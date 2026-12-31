// Quest state in data/quest.json, photo copies in data/photos/.
const fs = require("fs");
const path = require("path");
const { DATA_DIR } = require("./config");

const FILE = path.join(DATA_DIR, "quest.json");
const PHOTOS = path.join(DATA_DIR, "photos");
const SIZES = { small: "=w600-h600", large: "=w1600-h1600" };

function load() {
  if (!fs.existsSync(FILE)) return { lastSync: 0, photos: {} };
  return JSON.parse(fs.readFileSync(FILE, "utf8"));
}

// Read, change, write in one go, so a save during a sync isn't lost. fn must not be async.
function update(fn) {
  const state = load();
  const result = fn(state);
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(`${FILE}.tmp`, JSON.stringify(state, null, 1));
  fs.renameSync(`${FILE}.tmp`, FILE);
  return result;
}

const photoFile = (id, size) => path.join(PHOTOS, `${id}-${size}.jpg`);

async function savePhoto(photo) {
  fs.mkdirSync(PHOTOS, { recursive: true });
  for (const [size, suffix] of Object.entries(SIZES)) {
    const file = photoFile(photo.id, size);
    if (fs.existsSync(file)) continue;
    const res = await fetch(photo.url + suffix);
    if (!res.ok || !/^image\//.test(res.headers.get("content-type") || "")) {
      throw new Error(`photo download answered ${res.status}`);
    }
    fs.writeFileSync(`${file}.tmp`, Buffer.from(await res.arrayBuffer()));
    fs.renameSync(`${file}.tmp`, file);
  }
}

const hasPhoto = (id) => Object.keys(SIZES).every((s) => fs.existsSync(photoFile(id, s)));

// Width over height of our copy of a photo, read from the JPEG's own header.
const shapes = new Map();
function photoShape(id) {
  if (shapes.has(id)) return shapes.get(id);
  const file = photoFile(id, "small");
  if (!fs.existsSync(file)) return 0.75;
  const b = fs.readFileSync(file);
  for (let at = 2; at + 9 < b.length && b[at] === 0xff; at += 2 + b.readUInt16BE(at + 2)) {
    const kind = b[at + 1];
    if (kind >= 0xc0 && kind <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(kind)) {
      shapes.set(id, b.readUInt16BE(at + 7) / b.readUInt16BE(at + 5));
      return shapes.get(id);
    }
  }
  return 0.75;
}

// How a photo is trimmed for cards: the shape shown, and which part (as a CSS object-position).
// data/crops.json says which stretch of a long photo holds Daniel and the flag: { "<photo id>": [start, end] }, in tenths
// of its long side. Long photos without one get an even trim.
function photoCrop(id) {
  const full = photoShape(id);
  const file = path.join(DATA_DIR, "crops.json");
  return cropFor(full, fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8"))[id] : null);
}

function cropFor(full, stretch) {
  if (!stretch) return { full, shape: Math.max(0.75, Math.min(1.5, full)), focus: "50% 50%" };
  const [start, end] = stretch, kept = (end - start) / 10;
  const at = `${kept < 1 ? Math.round(1000 * start / (10 - (end - start))) / 10 : 50}%`;
  return full < 1 ? { full, shape: full / kept, focus: `50% ${at}` } : { full, shape: full * kept, focus: `${at} 50%` };
}

module.exports = { photoShape, photoCrop, cropFor, load, update, savePhoto, hasPhoto, photoFile, SIZES };
