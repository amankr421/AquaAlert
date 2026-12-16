const router = require("express").Router();
const Alert = require("../models/Alert");
const User = require("../models/User");
const { fail, wrap, rateLimit } = require("../http");
const { requireAuth, requireRole, operatorVillageIds, monitoringScope, MONITORS, STAFF } = require("../middleware/auth");
const { accountFields, publicUser, normalizeEmail, hashPassword, requireCurrentPassword } = require("../services/accounts");
const {
  Village, Tank, Device, fields, fieldsFrom, own, checkId, choice, boolField, mutate,
  ensureCoordinates, requireOperator, activeVillage, activeTank, findRecord, newCredential,
  credentialVerifier, publicDevice, normalizeIntervals, pageResults, searchFilter,
} = require("../services/registry");

const admin = requireRole("Admin");
const monitor = requireRole(...MONITORS);
const staff = requireRole(...STAFF);
const write = (handler) => wrap((req, res) => mutate(() => handler(req, res)));
const { code: _villageCode, demo: _villageDemo, ...villageUpdates } = fields.village;
const { code: _tankCode, ...tankUpdates } = fields.tank;
const { deviceId: _deviceId, ...deviceUpdates } = fields.device;

function filters(query, searchable, statuses) {
  const filter = searchFilter(query, searchable);
  if (query.status !== undefined) filter.status = choice(statuses)(query.status, "status");
  if (query.demo !== undefined) filter.demo = choice(["true", "false"])(query.demo, "demo") === "true";
  return filter;
}

function scopeToReference(scope, key, value) {
  if (value !== undefined) checkId(value);
  if (value === undefined) return scope;
  // An explicit filter must narrow the authorization filter, even when its ID is out of scope.
  return { $and: [scope, { [key]: value }] };
}

async function tankScope(user) {
  if (user.role === "Admin") return {};
  if (user.role === "Operator") return monitoringScope(user);
  const ids = await Alert.distinct("tankId", { assignedWorkerId: user._id, tankId: { $type: "objectId" } });
  return { _id: { $in: ids } };
}

async function deviceScope(user) {
  if (user.role === "Admin") return {};
  return { tankId: { $in: await Tank.distinct("_id", await monitoringScope(user)) } };
}

router.get("/villages", requireAuth, monitor, wrap(async (req, res) => {
  const scope = req.user.role === "Admin" ? {} : { operatorId: req.user._id, status: "active" };
  const filter = filters(req.query, ["code", "name", "state", "district", "block", "gramPanchayat"], ["active", "archived"]);
  if (req.query.state !== undefined) filter.state = fields.village.state(req.query.state, "state");
  if (req.query.district !== undefined) filter.district = fields.village.district(req.query.district, "district");
  res.json(await pageResults(Village, req.query, { $and: [filter, scope] }));
}));

router.post("/villages", requireAuth, admin, write(async (req, res) => {
  const input = fieldsFrom(req.body, fields.village, ["code", "name", "state", "district", "block", "gramPanchayat"]);
  ensureCoordinates({}, input);
  await requireOperator(input.operatorId);
  res.status(201).json(await Village.create(input));
}));

router.get("/villages/:id", requireAuth, monitor, wrap(async (req, res) => {
  const scope = req.user.role === "Admin" ? {} : { operatorId: req.user._id, status: "active" };
  res.json(await findRecord(Village, req.params.id, scope));
}));

router.patch("/villages/:id", requireAuth, admin, write(async (req, res) => {
  const village = await findRecord(Village, req.params.id);
  if (village.status !== "active") fail(409, "Archived villages cannot be changed");
  const input = fieldsFrom(req.body, villageUpdates);
  ensureCoordinates(village.toObject(), input);
  if (own(input, "operatorId") && String(input.operatorId) !== String(village.operatorId)) await requireOperator(input.operatorId);
  village.set(input);
  res.json(await village.save());
}));

router.post("/villages/:id/archive", requireAuth, admin, write(async (req, res) => {
  const village = await findRecord(Village, req.params.id);
  if (await Tank.exists({ villageId: village._id, status: "active" })) fail(409, "Archive or move active tanks first");
  village.status = "archived";
  res.json(await village.save());
}));

router.get("/tanks", requireAuth, monitor, wrap(async (req, res) => {
  const filter = filters(req.query, ["code", "name"], ["active", "archived"]);
  const scope = scopeToReference(await tankScope(req.user), "villageId", req.query.villageId);
  res.json(await pageResults(Tank, req.query, { $and: [filter, scope] }));
}));

router.post("/tanks", requireAuth, admin, write(async (req, res) => {
  const input = fieldsFrom(req.body, fields.tank, ["code", "name", "villageId"]);
  ensureCoordinates({}, input);
  const village = await activeVillage(input.villageId);
  if (village.demo) input.demo = true;
  res.status(201).json(await Tank.create(input));
}));

router.get("/tanks/:id", requireAuth, staff, wrap(async (req, res) => {
  const tank = await findRecord(Tank, req.params.id, await tankScope(req.user));
  if (req.user.role === "Worker") {
    const village = await Village.findById(tank.villageId).select("name district").lean();
    return res.json({ _id: tank.id, code: tank.code, name: tank.name, villageId: tank.villageId,
      villageName: village?.name, district: village?.district,
      latitude: tank.latitude, longitude: tank.longitude, status: tank.status, demo: tank.demo });
  }
  res.json(tank);
}));

router.patch("/tanks/:id", requireAuth, admin, write(async (req, res) => {
  const tank = await findRecord(Tank, req.params.id);
  if (tank.status !== "active") fail(409, "Archived tanks cannot be changed");
  const input = fieldsFrom(req.body, tankUpdates);
  ensureCoordinates(tank.toObject(), input);
  const village = await activeVillage(input.villageId ?? tank.villageId);
  if (own(input, "demo") && input.demo !== tank.demo) fail(409, "The demonstration designation is permanent");
  if (village.demo && !tank.demo) fail(409, "A real tank cannot be moved to a demonstration village");
  tank.set(input);
  res.json(await tank.save());
}));

router.post("/tanks/:id/archive", requireAuth, admin, write(async (req, res) => {
  const tank = await findRecord(Tank, req.params.id);
  if (await Device.exists({ tankId: tank._id, status: "active" })) fail(409, "Disable or move the active device first");
  tank.status = "archived";
  res.json(await tank.save());
}));

async function requireCompatibleTank(id, demo, origin) {
  if (!demo && origin !== "physical") fail(400, "Simulated telemetry requires a demonstration device");
  if (!id) return;
  const tank = await activeTank(id);
  if (tank.demo !== demo || (!tank.demo && origin !== "physical"))
    fail(400, "Demonstration devices and simulated telemetry require a demonstration tank");
}

router.get("/devices", requireAuth, monitor, wrap(async (req, res) => {
  const filter = filters(req.query, ["deviceId", "name", "firmwareVersion"], ["active", "disabled"]);
  if (req.query.mode !== undefined) filter.mode = fields.device.mode(req.query.mode, "mode");
  if (req.query.allowedOrigin !== undefined) filter.allowedOrigin = fields.device.allowedOrigin(req.query.allowedOrigin, "allowedOrigin");
  const scope = scopeToReference(await deviceScope(req.user), "tankId", req.query.tankId);
  res.json(await pageResults(Device, req.query, { $and: [filter, scope] }, (record) => publicDevice(record)));
}));

router.post("/devices", requireAuth, admin, write(async (req, res) => {
  const input = fieldsFrom(req.body, fields.device, ["deviceId", "name", "allowedOrigin"]);
  input.demo ??= input.allowedOrigin !== "physical";
  normalizeIntervals(input);
  await requireCompatibleTank(input.tankId, input.demo, input.allowedOrigin);
  const credential = newCredential();
  const device = await Device.create({ ...input, credentialVerifier: credentialVerifier(credential) });
  res.set("Cache-Control", "no-store").status(201).json({ device: publicDevice(device), credential });
}));

router.get("/devices/:id", requireAuth, monitor, wrap(async (req, res) => {
  res.json(publicDevice(await findRecord(Device, req.params.id, await deviceScope(req.user))));
}));

router.patch("/devices/:id", requireAuth, admin, write(async (req, res) => {
  const device = await findRecord(Device, req.params.id);
  if (device.status !== "active") fail(409, "Disabled devices cannot be changed");
  const input = fieldsFrom(req.body, deviceUpdates);
  if (own(input, "demo") && input.demo !== device.demo) fail(409, "The demonstration designation is permanent");
  const tankId = own(input, "tankId") ? input.tankId : device.tankId;
  await requireCompatibleTank(tankId, device.demo, input.allowedOrigin ?? device.allowedOrigin);
  normalizeIntervals(input, device);
  if (String(tankId) !== String(device.tankId) || (input.allowedOrigin && input.allowedOrigin !== device.allowedOrigin)) {
    input.lastCommunicationAt = null;
    input.lastTelemetryAt = null;
    input.lastMeasurementAt = null;
    input.lastAuthenticatedCommunicationAt = null;
    input.assignmentChangedAt = new Date();
    device.set("wokwiSession", undefined);
  }
  device.set(input);
  res.json(publicDevice(await device.save()));
}));

router.post("/devices/:id/disable", requireAuth, admin, write(async (req, res) => {
  const device = await findRecord(Device, req.params.id);
  device.status = "disabled";
  device.set("wokwiSession", undefined);
  res.json(publicDevice(await device.save()));
}));

router.post("/devices/:id/rotate-credential", requireAuth, admin, write(async (req, res) => {
  const device = await findRecord(Device, req.params.id);
  if (device.status !== "active") fail(409, "Disabled devices cannot be changed");
  const credential = newCredential();
  device.credentialVerifier = credentialVerifier(credential);
  device.set("wokwiSession", undefined);
  await device.save();
  res.set("Cache-Control", "no-store").json({ credential });
}));

router.get("/admin/users", requireAuth, admin, wrap(async (req, res) => {
  const filter = searchFilter(req.query, ["name", "email"]);
  if (req.query.role !== undefined) filter.role = choice([...STAFF, "Citizen"])(req.query.role, "role");
  if (req.query.staff === "true") filter.role ??= { $in: ["Operator", "Worker"] };
  res.json(await pageResults(User, req.query, filter, publicUser));
}));
router.get("/admin/users/:id", requireAuth, admin, wrap(async (req, res) => {
  res.json(publicUser(await findRecord(User, req.params.id)));
}));

const administratorCreationLimit = rateLimit(10, 15 * 60 * 1000, (req) => req.user.id, { countSuccess: false });
router.post("/admin/users", requireAuth, admin, administratorCreationLimit, write(async (req, res) => {
  const input = req.body || {};
  if (input.role === "Admin") await requireCurrentPassword(req.user, input.currentPassword);
  try {
    res.status(201).json(publicUser(await User.create(await accountFields(input))));
  } catch (error) {
    if (error.code === 11000) fail(409, "This email address is already in use");
    throw error;
  }
}));

router.patch("/admin/users/:id", requireAuth, admin, write(async (req, res) => {
  const input = fieldsFrom(req.body, { name: fields.village.name, email: normalizeEmail, active: boolField, role: choice(STAFF) });
  const user = await findRecord(User, req.params.id);
  if (user.role === "Admin" && (input.active === false || (input.role && input.role !== "Admin"))) {
    if (user.id === req.user.id) fail(409, "You cannot revoke your own administrative access");
  }
  if (user.role === "Operator" && input.role && input.role !== "Operator" && await Village.exists({ operatorId: user._id, status: "active" }))
    fail(409, "Reassign the operator's villages first");
  if (user.role === "Worker" && input.role && input.role !== "Worker" && await Alert.exists({ assignedWorkerId: user._id }))
    fail(409, "Reassign the worker's incidents first");
  const securityChange = (own(input, "role") && input.role !== user.role) ||
    (own(input, "email") && input.email !== user.email) || (own(input, "active") && input.active !== (user.active !== false));
  await User.updateOne({ _id: user._id }, { $set: input, ...(securityChange ? { $inc: { authVersion: 1 } } : {}) });
  res.json(publicUser(await User.findById(user._id)));
}));

router.post("/admin/users/:id/reset-password", requireAuth, admin, write(async (req, res) => {
  const user = await findRecord(User, req.params.id, { role: { $in: ["Operator", "Worker"] } });
  const { password } = fieldsFrom(req.body, { password: (value) => value }, ["password"]);
  const hash = await hashPassword(password);
  await User.updateOne({ _id: user._id }, { $set: { password: hash }, $inc: { authVersion: 1 } });
  res.set("Cache-Control", "no-store").status(204).end();
}));

module.exports = { registry: router };
