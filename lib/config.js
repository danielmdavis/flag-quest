const path = require("path");

const ROOT = path.join(__dirname, "..");
try {
  process.loadEnvFile(path.join(ROOT, ".env.local"));
} catch {}

module.exports = {
  ROOT,
  DATA_DIR: process.env.FLAGQUEST_DATA || path.join(ROOT, "data"),
  VEXIL_DIR: process.env.VEXIL_DIR || path.join(ROOT, "..", "flags"),
};
