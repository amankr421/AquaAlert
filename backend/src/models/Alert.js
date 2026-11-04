const mongoose = require("mongoose");

const alertSchema = new mongoose.Schema(
  {
    reading: { type: mongoose.Schema.Types.ObjectId, ref: "Reading" },
    level: { type: String, enum: ["Moderate", "Poor"], required: true },
    message: String,
    issues: [String],
    acknowledged: { type: Boolean, default: false },
  },
  { timestamps: true }
);
alertSchema.index({ createdAt: -1 });

module.exports = mongoose.model("Alert", alertSchema);
