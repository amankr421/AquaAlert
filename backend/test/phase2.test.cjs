const assert = require("node:assert/strict");
const { once } = require("node:events");
const { randomBytes, randomUUID } = require("node:crypto");
const { after, before, test } = require("node:test");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const mongoose = require("mongoose");
const { io } = require("../../frontend/node_modules/socket.io-client");
const { jwtSecret, localMongoUri, localDemoEnabled, localMqttEnabled } = require("../src/config");
const { bootstrapAdmin } = require("../scripts/bootstrap-admin");
const { seedDemo } = require("../scripts/seed-demo");
const { legacyMappingReport } = require("../scripts/report-legacy-mapping");
const { publicDevice } = require("../src/services/registry");
const Village = require("../src/models/Village");
const Tank = require("../src/models/Tank");
const Device = require("../src/models/Device");
const User = require("../src/models/User");
const Reading = require("../src/models/Reading");
const Alert = require("../src/models/Alert");
const Feedback = require("../src/models/Feedback");

const origin = "http://127.0.0.1:5173";
const roles = ["ADMIN", "OPERATOR", "WORKER"];
const accounts = Object.fromEntries(roles.flatMap((role) => [
  [`DEMO_${role}_EMAIL`, `${role.toLowerCase()}@phase2.invalid`],
  [`DEMO_${role}_PASSWORD`, randomBytes(20).toString("hex")],
]));
const password = randomBytes(20).toString("hex");
const sockets = [];
const monitor = { device_id: "legacy-anonymous", ph: 7.2, turbidity: 0.2, temp: 20, tds: 190, conductivity: 400, do: 8, prediction: "Good" };
let runtime, base, admin, operator, worker, villageA, villageB, tankA, tankB, workerId, legacy;

async function api(method, route, token, body, headers = {}) {
  const response = await fetch(base + route, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  return { status: response.status, headers: response.headers,
    data: response.headers.get("content-type")?.includes("application/json") ? await response.json() : await response.text() };
}

async function check(status, method, route, token, body) {
  const result = await api(method, route, token, body);
  assert.equal(result.status, status, `${method} ${route}: ${JSON.stringify(result.data?.error ?? result.status)}`);
  return result.data;
}

function connectSocket(token) {
  const socket = io(base, { transports: ["websocket"], reconnection: false,
    auth: { token }, extraHeaders: { Origin: origin }, timeout: 3000, autoConnect: false });
  sockets.push(socket);
  return socket;
}

function nextEvent(socket, name) {
  return once(socket, name, { signal: AbortSignal.timeout(5000) }).then(([value]) => value);
}

before(async () => {
  const uri = process.env.TEST_MONGO_URI;
  assert(localMongoUri(uri) && /\/aquaalert_test(?:_|$)/.test(uri),
    "Set TEST_MONGO_URI to a loopback MongoDB database named aquaalert_test");
  Object.assign(process.env, {
    NODE_ENV: "test", MONGO_URI: `${uri}_${randomUUID().slice(0, 8)}`,
    JWT_SECRET: randomBytes(32).toString("hex"), PORT: "0", BIND_HOST: "127.0.0.1",
    CLIENT_ORIGIN: origin, ENABLE_LOCAL_DEMO: "true", ENABLE_TEST_EMAIL: "false",
    ML_URL: "http://127.0.0.1:1", MQTT_BROKER: "", MQTT_TOPIC: "",
  });
  runtime = await require("../src/server").start();
  base = `http://127.0.0.1:${runtime.server.address().port}`;
  const boot = { BOOTSTRAP_ADMIN_EMAIL: "initial@phase2.invalid", BOOTSTRAP_ADMIN_PASSWORD: password };
  const initial = await bootstrapAdmin(boot);
  assert.equal((await bootstrapAdmin(boot)).id, initial.id);
  await assert.rejects(bootstrapAdmin({ ...boot, BOOTSTRAP_ADMIN_EMAIL: "another@phase2.invalid" }), { status: 409 });
  await seedDemo(accounts);
  await seedDemo(accounts);
  await assert.rejects(seedDemo({ ...accounts, DEMO_WORKER_PASSWORD: randomBytes(20).toString("hex") }),
    /configured Worker demo password differs/);
  admin = (await check(200, "POST", "/api/auth/login", undefined, { email: boot.BOOTSTRAP_ADMIN_EMAIL, password })).token;
  operator = (await check(200, "POST", "/api/auth/login", undefined, { email: accounts.DEMO_OPERATOR_EMAIL, password: accounts.DEMO_OPERATOR_PASSWORD })).token;
  const auth = await check(200, "POST", "/api/auth/login", undefined, { email: accounts.DEMO_WORKER_EMAIL, password: accounts.DEMO_WORKER_PASSWORD });
  worker = auth.token;
  workerId = auth.user.id;
  [villageA, villageB, tankA, tankB] = await Promise.all([
    Village.findOne({ code: "DEMO-A" }), Village.findOne({ code: "DEMO-B" }),
    Tank.findOne({ code: "AQ-001" }), Tank.findOne({ code: "AQ-002" }),
  ]);
  legacy = await mongoose.connection.collection("readings").insertOne({ ...monitor, createdAt: new Date() });
});

after(async () => {
  for (const socket of sockets) socket.disconnect();
  try {
    if (runtime && localMongoUri(process.env.MONGO_URI) && /\/aquaalert_test(?:_[a-z0-9_-]+)?_[a-f0-9]{8}$/.test(process.env.MONGO_URI)) {
      await mongoose.connection.dropDatabase();
    }
  } finally {
    await runtime?.close();
  }
});

test("startup rejects missing JWT secret and local demo rejects non-loopback targets", () => {
  assert.throws(() => jwtSecret({}), /JWT_SECRET/);
  const child = spawnSync(process.execPath, [path.join(__dirname, "../src/server.js")], {
    env: { ...process.env, JWT_SECRET: "" }, encoding: "utf8", timeout: 5000,
  });
  assert.equal(child.status, 1);
  assert.match(child.stderr, /JWT_SECRET/);
  const baseEnv = { ...process.env, MQTT_BROKER: "mqtt://broker.example:1883", MQTT_TOPIC: "test" };
  assert.equal(localMqttEnabled(baseEnv), false);
  assert.equal(localMqttEnabled({ ...baseEnv, MQTT_BROKER: "mqtt://127.0.0.1:1883" }), true);
  assert.equal(localDemoEnabled({ ...baseEnv, NODE_ENV: "production" }), false);
  assert.equal(localDemoEnabled({ ...baseEnv, MONGO_URI: "mongodb://example.net/aquaalert_dev" }), false);
});

test("secure login, public registration rejection, and inactive account token invalidation", async () => {
  const info = await check(200, "GET", "/api/auth/me", admin);
  assert.equal(info.user.role, "Admin");
  assert(!Object.hasOwn(info.user, "password"));
  await check(401, "POST", "/api/auth/login", undefined, { email: accounts.DEMO_ADMIN_EMAIL, password: "incorrect" });
  await check(403, "POST", "/api/auth/register", undefined, { role: "Admin", email: "blocked@phase2.invalid" });
  await check(401, "GET", "/api/history");
  await check(401, "GET", "/api/devices/latest");
  await check(401, "GET", "/api/health");
  const user = await check(201, "POST", "/api/admin/users", admin, {
    name: "Temporary worker", role: "Worker", email: "tmp@phase2.invalid", password,
  });
  const temporary = await check(200, "POST", "/api/auth/login", undefined, { email: user.email, password });
  await check(200, "PATCH", `/api/admin/users/${user.id}`, admin, { active: false });
  await check(401, "POST", "/api/auth/login", undefined, { email: user.email, password });
  await check(401, "GET", "/api/auth/me", temporary.token);
  await check(200, "PATCH", `/api/admin/users/${user.id}`, admin, { active: true });
  await check(401, "GET", "/api/auth/me", temporary.token);
});

test("admin and operator registry authorization, search filters and cross-scope requests", async () => {
  const villages = await check(200, "GET", "/api/villages?q=Demo", admin);
  assert.equal(villages.total, 3);
  assert.equal((await check(200, "GET", "/api/villages", operator)).total, 1);
  await check(200, "GET", `/api/villages/${villageA.id}`, operator);
  await check(404, "GET", `/api/villages/${villageB.id}`, operator);
  assert.equal((await check(200, "GET", `/api/tanks?villageId=${villageB.id}`, operator)).total, 0);
  assert.equal((await check(200, "GET", `/api/devices?tankId=${tankB.id}`, operator)).total, 0);
  await check(403, "POST", "/api/villages", operator, {});
  await check(403, "GET", "/api/tanks", worker);
  await check(403, "GET", "/api/history", worker);
  await check(404, "GET", `/api/tanks/${tankB.id}`, worker);
  assert.equal((await check(200, "GET", "/api/villages?q=%5B", admin)).total, 0);
});

test("village, tank and device CRUD, immutability, credential rotation and archival", async () => {
  const input = { code: "DEMO-D", name: "Demo Village D", state: "Example", district: "Example", block: "Example", gramPanchayat: "Example", demo: true };
  await check(400, "POST", "/api/villages", admin, { ...input, latitude: 95 });
  const village = await check(201, "POST", "/api/villages", admin, input);
  await check(409, "POST", "/api/villages", admin, input);
  assert.equal((await check(200, "PATCH", `/api/villages/${village._id}`, admin, { name: "Demo D Renamed" })).name, "Demo D Renamed");
  const payload = { code: "AQ-004", name: "Demo Tank D", villageId: village._id };
  await check(400, "POST", "/api/tanks", admin, { ...payload, villageId: new mongoose.Types.ObjectId().toString() });
  const tank = await check(201, "POST", "/api/tanks", admin, payload);
  await check(409, "POST", "/api/tanks", admin, payload);
  await check(400, "PATCH", `/api/tanks/${tank._id}`, admin, { code: "AQ-005" });
  assert.equal((await check(200, "PATCH", `/api/tanks/${tank._id}`, admin, { name: "Renamed Tank D" })).code, "AQ-004");
  await check(409, "POST", `/api/villages/${village._id}/archive`, admin);
  const registration = { deviceId: "demo-d", name: "Demo device", tankId: tank._id, allowedOrigin: "software", mode: "normal" };
  const device = await check(201, "POST", "/api/devices", admin, registration);
  assert.equal(device.credential.length, 43);
  assert.equal(device.device.monitoringStatus, "awaiting");
  assert.equal(device.device.reportingIntervalSec, 3600);
  assert(!Object.hasOwn(device.device, "credentialVerifier"));
  await check(409, "POST", "/api/devices", admin, registration);
  await check(409, "POST", "/api/devices", admin, { ...registration, deviceId: "another-d" });
  await check(409, "POST", `/api/tanks/${tank._id}/archive`, admin);
  const deviceRoute = `/api/devices/${device.device._id}`;
  const rotated = await check(200, "POST", deviceRoute + "/rotate-credential", admin);
  assert.notEqual(rotated.credential, device.credential);
  const stored = await Device.findById(device.device._id).select("+credentialVerifier");
  assert.match(stored.credentialVerifier, /^[0-9a-f]{64}$/);
  assert(!JSON.stringify(await check(200, "GET", deviceRoute, admin)).includes(stored.credentialVerifier));
  assert.equal((await check(200, "PATCH", deviceRoute, admin, { mode: "critical", maintenance: true })).monitoringStatus, "maintenance");
  assert.equal((await check(201, "POST", "/api/simulate", admin, { deviceId: "demo-d", scenario: "good" })).tankId, tank._id);
  await check(200, "POST", deviceRoute + "/disable", admin);
  await check(200, "POST", `/api/tanks/${tank._id}/archive`, admin);
  await check(200, "POST", `/api/villages/${village._id}/archive`, admin);
  await check(410, "GET", "/api/public/tanks/AQ-004");
  await check(409, "POST", "/api/tanks", admin, { ...payload, villageId: villageA.id });
  assert.equal(await Reading.countDocuments({ tankId: tank._id }), 1);
});

test("public lookup, private-field projection, stale/unavailable state and tank-linked feedback", async () => {
  const list = await check(200, "GET", "/api/public/tanks?q=Demo+Village+A");
  assert.deepEqual(list.items.map((tank) => tank.code), ["AQ-001"]);
  const empty = await check(200, "GET", "/api/public/tanks/AQ-002");
  assert.equal(empty.status, "unavailable");
  assert.equal(empty.latestReading, null);
  await check(404, "GET", "/api/public/tanks/AQ-999");
  await check(404, "GET", "/api/public/devices/unknown");
  await check(201, "POST", "/api/simulate", admin, { scenario: "good" });
  const fresh = await check(200, "GET", "/api/public/devices/demo-device-a");
  assert.equal(fresh.freshness, "fresh");
  assert.equal(fresh.readingOrigin, "simulated");
  assert.deepEqual(Object.keys(fresh.latestReading).sort(), ["conductivity", "createdAt", "do", "ph", "prediction", "tds", "temp", "turbidity"]);
  assert(!/credential|operatorId|assignedWorker|villageId|tankId|confidence/.test(JSON.stringify(fresh)));
  await Device.updateOne({ deviceId: "demo-device-a" }, { lastMeasurementAt: new Date(0) });
  assert.equal((await check(200, "GET", "/api/public/tanks/AQ-001")).status, "stale");
  await Device.updateOne({ deviceId: "demo-device-a" }, { lastCommunicationAt: new Date(0) });
  assert.equal((await check(200, "GET", "/api/public/tanks/AQ-001")).monitoringStatus, "offline");
  const feedback = await check(201, "POST", "/api/public/tanks/AQ-001/feedback", undefined, {
    name: "Demo reporter", issueType: "Leakage", description: "Demonstration complaint",
  });
  assert.equal(String((await Feedback.findById(feedback.id)).tankId), tankA.id);
  assert.deepEqual(Object.keys(feedback).sort(), ["id", "message"]);
});

test("authenticated live events are scoped, worker receives only their assignment", async () => {
  const rejected = connectSocket();
  const error = nextEvent(rejected, "connect_error");
  rejected.connect();
  assert.match((await error).message, /Authentication/);
  const [adminSocket, operatorSocket, workerSocket] = [admin, operator, worker].map(connectSocket);
  await Promise.all([adminSocket, operatorSocket, workerSocket].map((socket) => {
    const connected = nextEvent(socket, "connect");
    socket.connect();
    return connected;
  }));
  const operatorEvents = [];
  const workerReadings = [];
  operatorSocket.on("reading", (reading) => operatorEvents.push(reading));
  workerSocket.on("reading", (reading) => workerReadings.push(reading));
  const visible = nextEvent(operatorSocket, "reading");
  await check(201, "POST", "/api/simulate", admin, { scenario: "poor", deviceId: "demo-device-a" });
  assert.equal((await visible).tankId, tankA.id);
  const other = nextEvent(adminSocket, "reading");
  await check(201, "POST", "/api/simulate", admin, { scenario: "good", deviceId: "demo-device-c" });
  assert.notEqual((await other).tankId, tankA.id);
  const alert = await Alert.findOne({ tankId: tankA._id });
  assert(alert, "A poor reading generated an alert");
  await check(404, "GET", `/api/alerts/${alert.id}`, worker);
  await check(200, "PATCH", `/api/alerts/${alert.id}/ack`, admin);
  const assignment = nextEvent(workerSocket, "incidentAssignment");
  await check(200, "PATCH", `/api/alerts/${alert.id}/assignment`, admin, { workerId });
  assert.equal((await assignment)._id, alert.id);
  await check(200, "GET", `/api/alerts/${alert.id}`, worker);
  const workerTank = await check(200, "GET", `/api/tanks/${tankA.id}`, worker);
  assert.equal(workerTank.villageName, villageA.name);
  assert(!Object.hasOwn(workerTank, "advisory"));
  await check(404, "GET", `/api/tanks/${tankB.id}`, worker);
  assert(operatorEvents.every((reading) => reading.tankId === tankA.id));
  assert.equal(workerReadings.length, 0);
  assert((await check(200, "GET", "/api/readings", operator)).items.every((reading) => reading.tankId === tankA.id));
  assert.match(await check(200, "GET", "/api/export.csv", admin), /^timestamp,ph,turbidity/);
});

test("seed idempotency, indexes, and legacy report preserve existing records", async () => {
  assert.equal(await User.countDocuments({ demo: true }), 3);
  assert.equal(await Village.countDocuments({ code: { $in: ["DEMO-A", "DEMO-B", "DEMO-C"] } }), 3);
  assert.equal(await Device.countDocuments({ deviceId: { $in: ["demo-device-a", "demo-device-b", "demo-device-c"] } }), 3);
  const indexes = await Device.collection.indexes();
  assert(indexes.some((index) => index.unique && index.partialFilterExpression?.status === "active"));
  const before = await mongoose.connection.collection("readings").findOne({ _id: legacy.insertedId });
  const report = await legacyMappingReport();
  assert(report.dryRun && report.unmatchedReadings >= 1);
  assert.deepEqual(await mongoose.connection.collection("readings").findOne({ _id: legacy.insertedId }), before);
  assert((await check(200, "GET", "/api/history", admin)).some((reading) => reading._id === String(legacy.insertedId)));
});

test("workspace overview, history, report and export keep village scope", async () => {
  const overviewRoute = "/api/overview";
  const adminView = await check(200, "GET", overviewRoute, admin);
  assert(adminView.tanks.some((tank) => tank.code === "AQ-002"));
  const operatorView = await check(200, "GET", overviewRoute, operator);
  assert.deepEqual(operatorView.tanks.map((tank) => tank.code), ["AQ-001"]);
  assert(operatorView.tanks[0].reading);
  assert(!JSON.stringify(operatorView).includes("credentialVerifier"));
  await check(403, "GET", overviewRoute, worker);
  const own = "?tankId=" + tankA.id;
  const foreign = "?tankId=" + tankB.id;
  assert((await check(200, "GET", "/api/readings" + own, operator)).total > 0);
  assert.equal((await check(200, "GET", "/api/readings" + foreign, operator)).total, 0);
  assert.equal((await check(200, "GET", "/api/reports" + foreign, operator)).trend.length, 0);
  assert.equal((await check(200, "GET", "/api/export.csv" + foreign, operator)).trim().split("\n").length, 1);
  await check(400, "GET", "/api/reports?from=invalid", admin);
  await check(201, "POST", "/api/public/tanks/AQ-001/feedback", undefined, {
    name: "Demo reporter", issueType: "Unusual smell", description: "Demonstration concern",
  });
});

test("authenticated telemetry validates packets, isolates origin and deduplicates concurrent retries", async () => {
  const device = await Device.findOne({ deviceId: "demo-device-b" });
  const route = "/api/devices/" + device.id;
  const upload = "/api/ingest/readings";
  const config = "/api/ingest/config?deviceId=demo-device-b";
  const { credential } = await check(200, "POST", route + "/rotate-credential", admin);
  const normal = { ph: 7.2, turbidity: 0.2, temp: 20, tds: 190, conductivity: 400, do: 8 };
  const packet = { deviceId: device.deviceId, readingId: "demo-report-001", measuredAt: new Date().toISOString(),
    firmwareVersion: "aa-wokwi-5.0", mode: "demo", origin: "wokwi", reason: "scheduled", values: normal };
  await check(401, "POST", upload, undefined, packet);
  assert.equal((await api("POST", upload, credential, packet, { "X-Forwarded-Proto": "https" })).status, 403);
  await check(401, "POST", upload, randomBytes(32).toString("base64url"), packet);
  await check(403, "POST", upload, credential, { ...packet, origin: "physical" });
  await check(400, "POST", upload, credential, { ...packet, tankId: tankA.id });
  await check(400, "POST", upload, credential, { ...packet, values: { ...normal, ph: 15 } });
  await check(400, "POST", upload, credential, { ...packet, values: { ...normal, do: null } });
  await check(400, "POST", upload, credential, { ...packet, values: { ...normal, conductivity: 4000 } });
  await check(400, "POST", upload, credential, { ...packet, measuredAt: new Date(Date.now() + 120000).toISOString() });
  await check(400, "POST", upload, credential, { ...packet, measuredAt: "2024-02-30T10:00:00Z" });
  await check(400, "POST", upload, credential, { ...packet, measuredAt: "2024-02-29T10:00:00Z" });
  const paired = await Promise.all([api("POST", upload, credential, packet), api("POST", upload, credential, packet)]);
  assert.deepEqual(paired.map((item) => item.status).sort(), [200, 201]);
  assert.equal(paired[0].data.id, paired[1].data.id);
  await check(409, "POST", upload, credential, { ...packet, values: { ...normal, ph: 8 } });
  assert.equal(await Reading.countDocuments({ deviceRef: device.id, readingId: packet.readingId }), 1);
  const stored = await Reading.findById(paired[0].data.id);
  assert.equal(String(stored.tankId), tankB.id);
  assert.equal(stored.origin, "wokwi");
  assert.equal(stored.source, "rules");
  assert.equal(stored.decisionSource, "fallback");
  assert.equal(stored.measuredAt.toISOString(), packet.measuredAt);
  assert(stored.receivedAt >= stored.measuredAt);
  assert.equal(stored.firmwareVersion, packet.firmwareVersion);
  assert.equal(stored.monitoringMode, "demo");
  const abnormal = [
    ["ph", { ph: 5.8 }], ["turbidity", { turbidity: 12 }], ["tds", { tds: 1200 }],
    ["multiple", { ph: 9.8, turbidity: 12, tds: 1200 }],
  ];
  for (const [name, values] of abnormal) {
    const result = await check(201, "POST", upload, credential, { ...packet, readingId: "older-" + name,
      measuredAt: new Date(+stored.measuredAt - 60000).toISOString(), reason: "transition", values: { ...normal, ...values } });
    assert.equal(result.prediction, "Poor");
  }
  assert.equal(await Alert.countDocuments({ tankId: tankB.id }), 0);
  const publicView = await check(200, "GET", "/api/public/tanks/AQ-002");
  assert.equal(publicView.status, "normal");
  assert.equal(publicView.latestReading.measuredAt, packet.measuredAt);
  assert(!/payloadFingerprint|credential|readingId/.test(JSON.stringify(publicView)));
  const dashboard = await check(200, "GET", "/api/overview", admin);
  assert.equal(dashboard.tanks.find((item) => item.code === "AQ-002").reading.readingId, packet.readingId);
  assert(!JSON.stringify(dashboard).includes("payloadFingerprint"));
  const recovery = await check(201, "POST", upload, credential, { ...packet, readingId: "recovery-001",
    measuredAt: new Date().toISOString(), reason: "transition" });
  assert.equal(recovery.prediction, "Good");

  for (const [mode, sample, report] of [["normal", 300, 3600], ["critical", 60, 300]]) {
    await check(200, "PATCH", route, admin, { mode });
    const settings = await check(200, "GET", config, credential);
    assert.deepEqual([settings.mode, settings.samplingIntervalSec, settings.reportingIntervalSec], [mode, sample, report]);
    assert.equal(settings.rulesVersion, "aquaalert-operational-v1");
    await check(200, "PATCH", route, admin, { mode, samplingIntervalSec: 2, reportingIntervalSec: 6 });
    const shortened = await check(200, "GET", config, credential);
    assert.deepEqual([shortened.samplingIntervalSec, shortened.reportingIntervalSec], [2, 6]);
  }
  await Device.updateOne({ _id: device.id }, { lastMeasurementAt: new Date(0), lastCommunicationAt: new Date(0) });
  assert.equal((await check(200, "GET", "/api/public/tanks/AQ-002")).monitoringStatus, "offline");
  await check(200, "GET", config, credential);
  assert.equal((await check(200, "GET", "/api/public/tanks/AQ-002")).monitoringStatus, "stale");
  const rotated = await check(200, "POST", route + "/rotate-credential", admin);
  await check(401, "POST", upload, credential, packet);
  await check(200, "GET", config, rotated.credential);
  await check(200, "POST", route + "/disable", admin);
  await check(401, "POST", upload, rotated.credential, packet);
});

test("Phase 6 sensor incidents deduplicate and complete scoped maintenance with verified recovery", async () => {
  const { createServer } = require("node:http");
  const model = createServer((_req, res) => res.setHeader("Content-Type", "application/json")
    .end(JSON.stringify({ prediction: "Good", confidence: 90, probabilities: { Good: 90, Moderate: 8, Poor: 2 }, modelVersion: "test-contract" })));
  await once(model.listen(0, "127.0.0.1"), "listening");
  const previousModel = process.env.ML_URL;
  process.env.ML_URL = "http://127.0.0.1:" + model.address().port;
  process.env.INCIDENT_RECOVERY_READINGS = "2";
  try {
    const createTank = async (code, villageId) => check(201, "POST", "/api/tanks", admin, {
      name: "Lifecycle test tank", code, villageId, demo: true, latitude: 31.2, longitude: 75.3,
    });
    const home = await createTank("AQ-680", villageA.id);
    const other = await createTank("AQ-681", villageB.id);
    const register = (tag, tankId) => check(201, "POST", "/api/devices", admin, {
      deviceId: tag, name: "Lifecycle test monitor", allowedOrigin: "wokwi", tankId, demo: true, mode: "demo",
    });
    const a = await register("lifecycle-a", home._id);
    const b = await register("lifecycle-b", other._id);
    const baseValues = { ph: 7.4, turbidity: 0.3, temp: 22, tds: 200, conductivity: 400, do: 8 };
    let index = 0;
    const packet = (fixture, values, stamp = new Date()) => ({
      deviceId: fixture.device.deviceId, readingId: "phase6-reading-" + ++index, measuredAt: stamp.toISOString(),
      firmwareVersion: "aa-wokwi-5.0", mode: "demo", origin: "wokwi", reason: "scheduled", values: { ...baseValues, ...values },
    });
    const deliver = (fixture, payload, status = 201) => check(status, "POST", "/api/ingest/readings", fixture.credential, payload);
    const pending = await deliver(a, packet(a, { ph: 6.2 }));
    assert.equal(pending.prediction, "Moderate");
    const duplicatePacket = packet(a, { ph: 6.1 });
    const raced = await Promise.all([api("POST", "/api/ingest/readings", a.credential, duplicatePacket),
      api("POST", "/api/ingest/readings", a.credential, duplicatePacket)]);
    assert.deepEqual(raced.map(({ status }) => status).sort(), [200, 201]);
    await deliver(a, packet(a, { ph: 5.4 }));
    await deliver(b, packet(b, { ph: 5.4 }));
    await deliver(a, packet(a, { turbidity: 12 }, new Date(Date.now() - 2000)));
    const queryRoute = "/api/alerts?tankId=" + home._id;
    const items = await check(200, "GET", queryRoute, admin);
    assert.equal(items.length, 1);
    const incident = items[0];
    const step = (status, action, role, body = {}) => check(status, "PATCH", "/api/alerts/" + incident._id + "/" + action, role, body);
    assert.equal(incident.occurrences, 3);
    assert.equal(incident.level, "Poor");
    assert.deepEqual(incident.parameters, ["ph"]);
    assert.equal(incident.condition, "ph:low");
    assert.equal(incident.thresholds.version, "aquaalert-operational-v1");
    assert.equal(incident.audit.filter(({ action }) => action === "escalated").length, 1);
    const publicRoute = "/api/public/tanks/AQ-680";
    const citizen = await check(200, "GET", publicRoute);
    assert.equal(citizen.maintenanceStatus, "abnormality_detected");
    assert.deepEqual(citizen.parameters.ph, { direction: "low", severity: "critical" });
    assert.equal((await check(200, "GET", "/api/alerts?tankId=" + other._id, operator)).length, 0);
    await step(403, "ack", operator);
    await step(409, "assignment", admin, { workerId });
    await step(404, "start", worker);
    assert.equal((await step(200, "ack", admin)).status, "acknowledged");
    assert.equal((await step(200, "assignment", admin, { workerId })).status, "assigned");
    const workerNotice = (await check(200, "GET", "/api/notifications", worker)).items.find((e) => e.incidentId === incident._id);
    assert.equal(workerNotice.action, "assigned");
    await check(200, "PATCH", "/api/notifications/" + workerNotice._id + "/read", worker);
    const adminNotice = (await check(200, "GET", "/api/notifications", admin)).items.find((e) => e._id === workerNotice._id);
    assert.equal(adminNotice.readAt, null);
    assert((await check(200, "GET", "/api/notifications", worker)).items.find((e) => e._id === workerNotice._id).readAt);
    const otherAlert = (await check(200, "GET", "/api/alerts?tankId=" + other._id, admin))[0];
    const outside = (await check(200, "GET", "/api/notifications", admin)).items.find((e) => e.incidentId === otherAlert._id);
    await check(404, "PATCH", "/api/notifications/" + outside._id + "/read", operator);
    await check(404, "PATCH", "/api/notifications/" + outside._id + "/read", worker);
    await step(403, "start", admin);
    assert.equal((await step(200, "start", worker)).status, "in_progress");
    await step(200, "notes", worker, { kind: "investigation", note: "Checked the monitored inlet." });
    await step(409, "submit", worker);
    await step(200, "notes", worker, { kind: "correction", note: "Isolated and inspected the inlet." });
    assert.equal((await step(200, "submit", worker)).status, "awaiting_verification");
    await step(409, "resolve", admin, { note: "No evidence yet." });
    process.env.ML_URL = "http://127.0.0.1:1";
    await deliver(a, packet(a));
    await step(409, "resolve", admin, { note: "Rules-only normal." });
    process.env.ML_URL = "http://127.0.0.1:" + model.address().port;
    await deliver(a, packet(a));
    await step(409, "resolve", admin, { note: "Only one suitable measurement." });
    await deliver(a, packet(a));
    assert.equal((await check(200, "GET", publicRoute)).maintenanceStatus, "verification_pending");
    const notices = (await check(200, "GET", "/api/notifications", admin)).items.filter((e) => e.incidentId === incident._id);
    assert(notices.some((e) => e.action === "submitted") && notices.some((e) => e.action === "recovery_detected"));
    await Device.updateOne({ _id: a.device._id }, { lastCommunicationAt: new Date(0), lastMeasurementAt: new Date(0) });
    const offline = await check(200, "GET", publicRoute);
    assert.equal(offline.monitoringStatus, "offline");
    assert.equal(offline.status, "stale");
    await step(409, "resolve", admin, { note: "Device is offline." });
    await deliver(a, packet(a));
    const resolved = await step(200, "resolve", admin, { note: "Verified two fresh normal readings." });
    assert.equal(resolved.status, "resolved");
    assert.equal(resolved.resolutionReadings.length, 2);
    assert(resolved.audit.some((entry) => entry.action === "correction" && entry.actor === workerId));
    const publicResolved = await check(200, "GET", publicRoute);
    assert.equal(publicResolved.maintenanceStatus, "condition_resolved");
    assert(!/workerId|audit|inlet|Verified two/.test(JSON.stringify(publicResolved)));
    assert.equal((await check(200, "GET", "/api/alerts?status=resolved&tankId=" + home._id, worker)).length, 1);
    assert.equal((await step(200, "reopen", admin, { note: "Recheck requested." })).status, "in_progress");
    assert.equal((await check(200, "GET", publicRoute)).maintenanceStatus, "maintenance_in_progress");
    await step(409, "submit", worker);
    const backupPassword = randomBytes(20).toString("hex");
    const backup = await check(201, "POST", "/api/admin/users", admin, {
      name: "Backup maintenance worker", email: "backup@phase6.invalid", password: backupPassword, role: "Worker",
    });
    const backupSession = await check(200, "POST", "/api/auth/login", undefined, { email: backup.email, password: backupPassword });
    const reassigned = await step(200, "assignment", admin, { workerId: backup.id });
    assert.equal(reassigned.status, "assigned");
    assert.equal(reassigned.audit.at(-1).action, "reassigned");
    await step(404, "start", worker);
    await step(200, "start", backupSession.token);
    await step(200, "assignment", admin, { workerId: null });
    await step(404, "notes", worker, { kind: "investigation", note: "Out of scope." });
    await check(404, "GET", "/api/alerts/" + incident._id, worker);
    const feedback = await check(201, "POST", publicRoute + "/feedback", undefined, { name: "Test resident",
      issueType: "Unusual smell", description: "An observation separate from the device." });
    await check(403, "PATCH", "/api/feedback/" + feedback.id + "/status", operator, { status: "reviewing" });
    const reviewed = await check(200, "PATCH", "/api/feedback/" + feedback.id + "/status", admin, { status: "reviewing" });
    assert.equal(reviewed._id, feedback.id);
    assert.equal(reviewed.status, "reviewing");
    assert.equal((await check(200, "GET", queryRoute, admin)).length, 1);
    const rotated = await check(200, "POST", "/api/devices/" + a.device._id + "/rotate-credential", admin);
    await deliver(a, packet(a), 401);
    await check(200, "GET", "/api/ingest/config?deviceId=lifecycle-a", rotated.credential);
    const rotatedDevice = { ...a, credential: rotated.credential };
    await deliver(rotatedDevice, packet(a, { ph: 5.6, turbidity: 9 }));
    assert.deepEqual((await check(200, "GET", queryRoute, admin)).map(({ condition }) => condition).sort(),
      ["ph:low", "turbidity:high"]);
  } finally {
    process.env.ML_URL = previousModel;
    delete process.env.INCIDENT_RECOVERY_READINGS;
    await new Promise((resolve) => model.close(resolve));
  }
});

test("admin updates actual staff identities and resets credentials without losing the role scope", async () => {
  const password = randomBytes(20).toString("hex");
  const record = await check(201, "POST", "/api/admin/users", admin, {
    name: "Registry Operator", email: "registry-operator@phase.invalid", role: "Operator", password,
  });
  const route = "/api/admin/users/" + record.id;
  const initial = await check(200, "POST", "/api/auth/login", undefined, { email: record.email, password });
  await check(403, "PATCH", route, operator, { name: "Unpermitted" });
  const edited = await check(200, "PATCH", route, admin, { name: "Registered Operator", email: " New.Operator@phase.invalid " });
  assert.equal(edited.email, "new.operator@phase.invalid");
  assert.equal(edited.name, "Registered Operator");
  await check(401, "GET", "/api/auth/me", initial.token);
  const token = (await check(200, "POST", "/api/auth/login", undefined, { email: edited.email, password })).token;
  const reset = route + "/reset-password";
  await check(403, "POST", reset, operator, { password });
  await check(400, "POST", reset, admin, { password: "short" });
  const nextPassword = randomBytes(20).toString("hex");
  await check(204, "POST", reset, admin, { password: nextPassword });
  await check(401, "GET", "/api/auth/me", token);
  await check(401, "POST", "/api/auth/login", undefined, { email: edited.email, password });
  const nextToken = (await check(200, "POST", "/api/auth/login", undefined, { email: edited.email, password: nextPassword })).token;
  const village = await check(201, "POST", "/api/villages", admin, { code: "OPS-01", name: "Operations Village",
    state: "Punjab", district: "Jalandhar", block: "Central", gramPanchayat: "Operations", operatorId: record.id, demo: false });
  const physical = await check(201, "POST", "/api/tanks", admin, { code: "AQ-901", name: "Operations Tank", villageId: village._id, demo: false });
  assert.equal(physical.demo, false);
  assert.equal((await check(200, "GET", "/api/villages", nextToken)).total, 1);
  const registered = await check(201, "POST", "/api/devices", admin, { deviceId: "ops-901", name: "Physical monitor", allowedOrigin: "physical", tankId: physical._id });
  assert.equal(registered.device.demo, false);
  await check(403, "GET", "/api/ingest/config?deviceId=ops-901", registered.credential);
  await check(400, "POST", "/api/devices", admin, { deviceId: "ops-fake", name: "Software fixture", allowedOrigin: "software", tankId: physical._id });
  await check(404, "POST", "/api/simulate", admin, { deviceId: "ops-901", scenario: "good" });
  await check(200, "PATCH", route, admin, { active: false });
  await check(401, "GET", "/api/auth/me", nextToken);
  await check(401, "POST", "/api/auth/login", undefined, { email: edited.email, password: nextPassword });
  assert.equal((await check(200, "GET", "/api/public/tanks/AQ-901")).readingOrigin, null);
});

test("staff can update their profiles, change passwords and provision a separate administrator", async () => {
  const initialPassword = randomBytes(20).toString("hex");
  const newPassword = randomBytes(20).toString("hex");
  const adminProfile = await check(200, "GET", "/api/auth/me", admin);
  const personal = { name: "Personal administrator", email: "personal-admin@phase.invalid", role: "Admin", password: initialPassword };
  await check(403, "POST", "/api/admin/users", operator, { ...personal, currentPassword: password });
  await check(400, "POST", "/api/admin/users", admin, personal);
  await check(403, "POST", "/api/admin/users", admin, { ...personal, currentPassword: "wrong-password" });
  const createdAdmin = await check(201, "POST", "/api/admin/users", admin, { ...personal, currentPassword: password });
  assert.equal(createdAdmin.demo, false);
  assert.deepEqual(await check(200, "GET", "/api/auth/me", admin), adminProfile);

  for (const role of ["Admin", "Operator", "Worker"]) {
    const record = role === "Admin" ? createdAdmin : await check(201, "POST", "/api/admin/users", admin, {
      name: "Profile " + role, email: "profile-" + role.toLowerCase() + "@phase.invalid", role, password: initialPassword,
    });
    const login = await check(200, "POST", "/api/auth/login", undefined, { email: record.email, password: initialPassword });
    const token = login.token;
    await check(400, "PATCH", "/api/auth/me", token, { name: "Unauthorised", email: record.email, role: "Admin" });
    const name = "Updated " + role;
    const nameOnly = await check(200, "PATCH", "/api/auth/me", token, { name, email: record.email });
    assert.equal(nameOnly.user.name, name);
    assert.equal(nameOnly.user.role, role);
    await check(409, "PATCH", "/api/auth/me", token, { name, email: adminProfile.user.email, currentPassword: initialPassword });
    const email = "updated-" + role.toLowerCase() + "@phase.invalid";
    await check(403, "PATCH", "/api/auth/me", token, { name, email, currentPassword: "wrong-password" });
    const newProfile = await check(200, "PATCH", "/api/auth/me", token, { name, email: " " + email.toUpperCase() + " ", currentPassword: initialPassword });
    assert.deepEqual([newProfile.user.name, newProfile.user.email, newProfile.user.role], [name, email, role]);
    const change = "/api/auth/me/change-password";
    await check(400, "POST", change, token, { currentPassword: initialPassword, newPassword, confirmation: "mismatch" });
    await check(403, "POST", change, token, { currentPassword: "wrong-password", newPassword, confirmation: newPassword });
    const body = { currentPassword: initialPassword, newPassword, confirmation: newPassword };
    const attempts = await Promise.all([api("POST", change, token, body), api("POST", change, token, body)]);
    assert.deepEqual(attempts.map(({ status }) => status).sort(), [200, 401]);
    const replacement = attempts.find(({ status }) => status === 200).data;
    await check(401, "GET", "/api/auth/me", token);
    assert.equal((await check(200, "GET", "/api/auth/me", replacement.token)).user.email, email);
    await check(200, "POST", "/api/auth/login", undefined, { email, password: newPassword });
    if (role === "Worker") await check(401, "POST", "/api/auth/login", undefined, { email, password: initialPassword });
  }
});

test("freshness uses reporting interval, and login rate limiting applies", async () => {
  const hourly = new Device({ reportingIntervalSec: 3600, lastCommunicationAt: new Date(Date.now() - 45 * 60000),
    lastMeasurementAt: new Date(Date.now() - 45 * 60000) });
  assert.equal(publicDevice(hourly).monitoringStatus, "online");
  for (let index = 0; index < 11; index++) {
    await check(200, "POST", "/api/auth/login", undefined, { email: accounts.DEMO_WORKER_EMAIL, password: accounts.DEMO_WORKER_PASSWORD });
  }
  for (let index = 0; index < 10; index++) {
    const result = await api("POST", "/api/auth/login", undefined, {});
    assert([400, 429].includes(result.status));
  }
  const limited = await api("POST", "/api/auth/login", undefined, {});
  assert.equal(limited.status, 429);
  assert(limited.headers.has("retry-after"));
});
