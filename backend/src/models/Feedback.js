const mongoose = require("mongoose");
const issueTypes = ["Leakage", "Dirty Water", "No Water", "Unusual color", "Unusual smell", "Visible particles", "Supply issue", "Other"];

const feedbackSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    villageName: { type: String, required: true, trim: true },
    tankId: { type: mongoose.Schema.Types.ObjectId, ref: "Tank", default: null },
    villageId: { type: mongoose.Schema.Types.ObjectId, ref: "Village", default: null },
    issueType: {
      type: String,
      enum: issueTypes,
      required: true,
    },
    description: { type: String, required: true, trim: true },
    status: { type: String, enum: ["received", "reviewing", "closed"], default: "received" },
    reviewedAt: Date,
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

feedbackSchema.index({ createdAt: -1 });
feedbackSchema.index({ tankId: 1, createdAt: -1 }, { partialFilterExpression: { tankId: { $type: "objectId" } } });

module.exports = mongoose.model("Feedback", feedbackSchema);
module.exports.issueTypes = issueTypes;
