import { STATUS } from "../lib";

// Circular "tank" that fills according to the AI verdict. The memorable element of the UI.
export default function WaterGauge({ prediction, confidence, probabilities }) {
  const s = STATUS[prediction] || { color: "#67e8f9", fill: 0.05, headline: "Waiting for data" };
  const R = 110, cx = 130, cy = 130;
  const level = cy + R - 2 * R * s.fill;
  const wave = (amp) => {
    let d = `M0 ${level}`;
    for (let i = 0; i < 4; i++) d += ` q 65 ${i % 2 ? amp : -amp} 130 0`;
    return d + ` V 280 H 0 Z`;
  };
  return (
    <div className="glass p-6 flex flex-col items-center text-center" style={{ boxShadow: `0 10px 50px ${s.color}22` }}>
      <div className="text-sm text-cyan-100/70 mb-2 font-semibold">AI water quality verdict</div>
      <svg viewBox="0 0 260 260" className="w-60 h-60" role="img" aria-label={`Water quality ${prediction || "unknown"}`}>
        <defs><clipPath id="tank"><circle cx={cx} cy={cy} r={R} /></clipPath></defs>
        <circle cx={cx} cy={cy} r={R + 8} fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="2" />
        <g clipPath="url(#tank)">
          <rect width="260" height="260" fill="rgba(255,255,255,.04)" />
          <g className="wave-b"><path d={wave(10)} fill={s.color} transform="translate(-20 6)" /></g>
          <g className="wave-a"><path d={wave(8)} fill={s.color} fillOpacity=".85" /></g>
        </g>
        <circle cx={cx} cy={cy} r={R} fill="none" stroke={s.color} strokeWidth="3" />
        <text x={cx} y={cy - 4} textAnchor="middle" fontFamily="Sora" fontWeight="800" fontSize="38" fill="#fff" style={{ paintOrder: "stroke", stroke: "rgba(4,20,28,.55)", strokeWidth: 5 }}>
          {prediction || "—"}
        </text>
        <text x={cx} y={cy + 24} textAnchor="middle" fontSize="13" fontWeight="700" fill="#fff" style={{ paintOrder: "stroke", stroke: "rgba(4,20,28,.55)", strokeWidth: 4 }}>
          {confidence != null ? `${confidence}% confidence` : prediction ? "rule-based" : ""}
        </text>
      </svg>
      <div className="font-display font-semibold text-lg mt-1" style={{ color: s.color }}>{s.headline}</div>
      {probabilities && (
        <div className="w-full mt-4 space-y-1.5">
          {["Good", "Moderate", "Poor"].map((k) => (
            <div key={k} className="flex items-center gap-2 text-xs">
              <span className="w-16 text-left text-white/70">{k}</span>
              <div className="flex-1 h-1.5 rounded bg-white/10 overflow-hidden">
                <div className="h-full rounded transition-all duration-700" style={{ width: `${probabilities[k] ?? 0}%`, background: STATUS[k].color }} />
              </div>
              <span className="w-10 text-right tabular-nums text-white/70">{probabilities[k] ?? 0}%</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
