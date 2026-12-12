import { useEffect, useState } from "react";
import axios from "axios";
import { Navigate } from "react-router-dom";
import { API } from "../lib";
import { authHeader, clearStoredAuth, getStoredAuth } from "../lib/auth";

export default function StaffPage() {
  const [data, setData] = useState(null);
  const [expired, setExpired] = useState(false);
  const [error, setError] = useState("");
  const auth = getStoredAuth();

  useEffect(() => {
    const controller = new AbortController();
    const request = (path) => axios.get(`${API}/api${path}`, { headers: authHeader(), signal: controller.signal });
    async function load() {
      try {
        const { data: { user } } = await request("/auth/me");
        const operator = user.role === "Operator";
        const [alerts, tanks] = await Promise.all([request("/alerts"), operator ? request("/tanks") : null]);
        setData({ user, alerts: alerts.data, tanks: tanks?.data.items || [] });
      } catch (failure) {
        if (controller.signal.aborted) return;
        if (failure.response?.status === 401) {
          clearStoredAuth();
          setExpired(true);
        } else {
          setError("Unable to load assigned monitoring data.");
        }
      }
    }
    if (auth?.token && auth.user.role !== "Admin") load();
    return () => controller.abort();
  }, [auth?.token, auth?.user.role]);

  if (!auth || expired) return <Navigate to="/login" replace />;
  if (auth.user.role === "Admin") return <Navigate to="/" replace />;
  return (
    <main className="mx-auto max-w-3xl p-4 sm:p-8 space-y-4">
      <header className="glass p-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold">{auth.user.role === "Operator" ? "Village Monitoring" : "Maintenance Assignments"}</h1>
        <button className="btn border border-white/20" onClick={() => { clearStoredAuth(); setExpired(true); }}>Logout</button>
      </header>
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p role="status">Loading assigned work…</p>}
      {data?.user.role === "Operator" && (
        <section className="glass p-5">
          <h2 className="font-bold">Assigned tanks</h2>
          {data.tanks.length ? (
            <ul className="mt-3 space-y-2">{data.tanks.map((tank) => <li key={tank._id}>{tank.code} · {tank.name}</li>)}</ul>
          ) : <p className="mt-3">No tanks assigned.</p>}
        </section>
      )}
      {data && (
        <section className="glass p-5">
          <h2 className="font-bold">Alerts</h2>
          {data.alerts.length ? (
            <ul className="mt-3 space-y-3">{data.alerts.map((alert) => (
              <li key={alert._id}><strong>{alert.level}</strong> · {alert.message} <span className="text-sm text-white/70">{new Date(alert.createdAt).toLocaleString()}</span></li>
            ))}</ul>
          ) : <p className="mt-3">No alerts assigned to this view.</p>}
        </section>
      )}
    </main>
  );
}
