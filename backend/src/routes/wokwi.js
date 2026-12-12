const { Router } = require("express");
const { fail, rateLimit, wrap } = require("../http");
const { requireAuth, requireRole } = require("../middleware/auth");
const { checkId } = require("../services/registry");
const pairing = require("../services/wokwi-pairing");
const { ingestReading } = require("./telemetry");

const router = Router();
const admin = [requireAuth, requireRole("Admin"), rateLimit(24, 60_000, (req) => req.user.id)];

router.use((req, _res, next) => {
  if (!req.secure) fail(403, "HTTPS is required");
  next();
});

router.post("/start", rateLimit(20, 60_000), wrap(async (req, res) => {
  res.status(201).json(await pairing.createPairing(req.body?.proof));
}));

router.post("/claim", rateLimit(180, 60_000), wrap(async (req, res) => {
  const result = await pairing.claimPairing(checkId(req.body?.requestId), req.body?.proof);
  if (!result) return res.status(202).json({ status: "pending" });
  res.json(result);
}));

router.post("/readings", rateLimit(240, 60_000), wrap((req, res) => {
  const session = pairing.sessionId(req.get("authorization"));
  return ingestReading(req, res, (id) => pairing.authenticateSession(session, id), session);
}));

router.post("/devices/:id/approve", ...admin, wrap(async (req, res) => {
  res.json(await pairing.approvePairing(checkId(req.params.id), req.body?.code, req.user._id));
}));

router.post("/devices/:id/disconnect", ...admin, wrap(async (req, res) => {
  await pairing.disconnect(checkId(req.params.id));
  res.sendStatus(204);
}));

module.exports = router;
