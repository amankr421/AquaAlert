const { Schema, model } = require("mongoose");

const tankSchema = new Schema({
  code: { type: String, required: true, unique: true, immutable: true },
  name: { type: String, required: true },
  villageId: { type: Schema.Types.ObjectId, ref: "Village", required: true },
  capacityLitres: Number,
  connectedHouseholds: Number,
  latitude: Number,
  longitude: Number,
  advisory: { type: String, default: "" },
  advisoryHi: { type: String, default: "" },
  demo: { type: Boolean, default: false },
  status: { type: String, enum: ["active", "archived"], default: "active" },
}, { timestamps: true });

tankSchema.index({ villageId: 1, status: 1 });

module.exports = model("Tank", tankSchema);
