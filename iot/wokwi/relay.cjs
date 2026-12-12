const { spawn } = require("node:child_process");
const readline = require("node:readline");
const path = require("node:path");

const [sketch, scenario] = process.argv.slice(2);
const { AQUA_API_ORIGIN, AQUA_DEVICE_ID, AQUA_DEVICE_TOKEN, WOKWI_CLI_TOKEN } = process.env;
const origin = URL.canParse(AQUA_API_ORIGIN || "") ? new URL(AQUA_API_ORIGIN) : null;

if (process.env.NODE_TLS_REJECT_UNAUTHORIZED === "0") {
  console.error("The Wokwi relay requires TLS certificate verification.");
  process.exit(1);
}

if (!sketch || !scenario || !origin || origin.protocol !== "https:" || origin.origin !== AQUA_API_ORIGIN ||
    !AQUA_DEVICE_ID || !/^[\w-]{43}$/.test(AQUA_DEVICE_TOKEN || "") || !/^wok_[\w-]{40}$/.test(WOKWI_CLI_TOKEN || "")) {
  console.error("Set AQUA_API_ORIGIN, AQUA_DEVICE_ID, AQUA_DEVICE_TOKEN and WOKWI_CLI_TOKEN privately; pass the sketch directory and scenario file.");
  process.exit(1);
}

// The CLI receives its own authorization, but never inherits the AquaAlert device credential.
const { AQUA_DEVICE_TOKEN: _deviceToken, ...cliEnvironment } = process.env;
const simulator = spawn(process.env.WOKWI_CLI || "wokwi-cli", [".", "--scenario", path.resolve(scenario), "--timeout", "95000"], {
  cwd: path.resolve(sketch), env: cliEnvironment, stdio: ["ignore", "pipe", "pipe"], windowsHide: true,
});
const safe = (line) => line.replaceAll(AQUA_DEVICE_TOKEN, "[redacted]").replaceAll(WOKWI_CLI_TOKEN, "[redacted]");
let pending = Promise.resolve();
let accepted = 0;
let rejected = 0;

async function forward(line) {
  const frame = line.match(/^(?:AQUA_PACKET )?(\{.*\})$/);
  if (!frame) {
    console.log(safe(line));
    return;
  }
  try {
    const packet = JSON.parse(frame[1]);
    if (packet.origin !== "wokwi" || packet.deviceId !== AQUA_DEVICE_ID || !Number.isFinite(packet.values?.ph)) {
      throw new Error("Unexpected serial packet");
    }
    const response = await fetch(new URL("/api/ingest/readings", origin), {
      method: "POST",
      headers: { Authorization: "Bearer " + AQUA_DEVICE_TOKEN, "Content-Type": "application/json" },
      body: frame[1], redirect: "error", signal: AbortSignal.timeout(25000),
    });
    const answer = await response.json();
    if (![200, 201].includes(response.status) || answer.readingId !== packet.readingId) {
      throw new Error(`HTTP ${response.status}: ${answer.error || "reading ID mismatch"}`);
    }
    accepted += Number(response.status === 201);
    console.log(safe(`ESP32 ${packet.readingId} · pH ${packet.values.ph} · HTTPS ${response.status} · ${answer.prediction}`));
  } catch (error) {
    rejected += 1;
    console.error(safe(error.message));
  }
}

readline.createInterface({ input: simulator.stdout }).on("line", (line) => {
  pending = pending.then(() => forward(line));
});
readline.createInterface({ input: simulator.stderr }).on("line", (line) => console.error(safe(line)));
simulator.on("error", (error) => {
  console.error(`Could not start Wokwi CLI (${error.code})`);
  process.exitCode = 1;
});
simulator.on("close", async (code) => {
  await pending;
  console.log(`Wokwi CI exit ${code}; HTTP 201: ${accepted}; rejected: ${rejected}`);
  if (code !== 0 || !accepted || rejected) process.exitCode = 1;
});
