// Turns photo records into what visitors see.
const { normalize, flagById } = require("./catalog");
const { kindOf } = require("./kinds");
const ART = require("../art/index.json");   // artwork for flags VEXIL lacks, or shows in another version

const IMAGES = process.env.VEXIL_IMAGES || "/vexil/";

const imageUrl = (file) => IMAGES + file.split("/").map(encodeURIComponent).join("/");

function artFor(name, vexilId) {
  const art = ART[name];
  if (art) return art.vexil ? imageUrl(`images/${art.vexil}`) : `/art/${art.file}`;
  const official = vexilId && flagById(vexilId);
  return official ? imageUrl(official.image) : null;
}

const flagKey = (f) => f.vexilId || `name:${normalize(f.name)}`;

// Too common to count unless the photo is of nothing else.
const COMMON = new Set(["United States", "United Kingdom", "France"].map((n) => `sovereign-states/${n}`));

// The calendar day where the photo was taken.
const localDate = (p) => new Date(p.takenAt + (p.tzOffset || 0)).toISOString().slice(0, 10);

const visible = (photos) => Object.values(photos)
  .filter((p) => p.status === "published" && !p.removed)
  .sort((a, b) => a.takenAt - b.takenAt || (a.id < b.id ? -1 : 1));

const publicPhoto = (p) => ({ id: p.id, date: localDate(p), place: p.place || "" });

// One entry per flag. Background sightings count only for a flag with no photo of its own, unless Daniel picked one
// to lead. Only one photo is shown: the picked one, else the oldest where the flag is alone, else the oldest.
function buildEntries(photos) {
  const found = new Map();
  for (const p of visible(photos)) {
    const seen = new Set();
    for (const f of [...p.flags].sort((a, b) => (a.role === "main" ? 0 : 1) - (b.role === "main" ? 0 : 1))) {
      const key = flagKey(f);
      if (seen.has(key) || (COMMON.has(f.vexilId) && p.flags.length > 1)) continue;
      seen.add(key);
      if (!found.has(key)) found.set(key, { key, name: f.name, vexilId: f.vexilId, main: [], background: [], lead: null });
      found.get(key)[f.role === "main" ? "main" : "background"].push(p);
      if (f.lead) found.get(key).lead = p;
    }
  }
  return [...found.values()].map(({ key, name, vexilId, main, background, lead }) => {
    const alone = (p) => p.flags.length === 1;
    const usual = main.length || lead
      ? [...main.filter(alone), ...main.filter((p) => !alone(p))]
      : background.slice(0, 1);
    const shown = publicPhoto(lead || usual[0]);
    const earliest = [...usual, ...(lead ? [lead] : [])].map(localDate).sort()[0];
    return {
      key,
      name,
      kind: kindOf({ name, vexilId }),
      icon: photos[shown.id].flags.findIndex((f) => flagKey(f) === key),
      official: artFor(name, vexilId),
      firstFind: shown.date === earliest,
      photo: shown,
    };
  });
}

const publicView = (photos) => ({ entries: buildEntries(photos) });

module.exports = { imageUrl, flagKey, buildEntries, publicView, localDate };
