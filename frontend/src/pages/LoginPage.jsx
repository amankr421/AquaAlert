import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ArrowRight, Cpu, Eye, EyeOff, LockKeyhole, Mail, RadioTower, Search, Shield, ShieldCheck, Users, Wifi } from "lucide-react";
import { Brand, Field, Notice } from "../components/UI";
import { useStoredAuth, setStoredAuth } from "../lib/auth";
import { errorMessage, publicApi } from "../lib/client";
import "./staff-login.css";

export default function LoginPage() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [visible, setVisible] = useState(false);
  const current = useStoredAuth();
  if (current?.user.role) return <Navigate to={current.user.role === "Admin" ? "/admin" : "/staff"} replace />;
  async function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    try {
      const { data } = await publicApi.post("/auth/login", values);
      setStoredAuth(data);
      navigate(data.user.role === "Admin" ? "/admin" : "/staff", { replace: true });
    } catch (failure) { setError(errorMessage(failure)); }
    finally { setBusy(false); }
  }
  return <div className="staff-login">
    <div className="staff-login-landscape" aria-hidden="true">
      <img src="/images/aquaalert-hero-village.webp" srcSet="/images/aquaalert-hero-village-small.webp 768w, /images/aquaalert-hero-village.webp 1536w"
        sizes="(max-width: 760px) 100vw, 66vw" width="1536" height="1024" fetchpriority="high" alt="" />
      <span className="staff-login-signal"><Wifi size={28} strokeWidth={2.5} /></span>
      <svg className="staff-login-landscape-edge" viewBox="0 0 1000 95" preserveAspectRatio="none" focusable="false">
        <path fill="currentColor" d="M0 40C137-21 221 69 360 66S522 53 645 75C792 103 940 60 1000 21V95H0Z" />
      </svg>
    </div>
    <div className="staff-login-shell">
      <header className="staff-login-header"><Brand /></header>
      <main className="staff-login-main">
        <aside className="staff-login-story">
          <p className="staff-login-label">Connected Water Management</p>
          <p className="staff-login-scene-title">Monitoring water.<br /><em>Protecting communities.</em></p>
          <p className="staff-login-scene-intro">AI + IoT enabled rural water monitoring system.</p>
          <div className="staff-login-feature-icons" aria-hidden="true">
            <span><RadioTower /></span><span><Cpu /></span><span><Users /></span>
          </div>
        </aside>
        <section className="staff-login-form-panel" aria-labelledby="staff-sign-in">
          <div className="staff-login-form-content">
            <div className="staff-login-lock" aria-hidden="true"><Shield size={58} strokeWidth={1.65} /><LockKeyhole size={23} /></div>
            <h1 id="staff-sign-in">Welcome back</h1>
            <p className="staff-login-intro">Sign in to your staff workspace.</p>
            <form className="staff-login-form" onSubmit={submit}>
              <Field label="Email address"><span className="staff-login-input"><Mail size={18} aria-hidden="true" />
                <input className="control" name="email" type="email" placeholder="Enter your email" autoComplete="username" required />
              </span></Field>
              <div className="field">
                <label htmlFor="login-password">Password</label>
                <div className="staff-login-input"><LockKeyhole size={18} aria-hidden="true" />
                  <input className="control" id="login-password" name="password" type={visible ? "text" : "password"}
                    placeholder="Enter your password" autoComplete="current-password" required />
                  <button className="staff-login-reveal" type="button" aria-label={visible ? "Hide password" : "Show password"} onClick={() => setVisible(!visible)}>
                    {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                  </button>
                </div>
              </div>
              {error && <Notice kind="error">{error}</Notice>}
              <button className="btn staff-login-submit" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in to workspace"}<ArrowRight size={22} aria-hidden="true" /></button>
            </form>
            <p className="staff-login-access"><ShieldCheck size={23} aria-hidden="true" />Authorized staff access only</p>
          </div>
        </section>
      </main>
      <footer className="staff-login-footer">
        <span>© {new Date().getFullYear()} AquaAlert</span>
        <Link to="/public"><Search size={16} aria-hidden="true" /> Find a public water tank</Link>
      </footer>
    </div>
    <svg className="staff-login-waves" viewBox="0 0 1440 150" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path fill="#bee8e9" d="M0 89C150 63 280 143 438 132C570 123 631 73 791 95C1023 128 1217 176 1440 34V150H0Z" />
      <path fill="#69c1c9" opacity=".8" d="M0 128C159 61 286 145 441 120S660 55 846 100C1060 152 1273 159 1440 7V150H0Z" />
      <path fill="#087f8c" opacity=".68" d="M0 150V145C205 102 330 157 513 122S739 88 918 117C1096 147 1249 135 1440 55V150Z" />
    </svg>
  </div>;
}
