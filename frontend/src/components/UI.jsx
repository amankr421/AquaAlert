import { useEffect, useId, useRef } from "react";
import { Link } from "react-router-dom";
import { Droplets, Search, X } from "lucide-react";
import { errorMessage } from "../lib/client";

export function Brand({ short = false }) {
  return <Link className="brand" to="/" aria-label="AquaAlert home"><span className="brandmark"><Droplets size={20} strokeWidth={2.3} /></span>{!short && <span className="side-label">AquaAlert</span>}</Link>;
}

export function PageTitle({ title, subtitle, actions, eyebrow }) {
  return <div className="between page-title"><div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>{actions && <div className="row">{actions}</div>}</div>;
}

export function Field({ label, children, wide = false }) {
  return <label className={"field" + (wide ? " wide" : "")}>{label}{children}</label>;
}

export function Select({ label, options, placeholder, wide, ...props }) {
  const id = useId();
  return <div className={"field" + (wide ? " wide" : "")}><label htmlFor={id}>{label}</label><select className="control" {...props} id={id}>
    {placeholder != null && <option value="">{placeholder}</option>}
    {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
  </select></div>;
}

export function SearchBox({ label, value, onChange, placeholder }) {
  return <label className="search"><Search size={17} aria-hidden="true" /><span className="sr-only">{label}</span>
    <input className="control" type="search" value={value} onChange={onChange} placeholder={placeholder} />
  </label>;
}

export const options = (items, name = "name", value = "_id") => items.map((item) => ({ value: item[value], label: item[name] }));
export const choices = (items) => items.map((value) => ({ value, label: value }));
export const formatDate = (value, locale = "en-IN") => value
  ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "—";
export const labelOrigin = (source) => ({ software: "Software simulation", simulator: "Software simulation", wokwi: "Wokwi simulation", physical: "Physical device", device: "Device (legacy)" })[source] || source || "Unknown";

const statusLabels = {
  normal: ["Normal readings", "good"], attention: ["Attention required", "warn"], critical: ["Critical", "bad"],
  stale: ["Data outdated", "warn"], unavailable: ["Unavailable", ""], online: ["Online", "good"],
  offline: ["Offline", ""], awaiting: ["Awaiting first reading", ""], maintenance: ["Maintenance", "info"],
  active: ["Active", "good"], archived: ["Archived", ""], disabled: ["Disabled", ""],
  Open: ["Open", "warn"], Acknowledged: ["Acknowledged", "info"], Assigned: ["Assigned", "info"],
  Good: ["Normal readings", "good"], Moderate: ["Moderate", "warn"], Poor: ["Poor", "bad"],
};

export function Badge({ status, label, tone }) {
  const [name, shade] = statusLabels[status] || [status || "Unavailable", ""];
  return <span className={"badge " + (tone ?? shade)}><span className="status-dot" aria-hidden="true" />{label || name}</span>;
}

export function Panel({ title, action, children, className = "" }) {
  return <section className={"panel " + className}>{title && <div className="between panel-title"><h2>{title}</h2>{action}</div>}{children}</section>;
}

export function Notice({ children, kind = "" }) {
  return <div className={"notice " + kind} role={kind === "error" ? "alert" : "status"}>{children}</div>;
}

export function QueryState({ result, children, empty }) {
  if (result.loading) return <div className="state" role="status">Loading…</div>;
  if (result.error) return <div className="state"><Notice kind="error">{errorMessage(result.error)}</Notice><button className="btn mt-3" onClick={result.reload}>Try again</button></div>;
  if (empty) return <div className="state">{empty}</div>;
  return children;
}

export function DataTable({ label, headers, children, minWidth }) {
  return <div className="table-wrap" tabIndex={0} role="region" aria-label={label}><table className="data" style={minWidth ? { minWidth } : undefined}>
    <thead><tr>{headers.map((header) => <th key={header} scope="col">{header}</th>)}</tr></thead><tbody>{children}</tbody>
  </table></div>;
}

export function Pager({ page, pages, total, onPage }) {
  if (!total) return null;
  return <div className="between pager"><span className="hint">{total} records · Page {page} of {pages || 1}</span><div className="row"><button className="btn" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</button><button className="btn" disabled={page >= pages} onClick={() => onPage(page + 1)}>Next</button></div></div>;
}

export function DetailList({ entries }) {
  return <dl className="details">{entries.map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value === "" || value == null ? "—" : value}</dd></div>)}</dl>;
}

export function Modal({ title, onClose, children }) {
  const element = useRef(null);
  const heading = useId();
  useEffect(() => {
    const dialog = element.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={element} className="modal" aria-labelledby={heading} onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <header className="between panel-title"><h2 id={heading}>{title}</h2><button className="btn iconbtn" onClick={onClose} aria-label="Close dialog"><X size={17} /></button></header>
    <div className="pad">{children}</div>
  </dialog>;
}
