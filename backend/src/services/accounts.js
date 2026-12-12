const bcrypt = require("bcrypt");
const User = require("../models/User");
const { fail } = require("../http");
const { STAFF } = require("../middleware/auth");

const HASH_ROUNDS = 12;

function validEmail(value) {
  return typeof value === "string" && value.trim().length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function normalizeEmail(value) {
  if (!validEmail(value)) fail(400, "Invalid email");
  return value.trim().toLowerCase();
}

function hashPassword(password) {
  if (typeof password !== "string" || password.length < 12 || Buffer.byteLength(password) > 72)
    fail(400, "Password must contain at least 12 characters and at most 72 bytes");
  return bcrypt.hash(password, HASH_ROUNDS);
}

const accountVersion = (user) => user.authVersion || 0;
function activeSessionFilter(user) {
  const version = accountVersion(user);
  return { _id: user._id, active: { $ne: false }, authVersion: version || { $in: [null, 0] } };
}

async function requireCurrentPassword(user, password) {
  if (typeof password !== "string" || !password || Buffer.byteLength(password) > 72)
    fail(400, "Enter your current password");
  const account = await User.findOne(activeSessionFilter(user)).select("+password");
  if (!account) fail(401, "Sign in again to continue");
  if (!await bcrypt.compare(password, account.password)) fail(403, "Current password is incorrect");
}

function publicUser(user) {
  return { id: user.id || String(user._id), name: user.name, email: user.email, role: user.role, active: user.active !== false, demo: user.demo === true };
}

async function accountFields({ name, email, password, role, demo = false }) {
  if (typeof name !== "string" || !name.trim() || name.trim().length > 100) fail(400, "Invalid name");
  email = normalizeEmail(email);
  if (!STAFF.includes(role)) fail(400, "Invalid staff role");
  if (typeof demo !== "boolean") fail(400, "Invalid demo flag");
  return { name: name.trim(), email, password: await hashPassword(password), role, demo };
}

module.exports = { accountFields, publicUser, validEmail, normalizeEmail, hashPassword, accountVersion, activeSessionFilter, requireCurrentPassword };
