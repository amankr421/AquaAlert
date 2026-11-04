import { useEffect, useState } from "react";
import axios from "axios";
import { API, STATUS } from "../lib";
import { authHeader } from "../lib/auth";
import { Cpu, Radio, Server, Database, Brain, Monitor, ArrowRight } from "lucide-react";
import { Importance } from "./Charts";

const FLOW = [
  { icon: Cpu, t: "ESP32 + sensors", d: "Wokwi simulation reads pH & turbidity" },
  { icon: Radio, t: "MQTT · HiveMQ", d: "Publishes JSON every 5 s" },
  { icon: Server, t: "Node.js + Express", d: "Subscribes, validates, orchestrates" },
  { icon: Brain, t: "FastAPI + Random Forest", d: "Predicts Good / Moderate / Poor" },
  { icon: Database, t: "MongoDB", d: "Stores readings & alerts" },
  { icon: Monitor, t: "React dashboard", d: "Live via Socket.io" },
];

export default function SystemPage({ health }) {
  const [model, setModel] = useState(null);
  useEffect(() => { axios.get(`${API}/api/model`, { headers: authHeader() }).then((r) => setModel(r.data)).catch(() => setModel({ error: true })); }, []);
  const m = model?.metrics;
  return (
    <div className="space-y-5">
      <section className="glass p-6">
        <h2 className="font-display font-semibold mb-4">Data pipeline</h2>
        <div className="flex flex-wrap items-stretch gap-2">
          {FLOW.map((f, i) => (
            <div key={f.t} className="flex items-center gap-2">
              <div className="rounded-2xl bg-white/5 border border-white/10 p-3.5 w-44">
                <f.icon size={20} className="text-cyan-300" />
                <div className="font-semibold text-sm mt-2">{f.t}</div>
                <div className="text-xs text-white/55 mt-0.5">{f.d}</div>
              </div>
              {i < FLOW.length - 1 && <ArrowRight size={16} className="text-white/30 hidden md:block" />}
            </div>
          ))}
        </div>
        <div className="grid sm:grid-cols-3 gap-3 mt-5 text-sm">
          <Status label="Backend API" ok={!!health} />
          <Status label="MQTT broker link" ok={health?.mqtt?.connected} extra={health?.mqtt && `${health.mqtt.messages} msgs received`} />
          <Status label="IoT device" ok={health?.deviceOnline} extra={health?.deviceOnline ? "sending data" : "no data in last 20 s"} />
        </div>
      </section>

      <div className="grid lg:grid-cols-2 gap-5">
        <section className="glass p-6">
          <h2 className="font-display font-semibold mb-3">Model card</h2>
          {!model ? <p className="text-white/50 text-sm">Loading…</p> : model.error ? <p className="text-rose-300 text-sm">ML service is not reachable. Start it with <code>uvicorn main:app --port 8000</code>.</p> : (
            <>
              <dl className="grid grid-cols-2 gap-y-2 text-sm">
                <dt className="text-white/50">Algorithm</dt><dd>{model.algorithm}</dd>
                <dt className="text-white/50">Trees</dt><dd>{model.n_estimators}</dd>
                <dt className="text-white/50">Features</dt><dd>{model.features.length}</dd>
                {m && <><dt className="text-white/50">Test accuracy</dt><dd>{m.accuracy}%</dd><dt className="text-white/50">Macro F1</dt><dd>{m.macro_f1}</dd></>}
              </dl>
              {m && (
                <>
                  <h3 className="text-sm font-semibold mt-5 mb-2">Per-class performance</h3>
                  <table className="w-full text-sm tabular-nums">
                    <thead className="text-white/50 text-left"><tr><th>Class</th><th>Precision</th><th>Recall</th><th>F1</th><th>Support</th></tr></thead>
                    <tbody>{m.labels.map((l) => (
                      <tr key={l} className="border-t border-white/8">
                        <td className="py-1.5" style={{ color: STATUS[l].color }}>{l}</td>
                        <td>{m.per_class[l].precision}</td><td>{m.per_class[l].recall}</td><td>{m.per_class[l]["f1-score"]}</td><td>{m.per_class[l].support}</td>
                      </tr>))}</tbody>
                  </table>
                  <h3 className="text-sm font-semibold mt-5 mb-2">Confusion matrix <span className="text-white/40 font-normal">(rows = actual)</span></h3>
                  <div className="grid grid-cols-4 gap-1 text-center text-xs w-fit tabular-nums">
                    <i />{m.labels.map((l) => <b key={l} className="text-white/60 px-2">{l}</b>)}
                    {m.confusion_matrix.map((row, i) => [<b key={"r" + i} className="text-white/60 text-right pr-2">{m.labels[i]}</b>,
                      ...row.map((v, j) => <div key={i + "-" + j} className="rounded-lg py-2 font-bold" style={{ background: `rgba(34,211,238,${i === j ? 0.15 + Math.min(v / 40, 0.6) : v ? 0.35 : 0.04})` }}>{v}</div>)])}
                  </div>
                  <p className="text-xs text-amber-200/80 mt-4 max-w-prose">
                    Note: the dataset is imbalanced (Poor {m.class_distribution.Poor}, Moderate {m.class_distribution.Moderate}, Good {m.class_distribution.Good}), so accuracy alone is optimistic. Retrain with <code>python train.py</code> (class-weighted) to improve minority-class recall.
                  </p>
                </>
              )}
            </>
          )}
        </section>
        {model && !model.error && <Importance importances={model.feature_importances} />}
      </div>
    </div>
  );
}

function Status({ label, ok, extra }) {
  return (
    <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex items-center gap-3">
      <i className={`w-2.5 h-2.5 rounded-full ${ok ? "bg-emerald-400" : "bg-rose-400"}`} />
      <div><div className="font-semibold">{label}</div><div className="text-xs text-white/50">{ok ? extra || "online" : extra || "offline"}</div></div>
    </div>
  );
}
