import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Activity, AlertTriangle, ArrowRight, Bell, Building2, Droplet, Radio, RefreshCw } from "lucide-react";
import { useWorkspace } from "../App";
import { Badge, DataTable, DetailList, Notice, PageTitle, Panel, QueryState, SearchBox, Select, formatDate, labelOrigin, options } from "../components/UI";
import { PARAMS } from "../lib";
import { useQuery } from "../lib/client";

export const qualityChoices = [
  ["normal", "Normal readings"], ["attention", "Attention required"], ["critical", "Critical"],
  ["stale", "Data outdated"], ["unavailable", "Unavailable"],
].map(([value, label]) => ({ value, label }));
export const villageName = (villages, id) => villages.find((village) => village._id === id)?.name || "—";
export const tankLink = (base, tank) => base + "/tanks/" + tank._id;
export const telemetryTime = (value) => value ? new Date(value).toLocaleString(undefined, {
  dateStyle: "medium", timeStyle: "medium",
}) : "—";
export const maintenanceLabels = {
  abnormality_detected: "Monitoring abnormality detected", investigation_pending: "Investigation pending",
  maintenance_in_progress: "Maintenance in progress", verification_pending: "Verification pending",
  condition_resolved: "Monitoring condition resolved",
};
export const decisionLabel = (reading) => ({
  model: "Random Forest", fallback: "Rule-based fallback", threshold_override: "Operational threshold override",
})[reading.decisionSource] || (reading.source === "ml" ? "Model (legacy)" : "Rules (legacy)");

export function useTankFilter(data) {
  const [term, setTerm] = useState("");
  const [village, setVillage] = useState("");
  const [status, setStatus] = useState("");
  const { tanks = [], villages = [] } = data || {};
  const visible = tanks.filter((tank) => (!village || tank.villageId === village) && (!status || tank.status === status)
    && [tank.code, tank.name, villageName(villages, tank.villageId)].some((value) => value.toLowerCase().includes(term.trim().toLowerCase())));
  return { term, setTerm, village, setVillage, status, setStatus, villages, visible };
}

export function TankFilters({ filter, search = true }) {
  return <div className="filters">
    {search && <SearchBox label="Search water tanks" value={filter.term} onChange={(event) => filter.setTerm(event.target.value)} placeholder="Search tank or village" />}
    <Select label="Village" value={filter.village} onChange={(event) => filter.setVillage(event.target.value)} options={options(filter.villages)} placeholder="All villages" />
    <Select label="Water quality" value={filter.status} onChange={(event) => filter.setStatus(event.target.value)} options={qualityChoices} placeholder="All statuses" />
  </div>;
}

export function TankTable({ tanks, villages, base, compact = false }) {
  if (!tanks.length) return <div className="state">No tanks match the current filters.</div>;
  return <DataTable label="Water tank status" headers={["Tank code", "Tank name", "Village", "Water quality", "Device", "Last measured", "Action"]} minWidth={compact ? 690 : 780}>
    {tanks.map((tank) => <tr key={tank._id}>
      <td className="nowrap"><strong>{tank.code}</strong></td><td>{tank.name}{tank.demo && <small className="block mt-1">Demonstration</small>}{tank.reading && <small className="block">{labelOrigin(tank.reading.origin)}</small>}</td>
      <td>{villageName(villages, tank.villageId)}</td><td><Badge status={tank.status} /></td><td><Badge status={tank.device?.connectionStatus ?? tank.monitoringStatus} />
        {tank.device?.lastTelemetryAt && <small className="block mt-1 nowrap">Last received {telemetryTime(tank.device.lastTelemetryAt)}</small>}</td>
      <td className="nowrap">{formatDate(tank.reading?.measuredAt ?? tank.reading?.createdAt)}</td><td><Link className="inline-flex items-center gap-1 whitespace-nowrap" aria-label={"View " + tank.code} to={tankLink(base, tank)}>View <ArrowRight size={13} /></Link></td>
    </tr>)}
  </DataTable>;
}

export default function Dashboard() {
  const { overview, base, admin, connection } = useWorkspace();
  const filter = useTankFilter(overview.data);
  const [selection, setSelection] = useState("");
  const tank = filter.visible.find((item) => item._id === selection) || filter.visible[0];
  const data = overview.data;
  const warning = data?.tanks.filter((tank) => tank.status === "attention").length;
  const critical = data?.tanks.filter((tank) => tank.status === "critical").length;
  const summaries = data ? [
    [Building2, data.villages.length, admin ? "Registered villages" : "Assigned villages"],
    [Droplet, data.tanks.length, "Registered tanks"],
    [Activity, data.tanks.filter((tank) => tank.status === "normal").length, "Normal readings"],
    [AlertTriangle, null, "Tank severity"],
    [Radio, data.tanks.filter((tank) => tank.monitoringStatus === "offline").length, "Offline devices"],
    [Bell, data.incidents, "Active incidents"],
  ] : [];
  return <div className="stack">
    <PageTitle title={admin ? "Water monitoring overview" : "My village overview"}
      subtitle="Review registered tanks, current readings and alerts." actions={<><Badge tone={connection === "Connected" ? "good" : "warn"} label={connection === "Connected" ? "Live updates" : connection} /><button className="btn" onClick={overview.reload}><RefreshCw size={15} />Refresh</button></>} />
    <QueryState result={overview}>
      {data && <>
        <div className="stat-grid">{summaries.map(([Icon, count, label]) => <div className="panel stat" key={label}><Icon size={17} />
          {count === null ? <div className="stat-counts"><div><strong>{warning}</strong><span>Warning tanks</span></div><div><strong>{critical}</strong><span>Critical tanks</span></div></div>
            : <><strong>{count}</strong><span>{label}</span></>}
        </div>)}</div>
        <div className="overview-grid">
          <Panel title="Water tank status" action={<span className="hint">{filter.visible.length} tanks</span>}>
            <div className="pad"><TankFilters filter={filter} /></div>
            <TankTable tanks={filter.visible} villages={filter.villages} base={base} compact />
          </Panel>
          <Panel title="Recent alerts" action={<Link className="textlink text-xs" to={base + "/alerts"}>View all</Link>}>
            {data.alerts.length ? <ul className="alert-list">{data.alerts.slice(0, 5).map((alert) => {
              const tank = data.tanks.find((item) => item._id === alert.tankId);
              return <li key={alert._id}><div className="between"><Badge status={alert.level === "Poor" ? "critical" : "attention"} /><small>{formatDate(alert.createdAt)}</small></div>
                <Link className="textlink text-sm" to={base + "/alerts/" + alert._id}>{tank?.name || "Unlinked reading"}</Link>
                <small>{tank ? villageName(data.villages, tank.villageId) : "Legacy monitoring record"}</small>
                <p className="hint">{alert.issues?.[0] || alert.message}</p>
              </li>;
            })}</ul> : <div className="state">No alerts have been recorded.</div>}
          </Panel>
        </div>
        {admin && tank && <Panel title="Latest sensor readings" action={<Badge status={tank.device?.connectionStatus ?? tank.monitoringStatus} />}>
          <div className="pad stack">
            <Select label="Water tank" value={tank._id} onChange={(event) => setSelection(event.target.value)}
              options={filter.visible.map((item) => ({ value: item._id, label: item.code + " · " + item.name }))} />
            <ReadingRecency tank={tank} />
            <Measurements reading={tank.reading} limits={data.limits} />
          </div>
        </Panel>}
      </>}
    </QueryState>
  </div>;
}

function ReadingRecency({ tank }) {
  const live = (tank.device?.connectionStatus ?? tank.monitoringStatus) === "online" && tank.freshness === "fresh";
  return <div className="row flex-wrap">
    <Badge tone={live ? "good" : "info"} label={tank.reading ? live ? "Live reading" : "Stored reading" : "No reading yet"} />
    <Badge status={tank.status} />
    <span className="hint">Last received {telemetryTime(tank.device?.lastTelemetryAt)}{tank.reading && " · " + labelOrigin(tank.reading.origin)}</span>
  </div>;
}

export function Measurements({ reading, limits, indicators }) {
  if (!reading) return <Panel><div className="state">No stored readings for this tank.</div></Panel>;
  return <div className="measure-grid">{PARAMS.map((parameter) => {
    const value = reading[parameter.key];
    const range = limits?.[parameter.key];
    const below = range?.min != null && value < range.min;
    const above = range?.max != null && value > range.max;
    const text = range ? [range.min == null ? null : "min " + range.min, range.max == null ? null : "max " + range.max].filter(Boolean).join(" · ") : "";
    const indicator = indicators?.[parameter.key];
    const direction = indicator?.direction || (below ? "low" : above ? "high" : null);
    const tone = indicator?.severity === "critical" ? "bad" : "warn";
    return <section className={"panel measure" + (direction ? " measure-abnormal " + tone : "")} key={parameter.key}><h3>{parameter.label}</h3>
      <strong>{value == null ? "—" : Number(value).toFixed(parameter.digits)} <small>{parameter.unit}</small></strong>
      {value == null ? <Badge label="Unavailable" /> : direction ? <Badge tone={tone} label={direction === "low" ? "Below threshold" : "Above threshold"} />
        : range ? <Badge tone="good" label="Within range" /> : <Badge label="Measured" tone="info" />}
      {range && <small>{text} {parameter.unit}</small>}
    </section>;
  })}</div>;
}

export function Assessment({ tank, limits }) {
  const reading = tank?.reading;
  if (!reading) return null;
  const violations = PARAMS.filter(({ key }) => {
    const range = limits?.[key];
    return range && ((range.min != null && reading[key] < range.min) || (range.max != null && reading[key] > range.max));
  });
  return <Panel title="Water quality assessment"><div className="pad stack">
    <DetailList entries={[
      ["Operational classification", <Badge status={reading.prediction} />], ["Decision source", decisionLabel(reading)],
      ["Random Forest prediction", reading.modelPrediction || (reading.source === "ml" ? reading.prediction : null)],
      ["Model version", reading.modelVersion], ["Origin", labelOrigin(reading.origin)], ["Measured", formatDate(reading.measuredAt ?? reading.createdAt)],
    ]} />
    {violations.length ? <Notice kind="error">{violations.map((parameter) => parameter.label).join(", ")} outside configured monitoring range.</Notice>
      : <p className="hint">No configured parameter threshold was crossed in this reading.</p>}
    <p className="hint">Sensor readings do not certify drinking-water safety.</p>
  </div></Panel>;
}

export function LiveMonitoring() {
  const { overview, base, connection } = useWorkspace();
  const [village, setVillage] = useState("");
  const [selection, setSelection] = useState("");
  const data = overview.data;
  const tanks = (data?.tanks || []).filter((tank) => !village || tank.villageId === village);
  const tank = tanks.find((item) => item._id === selection) || tanks[0];
  return <div className="stack">
    <PageTitle title="Live monitoring" subtitle="Follow the latest stored measurements and device reporting state." actions={<Badge tone={connection === "Connected" ? "good" : "warn"} label={connection} />} />
    <QueryState result={overview}>{data && <>
      <Panel className="pad"><div className="filters">
        <Select label="Village" value={village} onChange={(event) => { setVillage(event.target.value); setSelection(""); }} options={options(data.villages)} placeholder="All villages" />
        <Select label="Water tank" value={tank?._id || ""} onChange={(event) => setSelection(event.target.value)} options={options(tanks)} placeholder="Select a tank" />
        {tank && <Link className="btn" to={tankLink(base, tank)}>Open tank detail <ArrowRight size={16} /></Link>}
      </div></Panel>
      {tank ? <><Panel className="pad stack"><div className="between"><h2>{tank.name} · {tank.code}</h2><Badge status={tank.device?.connectionStatus ?? tank.monitoringStatus} /></div>
        <ReadingRecency tank={tank} />
      </Panel><Measurements reading={tank.reading} limits={data.limits} /><Assessment tank={tank} limits={data.limits} /></>
        : <Panel><div className="state">No registered tanks in this view.</div></Panel>}
    </>}</QueryState>
  </div>;
}

export function TankDetail() {
  const { id } = useParams();
  return <TankRecord key={id} id={id} />;
}

function TankRecord({ id }) {
  const { overview, base, admin } = useWorkspace();
  const result = useQuery("/tanks/" + id);
  const [tab, setTab] = useState("Overview");
  const data = overview.data;
  const tank = data?.tanks.find((item) => item._id === id);
  const village = data?.villages.find((item) => item._id === result.data?.villageId);
  const history = useQuery(result.data && tab === "History" ? "/readings?tankId=" + id + "&limit=20" : null);
  const incidents = useQuery(result.data && tab === "Incidents" ? "/alerts?tankId=" + id : null);
  return <div className="stack"><Link className="textlink text-sm" to={admin ? base + "/registry?view=tanks" : base}>← Back to tanks</Link>
    <QueryState result={result}>{result.data && <><PageTitle title={result.data.name} eyebrow={result.data.code}
      subtitle={[village?.name, village?.district].filter(Boolean).join(" · ")}
      actions={<><Link className="btn" to={"/public/tank/" + result.data.code}>Public tank page</Link>{admin && <Link className="btn primary" to={base + "/qr?tank=" + id}>View QR</Link>}</>} />
      <div className="row"><Badge status={tank?.status || result.data.status} /><Badge status={tank?.monitoringStatus} />{tank?.maintenanceStatus && <Badge tone="info" label={maintenanceLabels[tank.maintenanceStatus]} />}{result.data.demo && <Badge tone="info" label="Demonstration tank" />}<span className="hint">Last measured {formatDate(tank?.reading?.measuredAt ?? tank?.reading?.createdAt)}</span></div>
      <div className="tabs" role="tablist" aria-label="Tank detail sections">{["Overview", "History", "Device", "Incidents"].map((name) => <button key={name} type="button" role="tab" aria-selected={tab === name} onClick={() => setTab(name)}>{name}</button>)}</div>
      {tab === "Overview" && <><Measurements reading={tank?.reading} limits={data?.limits} /><Assessment tank={tank} limits={data?.limits} />
        <Panel title="Tank information"><div className="pad"><DetailList entries={[
          ["Capacity (litres)", result.data.capacityLitres], ["Connected households", result.data.connectedHouseholds],
          ["Coordinates", result.data.latitude != null && result.data.longitude != null ? result.data.latitude + ", " + result.data.longitude : null],
          ["Data freshness", <Badge status={tank?.freshness} label={tank?.freshness === "fresh" ? "Up to date" : undefined} />], ["Public advisory", result.data.advisory],
        ]} /></div></Panel></>}
      {tab === "History" && <Panel title="Recent measurements"><QueryState result={history} empty={history.data?.items.length === 0 && "No readings recorded."}>
        <DataTable label="Tank measurements" headers={["Measured", ...PARAMS.map((parameter) => parameter.label), "Status", "Origin"]} minWidth={730}>{history.data?.items.map((reading) => <tr key={reading._id}><td className="nowrap">{formatDate(reading.measuredAt ?? reading.createdAt)}</td>{PARAMS.map((parameter) => <td key={parameter.key}>{reading[parameter.key]} {parameter.unit}</td>)}<td><Badge status={reading.prediction} /></td><td>{labelOrigin(reading.origin)}</td></tr>)}</DataTable>
      </QueryState></Panel>}
      {tab === "Device" && <Panel title="Associated monitoring device" action={admin && <Link className="textlink text-sm" to={base + "/devices?tank=" + id}>Manage device</Link>}><div className="pad">
        {tank?.device ? <DetailList entries={[["Device ID", tank.device.deviceId], ["Name", tank.device.name], ["Firmware", tank.device.firmwareVersion], ["Mode", tank.device.mode], ["Reporting interval", tank.device.reportingIntervalSec + " s"], ["Last telemetry received", telemetryTime(tank.device.lastTelemetryAt)], ["Last authenticated contact", formatDate(tank.device.lastAuthenticatedCommunicationAt)]]} /> : <p className="hint">No active device assigned.</p>}
      </div></Panel>}
      {tab === "Incidents" && <Panel title="Tank incidents"><QueryState result={incidents} empty={incidents.data?.length === 0 && "No incidents recorded."}><ul className="alert-list">{incidents.data?.map((alert) => <li key={alert._id}><div className="between"><Link className="textlink" to={base + "/alerts/" + alert._id}>{alert.message}</Link><Badge status={alert.level} /></div><small>{formatDate(alert.createdAt)}</small></li>)}</ul></QueryState></Panel>}
    </>}</QueryState>
  </div>;
}
