const axios = require("axios");
const { ruleBasedPredict } = require("./rules");

const classes = ["Good", "Moderate", "Poor"];
const validPercent = (value) => Number.isFinite(value) && value >= 0 && value <= 100;

async function inference(sample) {
  if (process.env.ML_INFERENCE !== "embedded") {
    return (await axios.post(`${process.env.ML_URL}/predict`, sample, { timeout: 4000 })).data;
  }
  const { predict: predictEmbedded, modelVersion } = await import("../../../ml-service/models/rf-v2.0.0.mjs");
  const { prediction, probabilities } = predictEmbedded(sample);
  const percentages = Object.fromEntries(classes.map((label) => [label, +(probabilities[label] * 100).toFixed(2)]));
  return { prediction, probabilities: percentages, confidence: percentages[prediction], modelVersion };
}

async function predict(data) {
  const rulePrediction = ruleBasedPredict(data);
  let result;
  try {
    result = await inference(data);
    if (!classes.includes(result?.prediction) || !validPercent(result.confidence)
      || !classes.every((label) => validPercent(result.probabilities?.[label]))) throw new Error("Invalid prediction response");
  } catch (err) {
    console.warn("ML inference unavailable; using rules", err.code || err.name);
    return { prediction: rulePrediction, confidence: null, source: "rules", decisionSource: "fallback" };
  }
  const modelVersion = typeof result.modelVersion === "string" ? result.modelVersion : null;
  if (classes.indexOf(rulePrediction) > classes.indexOf(result.prediction)) {
    return {
      prediction: rulePrediction, confidence: null, source: "rules", decisionSource: "threshold_override",
      modelVersion, modelPrediction: result.prediction,
    };
  }
  return {
    prediction: result.prediction, confidence: result.confidence,
    probabilities: Object.fromEntries(classes.map((label) => [label, result.probabilities[label]])),
    source: "ml", decisionSource: "model", modelVersion,
  };
}

async function modelInfo() {
  if (process.env.ML_INFERENCE === "embedded") {
    const { modelVersion } = await import("../../../ml-service/models/rf-v2.0.0.mjs");
    const { split, ...card } = require("../../../ml-service/models/rf-v2.0.0.json");
    if (card.model_version !== modelVersion) throw new Error("Model artifact and metadata versions differ");
    const { test_indices: _indices, ...summary } = split;
    return { ...card, split: summary, inferenceRuntime: "embedded-javascript" };
  }
  const { data } = await axios.get(`${process.env.ML_URL}/model-info`, { timeout: 4000 });
  return data;
}

module.exports = { predict, modelInfo };
