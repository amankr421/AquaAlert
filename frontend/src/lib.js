export const API = import.meta.env.VITE_API_URL || "http://localhost:5000";

export const STATUS = {
  Good:     { color: "#34d399", soft: "rgba(52,211,153,.14)", fill: 0.9,  headline: "Safe to use" },
  Moderate: { color: "#fbbf24", soft: "rgba(251,191,36,.14)", fill: 0.55, headline: "Treat before use" },
  Poor:     { color: "#fb7185", soft: "rgba(251,113,133,.16)", fill: 0.25, headline: "Do not use" },
};

// Safe ranges (WHO / BIS drinking-water guidance). `lo/hi` = scale of the range bar.
export const PARAMS = [
  { key: "ph", label: "pH", unit: "", min: 6.5, max: 8.5, lo: 0, hi: 14, digits: 2 },
  { key: "turbidity", label: "Turbidity", unit: "NTU", max: 5, lo: 0, hi: 10, digits: 2 },
  { key: "temp", label: "Temperature", unit: "°C", lo: 0, hi: 45, digits: 1 },
  { key: "tds", label: "TDS", unit: "ppm", max: 500, lo: 0, hi: 1200, digits: 0 },
  { key: "conductivity", label: "Conductivity", unit: "µS/cm", max: 1500, lo: 0, hi: 2000, digits: 0 },
  { key: "do", label: "Dissolved oxygen", unit: "mg/L", min: 5, lo: 0, hi: 12, digits: 1 },
];

export function paramState(p, v) {
  if (v == null) return "unknown";
  if ((p.min !== undefined && v < p.min) || (p.max !== undefined && v > p.max)) return "bad";
  return "ok";
}

export function issuesOf(r) {
  return PARAMS.filter((p) => paramState(p, r[p.key]) === "bad").map((p) => {
    const low = p.min !== undefined && r[p.key] < p.min;
    const limit = low ? `min ${p.min}` : `max ${p.max}`;
    return `${p.label} is ${low ? "below" : "above"} the safe limit (${r[p.key]}${p.unit ? " " + p.unit : ""}, ${limit})`;
  });
}

export function buildInsight(r) {
  if (!r) return null;
  const issues = issuesOf(r);
  if (r.prediction === "Poor")
    return { title: "Water quality is Poor. Potential contamination detected!", issues,
      action: "Do not drink or cook with this water. Isolate the source, resample, and treat (filtration + disinfection) before use." };
  if (r.prediction === "Moderate")
    return { title: "Water quality is Moderate. Treatment recommended.", issues,
      action: "Filter and boil before drinking. Keep monitoring — readings are close to the safe limits." };
  return { title: "Water quality is Good. All key parameters are within safe limits.", issues,
    action: "No action needed. Continue routine monitoring." };
}

export const fmtTime = (d) => new Date(d).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
export const fmtDateTime = (d) => new Date(d).toLocaleString([], { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" });
export const ago = (d) => {
  const s = Math.max(0, Math.round((Date.now() - new Date(d)) / 1000));
  return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.floor(s / 60)}m ago` : `${Math.floor(s / 3600)}h ago`;
};
