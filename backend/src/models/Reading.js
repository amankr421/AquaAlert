const mongoose = require("mongoose");

const readingSchema = new mongoose.Schema(
  {
    device_id: { type: String, required: true, index: true },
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
    // "ml" = Random Forest prediction, "rules" = WHO-based fallback when ML service is down
    source: { type: String, enum: ["ml", "rules"], default: "ml" },
    origin: { type: String, default: "device" }, // device | simulator | manual
  },
  { timestamps: true }
);
readingSchema.index({ device_id: 1, createdAt: -1 });
readingSchema.index({ createdAt: -1 });

module.exports = mongoose.model("Reading", readingSchema);
