import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { CitizenLayout, useCitizenLanguage } from "./PublicDashboardPage";
import { Field, Notice, Select } from "../components/UI";
import { publicApi, useQuery } from "../lib/client";

const categories = ["Unusual color", "Unusual smell", "Visible particles", "Supply issue", "Other"];

export default function PublicFeedbackPage() {
  const [params] = useSearchParams();
  const code = params.get("tank");
  const device = params.get("device");
  const language = useCitizenLanguage();
  const { t } = language;
  const endpoint = code ? "/public/tanks/" + encodeURIComponent(code) : device ? "/public/devices/" + encodeURIComponent(device) : null;
  const tank = useQuery(endpoint, { client: publicApi });
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState("");
  const [busy, setBusy] = useState(false);
  const tankCode = tank.data?.code;
  const back = tankCode ? "/public/tank/" + encodeURIComponent(tankCode) : "/public";
  async function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if (Object.values(values).some((value) => !value.trim())) return setError("required");
    setBusy(true);
    setError("");
    try {
      const response = await publicApi.post(tankCode ? "/public/tanks/" + encodeURIComponent(tankCode) + "/feedback" : "/feedback", values);
      setReceipt(response.data.id);
    } catch (failure) {
      setError(failure.response?.status === 429 ? "limited" : "reportError");
    } finally { setBusy(false); }
  }
  return <CitizenLayout language={language}>
    <Link className="ac-back" to={back}><ArrowLeft size={17} aria-hidden="true" />{tankCode || t.back}</Link>
    <section className="ac-form-card ac-surface"><div><h1>{t.report}</h1><p>{tankCode ? tank.data.name + " · " + tankCode : t.reportIntro}</p></div>
      {receipt ? <Notice kind="ok">{t.received} {t.reference} <strong>{receipt}</strong></Notice>
        : tank.loading ? <p role="status">{t.loading}</p>
          : tank.error ? <Notice kind="error">{tank.error.response?.status === 410 ? t.archived : [400, 404].includes(tank.error.response?.status) ? t.missing : t.error}</Notice>
            : <form className="stack" onSubmit={submit}>
              <Field label={t.name}><input className="control" name="name" required maxLength={100} autoComplete="name" /></Field>
              {!tankCode && <Field label={t.village}><input className="control" name="villageName" required maxLength={120} /></Field>}
              <Select label={t.issue} name="issueType" required placeholder={t.chooseIssue} options={categories.map((value, index) => ({ value, label: t.categories[index] }))} />
              <Field label={t.description}><textarea className="control" name="description" required maxLength={1500} /></Field>
              {error && <Notice kind="error">{t[error]}</Notice>}
              <button className="ac-button ac-primary" type="submit" disabled={busy}>{busy ? t.sending : t.send}</button>
            </form>}
    </section>
  </CitizenLayout>;
}
