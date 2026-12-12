const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    password: { type: String, required: true, select: false },
    role: { type: String, enum: ["Admin", "Operator", "Worker", "Citizen"], default: "Citizen" },
    active: { type: Boolean, default: true },
    demo: { type: Boolean, default: false },
    authVersion: { type: Number, default: 0, select: false },
  },
  { timestamps: true }
);

module.exports = mongoose.model("User", userSchema);
