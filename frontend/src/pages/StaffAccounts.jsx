import { useDeferredValue, useState } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";
import { useWorkspace } from "../App";
import { Badge, DataTable, Field, Modal, Notice, PageTitle, Pager, Panel, QueryState, SearchBox, Select, choices } from "../components/UI";
import { errorMessage, query, staffApi, useQuery } from "../lib/client";

const roles = choices(["Operator", "Worker"]);

export default function StaffAccounts() {
  const { overview } = useWorkspace();
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState(null);
  const [receipt, setReceipt] = useState("");
  const term = useDeferredValue(search.trim());
  const result = useQuery("/admin/users?" + query({ staff: true, role, q: term, page, limit: 15 }));
  const villages = overview.data?.villages || [];
  function open(action, person = null) {
    setReceipt("");
    setDialog({ action, person });
  }
  function saved(message) {
    setDialog(null);
    setReceipt(message);
    result.reload();
  }
  return <div className="stack">
    <PageTitle title="Staff accounts" subtitle="Manage Operator and Worker access and see assigned villages."
      actions={<button className="btn primary" onClick={() => open("create")}><Plus size={17} />Add staff account</button>} />
    {receipt && <Notice kind="ok">{receipt}</Notice>}
    <Panel title="Operator and Worker accounts">
      <div className="pad filters">
        <SearchBox label="Search staff" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search name or email" />
        <Select label="Role filter" value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }} placeholder="All roles" options={roles} />
      </div>
      <QueryState result={result} empty={result.data?.items.length === 0 && "No staff accounts match this view."}>
        <DataTable label="Staff accounts" headers={["Name / email", "Role", "Assigned villages", "Status", "Actions"]} minWidth={730}>
          {result.data?.items.map((person) => {
            const assigned = person.role === "Operator" ? villages.filter((village) => village.operatorId === person.id) : [];
            return <tr key={person.id}>
              <td><strong>{person.name}</strong><small className="block break-all">{person.email}</small>{person.demo && <small>Demonstration account</small>}</td>
              <td>{person.role}</td>
              <td>{person.role === "Operator" ? assigned.length ? assigned.map(({ _id, name }) =>
                <div key={_id}><Link to={"/admin/villages/" + _id}>{name}</Link></div>) : <Link to="/admin/registry">Assign in village registry</Link> : "—"}</td>
              <td><Badge tone={person.active ? "good" : ""} label={person.active ? "Active" : "Inactive"} /></td>
              <td><div className="actions">
                <button className="btn" onClick={() => open("edit", person)}>Edit</button>
                <button className="btn" onClick={() => open("reset", person)}>Reset password</button>
                <button className={"btn" + (person.active ? " danger" : "")} onClick={() => open("active", person)}>{person.active ? "Deactivate" : "Reactivate"}</button>
              </div></td>
            </tr>;
          })}
        </DataTable>
      </QueryState>
      <Pager page={page} pages={result.data?.pages || 1} total={result.data?.total} onPage={setPage} />
    </Panel>
    {dialog && <AccountEditor {...dialog} onClose={() => setDialog(null)} onSaved={saved} />}
  </div>;
}

function AccountEditor({ action, person, onClose, onSaved }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const creating = action === "create";
  const editing = action === "edit";
  const changingPassword = action === "reset" || creating;
  const label = { create: "Add staff account", edit: "Edit staff account", reset: "Reset password",
    active: person?.active ? "Deactivate account" : "Reactivate account" }[action];
  async function save(event) {
    event.preventDefault();
    setError("");
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if (changingPassword && values.password !== values.confirm) {
      setError("The passwords must match.");
      return;
    }
    delete values.confirm;
    setBusy(true);
    try {
      const path = "/admin/users" + (person ? "/" + person.id : "");
      if (creating) await staffApi.post(path, values);
      else if (action === "reset") await staffApi.post(path + "/reset-password", values);
      else await staffApi.patch(path, editing ? values : { active: !person.active });
      onSaved({ create: "Staff account created.", edit: "Staff account updated.", reset: "Password reset and previous sessions invalidated.",
        active: person?.active ? "Staff account deactivated." : "Staff account reactivated." }[action]);
    } catch (failure) { setError(errorMessage(failure)); }
    finally { setBusy(false); }
  }
  return <Modal title={label} onClose={onClose}><form className="stack" onSubmit={save}>
    {person && <p className="hint">{person.name} · {person.email}</p>}
    {(creating || editing) && <div className="formgrid">
      <Field label="Full name"><input className="control" name="name" required maxLength={100} defaultValue={person?.name || ""} /></Field>
      <Field label="Email"><input className="control" type="email" name="email" required maxLength={254} defaultValue={person?.email || ""} /></Field>
      <Select label="Staff role" name="role" required options={roles} defaultValue={person?.role || "Operator"} />
    </div>}
    {changingPassword && <div className="stack">
      <p className="hint">Use at least 12 characters and at most 72 bytes. Share the password securely with the account holder.</p>
      <Field label="New password"><input className="control" type="password" name="password" minLength={12} maxLength={72} autoComplete="new-password" required /></Field>
      <Field label="Confirm password"><input className="control" type="password" name="confirm" minLength={12} maxLength={72} autoComplete="new-password" required /></Field>
      {action === "reset" && <p className="hint">Existing sessions expire immediately after the reset.</p>}
    </div>}
    {action === "active" && <p>{person.active ? "Sign-in and existing sessions will end. Assignments and history are retained." : "This staff member will be able to sign in again."}</p>}
    {error && <Notice kind="error">{error}</Notice>}
    <div className="row justify-end"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy}>{busy ? "Saving…" : label}</button></div>
  </form></Modal>;
}
