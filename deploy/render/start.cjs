const http = require("node:http");
const { timingSafeEqual } = require("node:crypto");
const { isIP } = require("node:net");
const { start } = require("../../backend/src/server");

const allowedHeaders = [
  "accept", "authorization", "content-type", "origin",
  "access-control-request-method", "access-control-request-headers",
];
const directWokwiPaths = new Set(["/api/wokwi/start", "/api/wokwi/claim", "/api/wokwi/readings"]);

function errorResponse(response, status, error) {
  response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  response.end(JSON.stringify({ error }));
}

function createRenderIngress(originPort, secret) {
  if (!/^[a-f0-9]{64}$/.test(secret || "")) throw Error("Set a private Render relay secret");
  const expected = Buffer.from(secret);
  return http.createServer((request, response) => {
    const path = request.url;
    const health = path === "/healthz" && ["GET", "HEAD"].includes(request.method);
    const directWokwi = request.method === "POST" && directWokwiPaths.has(path);
    if (!health && !path?.startsWith("/api/")) return errorResponse(response, 404, "Route not found");
    const key = request.headers["x-aquaalert-relay"];
    const presented = typeof key === "string" ? Buffer.from(key) : Buffer.alloc(0);
    const trustedRelay = presented.length === expected.length && timingSafeEqual(presented, expected);
    if (!health && !directWokwi && !trustedRelay) {
      return errorResponse(response, 403, "Forbidden");
    }
    const headers = { "x-forwarded-proto": "https" };
    if (!health) {
      for (const name of allowedHeaders) {
        if (request.headers[name] !== undefined) headers[name] = request.headers[name];
      }
      const clientIp = request.headers["x-aquaalert-client-ip"];
      if (trustedRelay && typeof clientIp === "string" && isIP(clientIp)) headers["x-forwarded-for"] = clientIp;
    }
    const upstream = http.request({
      hostname: "127.0.0.1", port: originPort, method: request.method, path, headers,
      signal: AbortSignal.timeout(20000),
    }, (result) => {
      response.writeHead(result.statusCode, { ...result.headers, "cache-control": "no-store" });
      result.on("error", () => response.destroy());
      result.pipe(response);
    });
    upstream.once("error", () => {
      if (!response.headersSent) errorResponse(response, 503, "Origin unavailable");
      else response.destroy();
    });
    request.once("error", () => upstream.destroy());
    response.once("close", () => upstream.destroy());
    if (health) upstream.end();
    else request.pipe(upstream);
  });
}

async function run() {
  const port = Number(process.env.PORT || 10000);
  const secret = process.env.RENDER_RELAY_TOKEN;
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error("Invalid Render port");
  if (!/^[a-f0-9]{64}$/.test(secret || "")) throw Error("Set a private Render relay secret");
  Object.assign(process.env, {
    NODE_ENV: "production", PORT: "0", BIND_HOST: "127.0.0.1",
    TELEMETRY_TRUST_PROXY_IP: "127.0.0.1", REQUIRE_HTTPS: "true",
    LIVE_TRANSPORT: "poll", ML_INFERENCE: "embedded", ENABLE_LOCAL_DEMO: "false", ENABLE_TEST_EMAIL: "false",
  });
  const origin = await start();
  const ingress = createRenderIngress(origin.server.address().port, secret);
  try {
    await new Promise((resolve, reject) => ingress.once("error", reject).listen(port, "0.0.0.0", resolve));
  } catch (error) {
    await origin.close();
    throw error;
  }
  console.log(`Render ingress listening on port ${port}`);
  const stop = () => ingress.close(() => origin.close().catch(() => { process.exitCode = 1; }));
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
}

if (require.main === module) {
  run().catch((error) => {
    console.error("Render startup failed (" + (error.code || error.name) + ")");
    process.exitCode = 1;
  });
}

module.exports = { createRenderIngress };
