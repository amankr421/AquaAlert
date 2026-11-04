// Single place where a raw sensor payload becomes: validated -> predicted -> saved -> alerted -> pushed live.
const Reading = require("../models/Reading");
const Alert = require("../models/Alert");
const { predict } = require("./ml");
const { findIssues } = require("./rules");
const { sendPoorWaterAlert } = require("./email");

const FIELDS = ["ph", "turbidity", "temp", "tds", "conductivity", "do"];
let io = null;
let lastAlertAt = 0;

const setIO = (socketServer) => (io = socketServer);

function validate(data) {
  if (!data || typeof data !== "object") return ["payload is not an object"];

  const invalid = [];
  if (data.device_id !== undefined && (typeof data.device_id !== "string" || !data.device_id.trim())) invalid.push("device_id");
  if (data.latitude !== undefined && (typeof data.latitude !== "number" || !Number.isFinite(data.latitude))) invalid.push("latitude");
  if (data.longitude !== undefined && (typeof data.longitude !== "number" || !Number.isFinite(data.longitude))) invalid.push("longitude");
  FIELDS.forEach((k) => {
    if (typeof data[k] !== "number" || !Number.isFinite(data[k])) invalid.push(k);
  });
  return invalid;
}

async function processPayload(data, origin = "device") {
  const bad = validate(data);
  if (bad.length) throw new Error(`Invalid/missing fields: ${bad.join(", ")}`);

  const clean = Object.fromEntries(FIELDS.map((k) => [k, data[k]]));
  const deviceId = typeof data.device_id === "string" && data.device_id.trim() ? data.device_id.trim() : `simulator_${Date.now()}`;
  const result = await predict(clean);
  const reading = await Reading.create({
    ...clean,
    device_id: deviceId,
    latitude: data.latitude ?? null,
    longitude: data.longitude ?? null,
    ...result,
    origin,
  });
  console.log(`💾 ${origin} | device=${reading.device_id} | pH=${reading.ph} NTU=${reading.turbidity} -> ${reading.prediction} (${reading.confidence ?? "rules"})`);

  let alert = null;
  const cooldown = (Number(process.env.ALERT_COOLDOWN_SEC) || 60) * 1000;
  if (reading.prediction !== "Good" && Date.now() - lastAlertAt > cooldown) {
    const issues = findIssues(clean);
    alert = await Alert.create({
      reading: reading._id,
      level: reading.prediction,
      issues,
      message:
        reading.prediction === "Poor"
          ? "Water quality is Poor. Potential contamination detected!"
          : "Water quality is Moderate. Treatment recommended before use.",
    });
    lastAlertAt = Date.now();
  }

  if (reading.prediction === "Poor") {
    sendPoorWaterAlert(reading).catch((e) => {
      console.error("❌ Poor-water email failed:", e.message);
    });
  }

  if (io) {
    io.emit("reading", reading);
    if (alert) io.emit("alert", alert);
  }
  return reading;
}

module.exports = { processPayload, setIO, FIELDS };
