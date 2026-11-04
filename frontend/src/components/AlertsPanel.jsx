import { BellRing, CheckCheck, Check } from "lucide-react";
import { STATUS, ago, fmtDateTime } from "../lib";

export default function AlertsPanel({ alerts, ack, ackAll, compact = false }) {
  const open = alerts.filter((a) => !a.acknowledged).length;
  const list = compact ? alerts.slice(0, 4) : alerts;
  return (
    <section className="glass p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-display font-semibold flex items-center gap-2"><BellRing size={18} /> Alerts {open > 0 && <span className="text-xs px-2 py-0.5 rounded-full bg-rose-400/25 text-rose-200">{open} open</span>}</h2>
        {!compact && open > 0 && <button onClick={ackAll} className="btn bg-white/10 hover:bg-white/20 flex items-center gap-1.5"><CheckCheck size={15} /> Acknowledge all</button>}
      </div>
      {list.length === 0 ? (
        <p className="text-white/50 text-sm">No alerts yet. An alert is raised whenever water quality drops to Moderate or Poor.</p>
      ) : (
        <ul className="space-y-2.5">
          {list.map((a) => (
            <li key={a._id} className={`flex items-start gap-3 rounded-2xl p-3.5 border ${a.acknowledged ? "opacity-50 border-white/5" : "border-white/10"}`} style={{ background: STATUS[a.level].soft }}>
              <i className="mt-1.5 w-2.5 h-2.5 rounded-full shrink-0" style={{ background: STATUS[a.level].color }} />
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-sm">{a.message}</div>
                {a.issues?.length > 0 && <div className="text-xs text-white/65 mt-0.5">{a.issues.join(" · ")}</div>}
                <div className="text-[11px] text-white/40 mt-1" title={fmtDateTime(a.createdAt)}>{ago(a.createdAt)}</div>
              </div>
              {!a.acknowledged && <button onClick={() => ack(a._id)} className="btn !py-1 bg-white/10 hover:bg-white/20 flex items-center gap-1 text-xs"><Check size={13} /> Ack</button>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
