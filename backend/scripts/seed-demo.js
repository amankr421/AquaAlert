const User = require("../src/models/User");
const bcrypt = require("bcrypt");
const { accountFields } = require("../src/services/accounts");
const { Village, Tank, Device, credentialVerifier, newCredential } = require("../src/services/registry");
const { fail } = require("../src/http");
const { runLocal } = require("./local-database");

async function seedRecord(Model, identity, values) {
  const existing = await Model.findOne(identity);
  if (existing) {
    if (!existing.demo) fail(409, "Seed identity already belongs to a non-demonstration record");
    return existing;
  }
  return Model.create({ ...identity, ...values, demo: true });
}

async function seedDemo(env = process.env) {
  const roles = [["Admin", "ADMIN"], ["Operator", "OPERATOR"], ["Worker", "WORKER"]];
  const accounts = {};
  const userPlans = await Promise.all(roles.map(async ([role, key]) => {
    const input = await accountFields({ name: `Demo ${role}`, email: env[`DEMO_${key}_EMAIL`],
      password: env[`DEMO_${key}_PASSWORD`], role, demo: true });
    const existing = await User.findOne({ email: input.email }).select("+password");
    if (existing && (!existing.demo || existing.role !== role || existing.active === false))
      fail(409, "Demo account identity is unavailable");
    if (existing && !await bcrypt.compare(env[`DEMO_${key}_PASSWORD`], existing.password))
      fail(409, `The configured ${role} demo password differs from the stored account password`);
    return { role, input, existing };
  }));
  if (new Set(userPlans.map(({ input }) => input.email)).size !== userPlans.length)
    fail(400, "Demo account emails must be distinct");
  for (const { role, input, existing } of userPlans) accounts[role] = existing || await User.create(input);

  const profiles = [
    ["A", "AQ-001", "software", 31.173, 75.582],
    ["B", "AQ-002", "wokwi", 31.256, 75.701],
    ["C", "AQ-003", "software", 31.302, 75.645],
  ];
  for (const [letter, code, origin, latitude, longitude] of profiles) {
    const village = await seedRecord(Village, { code: `DEMO-${letter}` }, {
      name: `Demo Village ${letter}`, state: "Demo State", district: "Demo District", block: "Demo Block",
      gramPanchayat: `Demo Gram Panchayat ${letter}`, latitude, longitude,
      operatorId: letter === "A" ? accounts.Operator._id : null,
    });
    if (village.status !== "active") continue;
    const tank = await seedRecord(Tank, { code }, {
      name: `Demo Central Tank ${letter}`, villageId: village._id, latitude, longitude,
      advisory: "Demonstration data only. Sensor readings do not certify drinking water.",
    });
    if (tank.status !== "active" || String(tank.villageId) !== village.id) continue;
    const deviceId = `demo-device-${letter.toLowerCase()}`;
    if (await Device.exists({ tankId: tank._id, status: "active", deviceId: { $ne: deviceId } })) continue;
    await seedRecord(Device, { deviceId }, {
      name: `Demo Monitor ${letter}`, tankId: tank._id, allowedOrigin: origin, mode: "demo",
      samplingIntervalSec: 5, reportingIntervalSec: 5, credentialVerifier: credentialVerifier(newCredential()),
    });
  }
}

if (require.main === module) runLocal(async () => {
  await Promise.all([User, Village, Tank, Device].map((model) => model.init()));
  await seedDemo();
  console.log("Demonstration seed is ready");
});

module.exports = { seedDemo };
