const Reading = require("../src/models/Reading");
const Alert = require("../src/models/Alert");
const Feedback = require("../src/models/Feedback");
const { Device, Tank } = require("../src/services/registry");
const { runLocal } = require("./local-database");

async function legacyMappingReport() {
  const [total, linked, groups, alertsWithoutTank, feedbackWithoutTank] = await Promise.all([
    Reading.countDocuments(), Reading.countDocuments({ tankId: { $type: "objectId" }, deviceRef: { $type: "objectId" } }),
    Reading.aggregate([
      { $match: { $nor: [{ tankId: { $type: "objectId" }, deviceRef: { $type: "objectId" } }] } },
      { $group: { _id: "$device_id", count: { $sum: 1 } } },
    ]),
    Alert.countDocuments({ tankId: null }),
    Feedback.countDocuments({ tankId: null }),
  ]);
  let candidates = 0;
  let ambiguous = 0;
  let unmatched = 0;
  for (const { _id: deviceId, count } of groups) {
    // Anonymous legacy IDs can coincide with later registration or test data.
    if (typeof deviceId !== "string" || !deviceId || deviceId.startsWith("simulator_")) {
      unmatched += count;
      continue;
    }
    const devices = await Device.find({ deviceId, tankId: { $type: "objectId" } }).select("tankId").limit(2);
    if (devices.length > 1) ambiguous += count;
    else if (devices.length === 1 && await Tank.exists({ _id: devices[0].tankId })) candidates += count;
    else unmatched += count;
  }
  return {
    dryRun: true, totalReadings: total, linkedReadings: linked, candidateReadings: candidates,
    ambiguousReadings: ambiguous, unmatchedReadings: unmatched, alertsWithoutTank, feedbackWithoutTank,
    note: "An exact current device ID is only a candidate. Historical assignment needs independent confirmation.",
  };
}

if (require.main === module) runLocal(async () => console.log(JSON.stringify(await legacyMappingReport(), null, 2)), { readOnly: true });

module.exports = { legacyMappingReport };
