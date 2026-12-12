const assert = require("node:assert/strict");
const { createServer } = require("node:http");
const { once } = require("node:events");
const { after, before, test } = require("node:test");
const { predict } = require("../src/services/ml");

const normal = { ph: 7.2, turbidity: 0.4, temp: 22, tds: 200, conductivity: 400, do: 8 };
let prediction;
let server;

before(async () => {
  server = createServer((_req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(prediction));
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  process.env.ML_URL = `http://127.0.0.1:${server.address().port}`;
});

after(() => new Promise((resolve) => server.close(resolve)));

test("a valid inference preserves model version, confidence and probabilities", async () => {
  prediction = { prediction: "Good", confidence: 80, probabilities: { Good: 80, Moderate: 10, Poor: 10 }, modelVersion: "rf-v2.0.0" };
  assert.deepEqual(await predict(normal), { ...prediction, source: "ml", decisionSource: "model" });
});

test("configured threshold severity cannot be downgraded by ML", async () => {
  const result = await predict({ ...normal, ph: 5.8 });
  assert.equal(result.prediction, "Poor");
  assert.equal(result.modelPrediction, "Good");
  assert.equal(result.source, "rules");
  assert.equal(result.decisionSource, "threshold_override");
  assert.equal(result.confidence, null);
  assert.equal(result.modelVersion, "rf-v2.0.0");
  assert.equal((await predict({ ...normal, do: 4.9 })).prediction, "Moderate");
});

test("a stronger ML alert is retained", async () => {
  prediction = { prediction: "Poor", confidence: 80, probabilities: { Good: 10, Moderate: 10, Poor: 80 } };
  const result = await predict(normal);
  assert.equal(result.prediction, "Poor");
  assert.equal(result.decisionSource, "model");
});

test("an invalid ML response falls back to rules", async () => {
  prediction = { prediction: "Good", confidence: 200, probabilities: {} };
  assert.deepEqual(await predict({ ...normal, turbidity: 6 }), {
    prediction: "Poor", source: "rules", confidence: null, decisionSource: "fallback",
  });
});
