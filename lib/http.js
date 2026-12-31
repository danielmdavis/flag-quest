function sendJson(res, status, body, headers = {}) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers });
  res.end(JSON.stringify(body));
}

// Wraps a handler so it answers only its own method.
const only = (method, fn) => async (req, res) => {
  if (req.method !== method) return sendJson(res, 405, { error: "Method not allowed" });
  return fn(req, res);
};

module.exports = { sendJson, only };
