const Reading = require("../models/Reading");
const { monitoringScope } = require("../middleware/auth");
const { publicDevice, freshnessWindowMs } = require("./registry");
const { LIMITS, SEVERE } = require("./rules");
const measurementOrder = [
  { $addFields: { _measurementOrder: { $ifNull: ["$measuredAt", "$createdAt"] } } },
  { $sort: { _measurementOrder: -1, createdAt: -1, _id: -1 } },
  { $unset: "_measurementOrder" },
];

function tankQuality(reading, device) {
  const monitoringStatus = device ? publicDevice(device).monitoringStatus : "unavailable";
  const measuredAt = reading?.measuredAt ?? reading?.createdAt;
  const fresh = device?.lastMeasurementAt && measuredAt && Date.now() -
    Math.min(+device.lastMeasurementAt, +measuredAt) <= freshnessWindowMs(device);
  const freshness = !reading ? "unavailable" : fresh ? "fresh" : "stale";
  const status = freshness === "fresh"
    ? { Good: "normal", Moderate: "attention", Poor: "critical" }[reading.prediction] || "unavailable"
    : freshness;
  const parameters = {};
  if (reading) for (const [key, { min, max }] of Object.entries(LIMITS)) {
    const value = reading[key];
    const direction = value < min ? "low" : value > max ? "high" : null;
    if (direction) {
      const critical = SEVERE[key];
      parameters[key] = { direction, severity: value < critical?.min || value > critical?.max ? "critical" : "attention" };
    }
  }
  return { freshness, status, monitoringStatus, parameters };
}

async function latestByTank(user, ids) {
  if (!ids.length) return [];
  const scope = await monitoringScope(user);
  return Reading.aggregate([
    { $match: { ...scope, tankId: { $in: ids }, deviceRef: { $type: "objectId" } } },
    ...measurementOrder,
    { $unset: "payloadFingerprint" },
    { $group: { _id: "$tankId", reading: { $first: "$$ROOT" } } },
  ]);
}

module.exports = { tankQuality, latestByTank, measurementOrder };
