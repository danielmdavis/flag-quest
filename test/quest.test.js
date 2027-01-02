const test = require("node:test");
const assert = require("node:assert/strict");
const { resolveFlag, suggestions } = require("../lib/catalog");
const { publicView } = require("../lib/quest");
const { mergeAlbum, applyGuess } = require("../lib/sync");
const { parseItems } = require("../lib/album");

const day = (n) => Date.UTC(2026, 0, n, 12);
const photo = (id, n, flags, extra = {}) => ({
  id, url: "https://lh3.googleusercontent.com/secret", takenAt: day(n), tzOffset: 0, removed: false,
  guess: null, place: "Boston", status: "published",
  flags: flags.map(([name, role = "main"]) => ({ ...resolveFlag(name), role })), ...extra,
});
const view = (...list) => publicView(Object.fromEntries(list.map((p) => [p.id, p])));
const entry = (v, name) => v.entries.find((e) => e.name === name);

test("names match VEXIL whatever the case or accents, and unknown ones are kept", () => {
  assert.equal(resolveFlag(" brazil ").vexilId, "sovereign-states/Brazil");
  assert.deepEqual(resolveFlag("Rainbow  pride"), { name: "Rainbow pride", vexilId: null });
});

test("a shared name is never picked silently, but its label works", () => {
  const { ambiguous } = resolveFlag("Georgia");
  assert.equal(ambiguous.length, 2);
  assert.deepEqual(ambiguous.map((l) => resolveFlag(l).vexilId).sort(),
    ["sovereign-states/Georgia", "us-states/Georgia"]);
  assert.ok(suggestions().includes(ambiguous[0]) && !suggestions().includes("Georgia"));
  assert.equal(resolveFlag("Singapore").vexilId, "sovereign-states/Singapore");
});

test("a place VEXIL lists under its people is one flag either way", () => {
  assert.deepEqual(resolveFlag("scotland"), { name: "Scotland", vexilId: "stateless-peoples/Scots" });
  assert.deepEqual(resolveFlag("Scots"), resolveFlag("Scotland"));
});

test("repeats show one photo, and only the earliest sighting is a first find", () => {
  const v = view(photo("b", 5, [["Brazil"]]), photo("a", 2, [["brazil"]]));
  assert.equal(v.entries.length, 1);
  assert.deepEqual(v.entries[0].photo, { id: "a", date: "2026-01-02", place: "Boston" });
  assert.deepEqual(v.entries.map((e) => [e.photo.id, e.firstFind]), [["a", true]]);
});

test("a background flag counts only without a photo of its own", () => {
  const bg = photo("a", 1, [["Haiti"], ["Canada", "background"]]);
  const bg2 = photo("b", 2, [["Brazil"], ["Canada", "background"]]);
  assert.deepEqual(entry(view(bg, bg2), "Canada").photo.id, "a");
  const v = view(bg, bg2, photo("c", 3, [["Canada"]]));
  assert.deepEqual(entry(v, "Canada").photo.id, "c");
  assert.deepEqual(v.entries.filter((e) => e.photo.id === "a").map((e) => e.name), ["Haiti"]);
});

test("dates follow the clock where the photo was taken", () => {
  const late = photo("a", 1, [["Brazil"]], { takenAt: Date.UTC(2026, 0, 2, 2), tzOffset: -5 * 36e5 });
  assert.equal(view(late).entries[0].photo.date, "2026-01-01");
});

test("visitors never get unpublished, removed or private data", () => {
  const v = view(photo("a", 1, [["Brazil"]], { guess: { note: "hush" } }),
    photo("b", 2, [["Haiti"]], { status: "review" }), photo("c", 3, [["Nepal"]], { removed: true }),
    photo("d", 4, [["Tuvalu"]], { status: "hidden" }));
  assert.deepEqual(v.entries.map((e) => e.name), ["Brazil"]);
  assert.doesNotMatch(JSON.stringify(v), /googleusercontent|hush|takenAt/);
});

const item = (id) => ({ id, url: "https://lh3.googleusercontent.com/x", takenAt: day(1), tzOffset: 0 });

test("a photo that leaves and returns keeps its saved name and place", () => {
  const s = { photos: {} };
  mergeAlbum(s, [item("a"), item("b")]);
  Object.assign(s.photos.a, { status: "published", place: "Quebec City", flags: [resolveFlag("Quebec")] });
  assert.deepEqual(mergeAlbum(s, [item("b")]), { added: 0, removed: 1 });
  assert.equal(s.photos.a.removed, true);
  mergeAlbum(s, [item("a"), item("b")]);
  assert.equal(s.photos.a.removed, false);
  assert.equal(s.photos.a.place, "Quebec City");
});

test("a photo Daniel sent by hand stays, though the album lacks it", () => {
  const s = { photos: { h: photo("h", 1, [["Austria"]], { byHand: true }) } };
  assert.deepEqual(mergeAlbum(s, [item("a")]), { added: 1, removed: 0 });
  assert.equal(s.photos.h.removed, false);
});

test("an empty or gutted album changes nothing", () => {
  const s = { photos: {} };
  mergeAlbum(s, [..."abcdefghijkl"].map(item));
  assert.throws(() => mergeAlbum(s, []));
  assert.throws(() => mergeAlbum(s, [item("a")]));
  assert.ok(Object.values(s.photos).every((p) => !p.removed));
});

test("only sure, unambiguous guesses publish, and saved photos are left alone", () => {
  const fresh = () => photo("a", 1, [], { status: "review" });
  const guess = (...flags) => ({ note: "", flags: flags.map(([name, sure, role = "main"]) => ({ name, sure, role })) });
  const run = (p, g) => (applyGuess(p, g), p);
  assert.equal(run(fresh(), guess(["Brazil", true])).status, "published");
  assert.equal(run(fresh(), guess(["Brazil", false])).status, "review");
  assert.equal(run(fresh(), guess(["Georgia", true])).status, "review");
  assert.equal(run(fresh(), guess()).status, "review");
  assert.equal(run(fresh(), guess(["Brazil", true], ["Haiti", false, "background"])).flags.length, 1);
  assert.equal(run(photo("a", 1, [["Haiti"]]), guess(["Brazil", true])).flags[0].name, "Haiti");
});

test("a changed Google format is an error, not an empty album", () => {
  assert.throws(() => parseItems(null));
  assert.throws(() => parseItems([["id", "not a url"]]));
});

test("answers name, place or hide photos, and a bad answer saves nothing", () => {
  const { applyAnswers } = require("../scripts/name");
  const photos = {
    xa1: { id: "xa1", flags: [], place: "", status: "review" },
    xb2: { id: "xb2", flags: [{ name: "Maine" }], place: "", status: "published" },
    xc3: { id: "xc3", flags: [], place: "", status: "review" },
  };
  assert.throws(() => applyAnswers(photos, [{ id: "a1", flags: ["Honduras"] }, { id: "c3", flags: ["Georgia"] }]), /could be/);
  assert.equal(photos.xa1.status, "review");
  assert.throws(() => applyAnswers(photos, [{ id: "nope", place: "Boston" }]), /matches 0/);
  applyAnswers(photos, [{ id: "a1", flags: ["Honduras"], place: " Quebec  City " }, { id: "b2", place: "Boston" }, { id: "c3", hide: true }]);
  assert.deepEqual([photos.xa1.status, photos.xa1.place, photos.xa1.flags[0].role], ["published", "Quebec City", "main"]);
  assert.deepEqual([photos.xb2.status, photos.xb2.place, photos.xb2.flags[0].name], ["published", "Boston", "Maine"]);
  assert.equal(photos.xc3.status, "hidden");
});

test("a picked photo is the one shown, background or not", () => {
  const { applyAnswers } = require("../scripts/name");
  const photos = Object.fromEntries([
    photo("aa1", 1, [["Brazil"]]), photo("bb2", 2, [["Brazil"]]), photo("cc3", 3, [["Peru"], ["Brazil", "background"]]),
  ].map((p) => [p.id, p]));
  const look = () => {
    const v = publicView(photos), e = entry(v, "Brazil");
    return [e.photo.id, e.firstFind, v.entries.filter((x) => x.name === "Brazil").length];
  };
  applyAnswers(photos, [{ id: "bb2", lead: ["Brazil"] }]);
  assert.deepEqual(look(), ["bb2", false, 1]);
  applyAnswers(photos, [{ id: "cc3", lead: ["brazil"] }]);
  assert.deepEqual(look(), ["cc3", false, 1]);
  applyAnswers(photos, [{ id: "cc3", flags: ["Peru", { name: "Brazil", role: "background" }] }]);
  assert.equal(look()[0], "cc3");
  assert.throws(() => applyAnswers(photos, [{ id: "aa1", lead: ["Peru"] }]), /no Peru/);
});

test("a photo with only that flag leads unless another is picked", () => {
  const shared = photo("a", 1, [["Peru"], ["Brazil"]]), alone = photo("b", 2, [["Brazil"]]);
  const e = entry(view(shared, alone), "Brazil");
  assert.deepEqual([e.photo.id, e.firstFind], ["b", false]);
  shared.flags[1].lead = true;
  assert.equal(entry(view(shared, alone), "Brazil").photo.id, "a");
});

test("the most common flags count only when alone", () => {
  const v = view(photo("a", 1, [["Peru"], ["United States"]]), photo("b", 2, [["France"]]), photo("c", 3, [["United Kingdom"], ["Brazil"]]));
  assert.deepEqual(v.entries.map((e) => e.name).sort(), ["Brazil", "France", "Peru"]);
  assert.ok(!JSON.stringify(v).includes("United"));
});

test("each flag gets a kind from its name or VEXIL category", () => {
  const { kindOf } = require("../lib/kinds");
  assert.deepEqual(["Brazil", "Maine", "Scotland", "Mystery"].map((n) => kindOf(resolveFlag(n))),
    ["Country", "U.S. state", "Region", ""]);
  assert.equal(entry(view(photo("a", 1, [["Earth"]])), "Earth").kind, "Home planet");
});

test("each entry points at its own flag's icon in a shared photo", () => {
  const v = view(photo("a", 1, [["Peru"], ["United States"], ["Brazil"]]));
  assert.deepEqual([entry(v, "Peru").icon, entry(v, "Brazil").icon], [0, 2]);
});

test("every piece of artwork in the index exists, and beats VEXIL's version", () => {
  const fs = require("fs"), path = require("path");
  const art = require("../art/index.json");
  for (const [name, a] of Object.entries(art)) {
    if (a.file) assert.ok(fs.existsSync(path.join(__dirname, "../art", a.file)), name);
    assert.ok(a.source, name);
  }
  const p = { id: "p", status: "published", takenAt: 0, flags: [{ name: "Poland", vexilId: "sovereign-states/Poland", role: "main" }] };
  assert.equal(require("../lib/quest").buildEntries({ p })[0].official, `/art/${art.Poland.file}`);
});

test("long photos are trimmed to the stretch with the flag, others evenly", () => {
  const { cropFor } = require("../lib/store");
  assert.deepEqual(cropFor(0.45, [1, 7]), { full: 0.45, shape: 0.45 / 0.6, focus: "50% 25%" });
  assert.deepEqual(cropFor(2, [0, 8]), { full: 2, shape: 1.6, focus: "0% 50%" });
  assert.equal(cropFor(0.45).shape, 0.75);
  assert.equal(cropFor(1.33).shape, 1.33);
});

test("the public build takes only the files its entries use", () => {
  const { siteFiles } = require("../scripts/build");
  const photo = (id) => ({ id });
  const files = Object.keys(siteFiles({
    entries: [
      { official: "/vexil/images/x/Sk%C3%A5ne.svg", icon: 0, photo: photo("a") },
      { official: "/art/b.svg", icon: 0, photo: photo("b") },
      { official: null, icon: 1, photo: photo("c") },
    ],
  }));
  for (const f of ["vexil/images/x/Skåne.svg", "art/b.svg", "photos/a-small.jpg", "photos/b-large.jpg", "photos/c-icon1.jpg"]) {
    assert.ok(files.includes(f), f);
  }
  assert.ok(!files.some((f) => /^(data|frozen|api|lib|\.env)/.test(f)));
  assert.ok(!files.includes("photos/a-icon0.jpg"));
});

test("every place on the map has an outline to land on, and Greater Boston's towns are real", () => {
  const places = require("../places.json"), map = require("../map.json");
  const names = (scene) => scene.shapes.map((s) => s.name);
  for (const [place, { region, part }] of Object.entries(places)) {
    assert.ok(names(map.world).includes(region), place);
    if (part) assert.equal(names(map.regions[region]).filter((n) => n === part).length, 1, place);
  }
  const { region, parts } = map.areas["Greater Boston"];
  for (const part of parts) assert.ok(names(map.regions[region]).includes(part) && names(map.areas["Greater Boston"]).includes(part), part);
  for (const scene of [map.world, ...Object.values(map.regions)]) assert.ok(scene.shapes.every((s) => s.d && s.at.every(Number.isFinite)));
});

test("a published place the map doesn't know is caught before publishing", () => {
  const { unmapped } = require("../scripts/build");
  const at = (place) => ({ photo: { place } });
  assert.deepEqual(unmapped({ entries: [at("Malta"), at(""), at("Atlantis"), at("Atlantis")] }), ["Atlantis"]);
});

test("sets count each member once, variants included, and list what's missing", () => {
  const { setsOf } = require("../lib/sets");
  const v = view(photo("a", 1, [["Ukraine"]]), photo("b", 2, [["Ukraine (Trident)"]]), photo("c", 3, [["Iran (Monarchist)"]]),
    photo("d", 4, [["Maine"]]), photo("e", 5, [["Maine pride"]]), photo("f", 6, [["Pansexual pride"]]));
  const sets = Object.fromEntries(setsOf(v.entries).map((s) => [s.name, s]));
  assert.deepEqual(Object.values(sets).map((s) => [s.name, s.found.length, s.total]),
    [["Countries", 2, 195], ["U.S. states", 1, 50], ["U.S. military branches", 0, 6], ["Pride flags", 1, 52]]);
  for (const s of Object.values(sets)) assert.equal(s.found.length + s.missing.length, s.total);
  assert.ok(!sets.Countries.missing.includes("Iran") && sets.Countries.missing.includes("Peru"));
});

test("treemap tiles fill the box without overlapping, each as large as its count", () => {
  const vm = require("vm"), fs = require("fs"), path = require("path");
  const box = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../stats.js"), "utf8") + ";this.tiles = treemapTiles", box);
  const items = [41, 15, 11, 11, 8, 5, 3, 2, 1, 1, 1].map((count) => ({ count }));
  const tiles = box.tiles(items, 900, 500), unit = (900 * 500) / 99;
  assert.equal(tiles.length, items.length);
  for (const t of tiles) {
    assert.ok(Math.abs(t.w * t.h - t.item.count * unit) < 0.01);
    assert.ok(t.x >= 0 && t.y >= 0 && t.x + t.w < 900.01 && t.y + t.h < 500.01);
    for (const o of tiles) {
      if (o !== t) assert.ok(t.x + t.w < o.x + 0.01 || o.x + o.w < t.x + 0.01 || t.y + t.h < o.y + 0.01 || o.y + o.h < t.y + 0.01);
    }
  }
});

test("the statistics find trips, the longest wait and every month between", () => {
  const vm = require("vm"), fs = require("fs"), path = require("path");
  const box = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../stats.js"), "utf8") +
    ";Object.assign(this, { flagTrips, longestWait, monthsBetween })", box);
  const plain = (v) => JSON.parse(JSON.stringify(v));
  const at = (place, ...dates) => dates.map((date) => ({ photo: { place, date } }));
  const trips = box.flagTrips([...at("Malta", "2026-12-28", "2026-12-29", "2026-12-28"), ...at("Home", "2026-01-01", "2026-02-01", "2026-03-01"),
    ...at("", "2026-05-01", "2026-05-01", "2026-05-01")], 3);
  assert.deepEqual(plain(trips.map((t) => [t.place, t.from, t.to, t.entries.length])), [["Malta", "2026-12-28", "2026-12-29", 3]]);
  assert.deepEqual(plain(box.longestWait(["2026-03-01", "2026-01-01", "2026-01-01", "2026-03-05"])),
    { days: 59, from: "2026-01-01", to: "2026-03-01" });
  assert.deepEqual(plain(box.monthsBetween("2025-11-30", "2026-02-01")), ["2025-11", "2025-12", "2026-01", "2026-02"]);
});

test("ants, camps and a former territory get the kinds Daniel chose", () => {
  const { kindOf } = require("../lib/kinds");
  assert.deepEqual(["Ant Revolution", "Argonauts", "Malta (colonial Red Ensign)"].map((name) => kindOf({ name })), ["Fictional", "Burn camp", "Territory"]);
});

test("every country can be filled in on the map with its national flag", () => {
  const { countriesOf, outlinesOf } = require("../lib/sets");
  const shapes = new Set(require("../map.json").world.shapes.map((s) => s.name));
  const names = require("../catalog.json").filter((f) => f.category === "Sovereign states").map((f) => f.name);
  assert.deepEqual(names.filter((n) => !outlinesOf(n).every((o) => shapes.has(o))), ["Tuvalu"]);
  const v = view(photo("a", 1, [["Ukraine"]]), photo("b", 2, [["Ukraine (Trident)"]]), photo("c", 3, [["Iran (Monarchist)"]]), photo("d", 4, [["Maine"]]));
  const found = countriesOf(v.entries);
  assert.deepEqual(found.map((c) => [c.name, c.found.length]), [["Iran", 1], ["Ukraine", 2]]);
  assert.match(found[0].flag, /^\/vexil\/images\/sovereign-states\/Flag_of_Iran/);
});
