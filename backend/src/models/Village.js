const { Schema, model } = require("mongoose");

const villageSchema = new Schema({
  code: { type: String, required: true, unique: true, immutable: true },
  name: { type: String, required: true },
  state: { type: String, required: true },
  district: { type: String, required: true },
  block: { type: String, required: true },
  gramPanchayat: { type: String, required: true },
  population: Number,
  householdCount: Number,
  latitude: Number,
  longitude: Number,
  operatorId: { type: Schema.Types.ObjectId, ref: "User", default: null },
  demo: { type: Boolean, default: false },
  status: { type: String, enum: ["active", "archived"], default: "active" },
}, { timestamps: true });

villageSchema.index({ operatorId: 1, status: 1 });
villageSchema.index({ status: 1, state: 1, district: 1 });

module.exports = model("Village", villageSchema);
