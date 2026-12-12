const assert = require("node:assert/strict");
const { randomBytes, randomUUID } = require("node:crypto");
const { test } = require("node:test");
const mongoose = require("mongoose");
const { localMongoUri } = require("../src/config");
const { credentialVerifier } = require("../src/services/registry");
const Village = require("../src/models/Village");
const Tank = require("../src/models/Tank");
const Device = require("../src/models/Device");
const Reading = require("../src/models/Reading");

test("hosted configuration preserves secure proxy, embedded model and telemetry contracts", async () => {
  const uri = process.env.TEST_MONGO_URI;
  assert(localMongoUri(uri) && /\/aquaalert_test(?:_|$)/.test(uri), "Use a disposable loopback test database");
  const pagesOrigin = "https://aquaalert.pages.dev";
  Object.assign(process.env, {
    NODE_ENV: "production", MONGO_URI: uri + "_" + randomUUID().slice(0, 8),
    JWT_SECRET: randomBytes(32).toString("hex"), PORT: "0", BIND_HOST: "127.0.0.1",
    CLIENT_ORIGIN: pagesOrigin, TELEMETRY_TRUST_PROXY_IP: "127.0.0.1", REQUIRE_HTTPS: "true",
    LIVE_TRANSPORT: "poll", ML_INFERENCE: "embedded", ENABLE_LOCAL_DEMO: "false",
  });
  const proxy = (await import("../../deploy/cloudflare/api-proxy.mjs")).default;
  const runtime = await require("../src/server").start();
  const local = "http://127.0.0.1:" + runtime.server.address().port;
  const env = {
    AQUAALERT_ORIGIN: {
      fetch: (url, options) => {
        const target = new URL(url);
        return fetch(local + target.pathname + target.search, { ...options, duplex: "half" });
      },
    },
  };
  const request = (path, options) => proxy.fetch(new Request("https://api.example.test" + path, options), env);
  try {
    assert.equal((await fetch(local + "/healthz")).status, 403);
    const health = await request("/healthz", { headers: { "X-Forwarded-Proto": "http" } });
    assert.equal(health.headers.get("Cache-Control"), "no-store");
    assert.deepEqual(await health.json(), { status: "ok" });
    assert.equal((await request("/socket.io")).status, 404);
    const preflight = await request("/api/auth/login", { method: "OPTIONS", headers: {
      Origin: pagesOrigin, "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "content-type",
    } });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get("Access-Control-Allow-Origin"), pagesOrigin);

    await Promise.all([Village, Tank, Device, Reading].map((model) => model.createIndexes()));
    const village = await Village.create({
      code: "TEST-HOSTED", name: "Hosted QA", state: "QA", district: "QA", block: "QA", gramPanchayat: "QA", demo: true,
    });
    const tank = await Tank.create({ code: "AQ-990", name: "Hosted QA tank", villageId: village.id, demo: true });
    const token = randomBytes(32).toString("base64url");
    const device = await Device.create({
      deviceId: "hosted-test", name: "Software HTTP fixture", tankId: tank.id, demo: true, allowedOrigin: "software",
      credentialVerifier: credentialVerifier(token), samplingIntervalSec: 300, reportingIntervalSec: 3600,
    });
    const values = { ph: 7.41, turbidity: 0.39, temp: 21.99, tds: 199.27, conductivity: 398.53, do: 8.01 };
    const body = {
      deviceId: device.deviceId, readingId: randomUUID(), measuredAt: new Date().toISOString(),
      firmwareVersion: "test-7", mode: "normal", origin: "software", reason: "scheduled", values,
    };
    const ingest = (credential) => request("/api/ingest/readings", {
      method: "POST", headers: { Authorization: "Bearer " + credential, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    assert.equal((await ingest(randomBytes(32).toString("base64url"))).status, 401);
    assert.equal((await ingest(token)).status, 201);
    assert.equal((await ingest(token)).status, 200);
    const stored = await Reading.find({ readingId: body.readingId }).lean();
    assert.equal(stored.length, 1);
    assert.equal(stored[0].decisionSource, "model");
    assert.equal(stored[0].modelVersion, "rf-v2.0.0");
    const publicTank = await (await request("/api/public/tanks/AQ-990")).json();
    assert.equal(publicTank.readingOrigin, "simulated");
    assert.equal(publicTank.readingSource, "software");
    for (const [parameter, value] of Object.entries(values)) assert.equal(publicTank.latestReading[parameter], value);
  } finally {
    try { await mongoose.connection.dropDatabase(); } finally { await runtime.close(); }
  }
});
