import { lazy, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Copy, Download, ExternalLink, FlaskConical, Play, Printer, Square } from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import { useWorkspace } from "../App";
import { Badge, Brand, DetailList, Notice, PageTitle, Panel, QueryState, Select, formatDate, labelOrigin, options } from "../components/UI";
import { errorMessage, staffApi, useQuery } from "../lib/client";
import { villageName } from "./Monitoring";
import { PasswordSettings, PersonalAdministrator, ProfileSettings } from "./AccountSettings";
const SystemPage = lazy(() => import("../components/SystemPage"));

function publicOrigin() {
  try {
    const url = new URL(import.meta.env.VITE_PUBLIC_BASE_URL || window.location.origin);
    const local = ["localhost", "127.0.0.1", "0.0.0.0", "[::1]"].includes(url.hostname)
      || /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(url.hostname);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || (import.meta.env.PROD && (local || url.protocol !== "https:"))) return null;
    return { origin: url.origin, limited: local || url.protocol !== "https:" };
  } catch { return null; }
}

export function QRManagement() {
  const { overview } = useWorkspace();
  const [params] = useSearchParams();
  const [village, setVillage] = useState("");
  const [selection, setSelection] = useState(params.get("tank") || "");
  const [copied, setCopied] = useState("");
  const [print, setPrint] = useState(false);
  const qr = useRef(null);
  const data = overview.data;
  const tanks = (data?.tanks || []).filter((tank) => !village || tank.villageId === village);
  const tank = tanks.find((item) => item._id === selection) || tanks[0];
  const deployment = publicOrigin();
  const url = tank && deployment ? deployment.origin + "/public/tank/" + encodeURIComponent(tank.code) : "";
  async function copy() {
    try { await navigator.clipboard.writeText(url); setCopied("Public URL copied."); }
    catch { setCopied("Select and copy the public URL from the field."); }
  }
  function download() {
    const canvas = qr.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = "aquaalert-" + tank.code + ".png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  }
  useEffect(() => {
    if (!print) return;
    const frame = requestAnimationFrame(() => { window.print(); setPrint(false); });
    return () => cancelAnimationFrame(frame);
  }, [print]);
  return <>
    <div className="stack no-print">
      <PageTitle title="QR management" subtitle="Share a permanent public link for a registered tank." />
      <QueryState result={overview}>{data && <Panel title="Tank QR label"><div className="pad stack">
        <div className="filters"><Select label="Village" value={village} onChange={(event) => { setVillage(event.target.value); setSelection(""); setCopied(""); }} options={options(data.villages)} placeholder="All villages" />
          <Select label="Tank" value={tank?._id || ""} onChange={(event) => { setSelection(event.target.value); setCopied(""); }} options={tanks.map((item) => ({ value: item._id, label: item.code + " · " + item.name }))} placeholder="Select tank" /></div>
        {!deployment && <Notice kind="error">Set an HTTPS VITE_PUBLIC_BASE_URL before generating production QR labels.</Notice>}
        {!tank && <p className="hint">No registered tanks in this view.</p>}
        {url && <div className="qr-card">
          {deployment.limited && <Notice>Local or LAN-only link. Phones must be able to reach this address.</Notice>}
          <div className="qr-canvas"><QRCodeCanvas ref={qr} value={url} size={180} marginSize={4} /></div>
          <div><strong>{tank.name} · {tank.code}</strong><p className="hint">{villageName(data.villages, tank.villageId)}</p></div>
          <label className="field qr-url">Public URL<input className="control" value={url} readOnly onFocus={(event) => event.currentTarget.select()} /></label>
          <div className="row"><button className="btn" onClick={copy}><Copy size={15} />Copy URL</button><a className="btn" href={url} target="_blank" rel="noreferrer"><ExternalLink size={15} />Open public portal</a><button className="btn" onClick={download}><Download size={15} />Download PNG</button><button className="btn" onClick={() => setPrint(true)}><Printer size={15} />Print label</button></div>
          {copied && <p className="hint" role="status">{copied}</p>}
        </div>}
      </div></Panel>}</QueryState>
    </div>
    {print && tank && url && <section className="panel pad print-label"><Brand /><h1 className="mt-3">{tank.name}</h1><p>{villageName(data.villages, tank.villageId)} · {tank.code}</p><QRCodeCanvas value={url} size={215} marginSize={4} /><p>Scan to view the latest water quality monitoring information.</p></section>}
  </>;
}

const scenarios = [
  ["good", "Normal sensor values"], ["ph", "Abnormal pH"], ["turbidity", "High turbidity"], ["tds", "High dissolved solids"], ["poor", "Multiple abnormal parameters"],
];

export function SimulationLab() {
  const { overview, refresh } = useWorkspace();
  const health = useQuery("/health");
  const devices = (overview.data?.tanks || []).filter((tank) => tank.demo && tank.device?.demo && tank.device.allowedOrigin === "software");
  const [selection, setSelection] = useState("");
  const [scenario, setScenario] = useState("good");
  const [running, setRunning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [current, setCurrent] = useState(null);
  const [problem, setProblem] = useState("");
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;
  const tank = devices.find((item) => item._id === selection) || devices[0];
  const deviceId = tank?.device.deviceId;
  const enabled = health.data?.simulationEnabled === true;

  useEffect(() => {
    if (!running || !deviceId || !enabled) return;
    const controller = new AbortController();
    let wait;
    async function tick() {
      try {
        const { data } = await staffApi.post("/simulate", { scenario, deviceId }, { signal: controller.signal });
        if (!controller.signal.aborted) {
          setCurrent(data);
          refreshRef.current();
          wait = setTimeout(tick, 5000);
        }
      } catch (error) {
        if (!controller.signal.aborted) { setProblem(errorMessage(error)); setRunning(false); }
      }
    }
    tick();
    return () => { controller.abort(); clearTimeout(wait); };
  }, [running, deviceId, scenario, enabled]);

  async function single() {
    setProblem(""); setBusy(true);
    try { const { data } = await staffApi.post("/simulate", { scenario, deviceId }); setCurrent(data); refresh(); }
    catch (error) { setProblem(errorMessage(error)); }
    finally { setBusy(false); }
  }
  return <div className="stack"><PageTitle title="Simulation lab" subtitle="Exercise the monitoring pipeline with registered demonstration devices." />
    <Notice>Demonstration only. Software readings are recorded as simulated data.</Notice>
    <QueryState result={health}><Panel title="Demonstration controls" action={<Badge tone={running && enabled && deviceId ? "good" : ""} label={running && enabled && deviceId ? "Running" : "Stopped"} />}>
      <div className="pad stack">{!enabled ? <Notice>Simulation is disabled on this server.</Notice> : <>
        <div className="filters"><Select label="Demonstration tank" disabled={running || busy} value={tank?._id || ""} onChange={(event) => setSelection(event.target.value)}
          options={devices.map((item) => ({ value: item._id, label: item.code + " · " + item.name }))} placeholder="Select tank" />
          <Select label="Scenario" disabled={running || busy} value={scenario} onChange={(event) => setScenario(event.target.value)} options={scenarios.map(([value, label]) => ({ value, label }))} /></div>
        <div className="row"><button className="btn primary" disabled={!deviceId || running || busy} onClick={single}><FlaskConical size={16} />{busy ? "Sending…" : "Send one reading"}</button>
          {running ? <button className="btn danger" onClick={() => setRunning(false)}><Square size={16} />Stop simulation</button>
            : <button className="btn" disabled={!deviceId || busy} onClick={() => { setProblem(""); setRunning(true); }}><Play size={16} />Start simulation</button>}</div>
        {!deviceId && <p className="hint">Assign a software device to a demonstration tank first.</p>}
        {problem && <Notice kind="error">{problem}</Notice>}
      </>}{current && <DetailList entries={[["Latest saved reading", formatDate(current.createdAt)], ["Device", current.device_id], ["Origin", labelOrigin(current.origin)], ["Decision", <Badge status={current.prediction} />]]} />}</div>
    </Panel></QueryState>
  </div>;
}

export function SettingsPage() {
  const { user, admin } = useWorkspace();
  const [lang, setLang] = useState(() => localStorage.getItem("aquaalert-language") || "en");
  const [saved, setSaved] = useState(false);
  return <div className="stack"><PageTitle title={admin ? "Settings" : "Account settings"} subtitle="Manage your profile and sign-in credentials." />
    <ProfileSettings />
    <PasswordSettings />
    {admin && user.demo && <PersonalAdministrator />}
    {admin && <><Panel title="Public portal preferences"><div className="pad stack"><form className="filters" onSubmit={(event) => { event.preventDefault(); localStorage.setItem("aquaalert-language", lang); setSaved(true); }}>
      <Select label="Default citizen language on this browser" value={lang} onChange={(event) => { setLang(event.target.value); setSaved(false); }} options={[{ value: "en", label: "English" }, { value: "hi", label: "हिन्दी" }]} /><button className="btn primary">Save preference</button>
    </form>{saved && <Notice kind="ok">Language preference saved.</Notice>}<p className="hint">Public origin {publicOrigin()?.origin || "requires a valid production URL"}</p></div></Panel>
    <Panel title="Monitoring settings"><div className="pad stack"><p className="hint">Configure sampling, reporting, maintenance status and assignments per registered device.</p><div><Link className="btn" to="/admin/devices">Open IoT devices</Link></div></div></Panel></>}
  </div>;
}

export function SystemView() {
  const health = useQuery("/health", { refreshMs: 30000 });
  return <div className="stack"><PageTitle title="System & model" subtitle="Service health, inference architecture and the measured Phase 3 results." />
    {health.error && <Notice kind="error">{errorMessage(health.error)}</Notice>}
    <div className="model-skin"><SystemPage health={health.data} /></div>
  </div>;
}
