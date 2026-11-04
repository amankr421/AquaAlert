import { LineChart, Line, ResponsiveContainer, YAxis } from "recharts";
import { paramState } from "../lib";

export default function ParamCard({ p, value, series }) {
  const state = paramState(p, value);
  const color = state === "bad" ? "#fb7185" : "#5eead4";
  const pct = (v) => Math.min(100, Math.max(0, ((v - p.lo) / (p.hi - p.lo)) * 100));
  const safeFrom = p.min !== undefined ? pct(p.min) : 0;
  const safeTo = p.max !== undefined ? pct(p.max) : 100;
  return (
    <div className="glass p-4">
      <div className="flex items-center justify-between text-xs text-white/65">
        <span className="font-semibold">{p.label}</span>
        <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${state === "bad" ? "bg-rose-400/20 text-rose-300" : "bg-emerald-400/15 text-emerald-300"}`}>
          {state === "bad" ? "Out of range" : "Safe"}
        </span>
      </div>
      <div className="mt-1 font-display text-3xl font-bold tabular-nums">
        {value != null ? Number(value).toFixed(p.digits) : "--"}
        <span className="ml-1 text-sm font-medium text-white/50">{p.unit}</span>
      </div>
      <div className="relative h-1.5 rounded bg-white/10 mt-3" title="Green zone = safe range">
        <div className="absolute h-full rounded bg-emerald-400/35" style={{ left: `${safeFrom}%`, width: `${safeTo - safeFrom}%` }} />
        {value != null && <div className="absolute -top-1 w-1 h-3.5 rounded bg-white shadow transition-all duration-700" style={{ left: `calc(${pct(value)}% - 2px)` }} />}
      </div>
      <div className="h-10 mt-2 -mx-1">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={series}>
            <YAxis hide domain={["dataMin", "dataMax"]} />
            <Line type="monotone" dataKey={p.key} stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
