// WHO / BIS based safe limits. Used (a) to explain WHY water is bad, (b) as a fallback
// classifier when the ML microservice is unreachable.
const LIMITS = {
  ph: { min: 6.5, max: 8.5, label: "pH" },
  turbidity: { max: 5, label: "Turbidity" },
  tds: { max: 500, label: "TDS" },
  conductivity: { max: 1500, label: "Conductivity" },
  do: { min: 5, label: "Dissolved oxygen" },
};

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
  const severe = r.ph < 6 || r.ph > 9 || r.turbidity > 5 || r.tds > 1000 || r.do < 3;
  if (severe) return "Poor";
  return findIssues(r).length ? "Moderate" : "Good";
}

module.exports = { LIMITS, findIssues, ruleBasedPredict };
