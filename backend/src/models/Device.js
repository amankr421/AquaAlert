const { Schema, model } = require("mongoose");

const deviceSchema = new Schema({
  deviceId: { type: String, required: true, unique: true, immutable: true },
  name: { type: String, required: true },
  tankId: { type: Schema.Types.ObjectId, ref: "Tank", default: null },
  firmwareVersion: String,
  credentialVerifier: { type: String, required: true, select: false },
  wokwiSession: { type: new Schema({
    requestId: Schema.Types.ObjectId,
    leaseId: String,
    expiresAt: Date,
    lastSeenAt: Date,
  }, { _id: false }), select: false },
  allowedOrigin: { type: String, enum: ["physical", "wokwi", "software"], required: true },
  mode: { type: String, enum: ["demo", "normal", "critical"], default: "normal" },
  samplingIntervalSec: { type: Number, required: true },
  reportingIntervalSec: { type: Number, required: true },
  lastCommunicationAt: { type: Date, default: null },
  lastAuthenticatedCommunicationAt: { type: Date, default: null },
  lastTelemetryAt: Date,
  lastMeasurementAt: { type: Date, default: null },
  assignmentChangedAt: Date,
  maintenance: { type: Boolean, default: false },
  demo: { type: Boolean, default: false },
  status: { type: String, enum: ["active", "disabled"], default: "active" },
}, { timestamps: true });

deviceSchema.index({ tankId: 1 }, {
  unique: true,
  partialFilterExpression: { status: "active", tankId: { $type: "objectId" } },
});

module.exports = model("Device", deviceSchema);
