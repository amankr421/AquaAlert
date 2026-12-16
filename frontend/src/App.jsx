import { createContext, useContext, useEffect, useRef, useState } from "react";
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { io } from "socket.io-client";
import { Activity, Bell, Building2, ChevronDown, ClipboardList, FlaskConical, Gauge, History, LayoutDashboard, LogOut, MapPin, Menu, Network, PanelLeft, QrCode, Radio, Settings, Users, X } from "lucide-react";
import { Brand, Notice } from "./components/UI";
import { getStoredAuth, clearStoredAuth, setStoredAuth, useStoredAuth } from "./lib/auth";
import { errorMessage, useQuery } from "./lib/client";
import { API } from "./lib";

const adminNavigation = [
  ["Overview", [["", "Dashboard", LayoutDashboard], ["live", "Live monitoring", Activity], ["map", "Map view", MapPin]]],
  ["Water management", [["registry", "Villages & tanks", Building2], ["devices", "IoT devices", Radio]]],
  ["Operations", [["alerts", "Alerts & maintenance", Bell], ["feedback", "Citizen feedback", ClipboardList], ["users", "Staff accounts", Users]]],
  ["Data", [["analytics", "Analytics & reports", Gauge], ["history", "Reading history", History]]],
  ["System", [["qr", "QR management", QrCode], ["simulation", "Simulation lab", FlaskConical], ["system", "System & model", Network], ["settings", "Settings", Settings]]],
];
const operatorNavigation = [
  ["My villages", [["", "Village overview", Building2], ["live", "Live monitoring", Activity], ["history", "Recent readings", History], ["alerts", "Local alerts", Bell]]],
];
const workerNavigation = [["Maintenance", [["", "Assigned tasks", ClipboardList]]]];
const roleLabels = { Admin: "Central Administrator", Operator: "Village Operator", Worker: "Maintenance Worker" };
const Workspace = createContext(null);
const pollOnly = import.meta.env.VITE_LIVE_TRANSPORT === "poll";
export const useWorkspace = () => useContext(Workspace);

export default function App({ admin = false }) {
  const auth = useStoredAuth();
  if (!auth) return <Navigate to="/login" replace />;
  return <VerifiedWorkspace key={auth.token} auth={auth} admin={admin} />;
}

function VerifiedWorkspace({ auth, admin }) {
  const verified = useQuery("/auth/me", { refreshMs: 30000 });
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    const timer = setInterval(() => { if (!getStoredAuth()) setExpired(true); }, 15000);
    return () => clearInterval(timer);
  }, []);
  if (expired || verified.error?.response?.status === 401) return <Navigate to="/login" replace />;
  if (verified.error) return <main className="wrap mt-8"><Notice kind="error">{errorMessage(verified.error)}</Notice><button className="btn mt-3" onClick={verified.reload}>Retry sign-in check</button></main>;
  if (!verified.data) return <div className="state" role="status">Checking your session…</div>;
  const user = verified.data.user;
  if (admin !== (user.role === "Admin")) return <Navigate to={user.role === "Admin" ? "/admin" : "/staff"} replace />;
  const updateProfile = (updated) => {
    if (getStoredAuth()?.token !== auth.token) return;
    verified.replace({ user: updated });
    setStoredAuth({ token: auth.token, user: updated });
  };
  return <WorkspaceShell user={user} token={auth.token} updateProfile={updateProfile} />;
}

function WorkspaceShell({ user, token, updateProfile }) {
  const navigate = useNavigate();
  const location = useLocation();
  const worker = user.role === "Worker";
  const admin = user.role === "Admin";
  const base = admin ? "/admin" : "/staff";
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("aquaalert-sidebar") === "collapsed");
  const [drawer, setDrawer] = useState(false);
  const [connection, setConnection] = useState("Connecting");
  const [revision, setRevision] = useState(0);
  const mobileButton = useRef(null);
  const drawerClose = useRef(null);
  const monitoringPage = location.pathname === base || location.pathname === base + "/live" ||
    location.pathname === base + "/map" || location.pathname.startsWith(base + "/tanks/");
  const overview = useQuery(worker ? null : "/overview", { refreshMs: pollOnly && monitoringPage ? 5000 : 30000 });
  const notifications = useQuery("/notifications", { refreshMs: 30000 });
  const reloadOverview = overview.reload;
  const reloadNotifications = notifications.reload;
  const navigation = admin ? adminNavigation : worker ? workerNavigation : operatorNavigation;
  const unread = notifications.data?.unread || 0;
  useEffect(() => {
    if (pollOnly) return;
    const socket = io(API, { auth: { token }, transports: ["websocket", "polling"] });
    let update;
    function refresh() {
      if (update) return;
      update = setTimeout(() => {
        update = undefined;
        reloadOverview();
        reloadNotifications();
        setRevision((count) => count + 1);
      }, 500);
    }
    socket.on("connect", () => { setConnection("Connected"); refresh(); });
    socket.on("disconnect", (reason) => setConnection(reason === "io server disconnect" ? "Disconnected" : "Reconnecting"));
    socket.on("connect_error", () => setConnection("Disconnected"));
    socket.on("reading", refresh);
    socket.on("alert", refresh);
    socket.on("incidentAssignment", refresh);
    return () => { clearTimeout(update); socket.disconnect(); };
  }, [token, reloadOverview, reloadNotifications]);
  useEffect(() => { setDrawer(false); }, [location.pathname]);
  useEffect(() => {
    if (!drawer) return;
    drawerClose.current?.focus();
    const close = (event) => {
      if (event.key === "Escape") {
        setDrawer(false);
        mobileButton.current?.focus();
      }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [drawer]);

  function toggleCollapsed() {
    localStorage.setItem("aquaalert-sidebar", collapsed ? "expanded" : "collapsed");
    setCollapsed(!collapsed);
  }
  function logout() { clearStoredAuth(); navigate("/login", { replace: true }); }
  function closeDrawer() { setDrawer(false); mobileButton.current?.focus(); }

  const status = worker ? notifications : overview;
  const liveStatus = pollOnly ? status.error ? "Connection unavailable" : status.data ? "Polling" : "Connecting" : connection;
  return <Workspace.Provider value={{ user, base, overview, notifications, connection: liveStatus, revision, admin, worker, updateProfile, refresh: () => { reloadOverview(); reloadNotifications(); setRevision((count) => count + 1); } }}>
    <div className={"shell" + (collapsed ? " collapsed" : "") + (drawer ? " drawer-open" : "")}>
      {drawer && <button className="mobile-shade" aria-label="Close navigation overlay" onClick={closeDrawer} />}
      <aside className="sidebar" id="workspace-navigation">
        <div className="sidebrand"><Brand /><button ref={drawerClose} className="btn iconbtn mobile-toggle" onClick={closeDrawer} aria-label="Close navigation"><X size={17} /></button></div>
        <nav className="sidenav" aria-label="Workspace navigation">
          {navigation.map(([section, items]) => <div key={section}><div className="navtitle">{section}</div>{items.map(([path, label, Icon]) => <NavLink className="navitem" key={label} end={!path} to={path ? base + "/" + path : base} title={label}><Icon size={17} /><span className="side-label">{label}</span></NavLink>)}</div>)}
        </nav>
        <div className="sidefoot"><span className="side-label">AquaAlert monitoring workspace</span><Link className="textlink side-label" to="/public">Public tank directory</Link></div>
      </aside>
      <div className="workspace" inert={drawer ? "" : undefined}>
        <header className="topbar"><div className="row">
          <button className="btn iconbtn desktop-toggle" onClick={toggleCollapsed} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed}><PanelLeft size={17} /></button>
          <button ref={mobileButton} className="btn iconbtn mobile-toggle" onClick={() => setDrawer(true)} aria-label="Open workspace navigation" aria-expanded={drawer} aria-controls="workspace-navigation"><Menu size={19} /></button>
          <span className="topbar-label">{roleLabels[user.role]}</span>
        </div><div className="row">
          <Link className="btn iconbtn quiet" aria-label={"Notifications, " + unread + " unread"} to={base + "/notifications"}><Bell size={17} />{unread > 0 && <span>{unread}</span>}</Link>
          <details className="account"><summary aria-label="Account menu"><span className="avatar">{user.name?.slice(0, 1).toUpperCase() || "A"}</span><span className="hide-mobile">{user.name}</span><ChevronDown size={14} /></summary>
            <div className="panel account-menu"><strong>{user.name}</strong><p className="hint break-all">{user.email}</p><Link className="btn" to={base + "/settings"} onClick={(event) => event.currentTarget.closest("details").removeAttribute("open")}>Account settings</Link><button className="btn" onClick={logout}><LogOut size={16} />Sign out</button></div>
          </details>
        </div></header>
        <main className="content"><Outlet /></main>
      </div>
    </div>
  </Workspace.Provider>;
}
