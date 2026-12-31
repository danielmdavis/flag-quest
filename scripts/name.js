// Saves Daniel's names and places for photos.
// Usage: node scripts/name.js answers.json
// answers.json: [{ "id": "<photo id or its ending>", "flags": ["Maine", { "name": "Ukraine", "role": "background" }],
//                  "place": "Quebec City", "hide": false, "lead": ["Maine"] }]
// lead makes this the photo a flag's card opens on, instead of any earlier pick.
// Leave out flags or place to keep what's there. Nothing is saved if any answer has a problem.
const fs = require("fs");
const { update } = require("../lib/store");
const { resolveFlag } = require("../lib/catalog");
const { flagKey } = require("../lib/quest");
const { kindOf } = require("../lib/kinds");

const clean = (s) => String(s).trim().replace(/\s+/g, " ").slice(0, 100);

function applyAnswers(photos, answers) {
  const changes = answers.map((a) => {
    const hits = Object.values(photos).filter((p) => a.id && p.id.endsWith(a.id));
    if (hits.length !== 1) throw new Error(`${a.id}: matches ${hits.length} photos`);
    const change = {};
    if (a.flags) {
      change.flags = a.flags.map((f) => {
        const name = clean(f.name ?? f);
        const hit = resolveFlag(name);
        if (!name) throw new Error(`${a.id}: empty flag name`);
        if (hit.ambiguous) throw new Error(`${a.id}: ${name} could be ${hit.ambiguous.join(" or ")}`);
        return { ...hit, role: f.role === "background" ? "background" : "main" };
      });
    }
    if (a.place !== undefined) change.place = clean(a.place);
    if (a.hide) change.status = "hidden";
    else if (change.flags?.length) change.status = "published";
    else if (change.flags) throw new Error(`${a.id}: name a flag or hide the photo`);
    const old = new Set(hits[0].flags.filter((f) => f.lead).map(flagKey));
    change.flags?.forEach((f) => { if (old.has(flagKey(f))) f.lead = true; });
    const leads = (a.lead || []).map((name) => {
      const key = flagKey(resolveFlag(name));
      if (!(change.flags || hits[0].flags).some((f) => flagKey(f) === key)) throw new Error(`${a.id}: no ${name} in this photo`);
      return key;
    });
    return [hits[0], change, leads];
  });
  changes.forEach(([photo, change]) => Object.assign(photo, change));
  for (const [photo, , leads] of changes) {
    for (const p of leads.length ? Object.values(photos) : []) {
      for (const f of p.flags) {
        if (!leads.includes(flagKey(f))) continue;
        if (p === photo) f.lead = true;
        else delete f.lead;
      }
    }
  }
  return changes.map(([photo]) => photo);
}

module.exports = { applyAnswers };

if (require.main === module) {
  const answers = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  for (const p of update((s) => applyAnswers(s.photos, answers))) {
    console.log(p.id.slice(-6), p.status, p.flags.map((f) => `${f.name} [${kindOf(f) || "NEEDS A KIND in lib/kinds.js"}]`).join(", "), "|", p.place);
  }
}
