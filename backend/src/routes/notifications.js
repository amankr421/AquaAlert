const router = require("express").Router();
const { Types } = require("mongoose");
const Alert = require("../models/Alert");
const NotificationRead = require("../models/NotificationRead");
const { requireAuth, requireRole, STAFF } = require("../middleware/auth");
const { fail, positiveInt, wrap } = require("../http");
const { checkId } = require("../services/registry");
const { scopeOf } = require("../services/incidents");

const staff = [requireAuth, requireRole(...STAFF)];
const audience = (user) => ({ notify: true, ...(user.role === "Worker" ? { worker: user._id } : {}) });

router.get("/notifications", ...staff, wrap(async (req, res) => {
  const scope = await scopeOf(req.user);
  const filter = audience(req.user);
  const match = Object.fromEntries(Object.entries(filter).map(([key, value]) => ["audit." + key, value]));
  const limit = positiveInt(req.query.limit, 30, 100);
  const [page] = await Alert.aggregate([
    { $match: { ...scope, audit: { $elemMatch: filter } } },
    { $unwind: "$audit" }, { $match: match },
    { $project: { _id: "$audit._id", incidentId: "$_id", action: "$audit.action",
      at: "$audit.at", level: "$audit.level", message: 1, tankId: 1 } },
    { $lookup: { from: NotificationRead.collection.name, localField: "_id", foreignField: "event",
      pipeline: [{ $match: { user: req.user._id } }, { $project: { _id: 0, readAt: 1 } }], as: "receipt" } },
    { $set: { readAt: { $ifNull: [{ $first: "$receipt.readAt" }, null] } } },
    { $unset: "receipt" },
    { $facet: { items: [{ $sort: { at: -1, _id: -1 } }, { $limit: limit }],
      unread: [{ $match: { readAt: null } }, { $count: "count" }] } },
  ]);
  res.json({ items: page.items, unread: page.unread[0]?.count || 0 });
}));

router.patch("/notifications/:id/read", ...staff, wrap(async (req, res) => {
  const id = new Types.ObjectId(checkId(req.params.id));
  if (!await Alert.exists({ ...await scopeOf(req.user), audit: { $elemMatch: { _id: id, ...audience(req.user) } } })) {
    fail(404, "Notification not found");
  }
  try { await NotificationRead.updateOne({ user: req.user._id, event: id }, { $setOnInsert: { readAt: new Date() } }, { upsert: true }); }
  catch (error) { if (error.code !== 11000) throw error; }
  res.json({ ok: true });
}));

module.exports = { notificationsRouter: router };
