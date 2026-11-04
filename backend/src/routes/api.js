const router = require("express").Router();
const Reading = require("../models/Reading");
const Alert = require("../models/Alert");
const Feedback = require("../models/Feedback");
const { status: mqttStatus } = require("../services/mqtt");
const { modelInfo } = require("../services/ml");
const { processPayload } = require("../services/pipeline");
const { LIMITS } = require("../services/rules");
const { requireAuth, requireRole } = require("../middleware/auth");

const wrap = (fn) => (req, res) => fn(req, res).catch((e) => res.status(500).json({ error: e.message }));
const adminOnly = [requireAuth, requireRole("Admin")];

router.get("/health", wrap(async (_req, res) => {
  const last = await Reading.findOne().sort({ createdAt: -1 }).select("createdAt");
  res.json({
    api: "ok",
    mqtt: mqttStatus,
    lastReadingAt: last?.createdAt || null,
    deviceOnline: last ? Date.now() - last.createdAt.getTime() < 20000 : false,
  });
}));

router.get("/latest", wrap(async (_req, res) => {
  const latest = await Reading.findOne().sort({ createdAt: -1 });
  if (!latest) return res.status(404).json({ message: "No data yet" });
  res.json(latest);
}));

router.get("/devices/latest", wrap(async (_req, res) => {
  const devices = await Reading.aggregate([
    { $sort: { createdAt: -1 } },
    {
      $group: {
        _id: "$device_id",
        device_id: { $first: "$device_id" },
        latitude: { $first: "$latitude" },
        longitude: { $first: "$longitude" },
        ph: { $first: "$ph" },
        turbidity: { $first: "$turbidity" },
        temp: { $first: "$temp" },
        tds: { $first: "$tds" },
        conductivity: { $first: "$conductivity" },
        do: { $first: "$do" },
        prediction: { $first: "$prediction" },
        confidence: { $first: "$confidence" },
        probabilities: { $first: "$probabilities" },
        source: { $first: "$source" },
        origin: { $first: "$origin" },
        createdAt: { $first: "$createdAt" },
        updatedAt: { $first: "$updatedAt" },
      },
    },
    { $project: { _id: 0, device_id: 1, latitude: 1, longitude: 1, ph: 1, turbidity: 1, temp: 1, tds: 1, conductivity: 1, do: 1, prediction: 1, confidence: 1, probabilities: 1, source: 1, origin: 1, createdAt: 1, updatedAt: 1 } },
    { $sort: { device_id: 1 } },
  ]);
  res.json(devices);
}));

router.get("/history", ...adminOnly, wrap(async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 50, 500);
  const rows = await Reading.find().sort({ createdAt: -1 }).limit(limit);
  res.json(rows.reverse());
}));

router.get("/readings", ...adminOnly, wrap(async (req, res) => {
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Number(req.query.limit) || 15, 100);
  const filter = ["Good", "Moderate", "Poor"].includes(req.query.prediction) ? { prediction: req.query.prediction } : {};
  const [items, total] = await Promise.all([
    Reading.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    Reading.countDocuments(filter),
  ]);
  res.json({ items, total, page, pages: Math.ceil(total / limit) });
}));

router.get("/stats", ...adminOnly, wrap(async (_req, res) => {
  const since = new Date(Date.now() - 24 * 3600 * 1000);
  const [dist, avg, total, last24] = await Promise.all([
    Reading.aggregate([{ $group: { _id: "$prediction", count: { $sum: 1 } } }]),
    Reading.aggregate([{ $match: { createdAt: { $gte: since } } }, {
      $group: { _id: null, ph: { $avg: "$ph" }, turbidity: { $avg: "$turbidity" }, temp: { $avg: "$temp" },
        tds: { $avg: "$tds" }, conductivity: { $avg: "$conductivity" }, do: { $avg: "$do" } } }]),
    Reading.countDocuments(),
    Reading.countDocuments({ createdAt: { $gte: since } }),
  ]);
  const distribution = { Good: 0, Moderate: 0, Poor: 0 };
  dist.forEach((d) => (distribution[d._id] = d.count));
  const { _id, ...averages } = avg[0] || {};
  res.json({ total, last24h: last24, distribution, averages24h: averages, alertsOpen: await Alert.countDocuments({ acknowledged: false }) });
}));

router.get("/alerts", ...adminOnly, wrap(async (req, res) => {
  const items = await Alert.find().sort({ createdAt: -1 }).limit(Number(req.query.limit) || 30).populate("reading");
  res.json(items);
}));
router.patch("/alerts/:id/ack", ...adminOnly, wrap(async (req, res) => {
  res.json(await Alert.findByIdAndUpdate(req.params.id, { acknowledged: true }, { new: true }));
}));
router.post("/alerts/ack-all", ...adminOnly, wrap(async (_req, res) => {
  await Alert.updateMany({ acknowledged: false }, { acknowledged: true });
  res.json({ ok: true });
}));

router.get("/model", ...adminOnly, wrap(async (_req, res) => {
  try { res.json({ ...(await modelInfo()), limits: LIMITS }); }
  catch { res.status(503).json({ error: "ML service unavailable" }); }
}));

router.post("/feedback", wrap(async (req, res) => {
  const { name, villageName, issueType, description } = req.body || {};

  if (!name || !villageName || !issueType || !description) {
    return res.status(400).json({ error: "Name, villageName, issueType, and description are required." });
  }

  const cleanIssueType = String(issueType).trim();
  if (!["Leakage", "Dirty Water", "No Water"].includes(cleanIssueType)) {
    return res.status(400).json({ error: "Invalid issueType. Allowed values: Leakage, Dirty Water, No Water." });
  }

  const payload = {
    name: String(name).trim(),
    villageName: String(villageName).trim(),
    issueType: cleanIssueType,
    description: String(description).trim(),
  };

  const item = await Feedback.create(payload);
  res.status(201).json(item);
}));

router.get("/feedback", ...adminOnly, wrap(async (_req, res) => {
  const items = await Feedback.find().sort({ createdAt: -1 });
  res.json(items);
}));

// Demo helper: inject a reading without Wokwi (used by dashboard "Simulator" buttons)
const SCENARIOS = {
  good: { ph: 7.4, turbidity: 0.3, temp: 22, tds: 200, conductivity: 400, do: 8 },
  moderate: { ph: 6.5, turbidity: 2.6, temp: 30, tds: 355.9, conductivity: 711.8, do: 9.9 },
  poor: { ph: 4.6, turbidity: 8.8, temp: 31, tds: 820, conductivity: 1600, do: 3.1 },
};
router.post("/simulate", ...adminOnly, wrap(async (req, res) => {
  const base = SCENARIOS[req.body.scenario];
  if (!base) return res.status(400).json({ error: "scenario must be good | moderate | poor" });
  const jitter = (v, p = 0.04) => +(v * (1 + (Math.random() - 0.5) * 2 * p)).toFixed(2);
  const data = Object.fromEntries(Object.entries(base).map(([k, v]) => [k, jitter(v)]));
  res.status(201).json(await processPayload(data, "simulator"));
}));

router.get("/export.csv", ...adminOnly, wrap(async (_req, res) => {
  const rows = await Reading.find().sort({ createdAt: -1 }).limit(5000);
  const head = "timestamp,ph,turbidity,temp,tds,conductivity,do,prediction,confidence,source,origin";
  const body = rows.map((r) => [r.createdAt.toISOString(), r.ph, r.turbidity, r.temp, r.tds, r.conductivity, r.do, r.prediction, r.confidence ?? "", r.source, r.origin].join(","));
  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", "attachment; filename=aquaalert_readings.csv");
  res.send([head, ...body].join("\n"));
}));

module.exports = router;
