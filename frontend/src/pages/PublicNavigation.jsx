import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Brand, SearchBox } from "../components/UI";
import { publicApi, query, useQuery } from "../lib/client";

export function PublicHeader({ children }) {
  return <header className="public-nav"><div className="wrap"><Brand />{children}</div></header>;
}
export function TankFinder({ labels = {}, showInitial = false }) {
  const [text, setText] = useState("");
  const [search, setSearch] = useState(showInitial ? "" : null);
  const found = useQuery(search == null ? null : "/public/tanks?" + query({ q: search, limit: 12 }), { client: publicApi });
  return <div className="lookup">
    <form className="filters" onSubmit={(event) => { event.preventDefault(); setSearch(text.trim()); }}>
      <SearchBox label={labels.search || "Village, tank name or tank code"} value={text} onChange={(event) => setText(event.target.value)} placeholder={labels.placeholder || "Village, tank name or AQ-001"} />
      <button className="btn primary" type="submit">{labels.submit || "Find tanks"}</button>
    </form>
    {search != null && <div className="panel mt-2" aria-live="polite">
      {found.loading ? <div className="state">{labels.loading || "Looking for tanks…"}</div>
        : found.error ? <div className="state" role="alert">{labels.error || "Tank search is unavailable."} <button className="textlink ml-2" onClick={found.reload}>{labels.retry || "Try again"}</button></div>
        : found.data?.items?.length ? <ul className="lookup-results">{found.data.items.map((tank) => <li key={tank.code}>
          <Link to={"/public/tank/" + encodeURIComponent(tank.code)}><span>{tank.name}<small className="block mt-1">{tank.villageName} · {tank.code}{tank.demo ? " · " + (labels.demo || "Demo") : ""}</small></span><ArrowRight size={17} /></Link>
        </li>)}</ul> : <div className="state">{labels.empty || "No registered tanks match your search."}</div>}
    </div>}
  </div>;
}
