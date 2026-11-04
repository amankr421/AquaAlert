import { useEffect, useState } from "react";
import axios from "axios";
import { MapContainer, Marker, Popup, TileLayer } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { API } from "../lib";
import { authHeader } from "../lib/auth";

const COLORS = {
  Good: "#34d399",
  Moderate: "#fbbf24",
  Poor: "#fb7185",
};

const createMarkerIcon = (prediction = "Good") => {
  const color = COLORS[prediction] || "#60a5fa";
  return L.divIcon({
    className: "device-marker",
    html: `<span style="display:block;width:16px;height:16px;border-radius:50%;background:${color};border:2px solid rgba(255,255,255,0.9);box-shadow:0 0 16px ${color};"></span>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });
};

export default function MapView() {
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    const loadDevices = async () => {
      try {
        const { data } = await axios.get(`${API}/api/devices/latest`, { headers: authHeader() });
        if (active) {
          setDevices(data || []);
          setError("");
        }
      } catch {
        if (active) setError("Unable to load the latest device map data.");
      } finally {
        if (active) setLoading(false);
      }
    };

    loadDevices();
    const timer = setInterval(loadDevices, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const markers = devices.filter((device) => Number.isFinite(device.latitude) && Number.isFinite(device.longitude));

  return (
    <div className="glass p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold">District water quality map</h2>
          <p className="text-sm text-white/60">Live status for all registered devices</p>
        </div>
      </div>

      {error && <div className="mb-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-100">{error}</div>}

      {loading ? (
        <div className="h-[520px] rounded-xl border border-white/10 bg-slate-900/60 grid place-items-center text-white/60">Loading map…</div>
      ) : (
        <MapContainer center={[19.076, 72.8777]} zoom={7} scrollWheelZoom className="h-[520px] w-full rounded-xl overflow-hidden border border-white/10">
          <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
          {markers.map((device) => (
            <Marker key={device.device_id} position={[device.latitude, device.longitude]} icon={createMarkerIcon(device.prediction)}>
              <Popup>
                <div className="space-y-1 text-sm">
                  <div className="font-bold text-slate-900">{device.device_id}</div>
                  <div className="text-slate-700">Prediction: {device.prediction}</div>
                  <div className="text-slate-700">Confidence: {device.confidence ? `${device.confidence.toFixed(1)}%` : "—"}</div>
                  <div className="text-slate-700">Last update: {new Date(device.createdAt).toLocaleString()}</div>
                </div>
              </Popup>
            </Marker>
          ))}
        </MapContainer>
      )}
    </div>
  );
}
