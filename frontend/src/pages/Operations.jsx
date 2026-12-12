import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowRight, ClipboardList } from "lucide-react";
import { useWorkspace } from "../App";
import { Badge, DataTable, DetailList, Notice, PageTitle, Panel, QueryState, SearchBox, Select, formatDate } from "../components/UI";
import { errorMessage, publicApi, query, staffApi, useQuery } from "../lib/client";
import { Assessment, Measurements, decisionLabel, villageName } from "./Monitoring";

const statusLabels = { open: "Open", acknowledged: "Acknowledged", assigned: "Assigned",
  in_progress: "In progress", awaiting_verification: "Awaiting verification", resolved: "Resolved" };
const views = [
  ["active", "Active incidents", { view: "active" }], ["critical", "Critical incidents", { view: "active", level: "Poor" }],
  ["assigned", "Assigned tasks", { view: "assigned" }], ["verification", "Awaiting verification", { status: "awaiting_verification" }],
  ["resolved", "Resolved incidents", { status: "resolved" }],
];
const eventLabels = { detected: "Abnormality detected", acknowledged: "Acknowledged", assigned: "Worker assigned",
  reassigned: "Worker reassigned", unassigned: "Worker unassigned", started: "Maintenance started",
  investigation: "Investigation note", correction: "Corrective action", submitted: "Submitted for verification",
  escalated: "Escalated to critical", recovery_detected: "Recovery detected", resolved: "Incident resolved", reopened: "Incident reopened" };
const coordinates = (tank) => tank?.latitude != null && tank?.longitude != null ? tank.latitude + ", " + tank.longitude : null;

function Workflow({ status }) {
  return <Badge tone={status === "resolved" ? "good" : status === "awaiting_verification" ? "warn" : "info"} label={statusLabels[status]} />;
}
const severity = (level) => level === "Poor" ? "critical" : "attention";

export default function Alerts() {
  const { base, worker, admin, overview, revision } = useWorkspace();
  const [view, setView] = useState("active");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [village, setVillage] = useState("");
  const section = views.find(([key]) => key === view);
  const result = useQuery("/alerts?" + query({ ...section[2], limit: 100, q: search.trim(), villageId: village,
    ...(status && !section[2].status ? { status } : {}) }), { refreshMs: 30000 });
  const staff = useQuery(admin ? "/admin/users?role=Worker&limit=100" : null);
  useEffect(() => { if (revision) result.reload(); }, [revision, result.reload]);
  const workers = new Map((staff.data?.items || []).map((user) => [user.id, user.name]));
  const items = result.data || [];
  const villages = overview.data?.villages || [];
  return <div className="stack">
    <PageTitle title={worker ? "Assigned maintenance tasks" : "Alerts & maintenance"}
      subtitle={worker ? "Investigate assigned incidents, record work and check verification results." : "Review abnormal sensor readings and track maintenance through verification."} />
    <Panel title={worker ? "My tasks" : "Sensor incidents"}>
      <div className="pad stack">
        <nav className="tabs" aria-label="Incident views">{views.filter(([key]) => !worker || ["active", "verification", "resolved"].includes(key)).map(([key, label]) =>
          <button key={key} aria-current={view === key ? "page" : undefined} onClick={() => { setView(key); setStatus(""); }}>{label}</button>)}</nav>
        <div className="filters"><SearchBox label="Search incidents" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tank, code or parameter" />
          {!worker && <Select label="Village" value={village} onChange={(e) => setVillage(e.target.value)} placeholder="All villages"
            options={villages.map(({ _id, name }) => ({ value: _id, label: name }))} />}
          {!section[2].status && <Select label="Workflow status" value={status} onChange={(e) => setStatus(e.target.value)} placeholder="All statuses"
            options={Object.entries(statusLabels).filter(([key]) => key !== "resolved").map(([value, label]) => ({ value, label }))} />}
        </div>
      </div>
      <QueryState result={result} empty={!items.length && "No incidents match this view."}>
        {worker ? <ul className="alert-list">{items.map((item) => <li key={item._id}>
          <div className="between"><div className="row"><Badge status={severity(item.level)} /><Workflow status={item.status} /></div><small>{formatDate(item.assignedAt)}</small></div>
          <h3>{item.tankSummary?.name || "Water tank"} {item.tankSummary?.code && "· " + item.tankSummary.code}</h3><p className="hint">{item.message}</p>
          <Link className="textlink text-sm" to={base + "/alerts/" + item._id}>View task <ArrowRight className="inline" size={14} /></Link>
        </li>)}</ul> : <DataTable label="Sensor incidents" headers={["Incident / detected", "Tank / village", "Problem", "Severity", "Workflow", "Worker", "Action"]} minWidth={880}>
          {items.map((item) => <tr key={item._id}><td className="nowrap">#{item._id.slice(-7)}<small className="block">{formatDate(item.firstDetectedAt || item.createdAt)}</small></td>
            <td>{item.tankSummary?.code || "Unlinked tank"}<small className="block">{villageName(villages, item.villageId)}</small></td>
            <td>{item.message}</td><td><Badge status={severity(item.level)} /></td><td><Workflow status={item.status} /></td>
            <td>{workers.get(item.assignedWorkerId) || (item.assignedWorkerId ? "Assigned" : "Unassigned")}</td><td><Link to={base + "/alerts/" + item._id}>View incident</Link></td></tr>)}
        </DataTable>}
      </QueryState>
    </Panel>
  </div>;
}

export function AlertDetail() {
  const { id } = useParams();
  return <AlertRecord key={id} id={id} />;
}

function AlertRecord({ id }) {
  const { base, worker, admin, overview, refresh, revision } = useWorkspace();
  const result = useQuery("/alerts/" + id, { refreshMs: 30000 });
  useEffect(() => { if (revision) result.reload(); }, [revision, result.reload]);
  const item = result.data;
  const tank = useQuery(item?.tankId ? "/tanks/" + item.tankId : null);
  const current = useQuery(tank.data?.code ? "/public/tanks/" + encodeURIComponent(tank.data.code) : null,
    { client: publicApi, refreshMs: 15000 });
  const users = useQuery(admin ? "/admin/users?role=Worker&limit=100" : null);
  const [selection, setSelection] = useState(null);
  const [note, setNote] = useState("");
  const [decision, setDecision] = useState("");
  const [kind, setKind] = useState("investigation");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const currentWorker = selection ?? item?.assignedWorkerId ?? "";
  const workers = users.data?.items || [];
  async function update(path, data, success) {
    setBusy(true); setMessage(null);
    try {
      await staffApi.patch("/alerts/" + id + "/" + path, data);
      if (path === "notes") setNote("");
      if (["resolve", "reopen"].includes(path)) setDecision("");
      setSelection(null); setMessage({ text: success }); result.reload(); refresh();
    } catch (failure) { setMessage({ error: true, text: errorMessage(failure) }); }
    finally { setBusy(false); }
  }
  return <div className="stack"><Link to={worker ? base : base + "/alerts"} className="textlink text-sm">← {worker ? "Back to tasks" : "Back to incidents"}</Link>
    <QueryState result={result}>{item && <>
      <PageTitle title={worker ? "Maintenance task" : "Sensor incident"} eyebrow={"Incident #" + item._id.slice(-7)} subtitle={item.message}
        actions={<><Badge status={severity(item.level)} /><Workflow status={item.status} /></>} />
      {message && <Notice kind={message.error ? "error" : "ok"}>{message.text}</Notice>}
      <Panel title="Incident information"><div className="pad stack"><DetailList entries={[
        ["Tank", [tank.data?.name, tank.data?.code].filter(Boolean).join(" · ")], ["Village", tank.data?.villageName || villageName(overview.data?.villages || [], item.villageId)],
        ["Location", coordinates(tank.data)], ["Detected", formatDate(item.firstDetectedAt || item.createdAt)], ["Last abnormal measurement", formatDate(item.lastAbnormalAt)],
        ["Affected parameter", item.thresholds?.operational?.label || (item.condition === "model:abnormal" ? "Random Forest sensor pattern" : undefined)],
        ["Abnormal readings recorded", item.occurrences], ["Worker", workers.find((person) => person.id === item.assignedWorkerId)?.name || (item.assignedWorkerId ? (worker ? "Assigned to you" : "Assigned") : "Unassigned")],
      ]} />
      {!!item.issues?.length && <p className="hint">{item.issues.join(" · ")}</p>}
      {item.thresholds?.operational && <p className="hint">Operational thresholds {item.thresholds.operational.min ?? "—"} to {item.thresholds.operational.max ?? "—"}</p>}
      {tank.data && <Link className="textlink" to={worker ? "/public/tank/" + tank.data.code : base + "/tanks/" + tank.data._id}>{worker ? "View public tank information" : "Open tank details"}</Link>}
      </div></Panel>
      {admin && <Panel title="Administrative actions"><div className="pad stack">
        {item.status === "open" && <div><button className="btn" disabled={busy} onClick={() => update("ack", {}, "Incident acknowledged.")}>Acknowledge incident</button></div>}
        {item.tankId && ["acknowledged", "assigned", "in_progress", "awaiting_verification"].includes(item.status) && <form className="filters" onSubmit={(e) => { e.preventDefault(); update("assignment", { workerId: currentWorker || null }, currentWorker ? "Worker assigned." : "Worker unassigned."); }}>
          <Select label="Maintenance worker" value={currentWorker} onChange={(e) => setSelection(e.target.value)} placeholder="Unassigned" options={workers.filter((person) => person.active || person.id === currentWorker).map((person) => ({ label: person.name, value: person.id }))} />
          <button className="btn primary" disabled={busy || users.loading || !!users.error || currentWorker === (item.assignedWorkerId || "")}>Save assignment</button>
        </form>}
        {["awaiting_verification", "resolved"].includes(item.status) && <div className="stack">
          <label className="field"><span>Verification or reopening note</span><textarea className="control" value={decision} onChange={(e) => setDecision(e.target.value)} maxLength={1500} rows={3} /></label>
          <div className="row">{item.status === "awaiting_verification" && <button className="btn primary" disabled={busy || !decision.trim() || !item.recovery?.ready}
            onClick={() => update("resolve", { note: decision }, "Incident verified and resolved.")}>Verify and resolve</button>}
            <button className="btn" disabled={busy || !decision.trim()} onClick={() => update("reopen", { note: decision }, "Incident reopened.")}>Reopen incident</button></div>
        </div>}
        {users.error && <Notice kind="error">{errorMessage(users.error)}</Notice>}
      </div></Panel>}
      {worker && ["assigned", "in_progress"].includes(item.status) && <Panel title="Maintenance work"><div className="pad stack">
        {item.status === "assigned" ? <div><button className="btn primary" disabled={busy} onClick={() => update("start", {}, "Maintenance started.")}>Start Maintenance</button></div> : <>
          <form className="stack" onSubmit={(e) => { e.preventDefault(); update("notes", { kind, note }, "Note saved."); }}>
            <Select label="Note type" value={kind} onChange={(e) => setKind(e.target.value)} options={[{ value: "investigation", label: "Investigation note" }, { value: "correction", label: "Corrective action" }]} />
            <label className="field"><span>Maintenance note</span><textarea className="control" required maxLength={1500} rows={4} value={note} onChange={(e) => setNote(e.target.value)} /></label>
            <div><button className="btn" disabled={busy || !note.trim()}>Add Notes</button></div>
          </form>
          <div><button className="btn primary" disabled={busy || !item.lastCorrectionAt || new Date(item.lastCorrectionAt) < new Date(item.workStartedAt)}
            onClick={() => update("submit", {}, "Work submitted for verification.")}>Submit for Verification</button></div>
        </>}
      </div></Panel>}
      <Panel title="Recovery evidence"><div className="pad stack">
        <div className="row"><Badge tone={item.recovery?.ready ? "good" : "warn"} label={item.recovery?.ready ? "Criteria met" : "Criteria pending"} />
          <span className="hint">{item.recovery?.reason}</span></div>
        {!!item.recovery?.readings?.length && <DataTable label="Recovery measurements" headers={["Measured", "Operational classification", "Decision source"]}>
          {item.recovery.readings.map((r) => <tr key={r._id}><td>{formatDate(r.measuredAt || r.createdAt)}</td><td>{r.prediction}</td><td>{decisionLabel(r)}</td></tr>)}
        </DataTable>}
        <p className="hint">Resolution confirms that the monitored condition was addressed. Drinking-water safety requires laboratory testing.</p>
      </div></Panel>
      <Panel title="Workflow timeline"><ol className="alert-list">{(item.audit || []).map((entry) => <li key={entry._id}>
        <div className="between"><strong>{eventLabels[entry.action] || entry.action}</strong><small>{formatDate(entry.at)}</small></div>
        <small>{entry.actor?.name || entry.actorRole}{entry.to && " · " + statusLabels[entry.to]}</small>{entry.note && <p>{entry.note}</p>}
      </li>)}</ol>{!item.audit?.length && <p className="pad hint">Earlier incident record.</p>}</Panel>
      <div><h2 className="text-lg mb-3">{worker && current.data?.latestReading ? "Latest tank measurements" : "Triggering sensor measurements"}</h2>
        <Measurements reading={worker && current.data?.latestReading ? current.data.latestReading : item.reading}
          indicators={worker && current.data?.latestReading ? current.data.parameters : undefined} limits={overview.data?.limits || item.operationalLimits} /></div>
      {!worker && item.lastReading && <Assessment tank={{ reading: item.lastReading }} limits={overview.data?.limits} />}
    </>}</QueryState>
  </div>;
}

export function CitizenFeedback() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(null);
  const limit = 15;
  const result = useQuery("/feedback?" + query({ page, limit, status }));
  const reports = result.data || [];
  const statuses = [{ value: "received", label: "Received" }, { value: "reviewing", label: "Reviewing" }, { value: "closed", label: "Closed" }];
  async function review(id, selected) {
    setBusy(id); setError(null);
    try { await staffApi.patch("/feedback/" + id + "/status", { status: selected }); result.reload(); }
    catch (failure) { setError(errorMessage(failure)); }
    finally { setBusy(null); }
  }
  return <div className="stack">
    <PageTitle title="Citizen feedback" subtitle="Review resident reports and track their handling separately from automatic sensor incidents." />
    <Panel title="Received reports" action={<ClipboardList size={19} />}>
      <div className="pad filters"><Select label="Review status" value={status} onChange={(e) => { setPage(1); setStatus(e.target.value); }} placeholder="All statuses" options={statuses} /></div>
      {error && <Notice kind="error">{error}</Notice>}
      <QueryState result={result} empty={!reports.length && "No citizen reports on this page."}>
        <DataTable label="Citizen reports" headers={["Submitted", "Tank / village", "Category", "Report", "Reference", "Status"]} minWidth={850}>{reports.map((report) => <tr key={report._id}>
          <td className="nowrap">{formatDate(report.createdAt)}</td><td>{report.tankSummary?.code || "Unlinked tank"}<small className="block">{report.villageName}</small></td>
          <td>{report.issueType}</td><td className="min-w-[220px] break-words">{report.description}<small className="block mt-1">{report.name}</small></td><td><code>{report._id}</code></td>
          <td><Select label={"Status for " + report._id.slice(-7)} value={report.status} disabled={busy === report._id} onChange={(e) => review(report._id, e.target.value)} options={statuses} /></td>
        </tr>)}</DataTable>
      </QueryState>
      <div className="between pager"><p className="hint">Page {page}</p><div className="row"><button className="btn" disabled={page === 1 || result.loading} onClick={() => setPage(page - 1)}>Previous</button><button className="btn" disabled={result.loading || reports.length < limit} onClick={() => setPage(page + 1)}>Next</button></div></div>
    </Panel>
  </div>;
}

export function Notifications() {
  const { base, notifications } = useWorkspace();
  const [error, setError] = useState(null);
  async function mark(id) {
    try { await staffApi.patch("/notifications/" + id + "/read"); notifications.reload(); }
    catch (failure) { setError(errorMessage(failure)); }
  }
  return <div className="stack"><PageTitle title="Notifications" subtitle={(notifications.data?.unread || 0) + " unread"} />
    {error && <Notice kind="error">{error}</Notice>}
    <Panel><QueryState result={notifications} empty={notifications.data?.items.length === 0 && "No notifications yet."}>
      <ul className="alert-list">{notifications.data?.items.map((item) => <li key={item._id}>
        <div className="between"><strong>{eventLabels[item.action]}</strong><small>{formatDate(item.at)}</small></div>
        <p className="hint">{item.message}</p><div className="row"><Link className="textlink" to={base + "/alerts/" + item.incidentId}>Open incident</Link>
          {item.readAt ? <small>Read</small> : <button className="btn" onClick={() => mark(item._id)}>Mark as read</button>}</div>
      </li>)}</ul>
    </QueryState></Panel></div>;
}
