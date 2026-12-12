const mqtt = require("mqtt");
const { processPayload } = require("./pipeline");
const { localMqttEnabled } = require("../config");

let client;
const status = { connected: false, messages: 0, lastMessageAt: null };

function start() {
  if (!localMqttEnabled()) return;
  client = mqtt.connect(process.env.MQTT_BROKER, {
    clientId: "AquaAlert_Backend_" + Math.random().toString(16).slice(2, 8),
    reconnectPeriod: 3000,
  });

  client.on("connect", () => {
    status.connected = true;
    console.log("✅ MQTT connected:", process.env.MQTT_BROKER);
    client.subscribe(process.env.MQTT_TOPIC, (err) =>
      err ? console.error("❌ Subscribe failed:", err.message) : console.log("📡 Subscribed to", process.env.MQTT_TOPIC)
    );
  });
  client.on("close", () => (status.connected = false));
  client.on("error", (error) => console.error("MQTT connection error", error.code || error.name));

  client.on("message", async (_topic, buf) => {
    try {
      status.messages++;
      status.lastMessageAt = new Date();
      if (buf.length > 8192) return;
      await processPayload(JSON.parse(buf.toString()), "mqtt");
    } catch (error) {
      console.error("MQTT message rejected", error.status || error.name);
    }
  });
}

function stop() {
  return new Promise((resolve) => {
    if (!client) return resolve();
    client.end(true, resolve);
  });
}

module.exports = { start, stop, status };
