const mongoose = require("mongoose");

const readingSchema = new mongoose.Schema(
  {
    device_id: { type: String, required: true, index: true },
    deviceRef: { type: mongoose.Schema.Types.ObjectId, ref: "Device", default: null },
    readingId: String,
    measuredAt: Date,
    simulatorMeasuredAt: Date,
    receivedAt: Date,
    firmwareVersion: String,
    monitoringMode: { type: String, enum: ["demo", "normal", "critical"] },
    reportReason: { type: String, enum: ["scheduled", "transition", "manual"] },
    payloadFingerprint: { type: String, select: false },
    tankId: { type: mongoose.Schema.Types.ObjectId, ref: "Tank", default: null },
    villageId: { type: mongoose.Schema.Types.ObjectId, ref: "Village", default: null },
    latitude: { type: Number },
    longitude: { type: Number },
    ph: { type: Number, required: true },
    turbidity: { type: Number, required: true },
    temp: { type: Number, required: true },
    tds: { type: Number, required: true },
    conductivity: { type: Number, required: true },
    do: { type: Number, required: true },
    prediction: { type: String, enum: ["Good", "Moderate", "Poor"], required: true },
    confidence: Number,
    probabilities: { Good: Number, Moderate: Number, Poor: Number },
    // The legacy source field groups threshold overrides and service fallback under "rules".
    source: { type: String, enum: ["ml", "rules"], default: "ml" },
    decisionSource: { type: String, enum: ["model", "threshold_override", "fallback"] },
    modelVersion: String,
    modelPrediction: { type: String, enum: ["Good", "Moderate", "Poor"] },
    origin: { type: String, default: "device" }, // device | simulator | manual
  },
  { timestamps: true }
);
readingSchema.index({ device_id: 1, createdAt: -1 });
readingSchema.index({ createdAt: -1 });
readingSchema.index({ tankId: 1, createdAt: -1 }, { partialFilterExpression: { tankId: { $type: "objectId" } } });
readingSchema.index({ villageId: 1, createdAt: -1 }, { partialFilterExpression: { villageId: { $type: "objectId" } } });
readingSchema.index({ deviceRef: 1, readingId: 1 }, {
  unique: true,
  partialFilterExpression: { deviceRef: { $type: "objectId" }, readingId: { $type: "string" } },
});
readingSchema.index({ tankId: 1, measuredAt: -1 }, {
  partialFilterExpression: { tankId: { $type: "objectId" }, measuredAt: { $type: "date" } },
});

module.exports = mongoose.model("Reading", readingSchema);
