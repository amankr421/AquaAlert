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

function sessionProof(id) {
  return createHmac("sha256", jwtSecret()).update("aquaalert:wokwi:session:v1:" + id).digest();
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
    const request = await Pairing.findOneAndUpdate({ codeHash: hash(code).toString("hex"),
      device: null, expiresAt: { $gt: now } }, { $set: { device: device._id, approvedBy: adminId } });
    if (!request) fail(404, "Pairing code expired, was already used, or was not found");
    const expiresAt = new Date(+now + sessionMs);
    await Device.updateOne({ _id: device._id }, { $set: {
      wokwiSession: { requestId: request._id, expiresAt, lastSeenAt: now },
    } });
    return { expiresAt };
  });
}

function activeSession(requestId, now = new Date()) {
  return { ...deviceScope, "wokwiSession.requestId": requestId,
    "wokwiSession.expiresAt": { $gt: now }, "wokwiSession.lastSeenAt": { $gt: new Date(+now - idleMs) } };
}

async function claimPairing(requestId, proof) {
  const provided = proofFrom(proof);
  const request = await Pairing.findOne({ _id: requestId, expiresAt: { $gt: new Date() } }).lean();
  if (!request || !timingSafeEqual(provided, Buffer.from(request.proofHash, "hex"))) fail(401, "Pairing request expired or invalid");
  if (!request.device) return null;
  const device = await Device.findOne({ _id: request.device, ...activeSession(requestId) }).select("+wokwiSession").lean();
  if (!device) fail(401, "Pairing has expired or was disconnected");
  return { deviceId: device.deviceId, credential: `wp1.${requestId}.${sessionProof(requestId).toString("hex")}`,
    expiresAt: device.wokwiSession.expiresAt };
}

function sessionId(authorization) {
  const match = authorization?.match(/^Bearer wp1\.([a-f0-9]{24})\.([a-f0-9]{64})$/);
  if (!match || !timingSafeEqual(Buffer.from(match[2], "hex"), sessionProof(match[1]))) {
    fail(401, "Invalid Wokwi session");
  }
  return match[1];
}

async function authenticateSession(requestId, deviceId) {
  const device = await Device.findOne({ deviceId, ...activeSession(requestId) }).select("+credentialVerifier").lean();
  if (!device) fail(401, "Wokwi session expired, disconnected, or assigned to another device");
  return device;
}

async function disconnect(deviceId) {
  return mutate(async () => {
    const result = await Device.updateOne({ _id: deviceId, demo: true }, { $unset: { wokwiSession: "" } });
    if (!result.matchedCount) fail(404, "Demonstration device not found");
  });
}

module.exports = { Pairing, createPairing, approvePairing, claimPairing, sessionId, authenticateSession, disconnect };
