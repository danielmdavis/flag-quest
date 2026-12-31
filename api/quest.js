const { only, sendJson } = require("../lib/http");
const { load, photoCrop } = require("../lib/store");
const { publicView } = require("../lib/quest");

module.exports = only("GET", (req, res) => {
  const { entries } = publicView(load().photos);
  for (const { photo } of entries) {
    // Very long or very wide photos come trimmed. The large view shows them whole.
    Object.assign(photo, photoCrop(photo.id));
  }
  sendJson(res, 200, { entries });
});
