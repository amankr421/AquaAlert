import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity, ArrowDown, ArrowRight, ArrowUpRight, BellRing, Check, ChevronDown, CircleAlert, Cpu,
  Github, MapPin, Menu, Play, Radio, RotateCcw, ScanLine, ShieldCheck, Smartphone, Waves, Wifi,
} from "lucide-react";
import { Brand } from "../components/UI";
import { publicApi, useQuery } from "../lib/client";
import { paramState } from "../lib";
import { TankFinder } from "./PublicNavigation";
import { architecture, faq, lifecycle, limitLabel, nav, normal, parameters, stack } from "./landingContent";
import { metrics, model_version as modelVersion } from "../../../ml-service/models/rf-v2.0.0.json";
import "./landing.css";

const repo = "https://github.com/amankr421/AquaAlert";
const wokwi = "https://wokwi.com/projects/483285947992098817";

function Heading({ label, title, children }) {
  return <div className="ald-heading"><p className="ald-kicker">{label}</p><h2>{title}</h2>{children && <p className="ald-lead">{children}</p>}</div>;
}

function Navigation() {
  const closeMenu = (event) => event.currentTarget.closest("details").removeAttribute("open");
  return <header className="ald-header">
    <div className="ald-wrap ald-nav">
      <Brand />
      <nav className="ald-desktop" aria-label="Main navigation">{nav.map(([label, href]) => <a key={href} href={href}>{label}</a>)}</nav>
      <div className="ald-nav-buttons">
        <a className="ald-btn ald-nav-check" href="#check">Check Water Quality <ArrowUpRight size={15} /></a>
        <Link className="ald-btn ald-solid ald-nav-login" to="/login">Staff Login</Link>
        <details className="ald-mobile">
          <summary className="ald-btn"><Menu size={21} /><span className="sr-only">Open site navigation</span></summary>
          <nav aria-label="Mobile navigation">
            {nav.map(([label, href]) => <a key={href} href={href} onClick={closeMenu}>{label}</a>)}
            <a href="#check" onClick={closeMenu}>Check Water Quality</a>
            <Link to="/login" onClick={closeMenu}>Staff Login</Link>
          </nav>
        </details>
      </div>
    </div>
  </header>;
}

function PlatformStats() {
  const directory = useQuery("/public/tanks?limit=50", { client: publicApi });
  const items = directory.data?.items;
  const villages = new Set(items?.map((item) => item.villageName).filter(Boolean)).size;
  const visible = items?.length === 50 ? "50+" : items?.length;
  return <div className="ald-stats" aria-label="Platform at a glance">
    <div><strong>{items ? visible : "—"}</strong><span>Registered tanks in directory</span></div>
    <div><strong>{items ? `${villages}${items.length === 50 ? "+" : ""}` : "—"}</strong><span>Villages with listed tanks</span></div>
    <div><strong>ESP32</strong><span>Monitoring device support</span></div>
    <div><strong>6</strong><span>Water quality parameters</span></div>
    <p className="ald-stats-note" role="status">{directory.loading ? "Loading the public directory…" : directory.error ? "Directory totals are temporarily unavailable." : items?.length === 0 ? "No tanks are currently listed in the public directory." : "Directory listings include marked demonstration tanks."}</p>
  </div>;
}

function Hero() {
  const highlights = [[Wifi, "Automatic Water Monitoring"], [Cpu, "AI-Assisted Analysis"], [ScanLine, "Citizen Access (QR)"]];
  const readingNames = { tds: "TDS", conductivity: "Conductivity" };
  return <section id="home" className="ald-hero">
    <div className="ald-hero-scene">
      <div className="ald-wrap ald-hero-layout">
        <div className="ald-hero-copy">
          <p className="ald-kicker ald-tag"><Radio size={15} aria-hidden="true" /> AI + IoT for Rural Water Monitoring</p>
          <h1>Smarter Water Monitoring for Rural Communities</h1>
          <p className="ald-lead">AquaAlert uses IoT sensors, machine learning and maintenance management to monitor village water quality, detect issues early and support a safer water supply.</p>
          <div className="ald-actions">
            <a className="ald-btn ald-solid" href="#check">Check Water Quality <ArrowRight size={17} aria-hidden="true" /></a>
            <a className="ald-btn" href="#how">See How It Works <Play size={15} aria-hidden="true" /></a>
          </div>
          <ul className="ald-hero-highlights">{highlights.map(([Icon, label]) => <li key={label}><Icon size={25} aria-hidden="true" /><span>{label}</span></li>)}</ul>
          <p className="ald-hero-note"><span aria-hidden="true" />Simulation-based MCA capstone prototype</p>
        </div>
      </div>
      <div className="ald-hero-landscape">
        <img className="ald-hero-image" src="/images/aquaalert-hero-village.webp" srcSet="/images/aquaalert-hero-village-small.webp 768w, /images/aquaalert-hero-village.webp 1536w" sizes="(max-width: 640px) 650px, (max-width: 980px) 100vw, 82vw" width="1536" height="1024" fetchpriority="high" alt="Illustration of an AquaAlert overhead water tank with a mounted IoT monitor, beside fields and homes in a rural Indian village" />
        <div className="ald-hero-signal" aria-hidden="true"><Wifi size={25} strokeWidth={2.4} /></div>
      </div>
      <div className="ald-hero-cards">
        <aside className="ald-hero-status" aria-label="Example water status">
          <div><span className="ald-hero-status-icon"><Check size={21} strokeWidth={2.5} aria-hidden="true" /></span><div><h2>Example Water Status</h2><strong>Normal</strong></div></div>
          <p>Illustrative sensor values</p>
        </aside>
        <aside className="ald-hero-readings" aria-labelledby="ald-hero-reading-title">
          <h2 id="ald-hero-reading-title">Example Sensor Readings</h2>
          <dl>{parameters.map(({ key, Icon, title, unit, digits }) => <div key={key}>
            <dt><Icon size={14} aria-hidden="true" />{readingNames[key] || title}</dt><dd>{normal[key].toFixed(digits)}{unit && " " + unit}</dd>
          </div>)}</dl>
        </aside>
      </div>
      <svg className="ald-hero-waves" viewBox="0 0 1440 108" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path fill="#a7deea" fillOpacity=".7" d="M0 75C162-17 244 92 412 62C542 39 561 57 686 69C839 84 1028 96 1142 58C1270 15 1363 6 1440 4V108H0Z" />
        <path fill="#39a6b6" fillOpacity=".83" d="M0 94C116 47 209 97 366 93C523 89 598 64 731 81C906 103 1066 86 1178 62C1271 43 1336 25 1440 18V108H0Z" />
        <path fill="#087b91" d="M0 104C135 89 218 105 350 104C493 104 586 91 721 98C933 109 1051 101 1184 75C1273 58 1356 47 1440 50V108H0Z" />
      </svg>
    </div>
    <div className="ald-wrap">
      <PlatformStats />
    </div>
  </section>;
}

function DecisionFlow() {
  return <div className="ald-decision">
    <div><Activity size={22} /><strong>Six sensor readings</strong><span>pH, turbidity, temperature, TDS, conductivity and dissolved oxygen</span></div>
    <ArrowDown aria-hidden="true" size={19} />
    <div><Cpu size={22} /><strong>Random Forest classification</strong><span>Good · Moderate · Poor</span></div>
    <ArrowDown aria-hidden="true" size={19} />
    <div><ShieldCheck size={22} /><strong>Operational rules</strong><span>Critical thresholds take precedence. Rules provide the fallback if ML fails.</span></div>
    <ArrowDown aria-hidden="true" size={19} />
    <div><BellRing size={22} /><strong>Condition-specific incidents</strong><span>Monitored threshold violations can open or update an incident.</span></div>
  </div>;
}

function ThresholdDemo() {
  const [values, setValues] = useState(normal);
  const issues = parameters.filter((param) => paramState(param, values[param.key]) === "bad");
  return <div className="ald-demo">
    <div className="ald-controls">
      {parameters.map(({ key, title, unit, demoMaximum, digits }) => <label key={key} className="ald-control">
        <span><strong>{title}</strong><span>{values[key].toFixed(digits)} {unit}</span></span>
        <input type="range" min={0} max={demoMaximum} step={10 ** -digits} value={values[key]}
          aria-valuetext={`${values[key].toFixed(digits)} ${unit}`.trim()}
          onChange={(event) => setValues({ ...values, [key]: Number(event.target.value) })} />
      </label>)}
      <button className="ald-btn" onClick={() => setValues(normal)}><RotateCcw size={16} /> Reset to normal</button>
    </div>
    <div className={`ald-demo-result ${issues.length ? "ald-outside" : ""}`}>
      <div className="ald-demo-tank" aria-hidden="true"><Waves size={56} strokeWidth={1.4} /><span /><span /></div>
      <p className="ald-kicker">Threshold-based demonstration</p>
      <div aria-live="polite" aria-atomic="true">
        <h3>{issues.length ? "Attention required" : "Within configured thresholds"}</h3>
        {issues.length ? <ul>{issues.map((param) => <li key={param.key}><CircleAlert size={15} />{param.title} {param.min != null && values[param.key] < param.min ? "below" : "above"} threshold ({limitLabel(param)})</li>)}</ul>
          : <p>No configured threshold is exceeded in this example.</p>}
      </div>
      <p className="ald-demo-foot">Runs in this browser only. No readings are uploaded and no model or incident workflow is triggered.</p>
    </div>
  </div>;
}

function Footer() {
  return <footer className="ald-footer"><div className="ald-wrap">
    <div className="ald-footer-grid">
      <div><Brand /><p>Water quality monitoring, incident response and public tank access in one capstone prototype.</p></div>
      <nav aria-label="Platform links"><h3>Platform</h3><a href="#how">How it works</a><a href="#technology">Technology</a><a href="#features">Maintenance</a><Link to="/login">Staff login</Link></nav>
      <nav aria-label="Citizen links"><h3>Citizen services</h3><a href="#check">Find your tank</a><Link to="/public">Tank directory</Link><a href="#citizens">QR and feedback</a><a href="#faq">Frequently asked questions</a></nav>
      <nav aria-label="Project links"><h3>The project</h3><a href="#project">MCA capstone</a><a href={repo}><Github size={15} /> GitHub repository</a><a href={wokwi}>Wokwi circuit <ArrowUpRight size={14} /></a></nav>
    </div>
    <div className="ald-footer-end"><span>AquaAlert 2.0 · Lovely Professional University</span><span>Simulation prototype · Drinking-water safety requires laboratory testing.</span></div>
  </div></footer>;
}

export default function Landing() {
  return <div className="ald">
    <a className="ald-skip" href="#main-content">Skip to content</a>
    <Navigation />
    <main id="main-content">
      <Hero />
      <section id="about" className="ald-section"><div className="ald-wrap ald-story">
        <div><Heading label="The rural water challenge" title="Water conditions can change between visits." />
          <p className="ald-lead">Periodic sampling can leave gaps in what teams know about a tank. Residents may have no way to see recent information, and teams covering multiple villages can lose time deciding where to investigate.</p>
          <ul className="ald-checks"><li><CircleAlert size={18} />Abnormal readings may go unnoticed between visits</li><li><CircleAlert size={18} />Residents need a way to check timely information</li><li><CircleAlert size={18} />Scattered records can slow maintenance decisions</li></ul>
        </div>
        <aside className="ald-story-aside"><img src="/images/village-water-point.webp" width="1000" height="667" loading="lazy" alt="Illustration of a communal water tap beside homes and fields in a rural Indian village" /><div><h3>A clearer path from reading to response</h3><p>Connected monitoring sends readings to a central workspace. Threshold checks and AI assist review, staff can assign and verify maintenance, and a tank-specific QR code brings updates to residents.</p><a href="#how">See the monitoring workflow <ArrowRight size={17} /></a></div></aside>
      </div></section>

      <section id="how" className="ald-section ald-dark"><div className="ald-wrap">
        <Heading label="How it works" title="From the tank to the team." >The browser prototype sends real Wokwi simulation telemetry over authenticated HTTPS after administrator pairing. The hosted backend processes the same six measurements used by the monitoring platform.</Heading>
        <ol className="ald-architecture">{architecture.map(([Icon, title, description]) => <li key={title}><Icon size={24} strokeWidth={1.7} /><h3>{title}</h3><p>{description}</p></li>)}</ol>
        <div className="ald-qr-flow"><ScanLine size={24} /><strong>Citizen access</strong><span>Tank QR code</span><ArrowRight size={15} aria-hidden="true" /><span>Public tank page</span><ArrowRight size={15} aria-hidden="true" /><span>Readings, advisories and feedback</span></div>
      </div></section>

      <section className="ald-section"><div className="ald-wrap ald-device">
        <figure className="ald-photo"><img src="/images/esp32-concept.webp" width="1040" height="780" loading="lazy" alt="Concept illustration of an ESP32 board, monitoring probes, indicator LEDs and buzzer in a weatherproof enclosure" /><figcaption>Proposed physical device · concept illustration</figcaption></figure>
        <div>
          <Heading label="Smart IoT device" title="A monitoring node designed for the tank." >The ESP32 design connects six water quality inputs, samples periodically and reports wirelessly. Configurable intervals suit different monitoring modes.</Heading>
          <ul className="ald-checks"><li><Check size={18} />Automatic sampling and abnormal-reading detection</li><li><Check size={18} /><span>Green, yellow and red LEDs indicate local status</span></li><li><Check size={18} />Buzzer for local alerts</li></ul>
        </div>
      </div></section>

      <section id="parameters" className="ald-section ald-ice"><div className="ald-wrap">
        <Heading label="Water quality parameters" title="Six measurements, each with a purpose.">Ranges shown are AquaAlert’s configured operational thresholds.</Heading>
        <dl className="ald-parameters">{parameters.map((param) => <div key={param.key}>
          <dt><param.Icon size={22} /><span>{param.title}</span></dt>
          <dd><strong>{limitLabel(param)}</strong><p>{param.meaning} {param.change}</p></dd>
        </div>)}</dl>
        <p className="ald-disclaimer"><ShieldCheck size={21} /> Sensor measurements and predictions guide operational review. Laboratory testing is required to establish drinking-water safety.</p>
      </div></section>

      <section className="ald-section"><div className="ald-wrap ald-ai">
        <div><Heading label="Machine learning" title="A prediction is one part of the decision.">A Random Forest classifies the six inputs as Good, Moderate or Poor. Operational rules can override the prediction. Incident severity reflects the triggering condition and its configured thresholds.</Heading>
          <dl className="ald-metrics">
            <div><dt>Holdout macro F1</dt><dd>{metrics.macro_f1.toFixed(3)}</dd></div>
            <div><dt>Balanced accuracy</dt><dd>{metrics.balanced_accuracy.toFixed(1)}%</dd></div>
            <div><dt>Good class recall</dt><dd>{(metrics.per_class.Good.recall * 100).toFixed(0)}%</dd></div>
          </dl>
          <p className="ald-small">{modelVersion} · {metrics.test_size} holdout rows. The bundled dataset’s collection method and labels are unverified. The holdout contained {metrics.per_class.Good.support} Good examples, both missed by the model.</p>
          <a className="ald-link" href={repo + "/blob/codex/aquaalert-2/ml-service/models/rf-v2.0.0.json"}>View the model card <ArrowUpRight size={16} /></a>
        </div>
        <DecisionFlow />
      </div></section>

      <section id="demo" className="ald-section ald-demo-section"><div className="ald-wrap">
        <Heading label="Interactive demo" title="See what changes when a reading moves.">Drag a slider to explore the thresholds used by AquaAlert. The values here are simulated examples.</Heading>
        <ThresholdDemo />
      </div></section>

      <section id="features" className="ald-section ald-ice"><div className="ald-wrap">
        <Heading label="Maintenance and corrective action" title="A reported problem stays open until recovery is verified.">An unusual reading starts an investigation. The water team checks the cause and carries out repairs. After the work, fresh measurements help the team verify that the monitored condition has been addressed.</Heading>
        <ol className="ald-lifecycle">{lifecycle.map((label) => <li key={label}>{label}</li>)}</ol>
      </div></section>

      <section id="citizens" className="ald-section ald-citizen"><div className="ald-wrap ald-citizen-grid">
        <div>
          <Heading label="For citizens" title="Water monitoring updates, one scan away.">A permanent QR label opens the tank’s public page without a sign-in. Residents can view the latest available readings or leave feedback in the citizen portal.</Heading>
          <ul className="ald-checks">
            <li><Check size={18} />Latest water status and when it was checked</li>
            <li><Check size={18} />Public advisories and maintenance status</li>
            <li><Check size={18} />Hindi and English interface</li>
            <li><Check size={18} />Tank-linked feedback with a reference ID</li>
          </ul>
          <Link className="ald-btn ald-solid" to="/public">Open the tank directory <ArrowRight size={17} /></Link>
        </div>
        <figure className="ald-phone-display">
          <div className="ald-phone"><div className="ald-phone-speaker" /><img src="/images/landing-citizen.webp" width="375" height="811" loading="lazy" alt="AquaAlert’s mobile citizen page showing Hindi water status, measurement time and the complaint button on a demonstration tank" /></div>
          <figcaption><Smartphone size={15} /> Citizen portal · demonstration tank</figcaption>
        </figure>
      </div></section>

      <section id="check" className="ald-section ald-finder"><div className="ald-wrap ald-finder-grid">
        <div><MapPin size={32} /><Heading label="Tank directory" title="Find your village water tank.">Search by village, tank name or permanent code to see readings and advisories for a registered tank.</Heading></div>
        <div className="ald-finder-form"><TankFinder /><Link className="ald-link" to="/public">Browse the public directory <ArrowRight size={16} /></Link></div>
      </div></section>

      <section id="technology" className="ald-section"><div className="ald-wrap">
        <Heading label="Technology" title="From the ESP32 to the public portal.">The current browser simulator connects directly to Render over HTTPS. Cloudflare serves the public site and routes the site’s API requests.</Heading>
        <div className="ald-stack">{stack.map(([Icon, group, entries]) => <section key={group}><Icon size={23} /><h3>{group}</h3><dl>{entries.map(([name, role]) => <div key={name}><dt>{name}</dt><dd>{role}</dd></div>)}</dl></section>)}</div>
      </div></section>

      <section id="faq" className="ald-section ald-ice"><div className="ald-wrap ald-faq">
        <Heading label="Frequently asked questions" title="Good to know." />
        <div>{faq.map(([question, answer]) => <details key={question}><summary>{question}<ChevronDown size={18} /></summary><p>{answer}</p></details>)}</div>
      </div></section>

      <section id="project" className="ald-section ald-project"><div className="ald-wrap ald-project-grid">
        <div><Heading label="MCA capstone · Lovely Professional University" title="About AquaAlert 2.0." /><p className="ald-lead">Built to demonstrate rural water quality monitoring and maintenance management, from simulated ESP32 readings through a verified incident workflow and a public record residents can check.</p></div>
        <a className="ald-btn" href={repo}><Github size={18} /> View the project repository <ArrowUpRight size={16} /></a>
      </div></section>
    </main>
    <Footer />
  </div>;
}
