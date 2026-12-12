import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { io } from "socket.io-client";
import { API } from "../lib";
import { authHeader, clearStoredAuth, getStoredAuth } from "../lib/auth";

export default function useAquaData() {
  const navigate = useNavigate();
  const [latest, setLatest] = useState(null);
  const [history, setHistory] = useState([]);
  const [devices, setDevices] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [stats, setStats] = useState(null);
  const [health, setHealth] = useState(null);
  const [socketUp, setSocketUp] = useState(false);
  const [apiUp, setApiUp] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const [h, a, s, hl, d] = await Promise.all([
        axios.get(`${API}/api/history?limit=60`, { headers: authHeader() }),
        axios.get(`${API}/api/alerts`, { headers: authHeader() }),
        axios.get(`${API}/api/stats`, { headers: authHeader() }),
        axios.get(`${API}/api/health`, { headers: authHeader() }),
        axios.get(`${API}/api/devices/latest`, { headers: authHeader() }).catch(() => ({ data: [] })),
      ]);
      setHistory(h.data);
      setDevices(d.data || []);
      if (h.data.length) setLatest((cur) => cur ?? h.data[h.data.length - 1]);
      setAlerts(a.data); setStats(s.data); setHealth(hl.data); setApiUp(true);
    } catch (error) {
      if (error.response?.status === 401) {
        clearStoredAuth();
        navigate("/login", { replace: true });
      } else setApiUp(false);
    }
  }, [navigate]);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 15000); // slow background sync; live updates come via socket
    const s = io(API, { transports: ["websocket", "polling"], auth: { token: getStoredAuth()?.token } });
    s.on("connect", () => setSocketUp(true));
    s.on("disconnect", () => setSocketUp(false));
    s.on("reading", (r) => {
      setLatest(r);
      setDevices((current) => {
        const next = current.filter((device) => device.device_id !== (r.device_id || "unknown_device"));
        return [{ ...r, device_id: r.device_id || "unknown_device" }, ...next].slice(0, 30);
      });
      setHistory((h) => [...h.slice(-59), r]);
      setStats((st) => st && { ...st, total: st.total + 1, distribution: { ...st.distribution, [r.prediction]: st.distribution[r.prediction] + 1 } });
      setHealth((x) => x && { ...x, deviceOnline: true, lastReadingAt: r.createdAt });
    });
    s.on("alert", (a) => {
      setAlerts((l) => [a, ...l]);
      setStats((st) => st && { ...st, alertsOpen: st.alertsOpen + 1 });
    });
    return () => { clearInterval(t); s.disconnect(); };
  }, [refresh]);

  const ack = async (id) => { await axios.patch(`${API}/api/alerts/${id}/ack`, {}, { headers: authHeader() }); refresh(); };
  const ackAll = async () => { await axios.post(`${API}/api/alerts/ack-all`, {}, { headers: authHeader() }); refresh(); };
  const simulate = (scenario) => axios.post(`${API}/api/simulate`, { scenario }, { headers: authHeader() });

  return { latest, history, devices, alerts, stats, health, live: socketUp && apiUp, apiUp, ack, ackAll, simulate, refresh };
}
