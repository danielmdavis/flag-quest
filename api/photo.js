// Serves our copy of a photo. Unpublished ones are never served.
const fs = require("fs");
const { only, sendJson } = require("../lib/http");
const { load, photoFile, SIZES } = require("../lib/store");

module.exports = only("GET", (req, res) => {
  const q = new URL(req.url, "http://x").searchParams;
  const { photos } = load();
  const id = q.get("id");
  const photo = Object.hasOwn(photos, id) ? photos[id] : null;
  const wanted = q.get("size");
  const icon = photo && /^icon\d$/.test(wanted) && fs.existsSync(photoFile(photo.id, wanted));
  const size = icon || Object.hasOwn(SIZES, wanted) ? wanted : "small";
  const open = photo?.status === "published" && !photo.removed;
  if (!open || !fs.existsSync(photoFile(photo.id, size))) {
    return sendJson(res, 404, { error: "Not found" });
  }
  res.writeHead(200, { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=3600" });
  fs.createReadStream(photoFile(photo.id, size)).pipe(res);
});
