const AUTH_KEY = "aquaalert_auth";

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
}

export function clearStoredAuth() {
  localStorage.removeItem(AUTH_KEY);
}

export function getStoredAuth() {
  try {
    const raw = localStorage.getItem(AUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.token) return null;

    const payload = decodeJwtPayload(parsed.token);
    if (payload?.exp && Date.now() >= payload.exp * 1000) {
      clearStoredAuth();
      return null;
    }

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

export function isAdminAuth(auth) {
  return auth?.user?.role === "Admin";
}

export function authHeader() {
  const auth = getStoredAuth();
  return auth?.token ? { Authorization: `Bearer ${auth.token}` } : {};
}
