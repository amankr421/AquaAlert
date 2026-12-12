require("dotenv").config();
const http = require("node:http");
const { isIP } = require("node:net");
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const { jwtSecret, allowedOrigins } = require("./config");
const { errorHandler } = require("./http");
const mqtt = require("./services/mqtt");
const { attachLive } = require("./services/live");
const { registry } = require("./routes/registry");
const { publicRouter } = require("./routes/public");
const { telemetryRouter } = require("./routes/telemetry");
const { incidentsRouter } = require("./routes/incidents");
const { notificationsRouter } = require("./routes/notifications");

async function start() {
  jwtSecret();
  const origins = allowedOrigins();
  const app = express();
  app.disable("x-powered-by");
  if (process.env.TELEMETRY_TRUST_PROXY_IP) {
    const address = process.env.TELEMETRY_TRUST_PROXY_IP;
    if (!isIP(address)) throw new Error("TELEMETRY_TRUST_PROXY_IP must be one explicit proxy IP");
    app.set("trust proxy", address);
  }
  app.use(cors({ origin: origins }));
  if (process.env.REQUIRE_HTTPS === "true") {
    if (!process.env.TELEMETRY_TRUST_PROXY_IP || !["127.0.0.1", "::1"].includes(process.env.BIND_HOST || "127.0.0.1")) {
      throw new Error("REQUIRE_HTTPS needs a loopback API and explicit trusted proxy IP");
    }
    app.use((req, res, next) => {
      if (!req.secure) return res.status(403).json({ error: "HTTPS is required" });
      next();
    });
  }
  app.use(express.json({ limit: "16kb" }));
  app.get("/", (_req, res) => res.send("AquaAlert API running"));
  app.get("/healthz", async (_req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      await mongoose.connection.db.command({ ping: 1 }, { timeoutMS: 2500 });
      res.json({ status: "ok" });
    } catch {
      res.status(503).json({ status: "unavailable" });
    }
  });
  app.use("/api", (_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });
  app.use("/api/auth", require("./routes/auth"));
  app.use("/api/public", publicRouter);
  app.use("/api/ingest", telemetryRouter);
  app.use("/api/wokwi", require("./routes/wokwi"));
  app.use("/api", incidentsRouter, notificationsRouter, require("./routes/api"), registry);
  app.use((_req, res) => res.status(404).json({ error: "Route not found" }));
  app.use(errorHandler);

  if (!process.env.MONGO_URI) throw new Error("MONGO_URI is required");
  await mongoose.connect(process.env.MONGO_URI, {
    serverSelectionTimeoutMS: 5000,
    // Index rollout on production collections is an explicit operational step.
    autoIndex: process.env.NODE_ENV !== "production",
    autoCreate: process.env.NODE_ENV !== "production",
  });
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  if (process.env.NODE_ENV === "production") await mongoose.models.WokwiPairing.createIndexes();

  const server = http.createServer(app);
  const io = process.env.LIVE_TRANSPORT === "poll" ? null : attachLive(server, origins);
  const port = Number(process.env.PORT ?? 5000);
  const host = process.env.BIND_HOST || "127.0.0.1";
  await new Promise((resolve, reject) => server.once("error", reject).listen(port, host, resolve));
  const address = server.address();
  console.log(`AquaAlert API listening on port ${address.port}`);
  mqtt.start();
  return {
    server,
    close: async () => {
      await mqtt.stop();
      if (io) await io.close();
      else await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
      await mongoose.disconnect();
    },
  };
}

if (require.main === module) {
  start().then(({ close }) => {
    const stop = () => close().catch(() => { process.exitCode = 1; });
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
  }).catch(async (error) => {
    const safeMessage = /^(JWT_SECRET |MONGO_URI is required|CLIENT_ORIGIN |TELEMETRY_TRUST_PROXY_IP |REQUIRE_HTTPS )/.test(error.message)
      ? error.message : `Startup failed (${error.code || error.name})`;
    console.error(safeMessage);
    await mongoose.disconnect();
    process.exitCode = 1;
  });
}

module.exports = { start };
