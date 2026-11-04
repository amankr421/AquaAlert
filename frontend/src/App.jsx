import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { Droplets, LayoutDashboard, LineChart as LineIcon, BellRing, Table2, Network, Wifi, WifiOff, FlaskConical, MapPinned, MessageSquareText } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { ToastContainer, toast } from "react-toastify";
import { QRCodeCanvas } from "qrcode.react";
import "react-toastify/dist/ReactToastify.css";
import useAquaData from "./hooks/useAquaData";
import { API, PARAMS, STATUS, ago } from "./lib";
import { authHeader, clearStoredAuth, getStoredAuth } from "./lib/auth";
import ParamCard from "./components/ParamCard";

const WaterGauge = lazy(() => import("./components/WaterGauge"));
const Insight = lazy(() => import("./components/Insight"));
const AlertsPanel = lazy(() => import("./components/AlertsPanel"));
const ReadingsTable = lazy(() => import("./components/ReadingsTable"));
const SystemPage = lazy(() => import("./components/SystemPage"));
const MapView = lazy(() => import("./components/MapView"));
const FeedbackPage = lazy(() => import("./components/FeedbackPage"));
const TrendChart = lazy(() => import("./components/Charts").then((module) => ({ default: module.TrendChart })));
const Distribution = lazy(() => import("./components/Charts").then((module) => ({ default: module.Distribution })));

const NAV = [
  { id: "dash", label: "Dashboard", icon: LayoutDashboard },
  { id: "map", label: "Map View", icon: MapPinned },
  { id: "feedback", label: "Community Feedback", icon: MessageSquareText },
  { id: "analytics", label: "Analytics", icon: LineIcon },
  { id: "alerts", label: "Alerts", icon: BellRing },
  { id: "history", label: "History", icon: Table2 },
  { id: "system", label: "System & Model", icon: Network },
];

export default function App() {
  const navigate = useNavigate();
  const d = useAquaData();
  const [tab, setTab] = useState("dash");
  const [selectedDevice, setSelectedDevice] = useState("all");
  const [busy, setBusy] = useState(null);
  const [adminName, setAdminName] = useState("");
  const [showQr, setShowQr] = useState(false);
  const pollRef = useRef({ id: null, prediction: null });

  useEffect(() => {
    const auth = getStoredAuth();
    setAdminName(auth?.user?.name || auth?.user?.email || "Admin");
  }, []);

  useEffect(() => {
    let active = true;

    const checkLatest = async () => {
      try {
        const { data } = await axios.get(`${API}/api/latest`, { headers: authHeader() });
        if (!active || !data?._id) return;

        const previous = pollRef.current;
        const changedToPoor = previous.prediction && previous.prediction !== "Poor" && data.prediction === "Poor";
        const newPoorReading = previous.id && previous.id !== data._id && data.prediction === "Poor";

        if (changedToPoor || newPoorReading) {
          toast.error("🚨 Emergency: Poor Water Quality Detected!", {
            position: "top-right",
            autoClose: 5000,
            pauseOnHover: true,
            theme: "colored",
          });
        }

        pollRef.current = { id: data._id, prediction: data.prediction };
      } catch {
        // Ignore polling failures; dashboard has separate API status indicators.
      }
    };

    checkLatest();
    const timer = setInterval(checkLatest, 5000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    if (!d.devices?.length) {
      setSelectedDevice("all");
      return;
    }
    if (selectedDevice !== "all" && !d.devices.some((device) => device.device_id === selectedDevice)) {
      setSelectedDevice(d.devices[0].device_id);
    }
  }, [d.devices, selectedDevice]);

  const filteredHistory = useMemo(() => {
    if (!d.history?.length) return [];
    if (selectedDevice === "all") return d.history;
    return d.history.filter((reading) => reading.device_id === selectedDevice);
  }, [d.history, selectedDevice]);

  const latestReading = useMemo(() => {
    if (selectedDevice === "all") return d.latest;
    const picked = filteredHistory[filteredHistory.length - 1];
    return picked || d.devices?.find((device) => device.device_id === selectedDevice) || d.latest;
  }, [selectedDevice, filteredHistory, d.latest, d.devices]);

  const qrDeviceId = useMemo(() => {
    if (selectedDevice !== "all") return selectedDevice;
    return latestReading?.device_id || d.devices?.[0]?.device_id || "";
  }, [selectedDevice, latestReading, d.devices]);

  const qrUrl = useMemo(() => {
    const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:5173";
    return qrDeviceId ? `${origin}/public?device=${encodeURIComponent(qrDeviceId)}` : `${origin}/public`;
  }, [qrDeviceId]);

  const run = async (s) => { setBusy(s); try { await d.simulate(s); } finally { setBusy(null); } };
  const title = NAV.find((n) => n.id === tab)?.label || "Dashboard";
  const logout = () => {
    clearStoredAuth();
    navigate("/login", { replace: true });
  };

  const downloadQr = () => {
    const canvas = document.getElementById("device-qr-canvas");
    if (!canvas || canvas.tagName !== "CANVAS") return;

    const safeId = (qrDeviceId || "public").replace(/[^a-zA-Z0-9_-]/g, "_");
    const link = document.createElement("a");
    link.download = `aquaalert_${safeId}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  return (
    <div className="min-h-screen lg:flex">
      <aside className="lg:w-64 lg:min-h-screen p-4 lg:p-5 lg:sticky lg:top-0 lg:h-screen flex lg:flex-col gap-4 items-center lg:items-stretch">
        <div className="flex items-center gap-2.5 lg:mb-4">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-300 to-blue-500 grid place-items-center"><Droplets size={22} className="text-slate-900" /></div>
          <div className="hidden sm:block"><div className="font-display font-extrabold text-xl leading-none">AquaAlert</div><div className="text-[11px] text-white/50 mt-1">Smart water monitoring</div></div>
        </div>
        <nav className="flex lg:flex-col gap-1 overflow-x-auto flex-1 lg:flex-none scroll-thin" aria-label="Main">
          {NAV.map((n) => (
            <button key={n.id} onClick={() => setTab(n.id)} aria-current={tab === n.id ? "page" : undefined}
              className={`btn flex items-center gap-2.5 whitespace-nowrap !justify-start ${tab === n.id ? "bg-white/15 text-white" : "text-white/60 hover:bg-white/8"}`}>
              <n.icon size={17} /> <span className="hidden sm:inline">{n.label}</span>
              {n.id === "alerts" && d.stats?.alertsOpen > 0 && <span className="ml-auto text-[11px] bg-rose-500/80 rounded-full px-1.5">{d.stats.alertsOpen}</span>}
            </button>
          ))}
        </nav>
        <div className="hidden lg:block mt-auto glass p-4 !rounded-2xl">
          <div className="flex items-center gap-1.5 text-sm font-semibold mb-1"><FlaskConical size={15} /> Test without hardware</div>
          <p className="text-xs text-white/50 mb-3">Inject a sample reading as if the ESP32 sent it.</p>
          <div className="grid grid-cols-3 gap-1.5">
            {["good", "moderate", "poor"].map((s) => (
              <button key={s} disabled={!!busy} onClick={() => run(s)} className="btn !px-2 !py-1.5 text-xs capitalize border border-white/10 hover:bg-white/10 disabled:opacity-50" style={{ color: STATUS[s[0].toUpperCase() + s.slice(1)].color }}>{busy === s ? "…" : s}</button>
            ))}
          </div>
        </div>
      </aside>

      <main className="flex-1 p-4 lg:p-8 max-w-[1200px] w-full">
        <header className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div>
            <h1 className="font-display text-3xl font-extrabold">{title}</h1>
            <p className="text-sm text-white/50 mt-1">{latestReading ? `Last reading ${ago(latestReading.createdAt)}` : "Waiting for the first sensor reading"}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Pill ok={d.live} on="Live" off={d.apiUp ? "Reconnecting" : "API offline"} />
            <Pill ok={d.health?.deviceOnline} on="Device online" off="Device idle" />
            <div className="glass !rounded-full px-3 py-1.5 text-white/80">{adminName}</div>
            <button onClick={logout} className="btn !rounded-full !px-3.5 !py-1.5 border border-white/15 hover:bg-white/10">Logout</button>
          </div>
        </header>

        {!d.apiUp && <div className="glass p-4 mb-5 text-rose-200 text-sm">Cannot reach the backend. Check that it is running on the URL set in <code>VITE_API_URL</code>.</div>}

        {tab === "dash" && (latestReading ? (
          <div className="space-y-5">
            <div className="glass p-4">
              <label className="block text-xs uppercase tracking-[0.2em] text-white/50 mb-2">Selected device</label>
              <select value={selectedDevice} onChange={(e) => setSelectedDevice(e.target.value)} className="w-full md:w-72 rounded-xl border border-white/10 bg-slate-900/80 px-3 py-2 text-white outline-none focus:border-cyan-400">
                <option value="all">All devices</option>
                {d.devices?.map((device) => (
                  <option key={device.device_id} value={device.device_id}>{device.device_id}</option>
                ))}
              </select>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setShowQr((current) => !current)}
                  className="btn border border-white/15 hover:bg-white/10"
                  disabled={!qrDeviceId}
                >
                  {showQr ? "Hide QR" : "Generate QR"}
                </button>
                <span className="text-xs text-white/60">
                  {qrDeviceId ? `QR target: ${qrDeviceId}` : "No device available yet"}
                </span>
              </div>

              {showQr && qrDeviceId && (
                <div className="mt-4 rounded-2xl border border-white/10 bg-slate-900/45 p-4">
                  <div className="flex flex-col sm:flex-row gap-4 items-center">
                    <div className="bg-white rounded-xl p-3">
                      <QRCodeCanvas id="device-qr-canvas" value={qrUrl} size={180} includeMargin />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold">Public link for {qrDeviceId}</p>
                      <p className="text-xs text-white/60 break-all mt-1">{qrUrl}</p>
                      <button onClick={downloadQr} className="btn mt-3 bg-cyan-400 hover:bg-cyan-300 text-slate-900">
                        Download QR PNG
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="grid lg:grid-cols-[320px_1fr] gap-5">
              <Suspense fallback={<PanelLoader />}>
                <WaterGauge prediction={latestReading.prediction} confidence={latestReading.confidence} probabilities={latestReading.probabilities} />
              </Suspense>
              <div className="grid sm:grid-cols-3 gap-4 content-start">
                {PARAMS.map((p) => <ParamCard key={p.key} p={p} value={latestReading[p.key]} series={filteredHistory} />)}
              </div>
            </div>
            <Suspense fallback={<PanelLoader />}>
              <Insight reading={latestReading} />
            </Suspense>
            <Suspense fallback={<PanelLoader />}>
              <TrendChart data={filteredHistory} />
            </Suspense>
            <Suspense fallback={<PanelLoader />}>
              <AlertsPanel alerts={d.alerts} ack={d.ack} ackAll={d.ackAll} compact />
            </Suspense>
          </div>
        ) : (
          <div className="glass p-10 text-center max-w-xl mx-auto">
            <Droplets size={40} className="mx-auto text-cyan-300 mb-3" />
            <h2 className="font-display text-xl font-bold">No readings yet</h2>
            <p className="text-white/60 mt-2 text-sm">Start the Wokwi ESP32 simulation, or inject a sample reading to see the dashboard come alive.</p>
            <div className="flex justify-center gap-2 mt-5">{["good", "moderate", "poor"].map((s) => <button key={s} onClick={() => run(s)} className="btn bg-white/10 hover:bg-white/20 capitalize">{s} sample</button>)}</div>
          </div>
        ))}

        {tab === "map" && <Suspense fallback={<PanelLoader />}><MapView /></Suspense>}
        {tab === "feedback" && <Suspense fallback={<PanelLoader />}><FeedbackPage /></Suspense>}

        {tab === "analytics" && (
          <div className="space-y-5">
            <div className="grid sm:grid-cols-3 gap-4">
              <Kpi label="Total readings" value={d.stats?.total ?? "—"} />
              <Kpi label="Last 24 hours" value={d.stats?.last24h ?? "—"} />
              <Kpi label="Poor-quality share" value={d.stats?.total ? Math.round((d.stats.distribution.Poor / d.stats.total) * 100) + "%" : "—"} />
            </div>
            <Suspense fallback={<PanelLoader />}>
              <TrendChart data={d.history} title="Parameter explorer" defaultKeys={["ph", "turbidity", "do"]} pickable />
            </Suspense>
            <div className="grid lg:grid-cols-2 gap-5">
              <Suspense fallback={<PanelLoader />}>
                <Distribution distribution={d.stats?.distribution} />
              </Suspense>
              <section className="glass p-6">
                <h2 className="font-display font-semibold mb-3">24-hour averages</h2>
                <ul className="divide-y divide-white/8 text-sm">
                  {PARAMS.map((p) => <li key={p.key} className="flex justify-between py-2.5"><span className="text-white/60">{p.label}</span><b className="tabular-nums">{d.stats?.averages24h?.[p.key] != null ? d.stats.averages24h[p.key].toFixed(p.digits) : "—"} {p.unit}</b></li>)}
                </ul>
              </section>
            </div>
          </div>
        )}

        {tab === "alerts" && <Suspense fallback={<PanelLoader />}><AlertsPanel alerts={d.alerts} ack={d.ack} ackAll={d.ackAll} /></Suspense>}
        {tab === "history" && <Suspense fallback={<PanelLoader />}><ReadingsTable refreshKey={d.latest?._id} /></Suspense>}
        {tab === "system" && <Suspense fallback={<PanelLoader />}><SystemPage health={d.health} /></Suspense>}
      </main>

      <ToastContainer newestOnTop closeOnClick />
    </div>
  );
}

const Pill = ({ ok, on, off }) => (
  <span className="glass !rounded-full px-3.5 py-1.5 flex items-center gap-2" style={{ "--ring": ok ? "rgba(52,211,153,.5)" : "transparent" }}>
    {ok ? <Wifi size={14} className="text-emerald-300" /> : <WifiOff size={14} className="text-rose-300" />}
    <i className={`w-2 h-2 rounded-full ${ok ? "bg-emerald-400 live-dot" : "bg-rose-400"}`} />{ok ? on : off}
  </span>
);
const Kpi = ({ label, value }) => (
  <div className="glass p-5"><div className="text-sm text-white/55">{label}</div><div className="font-display text-3xl font-bold mt-1 tabular-nums">{value}</div></div>
);

const PanelLoader = () => (
  <div className="glass p-6 text-white/60 text-sm">Loading panel...</div>
);
