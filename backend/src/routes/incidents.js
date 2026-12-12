const router = require("express").Router();
const Alert = require("../models/Alert");
const Reading = require("../models/Reading");
const User = require("../models/User");
const { requireAuth, requireRole, STAFF } = require("../middleware/auth");
const { fail, wrap, positiveInt } = require("../http");
const { Tank, checkId, choice, findRecord, fieldsFrom, textField, searchFilter, mutate } = require("../services/registry");
const { statusOf, scopeOf, asIncident, event, recoveryEvidence, broadcast } = require("../services/incidents");
const { LIMITS } = require("../services/rules");

const staff = [requireAuth, requireRole(...STAFF)];
const admin = [requireAuth, requireRole("Admin")];
const worker = [requireAuth, requireRole("Worker")];
const noteField = textField(1500);
const noteData = (body) => fieldsFrom(body, { note: noteField }, ["note"]).note;
const details = (req, res, change) => mutate(async () => {
  const item = await findRecord(Alert, req.params.id, await scopeOf(req.user));
  const outcome = await change(item);
  if (outcome === false) return res.json(asIncident(item));
  try { await item.save(); }
  catch (error) {
    if (error.name === "VersionError" || error.code === 11000) fail(409, "The incident changed. Refresh before trying again.");
    throw error;
  }
  await broadcast(item, outcome);
  res.json(asIncident(item));
});
function requireState(item, allowed) {
  if (!allowed.includes(statusOf(item))) fail(409, "This action is unavailable in the current incident status");
}

router.get("/alerts", ...staff, wrap(async (req, res) => {
  const filters = [await scopeOf(req.user)];
  for (const key of ["tankId", "villageId"]) if (req.query[key] !== undefined) filters.push({ [key]: checkId(req.query[key]) });
  if (req.query.level !== undefined) filters.push({ level: choice(["Moderate", "Poor"])(req.query.level, "severity") });
  if (req.query.status !== undefined) {
    const status = choice(Alert.statuses)(req.query.status, "status");
    const legacy = { open: { acknowledged: { $ne: true }, assignedWorkerId: null },
      acknowledged: { acknowledged: true, assignedWorkerId: null }, assigned: { assignedWorkerId: { $ne: null } } };
    filters.push({ $or: [{ status }, ...(legacy[status] ? [{ status: null, ...legacy[status] }] : [])] });
  }
  const view = req.query.view;
  if (view === "active") filters.push({ status: { $ne: "resolved" } });
  if (view === "assigned") filters.push({ status: { $ne: "resolved" }, assignedWorkerId: { $ne: null } });
  if (req.query.q !== undefined) {
    const tankIds = await Tank.distinct("_id", searchFilter(req.query, ["code", "name"]));
    const search = searchFilter(req.query, ["message", "condition", "issues"]);
    filters.push({ $or: [...search.$or, { tankId: { $in: tankIds } }] });
  }
  const dateRange = {};
  for (const [key, compare] of [["from", "$gte"], ["to", "$lte"]]) {
    if (req.query[key] === undefined) continue;
    if (typeof req.query[key] !== "string" || !Number.isFinite(Date.parse(req.query[key]))) fail(400, "Invalid date range");
    dateRange[compare] = new Date(req.query[key]);
  }
  if (dateRange.$gte > dateRange.$lte) fail(400, "End date must follow start date");
  if (Object.keys(dateRange).length) filters.push({ createdAt: dateRange });
  const items = await Alert.find({ $and: filters }).sort({ updatedAt: -1, _id: -1 })
    .limit(positiveInt(req.query.limit, 30, 100)).populate("reading").lean();
  const tanks = await Tank.find({ _id: { $in: items.map((item) => item.tankId).filter(Boolean) } })
    .select("code name latitude longitude").lean();
  const byId = new Map(tanks.map((tank) => [String(tank._id), tank]));
  res.json(items.map((item) => ({ ...asIncident(item), tankSummary: byId.get(String(item.tankId)) || null })));
}));
router.get("/alerts/:id", ...staff, wrap(async (req, res) => {
  const incident = await findRecord(Alert, req.params.id, await scopeOf(req.user));
  const recovery = statusOf(incident) === "resolved"
    ? { ready: true, readings: await Reading.find({ _id: { $in: incident.resolutionReadings } }).lean(),
      reason: "An administrator verified these measurements." }
    : await recoveryEvidence(incident);
  await incident.populate(["reading", "lastReading"]);
  if (req.user.role === "Admin") await incident.populate({ path: "audit.actor", select: "name" });
  res.json({ ...asIncident(incident), recovery, operationalLimits: LIMITS });
}));
router.patch("/alerts/:id/ack", ...admin, wrap((req, res) => details(req, res, (item) => {
  if (statusOf(item) === "acknowledged") return false;
  requireState(item, ["open"]);
  event(item, "acknowledged", { actor: req.user, to: "acknowledged" });
})));
router.post("/alerts/ack-all", ...admin, wrap(async (req, res) => {
  await mutate(async () => {
    const open = { $or: [{ status: "open" }, { status: null, acknowledged: { $ne: true }, assignedWorkerId: null }] };
    for await (const item of Alert.find(open).cursor()) {
      event(item, "acknowledged", { actor: req.user, to: "acknowledged" });
      await item.save();
      await broadcast(item);
    }
  });
  res.json({ ok: true });
}));
router.patch("/alerts/:id/assignment", ...admin, wrap((req, res) => details(req, res, async (item) => {
  requireState(item, ["acknowledged", "assigned", "in_progress", "awaiting_verification"]);
  const { workerId } = fieldsFrom(req.body, { workerId: (value) => value === null ? null : checkId(value) }, ["workerId"]);
  if (!item.tankId) fail(409, "Assign a registered tank incident");
  if (workerId && !await User.exists({ _id: workerId, role: "Worker", active: { $ne: false } })) fail(400, "Assign an active maintenance worker");
  if (String(item.assignedWorkerId) === String(workerId)) return false;
  const previousWorker = item.assignedWorkerId;
  item.set({ assignedWorkerId: workerId, assignedAt: workerId ? new Date() : null, workStartedAt: null });
  event(item, workerId ? previousWorker ? "reassigned" : "assigned" : "unassigned", {
    actor: req.user, to: workerId ? "assigned" : "acknowledged", worker: workerId, notify: Boolean(workerId),
  });
  return workerId ? "incidentAssignment" : "alert";
})));
router.patch("/alerts/:id/start", ...worker, wrap((req, res) => details(req, res, (item) => {
  requireState(item, ["assigned"]);
  item.workStartedAt = new Date();
  event(item, "started", { actor: req.user, to: "in_progress" });
})));
router.patch("/alerts/:id/notes", ...worker, wrap((req, res) => details(req, res, (item) => {
  requireState(item, ["in_progress"]);
  const { kind, note } = fieldsFrom(req.body, { kind: choice(["investigation", "correction"]), note: noteField }, ["kind", "note"]);
  if (kind === "correction") {
    item.lastCorrectionAt = new Date();
    item.recoveryReading = null;
  }
  event(item, kind, { actor: req.user, note });
})));
router.patch("/alerts/:id/submit", ...worker, wrap((req, res) => details(req, res, (item) => {
  requireState(item, ["in_progress"]);
  if (!item.workStartedAt || !item.lastCorrectionAt || +item.lastCorrectionAt < +item.workStartedAt) fail(409, "Record corrective work before submitting");
  event(item, "submitted", { actor: req.user, to: "awaiting_verification", notify: true });
})));
router.patch("/alerts/:id/resolve", ...admin, wrap((req, res) => details(req, res, async (item) => {
  requireState(item, ["awaiting_verification"]);
  const note = noteData(req.body);
  const recovery = await recoveryEvidence(item);
  if (!recovery.ready) fail(409, recovery.reason);
  item.resolutionReadings = recovery.readings.map((reading) => reading._id);
  item.resolvedAt = new Date();
  event(item, "resolved", { actor: req.user, to: "resolved", note, reading: item.resolutionReadings[0], notify: true });
})));
router.patch("/alerts/:id/reopen", ...admin, wrap((req, res) => details(req, res, async (item) => {
  requireState(item, ["awaiting_verification", "resolved"]);
  const note = noteData(req.body);
  if (item.condition && await Alert.exists({ _id: { $ne: item._id }, tankId: item.tankId, condition: item.condition, active: true })) {
    fail(409, "A new incident already tracks this condition");
  }
  const assigned = item.assignedWorkerId && await User.exists({ _id: item.assignedWorkerId, role: "Worker", active: { $ne: false } });
  item.reopenedAt = new Date();
  item.recoveryReading = null;
  if (!assigned) item.set({ assignedWorkerId: null, assignedAt: null });
  if (assigned) item.workStartedAt = new Date();
  event(item, "reopened", { actor: req.user, to: assigned ? "in_progress" : "acknowledged", note, notify: true });
})));

module.exports = { incidentsRouter: router };
