import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ArrowLeft, Eye, EyeOff } from "lucide-react";
import { Field, Notice } from "../components/UI";
import { PublicHeader } from "./Landing";
import { useStoredAuth, setStoredAuth } from "../lib/auth";
import { errorMessage, publicApi } from "../lib/client";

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
  return <><PublicHeader><Link className="btn" to="/"><ArrowLeft size={16} />Home</Link></PublicHeader>
    <main className="login"><section className="panel stack"><div><p className="eyebrow">Staff workspace</p><h1 className="mt-2">Sign in to AquaAlert</h1><p className="hint mt-2">Access your assigned villages, monitoring tools or maintenance tasks.</p></div>
      <form onSubmit={submit}>
        <Field label="Email"><input className="control" name="email" type="email" autoComplete="username" required /></Field>
        <div className="field"><label htmlFor="login-password">Password</label><div className="password"><input className="control" id="login-password" name="password" type={visible ? "text" : "password"} autoComplete="current-password" required /><button className="btn iconbtn" type="button" aria-label={visible ? "Hide password" : "Show password"} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></div>
        {error && <Notice kind="error">{error}</Notice>}
        <button className="btn primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
      <p className="hint">Checking a water tank? <Link className="textlink" to="/public">Use the public directory</Link>.</p>
    </section></main></>;
}
