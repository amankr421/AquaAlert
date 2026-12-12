// Operational thresholds used for sensor indicators, decision overrides and model fallback.
const LIMITS = {
  ph: { min: 6.5, max: 8.5, label: "pH" },
  turbidity: { max: 5, label: "Turbidity" },
  tds: { max: 500, label: "TDS" },
  conductivity: { max: 1500, label: "Conductivity" },
  do: { min: 5, label: "Dissolved oxygen" },
};
const SEVERE = { ph: { min: 6, max: 9 }, turbidity: { max: 5 }, tds: { max: 1000 }, do: { min: 3 } };
const RULES_VERSION = "aquaalert-operational-v1";

function findIssues(r) {
  const issues = [];
  for (const [k, l] of Object.entries(LIMITS)) {
    const v = r[k];
    if (l.min !== undefined && v < l.min) issues.push(`${l.label} is low (${v})`);
    if (l.max !== undefined && v > l.max) issues.push(`${l.label} is high (${v})`);
  }
  return issues;
}

function ruleBasedPredict(r) {
  const severe = Object.entries(SEVERE).some(([key, { min, max }]) =>
    (min !== undefined && r[key] < min) || (max !== undefined && r[key] > max));
  if (severe) return "Poor";
  return findIssues(r).length ? "Moderate" : "Good";
}

module.exports = { LIMITS, SEVERE, RULES_VERSION, findIssues, ruleBasedPredict };
