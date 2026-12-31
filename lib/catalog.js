// Looks flags up by name in VEXIL's catalog.
const flags = require("../catalog.json");

const normalize = (s) => String(s || "")
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .replace(/['`´ʼ’‘]/g, "")
  .trim()
  .replace(/\s+/g, " ")
  .toLowerCase();

const byId = new Map(flags.map((f) => [f.id, f]));
const byName = new Map();
for (const f of flags) {
  const key = normalize(f.name);
  byName.set(key, [...(byName.get(key) || []), f]);
}
const byAlias = new Map();
for (const f of flags) {
  for (const a of f.aliases) {
    const key = normalize(a);
    byAlias.set(key, [...(byAlias.get(key) || []), f]);
  }
}

const label = (f) => `${f.name} (${f.category})`;
const byLabel = new Map(flags.map((f) => [normalize(label(f)), f]));

// A city-state's own name means the country, not the city.
function narrow(matches) {
  const rest = matches.filter((f) => !/municipalities$/.test(f.category));
  return matches.length > 1 && rest.length === 1 ? rest : matches;
}

// Places VEXIL lists under their people. They keep the place's name here.
const PLACES = { Scotland: "Scots", Corsica: "Corsicans", "Basque Country": "Basques", Scania: "Scanians" };
const byPlace = new Map(Object.entries(PLACES).flatMap(([place, people]) =>
  [place, people].map((n) => [normalize(n), { name: place, vexilId: byName.get(normalize(people))[0].id }])));

// → { name, vexilId } (vexilId is null for flags VEXIL doesn't have), or { ambiguous: [labels] }
function resolveFlag(text) {
  const name = String(text || "").trim().replace(/\s+/g, " ");
  const key = normalize(name);
  if (byPlace.has(key)) return byPlace.get(key);
  const labelled = byLabel.get(key);
  const found = labelled ? [labelled] : narrow(byName.get(key) || byAlias.get(key) || []);
  if (found.length > 1) return { ambiguous: found.map(label) };
  return found.length ? { name: found[0].name, vexilId: found[0].id } : { name, vexilId: null };
}

// For the frozen admin page's suggestions: plain names, or labels where a name isn't enough.
const suggestions = () => [...byName.values()].flatMap((list) =>
  narrow(list).length > 1 ? list.map(label) : [list[0].name]);

module.exports = { normalize, resolveFlag, suggestions, flagById: (id) => byId.get(id) || null };
