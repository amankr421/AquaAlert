const axios = require("axios");
const { ruleBasedPredict } = require("./rules");

/** Calls the FastAPI microservice. Falls back to rule-based logic if it is down. */
async function predict(data) {
  try {
    const { data: res } = await axios.post(`${process.env.ML_URL}/predict`, data, { timeout: 4000 });
    return { ...res, source: "ml" };
  } catch (err) {
    console.warn("⚠️  ML service unreachable, using rule-based fallback:", err.message);
    return { prediction: ruleBasedPredict(data), confidence: null, probabilities: undefined, source: "rules" };
  }
}

async function modelInfo() {
  const { data } = await axios.get(`${process.env.ML_URL}/model-info`, { timeout: 4000 });
  return data;
}

module.exports = { predict, modelInfo };
