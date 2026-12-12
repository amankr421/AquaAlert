import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useWorkspace } from "../App";
import { Field, Notice, Panel } from "../components/UI";
import { getStoredAuth, setStoredAuth } from "../lib/auth";
import { errorMessage, staffApi } from "../lib/client";

const roleLabels = { Admin: "Central Administrator", Operator: "Village Operator", Worker: "Maintenance Worker" };

function PasswordField({ label, name, current = false }) {
  return <Field label={label}><input className="control" type="password" name={name}
    autoComplete={current ? "current-password" : "new-password"} minLength={current ? undefined : 12} maxLength={72} required /></Field>;
}

function Message({ value }) {
  return value && <Notice kind={value.error ? "error" : "ok"}>{value.text}</Notice>;
}

export function ProfileSettings() {
  const { user, updateProfile } = useWorkspace();
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const changingEmail = email.trim().toLowerCase() !== user.email;
  useEffect(() => { setName(user.name); setEmail(user.email); }, [user.name, user.email]);

  async function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setMessage(null);
    try {
      const { data } = await staffApi.patch("/auth/me", Object.fromEntries(new FormData(form)));
      form.reset();
      updateProfile(data.user);
      setName(data.user.name);
      setEmail(data.user.email);
      setMessage({ text: "Profile updated." });
    } catch (error) { setMessage({ error: true, text: errorMessage(error) }); }
    finally { setBusy(false); }
  }
  return <Panel title="Account"><form className="pad stack" onSubmit={save}>
    <div className="formgrid">
      <Field label="Full name"><input className="control" name="name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={100} required /></Field>
      <Field label="Email address"><input className="control" name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" maxLength={254} required /></Field>
      <Field label="Role"><input className="control" value={roleLabels[user.role]} readOnly /></Field>
      {changingEmail && <PasswordField label="Current password for email change" name="currentPassword" current />}
    </div>
    <Message value={message} />
    <div><button className="btn primary" disabled={busy || (!changingEmail && name.trim() === user.name)}>{busy ? "Saving…" : "Save profile"}</button></div>
  </form></Panel>;
}

export function PasswordSettings() {
  const { base } = useWorkspace();
  const navigate = useNavigate();
  const location = useLocation();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(() => location.state?.passwordChanged ? {
    text: "Password changed. Previous sessions have been signed out.",
  } : null);
  useEffect(() => {
    if (location.state?.passwordChanged) navigate(base + "/settings", { replace: true });
  }, [base, location.state, navigate]);

  async function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const oldToken = getStoredAuth()?.token;
    setMessage(null);
    if (data.newPassword !== data.confirmation) {
      setMessage({ error: true, text: "The new passwords must match." });
      return;
    }
    setBusy(true);
    try {
      const { data: session } = await staffApi.post("/auth/me/change-password", data);
      form.reset();
      if (getStoredAuth()?.token !== oldToken) return;
      navigate(base + "/settings", { replace: true, state: { passwordChanged: true } });
      setStoredAuth(session);
    } catch (error) { setMessage({ error: true, text: errorMessage(error) }); }
    finally { setBusy(false); }
  }
  return <Panel title="Change password"><form className="pad stack" onSubmit={save}>
    <div className="formgrid">
      <PasswordField label="Current password" name="currentPassword" current />
      <PasswordField label="New password" name="newPassword" />
      <PasswordField label="Confirm new password" name="confirmation" />
    </div>
    <p className="hint">Use at least 12 characters and at most 72 bytes. This browser will keep a new session after the change.</p>
    <Message value={message} />
    <div><button className="btn primary" disabled={busy}>{busy ? "Changing…" : "Change password"}</button></div>
  </form></Panel>;
}

export function PersonalAdministrator() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  async function create(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const { confirmation, ...values } = Object.fromEntries(new FormData(form));
    setMessage(null);
    if (values.password !== confirmation) {
      setMessage({ error: true, text: "The new passwords must match." });
      return;
    }
    setBusy(true);
    try {
      await staffApi.post("/admin/users", { ...values, role: "Admin" });
      form.reset();
      setMessage({ text: "Personal administrator created. Sign out and sign in using the new account." });
    } catch (error) { setMessage({ error: true, text: errorMessage(error) }); }
    finally { setBusy(false); }
  }
  return <Panel title="Create a personal administrator"><div className="pad stack">
    <p className="hint">Use a separate administrator account for your work. The demo account and existing data are retained.</p>
    <form className="stack" onSubmit={create}>
      <div className="formgrid">
        <Field label="Personal full name"><input className="control" name="name" autoComplete="name" maxLength={100} required /></Field>
        <Field label="Personal email address"><input className="control" type="email" name="email" autoComplete="email" maxLength={254} required /></Field>
        <PasswordField label="Personal account password" name="password" />
        <PasswordField label="Confirm personal account password" name="confirmation" />
        <PasswordField label="Current administrator password" name="currentPassword" current />
      </div>
      <Message value={message} />
      <div><button className="btn" disabled={busy}>{busy ? "Creating…" : "Create personal administrator"}</button></div>
    </form>
  </div></Panel>;
}
