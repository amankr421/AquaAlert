const { Server } = require("socket.io");
const Village = require("../models/Village");
const Alert = require("../models/Alert");
const { authenticate, STAFF } = require("../middleware/auth");

let live;

function attachLive(server, origins) {
  live = new Server(server, {
    cors: { origin: origins },
    allowRequest: (req, done) => done(null, !req.headers.origin || origins.includes(req.headers.origin)),
    maxHttpBufferSize: 16 * 1024,
  });
  live.use(async (socket, next) => {
    try {
      const user = await authenticate(socket.handshake.auth?.token);
      if (!STAFF.includes(user.role)) return next(new Error("Insufficient permission"));
      next();
    } catch {
      next(new Error("Authentication required"));
    }
  });
  return live;
}

async function publish(event, record) {
  if (!live) return;
  const sockets = [...live.of("/").sockets.values()];
  await Promise.all(sockets.map(async (socket) => {
    let user;
    try {
      // Check again on delivery so a disabled account or changed village assignment loses access.
      user = await authenticate(socket.handshake.auth?.token);
    } catch (error) {
      if (error.status === 401) socket.disconnect(true);
      return;
    }
    if (user.role === "Admin") return socket.emit(event, record);
    if (user.role === "Operator" && record.villageId &&
      await Village.exists({ _id: record.villageId, operatorId: user._id, status: "active" })) return socket.emit(event, record);
    if (user.role === "Worker" && ["alert", "incidentAssignment"].includes(event) &&
      await Alert.exists({ _id: record._id, assignedWorkerId: user._id })) socket.emit(event, record);
  }));
}

module.exports = { attachLive, publish };
