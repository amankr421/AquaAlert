const { createHash, createHmac, randomBytes, timingSafeEqual } = require("node:crypto");
const { Schema, model } = require("mongoose");
const { jwtSecret } = require("../config");
const { fail } = require("../http");
const { Device, Tank, mutate } = require("./registry");

const pairingMs = 3 * 60_000;
const sessionMs = 45 * 60_000;
const idleMs = 90_000;
const pairingSchema = new Schema({
  codeHash: { type: String, required: true, unique: true },
  proofHash: { type: String, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
  device: Schema.Types.ObjectId,
  approvedBy: Schema.Types.ObjectId,
});
const Pairing = model("WokwiPairing", pairingSchema);
const deviceScope = { status: "active", demo: true, allowedOrigin: "wokwi", mode: "demo",
  samplingIntervalSec: 5, reportingIntervalSec: 5 };
const hash = (text) => createHash("sha256").update(text).digest();

function sessionProof(id, leaseId) {
  return createHmac("sha256", jwtSecret()).update("aquaalert:wokwi:session:v1:" + id + (leaseId ? ":" + leaseId : "")).digest();
}

function proofFrom(value) {
  if (typeof value !== "string" || !/^[a-f0-9]{64}$/.test(value)) fail(400, "Invalid simulation proof");
  return hash(value);
}

async function createPairing(proof) {
  const proofHash = proofFrom(proof).toString("hex");
  const code = randomBytes(10).toString("hex").toUpperCase();
  const expiresAt = new Date(Date.now() + pairingMs);
  const request = await Pairing.create({ codeHash: hash(code).toString("hex"), proofHash, expiresAt });
  return { requestId: request.id, code: code.match(/.{5}/g).join("-"), expiresAt };
}

async function approvePairing(deviceId, submitted, adminId) {
  const code = typeof submitted === "string" ? submitted.trim().toUpperCase().replaceAll("-", "") : "";
  if (!/^[A-F0-9]{20}$/.test(code)) fail(400, "Enter the code shown by Wokwi");
  return mutate(async () => {
    const device = await Device.findOne({ _id: deviceId, ...deviceScope });
    if (!device || !await Tank.exists({ _id: device.tankId, demo: true, status: "active" })) {
      fail(409, "Select an active Wokwi demo device in 5-second demo mode, assigned to an active demo tank");
    }
    const now = new Date();
    const expiresAt = new Date(+now + sessionMs);
    const request = await Pairing.findOneAndUpdate({ codeHash: hash(code).toString("hex"),
      device: null, expiresAt: { $gt: now } }, { $set: { device: device._id, approvedBy: adminId, expiresAt } });
    if (!request) fail(404, "Pairing code expired, was already used, or was not found");
    await Device.updateOne({ _id: device._id }, { $set: {
      wokwiSession: { requestId: request._id, leaseId: randomBytes(12).toString("hex"), expiresAt, lastSeenAt: now },
    } });
    return { expiresAt };
  });
}

function diagnostic(reason, lastSeenAt) {
  console.info("Wokwi session", reason, lastSeenAt ? `idleMs=${Date.now() - +lastSeenAt}` : "");
}

async function claimPairing(requestId, proof) {
  const provided = proofFrom(proof);
  const request = await Pairing.findOne({ _id: requestId, expiresAt: { $gt: new Date() } }).lean();
  if (!request || !timingSafeEqual(provided, Buffer.from(request.proofHash, "hex"))) fail(401, "Pairing request expired or invalid");
  if (!request.device) return null;
  return mutate(async () => {
    const now = new Date();
    const scope = { _id: request.device, ...deviceScope, "wokwiSession.requestId": requestId,
      "wokwiSession.expiresAt": { $gt: now } };
    const device = await Device.findOne(scope).select("+wokwiSession").lean();
    if (!device || !await Tank.exists({ _id: device.tankId, demo: true, status: "active" })) {
      fail(401, "Pairing has expired or was disconnected");
    }
    const state = device.wokwiSession;
    if (+now - +state.lastSeenAt >= idleMs) {
      const leaseId = randomBytes(12).toString("hex");
      const updated = await Device.updateOne({ ...scope, "wokwiSession.leaseId": state.leaseId ?? null }, { $set: {
        "wokwiSession.leaseId": leaseId, "wokwiSession.lastSeenAt": now,
      } });
      if (!updated.matchedCount) fail(401, "Pairing has expired or was disconnected");
      diagnostic("resumed", state.lastSeenAt);
      state.leaseId = leaseId;
    }
    const lease = state.leaseId ? `.${state.leaseId}` : "";
    return { deviceId: device.deviceId, credential: `wp1.${requestId}${lease}.${sessionProof(requestId, state.leaseId).toString("hex")}`,
      expiresAt: state.expiresAt };
  });
}

function sessionId(authorization) {
  const match = authorization?.match(/^Bearer wp1\.([a-f0-9]{24})(?:\.([a-f0-9]{24}))?\.([a-f0-9]{64})$/);
  if (!match || !timingSafeEqual(Buffer.from(match[3], "hex"), sessionProof(match[1], match[2]))) {
    diagnostic("invalid_bearer");
    fail(401, "Invalid Wokwi session");
  }
  return { requestId: match[1], leaseId: match[2] ?? null };
}

async function authenticateSession(session, deviceId) {
  const device = await Device.findOne({ deviceId, ...deviceScope, "wokwiSession.requestId": session.requestId,
    "wokwiSession.leaseId": session.leaseId }).select("+credentialVerifier +wokwiSession").lean();
  if (!device) {
    diagnostic("revoked_replaced_or_ineligible");
    fail(401, "Wokwi session disconnected or replaced");
  }
  const now = Date.now();
  const { expiresAt, lastSeenAt } = device.wokwiSession;
  if (+expiresAt <= now) {
    diagnostic("lifetime_expired", lastSeenAt);
    fail(401, "Wokwi pairing reached its 45-minute limit");
  }
  if (now - +lastSeenAt >= idleMs) {
    diagnostic("idle_expired", lastSeenAt);
    fail(401, "Wokwi connection was idle. Revalidate this run to resume.");
  }
  return device;
}

async function disconnect(deviceId) {
  return mutate(async () => {
    const result = await Device.updateOne({ _id: deviceId, demo: true }, { $unset: { wokwiSession: "" } });
    if (!result.matchedCount) fail(404, "Demonstration device not found");
  });
}

module.exports = { Pairing, createPairing, approvePairing, claimPairing, sessionId, authenticateSession, disconnect };
