const router = require("express").Router();
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { jwtSecret } = require("../config");
const { fail, wrap, rateLimit } = require("../http");
const { requireAuth, requireRole, STAFF } = require("../middleware/auth");
const { publicUser, validEmail, normalizeEmail, hashPassword, accountVersion, activeSessionFilter, requireCurrentPassword } = require("../services/accounts");
const { fieldsFrom, textField } = require("../services/registry");

// Compare against a dummy hash for unknown accounts to avoid an obvious timing difference.
const dummyHash = bcrypt.hashSync("unused-authentication-filler", 12);
const staff = [requireAuth, requireRole(...STAFF)];
const accountLimit = rateLimit(10, 15 * 60 * 1000, (req) => req.user.id, { countSuccess: false });

function session(user) {
  const token = jwt.sign({ version: accountVersion(user) }, jwtSecret(), {
    subject: user.id, issuer: "aquaalert", audience: "aquaalert-staff",
    algorithm: "HS256", expiresIn: process.env.JWT_EXPIRES_IN || "8h",
  });
  return { token, user: publicUser(user) };
}

async function updateAccount(user, update) {
  let updated;
  try {
    updated = await User.findOneAndUpdate(activeSessionFilter(user), update, { new: true, runValidators: true }).select("+authVersion");
  } catch (error) {
    if (error.code === 11000) fail(409, "This email address is already in use");
    throw error;
  }
  if (!updated) fail(401, "Sign in again to continue");
  return updated;
}

router.post("/register", (_req, res) => res.status(403).json({ error: "Staff accounts are created by an administrator" }));

router.post("/login", rateLimit(10, 15 * 60 * 1000, undefined, { countSuccess: false }), wrap(async (req, res) => {
  const { email, password } = req.body || {};
  if (!validEmail(email) || typeof password !== "string" || !password || Buffer.byteLength(password) > 72)
    fail(400, "Valid email and password are required");
  const user = await User.findOne({ email: email.trim().toLowerCase() }).select("+password +authVersion");
  const ok = await bcrypt.compare(password, user?.password || dummyHash);
  if (!ok || !user || user.active === false || !STAFF.includes(user.role)) fail(401, "Invalid email or password");
  res.json(session(user));
}));

router.get("/me", requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

router.patch("/me", ...staff, accountLimit, wrap(async (req, res) => {
  const { name, email, currentPassword } = fieldsFrom(req.body, {
    name: textField(100), email: normalizeEmail, currentPassword: (value) => value,
  }, ["name", "email"]);
  if (email !== req.user.email) await requireCurrentPassword(req.user, currentPassword);
  const user = await updateAccount(req.user, { $set: { name, email } });
  res.json({ user: publicUser(user) });
}));

router.post("/me/change-password", ...staff, accountLimit, wrap(async (req, res) => {
  const { currentPassword, newPassword, confirmation } = fieldsFrom(req.body, {
    currentPassword: (value) => value, newPassword: (value) => value, confirmation: (value) => value,
  }, ["currentPassword", "newPassword", "confirmation"]);
  if (newPassword !== confirmation) fail(400, "The new passwords must match");
  if (newPassword === currentPassword) fail(400, "Choose a different new password");
  await requireCurrentPassword(req.user, currentPassword);
  const password = await hashPassword(newPassword);
  const user = await updateAccount(req.user, { $set: { password }, $inc: { authVersion: 1 } });
  res.json(session(user));
}));

module.exports = router;
