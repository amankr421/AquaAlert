import { useDeferredValue, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Download, FileChartColumn, Gauge, TriangleAlert } from "lucide-react";
import { Link } from "react-router-dom";
import { useWorkspace } from "../App";
import { Badge, DataTable, Field, Notice, PageTitle, Pager, Panel, QueryState, SearchBox, Select, formatDate, labelOrigin, options } from "../components/UI";
import { PARAMS } from "../lib";
import { downloadCSV, errorMessage, query, useQuery } from "../lib/client";

const dateFilter = (day, end = false) => day ? new Date(day + (end ? "T23:59:59.999" : "T00:00:00")).toISOString() : "";

export default function DataViews({ analytics = false }) {
  const { base, overview } = useWorkspace();
  const [village, setVillage] = useState("");
  const [tank, setTank] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [parameterKey, setParameter] = useState("ph");
  const [feedback, setFeedback] = useState("");
  const [exporting, setExporting] = useState(false);
  const term = useDeferredValue(search.trim());
  const data = overview.data;
  const tanks = (data?.tanks || []).filter((item) => !village || item.villageId === village);
  const invalidRange = Boolean(start && end && start > end);
  const filters = { villageId: village, tankId: tank, from: dateFilter(start), to: dateFilter(end, true), prediction: status, q: term };
  const result = useQuery(invalidRange ? null : (analytics ? "/reports?" + query(filters) : "/readings?" + query({ ...filters, page, limit: 15 })));
  const change = (setter) => (event) => { setter(event.target.value); setPage(1); setFeedback(""); };
  const parameter = PARAMS.find((item) => item.key === parameterKey);
  const readings = result.data?.items || [];
  const trend = result.data?.trend || [];

  async function exportReadings() {
    setExporting(true);
    setFeedback("");
    try { await downloadCSV(filters); }
    catch (error) { setFeedback(errorMessage(error)); }
    finally { setExporting(false); }
  }

  return <div className="stack">
    <PageTitle title={analytics ? "Analytics & reports" : "Reading history"} subtitle={analytics ? "Review stored readings and incidents by date and location." : "Browse sensor measurements and the operational decision recorded at intake."}
      actions={<button className="btn primary" disabled={invalidRange || exporting} onClick={exportReadings}><Download size={16} />{exporting ? "Exporting…" : "Export CSV"}</button>} />
    {feedback && <Notice kind="error">{feedback}</Notice>}
    <Panel className="pad"><div className="filters">
      <Select label="Village" value={village} onChange={(event) => { change(setVillage)(event); setTank(""); }} options={options(data?.villages || [])} placeholder="All villages" />
      <Select label="Tank" value={tank} onChange={change(setTank)} options={tanks.map((item) => ({ value: item._id, label: item.code + " · " + item.name }))} placeholder="All tanks" />
      <Field label="From"><input className="control" type="date" value={start} onChange={change(setStart)} /></Field>
      <Field label="To"><input className="control" type="date" value={end} onChange={change(setEnd)} /></Field>
      {!analytics && <>
        <Select label="Stored status" value={status} onChange={change(setStatus)} placeholder="All readings" options={[{ value: "Good", label: "Normal" }, { value: "Moderate", label: "Attention" }, { value: "Poor", label: "Critical" }]} />
        <SearchBox label="Search device ID" value={search} onChange={change(setSearch)} placeholder="Search device ID" />
      </>}
    </div></Panel>
    {invalidRange ? <Notice kind="error">Choose an end date on or after the start date.</Notice> : analytics ? <QueryState result={result}>{result.data && <>
      <div className="stat-grid">{[[FileChartColumn, result.data.Good + result.data.Moderate + result.data.Poor, "Total readings"], [Gauge, result.data.Good, "Normal readings"], [TriangleAlert, result.data.Moderate + result.data.Poor, "Abnormal readings"], [TriangleAlert, result.data.incidents, "Incidents"]].map(([Icon, count, label]) => <div className="panel stat" key={label}><Icon size={17} /><strong>{count}</strong><span>{label}</span></div>)}</div>
      <Panel title="Parameter trend" action={<Select label="Parameter" value={parameterKey} onChange={(event) => setParameter(event.target.value)} options={options(PARAMS, "label", "key")} />}>
        {trend.length ? <div className="pad"><p className="chart-label">{parameter.label} {parameter.unit && "(" + parameter.unit + ")"} · latest {trend.length} readings in the selected range</p>
          <div className="spark mt-2" role="img" aria-label={parameter.label + " trend across the selected readings"}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend.map((entry) => ({ ...entry, measured: formatDate(entry.createdAt) }))}>
                <CartesianGrid stroke="#e1eaf0" strokeDasharray="4 4" /><XAxis dataKey="measured" tick={{ fontSize: 10 }} minTickGap={40} /><YAxis width={45} tick={{ fontSize: 10 }} />
                <Tooltip /><Line type="linear" dataKey={parameter.key} name={parameter.label + (parameter.unit ? " (" + parameter.unit + ")" : "")} stroke="#1768b7" strokeWidth={2} isAnimationActive={false} dot={trend.length < 10} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div> : <div className="state">No readings in the selected range.</div>}
      </Panel>
    </>}</QueryState> : <Panel title="Stored readings" action={<span className="hint">{result.data?.total ?? "—"} matching readings</span>}>
      <QueryState result={result} empty={!readings.length && "No readings match your filters."}>
        <DataTable label="Historical readings" headers={["Measured", "Tank", "Device", ...PARAMS.map((item) => item.label), "ML prediction", "Final status", "Origin"]} minWidth={1280}>
          {readings.map((reading) => {
            const assignedTank = data?.tanks.find((item) => item._id === reading.tankId);
            return <tr key={reading._id}><td className="nowrap">{formatDate(reading.createdAt)}</td>
              <td>{assignedTank ? <Link to={base + "/tanks/" + assignedTank._id}>{assignedTank.code}</Link> : reading.tankId ? "Archived tank" : "Unlinked legacy reading"}</td><td>{reading.device_id}</td>
              {PARAMS.map((item) => <td className="nowrap" key={item.key}>{reading[item.key]} {item.unit}</td>)}
              <td>{reading.modelPrediction || (reading.source === "ml" ? reading.prediction : "—")}</td><td><Badge status={reading.prediction} /></td><td>{labelOrigin(reading.origin)}</td></tr>;
          })}
        </DataTable>
      </QueryState>
      <Pager page={page} pages={result.data?.pages || 1} total={result.data?.total} onPage={setPage} />
    </Panel>}
  </div>;
}
