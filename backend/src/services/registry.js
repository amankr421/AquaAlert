const crypto = require("node:crypto");
const mongoose = require("mongoose");
const Village = require("../models/Village");
const Tank = require("../models/Tank");
const Device = require("../models/Device");
const User = require("../models/User");
const { fail, positiveInt } = require("../http");

const modeIntervals = { demo: [5, 5], normal: [300, 3600], critical: [60, 300] };
const own = (obj, key) => Object.hasOwn(obj, key);

// Keep cross-collection registry changes ordered within the single Node API process.
let lastMutation = Promise.resolve();
function mutate(handler) {
  const result = lastMutation.then(handler);
  lastMutation = result.catch(() => {});
  return result;
}

function checkId(value) {
  if (!mongoose.isObjectIdOrHexString(value)) fail(400, "Invalid record ID");
  return value;
}

function textField(max, allowEmpty = false) {
  return (value, key) => {
    if (typeof value !== "string" || (!allowEmpty && !value.trim()) || value.trim().length > max)
      fail(400, `Invalid ${key}`);
    return value.trim();
  };
}

function numberField(min, max, integer = false) {
  return (value, key) => {
    if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value)))
      fail(400, `Invalid ${key}`);
    return value;
  };
}

function choice(values) {
  return (value, key) => {
    if (!values.includes(value)) fail(400, `Invalid ${key}`);
    return value;
  };
}

function boolField(value, key) {
  if (typeof value !== "boolean") fail(400, `Invalid ${key}`);
  return value;
}

function identifier(pattern, uppercase = false) {
  return (value, key) => {
    const clean = textField(64)(value, key);
    const normalized = uppercase ? clean.toUpperCase() : clean;
    if (!pattern.test(normalized)) fail(400, `Invalid ${key}`);
    return normalized;
  };
}

const nullable = (parse) => (value, key) => value === null ? null : parse(value, key);
const location = {
  latitude: nullable(numberField(-90, 90)),
  longitude: nullable(numberField(-180, 180)),
  demo: boolField,
};
const count = nullable(numberField(0, Number.MAX_SAFE_INTEGER, true));
const interval = numberField(1, 7 * 86400, true);
const tankCode = identifier(/^AQ-[0-9]{3,12}$/, true);
const deviceCode = identifier(/^[A-Za-z0-9][A-Za-z0-9._-]*$/);
const fields = {
  village: {
    code: identifier(/^[A-Z0-9][A-Z0-9-]*$/, true),
    name: textField(100), state: textField(100), district: textField(100),
    block: textField(100), gramPanchayat: textField(120),
    population: count, householdCount: count, operatorId: nullable(checkId), demo: boolField, ...location,
  },
  tank: {
    code: tankCode, name: textField(100), villageId: checkId,
    capacityLitres: nullable(numberField(1, Number.MAX_SAFE_INTEGER)),
    connectedHouseholds: count, advisory: textField(800, true), advisoryHi: textField(800, true), demo: boolField, ...location,
  },
  device: {
    deviceId: deviceCode, name: textField(100), tankId: nullable(checkId),
    firmwareVersion: nullable(textField(64)), allowedOrigin: choice(["physical", "wokwi", "software"]),
    mode: choice(Object.keys(modeIntervals)), samplingIntervalSec: interval, reportingIntervalSec: interval,
    maintenance: boolField, demo: boolField,
  },
};

function fieldsFrom(body, allowed, required = []) {
  if (!body || typeof body !== "object" || Array.isArray(body)) fail(400, "Expected a JSON object");
  const entries = Object.entries(body);
  if (!entries.length || required.some((key) => !own(body, key))) fail(400, "Required fields are missing");
  return Object.fromEntries(entries.map(([key, value]) => {
    if (!own(allowed, key)) fail(400, `Unexpected or immutable field: ${key}`);
    return [key, allowed[key](value, key)];
  }));
}

function ensureCoordinates(record, updates) {
  const { latitude, longitude } = { ...record, ...updates };
  if ((latitude == null) !== (longitude == null)) fail(400, "Latitude and longitude must be provided together");
}

async function requireOperator(id) {
  if (id && !await User.exists({ _id: id, role: "Operator", active: { $ne: false } }))
    fail(400, "Assign an active village operator");
}

async function activeVillage(id) {
  const village = await Village.findOne({ _id: id, status: "active" });
  if (!village) fail(400, "Active village not found");
  return village;
}

async function activeTank(id) {
  const tank = await Tank.findOne({ _id: id, status: "active" });
  if (!tank) fail(400, "Active tank not found");
  return tank;
}

async function findRecord(Model, id, scope = {}) {
  const record = await Model.findOne({ $and: [scope, { _id: checkId(id) }] });
  if (!record) fail(404, "Record not found");
  return record;
}

const newCredential = () => crypto.randomBytes(32).toString("base64url");
// Generated 256-bit credentials are high-entropy bearer secrets, not human passwords.
const credentialVerifier = (credential) => crypto.createHash("sha256").update(credential).digest("hex");

function freshnessWindowMs(device) {
  const interval = device.reportingIntervalSec * 1000;
  const window = interval + Math.max(5000, interval / 4);
  return device.demo && device.allowedOrigin === "wokwi" && device.mode === "demo" ? Math.max(window, 20_000) : window;
}

function publicDevice(device, now = Date.now()) {
  const { credentialVerifier: _secret, wokwiSession: _session, ...record } = device.toObject();
  const offlineTimeoutMs = freshnessWindowMs(record);
  // Devices written before telemetry receipt was tracked use their stored measurement time.
  const legacyTelemetryAt = record.lastMeasurementAt && record.lastCommunicationAt
    ? new Date(Math.min(+record.lastMeasurementAt, +record.lastCommunicationAt)) : record.lastMeasurementAt;
  const lastTelemetryAt = record.lastTelemetryAt ?? legacyTelemetryAt ?? null;
  let connectionStatus = "online";
  if (record.status === "disabled") connectionStatus = "disabled";
  else if (record.maintenance) connectionStatus = "maintenance";
  else if (!lastTelemetryAt) connectionStatus = "awaiting";
  else if (now - +lastTelemetryAt > offlineTimeoutMs) connectionStatus = "offline";
  const monitoringStatus = connectionStatus === "online" &&
    (!record.lastMeasurementAt || now - +record.lastMeasurementAt > offlineTimeoutMs) ? "stale" : connectionStatus;
  return { ...record, lastTelemetryAt, offlineTimeoutMs, connectionStatus, monitoringStatus };
}

function normalizeIntervals(input, existing) {
  const mode = input.mode ?? existing?.mode ?? "normal";
  const [sampling, reporting] = modeIntervals[mode];
  const changed = existing?.mode !== mode;
  input.samplingIntervalSec ??= changed ? sampling : existing.samplingIntervalSec;
  input.reportingIntervalSec ??= changed ? reporting : existing.reportingIntervalSec;
  if (input.reportingIntervalSec < input.samplingIntervalSec) fail(400, "Report interval must be at least the sample interval");
}

async function pageResults(Model, query, filter, serialize = (record) => record) {
  const page = positiveInt(query.page, 1, 10000);
  const limit = positiveInt(query.limit, 25, 100);
  const [docs, total] = await Promise.all([
    Model.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit),
    Model.countDocuments(filter),
  ]);
  return { items: docs.map(serialize), total, page, limit, pages: Math.ceil(total / limit) };
}

function searchFilter(query, searchable) {
  if (query.q === undefined) return {};
  const search = textField(80)(query.q, "q");
  const literal = [...search].map((char) => "\\^$.*+?()[]{}|".includes(char) ? "\\" + char : char).join("");
  return { $or: searchable.map((key) => ({ [key]: { $regex: literal, $options: "i" } })) };
}

module.exports = {
  Village, Tank, Device, fields, fieldsFrom, own, checkId, textField, choice, boolField, tankCode, deviceCode,
  mutate, ensureCoordinates, requireOperator, activeVillage, activeTank, findRecord, newCredential,
  credentialVerifier, publicDevice, freshnessWindowMs, normalizeIntervals, pageResults, searchFilter, modeIntervals,
};
