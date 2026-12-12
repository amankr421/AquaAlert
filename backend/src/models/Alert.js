const mongoose = require("mongoose");
const statuses = ["open", "acknowledged", "assigned", "in_progress", "awaiting_verification", "resolved"];
const auditSchema = new mongoose.Schema({
  action: String,
  at: { type: Date, required: true },
  actor: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  actorRole: String,
  from: String,
  to: String,
  note: String,
  reading: { type: mongoose.Schema.Types.ObjectId, ref: "Reading" },
  worker: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  level: String,
  notify: Boolean,
});

const alertSchema = new mongoose.Schema(
  {
    reading: { type: mongoose.Schema.Types.ObjectId, ref: "Reading" },
    tankId: { type: mongoose.Schema.Types.ObjectId, ref: "Tank", default: null },
    villageId: { type: mongoose.Schema.Types.ObjectId, ref: "Village", default: null },
    assignedWorkerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    assignedAt: Date,
    level: { type: String, enum: ["Moderate", "Poor"], required: true },
    message: String,
    issues: [String],
    acknowledged: { type: Boolean, default: false },
    status: { type: String, enum: statuses },
    condition: String,
    category: { type: String, enum: ["sensor"] },
    active: Boolean,
    deviceRef: { type: mongoose.Schema.Types.ObjectId, ref: "Device" },
    lastReading: { type: mongoose.Schema.Types.ObjectId, ref: "Reading" },
    firstDetectedAt: Date,
    lastAbnormalAt: Date,
    lastAbnormalReceiptAt: Date,
    thresholds: mongoose.Schema.Types.Mixed,
    parameters: [String],
    occurrences: Number,
    audit: { type: [auditSchema], default: undefined },
    workStartedAt: Date,
    lastCorrectionAt: Date,
    recoveryReading: { type: mongoose.Schema.Types.ObjectId, ref: "Reading" },
    resolutionReadings: [{ type: mongoose.Schema.Types.ObjectId, ref: "Reading" }],
    resolvedAt: Date,
    reopenedAt: Date,
  },
  { timestamps: true, optimisticConcurrency: true }
);
alertSchema.index({ createdAt: -1 });
alertSchema.index({ assignedWorkerId: 1, createdAt: -1 }, { partialFilterExpression: { assignedWorkerId: { $type: "objectId" } } });
alertSchema.index({ tankId: 1, condition: 1 }, { unique: true,
  partialFilterExpression: { active: true, tankId: { $type: "objectId" }, condition: { $type: "string" } } });

module.exports = mongoose.model("Alert", alertSchema);
module.exports.statuses = statuses;
