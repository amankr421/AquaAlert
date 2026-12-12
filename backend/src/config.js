const loopbackHosts = new Set(["127.0.0.1", "localhost", "[::1]", "::1"]);

function jwtSecret(env = process.env) {
  const secret = env.JWT_SECRET;
  if (!secret || secret.trim().length < 32) throw new Error("JWT_SECRET must contain at least 32 characters");
  return secret;
}

function localMongoUri(uri) {
  // Single explicit loopback host and a dedicated database. Exclude SRV, credentials, replica redirects and URI options.
  return /^mongodb:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d{1,5})?\/aquaalert_(?:dev|test)(?:_[a-z0-9_-]+)?$/i.test(uri || "");
}

function localDemoEnabled(env = process.env) {
  return env.NODE_ENV !== "production" && env.ENABLE_LOCAL_DEMO === "true"
    && localMongoUri(env.MONGO_URI) && loopbackHosts.has(env.BIND_HOST || "127.0.0.1");
}

function localMqttEnabled(env = process.env) {
  if (!localDemoEnabled(env) || !env.MQTT_BROKER || !env.MQTT_TOPIC) return false;
  const broker = new URL(env.MQTT_BROKER);
  return broker.protocol === "mqtt:" && loopbackHosts.has(broker.hostname);
}

function allowedOrigins(env = process.env) {
  return (env.CLIENT_ORIGIN || "http://localhost:5173,http://127.0.0.1:5173")
    .split(",").map((origin) => origin.trim()).filter(Boolean).map((origin) => {
      const url = new URL(origin);
      if (!["http:", "https:"].includes(url.protocol) || url.origin !== origin)
        throw new Error("CLIENT_ORIGIN must list exact HTTP(S) origins");
      return origin;
    });
}

module.exports = { jwtSecret, localMongoUri, localDemoEnabled, localMqttEnabled, allowedOrigins };
