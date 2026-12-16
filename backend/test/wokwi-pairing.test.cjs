const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const { once } = require("node:events");
const { test } = require("node:test");
const mongoose = require("mongoose");
const { createRenderIngress } = require("../../deploy/render/start.cjs");
const { start } = require("../src/server");
const { bootstrapAdmin } = require("../scripts/bootstrap-admin");
const { Device, Tank, Village } = require("../src/services/registry");
const { Pairing } = require("../src/services/wokwi-pairing");
const Alert = require("../src/models/Alert");
const Reading = require("../src/models/Reading");
const { localMongoUri } = require("../src/config");

test("browser pairing is single-use and device-scoped, expires and can be disconnected", async () => {
  const uri = process.env.TEST_MONGO_URI;
  assert(localMongoUri(uri) && /\/aquaalert_test(?:_|$)/.test(uri));
  const secret = randomBytes(32).toString("hex");
  Object.assign(process.env, { NODE_ENV: "test", PORT: "0", BIND_HOST: "127.0.0.1",
    MONGO_URI: `${uri}_${randomBytes(4).toString("hex")}`, JWT_SECRET: randomBytes(32).toString("hex"),
    TELEMETRY_TRUST_PROXY_IP: "127.0.0.1", REQUIRE_HTTPS: "true", LIVE_TRANSPORT: "poll", ML_INFERENCE: "embedded" });
  const runtime = await start();
  const ingress = createRenderIngress(runtime.server.address().port, secret);
  await once(ingress.listen(0, "127.0.0.1"), "listening");
  const base = `http://127.0.0.1:${ingress.address().port}`;
  async function post(path, body, expected, token, relay = false) {
    const response = await fetch(base + path, { method: "POST", body: JSON.stringify(body), headers: {
      "Content-Type": "application/json", ...(relay && { "X-AquaAlert-Relay": secret }),
      ...(token && { Authorization: "Bearer " + token }),
    } });
    assert.equal(response.status, expected, `${path}: ${response.status}`);
    return response.status === 204 ? null : response.json();
  }
  try {
    const email = "pair-admin@example.invalid";
    const password = randomBytes(24).toString("hex");
    await bootstrapAdmin({ BOOTSTRAP_ADMIN_EMAIL: email, BOOTSTRAP_ADMIN_PASSWORD: password });
    const admin = (await post("/api/auth/login", { email, password }, 200, null, true)).token;
    const village = await Village.create({ code: "PAIR-TEST", name: "Pair test", state: "Test", district: "Test", block: "Test", gramPanchayat: "Test", demo: true });
    const tank = await Tank.create({ code: "AQ-915", name: "Wokwi pairing test", villageId: village._id, demo: true });
    const device = await Device.create({ deviceId: "pair-demo", name: "Pair demo", tankId: tank._id, demo: true,
      allowedOrigin: "wokwi", mode: "demo", samplingIntervalSec: 5, reportingIntervalSec: 5, credentialVerifier: secret });
    const physical = await Device.create({ deviceId: "physical", name: "Physical", allowedOrigin: "physical",
      samplingIntervalSec: 60, reportingIntervalSec: 60, credentialVerifier: secret });
    async function get(path) {
      const response = await fetch(base + path, { headers: { "X-AquaAlert-Relay": secret, Authorization: "Bearer " + admin } });
      assert.equal(response.status, 200, path);
      return response.json();
    }
    const current = async () => (await get("/api/overview")).tanks.find(({ code }) => code === tank.code);
    assert.equal((await current()).device.connectionStatus, "awaiting");
    const approve = `/api/wokwi/devices/${device.id}/approve`;
    const disconnect = `/api/wokwi/devices/${device.id}/disconnect`;
    const proof = randomBytes(32).toString("hex");
    const pending = await post("/api/wokwi/start", { proof }, 201);
    const claim = { requestId: pending.requestId, proof };
    await post("/api/wokwi/claim", { ...claim, proof: randomBytes(32).toString("hex") }, 401);
    await post("/api/wokwi/claim", claim, 202);
    await post(approve, { code: pending.code }, 403, admin);
    await post(approve, { code: pending.code }, 401, null, true);
    await post(`/api/wokwi/devices/${physical.id}/approve`, { code: pending.code }, 409, admin, true);
    await post(approve, { code: pending.code }, 200, admin, true);
    await post(approve, { code: pending.code }, 404, admin, true);
    const session = await post("/api/wokwi/claim", claim, 200);
    assert.equal((await current()).device.connectionStatus, "awaiting");
    const beforeUpload = new Date(Date.now() - 30_000);
    await Device.updateOne({ _id: device._id }, { $set: { "wokwiSession.lastSeenAt": beforeUpload } });
    const packet = { deviceId: device.deviceId, readingId: "browser-0001", measuredAt: new Date().toISOString(),
      firmwareVersion: "test", mode: "demo", origin: "wokwi", reason: "transition",
      values: { ph: 4.2, turbidity: 0.4, temp: 22, tds: 200, conductivity: 400, do: 8 } };
    await post("/api/wokwi/readings", { ...packet, deviceId: physical.deviceId }, 401, session.credential);
    await post("/api/wokwi/readings", { ...packet, origin: "physical" }, 403, session.credential);
    assert.equal((await post("/api/wokwi/readings", packet, 201, session.credential)).prediction, "Poor");
    const activity = (await Device.findById(device._id).select("+wokwiSession")).wokwiSession.lastSeenAt;
    assert(+activity > +beforeUpload);
    assert(await Alert.exists({ tankId: tank._id, status: "open" }));
    const live = await current();
    assert.equal(live.device.connectionStatus, "online");
    assert.equal(live.device.offlineTimeoutMs, 20_000);
    assert.equal(live.reading.ph, 4.2);
    assert.equal((await get(`/api/devices/${physical.id}`)).connectionStatus, "awaiting");
    await post("/api/wokwi/readings", packet, 200, session.credential);
    assert.equal((await current()).device.lastTelemetryAt, live.device.lastTelemetryAt);
    const skewed = { ...packet, readingId: "browser-skewed", measuredAt: new Date(Date.now() - 62_000).toISOString(),
      sampleAgeMs: 50, values: { ph: 14, turbidity: 20, temp: 50, tds: 2000, conductivity: 3000, do: 16 } };
    await post("/api/wokwi/readings", { ...skewed, sampleAgeMs: 10_001 }, 422, session.credential);
    assert.equal((await post("/api/wokwi/readings", skewed, 201, session.credential)).prediction, "Poor");
    const saved = await Reading.findOne({ readingId: skewed.readingId });
    assert.equal(saved.simulatorMeasuredAt.toISOString(), skewed.measuredAt);
    assert.equal(+saved.receivedAt - +saved.measuredAt, 50);
    assert.equal(await Alert.countDocuments({ tankId: tank._id, villageId: village._id, deviceRef: device._id,
      level: "Poor", active: true, condition: { $in: ["ph:high", "turbidity:high", "tds:high"] } }), 3);
    await post("/api/wokwi/readings", { ...skewed, sampleAgeMs: 100 }, 200, session.credential);
    assert.equal((await current()).reading.ph, 14);
    assert.equal(await Alert.countDocuments({ tankId: tank._id, condition: "ph:high", active: true }), 1);
    await Device.updateOne({ _id: device._id }, { lastTelemetryAt: new Date(Date.now() - 21_000) });
    assert.equal((await current()).device.connectionStatus, "offline");
    await Device.updateOne({ _id: device._id }, { $set: { "wokwiSession.lastSeenAt": new Date(Date.now() - 91_000) } });
    await post("/api/wokwi/readings", packet, 401, session.credential);
    await post("/api/wokwi/claim", { ...claim, proof: randomBytes(32).toString("hex") }, 401);
    const resumed = await post("/api/wokwi/claim", claim, 200);
    assert.notEqual(resumed.credential, session.credential);
    assert.equal(resumed.expiresAt, session.expiresAt);
    await post("/api/wokwi/readings", packet, 401, session.credential);
    await post("/api/wokwi/readings", packet, 200, resumed.credential);
    assert.equal((await post("/api/wokwi/claim", claim, 200)).credential, resumed.credential);

    const restart = await post("/api/wokwi/start", { proof: randomBytes(32).toString("hex") }, 201);
    assert.notEqual(restart.code, pending.code);
    await post(approve, { code: restart.code }, 200, admin, true);
    await post("/api/wokwi/claim", claim, 401);
    const next = await post("/api/wokwi/start", { proof }, 201);
    await post(approve, { code: next.code }, 200, admin, true);
    const connected = await post("/api/wokwi/claim", { requestId: next.requestId, proof }, 200);
    await post("/api/wokwi/readings", { ...packet, readingId: "browser-restart", sampleAgeMs: 0,
      measuredAt: new Date().toISOString(), values: { ...packet.values, ph: 7.4 } }, 201, connected.credential);
    const recovered = await current();
    assert.equal(recovered.device.connectionStatus, "online");
    assert.equal(recovered.reading.ph, 7.4);
    assert.equal((await get(`/api/devices/${physical.id}`)).connectionStatus, "awaiting");
    await post(disconnect, {}, 204, admin, true);
    await post("/api/wokwi/readings", packet, 401, connected.credential);
    await post("/api/wokwi/claim", { requestId: next.requestId, proof }, 401);
    await Pairing.updateOne({ _id: next.requestId }, { $set: { expiresAt: new Date(0) } });
    await post("/api/wokwi/claim", { requestId: next.requestId, proof }, 401);
  } finally {
    await new Promise((resolve) => ingress.close(resolve));
    try { await mongoose.connection.dropDatabase(); } finally { await runtime.close(); }
  }
});
