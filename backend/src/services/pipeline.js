// Single place where a raw sensor payload becomes: validated -> predicted -> saved -> alerted -> pushed live.
const Reading = require("../models/Reading");
const { reconcile, broadcast } = require("./incidents");
const { sendPoorWaterAlert } = require("./email");
const { predict } = require("./ml");
const { Device, Tank } = require("./registry");
const { publish } = require("./live");
const { localDemoEnabled } = require("../config");
const { fail } = require("../http");

const FIELDS = ["ph", "turbidity", "temp", "tds", "conductivity", "do"];

function validate(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return ["payload is not an object"];

  const invalid = [];
  if (data.device_id !== undefined && (typeof data.device_id !== "string" || !data.device_id.trim())) invalid.push("device_id");
  if (data.latitude !== undefined && (typeof data.latitude !== "number" || !Number.isFinite(data.latitude) || Math.abs(data.latitude) > 90)) invalid.push("latitude");
  if (data.longitude !== undefined && (typeof data.longitude !== "number" || !Number.isFinite(data.longitude) || Math.abs(data.longitude) > 180)) invalid.push("longitude");
  FIELDS.forEach((k) => {
    const value = data[k];
    if (typeof value !== "number" || !Number.isFinite(value) || (k !== "temp" && value < 0) ||
      (k === "ph" && value > 14) || (k === "temp" && (value < -5 || value > 100))) invalid.push(k);
  });
  return invalid;
}

async function processPayload(data, transport = "mqtt") {
  if (!localDemoEnabled()) fail(403, "Legacy ingestion is available only in local demo mode");
  const bad = validate(data);
  if (bad.length) fail(400, `Invalid/missing fields: ${bad.join(", ")}`);

  const clean = Object.fromEntries(FIELDS.map((k) => [k, data[k]]));
  const deviceId = typeof data.device_id === "string" && data.device_id.trim() ? data.device_id.trim() : `simulator_${Date.now()}`;
  const result = await predict(clean);
  const device = await Device.findOne({ deviceId });
  const origin = transport === "simulator" || data.origin === "software" ? "software" : "wokwi";
  let tank;
  if (device) {
    // A local MQTT stand-in may emulate a Wokwi device. Retain its actual software source.
    const matchingOrigin = device.allowedOrigin === origin ||
      (transport === "mqtt" && device.allowedOrigin === "wokwi" && origin === "software");
    if (!device.demo || device.status !== "active" || !matchingOrigin)
      fail(403, "Device is unavailable for this demonstration input");
    tank = await Tank.findOne({ _id: device.tankId, demo: true, status: "active" });
    if (!tank) fail(409, "Assign the device to an active demonstration tank");
  }
  const reading = await Reading.create({
    ...clean,
    device_id: deviceId,
    latitude: tank ? tank.latitude ?? null : data.latitude ?? null,
    longitude: tank ? tank.longitude ?? null : data.longitude ?? null,
    deviceRef: device?._id ?? null,
    tankId: tank?._id ?? null,
    villageId: tank?.villageId ?? null,
    ...result,
    origin,
  });
  if (device) {
    await Device.updateOne({ _id: device._id, tankId: tank._id, status: "active" },
      { $max: { lastCommunicationAt: reading.createdAt, lastTelemetryAt: reading.createdAt, lastMeasurementAt: reading.createdAt } });
  }
  console.log(`💾 ${origin} | device=${reading.device_id} | pH=${reading.ph} NTU=${reading.turbidity} -> ${reading.prediction} (${reading.confidence ?? "rules"})`);

  await publishReading(reading, tank?.code);
  return reading;
}

async function publishReading(reading, tankCode, duplicate = false) {
  const incidents = await reconcile(reading);
  await Promise.all(incidents.map((incident) => broadcast(incident)));
  if (process.env.ENABLE_TEST_EMAIL === "true" && incidents.some((incident) => {
    const last = incident.audit?.at(-1);
    return last?.level === "Poor" && ["detected", "escalated"].includes(last.action) && String(last.reading) === reading.id;
  })) sendPoorWaterAlert(reading).catch(() => console.error("Test email delivery failed"));
  if (duplicate) return;
  const payload = reading.toObject();
  delete payload.payloadFingerprint;
  await publish("reading", { ...payload, tankCode: tankCode || null }).catch(() => {
    console.error("Live reading delivery failed");
  });
}

module.exports = { processPayload, publishReading, validate, FIELDS };
