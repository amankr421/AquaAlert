const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const http = require("node:http");
const { once } = require("node:events");
const { test } = require("node:test");
const { createRenderIngress } = require("../../deploy/render/start.cjs");

test("Render ingress requires edge authentication and reconstructs trusted headers", async () => {
  const secret = randomBytes(32).toString("hex");
  const origin = http.createServer((req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(req.headers));
  });
  await once(origin.listen(0, "127.0.0.1"), "listening");
  const ingress = createRenderIngress(origin.address().port, secret);
  await once(ingress.listen(0, "127.0.0.1"), "listening");
  const base = "http://127.0.0.1:" + ingress.address().port;
  try {
    assert.equal((await fetch(base + "/healthz")).status, 200);
    assert.equal((await fetch(base + "/api/latest", {
      headers: { "X-Forwarded-Proto": "https", "X-AquaAlert-Relay": randomBytes(32).toString("hex") },
    })).status, 403);
    const result = await (await fetch(base + "/api/latest", { headers: {
      "X-AquaAlert-Relay": secret,
      "X-AquaAlert-Client-IP": "192.0.2.1",
      "X-Forwarded-For": "192.0.2.2",
      "X-Forwarded-Proto": "http",
      Authorization: "Bearer rehearsal",
    } })).json();
    assert.equal(result["x-forwarded-for"], "192.0.2.1");
    assert.equal(result["x-forwarded-proto"], "https");
    assert.equal(result.authorization, "Bearer rehearsal");
    assert.equal(result["x-aquaalert-relay"], undefined);
    const allowed = await (await fetch(base + "/api/wokwi/start", { method: "POST", headers: {
      "X-AquaAlert-Client-IP": "192.0.2.99", "X-Forwarded-For": "192.0.2.99",
    } })).json();
    assert.equal(allowed["x-forwarded-for"], undefined);
    assert.equal(allowed["x-forwarded-proto"], "https");
    for (const path of ["/api/wokwi/devices/123/approve", "/api/wokwi/start?query=1", "/api/ingest/readings"]) {
      assert.equal((await fetch(base + path, { method: "POST" })).status, 403);
    }
    assert.equal((await fetch(base + "/api/wokwi/start")).status, 403);
  } finally {
    await Promise.all([origin, ingress].map((server) => new Promise(resolve => server.close(resolve))));
  }
});

test("Cloudflare targets HTTPS Render without forwarding spoofed relay credentials", async () => {
  const worker = (await import("../../deploy/cloudflare/api-proxy.mjs")).default;
  const secret = randomBytes(32).toString("hex");
  const endpoint = "https://aquaalert-test.onrender.com";
  const original = global.fetch;
  const request = new Request("https://api.example.test/api/public/tanks/AQ-707", { headers: {
    "CF-Connecting-IP": "192.0.2.1", "X-AquaAlert-Relay": "spoof", "X-AquaAlert-Client-IP": "192.0.2.2",
  } });
  try {
    global.fetch = async (url, options) => {
      assert.equal(url, endpoint + "/api/public/tanks/AQ-707");
      assert.equal(options.headers.get("X-AquaAlert-Relay"), secret);
      assert.equal(options.headers.get("X-AquaAlert-Client-IP"), "192.0.2.1");
      assert.equal(options.redirect, "manual");
      return Response.json({ ok: true });
    };
    assert.equal((await worker.fetch(request, { RENDER_ORIGIN: endpoint, RENDER_RELAY_TOKEN: secret })).status, 200);
    assert.equal((await worker.fetch(request, { RENDER_ORIGIN: "http://example.test", RENDER_RELAY_TOKEN: secret })).status, 503);
  } finally {
    global.fetch = original;
  }
});
