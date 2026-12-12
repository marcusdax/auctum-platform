/**
 * The member map. MapLibre GL (BSD-3) with OpenFreeMap vector tiles (free, no API key; data ©
 * OpenStreetMap contributors). Loaded only when a map is shown. Pins cluster when zoomed out,
 * are coloured by persona and ringed when the origin is verified on the ledger. Without WebGL
 * (some older phones) it degrades to a plain list, so every pin stays reachable.
 */
import { useEffect, useRef, useState } from "react";
import type { Map as MlMap, GeoJSONSource } from "maplibre-gl";
import { PERSONA_PIN, type MapPin } from "@/lib/map";

const STYLE = "https://tiles.openfreemap.org/styles/liberty";

function supportsWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export default function MapView({ pins, focus = [], height = 520, onSelect, selectedId, onPick, picked }: {
  pins: MapPin[]; focus?: MapPin[]; height?: number | string; onSelect?: (p: MapPin) => void; selectedId?: string | null;
  /** pick mode (Settings): a tap on the map places the member's pin */
  onPick?: (lat: number, lng: number) => void; picked?: { lat: number; lng: number } | null;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<MlMap | null>(null);
  const ready = useRef(false);
  const [failed, setFailed] = useState(false);
  const onSelectRef = useRef(onSelect);
  const pinsRef = useRef(pins);
  const onPickRef = useRef(onPick);
  useEffect(() => {
    onSelectRef.current = onSelect;
    pinsRef.current = pins;
    onPickRef.current = onPick;
  }, [onSelect, pins, onPick]);
  const pickData = (pt: { lat: number; lng: number } | null | undefined) => ({
    type: "FeatureCollection" as const,
    features: pt ? [{ type: "Feature" as const, geometry: { type: "Point" as const, coordinates: [pt.lng, pt.lat] }, properties: {} }] : [],
  });

  const data = () => ({
    type: "FeatureCollection" as const,
    features: pinsRef.current.map((p) => ({
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: [p.lng, p.lat] },
      properties: { id: p.id, color: PERSONA_PIN[p.persona]?.color ?? "#536056", verified: p.verified ? 1 : 0, name: p.name },
    })),
  });

  const frame = (m: MlMap, list: MapPin[]) => {
    if (!list.length) return;
    if (list.length === 1) {
      m.flyTo({ center: [list[0].lng, list[0].lat], zoom: list[0].precision === "exact" ? 12 : 9, essential: true });
      return;
    }
    const lngs = list.map((p) => p.lng), lats = list.map((p) => p.lat);
    m.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], { padding: 60, maxZoom: 9, duration: 600 });
  };

  useEffect(() => {
    if (!el.current) return;
    if (!supportsWebGL()) return setFailed(true);
    let cancelled = false;
    void (async () => {
      try {
        const ml = await import("maplibre-gl");
        await import("maplibre-gl/dist/maplibre-gl.css");
        // MapLibre 6 renders tiles in a module worker; Vite bundles it and hands over its URL
        const worker = await import("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url");
        ml.setWorkerUrl(worker.default);
        if (cancelled || !el.current) return;
        const m = new ml.Map({ container: el.current, style: STYLE, center: [108, 14], zoom: 1.4, attributionControl: { compact: true }, cooperativeGestures: true });
        map.current = m;
        m.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
        m.on("error", (e) => { if (!ready.current && /style|tile/i.test(String(e.error?.message ?? ""))) setFailed(true); });
        m.on("load", () => {
          ready.current = true;
          m.addSource("pins", { type: "geojson", data: data(), cluster: true, clusterRadius: 42, clusterMaxZoom: 8 });
          m.addLayer({ id: "clusters", type: "circle", source: "pins", filter: ["has", "point_count"],
            paint: { "circle-color": "#17231D", "circle-opacity": 0.85, "circle-radius": ["step", ["get", "point_count"], 16, 10, 22, 50, 28], "circle-stroke-width": 2, "circle-stroke-color": "#F1F2EA" } });
          m.addLayer({ id: "cluster-count", type: "symbol", source: "pins", filter: ["has", "point_count"],
            layout: { "text-field": ["get", "point_count_abbreviated"], "text-size": 13, "text-font": ["Noto Sans Bold"] }, paint: { "text-color": "#F1F2EA" } });
          m.addLayer({ id: "verified-ring", type: "circle", source: "pins", filter: ["all", ["!", ["has", "point_count"]], ["==", ["get", "verified"], 1]],
            paint: { "circle-radius": 13, "circle-color": "rgba(0,0,0,0)", "circle-stroke-width": 3, "circle-stroke-color": "#b09048" } });
          m.addLayer({ id: "pin", type: "circle", source: "pins", filter: ["!", ["has", "point_count"]],
            paint: { "circle-radius": 8, "circle-color": ["get", "color"], "circle-stroke-width": 2, "circle-stroke-color": "#F1F2EA" } });
          m.on("click", "clusters", async (e) => {
            const f = e.features?.[0];
            if (!f) return;
            const zoom = await (m.getSource("pins") as GeoJSONSource).getClusterExpansionZoom(f.properties.cluster_id as number);
            m.easeTo({ center: (f.geometry as unknown as { coordinates: [number, number] }).coordinates, zoom });
          });
          m.on("click", "pin", (e) => {
            const id = e.features?.[0]?.properties?.id as string | undefined;
            const p = pinsRef.current.find((x) => x.id === id);
            if (p) onSelectRef.current?.(p);
          });
          for (const layer of ["pin", "clusters"]) {
            m.on("mouseenter", layer, () => { m.getCanvas().style.cursor = "pointer"; });
            m.on("mouseleave", layer, () => { m.getCanvas().style.cursor = ""; });
          }
          m.addSource("picked", { type: "geojson", data: pickData(picked) });
          m.addLayer({ id: "picked", type: "circle", source: "picked", paint: { "circle-radius": 10, "circle-color": "#c0392b", "circle-stroke-width": 3, "circle-stroke-color": "#F1F2EA" } });
          m.on("click", (e) => {
            if (!onPickRef.current) return;
            if (m.queryRenderedFeatures(e.point, { layers: ["pin", "clusters"] }).length) return;
            onPickRef.current(Number(e.lngLat.lat.toFixed(6)), Number(e.lngLat.lng.toFixed(6)));
          });
          if (picked) m.jumpTo({ center: [picked.lng, picked.lat], zoom: 11 });
          else frame(m, focus.length ? focus : pinsRef.current);
        });
      } catch {
        setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
      ready.current = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // new pins or a new focus
  useEffect(() => {
    const m = map.current;
    if (!m || !ready.current) return;
    (m.getSource("pins") as GeoJSONSource | undefined)?.setData(data());
    frame(m, focus.length ? focus : pins);
  }, [pins, focus.map((p) => p.id).join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const m = map.current;
    if (!m || !ready.current) return;
    (m.getSource("picked") as GeoJSONSource | undefined)?.setData(pickData(picked));
  }, [picked?.lat, picked?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const m = map.current;
    const p = pins.find((x) => x.id === selectedId);
    if (m && ready.current && p) m.easeTo({ center: [p.lng, p.lat], zoom: Math.max(m.getZoom(), 7) });
  }, [selectedId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (failed) {
    return (
      <div className="border border-[var(--hairline)] p-4" style={{ minHeight: typeof height === "number" ? Math.min(height, 240) : 200 }}>
        <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-slate">THE MAP CANNOT DRAW ON THIS DEVICE — HERE ARE THE SAME PLACES AS A LIST</p>
        <ul className="mt-2 space-y-1">
          {(focus.length ? focus : pins).slice(0, 40).map((p) => (
            <li key={p.id}><button type="button" onClick={() => onSelect?.(p)} className="text-left text-sm text-ink underline">{p.name} — {p.place}</button></li>
          ))}
        </ul>
      </div>
    );
  }
  return <div ref={el} role="region" aria-label="Map of AUCTUM members" className="w-full overflow-hidden border border-[var(--hairline)] bg-fabric-deep" style={{ height }} />;
}
