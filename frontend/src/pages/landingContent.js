import {
  Activity, Building2, ClipboardCheck, Cloud, Cpu, Database, Droplet, Gauge,
  LayoutDashboard, Radio, Thermometer, Waves, Wrench, Zap,
} from "lucide-react";
import { PARAMS } from "../lib";

export const nav = [
  ["Home", "#home"], ["About", "#about"], ["How It Works", "#how"],
  ["Technology", "#technology"], ["Maintenance", "#features"], ["For Citizens", "#citizens"],
];

export const architecture = [
  [Building2, "Village water tank", "A central place to monitor water conditions."],
  [Droplet, "Six sensor inputs", "Capture physical and chemical indicators."],
  [Cpu, "ESP32", "Samples inputs and runs local indicators."],
  [Radio, "Wireless HTTPS", "Browser Wokwi pairs to an approved demo device."],
  [Cloud, "Cloud API", "Render authenticates and accepts the telemetry."],
  [Database, "Atlas + Random Forest", "Store readings and assess trends and thresholds."],
  [LayoutDashboard, "Staff dashboard", "Review readings, freshness and incidents."],
  [Wrench, "Maintenance", "Investigate, correct and verify recovery."],
];

const descriptions = {
  ph: [Droplet, "pH", "Acidity or alkalinity on the pH scale.", "A shift may point to a change in source water, treatment or corrosion conditions."],
  turbidity: [Waves, "Turbidity", "How much suspended matter scatters light, in nephelometric turbidity units.", "An increase may indicate sediment, runoff or a disturbance in the tank."],
  temp: [Thermometer, "Temperature", "How warm the water is, in degrees Celsius.", "Changes help interpret other readings, including dissolved oxygen and conductivity."],
  tds: [Gauge, "Total dissolved solids", "An estimate of dissolved material, in parts per million.", "An increase can point to changing mineral or salt content."],
  conductivity: [Zap, "Electrical conductivity", "How readily water carries current, in microsiemens per centimetre.", "A change can indicate a shift in dissolved ions."],
  do: [Activity, "Dissolved oxygen", "Oxygen dissolved in water, in milligrams per litre.", "Low levels can signal stagnation or increased biological activity."],
};

// Match the potentiometer ranges in iot/wokwi/sketch/monitor.h.
const demoMaximum = { ph: 14, turbidity: 20, temp: 50, tds: 2000, conductivity: 3000, do: 16 };

export const parameters = PARAMS.map((param) => {
  const [Icon, title, meaning, change] = descriptions[param.key];
  return { ...param, Icon, title, meaning, change, demoMaximum: demoMaximum[param.key] };
});

export function limitLabel({ min, max, unit }) {
  const suffix = unit ? " " + unit : "";
  if (min != null && max != null) return `${min}–${max}${suffix}`;
  if (min != null) return `≥ ${min}${suffix}`;
  if (max != null) return `≤ ${max}${suffix}`;
  return "Tracked for context";
}

export const normal = { ph: 7.41, turbidity: 0.39, temp: 22, tds: 199, conductivity: 399, do: 8 };

export const lifecycle = [
  "Abnormality detected", "Incident opened", "Acknowledged", "Worker assigned",
  "Maintenance in progress", "Awaiting verification", "Fresh recovery readings", "Admin verification", "Resolved",
];

export const stack = [
  [Cpu, "Device & simulation", [
    ["ESP32", "Sensor sampling and local indicators."],
    ["Wokwi", "Browser simulation with adjustable sensor inputs and approved pairing."],
  ]],
  [LayoutDashboard, "Public & staff interfaces", [
    ["React", "Responsive public portal and staff workspaces."],
    ["Tailwind CSS", "Layout utilities and interface styling."],
    ["Cloudflare", "Pages hosts the frontend. A Worker routes application API traffic."],
  ]],
  [Cloud, "Cloud services", [
    ["Node.js", "Backend runtime and embedded model inference."],
    ["Express.js", "Authentication, telemetry, registry and incident APIs."],
    ["MongoDB Atlas", "Persistent devices, readings and maintenance records."],
    ["Render", "Hosts the Express backend and the browser Wokwi HTTPS endpoint."],
  ]],
  [ClipboardCheck, "Model development", [
    ["Python", "Reproducible data preparation, training and evaluation."],
    ["Scikit-learn", "Fits and evaluates the classifier."],
    ["Random Forest", "Classifies six sensor features. Render runs the exported model in Node.js."],
  ]],
];

export const faq = [
  ["What is AquaAlert?", "AquaAlert is an MCA capstone prototype that combines water monitoring, AI-assisted classification and maintenance tracking for rural water systems."],
  ["How does AquaAlert monitor water quality?", "The Wokwi ESP32 reads six simulated sensor inputs. After an administrator pairs an eligible demo device, the ESP32 posts readings over HTTPS. The backend stores the readings, runs the model and checks operational thresholds."],
  ["How frequently are readings updated?", "Browser Wokwi demonstration mode targets a reading every five seconds while connected. Other device modes can use configured intervals. The public page shows the actual measurement time and flags outdated data."],
  ["What happens when abnormal conditions are detected?", "The platform opens an incident for a fresh abnormal condition and groups repeats. Staff can assign work, and an administrator verifies recovery using fresh device data before resolving the incident."],
  ["Can citizens check water quality without logging in?", "Yes. Search for a public tank or scan its QR code to see available readings, freshness and advisories in English or Hindi."],
  ["How does the QR code work?", "Each tank has a permanent code and a public URL. The QR label opens that page, which displays the latest available information for that tank."],
  ["Does AquaAlert certify drinking-water safety?", "Drinking-water safety requires laboratory testing. AquaAlert readings, model predictions and resolved monitoring incidents support operational decisions."],
  ["Does this project use real physical sensors?", "The demonstrated setup uses simulated sensor inputs in Wokwi. The physical device shown here is a design concept that would need calibrated sensors, installation and field validation."],
  ["Can AquaAlert support more villages?", "The registry supports multiple villages, tanks and devices, with village-scoped staff access. Field use would require hardware calibration, connectivity planning and operational validation."],
];
