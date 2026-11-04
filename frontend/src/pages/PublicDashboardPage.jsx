import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { Link, useSearchParams } from "react-router-dom";
import { Droplets, RefreshCw, ShieldAlert } from "lucide-react";
import { API } from "../lib";

export default function PublicDashboardPage() {
  const [searchParams] = useSearchParams();
  const requestedDevice = searchParams.get("device") || "";
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    const fetchLatestByDevice = async () => {
      try {
        const { data } = await axios.get(`${API}/api/devices/latest`);
        if (!active) return;
        setRows(Array.isArray(data) ? data : []);
        setError("");
      } catch {
        if (!active) return;
        setError("Unable to load latest public water status right now.");
      } finally {
        if (active) setLoading(false);
      }
    };

    fetchLatestByDevice();
    const timer = setInterval(fetchLatestByDevice, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const selected = useMemo(() => {
    if (!rows.length) return null;
    if (requestedDevice) {
      const found = rows.find((row) => row.device_id === requestedDevice);
      if (found) return found;
    }
    return rows[0];
  }, [rows, requestedDevice]);

  const status = selected?.prediction;
  const isGood = status === "Good";
  const isPoor = status === "Poor";

  return (
    <div className="min-h-screen p-4 sm:p-8">
      <div className="max-w-3xl mx-auto space-y-5">
        <header className="glass p-5 sm:p-6 flex flex-wrap gap-3 items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-cyan-300 to-blue-500 grid place-items-center">
              <Droplets size={24} className="text-slate-900" />
            </div>
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold">AquaAlert Public Water Status</h1>
              <p className="text-white/70 text-sm">Simple live status for citizens</p>
            </div>
          </div>
          <Link to="/login" className="btn border border-white/20 hover:bg-white/10">Admin Login</Link>
        </header>

        <section className="glass p-6 sm:p-10 text-center">
          {loading ? (
            <div className="text-white/80 inline-flex items-center gap-2">
              <RefreshCw size={18} className="animate-spin" />
              Loading public status...
            </div>
          ) : error ? (
            <div className="text-rose-200 inline-flex items-center gap-2">
              <ShieldAlert size={18} />
              {error}
            </div>
          ) : !selected ? (
            <p className="text-white/70">No readings available yet.</p>
          ) : (
            <>
              <p className="text-sm uppercase tracking-[0.24em] text-white/55 mb-4">{selected.device_id}</p>
              <div className="text-8xl sm:text-9xl mb-4">{isGood ? "🙂" : isPoor ? "☹️" : "😐"}</div>
              <h2 className={`font-display text-4xl sm:text-5xl font-extrabold ${isGood ? "text-emerald-300" : isPoor ? "text-rose-300" : "text-amber-300"}`}>
                {isGood ? "Safe to Drink" : isPoor ? "Do Not Drink" : "Use After Treatment"}
              </h2>
              <p className="text-white/75 mt-3 text-sm sm:text-base">
                Latest prediction: <span className="font-semibold">{selected.prediction}</span>
              </p>
              <p className="text-white/55 mt-1 text-xs sm:text-sm">
                Updated: {new Date(selected.createdAt).toLocaleString()}
              </p>

              <div className="mt-7">
                <Link
                  to={`/public/feedback?device=${encodeURIComponent(selected.device_id)}`}
                  className="btn bg-rose-400/90 hover:bg-rose-300 text-slate-950"
                >
                  Report an Issue
                </Link>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
