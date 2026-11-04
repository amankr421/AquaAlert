const mqtt = require("mqtt");
const { processPayload } = require("./pipeline");

let client;
const status = { connected: false, messages: 0, lastMessageAt: null };

function start() {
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
  client.on("error", (e) => console.error("❌ MQTT error:", e.message));

  client.on("message", async (_topic, buf) => {
    try {
      status.messages++;
      status.lastMessageAt = new Date();
      await processPayload(JSON.parse(buf.toString()), "device");
    } catch (e) {
      console.error("❌ Message rejected:", e.message);
    }
  });
}

module.exports = { start, status };
