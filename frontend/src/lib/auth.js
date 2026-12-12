import { useSyncExternalStore } from "react";

const AUTH_KEY = "aquaalert_auth";
const AUTH_CHANGED = "aquaalert-auth-changed";

function storedSnapshot() {
  try { return localStorage.getItem(AUTH_KEY); }
  catch { return null; }
}

function subscribe(onChange) {
  const onStorage = (event) => {
    if (event.key === AUTH_KEY || event.key === null) onChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(AUTH_CHANGED, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(AUTH_CHANGED, onChange);
  };
}

function decodeJwtPayload(token) {
  try {
    const part = token.split(".")[1];
    if (!part) return null;
    const normalized = part.replace(/-/g, "+").replace(/_/g, "/");
    const decoded = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "="));
    return JSON.parse(decoded);
  } catch {
    return null;
  }
}

export function setStoredAuth(auth) {
  localStorage.setItem(AUTH_KEY, JSON.stringify(auth));
  window.dispatchEvent(new Event(AUTH_CHANGED));
}

export function clearStoredAuth() {
  localStorage.removeItem(AUTH_KEY);
  window.dispatchEvent(new Event(AUTH_CHANGED));
}

export function getStoredAuth(raw = storedSnapshot()) {
  try {
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.token) return null;

    const payload = decodeJwtPayload(parsed.token);
    if (!payload || (payload.exp && Date.now() >= payload.exp * 1000)) return null;

    const role = parsed.user?.role || payload?.role;
    const name = parsed.user?.name || payload?.name;
    const email = parsed.user?.email || payload?.email;

    return {
      token: parsed.token,
      user: { role, name, email },
    };
  } catch {
    clearStoredAuth();
    return null;
  }
}

export function useStoredAuth() {
  return getStoredAuth(useSyncExternalStore(subscribe, storedSnapshot));
}

export function isAdminAuth(auth) {
  return auth?.user?.role === "Admin";
}

export function authHeader() {
  const auth = getStoredAuth();
  return auth?.token ? { Authorization: `Bearer ${auth.token}` } : {};
}
