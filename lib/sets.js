// The sets of flags Daniel is filling in, for the Statistics view.
const flags = require("../catalog.json");
const { imageUrl } = require("./quest");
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

// Where map.json's short names differ from VEXIL's. It has no Tuvalu, and splits the United States into its states.
const OUTLINES = {
  "Antigua and Barbuda": "Antigua and Barb.", "The Bahamas": "Bahamas", "Bosnia and Herzegovina": "Bosnia and Herz.",
  "Cape Verde": "Cabo Verde", "Central African Republic": "Central African Rep.", "Czech Republic": "Czechia",
  "Democratic Republic of the Congo": "Dem. Rep. Congo", "Republic of the Congo": "Congo", "Dominican Republic": "Dominican Rep.",
  "Equatorial Guinea": "Eq. Guinea", Eswatini: "eSwatini", "The Gambia": "Gambia", "Republic of Ireland": "Ireland",
  "Ivory Coast": "Côte d'Ivoire", "Marshall Islands": "Marshall Is.", "Federated States of Micronesia": "Micronesia",
  "North Macedonia": "Macedonia", "Saint Kitts and Nevis": "St. Kitts and Nevis", "Saint Vincent and the Grenadines": "St. Vin. and Gren.",
  "São Tomé and Príncipe": "São Tomé and Principe", "Solomon Islands": "Solomon Is.", "South Sudan": "S. Sudan", "Vatican City": "Vatican",
  "Northern Cyprus": "N. Cyprus", "Sahrawi Arab Democratic Republic": "W. Sahara",
};
const STATES = inCategory("U.S. states");
const outlinesOf = (name) => (name === "United States" ? STATES : [OUTLINES[name] || name]);

// The countries found, for the map that fills them in: [{ name, flag, outlines: [names in map.json], found: [entry keys] }].
// The flag is always the national one, even when Daniel found another version.
const countriesOf = (entries) => flags
  .filter((f) => ["Sovereign states", "States with limited recognition"].includes(f.category))
  .map((f) => ({
    name: f.name, flag: imageUrl(f.image), outlines: outlinesOf(f.name),
    found: entries.filter((e) => e.kind === "Country" && plain(e.name) === f.name).map((e) => e.key),
  }))
  .filter((c) => c.found.length);

const statsOf = (entries) => ({ sets: setsOf(entries), countries: countriesOf(entries) });

module.exports = { setsOf, countriesOf, outlinesOf, statsOf };
