// Reads a Google Photos album through its share link. Google has no official API for this, so it can break.
const RPC = "https://photos.google.com/_/PhotosUi/data/batchexecute?rpcids=snAcKc";

function parseItems(rows) {
  if (!Array.isArray(rows)) throw new Error("Google Photos sent something unexpected");
  return rows.map((r) => {
    const item = { id: r?.[0], url: r?.[1]?.[0], takenAt: r?.[2], tzOffset: r?.[4] };
    const ok = /^[\w-]+$/.test(item.id || "") && /^https:\/\/[\w.-]+\.googleusercontent\.com\//.test(item.url || "")
      && Number.isFinite(item.takenAt);
    if (!ok) throw new Error("Google Photos changed how it lists photos");
    return { ...item, tzOffset: Number(item.tzOffset) || 0 };
  });
}

async function readPage(album, key, token) {
  const call = [[["snAcKc", JSON.stringify([album, token, null, key]), null, "generic"]]];
  const res = await fetch(RPC, { method: "POST", body: new URLSearchParams({ "f.req": JSON.stringify(call) }) });
  if (!res.ok) throw new Error(`Google Photos answered ${res.status}`);
  const line = (await res.text()).split("\n").find((l) => l.startsWith("[["));
  const payload = line && JSON.parse(line).find((r) => r[1] === "snAcKc")?.[2];
  if (!payload) throw new Error("Google Photos sent something unexpected");
  const data = JSON.parse(payload);
  return { items: parseItems(data[1]), next: data[2] || null };
}

async function readAlbum(shareUrl) {
  if (!shareUrl) throw new Error("ALBUM_URL is not set");
  const res = await fetch(shareUrl);
  await res.body?.cancel();
  const url = new URL(res.url);
  const album = /^\/share\/([\w-]+)/.exec(url.pathname)?.[1];
  const key = url.searchParams.get("key");
  if (!res.ok || !album || !key) throw new Error("The album link didn't open");

  const items = new Map();
  const tokens = new Set();
  let token = null;
  do {
    const page = await readPage(album, key, token);
    page.items.forEach((i) => items.set(i.id, i));
    token = page.next;
    if (token && tokens.has(token)) throw new Error("Google Photos repeated a page");
    tokens.add(token);
  } while (token);
  return [...items.values()];
}

module.exports = { readAlbum, parseItems };
