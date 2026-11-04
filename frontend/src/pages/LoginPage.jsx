import { useEffect, useState } from "react";
import axios from "axios";
import { Droplets, ShieldCheck, AlertTriangle } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { API } from "../lib";
import { clearStoredAuth, getStoredAuth, isAdminAuth, setStoredAuth } from "../lib/auth";

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const auth = getStoredAuth();
    if (auth?.token && isAdminAuth(auth)) {
      navigate("/", { replace: true });
    }
  }, [navigate]);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const { data } = await axios.post(`${API}/api/auth/login`, { email, password });
      setStoredAuth(data);

      if (!isAdminAuth(getStoredAuth())) {
        clearStoredAuth();
        setError("This dashboard is Admin-only. Please login with an Admin account.");
        return;
      }

      const to = location.state?.from || "/";
      navigate(to, { replace: true });
    } catch (err) {
      const msg = err?.response?.data?.error || "Login failed. Please check your credentials.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid place-items-center px-4">
      <div className="w-full max-w-md glass p-6 sm:p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-cyan-300 to-blue-500 grid place-items-center">
            <Droplets size={24} className="text-slate-900" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold leading-tight">AquaAlert Admin Login</h1>
            <p className="text-sm text-white/60">Secure access for water quality operations.</p>
          </div>
        </div>

        {location.state?.reason === "admin-only" && (
          <div className="mb-4 rounded-xl border border-amber-300/30 bg-amber-200/10 text-amber-100 p-3 text-sm flex gap-2">
            <AlertTriangle size={16} className="mt-0.5" />
            <span>Admin role required to access the dashboard.</span>
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-xl border border-rose-300/30 bg-rose-200/10 text-rose-100 p-3 text-sm">
            {error}
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-4">
          <label className="block">
            <span className="text-sm text-white/70">Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-xl border border-white/15 bg-slate-900/70 px-3 py-2.5 text-white outline-none focus:border-cyan-400"
              placeholder="admin@aquaalert.com"
            />
          </label>

          <label className="block">
            <span className="text-sm text-white/70">Password</span>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-xl border border-white/15 bg-slate-900/70 px-3 py-2.5 text-white outline-none focus:border-cyan-400"
              placeholder="Enter password"
            />
          </label>

          <button
            type="submit"
            disabled={loading}
            className="w-full btn !py-2.5 bg-cyan-400/90 text-slate-950 hover:bg-cyan-300 disabled:opacity-60"
          >
            <span className="inline-flex items-center gap-2">
              <ShieldCheck size={16} />
              {loading ? "Signing in..." : "Sign in as Admin"}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
}
