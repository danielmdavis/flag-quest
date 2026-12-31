// Brings the album's photos in, then guesses the flags in new ones.
const fs = require("fs");
const store = require("./store");
const { readAlbum } = require("./album");
const { identify, enabled } = require("./identify");
const { resolveFlag } = require("./catalog");

// Adds new photos and marks missing ones removed. Returns how many of each.
function mergeAlbum(state, items) {
  const now = new Set(items.map((i) => i.id));
  const current = Object.values(state.photos).filter((p) => !p.removed);
  const gone = current.filter((p) => !now.has(p.id) && !p.byHand);   // byHand: sent in chat, not from the album
  if (!items.length) throw new Error("The album came back empty, so nothing was changed");
  if (gone.length > 5 && gone.length > current.length / 2) {
    throw new Error(`${gone.length} of ${current.length} photos went missing at once, so nothing was changed`);
  }
  let added = 0;
  for (const i of items) {
    const known = state.photos[i.id];
    if (!known) added += 1;
    state.photos[i.id] = {
      guess: null, flags: [], place: "", status: "review", ...known, ...i, removed: false,
    };
  }
  gone.forEach((p) => { p.removed = true; });
  return { added, removed: gone.length };
}

// Keeps the guess, and publishes it if there is no doubt about the flags posed with.
function applyGuess(photo, guess) {
  if (photo.status !== "review" || photo.guess) return;
  photo.guess = guess;
  const main = guess.flags.filter((f) => f.role === "main");
  const flags = guess.flags.filter((f) => f.sure).map((f) => ({ ...resolveFlag(f.name), role: f.role }));
  if (!main.length || main.some((f) => !f.sure) || flags.some((f) => f.ambiguous)) return;
  photo.flags = flags;
  photo.status = "published";
}

async function inBatches(list, size, fn) {
  const failed = [];
  for (let i = 0; i < list.length; i += size) {
    await Promise.all(list.slice(i, i + size).map((x) => fn(x).catch((e) => failed.push(e.message))));
  }
  return failed;
}

async function run() {
  const items = await readAlbum(process.env.ALBUM_URL);
  const counts = store.update((s) => mergeAlbum(s, items));

  const live = () => Object.values(store.load().photos).filter((p) => !p.removed);
  const failed = await inBatches(live().filter((p) => !store.hasPhoto(p.id)), 6, store.savePhoto);

  let guessed = 0;
  if (enabled()) {
    const waiting = live().filter((p) => p.status === "review" && !p.guess && store.hasPhoto(p.id));
    failed.push(...await inBatches(waiting, 3, async (p) => {
      const guess = await identify(fs.readFileSync(store.photoFile(p.id, "large")));
      store.update((s) => applyGuess(s.photos[p.id], guess));
      guessed += 1;
    }));
  }
  store.update((s) => { s.lastSync = Date.now(); });
  return { ...counts, total: items.length, guessed, identifying: enabled(), failed };
}

// One sync at a time; a second request joins the first.
let running = null;
const syncAlbum = () => (running ||= run().finally(() => { running = null; }));

module.exports = { syncAlbum, mergeAlbum, applyGuess };
