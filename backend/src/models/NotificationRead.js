const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  event: { type: mongoose.Schema.Types.ObjectId, required: true },
  readAt: { type: Date, required: true },
});
schema.index({ user: 1, event: 1 }, { unique: true });
module.exports = mongoose.model("NotificationRead", schema);
