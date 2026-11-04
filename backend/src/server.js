require("dotenv").config();
const http = require("http");
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const { Server } = require("socket.io");
const mqttService = require("./services/mqtt");
const { setIO } = require("./services/pipeline");

const origin = process.env.CLIENT_ORIGIN ? process.env.CLIENT_ORIGIN.split(",") : "*";
const app = express();
app.use(cors({ origin }));
app.use(express.json());

app.get("/", (_req, res) => res.send("AquaAlert API running 🚀"));
app.use("/api/auth", require("./routes/auth"));
app.use("/api", require("./routes/api"));

const server = http.createServer(app);
setIO(new Server(server, { cors: { origin } }));

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log("✅ MongoDB connected");
    mqttService.start();
  })
  .catch((e) => {
    console.error("❌ MongoDB connection failed:", e.message);
    process.exit(1);
  });

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => console.log(`🚀 AquaAlert API on http://localhost:${PORT}`));
