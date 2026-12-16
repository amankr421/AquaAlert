import { useEffect, useLayoutEffect, useState } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import {
  AlertTriangle, ArrowLeft, CircleCheck, Clock3, Droplets,
  FlaskConical, Info, MapPin, MessageCircle, Wrench,
} from "lucide-react";
import { Brand } from "../components/UI";
import { TankFinder } from "./PublicNavigation";
import { citizenCopy, citizenLocale, citizenStatus } from "./citizenPresentation";
import { PARAMS } from "../lib";
import { publicApi, useQuery } from "../lib/client";
import "./citizen.css";

const statusIcons = { normal: CircleCheck, attention: AlertTriangle, critical: AlertTriangle, unavailable: Clock3, maintenance: Wrench };

export function useCitizenLanguage() {
  const [lang, setLang] = useState(() => {
    try {
      return localStorage.getItem("aquaalert-language") === "en" ? "en" : "hi";
    } catch {
      return "hi";
    }
  });
  function select(value) {
    try {
      localStorage.setItem("aquaalert-language", value);
    } catch {
      // The selected language still applies when storage is unavailable.
    }
    setLang(value);
  }
  return { lang, t: citizenCopy[lang], select };
}

export function CitizenLayout({ language, children }) {
  const { pathname, search } = useLocation();
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname, search]);

  return <div className="aqua-citizen" lang={language.lang}>
    <header className="ac-header"><div>
      <Brand />
      <div className="ac-language" role="group" aria-label={language.t.language}>
        <button type="button" lang="hi" aria-pressed={language.lang === "hi"} onClick={() => language.select("hi")}>हिन्दी</button>
        <button type="button" lang="en" aria-pressed={language.lang === "en"} onClick={() => language.select("en")}>English</button>
      </div>
    </div></header>
    <main className="ac-main">{children}</main>
  </div>;
}

function MeasurementTime({ value, language, current }) {
  const { t, lang } = language;
  const [now, setNow] = useState(Date.now);
  const timestamp = value ? new Date(value) : null;
  const valid = timestamp && Number.isFinite(+timestamp);

  useEffect(() => {
    if (!valid) return;
    const tick = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(tick);
  }, [valid]);

  if (!valid) return <p className="ac-time"><Clock3 size={17} aria-hidden="true" /><span>{t.noMeasurement}</span></p>;

  const seconds = Math.max(0, Math.floor((now - +timestamp) / 1000));
  const [unit, count] = seconds >= 86400 ? ["day", Math.floor(seconds / 86400)]
    : seconds >= 3600 ? ["hour", Math.floor(seconds / 3600)] : ["minute", Math.floor(seconds / 60)];
  const locale = citizenLocale(lang);
  const relative = count ? new Intl.RelativeTimeFormat(locale, { numeric: "always" }).format(-count, unit) : null;
  const caption = relative ? (current ? t.updated(relative) : t.lastChecked(relative)) : (current ? t.justNow : t.lastJustNow);
  return <p className="ac-time">
    <Clock3 size={17} aria-hidden="true" />
    <time dateTime={timestamp.toISOString()}><strong>{caption}</strong><span>{new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(timestamp)}</span></time>
  </p>;
}

function ReadingDetails({ tank, language, current }) {
  const { t, lang } = language;
  const number = new Intl.NumberFormat(citizenLocale(lang), { maximumFractionDigits: 4 });
  const recordedCondition = t.recordedConditions[tank.latestReading.prediction];
  return <section className="ac-readings ac-surface" aria-labelledby="ac-reading-title">
    <h2 id="ac-reading-title"><Droplets size={21} aria-hidden="true" />{current ? t.measurements : t.lastMeasurementsTitle}</h2>
    {!current && <div className="ac-old-readings">
      {recordedCondition && <p><strong>{t.lastCondition(recordedCondition)}</strong></p>}
      <p>{t.lastMeasurements}</p>
    </div>}
    <dl>{PARAMS.map(({ key, unit }, index) => {
      const [name, description] = t.parameters[index];
      const value = tank.latestReading[key];
      const direction = tank.parameters?.[key]?.direction;
      return <div key={key}>
        <dt><strong>{name}</strong><small>{description}</small></dt>
        <dd><strong>{typeof value === "number" ? number.format(value) : "—"} {unit && <small>{unit}</small>}</strong>
          {direction && <small className="ac-reading-label">{t[direction]}</small>}
        </dd>
      </div>;
    })}</dl>
  </section>;
}

function WaterPublicView({ tank, language }) {
  const { lang, t } = language;
  const status = citizenStatus(tank);
  const current = status !== "unavailable";
  const [heading, description, action] = t.status[status];
  const Icon = statusIcons[status];
  const maintenance = t.maintenance[tank.maintenanceStatus];
  const defaultDemoAdvisory = tank.advisory === citizenCopy.en.demoAdvisory;
  const advisoryHi = tank.advisoryHi || (defaultDemoAdvisory ? citizenCopy.hi.demoAdvisory : "");
  const advisoryLang = lang === "hi" ? (advisoryHi ? "hi" : "en") : (tank.advisory ? "en" : "hi");
  const advisory = advisoryLang === "hi" ? advisoryHi : tank.advisory;
  const origin = tank.readingOrigin === "simulated" ? t[tank.readingSource] || t.simulated
    : tank.readingOrigin === "unknown" ? t.unknown : null;
  const demonstration = tank.demo || tank.readingOrigin === "simulated";
  const place = [tank.villageName, tank.district, tank.state].filter(Boolean).join(" · ");

  return <>
    <section className="ac-identity">
      <p><MapPin size={17} aria-hidden="true" />{place}</p>
      <h1>{tank.name}</h1>
      <div className="ac-tags">
        <span>{t.tankCode} <bdi>{tank.code}</bdi></span>
        {tank.demo && <span className="ac-demo-tag">{t.demo}</span>}
        {origin && <span className="ac-demo-tag">{origin}</span>}
      </div>
    </section>

    <section className={`ac-status ac-status--${status}`} aria-labelledby="ac-water-status">
      <div className="ac-status-head">
        <div className="ac-status-icon"><Icon size={31} aria-hidden="true" /></div>
        <div aria-live="polite"><h2 id="ac-water-status">{heading}</h2><p>{description}</p></div>
      </div>
      <p className="ac-action">
        {demonstration && <strong>{t.demoGuidance}</strong>}
        <span>{action}</span>
      </p>
      <div className="ac-status-footer">
        <MeasurementTime value={tank.latestReading?.measuredAt ?? tank.latestReading?.createdAt} language={language} current={current} />
      </div>
    </section>

    {tank.latestReading && <ReadingDetails tank={tank} language={language} current={current} />}
    <div className="ac-report-row"><Link className="ac-button ac-primary" to={"/public/feedback?tank=" + encodeURIComponent(tank.code)}>
      <MessageCircle size={21} aria-hidden="true" />{t.report}
    </Link></div>

    {maintenance && <section className="ac-update" aria-labelledby="ac-maintenance-title">
      <Wrench size={22} aria-hidden="true" />
      <div><p className="ac-overline">{t.maintenanceLabel}</p>
        {status !== "maintenance" ? <h2 id="ac-maintenance-title">{maintenance[0]}</h2>
          : <h2 className="sr-only" id="ac-maintenance-title">{t.maintenanceLabel}</h2>}
        <p>{maintenance[1]}</p>
      </div>
    </section>}
    {advisory && <section className="ac-advisory ac-surface">
      <Info size={22} aria-hidden="true" />
      <div><h2>{lang === "hi" && advisoryLang === "en" ? t.advisoryEnglish : t.advisory}</h2><p lang={advisoryLang}>{advisory}</p></div>
    </section>}
    <p className="ac-safety"><FlaskConical size={21} aria-hidden="true" />{t.disclaimer}</p>
    <Link className="ac-back" to="/public"><ArrowLeft size={17} aria-hidden="true" />{t.back}</Link>
  </>;
}

export default function PublicDashboardPage() {
  const language = useCitizenLanguage();
  const { t } = language;
  const { code } = useParams();
  const [params] = useSearchParams();
  const device = params.get("device");
  const endpoint = code ? "/public/tanks/" + encodeURIComponent(code) : device ? "/public/devices/" + encodeURIComponent(device) : null;
  const result = useQuery(endpoint, { client: publicApi, refreshMs: import.meta.env.VITE_LIVE_TRANSPORT === "poll" ? 30000 : 15000 });
  const errorCode = result.error?.response?.status;
  const missing = [400, 404].includes(errorCode);
  const archived = errorCode === 410;

  return <CitizenLayout language={language}>
    {!endpoint ? <section className="ac-directory ac-surface">
      <MapPin size={30} aria-hidden="true" /><h1>{t.directory}</h1><p>{t.intro}</p><TankFinder labels={t} showInitial />
    </section> : <>
      {result.loading && <div className="ac-surface ac-message" role="status">{t.loading}</div>}
      {result.error && <>
        <div className="ac-surface ac-message" role="alert"><h1>{missing ? t.missing : archived ? t.archived : t.error}</h1>
          {!missing && !archived && <button type="button" className="ac-button ac-primary" onClick={result.reload}>{t.retry}</button>}
        </div>
        <Link className="ac-back" to="/public"><ArrowLeft size={17} aria-hidden="true" />{t.back}</Link>
      </>}
      {result.data && <WaterPublicView key={result.data.code} tank={result.data} language={language} />}
    </>}
  </CitizenLayout>;
}
