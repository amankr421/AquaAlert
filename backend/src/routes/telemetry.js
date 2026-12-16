const { createHash, timingSafeEqual } = require("node:crypto");
const { Router } = require("express");
const Reading = require("../models/Reading");
const { fail, rateLimit, wrap } = require("../http");
const { localDemoEnabled } = require("../config");
const { predict } = require("../services/ml");
const { FIELDS, validate, publishReading } = require("../services/pipeline");
const { RULES_VERSION, LIMITS, SEVERE } = require("../services/rules");
const { Device, Tank, deviceCode, credentialVerifier, mutate } = require("../services/registry");

const telemetryRouter = Router();
const modes = ["demo", "normal", "critical"];
const reasons = ["scheduled", "transition", "manual"];
const packetKeys = ["deviceId", "readingId", "measuredAt", "firmwareVersion", "mode", "origin", "reason", "values"];
const browserKeys = new Set([...packetKeys, "sampleAgeMs"]);
const roster = new Set(packetKeys);
const wokwiMax = { ph: 14, turbidity: 20, temp: 50, tds: 2000, conductivity: 3000, do: 16 };
const futureToleranceMs = 60000;
const maxAgeMs = 7 * 24 * 60 * 60 * 1000;

function secureTransport(req, _res, next) {
  const forwarded = ["forwarded", "x-forwarded-for", "x-forwarded-proto"].some((header) => req.get(header));
  const isolatedDemo = !forwarded && localDemoEnabled() &&
    ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress);
  if (!req.secure && !isolatedDemo) fail(403, "HTTPS is required");
  next();
}

function bearer(req) {
  const token = req.get("authorization")?.match(/^Bearer ([\w-]{43})$/i)?.[1];
  if (!token) fail(401, "Invalid device credentials");
  return credentialVerifier(token);
}

async function authenticate(deviceId, verifier) {
  const device = await Device.findOne({ deviceId }).select("+credentialVerifier").lean();
  const expected = /^[a-f0-9]{64}$/i.test(device?.credentialVerifier || "") ? device.credentialVerifier : "0".repeat(64);
  if (!timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(verifier, "hex")) || device?.status !== "active") {
    fail(401, "Invalid device credentials");
  }
  return device;
}

function readPacket(body, browserSession) {
  const allowed = browserSession ? browserKeys : roster;
  if (!body || typeof body !== "object" || Array.isArray(body) ||
      Object.keys(body).some((key) => !allowed.has(key)) || packetKeys.some((key) => !Object.hasOwn(body, key))) {
    fail(400, "Unexpected or missing telemetry fields");
  }
  const deviceId = deviceCode(body.deviceId, "device ID");
  if (typeof body.readingId !== "string" || !/^[A-Za-z0-9_-]{8,80}$/.test(body.readingId)) fail(400, "Invalid reading ID");
  if (typeof body.firmwareVersion !== "string" || !/^[\w.+-]{1,48}$/.test(body.firmwareVersion)) fail(400, "Invalid firmware version");
  if (!modes.includes(body.mode) || !reasons.includes(body.reason) || !["wokwi", "software", "physical"].includes(body.origin)) {
    fail(400, "Invalid telemetry mode, origin or reason");
  }
  const stamp = body.measuredAt;
  if (typeof stamp !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(stamp)) fail(400, "Invalid UTC measurement timestamp");
  const measuredAt = new Date(stamp);
  if (!Number.isFinite(+measuredAt) || measuredAt.toISOString() !== (stamp.includes(".") ? stamp : stamp.replace("Z", ".000Z"))) {
    fail(400, "Invalid UTC measurement timestamp");
  }
  const values = body.values;
  if (!values || Object.keys(values).length !== FIELDS.length || FIELDS.some((field) => !Object.hasOwn(values, field)) || validate(values).length) {
    fail(400, "All six sensor values must be valid numbers");
  }
  if (body.origin === "wokwi" && FIELDS.some((field) => values[field] < 0 || values[field] > wokwiMax[field])) {
    fail(400, "Sensor value outside its Wokwi simulation range");
  }
  const ordered = Object.fromEntries(FIELDS.map((field) => [field, values[field]]));
  const fingerprint = createHash("sha256").update(JSON.stringify([
    measuredAt, body.firmwareVersion, body.mode, body.origin, body.reason, ordered,
  ])).digest("hex");
  const sampleAgeMs = body.sampleAgeMs;
  if (Object.hasOwn(body, "sampleAgeMs") && (!Number.isSafeInteger(sampleAgeMs) || sampleAgeMs < 0)) {
    fail(400, "Invalid Wokwi sample age");
  }
  return { deviceId, readingId: body.readingId, measuredAt, sampleAgeMs, firmwareVersion: body.firmwareVersion,
    mode: body.mode, origin: body.origin, reason: body.reason, values: ordered, fingerprint };
}

async function getTank(device, origin, secure) {
  if (device.allowedOrigin !== origin) fail(403, "Device is not registered for that origin");
  if (origin === "physical" && !secure) fail(403, "Physical device telemetry requires HTTPS");
  const tank = await Tank.findOne({ _id: device.tankId, status: "active" }).select("code villageId demo latitude longitude").lean();
  if (!tank) fail(409, "Assign an active tank to the device");
  if (tank.demo !== device.demo || (origin !== "physical" && !tank.demo)) fail(403, "Telemetry is not allowed for this tank");
  return tank;
}

function configuration(device) {
  return {
    origin: device.allowedOrigin, mode: device.mode,
    samplingIntervalSec: device.samplingIntervalSec, reportingIntervalSec: device.reportingIntervalSec,
    rulesVersion: RULES_VERSION, limits: LIMITS, severe: SEVERE,
  };
}

async function markContact(device, receivedAt, reading, session) {
  const filter = { _id: device._id, status: "active", tankId: device.tankId, credentialVerifier: device.credentialVerifier };
  const contact = { lastCommunicationAt: receivedAt, lastAuthenticatedCommunicationAt: receivedAt };
  const assignedReading = reading && String(reading.tankId) === String(device.tankId) &&
    (!device.assignmentChangedAt || reading.measuredAt >= device.assignmentChangedAt);
  // A replay can keep the authenticated session active without advancing telemetry.
  if (assignedReading && reading.receivedAt) contact.lastTelemetryAt = reading.receivedAt;
  if (session) {
    filter["wokwiSession.requestId"] = session.requestId;
    filter["wokwiSession.leaseId"] = session.leaseId;
    contact["wokwiSession.lastSeenAt"] = receivedAt;
  }
  await Device.updateOne(filter, { $max: contact });
  if (assignedReading) {
    await Device.updateOne({
      ...filter,
      $or: [{ lastMeasurementAt: null }, { lastMeasurementAt: { $lte: reading.measuredAt } }],
    }, { $set: { lastMeasurementAt: reading.measuredAt, firmwareVersion: reading.firmwareVersion } });
  }
}

async function duplicate(device, packet, receivedAt, session) {
  const existing = await Reading.findOne({ deviceRef: device._id, readingId: packet.readingId }).select("+payloadFingerprint");
  if (!existing) return null;
  if (existing.payloadFingerprint !== packet.fingerprint) fail(409, "Reading ID already belongs to another payload");
  await markContact(device, receivedAt, existing, session);
  return { reading: existing, device, duplicate: true };
}

telemetryRouter.use(secureTransport, rateLimit(240, 60000));
telemetryRouter.get("/config", wrap(async (req, res) => {
  const verifier = bearer(req);
  const id = deviceCode(req.query.deviceId, "device ID");
  const device = await authenticate(id, verifier);
  await getTank(device, device.allowedOrigin, req.secure);
  await markContact(device, new Date());
  res.json(configuration(device));
}));

async function ingestReading(req, res, authenticateDevice, session) {
  const receivedAt = new Date();
  const packet = readPacket(req.body, Boolean(session));
  if (session && (packet.origin !== "wokwi" || packet.mode !== "demo")) fail(403, "Wokwi sessions accept demo telemetry only");
  const initial = await authenticateDevice(packet.deviceId);
  const originTank = await getTank(initial, packet.origin, req.secure);
  let result = await duplicate(initial, packet, receivedAt, session);
  if (!result) {
    const age = +receivedAt - +packet.measuredAt;
    if (age < -futureToleranceMs || age > maxAgeMs) fail(400, "Measurement timestamp is too far in the future or past");
    const clockAdjusted = session && packet.sampleAgeMs !== undefined;
    if (clockAdjusted && packet.sampleAgeMs > 10_000) fail(422, "Wokwi sample aged out before transmission");
    const measuredAt = clockAdjusted ? new Date(+receivedAt - packet.sampleAgeMs) : packet.measuredAt;
    if (initial.assignmentChangedAt && measuredAt < initial.assignmentChangedAt) fail(409, "Measurement predates the current assignment");
    const decision = await predict(packet.values);
    result = await mutate(async () => {
      const device = await authenticateDevice(packet.deviceId);
      const tank = await getTank(device, packet.origin, req.secure);
      if (String(tank._id) !== String(originTank._id) ||
          (device.assignmentChangedAt && measuredAt < device.assignmentChangedAt)) fail(409, "The device assignment changed");
      const prior = await duplicate(device, packet, receivedAt, session);
      if (prior) return prior;
      let reading;
      try {
        reading = await Reading.create({
          ...packet.values, ...decision, device_id: packet.deviceId, deviceRef: device._id,
          tankId: tank._id, villageId: tank.villageId, latitude: tank.latitude, longitude: tank.longitude,
          readingId: packet.readingId, measuredAt, receivedAt, firmwareVersion: packet.firmwareVersion,
          ...(clockAdjusted && { simulatorMeasuredAt: packet.measuredAt }),
          monitoringMode: packet.mode, origin: packet.origin, reportReason: packet.reason,
          payloadFingerprint: packet.fingerprint,
        });
      } catch (error) {
        if (error.code !== 11000) throw error;
        const raced = await duplicate(device, packet, receivedAt, session);
        if (!raced) throw error;
        return raced;
      }
      await markContact(device, receivedAt, reading, session);
      return { device, reading, tankCode: tank.code, duplicate: false };
    });
  }
  await publishReading(result.reading, result.tankCode, result.duplicate);
  res.status(result.duplicate ? 200 : 201).json({
    readingId: result.reading.readingId, id: result.reading.id, duplicate: result.duplicate,
    prediction: result.reading.prediction, receivedAt: result.reading.receivedAt,
    configuration: configuration(result.device),
  });
}

telemetryRouter.post("/readings", wrap((req, res) => {
  const verifier = bearer(req);
  return ingestReading(req, res, (id) => authenticate(id, verifier));
}));

module.exports = { telemetryRouter, ingestReading };
