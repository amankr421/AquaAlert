import { useQuery } from "../lib/client";
import { Cpu, Radio, Server, Database, Brain, Monitor, ArrowRight } from "lucide-react";
import { Importance } from "./Charts";
import { Badge } from "./UI";

export default function SystemPage({ health }) {
  const result = useQuery("/model");
  const model = result.data;
  const m = model?.metrics;
  const hosted = import.meta.env.VITE_LIVE_TRANSPORT === "poll";
  const flow = [
    { icon: Cpu, t: "ESP32 / Wokwi", d: "Six monitored inputs" },
    { icon: Radio, t: hosted ? "Verified HTTPS" : "HTTPS / MQTT", d: hosted ? "Browser Wokwi sends directly to Render" : "HTTPS ingestion and optional local MQTT" },
    { icon: Server, t: "Node.js + Express", d: "Authenticates and validates sensor packets" },
    { icon: Brain, t: "Random Forest", d: model?.inferenceRuntime === "embedded-javascript" ? "Embedded in the Node backend" : model ? "Inference via FastAPI" : "Model runtime details load with the model card" },
    { icon: Database, t: hosted ? "MongoDB Atlas" : "MongoDB", d: "Stores readings and incidents" },
    { icon: Monitor, t: "React dashboard", d: hosted ? "Updates via authenticated polling" : "Live updates via Socket.IO" },
  ];
  return (
    <div className="space-y-5">
      <section className="glass p-6">
        <h2 className="font-display font-semibold mb-4">Data pipeline</h2>
        <div className="pipeline-grid">
          {flow.map((f, i) => (
            <div key={f.t} className="pipeline-item">
              <div className="pipeline-node">
                <f.icon size={20} className="text-blue-700" />
                <div className="font-semibold text-sm mt-2">{f.t}</div>
                <div className="text-xs text-white/55 mt-0.5">{f.d}</div>
              </div>
              {i < flow.length - 1 && <ArrowRight size={14} className="pipeline-arrow" aria-hidden="true" />}
            </div>
          ))}
        </div>
        <div className="grid sm:grid-cols-3 gap-3 mt-5 text-sm">
          <Status label="Backend API" ok={!!health} />
          {!hosted && <Status label="MQTT broker link" ok={health?.mqtt?.connected} extra={health?.mqtt && `${health.mqtt.messages} msgs received`} />}
          <Status label="Latest reporting device" ok={health?.deviceOnline} extra={health?.deviceOnline ? "sending data" : "no recent data"} />
        </div>
      </section>

      <div className="model-columns">
        <section className="glass p-6">
          <h2 className="font-display font-semibold mb-3">Model card</h2>
          {result.error ? <div className="notice error" role="alert">The ML service is unavailable. <button className="textlink" onClick={result.reload}>Retry</button></div> : !model ? <p className="hint" role="status">Loading…</p> : (
            <>
              <dl className="model-card-fields grid grid-cols-2 gap-y-2 text-sm">
                <dt className="text-white/50">Algorithm</dt><dd>{model.algorithm}</dd>
                <dt className="text-white/50">Version</dt><dd>{model.model_version || "Legacy"}</dd>
                <dt className="text-white/50">Trees</dt><dd>{model.n_estimators}</dd>
                <dt className="text-white/50">Features</dt><dd>{model.features.length}</dd>
                {model.dataset?.retained_rows && <><dt className="text-white/50">Dataset rows</dt><dd>{model.dataset.retained_rows}</dd></>}
                {m && <>
                  <dt className="text-white/50">Holdout accuracy</dt><dd>{m.accuracy.toFixed(2)}%</dd>
                  <dt className="text-white/50">Holdout Macro F1</dt><dd>{m.macro_f1.toFixed(3)}</dd>
                  {m.balanced_accuracy != null && <><dt className="text-white/50">Balanced accuracy</dt><dd>{m.balanced_accuracy.toFixed(2)}%</dd></>}
                  <dt className="text-white/50">Holdout rows</dt><dd>{m.test_size}</dd>
                </>}
              </dl>
              {model.dataset && <p className="text-xs text-white/65 mt-3">{model.dataset.scope} {model.dataset.source}</p>}
              {m && (
                <>
                  <h3 className="text-sm font-semibold mt-5 mb-2">Per-class performance</h3>
                  <div className="table-wrap" tabIndex={0} role="region" aria-label="Per-class performance"><table className="w-full text-sm tabular-nums">
                    <thead className="text-white/50 text-left"><tr><th>Class</th><th>Precision</th><th>Recall</th><th>F1</th><th>Support</th></tr></thead>
                    <tbody>{m.labels.map((l) => (
                      <tr key={l} className="border-t border-white/8">
                        <td className="py-1.5"><Badge status={l} label={l} /></td>
                        <td>{m.per_class[l].precision.toFixed(3)}</td><td>{m.per_class[l].recall.toFixed(3)}</td><td>{m.per_class[l]["f1-score"].toFixed(3)}</td><td>{m.per_class[l].support}</td>
                      </tr>))}</tbody>
                  </table></div>
                  <p className="text-xs text-amber-200/80 mt-4 max-w-prose">
                    Dataset support: Poor {m.class_distribution.Poor}, Moderate {m.class_distribution.Moderate}, Good {m.class_distribution.Good}. Only {m.per_class.Good.support} Good samples are in the holdout.
                  </p>
                </>
              )}
            </>
          )}
        </section>
        {model && <div className="stack">
          <Importance importances={model.feature_importances} />
          {m && <section className="glass p-6">
            <h3 className="text-sm font-semibold mb-3">Confusion matrix <span className="hint font-normal">(rows = actual)</span></h3>
            <div className="grid grid-cols-4 gap-1 text-center text-xs w-fit tabular-nums">
              <span />{m.labels.map((label) => <b key={label} className="px-2">{label}</b>)}
              {m.confusion_matrix.map((row, i) => [<b key={"row-" + i} className="text-right pr-2">{m.labels[i]}</b>,
                ...row.map((value, j) => <div key={i + "-" + j} className="rounded py-2 font-bold" style={{ background: `rgba(23,104,183,${i === j ? 0.1 + Math.min(value / 60, 0.24) : value ? 0.14 : 0.04})` }}>{value}</div>)])}
            </div>
          </section>}
        </div>}
      </div>
      {model?.comparison && (
        <section className="glass p-6 overflow-x-auto">
          <h2 className="font-display font-semibold mb-3">Model comparison</h2>
          <p className="text-xs text-white/60 mb-3">{model.split.cv_folds}-fold stratified CV on training data. All models share the same holdout.</p>
          <table className="w-full min-w-[560px] text-sm text-left tabular-nums">
            <thead className="text-white/60"><tr><th>Model</th><th>CV Macro F1</th><th>CV Good recall</th><th>Holdout Macro F1</th><th>Holdout Good recall</th></tr></thead>
            <tbody>{Object.entries(model.comparison).map(([name, result]) => (
              <tr key={name} className="border-t border-white/10">
                <td className="py-2 pr-3">{name}</td>
                <td>{result.cv.macro_f1.mean.toFixed(3)} ± {result.cv.macro_f1.std.toFixed(3)}</td>
                <td>{result.cv.good_recall.mean.toFixed(3)}</td>
                <td>{result.holdout.macro_f1.toFixed(3)}</td>
                <td>{result.holdout.per_class.Good.recall.toFixed(3)}</td>
              </tr>
            ))}</tbody>
          </table>
        </section>
      )}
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
