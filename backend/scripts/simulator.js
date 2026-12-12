// Software IoT device: publishes realistic readings to the same MQTT topic as the Wokwi ESP32.
// Usage: npm run simulate            (cycles through good -> moderate -> poor)
require("dotenv").config();
const mqtt = require("mqtt");
const { localMqttEnabled } = require("../src/config");
const deviceId = process.env.SIMULATOR_DEVICE_ID?.trim();

if (!localMqttEnabled()) {
  console.error("Use explicit local demo mode with a loopback MongoDB and MQTT broker");
  process.exit(1);
}
if (!deviceId) {
  console.error("Set SIMULATOR_DEVICE_ID to a registered demonstration device");
  process.exit(1);
}

const client = mqtt.connect(process.env.MQTT_BROKER, { clientId: "AquaAlert_Sim_" + Math.random().toString(16).slice(2, 7) });
const profiles = [
  { ph: 7.4, turbidity: 0.3, temp: 22, tds: 200, conductivity: 400, do: 8 },
  { ph: 6.5, turbidity: 2.6, temp: 30, tds: 355, conductivity: 711, do: 9.9 },
  { ph: 4.6, turbidity: 8.8, temp: 31, tds: 820, conductivity: 1600, do: 3.1 },
];
let i = 0, tick = 0;
const j = (v) => +(v * (1 + (Math.random() - 0.5) * 0.08)).toFixed(2);

client.on("error", (error) => console.error("Simulator MQTT error", error.code || error.name));
setInterval(() => {
  if (!client.connected) return;
  i = Math.floor(tick++ / 6) % profiles.length;
  const payload = Object.fromEntries(Object.entries(profiles[i]).map(([key, value]) => [key, j(value)]));
  payload.device_id = deviceId;
  payload.origin = "software";
  client.publish(process.env.MQTT_TOPIC, JSON.stringify(payload));
  console.log("Published a simulated reading");
}, 5000);
