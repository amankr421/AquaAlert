const mongoose = require("mongoose");

const feedbackSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    villageName: { type: String, required: true, trim: true },
    issueType: {
      type: String,
      enum: ["Leakage", "Dirty Water", "No Water"],
      required: true,
    },
    description: { type: String, required: true, trim: true },
  },
  { timestamps: true }
);

feedbackSchema.index({ createdAt: -1 });

module.exports = mongoose.model("Feedback", feedbackSchema);
