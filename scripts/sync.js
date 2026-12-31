require("../lib/config");
const { syncAlbum } = require("../lib/sync");

syncAlbum().then(
  (r) => console.log(r),
  (e) => { console.error(e.message); process.exitCode = 1; },
);
