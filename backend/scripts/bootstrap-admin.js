const { Types } = require("mongoose");
const User = require("../src/models/User");
const { accountFields } = require("../src/services/accounts");
const { fail } = require("../src/http");
const { runLocal } = require("./local-database");

async function bootstrapAdmin(env = process.env) {
  const input = await accountFields({
    email: env.BOOTSTRAP_ADMIN_EMAIL, password: env.BOOTSTRAP_ADMIN_PASSWORD,
    name: env.BOOTSTRAP_ADMIN_NAME || "Central Administrator", role: "Admin",
  });
  const existing = await User.findOne({ role: "Admin", email: input.email, active: { $ne: false } });
  if (existing) return existing;
  if (await User.exists({ role: "Admin" })) fail(409, "An administrator already exists. Use authorized staff management.");
  // A stable ID makes competing first-admin attempts mutually exclusive.
  return User.create({ ...input, _id: new Types.ObjectId("a071a1e27000000000000001") });
}

if (require.main === module) runLocal(async () => {
  await User.init();
  await bootstrapAdmin();
  console.log("Initial administrator is ready");
});

module.exports = { bootstrapAdmin };
