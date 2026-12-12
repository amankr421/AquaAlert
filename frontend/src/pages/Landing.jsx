import { useState } from "react";
import { Link } from "react-router-dom";
import { Activity, ArrowRight, BellRing, BrainCircuit, Building2, Cloud, Cpu, Droplet, Droplets, Gauge, Menu, Radio, ScanLine, Thermometer, Waves, Wrench, Zap } from "lucide-react";
import { Brand, SearchBox } from "../components/UI";
import { publicApi, query, useQuery } from "../lib/client";

const links = [["Home", "/"], ["About", "/#about"], ["How it works", "/#how"], ["Features", "/#features"], ["Check water quality", "/#check"]];
const steps = [
  [Building2, "Village tank", "A central tank supplies water to nearby households."],
  [Activity, "Sensor readings", "A monitoring node samples six water parameters."],
  [Cloud, "Connected platform", "Readings reach the monitoring dashboard wirelessly."],
  [BrainCircuit, "AI analysis", "Random Forest and monitoring rules interpret the readings."],
  [BellRing, "Early alert", "Abnormal readings bring a tank to the team’s attention."],
  [Wrench, "Local response", "Staff can assign a worker to investigate the alert."],
];
const features = [
  [Droplet, "pH", "Shows how acidic or alkaline water is."],
  [Waves, "Turbidity", "Indicates how cloudy the water is."],
  [Thermometer, "Temperature", "Measures how warm or cool the water is."],
  [Gauge, "Total dissolved solids", "Estimates the amount of dissolved material."],
  [Zap, "Electrical conductivity", "Measures how readily the water carries an electrical current."],
  [Activity, "Dissolved oxygen", "Measures oxygen dissolved in the water."],
];

export function PublicHeader({ children, full = false }) {
  return <header className="public-nav"><div className="wrap">
    <Brand />
    {full && <nav className="public-links" aria-label="Main navigation">{links.map(([label, href]) => <a key={href} href={href}>{label}</a>)}</nav>}
    {full ? <div className="row"><Link to="/login" className="btn">Staff login <ArrowRight size={14} /></Link>
      <details className="site-mobile"><summary className="btn iconbtn" aria-label="Open site navigation"><Menu size={19} /></summary><nav className="panel" aria-label="Mobile navigation">{links.map(([label, href]) => <a key={href} href={href} onClick={(event) => event.currentTarget.closest("details").removeAttribute("open")}>{label}</a>)}</nav></details>
    </div> : children}
  </div></header>;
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

export default function Landing() {
  return <div className="public">
    <PublicHeader full />
    <main>
      <section className="hero"><div className="wrap hero-grid">
        <div><p className="eyebrow">AI + IoT for rural water monitoring</p><h1>Smarter water monitoring for rural communities</h1>
          <p>AquaAlert combines IoT sensor readings with AI-assisted checks so village teams can investigate abnormal measurements and share monitoring updates with residents.</p>
          <div className="row"><a href="#check" className="btn primary">Check water quality <ArrowRight size={17} /></a><a className="btn" href="#how">Learn how it works</a></div>
        </div>
        <figure><img src="/images/rural-tank.webp" width="1080" height="810" fetchpriority="high" alt="Illustrative overhead water tank beside fields and houses in a rural Indian village" /><figcaption>Illustration of a proposed village monitoring site</figcaption></figure>
      </div></section>
      <section id="check" className="section public-finder"><div className="wrap finder">
        <div><h2>Check your water quality</h2><p>Find a registered village tank to see its latest readings, update time and any public advisory.</p></div>
        <TankFinder />
      </div></section>
      <section id="about" className="section"><div className="wrap two">
        <div><p className="eyebrow">The problem</p><h2>Conditions can change between visits</h2><p>Manual testing is periodic. A change in a central water tank can go unnoticed until the next visit, and residents may have no way to see recent results. When information arrives late, it takes longer to organise a response.</p></div>
        <div><p className="eyebrow">The approach</p><h2>Give village teams an earlier signal</h2><p>AquaAlert brings automatic readings, AI-assisted checks and maintenance alerts into one workspace. Residents can scan a permanent QR code on the tank to check its status without an account.</p></div>
      </div></section>
      <section id="how" className="section section-alt"><div className="wrap">
        <div className="section-head"><p className="eyebrow">How it works</p><h2>From the village tank to local response</h2></div>
        <div className="steps step-grid">{steps.map(([Icon, title, description]) => <div className="step" key={title}><Icon size={23} /><h3>{title}</h3><p>{description}</p></div>)}</div>
        <div className="panel pad mt-4 row"><ScanLine size={23} className="text-blue-700" /><div><h3 className="text-sm font-semibold">For residents</h3><p className="text-sm">Scan the tank’s QR label → open its public page → check readings and updates.</p></div></div>
      </div></section>
      <section id="features" className="section"><div className="wrap">
        <div className="section-head"><p className="eyebrow">What we monitor</p><h2>Six readings, explained simply</h2><p>These indicators support monitoring. Laboratory testing is still needed to determine drinking-water safety.</p></div>
        <div className="features">{features.map(([Icon, title, description]) => <div className="feature" key={title}><Icon size={24} /><h3>{title}</h3><p>{description}</p></div>)}</div>
      </div></section>
      <section className="section section-alt"><div className="wrap"><div className="concept">
        <div><p className="eyebrow">Simulated prototype</p><h2>Proposed IoT device</h2><p>An ESP32 connects water-quality sensors and transmits periodic readings wirelessly. The proposed device would also report abnormalities as they occur. The current project demonstrates this flow with simulated hardware.</p></div>
        <div className="concept-flow"><div><Droplets />Water sensors</div><div><Cpu />ESP32 controller</div><div><Radio />Wireless reporting</div></div>
      </div></div></section>
    </main>
    <footer className="public-footer"><div className="wrap between"><div><Brand /><p>A rural water monitoring prototype · MCA capstone project</p></div><nav aria-label="Footer"><a href="#about">About</a><a href="#how">How it works</a><a href="#check">Check water quality</a><Link to="/login">Staff login</Link></nav></div></footer>
  </div>;
}
