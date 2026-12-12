const Alert = require("../models/Alert");
const Reading = require("../models/Reading");
const { Device, publicDevice, freshnessWindowMs, mutate } = require("./registry");
const { monitoringScope } = require("../middleware/auth");
const { measurementOrder } = require("./monitoring-view");
const { LIMITS, SEVERE, RULES_VERSION } = require("./rules");
const { publish } = require("./live");

const legacyStatus = (alert) => alert.assignedWorkerId ? "assigned" : alert.acknowledged ? "acknowledged" : "open";
const statusOf = (alert) => alert.status || legacyStatus(alert);
const scopeOf = (user) => user.role === "Worker" ? { assignedWorkerId: user._id } : monitoringScope(user);
const asIncident = (alert) => ({ ...(alert.toObject ? alert.toObject() : alert), status: statusOf(alert) });
const measurement = (r) => r.measuredAt || r.createdAt;

function event(alert, action, { actor, to = statusOf(alert), note, reading, worker = alert.assignedWorkerId, notify = false } = {}) {
  const from = alert.status ?? (alert.isNew ? null : legacyStatus(alert));
  alert.status = to;
  alert.active = to !== "resolved";
  alert.acknowledged = to !== "open";
  const entry = { action, at: new Date(), actor: actor?._id, actorRole: actor?.role || "System",
    from, to, note, reading, worker, level: alert.level, notify };
  alert.audit ??= [];
  alert.audit.push(entry);
}

function abnormalConditions(reading) {
  const hits = [];
  for (const [parameter, limits] of Object.entries(LIMITS)) {
    const value = reading[parameter];
    const side = value < limits.min ? "low" : value > limits.max ? "high" : null;
    if (!side) continue;
    const critical = SEVERE[parameter];
    const level = critical && (value < critical.min || value > critical.max) ? "Poor" : "Moderate";
    hits.push({ condition: parameter + ":" + side, parameters: [parameter], level,
      message: limits.label + " reading is " + (side === "low" ? "below" : "above") + " the operational threshold.",
      issues: [limits.label + " measured " + value],
      thresholds: { version: RULES_VERSION, parameter, operational: limits, critical } });
  }
  if ((reading.prediction === "Poor" && !hits.some((hit) => hit.level === "Poor")) ||
      (reading.prediction === "Moderate" && !hits.length)) {
    hits.push({ condition: "model:abnormal", parameters: [], level: reading.prediction,
      message: "The Random Forest flagged an abnormal sensor pattern.",
      thresholds: { version: RULES_VERSION, modelVersion: reading.modelVersion } });
  }
  return hits;
}

function requiredCount() {
  const value = Number(process.env.INCIDENT_RECOVERY_READINGS);
  return Number.isInteger(value) && value >= 1 && value <= 10 ? value : 1;
}

async function recoveryEvidence(alert, device) {
  device ??= await Device.findOne({ tankId: alert.tankId, status: "active" });
  const required = requiredCount();
  const deadline = Date.now() - (device ? freshnessWindowMs(device) : 0);
  if (!device || publicDevice(device).monitoringStatus !== "online" || !alert.tankId) {
    return { ready: false, required, reason: "The assigned device must be online with fresh data.", readings: [] };
  }
  const readings = await Reading.aggregate([
    { $match: { tankId: alert.tankId, deviceRef: device._id } }, ...measurementOrder,
    { $limit: required }, { $project: { _id: 1, measuredAt: 1, createdAt: 1, receivedAt: 1,
      prediction: 1, decisionSource: 1, modelVersion: 1, ph: 1, turbidity: 1, temp: 1, tds: 1, conductivity: 1, do: 1 } },
  ]);
  const detected = alert.lastAbnormalAt || alert.createdAt;
  const afterChange = Math.max(+(device.assignmentChangedAt || 0), +(alert.lastCorrectionAt || 0),
    +(alert.lastAbnormalReceiptAt || 0), +(alert.reopenedAt || 0));
  const ready = readings.length === required && readings.every((r) =>
    +measurement(r) > +detected && +measurement(r) >= deadline && +measurement(r) <= Date.now() &&
    +measurement(r) >= afterChange && r.prediction === "Good" && r.decisionSource === "model" &&
    Boolean(r.modelVersion) && !abnormalConditions(r).length);
  return { ready, required, readings, reason: ready ? "Fresh, normal measurements meet the recovery criteria." :
    "Recovery needs consecutive fresh normal measurements after the latest abnormality and corrective work, with a valid model decision." };
}

async function upsertCondition(reading, hit) {
  const filter = { tankId: reading.tankId, condition: hit.condition, active: true };
  let incident = await Alert.findOne(filter);
  if (!incident) {
    incident = new Alert({ ...hit, ...filter, category: "sensor", villageId: reading.villageId, reading: reading._id,
      firstDetectedAt: measurement(reading), occurrences: 0 });
    event(incident, "detected", { to: "open", reading: reading._id, notify: true });
  }
  if (String(incident.lastReading) === reading.id || +incident.lastAbnormalAt > +measurement(reading)) return null;
  const escalation = incident.level === "Moderate" && hit.level === "Poor";
  incident.set({ deviceRef: reading.deviceRef, lastReading: reading._id, lastAbnormalAt: measurement(reading),
    lastAbnormalReceiptAt: reading.receivedAt || reading.createdAt,
    recoveryReading: null, issues: hit.issues || [], thresholds: hit.thresholds,
    occurrences: (incident.occurrences || 0) + 1 });
  if (escalation) {
    incident.level = "Poor";
    event(incident, "escalated", { reading: reading._id, notify: true });
  }
  await incident.save();
  return incident;
}

async function reconcile(reading) {
  if (!reading.tankId || !reading.deviceRef) return [];
  return mutate(async () => {
    const device = await Device.findOne({ _id: reading.deviceRef, status: "active", tankId: reading.tankId });
    if (!device || Date.now() - +measurement(reading) > freshnessWindowMs(device) ||
        (device.assignmentChangedAt && measurement(reading) < device.assignmentChangedAt)) return [];
    const [latest] = await Reading.aggregate([
      { $match: { tankId: reading.tankId, deviceRef: reading.deviceRef } }, ...measurementOrder, { $limit: 1 },
    ]);
    if (String(latest?._id) !== reading.id) return [];
    const hits = abnormalConditions(reading);
    const updates = [];
    for (const hit of hits) {
      // The partial unique index protects separate server processes. Re-read on a simultaneous upsert.
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const item = await upsertCondition(reading, hit);
          if (item) updates.push(item);
          break;
        } catch (error) {
          if (attempt === 2 || (error.code !== 11000 && error.name !== "VersionError")) throw error;
        }
      }
    }
    if (hits.length || reading.prediction !== "Good" || reading.decisionSource !== "model") return updates;
    const pending = await Alert.find({ tankId: reading.tankId, active: true, recoveryReading: null });
    for (const incident of pending) {
      const evidence = await recoveryEvidence(incident, device);
      if (!evidence.ready) continue;
      incident.recoveryReading = reading._id;
      event(incident, "recovery_detected", { reading: reading._id, notify: true });
      await incident.save();
      updates.push(incident);
    }
    return updates;
  });
}

async function broadcast(alert, name = "alert") {
  // Socket listeners refresh scoped API data. Keep event payloads minimal.
  await publish(name, { _id: alert._id, tankId: alert.tankId, villageId: alert.villageId,
    assignedWorkerId: alert.assignedWorkerId, level: alert.level }).catch(() => console.error("Incident live event failed"));
}

async function maintenanceByTank(tankIds) {
  if (!tankIds.length) return new Map();
  const rows = await Alert.aggregate([
    { $match: { tankId: { $in: tankIds }, status: { $in: Alert.statuses } } },
    { $group: { _id: "$tankId", statuses: { $addToSet: "$status" } } },
  ]);
  const priority = [
    ["open", "abnormality_detected"], ["acknowledged", "investigation_pending"], ["assigned", "investigation_pending"],
    ["in_progress", "maintenance_in_progress"], ["awaiting_verification", "verification_pending"], ["resolved", "condition_resolved"],
  ];
  return new Map(rows.map(({ _id, statuses }) => [String(_id), priority.find(([key]) => statuses.includes(key))?.[1]]));
}

module.exports = { statusOf, scopeOf, asIncident, event, reconcile, recoveryEvidence, broadcast, maintenanceByTank };
