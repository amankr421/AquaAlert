const router = require("express").Router();
const { Types } = require("mongoose");
const Reading = require("../models/Reading");
const Alert = require("../models/Alert");
const Feedback = require("../models/Feedback");
const { status: mqttStatus } = require("../services/mqtt");
const { modelInfo } = require("../services/ml");
const { processPayload } = require("../services/pipeline");
const { LIMITS } = require("../services/rules");
const { requireAuth, requireRole, monitoringScope, operatorVillageIds, MONITORS, STAFF } = require("../middleware/auth");
const { fail, wrap, positiveInt } = require("../http");
const { Device, Tank, Village, findRecord, publicDevice, deviceCode, checkId, searchFilter } = require("../services/registry");
const { tankQuality, latestByTank, measurementOrder } = require("../services/monitoring-view");
const { localDemoEnabled } = require("../config");
const { submitFeedback, feedbackLimit } = require("./public");
const { maintenanceByTank } = require("../services/incidents");
const { fieldsFrom, choice } = require("../services/registry");

const adminOnly = [requireAuth, requireRole("Admin")];
const monitor = [requireAuth, requireRole(...MONITORS)];
const staff = [requireAuth, requireRole(...STAFF)];
const alertScope = (user) => user.role === "Worker"
  ? { assignedWorkerId: user._id }
  : monitoringScope(user);

function recordFilters(query) {
  const filter = {};
  for (const key of ["tankId", "villageId"]) {
    if (query[key] !== undefined) filter[key] = new Types.ObjectId(checkId(query[key]));
  }
  for (const [key, comparator] of [["from", "$gte"], ["to", "$lte"]]) {
    if (query[key] === undefined) continue;
    if (typeof query[key] !== "string" || !Number.isFinite(Date.parse(query[key]))) fail(400, "Invalid date range");
    (filter.createdAt ??= {})[comparator] = new Date(query[key]);
  }
  if (filter.createdAt?.$gte > filter.createdAt?.$lte) fail(400, "End date must follow start date");
  return filter;
}

async function readingFilter(req) {
  const filter = { ...recordFilters(req.query), ...searchFilter(req.query, ["device_id"]) };
  if (req.query.prediction !== undefined) {
    if (!["Good", "Moderate", "Poor"].includes(req.query.prediction)) fail(400, "Invalid prediction filter");
    filter.prediction = req.query.prediction;
  }
  return { $and: [await monitoringScope(req.user), filter] };
}

router.get("/overview", ...monitor, wrap(async (req, res) => {
  const active = { status: "active" };
  const villages = await Village.find(req.user.role === "Admin" ? active : {
    ...active, _id: { $in: await operatorVillageIds(req.user) },
  }).sort("name").lean();
  const tanks = await Tank.find({ ...active, villageId: { $in: villages.map((v) => v._id) } }).sort("code").lean();
  const ids = tanks.map((tank) => tank._id);
  const [devices, latest, alerts, incidents, maintenance] = await Promise.all([
    Device.find({ ...active, tankId: { $in: ids } }),
    latestByTank(req.user, ids),
    Alert.find(await alertScope(req.user)).sort({ createdAt: -1, _id: -1 }).limit(8).lean(),
    Alert.countDocuments({ ...await alertScope(req.user), status: { $ne: "resolved" } }),
    maintenanceByTank(ids),
  ]);
  const byTank = new Map(devices.map((device) => [String(device.tankId), device]));
  const readings = new Map(latest.map(({ _id, reading }) => [String(_id), reading]));
  const rows = tanks.map((tank) => {
    const device = byTank.get(String(tank._id));
    const reading = readings.get(String(tank._id));
    return { ...tank, ...tankQuality(reading, device), maintenanceStatus: maintenance.get(String(tank._id)) || null,
      device: device ? publicDevice(device) : null, reading: reading || null };
  });
  res.json({ villages, tanks: rows, alerts, incidents, limits: LIMITS });
}));

router.get("/health", ...monitor, wrap(async (req, res) => {
  const scope = await monitoringScope(req.user);
  const last = await Reading.findOne(scope).sort({ createdAt: -1 }).select("createdAt deviceRef");
  const device = last?.deviceRef && await Device.findById(last.deviceRef);
  const deviceOnline = device ? publicDevice(device).monitoringStatus === "online"
    : Boolean(last && localDemoEnabled() && Date.now() - +last.createdAt < 20000);
  res.json({
    api: "ok", ...(req.user.role === "Admin" ? { mqtt: mqttStatus } : {}),
    lastReadingAt: last?.createdAt || null, deviceOnline, simulationEnabled: localDemoEnabled(),
  });
}));

router.get("/latest", ...monitor, wrap(async (req, res) => {
  const [latest] = await Reading.aggregate([
    { $match: await monitoringScope(req.user) }, ...measurementOrder, { $limit: 1 }, { $unset: "payloadFingerprint" },
  ]);
  if (!latest) fail(404, "No data yet");
  res.json(latest);
}));

router.get("/devices/latest", ...monitor, wrap(async (req, res) => {
  const devices = await Reading.aggregate([
    { $match: await monitoringScope(req.user) },
    ...measurementOrder,
    { $group: { _id: "$device_id", row: { $first: "$$ROOT" } } },
    { $replaceWith: "$row" },
    { $unset: "payloadFingerprint" },
    { $limit: 500 },
  ]);
  const tankIds = devices.map((row) => row.tankId).filter(Boolean);
  const tanks = await Tank.find({ _id: { $in: tankIds }, status: "active" }).select("code").lean();
  const codes = new Map(tanks.map((tank) => [String(tank._id), tank.code]));
  res.json(devices.map((row) => ({ ...row, tankCode: codes.get(String(row.tankId)) || null })));
}));

router.get("/history", ...monitor, wrap(async (req, res) => {
  const limit = positiveInt(req.query.limit, 50, 500);
  const rows = await Reading.find(await monitoringScope(req.user)).sort({ createdAt: -1 }).limit(limit);
  res.json(rows.reverse());
}));

router.get("/readings", ...monitor, wrap(async (req, res) => {
  const page = positiveInt(req.query.page, 1, 10000);
  const limit = positiveInt(req.query.limit, 15, 100);
  const filter = await readingFilter(req);
  const [items, total] = await Promise.all([
    Reading.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit),
    Reading.countDocuments(filter),
  ]);
  res.json({ items, total, page, pages: Math.ceil(total / limit) });
}));

router.get("/stats", ...monitor, wrap(async (req, res) => {
  const scope = await monitoringScope(req.user);
  const since = new Date(Date.now() - 24 * 3600 * 1000);
  const recent = { ...scope, createdAt: { $gte: since } };
  const [dist, avg, total, last24, alertsOpen] = await Promise.all([
    Reading.aggregate([{ $match: scope }, { $group: { _id: "$prediction", count: { $sum: 1 } } }]),
    Reading.aggregate([{ $match: recent }, {
      $group: { _id: null, ph: { $avg: "$ph" }, turbidity: { $avg: "$turbidity" }, temp: { $avg: "$temp" },
        tds: { $avg: "$tds" }, conductivity: { $avg: "$conductivity" }, do: { $avg: "$do" } },
    }]),
    Reading.countDocuments(scope),
    Reading.countDocuments(recent),
    Alert.countDocuments({ ...scope, acknowledged: false }),
  ]);
  const distribution = { Good: 0, Moderate: 0, Poor: 0 };
  dist.forEach((d) => { distribution[d._id] = d.count; });
  const { _id, ...averages } = avg[0] || {};
  res.json({ total, last24h: last24, distribution, averages24h: averages, alertsOpen });
}));

router.get("/model", ...adminOnly, wrap(async (_req, res) => {
  try { res.json({ ...(await modelInfo()), limits: LIMITS }); }
  catch { fail(503, "ML service unavailable"); }
}));

router.post("/feedback", feedbackLimit, wrap(submitFeedback));
router.get("/feedback", ...adminOnly, wrap(async (req, res) => {
  const page = positiveInt(req.query.page, 1, 10000);
  const limit = positiveInt(req.query.limit, 50, 100);
  const status = req.query.status === undefined ? null : choice(["received", "reviewing", "closed"])(req.query.status, "status");
  const filter = status === "received" ? { status: { $in: [null, "received"] } } : status ? { status } : {};
  const items = await Feedback.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean();
  const tanks = await Tank.find({ _id: { $in: items.map((item) => item.tankId).filter(Boolean) } }).select("code name").lean();
  const byId = new Map(tanks.map((tank) => [String(tank._id), tank]));
  res.json(items.map((item) => ({ ...item, status: item.status || "received", tankSummary: byId.get(String(item.tankId)) || null })));
}));
router.patch("/feedback/:id/status", ...adminOnly, wrap(async (req, res) => {
  const { status } = fieldsFrom(req.body, { status: choice(["received", "reviewing", "closed"]) }, ["status"]);
  const item = await Feedback.findByIdAndUpdate(checkId(req.params.id),
    { $set: { status, reviewedAt: new Date(), reviewedBy: req.user._id } }, { new: true });
  if (!item) fail(404, "Feedback not found");
  res.json(item);
}));

const SCENARIOS = {
  good: { ph: 7.4, turbidity: 0.3, temp: 22, tds: 200, conductivity: 400, do: 8 },
  moderate: { ph: 6.5, turbidity: 2.6, temp: 30, tds: 355.9, conductivity: 711.8, do: 9.9 },
  poor: { ph: 4.6, turbidity: 8.8, temp: 31, tds: 820, conductivity: 1600, do: 3.1 },
};
SCENARIOS.ph = { ...SCENARIOS.good, ph: 5.4 };
SCENARIOS.turbidity = { ...SCENARIOS.good, turbidity: 8.8 };
SCENARIOS.tds = { ...SCENARIOS.good, tds: 1120 };
router.post("/simulate", ...adminOnly, wrap(async (req, res) => {
  const { scenario, deviceId } = req.body || {};
  if (typeof scenario !== "string" || !Object.hasOwn(SCENARIOS, scenario)) fail(400, "Unknown simulation scenario");
  if (!localDemoEnabled()) fail(403, "Simulation is available only in local demo mode");
  let device;
  if (deviceId !== undefined) {
    device = await Device.findOne({ deviceId: deviceCode(deviceId, "device ID"), demo: true, status: "active", allowedOrigin: "software" });
    if (!device?.tankId) fail(404, "Active software demonstration device not found");
  } else {
    device = await Device.findOne({ demo: true, status: "active", allowedOrigin: "software", tankId: { $type: "objectId" } }).sort({ deviceId: 1 });
  }
  const data = Object.fromEntries(Object.entries(SCENARIOS[scenario]).map(([key, value]) => [
    key, +(value * (1 + (Math.random() - 0.5) * 0.08)).toFixed(2),
  ]));
  if (device) data.device_id = device.deviceId;
  res.status(201).json(await processPayload(data, "simulator"));
}));

router.get("/export.csv", ...monitor, wrap(async (req, res) => {
  const rows = await Reading.find(await readingFilter(req)).sort({ createdAt: -1 }).limit(5000);
  const head = "timestamp,ph,turbidity,temp,tds,conductivity,do,prediction,confidence,source,origin,tankId,deviceId,modelPrediction";
  const csv = (value) => {
    if (value == null) return "";
    if (typeof value === "number") return String(value);
    const text = String(value);
    return '"' + (/^[=+\-@\t\r\n]/.test(text) ? "'" : "") + text.replaceAll('"', '""') + '"';
  };
  const body = rows.map((r) => [r.createdAt.toISOString(), r.ph, r.turbidity, r.temp, r.tds, r.conductivity, r.do,
    r.prediction, r.confidence, r.source, r.origin, r.tankId, r.device_id, r.modelPrediction ?? (r.source === "ml" ? r.prediction : "")].map(csv).join(","));
  res.attachment("aquaalert_readings.csv").type("text/csv").send([head, ...body].join("\n"));
}));

router.get("/reports", ...monitor, wrap(async (req, res) => {
  const filter = await readingFilter(req);
  const [groups, recent, incidents] = await Promise.all([
    Reading.aggregate([{ $match: filter }, { $group: { _id: "$prediction", count: { $sum: 1 } } }]),
    Reading.find(filter).sort({ createdAt: -1 }).limit(120).select("createdAt ph turbidity temp tds conductivity do").lean(),
    Alert.countDocuments({ $and: [await alertScope(req.user), recordFilters(req.query)] }),
  ]);
  const standard = { Good: 0, Moderate: 0, Poor: 0 };
  for (const row of groups) standard[row._id] = row.count;
  res.json({ ...standard, incidents, trend: recent.reverse() });
}));

module.exports = router;
