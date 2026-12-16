import { useDeferredValue, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Plus } from "lucide-react";
import { useWorkspace } from "../App";
import { Badge, DataTable, DetailList, Field, Modal, Notice, PageTitle, Pager, Panel, QueryState, SearchBox, Select, choices, formatDate, options } from "../components/UI";
import { errorMessage, query, staffApi, useQuery } from "../lib/client";
import { TankTable, qualityChoices, telemetryTime, villageName } from "./Monitoring";

const labels = { villages: "Village", tanks: "Tank", devices: "Device" };
const fields = {
  villages: [
    { name: "code", label: "Village code", required: true, immutable: true }, { name: "name", label: "Village name", required: true },
    { name: "state", label: "State", required: true }, { name: "district", label: "District", required: true },
    { name: "block", label: "Block", required: true }, { name: "gramPanchayat", label: "Gram Panchayat", required: true },
    { name: "population", label: "Population", type: "number", step: 1, min: 0 }, { name: "householdCount", label: "Households", type: "number", step: 1, min: 0 },
    { name: "operatorId", label: "Assigned operator", options: "operators" },
  ],
  tanks: [
    { name: "code", label: "Permanent tank code", required: true, immutable: true, pattern: "AQ-[0-9]{3,12}", placeholder: "AQ-004" },
    { name: "name", label: "Tank name", required: true }, { name: "villageId", label: "Village", options: "villages", required: true },
    { name: "capacityLitres", label: "Capacity (litres)", type: "number", min: 1 }, { name: "connectedHouseholds", label: "Connected households", type: "number", step: 1, min: 0 },
    { name: "advisory", label: "Public advisory in English", type: "textarea" }, { name: "advisoryHi", label: "Public advisory in Hindi", type: "textarea" },
  ],
  devices: [
    { name: "deviceId", label: "Device ID", required: true, immutable: true }, { name: "name", label: "Device name", required: true },
    { name: "tankId", label: "Assigned tank", options: "tanks" }, { name: "firmwareVersion", label: "Firmware version" },
    { name: "allowedOrigin", label: "Telemetry origin", options: "origins", required: true },
    { name: "mode", label: "Monitoring mode", options: choices(["demo", "normal", "critical"]), required: true, initial: "normal" },
    { name: "samplingIntervalSec", label: "Sampling interval (seconds)", type: "number", step: 1, min: 1 },
    { name: "reportingIntervalSec", label: "Reporting interval (seconds)", type: "number", step: 1, min: 1 },
    { name: "maintenance", label: "Mark device under maintenance", type: "checkbox" },
  ],
};
const coordinates = [
  { name: "latitude", label: "Latitude", type: "number", min: -90, max: 90 },
  { name: "longitude", label: "Longitude", type: "number", min: -180, max: 180 },
];
const demoField = { name: "demo", label: "Demonstration data", type: "checkbox", immutable: true };

function RegistryEditor({ entity, record, defaults, onClose, onSaved, data }) {
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const [credential, setCredential] = useState("");
  const defaultTank = (data?.tanks || []).find((item) => item._id === defaults?.tankId);
  const [origin, setOrigin] = useState(record?.allowedOrigin || (defaultTank?.demo ? "software" : "physical"));
  const isDemoDevice = record?.demo ?? (origin !== "physical");
  const [tankId, setTankId] = useState(record?.tankId || defaults?.tankId || "");
  const [mode, setMode] = useState(record?.mode || (defaultTank?.demo ? "demo" : "normal"));
  const [operatorId, setOperatorId] = useState(record?.operatorId || "");
  const [operatorSearch, setOperatorSearch] = useState("");
  const deferredOperatorSearch = useDeferredValue(operatorSearch.trim());
  const adminUsers = useQuery(entity === "villages" ? "/admin/users?" + query({ role: "Operator", q: deferredOperatorSearch, limit: 100 }) : null);
  const selectedOperator = useQuery(entity === "villages" && operatorId ? "/admin/users/" + operatorId : null);
  const operators = options((adminUsers.data?.items || []).filter((operator) => operator.active), "name", "id");
  if (operatorId && !operators.some((candidate) => candidate.value === operatorId)) {
    operators.unshift({ value: operatorId, label: selectedOperator.data?.name || "Selected operator" });
  }
  const listOptions = {
    villages: options(data?.villages || []),
    tanks: (data?.tanks || []).filter((tank) => Boolean(tank.demo) === isDemoDevice || tank._id === record?.tankId)
      .map((tank) => ({ value: tank._id, label: tank.code + " · " + tank.name })),
    operators,
    origins: choices(!record ? ["physical", "wokwi", "software"] : !record.demo ? ["physical"] :
      record.allowedOrigin === "physical" ? ["physical", "wokwi", "software"] : ["wokwi", "software"]),
  };
  const schema = [...fields[entity], ...(entity === "devices" ? [] : [...coordinates, demoField])].filter((field) => !record || !field.immutable);
  const modeChanged = entity === "devices" && mode !== record?.mode;
  const defaultsForMode = { demo: [5, 5], normal: [300, 3600], critical: [60, 300] };
  const selections = {
    operatorId: { value: operatorId, onChange: (e) => setOperatorId(e.target.value) },
    tankId: { value: tankId, onChange: (e) => setTankId(e.target.value) },
    mode: { value: mode, onChange: (e) => setMode(e.target.value) },
    allowedOrigin: { value: origin, onChange: (e) => {
      const next = e.target.value;
      setOrigin(next);
      if (!record && (next === "physical") !== (origin === "physical")) {
        setTankId("");
        setMode(next === "physical" ? "normal" : "demo");
      }
    } },
  };

  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {};
    for (const field of schema) {
      const value = form.get(field.name);
      if (field.type === "checkbox") payload[field.name] = form.has(field.name);
      else if (field.type === "number") {
        if (value !== "") payload[field.name] = Number(value);
        else if (record && !field.name.endsWith("IntervalSec")) payload[field.name] = null;
      } else if (value !== "" || field.type === "textarea") payload[field.name] = value.trim();
      else if (record && ["operatorId", "tankId", "firmwareVersion"].includes(field.name)) payload[field.name] = null;
    }
    setProblem("");
    setBusy(true);
    try {
      const response = record ? await staffApi.patch("/" + entity + "/" + record._id, payload) : await staffApi.post("/" + entity, payload);
      if (response.data.credential) {
        setCredential(response.data.credential);
        onSaved(false);
      } else onSaved(true);
    } catch (failure) { setProblem(errorMessage(failure)); }
    finally { setBusy(false); }
  }

  return <Modal title={credential ? "Device credential" : (record ? "Edit " : "Add ") + labels[entity].toLowerCase()} onClose={onClose}>
    {credential ? <Credential value={credential} onClose={onClose} /> : <form className="stack" onSubmit={submit}>
      {record && <p className="hint">Permanent ID {record.code || record.deviceId}</p>}
      <div className="formgrid">{schema.map((field) => {
        const { name, label, required, type } = field;
        const initial = record?.[name] ?? defaults?.[name] ?? field.initial ?? "";
        if (type === "checkbox") return <label className="row text-sm font-semibold" key={name}><input name={name} type="checkbox" defaultChecked={Boolean(initial)} />{label}</label>;
        if (field.options) return <Select key={name} label={label} name={name} {...(selections[name] || { defaultValue: initial })} required={required}
          placeholder={required ? "Select…" : "Unassigned"} options={typeof field.options === "string" ? listOptions[field.options] : field.options} />;
        if (type === "textarea") return <Field label={label} key={name} wide><textarea className="control" name={name} defaultValue={initial} maxLength={800} /></Field>;
        const interval = name.endsWith("IntervalSec");
        const suggestion = interval ? defaultsForMode[mode][name === "samplingIntervalSec" ? 0 : 1] : undefined;
        return <Field label={label} key={interval ? name + mode : name}><input className="control" name={name} required={required} type={type || "text"}
          placeholder={interval ? "Mode default: " + suggestion : field.placeholder} min={field.min} max={field.max}
          step={type === "number" ? field.step ?? "any" : undefined} maxLength={type === "number" ? undefined : 120}
          pattern={field.pattern} defaultValue={interval && modeChanged ? "" : initial} /></Field>;
      })}</div>
      {entity === "villages" && <SearchBox label="Search operators" value={operatorSearch} onChange={(e) => setOperatorSearch(e.target.value)} placeholder="Find operator by name or email" />}
      {adminUsers.error && <Notice kind="error">Operator list is unavailable. <button type="button" className="textlink" onClick={adminUsers.reload}>Retry</button></Notice>}
      {problem && <Notice kind="error">{problem}</Notice>}
      <div className="row justify-end"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy}>{busy ? "Saving…" : "Save " + labels[entity].toLowerCase()}</button></div>
    </form>}
  </Modal>;
}

function Credential({ value, onClose }) {
  const [copied, setCopied] = useState("");
  return <div className="stack"><Notice>This credential is displayed once. Save it securely before closing.</Notice><Field label="One-time device credential"><input className="control" value={value} readOnly onFocus={(event) => event.currentTarget.select()} /></Field>
    <div className="row"><button className="btn" onClick={async () => { try { await navigator.clipboard.writeText(value); setCopied("Credential copied."); } catch { setCopied("Select and copy the credential manually."); } }}>Copy credential</button><button className="btn primary" onClick={onClose}>Done</button></div>{copied && <p className="hint" role="status">{copied}</p>}
  </div>;
}

function ConfirmAction({ action, record, entity, onClose, onSaved }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [credential, setCredential] = useState("");
  const title = { archive: "Archive", disable: "Disable", "rotate-credential": "Rotate credential for" }[action];
  async function confirm() {
    setBusy(true);
    try {
      const { data } = await staffApi.post("/" + entity + "/" + record._id + "/" + action);
      if (data.credential) {
        setCredential(data.credential);
        onSaved(false);
      } else onSaved(true);
    } catch (failure) { setError(errorMessage(failure)); }
    finally { setBusy(false); }
  }
  return <Modal title={credential ? "New device credential" : title + " " + record.name + "?"} onClose={onClose}>
    {credential ? <Credential value={credential} onClose={onClose} /> : <div className="stack">
      <p>{action === "rotate-credential" ? "The current credential will be invalidated immediately." : "Historical records will remain available."}</p>
      {error && <Notice kind="error">{error}</Notice>}
      <div className="row justify-end"><button className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy} onClick={confirm}>{busy ? "Working…" : "Confirm"}</button></div>
    </div>}
  </Modal>;
}

export default function Registry({ devicePage = false }) {
  const [params] = useSearchParams();
  const entity = devicePage ? "devices" : params.get("view") === "tanks" ? "tanks" : "villages";
  return <RegistryView key={entity + "|" + (params.get("tank") || "")} entity={entity} initialTank={params.get("tank") || ""} />;
}

function RegistryView({ entity, initialTank }) {
  const { overview, base, refresh, admin } = useWorkspace();
  const [text, setText] = useState("");
  const [status, setStatus] = useState("");
  const [village, setVillage] = useState("");
  const [quality, setQuality] = useState("");
  const [tank, setTank] = useState(initialTank);
  const [mode, setMode] = useState("");
  const [region, setRegion] = useState("");
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState(null);
  const [receipt, setReceipt] = useState("");
  const deferred = useDeferredValue(text.trim());
  const data = overview.data;
  const filters = { q: deferred, status, page, limit: 12, villageId: village, tankId: tank, mode, district: region.trim() };
  const result = useQuery(quality ? null : "/" + entity + "?" + query(filters),
    { refreshMs: entity === "devices" ? 5000 : 0 });
  const list = quality ? (data?.tanks || []).filter((item) => item.status === quality && status !== "archived"
    && (!village || item.villageId === village) && [item.name, item.code].some((value) => value.toLowerCase().includes(deferred.toLowerCase()))) : null;
  const rows = list?.slice((page - 1) * 12, page * 12) || result.data?.items || [];
  const activeRows = new Map(data?.tanks.map((item) => [item._id, item]) || []);
  const show = (kind, record) => { setReceipt(""); setDialog({ kind, record }); };
  const close = () => setDialog(null);
  const saved = (closeNow) => {
    setReceipt("Registry updated.");
    result.reload();
    refresh();
    if (closeNow) close();
  };
  const change = (setter) => (event) => { setter(event.target.value); setPage(1); };
  const capability = entity === "devices" ? "IoT devices" : "Villages & tanks";
  const empty = "No " + entity + " match the current filters.";

  return <div className="stack">
    <PageTitle title={capability} subtitle={entity === "devices" ? "Manage registered monitoring devices and their tank assignments." : "Manage village infrastructure and preserve permanent tank identities."}
      actions={<button className="btn primary" onClick={() => show("edit", null)}><Plus size={17} />Add {labels[entity].toLowerCase()}</button>} />
    {entity !== "devices" && <nav className="tabs" aria-label="Registry views"><Link aria-current={entity === "villages" ? "page" : undefined} to={base + "/registry"}>Villages</Link><Link aria-current={entity === "tanks" ? "page" : undefined} to={base + "/registry?view=tanks"}>Water tanks</Link></nav>}
    {receipt && <Notice kind="ok">{receipt}</Notice>}
    <Panel title={entity === "devices" ? "Device registry" : entity === "tanks" ? "Water tank registry" : "Village registry"}>
      <div className="pad"><div className="filters">
        <SearchBox label={"Search " + entity} value={text} onChange={change(setText)} placeholder={"Search " + entity} />
        <Select label="Record status" value={status} onChange={change(setStatus)} options={choices(["active", entity === "devices" ? "disabled" : "archived"])} placeholder="All records" />
        {entity === "villages" && <Field label="District"><input className="control" value={region} onChange={change(setRegion)} placeholder="Exact district" /></Field>}
        {entity === "tanks" && <><Select label="Village" value={village} onChange={change(setVillage)} options={options(data?.villages || [])} placeholder="All villages" /><Select label="Water quality" value={quality} onChange={change(setQuality)} options={qualityChoices} placeholder="Any quality" /></>}
        {entity === "devices" && <><Select label="Tank" value={tank} onChange={change(setTank)} options={options(data?.tanks || [])} placeholder="All tanks" /><Select label="Monitoring mode" value={mode} onChange={change(setMode)} options={choices(["demo", "normal", "critical"])} placeholder="All modes" /></>}
      </div></div>
      <QueryState result={quality ? overview : result} empty={!(quality ? overview.loading : result.loading) && rows.length === 0 && empty}>
        {entity === "villages" && <DataTable label="Village registry" headers={["Code", "Village / location", "Gram Panchayat", "Active tanks", "Status", "Actions"]} minWidth={690}>
          {rows.map((row) => <tr key={row._id}><td>{row.code}</td><td><Link to={base + "/villages/" + row._id}>{row.name}</Link><small className="block">{row.district}, {row.state}</small></td><td>{row.gramPanchayat}</td>
            <td>{data ? data.tanks.filter((item) => item.villageId === row._id).length : "—"}</td><td><Badge status={row.status} />{row.demo && <small className="block mt-1">Demonstration</small>}</td>
            <td><div className="actions">{row.status === "active" && <><button className="btn" onClick={() => show("edit", row)}>Edit</button><button className="btn danger" onClick={() => show("archive", row)}>Archive</button></>}</div></td></tr>)}
        </DataTable>}
        {entity === "tanks" && <DataTable label="Water tank registry" headers={["Tank", "Village", "Water quality", "Device", "Last measured", "Actions"]} minWidth={780}>
          {rows.map((row) => { const current = activeRows.get(row._id); return <tr key={row._id}><td><Link to={base + "/tanks/" + row._id}>{row.code} · {row.name}</Link>{row.demo && <small className="block">Demonstration</small>}</td>
            <td>{villageName(data?.villages || [], row.villageId)}</td><td><Badge status={row.status === "archived" ? "archived" : current?.status} /></td><td>{current?.device?.deviceId || "—"}</td><td className="nowrap">{formatDate(current?.reading?.createdAt)}</td>
            <td><div className="actions">{row.status !== "archived" && <><button className="btn" onClick={() => show("edit", row)}>Edit</button><Link className="btn" to={base + "/qr?tank=" + row._id}>QR</Link><button className="btn danger" onClick={() => show("archive", row)}>Archive</button></>}</div></td></tr>; })}
        </DataTable>}
        {entity === "devices" && <DataTable label="Device registry" headers={["Device", "Tank", "Firmware", "Mode / intervals", "Last telemetry received", "Status", "Actions"]} minWidth={895}>
          {rows.map((row) => { const item = activeRows.get(row.tankId); return <tr key={row._id}><td><strong>{row.name}</strong><small className="block">{row.deviceId}{row.demo ? " · Demo" : ""}</small></td>
            <td>{item ? <Link to={base + "/tanks/" + item._id}>{item.code}</Link> : "—"}</td><td>{row.firmwareVersion || "—"}</td><td>{row.mode}<small className="block">{row.samplingIntervalSec}s sample · {row.reportingIntervalSec}s report</small></td><td className="nowrap">{telemetryTime(row.lastTelemetryAt)}</td><td><Badge status={row.connectionStatus ?? row.monitoringStatus} /></td>
            <td><div className="actions">{row.status === "active" && <><button className="btn" onClick={() => show("edit", row)}>Edit / assign</button><button className="btn" onClick={() => show("rotate-credential", row)}>Rotate credential</button><button className="btn danger" onClick={() => show("disable", row)}>Disable</button>{admin && row.demo && row.allowedOrigin === "wokwi" && row.tankId && <button className="btn" onClick={() => show("wokwi", row)}>Pair Wokwi</button>}</>}</div></td></tr>; })}
        </DataTable>}
      </QueryState>
      <Pager page={page} pages={list ? Math.ceil(list.length / 12) : result.data?.pages || 1} total={list ? list.length : result.data?.total} onPage={setPage} />
    </Panel>
    {dialog?.kind === "edit" && <RegistryEditor entity={entity} record={dialog.record} defaults={entity === "devices" ? { tankId: initialTank } : undefined} data={data} onClose={close} onSaved={saved} />}
    {dialog?.kind === "wokwi" && <WokwiPairing device={dialog.record} onClose={close} onComplete={setReceipt} />}
    {dialog && !["edit", "wokwi"].includes(dialog.kind) && <ConfirmAction action={dialog.kind} record={dialog.record} entity={entity} onClose={close} onSaved={saved} />}
  </div>;
}

function WokwiPairing({ device, onClose, onComplete }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function request(action) {
    setError("");
    setBusy(true);
    try {
      await staffApi.post(`/wokwi/devices/${device._id}/${action}`, action === "approve" ? { code } : {});
      onComplete(action === "approve" ? "Wokwi pairing approved. The simulation can now send readings." : "Wokwi session disconnected.");
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return <Modal title="Pair Wokwi device" onClose={onClose}>
    <form className="stack" onSubmit={(event) => { event.preventDefault(); request("approve"); }}>
      <p>Start Wokwi and enter its Serial Monitor pairing code for <strong>{device.name}</strong>. Approve only a simulation you started.</p>
      <Field label="Pairing code"><input className="control" autoComplete="off" value={code} maxLength={23} required onChange={(event) => setCode(event.target.value)} /></Field>
      {error && <Notice kind="error">{error}</Notice>}
      <div className="actions">
        <button className="btn primary" disabled={busy}>Approve pairing</button>
        <button type="button" className="btn" disabled={busy} onClick={() => request("disconnect")}>Disconnect Wokwi</button>
      </div>
    </form>
  </Modal>;
}

export function VillageDetail() {
  const { id } = useParams();
  const { overview, base, admin } = useWorkspace();
  const result = useQuery("/villages/" + id);
  const village = result.data;
  const tanks = overview.data?.tanks.filter((tank) => tank.villageId === id) || [];
  const operator = useQuery(admin && village?.operatorId ? "/admin/users?role=Operator&limit=100" : null);
  const assigned = operator.data?.items.find((item) => item.id === village?.operatorId)?.name;
  return <div className="stack"><Link className="textlink text-sm" to={admin ? base + "/registry" : base}>← Back to villages</Link>
    <QueryState result={result}>{village && <>
      <PageTitle title={village.name} eyebrow={village.code} subtitle={village.district + ", " + village.state} actions={<Badge status={village.status} />} />
      <Panel title="Village information"><div className="pad stack"><DetailList entries={[
        ["Block", village.block], ["Gram Panchayat", village.gramPanchayat], ["Active tanks", tanks.length],
        ["Population", village.population], ["Households", village.householdCount], ["Operator", assigned || (village.operatorId ? "Assigned" : null)],
        ["Coordinates", village.latitude != null && village.longitude != null ? village.latitude + ", " + village.longitude : null],
        ["Data designation", village.demo ? "Demonstration" : "Operational"],
      ]} /></div></Panel>
      <Panel title="Associated water tanks"><TankTable tanks={tanks} villages={overview.data?.villages || []} base={base} /></Panel>
    </>}</QueryState>
  </div>;
}
