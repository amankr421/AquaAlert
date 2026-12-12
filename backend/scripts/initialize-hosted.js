const mongoose = require("mongoose");
const { bootstrapAdmin } = require("./bootstrap-admin");
const models = ["User", "Village", "Tank", "Device", "Alert", "Reading", "Feedback", "NotificationRead"];

async function initialize() {
  const uri = process.env.HOSTED_MONGO_URI;
  const database = process.env.HOSTED_DATABASE || "";
  if (!uri || !/^mongodb\+srv:\/\//.test(uri) || !/^[a-z][a-z0-9_]{2,37}$/.test(database)) {
    throw new Error("Set HOSTED_MONGO_URI to an Atlas SRV URI and HOSTED_DATABASE to the target database name");
  }
  const target = new URL(uri);
  if (!target.hostname.endsWith(".mongodb.net") || !target.username || !target.password ||
      !["", "/", "/" + database].includes(target.pathname)) {
    throw new Error("Use a scoped Atlas database user and the explicit target database");
  }
  if (["admin", "local", "config"].includes(database)) throw new Error("Select an application database");
  if (!process.argv.includes("--indexes-only") &&
      (!process.env.BOOTSTRAP_ADMIN_NAME || !process.env.BOOTSTRAP_ADMIN_EMAIL || !process.env.BOOTSTRAP_ADMIN_PASSWORD)) {
    throw new Error("Set the hosted bootstrap name, email and password, or use --indexes-only");
  }
  await mongoose.connect(uri, {
    dbName: database, tls: true, tlsAllowInvalidCertificates: false, tlsAllowInvalidHostnames: false,
    autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 7000,
  });
  for (const name of models) await require("../src/models/" + name).createIndexes();
  if (!process.argv.includes("--indexes-only")) await bootstrapAdmin();
  console.log("Hosted indexes and requested initialization completed");
}

initialize().catch((error) => {
  const message = /^(Set |Use |Select |An administrator|Invalid |Password must)/.test(error.message)
    ? error.message : `Hosted initialization failed (${error.code || error.name})`;
  console.error(message);
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
