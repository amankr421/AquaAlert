require("dotenv").config();
const mongoose = require("mongoose");
const { localMongoUri } = require("../src/config");

async function runLocal(handler, { readOnly = false } = {}) {
  try {
    if (process.env.NODE_ENV === "production" || !localMongoUri(process.env.MONGO_URI))
      throw new Error("Use a dedicated loopback database named aquaalert_dev or aquaalert_test (optionally with a suffix)");
    await mongoose.connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: 5000, directConnection: true, autoIndex: !readOnly, autoCreate: !readOnly,
    });
    await handler();
  } catch (error) {
    const safe = error.status || error.message.startsWith("Use a dedicated loopback");
    console.error(safe ? error.message : `Database command failed (${error.code || error.name})`);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

module.exports = { runLocal };
