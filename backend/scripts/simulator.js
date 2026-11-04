// Software IoT device: publishes realistic readings to the same MQTT topic as the Wokwi ESP32.
// Usage: npm run simulate            (cycles through good -> moderate -> poor)
require("dotenv").config();
const mqtt = require("mqtt");

const client = mqtt.connect(process.env.MQTT_BROKER, { clientId: "AquaAlert_Sim_" + Math.random().toString(16).slice(2, 7) });
const profiles = [
  { ph: 7.4, turbidity: 0.3, temp: 22, tds: 200, conductivity: 400, do: 8 },
  { ph: 6.5, turbidity: 2.6, temp: 30, tds: 355, conductivity: 711, do: 9.9 },
  { ph: 4.6, turbidity: 8.8, temp: 31, tds: 820, conductivity: 1600, do: 3.1 },
];
let i = 0, tick = 0;
const j = (v) => +(v * (1 + (Math.random() - 0.5) * 0.08)).toFixed(2);

client.on("connect", () => {
  console.log("Simulator connected. Publishing every 5s to", process.env.MQTT_TOPIC);
  setInterval(() => {
    if (tick++ % 6 === 0) i = (i + 1) % profiles.length; // change profile every 30s
    const p = Object.fromEntries(Object.entries(profiles[i]).map(([k, v]) => [k, j(v)]));
    client.publish(process.env.MQTT_TOPIC, JSON.stringify(p));
    console.log("->", JSON.stringify(p));
  }, 5000);
});
