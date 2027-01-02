// The sets of flags Daniel is filling in, for the Statistics view.
const flags = require("../catalog.json");
const PRIDE = require("../pride-set.json");   // VEXIL's pride list: names and artwork

const inCategory = (category) => flags.filter((f) => f.category === category).map((f) => f.name);

// "Iran (Monarchist)" still counts as Iran.
const plain = (name) => name.replace(/ \(.*\)$/, "");
const named = (names, kind) => names.map((name) => ({
  name, is: (e) => e.kind === kind && plain(e.name) === name,
}));

const SETS = [
  ["Countries", named(inCategory("Sovereign states"), "Country")],
  ["U.S. states", named(inCategory("U.S. states"), "U.S. state")],
  ["New England states",
    named(["Connecticut", "Maine", "Massachusetts", "New Hampshire", "Rhode Island", "Vermont"], "U.S. state")],
  ["U.S. military branches", named(["United States Air Force", "United States Army", "United States Coast Guard",
    "United States Marine Corps", "United States Navy", "United States Space Force"], "Military branch")],
  ["Pride flags", PRIDE.map(({ name, image }) => ({
    name, is: (e) => e.official && decodeURIComponent(e.official).endsWith(`/${image}`),
  }))],
];

// → [{ name, total, found: [entry keys], missing: [names] }]. A country found in two versions counts once.
const setsOf = (entries) => SETS.map(([name, members]) => {
  const hits = members.map((m) => ({ name: m.name, keys: entries.filter(m.is).map((e) => e.key) }));
  return {
    name,
    total: members.length,
    found: hits.filter((h) => h.keys.length).map((h) => h.keys[0]),
    missing: hits.filter((h) => !h.keys.length).map((h) => h.name),
  };
});

module.exports = { setsOf };
