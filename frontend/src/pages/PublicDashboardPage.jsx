import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, MessageCircle } from "lucide-react";
import { Badge, DetailList, Notice, formatDate } from "../components/UI";
import { PublicHeader, TankFinder } from "./Landing";
import { PARAMS } from "../lib";
import { publicApi, useQuery } from "../lib/client";

const translations = {
  en: {
    directory: "Find a village tank", intro: "Search for a registered tank to open its public monitoring page.",
    search: "Village, tank name or tank code", placeholder: "Village, tank name or AQ-001", submit: "Find tanks",
    loading: "Loading water information…", retry: "Try again", error: "Water information could not be loaded.", empty: "No matching tanks were found.",
    missing: "Water tank not found", archived: "This tank is no longer available", back: "All public tanks",
    demo: "Demonstration tank", updated: "Last measurement", freshness: "Data freshness", device: "Device status",
    fresh: "Up to date", stale: "Data outdated", unavailable: "Data unavailable", normal: "Normal sensor readings",
    attention: "Attention required", critical: "Critical abnormal readings", online: "Online", offline: "Offline",
    awaiting: "Awaiting first reading", maintenance: "Maintenance", disabled: "Disabled",
    maintenanceLabel: "Maintenance status", abnormality_detected: "Monitoring abnormality detected",
    investigation_pending: "Investigation pending", maintenance_in_progress: "Maintenance in progress",
    verification_pending: "Verification pending", condition_resolved: "Monitoring condition resolved",
    low: "Below threshold", high: "Above threshold",
    simulated: "Simulated readings", physical: "Physical sensor readings", unknown: "Reading source unverified",
    wokwi: "Wokwi simulation", software: "Software simulation",
    normalNote: "The latest readings do not indicate an abnormal condition.", attentionNote: "Some readings require staff review.",
    criticalNote: "The latest readings indicate an abnormal condition. Check the advisory or follow local instructions.",
    staleNote: "The last reading is old. The current condition is unknown.", unavailableNote: "A current measurement is not available.",
    measurements: "Latest sensor measurements", advisory: "Public advisory", advisoryEnglish: "Advisory in English",
    demoAdvisory: "Demonstration data only. Sensor readings do not certify drinking water.",
    disclaimer: "Sensor monitoring does not replace laboratory drinking-water testing.", report: "Report a water problem",
    parameters: ["pH", "Turbidity", "Temperature", "Dissolved solids (TDS)", "Electrical conductivity", "Dissolved oxygen"],
    reportIntro: "Share a concern about this tank with the monitoring team.", name: "Name", village: "Village name",
    issue: "Type of concern", description: "Describe the problem", sending: "Sending…", send: "Send report",
    received: "Your report was received.", reference: "Reference ID", required: "Complete all required fields.",
    reportError: "Your report could not be sent. Check the details and try again.", limited: "Too many reports were sent. Try again later.",
    categories: ["Unusual water color", "Unusual smell", "Visible particles", "Water supply issue", "Other concern"],
  },
  hi: {
    directory: "गाँव की पानी की टंकी खोजें", intro: "टंकी की निगरानी जानकारी देखने के लिए पंजीकृत टंकी खोजें।",
    search: "गाँव, टंकी का नाम या कोड", placeholder: "गाँव, टंकी का नाम या AQ-001", submit: "टंकी खोजें",
    loading: "पानी की जानकारी लोड हो रही है…", retry: "फिर कोशिश करें", error: "पानी की जानकारी लोड नहीं हो सकी।", empty: "कोई टंकी नहीं मिली।",
    missing: "टंकी नहीं मिली", archived: "इस टंकी की जानकारी अब उपलब्ध नहीं है", back: "सभी सार्वजनिक टंकियाँ",
    demo: "प्रदर्शन की टंकी", updated: "पिछली माप", freshness: "डेटा कितना नया है", device: "उपकरण की स्थिति",
    fresh: "नवीनतम", stale: "डेटा पुराना है", unavailable: "डेटा उपलब्ध नहीं है", normal: "सेंसर की माप सामान्य है",
    attention: "ध्यान देने की आवश्यकता है", critical: "माप में गंभीर असामान्यता", online: "ऑनलाइन", offline: "ऑफ़लाइन",
    awaiting: "पहली माप की प्रतीक्षा", maintenance: "रखरखाव जारी", disabled: "निष्क्रिय",
    maintenanceLabel: "रखरखाव की स्थिति", abnormality_detected: "माप में असामान्यता मिली",
    investigation_pending: "जाँच बाकी है", maintenance_in_progress: "रखरखाव जारी है",
    verification_pending: "सत्यापन बाकी है", condition_resolved: "निगरानी में मिली समस्या का समाधान हुआ",
    low: "निर्धारित सीमा से कम", high: "निर्धारित सीमा से अधिक",
    simulated: "सिमुलेशन की माप", physical: "वास्तविक सेंसर की माप", unknown: "माप के स्रोत की पुष्टि बाकी है",
    wokwi: "Wokwi सिमुलेशन", software: "सॉफ़्टवेयर सिमुलेशन",
    normalNote: "नवीनतम माप में कोई असामान्यता नहीं दिखी।", attentionNote: "कुछ मापों की जाँच आवश्यक है।",
    criticalNote: "नवीनतम माप में असामान्यता है। सूचना देखें या स्थानीय निर्देशों का पालन करें।",
    staleNote: "पिछली माप पुरानी है। वर्तमान स्थिति ज्ञात नहीं है।", unavailableNote: "वर्तमान माप उपलब्ध नहीं है।",
    measurements: "सेंसर की नवीनतम माप", advisory: "जन सूचना", advisoryEnglish: "अंग्रेज़ी में जन सूचना",
    demoAdvisory: "ये केवल प्रदर्शन के आँकड़े हैं। सेंसर की माप पीने के पानी की सुरक्षा प्रमाणित नहीं करती।",
    disclaimer: "सेंसर की निगरानी पीने के पानी की प्रयोगशाला जाँच का विकल्प नहीं है।", report: "पानी की समस्या की सूचना दें",
    parameters: ["पीएच", "मटमैलेपन की माप", "तापमान", "कुल घुले ठोस पदार्थ (टीडीएस)", "विद्युत चालकता", "घुली ऑक्सीजन"],
    reportIntro: "इस टंकी से जुड़ी समस्या निगरानी टीम को बताएँ।", name: "नाम", village: "गाँव का नाम",
    issue: "समस्या का प्रकार", description: "समस्या का विवरण", sending: "भेजा जा रहा है…", send: "सूचना भेजें",
    received: "आपकी सूचना मिल गई है।", reference: "संदर्भ संख्या", required: "सभी आवश्यक जानकारी भरें।",
    reportError: "सूचना नहीं भेजी जा सकी। जानकारी जाँचकर फिर कोशिश करें।", limited: "बहुत अधिक सूचनाएँ भेजी गई हैं। बाद में कोशिश करें।",
    categories: ["पानी का रंग असामान्य", "असामान्य गंध", "पानी में दिखाई देने वाले कण", "पानी की आपूर्ति की समस्या", "अन्य समस्या"],
  },
};

export function useCitizenLanguage() {
  const [lang, setLang] = useState(() => localStorage.getItem("aquaalert-language") === "hi" ? "hi" : "en");
  function select(value) {
    localStorage.setItem("aquaalert-language", value);
    setLang(value);
  }
  return { lang, t: translations[lang], select };
}

export function CitizenLayout({ language, children }) {
  return <div className="citizen" lang={language.lang}>
    <PublicHeader><div className="lang-toggle" role="group" aria-label={language.lang === "hi" ? "भाषा" : "Language"}>
      <button className="btn" aria-pressed={language.lang === "en"} onClick={() => language.select("en")} lang="en">EN</button>
      <button className="btn" aria-pressed={language.lang === "hi"} onClick={() => language.select("hi")} lang="hi">हिन्दी</button>
    </div></PublicHeader>
    <main className="citizen-main stack">{children}</main>
  </div>;
}

export default function PublicDashboardPage() {
  const language = useCitizenLanguage();
  const { t, lang } = language;
  const { code } = useParams();
  const [params] = useSearchParams();
  const device = params.get("device");
  const endpoint = code ? "/public/tanks/" + encodeURIComponent(code) : device ? "/public/devices/" + encodeURIComponent(device) : null;
  const result = useQuery(endpoint, { client: publicApi, refreshMs: import.meta.env.VITE_LIVE_TRANSPORT === "poll" ? 30000 : 15000 });
  const tank = result.data;
  const missing = [400, 404].includes(result.error?.response?.status);
  const archived = result.error?.response?.status === 410;
  const defaultDemo = tank?.advisory === translations.en.demoAdvisory;
  const advisory = lang === "hi" ? tank?.advisoryHi || (defaultDemo ? t.demoAdvisory : tank?.advisory) : tank?.advisory;
  const tone = { normal: "good", attention: "warn", critical: "bad", stale: "warn" };
  return <CitizenLayout language={language}>
    {!endpoint ? <>
      <div className="panel pad"><h1>{t.directory}</h1><p className="hint mt-2">{t.intro}</p></div>
      <TankFinder labels={t} showInitial />
    </> : <>
      <Link className="textlink row text-sm" to="/public"><ArrowLeft size={16} />{t.back}</Link>
      {result.loading && <div className="panel state" role="status">{t.loading}</div>}
      {result.error && <div className="panel pad" role="alert"><h1>{missing ? t.missing : archived ? t.archived : t.error}</h1>{!missing && !archived && <button className="btn mt-3" onClick={result.reload}>{t.retry}</button>}</div>}
      {tank && <>
        <section className={"panel citizen-hero " + (tone[tank.status] || "")}>
          <p className="eyebrow">{tank.villageName} · {tank.code}</p><h1>{tank.name}</h1>
          <div className="row"><Badge status={tank.status} label={t[tank.status]} />{tank.demo && <Badge tone="info" label={t.demo} />}</div>
          <p className="hint mt-3">{t[tank.status + "Note"]}</p>
          <div className="mt-4"><DetailList entries={[[t.updated, formatDate(tank.latestReading?.measuredAt ?? tank.latestReading?.createdAt, lang === "hi" ? "hi-IN" : "en-IN")], [t.freshness, t[tank.freshness]], [t.device, t[tank.monitoringStatus]], ...(tank.maintenanceStatus ? [[t.maintenanceLabel, t[tank.maintenanceStatus]]] : [])]} /></div>
        </section>
        {advisory && <section className="panel pad"><h2>{lang === "hi" && !tank.advisoryHi && !defaultDemo ? t.advisoryEnglish : t.advisory}</h2><p className="hint mt-2">{advisory}</p></section>}
        {tank.latestReading && <section className="stack" aria-label={t.measurements}>
          <div className="row"><h2 className="text-lg">{t.measurements}</h2>{tank.readingOrigin && <Badge tone="info" label={t[tank.readingSource || tank.readingOrigin]} />}</div>
          <div className="measure-grid">{PARAMS.map((parameter, index) => {
            const indicator = tank.parameters?.[parameter.key];
            const shade = indicator?.severity === "critical" ? "bad" : "warn";
            return <div className={"panel measure" + (indicator ? " measure-abnormal " + shade : "")} key={parameter.key}>
              <h3>{t.parameters[index]}</h3><strong>{tank.latestReading[parameter.key] ?? "—"} <small>{parameter.unit}</small></strong>
              {indicator && <Badge tone={shade} label={t[indicator.direction]} />}
            </div>;
          })}</div>
        </section>}
        <Notice>{t.disclaimer}</Notice>
        <Link className="btn" to={"/public/feedback?tank=" + encodeURIComponent(tank.code)}><MessageCircle size={17} />{t.report}</Link>
      </>}
    </>}
  </CitizenLayout>;
}
