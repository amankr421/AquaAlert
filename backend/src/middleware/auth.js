const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Village = require("../models/Village");
const { jwtSecret } = require("../config");
const { fail, wrap } = require("../http");

const MONITORS = ["Admin", "Operator"];
const STAFF = [...MONITORS, "Worker"];

async function authenticate(token) {
  if (typeof token !== "string" || token.length > 4096) fail(401, "Authentication required");
  const secret = jwtSecret();
  let payload;
  try {
    payload = jwt.verify(token, secret, { algorithms: ["HS256"], issuer: "aquaalert", audience: "aquaalert-staff" });
  } catch {
    fail(401, "Invalid or expired token");
  }
  if (!mongoose.isObjectIdOrHexString(payload.sub)) fail(401, "Invalid or expired token");
  const user = await User.findOne({ _id: payload.sub, active: { $ne: false } }).select("+authVersion");
  if (!user || (user.authVersion || 0) !== payload.version) fail(401, "Invalid or expired token");
  return user;
}

const requireAuth = wrap(async (req, _res, next) => {
  req.user = await authenticate(req.get("Authorization")?.match(/^Bearer (\S+)$/i)?.[1]);
  next();
});

function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user?.role)) return res.status(403).json({ error: "Insufficient permission" });
    next();
  };
}

async function operatorVillageIds(user) {
  return Village.distinct("_id", { operatorId: user._id, status: "active" });
}

async function monitoringScope(user) {
  return user.role === "Admin" ? {} : { villageId: { $in: await operatorVillageIds(user) } };
}

module.exports = { authenticate, requireAuth, requireRole, operatorVillageIds, monitoringScope, MONITORS, STAFF };
