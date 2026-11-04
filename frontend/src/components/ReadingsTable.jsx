import { useCallback, useEffect, useState } from "react";
import axios from "axios";
import { Download, ChevronLeft, ChevronRight } from "lucide-react";
import { API, STATUS, fmtDateTime } from "../lib";
import { authHeader } from "../lib/auth";

export default function ReadingsTable({ refreshKey }) {
  const [data, setData] = useState({ items: [], page: 1, pages: 1, total: 0 });
  const [filter, setFilter] = useState("");
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    const { data } = await axios.get(`${API}/api/readings`, {
      params: { page, limit: 12, prediction: filter || undefined },
      headers: authHeader(),
    });
    setData(data);
  }, [page, filter]);

  const exportCsv = async () => {
    const res = await axios.get(`${API}/api/export.csv`, {
      headers: authHeader(),
      responseType: "blob",
    });
    const url = window.URL.createObjectURL(res.data);
    const link = document.createElement("a");
    link.href = url;
    link.download = "aquaalert_readings.csv";
    link.click();
    window.URL.revokeObjectURL(url);
  };
  useEffect(() => { load().catch(() => {}); }, [load, refreshKey]);

  return (
    <section className="glass p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2 className="font-display font-semibold">Reading history <span className="text-white/40 text-sm font-normal">· {data.total} records</span></h2>
        <div className="flex items-center gap-2">
          <select value={filter} onChange={(e) => { setFilter(e.target.value); setPage(1); }} aria-label="Filter by quality"
            className="btn bg-white/10 border border-white/10 text-white [&>option]:text-black">
            <option value="">All qualities</option><option>Good</option><option>Moderate</option><option>Poor</option>
          </select>
          <button onClick={exportCsv} className="btn bg-cyan-400/90 hover:bg-cyan-300 text-slate-900 flex items-center gap-1.5"><Download size={15} /> Export CSV</button>
        </div>
      </div>
      <div className="overflow-x-auto scroll-thin">
        <table className="w-full text-sm min-w-[720px]">
          <thead className="text-white/50 text-left">
            <tr>{["Time", "pH", "Turbidity", "Temp", "TDS", "Cond.", "DO", "Result", "Conf.", "Origin"].map((h) => <th key={h} className="py-2 pr-3 font-semibold">{h}</th>)}</tr>
          </thead>
          <tbody>
            {data.items.map((r) => (
              <tr key={r._id} className="border-t border-white/8 tabular-nums">
                <td className="py-2 pr-3 text-white/70">{fmtDateTime(r.createdAt)}</td>
                <td className="pr-3">{r.ph}</td><td className="pr-3">{r.turbidity}</td><td className="pr-3">{r.temp}</td>
                <td className="pr-3">{r.tds}</td><td className="pr-3">{r.conductivity}</td><td className="pr-3">{r.do}</td>
                <td className="pr-3"><span className="px-2.5 py-0.5 rounded-full text-xs font-bold" style={{ background: STATUS[r.prediction].soft, color: STATUS[r.prediction].color }}>{r.prediction}</span></td>
                <td className="pr-3 text-white/70">{r.confidence != null ? r.confidence + "%" : "—"}</td>
                <td className="text-white/50">{r.origin}</td>
              </tr>
            ))}
            {data.items.length === 0 && <tr><td colSpan="10" className="py-8 text-center text-white/40">No readings match this filter.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-end gap-3 mt-4 text-sm text-white/70">
        <button className="btn bg-white/10 disabled:opacity-30" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page"><ChevronLeft size={16} /></button>
        Page {data.page} of {data.pages || 1}
        <button className="btn bg-white/10 disabled:opacity-30" disabled={page >= data.pages} onClick={() => setPage(page + 1)} aria-label="Next page"><ChevronRight size={16} /></button>
      </div>
    </section>
  );
}
