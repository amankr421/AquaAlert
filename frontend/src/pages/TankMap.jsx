import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { divIcon, latLngBounds } from "leaflet";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { useWorkspace } from "../App";
import { Badge, Notice, PageTitle, Panel, QueryState } from "../components/UI";
import { TankFilters, tankLink, useTankFilter, villageName } from "./Monitoring";

const shade = { normal: "good", attention: "warn", critical: "bad", stale: "warn" };
function FitBounds({ coordinates }) {
  const map = useMap();
  useEffect(() => {
    if (coordinates.length) map.fitBounds(latLngBounds(coordinates), { padding: [28, 28], maxZoom: 15, animate: false });
  }, [coordinates, map]);
  return null;
}

export default function TankMap() {
  const { overview, base } = useWorkspace();
  const filter = useTankFilter(overview.data);
  const [tiles, setTiles] = useState("loading");
  const tileCount = useRef({ loaded: 0, failed: 0 });
  const tileEvents = useMemo(() => ({
    loading: () => { tileCount.current = { loaded: 0, failed: 0 }; setTiles("loading"); },
    tileload: () => { tileCount.current.loaded += 1; },
    tileerror: () => { tileCount.current.failed += 1; },
    load: () => {
      const { loaded, failed } = tileCount.current;
      setTiles(loaded ? (failed ? "partial" : "ready") : "unavailable");
    },
  }), []);
  const positions = filter.visible.filter((tank) => Number.isFinite(tank.latitude) && Number.isFinite(tank.longitude));
  const fitKey = positions.map((tank) => tank.latitude + "," + tank.longitude).join("|");
  const coordinates = useMemo(() => fitKey ? fitKey.split("|").map((pair) => pair.split(",").map(Number)) : [], [fitKey]);
  useEffect(() => {
    if (!coordinates.length || tiles !== "loading") return;
    const timeout = setTimeout(() => setTiles(tileCount.current.loaded ? "partial" : "unavailable"), 5000);
    return () => clearTimeout(timeout);
  }, [coordinates, tiles]);
  return <div className="stack">
    <PageTitle title="Water tank map" subtitle="Explore registered tank locations and their latest monitoring status." />
    <QueryState result={overview}>{overview.data && <Panel>
      <div className="pad stack"><TankFilters filter={filter} search={false} /><div className="row">
        <Badge status="normal" /><Badge status="attention" label="Attention or outdated" /><Badge status="critical" /><Badge status="unavailable" />
      </div></div>
      {positions.length ? <>
        {tiles === "unavailable" && <div className="px-4 pb-3"><Notice>OpenStreetMap tiles are unavailable. Tank markers still use stored coordinates.</Notice></div>}
        {tiles === "partial" && <div className="px-4 pb-3"><Notice>Some OpenStreetMap tiles are unavailable. Tank markers still use stored coordinates.</Notice></div>}
        {tiles === "loading" && <p className="hint px-4 pb-2" role="status">Loading base map…</p>}
        <MapContainer className="map" center={coordinates[0]} zoom={10} scrollWheelZoom={false} fadeAnimation={false}>
          <FitBounds coordinates={coordinates} />
          <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            eventHandlers={tileEvents} />
          {positions.map((tank) => <Marker key={tank._id} position={[tank.latitude, tank.longitude]} title={tank.name}
            icon={divIcon({ className: "", html: '<span class="map-pin ' + (shade[tank.status] || "") + '"></span>', iconSize: [18, 18], iconAnchor: [9, 9] })}>
            <Popup><h3>{tank.name}</h3><p>{tank.code} · {villageName(filter.villages, tank.villageId)}{tank.demo && " · Demonstration location"}</p>
              <div className="row"><Badge status={tank.status} /><Badge status={tank.monitoringStatus} /></div><div className="mt-2"><Link className="textlink" to={tankLink(base, tank)}>Open tank details</Link></div>
            </Popup>
          </Marker>)}
        </MapContainer>
        <p className="hint pad">{positions.length} mapped · {filter.visible.length - positions.length} without stored coordinates</p>
      </> : <div className="state">No matching tanks with coordinates.</div>}
    </Panel>}</QueryState>
  </div>;
}
