import { Brain, ShieldCheck, TriangleAlert, Siren } from "lucide-react";
import { buildInsight, STATUS, fmtDateTime } from "../lib";

export default function Insight({ reading }) {
  const ins = buildInsight(reading);
  if (!ins) return null;
  const s = STATUS[reading.prediction];
  const Icon = reading.prediction === "Good" ? ShieldCheck : reading.prediction === "Moderate" ? TriangleAlert : Siren;
  const decision = reading.decisionSource === "threshold_override"
    ? "Monitoring threshold override"
    : reading.source === "ml" ? "Random Forest model" : "Rule-based fallback";
  return (
    <section className="glass p-6" style={{ borderColor: s.color + "66", background: `linear-gradient(145deg, ${s.soft}, rgba(255,255,255,.03))` }} aria-live="polite">
      <div className="flex items-center gap-2 text-sm font-semibold text-cyan-100/80"><Brain size={18} /> AI Insight</div>
      <div className="mt-3 flex gap-4">
        <Icon size={34} style={{ color: s.color }} className="shrink-0 mt-0.5" />
        <div>
          <h2 className="font-display text-xl font-bold leading-snug">{ins.title}</h2>
          {ins.issues.length > 0 && (
            <ul className="mt-2 text-sm text-white/80 list-disc pl-5 space-y-0.5">{ins.issues.map((i) => <li key={i}>{i}</li>)}</ul>
          )}
          <p className="mt-3 text-white/75 max-w-prose"><b className="text-white">Recommended action:</b> {ins.action}</p>
          <p className="mt-3 text-xs text-white/40">
            Reading from {fmtDateTime(reading.createdAt)} · {decision}
          </p>
        </div>
      </div>
    </section>
  );
}
