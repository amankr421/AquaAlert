import { useState } from "react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar } from "recharts";
import { PARAMS, STATUS, fmtTime } from "../lib";

const tip = { background: "rgba(4,20,28,.95)", border: "1px solid rgba(255,255,255,.15)", borderRadius: 12, color: "#fff", fontSize: 12 };
const COLORS = { ph: "#22d3ee", turbidity: "#fbbf24", temp: "#fb923c", tds: "#a78bfa", conductivity: "#60a5fa", do: "#34d399" };

export function TrendChart({ data, title = "pH & turbidity trend", defaultKeys = ["ph", "turbidity"], pickable = false }) {
  const [keys, setKeys] = useState(defaultKeys);
  const rows = data.map((d) => ({ ...d, time: fmtTime(d.createdAt) }));
  const toggle = (k) => setKeys((cur) => (cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k]));
  return (
    <section className="glass p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2 className="font-display font-semibold">{title} <span className="text-white/40 text-sm font-normal">· last {data.length} readings</span></h2>
        {pickable && (
          <div className="flex flex-wrap gap-1.5">
            {PARAMS.map((p) => (
              <button key={p.key} onClick={() => toggle(p.key)} aria-pressed={keys.includes(p.key)}
                className={`btn !py-1 !px-3 text-xs border ${keys.includes(p.key) ? "text-white" : "text-white/40 border-white/10"}`}
                style={keys.includes(p.key) ? { borderColor: COLORS[p.key], background: COLORS[p.key] + "22" } : {}}>{p.label}</button>
            ))}
          </div>
        )}
      </div>
      <div className="h-72">
        <ResponsiveContainer>
          <LineChart data={rows}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,.08)" />
            <XAxis dataKey="time" stroke="#94a3b8" tick={{ fontSize: 11 }} minTickGap={30} />
            <YAxis stroke="#94a3b8" tick={{ fontSize: 11 }} />
            <Tooltip contentStyle={tip} />
            <Legend />
            {PARAMS.filter((p) => keys.includes(p.key)).map((p) => (
              <Line key={p.key} type="monotone" dataKey={p.key} name={`${p.label}${p.unit ? " (" + p.unit + ")" : ""}`} stroke={COLORS[p.key]} strokeWidth={2.4} dot={false} isAnimationActive={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

export function Distribution({ distribution }) {
  const data = ["Good", "Moderate", "Poor"].map((k) => ({ name: k, value: distribution?.[k] || 0 }));
  const total = data.reduce((a, b) => a + b.value, 0);
  return (
    <section className="glass p-6">
      <h2 className="font-display font-semibold mb-2">Quality distribution</h2>
      <div className="h-56 relative">
        <ResponsiveContainer>
          <PieChart>
            <Pie data={data} dataKey="value" innerRadius={62} outerRadius={88} paddingAngle={3} stroke="none">
              {data.map((d) => <Cell key={d.name} fill={STATUS[d.name].color} />)}
            </Pie>
            <Tooltip contentStyle={tip} />
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 grid place-items-center pointer-events-none text-center">
          <div><div className="font-display text-3xl font-bold">{total}</div><div className="text-xs text-white/50">readings</div></div>
        </div>
      </div>
      <div className="flex justify-center gap-4 text-xs text-white/70">
        {data.map((d) => <span key={d.name} className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-full" style={{ background: STATUS[d.name].color }} />{d.name} {d.value}</span>)}
      </div>
    </section>
  );
}

export function Importance({ importances }) {
  const names = { pH: "pH", Turbidity_NTU: "Turbidity", Temperature_C: "Temperature", TDS_ppm: "TDS", Conductivity_uS_cm: "Conductivity", Dissolved_Oxygen_mg_L: "Dissolved O₂" };
  const data = Object.entries(importances || {}).map(([k, v]) => ({ name: names[k] || k, value: +(v * 100).toFixed(1) })).sort((a, b) => b.value - a.value);
  return (
    <section className="glass p-6">
      <h2 className="font-display font-semibold mb-2">What drives the model <span className="text-white/40 text-sm font-normal">· feature importance %</span></h2>
      <div className="h-64">
        <ResponsiveContainer>
          <BarChart data={data} layout="vertical" margin={{ left: 20 }}>
            <XAxis type="number" stroke="#5b7286" tick={{ fontSize: 11 }} />
            <YAxis type="category" dataKey="name" stroke="#486173" tick={{ fontSize: 12 }} width={90} />
            <Tooltip contentStyle={{ background: "#fff", border: "1px solid #dbe5ec", color: "#153044" }} cursor={{ fill: "#edf5fb" }} />
            <Bar dataKey="value" fill="#1768b7" radius={[0, 5, 5, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
