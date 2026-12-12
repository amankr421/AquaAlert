const router = require("express").Router();
const Reading = require("../models/Reading");
const Feedback = require("../models/Feedback");
const { fail, wrap, rateLimit, positiveInt } = require("../http");
const { Village, Tank, Device, tankCode, deviceCode, fieldsFrom, textField, choice, searchFilter } = require("../services/registry");
const { tankQuality, measurementOrder } = require("../services/monitoring-view");
const { maintenanceByTank } = require("../services/incidents");

const sensorFields = { _id: 0, ph: 1, turbidity: 1, temp: 1, tds: 1, conductivity: 1, do: 1, prediction: 1, createdAt: 1, measuredAt: 1, origin: 1 };
const feedbackLimit = rateLimit(10, 15 * 60 * 1000);

async function findPublicTank(code) {
  const tank = await Tank.findOne({ code: tankCode(code, "tank code") });
  if (!tank) fail(404, "Tank not found");
  if (tank.status === "archived") fail(410, "This tank is archived");
  return tank;
}

async function tankStatus(tank) {
  const [village, device, reading, maintenance] = await Promise.all([
    Village.findOne({ _id: tank.villageId, status: "active" }).select("name").lean(),
    Device.findOne({ tankId: tank._id, status: "active" }),
    Reading.aggregate([
      { $match: { tankId: tank._id, deviceRef: { $type: "objectId" } } },
      ...measurementOrder,
      { $limit: 1 }, { $project: sensorFields },
    ]).then(([reading]) => reading || null),
    maintenanceByTank([tank._id]),
  ]);
  if (!village) fail(410, "Tank currently unavailable");
  const { origin, ...sensors } = reading || {};
  const latestReading = reading ? sensors : null;
  const readingOrigin = !reading ? null : ["software", "wokwi", "simulator"].includes(origin) ? "simulated"
    : origin === "physical" ? "physical" : "unknown";
  const readingSource = readingOrigin === "simulated" ? (origin === "wokwi" ? "wokwi" : "software") : readingOrigin;
  const quality = tankQuality(latestReading, device);
  return { code: tank.code, name: tank.name, villageName: village.name, demo: tank.demo,
    advisory: tank.advisory, advisoryHi: tank.advisoryHi, latestReading, readingOrigin, readingSource,
    maintenanceStatus: maintenance.get(tank.id) || null, ...quality };
}

router.get("/tanks", wrap(async (req, res) => {
  const search = searchFilter(req.query, ["code", "name"]);
  if (req.query.q !== undefined) {
    const villageSearch = searchFilter(req.query, ["name"]);
    const villageIds = await Village.distinct("_id", { status: "active", ...villageSearch });
    search.$or.push({ villageId: { $in: villageIds } });
  }
  const activeVillageIds = await Village.distinct("_id", { status: "active" });
  const tanks = await Tank.find({ ...search, status: "active", villageId: { $in: activeVillageIds } })
    .sort({ code: 1 }).limit(positiveInt(req.query.limit, 25, 50)).select("code name demo villageId -_id")
    .populate("villageId", "name -_id").lean();
  res.json({ items: tanks.map(({ code, name, demo, villageId }) => ({ code, name, demo, villageName: villageId?.name })) });
}));

router.get("/tanks/:code", wrap(async (req, res) => {
  res.json(await tankStatus(await findPublicTank(req.params.code)));
}));

router.get("/devices/:deviceId", wrap(async (req, res) => {
  const device = await Device.findOne({ deviceId: deviceCode(req.params.deviceId, "device ID"), status: "active" });
  if (!device?.tankId) fail(404, "Tank not found for this device");
  const tank = await Tank.findOne({ _id: device.tankId, status: "active" });
  if (!tank) fail(404, "Tank not found for this device");
  res.json(await tankStatus(tank));
}));

async function submitFeedback(req, res) {
  const data = fieldsFrom(req.body, {
    name: textField(100), villageName: textField(120), description: textField(1500),
    issueType: choice(Feedback.issueTypes),
  }, ["name", "issueType", "description"]);
  if (req.params.code) {
    const tank = await findPublicTank(req.params.code);
    const village = await Village.findOne({ _id: tank.villageId, status: "active" }).select("name");
    if (!village) fail(410, "Tank currently unavailable");
    Object.assign(data, { tankId: tank._id, villageId: village._id, villageName: village.name });
  }
  if (!data.villageName) fail(400, "Village name is required");
  const item = await Feedback.create(data);
  res.status(201).json({ id: item.id, message: "Feedback received" });
}

router.post("/tanks/:code/feedback", feedbackLimit, wrap(submitFeedback));

module.exports = { publicRouter: router, submitFeedback, feedbackLimit };
